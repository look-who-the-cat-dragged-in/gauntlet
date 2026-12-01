-- Stage type: decisions --------------------------------------------------------------
-- A Reigns-style run: one card at a time, each with two or three choices that
-- move some meters. The effects are secret until chosen. Win: get through
-- `rounds` cards with the goal meter ≥ target (and, if failAtZero, nothing
-- at zero). Each person plays their own runs.
--
-- public_config: { body, meters: [{ id, label, emoji, start }], goal: { meter, target }, rounds, failAtZero }
-- secret_config: { cards: [{ id, who, emoji, look, text, choices: [{ label, effects: { meter: n }, reply }] }] }
-- member state:  { run: { deck: [ids], i, meters }, runs, best }

create or replace function game.dec_card(p_stage game.stages, p_id text) returns jsonb
language sql immutable as $$
  select c from jsonb_array_elements(coalesce(p_stage.secret_config -> 'cards', '[]'::jsonb)) c where c ->> 'id' = p_id limit 1
$$;

create or replace function game.dec_public_card(p_card jsonb) returns jsonb
language sql immutable as $$
  select case when p_card is null then null else jsonb_build_object(
    'who', coalesce(p_card ->> 'who', ''), 'emoji', coalesce(p_card ->> 'emoji', ''), 'look', p_card -> 'look',
    'text', coalesce(p_card ->> 'text', ''),
    'choices', (select coalesce(jsonb_agg(ch ->> 'label' order by o), '[]'::jsonb)
                from jsonb_array_elements(coalesce(p_card -> 'choices', '[]'::jsonb)) with ordinality as x(ch, o))) end
$$;

create or replace function game.view_decisions(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'meters', coalesce(s.public_config -> 'meters', '[]'::jsonb),
    'goal', coalesce(s.public_config -> 'goal', '{}'::jsonb),
    'rounds', greatest(1, coalesce((s.public_config ->> 'rounds')::int, 10)),
    'failAtZero', coalesce((s.public_config ->> 'failAtZero')::boolean, true),
    'run', case when jsonb_typeof(ms -> 'run') = 'object' then jsonb_build_object(
             'i', (ms -> 'run' ->> 'i')::int,
             'meters', ms -> 'run' -> 'meters',
             'card', game.dec_public_card(game.dec_card(s, ms -> 'run' -> 'deck' ->> ((ms -> 'run' ->> 'i')::int)))) end,
    'runs', coalesce((ms ->> 'runs')::int, 0),
    'best', coalesce((ms ->> 'best')::int, 0))
  from game.stages s, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_decisions(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  ms       jsonb := game.member_state(p_player, p_stage);
  v_run    jsonb := ms -> 'run';
  v_rounds int;
  v_deck   jsonb;
  v_meters jsonb;
  v_card   jsonb;
  v_choice jsonb;
  v_k      int := coalesce((p_payload ->> 'choice')::int, -1);
  v_i      int;
  v_eff    record;
  v_cur    numeric;
  v_deltas jsonb := '{}'::jsonb;
  v_zero   text;
  v_goal   text;
  v_target numeric;
  v_won    boolean;
begin
  select * into s from game.stages where id = p_stage;
  v_rounds := greatest(1, coalesce((s.public_config ->> 'rounds')::int, 10));
  v_goal := s.public_config -> 'goal' ->> 'meter';
  v_target := coalesce((s.public_config -> 'goal' ->> 'target')::numeric, 50);

  if p_action = 'start' then
    select coalesce(jsonb_agg(c ->> 'id'), '[]'::jsonb) into v_deck
    from (select c from jsonb_array_elements(coalesce(s.secret_config -> 'cards', '[]'::jsonb)) c order by random() limit v_rounds) x;
    if jsonb_array_length(v_deck) = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
    select coalesce(jsonb_object_agg(m ->> 'id', coalesce((m ->> 'start')::numeric, 50)), '{}'::jsonb) into v_meters
    from jsonb_array_elements(coalesce(s.public_config -> 'meters', '[]'::jsonb)) m;
    v_run := jsonb_build_object('deck', v_deck, 'i', 0, 'meters', v_meters);
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('run', v_run, 'runs', coalesce((ms ->> 'runs')::int, 0) + 1));
    return jsonb_build_object('solved', false, 'meters', v_meters, 'i', 0,
      'card', game.dec_public_card(game.dec_card(s, v_deck ->> 0)));
  end if;

  if p_action <> 'choose' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if coalesce(jsonb_typeof(v_run), 'null') <> 'object' then return jsonb_build_object('ok', false, 'error', 'no_run'); end if;
  v_i := (v_run ->> 'i')::int;
  v_card := game.dec_card(s, v_run -> 'deck' ->> v_i);
  v_choice := v_card -> 'choices' -> v_k;
  if v_card is null or v_choice is null then return jsonb_build_object('ok', false, 'error', 'bad_choice'); end if;

  v_meters := v_run -> 'meters';
  for v_eff in select key, value from jsonb_each(coalesce(v_choice -> 'effects', '{}'::jsonb)) loop
    if not v_meters ? v_eff.key then continue; end if;
    v_cur := least(100, greatest(0, (v_meters ->> v_eff.key)::numeric + coalesce((v_eff.value #>> '{}')::numeric, 0)));
    v_deltas := v_deltas || jsonb_build_object(v_eff.key, v_cur - (v_meters ->> v_eff.key)::numeric);
    v_meters := v_meters || jsonb_build_object(v_eff.key, v_cur);
  end loop;
  v_i := v_i + 1;

  if coalesce((s.public_config ->> 'failAtZero')::boolean, true) then
    select key into v_zero from jsonb_each(v_meters) where (value #>> '{}')::numeric <= 0 limit 1;
  end if;

  perform game.log_event(p_player, p_stage, 'decisions_choice', jsonb_build_object('card', v_card ->> 'id', 'choice', v_k));

  if v_zero is not null or v_i >= jsonb_array_length(v_run -> 'deck') then
    v_won := v_zero is null and coalesce((v_meters ->> v_goal)::numeric, 0) >= v_target;
    perform game.record_attempt(p_player, p_stage, coalesce(v_goal, '?') || ' ' || coalesce(v_meters ->> v_goal, '?'), v_won,
      jsonb_build_object('zero', v_zero));
    perform game.set_member_state(p_player, p_stage, (ms - 'run') || jsonb_build_object(
      'best', greatest(coalesce((ms ->> 'best')::int, 0), coalesce((v_meters ->> v_goal)::numeric, 0)::int)));
    return jsonb_build_object('solved', v_won, 'reply', coalesce(v_choice ->> 'reply', ''), 'deltas', v_deltas, 'meters', v_meters,
      'over', true, 'won', v_won, 'zero', v_zero);
  end if;

  perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('run', v_run || jsonb_build_object('i', v_i, 'meters', v_meters)));
  return jsonb_build_object('solved', false, 'reply', coalesce(v_choice ->> 'reply', ''), 'deltas', v_deltas, 'meters', v_meters,
    'i', v_i, 'card', game.dec_public_card(game.dec_card(s, v_run -> 'deck' ->> v_i)));
end $$;

create or replace function game.live_decisions(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('runs', coalesce(sum((v ->> 'runs')::int), 0), 'best', coalesce(max((v ->> 'best')::int), 0))
  from jsonb_each(coalesce(game.progress_state(p_player, p_stage) -> 'members', '{}'::jsonb)) as m(k, v)
$$;

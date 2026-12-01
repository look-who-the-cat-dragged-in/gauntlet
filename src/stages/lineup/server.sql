-- Stage type: lineup -------------------------------------------------------------------
-- Spot the one who's scratching. Each lineup is a fresh seed and culprit;
-- a right accusation extends your streak, a wrong one resets it.
--
-- public_config: { body, prompt, rounds, size, people: [{ name, look }] }
-- member state:  { streak, best, lineup: { seed, culprit } }

create or replace function game.view_lineup(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'prompt', game.render_tokens(coalesce(s.public_config ->> 'prompt', ''), p_player, s.id),
    'rounds', greatest(1, coalesce((s.public_config ->> 'rounds')::int, 5)),
    'size', greatest(3, least(12, coalesce((s.public_config ->> 'size')::int, 7))),
    'people', coalesce(s.public_config -> 'people', '[]'::jsonb),
    'streak', coalesce((ms ->> 'streak')::int, 0),
    'lineup', ms -> 'lineup')
  from game.stages s, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_lineup(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  ms       jsonb := game.member_state(p_player, p_stage);
  v_size   int;
  v_rounds int;
  v_new    jsonb;
  v_streak int := coalesce((ms ->> 'streak')::int, 0);
  v_right  boolean;
begin
  select * into s from game.stages where id = p_stage;
  v_size := greatest(3, least(12, coalesce((s.public_config ->> 'size')::int, 7)));
  v_rounds := greatest(1, coalesce((s.public_config ->> 'rounds')::int, 5));
  v_new := jsonb_build_object('seed', game.rand_seed(), 'culprit', floor(random() * v_size)::int);

  if p_action = 'start' then
    if jsonb_typeof(ms -> 'lineup') = 'object' then return jsonb_build_object('solved', false, 'lineup', ms -> 'lineup', 'streak', v_streak); end if;
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('lineup', v_new));
    return jsonb_build_object('solved', false, 'lineup', v_new, 'streak', v_streak);
  end if;
  if p_action <> 'accuse' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if coalesce(jsonb_typeof(ms -> 'lineup'), 'null') <> 'object' then return jsonb_build_object('ok', false, 'error', 'no_lineup'); end if;

  v_right := coalesce((p_payload ->> 'index')::int = (ms -> 'lineup' ->> 'culprit')::int, false);
  v_streak := case when v_right then v_streak + 1 else 0 end;
  perform game.record_attempt(p_player, p_stage, 'suspect ' || coalesce(p_payload ->> 'index', '?'), v_right, jsonb_build_object('streak', v_streak));
  perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('lineup', v_new, 'streak', v_streak,
    'best', greatest(v_streak, coalesce((ms ->> 'best')::int, 0))));
  return jsonb_build_object('solved', v_streak >= v_rounds, 'right', v_right, 'was', (ms -> 'lineup' ->> 'culprit')::int,
    'streak', v_streak, 'lineup', v_new);
end $$;

create or replace function game.live_lineup(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce(max((v ->> 'best')::int), 0))
  from jsonb_each(coalesce(game.progress_state(p_player, p_stage) -> 'members', '{}'::jsonb)) as m(k, v)
$$;

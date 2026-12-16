-- Stage type: overunder -----------------------------------------------------------
-- A streak game against a list of numbers (out of the box: ingredient counts).
-- Questions are drawn here; the numbers stay here until the guess is in. Each
-- person keeps their own streak; the first to reach the target solves it.
--
-- public_config: { body, mode: 'line' | 'versus', streak, unit }
-- secret_config: { items: [{ id, name, count, note, image, list?, margin?, source?, ref? }], margin }
--   `list` (optional) is revealed with the count after a guess; source/ref stay GM-only.
-- member state:  { streak, best, q: { a, b, line }, recent: [ids] }

create or replace function game.ou_item(p_stage game.stages, p_id text) returns jsonb
language sql immutable as $$
  select it from jsonb_array_elements(coalesce(p_stage.secret_config -> 'items', '[]'::jsonb)) it where it ->> 'id' = p_id limit 1
$$;

-- What a question looks like to the player: names (and pictures), never numbers.
create or replace function game.ou_question(p_stage game.stages, p_q jsonb) returns jsonb
language sql immutable as $$
  select case when p_q is null or coalesce(jsonb_typeof(p_q), 'null') <> 'object' then null else jsonb_build_object(
    'a', jsonb_build_object('name', game.ou_item(p_stage, p_q ->> 'a') ->> 'name', 'image', game.ou_item(p_stage, p_q ->> 'a') -> 'image'),
    'b', case when p_q ? 'b' then jsonb_build_object('name', game.ou_item(p_stage, p_q ->> 'b') ->> 'name', 'image', game.ou_item(p_stage, p_q ->> 'b') -> 'image') end,
    'line', p_q -> 'line') end
$$;

-- What one item looks like once the guess is in: the number, the note and
-- (if the item has one) the full list behind the number. Never the GM-only
-- fields (source, ref, margin).
create or replace function game.ou_reveal(p_item jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('name', p_item ->> 'name', 'count', (p_item ->> 'count')::numeric, 'note', coalesce(p_item ->> 'note', ''))
    || case when jsonb_typeof(p_item -> 'list') = 'array' then jsonb_build_object('list', p_item -> 'list') else '{}'::jsonb end
$$;

create or replace function game.view_overunder(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'mode', coalesce(s.public_config ->> 'mode', 'line'),
    'target', greatest(1, coalesce((s.public_config ->> 'streak')::int, 10)),
    'unit', coalesce(nullif(s.public_config ->> 'unit', ''), 'ingredients'),
    'streak', coalesce((ms ->> 'streak')::int, 0),
    'best', coalesce((ms ->> 'best')::int, 0),
    'question', game.ou_question(s, ms -> 'q'))
  from game.stages s, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_overunder(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  ms       jsonb := game.member_state(p_player, p_stage);
  v_mode   text;
  v_margin numeric;
  v_recent jsonb := coalesce(ms -> 'recent', '[]'::jsonb);
  v_a      jsonb;
  v_b      jsonb;
  v_q      jsonb;
  v_line   numeric;
  v_off    numeric;
  v_pick   text := p_payload ->> 'pick';
  v_right  boolean;
  v_streak int := coalesce((ms ->> 'streak')::int, 0);
  v_target int;
  v_reveal jsonb;
begin
  select * into s from game.stages where id = p_stage;
  v_mode := coalesce(s.public_config ->> 'mode', 'line');
  v_margin := greatest(1, coalesce((s.secret_config ->> 'margin')::numeric, 2));
  v_target := greatest(1, coalesce((s.public_config ->> 'streak')::int, 10));

  if p_action = 'next' then
    -- An unanswered question stays put: no re-rolling a hard one.
    if jsonb_typeof(ms -> 'q') = 'object' then
      return jsonb_build_object('solved', false, 'question', game.ou_question(s, ms -> 'q'));
    end if;
    select it into v_a from jsonb_array_elements(coalesce(s.secret_config -> 'items', '[]'::jsonb)) it
    where not v_recent ? (it ->> 'id') order by random() limit 1;
    if v_a is null then
      select it into v_a from jsonb_array_elements(coalesce(s.secret_config -> 'items', '[]'::jsonb)) it order by random() limit 1;
    end if;
    if v_a is null then return jsonb_build_object('ok', false, 'error', 'empty'); end if;

    if v_mode = 'versus' then
      -- Far enough apart for both items' own margins too.
      select it into v_b from jsonb_array_elements(s.secret_config -> 'items') it
      where it ->> 'id' <> v_a ->> 'id'
        and abs((it ->> 'count')::numeric - (v_a ->> 'count')::numeric)
            >= greatest(v_margin, coalesce((it ->> 'margin')::numeric, 0), coalesce((v_a ->> 'margin')::numeric, 0))
      order by (v_recent ? (it ->> 'id')), random() limit 1;
      if v_b is null then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
      v_q := jsonb_build_object('a', v_a ->> 'id', 'b', v_b ->> 'id');
    else
      -- The line sits at least `margin` away, always on a half so there are no pushes.
      v_off := greatest(v_margin, coalesce((v_a ->> 'margin')::numeric, 0)) - 0.5 + floor(random() * 3);
      v_line := (v_a ->> 'count')::numeric + case when random() < 0.5 then -v_off else v_off end;
      if v_line < 0.5 then v_line := (v_a ->> 'count')::numeric + v_off; end if;
      v_q := jsonb_build_object('a', v_a ->> 'id', 'line', v_line);
    end if;
    v_recent := (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
                  select x from jsonb_array_elements(v_recent || to_jsonb(v_a ->> 'id')) with ordinality as t(x, o)
                  order by o desc limit 14) r);
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('q', v_q, 'recent', v_recent));
    return jsonb_build_object('solved', false, 'question', game.ou_question(s, v_q));
  end if;

  if p_action <> 'guess' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  v_q := ms -> 'q';
  if coalesce(jsonb_typeof(v_q), 'null') <> 'object' then return jsonb_build_object('ok', false, 'error', 'no_question'); end if;
  v_a := game.ou_item(s, v_q ->> 'a');
  if v_q ? 'b' then
    v_b := game.ou_item(s, v_q ->> 'b');
    v_right := case v_pick when 'a' then (v_a ->> 'count')::numeric > (v_b ->> 'count')::numeric
                           when 'b' then (v_b ->> 'count')::numeric > (v_a ->> 'count')::numeric else false end;
    v_reveal := jsonb_build_object('a', game.ou_reveal(v_a),
                                   'b', game.ou_reveal(v_b));
  else
    v_right := case v_pick when 'over' then (v_a ->> 'count')::numeric > (v_q ->> 'line')::numeric
                           when 'under' then (v_a ->> 'count')::numeric < (v_q ->> 'line')::numeric else false end;
    v_reveal := jsonb_build_object('a', game.ou_reveal(v_a),
                                   'line', (v_q ->> 'line')::numeric);
  end if;
  v_right := coalesce(v_right, false);
  v_streak := case when v_right then v_streak + 1 else 0 end;

  perform game.record_attempt(p_player, p_stage, coalesce(v_a ->> 'name', '?') || ' · ' || coalesce(v_pick, '?'), v_right,
    jsonb_build_object('streak', v_streak));
  perform game.set_member_state(p_player, p_stage, (ms - 'q') || jsonb_build_object(
    'streak', v_streak, 'best', greatest(v_streak, coalesce((ms ->> 'best')::int, 0))));
  return jsonb_build_object('solved', v_streak >= v_target, 'right', v_right, 'streak', v_streak, 'reveal', v_reveal);
end $$;

create or replace function game.live_overunder(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce(max((v ->> 'best')::int), 0))
  from jsonb_each(coalesce(game.progress_state(p_player, p_stage) -> 'members', '{}'::jsonb)) as m(k, v)
$$;

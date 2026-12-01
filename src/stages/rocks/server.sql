-- Stage type: rocks ------------------------------------------------------------------
-- Unload every rock from a truck, then dispatch it. The pile is drawn from a
-- per-team seed; the server only counts. Batches are capped by time (4 rocks
-- a second per person) so the count can't be faked in one request.
--
-- public_config: { body, count, minSize, maxSize, truckColor, doneText }
-- state: { seed, unloaded, members: { <player>: { at } } }

create or replace function game.view_rocks(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select (s.public_config - 'body') || jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'count', greatest(1, least(400, coalesce((s.public_config ->> 'count')::int, 80))),
    'seed', (st ->> 'seed')::bigint,
    'unloaded', coalesce((st ->> 'unloaded')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_rocks(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  ms       jsonb;
  v_count  int;
  v_done   int := coalesce((st ->> 'unloaded')::int, 0);
  v_n      int := greatest(0, coalesce((p_payload ->> 'n')::int, 0));
  v_last   float8;
  v_now    float8 := game.epoch();
  v_allow  int;
begin
  select * into s from game.stages where id = p_stage;
  v_count := greatest(1, least(400, coalesce((s.public_config ->> 'count')::int, 80)));

  if p_action = 'start' then
    if st ->> 'seed' is null then
      st := st || jsonb_build_object('seed', game.rand_seed(), 'unloaded', 0);
      perform game.set_progress_state(p_player, p_stage, st);
    end if;
    return jsonb_build_object('solved', false, 'seed', (st ->> 'seed')::bigint, 'unloaded', coalesce((st ->> 'unloaded')::int, 0));
  end if;

  if p_action = 'unload' then
    ms := game.member_state(p_player, p_stage);
    v_last := coalesce((ms ->> 'at')::float8, v_now - 5);
    v_allow := least(v_n, 2 + floor((v_now - v_last) * 4)::int, v_count - v_done);
    v_done := v_done + greatest(0, v_allow);
    perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('unloaded', v_done));
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('at', v_now));
    -- `accepted` < n means "too fast": the client keeps the rest and sends them again.
    return jsonb_build_object('solved', false, 'unloaded', v_done, 'count', v_count, 'accepted', greatest(0, v_allow));
  end if;

  if p_action = 'dispatch' then
    if v_done < v_count then return jsonb_build_object('solved', false, 'unloaded', v_done, 'count', v_count, 'error', 'not_empty'); end if;
    perform game.log_event(p_player, p_stage, 'rocks_dispatched', jsonb_build_object('count', v_count));
    return jsonb_build_object('solved', true, 'unloaded', v_done);
  end if;
  return jsonb_build_object('ok', false, 'error', 'unsupported');
end $$;

create or replace function game.live_rocks(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('unloaded', coalesce((st ->> 'unloaded')::int, 0),
    'count', (select coalesce((public_config ->> 'count')::int, 80) from game.stages where id = p_stage))
  from game.progress_state(p_player, p_stage) st
$$;

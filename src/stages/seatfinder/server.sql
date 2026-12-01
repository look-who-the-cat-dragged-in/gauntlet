-- Stage type: seatfinder -------------------------------------------------------------
-- Timed levels: grab `need` free seats before time's up. Seat timetables come
-- from a seed issued here at the start of each try; game.seat_free mirrors
-- src/stages/seatfinder/sim.ts exactly, so each claimed seat is re-checked.
--
-- public_config: { body, party, levels: [{ name, scene, seats, need, seconds, chaos, oddSpots }] }
-- member state:  { level, run: { seed, level, startedAt } }

create or replace function game.seat_free(p_seed bigint, p_i int, p_t bigint, p_chaos int) returns boolean
language plpgsql immutable as $$
declare
  v_chaos int := greatest(1, least(5, coalesce(p_chaos, 1)));
  t       bigint := -floor(game.click_rand(p_seed, p_i, 0) * 6000)::bigint;
  k       int := 1;
  occ     boolean := true;
  d       bigint;
begin
  loop
    if occ then d := 2600 + floor(game.click_rand(p_seed, p_i, k) * (7000 - v_chaos * 900))::bigint;
    else        d := 650 + floor(game.click_rand(p_seed, p_i, k) * (2600 - v_chaos * 380))::bigint;
    end if;
    if p_t < t + d then return not occ; end if;
    t := t + d;
    occ := not occ;
    k := k + 1;
    if k > 400 then return false; end if;
  end loop;
end $$;

create or replace function game.view_seatfinder(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'levels', coalesce(s.public_config -> 'levels', '[]'::jsonb),
    'party', coalesce(nullif(s.public_config ->> 'party', ''), 'your party'),
    'level', coalesce((ms ->> 'level')::int, 0),
    'run', case when jsonb_typeof(ms -> 'run') = 'object' then jsonb_build_object('seed', (ms -> 'run' ->> 'seed')::bigint, 'level', (ms -> 'run' ->> 'level')::int) end)
  from game.stages s, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_seatfinder(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  ms       jsonb := game.member_state(p_player, p_stage);
  v_level  int := coalesce((ms ->> 'level')::int, 0);
  v_n      int;
  v_lv     jsonb;
  v_run    jsonb := ms -> 'run';
  v_seed   bigint;
  v_claims jsonb := coalesce(p_payload -> 'claims', '[]'::jsonb);
  c        jsonb;
  v_i      int;
  v_t      bigint;
  v_last   bigint := -1;
  v_seen   int[] := '{}';
  v_seats  int;
  v_odd    int;
  v_need   int;
  v_limit  bigint;
  v_wall   float8;
  v_bad    text;
begin
  select * into s from game.stages where id = p_stage;
  v_n := jsonb_array_length(coalesce(s.public_config -> 'levels', '[]'::jsonb));
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  v_level := least(v_level, v_n - 1);
  v_lv := s.public_config -> 'levels' -> v_level;

  if p_action = 'start' then
    v_seed := game.rand_seed();
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object(
      'level', v_level, 'run', jsonb_build_object('seed', v_seed, 'level', v_level, 'startedAt', game.epoch())));
    return jsonb_build_object('solved', false, 'seed', v_seed, 'level', v_level);
  end if;

  if p_action <> 'finish' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if coalesce(jsonb_typeof(v_run), 'null') <> 'object' or (v_run ->> 'level')::int <> v_level then return jsonb_build_object('ok', false, 'error', 'no_run'); end if;
  v_seed := (v_run ->> 'seed')::bigint;
  v_seats := greatest(1, coalesce((v_lv ->> 'seats')::int, 10));
  v_odd := greatest(0, coalesce((v_lv ->> 'oddSpots')::int, 0));
  v_need := greatest(1, coalesce((v_lv ->> 'need')::int, 2));
  v_limit := greatest(5, coalesce((v_lv ->> 'seconds')::int, 45)) * 1000;
  v_wall := (game.epoch() - (v_run ->> 'startedAt')::float8) * 1000;

  if coalesce(jsonb_typeof(v_claims), 'null') <> 'array' then v_bad := 'bad_claims';
  elsif jsonb_array_length(v_claims) > 64 then v_bad := 'bad_claims'; end if;
  if v_bad is null then
    for c in select * from jsonb_array_elements(v_claims) loop
      v_i := (c ->> 'i')::int;
      v_t := round((c ->> 't')::numeric)::bigint;
      if v_i is null or v_t is null or v_i < 0 or v_i >= v_seats + v_odd then v_bad := 'bad_seat'; exit; end if;
      if v_i = any(v_seen) then v_bad := 'same_seat'; exit; end if;
      if v_t < v_last or v_t > v_limit or v_t > v_wall + 3000 then v_bad := 'bad_time'; exit; end if;
      if v_i < v_seats and not game.seat_free(v_seed, v_i, v_t, (v_lv ->> 'chaos')::int) then v_bad := 'taken'; exit; end if;
      v_seen := v_seen || v_i;
      v_last := v_t;
    end loop;
  end if;
  if v_bad is null and coalesce(array_length(v_seen, 1), 0) < v_need then v_bad := 'not_enough'; end if;

  perform game.log_event(p_player, p_stage, 'seatfinder_level', jsonb_build_object('level', v_level, 'seats', coalesce(array_length(v_seen, 1), 0),
    'passed', v_bad is null, 'reason', v_bad));
  if v_bad is not null then
    perform game.set_member_state(p_player, p_stage, ms - 'run');
    perform game.bump_attempts(p_player, p_stage, 1);
    return jsonb_build_object('solved', false, 'passed', false, 'reason', v_bad, 'level', v_level);
  end if;

  perform game.set_member_state(p_player, p_stage, (ms - 'run') || jsonb_build_object('level', least(v_level + 1, v_n - 1)));
  return jsonb_build_object('solved', v_level + 1 >= v_n, 'passed', true, 'level', least(v_level + 1, v_n - 1));
end $$;

create or replace function game.live_seatfinder(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('levels', coalesce(jsonb_object_agg(m.k, coalesce((m.v ->> 'level')::int, 0)), '{}'::jsonb))
  from jsonb_each(coalesce(game.progress_state(p_player, p_stage) -> 'members', '{}'::jsonb)) as m(k, v)
$$;

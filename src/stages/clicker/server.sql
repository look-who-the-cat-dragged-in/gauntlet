-- Stage type: clicker ------------------------------------------------------------
-- Click a button N times. The button jumps to a new spot after every click.
-- Positions are derived from a per-session seed (src/stages/clicker/layout.ts
-- mirrors click_rect exactly), and every reported click must land inside the
-- button the server expects at that index. Batches are also rate-capped by
-- server time, so neither replaying requests nor DOM scripting gets far.
--
-- Teams: everyone on the team can click at once and the clicks add up. Each
-- person has their own session, seed and click index (so two phones never
-- fight over where the button is); the team total decides when it's solved.
--
-- public_config: { body, target, persist, label, size: { base, vary, min, max } }
-- secret_config: { maxClicksPerSecond }
-- state: { count (team total),
--          members: { <player>: { count, session, seed, lastBatchAt, sessions } } }

create or replace function game.click_rand(p_seed bigint, p_k bigint, p_j int) returns float8
language sql immutable parallel safe as $$
  select game.hash31(p_seed + p_k * 7919 + p_j * 104729)::float8 / 2147483647.0
$$;

-- Button rect for click index k inside an arena of w × h CSS pixels.
create or replace function game.click_rect(p_seed bigint, p_k bigint, p_w int, p_h int, p_size jsonb,
                                           out x float8, out y float8, out size int)
language plpgsql immutable as $$
declare
  v_base int := greatest(8, coalesce((p_size ->> 'base')::int, 72));
  v_min  int := greatest(8, coalesce((p_size ->> 'min')::int, 28));
  v_max  int := greatest(8, coalesce((p_size ->> 'max')::int, 120));
begin
  if coalesce((p_size ->> 'vary')::boolean, false) then
    size := floor(least(v_min, v_max) + game.click_rand(p_seed, p_k, 2) * abs(v_max - v_min))::int;
  else
    size := v_base;
  end if;
  size := greatest(1, least(size, p_w, p_h));
  x := game.click_rand(p_seed, p_k, 0) * (p_w - size);
  y := game.click_rand(p_seed, p_k, 1) * (p_h - size);
end $$;

create or replace function game.clicker_total(st jsonb) returns int
language sql immutable as $$
  select coalesce((select sum(coalesce((v ->> 'count')::int, 0))::int
                   from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)), 0)
$$;

create or replace function game.view_clicker(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'target', greatest(1, coalesce((s.public_config ->> 'target')::int, 1000)),
    'persist', coalesce((s.public_config ->> 'persist')::boolean, true),
    'label', coalesce(nullif(s.public_config ->> 'label', ''), 'Click'),
    'size', coalesce(s.public_config -> 'size', '{}'::jsonb),
    'count', game.clicker_total(st),
    'mine', case when coalesce((s.public_config ->> 'persist')::boolean, true)
                 then coalesce((st -> 'members' -> (p_player::text) ->> 'count')::int, 0) else 0 end)
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_clicker(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s         game.stages;
  ms        jsonb := game.member_state(p_player, p_stage);
  v_now     float8 := game.epoch();
  v_target  int;
  v_persist boolean;
  v_mine    int := coalesce((ms ->> 'count')::int, 0);
  v_total   int;
  v_seed    bigint;
  v_start   int;
  v_clicks  jsonb := p_payload -> 'clicks';
  v_n       int;
  v_cps     float8;
  v_elapsed float8;
  v_allowed int;
  v_c       jsonb;
  v_i       int := 0;
  r         record;
  v_tol     float8 := 8;
  v_cx      float8;
  v_cy      float8;
begin
  select * into s from game.stages where id = p_stage;
  v_target := greatest(1, coalesce((s.public_config ->> 'target')::int, 1000));
  v_persist := coalesce((s.public_config ->> 'persist')::boolean, true);

  if p_action = 'status' then
    v_total := game.clicker_total(game.progress_state(p_player, p_stage));
    return jsonb_build_object('solved', false, 'count', v_total, 'mine', v_mine);
  end if;

  if p_action = 'start' then
    if not v_persist then v_mine := 0; end if;
    v_seed := game.rand_seed();
    ms := ms || jsonb_build_object('count', v_mine, 'seed', v_seed, 'session', gen_random_uuid(),
      'lastBatchAt', v_now, 'sessions', coalesce((ms ->> 'sessions')::int, 0) + 1);
    perform game.set_member_state(p_player, p_stage, ms);
    v_total := game.clicker_total(game.progress_state(p_player, p_stage));
    return jsonb_build_object('solved', false, 'session', ms -> 'session', 'seed', v_seed, 'count', v_total, 'mine', v_mine);
  end if;

  if p_action <> 'batch' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  v_total := game.clicker_total(game.progress_state(p_player, p_stage));
  if ms ->> 'session' is null or (p_payload ->> 'session') is distinct from (ms ->> 'session') then
    return jsonb_build_object('ok', false, 'error', 'session_moved', 'count', v_total, 'mine', v_mine);
  end if;
  v_start := (p_payload ->> 'start')::int;
  if v_start is null or jsonb_typeof(v_clicks) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'bad_batch', 'count', v_total, 'mine', v_mine);
  end if;
  v_n := jsonb_array_length(v_clicks);
  if v_start + v_n <= v_mine then
    return jsonb_build_object('solved', v_total >= v_target, 'count', v_total, 'mine', v_mine, 'duplicate', true);
  end if;
  if v_start <> v_mine or v_n = 0 or v_n > 80 then
    return jsonb_build_object('ok', false, 'error', 'desync', 'count', v_total, 'mine', v_mine);
  end if;

  -- Rate cap against *server* time since this person's previous accepted batch.
  v_cps := greatest(1, coalesce((s.secret_config ->> 'maxClicksPerSecond')::float8, 15));
  v_elapsed := greatest(0, v_now - coalesce((ms ->> 'lastBatchAt')::float8, v_now));
  v_allowed := floor(v_cps * (v_elapsed + 1.5))::int;
  if v_n > v_allowed then
    return jsonb_build_object('ok', false, 'error', 'too_fast', 'count', v_total, 'mine', v_mine);
  end if;

  v_seed := (ms ->> 'seed')::bigint;
  for v_c in select * from jsonb_array_elements(v_clicks) loop
    if jsonb_typeof(v_c) <> 'array' or jsonb_array_length(v_c) < 4 then
      return jsonb_build_object('ok', false, 'error', 'bad_batch', 'count', v_total, 'mine', v_mine);
    end if;
    v_cx := (v_c ->> 0)::float8;
    v_cy := (v_c ->> 1)::float8;
    select * into r from game.click_rect(v_seed, v_start + v_i, (v_c ->> 2)::int, (v_c ->> 3)::int, s.public_config -> 'size');
    if v_cx < r.x - v_tol or v_cx > r.x + r.size + v_tol or v_cy < r.y - v_tol or v_cy > r.y + r.size + v_tol then
      perform game.log_event(p_player, p_stage, 'clicker_rejected', jsonb_build_object('index', v_start + v_i));
      return jsonb_build_object('ok', false, 'error', 'miss', 'count', v_total, 'mine', v_mine);
    end if;
    v_i := v_i + 1;
  end loop;

  if (v_total / 1000) < ((v_total + v_n) / 1000) then
    perform game.log_event(p_player, p_stage, 'clicker_progress',
      jsonb_build_object('count', ((v_total + v_n) / 1000) * 1000, 'target', v_target));
  end if;
  v_mine := v_mine + v_n;
  v_total := v_total + v_n;
  perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('count', v_mine, 'lastBatchAt', v_now));
  perform game.bump_attempts(p_player, p_stage, v_n);

  return jsonb_build_object('solved', v_total >= v_target, 'count', v_total, 'mine', v_mine);
end $$;

create or replace function game.live_clicker(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'count', game.clicker_total(st),
    'members', (select coalesce(jsonb_object_agg(k, coalesce((v ->> 'count')::int, 0)), '{}'::jsonb)
                from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)),
    'sessions', (select coalesce(sum(coalesce((v ->> 'sessions')::int, 0)), 0)
                 from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)),
    'lastBatchAt', (select round(max((v ->> 'lastBatchAt')::float8) * 1000)::bigint
                    from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)))
  from game.progress_state(p_player, p_stage) st
$$;

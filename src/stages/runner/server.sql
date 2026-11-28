-- Stage type: runner -------------------------------------------------------------------
-- An endless runner: reach `targetScore` in one run. The game is a fixed-step,
-- integer-only simulation (src/stages/runner/engine/sim.ts) seeded by the
-- server. The client records only its inputs; when a run ends the server
-- replays those inputs through this exact simulation and trusts nothing else.
-- Modified game code, fake scores, invincibility or speed hacks all fail the
-- replay; runs that finish faster than real time are rejected too.
--
-- public_config: { body, theme, targetScore, physics: { … } }
--
-- Teams: each player runs on their own (runs are per person), while the best
-- score is shared — whoever reaches the target solves it for the team.

create table if not exists game.runner_runs (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references game.players (id) on delete cascade,
  stage_id    uuid not null references game.stages (id) on delete cascade,
  seed        bigint not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running',
  ticks       int,
  score       int,
  reason      text
);
create index if not exists runner_runs_idx on game.runner_runs (player_id, stage_id, started_at desc);
alter table game.runner_runs enable row level security;

create or replace function game.runner_int(p jsonb, k text, d int, lo int, hi int) returns int
language plpgsql immutable as $$
declare v int;
begin
  v := floor((p ->> k)::numeric)::int;
  return least(hi, greatest(lo, coalesce(v, d)));
exception when others then
  return d;
end $$;

-- Physics with defaults and clamps. Mirrors PHYSICS_SPEC in engine/physics.ts.
create or replace function game.runner_physics(p jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'playerX',         game.runner_int(p, 'playerX',         5000,   1000,   20000),
    'standW',          game.runner_int(p, 'standW',          4400,   1000,   20000),
    'standH',          game.runner_int(p, 'standH',          6000,   1000,   20000),
    'duckW',           game.runner_int(p, 'duckW',           5800,   1000,   20000),
    'duckH',           game.runner_int(p, 'duckH',           3400,   1000,   20000),
    'hitInset',        game.runner_int(p, 'hitInset',        600,    0,      3000),
    'gravity',         game.runner_int(p, 'gravity',         75,     10,     500),
    'jumpVelocity',    game.runner_int(p, 'jumpVelocity',    1250,   200,    5000),
    'fastFall',        game.runner_int(p, 'fastFall',        180,    0,      2000),
    'startSpeed',      game.runner_int(p, 'startSpeed',      600,    100,    5000),
    'maxSpeed',        game.runner_int(p, 'maxSpeed',        1300,   100,    10000),
    'acceleration',    game.runner_int(p, 'acceleration',    100,    0,      10000),
    'scoreDivisor',    game.runner_int(p, 'scoreDivisor',    4000,   100,    100000),
    'spawnAhead',      game.runner_int(p, 'spawnAhead',      100000, 20000,  400000),
    'firstObstacleAt', game.runner_int(p, 'firstObstacleAt', 80000,  10000,  400000),
    'gapMinTicks',     game.runner_int(p, 'gapMinTicks',     40,     5,      600),
    'gapRandTicks',    game.runner_int(p, 'gapRandTicks',    60,     1,      600),
    'airFromScore',    game.runner_int(p, 'airFromScore',    400,    0,      1000000),
    'airChance',       game.runner_int(p, 'airChance',       30,     0,      100),
    'smallW',          game.runner_int(p, 'smallW',          2000,   500,    20000),
    'smallH',          game.runner_int(p, 'smallH',          4000,   500,    20000),
    'tallW',           game.runner_int(p, 'tallW',           2800,   500,    20000),
    'tallH',           game.runner_int(p, 'tallH',           6000,   500,    20000),
    'airW',            game.runner_int(p, 'airW',            5000,   500,    20000),
    'airH',            game.runner_int(p, 'airH',            3000,   500,    20000),
    'airLowY',         game.runner_int(p, 'airLowY',         1000,   0,      30000),
    'airMidY',         game.runner_int(p, 'airMidY',         3800,   0,      30000),
    'airHighY',        game.runner_int(p, 'airHighY',        7000,   0,      30000))
  from (select coalesce(p, '{}'::jsonb) as p) x
$$;

-- Deterministic replay. Keep this line-for-line in sync with RunnerSim.step().
create or replace function game.runner_replay(p_seed bigint, p_phys jsonb, p_inputs jsonb, p_max_ticks int, p_target int)
returns jsonb
language plpgsql immutable as $$
declare
  ph jsonb := game.runner_physics(p_phys);
  c_player_x int := (ph ->> 'playerX')::int;
  c_stand_w  int := (ph ->> 'standW')::int;
  c_stand_h  int := (ph ->> 'standH')::int;
  c_duck_w   int := (ph ->> 'duckW')::int;
  c_duck_h   int := (ph ->> 'duckH')::int;
  c_inset    int := (ph ->> 'hitInset')::int;
  c_gravity  int := (ph ->> 'gravity')::int;
  c_jump     int := (ph ->> 'jumpVelocity')::int;
  c_fastfall int := (ph ->> 'fastFall')::int;
  c_max_m    bigint := (ph ->> 'maxSpeed')::bigint * 1000;
  c_accel    int := (ph ->> 'acceleration')::int;
  c_div      int := (ph ->> 'scoreDivisor')::int;
  c_ahead    int := (ph ->> 'spawnAhead')::int;
  c_gap_min  int := (ph ->> 'gapMinTicks')::int;
  c_gap_rand int := (ph ->> 'gapRandTicks')::int;
  c_air_from int := (ph ->> 'airFromScore')::int;
  c_air_pct  int := (ph ->> 'airChance')::int;
  c_small_w  int := (ph ->> 'smallW')::int;
  c_small_h  int := (ph ->> 'smallH')::int;
  c_tall_w   int := (ph ->> 'tallW')::int;
  c_tall_h   int := (ph ->> 'tallH')::int;
  c_air_w    int := (ph ->> 'airW')::int;
  c_air_h    int := (ph ->> 'airH')::int;
  c_air_y    int[] := array[(ph ->> 'airLowY')::int, (ph ->> 'airMidY')::int, (ph ->> 'airHighY')::int];

  v_tick     int := 0;
  v_y        int := 0;
  v_vy       int := 0;
  v_duck     boolean := false;
  v_speed_m  bigint := (ph ->> 'startSpeed')::bigint * 1000;
  v_speed    int := 0;
  v_dist     bigint := 0;
  v_rng      bigint := p_seed;
  v_next_x   bigint := (ph ->> 'firstObstacleAt')::bigint;
  v_score    int := 0;
  v_dead     boolean := false;

  ox bigint[] := '{}';
  ow int[] := '{}';
  oh int[] := '{}';
  oy int[] := '{}';
  v_nobs     int := 0;
  v_first    int := 1;

  in_t int[];
  in_c int[];
  in_n int;
  in_i int := 1;

  v_jump     boolean;
  v_pw int; v_ph int; v_pl int; v_pr int; v_pb int; v_pt int;
  v_i int; v_sx bigint; v_w int; v_h int; v_oy int; v_cnt int; v_kind int; v_gap int;
begin
  if p_seed is null or p_seed < 1 or p_seed > 2147483646 then
    return jsonb_build_object('outcome', 'invalid', 'reason', 'bad_seed');
  end if;
  if jsonb_typeof(coalesce(p_inputs, '[]'::jsonb)) <> 'array' then
    return jsonb_build_object('outcome', 'invalid', 'reason', 'bad_inputs');
  end if;
  begin
    select coalesce(array_agg((e ->> 0)::int order by o), '{}'), coalesce(array_agg((e ->> 1)::int order by o), '{}')
    into in_t, in_c
    from jsonb_array_elements(coalesce(p_inputs, '[]'::jsonb)) with ordinality as x(e, o);
  exception when others then
    return jsonb_build_object('outcome', 'invalid', 'reason', 'bad_inputs');
  end;
  in_n := coalesce(array_length(in_t, 1), 0);

  loop
    exit when v_tick >= p_max_ticks;

    -- 1 · inputs scheduled for this tick
    v_jump := false;
    while in_i <= in_n and in_t[in_i] <= v_tick loop
      if in_t[in_i] is null or in_t[in_i] < v_tick then
        return jsonb_build_object('outcome', 'invalid', 'reason', 'unsorted_inputs', 'ticks', v_tick);
      end if;
      if in_c[in_i] = 1 then v_jump := true;
      elsif in_c[in_i] = 2 then v_duck := true;
      elsif in_c[in_i] = 3 then v_duck := false;
      else return jsonb_build_object('outcome', 'invalid', 'reason', 'bad_input', 'ticks', v_tick);
      end if;
      in_i := in_i + 1;
    end loop;

    -- 2 · jump, 3 · vertical motion
    if v_jump and v_y = 0 and v_vy = 0 then v_vy := c_jump; end if;
    if v_y > 0 or v_vy > 0 then
      v_y := v_y + v_vy;
      v_vy := v_vy - (c_gravity + case when v_duck then c_fastfall else 0 end);
      if v_y <= 0 then v_y := 0; v_vy := 0; end if;
    end if;

    -- 4 · speed & distance
    v_speed_m := least(v_speed_m + c_accel, c_max_m);
    v_speed := (v_speed_m / 1000)::int;
    v_dist := v_dist + v_speed;

    -- 5 · spawn obstacles ahead
    while v_next_x < v_dist + c_ahead loop
      v_rng := (v_rng * 48271) % 2147483647;
      if (v_dist / c_div) >= c_air_from and (v_rng % 100) < c_air_pct then
        v_rng := (v_rng * 48271) % 2147483647;
        v_kind := 2 + (v_rng % 3)::int;
        v_cnt := 1; v_w := c_air_w; v_h := c_air_h; v_oy := c_air_y[v_kind - 1];
      else
        v_rng := (v_rng * 48271) % 2147483647;
        if v_rng % 3 = 0 then
          v_rng := (v_rng * 48271) % 2147483647;
          v_cnt := 1 + (v_rng % 2)::int; v_kind := 1; v_w := v_cnt * c_tall_w; v_h := c_tall_h; v_oy := 0;
        else
          v_rng := (v_rng * 48271) % 2147483647;
          v_cnt := 1 + (v_rng % 3)::int; v_kind := 0; v_w := v_cnt * c_small_w; v_h := c_small_h; v_oy := 0;
        end if;
      end if;
      v_nobs := v_nobs + 1;
      ox[v_nobs] := v_next_x; ow[v_nobs] := v_w; oh[v_nobs] := v_h; oy[v_nobs] := v_oy;
      v_rng := (v_rng * 48271) % 2147483647;
      v_gap := c_gap_min + (v_rng % c_gap_rand)::int;
      v_next_x := v_next_x + v_w + v_speed::bigint * v_gap;
    end loop;

    -- 6 · collision
    if v_duck and v_y = 0 then v_pw := c_duck_w; v_ph := c_duck_h; else v_pw := c_stand_w; v_ph := c_stand_h; end if;
    v_pl := c_player_x + c_inset;
    v_pr := c_player_x + v_pw - c_inset;
    v_pb := v_y + c_inset;
    v_pt := v_y + v_ph - c_inset;
    v_i := v_first;
    while v_i <= v_nobs loop
      v_sx := ox[v_i] - v_dist;
      if v_sx + ow[v_i] <= v_pl then
        if v_i = v_first then v_first := v_first + 1; end if;
        v_i := v_i + 1;
        continue;
      end if;
      exit when v_sx >= v_pr;
      if oy[v_i] < v_pt and oy[v_i] + oh[v_i] > v_pb then v_dead := true; exit; end if;
      v_i := v_i + 1;
    end loop;

    -- 7 · advance
    v_tick := v_tick + 1;
    v_score := (v_dist / c_div)::int;
    exit when v_dead or v_score >= p_target;
  end loop;

  return jsonb_build_object(
    'outcome', case when v_dead then 'dead' when v_score >= p_target then 'won' else 'timeout' end,
    'ticks', v_tick, 'score', v_score);
end $$;

create or replace function game.runner_target(p_public jsonb) returns int
language sql immutable as $$
  select greatest(1, coalesce(floor((p_public ->> 'targetScore')::numeric)::int, 10000))
$$;

create or replace function game.view_runner(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'theme', coalesce(nullif(s.public_config ->> 'theme', ''), 'tungtung'),
    'targetScore', game.runner_target(s.public_config),
    'physics', game.runner_physics(s.public_config -> 'physics'),
    'best', coalesce((st ->> 'best')::int, 0),
    'runs', coalesce((st ->> 'runs')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_runner(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s         game.stages;
  st        jsonb := game.progress_state(p_player, p_stage);
  r         game.runner_runs;
  v_run_id  uuid;
  v_ticks   int;
  v_score   int;
  v_elapsed float8;
  v_res     jsonb;
  v_target  int;
  v_reason  text;
  v_status  text;
  v_best    int := coalesce((st ->> 'best')::int, 0);
begin
  select * into s from game.stages where id = p_stage;
  v_target := game.runner_target(s.public_config);

  if p_action = 'start' then
    update game.runner_runs set status = 'abandoned', finished_at = now()
    where player_id = p_player and stage_id = p_stage and status = 'running';
    insert into game.runner_runs (player_id, stage_id, seed)
    values (p_player, p_stage, game.rand_seed())
    returning * into r;
    return jsonb_build_object('solved', false, 'runId', r.id, 'seed', r.seed);
  end if;

  if p_action <> 'finish' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  begin
    v_run_id := (p_payload ->> 'runId')::uuid;
    v_ticks := (p_payload ->> 'ticks')::int;
    v_score := (p_payload ->> 'score')::int;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'bad_payload');
  end;

  select * into r from game.runner_runs
  where id = v_run_id and player_id = p_player and stage_id = p_stage
  for update;
  if not found or r.status <> 'running' then
    return jsonb_build_object('ok', false, 'error', 'run_closed');
  end if;

  v_elapsed := extract(epoch from now() - r.started_at);
  if v_ticks is null or v_ticks < 0 then
    v_reason := 'bad_ticks';
  elsif v_ticks > (v_elapsed + 3) * 60 then
    v_reason := 'faster_than_real_time';
  elsif jsonb_typeof(p_payload -> 'inputs') <> 'array' or jsonb_array_length(p_payload -> 'inputs') > 80000 then
    v_reason := 'bad_inputs';
  else
    v_res := game.runner_replay(r.seed, s.public_config -> 'physics', p_payload -> 'inputs', v_ticks + 2, v_target);
    if v_res ->> 'outcome' = 'won' then
      v_status := 'won';
    elsif v_res ->> 'outcome' = 'dead' and (v_res ->> 'ticks')::int = v_ticks and (v_res ->> 'score')::int = v_score then
      v_status := 'dead';
    elsif v_res ->> 'outcome' = 'invalid' then
      v_reason := v_res ->> 'reason';
    else
      v_reason := 'replay_mismatch';
    end if;
  end if;

  if v_status is null then
    update game.runner_runs set status = 'rejected', finished_at = now(), ticks = v_ticks, score = v_score, reason = v_reason
    where id = r.id;
    perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
      'rejected', coalesce((st ->> 'rejected')::int, 0) + 1));
    perform game.log_event(p_player, p_stage, 'runner_rejected', jsonb_build_object(
      'reason', v_reason, 'claimedScore', v_score, 'claimedTicks', v_ticks, 'replay', v_res));
    return jsonb_build_object('solved', false, 'valid', false, 'reason', v_reason, 'best', v_best);
  end if;

  v_score := (v_res ->> 'score')::int;
  v_best := greatest(v_best, v_score);
  update game.runner_runs set status = v_status, finished_at = now(), ticks = (v_res ->> 'ticks')::int, score = v_score
  where id = r.id;
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'best', v_best, 'runs', coalesce((st ->> 'runs')::int, 0) + 1, 'lastScore', v_score));
  perform game.bump_attempts(p_player, p_stage, 1);
  perform game.log_event(p_player, p_stage, 'runner_run', jsonb_build_object(
    'score', v_score, 'ticks', (v_res ->> 'ticks')::int, 'won', v_status = 'won'));

  return jsonb_build_object('solved', v_status = 'won', 'valid', true, 'score', v_score, 'best', v_best);
end $$;

create or replace function game.live_runner(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'best', coalesce((st ->> 'best')::int, 0),
    'runs', coalesce((st ->> 'runs')::int, 0),
    'rejected', coalesce((st ->> 'rejected')::int, 0),
    'lastScore', (st ->> 'lastScore')::int)
  from game.progress_state(p_player, p_stage) st
$$;

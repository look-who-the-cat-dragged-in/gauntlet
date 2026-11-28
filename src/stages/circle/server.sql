-- Stage type: circle ----------------------------------------------------------------
-- Draw a perfect circle in one stroke. The browser sends the raw stroke; the
-- score is computed here (src/stages/circle/score.ts mirrors circle_score
-- exactly for the live preview), so it can't be faked by editing the page.
--
-- Scoring, for points p0…pn-1 with segment lengths l_i:
--   centre c   = length-weighted mean of segment midpoints
--   radius R   = length-weighted mean distance of midpoints from c
--   wobble     = length-weighted mean |r_i − R| / R
--   turns      = total angle swept around c / 2π   (must be ≈ 1)
--   gap        = distance between the stroke's ends / R
--   score      = 100 · (1 − 3·wobble − 0.25·gap − 0.5·max(0, turns − 1.08)), clamped to 0…100
--
-- public_config: { body, targetScore }
-- secret_config: { attemptsPerMinute }
-- state: { best, tries }

create or replace function game.circle_score(p_points jsonb) returns jsonb
language plpgsql immutable as $$
declare
  n      int := coalesce(jsonb_array_length(p_points), 0);
  xs     float8[];
  ys     float8[];
  i      int;
  dx     float8;
  dy     float8;
  l      float8;
  big_l  float8 := 0;
  cx     float8 := 0;
  cy     float8 := 0;
  rm     float8;
  big_r  float8 := 0;
  dev    float8 := 0;
  sweep  float8 := 0;
  a0     float8;
  a1     float8;
  da     float8;
  turns  float8;
  gap    float8;
  score  float8;
begin
  if jsonb_typeof(p_points) <> 'array' or n < 16 then return jsonb_build_object('score', 0, 'reason', 'too_short'); end if;
  if n > 4000 then return jsonb_build_object('score', 0, 'reason', 'too_long'); end if;
  begin
    select array_agg((p ->> 0)::float8 order by o), array_agg((p ->> 1)::float8 order by o) into xs, ys
    from jsonb_array_elements(p_points) with ordinality as t(p, o);
  exception when others then
    return jsonb_build_object('score', 0, 'reason', 'bad_points');
  end;
  if exists (select 1 from unnest(xs || ys) v where v is null or v <> v or abs(v) > 100000) then
    return jsonb_build_object('score', 0, 'reason', 'bad_points');
  end if;

  for i in 1 .. n - 1 loop
    dx := xs[i + 1] - xs[i];
    dy := ys[i + 1] - ys[i];
    l := sqrt(dx * dx + dy * dy);
    big_l := big_l + l;
    cx := cx + l * (xs[i] + xs[i + 1]) / 2;
    cy := cy + l * (ys[i] + ys[i + 1]) / 2;
  end loop;
  if big_l < 1 then return jsonb_build_object('score', 0, 'reason', 'too_short'); end if;
  cx := cx / big_l;
  cy := cy / big_l;

  for i in 1 .. n - 1 loop
    dx := xs[i + 1] - xs[i];
    dy := ys[i + 1] - ys[i];
    l := sqrt(dx * dx + dy * dy);
    rm := sqrt(power((xs[i] + xs[i + 1]) / 2 - cx, 2) + power((ys[i] + ys[i + 1]) / 2 - cy, 2));
    big_r := big_r + l * rm;
  end loop;
  big_r := big_r / big_l;
  if big_r < 25 then return jsonb_build_object('score', 0, 'reason', 'too_small', 'radius', round(big_r::numeric, 1)); end if;

  for i in 1 .. n - 1 loop
    dx := xs[i + 1] - xs[i];
    dy := ys[i + 1] - ys[i];
    l := sqrt(dx * dx + dy * dy);
    rm := sqrt(power((xs[i] + xs[i + 1]) / 2 - cx, 2) + power((ys[i] + ys[i + 1]) / 2 - cy, 2));
    dev := dev + l * abs(rm - big_r);
    a0 := atan2(ys[i] - cy, xs[i] - cx);
    a1 := atan2(ys[i + 1] - cy, xs[i + 1] - cx);
    da := a1 - a0;
    if da > pi() then da := da - 2 * pi(); elsif da <= -pi() then da := da + 2 * pi(); end if;
    sweep := sweep + da;
  end loop;
  dev := dev / big_l / big_r;
  turns := abs(sweep) / (2 * pi());
  gap := sqrt(power(xs[n] - xs[1], 2) + power(ys[n] - ys[1], 2)) / big_r;

  if turns < 0.92 or gap > 0.6 then
    return jsonb_build_object('score', 0, 'reason', 'not_closed', 'turns', round(turns::numeric, 3), 'gap', round(gap::numeric, 3));
  end if;
  if turns > 1.3 then
    return jsonb_build_object('score', 0, 'reason', 'too_many_loops', 'turns', round(turns::numeric, 3));
  end if;

  score := 100 * (1 - 3 * dev - 0.25 * gap - 0.5 * greatest(0, turns - 1.08));
  score := greatest(0, least(100, score));
  return jsonb_build_object('score', round(score::numeric, 1), 'reason', null,
                            'wobble', round(dev::numeric, 4), 'turns', round(turns::numeric, 3),
                            'gap', round(gap::numeric, 3), 'radius', round(big_r::numeric, 1));
end $$;

create or replace function game.view_circle(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'targetScore', greatest(1, least(100, coalesce((s.public_config ->> 'targetScore')::numeric, 90))),
    'best', coalesce((st ->> 'best')::numeric, 0),
    'tries', coalesce((st ->> 'tries')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_circle(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_target numeric;
  v_wait   int;
  v_res    jsonb;
  v_score  numeric;
  v_ok     boolean;
  v_best   numeric := coalesce((st ->> 'best')::numeric, 0);
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  v_target := greatest(1, least(100, coalesce((s.public_config ->> 'targetScore')::numeric, 90)));

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;

  v_res := game.circle_score(p_payload -> 'points');
  v_score := coalesce((v_res ->> 'score')::numeric, 0);
  v_ok := v_res ->> 'reason' is null and v_score >= v_target;
  v_best := greatest(v_best, v_score);
  perform game.record_attempt(p_player, p_stage, v_score || '%' || coalesce(' (' || (v_res ->> 'reason') || ')', ''), v_ok,
    jsonb_build_object('score', v_score));
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'best', v_best, 'tries', coalesce((st ->> 'tries')::int, 0) + 1));

  return v_res || jsonb_build_object('solved', v_ok, 'best', v_best, 'target', v_target);
end $$;

create or replace function game.live_circle(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce((st ->> 'best')::numeric, 0), 'tries', coalesce((st ->> 'tries')::int, 0))
  from game.progress_state(p_player, p_stage) st
$$;

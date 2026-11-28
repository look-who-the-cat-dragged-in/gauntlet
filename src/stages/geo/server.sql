-- Stage type: geo ---------------------------------------------------------------------
-- "Pin the spot": study the photos, then drop a pin on the map. Within
-- `radiusMeters` of the secret target solves it. Optionally each miss says
-- how far off it was (hot / cold). The target never leaves the database;
-- guesses are rate-limited so nobody can carpet-bomb the map.
--
-- public_config: { body, images, center: { lat, lng }, zoom, tiles: 'map' | 'satellite',
--                  showDistance, showRadius, units: 'imperial' | 'metric' }
-- secret_config: { target: { lat, lng }, radiusMeters, attemptsPerMinute }
-- state: { guesses: [{ lat, lng, d, by, at }], best }

-- Great-circle distance in metres (haversine, mean Earth radius).
create or replace function game.haversine_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable parallel safe as $$
  select 2 * 6371008.8 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

create or replace function game.geo_public(p_stage uuid, p_player uuid, st jsonb) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'images', coalesce(s.public_config -> 'images', '[]'::jsonb),
    'center', coalesce(s.public_config -> 'center', '{"lat": 38.2668, "lng": -77.1830}'::jsonb),
    'zoom', greatest(1, least(19, coalesce((s.public_config ->> 'zoom')::int, 13))),
    'tiles', case when s.public_config ->> 'tiles' = 'satellite' then 'satellite' else 'map' end,
    'units', case when s.public_config ->> 'units' = 'metric' then 'metric' else 'imperial' end,
    'showDistance', coalesce((s.public_config ->> 'showDistance')::boolean, true),
    'radiusMeters', case when coalesce((s.public_config ->> 'showRadius')::boolean, true)
                         then greatest(1, coalesce((s.secret_config ->> 'radiusMeters')::float8, 402)) end,
    'best', case when coalesce((s.public_config ->> 'showDistance')::boolean, true) then (st ->> 'best')::float8 end,
    'guesses', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'lat', g ->> 'lat', 'lng', g ->> 'lng',
               'd', case when coalesce((s.public_config ->> 'showDistance')::boolean, true) then g -> 'd' end,
               'by', game.player_name((g ->> 'by')::uuid)) order by o), '[]'::jsonb)
      from jsonb_array_elements(coalesce(st -> 'guesses', '[]'::jsonb)) with ordinality as x(g, o)))
  from game.stages s where s.id = p_stage
$$;

create or replace function game.view_geo(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select game.geo_public(p_stage, p_player, game.progress_state(p_player, p_stage))
$$;

create or replace function game.act_geo(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  st      jsonb := game.progress_state(p_player, p_stage);
  v_lat   float8;
  v_lng   float8;
  v_tlat  float8;
  v_tlng  float8;
  v_rad   float8;
  v_d     float8;
  v_ok    boolean;
  v_wait  int;
  v_hist  jsonb;
begin
  if p_action = 'status' then
    return jsonb_build_object('solved', false, 'state', game.geo_public(p_stage, p_player, st));
  end if;
  if p_action <> 'guess' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;

  begin
    v_lat := (p_payload ->> 'lat')::float8;
    v_lng := (p_payload ->> 'lng')::float8;
  exception when others then
    v_lat := null;
  end;
  if v_lat is null or v_lng is null or v_lat < -90 or v_lat > 90 or v_lng < -540 or v_lng > 540 then
    return jsonb_build_object('ok', false, 'error', 'bad_point');
  end if;
  v_lng := ((v_lng + 180)::numeric % 360 + 360)::numeric % 360 - 180;   -- the map can wrap around

  v_tlat := (s.secret_config -> 'target' ->> 'lat')::float8;
  v_tlng := (s.secret_config -> 'target' ->> 'lng')::float8;
  if v_tlat is null or v_tlng is null then return jsonb_build_object('ok', false, 'error', 'no_target'); end if;
  v_rad := greatest(1, coalesce((s.secret_config ->> 'radiusMeters')::float8, 402));

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;

  v_d := game.haversine_m(v_lat, v_lng, v_tlat, v_tlng);
  v_ok := v_d <= v_rad;
  perform game.record_attempt(p_player, p_stage, round(v_lat::numeric, 5) || ', ' || round(v_lng::numeric, 5), v_ok,
    jsonb_build_object('meters', round(v_d)));

  -- Keep the last 30 pins so the whole team can see where they've looked.
  v_hist := coalesce(st -> 'guesses', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
    'lat', round(v_lat::numeric, 6), 'lng', round(v_lng::numeric, 6), 'd', round(v_d), 'by', p_player, 'at', now()));
  if jsonb_array_length(v_hist) > 30 then
    v_hist := (select jsonb_agg(g order by o) from jsonb_array_elements(v_hist) with ordinality as x(g, o)
               where o > jsonb_array_length(v_hist) - 30);
  end if;
  st := st || jsonb_build_object('guesses', v_hist,
    'best', least(coalesce((st ->> 'best')::float8, v_d), v_d));
  perform game.set_progress_state(p_player, p_stage, st);

  return jsonb_build_object('solved', v_ok, 'correct', v_ok,
    'distance', case when coalesce((s.public_config ->> 'showDistance')::boolean, true) then round(v_d) end,
    'state', game.geo_public(p_stage, p_player, st));
end $$;

create or replace function game.live_geo(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'guesses', jsonb_array_length(coalesce(st -> 'guesses', '[]'::jsonb)),
    'best', (st ->> 'best')::float8)
  from game.progress_state(p_player, p_stage) st
$$;

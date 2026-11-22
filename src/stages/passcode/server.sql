-- Stage type: passcode -------------------------------------------------------------
-- Brute-force a random numeric code before it changes.
--   fixed  · one code of `digits` digits that re-rolls every `intervalSeconds`
--   choice · the player picks a tier ({digits, seconds}); a round starts with a
--            fresh code and ends when its timer runs out
-- Codes come from the CSPRNG and never leave the database. Guess rate is capped
-- per minute (secret_config.attemptsPerMinute) so scripts gain little.

create or replace function game.passcode_new_code(p_digits int) returns text
language sql volatile as $$
  select lpad((game.rand_u56() % power(10, p_digits)::bigint)::text, p_digits, '0')
$$;

create or replace function game.passcode_tiers(p_public jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'digits', least(12, greatest(1, coalesce((t ->> 'digits')::int, 4))),
           'seconds', greatest(5, coalesce((t ->> 'seconds')::int, 3600)))
         order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_public -> 'tiers', '[]'::jsonb)) with ordinality as x(t, o)
$$;

-- Bring the stored state up to date (re-roll expired codes) and persist it.
create or replace function game.passcode_sync(p_stage uuid, p_player uuid) returns jsonb
language plpgsql as $$
declare
  s          game.stages;
  st         jsonb := game.progress_state(p_player, p_stage);
  v_mode     text;
  v_now      float8 := game.epoch();
  v_digits   int;
  v_interval int;
  v_anchor   float8;
  v_period   bigint;
begin
  select * into s from game.stages where id = p_stage;
  v_mode := case when s.public_config ->> 'mode' = 'choice' then 'choice' else 'fixed' end;

  if v_mode = 'fixed' then
    v_digits := least(12, greatest(1, coalesce((s.public_config ->> 'digits')::int, 4)));
    v_interval := greatest(10, coalesce((s.public_config ->> 'intervalSeconds')::int, 86400));
    if st ->> 'mode' is distinct from 'fixed'
       or (st ->> 'digits')::int is distinct from v_digits
       or (st ->> 'interval')::int is distinct from v_interval
       or st ->> 'anchor' is null then
      st := st || jsonb_build_object('mode', 'fixed', 'digits', v_digits, 'interval', v_interval,
        'anchor', v_now, 'period', 0, 'code', game.passcode_new_code(v_digits), 'attempts', 0,
        'rounds', coalesce((st ->> 'rounds')::int, 0) + 1);
    end if;
    v_anchor := (st ->> 'anchor')::float8;
    v_period := floor((v_now - v_anchor) / v_interval)::bigint;
    if v_period <> (st ->> 'period')::bigint then
      perform game.log_event(p_player, p_stage, 'passcode_reset',
        jsonb_build_object('attempts', coalesce((st ->> 'attempts')::int, 0)));
      st := st || jsonb_build_object('period', v_period, 'code', game.passcode_new_code(v_digits),
        'attempts', 0, 'rounds', coalesce((st ->> 'rounds')::int, 0) + 1);
    end if;
    st := st || jsonb_build_object('active', true, 'expiresAt', v_anchor + (v_period + 1) * v_interval);
  else
    if st ->> 'mode' is distinct from 'choice' then
      st := jsonb_build_object('mode', 'choice', 'active', false, 'rounds', coalesce((st ->> 'rounds')::int, 0));
    end if;
    if coalesce((st ->> 'active')::boolean, false) and (st ->> 'expiresAt')::float8 <= v_now then
      perform game.log_event(p_player, p_stage, 'passcode_expired', jsonb_build_object(
        'tier', st -> 'tier', 'digits', st -> 'digits', 'attempts', coalesce((st ->> 'attempts')::int, 0)));
      st := st || jsonb_build_object('active', false);
    end if;
  end if;

  perform game.set_progress_state(p_player, p_stage, st);
  return st;
end $$;

create or replace function game.passcode_public(p_stage uuid, p_player uuid, st jsonb) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'mode', coalesce(st ->> 'mode', 'fixed'),
    'active', coalesce((st ->> 'active')::boolean, false),
    'digits', case when coalesce((st ->> 'active')::boolean, false) then (st ->> 'digits')::int end,
    'expiresAt', case when coalesce((st ->> 'active')::boolean, false) then round((st ->> 'expiresAt')::float8 * 1000)::bigint end,
    'attempts', coalesce((st ->> 'attempts')::int, 0),
    'tier', st -> 'tier',
    'tiers', game.passcode_tiers(s.public_config),
    'serverNow', round(game.epoch() * 1000)::bigint)
  from game.stages s where s.id = p_stage
$$;

create or replace function game.view_passcode(p_stage uuid, p_player uuid) returns jsonb
language sql as $$
  select game.passcode_public(p_stage, p_player, game.passcode_sync(p_stage, p_player))
$$;

create or replace function game.act_passcode(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb;
  v_now    float8 := game.epoch();
  v_tiers  jsonb;
  v_tier   int;
  v_t      jsonb;
  v_guess  text := btrim(coalesce(p_payload ->> 'code', ''));
  v_limit  int;
  v_rl0    float8;
  v_rln    int;
  v_hit    boolean;
begin
  select * into s from game.stages where id = p_stage;
  st := game.passcode_sync(p_stage, p_player);

  if p_action = 'status' then
    return jsonb_build_object('solved', false, 'state', game.passcode_public(p_stage, p_player, st));
  end if;

  if p_action = 'choose' then
    if st ->> 'mode' <> 'choice' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
    v_tiers := game.passcode_tiers(s.public_config);
    v_tier := (p_payload ->> 'tier')::int;
    if v_tier is null or v_tier < 0 or v_tier >= jsonb_array_length(v_tiers) then
      return jsonb_build_object('ok', false, 'error', 'bad_tier');
    end if;
    v_t := v_tiers -> v_tier;
    st := st || jsonb_build_object('active', true, 'tier', v_tier, 'digits', (v_t ->> 'digits')::int,
      'code', game.passcode_new_code((v_t ->> 'digits')::int), 'attempts', 0,
      'startedAt', v_now, 'expiresAt', v_now + (v_t ->> 'seconds')::int,
      'rounds', coalesce((st ->> 'rounds')::int, 0) + 1);
    perform game.set_progress_state(p_player, p_stage, st);
    perform game.log_event(p_player, p_stage, 'passcode_round', jsonb_build_object(
      'tier', v_tier, 'digits', v_t -> 'digits', 'seconds', v_t -> 'seconds'));
    return jsonb_build_object('solved', false, 'state', game.passcode_public(p_stage, p_player, st));
  end if;

  if p_action <> 'guess' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  if not coalesce((st ->> 'active')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'no_round', 'state', game.passcode_public(p_stage, p_player, st));
  end if;
  if v_guess !~ '^[0-9]+$' or length(v_guess) <> (st ->> 'digits')::int then
    return jsonb_build_object('ok', false, 'error', 'format');
  end if;

  v_limit := greatest(1, coalesce((s.secret_config ->> 'attemptsPerMinute')::int, 30));
  v_rl0 := coalesce((st ->> 'rlStart')::float8, 0);
  v_rln := coalesce((st ->> 'rlCount')::int, 0);
  if v_now - v_rl0 >= 60 then v_rl0 := v_now; v_rln := 0; end if;
  if v_rln >= v_limit then
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'retryAfter', greatest(1, ceil(60 - (v_now - v_rl0)))::int);
  end if;

  v_hit := v_guess = st ->> 'code';
  st := st || jsonb_build_object('rlStart', v_rl0, 'rlCount', v_rln + 1,
                                 'attempts', coalesce((st ->> 'attempts')::int, 0) + 1);
  perform game.set_progress_state(p_player, p_stage, st);
  perform game.record_attempt(p_player, p_stage, v_guess, v_hit,
    jsonb_build_object('digits', (st ->> 'digits')::int));

  return jsonb_build_object('solved', v_hit, 'correct', v_hit,
                            'state', game.passcode_public(p_stage, p_player, st));
end $$;

create or replace function game.live_passcode(p_stage uuid, p_player uuid) returns jsonb
language plpgsql as $$
declare st jsonb := game.passcode_sync(p_stage, p_player);
begin
  return jsonb_build_object(
    'mode', st ->> 'mode', 'active', coalesce((st ->> 'active')::boolean, false),
    'code', case when coalesce((st ->> 'active')::boolean, false) then st ->> 'code' end,
    'digits', (st ->> 'digits')::int,
    'expiresAt', case when coalesce((st ->> 'active')::boolean, false) then round((st ->> 'expiresAt')::float8 * 1000)::bigint end,
    'attempts', coalesce((st ->> 'attempts')::int, 0),
    'tier', st -> 'tier', 'rounds', coalesce((st ->> 'rounds')::int, 0));
end $$;

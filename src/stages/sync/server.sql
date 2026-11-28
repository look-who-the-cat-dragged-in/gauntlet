-- Stage type: sync ------------------------------------------------------------------
-- "In sync": every member of the team presses their button at the same moment.
-- Each phone lines its clock up with the server (public.player_clock, NTP
-- style) and reports *when* the press happened in server time. Once every
-- member has pressed, the spread between the earliest and latest press must be
-- within `toleranceMs`. `rounds` successes in a row solve it; a miss resets
-- the streak. A press waits `windowMs` for the others before it expires.
--
-- A solo team (or the control panel's preview) is a team of one, so a single
-- press always counts — test it with a two-person playtest team.
--
-- Honest limit: the press time comes from the phone, so someone who rewrote
-- the page could fake it. Everything else (who pressed, the window, the
-- tolerance, the streak) is decided here.
--
-- public_config: { body, toleranceMs, rounds, label }
-- secret_config: { windowMs }
-- state: { presses: { <player>: { t, at } }, streak, best, seq, last: { spread, ok, at, order } }

-- Who has to press: the team's real members (or just the preview player).
create or replace function game.sync_members(p_player uuid) returns uuid[]
language sql stable as $$
  select coalesce(array_agg(p.id order by p.created_at), '{}')
  from game.players p
  where p.team_id = game.team_of(p_player) and (not p.is_preview or p.id = p_player)
$$;

create or replace function game.sync_now_ms() returns float8
language sql volatile as $$
  select extract(epoch from clock_timestamp())::float8 * 1000
$$;

create or replace function game.sync_public(p_stage uuid, p_player uuid, st jsonb) returns jsonb
language sql volatile as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'toleranceMs', greatest(1, coalesce((s.public_config ->> 'toleranceMs')::int, 100)),
    'rounds', greatest(1, coalesce((s.public_config ->> 'rounds')::int, 1)),
    'label', coalesce(nullif(s.public_config ->> 'label', ''), 'Press'),
    'windowMs', greatest(1000, coalesce((s.secret_config ->> 'windowMs')::int, 4000)),
    'streak', coalesce((st ->> 'streak')::int, 0),
    'best', coalesce((st ->> 'best')::int, 0),
    'seq', coalesce((st ->> 'seq')::int, 0),
    'last', st -> 'last',
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.display_name, 'me', p.id = p_player,
               'here', p.id = p_player or exists (
                 select 1 from game.sessions x
                 where x.player_id = p.id and x.ended_at is null and x.viewing_stage_id = p_stage
                   and x.viewing_at > now() - interval '8 seconds'),
               'pressed', (st -> 'presses' -> (p.id::text)) is not null)
             order by p.id = p_player desc, p.created_at), '[]'::jsonb)
      from game.players p where p.id = any(game.sync_members(p_player))),
    'serverNow', round(game.sync_now_ms())::bigint)
  from game.stages s where s.id = p_stage
$$;

create or replace function game.view_sync(p_stage uuid, p_player uuid) returns jsonb
language sql volatile as $$
  select game.sync_public(p_stage, p_player, game.progress_state(p_player, p_stage))
$$;

create or replace function game.act_sync(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s         game.stages;
  st        jsonb := game.progress_state(p_player, p_stage);
  v_now     float8 := game.sync_now_ms();
  v_t       float8;
  v_window  int;
  v_tol     int;
  v_rounds  int;
  v_members uuid[];
  v_presses jsonb;
  v_fresh   jsonb := '{}'::jsonb;
  v_k       text;
  v_v       jsonb;
  v_min     float8;
  v_max     float8;
  v_spread  int;
  v_ok      boolean;
  v_streak  int;
  v_order   jsonb;
  v_solved  boolean := false;
begin
  select * into s from game.stages where id = p_stage;
  v_window := greatest(1000, coalesce((s.secret_config ->> 'windowMs')::int, 4000));
  v_tol := greatest(1, coalesce((s.public_config ->> 'toleranceMs')::int, 100));
  v_rounds := greatest(1, coalesce((s.public_config ->> 'rounds')::int, 1));

  -- Forget presses that waited too long for the others.
  for v_k, v_v in select * from jsonb_each(coalesce(st -> 'presses', '{}'::jsonb)) loop
    if (v_v ->> 'at')::float8 >= v_now - v_window then v_fresh := v_fresh || jsonb_build_object(v_k, v_v); end if;
  end loop;
  if v_fresh is distinct from coalesce(st -> 'presses', '{}'::jsonb) then
    st := st || jsonb_build_object('presses', v_fresh);
    perform game.set_progress_state(p_player, p_stage, st);
  end if;

  if p_action = 'status' then
    return jsonb_build_object('solved', false, 'state', game.sync_public(p_stage, p_player, st));
  end if;
  if p_action <> 'press' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  begin
    v_t := (p_payload ->> 't')::float8;
  exception when others then
    v_t := null;
  end;
  -- The press must have happened in the last few seconds (and not in the future).
  if v_t is null or v_t > v_now + 750 or v_t < v_now - 3000 then
    return jsonb_build_object('ok', false, 'error', 'bad_time', 'state', game.sync_public(p_stage, p_player, st));
  end if;
  -- One press per person per beat: ignore a double tap.
  if (v_fresh -> (p_player::text) ->> 'at')::float8 > v_now - 350 then
    return jsonb_build_object('ok', false, 'error', 'too_fast', 'state', game.sync_public(p_stage, p_player, st));
  end if;

  v_presses := v_fresh || jsonb_build_object(p_player::text, jsonb_build_object('t', v_t, 'at', v_now));
  v_members := game.sync_members(p_player);

  if exists (select 1 from unnest(v_members) m where (v_presses -> (m::text)) is null) then
    -- Still waiting for somebody.
    st := st || jsonb_build_object('presses', v_presses);
    perform game.set_progress_state(p_player, p_stage, st);
    return jsonb_build_object('solved', false, 'waiting', true, 'state', game.sync_public(p_stage, p_player, st));
  end if;

  -- Everyone has pressed: judge the round.
  select min((v_presses -> (m::text) ->> 't')::float8), max((v_presses -> (m::text) ->> 't')::float8)
    into v_min, v_max
  from unnest(v_members) m;
  v_spread := round(v_max - v_min)::int;
  v_ok := v_spread <= v_tol;
  v_streak := case when v_ok then coalesce((st ->> 'streak')::int, 0) + 1 else 0 end;
  select jsonb_agg(jsonb_build_object('id', m, 'name', game.player_name(m),
                                      'offset', round((v_presses -> (m::text) ->> 't')::float8 - v_min)::int)
                   order by (v_presses -> (m::text) ->> 't')::float8)
    into v_order
  from unnest(v_members) m;

  st := st || jsonb_build_object(
    'presses', '{}'::jsonb,
    'streak', v_streak,
    'best', greatest(v_streak, coalesce((st ->> 'best')::int, 0)),
    'seq', coalesce((st ->> 'seq')::int, 0) + 1,
    'last', jsonb_build_object('spread', v_spread, 'ok', v_ok, 'at', round(v_now)::bigint, 'order', v_order));
  perform game.set_progress_state(p_player, p_stage, st);
  perform game.record_attempt(p_player, p_stage, v_spread || ' ms', v_ok,
    jsonb_build_object('spread', v_spread, 'streak', v_streak, 'tolerance', v_tol));
  v_solved := v_streak >= v_rounds;
  -- An exact tie is worth noting for the control panel.
  if v_spread = 0 and cardinality(v_members) > 1 then
    perform game.log_event(p_player, p_stage, 'sync_perfect', jsonb_build_object('order', v_order));
  end if;

  return jsonb_build_object('solved', v_solved, 'round', true, 'spread', v_spread, 'ok', v_ok,
                            'state', game.sync_public(p_stage, p_player, st));
end $$;

create or replace function game.live_sync(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'streak', coalesce((st ->> 'streak')::int, 0),
    'best', coalesce((st ->> 'best')::int, 0),
    'rounds', coalesce((st ->> 'seq')::int, 0),
    'lastSpread', (st -> 'last' ->> 'spread')::int)
  from game.progress_state(p_player, p_stage) st
$$;

-- ---------------------------------------------------------------------------
-- 30 · Player API (callable with the public anon key)
-- Every function takes the player's session token and decides server-side
-- what they are allowed to see. Nothing about future sections — not their
-- titles, content, answers or even how many exist — leaves the database, and
-- the finale location is only sent once the whole team has finished.
-- ---------------------------------------------------------------------------

create or replace function public.ping() returns text
language sql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$ select 'ok'::text $$;

-- Server wall-clock in epoch milliseconds. The "In sync" challenge uses it to
-- line up both players' clocks (NTP-style: several pings, keep the fastest).
create or replace function public.player_clock() returns bigint
language sql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$ select round(extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- Public branding for the sign-in screen (no token needed).
create or replace function public.player_game() returns jsonb
language sql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
  select jsonb_build_object('title', title, 'tagline', tagline, 'signinNote', signin_note)
  from game.settings where id = 1
$$;

create or replace function public.player_login(p_username text, p_key text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_key      text := game.normalize_key(p_key);
  v_player   game.players;
  v_fails    int;
  v_oldest   timestamptz;
  v_token    text;
  v_replaced int;
begin
  -- Throttle guessing: 10 failures per username per 15 minutes.
  select count(*), min(created_at) into v_fails, v_oldest
  from (
    select created_at from game.login_attempts
    where username = v_username and not ok and created_at > now() - interval '15 minutes'
    order by created_at desc limit 10
  ) recent;
  if v_fails >= 10 then
    return jsonb_build_object('ok', false, 'error', 'throttled',
      'retryAfter', greatest(1, ceil(extract(epoch from (v_oldest + interval '15 minutes') - now())))::int);
  end if;

  select * into v_player from game.players
  where username = v_username and not is_preview;

  if not found or v_key = '' or extensions.crypt(v_key, v_player.key_hash) <> v_player.key_hash then
    insert into game.login_attempts (username, ok, ip) values (v_username, false, game.client_ip());
    if v_player.id is not null then
      perform game.log_event(v_player.id, null, 'login_failed',
        jsonb_build_object('key', left(v_key, 64), 'ip', game.client_ip()));
    end if;
    return jsonb_build_object('ok', false, 'error', 'invalid_credentials');
  end if;

  insert into game.login_attempts (username, ok, ip) values (v_username, true, game.client_ip());

  -- One device per person at a time.
  update game.sessions set ended_at = now(), end_reason = 'replaced'
  where player_id = v_player.id and ended_at is null;
  get diagnostics v_replaced = row_count;

  v_token := game.new_token();
  insert into game.sessions (player_id, token_hash, user_agent, ip)
  values (v_player.id, game.hash_token(v_token), game.client_ua(), game.client_ip());

  if v_player.started_at is null then
    -- First sign-in ever: this may be the moment the team's gate opens, so
    -- nudge any teammate who is sitting on the waiting screen.
    update game.players set started_at = now() where id = v_player.id returning * into v_player;
    perform game.touch_team(v_player.team_id);
    perform game.log_event(v_player.id, null, 'joined', '{}'::jsonb);
  end if;

  perform game.log_event(v_player.id, null, 'login',
    jsonb_build_object('ip', game.client_ip(), 'userAgent', game.client_ua(), 'replacedSessions', v_replaced));

  return jsonb_build_object('ok', true, 'token', v_token, 'player', game.player_json(v_player));
end $$;

create or replace function public.player_logout(p_token text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.sessions;
begin
  select * into s from game.sessions where token_hash = game.hash_token(p_token) and ended_at is null;
  if found then
    update game.sessions set ended_at = now(), end_reason = 'signed_out' where id = s.id;
    perform game.log_event(s.player_id, null, 'logout', '{}'::jsonb);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- What's on the team's board: every live stage in the sections they've reached,
-- solved ones included (ticked off, with who did it), plus who's on what now.
create or replace function game.team_board(p_team uuid, p_me uuid) returns jsonb
language sql stable as $$
  with cur as (select game.team_current_phase(p_team) as phase),
  rows as (
    select s.id, s.type, s.title, s.placement, pl.ord, pl.phase,
           g.solved_at, g.solved_by, g.solved_by_player, g.first_opened_at
    from game.stage_plan(game.campaign_of_team(p_team)) pl
    join game.stages s on s.id = pl.stage_id
    left join game.team_progress g on g.team_id = p_team and g.stage_id = s.id
    cross join cur
    where cur.phase is null or pl.phase <= cur.phase
  ),
  viewers as (
    select x.viewing_stage_id as stage_id,
           jsonb_agg(distinct jsonb_build_object('id', p.id, 'name', p.display_name)) as who
    from game.sessions x join game.players p on p.id = x.player_id
    where p.team_id = p_team and not p.is_preview and x.ended_at is null
      and x.viewing_stage_id is not null and x.last_seen_at > now() - interval '80 seconds'
    group by x.viewing_stage_id
  )
  select jsonb_build_object(
    'phase', (select phase from cur),
    'solved', (select count(*) from rows where solved_at is not null),
    -- Styles that need the total (a progress meter) turn show_stage_total on
    -- through ThemeModule.requires; the server just follows the setting.
    'total', case when st.show_stage_total then game.live_stage_count(st.id) end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'type', r.type, 'title', r.title,
               'number', case when st.show_stage_numbers then r.ord end,
               'phase', r.phase,
               'placement', coalesce(r.placement, '{}'::jsonb),
               'solved', r.solved_at is not null,
               'solvedAt', r.solved_at,
               'solvedBy', case when r.solved_by = 'gm' then 'gm' else game.player_name(r.solved_by_player) end,
               'solvedByMe', coalesce(r.solved_by_player = p_me, false),
               'openedAt', r.first_opened_at,
               'here', coalesce(v.who, '[]'::jsonb))
             order by r.ord)
      from rows r left join viewers v on v.stage_id = r.id), '[]'::jsonb))
  from game.campaigns st where st.id = game.campaign_of_team(p_team)
$$;

-- The fields every player_state response carries.
create or replace function game.player_envelope(p_player uuid, p_status text) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'status', p_status,
    'player', game.player_json(p),
    'team', game.team_json(p.team_id, p.id),
    'game', game.game_json((select campaign_id from game.teams where id = p.team_id)),
    'messages', case when p.is_preview then '[]'::jsonb else game.player_messages(p.id) end,
    'stamp', game.player_stamp(p.id))
  from game.players p where p.id = p_player
$$;

-- Everything the player app needs to render the current screen.
--   waiting  · their team is still missing someone (the gate is closed)
--   board    · board mode, nothing open: here's the list of challenges
--   playing  · `stage` is open (the one they asked for, or path mode's next)
--   complete · the team has solved every live stage: finish screen + finale
--   empty    · no live stages yet
--   preview_done · the control panel's preview player solved their stage
-- Pass p_stage_id to open a stage from the board. If it's no longer open
-- (usually because a teammate just solved it) you get the board back with
-- `closed` explaining what happened.
drop function if exists public.player_state(text);
create or replace function public.player_state(p_token text, p_stage_id uuid default null) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_player   game.players;
  v_team     game.teams;
  v_settings game.campaigns;   -- the team's puzzle (v3: was the global settings row)
  v_avail    uuid[];
  v_open     uuid;
  v_stage    game.stages;
  v_tp       game.team_progress;
  v_first    boolean;
  v_closed   jsonb;
  v_board    jsonb;
begin
  v_player := game.session_player(p_token);
  select * into v_team from game.teams where id = v_player.team_id;
  select * into v_settings from game.campaigns where id = v_team.campaign_id;

  -- The gate: nothing opens until every member has signed in at least once.
  if not game.team_gate_open(v_team.id) then
    perform game.set_viewing(v_player.id, null);
    return game.player_envelope(v_player.id, 'waiting');
  end if;

  if v_team.unlocked_at is null and not v_team.is_preview then
    update game.teams set unlocked_at = now(), revision = revision + 1 where id = v_team.id
    returning * into v_team;
    perform game.log_team_event(v_team.id, null, 'team_unlocked', jsonb_build_object('by', v_player.id));
  end if;

  v_avail := game.team_available_ids(v_team.id);
  -- Remember when each stage first became available to them.
  insert into game.team_progress (team_id, stage_id)
  select v_team.id, x from unnest(v_avail) x
  on conflict (team_id, stage_id) do nothing;

  if cardinality(v_avail) = 0 then
    perform game.set_viewing(v_player.id, null);
    if v_team.is_preview then
      return game.player_envelope(v_player.id, 'preview_done') || jsonb_build_object(
        'stage', (select jsonb_build_object('id', s.id, 'title', s.title) from game.stages s where s.id = v_player.forced_stage_id));
    end if;
    if game.live_stage_count(v_team.campaign_id) = 0 then
      return game.player_envelope(v_player.id, 'empty');
    end if;

    if v_team.completed_at is null then
      update game.teams set completed_at = now(), revision = revision + 1 where id = v_team.id
      returning * into v_team;
      update game.players set completed_at = now() where team_id = v_team.id and completed_at is null;
      perform game.log_team_event(v_team.id, null, 'completed', jsonb_build_object(
        'seconds', extract(epoch from now() - coalesce(v_team.unlocked_at, now()))::int, 'by', v_player.id));
    end if;
    return game.player_envelope(v_player.id, 'complete') || jsonb_build_object(
      'board', game.team_board(v_team.id, v_player.id),
      'complete', jsonb_build_object(
        'title', game.render_tokens(v_settings.complete_title, v_player.id),
        'body', game.render_tokens(v_settings.complete_body, v_player.id),
        'image', v_settings.complete_image,
        'startedAt', v_team.unlocked_at,
        'completedAt', v_team.completed_at,
        'finale', case when v_settings.finale_lat is not null and v_settings.finale_lng is not null then
          jsonb_build_object(
            'lat', v_settings.finale_lat,
            'lng', v_settings.finale_lng,
            'label', game.render_tokens(v_settings.finale_label, v_player.id),
            'note', game.render_tokens(v_settings.finale_note, v_player.id),
            'mapLink', v_settings.finale_map_link) end));
  end if;

  if v_settings.play_mode = 'path' or v_team.is_preview then
    v_open := v_avail[1];
  elsif p_stage_id is not null and p_stage_id = any(v_avail) then
    v_open := p_stage_id;
  elsif p_stage_id is not null then
    select jsonb_build_object(
             'id', s.id, 'title', s.title,
             'solved', g.solved_at is not null,
             'solvedBy', case when g.solved_by = 'gm' then 'gm' else game.player_name(g.solved_by_player) end,
             'solvedByMe', coalesce(g.solved_by_player = v_player.id, false))
      into v_closed
    from game.stages s
    left join game.team_progress g on g.team_id = v_team.id and g.stage_id = s.id
    where s.id = p_stage_id;
  end if;

  v_board := case when v_settings.play_mode = 'board' and not v_team.is_preview
                  then game.team_board(v_team.id, v_player.id) end;

  if v_open is null then
    perform game.set_viewing(v_player.id, null);
    return game.player_envelope(v_player.id, 'board')
      || jsonb_build_object('board', v_board, 'closed', v_closed);
  end if;

  select * into v_stage from game.stages where id = v_open;
  v_first := game.ensure_member_progress(v_player.id, v_open);
  update game.team_progress set first_opened_at = coalesce(first_opened_at, now())
  where team_id = v_team.id and stage_id = v_open
  returning * into v_tp;
  perform game.set_viewing(v_player.id, v_open);
  if v_first then
    perform game.log_event(v_player.id, v_open, 'stage_opened', '{}'::jsonb);
    perform game.fire_scripted(v_player.id, v_open, 'open');
  end if;

  return game.player_envelope(v_player.id, 'playing') || jsonb_build_object(
    'board', v_board,
    'stage', jsonb_build_object(
      'id', v_stage.id,
      'type', v_stage.type,
      'title', v_stage.title,
      'number', case when v_settings.show_stage_numbers then game.stage_number(v_stage.id) end,
      'total', case when v_settings.show_stage_total then game.live_stage_count(v_team.campaign_id) end,
      'placement', coalesce(v_stage.placement, '{}'::jsonb),
      'isDraft', not v_stage.enabled,
      'startedAt', v_tp.first_opened_at,
      'view', game.dispatch_view(v_stage, v_player.id),
      'hints', (
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'createdAt', m.created_at)
                                  order by m.created_at), '[]'::jsonb)
        from game.messages m
        where m.player_id = v_player.id and m.stage_id = v_stage.id and m.kind = 'hint')));
end $$;

-- Lightweight poll: keeps the session alive, accrues active time on the stage
-- the player has open, reports teammates' presence, and tells the client
-- whether anything changed.
drop function if exists public.player_heartbeat(text, boolean);
create or replace function public.player_heartbeat(p_token text, p_visible boolean default true, p_stage_id uuid default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  s       game.sessions;
  v_team  uuid;
  v_avail uuid[];
  v_view  uuid;
  v_add   int;
begin
  s := game.session_resolve(p_token);
  v_team := game.team_of(s.player_id);
  v_avail := game.team_available_ids(v_team);
  if p_stage_id is not null and p_stage_id = any(v_avail) then v_view := p_stage_id; end if;

  if coalesce(p_visible, true) then
    if s.last_active_at is not null and v_view is not null then
      v_add := round(least(greatest(extract(epoch from now() - s.last_active_at), 0), 45))::int;
      if v_add > 0 then
        perform game.ensure_member_progress(s.player_id, v_view);
        update game.member_progress set active_seconds = active_seconds + v_add
        where player_id = s.player_id and stage_id = v_view;
        update game.team_progress set active_seconds = active_seconds + v_add
        where team_id = v_team and stage_id = v_view;
        perform game.fire_scripted(s.player_id, v_view, 'minutes');
      end if;
    end if;
    update game.sessions set last_seen_at = now(), last_active_at = now(), viewing_stage_id = v_view, viewing_at = now()
    where id = s.id;
  else
    update game.sessions set last_seen_at = now(), last_active_at = null, viewing_stage_id = v_view, viewing_at = now()
    where id = s.id;
  end if;

  return jsonb_build_object(
    'stamp', game.player_stamp(s.player_id),
    'stageId', v_avail[1],
    'available', to_jsonb(v_avail),
    'team', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id) || game.presence_json(p.id) order by p.created_at), '[]'::jsonb)
             from game.players p where p.team_id = v_team and not p.is_preview),
    'unseen', (select count(*) from game.messages where player_id = s.player_id and seen_at is null));
end $$;

-- Every interaction with a stage goes through here. The stage type's
-- act_<type> function decides whether it is solved; this function owns the
-- bookkeeping (availability, locking, timing, events, scripted messages) so
-- types cannot get it wrong. The team's progress row is locked for the call,
-- so two teammates acting at the same moment are applied one after the other.
create or replace function public.player_act(p_token text, p_stage_id uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_player game.players;
  v_team   uuid;
  v_avail  uuid[];
  v_stage  game.stages;
  v_tp     game.team_progress;
  v_result jsonb;
  v_before int;
  v_after  int;
  v_secs   int;
  v_nudge  int := 0;
begin
  v_player := game.session_player(p_token);
  v_team := v_player.team_id;

  if p_action is null or p_action !~ '^[a-z_]{1,32}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;

  v_avail := game.team_available_ids(v_team);
  if p_stage_id is null or not (p_stage_id = any(v_avail)) then
    select * into v_tp from game.team_progress where team_id = v_team and stage_id = p_stage_id;
    if found and v_tp.solved_at is not null then
      return jsonb_build_object('ok', true, 'solved', true, 'already', true,
        'solvedBy', case when v_tp.solved_by = 'gm' then 'gm' else game.player_name(v_tp.solved_by_player) end,
        'solvedByMe', coalesce(v_tp.solved_by_player = v_player.id, false));
    end if;
    return jsonb_build_object('ok', false, 'error',
      case when game.team_gate_open(v_team) then 'stale_stage' else 'waiting' end);
  end if;

  select * into v_stage from game.stages where id = p_stage_id;

  insert into game.team_progress (team_id, stage_id) values (v_team, p_stage_id)
  on conflict (team_id, stage_id) do nothing;
  select * into v_tp from game.team_progress
  where team_id = v_team and stage_id = p_stage_id
  for update;

  -- A teammate may have solved it while this request waited for the lock.
  if v_tp.solved_at is not null then
    return jsonb_build_object('ok', true, 'solved', true, 'already', true,
      'solvedBy', game.player_name(v_tp.solved_by_player),
      'solvedByMe', coalesce(v_tp.solved_by_player = v_player.id, false));
  end if;

  perform game.ensure_member_progress(v_player.id, p_stage_id);
  if v_tp.first_opened_at is null then
    update game.team_progress set first_opened_at = now() where team_id = v_team and stage_id = p_stage_id;
  end if;
  perform game.set_viewing(v_player.id, p_stage_id);

  v_before := v_tp.attempts;
  v_result := game.dispatch_act(v_stage, v_player.id, p_action, coalesce(p_payload, '{}'::jsonb));

  if coalesce((v_result ->> 'solved')::boolean, false) then
    update game.team_progress set solved_at = now(), solved_by = 'player', solved_by_player = v_player.id
    where team_id = v_team and stage_id = p_stage_id
    returning * into v_tp;
    perform game.touch_team(v_team);
    v_secs := extract(epoch from v_tp.solved_at - coalesce(v_tp.first_opened_at, v_tp.unlocked_at))::int;
    perform game.log_event(v_player.id, p_stage_id, 'solved', jsonb_build_object(
      'seconds', v_secs,
      'activeSeconds', v_tp.active_seconds,
      'attempts', v_tp.attempts));
    v_nudge := game.fire_scripted(v_player.id, p_stage_id, 'solved');
    v_result := v_result || jsonb_build_object('solvedInSeconds', v_secs);
  else
    select attempts into v_after from game.team_progress where team_id = v_team and stage_id = p_stage_id;
    if coalesce(v_after, 0) > coalesce(v_before, 0) then
      v_nudge := game.fire_scripted(v_player.id, p_stage_id, 'attempts');
    end if;
  end if;

  -- `nudge` tells the client a message just arrived for this player, so it can
  -- show it straight away instead of waiting for the next heartbeat.
  return jsonb_build_object('ok', true) || v_result
    || case when v_nudge > 0 then jsonb_build_object('nudge', true) else '{}'::jsonb end;
end $$;

create or replace function public.player_ack_messages(p_token text, p_ids jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_player game.players;
  v_count  int;
begin
  v_player := game.session_player(p_token);
  update game.messages set seen_at = now()
  where player_id = v_player.id and seen_at is null
    and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x);
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform game.log_event(v_player.id, null, 'messages_seen', jsonb_build_object('count', v_count));
  end if;
  return jsonb_build_object('ok', true, 'count', v_count);
end $$;

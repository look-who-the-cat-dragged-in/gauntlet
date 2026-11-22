-- ---------------------------------------------------------------------------
-- 30 · Player API (callable with the public anon key)
-- Every function takes the player's session token and decides server-side
-- what they are allowed to see. Nothing about future stages — not their
-- titles, content, answers or even how many exist — leaves the database.
-- ---------------------------------------------------------------------------

create or replace function public.ping() returns text
language sql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$ select 'ok'::text $$;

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

  -- One device at a time.
  update game.sessions set ended_at = now(), end_reason = 'replaced'
  where player_id = v_player.id and ended_at is null;
  get diagnostics v_replaced = row_count;

  v_token := game.new_token();
  insert into game.sessions (player_id, token_hash, user_agent, ip)
  values (v_player.id, game.hash_token(v_token), game.client_ua(), game.client_ip());

  if v_player.started_at is null then
    update game.players set started_at = now() where id = v_player.id returning * into v_player;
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

-- Everything the player app needs to render the current screen.
create or replace function public.player_state(p_token text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_player   game.players;
  v_settings game.settings;
  v_stage    game.stages;
  v_stage_id uuid;
  v_progress game.progress;
  v_inserted int;
begin
  v_player := game.session_player(p_token);
  select * into v_settings from game.settings where id = 1;
  v_stage_id := game.current_stage_id(v_player.id);

  if v_stage_id is null then
    if v_player.is_preview then
      return jsonb_build_object('status', 'preview_done', 'player', game.player_json(v_player),
        'game', game.game_json(), 'messages', '[]'::jsonb, 'stamp', game.player_stamp(v_player.id));
    end if;
    if v_player.completed_at is null then
      update game.players set completed_at = now() where id = v_player.id returning * into v_player;
      perform game.log_event(v_player.id, null, 'completed',
        jsonb_build_object('seconds', extract(epoch from now() - coalesce(v_player.started_at, now()))::int));
    end if;
    return jsonb_build_object(
      'status', 'complete',
      'player', game.player_json(v_player),
      'game', game.game_json(),
      'complete', jsonb_build_object(
        'title', game.render_tokens(v_settings.complete_title, v_player.id),
        'body', game.render_tokens(v_settings.complete_body, v_player.id),
        'image', v_settings.complete_image,
        'startedAt', v_player.started_at,
        'completedAt', v_player.completed_at),
      'messages', game.player_messages(v_player.id),
      'stamp', game.player_stamp(v_player.id));
  end if;

  select * into v_stage from game.stages where id = v_stage_id;

  insert into game.progress (player_id, stage_id) values (v_player.id, v_stage_id)
  on conflict (player_id, stage_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted > 0 then
    perform game.log_event(v_player.id, v_stage_id, 'stage_started', '{}'::jsonb);
  end if;
  select * into v_progress from game.progress where player_id = v_player.id and stage_id = v_stage_id;

  if v_player.is_preview and v_progress.solved_at is not null then
    return jsonb_build_object('status', 'preview_done', 'player', game.player_json(v_player),
      'game', game.game_json(), 'messages', '[]'::jsonb, 'stamp', game.player_stamp(v_player.id),
      'stage', jsonb_build_object('id', v_stage.id, 'title', v_stage.title));
  end if;

  return jsonb_build_object(
    'status', 'playing',
    'player', game.player_json(v_player),
    'game', game.game_json(),
    'stage', jsonb_build_object(
      'id', v_stage.id,
      'type', v_stage.type,
      'title', v_stage.title,
      'number', case when v_settings.show_stage_numbers then game.stage_number(v_stage.id) end,
      'total', case when v_settings.show_stage_total then game.live_stage_count() end,
      'isDraft', not v_stage.enabled,
      'startedAt', v_progress.first_seen_at,
      'view', game.dispatch_view(v_stage, v_player.id),
      'hints', (
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'createdAt', m.created_at)
                                  order by m.created_at), '[]'::jsonb)
        from game.messages m
        where m.player_id = v_player.id and m.stage_id = v_stage.id and m.kind = 'hint')),
    'messages', game.player_messages(v_player.id),
    'stamp', game.player_stamp(v_player.id));
end $$;

-- Lightweight poll: keeps the session alive, accrues active time on the
-- current stage, and tells the client whether anything changed.
create or replace function public.player_heartbeat(p_token text, p_visible boolean default true) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  s          game.sessions;
  v_stage_id uuid;
  v_delta    float8;
begin
  s := game.session_resolve(p_token);
  v_stage_id := game.current_stage_id(s.player_id);

  if coalesce(p_visible, true) then
    if s.last_active_at is not null and v_stage_id is not null then
      v_delta := least(greatest(extract(epoch from now() - s.last_active_at), 0), 45);
      update game.progress set active_seconds = active_seconds + round(v_delta)::int
      where player_id = s.player_id and stage_id = v_stage_id;
    end if;
    update game.sessions set last_seen_at = now(), last_active_at = now() where id = s.id;
  else
    update game.sessions set last_seen_at = now(), last_active_at = null where id = s.id;
  end if;

  return jsonb_build_object(
    'stamp', game.player_stamp(s.player_id),
    'stageId', v_stage_id,
    'unseen', (select count(*) from game.messages where player_id = s.player_id and seen_at is null));
end $$;

-- Every interaction with a stage goes through here. The stage type's
-- act_<type> function decides whether it is solved; this function owns the
-- bookkeeping (locking, timing, events) so types cannot get it wrong.
create or replace function public.player_act(p_token text, p_stage_id uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_player   game.players;
  v_stage    game.stages;
  v_progress game.progress;
  v_result   jsonb;
begin
  v_player := game.session_player(p_token);

  if p_stage_id is null or p_stage_id is distinct from game.current_stage_id(v_player.id) then
    return jsonb_build_object('ok', false, 'error', 'stale_stage');
  end if;
  if p_action is null or p_action !~ '^[a-z_]{1,32}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;

  select * into v_stage from game.stages where id = p_stage_id;

  insert into game.progress (player_id, stage_id) values (v_player.id, p_stage_id)
  on conflict (player_id, stage_id) do nothing;
  select * into v_progress from game.progress
  where player_id = v_player.id and stage_id = p_stage_id
  for update;

  if v_progress.solved_at is not null then
    return jsonb_build_object('ok', true, 'solved', true, 'already', true);
  end if;

  v_result := game.dispatch_act(v_stage, v_player.id, p_action, coalesce(p_payload, '{}'::jsonb));

  if coalesce((v_result ->> 'solved')::boolean, false) then
    update game.progress set solved_at = now(), solved_by = 'player'
    where player_id = v_player.id and stage_id = p_stage_id
    returning * into v_progress;
    perform game.log_event(v_player.id, p_stage_id, 'solved', jsonb_build_object(
      'seconds', extract(epoch from v_progress.solved_at - v_progress.first_seen_at)::int,
      'activeSeconds', v_progress.active_seconds,
      'attempts', v_progress.attempts));
    v_result := v_result || jsonb_build_object(
      'solvedInSeconds', extract(epoch from v_progress.solved_at - v_progress.first_seen_at)::int);
  end if;

  return jsonb_build_object('ok', true) || v_result;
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

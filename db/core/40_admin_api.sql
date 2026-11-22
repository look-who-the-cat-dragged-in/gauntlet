-- ---------------------------------------------------------------------------
-- 40 · Game-master API (Supabase Auth users listed in game.admins only)
-- The first Supabase Auth user to open the control panel claims the game
-- master seat. After that, nobody else can — even if they create an account.
-- ---------------------------------------------------------------------------

create or replace function game.is_admin() returns boolean
language sql stable as $$
  select auth.uid() is not null and exists (select 1 from game.admins where user_id = auth.uid())
$$;

create or replace function game.require_admin() returns void
language plpgsql stable as $$
begin
  if not game.is_admin() then perform game.fail('not_admin'); end if;
end $$;

-- Used by Storage policies (uploading stage images).
create or replace function public.is_game_admin() returns boolean
language sql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$ select game.is_admin() $$;

create or replace function public.admin_whoami() returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_email   text := auth.jwt() ->> 'email';
  v_claimed boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('signedIn', false, 'isAdmin', false);
  end if;
  if not exists (select 1 from game.admins) then
    insert into game.admins (user_id, email) values (v_uid, v_email) on conflict do nothing;
    v_claimed := true;
  end if;
  return jsonb_build_object('signedIn', true, 'isAdmin', game.is_admin(), 'email', v_email, 'claimed', v_claimed);
end $$;

-- JSON shapes ----------------------------------------------------------------

create or replace function game.settings_json() returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'title', title, 'tagline', tagline, 'signinNote', signin_note,
    'completeTitle', complete_title, 'completeBody', complete_body, 'completeImage', complete_image,
    'showStageNumbers', show_stage_numbers, 'showStageTotal', show_stage_total,
    'defaultAttemptsPerMinute', default_attempts_per_minute,
    'revision', revision, 'updatedAt', updated_at)
  from game.settings where id = 1
$$;

create or replace function game.stage_json(s game.stages, p_full boolean default false) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', s.id, 'type', s.type, 'title', s.title, 'position', s.position, 'enabled', s.enabled,
    'number', game.stage_number(s.id),
    'publicConfig', s.public_config,
    'secretConfig', case when p_full then s.secret_config else s.secret_config - 'text' end,
    'meta', case when s.type = 'wordwall'
                 then jsonb_build_object('wordCount', case when btrim(coalesce(s.secret_config ->> 'text', '')) = '' then 0
                   else coalesce(array_length(regexp_split_to_array(btrim(s.secret_config ->> 'text'), E'[ \t\r\n\f\v]+'), 1), 0) end)
                 else '{}'::jsonb end,
    'gmNotes', s.gm_notes, 'createdAt', s.created_at, 'updatedAt', s.updated_at)
$$;

create or replace function game.admin_player_json(p game.players) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'displayName', p.display_name,
    'createdAt', p.created_at, 'startedAt', p.started_at, 'completedAt', p.completed_at,
    'gmNotes', p.gm_notes,
    'lastSeenAt', (select max(last_seen_at) from game.sessions where player_id = p.id),
    'online', exists (select 1 from game.sessions where player_id = p.id and ended_at is null
                      and last_seen_at > now() - interval '80 seconds'),
    'active', exists (select 1 from game.sessions where player_id = p.id and ended_at is null
                      and last_active_at > now() - interval '80 seconds'),
    'currentStageId', c.stage_id,
    'currentStageSince', (select first_seen_at from game.progress where player_id = p.id and stage_id = c.stage_id),
    'solvedCount', game.solved_live_count(p.id),
    'activeSeconds', (select coalesce(sum(active_seconds), 0) from game.progress where player_id = p.id),
    'unseenMessages', (select count(*) from game.messages where player_id = p.id and seen_at is null))
  from (select game.current_stage_id(p.id) as stage_id) c
$$;

create or replace function game.event_json(e game.events) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', e.id, 'kind', e.kind, 'data', e.data, 'createdAt', e.created_at,
                            'playerId', e.player_id, 'stageId', e.stage_id)
$$;

-- Overview -------------------------------------------------------------------

create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  return jsonb_build_object(
    'serverTime', now(),
    'settings', game.settings_json(),
    'stages', (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', s.id, 'type', s.type, 'title', s.title, 'enabled', s.enabled,
                  'position', s.position, 'number', game.stage_number(s.id)) order by s.position, s.created_at), '[]'::jsonb)
               from game.stages s),
    'players', (select coalesce(jsonb_agg(game.admin_player_json(p) order by p.created_at), '[]'::jsonb)
                from game.players p where not p.is_preview),
    'events', (select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
               from (select ev.* from game.events ev
                     join game.players p on p.id = ev.player_id and not p.is_preview
                     order by ev.id desc limit 120) e));
end $$;

-- Stages -----------------------------------------------------------------------

create or replace function public.admin_stages() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  return (
    select coalesce(jsonb_agg(game.stage_json(s) || jsonb_build_object(
      'playersHere', (select coalesce(jsonb_agg(p.id), '[]'::jsonb) from game.players p
                      where not p.is_preview and game.current_stage_id(p.id) = s.id),
      'solves', (select count(*) from game.progress g join game.players p on p.id = g.player_id
                 where g.stage_id = s.id and g.solved_at is not null and not p.is_preview),
      'attempts', (select coalesce(sum(g.attempts), 0) from game.progress g join game.players p on p.id = g.player_id
                   where g.stage_id = s.id and not p.is_preview))
      order by s.position, s.created_at), '[]'::jsonb)
    from game.stages s);
end $$;

create or replace function public.admin_stage(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.stages;
begin
  perform game.require_admin();
  select * into s from game.stages where id = p_id;
  if not found then perform game.fail('not_found'); end if;
  return game.stage_json(s, true) || jsonb_build_object(
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'playerId', p.id, 'displayName', p.display_name, 'username', p.username,
        'isCurrent', game.current_stage_id(p.id) = s.id,
        'firstSeenAt', g.first_seen_at, 'solvedAt', g.solved_at, 'solvedBy', g.solved_by,
        'attempts', coalesce(g.attempts, 0), 'activeSeconds', coalesce(g.active_seconds, 0),
        'live', case when g.player_id is not null then game.dispatch_live(s, p.id) end)
        order by p.created_at), '[]'::jsonb)
      from game.players p
      left join game.progress g on g.player_id = p.id and g.stage_id = s.id
      where not p.is_preview),
    'attemptLog', (
      select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
      from (select ev.* from game.events ev join game.players p on p.id = ev.player_id and not p.is_preview
            where ev.stage_id = s.id and ev.kind in ('attempt', 'solved', 'runner_run', 'runner_rejected', 'gm_solved')
            order by ev.id desc limit 200) e));
end $$;

create or replace function public.admin_stage_create(p_type text, p_title text, p_public jsonb default '{}'::jsonb,
                                                     p_secret jsonb default '{}'::jsonb, p_after uuid default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_pos int;
  s     game.stages;
begin
  perform game.require_admin();
  if p_type is null or p_type !~ '^[a-z][a-z0-9_]{1,30}$' then perform game.fail('bad_type'); end if;

  if p_after is not null then
    select position + 1 into v_pos from game.stages where id = p_after;
  end if;
  if v_pos is null then
    select coalesce(max(position), 0) + 1 into v_pos from game.stages;
  else
    update game.stages set position = position + 1 where position >= v_pos;
  end if;

  insert into game.stages (type, title, position, enabled, public_config, secret_config)
  values (p_type, coalesce(nullif(btrim(p_title), ''), 'Untitled stage'), v_pos, false,
          coalesce(p_public, '{}'::jsonb), coalesce(p_secret, '{}'::jsonb))
  returning * into s;
  return game.stage_json(s, true);
end $$;

create or replace function public.admin_stage_save(p_id uuid, p_title text, p_public jsonb, p_secret jsonb, p_gm_notes text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.stages;
begin
  perform game.require_admin();
  update game.stages set
    title = coalesce(nullif(btrim(p_title), ''), title),
    public_config = coalesce(p_public, public_config),
    secret_config = coalesce(p_secret, secret_config),
    gm_notes = coalesce(p_gm_notes, gm_notes),
    updated_at = now()
  where id = p_id
  returning * into s;
  if not found then perform game.fail('not_found'); end if;
  return game.stage_json(s, true);
end $$;

create or replace function public.admin_stage_set_enabled(p_id uuid, p_enabled boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.stages;
begin
  perform game.require_admin();
  update game.stages set enabled = coalesce(p_enabled, false), updated_at = now()
  where id = p_id returning * into s;
  if not found then perform game.fail('not_found'); end if;
  return game.stage_json(s);
end $$;

-- p_ids: JSON array with every stage id, in the new order.
create or replace function public.admin_stage_reorder(p_ids jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_given int;
  v_known int;
begin
  perform game.require_admin();
  select count(distinct x #>> '{}') into v_given from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x;
  select count(*) into v_known from game.stages
  where id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_ids) x);
  if v_given <> v_known or v_known <> (select count(*) from game.stages) then
    perform game.fail('reorder_mismatch');
  end if;

  update game.stages s set position = o.ord, updated_at = now()
  from (select (x #>> '{}')::uuid as id, ord::int
        from jsonb_array_elements(p_ids) with ordinality as t(x, ord)) o
  where s.id = o.id and s.position is distinct from o.ord;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_stage_duplicate(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  src game.stages;
  s   game.stages;
begin
  perform game.require_admin();
  select * into src from game.stages where id = p_id;
  if not found then perform game.fail('not_found'); end if;
  update game.stages set position = position + 1 where position > src.position;
  insert into game.stages (type, title, position, enabled, public_config, secret_config, gm_notes)
  values (src.type, left(src.title || ' (copy)', 200), src.position + 1, false,
          src.public_config, src.secret_config, src.gm_notes)
  returning * into s;
  return game.stage_json(s, true);
end $$;

-- Returns the storage paths the stage referenced so the client can delete them.
create or replace function public.admin_stage_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.stages;
begin
  perform game.require_admin();
  delete from game.stages where id = p_id returning * into s;
  if not found then perform game.fail('not_found'); end if;
  return jsonb_build_object('ok', true, 'mediaPaths', game.media_paths(s.public_config));
end $$;

-- Players ----------------------------------------------------------------------

create or replace function public.admin_player_create(p_username text, p_display_name text, p_key text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_key      text := game.normalize_key(p_key);
  p          game.players;
begin
  perform game.require_admin();
  if v_username !~ '^[a-z0-9][a-z0-9_.-]{0,31}$' then perform game.fail('bad_username'); end if;
  if length(v_key) < 3 then perform game.fail('key_too_short'); end if;
  if exists (select 1 from game.players where username = v_username) then perform game.fail('username_taken'); end if;
  insert into game.players (username, display_name, key_hash)
  values (v_username, coalesce(nullif(btrim(p_display_name), ''), v_username),
          extensions.crypt(v_key, extensions.gen_salt('bf', 8)))
  returning * into p;
  return game.admin_player_json(p);
end $$;

create or replace function public.admin_player_update(p_id uuid, p_username text, p_display_name text, p_gm_notes text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  p          game.players;
begin
  perform game.require_admin();
  if v_username !~ '^[a-z0-9][a-z0-9_.-]{0,31}$' then perform game.fail('bad_username'); end if;
  if exists (select 1 from game.players where username = v_username and id <> p_id) then
    perform game.fail('username_taken');
  end if;
  update game.players set
    username = v_username,
    display_name = coalesce(nullif(btrim(p_display_name), ''), display_name),
    gm_notes = coalesce(p_gm_notes, gm_notes),
    revision = revision + 1
  where id = p_id and not is_preview
  returning * into p;
  if not found then perform game.fail('not_found'); end if;
  return game.admin_player_json(p);
end $$;

create or replace function public.admin_player_set_key(p_id uuid, p_key text) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_key text := game.normalize_key(p_key);
begin
  perform game.require_admin();
  if length(v_key) < 3 then perform game.fail('key_too_short'); end if;
  update game.players set key_hash = extensions.crypt(v_key, extensions.gen_salt('bf', 8))
  where id = p_id and not is_preview;
  if not found then perform game.fail('not_found'); end if;
  delete from game.login_attempts where username = (select username from game.players where id = p_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_player_signout(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_count int;
begin
  perform game.require_admin();
  update game.sessions set ended_at = now(), end_reason = 'revoked'
  where player_id = p_id and ended_at is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'count', v_count);
end $$;

create or replace function public.admin_player_reset(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.progress where player_id = p_id;
  update game.players set completed_at = null, started_at = null, revision = revision + 1 where id = p_id;
  perform game.log_event(p_id, null, 'gm_reset', '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_player_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.players where id = p_id and not is_preview;
  if not found then perform game.fail('not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_player(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare p game.players;
begin
  perform game.require_admin();
  select * into p from game.players where id = p_id and not is_preview;
  if not found then perform game.fail('not_found'); end if;
  return game.admin_player_json(p) || jsonb_build_object(
    'timeline', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stageId', s.id, 'title', s.title, 'type', s.type, 'enabled', s.enabled,
        'number', game.stage_number(s.id),
        'firstSeenAt', g.first_seen_at, 'solvedAt', g.solved_at, 'solvedBy', g.solved_by,
        'attempts', coalesce(g.attempts, 0), 'activeSeconds', coalesce(g.active_seconds, 0),
        'live', case when g.player_id is not null then game.dispatch_live(s, p.id) end)
        order by s.position, s.created_at), '[]'::jsonb)
      from game.stages s
      left join game.progress g on g.stage_id = s.id and g.player_id = p.id),
    'sessions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'createdAt', x.created_at, 'lastSeenAt', x.last_seen_at, 'userAgent', x.user_agent,
        'ip', x.ip, 'endedAt', x.ended_at, 'endReason', x.end_reason) order by x.created_at desc), '[]'::jsonb)
      from (select * from game.sessions where player_id = p.id order by created_at desc limit 25) x),
    'events', (
      select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
      from (select * from game.events where player_id = p.id order by id desc limit 300) e),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'body', m.body, 'stageId', m.stage_id,
        'createdAt', m.created_at, 'seenAt', m.seen_at) order by m.created_at desc), '[]'::jsonb)
      from game.messages m where m.player_id = p.id));
end $$;

-- Mark a stage solved (skip it) or unsolved for a player.
create or replace function public.admin_progress_set(p_player uuid, p_stage uuid, p_solved boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  if coalesce(p_solved, false) then
    insert into game.progress (player_id, stage_id, solved_at, solved_by)
    values (p_player, p_stage, now(), 'gm')
    on conflict (player_id, stage_id) do update set solved_at = coalesce(game.progress.solved_at, now()),
                                                  solved_by = coalesce(game.progress.solved_by, 'gm');
    perform game.log_event(p_player, p_stage, 'gm_solved', '{}'::jsonb);
  else
    update game.progress set solved_at = null, solved_by = null where player_id = p_player and stage_id = p_stage;
    update game.players set completed_at = null where id = p_player;
    perform game.log_event(p_player, p_stage, 'gm_unsolved', '{}'::jsonb);
  end if;
  perform game.touch_player(p_player);
  return jsonb_build_object('ok', true);
end $$;

-- Wipe one stage's state for a player (attempts, timers, counters...).
create or replace function public.admin_progress_reset(p_player uuid, p_stage uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.progress where player_id = p_player and stage_id = p_stage;
  update game.players set completed_at = null where id = p_player;
  perform game.log_event(p_player, p_stage, 'gm_stage_reset', '{}'::jsonb);
  perform game.touch_player(p_player);
  return jsonb_build_object('ok', true);
end $$;

-- Messages -------------------------------------------------------------------

-- p_player_ids: JSON array of player ids, or null for every player.
create or replace function public.admin_message_send(p_player_ids jsonb, p_kind text, p_body text, p_stage uuid default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_count int;
begin
  perform game.require_admin();
  if p_kind not in ('hint', 'note', 'taunt') then perform game.fail('bad_kind'); end if;
  if btrim(coalesce(p_body, '')) = '' then perform game.fail('empty_body'); end if;

  with targets as (
    select p.id from game.players p
    where not p.is_preview
      and (p_player_ids is null or jsonb_typeof(p_player_ids) = 'null'
           or p.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_player_ids) x))
  ), ins as (
    insert into game.messages (player_id, stage_id, kind, body)
    select id, p_stage, p_kind, btrim(p_body) from targets
    returning player_id
  ), bump as (
    update game.players set revision = revision + 1 where id in (select player_id from ins)
  )
  select count(*) into v_count from ins;

  return jsonb_build_object('ok', true, 'count', v_count);
end $$;

create or replace function public.admin_message_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_player uuid;
begin
  perform game.require_admin();
  delete from game.messages where id = p_id returning player_id into v_player;
  if v_player is not null then perform game.touch_player(v_player); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_messages() returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'playerId', m.player_id, 'kind', m.kind, 'body', m.body, 'stageId', m.stage_id,
      'createdAt', m.created_at, 'seenAt', m.seen_at) order by m.created_at desc), '[]'::jsonb)
    from (select m.* from game.messages m join game.players p on p.id = m.player_id and not p.is_preview
          order by m.created_at desc limit 500) m);
end $$;

-- Settings -------------------------------------------------------------------

create or replace function public.admin_settings_save(p jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  update game.settings set
    title                       = coalesce(nullif(btrim(p ->> 'title'), ''), title),
    tagline                     = coalesce(p ->> 'tagline', tagline),
    signin_note                 = coalesce(p ->> 'signinNote', signin_note),
    complete_title              = coalesce(p ->> 'completeTitle', complete_title),
    complete_body               = coalesce(p ->> 'completeBody', complete_body),
    complete_image              = case when p ? 'completeImage' then nullif(p ->> 'completeImage', '') else complete_image end,
    show_stage_numbers          = coalesce((p ->> 'showStageNumbers')::boolean, show_stage_numbers),
    show_stage_total            = coalesce((p ->> 'showStageTotal')::boolean, show_stage_total),
    default_attempts_per_minute = greatest(0, least(600, coalesce((p ->> 'defaultAttemptsPerMinute')::int, default_attempts_per_minute))),
    revision                    = revision + 1,
    updated_at                  = now()
  where id = 1;
  return game.settings_json();
end $$;

create or replace function public.admin_reset_all_progress() returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.progress;
  update game.players set completed_at = null, started_at = null, revision = revision + 1;
  return jsonb_build_object('ok', true);
end $$;

-- Preview ----------------------------------------------------------------------

-- Creates (or reuses) a hidden preview player pinned to one stage, wipes its
-- state for that stage and returns a fresh session token. The control panel
-- opens the real player app with it, so previews exercise the exact same
-- server-side checks the real players hit.
create or replace function public.admin_preview_session(p_stage uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  p       game.players;
  v_token text;
begin
  perform game.require_admin();
  if not exists (select 1 from game.stages where id = p_stage) then perform game.fail('not_found'); end if;

  select * into p from game.players where is_preview order by created_at limit 1;
  if not found then
    insert into game.players (username, display_name, key_hash, is_preview)
    values ('preview-' || substr(game.new_token(), 1, 10), 'Game Master',
            extensions.crypt(game.new_token(), extensions.gen_salt('bf', 6)), true)
    returning * into p;
  end if;

  update game.players set forced_stage_id = p_stage, revision = revision + 1, started_at = coalesce(started_at, now())
  where id = p.id;
  delete from game.progress where player_id = p.id and stage_id = p_stage;
  delete from game.events where player_id = p.id and stage_id = p_stage;
  update game.sessions set ended_at = now(), end_reason = 'replaced' where player_id = p.id and ended_at is null;

  v_token := game.new_token();
  insert into game.sessions (player_id, token_hash, user_agent, ip)
  values (p.id, game.hash_token(v_token), game.client_ua(), game.client_ip());
  return jsonb_build_object('token', v_token);
end $$;

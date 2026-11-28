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
    'playMode', play_mode,
    'finaleLat', finale_lat, 'finaleLng', finale_lng, 'finaleLabel', finale_label,
    'finaleNote', finale_note, 'finaleMapLink', finale_map_link,
    'waitingNote', waiting_note, 'targetMinutes', target_minutes,
    'revision', revision, 'updatedAt', updated_at)
  from game.settings where id = 1
$$;

create or replace function game.stage_json(s game.stages, p_full boolean default false) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', s.id, 'type', s.type, 'title', s.title, 'position', s.position, 'enabled', s.enabled,
    'number', game.stage_number(s.id),
    'checkpoint', s.checkpoint, 'estMinutes', s.est_minutes,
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
    'id', p.id, 'username', p.username, 'displayName', p.display_name, 'teamId', p.team_id,
    'createdAt', p.created_at, 'startedAt', p.started_at, 'completedAt', p.completed_at,
    'gmNotes', p.gm_notes,
    'lastSeenAt', (select max(last_seen_at) from game.sessions where player_id = p.id),
    'online', coalesce((pr ->> 'online')::boolean, false),
    'active', coalesce((pr ->> 'active')::boolean, false),
    'viewingStageId', pr ->> 'viewingStageId',
    'activeSeconds', (select coalesce(sum(active_seconds), 0) from game.member_progress where player_id = p.id),
    'solvedByThem', (select count(*) from game.team_progress where solved_by_player = p.id and solved_at is not null),
    'unseenMessages', (select count(*) from game.messages where player_id = p.id and seen_at is null))
  from (select game.presence_json(p.id) as pr) x
$$;

create or replace function game.admin_team_json(t game.teams) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'isTest', t.is_test, 'requireAll', t.require_all,
    'createdAt', t.created_at, 'unlockedAt', t.unlocked_at, 'completedAt', t.completed_at,
    'gmNotes', t.gm_notes,
    'gateOpen', game.team_gate_open(t.id),
    'memberIds', coalesce((select jsonb_agg(p.id order by p.created_at) from game.players p
                           where p.team_id = t.id and not p.is_preview), '[]'::jsonb),
    'solvedCount', game.team_solved_count(t.id),
    'availableIds', to_jsonb(game.team_available_ids(t.id)),
    'phase', game.team_current_phase(t.id),
    'activeSeconds', (select coalesce(sum(active_seconds), 0) from game.team_progress where team_id = t.id))
$$;

create or replace function game.event_json(e game.events) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', e.id, 'kind', e.kind, 'data', e.data, 'createdAt', e.created_at,
                            'playerId', e.player_id, 'teamId', e.team_id, 'stageId', e.stage_id)
$$;

create or replace function game.scripted_json(m game.scripted_messages) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', m.id, 'stageId', m.stage_id, 'target', m.target, 'targetPlayerId', m.target_player_id,
    'trigger', m.trigger, 'threshold', m.threshold, 'kind', m.kind, 'body', m.body,
    'enabled', m.enabled, 'position', m.position, 'createdAt', m.created_at,
    'sentCount', (select count(*) from game.scripted_sent x where x.scripted_id = m.id))
$$;

-- A member of the team to evaluate live state through (any will do: the state is shared).
create or replace function game.team_any_member(p_team uuid) returns uuid
language sql stable as $$
  select id from game.players where team_id = p_team order by is_preview, created_at limit 1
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
                  'position', s.position, 'number', game.stage_number(s.id),
                  'checkpoint', s.checkpoint, 'estMinutes', s.est_minutes) order by s.position, s.created_at), '[]'::jsonb)
               from game.stages s),
    'teams', (select coalesce(jsonb_agg(game.admin_team_json(t) order by t.is_test, t.created_at), '[]'::jsonb)
              from game.teams t where not t.is_preview),
    'players', (select coalesce(jsonb_agg(game.admin_player_json(p) order by p.created_at), '[]'::jsonb)
                from game.players p where not p.is_preview),
    'events', (select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
               from (select ev.* from game.events ev
                     join game.teams t on t.id = ev.team_id and not t.is_preview
                     order by ev.id desc limit 150) e));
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
      'viewers', (select coalesce(jsonb_agg(distinct x.player_id), '[]'::jsonb)
                  from game.sessions x join game.players p on p.id = x.player_id and not p.is_preview
                  where x.viewing_stage_id = s.id and x.ended_at is null and x.last_seen_at > now() - interval '80 seconds'),
      'solves', (select count(*) from game.team_progress g join game.teams t on t.id = g.team_id
                 where g.stage_id = s.id and g.solved_at is not null and not t.is_preview and not t.is_test),
      'testSolves', (select count(*) from game.team_progress g join game.teams t on t.id = g.team_id
                     where g.stage_id = s.id and g.solved_at is not null and not t.is_preview and t.is_test),
      'attempts', (select coalesce(sum(g.attempts), 0) from game.team_progress g join game.teams t on t.id = g.team_id
                   where g.stage_id = s.id and not t.is_preview),
      -- Real solve times, for calibrating estimates against playtests.
      'samples', (select coalesce(jsonb_agg(jsonb_build_object(
                    'teamId', g.team_id, 'isTest', t.is_test,
                    'seconds', extract(epoch from g.solved_at - coalesce(g.first_opened_at, g.unlocked_at))::int,
                    'activeSeconds', g.active_seconds) order by g.solved_at desc), '[]'::jsonb)
                  from game.team_progress g join game.teams t on t.id = g.team_id
                  where g.stage_id = s.id and g.solved_at is not null and g.solved_by = 'player' and not t.is_preview))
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
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'teamId', t.id, 'name', t.name, 'isTest', t.is_test,
        'available', s.id = any(game.team_available_ids(t.id)),
        'unlockedAt', g.unlocked_at, 'firstOpenedAt', g.first_opened_at,
        'solvedAt', g.solved_at, 'solvedBy', g.solved_by, 'solvedByPlayer', g.solved_by_player,
        'attempts', coalesce(g.attempts, 0), 'activeSeconds', coalesce(g.active_seconds, 0),
        'live', case when g.team_id is not null and game.team_any_member(t.id) is not null
                     then game.dispatch_live(s, game.team_any_member(t.id)) end,
        'viewers', (select coalesce(jsonb_agg(distinct x.player_id), '[]'::jsonb)
                    from game.sessions x join game.players p on p.id = x.player_id
                    where p.team_id = t.id and x.viewing_stage_id = s.id and x.ended_at is null
                      and x.last_seen_at > now() - interval '80 seconds'))
        order by t.is_test, t.created_at), '[]'::jsonb)
      from game.teams t
      left join game.team_progress g on g.team_id = t.id and g.stage_id = s.id
      where not t.is_preview),
    'scripted', (select coalesce(jsonb_agg(game.scripted_json(m) order by m.position, m.created_at), '[]'::jsonb)
                 from game.scripted_messages m where m.stage_id = s.id),
    'attemptLog', (
      select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
      from (select ev.* from game.events ev join game.teams t on t.id = ev.team_id and not t.is_preview
            where ev.stage_id = s.id
              and ev.kind in ('attempt', 'solved', 'runner_run', 'runner_rejected', 'gm_solved', 'stage_opened',
                              'sync_round', 'captcha_round', 'circle_try', 'geo_guess', 'quiz_try', 'scripted_sent')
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

-- Team-play settings for a stage. Only the keys present in `p` change:
--   { checkpoint: boolean, estMinutes: number | null }
create or replace function public.admin_stage_meta(p_id uuid, p jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare s game.stages;
begin
  perform game.require_admin();
  update game.stages set
    checkpoint  = case when p ? 'checkpoint' then coalesce((p ->> 'checkpoint')::boolean, false) else checkpoint end,
    est_minutes = case when p ? 'estMinutes' then greatest(0, nullif(p ->> 'estMinutes', '')::numeric) else est_minutes end,
    updated_at  = now()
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
  insert into game.stages (type, title, position, enabled, public_config, secret_config, gm_notes, checkpoint, est_minutes)
  values (src.type, left(src.title || ' (copy)', 200), src.position + 1, false,
          src.public_config, src.secret_config, src.gm_notes, src.checkpoint, src.est_minutes)
  returning * into s;
  insert into game.scripted_messages (stage_id, target, target_player_id, trigger, threshold, kind, body, enabled, position)
  select s.id, target, target_player_id, trigger, threshold, kind, body, enabled, position
  from game.scripted_messages where stage_id = src.id;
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

-- Scripted messages ------------------------------------------------------------

-- Create (p_id null) or update a scripted message on a stage.
-- p: { target, targetPlayerId, trigger, threshold, kind, body, enabled, position }
create or replace function public.admin_scripted_save(p_id uuid, p_stage uuid, p jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  m        game.scripted_messages;
  v_target text := coalesce(p ->> 'target', 'trigger');
  v_trig   text := coalesce(p ->> 'trigger', 'open');
  v_kind   text := coalesce(p ->> 'kind', 'taunt');
  v_player uuid := nullif(p ->> 'targetPlayerId', '')::uuid;
begin
  perform game.require_admin();
  if v_target not in ('trigger', 'player', 'team') then perform game.fail('bad_target'); end if;
  if v_trig not in ('open', 'minutes', 'attempts', 'solved') then perform game.fail('bad_trigger'); end if;
  if v_kind not in ('hint', 'note', 'taunt') then perform game.fail('bad_kind'); end if;
  if v_target = 'player' and (v_player is null or not exists (select 1 from game.players where id = v_player)) then
    perform game.fail('bad_target');
  end if;

  if p_id is null then
    if not exists (select 1 from game.stages where id = p_stage) then perform game.fail('not_found'); end if;
    insert into game.scripted_messages (stage_id, target, target_player_id, trigger, threshold, kind, body, enabled, position)
    values (p_stage, v_target, case when v_target = 'player' then v_player end, v_trig,
            greatest(0, coalesce((p ->> 'threshold')::int, 0)), v_kind, coalesce(p ->> 'body', ''),
            coalesce((p ->> 'enabled')::boolean, true),
            coalesce((p ->> 'position')::int, (select coalesce(max(position), 0) + 1 from game.scripted_messages where stage_id = p_stage)))
    returning * into m;
  else
    update game.scripted_messages set
      target = v_target,
      target_player_id = case when v_target = 'player' then v_player end,
      trigger = v_trig,
      threshold = greatest(0, coalesce((p ->> 'threshold')::int, threshold)),
      kind = v_kind,
      body = coalesce(p ->> 'body', body),
      enabled = coalesce((p ->> 'enabled')::boolean, enabled),
      position = coalesce((p ->> 'position')::int, position)
    where id = p_id
    returning * into m;
    if not found then perform game.fail('not_found'); end if;
  end if;
  return game.scripted_json(m);
end $$;

create or replace function public.admin_scripted_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.scripted_messages where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Forget who a scripted message has already gone to, so it can fire again.
create or replace function public.admin_scripted_rearm(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_n int;
begin
  perform game.require_admin();
  delete from game.scripted_sent where scripted_id = p_id;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'count', v_n);
end $$;

-- Teams ------------------------------------------------------------------------

create or replace function public.admin_team_create(p_name text, p_is_test boolean default false, p_require_all boolean default true)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare t game.teams;
begin
  perform game.require_admin();
  insert into game.teams (name, is_test, require_all)
  values (coalesce(nullif(btrim(p_name), ''), 'Team'), coalesce(p_is_test, false), coalesce(p_require_all, true))
  returning * into t;
  return game.admin_team_json(t);
end $$;

-- p: { name, isTest, requireAll, gmNotes } — only keys present change.
create or replace function public.admin_team_update(p_id uuid, p jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare t game.teams;
begin
  perform game.require_admin();
  update game.teams set
    name        = case when p ? 'name' then coalesce(nullif(btrim(p ->> 'name'), ''), name) else name end,
    is_test     = case when p ? 'isTest' then coalesce((p ->> 'isTest')::boolean, is_test) else is_test end,
    require_all = case when p ? 'requireAll' then coalesce((p ->> 'requireAll')::boolean, require_all) else require_all end,
    gm_notes    = case when p ? 'gmNotes' then coalesce(p ->> 'gmNotes', '') else gm_notes end,
    revision    = revision + 1
  where id = p_id and not is_preview
  returning * into t;
  if not found then perform game.fail('not_found'); end if;
  return game.admin_team_json(t);
end $$;

-- Wipe a team's progress so they start again (playtests between runs).
-- p_rejoin also signs every member out and forgets that they'd signed in, so
-- the "wait for your teammate" gate applies again — a full dress rehearsal.
create or replace function game.reset_team(p_team uuid, p_rejoin boolean default false) returns void
language plpgsql as $$
begin
  delete from game.team_progress where team_id = p_team;
  delete from game.member_progress where player_id in (select id from game.players where team_id = p_team);
  delete from game.scripted_sent where team_id = p_team;
  delete from game.runner_runs where player_id in (select id from game.players where team_id = p_team);
  update game.teams set unlocked_at = null, completed_at = null, revision = revision + 1 where id = p_team;
  update game.players set completed_at = null, revision = revision + 1 where team_id = p_team;
  if coalesce(p_rejoin, false) then
    update game.sessions set ended_at = now(), end_reason = 'revoked'
    where ended_at is null and player_id in (select id from game.players where team_id = p_team);
    update game.players set started_at = null where team_id = p_team;
  end if;
  perform game.log_team_event(p_team, null, 'gm_reset', jsonb_build_object('rejoin', coalesce(p_rejoin, false)));
end $$;

create or replace function public.admin_team_reset(p_id uuid, p_rejoin boolean default false) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  if not exists (select 1 from game.teams where id = p_id and not is_preview) then perform game.fail('not_found'); end if;
  perform game.reset_team(p_id, p_rejoin);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_team_delete(p_id uuid, p_with_players boolean default false) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  if not exists (select 1 from game.teams where id = p_id and not is_preview) then perform game.fail('not_found'); end if;
  if exists (select 1 from game.players where team_id = p_id) then
    if not coalesce(p_with_players, false) then perform game.fail('team_not_empty'); end if;
    delete from game.players where team_id = p_id;
  end if;
  delete from game.teams where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_team_signout(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_count int;
begin
  perform game.require_admin();
  update game.sessions set ended_at = now(), end_reason = 'revoked'
  where ended_at is null and player_id in (select id from game.players where team_id = p_id);
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'count', v_count);
end $$;

create or replace function public.admin_team(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  t      game.teams;
  v_any  uuid;
  v_av   uuid[];
begin
  perform game.require_admin();
  select * into t from game.teams where id = p_id and not is_preview;
  if not found then perform game.fail('not_found'); end if;
  v_any := game.team_any_member(t.id);
  v_av := game.team_available_ids(t.id);
  return game.admin_team_json(t) || jsonb_build_object(
    'members', (select coalesce(jsonb_agg(game.admin_player_json(p) order by p.created_at), '[]'::jsonb)
                from game.players p where p.team_id = t.id and not p.is_preview),
    'timeline', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stageId', s.id, 'title', s.title, 'type', s.type, 'enabled', s.enabled,
        'number', game.stage_number(s.id), 'checkpoint', s.checkpoint, 'phase', sp.phase,
        'available', s.id = any(v_av),
        'unlockedAt', g.unlocked_at, 'firstOpenedAt', g.first_opened_at,
        'solvedAt', g.solved_at, 'solvedBy', g.solved_by, 'solvedByPlayer', g.solved_by_player,
        'attempts', coalesce(g.attempts, 0), 'activeSeconds', coalesce(g.active_seconds, 0),
        'members', (select coalesce(jsonb_agg(jsonb_build_object(
                      'playerId', mp.player_id, 'firstOpenedAt', mp.first_opened_at,
                      'activeSeconds', mp.active_seconds, 'attempts', mp.attempts)), '[]'::jsonb)
                    from game.member_progress mp join game.players p on p.id = mp.player_id
                    where p.team_id = t.id and mp.stage_id = s.id),
        'live', case when g.team_id is not null and v_any is not null then game.dispatch_live(s, v_any) end)
        order by s.position, s.created_at), '[]'::jsonb)
      from game.stages s
      left join game.stage_plan() sp on sp.stage_id = s.id
      left join game.team_progress g on g.stage_id = s.id and g.team_id = t.id),
    'events', (
      select coalesce(jsonb_agg(game.event_json(e) order by e.id desc), '[]'::jsonb)
      from (select * from game.events where team_id = t.id order by id desc limit 300) e),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'playerId', m.player_id, 'kind', m.kind, 'body', m.body, 'stageId', m.stage_id,
        'scripted', m.scripted_id is not null, 'createdAt', m.created_at, 'seenAt', m.seen_at)
        order by m.created_at desc), '[]'::jsonb)
      from (select m.* from game.messages m join game.players p on p.id = m.player_id
            where p.team_id = t.id order by m.created_at desc limit 200) m));
end $$;

-- Mark a stage solved (skip it) or unsolved for a team.
create or replace function public.admin_team_progress_set(p_team uuid, p_stage uuid, p_solved boolean) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  if coalesce(p_solved, false) then
    insert into game.team_progress (team_id, stage_id, solved_at, solved_by)
    values (p_team, p_stage, now(), 'gm')
    on conflict (team_id, stage_id) do update
      set solved_at = coalesce(game.team_progress.solved_at, now()),
          solved_by = coalesce(game.team_progress.solved_by, 'gm');
    perform game.log_team_event(p_team, p_stage, 'gm_solved', '{}'::jsonb);
  else
    update game.team_progress set solved_at = null, solved_by = null, solved_by_player = null
    where team_id = p_team and stage_id = p_stage;
    update game.teams set completed_at = null where id = p_team;
    update game.players set completed_at = null where team_id = p_team;
    perform game.log_team_event(p_team, p_stage, 'gm_unsolved', '{}'::jsonb);
  end if;
  perform game.touch_team(p_team);
  return jsonb_build_object('ok', true);
end $$;

-- Wipe one stage's state for a team (attempts, timers, counters...).
create or replace function public.admin_team_progress_reset(p_team uuid, p_stage uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  delete from game.team_progress where team_id = p_team and stage_id = p_stage;
  delete from game.member_progress where stage_id = p_stage and player_id in (select id from game.players where team_id = p_team);
  delete from game.scripted_sent where team_id = p_team
    and scripted_id in (select id from game.scripted_messages where stage_id = p_stage);
  update game.teams set completed_at = null where id = p_team;
  update game.players set completed_at = null where team_id = p_team;
  perform game.log_team_event(p_team, p_stage, 'gm_stage_reset', '{}'::jsonb);
  perform game.touch_team(p_team);
  return jsonb_build_object('ok', true);
end $$;

-- Players ----------------------------------------------------------------------

-- New player. Put them on an existing team (p_team_id), or leave it null to
-- start a new team named p_team_name (defaults to the player's name).
drop function if exists public.admin_player_create(text, text, text);
create or replace function public.admin_player_create(p_username text, p_display_name text, p_key text,
                                                      p_team_id uuid default null, p_team_name text default null,
                                                      p_team_is_test boolean default false)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_key      text := game.normalize_key(p_key);
  v_name     text := coalesce(nullif(btrim(p_display_name), ''), lower(btrim(coalesce(p_username, ''))));
  v_team     uuid := p_team_id;
  p          game.players;
begin
  perform game.require_admin();
  if v_username !~ '^[a-z0-9][a-z0-9_.-]{0,31}$' then perform game.fail('bad_username'); end if;
  if length(v_key) < 3 then perform game.fail('key_too_short'); end if;
  if exists (select 1 from game.players where username = v_username) then perform game.fail('username_taken'); end if;
  if v_team is not null and not exists (select 1 from game.teams where id = v_team and not is_preview) then
    perform game.fail('not_found');
  end if;
  if v_team is null then
    insert into game.teams (name, is_test) values (coalesce(nullif(btrim(p_team_name), ''), v_name), coalesce(p_team_is_test, false))
    returning id into v_team;
  end if;
  insert into game.players (username, display_name, key_hash, team_id)
  values (v_username, v_name, extensions.crypt(v_key, extensions.gen_salt('bf', 8)), v_team)
  returning * into p;
  perform game.touch_team(v_team);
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
  perform game.touch_team(p.team_id);
  return game.admin_player_json(p);
end $$;

-- Move a player to another team. Progress belongs to teams, so they pick up
-- wherever their new team is.
create or replace function public.admin_player_set_team(p_id uuid, p_team_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_old uuid;
  p     game.players;
begin
  perform game.require_admin();
  if not exists (select 1 from game.teams where id = p_team_id and not is_preview) then perform game.fail('not_found'); end if;
  select team_id into v_old from game.players where id = p_id and not is_preview;
  if not found then perform game.fail('not_found'); end if;
  update game.players set team_id = p_team_id, revision = revision + 1 where id = p_id returning * into p;
  perform game.touch_team(v_old);
  perform game.touch_team(p_team_id);
  perform game.log_event(p_id, null, 'gm_moved', jsonb_build_object('from', v_old, 'to', p_team_id));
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

-- Kept for older control panels: resets the player's whole team.
create or replace function public.admin_player_reset(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
begin
  perform game.require_admin();
  perform game.reset_team(game.team_of(p_id), false);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_player_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare v_team uuid;
begin
  perform game.require_admin();
  delete from game.players where id = p_id and not is_preview returning team_id into v_team;
  if not found then perform game.fail('not_found'); end if;
  perform game.touch_team(v_team);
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
    'team', (select game.admin_team_json(t) from game.teams t where t.id = p.team_id),
    'stages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stageId', s.id, 'title', s.title, 'type', s.type, 'number', game.stage_number(s.id),
        'firstOpenedAt', mp.first_opened_at, 'activeSeconds', mp.active_seconds, 'attempts', mp.attempts,
        'solvedByThem', exists (select 1 from game.team_progress g where g.stage_id = s.id and g.solved_by_player = p.id))
        order by s.position, s.created_at), '[]'::jsonb)
      from game.member_progress mp join game.stages s on s.id = mp.stage_id
      where mp.player_id = p.id),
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
        'id', m.id, 'playerId', m.player_id, 'kind', m.kind, 'body', m.body, 'stageId', m.stage_id,
        'scripted', m.scripted_id is not null, 'createdAt', m.created_at, 'seenAt', m.seen_at)
        order by m.created_at desc), '[]'::jsonb)
      from game.messages m where m.player_id = p.id));
end $$;

-- The v1 per-player progress controls are replaced by the team versions above.
drop function if exists public.admin_progress_set(uuid, uuid, boolean);
drop function if exists public.admin_progress_reset(uuid, uuid);

-- Messages -------------------------------------------------------------------

-- p_player_ids: JSON array of player ids, or null for every (non-test) player.
-- Tokens are filled in per recipient, so "{player}, nice try" greets each by name.
create or replace function public.admin_message_send(p_player_ids jsonb, p_kind text, p_body text, p_stage uuid default null)
returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_count int := 0;
  v_to    uuid;
begin
  perform game.require_admin();
  if p_kind not in ('hint', 'note', 'taunt') then perform game.fail('bad_kind'); end if;
  if btrim(coalesce(p_body, '')) = '' then perform game.fail('empty_body'); end if;

  for v_to in
    select p.id from game.players p join game.teams t on t.id = p.team_id
    where not p.is_preview
      and (case when p_player_ids is null or jsonb_typeof(p_player_ids) = 'null'
                then not t.is_test
                else p.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_player_ids) x) end)
  loop
    perform game.deliver_message(v_to, p_kind, game.render_message(btrim(p_body), v_to, v_to, p_stage), p_stage);
    v_count := v_count + 1;
  end loop;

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
      'id', m.id, 'playerId', m.player_id, 'teamId', m.team_id, 'kind', m.kind, 'body', m.body, 'stageId', m.stage_id,
      'scripted', m.scripted_id is not null, 'createdAt', m.created_at, 'seenAt', m.seen_at) order by m.created_at desc), '[]'::jsonb)
    from (select m.*, p.team_id from game.messages m join game.players p on p.id = m.player_id and not p.is_preview
          order by m.created_at desc limit 500) m);
end $$;

-- Settings -------------------------------------------------------------------

create or replace function public.admin_settings_save(p jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  v_lat float8;
  v_lng float8;
begin
  perform game.require_admin();
  if p ? 'finaleLat' then v_lat := nullif(p ->> 'finaleLat', '')::float8; end if;
  if p ? 'finaleLng' then v_lng := nullif(p ->> 'finaleLng', '')::float8; end if;
  if (v_lat is not null and (v_lat < -90 or v_lat > 90)) or (v_lng is not null and (v_lng < -180 or v_lng > 180)) then
    perform game.fail('bad_coordinates');
  end if;
  if p ? 'playMode' and p ->> 'playMode' not in ('board', 'path') then perform game.fail('bad_mode'); end if;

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
    play_mode                   = coalesce(p ->> 'playMode', play_mode),
    finale_lat                  = case when p ? 'finaleLat' then v_lat else finale_lat end,
    finale_lng                  = case when p ? 'finaleLng' then v_lng else finale_lng end,
    finale_label                = coalesce(p ->> 'finaleLabel', finale_label),
    finale_note                 = coalesce(p ->> 'finaleNote', finale_note),
    finale_map_link             = coalesce((p ->> 'finaleMapLink')::boolean, finale_map_link),
    waiting_note                = coalesce(p ->> 'waitingNote', waiting_note),
    target_minutes              = greatest(10, least(100000, coalesce((p ->> 'targetMinutes')::int, target_minutes))),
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
  delete from game.team_progress;
  delete from game.member_progress;
  delete from game.scripted_sent;
  delete from game.runner_runs;
  update game.teams set unlocked_at = null, completed_at = null, revision = revision + 1;
  update game.players set completed_at = null, revision = revision + 1;
  return jsonb_build_object('ok', true);
end $$;

-- Preview ----------------------------------------------------------------------

-- Creates (or reuses) a hidden preview player — on its own hidden team —
-- pinned to one stage, wipes its state for that stage and returns a fresh
-- session token. The control panel opens the real player app with it, so
-- previews exercise the exact same server-side checks real players hit.
create or replace function public.admin_preview_session(p_stage uuid) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, game, extensions, pg_temp
as $$
declare
  p       game.players;
  v_team  uuid;
  v_token text;
begin
  perform game.require_admin();
  if not exists (select 1 from game.stages where id = p_stage) then perform game.fail('not_found'); end if;

  select * into p from game.players where is_preview order by created_at limit 1;
  if not found then
    insert into game.teams (name, is_preview) values ('Preview', true) returning id into v_team;
    insert into game.players (username, display_name, key_hash, is_preview, team_id)
    values ('preview-' || substr(game.new_token(), 1, 10), 'Game Master',
            extensions.crypt(game.new_token(), extensions.gen_salt('bf', 6)), true, v_team)
    returning * into p;
  end if;
  v_team := p.team_id;

  update game.players set forced_stage_id = p_stage, revision = revision + 1, started_at = coalesce(started_at, now())
  where id = p.id;
  update game.teams set unlocked_at = coalesce(unlocked_at, now()), completed_at = null, revision = revision + 1 where id = v_team;
  delete from game.team_progress where team_id = v_team and stage_id = p_stage;
  delete from game.member_progress where player_id = p.id and stage_id = p_stage;
  delete from game.events where team_id = v_team and stage_id = p_stage;
  update game.sessions set ended_at = now(), end_reason = 'replaced' where player_id = p.id and ended_at is null;

  v_token := game.new_token();
  insert into game.sessions (player_id, token_hash, user_agent, ip)
  values (p.id, game.hash_token(v_token), game.client_ua(), game.client_ip());
  return jsonb_build_object('token', v_token);
end $$;

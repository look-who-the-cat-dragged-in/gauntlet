-- ---------------------------------------------------------------------------
-- 20 · Player sessions & shared JSON shapes
-- Players do not use Supabase Auth. They sign in with a username + access key
-- and receive an opaque random token. Only its SHA-256 hash is stored. Signing
-- in ends every other session for that player, so only one device per person
-- can play at a time (teammates each have their own login and device).
-- ---------------------------------------------------------------------------

create or replace function game.session_resolve(p_token text) returns game.sessions
language plpgsql as $$
declare s game.sessions;
begin
  if p_token is null or length(p_token) < 32 then
    perform game.fail('session_invalid');
  end if;
  select * into s from game.sessions where token_hash = game.hash_token(p_token);
  if not found then
    perform game.fail('session_invalid');
  end if;
  if s.ended_at is not null then
    perform game.fail('session_' || coalesce(s.end_reason, 'ended'));
  end if;
  if s.last_seen_at < now() - interval '90 days' then
    perform game.fail('session_expired');
  end if;
  return s;
end $$;

-- Resolve a token to its player and mark the session as seen.
create or replace function game.session_player(p_token text) returns game.players
language plpgsql as $$
declare
  s game.sessions;
  p game.players;
begin
  s := game.session_resolve(p_token);
  if s.last_seen_at < now() - interval '10 seconds' then
    update game.sessions set last_seen_at = now() where id = s.id;
  end if;
  select * into p from game.players where id = s.player_id;
  return p;
end $$;

-- Record which stage a player's device has open (null = the board).
create or replace function game.set_viewing(p_player uuid, p_stage uuid) returns void
language sql as $$
  update game.sessions set viewing_stage_id = p_stage, viewing_at = now()
  where player_id = p_player and ended_at is null
    and (viewing_stage_id is distinct from p_stage or viewing_at is null or viewing_at < now() - interval '2 seconds');
$$;

-- Presence of one player: online (any open session seen recently), active
-- (tab visible), and what they have open.
create or replace function game.presence_json(p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'online', coalesce(bool_or(s.last_seen_at > now() - interval '80 seconds'), false),
    'active', coalesce(bool_or(s.last_active_at > now() - interval '80 seconds'), false),
    'viewingStageId', (array_agg(s.viewing_stage_id order by s.viewing_at desc nulls last)
                       filter (where s.last_seen_at > now() - interval '80 seconds'))[1],
    'lastSeenAt', max(s.last_seen_at))
  from game.sessions s
  where s.player_id = p_player and s.ended_at is null
$$;

create or replace function game.player_json(p game.players) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'displayName', p.display_name,
    'isPreview', p.is_preview,
    'teamId', p.team_id,
    'startedAt', p.started_at)
$$;

-- The team as its members see it: names, who has signed in, who's here now.
create or replace function game.team_json(p_team uuid, p_me uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'requireAll', t.require_all,
    'unlockedAt', t.unlocked_at,
    'completedAt', t.completed_at,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'displayName', p.display_name, 'me', p.id = p_me,
               'joined', p.started_at is not null) || game.presence_json(p.id)
             order by p.id = p_me desc, p.created_at)
      from game.players p where p.team_id = t.id and not p.is_preview), '[]'::jsonb))
  from game.teams t where t.id = p_team
$$;

-- The puzzle a team is playing, as its players see it. Theme and theme_config
-- drive the look (island, escape room…); nothing in here is ever an answer.
drop function if exists game.game_json();
create or replace function game.game_json(p_campaign uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'campaignId', c.id,
    'title', c.title,
    'tagline', c.tagline,
    'theme', c.theme,
    'themeConfig', c.theme_config,
    'playMode', c.play_mode,
    'waitingNote', c.waiting_note,
    'showStageNumbers', c.show_stage_numbers,
    'showStageTotal', c.show_stage_total)
  from game.campaigns c where c.id = p_campaign
$$;

create or replace function game.player_messages(p_player uuid) returns jsonb
language sql stable as $$
  select coalesce(jsonb_agg(m.j order by m.created_at desc), '[]'::jsonb)
  from (
    select created_at, jsonb_build_object(
      'id', id, 'kind', kind, 'body', body, 'stageId', stage_id,
      'createdAt', created_at, 'seenAt', seen_at) as j
    from game.messages
    where player_id = p_player
    order by created_at desc
    limit 100
  ) m
$$;

-- A cheap fingerprint of everything that should make a client refetch:
-- game-wide changes, team changes (a teammate solved something, the GM
-- skipped a stage…) and personal ones (a new message).
create or replace function game.player_stamp(p_player uuid) returns text
language sql stable as $$
  select s.revision::text || '.' || coalesce(t.revision, 0)::text || '.' || p.revision::text
  from game.settings s, game.players p left join game.teams t on t.id = p.team_id
  where s.id = 1 and p.id = p_player
$$;

create or replace function game.touch_player(p_player uuid) returns void
language sql as $$
  update game.players set revision = revision + 1 where id = p_player;
$$;

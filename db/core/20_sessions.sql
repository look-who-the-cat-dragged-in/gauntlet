-- ---------------------------------------------------------------------------
-- 20 · Player sessions
-- Players do not use Supabase Auth. They sign in with a username + access key
-- and receive an opaque random token. Only its SHA-256 hash is stored. Signing
-- in ends every other session for that player, so only one device can play
-- at a time.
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

create or replace function game.player_json(p game.players) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'displayName', p.display_name,
    'isPreview', p.is_preview,
    'startedAt', p.started_at)
$$;

create or replace function game.game_json() returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'title', s.title,
    'tagline', s.tagline,
    'showStageNumbers', s.show_stage_numbers,
    'showStageTotal', s.show_stage_total)
  from game.settings s where s.id = 1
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

-- A cheap fingerprint of everything that should make a client refetch.
create or replace function game.player_stamp(p_player uuid) returns text
language sql stable as $$
  select s.revision::text || '.' || p.revision::text
  from game.settings s, game.players p
  where s.id = 1 and p.id = p_player
$$;

create or replace function game.touch_player(p_player uuid) returns void
language sql as $$
  update game.players set revision = revision + 1 where id = p_player;
$$;

-- ---------------------------------------------------------------------------
-- 00 · Schema
-- Every table lives in the private `game` schema. It is never exposed through
-- the Data API, has no grants for anon/authenticated, and has RLS enabled with
-- no policies. The only way in is through the SECURITY DEFINER functions in
-- `public` (see 30_player_api.sql and 40_admin_api.sql).
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto with schema extensions;

create schema if not exists game;
revoke all on schema game from public;

-- Singleton row with game-wide settings. `revision` is bumped whenever the
-- game master changes something players can see, so clients know to refetch.
create table if not exists game.settings (
  id                          int primary key default 1 check (id = 1),
  title                       text not null default 'The Gauntlet',
  tagline                     text not null default 'Every lock has a key.',
  signin_note                 text not null default '',
  complete_title              text not null default 'You made it.',
  complete_body               text not null default 'Every stage, solved. Well played, {player}.',
  complete_image              text,
  show_stage_numbers          boolean not null default true,
  show_stage_total            boolean not null default false,
  default_attempts_per_minute int not null default 6,
  revision                    bigint not null default 1,
  updated_at                  timestamptz not null default now()
);
insert into game.settings (id) values (1) on conflict (id) do nothing;

create table if not exists game.admins (
  user_id    uuid primary key,
  email      text,
  created_at timestamptz not null default now()
);

create table if not exists game.stages (
  id            uuid primary key default gen_random_uuid(),
  type          text not null check (type ~ '^[a-z][a-z0-9_]{1,30}$'),
  title         text not null default 'Untitled stage',
  position      int not null default 0,
  enabled       boolean not null default false,
  public_config jsonb not null default '{}'::jsonb,
  secret_config jsonb not null default '{}'::jsonb,
  gm_notes      text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists stages_order_idx on game.stages (position, created_at);

create table if not exists game.players (
  id              uuid primary key default gen_random_uuid(),
  username        text not null unique check (username ~ '^[a-z0-9][a-z0-9_.-]{0,31}$'),
  display_name    text not null,
  key_hash        text not null,
  is_preview      boolean not null default false,
  forced_stage_id uuid references game.stages (id) on delete set null,
  revision        bigint not null default 1,
  started_at      timestamptz,
  completed_at    timestamptz,
  gm_notes        text not null default '',
  created_at      timestamptz not null default now()
);

create table if not exists game.sessions (
  id             uuid primary key default gen_random_uuid(),
  player_id      uuid not null references game.players (id) on delete cascade,
  token_hash     text not null unique,
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  last_active_at timestamptz,
  user_agent     text,
  ip             text,
  ended_at       timestamptz,
  end_reason     text
);
create index if not exists sessions_player_idx on game.sessions (player_id, created_at desc);

create table if not exists game.progress (
  player_id      uuid not null references game.players (id) on delete cascade,
  stage_id       uuid not null references game.stages (id) on delete cascade,
  first_seen_at  timestamptz not null default now(),
  solved_at      timestamptz,
  solved_by      text,
  active_seconds int not null default 0,
  attempts       int not null default 0,
  state          jsonb not null default '{}'::jsonb,
  primary key (player_id, stage_id)
);

create table if not exists game.messages (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references game.players (id) on delete cascade,
  stage_id   uuid references game.stages (id) on delete set null,
  kind       text not null check (kind in ('hint', 'note', 'taunt')),
  body       text not null,
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists messages_player_idx on game.messages (player_id, created_at desc);

create table if not exists game.events (
  id         bigint generated always as identity primary key,
  player_id  uuid references game.players (id) on delete cascade,
  stage_id   uuid references game.stages (id) on delete set null,
  kind       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_recent_idx on game.events (id desc);
create index if not exists events_player_idx on game.events (player_id, id desc);
create index if not exists events_attempts_idx on game.events (player_id, stage_id, kind, created_at desc);

create table if not exists game.login_attempts (
  id         bigint generated always as identity primary key,
  username   text not null,
  ok         boolean not null,
  ip         text,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_idx on game.login_attempts (username, created_at desc);

alter table game.settings       enable row level security;
alter table game.admins         enable row level security;
alter table game.stages         enable row level security;
alter table game.players        enable row level security;
alter table game.sessions       enable row level security;
alter table game.progress       enable row level security;
alter table game.messages       enable row level security;
alter table game.events         enable row level security;
alter table game.login_attempts enable row level security;

-- Any change to stages invalidates every player's cached view.
create or replace function game.tg_bump_revision() returns trigger
language plpgsql as $$
begin
  update game.settings set revision = revision + 1, updated_at = now() where id = 1;
  return null;
end $$;

create or replace trigger stages_bump_revision
  after insert or update or delete on game.stages
  for each statement execute function game.tg_bump_revision();

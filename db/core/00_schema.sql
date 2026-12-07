-- ---------------------------------------------------------------------------
-- 00 · Schema
-- Every table lives in the private `game` schema. It is never exposed through
-- the Data API, has no grants for anon/authenticated, and has RLS enabled with
-- no policies. The only way in is through the SECURITY DEFINER functions in
-- `public` (see 30_player_api.sql and 40_admin_api.sql).
--
-- v2 · Teams. Players now belong to a team and progress is shared by the
-- team: whoever solves a stage solves it for everyone on it. Older databases
-- are upgraded in place by 05_migrate.sql (nothing is deleted).
--
--          ,~~.
--         (  6 )-_,     The rubber duck reviewed this schema.
--    (\___ )=='-'       It had no notes. It never has notes.
--     \ .   ) )
--      \ `-' /
--   ~'`~'`~'`~'`~
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto with schema extensions;

create schema if not exists game;
revoke all on schema game from public;

-- Singleton row with game-wide settings. `revision` is bumped whenever the
-- game master changes something players can see, so clients know to refetch.
create table if not exists game.settings (
  id                          int primary key default 1 check (id = 1),
  title                       text not null default 'The Gauntlet',
  tagline                     text not null default '',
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

-- v2 settings ----------------------------------------------------------------
-- play_mode   'board' · every challenge in the current section is open at once
--                       (teammates split them up and work in parallel)
--             'path'  · one stage at a time, in order (the original game)
-- finale_*    the location revealed on the finish screen. Never sent to a
--             player until their team has solved every live stage.
-- target_minutes  the game master's time budget for a full team (used by the
--             control panel's estimates; players never see it).
alter table game.settings add column if not exists play_mode text not null default 'board'
  check (play_mode in ('board', 'path'));
alter table game.settings add column if not exists finale_lat double precision;
alter table game.settings add column if not exists finale_lng double precision;
alter table game.settings add column if not exists finale_label text not null default '';
alter table game.settings add column if not exists finale_note text not null default '';
alter table game.settings add column if not exists finale_map_link boolean not null default true;
alter table game.settings add column if not exists waiting_note text not null default '';
alter table game.settings add column if not exists target_minutes int not null default 150;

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

-- checkpoint   in board mode, a checkpoint starts a new section: nothing at or
--              below it opens until everything above it is solved.
-- est_minutes  the game master's own time estimate (overrides the built-in one).
alter table game.stages add column if not exists checkpoint boolean not null default false;
alter table game.stages add column if not exists est_minutes numeric;

-- Teams ------------------------------------------------------------------------
-- require_all  challenges stay locked until every member has signed in once
--              (so nobody can start before their teammate has opened their box).
-- is_test      a playtest team: shown separately and kept out of "real" stats.
-- is_preview   the hidden team behind the control panel's Preview button.
-- unlocked_at  when the challenges opened for them (the clock starts here).
create table if not exists game.teams (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default 'Team',
  is_test      boolean not null default false,
  is_preview   boolean not null default false,
  require_all  boolean not null default true,
  revision     bigint not null default 1,
  unlocked_at  timestamptz,
  completed_at timestamptz,
  gm_notes     text not null default '',
  created_at   timestamptz not null default now()
);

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
alter table game.players add column if not exists team_id uuid references game.teams (id) on delete restrict;
create index if not exists players_team_idx on game.players (team_id);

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
-- Presence: which stage this device has open right now (null = the board).
alter table game.sessions add column if not exists viewing_stage_id uuid references game.stages (id) on delete set null;
alter table game.sessions add column if not exists viewing_at timestamptz;

-- Shared progress: one row per team per stage, created when the stage first
-- becomes available to them. `state` is the stage type's private scratchpad.
create table if not exists game.team_progress (
  team_id          uuid not null references game.teams (id) on delete cascade,
  stage_id         uuid not null references game.stages (id) on delete cascade,
  unlocked_at      timestamptz not null default now(),
  first_opened_at  timestamptz,
  solved_at        timestamptz,
  solved_by        text,
  solved_by_player uuid references game.players (id) on delete set null,
  active_seconds   int not null default 0,
  attempts         int not null default 0,
  state            jsonb not null default '{}'::jsonb,
  primary key (team_id, stage_id)
);
create index if not exists team_progress_stage_idx on game.team_progress (stage_id);

-- Per-person stats on each stage (who opened what, for how long, how many tries).
create table if not exists game.member_progress (
  player_id       uuid not null references game.players (id) on delete cascade,
  stage_id        uuid not null references game.stages (id) on delete cascade,
  first_opened_at timestamptz not null default now(),
  active_seconds  int not null default 0,
  attempts        int not null default 0,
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
alter table game.events add column if not exists team_id uuid references game.teams (id) on delete cascade;
create index if not exists events_recent_idx on game.events (id desc);
create index if not exists events_player_idx on game.events (player_id, id desc);
create index if not exists events_team_idx on game.events (team_id, id desc);
create index if not exists events_attempts_idx on game.events (player_id, stage_id, kind, created_at desc);
create index if not exists events_team_attempts_idx on game.events (team_id, stage_id, kind, created_at desc);

create table if not exists game.login_attempts (
  id         bigint generated always as identity primary key,
  username   text not null,
  ok         boolean not null,
  ip         text,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_idx on game.login_attempts (username, created_at desc);

-- Scripted messages ------------------------------------------------------------
-- Taunts, hints and notes the game master writes ahead of time. Each one is
-- attached to a stage and fires once when its trigger is met:
--   trigger  'open'     · a player opens the stage
--            'minutes'  · a player has had it open for `threshold` minutes
--            'attempts' · the team has made `threshold` tries on it
--            'solved'   · somebody solves it
--   target   'trigger'  · whoever set it off (each player once)
--            'player'   · only `target_player_id`, and only for their own triggers
--            'team'     · everyone on the team (once per team)
create table if not exists game.scripted_messages (
  id               uuid primary key default gen_random_uuid(),
  stage_id         uuid not null references game.stages (id) on delete cascade,
  target           text not null default 'trigger' check (target in ('trigger', 'player', 'team')),
  target_player_id uuid references game.players (id) on delete cascade,
  trigger          text not null default 'open' check (trigger in ('open', 'minutes', 'attempts', 'solved')),
  threshold        int not null default 0,
  kind             text not null default 'taunt' check (kind in ('hint', 'note', 'taunt')),
  body             text not null default '',
  enabled          boolean not null default true,
  position         int not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists scripted_stage_idx on game.scripted_messages (stage_id, trigger);

create table if not exists game.scripted_sent (
  scripted_id uuid not null references game.scripted_messages (id) on delete cascade,
  team_id     uuid not null references game.teams (id) on delete cascade,
  player_id   uuid not null references game.players (id) on delete cascade,
  sent_at     timestamptz not null default now(),
  primary key (scripted_id, player_id)
);
create index if not exists scripted_sent_team_idx on game.scripted_sent (scripted_id, team_id);

alter table game.messages add column if not exists scripted_id uuid references game.scripted_messages (id) on delete set null;

alter table game.settings          enable row level security;
alter table game.admins            enable row level security;
alter table game.stages            enable row level security;
alter table game.teams             enable row level security;
alter table game.players           enable row level security;
alter table game.sessions          enable row level security;
alter table game.team_progress     enable row level security;
alter table game.member_progress   enable row level security;
alter table game.messages          enable row level security;
alter table game.events            enable row level security;
alter table game.login_attempts    enable row level security;
alter table game.scripted_messages enable row level security;
alter table game.scripted_sent     enable row level security;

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

-- ---------------------------------------------------------------------------
-- v3 · Puzzles (campaigns)
-- One database can now run several independent puzzles at once — say, one for
-- the siblings, one for the parents and one for the in-laws — each with its
-- own stages, its own theme, its own finish screen and its own hidden prize.
-- Every team plays exactly one puzzle; every stage belongs to exactly one.
-- Older databases are upgraded by 05_migrate.sql: everything that existed
-- becomes the first puzzle, so nothing changes for teams already playing.
--
-- theme         id of a style plugin (a folder in src/themes/). The database
--               doesn't know the list; unknown ids fall back to 'classic',
--               which must always be installed.
-- theme_config  presentation only, understood by that style alone (an
--               island's residents, an escape room's floors…).
--               Sent to players, so never put an answer in it.
-- archived      finished puzzles kept for reference ("Previous puzzles" in
--               the control panel's Library). Hidden from pickers; teams and
--               progress are untouched.
-- ---------------------------------------------------------------------------
create table if not exists game.campaigns (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null default 'Puzzle',
  title              text not null default 'The Gauntlet',
  tagline            text not null default '',
  theme              text not null default 'classic' check (theme ~ '^[a-z][a-z0-9_]{1,30}$'),
  theme_config       jsonb not null default '{}'::jsonb,
  play_mode          text not null default 'board' check (play_mode in ('board', 'path')),
  show_stage_numbers boolean not null default true,
  show_stage_total   boolean not null default false,
  waiting_note       text not null default '',
  complete_title     text not null default 'You made it.',
  complete_body      text not null default 'Every stage, solved. Well played, {player}.',
  complete_image     text,
  finale_lat         double precision,
  finale_lng         double precision,
  finale_label       text not null default '',
  finale_note        text not null default '',
  finale_map_link    boolean not null default true,
  target_minutes     int not null default 150,
  position           int not null default 0,
  gm_notes           text not null default '',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

alter table game.campaigns add column if not exists archived boolean not null default false;
alter table game.campaigns add column if not exists archived_at timestamptz;

alter table game.stages add column if not exists campaign_id uuid references game.campaigns (id) on delete cascade;
alter table game.teams  add column if not exists campaign_id uuid references game.campaigns (id) on delete restrict;
-- placement   where the stage lives inside its puzzle's style (which
--             resident asks for it, which object hides it…). Free-form JSON
--             understood by the style alone. Presentation only — sent to players.
alter table game.stages add column if not exists placement jsonb not null default '{}'::jsonb;
create index if not exists stages_campaign_order_idx on game.stages (campaign_id, position, created_at);
create index if not exists teams_campaign_idx on game.teams (campaign_id);

alter table game.campaigns enable row level security;

-- Safety net: anything inserted without a puzzle lands in the first one, so
-- older code paths (and older tests) keep working unchanged.
create or replace function game.tg_default_campaign() returns trigger
language plpgsql as $$
begin
  if new.campaign_id is null then
    select id into new.campaign_id from game.campaigns order by archived, position, created_at limit 1;
  end if;
  return new;
end $$;

create or replace trigger stages_default_campaign
  before insert on game.stages for each row execute function game.tg_default_campaign();
create or replace trigger teams_default_campaign
  before insert on game.teams for each row execute function game.tg_default_campaign();

-- Changing a puzzle's copy or theme is something players can see.
create or replace trigger campaigns_bump_revision
  after insert or update or delete on game.campaigns
  for each statement execute function game.tg_bump_revision();

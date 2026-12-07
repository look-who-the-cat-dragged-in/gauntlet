-- ---------------------------------------------------------------------------
-- 10 · Internal helpers (schema `game`, never callable by clients)
-- ---------------------------------------------------------------------------

-- Raise a stable, machine-readable error code. Clients map these to copy.
create or replace function game.fail(p_code text) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = p_code;
end $$;

-- Request metadata forwarded by PostgREST (used for the session/device log).
create or replace function game.request_headers() returns jsonb
language plpgsql stable as $$
declare h text := current_setting('request.headers', true);
begin
  if h is null or h = '' then return '{}'::jsonb; end if;
  return h::jsonb;
exception when others then
  return '{}'::jsonb;
end $$;

create or replace function game.client_ip() returns text
language sql stable as $$
  select nullif(btrim(split_part(coalesce(h ->> 'cf-connecting-ip', h ->> 'x-real-ip', h ->> 'x-forwarded-for', ''), ',', 1)), '')
  from (select game.request_headers() as h) s
$$;

create or replace function game.client_ua() returns text
language sql stable as $$
  select left(game.request_headers() ->> 'user-agent', 400)
$$;

-- Randomness ---------------------------------------------------------------

create or replace function game.new_token() returns text
language sql volatile as $$
  select encode(extensions.gen_random_bytes(32), 'hex')
$$;

create or replace function game.hash_token(p text) returns text
language sql immutable as $$
  select encode(extensions.digest(convert_to(coalesce(p, ''), 'UTF8'), 'sha256'), 'hex')
$$;

-- Uniform integer in [0, 2^56) from the CSPRNG.
create or replace function game.rand_u56() returns bigint
language sql volatile as $$
  select ('x' || encode(extensions.gen_random_bytes(7), 'hex'))::bit(56)::bigint
$$;

-- Seed for the Park–Miller generator: an integer in [1, 2^31 - 2].
create or replace function game.rand_seed() returns bigint
language sql volatile as $$
  select 1 + game.rand_u56() % 2147483646
$$;

-- Park–Miller "minimal standard" step. Mirrored exactly in src/lib/prng.ts.
create or replace function game.pm(s bigint) returns bigint
language sql immutable parallel safe as $$
  select (s * 48271) % 2147483647
$$;

-- Non-linear integer hash into [1, 2^31 - 2]. Mirrors hash31() in src/lib/prng.ts.
create or replace function game.hash31(x bigint) returns bigint
language plpgsql immutable parallel safe as $$
declare s bigint := (x % 2147483646) + 1;
begin
  s := (s * 48271) % 2147483647;
  s := ((s # (s >> 13)) % 2147483646) + 1;
  s := (s * 48271) % 2147483647;
  s := ((s # (s >> 7)) % 2147483646) + 1;
  return (s * 48271) % 2147483647;
end $$;

-- Deterministic random number in [0, 1) for (seed, k, j) — the SQL mirror of
-- hashRand() in src/lib/prng.ts (exported by the plugin SDK). Timed games use
-- it to replay a server-issued seed exactly. Pure and shared by any type.
create or replace function game.hash_rand(p_seed bigint, p_k bigint, p_j int) returns float8
language sql immutable parallel safe as $$
  select game.hash31(p_seed + p_k * 7919 + p_j * 104729)::float8 / 2147483647.0
$$;

-- The same function under the name the first types used for it.
create or replace function game.click_rand(p_seed bigint, p_k bigint, p_j int) returns float8
language sql immutable parallel safe as $$
  select game.hash_rand(p_seed, p_k, p_j)
$$;

-- Keys & answers -------------------------------------------------------------

-- Access keys are case-insensitive and ignore spaces/punctuation, so
-- "pgr yyg-p" and "PGRYYGP" are the same key.
create or replace function game.normalize_key(p text) returns text
language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Answer normalisation. Mirrored exactly in src/lib/answers.ts.
create or replace function game.normalize_answer(p_value text, p_spec jsonb) returns text
language plpgsql immutable as $$
declare v text := normalize(coalesce(p_value, ''), NFKC);
begin
  -- Curly quotes → straight quotes.
  v := translate(v,
    chr(8216) || chr(8217) || chr(8218) || chr(8219) || chr(8220) || chr(8221) || chr(8222) || chr(8223),
    repeat(chr(39), 4) || repeat(chr(34), 4));
  if not coalesce((p_spec ->> 'caseSensitive')::boolean, false) then
    v := lower(v);
  end if;
  if coalesce((p_spec ->> 'ignorePunctuation')::boolean, true) then
    v := regexp_replace(v, '[!-/:-@\[-`{-~]', '', 'g');
  end if;
  if coalesce((p_spec ->> 'ignoreSpaces')::boolean, false) then
    v := regexp_replace(v, E'[ \t\r\n\f\v]+', '', 'g');
  else
    v := btrim(regexp_replace(v, E'[ \t\r\n\f\v]+', ' ', 'g'));
  end if;
  return v;
end $$;

create or replace function game.parse_number(p text) returns numeric
language plpgsql immutable as $$
declare m text[];
begin
  m := regexp_match(replace(replace(coalesce(p, ''), ',', ''), ' ', ''), '-?[0-9]*\.?[0-9]+');
  if m is null then return null; end if;
  return m[1]::numeric;
exception when others then
  return null;
end $$;

-- "1:02:03", "7:32", "7:32.5" or plain seconds ("452") → seconds.
create or replace function game.parse_duration(p text) returns numeric
language plpgsql immutable as $$
declare
  v     text := btrim(coalesce(p, ''));
  parts text[];
  total numeric := 0;
  i     int;
begin
  if v ~ '^[0-9]+(\.[0-9]+)?$' then return v::numeric; end if;
  if v !~ '^[0-9]+(:[0-5]?[0-9]){1,2}(\.[0-9]+)?$' then return null; end if;
  parts := string_to_array(v, ':');
  for i in 1 .. array_length(parts, 1) loop
    total := total * 60 + parts[i]::numeric;
  end loop;
  return total;
exception when others then
  return null;
end $$;

-- Does `p_input` satisfy the answer spec? Spec shape (camelCase JSON):
--   { mode: 'text' | 'number' | 'time',
--     accepted: string[], caseSensitive, ignoreSpaces, ignorePunctuation,
--     number: { min, max }, time: { min, max } }
create or replace function game.check_answer(p_spec jsonb, p_input text) returns boolean
language plpgsql immutable as $$
declare
  v_mode text := coalesce(p_spec ->> 'mode', 'text');
  v_n    numeric;
  v_lo   numeric;
  v_hi   numeric;
  v_norm text;
  v_a    text;
begin
  if p_spec is null then return false; end if;
  if v_mode in ('number', 'time') then
    v_n := case v_mode when 'number' then game.parse_number(p_input) else game.parse_duration(p_input) end;
    if v_n is null then return false; end if;
    v_lo := nullif(p_spec -> v_mode ->> 'min', '')::numeric;
    v_hi := coalesce(nullif(p_spec -> v_mode ->> 'max', '')::numeric, v_lo);
    if v_lo is null then return false; end if;
    return v_n between least(v_lo, v_hi) and greatest(v_lo, v_hi);
  end if;

  v_norm := game.normalize_answer(p_input, p_spec);
  if v_norm = '' then return false; end if;
  for v_a in select jsonb_array_elements_text(coalesce(p_spec -> 'accepted', '[]'::jsonb)) loop
    if game.normalize_answer(v_a, p_spec) = v_norm then return true; end if;
  end loop;
  return false;
end $$;

-- Teams ----------------------------------------------------------------------

create or replace function game.team_of(p_player uuid) returns uuid
language sql stable as $$
  select team_id from game.players where id = p_player
$$;

-- Puzzles (campaigns) --------------------------------------------------------
-- Every team plays one puzzle and every stage belongs to one. These helpers
-- answer "which puzzle?" from whatever id is at hand.

-- The first puzzle: where anything created without a puzzle goes.
-- The puzzle used when a call doesn't name one: the first that isn't archived
-- (or the first of all, if every puzzle is archived).
create or replace function game.default_campaign() returns uuid
language sql stable as $$
  select id from game.campaigns order by archived, position, created_at limit 1
$$;

create or replace function game.campaign_of_team(p_team uuid) returns uuid
language sql stable as $$
  select campaign_id from game.teams where id = p_team
$$;

create or replace function game.campaign_of_player(p_player uuid) returns uuid
language sql stable as $$
  select t.campaign_id from game.players p join game.teams t on t.id = p.team_id where p.id = p_player
$$;

create or replace function game.campaign_of_stage(p_stage uuid) returns uuid
language sql stable as $$
  select campaign_id from game.stages where id = p_stage
$$;

create or replace function game.touch_team(p_team uuid) returns void
language sql as $$
  update game.teams set revision = revision + 1 where id = p_team;
$$;

-- Names of everyone on the player's team except them: "Alex" / "Alex & Jordan".
create or replace function game.teammate_names(p_player uuid) returns text
language sql stable as $$
  select coalesce(string_agg(o.display_name, ' & ' order by o.created_at), '')
  from game.players me
  join game.players o on o.team_id = me.team_id and o.id <> me.id and not o.is_preview
  where me.id = p_player
$$;

-- Events ---------------------------------------------------------------------

create or replace function game.log_event(p_player uuid, p_stage uuid, p_kind text, p_data jsonb default '{}'::jsonb)
returns void language sql as $$
  insert into game.events (player_id, team_id, stage_id, kind, data)
  values (p_player, game.team_of(p_player), p_stage, p_kind, coalesce(p_data, '{}'::jsonb));
$$;

-- For things that happen to a whole team (e.g. the game master skipping a stage).
create or replace function game.log_team_event(p_team uuid, p_stage uuid, p_kind text, p_data jsonb default '{}'::jsonb)
returns void language sql as $$
  insert into game.events (player_id, team_id, stage_id, kind, data)
  values (null, p_team, p_stage, p_kind, coalesce(p_data, '{}'::jsonb));
$$;

-- Make sure the per-member stats row exists (first open of a stage).
create or replace function game.ensure_member_progress(p_player uuid, p_stage uuid) returns boolean
language plpgsql as $$
declare v_n int;
begin
  insert into game.member_progress (player_id, stage_id) values (p_player, p_stage)
  on conflict (player_id, stage_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

-- Count `p_delta` tries against both the team and the person.
create or replace function game.bump_attempts(p_player uuid, p_stage uuid, p_delta int default 1) returns void
language plpgsql as $$
begin
  if coalesce(p_delta, 0) = 0 then return; end if;
  update game.team_progress set attempts = attempts + p_delta
  where team_id = game.team_of(p_player) and stage_id = p_stage;
  perform game.ensure_member_progress(p_player, p_stage);
  update game.member_progress set attempts = attempts + p_delta
  where player_id = p_player and stage_id = p_stage;
end $$;

create or replace function game.record_attempt(p_player uuid, p_stage uuid, p_value text, p_correct boolean, p_extra jsonb default '{}'::jsonb)
returns void language plpgsql as $$
begin
  perform game.log_event(p_player, p_stage, 'attempt',
    jsonb_build_object('value', left(coalesce(p_value, ''), 500), 'correct', p_correct) || coalesce(p_extra, '{}'::jsonb));
  perform game.bump_attempts(p_player, p_stage, 1);
end $$;

-- Rate limiting --------------------------------------------------------------

-- Attempts allowed per rolling minute for a stage (stage override → global default).
create or replace function game.attempt_limit(p_stage uuid) returns int
language sql stable as $$
  select coalesce(
    nullif(s.secret_config ->> 'attemptsPerMinute', '')::int,
    (select default_attempts_per_minute from game.settings where id = 1),
    6)
  from game.stages s where s.id = p_stage
$$;

-- Seconds until another attempt is allowed (0 = go ahead). The limit is shared
-- by the whole team, so two people guessing doesn't double the rate — the way
-- to go faster is to split up and work on different challenges.
create or replace function game.attempt_wait(p_player uuid, p_stage uuid, p_per_minute int) returns int
language sql stable as $$
  select case when coalesce(p_per_minute, 0) <= 0 then 0 else coalesce((
    select greatest(1, ceil(60 - extract(epoch from now() - min(x.created_at))))::int
    from (
      select created_at from game.events
      where team_id = game.team_of(p_player) and stage_id = p_stage and kind = 'attempt'
        and created_at > now() - interval '60 seconds'
      order by created_at desc
      limit p_per_minute
    ) x
    having count(*) >= p_per_minute
  ), 0) end
$$;

-- Stage ordering & availability ------------------------------------------------

-- 1-based position among the *live* stages of the same puzzle (null for drafts).
create or replace function game.stage_number(p_stage uuid) returns int
language sql stable as $$
  select case when t.enabled then (
    select count(*)::int from game.stages s
    where s.enabled and s.campaign_id = t.campaign_id
      and (s.position, s.created_at) <= (t.position, t.created_at)
  ) end
  from game.stages t where t.id = p_stage
$$;

-- v3: counts are per puzzle. The old zero-argument version is retired.
drop function if exists game.live_stage_count();
create or replace function game.live_stage_count(p_campaign uuid) returns int
language sql stable as $$
  select count(*)::int from game.stages where enabled and campaign_id = p_campaign
$$;

-- Every live stage with its order and section ("phase").
--   path mode  · each stage is its own section, so they come one at a time
--   board mode · a section runs from one checkpoint to the next
drop function if exists game.stage_plan();
create or replace function game.stage_plan(p_campaign uuid) returns table (stage_id uuid, ord int, phase int)
language sql stable as $$
  with live as (
    select s.id, s.checkpoint,
           row_number() over (order by s.position, s.created_at)::int as ord
    from game.stages s where s.enabled and s.campaign_id = p_campaign
  )
  select l.id, l.ord,
         case when (select play_mode from game.campaigns where id = p_campaign) = 'path' then l.ord
              else (sum(case when l.checkpoint then 1 else 0 end) over (order by l.ord))::int end
  from live l
$$;

-- Has every member signed in at least once (if the team requires it)?
create or replace function game.team_gate_open(p_team uuid) returns boolean
language sql stable as $$
  select t.is_preview or not t.require_all or not exists (
    select 1 from game.players p where p.team_id = t.id and not p.is_preview and p.started_at is null)
  from game.teams t where t.id = p_team
$$;

-- The stages a team can work on right now, in order: every unsolved live stage
-- in their current section. Preview teams get exactly their pinned stage.
create or replace function game.team_available_ids(p_team uuid) returns uuid[]
language plpgsql stable as $$
declare
  v_preview  boolean;
  v_campaign uuid;
  v_forced   uuid;
  v_phase    int;
  v_ids      uuid[];
begin
  select is_preview, campaign_id into v_preview, v_campaign from game.teams where id = p_team;
  if v_preview is null then return '{}'; end if;

  if v_preview then
    select forced_stage_id into v_forced from game.players where team_id = p_team and is_preview limit 1;
    if v_forced is null or exists (select 1 from game.team_progress
                                   where team_id = p_team and stage_id = v_forced and solved_at is not null) then
      return '{}';
    end if;
    return array[v_forced];
  end if;

  if not game.team_gate_open(p_team) then return '{}'; end if;

  select min(sp.phase) into v_phase
  from game.stage_plan(v_campaign) sp
  where not exists (select 1 from game.team_progress g
                    where g.team_id = p_team and g.stage_id = sp.stage_id and g.solved_at is not null);
  if v_phase is null then return '{}'; end if;

  select coalesce(array_agg(sp.stage_id order by sp.ord), '{}') into v_ids
  from game.stage_plan(v_campaign) sp
  where sp.phase = v_phase
    and not exists (select 1 from game.team_progress g
                    where g.team_id = p_team and g.stage_id = sp.stage_id and g.solved_at is not null);
  return v_ids;
end $$;

create or replace function game.team_current_phase(p_team uuid) returns int
language sql stable as $$
  select min(sp.phase) from game.stage_plan(game.campaign_of_team(p_team)) sp
  where not exists (select 1 from game.team_progress g
                    where g.team_id = p_team and g.stage_id = sp.stage_id and g.solved_at is not null)
$$;

create or replace function game.team_solved_count(p_team uuid) returns int
language sql stable as $$
  select count(*)::int from game.team_progress g join game.stages s on s.id = g.stage_id
  where g.team_id = p_team and g.solved_at is not null and s.enabled
    and s.campaign_id = (select campaign_id from game.teams where id = p_team)
$$;

-- Kept for callers that think in "the current stage": the first available one.
create or replace function game.current_stage_id(p_player uuid) returns uuid
language sql stable as $$
  select (game.team_available_ids(game.team_of(p_player)))[1]
$$;

create or replace function game.solved_live_count(p_player uuid) returns int
language sql stable as $$
  select game.team_solved_count(game.team_of(p_player))
$$;

-- Copy tokens ----------------------------------------------------------------
-- {player} the reader · {teammate} the rest of their team · {team} team name
-- {number} stage number · {solved} {total} {remaining} {percent} team progress
create or replace function game.render_tokens(p_text text, p_player uuid, p_stage uuid default null) returns text
language plpgsql stable as $$
declare
  v_text   text := coalesce(p_text, '');
  v_name   text;
  v_team   text;
  v_total  int;
  v_solved int;
begin
  if position('{' in v_text) = 0 then return v_text; end if;
  select p.display_name, t.name into v_name, v_team
  from game.players p left join game.teams t on t.id = p.team_id where p.id = p_player;
  v_total  := game.live_stage_count(game.campaign_of_player(p_player));
  v_solved := game.solved_live_count(p_player);
  v_text := replace(v_text, '{player}', coalesce(v_name, ''));
  v_text := replace(v_text, '{teammate}', coalesce(nullif(game.teammate_names(p_player), ''), 'your teammate'));
  v_text := replace(v_text, '{team}', coalesce(v_team, ''));
  v_text := replace(v_text, '{number}', coalesce(game.stage_number(p_stage)::text, ''));
  v_text := replace(v_text, '{solved}', v_solved::text);
  v_text := replace(v_text, '{total}', v_total::text);
  v_text := replace(v_text, '{remaining}', greatest(v_total - v_solved, 0)::text);
  v_text := replace(v_text, '{percent}', case when v_total = 0 then '0' else round(100.0 * v_solved / v_total)::text end);
  return v_text;
end $$;

-- Messages get three extra tokens about the moment they were sent:
-- {who} the player who set it off · {minutes} their minutes on the stage ·
-- {tries} the team's tries on the stage.
create or replace function game.render_message(p_text text, p_who uuid, p_reader uuid, p_stage uuid default null) returns text
language plpgsql stable as $$
declare
  v_text text := coalesce(p_text, '');
  v_who  text;
  v_secs int;
  v_try  int;
begin
  if position('{' in v_text) = 0 then return v_text; end if;
  select display_name into v_who from game.players where id = coalesce(p_who, p_reader);
  if p_stage is not null then
    select active_seconds into v_secs from game.member_progress where player_id = coalesce(p_who, p_reader) and stage_id = p_stage;
    select attempts into v_try from game.team_progress where team_id = game.team_of(p_reader) and stage_id = p_stage;
  end if;
  v_text := replace(v_text, '{who}', coalesce(v_who, ''));
  v_text := replace(v_text, '{minutes}', (coalesce(v_secs, 0) / 60)::text);
  v_text := replace(v_text, '{tries}', coalesce(v_try, 0)::text);
  return game.render_tokens(v_text, p_reader, p_stage);
end $$;

-- Deliver a message to one player and nudge their client to refetch.
create or replace function game.deliver_message(p_to uuid, p_kind text, p_body text, p_stage uuid default null, p_scripted uuid default null)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into game.messages (player_id, stage_id, kind, body, scripted_id)
  values (p_to, p_stage, p_kind, p_body, p_scripted)
  returning id into v_id;
  update game.players set revision = revision + 1 where id = p_to;
  return v_id;
end $$;

-- Fire any scripted messages on `p_stage` whose trigger `p_trigger` has just
-- been met by `p_player`. Each rule fires at most once per player (or once per
-- team for team-wide rules). Preview teams never receive scripted messages.
create or replace function game.fire_scripted(p_player uuid, p_stage uuid, p_trigger text) returns int
language plpgsql as $$
declare
  v_team    uuid := game.team_of(p_player);
  v_preview boolean;
  r         game.scripted_messages;
  v_secs    int;
  v_tries   int;
  v_sent    int := 0;
  v_to      uuid;
begin
  if v_team is null or p_stage is null then return 0; end if;
  select is_preview into v_preview from game.teams where id = v_team;
  if coalesce(v_preview, true) then return 0; end if;

  for r in
    select * from game.scripted_messages s
    where s.stage_id = p_stage and s.enabled and s.trigger = p_trigger and btrim(s.body) <> ''
    order by s.position, s.created_at
  loop
    if r.target = 'player' and r.target_player_id is distinct from p_player then continue; end if;
    if r.target = 'team' then
      if exists (select 1 from game.scripted_sent where scripted_id = r.id and team_id = v_team) then continue; end if;
    elsif exists (select 1 from game.scripted_sent where scripted_id = r.id and player_id = p_player) then
      continue;
    end if;

    if p_trigger = 'minutes' then
      select active_seconds into v_secs from game.member_progress where player_id = p_player and stage_id = p_stage;
      if coalesce(v_secs, 0) < greatest(r.threshold, 0) * 60 then continue; end if;
    elsif p_trigger = 'attempts' then
      select attempts into v_tries from game.team_progress where team_id = v_team and stage_id = p_stage;
      if coalesce(v_tries, 0) < greatest(r.threshold, 1) then continue; end if;
    end if;

    insert into game.scripted_sent (scripted_id, team_id, player_id) values (r.id, v_team, p_player)
    on conflict do nothing;
    for v_to in
      select id from game.players
      where not is_preview and ((r.target = 'team' and team_id = v_team) or (r.target <> 'team' and id = p_player))
    loop
      perform game.deliver_message(v_to, r.kind, game.render_message(r.body, p_player, v_to, p_stage), p_stage, r.id);
      v_sent := v_sent + 1;
    end loop;
    perform game.log_event(p_player, p_stage, 'scripted_sent',
      jsonb_build_object('scriptedId', r.id, 'kind', r.kind, 'target', r.target, 'trigger', r.trigger));
  end loop;
  return v_sent;
end $$;

-- Stage-type dispatch --------------------------------------------------------
-- Each stage type may define, in its own server.sql:
--   game.view_<type>(stage uuid, player uuid) → jsonb   (what the player sees)
--   game.act_<type>(stage uuid, player uuid, action text, payload jsonb) → jsonb
--                                                        (must include "solved")
--   game.live_<type>(stage uuid, player uuid) → jsonb   (GM-only live state)
--   game.meta_<type>(s game.stages) → jsonb             (GM-only config facts)
-- `player` is the person acting; their team's shared state is reached through
-- game.progress_state(player, stage). Adding a new puzzle type never requires
-- touching this file.

create or replace function game.dispatch_view(p_stage game.stages, p_player uuid) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  if to_regprocedure(format('game.%I(uuid,uuid)', 'view_' || p_stage.type)) is null then
    return coalesce(p_stage.public_config, '{}'::jsonb);
  end if;
  execute format('select game.%I($1, $2)', 'view_' || p_stage.type) into v using p_stage.id, p_player;
  return coalesce(v, '{}'::jsonb);
end $$;

create or replace function game.dispatch_act(p_stage game.stages, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  if to_regprocedure(format('game.%I(uuid,uuid,text,jsonb)', 'act_' || p_stage.type)) is null then
    return jsonb_build_object('ok', false, 'error', 'unsupported');
  end if;
  execute format('select game.%I($1, $2, $3, $4)', 'act_' || p_stage.type) into v
    using p_stage.id, p_player, p_action, coalesce(p_payload, '{}'::jsonb);
  return coalesce(v, jsonb_build_object('solved', false));
end $$;

-- Live state for the control panel. `p_player` is any member of the team.
create or replace function game.dispatch_live(p_stage game.stages, p_player uuid) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  if to_regprocedure(format('game.%I(uuid,uuid)', 'live_' || p_stage.type)) is null then
    return game.progress_state(p_player, p_stage.id) - 'members';
  end if;
  execute format('select game.%I($1, $2)', 'live_' || p_stage.type) into v using p_stage.id, p_player;
  return coalesce(v, '{}'::jsonb);
end $$;

-- Optional extra facts about a stage's config for the control panel — e.g. a
-- word count of secret text the editor shouldn't download. A type opts in by
-- defining game.meta_<type>(s game.stages) → jsonb; the result reaches the
-- editor as EditorProps.meta and summarize()/issues()/estimate() as `meta`.
create or replace function game.dispatch_meta(p_stage game.stages) returns jsonb
language plpgsql stable as $$
declare v jsonb;
begin
  if to_regprocedure(format('game.%I(game.stages)', 'meta_' || p_stage.type)) is null then
    return '{}'::jsonb;
  end if;
  execute format('select game.%I($1)', 'meta_' || p_stage.type) into v using p_stage;
  return coalesce(v, '{}'::jsonb);
end $$;

-- Progress state helpers used by stateful stage types ---------------------------
-- The team shares one state object per stage. Types that need something per
-- person (their own streak, their own click session) keep it under
-- state.members[<player id>] via member_state / set_member_state.

create or replace function game.progress_state(p_player uuid, p_stage uuid) returns jsonb
language sql stable as $$
  select coalesce((select state from game.team_progress
                   where team_id = game.team_of(p_player) and stage_id = p_stage), '{}'::jsonb)
$$;

create or replace function game.set_progress_state(p_player uuid, p_stage uuid, p_state jsonb) returns void
language sql as $$
  update game.team_progress set state = coalesce(p_state, '{}'::jsonb)
  where team_id = game.team_of(p_player) and stage_id = p_stage;
$$;

create or replace function game.member_state(p_player uuid, p_stage uuid) returns jsonb
language sql stable as $$
  select coalesce(game.progress_state(p_player, p_stage) -> 'members' -> (p_player::text), '{}'::jsonb)
$$;

create or replace function game.set_member_state(p_player uuid, p_stage uuid, p_member jsonb) returns void
language sql as $$
  update game.team_progress
  set state = coalesce(state, '{}'::jsonb) || jsonb_build_object('members',
                coalesce(state -> 'members', '{}'::jsonb) || jsonb_build_object(p_player::text, coalesce(p_member, '{}'::jsonb)))
  where team_id = game.team_of(p_player) and stage_id = p_stage;
$$;

-- Display name of a player (null-safe), for views that show who did what.
create or replace function game.player_name(p_player uuid) returns text
language sql stable as $$
  select display_name from game.players where id = p_player
$$;

create or replace function game.epoch(p timestamptz default now()) returns float8
language sql stable as $$
  select extract(epoch from p)::float8
$$;

-- Collect every storage path ("media/…") referenced anywhere in a config.
create or replace function game.media_paths(p_config jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(distinct v), '[]'::jsonb)
  from jsonb_path_query(coalesce(p_config, '{}'::jsonb), 'strict $.**') as v
  where jsonb_typeof(v) = 'string' and (v #>> '{}') like 'media/%'
$$;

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

-- Events ---------------------------------------------------------------------

create or replace function game.log_event(p_player uuid, p_stage uuid, p_kind text, p_data jsonb default '{}'::jsonb)
returns void language sql as $$
  insert into game.events (player_id, stage_id, kind, data)
  values (p_player, p_stage, p_kind, coalesce(p_data, '{}'::jsonb));
$$;

create or replace function game.record_attempt(p_player uuid, p_stage uuid, p_value text, p_correct boolean, p_extra jsonb default '{}'::jsonb)
returns void language sql as $$
  insert into game.events (player_id, stage_id, kind, data)
  values (p_player, p_stage, 'attempt',
          jsonb_build_object('value', left(coalesce(p_value, ''), 500), 'correct', p_correct) || coalesce(p_extra, '{}'::jsonb));
  update game.progress set attempts = attempts + 1
  where player_id = p_player and stage_id = p_stage;
$$;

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

-- Seconds until another attempt is allowed (0 = go ahead).
create or replace function game.attempt_wait(p_player uuid, p_stage uuid, p_per_minute int) returns int
language sql stable as $$
  select case when coalesce(p_per_minute, 0) <= 0 then 0 else coalesce((
    select greatest(1, ceil(60 - extract(epoch from now() - min(x.created_at))))::int
    from (
      select created_at from game.events
      where player_id = p_player and stage_id = p_stage and kind = 'attempt'
        and created_at > now() - interval '60 seconds'
      order by created_at desc
      limit p_per_minute
    ) x
    having count(*) >= p_per_minute
  ), 0) end
$$;

-- Stage ordering ---------------------------------------------------------------

-- 1-based position among *live* stages (null for drafts).
create or replace function game.stage_number(p_stage uuid) returns int
language sql stable as $$
  select case when t.enabled then (
    select count(*)::int from game.stages s
    where s.enabled and (s.position, s.created_at) <= (t.position, t.created_at)
  ) end
  from game.stages t where t.id = p_stage
$$;

create or replace function game.live_stage_count() returns int
language sql stable as $$
  select count(*)::int from game.stages where enabled
$$;

-- The stage a player is on: the first live stage they have not solved.
-- Preview players are pinned to a single stage.
create or replace function game.current_stage_id(p_player uuid) returns uuid
language sql stable as $$
  select case
    when p.is_preview then p.forced_stage_id
    else (
      select s.id from game.stages s
      where s.enabled
        and not exists (
          select 1 from game.progress g
          where g.player_id = p.id and g.stage_id = s.id and g.solved_at is not null)
      order by s.position, s.created_at
      limit 1)
  end
  from game.players p where p.id = p_player
$$;

create or replace function game.solved_live_count(p_player uuid) returns int
language sql stable as $$
  select count(*)::int from game.progress g join game.stages s on s.id = g.stage_id
  where g.player_id = p_player and g.solved_at is not null and s.enabled
$$;

-- Replace {player} {number} {solved} {total} {remaining} {percent} in GM copy.
create or replace function game.render_tokens(p_text text, p_player uuid, p_stage uuid default null) returns text
language plpgsql stable as $$
declare
  v_text   text := coalesce(p_text, '');
  v_name   text;
  v_total  int;
  v_solved int;
begin
  if position('{' in v_text) = 0 then return v_text; end if;
  select display_name into v_name from game.players where id = p_player;
  v_total  := game.live_stage_count();
  v_solved := game.solved_live_count(p_player);
  v_text := replace(v_text, '{player}', coalesce(v_name, ''));
  v_text := replace(v_text, '{number}', coalesce(game.stage_number(p_stage)::text, ''));
  v_text := replace(v_text, '{solved}', v_solved::text);
  v_text := replace(v_text, '{total}', v_total::text);
  v_text := replace(v_text, '{remaining}', greatest(v_total - v_solved, 0)::text);
  v_text := replace(v_text, '{percent}', case when v_total = 0 then '0' else round(100.0 * v_solved / v_total)::text end);
  return v_text;
end $$;

-- Stage-type dispatch --------------------------------------------------------
-- Each stage type may define, in its own server.sql:
--   game.view_<type>(stage uuid, player uuid) → jsonb   (what the player sees)
--   game.act_<type>(stage uuid, player uuid, action text, payload jsonb) → jsonb
--                                                        (must include "solved")
--   game.live_<type>(stage uuid, player uuid) → jsonb   (GM-only live state)
-- Adding a new puzzle type never requires touching this file.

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

create or replace function game.dispatch_live(p_stage game.stages, p_player uuid) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  if to_regprocedure(format('game.%I(uuid,uuid)', 'live_' || p_stage.type)) is null then
    select state into v from game.progress where player_id = p_player and stage_id = p_stage.id;
    return coalesce(v, '{}'::jsonb);
  end if;
  execute format('select game.%I($1, $2)', 'live_' || p_stage.type) into v using p_stage.id, p_player;
  return coalesce(v, '{}'::jsonb);
end $$;

-- Progress state helpers used by stateful stage types.
create or replace function game.progress_state(p_player uuid, p_stage uuid) returns jsonb
language sql stable as $$
  select coalesce((select state from game.progress where player_id = p_player and stage_id = p_stage), '{}'::jsonb)
$$;

create or replace function game.set_progress_state(p_player uuid, p_stage uuid, p_state jsonb) returns void
language sql as $$
  update game.progress set state = coalesce(p_state, '{}'::jsonb)
  where player_id = p_player and stage_id = p_stage;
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

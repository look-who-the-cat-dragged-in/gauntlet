-- Stage type: catch --------------------------------------------------------------------
-- Tap glowing specks before they vanish. Spawn times come from a seed issued
-- at 'start'; game.catch_spawn mirrors src/stages/catch/spawns.ts so each
-- claimed catch is re-checked: right speck, inside its lifetime, not in the
-- future. Decoys cost a point.
--
-- public_config: { body, itemName, decoyName, target, seconds, speed, decoys, color }
-- member state:  { run: { seed, startedAt }, best }

create or replace function game.catch_spawn(p_seed bigint, p_k int, p_seconds int, p_target int, p_speed int, p_decoys boolean,
                                            out t bigint, out life bigint, out decoy boolean)
language plpgsql immutable as $$
declare
  iv    bigint := greatest(120, floor((p_seconds * 1000) / (p_target * 1.7::float8)))::bigint;
  speed int := greatest(1, least(5, p_speed));
begin
  t := p_k * iv + floor(game.click_rand(p_seed, p_k, 1) * iv * 0.8::float8)::bigint;
  life := floor((2600 - speed * 320) * (0.7::float8 + 0.6::float8 * game.click_rand(p_seed, p_k, 2)))::bigint;
  decoy := p_decoys and game.click_rand(p_seed, p_k, 5) < 0.2::float8;
end $$;

create or replace function game.view_catch(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select (s.public_config - 'body') || jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'best', coalesce((ms ->> 'best')::int, 0),
    'run', null)
  from game.stages s, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_catch(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  ms       jsonb := game.member_state(p_player, p_stage);
  v_run    jsonb := ms -> 'run';
  v_secs   int;
  v_target int;
  v_speed  int;
  v_decoys boolean;
  v_seed   bigint;
  v_wall   float8;
  c        jsonb;
  v_k      int;
  v_t      bigint;
  v_seen   int[] := '{}';
  v_score  int := 0;
  v_max    int;
  sp       record;
begin
  select * into s from game.stages where id = p_stage;
  v_secs := greatest(5, least(300, coalesce((s.public_config ->> 'seconds')::int, 40)));
  v_target := greatest(1, coalesce((s.public_config ->> 'target')::int, 30));
  v_speed := coalesce((s.public_config ->> 'speed')::int, 2);
  v_decoys := coalesce((s.public_config ->> 'decoys')::boolean, true);

  if p_action = 'start' then
    v_seed := game.rand_seed();
    perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object('run', jsonb_build_object('seed', v_seed, 'startedAt', game.epoch())));
    return jsonb_build_object('solved', false, 'seed', v_seed);
  end if;
  if p_action <> 'finish' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if coalesce(jsonb_typeof(v_run), 'null') <> 'object' then return jsonb_build_object('ok', false, 'error', 'no_run'); end if;

  v_seed := (v_run ->> 'seed')::bigint;
  v_wall := (game.epoch() - (v_run ->> 'startedAt')::float8) * 1000;
  v_max := ceil((v_secs * 1000)::float8 / greatest(120, floor((v_secs * 1000) / (v_target * 1.7::float8))))::int;
  for c in select * from jsonb_array_elements(coalesce(p_payload -> 'catches', '[]'::jsonb)) limit 1000 loop
    v_k := (c ->> 'k')::int;
    v_t := round((c ->> 't')::numeric)::bigint;
    if v_k is null or v_t is null or v_k < 0 or v_k >= v_max or v_k = any(v_seen) then continue; end if;
    if v_t > v_secs * 1000 or v_t > v_wall + 3000 then continue; end if;
    select * into sp from game.catch_spawn(v_seed, v_k, v_secs, v_target, v_speed, v_decoys);
    if v_t < sp.t or v_t > sp.t + sp.life + 150 then continue; end if;
    v_seen := v_seen || v_k;
    v_score := v_score + case when sp.decoy then -1 else 1 end;
  end loop;

  perform game.record_attempt(p_player, p_stage, v_score || ' / ' || v_target, v_score >= v_target);
  perform game.set_member_state(p_player, p_stage, (ms - 'run') || jsonb_build_object('best', greatest(v_score, coalesce((ms ->> 'best')::int, 0))));
  return jsonb_build_object('solved', v_score >= v_target, 'score', v_score, 'target', v_target);
end $$;

create or replace function game.live_catch(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce(max((v ->> 'best')::int), 0))
  from jsonb_each(coalesce(game.progress_state(p_player, p_stage) -> 'members', '{}'::jsonb)) as m(k, v)
$$;

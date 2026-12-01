-- Stage type: hotspot ----------------------------------------------------------------
-- Tap the hidden thing in each picture. Each picture's answer is a run-length
-- encoded grid (src/stages/hotspot/mask.ts) kept in secret_config. A tap
-- counts if it lands on, or right next to, a shaded cell (fat fingers).
--
-- public_config: { body, target, images: [{ id, image, prompt }] }
-- secret_config: { masks: { id: { w, h, rle } }, attemptsPerMinute }
-- state: { found: [ids] }

-- Is cell (cx, cy) shaded in this mask?
create or replace function game.hotspot_cell(p_mask jsonb, p_cx int, p_cy int) returns boolean
language plpgsql immutable as $$
declare
  w     int := coalesce((p_mask ->> 'w')::int, 200);
  h     int := coalesce((p_mask ->> 'h')::int, 1);
  idx   bigint;
  pos   bigint := 0;
  on_   boolean := false;
  n     bigint;
begin
  if p_cx < 0 or p_cy < 0 or p_cx >= w or p_cy >= h then return false; end if;
  idx := p_cy::bigint * w + p_cx;
  for n in select x::bigint from unnest(string_to_array(coalesce(p_mask ->> 'rle', ''), ',')) x where x ~ '^[0-9]+$' loop
    if idx < pos + n then return on_; end if;
    pos := pos + n;
    on_ := not on_;
  end loop;
  return false;
end $$;

-- A tap at (x, y) in 0–1 image coordinates: on target, or one cell away.
create or replace function game.hotspot_hit(p_mask jsonb, p_x float8, p_y float8) returns boolean
language plpgsql immutable as $$
declare
  w  int := coalesce((p_mask ->> 'w')::int, 200);
  h  int := coalesce((p_mask ->> 'h')::int, 1);
  cx int := floor(p_x * w)::int;
  cy int := floor(p_y * h)::int;
  dx int;
  dy int;
begin
  if p_mask is null then return false; end if;
  for dx in -1 .. 1 loop
    for dy in -1 .. 1 loop
      if game.hotspot_cell(p_mask, cx + dx, cy + dy) then return true; end if;
    end loop;
  end loop;
  return false;
end $$;

create or replace function game.view_hotspot(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'target', coalesce(nullif(s.public_config ->> 'target', ''), 'it'),
    'images', (select coalesce(jsonb_agg(im || jsonb_build_object('found', coalesce(st -> 'found', '[]'::jsonb) ? (im ->> 'id')) order by o), '[]'::jsonb)
               from jsonb_array_elements(coalesce(s.public_config -> 'images', '[]'::jsonb)) with ordinality as x(im, o)))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_hotspot(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  st      jsonb := game.progress_state(p_player, p_stage);
  v_id    text := p_payload ->> 'id';
  v_x     float8 := (p_payload ->> 'x')::float8;
  v_y     float8 := (p_payload ->> 'y')::float8;
  v_found jsonb := coalesce(st -> 'found', '[]'::jsonb);
  v_wait  int;
  v_hit   boolean;
  v_total int;
begin
  if p_action <> 'tap' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  if v_id is null or v_x is null or v_y is null or v_x < 0 or v_x > 1 or v_y < 0 or v_y > 1
     or not exists (select 1 from jsonb_array_elements(coalesce(s.public_config -> 'images', '[]'::jsonb)) im where im ->> 'id' = v_id) then
    return jsonb_build_object('ok', false, 'error', 'bad_tap');
  end if;
  if v_found ? v_id then return jsonb_build_object('solved', false, 'hit', true, 'already', true); end if;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait); end if;

  v_hit := game.hotspot_hit(s.secret_config -> 'masks' -> v_id, v_x, v_y);
  perform game.record_attempt(p_player, p_stage, v_id || ' @ ' || round(v_x::numeric, 3) || ',' || round(v_y::numeric, 3), v_hit);
  if not v_hit then return jsonb_build_object('solved', false, 'hit', false); end if;

  v_found := v_found || to_jsonb(v_id);
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('found', v_found));
  select jsonb_array_length(coalesce(s.public_config -> 'images', '[]'::jsonb)) into v_total;
  return jsonb_build_object('solved', jsonb_array_length(v_found) >= v_total, 'hit', true, 'found', jsonb_array_length(v_found));
end $$;

create or replace function game.live_hotspot(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('found', jsonb_array_length(coalesce(st -> 'found', '[]'::jsonb)),
    'total', (select jsonb_array_length(coalesce(public_config -> 'images', '[]'::jsonb)) from game.stages where id = p_stage))
  from game.progress_state(p_player, p_stage) st
$$;

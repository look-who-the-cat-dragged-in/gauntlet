-- Stage type: espresso ---------------------------------------------------------------
-- A tiny espresso model. Each team's machine has a hidden sweet-spot grind
-- (state.target, drawn on first use). Finer than the sweet spot → higher
-- pressure, longer shot, bitter; coarser → low pressure, gushing, sour.
-- Dose and tamp nudge things too. The hopper holds one dose and the tank two
-- shots, so refilling is part of the ritual.
--
-- public_config: { body, machineName, shots, tolerance: 'easy' | 'normal' | 'hard' }
-- state: { target, beans, water, pulled, perfect, last, sourRun, bitterRun }

create or replace function game.view_espresso(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'machineName', coalesce(nullif(s.public_config ->> 'machineName', ''), 'The machine'),
    'shots', greatest(1, coalesce((s.public_config ->> 'shots')::int, 1)),
    'tolerance', coalesce(s.public_config ->> 'tolerance', 'normal'),
    'beans', coalesce((st ->> 'beans')::numeric, 0),
    'water', coalesce((st ->> 'water')::numeric, 0),
    'perfect', coalesce((st ->> 'perfect')::int, 0),
    'pulled', coalesce((st ->> 'pulled')::int, 0),
    'last', st -> 'last')
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_espresso(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_target int := (st ->> 'target')::int;
  v_beans  numeric := coalesce((st ->> 'beans')::numeric, 0);
  v_water  numeric := coalesce((st ->> 'water')::numeric, 0);
  v_grind  int := round(coalesce((p_payload ->> 'grind')::numeric, 15))::int;
  v_dose   numeric := round(coalesce((p_payload ->> 'dose')::numeric, 18), 1);
  v_tamp   numeric := round(coalesce((p_payload ->> 'tamp')::numeric, 15), 1);
  v_tol    numeric;
  v_p      numeric;
  v_t      numeric;
  v_yield  numeric;
  v_taste  text;
  v_say    text;
  v_ok     boolean;
  v_res    jsonb;
  v_perf   int := coalesce((st ->> 'perfect')::int, 0);
  v_sour   int := coalesce((st ->> 'sourRun')::int, 0);
  v_bitter int := coalesce((st ->> 'bitterRun')::int, 0);
begin
  select * into s from game.stages where id = p_stage;
  if v_target is null then
    v_target := 9 + floor(random() * 13)::int;   -- 9 … 21 on a 1–30 dial
    st := st || jsonb_build_object('target', v_target);
  end if;

  if p_action = 'refill' then
    if p_payload ->> 'what' = 'beans' then v_beans := 22; elsif p_payload ->> 'what' = 'water' then v_water := 250;
    else return jsonb_build_object('ok', false, 'error', 'bad_refill'); end if;
    perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('beans', v_beans, 'water', v_water));
    return jsonb_build_object('solved', false, 'beans', v_beans, 'water', v_water);
  end if;
  if p_action <> 'pull' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  v_grind := greatest(1, least(30, v_grind));
  v_dose := greatest(12, least(24, v_dose));
  v_tamp := greatest(0, least(40, v_tamp));
  if v_beans < v_dose then return jsonb_build_object('ok', false, 'error', 'no_beans'); end if;
  if v_water < 120 then return jsonb_build_object('ok', false, 'error', 'no_water'); end if;

  v_tol := case coalesce(s.public_config ->> 'tolerance', 'normal') when 'easy' then 1.5 when 'hard' then 0.6 else 1 end;
  v_p := 9 + (v_target - v_grind) * 0.55 + (v_tamp - 15) * 0.06 + (v_dose - 18) * 0.3 + (random() - 0.5) * 0.3;
  v_t := 28 + (v_target - v_grind) * 2.6 + (v_tamp - 15) * 0.3 + (v_dose - 18) * 1.5 + (random() - 0.5) * 2;
  v_p := round(greatest(0, least(15, v_p))::numeric, 1);
  v_t := round(greatest(4, least(90, v_t))::numeric, 0);
  v_yield := round(least(60, v_dose * 2 * (30 / greatest(v_t, 10)) ^ 0.35)::numeric, 0);

  if v_tamp < 6 then
    v_taste := 'channeled'; v_say := 'Water found a shortcut through that loose puck. Tamp harder.';
  elsif v_dose > 21 then
    v_taste := 'overflow'; v_say := 'The basket’s overfilled — the portafilter barely locked in.';
  elsif v_dose < 15 then
    v_taste := 'weak'; v_say := 'Watery and sad. That’s not enough coffee in the basket.';
  elsif v_p < 9 - 1.2 * v_tol or v_t < 28 - 5 * v_tol then
    v_taste := 'sour'; v_say := 'Gushed out fast — thin and sour.';
  elsif v_p > 9 + 1.2 * v_tol or v_t > 28 + 6 * v_tol then
    v_taste := 'bitter'; v_say := 'It barely dripped — harsh and bitter.';
  else
    v_taste := 'perfect'; v_say := 'Syrupy, tiger-striped, sweet. *Chef’s kiss.*';
  end if;
  v_ok := v_taste = 'perfect';
  v_sour := case when v_taste = 'sour' then v_sour + 1 else 0 end;
  v_bitter := case when v_taste = 'bitter' then v_bitter + 1 else 0 end;
  -- A gentle nudge after a few of the same mistake.
  if v_sour >= 3 then v_say := v_say || ' (Fast and sour usually means: grind finer.)'; end if;
  if v_bitter >= 3 then v_say := v_say || ' (Slow and bitter usually means: grind coarser.)'; end if;
  if v_tamp > 30 then v_say := v_say || ' Also, you tamped so hard the counter creaked.'; end if;
  if v_ok then v_perf := v_perf + 1; end if;

  v_res := jsonb_build_object('grind', v_grind, 'dose', v_dose, 'tamp', v_tamp, 'pressure', v_p, 'seconds', v_t,
    'yieldG', v_yield, 'taste', v_taste, 'verdict', v_say, 'perfect', v_ok);
  perform game.record_attempt(p_player, p_stage, 'grind ' || v_grind || ' · ' || v_p || ' bar · ' || v_t || 's', v_ok,
    jsonb_build_object('taste', v_taste));
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'beans', v_beans - v_dose, 'water', v_water - 120, 'pulled', coalesce((st ->> 'pulled')::int, 0) + 1,
    'perfect', v_perf, 'last', v_res, 'sourRun', v_sour, 'bitterRun', v_bitter));
  return jsonb_build_object('solved', v_perf >= greatest(1, coalesce((s.public_config ->> 'shots')::int, 1)),
    'shot', v_res, 'beans', v_beans - v_dose, 'water', v_water - 120, 'perfect', v_perf);
end $$;

create or replace function game.live_espresso(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('target', (st ->> 'target')::int, 'pulled', coalesce((st ->> 'pulled')::int, 0),
                            'perfect', coalesce((st ->> 'perfect')::int, 0))
  from game.progress_state(p_player, p_stage) st
$$;

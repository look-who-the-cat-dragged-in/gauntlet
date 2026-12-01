-- Stage type: match -------------------------------------------------------------
-- Pair each left card with a right card. The pairs live in secret_config.
-- Right-hand cards are shuffled per team so their order gives nothing away.
--
-- public_config: { body, leftTitle, rightTitle, left: [card], right: [card], feedback, pairWord }
-- secret_config: { pairs: { leftId: rightId }, attemptsPerMinute }
-- state: { best, tries }

create or replace function game.view_match(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select (s.public_config - 'body' - 'right') || jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'right', (select coalesce(jsonb_agg(c order by md5(s.id::text || game.team_of(p_player)::text || (c ->> 'id'))), '[]'::jsonb)
              from jsonb_array_elements(coalesce(s.public_config -> 'right', '[]'::jsonb)) c),
    'best', coalesce((st ->> 'best')::int, 0),
    'tries', coalesce((st ->> 'tries')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_match(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  st      jsonb := game.progress_state(p_player, p_stage);
  v_wait  int;
  v_given jsonb := coalesce(p_payload -> 'pairs', '{}'::jsonb);
  v_n     int := 0;
  v_right int := 0;
  v_marks jsonb := '{}'::jsonb;
  r       record;
  v_ok    boolean;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if coalesce(jsonb_typeof(v_given), 'null') <> 'object' then return jsonb_build_object('ok', false, 'error', 'bad_pairs'); end if;
  select * into s from game.stages where id = p_stage;
  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait); end if;

  for r in select key, value #>> '{}' as want from jsonb_each(coalesce(s.secret_config -> 'pairs', '{}'::jsonb)) loop
    v_n := v_n + 1;
    if (v_given ->> r.key) = r.want then
      v_right := v_right + 1;
      v_marks := v_marks || jsonb_build_object(r.key, true);
    else
      v_marks := v_marks || jsonb_build_object(r.key, false);
    end if;
  end loop;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  v_ok := v_right = v_n;

  perform game.record_attempt(p_player, p_stage, v_right || ' / ' || v_n, v_ok);
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'best', greatest(v_right, coalesce((st ->> 'best')::int, 0)),
    'tries', coalesce((st ->> 'tries')::int, 0) + 1));
  return jsonb_build_object('solved', v_ok, 'right', v_right, 'total', v_n,
    'marks', case when s.public_config ->> 'feedback' = 'pairs' then v_marks end);
end $$;

create or replace function game.live_match(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce((st ->> 'best')::int, 0), 'tries', coalesce((st ->> 'tries')::int, 0),
    'total', (select count(*) from game.stages s, jsonb_object_keys(coalesce(s.secret_config -> 'pairs', '{}'::jsonb)) k where s.id = p_stage))
  from game.progress_state(p_player, p_stage) st
$$;

-- Stage type: order -------------------------------------------------------------
-- Put shuffled items back in the right order. The right order lives only in
-- secret_config.order; players get the items shuffled (per team, stable
-- between visits) and learn only how close they got.
--
-- public_config: { body, items: [{ id, label, sub, image }], link, feedback, topLabel, bottomLabel }
-- secret_config: { order: [ids], attemptsPerMinute }
-- state: { best, tries }

create or replace function game.view_order(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    -- Stable shuffle per team: same order on every visit and every phone.
    'items', (select coalesce(jsonb_agg(it order by md5(s.id::text || game.team_of(p_player)::text || (it ->> 'id'))), '[]'::jsonb)
              from jsonb_array_elements(coalesce(s.public_config -> 'items', '[]'::jsonb)) it),
    'link', s.public_config -> 'link',
    'feedback', coalesce(s.public_config ->> 'feedback', 'count'),
    'topLabel', coalesce(nullif(s.public_config ->> 'topLabel', ''), 'First'),
    'bottomLabel', coalesce(nullif(s.public_config ->> 'bottomLabel', ''), 'Last'),
    'best', coalesce((st ->> 'best')::int, 0),
    'tries', coalesce((st ->> 'tries')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_order(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_wait   int;
  v_want   jsonb;
  v_given  jsonb := coalesce(p_payload -> 'order', '[]'::jsonb);
  v_n      int;
  v_right  int := 0;
  v_marks  jsonb := '[]'::jsonb;
  v_ok     boolean;
  i        int;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  v_want := coalesce(s.secret_config -> 'order', '[]'::jsonb);
  v_n := jsonb_array_length(v_want);
  if v_n = 0 or coalesce(jsonb_typeof(v_given), 'null') <> 'array' then return jsonb_build_object('ok', false, 'error', 'bad_order'); end if;
  if jsonb_array_length(v_given) <> v_n then return jsonb_build_object('ok', false, 'error', 'bad_order'); end if;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait); end if;

  for i in 0 .. v_n - 1 loop
    if (v_given ->> i) = (v_want ->> i) then
      v_right := v_right + 1;
      v_marks := v_marks || 'true'::jsonb;
    else
      v_marks := v_marks || 'false'::jsonb;
    end if;
  end loop;
  v_ok := v_right = v_n;

  perform game.record_attempt(p_player, p_stage, v_right || ' / ' || v_n, v_ok);
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'best', greatest(v_right, coalesce((st ->> 'best')::int, 0)),
    'tries', coalesce((st ->> 'tries')::int, 0) + 1));

  return jsonb_build_object('solved', v_ok, 'right', v_right, 'total', v_n,
    'marks', case when s.public_config ->> 'feedback' = 'positions' then v_marks end,
    'count', case when coalesce(s.public_config ->> 'feedback', 'count') in ('count', 'positions') then v_right end);
end $$;

create or replace function game.live_order(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce((st ->> 'best')::int, 0), 'tries', coalesce((st ->> 'tries')::int, 0),
    'total', (select jsonb_array_length(coalesce(secret_config -> 'order', '[]'::jsonb)) from game.stages where id = p_stage))
  from game.progress_state(p_player, p_stage) st
$$;

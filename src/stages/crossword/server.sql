-- Stage type: crossword --------------------------------------------------------------
-- A mini crossword. The solution is in secret_config; players get the grid's
-- shape (where the black squares are) and the clues. The team's letters are
-- kept in state so a refresh — or a teammate — picks up where they left off.
--
-- public_config: { body, width, height, across: { n: clue }, down: { n: clue }, feedback }
-- secret_config: { solution: [row strings, '#' = black], attemptsPerMinute }
-- state: { letters: [row-major letters], checks }

create or replace function game.view_crossword(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'width', coalesce((s.public_config ->> 'width')::int, 5),
    'height', coalesce((s.public_config ->> 'height')::int, 5),
    -- Only the shape: '#' stays, every letter becomes '.'.
    'shape', (select coalesce(jsonb_agg(regexp_replace(r #>> '{}', '[^#]', '.', 'g') order by o), '[]'::jsonb)
              from jsonb_array_elements(coalesce(s.secret_config -> 'solution', '[]'::jsonb)) with ordinality as x(r, o)),
    'across', coalesce(s.public_config -> 'across', '{}'::jsonb),
    'down', coalesce(s.public_config -> 'down', '{}'::jsonb),
    'feedback', coalesce(s.public_config ->> 'feedback', 'count'),
    'letters', coalesce(st -> 'letters', '[]'::jsonb))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_crossword(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_given  jsonb := coalesce(p_payload -> 'letters', '[]'::jsonb);
  v_sol    text := '';
  v_wait   int;
  v_wrong  jsonb := '[]'::jsonb;
  v_open   int := 0;
  i        int;
  v_want   text;
  v_have   text;
begin
  select * into s from game.stages where id = p_stage;
  select string_agg(r #>> '{}', '' order by o) into v_sol
  from jsonb_array_elements(coalesce(s.secret_config -> 'solution', '[]'::jsonb)) with ordinality as x(r, o);
  v_sol := coalesce(v_sol, '');
  if coalesce(jsonb_typeof(v_given), 'null') <> 'array' then return jsonb_build_object('ok', false, 'error', 'bad_grid'); end if;
  if jsonb_array_length(v_given) > 400 then return jsonb_build_object('ok', false, 'error', 'bad_grid'); end if;
  -- Keep only single letters / digits.
  select coalesce(jsonb_agg(left(upper(regexp_replace(coalesce(x #>> '{}', ''), '[^A-Za-z0-9]', '', 'g')), 1) order by o), '[]'::jsonb)
    into v_given from jsonb_array_elements(v_given) with ordinality as t(x, o);

  if p_action = 'save' then
    perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('letters', v_given));
    return jsonb_build_object('solved', false, 'saved', true);
  end if;
  if p_action <> 'check' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait); end if;

  for i in 1 .. length(v_sol) loop
    v_want := substr(v_sol, i, 1);
    if v_want = '#' then continue; end if;
    v_open := v_open + 1;
    v_have := coalesce(v_given ->> (i - 1), '');
    if v_have <> v_want then v_wrong := v_wrong || to_jsonb(i - 1); end if;
  end loop;

  perform game.record_attempt(p_player, p_stage, (v_open - jsonb_array_length(v_wrong)) || ' / ' || v_open, jsonb_array_length(v_wrong) = 0);
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('letters', v_given, 'checks', coalesce((st ->> 'checks')::int, 0) + 1));
  return jsonb_build_object('solved', v_open > 0 and jsonb_array_length(v_wrong) = 0,
    'wrongCount', case when coalesce(s.public_config ->> 'feedback', 'count') in ('count', 'cells') then jsonb_array_length(v_wrong) end,
    'wrong', case when s.public_config ->> 'feedback' = 'cells' then v_wrong end);
end $$;

create or replace function game.live_crossword(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'filled', (select count(*) from jsonb_array_elements_text(coalesce(st -> 'letters', '[]'::jsonb)) l where l <> ''),
    'open', (select sum(length(regexp_replace(r #>> '{}', '#', '', 'g'))) from game.stages s, jsonb_array_elements(coalesce(s.secret_config -> 'solution', '[]'::jsonb)) r where s.id = p_stage),
    'checks', coalesce((st ->> 'checks')::int, 0))
  from game.progress_state(p_player, p_stage) st
$$;

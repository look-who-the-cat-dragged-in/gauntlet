-- Stage type: quiz --------------------------------------------------------------------
-- A trivia round: multiple-choice and typed questions, submitted together.
-- Reaching the pass mark solves it. By default they only learn their score
-- (so they have to work out which ones are wrong); optionally each question
-- is marked right or wrong. Answers stay in the database.
--
-- public_config: { body, questions: [{ id, prompt, kind: 'choice' | 'text', options, image }],
--                  passMark (null = all), feedback: 'score' | 'questions' }
-- secret_config: { answers: { <id>: { choice: int } | { text: AnswerSpec } }, attemptsPerMinute }
-- state: { best, tries }

create or replace function game.quiz_pass_mark(p_public jsonb) returns int
language sql immutable as $$
  select least(jsonb_array_length(coalesce(p_public -> 'questions', '[]'::jsonb)),
               greatest(1, coalesce(nullif(p_public ->> 'passMark', '')::int,
                                    jsonb_array_length(coalesce(p_public -> 'questions', '[]'::jsonb)))))
$$;

create or replace function game.view_quiz(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', q ->> 'id', 'prompt', coalesce(q ->> 'prompt', ''),
                    'kind', case when q ->> 'kind' = 'text' then 'text' else 'choice' end,
                    'options', case when q ->> 'kind' = 'text' then '[]'::jsonb else coalesce(q -> 'options', '[]'::jsonb) end,
                    'image', q -> 'image') order by o), '[]'::jsonb)
                  from jsonb_array_elements(coalesce(s.public_config -> 'questions', '[]'::jsonb)) with ordinality as x(q, o)),
    'passMark', game.quiz_pass_mark(s.public_config),
    'feedback', case when s.public_config ->> 'feedback' = 'questions' then 'questions' else 'score' end,
    'document', case when jsonb_typeof(s.public_config -> 'document') = 'object' then s.public_config -> 'document' end,
    'best', coalesce((st ->> 'best')::int, 0),
    'tries', coalesce((st ->> 'tries')::int, 0))
  from game.stages s, game.progress_state(p_player, p_stage) st
  where s.id = p_stage
$$;

create or replace function game.act_quiz(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_wait   int;
  q        jsonb;
  v_id     text;
  v_key    jsonb;
  v_given  jsonb;
  v_right  boolean;
  v_score  int := 0;
  v_total  int := 0;
  v_pass   int;
  v_marks  jsonb := '{}'::jsonb;
  v_ok     boolean;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;

  for q in select * from jsonb_array_elements(coalesce(s.public_config -> 'questions', '[]'::jsonb)) loop
    v_id := q ->> 'id';
    v_key := s.secret_config -> 'answers' -> v_id;
    v_given := p_payload -> 'answers' -> v_id;
    v_total := v_total + 1;
    if q ->> 'kind' = 'text' then
      v_right := v_given is not null and jsonb_typeof(v_given) = 'string'
                 and game.check_answer(v_key -> 'text', v_given #>> '{}');
    else
      v_right := v_given is not null and jsonb_typeof(v_given) = 'number'
                 and (v_key ->> 'choice') is not null and (v_given #>> '{}')::numeric = (v_key ->> 'choice')::numeric;
    end if;
    v_right := coalesce(v_right, false);
    if v_right then v_score := v_score + 1; end if;
    v_marks := v_marks || jsonb_build_object(coalesce(v_id, ''), v_right);
  end loop;

  if v_total = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  v_pass := game.quiz_pass_mark(s.public_config);
  v_ok := v_score >= v_pass;
  perform game.record_attempt(p_player, p_stage, v_score || ' / ' || v_total, v_ok, jsonb_build_object('score', v_score));
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object(
    'best', greatest(v_score, coalesce((st ->> 'best')::int, 0)),
    'tries', coalesce((st ->> 'tries')::int, 0) + 1));

  return jsonb_build_object('solved', v_ok, 'score', v_score, 'total', v_total, 'passMark', v_pass,
    'results', case when s.public_config ->> 'feedback' = 'questions' then v_marks end);
end $$;

create or replace function game.live_quiz(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('best', coalesce((st ->> 'best')::int, 0), 'tries', coalesce((st ->> 'tries')::int, 0))
  from game.progress_state(p_player, p_stage) st
$$;

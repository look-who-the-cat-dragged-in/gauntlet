-- Stage type: answer ----------------------------------------------------------
-- Instructions + optional photos + a free-text answer checked against the
-- GM's answer spec (exact text, any of several, a number range or a time).

create or replace function game.view_answer(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'images', coalesce(s.public_config -> 'images', '[]'::jsonb),
    'placeholder', coalesce(s.public_config ->> 'placeholder', ''),
    'submitLabel', coalesce(nullif(s.public_config ->> 'submitLabel', ''), 'Submit'),
    'inputMode', case coalesce(s.secret_config -> 'answer' ->> 'mode', 'text')
                   when 'number' then 'decimal' when 'time' then 'time' else 'text' end)
  from game.stages s where s.id = p_stage
$$;

create or replace function game.act_answer(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  v_input text := left(coalesce(p_payload ->> 'answer', ''), 500);
  v_wait  int;
  v_ok    boolean;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if btrim(v_input) = '' then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  select * into s from game.stages where id = p_stage;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;

  v_ok := game.check_answer(s.secret_config -> 'answer', v_input);
  perform game.record_attempt(p_player, p_stage, v_input, v_ok);
  return jsonb_build_object('solved', v_ok, 'correct', v_ok);
end $$;

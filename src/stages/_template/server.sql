-- Stage type: skeleton ----------------------------------------------------------
-- Made from src/stages/_template. Type the secret word; a hint appears after a few team misses.
--
-- The four hooks (all optional except act_):
--   game.view_skeleton(stage uuid, player uuid) → jsonb     what the player sees
--   game.act_skeleton(stage, player, action text, payload jsonb) → jsonb
--                                                            must include "solved"
--   game.live_skeleton(stage uuid, player uuid) → jsonb     GM-only live state
--   game.meta_skeleton(s game.stages) → jsonb               GM-only config facts
--
-- Rules: answers live in secret_config and are only ever compared here. The
-- team's shared state is game.progress_state / set_progress_state; per-person
-- state is game.member_state / set_member_state. Helpers: game.record_attempt,
-- game.attempt_wait, game.attempt_limit, game.render_tokens, game.log_event.

create or replace function game.view_skeleton(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'prompt', game.render_tokens(coalesce(s.public_config ->> 'prompt', ''), p_player, s.id),
    'wrong', coalesce((game.progress_state(p_player, s.id) ->> 'wrong')::int, 0),
    'hint', case when coalesce((game.progress_state(p_player, s.id) ->> 'wrong')::int, 0)
                      >= coalesce((s.public_config ->> 'hintAfter')::int, 3)
                 then nullif(s.public_config ->> 'hint', '') end)
  from game.stages s where s.id = p_stage
$$;

create or replace function game.act_skeleton(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  v_state jsonb;
  v_guess text := lower(btrim(coalesce(p_payload ->> 'value', '')));
  v_wait  int;
  v_right boolean;
begin
  if p_action <> 'guess' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if v_guess = '' then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  select * into s from game.stages where id = p_stage;

  -- Shared, team-wide rate limit.
  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait); end if;

  v_right := v_guess = lower(btrim(coalesce(s.secret_config ->> 'answer', '')));
  perform game.record_attempt(p_player, p_stage, v_guess, v_right);

  if not v_right then
    v_state := game.progress_state(p_player, p_stage);
    perform game.set_progress_state(p_player, p_stage, v_state || jsonb_build_object(
      'wrong', coalesce((v_state ->> 'wrong')::int, 0) + 1, 'last', v_guess));
  end if;
  return jsonb_build_object('ok', true, 'solved', v_right);
end $$;

create or replace function game.live_skeleton(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('wrong', coalesce((st ->> 'wrong')::int, 0), 'last', st ->> 'last')
  from (select game.progress_state(p_player, p_stage) as st) x
$$;

-- Example meta hook: the editor could show the answer length without
-- re-reading the secret. Delete it if your type doesn't need one.
create or replace function game.meta_skeleton(s game.stages) returns jsonb
language sql stable as $$
  select jsonb_build_object('answerLength', length(btrim(coalesce(s.secret_config ->> 'answer', ''))))
$$;

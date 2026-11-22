-- Stage type: interstitial ------------------------------------------------------
-- A message page between puzzles ("Halfway there…"). Solved by continuing.

create or replace function game.view_interstitial(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'heading', game.render_tokens(coalesce(s.public_config ->> 'heading', ''), p_player, s.id),
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'buttonLabel', coalesce(nullif(s.public_config ->> 'buttonLabel', ''), 'Continue'),
    'image', s.public_config -> 'image',
    'tone', coalesce(s.public_config ->> 'tone', 'calm'))
  from game.stages s where s.id = p_stage
$$;

create or replace function game.act_interstitial(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language sql as $$
  select case when p_action = 'continue'
    then jsonb_build_object('solved', true)
    else jsonb_build_object('ok', false, 'error', 'unsupported') end
$$;

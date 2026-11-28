-- Stage type: page --------------------------------------------------------------
-- A plain page: your own title, words and photos, and a button to carry on.
-- No theatrics (that's what Interlude is for). Solved by pressing the button.
--
-- public_config: { body, images, buttonLabel }

create or replace function game.view_page(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'images', coalesce(s.public_config -> 'images', '[]'::jsonb),
    'buttonLabel', coalesce(nullif(s.public_config ->> 'buttonLabel', ''), 'Continue'))
  from game.stages s where s.id = p_stage
$$;

create or replace function game.act_page(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language sql as $$
  select case when p_action = 'continue'
    then jsonb_build_object('solved', true)
    else jsonb_build_object('ok', false, 'error', 'unsupported') end
$$;

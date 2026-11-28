-- Stage type: captcha ---------------------------------------------------------------
-- "I'm not a robot": select every picture (or every tile of one picture) that
-- matches the prompt. Several rounds in a row; the right tiles never leave the
-- database. Optionally, one wrong answer sends them back to round one.
--
-- public_config: { body, checkboxLabel, resetOnMiss,
--                  rounds: [{ prompt, mode: 'photos' | 'tiles', images: MediaItem[],
--                             image: MediaItem | null, rows, cols }] }
-- secret_config: { answers: int[][], attemptsPerMinute }
-- state: { round }

create or replace function game.captcha_tiles(p_round jsonb) returns int
language sql immutable as $$
  select case when p_round ->> 'mode' = 'tiles'
              then greatest(1, least(8, coalesce((p_round ->> 'rows')::int, 4))) * greatest(1, least(8, coalesce((p_round ->> 'cols')::int, 4)))
              else jsonb_array_length(coalesce(p_round -> 'images', '[]'::jsonb)) end
$$;

create or replace function game.captcha_public(p_stage uuid, p_player uuid, st jsonb) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'checkboxLabel', coalesce(nullif(s.public_config ->> 'checkboxLabel', ''), 'I''m not a robot'),
    'rounds', jsonb_array_length(coalesce(s.public_config -> 'rounds', '[]'::jsonb)),
    'round', coalesce((st ->> 'round')::int, 0),
    -- Only the round they're on: later pictures stay out of the browser.
    'current', case when coalesce((st ->> 'round')::int, 0) < jsonb_array_length(coalesce(s.public_config -> 'rounds', '[]'::jsonb))
                    then (select jsonb_build_object(
                            'prompt', coalesce(r ->> 'prompt', ''),
                            'mode', case when r ->> 'mode' = 'tiles' then 'tiles' else 'photos' end,
                            'images', case when r ->> 'mode' = 'tiles' then '[]'::jsonb else coalesce(r -> 'images', '[]'::jsonb) end,
                            'image', case when r ->> 'mode' = 'tiles' then r -> 'image' end,
                            'rows', greatest(1, least(8, coalesce((r ->> 'rows')::int, 4))),
                            'cols', greatest(1, least(8, coalesce((r ->> 'cols')::int, 4))),
                            'tiles', game.captcha_tiles(r))
                          from (select s.public_config -> 'rounds' -> coalesce((st ->> 'round')::int, 0) as r) x) end)
  from game.stages s where s.id = p_stage
$$;

create or replace function game.view_captcha(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select game.captcha_public(p_stage, p_player, game.progress_state(p_player, p_stage))
$$;

create or replace function game.act_captcha(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  st      jsonb := game.progress_state(p_player, p_stage);
  v_round int := coalesce((st ->> 'round')::int, 0);
  v_count int;
  v_tiles int;
  v_want  int[];
  v_got   int[];
  v_ok    boolean;
  v_wait  int;
begin
  if p_action <> 'verify' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  v_count := jsonb_array_length(coalesce(s.public_config -> 'rounds', '[]'::jsonb));
  if v_count = 0 then return jsonb_build_object('ok', false, 'error', 'empty'); end if;

  -- A teammate may have moved them on to the next round in the meantime.
  if (p_payload ->> 'round')::int is distinct from v_round then
    return jsonb_build_object('ok', false, 'error', 'stale_round', 'state', game.captcha_public(p_stage, p_player, st));
  end if;

  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;

  v_tiles := game.captcha_tiles(s.public_config -> 'rounds' -> v_round);
  select coalesce(array_agg(distinct x::int order by x::int), '{}') into v_want
  from jsonb_array_elements_text(coalesce(s.secret_config -> 'answers' -> v_round, '[]'::jsonb)) x
  where x ~ '^[0-9]+$' and x::int < v_tiles;
  begin
    select coalesce(array_agg(distinct x::int order by x::int), '{}') into v_got
    from jsonb_array_elements_text(coalesce(p_payload -> 'picks', '[]'::jsonb)) x;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'bad_picks');
  end;

  v_ok := v_got = v_want;
  perform game.record_attempt(p_player, p_stage, 'round ' || (v_round + 1) || ': ' || array_to_string(v_got, ','), v_ok,
    jsonb_build_object('round', v_round));

  if v_ok then
    v_round := v_round + 1;
  elsif coalesce((s.public_config ->> 'resetOnMiss')::boolean, false) then
    v_round := 0;
  end if;
  st := st || jsonb_build_object('round', v_round);
  perform game.set_progress_state(p_player, p_stage, st);

  return jsonb_build_object('solved', v_ok and v_round >= v_count, 'correct', v_ok,
                            'state', game.captcha_public(p_stage, p_player, st));
end $$;

create or replace function game.live_captcha(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'round', coalesce((st ->> 'round')::int, 0),
    'rounds', (select jsonb_array_length(coalesce(public_config -> 'rounds', '[]'::jsonb)) from game.stages where id = p_stage))
  from game.progress_state(p_player, p_stage) st
$$;

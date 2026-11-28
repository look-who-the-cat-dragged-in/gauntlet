-- Stage type: coinflip ------------------------------------------------------------
-- Call heads or tails; the server flips with a CSPRNG *after* receiving the
-- call. Solved after `streak` correct calls in a row. A minimum interval
-- between flips stops scripted spamming.
--
-- Teams: every player keeps their own streak (state.members[<player>]), so two
-- people flipping at once doubles the team's chances — the first to reach the
-- streak solves it for everyone. `best` is the team's best ever.

create or replace function game.view_coinflip(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'target', greatest(1, coalesce((s.public_config ->> 'streak')::int, 10)),
    'streak', coalesce((ms ->> 'streak')::int, 0),
    'best', coalesce((st ->> 'best')::int, 0),
    'minIntervalMs', greatest(200, coalesce((s.secret_config ->> 'minIntervalMs')::int, 900)))
  from game.stages s, game.progress_state(p_player, p_stage) st, game.member_state(p_player, p_stage) ms
  where s.id = p_stage
$$;

create or replace function game.act_coinflip(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  ms       jsonb := game.member_state(p_player, p_stage);
  v_call   text := upper(left(coalesce(p_payload ->> 'call', ''), 1));
  v_now    float8 := game.epoch();
  v_last   float8 := coalesce((ms ->> 'lastFlipAt')::float8, 0);
  v_min    int;
  v_target int;
  v_result text;
  v_streak int := coalesce((ms ->> 'streak')::int, 0);
  v_best   int := coalesce((st ->> 'best')::int, 0);
  v_flips  int := coalesce((ms ->> 'flips')::int, 0);
  v_hit    boolean;
begin
  if p_action <> 'flip' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if v_call not in ('H', 'T') then return jsonb_build_object('ok', false, 'error', 'bad_call'); end if;
  select * into s from game.stages where id = p_stage;
  v_min := greatest(200, coalesce((s.secret_config ->> 'minIntervalMs')::int, 900));
  v_target := greatest(1, coalesce((s.public_config ->> 'streak')::int, 10));

  if (v_now - v_last) * 1000 < v_min then
    return jsonb_build_object('ok', false, 'error', 'too_fast',
      'retryAfterMs', ceil(v_min - (v_now - v_last) * 1000)::int);
  end if;

  v_result := case when get_byte(extensions.gen_random_bytes(1), 0) & 1 = 0 then 'H' else 'T' end;
  v_hit := v_result = v_call;
  v_streak := case when v_hit then v_streak + 1 else 0 end;
  v_flips := v_flips + 1;
  if v_streak > v_best then
    v_best := v_streak;
    if v_best >= 3 then
      perform game.log_event(p_player, p_stage, 'coin_best', jsonb_build_object('streak', v_best, 'flips', v_flips));
    end if;
  end if;

  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('best', v_best));
  perform game.set_member_state(p_player, p_stage, ms || jsonb_build_object(
    'streak', v_streak, 'best', greatest(v_streak, coalesce((ms ->> 'best')::int, 0)), 'flips', v_flips, 'lastFlipAt', v_now));
  perform game.bump_attempts(p_player, p_stage, 1);

  return jsonb_build_object('result', v_result, 'correct', v_hit, 'streak', v_streak, 'best', v_best,
                            'target', v_target, 'solved', v_streak >= v_target);
end $$;

create or replace function game.live_coinflip(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'streak', coalesce((select max(coalesce((v ->> 'streak')::int, 0)) from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)), 0),
    'best', coalesce((st ->> 'best')::int, 0),
    'flips', coalesce((select sum(coalesce((v ->> 'flips')::int, 0))::int from jsonb_each(coalesce(st -> 'members', '{}'::jsonb)) as m(k, v)), 0))
  from game.progress_state(p_player, p_stage) st
$$;

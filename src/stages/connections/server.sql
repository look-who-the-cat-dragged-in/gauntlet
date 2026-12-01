-- Stage type: connections --------------------------------------------------------
-- Sixteen words in four secret groups. A guess is four words; a right guess
-- reveals that group, a wrong one costs a mistake ("one away" if three of the
-- four share a group). Out of mistakes → the board resets.
--
-- public_config: { body, mistakes }
-- secret_config: { groups: [{ name, words: [4], level }] }
-- state: { found: [group index], mistakes, resets, guessed: [sorted word lists] }

create or replace function game.conn_norm(p text) returns text
language sql immutable as $$ select upper(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'))) $$;

create or replace function game.view_connections(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  with s as (select * from game.stages where id = p_stage),
  st as (select game.progress_state(p_player, p_stage) as st),
  g as (
    select (ord - 1)::int as idx, grp
    from s, jsonb_array_elements(coalesce(s.secret_config -> 'groups', '[]'::jsonb)) with ordinality as x(grp, ord)
  ),
  found as (select (x #>> '{}')::int as idx, o from st, jsonb_array_elements(coalesce(st.st -> 'found', '[]'::jsonb)) with ordinality as f(x, o))
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'mistakes', greatest(1, coalesce((s.public_config ->> 'mistakes')::int, 4)),
    'mistakesLeft', greatest(0, greatest(1, coalesce((s.public_config ->> 'mistakes')::int, 4)) - coalesce((st.st ->> 'mistakes')::int, 0)),
    'found', (select coalesce(jsonb_agg(jsonb_build_object('name', g.grp ->> 'name', 'level', coalesce((g.grp ->> 'level')::int, 0),
                                                           'words', (select jsonb_agg(game.conn_norm(w #>> '{}')) from jsonb_array_elements(g.grp -> 'words') w))
                                        order by found.o), '[]'::jsonb)
              from found join g on g.idx = found.idx),
    'words', (select coalesce(jsonb_agg(game.conn_norm(w #>> '{}') order by md5(s.id::text || game.team_of(p_player)::text || game.conn_norm(w #>> '{}'))), '[]'::jsonb)
              from g, jsonb_array_elements(g.grp -> 'words') w
              where g.idx not in (select idx from found)))
  from s, st
$$;

create or replace function game.act_connections(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s        game.stages;
  st       jsonb := game.progress_state(p_player, p_stage);
  v_found  jsonb := coalesce(st -> 'found', '[]'::jsonb);
  v_max    int;
  v_miss   int := coalesce((st ->> 'mistakes')::int, 0);
  v_guess  text[];
  v_key    text;
  g        record;
  v_hit    int;
  v_best   int := 0;
  v_group  jsonb;
  v_n      int;
begin
  if p_action <> 'guess' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  v_max := greatest(1, coalesce((s.public_config ->> 'mistakes')::int, 4));

  select array_agg(distinct game.conn_norm(x #>> '{}') order by game.conn_norm(x #>> '{}')) into v_guess
  from jsonb_array_elements(coalesce(p_payload -> 'words', '[]'::jsonb)) x;
  if coalesce(array_length(v_guess, 1), 0) <> 4 then return jsonb_build_object('ok', false, 'error', 'pick_four'); end if;
  v_key := array_to_string(v_guess, '|');
  if coalesce(st -> 'guessed', '[]'::jsonb) ? v_key then
    return jsonb_build_object('ok', false, 'error', 'already_guessed');
  end if;

  for g in select (ord - 1)::int as idx, grp
           from jsonb_array_elements(coalesce(s.secret_config -> 'groups', '[]'::jsonb)) with ordinality as x(grp, ord) loop
    if v_found @> to_jsonb(g.idx) then continue; end if;
    select count(*) into v_hit from jsonb_array_elements(g.grp -> 'words') w where game.conn_norm(w #>> '{}') = any(v_guess);
    if v_hit = 4 then
      v_found := v_found || to_jsonb(g.idx);
      v_group := jsonb_build_object('name', g.grp ->> 'name', 'level', coalesce((g.grp ->> 'level')::int, 0),
                                    'words', (select jsonb_agg(game.conn_norm(w #>> '{}')) from jsonb_array_elements(g.grp -> 'words') w));
      exit;
    end if;
    v_best := greatest(v_best, v_hit);
  end loop;

  if v_group is not null then
    select jsonb_array_length(coalesce(s.secret_config -> 'groups', '[]'::jsonb)) into v_n;
    perform game.record_attempt(p_player, p_stage, v_key, true);
    perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('found', v_found,
      'guessed', coalesce(st -> 'guessed', '[]'::jsonb) || to_jsonb(v_key)));
    return jsonb_build_object('solved', jsonb_array_length(v_found) >= v_n, 'correct', true, 'group', v_group);
  end if;

  v_miss := v_miss + 1;
  perform game.record_attempt(p_player, p_stage, v_key, false, jsonb_build_object('oneAway', v_best = 3));
  if v_miss >= v_max then
    -- Out of mistakes: start the board again (keep count of resets for the GM).
    perform game.set_progress_state(p_player, p_stage, jsonb_build_object('found', '[]'::jsonb, 'mistakes', 0,
      'resets', coalesce((st ->> 'resets')::int, 0) + 1, 'guessed', '[]'::jsonb));
    return jsonb_build_object('solved', false, 'correct', false, 'oneAway', v_best = 3, 'reset', true);
  end if;
  perform game.set_progress_state(p_player, p_stage, st || jsonb_build_object('mistakes', v_miss,
    'guessed', coalesce(st -> 'guessed', '[]'::jsonb) || to_jsonb(v_key)));
  return jsonb_build_object('solved', false, 'correct', false, 'oneAway', v_best = 3, 'mistakesLeft', v_max - v_miss);
end $$;

create or replace function game.live_connections(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('found', coalesce(st -> 'found', '[]'::jsonb), 'mistakes', coalesce((st ->> 'mistakes')::int, 0),
                            'resets', coalesce((st ->> 'resets')::int, 0))
  from game.progress_state(p_player, p_stage) st
$$;

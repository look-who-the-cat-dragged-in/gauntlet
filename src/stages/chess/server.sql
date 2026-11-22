-- Stage type: chess (Solitaire Chess) -----------------------------------------------
-- Every move must capture; pieces move as in chess (pawns capture diagonally
-- toward the top row, no promotion); solved when one piece remains. There is
-- no stored answer — the server replays the submitted moves against the rules,
-- so any valid solution counts. Mirrored in src/stages/chess/rules.ts.
--
-- public_config: { body, board: { rows, cols, pieces: [{ t, r, c }] } }

create or replace function game.chess_check(p_board jsonb, p_moves jsonb) returns jsonb
language plpgsql immutable as $$
declare
  v_rows   int := (p_board ->> 'rows')::int;
  v_cols   int := (p_board ->> 'cols')::int;
  v_cells  text[];
  v_pc     jsonb;
  v_m      jsonb;
  v_left   int := 0;
  v_n      int := 0;
  fr int; fc int; tr int; tc int; dr int; dc int; sr int; sc int; k int;
  v_t      text;
  v_legal  boolean;
begin
  if v_rows is null or v_cols is null or v_rows not between 2 and 12 or v_cols not between 2 and 12 then
    return jsonb_build_object('ok', false, 'reason', 'bad_board');
  end if;
  v_cells := array_fill(''::text, array[v_rows * v_cols]);
  for v_pc in select * from jsonb_array_elements(coalesce(p_board -> 'pieces', '[]'::jsonb)) loop
    fr := (v_pc ->> 'r')::int; fc := (v_pc ->> 'c')::int;
    if fr between 0 and v_rows - 1 and fc between 0 and v_cols - 1 and upper(v_pc ->> 't') in ('K','Q','R','B','N','P') then
      if v_cells[fr * v_cols + fc + 1] = '' then v_left := v_left + 1; end if;
      v_cells[fr * v_cols + fc + 1] := upper(v_pc ->> 't');
    end if;
  end loop;
  if jsonb_typeof(p_moves) <> 'array' then
    return jsonb_build_object('ok', false, 'reason', 'bad_moves');
  end if;

  for v_m in select * from jsonb_array_elements(p_moves) loop
    v_n := v_n + 1;
    begin
      fr := (v_m ->> 0)::int; fc := (v_m ->> 1)::int; tr := (v_m ->> 2)::int; tc := (v_m ->> 3)::int;
    exception when others then
      return jsonb_build_object('ok', false, 'reason', 'bad_move', 'move', v_n);
    end;
    if fr is null or fc is null or tr is null or tc is null
       or fr not between 0 and v_rows - 1 or tr not between 0 and v_rows - 1
       or fc not between 0 and v_cols - 1 or tc not between 0 and v_cols - 1 then
      return jsonb_build_object('ok', false, 'reason', 'bad_move', 'move', v_n);
    end if;
    v_t := v_cells[fr * v_cols + fc + 1];
    if v_t = '' or v_cells[tr * v_cols + tc + 1] = '' or (fr = tr and fc = tc) then
      return jsonb_build_object('ok', false, 'reason', 'illegal', 'move', v_n);
    end if;
    dr := tr - fr; dc := tc - fc;
    v_legal := case v_t
      when 'K' then greatest(abs(dr), abs(dc)) = 1
      when 'N' then (abs(dr) = 1 and abs(dc) = 2) or (abs(dr) = 2 and abs(dc) = 1)
      when 'P' then dr = -1 and abs(dc) = 1
      when 'R' then dr = 0 or dc = 0
      when 'B' then abs(dr) = abs(dc)
      when 'Q' then dr = 0 or dc = 0 or abs(dr) = abs(dc)
      else false end;
    if v_legal and v_t in ('R', 'B', 'Q') then
      sr := sign(dr)::int; sc := sign(dc)::int;
      for k in 1 .. greatest(abs(dr), abs(dc)) - 1 loop
        if v_cells[(fr + sr * k) * v_cols + (fc + sc * k) + 1] <> '' then v_legal := false; exit; end if;
      end loop;
    end if;
    if not v_legal then
      return jsonb_build_object('ok', false, 'reason', 'illegal', 'move', v_n);
    end if;
    v_cells[tr * v_cols + tc + 1] := v_t;
    v_cells[fr * v_cols + fc + 1] := '';
    v_left := v_left - 1;
  end loop;

  return jsonb_build_object('ok', v_left = 1, 'remaining', v_left, 'moves', v_n);
end $$;

-- Algebraic-style notation (files a, b, c… left to right; ranks count up from the bottom).
create or replace function game.chess_notation(p_moves jsonb, p_rows int) returns text
language sql immutable as $$
  select coalesce(string_agg(
    chr(97 + (m ->> 1)::int) || (p_rows - (m ->> 0)::int)::text || 'x' || chr(97 + (m ->> 3)::int) || (p_rows - (m ->> 2)::int)::text,
    ' ' order by o), '')
  from jsonb_array_elements(case when jsonb_typeof(p_moves) = 'array' then p_moves else '[]'::jsonb end) with ordinality as x(m, o)
$$;

create or replace function game.view_chess(p_stage uuid, p_player uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'board', coalesce(s.public_config -> 'board', jsonb_build_object('rows', 4, 'cols', 4, 'pieces', '[]'::jsonb)))
  from game.stages s where s.id = p_stage
$$;

create or replace function game.act_chess(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s      game.stages;
  v_res  jsonb;
  v_wait int;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  select * into s from game.stages where id = p_stage;
  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;
  v_res := game.chess_check(s.public_config -> 'board', p_payload -> 'moves');
  perform game.record_attempt(p_player, p_stage, game.chess_notation(p_payload -> 'moves', coalesce((s.public_config -> 'board' ->> 'rows')::int, 8)),
                              coalesce((v_res ->> 'ok')::boolean, false));
  return jsonb_build_object('solved', coalesce((v_res ->> 'ok')::boolean, false), 'check', v_res);
end $$;

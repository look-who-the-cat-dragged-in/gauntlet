-- Stage type: wordwall ---------------------------------------------------------------
-- A huge wall of words; the player must find word #n by counting. The text and
-- the target live in secret_config. The wall is sent to the client obfuscated
-- (per-request XOR keystream, with invisible decoy words mixed in) and drawn
-- on <canvas>, so it can't be selected, searched, copied, or read from the DOM
-- or the network tab. Decoder: src/stages/wordwall/codec.ts.
--
-- public_config: { body, prompt }   ("{n}" in the prompt becomes the target)
-- secret_config: { text, target, attemptsPerMinute }

create or replace function game.wordwall_words(p_text text) returns text[]
language sql immutable as $$
  select case when btrim(coalesce(p_text, '')) = '' then '{}'::text[]
              else regexp_split_to_array(btrim(p_text), E'[ \t\r\n\f\v]+') end
$$;

-- Keystream byte for token t, byte j. Mirrored in codec.ts.
create or replace function game.ww_mix(p_key bigint, p_t bigint, p_j bigint) returns int
language sql immutable parallel safe as $$
  select ((game.hash31(p_key + p_t * 7919 + p_j * 104729) >> 7) & 255)::int
$$;

-- Stream layout per token: [flag][length][utf-8 bytes…], every byte XOR'd.
-- Decoy tokens have flag bits 0x24 both set; real tokens never do.
create or replace function game.wordwall_encode(p_words text[], p_key bigint, p_decoy_rate float8 default 0.12)
returns text
language sql volatile as $$
  with real as (
    select w, i from unnest(p_words) with ordinality as u(w, i)
  ), toks as (
    select i * 2 as pos, w, false as decoy from real
    union all
    select i * 2 - 1, p_words[1 + floor(random() * array_length(p_words, 1))::int], true
    from real where random() < p_decoy_rate
  ), numbered as (
    select (row_number() over (order by pos) - 1) as t, convert_to(left(w, 64), 'UTF8') as b, decoy from toks
  ), bytes as (
    select n.t, 0 as j,
           case when n.decoy then (floor(random() * 256)::int | 36) else (floor(random() * 256)::int & 251) end as v
    from numbered n
    union all
    select n.t, 1, least(octet_length(n.b), 255) from numbered n
    union all
    select n.t, 1 + g, get_byte(n.b, g - 1)
    from numbered n, generate_series(1, least(octet_length(n.b), 255)) as g
  )
  select coalesce(replace(encode(decode(
           string_agg(lpad(to_hex(v # game.ww_mix(p_key, t, j)), 2, '0'), '' order by t, j),
         'hex'), 'base64'), E'\n', ''), '')
  from bytes
$$;

create or replace function game.view_wordwall(p_stage uuid, p_player uuid) returns jsonb
language plpgsql volatile as $$
declare
  s       game.stages;
  v_words text[];
  v_key   bigint := game.rand_seed();
  v_n     int;
  v_prompt text;
begin
  select * into s from game.stages where id = p_stage;
  v_words := game.wordwall_words(s.secret_config ->> 'text');
  v_n := coalesce((s.secret_config ->> 'target')::int, 1);
  v_prompt := coalesce(nullif(s.public_config ->> 'prompt', ''), 'What is word #{n}?');
  v_prompt := replace(game.render_tokens(v_prompt, p_player, p_stage), '{n}', to_char(v_n, 'FM999,999,999'));
  return jsonb_build_object(
    'body', game.render_tokens(coalesce(s.public_config ->> 'body', ''), p_player, s.id),
    'prompt', v_prompt,
    'k', v_key,
    'd', case when coalesce(array_length(v_words, 1), 0) = 0 then '' else game.wordwall_encode(v_words, v_key) end);
end $$;

create or replace function game.act_wordwall(p_stage uuid, p_player uuid, p_action text, p_payload jsonb) returns jsonb
language plpgsql as $$
declare
  s       game.stages;
  v_words text[];
  v_n     int;
  v_input text := left(coalesce(p_payload ->> 'answer', ''), 200);
  v_spec  jsonb := '{"ignorePunctuation": true, "ignoreSpaces": true}'::jsonb;
  v_ok    boolean;
  v_wait  int;
begin
  if p_action <> 'submit' then return jsonb_build_object('ok', false, 'error', 'unsupported'); end if;
  if btrim(v_input) = '' then return jsonb_build_object('ok', false, 'error', 'empty'); end if;
  v_wait := game.attempt_wait(p_player, p_stage, game.attempt_limit(p_stage));
  if v_wait > 0 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'retryAfter', v_wait);
  end if;
  select * into s from game.stages where id = p_stage;
  v_words := game.wordwall_words(s.secret_config ->> 'text');
  v_n := coalesce((s.secret_config ->> 'target')::int, 1);
  v_ok := v_n between 1 and coalesce(array_length(v_words, 1), 0)
          and game.normalize_answer(v_words[v_n], v_spec) <> ''
          and game.normalize_answer(v_words[v_n], v_spec) = game.normalize_answer(v_input, v_spec);
  perform game.record_attempt(p_player, p_stage, v_input, v_ok);
  return jsonb_build_object('solved', v_ok, 'correct', v_ok);
end $$;

-- Control-panel facts (game.dispatch_meta): the editor never downloads the
-- secret text, but the stage list and checks want to know how long it is.
create or replace function game.meta_wordwall(s game.stages) returns jsonb
language sql stable as $$
  select jsonb_build_object('wordCount',
    case when btrim(coalesce(s.secret_config ->> 'text', '')) = '' then 0
         else coalesce(array_length(regexp_split_to_array(btrim(s.secret_config ->> 'text'), E'[ \t\r\n\f\v]+'), 1), 0) end)
$$;

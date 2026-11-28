import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkAnswer, normalizeAnswer, type AnswerSpec } from '../src/lib/answers';
import { checkSolution, type BoardSpec, type Move } from '../src/stages/chess/rules';
import { clickRect } from '../src/stages/clicker/layout';
import { decodeWords } from '../src/stages/wordwall/codec';
import { makeFixture, type Fixture } from './helpers/fixture';

let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

async function soloStage(type: string, pub: object, secret: object = {}) {
  // Each test gets a fresh player who sees only this stage.
  await f.db.sql('update game.stages set enabled = false');
  const s = await f.createStage(type, `${type} stage`, pub, secret);
  const username = `${type}${Math.floor(Math.random() * 1e6)}`;
  await f.createPlayer(username, 'KEY123');
  const token = await f.login(username, 'KEY123');
  const st = await f.state(token, s.id);
  expect(st.stage.id).toBe(s.id);
  const playerId = st.player.id as string;
  return { stage: s, token, view: st.stage.view, playerId };
}

describe('answer matching (browser copy == server)', () => {
  const cases: [Partial<AnswerSpec>, string, string][] = [
    [{}, 'REDFOX7', 'red fox 7'],
    [{ ignoreSpaces: false }, 'Star Wars', ' star   WARS '],
    [{}, "Ocean's Eleven", 'Ocean’s Eleven!'],
    [{ caseSensitive: true }, 'ABC', 'abc'],
    [{ ignorePunctuation: false }, '75192-1', '751921'],
    [{}, 'Amélie', 'AMÉLIE'],
    [{}, 'ﬁve', 'five'],
    [{}, 'a.b,c;d:e?f', 'abcdef'],
  ];
  it.each(cases)('normalises %j %s vs %s identically', async (spec, a, b) => {
    for (const v of [a, b]) {
      const [{ n }] = await f.db.sql<{ n: string }>('select game.normalize_answer($1, $2::jsonb) as n', [v, JSON.stringify(spec)]);
      expect(normalizeAnswer(v, spec)).toBe(n);
    }
  });

  const specs: [AnswerSpec, string[]][] = [
    [{ mode: 'number', accepted: [], number: { min: 5.1, max: 5.15 } }, ['5.12', '5.12 mi', '5,1', '5.2', 'abc', '-5.12']],
    [{ mode: 'number', accepted: [], number: { min: 75192, max: null } }, ['75192', '75,192', '#75192', '75193']],
    [{ mode: 'time', accepted: [], time: { min: 452, max: 455 } }, ['7:32', '7:35', '7:36', '452', '0:07:33', '7:3x', '7:32.5']],
    [{ mode: 'text', accepted: ['Alpha', 'Bravo'], ignoreSpaces: true }, ['alpha', 'B R A V O', 'charlie', '']],
  ];
  it.each(specs)('checkAnswer agrees with the server for %j', async (spec, inputs) => {
    for (const input of inputs) {
      const [{ ok }] = await f.db.sql<{ ok: boolean }>('select game.check_answer($1::jsonb, $2) as ok', [JSON.stringify(spec), input]);
      expect(checkAnswer(spec, input), input).toBe(ok);
    }
  });
});

describe('passcode', () => {
  it('fixed mode: code re-rolls on its interval and can be cracked', async () => {
    const { stage, token, view, playerId } = await soloStage(
      'passcode',
      { mode: 'fixed', digits: 3, intervalSeconds: 3600 },
      { attemptsPerMinute: 5 },
    );
    expect(view).toMatchObject({ mode: 'fixed', digits: 3, active: true });
    expect(JSON.stringify(view)).not.toMatch(/"code"/);
    const live = (await f.admin('admin_team', { p_id: (await f.admin('admin_player', { p_id: playerId })).teamId })).timeline.find((t: any) => t.stageId === stage.id).live;
    expect(live.code).toMatch(/^\d{3}$/);
    const wrong = live.code === '000' ? '001' : '000';
    expect(await f.act(token, stage.id, 'guess', { code: '12' })).toMatchObject({ ok: false, error: 'format' });
    expect(await f.act(token, stage.id, 'guess', { code: wrong })).toMatchObject({ ok: true, correct: false });

    // Jump past the interval: a new code appears.
    await f.db.sql(
      `update game.team_progress set state = jsonb_set(state, '{anchor}', to_jsonb(extract(epoch from now()) - 3700)) where stage_id = $1`,
      [stage.id],
    );
    const live2 = (await f.admin('admin_team', { p_id: (await f.admin('admin_player', { p_id: playerId })).teamId })).timeline.find((t: any) => t.stageId === stage.id).live;
    expect(live2.attempts).toBe(0);
    expect(live2.rounds).toBe(2);

    for (let i = 0; i < 4; i++) await f.act(token, stage.id, 'guess', { code: live2.code === '999' ? '998' : '999' });
    expect(await f.act(token, stage.id, 'guess', { code: live2.code })).toMatchObject({ ok: false, error: 'rate_limited' });
    await f.db.sql(`update game.team_progress set state = state || '{"rlStart": 0}'::jsonb where stage_id = $1`, [stage.id]);
    expect(await f.act(token, stage.id, 'guess', { code: live2.code })).toMatchObject({ solved: true });
  });

  it('choice mode: player picks a tier; rounds expire', async () => {
    const { stage, token, view, playerId } = await soloStage('passcode', {
      mode: 'choice',
      tiers: [
        { digits: 2, seconds: 30 },
        { digits: 4, seconds: 3600 },
      ],
    });
    expect(view).toMatchObject({ mode: 'choice', active: false, digits: null });
    expect(view.tiers).toEqual([
      { digits: 2, seconds: 30 },
      { digits: 4, seconds: 3600 },
    ]);
    expect(await f.act(token, stage.id, 'guess', { code: '12' })).toMatchObject({ ok: false, error: 'no_round' });
    const chosen = await f.act(token, stage.id, 'choose', { tier: 0 });
    expect(chosen.state).toMatchObject({ active: true, digits: 2, tier: 0 });
    await f.db.sql(`update game.team_progress set state = state || '{"expiresAt": 1}'::jsonb where stage_id = $1`, [stage.id]);
    expect(await f.act(token, stage.id, 'guess', { code: '12' })).toMatchObject({ ok: false, error: 'no_round' });
    await f.act(token, stage.id, 'choose', { tier: 1 });
    const live = (await f.admin('admin_team', { p_id: (await f.admin('admin_player', { p_id: playerId })).teamId })).timeline.find((t: any) => t.stageId === stage.id).live;
    expect(live.code).toMatch(/^\d{4}$/);
    expect(await f.act(token, stage.id, 'guess', { code: live.code })).toMatchObject({ solved: true });
  });
});

describe('coin flip', () => {
  it('flips server-side, enforces spacing, and solves on a streak', async () => {
    const { stage, token, playerId } = await soloStage('coinflip', { streak: 2 }, { minIntervalMs: 200 });
    let streak = 0;
    let solved = false;
    let flips = 0;
    let lastTooFast = false;
    while (!solved && flips < 400) {
      // Each player's streak (and flip spacing) lives under state.members[<player>].
      await f.db.sql(
        `update game.team_progress set state = jsonb_set(state, array['members', $2, 'lastFlipAt'], '0'::jsonb) where stage_id = $1 and state ? 'members'`,
        [stage.id, playerId],
      );
      const r = await f.act(token, stage.id, 'flip', { call: 'H' });
      expect(r.ok).toBe(true);
      expect(['H', 'T']).toContain(r.result);
      streak = r.correct ? streak + 1 : 0;
      expect(r.streak).toBe(streak);
      solved = r.solved;
      flips++;
      if (flips === 1) lastTooFast = (await f.act(token, stage.id, 'flip', { call: 'T' })).error === 'too_fast';
    }
    expect(lastTooFast).toBe(true);
    expect(solved).toBe(true);
  });
});

describe('clicker', () => {
  const size = { base: 60, vary: true, min: 20, max: 90 };

  it('accepts clicks that land on the server-predicted button', async () => {
    const { stage, token } = await soloStage('clicker', { target: 25, persist: true, size }, { maxClicksPerSecond: 20 });
    const start = await f.act(token, stage.id, 'start');
    const W = 390;
    const H = 700;
    const clicks = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => {
        const r = clickRect(start.seed, from + i, W, H, size);
        return [r.x + r.size / 2, r.y + r.size / 2, W, H];
      });

    expect(await f.act(token, stage.id, 'batch', { session: start.session, start: 0, clicks: clicks(0, 10) })).toMatchObject({
      count: 10,
      solved: false,
    });
    // Replayed batch is ignored, not double counted.
    expect(await f.act(token, stage.id, 'batch', { session: start.session, start: 0, clicks: clicks(0, 10) })).toMatchObject({
      count: 10,
      duplicate: true,
    });
    // A click in the wrong place is rejected.
    const bad = clicks(10, 3);
    bad[1] = [1, 1, W, H];
    expect(await f.act(token, stage.id, 'batch', { session: start.session, start: 10, clicks: bad })).toMatchObject({
      ok: false,
      error: 'miss',
    });
    // Too many clicks for the time elapsed.
    expect(await f.act(token, stage.id, 'batch', { session: start.session, start: 10, clicks: clicks(10, 60) })).toMatchObject({
      ok: false,
      error: 'too_fast',
    });
    // Another tab took over.
    const other = await f.act(token, stage.id, 'start');
    expect(await f.act(token, stage.id, 'batch', { session: start.session, start: 10, clicks: clicks(10, 1) })).toMatchObject({
      ok: false,
      error: 'session_moved',
    });
    expect(other.count).toBe(10);
    const finish = Array.from({ length: 15 }, (_, i) => {
      const r = clickRect(other.seed, 10 + i, W, H, size);
      return [r.x + 1, r.y + r.size - 1, W, H];
    });
    expect(await f.act(token, stage.id, 'batch', { session: other.session, start: 10, clicks: finish })).toMatchObject({
      solved: true,
      count: 25,
    });
  });

  it('non-persistent mode starts from zero each visit', async () => {
    const { stage, token } = await soloStage('clicker', { target: 100, persist: false, size: { base: 50 } });
    const s1 = await f.act(token, stage.id, 'start');
    const r = clickRect(s1.seed, 0, 300, 300, { base: 50 });
    await f.act(token, stage.id, 'batch', { session: s1.session, start: 0, clicks: [[r.x + 25, r.y + 25, 300, 300]] });
    const s2 = await f.act(token, stage.id, 'start');
    expect(s2.count).toBe(0);
  });

  it('button rect matches the server for every index and arena', async () => {
    const rows = await f.db.sql<{ k: number; w: number; h: number; x: number; y: number; size: number }>(
      `select k, w, h, (game.click_rect(424242, k, w, h, $1::jsonb)).* from generate_series(0, 199) k,
       (values (320, 568), (1280, 720), (90, 90)) as a(w, h)`,
      [JSON.stringify(size)],
    );
    for (const row of rows) {
      const r = clickRect(424242, row.k, row.w, row.h, size);
      expect(r.size).toBe(row.size);
      expect(r.x).toBeCloseTo(row.x, 9);
      expect(r.y).toBeCloseTo(row.y, 9);
    }
  });
});

describe('solitaire chess', () => {
  const board: BoardSpec = {
    rows: 4,
    cols: 4,
    pieces: [
      { t: 'Q', r: 3, c: 3 },
      { t: 'R', r: 3, c: 0 },
      { t: 'P', r: 0, c: 0 },
      { t: 'B', r: 1, c: 1 },
    ],
  };
  // An illegal attempt: the bishop can't reach the rook, and a piece can't capture itself.
  const solution: Move[] = [
    [1, 1, 3, 0],
    [0, 0, 0, 0],
  ];

  it('server accepts any rule-legal solution and rejects illegal ones', async () => {
    const { stage, token } = await soloStage('chess', { board });
    // Find a real solution with the browser rules, then have the server verify it.
    const { allCaptures, applyMove, toGrid, pieceCount } = await import('../src/stages/chess/rules');
    const solve = (grid: ReturnType<typeof toGrid>, path: Move[]): Move[] | null => {
      if (pieceCount(grid) === 1) return path;
      for (const m of allCaptures(grid)) {
        const r = solve(applyMove(grid, m), [...path, m]);
        if (r) return r;
      }
      return null;
    };
    const found = solve(toGrid(board), []);
    expect(found).not.toBeNull();
    expect(checkSolution(board, found!).ok).toBe(true);

    expect((await f.act(token, stage.id, 'submit', { moves: solution })).solved).toBe(false);
    const ok = await f.act(token, stage.id, 'submit', { moves: found });
    expect(ok.solved).toBe(true);
  });

  it('rules agree with the server on random positions', async () => {
    const { allCaptures, applyMove, toGrid } = await import('../src/stages/chess/rules');
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let trial = 0; trial < 60; trial++) {
      const rows = 3 + rnd(4);
      const cols = 3 + rnd(4);
      const pieces = Array.from({ length: 2 + rnd(6) }, () => ({
        t: (['K', 'Q', 'R', 'B', 'N', 'P'] as const)[rnd(6)],
        r: rnd(rows),
        c: rnd(cols),
      }));
      const spec = { rows, cols, pieces };
      // Mix legal and random (often illegal) moves.
      let grid = toGrid(spec);
      const moves: Move[] = [];
      for (let i = 0; i < 4; i++) {
        const legal = allCaptures(grid);
        const m: Move = legal.length && rnd(3) ? legal[rnd(legal.length)] : [rnd(rows), rnd(cols), rnd(rows), rnd(cols)];
        moves.push(m);
        grid = applyMove(grid, m);
      }
      const ts = checkSolution(spec, moves);
      const [{ r }] = await f.db.sql<{ r: any }>('select game.chess_check($1::jsonb, $2::jsonb) as r', [
        JSON.stringify(spec),
        JSON.stringify(moves),
      ]);
      expect(r.ok).toBe(ts.ok);
      if (ts.failedAt) expect(r.move).toBe(ts.failedAt);
      else expect(r.remaining).toBe(ts.remaining);
    }
  });
});

describe('word wall', () => {
  const text = Array.from({ length: 3000 }, (_, i) => ['lantern', 'quiet', 'Ember,', 'river.', 'café', 'oak'][i % 6] + (i % 97 === 0 ? 'x' : ''))
    .join(' ')
    .replace(/ /g, (m, i) => (i % 211 === 0 ? '\n' : m));

  it('ships an obfuscated stream that decodes to exactly the wall', async () => {
    const { view } = await soloStage('wordwall', { prompt: 'Word #{n}?' }, { text, target: 1234 });
    expect(view.prompt).toBe('Word #1,234?');
    expect(view.d).not.toContain('lantern');
    expect(JSON.stringify(view)).not.toContain('lantern');
    const words = decodeWords(view.k, view.d);
    expect(words).toEqual(text.trim().split(/[ \t\r\n\f\v]+/));
  });

  it('accepts the target word (punctuation/case-insensitive) and nothing else', async () => {
    const { stage, token } = await soloStage('wordwall', {}, { text, target: 3 });
    expect((await f.act(token, stage.id, 'submit', { answer: 'quiet' })).solved).toBe(false);
    expect((await f.act(token, stage.id, 'submit', { answer: 'EMBER' })).solved).toBe(true);
  });

  it('uses a different keystream every time', async () => {
    const { token, stage } = await soloStage('wordwall', {}, { text: 'one two three', target: 2 });
    const a = (await f.state(token, stage.id)).stage.view;
    const b = (await f.state(token, stage.id)).stage.view;
    expect(a.d).not.toBe(b.d);
    expect(decodeWords(a.k, a.d)).toEqual(['one', 'two', 'three']);
    expect(decodeWords(b.k, b.d)).toEqual(['one', 'two', 'three']);
  });
});

describe('position hash', () => {
  it('is not linear: consecutive buttons do not march across the screen', async () => {
    const { hashRand, hash31 } = await import('../src/lib/prng');
    const xs = Array.from({ length: 200 }, (_, k) => hashRand(123456, k, 0));
    const steps = xs.slice(1).map((x, i) => ((x - xs[i]) % 1 + 1) % 1);
    const distinct = new Set(steps.map((d) => d.toFixed(3)));
    expect(distinct.size).toBeGreaterThan(150);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.4);
    expect(mean).toBeLessThan(0.6);
    const rows = await f.db.sql<{ h: string }>('select game.hash31(x)::text as h from unnest($1::bigint[]) x', [
      [0, 1, 2, 7919, 2147483645, 2147483646, 9_000_000_000],
    ]);
    expect(rows.map((r) => Number(r.h))).toEqual([0, 1, 2, 7919, 2147483645, 2147483646, 9_000_000_000].map(hash31));
  });
});

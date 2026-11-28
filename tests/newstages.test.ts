import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { circleScore } from '../src/stages/circle/score';
import { clickRect } from '../src/stages/clicker/layout';
import { makeFixture, type Fixture } from './helpers/fixture';

let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

let n = 0;
/** A team of `size` with only this stage live; returns everyone's tokens. */
async function teamStage(type: string, pub: object, secret: object = {}, size = 2) {
  await f.db.sql('update game.stages set enabled = false');
  const s = await f.createStage(type, `${type} stage`, pub, secret);
  const team = await f.createTeam(`T${++n}`);
  const tokens: string[] = [];
  const players: string[] = [];
  for (let i = 0; i < size; i++) {
    const p = await f.createPlayer(`${type}${n}p${i}`, 'KEY123', team.id);
    players.push(p.id);
  }
  for (let i = 0; i < size; i++) tokens.push(await f.login(`${type}${n}p${i}`, 'KEY123'));
  for (const t of tokens) expect((await f.state(t, s.id)).stage.id).toBe(s.id);
  return { stage: s, tokens, players, team };
}

const serverNow = async () => Number(await f.anon('player_clock'));

describe('page', () => {
  it('is plain content with a button', async () => {
    const { stage, tokens } = await teamStage('page', { body: 'Hi {player}', buttonLabel: 'Onward', images: [] }, {}, 1);
    const st = await f.state(tokens[0], stage.id);
    expect(st.stage.view).toMatchObject({ body: `Hi page${n}p0`, buttonLabel: 'Onward' });
    expect((await f.act(tokens[0], stage.id, 'continue')).solved).toBe(true);
  });
});

describe('in sync', () => {
  it('needs everyone to press, within the tolerance', async () => {
    const { stage, tokens } = await teamStage('sync', { toleranceMs: 100, rounds: 2 });
    const [sam, jess] = tokens;
    let now = await serverNow();
    // Sam presses; Jess hasn't yet.
    const first = await f.act(sam, stage.id, 'press', { t: now });
    expect(first).toMatchObject({ solved: false, waiting: true });
    expect(first.state.members.find((m: any) => m.me).pressed).toBe(true);
    // Jess presses 300 ms "later": a miss, and both can see by how much.
    const miss = await f.act(jess, stage.id, 'press', { t: now + 300 });
    expect(miss).toMatchObject({ round: true, ok: false, spread: 300, solved: false });
    const seen = await f.act(sam, stage.id, 'status');
    expect(seen.state.last).toMatchObject({ spread: 300, ok: false });
    expect(seen.state.last.order.map((o: any) => o.offset)).toEqual([0, 300]);

    // Two good rounds in a row solve it.
    now = await serverNow();
    await f.act(sam, stage.id, 'press', { t: now - 40 });
    expect(await f.act(jess, stage.id, 'press', { t: now })).toMatchObject({ ok: true, spread: 40, solved: false });
    await f.db.sql(`update game.team_progress set state = state || '{"presses": {}}'::jsonb where stage_id = $1`, [stage.id]);
    now = await serverNow();
    await f.act(jess, stage.id, 'press', { t: now });
    expect(await f.act(sam, stage.id, 'press', { t: now - 3 })).toMatchObject({ ok: true, solved: true });
  });

  it('rejects press times from the future or the distant past, and double taps', async () => {
    const { stage, tokens } = await teamStage('sync', { toleranceMs: 100, rounds: 1 });
    const now = await serverNow();
    expect(await f.act(tokens[0], stage.id, 'press', { t: now + 60_000 })).toMatchObject({ ok: false, error: 'bad_time' });
    expect(await f.act(tokens[0], stage.id, 'press', { t: now - 60_000 })).toMatchObject({ ok: false, error: 'bad_time' });
    expect((await f.act(tokens[0], stage.id, 'press', { t: now })).waiting).toBe(true);
    expect(await f.act(tokens[0], stage.id, 'press', { t: now + 5 })).toMatchObject({ ok: false, error: 'too_fast' });
  });

  it('a lonely press expires after the window', async () => {
    const { stage, tokens } = await teamStage('sync', { toleranceMs: 100, rounds: 1 }, { windowMs: 1000 });
    const now = await serverNow();
    await f.act(tokens[0], stage.id, 'press', { t: now });
    await f.db.sql(
      `update game.team_progress set state = jsonb_set(state, '{presses}', (select jsonb_object_agg(k, v || jsonb_build_object('at', (v->>'at')::float8 - 5000)) from jsonb_each(state->'presses') x(k, v))) where stage_id = $1`,
      [stage.id],
    );
    const r = await f.act(tokens[1], stage.id, 'press', { t: await serverNow() });
    expect(r).toMatchObject({ waiting: true });
  });

  it('a team of one solves it with a single press', async () => {
    const { stage, tokens } = await teamStage('sync', { toleranceMs: 50, rounds: 1 }, {}, 1);
    expect(await f.act(tokens[0], stage.id, 'press', { t: await serverNow() })).toMatchObject({ solved: true, spread: 0 });
  });
});

describe('not a robot', () => {
  const pub = {
    body: '',
    rounds: [
      { prompt: 'Select all ducks', mode: 'photos', images: [1, 2, 3, 4].map((i) => ({ path: `media/${i}.jpg` })) },
      { prompt: 'Select every square with a duck', mode: 'tiles', image: { path: 'media/big.jpg' }, rows: 3, cols: 3 },
    ],
  };
  const secret = { answers: [[0, 2], [4, 5, 7]], attemptsPerMinute: 0 };

  it('walks through every round; only the current round reaches the browser', async () => {
    const { stage, tokens } = await teamStage('captcha', pub, secret);
    const st = await f.state(tokens[0], stage.id);
    expect(st.stage.view).toMatchObject({ round: 0, rounds: 2, current: { prompt: 'Select all ducks', tiles: 4 } });
    expect(JSON.stringify(st)).not.toContain('big.jpg');
    expect(JSON.stringify(st)).not.toContain('answers');
    expect(await f.act(tokens[0], stage.id, 'verify', { round: 0, picks: [0] })).toMatchObject({ correct: false, solved: false });
    const r1 = await f.act(tokens[0], stage.id, 'verify', { round: 0, picks: [2, 0, 2] });
    expect(r1).toMatchObject({ correct: true, solved: false, state: { round: 1, current: { mode: 'tiles', tiles: 9 } } });
    // The teammate's screen is a round behind: told to catch up, not marked wrong.
    expect(await f.act(tokens[1], stage.id, 'verify', { round: 0, picks: [0, 2] })).toMatchObject({ ok: false, error: 'stale_round' });
    expect(await f.act(tokens[1], stage.id, 'verify', { round: 1, picks: [7, 5, 4] })).toMatchObject({ correct: true, solved: true });
  });

  it('optionally sends them back to the start on a miss', async () => {
    const { stage, tokens } = await teamStage('captcha', { ...pub, resetOnMiss: true }, secret, 1);
    await f.act(tokens[0], stage.id, 'verify', { round: 0, picks: [0, 2] });
    const miss = await f.act(tokens[0], stage.id, 'verify', { round: 1, picks: [1] });
    expect(miss.state.round).toBe(0);
  });
});

describe('perfect circle', () => {
  const ring = (k: number, r = 120, wob = 0, turns = 1, cx = 200, cy = 200) =>
    Array.from({ length: k }, (_, i) => {
      const a = (i / (k - 1)) * Math.PI * 2 * turns;
      const rr = r * (1 + wob * Math.sin(a * 5));
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as [number, number];
    });

  it('the browser copy agrees with the server on random strokes', async () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const strokes = [ring(80), ring(120, 90, 0.04), ring(60, 200, 0.12), ring(200, 140, 0.02, 1.15), ring(40, 20), ring(100, 100, 0, 0.6), ring(100, 100, 0, 1.6)];
    for (let k = 0; k < 25; k++) strokes.push(ring(30 + Math.floor(rand() * 300), 40 + rand() * 200, rand() * 0.2, 0.85 + rand() * 0.5).map(([x, y]) => [x + (rand() - 0.5) * 6, y + (rand() - 0.5) * 6] as [number, number]));
    for (const pts of strokes) {
      const [{ r }] = await f.db.sql<{ r: any }>('select game.circle_score($1::jsonb) as r', [JSON.stringify(pts)]);
      const mine = circleScore(pts);
      expect(mine.reason).toBe(r.reason);
      expect(Math.abs(mine.score - Number(r.score))).toBeLessThanOrEqual(0.11);
    }
  });

  it('scores real circles high, eggs lower, and refuses lines and spirals', () => {
    expect(circleScore(ring(200)).score).toBeGreaterThan(99);
    const egg = circleScore(ring(200, 120, 0.06)).score;
    expect(egg).toBeLessThan(92);
    expect(egg).toBeGreaterThan(70);
    expect(circleScore(ring(100, 100, 0, 0.5)).reason).toBe('not_closed');
    expect(circleScore(ring(100, 100, 0, 2)).reason).toBe('too_many_loops');
    expect(circleScore(ring(100, 10)).reason).toBe('too_small');
    expect(circleScore(Array.from({ length: 50 }, (_, i) => [i * 5, 0] as [number, number])).reason).toBe('not_closed');
  });

  it('solves when the server-computed score reaches the target', async () => {
    const { stage, tokens } = await teamStage('circle', { targetScore: 95 }, { attemptsPerMinute: 0 }, 1);
    expect(await f.act(tokens[0], stage.id, 'submit', { points: ring(200, 120, 0.05) })).toMatchObject({ solved: false });
    const r = await f.act(tokens[0], stage.id, 'submit', { points: ring(200, 120, 0.004) });
    expect(r.solved).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(95);
  });
});

describe('pin the spot', () => {
  const target = { lat: 38.2668, lng: -77.183 };
  it('solves within the radius and reports distance otherwise', async () => {
    const { stage, tokens } = await teamStage(
      'geo',
      { center: target, zoom: 13, showDistance: true, showRadius: true },
      { target, radiusMeters: 402, attemptsPerMinute: 0 },
    );
    const st = await f.state(tokens[0], stage.id);
    expect(st.stage.view.radiusMeters).toBe(402);
    expect(JSON.stringify(st)).not.toContain('-77.183,');
    // ~1.1 km north: a miss, with the distance.
    const miss = await f.act(tokens[0], stage.id, 'guess', { lat: 38.2768, lng: -77.183 });
    expect(miss.correct).toBe(false);
    expect(miss.distance).toBeGreaterThan(1050);
    expect(miss.distance).toBeLessThan(1170);
    // The teammate sees the pin, with who dropped it.
    const seen = (await f.state(tokens[1], stage.id)).stage.view;
    expect(seen.guesses).toHaveLength(1);
    expect(seen.guesses[0].by).toMatch(/^geo/);
    // ~300 m away: inside a quarter mile.
    expect((await f.act(tokens[1], stage.id, 'guess', { lat: 38.2695, lng: -77.183 })).solved).toBe(true);
  });

  it('can keep the distance (and radius) secret', async () => {
    const { stage, tokens } = await teamStage('geo', { center: target, showDistance: false, showRadius: false }, { target, radiusMeters: 100, attemptsPerMinute: 0 }, 1);
    const r = await f.act(tokens[0], stage.id, 'guess', { lat: 38.3, lng: -77.2 });
    expect(r.distance).toBeNull();
    expect(r.state.radiusMeters).toBeNull();
    expect(r.state.guesses[0].d).toBeNull();
  });
});

describe('trivia quiz', () => {
  const pub = (feedback: string, passMark: number | null = null) => ({
    body: '',
    feedback,
    passMark,
    questions: [
      { id: 'q1', prompt: 'Thor’s hammer?', kind: 'text', options: [] },
      { id: 'q2', prompt: 'How many Infinity Stones?', kind: 'choice', options: ['4', '5', '6', '7'] },
      { id: 'q3', prompt: 'Wakanda’s metal?', kind: 'choice', options: ['Adamantium', 'Vibranium', 'Uru'] },
    ],
  });
  const secret = {
    attemptsPerMinute: 0,
    answers: {
      q1: { text: { mode: 'text', accepted: ['Mjolnir', 'Mjölnir'] } },
      q2: { choice: 2 },
      q3: { choice: 1 },
    },
  };

  it('scores the whole quiz and only says how many were right', async () => {
    const { stage, tokens } = await teamStage('quiz', pub('score'), secret, 1);
    const st = await f.state(tokens[0], stage.id);
    expect(JSON.stringify(st)).not.toContain('Mjolnir');
    expect(st.stage.view.passMark).toBe(3);
    const r = await f.act(tokens[0], stage.id, 'submit', { answers: { q1: 'mjolnir', q2: 1, q3: 1 } });
    expect(r).toMatchObject({ solved: false, score: 2, total: 3, results: null });
    expect((await f.act(tokens[0], stage.id, 'submit', { answers: { q1: 'MJÖLNIR!', q2: 2, q3: 1 } })).solved).toBe(true);
  });

  it('can mark each question and accept a lower pass mark', async () => {
    const { stage, tokens } = await teamStage('quiz', pub('questions', 2), secret, 1);
    const r = await f.act(tokens[0], stage.id, 'submit', { answers: { q1: 'hammer', q2: 2, q3: 1 } });
    expect(r).toMatchObject({ solved: true, score: 2, results: { q1: false, q2: true, q3: true } });
  });
});

describe('co-op button marathon and coin flips', () => {
  it('both players click at once; the clicks add up', async () => {
    const size = { base: 60 };
    const { stage, tokens } = await teamStage('clicker', { target: 20, persist: true, size }, { maxClicksPerSecond: 20 });
    const W = 400;
    const H = 600;
    const starts = [];
    for (const t of tokens) starts.push(await f.act(t, stage.id, 'start'));
    expect(starts[0].seed).not.toBe(starts[1].seed);
    const click = (seed: number, from: number, k: number) =>
      Array.from({ length: k }, (_, i) => {
        const r = clickRect(seed, from + i, W, H, size);
        return [r.x + r.size / 2, r.y + r.size / 2, W, H];
      });
    const a = await f.act(tokens[0], stage.id, 'batch', { session: starts[0].session, start: 0, clicks: click(starts[0].seed, 0, 12) });
    expect(a).toMatchObject({ count: 12, mine: 12, solved: false });
    const b = await f.act(tokens[1], stage.id, 'batch', { session: starts[1].session, start: 0, clicks: click(starts[1].seed, 0, 8) });
    expect(b).toMatchObject({ count: 20, mine: 8, solved: true });
  });

  it('each player has their own streak', async () => {
    const { stage, tokens, players } = await teamStage('coinflip', { streak: 50 }, { minIntervalMs: 200 });
    await f.act(tokens[0], stage.id, 'flip', { call: 'H' });
    await f.act(tokens[1], stage.id, 'flip', { call: 'H' }); // not "too fast": spacing is per person
    const st = await f.db.sql<{ state: any }>('select state from game.team_progress where stage_id = $1', [stage.id]);
    expect(Object.keys(st[0].state.members).sort()).toEqual([...players].sort());
  });
});

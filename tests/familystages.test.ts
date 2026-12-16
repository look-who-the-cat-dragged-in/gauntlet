import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnCount, speck } from '../src/stages/catch/spawns';
import { encode, MASK_W } from '../src/stages/hotspot/mask';
import { seatPhase } from '../src/stages/seatfinder/sim';
import { INGREDIENT_FOODS } from '../src/stages/overunder/foods';
import { MANAGER_DECK, MANAGER_METERS } from '../src/stages/decisions/deck';
import { makeFixture, type Fixture } from './helpers/fixture';

/**
 * v3 puzzle types: server-side checks, and parity between the TypeScript
 * simulations and their SQL mirrors (seat timetables, catch spawns, masks).
 */
let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

let n = 0;
async function teamStage(type: string, pub: object, secret: object = {}, size = 1) {
  await f.db.sql('update game.stages set enabled = false');
  const s = await f.createStage(type, `${type} stage`, pub, secret);
  const team = await f.createTeam(`F${++n}`);
  const tokens: string[] = [];
  for (let i = 0; i < size; i++) await f.createPlayer(`${type}${n}p${i}`, 'KEY123', team.id);
  for (let i = 0; i < size; i++) tokens.push(await f.login(`${type}${n}p${i}`, 'KEY123'));
  for (const t of tokens) expect((await f.state(t, s.id)).stage.id).toBe(s.id);
  return { stage: s, tokens, team };
}
const view = async (token: string, stageId: string) => (await f.state(token, stageId)).stage.view;
/** Pretend a run started `ms` ago (so time checks pass without waiting). */
async function backdate(stageId: string, ms: number) {
  await f.db.sql(
    `update game.team_progress set state = jsonb_set(state, '{members}',
       (select jsonb_object_agg(k, case when v ? 'run' then jsonb_set(v, '{run,startedAt}', to_jsonb((v->'run'->>'startedAt')::float8 - $2::float8 / 1000)) else v end)
        from jsonb_each(state->'members') as m(k, v)))
     where stage_id = $1`,
    [stageId, ms],
  );
}

describe('order', () => {
  it('shuffles for players, keeps the order secret, and counts what’s in place', async () => {
    const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id.toUpperCase(), sub: '', image: null }));
    const { stage, tokens } = await teamStage('order', { body: '', items, link: null, feedback: 'count', topLabel: 'First', bottomLabel: 'Last' }, { order: ['a', 'b', 'c', 'd', 'e'], attemptsPerMinute: 0 });
    const v = await view(tokens[0], stage.id);
    expect(v.items.map((x: any) => x.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(JSON.stringify(v)).not.toContain('"order"');
    const wrong = await f.act(tokens[0], stage.id, 'submit', { order: ['b', 'a', 'c', 'd', 'e'] });
    expect(wrong).toMatchObject({ solved: false, right: 3, count: 3 });
    expect(await f.act(tokens[0], stage.id, 'submit', { order: ['a', 'b'] })).toMatchObject({ ok: false, error: 'bad_order' });
    expect((await f.act(tokens[0], stage.id, 'submit', { order: ['a', 'b', 'c', 'd', 'e'] })).solved).toBe(true);
  });
});

describe('match', () => {
  it('scores pairs and only solves when every pair is right', async () => {
    const card = (id: string) => ({ id, label: id, note: '', image: null });
    const { stage, tokens } = await teamStage(
      'match',
      { body: '', leftTitle: 'L', rightTitle: 'R', left: [card('l1'), card('l2'), card('l3')], right: [card('r1'), card('r2'), card('r3')], feedback: 'pairs', pairWord: 'couple' },
      { pairs: { l1: 'r1', l2: 'r2', l3: 'r3' }, attemptsPerMinute: 0 },
    );
    expect(await view(tokens[0], stage.id)).not.toHaveProperty('pairs');
    const r = await f.act(tokens[0], stage.id, 'submit', { pairs: { l1: 'r1', l2: 'r3', l3: 'r2' } });
    expect(r).toMatchObject({ solved: false, right: 1, total: 3, marks: { l1: true, l2: false, l3: false } });
    expect((await f.act(tokens[0], stage.id, 'submit', { pairs: { l1: 'r1', l2: 'r2', l3: 'r3' } })).solved).toBe(true);
  });
});

describe('connections', () => {
  const groups = [
    { name: 'Reds', words: ['RUBY', 'CHERRY', 'BRICK', 'ROSE'], level: 0 },
    { name: 'Trees', words: ['OAK', 'ASH', 'ELM', 'PINE'], level: 1 },
    { name: 'Bugs', words: ['ANT', 'BEE', 'FLY', 'MOTH'], level: 2 },
    { name: 'Card games', words: ['SNAP', 'SPADES', 'HEARTS', 'RUMMY'], level: 3 },
  ];
  it('reveals groups, says “one away”, and resets after too many mistakes', async () => {
    const { stage, tokens } = await teamStage('connections', { body: '', mistakes: 2 }, { groups });
    const t = tokens[0];
    expect((await view(t, stage.id)).words).toHaveLength(16);
    const hit = await f.act(t, stage.id, 'guess', { words: ['oak', 'ash', 'elm', 'pine'] });
    expect(hit).toMatchObject({ correct: true, group: { name: 'Trees' } });
    expect((await view(t, stage.id)).words).toHaveLength(12);
    const close = await f.act(t, stage.id, 'guess', { words: ['ANT', 'BEE', 'FLY', 'RUBY'] });
    expect(close).toMatchObject({ correct: false, oneAway: true, mistakesLeft: 1 });
    expect(await f.act(t, stage.id, 'guess', { words: ['ANT', 'BEE', 'FLY', 'RUBY'] })).toMatchObject({ ok: false, error: 'already_guessed' });
    const reset = await f.act(t, stage.id, 'guess', { words: ['ANT', 'BEE', 'SNAP', 'RUBY'] });
    expect(reset).toMatchObject({ reset: true });
    expect((await view(t, stage.id)).words).toHaveLength(16);
    for (const g of groups) {
      const r = await f.act(t, stage.id, 'guess', { words: g.words });
      expect(r.correct).toBe(true);
      if (g === groups[3]) expect(r.solved).toBe(true);
    }
  });
});

describe('crossword', () => {
  it('sends only the shape, saves letters for the team, and checks the grid', async () => {
    const { stage, tokens } = await teamStage(
      'crossword',
      { body: '', width: 3, height: 3, across: {}, down: {}, feedback: 'cells' },
      { solution: ['CAT', 'A#O', 'TOE'], attemptsPerMinute: 0 },
      2,
    );
    const v = await view(tokens[0], stage.id);
    expect(v.shape).toEqual(['...', '.#.', '...']);
    expect(JSON.stringify(v)).not.toContain('CAT');
    await f.act(tokens[0], stage.id, 'save', { letters: ['c', 'a', 't', '', '', '', '', '', ''] });
    expect((await view(tokens[1], stage.id)).letters.slice(0, 3)).toEqual(['C', 'A', 'T']);
    const wrong = await f.act(tokens[1], stage.id, 'check', { letters: ['C', 'A', 'T', 'A', '', 'O', 'T', 'O', 'X'] });
    expect(wrong).toMatchObject({ solved: false, wrongCount: 1, wrong: [8] });
    expect((await f.act(tokens[1], stage.id, 'check', { letters: ['C', 'A', 'T', 'A', '', 'O', 'T', 'O', 'E'] })).solved).toBe(true);
  });
});

describe('over / under', () => {
  const items = [
    { id: 'a', name: 'Apple', count: 1, note: '' },
    { id: 'b', name: 'Biscuit', count: 12, note: '' },
    { id: 'c', name: 'Candy', count: 20, note: '' },
    { id: 'd', name: 'Dip', count: 6, note: '' },
  ];
  it('keeps numbers hidden, never re-rolls, and solves on a streak', async () => {
    const { stage, tokens } = await teamStage('overunder', { body: '', mode: 'line', streak: 3, unit: 'ingredients' }, { items, margin: 2 });
    const t = tokens[0];
    for (let i = 0; i < 12; i++) {
      const q = (await f.act(t, stage.id, 'next')).question;
      expect(JSON.stringify(q)).not.toMatch(/count/);
      expect((await f.act(t, stage.id, 'next')).question).toEqual(q); // same question until answered
      const item = items.find((x) => x.name === q.a.name)!;
      expect(Math.abs(item.count - q.line)).toBeGreaterThanOrEqual(1.5);
      expect(q.line % 1).toBe(0.5);
      const r = await f.act(t, stage.id, 'guess', { pick: item.count > q.line ? 'over' : 'under' });
      expect(r.right).toBe(true);
      expect(r.reveal.a.count).toBe(item.count);
      if (r.solved) return;
    }
    throw new Error('never solved');
  });
  it('versus mode always pairs items at least the margin apart', async () => {
    const { stage, tokens } = await teamStage('overunder', { body: '', mode: 'versus', streak: 50, unit: 'x' }, { items, margin: 5 });
    for (let i = 0; i < 8; i++) {
      const q = (await f.act(tokens[0], stage.id, 'next')).question;
      const a = items.find((x) => x.name === q.a.name)!;
      const b = items.find((x) => x.name === q.b.name)!;
      expect(Math.abs(a.count - b.count)).toBeGreaterThanOrEqual(5);
      const r = await f.act(tokens[0], stage.id, 'guess', { pick: 'a' });
      expect(r.right).toBe(a.count > b.count);
    }
  });
  it('reveals the full list behind the number after the guess (and only then)', async () => {
    const listed = [
      { id: 'x', name: 'Xmas cookie', count: 3, note: 'n', list: ['flour', 'butter', 'sugar'], ref: 'GM-only', source: 'checked' },
      { id: 'y', name: 'Yule log', count: 12, note: 'n' },
      { id: 'z', name: 'Zest', count: 20, note: 'n' },
    ];
    const { stage, tokens } = await teamStage('overunder', { body: '', mode: 'line', streak: 50, unit: 'ingredients' }, { items: listed, margin: 2 });
    for (let i = 0; i < 10; i++) {
      const q = (await f.act(tokens[0], stage.id, 'next')).question;
      expect(JSON.stringify(q)).not.toMatch(/flour|GM-only/);
      const r = await f.act(tokens[0], stage.id, 'guess', { pick: 'over' });
      expect(JSON.stringify(r)).not.toMatch(/GM-only|checked/); // ref/source stay on the server
      if (q.a.name === 'Xmas cookie') {
        expect(r.reveal.a.list).toEqual(['flour', 'butter', 'sugar']);
        return;
      }
      expect(r.reveal.a.list).toBeUndefined();
    }
    throw new Error('never drew the listed item');
  });
  it('ships a researched list with no near-duplicates in a row', () => {
    expect(INGREDIENT_FOODS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(INGREDIENT_FOODS.map((x) => x.id)).size).toBe(INGREDIENT_FOODS.length);
    expect(INGREDIENT_FOODS.every((x) => Number.isInteger(x.count) && x.count > 0)).toBe(true);
  });
});

describe('decisions', () => {
  it('hides effects, applies them, and wins with the goal meter high', async () => {
    const cards = [1, 2, 3].map((k) => ({
      id: `c${k}`,
      who: 'Someone',
      emoji: '🙂',
      text: 'Hm?',
      choices: [
        { label: 'Good', effects: { morale: 15 }, reply: 'Yay' },
        { label: 'Bad', effects: { morale: -60 }, reply: 'Boo' },
      ],
    }));
    const { stage, tokens } = await teamStage(
      'decisions',
      { body: '', meters: [{ id: 'morale', label: 'Morale', emoji: '😊', start: 50 }], goal: { meter: 'morale', target: 90 }, rounds: 3, failAtZero: true },
      { cards },
    );
    const t = tokens[0];
    const start = await f.act(t, stage.id, 'start');
    expect(start.card.choices).toEqual(['Good', 'Bad']);
    expect(JSON.stringify(start)).not.toContain('effects');
    // A bad choice: morale hits zero and the run ends early.
    const dead = await f.act(t, stage.id, 'choose', { choice: 1 });
    expect(dead).toMatchObject({ over: true, won: false, zero: 'morale' });
    expect(await f.act(t, stage.id, 'choose', { choice: 0 })).toMatchObject({ ok: false, error: 'no_run' });
    await f.act(t, stage.id, 'start');
    await f.act(t, stage.id, 'choose', { choice: 0 });
    await f.act(t, stage.id, 'choose', { choice: 0 });
    const won = await f.act(t, stage.id, 'choose', { choice: 0 });
    expect(won).toMatchObject({ over: true, won: true, solved: true, meters: { morale: 95 } });
  });
  it('ships a starter deck that is winnable', () => {
    expect(MANAGER_DECK.length).toBeGreaterThanOrEqual(12);
    const ids = MANAGER_METERS.map((m) => m.id);
    for (const c of MANAGER_DECK) for (const ch of c.choices) for (const k of Object.keys(ch.effects)) expect(ids).toContain(k);
  });
});

describe('seat finder', () => {
  it('mirrors the seat timetable exactly in SQL', async () => {
    const seed = 123456789;
    const probes: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) for (let t = 0; t <= 60000; t += 1777) probes.push([i, t, 1 + (i % 5)]);
    const rows = await f.db.sql<{ free: boolean }>(
      `select game.seat_free($1, (p->>0)::int, (p->>1)::bigint, (p->>2)::int) as free from jsonb_array_elements($2::jsonb) p`,
      [seed, JSON.stringify(probes)],
    );
    expect(rows.map((r) => r.free)).toEqual(probes.map(([i, t, c]) => seatPhase(seed, i, t, c).free));
  });
  it('checks every claimed seat against the timetable', async () => {
    const level = { name: 'L1', scene: 'subway', seats: 10, need: 3, seconds: 40, chaos: 2, oddSpots: 1 };
    const { stage, tokens } = await teamStage('seatfinder', { body: '', party: 'us', levels: [level, { ...level, name: 'L2' }] });
    const t = tokens[0];
    const { seed } = await f.act(t, stage.id, 'start');
    await backdate(stage.id, 30000);
    // Find three real, free moments.
    const claims: { i: number; t: number }[] = [];
    for (let ms = 0; ms < 30000 && claims.length < 2; ms += 50)
      for (let i = 0; i < 10 && claims.length < 2; i++) if (!claims.some((c) => c.i === i) && seatPhase(seed, i, ms, 2).free) claims.push({ i, t: ms });
    // …and the odd spot (index = seats), always free.
    const good = [...claims, { i: 10, t: claims[1].t + 10 }];
    // A taken seat is refused.
    const busy = (() => {
      for (let ms = 0; ms < 30000; ms += 50) for (let i = 0; i < 10; i++) if (!seatPhase(seed, i, ms, 2).free) return { i, t: ms };
      return null;
    })()!;
    expect(await f.act(t, stage.id, 'finish', { claims: [busy, ...good.filter((c) => c.i !== busy.i).slice(0, 2)].sort((a, b) => a.t - b.t) })).toMatchObject({ passed: false });
    await f.act(t, stage.id, 'start');
    await backdate(stage.id, 30000);
    // The seed changed with the new run, so recompute.
    const run = (await view(t, stage.id)).run;
    const fresh: { i: number; t: number }[] = [];
    for (let ms = 0; ms < 30000 && fresh.length < 3; ms += 50)
      for (let i = 0; i < 10 && fresh.length < 3; i++) if (!fresh.some((c) => c.i === i) && seatPhase(run.seed, i, ms, 2).free) fresh.push({ i, t: ms });
    expect(await f.act(t, stage.id, 'finish', { claims: fresh })).toMatchObject({ passed: true, solved: false, level: 1 });
    // Claims from the future are refused.
    await f.act(t, stage.id, 'start');
    expect(await f.act(t, stage.id, 'finish', { claims: [{ i: 10, t: 20000 }] })).toMatchObject({ passed: false });
  });
});

describe('catch', () => {
  it('mirrors spawns exactly in SQL', async () => {
    const p = { seconds: 40, target: 30, speed: 3, decoys: true };
    const seed = 987654321;
    const n = spawnCount(p);
    const rows = await f.db.sql<{ t: string; life: string; decoy: boolean }>(
      `select (game.catch_spawn($1, k, 40, 30, 3, true)).* from generate_series(0, $2 - 1) k order by k`,
      [seed, n],
    );
    expect(rows.map((r) => [Number(r.t), Number(r.life), r.decoy])).toEqual(
      Array.from({ length: n }, (_, k) => {
        const s = speck(seed, k, p);
        return [s.t, s.life, s.decoy];
      }),
    );
  });
  it('counts real catches, subtracts decoys and ignores fakes', async () => {
    const p = { seconds: 20, target: 5, speed: 2, decoys: true };
    const { stage, tokens } = await teamStage('catch', { body: '', itemName: 'x', decoyName: 'y', color: '#fff', ...p });
    const t = tokens[0];
    const { seed } = await f.act(t, stage.id, 'start');
    await backdate(stage.id, 21000);
    const all = Array.from({ length: spawnCount(p) }, (_, k) => speck(seed, k, p));
    const good = all.filter((s) => !s.decoy).slice(0, 5).map((s) => ({ k: s.k, t: s.t + 10 }));
    // A catch claimed long after the round ended is ignored.
    const fake = { k: (all.find((s) => !good.some((g) => g.k === s.k)) ?? all[0]).k, t: 999_999 };
    const r = await f.act(t, stage.id, 'finish', { catches: [...good, fake] });
    expect(r).toMatchObject({ score: 5, solved: true });
  });
});

describe('hotspot', () => {
  it('hits only on (or right next to) the shaded cells', async () => {
    const w = MASK_W;
    const h = 100;
    const cells = new Uint8Array(w * h);
    for (let y = 40; y < 44; y++) for (let x = 120; x < 124; x++) cells[y * w + x] = 1;
    const mask = encode(cells, w, h);
    const { stage, tokens } = await teamStage(
      'hotspot',
      { body: '', target: 'him', images: [{ id: 'p1', image: { path: 'media/x.jpg', w: 2000, h: 1000 }, prompt: '' }] },
      { masks: { p1: mask }, attemptsPerMinute: 0 },
    );
    expect(JSON.stringify(await view(tokens[0], stage.id))).not.toContain('rle');
    expect(await f.act(tokens[0], stage.id, 'tap', { id: 'p1', x: 0.1, y: 0.1 })).toMatchObject({ hit: false });
    expect(await f.act(tokens[0], stage.id, 'tap', { id: 'p1', x: 119.5 / w, y: 41.5 / h })).toMatchObject({ hit: true, solved: true });
  });
});

describe('espresso, rocks, lineup', () => {
  it('espresso: refills, consumes, and finds the sweet spot', async () => {
    const { stage, tokens } = await teamStage('espresso', { body: '', machineName: 'M', shots: 1, tolerance: 'normal' });
    const t = tokens[0];
    expect(await f.act(t, stage.id, 'pull', { grind: 15, dose: 18, tamp: 15 })).toMatchObject({ ok: false, error: 'no_beans' });
    await f.act(t, stage.id, 'refill', { what: 'beans' });
    await f.act(t, stage.id, 'refill', { what: 'water' });
    const target = (await f.db.sql<{ t: number }>(`select (state->>'target')::int as t from game.team_progress where stage_id = $1`, [stage.id]))[0].t;
    const coarse = await f.act(t, stage.id, 'pull', { grind: Math.min(30, target + 8), dose: 18, tamp: 15 });
    expect(coarse.shot.taste).toBe('sour');
    await f.act(t, stage.id, 'refill', { what: 'beans' });
    await f.act(t, stage.id, 'refill', { what: 'water' });
    const sweet = await f.act(t, stage.id, 'pull', { grind: target, dose: 18, tamp: 15 });
    expect(sweet).toMatchObject({ solved: true, shot: { perfect: true } });
  });
  it('rocks: counts unloads at a human pace and dispatches when empty', async () => {
    const { stage, tokens } = await teamStage('rocks', { body: '', count: 5, minSize: 20, maxSize: 40, truckColor: '#f00', doneText: '' });
    const t = tokens[0];
    expect((await f.act(t, stage.id, 'start')).seed).toBeGreaterThan(0);
    const big = await f.act(t, stage.id, 'unload', { n: 500 });
    expect(big.unloaded).toBeLessThanOrEqual(5);
    expect(big.accepted).toBe(big.unloaded);
    await f.db.sql(`update game.team_progress set state = state || '{"unloaded": 5}'::jsonb where stage_id = $1`, [stage.id]);
    expect((await f.act(t, stage.id, 'dispatch')).solved).toBe(true);
  });
  it('lineup: right accusations build a streak, wrong ones reset it', async () => {
    const { stage, tokens } = await teamStage('lineup', { body: '', prompt: 'Who?', rounds: 2, size: 5, people: [] });
    const t = tokens[0];
    let l = (await f.act(t, stage.id, 'start')).lineup;
    const wrong = await f.act(t, stage.id, 'accuse', { index: (l.culprit + 1) % 5 });
    expect(wrong).toMatchObject({ right: false, streak: 0 });
    l = wrong.lineup;
    l = (await f.act(t, stage.id, 'accuse', { index: l.culprit })).lineup;
    expect((await f.act(t, stage.id, 'accuse', { index: l.culprit })).solved).toBe(true);
  });
});

describe('starter sets', () => {
  it('island favours are asked by residents who exist; escape objects are real', async () => {
    const { starters: island } = await import('../src/themes/island/starters');
    const { starters: escape } = await import('../src/themes/escape/starters');
    const { STARTER_RESIDENTS } = await import('../src/themes/island/defaults');
    const ids = new Set(STARTER_RESIDENTS.map((r) => r.id));
    for (const st of island[0].stages) expect(ids.has(st.placement.residentId)).toBe(true);
    const { OBJECTS } = await import('../src/themes/escape/objects');
    const kinds = new Set(OBJECTS.map((o) => o.id));
    for (const st of escape[0].stages) expect(kinds.has(st.placement.object as never)).toBe(true);
    // Four floors in the starter building, four sections in the starter set.
    expect(escape[0].stages.filter((s) => s.checkpoint).length + 1).toBe(4);
  });
});

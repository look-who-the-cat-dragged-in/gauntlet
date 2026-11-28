import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_PHYSICS, DIFFICULTY_PRESETS, normalizePhysics, PHYSICS_SPEC } from '../src/stages/runner/engine/physics';
import { INPUT_JUMP, replay } from '../src/stages/runner/engine/sim';
import { makeFixture, type Fixture } from './helpers/fixture';
import { playRunner } from './helpers/runnerBot';

let f: Fixture;
beforeAll(async () => {
  f = await makeFixture();
});
afterAll(() => f.db.close());

async function sqlReplay(seed: number, physics: object, inputs: [number, number][], maxTicks: number, target: number) {
  const [{ r }] = await f.db.sql<{ r: any }>('select game.runner_replay($1, $2::jsonb, $3::jsonb, $4, $5) as r', [
    seed,
    JSON.stringify(physics),
    JSON.stringify(inputs),
    maxTicks,
    target,
  ]);
  return r;
}

describe('physics spec', () => {
  it('server defaults and clamps match the browser', async () => {
    const [{ p }] = await f.db.sql<{ p: any }>(`select game.runner_physics('{}'::jsonb) as p`);
    expect(p).toEqual(DEFAULT_PHYSICS);
    const wild = Object.fromEntries(Object.keys(PHYSICS_SPEC).map((k, i) => [k, i % 2 ? -99999999 : 99999999.7]));
    const [{ q }] = await f.db.sql<{ q: any }>(`select game.runner_physics($1::jsonb) as q`, [JSON.stringify(wild)]);
    expect(q).toEqual(normalizePhysics(wild));
  });
});

describe('deterministic replay', () => {
  const seeds = [1, 42, 99991, 123456789, 2147483646];

  it.each(seeds)('browser and server agree on a long bot run (seed %i)', async (seed) => {
    const run = playRunner(seed, DEFAULT_PHYSICS, 3000, 60 * 60 * 4, 0.02);
    expect(run.inputs.length).toBeGreaterThan(5);
    const js = replay(seed, DEFAULT_PHYSICS, run.inputs, run.ticks + 2, 3000);
    const sql = await sqlReplay(seed, {}, run.inputs, run.ticks + 2, 3000);
    expect(js).toEqual({ outcome: run.outcome, ticks: run.ticks, score: run.score });
    expect(sql).toEqual(js);
  });

  it.each(DIFFICULTY_PRESETS.map((p) => [p.id, p.physics] as const))('agrees under the %s preset', async (_id, preset) => {
    const physics = normalizePhysics(preset);
    const run = playRunner(777, physics, 1500, 60 * 60 * 3, 0.05);
    const sql = await sqlReplay(777, physics, run.inputs, run.ticks + 2, 1500);
    expect(sql).toEqual({ outcome: run.outcome, ticks: run.ticks, score: run.score });
  });

  it('a good player can actually reach 10,000', () => {
    const run = playRunner(31337, DEFAULT_PHYSICS, 10000, 60 * 60 * 20);
    expect(run.outcome).toBe('won');
    expect(run.score).toBe(10000);
    expect(run.ticks / 60 / 60).toBeLessThan(12); // minutes
  });

  it('holding jump forever does not work', () => {
    const spam: [number, number][] = Array.from({ length: 4000 }, (_, i) => [i, INPUT_JUMP]);
    const r = replay(5, DEFAULT_PHYSICS, spam, 60 * 60 * 10, 10000);
    expect(r.outcome).toBe('dead');
    expect(r.score).toBeLessThan(2000);
  });

  it('rejects unsorted or garbage inputs', async () => {
    expect((await sqlReplay(5, {}, [[10, 1], [3, 1]], 100, 100)).outcome).toBe('invalid');
    expect((await sqlReplay(5, {}, [[1, 9]], 100, 100)).outcome).toBe('invalid');
  });

  it('a 10,000-point replay fits comfortably in the API time limit', async () => {
    const run = playRunner(2024, DEFAULT_PHYSICS, 10000, 60 * 60 * 20);
    const t = performance.now();
    const sql = await sqlReplay(2024, {}, run.inputs, run.ticks + 2, 10000);
    const ms = performance.now() - t;
    expect(sql.outcome).toBe('won');
    // PGlite (WebAssembly) is several times slower than a real Postgres server.
    expect(ms).toBeLessThan(15000);
    console.info(`10k replay: ${run.ticks} ticks in ${ms.toFixed(0)} ms (PGlite)`);
  });
});

describe('run submission', () => {
  let token: string;
  let stageId: string;

  beforeAll(async () => {
    const s = await f.createStage('runner', 'Runner', { targetScore: 400, theme: 'tungtung', physics: {} });
    stageId = s.id;
    await f.createPlayer('runner', 'RUNRUN');
    token = await f.login('runner', 'RUNRUN');
    await f.state(token, stageId);
  });

  async function startRun() {
    const start = await f.act(token, stageId, 'start');
    // Pretend the run took as long as it really would have.
    await f.db.sql(`update game.runner_runs set started_at = now() - interval '10 minutes' where id = $1`, [start.runId]);
    return start;
  }

  it('records honest losing runs and the best score', async () => {
    const start = await startRun();
    const run = playRunner(start.seed, DEFAULT_PHYSICS, 400, 400, 0);
    expect(run.outcome).toBe('running');
    // Bot stops after 400 ticks; make it crash by doing nothing afterwards.
    const lose = replay(start.seed, DEFAULT_PHYSICS, run.inputs, 60 * 60, 400);
    expect(lose.outcome).toBe('dead');
    const res = await f.act(token, stageId, 'finish', { runId: start.runId, ticks: lose.ticks, score: lose.score, inputs: run.inputs });
    expect(res).toMatchObject({ valid: true, solved: false, score: lose.score, best: lose.score });
  });

  it('rejects a faked score', async () => {
    const start = await startRun();
    const res = await f.act(token, stageId, 'finish', { runId: start.runId, ticks: 4000, score: 9999, inputs: [] });
    expect(res).toMatchObject({ valid: false, reason: 'replay_mismatch', solved: false });
    // The run can't be resubmitted.
    expect(await f.act(token, stageId, 'finish', { runId: start.runId, ticks: 1, score: 0, inputs: [] })).toMatchObject({
      ok: false,
      error: 'run_closed',
    });
  });

  it('rejects runs faster than real time', async () => {
    const start = await f.act(token, stageId, 'start');
    const run = playRunner(start.seed, DEFAULT_PHYSICS, 400, 60 * 60 * 2);
    const res = await f.act(token, stageId, 'finish', { runId: start.runId, ticks: run.ticks, score: run.score, inputs: run.inputs });
    expect(res).toMatchObject({ valid: false, reason: 'faster_than_real_time' });
  });

  it('solves the stage on a verified winning run', async () => {
    const start = await startRun();
    const run = playRunner(start.seed, DEFAULT_PHYSICS, 400, 60 * 60 * 2);
    expect(run.outcome).toBe('won');
    const res = await f.act(token, stageId, 'finish', { runId: start.runId, ticks: run.ticks, score: run.score, inputs: run.inputs });
    expect(res).toMatchObject({ valid: true, solved: true, score: 400 });
    const st = await f.state(token);
    expect(st.status).toBe('complete');
  });
});

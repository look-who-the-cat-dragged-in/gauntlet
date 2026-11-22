import { INPUT_DUCK_DOWN, INPUT_DUCK_UP, INPUT_JUMP, RunnerSim, type Obstacle, type Outcome } from '../../src/stages/runner/engine/sim';
import type { RunnerPhysics } from '../../src/stages/runner/engine/physics';

type Plan = 'none' | 'duck' | 'jump';
const PLANS: Plan[] = ['none', 'jump', 'duck'];

function fork(sim: RunnerSim): RunnerSim {
  return Object.assign(Object.create(RunnerSim.prototype), sim) as RunnerSim;
}

const outcomeOf = (sim: RunnerSim): Outcome => sim.outcome;

function codesFor(plan: Plan): number[] {
  if (plan === 'jump') return [INPUT_DUCK_UP, INPUT_JUMP];
  if (plan === 'duck') return [INPUT_DUCK_DOWN];
  return [INPUT_DUCK_UP];
}

function nextThreat(sim: RunnerSim): Obstacle | undefined {
  const left = sim.physics.playerX + sim.physics.hitInset;
  return sim.obstacles.find((o) => o.x - sim.distance + o.w > left);
}

/** Wait `delay` ticks, follow `plan`; true if `threat` ends up behind us with us alive on the ground. */
function clears(sim: RunnerSim, delay: number, plan: Plan, threat: Obstacle): boolean {
  const baseLen = sim.obstacles.length;
  const s = fork(sim);
  const left = s.physics.playerX + s.physics.hitInset;
  let ok = false;
  for (let t = 0; t < 600 && s.outcome === 'running'; t++) {
    s.step(t === delay ? codesFor(plan) : []);
    const outcome = outcomeOf(s); // step() changes it; read through a function so TS doesn't keep the loop's narrowing
    if (outcome === 'won' || (outcome === 'running' && threat.x - s.distance + threat.w <= left && s.onGround)) {
      ok = true;
      break;
    }
  }
  sim.obstacles.length = baseLen; // forks share the (input-independent) obstacle list
  return ok;
}

/** Pick (delay, plan) in the middle of the widest window that clears `threat`. */
function planFor(sim: RunnerSim, threat: Obstacle, jitter: number): { at: number; plan: Plan } | null {
  if (clears(sim, 0, sim.duck ? 'duck' : 'none', threat)) return { at: sim.tick, plan: sim.duck ? 'duck' : 'none' };
  let best: { plan: Plan; from: number; to: number } | null = null;
  for (const plan of PLANS) {
    if (plan === 'none') continue;
    let from = -1;
    for (let d = 0; d <= 120; d++) {
      const ok = clears(sim, d, plan, threat);
      if (ok && from < 0) from = d;
      if ((!ok || d === 120) && from >= 0) {
        const to = ok ? d : d - 1;
        if (!best || to - from > best.to - best.from) best = { plan, from, to };
        break;
      }
    }
  }
  if (!best) return null;
  const mid = Math.round((best.from + best.to) / 2) + jitter;
  return { at: sim.tick + Math.max(best.from, Math.min(best.to, mid)), plan: best.plan };
}

/**
 * Plays the runner one obstacle at a time, acting in the middle of each safe
 * window (optionally with sloppy timing). Generates long, varied input logs for
 * the parity tests and proves that target scores are reachable.
 */
export function playRunner(seed: number, physics: RunnerPhysics, target: number, maxTicks: number, sloppiness = 0) {
  const sim = new RunnerSim(seed, physics, target);
  const inputs: [number, number][] = [];
  let rand = seed;
  let planned: { x: number; at: number; plan: Plan } | null = null;
  while (sim.outcome === 'running' && sim.tick < maxTicks) {
    let codes: number[] = [];
    const threat = nextThreat(sim);
    if (threat && sim.onGround && threat.x - sim.distance < physics.playerX + sim.speed * 140) {
      if (!planned || planned.x !== threat.x) {
        rand = (rand * 48271) % 2147483647;
        const jitter = sloppiness > 0 ? (rand % 7) - 3 : 0;
        const p = planFor(sim, threat, rand % 1000 < sloppiness * 1000 ? jitter * 4 : jitter);
        planned = p ? { x: threat.x, ...p } : { x: threat.x, at: sim.tick, plan: 'jump' };
        if (sim.duck && planned.plan !== 'duck') codes = [INPUT_DUCK_UP];
      }
      if (planned.at === sim.tick && planned.plan !== 'none') codes = codesFor(planned.plan);
    } else if (sim.duck && sim.onGround && (!threat || threat.x !== planned?.x)) {
      codes = [INPUT_DUCK_UP];
    }
    for (const c of codes) inputs.push([sim.tick, c]);
    sim.step(codes);
  }
  return { inputs, ticks: sim.tick, score: sim.score, outcome: sim.outcome };
}

import { pm } from '../../../lib/prng';
import type { RunnerPhysics } from './physics';

/**
 * Deterministic fixed-step runner simulation (60 ticks/s, integer maths).
 * `game.runner_replay` in ../server.sql is a line-for-line port: the server
 * re-runs a player's recorded inputs through it to verify every score.
 */
export const TICK_RATE = 60;

export const INPUT_JUMP = 1;
export const INPUT_DUCK_DOWN = 2;
export const INPUT_DUCK_UP = 3;
export type InputCode = typeof INPUT_JUMP | typeof INPUT_DUCK_DOWN | typeof INPUT_DUCK_UP;

/** kind: 0 small ground, 1 tall ground, 2 low flyer, 3 mid flyer, 4 high flyer */
export interface Obstacle {
  x: number;
  w: number;
  h: number;
  y: number;
  kind: number;
  n: number;
}

export type Outcome = 'running' | 'dead' | 'won';

export class RunnerSim {
  readonly physics: RunnerPhysics;
  readonly target: number;
  tick = 0;
  y = 0;
  vy = 0;
  duck = false;
  speedM: number;
  speed = 0;
  distance = 0;
  rng: number;
  nextX: number;
  score = 0;
  outcome: Outcome = 'running';
  obstacles: Obstacle[] = [];
  private firstIdx = 0;

  constructor(seed: number, physics: RunnerPhysics, target: number) {
    if (!Number.isInteger(seed) || seed < 1 || seed > 2147483646) throw new Error('bad seed');
    this.physics = physics;
    this.target = target;
    this.rng = seed;
    this.speedM = physics.startSpeed * 1000;
    this.nextX = physics.firstObstacleAt;
  }

  get onGround(): boolean {
    return this.y === 0 && this.vy === 0;
  }

  get ducking(): boolean {
    return this.duck && this.y === 0;
  }

  step(codes: readonly number[]): void {
    if (this.outcome !== 'running') return;
    const P = this.physics;

    // 1 · inputs scheduled for this tick
    let jump = false;
    for (const c of codes) {
      if (c === INPUT_JUMP) jump = true;
      else if (c === INPUT_DUCK_DOWN) this.duck = true;
      else if (c === INPUT_DUCK_UP) this.duck = false;
    }

    // 2 · jump, 3 · vertical motion
    if (jump && this.y === 0 && this.vy === 0) this.vy = P.jumpVelocity;
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy;
      this.vy -= P.gravity + (this.duck ? P.fastFall : 0);
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
      }
    }

    // 4 · speed & distance
    this.speedM = Math.min(this.speedM + P.acceleration, P.maxSpeed * 1000);
    this.speed = Math.floor(this.speedM / 1000);
    this.distance += this.speed;

    // 5 · spawn obstacles ahead
    while (this.nextX < this.distance + P.spawnAhead) this.spawn();

    // 6 · collision
    const ducking = this.duck && this.y === 0;
    const pw = ducking ? P.duckW : P.standW;
    const ph = ducking ? P.duckH : P.standH;
    const pl = P.playerX + P.hitInset;
    const pr = P.playerX + pw - P.hitInset;
    const pb = this.y + P.hitInset;
    const pt = this.y + ph - P.hitInset;
    let dead = false;
    for (let i = this.firstIdx; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const sx = o.x - this.distance;
      if (sx + o.w <= pl) {
        if (i === this.firstIdx) this.firstIdx++;
        continue;
      }
      if (sx >= pr) break;
      if (o.y < pt && o.y + o.h > pb) {
        dead = true;
        break;
      }
    }

    // 7 · advance
    this.tick++;
    this.score = Math.floor(this.distance / P.scoreDivisor);
    if (dead) this.outcome = 'dead';
    else if (this.score >= this.target) this.outcome = 'won';
  }

  private spawn(): void {
    const P = this.physics;
    let kind: number;
    let n: number;
    let w: number;
    let h: number;
    let y: number;
    this.rng = pm(this.rng);
    if (Math.floor(this.distance / P.scoreDivisor) >= P.airFromScore && this.rng % 100 < P.airChance) {
      this.rng = pm(this.rng);
      kind = 2 + (this.rng % 3);
      n = 1;
      w = P.airW;
      h = P.airH;
      y = [P.airLowY, P.airMidY, P.airHighY][kind - 2];
    } else {
      this.rng = pm(this.rng);
      if (this.rng % 3 === 0) {
        this.rng = pm(this.rng);
        n = 1 + (this.rng % 2);
        kind = 1;
        w = n * P.tallW;
        h = P.tallH;
      } else {
        this.rng = pm(this.rng);
        n = 1 + (this.rng % 3);
        kind = 0;
        w = n * P.smallW;
        h = P.smallH;
      }
      y = 0;
    }
    this.obstacles.push({ x: this.nextX, w, h, y, kind, n });
    this.rng = pm(this.rng);
    const gap = P.gapMinTicks + (this.rng % P.gapRandTicks);
    this.nextX = this.nextX + w + this.speed * gap;
  }
}

export interface ReplayResult {
  outcome: 'dead' | 'won' | 'timeout';
  ticks: number;
  score: number;
}

/** Replays an input log, exactly as the server does. */
export function replay(
  seed: number,
  physics: RunnerPhysics,
  inputs: readonly (readonly [number, number])[],
  maxTicks: number,
  target: number,
): ReplayResult {
  const sim = new RunnerSim(seed, physics, target);
  let i = 0;
  while (sim.tick < maxTicks && sim.outcome === 'running') {
    const codes: number[] = [];
    while (i < inputs.length && inputs[i][0] <= sim.tick) codes.push(inputs[i++][1]);
    sim.step(codes);
  }
  return {
    outcome: sim.outcome === 'running' ? 'timeout' : sim.outcome,
    ticks: sim.tick,
    score: sim.score,
  };
}

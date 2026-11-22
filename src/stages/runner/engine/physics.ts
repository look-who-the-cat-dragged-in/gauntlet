/**
 * Runner mechanics. Everything is an integer in "centipixels" (1/100 px) and
 * "ticks" (1/60 s) so the browser and PostgreSQL compute identical results.
 * PHYSICS_SPEC mirrors `game.runner_physics` in ../server.sql — keep in sync.
 *
 * Nothing in here knows what the game *looks* like; see ../themes for that.
 */
export interface RunnerPhysics {
  playerX: number;
  standW: number;
  standH: number;
  duckW: number;
  duckH: number;
  hitInset: number;
  gravity: number;
  jumpVelocity: number;
  fastFall: number;
  startSpeed: number;
  maxSpeed: number;
  acceleration: number;
  scoreDivisor: number;
  spawnAhead: number;
  firstObstacleAt: number;
  gapMinTicks: number;
  gapRandTicks: number;
  airFromScore: number;
  airChance: number;
  smallW: number;
  smallH: number;
  tallW: number;
  tallH: number;
  airW: number;
  airH: number;
  airLowY: number;
  airMidY: number;
  airHighY: number;
}

type Spec = { [K in keyof RunnerPhysics]: [def: number, min: number, max: number, label: string] };

export const PHYSICS_SPEC: Spec = {
  playerX: [5000, 1000, 20000, 'Runner position from left'],
  standW: [4400, 1000, 20000, 'Runner width'],
  standH: [6000, 1000, 20000, 'Runner height'],
  duckW: [5800, 1000, 20000, 'Ducking width'],
  duckH: [3400, 1000, 20000, 'Ducking height'],
  hitInset: [600, 0, 3000, 'Hitbox forgiveness'],
  gravity: [75, 10, 500, 'Gravity'],
  jumpVelocity: [1250, 200, 5000, 'Jump strength'],
  fastFall: [180, 0, 2000, 'Fast-fall (duck in air)'],
  startSpeed: [600, 100, 5000, 'Starting speed'],
  maxSpeed: [1300, 100, 10000, 'Top speed'],
  acceleration: [100, 0, 10000, 'Acceleration'],
  scoreDivisor: [4000, 100, 100000, 'Distance per point'],
  spawnAhead: [100000, 20000, 400000, 'Spawn distance'],
  firstObstacleAt: [80000, 10000, 400000, 'First obstacle at'],
  gapMinTicks: [40, 5, 600, 'Minimum gap (ticks)'],
  gapRandTicks: [60, 1, 600, 'Random extra gap (ticks)'],
  airFromScore: [400, 0, 1000000, 'Flyers appear from score'],
  airChance: [30, 0, 100, 'Flyer chance (%)'],
  smallW: [2000, 500, 20000, 'Small obstacle width'],
  smallH: [4000, 500, 20000, 'Small obstacle height'],
  tallW: [2800, 500, 20000, 'Tall obstacle width'],
  tallH: [6000, 500, 20000, 'Tall obstacle height'],
  airW: [5000, 500, 20000, 'Flyer width'],
  airH: [3000, 500, 20000, 'Flyer height'],
  airLowY: [1000, 0, 30000, 'Low flyer altitude'],
  airMidY: [3800, 0, 30000, 'Mid flyer altitude'],
  airHighY: [7000, 0, 30000, 'High flyer altitude'],
};

export const PHYSICS_KEYS = Object.keys(PHYSICS_SPEC) as (keyof RunnerPhysics)[];

export function normalizePhysics(input?: Partial<Record<keyof RunnerPhysics, unknown>> | null): RunnerPhysics {
  const out = {} as RunnerPhysics;
  for (const key of PHYSICS_KEYS) {
    const [def, min, max] = PHYSICS_SPEC[key];
    const raw = input?.[key];
    const n = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Math.floor(Number(raw)) : NaN;
    out[key] = Math.min(max, Math.max(min, Number.isFinite(n) ? n : def));
  }
  return out;
}

export const DEFAULT_PHYSICS: RunnerPhysics = normalizePhysics({});

export interface DifficultyPreset {
  id: string;
  label: string;
  description: string;
  physics: Partial<RunnerPhysics>;
}

export const DIFFICULTY_PRESETS: DifficultyPreset[] = [
  {
    id: 'relaxed',
    label: 'Relaxed',
    description: 'Slower top speed and wider gaps.',
    physics: { startSpeed: 550, maxSpeed: 1100, acceleration: 80, gapMinTicks: 50, gapRandTicks: 70, airChance: 22 },
  },
  { id: 'classic', label: 'Classic', description: 'The default feel.', physics: {} },
  {
    id: 'brutal',
    label: 'Brutal',
    description: 'Faster, tighter, more flyers.',
    physics: { startSpeed: 700, maxSpeed: 1550, acceleration: 140, gapMinTicks: 36, gapRandTicks: 50, airChance: 40, airFromScore: 250 },
  },
];

/** Rough seconds of perfect play needed to reach `score`. */
export function estimateSecondsToScore(physics: RunnerPhysics, score: number): number {
  const target = score * physics.scoreDivisor;
  let distance = 0;
  let speedM = physics.startSpeed * 1000;
  let ticks = 0;
  const cap = physics.maxSpeed * 1000;
  while (distance < target && ticks < 60 * 60 * 60 * 4) {
    speedM = Math.min(speedM + physics.acceleration, cap);
    distance += Math.floor(speedM / 1000);
    ticks++;
  }
  return ticks / 60;
}

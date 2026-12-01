import { hashRand } from '../../lib/prng';

/**
 * When and where each speck appears, from a server-issued seed. Mirrored by
 * game.catch_spawn() in server.sql, which re-checks every catch. Keep the
 * arithmetic (and its order) identical on both sides.
 */
export interface CatchParams {
  seconds: number;
  target: number;
  speed: number;
  decoys: boolean;
}

export interface Speck {
  k: number;
  t: number;
  life: number;
  x: number;
  y: number;
  decoy: boolean;
}

export const spawnInterval = (p: CatchParams) => Math.max(120, Math.floor((p.seconds * 1000) / (p.target * 1.7)));
export const spawnCount = (p: CatchParams) => Math.ceil((p.seconds * 1000) / spawnInterval(p));

export function speck(seed: number, k: number, p: CatchParams): Speck {
  const iv = spawnInterval(p);
  const speed = Math.max(1, Math.min(5, Math.round(p.speed)));
  return {
    k,
    t: k * iv + Math.floor(hashRand(seed, k, 1) * iv * 0.8),
    life: Math.floor((2600 - speed * 320) * (0.7 + 0.6 * hashRand(seed, k, 2))),
    x: 0.06 + 0.88 * hashRand(seed, k, 3),
    y: 0.08 + 0.84 * hashRand(seed, k, 4),
    decoy: p.decoys && hashRand(seed, k, 5) < 0.2,
  };
}

import { hashRand } from '../../lib/prng';

/**
 * The seat finder's timetable: when each seat is free. Deterministic from a
 * server-issued seed, and mirrored exactly by game.seat_free() in
 * server.sql so the server can check every seat a player claims. Do not
 * change one without the other.
 *
 * Each seat alternates occupied → free → occupied…, starting part-way into an
 * occupied stretch. More chaos = shorter stays and much shorter gaps.
 */
export function clampChaos(c: number) {
  return Math.max(1, Math.min(5, Math.round(c || 1)));
}

export function occupiedMs(seed: number, i: number, k: number, chaos: number) {
  return 2600 + Math.floor(hashRand(seed, i, k) * (7000 - chaos * 900));
}
export function freeMs(seed: number, i: number, k: number, chaos: number) {
  return 650 + Math.floor(hashRand(seed, i, k) * (2600 - chaos * 380));
}

export interface SeatPhase {
  free: boolean;
  /** When the current stretch began / ends (ms since the level started). */
  from: number;
  to: number;
  /** Window number — used to give each sitter a different look. */
  k: number;
}

export function seatPhase(seed: number, i: number, tMs: number, chaosIn: number): SeatPhase {
  const chaos = clampChaos(chaosIn);
  let t = -Math.floor(hashRand(seed, i, 0) * 6000);
  let k = 1;
  let occ = true;
  for (;;) {
    const d = occ ? occupiedMs(seed, i, k, chaos) : freeMs(seed, i, k, chaos);
    if (tMs < t + d) return { free: !occ, from: t, to: t + d, k };
    t += d;
    occ = !occ;
    k++;
    if (k > 400) return { free: false, from: t, to: Infinity, k };
  }
}

export const seatFree = (seed: number, i: number, tMs: number, chaos: number) => seatPhase(seed, i, tMs, chaos).free;

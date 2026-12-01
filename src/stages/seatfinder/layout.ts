import type { Scene } from './index';

/**
 * Where everything sits in a 1000 × 560 scene. Pure and deterministic: the
 * server never needs this (it only checks seat numbers and times).
 */
export const W = 1000;
export const H = 560;

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Direction people walk off in when they leave (unit-ish vector). */
  out: [number, number];
  /** Odd spots only: what it actually is. */
  odd?: string;
}

const ODD: Record<Scene, { label: string; x: number; y: number; w: number; h: number }[]> = {
  subway: [
    { label: 'the step by the door', x: 40, y: 270, w: 50, h: 34 },
    { label: 'somebody’s giant suitcase', x: 905, y: 255, w: 56, h: 46 },
    { label: 'the floor, honestly', x: 480, y: 300, w: 60, h: 26 },
  ],
  restaurant: [
    { label: 'an upturned crate by the kitchen', x: 920, y: 120, w: 50, h: 42 },
    { label: 'the bottom of the stairs', x: 30, y: 470, w: 70, h: 30 },
    { label: 'a keg', x: 860, y: 470, w: 44, h: 50 },
  ],
  park: [
    { label: 'a stone slab next to the trees', x: 820, y: 110, w: 90, h: 30 },
    { label: 'the edge of the fountain', x: 440, y: 255, w: 120, h: 22 },
    { label: 'a very sturdy-looking rock', x: 90, y: 470, w: 60, h: 40 },
  ],
};

export function oddSpots(scene: Scene, n: number): Spot[] {
  return ODD[scene].slice(0, n).map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h, out: [0, 1], odd: o.label }));
}

export function seatSpots(scene: Scene, n: number): Spot[] {
  const out: Spot[] = [];
  if (scene === 'subway') {
    // Two long benches facing each other across the aisle.
    const top = Math.ceil(n / 2);
    const bottom = n - top;
    const row = (count: number, y: number, dir: number) => {
      const span = 760;
      const w = Math.min(60, span / count - 6);
      for (let k = 0; k < count; k++) out.push({ x: 120 + (span / count) * k + (span / count - w) / 2, y, w, h: 44, out: [0, dir] });
    };
    row(top, 92, 1);
    row(bottom, 424, -1);
  } else if (scene === 'restaurant') {
    // A counter with stools, then tables of four.
    const stools = Math.min(n, 8);
    for (let k = 0; k < stools; k++) out.push({ x: 150 + k * 82, y: 96, w: 44, h: 40, out: [0, 1] });
    let left = n - stools;
    let t = 0;
    while (left > 0) {
      const cx = 200 + (t % 3) * 280;
      const cy = 300 + Math.floor(t / 3) * 150;
      const chairs: [number, number, [number, number]][] = [
        [cx - 70, cy - 22, [-1, 0]],
        [cx + 30, cy - 22, [1, 0]],
        [cx - 70, cy + 34, [-1, 0]],
        [cx + 30, cy + 34, [1, 0]],
      ];
      for (const [x, y, o] of chairs) {
        if (left <= 0) break;
        out.push({ x, y, w: 40, h: 38, out: o });
        left--;
      }
      t++;
    }
  } else {
    // Benches of two dotted around a park.
    const benches: [number, number][] = [
      [120, 90], [380, 80], [640, 100], [140, 300], [700, 300], [300, 420], [560, 440], [820, 430], [420, 180], [900, 220],
    ];
    for (let k = 0; k < n; k++) {
      const [bx, by] = benches[Math.floor(k / 2) % benches.length];
      out.push({ x: bx + (k % 2) * 52, y: by, w: 48, h: 40, out: [k % 2 ? 1 : -1, 0.6] });
    }
  }
  return out;
}

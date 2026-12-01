import { hash31 } from '../../lib/prng';

/**
 * The rock pile, generated from the team's seed: every rock a lumpy polygon
 * of its own size and colour, heaped in the truck bed. Pure and repeatable,
 * so a refresh shows the same pile.
 */
export interface Rock {
  id: number;
  x: number;
  y: number;
  r: number;
  points: string;
  fill: string;
  /** Easter eggs. */
  special?: 'pet' | 'gold';
}

/** The truck bed, in scene units (scene is 1000 × 520; the cab sits to its right). */
export const BED = { x: 190, y: 150, w: 560, h: 190 };
const COLORS = ['#8d8d8d', '#a3a3a3', '#7b7468', '#9c9182', '#6f6f6f', '#b5ab9a', '#857a6a', '#9e9e9e', '#756d63'];

export function makePile(seed: number, count: number, minSize: number, maxSize: number): Rock[] {
  let s = hash31(seed);
  const rnd = () => (s = hash31(s + 104729)) / 2147483647;
  const rocks: Rock[] = [];
  for (let k = 0; k < count; k++) {
    const r = (minSize + rnd() * Math.max(1, maxSize - minSize)) / 2;
    // Heap shape: rocks later in the list sit higher (drawn on top).
    const layer = k / count;
    const x = BED.x + r + rnd() * (BED.w - 2 * r);
    const y = BED.y + BED.h - r - layer * (BED.h * 0.9) * (0.6 + 0.4 * rnd()) + (rnd() - 0.5) * 18;
    const n = 7 + Math.floor(rnd() * 5);
    const rot = rnd() * Math.PI * 2;
    const squash = 0.65 + rnd() * 0.35;
    const pts: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const rr = r * (0.72 + rnd() * 0.32);
      pts.push(`${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr * squash).toFixed(1)}`);
    }
    rocks.push({ id: k, x, y, r, points: pts.join(' '), fill: COLORS[Math.floor(rnd() * COLORS.length)] });
  }
  // One pet rock and (sometimes) a gold nugget, somewhere in the middle of the heap.
  if (count > 10) rocks[Math.floor(count * 0.55)].special = 'pet';
  if (count > 30 && hash31(seed + 7) % 3 === 0) rocks[Math.floor(count * 0.3)].special = 'gold';
  return rocks;
}

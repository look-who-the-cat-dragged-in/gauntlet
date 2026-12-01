/**
 * Hit masks for "find it" pictures: a grid of cells over the photo, stored as
 * run lengths ("12,3,40,…" = 12 off, 3 on, 40 off…). 200 cells across is
 * fine enough for a tiny hidden face on a phone photo. Mirrored by
 * game.hotspot_hit() in server.sql.
 */
export const MASK_W = 200;

export interface Mask {
  w: number;
  h: number;
  rle: string;
}

export const maskHeight = (imgW: number, imgH: number) => Math.max(1, Math.round((MASK_W * imgH) / Math.max(1, imgW)));

export function decode(m: Mask | null | undefined, w = MASK_W, h = 1): Uint8Array {
  const cells = new Uint8Array((m?.w ?? w) * (m?.h ?? h));
  if (!m?.rle) return cells;
  let pos = 0;
  let on = false;
  for (const part of m.rle.split(',')) {
    const n = Number(part) || 0;
    if (on) cells.fill(1, pos, Math.min(cells.length, pos + n));
    pos += n;
    on = !on;
  }
  return cells;
}

export function encode(cells: Uint8Array, w: number, h: number): Mask {
  const runs: number[] = [];
  let cur = 0;
  let n = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === cur) n++;
    else {
      runs.push(n);
      cur = cells[i];
      n = 1;
    }
  }
  runs.push(n);
  return { w, h, rle: runs.join(',') };
}

export const countOn = (cells: Uint8Array) => cells.reduce((a, b) => a + b, 0);

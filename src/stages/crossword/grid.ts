/**
 * Crossword grid helpers shared by the player and the editor.
 * A grid is an array of row strings; '#' is a black square.
 */
export interface Entry {
  num: number;
  dir: 'across' | 'down';
  cells: number[];
}

export function blocksOf(rows: string[], w: number, h: number): boolean[] {
  const out: boolean[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push((rows[y] ?? '')[x] === '#');
  return out;
}

/** Standard numbering: a square gets a number if an across or down word starts there. */
export function numberGrid(blocks: boolean[], w: number, h: number): { numbers: (number | null)[]; entries: Entry[] } {
  const numbers: (number | null)[] = blocks.map(() => null);
  const entries: Entry[] = [];
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !blocks[y * w + x];
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!open(x, y)) continue;
      const across = !open(x - 1, y) && open(x + 1, y);
      const down = !open(x, y - 1) && open(x, y + 1);
      if (!across && !down) continue;
      n++;
      numbers[y * w + x] = n;
      if (across) {
        const cells: number[] = [];
        for (let k = x; open(k, y); k++) cells.push(y * w + k);
        entries.push({ num: n, dir: 'across', cells });
      }
      if (down) {
        const cells: number[] = [];
        for (let k = y; open(x, k); k++) cells.push(k * w + x);
        entries.push({ num: n, dir: 'down', cells });
      }
    }
  return { numbers, entries };
}

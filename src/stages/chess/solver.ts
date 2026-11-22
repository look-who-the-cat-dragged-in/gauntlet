import { allCaptures, applyMove, pieceCount, PIECE_TYPES, toGrid, type BoardSpec, type Grid, type Move, type Piece, type PieceType } from './rules';

export interface SolveResult {
  solvable: boolean;
  /** Number of distinct move sequences that solve it (capped). */
  solutions: number;
  capped: boolean;
  example: Move[] | null;
  nodes: number;
  complete: boolean;
}

const key = (g: Grid) => g.map((r) => r.map((c) => c ?? '.').join('')).join('/');

/** Exhaustive search with memoisation; stops after `nodeLimit` positions. */
export function solve(board: BoardSpec, nodeLimit = 1_500_000, solutionCap = 1_000_000): SolveResult {
  const memo = new Map<string, number>();
  let nodes = 0;
  let aborted = false;
  let example: Move[] | null = null;

  const count = (g: Grid, path: Move[]): number => {
    if (aborted) return 0;
    if (pieceCount(g) === 1) {
      if (!example) example = path.slice();
      return 1;
    }
    const k = key(g);
    // The first solution is recorded before its subtree is memoised, so a hit never loses the example.
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    if (++nodes > nodeLimit) {
      aborted = true;
      return 0;
    }
    let total = 0;
    for (const m of allCaptures(g)) {
      path.push(m);
      total += count(applyMove(g, m), path);
      path.pop();
      if (total > solutionCap) break;
    }
    if (!aborted) memo.set(k, total);
    return total;
  };

  const start = toGrid(board);
  const solutions = pieceCount(start) <= 1 ? 0 : count(start, []);
  return {
    solvable: solutions > 0,
    solutions: Math.min(solutions, solutionCap),
    capped: solutions > solutionCap,
    example,
    nodes,
    complete: !aborted,
  };
}

const rand = (n: number) => Math.floor(Math.random() * n);

/**
 * Builds a puzzle that is solvable by construction: start from one piece and
 * repeatedly "un-capture" — move a piece back to where it could have come
 * from and drop a new piece where it landed.
 */
export function generate(rows: number, cols: number, pieces: number, types: PieceType[] = PIECE_TYPES): BoardSpec | null {
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid: Grid = Array.from({ length: rows }, () => Array<PieceType | null>(cols).fill(null));
    grid[rand(rows)][rand(cols)] = types[rand(types.length)];
    let placed = 1;
    let stuck = 0;
    while (placed < pieces && stuck < 200) {
      const occupied: [number, number][] = [];
      grid.forEach((row, r) => row.forEach((c, cc) => c && occupied.push([r, cc])));
      const [tr, tc] = occupied[rand(occupied.length)];
      const mover = grid[tr][tc]!;
      const victim = types[rand(types.length)];
      const origins: [number, number][] = [];
      for (let fr = 0; fr < rows; fr++) {
        for (let fc = 0; fc < cols; fc++) {
          if (grid[fr][fc]) continue;
          // Would `mover` at (fr,fc) legally capture a piece at (tr,tc) on the board as it was?
          const before = grid.map((row) => row.slice());
          before[fr][fc] = mover;
          before[tr][tc] = victim;
          if (legal(before, fr, fc, tr, tc)) origins.push([fr, fc]);
        }
      }
      if (!origins.length) {
        stuck++;
        continue;
      }
      const [fr, fc] = origins[rand(origins.length)];
      grid[fr][fc] = mover;
      grid[tr][tc] = victim;
      placed++;
    }
    if (placed === pieces) {
      const out: Piece[] = [];
      grid.forEach((row, r) => row.forEach((t, c) => t && out.push({ t, r, c })));
      return { rows, cols, pieces: out };
    }
  }
  return null;
}

function legal(g: Grid, fr: number, fc: number, tr: number, tc: number): boolean {
  return allCaptures(g).some((m) => m[0] === fr && m[1] === fc && m[2] === tr && m[3] === tc);
}

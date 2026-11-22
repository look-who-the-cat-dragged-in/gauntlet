/**
 * Solitaire Chess rules. Mirrors `game.chess_check` (src/stages/chess/server.sql).
 *  · every move must capture
 *  · pieces move as in chess; sliders can't jump; knights can
 *  · pawns capture one square diagonally toward the top row; no promotion
 *  · solved when exactly one piece remains
 */
export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
export const PIECE_TYPES: PieceType[] = ['K', 'Q', 'R', 'B', 'N', 'P'];
export const PIECE_NAMES: Record<PieceType, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
  P: 'Pawn',
};

export interface Piece {
  t: PieceType;
  r: number;
  c: number;
}

export interface BoardSpec {
  rows: number;
  cols: number;
  pieces: Piece[];
}

/** A move as sent to the server: [fromRow, fromCol, toRow, toCol]. */
export type Move = [number, number, number, number];

export type Grid = (PieceType | null)[][];

export function toGrid(board: BoardSpec): Grid {
  const grid: Grid = Array.from({ length: board.rows }, () => Array<PieceType | null>(board.cols).fill(null));
  for (const p of board.pieces) {
    if (p.r >= 0 && p.r < board.rows && p.c >= 0 && p.c < board.cols) grid[p.r][p.c] = p.t;
  }
  return grid;
}

export function pieceCount(grid: Grid): number {
  let n = 0;
  for (const row of grid) for (const cell of row) if (cell) n++;
  return n;
}

export function isLegalCapture(grid: Grid, fr: number, fc: number, tr: number, tc: number): boolean {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  if (fr < 0 || fr >= rows || tr < 0 || tr >= rows || fc < 0 || fc >= cols || tc < 0 || tc >= cols) return false;
  const t = grid[fr][fc];
  if (!t || !grid[tr][tc] || (fr === tr && fc === tc)) return false;
  const dr = tr - fr;
  const dc = tc - fc;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);
  let legal: boolean;
  switch (t) {
    case 'K':
      legal = Math.max(adr, adc) === 1;
      break;
    case 'N':
      legal = (adr === 1 && adc === 2) || (adr === 2 && adc === 1);
      break;
    case 'P':
      legal = dr === -1 && adc === 1;
      break;
    case 'R':
      legal = dr === 0 || dc === 0;
      break;
    case 'B':
      legal = adr === adc;
      break;
    case 'Q':
      legal = dr === 0 || dc === 0 || adr === adc;
      break;
    default:
      legal = false;
  }
  if (legal && (t === 'R' || t === 'B' || t === 'Q')) {
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    for (let k = 1; k < Math.max(adr, adc); k++) {
      if (grid[fr + sr * k][fc + sc * k]) return false;
    }
  }
  return legal;
}

export function capturesFrom(grid: Grid, r: number, c: number): [number, number][] {
  const out: [number, number][] = [];
  if (!grid[r]?.[c]) return out;
  for (let tr = 0; tr < grid.length; tr++) {
    for (let tc = 0; tc < grid[0].length; tc++) {
      if (isLegalCapture(grid, r, c, tr, tc)) out.push([tr, tc]);
    }
  }
  return out;
}

export function allCaptures(grid: Grid): Move[] {
  const out: Move[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      for (const [tr, tc] of capturesFrom(grid, r, c)) out.push([r, c, tr, tc]);
    }
  }
  return out;
}

export function applyMove(grid: Grid, [fr, fc, tr, tc]: Move): Grid {
  const next = grid.map((row) => row.slice());
  next[tr][tc] = next[fr][fc];
  next[fr][fc] = null;
  return next;
}

/** Algebraic-style square name: files a, b, c… ; ranks count up from the bottom. */
export function squareName(rows: number, r: number, c: number): string {
  return `${String.fromCharCode(97 + c)}${rows - r}`;
}

export function moveName(rows: number, grid: Grid, m: Move): string {
  const t = grid[m[0]][m[1]];
  return `${t === 'P' ? '' : (t ?? '')}${squareName(rows, m[0], m[1])}×${squareName(rows, m[2], m[3])}`;
}

export function checkSolution(board: BoardSpec, moves: Move[]): { ok: boolean; remaining: number; failedAt?: number } {
  let grid = toGrid(board);
  for (let i = 0; i < moves.length; i++) {
    const [fr, fc, tr, tc] = moves[i];
    if (!isLegalCapture(grid, fr, fc, tr, tc)) return { ok: false, remaining: pieceCount(grid), failedAt: i + 1 };
    grid = applyMove(grid, moves[i]);
  }
  const remaining = pieceCount(grid);
  return { ok: remaining === 1, remaining };
}

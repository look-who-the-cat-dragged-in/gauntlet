import type { CSSProperties } from 'react';
import { PieceSvg } from './pieces';
import { PIECE_NAMES, squareName, type Grid } from './rules';
import s from './chess.module.css';

export interface BoardProps {
  grid: Grid;
  selected?: [number, number] | null;
  targets?: [number, number][];
  lastMove?: [number, number, number, number] | null;
  onSquare: (r: number, c: number) => void;
  maxSize?: number;
  label?: string;
}

export function Board({ grid, selected, targets = [], lastMove, onSquare, maxSize = 560, label = 'Chess board' }: BoardProps) {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const isTarget = (r: number, c: number) => targets.some(([tr, tc]) => tr === r && tc === c);
  return (
    <div className={s.boardFrame} style={{ '--board-max': `${maxSize}px` } as CSSProperties}>
      <div className={s.board} style={{ '--cols': cols, '--rows': rows } as CSSProperties} role="grid" aria-label={label}>
        {grid.map((row, r) =>
          row.map((cell, c) => {
            const dark = (r + c) % 2 === 1;
            const sel = selected?.[0] === r && selected?.[1] === c;
            const tgt = isTarget(r, c);
            const landed = lastMove && lastMove[2] === r && lastMove[3] === c;
            const from = lastMove && lastMove[0] === r && lastMove[1] === c;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                role="gridcell"
                className={[s.sq, dark && s.dark, sel && s.selected, tgt && s.target, landed && s.landed, from && s.from].filter(Boolean).join(' ')}
                onClick={() => onSquare(r, c)}
                aria-label={`${squareName(rows, r, c)}${cell ? `, ${PIECE_NAMES[cell]}` : ''}${tgt ? ', capture' : ''}`}
                aria-pressed={sel || undefined}
              >
                {cell && <PieceSvg key={landed ? `l${lastMove?.join()}` : 'p'} type={cell} />}
                {r === rows - 1 && <span className={s.coordF}>{String.fromCharCode(97 + c)}</span>}
                {c === 0 && <span className={s.coordR}>{rows - r}</span>}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}

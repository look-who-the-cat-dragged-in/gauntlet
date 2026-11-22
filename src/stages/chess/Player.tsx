import { RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../ui';
import type { PlayerStageProps } from '../types';
import { Board } from './Board';
import type { ChessView } from './index';
import { allCaptures, applyMove, capturesFrom, moveName, pieceCount, toGrid, type Grid, type Move } from './rules';
import s from './chess.module.css';

export default function ChessPlayer({ view, act, complete }: PlayerStageProps<ChessView>) {
  const start = useMemo(() => toGrid(view.board), [view.board]);
  const [history, setHistory] = useState<{ grid: Grid; move: Move }[]>([]);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [status, setStatus] = useState<{ text: string; tone?: 'good' | 'bad' } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setHistory([]);
    setSelected(null);
  }, [start]);

  const grid = history.length ? history[history.length - 1].grid : start;
  const remaining = pieceCount(grid);
  const targets = selected ? capturesFrom(grid, selected[0], selected[1]) : [];
  const stuck = remaining > 1 && allCaptures(grid).length === 0;
  const lastMove = history.length ? history[history.length - 1].move : null;

  const submit = async (moves: Move[]) => {
    setBusy(true);
    setStatus({ text: 'Checking…' });
    try {
      const r = await act('submit', { moves });
      if (r.solved) {
        setStatus({ text: 'Board cleared.', tone: 'good' });
        window.setTimeout(complete, 700);
      } else if (r.error === 'rate_limited') {
        setStatus({ text: `Too many attempts — wait ${r.retryAfter ?? 30}s, then press Submit.`, tone: 'bad' });
      } else {
        setStatus({ text: 'The server didn’t accept that sequence. Reset and try again.', tone: 'bad' });
      }
    } catch {
      setStatus({ text: 'Couldn’t reach the server — press Submit to retry.', tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };

  const onSquare = (r: number, c: number) => {
    if (busy || remaining <= 1) return;
    if (selected && targets.some(([tr, tc]) => tr === r && tc === c)) {
      const move: Move = [selected[0], selected[1], r, c];
      const next = applyMove(grid, move);
      const nextHistory = [...history, { grid: next, move }];
      setHistory(nextHistory);
      setSelected(null);
      setStatus(null);
      if (pieceCount(next) === 1) void submit(nextHistory.map((h) => h.move));
      return;
    }
    if (grid[r][c] && !(selected && selected[0] === r && selected[1] === c)) {
      setSelected([r, c]);
      if (!capturesFrom(grid, r, c).length) setStatus({ text: 'That piece has nothing to capture right now.' });
      else setStatus(null);
    } else {
      setSelected(null);
    }
  };

  const undo = () => {
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    setStatus(null);
  };
  const reset = () => {
    setHistory([]);
    setSelected(null);
    setStatus(null);
  };

  return (
    <div className={s.wrap}>
      <Board grid={grid} selected={selected} targets={targets} lastMove={lastMove} onSquare={onSquare} />

      <div className={[s.status, status?.tone && s[status.tone]].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {status?.text ?? (stuck ? 'No captures left. Undo or start over.' : `${remaining} piece${remaining === 1 ? '' : 's'} left`)}
      </div>

      <div className={s.controls}>
        <Button icon={<Undo2 />} onClick={undo} disabled={!history.length || busy}>
          Undo
        </Button>
        <Button icon={<RotateCcw />} onClick={reset} disabled={!history.length || busy}>
          Start over
        </Button>
        {remaining === 1 && status?.tone === 'bad' && (
          <Button variant="primary" loading={busy} onClick={() => submit(history.map((h) => h.move))}>
            Submit
          </Button>
        )}
      </div>

      {history.length > 0 && (
        <div className={s.moves} aria-label="Moves so far">
          {history.map((h, i) => (
            <span key={i} className={s.move}>
              <b>{i + 1}.</b>
              {moveName(start.length, i ? history[i - 1].grid : start, h.move)}
            </span>
          ))}
        </div>
      )}

      <p className={s.rules}>Tap a piece, then tap the piece it captures. Pawns capture diagonally upward. Every move must be a capture.</p>
    </div>
  );
}

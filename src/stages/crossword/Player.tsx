import { CircleCheck, CircleX, Hourglass } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../ui';
import { useCooldown } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import { blocksOf, numberGrid } from './grid';
import type { CrosswordView } from './index';
import g from '../shared/games.module.css';
import s from './crossword.module.css';

interface Check extends ActResult {
  wrongCount?: number | null;
  wrong?: number[] | null;
}

/**
 * Each square is a real <input>, so phones bring up their own keyboard.
 * Tap a square twice to switch between across and down.
 */
export default function CrosswordPlayer({ view, act, complete }: PlayerStageProps<CrosswordView>) {
  const { width: w, height: h } = view;
  const blocks = useMemo(() => blocksOf(view.shape, w, h), [view.shape, w, h]);
  const { numbers, entries } = useMemo(() => numberGrid(blocks, w, h), [blocks, w, h]);
  const [letters, setLetters] = useState<string[]>(() => blocks.map((_, i) => view.letters[i] ?? ''));
  const [cur, setCur] = useState(() => Math.max(0, blocks.indexOf(false)));
  const [dir, setDir] = useState<'across' | 'down'>('across');
  const [result, setResult] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const cool = useCooldown();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const saveTimer = useRef(0);

  const entryAt = (cell: number, d: 'across' | 'down') => entries.find((e) => e.dir === d && e.cells.includes(cell));
  const active = entryAt(cur, dir) ?? entryAt(cur, dir === 'across' ? 'down' : 'across');
  const clue = active ? (active.dir === 'across' ? view.across : view.down)[String(active.num)] : '';

  // Save the team's letters a moment after they stop typing.
  useEffect(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void act('save', { letters }).catch(() => undefined), 1200);
    return () => window.clearTimeout(saveTimer.current);
  }, [letters, act]);

  const focus = (i: number) => {
    setCur(i);
    refs.current[i]?.focus();
  };
  const step = (from: number, delta: 1 | -1) => {
    const e = active;
    if (!e) return;
    const k = e.cells.indexOf(from) + delta;
    if (k >= 0 && k < e.cells.length) focus(e.cells[k]);
  };
  const type = (i: number, ch: string) => {
    const c = ch.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-1);
    setLetters((ls) => ls.map((x, j) => (j === i ? c : x)));
    setResult((r) => (r ? { ...r, wrong: null } : r));
    if (c) step(i, 1);
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !letters[i]) {
      e.preventDefault();
      step(i, -1);
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? w : -w;
      const want = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? 'across' : 'down';
      if (want !== dir) setDir(want);
      let j = i + d;
      while (j >= 0 && j < blocks.length && blocks[j]) j += d;
      if (j >= 0 && j < blocks.length) focus(j);
    }
  };
  const check = async () => {
    setBusy(true);
    try {
      const r = cool.feed(await act<Check>('check', { letters })) as Check;
      if (r.error === 'rate_limited') return;
      setResult(r);
      if (r.solved) window.setTimeout(complete, 900);
    } finally {
      setBusy(false);
    }
  };
  const wrong = new Set(result?.wrong ?? []);
  const list = (d: 'across' | 'down') =>
    entries
      .filter((e) => e.dir === d)
      .map((e) => (
        <li key={e.num} className={active?.num === e.num && active.dir === d ? s.clueOn : ''}>
          <button onClick={() => (setDir(d), focus(e.cells[0]))}>
            <b>{e.num}</b> {(d === 'across' ? view.across : view.down)[String(e.num)] || '—'}
          </button>
        </li>
      ));

  return (
    <div className={g.stack}>
      {result && (
        <div className={[g.banner, result.solved ? g.good : g.bad].join(' ')} role="status">
          {result.solved ? <CircleCheck /> : <CircleX />}
          <span>{result.solved ? <b>Solved!</b> : result.wrongCount != null ? <><b>{result.wrongCount}</b> square{result.wrongCount === 1 ? '' : 's'} aren’t right yet.</> : <b>Not quite.</b>}</span>
        </div>
      )}
      <div className={s.clueBar}>
        {active && (
          <b>
            {active.num}
            {active.dir === 'across' ? 'A' : 'D'}
          </b>
        )}{' '}
        {clue || 'Tap a square'}
      </div>
      <div className={s.grid} style={{ gridTemplateColumns: `repeat(${w}, 1fr)` }}>
        {blocks.map((b, i) =>
          b ? (
            <div key={i} className={s.block} />
          ) : (
            <label key={i} className={[s.cell, i === cur && s.cur, active?.cells.includes(i) && s.word, wrong.has(i) && s.wrong].filter(Boolean).join(' ')}>
              {numbers[i] != null && <span className={s.n}>{numbers[i]}</span>}
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={letters[i]}
                onChange={(e) => type(i, e.target.value)}
                onKeyDown={(e) => onKey(i, e)}
                onFocus={() => setCur(i)}
                onClick={() => i === cur && setDir((d) => (d === 'across' ? 'down' : 'across'))}
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label={`Square ${i + 1}`}
              />
            </label>
          ),
        )}
      </div>
      <div className={g.bar}>
        <span className={g.muted}>{cool.waiting ? <><Hourglass size={13} /> Next check in {cool.left}s</> : 'Tap a square twice to switch direction.'}</span>
        <Button variant="primary" onClick={check} loading={busy} disabled={cool.waiting || letters.every((l, i) => blocks[i] || !l)}>
          Check
        </Button>
      </div>
      <div className={s.clues}>
        <div>
          <h3>Across</h3>
          <ol>{list('across')}</ol>
        </div>
        <div>
          <h3>Down</h3>
          <ol>{list('down')}</ol>
        </div>
      </div>
    </div>
  );
}

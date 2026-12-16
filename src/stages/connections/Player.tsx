import { ArrowRight, PartyPopper, RotateCcw, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../ui';
import { shuffled } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import { LEVEL_COLORS, type ConnGroup, type ConnView } from './index';
import g from '../shared/games.module.css';
import s from './connections.module.css';

interface Guess extends ActResult {
  correct?: boolean;
  oneAway?: boolean;
  reset?: boolean;
  mistakesLeft?: number;
  group?: ConnGroup;
}

export default function ConnectionsPlayer({ view, act, complete }: PlayerStageProps<ConnView>) {
  const [found, setFound] = useState<ConnGroup[]>(view.found);
  const [words, setWords] = useState<string[]>(view.words);
  const [picked, setPicked] = useState<string[]>([]);
  const [left, setLeft] = useState(view.mistakesLeft);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  /**
   * Solved: the whole board stays up — with the last group just revealed —
   * until the player taps Continue, so they can read what that last category
   * actually was. (index.ts sets `holdsSolve` so the host waits for this.)
   */
  const [done, setDone] = useState(false);

  // A teammate may have moved the board on; take the server's word for it
  // (but never over the finished board).
  useEffect(() => {
    if (done) return;
    setFound(view.found);
    setWords(view.words);
    setLeft(view.mistakesLeft);
  }, [view, done]);

  const toggle = (w: string) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : p.length < 4 ? [...p, w] : p));
  const submit = async () => {
    setBusy(true);
    try {
      const r = await act<Guess>('guess', { words: picked });
      if (r.error === 'already_guessed') return setNote({ text: 'Already guessed that one.', tone: 'info' });
      if (!r.ok) return;
      if (r.correct && r.group) {
        setFound((f) => [...f, r.group!]);
        setWords((ws) => ws.filter((w) => !r.group!.words.includes(w)));
        setPicked([]);
        setNote(null);
        if (r.solved) setDone(true);
      } else if (r.reset) {
        setNote({ text: 'Out of mistakes — the board starts again.', tone: 'bad' });
        setFound([]);
        setWords(shuffled([...words, ...found.flatMap((x) => x.words)]));
        setLeft(view.mistakes);
        setPicked([]);
      } else {
        setShake((n) => n + 1);
        setLeft(r.mistakesLeft ?? left - 1);
        setNote({ text: r.oneAway ? 'One away…' : 'Not a group.', tone: 'bad' });
      }
    } finally {
      setBusy(false);
    }
  };

  const last = found[found.length - 1];
  return (
    <div className={g.stack}>
      <div className={s.board}>
        {found.map((grp) => (
          <div
            key={grp.name}
            className={[s.found, g.pop, done && grp === last && s.last].filter(Boolean).join(' ')}
            style={{ background: LEVEL_COLORS[grp.level] ?? LEVEL_COLORS[0] }}
          >
            <b>{grp.name}</b>
            <span>{grp.words.join(', ')}</span>
          </div>
        ))}
        {!done && (
          <div className={[s.grid, shake ? g.shake : ''].join(' ')} key={shake}>
            {words.map((w) => (
              <button key={w} className={[s.tile, picked.includes(w) && s.on, w.length > 9 && s.long].filter(Boolean).join(' ')} onClick={() => toggle(w)} aria-pressed={picked.includes(w)}>
                {w}
              </button>
            ))}
          </div>
        )}
      </div>
      {done ? (
        <>
          <div className={[g.banner, g.good].join(' ')} role="status">
            <PartyPopper />
            <span>
              <b>All four groups!</b> The last one was <b>{last?.name}</b>. Take a look, then carry on.
            </span>
          </div>
          <div className={s.actions}>
            <Button variant="primary" size="lg" iconRight={<ArrowRight />} onClick={complete} autoFocus>
              Continue
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className={s.mistakes}>
            Mistakes left:
            <span className={g.dots}>
              {Array.from({ length: view.mistakes }, (_, i) => (
                <span key={i} className={[g.dot, i < left && g.on].filter(Boolean).join(' ')} style={i < left ? { background: '#5a594e' } : undefined} />
              ))}
            </span>
          </div>
          {note && <div className={[g.banner, g[note.tone]].join(' ')}>{note.text}</div>}
          <div className={s.actions}>
            <Button icon={<Shuffle />} onClick={() => setWords(shuffled(words))}>
              Shuffle
            </Button>
            <Button icon={<RotateCcw />} onClick={() => setPicked([])} disabled={!picked.length}>
              Deselect all
            </Button>
            <Button variant="primary" onClick={submit} disabled={picked.length !== 4} loading={busy}>
              Submit
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

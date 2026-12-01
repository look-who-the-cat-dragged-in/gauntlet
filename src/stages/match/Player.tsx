import { CircleCheck, CircleX, Heart, Hourglass, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../ui';
import { useCooldown } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import { CardFace } from './Card';
import type { MatchView } from './index';
import g from '../shared/games.module.css';
import s from './match.module.css';

interface Result extends ActResult {
  right?: number;
  total?: number;
  marks?: Record<string, boolean> | null;
}

/** Tap a left card, then a right card, to pair them. Tap a pair to undo it. */
export default function MatchPlayer({ view, act, complete }: PlayerStageProps<MatchView>) {
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const cool = useCooldown();
  const takenBy = (rightId: string) => Object.entries(pairs).find(([, r]) => r === rightId)?.[0] ?? null;
  const done = view.left.every((l) => pairs[l.id]);

  const pickRight = (rid: string) => {
    if (!active) return;
    const next = { ...pairs };
    const prev = takenBy(rid);
    if (prev) delete next[prev];
    next[active] = rid;
    setPairs(next);
    // Jump to the next unpaired left card.
    setActive(view.left.find((l) => !next[l.id] && l.id !== active)?.id ?? null);
    setResult((r) => (r ? { ...r, marks: null } : r));
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = cool.feed(await act<Result>('submit', { pairs })) as Result;
      if (r.error === 'rate_limited') return;
      setResult(r);
      if (r.solved) window.setTimeout(complete, 1000);
    } finally {
      setBusy(false);
    }
  };
  const word = view.pairWord || 'pair';

  return (
    <div className={g.stack}>
      {result && (
        <div className={[g.banner, result.solved ? g.good : g.bad].join(' ')} role="status">
          {result.solved ? <CircleCheck /> : <CircleX />}
          <span>
            {result.solved ? (
              <b>Every {word} is perfect.</b>
            ) : (
              <>
                <b>
                  {result.right} of {result.total}
                </b>{' '}
                {word}s are right.{result.marks ? ' The wrong ones are marked.' : ' Which ones? That’s for you to work out.'}
              </>
            )}
          </span>
        </div>
      )}
      <div className={s.columns}>
        <div>
          <div className={s.colTitle}>{view.leftTitle}</div>
          <div className={s.col}>
            {view.left.map((l) => {
              const rid = pairs[l.id];
              const r = view.right.find((x) => x.id === rid);
              const mark = result?.marks?.[l.id];
              return (
                <div key={l.id} className={[s.leftCard, active === l.id && s.active, mark === true && s.right, mark === false && s.wrong].filter(Boolean).join(' ')}>
                  <button className={s.cardBtn} onClick={() => setActive(active === l.id ? null : l.id)} aria-pressed={active === l.id}>
                    <CardFace c={l} />
                  </button>
                  {r ? (
                    <span className={s.pairChip}>
                      <Heart className={s.heart} /> <CardFace c={r} small />
                      <button onClick={() => setPairs(({ [l.id]: _, ...rest }) => rest)} aria-label="Undo this pair">
                        <X />
                      </button>
                    </span>
                  ) : (
                    <span className={s.empty}>{active === l.id ? 'Now pick their match →' : 'Tap to choose'}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <div className={s.colTitle}>{view.rightTitle}</div>
          <div className={s.col}>
            {view.right.map((r) => {
              const by = takenBy(r.id);
              return (
                <button key={r.id} className={[s.rightCard, by && s.taken, active && s.ready].filter(Boolean).join(' ')} onClick={() => pickRight(r.id)} disabled={!active}>
                  <CardFace c={r} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className={g.bar}>
        <span className={g.muted}>
          {cool.waiting ? (
            <>
              <Hourglass size={13} /> Next try in {cool.left}s
            </>
          ) : (
            `${Object.keys(pairs).length} of ${view.left.length} matched`
          )}
        </span>
        <Button variant="primary" size="lg" disabled={!done || cool.waiting} loading={busy} onClick={submit}>
          Seal the deal
        </Button>
      </div>
    </div>
  );
}

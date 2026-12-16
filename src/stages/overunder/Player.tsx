import { ArrowDown, ArrowUp, CircleCheck, CircleX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button, Spinner } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { OUQuestion, OUView } from './index';
import g from '../shared/games.module.css';
import s from './overunder.module.css';

/** One item after the guess. `list` is there when the item has one (e.g. every ingredient). */
interface Revealed {
  name: string;
  count: number;
  note: string;
  list?: string[];
}
interface Reveal {
  a: Revealed;
  b?: Revealed;
  line?: number;
}
interface Guess extends ActResult {
  right?: boolean;
  streak?: number;
  reveal?: Reveal;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function OverUnderPlayer({ view, act, complete }: PlayerStageProps<OUView>) {
  const [q, setQ] = useState<OUQuestion | null>(view.question);
  const [streak, setStreak] = useState(view.streak);
  const [best, setBest] = useState(view.best);
  const [res, setRes] = useState<Guess | null>(null);
  const [busy, setBusy] = useState(false);

  const next = useCallback(async () => {
    setBusy(true);
    setRes(null);
    try {
      const r = await act<ActResult & { question?: OUQuestion }>('next');
      if (r.question) setQ(r.question);
    } finally {
      setBusy(false);
    }
  }, [act]);

  useEffect(() => {
    if (!view.question) void next();
    // Only on first open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guess = async (pick: string) => {
    if (busy || res) return;
    setBusy(true);
    try {
      const r = await act<Guess>('guess', { pick });
      if (!r.ok) return;
      setRes(r);
      setStreak(r.streak ?? 0);
      setBest((b) => Math.max(b, r.streak ?? 0));
      if (r.solved) window.setTimeout(complete, 1400);
    } finally {
      setBusy(false);
    }
  };

  const unit = view.unit || 'ingredients';
  return (
    <div className={g.stack}>
      <div className={s.streak}>
        <span className={g.dots}>
          {Array.from({ length: view.target }, (_, i) => (
            <span key={i} className={[g.dot, i < streak && g.on].filter(Boolean).join(' ')} />
          ))}
        </span>
        <span className={g.muted}>
          {streak} in a row · best {best}
        </span>
      </div>

      {!q ? (
        <div className={g.center}>
          <Spinner />
        </div>
      ) : view.mode === 'versus' && q.b ? (
        <>
          <p className={s.ask}>Which has more {unit}?</p>
          <div className={s.versus}>
            {(['a', 'b'] as const).map((k) => {
              const item = q[k]!;
              const rev = res?.reveal?.[k];
              return (
                <button key={k} className={[s.food, res && (res.right ? s.good : s.bad)].filter(Boolean).join(' ')} onClick={() => guess(k)} disabled={!!res || busy}>
                  {item.image?.path && <img src={mediaUrl(item.image.thumb ?? item.image.path)} alt="" />}
                  <b>{item.name}</b>
                  {rev && (
                    <span className={`${s.count} ${g.pop}`}>
                      {fmt(rev.count)} <small>{unit}</small>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className={`${s.single} ${g.card}`}>
          {q.a.image?.path && <img src={mediaUrl(q.a.image.thumb ?? q.a.image.path)} alt="" />}
          <h2 className={g.big}>{q.a.name}</h2>
          <p className={s.ask}>
            Over or under <b>{q.line != null ? fmt(q.line) : '?'}</b> {unit}?
          </p>
          {res?.reveal ? (
            <div className={`${s.count} ${g.pop}`}>
              {fmt(res.reveal.a.count)} <small>{unit}</small>
            </div>
          ) : (
            <div className={s.buttons}>
              <Button size="lg" variant="primary" icon={<ArrowUp />} onClick={() => guess('over')} disabled={busy}>
                Over
              </Button>
              <Button size="lg" variant="primary" icon={<ArrowDown />} onClick={() => guess('under')} disabled={busy}>
                Under
              </Button>
            </div>
          )}
        </div>
      )}

      {res && (
        <div className={[g.banner, res.right ? g.good : g.bad].join(' ')} role="status">
          {res.right ? <CircleCheck /> : <CircleX />}
          <span>
            <b>{res.right ? (res.solved ? 'That’s the streak!' : 'Right!') : 'Nope — streak reset.'}</b>{' '}
            {[res.reveal?.a, res.reveal?.b].filter(Boolean).map((x) => x!.note && <span key={x!.name}> {x!.note}</span>)}
          </span>
        </div>
      )}
      {res?.reveal && <FullLists items={[res.reveal.a, res.reveal.b]} unit={unit} />}
      {res && !res.solved && (
        <Button size="lg" onClick={next} loading={busy}>
          Next one
        </Button>
      )}
    </div>
  );
}

/**
 * "See all 34 ingredients" — the receipts. Collapsed by default so the
 * screen stays calm; opens to a wrapping list that never runs off a phone.
 * Renders nothing for items without a list (custom lists, older data).
 */
function FullLists({ items, unit }: { items: (Revealed | undefined)[]; unit: string }) {
  const withLists = items.filter((x): x is Revealed & { list: string[] } => !!x?.list?.length);
  if (!withLists.length) return null;
  return (
    <div className={s.lists}>
      {withLists.map((x) => (
        <details key={x.name} className={s.details}>
          <summary>
            See all {x.list.length} {unit} in {x.name}
          </summary>
          <ol className={s.list}>
            {x.list.map((ing, i) => (
              <li key={i}>{ing}</li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}

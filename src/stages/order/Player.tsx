import { ArrowDown, ArrowUp, CircleCheck, CircleX, ExternalLink, Hourglass } from 'lucide-react';
import { useEffect, useState } from 'react';
import { mediaUrl } from '../../lib/backend';
import { Button } from '../../ui';
import { useCooldown } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import type { OrderItem, OrderView } from './index';
import g from '../shared/games.module.css';
import s from './order.module.css';

interface Result extends ActResult {
  right?: number;
  total?: number;
  count?: number | null;
  marks?: boolean[] | null;
}

/**
 * Two ways to move things, both thumb-friendly: arrows on each card, or tap
 * one card then another to swap them. (No dragging — on a phone, dragging a
 * list fights with scrolling.)
 */
export default function OrderPlayer({ view, act, complete, stage }: PlayerStageProps<OrderView>) {
  const key = `gauntlet.order.${stage.id}`;
  const [items, setItems] = useState<OrderItem[]>(() => restore(key, view.items));
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const cool = useCooldown();

  // Remember their arrangement on this device between visits.
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(items.map((x) => x.id)));
    } catch {
      /* ignore */
    }
  }, [items, key]);

  const swap = (a: number, b: number) => {
    if (b < 0 || b >= items.length) return;
    const next = items.slice();
    [next[a], next[b]] = [next[b], next[a]];
    setItems(next);
    setResult((r) => (r ? { ...r, marks: null } : r));
  };
  const tap = (i: number) => {
    if (picked == null) setPicked(i);
    else {
      if (picked !== i) swap(picked, i);
      setPicked(null);
    }
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = cool.feed(await act<Result>('submit', { order: items.map((x) => x.id) })) as Result;
      if (r.error === 'rate_limited') return;
      setResult(r);
      if (r.solved) window.setTimeout(complete, 900);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={g.stack}>
      {view.link?.url && (
        <a className={s.link} href={view.link.url} target="_blank" rel="noreferrer">
          <ExternalLink /> {view.link.label || view.link.url}
        </a>
      )}
      {result && (
        <div className={[g.banner, result.solved ? g.good : g.bad].join(' ')} role="status">
          {result.solved ? <CircleCheck /> : <CircleX />}
          <span>
            {result.solved ? (
              <b>Perfect order.</b>
            ) : result.count != null ? (
              <>
                <b>
                  {result.count} of {result.total}
                </b>{' '}
                in the right spot{view.feedback === 'positions' ? ' — the right ones are marked.' : '.'}
              </>
            ) : (
              <b>Not quite.</b>
            )}
          </span>
        </div>
      )}
      <div className={s.end}>↑ {view.topLabel}</div>
      <ol className={s.list}>
        {items.map((it, i) => {
          const mark = result?.marks?.[i];
          return (
            <li key={it.id} className={[s.item, picked === i && s.picked, mark === true && s.right, mark === false && s.wrong].filter(Boolean).join(' ')}>
              <span className={s.pos}>{i + 1}</span>
              <button className={s.body} onClick={() => tap(i)} aria-pressed={picked === i} aria-label={`${it.label || `Item ${i + 1}`}${picked == null ? ': tap, then tap another to swap' : ''}`}>
                {it.image?.path && <img src={mediaUrl(it.image.thumb ?? it.image.path)} alt="" className={s.poster} loading="lazy" />}
                <span className={s.text}>
                  <span className={s.label}>{it.label}</span>
                  {it.sub && <span className={s.sub}>{it.sub}</span>}
                </span>
              </button>
              <span className={s.arrows}>
                <button onClick={() => swap(i, i - 1)} disabled={i === 0} aria-label="Move up">
                  <ArrowUp />
                </button>
                <button onClick={() => swap(i, i + 1)} disabled={i === items.length - 1} aria-label="Move down">
                  <ArrowDown />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className={s.end}>↓ {view.bottomLabel}</div>
      <div className={g.bar}>
        <span className={g.muted}>
          {cool.waiting ? (
            <>
              <Hourglass size={13} /> Next try in {cool.left}s
            </>
          ) : picked != null ? (
            'Now tap where it should go.'
          ) : (
            'Tap two cards to swap them, or use the arrows.'
          )}
        </span>
        <Button variant="primary" size="lg" loading={busy} disabled={cool.waiting} onClick={submit}>
          Lock in this order
        </Button>
      </div>
    </div>
  );
}

function restore(key: string, items: OrderItem[]): OrderItem[] {
  try {
    const ids = JSON.parse(sessionStorage.getItem(key) ?? 'null') as string[] | null;
    if (ids && ids.length === items.length && ids.every((id) => items.some((x) => x.id === id))) return ids.map((id) => items.find((x) => x.id === id)!);
  } catch {
    /* ignore */
  }
  return items;
}

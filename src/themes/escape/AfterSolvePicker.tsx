import { ArrowRight, CircleCheck } from 'lucide-react';
import { artState, lookOf } from './layout';
import { ObjectArt, objectInfo, removedText } from './objects';
import type { AfterSolve, ObjectKind } from './types';
import s from './escape.module.css';

/** The three choices, in the order they're offered. */
export const AFTER_SOLVE_OPTIONS: { value: AfterSolve; title: string; blurb: (kind: ObjectKind) => string }[] = [
  { value: 'stay', title: 'Leave in plain sight', blurb: () => 'It stays where it is, with a tick on it.' },
  { value: 'open', title: 'Open', blurb: (kind) => objectInfo(kind).opened },
  {
    value: 'remove',
    title: 'Remove',
    // A small one for whoever reads closely: the plant needs looking after.
    blurb: (kind) => (kind === 'plant' ? `${removedText(kind)} (Somebody had better water it.)` : removedText(kind)),
  },
];

/**
 * Control panel: what an object does once its challenge is solved, with a
 * before → after picture of the pick so there's no guessing how it'll look.
 */
export function AfterSolvePicker({ kind, value, onChange }: { kind: ObjectKind; value: AfterSolve; onChange: (next: AfterSolve) => void }) {
  const picked = AFTER_SOLVE_OPTIONS.find((o) => o.value === value) ?? AFTER_SOLVE_OPTIONS[0];
  const look = lookOf(true, value);
  return (
    <div className={s.afterSolve}>
      <div className={s.afterGrid} role="radiogroup" aria-label="When it’s solved">
        {AFTER_SOLVE_OPTIONS.map((o) => {
          const on = o.value === value;
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} className={[s.afterOpt, on && s.on].filter(Boolean).join(' ')} onClick={() => onChange(o.value)}>
              <span className={s.afterOptArt}>
                <ObjectArt kind={kind} state={artState(lookOf(true, o.value))} ghost={o.value === 'remove'} />
              </span>
              <b>{o.title}</b>
            </button>
          );
        })}
      </div>
      <div className={s.beforeAfter} aria-live="polite">
        <figure>
          <span className={s.baArt}>
            <ObjectArt kind={kind} />
          </span>
          <figcaption>Before</figcaption>
        </figure>
        <ArrowRight className={s.baArrow} aria-hidden />
        <figure>
          <span className={s.baArt}>
            <ObjectArt kind={kind} state={artState(look)} ghost={look === 'removed'} />
            {look !== 'removed' && (
              <span className={s.baCheck}>
                <CircleCheck />
              </span>
            )}
          </span>
          <figcaption>After</figcaption>
        </figure>
        <p>
          <b>{picked.title}.</b> {picked.blurb(kind)}
        </p>
      </div>
    </div>
  );
}

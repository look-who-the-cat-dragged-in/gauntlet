import { Check, Clock3, Hand, UserRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { usePageVisible } from '../../lib/hooks';
import type { ActResult, PlayerStageProps } from '../types';
import { useServerClock } from './clock';
import type { SyncView } from './index';
import s from './sync.module.css';

interface SyncResult extends ActResult {
  state?: SyncView;
  waiting?: boolean;
  round?: boolean;
  spread?: number;
}

/** How often to ask the server who's here and whether a round was judged. */
const POLL_MS = 700;

/**
 * Both players press their own button at the same moment. This device's clock
 * is lined up with the server's, so a press is reported as *when* it happened
 * (in server time), not when the request arrived — phone signal doesn't matter.
 */
export default function SyncPlayer({ view, act, complete, preview }: PlayerStageProps<SyncView>) {
  const clock = useServerClock();
  const visible = usePageVisible();
  const [state, setState] = useState<SyncView>(view);
  const [pressedAt, setPressedAt] = useState<number | null>(null);
  const [flash, setFlash] = useState<'ok' | 'miss' | null>(null);
  const seqRef = useRef(view.seq);
  const doneRef = useRef(false);

  const adopt = useCallback(
    (next: SyncView | undefined, solved?: boolean) => {
      if (!next) return;
      setState(next);
      if (next.seq !== seqRef.current) {
        // A round was judged (maybe by the teammate's press): show the verdict.
        seqRef.current = next.seq;
        setPressedAt(null);
        setFlash(next.last?.ok ? 'ok' : 'miss');
        window.setTimeout(() => setFlash(null), 900);
      }
      if (!next.members.find((m) => m.me)?.pressed) setPressedAt((p) => (p && Date.now() - p > next.windowMs ? null : p));
      if (solved && !doneRef.current) {
        doneRef.current = true;
        window.setTimeout(complete, 1100);
      }
    },
    [complete],
  );

  // Keep presence and results fresh while the page is visible.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await act<SyncResult>('status');
        if (alive) adopt(r.state, r.solved);
      } catch {
        /* the next tick will try again */
      }
    };
    const id = window.setInterval(tick, POLL_MS);
    void tick();
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [act, adopt, visible]);

  const press = async (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isTrusted || doneRef.current || !clock.ready) return;
    e.preventDefault();
    // event.timeStamp is when the finger landed, before any rendering lag.
    const t = Math.round(clock.toServer(e.timeStamp));
    setPressedAt(Date.now());
    navigator.vibrate?.(12);
    try {
      const r = await act<SyncResult>('press', { t, rtt: Math.round(clock.rtt) });
      if (r.state) adopt(r.state, r.solved);
      if (!r.ok && r.error === 'bad_time') clock.resync();
    } catch {
      setPressedAt(null);
    }
  };

  const me = state.members.find((m) => m.me);
  const others = state.members.filter((m) => !m.me);
  const everyoneHere = others.every((m) => m.here);
  const waitingFor = others.filter((m) => !m.pressed).map((m) => m.name);
  const mineIn = !!me?.pressed || pressedAt != null;
  const last = state.last;

  return (
    <div className={s.root}>
      <div className={s.members} aria-label="Who's here">
        {state.members.map((m) => (
          <div key={m.id} className={[s.member, m.here && s.here, m.pressed && s.pressed].filter(Boolean).join(' ')}>
            <span className={s.memberIcon}>{m.pressed ? <Hand /> : m.here ? <Check /> : <UserRound />}</span>
            <span className={s.memberName}>{m.me ? 'You' : m.name}</span>
            <span className={s.memberState}>{m.pressed ? 'pressed' : m.here ? 'here' : 'not here'}</span>
          </div>
        ))}
      </div>

      {others.length > 0 && !everyoneHere && (
        <p className={s.note}>
          <Clock3 /> {others.filter((m) => !m.here).map((m) => m.name).join(' & ')} {others.filter((m) => !m.here).length === 1 ? 'needs' : 'need'} to open this challenge too.
        </p>
      )}
      {others.length === 0 && (
        <p className={s.note}>
          <UserRound /> {preview ? 'Preview is a team of one, so a single press counts.' : 'You’re a team of one, so a single press counts.'}
        </p>
      )}

      <div className={s.stage}>
        <button
          className={[s.button, mineIn && s.armed, flash && s[flash]].filter(Boolean).join(' ')}
          onPointerDown={press}
          onKeyDown={(e) => e.preventDefault()}
          disabled={!clock.ready || doneRef.current}
          aria-label={state.label}
        >
          <span>{clock.ready ? state.label : 'Syncing clocks…'}</span>
        </button>
      </div>

      <div className={s.status} role="status" aria-live="polite">
        {mineIn && waitingFor.length > 0 ? (
          <>Waiting for {waitingFor.join(' & ')}…</>
        ) : last ? (
          <Verdict last={last} tolerance={state.toleranceMs} />
        ) : (
          <>Count it down together. Press on zero.</>
        )}
      </div>

      <div className={s.meta}>
        <span>
          Within <b>{state.toleranceMs} ms</b>
        </span>
        {state.rounds > 1 && (
          <span className={s.dots} aria-label={`${state.streak} of ${state.rounds} in a row`}>
            {Array.from({ length: state.rounds }, (_, i) => (
              <i key={i} className={i < state.streak ? s.lit : undefined} />
            ))}
          </span>
        )}
        {clock.ready && <span className={s.dim}>clock ±{Math.max(1, Math.round(clock.rtt / 2))} ms</span>}
      </div>
    </div>
  );
}

function Verdict({ last, tolerance }: { last: NonNullable<SyncView['last']>; tolerance: number }) {
  const first = last.order[0]?.name;
  if (last.ok && last.spread === 0 && last.order.length > 1) return <b className={s.good}>0 ms. Hive mind. 🦆🦆</b>;
  if (last.ok) return <b className={s.good}>In sync — {last.spread} ms apart.</b>;
  const by = last.spread - tolerance;
  return (
    <span className={s.bad}>
      Off by <b>{last.spread} ms</b>
      {last.order.length > 1 && first ? ` — ${first} was early` : ''}. {by < 40 ? 'So close.' : by < 200 ? 'Again.' : 'Were you even trying?'}
    </span>
  );
}

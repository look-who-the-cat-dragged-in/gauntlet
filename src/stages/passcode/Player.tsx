import { CornerDownLeft, Delete } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtClock, fmtDuration, fmtInt } from '../../lib/format';
import { useNow } from '../../lib/hooks';
import { shouldIgnoreKey } from '../../lib/keys';
import { Button, ConfirmDialog } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { PasscodeState, PasscodeView } from './index';
import s from './passcode.module.css';

interface Result extends ActResult {
  state?: PasscodeState;
  correct?: boolean;
}

export default function PasscodePlayer({ view, act, complete }: PlayerStageProps<PasscodeView>) {
  const [st, setSt] = useState<PasscodeState>(view);
  const [offset, setOffset] = useState(() => view.serverNow - Date.now());
  const [code, setCodeState] = useState('');
  const codeRef = useRef('');
  const setCode = useCallback((v: string) => {
    codeRef.current = v;
    setCodeState(v);
  }, []);
  const [flash, setFlash] = useState<'wrong' | 'right' | null>(null);
  const [shake, setShake] = useState(0);
  const [status, setStatus] = useState<{ text: string; tone?: 'bad' | 'warn' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [lastRound, setLastRound] = useState<{ attempts: number } | null>(null);
  const now = useNow(250);
  const syncing = useRef(false);

  useEffect(() => {
    setSt(view);
    setOffset(view.serverNow - Date.now());
  }, [view]);

  const apply = useCallback((next?: PasscodeState) => {
    if (!next) return;
    setSt(next);
    setOffset(next.serverNow - Date.now());
  }, []);

  const serverNow = now + offset;
  const remaining = st.active && st.expiresAt ? Math.max(0, (st.expiresAt - serverNow) / 1000) : 0;
  const digits = st.digits ?? 0;
  const waiting = waitUntil > now;

  // When the clock runs out, ask the server for the new state.
  useEffect(() => {
    if (!st.active || remaining > 0 || syncing.current) return;
    syncing.current = true;
    const attempts = st.attempts;
    act<Result>('status')
      .then((r) => {
        apply(r.state);
        setCode('');
        setLastRound({ attempts });
        setStatus({ text: st.mode === 'fixed' ? 'Time’s up — the code has changed.' : 'Time’s up. Pick a lock to try again.', tone: 'bad' });
      })
      .finally(() => {
        syncing.current = false;
      });
  }, [remaining, st.active, st.mode, st.attempts, act, apply]);

  const submit = useCallback(
    async (value: string) => {
      if (busy) return;
      setBusy(true);
      try {
        const r = await act<Result>('guess', { code: value });
        if (r.state) apply(r.state);
        if (r.solved) {
          setFlash('right');
          setStatus({ text: 'Unlocked.' });
          window.setTimeout(complete, 800);
          return;
        }
        if (r.error === 'rate_limited') {
          setWaitUntil(Date.now() + (r.retryAfter ?? 10) * 1000);
          setStatus({ text: `Slow down — the lock is cooling off.`, tone: 'warn' });
          setCode('');
          return;
        }
        if (r.error === 'no_round') {
          setStatus({ text: 'That round ended. Pick a lock.', tone: 'bad' });
          setCode('');
          return;
        }
        setFlash('wrong');
        setShake((n) => n + 1);
        setStatus(null);
        window.setTimeout(() => {
          setFlash(null);
          setCode('');
        }, 260);
      } catch {
        setStatus({ text: 'Couldn’t reach the server.', tone: 'bad' });
        setCode('');
      } finally {
        setBusy(false);
      }
    },
    [act, apply, busy, complete],
  );

  const press = useCallback(
    (key: string) => {
      if (!st.active || busy || waiting || flash) return;
      if (key === 'back') return setCode(codeRef.current.slice(0, -1));
      if (key === 'enter') return code.length === digits ? void submit(code) : undefined;
      if (!/^\d$/.test(key)) return;
      // Read the latest value from a ref: key presses can outpace renders.
      const current = codeRef.current;
      if (current.length >= digits) return;
      const next = current + key;
      codeRef.current = next;
      setStatus(null);
      setCode(next);
      if (next.length === digits) void submit(next);
    },
    [st.active, busy, waiting, flash, code, digits, submit],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreKey(e)) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter') press('enter');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const choose = async (tier: number) => {
    setBusy(true);
    try {
      const r = await act<Result>('choose', { tier });
      apply(r.state);
      setCode('');
      setStatus(null);
      setLastRound(null);
    } finally {
      setBusy(false);
    }
  };

  if (st.mode === 'choice' && !st.active) {
    return (
      <div className={s.wrap}>
        {lastRound && (
          <div className={s.expired}>
            Time ran out after {fmtInt(lastRound.attempts)} guess{lastRound.attempts === 1 ? '' : 'es'}. A brand-new code is waiting.
          </div>
        )}
        <div className={s.tiers}>
          {st.tiers.map((t, i) => (
            <button key={i} className={s.tier} onClick={() => choose(i)} disabled={busy}>
              <span className={s.tierDigits}>
                {t.digits}
                <small>digit{t.digits === 1 ? '' : 's'}</small>
              </span>
              <span className={s.tierTime}>
                <b>{fmtDuration(t.seconds)}</b> on the clock
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={s.wrap}>
      <div className={s.timer}>
        <span className={s.timerLabel}>{st.mode === 'fixed' ? 'Code changes in' : 'Time left'}</span>
        <span className={[s.timerValue, remaining < 60 && s.low].filter(Boolean).join(' ')} role="timer">
          {fmtClock(remaining)}
        </span>
      </div>

      <div
        key={shake}
        className={[s.slots, flash === 'wrong' && s.wrong, flash === 'right' && s.right, shake > 0 && flash === 'wrong' && s.shake].filter(Boolean).join(' ')}
        aria-label={`${code.length} of ${digits} digits entered`}
      >
        {Array.from({ length: digits }, (_, i) => (
          <div key={i} className={[s.slot, i < code.length && s.filled, i === code.length && !flash && s.cursor].filter(Boolean).join(' ')}>
            {code[i] ?? ''}
          </div>
        ))}
      </div>

      <div className={[s.status, status?.tone && s[status.tone]].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {waiting ? `Slow down — try again in ${Math.ceil((waitUntil - now) / 1000)}s.` : status?.text}
      </div>

      <div className={s.keypad} role="group" aria-label="Keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button key={k} className={s.key} onClick={() => press(k)} aria-disabled={waiting || busy || undefined}>
            {k}
          </button>
        ))}
        <button className={s.key} onClick={() => press('back')} aria-label="Delete">
          <Delete />
        </button>
        <button className={s.key} onClick={() => press('0')} aria-disabled={waiting || busy || undefined}>
          0
        </button>
        <button className={s.key} onClick={() => press('enter')} aria-label="Enter">
          <CornerDownLeft />
        </button>
      </div>

      <div className={s.meta}>
        <span>
          Guesses this round <b>{fmtInt(st.attempts)}</b>
        </span>
        <span>
          Combinations <b>{fmtInt(10 ** digits)}</b>
        </span>
      </div>

      {st.mode === 'choice' && (
        <>
          <Button variant="ghost" size="sm" onClick={() => setConfirmSwitch(true)}>
            Pick a different lock
          </Button>
          <ConfirmDialog
            open={confirmSwitch}
            onOpenChange={setConfirmSwitch}
            tone="neutral"
            title="Abandon this lock?"
            body="Your current code and its timer will be thrown away."
            confirmLabel="Choose again"
            onConfirm={async () => {
              setSt({ ...st, active: false });
              setCode('');
            }}
          />
        </>
      )}
    </div>
  );
}

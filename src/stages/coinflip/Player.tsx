import { useEffect, useRef, useState } from 'react';
import { shouldIgnoreKey } from '../../lib/keys';
import { Button } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { CoinView } from './index';
import s from './coin.module.css';

interface FlipResult extends ActResult {
  result?: 'H' | 'T';
  correct?: boolean;
  streak?: number;
  retryAfterMs?: number;
}

const FLIP_MS = 900;

export default function CoinPlayer({ view, act, complete }: PlayerStageProps<CoinView>) {
  const [streak, setStreak] = useState(view.streak ?? 0);
  const [rotation, setRotation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ call: 'H' | 'T'; result: 'H' | 'T'; correct: boolean } | null>(null);
  const [broke, setBroke] = useState(0);
  const coolUntil = useRef(0);
  const target = view.target;

  useEffect(() => setStreak(view.streak ?? 0), [view.streak]);

  const flip = async (call: 'H' | 'T') => {
    if (busy) return;
    const wait = coolUntil.current - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    setBusy(true);
    setLast(null);
    try {
      const r = await act<FlipResult>('flip', { call });
      if (!r.ok && r.error === 'too_fast') {
        coolUntil.current = Date.now() + (r.retryAfterMs ?? 300);
        return;
      }
      if (!r.ok || !r.result) return;
      // Spin several full turns and land on the server's result.
      setRotation((rot) => {
        const base = rot + 360 * 5;
        const landing = r.result === 'H' ? 0 : 180;
        return base - (base % 360) + landing;
      });
      await new Promise((res) => setTimeout(res, FLIP_MS));
      setLast({ call, result: r.result, correct: !!r.correct });
      if (!r.correct && streak > 0) setBroke((n) => n + 1);
      setStreak(r.streak ?? 0);
      coolUntil.current = Date.now() + Math.max(0, view.minIntervalMs - FLIP_MS);
      if (r.solved) window.setTimeout(complete, 700);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreKey(e) || e.repeat) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'ArrowLeft') void flip('H');
      if (e.key === 't' || e.key === 'T' || e.key === 'ArrowRight') void flip('T');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className={s.wrap}>
      <div className={s.scene} aria-hidden>
        <div className={s.coin} style={{ transform: `rotateY(${rotation}deg)` }}>
          <div className={s.face}>
            <div>
              H<span>HEADS</span>
            </div>
          </div>
          <div className={`${s.face} ${s.tails}`}>
            <div>
              T<span>TAILS</span>
            </div>
          </div>
        </div>
      </div>

      <div className={[s.result, last ? (last.correct ? s.hit : s.miss) : ''].join(' ')} role="status" aria-live="polite">
        {last && (last.correct ? `${last.result === 'H' ? 'Heads' : 'Tails'}. Called it.` : `${last.result === 'H' ? 'Heads' : 'Tails'}. Streak broken.`)}
      </div>

      <div className={s.calls}>
        <Button className={s.call} variant="secondary" size="lg" disabled={busy} onClick={() => flip('H')}>
          Heads
        </Button>
        <Button className={s.call} variant="secondary" size="lg" disabled={busy} onClick={() => flip('T')}>
          Tails
        </Button>
      </div>

      <div key={broke} className={[s.meter, broke > 0 && s.broken].filter(Boolean).join(' ')}>
        <div className={s.meterHead}>
          <span>Your streak{view.best > 0 ? ` · team best ${Math.max(view.best, streak)}` : ''}</span>
          <span>
            <b>{streak}</b> / {target}
          </span>
        </div>
        {target <= 30 ? (
          <div className={s.pips}>
            {Array.from({ length: target }, (_, i) => (
              <div key={i} className={[s.pip, i < streak && s.on].filter(Boolean).join(' ')} />
            ))}
          </div>
        ) : (
          <div className={s.bar}>
            <div className={s.barFill} style={{ width: `${Math.min(100, (streak / target) * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

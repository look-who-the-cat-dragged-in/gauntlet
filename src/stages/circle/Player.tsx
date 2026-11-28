import { Hourglass } from 'lucide-react';
import { useState } from 'react';
import type { ActResult, PlayerStageProps } from '../types';
import type { CircleView } from './index';
import { Pad, type Point } from './Pad';
import { REASON_COPY, verdict, type CircleReason, type CircleScore } from './score';
import s from './circle.module.css';

interface SubmitResult extends ActResult {
  score?: number;
  reason?: CircleReason | null;
  best?: number;
}

export default function CirclePlayer({ view, act, complete }: PlayerStageProps<CircleView>) {
  const [live, setLive] = useState<CircleScore | null>(null);
  const [result, setResult] = useState<{ score: number; reason: CircleReason | null } | null>(null);
  const [best, setBest] = useState(view.best ?? 0);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [done, setDone] = useState(false);

  const submit = async (points: Point[]) => {
    if (points.length < 3) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await act<SubmitResult>('submit', { points });
      if (r.error === 'rate_limited') {
        setWait(r.retryAfter ?? 10);
        window.setTimeout(() => setWait(0), (r.retryAfter ?? 10) * 1000);
        return;
      }
      setResult({ score: Number(r.score ?? 0), reason: r.reason ?? null });
      if (r.best != null) setBest(Number(r.best));
      if (r.solved) {
        setDone(true);
        window.setTimeout(complete, 1400);
      }
    } finally {
      setBusy(false);
    }
  };

  const shown = result ?? (live && live.reason == null ? { score: live.score, reason: null } : null);

  return (
    <div className={s.root}>
      <div className={s.readout} aria-live="polite">
        {shown?.reason ? (
          <span className={s.reason}>{REASON_COPY[shown.reason]}</span>
        ) : shown ? (
          <>
            <span className={[s.score, result && shown.score >= view.targetScore && s.hit].filter(Boolean).join(' ')}>{shown.score.toFixed(1)}%</span>
            {result && <span className={s.verdict}>{verdict(shown.score)}</span>}
          </>
        ) : (
          <span className={s.hint}>Draw a circle in one stroke.</span>
        )}
      </div>
      <Pad onStroke={submit} onLive={(x) => !busy && setLive(x)} disabled={busy || wait > 0 || done} />
      <div className={s.meta}>
        <span>
          Target <b>{view.targetScore}%</b>
        </span>
        <span>
          Best <b>{best.toFixed(1)}%</b>
        </span>
        {wait > 0 && (
          <span className={s.wait}>
            <Hourglass /> Breather — try again in {wait}s
          </span>
        )}
      </div>
    </div>
  );
}

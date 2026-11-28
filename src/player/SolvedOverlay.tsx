import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { fmtDuration } from '../lib/format';
import { Button } from '../ui';
import s from './player.module.css';

export function SolvedOverlay({ seconds, onContinue, preview, toBoard = false }: { seconds: number | null; onContinue: () => void; preview: boolean; toBoard?: boolean }) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => btn.current?.focus(), 900);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className={s.solved} role="dialog" aria-modal="true" aria-label="Stage solved">
      <div className={s.solvedInner}>
        <svg className={s.ring} viewBox="0 0 104 104" aria-hidden>
          <circle cx="52" cy="52" r="48" />
          <path d="M33 53.5l13 13 25-27" />
        </svg>
        <h2 className={s.solvedTitle}>Solved.</h2>
        {seconds != null && (
          <p className={s.solvedMeta}>
            Cracked in <b>{fmtDuration(seconds)}</b>
          </p>
        )}
        <div className={s.solvedActions}>
          <Button ref={btn} variant="primary" size="lg" iconRight={<ArrowRight />} onClick={onContinue}>
            {preview ? 'Finish preview' : toBoard ? 'Back to the board' : 'Next stage'}
          </Button>
        </div>
      </div>
    </div>
  );
}

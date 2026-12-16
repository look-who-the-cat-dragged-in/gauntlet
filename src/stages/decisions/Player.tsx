import { Play, RotateCcw, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../../themes/avatar/Avatar';
import { Button } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { DecisionsView, Meter, PublicCard } from './index';
import g from '../shared/games.module.css';
import s from './decisions.module.css';

interface Step extends ActResult {
  reply?: string;
  deltas?: Record<string, number>;
  meters?: Record<string, number>;
  card?: PublicCard | null;
  i?: number;
  over?: boolean;
  won?: boolean;
  zero?: string | null;
}

export default function DecisionsPlayer({ view, act, complete }: PlayerStageProps<DecisionsView>) {
  const [meters, setMeters] = useState<Record<string, number> | null>(view.run?.meters ?? null);
  const [card, setCard] = useState<PublicCard | null>(view.run?.card ?? null);
  const [i, setI] = useState(view.run?.i ?? 0);
  const [after, setAfter] = useState<Step | null>(null);
  const [pending, setPending] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const goal = view.meters.find((m) => m.id === view.goal.meter);

  const start = async () => {
    setBusy(true);
    try {
      const r = await act<Step>('start');
      if (!r.ok) return;
      setMeters(r.meters ?? null);
      setCard(r.card ?? null);
      setI(0);
      setAfter(null);
    } finally {
      setBusy(false);
    }
  };
  const choose = async (k: number) => {
    setBusy(true);
    try {
      const r = await act<Step>('choose', { choice: k });
      if (!r.ok) return;
      setMeters(r.meters ?? meters);
      setAfter(r);
      setPending(r);
      if (r.solved) window.setTimeout(complete, 2200);
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    if (pending?.card) {
      setCard(pending.card);
      setI(pending.i ?? i + 1);
    }
    setAfter(null);
    setPending(null);
  };

  const zeroMeter = after?.zero ? view.meters.find((m) => m.id === after.zero) : null;
  return (
    <div className={g.stack}>
      {meters && (
        <div className={s.meters}>
          {view.meters.map((m) => (
            <MeterGauge
              key={m.id}
              meter={m}
              value={meters[m.id] ?? 0}
              delta={after?.deltas?.[m.id]}
              target={m.id === view.goal.meter ? view.goal.target : null}
              danger={view.failAtZero}
            />
          ))}
        </div>
      )}

      {!meters || (!card && !after) ? (
        <div className={`${g.card} ${g.center}`}>
          <p className={g.big}>Ready to run the place?</p>
          <p className={g.muted}>
            {view.rounds} decisions. Finish with {goal?.emoji} {goal?.label} at {view.goal.target}+{view.failAtZero ? ', and don’t let anything hit zero' : ''}.
          </p>
          <Button variant="primary" size="lg" icon={<Play />} onClick={start} loading={busy}>
            {view.runs ? 'Try again' : 'Start'}
          </Button>
        </div>
      ) : after ? (
        <div className={`${g.card} ${g.center} ${g.pop}`}>
          {after.reply && <p className={s.reply}>{after.reply}</p>}
          {after.over ? (
            after.won ? (
              <>
                <Trophy className={s.trophy} />
                <p className={g.big}>You made it.</p>
              </>
            ) : (
              <>
                <p className={g.big}>{zeroMeter ? `${zeroMeter.emoji} ${zeroMeter.label} hit zero.` : `${goal?.label} ended at ${Math.round(after.meters?.[view.goal.meter] ?? 0)}.`}</p>
                <p className={g.muted}>That’s the run. Shake it off.</p>
                <Button variant="primary" icon={<RotateCcw />} onClick={start} loading={busy}>
                  New run
                </Button>
              </>
            )
          ) : (
            <Button variant="primary" onClick={next}>
              Next
            </Button>
          )}
        </div>
      ) : card ? (
        <div className={`${g.card} ${s.card} ${g.pop}`} key={i}>
          <div className={s.counter}>
            {i + 1} / {view.rounds}
          </div>
          <div className={s.who}>
            {card.look ? <Avatar look={card.look} size={72} pose="wave" /> : <span className={s.bigEmoji}>{card.emoji || '🙋'}</span>}
            <b>{card.who}</b>
          </div>
          <p className={s.text}>{card.text}</p>
          <div className={s.choices}>
            {card.choices.map((c, k) => (
              <Button key={k} size="lg" wrap onClick={() => choose(k)} disabled={busy}>
                {c}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Meters run 0–100 on the server; anything outside is clamped for drawing. */
const pct = (n: number) => `${Math.max(0, Math.min(100, n))}%`;

/**
 * One meter. Every meter is drawn on the same 0–100 scale, so the bars are
 * proportional to each other AND to the goal: the meter that has to end high
 * carries a line at its target (with the number beside it), and turns green
 * once the fill reaches it. The value is printed under each bar so nobody
 * has to eyeball a few pixels.
 */
function MeterGauge({ meter, value, delta, target, danger }: { meter: Meter; value: number; delta?: number; target: number | null; danger: boolean }) {
  const v = Math.round(value);
  const reached = target != null && value >= target;
  const low = danger && value < 20;
  const fill = reached ? 'var(--success)' : low ? 'var(--danger)' : undefined;
  return (
    <div
      className={[s.meter, target != null && s.goal].filter(Boolean).join(' ')}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={target != null ? `${meter.label}: ${v} of the ${target} needed` : `${meter.label}: ${v}`}
    >
      <span className={s.emoji} aria-hidden>
        {meter.emoji}
      </span>
      <span className={s.gauge} aria-hidden>
        <span className={s.track}>
          <span className={s.fill} style={{ height: pct(value), background: fill }} />
        </span>
        {target != null && (
          <span className={[s.goalLine, reached && s.goalMet].filter(Boolean).join(' ')} style={{ bottom: pct(target) }}>
            <span className={s.goalTag}>{target}</span>
          </span>
        )}
      </span>
      <span className={s.value}>
        {v}
        {target != null && <small>/{target}</small>}
      </span>
      <span className={s.mlabel}>{meter.label}</span>
      {delta ? <span className={[s.delta, delta > 0 ? s.up : s.down].join(' ')}>{delta > 0 ? `+${Math.round(delta)}` : Math.round(delta)}</span> : null}
    </div>
  );
}

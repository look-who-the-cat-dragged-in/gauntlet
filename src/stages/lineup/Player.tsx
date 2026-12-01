import { CircleCheck, CircleX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { hash31 } from '../../lib/prng';
import { Avatar, type Pose } from '../../themes/avatar/Avatar';
import { randomLook } from '../../themes/avatar/look';
import { Markdown, Spinner } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { LineupView } from './index';
import g from '../shared/games.module.css';
import s from './lineup.module.css';

interface Accuse extends ActResult {
  right?: boolean;
  was?: number;
  streak?: number;
  lineup?: { seed: number; culprit: number };
}

/**
 * Who does what, when: a pure function of the lineup's seed, the round and
 * the clock — so everyone fidgets, and the culprit scratches now and then.
 * Later rounds: rarer, shorter scratches and more fidgeting decoys.
 */
function poseAt(seed: number, i: number, culprit: number, round: number, ms: number): Pose {
  if (i === culprit) {
    const every = 2200 + round * 900;
    const len = Math.max(350, 900 - round * 120);
    const phase = (ms + (hash31(seed + 3) % every)) % every;
    if (phase < len) return 'scratch';
  }
  const every = 3000 + (hash31(seed + i * 13) % 4000) - round * 250;
  const phase = (ms + (hash31(seed + i * 7) % every)) % every;
  return phase < 500 + round * 60 && hash31(seed + i) % 3 !== 0 ? 'wave' : 'idle';
}

export default function LineupPlayer({ view, act, complete }: PlayerStageProps<LineupView>) {
  const [lineup, setLineup] = useState(view.lineup);
  const [streak, setStreak] = useState(view.streak);
  const [res, setRes] = useState<Accuse | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!lineup) void act<Accuse>('start').then((r) => r.lineup && setLineup(r.lineup));
  }, [lineup, act]);
  useEffect(() => {
    const start = performance.now();
    const t = window.setInterval(() => setNow(performance.now() - start), 80);
    return () => window.clearInterval(t);
  }, [lineup?.seed]);

  const people = useMemo(() => {
    if (!lineup) return [];
    const cast = view.people ?? [];
    return Array.from({ length: view.size }, (_, i) => {
      if (cast.length) {
        const p = cast[(hash31(lineup.seed + i * 31) + i) % cast.length];
        return { name: p.name, look: p.look };
      }
      return { name: '', look: randomLook(lineup.seed + i * 977) };
    });
  }, [lineup, view.people, view.size]);

  const accuse = async (i: number) => {
    if (busy || res) return;
    setBusy(true);
    try {
      const r = await act<Accuse>('accuse', { index: i });
      if (!r.ok) return;
      setRes(r);
      setStreak(r.streak ?? 0);
      window.setTimeout(() => {
        setRes(null);
        if (r.solved) complete();
        else if (r.lineup) setLineup(r.lineup);
      }, 1500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={g.stack}>
      {view.prompt && <Markdown text={view.prompt} />}
      <div className={g.bar}>
        <span className={g.dots}>
          {Array.from({ length: view.rounds }, (_, i) => (
            <span key={i} className={[g.dot, i < streak && g.on].filter(Boolean).join(' ')} />
          ))}
        </span>
        <span className={g.muted}>{streak} in a row — wrong guesses reset it</span>
      </div>
      {!lineup ? (
        <div className={g.center}>
          <Spinner />
        </div>
      ) : (
        <div className={s.row} key={lineup.seed}>
          {people.map((p, i) => {
            const pose = res ? (i === res.was ? 'scratch' : 'idle') : poseAt(lineup.seed, i, lineup.culprit, streak, now);
            return (
              <button key={i} className={[s.suspect, res && i === res.was && s.culprit].filter(Boolean).join(' ')} onClick={() => accuse(i)} disabled={!!res} aria-label={`Suspect ${i + 1}${p.name ? `, ${p.name}` : ''}`}>
                <span className={s.sway} style={{ animationDelay: `${(hash31(lineup.seed + i) % 1500) / 1000}s` }}>
                  <Avatar look={p.look} size={70} pose={pose} />
                </span>
                <span className={s.num}>{p.name || `#${i + 1}`}</span>
              </button>
            );
          })}
        </div>
      )}
      {res && (
        <div className={[g.banner, res.right ? g.good : g.bad].join(' ')} role="status">
          {res.right ? <CircleCheck /> : <CircleX />}
          <b>{res.right ? (res.solved ? 'Caught every one.' : 'Got ’em!') : 'Nope — they were just fidgeting. The itchy one was highlighted.'}</b>
        </div>
      )}
    </div>
  );
}

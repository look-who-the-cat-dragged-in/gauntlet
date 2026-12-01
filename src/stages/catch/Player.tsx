import { Play, RotateCcw } from 'lucide-react';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '../../ui';
import { useRaf } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import type { CatchView } from './index';
import { spawnCount, speck, type CatchParams } from './spawns';
import g from '../shared/games.module.css';
import s from './catch.module.css';

interface Finish extends ActResult {
  score?: number;
  target?: number;
}

export default function CatchPlayer({ view, act, complete }: PlayerStageProps<CatchView>) {
  const params: CatchParams = { seconds: view.seconds, target: view.target, speed: view.speed, decoys: view.decoys };
  const [run, setRun] = useState<{ seed: number; started: number } | null>(null);
  const [caught, setCaught] = useState<{ k: number; t: number; decoy: boolean }[]>([]);
  const [now, setNow] = useState(0);
  const [result, setResult] = useState<Finish | null>(null);
  const [pops, setPops] = useState<{ k: number; x: number; y: number; decoy: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const ending = useRef(false);

  const all = useMemo(() => (run ? Array.from({ length: spawnCount(params) }, (_, k) => speck(run.seed, k, params)) : []), [run?.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const score = caught.reduce((a, c) => a + (c.decoy ? -1 : 1), 0);

  const start = async () => {
    setBusy(true);
    try {
      const r = await act<ActResult & { seed?: number }>('start');
      if (r.seed == null) return;
      ending.current = false;
      setCaught([]);
      setPops([]);
      setResult(null);
      setRun({ seed: r.seed, started: performance.now() });
    } finally {
      setBusy(false);
    }
  };
  const finish = async (list: typeof caught) => {
    if (ending.current) return;
    ending.current = true;
    setRun(null);
    const r = await act<Finish>('finish', { catches: list.map(({ k, t }) => ({ k, t })) });
    setResult(r);
    if (r.solved) window.setTimeout(complete, 1200);
  };

  useRaf(!!run, (ms) => {
    setNow(ms);
    if (ms >= view.seconds * 1000) void finish(caught);
  });

  const tapSpeck = (k: number) => {
    if (!run) return;
    const t = Math.round(performance.now() - run.started);
    const sp = all[k];
    if (!sp || caught.some((c) => c.k === k) || t < sp.t || t > sp.t + sp.life) return;
    setCaught((c) => [...c, { k, t, decoy: sp.decoy }]);
    setPops((p) => [...p.slice(-12), { k, x: sp.x, y: sp.y, decoy: sp.decoy }]);
  };

  const live = run ? all.filter((sp) => now >= sp.t && now <= sp.t + sp.life && !caught.some((c) => c.k === sp.k)) : [];
  const left = Math.max(0, view.seconds - now / 1000);
  return (
    <div className={g.stack}>
      <div className={g.bar}>
        <span>
          <b>{run ? score : result?.score ?? 0}</b> / {view.target} {view.itemName}
        </span>
        <span className={g.muted}>{run ? `${left.toFixed(1)}s` : `${view.seconds}s · best ${Math.max(view.best, result?.score ?? 0)}`}</span>
      </div>
      <div className={s.arena}>
        {live.map((sp) => {
          const age = (now - sp.t) / sp.life;
          return (
            <button
              key={sp.k}
              className={[s.speck, sp.decoy && s.decoy].filter(Boolean).join(' ')}
              style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%`, opacity: age > 0.75 ? (1 - age) * 4 : 1, '--c': view.color } as CSSProperties}
              onPointerDown={() => tapSpeck(sp.k)}
              aria-label={sp.decoy ? view.decoyName : view.itemName}
            />
          );
        })}
        {pops.map((p) => (
          <span key={`p${p.k}`} className={[s.pop, p.decoy && s.popBad].filter(Boolean).join(' ')} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
            {p.decoy ? '−1' : '+1'}
          </span>
        ))}
        {!run && (
          <div className={s.overlay}>
            {result && (
              <p className={g.big}>
                {result.solved ? 'Tank’s full!' : `${result.score} — need ${result.target}.`}
              </p>
            )}
            <p>
              Tap the glowing {view.itemName}.{view.decoys ? ` Leave the ${view.decoyName} alone.` : ''} {view.target} in {view.seconds}s.
            </p>
            <Button variant="primary" size="lg" icon={result ? <RotateCcw /> : <Play />} onClick={start} loading={busy}>
              {result ? 'Again' : 'Start'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

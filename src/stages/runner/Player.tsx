import { ArrowDown, ArrowUp, Play, RotateCw, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmtInt } from '../../lib/format';
import { useMediaQuery } from '../../lib/hooks';
import { shouldIgnoreKey } from '../../lib/keys';
import { safeStorage } from '../../lib/storage';
import { Button, Spinner } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import { normalizePhysics } from './engine/physics';
import { INPUT_DUCK_DOWN, INPUT_DUCK_UP, INPUT_JUMP, RunnerSim, TICK_RATE } from './engine/sim';
import type { RunnerView } from './index';
import { renderFrame } from './render/renderer';
import { getTheme } from './themes';
import { WORLD_H, WORLD_W } from './themes/types';
import s from './runner.module.css';

type Phase = 'idle' | 'starting' | 'running' | 'paused' | 'verifying' | 'over' | 'won';

interface StartResult extends ActResult {
  runId?: string;
  seed?: number;
}
interface FinishResult extends ActResult {
  valid?: boolean;
  score?: number;
  best?: number;
  reason?: string;
}
interface PendingRun {
  runId: string;
  ticks: number;
  score: number;
  inputs: [number, number][];
}

const STEP_MS = 1000 / TICK_RATE;

export default function RunnerPlayer({ stage, view, act, complete }: PlayerStageProps<RunnerView>) {
  const physics = normalizePhysics(view.physics);
  const theme = getTheme(view.theme);
  const target = view.targetScore;
  const touch = useMediaQuery('(pointer: coarse)');
  const portrait = useMediaQuery('(orientation: portrait) and (max-width: 700px)');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sim = useRef<RunnerSim | null>(null);
  const run = useRef<{ id: string; inputs: [number, number][] } | null>(null);
  const pending = useRef<number[]>([]);
  const acc = useRef(0);
  const last = useRef(0);
  const raf = useRef(0);
  const phaseRef = useRef<Phase>('idle');
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [best, setBest] = useState(view.best ?? 0);
  const [result, setResult] = useState<{ score: number; valid: boolean; reason?: string } | null>(null);
  const [size, setSize] = useState({ w: WORLD_W, h: WORLD_H, scale: 1 });
  const pendingKey = `gauntlet.run.${stage.id}`;

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };

  // ---- Sizing ----
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const scale = w / WORLD_W;
      setSize({ w, h: Math.round(WORLD_H * scale), scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const pxW = Math.round(size.w * dpr);
    const pxH = Math.round(size.h * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    ctx.setTransform(size.scale * dpr, 0, 0, size.scale * dpr, 0, 0);
    renderFrame(ctx, sim.current, physics, theme, { score: sim.current?.score ?? 0, best, target });
  }, [size, physics, theme, best, target]);

  useEffect(() => {
    draw();
  }, [draw]);

  // ---- Submitting a finished run ----
  const submit = useCallback(
    async (p: PendingRun) => {
      setPhase('verifying');
      safeStorage.set(pendingKey, JSON.stringify(p));
      try {
        const r = await act<FinishResult>('finish', p);
        safeStorage.remove(pendingKey);
        if (r.best != null) setBest(r.best);
        if (r.solved) {
          setResult({ score: r.score ?? p.score, valid: true });
          setPhase('won');
          window.setTimeout(complete, 1400);
          return;
        }
        setResult({ score: r.score ?? p.score, valid: r.valid !== false, reason: r.reason });
        setPhase('over');
      } catch {
        // Keep it in storage; it'll be retried on the next visit.
        setResult({ score: p.score, valid: true, reason: 'offline' });
        setPhase('over');
      }
    },
    [act, complete, pendingKey],
  );

  // A run that finished but never reached the server (closed tab, offline) gets another try.
  const resubmitted = useRef(false);
  useEffect(() => {
    const raw = safeStorage.get(pendingKey);
    if (!raw || resubmitted.current) return;
    resubmitted.current = true;
    try {
      void submit(JSON.parse(raw) as PendingRun);
    } catch {
      safeStorage.remove(pendingKey);
    }
  }, []);

  // ---- Game loop ----
  const finish = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const s0 = sim.current;
    const r = run.current;
    if (!s0 || !r) return;
    draw();
    void submit({ runId: r.id, ticks: s0.tick, score: s0.score, inputs: r.inputs });
  }, [draw, submit]);

  const loop = useCallback(
    (now: number) => {
      const s0 = sim.current;
      const r = run.current;
      if (!s0 || !r || phaseRef.current !== 'running') return;
      acc.current += Math.min(250, now - last.current);
      last.current = now;
      while (acc.current >= STEP_MS && s0.outcome === 'running') {
        const codes = pending.current.splice(0);
        for (const c of codes) r.inputs.push([s0.tick, c]);
        s0.step(codes);
        acc.current -= STEP_MS;
      }
      draw();
      if (s0.outcome !== 'running') return finish();
      raf.current = requestAnimationFrame(loop);
    },
    [draw, finish],
  );

  const start = useCallback(async () => {
    if (phaseRef.current === 'starting' || phaseRef.current === 'running' || phaseRef.current === 'verifying') return;
    setPhase('starting');
    setResult(null);
    try {
      const r = await act<StartResult>('start');
      if (!r.ok || !r.runId || !r.seed) {
        setPhase('idle');
        return;
      }
      sim.current = new RunnerSim(r.seed, physics, target);
      run.current = { id: r.runId, inputs: [] };
      pending.current = [];
      acc.current = 0;
      last.current = performance.now();
      setPhase('running');
      raf.current = requestAnimationFrame(loop);
    } catch {
      setPhase('idle');
    }
  }, [act, physics, target, loop]);

  const resume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    last.current = performance.now();
    acc.current = 0;
    setPhase('running');
    raf.current = requestAnimationFrame(loop);
  }, [loop]);

  // Pause when the tab is hidden or loses focus; time away never counts as play.
  useEffect(() => {
    const pause = () => {
      if (phaseRef.current !== 'running') return;
      cancelAnimationFrame(raf.current);
      setPhase('paused');
    };
    const onVis = () => document.visibilityState === 'hidden' && pause();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', pause);
      cancelAnimationFrame(raf.current);
    };
  }, []);

  // ---- Controls ----
  const press = useCallback(
    (code: number) => {
      const p = phaseRef.current;
      if (p === 'running') pending.current.push(code);
      else if (code === INPUT_JUMP && (p === 'idle' || p === 'over')) void start();
      else if (code === INPUT_JUMP && p === 'paused') resume();
    },
    [start, resume],
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (shouldIgnoreKey(e)) return;
      const jump = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
      const duck = e.code === 'ArrowDown' || e.code === 'KeyS';
      if (!jump && !duck) return;
      e.preventDefault();
      if (e.repeat) return; // holding a key does nothing extra
      press(jump ? INPUT_JUMP : INPUT_DUCK_DOWN);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') press(INPUT_DUCK_UP);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [press]);

  const reasonText = (reason?: string) =>
    reason === 'offline'
      ? 'Couldn’t reach the server. We’ll verify this run next time.'
      : reason
        ? 'That run couldn’t be verified, so it doesn’t count.'
        : null;

  return (
    <div className={s.wrap}>
      <div
        ref={wrapRef}
        className={s.stage}
        style={{ height: size.h }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if ((e.target as HTMLElement).closest('button')) return;
          press(INPUT_JUMP);
        }}
      >
        <canvas ref={canvasRef} className={s.canvas} style={{ width: size.w, height: size.h }} aria-label={`${theme.name} runner game`} />

        {phase !== 'running' && (
          <div className={s.overlay}>
            {phase === 'idle' && (
              <div className={s.card}>
                <div className={s.cardTitle}>Reach {fmtInt(target)}</div>
                <div className={s.cardBody}>{touch ? 'Tap to start' : 'Press Space to start'}</div>
                <Button variant="primary" icon={<Play />} onClick={start}>
                  Start
                </Button>
              </div>
            )}
            {phase === 'starting' && <Spinner size={26} />}
            {phase === 'paused' && (
              <div className={s.card}>
                <div className={s.cardTitle}>Paused</div>
                <div className={s.cardBody}>You left the tab, so we stopped the clock.</div>
                <Button variant="primary" icon={<Play />} onClick={resume}>
                  Resume
                </Button>
              </div>
            )}
            {phase === 'verifying' && (
              <div className={s.card}>
                <Spinner size={22} />
                <div className={s.cardBody}>Verifying your run…</div>
              </div>
            )}
            {phase === 'over' && result && (
              <div className={s.card}>
                <div className={s.cardKicker}>{result.valid && !result.reason ? 'Run over' : 'Not counted'}</div>
                <div className={s.cardTitle}>{fmtInt(result.score)}</div>
                <div className={s.cardBody}>{reasonText(result.reason) ?? `Best ${fmtInt(best)} · goal ${fmtInt(target)}`}</div>
                <Button variant="primary" icon={<RotateCw />} onClick={start}>
                  Run again
                </Button>
              </div>
            )}
            {phase === 'won' && (
              <div className={s.card}>
                <div className={s.cardKicker}>Verified</div>
                <div className={s.cardTitle}>{fmtInt(result?.score ?? target)}</div>
                <div className={s.cardBody}>That’ll do it.</div>
              </div>
            )}
          </div>
        )}
      </div>

      {touch && (
        <div className={s.touch}>
          <button
            className={s.touchBtn}
            onPointerDown={(e) => {
              e.preventDefault();
              press(INPUT_DUCK_DOWN);
            }}
            onPointerUp={() => press(INPUT_DUCK_UP)}
            onPointerCancel={() => press(INPUT_DUCK_UP)}
            onPointerLeave={() => press(INPUT_DUCK_UP)}
            aria-label="Duck"
          >
            <ArrowDown /> Duck
          </button>
          <button
            className={`${s.touchBtn} ${s.jump}`}
            onPointerDown={(e) => {
              e.preventDefault();
              press(INPUT_JUMP);
            }}
            aria-label="Jump"
          >
            <ArrowUp /> Jump
          </button>
        </div>
      )}

      <div className={s.meta}>
        <span>
          Best <b>{fmtInt(best)}</b>
        </span>
        <span>
          Goal <b>{fmtInt(target)}</b>
        </span>
        {!touch && (
          <span className={s.keys}>
            <kbd>Space</kbd>/<kbd>↑</kbd> jump · <kbd>↓</kbd> duck
          </span>
        )}
      </div>

      {portrait && (
        <p className={s.rotate}>
          <Smartphone /> Turn your phone sideways for a bigger view.
        </p>
      )}
    </div>
  );
}

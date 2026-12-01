import { CircleCheck, Coffee, Droplets, Lock, Package, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import { HOPPER_G, SHOT_ML, TANK_ML, type EspressoView, type ShotResult } from './index';
import g from '../shared/games.module.css';
import s from './espresso.module.css';

interface Pull extends ActResult {
  shot?: ShotResult;
  beans?: number;
  water?: number;
  perfect?: number;
}

/** Steps of one shot, in order. */
type Step = 'grind' | 'tamp' | 'lock' | 'pull';

export default function EspressoPlayer({ view, act, complete }: PlayerStageProps<EspressoView>) {
  const [beans, setBeans] = useState(view.beans);
  const [water, setWater] = useState(view.water);
  const [grind, setGrind] = useState(view.last?.grind ?? 15);
  const [dose, setDose] = useState(view.last?.dose ?? 18);
  const [tamp, setTamp] = useState<number | null>(null);
  const [holding, setHolding] = useState(0);
  const [ground, setGround] = useState(false);
  const [locked, setLocked] = useState(false);
  const [shot, setShot] = useState<ShotResult | null>(view.last);
  const [pouring, setPouring] = useState<{ p: number; secs: number } | null>(null);
  const [perfect, setPerfect] = useState(view.perfect);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const holdStart = useRef(0);
  const holdTimer = useRef(0);

  const step: Step = !ground ? 'grind' : tamp == null ? 'tamp' : !locked ? 'lock' : 'pull';
  const refill = async (what: 'beans' | 'water') => {
    const r = await act<ActResult & { beans?: number; water?: number }>('refill', { what });
    if (r.ok) {
      setBeans(r.beans ?? beans);
      setWater(r.water ?? water);
    }
  };
  const doGrind = () => {
    if (beans < dose) return setMsg(beans <= 0 ? 'The hopper’s empty. Beans first.' : `Only ${beans}g of beans in the hopper — that’s not a ${dose}g dose.`);
    if (grind === 42) setMsg('Grind 42: the answer to everything except espresso. (The dial only goes to 30.)');
    else setMsg(null);
    setGround(true);
  };
  const startHold = () => {
    if (step !== 'tamp') return;
    holdStart.current = performance.now();
    const loop = () => {
      setHolding(Math.min(40, (performance.now() - holdStart.current) / 100));
      holdTimer.current = requestAnimationFrame(loop);
    };
    holdTimer.current = requestAnimationFrame(loop);
  };
  const endHold = () => {
    if (!holdStart.current) return;
    cancelAnimationFrame(holdTimer.current);
    const kg = Math.round(Math.min(40, (performance.now() - holdStart.current) / 100) * 10) / 10;
    holdStart.current = 0;
    setHolding(0);
    setTamp(kg);
  };
  const pull = async () => {
    if (water < SHOT_ML) return setMsg('Not enough water in the tank. Fill it up.');
    setBusy(true);
    setMsg(null);
    try {
      const r = await act<Pull>('pull', { grind, dose, tamp });
      if (r.error === 'no_beans') return setMsg('Out of beans.');
      if (r.error === 'no_water') return setMsg('Out of water.');
      if (!r.ok || !r.shot) return;
      const res = r.shot;
      setBeans(r.beans ?? 0);
      setWater(r.water ?? 0);
      // Play the shot back at 5× speed: the needle climbs, the cup fills.
      setPouring({ p: res.pressure, secs: res.seconds });
      window.setTimeout(() => {
        setPouring(null);
        setShot(res);
        setPerfect(r.perfect ?? perfect);
        setGround(false);
        setTamp(null);
        setLocked(false);
        if (r.solved) window.setTimeout(complete, 1500);
      }, Math.min(9000, (res.seconds * 1000) / 5));
    } finally {
      setBusy(false);
    }
  };

  const needle = pouring ? pouring.p : shot ? shot.pressure : 0;
  const angle = -120 + (needle / 15) * 240;
  return (
    <div className={g.stack}>
      <div className={s.layout}>
        <svg viewBox="0 0 320 300" className={s.machine} aria-label={view.machineName}>
          {/* body */}
          <rect x="40" y="40" width="240" height="230" rx="18" fill="#c0c6cc" stroke="#6b7280" strokeWidth="3" />
          <rect x="40" y="250" width="240" height="20" rx="6" fill="#4b5563" />
          {/* hopper */}
          <path d="M70 40 L110 0 L170 0 L210 40 Z" fill="#e5e7eb" stroke="#6b7280" strokeWidth="2" opacity="0.9" />
          <path d={`M${70 + 40 * (1 - beans / HOPPER_G)} ${40 - 38 * (beans / HOPPER_G)} L${210 - 40 * (1 - beans / HOPPER_G)} ${40 - 38 * (beans / HOPPER_G)} L210 40 L70 40 Z`} fill="#5c3b22" />
          {/* water tank */}
          <rect x="250" y="60" width="24" height="150" rx="4" fill="#dbeafe" stroke="#6b7280" />
          <rect x="250" y={60 + 150 * (1 - water / TANK_ML)} width="24" height={150 * (water / TANK_ML)} rx="4" fill="#60a5fa" />
          {/* gauge */}
          <circle cx="160" cy="95" r="40" fill="#f9fafb" stroke="#374151" strokeWidth="4" />
          <path d={arc(160, 95, 32, -120 + (8 / 15) * 240, -120 + (10.5 / 15) * 240)} stroke="#29bf12" strokeWidth="7" fill="none" />
          <text x="160" y="125" textAnchor="middle" fontSize="8" fill="#374151">
            ESPRESSO
          </text>
          <line x1="160" y1="95" x2="160" y2="64" stroke="#e4572e" strokeWidth="3" strokeLinecap="round" transform={`rotate(${angle} 160 95)`} style={{ transition: `transform ${pouring ? Math.min(9, pouring.secs / 5) : 0.6}s ease-out` }} />
          <circle cx="160" cy="95" r="4" fill="#374151" />
          {/* group head & portafilter */}
          <rect x="120" y="150" width="80" height="16" rx="4" fill="#6b7280" />
          <g opacity={locked ? 1 : 0.35}>
            <rect x="122" y="166" width="76" height="14" rx="5" fill="#111827" />
            <rect x="198" y="168" width="50" height="9" rx="4" fill="#111827" />
          </g>
          {pouring && <rect x="155" y="182" width="10" height="44" fill="#7a4b2a" className={s.stream} />}
          {/* cup */}
          <path d="M135 230 L185 230 L180 250 L140 250 Z" fill="#f9fafb" stroke="#6b7280" strokeWidth="2" />
          <rect x="140" y={pouring ? 236 : shot ? 234 : 249} width="40" height={pouring ? 14 : shot ? 16 : 1} fill="#6b3f1f" style={{ transition: 'all 2s ease' }} />
          <text x="160" y="290" textAnchor="middle" fontSize="11" fill="var(--text-3)">
            {view.machineName}
          </text>
        </svg>

        <div className={s.controls}>
          <div className={s.levels}>
            <span>
              <Package size={14} /> Beans {Math.round(beans)}g
            </span>
            <Button size="sm" onClick={() => refill('beans')} disabled={beans >= HOPPER_G}>
              Fill beans
            </Button>
            <span>
              <Droplets size={14} /> Water {Math.round(water)}ml
            </span>
            <Button size="sm" onClick={() => refill('water')} disabled={water >= TANK_ML}>
              Fill water
            </Button>
          </div>

          <label className={s.dial}>
            <span>
              Grind size <b>{grind}</b> <small>(1 = fine · 30 = coarse)</small>
            </span>
            <input type="range" min={1} max={30} value={grind} onChange={(e) => setGrind(Number(e.target.value))} disabled={ground} />
          </label>
          <label className={s.dial}>
            <span>
              Dose <b>{dose}g</b>
            </span>
            <input type="range" min={12} max={24} step={0.5} value={dose} onChange={(e) => setDose(Number(e.target.value))} disabled={ground} />
          </label>

          <ol className={s.steps}>
            <li className={step === 'grind' ? s.now : ground ? s.done : ''}>
              <Button size="sm" onClick={doGrind} disabled={step !== 'grind'}>
                1 · Grind
              </Button>
            </li>
            <li className={step === 'tamp' ? s.now : tamp != null ? s.done : ''}>
              <button
                className={s.tamp}
                disabled={step !== 'tamp'}
                onPointerDown={startHold}
                onPointerUp={endHold}
                onPointerLeave={endHold}
                onContextMenu={(e) => e.preventDefault()}
              >
                2 · Tamp (hold) <b>{tamp != null ? `${tamp} kg` : holding ? `${holding.toFixed(1)} kg` : ''}</b>
                <i style={{ width: `${((holding || tamp || 0) / 40) * 100}%` }} />
              </button>
            </li>
            <li className={step === 'lock' ? s.now : locked ? s.done : ''}>
              <Button size="sm" icon={<Lock />} onClick={() => setLocked(true)} disabled={step !== 'lock'}>
                3 · Lock in
              </Button>
            </li>
            <li className={step === 'pull' ? s.now : ''}>
              <Button size="sm" variant="primary" icon={<Coffee />} onClick={pull} disabled={step !== 'pull' || !!pouring} loading={busy}>
                4 · Pull the shot
              </Button>
            </li>
          </ol>
        </div>
      </div>

      {msg && <div className={[g.banner, g.info].join(' ')}>{msg}</div>}
      {shot && !pouring && (
        <div className={[g.banner, shot.perfect ? g.good : g.bad, g.pop].join(' ')} role="status">
          {shot.perfect ? <Sparkles /> : <CircleCheck />}
          <span>
            <b>
              {shot.pressure} bar · {shot.seconds}s · {shot.yieldG}g out
            </b>{' '}
            — {shot.verdict.replace(/\*/g, '')}
          </span>
        </div>
      )}
      <div className={g.muted}>
        Perfect shots: {perfect} / {view.shots}
      </div>
    </div>
  );
}

/** SVG arc path on a circle, angles in degrees (0 = up). */
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

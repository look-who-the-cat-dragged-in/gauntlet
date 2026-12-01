import { Truck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Button, Spinner } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { RocksView } from './index';
import { BED, makePile, type Rock } from './pile';
import g from '../shared/games.module.css';
import s from './rocks.module.css';

const VW = 1000;
const VH = 520;

interface Drop {
  id: number;
  x: number;
  y: number;
}

export default function RocksPlayer({ view, act, complete }: PlayerStageProps<RocksView>) {
  const [seed, setSeed] = useState<number | null>(view.seed);
  const [teamDone, setTeamDone] = useState(view.unloaded);
  const [gone, setGone] = useState<Set<number>>(new Set());
  const [ground, setGround] = useState<Drop[]>([]);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const pending = useRef(0);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (seed == null)
      void act<ActResult & { seed?: number; unloaded?: number }>('start').then((r) => {
        if (r.seed != null) setSeed(r.seed);
        setTeamDone(r.unloaded ?? 0);
      });
  }, [seed, act]);

  const pile = useMemo(() => (seed == null ? [] : makePile(seed, view.count, view.minSize, view.maxSize)), [seed, view.count, view.minSize, view.maxSize]);
  // Rocks a teammate unloaded disappear from the top of the heap here too.
  const remaining = Math.max(0, view.count - Math.max(teamDone, gone.size));
  const visible = useMemo(() => {
    const mine = pile.filter((r) => !gone.has(r.id));
    const extra = Math.max(0, mine.length - remaining);
    return extra > 0 ? mine.slice(0, mine.length - extra) : mine;
  }, [pile, gone, remaining]);

  // Send unloaded rocks to the server in small batches.
  useEffect(() => {
    const t = window.setInterval(async () => {
      const n = pending.current;
      if (!n) return;
      pending.current = 0;
      const r = await act<ActResult & { unloaded?: number; accepted?: number }>('unload', { n }).catch(() => null);
      // Anything not accepted (network hiccup, or unloading faster than humanly likely) goes back in the queue.
      pending.current += r ? n - Math.min(n, r.accepted ?? n) : n;
      if (r?.unloaded != null) setTeamDone(r.unloaded);
    }, 1200);
    return () => window.clearInterval(t);
  }, [act]);

  const toScene = (e: { clientX: number; clientY: number }) => {
    const rect = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * VW, y: ((e.clientY - rect.top) / rect.height) * VH };
  };
  const inBed = (x: number, y: number) => x > BED.x - 10 && x < BED.x + BED.w + 10 && y > BED.y - 60 && y < BED.y + BED.h + 10;

  const unload = (rock: Rock, x: number, y: number) => {
    setGone((set) => new Set(set).add(rock.id));
    // Unloaded rocks land in the yard strip along the bottom, under the truck.
    setGround((gr) => [...gr.slice(-160), { id: rock.id, x: Math.max(20, Math.min(980, x)), y: Math.max(448, Math.min(505, y)) }]);
    pending.current += 1;
    if (rock.special === 'pet') setMsg('That was Dwayne, the pet rock. He’ll be happier in the yard.');
    if (rock.special === 'gold') setMsg('Ooh — a shiny one! Still has to come out of the truck, though.');
  };

  const down = (rock: Rock, e: PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toScene(e);
    setDrag({ id: rock.id, x: rock.x, y: rock.y, dx: p.x - rock.x, dy: p.y - rock.y, moved: false });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const p = toScene(e);
    const nx = p.x - drag.dx;
    const ny = p.y - drag.dy;
    setDrag({ ...drag, x: nx, y: ny, moved: drag.moved || Math.hypot(nx - drag.x, ny - drag.y) > 3 });
  };
  const up = (e: PointerEvent) => {
    if (!drag) return;
    const rock = pile[drag.id];
    if (!drag.moved) {
      setPicked(rock.id);
    } else if (!inBed(drag.x, drag.y)) {
      unload(rock, drag.x, drag.y);
      setPicked(null);
    }
    setDrag(null);
    e.stopPropagation();
  };
  // Tap-a-rock-then-tap-the-ground, for anyone who hates dragging.
  const tapScene = (e: PointerEvent) => {
    if (picked == null || drag) return;
    const p = toScene(e);
    if (!inBed(p.x, p.y)) {
      unload(pile[picked], p.x, p.y);
      setPicked(null);
    }
  };

  const dispatch = async () => {
    // Flush anything not yet counted first.
    if (pending.current) {
      const n = pending.current;
      pending.current = 0;
      const r = await act<ActResult & { unloaded?: number; accepted?: number }>('unload', { n });
      pending.current += n - Math.min(n, r.accepted ?? n);
      if (r.unloaded != null) setTeamDone(r.unloaded);
    }
    const r = await act<ActResult & { error?: string }>('dispatch');
    if (r.solved) {
      setLeaving(true);
      setMsg(view.doneText || 'Truck’s empty!');
      window.setTimeout(complete, 2600);
    } else if (r.error === 'not_empty') setMsg('The last few rocks are still being counted — give it a second and try again.');
  };

  if (seed == null)
    return (
      <div className={g.center}>
        <Spinner />
      </div>
    );
  const empty = remaining === 0;
  return (
    <div className={g.stack}>
      <div className={g.bar}>
        <span>
          <b>{view.count - remaining}</b> / {view.count} unloaded
        </span>
        <span className={g.muted}>{picked != null ? 'Now tap the ground.' : 'Drag rocks out of the bed (or tap one, then tap the ground).'}</span>
      </div>
      <svg ref={svg} viewBox={`0 0 ${VW} ${VH}`} className={s.scene} onPointerMove={move} onPointerUp={up} onPointerDown={tapScene}>
        <rect width={VW} height={VH} fill="#b9d98c" />
        <rect y="0" width={VW} height="120" fill="#cfe8ff" />
        <path d="M0 360 Q300 330 1000 370 L1000 520 L0 520 Z" fill="#c7a77a" />
        {/* the yard pile */}
        {ground.map((d) => {
          const r = pile[d.id];
          return <polygon key={d.id} points={r.points} transform={`translate(${d.x} ${d.y}) scale(0.8)`} fill={r.fill} stroke="#0003" />;
        })}
        <g className={leaving ? s.drive : undefined}>
          {/* truck */}
          <rect x={BED.x - 14} y={BED.y + BED.h - 6} width={BED.w + 230} height="30" rx="6" fill="#333" />
          <path d={`M${BED.x + BED.w + 10} ${BED.y + 30} L${BED.x + BED.w + 140} ${BED.y + 30} L${BED.x + BED.w + 200} ${BED.y + 110} L${BED.x + BED.w + 210} ${BED.y + BED.h + 10} L${BED.x + BED.w + 10} ${BED.y + BED.h + 10} Z`} fill={view.truckColor} />
          <path d={`M${BED.x + BED.w + 40} ${BED.y + 44} L${BED.x + BED.w + 130} ${BED.y + 44} L${BED.x + BED.w + 172} ${BED.y + 104} L${BED.x + BED.w + 40} ${BED.y + 104} Z`} fill="#bfe3ff" />
          <rect x={BED.x - 14} y={BED.y - 4} width="14" height={BED.h + 20} fill={view.truckColor} />
          <rect x={BED.x + BED.w} y={BED.y - 4} width="14" height={BED.h + 20} fill={view.truckColor} />
          <rect x={BED.x - 14} y={BED.y + BED.h} width={BED.w + 28} height="16" fill={view.truckColor} />
          {[BED.x + 70, BED.x + BED.w + 140].map((x) => (
            <g key={x}>
              <circle cx={x} cy={BED.y + BED.h + 40} r="42" fill="#1f1f1f" />
              <circle cx={x} cy={BED.y + BED.h + 40} r="18" fill="#9e9e9e" />
            </g>
          ))}
          {/* the rocks */}
          {visible.map((r) =>
            drag?.id === r.id ? null : (
              <g key={r.id} transform={`translate(${r.x} ${r.y})`} className={[s.rock, picked === r.id && s.picked].filter(Boolean).join(' ')} onPointerDown={(e) => down(r, e)}>
                <polygon points={r.points} fill={r.special === 'gold' ? '#e0b43a' : r.fill} stroke="#0004" strokeWidth="1.5" />
                {r.special === 'pet' && (
                  <g>
                    <circle cx={-r.r * 0.3} cy={-r.r * 0.15} r={r.r * 0.22} fill="#fff" stroke="#000" />
                    <circle cx={r.r * 0.3} cy={-r.r * 0.15} r={r.r * 0.22} fill="#fff" stroke="#000" />
                    <circle cx={-r.r * 0.25} cy={-r.r * 0.1} r={r.r * 0.1} fill="#000" />
                    <circle cx={r.r * 0.35} cy={-r.r * 0.12} r={r.r * 0.1} fill="#000" />
                  </g>
                )}
                {r.special === 'gold' && <circle cx={r.r * 0.3} cy={-r.r * 0.3} r={3} fill="#fff" className={s.sparkle} />}
              </g>
            ),
          )}
        </g>
        {drag && (
          <g transform={`translate(${drag.x} ${drag.y}) scale(1.08)`} style={{ pointerEvents: 'none' }}>
            <polygon points={pile[drag.id].points} fill={pile[drag.id].special === 'gold' ? '#e0b43a' : pile[drag.id].fill} stroke="#0006" strokeWidth="2" />
          </g>
        )}
      </svg>
      {msg && <div className={[g.banner, g.info].join(' ')}>{msg}</div>}
      <Button variant="primary" size="lg" icon={<Truck />} disabled={!empty || leaving} onClick={dispatch}>
        {empty ? 'Send the truck back' : `${remaining} rock${remaining === 1 ? '' : 's'} to go`}
      </Button>
    </div>
  );
}

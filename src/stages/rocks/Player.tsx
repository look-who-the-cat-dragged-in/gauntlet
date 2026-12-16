import { Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLatest } from '../../lib/hooks';
import { Button, Spinner } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { RocksView } from './index';
import { BED, makePile, type Rock } from './pile';
import { createRockSync, type RockSync, type SyncSnapshot } from './sync';
import g from '../shared/games.module.css';
import s from './rocks.module.css';

/* ─────────────────────────────────────────────────────────────────────────
 *  Unload the truck — the player side.
 *
 *  INPUT (why it's built this way)
 *  • Every pointer event is handled by the <svg> itself, and the pointer is
 *    captured on the <svg>, never on a rock. Removing or re-rendering the
 *    rock you're holding therefore can't drop the drag — on iPhone that used
 *    to swallow the release, so the rock "teleported" back into the truck.
 *  • Which rock you grabbed is worked out from geometry (top-most rock under
 *    the finger, else the nearest one within a finger's width), so the small
 *    rocks are easy to pick up on a phone.
 *  • While dragging, only the floating rock moves (straight on the DOM, once
 *    per frame). The other 80 rocks aren't re-drawn on every finger twitch.
 *  • On touch, the rock floats a little above your fingertip so you can see
 *    where it'll land. Let go anywhere outside the truck bed and it's out.
 *    Tapping a rock and then the ground still works too.
 *
 *  COUNTING (see sync.ts)
 *  • Rocks are sent to the server in small batches; teammates' rocks arrive
 *    through a light poll and vanish from the top of the heap. The count only
 *    ever goes down, so nothing pops back into the truck.
 * ───────────────────────────────────────────────────────────────────────── */

const VW = 1000;
const VH = 520;
/** How far a press must travel (in screen px) before it's a drag, not a tap. */
const DRAG_START_PX = 6;
/** How far beyond its edge a rock can be grabbed (screen px) — about a fingertip. */
const GRAB_SLOP_PX = 18;
/** How high a touched rock floats above the finger (screen px). */
const TOUCH_LIFT_PX = 30;
/** How much bigger the rock in your hand is drawn: a lot on touch (it's under a finger), a little with a mouse. */
const HELD_ZOOM_TOUCH = 1.8;
const HELD_ZOOM_MOUSE = 1.12;

/**
 * The scene is 1000 units wide whatever the screen, so on a phone a rock can
 * be smaller than a fingertip. Rocks are drawn (and hit-tested) bigger on
 * narrow screens; the heap just looks a bit fuller.
 */
const rockZoomFor = (screenWidth: number) => (screenWidth < 560 ? 1.45 : screenWidth < 800 ? 1.2 : 1);

interface Drop {
  id: number;
  x: number;
  y: number;
}

/** The live drag, kept in a ref so moving the finger doesn't re-render the scene. */
interface DragState {
  id: number;
  pointerId: number;
  /** Grab offset from the rock's centre, in scene units. */
  dx: number;
  dy: number;
  /** Where the rock is drawn right now (scene units). */
  x: number;
  y: number;
  /** Where the press started (screen px), for the tap/drag threshold. */
  startX: number;
  startY: number;
  /** Lift above the finger, in scene units (0 for a mouse). */
  lift: number;
  /** How much bigger the held rock is drawn. */
  zoom: number;
  moved: boolean;
}

/** Where the rock in your hand is drawn (also used at render time, so a re-render never snaps it back). */
const ghostTransform = (d: DragState | null, rock: Rock | null, base: number) =>
  d
    ? `translate(${d.x.toFixed(1)} ${(d.y - d.lift).toFixed(1)}) scale(${(base * d.zoom).toFixed(2)})`
    : rock
      ? `translate(${rock.x} ${rock.y}) scale(${base * HELD_ZOOM_MOUSE})`
      : '';

/** Is a point (scene units) inside the truck bed (with a little forgiveness)? */
const inBed = (x: number, y: number) => x > BED.x - 10 && x < BED.x + BED.w + 10 && y > BED.y - 60 && y < BED.y + BED.h + 10;

export default function RocksPlayer({ view, act, complete }: PlayerStageProps<RocksView>) {
  const [seed, setSeed] = useState<number | null>(view.seed);
  /** Rocks I've unloaded since opening the stage. */
  const [gone, setGone] = useState<Set<number>>(new Set());
  const [ground, setGround] = useState<Drop[]>([]);
  /** Counts from the server: rocks unloaded by teammates (or before this visit), and my own still in flight. */
  const [snap, setSnap] = useState<SyncSnapshot>({ others: view.unloaded, pending: 0, total: view.unloaded });
  const [dragId, setDragId] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [sending, setSending] = useState(false);

  const svg = useRef<SVGSVGElement>(null);
  const ghost = useRef<SVGGElement>(null);
  const drag = useRef<DragState | null>(null);
  const frame = useRef(0);
  // Rock size follows the screen (see rockZoomFor).
  const [zoom, setZoom] = useState(1);
  const zoomRef = useLatest(zoom);
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setZoom(rockZoomFor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [seed]);
  const actRef = useLatest(act);

  // ---- First open: get (or make) this team's pile. ----
  useEffect(() => {
    if (seed == null)
      void act<ActResult & { seed?: number; unloaded?: number }>('start').then((r) => {
        if (r.seed != null) setSeed(r.seed);
        if (r.unloaded != null) setSnap((cur) => ({ ...cur, others: Math.max(cur.others, r.unloaded!), total: r.unloaded! }));
      });
  }, [seed, act]);

  // ---- The counter: one per mount, talks to the server through the latest act(). ----
  const sync = useRef<RockSync | null>(null);
  useEffect(() => {
    const engine = createRockSync({
      count: view.count,
      initialTotal: view.unloaded,
      send: (action, payload) => actRef.current(action, payload),
      onChange: setSnap,
    });
    sync.current = engine;
    engine.start();
    return () => engine.stop();
    // view.count / view.unloaded only seed it; the engine keeps its own state after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pile = useMemo(() => (seed == null ? [] : makePile(seed, view.count, view.minSize, view.maxSize)), [seed, view.count, view.minSize, view.maxSize]);
  // My heap: the pile minus what I've unloaded. Teammates' rocks come off the TOP of it —
  // skipping the one in my hand, so a teammate can never make it vanish mid-drag.
  const mine = useMemo(() => pile.filter((r) => !gone.has(r.id)), [pile, gone]);
  const hidden = Math.min(mine.length, Math.max(0, snap.others));
  const visible = useMemo(() => {
    const rest = mine.filter((r) => r.id !== dragId);
    const holding = rest.length < mine.length;
    const keep = new Set(rest.slice(0, Math.max(0, mine.length - hidden - (holding ? 1 : 0))).map((r) => r.id));
    return mine.filter((r) => r.id === dragId || keep.has(r.id));
  }, [mine, hidden, dragId]);
  const remaining = Math.max(0, mine.length - hidden);
  const unloadedShown = view.count - remaining;

  // ---- Geometry helpers ----
  const toScene = useCallback((clientX: number, clientY: number) => {
    const rect = svg.current!.getBoundingClientRect();
    return { x: ((clientX - rect.left) / rect.width) * VW, y: ((clientY - rect.top) / rect.height) * VH, scale: VW / rect.width };
  }, []);

  /** The rock under a point: the top-most one it's inside, else the nearest within a fingertip. */
  const rockAt = useCallback(
    (x: number, y: number, slop: number): Rock | null => {
      let near: Rock | null = null;
      let nearD = Infinity;
      for (let i = visible.length - 1; i >= 0; i--) {
        const r = visible[i];
        const rr = r.r * zoom;
        const d = Math.hypot(x - r.x, y - r.y);
        if (d <= rr) return r; // drawn last = on top
        if (d <= rr + slop && d - rr < nearD) {
          near = r;
          nearD = d - rr;
        }
      }
      return near;
    },
    [visible, zoom],
  );

  /** Moves the floating rock straight on the DOM (no React render). */
  const paintGhost = useCallback(() => {
    frame.current = 0;
    const d = drag.current;
    const el = ghost.current;
    if (!d || !el) return;
    el.setAttribute('transform', ghostTransform(d, null, zoomRef.current));
    el.dataset.out = inBed(d.x, d.y - d.lift) ? 'no' : 'yes';
  }, []);

  const unload = useCallback(
    (rock: Rock, x: number, y: number) => {
      setGone((set) => new Set(set).add(rock.id));
      // Unloaded rocks land in the yard strip along the bottom.
      setGround((gr) => [...gr.slice(-160), { id: rock.id, x: Math.max(20, Math.min(980, x)), y: Math.max(448, Math.min(505, y)) }]);
      sync.current?.add(1);
      if (rock.special === 'pet') setMsg('That was Dwayne, the pet rock. He’ll be happier in the yard.');
      if (rock.special === 'gold') setMsg('Ooh — a shiny one! Still has to come out of the truck, though.');
    },
    [],
  );

  // ---- Pointer handling: everything on the <svg>, captured on the <svg>. ----
  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (leaving || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = toScene(e.clientX, e.clientY);
    const rock = rockAt(p.x, p.y, GRAB_SLOP_PX * p.scale);
    if (!rock) {
      // Tap-a-rock-then-tap-the-ground, for anyone who'd rather not drag.
      if (picked != null && !inBed(p.x, p.y)) {
        const r = pile[picked];
        if (r && !gone.has(r.id)) unload(r, p.x, p.y);
        setPicked(null);
      }
      return;
    }
    e.preventDefault();
    try {
      svg.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety; the window listeners below still finish the drag */
    }
    drag.current = {
      id: rock.id,
      pointerId: e.pointerId,
      dx: p.x - rock.x,
      dy: p.y - rock.y,
      x: rock.x,
      y: rock.y,
      startX: e.clientX,
      startY: e.clientY,
      lift: 0,
      zoom: HELD_ZOOM_MOUSE,
      moved: false,
    };
    setDragId(rock.id);
    requestAnimationFrame(paintGhost);
  };

  const onMove = (e: ReactPointerEvent<SVGSVGElement> | PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const p = toScene(e.clientX, e.clientY);
    d.x = p.x - d.dx;
    d.y = p.y - d.dy;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_START_PX) {
      d.moved = true;
      if (e.pointerType !== 'mouse') {
        d.lift = TOUCH_LIFT_PX * p.scale;
        d.zoom = HELD_ZOOM_TOUCH;
      }
    }
    if (!frame.current) frame.current = requestAnimationFrame(paintGhost);
  };

  /** Ends the drag. `cancelled`: the browser took the pointer away (scroll, call, etc.) — use where it last was. */
  const finish = useCallback(
    (e: { pointerId: number; clientX: number; clientY: number }, cancelled: boolean) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      if (!cancelled) {
        const p = toScene(e.clientX, e.clientY);
        d.x = p.x - d.dx;
        d.y = p.y - d.dy;
      }
      const rock = pile[d.id];
      const x = d.x;
      const y = d.y - d.lift;
      if (d.moved && rock && !inBed(x, y)) {
        unload(rock, x, y);
        setPicked(null);
      } else if (!d.moved && !cancelled) {
        setPicked((cur) => (cur === d.id ? null : d.id));
      }
      setDragId(null);
    },
    [pile, toScene, unload],
  );

  // Safety net: if the release happens somewhere the <svg> can't hear it
  // (finger slid off the page, capture refused), the window still can.
  useEffect(() => {
    const up = (e: PointerEvent) => finish(e, false);
    const cancel = (e: PointerEvent) => finish(e, true);
    const move = (e: PointerEvent) => onMove(e);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('pointermove', move);
    };
    // onMove only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish]);

  // ---- Sending the truck back ----
  const dispatching = useRef(false);
  const dispatch = async () => {
    if (dispatching.current || leaving) return;
    dispatching.current = true;
    setSending(true);
    setMsg(null);
    try {
      // Make sure every rock is counted first (the server takes a few a second).
      const ok = await sync.current?.flush();
      if (ok === false) {
        setMsg('Still counting the last few rocks — give it a second and try again.');
        return;
      }
      const r = await act<ActResult & { error?: string; unloaded?: number }>('dispatch');
      if (r.solved) {
        sync.current?.stop();
        setLeaving(true);
        setMsg(view.doneText || 'Truck’s empty!');
        window.setTimeout(complete, 2600);
      } else if (r.error === 'not_empty') {
        await sync.current?.poll();
        setMsg('The last few rocks are still being counted — give it a second and try again.');
      }
    } finally {
      dispatching.current = false;
      setSending(false);
    }
  };

  // When the rock I just carried out was the last one (and it's been counted),
  // the truck leaves by itself — nobody should need to refresh or hunt for a button.
  const autoSent = useRef(false);
  const lastEmptied = remaining === 0 && gone.size > 0 && snap.pending === 0 && dragId == null;
  useEffect(() => {
    if (!lastEmptied || autoSent.current || leaving) return;
    const t = window.setTimeout(() => {
      autoSent.current = true;
      void dispatch();
    }, 500);
    return () => window.clearTimeout(t);
    // dispatch is stable enough for a one-shot; re-running would only re-check the guards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEmptied, leaving]);

  if (seed == null)
    return (
      <div className={g.center}>
        <Spinner />
      </div>
    );
  const empty = remaining === 0;
  const counting = empty && snap.pending > 0;
  const dragged = dragId != null ? pile[dragId] : null;
  return (
    <div className={g.stack}>
      <div className={g.bar}>
        <span>
          <b>{unloadedShown}</b> / {view.count} unloaded
        </span>
        <span className={g.muted}>{picked != null ? 'Now tap the ground.' : 'Drag rocks out of the truck bed.'}</span>
      </div>
      <svg
        ref={svg}
        viewBox={`0 0 ${VW} ${VH}`}
        className={[s.scene, dragId != null && s.dragging].filter(Boolean).join(' ')}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <rect width={VW} height={VH} fill="#b9d98c" />
        <rect y="0" width={VW} height="120" fill="#cfe8ff" />
        <path d="M0 360 Q300 330 1000 370 L1000 520 L0 520 Z" fill="#c7a77a" />
        {/* where unloaded rocks go — lights up while you're holding one */}
        <rect x="10" y="420" width="980" height="96" rx="18" className={s.yard} />
        {/* the yard pile */}
        {ground.map((d) => {
          const r = pile[d.id];
          return <polygon key={d.id} points={r.points} transform={`translate(${d.x} ${d.y}) scale(${0.8 * zoom})`} fill={r.fill} stroke="#0003" />;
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
          {/* the rocks — the one in your hand stays in the DOM (just invisible) so nothing about the drag can break */}
          {visible.map((r) => (
            <g
              key={r.id}
              transform={`translate(${r.x} ${r.y})${zoom !== 1 ? ` scale(${zoom})` : ''}`}
              className={[s.rock, picked === r.id && s.picked].filter(Boolean).join(' ')}
              style={dragId === r.id ? { visibility: 'hidden' } : undefined}
            >
              <RockShape rock={r} />
            </g>
          ))}
        </g>
        {dragged && (
          <g ref={ghost} className={s.ghost} transform={ghostTransform(drag.current, dragged, zoom)} data-out={drag.current && !inBed(drag.current.x, drag.current.y - drag.current.lift) ? 'yes' : 'no'}>
            <RockShape rock={dragged} strong />
          </g>
        )}
      </svg>
      {msg && <div className={[g.banner, g.info].join(' ')}>{msg}</div>}
      <Button variant="primary" size="lg" icon={<Truck />} disabled={!empty || leaving} loading={sending || counting} onClick={dispatch}>
        {leaving ? 'There it goes…' : empty ? (counting ? 'Counting the last rocks…' : 'Send the truck back') : `${remaining} rock${remaining === 1 ? '' : 's'} to go`}
      </Button>
    </div>
  );
}

/** One rock (and its easter eggs). Shared by the heap and the one in your hand. */
function RockShape({ rock: r, strong }: { rock: Rock; strong?: boolean }) {
  return (
    <>
      <polygon points={r.points} fill={r.special === 'gold' ? '#e0b43a' : r.fill} stroke={strong ? '#0006' : '#0004'} strokeWidth={strong ? 2 : 1.5} />
      {r.special === 'pet' && (
        <g>
          <circle cx={-r.r * 0.3} cy={-r.r * 0.15} r={r.r * 0.22} fill="#fff" stroke="#000" />
          <circle cx={r.r * 0.3} cy={-r.r * 0.15} r={r.r * 0.22} fill="#fff" stroke="#000" />
          <circle cx={-r.r * 0.25} cy={-r.r * 0.1} r={r.r * 0.1} fill="#000" />
          <circle cx={r.r * 0.35} cy={-r.r * 0.12} r={r.r * 0.1} fill="#000" />
        </g>
      )}
      {r.special === 'gold' && <circle cx={r.r * 0.3} cy={-r.r * 0.3} r={3} fill="#fff" className={s.sparkle} />}
    </>
  );
}

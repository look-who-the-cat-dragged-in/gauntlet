import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { artState, type ObjectLook } from './layout';
import { ObjectArt, objectInfo } from './objects';
import { Room } from './Room';
import type { ObjectKind, RoomStyle } from './types';
import s from './escape.module.css';

/** One object drawn on the map. */
export interface MapObject {
  id: string;
  kind: ObjectKind;
  label: string;
  x: number;
  y: number;
  /** Paint order (higher = nearer the front). */
  z: number;
  look: ObjectLook;
  /** The one being edited: highlighted, and the one that moves. */
  current?: boolean;
  /** Not live yet: drawn see-through. */
  draft?: boolean;
  /** Number shown on its pin (matches the list under the map). */
  pin?: number;
}

/** Keyboard nudge per arrow press (Shift moves further). */
const STEP = 0.01;
const BIG_STEP = 0.05;

/** Placement values are kept to three decimals, inside the room's edges. */
export const roundSpot = (v: number) => Math.round(Math.max(0.03, Math.min(0.99, v)) * 1000) / 1000;

/**
 * A control-panel map of one room with every object in it, drawn the way
 * the player board draws them (same art, sizes and stacking order).
 *
 * Click or drag anywhere to move the current object — its bottom centre
 * follows the pointer — or focus the map and use the arrow keys. `onMove`
 * fires with done=false while dragging and done=true when let go, so the
 * caller can preview the drag without saving every frame.
 */
export function RoomMap({
  style,
  objects,
  doorOpen,
  highlightId,
  onMove,
  label = 'Room map',
}: {
  style: RoomStyle;
  objects: MapObject[];
  doorOpen: boolean;
  /** An object to call out (e.g. the one hovered in a list); the rest dim. */
  highlightId?: string | null;
  onMove?: (x: number, y: number, done: boolean) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; last: [number, number] } | null>(null);
  const current = objects.find((o) => o.current);

  const spotOf = (e: PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [roundSpot((e.clientX - r.left) / r.width), roundSpot((e.clientY - r.top) / r.height)];
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!onMove || e.button > 0) return;
    e.preventDefault();
    ref.current?.focus({ preventScroll: true });
    try {
      ref.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety; the window still gets the moves */
    }
    const at = spotOf(e);
    drag.current = { id: e.pointerId, last: at };
    onMove(at[0], at[1], false);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!onMove || drag.current?.id !== e.pointerId) return;
    const at = spotOf(e);
    drag.current.last = at;
    onMove(at[0], at[1], false);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!onMove || drag.current?.id !== e.pointerId) return;
    // A cancelled touch has no trustworthy position, so keep the last good one.
    const at = e.type === 'pointercancel' ? drag.current.last : spotOf(e);
    drag.current = null;
    onMove(at[0], at[1], true);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onMove || !current) return;
    const d = e.shiftKey ? BIG_STEP : STEP;
    const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
    const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    onMove(roundSpot(current.x + dx), roundSpot(current.y + dy), true);
  };

  return (
    <div
      ref={ref}
      className={[s.picker, onMove && s.pickerLive].filter(Boolean).join(' ')}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      tabIndex={onMove ? 0 : undefined}
      role={onMove ? 'application' : 'img'}
      aria-label={onMove ? `${label}. Click or drag to move it; arrow keys nudge it (Shift for bigger steps).` : label}
    >
      <Room style={style} doorOpen={doorOpen} />
      {objects.map((o) => {
        const dim = highlightId != null && highlightId !== o.id && !o.current;
        return (
          <div
            key={o.id}
            className={[s.mapObj, o.current && s.mapCurrent, o.draft && s.mapDraft, dim && s.mapDim, highlightId === o.id && s.mapHot].filter(Boolean).join(' ')}
            style={{ left: `${o.x * 100}%`, top: `${o.y * 100}%`, width: `${objectInfo(o.kind).w}%`, zIndex: o.look === 'removed' ? 1 : 10 + o.z } as CSSProperties}
            data-look={o.look}
            data-current={o.current || undefined}
            title={o.label}
          >
            <ObjectArt kind={o.kind} state={artState(o.look)} ghost={o.look === 'removed'} />
            {o.current ? <span className={s.mapThis}>This one</span> : o.pin != null && <span className={s.mapPin}>{o.pin}</span>}
          </div>
        );
      })}
    </div>
  );
}

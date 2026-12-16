import type { BoardItem } from '../../player/api';
import type { AfterSolve, EscapeConfig, EscapePlacement, Floor, ObjectKind } from './types';
import { objectInfo, type ObjectState } from './objects';

/**
 * Pure layout helpers for the escape room, shared by the player board and
 * the control panel (stage placement picker and the building's floor maps),
 * so what the game master sees is exactly what the players get.
 */

/** Kinds handed out (in turn) to stages that don't pick one. */
const FALLBACK_KINDS: ObjectKind[] = ['safe', 'painting', 'bookshelf', 'desk', 'chest', 'clock', 'computer', 'crate', 'globe', 'piano', 'radio', 'cabinet'];
/** Default floor spots (x, bottom-y as 0–1). */
const FLOOR_SPOTS: [number, number][] = [
  [0.16, 0.9], [0.4, 0.94], [0.64, 0.9], [0.27, 0.78], [0.53, 0.8], [0.75, 0.97], [0.08, 0.99], [0.88, 0.84], [0.46, 0.7], [0.2, 0.68],
];
// Clear of the window (left, ~6–23%) and the door (right, ~84–96%).
const WALL_SPOTS: [number, number][] = [
  [0.42, 0.42], [0.62, 0.4], [0.33, 0.3], [0.74, 0.3], [0.52, 0.22],
];

/** The minimum an item needs to be laid out (a BoardItem has all of it). */
export type LayoutItem = Pick<BoardItem, 'id' | 'placement'>;

export interface PlacedObject<I extends LayoutItem = BoardItem> {
  item: I;
  kind: ObjectKind;
  label: string;
  prompt: string;
  afterSolve: AfterSolve;
  /** Where its bottom-centre stands, 0–1 across / down the room. */
  x: number;
  y: number;
  /** Where it was asked to stand across, before any nudge (equals x unless nudged). */
  wantX: number;
  /** True when the game master picked the spot (false = a default spot). */
  pinned: boolean;
  /** True when it was nudged sideways because another object stood on the same spot. */
  nudged: boolean;
  /** Paint order: things nearer the front (lower in the picture) cover things behind them. */
  z: number;
}

/**
 * Lays out one floor's objects, in stage order. Objects without a spot get
 * the next default one; objects standing on (almost) the same spot as an
 * earlier one are nudged aside so every object can still be seen and clicked.
 */
export function placeObjects<I extends LayoutItem>(items: I[]): PlacedObject<I>[] {
  let floorN = 0;
  let wallN = 0;
  const out: PlacedObject<I>[] = [];
  items.forEach((item, i) => {
    const p = (item.placement ?? {}) as EscapePlacement;
    const kind = p.object ?? FALLBACK_KINDS[i % FALLBACK_KINDS.length];
    const info = objectInfo(kind);
    let x = typeof p.x === 'number' ? p.x : NaN;
    let y = typeof p.y === 'number' ? p.y : NaN;
    const pinned = Number.isFinite(x) && Number.isFinite(y);
    if (!pinned) [x, y] = info.wall ? WALL_SPOTS[wallN++ % WALL_SPOTS.length] : FLOOR_SPOTS[floorN++ % FLOOR_SPOTS.length];
    x = clamp(x);
    y = clamp(y);
    const nudged = dodge(out, x, y, info.w / 100);
    out.push({
      item,
      kind,
      label: p.label?.trim() || info.label,
      prompt: p.prompt?.trim() || '',
      afterSolve: p.afterSolve === 'open' || p.afterSolve === 'remove' ? p.afterSolve : 'stay',
      x: nudged ? nudged[0] : x,
      y,
      wantX: x,
      pinned,
      nudged: !!nudged,
      z: 0,
    });
  });
  // Wall things sit behind floor things; then lower = nearer = on top.
  for (const o of out) o.z = (objectInfo(o.kind).wall ? 0 : 1000) + Math.round(o.y * 999);
  return out;
}

/** Two anchors this close (as a share of the room) count as the same spot. */
export const SAME_SPOT = 0.035;

/** If (x, y) is on top of an earlier object, a nearby free x; else null. */
function dodge(placed: { x: number; y: number }[], x: number, y: number, width: number): [number, number] | null {
  const taken = (tx: number) => placed.some((o) => Math.abs(o.x - tx) < SAME_SPOT && Math.abs(o.y - y) < SAME_SPOT);
  if (!taken(x)) return null;
  const step = Math.max(0.05, width * 0.75);
  for (let k = 1; k <= 6; k++) {
    for (const dir of [1, -1]) {
      const tx = clamp(x + dir * step * k);
      if (!taken(tx)) return [tx, y];
    }
  }
  return null;
}

const clamp = (v: number) => Math.max(0.03, Math.min(0.99, v));

/** How an object should look right now. */
export type ObjectLook = 'unsolved' | 'stay' | 'open' | 'removed';
export const lookOf = (solved: boolean, after: AfterSolve): ObjectLook => (!solved ? 'unsolved' : after === 'open' ? 'open' : after === 'remove' ? 'removed' : 'stay');
/** Which drawing a look uses. */
export const artState = (look: ObjectLook): ObjectState => (look === 'open' ? 'open' : look === 'removed' ? 'removed' : 'closed');

/**
 * The on-screen box of an object (0–1 of the room), for overlap checks.
 * Objects are square in a 10:7 room, so a width of w% is w·10/7 % tall.
 */
export function boxOf(o: Pick<PlacedObject, 'x' | 'y' | 'kind'>) {
  const w = objectInfo(o.kind).w / 100;
  const h = (w * 10) / 7;
  return { left: o.x - w / 2, right: o.x + w / 2, top: o.y - h, bottom: o.y };
}

/** How much of the smaller of two objects is hidden behind/under the other (0–1). */
export function overlapShare(a: Pick<PlacedObject, 'x' | 'y' | 'kind'>, b: Pick<PlacedObject, 'x' | 'y' | 'kind'>): number {
  const A = boxOf(a);
  const B = boxOf(b);
  const smaller = Math.min(areaOf(A), areaOf(B));
  return smaller > 0 ? intersection(A, B) / smaller : 0;
}

/** How much of `behind` (0–1) is covered up by `front`. */
export function coveredShare(front: Pick<PlacedObject, 'x' | 'y' | 'kind'>, behind: Pick<PlacedObject, 'x' | 'y' | 'kind'>): number {
  const B = boxOf(behind);
  const area = areaOf(B);
  return area > 0 ? intersection(boxOf(front), B) / area : 0;
}

type Box = ReturnType<typeof boxOf>;
const areaOf = (b: Box) => (b.right - b.left) * (b.bottom - b.top);
const intersection = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Board items grouped by floor (section), lowest first. */
export function floorsOf(items: BoardItem[]): BoardItem[][] {
  const phases = [...new Set(items.map((x) => x.phase ?? 0))].sort((a, b) => a - b);
  return phases.map((ph) => items.filter((x) => (x.phase ?? 0) === ph));
}

/** The floor's config, or a sensible stand-in. */
export function floorConfig(config: EscapeConfig, index: number): Floor {
  const f = config.floors?.[index];
  const styles: Floor['style'][] = ['lobby', 'office', 'library', 'lab', 'basement', 'attic', 'kitchen', 'vault'];
  return {
    id: f?.id ?? `floor-${index}`,
    name: f?.name?.trim() || (index === 0 ? 'Ground floor' : `Floor ${index}`),
    intro: f?.intro ?? '',
    style: f?.style ?? styles[index % styles.length],
  };
}

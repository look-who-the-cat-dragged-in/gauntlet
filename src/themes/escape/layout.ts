import type { BoardItem } from '../../player/api';
import type { EscapeConfig, EscapePlacement, Floor, ObjectKind } from '../types';
import { objectInfo } from './objects';

/**
 * Pure layout helpers for the escape room, shared by the player board and
 * the control panel's position picker.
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

export interface PlacedObject {
  item: BoardItem;
  kind: ObjectKind;
  label: string;
  prompt: string;
  x: number;
  y: number;
}

export function placeObjects(items: BoardItem[]): PlacedObject[] {
  let floorN = 0;
  let wallN = 0;
  return items.map((item, i) => {
    const p = (item.placement ?? {}) as EscapePlacement;
    const kind = p.object ?? FALLBACK_KINDS[i % FALLBACK_KINDS.length];
    const info = objectInfo(kind);
    let x = typeof p.x === 'number' ? p.x : NaN;
    let y = typeof p.y === 'number' ? p.y : NaN;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      const spot = info.wall ? WALL_SPOTS[wallN++ % WALL_SPOTS.length] : FLOOR_SPOTS[floorN++ % FLOOR_SPOTS.length];
      [x, y] = spot;
    }
    return { item, kind, label: p.label?.trim() || info.label, prompt: p.prompt?.trim() || '', x: clamp(x), y: clamp(y) };
  });
}

const clamp = (v: number) => Math.max(0.03, Math.min(0.99, v));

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

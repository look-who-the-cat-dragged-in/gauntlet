import type { PlacementNeighbour } from '../types';
import { coveredShare, SAME_SPOT, type PlacedObject } from './layout';
import type { EscapePlacement } from './types';

/**
 * Control-panel helpers for the placement editor's room map: which stages
 * share the room with the one being edited, and what might trip players up
 * (objects piled on one spot, or one hiding another). Pure, so they're easy
 * to test and to reuse in other control-panel views.
 */

/** One object in the room, as the control panel sees it. */
export interface RoomEntry {
  id: string;
  title: string;
  placement: EscapePlacement;
  /** False for drafts players can't see yet. */
  live: boolean;
  /** The stage being edited. */
  current: boolean;
}

/** Stand-in id for the stage being edited when the caller gave no neighbours. */
export const CURRENT_ID = '__current__';

/**
 * The objects in the edited stage's room, in play order (the order the
 * player board lays them out in). The edited stage uses `value`, its
 * unsaved placement. Drafts are left out unless `drafts` is true — players
 * only see live stages, so leaving them out shows the room exactly as it
 * plays today (plus this one).
 */
export function roomEntries(
  stages: PlacementNeighbour[] | undefined,
  section: number | null,
  value: EscapePlacement,
  { drafts }: { drafts: boolean },
): { entries: RoomEntry[]; hiddenDrafts: number } {
  const me = stages?.find((s) => s.current);
  if (!stages || !me) return { entries: [{ id: CURRENT_ID, title: '', placement: value, live: true, current: true }], hiddenDrafts: 0 };
  const floor = section ?? me.section;
  const entries: RoomEntry[] = [];
  let hiddenDrafts = 0;
  for (const s of stages) {
    if (!s.current && s.section !== floor) continue;
    if (!s.current && !s.live && !drafts) {
      hiddenDrafts++;
      continue;
    }
    entries.push({ id: s.id, title: s.title, placement: s.current ? value : ((s.placement ?? {}) as EscapePlacement), live: s.live, current: s.current });
  }
  return { entries, hiddenDrafts };
}

/** Something about the edited object's spot worth a heads-up. */
export type RoomWarning =
  /** Two objects overlap a lot; `behind` is the one players will find hard to tap. */
  | { kind: 'overlap'; other: PlacedObject<RoomEntry>; behind: 'this' | 'other' }
  /** The edited object stands on another's spot, so the board shifts one of them aside. */
  | { kind: 'shared'; other: PlacedObject<RoomEntry> };

/** How much of an object hidden behind another is worth a warning. */
export const OVERLAP_WARN = 0.45;

/** Heads-ups about the edited object's spot, worst first. */
export function roomWarnings(placed: PlacedObject<RoomEntry>[]): RoomWarning[] {
  const me = placed.find((o) => o.item.current);
  if (!me) return [];
  const shared: RoomWarning[] = [];
  const overlaps: RoomWarning[] = [];
  for (const o of placed) {
    if (o === me) continue;
    const sameSpot = (o.nudged || me.nudged) && Math.abs(o.wantX - me.wantX) < SAME_SPOT && Math.abs(o.y - me.y) < SAME_SPOT;
    if (sameSpot) shared.push({ kind: 'shared', other: o });
    else {
      // Only the one at the back gets hidden; the one in front is always fully visible.
      const [front, back] = me.z < o.z ? [o, me] : [me, o];
      if (coveredShare(front, back) >= OVERLAP_WARN) overlaps.push({ kind: 'overlap', other: o, behind: back === me ? 'this' : 'other' });
    }
  }
  return [...shared, ...overlaps];
}

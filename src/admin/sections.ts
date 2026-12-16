import type { PlacementNeighbour } from '../themes/types';
import type { StageSummary } from './api';
import { phasesOf } from './budget';

/**
 * 0-based section a stage is (or would be, once live) in, for themes that
 * care — the escape room puts each section on its own floor. Drafts are
 * counted as if they were live, so you can place them before going live.
 */
export function sectionIndexOf(stages: Pick<StageSummary, 'id' | 'enabled' | 'checkpoint'>[], id: string): number | null {
  if (!stages.some((s) => s.id === id)) return null;
  const asLive = stages.map((s) => (s.id === id ? { ...s, enabled: true } : s));
  const phases = phasesOf(asLive, 'board');
  const first = Math.min(...phases.values());
  const mine = phases.get(id);
  return mine == null ? null : mine - first;
}

/**
 * Every stage of the puzzle as a placement editor's neighbour, in play
 * order, so a style can draw what else is in the same section (the escape
 * room draws the rest of the room). The stage being edited counts as live
 * for everyone's section numbers, matching sectionIndexOf.
 */
export function placementNeighbours(
  stages: Pick<StageSummary, 'id' | 'enabled' | 'checkpoint' | 'title' | 'placement' | 'position'>[],
  currentId: string,
): PlacementNeighbour[] {
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  // The stage being edited counts as live, the same as sectionIndexOf does for it.
  const base = ordered.map((s) => (s.id === currentId ? { ...s, enabled: true } : s));
  const liveSections = sectionsOf(base);
  return ordered.map((s) => ({
    id: s.id,
    title: s.title,
    placement: s.placement ?? {},
    live: s.enabled,
    current: s.id === currentId,
    section: s.enabled || s.id === currentId ? (liveSections.get(s.id) ?? null) : sectionIndexOf(base, s.id),
  }));
}

/** 0-based sections of the live stages in `stages`. */
function sectionsOf(stages: Pick<StageSummary, 'id' | 'enabled' | 'checkpoint'>[]): Map<string, number> {
  const phases = phasesOf(stages, 'board');
  if (!phases.size) return phases;
  const first = Math.min(...phases.values());
  return new Map([...phases].map(([id, ph]) => [id, ph - first]));
}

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

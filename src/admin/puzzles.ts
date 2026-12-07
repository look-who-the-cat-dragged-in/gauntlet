import { useEffect, useRef } from 'react';
import { stageModule } from '../stages/registry';
import { themeModule } from '../themes/registry';
import type { Starter, ThemeModule } from '../themes/types';
import { adminApi, type Campaign } from './api';

/**
 * Puzzle-level operations that combine the database API with the plugin
 * registries. Pages call these instead of reaching into style or stage
 * modules themselves, so the "how" lives in one place.
 */

/** The puzzle settings a style insists on, as a saveCampaign patch. */
export function requirementsPatch(theme: ThemeModule): Partial<Campaign> {
  const r = theme.requires ?? {};
  const patch: Partial<Campaign> = {};
  if (r.playMode) patch.playMode = r.playMode;
  if (r.showStageTotal != null) patch.showStageTotal = r.showStageTotal;
  if (r.showStageNumbers != null) patch.showStageNumbers = r.showStageNumbers;
  return patch;
}

/** Plain-English list of what a style requires, for the callout under the picker. */
export function describeRequirements(t: ThemeModule): string | null {
  const r = t.requires ?? {};
  const parts: string[] = [];
  if (r.playMode === 'board') parts.push('is always played as a board, so teammates can split the challenges up');
  if (r.playMode === 'path') parts.push('is always played one stage at a time');
  if (r.showStageTotal) parts.push('always shows how many stages there are');
  if (r.showStageNumbers) parts.push('always shows stage numbers');
  if (!parts.length) return null;
  return `${t.label} ${parts.join(', and ')}.`;
}

/** The part of `requirementsPatch` the puzzle doesn't already satisfy (empty = all good). */
export function unmetRequirements(c: Campaign): Partial<Campaign> {
  const want = requirementsPatch(themeModule(c.theme));
  const out: Partial<Campaign> = {};
  for (const [k, v] of Object.entries(want) as [keyof Campaign, unknown][]) {
    if (c[k] !== v) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/**
 * Create every stage of a starter set in a puzzle, as drafts, already placed.
 * Stage types that aren't installed are skipped (a starter from an older
 * year can mention a type that has since been removed). Returns how many
 * stages were made.
 */
export async function applyStarter(campaignId: string, starter: Starter): Promise<number> {
  let made = 0;
  for (const st of starter.stages) {
    const mod = stageModule(st.type);
    const tpl = mod?.templates.find((x) => x.id === st.template) ?? mod?.templates[0];
    if (!mod || !tpl) continue;
    const cfg = tpl.config();
    const stage = await adminApi.createStage(mod.type, st.title || tpl.title, cfg.public, cfg.secret, undefined, campaignId, st.placement);
    if (st.checkpoint) await adminApi.stageMeta(stage.id, { checkpoint: true });
    made++;
  }
  return made;
}

export interface NewPuzzle {
  name: string;
  themeId: string;
  /** Copy this puzzle's settings and stages (as drafts) instead of starting fresh. */
  copyFrom: string | null;
  /** Starter set to fill a fresh puzzle with (ignored when copying). */
  starter: Starter | null;
}

/** Create a puzzle: a copy of another one, or a fresh one in a style with an optional starter set. */
export async function createPuzzle(p: NewPuzzle): Promise<Campaign> {
  const c = await adminApi.createCampaign(p.name, p.themeId, p.copyFrom);
  if (p.copyFrom) return c;
  const theme = themeModule(p.themeId);
  const saved = await adminApi.saveCampaign(c.id, { themeConfig: theme.defaultConfig(), ...requirementsPatch(theme) });
  if (p.starter) await applyStarter(c.id, p.starter);
  return saved;
}

/**
 * Keeps every puzzle's settings in line with what its style requires. Runs
 * once per panel load: puzzles made before a style declared a requirement
 * (or edited by an older panel) are quietly fixed. Idempotent.
 */
export function useStyleRequirements(campaigns: Campaign[] | undefined) {
  const done = useRef(new Set<string>());
  useEffect(() => {
    for (const c of campaigns ?? []) {
      if (done.current.has(c.id)) continue;
      done.current.add(c.id);
      const patch = unmetRequirements(c);
      if (Object.keys(patch).length) adminApi.saveCampaign(c.id, patch).catch(() => done.current.delete(c.id));
    }
  }, [campaigns]);
}

/** Puzzles that aren't archived, in their usual order. */
export const activePuzzles = (all: Campaign[]) => all.filter((c) => !c.archived);

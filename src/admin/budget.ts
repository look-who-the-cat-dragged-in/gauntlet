/**
 * Time budget: how long will the whole thing take?
 *
 * Each live stage gets an estimate for one person working alone — the game
 * master's own number if set, else the stage type's built-in estimate, else a
 * default. Stages are grouped into sections exactly like the server does
 * (game.stage_plan): in board mode a checkpoint starts a new section, in path
 * mode every stage is its own section. Within a section a team of N works in
 * parallel; sections happen one after another.
 *
 * Scheduling a section for N people:
 *   - "everyone" stages (In sync) tie the whole team up, so they just add on;
 *   - splittable stages (button marathon, coin flips…) go faster with more
 *     hands, so they're poured into whoever has spare time;
 *   - everything else is handed out longest-first to whoever is least busy
 *     (the classic LPT heuristic — within 4/3 of the best possible split).
 */
import { stageModule } from '../stages/registry';
import type { Estimate } from '../stages/types';
import type { PlayMode, SolveSample, StageListItem } from './api';

export const DEFAULT_MINUTES = 8;

export interface BudgetRow {
  stage: StageListItem;
  phase: number;
  est: Estimate;
  source: 'gm' | 'type' | 'default';
  /** Median from real solves (playtests included), in person-minutes. */
  measured: { n: number; minutes: number } | null;
}

export interface Warning {
  tone: 'warn' | 'bad' | 'info';
  text: string;
  stageId?: string;
}

export interface Budget {
  rows: BudgetRow[];
  /** One person doing everything alone. */
  soloMinutes: number;
  /** The team working in parallel: typical, and with bad luck. */
  teamMinutes: number;
  teamHighMinutes: number;
  phases: { phase: number; minutes: number; stages: number }[];
  warnings: Warning[];
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function measuredMinutes(samples: SolveSample[]): { n: number; minutes: number } | null {
  if (!samples?.length) return null;
  const mins = samples.map((x) => (x.activeSeconds > 0 ? x.activeSeconds : x.seconds) / 60);
  return { n: samples.length, minutes: median(mins) };
}

/** The estimate the budget uses for one stage, and where it came from. */
export function resolveEstimate(stage: Pick<StageListItem, 'type' | 'publicConfig' | 'secretConfig' | 'meta' | 'estMinutes'>): { est: Estimate; source: BudgetRow['source'] } {
  const mod = stageModule(stage.type);
  let auto: Estimate | null = null;
  try {
    auto = mod?.estimate?.({ public: stage.publicConfig ?? {}, secret: stage.secretConfig ?? {} }, stage.meta) ?? null;
  } catch {
    auto = null;
  }
  if (stage.estMinutes != null) {
    const m = Number(stage.estMinutes);
    const scale = auto && auto.minutes > 0 ? m / auto.minutes : 1;
    return {
      est: { ...(auto ?? {}), minutes: m, high: auto?.high != null ? auto.high * scale : m * 1.5, basis: 'your estimate', rough: false },
      source: 'gm',
    };
  }
  if (auto && Number.isFinite(auto.minutes)) return { est: auto, source: 'type' };
  return { est: { minutes: DEFAULT_MINUTES, rough: true, basis: 'no estimate — set one' }, source: 'default' };
}

/**
 * Section numbers for live stages, mirroring game.stage_plan() — but counted
 * from 1 for display (the server's first section is 0 when the list doesn't
 * start with a checkpoint).
 */
export function phasesOf(stages: Pick<StageListItem, 'id' | 'enabled' | 'checkpoint'>[], mode: PlayMode): Map<string, number> {
  const out = new Map<string, number>();
  const live = stages.filter((s) => s.enabled);
  let phase = live[0]?.checkpoint ? 0 : 1;
  let ord = 0;
  for (const s of live) {
    ord++;
    if (s.checkpoint && ord > 1) phase++;
    else if (s.checkpoint && ord === 1) phase = 1;
    out.set(s.id, mode === 'path' ? ord : phase);
  }
  return out;
}

/** Makespan of one section for `k` people. `pick` chooses typical or unlucky minutes. */
function sectionMinutes(rows: BudgetRow[], k: number, pick: (e: Estimate) => number): number {
  const workers = Math.max(1, k);
  let together = 0;
  let divisible = 0;
  const solo: number[] = [];
  for (const r of rows) {
    const m = Math.max(0, pick(r.est));
    if (r.est.everyone) together += m;
    else if (r.est.splittable) divisible += m;
    else solo.push(m);
  }
  const load = new Array<number>(workers).fill(0);
  for (const m of solo.sort((a, b) => b - a)) {
    let i = 0;
    for (let j = 1; j < workers; j++) if (load[j] < load[i]) i = j;
    load[i] += m;
  }
  // Pour the splittable work into the gaps, then share what's left evenly.
  const max = Math.max(...load);
  const gaps = load.reduce((acc, l) => acc + (max - l), 0);
  const span = divisible <= gaps ? max : max + (divisible - gaps) / workers;
  return together + span;
}

export function computeBudget(stages: StageListItem[], mode: PlayMode, teamSize: number, targetMinutes: number): Budget {
  const phases = phasesOf(stages, mode);
  const rows: BudgetRow[] = stages
    .filter((s) => s.enabled)
    .map((stage) => {
      const { est, source } = resolveEstimate(stage);
      return { stage, phase: phases.get(stage.id) ?? 0, est, source, measured: measuredMinutes(stage.samples) };
    });

  const bySection = new Map<number, BudgetRow[]>();
  for (const r of rows) bySection.set(r.phase, [...(bySection.get(r.phase) ?? []), r]);
  const sections = [...bySection.entries()].sort((a, b) => a[0] - b[0]);

  const typical = (e: Estimate) => e.minutes;
  const unlucky = (e: Estimate) => e.high ?? e.minutes * 1.5;
  const phaseRows = sections.map(([phase, rs]) => ({ phase, minutes: sectionMinutes(rs, teamSize, typical), stages: rs.length }));
  const teamMinutes = phaseRows.reduce((a, p) => a + p.minutes, 0);
  const teamHighMinutes = sections.reduce((a, [, rs]) => a + sectionMinutes(rs, teamSize, unlucky), 0);
  const soloMinutes = rows.reduce((a, r) => a + r.est.minutes, 0);

  const warnings: Warning[] = [];
  const fmt = (m: number) => (m >= 120 ? `${(m / 60).toFixed(1)} h` : m < 1 ? `${Math.round(m * 60)} s` : `${Math.round(m)} min`);
  if (!rows.length) warnings.push({ tone: 'info', text: 'No live stages yet.' });
  if (teamMinutes > targetMinutes * 1.15)
    warnings.push({ tone: 'bad', text: `Over budget: about ${fmt(teamMinutes)} for a team of ${teamSize}, against your target of ${fmt(targetMinutes)}.` });
  else if (rows.length && teamMinutes < targetMinutes * 0.5)
    warnings.push({ tone: 'info', text: `Probably quick: about ${fmt(teamMinutes)} for a team of ${teamSize}, about half your target of ${fmt(targetMinutes)}.` });
  if (teamHighMinutes > targetMinutes * 1.5 && teamMinutes <= targetMinutes * 1.15)
    warnings.push({ tone: 'warn', text: `With bad luck it could stretch to ${fmt(teamHighMinutes)}.` });
  for (const r of rows) {
    const t = r.stage.title;
    const parallelShare = r.est.splittable ? r.est.minutes / Math.max(1, teamSize) : r.est.minutes;
    if (parallelShare > targetMinutes * 0.6) warnings.push({ tone: 'bad', stageId: r.stage.id, text: `“${t}” alone takes about ${fmt(parallelShare)} — most of your budget.` });
    else if (r.est.high != null && r.est.high >= r.est.minutes * 2.2 && r.est.high > 30)
      warnings.push({ tone: 'warn', stageId: r.stage.id, text: `“${t}” could run long: typically ${fmt(r.est.minutes)}, but a bad run is ${fmt(r.est.high)}.` });
    if (r.measured && r.measured.n >= 1 && r.source !== 'gm') {
      // Only worth mentioning when the gap is big in both relative and absolute terms.
      const ratio = r.measured.minutes / Math.max(0.1, r.est.minutes);
      if ((ratio > 1.6 || ratio < 0.5) && Math.abs(r.measured.minutes - r.est.minutes) >= 3)
        warnings.push({ tone: 'info', stageId: r.stage.id, text: `“${t}”: playtests took ${fmt(r.measured.minutes)}, the estimate says ${fmt(r.est.minutes)}. Consider using the measured time.` });
    }
  }
  const rough = rows.filter((r) => r.est.rough && r.source !== 'gm').length;
  if (rough) warnings.push({ tone: 'info', text: `${rough} stage${rough === 1 ? ' uses a rough guess' : 's use rough guesses'} — set your own estimate on ${rough === 1 ? 'it' : 'them'} for a better forecast.` });
  if (mode === 'board' && teamSize > 1 && sections.length && sections.every(([, rs]) => rs.length === 1))
    warnings.push({ tone: 'info', text: 'Every section has a single stage, so nobody can work in parallel. Remove some checkpoints to let them split up.' });

  return { rows, soloMinutes, teamMinutes, teamHighMinutes, phases: phaseRows, warnings };
}

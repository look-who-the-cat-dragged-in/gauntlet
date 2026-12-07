import { isStageModule, STAGE_CATEGORY_LABELS, type StageModule } from './types';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  STAGE REGISTRY — auto-discovered, never edited by hand
 * ─────────────────────────────────────────────────────────────────────────────
 * Every folder in src/stages/ with an index.ts whose default export is a
 * defineStage(...) module is a stage type. Folders starting with "_" (the
 * template) are skipped, as are kit folders without an index.ts (shared/).
 *
 * Vite resolves the glob at build time, so adding a folder is all it takes.
 */
const discovered = import.meta.glob<{ default?: unknown }>(['./*/index.ts', '!./_*/index.ts'], { eager: true });

/** Folder name from a glob key: "./answer/index.ts" → "answer". */
function folderOf(path: string): string {
  return path.split('/')[1] ?? path;
}

/** Valid type ids double as SQL function suffixes, so keep them boring. */
export const STAGE_TYPE_PATTERN = /^[a-z][a-z0-9_]{1,30}$/;

/** A problem found while loading plugins (shown in the Library, failed by the tests). */
export interface PluginProblem {
  folder: string;
  problem: string;
}

function load(): { modules: StageModule[]; problems: PluginProblem[] } {
  const modules: StageModule[] = [];
  const problems: PluginProblem[] = [];
  const seen = new Set<string>();

  for (const [path, mod] of Object.entries(discovered)) {
    const folder = folderOf(path);
    const m = mod.default;
    if (!isStageModule(m)) {
      problems.push({ folder, problem: 'index.ts has no default export made with defineStage(...).' });
      continue;
    }
    if (!STAGE_TYPE_PATTERN.test(m.type)) problems.push({ folder, problem: `type "${m.type}" must match ${STAGE_TYPE_PATTERN}.` });
    if (m.type !== folder) problems.push({ folder, problem: `type "${m.type}" should equal its folder name "${folder}".` });
    if (seen.has(m.type)) {
      problems.push({ folder, problem: `type "${m.type}" is declared twice; this copy is ignored.` });
      continue;
    }
    if (!m.templates?.length) problems.push({ folder, problem: 'needs at least one template.' });
    seen.add(m.type);
    modules.push(m);
  }

  // Category order follows STAGE_CATEGORY_LABELS; unknown categories go last.
  const catRank = (c: string) => {
    const i = Object.keys(STAGE_CATEGORY_LABELS).indexOf(c);
    return i < 0 ? 99 : i;
  };
  modules.sort(
    (a, b) => catRank(a.category) - catRank(b.category) || (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label),
  );

  if (problems.length && import.meta.env?.DEV) {
    for (const p of problems) console.error(`[stage plugin ${p.folder}] ${p.problem}`);
  }
  return { modules, problems };
}

const loaded = load();

/** Every installed stage type, sorted by category then order. Includes retired types. */
export const STAGE_MODULES: readonly StageModule[] = loaded.modules;

/** Problems found while loading stage plugins. Empty when everything is well-formed. */
export const STAGE_PLUGIN_PROBLEMS: readonly PluginProblem[] = loaded.problems;

const byType = new Map(STAGE_MODULES.map((m) => [m.type, m]));

/** The module for a type, or undefined if no such plugin is installed. */
export function stageModule(type: string): StageModule | undefined {
  return byType.get(type);
}

/** Types offered for new stages (everything that isn't retired). */
export function offeredStageModules(): StageModule[] {
  return STAGE_MODULES.filter((m) => !m.retired);
}

/** Offered types grouped by category, in display order. */
export function stageModulesByCategory(includeRetired = false): { category: string; label: string; modules: StageModule[] }[] {
  const groups = new Map<string, StageModule[]>();
  for (const m of STAGE_MODULES) {
    if (m.retired && !includeRetired) continue;
    const list = groups.get(m.category) ?? [];
    list.push(m);
    groups.set(m.category, list);
  }
  return [...groups].map(([category, modules]) => ({ category, label: STAGE_CATEGORY_LABELS[category] ?? category, modules }));
}

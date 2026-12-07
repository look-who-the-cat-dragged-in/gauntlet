import type { PluginProblem } from '../stages/registry';
import { isThemeModule, type ThemeModule } from './types';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  STYLE REGISTRY — auto-discovered, never edited by hand
 * ─────────────────────────────────────────────────────────────────────────────
 * Every folder in src/themes/ with an index.ts whose default export is a
 * defineTheme(...) module is a style. Folders starting with "_" are skipped;
 * kit folders (avatar/) have no index.ts and are ignored.
 */
const discovered = import.meta.glob<{ default?: unknown }>(['./*/index.ts', '!./_*/index.ts'], { eager: true });

/**
 * The style used when a puzzle's style is missing or unknown. It must always
 * be installed; the database default (game.campaigns.theme) matches it.
 */
export const DEFAULT_THEME_ID = 'classic';

export const THEME_ID_PATTERN = /^[a-z][a-z0-9_]{1,30}$/;

function load(): { themes: ThemeModule[]; problems: PluginProblem[] } {
  const themes: ThemeModule[] = [];
  const problems: PluginProblem[] = [];
  const seen = new Set<string>();
  for (const [path, mod] of Object.entries(discovered)) {
    const folder = path.split('/')[1] ?? path;
    const t = mod.default;
    if (!isThemeModule(t)) {
      problems.push({ folder, problem: 'index.ts has no default export made with defineTheme(...).' });
      continue;
    }
    if (!THEME_ID_PATTERN.test(t.id)) problems.push({ folder, problem: `id "${t.id}" must match ${THEME_ID_PATTERN}.` });
    if (t.id !== folder) problems.push({ folder, problem: `id "${t.id}" should equal its folder name "${folder}".` });
    if (seen.has(t.id)) {
      problems.push({ folder, problem: `id "${t.id}" is declared twice; this copy is ignored.` });
      continue;
    }
    seen.add(t.id);
    themes.push(t);
  }
  if (!seen.has(DEFAULT_THEME_ID)) problems.push({ folder: DEFAULT_THEME_ID, problem: 'the default style is missing.' });
  themes.sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label));
  if (problems.length && import.meta.env?.DEV) {
    for (const p of problems) console.error(`[style plugin ${p.folder}] ${p.problem}`);
  }
  return { themes, problems };
}

const loaded = load();

/** Every installed style, in picker order. Includes retired styles. */
export const THEMES: readonly ThemeModule[] = loaded.themes;

/** Problems found while loading style plugins. */
export const THEME_PLUGIN_PROBLEMS: readonly PluginProblem[] = loaded.problems;

const byId = new Map(THEMES.map((t) => [t.id, t]));

/** The style module for an id. Unknown ids fall back to the default style. */
export function themeModule(id: string | null | undefined): ThemeModule {
  return byId.get(id ?? DEFAULT_THEME_ID) ?? byId.get(DEFAULT_THEME_ID) ?? THEMES[0];
}

/** True when a style with this id is installed. */
export function hasTheme(id: string | null | undefined): boolean {
  return !!id && byId.has(id);
}

/** Styles offered for new puzzles (not retired). */
export function offeredThemes(): ThemeModule[] {
  return THEMES.filter((t) => !t.retired);
}

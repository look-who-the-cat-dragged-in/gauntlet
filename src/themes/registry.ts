import classic from './classic';
import escape from './escape';
import island from './island';
import type { ThemeModule } from './types';

/** Every puzzle theme, in the order the control panel offers them. */
export const THEMES: ThemeModule[] = [classic, island, escape];

const byId = new Map(THEMES.map((t) => [t.id, t]));

/** The theme module for an id (unknown ids fall back to classic). */
export function themeModule(id: string | null | undefined): ThemeModule {
  return byId.get(id ?? 'classic') ?? classic;
}

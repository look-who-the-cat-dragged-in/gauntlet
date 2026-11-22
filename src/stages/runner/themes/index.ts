import { minimal } from './minimal';
import { tungtung } from './tungtung';
import type { RunnerTheme } from './types';

/** Add a theme: write a RunnerTheme in this folder and list it here. */
export const THEMES: RunnerTheme[] = [tungtung, minimal];

export function getTheme(id: string | undefined): RunnerTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

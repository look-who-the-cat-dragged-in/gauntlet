import { Suspense, type ComponentType, type ReactNode } from 'react';
import { themeModule } from '../themes/registry';
import type { ThemeBoardProps } from '../themes/types';
import { CenteredSpinner } from '../ui';
import type { GameInfo } from './api';

/**
 * Picks the board for the puzzle's theme. Classic puzzles (and any theme
 * without its own board) get `fallback` — the original card board. Themed
 * boards are lazy-loaded so a classic puzzle never downloads island art.
 */
export function ThemedBoard({
  game,
  fallback,
  children,
}: {
  game: GameInfo;
  fallback: ReactNode;
  children: (Board: ComponentType<ThemeBoardProps>) => ReactNode;
}) {
  const Board = themeModule(game.theme).Board;
  if (!Board) return <>{fallback}</>;
  return <Suspense fallback={<CenteredSpinner />}>{children(Board as ComponentType<ThemeBoardProps>)}</Suspense>;
}

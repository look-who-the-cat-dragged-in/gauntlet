import { Suspense, type ComponentType, type ReactNode } from 'react';
import { themeModule } from '../themes/registry';
import type { ThemeBoardProps } from '../themes/types';
import { CenteredSpinner } from '../ui';
import type { GameInfo } from './api';

/**
 * Picks the board for the puzzle's style. Styles without a board of their
 * own (classic, for one) get `fallback` — the default card board. Style
 * boards are lazy-loaded, so a puzzle only downloads its own style's art.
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

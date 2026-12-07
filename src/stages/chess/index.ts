import { Crown } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';
import type { BoardSpec } from './rules';

export interface ChessPublic {
  body: string;
  board: BoardSpec;
}

export interface ChessView {
  board: BoardSpec;
}

export default defineStage<ChessPublic, Record<string, never>, ChessView>({
  type: 'chess',
  label: 'Solitaire chess',
  description: 'Every move must capture. Clear the board down to a single piece. Verified by the rules on the server — any valid solution counts.',
  icon: Crown,
  hue: 265,
  category: 'logic',
  order: 7,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  templates: [
    {
      id: 'solitaire',
      label: 'Solitaire chess',
      description: 'Design a board (or generate one that’s guaranteed solvable).',
      title: 'Last piece standing',
      config: () => ({
        public: {
          body: 'Every move must capture. Pieces move as they do in chess. Finish with one piece on the board.',
          board: {
            rows: 4,
            cols: 4,
            pieces: [
              { t: 'Q', r: 3, c: 3 },
              { t: 'R', r: 3, c: 0 },
              { t: 'P', r: 0, c: 0 },
              { t: 'B', r: 1, c: 1 },
            ],
          },
        },
        secret: {},
      }),
    },
  ],
  estimate({ public: p }) {
    const n = p.board?.pieces?.length ?? 4;
    const minutes = 2 + 0.6 * n ** 1.5;
    return { minutes, high: minutes * 2.5, rough: true, basis: `rough, for ${n} pieces` };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.board.rows}×${p.board.cols} board · ${p.board.pieces.length} pieces`;
  },
  issues({ public: p }) {
    return p.board.pieces.length >= 2 ? [] : ['Place at least two pieces.'];
  },
});

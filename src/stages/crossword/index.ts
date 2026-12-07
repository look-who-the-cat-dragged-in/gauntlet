import { LayoutGrid } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Mini crossword — a small grid (5×5 is the classic), your own clues. The
 * filled-in solution stays on the server; the team's letters are saved as
 * they type, so either of them can pick it up.
 */
export interface CrosswordPublic {
  body: string;
  width: number;
  height: number;
  /** Clue text by number. */
  across: Record<string, string>;
  down: Record<string, string>;
  /** After "Check": nothing but right/wrong, how many squares are wrong, or which ones. */
  feedback: 'none' | 'count' | 'cells';
}

export interface CrosswordSecret {
  /** Rows of letters; '#' for black squares. */
  solution: string[];
  attemptsPerMinute?: number | null;
}

export interface CrosswordView {
  body: string;
  width: number;
  height: number;
  /** Rows with '#' for black squares and '.' for open ones (no letters!). */
  shape: string[];
  across: Record<string, string>;
  down: Record<string, string>;
  feedback: CrosswordPublic['feedback'];
  /** The team's saved letters ('' for empty), row-major. */
  letters: string[];
}

export default defineStage<CrosswordPublic, CrosswordSecret, CrosswordView>({
  type: 'crossword',
  label: 'Mini crossword',
  description: 'A little crossword with your own clues — perfect for inside jokes. Letters save as they type.',
  icon: LayoutGrid,
  hue: 210,
  category: 'words',
  order: 3,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Letters are saved for the team — split the clues.',
  templates: [
    {
      id: 'mini',
      label: '5 × 5 mini',
      description: 'The classic size. A starter grid to overwrite.',
      title: 'The mini',
      config: () => ({
        public: {
          body: '',
          width: 5,
          height: 5,
          // A double word square (HEART · EMBER · ABUSE · RESIN · TREND read both ways) — replace with your own.
          across: { '1': 'It’s in the right place, hopefully', '6': 'Glowing bit in the fireplace', '7': 'Misuse', '8': 'Sticky stuff from a pine', '9': 'What’s going viral' },
          down: { '1': 'Valentine’s shape', '2': 'Last of the Yule log', '3': 'Misuse, as a privilege', '4': 'Sap from a Christmas tree', '5': 'Fad' },
          feedback: 'count',
        },
        secret: { solution: ['HEART', 'EMBER', 'ABUSE', 'RESIN', 'TREND'], attemptsPerMinute: 4 },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.width}×${p.height} · ${Object.keys(p.across ?? {}).length} across, ${Object.keys(p.down ?? {}).length} down`;
  },
  issues({ public: p, secret: s }) {
    const out: string[] = [];
    const rows = s.solution ?? [];
    if (rows.length !== p.height || rows.some((r) => r.length !== p.width)) out.push('Fill the whole grid.');
    if (rows.some((r) => /[^A-Z0-9#]/.test(r))) out.push('Every open square needs a letter.');
    return out;
  },
  describeLive(live: { filled?: number; open?: number; checks?: number }) {
    return [
      { label: 'Filled', value: `${live.filled ?? 0}/${live.open ?? '?'}` },
      { label: 'Checks', value: String(live.checks ?? 0) },
    ];
  },
  estimate({ public: p }) {
    const n = (p.width ?? 5) * (p.height ?? 5);
    return { minutes: Math.max(4, n / 4), high: n / 1.5, splittable: true, rough: true, basis: `${p.width}×${p.height} grid` };
  },
});

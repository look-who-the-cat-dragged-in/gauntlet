import { ScrollText } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

export interface WordwallPublic {
  body: string;
  prompt: string;
}

export interface WordwallSecret {
  text: string;
  target: number;
  source: 'generated' | 'custom';
  seed: number;
  words: number;
  punctuation: boolean;
  attemptsPerMinute?: number | null;
}

export interface WordwallView {
  prompt: string;
  k: number;
  d: string;
}

/** The editor has the full text; the stage list only gets the server's count. */
function countWords(text: string | undefined, fallback = 0): number {
  const t = (text ?? '').trim();
  return t ? t.split(/[ \t\r\n\f\v]+/).length : fallback;
}

export default defineStage<WordwallPublic, WordwallSecret, WordwallView>({
  type: 'wordwall',
  label: 'Wall of words',
  description: 'An enormous block of text. Find word number N by counting. Rendered so it can’t be searched, selected or copied.',
  icon: ScrollText,
  hue: 95,
  category: 'words',
  order: 5,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  templates: [
    {
      id: 'wall',
      label: 'Wall of words',
      description: 'Generate thousands of random words (or paste your own) and pick the word to find.',
      title: 'Count carefully',
      config: () => ({
        public: { body: 'Every word counts. Literally.', prompt: 'What is word #{n}?' },
        secret: { text: '', target: 1000, source: 'generated', seed: Math.floor(Math.random() * 2e9) + 1, words: 5000, punctuation: true, attemptsPerMinute: 3 },
      }),
    },
  ],
  estimate({ secret: s }) {
    // Counting at ~1.5 words a second, plus losing their place now and then.
    const target = Math.max(1, s.target ?? 1);
    const minutes = (target / 1.5 / 60) * 1.3 + 1;
    return { minutes, high: minutes * 1.8, basis: `counting to #${target.toLocaleString('en-US')}` };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ secret: s }, meta) {
    const n = countWords(s.text, meta?.wordCount);
    return `Word #${(s.target ?? 0).toLocaleString('en-US')} of ${n.toLocaleString('en-US')}`;
  },
  issues({ secret: s }, meta) {
    const n = countWords(s.text, meta?.wordCount);
    if (!n) return ['The wall is empty.'];
    if (!s.target || s.target < 1 || s.target > n) return [`Target must be between 1 and ${n}.`];
    return [];
  },
});

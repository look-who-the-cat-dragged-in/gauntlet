import { ArrowUpDown } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';
import { INGREDIENT_FOODS } from './foods';
import { NEW_RULE_SENTENCE } from './upgrade';

/**
 * Over / under — a streak game against a list of facts. Out of the box it's
 * "how many ingredients are in this?" (with a researched list of foods), but
 * any number works: calories, release years, your dad's age in each photo.
 *
 *   line   · "Fig bars: over or under 9.5 ingredients?"
 *   versus · "Which has more ingredients: fig bars or Skittles?"
 *
 * Get `streak` right in a row to solve it; a miss resets the streak. Each
 * question is drawn on the server, which also keeps every number until the
 * guess is in. Lines and pairings always leave a gap of at least `margin`,
 * so a recipe tweak or a different way of counting can't flip an answer.
 */
export type { OUItem, OUPublic, OUQuestion, OUSecret, OUView } from './types';
import type { OUPublic, OUSecret, OUView } from './types';

export default defineStage<OUPublic, OUSecret, OUView>({
  type: 'overunder',
  label: 'Over / under',
  description: 'Over or under? A streak game against a list of numbers — out of the box, how many ingredients are in everyday foods. Get 10 in a row.',
  icon: ArrowUpDown,
  hue: 95,
  category: 'logic',
  order: 5,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Each of you has your own streak — whoever gets there first solves it for the team.',
  templates: [
    {
      id: 'ingredients',
      label: 'Ingredient count (researched)',
      description: `${INGREDIENT_FOODS.length} everyday foods with EVERY ingredient counted (brackets, “and/or” oils, colors), checked against their current labels.`,
      title: 'Read the label',
      config: () => ({
        public: {
          body: `Health-food expert, are we? **Over or under** on the number of ingredients. Ten in a row and you’re through. ${NEW_RULE_SENTENCE}`,
          mode: 'line',
          streak: 10,
          unit: 'ingredients',
        },
        secret: { items: INGREDIENT_FOODS.map((x) => ({ ...x })), margin: 2 },
      }),
    },
    {
      id: 'versus',
      label: 'Which has more? (researched)',
      description: 'Same foods, head to head: which one has more ingredients?',
      title: 'Label vs label',
      config: () => ({
        public: { body: `Which has **more ingredients**? Ten in a row. ${NEW_RULE_SENTENCE}`, mode: 'versus', streak: 10, unit: 'ingredients' },
        secret: { items: INGREDIENT_FOODS.map((x) => ({ ...x })), margin: 3 },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p, secret: s }) {
    return `${s.items?.length ?? 0} items · ${p.streak} in a row · ${p.mode === 'versus' ? 'head to head' : 'over/under a line'}`;
  },
  issues({ secret: s, public: p }) {
    const out: string[] = [];
    if ((s.items?.length ?? 0) < 6) out.push('Add at least six items.');
    if (p.mode === 'versus') {
      const counts = (s.items ?? []).map((x) => x.count);
      const ok = counts.some((c) => counts.some((d) => Math.abs(c - d) >= (s.margin ?? 2)));
      if (!ok) out.push('No two items are far enough apart for head-to-head questions.');
    }
    return out;
  },
  describeLive(live: { best?: number; streaks?: Record<string, number> }) {
    return [{ label: 'Best streak', value: String(live.best ?? 0) }];
  },
  estimate({ public: p }) {
    const n = p.streak ?? 10;
    // A decent guesser is right ~70% of the time: expected tries for n in a row ≈ (1/p^n - 1) / (1 - p).
    const pr = 0.7;
    const tries = (Math.pow(1 / pr, n) - 1) / (1 - pr);
    return { minutes: Math.min(90, tries * 0.12), high: Math.min(180, tries * 0.3), basis: `${n} in a row at ~70% per guess` };
  },
});

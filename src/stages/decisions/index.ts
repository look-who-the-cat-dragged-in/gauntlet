import { Gavel } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';
import { MANAGER_DECK, MANAGER_METERS } from './deck';

/**
 * Decisions — you're in charge. People come to you one at a time with a
 * problem and two (or three) ways to handle it. Every choice nudges a few
 * meters (morale, budget…). Survive the run with the goal meter high enough
 * to win; let any meter hit zero and you're out. Effects stay on the server
 * until you've chosen, so you can't peek at the "right" answer.
 */
export type { DecisionCard, DecisionChoice, DecisionsPublic, DecisionsSecret, DecisionsView, Meter, PublicCard } from './types';
import type { DecisionsPublic, DecisionsSecret, DecisionsView } from './types';

export default defineStage<DecisionsPublic, DecisionsSecret, DecisionsView>({
  type: 'decisions',
  label: 'Decisions',
  description: 'You’re the boss: people bring you problems, you pick what to do, and the meters move. Keep everyone happy enough to the end of the run. Write your own cards.',
  icon: Gavel,
  hue: 25,
  category: 'logic',
  order: 4,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Each of you plays your own run — the first to win solves it for the team.',
  templates: [
    {
      id: 'manager',
      label: 'The Manager',
      description: `${MANAGER_DECK.length} office dilemmas to start from. Keep morale at 70+ through 12 decisions.`,
      title: 'The Manager',
      config: () => ({
        public: {
          body: 'Congratulations on the promotion! Your team has *questions*. Get through **12 decisions** with morale at **70 or more** — and don’t let anything hit zero.',
          meters: MANAGER_METERS.map((m) => ({ ...m })),
          goal: { meter: 'morale', target: 70 },
          rounds: 12,
          failAtZero: true,
        },
        secret: { cards: MANAGER_DECK.map((c) => ({ ...c, choices: c.choices.map((x) => ({ ...x, effects: { ...x.effects } })) })) },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p, secret: s }) {
    const goal = p.meters?.find((m) => m.id === p.goal?.meter);
    return `${s.cards?.length ?? 0} cards · ${p.rounds} per run · ${goal?.label ?? '?'} ≥ ${p.goal?.target}`;
  },
  issues({ public: p, secret: s }) {
    const out: string[] = [];
    if (!p.meters?.length) out.push('Add at least one meter.');
    if (!p.meters?.some((m) => m.id === p.goal?.meter)) out.push('Pick which meter has to end high.');
    if ((s.cards?.length ?? 0) < (p.rounds ?? 1)) out.push(`Add at least ${p.rounds} cards (one per decision in a run).`);
    return out;
  },
  describeLive(live: { best?: number; runs?: number }) {
    return [
      { label: 'Runs', value: String(live.runs ?? 0) },
      { label: 'Best goal meter', value: String(live.best ?? 0) },
    ];
  },
  estimate({ public: p }) {
    return { minutes: (p.rounds ?? 12) * 0.25 * 3, high: (p.rounds ?? 12) * 0.25 * 7, rough: true, basis: 'a few runs' };
  },
});

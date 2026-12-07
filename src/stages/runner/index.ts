import { Footprints } from 'lucide-react';
import { lazy } from 'react';
import { DEFAULT_PHYSICS, estimateSecondsToScore, normalizePhysics, type RunnerPhysics } from './engine/physics';
import { defineStage } from '../../sdk/define';

export interface RunnerPublic {
  body: string;
  theme: string;
  targetScore: number;
  difficulty: string;
  physics: RunnerPhysics;
}

export interface RunnerView {
  theme: string;
  targetScore: number;
  physics: RunnerPhysics;
  best: number;
  runs: number;
}

export default defineStage<RunnerPublic, Record<string, never>, RunnerView>({
  type: 'runner',
  label: 'Runner',
  description: 'An endless runner. Jump and duck past obstacles to hit a target score in a single run. Every run is replayed on the server.',
  icon: Footprints,
  hue: 12,
  category: 'action',
  order: 1,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  templates: [
    {
      id: 'runner',
      label: 'Score challenge',
      description: 'Reach the target score in one run. Swappable themes; tunable difficulty.',
      title: 'Keep running',
      config: () => ({
        public: {
          body: 'Space or ↑ to jump, ↓ to duck. On a phone, tap to jump and hold the duck button. Hit the target in a single run.',
          theme: 'tungtung',
          targetScore: 10000,
          difficulty: 'classic',
          physics: DEFAULT_PHYSICS,
        },
        secret: {},
      }),
    },
  ],
  describeLive(live: { best?: number; runs?: number; rejected?: number; lastScore?: number | null }) {
    const facts = [
      { label: 'Best', value: (live.best ?? 0).toLocaleString('en-US') },
      { label: 'Runs', value: String(live.runs ?? 0) },
    ];
    if (live.lastScore != null) facts.push({ label: 'Last', value: live.lastScore.toLocaleString('en-US') });
    if (live.rejected) facts.push({ label: 'Rejected', value: String(live.rejected) });
    return facts;
  },
  estimate({ public: p }) {
    // One perfect run, times how many runs people need to learn it.
    const perfect = estimateSecondsToScore(normalizePhysics(p.physics), p.targetScore) / 60;
    const runs = p.difficulty === 'relaxed' ? 3 : p.difficulty === 'brutal' ? 10 : 5;
    const minutes = 2 + perfect * runs * 0.6;
    return { minutes, high: minutes * 2.5, rough: true, basis: `${Math.round(perfect)} min perfect run × practice` };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    const mins = Math.round(estimateSecondsToScore(normalizePhysics(p.physics), p.targetScore) / 60);
    return `Score ${p.targetScore.toLocaleString('en-US')} · ${p.difficulty} · ≥${mins} min of perfect play`;
  },
  issues({ public: p }) {
    return p.targetScore >= 1 ? [] : ['Target score must be at least 1.'];
  },
});

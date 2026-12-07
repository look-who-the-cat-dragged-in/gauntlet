import { Signpost } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

export type InterstitialTone = 'calm' | 'taunt' | 'celebrate';

export interface InterstitialPublic {
  heading: string;
  body: string;
  buttonLabel: string;
  image: MediaItem | null;
  tone: InterstitialTone;
}

export interface InterstitialView extends Omit<InterstitialPublic, 'image'> {
  image: MediaItem | null;
}

const make = (heading: string, body: string, tone: InterstitialTone, buttonLabel = 'Continue') => () => ({
  public: { heading, body, buttonLabel, image: null, tone } satisfies InterstitialPublic,
  secret: {},
});

export default defineStage<InterstitialPublic, Record<string, never>, InterstitialView>({
  type: 'interstitial',
  label: 'Interlude',
  description: 'A message page between puzzles — progress updates, taunts, a breather. Solved by tapping the button.',
  icon: Signpost,
  hue: 210,
  category: 'story',
  order: 2,
  chrome: 'immersive',
  width: 'narrow',
  hasBody: false,
  templates: [
    {
      id: 'halfway',
      label: 'Progress check',
      description: 'Uses tokens to tell them how far along they are.',
      title: 'Progress check',
      config: make('{percent}% of the way there.', 'That’s {solved} down, {player}. Only {remaining} to go… probably.', 'calm', 'Keep going'),
    },
    {
      id: 'taunt',
      label: 'Taunt',
      description: 'A little psychological warfare.',
      title: 'A word of encouragement',
      config: make('Still here?', 'Impressive. Most people would have given up by now.', 'taunt', 'I’m not giving up'),
    },
    {
      id: 'blank',
      label: 'Blank interlude',
      description: 'Your words, your button.',
      title: 'Interlude',
      config: make('', '', 'calm'),
    },
  ],
  estimate() {
    return { minutes: 0.3, basis: 'a quick read' };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return p.heading ? `“${p.heading}”` : 'Message page';
  },
});

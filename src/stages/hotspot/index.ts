import { ScanSearch } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';
import type { Mask } from './mask';

/**
 * Find it — "Where's Waldo" with your own photos. Hide something in each
 * picture (edit it in, or just pick a sneaky detail), shade in where it is,
 * and they have to tap it. Pinch to zoom on phones. The shaded area never
 * leaves the server.
 */
export interface HotspotImage {
  id: string;
  image: MediaItem;
  /** "Find him in the crowd", per picture. */
  prompt: string;
}

export interface HotspotPublic {
  body: string;
  images: HotspotImage[];
  /** What they're looking for ("Tung Tung Tung Sahur"). */
  target: string;
}

export interface HotspotSecret {
  masks: Record<string, Mask>;
  attemptsPerMinute?: number | null;
}

export interface HotspotView {
  body: string;
  target: string;
  images: (HotspotImage & { found: boolean })[];
}

export default defineStage<HotspotPublic, HotspotSecret, HotspotView>({
  type: 'hotspot',
  label: 'Find it',
  description: 'Hide something in your photos, shade in where it is, and make them find it — one picture after another. Pinch-to-zoom on phones.',
  icon: ScanSearch,
  hue: 45,
  category: 'media',
  order: 1,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Found pictures count for the team — split them up if you can.',
  templates: [
    {
      id: 'sahur',
      label: 'Find the hidden guest',
      description: 'Upload photos with someone hidden in them and shade in where.',
      title: 'Who’s that?',
      config: () => ({
        public: { body: 'Someone snuck into the family photos. **Find them** in every picture.', images: [], target: 'the stowaway' },
        secret: { masks: {}, attemptsPerMinute: 8 },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.images?.length ?? 0} picture${p.images?.length === 1 ? '' : 's'} · find ${p.target || 'it'}`;
  },
  issues({ public: p, secret: s }) {
    const out: string[] = [];
    if (!p.images?.length) out.push('Add at least one picture.');
    if (p.images?.some((im) => !s.masks?.[im.id]?.rle || !/[1-9]/.test(s.masks[im.id].rle.split(',').filter((_, i) => i % 2).join('')))) out.push('Shade in the answer on every picture.');
    return out;
  },
  describeLive(live: { found?: number; total?: number }) {
    return [{ label: 'Found', value: `${live.found ?? 0}/${live.total ?? '?'}` }];
  },
  estimate({ public: p }) {
    const n = p.images?.length ?? 0;
    // No pictures yet: nothing to estimate (the game master's own guess is used).
    if (!n) return null;
    return { minutes: n * 2.5, high: n * 6, splittable: true, rough: true, basis: `${n} pictures` };
  },
});

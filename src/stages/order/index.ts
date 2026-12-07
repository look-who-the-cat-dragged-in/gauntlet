import { ArrowDownUp } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

/**
 * Put them in order — shuffle a list of things (films, photos, events…) and
 * have players put them back in the right order, e.g. by the date you
 * watched each film on Letterboxd. The right order never leaves the server:
 * players get the items shuffled, and only learn how many are in place.
 */
export interface OrderItem {
  id: string;
  label: string;
  /** Second line under the label (year, director…). */
  sub: string;
  image: MediaItem | null;
}

export interface OrderPublic {
  body: string;
  items: OrderItem[];
  /** A link they'll need (your Letterboxd diary, say). */
  link: { label: string; url: string } | null;
  /** 'count' = "5 of 12 in the right spot"; 'positions' = which ones; 'none' = just right / wrong. */
  feedback: 'count' | 'positions' | 'none';
  /** Labels for the two ends of the list. */
  topLabel: string;
  bottomLabel: string;
}

export interface OrderSecret {
  /** Item ids in the correct order. Kept in step with `items` by the editor. */
  order: string[];
  attemptsPerMinute?: number | null;
}

export interface OrderView {
  body: string;
  items: OrderItem[];
  link: OrderPublic['link'];
  feedback: OrderPublic['feedback'];
  topLabel: string;
  bottomLabel: string;
  best: number;
  tries: number;
}

const blank = (n: number): OrderItem[] => Array.from({ length: n }, (_, i) => ({ id: `o${i + 1}`, label: '', sub: '', image: null }));

export default defineStage<OrderPublic, OrderSecret, OrderView>({
  type: 'order',
  label: 'Put them in order',
  description: 'Shuffled items (posters, photos, events) that have to go back in the right order — by watch date, by age, by anything. Tap-to-swap, so it works on a phone.',
  icon: ArrowDownUp,
  hue: 200,
  category: 'words',
  order: 6,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Both of you can rearrange — but only one list gets submitted at a time.',
  templates: [
    {
      id: 'letterboxd',
      label: 'Films by watch date',
      description: 'Posters to put in the order you watched them. Link your Letterboxd diary so they can dig.',
      title: 'The diary',
      config: () => {
        const items = blank(8).map((x, i) => ({ ...x, label: `Film ${i + 1}` }));
        return {
          public: {
            body: 'I watched all of these this year. **In what order?** My diary is public — go snooping.',
            items,
            link: { label: 'My Letterboxd diary', url: 'https://letterboxd.com/' },
            feedback: 'count',
            topLabel: 'Watched first',
            bottomLabel: 'Watched last',
          },
          secret: { order: items.map((x) => x.id), attemptsPerMinute: 3 },
        };
      },
    },
    {
      id: 'blank',
      label: 'Anything in order',
      description: 'Your own items and your own rule.',
      title: 'In order',
      config: () => {
        const items = blank(5);
        return {
          public: { body: '', items, link: null, feedback: 'count', topLabel: 'First', bottomLabel: 'Last' },
          secret: { order: items.map((x) => x.id), attemptsPerMinute: 4 },
        };
      },
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.items?.length ?? 0} items · ${p.feedback === 'none' ? 'right/wrong only' : p.feedback === 'positions' ? 'marks each' : 'count in place'}`;
  },
  issues({ public: p, secret: s }) {
    const out: string[] = [];
    if ((p.items?.length ?? 0) < 2) out.push('Add at least two items.');
    if (p.items?.some((x) => !x.label.trim() && !x.image)) out.push('Every item needs a label or a picture.');
    if (!s.order || s.order.length !== p.items?.length) out.push('Save once more so the right order is recorded.');
    return out;
  },
  describeLive(live: { best?: number; tries?: number; total?: number }) {
    return [
      { label: 'Best', value: `${live.best ?? 0}/${live.total ?? '?'}` },
      { label: 'Tries', value: String(live.tries ?? 0) },
    ];
  },
  estimate({ public: p }) {
    const n = p.items?.length ?? 5;
    return { minutes: 2 + n * 1.2, high: 4 + n * 2.5, rough: true, basis: `${n} items to look up and sort` };
  },
});

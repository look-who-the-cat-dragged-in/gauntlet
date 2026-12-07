import { FileText } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

/**
 * Page — the plain, generic one. Your title, your words (markdown), optional
 * photos and a button. No moods, no theatrics: use it for instructions, a
 * welcome, a story beat, or anything you want to say in your own layout.
 */
export interface PagePublic {
  body: string;
  images: MediaItem[];
  buttonLabel: string;
}

export interface PageView {
  body: string;
  images: MediaItem[];
  buttonLabel: string;
}

const make = (body: string, buttonLabel = 'Continue') => () => ({
  public: { body, images: [], buttonLabel } satisfies PagePublic,
  secret: {},
});

export default defineStage<PagePublic, Record<string, never>, PageView>({
  type: 'page',
  label: 'Page',
  description: 'A plain page: your own title, text and photos, and a button to carry on. Instructions, a welcome, a story beat — anything.',
  icon: FileText,
  hue: 200,
  category: 'story',
  order: 1,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    { id: 'blank', label: 'Blank page', description: 'Start from nothing.', title: 'A page', config: make('') },
    {
      id: 'welcome',
      label: 'Welcome / how this works',
      description: 'Rules of the game before the first challenge.',
      title: 'Welcome',
      config: make(
        'Hello, {player} and {teammate}.\n\nEvery challenge on the board has to be solved before the last one appears. You can each take a different one — **splitting up is the fastest way through.**\n\nWhatever you find at the end is yours.',
        'Let’s go',
      ),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    const words = (p.body ?? '').trim().split(/\s+/).filter(Boolean).length;
    const photos = p.images?.length ? ` · ${p.images.length} photo${p.images.length === 1 ? '' : 's'}` : '';
    return `${words} word${words === 1 ? '' : 's'}${photos} · “${p.buttonLabel || 'Continue'}”`;
  },
  estimate({ public: p }) {
    // Reading speed ~200 words a minute, plus a moment for photos.
    const words = (p.body ?? '').trim().split(/\s+/).filter(Boolean).length;
    return { minutes: Math.max(0.5, words / 200 + (p.images?.length ?? 0) * 0.25), basis: 'reading time' };
  },
});

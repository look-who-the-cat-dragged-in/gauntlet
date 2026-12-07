import { MapPinned } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';
import type { Tiles } from '../../ui/map/MapView';
import { fmtDistance, DEFAULT_CENTER, M_PER_MILE, type Units } from './units';

/**
 * Pin the spot — a GeoGuessr-style hunt. Photos of a place; drop a pin on the
 * map within `radiusMeters` of the secret target. Misses can say how far off
 * they were. The whole team sees each other's pins.
 */
export interface GeoPublic {
  body: string;
  images: MediaItem[];
  center: { lat: number; lng: number };
  zoom: number;
  tiles: Tiles;
  units: Units;
  showDistance: boolean;
  showRadius: boolean;
}

export interface GeoSecret {
  target: { lat: number; lng: number } | null;
  radiusMeters: number;
  attemptsPerMinute?: number | null;
}

export interface GeoGuess {
  lat: number | string;
  lng: number | string;
  d: number | null;
  by: string | null;
}

export interface GeoView {
  body: string;
  images: MediaItem[];
  center: { lat: number; lng: number };
  zoom: number;
  tiles: Tiles;
  units: Units;
  showDistance: boolean;
  radiusMeters: number | null;
  best: number | null;
  guesses: GeoGuess[];
}

export default defineStage<GeoPublic, GeoSecret, GeoView>({
  type: 'geo',
  label: 'Pin the spot',
  description: 'Photos of a place; they drop a pin on a map and must land within the distance you set (say, a quarter mile). Misses can tell them how far off they are.',
  icon: MapPinned,
  hue: 135,
  category: 'media',
  order: 2,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Pins are shared, so the team can see where everyone has looked.',
  templates: [
    {
      id: 'local',
      label: 'Somewhere in King George',
      description: 'A local spot within a quarter mile, with hot/cold distances.',
      title: 'Where is this?',
      config: () => ({
        public: {
          body: 'Somewhere in King George. Drop a pin within a quarter mile.',
          images: [],
          center: DEFAULT_CENTER,
          zoom: 12,
          tiles: 'satellite',
          units: 'imperial',
          showDistance: true,
          showRadius: true,
        },
        secret: { target: null, radiusMeters: 0.25 * M_PER_MILE, attemptsPerMinute: 4 },
      }),
    },
  ],
  describeLive(live: { guesses?: number; best?: number | null }) {
    const facts = [{ label: 'Pins', value: String(live.guesses ?? 0) }];
    if (live.best != null) facts.push({ label: 'Closest', value: fmtDistance(live.best, 'imperial') });
    return facts;
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p, secret: s }) {
    return `${s.target ? 'Target set' : 'No target yet'} · within ${fmtDistance(s.radiusMeters ?? 402, p.units ?? 'imperial')}${p.images?.length ? ` · ${p.images.length} photo${p.images.length === 1 ? '' : 's'}` : ''}`;
  },
  issues({ secret: s }) {
    return s.target ? [] : ['Click the map to set the target.'];
  },
  estimate({ public: p, secret: s }) {
    // Hot/cold feedback turns it into a quick search; without it it's real detective work.
    const base = p.showDistance ? 6 : 15;
    const tight = (s.radiusMeters ?? 402) < 200 ? 1.6 : 1;
    return { minutes: base * tight, high: base * tight * 2.5, basis: p.showDistance ? 'with hot/cold distances' : 'no distance hints' };
  },
});

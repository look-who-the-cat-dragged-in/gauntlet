/** Geo-stage helpers. The generic map maths lives in src/lib/geo.ts. */
import { M_PER_FOOT, M_PER_MILE } from '../../lib/geo';

export { fmtDistance, haversine, M_PER_FOOT, M_PER_MILE, parseLatLng, type Units } from '../../lib/geo';

/** Radius presets, in metres. */
export const RADIUS_PRESETS = [
  { label: '100 ft', m: 100 * M_PER_FOOT },
  { label: '¼ mile', m: 0.25 * M_PER_MILE },
  { label: '½ mile', m: 0.5 * M_PER_MILE },
  { label: '1 mile', m: M_PER_MILE },
  { label: '5 miles', m: 5 * M_PER_MILE },
];

/**
 * Where a new geo stage's map starts. Plugin content — change it to wherever
 * your players are; the game master can move it per stage anyway.
 */
export const DEFAULT_CENTER = { lat: 38.2668, lng: -77.183 };

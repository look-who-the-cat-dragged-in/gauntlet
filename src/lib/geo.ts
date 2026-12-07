/**
 * Map maths shared by the core and any plugin: distances, units and parsing
 * the coordinates Google Maps copies. (haversine mirrors game.haversine_m.)
 */
export type Units = 'imperial' | 'metric';

export const M_PER_MILE = 1609.344;
export const M_PER_FOOT = 0.3048;

export function fmtDistance(m: number, units: Units): string {
  if (units === 'metric') return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 2 : 1)} km`;
  const mi = m / M_PER_MILE;
  if (mi < 0.1) return `${Math.round(m / M_PER_FOOT)} ft`;
  if (Math.abs(mi - 0.25) < 0.005) return '¼ mile';
  if (Math.abs(mi - 0.5) < 0.005) return '½ mile';
  return `${mi.toFixed(mi < 10 ? 2 : 1)} mi`;
}

export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** "48.8584, 2.2945" or "48.8584 2.2945" → { lat, lng } (what Google Maps copies). */
export function parseLatLng(text: string): { lat: number; lng: number } | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

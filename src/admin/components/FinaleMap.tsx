import { MapView } from '../../ui/map/MapView';

/** With no location set yet, the map starts on the whole world. */
const WORLD = { lat: 20, lng: 0 };

/**
 * Click-to-set map for a puzzle's finale location. Its own module so the map
 * library only loads when the puzzle's settings page asks for it.
 */
export default function FinaleMap({ lat, lng, onPick }: { lat: number | null; lng: number | null; onPick: (p: { lat: number; lng: number }) => void }) {
  const has = lat != null && lng != null;
  return (
    <MapView
      center={has ? { lat: lat!, lng: lng! } : WORLD}
      zoom={has ? 17 : 2}
      tiles="satellite"
      pins={has ? [{ lat: lat!, lng: lng!, kind: 'target', label: 'The prize' }] : []}
      onPick={onPick}
      height={320}
    />
  );
}

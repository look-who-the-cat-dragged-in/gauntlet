import { MapView } from '../../stages/geo/MapView';
import { KING_GEORGE } from '../../stages/geo/units';

/**
 * Click-to-set map for the finale location. Its own module so the map library
 * only loads when the Settings page asks for it.
 */
export default function FinaleMap({ lat, lng, onPick }: { lat: number | null; lng: number | null; onPick: (p: { lat: number; lng: number }) => void }) {
  const has = lat != null && lng != null;
  return (
    <MapView
      center={has ? { lat: lat!, lng: lng! } : KING_GEORGE}
      zoom={has ? 17 : 13}
      tiles="satellite"
      pins={has ? [{ lat: lat!, lng: lng!, kind: 'target', label: 'The prize' }] : []}
      onPick={onPick}
      height={320}
    />
  );
}

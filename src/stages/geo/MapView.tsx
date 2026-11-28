import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import s from './geo.module.css';

/**
 * A thin React wrapper around Leaflet. Markers are drawn as plain circles
 * (no image assets), so nothing breaks when the app is bundled.
 */
export type Tiles = 'map' | 'satellite';

export interface Pin {
  lat: number;
  lng: number;
  kind: 'guess' | 'pending' | 'target' | 'center';
  label?: string;
}

const TILE_LAYERS: Record<Tiles, { url: string; attribution: string; maxZoom: number }> = {
  map: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 19,
  },
};

const PIN_STYLE: Record<Pin['kind'], L.CircleMarkerOptions> = {
  guess: { radius: 6, color: '#1d1507', weight: 2, fillColor: '#f2826f', fillOpacity: 0.95 },
  pending: { radius: 9, color: '#1d1507', weight: 3, fillColor: '#f2b45a', fillOpacity: 1 },
  target: { radius: 8, color: '#ffffff', weight: 3, fillColor: '#2f7d50', fillOpacity: 1 },
  center: { radius: 4, color: '#2e64b8', weight: 2, fillColor: '#8fb8f2', fillOpacity: 0.9 },
};

export function MapView({
  center,
  zoom,
  tiles,
  pins = [],
  ring,
  onPick,
  onView,
  focus,
  height = 420,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  tiles: Tiles;
  pins?: Pin[];
  /** A circle to draw (the editor shows the accepted radius around the target). */
  ring?: { lat: number; lng: number; meters: number } | null;
  onPick?: (p: { lat: number; lng: number }) => void;
  onView?: (center: { lat: number; lng: number }, zoom: number) => void;
  /** Change `key` to move the map to this spot (e.g. after typing coordinates). */
  focus?: { lat: number; lng: number; zoom?: number; key: number } | null;
  height?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tileLayer = useRef<L.TileLayer | null>(null);
  const pinLayer = useRef<L.LayerGroup | null>(null);
  const pickRef = useRef(onPick);
  const viewRef = useRef(onView);
  pickRef.current = onPick;
  viewRef.current = onView;

  // Create the map once.
  useEffect(() => {
    if (!host.current || map.current) return;
    const m = L.map(host.current, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([center.lat, center.lng], zoom);
    pinLayer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    m.on('moveend', () => {
      const c = m.getCenter();
      viewRef.current?.({ lat: c.lat, lng: c.lng }, m.getZoom());
    });
    map.current = m;
    // Leaflet measures its container once; re-measure after layout settles.
    const t = window.setTimeout(() => m.invalidateSize(), 60);
    return () => {
      window.clearTimeout(t);
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap tiles.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    tileLayer.current?.remove();
    const t = TILE_LAYERS[tiles];
    tileLayer.current = L.tileLayer(t.url, { attribution: t.attribution, maxZoom: t.maxZoom }).addTo(m);
  }, [tiles]);

  // Jump somewhere on request.
  useEffect(() => {
    if (focus && map.current) map.current.setView([focus.lat, focus.lng], focus.zoom ?? map.current.getZoom());
  }, [focus?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redraw pins.
  useEffect(() => {
    const g = pinLayer.current;
    if (!g) return;
    g.clearLayers();
    if (ring) L.circle([ring.lat, ring.lng], { radius: ring.meters, color: '#2f7d50', weight: 2, fillOpacity: 0.12 }).addTo(g);
    for (const p of pins) {
      const mk = L.circleMarker([p.lat, p.lng], PIN_STYLE[p.kind]).addTo(g);
      if (p.label) mk.bindTooltip(p.label, { direction: 'top', offset: [0, -6] });
    }
  }, [pins, ring]);

  return <div ref={host} className={s.map} style={{ height }} />;
}

/**
 * PLUGIN SDK · map — a Leaflet map and geo maths. Its own entry point so the
 * map library only loads for plugins that use it.
 */
export { MapView, type Pin, type Tiles } from '../ui/map/MapView';
export { fmtDistance, haversine, M_PER_FOOT, M_PER_MILE, parseLatLng, type Units } from '../lib/geo';

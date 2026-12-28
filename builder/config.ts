/** What the map covers. Change these and run `npm run data` to build another city. */

/** Buildings, roads, water and parks: everything inside this box or inside the city boundary. */
export const BBOX = { south: 51.02, west: 71.24, north: 51.28, east: 71.66 };

/**
 * Elevation grids in local metres, see shared/projection.ts. They reach the main ridge in the
 * south and Talgar peak in the east. The fine one is for Blender; the browser gets the coarse
 * one, a square of 2^10 cells, because its mesh is a right-triangulated irregular network.
 */
export const TERRAIN = { west: -27000, south: -33000, step: 30, cols: 2241, rows: 1961 };
export const GROUND = { west: -27000, south: -33000, step: 64, cols: 1025, rows: 1025 };

/** OSM relation with the administrative boundary of Astana (admin_level=4). */
export const CITY = { name: 'Астана', adminLevel: '4' };

export const OSM_URL = 'https://download.geofabrik.de/asia/kazakhstan/kazakhstan-latest.osm.pbf';
export const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
export const TERRARIUM_ZOOM = 12;
export const USER_AGENT = 'astana-3d-build/0.1';

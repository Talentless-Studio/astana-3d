/**
 * What people look for and what is not one building: parks, campuses, markets, housing estates, the airport.
 * These are the named areas of OpenStreetMap. An area is left out when the index knows the same name already,
 * as a building inside it or as a district with house numbers, because those lead closer to a door.
 */
import { fold, streetName } from '../shared/address.ts';
import { keyOf, type Street } from './addresses.ts';
import { area, centroid, inside } from './geometry.ts';
import type { Shape } from './osm.ts';
import type { Tags } from './pbf.ts';

export interface Ground {
  ru: string;
  kk: string;
  en: string;
  old: string[];
  also: string[];
  x: number;
  y: number;
  /** negative for relations */
  id: number;
  hectares: number;
}

const KINDS: Record<string, RegExp> = {
  leisure: /^(park|garden|stadium|sports_centre|water_park|golf_course|nature_reserve|resort|beach_resort)$/,
  amenity: /^(university|college|school|kindergarten|hospital|clinic|marketplace|bus_station|theatre|research_institute|place_of_worship)$/,
  landuse: /^(residential|retail|commercial|cemetery|recreation_ground|winter_sports|religious)$/,
  tourism: /^(zoo|theme_park|museum|attraction|camp_site)$/,
  aeroway: /^aerodrome$/,
  natural: /^water$/,
  waterway: /^dam$/,
};

/** Everybody says it, OpenStreetMap does not. */
const CALLED: Record<string, string[]> = {
};

const values = (tags: Tags, test: RegExp) => [...new Set(Object.entries(tags).flatMap(([k, v]) => (test.test(k) ? v.split(';').map((s) => s.trim()) : [])))].filter(Boolean);

export function buildGrounds(areas: Shape[], named: { tags: Tags; x: number; y: number }[], streets: Street[]): Ground[] {
  const districts = new Map<string, Street[]>();
  for (const s of streets) {
    const { type } = streetName(s.ru);
    if (type !== null && type !== 'district') continue;
    for (const key of new Set([keyOf(s.ru), keyOf(s.kk)])) districts.set(key, [...(districts.get(key) ?? []), s]);
  }
  const grounds: Ground[] = [];
  const found = areas
    .filter(({ tags }) => tags.name && Object.entries(KINDS).some(([k, test]) => test.test(tags[k] ?? '')))
    .map((shape) => ({ shape, size: shape.polygons.reduce((s, [outer]) => s + Math.abs(area(outer)), 0) }))
    .sort((a, b) => b.size - a.size);
  for (const { shape, size } of found) {
    const { tags, polygons } = shape;
    const ru = tags['name:ru'] ?? tags.name;
    const names = [ru, tags['name:kk'] ?? tags.name, tags['name:en'] ?? ''];
    const same = new Set([tags.name, ...names].filter(Boolean).map(fold));
    const outer = polygons.map((p) => p[0]);
    if (named.some((b) => (same.has(fold(b.tags.name)) || same.has(fold(b.tags['name:ru'] ?? ''))) && outer.some((r) => inside(r, b.x, b.y)))) continue;
    const [x, y] = centroid(outer.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)));
    if (tags.landuse === 'residential' && [...new Set([ru, tags.name].map(keyOf))].some((key) => districts.get(key)?.some((s) => Math.hypot(s.x - x, s.y - y) < 3000))) continue;
    // one estate is often drawn in several pieces
    if (grounds.some((g) => fold(g.ru) === fold(ru) && Math.hypot(g.x - x, g.y - y) < 1500)) continue;
    const old = values(tags, /^old_name/).slice(0, 3);
    const also = [...(CALLED[ru] ?? []), ...values(tags, /^(short_name|loc_name|alt_name)(:ru|:kk|:en)?$/)].filter((n) => !names.includes(n) && !old.includes(n));
    grounds.push({ ru, kk: names[1], en: names[2], old, also: [...new Set(also)].slice(0, 4), x, y, id: (shape.relation ? -1 : 1) * shape.id, hectares: size / 1e4 });
  }
  return grounds;
}

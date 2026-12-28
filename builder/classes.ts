/** Which OSM lines and areas are drawn, and as what. The order is the class number in the files. */
import type { Tags } from './pbf.ts';

export const LINE_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'street', 'service', 'pedestrian', 'rail', 'aerialway', 'river', 'stream', 'canal'] as const;
export type LineClass = (typeof LINE_CLASSES)[number];

const HIGHWAY: Record<string, LineClass> = {
  motorway: 'motorway', motorway_link: 'motorway',
  trunk: 'trunk', trunk_link: 'trunk',
  primary: 'primary', primary_link: 'primary',
  secondary: 'secondary', secondary_link: 'secondary',
  tertiary: 'tertiary', tertiary_link: 'tertiary',
  residential: 'street', unclassified: 'street', living_street: 'street',
  service: 'service', busway: 'service',
  pedestrian: 'pedestrian',
};
const AERIAL = ['gondola', 'chair_lift', 'cable_car', 'mixed_lift'];
const WATERWAY: Record<string, LineClass> = { river: 'river', stream: 'stream', canal: 'canal' };

export function lineClass(tags: Tags): LineClass | null {
  if (tags.highway) return HIGHWAY[tags.highway] ?? null;
  if (tags.railway === 'rail' && tags.service === undefined) return 'rail';
  if (tags.aerialway && AERIAL.includes(tags.aerialway)) return 'aerialway';
  if (tags.waterway && tags.tunnel === undefined) return WATERWAY[tags.waterway] ?? null;
  return null;
}

/** What counts as a road in the statistics; driveways and car parks (`service`) are listed apart. */
export const ROAD_CLASSES: LineClass[] = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'street'];

export const AREA_CLASSES = ['water', 'park', 'wood', 'grass', 'cemetery'] as const;
export type AreaClass = (typeof AREA_CLASSES)[number];

/** Puddles that come and go are left out. One that has a name is a lake that is let down for the winter: it is drawn full. */
export const dry = (tags: Tags): boolean => tags.intermittent === 'yes' && !tags.name;

export function areaClass(tags: Tags): AreaClass | null {
  if (tags.natural === 'water' || tags.waterway === 'riverbank' || tags.landuse === 'reservoir') return dry(tags) ? null : 'water';
  if (tags.leisure === 'park' || tags.leisure === 'garden' || tags.leisure === 'golf_course' || tags.landuse === 'recreation_ground') return 'park';
  if (tags.natural === 'wood' || tags.landuse === 'forest') return 'wood';
  if (tags.landuse === 'cemetery' || tags.amenity === 'grave_yard') return 'cemetery';
  if (tags.landuse === 'grass' || tags.landuse === 'village_green' || tags.landuse === 'orchard' || tags.landuse === 'allotments') return 'grass';
  return null;
}

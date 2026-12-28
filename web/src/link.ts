/**
 * The state of the map in the address bar:
 * #43.23812,76.94551,420,180,22,w123456789,day,smog
 * latitude, longitude, metres to the eye, heading, tilt; then, in any order, a building of
 * OpenStreetMap (w = way, r = relation) or the word yurt, and the switches: day, smog, a season,
 * the weather, t17.5 for the hour, walk for somebody who stands there, apples for the map with
 * everything that is hidden. Any part may be missing. #eggs opens the sheet about what is hidden,
 * and the name of one of these things, #yeti, leads there.
 */
import { project, unproject } from '../../shared/projection.ts';
import { type Season, SEASONS, type Weather, WEATHERS } from './city/light.ts';
import type { Pose } from './city/rig.ts';

/** How somebody moves about: the map, on foot, on wings. */
export const WAYS = ['walk', 'fly'] as const;
export type Way = (typeof WAYS)[number];

export interface Link {
  pose: Partial<Pose> | null;
  /** negative for relations, as in the data files; 0 is the yurt, which OpenStreetMap does not have */
  house: number | null;
  day: boolean;
  smog: boolean;
  hour: number | null;
  season: Season | null;
  weather: Weather | null;
  way: Way | null;
  /** everything that is hidden hangs over the map */
  apples: boolean;
  /** the sheet about it is open; nobody finds that in the address bar, it is for whoever writes about the page */
  eggs: boolean;
  /** a word alone that means nothing here: perhaps one of the hidden things is called that */
  egg: string | null;
}

export function readLink(hash: string): Link {
  const link: Link = { pose: null, house: null, day: false, smog: false, hour: null, season: null, weather: null, way: null, apples: false, eggs: false, egg: null };
  const numbers: number[] = [];
  // some messengers write a comma as %2C
  for (const part of hash.replace(/^#/, '').replace(/%2c/gi, ',').split(',')) {
    const id = part.match(/^([wr])(\d{1,15})$/);
    const hour = part.match(/^t(\d{1,2}(\.\d{1,2})?)$/);
    if (id) link.house = (id[1] === 'r' ? -1 : 1) * Number(id[2]);
    else if (hour && Number(hour[1]) <= 24) link.hour = Number(hour[1]) % 24;
    else if (part === 'yurt') link.house = 0;
    else if (part === 'day') link.day = true;
    else if (part === 'smog') link.smog = true;
    else if (part === 'apples') link.apples = true;
    else if (part === 'eggs') link.eggs = true;
    else if (SEASONS.includes(part as Season)) link.season = part as Season;
    else if (WEATHERS.includes(part as Weather)) link.weather = part as Weather;
    else if (WAYS.includes(part as Way)) link.way = part as Way;
    else if (/^-?\d+(\.\d+)?$/.test(part) && numbers.length < 5) numbers.push(Number(part));
  }
  // the yurt is a house on the map, and somebody lives in it
  if (/^#?[a-z][a-z\d-]+$/.test(hash) && !Object.values(link).some(Boolean)) [link.egg, link.house] = [hash.replace('#', ''), null];
  const [lat, lon, distance, heading, tilt] = numbers;
  if (lat > 49 && lat < 53 && lon > 69 && lon < 74) {
    const [x, y] = project(lon, lat);
    link.pose = { x, y, ...(distance ? { distance } : {}), ...(heading !== undefined ? { heading } : {}), ...(tilt !== undefined ? { tilt } : {}) };
  }
  return link;
}

export type Rest = { house: number | null } & Partial<Omit<Link, 'pose' | 'house' | 'eggs' | 'egg'>>;

export function writeLink(pose: Pose, rest: Rest): string {
  const [lon, lat] = unproject(pose.x, pose.y);
  const parts = [lat.toFixed(5), lon.toFixed(5), Math.round(pose.distance), Math.round(pose.heading) % 360, Math.round(pose.tilt)].map(String);
  if (rest.house !== null) parts.push(rest.house ? `${rest.house < 0 ? 'r' : 'w'}${Math.abs(rest.house)}` : 'yurt');
  if (rest.way) parts.push(rest.way);
  if (rest.day) parts.push('day');
  if (rest.hour !== null && rest.hour !== undefined) parts.push(`t${Math.round(rest.hour * 10) / 10}`);
  if (rest.season) parts.push(rest.season);
  if (rest.weather && rest.weather !== 'clear') parts.push(rest.weather);
  if (rest.smog) parts.push('smog');
  if (rest.apples) parts.push('apples');
  return `#${parts.join(',')}`;
}

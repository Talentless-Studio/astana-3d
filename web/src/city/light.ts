/**
 * Where the sun stands over Astana and what that does to every colour: a clock, a season and
 * the weather go in, the uniforms of the sky, the light and the leaves come out. Knows nothing
 * about the graphics card, so that the tests can ask it anything.
 */
import { ORIGIN } from '../../../shared/projection.ts';
import type { Vec3 } from './ground.ts';

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];
export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow', 'storm', 'buran', 'fog'] as const;
export type Weather = (typeof WEATHERS)[number];

/** The day of the year that stands for a season: snow lies, the lilac is in bloom, the heat, the birches are yellow. */
const DAY: Record<Season, number> = { winter: 41, spring: 138, summer: 188, autumn: 268 };
/** Kazakhstan has lived in one time zone since March 2024. */
const ZONE = 5;
const RAD = Math.PI / 180;

/** Snow lies in Astana from November until the end of March. */
export const seasonOf = (month: number): Season => (month < 3 || month > 9 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn');

/** Unit vector to the sun: x east, y north, z up. `hour` is what the clocks of Astana show. Good to a third of a degree. */
export function sunAt(day: number, hour: number): Vec3 {
  const turn = (2 * Math.PI * (day - 1 + (hour - 12) / 24)) / 365.25;
  const tilt = 0.006918 - 0.399912 * Math.cos(turn) + 0.070257 * Math.sin(turn) - 0.006758 * Math.cos(2 * turn) + 0.000907 * Math.sin(2 * turn) - 0.002697 * Math.cos(3 * turn) + 0.00148 * Math.sin(3 * turn);
  const late = 229.18 * (0.000075 + 0.001868 * Math.cos(turn) - 0.032077 * Math.sin(turn) - 0.014615 * Math.cos(2 * turn) - 0.040849 * Math.sin(2 * turn)); // minutes
  const noon = 12 + ZONE - ORIGIN.lon / 15 - late / 60;
  const angle = (hour - noon) * 15 * RAD;
  const lat = ORIGIN.lat * RAD;
  return [-Math.cos(tilt) * Math.sin(angle), Math.sin(tilt) * Math.cos(lat) - Math.cos(tilt) * Math.sin(lat) * Math.cos(angle), Math.sin(tilt) * Math.sin(lat) + Math.cos(tilt) * Math.cos(lat) * Math.cos(angle)];
}

export const sunOf = (season: Season, hour: number): Vec3 => sunAt(DAY[season], hour);

/** Hour of sunset (or sunrise) of a season, for the marks on the clock. */
export function sunset(season: Season, rise = false): number {
  let [lo, hi] = rise ? [2, 12] : [12, 23];
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (sunOf(season, mid)[2] > -0.0145 === rise) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export interface Light {
  sun: Vec3;
  moon: Vec3;
  /** what a surface gets that faces them */
  sunLight: Vec3;
  moonLight: Vec3;
  /** the sky: zenith, lower part, horizon, around the sun, over the place where it went down */
  top: Vec3;
  low: Vec3;
  rim: Vec3;
  glow: Vec3;
  dusk: Vec3;
  /** light from above and from below on anything */
  up: Vec3;
  down: Vec3;
  /** street lamps and windows, 0..1 */
  lamps: number;
  stars: number;
  exposure: number;
  /** clouds: how much of the sky, colour of the lit and of the dark side */
  cover: number;
  cloudLit: Vec3;
  cloudDark: Vec3;
  /** how much thicker than usual the air is; fog: share lost per metre at the ground */
  haze: number;
  fog: number;
  /** 0..1 */
  wet: number;
  rain: number;
  flakes: number;
  /** 0..1, for the trees and the flakes */
  wind: number;
}

/** The colours by the height of the sun, in degrees. Between two rows they are mixed on a logarithmic scale. */
interface Row {
  at: number;
  top: Vec3;
  low: Vec3;
  rim: Vec3;
  glow: Vec3;
  dusk: Vec3;
  up: Vec3;
  down: Vec3;
  sun: Vec3;
  moon: Vec3;
  exposure: number;
  lamps: number;
  stars: number;
}
const N: Vec3 = [1e-5, 1e-5, 1e-5];
const ROWS: Row[] = [
  { at: -17, top: [0.0011, 0.0022, 0.0082], low: [0.0042, 0.0092, 0.028], rim: [0.011, 0.018, 0.0385], glow: N, dusk: [0.034, 0.013, 0.014], up: [0.0052, 0.0084, 0.019], down: [0.0008, 0.0011, 0.0022], sun: N, moon: [0.082, 0.122, 0.232], exposure: 3.0, lamps: 1, stars: 1 },
  { at: -10, top: [0.003, 0.0066, 0.024], low: [0.011, 0.021, 0.06], rim: [0.03, 0.037, 0.066], glow: N, dusk: [0.16, 0.062, 0.044], up: [0.011, 0.018, 0.04], down: [0.002, 0.003, 0.006], sun: N, moon: [0.066, 0.1, 0.19], exposure: 3.0, lamps: 1, stars: 0.75 },
  { at: -5, top: [0.016, 0.036, 0.118], low: [0.046, 0.08, 0.196], rim: [0.135, 0.125, 0.175], glow: N, dusk: [0.62, 0.24, 0.115], up: [0.042, 0.064, 0.13], down: [0.011, 0.014, 0.024], sun: N, moon: [0.02, 0.03, 0.058], exposure: 2.75, lamps: 1, stars: 0.12 },
  { at: -1.2, top: [0.044, 0.095, 0.265], low: [0.135, 0.185, 0.33], rim: [0.4, 0.3, 0.285], glow: [0.05, 0.02, 0.008], dusk: [0.92, 0.4, 0.17], up: [0.118, 0.15, 0.255], down: [0.045, 0.046, 0.06], sun: [0.05, 0.016, 0.005], moon: [0.004, 0.006, 0.012], exposure: 2.3, lamps: 0.75, stars: 0.004 },
  { at: 2.5, top: [0.066, 0.15, 0.4], low: [0.225, 0.325, 0.53], rim: [0.66, 0.55, 0.49], glow: [1.1, 0.52, 0.2], dusk: [0.3, 0.14, 0.06], up: [0.19, 0.245, 0.4], down: [0.1, 0.088, 0.08], sun: [2.0, 0.98, 0.4], moon: N, exposure: 2.0, lamps: 0.12, stars: N[0] },
  { at: 9, top: [0.078, 0.192, 0.515], low: [0.3, 0.47, 0.76], rim: [0.77, 0.77, 0.8], glow: [1.05, 0.66, 0.33], dusk: N, up: [0.255, 0.36, 0.6], down: [0.19, 0.17, 0.155], sun: [3.5, 2.6, 1.7], moon: N, exposure: 1.84, lamps: 0.004, stars: N[0] },
  { at: 19, top: [0.085, 0.215, 0.56], low: [0.34, 0.55, 0.88], rim: [0.8, 0.88, 0.98], glow: [1.0, 0.66, 0.36], dusk: N, up: [0.3, 0.44, 0.74], down: [0.26, 0.24, 0.23], sun: [4.1, 3.42, 2.62], moon: N, exposure: 1.75, lamps: N[0], stars: N[0] },
  { at: 42, top: [0.074, 0.2, 0.56], low: [0.31, 0.54, 0.91], rim: [0.76, 0.89, 1.02], glow: [0.72, 0.56, 0.38], dusk: N, up: [0.34, 0.48, 0.78], down: [0.33, 0.315, 0.29], sun: [4.9, 4.42, 3.8], moon: N, exposure: 1.52, lamps: N[0], stars: N[0] },
  { at: 70, top: [0.062, 0.178, 0.53], low: [0.28, 0.51, 0.9], rim: [0.72, 0.87, 1.02], glow: [0.6, 0.5, 0.38], dusk: N, up: [0.36, 0.5, 0.78], down: [0.36, 0.345, 0.315], sun: [5.3, 4.92, 4.35], moon: N, exposure: 1.42, lamps: N[0], stars: N[0] },
];

const mixLog = (a: number, b: number, t: number) => Math.exp(Math.log(a) * (1 - t) + Math.log(b) * t);
const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const bright = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** cover, haze, fog, wet, rain, flakes, wind */
const SKY: Record<Weather, [number, number, number, number, number, number, number]> = {
  clear: [0.1, 1, 0, 0, 0, 0, 0.25],
  cloudy: [0.52, 1.1, 0, 0, 0, 0, 0.4],
  rain: [0.94, 2.4, 0.00016, 1, 0.75, 0, 0.5],
  snow: [0.92, 3, 0.0007, 0, 0, 1, 0.3],
  storm: [1, 3, 0.0003, 1, 1, 0, 1],
  // the blizzard of the steppe: the snow flies sideways and the next house is gone
  buran: [0.955, 3, 0.0042, 0, 0, 1, 1],
  fog: [0.7, 2, 0.0062, 0.35, 0, 0, 0.1],
};

/** The moon over the steppe. It stands still: it is a lamp, not a clock. */
export const MOON: Vec3 = [-0.66, 0.52, 0.3];

/** Everything between two states of the weather is a state too: `share` runs from `was` to `weather`. */
export function lightAt(sun: Vec3, weather: Weather, was: Weather = weather, share = 1): Light {
  const height = Math.asin(Math.min(Math.max(sun[2], -1), 1)) / RAD;
  let i = 0;
  while (i < ROWS.length - 2 && height > ROWS[i + 1].at) i++;
  const [a, b] = [ROWS[i], ROWS[i + 1]];
  const t = Math.min(Math.max((height - a.at) / (b.at - a.at), 0), 1);
  const at = (k: 'top' | 'low' | 'rim' | 'glow' | 'dusk' | 'up' | 'down' | 'sun' | 'moon'): Vec3 => [0, 1, 2].map((c) => mixLog(a[k][c], b[k][c], t)) as Vec3;
  const [cover, haze, fog, wet, rain, flakes, wind] = SKY[weather].map((v, k) => mix(SKY[was][k], v, share));

  const sky = { top: at('top'), low: at('low'), rim: at('rim') };
  const light = { sun: at('sun'), moon: at('moon'), up: at('up'), down: at('down') };
  // a closed sky: one grey dome, a little darker than the blue one, and hardly any sun behind it
  const closed = smooth(0.55, 0.97, cover);
  // the clouds of a storm are so thick that it gets dark by day, blue like slate, and the windows are lit
  const heavy = smooth(0.945, 1, cover);
  const grey = bright(sky.low) * mix(0.95, 0.27, heavy);
  const dome = (k: number): Vec3 => [grey * mix(0.94, 0.78, heavy) * k, grey * k, grey * mix(1.1, 1.26, heavy) * k];
  const veil = (1 - 0.18 * smooth(0.2, 0.6, cover)) * (1 - 0.965 * closed);
  const upGrey = (bright(light.up) * 1.15 + bright(light.sun) * 0.105) * mix(1, 0.46, heavy);
  const lit = mix3(times(mix3(light.sun, sky.rim, 0.35), 0.3), dome(1.25), closed);
  // at night clouds and fog give the light of the city back: under them it never gets quite dark
  const lamps = Math.min(mixLog(Math.max(a.lamps, 1e-4), Math.max(b.lamps, 1e-4), t) + 0.55 * closed * smooth(16, 3, height) + 0.45 * heavy * smooth(60, 20, height), 1);
  const back = Math.max(closed, smooth(0, 0.003, fog)) * lamps * smooth(4, -6, height);
  return {
    sun,
    moon: MOON,
    sunLight: times(light.sun, veil),
    moonLight: times(light.moon, veil),
    top: mix3(sky.top, dome(0.82), closed),
    low: mix3(sky.low, dome(1), closed),
    rim: mix3(sky.rim, dome(1.12), closed * 0.9),
    glow: times(at('glow'), 1 - closed),
    dusk: times(at('dusk'), 1 - 0.85 * closed),
    up: mix3(light.up, [upGrey * 0.95, upGrey, upGrey * 1.08], closed).map((v, k) => v + [0.03, 0.0195, 0.0115][k] * back) as Vec3,
    down: mix3(light.down, times([1, 1, 1], upGrey * 0.42), closed),
    lamps,
    stars: mixLog(a.stars, b.stars, t) * (1 - closed),
    exposure: mixLog(a.exposure, b.exposure, t) * mix(1, 1.22, closed),
    cover,
    cloudLit: [lit[0] + sky.rim[0] * 0.35 * (1 - closed), lit[1] + sky.rim[1] * 0.35 * (1 - closed), lit[2] + sky.rim[2] * 0.35 * (1 - closed)],
    cloudDark: mix3(times(sky.low, 0.8), dome(0.72), closed),
    haze,
    fog,
    wet,
    rain,
    flakes,
    wind,
  };
}

/** What grows and what lies on the ground. Colours are linear, the way the shaders want them. */
export interface Growth {
  /** metres above the sea; higher up there is snow. The city lies at 350 m */
  snowLine: number;
  /** crowns: colour and how full they are */
  leaf: Vec3;
  leaves: number;
  /** a second colour that some trees have */
  leaf2: Vec3;
  /** blossom, 0..1 */
  bloom: number;
  /** grass in the city and on the steppe, and high up */
  grass: Vec3;
  meadow: Vec3;
  /** dead leaves on the ground, 0..1 */
  litter: number;
  /** water runs in the ditches */
  flow: number;
}
export const GROWTH: Record<Season, Growth> = {
  winter: { snowLine: -3000, leaf: [0.09, 0.07, 0.055], leaves: 0, leaf2: [0.1, 0.075, 0.06], bloom: 0, grass: [0.17, 0.145, 0.085], meadow: [0.19, 0.16, 0.095], litter: 0.15, flow: 0 },
  // the steppe is green until June…
  spring: { snowLine: 2150, leaf: [0.082, 0.124, 0.034], leaves: 0.8, leaf2: [0.112, 0.146, 0.048], bloom: 0.5, grass: [0.078, 0.108, 0.036], meadow: [0.104, 0.122, 0.052], litter: 0.05, flow: 1 },
  // …and yellow after it
  summer: { snowLine: 3650, leaf: [0.034, 0.064, 0.021], leaves: 1, leaf2: [0.05, 0.079, 0.028], bloom: 0, grass: [0.176, 0.146, 0.072], meadow: [0.071, 0.098, 0.037], litter: 0, flow: 1 },
  autumn: { snowLine: 2900, leaf: [0.27, 0.178, 0.034], leaves: 0.8, leaf2: [0.226, 0.118, 0.028], bloom: 0, grass: [0.172, 0.139, 0.072], meadow: [0.176, 0.142, 0.07], litter: 1, flow: 0.6 },
};

export function growthBetween(from: Season, to: Season, share: number): Growth {
  const [a, b] = [GROWTH[from], GROWTH[to]];
  if (share >= 1 || a === b) return b;
  const v = <K extends keyof Growth>(k: K) => (Array.isArray(a[k]) ? mix3(a[k] as Vec3, b[k] as Vec3, share) : mix(a[k] as number, b[k] as number, share)) as Growth[K];
  return { snowLine: mix(Math.max(a.snowLine, 200), Math.max(b.snowLine, 200), share), leaf: v('leaf'), leaves: v('leaves'), leaf2: v('leaf2'), bloom: v('bloom'), grass: v('grass'), meadow: v('meadow'), litter: v('litter'), flow: v('flow') };
}

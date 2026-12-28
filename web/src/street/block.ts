/**
 * One block of 125 by 125 metres, made of the plan: the ground with its roads, pavements and
 * lawns as textures, kerbs, aryks, fences and road paint as triangles, and a list of all the
 * things that stand there. Works without a page and without a graphics card.
 *
 * OpenStreetMap knows the axis of a road and rarely more. What lies beside it follows from
 * the rules of Astana: kerb, a strip with lamps, a row of trees, the pavement. Nobody has dug aryks here.
 */
import { BACKWARDS, BRIDGE, FIELD, LIT, MARKED, ONEWAY, ROUND, SIGNALS, SPOT, WAY } from '../../../shared/street.ts';
import { type GroundData, drawnAt, groundAt } from '../city/ground.ts';
import { basin } from './basins.ts';
import { bridges, dry, flow } from './channel.ts';
import { carried, Mold, type Solid, type Stuff, type Tone } from './mold.ts';
import { type Area, BLOCK, HALL, type Home, isGreen, PARKED, type Plan, type Road } from './plan.ts';
import { furnish, type Sign } from './walls.ts';
import { fence, gasline, gateway, open, pillar, type Site, type Station, supply, wires } from './lines.ts';
import { type Around, settle, toys } from './places.ts';
import { inFace, inSight, type Sight, sightsNear } from './sights.ts';
import { along, chance, contour, type Field, type Grid, holds, length, type Line, nearest, sample, soften, splat, splatArea, split, thin, within } from './raster.ts';

/** The aryk, metres from the edge of the road. The shader cuts it out of the ground. */
export const ARYK = [1.05, 1.55] as const;
/** What the road and the path channels can tell, metres to each side of the edge. */
export const SPAN = 2;
/** The same for walls. */
export const WALL_SPAN = 6;
const REACH = 8;

export interface Setup {
  /** texels along a block, a power of two */
  texels: number;
  /** squares of the ground mesh along a block */
  cells: number;
  /** where trees would stand in the way */
  sights: Sight[];
  /** where they would grow into a rope */
  swaths?: Sight[];
}

export interface BlockData {
  x: number;
  y: number;
  z: number;
  /** road edge, path edge, wall, green */
  near: Uint8Array<ArrayBuffer>;
  /** half as sharp: bare earth, paving stones, aryk, flowers */
  kind: Uint8Array<ArrayBuffer>;
  /** half as sharp: paint on the ground and how much of it */
  tint: Uint8Array<ArrayBuffer>;
  /** half as sharp, for feet: 1/64 m to the next thing one cannot walk through */
  solid: Uint8Array<ArrayBuffer>;
  /** ROOFS by ROOFS, for wings: metres from the ground to the highest roof */
  roofs: Uint8Array<ArrayBuffer>;
  /** the ground mesh: height over `z`, slope to the east, slope to the north, how much higher the map draws it */
  ground: Float32Array<ArrayBuffer>;
  still: Solid;
  marks: Solid;
  /** by kind, THING numbers each */
  things: Record<string, Float32Array<ArrayBuffer>>;
  /** where people walk */
  walks: Float32Array<ArrayBuffer>[];
  /** what is written on the walls */
  signs: Sign[];
  /** PLATE numbers each */
  plates: Float32Array<ArrayBuffer>;
  /** where birds sit on the ground, FLOCK numbers each (birds.ts) */
  flocks: Float32Array<ArrayBuffer>;
}

/** Squares along a block in the picture of the roofs, and metres in one step of it. */
export const ROOFS = 32;
export const ROOF_STEP = 1.5;

/** x, y, z, turn (clockwise from north), size, tone 0..1, two more that every kind reads in its own way */
export const THING = 8;

interface Trait {
  kerb: boolean;
  lamp: number;
  tall: number;
  gap: number;
  aryk: boolean;
  tree: number;
  /** middle and half width of the pavement, 0 = none */
  walk: number;
  half: number;
  fence: number;
  park: number;
}
const NONE: Trait = { kerb: false, lamp: 0, tall: 0, gap: 0, aryk: false, tree: 0, walk: 0, half: 0, fence: 0, park: 0 };

function traitOf(r: Road | undefined): Trait {
  if (!r) return NONE;
  const small = r.homes > 0.55;
  if (r.way <= WAY.trunk) return { ...NONE, kerb: true, lamp: 0.8, tall: 10, gap: 34 };
  if (r.country) return r.flags & LIT ? { ...NONE, lamp: 0.9, tall: 8, gap: 42 } : NONE;
  if (r.high) return r.way <= WAY.tertiary ? { ...NONE, kerb: true, lamp: 0.65, tall: 9, gap: 36, walk: 2.6, half: 1.1 } : { ...NONE, kerb: r.way === WAY.street, fence: small && r.way !== WAY.track ? 2 : 0 };
  if (r.way <= WAY.secondary) return { kerb: true, lamp: 0.65, tall: 9.5, gap: 32, aryk: false, tree: 2.4, walk: 4.7, half: 1.55, fence: small ? 7.4 : 0, park: 0 };
  if (r.way === WAY.tertiary) return { kerb: true, lamp: 0.65, tall: 9, gap: 34, aryk: false, tree: 2.35, walk: 4.3, half: 1.2, fence: small ? 6.6 : 0, park: small ? 0.12 : 0.34 };
  if (r.way === WAY.street) return small ? { ...NONE, lamp: 0.8, tall: 7, gap: 38, fence: 2.6, park: 0.1 } : { kerb: true, lamp: 0.65, tall: 8, gap: 36, aryk: false, tree: 2.3, walk: 4.1, half: 1.0, fence: 0, park: 0.42 };
  return { ...NONE, kerb: !small && r.way !== WAY.track, fence: small && r.way === WAY.service ? 1.6 : 0 };
}

const lanesOf = (r: Road) => r.lanes || (r.way <= WAY.primary ? 4 : 2);

/** On which sides of a street cars are parked: 1 = to the left of the way it is drawn, 2 = to the right, 3 = on both. The lanes between them have to stay wide enough to drive on. */
export function parkingOf(r: Road): number {
  if (!traitOf(r).park) return 0;
  const lanes = Math.max(lanesOf(r), r.flags & (ONEWAY | ROUND) ? 1 : 2);
  const wide = (sides: number) => (2 * r.half - sides * PARKED) / lanes;
  if (wide(2) > 2.2) return 3;
  if (wide(1) < 2.2) return 0;
  // the south and the east side of a street, whichever way its pieces are drawn
  const n = r.x.length - 1;
  return (r.x[n] - r.x[0]) * 0.6 + (r.y[n] - r.y[0]) * 0.8 > 0 ? 2 : 1;
}

const CONCRETE: Tone = [0.36, 0.35, 0.33];
const WHITE: Tone = [0.72, 0.72, 0.7];
const YELLOW: Tone = [0.7, 0.47, 0.06];
/** sheet metal, as sold in every yard along Raiymbek avenue */
const SHEETS: Tone[] = [[0.105, 0.045, 0.028], [0.03, 0.085, 0.05], [0.13, 0.02, 0.02], [0.36, 0.3, 0.2], [0.05, 0.09, 0.16], [0.24, 0.24, 0.24], [0.09, 0.06, 0.04]];
const BRICKS: Tone[] = [[0.3, 0.13, 0.08], [0.45, 0.33, 0.19], [0.36, 0.17, 0.11]];
const RUBBER: Tone[] = [[0.3, 0.09, 0.055], [0.07, 0.2, 0.12], [0.06, 0.14, 0.27], [0.42, 0.27, 0.08]];
/** A track as big as this is for horses, and they do not run on rubber. */
const raced = ({ field, box }: Area) => field === FIELD.running && Math.max(box[2] - box[0], box[3] - box[1]) > 330;

let scratch: { size: number; road: Field; walk: Field; wall: Field; green: Field; earth: Field; stones: Field; cut: Field; bloom: Field; paint: Field; trade: Field; owner: Int16Array; path: Int16Array; colour: Uint8Array } | null = null;

export function buildBlock(plan: Plan, bx: number, by: number, ground: GroundData, setup: Setup): BlockData {
  const N = setup.texels;
  const step = BLOCK / N;
  const pad = Math.round(3.9 / step);
  const size = N + 2 * pad;
  const [x0, y0] = [bx * BLOCK, by * BLOCK];
  const g: Grid = { size, step, x: x0 + (0.5 - pad) * step, y: y0 + (0.5 - pad) * step };
  const across = Math.round(2000 / BLOCK);
  const no = (by * BLOCK - plan.y) / BLOCK * across + (bx * BLOCK - plan.x) / BLOCK;
  /** with the landmarks: nothing may stand inside of them, but their walls and stairs are known from the model (feet.ts) */
  const all = plan.near.homes[no].map((i) => plan.homes[i]);
  const near = { roads: plan.near.roads[no], areas: plan.near.areas[no].map((i) => plan.areas[i]), things: plan.near.things[no].map((i) => plan.things[i]), all, homes: all.filter((h) => !h.mark) };
  const level = (x: number, y: number) => groundAt(ground, x, y);
  const middle = level(x0 + BLOCK / 2, y0 + BLOCK / 2);
  const inside = (x: number, y: number) => x >= x0 && x < x0 + BLOCK && y >= y0 && y < y0 + BLOCK;

  if (scratch?.size !== size) {
    const f = () => new Float32Array(size * size);
    scratch = { size, road: f(), walk: f(), wall: f(), green: f(), earth: f(), stones: f(), cut: f(), bloom: f(), paint: f(), trade: f(), owner: new Int16Array(size * size), path: new Int16Array(size * size), colour: new Uint8Array(size * size * 3) };
  }
  const { road, walk, wall, green, earth, stones, cut, bloom, paint, trade, owner, path, colour } = scratch;
  for (const f of [road, walk, wall]) f.fill(-REACH);
  wall.fill(-WALL_SPAN);
  green.fill(0.5);
  for (const f of [earth, stones, cut, bloom, paint, trade]) f.fill(0);
  owner.fill(-1);
  path.fill(-1);

  const still = new Mold(x0, y0, middle);
  const marks = new Mold(x0, y0, middle);
  const things: Record<string, number[]> = {};
  const put = (kind: string, x: number, y: number, turn: number, scale = 1, tone = chance(x * 10, y * 10, 7), a = 0, b = 0, lift = 0) => {
    if (inside(x, y)) (things[kind] ??= []).push(x, y, level(x, y) + lift, turn, scale, tone, a, b);
  };
  /** things in the way: x, y, radius */
  const stops: number[] = [];
  const hedges: { line: Line; half: number }[] = [];

  // ---------------------------------------------------------------- distances

  const FIRST_AREA = 20000;
  const over = bridges(plan, level);
  for (const [no, i] of near.roads) {
    const r = plan.roads[no];
    const [ax, ay, bx2, by2] = [r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]];
    // a path over a road needs stairs, not ground; everything that leads over water keeps it (channel.ts)
    if (r.flags & BRIDGE && r.way > WAY.track && !over.has(no)) continue;
    if (r.way <= WAY.track) splat(g, road, owner, no, ax, ay, bx2, by2, r.half, REACH);
    else if (r.way <= WAY.cycleway) splat(g, walk, path, no, ax, ay, bx2, by2, r.half, REACH);
  }
  near.areas.forEach((a, i) => {
    if (a.field === FIELD.parking || a.field === FIELD.apron) splatArea(g, road, owner, FIRST_AREA + i, a.rings, REACH);
    else if (a.field === FIELD.plaza) splatArea(g, walk, path, FIRST_AREA + i, a.rings, REACH);
  });
  const low = near.all.filter((h) => h.base - level(h.rings[0][0], h.rings[0][1]) < 2.2);
  for (const h of low) if (!h.mark) splatArea(g, wall, null, 0, h.rings, WALL_SPAN);
  const own = low.some((h) => h.mark) ? wall.slice() : wall;
  for (const h of low) if (h.mark) splatArea(g, wall, null, 0, h.rings, WALL_SPAN);
  const round = Math.max(Math.round(1 / step), 1);
  soften(road, size, round);
  soften(road, size, round);

  // ---- rivers: the ground is open there, and nothing stands in them
  const water = flow(plan, no, x0, y0, g, level, wall, walk);
  /** metres inside the banks of a river, whether a bridge lies over it or not */
  const river = (x: number, y: number) => (water ? sample(g, water.bed, x, y) : -9);

  // ---- lawns, woods, courts; what the map does not know is a yard with some grass, but before a landmark somebody mows it
  const sights = sightsNear(setup.sights, x0, y0, BLOCK);
  const visitors = [...sights];
  const swaths = sightsNear(setup.swaths ?? [], x0, y0, BLOCK);
  if (sights.length) for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k++) if (inSight(sights, g.x + i * step, g.y + j * step)) green[k] = 0.95;
  for (const a of near.areas) {
    const f = a.field;
    const over = (mask: (k: number, d: number) => void, edge = 1) => {
      const own = areaMask(g, a, edge);
      own?.each(mask);
    };
    if (isGreen(f)) {
      const how = f === FIELD.lawn ? 0.98 : f === FIELD.park ? 0.8 : f === FIELD.wood ? 0.72 : f === FIELD.flowers ? 0.4 : 0.8;
      over((k, d) => {
        green[k] = green[k] * (1 - d) + how * d;
        if (f === FIELD.flowers) bloom[k] = Math.max(bloom[k], d);
      });
      continue;
    }
    if (f === FIELD.site || f === FIELD.rock) over((k, d) => (green[k] *= 1 - d));
    if (raced(a)) continue;
    const tone: Tone | null = f === FIELD.playground ? RUBBER[Math.floor(a.random * 4)] : f === FIELD.soccer ? [0.052, 0.12, 0.04] : f === FIELD.basketball ? RUBBER[a.random < 0.5 ? 0 : 2] : f === FIELD.tennis ? (a.random < 0.5 ? [0.05, 0.15, 0.24] : [0.27, 0.1, 0.05]) : f === FIELD.pitch ? RUBBER[Math.floor(a.random * 3)] : f === FIELD.running ? [0.32, 0.075, 0.045] : f === FIELD.sand ? [0.45, 0.37, 0.24] : f === FIELD.pool ? [0.1, 0.36, 0.42] : null;
    if (!tone) continue;
    const c = tone.map((v) => Math.round(Math.sqrt(v) * 255));
    over((k, d) => {
      if (d <= paint[k]) return;
      paint[k] = d;
      [colour[3 * k], colour[3 * k + 1], colour[3 * k + 2]] = c;
    }, 0.6);
  }
  // the steppe goes on inside a race course, whatever else it lies in, and no tree stands there
  for (const a of near.areas) if (raced(a)) areaMask(g, a, 1)?.each((k, d) => (green[k] = green[k] * (1 - d) + 0.43 * d));

  // ---------------------------------------------------------------- along the roads

  const roadOf = (x: number, y: number): Road | undefined => {
    const k = nearest(g, owner, x, y);
    return k >= 0 && k < FIRST_AREA ? plan.roads[k] : undefined;
  };
  const cars = near.roads.map(([no, i]) => ({ r: plan.roads[no], i })).filter(({ r }) => r.way <= WAY.aisle);
  /** How deep a point lies in roads that cross this one, metres; negative = outside. */
  const crossed = (x: number, y: number, own: Road | undefined, least = WAY.service): number => {
    let deep = -99;
    for (const { r, i } of cars) {
      if (r === own || r.way > least || own?.next.includes(r.no)) continue;
      const d = r.half - away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
      if (d > deep) deep = d;
    }
    return deep;
  };
  const crossings = near.roads.filter(([no]) => plan.roads[no].way === WAY.crossing).map(([no, i]) => ({ r: plan.roads[no], i }));
  const toCrossing = (x: number, y: number): number => crossings.reduce((d, { r, i }) => Math.min(d, away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i])), 99);
  /** on which side of its road: 1 left, -1 right */
  const sideOf = (r: Road, x: number, y: number): number => {
    let [best, side] = [Infinity, 1];
    for (let i = 1; i < r.x.length; i++) {
      const d = away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
      if (d < best) [best, side] = [d, (r.x[i] - r.x[i - 1]) * (y - r.y[i - 1]) - (r.y[i] - r.y[i - 1]) * (x - r.x[i - 1]) > 0 ? 1 : -1];
    }
    return side;
  };

  const present = new Map<Road, Trait>();
  for (const { r } of cars) if (!present.has(r)) present.set(r, traitOf(r));
  // gravel along a road that has no kerb
  if ([...present.keys()].some((r) => r.country)) for (let k = 0; k < road.length; k++) if (road[k] > -1.5 && plan.roads[owner[k]]?.country) green[k] *= Math.max((-road[k] - 0.9) / 0.6, 0);
  const parks = near.areas.some((a) => a.field === FIELD.parking);
  const wants = (test: (t: Trait) => number) => [...new Set([...present.values()].map(test))].filter((v) => v > 0);
  /** Pieces of the line at this distance from the roads whose road says yes. */
  const beside = (off: number, yes: (t: Trait, x: number, y: number, r: Road | undefined) => boolean): Line[] => {
    const out: Line[] = [];
    for (const line of contour(g, road, -off)) {
      let piece: Line = [];
      for (let i = 2; i < line.length; i += 2) {
        const [mx, my] = [(line[i - 2] + line[i]) / 2, (line[i - 1] + line[i + 1]) / 2];
        const r = roadOf(mx, my);
        if (yes(traitOf(r), mx, my, r)) {
          if (!piece.length) piece.push(line[i - 2], line[i - 1]);
          piece.push(line[i], line[i + 1]);
        } else if (piece.length) {
          out.push(piece);
          piece = [];
        }
      }
      if (piece.length) out.push(piece);
    }
    return out;
  };

  // ---- pavements that nobody has mapped
  const walks: Line[] = [];
  const mapped = walk.slice();
  for (const off of wants((t) => t.walk)) {
    for (const line of beside(off, (t, x, y, r) => {
      if (t.walk !== off || sample(g, wall, x, y) > -0.7 || river(x, y) > -0.4) return false;
      const known = r!.sides >> (sideOf(r!, x, y) > 0 ? 0 : 2) & 3;
      return known !== 2;
    })) {
      if (length(line) < 6) continue;
      // a pavement of its own runs next to it already
      const there: boolean[] = [];
      along(line, 2, (x, y) => there.push(sample(g, mapped, x, y) > -3.4), 1);
      const keep = there.map((_, i) => {
        let [n, sum] = [0, 0];
        for (let k = Math.max(i - 6, 0); k <= Math.min(i + 6, there.length - 1); k++) [n, sum] = [n + 1, sum + (there[k] ? 1 : 0)];
        return sum < n * 0.55;
      });
      let piece: Line = [];
      let [run, last] = [0, -1];
      for (let i = 0; i < line.length; i += 2) {
        if (i) run += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
        const k = Math.min(Math.floor(run / 2), keep.length - 1);
        if (keep[k]) piece.push(line[i], line[i + 1]);
        else if (piece.length) {
          if (piece.length >= 4) walks.push(piece);
          piece = [];
        }
        last = k;
      }
      void last;
      if (piece.length >= 4) walks.push(piece);
    }
  }
  for (const w of walks) {
    const line = thin(w, 0.08);
    const r = roadOf(line[0], line[1]);
    const half = traitOf(r).half || 1;
    for (let i = 2; i < line.length; i += 2) splat(g, walk, path, r?.no ?? -1, line[i - 2], line[i - 1], line[i], line[i + 1], half, REACH);
  }
  soften(walk, size, Math.max(Math.round(0.5 / step), 1));

  /** Nothing in the way of something that stands `clear` metres wide. */
  const free = (x: number, y: number, clear: number) => sample(g, road, x, y) < -clear && sample(g, walk, x, y) < -clear && sample(g, wall, x, y) < -clear;

  // ---- kerbs
  const drops = crossings.map(({ r, i }) => ({ r, i }));
  const level2 = (x: number, y: number) => level(x, y);
  const kerbs = [...beside(0.001, (t, x, y, r) => (t.kerb || (!r && parks)) && sample(g, wall, x, y) < -0.1 && !drops.some(({ r, i }) => away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]) < r.half * 0.8))];
  for (const k of within(kerbs, x0, y0, BLOCK)) if (length(k) > 0.6) still.pull(split(thin(k, 0.025), 8), [[-0.02, -0.05], [-0.02, 0.13], [0, 0.15], [0.15, 0.15], [0.15, -0.05]], level2, 'granite', CONCRETE);

  // ---- aryks
  const [a0, a1] = ARYK;
  const aryk = (t: Trait, x: number, y: number) => t.aryk && sample(g, walk, x, y) < -0.12 && sample(g, wall, x, y) < -0.5 && river(x, y) < -0.4;
  for (const line of beside((a0 + a1) / 2, aryk)) {
    if (length(line) < 4) continue;
    const l = thin(line, 0.03);
    for (let i = 2; i < l.length; i += 2) splat(g, cut, null, 0, l[i - 2], l[i - 1], l[i], l[i + 1], 0.9, 0);
    for (const piece of within([l], x0, y0, BLOCK)) {
      const p = split(piece, 8);
      const w = (a1 - a0) / 2;
      // its rim stands two centimetres out of the ground and has an outer side as well, else one looks in under it
      still.pull(p, [[-w - 0.09, -0.04], [-w - 0.09, 0.02], [-w, 0.02], [-w + 0.03, -0.42], [w - 0.03, -0.42], [w, 0.02], [w + 0.09, 0.02], [w + 0.09, -0.04]], level2, 'aryk', CONCRETE, 0, 0, false, -0.06);
      still.pull(p, [[-w + 0.01, -0.3], [w - 0.01, -0.3]], level2, 'water', [0.1, 0.12, 0.1]);
    }
  }

  // ---- everything somebody has put on the map; it comes before the trees, they leave room for it
  const probe = (f: Field) => (x: number, y: number) => (x < x0 - 3.5 || y < y0 - 3.5 || x > x0 + BLOCK + 3.5 || y > y0 + BLOCK + 3.5 ? -99 : sample(g, f, x, y));
  const around: Around = { plan, roads: near.roads, things: near.things, homes: near.homes, road: probe(road), walk: probe(walk), wall: probe(wall), level, aryk: (r) => traitOf(r).aryk };
  const places = [...near.things.flatMap((t) => (NAMED[t.spot] && t.spot !== SPOT.stair && t.spot !== SPOT.poi ? settle(t, NAMED[t.spot]!, around) : [])), ...near.areas.flatMap((a) => toys(a, near.things))].filter((p) => river(p.x, p.y) < -0.3);
  const taken = places.filter((p) => p.room);
  // nobody pays for a board behind a tree, and nobody stops at a light he cannot see
  for (const p of places) if (p.kind === 'billboard' || p.kind === 'signals') sights.push({ x: p.x, y: p.y, dx: Math.sin(p.turn), dy: Math.cos(p.turn), long: p.kind === 'signals' ? 14 : 34, near: 2, far: p.kind === 'signals' ? 3 : 5 });
  const wet = near.areas.filter((a) => a.field === FIELD.fountain);
  const busy = (x: number, y: number, more: number) => taken.some((p) => Math.abs(p.x - x) < p.room + more && Math.hypot(p.x - x, p.y - y) < p.room + more) || wet.some((a) => polygonEdge(a.rings, x, y) > -more) || river(x, y) > -0.3 - more;

  // ---- ski runs: nothing grows there, poles stand along both edges
  const runs = near.roads.map(([no, i]) => ({ r: plan.roads[no], i })).filter(({ r }) => r.way === WAY.piste);
  const toRun = (x: number, y: number): number => runs.reduce((d, { r, i }) => Math.min(d, away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i])), 99);
  /** metres to the right of the middle of the nearest run, looking down it */
  const acrossRun = (x: number, y: number): number => {
    let [best, side] = [99, 1];
    for (const { r, i } of runs) {
      const d = away(x, y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
      if (d < best) [best, side] = [d, Math.sign((r.y[i] - r.y[i - 1]) * (x - r.x[i - 1]) - (r.x[i] - r.x[i - 1]) * (y - r.y[i - 1])) || 1];
    }
    return best * side;
  };

  // ---- lamps
  const site: Site = { still, level, road: probe(road) };
  const border = (x: number, y: number) => Math.min(x - x0, y - y0, x0 + BLOCK - x, y0 + BLOCK - y) < 0.05;
  const poles: Station[] = [];
  const lamps: number[] = [];
  for (const tall of [7, 8, 9, 9.5, 10]) {
    const some = [...present.values()].find((t) => t.tall === tall);
    if (!some) continue;
    for (const line of within(beside(some.lamp, (t, x, y, r) => t.tall === tall && (tall > 7.5 || sideOf(r!, x, y) > 0) && sample(g, wall, x, y) < -0.4 && river(x, y) < -0.5), x0, y0, BLOCK)) {
      const row: Station[] = [];
      along(line, some.gap, (x, y, dx, dy) => {
        if (crossed(x, y, roadOf(x, y)) > -1.2 || sample(g, walk, x, y) > -0.2 && tall > 7.5) return;
        // the arm reaches over the road, which lies to the left
        put('lamp', x, y, Math.atan2(-dy, dx), 1, chance(x, y, 3), tall, tall === 7 ? 1 : 0);
        lamps.push(x, y);
        stops.push(x, y, 0.18);
        row.push([x, y, dx, dy]);
      }, Math.min(some.gap / 2, length(line) / 2));
      if (tall > 7) continue;
      wires(site, line, row, border);
      poles.push(...row);
    }
  }
  supply(site, poles, near.homes);
  for (const r of new Set(runs.map((p) => p.r))) {
    const line: Line = [];
    for (let i = 0; i < r.x.length; i++) line.push(r.x[i], r.y[i]);
    // where two runs meet, the poles of one do not stand on the other
    const edge = (off: number, gap: number, set: (x: number, y: number, dx: number, dy: number, side: number) => void) => {
      for (const side of [-1, 1]) along(line, gap, (x, y, dx, dy) => {
        const [px, py] = [x + dy * side * off, y - dx * side * off];
        if (inside(px, py) && toRun(px, py) > off - 0.5 && sample(g, wall, px, py) < -0.5 && sample(g, road, px, py) < -0.5) set(px, py, dx, dy, side);
      }, side < 0 ? 5 : gap / 2);
    };
    edge(r.half - 0.7, 22, (x, y, dx, dy, side) => {
      put('marker', x, y, Math.atan2(dx, dy), 1, chance(x, y, 91), r.lanes, side);
      stops.push(x, y, 0.1);
    });
    if (r.flags & LIT) edge(r.half + 1.2, 38, (x, y, dx, dy, side) => {
      put('lamp', x, y, Math.atan2(-dy * side, dx * side), 1, chance(x, y, 3), 10, 0);
      lamps.push(x, y);
      stops.push(x, y, 0.2);
    });
  }
  // squares have lamps all around, whether the map knows them or not
  const posts: number[] = [];
  for (const { field, rings, box } of near.areas) {
    if (field !== FIELD.plaza || Math.min(box[2] - box[0], box[3] - box[1]) < 16 || near.things.some((t) => t.spot === SPOT.lamp && polygonEdge(rings, t.x, t.y) > 0)) continue;
    along([...rings[0], rings[0][0], rings[0][1]], 21, (x, y, dx, dy) => {
      for (const s of [1.5, -1.5]) {
        const [px, py] = [x + dy * s, y - dx * s];
        if (!inside(px, py) || inSight(sights, px, py) || polygonEdge(rings, px, py) < 0.9 || sample(g, road, px, py) > -0.6 || sample(g, wall, px, py) > -0.9 || busy(px, py, 0.3)) continue;
        if ([lamps, posts].some((l) => l.some((v, i) => !(i & 1) && Math.hypot(v - px, l[i + 1] - py) < 11))) continue;
        put('parklamp', px, py, 0, 1, chance(px, py, 4));
        posts.push(px, py);
        stops.push(px, py, 0.15);
      }
    }, 10);
  }

  // ---- rows of trees along the streets
  /** 0 on the left bank, which was steppe thirty years ago: its trees are young and stand far apart. 1 in the old centre, where they were planted in the fifties. */
  const aged = Math.min(Math.max((y0 + BLOCK / 2 - 2600) / 900, 0), 1);
  const trees: number[] = [];
  /** `much` = how close to each other they may stand */
  const plant = (x: number, y: number, sort: number, scale: number, much = 3.2): boolean => {
    if (busy(x, y, 0.4) || around.wall(x, y) > -1.2 || inSight(sights, x, y) || inSight(swaths, x, y) || (runs.length && toRun(x, y) < 16.5 + 3 * chance(x, y, 90))) return false;
    for (let i = 0; i < trees.length; i += 2) if (Math.abs(trees[i] - x) < much && Math.abs(trees[i + 1] - y) < much && Math.hypot(trees[i] - x, trees[i + 1] - y) < much) return false;
    trees.push(x, y);
    put('tree', x, y, chance(x * 7, y * 7, 1) * 2 * Math.PI, scale * (0.58 + 0.37 * aged), chance(x * 7, y * 7, 2), sort);
    if (inside(x, y)) stops.push(x, y, 0.22);
    return true;
  };
  for (const t of near.things) if (t.spot === SPOT.tree || t.spot === SPOT.conifer) plant(t.x, t.y, t.spot === SPOT.conifer ? 4 : Math.floor(chance(t.x, t.y, 5) * 4), 0.8 + 0.4 * chance(t.x, t.y, 6), 1.5);
  for (const [no, i] of near.roads) {
    const r = plan.roads[no];
    if (r.way !== WAY.trees) continue;
    const sort = Math.floor(chance(r.x[0], r.y[0], 8) * 4);
    const seg = [r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]];
    along(seg, 6, (x, y) => void (sample(g, road, x, y) < -0.5 && sample(g, wall, x, y) < -1.4 && plant(x, y, sort, 0.8 + 0.35 * chance(x, y, 6), 3)), 1.5);
  }
  for (const off of wants((t) => t.tree)) {
    for (const line of within(beside(off, (t) => t.tree === off), x0, y0, BLOCK)) {
      along(line, 6.6, (x, y, dx, dy) => {
        const r = roadOf(x, y);
        if (crossed(x, y, r) > -2.2 || toCrossing(x, y) < 3.2) return;
        const sort = r ? Math.floor(chance(r.street + 3, Math.round(r.half * 4), 9) * 4) : 0;
        // on the strip, or where the pavement leaves some room
        for (const more of [0, -0.75, 4.6, 6.2]) {
          const [px, py] = [x + dy * more, y - dx * more];
          if (sample(g, road, px, py) < -1.75 && sample(g, walk, px, py) < -0.5 && sample(g, wall, px, py) < -2) {
            plant(px, py, chance(px, py, 11) < 0.12 ? Math.floor(chance(px, py, 12) * 4) : sort, 0.85 + 0.4 * chance(px, py, 6), 3.6);
            return;
          }
        }
      }, 2 + 3 * chance(line[0], line[1], 4));
    }
  }
  // ---- and everywhere else: one try in every square of a grid that covers the whole map
  const GRID = 4.6;
  const wild = middle > 1250;
  for (let j = Math.floor((y0 - 4) / GRID); j * GRID < y0 + BLOCK + 4; j++) {
    for (let i = Math.floor((x0 - 4) / GRID); i * GRID < x0 + BLOCK + 4; i++) {
      const [x, y] = [(i + 0.15 + 0.7 * chance(i, j, 21)) * GRID, (j + 0.15 + 0.7 * chance(i, j, 22)) * GRID];
      const how = nearest(g, green, x, y);
      const r = roadOf(x, y);
      const small = (r?.homes ?? 0.5) > 0.55;
      const dice = chance(i, j, 23);
      const share = how > 0.9 ? 0.1 : how > 0.76 ? 0.24 : how > 0.6 ? 0.62 : how > 0.45 ? (wild ? 0.35 : small ? 0.12 : 0.09) : 0;
      if (dice > share * (0.4 + 0.5 * aged) || nearest(g, paint, x, y) > 0.1 || !free(x, y, 1.1) || sample(g, wall, x, y) > -2.2) continue;
      const kind = chance(i, j, 24);
      const z = level(x, y);
      // the forest ends at 2700 metres, above it there is grass and then stones
      if (z > 2450 + 300 * dice / share) continue;
      const sort = z > 1300 ? (kind < 0.86 ? 4 : 2) : how < 0.6 && small ? (kind < 0.35 ? 5 : kind < 0.7 ? 3 : 1) : kind < (how > 0.6 ? 0.26 : 0.1) ? 4 : kind < 0.62 ? 3 : Math.floor(chance(i, j, 25) * 4);
      plant(x, y, sort, (sort === 5 ? 0.85 : 0.7) + 0.5 * chance(i, j, 26), 3);
    }
  }

  // ---- parked cars
  const parked: number[] = [];
  const stopsHere = near.things.filter((t) => t.spot === SPOT.stop);
  const park = (x: number, y: number, turn: number) => {
    for (let i = 0; i < parked.length; i += 2) if (Math.hypot(parked[i] - x, parked[i + 1] - y) < 2.3) return;
    if (stopsHere.some((t) => Math.hypot(t.x - x, t.y - y) < 16) || toCrossing(x, y) < 5.5 || busy(x, y, 1.4) || sample(g, wall, x, y) > -1.1 || inFace(visitors, x, y)) return;
    parked.push(x, y);
    put('car', x, y, turn, 1, chance(x * 3, y * 3, 31), Math.floor(chance(x * 3, y * 3, 32) * 100));
    stops.push(x + Math.sin(turn) * 1.2, y + Math.cos(turn) * 1.2, 0.95, x - Math.sin(turn) * 1.2, y - Math.cos(turn) * 1.2, 0.95, x, y, 0.95);
  };
  if (wants((t) => t.park).length) {
    for (const line of beside(-1.05, (t, x, y, r) => t.park > 0 && (parkingOf(r!) & (sideOf(r!, x, y) > 0 ? 1 : 2)) > 0)) {
      along(line, 5.7, (x, y, dx, dy, run) => {
        const r = roadOf(x, y);
        if (crossed(x, y, r) > -5 || !inside(x, y)) return;
        const crowd = traitOf(r).park * (0.45 + 1.1 * chance(x / 45, y / 45, 33));
        if (chance(x * 2, y * 2, 34) < crowd) park(x + dx * 0.3 * Math.sin(run), y + dy * 0.3 * Math.sin(run), Math.atan2(dx, dy));
      });
    }
  }
  near.areas.forEach((a) => {
    if (a.field !== FIELD.parking) return;
    const inPark = (x: number, y: number, d: number) => polygonEdge(a.rings, x, y) > d;
    for (const { r, i } of cars) {
      if (r.way !== WAY.aisle && r.way !== WAY.service) continue;
      const seg = [r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]];
      along(seg, 2.65, (x, y, dx, dy) => {
        for (const s of [1, -1]) {
          const [px, py] = [x + dy * s * (r.half + 2.5), y - dx * s * (r.half + 2.5)];
          if (inside(px, py) && inPark(px, py, 0.6) && crossed(px, py, undefined, WAY.aisle) < -1.9 && chance(px * 2, py * 2, 35) < 0.62) park(px, py, Math.atan2(dy * s, -dx * s) + (chance(px, py, 36) < 0.7 ? Math.PI : 0));
        }
      });
    }
    // a car park without lanes on the map: one row along its edges
    if (cars.some(({ r, i }) => r.way === WAY.aisle && inPark((r.x[i - 1] + r.x[i]) / 2, (r.y[i - 1] + r.y[i]) / 2, 0))) return;
    const ring = a.rings[0];
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const seg = [ring[j], ring[j + 1], ring[i], ring[i + 1]];
      if (length(seg) < 7) continue;
      const sign = polygonEdge(a.rings, (seg[0] + seg[2]) / 2 + ((seg[3] - seg[1]) / length(seg)) * 0.5, (seg[1] + seg[3]) / 2 - ((seg[2] - seg[0]) / length(seg)) * 0.5) > 0 ? 1 : -1;
      along(seg, 2.7, (x, y, dx, dy) => {
        const [px, py] = [x + dy * sign * 2.7, y - dx * sign * 2.7];
        if (inside(px, py) && inPark(px, py, 1.2) && crossed(px, py, undefined, WAY.service) < -1.6 && chance(px * 2, py * 2, 35) < 0.58) park(px, py, Math.atan2(dy * sign, -dx * sign) + (chance(px, py, 36) < 0.5 ? Math.PI : 0));
      }, 2);
    }
  });

  // ---------------------------------------------------------------- fences

  const barrier = (line: Line, tall: number, stuff: Stuff, tone: Tone, random: number, first = true, last = true) => {
    const p = split(thin(line, 0.05), 6);
    hedges.push({ line: p, half: fence(site, p, tall, stuff, tone, random, first, last) });
  };
  /** A closed front as in every street of private houses: sheets or bricks between pillars, a gate for the car. */
  const plots = (line: Line) => {
    const long = length(line);
    let at = 0;
    const gates: [number, number][] = [];
    for (let n = 0; at < long - 2; n++) {
      const [px, py] = pointAt(line, at + 0.5);
      const wide = Math.min(13 + 9 * chance(px, py, 41), long - at);
      const sort = chance(px, py, 42);
      const r = chance(px, py, 43);
      const tall = 1.75 + 0.55 * chance(px, py, 44);
      const stuff: Stuff = sort < 0.6 ? 'sheet' : sort < 0.76 ? 'brick' : sort < 0.86 ? 'plaster' : sort < 0.94 ? 'wood' : 'bars';
      const tone = stuff === 'brick' ? BRICKS[Math.floor(r * 3)] : stuff === 'plaster' ? ([0.5, 0.46, 0.38] as Tone) : stuff === 'wood' ? ([0.2, 0.13, 0.08] as Tone) : stuff === 'bars' ? ([0.03, 0.03, 0.035] as Tone) : SHEETS[Math.floor(r * SHEETS.length)];
      const gate = wide > 8 ? 3.4 : 0;
      const from = at + (chance(px, py, 45) < 0.5 ? 1.2 : wide - gate - 1.2);
      const piece = (a: number, b: number) => b - a > 0.3 && barrier(slice(line, a, b), tall, stuff, tone, r, a === at, b > long - 0.1);
      if (gate) {
        piece(at, from);
        piece(from + gate, at + wide);
        const door = SHEETS[Math.floor(chance(px, py, 46) * SHEETS.length)];
        const lid = slice(line, from, from + gate);
        gateway(site, lid, tall + 0.25, door, r);
        hedges.push({ line: lid, half: 0.05 });
        for (const s of [from, from + gate]) pillar(site, pointAt(line, s), tall + 0.5, 0.42, sort < 0.76 ? BRICKS[Math.floor(r * 3)] : CONCRETE, r);
        gates.push([from, from + gate]);
      } else piece(at, at + wide);
      at += wide;
    }
    // gas came to one side of most streets, in pipes that need no digging
    const own = roadOf(line[0], line[1]);
    if (own && chance(own.street || own.no, sideOf(own, line[0], line[1]), 48) < 0.55) gasline(site, line, gates);
  };
  for (const off of wants((t) => t.fence)) {
    for (const line of within(beside(off, (t, x, y, r) => t.fence === off && !(r!.flags & BRIDGE) && river(x, y) < -0.5 && sample(g, wall, x, y) < -0.35 && nearest(g, green, x, y) < 0.6 && nearest(g, paint, x, y) < 0.1 && sample(g, walk, x, y) < -0.3), x0, y0, BLOCK)) if (length(line) > 5) plots(line);
  }
  if (water) {
    water.build(site);
    for (const line of water.rims) hedges.push({ line, half: 0.2 });
    for (let k = 0; k < water.rocks.length; k += 6) {
      const [x, y, z, turn, big, tone] = water.rocks.slice(k, k + 6);
      put('rock', x, y, turn, big, tone, 0, 0, z - level(x, y));
    }
  }
  for (const { rings, random } of wet) {
    basin(site, rings, x0, y0, BLOCK, random);
    for (const r of rings) hedges.push({ line: [...r, r[0], r[1]], half: 0.3 });
  }
  // what the map calls a fence comes in one piece, but for the gaps where somebody gets through
  const chains = new Map<number, Line[]>();
  for (const [no, i] of near.roads) {
    const r = plan.roads[no];
    if (r.way < WAY.fence || r.way > WAY.retaining) continue;
    const list = chains.get(no) ?? [];
    const last = list[list.length - 1];
    if (last && last[last.length - 2] === r.x[i - 1] && last[last.length - 1] === r.y[i - 1]) last.push(r.x[i], r.y[i]);
    else list.push([r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]]);
    chains.set(no, list);
  }
  const doors = places.filter((p) => p.kind === 'gate' || p.kind === 'barrier');
  const gap = (x: number, y: number) => doors.reduce((d, p) => Math.max(d, Math.max(p.a, 1.2) / 2 - Math.hypot(p.x - x, p.y - y)), Math.max(site.road(x, y), around.walk(x, y)));
  for (const [no, lines] of chains) {
    const r = plan.roads[no];
    for (const line of within(lines.flatMap((l) => open(l, gap)).flatMap((l) => (water ? dry(l, river) : [l])), x0, y0, BLOCK)) {
      const t = chance(r.x[0], r.y[0], 47);
      if (r.way === WAY.hedge) barrier(line, r.half * 2 || 1.1, 'hedge', [0.03, 0.06, 0.02], t);
      else if (r.way === WAY.guard) barrier(line, 0.75, 'rail', [0.4, 0.41, 0.42], t);
      else if (r.way === WAY.wall || r.way === WAY.retaining) barrier(line, r.half * 2 || (r.way === WAY.wall ? 2.2 : 1), r.surface === 6 ? 'brick' : r.surface === 3 ? 'diamond' : t < 0.5 ? 'plaster' : 'granite', r.surface === 6 ? BRICKS[0] : [0.42, 0.39, 0.34], t);
      else {
        const stuff: Stuff = r.surface === 1 ? 'bars' : r.surface === 2 ? 'sheet' : r.surface === 3 ? 'diamond' : r.surface === 4 ? 'wood' : r.surface === 5 ? 'wire' : r.surface === 6 ? 'brick' : t < 0.66 ? 'bars' : t < 0.82 ? 'wire' : 'diamond';
        barrier(line, r.half * 2 || (stuff === 'diamond' ? 2.3 : 1.7), stuff, stuff === 'bars' ? (t < 0.33 ? [0.03, 0.03, 0.035] : [0.05, 0.12, 0.09]) : stuff === 'sheet' ? SHEETS[Math.floor(t * SHEETS.length)] : stuff === 'wood' ? [0.2, 0.13, 0.08] : stuff === 'brick' ? BRICKS[0] : stuff === 'wire' ? [0.3, 0.32, 0.33] : [0.42, 0.41, 0.38], t);
      }
    }
  }

  // ---------------------------------------------------------------- paint on the road

  const strokes = (line: Line, off: number, wide: number, dash: number, gap: number, tone: Tone, own: Road | undefined, clear = 1.5) => {
    along(line, dash + gap, (x, y, dx, dy) => {
      const [px, py] = [x + dy * off, y - dx * off];
      if (!inside(px, py) || crossed(px, py, own) > -clear || toCrossing(px, py) < 3.4 || sample(g, road, px, py) < 0.4) return;
      const [ax, ay, bx2, by2] = [px - (dx * dash) / 2, py - (dy * dash) / 2, px + (dx * dash) / 2, py + (dy * dash) / 2];
      patch(marks, ax, ay, bx2, by2, wide, level, 'paint', tone, chance(px, py, 51));
    }, (dash + gap) / 2);
  };
  const drawn = new Set<Road>();
  for (const { r } of cars) {
    if (drawn.has(r) || r.way > WAY.street || (r.way === WAY.street && (r.country || r.homes > 0.55 || r.half < 2.8))) continue;
    drawn.add(r);
    const line: Line = [];
    for (let i = 0; i < r.x.length; i++) line.push(r.x[i], r.y[i]);
    const n = lanesOf(r);
    const wide = (2 * r.half) / n;
    const one = (r.flags & ONEWAY) !== 0;
    for (let k = 1; k < n; k++) {
      const off = (k - n / 2) * wide;
      if (!one && Math.abs(off) < 0.1) {
        if (n >= 4) for (const s of [-0.14, 0.14]) strokes(line, s, 0.11, 2.01, 0, WHITE, r);
        else strokes(line, 0, 0.12, r.way === WAY.street ? 1.6 : 3, r.way === WAY.street ? 4.4 : 5, WHITE, r);
      } else strokes(line, off, 0.11, 2.4, 5.6, WHITE, r);
    }
    // where no kerb shows a driver the edge of the road, a line does
    if (r.country) for (const s of [-1, 1]) strokes(line, s * (r.half - 0.55), 0.11, 2.01, 0, WHITE, r);
  }
  const zebra = (ax: number, ay: number, bx2: number, by2: number, wide: number, yellow: boolean) => {
    const len = Math.hypot(bx2 - ax, by2 - ay);
    const [dx, dy] = [(bx2 - ax) / len, (by2 - ay) / len];
    let first = -1;
    let last = -1;
    for (let s = 0; s <= len; s += 0.15) if (sample(g, road, ax + dx * s, ay + dy * s) > 0.3) [first, last] = [first < 0 ? s : first, s];
    if (first < 0 || last - first < 2) return;
    for (let s = first + 0.3, k = 0; s < last - 0.15; s += 0.5, k++) {
      const [x, y] = [ax + dx * s, ay + dy * s];
      if ((k & 1 && !yellow) || !inside(x, y) || sample(g, road, x, y) < 0.3) continue;
      patch(marks, x - dy * (wide / 2), y + dx * (wide / 2), x + dy * (wide / 2), y - dx * (wide / 2), 0.48, level, 'paint', k & 1 ? YELLOW : WHITE, chance(x, y, 52));
    }
  };
  for (const { r, i } of crossings) if (r.flags & MARKED && i === 1 + Math.floor((r.x.length - 2) / 2)) {
    // most crossings are a line of three points; the paint follows its longest piece
    const n = r.x.length - 1;
    const len = Math.hypot(r.x[n] - r.x[0], r.y[n] - r.y[0]) || 1;
    const [dx, dy] = [(r.x[n] - r.x[0]) / len, (r.y[n] - r.y[0]) / len];
    zebra(r.x[0] - dx * 2, r.y[0] - dy * 2, r.x[n] + dx * 2, r.y[n] + dy * 2, 3.4, chance(r.x[0], r.y[0], 53) < 0.45);
  }
  for (const t of near.things) {
    if (t.spot !== SPOT.crossing || toCrossing(t.x, t.y) < 6) continue;
    const own = cars.map(({ r, i }) => ({ r, i, d: away(t.x, t.y, r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]) })).sort((a, b) => a.d - b.d)[0];
    if (!own || own.d > 3 || own.r.way > WAY.service) continue;
    const { r, i } = own;
    const len = Math.hypot(r.x[i] - r.x[i - 1], r.y[i] - r.y[i - 1]) || 1;
    const [dx, dy] = [(r.x[i] - r.x[i - 1]) / len, (r.y[i] - r.y[i - 1]) / len];
    const w = r.half + 1.5;
    zebra(t.x + dy * w, t.y - dx * w, t.x - dy * w, t.y + dx * w, 3.4, chance(t.x, t.y, 53) < 0.45);
  }

  // ---------------------------------------------------------------- everything somebody has put on the map

  /** The pavilion of the metro is a house, only the map does not know it. */
  const hall = (x: number, y: number, turn: number) => {
    const [dx, dy] = [Math.sin(turn), Math.cos(turn)];
    const [w, d] = [HALL[0] / 2, HALL[1] / 2];
    hedges.push({ line: [x - dx * (d - w), y - dy * (d - w), x + dx * (d - w), y + dy * (d - w)], half: w });
    for (const s of [-1, 1]) for (const f of [-1, 1]) stops.push(x + dy * s * (w - 0.6) + dx * f * (d - 0.6), y - dx * s * (w - 0.6) + dy * f * (d - 0.6), 0.6);
  };

  for (const p of places) {
    put(p.kind, p.x, p.y, p.turn, 1, chance(p.x, p.y, 62), p.a, p.b);
    const wide = WIDE[p.kind];
    if (p.kind === 'metro' && p.a === 1) hall(p.x, p.y, p.turn);
    else if (wide && inside(p.x, p.y)) stops.push(p.x, p.y, wide);
  }

  // ---------------------------------------------------------------- what hangs on the walls

  const streets = near.roads.flatMap(([no, i]) => {
    const r = plan.roads[no];
    return r.way <= WAY.street ? [[r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]]] : [];
  });
  const { signs, plates } = furnish(near.homes, near.things, plan.names, plan.signs, ground, {
    hang: (kind, x, y, z, turn, tone, a, b) => (things[kind] ??= []).push(x, y, z, turn, 1, tone, a, b),
    put: (kind, x, y, turn, tone) => {
      if (sample(g, road, x, y) < -0.4 && sample(g, walk, x, y) < 0.35 && sample(g, wall, x, y) < -0.3) put(kind, x, y, turn, 1, tone);
    },
    inside,
    street: (x, y) => streets.reduce((least, [ax, ay, bx, by]) => Math.min(least, away(x, y, ax, ay, bx, by)), 60),
    shop: (ax, ay, bx, by, how) => {
      const [dx, dy] = [bx - ax, by - ay];
      const n = Math.ceil(Math.hypot(dx, dy) / step);
      for (let i = 0; i <= n; i++) {
        const [cx, cy] = [Math.round((ax + (dx * i) / n - g.x) / step), Math.round((ay + (dy * i) / n - g.y) / step)];
        const wide = Math.ceil(1 / step);
        for (let v = cy - wide; v <= cy + wide; v++) for (let u = cx - wide; u <= cx + wide; u++) if (u >= 0 && v >= 0 && u < size && v < size) trade[v * size + u] = how;
      }
    },
  });

  // ---------------------------------------------------------------- textures

  const near4 = new Uint8Array(N * N * 4);
  const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let j = 0, o = 0; j < N; j++) {
    for (let i = 0, k = (j + pad) * size + pad; i < N; i++, k++, o += 4) {
      near4[o] = byte(127.5 + (road[k] / SPAN) * 127.5);
      near4[o + 1] = byte(127.5 + (walk[k] / SPAN) * 127.5);
      near4[o + 2] = byte((-wall[k] / WALL_SPAN) * 255);
      near4[o + 3] = byte(green[k] * 255);
    }
  }
  const H = N / 2;
  const kind = new Uint8Array(H * H * 4);
  const tint = new Uint8Array(H * H * 4);
  const solid = new Uint8Array(H * H);
  const half: Grid = { size: H, step: step * 2, x: x0 + step, y: y0 + step };
  const block = new Float32Array(H * H).fill(-4);
  for (const { line, half: w } of hedges) for (let i = 2; i < line.length; i += 2) splat(half, block, null, 0, line[i - 2], line[i - 1], line[i], line[i + 1], w, 4);
  for (let i = 0; i < stops.length; i += 3) splat(half, block, null, 0, stops[i], stops[i + 1], stops[i], stops[i + 1], stops[i + 2], 4);
  for (let j = 0, o = 0; j < H; j++) {
    for (let i = 0; i < H; i++, o++) {
      const k = (2 * j + pad) * size + 2 * i + pad;
      const four = (f: Field) => (f[k] + f[k + 1] + f[k + size] + f[k + size + 1]) / 4;
      const who = road[k] > walk[k] ? owner[k] : path[k];
      const r = who >= 0 && who < FIRST_AREA ? plan.roads[who] : undefined;
      const surface = r?.surface ?? 0;
      const bare = surface === 3 || r?.way === WAY.track || r?.way === WAY.path;
      kind[4 * o] = bare ? 255 : 0;
      kind[4 * o + 1] = surface === 2 || surface === 5 || (who >= FIRST_AREA && road[k] < walk[k]) || (r && r.way <= WAY.street && road[k] < walk[k] && chance(r.street, 1, 71) < 0.55) ? 255 : 0;
      // 128 = whole ground; an aryk takes away from it, open water adds, 191 at its edge
      kind[4 * o + 2] = byte(127.5 + 127.5 * (water ? Math.min(Math.max(0.5 + four(water.gone) / 2, 0), 1) : 0) - 127.5 * Math.min(four(cut) / 0.9, 1));
      // nobody sees the ground under a house: there it says where the shops are
      kind[4 * o + 3] = wall[k] > 0 ? Math.round(trade[k] * 255) : byte(four(bloom) * 255);
      const cover = four(paint);
      if (cover > 0) {
        tint[4 * o] = colour[3 * k];
        tint[4 * o + 1] = colour[3 * k + 1];
        tint[4 * o + 2] = colour[3 * k + 2];
        tint[4 * o + 3] = byte(cover * 255);
      } else if (runs.length) {
        // no paint on a run, but the tracks of a snow cat, five metres wide: how far across one of them, as an angle, which has no edge where two tracks meet
        const d = acrossRun(half.x + i * half.step, half.y + j * half.step);
        const turn = (d / 5) * 2 * Math.PI;
        tint[4 * o] = byte(127.5 + 127.5 * Math.sin(turn));
        tint[4 * o + 1] = byte(127.5 + 127.5 * Math.cos(turn));
        tint[4 * o + 2] = byte((15.5 - Math.abs(d)) * 170);
      }
      // nobody stands in a house, nobody stands in a river
      solid[o] = byte(-Math.max(block[o], four(own), water ? four(water.gone) : -4) * 64);
    }
  }

  // ---------------------------------------------------------------- pigeons on the squares, mynas on the lawns

  const flocks: number[] = [];
  let [squares, lawns] = [middle < 1300 ? 1 : 0, middle < 1300 ? 1 : 0];
  for (let k = 0; k < 40 && squares + lawns; k++) {
    const [x, y] = [x0 + 6 + (BLOCK - 12) * chance(bx * 7 + k, by, 81), y0 + 6 + (BLOCK - 12) * chance(bx, by * 7 + k, 82)];
    const wide = 2.6 + 2 * chance(bx, by + k, 83);
    // a circle with nothing in it, and no cars around
    const spots = [[0, 0], [wide, 0], [-wide, 0], [0, wide], [0, -wide]].map(([dx, dy]) => [x + dx, y + dy]);
    if (!spots.every(([px, py]) => sample(g, road, px, py) < -2.5 && sample(g, wall, px, py) < -1.5 && river(px, py) < -1 && sample(half, block, px, py) < -0.3)) continue;
    const paved = spots.filter(([px, py]) => sample(g, walk, px, py) > 0).length;
    if (paved === 5 && squares) {
      squares = 0;
      flocks.push(x, y, wide, 11 + Math.floor(16 * chance(bx, by, 84)));
    } else if (paved === 0 && lawns && nearest(g, green, x, y) > 0.7) {
      lawns = 0;
      if (chance(bx, by, 85) < 0.6) flocks.push(x, y, wide, -(2 + Math.floor(4 * chance(bx, by, 86))));
    }
  }

  // ---------------------------------------------------------------- the ground itself

  const M = setup.cells + 1;
  const heights = new Float32Array(M * M * 4);
  for (let j = 0, o = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      const [x, y] = [x0 + (i * BLOCK) / setup.cells, y0 + (j * BLOCK) / setup.cells];
      const [east, north] = slopeAt(ground, x, y);
      const z = level(x, y);
      heights[o++] = z - middle;
      heights[o++] = east;
      heights[o++] = north;
      heights[o++] = drawnAt(ground, x, y) - z;
    }
  }

  // ---------------------------------------------------------------- how high somebody has to fly

  const roofs = new Uint8Array(ROOFS * ROOFS);
  const cell = BLOCK / ROOFS;
  for (const { rings, box, base, rise, height } of near.all) {
    const [i0, i1] = [Math.max(Math.floor((box[0] - x0) / cell - 0.5), 0), Math.min(Math.ceil((box[2] - x0) / cell + 0.5), ROOFS)];
    const [j0, j1] = [Math.max(Math.floor((box[1] - y0) / cell - 0.5), 0), Math.min(Math.ceil((box[3] - y0) / cell + 0.5), ROOFS)];
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const [x, y] = [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell];
        // a wing is long: a square that a house only touches counts as well
        if (![[0, 0], [cell / 2, 0], [-cell / 2, 0], [0, cell / 2], [0, -cell / 2]].some(([dx, dy]) => holds(rings[0], x + dx, y + dy))) continue;
        const o = j * ROOFS + i;
        roofs[o] = Math.max(roofs[o], byte((base + rise + height - groundAt(ground, x, y)) / ROOF_STEP));
      }
    }
  }

  const paths = [...walks, ...near.roads.flatMap(([no, i]) => {
    const r = plan.roads[no];
    return r.way >= WAY.pedestrian && r.way <= WAY.crossing && (!(r.flags & BRIDGE) || over.has(no)) ? [[r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]]] : [];
  })];
  return {
    x: x0, y: y0, z: middle, near: near4, kind, tint, solid, roofs, ground: heights,
    still: still.done(),
    marks: marks.done(),
    things: Object.fromEntries(Object.entries(things).map(([k, v]) => [k, Float32Array.from(v)])),
    signs,
    plates: Float32Array.from(plates),
    flocks: Float32Array.from(flocks),
    walks: within(paths, x0, y0, BLOCK).filter((l) => length(l) > 3).map((l) => Float32Array.from(thin(l, 0.1))),
  };
}

export const freight = (b: BlockData): ArrayBuffer[] => [b.near.buffer, b.kind.buffer, b.tint.buffer, b.solid.buffer, b.roofs.buffer, b.ground.buffer, b.plates.buffer, b.flocks.buffer, ...carried(b.still), ...carried(b.marks), ...Object.values(b.things).map((t) => t.buffer), ...b.walks.map((w) => w.buffer)];

const NAMED: Partial<Record<number, string>> = {
  [SPOT.bench]: 'bench', [SPOT.bin]: 'bin', [SPOT.lamp]: 'parklamp', [SPOT.stop]: 'stop', [SPOT.signals]: 'signals', [SPOT.stair]: 'stairdoor', [SPOT.door]: 'door', [SPOT.entry]: 'door', [SPOT.shopdoor]: 'door', [SPOT.gate]: 'gate', [SPOT.barrier]: 'barrier', [SPOT.bollard]: 'bollard',
  [SPOT.fountain]: 'fountain', [SPOT.statue]: 'statue', [SPOT.memorial]: 'memorial', [SPOT.sculpture]: 'sculpture', [SPOT.billboard]: 'billboard', [SPOT.flag]: 'flag', [SPOT.kiosk]: 'kiosk', [SPOT.atm]: 'atm', [SPOT.post]: 'post', [SPOT.hydrant]: 'hydrant', [SPOT.toilets]: 'toilets', [SPOT.metro]: 'metro',
  [SPOT.pole]: 'pole', [SPOT.swing]: 'swing', [SPOT.slide]: 'slide', [SPOT.play]: 'play', [SPOT.fitness]: 'fitness', [SPOT.table]: 'table', [SPOT.drink]: 'drink', [SPOT.bikes]: 'bikes', [SPOT.recycling]: 'recycling', [SPOT.dump]: 'dump', [SPOT.charger]: 'charger', [SPOT.parcel]: 'parcel', [SPOT.board]: 'board', [SPOT.picnic]: 'picnic', [SPOT.shelter]: 'shelter', [SPOT.poi]: 'sign',
};
/** radius of what one bumps into, metres */
const WIDE: Record<string, number> = { bench: 0.5, bin: 0.25, parklamp: 0.15, signals: 0.15, billboard: 0.4, kiosk: 1.6, statue: 1.1, memorial: 0.9, sculpture: 0.9, toilets: 1.6, pole: 0.18, slide: 0.8, table: 1, picnic: 0.9, dump: 1.2, recycling: 0.7, charger: 0.35, parcel: 0.7, fountain: 1.2, bollard: 0.15, hoop: 0.2, goal: 0.3, swing: 0.4, play: 1.2, fitness: 0.3, metro: 0.35, stop: 0.3, shelter: 0.3, atm: 0.35, board: 0.4 };

/** How steep the ground is, the same way for its light as on the map: slopes at the nodes, blended between them. */
function slopeAt(g: GroundData, x: number, y: number): [number, number] {
  const fx = Math.min(Math.max((x - g.west) / g.step, 1), g.size - 2.001);
  const fy = Math.min(Math.max((y - g.south) / g.step, 1), g.size - 2.001);
  const [i, j] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - i, fy - j];
  const out: [number, number] = [0, 0];
  for (const [di, dj, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) {
    const k = (j + dj) * g.size + i + di;
    out[0] += (w * (g.z[k + 1] - g.z[k - 1])) / (2 * g.step);
    out[1] += (w * (g.z[k + g.size] - g.z[k - g.size])) / (2 * g.step);
  }
  return out;
}

/** Distance from a point to a segment. */
export function away(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const t = long > 0 ? Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / long, 0), 1) : 0;
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

/** Metres to the edge of a polygon, positive inside. */
function polygonEdge(rings: Float32Array[], x: number, y: number): number {
  let inside = false;
  let d = Infinity;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
      d = Math.min(d, away(x, y, r[j], r[j + 1], r[i], r[i + 1]));
    }
  }
  return inside ? d : -d;
}

/** How much of every cell a polygon covers, with an edge `soft` metres wide. */
function areaMask(g: Grid, a: Area, soft: number): { each(visit: (k: number, share: number) => void): void } | null {
  const i0 = Math.max(Math.floor((a.box[0] - 1 - g.x) / g.step), 0);
  const i1 = Math.min(Math.ceil((a.box[2] + 1 - g.x) / g.step), g.size - 1);
  const j0 = Math.max(Math.floor((a.box[1] - 1 - g.y) / g.step), 0);
  const j1 = Math.min(Math.ceil((a.box[3] + 1 - g.y) / g.step), g.size - 1);
  if (i0 > i1 || j0 > j1) return null;
  const f = new Float32Array(g.size * g.size).fill(-1);
  splatArea(g, f, null, 0, a.rings, 1);
  return {
    each(visit) {
      for (let j = j0; j <= j1; j++) for (let i = i0, k = j * g.size + i0; i <= i1; i++, k++) {
        const d = Math.min(Math.max(0.5 + f[k] / soft, 0), 1);
        if (d > 0) visit(k, d);
      }
    },
  };
}

/** A flat piece of paint from a to b, `wide` metres wide, a finger over the ground. */
function patch(m: Mold, ax: number, ay: number, bx: number, by: number, wide: number, level: (x: number, y: number) => number, stuff: Stuff, tone: Tone, random: number): void {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const [sx, sy] = [((by - ay) / len) * (wide / 2), (-(bx - ax) / len) * (wide / 2)];
  const at = (x: number, y: number): [number, number, number] => [x, y, level(x, y) + 0.012];
  m.quad(at(ax + sx, ay + sy), at(bx + sx, by + sy), at(bx - sx, by - sy), at(ax - sx, ay - sy), [0, 0, 1], [0, 0, len, wide], stuff, tone, random);
}

function pointAt(line: Line, want: number): [number, number, number, number] {
  let run = 0;
  for (let i = 2; i < line.length; i += 2) {
    const [dx, dy] = [line[i] - line[i - 2], line[i + 1] - line[i - 1]];
    const len = Math.hypot(dx, dy);
    if (run + len >= want || i === line.length - 2) {
      const t = len ? Math.min((want - run) / len, 1) : 0;
      return [line[i - 2] + dx * t, line[i - 1] + dy * t, dx / (len || 1), dy / (len || 1)];
    }
    run += len;
  }
  return [line[0], line[1], 1, 0];
}

/** The piece of a line between two distances from its start. */
function slice(line: Line, from: number, to: number): Line {
  const [ax, ay] = pointAt(line, from);
  const out: Line = [ax, ay];
  let run = 0;
  for (let i = 2; i < line.length; i += 2) {
    run += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
    if (run > from + 0.01 && run < to - 0.01) out.push(line[i], line[i + 1]);
  }
  const [bx, by] = pointAt(line, to);
  out.push(bx, by);
  return out;
}

void [BACKWARDS, LIT, SIGNALS];
export type { Home };

/**
 * Open water. Astana has put its Ishim into a bed of sloping concrete, with a sill every few metres that takes
 * the speed out of them; in the mountains they run between stones. The map knows the middle of the water and
 * sometimes its banks. Two pictures of distances come of it: `bed`, metres inside the banks, and `gone`, as much of
 * it as nothing leads over. There the ground is open and one looks into the trough. A bridge needs no ground of its
 * own: it is a place where the ground has stayed, with a beam and a rail along its edge. Real: where the water runs,
 * how wide it is where somebody has drawn its banks, every lake and every bridge. Made up: how deep it lies, the
 * sills, the slabs, the rails and the stones.
 */
import { BRIDGE, FIELD, WAY } from '../../../shared/street.ts';
import { type Corner, cut, sheet, turned } from './basins.ts';
import { fence, type Site } from './lines.ts';
import type { Mold, Tone } from './mold.ts';
import { type Area, BLOCK, type Plan, type Road } from './plan.ts';
import { chance, contour, type Field, type Grid, holds, length, type Line, nearest, sample, soften, splat, splatArea, split, thin, within } from './raster.ts';

type Level = (x: number, y: number) => number;

/** One river from its source to where it ends, a point every few metres. */
interface Stream {
  way: number;
  x: number[];
  y: number[];
  /** metres from the source */
  run: number[];
  /** how far its banks are, seen downstream */
  left: number[];
  right: number[];
  /** half of the width the map gives it, 0 = its banks are an area of their own */
  half: number[];
  /** height of the ground here, but never more than anywhere farther up: water does not climb */
  low: number[];
  /** the same for the piece that ends here, in steps with a sill between them */
  step: number[];
  /** its first and its last point touch no other water */
  loose: [boolean, boolean];
}
interface Lake {
  area: Area;
  /** how high it stands */
  water: Level;
}
interface Waters {
  streams: Stream[];
  lakes: Lake[];
  /** areas that a stream runs through */
  banks: Area[];
  /** roads and paths that lead over water, by number */
  over: Set<number>;
  /** where they begin and end */
  heads: Set<string>;
}

/** How high a sill is, metres. */
const SILL = 0.5;
/** and how much farther down the trough goes than the water in it */
const UNDER = 0.65;
/** as far inside its banks as anybody asks, and as far outside */
const [REACH, NEAR] = [8, 3];
/** How much a lake leans at most, metres in a metre, and the squares in whose corners its height is known: eight of them side by side make a block. */
const [LEAN, POOL] = [0.002, BLOCK / 8];
/** what the picture of the owners says about an area with a stream and about a lake */
const [BANKS, LAKE] = [20000, 21000];
const CONCRETE: Tone = [0.36, 0.35, 0.33];
const SLAB: Tone = [0.3, 0.29, 0.27];
const RAILS: Tone[] = [[0.03, 0.03, 0.035], [0.05, 0.12, 0.09], [0.3, 0.32, 0.33]];

const between = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
const keyOf = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
const isWater = (r: Road) => r.way >= WAY.river && r.way <= WAY.ditch;
/** 0 in the city, 1 in the mountains, where nobody pours concrete */
const wildAt = (z: number) => between((z - 1090) / 110, 0, 1);
/** Water of a piece: how high it stands. */
const waterOf = (s: Stream, i: number): number => {
  const z = wildAt(s.low[i]) < 0.5 ? s.step[i] : (s.low[i] + s.low[Math.max(i - 1, 0)]) / 2;
  return z - depthOf(s.way, (s.left[i] + s.right[i]) / 2, z)[0];
};
/** How far the water lies under the banks, and how steep these are. */
function depthOf(way: number, half: number, z: number): [number, number] {
  const wild = wildAt(z);
  const slope = 1 - 0.42 * wild;
  const [deep, least] = way === WAY.river ? [2, 0.9] : way === WAY.canal ? [1, 0.8] : way === WAY.stream ? [0.8, 0.5] : [0.4, 0.25];
  return [Math.max(Math.min(deep * (1 - 0.45 * wild), (half - least) * slope), 0.2), slope];
}

// ---------------------------------------------------------------- what the map knows, once for a tile

/** Lines that go on into each other without a fork. */
function chained(roads: Road[]): Road[][] {
  const [starts, ends] = [new Map<string, Road[]>(), new Map<string, Road[]>()];
  const add = (m: Map<string, Road[]>, k: string, r: Road) => void m.set(k, [...(m.get(k) ?? []), r]);
  const first = (r: Road) => keyOf(r.x[0], r.y[0]);
  const last = (r: Road) => keyOf(r.x[r.x.length - 1], r.y[r.y.length - 1]);
  for (const r of roads) {
    add(starts, first(r), r);
    add(ends, last(r), r);
  }
  const only = (k: string, way: number) => {
    const [s, e] = [starts.get(k) ?? [], ends.get(k) ?? []];
    return s.length === 1 && e.length === 1 && s[0].way === way && e[0].way === way && s[0] !== e[0];
  };
  const used = new Set<Road>();
  const out: Road[][] = [];
  const follow = (r: Road) => {
    const chain: Road[] = [];
    for (let at: Road | undefined = r; at && !used.has(at); at = only(last(at), at.way) ? starts.get(last(at))![0] : undefined) {
      used.add(at);
      chain.push(at);
    }
    if (chain.length) out.push(chain);
  };
  for (const r of roads) if (!only(first(r), r.way)) follow(r);
  for (const r of roads) follow(r);
  return out;
}

/** A line without corners, a point at least every three metres. */
function rounded(line: Line): Line {
  const out: Line = [line[0], line[1]];
  for (let i = 2; i < line.length - 2; i += 2) {
    const [x, y] = [line[i], line[i + 1]];
    const [ax, ay, bx, by] = [line[i - 2] - x, line[i - 1] - y, line[i + 2] - x, line[i + 3] - y];
    const [a, b] = [Math.hypot(ax, ay) || 1, Math.hypot(bx, by) || 1];
    const c = Math.min(4, 0.42 * a, 0.42 * b);
    if ((ax * bx + ay * by) / (a * b) < -0.995) {
      out.push(x, y);
      continue;
    }
    for (const t of [0, 0.25, 0.5, 0.75, 1]) out.push(x + (ax / a) * c * (1 - t) ** 2 + (bx / b) * c * t * t, y + (ay / a) * c * (1 - t) ** 2 + (by / b) * c * t * t);
  }
  out.push(line[line.length - 2], line[line.length - 1]);
  return split(out, 3);
}

/** Metres from a point to the edge of an area, straight ahead. */
function ahead(rings: Float32Array[], x: number, y: number, dx: number, dy: number, most: number): number {
  let far = most;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const [ex, ey, qx, qy] = [r[i] - r[j], r[i + 1] - r[j + 1], r[j] - x, r[j + 1] - y];
      const d = dx * ey - dy * ex;
      if (Math.abs(d) < 1e-9) continue;
      const [t, u] = [(qx * ey - qy * ex) / d, (qx * dy - qy * dx) / d];
      if (t > 0 && t < far && u >= 0 && u <= 1) far = t;
    }
  }
  return far;
}
const inArea = (a: Area, x: number, y: number) => x > a.box[0] && x < a.box[2] && y > a.box[1] && y < a.box[3] && a.rings.reduce((odd, r) => odd !== holds(r, x, y), false);

function meet(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) <= 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) <= 0;
}

/**
 * A lake lies level, but the ground of the map has one number every 64 m and leans wherever the city does:
 * level water would leave half of every pond dry. So it leans with its shores, no more than anybody notices, and stays under them everywhere.
 */
function lakeOf(area: Area, level: Level): Lake {
  const rim = area.rings.flatMap((r) => split([...r, r[0], r[1]], 10));
  const high = rim.filter((_, i) => i % 2 === 0).map((x, i) => level(x, rim[2 * i + 1]) - 0.45);
  const corners = new Map<number, number>();
  const corner = (i: number, j: number): number => {
    const key = (i + 4096) * 8192 + j + 4096;
    let z = corners.get(key);
    if (z === undefined) {
      z = Infinity;
      for (let k = 0; k < high.length; k++) z = Math.min(z, high[k] + LEAN * Math.hypot(rim[2 * k] - i * POOL, rim[2 * k + 1] - j * POOL));
      corners.set(key, z);
    }
    return z;
  };
  let [li, lj, a, b, c, d] = [NaN, NaN, 0, 0, 0, 0];
  const water = (x: number, y: number): number => {
    const [i, j] = [Math.floor(x / POOL), Math.floor(y / POOL)];
    if (i !== li || j !== lj) [li, lj, a, b, c, d] = [i, j, corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
    const [u, v] = [x / POOL - i, y / POOL - j];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  return { area, water };
}
/** Metres from shore to shore, more or less. */
function widthOf({ rings: [r] }: Area): number {
  let [area, around] = [0, 0];
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    area += r[j] * r[i + 1] - r[i] * r[j + 1];
    around += Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]);
  }
  return Math.abs(area) / Math.max(around, 1);
}

const known = new WeakMap<Plan, Waters>();
function watersOf(plan: Plan, level: Level): Waters {
  const before = known.get(plan);
  if (before) return before;
  const areas = plan.areas.filter((a) => a.field === FIELD.water);
  const streams = chained(plan.roads.filter(isWater)).map((chain): Stream => {
    const s: Stream = { way: chain[0].way, x: [], y: [], run: [], left: [], right: [], half: [], low: [], step: [], loose: [true, true] };
    const raw: Line = [];
    const halves: [number, number][] = [];
    for (const r of chain) {
      for (let i = raw.length ? 1 : 0; i < r.x.length; i++) raw.push(r.x[i], r.y[i]);
      halves.push([length(raw), Math.max(r.half, r.way === WAY.ditch ? 0.6 : 0.9)]);
    }
    const n = raw.length;
    // whoever drew it uphill did not mean it
    const up = level(raw[n - 2], raw[n - 1]) - level(raw[0], raw[1]) > 2;
    const line = rounded(up ? raw.map((_, i) => raw[n - 2 - i + 2 * (i % 2)]) : raw);
    const total = length(raw);
    let [run, low] = [0, Infinity];
    for (let i = 0; i < line.length; i += 2) {
      const [x, y] = [line[i], line[i + 1]];
      const [px, py] = i ? [line[i - 2], line[i - 1]] : [x, y];
      run += Math.hypot(x - px, y - py);
      low = Math.min(low, level(x, y));
      const half = (halves.find(([end]) => (up ? total - run : run) <= end + 0.5) ?? halves[halves.length - 1])[1];
      s.x.push(x);
      s.y.push(y);
      s.run.push(run);
      s.half.push(half);
      s.left.push(half);
      s.right.push(half);
      s.low.push(low);
      s.step.push(Math.round(((s.low[i / 2 - 1] ?? low) + low) / 2 / SILL) * SILL);
    }
    return s;
  });

  for (const s of streams) {
    const n = s.x.length - 1;
    const free = (x: number, y: number) => !streams.some((o) => o !== s && o.x.some((ox, i) => Math.abs(ox - x) < 1 && Math.abs(o.y[i] - y) < 1));
    s.loose = [free(s.x[0], s.y[0]), free(s.x[n], s.y[n])];
  }

  // ---- areas: some are the banks of a river, some are lakes
  const [lakes, banks]: [Lake[], Area[]] = [[], []];
  for (const area of areas) {
    const inside: [Stream, number][] = [];
    for (const s of streams) for (let i = 0; i < s.x.length; i++) if (inArea(area, s.x[i], s.y[i])) inside.push([s, i]);
    const heights = inside.map(([s, i]) => level(s.x[i], s.y[i]));
    if (inside.length < 3 || Math.max(...heights) - Math.min(...heights) < 0.8 || widthOf(area) > 40) {
      lakes.push(lakeOf(area, level));
      continue;
    }
    banks.push(area);
    for (const [s, i] of inside) {
      const [a, b] = [Math.max(i - 1, 0), Math.min(i + 1, s.x.length - 1)];
      const d = Math.hypot(s.x[b] - s.x[a], s.y[b] - s.y[a]) || 1;
      const [dx, dy] = [(s.x[b] - s.x[a]) / d, (s.y[b] - s.y[a]) / d];
      s.left[i] = ahead(area.rings, s.x[i], s.y[i], -dy, dx, 45);
      s.right[i] = ahead(area.rings, s.x[i], s.y[i], dy, -dx, 45);
      s.half[i] = 0;
    }
  }

  // ---- what leads over the water
  const over = new Set<number>();
  plan.near.roads.forEach((list, k) => {
    const wet = list.filter(([no]) => isWater(plan.roads[no]));
    const pools = plan.near.areas[k].map((i) => plan.areas[i]).filter((a) => a.field === FIELD.water);
    if (!wet.length && !pools.length) return;
    for (const [no, i] of list) {
      const r = plan.roads[no];
      if (r.way > WAY.cycleway || over.has(no)) continue;
      const [ax, ay, bx, by] = [r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]];
      if (wet.some(([w, j]) => meet(ax, ay, bx, by, plan.roads[w].x[j - 1], plan.roads[w].y[j - 1], plan.roads[w].x[j], plan.roads[w].y[j]))) over.add(no);
      else if (r.flags & BRIDGE && pools.some((a) => [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => inArea(a, ax + (bx - ax) * t, ay + (by - ay) * t)))) over.add(no);
    }
  });
  const heads = new Set([...over].flatMap((no) => {
    const { x, y } = plan.roads[no];
    return [keyOf(x[0], y[0]), keyOf(x[x.length - 1], y[y.length - 1])];
  }));
  const w: Waters = { streams, lakes, banks, over, heads };
  known.set(plan, w);
  return w;
}

/** Roads and paths of a tile that lead over water: the ground stays under them. */
export const bridges = (plan: Plan, level: Level): Set<number> => watersOf(plan, level).over;

// ---------------------------------------------------------------- one block

export interface Flow {
  /** metres inside the banks, whether something leads over them or not */
  bed: Field;
  /** metres inside open water: no ground here */
  gone: Field;
  /** along these nobody gets any farther */
  rims: Line[];
  /** x, y, z, turn, size, random of every boulder */
  rocks: number[];
  build(site: Site): void;
}

let scratch: { size: number; bed: Field; gone: Field; deck: Field; keep: Field; owner: Int16Array } | null = null;

/** The part of the tile's water that touches a block; null = none. `wall` = metres inside houses; where a bridge lies `walk` learns of it. */
export function flow(plan: Plan, no: number, x0: number, y0: number, g: Grid, level: Level, wall: Field, walk: Field): Flow | null {
  const { streams, lakes, banks, over, heads } = watersOf(plan, level);
  const { size, step } = g;
  const reach = [x0 - 16, y0 - 16, x0 + BLOCK + 16, y0 + BLOCK + 16];
  const touches = (a: Area) => a.box[0] < reach[2] && a.box[2] > reach[0] && a.box[1] < reach[3] && a.box[3] > reach[1];
  /** stream and point of every piece near the block */
  const parts: [Stream, number][] = [];
  for (const s of streams) for (let i = 1; i < s.x.length; i++) if (s.x[i] > reach[0] && s.x[i] < reach[2] && s.y[i] > reach[1] && s.y[i] < reach[3]) parts.push([s, i]);
  const [shores, pools] = [banks.filter(touches), lakes.filter((l) => touches(l.area))];
  if (!parts.length && !shores.length && !pools.length) return null;

  if (scratch?.size !== size) {
    const f = () => new Float32Array(size * size);
    scratch = { size, bed: f(), gone: f(), deck: f(), keep: f(), owner: new Int16Array(size * size) };
  }
  const { bed, gone, deck, keep, owner } = scratch;
  for (const f of [bed, deck, keep]) f.fill(-REACH);
  owner.fill(-1);
  parts.forEach(([s, i], k) => {
    if (s.half[i]) splat(g, bed, owner, k, s.x[i - 1], s.y[i - 1], s.x[i], s.y[i], s.half[i], NEAR);
  });
  shores.forEach((a, k) => splatArea(g, bed, owner, BANKS + k, a.rings, REACH));
  pools.forEach((l, k) => splatArea(g, bed, owner, LAKE + k, l.area.rings, REACH));

  // ---- a road beside the water keeps its ground, and so does a house; the bottom of a lake goes down all the way from there
  const room = pools.length ? REACH : NEAR + 1;
  const wet = [...shores.map((a) => a.box), ...pools.map((l) => l.area.box), ...parts.map(([s, i]) => [Math.min(s.x[i - 1], s.x[i]) - s.half[i], Math.min(s.y[i - 1], s.y[i]) - s.half[i], Math.max(s.x[i - 1], s.x[i]) + s.half[i], Math.max(s.y[i - 1], s.y[i]) + s.half[i]])];
  for (const [r, i] of plan.near.roads[no].map(([n, i]): [Road, number] => [plan.roads[n], i])) {
    if (r.way > WAY.cycleway) continue;
    let [ax, ay, bx, by] = [r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]];
    const car = r.way <= WAY.track;
    const far = r.half + 1.3 + room;
    if (!wet.some((b) => Math.min(ax, bx) - far < b[2] && Math.max(ax, bx) + far > b[0] && Math.min(ay, by) - far < b[3] && Math.max(ay, by) + far > b[1])) continue;
    if (over.has(r.no)) {
      splat(g, deck, null, 0, ax, ay, bx, by, r.half + (r.way <= WAY.street ? 1.3 : car ? 0.5 : 0.25), NEAR);
      continue;
    }
    if (r.flags & BRIDGE) continue;
    const wide = r.half + (car ? 0.6 : 0.4);
    const long = Math.hypot(bx - ax, by - ay) || 1;
    // where a bridge goes on from here, no round end reaches out over the water
    const [from, to] = [i === 1 && heads.has(keyOf(ax, ay)) ? wide : 0, i === r.x.length - 1 && heads.has(keyOf(bx, by)) ? wide : 0];
    if (from + to >= long) continue;
    const [dx, dy] = [(bx - ax) / long, (by - ay) / long];
    [ax, ay, bx, by] = [ax + dx * from, ay + dy * from, bx - dx * to, by - dy * to];
    splat(g, keep, null, 0, ax, ay, bx, by, wide, room);
  }
  for (const i of plan.near.areas[no]) {
    const a = plan.areas[i];
    if (a.field === FIELD.plaza || a.field === FIELD.parking || a.field === FIELD.apron) splatArea(g, deck, null, 0, a.rings, NEAR, 0.3);
  }
  for (let k = 0; k < bed.length; k++) bed[k] = Math.min(bed[k], -keep[k], -wall[k] - 0.4);
  soften(bed, size, Math.max(Math.round(0.6 / step), 1));
  // nobody has drawn the banks of a mountain river with a ruler
  if (level(x0 + BLOCK / 2, y0 + BLOCK / 2) > 1050) {
    for (let j = 0, k = 0; j < size; j++) {
      for (let i = 0; i < size; i++, k++) {
        if (bed[k] < -1.2 || bed[k] > 1.5) continue;
        const [x, y] = [g.x + i * step, g.y + j * step];
        bed[k] += wildAt(level(x, y)) * 0.8 * (rough(x / 2.6, y / 2.6) - 0.5);
      }
    }
  }
  let [any, broad] = [false, 0];
  for (let k = 0; k < bed.length; k++) {
    gone[k] = Math.min(bed[k], -deck[k]);
    if (bed[k] <= -0.6) continue;
    any = true;
    if (bed[k] > 3 && owner[k] < LAKE) broad += step * step;
    // what is left of a bridge beside its road is a pavement
    walk[k] = Math.max(walk[k], Math.min(deck[k], bed[k] + 0.6));
  }
  if (!any) return null;

  const at = (f: Field) => (x: number, y: number) => sample(g, f, x, y);
  const [bedAt, deckAt] = [at(bed), at(deck)];
  const asked = new Map<number, [Stream, number] | null>();
  /** the piece of a stream a point belongs to */
  const pieceAt = (x: number, y: number): [Stream, number] | null => {
    const own = nearest(g, owner, x, y);
    if (own >= 0 && own < BANKS) return parts[own];
    if (own < BANKS || own >= LAKE) return null;
    // between banks of their own: whichever is nearest, asked once for every square metre
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const key = (j - y0 + 64) * 1024 + i - x0 + 64;
    let best = asked.get(key);
    if (best === undefined) {
      best = null;
      let far = Infinity;
      for (const p of parts) {
        const d = (p[0].x[p[1]] - i - 0.5) ** 2 + (p[0].y[p[1]] - j - 0.5) ** 2;
        if (d < far) [best, far] = [p, d];
      }
      asked.set(key, best);
    }
    return best;
  };
  const lakeAt = (x: number, y: number): Lake | null => {
    const own = nearest(g, owner, x, y);
    return own >= LAKE ? pools[own - LAKE] : null;
  };
  const halfOf = (s: Stream, i: number) => (s.left[i] + s.right[i]) / 2;
  /** The trough itself, without water, stones and sand. */
  const floorAt = (x: number, y: number, inside: number): number => {
    const ground = level(x, y);
    const lake = lakeAt(x, y);
    if (lake) return Math.max(ground - inside * 0.8, Math.min(lake.water(x, y) - 0.6, ground - 0.03));
    const p = pieceAt(x, y);
    if (!p) return ground - Math.min(inside, 2);
    const [s, i] = p;
    const [deep, slope] = depthOf(s.way, halfOf(s, i), ground);
    const [dx, dy] = [s.x[i] - s.x[i - 1], s.y[i] - s.y[i - 1]];
    const d = Math.hypot(dx, dy) || 1;
    const [t, off] = [between(((x - s.x[i - 1]) * dx + (y - s.y[i - 1]) * dy) / (d * d), 0, 1), ((x - s.x[i - 1]) * dy - (y - s.y[i - 1]) * dx) / d];
    const all = ground - (s.low[i - 1] + (s.low[i] - s.low[i - 1]) * t) + deep + UNDER;
    // whatever squeezes it, a house or the end of a bridge: its banks get steeper there, and the water has its way
    const left = Math.max(Math.abs(off) - Math.max((off > 0 ? s.right[i] : s.left[i]) - (deep + UNDER) / slope, 0.35), 0);
    return ground - Math.min(all, Math.max(inside * slope, (all * inside) / Math.max(inside + left, 0.05)));
  };
  const [open, x1, y1] = [contour(g, gone, 0), x0 + BLOCK, y0 + BLOCK];
  const mine = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1;

  // ---- boulders: many in the mountains, a few small ones that the last flood has left in the city
  const rocks: number[] = [];
  const GAP = 2.3;
  for (let j = Math.floor(y0 / GAP); j * GAP < y1; j++) {
    for (let i = Math.floor(x0 / GAP); i * GAP < x1; i++) {
      const [x, y, dice] = [(i + chance(i, j, 201)) * GAP, (j + chance(i, j, 202)) * GAP, chance(i, j, 203)];
      if (!mine(x, y)) continue;
      const inside = bedAt(x, y);
      if (inside < -0.5 || lakeAt(x, y) || (deckAt(x, y) > -0.4 && inside < 0.8)) continue;
      const p = pieceAt(x, y);
      if (!p || p[0].way === WAY.ditch || p[0].way === WAY.canal) continue;
      const ground = level(x, y);
      const wild = wildAt(ground);
      const [deep, slope] = depthOf(p[0].way, halfOf(...p), ground);
      const low = inside * slope > deep - 0.3;
      if (dice > (low ? 0.16 + 0.5 * wild : 0.42 * wild)) continue;
      const big = (0.22 + 0.5 * chance(i, j, 204) ** 2) * (1 + 1.1 * wild * chance(i, j, 205)) * (p[0].way === WAY.stream ? 0.6 : 1);
      rocks.push(x, y, Math.max(floorAt(x, y, Math.max(inside, 0)), low ? waterOf(...p) : -Infinity) - big * 0.25, chance(i, j, 206) * 6.28, big, chance(i, j, 207));
    }
  }

  const build = ({ still, road }: Site): void => {
    const rimOf = new Map(pools.map((l) => [l, along(l.area.rings, reach)]));
    // a brook needs small cells; beside a basin as wide as a football field it has to do without
    const fine = broad < 1500 && parts.some(([s, i]) => s.half[i] > 0 && (s.way === WAY.stream || s.way === WAY.ditch));
    trough(still, x0, y0, fine ? 0.5 : 1, bedAt, floorAt, (x, y) => {
      const lake = lakeAt(x, y);
      if (lake) return [lake.water(x, y), true];
      const p = pieceAt(x, y);
      return p ? [waterOf(...p), p[0].half[p[1]] > 0] : [level(x, y) - 2, false];
    }, (x, y) => {
      const lake = lakeAt(x, y);
      if (lake) return [rimOf.get(lake)!(x, y), wildAt(level(x, y))];
      const p = pieceAt(x, y);
      if (!p) return [x + y, 0];
      const [s, i] = p;
      const [dx, dy, d] = [s.x[i] - s.x[i - 1], s.y[i] - s.y[i - 1], s.run[i] - s.run[i - 1] || 1];
      const t = ((x - s.x[i - 1]) * dx + (y - s.y[i - 1]) * dy) / d;
      return [s.run[i - 1] + between(t, -0.6, d + 0.6), s.way === WAY.ditch ? 1 : wildAt(level(x, y))];
    });
    ribbon(still, parts, mine, bedAt, level, (s, x, y) => {
      if (lakeAt(x, y)) return true;
      const p = pieceAt(x, y);
      return !!p && p[0] !== s && depthOf(p[0].way, halfOf(...p), level(x, y))[0] > depthOf(s.way, 9, level(x, y))[0] + 0.3 && bedAt(x, y) > depthOf(s.way, 9, level(x, y))[0];
    });
    for (const lake of pools) surface(still, lake, x0, y0);

    // ---- along the edge: a rim of concrete with a rail, or the beam of a bridge
    for (const line of within(open, x0, y0, BLOCK)) {
      for (const [bridge, edge] of sorted(line, (x, y) => bedAt(x, y) > 0.3)) {
        const p = thin(edge, 0.05);
        if (length(p) < 0.25) continue;
        const [mx, my] = [p[2 * Math.floor(p.length / 4)], p[2 * Math.floor(p.length / 4) + 1]];
        const own = pieceAt(mx, my);
        const z = level(mx, my);
        const deep = own ? depthOf(own[0].way, halfOf(...own), z)[0] : 0.8;
        const dice = chance(Math.floor(mx / 400), Math.floor(my / 400), 211);
        const line = split(p, 5);
        if (bridge) {
          const thick = between(deep * 0.42, 0.2, 0.85);
          still.pull(line, [[0.36, -thick], [-0.05, -thick], [-0.05, 0.13], [0.3, 0.13], [0.3, -0.06]], level, 'concrete', CONCRETE, 0, dice);
          if (deep > 0.45) fence({ still, level: (x, y) => level(x, y) + 0.12, road }, beside(line, 0.12), 1, 'bars', RAILS[Math.floor(dice * 3)], dice);
        } else if (wildAt(z) < 0.5 && own?.[0].way !== WAY.ditch) {
          still.pull(line, [[-0.07, -0.45], [-0.07, 0.11], [0.24, 0.11], [0.24, -0.08]], level, 'concrete', CONCRETE, 0, dice);
          if (own && own[0].way === WAY.river) fence({ still, level: (x, y) => level(x, y) + 0.1, road }, beside(line, 0.09), 0.95, 'bars', RAILS[Math.floor(dice * 3)], dice);
        }
      }
    }
    // ---- a bridge seen from below
    spread(x0, y0, 2.5, (x, y) => Math.min(bedAt(x, y), deckAt(x, y)), 0, Infinity, (x, y) => {
      const p = pieceAt(x, y);
      const deep = p ? depthOf(p[0].way, halfOf(...p), level(x, y))[0] : 0.8;
      return still.vertex(x, y, level(x, y) - between(deep * 0.42, 0.2, 0.85) + 0.02, 0, 0, -1, x - x0, y - y0, 'concrete', SLAB, 0.5);
    }, (a, b, c) => still.triangle(a, c, b));
  };
  return { bed, gone, rims: open, rocks, build };
}

/** Noise, one hill and one hollow a metre or so apart, 0..1. */
function rough(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  return (chance(i, j, 221) * (1 - u) + chance(i + 1, j, 221) * u) * (1 - v) + (chance(i, j + 1, 221) * (1 - u) + chance(i + 1, j + 1, 221) * u) * v;
}

/** Pieces of a line for which the question has the same answer; short ones follow their neighbour. */
function sorted(line: Line, ask: (x: number, y: number) => boolean): [boolean, Line][] {
  const out: [boolean, Line][] = [];
  for (let i = 2; i < line.length; i += 2) {
    const yes = ask((line[i] + line[i - 2]) / 2, (line[i + 1] + line[i - 1]) / 2);
    const last = out[out.length - 1];
    if (last && (last[0] === yes || length(last[1]) < 0.8)) {
      if (last[0] !== yes) last[0] = yes;
      last[1].push(line[i], line[i + 1]);
    } else out.push([yes, [line[i - 2], line[i - 1], line[i], line[i + 1]]]);
  }
  return out;
}

/** What is left of a fence that somebody has drawn through the water. */
export function dry(line: Line, inside: (x: number, y: number) => number): Line[] {
  const p = split(line, 0.5);
  return sorted(p, (x, y) => inside(x, y) > 0.1).filter(([wet]) => !wet).map(([, l]) => thin(l, 0.02));
}

/** The same line, `off` metres to the right. */
function beside(line: Line, off: number): Line {
  const out: Line = [];
  for (let i = 0; i < line.length; i += 2) {
    const [a, b] = [Math.max(i - 2, 0), Math.min(i + 2, line.length - 2)];
    const [dx, dy] = [line[b] - line[a], line[b + 1] - line[a + 1]];
    const d = Math.hypot(dx, dy) || 1;
    out.push(line[i] + (dy / d) * off, line[i + 1] - (dx / d) * off);
  }
  return out;
}

/** Metres along the shore of a lake for whoever stands near it. */
function along(rings: Float32Array[], reach: number[]): (x: number, y: number) => number {
  const sides: number[][] = [];
  for (const r of rings) {
    let run = 0;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const [ax, ay, dx, dy] = [r[j], r[j + 1], r[i] - r[j], r[i + 1] - r[j + 1]];
      const d = Math.hypot(dx, dy) || 1;
      if (Math.max(ax, r[i]) > reach[0] - 30 && Math.min(ax, r[i]) < reach[2] + 30 && Math.max(ay, r[i + 1]) > reach[1] - 30 && Math.min(ay, r[i + 1]) < reach[3] + 30) sides.push([ax, ay, dx / d, dy / d, d, run]);
      run += d;
    }
  }
  return (x, y) => {
    let [best, near] = [0, Infinity];
    for (const [ax, ay, dx, dy, d, run] of sides) {
      const t = between((x - ax) * dx + (y - ay) * dy, 0, d);
      const far = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
      if (far < near) [best, near] = [run + t, far];
    }
    return best;
  };
}

/** Triangles over all of a block where a value lies between two numbers; cells of `wide` metres share their corners. No cell where nobody sees any of the four. */
function spread(x0: number, y0: number, wide: number, value: (x: number, y: number) => number, low: number, high: number, put: (x: number, y: number, v: number) => number, face: (a: number, b: number, c: number) => void, unseen?: (x: number, y: number, v: number) => boolean): void {
  const n = Math.round(BLOCK / wide);
  const w = n + 1;
  const [v, dark] = [new Float32Array(w * w), new Uint8Array(w * w)];
  for (let j = 0, k = 0; j < w; j++) {
    for (let i = 0; i < w; i++, k++) {
      const [x, y] = [x0 + i * wide, y0 + j * wide];
      v[k] = value(x, y);
      if (unseen && v[k] > low && v[k] < high && unseen(x, y, v[k])) dark[k] = 1;
    }
  }
  const made = new Map<number, number>();
  const once = (key: number, x: number, y: number, value: number) => {
    let k = made.get(key);
    if (k === undefined) made.set(key, (k = put(x, y, value)));
    return k;
  };
  const ring: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const c = j * w + i;
      const [a, b, d, e] = [v[c], v[c + 1], v[c + w + 1], v[c + w]];
      if (Math.max(a, b, d, e) <= low || Math.min(a, b, d, e) >= high || (dark[c] && dark[c + 1] && dark[c + w + 1] && dark[c + w])) continue;
      ring.length = 0;
      for (const [pi, pj, qi, qj, edge] of [[i, j, i + 1, j, 1], [i + 1, j, i + 1, j + 1, 3], [i + 1, j + 1, i, j + 1, 1], [i, j + 1, i, j, 3]]) {
        const [vp, vq] = [v[pj * w + pi], v[qj * w + qi]];
        if (vp > low && vp < high) ring.push(once(8 * (pj * w + pi), x0 + pi * wide, y0 + pj * wide, vp));
        if (vp > low === vq > low && vp > high === vq > high) continue;
        // an edge belongs to its lower left corner
        const own = 8 * (Math.min(pj, qj) * w + Math.min(pi, qi)) + edge;
        for (const [border, t] of [[low, (low - vp) / (vq - vp)], [high, (high - vp) / (vq - vp)]].filter(([border]) => vp > border !== vq > border).sort((p, q) => p[1] - q[1])) {
          ring.push(once(own + (border === high ? 1 : 0), x0 + (pi + (qi - pi) * t) * wide, y0 + (pj + (qj - pj) * t) * wide, border));
        }
      }
      for (let k = 2; k < ring.length; k++) face(ring[0], ring[k - 1], ring[k]);
    }
  }
}

/** The slabs of the banks and the bottom; `water` = how high it stands and whether it hides all that lies below, `about` = metres along the stream and how wild it is. */
function trough(m: Mold, x0: number, y0: number, wide: number, bed: (x: number, y: number) => number, floor: (x: number, y: number, inside: number) => number, water: (x: number, y: number) => [number, boolean], about: (x: number, y: number) => [number, number]): void {
  // it begins a finger under the grass, with a collar around it, so that nobody sees through a crack
  const LIP = 0.035;
  spread(x0, y0, wide, bed, -0.45, 0, (x, y) => {
    const [run, wild] = about(x, y);
    return m.vertex(x, y, floor(x, y, 0) - LIP, 0, 0, 1, run, 0, 'slab', [0.4, 0, 0], wild);
  }, (a, b, c) => m.triangle(a, b, c));
  const e = 0.35;
  spread(x0, y0, wide, bed, 0, Infinity, (x, y, v) => {
    const z = floor(x, y, v);
    const z0 = floor(x, y, 0);
    const down = (px: number, py: number) => floor(px, py, Math.max(bed(px, py), 0));
    const [nx, ny] = [(down(x - e, y) - down(x + e, y)) / (2 * e), (down(x, y - e) - down(x, y + e)) / (2 * e)];
    const d = Math.hypot(nx, ny, 1);
    const [run, wild] = about(x, y);
    // the shader wants to know how far it is to the water
    return m.vertex(x, y, z - LIP, nx / d, ny / d, 1 / d, run, Math.hypot(v, z0 - z), 'slab', [between((Math.max(z - water(x, y)[0], -0.4) * 1.4 + 0.6) / 8, 0, 1), 0, 0], wild);
  }, (a, b, c) => m.triangle(a, b, c), (x, y, v) => {
    const [top, hides] = water(x, y);
    return hides && floor(x, y, v) < top - UNDER / 2;
  });
}

/** Water, sand and stones between the banks: level pieces with a fall at the end of each. The slabs cut off whatever is too wide. */
function ribbon(m: Mold, parts: [Stream, number][], mine: (x: number, y: number) => boolean, bed: (x: number, y: number) => number, level: Level, ends: (s: Stream, x: number, y: number) => boolean): void {
  const across = (s: Stream, i: number): [number, number] => {
    const [a, b] = [Math.max(i - 1, 0), Math.min(i + 1, s.x.length - 1)];
    const d = Math.hypot(s.x[b] - s.x[a], s.y[b] - s.y[a]) || 1;
    return [(s.y[b] - s.y[a]) / d, -(s.x[b] - s.x[a]) / d];
  };
  for (const [s, i] of parts) {
    const [mx, my] = [(s.x[i] + s.x[i - 1]) / 2, (s.y[i] + s.y[i - 1]) / 2];
    if (!mine(mx, my) || ends(s, mx, my) || bed(mx, my) < 0) continue;
    const half = (s.left[i] + s.right[i]) / 2;
    const wild = s.way === WAY.ditch ? 0.6 : wildAt(level(mx, my));
    const [deep, slope] = depthOf(s.way, half, s.step[i]);
    /** the water of piece `i` at one of its ends */
    const height = (i: number, k: number) => (wildAt(s.low[i]) < 0.5 ? s.step[i] : s.low[k]) - depthOf(s.way, (s.left[i] + s.right[i]) / 2, s.step[i])[0];
    const [top, z] = [height(i, i - 1), height(i, i)];
    // what the shader has to know: half of the width one sees, how wild it is, how steep the river runs here
    const far = Math.min(i + 6, s.x.length - 1);
    const steep = between((level(s.x[i], s.y[i]) - level(s.x[far], s.y[far])) / Math.max(s.run[far] - s.run[i], 1), 0, 0.2) * 5;
    const tone: Tone = [between((half - deep / slope) / 32, 0.01, 1), wild, steep];
    // below a sill the water is white
    const foam = i > 1 && height(i - 1, i - 1) - top > 0.1 ? 0.45 : 0;
    const edge = (k: number, out: number, z: number, u: number, normal: readonly [number, number, number], part: number): [number, number] => {
      const [nx, ny] = across(s, k);
      const [dx, dy] = [-ny, nx];
      const put = (off: number, r: number) => m.vertex(s.x[k] + nx * off + dx * out, s.y[k] + ny * off + dy * out, z, ...normal, u, r, 'bed', tone, part);
      const w = (s.left[k] + s.right[k]) / 2;
      return [put(-s.left[k], -w), put(s.right[k], w)];
    };
    const face = ([a, b]: [number, number], [c, d]: [number, number]) => {
      m.triangle(a, b, d);
      m.triangle(a, d, c);
    };
    // it goes on into the slab where the line begins and ends
    const [first, last] = [i === 1 && s.loose[0] ? -half : 0, i === s.x.length - 1 && s.loose[1] ? half : 0];
    face(edge(i - 1, first, top, s.run[i - 1] + first, [0, 0, 1], foam), edge(i, last, z, s.run[i] + last, [0, 0, 1], 0));
    if (i === s.x.length - 1) continue;
    const [qx, qy] = [(s.x[i] + s.x[i + 1]) / 2, (s.y[i] + s.y[i + 1]) / 2];
    const over = ends(s, qx, qy);
    const next = over ? z - 1.4 : height(i + 1, i);
    if (z - next < 0.05) continue;
    const [nx, ny] = across(s, i);
    const normal = [-ny, nx, 0] as const;
    if (wild < 0.5) {
      // a beam of concrete lies across it, water runs over its edge
      const [w0, w1] = [-s.left[i], s.right[i]];
      const at = (off: number, out: number, h: number): [number, number, number] => [s.x[i] + nx * off - ny * out, s.y[i] + ny * off + nx * out, h];
      m.quad(at(w1, 0, next - 0.3), at(w0, 0, next - 0.3), at(w0, 0, z + 0.05), at(w1, 0, z + 0.05), [-ny, nx, 0], [0, 0, w1 - w0, z - next + 0.35], 'concrete', SLAB, 0.4);
      m.quad(at(w0, -0.4, z + 0.05), at(w1, -0.4, z + 0.05), at(w1, 0, z + 0.05), at(w0, 0, z + 0.05), [0, 0, 1], [0, 0, w1 - w0, 0.4], 'concrete', SLAB, 0.4);
      face(edge(i, -0.4, z + 0.065, s.run[i] - 0.4, [0, 0, 1], 1), edge(i, 0.03, z + 0.065, s.run[i], [0, 0, 1], 1));
      face(edge(i, 0.03, z + 0.065, s.run[i], normal, 1), edge(i, 0.12, next, s.run[i] + z - next, normal, 1));
    } else face(edge(i, 0, z, s.run[i], normal, 0), edge(i, 0.45, next, s.run[i] + z - next, normal, 0));
  }
}

/** The part of a shape between two lines that run along x or along y. */
function band(s: Corner[], from: number, to: number, along: 'x' | 'y'): Corner[] {
  const of = (x: number, y: number) => (along === 'x' ? x : y);
  const half = cut(s, (x, y) => of(x, y) - from, 1);
  return half.length > 2 ? cut(half, (x, y) => to - of(x, y), 1) : [];
}

/** The water of a lake, square by square. It goes on under its islands, they stand higher. */
function surface(m: Mold, { area, water }: Lake, x0: number, y0: number): void {
  const all = band(band(turned(area.rings[0]), x0, x0 + BLOCK, 'x'), y0, y0 + BLOCK, 'y');
  for (let x = x0; x < x0 + BLOCK; x += POOL) {
    const row = band(all, x, x + POOL, 'x');
    for (let y = y0; y < y0 + BLOCK; y += POOL) {
      const piece = band(row, y, y + POOL, 'y');
      if (piece.length < 3) continue;
      const deep: Tone = water(x, y) > 2300 ? [0.02, 0.13, 0.14] : [0.022, 0.05, 0.045];
      sheet(m, piece, (x, y) => m.vertex(x, y, water(x, y), 0, 0, 1, x - area.box[0], y - area.box[1], 'water', deep, 0.6));
    }
  }
}

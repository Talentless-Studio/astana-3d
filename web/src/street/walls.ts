/**
 * What hangs on the walls: balconies, doors of the staircases, air conditioners, dishes that all
 * look at the same satellite, chimneys, shop signs and the plates with the number of the house.
 */
import type { GroundData } from '../city/ground.ts';
import { groundAt } from '../city/ground.ts';
import { looksOf, PLASTER } from '../city/paint.ts';
import { SPOT, type Trade, TRADES } from '../../../shared/street.ts';
import { columnOf, fract, hash, KIND, type Wall, wallsOf } from './layout.ts';
import type { Home, Names, Thing } from './plan.ts';
import { chance } from './raster.ts';

/** Something with a text, drawn by signs.ts on the page: the worker has no fonts. */
export interface Sign {
  /** its middle, on the wall */
  x: number;
  y: number;
  z: number;
  /** where its front looks, clockwise from north */
  turn: number;
  wide: number;
  tall: number;
  names: Names;
  /** a board with a ground of its own, or letters high up on the wall */
  letters: boolean;
}

/** x, y, z, turn, slot: the plate with street and number, the address is looked up on the page */
export const PLATE = 5;

export interface Hangings {
  hang: (kind: string, x: number, y: number, z: number, turn: number, tone: number, a: number, b: number) => void;
  /** something on the ground beside a wall */
  put: (kind: string, x: number, y: number, turn: number, tone: number) => void;
  inside: (x: number, y: number) => boolean;
  /** metres to the nearest street with traffic, 60 at most */
  street: (x: number, y: number) => number;
  /** shop windows along a piece of a wall; 1 = with a board from the picture over them, 0.3, 0.4, 0.5, 0.6 = shelves, tables, clothes, pictures on the glass and no board */
  shop: (ax: number, ay: number, bx: number, by: number, how: number) => void;
}

/** What is behind the glass of whoever has a name: shelves unless said otherwise. */
const INSIDE: Partial<Record<Trade, number>> = { food: 1, hotel: 1, clothes: 2, beauty: 2, bank: 3, health: 3, culture: 3, school: 3, office: 3, post: 3 };

/** What the shader makes of two columns of a wall with shops: one shop. The same numbers as in facade.ts. */
const luckOf = (h: Home, w: Wall, group: number) => hash(group + 17, Math.floor(w.side * 4000) + Math.round(h.random * 255));
/** in which column its door is, and the middle of the door from the start of the wall */
const doorOf = (h: Home, w: Wall, group: number): [number, number] => {
  const column = Math.min(group * 2 + (fract(luckOf(h, w, group) * 7) >= 0.5 ? 1 : 0), w.columns - 1);
  return [column, column * w.wide + 0.72];
};

/** Styles of balconies, see facing.ts; the tone of a balcony is (style + random) / 8. */
export const BALCONY = { open: 0, sheet: 1, wood: 2, glass: 3, stone: 4 } as const;
/** From Astana KazSat-3 stands in the south-south-west, 196 degrees. */
const DISH = (196 * Math.PI) / 180;

export function furnish(homes: Home[], things: Thing[], names: Names[], named: Map<number, number>, ground: GroundData, to: Hangings): { signs: Sign[]; plates: number[] } {
  const signs: Sign[] = [];
  const plates: number[] = [];
  const level = (x: number, y: number) => groundAt(ground, x, y);
  const stairs = things.filter((t) => t.spot === SPOT.stair);
  const shops = things.filter((t) => t.spot === SPOT.poi && t.name);
  /** pairs of columns that belong to a shop with a name */
  const owned = new Map<Wall, Map<number, number>>();
  const walls = new Map<Home, Wall[]>();
  const of = (h: Home) => {
    let list = walls.get(h);
    if (!list) walls.set(h, (list = wallsOf(h)));
    return list;
  };
  /** a point on a wall, and before it */
  const on = (w: Wall, along: number, out = 0): [number, number] => [w.x + w.dx * along + w.dy * out, w.y + w.dy * along - w.dx * out];
  const facing = (w: Wall) => Math.atan2(w.dy, -w.dx);

  for (const h of homes) {
    const foot = h.base + h.rise;
    const r = h.random;
    const flats = h.kind === KIND.flats;
    if (h.kind === KIND.garage || h.kind === KIND.shed || h.kind === KIND.canopy) continue;
    const first = h.rings[0];
    const { material } = looksOf(h.kind, Math.round(r * 255), h.height, false, first[0], first[1], h.wall, h.roof, h.shape >> 3);
    const classic = material === PLASTER && h.kind !== KIND.house && h.height > 6.5 && h.height < 24 && fract(r * 7.31) < 0.8;
    const list = of(h);

    // ---- doors of the staircases, in the yard
    if (flats) {
      const [x0, y0, x1, y1] = h.box;
      const mapped = stairs.some((t) => t.x > x0 - 2 && t.x < x1 + 2 && t.y > y0 - 2 && t.y < y1 + 2);
      const quiet = mapped ? undefined : list.filter((w) => w.stairs).map((w) => ({ w, d: to.street(...on(w, w.len / 2, 5)) + w.side })).sort((a, b) => b.d - a.d)[0]?.w;
      if (quiet) {
        for (let c = 0; c < quiet.columns; c++) {
          if (columnOf(h, c) !== 2) continue;
          const at = (c + 0.5) * quiet.wide;
          const [x, y] = on(quiet, at);
          if (!to.inside(x, y)) continue;
          const [fx, fy] = on(quiet, at, 0.7);
          to.hang('stairdoor', x, y, level(fx, fy), facing(quiet), chance(x * 7, y * 7, 81), 0, 0);
          porch(quiet, at, x, y);
        }
      }
    }
    function porch(w: Wall, at: number, x: number, y: number): void {
      const luck = chance(x * 3, y * 3, 82);
      if (luck < 0.62) to.put('bench', ...on(w, at + 2.1, 1.3), facing(w), chance(x, y, 83));
      if (luck < 0.3) to.put('bench', ...on(w, at - 2.1, 1.3), facing(w), chance(x, y, 84));
      if (luck > 0.4) to.put('bin', ...on(w, at - 1.25, 0.7), facing(w), chance(x, y, 85));
    }

    // ---- balconies and whatever else people have hung out
    for (const w of list) {
      const turn = facing(w);
      const shaded = Math.cos(turn - DISH) > 0.35;
      const p = fract(r * 17.77);
      const pairs = p < 0.6;
      const tower = w.floors > 10;
      for (let c = 0; c < w.columns; c++) {
        const s = columnOf(h, c);
        const middle = (c + 0.5) * w.wide;
        const [x, y] = on(w, middle);
        if (!to.inside(x, y)) continue;
        const stair = w.stairs && s === 2;
        const hung = flats && !w.blind && w.floors > (classic ? 1 : 2) && w.len > 9 && w.wide > 2.4 && !stair && (classic ? s === 0 && p < 0.7 : pairs ? s === 0 || s === 4 : tower ? s !== 2 : s === 1 || s === 3);
        for (let f = 0; f < w.floors; f++) {
          const z = foot + 0.25 + f * w.tall;
          const luck = chance(x * 5 + f * 13, y * 5 + f * 29, 86);
          if (hung && f > 0) {
            const style = classic ? BALCONY.stone : tower ? BALCONY.glass : luck < 0.2 ? BALCONY.open : luck < 0.5 ? BALCONY.sheet : luck < 0.76 ? BALCONY.wood : BALCONY.glass;
            const own = tower ? fract(r * 5.7) * 0.98 : chance(x * 9 + f * 7, y * 9 + f * 3, 87) * 0.98;
            to.hang('balcony', x, y, z, turn, (style + own) / 8, w.wide, w.tall);
            continue;
          }
          if (w.blind || stair || h.kind === KIND.house) continue;
          const cool = flats ? (classic ? 0.05 : 0.13) : h.kind === KIND.office || h.kind === KIND.shop ? 0.09 : 0.03;
          if (f > 0 && luck > 1 - cool) to.hang('cooler', ...on(w, middle + (luck * 977 % 1 - 0.5) * w.half, 0.02), z + 0.27 * w.tall - 0.68, turn, chance(x, y + f, 88), 0, 0);
          else if (flats && shaded && f > 0 && luck < 0.055) to.hang('dish', ...on(w, middle + w.half + 0.32, 0.05), z + 0.5 * w.tall, DISH, chance(x, y + f, 89), 0, 0);
        }
      }
    }

    // ---- what stands on the roof
    if (first.length === 8 && h.rings.length === 1 && list.length === 4) {
      const long = list[0].len + list[2].len >= list[1].len + list[3].len ? 0 : 1;
      const [a, b] = [list[long], list[(long + 1) % 4]];
      if (h.kind === KIND.house && r < 0.72 && h.height < 8.6 && h.area > 28 && h.area < 320 && (h.shape & 7) !== 1) {
        const lift = Math.min(b.len * 0.3, 3.2);
        const [x, y] = on(a, a.len * (0.3 + 0.35 * fract(r * 31)), -b.len * 0.5 - 0.7);
        if (to.inside(x, y)) to.hang('chimney', x, y, foot + Math.max(h.height - lift * 0.55, 2.3) + lift - 1.0, facing(a), fract(r * 77), 0, 0);
      }
      if (flats && b.len > 8) {
        for (let c = 0; c < a.columns; c++) {
          if (columnOf(h, c) !== 2) continue;
          const [x, y] = on(a, (c + 0.5) * a.wide, -b.len * 0.5);
          if (to.inside(x, y)) to.hang(a.floors > 6 ? 'liftroom' : 'vent', x, y, foot + h.height - 0.05, facing(a), fract(r * 41), 0, 0);
        }
      }
    }

    // ---- the plate with the number: where the postman looks for it, at a corner to the street
    if (h.kind !== KIND.other || h.area > 60) {
      const best = list.filter((w) => w.len > 3.4).map((w) => ({ w, d: to.street(...on(w, Math.min(1.4, w.len / 2), 3)) - Math.min(w.len, 25) * 0.25 })).sort((p, q) => p.d - q.d);
      best.slice(0, h.kind === KIND.house ? 1 : 2).forEach(({ w }, i) => {
        const at = i ? w.len - 1.35 : 1.35;
        const [x, y] = on(w, at);
        if (!to.inside(x, y)) return;
        const [fx, fy] = on(w, at, 0.5);
        plates.push(x, y, Math.min(Math.max(level(fx, fy) + 2.35, foot + 1.9), foot + Math.max(h.height - 0.5, 2)), facing(w), h.slot);
      });
    }

    // ---- the name of the house itself, in letters
    const name = names[(named.get(h.slot) ?? 0) - 1];
    if (name && !h.part && /\p{L}{3}/u.test(name.ru)) {
      const w = list.filter((w) => w.len > 6).map((w) => ({ w, d: to.street(...on(w, w.len / 2, 4)) - w.len * 0.3 })).sort((p, q) => p.d - q.d)[0]?.w;
      if (w) {
        const text = short(name.ru);
        const high = h.height > 7 && (h.kind === KIND.shop || h.kind === KIND.office || h.kind === KIND.industry || h.kind === KIND.other);
        const tall = high ? Math.min(Math.max(h.height * 0.05, 0.75), 1.5) : 0.7;
        const wide = Math.min(text.length * tall * 0.62 + 0.4, w.len * 0.8, 24);
        const [x, y] = on(w, w.len / 2);
        if (to.inside(x, y)) signs.push({ x, y, z: high ? foot + h.height - tall * 0.5 - 0.75 : foot + 0.25 + Math.min(w.tall, h.height) - 0.2, turn: facing(w), wide, tall, names: name, letters: high });
      }
    }
  }

  // ---- shops: on the wall next to where somebody has mapped them
  for (const t of shops) {
    let best: { h: Home; w: Wall; at: number } | null = null;
    let least = Infinity;
    for (const h of homes) {
      const [x0, y0, x1, y1] = h.box;
      if (t.x < x0 - 5 || t.x > x1 + 5 || t.y < y0 - 5 || t.y > y1 + 5 || h.kind === KIND.canopy) continue;
      const list = of(h);
      for (const w of list) {
        if (w.len < 2.6 || w.blind) continue;
        const [rx, ry] = [t.x - w.x, t.y - w.y];
        const at = Math.min(Math.max(rx * w.dx + ry * w.dy, 1.2), w.len - 1.2);
        const out = rx * w.dy - ry * w.dx;
        const d = Math.hypot(rx - w.dx * at, ry - w.dy * at);
        if (d > (out > 0 ? 5 : 28)) continue;
        const score = d + 0.4 * Math.min(to.street(...on(w, at, 5)), 45);
        if (score < least) [least, best] = [score, { h, w, at }];
      }
    }
    if (!best) continue;
    const { h, w } = best;
    const name = names[t.name - 1];
    // a shop takes two columns of the wall: his own, or the next that is free
    const groups = Math.ceil(w.columns / 2);
    const own = owned.get(w) ?? new Map<number, number>();
    const want = Math.min(Math.floor(best.at / w.wide / 2), groups - 1);
    let group = -1;
    for (let k = 0; k < 7 && group < 0; k++) {
      const next = want + (k & 1 ? 1 : -1) * Math.ceil(k / 2);
      if (next >= 0 && next < groups && !own.has(next)) group = next;
    }
    if (group < 0) continue;
    own.set(group, INSIDE[TRADES[name.trade]] ?? 0);
    owned.set(w, own);
    const [from, to_] = [group * 2 * w.wide, Math.min((group + 1) * 2, w.columns) * w.wide];
    const [x, y] = on(w, (from + to_) / 2);
    if (!to.inside(x, y)) continue;
    signs.push({ x, y, z: h.base + h.rise + Math.min(w.tall, h.height - 0.5), turn: facing(w), wide: to_ - from - 0.06, tall: 0.6, names: name, letters: false });
  }

  // ---- which walls have shops in them, and the steps to their doors
  for (const h of homes) {
    if (h.kind === KIND.garage || h.kind === KIND.shed || h.kind === KIND.canopy) continue;
    const foot = h.base + h.rise;
    const luck = fract(h.random * 5.9);
    for (const w of of(h)) {
      const own = owned.get(w);
      const usual = !w.blind && w.len > 9 && w.tall > 2.5 && (h.kind === KIND.shop ? luck < 0.75 : luck < (h.kind === KIND.flats ? 0.62 : 0.2) && to.street(...on(w, w.len / 2, 4)) < 24);
      if (!own && !usual) continue;
      for (let group = 0; group * 2 < w.columns; group++) {
        const mine = own?.get(group);
        // a house full of names needs no invented ones
        if (mine === undefined && !usual && h.kind !== KIND.shop) continue;
        const [from, end] = [group * 2 * w.wide, Math.min((group + 1) * 2, w.columns) * w.wide];
        to.shop(...on(w, from, -1.2), ...on(w, end, -1.2), own ? 0.3 + 0.1 * (mine ?? 3 * Math.round(luckOf(h, w, group))) : 1);
        const [mx, my] = on(w, (from + end) / 2, 1.2);
        if (to.inside(mx, my)) to.hang('shoplight', mx, my, 0, 0, 0, 0, 0);
        const [column, at] = doorOf(h, w, group);
        if (w.stairs && columnOf(h, column) === 2) continue;
        const [x, y] = on(w, at);
        if (!to.inside(x, y)) continue;
        const [turn, tone] = [facing(w), chance(x, y, 91)];
        let floor = foot + 0.02;
        const [lx, ly] = on(w, at, 0.55);
        if (floor - level(lx, ly) < 0.1) continue;
        to.hang('landing', x, y, level(lx, ly) - 0.3, turn, tone, 1.9, floor - level(lx, ly) + 0.3);
        // straight down, or along the wall where that would end on the road
        const n = Math.ceil((floor - level(lx, ly)) / 0.16);
        const aside = n > 6;
        if (aside) to.hang('railing', x, y, floor, turn, tone, 0, 0);
        for (let k = 1; k < Math.min(n, 18); k++) {
          floor -= 0.16;
          // the front of a wall looks at us: along it is to our left, where the rail goes down
          const [sx, sy] = aside ? on(w, at - 0.95 - 0.3 * k + 0.15, 0) : on(w, at, 1.1 + 0.3 * (k - 1));
          const low = level(sx, sy);
          if (floor < low) break;
          to.hang(aside ? 'tread' : 'step', sx, sy, low - 0.3, turn, tone, aside ? 0.31 : 1.9, floor - low + 0.3);
          if (aside) to.hang('banister', sx, sy, floor, turn, tone, 0, 0);
        }
      }
    }
  }
  return { signs, plates };
}

/** Signs say what matters: no legal form, no quotes, nothing in brackets. */
export function short(name: string): string {
  return name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^(ТОО|АО|ИП|ГКП|КГУ|ГККП|РГП|КГП|ТЦ|ТРЦ|ТД|БЦ|ЖК|СО|СОО)\s+/u, '')
    .replace(/\s+(СО|СОО|БО|ТК)$/u, '')
    .replace(/[«»"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 34);
}

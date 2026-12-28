/**
 * Things that should not be there: the ghost of a tram, a flying saucer, the beast of lake
 * the Ishim. Models for things.ts, and where their parts are at any second.
 */
import { ball as round, block, disc, face, lid, type Made, mold, tube } from './models-parts.ts';
import type { Mold, Point, Solid, Stuff, Tone } from './mold.ts';
import type { Kind, Model } from './things.ts';
import { type Corner, Shell, type Skin } from './vehicle-shell.ts';
import { BEAST, GHOST, GLARE, HOVER, SAUCER } from './wonder-glsl.ts';

/** Rows for Things.show, THING numbers each, by the name of the kind. */
export type Rows = Record<string, number[]>;
/** x and y in metres of the map, z over the sea, turned clockwise from north, radians. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** how high the water stands around whoever swims there, else it is level at z */
  water?: (x: number, y: number) => number;
}
type Lean = [east: number, north: number];

const [WHITE, BLACK]: Tone[] = [[1, 1, 1], [0, 0, 0]];
const made = (stuff: Stuff, part: number, tone = WHITE): Made => [stuff, tone, part / 255];
const skin = (stuff: Stuff, part: number, tone = WHITE): Skin => ({ stuff, tone, own: part / 255 });
const unit = ([x, y, z]: Point): Point => {
  const d = Math.hypot(x, y, z) || 1;
  return [x / d, y / d, z / d];
};
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

function join(...all: Solid[]): Solid {
  const sum = (count: (s: Solid) => number) => all.reduce((n, s) => n + count(s), 0);
  const to: Solid = { place: new Float32Array(sum((s) => s.place.length)), face: new Int8Array(sum((s) => s.face.length)), run: new Float32Array(sum((s) => s.run.length)), tone: new Uint8Array(sum((s) => s.tone.length)), index: new Uint32Array(sum((s) => s.index.length)) };
  let [n, k] = [0, 0];
  for (const s of all) {
    to.place.set(s.place, 3 * n);
    to.face.set(s.face, 4 * n);
    to.run.set(s.run, 2 * n);
    to.tone.set(s.tone, 4 * n);
    to.index.set(s.index.map((i) => i + n), k);
    n += s.place.length / 3;
    k += s.index.length;
  }
  return to;
}

/** Made when somebody sees it for the first time. */
function model(near: () => Solid, far: (() => Solid) | null, close: number, reach: number): Model {
  let [a, b]: (Solid | undefined)[] = [];
  return { close, reach, shade: false, get near() { return (a ??= near()); }, get far() { return far ? (b ??= far()) : undefined; } };
}

// ------------------------------------------------------------ light

/** A square that always looks at whoever looks at it; `wide` and `tall` = metres from its middle to its edge, up to 4. */
function sprite(m: Mold, [x, y, z]: Point, wide: number, tall: number, part: number, tone = WHITE): void {
  const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => m.vertex(x, y, z, wide / 4, tall / 4, 0, u, v, 'glare', tone, part / 255));
  m.triangle(k[0], k[1], k[2]);
  m.triangle(k[0], k[2], k[3]);
}

/** A cone of light from a to b without its ends. */
function cone(m: Mold, a: Point, b: Point, r0: number, r1: number, sides: number, rings: number[], part: number, tone: Tone): void {
  const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const right = unit(cross(way, Math.abs(way[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const up = cross(right, way);
  let before: number[] = [];
  rings.forEach((t, j) => {
    const r = mix(r0, r1, t);
    const ring = Array.from({ length: sides + 1 }, (_, k) => {
      const [c, s] = [Math.cos((k / sides) * 2 * Math.PI), Math.sin((k / sides) * 2 * Math.PI)];
      const n = [0, 1, 2].map((i) => right[i] * c + up[i] * s) as Point;
      return m.vertex(mix(a[0], b[0], t) + n[0] * r, mix(a[1], b[1], t) + n[1] * r, mix(a[2], b[2], t) + n[2] * r, ...n, k / sides, t, 'glare', tone, part / 255);
    });
    for (let k = 0; j && k < sides; k++) {
      m.triangle(before[k], before[k + 1], ring[k + 1]);
      m.triangle(before[k], ring[k + 1], ring[k]);
    }
    before = ring;
  });
}

// ------------------------------------------------------------ the tram

/** Metres from its middle: end of the straight sides, half of its width, height of the sills, of the windowsills and of the gutters. */
const TRAM = { straight: 6, half: 1.3, sill: 0.32, belt: 1.64, gutter: 2.8 } as const;
/** How far ahead the front is at a height, and half of its width; the rear is less raked. */
const nose = (z: number, end: number) => (z < TRAM.belt ? 7.56 - (0.1 * (z - 0.55)) / 1.09 : 7.46 - ((end > 0 ? 0.28 : 0.15) * (z - TRAM.belt)) / 1.12);
const width = (z: number) => (z < TRAM.belt ? 1.02 : 1.02 - (0.07 * (z - TRAM.belt)) / 1.12);
/** Where the pantograph touches the wire. */
const TOUCH: Point = [0, 2.8, 5.66];
/** The round lamps: metres to each side, height. */
const [LAMP_X, LAMP_Z] = [0.72, 0.99];
const PLAIN = made('ghost', GHOST.plain);

/** Its skin. Windows, doors and ribs are drawn by the shader. `tone` says whether it is meant from outside or from inside. */
function tramSkin(tone: Tone): Solid {
  const s = new Shell();
  const { straight, half, sill, belt, gutter } = TRAM;
  const ghost = (part: number) => skin('ghost', part, tone);
  for (const [part, x] of [[GHOST.right, 1], [GHOST.left, -1]] as const) {
    for (const [low, high, a, b] of [[sill, belt, half, half], [belt, gutter, half, 1.245]] as const) {
      const at = (y: number, top: boolean): Corner => [x * (top ? b : a), y * x, top ? high : low, y * x, top ? high : low];
      s.face(ghost(part), at(-straight, false), at(straight, false), at(straight, true), at(-straight, true));
    }
  }
  const crown = [[0, 3.09], [0.5, 3.075], [0.95, 3.02], [1.19, 2.92], [1.245, gutter]] as const;
  for (const end of [1, -1]) {
    const put = (part: number, ...c: Corner[]) => s.face(ghost(part), ...(end > 0 ? c : c.reverse()));
    for (const [low, high] of [[0.55, belt], [belt, 2.76]] as const) {
      const front = (x: number, z: number): Corner => [x * width(z), nose(z, end) * end, z, x * width(z), z];
      put(end > 0 ? GHOST.front : GHOST.rear, front(1, low), front(-1, low), front(-1, high), front(1, high));
      for (const x of [1, -1]) {
        // the corner itself, then the side of the cab, which runs inwards to the front
        const edge = (z: number, k: number): Corner => [x * (width(z) + 0.07 * k), (nose(z, end) - 0.1 * k) * end, z, 0, z];
        const back = (z: number): Corner => [x * mix(half, 1.245, Math.max((z - belt) / (gutter - belt), 0)), straight * end, z, 1.5, z];
        const side = (z: number): Corner => [...(edge(z, 1).slice(0, 3) as Point), 0.02, z];
        const foot = low === belt ? belt : sill;
        const corner = [edge(low, 1), edge(low, 0), edge(high, 0), edge(high, 1)];
        const cab = [back(foot), side(foot), side(high), back(high)];
        put(GHOST.plain, ...(x > 0 ? corner : corner.reverse()));
        put(GHOST.cab, ...(x > 0 ? cab : cab.reverse()));
      }
    }
    // what is left open under the roof
    const arch = (x: number) => crown.map(([w, z]): Corner => [x * w * 0.82, 7.18 * end, z, 0, z]);
    put(GHOST.plain, [0.95, 7.18 * end, 2.76, 0, 2.76], [-0.95, 7.18 * end, 2.76, 0, 2.76], ...arch(-1).slice(1).reverse(), ...arch(1));
  }
  const from = s.size;
  s.sheet(ghost(GHOST.roof), [[7.18, 0.82], [straight, 1], [-straight, 1], [-7.18, 0.82]].map(([y, k]) => crown.map(([x, z]): Corner => [x * k, y, z, x * k, y])));
  s.mirror(from);
  return s.done();
}

function pantograph(m: Mold, fine: boolean): void {
  const y = TOUCH[1];
  const sides = fine ? 5 : 3;
  // from afar a thin bar would break up
  const bar = (r: number, ...points: Point[]) => tube(m, points, fine ? r : r * 1.3 + 0.03, sides, PLAIN);
  for (const e of [1, -1]) {
    const [foot, knee, head] = [y + 0.5 * e, y + 1.02 * e, y + 0.13 * e];
    bar(0.035, [0, foot, 3.2], [0, knee, 4.42]);
    bar(0.022, [-0.62, knee, 4.42], [0.62, knee, 4.42]);
    for (const x of [-1, 1]) bar(0.018, [x * 0.58, knee, 4.42], [x * 0.38, head, 5.56]);
    // a bow with horns, so that it never gets caught in the wire
    bar(0.02, [-0.95, head, 5.36], [-0.78, head, 5.54], [-0.55, head, 5.63], [0.55, head, 5.63], [0.78, head, 5.54], [0.95, head, 5.36]);
    if (!fine) continue;
    for (const x of [-1, 1]) bar(0.012, [x * 0.58, knee, 4.42], [-x * 0.38, head, 5.56]);
    bar(0.03, [-0.52, foot, 3.2], [0.52, foot, 3.2]);
    for (const x of [-0.5, 0.5]) block(m, x, foot, 3.02, 0.09, 0.09, 0.2, PLAIN, 'fblrt');
  }
  for (const x of fine ? [-0.5, 0.5] : []) bar(0.025, [x, y - 0.6, 3.22], [x, y + 0.6, 3.22]);
}

function tramWheels(m: Mold, sides: number): void {
  for (const y of [3.75, -3.75]) {
    for (const x of [1, -1]) {
      for (const d of [0.97, -0.97]) disc(m, [x * 0.82, y + d, 0.35], [x, 0, 0], 0.36, sides, made('ghost', GHOST.wheel));
      block(m, x * 0.98, y, 0.36, 0.1, 2.7, 0.17, PLAIN, x > 0 ? 'rtd' : 'ltd');
      if (sides > 6) for (const d of [0.97, -0.97]) block(m, x * 1.02, y + d, 0.27, 0.12, 0.26, 0.2, PLAIN);
    }
  }
}

function tramLamps(m: Mold, sides: number): void {
  const y = nose(LAMP_Z, 1);
  for (const x of [LAMP_X, -LAMP_X]) {
    disc(m, [x, y + 0.055, LAMP_Z], [0, 1, 0], 0.115, sides, made('ghost', GHOST.lamp));
    if (sides < 9) continue;
    const ring = Array.from({ length: 17 }, (_, k): Point => [x + 0.128 * Math.cos((k / 8) * Math.PI), y + 0.04, LAMP_Z + 0.128 * Math.sin((k / 8) * Math.PI)]);
    tube(m, ring, 0.024, 5, PLAIN);
  }
}

/** Everything in it and on it that is not its skin. */
function tramInside(m: Mold): void {
  const [SEAT, STRAP] = [made('ghost', GHOST.seat), made('ghost', GHOST.strap)];
  lid(m, -1.2, -7.1, 1.2, 7.1, 0.92, made('ghost', GHOST.floor));
  lid(m, -1.12, -7, 1.12, 7, 2.73, made('ghost', GHOST.ceiling), true);
  for (const x of [-0.62, 0.62]) for (let y = -5.8; y < 6; y += 1.45) block(m, x, y, 2.665, 0.09, 1.12, 0.05, made('ghost', GHOST.tube), 'fblrd');
  const seat = (x: number, y: number) => {
    block(m, x, y, 0.92, 0.16, 0.26, 0.42, SEAT, 'fblr');
    block(m, x, y, 1.34, 0.42, 0.4, 0.05, SEAT);
    block(m, x, y - 0.21, 1.37, 0.42, 0.05, 0.43, SEAT);
    tube(m, [[x - 0.17, y - 0.21, 1.79], [x - 0.14, y - 0.22, 1.91], [x + 0.14, y - 0.22, 1.91], [x + 0.17, y - 0.21, 1.79]], 0.014, 4, SEAT);
  };
  for (let y = -5.6; y < 5.4; y += 0.76) seat(-0.94, y);
  for (const e of [-1, 1]) for (let y = 1.3; y < 4.5; y += 0.76) seat(0.94, e > 0 ? y : y - 5.7);
  // where nobody drives: a seat, a desk, a lever
  seat(-0.15, 6.35);
  block(m, 0, 7.0, 0.92, 1.7, 0.42, 0.62, SEAT, 'fblrt');
  tube(m, [[-0.35, 6.95, 1.54], [-0.35, 6.93, 1.66], [-0.48, 6.86, 1.72]], 0.016, 4, SEAT);
  for (const x of [-0.44, 0.44]) {
    tube(m, [[x, -6.6, 2.47], [x, 5.7, 2.47]], 0.015, 4, SEAT);
    for (let y = -6.2; y < 5.6; y += 0.5) {
      const at = y + 0.11 * Math.sin(y * 7 + x);
      face(m, [x, at - 0.013, 2.29], [x, at + 0.013, 2.29], [x, at + 0.013, 2.47], [x, at - 0.013, 2.47], STRAP);
      tube(m, Array.from({ length: 8 }, (_, k): Point => [x, at + 0.058 * Math.sin((k / 7) * 2 * Math.PI), 2.232 + 0.062 * Math.cos((k / 7) * 2 * Math.PI)]), 0.011, 4, STRAP);
    }
  }
  for (const y of [4.72, 0.82, -0.82, -4.72]) tube(m, [[0.62, y, 0.92], [0.62, y, 2.73]], 0.019, 6, SEAT);
  tube(m, [[-0.62, 5.75, 0.92], [-0.62, 5.75, 2.73]], 0.019, 6, SEAT);
}

function tramOutside(m: Mold): void {
  // the brow over the windscreen, bumpers, what it is coupled with
  block(m, 0, 7.2, 2.76, 1.98, 0.34, 0.2, PLAIN);
  for (let x = -0.78; x < 0.8; x += 0.078) block(m, x, 7.375, 2.81, 0.028, 0.02, 0.1, PLAIN, 'flrt');
  for (const e of [1, -1]) {
    block(m, 0, 7.6 * e, 0.55, 2.14, 0.13, 0.19, PLAIN);
    block(m, 0, 7.6 * e, 0.36, 0.26, 0.34, 0.13, PLAIN);
    for (const x of [-0.9, 0.9]) block(m, x, 7.42 * e, 0.34, 0.1, 0.2, 0.22, PLAIN);
  }
  for (const x of [-1, 1]) {
    tube(m, [[x * 1.0, 7.18, 2.52], [x * 1.3, 7.36, 2.5], [x * 1.33, 7.38, 2.34]], 0.014, 4, PLAIN);
    block(m, x * 1.33, 7.38, 1.96, 0.17, 0.05, 0.38, PLAIN);
    tube(m, [[x * 1.262, -TRAM.straight, 2.83], [x * 1.262, TRAM.straight, 2.83]], 0.026, 4, PLAIN);
  }
}

/** Its lamps, the mist it stands in, the spark and what is left of the wire. */
function tramLight(m: Mold): void {
  const y = nose(LAMP_Z, 1);
  const beam: Tone = [1, 0.86, 0.62];
  for (const x of [LAMP_X, -LAMP_X]) {
    cone(m, [x, y + 0.06, LAMP_Z], [x * 1.5, y + 12, 0.12], 0.1, 1.55, 22, [0, 0.1, 0.3, 1], GLARE.beam, beam);
    sprite(m, [x, y + 0.16, LAMP_Z], 1.15, 1.15, GLARE.flare, beam);
  }
  const road = (x: number, d: number) => m.vertex(x, y + d, 0.03, 0, 0, 1, x, d, 'glare', beam, GLARE.road / 255);
  let last = [road(-7, 0.2), road(7, 0.2)];
  for (const d of [5, 10, 15, 21]) {
    const next = [road(-7, d), road(7, d)];
    m.triangle(last[0], last[1], next[1]);
    m.triangle(last[0], next[1], next[0]);
    last = next;
  }
  // thickest where the wheels are, and long behind it
  for (let i = 0; i < 46; i++) {
    const [a, b, c] = [chance(i), chance(i + 50), chance(i + 100)];
    const at = i < 30 ? mix(-7.4, 7.6, (i + a) / 30) : mix(-14, -7, (i - 30 + a) / 16);
    const thick = i < 30 ? 1 : mix(0.35, 1, (at + 14) / 7);
    sprite(m, [(i % 2 ? 1 : -1) * mix(0.7, 1.75, b), at, mix(0.12, 0.5, c)], mix(1.5, 2.4, b), mix(0.5, 0.95, c), GLARE.mist, [1, a, thick]);
  }
  sprite(m, TOUCH, 1.5, 1.5, GLARE.spark);
  for (const [dx, dz] of [[0.014, 0], [0, 0.014]] as const) {
    const wire = (d: number, k: number) => m.vertex(TOUCH[0] + dx * k, TOUCH[1] + d, TOUCH[2] + dz * k, dz ? 1 : 0, 0, dx ? 1 : 0, d, k, 'glare', WHITE, GLARE.wire / 255);
    const k = [wire(-11, -1), wire(11, -1), wire(11, 1), wire(-11, 1)];
    m.triangle(k[0], k[1], k[2]);
    m.triangle(k[0], k[2], k[3]);
  }
}

// ------------------------------------------------------------ the saucer

type Line = readonly (readonly [out: number, up: number])[];
/** Its body from the foot up, metres from its axis and over its middle: every line is smooth and has an edge to the next one. */
const HATCH: Line = [[0, -HOVER.hatch], [1.72, -HOVER.hatch]];
const BELLY: Line = [[1.72, -1.44], [2.45, -1.46], [2.62, -1.4], [3.55, -1.24], [4.6, -0.98], [5.6, -0.68], [6.35, -0.41], [6.8, -0.22], [6.95, -0.13]];
const RIM: Line = [[6.95, -0.13], [7, 0], [6.95, 0.12]];
const HULL: Line = [[6.95, 0.12], [6.2, 0.3], [4.9, 0.64], [3.7, 0.93], [2.9, 1.09], [2.44, 1.2]];
const COLLAR: Line = [[2.44, 1.2], [2.38, 1.27], [2.32, 1.55], [2.22, 1.62], [2.12, 1.63]];
const DOME: Line = [[2.12, 1.63], [2.11, 1.86], [2.03, 2.13], [1.88, 2.4], [1.66, 2.65], [1.36, 2.87], [1, 3.03], [0.55, 3.13], [0, 3.16]];

/** Turned on a lathe. The shader gets the angle, a step for every lamp, and how far out it is. */
function turned(m: Mold, line: Line, sides: number, part: number): void {
  const rows = line.map(([r, z], j) => {
    const [a, b] = [line[Math.max(j - 1, 0)], line[Math.min(j + 1, line.length - 1)]];
    const n = unit([b[1] - a[1], 0, a[0] - b[0]]);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const [c, s] = [Math.cos((k / sides) * 2 * Math.PI), Math.sin((k / sides) * 2 * Math.PI)];
      return m.vertex(c * r, s * r, z, c * n[0], s * n[0], n[2], (k / sides) * HOVER.lamps, r, 'saucer', WHITE, part / 255);
    });
  });
  rows.slice(1).forEach((high, j) => {
    const low = rows[j];
    for (let k = 0; k < sides; k++) {
      if (line[j][0] > 0) m.triangle(low[k], low[k + 1], high[k + 1]);
      if (line[j + 1][0] > 0) m.triangle(low[k], high[k + 1], high[k]);
    }
  });
}

/** Half a ball at p that looks to n. */
function bulb(m: Mold, p: Point, n: Point, r: number, sides: number, which: number): void {
  const right = unit(cross(n, [0, 0, 1]));
  const up = cross(right, n);
  const at = (a: number, k: number) => {
    const [c, s] = [Math.cos((k / sides) * 2 * Math.PI) * Math.cos(a), Math.sin((k / sides) * 2 * Math.PI) * Math.cos(a)];
    const d = [0, 1, 2].map((i) => right[i] * c + up[i] * s + n[i] * Math.sin(a)) as Point;
    return m.vertex(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r, ...d, which + 0.5, HOVER.ring, 'saucer', WHITE, SAUCER.lamp / 255);
  };
  const rings = [0, 0.8].map((a) => Array.from({ length: sides + 1 }, (_, k) => at(a, k)));
  const top = at(Math.PI / 2, 0);
  for (let k = 0; k < sides; k++) {
    m.triangle(rings[0][k + 1], rings[0][k], rings[1][k]);
    m.triangle(rings[0][k + 1], rings[1][k], rings[1][k + 1]);
    m.triangle(rings[1][k + 1], rings[1][k], top);
  }
}

function saucer(m: Mold, sides: number, thin: (l: Line) => Line): void {
  ([[HATCH, SAUCER.hatch], [BELLY, SAUCER.belly], [RIM, SAUCER.hull], [HULL, SAUCER.hull], [COLLAR, SAUCER.collar], [DOME, SAUCER.dome]] as const).forEach(([line, part]) => turned(m, thin(line), sides, part));
}

const lampAt = (i: number, out: number, up: number): Point => [Math.cos(((i + 0.5) / HOVER.lamps) * 2 * Math.PI) * out, Math.sin(((i + 0.5) / HOVER.lamps) * 2 * Math.PI) * out, up];

/** The light out of its hatch and what floats up in it, a glare around every lamp and around the dome. */
function saucerLight(m: Mold, close: boolean): void {
  const deep = HOVER.high + 3;
  const grow = (HOVER.wide - HOVER.narrow) / (HOVER.high - HOVER.hatch);
  cone(m, [0, 0, -HOVER.hatch], [0, 0, -deep], HOVER.narrow, HOVER.narrow + grow * (deep - HOVER.hatch), close ? 44 : 18, close ? [0, 0.06, 0.2, 0.5, 1] : [0, 0.2, 1], GLARE.shaft, WHITE);
  for (let i = 0; i < HOVER.lamps; i++) sprite(m, lampAt(i, HOVER.ring + 0.1, -0.55), 1.7, 1.7, GLARE.runner, [(i / 255) ** 2, 0, 0]);
  for (let i = 0; close && i < 90; i++) {
    const big = 0.035 + 0.055 * chance(i + 300) ** 2;
    sprite(m, [chance(i) * 2 * Math.PI, Math.sqrt(chance(i + 100)) * 0.94, chance(i + 200)], big, big, GLARE.mote, [chance(i + 400), chance(i + 500), 0]);
  }
  sprite(m, [0, 0, 2.2], 3.9, 3, GLARE.halo, [1, 0.56, 0.22]);
  sprite(m, [0, 0, -1.6], 3.6, 3.6, GLARE.halo, [0.62, 1, 0.84]);
}

/** Where the light reaches the ground. */
function saucerPool(m: Mold): void {
  const at = (r: number, k: number) => m.vertex(Math.cos((k / 12) * Math.PI) * r, Math.sin((k / 12) * Math.PI) * r, 0.05, 0, 0, 1, Math.cos((k / 12) * Math.PI) * r, Math.sin((k / 12) * Math.PI) * r, 'glare', WHITE, GLARE.pool / 255);
  const middle = at(0, 0);
  const ring = Array.from({ length: 25 }, (_, k) => at(9, k));
  for (let k = 0; k < 24; k++) m.triangle(middle, ring[k], ring[k + 1]);
}

/** How the saucer and the water around the beast lean right now: things.ts asks for it when it draws. */
let [tilt, slope]: Lean[] = [[0, 0], [0, 0]];

// ------------------------------------------------------------ the beast of the lake

/** One bone of its spine: y and z of the middle, half of its width and of its height there. */
type Bone = readonly [y: number, z: number, wide: number, tall: number];
const NECK: Bone[] = [
  [-0.3, -1.3, 0.62, 0.8], [-0.08, -0.6, 0.5, 0.62], [0.04, 0, 0.4, 0.47], [0.1, 0.6, 0.315, 0.36], [0.115, 1.2, 0.255, 0.285], [0.11, 1.8, 0.212, 0.235], [0.14, 2.3, 0.188, 0.205],
  [0.24, 2.67, 0.18, 0.192], [0.41, 2.9, 0.198, 0.2], [0.62, 3, 0.232, 0.214], [0.84, 2.985, 0.218, 0.186], [1.03, 2.915, 0.178, 0.146], [1.2, 2.85, 0.158, 0.122], [1.33, 2.808, 0.148, 0.112], [1.425, 2.78, 0.118, 0.09], [1.468, 2.768, 0.072, 0.056], [1.484, 2.763, 0.002, 0.002],
];
const HUMP: Bone[] = [[-1.62, -0.75, 0.12, 0.1], [-1.25, -0.5, 0.42, 0.42], [-0.75, -0.34, 0.62, 0.78], [-0.1, -0.28, 0.7, 0.96], [0.5, -0.34, 0.64, 0.86], [1.05, -0.48, 0.46, 0.55], [1.5, -0.75, 0.14, 0.12]];
const TAIL: Bone[] = [[1.1, -0.75, 0.24, 0.28], [0.55, -0.32, 0.2, 0.23], [0.1, 0.12, 0.155, 0.175], [-0.22, 0.52, 0.112, 0.125], [-0.4, 0.88, 0.076, 0.082], [-0.42, 1.18, 0.046, 0.05], [-0.31, 1.4, 0.024, 0.026], [-0.2, 1.48, 0.002, 0.002]];

/** A smooth line through the bones, `n` pieces between two of them. */
function spine(bones: Bone[], n: number): Bone[] {
  const at = (i: number) => bones[Math.min(Math.max(i, 0), bones.length - 1)];
  return [...bones.slice(1).flatMap((_, i) => Array.from({ length: n }, (_, k) => {
    const [a, b, c, d, t] = [at(i - 1), at(i), at(i + 1), at(i + 2), k / n];
    return [0, 1, 2, 3].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)) as unknown as Bone;
  })), bones.at(-1)!];
}

/** Flesh around bones. The shader gets the way around it, 0 on its back .. 1 below, and metres along it, 0 at its end. */
function limb(s: Shell, bones: Bone[], sides: number, part: number, crest: number): void {
  const flesh = skin('hide', part);
  let long = -bones.slice(1).reduce((sum, [y, z], j) => sum + Math.hypot(y - bones[j][0], z - bones[j][1]), 0);
  const rows = bones.map(([y, z, wide, tall], j) => {
    const [a, b] = [bones[Math.max(j - 1, 0)], bones[Math.min(j + 1, bones.length - 1)]];
    const way = unit([0, b[0] - a[0], b[1] - a[1]]);
    if (j) long += Math.hypot(y - bones[j - 1][0], z - bones[j - 1][1]);
    const over = (up: number, on = 0): Point => [0, y - way[2] * up + way[1] * on, z + way[1] * up + way[2] * on];
    return { long, tall, over, ring: Array.from({ length: sides + 1 }, (_, k): Corner => {
      const u = (2 * k) / sides - 1;
      const p = over(Math.cos(u * Math.PI) * tall);
      return [Math.sin(u * Math.PI) * wide, p[1], p[2], u, long];
    }) };
  });
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < sides; k++) s.face(flesh, rows[j - 1].ring[k], rows[j - 1].ring[k + 1], rows[j].ring[k + 1], rows[j].ring[k]);
  // soft teeth along its back
  for (let j = 2; crest && j < rows.length; j += 1) {
    const { over, tall, long } = rows[j];
    if (over(tall)[2] < -0.25 || (part === BEAST.neck && long > -1.2)) continue;
    const high = crest * (0.75 + 0.25 * (j % 2)) * Math.min(tall / 0.24, 1.25);
    const at = (x: number, up: number, on: number): Corner => [x, ...(over(tall * 0.97 + up, on).slice(1) as [number, number]), x * 2, long + on];
    const [front, rear, top, right, left] = [at(0, -0.01, 0.1), at(0, -0.01, -0.1), at(0, high, -0.035), at(0.032, -0.01, 0), at(-0.032, -0.01, 0)];
    s.face(flesh, right, front, top);
    s.face(flesh, rear, right, top);
    s.face(flesh, front, left, top);
    s.face(flesh, left, rear, top);
  }
}

function neck(fine: number): Solid {
  const s = new Shell();
  limb(s, spine(NECK, fine > 1 ? 2 : 1), fine > 1 ? 20 : 10, BEAST.neck, fine > 1 ? 0.085 : 0);
  const body = s.done(0.3);
  if (fine < 2) return body;
  return join(body, mold((m) => {
    for (const x of [-1, 1]) {
      // it has small horns like a giraffe, and that alone makes it kind
      tube(m, [[x * 0.085, 0.5, 3.17], [x * 0.115, 0.455, 3.3], [x * 0.13, 0.43, 3.36]], [0.036, 0.026, 0.03], 7, ['hide', WHITE, BEAST.neck / 255]);
      round(m, x * 0.131, 0.427, 3.375, 0.041, 8, ['hide', WHITE, BEAST.neck / 255]);
      round(m, x * 0.168, 0.765, 3.085, 0.074, 14, ['hide', WHITE, BEAST.eye / 255]);
    }
  }));
}

function body(bones: Bone[], part: number, crest: number, fine: number): Solid {
  const s = new Shell();
  limb(s, spine(bones, fine > 1 ? 2 : 1), fine > 1 ? 22 : 10, part, fine > 1 ? crest : 0);
  return s.done(0.3);
}

/** A flat piece of water that something sticks out of; how thick that is comes with its row. */
function foam(m: Mold): void {
  const k = [[-4.5, -7.2], [4.5, -7.2], [4.5, 3], [-4.5, 3]].map(([x, y]) => m.vertex(x, y, 0.02, 0, 0, 1, x, y, 'glare', WHITE, GLARE.foam / 255));
  m.triangle(k[0], k[1], k[2]);
  m.triangle(k[0], k[2], k[3]);
}

// ------------------------------------------------------------ all of them

/** How much of it is there goes into its colour: the shader reads it from there. */
const there = (much: number) => [much, much, much] as const;

export const WONDER_KINDS: Record<string, Kind> = {
  tram: {
    models: [model(
      () => mold((m) => {
        tramInside(m);
        tramOutside(m);
        tramWheels(m, 14);
        tramLamps(m, 18);
        pantograph(m, true);
      }),
      () => mold((m) => {
        lid(m, -1.12, -7, 1.12, 7, 2.73, made('ghost', GHOST.ceiling), true);
        tramWheels(m, 6);
        tramLamps(m, 8);
        pantograph(m, false);
      }), 60, 900)],
    leans: true,
    colour: there,
  },
  tramSkin: { models: [model(() => join(tramSkin(BLACK), tramSkin(WHITE), mold(tramLight)), null, 0, 900)], leans: true, light: true, colour: there },
  saucer: {
    models: [model(
      () => mold((m) => {
        saucer(m, 68, (l) => l);
        for (let i = 0; i < HOVER.lamps; i++) bulb(m, lampAt(i, HOVER.ring, -0.41), unit(lampAt(i, 0.38, -0.93)), 0.17, 8, i);
      }),
      () => mold((m) => saucer(m, 24, (l) => l.filter((_, i) => i % 2 === 0 || i === l.length - 1))), 90, 6000)],
    leans: () => tilt,
    colour: there,
  },
  saucerLight: { models: [model(() => mold((m) => saucerLight(m, true)), () => mold((m) => saucerLight(m, false)), 90, 6000)], leans: () => tilt, light: true, colour: there },
  monster: { models: [model(() => neck(2), () => neck(1), 45, 1500)], colour: there },
  monsterHump: { models: [model(() => body(HUMP, BEAST.hump, 0.11, 2), () => body(HUMP, BEAST.hump, 0, 1), 45, 1500)], colour: there },
  monsterTail: { models: [model(() => body(TAIL, BEAST.tail, 0.05, 2), () => body(TAIL, BEAST.tail, 0, 1), 45, 1500)], colour: there },
  monsterFoam: { models: [model(() => mold(foam), null, 0, 700)], leans: () => slope, light: true, colour: there },
  saucerPool: { models: [model(() => mold(saucerPool), null, 0, 6000)], leans: true, light: true, colour: there },
};

/** Now and then the pantograph loses the wire: how bright the spark is, 0..1. Never more than two flashes in two seconds. */
function sparkAt(t: number): number {
  const span = 2.6;
  const i = Math.floor(t / span);
  const age = t - span * i - chance(i + 0.5) * 1.8;
  if (chance(i) > 0.6 || age < 0 || age > 0.6) return 0;
  return Math.min(Math.exp(-age / 0.06) + (age > 0.17 ? 0.75 * Math.exp(-(age - 0.17) / 0.09) : 0), 0.99);
}

/** Two numbers from 0 to 1 in one, for the shader. */
const two = (whole: number, rest: number) => Math.round(Math.min(Math.max(whole, 0), 1) * 100) + Math.min(Math.max(rest, 0), 0.99);

/**
 * Where every part of it is at second t. `gone` = metres it has driven, `near` 0..1 = how close
 * the visitor is, `much` 0..1 = how much of it is there: it may come out of nothing and go back.
 */
export const PROPS: Record<'tram' | 'saucer' | 'monster', (at: Spot, t: number, gone: number, near: number, much?: number) => Rows> = {
  tram: ({ x, y, z, turn }, t, gone, near, much = 1) => {
    const row = [x, y, z + 0.012 * Math.sin(t * 2.2) + 0.01 * Math.sin(gone * 0.9), turn + 0.0025 * Math.sin(t * 1.4), 1, much, gone, two(near, sparkAt(t))];
    return { tram: row, tramSkin: row };
  },
  saucer: ({ x, y, z, turn }, t, _gone, near, much = 1) => {
    tilt = [0.055 * Math.sin(t * 0.83), 0.055 * Math.cos(t * 0.67)];
    // it comes down from the stars, and only then turns its light on
    const light = Math.max(much * 8 - 7, 0);
    const row = [x, y, z + HOVER.high + 0.35 * Math.sin(t * 0.9) + 700 * (1 - much) ** 2, turn + t * 0.1, 1, light, near, 0];
    return { saucer: row, saucerLight: row, saucerPool: [x, y, z, 0, 1, light, 0, 0] };
  },
  monster: ({ x, y, z, turn, water = () => z }, t, gone, near, much = 1) => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const [mx, my] = [x - 4 * s, y - 4 * c];
    slope = [(water(mx + 4, my) - water(mx - 4, my)) / 8, (water(mx, my + 4) - water(mx, my - 4)) / 8];
    const at = (behind: number, aside: number, up: number, way = 0, size = 1) => {
      const [px, py] = [x + c * aside - s * behind, y - c * behind - s * aside];
      return [px, py, water(px, py) + up, turn + way, size];
    };
    // it swims in waves that run through it from its neck to its tail
    const wave = (behind: number) => Math.sin(gone * 0.55 + t * 0.8 - behind * 0.55);
    // now and then it looks at whoever is there, and longer at somebody who has come close
    const [i, span] = [Math.floor(t / 11), 11];
    const age = t - i * span - 3 * chance(i);
    const look = Math.min(Math.max(Math.min(age, 4 + 3 * near - age) / 1.3, 0), 1);
    const sinks = (deep: number) => (1 - much) * deep;
    const [h1, h2, h3] = [0.1 * wave(2.7) - sinks(1.1), 0.1 * wave(5.2) - 0.03 - sinks(1.1), 0.12 * wave(7.6) - sinks(1.8)];
    const rings = (behind: number, aside: number, wide: number, long: number) => [...at(behind, aside, 0), much, wide, long];
    return {
      monster: [...at(0, 0, 0.05 * wave(0) - sinks(3.7), 0.05 * wave(-1)), much, look * look * (3 - 2 * look), 0],
      monsterHump: [...at(2.7, 0.1 * wave(3.5), h1, 0.06 * wave(3), 1), much, 0, 0, ...at(5.2, 0.14 * wave(6), h2, 0.09 * wave(5.5), 0.78), much, 0, 0],
      monsterTail: [...at(7.6, 0.2 * wave(8.4), h3, 0.35 * wave(8)), much, 0, 0],
      // a hump is as wide in the water as it stands out of it
      monsterFoam: [...rings(-0.04, 0, 0.4, 0.47), ...rings(2.75, 0.1 * wave(3.5), 0.66 + 0.4 * h1, 1.18 + h1), ...rings(5.25, 0.14 * wave(6), 0.5 + 0.4 * h2, 0.92 + h2), ...rings(7.5, 0.2 * wave(8.4), 0.17, 0.24)],
    };
  },
};

/** Whatever floats in the light of the saucer at this place: it slowly goes up and down, turns, and does not know which way is up. */
export const lifted = ({ x, y, z }: Spot, t: number): Spot & { roll: number } => ({
  x: x + 0.7 * Math.sin(t * 0.31), y: y + 0.7 * Math.cos(t * 0.23), z: z + 5.2 + 2.1 * Math.sin(t * 0.4), turn: t * 0.35, roll: 0.55 * Math.sin(t * 0.52) + 0.25 * Math.sin(t * 0.91),
});

/** Where the beast swims round and round, in the Ishim off the old centre, where it is two hundred metres wide: x, y, x, y… */
export const SWIM: number[] = Array.from({ length: 28 }, (_, i) => {
  const a = ((i + 0.5) / 28) * 2 * Math.PI;
  return [-480 + 34 * Math.sin(a), 3440 + 20 * Math.sign(Math.cos(a)) + 34 * Math.cos(a)];
}).flat();
/** How high the water stands there: it leans a little with its shores, see lakeOf() in channel.ts. */
export const ishim = (x: number, y: number): number => 348.02 + 0.0018 * (y - 3440) - 0.0004 * (x + 480);

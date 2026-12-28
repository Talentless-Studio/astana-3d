/** What stands in the yards and parks of Astana: benches, bins, swings, tables, the place for the rubbish. */
import type { Mold, Point, Tone } from './mold.ts';
import { beam, block, BOARD, CONCRETE, DARK, disc, face, GRANITE, IRON, lathe, lid, type Made, model, OWN, poster, taper, three, tube, wall, WHITE, wire, ZINC } from './models-parts.ts';
import type { Kind } from './things.ts';

const pick = <T>(list: readonly T[], tone: number): T => list[Math.min(Math.floor(tone * list.length), list.length - 1)];
/** One number for all benches of a park, if the block has one for us. */
const zone = (tone: number, a: number) => (a > 0 && a < 1 ? a : tone);
const PAINT: Made = ['slat', [0.95, 0.95, 0.95], 1];
const PALE: Made = ['slat', [0.42, 0.27, 0.135]];
const [RED, BLUE, YELLOW, LEAF]: Made[] = [['steel', [0.46, 0.025, 0.02]], ['steel', [0.012, 0.11, 0.36]], ['steel', [0.62, 0.34, 0.015]], ['steel', [0.03, 0.2, 0.05]]];
const RUBBER: Made = ['steel', [0.014, 0.014, 0.015]];

const benches: Kind = {
  models: [
    // cast iron and brown slats, as in every park since the seventies
    model((m) => {
      for (const x of [-0.72, 0.72]) {
        tube(m, [[x, 0.3, 0], [x, 0.23, 0.2], [x, 0.26, 0.4], [x, -0.17, 0.38], [x, -0.23, 0.2], [x, -0.32, 0]], 0.021, 5, IRON);
        tube(m, [[x, -0.17, 0.38], [x, -0.21, 0.6], [x, -0.34, 0.92]], 0.019, 5, IRON);
        tube(m, [[x, 0.25, 0.4], [x, 0.29, 0.56], [x, 0.22, 0.64], [x, -0.23, 0.65]], 0.018, 5, IRON);
      }
      for (let k = 0; k < 5; k++) block(m, 0, 0.23 - k * 0.092, 0.405 - k * 0.004, 1.8, 0.072, 0.032, BOARD);
      for (let k = 0; k < 4; k++) beam(m, [-0.9, -0.2 - k * 0.034, 0.53 + k * 0.1], [0.9, -0.2 - k * 0.034, 0.53 + k * 0.1], 0.03, 0.078, BOARD);
    }, (m) => {
      block(m, 0, 0.05, 0.4, 1.8, 0.44, 0.035, BOARD, 'ftlr');
      face(m, [0.9, -0.2, 0.5], [-0.9, -0.2, 0.5], [-0.9, -0.32, 0.87], [0.9, -0.32, 0.87], BOARD);
      for (const x of [-0.72, 0.72]) block(m, x, 0, 0, 0.045, 0.5, 0.4, IRON, 'lrf');
    }, 24, 130),
    // two blocks of concrete, three planks in whatever paint there was
    model((m) => {
      for (const x of [-0.7, 0.7]) {
        taper(m, x, 0, 0, 0.42, [0.14, 0.46], [0.11, 0.4], CONCRETE);
        beam(m, [x, -0.17, 0.4], [x, -0.3, 0.92], 0.05, 0.035, IRON);
      }
      for (const y of [0.15, 0, -0.15]) block(m, 0, y, 0.42, 1.9, 0.135, 0.04, PAINT);
      for (const k of [0, 1]) beam(m, [-0.95, -0.215 - k * 0.05, 0.64 + k * 0.19], [0.95, -0.215 - k * 0.05, 0.64 + k * 0.19], 0.035, 0.135, PAINT);
    }, (m) => {
      block(m, 0, 0, 0.42, 1.9, 0.44, 0.04, PAINT, 'fblrt');
      face(m, [0.95, -0.2, 0.57], [-0.95, -0.2, 0.57], [-0.95, -0.27, 0.9], [0.95, -0.27, 0.9], PAINT);
      for (const x of [-0.7, 0.7]) block(m, x, 0, 0, 0.12, 0.42, 0.42, CONCRETE, 'fblr');
    }, 24, 130),
    // the new kind: a frame of dark steel, light wood, no back
    model((m) => {
      for (const x of [-0.78, 0.78]) {
        for (const y of [-0.2, 0.2]) block(m, x, y, 0, 0.07, 0.045, 0.42, DARK, 'fblr');
        block(m, x, 0, 0.375, 0.07, 0.36, 0.045, DARK, 'lrd');
        block(m, x, 0, 0, 0.07, 0.36, 0.03, DARK, 'lrt');
      }
      for (let k = 0; k < 6; k++) block(m, 0, 0.2 - k * 0.08, 0.42, 1.8, 0.066, 0.045, PALE);
    }, (m) => {
      block(m, 0, 0, 0.42, 1.8, 0.47, 0.045, PALE, 'fblrt');
      for (const x of [-0.78, 0.78]) block(m, x, 0, 0, 0.07, 0.44, 0.42, DARK, 'lrfb');
    }, 24, 130),
  ],
  which: (tone, a) => { const z = zone(tone, a); return z < 0.42 ? 0 : z < 0.76 ? 1 : 2; },
  colour: (tone, a) => pick<Tone>([[0.035, 0.15, 0.075], [0.16, 0.075, 0.035], [0.03, 0.11, 0.24], [0.46, 0.27, 0.03], [0.16, 0.075, 0.035]], (zone(tone, a) * 13.7) % 1),
};

const bins: Kind = {
  models: [
    // a drum that turns over between two posts
    model((m) => {
      for (const s of [-1, 1]) {
        tube(m, [[s * 0.23, 0, 0], [s * 0.23, 0, 0.62]], 0.017, 5, IRON);
        block(m, s * 0.205, 0, 0.555, 0.05, 0.03, 0.03, IRON);
      }
      lathe(m, 0, 0, [[0, 0.24], [0.165, 0.25], [0.185, 0.76], [0.175, 0.77], [0.16, 0.7]], 12, OWN, true);
      disc(m, [0, 0, 0.66], [0, 0, 1], 0.165, 8, IRON);
      block(m, 0, 0, 0, 0.54, 0.1, 0.02, IRON, 'fblrt');
    }, (m) => {
      block(m, 0, 0, 0.25, 0.33, 0.33, 0.51, OWN, 'fblr');
      for (const s of [-1, 1]) block(m, s * 0.23, 0, 0, 0.035, 0.035, 0.62, IRON, 'fb');
    }, 18, 75),
    // cast in concrete, too heavy to steal
    model((m) => {
      lathe(m, 0, 0, [[0.17, 0], [0.19, 0.06], [0.255, 0.5], [0.255, 0.56], [0.2, 0.56], [0.185, 0.44]], 12, CONCRETE, true);
      disc(m, [0, 0, 0.45], [0, 0, 1], 0.19, 8, IRON);
    }, (m) => {
      taper(m, 0, 0, 0, 0.56, [0.32, 0.32], [0.46, 0.46], CONCRETE);
    }, 18, 75),
    // slats around a box of steel, with a lid against crows
    model((m) => {
      block(m, 0, 0, 0.06, 0.4, 0.36, 0.72, DARK, 'fblr');
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
        const u = (k - 1.5) * 0.092;
        beam(m, [u, s * 0.19, 0.1], [u, s * 0.19, 0.74], 0.078, 0.018, PALE, false);
        beam(m, [s * 0.21, u * 0.9, 0.1], [s * 0.21, u * 0.9, 0.74], 0.018, 0.07, PALE, false);
      }
      for (const x of [-0.17, 0.17]) for (const y of [-0.15, 0.15]) block(m, x, y, 0.74, 0.03, 0.03, 0.2, DARK, 'fblr');
      block(m, 0, 0, 0.94, 0.48, 0.44, 0.03, DARK);
      block(m, 0, 0, 0, 0.36, 0.32, 0.06, DARK, 'fblr');
    }, (m) => {
      block(m, 0, 0, 0.06, 0.42, 0.38, 0.7, PALE, 'fblr');
      block(m, 0, 0, 0.94, 0.48, 0.44, 0.03, DARK);
    }, 18, 75),
  ],
  which: (tone, a) => { const z = zone(tone, a); return z < 0.42 ? 0 : z < 0.76 ? 1 : 2; },
  colour: (tone, a) => pick<Tone>([[0.03, 0.09, 0.055], [0.06, 0.063, 0.068], [0.22, 0.23, 0.24]], (zone(tone, a) * 7.9) % 1),
};

/** Two planks on each side of a table. */
const eating = (m: Mold, board: Made, leg: Made, fine: boolean) => {
  if (fine) for (let k = 0; k < 5; k++) block(m, 0, (k - 2) * 0.15, 0.72, 1.8, 0.14, 0.04, board);
  else block(m, 0, 0, 0.72, 1.8, 0.74, 0.04, board);
  for (const s of [-1, 1]) {
    if (fine) for (const k of [0, 1]) block(m, 0, s * (0.66 + k * 0.14), 0.42, 1.8, 0.13, 0.04, board);
    else block(m, 0, s * 0.73, 0.42, 1.8, 0.27, 0.04, board, 'fbt');
    for (const x of [-0.65, 0.65]) {
      beam(m, [x, s * 0.62, 0], [x, s * 0.22, 0.72], 0.07, 0.05, leg, false);
      if (fine) block(m, x, s * 0.5, 0.36, 0.06, 0.66, 0.055, leg, 'lrd');
    }
  }
};
const tables: Kind = {
  models: [
    // for domino: two pipes, a sheet with a chessboard on it, benches dug into the ground
    model((m) => {
      block(m, 0, 0, 0.72, 1.5, 0.75, 0.05, PAINT);
      for (const x of [-0.5, 0.5]) block(m, x, 0, 0, 0.08, 0.08, 0.72, IRON, 'fblr');
      lid(m, -0.24, -0.24, 0.24, 0.24, 0.772, ['steel', [0.6, 0.55, 0.42]]);
      for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) lid(m, (i - 4) * 0.06, (j - 4) * 0.06, (i - 3) * 0.06, (j - 3) * 0.06, 0.774, IRON);
      for (const s of [-1, 1]) {
        block(m, 0, s * 0.72, 0.42, 1.5, 0.28, 0.045, PAINT);
        for (const x of [-0.5, 0.5]) block(m, x, s * 0.72, 0, 0.07, 0.07, 0.42, IRON, 'fblr');
      }
    }, (m) => {
      block(m, 0, 0, 0.72, 1.5, 0.75, 0.05, PAINT);
      for (const x of [-0.5, 0.5]) block(m, x, 0, 0, 0.08, 0.08, 0.72, IRON, 'fb');
      for (const s of [-1, 1]) block(m, 0, s * 0.72, 0.4, 1.5, 0.28, 0.06, PAINT, 'fbt');
    }, 24, 110),
    model((m) => eating(m, BOARD, ['wood', [0.2, 0.12, 0.06]], true), (m) => eating(m, BOARD, ['wood', [0.2, 0.12, 0.06]], false), 24, 110),
  ],
  which: (tone) => (tone < 0.55 ? 0 : 1),
  colour: (tone) => pick<Tone>([[0.035, 0.15, 0.075], [0.16, 0.075, 0.035], [0.03, 0.11, 0.24], [0.3, 0.3, 0.29]], (tone * 7.7) % 1),
};
const picnic: Kind = {
  models: [model((m) => {
    eating(m, BOARD, ['wood', [0.2, 0.12, 0.06]], true);
    // the mangal is what one comes for
    const [x, y] = [1.75, 0.1];
    for (const [a, b] of [[0, -1], [0, 1]]) block(m, x + a, y + b * 0.19, 0.62, 0.7, 0.012, 0.2, IRON);
    for (const s of [-1, 1]) block(m, x + s * 0.35, y, 0.62, 0.012, 0.38, 0.2, IRON);
    block(m, x, y, 0.62, 0.7, 0.38, 0.02, IRON);
    for (const s of [-1, 1]) for (const t of [-1, 1]) beam(m, [x + s * 0.38, y + t * 0.24, 0], [x + s * 0.32, y + t * 0.18, 0.64], 0.025, 0.025, IRON, false);
    lid(m, x - 0.33, y - 0.18, x + 0.33, y + 0.18, 0.66, ['concrete', [0.12, 0.115, 0.11]]);
  }, (m) => eating(m, BOARD, ['wood', [0.2, 0.12, 0.06]], false), 24, 110)],
};

/** A roof with `sides` slopes over a circle. */
const tent = (m: Mold, x: number, y: number, low: number, high: number, r: number, sides: number, made: Made, from = 0) => {
  const at = (k: number, z: number): Point => [x + Math.cos(from + (k / sides) * 2 * Math.PI) * r, y + Math.sin(from + (k / sides) * 2 * Math.PI) * r, z];
  for (let k = 0; k < sides; k++) {
    three(m, at(k, low), at(k + 1, low), [x, y, high], made);
    face(m, at(k, low - 0.1), at(k + 1, low - 0.1), at(k + 1, low), at(k, low), made);
  }
};
const arbour: Kind = {
  models: [model((m) => {
    const R = 1.75;
    const at = (k: number, z: number, r = R): Point => [Math.sin((k / 6) * 2 * Math.PI + Math.PI / 6) * r, Math.cos((k / 6) * 2 * Math.PI + Math.PI / 6) * r, z];
    const WOOD: Made = ['slat', [0.24, 0.13, 0.06]];
    lathe(m, 0, 0, [[2, 0], [2, 0.1], [0, 0.1]], 6, CONCRETE, true);
    for (let k = 0; k < 6; k++) {
      beam(m, at(k, 0.1), at(k, 2.35), 0.1, 0.1, WOOD, false);
      beam(m, at(k, 2.3), at(k + 1, 2.3), 0.07, 0.12, WOOD, false);
      if (k === 5) continue; // the way in is in front
      for (const z of [0.95, 0.3]) beam(m, at(k, z), at(k + 1, z), 0.05, 0.07, WOOD, false);
      for (let i = 1; i < 8; i++) {
        const [a, b] = [at(k, 0.32), at(k + 1, 0.32)];
        const p: Point = [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8, 0.32];
        beam(m, p, [p[0], p[1], 0.94], 0.05, 0.02, WOOD, false);
      }
      beam(m, at(k, 0.5, R - 0.3), at(k + 1, 0.5, R - 0.3), 0.34, 0.04, BOARD, false);
    }
    tent(m, 0, 0, 2.4, 3.3, 2.15, 6, ['sheet', [0.95, 0.95, 0.95], 1], Math.PI / 3);
    block(m, 0, 0, 0.76, 0.8, 0.8, 0.05, BOARD);
    block(m, 0, 0, 0.1, 0.12, 0.12, 0.66, WOOD, 'fblr');
  }, (m) => {
    for (let k = 0; k < 6; k++) {
      const [s, c] = [Math.sin((k / 6) * 2 * Math.PI + Math.PI / 6) * 1.75, Math.cos((k / 6) * 2 * Math.PI + Math.PI / 6) * 1.75];
      block(m, s, c, 0, 0.1, 0.1, 2.35, ['slat', [0.24, 0.13, 0.06]], 'fb');
    }
    lathe(m, 0, 0, [[1.75, 0.3], [1.75, 0.95]], 6, ['slat', [0.2, 0.11, 0.05]], true);
    tent(m, 0, 0, 2.4, 3.3, 2.15, 6, ['sheet', [0.95, 0.95, 0.95], 1], Math.PI / 3);
  }, 35, 180)],
  colour: (tone) => pick<Tone>([[0.03, 0.12, 0.06], [0.2, 0.04, 0.03], [0.03, 0.09, 0.2], [0.12, 0.06, 0.035]], tone),
};

const drink: Kind = {
  models: [
    // the pump in a street of private houses
    model((m) => {
      block(m, 0, 0.15, 0, 0.9, 1.1, 0.07, CONCRETE, 'fblrt');
      lathe(m, 0, 0, [[0.13, 0.07], [0.13, 0.13], [0.078, 0.17], [0.07, 0.8], [0.095, 0.84], [0.095, 0.98], [0.06, 1.06], [0, 1.09]], 10, OWN, true);
      tube(m, [[0, 0.07, 0.86], [0, 0.2, 0.86], [0, 0.29, 0.8], [0, 0.3, 0.72]], 0.026, 6, OWN);
      tube(m, [[0, -0.06, 1.0], [0, -0.16, 1.06], [0, -0.42, 0.86]], 0.014, 5, IRON);
      lid(m, -0.16, 0.18, 0.16, 0.5, 0.074, IRON);
    }, null, 30, 80),
    // a bowl on a post
    model((m) => {
      lathe(m, 0, 0, [[0.2, 0], [0.2, 0.05], [0.13, 0.08], [0.11, 0.78], [0.27, 0.9], [0.28, 0.95], [0.25, 0.95], [0.06, 0.88]], 14, GRANITE, true);
      disc(m, [0, 0, 0.9], [0, 0, 1], 0.25, 12, ZINC);
      tube(m, [[0.17, 0, 0.9], [0.17, 0, 1.0], [0.1, 0, 1.03]], 0.012, 5, ZINC);
    }, null, 30, 80),
  ],
  which: (tone) => (tone < 0.55 ? 0 : 1),
  colour: (tone) => pick<Tone>([[0.02, 0.09, 0.2], [0.03, 0.12, 0.06], [0.2, 0.05, 0.03]], (tone * 5.1) % 1),
};

// ---------------------------------------------------------------- playgrounds

const swings: Kind = {
  models: [model((m) => {
    const top = 2.25;
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) tube(m, [[s * 1.55, t * 0.8, 0], [s * 1.38, 0, top]], 0.032, 7, OWN);
      tube(m, [[s * 1.5, -0.46, 0.95], [s * 1.5, 0.46, 0.95]], 0.022, 5, OWN);
    }
    tube(m, [[-1.5, 0, top], [1.5, 0, top]], 0.036, 7, YELLOW);
    [-0.68, 0.68].forEach((x, i) => {
      const swung = i ? 0.1 : -0.03;
      for (const s of [-1, 1]) wire(m, [x + s * 0.21, 0, top], [x + s * 0.21, swung, 0.5], 0, 0.014, [0.2, 0.2, 0.2], 1);
      block(m, x, swung, 0.45, 0.46, 0.2, 0.035, i ? RED : BLUE);
      if (i) for (const [a, b] of [[-0.1, 0], [0.1, 0]]) block(m, x + b, swung + a, 0.66, 0.44, 0.02, 0.03, RED);
    });
  }, (m) => {
    for (const s of [-1, 1]) for (const t of [-1, 1]) beam(m, [s * 1.55, t * 0.8, 0], [s * 1.38, 0, 2.25], 0.06, 0.06, OWN, false);
    block(m, 0, 0, 2.21, 2.9, 0.07, 0.07, YELLOW, 'fbtd');
    for (const x of [-0.68, 0.68]) block(m, x, 0, 0.45, 0.46, 0.2, 0.05, BLUE, 'fbt');
  }, 28, 150)],
  colour: (tone) => pick<Tone>([[0.02, 0.13, 0.36], [0.03, 0.2, 0.06], [0.42, 0.03, 0.025]], tone),
};

/** A trough of steel from (y, z) down to the ground, towards +y; `x` = its middle. */
function chute(m: Mold, x: number, y: number, z: number, side: Made): void {
  const line: [number, number][] = [[y, z], [y + 0.25, z - 0.06], [y + 1.75, 0.42], [y + 2.05, 0.3], [y + 2.5, 0.27]];
  for (let i = 1; i < line.length; i++) {
    const [[y0, z0], [y1, z1]] = [line[i - 1], line[i]];
    face(m, [x + 0.23, y0, z0], [x + 0.23, y1, z1], [x - 0.23, y1, z1], [x - 0.23, y0, z0], ZINC);
    for (const s of [-1, 1]) beam(m, [x + s * 0.25, y0, z0 + 0.06], [x + s * 0.25, y1, z1 + 0.06], 0.035, 0.17, side, false);
  }
  for (const s of [-1, 1]) block(m, x + s * 0.25, y + 2.2, 0, 0.04, 0.04, 0.3, side, 'fblr');
}
/** A tower on four posts with a floor at `z`. */
function tower(m: Mold, x: number, y: number, z: number, wide: number, roof: Made, post: Made): void {
  for (const s of [-1, 1]) for (const t of [-1, 1]) block(m, x + (s * wide) / 2, y + (t * wide) / 2, 0, 0.08, 0.08, 2.45, post, 'fblr');
  block(m, x, y, z - 0.05, wide + 0.06, wide + 0.06, 0.05, ['slat', [0.3, 0.17, 0.08]]);
  tent(m, x, y, 2.42, 3.12, wide * 0.86, 4, roof, Math.PI / 4);
}
/** Rungs between two uprights. */
function ladder(m: Mold, a: Point, b: Point, wide: number, made: Made): void {
  for (const s of [-1, 1]) tube(m, [[a[0] + (s * wide) / 2, a[1], a[2]], [b[0] + (s * wide) / 2, b[1], b[2]]], 0.019, 5, made);
  const n = Math.round((b[2] - a[2]) / 0.27);
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const [y, z] = [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    beam(m, [a[0] - wide / 2, y, z], [a[0] + wide / 2, y, z], 0.03, 0.03, made, false);
  }
}
const slides: Kind = {
  models: [model((m) => {
    tower(m, 0, -0.9, 1.35, 0.9, OWN, BLUE);
    chute(m, 0, -0.45, 1.36, YELLOW);
    ladder(m, [0, -1.95, 0], [0, -1.36, 1.4], 0.5, YELLOW);
    for (const s of [-1, 1]) for (const z of [1.6, 1.95]) tube(m, [[s * 0.45, -1.35, z], [s * 0.45, -0.45, z]], 0.018, 5, YELLOW);
    for (const s of [-1, 1]) wall(m, s > 0 ? [0.45, -1.32] : [-0.45, -0.48], s > 0 ? [0.45, -0.48] : [-0.45, -1.32], 1.4, 1.92, OWN);
  }, (m) => {
    for (const s of [-1, 1]) for (const t of [-1, 1]) block(m, s * 0.45, -0.9 + t * 0.45, 0, 0.08, 0.08, 2.45, BLUE, 'fb');
    tent(m, 0, -0.9, 2.42, 3.12, 0.77, 4, OWN, Math.PI / 4);
    beam(m, [0, -0.45, 1.36], [0, 1.6, 0.3], 0.55, 0.12, YELLOW, false);
    lid(m, -0.45, -1.35, 0.45, -0.45, 1.36, BLUE);
  }, 28, 170)],
  colour: (tone) => pick<Tone>([[0.44, 0.03, 0.025], [0.03, 0.2, 0.06], [0.02, 0.13, 0.36]], tone),
};
const plays: Kind = {
  models: [model((m) => {
    // two towers, a bridge between them, a slide, a wall to climb
    tower(m, -1.25, 0, 1.2, 1, OWN, BLUE);
    tower(m, 1.25, 0, 0.9, 1, YELLOW, BLUE);
    chute(m, -1.25, 0.5, 1.21, RED);
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7;
      block(m, -0.75 + 1.5 * t, 0, 1.13 - 0.3 * t - 0.1 * Math.sin(t * Math.PI), 0.17, 0.8, 0.035, ['slat', [0.3, 0.17, 0.08]]);
    }
    for (const s of [-1, 1]) {
      tube(m, [[-0.75, s * 0.45, 1.95], [0, s * 0.45, 1.68], [0.75, s * 0.45, 1.65]], 0.02, 5, YELLOW);
      wire(m, [-0.75, s * 0.45, 1.55], [0.75, s * 0.45, 1.25], 0.08, 0.02, [0.3, 0.03, 0.02], 4);
    }
    // boards at the sides of the towers, one with a round window
    wall(m, [-1.72, 0.46], [-1.72, -0.46], 1.24, 1.9, RED);
    disc(m, [-1.735, 0, 1.6], [-1, 0, 0], 0.17, 12, IRON);
    wall(m, [-1.72, -0.46], [-0.78, -0.46], 1.24, 1.9, YELLOW);
    wall(m, [1.72, 0.46], [0.78, 0.46], 0.94, 1.6, LEAF);
    wall(m, [1.72, -0.46], [1.72, 0.46], 0.94, 1.6, OWN);
    ladder(m, [1.25, -1.15, 0], [1.25, -0.5, 1.0], 0.6, YELLOW);
    // an arch of rungs
    for (const s of [-1, 1]) tube(m, [[1.8, s * 0.4, 0.95], [2.3, s * 0.4, 1.1], [2.7, s * 0.4, 0.7], [2.85, s * 0.4, 0]], 0.022, 5, RED);
    for (const [x, z] of [[2.05, 1.05], [2.32, 1.08], [2.55, 0.88], [2.72, 0.62], [2.8, 0.34]]) beam(m, [x, -0.4, z], [x, 0.4, z], 0.03, 0.03, RED, false);
    for (const [x, y] of [[-1.72, 0], [-1.25, -0.46]] as const) beam(m, x === -1.72 ? [x, -0.46, 1.95] : [-1.72, y, 1.95], x === -1.72 ? [x, 0.46, 1.95] : [-0.78, y, 1.95], 0.04, 0.04, BLUE, false);
  }, (m) => {
    for (const x of [-1.25, 1.25]) {
      for (const s of [-1, 1]) for (const t of [-1, 1]) block(m, x + s * 0.5, t * 0.5, 0, 0.08, 0.08, 2.45, BLUE, 'fb');
      tent(m, x, 0, 2.42, 3.12, 0.86, 4, x < 0 ? OWN : YELLOW, Math.PI / 4);
    }
    beam(m, [-1.25, 0.5, 1.21], [-1.25, 2.6, 0.3], 0.55, 0.14, RED, false);
    block(m, -1.25, 0, 1.2, 0.98, 0.98, 0.7, RED, 'lb');
    block(m, 1.25, 0, 0.9, 0.98, 0.98, 0.7, LEAF, 'rf');
    block(m, 0, 0, 0.95, 1.5, 0.8, 0.06, BOARD, 'ftd');
  }, 32, 190)],
  colour: (tone) => pick<Tone>([[0.44, 0.03, 0.025], [0.02, 0.13, 0.36], [0.03, 0.2, 0.06]], tone),
};
const fitness: Kind = {
  models: [model((m) => {
    // three bars to pull oneself up, a ladder, two bars to stand between
    const posts: [number, number][] = [[-1.9, 2.4], [-0.7, 2.4], [0.5, 2.1], [1.7, 1.7]];
    for (const [x, z] of posts) tube(m, [[x, 0, 0], [x, 0, z + 0.06]], 0.036, 7, OWN);
    posts.slice(1).forEach(([x, z], i) => tube(m, [[posts[i][0], 0, z], [x, 0, z]], 0.017, 6, ZINC));
    for (let k = 1; k < 8; k++) beam(m, [-1.9, 0, k * 0.29], [-0.7, 0, k * 0.29], 0.028, 0.028, OWN, false);
    for (const s of [-1, 1]) {
      const y = 1.25 + s * 0.27;
      tube(m, [[-0.75, y, 1.3], [0.85, y, 1.3]], 0.021, 6, ZINC);
      for (const x of [-0.6, 0.7]) tube(m, [[x, y, 0], [x, y, 1.3]], 0.025, 6, OWN);
    }
  }, (m) => {
    for (const [x, z] of [[-1.9, 2.4], [-0.7, 2.4], [0.5, 2.1], [1.7, 1.7]]) block(m, x, 0, 0, 0.07, 0.07, z, OWN, 'fblr');
    block(m, -0.1, 0, 2.2, 1.2, 0.04, 0.04, ZINC, 'fb');
    for (const s of [-1, 1]) block(m, 0.05, 1.25 + s * 0.27, 1.28, 1.6, 0.04, 0.04, ZINC, 'fbt');
  }, 28, 150)],
  colour: (tone) => pick<Tone>([[0.02, 0.13, 0.36], [0.55, 0.3, 0.015], [0.03, 0.18, 0.06], [0.42, 0.03, 0.025]], tone),
};
const ring = (x: number, y: number, z: number, r: number, n: number): Point[] => Array.from({ length: n + 1 }, (_, k) => [x + Math.cos((k / n) * 2 * Math.PI) * r, y + Math.sin((k / n) * 2 * Math.PI) * r, z]);
const hoop: Kind = {
  models: [model((m) => {
    tube(m, [[0, -0.6, 0], [0, -0.6, 2.7], [0, -0.35, 3.15], [0, 0.55, 3.35]], 0.06, 8, OWN);
    beam(m, [0, -0.55, 2.5], [0, 0.5, 3.05], 0.05, 0.05, OWN, false);
    block(m, 0, 0.6, 2.9, 1.8, 0.04, 1.05, WHITE);
    // the square one aims at
    for (const [x0, x1, z0, z1] of [[-0.31, 0.31, 3.5, 3.55], [-0.31, 0.31, 3.05, 3.1], [-0.31, -0.26, 3.1, 3.5], [0.26, 0.31, 3.1, 3.5], [-0.9, 0.9, 3.9, 3.95], [-0.9, 0.9, 2.9, 2.95], [-0.9, -0.85, 2.95, 3.9], [0.85, 0.9, 2.95, 3.9]]) wall(m, [x1, 0.624], [x0, 0.624], z0, z1, IRON);
    tube(m, ring(0, 0.87, 3.05, 0.225, 12), 0.012, 4, ['steel', [0.6, 0.12, 0.015]]);
    lathe(m, 0, 0.87, [[0.13, 2.65], [0.15, 2.8], [0.22, 3.04]], 10, ['mesh', [0.7, 0.7, 0.68]]);
  }, (m) => {
    block(m, 0, -0.6, 0, 0.12, 0.12, 2.9, OWN, 'fblr');
    beam(m, [0, -0.6, 2.8], [0, 0.55, 3.3], 0.1, 0.1, OWN, false);
    block(m, 0, 0.6, 2.9, 1.8, 0.04, 1.05, WHITE);
    lathe(m, 0, 0.87, [[0.2, 3.03], [0.225, 3.06]], 6, ['steel', [0.6, 0.12, 0.015]]);
  }, 40, 180)],
  colour: (tone) => pick<Tone>([[0.02, 0.1, 0.28], [0.08, 0.085, 0.09], [0.03, 0.15, 0.06]], tone),
};
const goal: Kind = {
  models: [model((m) => {
    // three metres by two, red and white, with a net
    const [w, h] = [1.5, 2];
    for (const s of [-1, 1]) for (let k = 0; k < 10; k++) block(m, s * w, 0, k * 0.2, 0.08, 0.08, 0.2, k % 2 ? WHITE : RED, 'fblr');
    for (let k = 0; k < 15; k++) block(m, -w - 0.04 + 0.1 + k * 0.205, 0, h, 0.205, 0.08, 0.08, k % 2 ? RED : WHITE, 'fbtd');
    for (const s of [-1, 1]) tube(m, [[s * w, 0, h], [s * w, -0.8, h - 0.05], [s * w, -1.1, 0.02]], 0.016, 5, IRON);
    tube(m, [[-w, -1.1, 0.03], [w, -1.1, 0.03]], 0.016, 5, IRON);
    const NET: Made = ['wire', [0.6, 0.6, 0.58]];
    face(m, [-w, -1.1, 0], [w, -1.1, 0], [w, -0.8, h - 0.05], [-w, -0.8, h - 0.05], NET);
    face(m, [-w, -0.8, h - 0.05], [w, -0.8, h - 0.05], [w, 0, h], [-w, 0, h], NET);
    for (const s of [-1, 1]) face(m, [s * w, s > 0 ? -1.1 : 0, 0], [s * w, s > 0 ? 0 : -1.1, 0], [s * w, s > 0 ? 0 : -0.8, h], [s * w, s > 0 ? -0.8 : 0, h], NET);
  }, (m) => {
    for (const s of [-1, 1]) block(m, s * 1.5, 0, 0, 0.08, 0.08, 2, WHITE, 'fblr');
    block(m, 0, 0, 2, 3.08, 0.08, 0.08, WHITE, 'fbtd');
    face(m, [-1.5, -1.1, 0], [1.5, -1.1, 0], [1.5, -0.8, 1.95], [-1.5, -0.8, 1.95], ['wire', [0.6, 0.6, 0.58]]);
  }, 40, 180)],
};

// ---------------------------------------------------------------- wheels, rubbish, boards

/** A bicycle that leans on a rack; it points to +y. */
function bicycle(m: Mold, x: number, made: Made): void {
  const wheel = (y: number) => {
    tube(m, Array.from({ length: 15 }, (_, k) => [x, y + Math.cos((k / 14) * 2 * Math.PI) * 0.33, 0.345 + Math.sin((k / 14) * 2 * Math.PI) * 0.33]), 0.018, 4, RUBBER);
    for (let k = 0; k < 4; k++) {
      const [c, s] = [Math.cos((k / 4) * Math.PI) * 0.32, Math.sin((k / 4) * Math.PI) * 0.32];
      beam(m, [x, y - c, 0.345 - s], [x, y + c, 0.345 + s], 0.004, 0.004, ZINC, false);
    }
  };
  wheel(-0.52);
  wheel(0.52);
  const [saddle, crank, headTube, fork]: Point[] = [[x, -0.17, 0.82], [x, -0.05, 0.3], [x, 0.36, 0.85], [x, 0.52, 0.345]];
  for (const [a, b] of [[crank, saddle], [crank, [x, 0.4, 0.7] as Point], [[x, -0.14, 0.74] as Point, headTube], [[x, -0.52, 0.345] as Point, crank], [[x, -0.52, 0.345] as Point, [x, -0.14, 0.74] as Point], [headTube, fork]] as [Point, Point][]) tube(m, [a, b], 0.016, 5, made);
  tube(m, [[x, 0.36, 0.85], [x, 0.33, 0.98]], 0.013, 4, ZINC);
  tube(m, [[x - 0.27, 0.24, 1], [x - 0.12, 0.34, 0.98], [x + 0.12, 0.34, 0.98], [x + 0.27, 0.24, 1]], 0.012, 4, RUBBER);
  block(m, x, -0.2, 0.84, 0.13, 0.25, 0.05, RUBBER);
  disc(m, [x + 0.03, -0.05, 0.3], [1, 0, 0], 0.09, 8, ZINC);
}
const bikes: Kind = {
  models: [model((m) => {
    for (let k = 0; k < 5; k++) {
      const x = (k - 2) * 0.6;
      tube(m, [[x, -0.38, 0], [x, -0.38, 0.62], [x, -0.26, 0.77], [x, 0.26, 0.77], [x, 0.38, 0.62], [x, 0.38, 0]], 0.022, 6, ZINC);
    }
    bicycle(m, -0.52, OWN);
    bicycle(m, 1.28, ['steel', [0.4, 0.03, 0.02]]);
  }, (m) => {
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) block(m, (k - 2) * 0.6, s * 0.38, 0, 0.044, 0.044, 0.77, ZINC, 'fb');
    for (let k = 0; k < 5; k++) block(m, (k - 2) * 0.6, 0, 0.74, 0.044, 0.76, 0.044, ZINC, 'lrt');
  }, 25, 90)],
  colour: (tone) => pick<Tone>([[0.02, 0.11, 0.3], [0.03, 0.035, 0.04], [0.55, 0.3, 0.02], [0.03, 0.2, 0.12]], tone),
  leans: true,
};

const recycling: Kind = {
  models: [model((m) => {
    // a cage for plastic, a box for paper
    const frame = (x: number, wide: number, deep: number, tall: number, made: Made) => {
      for (const s of [-1, 1]) for (const t of [-1, 1]) block(m, x + (s * wide) / 2, (t * deep) / 2, 0, 0.045, 0.045, tall, made, 'fblrt');
      for (const z of [0.12, tall - 0.045]) {
        for (const t of [-1, 1]) block(m, x, (t * deep) / 2, z, wide, 0.045, 0.045, made, 'fbtd');
        for (const s of [-1, 1]) block(m, x + (s * wide) / 2, 0, z, 0.045, deep, 0.045, made, 'lrtd');
      }
    };
    frame(-0.75, 1.15, 0.95, 1.45, YELLOW);
    const mesh: Made = ['mesh', [0.62, 0.36, 0.02]];
    wall(m, [-0.175, 0.475], [-1.325, 0.475], 0.14, 1.4, mesh);
    wall(m, [-1.325, -0.475], [-0.175, -0.475], 0.14, 1.4, mesh);
    wall(m, [-0.175, -0.475], [-0.175, 0.475], 0.14, 1.4, mesh);
    wall(m, [-1.325, 0.475], [-1.325, -0.475], 0.14, 1.4, mesh);
    wall(m, [-0.45, 0.49], [-1.05, 0.49], 0.75, 1.1, WHITE);
    // bottles in it, seen through the wires
    taper(m, -0.75, 0, 0.13, 0.62, [1.05, 0.85], [0.6, 0.4], ['pane', [0.35, 0.6, 0.62], 1]);
    block(m, 0.75, 0, 0.08, 1.15, 0.95, 1.1, OWN);
    taper(m, 0.75, 0, 1.18, 1.36, [1.21, 1.01], [1.0, 0.8], OWN);
    wall(m, [1.05, 0.505], [0.45, 0.505], 1.21, 1.3, IRON);
    wall(m, [1.02, 0.48], [0.48, 0.48], 0.5, 0.85, WHITE);
    for (const s of [-1, 1]) for (const t of [-1, 1]) lathe(m, 0.75 + s * 0.45, t * 0.36, [[0.05, 0], [0.05, 0.09]], 6, IRON);
  }, (m) => {
    block(m, -0.75, 0, 0.1, 1.15, 0.95, 1.35, ['mesh', [0.62, 0.36, 0.02]], 'fblr');
    block(m, 0.75, 0, 0.05, 1.15, 0.95, 1.3, OWN, 'fblrt');
  }, 28, 110)],
  colour: (tone) => pick<Tone>([[0.012, 0.1, 0.3], [0.02, 0.16, 0.06]], tone),
};

/** A container of 1.1 cubic metres. */
function container(m: Mold, x: number, y: number, made: Made, lidded: Made | null, fine: boolean): void {
  taper(m, x, y, 0.2, 1.12, [1.0, 0.8], [1.26, 1.04], made, 'fblr');
  if (lidded) {
    const at = (z: number, d: number): [Point, Point] => [[x + 0.66, y + d, z], [x - 0.66, y + d, z]];
    for (const [[z0, d0], [z1, d1]] of [[[1.13, 0.56], [1.3, 0.3]], [[1.3, 0.3], [1.36, -0.05]], [[1.36, -0.05], [1.14, -0.56]]]) {
      const [a, b] = [at(z0, d0), at(z1, d1)];
      face(m, a[0], a[1], b[1], b[0], lidded);
    }
  } else lid(m, x - 0.55, y - 0.44, x + 0.55, y + 0.44, 0.95, ['concrete', [0.09, 0.085, 0.08]]);
  if (!fine) return;
  block(m, x, y + 0.53, 1.06, 1.34, 0.05, 0.07, made);
  block(m, x, y - 0.53, 1.06, 1.34, 0.05, 0.07, made);
  for (const s of [-1, 1]) {
    block(m, x + s * 0.65, y, 1.06, 0.05, 1.04, 0.07, made);
    tube(m, [[x + s * 0.68, y - 0.2, 0.86], [x + s * 0.74, y - 0.2, 0.86], [x + s * 0.74, y + 0.2, 0.86], [x + s * 0.68, y + 0.2, 0.86]], 0.014, 4, IRON);
    for (const t of [-1, 1]) {
      disc(m, [x + s * 0.42 + 0.03, y + t * 0.3, 0.1], [1, 0, 0], 0.1, 8, RUBBER);
      disc(m, [x + s * 0.42 - 0.03, y + t * 0.3, 0.1], [-1, 0, 0], 0.1, 8, RUBBER);
    }
  }
  for (const k of [-1, 0, 1]) block(m, x + k * 0.33, y + 0.47, 0.3, 0.05, 0.05, 0.75, made, 'flr');
}
const dump: Kind = {
  models: [false, true].map((green) => model((m) => {
    const [body, top]: [Made, Made] = green ? [['steel', [0.025, 0.1, 0.045]], ['steel', [0.02, 0.085, 0.04]]] : [ZINC, ['steel', [0.03, 0.12, 0.2]]];
    const sheet: Made = ['sheet', [0.95, 0.95, 0.95], 1];
    block(m, 0, 0, 0, 5, 2.3, 0.08, CONCRETE, 'fblrt');
    // sheets on three sides, inside and outside
    wall(m, [2.42, -1.05], [-2.42, -1.05], 0.12, 1.75, sheet);
    for (const s of [-1, 1]) wall(m, [s * 2.42, s > 0 ? -1.05 : 0.95], [s * 2.42, s > 0 ? 0.95 : -1.05], 0.12, 1.75, sheet);
    for (const x of [-2.42, 0, 2.42]) block(m, x, -1.08, 0, 0.06, 0.06, 1.85, IRON);
    for (const s of [-1, 1]) block(m, s * 2.42, 0.95, 0, 0.06, 0.06, 1.85, IRON);
    for (const z of [0.4, 1.6]) {
      block(m, 0, -1.09, z, 4.84, 0.04, 0.04, IRON, 'fbtd');
      for (const s of [-1, 1]) block(m, s * 2.45, -0.05, z, 0.04, 2, 0.04, IRON, 'lrtd');
    }
    [-1.55, 0, 1.55].forEach((x, i) => container(m, x + [0.02, -0.06, 0.05][i], [-0.25, -0.2, -0.3][i], body, i || green ? top : null, true));
    // what did not fit in
    const bag = (x: number, y: number, z: number, k: number, made: Made) => lathe(m, x, y, ([[0.12, 0], [0.24, 0.05], [0.27, 0.15], [0.22, 0.28], [0.1, 0.38], [0.03, 0.42], [0.08, 0.5]] as const).map(([r, h]) => [r * k, z + h * k] as const), 7, made);
    bag(0.82, 0.6, 0.08, 1, RUBBER);
    bag(0.42, 0.72, 0.08, 0.8, ['steel', [0.012, 0.016, 0.035]]);
    bag(-1.45, -0.2, 0.86, 0.95, RUBBER);
    bag(-1.72, -0.32, 0.86, 0.75, ['steel', [0.2, 0.2, 0.2]]);
    block(m, -0.75, 0.6, 0.08, 0.5, 0.36, 0.3, ['slat', [0.3, 0.2, 0.11]]);
  }, (m) => {
    const body: Made = green ? ['steel', [0.025, 0.1, 0.045]] : ZINC;
    wall(m, [2.42, -1.05], [-2.42, -1.05], 0.1, 1.8, ['sheet', [0.95, 0.95, 0.95], 1]);
    for (const s of [-1, 1]) wall(m, [s * 2.42, s > 0 ? -1.05 : 0.95], [s * 2.42, s > 0 ? 0.95 : -1.05], 0.1, 1.8, ['sheet', [0.95, 0.95, 0.95], 1]);
    for (const x of [-1.55, 0, 1.55]) {
      taper(m, x, -0.25, 0.1, 1.15, [1.0, 0.8], [1.26, 1.04], body, 'fblr');
      lid(m, x - 0.6, -0.75, x + 0.6, 0.25, green ? 1.2 : 0.95, green ? body : ['concrete', [0.09, 0.085, 0.08]]);
    }
  }, 35, 170)),
  which: (tone) => (tone < 0.55 ? 0 : 1),
  colour: (tone) => pick<Tone>([[0.03, 0.09, 0.05], [0.1, 0.05, 0.035], [0.24, 0.25, 0.25]], (tone * 5.3) % 1),
};

const board: Kind = {
  models: [model((m) => {
    for (const s of [-1, 1]) block(m, s * 0.68, 0, 0, 0.06, 0.06, 2.15, OWN, 'fblr');
    block(m, 0, 0, 0.95, 1.3, 0.05, 1.05, OWN);
    for (const s of [-1, 1]) face(m, [s * 0.82, s * 0.24, 2.1], [-s * 0.82, s * 0.24, 2.1], [-s * 0.82, 0, 2.26], [s * 0.82, 0, 2.26], OWN);
    // what the house committee has to say
    for (const [x, z, w, h] of [[0.36, 1.5, 0.3, 0.42], [0, 1.46, 0.3, 0.42], [-0.37, 1.53, 0.34, 0.36], [0.3, 1.03, 0.4, 0.34], [-0.2, 1.02, 0.3, 0.4]]) poster(m, [x + w / 2, 0.034], [x - w / 2, 0.034], z, z + h, 1, 0);
  }, null, 30, 90)],
  colour: (tone) => pick<Tone>([[0.015, 0.09, 0.27], [0.03, 0.13, 0.07], [0.14, 0.07, 0.035]], tone),
};
const post: Kind = {
  models: [model((m) => {
    const blue: Made = ['steel', [0.012, 0.075, 0.27]];
    block(m, 0, 0, 0, 0.07, 0.07, 0.95, IRON, 'fblr');
    block(m, 0, 0, 0.92, 0.46, 0.32, 0.55, blue);
    beam(m, [-0.23, 0, 1.44], [0.23, 0, 1.44], 0.32, 0.12, blue);
    wall(m, [0.23, 0.165], [-0.23, 0.165], 1.1, 1.22, WHITE);
    block(m, 0, 0.17, 1.33, 0.3, 0.03, 0.035, IRON);
  }, null, 30, 80)],
};
const hydrant: Kind = {
  models: [model((m) => {
    lathe(m, 0, 0, [[0.15, 0], [0.15, 0.04], [0.09, 0.06], [0.085, 0.5], [0.12, 0.52], [0.12, 0.56], [0.09, 0.66], [0.03, 0.72], [0.03, 0.77], [0, 0.77]], 10, RED, true);
    for (const s of [-1, 1]) tube(m, [[s * 0.07, 0, 0.42], [s * 0.17, 0, 0.42]], 0.045, 7, RED);
    disc(m, [0.17, 0, 0.42], [1, 0, 0], 0.045, 7, IRON);
    disc(m, [-0.17, 0, 0.42], [-1, 0, 0], 0.045, 7, IRON);
  }, null, 30, 70)],
};

/** A boulder of one metre to each side, its foot at -0.3: a ball beaten flat by its neighbours; the river has taken off its edges. */
function boulder(m: Mold, seed: number, fine: boolean): void {
  const g = (1 + Math.sqrt(5)) / 2;
  let ball: Point[] = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  if (fine) {
    const between = new Map<string, number>();
    const half = (a: number, b: number) => {
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      const known = between.get(key);
      if (known !== undefined) return known;
      between.set(key, ball.length);
      return ball.push([0, 1, 2].map((k) => ball[a][k] + ball[b][k]) as Point) - 1;
    };
    faces = faces.flatMap(([a, b, c]) => {
      const [p, q, r] = [half(a, b), half(b, c), half(c, a)];
      return [[a, p, r], [b, q, p], [c, r, q], [p, q, r]];
    });
  }
  const dice = (k: number) => (Math.abs(Math.sin(seed * 91.7 + k * 12.9898)) * 43758.5453) % 1;
  const cuts = Array.from({ length: 9 }, (_, k): [number, number, number, number] => {
    const [up, turn] = [dice(k) * 2 - 1, dice(k + 20) * 2 * Math.PI];
    const flat = Math.sqrt(1 - up * up);
    return [flat * Math.cos(turn), flat * Math.sin(turn), up, 0.66 + 0.26 * dice(k + 40)];
  });
  ball = ball.map((p): Point => {
    const d = Math.hypot(...p);
    const [x, y, z] = p.map((v) => v / d);
    const far = cuts.reduce((r, [a, b, c, h]) => Math.min(r, h / Math.max(x * a + y * b + z * c, 0.05)), 1);
    return [x * far * 1.12, y * far * 0.86, z * far * 0.72 + 0.1];
  });
  const looks: Point[] = ball.map(() => [0, 0, 0]);
  for (const [a, b, c] of faces) {
    const [u, v] = [ball[b].map((w, k) => w - ball[a][k]), ball[c].map((w, k) => w - ball[a][k])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) n.forEach((w, q) => (looks[k][q] += w));
  }
  // half round, half broken: every face keeps something of its own direction
  for (const f of faces) {
    const [u, v] = [ball[f[1]].map((w, k) => w - ball[f[0]][k]), ball[f[2]].map((w, k) => w - ball[f[0]][k])];
    const own = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...own) || 1;
    const [a, b, c] = f.map((k) => {
      const d = Math.hypot(...looks[k]) || 1;
      const n = own.map((w, q) => (0.6 * w) / size + (0.4 * looks[k][q]) / d);
      const long = Math.hypot(...n) || 1;
      const [x, y, z] = ball[k];
      // seen from the side it looks to most
      const [ox, oy, oz] = own.map((w) => Math.abs(w) / size);
      const [r, up] = oz > 0.55 ? [x, y] : ox > oy ? [y + 3, z] : [x + 7, z];
      return m.vertex(x, y, z, n[0] / long, n[1] / long, n[2] / long, r, up, 'granite', [0.95, 0.95, 0.95], 1);
    });
    m.triangle(a, b, c);
  }
}
const rock: Kind = {
  models: [1, 2, 3].map((seed) => model((m) => boulder(m, seed, true), (m) => boulder(m, seed, false), 22, 120)),
  which: (tone) => Math.min(Math.floor(tone * 3), 2),
  colour: (tone) => pick<Tone>([[0.2, 0.192, 0.178], [0.27, 0.258, 0.24], [0.16, 0.156, 0.15], [0.21, 0.155, 0.128], [0.235, 0.226, 0.21], [0.1, 0.102, 0.108]], (tone * 7.3) % 1),
};

export const inYards: Record<string, Kind> = { rock, bench: benches, bin: bins, table: tables, picnic, shelter: arbour, drink, swing: swings, slide: slides, play: plays, fitness, hoop, goal, bikes, recycling, dump, board, post, hydrant };

/** What stands along the roads of Astana: lamps, signals, stops, boards, gates, doors. */
import { SPOT } from '../../../shared/street.ts';
import type { Mold, Point, Tone } from './mold.ts';
import { ball, beam, block, BOARD, CLEAR, CONCRETE, DARK, DIM, disc, face, GRANITE, IRON, lathe, LED, lid, type Made, model, OWN, poster, taper, tube, wall, WHITE, word, wordWide, ZINC } from './models-parts.ts';
import type { Kind } from './things.ts';

const WARM: Made = ['glow', [1, 0.8, 0.55]];
const pick = <T>(list: readonly T[], tone: number): T => list[Math.min(Math.floor(tone * list.length), list.length - 1)];

// ---------------------------------------------------------------- lamps

/** Since 2018 a flat head with diodes hangs on every pole, the old ones too. */
function head(m: Mold, y: number, z: number, fine: boolean): void {
  if (fine) beam(m, [0, y - 0.44, z], [0, y + 0.34, z + 0.03], 0.28, 0.07, DARK);
  else block(m, 0, y - 0.05, z - 0.035, 0.28, 0.78, 0.07, DARK, 'fblrt');
  block(m, 0, y + 0.02, z - 0.06, 0.2, 0.5, 0.03, LED, 'fblrd');
}
/** A cone of zinc on the avenues, a pole of two pipes with a bent arm in the streets. */
const lamp = (tall: number, arm: number) => {
  const bent = tall < 8.5;
  const made: Made = bent ? ['steel', [0.17, 0.18, 0.18]] : ZINC;
  return model((m) => {
    if (bent) tube(m, [[0, 0, 0], [0, 0, 1.1], [0, 0, 1.16], [0, 0, 3.8], [0, 0, 3.88], [0, 0, tall - 0.95]], [0.095, 0.095, 0.076, 0.076, 0.055, 0.052], 8, made);
    else {
      block(m, 0, 0, 0, 0.36, 0.36, 0.035, made, 'fblrt');
      tube(m, [[0, 0, 0.03], [0, 0, tall - 0.3]], [0.1, 0.05], 8, made);
      wall(m, [0.045, 0.099], [-0.045, 0.099], 0.55, 0.9, DARK);
      ball(m, 0, 0, tall - 0.3, 0.055, 6, made);
    }
    tube(m, bent ? [[0, 0, tall - 0.95], [0, 0.07, tall - 0.5], [0, 0.32, tall - 0.15], [0, 0.8, tall - 0.01], [0, arm - 0.4, tall]] : [[0, 0.04, tall - 0.85], [0, 0.35, tall - 0.4], [0, 0.85, tall - 0.08], [0, arm - 0.4, tall]], bent ? 0.038 : 0.03, 6, made);
    head(m, arm, tall, true);
  }, (m) => {
    taper(m, 0, 0, 0, tall - 0.2, bent ? [0.15, 0.15] : [0.18, 0.18], [0.09, 0.09], made, 'fblr');
    beam(m, [0, 0, tall - 0.4], [0, arm - 0.4, tall], 0.06, 0.06, made, false);
    head(m, arm, tall, false);
  }, 60, 420);
};
/** Streets of private houses: a pole with four wires and a small lamp. */
const cottage = (wood: boolean) => {
  const pole: Made = wood ? ['slat', [0.15, 0.125, 0.1]] : ['concrete', [0.42, 0.41, 0.38]];
  const lampAt = (m: Mold) => {
    block(m, 0, 1.2, 6.2, 0.2, 0.42, 0.06, DARK, 'fblrt');
    block(m, 0, 1.22, 6.17, 0.14, 0.3, 0.03, LED, 'fblrd');
  };
  return model((m) => {
    if (wood) {
      tube(m, [[0, 0, 0.5], [0, 0, 6.9]], [0.12, 0.085], 7, pole);
      // it stands on a stub of concrete, tied to it with wire
      block(m, 0, -0.19, 0, 0.19, 0.17, 1.9, CONCRETE, 'fblrt');
      for (const z of [0.8, 1.6]) block(m, 0, -0.09, z, 0.27, 0.4, 0.07, ['steel', [0.1, 0.07, 0.05]], 'fblrt');
    } else taper(m, 0, 0, 0, 7, [0.26, 0.2], [0.165, 0.15], pole);
    beam(m, [0, -0.62, 6.66], [0, 0.62, 6.66], 0.06, 0.06, ['steel', [0.12, 0.1, 0.09]]);
    for (const y of [-0.56, -0.28, 0.28, 0.56]) lathe(m, 0, y, [[0.012, 6.68], [0.042, 6.74], [0.03, 6.8], [0, 6.83]], 5, WHITE);
    tube(m, [[0, 0.08, 5.8], [0, 0.3, 6.1], [0, 0.65, 6.22], [0, 1.02, 6.23]], 0.022, 5, ZINC);
    lampAt(m);
  }, (m) => {
    taper(m, 0, 0, 0, 6.9, [0.24, 0.2], [0.16, 0.15], pole, 'fblr');
    beam(m, [0, -0.62, 6.66], [0, 0.62, 6.66], 0.07, 0.1, ['steel', [0.2, 0.19, 0.18]], false);
    beam(m, [0, 0.05, 6], [0, 1.02, 6.23], 0.05, 0.05, ZINC, false);
    lampAt(m);
  }, 45, 260);
};

const HEIGHTS = [8, 9, 9.5, 10];
const lamps: Kind = {
  models: [...HEIGHTS.map((h) => lamp(h, 1.9)), cottage(false), cottage(true)],
  which: (tone, tall) => (tall < 7.5 ? (tone < 0.6 ? 4 : 5) : Math.max(HEIGHTS.indexOf(tall), 0)),
};

const GREEN: Made = ['steel', [0.012, 0.045, 0.03]];
const parklamps: Kind = {
  models: [
    // three white globes
    model((m) => {
      lathe(m, 0, 0, [[0.17, 0], [0.17, 0.2], [0.12, 0.28], [0.085, 0.75], [0.1, 0.8], [0.055, 0.9], [0.045, 3.2], [0.065, 3.24], [0.03, 3.42]], 8, GREEN, true);
      tube(m, [[-0.42, 0, 3.4], [-0.38, 0, 3.24], [-0.2, 0, 3.18], [0, 0, 3.22], [0.2, 0, 3.18], [0.38, 0, 3.24], [0.42, 0, 3.4]], 0.02, 5, GREEN);
      for (const [x, z] of [[-0.42, 3.6], [0.42, 3.6], [0, 3.72]]) {
        lathe(m, x, 0, [[0.03, z - 0.24], [0.075, z - 0.2], [0.07, z - 0.16]], 6, GREEN, true);
        ball(m, x, 0, z, 0.19, 10, WARM);
      }
    }, (m) => {
      taper(m, 0, 0, 0, 3.4, [0.14, 0.14], [0.08, 0.08], GREEN, 'fblr');
      block(m, 0, 0, 3.2, 0.84, 0.05, 0.05, GREEN, 'fbtd');
      for (const [x, z] of [[-0.42, 3.6], [0.42, 3.6], [0, 3.72]]) lathe(m, x, 0, [[0, z - 0.19], [0.17, z - 0.07], [0.17, z + 0.07], [0, z + 0.19]], 5, WARM);
    }, 35, 240),
    // a lantern
    model((m) => {
      lathe(m, 0, 0, [[0.16, 0], [0.16, 0.12], [0.09, 0.22], [0.075, 0.95], [0.09, 1], [0.05, 1.1], [0.04, 3.3], [0.06, 3.36], [0.12, 3.44]], 8, IRON, true);
      taper(m, 0, 0, 3.44, 3.86, [0.2, 0.2], [0.36, 0.36], WARM, 'fblr');
      for (const s of [-1, 1]) for (const t of [-1, 1]) beam(m, [s * 0.1, t * 0.1, 3.44], [s * 0.18, t * 0.18, 3.86], 0.02, 0.02, IRON, false);
      taper(m, 0, 0, 3.86, 4.06, [0.46, 0.46], [0.08, 0.08], IRON, 'fblrd');
      lathe(m, 0, 0, [[0.03, 4.06], [0.035, 4.1], [0, 4.2]], 5, IRON);
    }, (m) => {
      taper(m, 0, 0, 0, 3.44, [0.15, 0.15], [0.08, 0.08], IRON, 'fblr');
      taper(m, 0, 0, 3.44, 3.86, [0.2, 0.2], [0.36, 0.36], WARM, 'fblr');
      taper(m, 0, 0, 3.86, 4.06, [0.46, 0.46], [0.08, 0.08], IRON, 'fblr');
    }, 35, 240),
    // a plain post with a round lid, as in every park of the last ten years
    model((m) => {
      lathe(m, 0, 0, [[0.14, 0], [0.14, 0.03], [0.06, 0.03], [0.06, 3.62]], 10, DARK, true);
      lathe(m, 0, 0, [[0.055, 3.62], [0.055, 3.86]], 8, LED, true);
      lathe(m, 0, 0, [[0.06, 3.86], [0.3, 3.88], [0.3, 3.95], [0, 3.99]], 14, DARK, true);
      lid(m, -0.18, -0.18, 0.18, 0.18, 3.875, LED, true);
    }, (m) => {
      taper(m, 0, 0, 0, 3.62, [0.11, 0.11], [0.11, 0.11], DARK, 'fblr');
      block(m, 0, 0, 3.62, 0.1, 0.1, 0.24, LED, 'fblr');
      block(m, 0, 0, 3.86, 0.52, 0.52, 0.1, DARK);
    }, 35, 240),
  ],
  which: (tone, a) => Math.floor((a > 0 && a < 1 ? a : tone) * 2.999),
};

/** Ten thousand volts, three wires. */
const pole: Kind = {
  models: [model((m) => {
    taper(m, 0, 0, 0, 8.6, [0.28, 0.22], [0.17, 0.15], ['concrete', [0.42, 0.41, 0.38]]);
    beam(m, [-0.75, 0, 7.9], [0.75, 0, 7.9], 0.07, 0.07, ['steel', [0.12, 0.1, 0.09]]);
    for (const s of [-1, 1]) beam(m, [s * 0.55, 0, 7.88], [s * 0.08, 0, 7.4], 0.04, 0.04, ['steel', [0.12, 0.1, 0.09]], false);
    for (const [x, z] of [[-0.68, 7.94], [0.68, 7.94], [0, 8.62]]) lathe(m, x, 0, [[0.015, z], [0.015, z + 0.08], [0.07, z + 0.1], [0.045, z + 0.18], [0.055, z + 0.21], [0, z + 0.27]], 6, ['steel', [0.2, 0.075, 0.045]]);
    wall(m, [0.08, 0.121], [-0.08, 0.121], 2, 2.22, ['steel', [0.6, 0.4, 0.03]]);
  }, (m) => {
    taper(m, 0, 0, 0, 8.7, [0.28, 0.22], [0.17, 0.15], ['concrete', [0.42, 0.41, 0.38]], 'fblr');
    block(m, 0, 0, 7.86, 1.5, 0.08, 0.1, ['steel', [0.12, 0.1, 0.09]], 'fbtd');
  }, 45, 300)],
};

// ---------------------------------------------------------------- signals

const [STOP_, WAIT, GO]: Tone[] = [[0.9, 0.03, 0.02], [0.95, 0.45, 0.02], [0.03, 0.75, 0.25]];
/** Three lamps for cars around x, z; it looks to +y. What they show follows from lightAt() in traffic.ts. */
function eyes(m: Mold, x: number, y: number, z: number, fine: boolean): void {
  block(m, x, y, z, 0.31, 0.16, 0.92, IRON, fine ? 'fblrtd' : 'fblr');
  [GO, WAIT, STOP_].forEach((tone, i) => {
    const h = z + 0.17 + i * 0.29;
    disc(m, [x, y + 0.085, h], [0, 1, 0], 0.105, fine ? 12 : 6, ['signal', tone, 0]);
    if (!fine) return;
    // a peak against the sun
    const arc = [-1, -0.62, 0, 0.62, 1].map((k) => [Math.sin(k * 1.75) * 0.12, Math.cos(k * 1.75) * 0.12] as const);
    for (let k = 1; k < arc.length; k++) face(m, [x + arc[k - 1][0], y + 0.08, h + arc[k - 1][1]], [x + arc[k][0], y + 0.08, h + arc[k][1]], [x + arc[k][0], y + 0.26, h + arc[k][1] - 0.02], [x + arc[k - 1][0], y + 0.26, h + arc[k - 1][1] - 0.02], IRON);
  });
}
/** Two for people, looking over the road, which lies to +x. */
function walkers(m: Mold, x: number, y: number, z: number, fine: boolean): void {
  block(m, x, y, z, 0.14, 0.28, 0.58, IRON, fine ? 'fblrtd' : 'fblr');
  [GO, STOP_].forEach((tone, i) => disc(m, [x + 0.075, y, z + 0.16 + i * 0.27], [1, 0, 0], 0.1, fine ? 10 : 5, ['signal', tone, 1]));
  if (fine) for (const i of [0, 1]) block(m, x + 0.14, y, z + 0.265 + i * 0.27, 0.16, 0.24, 0.012, IRON, 'fblrtd');
}
const signals: Kind = {
  models: [false, true].map((wide) => model((m) => {
    // over a wide road a second head hangs from an arm
    const tall = wide ? 6.3 : 3.45;
    lathe(m, 0, 0, [[wide ? 0.16 : 0.11, 0], [wide ? 0.16 : 0.11, 0.04], [wide ? 0.105 : 0.057, 0.06], [wide ? 0.075 : 0.057, tall], [0, tall + 0.02]], 8, ZINC, true);
    eyes(m, 0, wide ? 0.17 : 0.14, 2.5, true);
    walkers(m, wide ? 0.16 : 0.13, -0.02, 2.05, true);
    block(m, 0, 0.02, 1.05, 0.12, 0.2, 0.2, ['steel', [0.6, 0.42, 0.03]]);
    if (!wide) return;
    tube(m, [[0, 0, 5.6], [0.35, 0, 5.95], [1.2, 0, 6.05], [5.2, 0, 6.2]], [0.06, 0.055, 0.05, 0.035], 6, ZINC);
    eyes(m, 4.8, 0.12, 5.5, true);
    // the white rim around it
    for (const s of [-1, 1]) wall(m, [4.8 + s * 0.24 + 0.05, 0.1], [4.8 + s * 0.24 - 0.05, 0.1], 5.42, 6.5, WHITE);
    wall(m, [5.09, 0.1], [4.51, 0.1], 6.42, 6.5, WHITE);
    wall(m, [5.09, 0.1], [4.51, 0.1], 5.38, 5.44, WHITE);
  }, (m) => {
    taper(m, 0, 0, 0, wide ? 6.3 : 3.45, wide ? [0.2, 0.2] : [0.11, 0.11], wide ? [0.14, 0.14] : [0.11, 0.11], ZINC, 'fblr');
    eyes(m, 0, wide ? 0.17 : 0.14, 2.5, false);
    walkers(m, wide ? 0.16 : 0.13, -0.02, 2.05, false);
    if (!wide) return;
    beam(m, [0, 0, 5.9], [5.2, 0, 6.2], 0.09, 0.09, ZINC, false);
    eyes(m, 4.8, 0.12, 5.5, false);
  }, 45, 260)),
  which: (_t, _a, street) => (street >= 2 && street < 4 ? 1 : 0),
};

// ---------------------------------------------------------------- stops

const NIGHT: Made = ['steel', [0.012, 0.05, 0.11]];
/** The blue sign with a bus on it, on a pole of its own. */
function busSign(m: Mold, x: number, y: number): void {
  tube(m, [[x, y, 0], [x, y, 2.95]], 0.028, 6, ZINC);
  block(m, x, y + 0.045, 2.2, 0.5, 0.03, 0.72, ['steel', [0.012, 0.07, 0.3]]);
  for (const s of [1, -1]) {
    const at = (a: number, b: number, low: number, high: number, off: number, made: Made) => wall(m, [x + s * b, y + 0.045 + s * (0.015 + off)], [x + s * a, y + 0.045 + s * (0.015 + off)], low, high, made);
    at(-0.19, 0.19, 2.4, 2.8, 0.004, WHITE);
    at(-0.13, 0.13, 2.52, 2.7, 0.008, IRON);
    at(-0.11, 0.09, 2.6, 2.67, 0.012, WHITE);
    for (const k of [-0.07, 0.07]) disc(m, [x + k, y + 0.045 + s * 0.023, 2.52], [0, s, 0], 0.028, 6, IRON);
  }
}
/** A bench of three boards, `long` metres, on two feet. */
function seat(m: Mold, x: number, y: number, long: number): void {
  for (const k of [-0.13, 0, 0.13]) block(m, x, y + k, 0.44, long, 0.115, 0.032, BOARD);
  for (const s of [-1, 1]) {
    block(m, x + s * long * 0.36, y, 0.4, 0.05, 0.36, 0.04, DARK);
    block(m, x + s * long * 0.36, y, 0.06, 0.05, 0.07, 0.35, DARK, 'fblr');
  }
}
const SIGN = 'АЯЛДАМА';
/** The road is before it and the buses come from -x: that side stays clear. */
const stopNew = model((m) => {
  const [w, back, fore] = [2.02, -0.72, 0.42];
  block(m, 0, -0.1, 0, 4.5, 1.8, 0.06, CONCRETE, 'fblrt');
  for (const x of [-w, -w / 3, w / 3, w]) block(m, x, back, 0.06, 0.07, 0.07, 2.36, DARK, 'fblr');
  for (const z of [0.14, 2.18]) block(m, 0, back, z, 2 * w, 0.045, 0.05, DARK, 'fbtd');
  for (const k of [-1, 0, 1]) wall(m, [(k * 2 * w) / 3 + w / 3 - 0.05, back], [(k * 2 * w) / 3 - w / 3 + 0.05, back], 0.2, 2.16, CLEAR);
  // glass on the side of the bus, an advertisement on the other
  block(m, -w, fore, 0.06, 0.07, 0.07, 2.36, DARK, 'fblr');
  for (const z of [0.14, 2.18]) block(m, -w, (back + fore) / 2, z, 0.045, fore - back, 0.05, DARK, 'lrtd');
  wall(m, [-w, fore - 0.05], [-w, back + 0.05], 0.2, 2.16, CLEAR);
  block(m, w, -0.12, 0.3, 0.16, 1.32, 1.96, DARK);
  poster(m, [w + 0.085, -0.7], [w + 0.085, 0.46], 0.4, 2.16, 0, 1);
  poster(m, [w - 0.085, 0.46], [w - 0.085, -0.7], 0.4, 2.16, 0, 1);
  for (const y of [-0.6, 0.36]) block(m, w, y, 0.06, 0.08, 0.08, 0.25, DARK, 'fblr');
  block(m, 0, -0.08, 2.42, 4.6, 1.78, 0.1, DARK);
  block(m, 0, 0.83, 2.36, 4.6, 0.05, 0.24, NIGHT);
  word(m, SIGN, [wordWide(SIGN) * 0.065, 0.86, 2.415], [-1, 0], 0.13, WHITE, 0.17);
  for (const y of [-0.45, 0.35]) block(m, 0, y, 2.4, 3.7, 0.06, 0.02, LED, 'd');
  seat(m, -0.55, -0.42, 2.3);
  poster(m, [1.7, back + 0.045], [0.86, back + 0.045], 0.95, 1.95, 0.5, 0.5);
  wall(m, [0.86, back + 0.035], [1.7, back + 0.035], 0.95, 1.95, DARK);
  busSign(m, 2.85, 0.45);
}, (m) => {
  const [w, back] = [2.02, -0.72];
  wall(m, [w, back], [-w, back], 0.15, 2.3, CLEAR);
  wall(m, [-w, 0.42], [-w, back], 0.15, 2.3, CLEAR);
  for (const x of [-w, w]) block(m, x, back, 0, 0.08, 0.08, 2.42, DARK, 'fblr');
  block(m, w, -0.12, 0.3, 0.16, 1.32, 1.96, DARK, 'lr');
  poster(m, [w + 0.09, -0.7], [w + 0.09, 0.46], 0.4, 2.16, 0, 1);
  poster(m, [w - 0.09, 0.46], [w - 0.09, -0.7], 0.4, 2.16, 0, 1);
  block(m, 0, -0.06, 2.4, 4.6, 1.8, 0.16, NIGHT, 'fblrtd');
  block(m, -0.55, -0.42, 0.42, 2.3, 0.38, 0.05, BOARD, 'ft');
  block(m, 2.85, 0.45, 0, 0.06, 0.06, 2.2, ZINC, 'fb');
  block(m, 2.85, 0.45, 2.2, 0.5, 0.03, 0.72, ['steel', [0.012, 0.07, 0.3]], 'fb');
}, 50, 260);
/** The one before it: bent pipes, a roof of polycarbonate, sheets at the back. */
const stopOld = model((m) => {
  const [w, back] = [1.95, -0.7];
  const arch: [number, number][] = [[back, 0.04], [back, 1.95], [-0.52, 2.28], [-0.1, 2.46], [0.35, 2.46], [0.8, 2.3]];
  block(m, 0, 0, 0, 4.3, 1.7, 0.05, CONCRETE, 'fblrt');
  for (const x of [-w, 0, w]) tube(m, arch.map(([y, z]) => [x, y, z]), 0.032, 6, OWN);
  for (let i = 2; i < arch.length; i++) {
    const [[y0, z0], [y1, z1]] = [arch[i - 1], arch[i]];
    face(m, [-w - 0.12, y0, z0 + 0.04], [w + 0.12, y0, z0 + 0.04], [w + 0.12, y1, z1 + 0.04], [-w - 0.12, y1, z1 + 0.04], ['pane', [0.1, 0.34, 0.55], 1]);
  }
  for (const [y, z] of [arch[1], arch[3], arch[5]]) tube(m, [[-w - 0.12, y, z + 0.01], [w + 0.12, y, z + 0.01]], 0.022, 5, OWN);
  for (const x of [-w / 2, w / 2]) wall(m, [x + w / 2 - 0.05, back], [x - w / 2 + 0.05, back], 0.25, 1.05, ['sheet', [0.95, 0.95, 0.95], 1]);
  for (const x of [-w / 2, w / 2]) wall(m, [x + w / 2 - 0.05, back], [x - w / 2 + 0.05, back], 1.1, 1.9, CLEAR);
  for (const z of [0.22, 1.05]) block(m, 0, back, z, 2 * w, 0.04, 0.04, OWN, 'fbtd');
  seat(m, 0, -0.4, 2.8);
  busSign(m, 2.6, 0.5);
}, (m) => {
  const [w, back] = [1.95, -0.7];
  for (const x of [-w, w]) block(m, x, back, 0, 0.07, 0.07, 2, OWN, 'fblr');
  wall(m, [w, back], [-w, back], 0.25, 1.05, OWN);
  wall(m, [w, back], [-w, back], 1.1, 1.9, CLEAR);
  face(m, [-w, back, 1.98], [w, back, 1.98], [w, 0.1, 2.5], [-w, 0.1, 2.5], ['pane', [0.1, 0.34, 0.55], 1]);
  face(m, [-w, 0.1, 2.5], [w, 0.1, 2.5], [w, 0.8, 2.34], [-w, 0.8, 2.34], ['pane', [0.1, 0.34, 0.55], 1]);
  block(m, 0, -0.4, 0.42, 2.8, 0.36, 0.05, BOARD, 'ft');
  block(m, 2.6, 0.5, 0, 0.06, 0.06, 2.2, ZINC, 'fb');
  block(m, 2.6, 0.5, 2.2, 0.5, 0.03, 0.72, ['steel', [0.012, 0.07, 0.3]], 'fb');
}, 50, 260);
const stops: Kind = {
  models: [stopNew, stopOld, model((m) => busSign(m, 0, 0), (m) => {
    block(m, 0, 0, 0, 0.06, 0.06, 2.2, ZINC, 'fb');
    block(m, 0, 0.04, 2.2, 0.5, 0.03, 0.72, ['steel', [0.012, 0.07, 0.3]], 'fb');
  }, 40, 180)],
  which: (tone, alone) => (alone === 1 ? 2 : tone < 0.62 ? 0 : 1),
  colour: (tone) => pick<Tone>([[0.02, 0.1, 0.24], [0.03, 0.14, 0.09], [0.3, 0.31, 0.32]], (tone * 7.3) % 1),
};

// ---------------------------------------------------------------- boards

const billboards: Kind = {
  models: [
    // three metres by six on one leg; most of it hangs over the lawn, not over the road, which lies to +x
    model((m) => {
      const [x0, x1, low, high] = [-4.3, 1.7, 4.4, 7.4];
      const mid = (x0 + x1) / 2;
      block(m, 0, 0, 0, 1.5, 1.5, 0.22, CONCRETE, 'fblrt');
      lathe(m, 0, 0, [[0.3, 0.22], [0.3, 0.27], [0.19, 0.29], [0.17, 4.6]], 10, DARK, true);
      block(m, mid, 0, 4.18, 6, 0.24, 0.2, DARK);
      block(m, mid, 0, low - 0.1, 6.24, 0.36, high - low + 0.2, DARK);
      poster(m, [x1, 0.185], [x0, 0.185], low, high, 0, 0.7);
      poster(m, [x0, -0.185], [x1, -0.185], low, high, 0, 0.7);
      for (const s of [1, -1]) for (const x of [x0 + 1, mid, x1 - 1]) {
        beam(m, [x, s * 0.18, high + 0.08], [x, s * 0.95, high + 0.2], 0.03, 0.03, DARK, false);
        block(m, x, s * 1, high + 0.15, 0.36, 0.14, 0.08, DARK);
      }
    }, (m) => {
      const [x0, x1, low, high] = [-4.3, 1.7, 4.4, 7.4];
      taper(m, 0, 0, 0, 4.4, [0.38, 0.38], [0.32, 0.32], DARK, 'fblr');
      block(m, (x0 + x1) / 2, 0, low - 0.1, 6.24, 0.36, high - low + 0.2, DARK);
      poster(m, [x1, 0.2], [x0, 0.2], low, high, 0, 0.7);
      poster(m, [x0, -0.2], [x1, -0.2], low, high, 0, 0.7);
    }, 70, 500),
    // a lit box at the height of people
    model((m) => {
      block(m, 0, 0, 0, 1, 0.5, 0.06, CONCRETE, 'fblrt');
      block(m, 0, 0, 0.06, 0.62, 0.14, 0.6, DARK, 'fblr');
      block(m, 0, 0, 0.66, 1.38, 0.2, 1.98, DARK);
      for (const s of [1, -1]) poster(m, [s * 0.6, s * 0.105], [-s * 0.6, s * 0.105], 0.75, 2.55, 0, 1);
      block(m, 0, 0, 2.64, 1.3, 0.12, 0.05, ZINC);
    }, null, 60, 160),
  ],
  which: (tone) => (tone < 0.55 ? 0 : 1),
};

const cloth = (m: Mold, x: number, z: number, wide: number, tall: number, nx: number, nz: number) => {
  const at = (i: number, j: number) => m.vertex(x + (wide * i) / nx, 0, z + (tall * j) / nz, 0, -1, 0, (2 * i) / nx, j / nz, 'flag', [1, 1, 1], 0);
  const rows = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => at(i, j)));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    m.triangle(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1]);
    m.triangle(rows[j][i], rows[j + 1][i + 1], rows[j + 1][i]);
  }
};
const flags: Kind = {
  models: [model((m) => {
    lathe(m, 0, 0, [[0.3, 0], [0.3, 0.3], [0.09, 0.32], [0.085, 0.6]], 12, GRANITE, true);
    tube(m, [[0, 0, 0.3], [0, 0, 8.6]], [0.055, 0.032], 8, WHITE);
    ball(m, 0, 0, 8.68, 0.085, 8, ['steel', [0.62, 0.4, 0.06]]);
    cloth(m, 0.04, 6.9, 3, 1.5, 14, 4);
  }, (m) => {
    taper(m, 0, 0, 0, 8.7, [0.11, 0.11], [0.07, 0.07], WHITE, 'fblr');
    cloth(m, 0.04, 6.9, 3, 1.5, 8, 1);
  }, 60, 500)],
};

// ---------------------------------------------------------------- gates and doors

const GATES: Tone[] = [[0.018, 0.018, 0.02], [0.014, 0.05, 0.032], [0.06, 0.03, 0.022], [0.1, 0.105, 0.11], [0.018, 0.018, 0.02]];
/** Two wings, 3 m together, to be stretched. */
const wings = (sheet: boolean) => model((m) => {
  const top = sheet ? 2 : 1.75;
  for (const s of [-1, 1]) {
    block(m, s * 1.45, 0, 0, 0.1, 0.1, top + 0.18, OWN, 'fblrt');
    const [a, b] = [s * 0.02, s * 1.37];
    for (const x of [a + s * 0.025, b - s * 0.025]) block(m, x, 0, 0.12, 0.05, 0.05, top - 0.12, OWN, 'fblrt');
    for (const z of [0.12, top - 0.05, ...(sheet ? [] : [0.95])]) block(m, (a + b) / 2, 0, z, Math.abs(b - a), 0.045, 0.05, OWN, 'fbtd');
    if (sheet) wall(m, [Math.max(a, b), 0.03], [Math.min(a, b), 0.03], 0.16, top - 0.02, ['sheet', [0.95, 0.95, 0.95], 1]);
    else wall(m, [Math.max(a, b), 0], [Math.min(a, b), 0], 0.15, top + 0.12, ['bars', [0.95, 0.95, 0.95], 1]);
    beam(m, [a, -0.03, 0.2], [b, -0.03, top - 0.1], 0.04, 0.03, OWN, false);
  }
  block(m, 0.05, 0.05, 0.95, 0.1, 0.03, 0.16, IRON);
}, (m) => {
  const top = sheet ? 2 : 1.75;
  for (const s of [-1, 1]) block(m, s * 1.45, 0, 0, 0.1, 0.1, top + 0.18, OWN, 'fblr');
  if (sheet) wall(m, [1.4, 0], [-1.4, 0], 0.14, top, ['sheet', [0.95, 0.95, 0.95], 1]);
  else {
    wall(m, [1.4, 0], [-1.4, 0], 0.15, top + 0.12, ['bars', [0.95, 0.95, 0.95], 1]);
    for (const z of [0.14, 0.95, top - 0.05]) wall(m, [1.4, 0.01], [-1.4, 0.01], z, z + 0.05, OWN);
  }
}, 40, 160);
/** The same wings swung open: they stand along the edges of the road. */
const LEAF = 2.6;
const apart = (sheet: boolean) => model((m) => {
  const top = sheet ? 2 : 1.75;
  for (const s of [-1, 1]) {
    const x = s * 1.45;
    block(m, x, 0, 0, 0.1, 0.1, top + 0.18, OWN, 'fblrt');
    for (const y of [0.09, LEAF - 0.025]) block(m, x, y, 0.12, 0.05, 0.05, top - 0.12, OWN, 'fblrt');
    for (const z of [0.12, top - 0.05, ...(sheet ? [] : [0.95])]) block(m, x, (0.07 + LEAF) / 2, z, 0.045, LEAF - 0.07, 0.05, OWN, 'lrtd');
    if (sheet) wall(m, [x + s * 0.03, 0.07], [x + s * 0.03, LEAF], 0.16, top - 0.02, ['sheet', [0.95, 0.95, 0.95], 1]);
    else wall(m, [x, 0.07], [x, LEAF], 0.15, top + 0.12, ['bars', [0.95, 0.95, 0.95], 1]);
    beam(m, [x - s * 0.03, 0.1, 0.2], [x - s * 0.03, LEAF - 0.02, top - 0.1], 0.03, 0.04, OWN, false);
  }
}, (m) => {
  const top = sheet ? 2 : 1.75;
  for (const s of [-1, 1]) {
    const x = s * 1.45;
    block(m, x, 0, 0, 0.1, 0.1, top + 0.18, OWN, 'fblr');
    wall(m, [x, 0.05], [x, LEAF], 0.14, sheet ? top : top + 0.12, [sheet ? 'sheet' : 'bars', [0.95, 0.95, 0.95], 1]);
    if (!sheet) for (const z of [0.14, 0.95, top - 0.05]) wall(m, [x + 0.01, 0.05], [x + 0.01, LEAF], z, z + 0.05, OWN);
  }
}, 40, 160);
const gates: Kind = {
  models: [wings(false), wings(true), model((m) => {
    // a wicket
    for (const s of [-1, 1]) block(m, s * 0.56, 0, 0, 0.08, 0.08, 2.05, OWN, 'fblrt');
    for (const x of [-0.46, 0.46]) block(m, x, 0, 0.12, 0.04, 0.04, 1.75, OWN, 'fblrt');
    for (const z of [0.12, 0.95, 1.83]) block(m, 0, 0, z, 0.92, 0.04, 0.045, OWN, 'fbtd');
    wall(m, [0.44, 0], [-0.44, 0], 0.15, 1.85, ['bars', [0.95, 0.95, 0.95], 1]);
    block(m, -0.4, 0.04, 0.95, 0.1, 0.05, 0.2, IRON);
    block(m, 0, 0, 2.05, 1.2, 0.06, 0.06, OWN);
  }, null, 40, 110), apart(false), apart(true)],
  which: (tone, wide, open) => (wide < 1.7 ? 2 : ((tone * 5.3) % 1 < 0.7 ? 0 : 1) + (open ? 3 : 0)),
  stretch: (_t, wide) => [wide >= 1.7 ? Math.min(wide, 9) : 3, 3],
  colour: (tone) => pick(GATES, tone),
};

const BOOMS = [3, 4.5, 6];
/** How steep a raised boom stands: it never gets upright. */
const RAISED = 1.33;
const barriers: Kind = {
  models: [false, true].flatMap((up) => BOOMS.map((long) => model((m) => {
    const x = -long / 2;
    const at = (d: number): Point => [x + d * Math.cos(RAISED), 0.2, 0.93 + d * Math.sin(RAISED)];
    block(m, x, 0, 0, 0.5, 0.42, 0.06, CONCRETE, 'fblrt');
    block(m, x, 0, 0.06, 0.34, 0.3, 0.98, OWN);
    block(m, x, 0, 1.04, 0.38, 0.34, 0.05, DARK);
    wall(m, [x + 0.12, 0.155], [x - 0.12, 0.155], 0.3, 0.7, DARK);
    ball(m, x, 0, 1.15, 0.06, 6, ['glow', [1, 0.45, 0.05]], 1.2);
    // red and white by half metres
    for (let k = 0; k * 0.5 < long - 0.1; k++) {
      const made: Made = k % 2 ? WHITE : ['steel', [0.5, 0.02, 0.02]];
      if (up) beam(m, at(0.1 + k * 0.5), at(0.6 + k * 0.5), 0.045, 0.1, made, false);
      else block(m, x + 0.35 + k * 0.5, 0.2, 0.88, 0.5, 0.045, 0.1, made, 'fbtd');
    }
    block(m, x - 0.05, 0.2, 0.84, 0.3, 0.06, 0.18, DARK);
    block(m, long / 2 + 0.1, 0.2, 0, 0.07, 0.07, 0.86, OWN, 'fblr');
    for (const s of [-1, 1]) wall(m, [long / 2 + 0.1 + s * 0.1, 0.2], [long / 2 + 0.1 - s * 0.1, 0.2], 0.84, 0.9, DARK);
  }, (m) => {
    const x = -long / 2;
    const made: Made = ['steel', [0.6, 0.28, 0.27]];
    block(m, x, 0, 0, 0.34, 0.3, 1.1, OWN, 'fblrt');
    if (up) beam(m, [x, 0.2, 0.93], [x + long * Math.cos(RAISED), 0.2, 0.93 + long * Math.sin(RAISED)], 0.05, 0.1, made, false);
    else block(m, 0.1, 0.2, 0.88, long, 0.05, 0.1, made, 'fbtd');
  }, 35, 130))),
  which: (_t, wide, up) => (wide > 5.2 ? 2 : wide > 3.7 || wide <= 0 ? 1 : 0) + (up ? 3 : 0),
  colour: (tone) => pick<Tone>([[0.55, 0.3, 0.02], [0.62, 0.62, 0.6], [0.5, 0.12, 0.02], [0.09, 0.095, 0.1]], tone),
};

const bollards: Kind = {
  models: [
    model((m) => {
      lathe(m, 0, 0, [[0.09, 0], [0.09, 0.015], [0.055, 0.015], [0.055, 0.72], [0.045, 0.76], [0, 0.77]], 10, DARK, true);
      lathe(m, 0, 0, [[0.0565, 0.56], [0.0565, 0.64]], 10, WHITE, true);
    }, null, 60, 90),
    // half a ball of concrete, painted white once
    model((m) => lathe(m, 0, 0, [[0.27, 0], [0.27, 0.05], [0.25, 0.15], [0.19, 0.25], [0.1, 0.31], [0, 0.33]], 12, CONCRETE), null, 60, 90),
  ],
  which: (tone) => (tone < 0.6 ? 0 : 1),
};

/** Along a ski run: how hard it is, green, blue, red or black; looking down, the poles on the right have an orange top. */
const HARD: Tone[] = [[0.5, 0.16, 0.01], [0.012, 0.16, 0.045], [0.008, 0.07, 0.34], [0.46, 0.014, 0.012], [0.012, 0.012, 0.014]];
const ORANGE: Made = ['steel', [0.72, 0.17, 0.008]];
const markers: Kind = {
  models: [false, true].flatMap((sign) => [false, true].map((right) => model((m) => {
    tube(m, [[0, 0, -0.1], [0, 0, right ? 1.62 : 1.95]], 0.024, 7, OWN);
    if (right) tube(m, [[0, 0, 1.6], [0, 0, 1.96]], 0.027, 7, ORANGE);
    ball(m, 0, 0, 1.96, 0.028, 6, right ? ORANGE : OWN);
    if (!sign) return;
    for (const s of [-1, 1]) {
      disc(m, [0, s * 0.031, 1.34], [0, s, 0], 0.21, 18, WHITE);
      disc(m, [0, s * 0.035, 1.34], [0, s, 0], 0.18, 18, OWN);
    }
  }, (m) => {
    block(m, 0, 0, 0, 0.055, 0.055, right ? 1.6 : 1.97, OWN, 'fblr');
    if (right) block(m, 0, 0, 1.6, 0.06, 0.06, 0.37, ORANGE, 'fblr');
    if (sign) block(m, 0, 0, 1.17, 0.34, 0.05, 0.34, OWN, 'fb');
  }, 26, 260))),
  which: (tone, _hard, side) => (tone < 0.2 ? 2 : 0) + (side > 0 ? 1 : 0),
  colour: (_t, hard) => HARD[hard] ?? HARD[0],
};

const STEP = 0.15;
/** What is left of the window that was here goes behind a frame of tiles or painted sheet. */
function portal(m: Mold, h: number, roof: boolean, fine: boolean): void {
  const made: Made = roof ? ['steel', [0.42, 0.41, 0.39], 0.3] : ['polish', [0.3, 0.285, 0.265]];
  for (const s of [-1, 1]) block(m, s * 1.13, 0.08, 0, 0.3, 0.16, h + 2.55, made, fine ? 'flr' : 'f');
  block(m, 0, 0.09, h + 2.55, 2.6, 0.18, 0.57, made, fine ? 'flrtd' : 'flr');
}
/** A door of glass, so many steps over the pavement. */
const shopdoor = (steps: number, roof: boolean) => model((m) => {
  const h = steps * STEP;
  portal(m, h, roof, true);
  if (steps) block(m, 0, 0.6, 0, 2.5, 1.2, h, GRANITE, 'flrt');
  for (let i = 1; i < steps; i++) block(m, 0, 1.2 + 0.3 * (i - 0.5), 0, 2.5, 0.3, h - STEP * i, GRANITE, 'flrt');
  wall(m, [0.9, 0.05], [-0.9, 0.05], h, h + 2.5, DIM);
  for (const x of [-0.93, 0.93]) block(m, x, 0.05, h, 0.09, 0.12, 2.55, OWN, 'flrt');
  for (const z of [h + 2.05, h + 2.46]) block(m, 0, 0.05, z, 1.8, 0.1, 0.09, OWN, 'ftd');
  for (const s of [-1, 1]) {
    block(m, s * 0.035, 0.055, h, 0.06, 0.08, 2.05, OWN, 'flr');
    block(m, s * 0.85, 0.055, h, 0.07, 0.08, 2.05, OWN, 'flr');
    block(m, s * 0.45, 0.055, h, 0.85, 0.08, 0.16, OWN, 'ft');
    tube(m, [[s * 0.11, 0.1, h + 0.8], [s * 0.11, 0.15, h + 0.84], [s * 0.11, 0.15, h + 1.36], [s * 0.11, 0.1, h + 1.4]], 0.014, 5, ZINC);
    if (steps < 2) continue;
    // a rail down the steps
    const x = s * 1.17;
    const end = 1.2 + 0.3 * (steps - 1);
    tube(m, [[x, 0.2, h + 0.9], [x, 1.15, h + 0.9], [x, end, 0.95 + STEP]], 0.02, 6, ZINC);
    tube(m, [[x, 0.2, h + 0.5], [x, 1.15, h + 0.5], [x, end, 0.55 + STEP]], 0.013, 5, ZINC);
    for (const [y, z] of [[0.2, h], [1.15, h], [end, STEP]]) tube(m, [[x, y, z], [x, y, z + 0.9]], 0.018, 5, ZINC);
  }
  if (!roof) return;
  block(m, 0, 0.65, h + 2.7, 2.6, 1.3, 0.12, OWN);
  lid(m, -0.9, 0.35, 0.9, 0.5, h + 2.695, LED, true);
}, (m) => {
  const h = steps * STEP;
  portal(m, h, roof, false);
  if (steps) block(m, 0, 0.6, 0, 2.5, 1.2, h, GRANITE, 'flrt');
  if (steps > 1) block(m, 0, 1.2 + 0.15 * (steps - 1), 0, 2.5, 0.3 * (steps - 1), h * 0.5, GRANITE, 'flrt');
  wall(m, [0.9, 0.05], [-0.9, 0.05], h, h + 2.5, DIM);
  for (const x of [-0.93, 0, 0.93]) wall(m, [x + 0.05, 0.1], [x - 0.05, 0.1], h, h + 2.55, OWN);
  wall(m, [0.93, 0.1], [-0.93, 0.1], h + 2.05, h + 2.14, OWN);
  if (roof) block(m, 0, 0.65, h + 2.7, 2.6, 1.3, 0.12, OWN);
}, 35, 150);
const FRAMES: Tone[] = [[0.68, 0.68, 0.67], [0.05, 0.052, 0.058], [0.3, 0.31, 0.32], [0.09, 0.05, 0.032]];
/** A door of steel into some cellar or boiler house. */
const irondoor = (steps: number) => model((m) => {
  const foot = steps * STEP;
  if (steps) block(m, 0, 0.45, 0, 1.6, 0.9, foot, CONCRETE, 'flrt');
  for (let i = 1; i < steps; i++) block(m, 0, 0.9 + 0.3 * (i - 0.5), 0, 1.3, 0.3, foot - STEP * i, CONCRETE, 'flrt');
  // plaster around it, a frame of angle iron, a gap all round the leaf
  const [mend, frame]: Made[] = [['concrete', [0.5, 0.485, 0.45]], ['steel', [0.6, 0.6, 0.6], 1]];
  for (const s of [-1, 1]) {
    block(m, s * 0.62, 0.015, foot, 0.1, 0.03, 2.19, mend, 'flr');
    block(m, s * 0.535, 0.045, foot, 0.07, 0.09, 2.19, frame, 'flr');
  }
  block(m, 0, 0.015, foot + 2.19, 1.34, 0.03, 0.1, mend, 'flrt');
  block(m, 0, 0.045, foot + 2.12, 1, 0.09, 0.07, frame, 'fd');
  wall(m, [0.5, 0.012], [-0.5, 0.012], foot, foot + 2.12, IRON);
  block(m, 0, 0.035, foot + 0.015, 0.976, 0.05, 2.093, OWN, 'flrt');
  // the box with buttons one rings with
  block(m, -0.3, 0.07, foot + 1.32, 0.11, 0.025, 0.2, ZINC, 'flrtd');
  wall(m, [-0.262, 0.085], [-0.338, 0.085], foot + 1.35, foot + 1.44, DARK);
  for (const [z, h] of [[foot + 0.17, 0.72], [foot + 1.62, 0.32]]) {
    wall(m, [0.36, 0.064], [-0.36, 0.064], z, z + h, ['steel', [0.72, 0.72, 0.72], 1]);
    block(m, 0, 0.065, z + h, 0.74, 0.02, 0.02, OWN, 'ftd');
    block(m, 0, 0.065, z, 0.74, 0.02, 0.02, OWN, 'ftd');
  }
  tube(m, [[-0.4, 0.06, foot + 1.03], [-0.4, 0.11, foot + 1.03], [-0.28, 0.11, foot + 1.03]], 0.013, 5, ZINC);
  face(m, [0.78, 0.78, foot + 2.42], [-0.78, 0.78, foot + 2.42], [-0.78, 0, foot + 2.72], [0.78, 0, foot + 2.72], ['sheet', [0.95, 0.95, 0.95], 1]);
  for (const s of [-1, 1]) beam(m, [s * 0.72, 0, foot + 2.15], [s * 0.72, 0.72, foot + 2.42], 0.03, 0.03, IRON, false);
  block(m, 0, 0.08, foot + 2.31, 0.2, 0.1, 0.07, WARM);
}, null, 40, 110);
/** more steps than this nobody builds without a ramp; the map does not know the ground that well */
const STEPS = 6;
const doors: Kind = {
  models: [...Array.from({ length: STEPS + 1 }, (_, n) => shopdoor(n, n % 2 === 1)), ...Array.from({ length: STEPS + 1 }, (_, n) => irondoor(n))],
  which: (_t, high, spot) => Math.min(Math.round(high / STEP), STEPS) + (spot === SPOT.door ? STEPS + 1 : 0),
  colour: (tone, _a, spot) => (spot === SPOT.door ? pick<Tone>([[0.09, 0.05, 0.032], [0.1, 0.105, 0.11], [0.05, 0.09, 0.075], [0.2, 0.2, 0.2]], tone) : pick(FRAMES, (tone * 5.7) % 1)),
};

export const alongRoads: Record<string, Kind> = { lamp: lamps, parklamp: parklamps, pole, signals, stop: stops, billboard: billboards, flag: flags, gate: gates, barrier: barriers, bollard: bollards, marker: markers, door: doors };

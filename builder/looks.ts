/**
 * From where one looks at an apple: past it at what its note is about.
 *   node builder/looks.ts          adds what is missing in content/looks.json
 *   node builder/looks.ts again    looks again where a tree is in the way
 *   node builder/looks.ts all      everything anew
 * The street around every note is built as in the browser. The eye stands on free ground, nothing is between
 * it and the apple, and behind the apple there is a landmark or at least a long view.
 * What a person knows better is changed in content/looks.json by hand.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { project } from '../shared/projection.ts';
import { THING } from '../web/src/street/block.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { spot } from '../web/src/street/walk.ts';
import { blockAt, marks } from '../tests/streets.ts';

const content = join(import.meta.dirname, '../content');
const RAD = Math.PI / 180;
/** degrees from north to where the eye is, metres to it, metres over the ground */
export type Look = [from: number, far: number, high: number];

const blocks = new Map<string, ReturnType<typeof blockAt>>();
const block = (x: number, y: number) => {
  const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
  let b = blocks.get(key);
  if (!b) blocks.set(key, (b = blockAt(x, y)));
  return b;
};
const at = (b: ReturnType<typeof blockAt>, side: number, x: number, y: number) => Math.min(Math.floor(((y - b.y) / BLOCK) * side), side - 1) * side + Math.min(Math.floor(((x - b.x) / BLOCK) * side), side - 1);
/** The walls of a landmark are known to its model only. */
const free = (x: number, y: number) => {
  const b = block(x, y);
  let least = b.solid[at(b, Math.sqrt(b.solid.length), x, y)] / 64;
  for (const m of marks) if (m.height > 5) least = Math.min(least, Math.max(Math.hypot(m.x - x, m.y - y) - m.radius * 0.62, 0));
  return least;
};
const road = (x: number, y: number) => {
  const b = block(x, y);
  return b.near[4 * at(b, Math.sqrt(b.near.length / 4), x, y)] > 127;
};
/** Metres that one sees in a direction before a wall or a trunk. */
function view(x: number, y: number, heading: number, far: number): number {
  const [s, c] = [Math.sin(heading * RAD), Math.cos(heading * RAD)];
  let d = 0;
  for (let left = free(x, y); d < far && left > 0.12; left = free(x + s * d, y + c * d)) d += Math.max(left * 0.8, 0.3);
  return Math.min(d, far);
}
const turned = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** Trees that have branches as low as an eye: a spruce, and the ones in yards. Metres around the trunk. */
const LOW: Record<number, number> = { 4: 2.9, 5: 2.5 };
/** One of them hides the apple from an eye that goes a little to both sides, see watch.ts. */
const hides = (x: number, y: number, from: number, far: number) => [-14, 0, 14].some((sway) => hidden(x, y, (from + sway) * RAD, far));
function hidden(x: number, y: number, from: number, far: number): boolean {
  const [dx, dy] = [Math.sin(from), Math.cos(from)];
  const [ex, ey] = [x + dx * far, y + dy * far];
  for (const [bx, by] of new Set([[x, y], [ex, ey], [x - 4, y - 4], [x + 4, y + 4], [ex - 4, ey - 4], [ex + 4, ey + 4]])) {
    const trees = block(bx, by).things.tree ?? [];
    for (let k = 0; k < trees.length; k += THING) {
      const wide = (LOW[trees[k + 6]] ?? 0) * trees[k + 4];
      const [px, py] = [trees[k] - x, trees[k + 1] - y];
      const along = px * dx + py * dy;
      // one behind the apple is a good background
      if (wide && ((along > 0.3 && along < far && Math.abs(px * dy - py * dx) < wide * 0.8) || Math.hypot(trees[k] - ex, trees[k + 1] - ey) < wide + 0.6)) return true;
    }
  }
  return false;
}

export function lookAt(x0: number, y0: number): Look {
  const { x, y } = spot(free, x0, y0, 0.9, 1.1, 30);
  let best: Look = [0, 7, 2.4];
  let most = -Infinity;
  for (let from = 0; from < 360; from += 10) {
    const heading = (from + 180) % 360;
    for (const far of [5.4, 6.8, 8.4]) {
      const [ex, ey] = [x + Math.sin(from * RAD) * far, y + Math.cos(from * RAD) * far];
      if (free(ex, ey) < 0.7 || view(ex, ey, heading, far) < far || hides(x, y, from, far)) continue;
      const open = view(x, y, heading, 70);
      let score = 0.9 * Math.sqrt(open / 70) + 0.25 * Math.sqrt((view(x, y, heading - 16, 40) + view(x, y, heading + 16, 40)) / 80);
      for (const m of marks) {
        const d = Math.hypot(m.x - x, m.y - y);
        const off = Math.abs(turned(heading, Math.atan2(m.x - x, m.y - y) / RAD));
        if (d > 420 || d < m.radius * 0.7 || off > 32) continue;
        // trees and houses may hide its foot, a tower looks over them
        const seen = open > Math.min(d - m.radius, 60) - 6 || m.height > 60;
        if (seen) score += 1.6 * (1 - d / 520) * Math.cos(off * RAD * 1.6);
      }
      if (road(ex, ey)) score -= 0.2;
      score -= Math.abs(far - 6.8) * 0.03;
      if (score > most) [most, best] = [score, [from, far, 2.3]];
    }
  }
  return best;
}

if (import.meta.main) {
  const file = join(content, 'looks.json');
  const looks: Record<string, Look> = existsSync(file) && process.argv[2] !== 'all' ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const notes = JSON.parse(readFileSync(join(content, 'notes.json'), 'utf8')) as { id: string; lat: number; lon: number }[];
  let n = 0;
  for (const { id, lat, lon } of notes) {
    if (looks[id] && process.argv[2] !== 'again') continue;
    blocks.clear();
    const [x0, y0] = project(lon, lat);
    if (looks[id]) {
      const { x, y } = spot(free, x0, y0, 0.9, 1.1, 30);
      const [from, far] = looks[id];
      if (!hides(x, y, from, far)) continue;
    }
    const was = JSON.stringify(looks[id]);
    looks[id] = lookAt(x0, y0);
    console.log(id, was, JSON.stringify(looks[id]));
    n++;
  }
  writeFileSync(file, `{\n${notes.map(({ id }) => `  "${id}": ${JSON.stringify(looks[id])}`).join(',\n')}\n}\n`);
  console.log(`${n} new looks of ${notes.length}`);
}

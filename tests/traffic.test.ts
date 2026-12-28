import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WAY } from '../shared/street.ts';
import { Crowd } from '../web/src/street/crowd.ts';
import { THING } from '../web/src/street/block.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { type Car, choose, CYCLE, green, lightAt, Traffic } from '../web/src/street/traffic.ts';
import { modelOf, VEHICLES } from '../web/src/street/vehicles.ts';
import { blockAt, finite, luck, netOf } from './streets.ts';

const STEP = 1 / 30;
/** A crossing on the left bank, three streets north of Baiterek: lights, two wide streets, houses around it. */
const [X, Y] = [1045, 1489];

function streets(seed: number): Traffic {
  const t = new Traffic({ most: 70, near: 200, far: 330 }, luck(seed));
  t.add('0_0', netOf('0_0'));
  return t;
}

/** Two cars seen from above, each a little smaller than it is. */
function touch(a: Car, b: Car): boolean {
  const box = (c: Car) => {
    const long = Math.hypot(c.x - c.bx, c.y - c.by) || 1;
    return { x: (c.x + c.bx) / 2, y: (c.y + c.by) / 2, u: [(c.x - c.bx) / long, (c.y - c.by) / long], l: c.kind.length / 2 - 0.15, w: c.kind.wide / 2 - 0.12 };
  };
  const [p, q] = [box(a), box(b)];
  for (const { u } of [p, q]) {
    for (const axis of [u, [-u[1], u[0]]]) {
      const reach = (r: typeof p) => r.l * Math.abs(r.u[0] * axis[0] + r.u[1] * axis[1]) + r.w * Math.abs(r.u[0] * axis[1] - r.u[1] * axis[0]);
      if (Math.abs((p.x - q.x) * axis[0] + (p.y - q.y) * axis[1]) > reach(p) + reach(q)) return false;
    }
  }
  return true;
}

test('a minute at a crossing: cars drive, wait and do not run into each other', () => {
  const t = streets(3);
  let [seconds, overlaps, moving, jumps] = [0, 0, 0, 0];
  for (let i = 0; i < 60 / STEP; i++) {
    const before = new Map(t.cars.map((c) => [c, [c.x, c.y]]));
    t.step(STEP, i * STEP, X, Y, 1, null);
    for (const c of t.cars) {
      const was = before.get(c);
      if (was && Math.hypot(c.x - was[0], c.y - was[1]) > 1.6) jumps++;
    }
    if (i % 30) continue;
    assert.ok(finite(t.cars.flatMap((c) => [c.x, c.y, c.bx, c.by, c.v])), `${i * STEP} s`);
    seconds += t.cars.length;
    moving += t.cars.filter((c) => c.v > 0.5).length;
    t.cars.forEach((a, k) => t.cars.slice(k + 1).forEach((b) => (overlaps += Number(Math.hypot(a.x - b.x, a.y - b.y) < 16 && touch(a, b)))));
  }
  assert.ok(t.cars.length > 25, `${t.cars.length} cars`);
  assert.ok(moving > 0.35 * seconds, `${moving} of ${seconds} move`);
  assert.ok(overlaps < 0.012 * seconds, `${overlaps} overlaps in ${seconds} seconds of driving`);
  assert.ok(jumps < 4, `${jumps} jumps`);
});

test('a car stops for somebody who stands on the road', () => {
  const t = streets(5);
  for (let i = 0; i < 300; i++) t.step(STEP, i * STEP, X, Y, 1, null);
  // somebody steps out in front of the fastest one
  const car = t.cars.filter((c) => c.v > 4).sort((a, b) => b.v - a.v)[0];
  const [dx, dy] = [car.dx, car.dy];
  const visitor = { x: car.x + dx * 26, y: car.y + dy * 26, vx: 0, vy: 0, long: 0.25, half: 0.25 };
  let least = Infinity;
  for (let i = 300; i < 600; i++) {
    t.step(STEP, i * STEP, X, Y, 1, visitor);
    for (const c of t.cars) if (c.v > 0.5) least = Math.min(least, Math.hypot((c.x + c.bx) / 2 - visitor.x, (c.y + c.by) / 2 - visitor.y) - c.kind.length / 2);
  }
  assert.ok(least > -0.4, `${least.toFixed(2)} m`);
});

test('a green light is green for one street only, and every street gets its turn', () => {
  const [north, east] = [lightAt(X, Y, 0), lightAt(X, Y, Math.PI / 2)];
  const seen = [0, 0];
  for (let t = 0; t < CYCLE; t += 0.25) {
    const [a, b] = [green(north, t), green(east, t)];
    assert.ok(!(a && b), `both at ${t}`);
    seen[0] += Number(a);
    seen[1] += Number(b);
  }
  assert.ok(seen.every((n) => n * 0.25 > 20), String(seen));
  // the two sides of one street agree
  assert.deepEqual(lightAt(X, Y, Math.PI), north);
});

test('buses keep to the avenues, couriers and trolleybuses off the road', () => {
  const [yard, avenue] = [WAY.service, WAY.primary].map((way) => new Set(Array.from({ length: 2000 }, (_, i) => choose(i / 2000, way))));
  for (const v of yard) assert.ok(v.length <= 7 && v.wide > 0.7, v.name);
  assert.ok([...avenue].some((v) => v.name === 'bus'));
  for (const v of avenue) assert.ok(v.name !== 'trolleybus' && v.wide > 0.7, v.name);
});

test('people walk along the pavements and never far from them', () => {
  const crowd = new Crowd({ most: 40, near: 30, far: 110 }, 0, luck(11));
  const paths: number[][] = [];
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const block = blockAt(X + i * BLOCK, Y + j * BLOCK);
      crowd.add(`${i}_${j}`, block.walks, block.things.stop ?? new Float32Array(), block.things.bench ?? new Float32Array(), THING);
      for (const w of block.walks) for (let k = 2; k < w.length; k += 2) paths.push([w[k - 2], w[k - 1], w[k], w[k + 1]]);
    }
  }
  assert.ok(paths.length > 30);
  const off = (x: number, y: number) =>
    Math.min(...paths.map(([ax, ay, bx, by]) => {
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0), 1);
      return Math.hypot(x - ax - dx * t, y - ay - dy * t);
    }));
  let walked = 0;
  for (let i = 0; i < 20 / STEP; i++) {
    crowd.step(STEP, X, Y, 1);
    walked += crowd.people.reduce((sum, p) => sum + p.now * STEP, 0);
  }
  assert.ok(crowd.people.length > 20, `${crowd.people.length} people`);
  assert.ok(walked > 300, `${walked.toFixed(0)} m`);
  assert.ok(finite(crowd.list.subarray(0, crowd.count * 8)));
  for (const p of crowd.people) assert.ok(off(p.x, p.y) < 3.2, `${off(p.x, p.y).toFixed(1)} m from the pavement`);
});

test('cars that drive keep clear of cars that are parked', () => {
  // a quarter of flats with cars along the kerbs
  const [x, y] = [632, 441];
  const parked: Car[] = [];
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const cars = blockAt(x + i * BLOCK, y + j * BLOCK).things.car ?? [];
      for (let k = 0; k < cars.length; k += THING) {
        const [cx, cy, , turn, , , , sort] = cars.subarray(k, k + THING);
        const kind = VEHICLES[modelOf(sort)];
        const [dx, dy] = [Math.sin(turn) / 2, Math.cos(turn) / 2];
        parked.push({ x: cx + dx, y: cy + dy, bx: cx - dx, by: cy - dy, kind } as Car);
      }
    }
  }
  assert.ok(parked.length > 60, `${parked.length} parked cars`);
  const t = streets(9);
  const drove = new Set<number>();
  const hit = new Set<number>();
  for (let i = 0; i < 40 / STEP; i++) {
    t.step(STEP, i * STEP, x, y, 1, null);
    if (i % 15) continue;
    for (const c of t.cars) {
      if (Math.abs(c.x - x) > 2 * BLOCK || Math.abs(c.y - y) > 2 * BLOCK) continue;
      drove.add(c.no);
      if (parked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 9 && touch(c, p))) hit.add(c.no);
    }
  }
  assert.ok(drove.size > 25, `${drove.size} cars drove`);
  assert.ok(hit.size <= 0.03 * drove.size, `${hit.size} of ${drove.size} drove into a parked one`);
});

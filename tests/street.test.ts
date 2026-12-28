import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPOT, STREET_TILE, WAY } from '../shared/street.ts';
import { groundAt } from '../web/src/city/ground.ts';
import { ROOF_STEP, ROOFS, THING } from '../web/src/street/block.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { inFace, inSight, type Sight, sightsNear, sightsOf } from '../web/src/street/sights.ts';
import { blockAt, finite, ground, index, json, marks, planOf } from './streets.ts';

/** Corners of the city that have little in common: squares, avenues, yards, private houses, a boulevard, a river, open fields. */
const PLACES: Record<string, [number, number]> = {
  'the square of Khan Shatyr': [-1600, 400],
  'Kabanbay Batyr avenue': [-1210, -900],
  'the boulevard': [-700, -5],
  'the old centre': [-660, 4110],
  'yards of the right bank': [3000, 4500],
  'private houses': [5200, 5200],
  'the bank of the Ishim': [-260, 3260],
  'the Botanical Garden': [-969, -2462],
  'the edge of the map': [-9000, 8000],
};
const stops = (json('notes.json').stops as { x: number; y: number; heading: number; clear?: [number, number] }[]).map(({ x, y, heading, clear }) => ({ x, y, heading, clear }));
const sights: Sight[] = sightsOf(marks, stops);
const blocks = Object.entries(PLACES).map(([name, [x, y]]) => {
  const x0 = Math.floor(x / BLOCK) * BLOCK;
  const y0 = Math.floor(y / BLOCK) * BLOCK;
  return { name, x0, y0, block: blockAt(x, y, sightsNear(sights, x0, y0, BLOCK)) };
});
/** a channel of the ground at a point: the road is over 127 in the first one, the third one is 0 at a wall and 255 six metres away from it */
const read = (map: Uint8Array, channel: number, x: number, y: number) => {
  const size = Math.sqrt(map.length / 4);
  return map[(Math.min(Math.max(Math.floor((y / BLOCK) * size), 0), size - 1) * size + Math.min(Math.max(Math.floor((x / BLOCK) * size), 0), size - 1)) * 4 + channel];
};

test('every tile of the streets that the index knows can be read', () => {
  assert.ok(index.streets.length > 350);
  let roads = 0;
  for (const key of index.streets.filter((_, i) => i % 9 === 0)) {
    const [tx, ty] = key.split('_').map(Number);
    const plan = planOf(tx, ty);
    roads += plan.roads.length;
    for (const r of plan.roads) {
      assert.ok((r.half > 0 || r.way >= WAY.fence) && r.half < 30 && r.x.length > 1 && finite(r.x) && finite(r.y), `${key}: road ${r.no}`);
      assert.ok(r.street <= plan.streets.length);
    }
    for (const t of plan.things) assert.ok(t.x >= plan.x - 1 && t.x <= plan.x + STREET_TILE + 1 && t.y >= plan.y - 1 && t.y <= plan.y + STREET_TILE + 1, `${key}: a thing outside`);
  }
  assert.ok(roads > 4000, `${roads}`);
});

test('streets have names in three languages', () => {
  const { roads, streets } = planOf(0, 0);
  const one = streets.findIndex((s) => /Сарайшык/.test(s.ru));
  assert.ok(one >= 0 && /Сарайшық/.test(streets[one].kk) && /Saraishy/.test(streets[one].en), JSON.stringify(streets));
  assert.ok(roads.some((r) => r.street === one + 1 && r.way <= WAY.street));
});

for (const { name, x0, y0, block } of blocks) {
  test(`${name}: a block is whole`, () => {
    assert.ok(finite(block.ground) && finite(block.plates) && finite(block.flocks));
    for (const [kind, list] of Object.entries(block.things)) {
      assert.equal(list.length % THING, 0, kind);
      for (let i = 0; i < list.length; i += THING) {
        for (let k = 0; k < THING; k++) assert.ok(Number.isFinite(list[i + k]), `${kind} ${i / THING}: ${Array.from(list.subarray(i, i + THING))}`);
        const [x, y] = [list[i] - x0, list[i + 1] - y0];
        assert.ok(x > -6 && x < BLOCK + 6 && y > -6 && y < BLOCK + 6, `${kind} stands outside: ${x}, ${y}`);
      }
    }
    // the mesh of the ground lies on the ground of the map
    const z = groundAt(ground, x0 + BLOCK / 2, y0 + BLOCK / 2);
    assert.ok(Math.abs(block.z - z) < 40, `${block.z} against ${z}`);
  });

  test(`${name}: trees stand neither on the road nor in a wall nor in the way`, () => {
    const trees = Object.entries(block.things).filter(([kind]) => /^(tree|elm|oak|poplar|birch|spruce|fir|maple|apple|linden|ash)/.test(kind));
    let [road, wall] = [0, 0];
    for (const [, list] of trees) {
      for (let i = 0; i < list.length; i += THING) {
        const [x, y] = [list[i] - x0, list[i + 1] - y0];
        if (x < 0 || y < 0 || x >= BLOCK || y >= BLOCK) continue;
        if (read(block.near, 0, x, y) > 150) road++;
        if (read(block.near, 2, x, y) < 20) wall++;
        assert.ok(!inSight(sights, x0 + x, y0 + y), `a tree at ${x0 + x}, ${y0 + y}`);
      }
    }
    assert.equal(road, 0, 'on the road');
    assert.equal(wall, 0, 'in a wall');
  });
}

test('the same block is built twice the same way', () => {
  const [x, y] = PLACES['the boulevard'];
  const [a, b] = [blockAt(x, y), blockAt(x, y)];
  assert.deepEqual(a.near, b.near);
  assert.deepEqual(Object.keys(a.things), Object.keys(b.things));
  for (const kind of Object.keys(a.things)) assert.deepEqual(a.things[kind], b.things[kind], kind);
});

test('roofs are known to those who fly', () => {
  const { block } = blocks.find((b) => b.name === 'yards of the right bank')!;
  assert.equal(block.roofs.length, ROOFS * ROOFS);
  assert.ok(Math.max(...block.roofs) * ROOF_STEP > 5, `${Math.max(...block.roofs) * ROOF_STEP} m`);
});

test('pigeons sit where people walk, a few flocks to a square', () => {
  const { block } = blocks.find((b) => b.name === 'the old centre')!;
  assert.ok(block.flocks.length > 0 && block.flocks.length % 4 === 0);
  for (let i = 0; i < block.flocks.length; i += 4) assert.ok(block.flocks[i + 2] > 0.5 && Math.abs(block.flocks[i + 3]) < 60);
});

test('nobody looks at a landmark through a tree', () => {
  for (const s of sights) assert.ok(s.long > 0 && Math.abs(Math.hypot(s.dx, s.dy) - 1) < 1e-6);
  assert.ok(sights.length >= marks.length);
  const palace = marks.find((m) => m.id === 'peace_palace')!;
  assert.ok(inSight(sights, (2200 * 9 + palace.x) / 10, (-650 * 9 + palace.y) / 10));
  assert.equal(inSight(sights, 6000, 5000), false);
  assert.ok(planOf(0, 0).things.some((t) => t.spot === SPOT.tree));
});

test('nobody parks a car before the eyes of whoever comes to see something', () => {
  for (const { x, y } of stops) {
    const [x0, y0] = [Math.floor(x / BLOCK) * BLOCK, Math.floor(y / BLOCK) * BLOCK];
    const near = sightsNear(sights, x0, y0, BLOCK);
    const cars = blockAt(x, y, near).things.car ?? [];
    for (let k = 0; k < cars.length; k += THING) assert.ok(!inFace(near, cars[k], cars[k + 1]), `a car at ${cars[k]}, ${cars[k + 1]}`);
  }
});

test('nobody can walk into the Ishim', () => {
  const block = blockAt(-330, 3330);
  const n = Math.sqrt(block.solid.length);
  let wet = 0;
  for (let o = 0; o < n * n; o++) {
    // 191 = the edge of the water
    if (block.kind[4 * o + 2] < 215) continue;
    wet++;
    assert.equal(block.solid[o], 0);
  }
  const share = wet / (n * n);
  assert.ok(share > 0.03 && share < 0.95, `${share} of the block`);
});

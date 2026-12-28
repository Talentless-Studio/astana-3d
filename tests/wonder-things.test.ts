import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedBufferGeometry, type Mesh, PerspectiveCamera, RawShaderMaterial, Scene } from 'three';
import type { City } from '../web/src/city/city.ts';
import { THING } from '../web/src/street/block.ts';
import { type Solid, STUFF } from '../web/src/street/mold.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { Trail } from '../web/src/street/trail.ts';
import { Treats } from '../web/src/street/treats.ts';
import { lifted, PROPS, ishim, SWIM, WONDER_KINDS } from '../web/src/street/wonder-things.ts';
import { blockAt } from './streets.ts';

const NAMES = Object.keys(PROPS) as (keyof typeof PROPS)[];
const SPOT = { x: -500, y: 900, z: 350, turn: 1.2 };
const triangles = (s: Solid) => s.index.length / 3;
const span = (solids: Solid[], axis: number) => {
  const all = solids.flatMap((s) => [...s.place].filter((_, i) => i % 3 === axis));
  return [Math.min(...all), Math.max(...all)];
};

test('every model builds, without a number that is none and without a corner that is not there', () => {
  for (const [name, { models }] of Object.entries(WONDER_KINDS)) {
    for (const s of models.flatMap((m) => [m.near, ...(m.far ? [m.far] : [])])) {
      const n = s.place.length / 3;
      assert.ok(n > 0 && s.index.length > 0, name);
      assert.deepEqual([s.face.length, s.run.length, s.tone.length], [4 * n, 2 * n, 4 * n], name);
      assert.ok([...s.place, ...s.run].every(Number.isFinite), name);
      assert.ok(s.index.every((i) => i < n), name);
    }
  }
});

test('they cost what they may', () => {
  for (const name of NAMES) {
    const parts = Object.entries(PROPS[name](SPOT, 1, 8, 0)).map(([kind, row]) => [WONDER_KINDS[kind].models[0], row.length / THING] as const);
    const near = parts.reduce((n, [m, many]) => n + triangles(m.near) * many, 0);
    const far = parts.reduce((n, [m, many]) => n + triangles(m.far ?? m.near) * many, 0);
    assert.ok(near <= (name === 'tram' ? 9000 : 5000), `${name}: ${near} close by`);
    assert.ok(far <= 900, `${name}: ${far} from afar`);
  }
});

test('they are as large as they should be', () => {
  const solid = (kind: string) => WONDER_KINDS[kind].models.map((m) => m.near);
  const wide = (kind: string, axis: number) => { const [a, b] = span(solid(kind), axis); return b - a; };
  assert.ok(Math.abs(wide('tram', 1) - 15.3) < 0.4 && wide('tram', 0) < 2.9);
  assert.ok(Math.abs(wide('saucer', 0) - 14) < 0.1);
  const [, high] = span(solid('monster'), 2);
  assert.ok(high > 2.9 && high < 3.6);
});

test('at any second every part has a place', () => {
  for (const name of NAMES) {
    for (let t = 0; t < 200; t += 0.37) {
      for (const [kind, row] of Object.entries(PROPS[name](SPOT, t, t * 3, (t / 200) % 1, Math.min(t / 100, 1)))) {
        assert.ok(kind in WONDER_KINDS, kind);
        assert.equal(row.length % THING, 0, kind);
        assert.ok(row.every(Number.isFinite), `${kind} at ${t}`);
      }
    }
  }
});

test('what the saucer lifts stays in its light, over the ground and under the hatch', () => {
  for (let t = 0; t < 100; t += 0.5) {
    const { x, y, z } = lifted(SPOT, t);
    assert.ok(Math.hypot(x - SPOT.x, y - SPOT.y) < 1.5 && z > SPOT.z + 2.5 && z < SPOT.z + 11);
  }
});

/** The water that is drawn at a place, metres over the sea; NaN = none. */
const lake = new Map<string, { x: number; y: number; z: number; water: number[][] }>();
function waterAt(x: number, y: number): number {
  const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
  let b = lake.get(key);
  if (!b) {
    const { still: { place, face, index }, ...at } = blockAt(x, y);
    const water: number[][] = [];
    for (let i = 0; i < index.length; i += 3) if (face[4 * index[i] + 3] === STUFF.indexOf('water')) water.push([...index.slice(i, i + 3)].flatMap((k) => [...place.slice(3 * k, 3 * k + 3)]));
    lake.set(key, (b = { x: at.x, y: at.y, z: at.z, water }));
  }
  const [px, py] = [x - b.x, y - b.y];
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of b.water) {
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    const [u, v] = [((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d, ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d];
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return b.z + az + u * (bz - az) + v * (cz - az);
  }
  return NaN;
}

test('the beast swims on the water of the Ishim, and far enough from its shores', () => {
  const trail = new Trail(SWIM, true);
  for (let s = 0; s < trail.long; s += 6) {
    const { x, y, turn } = trail.at(s);
    for (const [ahead, aside] of [[0, 0], [-9, 0], [3, 4], [3, -4], [-9, 4], [-9, -4], [15, 0]]) {
      const [px, py] = [x + Math.sin(turn) * ahead + Math.cos(turn) * aside, y + Math.cos(turn) * ahead - Math.sin(turn) * aside];
      const off = ishim(px, py) - waterAt(px, py);
      assert.ok(Math.abs(off) < 0.09, `${off} m at ${Math.round(px)}, ${Math.round(py)}`);
    }
  }
});

const GROUND = 800;
function sky() {
  const scene = new Scene();
  const city = { scene, calm: false, height: () => GROUND, uniforms: { uPixel: { value: 0.001 } }, material: () => new RawShaderMaterial() } as unknown as City;
  const camera = new PerspectiveCamera();
  camera.position.set(-300, 900, GROUND + 1.7);
  const treats = new Treats(city, {}, 6000);
  const step = (seconds: number, then = () => {}) => { for (let t = 0; t < seconds; t += 1 / 60) { treats.update(camera, 1 / 60); then(); } };
  const seen = () => (scene.children as Mesh[]).filter((m) => m.visible);
  return { treats, step, seen };
}

test('baursaks fall by the hundred, and every one of them is gone in the end', () => {
  const { treats, step, seen } = sky();
  assert.equal(treats.busy, false);
  treats.baursaks(8);
  step(7);
  const many = seen().reduce((n, m) => n + (m.geometry as InstancedBufferGeometry).instanceCount, 0) / 2;
  assert.ok(many > 250 && many <= 750, `${many}`);
  step(13);
  assert.equal(treats.busy, false);
  assert.equal(seen().length, 0);
});

test('shells burst high enough, and never more than two in a second', () => {
  const { treats, step, seen } = sky();
  const bursts: number[] = [];
  let now = 0;
  treats.onBurst = (x, y, z) => {
    bursts.push(now);
    assert.ok(z - GROUND >= 120 && z - GROUND <= 165 && Math.hypot(x - 50, y - 60) < 80);
  };
  // the last ones of one show are still in the air when the next one begins
  for (let k = 0; k < 12; k++) {
    treats.salute(50, 60, 20);
    step(20, () => (now += 1 / 60));
  }
  step(12, () => (now += 1 / 60));
  assert.ok(bursts.length > 180, `${bursts.length}`);
  bursts.forEach((t, i) => assert.ok(!bursts[i + 2] || bursts[i + 2] - t > 1, `at ${t}`));
  assert.equal(treats.busy, false);
  assert.equal(seen().length, 0);
});

test('whoever leaves takes no treat along', () => {
  const { treats, step, seen } = sky();
  treats.baursaks(30);
  treats.salute(0, 0, 30);
  step(4);
  assert.equal(seen().length, 6);
  treats.clear();
  assert.equal(treats.busy, false);
  assert.equal(seen().length, 0);
  step(1);
  assert.equal(seen().length, 0);
});

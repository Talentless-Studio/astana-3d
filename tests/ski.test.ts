import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawnAt, groundAt, groundMesh, meshOver } from '../web/src/city/ground.ts';
import type { Hands } from '../web/src/street/hands.ts';
import { Ski, type Slope } from '../web/src/street/ski.ts';
import { ground } from './streets.ts';

const STEP = 1 / 60;

function skier(slope: Partial<Slope>, ...keys: string[]) {
  const held = new Set(keys);
  const hands = { keys: held, stick: { x: 0, y: 0 }, zoom: 1, busy: true, has: (...codes: string[]) => codes.some((c) => held.has(c)), look: () => ({ x: 0, y: 0 }) } as unknown as Hands;
  // a plain slope that falls to the north, one metre in four
  const ski = new Ski(hands, { height: (_x, y) => -y / 4, room: () => 4, snow: () => 'firm', ...slope }, true);
  ski.start({ x: 0, y: 0, heading: 0 });
  const go = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) ski.step(STEP);
    return ski;
  };
  return { ski, keys: held, go };
}

test('nobody slides away before the first push, then the mountain pulls', () => {
  const { ski, keys, go } = skier({});
  assert.equal(go(3).speed, 0);
  keys.add('KeyW');
  go(1);
  keys.clear();
  const first = ski.speed;
  assert.ok(first > 2, `${first}`);
  assert.ok(go(8).speed > 9, `${ski.speed}`);
  keys.add('KeyW');
  assert.ok(go(60).speed > 15 && ski.speed < 34, `${ski.speed * 3.6} km/h in a crouch`);
  assert.ok(ski.at.y > 400 && Math.abs(ski.at.x) < 0.01);
});

test('a plough stops, and so does a turn across the slope', () => {
  const { ski, keys, go } = skier({}, 'KeyW');
  go(12);
  keys.clear();
  keys.add('KeyS');
  const from = ski.at.y;
  go(12);
  assert.equal(ski.speed, 0);
  assert.ok(ski.at.y - from < 90, `${ski.at.y - from} m`);
  keys.clear();
  assert.equal(go(3).speed, 0, 'slides away again by itself');

  const bend = skier({}, 'KeyW');
  bend.go(8);
  const fast = bend.ski.speed;
  bend.keys.clear();
  bend.keys.add('KeyD');
  for (let t = 0; t < 6 && bend.ski.heading < 100; t += STEP) bend.ski.step(STEP);
  bend.keys.clear();
  assert.ok(bend.go(6).speed < fast * 0.6, `${bend.ski.speed} after ${fast}`);
});

test('a tree is stronger, and where there is no snow nobody slides', () => {
  let hit = 0;
  const { ski, go } = skier({ room: (x, y) => Math.min(Math.max(Math.hypot(x - 0.1, y - 60) - 0.2, 0), 4) }, 'KeyW');
  ski.onHit = (v) => (hit = Math.max(hit, v));
  for (let t = 0; t < 20 && !hit; t += STEP) ski.step(STEP);
  assert.ok(hit > 5 && ski.at.y < 60 && ski.at.y > 58, `${hit} m/s at ${ski.at.y}`);
  assert.equal(ski.speed, 0);
  go(0.5);
  assert.ok(ski.at.y < 60);

  const bare = skier({ snow: () => 'none' }, 'KeyW');
  bare.go(2);
  bare.keys.clear();
  assert.equal(bare.go(4).speed, 0);
});

test('the ground of the map knows how far it is from the real one', () => {
  const mesh = groundMesh(ground, () => 6);
  const over = meshOver(ground, mesh);
  // at its own corners it is as high as the ground, but for the rounding to half a metre
  for (let v = 0; v < mesh.vertices.length; v += 4) assert.ok(Math.abs(over[mesh.vertices[v + 1] * ground.size + mesh.vertices[v]]) <= 26);
  let most = 0;
  for (const o of over) most = Math.max(most, Math.abs(o));
  assert.ok(most > 200 && most < 1500, `${most} cm`);
  const known = { ...ground, over };
  const [i, j] = [700, 420];
  const [x, y] = [ground.west + i * ground.step, ground.south + j * ground.step];
  assert.ok(Math.abs(drawnAt(known, x, y) - groundAt(ground, x, y) - over[j * ground.size + i] / 100) < 0.02);
  assert.equal(drawnAt(ground, x, y), groundAt(ground, x, y));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundData } from '../web/src/city/ground.ts';
import { MARK_STEP, type MarkMesh } from '../web/src/city/marks.ts';
import { Drive } from '../web/src/street/drive.ts';
import { feetOf, floorOf, icyAt, roomOf } from '../web/src/street/feet.ts';
import type { Hands } from '../web/src/street/hands.ts';
import { Ride } from '../web/src/street/lifts.ts';
import type { Car } from '../web/src/street/traffic.ts';
import { clearest, spot, turned, Walk } from '../web/src/street/walk.ts';
import { ground } from './streets.ts';

const STEP = 1 / 60;
/** Fingers on some keys. */
function hands(...keys: string[]) {
  const held = new Set(keys);
  return { keys: held, stick: { x: 0, y: 0 }, zoom: 1, busy: true, has: (...codes: string[]) => codes.some((c) => held.has(c)), look: () => ({ x: 0, y: 0 }) } as unknown as Hands;
}
/** An open field with a long wall ten metres to the north. */
const field = { height: () => 0, room: (_x: number, y: number) => Math.min(Math.max(10 - y, 0), 4) };
const flat: GroundData = { ...ground, z: new Float32Array(ground.z.length) };

test('a visitor walks, runs and stops at a wall', () => {
  const go = (keys: string[], seconds: number) => {
    const w = new Walk(hands(...keys), field, true);
    w.at = { x: 0, y: 0, heading: 90, pitch: 0 };
    for (let t = 0; t < seconds; t += STEP) w.step(STEP);
    return w.at;
  };
  const [walked, ran] = [go(['KeyW'], 10).x, go(['KeyW', 'ShiftLeft'], 10).x];
  assert.ok(walked > 12 && walked < 45, `${walked} m`);
  assert.ok(ran > walked * 1.5, `${ran} m`);
  // the wall is to the left of somebody who looks east
  const at = go(['KeyA'], 20);
  assert.ok(at.y > 8 && at.y < 10, `${at.y}`);
});

test('a car picks up speed, keeps to its limit, brakes and does not drive through walls', () => {
  const drive = new Drive(hands('KeyW'), { height: () => 0, room: () => 4 }, () => [], true);
  drive.start({ x: 0, y: 0, heading: 0 });
  let after = 0;
  for (let t = 0; t < 40; t += STEP) {
    drive.step(STEP);
    if (!after && drive.speed > 13.9) after = t;
  }
  assert.ok(after > 2 && after < 8, `${after} s to 50 km/h`);
  assert.ok(drive.speed > 20 && drive.speed < 27, `${drive.speed * 3.6} km/h`);
  assert.ok(Math.abs(drive.at.x) < 0.01 && drive.at.y > 400);

  const wall = new Drive(hands('KeyW'), { height: () => 0, room: (_x, y) => Math.min(Math.max(60 - y, 0), 4) }, () => [], true);
  wall.start({ x: 0, y: 0, heading: 0 });
  let hit = 0;
  wall.onHit = (v) => (hit = Math.max(hit, v));
  for (let t = 0; t < 10; t += STEP) wall.step(STEP);
  assert.ok(wall.at.y + wall.kind.length / 2 < 60.4, `${wall.at.y}`);
  assert.ok(hit > 5);
});

test('a kick scooter is no racing car, and nobody is offered a trolleybus', () => {
  const drive = new Drive(hands('KeyW'), { height: () => 0, room: () => 4 }, () => [], true);
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    drive.change();
    seen.add(drive.kind.name);
    drive.start({ x: 0, y: 0, heading: 0 });
    for (let t = 0; t < 25; t += STEP) drive.step(STEP);
    if (drive.kind.wide < 0.7) assert.ok(drive.speed < 8, `${drive.kind.name}: ${drive.speed}`);
    if (drive.kind.length > 7) assert.ok(drive.speed < 19, `${drive.kind.name}: ${drive.speed}`);
    if (i > 18) break;
  }
  assert.ok(seen.size > 10 && !seen.has('trolleybus'), [...seen].join(' '));
});

test('two cars touch and do not melt into each other', () => {
  const drive = new Drive(hands('KeyW'), { height: () => 0, room: () => 4 }, () => [parked], true);
  const parked = { x: 0.2, y: 32, bx: 0.2, by: 28, kind: drive.kind } as unknown as Car;
  drive.start({ x: 0, y: 0, heading: 0 });
  for (let t = 0; t < 4; t += STEP) {
    drive.step(STEP);
    const gap = 30 - drive.at.y;
    if (Math.abs(drive.at.x) < 0.8) assert.ok(gap > drive.kind.length * 0.8, `${gap} m at ${t} s`);
  }
});

test('there is a free place next to every place', () => {
  // everything within three metres is a wall
  const at = spot((x, y) => Math.max(Math.hypot(x, y) - 3, 0), 0, 0, 0.6, 2);
  assert.ok(Math.hypot(at.x, at.y) > 3.5 && Math.hypot(at.x, at.y) < 12);
});

test('nobody comes out of the metro with the nose to a wall', () => {
  // a wall two metres to the south, a yard that is open to the west
  const yard = (x: number, y: number) => Math.min(Math.max(Math.min(y + 2, 9 - y, 7 - x), 0), 4);
  assert.ok(Math.abs(turned(270, clearest(yard, 0, 0, 180))) < 40, `${clearest(yard, 0, 0, 180)}`);
  // and where nothing is in the way they look where they wanted to
  assert.equal(clearest(() => 4, 0, 0, 200), 200);
});

test('stairs lead up, walls stop, and there is ice where the ice is', () => {
  const spots: number[] = [];
  const index: number[] = [];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, slot = 0) => {
    const at = spots.length / 4;
    for (const z of [z0, z1]) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) spots.push(...[x, y, z].map((v) => Math.round(v / MARK_STEP)), slot);
    for (const [a, b, c, d] of [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) index.push(at + a, at + b, at + c, at + a, at + c, at + d);
  };
  // ten steps of 0.3 m to the north, a terrace, a wall on it, and a block without stairs
  for (let i = 0; i < 10; i++) box(-6, -12 + i, -1, 6, -11 + i, 0.3 * (i + 1));
  box(-14, -2, -1, 14, 14, 3);
  box(-8, 6, 3, 8, 7, 9);
  box(16, -20, -1, 20, -16, 3);
  const mesh = { slots: [{ name: 'stone' }], spot: Int16Array.from(spots), normal: new Int8Array(spots.length), uv: new Uint8Array(spots.length / 2), index: Uint32Array.from(index) } as unknown as MarkMesh;
  const feet = feetOf(mesh, 0, 0, 24, flat);
  assert.ok(Math.abs(floorOf(feet, 0, 0) - 3) < 0.05, `${floorOf(feet, 0, 0)}`);
  assert.ok(Math.abs(floorOf(feet, 0, -6.5) - 1.8) < 0.31, `${floorOf(feet, 0, -6.5)}`);
  assert.ok(roomOf(feet, 0, 0) > 1);
  assert.ok(roomOf(feet, 0, 6.5) < 0.05, 'a wall');
  assert.ok(roomOf(feet, 18, -18) < 0.05, 'nobody climbs a block of three metres');
  assert.equal(icyAt(feet, 0, 0), false);
});

test('who turns back before the cable cars are loaded gets home', () => {
  assert.doesNotThrow(() => new Ride(hands(), () => null, () => 0, true).leave());
});

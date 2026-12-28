/** Whoever walks about in the city: they do it here as well, in the real streets, with nobody to draw them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PerspectiveCamera } from 'three';
import { groundAt } from '../web/src/city/ground.ts';
import { suits, type Written } from '../web/src/eggs.ts';
import { ROOFS, ROOF_STEP } from '../web/src/street/block.ts';
import type { Hands } from '../web/src/street/hands.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { Pacer, Trail } from '../web/src/street/trail.ts';
import type { Treats } from '../web/src/street/treats.ts';
import { type Ground, type Sight, Watch } from '../web/src/street/watch.ts';
import { type Actor, engage, type Eye, type Land } from '../web/src/street/wonders.ts';
import { blockAt, ground, json } from './streets.ts';

const { wonders } = json('notes.json') as Written;

// ------------------------------------------------------------ the city

const kept = new Map<string, ReturnType<typeof blockAt>>();
function block(x: number, y: number) {
  const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
  let b = kept.get(key);
  if (!b) kept.set(key, (b = blockAt(x, y)));
  return b;
}
const texel = (v: number, n: number) => Math.min(Math.floor((v / BLOCK) * n), n - 1);
const land: Land = {
  height: (x, y) => groundAt(ground, x, y),
  room: (x, y) => {
    const b = block(x, y);
    const n = Math.sqrt(b.solid.length);
    return b.solid[texel(y - b.y, n) * n + texel(x - b.x, n)] / 64;
  },
  roof: (x, y) => {
    const b = block(x, y);
    return b.roofs[texel(y - b.y, ROOFS) * ROOFS + texel(x - b.x, ROOFS)] * ROOF_STEP;
  },
};

const fed: string[] = [];
const treats = { baursaks: () => void fed.push('baursaks'), salute: () => void fed.push('salute') } as unknown as Treats;
const cast = () => engage(wonders, land, null, () => treats);
const nobody: Eye = { x: 1e6, y: 1e6, z: 0, turn: 0 };
const eyeAt = (x: number, y: number, turn = 0): Eye => ({ x, y, z: land.height(x, y) + 1.7, turn });
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** `each` sees them after every picture; pictures come thirty times a second. */
function live(a: Actor, seconds: number, eye: Eye, each: (t: number) => void = () => {}, shown = false): void {
  for (let t = 0; t < seconds; t += 1 / 30) {
    a.step?.(1 / 30, eye, shown);
    each(t);
  }
}

// ------------------------------------------------------------ lines

test('a line knows where one is on it, and who stands beside it', () => {
  const line = new Trail([0, 0, 0, 100, 100, 100]);
  assert.equal(line.long, 200);
  assert.deepEqual(line.at(50), { x: 0, y: 50, turn: 0 });
  assert.ok(Math.abs(line.at(150).turn - Math.PI / 2) < 1e-9);
  assert.equal(line.at(50, 3).x, 3, 'to the right');
  assert.deepEqual([line.at(-9).y, line.at(999).x], [0, 100], 'it ends');
  assert.deepEqual(line.beside(40, 110), { s: 140, far: 10 });
  const ring = new Trail([0, 0, 0, 10, 10, 10, 10, 0], true);
  assert.equal(ring.long, 40);
  assert.deepEqual([ring.at(45).y, ring.at(-5).x], [5, 5], 'it does not');
});

test('whoever paces up and down turns round at the end and goes around what stands there', () => {
  const room = (x: number, y: number) => Math.hypot(x, y - 50) - 1.4;
  const it = new Pacer(new Trail([0, 0, 0, 100]), 1.4, 2);
  let [turns, way] = [0, it.way];
  for (let t = 0; t < 200; t += 1 / 30) {
    it.step(1 / 30, room);
    assert.ok(room(it.x, it.y) > 0.3, `runs into it at ${it.y}`);
    if (it.way !== way) [turns, way] = [turns + 1, it.way];
  }
  assert.ok(turns >= 2 && turns <= 3, `${turns} turns`);
  assert.ok(it.gone > 180, `only ${it.gone} metres`);
});

// ------------------------------------------------------------ those who go

test('there is somebody for every text', () => {
  assert.deepEqual([...cast().keys()], wonders.map((w) => w.id));
});

test('nobody walks through a wall, nobody jumps, and everybody stays on the ground', () => {
  const least: Record<string, number> = { saiga: 0.3, golden: 0.3, caravan: 0.4, bars: 0.2, apa: 0.3, cosmonaut: 0.3 };
  for (const [id, a] of cast()) {
    if (id === 'salute') continue;
    let was = { ...a.at };
    // the first step takes them to where they are
    a.step?.(1 / 30, nobody, false);
    was = { ...a.at };
    live(a, 150, nobody, (t) => {
      const { x, y, z, turn } = a.at;
      assert.ok([x, y, z, turn].every(Number.isFinite), `${id} is nowhere`);
      assert.ok(Math.hypot(x - was.x, y - was.y) < 0.55, `${id} jumps after ${t.toFixed(1)} s`);
      was = { x, y, z, turn };
      if (id in least) {
        assert.ok(land.room(x, y) >= least[id], `${id} has ${land.room(x, y).toFixed(2)} m at ${x.toFixed(1)}, ${y.toFixed(1)}`);
        assert.ok(Math.abs(z - land.height(x, y)) < 0.05, `${id} does not touch the ground`);
      }
      if (id === 'tulpar') assert.ok(z - land.height(x, y) > land.roof(x, y) - 0.5, 'the horse flies through a roof');
    });
  }
});

test('they begin where somebody who has just come will meet them', () => {
  const at: Record<string, [number, number]> = { saiga: [-720, 190], monster: [-470, 3340], caravan: [4023, -1010] };
  for (const [id, [x, y]] of Object.entries(at)) {
    const a = cast().get(id)!;
    const eye = eyeAt(x, y);
    a.wake!(eye);
    let least = Infinity;
    live(a, 40, eye, () => (least = Math.min(least, far(a.at, eye))));
    assert.ok(least < a.reach, `${id} never comes nearer than ${least.toFixed(0)} m`);
  }
});

test('the winged horse comes down once in every round, in a free place, and stands there', () => {
  const a = cast().get('tulpar')!;
  let [stands, high, was] = [0, 0, true];
  a.step!(1 / 30, nobody, false);
  let before = { ...a.at };
  live(a, 120, nobody, () => {
    const over = a.at.z - land.height(a.at.x, a.at.y);
    high = Math.max(high, over);
    const still = far(a.at, before) < 0.01 && over < 0.3;
    if (still && !was) stands++;
    if (still) assert.ok(land.room(a.at.x, a.at.y) > 1.5, 'something stands there');
    [was, before] = [still, { ...a.at }];
  });
  assert.ok(stands >= 3 && stands <= 5, `${stands} times`);
  assert.ok(high > 12, `only ${high} metres high`);
});

test('the leopard goes when somebody comes too near, and is back later', () => {
  const a = cast().get('bars')!;
  a.step!(0, nobody, false);
  const home = { ...a.at };
  live(a, 6, eyeAt(home.x - 4, home.y - 3));
  assert.ok(far(a.at, home) > 5, 'it stays');
  live(a, 90, nobody);
  assert.ok(far(a.at, home) < 0.6, 'it does not come back');
});

test('the grandmother feeds whoever is near, and not all the time', () => {
  const a = cast().get('apa')!;
  a.step!(0, nobody, false);
  fed.length = 0;
  live(a, 30, eyeAt(a.at.x, a.at.y - 60));
  assert.equal(fed.length, 0);
  live(a, 30, eyeAt(a.at.x, a.at.y - 4));
  assert.equal(fed.length, 2);
});

test('they are there at their time and not at another one', () => {
  const at = (id: string, hour: number, season: 'summer' | 'winter') => suits(wonders.find((w) => w.id === id)!.when, { hour, season, weather: 'clear' });
  assert.ok(at('golden', 23, 'summer') && !at('golden', 12, 'summer'));
  assert.ok(at('apa', 12, 'winter') && !at('apa', 23, 'winter'));
});

// ------------------------------------------------------------ those who look

const hands = { look: () => ({ x: 0, y: 0 }), busy: false, zoom: 1 } as unknown as Hands;
const lens = (aspect: number) => ({ aspect, position: { set() {} }, rotation: { set() {} }, quaternion: { setFromEuler() {}, setFromRotationMatrix() {} }, up: { set() {} }, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} }) as unknown as PerspectiveCamera;
const open: Ground = { height: () => 0, roof: () => 0, room: () => 9 };
function look(sight: Sight, aspect: number, where = open): Watch {
  const w = new Watch(hands, where, true);
  try {
    w.place(lens(aspect));
  } catch {}
  w.start(sight);
  for (let i = 0; i < 90; i++) w.step(1 / 30);
  return w;
}

test('a phone goes farther away for what is wide, but not into the trees beside the street', () => {
  const sight: Sight = { at: () => ({ x: 0, y: 0, z: 0, turn: 0 }), middle: 2, from: 25, far: 15, high: 2, wide: 14 };
  const [wide, tall] = [look(sight, 1.8), look(sight, 0.46)];
  assert.ok(Math.abs(Math.hypot(wide.at.x, wide.at.y) - 15) < 0.1);
  assert.ok(Math.hypot(tall.at.x, tall.at.y) > 20);
  assert.ok(Math.abs(tall.at.x - wide.at.x) < 0.2, `${tall.at.x} and ${wide.at.x} m beside its way`);
});

test('nobody looks through a house', () => {
  const sight: Sight = { at: () => ({ x: 0, y: 0, z: 0 }), middle: 1, from: 90, far: 12, high: 1.6 };
  const w = look(sight, 1.6, { ...open, roof: (x: number) => (x > 7 ? 12 : 0) });
  assert.ok(w.at.x > 3 && w.at.x < 7.1, `${w.at.x}`);
});

test('what cannot be seen has not been found: the beast under the water', () => {
  const all = cast();
  const beast = all.get('monster')!;
  const eye = eyeAt(beast.at.x + 20, beast.at.y);
  let [up, below] = [0, 0];
  live(beast, 86, eye, () => (beast.there!() ? up++ : below++));
  // two rounds of 43 seconds, 9 of them under the water
  assert.ok(up / 30 > 55 && below / 30 > 12, `${up / 30} s up, ${below / 30} s below`);
});

/** The numbers quoted in the README are counted again here, in the files that the browser loads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { decode } from '../shared/container.ts';
import { SPOTS } from '../shared/street.ts';

const root = join(import.meta.dirname, '..');
const json = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const open = (name: string) => decode(gunzipSync(readFileSync(join(root, 'public/data', name))));
const stats = json('stats.json');
const index = json('public/data/index.json');

const tiles = (index.tiles as { key: string; n: number }[]).map((t) => {
  const file = open(`buildings/${t.key}.bin`);
  return { ...t, id: file.raw('id'), info: file.raw('info'), height: file.raw('height') };
});

test('the city has as many buildings as stats.json says, by source of the height', () => {
  const city = [0, 0, 0];
  const map = [0, 0, 0];
  for (const { info } of tiles) {
    for (const i of info) {
      if (i & 8) continue; // a further part of the same building
      map[i & 3]++;
      if (i & 4) city[i & 3]++;
    }
  }
  assert.deepEqual(city, [stats.city.heightTag, stats.city.levelsTag, stats.city.guessed]);
  assert.deepEqual(map, [stats.map.heightTag, stats.map.levelsTag, stats.map.guessed]);
  assert.equal(city[0] + city[1] + city[2], stats.city.buildings);
  assert.equal(index.city.buildings, stats.city.buildings);
});

test('no building is counted twice', () => {
  const seen = new Set<number>();
  for (const { id, info } of tiles) {
    id.forEach((n, i) => {
      if (info[i] & 8) return;
      assert.ok(!seen.has(n), String(n));
      seen.add(n);
    });
  }
  assert.equal(seen.size, stats.map.buildings);
});

test('nothing is flat or taller than the tallest house of the city', () => {
  for (const { key, height } of tiles) for (const h of height) assert.ok(h >= 15 && h <= 2000, `${key}: ${h / 10} m`);
});

test('along the streets stands what stats.json says', () => {
  const count: Record<string, number> = {};
  for (const key of index.streets as string[]) for (const spot of open(`street/${key}.bin`).raw('spot')) count[SPOTS[spot]] = (count[SPOTS[spot]] ?? 0) + 1;
  assert.deepEqual(count, stats.street.things);
  assert.equal(index.streets.length, stats.street.tiles);
  const { lifts, metro } = json('public/data/rides.json');
  assert.deepEqual([lifts.length, metro.length], [stats.street.lifts, stats.street.metroStations]);
});

test('every address points at an existing building', () => {
  const file = open('addresses.bin');
  const [tile, slot] = [file.raw('tile'), file.raw('slot')];
  assert.equal(tile.length, stats.addresses.searchable);
  assert.equal(file.raw('count').reduce((a, b) => a + b, 0), tile.length);
  tile.forEach((t, i) => assert.ok(slot[i] < tiles[t].id.length));
});

test('landmarks replace buildings that exist', () => {
  const ids = new Set(tiles.flatMap((t) => [...t.id]));
  for (const mark of json('public/data/landmarks.json') as { id: string; ids: number[] }[]) assert.ok(mark.ids.some((id) => ids.has(id)), mark.id);
});

test('a landmark is shown from its front, the back is often a guess', () => {
  const turns = new Map<string, number>(json('landmarks/landmarks.json').map((l: { id: string; rotation_deg: number }) => [l.id, l.rotation_deg]));
  for (const { id, heading } of json('public/data/landmarks.json') as { id: string; heading: number }[]) {
    const off = Math.abs(((heading + turns.get(id)! + 540) % 360) - 180);
    assert.ok(off < 60, `${id}: ${off.toFixed(0)} degrees from its front`);
  }
});

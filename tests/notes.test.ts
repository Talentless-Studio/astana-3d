import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildNotes } from '../builder/notes.ts';
import { groundAt } from '../web/src/city/ground.ts';
import { hourOf, suits, type Wonder } from '../web/src/eggs.ts';
import { readLink } from '../web/src/link.ts';
import { BLOCK } from '../web/src/street/plan.ts';
import { sightsOf, type Stop } from '../web/src/street/sights.ts';
import { blockAt, ground, index, json, marks } from './streets.ts';

const read = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', 'content', name), 'utf8'));
const [notes, tour, stands, wonders, looks] = [read('notes.json'), read('tour.json'), read('stands.json'), read('wonders.json'), read('looks.json')];
type Words = [string, string];
interface Written {
  id: string;
  kind?: string;
  ru: Words;
  kk: Words;
  en: Words;
  source: [string, string] | string;
}
const all: Written[] = [...notes, ...tour, ...wonders.map((w: Written) => ({ ...w, kind: w.kind ?? (Array.isArray(w.source) ? 'fact' : 'joke') }))];

test('the page gets the notes that are in content/', () => {
  assert.deepEqual(json('notes.json'), JSON.parse(JSON.stringify(buildNotes(notes, wonders, tour, stands, looks))));
});

test('every note is there in three languages, short enough for a phone', () => {
  for (const n of all) {
    for (const t of ['ru', 'kk', 'en'] as const) {
      const [title, text] = n[t];
      assert.ok(title.trim() && title.length <= 60, `${n.id} ${t}: title "${title}"`);
      assert.ok(text.trim().length > 30 && text.length <= 420, `${n.id} ${t}: ${text.length} characters`);
      assert.ok(!/  |\s$|^\s|\bundefined\b/.test(text), `${n.id} ${t}: "${text}"`);
    }
    // the Kazakh text is Kazakh, the English one is English
    assert.match(n.kk[1], /[әғқңөұүһі]/i, n.id);
    assert.doesNotMatch(n.en[1].replace(/[«"“][^»"”]*[»"”]/g, ''), /[а-яё]{4,}/i, n.id);
  }
});

test('whatever says that something is true says where it is written', () => {
  for (const n of all) {
    if (n.kind === 'joke') continue;
    assert.ok(Array.isArray(n.source), n.id);
    const [page, quote] = n.source;
    assert.match(page, /^https:\/\/|^http:\/\//, n.id);
    assert.ok(quote.length > 10, n.id);
  }
});

test('notes lie on the map, no two at one place', () => {
  const { notes: placed, stops } = json('notes.json') as { notes: { id: string; x: number; y: number }[]; stops: { id: string; x: number; y: number; heading: number; pitch: number }[] };
  const hidden = [...placed, ...wonders].map((n) => n.id);
  assert.equal(new Set(hidden).size, hidden.length, 'whoever finds one of them has found another one too');
  for (const id of hidden) assert.equal(readLink(`#${id}`).egg, id, 'its name is its link');
  assert.equal(new Set(stops.map((n) => n.id)).size, stops.length);
  for (const [i, n] of placed.entries()) {
    assert.ok(Math.abs(n.x) < 18000 && Math.abs(n.y) < 19000, n.id);
    for (const o of placed.slice(i + 1)) assert.ok(Math.hypot(n.x - o.x, n.y - o.y) > 6, `${n.id} and ${o.id}`);
    assert.ok(groundAt(ground, n.x, n.y) > 320, n.id);
  }
  // somebody can walk at most of them
  const known = new Set(index.streets);
  const walkable = placed.filter((n) => known.has(`${Math.floor(n.x / 2000)}_${Math.floor(n.y / 2000)}`));
  assert.ok(walkable.length > placed.length * 0.9, `${walkable.length} of ${placed.length}`);
  for (const s of stops) assert.ok(known.has(`${Math.floor(s.x / 2000)}_${Math.floor(s.y / 2000)}`) && Math.abs(s.pitch) < 40, s.id);
});

test('every surprise has a riddle in three languages that does not give it away', () => {
  for (const { id, riddle, ...said } of wonders as (Written & { riddle: Record<'ru' | 'kk' | 'en', string> })[]) {
    for (const t of ['ru', 'kk', 'en'] as const) {
      assert.ok(riddle[t].length > 30 && riddle[t].length <= 130, `${id} ${t}: ${riddle[t].length} characters`);
      assert.ok(!riddle[t].includes(said[t][0]), `${id} ${t} says its title`);
    }
  }
});

test('whoever is shown is there at the time at which they are shown', () => {
  for (const { id, when, show } of (json('notes.json') as { wonders: Wonder[] }).wonders) {
    for (const own of ['winter', 'spring', 'summer', 'autumn'] as const) {
      const { time, season = own } = { ...when, ...show };
      const hour = time ? hourOf(time, season) : 14.5;
      assert.ok(suits(when, { hour, season, weather: 'clear' }), `${id} in ${season} at ${hour.toFixed(1)}`);
    }
  }
  // what is said about the night is not true at noon
  assert.ok(!suits({ time: 'night' }, { hour: 13, season: 'summer', weather: 'clear' }));
  assert.ok(!suits({ time: 'evening', season: 'winter' }, { hour: 17, season: 'summer', weather: 'clear' }));
});

test('there is a way to look at every apple', () => {
  for (const n of (json('notes.json') as { notes: { id: string; look: number[] }[] }).notes) {
    const [from, far, high] = n.look;
    assert.ok(from >= 0 && from < 360 && far >= 2 && far <= 12 && high > 0.4 && high < 9, `${n.id}: ${n.look}`);
  }
});

test('the tour leads beside the roads and not onto them', () => {
  const { stops } = json('notes.json') as { stops: (Stop & { id: string })[] };
  const sights = sightsOf(marks, stops);
  for (const { id, x, y } of stops) {
    const b = blockAt(x, y, sights);
    const at = (side: number) => Math.floor(((y - b.y) / BLOCK) * side) * side + Math.floor(((x - b.x) / BLOCK) * side);
    const k = 4 * at(Math.sqrt(b.near.length / 4));
    assert.ok(b.near[k] < 127, `${id} is on a road`);
    if (b.near[k + 2]) assert.ok(b.solid[at(Math.sqrt(b.solid.length))] > 0.5 * 64, `${id} is in a wall or a tree`);
  }
});

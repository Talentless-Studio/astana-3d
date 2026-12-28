import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readLink, writeLink } from '../web/src/link.ts';

const pose = { x: 95.2, y: 2218.4, distance: 330, heading: 180, tilt: 21 };

test('a shared link brings back the same view', () => {
  const link = readLink(writeLink(pose, { house: 755386747, day: true, smog: false }));
  assert.equal(link.house, 755386747);
  assert.equal(link.day, true);
  assert.equal(link.smog, false);
  for (const key of ['distance', 'heading', 'tilt'] as const) assert.equal(link.pose![key], pose[key]);
  // five decimals of a degree are a metre
  assert.ok(Math.hypot(link.pose!.x! - pose.x, link.pose!.y! - pose.y) < 1.2);
});

test('buildings that are relations keep their sign', () => {
  const hash = writeLink(pose, { house: -7717096, day: false, smog: true });
  assert.match(hash, /,r7717096,smog$/);
  assert.equal(readLink(hash).house, -7717096);
});

test('the yurt has a link too, although OpenStreetMap does not know it', () => {
  const hash = writeLink(pose, { house: 0, day: false, smog: false });
  assert.match(hash, /,yurt$/);
  assert.equal(readLink(hash).house, 0);
  assert.equal(readLink('#51.1283,71.4304').house, null);
});

test('a link that a messenger has rewritten still opens', () => {
  assert.equal(readLink('#51.12830%2C71.43040%2C330%2C180%2C21%2Cw755386747').house, 755386747);
  assert.equal(readLink('#%').pose, null);
});

test('a place alone is enough, rubbish is ignored', () => {
  const { pose: only } = readLink('#51.1283,71.4304');
  assert.ok(Math.abs(only!.x!) < 0.01 && Math.abs(only!.y!) < 0.01);
  assert.equal(only!.distance, undefined);
  assert.equal(readLink('').pose, null);
  assert.equal(readLink('#about').pose, null);
  assert.equal(readLink('#55.75,37.61,500').pose, null, 'Moscow is not on this map');
});

test('the hour, the season, the weather and the way to move are in the link too', () => {
  const at = { hour: 17.5, season: 'autumn', weather: 'rain', way: 'walk' } as const;
  const hash = writeLink({ ...pose, distance: 2 }, { house: null, ...at });
  assert.match(hash, /,walk,t17\.5,autumn,rain$/);
  const link = readLink(hash);
  assert.deepEqual({ hour: link.hour, season: link.season, weather: link.weather, way: link.way }, at);
  // a clear sky goes without saying, and links from before the seasons still say nothing about them
  assert.doesNotMatch(writeLink(pose, { house: null, hour: 12, weather: 'clear' }), /clear/);
  const old = readLink('#51.1283,71.4304,330,180,21,day');
  assert.deepEqual([old.day, old.hour, old.season, old.weather, old.way], [true, null, null, null, null]);
  assert.equal(readLink('#51.1283,71.4304,330,180,21,t25').hour, null);
});

test('everything that is hidden has links of its own', () => {
  const hash = writeLink({ ...pose, distance: 11000 }, { house: null, apples: true });
  assert.match(hash, /,apples$/);
  assert.equal(readLink(hash).apples, true);
  // the words alone are for whoever writes about the page
  const [all, sheet] = ['#apples', '#eggs'].map(readLink);
  assert.deepEqual([all.apples, all.eggs, all.pose], [true, false, null]);
  assert.deepEqual([sheet.apples, sheet.eggs, sheet.pose], [false, true, null]);
  assert.doesNotMatch(writeLink(pose, { house: null }), /apples|eggs/);
});

test('one hidden thing has a link too: its name alone', () => {
  for (const id of ['bars', 'metro-23', 't1-glacier']) {
    const link = readLink(`#${id}`);
    assert.deepEqual([link.egg, link.pose, link.house], [id, null, null]);
  }
  // the yurt is a house on the map, and somebody lives in it
  assert.deepEqual([readLink('#yurt').egg, readLink('#yurt').house], ['yurt', null]);
  assert.deepEqual([readLink('#51.1283,71.4304,yurt').egg, readLink('#51.1283,71.4304,yurt').house], [null, 0]);
  // words with a meaning of their own, and what is no word at all
  for (const hash of ['', '#', '#day', '#walk', '#winter', '#apples', '#eggs', '#w755386747', '#t17.5', '#51.1283,71.4304', '#bars,day', '#%', '#<b>', '#Йети']) assert.equal(readLink(hash).egg, null, hash);
});

/** Every number about the city that people read must be the one in stats.json, in all three languages. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { HEADS } from '../web/heads.ts';

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8');
const stats = JSON.parse(read('stats.json'));
const { city, map, guess, addresses, street } = stats;
const known = city.heightTag + city.levelsTag;

const quoted: number[] = [
  city.buildings, map.buildings, city.heightTag, map.heightTag, city.levelsTag, map.levelsTag, city.guessed, map.guessed,
  city.roadKm, map.roadKm, city.serviceKm, map.serviceKm, known, guess.samples, guess.exact, guess.withinOneFloor, guess.meanErrorFloors,
  street.things.crossing, street.things.signals, street.things.stop, street.things.bench, street.things.poi,
];
const write = (n: number, thousands: string, point: string) => {
  const [whole, rest] = String(n).split('.');
  return whole.replace(/\B(?=(\d{3})+$)/g, thousands) + (rest ? point + rest : '');
};

for (const [file, thousands, point] of [['README.md', ',', '.'], ['README.ru.md', ' ', ','], ['README.kk.md', ' ', ',']]) {
  test(`${file} quotes stats.json`, () => {
    const text = read(file).replaceAll('\u00a0', ' ');
    for (const n of quoted) assert.ok(text.includes(write(n, thousands, point)), `${write(n, thousands, point)} is missing`);
  });
}

test('eggs, stops of the tour and models', () => {
  const { notes, wonders, stops } = JSON.parse(read('public/data/notes.json'));
  const hidden = notes.length + wonders.length;
  const models = JSON.parse(read('public/data/landmarks.json')).length;
  assert.equal(models, 11, 'the READMEs say eleven');
  for (const [file, ...words] of [
    ['README.md', `${hidden} easter eggs`, `all ${hidden}`, `${wonders.length} surprises`, `${notes.length} golden eggs`, `tour of ${stops.length} places`, 'Eleven landmarks'],
    ['README.ru.md', `${hidden} пасхалок`, `всем ${hidden}`, `${wonders.length} сюрпризов`, `${notes.length} золотых яиц`, `по ${stops.length} местам`, 'У одиннадцати мест'],
    ['README.kk.md', `${hidden} құпия`, `${hidden} құпияның бәріне`, `${wonders.length} тосынсый`, `${notes.length} алтын жұмыртқа`, `${stops.length} орынды`, 'Он бір орынның'],
    ['web/index.html', `${hidden} пасхалок`, `их ${hidden}.`],
    ['web/heads.ts', `${hidden} easter eggs`, `there are ${hidden}.`],
  ]) for (const w of words) assert.ok(read(file).includes(w), `${file}: ${w}`);
  for (const text of [HEADS.kk.description, HEADS.kk.card]) assert.ok(text.includes(`${hidden} құпия`), text);
});

test('README.md: how many addresses', () => assert.ok(read('README.md').includes(write(addresses.searchable, ',', '.'))));

test('the description of the page', () => {
  assert.ok(read('web/index.html').replaceAll('\u00a0', ' ').includes(`${write(city.buildings, ' ', ',')} здания`));
  for (const text of [HEADS.en.description, HEADS.en.card]) assert.ok(text.includes(`${write(city.buildings, ',', '.')} buildings`), text);
  assert.ok(HEADS.kk.description.includes(`${write(city.buildings, ' ', ',')} ғимарат`));
});

test('the date of the data', () => {
  const date = new Date(stats.data.timestamp);
  const say = (locale: string) => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' г.', '');
  assert.ok(read('README.md').includes(say('en-GB')), say('en-GB'));
  assert.ok(read('README.ru.md').includes(say('ru-RU')), say('ru-RU'));
  assert.ok(read('README.kk.md').includes(`${date.getUTCFullYear()} жылғы ${date.getUTCDate()}`));
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { fold, houseNumber, match, parseQuery, streetName } from '../shared/address.ts';
import { CALLED } from '../web/src/called.ts';
import { type Names, Search } from '../web/src/search.ts';

const same = (a: string, b: string) => assert.deepEqual(streetName(a), streetName(b), `${a} = ${b}`);
const words = (s: string) => streetName(s).words;

test('case, ё, Kazakh letters and punctuation do not matter', () => {
  assert.equal(fold('Қонаев'), fold('конаев'));
  assert.equal(fold('Королёва'), fold('КОРОЛЕВА'));
  assert.equal(fold('«Орбита»  - 3'), 'orbita 3');
});

test('street words are understood in three languages', () => {
  same('проспект Абая', 'пр. Абая');
  same('проспект Абая', 'Абай даңғылы');
  same('проспект Абая', 'Abay avenue');
  same('улица Сатпаева', 'Сәтбаев көшесі'.replace('Сәтбаев', 'Сатпаев'));
  same('ул. Жандосова', 'Жандосова улица');
  assert.equal(streetName('мкр Самал-2').type, 'district');
  assert.equal(streetName('Абая').type, null);
});

test('ordinals and numbers inside names', () => {
  assert.deepEqual(words('4-й микрорайон'), ['4']);
  assert.deepEqual(words('Аксай-4'), words('аксай 4'));
});

test('house numbers', () => {
  for (const [a, b] of [['44А', '44 а'], ['44А', '44-а'], ['10/2', '10-2'], ['44 корпус 1', '44к1'], ['9 блок 3', '9 бл.3']]) assert.equal(houseNumber(a), houseNumber(b), `${a} = ${b}`);
  assert.notEqual(houseNumber('44А'), houseNumber('44Б'));
});

test('a query falls apart into street and number', () => {
  assert.deepEqual(parseQuery('абая 44а'), { street: 'абая', number: '44а' });
  assert.deepEqual(parseQuery('пр. Абая, д. 10/2'), { street: 'пр. Абая', number: '10/2' });
  assert.deepEqual(parseQuery('Аксай-4 50'), { street: 'Аксай-4', number: '50' });
  assert.deepEqual(parseQuery('Толе би'), { street: 'Толе би', number: null });
});

test('one typo is forgiven in a long word, not in a short one', () => {
  assert.ok(match(words('назарбаевв'), words('Назарбаева')) > 0);
  assert.ok(match(words('сейфулина'), words('Сейфуллина')) > 0);
  assert.equal(match(words('абей'), words('Абая')), 0);
});

// the rest asks the real index, as the page does
const search = new Search(gunzipSync(readFileSync(join(import.meta.dirname, '../public/data/addresses.bin'))));
const first = (query: string) => {
  const [hit] = search.find(query);
  return hit && `${hit.names.ru}${hit.number ? ` ${hit.number}` : ''}`;
};

for (const [query, answer] of [
  ['абая 10', 'проспект Абая 10'],
  ['Абай даңғылы 10', 'проспект Абая 10'],
  ['abay 10', 'проспект Абая 10'],
  ['победы 10', 'проспект Женис 10'],
  ['Туран 37', 'проспект Туран 37'],
  ['кабанбай батыра 53', 'проспект Кабанбай Батыра 53'],
  ['кабанбай 53', 'проспект Кабанбай Батыра 53'],
  ['республики 10', 'проспект Республики 10'],
  ['пр. республики, 10', 'проспект Республики 10'],
  ['бейбитшилик 10', 'улица Бейбитшилик 10'],
  ['сейфулина 10', 'улица Сакена Сейфуллина 10'],
  ['самал 5', 'Микрорайон Самал 5'],
  ['иманова 10', 'улица Амангельды Иманова 10'],
]) test(`"${query}" finds ${answer}`, () => assert.equal(first(query), answer));

test('an old street name is explained', () => assert.match(search.find('победы 10')[0].former ?? '', /Победы/));

test('streets with the same name say where they are', () => {
  const both = search.find('кенесары 40').filter((h) => h.names.ru === 'улица Кенесары');
  assert.ok(both.length > 1 && both.every((v) => v.place?.ru));
});

test('a number that the avenue lacks still means the avenue, not a village street of the same name', () => {
  for (const query of ['улы дала 5', 'мангилик ел 55']) {
    const [hit] = search.find(query);
    assert.match(hit.names.ru, /^проспект/);
    assert.equal(hit.instead, query.split(' ').at(-1));
  }
});

test('a title may be there or not', () => assert.equal(search.find('кабанбай 53')[0].names.ru, 'проспект Кабанбай Батыра'));

test('a missing number offers the nearest one and says so', () => {
  const [hit] = search.find('сыганак 10');
  assert.equal(hit.instead, '10');
  assert.notEqual(hit.number, '10');
});

test('a number far from all the others leads to the street', () => {
  const [hit] = search.find('туран 999');
  assert.deepEqual([hit.names.ru, hit.number], ['проспект Туран', null]);
});

test('parks, campuses and the airport are found by the names people use', () => {
  for (const [query, name] of [
    ['президентский парк', 'Президентский парк'],
    ['ботанический сад', 'Ботанический сад'],
    ['линейный парк', 'Линейный парк'],
    ['евразийский университет', 'Евразийский Национальный Университет им. Льва Николаевича Гумилева'],
  ]) {
    const [hit] = search.find(query);
    assert.equal(hit?.names.ru, name, query);
    assert.ok(hit.ground && search.area(hit.ground.id)?.names.ru === name);
  }
});

test('nonsense finds nothing', () => assert.deepEqual(search.find('щщщщщ'), []));

test('a house on the map knows its address', () => {
  const [hit] = search.find('абая 10');
  assert.deepEqual(search.at(hit.spot!.tile, hit.spot!.slot), { names: hit.names, number: '10' });
});

test('landmarks are found by the names people use', () => {
  const marks = JSON.parse(readFileSync(join(import.meta.dirname, '../public/data/landmarks.json'), 'utf8')) as { id: string; names: Names; x: number; y: number }[];
  const all = new Search(gunzipSync(readFileSync(join(import.meta.dirname, '../public/data/addresses.bin'))));
  for (const m of marks) all.add(m.id, m.names, CALLED[m.id] ?? [], m.x, m.y);
  for (const [query, id] of [
    ['байтерек', 'bayterek'], ['бәйтерек', 'bayterek'], ['baiterek', 'bayterek'], ['чупа-чупс', 'bayterek'],
    ['хан шатыр', 'khan_shatyr'], ['ханшатыр', 'khan_shatyr'], ['шатер', 'khan_shatyr'],
    ['акорда', 'ak_orda'], ['ақорда', 'ak_orda'], ['пирамида', 'peace_palace'], ['дворец мира и согласия', 'peace_palace'],
    ['хазрет султан', 'hazret_sultan'], ['главная мечеть', 'main_mosque'],
    ['нур алем', 'nur_alem'], ['экспо', 'nur_alem'], ['абу даби плаза', 'abu_dhabi_plaza'], ['триумф астаны', 'triumph_of_astana'], ['қазақ елі', 'kazakh_eli'],
  ]) assert.equal(all.find(query)[0]?.mark, id, query);
});

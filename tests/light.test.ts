import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Climate } from '../web/src/city/climate.ts';
import { GROWTH, growthBetween, lightAt, type Light, SEASONS, seasonOf, sunAt, sunOf, sunset, WEATHERS } from '../web/src/city/light.ts';

const RAD = Math.PI / 180;
const numbers = (l: Light) => Object.values(l).flat() as number[];

test('the sun stands where the almanac says', () => {
  // the longest and the shortest day: 90 - 51.13 ± 23.44 degrees at noon, and noon in Astana is at 12:14
  const top = (day: number) => Math.max(...Array.from({ length: 241 }, (_, i) => Math.asin(sunAt(day, 10 + i / 60)[2]) / RAD));
  assert.ok(Math.abs(top(172) - 62.3) < 0.4, `${top(172)}`);
  assert.ok(Math.abs(top(355) - 15.4) < 0.4, `${top(355)}`);
  // in the morning it stands in the east, at noon in the south, in the evening in the west
  assert.ok(sunAt(172, 7)[0] > 0.6 && sunAt(172, 17)[0] < -0.6 && sunAt(80, 12)[1] < -0.6);
});

test('it goes down when people in Astana expect it', () => {
  // the almanac for 10 February, 18 May, 7 July and 25 September, time zone UTC+5 since March 2024
  const hours = { winter: [17.2, 17.6], spring: [19.8, 20.2], summer: [20.3, 20.7], autumn: [17.9, 18.4] };
  for (const s of SEASONS) assert.ok(sunset(s) > hours[s][0] && sunset(s) < hours[s][1], `${s}: ${sunset(s)}`);
  for (const s of SEASONS) assert.ok(sunset(s, true) > 4 && sunset(s, true) < 8.2, `${s}: ${sunset(s, true)}`);
});

test('every hour of every season in any weather has light, and no colour breaks', () => {
  for (const s of SEASONS) {
    for (const w of WEATHERS) {
      let before: number[] | null = null;
      for (let h = 0; h <= 24; h += 0.05) {
        const now = numbers(lightAt(sunOf(s, h), w));
        assert.ok(now.every(Number.isFinite), `${s} ${w} ${h}`);
        const l = lightAt(sunOf(s, h), w);
        for (const c of [l.top, l.low, l.rim, l.up, l.down, l.sunLight, l.cloudLit, l.cloudDark]) assert.ok(Math.min(...c) >= 0, `${s} ${w} ${h}`);
        // three minutes later nothing has jumped: at sunrise the sun itself grows by two thirds in that time
        if (before) now.forEach((v, i) => assert.ok(Math.abs(v - before![i]) < 0.15 + 0.7 * Math.abs(before![i]), `${s} ${w} ${h}: ${before![i]} -> ${v}`));
        before = now;
      }
    }
  }
});

test('nights are dark, and clouds over the city give its light back', () => {
  const bright = (l: Light) => l.up[0] + l.up[1] + l.up[2];
  const [day, night, snowy] = [lightAt(sunOf('winter', 13), 'clear'), lightAt(sunOf('winter', 23), 'clear'), lightAt(sunOf('winter', 23), 'snow')];
  assert.ok(bright(day) > 20 * bright(night));
  assert.ok(bright(snowy) > 1.3 * bright(night) && snowy.up[0] > snowy.up[2], 'warm, from the street lamps');
  assert.equal(night.lamps, 1);
  assert.ok(day.lamps < 0.01);
});

test('one state turns into another without a jump', () => {
  const c = new Climate({ hour: 23, season: 'winter', weather: 'snow' });
  c.go({ hour: 1, season: 'spring', weather: 'clear' }, 2);
  let before = numbers(c.light);
  for (let t = 0; t <= 2.1; t += 0.02) {
    c.step(t);
    // over midnight, not back through the whole day
    assert.ok(c.hour >= 22.9 || c.hour <= 1.1, `${c.hour}`);
    const now = numbers(c.light);
    now.forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 0.12, `${t}: ${before[i]} -> ${v}`));
    before = now;
  }
  assert.equal(c.running, false);
  const there = numbers(lightAt(sunOf('spring', 1), 'clear'));
  numbers(c.light).forEach((v, i) => assert.ok(Math.abs(v - there[i]) < 1e-9));
});

test('snow lies in the city in winter only, and on the peaks all year', () => {
  for (const s of SEASONS) assert.equal(GROWTH[s].snowLine < 700, s === 'winter', s);
  for (const s of SEASONS) assert.ok(GROWTH[s].snowLine < 4500, s);
  assert.ok(growthBetween('winter', 'summer', 0.5).snowLine > 700);
  assert.deepEqual([0, 3, 6, 9, 11].map(seasonOf), ['winter', 'spring', 'summer', 'autumn', 'winter']);
});

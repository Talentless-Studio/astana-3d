import { CALLED } from './called.ts';
import { City, type House } from './city/city.ts';
import { Climate, DAY_HOUR, nightHour, type When } from './city/climate.ts';
import { type Egg, Eggs, hourOf, type Wonder } from './eggs.ts';
import { seasonOf } from './city/light.ts';
import { load } from './city/load.ts';
import type { Pins } from './city/pins.ts';
import { type Pose, Rig } from './city/rig.ts';
import { View } from './city/view.ts';
import { giveBack } from './keys.ts';
import { type Link, readLink, writeLink } from './link.ts';
import { Outside } from './outside.ts';
import { Pace } from './pace.ts';
import { give, picture } from './photo.ts';
import { type Ground, type Hit, Search } from './search.ts';
import { Slide } from './slide.ts';
import { standOf } from './street/sights.ts';
import { browserTongue, date, decimal, number, TEXT, type Tongue, TONGUES } from './ui/text.ts';
import { Hunt } from './ui/hunt.ts';
import { type Found, Ui } from './ui/ui.ts';

const REPO = 'https://github.com/Talentless-Studio/astana-3d';
const TERRAIN = 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md';
/** /en/ and /kk/ (web/heads.ts) lie one floor below the files, and there the address has chosen the language. */
const { lang, dataset: { root } } = document.documentElement;
const data = new URL(`${root ?? './'}data/`, document.baseURI).href;
const asked = new URLSearchParams(location.search);
/** a camera move for recording instead of the page, see shot.ts */
const shot = asked.get('shot');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

const canvas = document.querySelector<HTMLCanvasElement>('#city')!;
const eggs = new Eggs(data);

const remembered = (() => {
  try {
    return localStorage.getItem('tongue') as Tongue | null;
  } catch {
    return null; // storage is closed in some in-app browsers
  }
})();
const ui = new Ui(remembered && TONGUES.includes(remembered) ? remembered : browserTongue(root ? [lang] : navigator.languages), {
  find,
  choose,
  again: release,
  smog: () => setSmog(!smogOn),
  light: () => setDay(!climate.day),
  north: () => (outside.stage === 'out' ? outside.down!.north() : void go({ heading: 0 }, 1.1)),
  share: () => share(null, 'share'),
  tongue: (t) => {
    ui.speak(t);
    outside.down?.speak();
    if (!$tease.hidden) hunt.tease(!hunt.mapped);
    try {
      localStorage.setItem('tongue', t);
    } catch {}
  },
  warm: () => void index().catch(() => {}),
  started: () => {
    fresh = false;
    hunt.tease(false);
  },
  out: goOut,
  outSoon: () => void outside.load().catch(() => {}),
  sky: (to) => {
    skied = true;
    if (to) return setClimate(to, to.hour === undefined ? 2.4 : 0.3);
    // the clocks of Astana are five hours ahead of Greenwich, all year round
    const now = new Date(Date.now() + 5 * 3600e3);
    setClimate({ hour: now.getUTCHours() + now.getUTCMinutes() / 60, season: seasonOf(now.getUTCMonth()) });
  },
});
giveBack();
const $tease = document.querySelector<HTMLElement>('#tease')!;
const hunt = new Hunt(eggs, () => ui.text, () => ui.tongue, {
  seek: () => (outside.stage === 'out' ? void outside.send((down) => down.leaveTour()) : goOut()),
  show: (id) => {
    ui.seen();
    void outside.send((down) => down.show(id));
  },
  map: (on) => void chart(on),
  invite: () => void send(ui.text.inviteText(...eggs.count()), '#eggs', 'eggs-invite'),
  act: (deed) => {
    ui.seen();
    if (deed !== 'sky') return void outside.send((down) => down.act(deed));
    skied = true;
    setClimate({ season: 'winter', weather: 'buran' });
    ui.weather(true);
  },
  speak: () => ui.speak(ui.tongue),
});
hunt.calm = calm.matches;

let view: View;
try {
  if (typeof DecompressionStream === 'undefined') throw new Error('no DecompressionStream');
  view = new View(canvas);
} catch (error) {
  ui.message(ui.text.noWebgl);
  throw error;
}
const link = readLink(location.hash);
// films were made in the winter; a visitor meets the season that it is
const season = link.season ?? (shot ? 'winter' : seasonOf(new Date().getMonth()));
const climate = new Climate({ season, hour: link.hour ?? (link.day ? DAY_HOUR : nightHour(season)), weather: link.weather ?? 'clear' });
const { light, growth } = climate;
const city = new City(view.renderer, data, shot ? { detail: 0.5, plan: 4096, trees: [2200, 7.5], drops: 16000, light, growth } : phone ? { detail: 1.5, plan: 1024, trees: [820, 9], drops: 5000, light, growth } : { detail: 1.1, plan: 2048, trees: [1100, 7.5], drops: 14000, light, growth });
const rig = new Rig(canvas, (x, y) => city.height(x, y));
if (calm.matches) city.rise = 0;
/** The ground is known, the first picture can be drawn. */
const started = city.start();

// ------------------------------------------------------------ what the visitor has chosen

let smogOn = link.smog;
/** what the plate is about: a house, or an area without a house */
let house: House | null = null;
let ground: Ground | null = null;
const dim = new Slide(1);
const smog = new Slide(smogOn ? 1 : 0);
const wind = new Slide(-20000);
/** nobody has started yet */
let fresh = true;
/** nobody has touched anything yet: the camera drifts by itself */
let drifting = !calm.matches && !link.pose;

/** Along the great axis: Khan Shatyr in front, Baiterek in the middle, Ak Orda behind it. */
const HOME: Pose = { x: -500, y: 130, distance: 3600, heading: 104, tilt: 14 };
rig.set({ ...HOME, ...link.pose });
ui.switches(climate.day, smogOn);
ui.climate(climate.when);
/** the visitor has an opinion about the hour or the weather */
let skied = link.day || link.hour !== null || link.weather !== null;

function setClimate(to: Partial<When>, seconds = 2.4): void {
  climate.go(to, calm.matches ? 0 : seconds);
  ui.switches(climate.day, smogOn);
  ui.climate(climate.when);
  remember();
}
/** What the visitor had before somebody showed them around. */
let own: When | null = null;
/** The light for a picture that is shown; null = back to their own. */
function lit(show: NonNullable<Wonder['show']> | null): void {
  if (!show) {
    if (own) setClimate(own, 1.6);
    own = null;
    return;
  }
  own ??= { ...climate.when };
  const season = show.season ?? own.season;
  setClimate({ season, weather: show.weather ?? 'clear', hour: show.time ? hourOf(show.time, season) : own.hour }, 2);
}
function setDay(on: boolean): void {
  skied = true;
  setClimate({ hour: on ? DAY_HOUR : nightHour(climate.when.season) });
}

function setSmog(on: boolean): void {
  smogOn = on;
  if (on) {
    // it gathers by itself over the whole lower city…
    wind.go(-20000, 0);
    smog.go(1, calm.matches ? 0 : 3.2);
  } else if (calm.matches) smog.go(0, 0);
  // …and only the wind from the steppe takes it away
  else wind.go(32000, 6.5, -13000);
  ui.switches(climate.day, smogOn);
  remember();
}

function go(to: Partial<Pose>, seconds?: number): Promise<void> {
  outside.stay();
  drifting = false;
  const pose = { ...rig.pose, ...to };
  wake();
  if (calm.matches) {
    rig.set(pose);
    return Promise.resolve();
  }
  return rig.fly(pose, seconds);
}

// ------------------------------------------------------------ search

let search: Search | null = null;
let indexing: Promise<Search> | null = null;
function index(): Promise<Search> {
  if (indexing) return indexing;
  // people come for their address: the houses that nobody has asked for wait until the list is here
  city.hold(true);
  indexing = Promise.all([load(`${data}addresses.bin`), city.named])
    .then(([bytes]) => {
      search = new Search(bytes);
      for (const m of city.marks) {
        const names = m.id === 'yurt' ? { kk: TEXT.kk.yurt[0], ru: TEXT.ru.yurt[0], en: TEXT.en.yurt[0] } : m.names;
        search.add(m.id, names, CALLED[m.id] ?? [], m.x, m.y);
      }
      ui.arrived();
      return search;
    })
    .catch((error) => {
      indexing = null; // the next letter tries again
      throw error;
    })
    .finally(() => city.hold(false));
  return indexing;
}

/** The word that calls everybody together. It is on no map: see content/wonders.json, `salute`. */
const FEAST = /^(той|тои|мереке|toi|toy|mereke)$/i;
const feast: Hit = { spot: null, x: 0, y: 0, number: null, names: { ru: 'Той!', kk: 'Той!', en: 'Toi!' }, former: null, also: null, houses: 0, score: 1, mark: 'feast' };

function find(text: string): Hit[] | null {
  if (FEAST.test(text.trim())) return [feast];
  if (!search) return null;
  // a landmark may come twice: under our name and under the one on the map
  const marks = new Set<string>();
  return search
    .find(text, 9)
    .filter((h) => {
      const mark = h.mark ?? (h.spot ? city.house(h.spot.tile, h.spot.slot)?.mark?.id : undefined);
      return !mark || (!marks.has(mark) && marks.add(mark));
    })
    .slice(0, 6);
}

function choose(hit: Hit): void {
  ui.seen();
  if (hit === feast) return void outside.send((down) => down.feast());
  const mark = city.marks.find((m) => m.id === hit.mark);
  if (mark) return select(city.markHouse(mark), null);
  if (hit.ground) return visit(hit, hit.ground);
  if (!hit.spot) {
    // only a street so far: go there and wait for the number
    ui.type(`${hit.names[ui.tongue] || hit.names.ru} `);
    void go({ x: hit.x, y: hit.y, distance: Math.min(900 + hit.houses * 4, 3200), tilt: 24 });
    return;
  }
  const { tile, slot } = hit.spot;
  void city.fetchTile(tile).then(() => {
    const h = city.house(tile, slot);
    if (h) select(h, { names: hit.names, number: hit.number, former: hit.former, also: hit.also, instead: hit.instead });
  });
}

interface Address {
  names: NonNullable<Found['names']>;
  number: string | null;
  former?: string | null;
  also?: string | null;
  instead?: string;
}

const page = (id: number) => `https://www.openstreetmap.org/${id < 0 ? 'relation' : 'way'}/${Math.abs(id)}`;

/** A park, a campus, an estate: there are no walls to light up, so a plate and a look from above have to do. */
function visit(hit: Hit, area: Ground, pose: Partial<Pose> = {}): void {
  release();
  drifting = false;
  ui.seen();
  ground = area;
  ui.show(() => {
    const t = ui.text;
    return { names: hit.names, number: null, wide: true, notes: [...(hit.former ? [t.former(hit.former)] : []), ...(hit.also ? [t.also(hit.also)] : []), t.hectares(decimal(area.hectares, ui.tongue))], link: page(area.id) };
  });
  const side = Math.sqrt(area.hectares * 1e4);
  void go({ x: hit.x, y: hit.y, distance: Math.min(Math.max(side * 3, 450), 6000), heading: 0, tilt: 26, ...pose }).then(remember);
}

function select(h: House, address: Address | null, fly = true): void {
  outside.stay();
  ground = null;
  house = h;
  drifting = false;
  ui.seen();
  city.focus(h);
  dim.go(0, calm.matches ? 0 : fly ? 1.6 : 0.7);
  ui.show(() => {
    const t = ui.text;
    const metres = String(Math.round(h.height));
    const exact = decimal(h.height, ui.tongue);
    const height = h.mark ? (t.marks[h.mark.id]?.(exact) ?? t.heightModel(exact)) : h.source === 0 ? t.heightTag(exact) : h.source === 1 ? t.heightFloors(Math.max(Math.round((h.height - 1) / 3), 1), metres) : t.heightGuess(metres);
    return {
      names: h.mark?.names ?? address?.names ?? null,
      number: h.mark ? null : (address?.number ?? null),
      notes: [...(h.mark && address?.number ? [`${address.names[ui.tongue]}, ${address.number}`] : []), ...(address?.instead ? [t.instead(address.instead)] : []), ...(address?.former ? [t.former(address.former)] : []), ...(address?.also ? [t.also(address.also)] : []), height],
      link: h.mark ? null : page(h.id),
    };
  });
  if (h.mark?.id === 'yurt') {
    ui.show(() => ({ names: null, title: ui.text.yurt[0], number: null, notes: [ui.text.yurt[1]], link: null }));
  }
  if (fly) void go(frameFor(h)).then(remember);
  else remember();
}

/** Close enough to see the windows, low enough to have the sky behind. */
function frameFor(h: House): Pose {
  const heading = h.mark?.heading ?? 0;
  if (h.height < 8 && h.mark) return { x: h.x, y: h.y, distance: 105, heading, tilt: 19 };
  // a landmark that lies more than it stands would be a small plate far away
  const wide = Math.min(h.radius * 7, h.mark ? 720 : 1400);
  const distance = Math.min(Math.max(wide, h.height * 7, h.mark ? 200 : 330), 1400);
  return { x: h.x, y: h.y, distance, heading, tilt: innerWidth < innerHeight ? 15 : 13 };
}

function release(): void {
  if (!house && !ground) return;
  ui.hide();
  ground = null;
  if (house) {
    house = null;
    dim.go(1, calm.matches ? 0 : 0.8);
    city.focus(null);
  }
  remember();
}

rig.onInput = () => {
  drifting = false;
  ui.seen();
  wake();
};
rig.onTap = async (x, y) => {
  const pin = pins?.pick(rig.camera, x * innerWidth, y * innerHeight, innerWidth, innerHeight, phone ? 26 : 14);
  if (pin) {
    point(null);
    return void outside.send((down) => down.show(pin.egg.id));
  }
  const h = city.pick(rig.camera, x, y);
  if (!h) return release();
  if (house && h.tile === house.tile && h.slot === house.slot) return;
  // a house smaller than a finger cannot be meant: come closer first
  const far = Math.hypot(h.x - rig.camera.position.x, h.y - rig.camera.position.y);
  const size = ((h.radius + h.height) / far / Math.tan((rig.camera.fov * Math.PI) / 360)) * innerHeight;
  if (size < 26) return void go({ x: h.x, y: h.y, distance: Math.max(rig.pose.distance * 0.3, 700), tilt: Math.max(rig.pose.tilt, 24) }, 1.1);
  select(h, h.tile < 0 ? null : (await index()).at(h.tile, h.slot), false);
};

// ------------------------------------------------------------ eggs over the map

let pins: Pins | null = null;
let hanging: Promise<Pins> | null = null;
/** the first try without anybody's wish */
let hung = false;
const $pin = document.querySelector<HTMLElement>('#pin')!;
/** Their code and their shader come when somebody has found something, or wants to see all of it. */
function hang(): Promise<Pins> {
  return (hanging ??= Promise.all([import('./city/pins.ts'), eggs.load(), started])
    .then(async ([module]) => {
      if (!eggs.all.length) throw new Error('the list of what is hidden has not come');
      const made = new module.Pins(city, eggs);
      made.calm = calm.matches;
      await made.ready(view.renderer);
      wake();
      return (pins = made);
    })
    .catch((error) => {
      hanging = null; // the next wish tries again
      throw error;
    }));
}

/** All of the city with everything that is hidden in it, or the usual map again. */
async function chart(on: boolean, from: Partial<Pose> | null = null): Promise<void> {
  hunt.mapped = on;
  hunt.tease(false);
  wake();
  if (!on) {
    if (pins) pins.all = false;
    remember();
    return point(null);
  }
  ui.seen();
  ui.weather(false);
  release();
  outside.down?.stopTour();
  await outside.up();
  const all = await hang().catch((error) => (console.warn(error), null));
  if (!all) {
    hunt.mapped = false;
    hunt.tease(false);
    return ui.message(ui.text.lost);
  }
  const over: Pose = { x: 200, y: 300, distance: innerWidth < innerHeight ? 15000 : 11000, heading: 0, tilt: 40, ...from };
  all.wave(over.x, over.y);
  all.all = true;
  await go(over);
}

/** Says what the egg under the pointer is about. */
function point(at: { x: number; y: number } | null): void {
  const hit = at && outside.stage === 'map' ? pins?.pick(rig.camera, at.x, at.y, innerWidth, innerHeight, 14) : null;
  canvas.style.cursor = hit ? 'pointer' : '';
  $pin.hidden = !hit;
  if (!hit) return;
  const { egg, x, y, size } = hit;
  const riddle = !eggs.found.has(egg.id) && 'riddle' in egg ? (egg as Wonder).riddle[ui.tongue] : null;
  $pin.textContent = riddle ?? egg[ui.tongue][0];
  const [wide, tall] = [$pin.offsetWidth, $pin.offsetHeight];
  const over = y - size * 0.62 - tall - 6;
  $pin.style.transform = `translate(${Math.round(Math.min(Math.max(x - wide / 2, 8), innerWidth - wide - 8))}px, ${Math.round(over > 8 ? over : y + size * 0.62 + 6)}px)`;
}
canvas.addEventListener('pointermove', (e) => {
  if (pins?.count && e.pointerType === 'mouse') point(e.buttons ? null : { x: e.clientX, y: e.clientY });
});
canvas.addEventListener('pointerleave', () => point(null));

// ------------------------------------------------------------ links

// a phone may take the graphics away from a page in the background; everything worth keeping is in the address
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  const again = () => performance.now() > 15000 && location.reload();
  if (document.hidden) addEventListener('visibilitychange', again, { once: true });
  else setTimeout(again, 1000);
});

let writing = 0;
function remember(): void {
  wake();
  clearTimeout(writing);
  writing = window.setTimeout(() => {
    // a page that nobody has touched keeps its clean address
    if (!drifting || climate.day || smogOn) history.replaceState(null, '', here());
  }, 350);
}

/** The picture as a link. The usual two hours are a word or nothing, any other one is a number. */
function here(): string {
  const egg = outside.down?.showing;
  if (egg) return `#${egg.id}`;
  const { hour, season: when, weather } = climate.when;
  const usual = climate.day ? hour === DAY_HOUR : hour === nightHour(when);
  const sky = { day: usual && climate.day, hour: usual ? null : hour, season: when === seasonOf(new Date().getMonth()) ? null : when, weather, smog: smogOn };
  if (outside.stage === 'out') {
    const { way, over, mover } = outside.down!;
    const { x, y, heading, pitch } = mover.at;
    return writeLink({ x, y, distance: Math.max(over, 2), heading, tilt: pitch }, { house: null, way, ...sky });
  }
  return writeLink(rig.pose, { house: house?.id ?? ground?.id ?? null, ...sky, apples: hunt.mapped });
}

/** What somebody sees: one of the hidden things, or the house, or the place where they stand. */
function share(egg: Egg | null, button: string): void {
  const text = egg ? `${egg[ui.tongue][0]}. ${ui.text.shareTitle}` : ui.text.shareText(outside.stage === 'out' ? outside.down!.hud.address : ui.address());
  void send(text, egg ? `#${egg.id}` : here(), button);
}

/** A phone has a sheet of its own for a link. Elsewhere it goes into the clipboard, and the button says so. */
async function send(text: string, hash: string, button: string): Promise<void> {
  const url = location.href.split('#')[0] + hash;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: ui.text.shareTitle, text, url });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // in-app browsers often refuse the clipboard, the old way still works there; under an open sheet nothing can be selected
    const field = Object.assign(document.createElement('textarea'), { value: url });
    (document.querySelector('dialog[open]') ?? document.body).append(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
  void ui.copied(button);
}

async function open(l: Link): Promise<void> {
  const { egg } = l;
  if (egg) {
    const first = fresh;
    await eggs.load();
    // a word that nobody knows, or somebody who has not waited for the list
    if (!eggs.all.some((e) => e.id === egg) || (first && !fresh)) return;
    ui.seen();
    return outside.send((down) => down.show(egg, true));
  }
  if (l.way && l.pose?.x !== undefined && l.pose.y !== undefined) {
    const { x, y, heading = 180, tilt = 3, distance = 60 } = l.pose;
    // a car is not left in the street for the next one who comes by
    await outside.go({ x, y, heading, pitch: tilt }, { direct: true, way: l.way === 'fly' ? 'fly' : 'walk', over: distance });
    return;
  }
  await outside.up();
  if (l.pose) rig.set(l.pose);
  if (l.apples !== hunt.mapped) await chart(l.apples, l.pose);
  if (l.house === null || !l.pose) return;
  const h = await city.byId(l.house, rig.pose.x, rig.pose.y);
  if (!h) {
    const hit = (await index()).area(l.house);
    if (hit?.ground) visit(hit, hit.ground, l.pose);
    return;
  }
  const address = (await index()).at(h.tile, h.slot);
  if (!calm.matches) rig.set({ ...frameFor(h), distance: 6000, tilt: 30 });
  select(h, address);
  if (l.pose.distance) void go({ ...frameFor(h), ...l.pose });
}
addEventListener('hashchange', () => {
  const l = readLink(location.hash);
  if (l.eggs) return void hunt.open();
  if (l.egg) return void open(l);
  outside.down?.stopTour();
  skied = true;
  const { season: s = climate.when.season, weather = 'clear' } = { season: l.season ?? undefined, weather: l.weather ?? undefined };
  setClimate({ season: s, weather, hour: l.hour ?? (l.day ? DAY_HOUR : nightHour(s)) });
  if (l.smog !== smogOn) setSmog(l.smog);
  void open(l);
});

// ------------------------------------------------------------ drawing

// a phone with fewer pixels than its page has is a blur, a large screen without a graphics card has no choice
const pace = new Pace(() => Math.min(devicePixelRatio, 2), () => (phone ? 0.8 : Math.min(Math.max(Math.sqrt(420e3 / (innerWidth * innerHeight)), 0.5), 0.8)));
function resize(): void {
  view.resize(Math.round(innerWidth * pace.ratio), Math.round(innerHeight * pace.ratio));
  rig.resize(innerWidth / innerHeight);
  wake();
}
if (!shot) addEventListener('resize', resize);

let awake = 0;
/** Something changes: draw at full speed for a while. */
function wake(): void {
  awake = performance.now();
}

/** Slow device: fewer pixels rather than fewer pictures, see pace.ts. */
function measure(now: number, full: boolean): void {
  const { stage } = outside;
  // between the map and a street everything is built at once, that says nothing about the device
  if (!full || !city.complete || stage === 'down' || stage === 'up') return pace.rest();
  const other = pace.enter(stage === 'out' ? 'street' : 'map');
  if (pace.step(now) || other) resize();
}

function lighten(): void {
  city.light(climate.light, climate.growth, view.walk);
  view.exposure = climate.light.exposure;
  view.night = climate.light.lamps;
}

// ------------------------------------------------------------ in the street

const outside = new Outside({
  city, rig, view, canvas, base: data, phone, hidden: eggs,
  calm: () => calm.matches,
  ready: started,
  text: () => ui.text,
  tongue: () => ui.tongue,
  address: () => index().then((s) => (tile, slot) => s.at(tile, slot)),
  leave: () => {
    drifting = false;
    ui.seen();
    release();
  },
  weather: () => ui.weather(),
  lit,
  eggs: () => void hunt.open(),
  send: share,
  winter: () => {
    skied = true;
    setClimate({ season: 'winter', weather: climate.when.weather === 'snow' ? 'snow' : 'clear' });
  },
  photo: () => void photo(),
  speak: () => {
    ui.speak(ui.tongue);
    outside.down?.speak();
  },
  wake,
  remember,
  say: (what) => ui.message(what && ui.text[what]),
});
/** The first step into the street, for those who have not chosen a place: the boulevard with Baiterek at the end of it. */
const DOOR = { x: -230, y: 12, heading: 92, pitch: 11 };

/** Down to the house that has been chosen, or to the middle of the picture. */
function goOut(): void {
  ui.weather(false);
  // the city is worth more by day; whoever has asked for the night gets the night
  if (!skied && !climate.day) setClimate({ hour: DAY_HOUR }, 3.2);
  const { x, y, distance, heading } = rig.pose;
  if (house?.mark) {
    void outside.go(standOf(house.mark));
  } else if (house) {
    const { x, y, tile, slot } = house;
    void outside.go({ x, y, heading: 0, pitch: 8 }, { door: [tile, slot], anywhere: true });
  } else if (ground || distance < 4500) void outside.go({ x, y, heading, pitch: 3 }, { anywhere: true });
  else void outside.go(DOOR);
}

async function photo(): Promise<void> {
  const { hud } = outside.down!;
  view.render(city.scene, rig.camera);
  const blob = await picture(canvas, hud.address, 'astana.talentless.studio');
  if (blob) await give(blob, 'astana.jpg', ui.text.shareText(hud.address), location.href.split('#')[0] + here());
}

let last = 0;
let resting = true;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const busy = rig.moving || outside.moving || drifting || city.growing || climate.running || dim.running || smog.running || wind.running || pins?.moving || now - awake < 700;
  // cars and windows go on living at 30 frames a second, or stand still for those who asked for calm
  if (!busy && (calm.matches || now - last < 30)) return;
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  measure(now, busy);
  const seconds = now / 1000;

  if (outside.stage !== 'out') rig.step(seconds, dt);
  const near = outside.step(seconds, dt, { ...climate.when, hour: climate.hour });
  // from high up the eagle sees what the map shows
  const share = outside.share * (outside.stage === 'out' ? outside.down!.near : 1);
  if (climate.step(seconds) || !last || Math.abs(share - view.walk) > 0.004) {
    view.walk = share;
    lighten();
  }
  city.uniforms.uDuck.value = 1 - dim.step(seconds);
  city.uniforms.uDim.value = 1 - 0.9 * city.uniforms.uDuck.value;
  city.uniforms.uSmog.value.set(smog.step(seconds), wind.step(seconds));
  if (!smogOn && smog.value && !wind.running) smog.go(0, 0);

  if (drifting) rig.pose.heading += dt * 0.5;
  let [focus, reach] = [rig.ground(0.5, 0.6), rig.pose.distance];
  if (near) {
    focus = rig.camera.position.clone().setX(near.x).setY(near.y);
    reach = near.reach;
  }
  ui.heading(outside.down && near ? outside.down.mover.at.heading : rig.pose.heading);
  city.calm = calm.matches;
  city.update(rig.camera, seconds, canvas.height, focus, reach);
  // whoever has found something sees it on the map as well
  if (!hung && eggs.found.size && city.complete && outside.stage === 'map') {
    hung = true;
    void hang().catch(() => {});
  }
  // on the way down they stay until the street is there: the one somebody flies to is in the middle
  pins?.step(dt, rig.camera, innerHeight, view.exposure, outside.stage === 'map' || (outside.stage === 'down' && rig.left > 0.9));
  view.render(city.scene, rig.camera);

  const still = !rig.moving && !outside.moving;
  if (still && !resting && !drifting) remember();
  resting = still;
}

resize();
let counted = 0;
city.onChange = () => {
  wake();
  if (counted !== city.built) ui.counted((counted = city.built));
};

ui.about((t, tongue) => {
  const { city: inside, map, timestamp } = city.index;
  const links = document.createElement('span');
  const a = (text: string, href: string) => Object.assign(document.createElement('a'), { textContent: text, href, target: '_blank', rel: 'noopener' });
  links.append(a(t.code, REPO), '. ', a('©\u00a0OpenStreetMap contributors, ODbL', 'https://www.openstreetmap.org/copyright'), '. ', a(`${t.sources}: Mapzen Terrain Tiles`, TERRAIN), '. Talentless Studio.');
  return [
    ...t.aboutText({ city: `${number(inside.buildings)} ${t.buildings(inside.buildings)}`, around: number(map.buildings - inside.buildings), known: number(inside.buildings - inside.guessed), date: date(timestamp, tongue) }),
    t.controls,
    links,
  ];
});

// a button that was pressed before this program was there
const { eager } = window;
if (eager) {
  removeEventListener('click', eager, true);
  eager.button?.click();
}

try {
  await started;
} catch (error) {
  ui.message(ui.text.offline);
  throw error;
}
lighten();
Object.assign(window, { app: { city, rig, view, ui, climate, setDay, setSmog, setClimate, outside, goOut, get down() { return outside.down; } } });
if (shot) await import('./shot.ts').then(({ shoot }) => shoot(shot, asked.get('size'), { city, rig, view, climate, outside }));
else {
  // whoever was quicker than the first picture is on the way already, and that counts more than a link
  if (!rig.flying) rig.set({});
  requestAnimationFrame(frame);
  canvas.classList.add('ready');
  city.want = (t) => Math.hypot(t.x + 1000 - rig.pose.x, t.y + 1000 - rig.pose.y);
  city.pull();
  if (link.eggs) void hunt.open();
  if (fresh) void open(link);
  void city.addMarks().then(() => city.addSmallRoads()).then(() => index()).then(() => hunt.tease(fresh && !link.pose)).then(() => outside.ahead());
}

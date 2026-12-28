/** Everything that is needed down there, in one piece: the page loads it when somebody wants to go out. */
import type { PerspectiveCamera } from 'three';
import type { City } from '../city/city.ts';
import { ROPES } from '../city/glsl.ts';
import type { When } from '../city/climate.ts';
import type { View } from '../city/view.ts';
import { type Egg, type Eggs, type Kind, type Note, type Said, type Stop, type Wonder } from '../eggs.ts';
import type { Way } from '../link.ts';
import type { Names } from '../search.ts';
import { type Deed, number, TEXT, type Text, type Tongue } from '../ui/text.ts';
import { Apples } from './apples.ts';
import { Eagle } from './birds.ts';
import { Drive } from './drive.ts';
import { Hands } from './hands.ts';
import { type How, Hud } from './hud.ts';
import { along, type Lift, Lifts, Ride, type Rope } from './lifts.ts';
import { sightsOf, swathsOf } from './sights.ts';
import { lengthOf, namesOf as runNames, Pair, placeOn, RUN, type Run, runAt, Ski } from './ski.ts';
import type { Address } from './signs.ts';
import { type Ears, Sound } from './sound.ts';
import { Street } from './street.ts';
import { between, clearest, Handover, lens, look, type Mover, sightOf, spot, type Stand, turned, Walk } from './walk.ts';
import { type Sight, Watch } from './watch.ts';
import { Wings } from './wings.ts';
import type { Wonders } from './wonders.ts';

/** A way over the map and down again somewhere else. */
export interface Trip {
  /** not over the map but under the ground: the station */
  under?: Names;
  /** nobody has said where to look */
  loose?: boolean;
  /** not on foot there */
  way?: Way;
  over?: number;
  /** what somebody is going to see; they do not stand there, they are shown around */
  sight?: Sight;
}
/** What the page does for somebody in the street. */
export interface Page {
  text: () => Text;
  tongue: () => Tongue;
  travel: (to: Stand, trip?: Trip) => Promise<boolean>;
  toMap: () => void;
  /** the light for a picture that somebody is shown; null = back to what they had */
  lit: (show: NonNullable<Wonder['show']> | null) => void;
  /** the list of everything that is hidden */
  eggs: () => void;
  /** a link to one of these things, or to where somebody is, and the button that says when it can be pasted */
  send: (egg: Egg | null, button: string) => void;
  weather: () => void;
  /** somebody wants to ski and there is no snow */
  winter: () => void;
  photo: () => void;
  /** the words on new buttons */
  speak: () => void;
  /** something has to be drawn */
  wake: () => void;
  /** the picture has changed for good: the address bar should know */
  remember: () => void;
}

/** One place where a guide leads: a stop of the tour, an apple, a surprise. */
interface Stage {
  said: Said & { id: string; kind?: Kind };
  to: Stand;
  /** none = somebody stands there and looks for themselves */
  sight?: () => Sight;
  show?: Wonder['show'];
  /** it is there only when somebody says so, see wonders.ts */
  wonder?: string;
}
/** What one can ride there: public/data/rides.json. */
export interface Rides {
  lifts: Lift[];
  runs: Run[];
  metro: Station[];
}
interface Station {
  names: [ru: string, kk: string, en: string];
  x: number;
  y: number;
  doors: number[];
}

const RAD = Math.PI / 180;
/** Higher than this nobody sees the street from the air, metres. */
export const HIGH = 400;
/** 1 in the street, 0 from so high up that one sees what the map shows. */
export const nearness = (over: number) => Math.min(Math.max(1.6 - over / 380, 0), 1);
/** How near an apple has to be: for a hand and for a beak. */
const HAND = 2.6;
const BEAK = 9;
/** How near a station has to be to take the next cabin there. */
const DOORWAY = 24;
const namesOf = ([ru, kk, en]: [string, string, string]): Names => ({ ru, kk: kk || ru, en: en || ru });
/** Nearer than this a guide flies over the roofs and not over the map, metres. */
const HOP = 420;
/** The light in which an egg is shown: the city is worth more by day. */
const PLAIN = { time: 'day' } as const;
/** in the list of rides, after the cable cars */
const SLOPE: Names = { ru: TEXT.ru.slope, kk: TEXT.kk.slope, en: TEXT.en.slope };

export class Down {
  readonly street: Street;
  readonly hands: Hands;
  readonly walk: Walk;
  readonly wings: Wings;
  readonly ride: Ride;
  readonly drive: Drive;
  readonly ski: Ski;
  readonly watch: Watch;
  readonly apples: Apples;
  /** whoever walks, flies and rides about there; they come after the visitor has arrived */
  wonders: Wonders | null = null;
  readonly hud: Hud;
  how: How = 'walk';
  private eagle: Eagle;
  /** made when somebody asks for it: a page may not make a noise by itself */
  private sound: Sound | null = null;
  private audible = false;
  private around: Pick<Ears, 'floor' | 'water' | 'leaves'> = { floor: 'stone', water: 99, leaves: 0 };
  private city: City;
  private camera: PerspectiveCamera;
  private page: Page;
  private calm: boolean;
  private phone: boolean;
  private change = new Handover();
  private stops: Stop[] = [];
  private metro: Station[] = [];
  lifts: Lifts | null = null;
  /** the ones that have a name: only those are in the list */
  private ropes: Rope[] = [];
  private runs: Run[] = [];
  /** made when somebody puts them on */
  private pair: Pair | null = null;
  /** the note that is open, and from where it was opened */
  private open: Egg | null = null;
  /** an apple does not open twice while somebody stands there */
  private passed: Egg | null = null;
  private eggs: Eggs;
  /** `left` of `whole` seconds at this stop, `idle` = somebody looks around by themselves */
  private guide: { stages: Stage[]; stop: number; left: number; whole: number; idle: number; paused: boolean } | null = null;
  /** everything that is hidden, in the order in which it is shown */
  private parade: { ids: string[]; stages: Stage[] } | null = null;
  /** somebody waits for the end of a flight over the roofs */
  private landed: ((well: boolean) => void) | null = null;
  /** degrees to turn by itself, towards something */
  private turn: { heading: number; pitch: number } | null = null;
  private fresh = 0;
  private told = new Set<string>();
  /** when they have landed, milliseconds */
  private came = 0;

  constructor(city: City, view: View, camera: PerspectiveCamera, canvas: HTMLCanvasElement, base: string, phone: boolean, calm: boolean, eggs: Eggs, { lifts, runs, metro }: Rides, page: Page) {
    const { stops } = eggs.written;
    [this.city, this.camera, this.page, this.calm, this.phone, this.stops, this.eggs] = [city, camera, page, calm, phone, stops, eggs];
    const sights = sightsOf(city.marks.filter((m) => m.id !== 'yurt'), stops);
    const swaths = lifts.flatMap((l) => swathsOf(l.points));
    // nothing hides the open door of the yurt
    const yurt = city.marks.find((m) => m.id === 'yurt');
    if (yurt) swaths.push(...swathsOf([yurt.x, yurt.y, yurt.x + 16, yurt.y + 18]));
    // the woods of the map are cut along the same lines; every rope is straight but for a few metres
    lifts.slice(0, ROPES).forEach(({ points: p }, i) => city.uniforms.uRopes.value[i].set(p[0], p[1], p.at(-2)!, p.at(-1)!));
    this.street = new Street(city, view.renderer, base, phone ? { texels: 256, cells: 25, stuff: 512, shadow: 1024, life: { cars: 44, cars_: 230, people: 34, people_: 90 }, sights, swaths } : { texels: 512, cells: 50, stuff: 1024, shadow: 2048, life: { cars: 100, cars_: 330, people: 80, people_: 150 }, sights, swaths });
    const { street } = this;
    const height = (x: number, y: number) => street.height(x, y);
    this.hands = new Hands(canvas);
    this.drive = new Drive(this.hands, { height, room: (x, y) => street.room(x, y) }, () => street.life.traffic.cars, calm);
    street.life.own = this.drive;
    this.walk = new Walk(this.hands, { height, room: (x, y) => Math.min(street.room(x, y), this.drive.room(x, y)), icy: (x, y) => street.icy(x, y) }, calm);
    this.wings = new Wings(this.hands, { height, roof: (x, y) => street.roof(x, y) }, calm);
    this.ride = new Ride(this.hands, () => this.lifts, (x, y) => street.roof(x, y), calm);
    this.ski = new Ski(this.hands, { height, room: (x, y) => street.room(x, y), snow: (x, y) => (!this.snowy(x, y) ? 'none' : (runAt(this.runs, x, y)?.far ?? 99) < RUN + 1 ? 'firm' : 'deep') }, calm);
    this.watch = new Watch(this.hands, { height, roof: (x, y) => street.roof(x, y), room: (x, y) => street.room(x, y) }, calm);
    this.ski.onHit = (v) => this.audible && this.sound?.hit(v * 0.7);
    city.fall.onStrike = (far) => this.audible && this.sound?.thunder(far);
    this.ride.onArrive = () => this.alight();
    this.ride.onMast = () => this.audible && this.sound?.clack();
    this.drive.onHit = (v) => this.audible && this.sound?.hit(v);
    street.life.onHonk = (x, y) => this.audible && this.sound?.honkFrom(this.mover.at, x, y);
    street.life.birds.onRise = (x, y, many) => this.audible && this.sound?.wingsFrom(this.mover.at, x, y, many);
    this.eagle = new Eagle(city, street.uniforms);
    document.addEventListener('visibilitychange', () => this.listen());
    this.apples = new Apples(city, street.uniforms, { height, room: (x, y) => street.room(x, y), ready: (x, y) => street.ready(x, y) }, eggs);
    this.hud = new Hud(page.text, page.tongue, {
      air: () => (this.how === 'fly' ? this.land() : this.takeOff()),
      wheel: () => (this.how === 'drive' ? this.leaveCar() : this.how === 'ski' ? this.skisOff() : this.takeCar()),
      weather: page.weather,
      photo: page.photo,
      sound: () => {
        this.audible = !this.audible;
        this.sound ??= new Sound(new AudioContext({ latencyHint: 'interactive' }));
        this.hud.sounds(this.audible);
        this.listen();
      },
      map: () => {
        this.stopTour();
        page.toMap();
      },
      face: () => this.face(),
      eggs: page.eggs,
      tour: () => this.tour(),
      turn: (by) => this.leaf(by),
      pause: () => this.pause(),
      leave: () => this.leaveTour(),
      send: () => page.send(this.showing ?? this.open, 'paper-send'),
      place: (i) => void this.visit(i),
      ride: (i) => void this.toRide(i),
      station: (i) => void this.underground(i),
      speak: page.speak,
    });
    page.speak();
    this.hands.onInput = () => {
      if (this.guide) this.guide.idle = 12;
      this.turn = null;
      page.wake();
    };
    this.hands.onStick = (s) => this.hud.stick(s);
    this.hands.onKey = (code) => {
      if (this.how === 'watch') return this.steer(code);
      if (code === 'Space' && this.how === 'walk') this.walk.jump();
      if (code === 'Space' && this.how === 'ski') this.ski.jump();
      if (code === 'Escape' && this.open) this.shut();
      return false;
    };
    this.hud.onClose = () => this.shut();
    [this.runs, this.metro] = [runs, metro];
    this.lifts = new Lifts(city, street.shadows, street.uniforms, lifts);
    this.ropes = this.lifts.ropes.filter((r) => r.names.ru);
    this.lists();
    this.count();
  }

  private lists(): void {
    this.hud.list({ places: this.stops, rides: [...this.ropes.map((r) => r.names), ...(this.runs.length ? [SLOPE] : [])], metro: this.metro.map((m) => namesOf(m.names)) });
  }

  get mover(): Mover {
    return { walk: this.walk, fly: this.wings, ride: this.ride, drive: this.drive, ski: this.ski, watch: this.watch }[this.how];
  }

  get moving(): boolean {
    return this.mover.moving || this.change.running || this.turn !== null || this.guide !== null;
  }

  /** Metres over the ground. */
  get over(): number {
    const { how, wings, ride, watch, city } = this;
    return how === 'fly' ? wings.over : how === 'ride' ? ride.z - city.height(ride.at.x, ride.at.y) : how === 'watch' ? watch.over : 1.7;
  }

  get near(): number {
    return nearness(this.over);
  }

  /** What a link says: somebody who opens it has no cabin and no car, but sees the same. */
  get way(): Way {
    return this.how === 'fly' || (this.how === 'ride' && this.over > 6) ? 'fly' : 'walk';
  }

  /** Loud or silent: a page in the background and somebody over the map hear nothing. */
  private listen(): void {
    const { sound } = this;
    if (!sound) return;
    const ctx = sound.ctx as AudioContext;
    const on = this.audible && this.hands.on && !document.hidden;
    if (on) void ctx.resume();
    sound.loud(on ? 0.9 : 0, on ? 0.25 : 0.1);
    // a moment later nothing is left to be cut off
    if (!on) window.setTimeout(() => !(this.audible && this.hands.on && !document.hidden) && void ctx.suspend(), 700);
  }

  /** Somebody has arrived and may move. `shown` = they are led around. */
  begin(way: Way = 'walk', over = 60, shown = false): void {
    this.hands.rest();
    this.hands.on = true;
    this.hud.show(true);
    this.listen();
    this.count();
    if (way === 'fly') {
      this.wings.start(this.walk.at, over);
      this.goes('fly');
    } else this.goes(shown ? 'watch' : 'walk');
    this.fresh = 0;
    this.came = performance.now();
    void this.surprises().catch(() => null);
    const { hints } = this.page.text();
    // they have said good-bye to the guide on the way
    if (shown && !this.guide) this.alone();
    else if (shown) return this.tell('show', hints.show);
    if (!this.guide) this.tell(way, this.phone ? (way === 'fly' ? hints.flyTouch : hints.touch) : way === 'fly' ? hints.flyKeys : hints.keys);
    // they have learned to walk: now they may learn what for
    if (way === 'walk') window.setTimeout(() => this.hands.on && !this.guide && !this.eggs.found.size && this.tell('apples', hints.apples(this.apples.notes.length)), 9500);
  }

  private tell(what: string, text: string, seconds?: number): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    this.hud.hint(text, seconds);
  }

  end(): void {
    this.hands.on = false;
    this.hands.rest();
    this.hud.show(false);
    this.eagle.visible = false;
    this.listen();
    this.open = null;
    this.change.stop();
    this.landed?.(false);
    this.landed = null;
    this.apples.hide();
    this.wonders?.hide();
    this.lifts?.hide();
    this.dismount();
    this.drive.there = false;
  }

  private goes(how: How): void {
    this.how = how;
    // nobody walks who is shown around: both thumbs look
    this.hands.still = how === 'watch';
    this.hud.moves(how);
  }

  /** From the words of one language to another. */
  speak(): void {
    this.hud.speak();
  }

  // ------------------------------------------------------------ in the air

  private takeOff(): void {
    this.stopTour();
    this.change.start(this.camera, this.calm ? 0 : 1.5);
    this.wings.start(this.walk.at);
    this.goes('fly');
    const { hints } = this.page.text();
    this.tell('fly', this.phone ? hints.flyTouch : hints.flyKeys);
    this.page.wake();
  }

  private land(): void {
    const { at } = this.wings;
    const far = Math.min(this.wings.over * 0.8, 60);
    const to = { x: at.x + Math.sin(at.heading * RAD) * far, y: at.y + Math.cos(at.heading * RAD) * far, heading: at.heading, pitch: 2 };
    if (this.wings.over > HIGH * 0.8 || !this.street.ready(to.x, to.y)) {
      void this.page.travel(to, { loose: true });
      return;
    }
    this.change.start(this.camera, this.calm ? 0 : 1.1 + Math.min(this.wings.over / 90, 1.8));
    this.afoot(to);
    this.outlook();
  }

  private afoot(to: Stand): void {
    this.walk.stand(to);
    this.walk.free();
    this.hands.rest();
    this.goes('walk');
    this.page.remember();
  }

  // ------------------------------------------------------------ cable cars

  /** To the lower station of a cable car and into the next cabin. */
  private async toRide(i: number): Promise<void> {
    this.stopTour();
    const rope = this.ropes[i];
    if (!rope) return this.toSlope();
    const [x, y] = rope.posts[0];
    if (!this.hands.on || Math.hypot(this.walk.at.x - x, this.walk.at.y - y) > 60) await this.page.travel({ x, y, heading: along(rope, 0, 1).heading, pitch: 6 });
    if (this.how === 'walk' && Math.hypot(this.walk.at.x - x, this.walk.at.y - y) < 90) this.board(rope, true);
  }

  private board(rope: Rope, up: boolean): void {
    this.shut();
    this.change.start(this.camera, this.calm ? 0 : 1.2);
    this.hands.rest();
    this.ride.start(rope, up);
    this.goes('ride');
    const { hints } = this.page.text();
    this.tell('ride', this.phone ? hints.rideTouch : hints.rideKeys);
    this.page.wake();
  }

  /** Out of the cabin: where it arrives, or, for those who have seen enough, at the nearer station. */
  private alight(): void {
    const to = { ...this.ride.station(), pitch: 2 };
    this.ride.leave();
    if (!this.street.ready(to.x, to.y)) {
      this.goes('walk');
      void this.page.travel(to, { loose: true });
      return;
    }
    this.change.start(this.camera, this.calm ? 0 : 1.2);
    this.afoot(to);
    this.outlook();
  }

  // ------------------------------------------------------------ on skis

  /** Snow deep enough to slide on. */
  private snowy(x: number, y: number): boolean {
    return this.city.height(x, y) > this.city.uniforms.uGrass.value.w + 60;
  }

  /** To the top of the longest run, and there is winter. */
  private async toSlope(): Promise<void> {
    const run = this.runs.reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a));
    // where it has left the houses around the cable car behind
    const { x, y, heading } = placeOn(run, 48);
    if (!this.snowy(x, y)) this.page.winter();
    await this.page.travel({ x, y, heading, pitch: -4 });
    if (this.how === 'walk' && Math.hypot(this.walk.at.x - x, this.walk.at.y - y) < 40) this.skisOn();
  }

  private skisOn(): void {
    const { ski, walk, street, city } = this;
    const { at } = walk;
    this.shut();
    this.stopTour();
    this.pair ??= new Pair(city, street.shadows, street.uniforms, (x, y) => street.surface(x, y));
    const run = runAt(this.runs, at.x, at.y);
    this.change.start(this.camera, this.calm ? 0 : 0.9);
    ski.start({ x: at.x, y: at.y, heading: clearest((x, y) => street.room(x, y), at.x, at.y, run && run.far < 60 ? run.heading : at.heading) });
    this.hands.rest();
    this.goes('ski');
    const { hints } = this.page.text();
    this.tell('ski', this.phone ? hints.skiTouch : hints.skiKeys);
    this.page.wake();
  }

  private skisOff(): void {
    this.pair?.show(null, this.camera);
    this.change.start(this.camera, this.calm ? 0 : 0.8);
    this.afoot({ ...this.ski.at, pitch: 2 });
  }

  // ------------------------------------------------------------ at the wheel

  /** Into the car one has left here, or into one that waits on the nearest street. */
  private takeCar(): void {
    const { drive, street, page } = this;
    const { at } = this.walk;
    this.stopTour();
    const mine = drive.there && drive.room(at.x, at.y) < 4;
    const to = mine ? { x: drive.at.x, y: drive.at.y, heading: drive.heading } : street.life.traffic.lane(at.x, at.y, at.heading);
    if (!to) return this.hud.hint(page.text().noRoad, 6);
    this.shut();
    this.change.start(this.camera, this.calm ? 0 : 1.3);
    drive.start(to);
    this.hands.rest();
    this.goes('drive');
    const { hints } = page.text();
    this.tell('drive', this.phone ? hints.driveTouch : hints.driveKeys);
    page.wake();
  }

  private leaveCar(): void {
    const { drive } = this;
    drive.speed = 0;
    drive.braking = false;
    const h = drive.heading * RAD;
    const side = drive.kind.wide / 2 + 0.75;
    this.change.start(this.camera, this.calm ? 0 : 1);
    this.afoot({ x: drive.at.x - Math.cos(h) * side, y: drive.at.y + Math.sin(h) * side, heading: drive.at.heading, pitch: 2 });
  }

  // ------------------------------------------------------------ places

  private async visit(i: number): Promise<void> {
    this.stopTour();
    const stop = this.stops[i];
    await this.page.travel(stop);
  }

  private async underground(i: number): Promise<void> {
    const station = this.metro[i];
    this.stopTour();
    this.hud.tunnel(namesOf(station.names));
    if (this.audible) this.sound?.metro();
    const { at } = this.walk;
    const door = this.door(station, at.x, at.y);
    try {
      await Promise.all([this.page.travel({ ...door, pitch: 3 }, { under: namesOf(station.names) }), new Promise((r) => setTimeout(r, 2600))]);
    } finally {
      this.hud.tunnel(null);
    }
  }

  /** The way out that is nearest to where somebody has come from; they look to the south. */
  private door(s: Station, x: number, y: number): { x: number; y: number; heading: number } {
    let best = { x: s.x, y: s.y, heading: 180 };
    let least = Infinity;
    for (let i = 0; i < s.doors.length; i += 2) {
      const d = Math.hypot(s.doors[i] - x, s.doors[i + 1] - y);
      if (d < least) [least, best] = [d, { x: s.doors[i], y: s.doors[i + 1], heading: 180 }];
    }
    return best;
  }

  /** From the first page straight into something. */
  act(deed: Exclude<Deed, 'sky'>): void {
    const stop = (id: string) => this.stops.find((s) => s.id === id) ?? this.stops[0];
    const { page } = this;
    if (deed === 'tour') this.tour();
    else if (deed === 'fly') void page.travel({ ...stop('khan-shatyr'), heading: 100, pitch: 2 }, { way: 'fly', over: 130 });
    else void page.travel(stop('opera')).then(() => this.how === 'walk' && this.hands.on && this.takeCar());
  }

  // ------------------------------------------------------------ shown around

  private tour(): void {
    void this.lead(this.stops.map((s) => ({ said: s, to: s })), 0);
  }

  /** Everything that is hidden, or one of these things and then the rest. `still` = somebody has come for this one: it goes on when they want it to. */
  show(id: string | null = null, still?: boolean): void {
    const { ids, stages } = (this.parade ??= this.order());
    void this.lead(stages, Math.max(id ? ids.indexOf(id) : 0, 0), still);
  }

  /** The hidden thing that a guide is showing: whoever copies the address then means this one. */
  get showing(): Egg | null {
    const said = this.guide?.stages[this.guide.stop].said;
    return said?.kind ? (said as Egg) : null;
  }

  /** Whoever moves comes first, then every apple and after it the nearest one that has not been shown. */
  private order(): { ids: string[]; stages: Stage[] } {
    const { wonders, notes } = this.eggs.written;
    const row: Egg[] = [...wonders];
    const rest = new Set<Note>(notes);
    for (let at: Egg | undefined = notes[0]; at && rest.size; ) {
      if (rest.delete(at as Note)) row.push(at);
      let [next, least]: [Note | undefined, number] = [undefined, Infinity];
      for (const n of rest) {
        const d = Math.hypot(n.x - at.x, n.y - at.y);
        if (d < least) [next, least] = [n, d];
      }
      at = next;
    }
    return { ids: row.map((e) => e.id), stages: row.map((e) => this.stageOf(e)) };
  }

  private stageOf(egg: Egg): Stage {
    const to = { x: egg.x, y: egg.y, heading: 180, pitch: 0 };
    if (egg.kind === 'wonder') return { said: egg, to, sight: () => this.wonders!.sight(egg.id), show: { ...(egg as Wonder).when, ...(egg as Wonder).show }, wonder: egg.id };
    const { look: [from, far, high] } = egg as Note;
    // the apple may have moved out of a hedge
    const at = () => ({ x: egg.x, y: egg.y, z: this.street.height(egg.x, egg.y) });
    return { said: egg, to: { ...to, heading: (from + 180) % 360 }, sight: () => ({ at, middle: 1.25, from, far, high }), show: PLAIN };
  }

  private async lead(stages: Stage[], stop: number, paused = this.guide?.paused ?? false): Promise<void> {
    if (stop < 0 || stop >= stages.length) return this.leaveTour();
    this.shut();
    const guide = { stages, stop, left: Infinity, whole: 1, idle: 0, paused };
    this.guide = guide;
    const { hud, page } = this;
    const { said, sight, show, wonder } = stages[stop];
    hud.guided(true);
    hud.waits(paused);
    hud.clock(0);
    // there is something to read on the way
    hud.paper(said, [stop + 1, stages.length]);
    this.watch.aim = hud.free;
    if (show) page.lit(show);
    const began = performance.now();
    if (wonder) await this.surprises().catch(() => null);
    if (this.guide !== guide) return;
    if (wonder && !this.wonders) return this.lead(stages, stop + 1);
    // the last one stays until nobody looks at it any more
    const now = wonder ? [wonder] : [];
    this.wonders?.show([...now, ...this.wonders.shown.slice(0, 1)]);
    const seen = sight?.();
    // some of them are somewhere else by now
    const there = await this.reach({ ...stages[stop].to, ...(seen && { x: seen.at().x, y: seen.at().y }) }, seen);
    if (this.guide !== guide) return;
    // they have chosen something else on the way, or the line is lost
    if (!there) return this.stopTour();
    this.wonders?.show(now);
    this.eggs.shown.add(said.id);
    const words = said[page.tongue()][1].length / 15;
    guide.whole = guide.left = Math.max(6.5, 5 + words - (performance.now() - began) / 1600);
    const next = stages[stop + 1];
    if (next) this.street.ahead(next.to.x, next.to.y);
  }

  /** To the next place: over the roofs when it is near, else over the map. */
  private async reach(to: Stand, sight?: Sight): Promise<boolean> {
    const { at } = this.mover;
    const far = Math.hypot(to.x - at.x, to.y - at.y);
    if (!sight || !this.hands.on || far > HOP || this.over > 80) return this.page.travel(to, { sight });
    this.change.start(this.camera, this.calm ? 0 : 1.5 + far / 170, far * 0.2);
    this.dismount();
    this.watch.start(sight);
    this.goes('watch');
    this.page.wake();
    this.landed?.(false);
    return new Promise<boolean>((done) => (this.landed = done));
  }

  /** The cabin goes on empty, the skis are gone, the car stays where it is. */
  private dismount(): void {
    this.ride.leave();
    this.pair?.show(null, this.camera);
    this.drive.speed = 0;
    this.drive.braking = false;
  }

  private leaf(by: number): void {
    const { guide } = this;
    if (guide) void this.lead(guide.stages, Math.max(guide.stop + by, 0));
  }

  private pause(): void {
    const { guide } = this;
    if (!guide) return;
    guide.paused = !guide.paused;
    this.hud.waits(guide.paused);
    this.page.wake();
  }

  /** The keys of somebody who is shown around. True = the guide has heard it. Whoever leaves with a key that walks walks on with it. */
  private steer(code: string): boolean {
    if (code === 'ArrowRight' || code === 'ArrowLeft') this.leaf(code === 'ArrowRight' ? 1 : -1);
    else if (code === 'Space') this.pause();
    else {
      if (/^(Escape|Key[WASD]|ArrowUp)$/.test(code)) this.leaveTour();
      return false;
    }
    return true;
  }

  /** Nobody is shown around any more; where they are they see for themselves. */
  stopTour(): void {
    if (!this.guide) return;
    this.guide = null;
    this.hud.guided(false);
    this.hud.paper(null);
    this.wonders?.show([]);
    this.page.lit(null);
  }

  /** On one's own feet, there where the eye was. */
  leaveTour(): void {
    const { guide } = this;
    this.stopTour();
    // whoever is still on the way there lands on their feet, see begin()
    if (guide && this.how === 'watch' && this.hands.on) this.alone();
  }

  private alone(): void {
    const { watch } = this;
    const to = { x: watch.at.x, y: watch.at.y, heading: watch.at.heading, pitch: Math.min(Math.max(watch.at.pitch, -5), 12) };
    if (!this.street.ready(to.x, to.y)) return void this.page.travel(to, { loose: true });
    this.change.start(this.camera, this.calm ? 0 : 1);
    this.afoot(to);
  }

  /** Those who walk about have a file of their own: nobody waits for it who only wants to go out. */
  surprises(): Promise<void> {
    return (this.calling ??= import('./wonders.ts').then(
      async ({ Wonders }) => {
        const { city, street } = this;
        const made = (city.made = []);
        const wonders = new Wonders(city, street, this.eggs.written.wonders, this.lifts, this.phone);
        city.made = null;
        // whatever is drawn before its shaders are ready stops the picture
        await street.expect(made);
        this.wonders = wonders;
      },
      (error) => {
        this.calling = null;
        throw error;
      },
    ));
  }
  private calling: Promise<void> | null = null;

  /** Somebody has said the word that calls everybody together: fireworks over the Square. */
  feast(): void {
    const egg = this.eggs.written.wonders.find((w) => w.id === 'salute');
    if (!egg) return;
    this.take(egg);
    void this.lead([this.stageOf(egg)], 0);
  }

  // ------------------------------------------------------------ apples

  private count(): void {
    this.hud.eaten(...this.eggs.count());
  }

  /** Turns to the nearest apple that is left. */
  private face(): void {
    const { at } = this.mover;
    const next = this.apples.left(at.x, at.y)[0];
    if (next) this.turn = { heading: Math.atan2(next.note.x - at.x, next.note.y - at.y) / RAD, pitch: this.how === 'walk' ? 2 : at.pitch };
  }

  north(): void {
    this.turn = { heading: 0, pitch: this.how === 'walk' ? 5 : this.mover.at.pitch };
  }

  private shut(): void {
    this.passed = this.open ?? this.passed;
    this.open = null;
    if (!this.guide) this.hud.paper(null);
  }

  private pick(): void {
    const { apples, how, open, wonders, eggs } = this;
    const { at } = this.mover;
    if (this.guide) return;
    const met = wonders?.met(this.camera);
    // whoever has been found tells it again to somebody who comes up to them
    if (met && met !== open && met !== this.passed && (!eggs.found.has(met.id) || (how === 'walk' && Math.hypot(met.x - at.x, met.y - at.y) < 7))) return this.unfold(met);
    const heard = open?.kind === 'wonder' ? wonders!.reach(open.id) * 1.7 + 8 : how === 'fly' ? 130 : 16;
    if (open && Math.hypot(open.x - at.x, open.y - at.y) > heard) this.shut();
    if (how === 'ride') return;
    const reach = how === 'fly' ? (this.wings.over < 14 ? BEAK : 0) : how === 'drive' || how === 'ski' ? HAND + 2 : HAND;
    const note = apples.at(at.x, at.y, reach);
    if (this.passed && Math.hypot(this.passed.x - at.x, this.passed.y - at.y) > (this.passed.kind === 'wonder' ? 60 : reach + 4)) this.passed = null;
    // a core tells its story again to somebody who walks up to it, not to everybody who rushes by
    if (note && note !== this.open && note !== this.passed && (how === 'walk' || !eggs.found.has(note.id))) this.unfold(note);
  }

  /** The words of what somebody has come to. */
  private unfold(egg: Egg): void {
    this.open = egg;
    this.take(egg);
    this.hud.paper(egg);
  }

  private take(egg: Egg): void {
    if (!this.eggs.take(egg.id)) return;
    if (this.audible) this.sound?.dombra();
    this.count();
    this.page.remember();
    const [found, all] = this.eggs.count();
    if (found < all) return;
    // the whole city knows it
    this.hud.hint(this.page.text().allFound, 20);
    const { at } = this.mover;
    this.wonders?.treats().salute(at.x + Math.sin(at.heading * RAD) * 130, at.y + Math.cos(at.heading * RAD) * 130, 45);
  }

  // ------------------------------------------------------------ every frame

  step(dt: number, sky: When): { x: number; y: number; far: number; reach: number } {
    const { mover, street, turn, guide, camera } = this;
    if (turn) {
      const k = 1 - Math.exp(-dt * (this.calm ? 60 : 4));
      const d = turned(mover.at.heading, turn.heading);
      mover.at.heading += d * k;
      mover.at.pitch += (turn.pitch - mover.at.pitch) * k;
      if (Math.abs(d) < 0.3) this.turn = null;
    }
    if (guide) {
      if (guide.idle > 0) guide.idle -= dt;
      else if (!guide.paused) {
        // somebody who listens to a guide looks around a little
        if (!this.calm && Number.isFinite(guide.left) && this.how === 'walk') mover.at.heading += dt * 1.1 * Math.cos(guide.left * 0.45);
        guide.left -= dt;
        if (guide.left < 0) void this.lead(guide.stages, guide.stop + 1);
      }
    }
    this.lifts?.run(dt);
    mover.step(dt);
    mover.place(camera);
    this.change.step(dt, camera);
    if (this.landed && !this.change.running) {
      this.landed(true);
      this.landed = null;
    }
    // over the roofs the streets come and go with the eye
    const at = this.change.flying ? { x: camera.position.x, y: camera.position.y, heading: mover.at.heading, pitch: mover.at.pitch } : mover.at;
    const { over } = this;
    if (this.how !== 'walk') Object.assign(this.walk.at, { x: at.x, y: at.y, heading: at.heading });
    if (over < HIGH) {
      street.life.sky(sky);
      street.life.driven = this.how === 'drive';
      street.life.aside = this.how === 'watch' ? 3.8 : 1.5;
      street.life.visitor = this.how === 'drive' ? this.drive.obstacle : this.how === 'walk' || this.how === 'ski' ? { x: at.x, y: at.y, vx: 0, vy: 0, long: 0.25, half: 0.25 } : null;
      street.update(at.x, at.y, camera, dt);
    } else if (street.open && over > HIGH * 1.15) street.leave();
    this.lifts?.update(camera);
    if (this.how === 'ski') this.pair?.show(this.ski, camera);
    if (this.how === 'walk' && this.walk.skates) this.tell('skate', this.page.text().hints.skate);
    const { eagle, wings } = this;
    // the eyes of whoever takes off are still inside of it
    const out = this.how === 'fly' ? Math.hypot(camera.position.x - at.x, camera.position.y - at.y, camera.position.z - wings.z) - 1 : 0;
    eagle.visible = out > 0;
    if (eagle.visible) eagle.place(at.x, at.y, wings.z, wings.body.heading, wings.body.pitch, this.calm ? 0 : wings.body.bank, wings.effort, wings.beat, Math.min(out / 1.8, 1));
    // no rain through the roof of a cabin
    this.city.fall.dry = this.how === 'ride' ? 1.7 : 0;
    if (this.audible) this.sound?.hear(this.ears(sky), dt);
    this.apples.update(camera);
    this.wonders?.step(dt, camera, sky);
    this.pick();
    this.hud.pace(this.how === 'drive' ? Math.abs(this.drive.speed) * 3.6 : this.how === 'ski' ? this.ski.speed * 3.6 : null);
    this.fresh -= dt;
    if (this.fresh < 0) {
      this.fresh = 0.2;
      this.look();
    }
    const h = at.heading * RAD;
    const far = 160 + over * 2;
    return { x: at.x + Math.sin(h) * far, y: at.y + Math.cos(h) * far, far, reach: Math.min(640 + over * 6, 6000) };
  }

  private ears({ hour, season, weather }: When): Ears {
    const { how, walk, wings, drive, ride, ski, lifts, street } = this;
    const { x, y, heading } = this.mover.at;
    const speed = how === 'fly' ? wings.speed : how === 'drive' ? drive.speed : how === 'ski' ? ski.speed : how === 'ride' ? (lifts?.taken?.rope.pace ?? 0) * (lifts?.rate ?? 0) : 0;
    const high = how === 'fly' ? wings.z : how === 'ride' ? ride.z : street.height(x, y);
    return { how, x, y, heading, over: this.over, high, hour, season, weather, ...this.around, steps: walk.steps, pace: walk.pace, cars: street.life.traffic.cars, speed, effort: how === 'fly' ? wings.effort : how === 'ski' ? (ski.lift ? 0 : ski.edge) : drive.effort, beat: wings.beat };
  }

  /** What the plates say; five times a second is enough. */
  private look(): void {
    const { hud, street, apples, city, guide } = this;
    const { at } = this.mover;
    if (guide) {
      hud.clock(Number.isFinite(guide.left) ? 1 - Math.max(guide.left, 0) / guide.whole : 0);
      this.watch.aim = hud.free;
    }
    if (this.audible) {
      const floor = street.floor(at.x, at.y);
      // the roads are cleared, the rest is not
      this.around = { floor: this.walk.skates ? 'ice' : city.height(at.x, at.y) > city.uniforms.uGrass.value.w && floor !== 'stone' ? 'snow' : floor, water: street.water(at.x, at.y), leaves: street.leaves(at.x, at.y) };
    }
    const { signs } = street;
    const plate = this.over < 60 ? signs.nearest(at.x, at.y) : null;
    const address: Address = plate && signs.address ? signs.address(plate.tile, plate.slot) : null;
    const mark = city.marks.find((m) => m.id !== 'yurt' && Math.hypot(m.x - at.x, m.y - at.y) < m.radius + 45);
    const run = this.how === 'ski' || this.how === 'walk' ? runAt(this.runs, at.x, at.y) : null;
    if (mark) hud.here(mark.names, null, 0);
    // on a run of the resort: its name, and how high one still is
    else if (run && run.far < RUN && runNames(run.run)) hud.here(runNames(run.run), this.page.text().metres(number(street.height(at.x, at.y))), 0);
    else hud.here(address?.names ?? null, address?.number ?? null, this.how === 'fly' ? this.wings.z : this.how === 'ride' ? this.ride.z : street.height(at.x, at.y));
    const left = apples.left(at.x, at.y);
    const bearing = (n: Egg) => Math.atan2(n.x - at.x, n.y - at.y) / RAD;
    hud.nearest(left.length ? Math.round(left[0].d) : null, left.length ? turned(at.heading, bearing(left[0].note)) : 0);
    // whoever walks about is more than an apple: blue, and first
    const dots = (this.wonders?.around(500) ?? []).filter(({ wonder }) => !this.eggs.found.has(wonder.id)).map(({ wonder, d }) => ({ bearing: bearing(wonder), far: d / 500, wonder: true }));
    hud.radar([...dots.slice(0, 2), ...left.filter((n) => n.d < 500).map(({ note, d }) => ({ bearing: bearing(note), far: d / 500 }))].slice(0, 6));
    if (!guide) this.riddle();
    this.offers();
  }

  /** Somebody is near a surprise that they have not found: the city whispers, once. */
  private riddle(): void {
    const { hud, eggs } = this;
    const { at } = this.mover;
    if (hud.hinting || hud.reading || performance.now() - this.came < 14000) return;
    const near = eggs.written.wonders.find((w) => !eggs.found.has(w.id) && !this.told.has(w.id) && Math.hypot(w.x - at.x, w.y - at.y) < 330);
    if (near) this.tell(near.id, this.page.text().hints.near(near.riddle[this.page.tongue()]), 14);
  }

  /** What can be done only here. */
  private offers(): void {
    const { hud, metro, how, lifts } = this;
    const { at } = this.mover;
    const t = this.page.text();
    if (how === 'ride') return hud.offer(t.leaveRide, () => this.alight());
    if (how === 'drive' && Math.abs(this.drive.speed) < 1.5) return hud.offer(t.otherCar, () => this.drive.change());
    if (how === 'walk' && this.drive.there && this.drive.room(at.x, at.y) < 2.5) return hud.offer(t.drive, () => this.takeCar());
    if (how === 'ski' && this.ski.speed > 3) return hud.offer(null);
    const run = how === 'walk' && !this.guide && this.snowy(at.x, at.y) ? runAt(this.runs, at.x, at.y) : null;
    const slope = run && run.far < RUN + 9;
    if ((how === 'walk' || how === 'ski') && !this.guide) {
      for (const r of lifts?.ropes ?? []) {
        for (const up of [true, false]) {
          const [x, y] = r.posts[up ? 0 : r.posts.length - 1];
          // whoever has come up here wants to go down by himself
          if (!up && (slope || how === 'ski')) continue;
          if (!r.chairs && Math.hypot(x - at.x, y - at.y) < DOORWAY) return hud.offer(t.board, () => this.board(r, up));
        }
      }
      if (slope) return hud.offer(t.skisOn, () => this.skisOn());
      for (const s of metro) {
        for (let i = 0; i < s.doors.length; i += 2) if (Math.hypot(s.doors[i] - at.x, s.doors[i + 1] - at.y) < 14) return hud.offer(t.metro, () => hud.where('metro'));
      }
    }
    hud.offer(null);
  }

  /** In front of the plate of a house, looking at it. */
  before(tile: number, slot: number): Stand | null {
    const plate = this.street.signs.plateOf(tile, slot);
    if (!plate) return null;
    const room = (x: number, y: number) => this.street.room(x, y);
    const [sin, cos] = [Math.sin(plate.turn), Math.cos(plate.turn)];
    // as far away as the street allows
    let far = 3;
    for (let d = 2; d <= 15; d += 0.5) if (room(plate.x + sin * d, plate.y + cos * d) > 0.8) far = d;
    return { x: plate.x + sin * far, y: plate.y + cos * far, heading: (plate.turn / RAD + 180 + 360) % 360, pitch: 9 };
  }

  /** The nearest free spot for somebody who comes from above; `anywhere` = no matter where they look. */
  settle(to: Stand, anywhere = false, sight: Sight | null = null): void {
    if (sight) return this.watch.start(sight);
    const at = { ...to, ...(anywhere && this.street.exit(to.x, to.y)) };
    this.walk.stand(at);
    Object.assign(this.walk.at, spot((x, y) => this.street.room(x, y), at.x, at.y, 0.55, 0.9));
    if (anywhere) this.outlook();
  }

  /** Not with the nose to a wall. */
  private outlook(): void {
    const { at } = this.walk;
    at.heading = clearest((x, y) => this.street.room(x, y), at.x, at.y, at.heading);
  }
}

/** For somebody who goes out for the first time. The map is still flying: nothing here may stop its picture for long. */
export function prepare(...[city, ...rest]: ConstructorParameters<typeof Down>): Down {
  city.made = [];
  const down = new Down(city, ...rest);
  down.street.compile(city.made);
  city.made = null;
  return down;
}

export { between, lens, look, sightOf, type Stand };

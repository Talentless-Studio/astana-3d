/**
 * What somebody sees over the street: where they are, which apple is near, what they can do.
 * Knows the page and the words, not the scene.
 */
import './hud.css';
import type { Kind, Said } from '../eggs.ts';
import type { Names } from '../search.ts';
import { APPLE } from '../ui/icons.ts';
import { nameIn, number, plateNames, type Text, type Tongue } from '../ui/text.ts';
import type { Stick } from './hands.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ARROW = '<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 18-8-4.500-8 4.500z"/></svg>';
const PAGE = `
<div class="over">
  <p class="plate" id="here"></p>
  <p id="hunt"><button id="hunt-all" type="button">${APPLE}<b></b></button><button id="hunt-way" type="button"><span></span>${ARROW}</button></p>
</div>
<div class="under">
  <p id="hint" role="status"></p>
  <button class="plate white" id="offer" type="button" hidden></button>
  <p class="row"><button class="word" id="to-place" type="button" data-t="where"></button><button class="word" id="to-air" type="button"></button><button class="word" id="to-wheel" type="button"></button></p>
  <p class="row small"><button class="word" id="to-weather" type="button" data-t="weather"></button><button class="word" id="to-photo" type="button" data-t="photo"></button><button class="word" id="to-sound" type="button" aria-pressed="false"></button><button class="word" id="to-map" type="button" data-t="toMap"></button>
  <a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></p>
</div>
<p id="pace" hidden><b></b> <span></span></p>
<div id="ring" hidden><i></i></div>`;
/** Lies over the map as well: whoever is shown around reads on the way to the next place. */
const PAPER = `
<p class="kind"></p><h2></h2><p class="text"></p>
<p class="row" id="guide" hidden>
  <button class="knob" id="guide-back" type="button" data-label="back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4.500v15L9.500 12zM4.500 4.500h3v15h-3z"/></svg></button>
  <button class="knob" id="guide-pause" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="pause" d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/><path class="go" d="M7 4l12 8-12 8z"/></svg><i></i></button>
  <button class="knob" id="guide-next" type="button" data-label="next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.500L14.500 12 4 19.500zM16.500 4.500h3v15h-3z"/></svg></button>
  <button class="word" id="guide-leave" type="button" data-t="leaveTour"></button>
</p>
<p class="row small"><button class="word" id="paper-close" type="button" data-t="close"></button><button class="word" id="paper-send" type="button" data-t="share"></button><a target="_blank" rel="noopener" data-t="source"></a></p>`;
const PLACES = `
<h2></h2>
<div class="scroll">
  <button class="plate" id="tour" type="button"><b data-t="tour"></b><small></small></button>
  <div data-part="places"><h3 data-t="places"></h3><ul class="two"></ul></div>
  <div data-part="rides"><h3 data-t="rides"></h3><ul></ul></div>
  <div data-part="metro"><h3 data-t="metro"></h3><ul class="two"></ul></div>
</div>
<p><button class="plate white" id="places-close" type="button" data-t="close"></button></p>`;

export interface Deeds {
  /** off the ground or back to it */
  air: () => void;
  wheel: () => void;
  weather: () => void;
  photo: () => void;
  sound: () => void;
  map: () => void;
  /** turn towards the nearest apple */
  face: () => void;
  /** the list of everything that is hidden */
  eggs: () => void;
  tour: () => void;
  /** one place back or on, stop and go on, no guide any more */
  turn: (by: number) => void;
  pause: () => void;
  leave: () => void;
  /** a link to what the paper is about */
  send: () => void;
  place: (i: number) => void;
  ride: (i: number) => void;
  station: (i: number) => void;
  /** the texts have to be read out again in another language */
  speak: () => void;
}

export interface Lists {
  places: Said[];
  rides: Names[];
  metro: Names[];
}

export type How = 'walk' | 'fly' | 'ride' | 'drive' | 'ski' | 'watch';
type Written = Said & { kind?: Kind };

export class Hud {
  private text: () => Text;
  private tongue: () => Tongue;
  private root = document.createElement('div');
  private sheet = document.createElement('article');
  private dialog = document.createElement('dialog');
  private dots: HTMLElement[] = [];
  private lists: Lists = { places: [], rides: [], metro: [] };
  private how: How = 'walk';
  private sounding = false;
  private note: { note: Written; stop: [number, number] | null } | null = null;
  private paused = false;
  private place: { names: Names | null; no: string | null; above: number } | null = null;
  private count = [0, 0];
  private fading = 0;
  private offered: (() => void) | null = null;
  private said = '';
  /** the note was put away by the visitor, not by walking on */
  onClose = () => {};

  constructor(text: () => Text, tongue: () => Tongue, deeds: Deeds) {
    [this.text, this.tongue] = [text, tongue];
    this.root.id = 'out';
    this.root.innerHTML = PAGE;
    Object.assign(this.sheet, { id: 'paper', className: 'plate white', hidden: true, innerHTML: PAPER });
    this.sheet.setAttribute('aria-live', 'polite');
    $('ui').append(this.root, this.sheet);
    this.dialog.id = 'places';
    this.dialog.innerHTML = PLACES;
    document.body.append(this.dialog);
    const click = (id: string, f: () => void) => ($(id).onclick = f);
    click('to-place', () => this.where());
    click('to-air', deeds.air);
    click('to-wheel', deeds.wheel);
    click('to-weather', deeds.weather);
    click('to-photo', deeds.photo);
    click('to-sound', deeds.sound);
    click('to-map', deeds.map);
    click('hunt-all', deeds.eggs);
    click('hunt-way', deeds.face);
    click('offer', () => this.offered?.());
    click('guide-back', () => deeds.turn(-1));
    click('guide-pause', deeds.pause);
    click('guide-next', () => deeds.turn(1));
    click('guide-leave', deeds.leave);
    click('paper-send', deeds.send);
    click('paper-close', () => {
      this.paper(null);
      this.onClose();
    });
    click('places-close', () => this.dialog.close());
    click('tour', () => (this.dialog.close(), deeds.tour()));
    this.dialog.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('li button');
      if (e.target !== this.dialog && !b) return;
      this.dialog.close();
      if (!b) return;
      const act = { places: deeds.place, rides: deeds.ride, metro: deeds.station }[b.dataset.list as keyof Lists];
      act(Number(b.dataset.no));
    };
    const disc = document.querySelector('#compass .disc')!;
    for (let i = 0; i < 6; i++) {
      const dot = document.createElement('u');
      dot.hidden = true;
      disc.append(dot);
      this.dots.push(dot);
    }
    this.show(false);
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    if (on) $('ui').dataset.out = '';
    else {
      delete $('ui').dataset.out;
      for (const d of this.dots) d.hidden = true;
      if (!this.note?.stop) this.paper(null);
      this.hint('');
    }
  }

  list(lists: Lists): void {
    this.lists = lists;
  }

  /** The same once more in another language. */
  speak(): void {
    const t = this.text();
    $('to-air').textContent = this.how === 'fly' ? t.land : t.fly;
    $('to-wheel').textContent = this.how === 'drive' ? t.leaveCar : this.how === 'ski' ? t.skisOff : t.drive;
    $('to-sound').textContent = this.sounding ? t.soundOff : t.soundOn;
    $('to-sound').setAttribute('aria-pressed', String(this.sounding));
    this.eaten(...(this.count as [number, number]));
    if (this.place) this.here(this.place.names, this.place.no, this.place.above, true);
    if (this.note) this.paper(this.note.note, this.note.stop, true);
    this.waits(this.paused);
  }

  /** Somebody is shown around: only what belongs to that is left. */
  guided(on: boolean): void {
    if (on) $('ui').dataset.guided = '';
    else delete $('ui').dataset.guided;
  }

  /** The guide stands still, or goes on by himself. */
  waits(on: boolean): void {
    this.paused = on;
    const b = $('guide-pause');
    b.toggleAttribute('data-on', on);
    b.setAttribute('aria-label', on ? this.text().goOn : this.text().pause);
  }

  /** How much of the time at this place is over, 0..1. */
  clock(share: number): void {
    $('guide-pause').querySelector('i')!.style.transform = `scaleX(${share.toFixed(3)})`;
  }

  /** The middle of the picture that the paper leaves free, -1..1 to the right and up. */
  get free(): { x: number; y: number } {
    const { sheet } = this;
    if (sheet.hidden) return { x: 0, y: 0 };
    const r = sheet.getBoundingClientRect();
    // beside it or over it, wherever there is more room
    const [beside, over] = [r.left / innerWidth, r.top / innerHeight];
    return beside > over ? { x: beside - 1, y: 0 } : { x: 0, y: 1 - over };
  }

  moves(how: How): void {
    this.how = how;
    $('to-air').hidden = how === 'ride' || how === 'drive';
    $('to-wheel').hidden = how === 'ride' || how === 'fly';
    this.speak();
  }

  sounds(on: boolean): void {
    this.sounding = on;
    this.speak();
  }

  /** The plate on the nearest house; out on the steppe there is none, but there is a height. */
  here(names: Names | null, no: string | null, above: number, again = false): void {
    const was = this.place;
    if (!again && was && was.names === names && was.no === no && (names || Math.abs(was.above - above) < 1)) return;
    this.place = { names, no, above };
    const [small, big] = names ? plateNames(names, this.tongue()) : ['', this.text().above(number(above))];
    const left = document.createElement('span');
    if (small && small !== big) left.append(Object.assign(document.createElement('small'), { textContent: small }));
    left.append(big);
    $('here').replaceChildren(left);
    if (no) $('here').append(Object.assign(document.createElement('strong'), { textContent: no, className: no.length > 3 ? 'long' : '' }));
    this.below();
  }

  /** On a phone the paper lies under the plate and the counter, however long the name of the street is. */
  private below(): void {
    const over = this.root.querySelector<HTMLElement>('.over')!;
    if (!this.sheet.hidden && over.offsetHeight) this.sheet.style.setProperty('--below', `${over.offsetTop + over.offsetHeight + 8}px`);
  }

  get address(): string {
    const { names, no } = this.place ?? {};
    return names ? [nameIn(names, this.tongue()), no].filter(Boolean).join(' ') : this.text().shareTitle;
  }

  eaten(n: number, all: number): void {
    if (n > this.count[0] && this.count[1]) {
      const b = $('hunt-all');
      b.classList.remove('bite');
      void b.offsetWidth;
      b.classList.add('bite');
    }
    this.count = [n, all];
    $('hunt').hidden = !all;
    const b = $('hunt-all');
    b.querySelector('b')!.textContent = `${n} / ${all}`;
    b.setAttribute('aria-label', this.text().apples(n, all));
  }

  /** The way to the nearest apple, and all that are near on the compass. `turn` = degrees to the right of where one looks. */
  nearest(metres: number | null, turn: number): void {
    const b = $('hunt-way');
    const [n, all] = this.count;
    const t = this.text();
    const text = metres !== null ? t.apple(number(metres < 100 ? metres : Math.round(metres / 10) * 10)) : !all ? '' : n < all ? t.allEaten : t.allFound;
    const span = b.querySelector('span')!;
    if (span.textContent !== text) span.textContent = text;
    const arrow = b.querySelector<SVGElement>('.arrow')!;
    arrow.style.visibility = metres === null ? 'hidden' : '';
    arrow.style.transform = `rotate(${Math.round(turn)}deg)`;
  }
  /** bearings in degrees from north, share of the reach 0..1 */
  radar(eggs: { bearing: number; far: number; wonder?: boolean }[]): void {
    this.dots.forEach((dot, i) => {
      const a = eggs[i];
      dot.hidden = !a;
      if (!a) return;
      dot.className = a.wonder ? 'wonder' : '';
      const angle = (a.bearing * Math.PI) / 180;
      const r = 14 + 26 * a.far;
      dot.style.transform = `translate(${(Math.sin(angle) * r).toFixed(1)}px, ${(-Math.cos(angle) * r).toFixed(1)}px)`;
    });
  }

  paper(note: Written | null, stop: [number, number] | null = null, again = false): void {
    const paper = this.sheet;
    this.note = note && { note, stop };
    paper.hidden = !note;
    if (!note) return;
    const t = this.text();
    const [title, text] = note[this.tongue()];
    const alone = stop?.[1] === 1;
    paper.querySelector('.kind')!.textContent = [note.kind && t.kinds[note.kind], stop && !alone && `${stop[0]} / ${stop[1]}`].filter(Boolean).join(', ');
    $('guide-back').hidden = $('guide-next').hidden = alone;
    this.below();
    paper.toggleAttribute('data-wonder', note.kind === 'wonder');
    paper.querySelector('h2')!.textContent = title;
    paper.querySelector('.text')!.textContent = text;
    const a = paper.querySelector('a')!;
    a.hidden = !note.page;
    if (note.page) a.href = note.page;
    paper.toggleAttribute('data-stop', !!stop);
    if (stop) this.hint('');
    $('guide').hidden = !stop;
    $('paper-close').hidden = !!stop;
    if (again) return;
    paper.scrollTop = 0;
    paper.style.animation = 'none';
    void paper.offsetWidth;
    paper.style.animation = '';
  }
  get reading(): boolean {
    return this.note !== null;
  }

  hint(text: string, seconds = 9): void {
    clearTimeout(this.fading);
    $('hint').textContent = text;
    if (text) this.fading = window.setTimeout(() => this.hint(''), seconds * 1000);
  }
  get hinting(): boolean {
    return $('hint').textContent !== '';
  }

  /** Something that can only be done here. */
  offer(text: string | null, act: (() => void) | null = null): void {
    this.offered = act;
    if ((text ?? '') === this.said) return;
    this.said = text ?? '';
    $('offer').hidden = !text;
    $('offer').textContent = this.said;
  }

  /** What the needle in a car shows, or null without one. */
  pace(kmh: number | null): void {
    const p = $('pace');
    p.hidden = kmh === null;
    if (kmh === null) return;
    const text = String(Math.round(kmh));
    if (p.firstElementChild!.textContent !== text) p.firstElementChild!.textContent = text;
    p.lastElementChild!.textContent = this.text().kmh;
  }

  stick(s: Stick | null): void {
    const ring = $('ring');
    ring.hidden = !s;
    if (!s) return;
    ring.style.transform = `translate(${s.x}px, ${s.y}px)`;
    (ring.firstElementChild as HTMLElement).style.transform = `translate(${s.dx}px, ${s.dy}px)`;
  }

  /** The list of places; `only` one part of it: somebody stands at the door of the metro. */
  where(only: keyof Lists | null = null): void {
    const t = this.text();
    const { places, rides, metro } = this.lists;
    this.dialog.querySelector('h2')!.textContent = only === 'metro' ? t.metroAsk : t.where;
    this.dialog.querySelector('#tour small')!.textContent = t.tourAbout(places.length);
    $('tour').hidden = only !== null;
    const names: Record<keyof Lists, string[]> = { places: places.map((p) => p[this.tongue()][0]), rides: rides.map((r) => nameIn(r, this.tongue())), metro: metro.map((m) => nameIn(m, this.tongue())) };
    for (const part of this.dialog.querySelectorAll<HTMLElement>('[data-part]')) {
      const list = part.dataset.part as keyof Lists;
      part.hidden = (only !== null && only !== list) || !names[list].length;
      part.querySelector('h3')!.hidden = only !== null;
      part.querySelector('ul')!.replaceChildren(
        ...names[list].map((name, i) => {
          const li = document.createElement('li');
          const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
          Object.assign(b.dataset, { list, no: i });
          li.append(b);
          return li;
        }),
      );
    }
    this.dialog.showModal();
    this.dialog.querySelector('.scroll')!.scrollTop = 0;
  }

  /** The dark between two stations. */
  tunnel(station: Names | null): void {
    document.getElementById('tunnel')?.remove();
    if (!station) return;
    const box = Object.assign(document.createElement('div'), { id: 'tunnel' });
    box.setAttribute('role', 'status');
    box.append(Object.assign(document.createElement('b'), { textContent: `Келесі станция: «${station.kk}»`, lang: 'kk' }));
    if (this.tongue() !== 'kk') box.append(Object.assign(document.createElement('span'), { textContent: this.text().station(nameIn(station, this.tongue())) }));
    document.body.append(box);
  }
}

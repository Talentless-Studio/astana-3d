/** The page around the picture. Knows the DOM and the words, not the scene. */
import type { When } from '../city/climate.ts';
import { SEASONS, WEATHERS } from '../city/light.ts';
import type { Hit, Names } from '../search.ts';
import { decimal, nameIn, number, plateNames, TEXT, type Text, TONGUES, type Tongue } from './text.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface Found {
  names: Names | null;
  /** instead of names */
  title?: string;
  number: string | null;
  notes: string[];
  /** page of the building on openstreetmap.org */
  link: string | null;
  /** an area, not a house */
  wide?: boolean;
}

export interface Actions {
  /** null while the addresses are still on their way */
  find: (text: string) => Hit[] | null;
  choose: (hit: Hit) => void;
  again: () => void;
  smog: () => void;
  light: () => void;
  north: () => void;
  share: () => void;
  tongue: (t: Tongue) => void;
  /** the search field was opened: a good moment to load the address index */
  warm: () => void;
  /** somebody has touched something for the first time */
  started: () => void;
  /** down into the street: here, or at what has been chosen */
  out: () => void;
  /** somebody is about to go there */
  outSoon: () => void;
  /** another hour, season or weather; null = as it is in Astana right now */
  sky: (to: Partial<When> | null) => void;
}

export class Ui {
  tongue: Tongue;
  private actions: Actions;
  private root = $('ui');
  private input = $<HTMLInputElement>('q');
  private list = $('hits');
  private nothing = $('nothing');
  private hits: Hit[] = [];
  private active = 0;
  /** Enter was pressed before the addresses had arrived */
  private eager = false;
  private found: (() => Found) | null = null;
  private count = 0;
  private smogged = false;
  private sky: When = { hour: 21, season: 'summer', weather: 'clear' };
  private isDay = false;
  private aboutText: (t: Text, tongue: Tongue) => (string | HTMLElement)[] = () => [];
  private words = [...document.querySelectorAll<HTMLElement>('#compass b')];
  private disc = document.querySelector<HTMLElement>('#compass .disc')!;
  private turned = NaN;

  constructor(tongue: Tongue, actions: Actions) {
    this.tongue = tongue;
    this.actions = actions;
    for (const t of TONGUES) {
      const b = Object.assign(document.createElement('button'), { type: 'button', lang: t, textContent: TEXT[t].own });
      b.onclick = () => actions.tongue(t);
      $('tongues').append(b);
    }
    this.listen();
    this.speak(tongue);
  }

  get text(): Text {
    return TEXT[this.tongue];
  }

  speak(tongue: Tongue): void {
    this.tongue = tongue;
    const t = this.text;
    document.documentElement.lang = tongue;
    document.title = `${t.shareTitle}: ${t.ask.toLowerCase()}`;
    for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = t[e.dataset.t as 'ask'];
    for (const e of document.querySelectorAll<HTMLElement>('[data-label]')) e.setAttribute('aria-label', t[e.dataset.label as 'ask']);
    this.input.placeholder = t.hint;
    $('city').setAttribute('aria-label', t.canvas);
    $('tongues').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.lang === tongue)));
    this.words[0].textContent = t.up;
    this.words[1].textContent = t.down;
    this.turned = NaN;
    for (const [box, words] of [['seasons', t.seasons], ['weathers', t.weathers]] as const) for (const b of $(box).querySelectorAll('button')) b.textContent = (words as Record<string, string>)[b.value];
    this.switches(this.isDay, this.smogged);
    this.climate(this.sky);
    this.counted(this.count);
    if (this.found) this.show(this.found);
    if (this.input.value) this.look();
  }

  switches(day: boolean, smog: boolean): void {
    this.isDay = day;
    this.smogged = smog;
    document.documentElement.dataset.light = day ? 'day' : 'night';
    document.querySelector('meta[name=theme-color]')!.setAttribute('content', day ? '#a9c4e6' : '#050b1c');
    $('smog').textContent = smog ? this.text.smogOff : this.text.smogOn;
    $('smog').setAttribute('aria-pressed', String(smog));
    $('light').textContent = day ? this.text.night : this.text.day;
    $('sky-smog').textContent = smog ? this.text.smogOff : this.text.smogOn;
  }

  /** What the sheet about the weather shows. */
  climate(when: When): void {
    this.sky = { ...when };
    const minutes = Math.round((when.hour % 24) * 60);
    $('clock').textContent = `${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, '0')}`;
    const slider = $<HTMLInputElement>('hour');
    if (document.activeElement !== slider) slider.value = String(when.hour);
    for (const [box, is] of [['seasons', when.season], ['weathers', when.weather]] as const) for (const b of $(box).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.value === is));
  }

  /** Opens and closes that sheet. */
  weather(on = $('sky').hidden): void {
    $('sky').hidden = !on;
    $('weather').setAttribute('aria-expanded', String(on));
    if (on) this.root.dataset.sky = '';
    else delete this.root.dataset.sky;
  }

  counted(n: number): void {
    this.count = n;
    const pieces = n ? this.text.counted(`${number(n)} ${this.text.buildings(n)}`, this.text.eggsOf(import.meta.env.EGGS)) : [];
    $('count').replaceChildren(...pieces.flatMap((p) => [Object.assign(document.createElement('span'), { textContent: p }), ' ']));
  }

  /** The visitor has started: the big title steps back. */
  seen(): void {
    if (this.root.dataset.seen === '') return;
    this.root.dataset.seen = '';
    this.actions.started();
  }

  /** Turns the disc so that its letter points north. */
  heading(degrees: number): void {
    const a = Math.round(-degrees * 2) / 2;
    if (a === this.turned) return;
    this.turned = a;
    this.disc.style.transform = `rotate(${a}deg)`;
    // the words turn with it, but never upside down
    const over = Math.cos((a * Math.PI) / 180) < -0.01 ? 180 : 0;
    this.words[0].style.transform = `translate(-50%, -50%) translateY(-27px) rotate(${over}deg)`;
    this.words[1].style.transform = `translate(-50%, -50%) translateY(27px) rotate(${over}deg)`;
  }

  /** One sentence over the picture until there is another one, or none. */
  message(text: string | null): void {
    document.getElementById('message')?.remove();
    if (!text) return;
    const p = Object.assign(document.createElement('p'), { id: 'message', className: 'plate white', textContent: text });
    p.setAttribute('role', 'alert');
    this.root.append(p);
  }

  about(content: (t: Text, tongue: Tongue) => (string | HTMLElement)[]): void {
    this.aboutText = content;
  }

  // ------------------------------------------------------------ the plate

  /** Shows an address on the plate; the function is called again when the language changes. */
  show(found: () => Found): void {
    this.found = found;
    const { names, title, number: no, notes, link, wide } = found();
    $('out-there').textContent = wide ? this.text.goInto : this.text.goThere;
    const plate = $('address');
    const [small, big] = names ? plateNames(names, this.tongue) : ['', title ?? this.text.noNumber];
    const left = document.createElement('span');
    if (small && small !== big) left.append(Object.assign(document.createElement('small'), { textContent: small }));
    left.append(big);
    plate.replaceChildren(left);
    if (no) plate.append(Object.assign(document.createElement('strong'), { textContent: no, className: no.length > 4 ? 'long' : '' }));
    $('note').replaceChildren(...notes.flatMap((n, i) => (i ? [document.createElement('br'), n] : [n])));
    const fix = $<HTMLAnchorElement>('fix');
    fix.hidden = !link;
    if (link) fix.href = link;
    this.state('found');
    $('found').hidden = false;
  }

  hide(): void {
    if (!this.found) return;
    this.found = null;
    $('found').hidden = true;
    this.state('idle');
  }

  address(): string {
    if (!this.found) return this.text.shareTitle;
    const f = this.found();
    return f.names ? [nameIn(f.names, this.tongue), f.number].filter(Boolean).join(' ') : (f.title ?? this.text.noNumber);
  }

  /** The link is in the clipboard, the button says so. */
  async copied(button: string): Promise<void> {
    const b = $(button);
    b.textContent = this.text.copied;
    await new Promise((r) => setTimeout(r, 1800));
    b.textContent = this.text[b.dataset.t as 'share'];
  }

  focusSearch(): void {
    this.hide();
    this.input.focus();
    this.input.select();
  }

  type(text: string): void {
    this.input.value = text;
    this.look();
    this.input.focus();
  }

  /** The addresses have arrived: answers what has been typed in the meantime. */
  arrived(): void {
    if (!this.input.value) return;
    this.look();
    if (this.eager) this.take(0);
    this.eager = false;
  }

  private state(s: 'idle' | 'typing' | 'found'): void {
    this.root.dataset.state = s;
  }

  // ------------------------------------------------------------ search

  private look(): void {
    const text = this.input.value;
    const hits = text.trim() ? this.actions.find(text) : [];
    this.hits = hits ?? [];
    this.active = 0;
    this.nothing.hidden = hits !== null && (!!hits.length || text.trim().length < 3);
    this.nothing.textContent = hits ? this.text.nothing : this.text.waiting;
    if (!hits) this.actions.warm();
    this.list.replaceChildren(
      ...this.hits.map((h, i) => {
        const li = Object.assign(document.createElement('li'), { id: `hit${i}` });
        li.setAttribute('role', 'option');
        const left = document.createElement('span');
        left.append(Object.assign(document.createElement('b'), { textContent: nameIn(h.names, this.tongue) }));
        const t = this.text;
        const about = h.former ? t.former(h.former) : h.also ? t.also(h.also) : h.ground ? t.hectares(decimal(h.ground.hectares, this.tongue)) : h.number === null && h.houses ? t.streetHouses(h.houses) : '';
        const second = [h.place && nameIn(h.place, this.tongue), about, h.instead && t.instead(h.instead)].filter(Boolean).join('. ');
        if (second) left.append(Object.assign(document.createElement('small'), { textContent: second }));
        li.append(left);
        if (h.number) li.append(Object.assign(document.createElement('strong'), { textContent: h.number }));
        li.onpointerenter = (e) => e.pointerType === 'mouse' && this.mark(i);
        li.onclick = () => this.take(i);
        return li;
      }),
    );
    this.input.setAttribute('aria-expanded', String(this.hits.length > 0));
    this.mark(0);
  }

  private mark(i: number): void {
    this.active = i;
    [...this.list.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    if (this.hits.length) this.input.setAttribute('aria-activedescendant', `hit${i}`);
    else this.input.removeAttribute('aria-activedescendant');
    this.list.children[i]?.scrollIntoView({ block: 'nearest' });
  }

  private take(i: number): void {
    const hit = this.hits[i];
    if (!hit) return;
    if (hit.spot || hit.mark || hit.ground) {
      this.input.blur();
      this.input.value = '';
      this.look();
    }
    this.actions.choose(hit);
  }

  private listen(): void {
    const { input, actions } = this;
    const search = $<HTMLFormElement>('search');
    input.onfocus = () => {
      this.state('typing');
      actions.warm();
    };
    input.onblur = () => {
      if (!this.found && !input.value) this.state('idle');
    };
    input.oninput = () => {
      this.eager = false;
      this.look();
    };
    input.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.hits.length) this.mark((this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.hits.length) % this.hits.length);
      } else if (e.key === 'Escape') {
        input.value = '';
        this.look();
        input.blur();
      }
    };
    search.onsubmit = (e) => {
      e.preventDefault();
      if (this.hits.length) this.take(this.active);
      else this.eager = true;
    };
    // a click on the plate next to the field is a click on the field; a click on a hit must not take the focus away
    search.onpointerdown = (e) => {
      if (e.target === input) return;
      e.preventDefault();
      if (!(e.target as HTMLElement).closest('li')) input.focus();
    };
    window.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== input) {
        e.preventDefault();
        this.focusSearch();
      } else if (e.key === 'Escape' && this.found) actions.again();
    });
    $('address').onclick = $('again').onclick = () => {
      actions.again();
      this.focusSearch();
    };
    $('smog').onclick = $('sky-smog').onclick = actions.smog;
    $('out-now').onclick = $('out-there').onclick = actions.out;
    // whoever points at the button or reaches for it will press it in a moment
    for (const id of ['out-now', 'out-there']) for (const e of ['pointerenter', 'focus']) $(id).addEventListener(e, actions.outSoon, { once: true });
    $('weather').onclick = () => this.weather();
    $('sky-close').onclick = () => this.weather(false);
    $('as-now').onclick = () => actions.sky(null);
    for (const [box, name, list] of [['seasons', 'season', SEASONS], ['weathers', 'weather', WEATHERS]] as const) {
      $(box).replaceChildren(
        ...list.map((value) => {
          const b = Object.assign(document.createElement('button'), { type: 'button', className: 'word', value });
          b.onclick = () => actions.sky({ [name]: value });
          return b;
        }),
      );
    }
    $<HTMLInputElement>('hour').oninput = (e) => actions.sky({ hour: Number((e.target as HTMLInputElement).value) % 24 });
    $('light').onclick = actions.light;
    $('compass').onclick = actions.north;
    $('share').onclick = actions.share;

    const card = $<HTMLDialogElement>('card');
    $('about').onclick = () => {
      $('card-title').textContent = this.text.shareTitle;
      $('card-text').replaceChildren(
        ...this.aboutText(this.text, this.tongue).map((c) => {
          const p = document.createElement('p');
          p.append(c);
          return p;
        }),
      );
      card.showModal();
      // the browser goes to the first link, which is at the end of the text
      $('card-text').scrollTop = 0;
    };
    $('card-close').onclick = () => card.close();
    card.onclick = (e) => {
      if (e.target === card) card.close();
    };
  }
}

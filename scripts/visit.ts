/**
 * A whole visit by the interface alone, on a phone and on a laptop at once: a house and its door, on foot, as an eagle, by car,
 * the tour, the easter eggs, weather, sound, a photo. Says what went wrong and then ends with 1.
 * Takes about a minute. Needs `npm run build` and a running `npm run preview`, or the live page, and a browser with a debugging port, see tab.ts.
 *
 *   node scripts/visit.ts [--port 9222] [--page http://127.0.0.1:5184/] [--only phone] [--calm] [--pictures folder]
 *
 * --only: one screen or one part (house, tour, sky, eggs); --calm: as somebody who asked for less motion; --pictures: what it looked like.
 * The other languages: --page http://127.0.0.1:5184/kk/
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { openTab, type Tab, until } from './tab.ts';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '9222' },
    page: { type: 'string', default: 'http://127.0.0.1:5184/' },
    only: { type: 'string' },
    calm: { type: 'boolean', default: false },
    pictures: { type: 'string' },
  },
});
const SCREENS = { phone: [390, 844, 2], laptop: [1440, 900, 1] } as const;

/** Keeps what the page complains about. Files and links are only counted: no window of the system opens and nothing lands among the downloads. */
const LISTEN = `
  window.bad = [];
  window.given = [];
  for (const kind of ['error', 'warn']) {
    const say = console[kind];
    console[kind] = (...words) => { bad.push(kind + ': ' + words.map((w) => w?.stack ?? String(w)).join(' ')); say.apply(console, words); };
  }
  addEventListener('error', (e) => bad.push('thrown: ' + (e.error?.stack ?? e.message)));
  addEventListener('unhandledrejection', (e) => bad.push('rejected: ' + (e.reason?.stack ?? e.reason)));
  for (const name of ['share', 'canShare']) Object.defineProperty(navigator, name, { value: undefined });
  HTMLAnchorElement.prototype.click = function () { given.push(this.download); };`;

const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shown = (selector: string) => `document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`;
const OUT = `window.app?.outside.stage === 'out' && ${shown('#here')}`;
/** a guide speaks, and what it says stands where the name of the street was */
const LED = `window.app?.outside.stage === 'out' && ${shown('#paper')}`;

class Visitor {
  readonly wrong: string[] = [];
  private tab: Tab;
  private name: string;
  private size: readonly [number, number, number];
  private step = 'the start';
  private steps = 0;

  constructor(tab: Tab, name: string, size: readonly [number, number, number]) {
    [this.tab, this.name, this.size] = [tab, name, size];
  }

  private get touch() {
    return this.size[0] < 700;
  }

  complain(what: string): void {
    this.wrong.push(`${this.name}, ${this.step}: ${what}`);
  }

  async arrive(address: string): Promise<void> {
    const { tab } = this;
    await tab.size(...this.size);
    await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (values.calm) await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: LISTEN });
    await tab.go(address);
  }

  /** The name of what is done now, a picture of it, and no words that begin or end beside the screen. */
  async look(step: string): Promise<void> {
    this.step = step;
    const beside = await this.tab.run<string[]>(`[...document.querySelectorAll('button, input, a, p, li, h1, h2, h3')].filter((e) => {
      const { left, right, width } = e.getBoundingClientRect();
      return width && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (left < -1 || right > innerWidth + 1);
    }).map((e) => (e.id && '#' + e.id + ' ') + e.textContent.trim().slice(0, 40))`);
    for (const words of beside) this.complain(`reaches beyond the screen: ${words}`);
    if (!values.pictures) return;
    const { data } = await this.tab.send<{ data: string }>('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    writeFileSync(join(values.pictures, `${this.name.replace(', ', '-')}-${String(++this.steps).padStart(2, '0')} ${step}.jpg`), Buffer.from(data, 'base64'));
  }

  async is(expression: string, otherwise: string): Promise<void> {
    if (!(await this.tab.run(`!!(${expression})`))) this.complain(otherwise);
  }

  /** Waits for it, then a little longer: things move into their place. */
  async until(expression: string, more = 0, seconds = 40): Promise<void> {
    await until(this.tab, expression, seconds);
    await rest(more);
  }

  /** A real finger or a real mouse: it hits what lies on top. */
  async press(selector: string, then = 0): Promise<void> {
    const { tab } = this;
    const [x, y, over] = await tab.run<[number, number, string]>(`(() => {
      const e = document.querySelector(${JSON.stringify(selector)});
      if (!e?.checkVisibility()) throw new Error('There is no ${selector.replaceAll("'", '')}');
      e.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const { x, y, width, height } = e.getBoundingClientRect();
      const top = document.elementFromPoint(x + width / 2, y + height / 2);
      return [x + width / 2, y + height / 2, e.contains(top) ? '' : top?.outerHTML.slice(0, 100) ?? 'nothing'];
    })()`);
    if (over) this.complain(`${selector} lies under ${over}`);
    if (this.touch) await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    else for (const type of ['mouseMoved', 'mousePressed']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await rest(60);
    if (this.touch) await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await rest(then);
  }

  async type(text: string): Promise<void> {
    for (const letter of text) {
      await this.tab.send('Input.dispatchKeyEvent', { type: 'char', text: letter });
      await rest(25);
    }
  }

  /** Straight ahead for a while. */
  async ahead(ms: number, metres: number): Promise<void> {
    const { tab } = this;
    const at = () => tab.run<[number, number]>('[app.down.mover.at.x, app.down.mover.at.y]');
    const from = await at();
    if (this.touch) {
      const y = this.size[1] * 0.62;
      await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 70, y }] });
      for (let i = 1; i <= 10; i++) await tab.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 70, y: y - i * 4.6 }] });
    } else await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
    await rest(ms);
    if (this.touch) await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
    const to = await at();
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (far < metres) this.complain(`only ${far.toFixed(1)} m in ${ms / 1000} s, not ${metres}`);
  }

  async moves(how: string): Promise<void> {
    await this.is(`app.down.how === '${how}'`, `is not going to ${how}`);
  }

  /** Out of the list of places. */
  async place(button: string, then: string, more: number): Promise<void> {
    await this.press('#to-place', 500);
    await this.press(button, 1500);
    await this.until(then, more);
  }

  async leave(): Promise<void> {
    for (const line of await this.tab.run<string[]>('bad')) this.complain(line);
    await this.is('app.view.renderer.getContext().getError() === 0', 'an error of the graphics card');
  }
}

const STREET = '#51.1702,71.4200,2,180,4,walk,t16,summer';

/** where a visitor comes in, and what they do there */
const PARTS: Record<string, [string, (v: Visitor) => Promise<void>]> = {
  house: [
    '',
    async (v) => {
      await v.until("document.querySelector('#count').textContent", 3500);
      await v.look('the map');
      await v.press('#q', 300);
      await v.type('кенесары 40');
      await v.until(shown('#hits li'), 400);
      await v.look('answers');
      await v.press('#hits li');
      await v.until(shown('#found'), 3800);
      await v.look('the house');
      await v.press('#out-there', 800);
      await v.until(OUT, 4500);
      await v.look('its door');
      await v.ahead(2200, 1);
      await v.look('on foot');
      await v.press('#to-air', 4500);
      await v.look('an eagle');
      await v.moves('fly');
      await v.press('#to-air', 5200);
      await v.look('on the ground again');
      await v.moves('walk');
      await v.press('#to-wheel', 2500);
      await v.ahead(2600, 5);
      await v.look('a car');
      await v.moves('drive');
      await v.press('#to-wheel', 1500);
      await v.press('#to-place', 700);
      await v.look('the list of places');
    },
  ],
  tour: [
    STREET,
    async (v) => {
      await v.until(OUT, 3500);
      await v.look('the street');
      await v.place('#tour', LED, 1000);
      await v.look('the tour');
      await v.press('#guide-next', 2500);
      await v.until(LED, 1000);
      await v.look('its second place');
      await v.press('#guide-leave', 700);
      await v.is(`!${shown('#guide')}`, 'the tour goes on');
    },
  ],
  sky: [
    STREET,
    async (v) => {
      const sky = async (season: string, weather: string, hour: number) => {
        await v.press('#to-weather', 600);
        await v.press(`#seasons [value=${season}]`);
        await v.press(`#weathers [value=${weather}]`);
        await v.is(`Object.assign(document.querySelector('#hour'), { value: ${hour} }).dispatchEvent(new Event('input', { bubbles: true }))`, 'no hour');
        await rest(3200);
        await v.is(`app.climate.when.season === '${season}' && app.climate.when.weather === '${weather}' && app.climate.hour === ${hour}`, `it is not ${season}, ${weather}, ${hour} o'clock`);
        await v.press('#sky-close', 600);
      };
      await v.until(OUT, 3000);
      await sky('winter', 'snow', 20);
      await v.look('snow at night');
      await sky('autumn', 'rain', 14);
      await v.look('rain by day');
      await v.press('#to-sound', 900);
      await v.is(shown('#to-sound[aria-pressed=true]'), 'no sound');
      await v.press('#to-sound');
      await v.press('#to-photo', 2500);
      await v.is("given.includes('astana.jpg')", 'no photo');
      await v.press('#to-map', 5500);
      await v.look('the map again');
      await v.is("app.outside.stage === 'map'", 'still in the street');
      await v.press('#smog', 2500);
      await v.look('smog');
      await v.is(shown('#smog[aria-pressed=true]'), 'no smog');
    },
  ],
  eggs: [
    '#bars',
    async (v) => {
      await v.until(LED, 3000);
      await v.look('a link to an easter egg');
      await v.is("location.hash === '#bars'", 'the address does not say where this is');
      await v.press('#paper-send', 700);
      await v.is("document.querySelector('#paper-send').textContent === app.ui.text.copied", 'nobody says that the link is copied');
      await v.press('#guide-next', 3000);
      await v.until(`${LED} && location.hash !== '#bars'`, 1500);
      await v.look('the next one');
      await v.press('#guide-leave', 700);
      await v.press('#to-map', 5500);
      await v.press('#eggs-now', 700);
      await v.until(shown('#eggs-wonders li'));
      await v.look('everything that is hidden');
      await v.press('#eggs-map', 5000);
      await v.look('all of them over the map');
      await v.is(shown('#tease[data-stays]'), 'nobody says what the eggs are for');
      await v.press('#eggs-now', 700);
      await v.press('#eggs-seek', 1500);
      await v.until(`${OUT} && ${shown('#hunt-way')}`, 4000);
      await v.look('searching');
      await v.is("/\\d/.test(document.querySelector('#hunt-way').textContent)", 'nobody says how far the next one is');
    },
  ],
};

if (values.pictures) mkdirSync(values.pictures, { recursive: true });
const visits = Object.entries(SCREENS)
  .flatMap(([screen, size]) => Object.entries(PARTS).map(([part, [start, visit]]) => ({ screen, size, part, start, visit })))
  .filter(({ screen, part }) => !values.only || values.only === screen || values.only === part);
if (!visits.length) throw new Error(`--only ${values.only}: there are ${[...Object.keys(SCREENS), ...Object.keys(PARTS)].join(', ')}`);
const wrong = await Promise.all(
  visits.map(async ({ screen, size, part, start, visit }) => {
    const tab = await openTab(Number(values.port), true);
    const v = new Visitor(tab, `${screen}, ${part}`, size);
    const begun = performance.now();
    try {
      await v.arrive(new URL(start, values.page).href);
      await visit(v);
    } catch (error) {
      v.complain((error as Error).message);
    }
    await v.leave().catch((error: Error) => v.complain(error.message));
    await tab.close();
    console.log(`${v.wrong.length ? 'WRONG' : 'fine '} ${screen}, ${part}: ${((performance.now() - begun) / 1000).toFixed(0)} s`);
    for (const line of v.wrong) console.log(`      ${line}`);
    return v.wrong.length;
  }),
);
process.exit(wrong.some(Boolean) ? 1 : 0);

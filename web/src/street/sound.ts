/**
 * What one hears down there: the hum of the city, cars that pass, water in the aryks, steps,
 * birds, and a dombra when an apple has been eaten. Everything is made of noise and a few
 * waves right here, there is no recording to load.
 */
import type { Season, Weather } from '../city/light.ts';
import type { How } from './hud.ts';

export type Floor = 'stone' | 'grass' | 'earth' | 'snow' | 'ice';

/** What reaches the ears of somebody. */
export interface Ears {
  how: How;
  x: number;
  y: number;
  /** degrees, clockwise from north */
  heading: number;
  /** metres over the ground, and over the sea */
  over: number;
  high: number;
  hour: number;
  season: Season;
  weather: Weather;
  floor: Floor;
  /** counts the steps, and how fast they come, metres a second */
  steps: number;
  pace: number;
  /** metres to the nearest aryk with water in it */
  water: number;
  /** 0..1: how many leaves there are around */
  leaves: number;
  cars: readonly { x: number; y: number; v: number }[];
  /** of the car one drives, the bird one is, the cabin one sits in: metres a second, and how hard it works */
  speed: number;
  effort: number;
  /** 0..1 through a stroke of the wings */
  beat: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const TAU = 2 * Math.PI;
/** Not Math.random: a stretch of sound that is rendered twice should be the same. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A noise that never ends, through a filter, at some place between left and right. */
interface Bed {
  filter: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

/** Where a sound comes from, by ear: -0.8 left … 0.8 right, and how loud it still is. */
function heard(e: Pick<Ears, 'x' | 'y' | 'heading'>, x: number, y: number): [at: number, near: number] {
  const h = (e.heading * Math.PI) / 180;
  const [dx, dy] = [x - e.x, y - e.y];
  const d = Math.max(Math.hypot(dx, dy), 1);
  return [((dx * Math.cos(h) - dy * Math.sin(h)) / d) * 0.8, clamp(9 / (d + 3))];
}

export class Sound {
  readonly ctx: BaseAudioContext;
  private out: GainNode;
  private room: GainNode;
  private random = dice(7);
  private white: AudioBuffer;
  private brown: AudioBuffer;
  private beds: Record<'hum' | 'wind' | 'leaves' | 'water' | 'ripple' | 'rain' | 'drops' | 'tyres' | 'cabin', Bed>;
  private passing: Bed[];
  private motor: { low: OscillatorNode; high: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private wire: { gain: GainNode };
  private crickets: GainNode;
  private soles = new Map<string, AudioBuffer>();
  private strings = new Map<number, AudioBuffer>();
  private last = { step: 0, beat: 0, bird: 0, drop: 0 };
  private gust = 0.5;
  private kuy = 0;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const squeeze = ctx.createDynamicsCompressor();
    Object.assign(squeeze.threshold, { value: -16 });
    squeeze.ratio.value = 5;
    this.out = this.gain(0, squeeze);
    squeeze.connect(ctx.destination);
    // walls on both sides of a street answer
    const echo = ctx.createConvolver();
    echo.buffer = this.make(1.1, 2, (t, r) => (r() * 2 - 1) * Math.exp(-t * 5.5) * (t < 0.012 ? 0 : 1), 0.28);
    echo.connect(this.gain(0.5, this.out));
    this.room = this.gain(1, echo);

    this.white = this.make(3.1, 1, (_t, r) => r() * 2 - 1);
    let deep = 0;
    this.brown = this.make(5.3, 1, (_t, r) => (deep = deep * 0.985 + (r() * 2 - 1) * 0.17));
    this.beds = {
      hum: this.bed(this.brown, 'lowpass', 190, 0.5),
      wind: this.bed(this.white, 'bandpass', 420, 0.55),
      leaves: this.bed(this.white, 'bandpass', 4300, 0.5),
      water: this.bed(this.white, 'bandpass', 950, 0.9),
      ripple: this.bed(this.white, 'bandpass', 2700, 1.6),
      rain: this.bed(this.white, 'highpass', 2300, 0.4),
      drops: this.bed(this.white, 'bandpass', 700, 0.5),
      tyres: this.bed(this.white, 'bandpass', 520, 0.6),
      cabin: this.bed(this.brown, 'bandpass', 150, 0.7),
    };
    this.passing = [0, 1, 2, 3].map(() => this.bed(this.white, 'bandpass', 700, 0.55));

    const filter = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' as const });
    const gain = this.gain(0, this.out);
    filter.connect(gain);
    const [low, high] = [27, 54].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    this.motor = { low, high, filter, gain };
    // the rope of a cable car hums over its wheels
    const wire = this.gain(0, this.out);
    [88, 132.5, 265].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(this.gain([1, 0.5, 0.12][i], wire));
      o.start();
    });
    this.wire = { gain: wire };
    this.crickets = this.gain(0, this.out);
    [[4180, 27, 0.63, -0.7], [4520, 31, 0.71, 0.55], [4390, 24, 0.83, 0.1]].forEach(([f, trill, song, at]) => this.cricket(f, trill, song, at));
  }

  // ------------------------------------------------------------ building blocks

  private gain(value: number, to: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  }

  private pan(at: number, to: AudioNode): StereoPannerNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(at, -1, 1);
    p.connect(to);
    return p;
  }

  /** Samples from a formula; `smooth` 0..1 takes the edge off. */
  private make(seconds: number, channels: number, f: (t: number, r: () => number) => number, smooth = 0): AudioBuffer {
    const { ctx } = this;
    const n = Math.floor(seconds * ctx.sampleRate);
    const b = ctx.createBuffer(channels, n, ctx.sampleRate);
    for (let c = 0; c < channels; c++) {
      const d = b.getChannelData(c);
      let was = 0;
      for (let i = 0; i < n; i++) d[i] = was = was * smooth + f(i / ctx.sampleRate, this.random) * (1 - smooth);
      if (seconds < 3) continue;
      // the end goes over into the beginning
      const seam = Math.floor(ctx.sampleRate * 0.25);
      for (let i = 0; i < seam; i++) d[i] = d[i] * Math.sqrt(i / seam) + d[n - seam + i] * Math.sqrt(1 - i / seam);
    }
    return b;
  }

  private loop(buffer: AudioBuffer, to: AudioNode): void {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    if (buffer.duration > 3) s.loopEnd = buffer.duration - 0.25;
    s.connect(to);
    s.start(0, this.random() * (buffer.duration - 0.3));
  }

  private bed(noise: AudioBuffer, type: BiquadFilterType, frequency: number, q: number): Bed {
    const filter = Object.assign(this.ctx.createBiquadFilter(), { type });
    filter.frequency.value = frequency;
    filter.Q.value = q;
    this.loop(noise, filter);
    const pan = this.pan(0, this.out);
    const gain = this.gain(0, pan);
    filter.connect(gain);
    return { filter, gain, pan };
  }

  /** Slowly to a new value: nothing clicks. */
  private to(p: AudioParam, value: number, soft = 0.12): void {
    p.setTargetAtTime(value, this.ctx.currentTime, soft);
  }

  private shot(buffer: AudioBuffer, { gain = 1, rate = 1, at = 0, late = 0, echo = 0.25 } = {}): void {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    const g = this.gain(gain, this.pan(at, this.out));
    if (echo) g.connect(this.gain(echo, this.room));
    s.connect(g);
    s.start(ctx.currentTime + late);
  }

  /** One voice with a melody: points of [seconds, hertz, loudness]. */
  private voice(line: readonly (readonly [number, number, number])[], { type = 'sine' as OscillatorType, at = 0, late = 0, echo = 0.3, filter = 0, gain = 1 } = {}): void {
    const { ctx } = this;
    const t0 = ctx.currentTime + late + 0.005;
    const o = ctx.createOscillator();
    o.type = type;
    const g = this.gain(0, this.pan(at, this.out));
    if (echo) g.connect(this.gain(echo, this.room));
    line.forEach(([t, f, v], i) => {
      if (i) {
        o.frequency.exponentialRampToValueAtTime(Math.max(f, 20), t0 + t);
        g.gain.linearRampToValueAtTime(v * gain, t0 + t);
      } else {
        o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(v * gain, t0);
      }
    });
    let from: AudioNode = o;
    if (filter) {
      const lp = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' as const });
      lp.frequency.value = filter;
      o.connect(lp);
      from = lp;
    }
    from.connect(g);
    o.start(t0);
    o.stop(t0 + line[line.length - 1][0] + 0.02);
  }

  private cricket(f: number, trill: number, song: number, at: number): void {
    const { ctx } = this;
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const n = Math.floor(ctx.sampleRate * song);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    // three or four strokes, then a rest
    const long = Math.floor(3 + (trill % 2)) / trill;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      d[i] = t < long ? Math.sin(Math.PI * ((t * trill) % 1)) ** 2 : 0;
    }
    const g = this.gain(0, this.pan(at, this.crickets));
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.connect(g.gain);
    s.start();
    o.connect(g);
    o.start();
  }

  // ------------------------------------------------------------ things that happen once

  private sole(floor: Floor, wet: boolean, n: number): AudioBuffer {
    const key = `${floor}${wet}${n}`;
    let b = this.soles.get(key);
    if (b) return b;
    let [low, body] = [0, 0];
    const grains = Array.from({ length: 14 }, () => [this.random() * 0.13, 0.3 + this.random() * 0.7]);
    const hit = (t: number, at: number, fall: number) => (t < at ? 0 : Math.exp(-(t - at) * fall) * Math.min((t - at) * 900, 1));
    b = this.make(0.3, 1, (t, r) => {
      const noise = r() * 2 - 1;
      if (floor === 'snow') {
        // the crust breaks in many small pieces
        const crunch = grains.reduce((sum, [at, v]) => sum + v * hit(t, at, 260), 0) * Math.exp(-t * 9);
        low = low * 0.55 + noise * 0.45;
        return (low * crunch * 0.85 + noise * hit(t, 0, 30) * 0.1) * 0.8;
      }
      if (floor === 'ice') {
        // a blade that pushes: a scrape that gets longer and thinner
        low = low * 0.35 + noise * 0.65;
        body = body * 0.9 + (low - body) * 0.1;
        return (low - body) * Math.min(t * 30, 1) * Math.exp(-t * 11) * 0.42 * (0.8 + 0.2 * Math.sin(TAU * 31 * t));
      }
      if (floor === 'grass') {
        low = low * 0.72 + noise * 0.28;
        return low * (hit(t, 0, 34) * 0.55 + hit(t, 0.07, 26) * 0.42);
      }
      // heel, then the ball of the foot; under it the weight of a person
      low = low * (floor === 'stone' ? 0.8 : 0.86) + noise * (floor === 'stone' ? 0.2 : 0.14);
      body = Math.sin(TAU * 82 * t) * hit(t, 0, 42);
      const splash = wet ? noise * (hit(t, 0.015, 38) * 0.16 + hit(t, 0.06, 24) * 0.09) : 0;
      return low * (hit(t, 0, 95) * 1.5 + hit(t, 0.055 + n * 0.006, 60) * 0.7) + body * 0.35 + splash;
    });
    this.soles.set(key, b);
    return b;
  }

  /** A gut string that has been struck (Karplus and Strong). */
  private string(f: number): AudioBuffer {
    let b = this.strings.get(f);
    if (b) return b;
    const { ctx } = this;
    const period = ctx.sampleRate / f - 0.5;
    const size = Math.ceil(period) + 2;
    const line = new Float32Array(size);
    let was = 0;
    for (let i = 0; i < size; i++) line[i] = was = was * 0.45 + (this.random() * 2 - 1) * 0.55;
    // struck at a fifth of its length
    const comb = Math.floor(size / 5);
    const struck = line.map((v, i) => v - line[(i + comb) % size]);
    let [head, box, box2, v1, v2] = [0, 0, 0, 0, 0];
    const keep = 0.9945 - 0.0011 * (f / 200);
    b = this.make(1.5, 1, (t) => {
      const i = Math.floor(head);
      const share = head - i;
      const [a, c] = [struck[i % size], struck[(i + 1) % size]];
      const v = a * (1 - share) + c * share;
      struck[i % size] = ((a + c) / 2) * keep;
      head = (head + 1) % period;
      // the wooden body: two resonances
      v1 += (v - box) * 0.032 - v1 * 0.05;
      box += v1;
      v2 += (v - box2) * 0.0042 - v2 * 0.03;
      box2 += v2;
      return (v * 0.55 + box * 0.32 + box2 * 0.3) * Math.min(t * 700, 1) * Math.min((1.5 - t) * 6, 1);
    });
    this.strings.set(f, b);
    return b;
  }

  /** A few bars on two strings, another one every time. */
  dombra(): void {
    // the lower string rests on D, the upper one sings; numbers are half tones over it, the gallop is always the same
    const tunes = [[5, 7, 8, 7, 5, 3, 5, 12], [12, 10, 8, 7, 8, 7, 5, 5], [5, 5, 8, 10, 12, 10, 12, 17], [7, 8, 7, 5, 3, 5, 0, 5], [12, 15, 14, 12, 10, 8, 7, 5]];
    const tune = tunes[this.kuy++ % tunes.length];
    let t = 0.03;
    const D = 146.83;
    tune.forEach((n, i) => {
      const long = i === tune.length - 1;
      const f = Math.round(D * 2 ** (n / 12) * 100) / 100;
      const loud = [0.9, 0.55, 0.62][i % 3] * (long ? 1.15 : 1);
      this.shot(this.string(D), { gain: 0.2 * loud, late: t, at: -0.12, echo: 0.5 });
      this.shot(this.string(f), { gain: 0.3 * loud, late: t + 0.008, at: 0.1, echo: 0.5 });
      t += [0.2, 0.1, 0.1][i % 3];
      if (long) for (let k = 1; k < 4; k++) this.shot(this.string(f), { gain: 0.14 / k, late: t + k * 0.075 - 0.1, at: 0.1, echo: 0.5 });
    });
  }

  honk(at: number, near: number): void {
    const gain = 0.075 * near;
    for (const late of [0, 0.32]) for (const f of [415, 523]) this.voice([[0, f, 0], [0.02, f, 1], [0.2, f, 1], [0.25, f, 0]], { type: 'square', filter: 1900, at, late, gain, echo: 0.6 });
  }

  /** A flock goes up: the clap of the first beats, then a whir that gets thinner. */
  private wings(at: number, near: number, many: number): void {
    const n = clamp(Math.round(many), 2, 14);
    const birds = Array.from({ length: n }, () => ({ late: 0.35 * this.random() ** 2, pace: 8.5 + 2.5 * this.random(), loud: 0.5 + 0.5 * this.random() }));
    let [low, high] = [0, 0];
    const burst = this.make(1.7, 1, (t, r) => {
      const noise = r() * 2 - 1;
      low = low * 0.86 + noise * 0.14;
      high = high * 0.45 + noise * 0.55;
      let air = 0;
      for (const { late, pace, loud } of birds) {
        const s = t - late;
        if (s < 0) continue;
        const beat = (s * pace) % 1;
        air += loud * Math.exp(-beat * 9) * Math.exp(-s * 2.6);
      }
      return ((low * 1.6 + (high - low) * 0.35 * Math.exp(-t * 3)) * air * Math.min((1.7 - t) * 4, 1)) / Math.sqrt(n);
    });
    this.shot(burst, { gain: 0.42 * near, rate: 0.95 + 0.1 * this.random(), at, echo: 0.35 });
  }

  hit(v: number): void {
    const loud = clamp(v / 12, 0.15, 1);
    let low = 0;
    this.shot(this.make(0.35, 1, (t, r) => (low = low * 0.9 + (r() * 2 - 1) * 0.1) * 5 * Math.exp(-t * 26) + Math.sin(TAU * 64 * t) * Math.exp(-t * 17)), { gain: 0.5 * loud, echo: 0.4 });
  }

  /** A cabin runs over the wheels of a mast. */
  clack(): void {
    let low = 0;
    this.shot(this.make(0.7, 1, (t, r) => (low = low * 0.7 + (r() * 2 - 1) * 0.3) * [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42].reduce((s, at) => s + (t < at ? 0 : Math.exp(-(t - at) * 90)), 0) * Math.exp(-t * 2)), { gain: 0.3, echo: 0.2 });
  }

  /** The train to the next station. */
  metro(): void {
    const { ctx } = this;
    let [low, deep] = [0, 0];
    const run = this.make(3, 1, (t, r) => {
      low = low * 0.955 + (r() * 2 - 1) * 0.045;
      deep = deep * 0.7 + (r() * 2 - 1) * 0.3;
      const speed = Math.sin((Math.PI * t) / 3) ** 0.7;
      const beat = (t * (1.1 + 0.5 * speed)) % 1;
      const wheels = Math.exp(-beat * 40) + (beat > 0.16 ? Math.exp(-(beat - 0.16) * 40) : 0);
      return (low * 3.4 * speed + deep * wheels * 0.5 * speed + Math.sin(TAU * (150 * t + 60 * Math.sin((Math.PI * t) / 3) * t)) * 0.05 * speed) * Math.min((3 - t) * 3, 1);
    });
    const s = ctx.createBufferSource();
    s.buffer = run;
    s.connect(this.gain(0.42, this.out));
    s.start();
    [[587, 2.35], [740, 2.6], [880, 2.85]].forEach(([f, late]) => this.voice([[0, f, 0], [0.012, f, 1], [0.7, f, 0]], { late, gain: 0.09, echo: 0.6 }));
  }

  /** After a lightning so many metres away. Sound needs three seconds for a kilometre; here it is quicker, or nobody would think of the flash any more. */
  thunder(far: number): void {
    let [low, deep] = [0, 0];
    const cracks = Array.from({ length: 6 }, () => [this.random() * 1.6, 0.4 + this.random()]);
    const b = this.make(2.99, 1, (t, r) => {
      low = low * 0.982 + (r() * 2 - 1) * 0.12;
      deep = deep * 0.93 + (r() * 2 - 1) * 0.07;
      const roll = cracks.reduce((s, [at, v]) => s + (t < at ? 0 : v * Math.exp(-(t - at) * 2.2) * Math.min((t - at) * 30, 1)), 0);
      return (low * 0.8 + deep * 0.6) * roll * Math.min((2.99 - t) * 1.2, 1);
    });
    const near = clamp(1 - (far - 2000) / 6500);
    this.shot(b, { gain: 0.3 + 0.55 * near, rate: 0.5 + 0.3 * near + this.random() * 0.12, at: this.random() * 1.2 - 0.6, late: far / 1300, echo: 0.8 });
  }

  private flap(effort: number): void {
    let low = 0;
    this.shot(this.make(0.3, 1, (t, r) => (low = low * 0.955 + (r() * 2 - 1) * 0.045) * Math.sin((Math.PI * t) / 0.3) ** 2 * 6), { gain: 0.3 * effort, rate: 0.9 + 0.2 * this.random(), echo: 0 });
  }

  /** Sparrows, a myna that thinks it is a lathe, a pigeon; in winter a crow far away. */
  private bird(season: Season): void {
    const r = this.random;
    const at = r() * 1.7 - 0.85;
    const far = 0.35 + 0.65 * r();
    if (season === 'winter' || r() < 0.06) {
      const caws = 2 + Math.floor(r() * 2);
      for (let i = 0; i < caws; i++) {
        const f = 430 + 60 * r();
        for (const [k, v] of [[1, 1], [2.02, 0.7], [3.05, 0.35]]) this.voice([[0, f * k, 0], [0.04, f * 1.12 * k, 1], [0.2, f * k, 0.8], [0.32, f * 0.82 * k, 0]], { type: 'sawtooth', filter: 1700, at, late: i * 0.52, gain: 0.022 * v * far, echo: 1 });
      }
      return;
    }
    const kind = r();
    if (kind < 0.55) {
      const n = 2 + Math.floor(r() * 5);
      let late = 0;
      for (let i = 0; i < n; i++) {
        const f = 3500 + 1300 * r();
        this.voice([[0, f, 0], [0.012, f * 1.18, 1], [0.045, f * 0.86, 0.7], [0.075, f * 0.78, 0]], { at, late, gain: 0.06 * far, echo: 0.5 });
        late += 0.13 + 0.12 * r();
      }
    } else if (kind < 0.85) {
      let late = 0;
      for (let i = 0; i < 3 + r() * 4; i++) {
        const f = 1500 + 1500 * r();
        if (r() < 0.45) for (let k = 0; k < 5; k++) this.voice([[0, f, 0], [0.006, f, 1], [0.022, f * 0.9, 0]], { type: 'triangle', at, late: late + k * 0.034, gain: 0.06 * far, echo: 0.4 });
        else this.voice([[0, f, 0], [0.03, f * 1.15, 1], [0.13, f * (0.7 + 0.8 * r()), 0.8], [0.18, f, 0]], { at, late, gain: 0.055 * far, echo: 0.5 });
        late += 0.2 + 0.1 * r();
      }
    } else {
      const f = 330 + 50 * r();
      [0, 0.42, 0.95].forEach((late, i) => this.voice([[0, f * 0.9, 0], [0.08, f * 1.06, 1], [0.22, f, 0.55], [i === 1 ? 0.46 : 0.3, f * 0.92, 0]], { at, late, gain: 0.08 * far, echo: 0.4 }));
    }
  }

  // ------------------------------------------------------------ all the time

  /** 0 = silence, 1 = as loud as it gets. */
  loud(v: number, soft = 0.25): void {
    this.to(this.out.gain, v, soft);
  }

  hear(e: Ears, dt: number): void {
    const { beds, last } = this;
    const r = this.random;
    const right = (e.heading * Math.PI) / 180;
    const side = (x: number, y: number) => {
      const [dx, dy] = [x - e.x, y - e.y];
      return clamp((dx * Math.cos(right) - dy * Math.sin(right)) / Math.max(Math.hypot(dx, dy), 3), -1, 1) * 0.85;
    };
    const night = clamp(Math.min(Math.abs(e.hour - 1.5), Math.abs(e.hour - 25.5)) / 5);
    const city = clamp((1500 - e.high) / 450);
    const aloft = clamp(e.over / 60);
    const [rain, snow, storm, buran, fog] = ['rain', 'snow', 'storm', 'buran', 'fog'].map((w) => Number(e.weather === w));
    const wet = rain || storm;
    const inside = e.how === 'drive' ? 0.45 : e.how === 'ride' ? 0.7 : 1;

    this.gust = clamp(this.gust + (r() - 0.5) * dt * 1.6 + (0.45 - this.gust) * dt * 0.12, 0.1, 1);
    const wind = 0.014 + 0.05 * aloft + 0.07 * clamp((e.high - 1300) / 1500) + 0.16 * storm + 0.24 * buran + 0.03 * snow;
    const rush = e.how === 'fly' ? (e.speed / 30) ** 2 * 0.16 : e.how === 'drive' ? (e.speed / 27) ** 2 * 0.1 : e.how === 'ski' ? (e.speed / 24) ** 2 * 0.15 : e.how === 'ride' ? 0.022 : 0;
    this.to(beds.wind.gain.gain, wind * (0.4 + 1.3 * this.gust) * inside + rush, 0.4);
    this.to(beds.wind.filter.frequency, 280 + 380 * this.gust + (e.how === 'fly' || e.how === 'ski' ? e.speed * 16 : 0), 0.4);
    this.to(beds.hum.gain.gain, city * (0.026 + 0.04 * night) * (1 - 0.5 * aloft) * (1 - 0.3 * (snow + buran + fog)) * inside, 0.8);
    this.to(beds.leaves.gain.gain, e.leaves * 0.05 * (0.25 + 1.2 * this.gust) * (1 - aloft) * (1 + storm + buran), 0.5);
    this.to(beds.rain.gain.gain, wet * 0.1 * (1 + 0.4 * storm), 0.7);
    this.to(beds.drops.gain.gain, wet * (e.how === 'drive' || e.how === 'ride' ? 0.16 : 0.06), 0.7);

    // ---- water runs in the ditches
    const flow = e.season === 'winter' ? 0 : clamp(1 - e.water / 11) ** 2 * (1 - aloft) * inside * (e.season === 'spring' ? 1.25 : 1);
    this.to(beds.water.gain.gain, flow * (0.17 + 0.08 * r()), 0.06);
    this.to(beds.ripple.gain.gain, flow * (0.05 + 0.075 * r()), 0.05);
    this.to(beds.water.filter.frequency, 800 + 420 * r(), 0.12);
    last.drop -= dt;
    if (flow > 0.05 && last.drop < 0) {
      last.drop = 0.03 + 0.13 * r();
      const f = 420 + 900 * r() ** 2;
      this.voice([[0, f, 0], [0.004, f, 1], [0.03 + 0.03 * r(), f * (1.25 + 0.5 * r()), 0]], { gain: 0.07 * flow * (0.3 + r()), at: r() * 0.8 - 0.4, echo: 0 });
    }

    // ---- cars: the four one hears best
    const near = e.cars.map((c) => ({ c, v: (clamp(c.v / 13) * 0.9 + 0.1) / (1 + ((Math.hypot(c.x - e.x, c.y - e.y) + e.over) / 9) ** 2) })).sort((a, b) => b.v - a.v);
    this.passing.forEach((bed, i) => {
      const n = near[i];
      this.to(bed.gain.gain, n ? n.v * 0.46 * inside * (1 + 0.9 * wet) : 0, 0.15);
      if (!n) return;
      this.to(bed.pan.pan, side(n.c.x, n.c.y), 0.12);
      this.to(bed.filter.frequency, 380 + n.c.v * 42 + wet * 900, 0.2);
    });

    // ---- one's own engine: five gears, each of them starts lower
    const { motor } = this;
    const driving = e.how === 'drive';
    const v = Math.abs(e.speed);
    const gear = Math.min(Math.floor(v / 6.2), 4);
    const turns = driving ? 850 + (v - gear * 6.2) * (gear ? 260 : 330) + gear * 260 + e.effort * 420 : 850;
    this.to(motor.low.frequency, turns / 60, 0.09);
    this.to(motor.high.frequency, turns / 30, 0.09);
    this.to(motor.filter.frequency, 170 + e.effort * 520 + v * 12, 0.1);
    this.to(motor.gain.gain, driving ? 0.075 + 0.06 * e.effort : 0, 0.12);
    // a ski hisses, and louder when its edge works
    const skiing = e.how === 'ski';
    this.to(beds.tyres.gain.gain, driving ? clamp(v / 27) * 0.2 * (1 + 0.5 * wet) : skiing ? clamp(v / 14) * (0.05 + 0.2 * e.effort) : 0, skiing ? 0.07 : 0.15);
    this.to(beds.tyres.filter.frequency, skiing ? 1500 + v * 70 + e.effort * 900 : 300 + v * 22, 0.2);
    this.to(this.wire.gain.gain, e.how === 'ride' ? 0.012 : 0, 0.5);
    this.to(beds.cabin.gain.gain, e.how === 'ride' ? 0.05 : 0, 0.5);

    // ---- feet and wings
    const step = Math.floor(e.steps);
    if (step !== last.step && e.how === 'walk' && e.pace > 0.3) {
      const hard = clamp(0.55 + e.pace / 9, 0.5, 1.15);
      this.shot(this.sole(e.floor, wet > 0, Math.floor(r() * 4)), { gain: 0.6 * hard, rate: 0.92 + 0.16 * r(), at: step % 2 ? 0.09 : -0.09, echo: e.floor === 'stone' ? 0.22 : 0.06 });
    }
    last.step = step;
    if (e.how === 'fly' && e.beat < last.beat && e.effort > 0.15) this.flap(e.effort);
    last.beat = e.beat;

    // ---- the living
    const day = clamp((e.hour - 5) * 1.2) * clamp((20.8 - e.hour) * 1.2);
    last.bird -= dt;
    if (last.bird < 0) {
      const busy = { winter: 0.3, spring: 1.5, summer: 1, autumn: 0.6 }[e.season] * day * (1 - 0.8 * wet) * (1 - aloft) * (0.25 + 0.75 * e.leaves + 0.25 * Number(e.season === 'winter'));
      last.bird = 0.4 + r() * 1.6;
      if (r() < busy * 0.5) this.bird(e.season);
    }
    this.to(this.crickets.gain, Number(e.season === 'summer') * (1 - day) * (1 - aloft) * (1 - wet) * inside * (0.35 + 0.65 * e.leaves) * 0.02, 1);
  }

  honkFrom(e: Pick<Ears, 'x' | 'y' | 'heading'>, x: number, y: number): void {
    this.honk(...heard(e, x, y));
  }

  wingsFrom(e: Pick<Ears, 'x' | 'y' | 'heading'>, x: number, y: number, many: number): void {
    const [at, near] = heard(e, x, y);
    if (near > 0.12) this.wings(at, near, many);
  }
}

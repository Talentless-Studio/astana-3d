/** The clock, the season and the weather on their way from one state to another. */
import { type Growth, growthBetween, type Light, lightAt, type Season, sunOf, sunset, type Weather } from './light.ts';

export interface When {
  /** what the clocks of Astana show, 0..24 */
  hour: number;
  season: Season;
  weather: Weather;
}

/** The two hours behind the words "day" and "night": low sun from the south-west, the first dark. */
export const DAY_HOUR = 16;
export const nightHour = (season: Season) => Math.min(sunset(season) + 2.6, 23.5);

const ease = (t: number) => t * t * (3 - 2 * t);
/** The short way round the clock. */
const between = (from: number, to: number) => ((((to - from) % 24) + 36) % 24) - 12;

export class Climate {
  /** where it is going */
  readonly when: When;
  /** what the clock shows on the way */
  hour: number;
  light: Light;
  growth: Growth;
  private from: { hour: number; season: Season; weather: Weather };
  private start = -1;
  private seconds = 0;
  private share = 1;

  constructor(when: When) {
    this.when = { ...when };
    this.from = { ...when };
    this.hour = when.hour;
    this.light = lightAt(sunOf(when.season, when.hour), when.weather);
    this.growth = growthBetween(when.season, when.season, 1);
  }

  get running(): boolean {
    return this.share < 1;
  }

  /** The sun is up. */
  get day(): boolean {
    return sunOf(this.when.season, this.when.hour)[2] > 0;
  }

  go(to: Partial<When>, seconds: number): void {
    // a change in the middle of another one starts from what is nearest to the picture
    this.from = { hour: this.hour, season: this.share > 0.5 ? this.when.season : this.from.season, weather: this.share > 0.5 ? this.when.weather : this.from.weather };
    Object.assign(this.when, to);
    this.when.hour = ((this.when.hour % 24) + 24) % 24;
    this.seconds = seconds;
    this.start = -1;
    this.share = 0;
  }

  /** Moves everything on; true when the picture has changed. */
  step(now: number): boolean {
    if (this.share >= 1) return false;
    if (this.start < 0) this.start = now;
    this.share = this.seconds ? Math.min((now - this.start) / this.seconds, 1) : 1;
    this.mix(ease(this.share));
    return true;
  }

  /** A state in between for a film: `share` of the way from one to the other. */
  at(from: When, to: When, share: number): void {
    this.from = from;
    Object.assign(this.when, to);
    this.share = 1;
    this.mix(share);
  }

  private mix(t: number): void {
    const { from, when } = this;
    this.hour = (((from.hour + between(from.hour, when.hour) * t) % 24) + 24) % 24;
    const [a, b] = [sunOf(from.season, this.hour), sunOf(when.season, this.hour)];
    const mixed = a.map((v, i) => v + (b[i] - v) * t);
    const size = Math.hypot(...mixed) || 1;
    this.light = lightAt([mixed[0] / size, mixed[1] / size, mixed[2] / size], when.weather, from.weather, t);
    this.growth = growthBetween(from.season, when.season, t);
  }
}

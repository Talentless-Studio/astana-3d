/** Everything around a walker that moves by itself: cars, people, birds. Brings together who goes where and who looks how. */
import type { PerspectiveCamera } from 'three';
import { STREET_TILE } from '../../../shared/street.ts';
import type { City } from '../city/city.ts';
import type { When } from '../city/climate.ts';
import { Birds } from './birds.ts';
import { type BlockData, THING } from './block.ts';
import { Crowd } from './crowd.ts';
import type { Drive, Obstacle } from './drive.ts';
import { Folk, PERSON } from './folk.ts';
import type { Shadows } from './shadows.ts';
import { type Kind, Things } from './things.ts';
import { type Net, Traffic } from './traffic.ts';
import { UNDER, Underneath } from './vehicle-ground.ts';
import { VEHICLES } from './vehicles.ts';

const [COURIER, SCOOTER] = ['courier', 'scooter'].map((name) => VEHICLES.findIndex((v) => v.name === name));

export interface LifeOptions {
  cars: number;
  people: number;
  /** how far they are drawn, metres */
  cars_: number;
  people_: number;
}

/** How full the streets are, by the hour: 0 = nobody, 1 = everybody is on the way home. */
const HOURS = [0.2, 0.13, 0.1, 0.08, 0.08, 0.12, 0.3, 0.62, 0.92, 0.86, 0.75, 0.75, 0.8, 0.84, 0.8, 0.82, 0.88, 0.96, 1, 0.95, 0.8, 0.62, 0.45, 0.3];
export function crowdAt(hour: number): number {
  const i = Math.floor(hour) % 24;
  return HOURS[i] + (HOURS[(i + 1) % 24] - HOURS[i]) * (hour - Math.floor(hour));
}

export class Life {
  readonly traffic: Traffic;
  readonly crowd: Crowd;
  /** an hour of the day, 0..24: at night most people sleep */
  private hour = 16;
  /** 0..1: in rain and snow fewer people walk */
  private wet = 0;
  /** what drivers see of a visitor; null = somebody who is not on the ground */
  visitor: Obstacle | null = null;
  /** metres that people leave around whoever is there: more when somebody is shown something, or they walk into the picture */
  aside = 1.5;
  /** the car a visitor has taken */
  own: Drive | null = null;
  /** a car stands before a visitor and would like to go on */
  onHonk = (_x: number, _y: number) => {};
  private city: City;
  private fetch: (tx: number, ty: number) => Promise<Net>;
  private asked = new Set<string>();
  private moving: Things;
  private under: Underneath;
  private folk: Folk;
  readonly birds: Birds;
  /** couriers on bicycles and people on kick scooters */
  private riders = new Crowd({ most: 5, near: 60, far: 110 }, 4.6);
  private flocks = new Map<string, Float32Array>();
  /** 0 = asleep, 1 = on the ground, -1 = the places have changed */
  private awake = 0;
  private list: Float32Array;
  private shades: Float32Array;
  private honked = 0;
  /** somebody sits in the visitor's car: its lamps are on */
  driven = false;
  /** whoever is there besides the crowd, PERSON numbers each: see wonders.ts */
  guests: number[] = [];

  constructor(city: City, shadows: Shadows, uniforms: Record<string, { value: unknown }>, car: Kind, fetch: Life['fetch'], options: LifeOptions) {
    [this.city, this.fetch] = [city, fetch];
    this.traffic = new Traffic({ most: options.cars, near: options.cars_ * 0.62, far: options.cars_ });
    this.crowd = new Crowd({ most: options.people, near: options.people_ * 0.55, far: options.people_ });
    this.moving = new Things(city, shadows, uniforms, { car }, true);
    this.under = new Underneath(city, uniforms);
    this.folk = new Folk(city, shadows, uniforms);
    this.birds = new Birds(city, shadows, uniforms);
    this.list = new Float32Array((options.cars + 60) * THING);
    this.shades = new Float32Array((options.cars + 60) * UNDER);
  }

  add(key: string, data: BlockData): void {
    const none = new Float32Array(0);
    this.crowd.add(key, data.walks, data.things.stop ?? none, data.things.bench ?? none, THING);
    this.riders.add(key, data.walks, none, none, THING);
    this.under.add(key, data.things.car);
    if (!data.flocks.length) return;
    this.flocks.set(key, data.flocks);
    this.awake = -1;
  }

  remove(key: string): void {
    this.crowd.remove(key);
    this.riders.remove(key);
    this.under.remove(key);
    if (this.flocks.delete(key)) this.awake = -1;
  }

  sky({ hour, weather }: When): void {
    this.hour = hour;
    this.wet = Number(weather === 'rain' || weather === 'snow' || weather === 'storm' || weather === 'buran');
  }

  leave(): void {
    this.traffic.clear();
    this.crowd.clear();
    this.riders.clear();
    this.moving.clear();
    this.under.draw(this.shades, 0);
    this.folk.draw(new Float32Array(0), 0);
    this.birds.flock(new Float32Array(0));
  }

  /** How the ground falls to the right of a car, metres a metre. */
  private slope(x: number, y: number, turn: number): number {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    return (this.city.height(x + c, y - s) - this.city.height(x - c, y + s)) / 2;
  }

  /** The roads of the tiles around, and no others. */
  private roads(x: number, y: number): void {
    const near = new Set<string>();
    for (const dx of [-420, 420]) for (const dy of [-420, 420]) near.add(`${Math.floor((x + dx) / STREET_TILE)}_${Math.floor((y + dy) / STREET_TILE)}`);
    for (const key of this.traffic.known) if (!near.has(key)) this.traffic.remove(key);
    for (const key of near) {
      if (this.asked.has(key) || this.traffic.has(key) || !this.city.index.streets.includes(key)) continue;
      this.asked.add(key);
      const [tx, ty] = key.split('_').map(Number);
      void this.fetch(tx, ty)
        .then((net) => this.traffic.add(key, net))
        .finally(() => this.asked.delete(key));
    }
  }

  update(dt: number, x: number, y: number, camera: PerspectiveCamera): void {
    const { city, traffic, crowd, list, shades, visitor, own } = this;
    this.roads(x, y);
    const full = crowdAt(this.hour);
    traffic.step(Math.min(dt, 0.1), city.uniforms.uTime.value, x, y, full, visitor);
    let n = 0;
    for (const c of traffic.cars) {
      const [mx, my] = [(c.x + c.bx) / 2, (c.y + c.by) / 2];
      if (mx > 1e8 || (n + 2) * THING > list.length) continue;
      const z = city.height(mx, my);
      const turn = Math.atan2(c.x - c.bx, c.y - c.by);
      shades.set([mx, my, z, turn, 0, this.slope(mx, my, turn), c.kind.model, c.braking ? 2 : 1], n * UNDER);
      list.set([mx, my, z, turn, 1, c.tone, 100 + c.kind.model, c.braking ? 2 : 1], n++ * THING);
      if (visitor && c.waited > 2.5 && Math.hypot(c.x - x, c.y - y) < 6 && performance.now() - this.honked > 6000) {
        this.honked = performance.now();
        this.onHonk(c.x, c.y);
      }
    }
    if (own?.there) {
      const { at, kind, tone } = own;
      const [z, turn, state] = [city.height(at.x, at.y), (own.heading * Math.PI) / 180, own.braking ? 2 : Number(this.driven)];
      shades.set([at.x, at.y, z, turn, 0, this.slope(at.x, at.y, turn), kind.model, state], n * UNDER);
      list.set([at.x, at.y, z, turn, 1, tone, 100 + kind.model, state], n++ * THING);
    }
    // hardly anybody rides through snow and rain, and nobody orders a pizza to the top of a mountain
    this.riders.step(Math.min(dt, 0.1), x, y, city.height(x, y) > 1250 ? 0 : full * (this.wet || city.uniforms.uGrass.value.w < 400 ? 0.2 : 1), 1.7);
    for (let k = 0; k < this.riders.count * PERSON && (n + 1) * THING <= list.length; k += PERSON) {
      const [px, py, , turn, , look] = this.riders.list.subarray(k, k + PERSON);
      const model = look < 0.62 ? COURIER : SCOOTER;
      const z = city.height(px, py);
      shades.set([px, py, z, turn, 0, this.slope(px, py, turn), model, 1], n * UNDER);
      list.set([px, py, z, turn, 1, look, 100 + model, 1], n++ * THING);
    }
    this.moving.show({ car: list.subarray(0, n * THING) });
    this.moving.update(camera);
    this.under.draw(shades, n);

    crowd.dry = !this.wet && city.uniforms.uGrass.value.w > 700;
    crowd.step(Math.min(dt, 0.1), x, y, full * (1 - 0.55 * this.wet), visitor && visitor.long > 1 ? 2.9 : this.aside);
    for (let k = 0; k < crowd.count; k++) crowd.list[k * PERSON + 2] = city.height(crowd.list[k * PERSON], crowd.list[k * PERSON + 1]);
    // the birds are afraid of guests as well
    const people = crowd.count + this.guests.length / PERSON;
    crowd.list.set(this.guests, crowd.count * PERSON);
    this.folk.draw(crowd.list, people);

    // at night they sleep under the roofs
    const awake = Number(city.uniforms.uSun.value.z > 0);
    if (awake !== this.awake) {
      this.awake = awake;
      this.birds.flock(awake ? Float32Array.from([...this.flocks.values()].flatMap((f) => [...f])) : new Float32Array(0));
    }
    // an eagle frightens them from far away, a car more than somebody on foot
    this.birds.fear = visitor ? (visitor.long > 1 ? 7 : 3) : 12;
    this.birds.update(camera, dt, crowd.list, people);
  }
}

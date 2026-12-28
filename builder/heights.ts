/**
 * Height of a building, in this order:
 *   1. the `height` tag;
 *   2. `building:levels`, 3 m a floor and 1 m for the plinth and the parapet;
 *   3. an estimate: the median floor count of the tagged buildings of the same type and
 *      footprint size in this very data set. Blocks of flats first look at the five nearest
 *      tagged blocks within 400 m, because a micro-district was usually built in one go.
 * Which of the three was used is stored for every building.
 */
import type { Tags } from './pbf.ts';

export const SOURCE = { height: 0, levels: 1, guess: 2 } as const;
export type Source = (typeof SOURCE)[keyof typeof SOURCE];

export const FLOOR = 3;
export const PLINTH = 1;
export const fromLevels = (levels: number) => levels * FLOOR + PLINTH;

/** The tallest building of the city is 168 m; anything above 200 m is a typo. */
const MAX_HEIGHT = 200;
const MAX_LEVELS = 45;

/** "12", "12 m", "12,5", "12.5м" → metres; null for anything else. */
export function parseHeight(value: string | undefined): number | null {
  const m = value?.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:m|м)?$/i);
  if (!m) return null;
  const h = Number(m[1].replace(',', '.'));
  return h >= 1.5 && h <= MAX_HEIGHT ? h : null;
}

/** "5", "2.5", "1, 2, 3", "5-9" → the largest number of floors; null for anything else. */
export function parseLevels(value: string | undefined): number | null {
  if (!value || !/^[\d\s.,;–-]+$/.test(value)) return null;
  const list = value.split(/[;–-]|,\s+/).map((s) => Number(s.trim().replace(',', '.')));
  const levels = Math.max(...list.filter((n) => Number.isFinite(n)));
  return levels >= 1 && levels <= MAX_LEVELS ? levels : null;
}

export const TYPES = ['house', 'flats', 'shop', 'office', 'industry', 'school', 'health', 'faith', 'garage', 'shed', 'canopy', 'other'] as const;
export type Type = (typeof TYPES)[number];

const TYPE_OF: Record<string, Type> = {
  house: 'house', detached: 'house', semidetached_house: 'house', terrace: 'house', bungalow: 'house', allotment_house: 'house', cabin: 'house', hut: 'house', residential: 'house',
  apartments: 'flats', dormitory: 'flats',
  retail: 'shop', supermarket: 'shop', kiosk: 'shop', commercial: 'shop',
  office: 'office', hotel: 'office', government: 'office', civic: 'office', public: 'office',
  // as large and as new as offices, and nothing like the small sheds that make up most of "other"
  stadium: 'office', museum: 'office', theatre: 'office', sports_centre: 'office', sports_hall: 'office', train_station: 'office',
  industrial: 'industry', warehouse: 'industry', hangar: 'industry', storage_tank: 'industry', service: 'industry', greenhouse: 'industry',
  school: 'school', kindergarten: 'school', university: 'school', college: 'school',
  hospital: 'health', clinic: 'health',
  church: 'faith', mosque: 'faith', cathedral: 'faith', chapel: 'faith', religious: 'faith',
  garage: 'garage', garages: 'garage',
  shed: 'shed', ruins: 'shed', farm_auxiliary: 'shed',
  roof: 'canopy', carport: 'canopy',
};

/** `building=yes` says nothing; then amenity and shop tags help, and the rest stays "other". */
export function typeOf(tags: Tags): Type {
  const direct = TYPE_OF[tags.building ?? tags['building:part'] ?? ''];
  if (direct) return direct;
  const amenity = tags.amenity;
  if (amenity === 'school' || amenity === 'kindergarten' || amenity === 'university' || amenity === 'college') return 'school';
  if (amenity === 'hospital' || amenity === 'clinic') return 'health';
  if (amenity === 'place_of_worship') return 'faith';
  if (tags.shop) return 'shop';
  if (tags.office || tags.tourism === 'hotel') return 'office';
  return 'other';
}

/** Garages, sheds and canopies hardly ever carry a floor count, and one floor of a garage is not 4 m. */
const FIXED: Partial<Record<Type, number>> = { garage: 3, shed: 2.7, canopy: 3.5 };
const SIZES = [35, 80, 150, 250, 400, 700, 1200, 2500, Infinity];
export const sizeOf = (area: number) => SIZES.findIndex((s) => area < s);
/** A cell of the table is trusted from this many tagged buildings. */
const ENOUGH = 15;
const NEAR = 400;
const NEIGHBOURS = 5;

export interface Sample {
  type: Type;
  area: number;
  x: number;
  y: number;
  levels: number;
}

const median = (sorted: number[]) => sorted[sorted.length >> 1];

export class Estimator {
  private cells = new Map<string, number>();
  private flats = new Map<string, Sample[]>();

  constructor(samples: Sample[]) {
    const lists = new Map<string, number[]>();
    const push = (key: string, v: number) => {
      const list = lists.get(key);
      if (list) list.push(v);
      else lists.set(key, [v]);
    };
    for (const s of samples) {
      push(`${s.type}/${sizeOf(s.area)}`, s.levels);
      push(`*/${sizeOf(s.area)}`, s.levels);
      push(s.type, s.levels);
      if (s.type === 'flats') {
        const key = this.block(s.x, s.y);
        const list = this.flats.get(key);
        if (list) list.push(s);
        else this.flats.set(key, [s]);
      }
    }
    for (const [key, list] of lists) if (list.length >= ENOUGH) this.cells.set(key, median(list.sort((a, b) => a - b)));
  }

  private block = (x: number, y: number) => `${Math.floor(x / NEAR)}/${Math.floor(y / NEAR)}`;

  /** Floors for a building without tags. `skip` leaves one sample out for the cross-check. */
  levels(type: Type, area: number, x: number, y: number, skip?: Sample): number {
    if (type === 'flats') {
      const near: [number, number][] = [];
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const s of this.flats.get(this.block(x + i * NEAR, y + j * NEAR)) ?? []) {
            const d = Math.hypot(s.x - x, s.y - y);
            if (s !== skip && d < NEAR) near.push([d, s.levels]);
          }
        }
      }
      if (near.length >= 3) {
        const best = near.sort((a, b) => a[0] - b[0]).slice(0, NEIGHBOURS);
        return median(best.map((n) => n[1]).sort((a, b) => a - b));
      }
    }
    // a one-room outbuilding is one floor whatever the table says
    if (area < SIZES[0] && type !== 'flats') return 1;
    const size = sizeOf(area);
    return this.cells.get(`${type}/${size}`) ?? this.cells.get(type) ?? this.cells.get(`*/${size}`) ?? 1;
  }

  height(type: Type, area: number, x: number, y: number): number {
    const fixed = FIXED[type];
    if (fixed) return fixed;
    if (area < SIZES[0] && type !== 'flats') return 3;
    return fromLevels(this.levels(type, area, x, y));
  }

  /** How far the estimate is from the truth on the buildings where the truth is known. */
  check(samples: Sample[]): { samples: number; exact: number; withinOneFloor: number; meanErrorFloors: number } {
    let exact = 0;
    let close = 0;
    let sum = 0;
    for (const s of samples) {
      const d = Math.abs(this.levels(s.type, s.area, s.x, s.y, s) - s.levels);
      if (d < 0.5) exact++;
      if (d <= 1) close++;
      sum += d;
    }
    return { samples: samples.length, exact, withinOneFloor: close, meanErrorFloors: Number((sum / samples.length).toFixed(2)) };
  }

  table(): Record<string, number> {
    return Object.fromEntries([...this.cells].sort(([a], [b]) => (a < b ? -1 : 1)));
  }
}

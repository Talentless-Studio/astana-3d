/**
 * What somebody sees who walks: everything between the houses, cut into the same 2 km tiles
 * as the buildings. Lines are exact to 10 cm. Every line has a corner on the border of a tile,
 * so a road belongs to one tile piece by piece and still runs on without a gap.
 */
import { type Column, encode } from '../shared/container.ts';
import { FIELDS, type Field, SPOTS, type Spot, STREET_TILE as TILE, TRADES, type Trade, WAYS, type Way } from '../shared/street.ts';
import { dry } from './classes.ts';
import { area, clip, type Ring, simplify } from './geometry.ts';
import type { Line, Place, Shape } from './osm.ts';
import type { Tags } from './pbf.ts';

/** 0 unknown, 1 asphalt, 2 paving stones, 3 bare earth, 4 concrete, 5 cobbles, 6 planks */
const SURFACE: [RegExp, number][] = [[/^asphalt|^paved|chipseal/, 1], [/paving_stones|bricks|tiles/, 2], [/sett|cobble|unhewn/, 5], [/concrete/, 4], [/wood|metal/, 6], [/unpaved|ground|dirt|gravel|compacted|earth|sand|grass|mud|pebble|clay/, 3]];

/** Thinning, metres: nobody will miss a bend of 40 cm in a river. */
const ROUGH: Partial<Record<Way | Field, number>> = { track: 0.35, path: 0.35, river: 0.5, stream: 0.4, rail: 0.25, street: 0.2, service: 0.2, wood: 1, scrub: 1, rock: 1.5, water: 0.5, lawn: 0.4, cemetery: 0.6, park: 0.5, site: 0.6 };
/** a tile knows this much of its neighbours */
const EDGE = 60;
/** What belongs to the models of the landmarks, by its number in OpenStreetMap: steps, terraces, statues. */
const MODELLED = new Set<number>([
  1454123095, 1454123096, 1454123097, 1454123098, 1548129893, 1548129894, 1548129895, // bayterek
  3464331, 258105288, 1449295038, 1449295054, // khan_shatyr
  19079236, 513991511, 513991514, 1099871715, 1099871716, 1099871731, 1099871732, 1138239988, // peace_palace
]);

export function wayOf(t: Tags): Way | null {
  const under = !!t.tunnel && t.tunnel !== 'no';
  if (t.highway) {
    if (under) return null;
    const h = t.highway.replace('_link', '');
    if (h === 'residential' || h === 'unclassified' || h === 'living_street' || h === 'road') return 'street';
    if (h === 'service') return t.service === 'parking_aisle' ? 'aisle' : 'service';
    if (h === 'busway') return 'service';
    if (h === 'footway') return t.footway === 'sidewalk' ? 'sidewalk' : t.footway === 'crossing' ? 'crossing' : 'footway';
    if (h === 'bridleway') return 'path';
    return (WAYS.slice(0, 16) as readonly string[]).includes(h) && h !== 'aisle' && h !== 'sidewalk' && h !== 'crossing' ? (h as Way) : null;
  }
  if (t.railway === 'rail') return under ? null : 'rail';
  if (t.waterway) return under ? null : t.waterway === 'ditch' || t.waterway === 'drain' ? 'ditch' : t.waterway === 'river' || t.waterway === 'stream' || t.waterway === 'canal' ? t.waterway : null;
  if (t.natural === 'tree_row') return 'trees';
  if (t['piste:type'] === 'downhill') return 'piste';
  if (t.barrier === 'fence' || t.barrier === 'wall' || t.barrier === 'hedge') return t.barrier;
  if (t.barrier === 'city_wall') return 'wall';
  if (t.barrier === 'guard_rail') return 'guard';
  return t.barrier === 'retaining_wall' ? 'retaining' : null;
}

export function fieldOf(t: Tags): Field | null {
  if (t.highway === 'pedestrian' || t.highway === 'footway' || t.place === 'square' || t['area:highway'] === 'footway' || t['area:highway'] === 'pedestrian') return 'plaza';
  if (t.highway === 'service' || t.aeroway === 'apron') return 'apron';
  if (t.leisure === 'swimming_pool') return 'pool';
  if (t.amenity === 'fountain') return 'fountain';
  if (t.natural === 'water' || t.landuse === 'reservoir') return dry(t) ? null : 'water';
  if (t.leisure === 'pitch') {
    if (/soccer|football|futsal/.test(t.sport ?? '')) return 'soccer';
    if (/basketball|streetball/.test(t.sport ?? '')) return 'basketball';
    return /tennis/.test(t.sport ?? '') ? 'tennis' : 'pitch';
  }
  if (t.leisure === 'track') return 'running';
  if (t.leisure === 'playground') return 'playground';
  if (t.amenity === 'parking') return /underground|multi-storey|rooftop/.test(t.parking ?? '') ? null : 'parking';
  if (t.landuse === 'flowerbed') return 'flowers';
  if (t.leisure === 'park' || t.leisure === 'garden') return 'park';
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
  if (t.natural === 'scrub' || t.landuse === 'orchard') return 'scrub';
  if (t.landuse === 'grass' || t.landuse === 'village_green' || t.natural === 'grassland' || t.landuse === 'recreation_ground' || t.landuse === 'meadow') return 'lawn';
  if (t.natural === 'sand' || t.natural === 'beach') return 'sand';
  if (t.natural === 'bare_rock' || t.natural === 'scree' || t.natural === 'shingle' || t.natural === 'glacier') return 'rock';
  if (t.landuse === 'construction') return 'site';
  return t.landuse === 'cemetery' ? 'cemetery' : null;
}

const TRADE: [RegExp, Trade][] = [
  [/^(cafe|restaurant|fast_food|bar|pub|ice_cream|food_court|bakery|confectionery|pastry|coffee|tea|biergarten|nightclub|hookah_lounge)$/, 'food'],
  [/^(pharmacy|chemist|medical_supply)$/, 'pharmacy'],
  [/^(bank|bureau_de_change|money_lender|pawnbroker|money_transfer|insurance|payment_centre)$/, 'bank'],
  [/^(hairdresser|beauty|cosmetics|massage|perfumery|tattoo|spa)$/, 'beauty'],
  [/^(clothes|shoes|jewelry|bag|boutique|fashion_accessories|watches|leather|fabric|tailor|baby_goods|optician)$/, 'clothes'],
  [/^(electronics|mobile_phone|computer|copyshop|photo|hifi|appliance|internet_cafe|telecommunication)$/, 'tech'],
  [/^(car|car_parts|car_repair|tyres|car_wash|vehicle_inspection|motorcycle|driving_school|car_rental)$/, 'car'],
  [/^(clinic|doctors|dentist|hospital|veterinary|laboratory|centre|physiotherapist)$/, 'health'],
  [/^(hotel|hostel|guest_house|apartment|motel)$/, 'hotel'],
  [/^(theatre|cinema|museum|library|arts_centre|gallery|community_centre|place_of_worship|attraction|music_venue|events_venue|studio)$/, 'culture'],
  [/^(school|kindergarten|university|college|language_school|training|childcare|music_school|prep_school)$/, 'school'],
  [/^(post_office|parcel_locker|outpost|courier)$/, 'post'],
  [/^(florist|garden_centre)$/, 'flowers'],
  [/^(books|stationery|newsagent)$/, 'books'],
  [/^(fuel|charging_station)$/, 'fuel'],
];
export function tradeOf(t: Tags): Trade | null {
  const what = t.shop && t.shop !== 'vacant' && t.shop !== 'no' ? t.shop : (t.amenity ?? t.tourism ?? t.healthcare ?? t.craft ?? t.leisure);
  if (what) for (const [test, trade] of TRADE) if (test.test(what)) return trade;
  if (t.shop && t.shop !== 'vacant' && t.shop !== 'no') return 'shop';
  if (t.office || t.craft) return 'office';
  return /^(marketplace|courthouse|police|fire_station|townhall|sauna|public_bath|fitness_centre|sports_centre|dance|bowling_alley)$/.test(what ?? '') ? 'other' : null;
}

const PLACED: Record<string, Spot> = { bench: 'bench', waste_basket: 'bin', atm: 'atm', payment_terminal: 'atm', toilets: 'toilets', drinking_water: 'drink', fountain: 'fountain', bicycle_parking: 'bikes', bicycle_rental: 'bikes', recycling: 'recycling', waste_disposal: 'dump', charging_station: 'charger', post_box: 'post', parcel_locker: 'parcel', shelter: 'shelter' };

function spotOf(t: Tags): Spot | null {
  if (t.natural === 'tree') return t.leaf_type === 'needleleaved' || /picea|pinus|abies|thuja|juniper/i.test(t.genus ?? t.species ?? '') ? 'conifer' : 'tree';
  if (t.railway === 'subway_entrance') return 'metro';
  if (t.highway === 'bus_stop') return 'stop';
  if (t.highway === 'traffic_signals') return 'signals';
  if (t.highway === 'crossing') return t.crossing === 'unmarked' || t.crossing === 'informal' ? null : 'crossing';
  if (t.highway === 'street_lamp') return 'lamp';
  if (t.traffic_calming) return 'hump';
  if (t.entrance) return t.entrance === 'staircase' ? 'stair' : t.entrance === 'main' ? 'entry' : t.entrance === 'shop' ? 'shopdoor' : /^(yes|home|service|main_entrance)$/.test(t.entrance) ? 'door' : null;
  if (t.historic === 'memorial' || t.historic === 'monument') return t.memorial === 'plaque' ? 'plaque' : /statue|bust/.test(t.memorial ?? '') || t.historic === 'monument' ? 'statue' : 'memorial';
  if (t.tourism === 'artwork') return t.artwork_type === 'mural' || t.artwork_type === 'graffiti' ? 'mural' : t.artwork_type === 'statue' || t.artwork_type === 'bust' ? 'statue' : 'sculpture';
  if (t.tourism === 'viewpoint') return 'view';
  if (t.tourism === 'picnic_site' || t.leisure === 'picnic_table') return 'picnic';
  if (t.tourism === 'information') return 'board';
  if (t.shop === 'kiosk' || t.kiosk === 'yes' || t.building === 'kiosk') return 'kiosk';
  if (t.amenity && PLACED[t.amenity] && !(t.amenity === 'atm' && t.name && t.shop)) return PLACED[t.amenity];
  if (t.name && tradeOf(t)) return 'poi';
  if (t.barrier === 'gate' || t.barrier === 'swing_gate' || t.barrier === 'wicket_gate') return 'gate';
  if (t.barrier === 'lift_gate') return 'barrier';
  if (t.barrier === 'bollard' || t.barrier === 'block') return 'bollard';
  if (t.advertising) return 'billboard';
  if (t.man_made === 'flagpole') return 'flag';
  if (t.man_made === 'chimney') return 'chimney';
  if (t.aerialway === 'pylon') return 'pylon';
  if (t.power === 'tower') return 'tower';
  if (t.power === 'pole') return 'pole';
  if (t.emergency === 'fire_hydrant') return 'hydrant';
  if (t.playground) return t.playground === 'swing' ? 'swing' : t.playground === 'slide' ? 'slide' : 'play';
  if (t.leisure === 'fitness_station') return 'fitness';
  return t.sport === 'table_tennis' ? 'table' : null;
}

/** "N", "90", "SW" as 1..255 of a full turn clockwise from north, 0 = not said */
function turnOf(text: string | undefined): number {
  if (!text) return 0;
  const at = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'].indexOf(text.trim().toUpperCase());
  const degrees = at >= 0 ? at * 22.5 : /^\d+(\.\d+)?$/.test(text.trim()) ? Number(text) : NaN;
  return Number.isFinite(degrees) ? 1 + (Math.round((degrees / 360) * 254) % 254) : 0;
}

const SIDE: Record<string, number> = { yes: 1, no: 2, none: 2, separate: 3 };
/** what is known about the pavements: two bits for the left one, two for the right one */
function sides(t: Tags): number {
  const all = t.sidewalk ?? t['sidewalk:both'];
  let [left, right] = [SIDE[t['sidewalk:left'] ?? ''] ?? 0, SIDE[t['sidewalk:right'] ?? ''] ?? 0];
  if (all === 'both' || all === 'yes') left = right = 1;
  else if (all === 'left') [left, right] = [1, 2];
  else if (all === 'right') [left, right] = [2, 1];
  else if (all && SIDE[all]) left = right = SIDE[all];
  return left | (right << 2);
}

const metres = (text: string | undefined) => {
  const n = Number.parseFloat((text ?? '').replace(',', '.'));
  return n > 0.2 && n < 60 ? n : 0;
};

interface Cell {
  lines: { way: Way; tags: Tags; points: number[]; name: number }[];
  fields: { field: Field; rings: Ring[] }[];
  spots: { spot: Spot; x: number; y: number; turn: number; name: number }[];
  signs: { slot: number; name: number }[];
  streets: string[];
  names: string[];
}

export interface Sign {
  tile: string;
  slot: number;
  tags: Tags;
}

const three = (t: Tags) => {
  const ru = t['name:ru'] ?? t.name;
  const kk = t['name:kk'] ?? t.name;
  return [ru, kk === ru ? '' : kk, t['name:en'] ?? ''].map((s) => s.replaceAll('|', '/').trim());
};

export function buildStreetTiles(lines: Line[], areas: Shape[], spots: Place[], signs: Sign[]): Map<string, Uint8Array> {
  const cells = new Map<string, Cell>();
  const cell = (tx: number, ty: number): Cell => {
    const key = `${tx}_${ty}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { lines: [], fields: [], spots: [], signs: [], streets: [], names: [] }));
    return c;
  };
  const number = (list: string[], text: string): number => {
    const i = list.indexOf(text);
    return i < 0 ? list.push(text) : i + 1;
  };

  // ---- lines
  const drawn = lines.flatMap((l) => {
    const way = MODELLED.has(l.id) ? null : wayOf(l.tags);
    return way ? [{ ...l, way }] : [];
  });
  drawn.sort((a, b) => WAYS.indexOf(a.way) - WAYS.indexOf(b.way) || a.id - b.id);
  // a node that two ways share must survive the thinning, or the crossroads falls apart
  const met = new Map<number, number>();
  for (const l of drawn) if (WAYS.indexOf(l.way) < 17) for (const r of l.refs) met.set(r, (met.get(r) ?? 0) + 1);
  for (const l of drawn) {
    const thin: number[] = [];
    for (let from = 0, i = 1; i < l.refs.length; i++) {
      if (i < l.refs.length - 1 && (met.get(l.refs[i]) ?? 0) < 2) continue;
      const run = simplify(l.points.slice(2 * from, 2 * i + 2), ROUGH[l.way] ?? 0.16);
      thin.push(...(thin.length ? run.slice(2) : run));
      from = i;
    }
    const points = notch(thin);
    for (const [tx, ty] of touched(points)) {
      const [x0, y0, x1, y1] = [tx * TILE - EDGE, ty * TILE - EDGE, (tx + 1) * TILE + EDGE, (ty + 1) * TILE + EDGE];
      let piece: number[] = [];
      const c = cell(tx, ty);
      const flush = () => {
        if (piece.length >= 4) c.lines.push({ way: l.way, tags: l.tags, points: piece, name: l.tags.highway && l.tags.name ? number(c.streets, three(l.tags).join('|')) : 0 });
        piece = [];
      };
      for (let i = 2; i < points.length; i += 2) {
        const [mx, my] = [(points[i - 2] + points[i]) / 2, (points[i - 1] + points[i + 1]) / 2];
        if (mx < x0 || mx > x1 || my < y0 || my > y1) flush();
        else {
          if (!piece.length) piece.push(points[i - 2], points[i - 1]);
          piece.push(points[i], points[i + 1]);
        }
      }
      flush();
    }
  }

  // ---- areas
  for (const { id, tags, polygons } of areas) {
    const field = MODELLED.has(id) ? null : fieldOf(tags);
    if (!field) continue;
    for (const rings of polygons) {
      if (area(rings[0]) < 3) continue;
      for (const [tx, ty] of touched(rings[0], true)) {
        const [x0, y0, x1, y1] = [tx * TILE - EDGE, ty * TILE - EDGE, (tx + 1) * TILE + EDGE, (ty + 1) * TILE + EDGE];
        const window = [x0, y0, x1, y0, x1, y1, x0, y1];
        const cut = rings.map((r) => simplify(clip(r, window), ROUGH[field] ?? 0.25)).filter((r, i) => r.length >= 6 && (i === 0 || Math.abs(area(r)) > 1));
        if (cut.length && cut[0].length >= 6 && Math.abs(area(cut[0])) > 3) cell(tx, ty).fields.push({ field, rings: cut.slice(0, 255) });
      }
    }
  }

  // ---- things and names
  for (const { id, tags, x, y } of spots) {
    const spot = MODELLED.has(id) ? null : spotOf(tags);
    if (!spot) continue;
    const c = cell(Math.floor(x / TILE), Math.floor(y / TILE));
    const trade = tradeOf(tags) ?? 'other';
    const named = tags.name && ['poi', 'stop', 'metro', 'statue', 'memorial', 'sculpture', 'mural', 'kiosk', 'fountain', 'view'].includes(spot);
    c.spots.push({ spot, x, y, turn: turnOf(tags.direction), name: named ? number(c.names, [...three(tags), TRADES.indexOf(trade)].join('|')) : 0 });
  }
  for (const { tile, slot, tags } of signs) {
    const trade = tradeOf(tags);
    const [tx, ty] = tile.split('_').map(Number);
    if (!trade || !tags.name) continue;
    const c = cell(tx, ty);
    c.signs.push({ slot, name: number(c.names, [...three(tags), TRADES.indexOf(trade)].join('|')) });
  }

  const out = new Map<string, Uint8Array>();
  for (const [key, c] of cells) {
    const [tx, ty] = key.split('_').map(Number);
    if (c.lines.length + c.fields.length + c.spots.length) out.set(key, pack(c, tx * TILE, ty * TILE));
  }
  return out;
}

/** Adds a corner wherever a line crosses the border of a tile or the edge that its neighbour keeps. */
function notch(points: number[]): number[] {
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay, bx, by] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
    const at: number[] = [];
    for (const [a, b] of [[ax, bx], [ay, by]]) {
      for (let k = Math.floor((Math.min(a, b) - EDGE) / TILE); k * TILE - EDGE <= Math.max(a, b); k++) {
        for (const v of [k * TILE - EDGE, k * TILE, k * TILE + EDGE]) {
          const t = (v - a) / (b - a);
          if (t > 1e-6 && t < 1 - 1e-6) at.push(t);
        }
      }
    }
    for (const t of at.sort((p, q) => p - q)) out.push(ax + (bx - ax) * t, ay + (by - ay) * t);
    out.push(bx, by);
  }
  return out;
}

/** The tiles a line runs through, or a polygon lies on. */
function touched(points: number[], whole = false): [number, number][] {
  const found = new Set<string>();
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    for (let tx = Math.floor((x0 - EDGE) / TILE); tx <= Math.floor((x1 + EDGE) / TILE); tx++) for (let ty = Math.floor((y0 - EDGE) / TILE); ty <= Math.floor((y1 + EDGE) / TILE); ty++) found.add(`${tx}_${ty}`);
  };
  if (whole) {
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);
    add(xs.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b)), ys.reduce((a, b) => Math.max(a, b)));
  } else for (let i = 2; i < points.length; i += 2) add(Math.min(points[i - 2], points[i]), Math.min(points[i - 1], points[i + 1]), Math.max(points[i - 2], points[i]), Math.max(points[i - 1], points[i + 1]));
  return [...found].map((k) => k.split('_').map(Number) as [number, number]);
}

function pack(c: Cell, ox: number, oy: number): Uint8Array {
  const dm = (v: number, o: number) => Math.round((v - o) * 10);
  const l = { way: [] as number[], width: [] as number[], flags: [] as number[], surface: [] as number[], sides: [] as number[], lanes: [] as number[], street: [] as number[], points: [] as number[], x: [] as number[], y: [] as number[] };
  const yes = (v: string | undefined) => !!v && v !== 'no';
  for (const { way, tags: t, points, name } of c.lines) {
    const signals = t.crossing === 'traffic_signals' || t['crossing:signals'] === 'yes';
    const marked = way === 'crossing' && t.crossing !== 'unmarked' && t.crossing !== 'informal' && t['crossing:markings'] !== 'no';
    const barrier = WAYS.indexOf(way) >= 21;
    l.way.push(WAYS.indexOf(way));
    l.width.push(Math.min(Math.round(metres(barrier ? t.height : (t.width ?? t.est_width)) * 4), 255));
    l.flags.push((t.oneway === 'yes' || way === 'motorway' || t.junction === 'roundabout' ? 1 : 0) | (yes(t.bridge) ? 2 : 0) | (yes(t.lit) ? 4 : 0) | (marked ? 8 : 0) | (signals ? 16 : 0) | (yes(t.covered) ? 32 : 0) | (t.junction === 'roundabout' || t.junction === 'circular' ? 64 : 0) | (t.oneway === '-1' ? 128 : 0));
    l.surface.push(barrier ? fenceOf(t) : (SURFACE.find(([test]) => test.test(t.surface ?? ''))?.[1] ?? 0));
    l.sides.push(sides(t));
    l.lanes.push(way === 'piste' ? hardOf(t) : Math.min(Number.parseInt(t.lanes ?? '0', 10) || 0, 12));
    l.street.push(name);
    l.points.push(points.length / 2);
    for (let i = 0; i < points.length; i += 2) {
      l.x.push(dm(points[i], ox));
      l.y.push(dm(points[i + 1], oy));
    }
  }
  const f = { field: [] as number[], rings: [] as number[], corners: [] as number[], x: [] as number[], y: [] as number[] };
  c.fields.sort((a, b) => FIELDS.indexOf(a.field) - FIELDS.indexOf(b.field) || a.rings[0][0] - b.rings[0][0]);
  for (const { field, rings } of c.fields) {
    f.field.push(FIELDS.indexOf(field));
    f.rings.push(rings.length);
    for (const r of rings) {
      f.corners.push(r.length / 2);
      for (let i = 0; i < r.length; i += 2) {
        f.x.push(dm(r[i], ox));
        f.y.push(dm(r[i + 1], oy));
      }
    }
  }
  c.spots.sort((a, b) => SPOTS.indexOf(a.spot) - SPOTS.indexOf(b.spot) || a.x - b.x);
  const u8 = (values: number[]): Column => ({ type: 'u8', values });
  const u16 = (values: number[]): Column => ({ type: 'u16', values });
  const run = (values: number[]): Column => ({ type: 'i32', values, delta: true, scale: 0.1 });
  return encode('street', { origin: [ox, oy], size: TILE, streets: c.streets, names: c.names }, {
    way: u8(l.way), width: u8(l.width), flags: u8(l.flags), surface: u8(l.surface), sides: u8(l.sides), lanes: u8(l.lanes), street: u16(l.street), points: u16(l.points), x: run(l.x), y: run(l.y),
    field: u8(f.field), rings: u8(f.rings), corners: u16(f.corners), fx: run(f.x), fy: run(f.y),
    spot: u8(c.spots.map((s) => SPOTS.indexOf(s.spot))), turn: u8(c.spots.map((s) => s.turn)), name: u16(c.spots.map((s) => s.name)), sx: run(c.spots.map((s) => dm(s.x, ox))), sy: run(c.spots.map((s) => dm(s.y, oy))),
    signSlot: u16(c.signs.map((s) => s.slot)), signName: u16(c.signs.map((s) => s.name)),
  });
}

/** 0 unknown, 1 bars, 2 sheet metal, 3 concrete, 4 wood, 5 wire, 6 stone or brick */
function fenceOf(t: Tags): number {
  const what = `${t.fence_type ?? ''} ${t.material ?? ''}`;
  if (/railing|bars|metal_bars|wrought/.test(what)) return 1;
  if (/sheet|corrugated|metal\b|steel/.test(what)) return 2;
  if (/concrete/.test(what)) return 3;
  if (/wood|split_rail/.test(what)) return 4;
  if (/chain|wire|mesh/.test(what)) return 5;
  return /stone|brick|masonry/.test(what) ? 6 : 0;
}

// ---------------------------------------------------------------- things that carry people

export interface Rides {
  /** cable cars and chair lifts, from the lower station to the upper one */
  lifts: { kind: string; names: [string, string, string]; points: number[]; /** points that are pylons */ pylons: number[] }[];
  /** ski runs from the top to the bottom; `hard`: 0 unknown, 1 for beginners … 4 for experts */
  runs: { names: [string, string, string]; hard: number; lit: boolean; points: number[] }[];
  /** the stations of the metro in their order */
  metro: { names: [string, string, string]; x: number; y: number; doors: number[] }[];
}

const names3 = (t: Tags): [string, string, string] => [t['name:ru'] ?? t.name ?? '', t['name:kk'] ?? t.name ?? '', t['name:en'] ?? t['name:ru'] ?? t.name ?? ''];

/** 0 unknown, 1 green, 2 blue, 3 red, 4 black */
const hardOf = (t: Tags): number => ({ novice: 1, easy: 2, intermediate: 3, advanced: 4, expert: 4, extreme: 4, freeride: 4 })[t['piste:difficulty'] ?? ''] ?? 0;

/** How many of everything the map knows along the streets. */
export function countSpots(spots: Place[]): Partial<Record<Spot, number>> {
  const count: Partial<Record<Spot, number>> = {};
  for (const { id, tags } of spots) {
    const spot = MODELLED.has(id) ? null : spotOf(tags);
    if (spot) count[spot] = (count[spot] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(count).sort((a, b) => b[1] - a[1]));
}

export function buildRides(lines: Line[], spots: Place[], places: Place[], height: (x: number, y: number) => number): Rides {
  const round = (v: number) => Math.round(v * 10) / 10;
  const pylons = new Set(spots.filter((s) => s.tags.aerialway === 'pylon').map((s) => s.id));
  const lifts = lines
    .filter((l) => /^(gondola|cable_car|mixed_lift|chair_lift)$/.test(l.tags.aerialway ?? ''))
    .map((l) => {
      const n = l.points.length / 2;
      const up = height(l.points[0], l.points[1]) <= height(l.points[2 * n - 2], l.points[2 * n - 1]);
      const order = Array.from({ length: n }, (_, i) => (up ? i : n - 1 - i));
      return { kind: l.tags.aerialway, names: names3(l.tags), points: order.flatMap((i) => [round(l.points[2 * i]), round(l.points[2 * i + 1])]), pylons: order.flatMap((i, k) => (pylons.has(l.refs[i]) ? [k] : [])) };
    });
  const runs = lines
    .filter((l) => l.tags['piste:type'] === 'downhill')
    .flatMap((l): Rides['runs'] => {
      const p = simplify(l.points, 1);
      let long = 0;
      for (let i = 2; i < p.length; i += 2) long += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      // a step from the cable car to the snow is no run
      if (long < 60) return [];
      const n = p.length / 2;
      const down = height(p[0], p[1]) >= height(p[2 * n - 2], p[2 * n - 1]);
      return [{ names: names3(l.tags).map((s) => s.replace(/\s+/g, ' ').trim()) as [string, string, string], hard: hardOf(l.tags), lit: l.tags.lit === 'yes', points: Array.from({ length: n }, (_, i) => (down ? i : n - 1 - i)).flatMap((i) => [round(p[2 * i]), round(p[2 * i + 1])]) }];
    });
  const stations = places.filter((p) => p.tags.railway === 'station' && (p.tags.station === 'subway' || p.tags.subway === 'yes') && p.tags.name);
  // the line has no branches: start at the end that lies farthest north and always go on to the nearest one
  const metro: Rides['metro'] = [];
  let at = stations.reduce((a, b) => (a && a.y > b.y ? a : b), stations[0]);
  const left = new Set(stations);
  while (at) {
    left.delete(at);
    metro.push({ names: names3(at.tags), x: round(at.x), y: round(at.y), doors: [] });
    const [x, y] = [at.x, at.y];
    at = [...left].reduce((a, b) => (a && Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b), undefined as unknown as Place);
  }
  for (const { tags, x, y } of spots) {
    if (tags.railway !== 'subway_entrance') continue;
    const near = metro.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b), metro[0]);
    if (near && Math.hypot(near.x - x, near.y - y) < 500) near.doors.push(round(x), round(y));
  }
  return { lifts, runs, metro };
}

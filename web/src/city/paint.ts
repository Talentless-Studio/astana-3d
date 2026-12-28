/**
 * Colours and materials of the houses. What somebody has written into OpenStreetMap wins; for
 * all the others the palette below is drawn from the streets of Astana: plaster in the old
 * centre on the right bank, panels and brick in the districts around it, pale tiles and glass on the left bank.
 */

/** wall materials, two bits in `look` */
export const PLASTER = 0;
export const BRICK = 1;
export const SLABS = 2;
export const GLASS = 3;

export interface Looks {
  /** RGB565 */
  wall: number;
  roof: number;
  material: number;
}

/** share of the houses (they add up to 1), colour, material */
type Choice = [number, string, number];

const pack = (hex: string) => {
  const n = Number.parseInt(hex, 16);
  return ((n >> 19) << 11) | (((n >> 10) & 63) << 5) | ((n >> 3) & 31);
};

const COTTAGE: Choice[] = [
  [0.2, 'd8d2c4', PLASTER], [0.17, 'c9b48c', PLASTER], [0.16, '8c4c38', BRICK], [0.15, 'c2a26c', BRICK], [0.1, '9b978d', PLASTER], [0.08, 'aab6ba', PLASTER], [0.07, 'a9b295', PLASTER], [0.07, 'b98a68', BRICK],
];
/** the left bank, all of it younger than 1998: light tiles, beige stone, and glass between them */
const LEFT: Choice[] = [
  [0.24, 'e0d8c6', SLABS], [0.18, 'cdb894', SLABS], [0.16, 'dcdcd8', SLABS], [0.12, 'b98b66', BRICK], [0.11, '9aa9b4', SLABS], [0.1, '7a93a6', GLASS], [0.09, '8a8178', SLABS],
];
const SHEDS: Choice[] = [[0.3, '8d8a84', PLASTER], [0.25, '8a5a44', BRICK], [0.2, 'a39c8c', PLASTER], [0.15, '6f7a74', PLASTER], [0.1, 'b0a07c', BRICK]];
const CENTRE: Choice[] = [
  [0.22, 'd3ad68', PLASTER], [0.2, 'dbc58c', PLASTER], [0.14, 'cfa38a', PLASTER], [0.14, 'ddd2b6', PLASTER], [0.14, 'c6bfae', BRICK], [0.09, 'b5a890', BRICK], [0.07, '9c5a44', BRICK],
];
const PANELS: Choice[] = [
  [0.24, 'cec8bb', SLABS], [0.17, 'b8b3a7', SLABS], [0.13, 'c79a68', SLABS], [0.12, '93a7b5', SLABS], [0.11, 'c9a999', SLABS], [0.1, 'd8c391', SLABS], [0.07, 'a7b49a', SLABS], [0.06, 'b06f50', BRICK],
];
const TOWERS: Choice[] = [
  [0.22, 'd6d1c7', SLABS], [0.17, 'b57a55', BRICK], [0.15, 'a19d96', SLABS], [0.13, 'c9b48e', SLABS], [0.12, '74777b', SLABS], [0.11, '8d4f3d', BRICK], [0.1, 'dfd6c0', PLASTER],
];
const SHOPS: Choice[] = [[0.26, 'bab5aa', SLABS], [0.2, '7b8f9d', GLASS], [0.2, 'c9b68e', SLABS], [0.18, '8f8a84', SLABS], [0.16, 'a5694e', BRICK]];
const OFFICES: Choice[] = [[0.3, '6b8aa0', GLASS], [0.24, 'd5c7a4', SLABS], [0.2, 'c3beb3', SLABS], [0.14, '4f6672', GLASS], [0.12, 'a0714f', BRICK]];
const SCHOOLS: Choice[] = [[0.28, 'dccfab', PLASTER], [0.22, 'dad7ce', PLASTER], [0.2, 'd0ab91', PLASTER], [0.16, 'c3bba9', BRICK], [0.14, 'b9c2c4', SLABS]];
const WORKS: Choice[] = [[0.3, '9ba1a4', SLABS], [0.27, 'aaa69c', SLABS], [0.18, '64809a', SLABS], [0.15, '95604a', BRICK], [0.1, 'b9bcbb', SLABS]];

/** Metal tiles and corrugated sheets, old slate, bitumen on the flat ones. */
const PITCHED_ROOF: Choice[] = [[0.24, '7a3227', 0], [0.17, '58382b', 0], [0.17, '35553f', 0], [0.12, '37506d', 0], [0.17, '8b8a85', 0], [0.13, 'a3a7aa', 0]];
const FLAT_ROOF: Choice[] = [[0.4, '6d6a65', 0], [0.3, '807b72', 0], [0.2, '55534f', 0], [0.1, '94908a', 0]];

function pick(list: Choice[], share: number): Choice {
  for (const c of list) {
    share -= c[0];
    if (share < 0) return c;
  }
  return list[0];
}

const HOUSE = 0;
const FLATS = 1;
const SHOP = 2;
const OFFICE = 3;
const INDUSTRY = 4;
const SCHOOL = 5;
const HEALTH = 6;
const FAITH = 7;
const GARAGE = 8;
const SHED = 9;

/** OpenStreetMap: 0 unknown, 1 plaster, 2 brick, 3 slabs, 4 glass, 5 wood, 6 metal */
const TAGGED = [PLASTER, PLASTER, BRICK, SLABS, GLASS, PLASTER, SLABS];

/** `random` 0..255 belongs to the house for good, height in metres, x and y on the map; `wall`, `roof` and `material` as written in OpenStreetMap, 0 = not said. */
export function looksOf(kind: number, random: number, height: number, pitched: boolean, x: number, y: number, wall = 0, roof = 0, material = 0): Looks {
  const [a, b] = [(random * 0.6180339887) % 1, (random * 0.7548776662 + 0.31) % 1];
  // the streets of Tselinograd between the river and the railway
  const centre = x > -2500 && x < 1500 && y > 2600 && y < 6000;
  const left = x > -5500 && x < 5500 && y > -7500 && y < 1900;
  // museums, theatres and arenas have no kind of their own; on the left bank they are of glass and stone, not of panels
  const list = kind === FLATS ? (left && height > 17 ? LEFT : height > 30 ? TOWERS : centre && height < 17.5 ? CENTRE : PANELS) : kind === SHOP ? SHOPS : kind === OFFICE ? OFFICES : kind === SCHOOL || kind === HEALTH || kind === FAITH ? SCHOOLS : kind === INDUSTRY ? WORKS : kind === GARAGE || kind === SHED ? SHEDS : kind === HOUSE || height < 9 ? COTTAGE : left ? OFFICES : centre ? CENTRE : PANELS;
  let [, colour, stuff] = pick(list, a);
  // a glass front on a one-storey kiosk looks wrong
  if (stuff === GLASS && height < 9) [, colour, stuff] = list[list.length - 1];
  return {
    wall: wall || pack(colour),
    roof: roof || pack(pick(pitched ? PITCHED_ROOF : FLAT_ROOF, b)[1]),
    material: material ? TAGGED[material] : stuff,
  };
}

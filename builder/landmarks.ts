/**
 * Packs the landmark models (landmarks/out/*.glb, made in Blender) for the browser:
 * turned to their place on the map, rounded to 2 cm, one buffer per building.
 * No models, no landmarks: the map works without them.
 *
 *   npm run landmarks
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { encode } from '../shared/container.ts';
import { project } from '../shared/projection.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const list = join(root, 'landmarks/landmarks.json');
const out = join(root, 'public/data/landmarks');
const STEP = 0.02;

interface Source {
  id: string;
  name_kk: string;
  name_ru: string;
  name_en: string;
  lon: number;
  lat: number;
  rotation_deg: number;
  height_m: number;
  osm_ids: string[];
  glb: string;
}

interface Gltf {
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  materials: { name: string; pbrMetallicRoughness: { baseColorFactor?: number[]; roughnessFactor?: number }; emissiveFactor?: number[]; extensions?: { KHR_materials_emissive_strength?: { emissiveStrength: number } } }[];
}

function read(path: string): { json: Gltf; get: (accessor: number) => Float32Array | Uint32Array } {
  const file = readFileSync(path);
  if (file.readUInt32LE(0) !== 0x46546c67 || file.readUInt32LE(8) !== file.length) throw new Error('not a complete GLB');
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + length)) as Gltf;
  const start = 28 + length;
  const get = (i: number) => {
    const a = json.accessors[i];
    const view = json.bufferViews[a.bufferView];
    const parts = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]!;
    const size = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType]!;
    const step = view.byteStride ?? parts * size;
    const at = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const values = a.componentType === 5126 ? new Float32Array(a.count * parts) : new Uint32Array(a.count * parts);
    for (let k = 0; k < a.count; k++) {
      for (let p = 0; p < parts; p++) {
        const o = at + k * step + p * size;
        values[k * parts + p] = a.componentType === 5126 ? file.readFloatLE(o) : size === 2 ? file.readUInt16LE(o) : file.readUInt32LE(o);
      }
    }
    return values;
  };
  return { json, get };
}

/** So many colours of one model the shader keeps: `uColour` in web/src/city/marks.ts. */
const SLOTS = 24;

/** Slots whose texture coordinates mean something: a random number per window, the angle on the tower. */
const MAPPED = new Set(['window_lit', 'led', 'floodlit']);

function pack(l: Source): { bytes: Uint8Array; triangles: number; radius: number } {
  const { json, get } = read(join(root, l.glb));
  const turn = (l.rotation_deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const known = new Map<string, number>();
  const columns = { x: [], y: [], z: [], nx: [], ny: [], nz: [], u: [], v: [], slot: [], index: [] } as Record<string, number[]>;
  let radius = 0;
  for (const p of json.meshes.flatMap((m) => m.primitives)) {
    const place = get(p.attributes.POSITION);
    const normal = get(p.attributes.NORMAL);
    const uv = p.attributes.TEXCOORD_0 === undefined ? null : get(p.attributes.TEXCOORD_0);
    const mapped = MAPPED.has(json.materials[p.material].name) && uv;
    // a lawn or a yard faces the sky whichever way its polygons were wound: Blender draws both sides and does not tell
    const over = (i: number) => json.materials[p.material].name === 'ground' && normal[3 * i + 1] < 0;
    const vertex = (i: number): number => {
      // glTF: y up, -z = north; here: z up, y = north
      const [ex, ny] = [place[3 * i], -place[3 * i + 2]];
      const side = over(i) ? -1 : 1;
      const [ax, by, up] = [normal[3 * i] * side, -normal[3 * i + 2] * side, normal[3 * i + 1] * side];
      const [x, y] = [ex * cos - ny * sin, ex * sin + ny * cos];
      radius = Math.max(radius, Math.hypot(x, y));
      const byte = (v: number) => Math.round(Math.min(Math.max(v - Math.floor(v) || (v >= 1 ? 1 : 0), 0), 1) * 255);
      const row = [x / STEP, y / STEP, place[3 * i + 1] / STEP, (ax * cos - by * sin) * 127, (ax * sin + by * cos) * 127, up * 127, mapped ? byte(uv[2 * i]) : 0, mapped ? byte(uv[2 * i + 1]) : 0, p.material].map(Math.round);
      const key = row.join();
      let at = known.get(key);
      if (at === undefined) {
        known.set(key, (at = known.size));
        ['x', 'y', 'z', 'nx', 'ny', 'nz', 'u', 'v', 'slot'].forEach((c, k) => columns[c].push(row[k]));
      }
      return at;
    };
    const index = get(p.indices);
    for (let i = 0; i < index.length; i += 3) {
      const t = [vertex(index[i]), vertex(index[i + 1]), vertex(index[i + 2])];
      if (over(index[i])) t.reverse();
      if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) columns.index.push(...t);
    }
  }
  if (json.materials.length > SLOTS) throw new Error(`${json.materials.length} materials, the page has room for ${SLOTS}`);
  const slots = json.materials.map((m) => {
    const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    return {
      name: m.name,
      colour: (m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1]).slice(0, 3).map((v) => +v.toFixed(3)),
      rough: +(m.pbrMetallicRoughness.roughnessFactor ?? 1).toFixed(2),
      glow: (m.emissiveFactor ?? [0, 0, 0]).map((v) => +(v * strength).toFixed(3)),
    };
  });
  const bytes = encode('landmark', { slots }, {
    ...Object.fromEntries(['x', 'y', 'z'].map((c) => [c, { type: 'i16', values: columns[c], delta: true, scale: STEP }])),
    ...Object.fromEntries(['nx', 'ny', 'nz'].map((c) => [c, { type: 'i8', values: columns[c] }])),
    ...Object.fromEntries(['u', 'v', 'slot'].map((c) => [c, { type: 'u8', values: columns[c] }])),
    index: { type: 'i32', values: columns.index, delta: true },
  });
  return { bytes, triangles: columns.index.length / 3, radius };
}

/** Chosen by eye, where the front is not the best side. */
const HEADINGS: Record<string, number> = {};

/**
 * Where the page looks when it shows the landmark, degrees from north. All models have their front at -y, and the front
 * is what the photos show; the back is often a guess (landmarks/NOTES.md). So the camera turns towards the front.
 */
const heading = (id: string, turn: number): number => HEADINGS[id] ?? Math.round(((-turn % 360) + 360) % 360);

const sources = existsSync(list) ? (JSON.parse(readFileSync(list, 'utf8')) as Source[]) : [];
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const done = [];
for (const l of sources) {
  try {
    const { bytes, triangles, radius } = pack(l);
    const file = gzipSync(bytes, { level: 9 });
    writeFileSync(join(out, `${l.id}.bin`), file);
    const [x, y] = project(l.lon, l.lat);
    done.push({
      id: l.id,
      names: { kk: l.name_kk, ru: l.name_ru, en: l.name_en },
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      height: l.height_m,
      radius: +radius.toFixed(1),
      heading: heading(l.id, l.rotation_deg),
      // relations are negative, as everywhere in the data
      ids: l.osm_ids.map((i) => (i.startsWith('relation') ? -1 : 1) * Number(i.split('/')[1])),
      bytes: file.length,
    });
    console.log(`${l.id}: ${triangles} triangles, ${(file.length / 1e3).toFixed(0)} KB`);
  } catch (error) {
    console.log(`${l.id}: skipped, ${(error as Error).message}`);
  }
}
// the tallest first: it is seen from everywhere
done.sort((a, b) => b.height - a.height);
writeFileSync(join(root, 'public/data/landmarks.json'), JSON.stringify(done));

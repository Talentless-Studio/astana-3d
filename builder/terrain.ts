/** Elevation grid in local metres, resampled from Terrain Tiles (Terrarium PNG). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TERRARIUM_URL, TERRARIUM_ZOOM } from './config.ts';
import { cached, pool } from './download.ts';
import { decodePng } from './png.ts';
import { unproject } from '../shared/projection.ts';

const TILE = 256;

export class Terrain {
  readonly west: number;
  readonly south: number;
  readonly step: number;
  readonly cols: number;
  readonly rows: number;
  /** metres above sea level, row by row from the south-west corner */
  readonly z: Float32Array;

  constructor(west: number, south: number, step: number, cols: number, rows: number, z: Float32Array) {
    this.west = west;
    this.south = south;
    this.step = step;
    this.cols = cols;
    this.rows = rows;
    this.z = z;
  }

  /** Height of the drawn surface: every cell is two triangles split from south-west to north-east. */
  at(x: number, y: number): number {
    const fx = Math.min(Math.max((x - this.west) / this.step, 0), this.cols - 1.001);
    const fy = Math.min(Math.max((y - this.south) / this.step, 0), this.rows - 1.001);
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const u = fx - i;
    const v = fy - j;
    const k = j * this.cols + i;
    const sw = this.z[k];
    const se = this.z[k + 1];
    const nw = this.z[k + this.cols];
    const ne = this.z[k + this.cols + 1];
    return u > v ? sw + (se - sw) * u + (ne - se) * v : sw + (ne - nw) * u + (nw - sw) * v;
  }
}

function tileOf(lon: number, lat: number, zoom: number): [number, number] {
  const n = 2 ** zoom;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n];
}

export interface Grid {
  west: number;
  south: number;
  step: number;
  cols: number;
  rows: number;
}

export async function loadTerrain(cache: string, { west, south, step, cols, rows }: Grid): Promise<Terrain> {
  const east = west + (cols - 1) * step;
  const north = south + (rows - 1) * step;
  const corners = [unproject(west, south), unproject(east, south), unproject(west, north), unproject(east, north)].map(([lon, lat]) => tileOf(lon, lat, TERRARIUM_ZOOM));
  const x0 = Math.floor(Math.min(...corners.map((c) => c[0])) - 0.02);
  const x1 = Math.floor(Math.max(...corners.map((c) => c[0])) + 0.02);
  const y0 = Math.floor(Math.min(...corners.map((c) => c[1])) - 0.02);
  const y1 = Math.floor(Math.max(...corners.map((c) => c[1])) + 0.02);
  const width = (x1 - x0 + 1) * TILE;
  const height = (y1 - y0 + 1) * TILE;
  const source = new Float32Array(width * height);

  const jobs: (() => Promise<void>)[] = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      jobs.push(async () => {
        const name = `${TERRARIUM_ZOOM}/${tx}/${ty}.png`;
        const png = decodePng(readFileSync(await cached(`${TERRARIUM_URL}/${name}`, join(cache, name))));
        for (let j = 0; j < TILE; j++) {
          for (let i = 0; i < TILE; i++) {
            const p = (j * TILE + i) * png.channels;
            const h = png.data[p] * 256 + png.data[p + 1] + png.data[p + 2] / 256 - 32768;
            source[((ty - y0) * TILE + j) * width + (tx - x0) * TILE + i] = h;
          }
        }
      });
    }
  }
  await pool(jobs, 4);

  const z = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [lon, lat] = unproject(west + i * step, south + j * step);
      const [tx, ty] = tileOf(lon, lat, TERRARIUM_ZOOM);
      // pixel centres sit at half coordinates
      const px = Math.min(Math.max((tx - x0) * TILE - 0.5, 0), width - 1.001);
      const py = Math.min(Math.max((ty - y0) * TILE - 0.5, 0), height - 1.001);
      const a = Math.floor(px);
      const b = Math.floor(py);
      const u = px - a;
      const v = py - b;
      const k = b * width + a;
      z[j * cols + i] = (source[k] * (1 - u) + source[k + 1] * u) * (1 - v) + (source[k + width] * (1 - u) + source[k + width + 1] * u) * v;
    }
  }
  return new Terrain(west, south, step, cols, rows, calm(z, cols, rows, step));
}

/**
 * The radar data underneath sees roofs and trees, so a flat street comes out as 3-5 m waves.
 * Astana stands on a plain that falls a metre in a kilometre: whatever is steeper than that and
 * smaller than a district is a roof. Where the ground is flat (under 3 degrees over 300 m) it is
 * smoothed over half a kilometre; on slopes steeper than 8 degrees it is left alone; in between the two are mixed.
 */
function calm(z: Float32Array, cols: number, rows: number, step: number): Float32Array {
  const smooth = blur(z, cols, rows, 480 / step);
  const wide = blur(z, cols, rows, 150 / step);
  const out = new Float32Array(z.length);
  const reach = Math.round(150 / step);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const l = Math.max(i - reach, 0);
      const r = Math.min(i + reach, cols - 1);
      const d = Math.max(j - reach, 0);
      const u = Math.min(j + reach, rows - 1);
      const gx = (wide[j * cols + r] - wide[j * cols + l]) / ((r - l) * step);
      const gy = (wide[u * cols + i] - wide[d * cols + i]) / ((u - d) * step);
      const slope = (Math.atan(Math.hypot(gx, gy)) * 180) / Math.PI;
      const t = Math.min(Math.max((slope - 3) / 5, 0), 1);
      const mix = t * t * (3 - 2 * t);
      out[k] = smooth[k] * (1 - mix) + z[k] * mix;
    }
  }
  return out;
}

/** Three passes of a box filter, close to a Gaussian. `radius` in cells, rounded up. */
function blur(src: Float32Array, cols: number, rows: number, size: number): Float32Array {
  const radius = Math.max(Math.round(size), 1);
  let a = Float32Array.from(src);
  let b = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, n: number, lines: number, stride: number, jump: number) => {
    for (let line = 0; line < lines; line++) {
      const base = line * jump;
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += from[base + Math.min(Math.max(i, 0), n - 1) * stride];
      for (let i = 0; i < n; i++) {
        to[base + i * stride] = sum / (2 * radius + 1);
        sum += from[base + Math.min(i + radius + 1, n - 1) * stride] - from[base + Math.max(i - radius, 0) * stride];
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(a, b, cols, rows, 1, cols);
    pass(b, a, rows, cols, cols, 1);
  }
  return a;
}

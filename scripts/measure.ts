/**
 * What a visitor downloads and how long a frame takes. Needs `npm run build`, a running
 * `npm run preview` and a browser with a debugging port, see tab.ts.
 *
 *   node scripts/measure.ts [--port 9222] [--page http://127.0.0.1:5184/]
 *
 * A frame is timed as 25 pictures in a row followed by reading one pixel back, so the time
 * covers the processor and the graphics card, without waiting for the screen. Eight such
 * series per view, the fastest counts: the others had to share the card with somebody.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { openTab, until } from './tab.ts';

const { values } = parseArgs({ options: { port: { type: 'string', default: '9222' }, page: { type: 'string', default: 'http://127.0.0.1:5184/' } } });

// ------------------------------------------------------------ sizes

const dist = join(import.meta.dirname, '../dist');
const groups: Record<string, number> = {};
let total = 0;
const weights = new Map<string, number>();
for (const name of readdirSync(dist, { recursive: true }) as string[]) {
  if (!/\.\w+$/.test(name) || name.endsWith('.jpg')) continue;
  const bytes = readFileSync(join(dist, name));
  // the .bin files are compressed already, a web server compresses the rest
  const size = /\.(bin|woff2)$/.test(name) ? bytes.length : gzipSync(bytes, { level: 6 }).length;
  const group = name.startsWith('data/buildings') ? 'buildings' : name.startsWith('data/street') ? 'streets' : name.startsWith('data/landmarks') ? 'landmarks' : name.startsWith('data/') ? name.slice(5) : name.endsWith('.js') ? 'scripts' : 'page, styles, font';
  groups[group] = (groups[group] ?? 0) + size;
  weights.set(name, size);
  total += size;
}
console.log('Download, compressed:');
for (const [name, size] of Object.entries(groups).sort((a, b) => b[1] - a[1])) console.log(`  ${name.padEnd(20)} ${(size / 1e3).toFixed(0).padStart(6)} KB`);
console.log(`  ${'all of it'.padEnd(20)} ${(total / 1e6).toFixed(2).padStart(6)} MB`);

// ------------------------------------------------------------ frames

const VIEWS = {
  opening: [-500, 130, 3600, 104, 14],
  centre: [0, 0, 1800, 90, 18],
  street: [-700, 4400, 800, 180, 24],
  'close to a house': [-700, 4100, 330, 178, 13],
  'whole city': [0, 0, 22000, 180, 60],
  'blocks of flats': [3000, 4500, 1500, 180, 16],
};
/** in the streets: where, which way, and for the eagle how high over the ground */
const STREETS = {
  Baiterek: [-230, 12, 92, 11],
  'Kabanbay Batyr avenue': [-1210, -900, 180, 2],
  'the old centre': [-700, 4300, 180, 3],
  'a yard': [3000, 4500, 180, 4],
  'private houses': [5200, 5200, 180, 4],
  'the bank of the Ishim': [-480, 3330, 0, 0],
  'an eagle over the boulevard': [-900, 224, 100, -14, 90],
};
interface Frame {
  ms: number;
  calls: number;
  triangles: number;
}
const tab = await openTab(Number(values.port));
const table = (views: Record<string, Frame>) => {
  for (const [view, f] of Object.entries(views)) console.log(`  ${view.padEnd(28)} ${f.ms.toFixed(2).padStart(6)} ms ${String(f.calls).padStart(5)} calls ${(f.triangles / 1e6).toFixed(2).padStart(6)} M triangles`);
};
/** What the page has asked for up to now, compressed. */
const loaded = async () => {
  const names = await tab.run<string[]>(`[...new Set([location.href, ...performance.getEntriesByType('resource').map((e) => e.name)])]`);
  return names.reduce((sum, name) => sum + (weights.get(decodeURI(new URL(name).pathname).replace(/^\//, '') || 'index.html') ?? 0), 0);
};
try {
  for (const [name, width, height, density] of [['phone', 390, 844, 2], ['phone, every pixel', 390, 844, 3], ['laptop', 1440, 900, 2]] as const) {
    await tab.size(width, height, density);
    await tab.go('about:blank');
    await tab.go(values.page);
    await until(tab, 'window.app && document.querySelector("canvas.ready")');
    const first = await tab.run<number>('performance.now()');
    const early = await loaded();
    await until(tab, 'app.city.complete');
    const complete = await tab.run<number>('performance.now()');
    await new Promise((r) => setTimeout(r, 4000)); // small roads, landmarks, the search
    const views = await tab.run<Record<string, Frame>>(`(async () => {
      const { city, rig, view } = app;
      const gl = view.renderer.getContext();
      const pixel = new Uint8Array(4);
      const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const draw = () => { city.update(rig.camera, performance.now() / 1000, ${height * density}, rig.ground(0.5, 0.6), rig.pose.distance); view.render(city.scene, rig.camera); };
      const result = {};
      for (const [name, [x, y, distance, heading, tilt]] of Object.entries(${JSON.stringify(VIEWS)})) {
        view.resize(${width * density}, ${height * density});
        rig.set({ x, y, distance, heading, tilt });
        for (let i = 0; i < 4; i++) draw();
        wait();
        let ms = Infinity;
        for (let series = 0; series < 8; series++) {
          const start = performance.now();
          for (let i = 0; i < 25; i++) draw();
          wait();
          ms = Math.min(ms, (performance.now() - start) / 25);
          await new Promise((r) => setTimeout(r, 30));
        }
        const { calls, triangles } = view.renderer.info.render;
        result[name] = { ms, calls, triangles };
      }
      return result;
    })()`);
    console.log(`\n${name}, ${width * density} x ${height * density}. First picture after ${(first / 1000).toFixed(1)} s and ${(early / 1e6).toFixed(2)} MB, all buildings after ${(complete / 1000).toFixed(1)} s (from this computer)`);
    table(views);
    const whole = await loaded();
    const walks: Record<string, Frame> = {};
    for (const [name, [x, y, heading, pitch, over]] of Object.entries(STREETS)) {
      await tab.run(`void app.outside.go({ x: ${x}, y: ${y}, heading: ${heading}, pitch: ${pitch} }, { direct: true, ${over ? `way: 'fly', over: ${over}` : ''} })`);
      await until(tab, `app.outside.stage === 'out' && app.down.street.blocks.size >= 25`);
      await new Promise((r) => setTimeout(r, 1200));
      if (name === Object.keys(STREETS)[0]) console.log(`  a walk in the centre: ${((await loaded() - whole) / 1e6).toFixed(2)} MB more`);
      walks[name] = await tab.run<Frame>(`(async () => {
        const { city, rig, view, outside, climate } = app;
        const gl = view.renderer.getContext();
        const pixel = new Uint8Array(4);
        const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const draw = () => {
          const now = performance.now() / 1000;
          const near = outside.step(now, 1 / 60, { ...climate.when, hour: climate.hour });
          city.update(rig.camera, now, ${height * density}, rig.camera.position.clone().setX(near.x).setY(near.y), near.reach);
          view.render(city.scene, rig.camera);
        };
        view.resize(${width * density}, ${height * density});
        for (let i = 0; i < 4; i++) draw();
        wait();
        let ms = Infinity;
        for (let series = 0; series < 8; series++) {
          const start = performance.now();
          for (let i = 0; i < 25; i++) draw();
          wait();
          ms = Math.min(ms, (performance.now() - start) / 25);
          await new Promise((r) => setTimeout(r, 30));
        }
        const { calls, triangles } = view.renderer.info.render;
        return { ms, calls, triangles };
      })()`);
    }
    table(walks);
  }
} finally {
  await tab.close();
}

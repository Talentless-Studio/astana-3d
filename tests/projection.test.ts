/**
 * projection.json was made with PROJ 9.8.1, not with our own code:
 *   +proj=tmerc +lat_0=51.1283 +lon_0=71.4304 +k=1 +ellps=WGS84
 * The Python copy of the formulas in blender/import_astana.py is checked against the same file.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { project, unproject } from '../shared/projection.ts';

const reference = JSON.parse(readFileSync(join(import.meta.dirname, 'projection.json'), 'utf8')) as [string, number, number, number, number][];
const MILLIMETRE = 0.001;

for (const [name, lon, lat, x, y] of reference) {
  test(`${name} lands where PROJ puts it`, () => {
    const [px, py] = project(lon, lat);
    assert.ok(Math.hypot(px - x, py - y) < MILLIMETRE, `${px}, ${py}`);
  });
}

test('there and back again', () => {
  for (const [name, lon, lat, x, y] of reference) {
    const [px, py] = project(...unproject(x, y));
    assert.ok(Math.hypot(px - x, py - y) < MILLIMETRE, name);
    const [backLon, backLat] = unproject(x, y);
    assert.ok(Math.abs(backLon - lon) < 1e-8 && Math.abs(backLat - lat) < 1e-8, name);
  }
});

test('the importer for Blender carries the same formulas', (t) => {
  const source = readFileSync(join(import.meta.dirname, '../blender/import_astana.py'), 'utf8');
  const formulas = source.slice(source.indexOf('LAT0, LON0'), source.indexOf('# ----', source.indexOf('def project')));
  const script = `import json, math, sys\n${formulas}\nprint(json.dumps([project(*p) for p in json.loads(sys.argv[1])]))`;
  let out: string;
  try {
    out = execFileSync('python3', ['-I', '-c', script, JSON.stringify(reference.map(([, lon, lat]) => [lon, lat]))], { encoding: 'utf8' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return t.skip('no python3 here');
    throw error;
  }
  (JSON.parse(out) as [number, number][]).forEach(([x, y], i) => {
    const [name, , , rx, ry] = reference[i];
    assert.ok(Math.hypot(x - rx, y - ry) < MILLIMETRE, name);
  });
});

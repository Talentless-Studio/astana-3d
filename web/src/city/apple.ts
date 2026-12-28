/**
 * The shape of a golden egg of Samruk, the bird that lays one in the crown of the tree of life every year:
 * whole, or the half of a shell that is left when somebody has read the note. An outline that turns around
 * its axis. The same one hangs in the streets and over the map.
 * (In the code the eggs with notes are `apples`, as in Almaty in 3D, where this program comes from; `Eggs` is everything that is hidden.)
 */

/** What a vertex belongs to. */
export const [SHELL, INSIDE] = [0, 1];

export type Point = [r: number, z: number];
export const WHOLE: Point[] = [[0, 0], [0.074, 0.012], [0.132, 0.05], [0.17, 0.11], [0.182, 0.178], [0.172, 0.252], [0.143, 0.326], [0.099, 0.39], [0.05, 0.43], [0, 0.442]];
/** up on the outside to the edge, and down again within */
export const CORE: Point[] = [[0, 0], [0.074, 0.012], [0.132, 0.05], [0.17, 0.11], [0.182, 0.178], [0.18, 0.222], [0.17, 0.222], [0.17, 0.178], [0.158, 0.114], [0.122, 0.06], [0.068, 0.026], [0, 0.015]];
/** the edge of the broken shell in CORE */
const EDGE = 5;

/** A smooth line through the points, `n` pieces between two of them. */
function smooth(points: Point[], n: number): Point[] {
  const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)];
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)) as Point);
    }
  }
  return [...out, points.at(-1)!].map(([r, z]) => [Math.max(r, 0), z]);
}

/** Half a metre of egg, its middle at 0. `fine` = pieces between two points of the outline, `round` = corners around it. */
export function shape(profile: Point[], broken: boolean, fine = 3, round = 28): { place: Float32Array; face: Float32Array; index: number[] } {
  const line = smooth(profile, fine);
  const [place, face, index]: [number[], number[], number[]] = [[], [], []];
  line.forEach(([r, z], i) => {
    const [a, b] = [line[Math.max(i - 1, 0)], line[Math.min(i + 1, line.length - 1)]];
    // the line runs upwards on the outside: its right-hand side looks out
    let [nr, nz] = [b[1] - a[1], a[0] - b[0]];
    const long = Math.hypot(nr, nz) || 1;
    [nr, nz] = [nr / long, nz / long];
    const inside = broken && i > EDGE * fine;
    // the shell broke in teeth, the higher the longer
    const torn = broken ? Math.max(z - 0.15, 0) / 0.072 : 0;
    for (let k = 0; k <= round; k++) {
      const t = (k / round) * 2 * Math.PI;
      const tooth = torn * (0.045 * Math.sin(t * 7) + 0.025 * Math.sin(t * 3 + 1));
      place.push(Math.cos(t) * r, Math.sin(t) * r, z + tooth - 0.22);
      face.push(Math.cos(t) * nr, Math.sin(t) * nr, nz, inside ? INSIDE : SHELL);
    }
  });
  const row = round + 1;
  for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < round; k++) {
    const a = i * row + k;
    index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
  }
  return { place: Float32Array.from(place), face: Float32Array.from(face), index };
}

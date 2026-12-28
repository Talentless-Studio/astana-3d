/**
 * Local metric coordinates: a transverse Mercator on WGS84 whose central meridian runs
 * through the origin, scale 1, false origin at Republic Square. X is metres east, Y metres
 * north. The projection is conformal, so right angles of buildings stay right; the scale
 * error at 35 km from the meridian is 1.5e-5 (half a metre).
 *
 * Krueger's series to n^3: 0.3 mm off at worst on this map.
 * blender/import_almaty.py carries the same formulas; tests/projection.test.ts holds the
 * shared reference values.
 */
export const ORIGIN = { lat: 51.1283, lon: 71.4304 } as const;

const A = 6378137;
const F = 1 / 298.257223563;
const N = F / (2 - F);
const RECT = (A / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64);
const ALPHA = [N / 2 - (2 * N ** 2) / 3 + (5 * N ** 3) / 16, (13 * N ** 2) / 48 - (3 * N ** 3) / 5, (61 * N ** 3) / 240];
const BETA = [N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96, N ** 2 / 48 + N ** 3 / 15, (17 * N ** 3) / 480];
const DELTA = [2 * N - (2 * N ** 2) / 3 - 2 * N ** 3, (7 * N ** 2) / 3 - (8 * N ** 3) / 5, (56 * N ** 3) / 15];
const E2 = (2 * Math.sqrt(N)) / (1 + N);
const RAD = Math.PI / 180;

function forward(lon: number, lat: number): [number, number] {
  const s = Math.sin(lat * RAD);
  const t = Math.sinh(Math.atanh(s) - E2 * Math.atanh(E2 * s));
  const dl = (lon - ORIGIN.lon) * RAD;
  const xi = Math.atan2(t, Math.cos(dl));
  const eta = Math.atanh(Math.sin(dl) / Math.hypot(1, t));
  let e = eta;
  let n = xi;
  for (let j = 0; j < 3; j++) {
    const k = 2 * (j + 1);
    e += ALPHA[j] * Math.cos(k * xi) * Math.sinh(k * eta);
    n += ALPHA[j] * Math.sin(k * xi) * Math.cosh(k * eta);
  }
  return [RECT * e, RECT * n];
}

const NORTH0 = forward(ORIGIN.lon, ORIGIN.lat)[1];

/** WGS84 degrees to local metres. */
export function project(lon: number, lat: number): [number, number] {
  const [e, n] = forward(lon, lat);
  return [e, n - NORTH0];
}

/** Local metres back to WGS84 degrees, [lon, lat]. */
export function unproject(x: number, y: number): [number, number] {
  const xi0 = (y + NORTH0) / RECT;
  const eta0 = x / RECT;
  let xi = xi0;
  let eta = eta0;
  for (let j = 0; j < 3; j++) {
    const k = 2 * (j + 1);
    xi -= BETA[j] * Math.sin(k * xi0) * Math.cosh(k * eta0);
    eta -= BETA[j] * Math.cos(k * xi0) * Math.sinh(k * eta0);
  }
  const chi = Math.asin(Math.sin(xi) / Math.cosh(eta));
  let lat = chi;
  for (let j = 0; j < 3; j++) lat += DELTA[j] * Math.sin(2 * (j + 1) * chi);
  const lon = Math.atan2(Math.sinh(eta), Math.cos(xi));
  return [ORIGIN.lon + lon / RAD, lat / RAD];
}

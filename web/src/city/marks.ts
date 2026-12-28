/** Buildings with a model of their own: packed landmarks and the yurt. */
import { decode } from '../../../shared/container.ts';

export interface Slot {
  name: string;
  colour: number[];
  rough: number;
  glow: number[];
}

export interface MarkMesh {
  slots: Slot[];
  /** x, y, z in 2 cm steps, slot */
  spot: Int16Array<ArrayBuffer>;
  /** normal, spare */
  normal: Int8Array<ArrayBuffer>;
  /** two numbers with a meaning that depends on the slot */
  uv: Uint8Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

export const MARK_STEP = 0.02;
const SNOW = [0.6, 0.67, 0.78];

export function readMark(bytes: Uint8Array): MarkMesh {
  const { header, raw } = decode(bytes);
  const [x, y, z, nx, ny, nz, u, v, slot] = ['x', 'y', 'z', 'nx', 'ny', 'nz', 'u', 'v', 'slot'].map(raw);
  const n = x.length;
  const spot = new Int16Array(n * 4);
  const normal = new Int8Array(n * 4);
  const uv = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    spot.set([x[i], y[i], z[i], slot[i]], 4 * i);
    normal.set([nx[i], ny[i], nz[i], 0], 4 * i);
    uv.set([u[i], v[i]], 2 * i);
  }
  // a model that brings its own piece of ground brings it green, and here it has snowed
  const slots = (header.slots as Slot[]).map((s) => (s.name === 'ground' ? { ...s, colour: SNOW } : s));
  return { slots, spot, normal, uv, index: Uint32Array.from(raw('index')) };
}

/**
 * The black yurt of Tün, about 1.6 times life size so that it can be found. Built from rings:
 * felt walls with a woven band, a domed roof, the wheel of the shanyraq with light in it,
 * a red door that looks north-east, towards the city.
 */
export function buildYurt(): MarkMesh {
  const slots: Slot[] = [
    { name: 'felt', colour: [0.022, 0.021, 0.026], rough: 0.95, glow: [0, 0, 0] },
    { name: 'band', colour: [0.62, 0.6, 0.56], rough: 0.9, glow: [0.05, 0.045, 0.04] },
    { name: 'door', colour: [0.3, 0.025, 0.03], rough: 0.7, glow: [0.02, 0.002, 0.002] },
    { name: 'wood', colour: [0.2, 0.05, 0.035], rough: 0.7, glow: [0.05, 0.012, 0.006] },
    { name: 'window_lit', colour: [0.2, 0.1, 0.05], rough: 0.6, glow: [3.4, 1.55, 0.42] },
    { name: 'snow', colour: SNOW, rough: 0.95, glow: [0, 0, 0] },
  ];
  const spot: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  type P = [number, number, number];
  const face = (slot: number, ...p: P[]) => {
    const [a, b, c] = p;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(n[0], n[1], n[2]) || 1;
    const first = spot.length / 4;
    for (const q of p) {
      spot.push(...q.map((k) => Math.round(k / MARK_STEP)), slot);
      normal.push(...n.map((k) => Math.round((k / size) * 127)), 0);
    }
    for (let i = 2; i < p.length; i++) index.push(first, first + i - 1, first + i);
  };
  const SIDES = 20;
  const at = (i: number, r: number, z: number): P => {
    const a = (i / SIDES) * 2 * Math.PI + Math.PI / 4;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  /** profile of the felt: radius, height, slot of the strip above it */
  const rings: [number, number, number][] = [
    [4.9, -1.2, 0], [4.9, 2.35, 1], [4.93, 3.05, 0], [5.0, 3.25, 0], [4.2, 4.55, 0], [2.85, 5.75, 0], [1.15, 6.6, 3], [1.15, 6.85, 3],
  ];
  for (let r = 0; r < rings.length - 1; r++) {
    const [r0, z0, slot] = rings[r];
    const [r1, z1] = rings[r + 1];
    for (let i = 0; i < SIDES; i++) {
      // the doorway is cut out of the first strip
      if (r === 0 && (i === 0 || i === SIDES - 1)) continue;
      face(slot, at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1));
      if (slot === 1) {
        // the woven band: rams' horns boiled down to triangles
        const m = i + 0.5;
        face(0, at(i, r0 + 0.04, z0), at(m, r0 + 0.02, z0), at(i + 0.25, r0 + 0.05, z0 + 0.45));
        face(0, at(m, r0 + 0.02, z0), at(i + 1, r0 + 0.04, z0), at(i + 0.75, r0 + 0.05, z0 + 0.45));
        face(2, at(i + 0.25, r1 + 0.03, z1), at(m, r1 + 0.03, z1 - 0.42), at(i + 0.75, r1 + 0.03, z1));
      }
    }
  }
  // snow that has not slid off the windless side
  for (let i = 9; i < 15; i++) face(5, at(i, 3.95, 4.84), at(i + 1, 3.95, 4.84), at(i + 1, 2.9, 5.78), at(i, 2.9, 5.78));
  // light in the shanyraq and its crossed poles
  face(4, ...Array.from({ length: SIDES }, (_, i) => at(i, 1.1, 6.72)));
  for (const turn of [0, SIDES / 4]) {
    for (const off of [-0.25, 0.25]) {
      const [a, b] = [at(turn + off * 2, 1.12, 6.9), at(turn + SIDES / 2 - off * 2, 1.12, 6.9)];
      const [dx, dy] = [(b[1] - a[1]) * 0.045, (a[0] - b[0]) * 0.045];
      const mid: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 7.25];
      face(3, [a[0] - dx, a[1] - dy, a[2]], [a[0] + dx, a[1] + dy, a[2]], [mid[0] + dx, mid[1] + dy, mid[2]], [mid[0] - dx, mid[1] - dy, mid[2]]);
      face(3, [mid[0] - dx, mid[1] - dy, mid[2]], [mid[0] + dx, mid[1] + dy, mid[2]], [b[0] + dx, b[1] + dy, b[2]], [b[0] - dx, b[1] - dy, b[2]]);
    }
  }
  // the doorway: a frame, two leaves half open, light between them
  const door = (along: number, out: number, z: number): P => {
    const c = Math.SQRT1_2;
    return [c * (4.78 + out) - c * along, c * (4.78 + out) + c * along, z];
  };
  const quad = (slot: number, a0: number, o0: number, a1: number, o1: number, z0: number, z1: number) => face(slot, door(a0, o0, z0), door(a1, o1, z0), door(a1, o1, z1), door(a0, o0, z1));
  quad(4, -1.55, -0.12, 1.55, -0.12, -1, 2.35);
  quad(3, -1.6, 0.12, -1.2, 0.18, -1, 2.45);
  quad(3, 1.2, 0.18, 1.6, 0.12, -1, 2.45);
  quad(3, -1.6, 0.2, 1.6, 0.2, 2.15, 2.5);
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [[-1.2, 0.2], [-0.95, 1.25]] : [[0.95, 1.25], [1.2, 0.2]];
    quad(2, a[0], a[1], b[0], b[1], -1, 2.15);
    quad(2, -b[0] * s * s, b[1], -a[0] * s * s, a[1], -1, 2.15);
  }
  return { slots, spot: Int16Array.from(spot), normal: Int8Array.from(normal), uv: new Uint8Array((spot.length / 4) * 2).fill(90), index: Uint32Array.from(index) };
}

export const MARK_VERTEX = /* glsl */ `
in vec4 aSpot;
in vec4 aNormal;
in vec2 aUv;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec4 uPlace;      // x, y, ground, 1 when it is the chosen one
uniform vec4 uColour[24]; // colour, roughness
uniform vec4 uGlow[24];   // light at night, what kind of light
#ifdef MAP
uniform vec2 uShade;
#endif
out vec3 vPos;
out vec3 vNormal;
out vec2 vUv;
flat out vec4 vColour;
flat out vec4 vGlow;
void main() {
  int slot = int(aSpot.w);
  vColour = uColour[slot];
  vGlow = uGlow[slot];
  vUv = aUv;
  vNormal = aNormal.xyz;
  vPos = uPlace.xyz + aSpot.xyz * ${MARK_STEP};
#ifdef MAP
  vPos.xy += uShade * max(aSpot.z * ${MARK_STEP}, 0.0);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
#ifdef SHADE
  if (vGlow.a > 4.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // a lawn throws no shadow, least of all on itself
#endif
}
`;

/** Kinds of light: 0 steady, 1 windows, 2 the moving light of the TV tower, 3 aviation beacon, 4 fire, 5 none: the ground that came with the model, 6 none: snow that melts in spring */
export const lightKind = (id: string, slot: string): number => (id === 'yurt' ? (slot === 'window_lit' ? 4 : slot === 'snow' ? 6 : 0) : slot === 'window_lit' ? 1 : (slot === 'led' || (slot === 'floodlit' && id === 'bayterek')) ? 2 : slot === 'beacon' ? 3 : slot === 'ground' ? 5 : 0);

export const MARK_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec3 vNormal;
in vec2 vUv;
flat in vec4 vColour;
flat in vec4 vGlow;
uniform vec4 uPlace;
out vec4 fragColour;
void main() {
  vec3 n = normalize(vNormal);
  vec4 around = mapAt(vPos.xy + n.xy * 9.0);
  float street = around.a * around.a * 0.55 + around.a * 0.12;
  float v = max(vPos.z - uPlace.z, 0.0);
  float shade = 1.0 - around.g * smoothstep(12.0, 3.0, v);
  vec3 look = normalize(vPos - uEye);
  vec3 base = vColour.rgb * vColour.rgb * 0.25 + vColour.rgb * 0.62; // the palette was made for a softer light
  float white = snowAt(vPos.z, 0.5);
  float trodden = smoothstep(-0.12, 0.12, 0.15 + (texture(uNoise, vPos.xy / 1.9).w - 0.5) * 0.35 + (texture(uNoise, vPos.xy / 7.3 + 0.4).w - 0.5) * 0.55);
  if (vGlow.a > 5.5) base = mix(vec3(0.03), base, white); // snow on a roof
  else if (vGlow.a > 4.5) base = mix(mix(uGrass.rgb * 0.95, lawnGreen(), uLeaf.a * 0.75) * (0.8 + 0.4 * texture(uNoise, vPos.xy / 23.0).w), base, white); // a mound is mown, whatever lies around it
  else {
    // It snows on models too. Ice, glass and gilding stay clean, terraces are trodden like the pavements around them, and nothing hangs from a ceiling.
    float lies = white * smoothstep(0.80, 0.96, n.z) * smoothstep(0.26, 0.40, vColour.a) * mix(trodden, 1.0, smoothstep(2.5, 4.5, v)) * step(dot(look, n), 0.0);
    base = mix(base, SNOW * mix(0.84, 0.64, uNight), lies);
  }
  vec3 colour = base * daylight(n, shade, shade * cloudShade(vPos), 0.9);
  float gloss = smoothstep(0.65, 0.15, vColour.a);
  float rim = 0.06 + 0.94 * pow(1.0 - max(dot(-look, n), 0.0), 5.0);
  colour = mix(colour, skyColour(reflect(look, n)) * mix(vec3(1.0), base * 1.6, step(0.3, vColour.r)), gloss * mix(rim, 1.0, 0.35 * step(0.3, vColour.r)));
  colour += base * LAMP * street * 1.25 * exp(-v / 9.0) * uNight * uDim;

  vec3 glow = vGlow.rgb;
  if (vGlow.a > 3.5 && vGlow.a < 4.5) glow *= 0.86 + 0.14 * sin(uTime * 5.0) * sin(uTime * 7.7 + 1.0);
  else if (vGlow.a > 2.5) glow *= 0.12 + 0.88 * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(uTime * 2.6));
  else if (vGlow.a > 1.5) {
    // turquoise and gold climb the tower in turns
    float turn = vUv.x * 6.2831853;
    float wave = fract(vUv.y * 0.85 - uTime * 0.045 + 0.035 * sin(turn * 3.0 + uTime * 0.6));
    vec3 lamp = mix(vec3(0.015, 0.60, 0.80), vec3(1.0, 0.56, 0.05), smoothstep(0.40, 0.50, wave) * (1.0 - smoothstep(0.84, 0.98, wave)));
    glow = lamp * max(glow.g, 0.0) * 1.7;
  } else if (vGlow.a > 0.5) {
    // every window has its own number
    float lit = step(vUv.x, 0.74);
    glow *= lit * (0.45 + 0.75 * fract(vUv.x * 13.7));
    glow = mix(glow, glow.rrr * vec3(1.0, 0.86, 0.66), step(0.5, fract(vUv.x * 29.3)) * 0.6);
  }
  float chosen = vGlow.a > 4.5 && vGlow.a < 5.5 ? 0.0 : uPlace.w; // the lawn goes dark with the rest of the city
  float dim = mix(uDim, 1.0, chosen);
  colour *= mix(1.0, mix(0.55, 1.0, dim), uNight) * mix(mix(0.80, 1.0, dim), 1.0, uNight);
  colour += glow * uNight * dim;
  colour += base * vec3(1.0, 0.62, 0.30) * chosen * (1.0 - uDim) * 0.40;
  fragColour = vec4(air(colour, vPos), 1.0);
}
`;

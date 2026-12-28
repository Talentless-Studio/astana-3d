/**
 * What comes down around the eye: rain, snow, and the lightning of a storm. No drop is kept
 * anywhere: the graphics card works out from its number where it is.
 */
import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, type RawShaderMaterial, Vector3, type WebGLRenderer } from 'three';
import type { City } from './city.ts';
import type { Light } from './light.ts';
import { warm } from './warm.ts';

/** Drops live in boxes around the eye, metres. What leaves a box at the bottom comes in again at the top. */
export const BOXES = [6, 12, 24] as const;
/** Not all of them are equally fast. */
export const PACES = [0.75, 1, 1.25] as const;
/** The way that they have come starts again after so many metres. Every box fits into it at every pace, so nobody sees that. */
export const ROUND = 192;
/** How fast rain and snow come down, metres a second. */
const [RAIN, SNOW] = [8.6, 1.15];
/** Nobody sees single drops from something faster. */
const FASTEST = 32;

const DROP_VERTEX = /* glsl */ `
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uPixel;
uniform float uAbove;
uniform vec3 uRained;     // how far rain and snow have come, metres
uniform vec3 uSnowed;
uniform vec3 uWent;       // how far the eye has gone
uniform vec3 uRain;       // how fast they go, metres a second
uniform vec3 uSnow;
uniform vec3 uGoes;
uniform float uDry;       // nothing comes nearer: somebody sits in a cabin
out vec3 vAt;             // across, along, half of the length, all in halves of the width
out vec4 vColour;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vAt = vec3(0.0);
  vColour = vec4(0.0);
  float id = float(gl_InstanceID);
  vec3 seed = vec3(hash(vec2(id, 3.0)), hash(vec2(id, 17.0)), hash(vec2(id, 29.0)));
  vec2 dice = vec2(hash(vec2(id, 43.0)), hash(vec2(id, 59.0)));
  if (dice.x >= max(uStorm.x, uStorm.y)) return;
  bool snow = dice.y * (uStorm.x + uStorm.y) >= uStorm.x;
  // a few are near and seen one by one, the others are a veil
  int row = gl_InstanceID % 8;
  float box = row < 1 ? ${BOXES[0]}.0 : row < 4 ? ${BOXES[1]}.0 : ${BOXES[2]}.0;
  float pace = ${PACES[0]} + ${PACES[1] - PACES[0]} * float((gl_InstanceID / 8) % 3);
  // most of a box lies before the eye: nobody sees what falls behind it
  vec3 before = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * box * 0.38;
  vec3 p = (fract(seed + ((snow ? uSnowed : uRained) * pace - uWent - before) / box) - 0.5) * box;
  float edge = max(abs(p.x), max(abs(p.y), abs(p.z))) / box;
  p += before;
  if (snow) p += vec3(sin(uTime * (0.7 + dice.y) + seed.x * 40.0), cos(uTime * (0.6 + seed.y) + seed.z * 40.0), 0.0) * (0.06 + 0.20 * seed.z);
  if (length(p) < uDry) return;
  // a picture takes a moment, and what moves in it is a line
  vec3 end = p - ((snow ? uSnow : uRain) * pace - uGoes) * (snow ? 0.007 + 0.011 * smoothstep(0.6, 1.0, uStorm.z) : 0.026 + 0.012 * seed.y);
  vec3 v1 = mat3(viewMatrix) * p, v2 = mat3(viewMatrix) * end;
  if (max(v1.z, v2.z) > -0.3) return;
  float far = -0.5 * (v1.z + v2.z);
  vec2 s1 = v1.xy / -v1.z, s2 = v2.xy / -v2.z;
  float reach = length(s2 - s1);
  vec2 along = reach > 1e-6 ? (s2 - s1) / reach : vec2(0.0, 1.0);
  // halves of the width as angles: how wide it is, and how wide it has to be to be seen without flicker
  float wide = (snow ? 0.0042 + 0.0080 * seed.y * seed.y : 0.0012) / far;
  float drawn = max(wide, uPixel * (snow ? 0.95 : 0.60));
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec2 at = (s1 + s2) * 0.5 + along * c.y * (0.5 * reach + drawn) + vec2(-along.y, along.x) * c.x * drawn;
  gl_Position = projectionMatrix * vec4(at * far, -far, 1.0);
  // over the map the camera sees nothing that is nearer than some metres
  gl_Position.z = max(gl_Position.z, -0.9999 * gl_Position.w);
  vAt = vec3(c.x, c.y * (0.5 * reach / drawn + 1.0), 0.5 * reach / drawn);

  float clear = (1.0 - smoothstep(0.36, 0.50, edge)) * smoothstep(0.3, 1.1, far) * wide / drawn * mix(1.0, 0.6, smoothstep(80.0, 400.0, uAbove));
  // the light of the lamps hangs over the street, over the roofs there is only the glow of the city
  vec3 lamps = LAMP * (0.06 + mapAt(uEye.xy + p.xy).a * smoothstep(26.0, 7.0, uAbove)) * uNight * uDim;
  if (snow) vColour = vec4(vec3(0.86, 0.90, 0.96) * (uUp + uSunLight * 0.15 + uMoonLight * 0.4 + FLASH * uStorm.w * 0.5) + lamps * 0.55, 0.92 * clear * sqrt(2.0 * drawn / (2.0 * drawn + reach)));
  else {
    // a drop is a lens that shows the whole sky at once: bright before a wall, a little dark before a cloud
    vec3 sky = mix(skyColour(vec3(normalize(p).xy, 0.35)), mix(uCloudDark, uCloudLit, 0.65) + FLASH * uStorm.w * 0.3, uCloud.x);
    vColour = vec4(sky * mix(0.60, 1.15, uNight) + lamps * 0.75, mix(0.66, 0.36, uNight) * clear);
  }
}
`;
const DROP_FRAGMENT = /* glsl */ `
in vec3 vAt;
in vec4 vColour;
out vec4 fragColour;
void main() {
  float d = length(vec2(vAt.x, max(abs(vAt.y) - vAt.z, 0.0)));
  float a = vColour.a * (1.0 - smoothstep(0.35, 1.0, d)) * (1.0 - 0.75 * smoothstep(0.15, 1.0, abs(vAt.y) / (vAt.z + 1.0)) * step(1.5, vAt.z));
  fragColour = vec4(vColour.rgb * a, a);
}
`;

/** Pieces of the stem of a lightning, its branches, pieces of a branch. */
const [STEM, BRANCHES, TWIG] = [56, 5, 16];
const BOLT_VERTEX = /* glsl */ `
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uPixel;
out vec3 vPos;
out vec2 vAt;             // across, how bright
float soft(float x, float which) { float i = floor(x); return mix(hash(vec2(i, which)), hash(vec2(i + 1.0, which)), x - i) - 0.5; }
/** Wide bends, and smaller ones on them. */
vec2 jag(float s, float which) {
  vec2 at = vec2(0.0);
  float size = 1.0, many = 2.3;
  for (int i = 0; i < 5; i++) {
    at += vec2(soft(s * many, which + float(i) * 3.0), soft(s * many, which + 50.0 + float(i) * 3.0)) * size;
    size *= 0.52;
    many *= 2.1;
  }
  return at;
}
/** From the clouds to the place that is struck. */
vec3 stem(float s) { return vec3(uBolt.xy + jag(s, uBolt.w) * 640.0 * (1.0 - s * s * s), mix(3200.0, uBolt.z, s)); }
vec3 branch(int part, float s) {
  float which = uBolt.w + float(part) * 11.0;
  vec2 aside = vec2(hash(vec2(which, 1.0)), hash(vec2(which, 2.0))) - 0.5;
  aside /= max(length(aside), 0.05);
  return stem(0.05 + 0.15 * float(part) + 0.08 * hash(vec2(which, 3.0))) + vec3((aside * 480.0 + jag(s * 0.6, which) * 330.0) * s, -560.0 * s);
}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vPos = vec3(0.0);
  vAt = vec2(0.0);
  int i = gl_InstanceID, part = i < ${STEM} ? 0 : 1 + (i - ${STEM}) / ${TWIG};
  float k = float(part == 0 ? i : (i - ${STEM}) % ${TWIG}), n = part == 0 ? ${STEM}.0 : ${TWIG}.0;
  vec3 a = part == 0 ? stem(k / n) : branch(part, k / n), b = part == 0 ? stem((k + 1.0) / n) : branch(part, (k + 1.0) / n);
  vec3 v1 = mat3(viewMatrix) * (a - uEye), v2 = mat3(viewMatrix) * (b - uEye);
  if (max(v1.z, v2.z) > -5.0) return;
  vec2 c = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1));
  vec2 s1 = v1.xy / -v1.z, s2 = v2.xy / -v2.z, along = normalize(s2 - s1 + 1e-7);
  vec3 v = mix(v1, v2, c.y);
  float drawn = max((part == 0 ? 5.0 : 2.4) / -v.z, uPixel * (part == 0 ? 1.3 : 0.8));
  vec2 at = mix(s1, s2, c.y) + along * (c.y * 2.0 - 1.0) * drawn * 0.4 + vec2(-along.y, along.x) * c.x * drawn;
  vPos = mix(a, b, c.y);
  // it comes out of a cloud, and a branch ends somewhere
  vAt = vec2(c.x, part == 0 ? smoothstep(0.0, 0.22, (k + c.y) / n) : 0.42 * (1.0 - (k + c.y) / n));
  gl_Position = projectionMatrix * vec4(at * -v.z, v.z, 1.0);
}
`;
const BOLT_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec2 vAt;
out vec4 fragColour;
void main() {
  // only what comes through the air: the haze itself has been drawn already
  vec3 light = vec3(0.84, 0.90, 1.0) * 46.0 * uStorm.w * vAt.y * (1.0 - vAt.x * vAt.x);
  fragColour = vec4(max(air(light, vPos) - air(vec3(0.0), vPos), 0.0), 0.0);
}
`;

/**
 * How bright the sky is so many seconds after a lightning: two strokes, the second one weaker.
 * Three flashes within a second can be dangerous to people with epilepsy, so there are never more than two.
 */
export function flashAt(age: number): number {
  if (age < 0 || age > 0.8) return 0;
  return Math.exp(-age / 0.055) + (age > 0.17 ? 0.7 * Math.exp(-(age - 0.17) / 0.1) : 0);
}

/** Quads without corners of their own: the shaders know everything from two numbers. */
function quads(many: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute('none', new BufferAttribute(new Float32Array(4), 1));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.instanceCount = many;
  return g;
}
const round = (v: Vector3): Vector3 => v.set(v.x % ROUND, v.y % ROUND, v.z % ROUND);

export class Fall {
  /** metres around the eye where it is dry */
  dry = 0;
  /** a lightning so many metres away */
  onStrike = (_far: number) => {};
  private drops: Mesh;
  private bolt: Mesh;
  private city: City;
  private renderer: WebGLRenderer;
  private ready = false;
  private preparing: Promise<void> | null = null;
  private eye = new Vector3(NaN);
  private last = 0;
  private age = 9;
  private wait = 2.5;
  private strikes = 0;
  private flash = 0;

  constructor(city: City, renderer: WebGLRenderer, many: number) {
    [this.city, this.renderer] = [city, renderer];
    const { uPixel, uAbove } = city.uniforms;
    const v = () => ({ value: new Vector3() });
    const drops = city.material(DROP_VERTEX, DROP_FRAGMENT, { uPixel, uAbove, uRained: v(), uSnowed: v(), uWent: v(), uRain: v(), uSnow: v(), uGoes: v(), uDry: { value: 0 } });
    const bolt = city.material(BOLT_VERTEX, BOLT_FRAGMENT, { uPixel });
    const over = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor };
    this.drops = new Mesh(quads(many), Object.assign(drops, { ...over, blendDst: OneMinusSrcAlphaFactor }));
    this.bolt = new Mesh(quads(STEM + BRANCHES * TWIG), Object.assign(bolt, { ...over, blendDst: OneFactor }));
    [this.bolt, this.drops].forEach((m, i) => {
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 9 + i;
      city.scene.add(m);
    });
  }

  /** The shaders are compiled when it rains for the first time, beside the main thread. */
  prepare(): Promise<void> {
    return (this.preparing ??= warm(this.renderer, [this.drops.material, this.bolt.material].flat()).then(() => void (this.ready = true)));
  }

  /** `near` = 1 for somebody in the street, 0 over the map: there the camera flies faster than any rain. */
  step(time: number, camera: PerspectiveCamera, { rain, flakes, wind }: Light, near: number): void {
    const dt = Math.min(Math.max(time - this.last, 0), 0.1);
    this.last = time;
    // for whoever has asked for less movement the snow hangs in the air as in a photograph, and rain is left out
    const calm = this.city.calm;
    const some = flakes > 0.01 || (rain > 0.01 && !calm);
    if (some) void this.prepare();
    this.storm(dt, camera, Math.min(rain, wind));
    this.city.uniforms.uStorm.value.set(rain, flakes, wind, this.flash);
    this.drops.visible = some && this.ready;
    this.bolt.visible = this.flash > 0.02 && this.ready;

    const u = (this.drops.material as RawShaderMaterial).uniforms;
    const eye = camera.position;
    if (Number.isNaN(this.eye.x)) this.eye.copy(eye);
    const goes = u.uGoes.value.copy(eye).sub(this.eye).multiplyScalar(dt ? near / dt : 0).clampLength(0, FASTEST) as Vector3;
    this.eye.copy(eye);
    if (!some) return;
    // storms come from the south-west, over the open steppe; in a buran the flakes hardly come down at all
    const gust = (1 + 0.35 * Math.sin(time * 0.31) + 0.2 * Math.sin(time * 0.83 + 1)) * wind * 4.6;
    u.uRain.value.set(0.86 * gust, 0.5 * gust, -RAIN);
    const drive = 0.6 + 2.1 * Math.min(Math.max((wind - 0.6) / 0.4, 0), 1);
    u.uSnow.value.set(0.86 * drive * gust, 0.5 * drive * gust, -SNOW);
    round(u.uRained.value.addScaledVector(u.uRain.value, calm ? 0 : dt));
    round(u.uSnowed.value.addScaledVector(u.uSnow.value, calm ? 0 : dt));
    round(u.uWent.value.addScaledVector(goes, dt));
    u.uDry.value = this.dry;
  }

  private storm(dt: number, camera: PerspectiveCamera, fury: number): void {
    this.age += dt;
    // only a storm has the full wind and the full rain: a buran has no lightning
    if (fury > 0.9) {
      this.wait -= dt;
      if (this.wait < 0) this.strike(camera);
    } else this.wait = Math.min(this.wait, 2.5);
    // whoever has asked for less movement hears the thunder and sees no flash
    this.flash = this.city.calm ? 0 : flashAt(this.age);
  }

  private strike({ position: { x, y }, matrixWorld: { elements: e }, fov, aspect }: PerspectiveCamera): void {
    const no = ++this.strikes;
    // the same storm every time: a film is drawn twice alike
    const dice = (k: number) => (Math.abs(Math.sin(no * 63.7 + k * 10.87)) * 43758.5453) % 1;
    // mostly where somebody looks, also on the narrow screen of a phone
    const wide = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * aspect);
    const way = Math.atan2(-e[8], -e[9]) + (dice(1) - 0.5) * wide * 1.3;
    const far = 2200 + 5200 * dice(2);
    const [at, to] = [x + Math.sin(way) * far, y + Math.cos(way) * far];
    this.city.uniforms.uBolt.value.set(at, to, this.city.height(at, to), 100 + no * 97);
    this.age = 0;
    this.wait = 7 + 12 * dice(3);
    this.onStrike(far);
  }
}

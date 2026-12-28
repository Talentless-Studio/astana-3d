/**
 * What the ground and the walls are made of, seen from a metre away. The graphics card draws
 * these pictures once, when somebody goes down to the street: nothing is downloaded for them.
 */
import { BufferAttribute, BufferGeometry, Camera, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, type Texture, UnsignedByteType, WebGLArrayRenderTarget, type WebGLRenderer } from 'three';
import type { Source } from '../city/warm.ts';

/** By number, with the size of one picture in metres. The shaders use both. */
export const LAYERS = { asphalt: 3, grass: 1.6, soil: 2.4, pavers: 2, slabs: 3, powder: 3.2, concrete: 3, brick: 2, plaster: 3, shell: 2.4, bark: 1, litter: 1.6 } as const;
const NAMES = Object.keys(LAYERS) as (keyof typeof LAYERS)[];
/** `const int GRASS = 1;` and `const float GRASS_M = 1.6;` for every layer */
export const LAYER_CODE = NAMES.map((n, i) => `const float ${n.toUpperCase()} = ${i}.0; const float ${n.toUpperCase()}_M = ${LAYERS[n].toFixed(1)};`).join('\n');

const VERTEX = /* glsl */ `
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
uniform float uLayer;
uniform float uSize;
in vec2 vUv;
out vec4 fragColour;
${LAYER_CODE}

float hash(vec2 p, float s) {
  uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y ^ uint(int(s) * 668265263)) * 1597334673u;
  n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777215.0;
}
/** Everything here repeats after \`per\` cells, so that the pictures have no seams. */
float soft(vec2 p, float per, float s) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(hash(a, s), hash(vec2(b.x, a.y), s), f.x), mix(hash(vec2(a.x, b.y), s), hash(b, s), f.x), f.y);
}
float cloud(vec2 uv, float per, int octaves, float s) {
  float sum = 0.0, w = 0.5, all = 0.0;
  for (int o = 0; o < octaves; o++) { sum += w * soft(uv * per, per, s + float(o)); all += w; w *= 0.55; per *= 2.0; }
  return sum / all;
}
/** Distance to the nearest and to the second nearest of random points, and the number of the nearest. */
vec3 cells(vec2 uv, float per, float s) {
  vec2 p = uv * per, i = floor(p), f = fract(p);
  vec3 best = vec3(9.0, 9.0, 0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 id = mod(i + c, per);
    vec2 d = c + vec2(hash(id, s), hash(id, s + 1.0)) - f;
    float l = length(d);
    if (l < best.x) best = vec3(l, best.x, hash(id, s + 2.0)); else if (l < best.y) best.y = l;
  }
  return best;
}
/** Blades and needles: short strokes thrown over each other. Height in x, brightness in y, which one in z. */
vec3 strokes(vec2 uv, float per, float len, float wide, float s) {
  vec2 p = uv * per, i = floor(p);
  vec3 top = vec3(0.0, 0.0, 0.0);
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) for (int k = 0; k < 3; k++) {
    vec2 c = i + vec2(float(x), float(y));
    vec2 id = mod(c, per);
    float q = s + float(k) * 7.0;
    vec2 at = c + vec2(hash(id, q), hash(id, q + 1.0)) - p;
    float turn = hash(id, q + 2.0) * 6.2831853;
    vec2 d = vec2(cos(turn), sin(turn));
    float t = dot(-at, d) / len;
    float off = abs(dot(-at, vec2(-d.y, d.x)));
    float half_ = wide * (1.0 - 0.8 * clamp(t, 0.0, 1.0));
    float in_ = step(0.0, t) * step(t, 1.0) * smoothstep(half_, half_ * 0.5, off);
    float h = in_ * (0.25 + 0.55 * hash(id, q + 3.0) + 0.2 * t);
    if (h > top.x) top = vec3(h, 0.45 + 0.55 * t, hash(id, q + 4.0));
  }
  return top;
}
/** Rows of bricks: distance to the joint in units of their height, random of the brick. */
vec2 rows(vec2 uv, vec2 count, float shift, float s) {
  vec2 p = uv * count;
  float r = floor(p.y);
  p.x += shift * mod(r, 2.0);
  vec2 id = vec2(mod(floor(p.x), count.x), r);
  vec2 f = fract(p);
  vec2 d = min(f, 1.0 - f) * vec2(count.y / count.x, 1.0);
  return vec2(min(d.x, d.y), hash(id, s));
}

/** colour (0.5 = what the shader asks for) and height */
vec4 at(vec2 uv) {
  uv = fract(uv);
  int layer = int(uLayer + 0.5);
  if (layer == int(ASPHALT)) {
    vec3 c = cells(uv, 170.0, 1.0);
    float broad = cloud(uv, 5.0, 4, 9.0), fine = cloud(uv, 90.0, 2, 14.0);
    float stone = smoothstep(0.55, 0.10, c.x);
    // cracks along the borders of big plates, only here and there
    vec3 plate = cells(uv + 0.035 * vec2(cloud(uv, 9.0, 3, 21.0), cloud(uv, 9.0, 3, 25.0)), 4.0, 31.0);
    float crack = (1.0 - smoothstep(0.0, 0.022, plate.y - plate.x)) * smoothstep(0.50, 0.62, cloud(uv, 3.0, 2, 41.0));
    float tone = 0.40 + 0.22 * (broad - 0.5) + 0.10 * (fine - 0.5) + stone * (0.05 + 0.16 * c.z * c.z);
    return vec4(vec3(tone) * mix(vec3(1.0), vec3(1.03, 1.0, 0.95), c.z) * (1.0 - 0.55 * crack), 0.35 + 0.45 * stone * (0.5 + 0.5 * c.z) - 0.35 * crack);
  }
  if (layer == int(GRASS)) {
    vec3 a = strokes(uv, 46.0, 2.0, 0.17, 3.0);
    vec3 b = strokes(uv + 0.31, 27.0, 1.8, 0.10, 53.0);
    vec3 top = b.x > a.x * 0.9 ? b : a;
    float broad = cloud(uv, 6.0, 3, 77.0);
    vec3 c = mix(vec3(0.42, 0.46, 0.36), vec3(0.66, 0.60, 0.40), step(0.86, top.z));
    c *= 0.35 + 0.85 * top.y * (0.6 + 0.6 * top.x) + 0.25 * (broad - 0.5);
    return vec4(mix(vec3(0.17, 0.16, 0.14), c, smoothstep(0.0, 0.25, top.x)), top.x);
  }
  if (layer == int(SOIL)) {
    float broad = cloud(uv, 5.0, 5, 5.0);
    vec3 c = cells(uv, 38.0, 17.0);
    vec3 d = cells(uv, 90.0, 27.0);
    float pebble = smoothstep(0.42, 0.30, c.x) * step(0.72, c.z);
    float grit = smoothstep(0.45, 0.20, d.x) * step(0.45, d.z);
    float tone = 0.40 + 0.30 * (broad - 0.5) + 0.07 * grit;
    return vec4(mix(vec3(tone) * vec3(1.02, 1.0, 0.97), vec3(0.50 + 0.18 * fract(c.z * 7.0)), pebble * 0.8), 0.35 * broad + 0.45 * pebble + 0.18 * grit);
  }
  if (layer == int(PAVERS)) {
    // 20 by 10 cm, laid as a herringbone of pairs
    vec2 p = uv * 20.0;
    vec2 c = floor(p * 0.5);
    bool turned = mod(c.x + c.y, 2.0) > 0.5;
    vec2 q = turned ? p.yx : p;
    vec2 cell = vec2(floor(q.x * 0.5), floor(q.y));
    vec2 f = vec2(fract(q.x * 0.5) * 2.0, fract(q.y));
    float joint = min(min(f.x, 2.0 - f.x), min(f.y, 1.0 - f.y));
    float r = hash(cell + (turned ? 40.0 : 0.0), 3.0);
    float edge = smoothstep(0.02, 0.09, joint);
    float worn = cloud(uv, 8.0, 4, 11.0), grit = cloud(uv, 120.0, 2, 19.0);
    float tone = 0.40 + 0.16 * (r - 0.5) + 0.16 * (worn - 0.5) + 0.10 * (grit - 0.5);
    return vec4(mix(vec3(0.20, 0.19, 0.17), vec3(tone), edge), 0.75 * edge + 0.12 * grit + 0.08 * r);
  }
  if (layer == int(SLABS)) {
    vec2 p = uv * 6.0;
    vec2 f = fract(p);
    float joint = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float r = hash(floor(p), 5.0), edge = smoothstep(0.006, 0.026, joint);
    float worn = cloud(uv, 7.0, 5, 13.0), grit = cloud(uv, 140.0, 2, 29.0);
    vec3 c = cells(uv, 120.0, 37.0);
    float tone = 0.43 + 0.13 * (r - 0.5) + 0.20 * (worn - 0.5) + 0.06 * (grit - 0.5) - 0.05 * step(0.8, c.z) * smoothstep(0.4, 0.2, c.x);
    return vec4(mix(vec3(0.20, 0.19, 0.17), vec3(tone), edge), 0.8 * edge + 0.06 * grit + 0.06 * r);
  }
  if (layer == int(POWDER)) {
    float broad = cloud(uv, 4.0, 4, 6.0), fine = cloud(uv, 40.0, 3, 16.0), dust = hash(floor(uv * 512.0), 8.0);
    float print = smoothstep(0.42, 0.30, cells(uv, 9.0, 61.0).x) * step(0.8, cells(uv, 9.0, 61.0).z);
    float tone = 0.47 + 0.07 * (broad - 0.5) + 0.05 * (fine - 0.5) + 0.05 * (dust - 0.5);
    return vec4(vec3(tone) * vec3(0.985, 0.995, 1.02) * (1.0 - 0.05 * print), 0.55 * broad + 0.20 * fine - 0.10 * print + 0.03 * dust);
  }
  if (layer == int(CONCRETE)) {
    float broad = cloud(uv, 4.0, 5, 7.0), fine = cloud(uv, 60.0, 3, 18.0);
    vec3 c = cells(uv, 60.0, 47.0);
    float hole = smoothstep(0.24, 0.12, c.x) * step(0.72, c.z);
    float stain = cloud(vec2(uv.x * 1.0, uv.y * 0.25), 12.0, 3, 28.0);
    float tone = 0.46 + 0.20 * (broad - 0.5) + 0.12 * (fine - 0.5) - 0.12 * smoothstep(0.55, 0.8, stain) - 0.18 * hole;
    return vec4(vec3(tone) * vec3(1.01, 1.0, 0.98), 0.6 + 0.12 * fine - 0.4 * hole);
  }
  if (layer == int(BRICK)) {
    vec2 b = rows(uv, vec2(8.0, 26.0), 0.5, 4.0);
    float edge = smoothstep(0.05, 0.13, b.x);
    float worn = cloud(uv, 7.0, 4, 12.0), grit = cloud(uv, 130.0, 2, 22.0);
    vec3 c = vec3(0.44 + 0.24 * (b.y - 0.5) + 0.16 * (worn - 0.5) + 0.14 * (grit - 0.5));
    c *= mix(vec3(1.0), vec3(1.0, 0.86, 0.80), step(0.82, b.y));
    return vec4(mix(vec3(0.52, 0.50, 0.46) * (0.75 + 0.4 * grit), c, edge), 0.7 * edge + 0.14 * grit + 0.10 * b.y);
  }
  if (layer == int(PLASTER)) {
    float broad = cloud(uv, 3.0, 5, 8.0), fine = cloud(uv, 110.0, 3, 23.0), run = cloud(vec2(uv.x, uv.y * 0.125), 24.0, 3, 33.0);
    vec3 plate = cells(uv + 0.05 * vec2(cloud(uv, 8.0, 3, 71.0), cloud(uv, 8.0, 3, 75.0)), 3.0, 81.0);
    float crack = (1.0 - smoothstep(0.0, 0.010, plate.y - plate.x)) * smoothstep(0.56, 0.64, cloud(uv, 4.0, 2, 91.0));
    float tone = 0.48 + 0.13 * (broad - 0.5) + 0.07 * (fine - 0.5) - 0.07 * smoothstep(0.55, 0.85, run);
    return vec4(vec3(tone) * (1.0 - 0.35 * crack), 0.5 + 0.30 * fine - 0.4 * crack);
  }
  if (layer == int(SHELL)) {
    // blocks of shell limestone from the Caspian shore: half of the city is faced with it
    vec2 b = rows(uv, vec2(4.0, 8.0), 0.5, 6.0);
    float edge = smoothstep(0.008, 0.030, b.x);
    vec3 c = cells(uv * vec2(1.0, 1.0), 58.0, 57.0);
    float hole = smoothstep(0.42, 0.18, c.x) * smoothstep(0.45, 0.7, cloud(uv, 14.0, 3, 67.0) * 0.6 + c.z * 0.4);
    float worn = cloud(uv, 6.0, 4, 15.0);
    float tone = 0.49 + 0.12 * (b.y - 0.5) + 0.16 * (worn - 0.5) - 0.20 * hole;
    return vec4(mix(vec3(0.38, 0.36, 0.32), vec3(tone) * vec3(1.02, 1.0, 0.95), edge), 0.7 * edge - 0.35 * hole + 0.10 * worn);
  }
  if (layer == int(BARK)) {
    float w = cloud(uv, 5.0, 3, 3.0);
    vec3 c = cells(vec2(uv.x + 0.05 * w, uv.y * 0.25 + 0.02 * w), 16.0, 43.0);
    float ridge = smoothstep(0.0, 0.30, c.y - c.x), fine = cloud(uv, 64.0, 3, 63.0);
    return vec4(vec3(0.24 + 0.28 * ridge * (0.7 + 0.6 * c.z) + 0.14 * (fine - 0.5)), 0.8 * ridge + 0.1 * fine);
  }
  // fallen leaves
  vec3 top = vec3(0.0);
  vec3 c = vec3(0.16, 0.13, 0.10);
  for (int k = 0; k < 4; k++) {
    float per = 17.0 + float(k) * 3.0;
    vec2 p = uv * per, i = floor(p);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 id = mod(i + vec2(float(x), float(y)), per);
      float q = float(k) * 11.0;
      if (hash(id, q + 5.0) < 0.35) continue;
      vec2 d = i + vec2(float(x), float(y)) + vec2(hash(id, q), hash(id, q + 1.0)) - p;
      float turn = hash(id, q + 2.0) * 6.2831853;
      d = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * d;
      float l = length(d * vec2(1.0, 1.75 + abs(d.x)));
      float leaf = smoothstep(0.46, 0.40, l);
      float h = 0.2 * float(k) + 0.2 * hash(id, q + 3.0);
      if (leaf > 0.5 && h > top.x) {
        float r = hash(id, q + 4.0);
        c = mix(vec3(0.62, 0.50, 0.34), r < 0.5 ? vec3(0.66, 0.42, 0.24) : vec3(0.44, 0.34, 0.26), step(0.3, r)) * (0.75 + 0.5 * hash(id, q + 6.0)) * (1.0 - 0.35 * smoothstep(0.03, 0.0, abs(d.y)));
        top.x = h + 0.01;
      }
    }
  }
  return vec4(c, top.x);
}

void main() {
#ifdef SLOPE
  float e = 1.0 / uSize;
  float h = at(vUv).a;
  vec2 d = vec2(at(vUv + vec2(e, 0.0)).a - at(vUv - vec2(e, 0.0)).a, at(vUv + vec2(0.0, e)).a - at(vUv - vec2(0.0, e)).a);
  float around = 0.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; around += at(vUv + vec2(cos(a), sin(a)) * e * 5.0).a; }
  // slope, how deep it lies, height
  fragColour = vec4(clamp(-d * 1.6 + 0.5, 0.0, 1.0), clamp(1.0 - (around / 8.0 - h) * 1.6, 0.0, 1.0), h);
#else
  fragColour = clamp(at(vUv), 0.0, 1.0);
#endif
}
`;

/** What draws them, see warm.ts. */
export const BAKES: Source[] = [[VERTEX, FRAGMENT], [VERTEX, FRAGMENT, { SLOPE: '' }]];

/** All materials, one behind the other: their colour and height, or with `slope` their slope x, y, the light in the hollows and the height. */
export function bake(renderer: WebGLRenderer, size: number, slope: boolean): Texture {
  const g = new BufferGeometry();
  g.setAttribute('none', new BufferAttribute(new Float32Array(3), 1));
  g.setDrawRange(0, 3);
  const scene = new Scene();
  const camera = new Camera();
  const before = renderer.getRenderTarget();
  const target = new WebGLArrayRenderTarget(size, size, NAMES.length, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: NoColorSpace });
  const t = target.texture;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uLayer: { value: 0 }, uSize: { value: size } }, defines: slope ? { SLOPE: '' } : {}, depthTest: false, depthWrite: false });
  const quad = new Mesh(g, material);
  quad.frustumCulled = false;
  scene.add(quad);
  NAMES.forEach((_, i) => {
    (t as Texture & { mipmapsAutoUpdate: boolean }).mipmapsAutoUpdate = i === NAMES.length - 1;
    material.uniforms.uLayer.value = i;
    material.uniformsNeedUpdate = true;
    renderer.setRenderTarget(target, i);
    renderer.render(scene, camera);
  });
  renderer.setRenderTarget(before);
  g.dispose();
  material.dispose();
  return t;
}

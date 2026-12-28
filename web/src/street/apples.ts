/**
 * Golden eggs with a note in each: they hang a metre over the pavement and wait for somebody
 * to come by. What has been read is an open shell.
 */
import { BufferAttribute, DoubleSide, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, type PerspectiveCamera, type RawShaderMaterial, Vector4 } from 'three';
import { CORE, shape, WHOLE } from '../city/apple.ts';
import type { City } from '../city/city.ts';
import type { Eggs, Note } from '../eggs.ts';
import { STREET } from './glsl.ts';
import { spot } from './walk.ts';

/** Metres: half a metre of egg, its middle over the ground. */
const HIGH = 1.2;
const VERTEX = /* glsl */ `
in vec3 aPlace;
in vec4 aFace;            // normal, what it is
in vec4 aSpot;            // x, y, z from the anchor; its own number 0..1
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec4 uBlock;
out vec3 vPos;
out vec3 vNormal;
out vec3 vIn;
flat out float vWhat;
void main() {
  // far away it is larger than it should be, or nobody would find it
  float far = distance(uBlock.xyz + aSpot.xyz, uEye), size = clamp(far * 0.026, 1.0, 6.5);
  float a = uTime * 0.7 + aSpot.w * 6.2831853, s = sin(a), c = cos(a);
  mat2 turn = mat2(c, s, -s, c);
  vec3 p = vec3(turn * aPlace.xy, aPlace.z) * size;
  p.z += 0.05 * sin(uTime * 1.6 + aSpot.w * 40.0) + 0.25 * (size - 1.0);
  vPos = uBlock.xyz + aSpot.xyz + p;
  vNormal = vec3(turn * aFace.xy, aFace.z);
  vIn = aPlace;
  vWhat = aFace.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aSpot.xyz + p, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec3 vNormal;
in vec3 vIn;
flat in float vWhat;
out vec4 fragColour;
${STREET}
void main() {
  steps(vPos.xy);
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 look = normalize(vPos - uEye);
  float round_ = atan(vIn.y, vIn.x) / 6.2831853, high = (vIn.z + 0.22) / 0.44;
  vec4 fine = textureLod(uNoise, vec2(round_ * 9.0, high * 0.45 + 0.3), 0.0);
  vec3 body;
  float gold = 0.0;
  if (vWhat < 0.5) {
    // gold with a belt of blue enamel, and in it the horns of a ram, eight times around
    vec2 f = vec2(fract(round_ * 8.0) - 0.5, (high - 0.42) / 0.36);
    float px = max(fwidth(high) / 0.36, 0.004), edge = abs(abs(f.y) - 0.50) - 0.028;
    f.x = abs(f.x);
    float d = abs(length(f - vec2(0.20, 0.08)) - 0.15);
    if (f.x > 0.20 && f.y < 0.08) d = length(f - vec2(0.20, -0.07));
    vec2 stem = f - vec2(0.03, clamp(f.y, -0.38, 0.08));
    d = min(min(d, length(stem)) - 0.045, edge);
    gold = max(smoothstep(px, -px, d), smoothstep(0.50 - px, 0.50 + px, abs(f.y)));
    body = mix(vec3(0.004, 0.17, 0.30), vec3(0.80, 0.43, 0.055) * (0.88 + 0.24 * fine.w), gold);
  } else body = mix(vec3(0.82, 0.78, 0.68), vec3(0.66, 0.58, 0.44), smoothstep(0.45, 0.75, fine.w));
  float key = shadowAt(vPos, n) * cloudShade(vPos);
  vec3 lamps = lampsAt(vPos.xy * uWrap, 1.0);
  vec3 colour = body * (daylight(n, 0.8, key, 0.95) + lamps) * (1.0 - 0.45 * gold);
  if (vWhat < 0.5) {
    vec3 up = reflect(look, n), half_ = normalize(uSun - look);
    // metal gives back the sky in its own colour, enamel only at its edge
    vec3 back = mix(vec3(0.035 + 0.5 * pow(1.0 - max(dot(-look, n), 0.0), 5.0)), vec3(0.95, 0.62, 0.20), gold);
    colour += skyColour(vec3(up.xy, abs(up.z) + 0.02)) * back * mix(0.25 * gold, 1.0, smoothstep(-0.35, 0.35, up.z));
    colour += uSunLight * key * pow(max(dot(n, half_), 0.0), 120.0) * mix(vec3(0.5), vec3(1.0, 0.7, 0.28), gold);
  }
  // it has a little light of its own, so that nobody walks past at night
  colour += body * (0.10 + 0.75 * uNight) * (vWhat < 0.5 ? 1.0 : 0.35);
  fragColour = vec4(air(colour, vPos), 1.0);
}
`;

interface Lot {
  mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  buffer: InstancedInterleavedBuffer;
}

export interface Way {
  /** of what one stands on there; it is not always where the map has the ground */
  height: (x: number, y: number) => number;
  room: (x: number, y: number) => number;
  ready: (x: number, y: number) => boolean;
}

export class Apples {
  private eggs: Eggs;
  private placed = new Set<string>();
  private lots: Lot[];
  private anchor = new Vector4();
  private way: Way;

  constructor(city: City, uniforms: Record<string, { value: unknown }>, way: Way, eggs: Eggs, most = 40) {
    [this.way, this.eggs] = [way, eggs];
    const material = Object.assign(city.material(VERTEX, FRAGMENT, { ...uniforms, uBlock: { value: this.anchor } }), { side: DoubleSide });
    this.lots = [WHOLE, CORE].map((profile, n) => {
      const { place, face, index } = shape(profile, n === 1);
      const g = new InstancedBufferGeometry();
      g.setAttribute('aPlace', new BufferAttribute(place, 3));
      g.setAttribute('aFace', new BufferAttribute(face, 4));
      g.setIndex(index);
      const buffer = new InstancedInterleavedBuffer(new Float32Array(4 * most), 4);
      g.setAttribute('aSpot', new InterleavedBufferAttribute(buffer, 4, 0));
      g.instanceCount = 0;
      const mesh = new Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 0.42;
      city.scene.add(mesh);
      return { mesh, buffer };
    });
  }

  get notes(): Note[] {
    return this.eggs.written.notes;
  }

  /** The eggs that are left, the nearest first. */
  left(x: number, y: number, reach = Infinity): { note: Note; d: number }[] {
    return this.notes
      .filter((n) => !this.eggs.found.has(n.id))
      .map((note) => ({ note, d: Math.hypot(note.x - x, note.y - y) }))
      .filter((n) => n.d < reach)
      .sort((a, b) => a.d - b.d);
  }

  /** The egg that somebody has reached, opened or not. */
  at(x: number, y: number, reach: number): Note | null {
    let best: Note | null = null;
    let least = reach;
    for (const n of this.notes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < least) [least, best] = [d, n];
    }
    return best;
  }

  update(camera: PerspectiveCamera): void {
    const p = camera.position;
    this.anchor.set(Math.round(p.x / 100) * 100, Math.round(p.y / 100) * 100, Math.round(p.z / 10) * 10, 0);
    const { way } = this;
    const count = [0, 0];
    for (const [i, n] of this.notes.entries()) {
      if (Math.hypot(n.x - p.x, n.y - p.y) > 700) continue;
      if (!this.placed.has(n.id) && way.ready(n.x, n.y)) {
        // not in a hedge, not in a wall
        Object.assign(n, spot(way.room, n.x, n.y, 0.9, 1.1, 30));
        this.placed.add(n.id);
      }
      const lot = this.eggs.found.has(n.id) ? 1 : 0;
      const { buffer } = this.lots[lot];
      if ((count[lot] + 1) * 4 > buffer.array.length) continue;
      (buffer.array as Float32Array).set([n.x - this.anchor.x, n.y - this.anchor.y, way.height(n.x, n.y) + HIGH - this.anchor.z, (i * 0.618) % 1], 4 * count[lot]++);
    }
    this.lots.forEach(({ mesh, buffer }, n) => {
      mesh.geometry.instanceCount = count[n];
      mesh.visible = count[n] > 0;
      mesh.matrix.makeTranslation(this.anchor.x, this.anchor.y, this.anchor.z);
      mesh.matrixWorld.copy(mesh.matrix);
      buffer.needsUpdate = true;
    });
  }

  hide(): void {
    for (const { mesh } of this.lots) mesh.visible = false;
  }
}

/**
 * Everything that is hidden, hung over the map: eggs as large as a fingertip, however far away they are.
 * Whoever searches sees what they have found so far, whoever only wants to look sees all of it.
 */
import { BufferAttribute, DoubleSide, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, type PerspectiveCamera, type RawShaderMaterial, Vector3, type WebGLRenderer } from 'three';
import type { Egg, Eggs } from '../eggs.ts';
import { CORE, shape, WHOLE } from './apple.ts';
import type { City } from './city.ts';
import { warm } from './warm.ts';

/** Pixels of the page: far away and near by. */
const [SMALL, LARGE] = [17, 34];
/** Metres from which an egg is as large as it gets. */
const NEAR = 1500;
/** A surprise is larger than a note. */
const RARE = 1.22;
/** Height of the model, and metres that it hangs over the ground. */
const TALL = 0.44;
const OVER = 4;
const VERTEX = /* glsl */ `
in vec3 aPlace;
in vec4 aFace;            // normal, what it is
in vec4 aSpot;            // x, y, height of the ground; its own number 0..1
in vec2 aLook;            // how far it has grown, 1 = a surprise
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uShare;     // metres that a pixel of the page covers, for every metre of distance
out vec3 vNormal;
out vec3 vIn;
flat out vec2 vWhat;
void main() {
  float far = max(-(viewMatrix * vec4(aSpot.xyz, 1.0)).z, 1.0);
  float size = clamp(${LARGE.toFixed(1)} * sqrt(${NEAR.toFixed(1)} / far), ${SMALL.toFixed(1)}, ${LARGE.toFixed(1)}) * mix(1.0, ${RARE}, aLook.y) * aLook.x * uShare * far / ${TALL};
  float a = uTime * 0.6 + aSpot.w * 6.2831853, s = sin(a), c = cos(a);
  mat2 turn = mat2(c, s, -s, c);
  vec3 p = vec3(turn * aPlace.xy, aPlace.z + 0.22 + 0.05 + 0.03 * sin(uTime * 1.7 + aSpot.w * 40.0)) * size;
  vNormal = vec3(turn * aFace.xy, aFace.z);
  vIn = aPlace;
  vWhat = vec2(aFace.w, aLook.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.xyz + p + vec3(0.0, 0.0, ${OVER.toFixed(1)}), 1.0);
}
`;
const FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vIn;
flat in vec2 vWhat;
uniform float uBright;    // the picture may be exposed for a night or for snow at noon
uniform vec3 uSide;       // light from behind the visitor's shoulder
out vec4 fragColour;
void main() {
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float high = (vIn.z + 0.22) / 0.44, belt = smoothstep(0.17, 0.14, abs(high - 0.42));
  vec3 body;
  if (vWhat.x < 0.5) {
    vec3 gold = mix(vec3(0.86, 0.33, 0.008), vec3(0.98, 0.55, 0.05), smoothstep(0.10, 0.9, high)), sky = mix(vec3(0.004, 0.22, 0.36), vec3(0.02, 0.44, 0.60), high);
    body = mix(mix(gold, sky, belt), mix(sky, gold, belt), vWhat.y);
  } else body = vec3(0.80, 0.76, 0.66);
  float light = max(dot(n, uSide), 0.0);
  // a sign, not a thing: it looks the same at noon and at midnight
  vec3 colour = body * (0.42 + 0.75 * light) + vec3(0.55) * pow(light, 42.0) * step(vWhat.x, 0.5);
  fragColour = vec4(colour * uBright, 1.0);
}
`;

interface Pin {
  egg: Egg;
  z: number;
  /** 0 = not there, 1 = as large as it should be */
  grown: number;
  /** seconds until its turn */
  wait: number;
}
interface Lot {
  mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  buffer: InstancedInterleavedBuffer;
}

/** It jumps a little farther than it should and comes back. */
const pop = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** Pixels of the page from so many metres away. */
export const sizeAt = (far: number): number => Math.min(Math.max(LARGE * Math.sqrt(NEAR / Math.max(far, 1)), SMALL), LARGE);

export class Pins {
  /** everything, or only what has been found */
  all = false;
  /** seconds for growing; 0 = at once */
  calm = false;
  private pins: Pin[];
  private lots: Lot[];
  private eggs: Eggs;
  private city: City;
  private uniforms = { uShare: { value: 0.001 }, uBright: { value: 1 }, uSide: { value: new Vector3(0, 0, 1) } };
  private stale = true;

  constructor(city: City, eggs: Eggs) {
    [this.city, this.eggs] = [city, eggs];
    this.pins = eggs.all.map((egg) => ({ egg, z: city.height(egg.x, egg.y), grown: 0, wait: 0 }));
    const material = Object.assign(city.material(VERTEX, FRAGMENT, this.uniforms), { side: DoubleSide });
    this.lots = [WHOLE, CORE].map((profile, n) => {
      const { place, face, index } = shape(profile, n === 1, 1, 14);
      const g = new InstancedBufferGeometry();
      g.setAttribute('aPlace', new BufferAttribute(place, 3));
      g.setAttribute('aFace', new BufferAttribute(face, 4));
      g.setIndex(index);
      const buffer = new InstancedInterleavedBuffer(new Float32Array(6 * this.pins.length), 6);
      g.setAttribute('aSpot', new InterleavedBufferAttribute(buffer, 4, 0));
      g.setAttribute('aLook', new InterleavedBufferAttribute(buffer, 2, 4));
      g.instanceCount = 0;
      const mesh = new Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.renderOrder = 1.5;
      return { mesh, buffer };
    });
  }

  /** Its shader is compiled before anybody waits for a picture. */
  async ready(renderer: WebGLRenderer): Promise<void> {
    await warm(renderer, [this.lots[0].mesh.material]);
    this.city.scene.add(...this.lots.map((l) => l.mesh));
  }

  /** What somebody has seen already is an open shell, as in the street. */
  private eaten(id: string): boolean {
    return this.eggs.found.has(id) || this.eggs.shown.has(id);
  }

  private wanted(p: Pin, on: boolean): boolean {
    return on && (this.all || this.eggs.found.has(p.egg.id));
  }

  /** Something grows or goes: pictures are needed. */
  get moving(): boolean {
    return this.stale;
  }

  /** The ones in the middle come first, the others in a wave around them. */
  wave(x: number, y: number): void {
    for (const p of this.pins) p.wait = this.calm ? 0 : Math.min(Math.hypot(p.egg.x - x, p.egg.y - y) / 5200, 2.2);
  }

  /** `on` = the map is what somebody looks at. `tall` = height of the page in its pixels, `exposure` = of the picture. */
  step(dt: number, camera: PerspectiveCamera, tall: number, exposure: number, on: boolean): void {
    const u = this.uniforms;
    u.uShare.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / tall;
    u.uBright.value = 2.1 / exposure;
    const e = camera.matrixWorld.elements;
    // from the eye, a little from the left and from above
    u.uSide.value.set(e[8] - 0.55 * e[0] + 0.5 * e[4], e[9] - 0.55 * e[1] + 0.5 * e[5], e[10] - 0.55 * e[2] + 0.5 * e[6]).normalize();
    let [stale, seen] = [false, 0];
    const rows: number[][] = [[], []];
    for (const [i, p] of this.pins.entries()) {
      const want = this.wanted(p, on) ? 1 : 0;
      if (p.grown !== want) {
        stale = true;
        p.wait -= dt;
        if (want && p.wait > 0) continue;
        p.grown = this.calm ? want : Math.min(Math.max(p.grown + (want ? dt / 0.55 : -dt / 0.25), 0), 1);
      }
      if (!p.grown) continue;
      seen++;
      rows[this.eaten(p.egg.id) ? 1 : 0].push(p.egg.x, p.egg.y, p.z, (i * 0.618034) % 1, want ? pop(p.grown) : p.grown, p.egg.kind === 'wonder' ? 1 : 0);
    }
    for (const [k, { mesh, buffer }] of this.lots.entries()) {
      const count = rows[k].length / 6;
      if (stale || this.stale || count !== mesh.geometry.instanceCount) {
        buffer.array.set(rows[k]);
        buffer.needsUpdate = true;
        mesh.geometry.instanceCount = count;
        mesh.visible = count > 0;
      }
    }
    this.stale = stale;
    this.count = seen;
  }
  /** so many of them hang there now */
  count = 0;

  /** Where one of them is in the picture, in pixels of the page, and how large. `null` = behind the visitor. */
  private at(p: Pin, camera: PerspectiveCamera, wide: number, tall: number): { x: number; y: number; size: number; z: number } | null {
    const v = new Vector3(p.egg.x, p.egg.y, p.z);
    const far = -v.clone().applyMatrix4(camera.matrixWorldInverse).z;
    if (far < 1) return null;
    const size = sizeAt(far) * (p.egg.kind === 'wonder' ? RARE : 1);
    v.z += OVER + ((0.05 + 0.22) / TALL) * size * this.uniforms.uShare.value * far;
    const { z } = v;
    v.project(camera);
    return { x: (v.x * 0.5 + 0.5) * wide, y: (0.5 - v.y * 0.5) * tall, size, z };
  }

  /** A hill stands between the eye and that place. */
  private hidden(p: Pin, z: number, eye: Vector3): boolean {
    for (let k = 1; k < 48; k++) {
      const t = k / 48;
      if (this.city.height(eye.x + (p.egg.x - eye.x) * t, eye.y + (p.egg.y - eye.y) * t) > eye.z + (z - eye.z) * t) return true;
    }
    return false;
  }

  /** The one under a finger. Places in pixels of the page, `reach` = how far beside it still counts. */
  pick(camera: PerspectiveCamera, x: number, y: number, wide: number, tall: number, reach: number): { egg: Egg; x: number; y: number; size: number } | null {
    let best = null;
    let least = Infinity;
    for (const p of this.pins) {
      if (p.grown < 0.5) continue;
      const at = this.at(p, camera, wide, tall);
      if (!at) continue;
      const d = Math.hypot(at.x - x, at.y - y);
      if (d >= least || d > Math.max(at.size * 0.55, reach) || this.hidden(p, at.z, camera.position)) continue;
      [least, best] = [d, { egg: p.egg, x: at.x, y: at.y, size: at.size }];
    }
    return best;
  }
}

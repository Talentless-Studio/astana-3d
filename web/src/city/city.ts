/** The scene: ground, buildings, roads, sky. Knows nothing about buttons and search. */
import {
  AddEquation, AlwaysStencilFunc, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DoubleSide, EqualStencilFunc, FrontSide, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBuffer, InterleavedBufferAttribute,
  FloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, MaxEquation, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, OrthographicCamera, type PerspectiveCamera, RawShaderMaterial, RedFormat, ReplaceStencilOp, RGBAFormat, Scene, Sphere, type Texture, Uint32BufferAttribute,
  UnsignedByteType, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget, ZeroFactor,
} from 'three';
import { Crew } from './crew.ts';
import { Fall } from './fall.ts';
import {
  BEAM_FRAGMENT, BEAM_VERTEX, BOX_INDEX, BOX_VERTEX, FOOTPRINT_FRAGMENT, GROUND_FRAGMENT, GROUND_VERTEX, HEAD, HOUSE_FRAGMENT, LAND_FRAGMENT, LAND_VERTEX, NEAR_BOX_INDEX, ROPES, SKY_FRAGMENT, SKY_VERTEX, STRIP_FRAGMENT, STRIP_VERTEX, TREE_FRAGMENT, TREE_VERTEX, WALL_VERTEX,
} from './glsl.ts';
import { type GroundData, type GroundMesh, groundAt, type Vec3 } from './ground.ts';
import { type Growth, type Light, MOON } from './light.ts';
import { json, type Source } from './load.ts';
import { buildYurt, lightKind, MARK_FRAGMENT, MARK_VERTEX, type MarkMesh } from './marks.ts';
import { noiseTexture } from './noise.ts';
import type { StripBlock } from './strips.ts';
import { BOX_SIZE, type TileMesh, WALL_SIZE } from './tiles.ts';
import { warm } from './warm.ts';
import type { Job } from './worker.ts';

export interface TileInfo {
  key: string;
  x: number;
  y: number;
  n: number;
  top: number;
  low: number;
  bytes: number;
}

export interface Index {
  timestamp: string;
  tile: number;
  city: { buildings: number; guessed: number };
  map: { buildings: number; guessed: number };
  tiles: TileInfo[];
  /** where streets, courts and everything small has been mapped */
  streets: string[];
}

export interface House {
  tile: number;
  slot: number;
  id: number;
  x: number;
  y: number;
  z: number;
  height: number;
  radius: number;
  /** where the height comes from: 0 = height tag, 1 = number of floors, 2 = estimated */
  source: number;
  mark?: Mark;
}

/** A building with a model of its own. */
export interface Mark {
  id: string;
  names: { kk: string; ru: string; en: string };
  x: number;
  y: number;
  height: number;
  radius: number;
  /** where to look to see its front */
  heading: number;
  /** what it replaces in OpenStreetMap, relations negative */
  ids: number[];
  mesh?: Mesh;
}

/** On the steppe at the edge of the botanical garden, off the paths, with the towers of the city in front of the door. */
const YURT: Mark = { id: 'yurt', names: { kk: '', ru: '', en: '' }, x: -969, y: -2462, height: 7.2, radius: 5, heading: 184, ids: [] };

interface Tile {
  info: TileInfo;
  data: Pick<TileMesh, 'spots' | 'ids'>;
  meshes: Mesh[];
  born: number;
}

export interface Options {
  /** allowed error of the ground mesh in metres */
  detail: number;
  /** size of the sharp map around the camera, texels */
  plan: number;
  /** how far trees are drawn, metres, and their spacing */
  trees: [number, number];
  /** how many drops of rain or flakes of snow are around the eye */
  drops: number;
  light: Light;
  growth: Growth;
}

const unit = (v: Vec3): Vector3 => new Vector3(...v).normalize();
declare global {
  interface Window {
    /** downloads that index.html has started */
    early?: Record<string, Promise<ArrayBuffer | null>>;
    /** index.html: what somebody has pressed before the program was there */
    eager?: ((e: MouseEvent) => void) & { button?: HTMLButtonElement };
  }
}

interface Ground {
  ground: GroundData;
  mesh: GroundMesh;
  light: Uint8Array<ArrayBuffer>;
  shade: Uint8Array<ArrayBuffer>;
}

/** Tiles on their way at one time: enough to fill a line with a delay of 100 ms, few enough to turn quickly to a house somebody has just asked for. */
const AT_ONCE = 12;
const SCREEN_ORDER = { house: 0, ground: 1, sky: 2, road: 3, beam: 4 };

export class City {
  readonly scene = new Scene();
  readonly uniforms = {
    uEye: { value: new Vector3() },
    uTime: { value: 0 },
    uNight: { value: 1 },
    uSmog: { value: new Vector2(0, -20000) },
    uDim: { value: 1 },
    uMoon: { value: unit(MOON) },
    uSun: { value: new Vector3(0, 0, 1) },
    uMoonLight: { value: new Vector3() },
    uSunLight: { value: new Vector3() },
    uSky: { value: Array.from({ length: 5 }, () => new Vector3()) },
    uDusk: { value: new Vector2(-0.94, -0.34) },
    uUp: { value: new Vector3() },
    uDown: { value: new Vector3() },
    uCloud: { value: new Vector4() },
    uCloudLit: { value: new Vector3() },
    uCloudDark: { value: new Vector3() },
    uAir: { value: new Vector4(1, 0, 1080, 0) },
    uLeaf: { value: new Vector4() },
    uLeaf2: { value: new Vector4() },
    uGrass: { value: new Vector4() },
    uMeadow: { value: new Vector4() },
    uWindow: { value: new Vector4() },
    uStorm: { value: new Vector4() },
    uBolt: { value: new Vector4() },
    uRopes: { value: Array.from({ length: ROPES }, () => new Vector4(1e6, 1e6, 1e6, 1e6)) },
    uMap: { value: null as unknown },
    uMapBox: { value: new Vector4() },
    uNear: { value: null as unknown },
    uNearBox: { value: new Vector4() },
    uNoise: { value: noiseTexture() },
    uPick: { value: new Vector2(-1, -1) },
    uFocus: { value: new Vector4(0, 0, 0, 1) },
    uDuck: { value: 0 },
    uReach: { value: 0 },
    uPixel: { value: 0.001 },
    uAbove: { value: 1000 },
    uRough: { value: 1 },
    uUnproject: { value: new Matrix4() },
  };
  ground!: GroundData;
  index!: Index;
  readonly tiles: (Tile | undefined)[] = [];
  marks: Mark[] = [YURT];
  private chosen?: Mark;
  private name!: () => void;
  /** the landmarks are known by name, their models may still be on the way */
  readonly named = new Promise<void>((done) => (this.name = done));
  /** buildings inside the city limits that have been built so far */
  built = 0;
  /** somebody has asked for less movement: clouds, windows and rain stand still */
  calm = false;
  readonly fall: Fall;
  private sky: Light;
  /** 1 for somebody in the street */
  private walk = 0;
  /** seconds a tile takes to rise; 0 = at once */
  rise = 1.4;
  /** called when something new can be seen */
  onChange = () => {};
  /** the brighter of sun and moon: shadows fall away from it */
  readonly key = unit(MOON);
  private shade: DataTexture | null = null;
  /** the sun for which the shadows of the mountains were worked out */
  private shaded = new Vector3();
  /** the shadows of the mountains are on their way */
  shading = false;

  private crew = new Crew<Job>(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  private loading = new Set<number>();
  private painter: Painter;
  private houseMaterials: [RawShaderMaterial, RawShaderMaterial];
  private pickMaterials: [RawShaderMaterial, RawShaderMaterial, RawShaderMaterial];
  private stripMaterial: RawShaderMaterial;
  /** cable cars: the same, but not bound to the ground. Somebody in the street sees real ropes instead. */
  readonly wires: RawShaderMaterial;
  private boxIndex: BufferAttribute;
  private nearIndex: BufferAttribute;
  /** how the houses look to somebody who stands in front of them, set by street/street.ts */
  nearHouses: [RawShaderMaterial, RawShaderMaterial] | null = null;
  /** while this is a list, every new material is written into it: somebody wants to compile them all at once, see warm.ts */
  made: RawShaderMaterial[] | null = null;
  private pickTarget = new WebGLRenderTarget(1, 1, { depthBuffer: true });
  private groundMeshes: Mesh[] = [];
  private beam: Mesh;
  private trees: Mesh | null = null;
  private options: Options;
  private renderer: WebGLRenderer;
  private base: string;

  constructor(renderer: WebGLRenderer, base: string, options: Options) {
    this.renderer = renderer;
    this.options = options;
    this.base = base;
    const gl = renderer.getContext();
    // Metal and Direct3D take flat varyings from the first corner of a triangle, WebGL from the last one.
    // With this extension the driver does not have to rewrite the index buffers.
    const provoking = gl.getExtension('WEBGL_provoking_vertex') as { provokingVertexWEBGL(mode: number): void; FIRST_VERTEX_CONVENTION_WEBGL: number } | null;
    provoking?.provokingVertexWEBGL(provoking.FIRST_VERTEX_CONVENTION_WEBGL);
    const firstVertex = provoking !== null;
    const triangles = (list: number[][]) => new BufferAttribute(Uint16Array.from(list.flatMap(([a, b, c]) => (firstVertex ? [a, b, c] : [b, c, a]))), 1);
    this.boxIndex = triangles(BOX_INDEX);
    this.nearIndex = triangles(NEAR_BOX_INDEX);

    this.light(options.light, options.growth);
    this.shaded.copy(this.uniforms.uSun.value);
    void this.crew.do({ kind: 'start', firstVertex, detail: options.detail, moon: this.uniforms.uMoon.value.toArray() as Vec3, sun: options.light.sun });

    const house = (vertex: string, fragment: string) => this.material(vertex, fragment, { uTile: { value: new Vector2() } });
    this.houseMaterials = [house(BOX_VERTEX, HOUSE_FRAGMENT), house(WALL_VERTEX, HOUSE_FRAGMENT)];
    this.pickMaterials = [house(BOX_VERTEX, PICK_FRAGMENT), house(WALL_VERTEX, PICK_FRAGMENT), this.material(GROUND_VERTEX, 'out vec4 fragColour; void main() { fragColour = vec4(0.0); }', { uGrid: { value: new Vector4() } })];
    // measured: the mesh stands up to 1.3 times its allowed error above the roads
    this.uniforms.uRough.value = options.detail * 1.3 + 0.4;
    const strips = () => Object.assign(this.material(STRIP_VERTEX, STRIP_FRAGMENT), { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    // roads lie on the ground: only on pixels where the ground is what one sees
    this.stripMaterial = Object.assign(strips(), { stencilWrite: true, stencilFunc: EqualStencilFunc, stencilRef: 1 });
    this.wires = strips();
    this.painter = new Painter(renderer, this);

    const sky = new Mesh(new BufferGeometry(), this.material(SKY_VERTEX, SKY_FRAGMENT));
    sky.geometry.setDrawRange(0, 3);
    sky.geometry.setAttribute('none', new BufferAttribute(new Float32Array(3), 1));
    Object.assign(sky.material, { depthWrite: false });
    sky.frustumCulled = false;
    sky.renderOrder = SCREEN_ORDER.sky;
    this.scene.add(sky);

    this.beam = new Mesh(new BufferGeometry(), Object.assign(this.material(BEAM_VERTEX, BEAM_FRAGMENT), { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    this.beam.geometry.setAttribute('none', new BufferAttribute(new Float32Array(4), 1));
    this.beam.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = SCREEN_ORDER.beam;
    this.beam.visible = false;
    this.scene.add(this.beam);
    this.sky = options.light;
    this.fall = new Fall(this, renderer, options.drops);
  }

  /** Marks one house: the shaders light it, its neighbours duck, a thread of light stands over it. */
  focus(h: House | null): void {
    if (h) {
      this.uniforms.uPick.value.set(h.mark ? -1 : h.tile, h.slot);
      this.chosen = h.mark;
      for (const m of this.marks) if (m.mesh) (m.mesh.material as RawShaderMaterial).uniforms.uPlace.value.w = m === h.mark ? 1 : 0;
      this.uniforms.uFocus.value.set(h.x, h.y, h.z, Math.max(h.radius, 6));
    }
    this.onChange();
  }

  /** Another hour, another season, another weather; `walk` = 1 for somebody in the street. */
  light(l: Light, g: Growth, walk = 0): void {
    const u = this.uniforms;
    [this.sky, this.walk] = [l, walk];
    u.uNight.value = l.lamps;
    u.uSun.value.set(...l.sun);
    u.uSunLight.value.set(...l.sunLight);
    u.uMoonLight.value.set(...l.moonLight);
    [l.top, l.low, l.rim, l.glow, l.dusk].forEach((c, i) => u.uSky.value[i].set(...c));
    // deep in the night the sun stands in the north; the last light stays where it went
    const flat = Math.hypot(l.sun[0], l.sun[1]) || 1;
    const late = Math.min(Math.max((-0.19 - l.sun[2]) / 0.1, 0), 1);
    u.uDusk.value.set((l.sun[0] / flat) * (1 - late) - 0.94 * late, (l.sun[1] / flat) * (1 - late) - 0.34 * late).normalize();
    // between houses more light comes from the sky and from the walls around than on the steppe
    u.uUp.value.set(...l.up).multiplyScalar(1 + 0.4 * walk);
    u.uDown.value.set(...l.down);
    u.uCloud.value.x = l.cover;
    u.uCloud.value.w = l.stars;
    u.uCloudLit.value.set(...l.cloudLit);
    u.uCloudDark.value.set(...l.cloudDark);
    // from above a blizzard is a veil over the city; from inside it is a wall
    const veil = l.flakes * (1 - walk);
    u.uAir.value.set(l.haze, l.fog + (Math.min(l.fog, 0.0011) - l.fog) * veil, 580, l.wet);
    u.uLeaf.value.set(...g.leaf, g.leaves);
    u.uLeaf2.value.set(...g.leaf2, g.bloom);
    u.uGrass.value.set(...g.grass, g.snowLine);
    u.uMeadow.value.set(...g.meadow, g.litter);
    const key = l.sunLight[0] > l.moonLight[0] ? u.uSun.value : u.uMoon.value;
    if (this.key.angleTo(key) > 0.03) {
      this.key.copy(key);
      this.painter?.spoil();
    }
    this.reshade();
    this.onChange();
  }

  /** The shadows of the mountains follow the sun, one picture at a time. */
  private reshade(): void {
    const sun = this.uniforms.uSun.value;
    if (!this.shade || this.shading || this.uniforms.uSunLight.value.x < 0.01 || sun.angleTo(this.shaded) < 0.012) return;
    this.shading = true;
    this.shaded.copy(sun);
    void this.crew.do<Uint8Array<ArrayBuffer>>({ kind: 'shade', sun: sun.toArray() as Vec3 }).then((data) => {
      const t = this.shade!;
      t.image.data = data;
      t.needsUpdate = true;
      this.shading = false;
      this.reshade();
      this.onChange();
    });
  }

  /** A material that knows the light, the air and the season. */
  material(vertex: string, fragment: string, own: Record<string, { value: unknown }> = {}, defines: Record<string, string> = {}): RawShaderMaterial {
    const m = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: HEAD + vertex, fragmentShader: HEAD + fragment, uniforms: { ...this.uniforms, ...own }, defines, side: FrontSide });
    this.made?.push(m);
    return m;
  }

  /** The ground and the main roads: enough for a first picture. */
  async start(): Promise<void> {
    // index.html asks for these files before the program has arrived
    const early = async (name: string): Promise<Source> => (await window.early?.[name]) ?? `${this.base}${name}`;
    const index = early('index.json').then(json<Index>);
    const marks = early('landmarks.json').then(json<Mark[]>).catch(() => []);
    const ground = early('ground.bin').then((from) => this.crew.do<Ground>({ kind: 'ground', from }));
    const main = early('roads-main.bin').then((from) => this.crew.do<StripBlock[]>({ kind: 'strips', from }));
    const land = early('land.bin').then((from) => this.crew.do<{ points: Float32Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer> }>({ kind: 'land', from }));
    this.marks = [...(await marks), YURT];
    this.name();
    void this.crew.do({ kind: 'hide', ids: this.marks.flatMap((m) => m.ids) });
    this.index = await index;
    this.addGround(await ground);
    this.addStrips(await main);
    this.painter.whole();
    this.onChange();
    void land.then((l) => {
      this.painter.addLand(l);
      this.painter.whole();
      this.onChange();
    });
  }

  /** Models of the landmarks, the tallest first. */
  async addMarks(): Promise<void> {
    // the trees are for those who come near: compiled now, they do not stop a flight in the middle
    const trees = this.trees && warm(this.renderer, [this.trees.material as RawShaderMaterial]).then(() => {
      this.leafy = true;
      this.onChange();
    });
    for (const m of this.marks) {
      this.addMark(m, m === YURT ? buildYurt() : await this.crew.do<MarkMesh>({ kind: 'mark', from: `${this.base}landmarks/${m.id}.bin` }));
      this.onChange();
    }
    await trees;
  }
  private leafy = false;

  private addMark(m: Mark, data: MarkMesh): void {
    const g = new BufferGeometry();
    g.setAttribute('aSpot', handOver(new BufferAttribute(data.spot, 4)));
    g.setAttribute('aNormal', handOver(new BufferAttribute(data.normal, 4)));
    g.setAttribute('aUv', handOver(new BufferAttribute(data.uv, 2, true)));
    g.setIndex(handOver(new BufferAttribute(data.index, 1)));
    const z = this.height(m.x, m.y);
    g.boundingSphere = new Sphere(new Vector3(m.x, m.y, z + m.height / 2), Math.hypot(m.radius, m.height / 2) + 10);
    const list = <T>(make: (s: MarkMesh['slots'][number]) => T, empty: T) => Array.from({ length: 24 }, (_, i) => (data.slots[i] ? make(data.slots[i]) : empty));
    const own = {
      // somebody who opened a link has chosen it before its model arrived
      uPlace: { value: new Vector4(m.x, m.y, z, m === this.chosen ? 1 : 0) },
      uColour: { value: list((s) => new Vector4(...(s.colour as Vec3), s.rough), new Vector4()) },
      uGlow: { value: list((s) => new Vector4(...(s.glow as Vec3), lightKind(m.id, s.name)), new Vector4()) },
    };
    const material = Object.assign(this.material(MARK_VERTEX, MARK_FRAGMENT, own), { side: DoubleSide });
    m.mesh = new Mesh(g, material);
    m.mesh.renderOrder = SCREEN_ORDER.house;
    m.mesh.matrixAutoUpdate = false;
    m.mesh.userData.pick = this.material(MARK_VERTEX, 'uniform vec4 uCode; out vec4 fragColour; void main() { fragColour = uCode; }', { ...own, uCode: { value: new Vector4(1, 1, 0, this.marks.indexOf(m)).divideScalar(255).setX(1) } });
    this.scene.add(m.mesh);
    this.painter.addMark(g, own, m === YURT ? 30 : m.radius * 1.1 + 9);
  }

  /** The rest of the roads, once the buildings around the camera are there. */
  async addSmallRoads(): Promise<void> {
    for (const name of ['roads-street', 'roads-service']) {
      this.addStrips(await this.crew.do<StripBlock[]>({ kind: 'strips', from: `${this.base}${name}.bin` }));
      this.painter.whole();
      this.onChange();
    }
  }

  get plan(): number {
    return this.options.plan;
  }

  height(x: number, y: number): number {
    return this.ground ? groundAt(this.ground, x, y) : 700;
  }

  // ------------------------------------------------------------ buildings

  /** What to download next: returns the priority of a tile, lower is sooner. */
  want: ((t: TileInfo) => number) | null = null;

  private held = false;
  /** Leaves the line to something more urgent. A house that somebody asks for comes all the same. */
  hold(on: boolean): void {
    this.held = on;
    this.pull();
  }

  /** Keeps the downloads going, the ones that matter most first. Every tile that arrives calls it again, so a slow phone does not wait for its next picture. */
  pull(): void {
    const { want, index } = this;
    if (!want || !index || this.held) return;
    while (this.loading.size < AT_ONCE) {
      let best = -1;
      let least = Infinity;
      index.tiles.forEach((t, i) => {
        if (this.tiles[i] || this.loading.has(i)) return;
        const p = want(t);
        if (p < least) {
          least = p;
          best = i;
        }
      });
      if (best < 0) return;
      void this.fetchTile(best);
    }
  }

  get complete(): boolean {
    return !!this.index && this.loading.size === 0 && this.index.tiles.every((_, i) => this.tiles[i]);
  }

  private coming = new Map<number, Promise<void>>();

  fetchTile(i: number): Promise<void> {
    if (this.tiles[i]) return Promise.resolve();
    let job = this.coming.get(i);
    if (!job) {
      this.loading.add(i);
      job = this.crew
        .do<TileMesh>({ kind: 'tile', from: `${this.base}buildings/${this.index.tiles[i].key}.bin` })
        .then((data) => this.addTile(i, data))
        .finally(() => {
          this.loading.delete(i);
          this.coming.delete(i);
          this.pull();
        });
      this.coming.set(i, job);
    }
    return job;
  }

  private addTile(i: number, data: TileMesh): void {
    const info = this.index.tiles[i];
    // taken out here: a closure that mentions `data` would keep all of it
    const { low, high } = data;
    const tile: Tile = { info, data: { spots: data.spots, ids: data.ids }, meshes: [], born: this.uniforms.uTime.value };
    const size = this.index.tile;
    const middle = new Vector3(size / 2, size / 2, (high - low) / 2);
    const sphere = new Sphere(middle, Math.hypot(size * 0.75, size * 0.75, (high - low) / 2));
    const grown = () => (this.rise ? ease(Math.min((this.uniforms.uTime.value - tile.born) / this.rise, 1)) : 1);
    const add = (geometry: BufferGeometry, form: 0 | 1) => {
      geometry.boundingSphere = sphere;
      const mesh = new Mesh(geometry, this.houseMaterials[form]);
      mesh.userData.house = form;
      mesh.position.set(info.x, info.y, low);
      mesh.renderOrder = SCREEN_ORDER.house;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.onBeforeRender = (_r, _s, _c, _g, m) => {
        const used = m as RawShaderMaterial;
        used.uniforms.uTile?.value.set(i, grown());
        used.uniformsNeedUpdate = true;
      };
      this.scene.add(mesh);
      tile.meshes.push(mesh);
    };
    if (data.boxes.length) {
      const g = new InstancedBufferGeometry();
      const buffer = handOver(new InstancedInterleavedBuffer(data.boxes, BOX_SIZE));
      g.setIndex(this.boxIndex);
      g.setAttribute('aNear', new InterleavedBufferAttribute(buffer, 4, 0));
      g.setAttribute('aFar', new InterleavedBufferAttribute(buffer, 4, 4));
      g.setAttribute('aBody', new InterleavedBufferAttribute(buffer, 4, 8));
      g.setAttribute('aPaint', new InterleavedBufferAttribute(buffer, 4, 12));
      g.instanceCount = data.boxes.length / BOX_SIZE;
      add(g, 0);
    }
    if (data.walls.length) {
      const g = new BufferGeometry();
      const buffer = handOver(new InterleavedBuffer(data.walls, WALL_SIZE));
      g.setIndex(handOver(new BufferAttribute(data.wallIndex, 1)));
      g.setAttribute('aPoint', new InterleavedBufferAttribute(buffer, 4, 0));
      g.setAttribute('aBody', new InterleavedBufferAttribute(buffer, 4, 4));
      g.setAttribute('aPaint', new InterleavedBufferAttribute(buffer, 4, 8));
      add(g, 1);
    }
    this.tiles[i] = tile;
    this.built += data.inCity;
    this.painter.addTile(tile.meshes);
    // the plan of the whole map is worth repainting only now and then
    const done = this.tiles.reduce((n, t) => n + (t ? 1 : 0), 0);
    if (done === 40 || done === 140 || done === this.index.tiles.length) this.painter.whole();
    this.onChange();
  }

  /** Dresses the houses of a tile for somebody who walks past them, or undresses them again. */
  dress(t: Tile, near: boolean): void {
    for (const m of t.meshes) {
      const form = m.userData.house as 0 | 1;
      const material = near && this.nearHouses ? this.nearHouses[form] : this.houseMaterials[form];
      if (m.material === material) continue;
      m.material = material;
      if (form === 0) m.geometry.setIndex(near ? this.nearIndex : this.boxIndex);
    }
  }

  /** True while new tiles are still rising. */
  get growing(): boolean {
    return this.rise > 0 && this.tiles.some((t) => t && this.uniforms.uTime.value - t.born < this.rise);
  }

  house(tile: number, slot: number): House | null {
    const t = this.tiles[tile];
    if (!t || slot >= t.data.ids.length) return null;
    const [x, y, z, height, radius, info] = t.data.spots.subarray(slot * 6, slot * 6 + 6);
    const id = t.data.ids[slot];
    const mark = this.marks.find((m) => m.ids.includes(id));
    return mark ? { ...this.markHouse(mark), tile, slot } : { tile, slot, id, x, y, z, height, radius, source: info & 3 };
  }

  markHouse(mark: Mark): House {
    const { x, y, height, radius, ids } = mark;
    return { tile: -1, slot: -1, id: ids[0] ?? 0, x, y, z: this.height(x, y), height, radius, source: 0, mark };
  }

  /** Finds a building by its OSM id near a point (from a shared link). */
  async byId(id: number, x: number, y: number): Promise<House | null> {
    if (!id) return this.markHouse(YURT);
    const size = this.index.tile;
    const near = this.index.tiles
      .map((t, i) => ({ i, d: Math.hypot(Math.max(t.x - x, 0, x - t.x - size), Math.max(t.y - y, 0, y - t.y - size)) }))
      .filter((t) => t.d < 300)
      .sort((a, b) => a.d - b.d);
    for (const { i } of near) {
      await this.fetchTile(i);
      const slot = this.tiles[i]!.data.ids.indexOf(id);
      if (slot >= 0) return this.house(i, slot);
    }
    return null;
  }

  // ------------------------------------------------------------ ground and roads

  private addGround({ ground, mesh, light, shade }: Ground): void {
    this.ground = ground;
    const { size, west, south, step } = ground;
    const texture = new DataTexture(light, size, size, RGBAFormat, UnsignedByteType);
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    texture.onUpdate = forget;
    this.shade = new DataTexture(shade, size, size, RedFormat, UnsignedByteType);
    this.shade.minFilter = this.shade.magFilter = LinearFilter;
    this.shade.unpackAlignment = 1;
    this.shade.needsUpdate = true;
    this.shade.onUpdate = forget;
    const grid = { value: new Vector4(west, south, step, size) };
    this.pickMaterials[2].uniforms.uGrid = grid;
    const material = this.material(GROUND_VERTEX, GROUND_FRAGMENT, { uGrid: grid, uLight: { value: texture }, uShade: { value: this.shade } });
    // houses and trees are drawn before; what the ground does not lose to them is marked for the roads
    Object.assign(material, { stencilWrite: true, stencilFunc: AlwaysStencilFunc, stencilRef: 1, stencilZPass: ReplaceStencilOp });
    this.plant(ground, grid);
    const nodes = new BufferAttribute(mesh.vertices, 4);

    // one vertex buffer, 64 index buffers: only the blocks in view are drawn
    const BLOCKS = 8;
    const block = (size - 1) / BLOCKS;
    const lists: number[][] = Array.from({ length: BLOCKS * BLOCKS }, () => []);
    const at = (v: number, c: number) => mesh.vertices[4 * v + c];
    for (let i = 0; i < mesh.index.length; i += 3) {
      const [a, b, c] = [mesh.index[i], mesh.index[i + 1], mesh.index[i + 2]];
      const x = Math.min(Math.floor((at(a, 0) + at(b, 0) + at(c, 0)) / 3 / block), BLOCKS - 1);
      const y = Math.min(Math.floor((at(a, 1) + at(b, 1) + at(c, 1)) / 3 / block), BLOCKS - 1);
      lists[y * BLOCKS + x].push(a, b, c);
    }
    lists.forEach((list) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('aNode', nodes);
      geometry.setIndex(handOver(new Uint32BufferAttribute(list, 1)));
      const lo = new Vector3(Infinity, Infinity, Infinity);
      const hi = new Vector3(-Infinity, -Infinity, -Infinity);
      const p = new Vector3();
      for (const v of list) {
        p.set(west + at(v, 0) * step, south + at(v, 1) * step, at(v, 2) / 2);
        lo.min(p);
        hi.max(p);
      }
      geometry.boundingSphere = new Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2);
      const m = new Mesh(geometry, material);
      m.renderOrder = SCREEN_ORDER.ground;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      this.groundMeshes.push(m);
    });
  }

  /** One tree, drawn many times; where and whether it stands is decided in its vertex shader. */
  private plant(ground: GroundData, grid: { value: Vector4 }): void {
    const [reach, cell] = this.options.trees;
    if (!reach) return;
    const { size } = ground;
    const heights = new DataTexture(ground.z.slice(), size, size, RedFormat, FloatType);
    heights.minFilter = heights.magFilter = NearestFilter;
    heights.needsUpdate = true;
    heights.onUpdate = forget;
    const SIDES = 6;
    const ring: number[] = [];
    const index: number[] = [];
    const RINGS = 3;
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < SIDES; i++) ring.push((i + r / 2) / SIDES, r, 0);
    ring.push(0, RINGS, 0);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      for (let r = 0; r < RINGS - 1; r++) index.push(r * SIDES + i, r * SIDES + j, (r + 1) * SIDES + i, r * SIDES + j, (r + 1) * SIDES + j, (r + 1) * SIDES + i);
      index.push((RINGS - 1) * SIDES + i, (RINGS - 1) * SIDES + j, RINGS * SIDES);
    }
    const trunk = ring.length / 3;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) ring.push(i / 3, r, 1);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      index.push(trunk + i, trunk + j, trunk + 3 + j, trunk + i, trunk + 3 + j, trunk + 3 + i);
    }
    const g = new InstancedBufferGeometry();
    g.setAttribute('aRing', new BufferAttribute(Float32Array.from(ring), 3));
    g.setIndex(index);
    const row = Math.ceil((reach * 1.25) / cell);
    g.instanceCount = row * row;
    const field = { value: new Vector4(0, 0, cell, row) };
    this.trees = new Mesh(g, this.material(TREE_VERTEX, TREE_FRAGMENT, { uGrid: grid, uHeight: { value: heights }, uField: field }));
    this.trees.frustumCulled = false;
    this.trees.matrixAutoUpdate = false;
    this.trees.renderOrder = SCREEN_ORDER.house;
    this.scene.add(this.trees);
  }

  private addStrips(blocks: StripBlock[]): void {
    for (const b of blocks) {
      const g = new BufferGeometry();
      g.setAttribute('aPlace', handOver(new BufferAttribute(b.place, 2)));
      g.setAttribute('aRun', handOver(new BufferAttribute(b.run, 2)));
      g.setAttribute('aSide', handOver(new BufferAttribute(b.side, 4)));
      g.setIndex(handOver(new BufferAttribute(b.index, 1)));
      const [x0, y0, z0, x1, y1, z1] = b.box;
      g.boundingSphere = new Sphere(new Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 30);
      const m = new Mesh(g, b.air ? this.wires : this.stripMaterial);
      m.renderOrder = SCREEN_ORDER.road;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      this.painter.addStrips(g);
    }
  }

  // ------------------------------------------------------------ every frame

  /** Call before drawing. `pixels` = height of the picture in device pixels. */
  update(camera: PerspectiveCamera, time: number, pixels: number, focus: Vector3, reach: number): void {
    const u = this.uniforms;
    const clock = this.calm ? 0 : time;
    u.uTime.value = clock;
    u.uCloud.value.y = (clock * 0.00021) % 1;
    u.uCloud.value.z = (clock * 0.00008) % 1;
    u.uEye.value.copy(camera.position);
    u.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / pixels;
    u.uUnproject.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    // directions only: take the position out
    const e = u.uUnproject.value.elements;
    const p = camera.position;
    for (let c = 0; c < 4; c++) {
      e[4 * c] -= p.x * e[4 * c + 3];
      e[4 * c + 1] -= p.y * e[4 * c + 3];
      e[4 * c + 2] -= p.z * e[4 * c + 3];
    }
    const above = camera.position.z - this.height(camera.position.x, camera.position.y);
    u.uAbove.value = Math.max(above, 5);
    this.fall.step(time, camera, this.sky, this.walk);
    this.beam.visible = u.uDuck.value > 0;
    this.painter.near(focus, reach);
    if (this.trees) {
      const [far] = this.options.trees;
      // from high up they would be smaller than a pixel
      u.uReach.value = Math.sqrt(Math.max(far * far - above * above, 0));
      this.trees.visible = this.leafy && u.uReach.value > 60;
      const field = (this.trees.material as RawShaderMaterial).uniforms.uField.value as Vector4;
      const e = camera.matrixWorld.elements;
      const flat = Math.hypot(e[8], e[9]) || 1;
      // the grid lies in front of the eye and moves by whole cells
      const middle = field.w * field.z * 0.42;
      const at = (p: number, d: number) => Math.round((p - (d / flat) * middle) / field.z - field.w / 2);
      field.x = at(camera.position.x, e[8]);
      field.y = at(camera.position.y, e[9]);
    }
  }

  /** What is under a point of the screen (0..1 from the top left)? */
  pick(camera: PerspectiveCamera, x: number, y: number): House | null {
    const { width, height } = this.renderer.domElement;
    camera.setViewOffset(width, height, Math.floor(x * width), Math.floor(y * height), 1, 1);
    const kept = new Map<Mesh, Mesh['material']>();
    const hidden: Mesh[] = [];
    for (const child of this.scene.children) {
      const m = child as Mesh;
      const replacement = m.userData.house !== undefined ? this.pickMaterials[m.userData.house as 0 | 1] : this.groundMeshes.includes(m) ? this.pickMaterials[2] : (m.userData.pick as RawShaderMaterial | undefined) ?? null;
      if (replacement) {
        kept.set(m, m.material);
        m.material = replacement;
      } else if (m.visible) {
        m.visible = false;
        hidden.push(m);
      }
    }
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    const out = new Uint8Array(4);
    this.renderer.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, out);
    this.renderer.setRenderTarget(before);
    for (const [m, material] of kept) m.material = material;
    for (const m of hidden) m.visible = true;
    camera.clearViewOffset();
    // tile + 1 and slot, 16 bits each
    if (out[0] === 255) return this.markHouse(this.marks[out[3]]);
    const tile = out[0] * 256 + out[1] - 1;
    return tile < 0 ? null : this.house(tile, out[2] * 256 + out[3]);
  }
}

const PICK_FRAGMENT = /* glsl */ `
flat in vec4 vWho;
uniform vec2 uTile;
out vec4 fragColour;
void main() {
  float t = uTile.x + 1.0;
  fragColour = vec4(floor(t / 256.0), mod(t, 256.0), floor(vWho.w / 256.0), mod(vWho.w, 256.0)) / 255.0;
}
`;

const ease = (t: number) => 1 - (1 - t) ** 3;

/** After the upload the graphics card has its own copy, and a phone has better uses for 60 MB. */
function handOver<T extends BufferAttribute | InterleavedBuffer>(buffer: T): T {
  buffer.onUpload(() => {
    buffer.array = new Uint8Array(0);
  });
  return buffer;
}
const forget = (texture: Texture) => {
  (texture as DataTexture).image.data = null;
};

/**
 * Paints the plan of the city into two textures: green, built-up, water and street light.
 * One covers the whole map (32 m a texel), the other follows the camera and is much sharper.
 * The ground takes its colour from them, walls take the light of the street.
 */
class Painter {
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, -10, 10000);
  private all: WebGLRenderTarget;
  private close: WebGLRenderTarget;
  private strip: RawShaderMaterial;
  private land: RawShaderMaterial;
  private feet: [RawShaderMaterial, RawShaderMaterial];
  /** only for the sharp map: trees along the streets, and what must stay clear of them */
  private garden: [RawShaderMaterial, RawShaderMaterial, RawShaderMaterial, RawShaderMaterial];
  private fine: Mesh[] = [];
  private markFoot: (own: Record<string, { value: unknown }>) => RawShaderMaterial;
  private markBed: (own: Record<string, { value: unknown }>) => [RawShaderMaterial, RawShaderMaterial];
  private clearing: RawShaderMaterial;
  private box = new Vector4(0, 0, 0, 0);
  private stale = true;
  private shade = { value: new Vector2() };
  private renderer: WebGLRenderer;
  private city: City;

  constructor(renderer: WebGLRenderer, city: City) {
    this.renderer = renderer;
    this.city = city;
    const target = (size: number, mips: boolean) =>
      new WebGLRenderTarget(size, size, { samples: 4, depthBuffer: false, format: RGBAFormat, type: UnsignedByteType, minFilter: mips ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter, generateMipmaps: mips });
    this.all = target(2048, true);
    this.close = target(city.plan, false);
    const paint = (m: RawShaderMaterial) => Object.assign(m, { depthTest: false, depthWrite: false, side: DoubleSide, transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor });
    // light adds up where streets meet, everything else keeps the larger value
    this.strip = Object.assign(paint(city.material(STRIP_VERTEX, STRIP_FRAGMENT, {}, { MAP: '' })), { blendEquationAlpha: AddEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor });
    this.land = paint(new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: `precision highp float;${LAND_VERTEX}`, fragmentShader: LAND_FRAGMENT }));
    const foot = (vertex: string) => paint(city.material(vertex, FOOTPRINT_FRAGMENT, { uTile: { value: new Vector2(0, 1) }, uShade: this.shade }, { MAP: '' }));
    this.feet = [foot(BOX_VERTEX), foot(WALL_VERTEX)];
    // takes the green out of the red channel and leaves the rest alone
    const clear = (m: RawShaderMaterial) => Object.assign(paint(m), { blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: OneMinusSrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    const hole = (vertex: string) => clear(city.material(vertex, FOOTPRINT_FRAGMENT, { uTile: { value: new Vector2(0, 1) }, uShade: { value: new Vector2() } }, { MAP: '', HOLE: '' }));
    this.markFoot = (own) => paint(city.material(MARK_VERTEX, FOOTPRINT_FRAGMENT, { ...own, uShade: this.shade }, { MAP: '', SHADE: '' }));
    const straight = { value: new Vector2() };
    this.markBed = (own) => [
      clear(city.material(MARK_VERTEX, FOOTPRINT_FRAGMENT, { ...own, uShade: straight }, { MAP: '', HOLE: '' })),
      paint(city.material(MARK_VERTEX, FOOTPRINT_FRAGMENT, { ...own, uShade: straight }, { MAP: '' })),
    ];
    this.clearing = clear(new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: `precision highp float;${LAND_VERTEX}`, fragmentShader: `#define HOLE\n${FOOTPRINT_FRAGMENT}` }));
    this.garden = [paint(city.material(STRIP_VERTEX, STRIP_FRAGMENT, {}, { MAP: '', KERB: '' })), clear(city.material(STRIP_VERTEX, STRIP_FRAGMENT, {}, { MAP: '', BED: '' })), hole(BOX_VERTEX), hole(WALL_VERTEX)];
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(0, 0, 9000);
    this.camera.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
  }

  private add(geometry: BufferGeometry, material: RawShaderMaterial, order: number): Mesh {
    const m = new Mesh(geometry, material);
    m.renderOrder = order;
    m.matrixAutoUpdate = false;
    this.scene.add(m);
    this.stale = true;
    return m;
  }

  addStrips(geometry: BufferGeometry): void {
    this.add(geometry, this.strip, 2);
    this.fine.push(this.add(geometry, this.garden[0], 3), this.add(geometry, this.garden[1], 4));
  }

  addLand({ points, index }: { points: Float32Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer> }): void {
    const g = new BufferGeometry();
    g.setAttribute('aPoint', handOver(new BufferAttribute(points, 3)));
    g.setIndex(handOver(new BufferAttribute(index, 1)));
    g.boundingSphere = new Sphere(new Vector3(), 1e6);
    this.add(g, this.land, 1);
  }

  addTile(meshes: Mesh[]): void {
    for (const m of meshes) {
      const kind = (m.geometry as InstancedBufferGeometry).isInstancedBufferGeometry ? 0 : 1;
      const hole = this.add(m.geometry, this.garden[2 + kind], 5);
      this.fine.push(hole);
      for (const copy of [this.add(m.geometry, this.feet[kind], 0), hole]) {
        copy.matrix.copy(m.matrix);
        copy.matrixWorld.copy(m.matrix);
      }
    }
  }

  addMark(geometry: BufferGeometry, own: Record<string, { value: unknown }>, clear: number): void {
    this.add(geometry, this.markFoot(own), 0);
    if (clear > 120) {
      // a stadium in the woods: they may come close, but not onto the ice
      for (const m of this.markBed(own)) this.fine.push(this.add(geometry, m, 5));
      return;
    }
    // a clearing around it, otherwise the park hides the cathedral
    const { x, y } = own.uPlace.value as Vector4;
    const disc = new BufferGeometry();
    disc.setAttribute('aPoint', new BufferAttribute(Float32Array.from([[0, 0], ...Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * 2 * Math.PI) * clear, Math.sin((i / 24) * 2 * Math.PI) * clear])].flatMap(([dx, dy]) => [x + dx, y + dy, 9])), 3));
    disc.setIndex(Array.from({ length: 24 }, (_, i) => [0, i + 1, ((i + 1) % 24) + 1]).flat());
    disc.boundingSphere = new Sphere(new Vector3(x, y, 0), clear);
    this.fine.push(this.add(disc, this.clearing, 5));
  }

  private paint(target: WebGLRenderTarget, box: Vector4): void {
    const { key } = this.city;
    // a sun on the horizon would throw shadows across half the city
    const low = Math.max(key.z, 0.2);
    this.shade.value.set(-key.x / low, -key.y / low);
    const width = 1 / box.z;
    const c = this.camera;
    [c.left, c.right, c.bottom, c.top] = [box.x, box.x + width, box.y, box.y + width];
    c.updateProjectionMatrix();
    const pixel = this.city.uniforms.uPixel;
    const [was, wasTarget] = [pixel.value, this.renderer.getRenderTarget()];
    const [night, near] = [this.city.uniforms.uNear.value, this.city.uniforms.uMap.value];
    pixel.value = Math.max(42, (width / target.width) * 1.6); // how far a lamp reaches, metres
    this.city.uniforms.uNear.value = this.city.uniforms.uMap.value = null; // never read what is being painted
    for (const m of this.fine) m.visible = target === this.close;
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, c);
    this.renderer.setRenderTarget(wasTarget);
    pixel.value = was;
    this.city.uniforms.uNear.value = night;
    this.city.uniforms.uMap.value = near;
  }

  /** The whole map; called when new layers arrive. */
  whole(): void {
    const g = this.city.ground;
    const box = this.city.uniforms.uMapBox.value.set(g.west, g.south, 1 / ((g.size - 1) * g.step), 0);
    this.paint(this.all, box);
    this.city.uniforms.uMap.value = this.all.texture;
    this.stale = true;
  }

  spoil(): void {
    this.stale = true;
  }

  /** The surroundings of the camera; repainted when it has moved far enough. */
  near(focus: Vector3, reach: number): void {
    if (!this.city.ground) return;
    const width = 2 ** Math.ceil(Math.log2(Math.min(Math.max(reach * 2.6, 1500), 24000)));
    const [cx, cy] = [this.box.x + 0.5 / (this.box.z || 1), this.box.y + 0.5 / (this.box.z || 1)];
    const moved = Math.max(Math.abs(focus.x - cx), Math.abs(focus.y - cy));
    if (!this.stale && this.box.z === 1 / width && moved < width * 0.12) return;
    const texel = width / this.close.width;
    this.box.set(Math.round((focus.x - width / 2) / texel) * texel, Math.round((focus.y - width / 2) / texel) * texel, 1 / width, 0);
    this.paint(this.close, this.box);
    this.city.uniforms.uNear.value = this.close.texture;
    this.city.uniforms.uNearBox.value.copy(this.box);
    this.stale = false;
  }
}


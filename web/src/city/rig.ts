/**
 * The camera: a point on the ground, a distance, a heading and a tilt, moved by fingers,
 * mouse or keys. The ground under a finger stays under that finger.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { meant } from '../keys.ts';

export interface Pose {
  x: number;
  y: number;
  /** metres from the point on the ground to the eye */
  distance: number;
  /** degrees, clockwise from north */
  heading: number;
  /** degrees below the horizon, 90 = straight down */
  tilt: number;
}

const RAD = Math.PI / 180;
const LIMIT = { x: [-15000, 18000], y: [-14500, 19000], distance: [90, 30000], tilt: [3, 89] } as const;
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(Math.max(v, lo), hi);
const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

export class Rig {
  readonly camera = new PerspectiveCamera(42, 1, 10, 90000);
  pose: Pose = { x: 0, y: 0, distance: 5000, heading: 0, tilt: 14 };
  /** set on every touch, click or key */
  onInput = () => {};
  /** a short tap or click that is not the first half of a double one, in 0..1 of the canvas */
  onTap = (_x: number, _y: number) => {};
  /** hands and keys belong to somebody else: a walker */
  asleep = false;
  private speed = { x: 0, y: 0, heading: 0, tilt: 0, zoom: 0 };
  private flight: { from: Pose; to: Pose; start: number; seconds: number; left: number; path: (t: number) => { s: number; w: number }; done: () => void } | null = null;
  private tapping = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private keys = new Set<string>();
  private canvas: HTMLCanvasElement;
  private height: (x: number, y: number) => number;
  private z = 350;

  constructor(canvas: HTMLCanvasElement, height: (x: number, y: number) => number) {
    this.canvas = canvas;
    this.height = height;
    this.camera.up.set(0, 0, 1);
    this.listen();
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  get moving(): boolean {
    const s = this.speed;
    return this.flight !== null || this.pointers.size > 0 || this.keys.size > 0 || Math.abs(s.x) + Math.abs(s.y) > 0.5 || Math.abs(s.heading) + Math.abs(s.tilt) > 0.05 || Math.abs(s.zoom) > 0.002;
  }

  set(pose: Partial<Pose>): void {
    this.flight?.done();
    this.flight = null;
    this.halt();
    Object.assign(this.pose, pose);
    this.fit();
    this.place();
  }

  private halt(): void {
    this.speed = { x: 0, y: 0, heading: 0, tilt: 0, zoom: 0 };
  }

  /** Flies there over an arc: up, across, down (van Wijk and Nuij, 2003). Resolves when it arrives or is interrupted. `haste` = the part of the usual time. */
  fly(to: Pose, seconds?: number, haste = 1): Promise<void> {
    this.flight?.done();
    this.halt();
    const from = { ...this.pose };
    const u = Math.hypot(to.x - from.x, to.y - from.y);
    const { path, length } = zoomPath(from.distance, to.distance, u);
    return new Promise((done) => {
      const whole = seconds ?? haste * Math.min(Math.max(1.1 + length * 0.75, 1.4), 5);
      this.flight = { from, to, start: -1, seconds: whole, left: whole, path, done };
    });
  }

  /** Seconds until a flight arrives. */
  get left(): number {
    return this.flight?.left ?? 0;
  }

  /** Moves everything on by `dt` seconds and puts the camera in place. */
  step(now: number, dt: number): void {
    const p = this.pose;
    if (this.flight) {
      const f = this.flight;
      if (f.start < 0) f.start = now;
      const t = Math.min((now - f.start) / f.seconds, 1);
      f.left = f.seconds * (1 - t);
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const { s, w } = f.path(e);
      p.x = f.from.x + (f.to.x - f.from.x) * s;
      p.y = f.from.y + (f.to.y - f.from.y) * s;
      p.distance = w;
      p.heading = f.from.heading + turn(f.from.heading, f.to.heading) * e;
      p.tilt = f.from.tilt + (f.to.tilt - f.from.tilt) * e;
      if (t >= 1) {
        this.flight = null;
        f.done();
      }
    } else {
      this.steer(dt);
      const s = this.speed;
      if (!this.pointers.size) {
        p.x += s.x * dt;
        p.y += s.y * dt;
        p.heading += s.heading * dt;
        p.tilt += s.tilt * dt;
        p.distance *= Math.exp(s.zoom * dt);
        const drag = Math.exp(-dt * 4.2);
        for (const k of ['x', 'y', 'heading', 'tilt', 'zoom'] as const) s[k] *= drag;
      }
    }
    this.fit();
    this.place(dt);
  }

  /** Exactly this view over ground of this height, for a camera that is led from outside. */
  look(pose: Pose, z: number): void {
    Object.assign(this.pose, pose);
    this.z = z;
    this.aim();
  }

  private fit(): void {
    const p = this.pose;
    p.x = clamp(p.x, LIMIT.x);
    p.y = clamp(p.y, LIMIT.y);
    p.distance = clamp(p.distance, LIMIT.distance);
    p.tilt = clamp(p.tilt, LIMIT.tilt);
    p.heading = ((p.heading % 360) + 360) % 360;
  }

  private place(dt = 1): void {
    const ground = this.height(this.pose.x, this.pose.y);
    // the point the camera turns around follows the ground softly
    this.z += (ground - this.z) * (1 - Math.exp(-dt * 6));
    if (Math.abs(ground - this.z) > 400) this.z = ground;
    this.aim();
  }

  private aim(): void {
    const { x, y, distance, heading, tilt } = this.pose;
    const [h, t] = [heading * RAD, tilt * RAD];
    const c = this.camera;
    c.position.set(x - Math.sin(h) * Math.cos(t) * distance, y - Math.cos(h) * Math.cos(t) * distance, this.z + Math.sin(t) * distance);
    // never inside a hill
    const clear = this.height(c.position.x, c.position.y) + Math.min(30 + distance * 0.004, 90);
    const low = c.position.z < clear;
    if (low) c.position.z = clear;
    c.lookAt(x, y, this.z + (low ? 20 : 0));
    const above = Math.max(c.position.z - this.height(c.position.x, c.position.y), 20);
    c.near = Math.min(Math.max(above * 0.12, 1.5), 250);
    c.far = 95000;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  resize(aspect: number): void {
    // a phone held upright sees less to the sides, so it gets a wider lens
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 50 : 42;
    this.camera.updateProjectionMatrix();
  }

  /** The point of the ground under a point of the screen (0..1), on the plane of the current centre. */
  ground(sx: number, sy: number, z = this.z): Vector3 {
    const c = this.camera;
    const d = new Vector3(sx * 2 - 1, 1 - sy * 2, 0.5).unproject(c).sub(c.position).normalize();
    // near the horizon a pixel means kilometres; the ray is bent down so that a drag stays sane
    const steep = Math.max(-d.z, 0.055);
    const t = Math.min((c.position.z - z) / steep, this.pose.distance * 4);
    return c.position.clone().add(new Vector3(d.x, d.y, -steep).multiplyScalar(t));
  }

  private zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.ground(sx, sy);
    this.pose.distance = clamp(this.pose.distance * factor, LIMIT.distance);
    this.place(0);
    const after = this.ground(sx, sy);
    this.pose.x += before.x - after.x;
    this.pose.y += before.y - after.y;
    this.fit();
    this.place(0);
  }

  private steer(dt: number): void {
    const k = this.keys;
    if (!k.size) return;
    const p = this.pose;
    const s = this.speed;
    const [sin, cos] = [Math.sin(p.heading * RAD), Math.cos(p.heading * RAD)];
    const go = (forward: number, right: number) => {
      const v = p.distance * 3.2 * dt;
      s.x += (sin * forward + cos * right) * v;
      s.y += (cos * forward - sin * right) * v;
    };
    if (k.has('ArrowUp')) go(1, 0);
    if (k.has('ArrowDown')) go(-1, 0);
    if (k.has('ArrowLeft')) go(0, -1);
    if (k.has('ArrowRight')) go(0, 1);
    if (k.has('KeyQ')) s.heading -= 260 * dt;
    if (k.has('KeyE')) s.heading += 260 * dt;
    if (k.has('KeyR')) s.tilt += 160 * dt;
    if (k.has('KeyF')) s.tilt -= 160 * dt;
    if (k.has('Equal') || k.has('NumpadAdd')) s.zoom -= 6 * dt;
    if (k.has('Minus') || k.has('NumpadSubtract')) s.zoom += 6 * dt;
  }

  private listen(): void {
    const { canvas } = this;
    const at = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    let grabbed: Vector3 | null = null;
    let orbit = false;
    let mode: 'none' | 'zoom' | 'tilt' = 'none';
    let begun: { a: Point; b: Point } | null = null;
    let tap: { x: number; y: number; time: number; moved: boolean } | null = null;
    let last = { x: 0, y: 0, time: 0 };
    let slide: { x: number; y: number; time: number }[] = [];
    let ride: { y: number } | null = null;
    type Point = { x: number; y: number };
    const wide = () => canvas.clientWidth / canvas.clientHeight;
    const two = () => [...this.pointers.values()].slice(0, 2) as [Point, Point];

    const start = (e: PointerEvent) => {
      if (this.asleep) return;
      const p = at(e);
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      clearTimeout(this.tapping);
      this.flight?.done();
      this.flight = null;
      this.halt();
      this.onInput();
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 1) {
        orbit = e.button === 2 || e.button === 1 || e.ctrlKey || e.shiftKey;
        tap = { ...p, time: e.timeStamp, moved: false };
        // the second touch of a double tap, held and moved, zooms with one finger
        ride = e.pointerType === 'touch' && e.timeStamp - last.time < 300 && Math.hypot(p.x - last.x, p.y - last.y) < 0.08 ? { y: p.y } : null;
        grabbed = orbit || ride ? null : this.ground(p.x, p.y);
        slide = [{ x: this.pose.x, y: this.pose.y, time: e.timeStamp }];
      } else {
        tap = null;
        ride = null;
        mode = 'none';
        const [a, b] = two();
        begun = { a: { ...a }, b: { ...b } };
      }
    };

    const move = (e: PointerEvent) => {
      const was = this.pointers.get(e.pointerId);
      if (!was) return;
      const p = at(e);
      const [dx, dy] = [p.x - was.x, p.y - was.y];
      if (tap && Math.hypot((p.x - tap.x) * wide(), p.y - tap.y) > 0.012) tap.moved = true;
      if (this.pointers.size === 1) {
        this.pointers.set(e.pointerId, p);
        if (tap && !tap.moved) return;
        if (orbit) {
          this.pose.heading += dx * wide() * 95;
          this.pose.tilt += dy * 75;
        } else if (ride) {
          this.zoomAt(last.x, last.y, Math.exp((ride.y - p.y) * 3.2));
          ride.y = p.y;
        } else if (grabbed) {
          const now = this.ground(p.x, p.y);
          this.pose.x += grabbed.x - now.x;
          this.pose.y += grabbed.y - now.y;
          slide.push({ x: this.pose.x, y: this.pose.y, time: e.timeStamp });
          if (slide.length > 6) slide.shift();
        }
        this.fit();
        this.place(0);
        return;
      }
      const [a0, b0] = two();
      this.pointers.set(e.pointerId, p);
      const [a1, b1] = two();
      if (!begun) return;
      const k = wide();
      if (mode === 'none') {
        const [ax, ay, bx, by] = [(a1.x - begun.a.x) * k, a1.y - begun.a.y, (b1.x - begun.b.x) * k, b1.y - begun.b.y];
        if (Math.hypot(ax, ay) + Math.hypot(bx, by) < 0.03) return;
        // both fingers up or both down: tilt; anything else: zoom and turn
        mode = ay * by > 0 && Math.abs(ay + by) > 1.6 * Math.abs(ax + bx) && Math.abs(ay - by) < 0.7 * Math.abs(ay + by) ? 'tilt' : 'zoom';
      }
      const gap = (a: Point, b: Point) => Math.hypot((a.x - b.x) * k, a.y - b.y);
      const angle = (a: Point, b: Point) => Math.atan2(a.y - b.y, (a.x - b.x) * k) / RAD;
      if (mode === 'tilt') this.pose.tilt -= ((a1.y + b1.y - a0.y - b0.y) / 2) * -85;
      else {
        const [mx0, my0] = [(a0.x + b0.x) / 2, (a0.y + b0.y) / 2];
        const [mx1, my1] = [(a1.x + b1.x) / 2, (a1.y + b1.y) / 2];
        const held = this.ground(mx0, my0);
        this.pose.distance = clamp((this.pose.distance * gap(a0, b0)) / Math.max(gap(a1, b1), 0.02), LIMIT.distance);
        this.pose.heading -= turn(angle(a0, b0), angle(a1, b1));
        this.place(0);
        const now = this.ground(mx1, my1);
        this.pose.x += held.x - now.x;
        this.pose.y += held.y - now.y;
      }
      this.fit();
      this.place(0);
    };

    const end = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.pointers.size === 1) {
        // one finger stays: go on dragging from where it is
        const [p] = [...this.pointers.values()];
        grabbed = this.ground(p.x, p.y);
        orbit = false;
        slide = [];
        return;
      }
      if (this.pointers.size) return;
      const p = at(e);
      if (tap && !tap.moved && e.timeStamp - tap.time < 350 && e.type === 'pointerup') {
        if (e.timeStamp - last.time < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 0.08) {
          last.time = 0;
          const g = this.ground(p.x, p.y);
          const d = this.pose.distance;
          void this.fly({ ...this.pose, x: this.pose.x + (g.x - this.pose.x) * 0.55, y: this.pose.y + (g.y - this.pose.y) * 0.55, distance: Math.max(d * 0.45, 90) }, 0.55);
        } else {
          last = { ...p, time: e.timeStamp };
          if (!orbit) this.tapping = window.setTimeout(() => this.onTap(p.x, p.y), 250);
        }
      } else if (slide.length > 2 && !orbit) {
        // let go in motion: the map glides on
        const [a, b] = [slide[0], slide[slide.length - 1]];
        const dt = (b.time - a.time) / 1000;
        if (dt > 0.008 && e.timeStamp - b.time < 60) {
          const most = this.pose.distance * 2.5;
          const v = Math.hypot(b.x - a.x, b.y - a.y) / dt;
          const cut = Math.min(1, most / (v || 1));
          this.speed.x = ((b.x - a.x) / dt) * cut;
          this.speed.y = ((b.y - a.y) / dt) * cut;
        }
      }
      grabbed = null;
      ride = null;
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.asleep) return;
        this.flight?.done();
        this.flight = null;
        this.onInput();
        const p = at(e);
        const lines = e.deltaMode === 1 ? 18 : 1;
        const d = Math.min(Math.max(e.deltaY * lines, -120), 120);
        this.zoomAt(p.x, p.y, Math.exp(d * (e.ctrlKey ? 0.011 : 0.0021)));
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      if (this.asleep || !meant(e, canvas)) return;
      if (/^(Arrow(Up|Down|Left|Right)|Key[QERF]|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) {
        e.preventDefault();
        this.flight?.done();
        this.flight = null;
        this.keys.add(e.code);
        this.onInput();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
}

/** The optimal zoom-and-pan path between two views `u` metres apart; w is the width of the view. */
export function zoomPath(w0: number, w1: number, u: number): { path: (t: number) => { s: number; w: number }; length: number } {
  const rho = 1.25;
  if (u < 1) {
    const length = Math.abs(Math.log(w1 / w0)) / rho;
    return { length, path: (t) => ({ s: t, w: w0 * (w1 / w0) ** t }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + rho ** 4 * u * u) / (2 * w0 * rho * rho * u);
  const b1 = (w1 * w1 - w0 * w0 - rho ** 4 * u * u) / (2 * w1 * rho * rho * u);
  const r0 = Math.log(-b0 + Math.sqrt(b0 * b0 + 1));
  const r1 = Math.log(-b1 + Math.sqrt(b1 * b1 + 1));
  const length = (r1 - r0) / rho;
  return {
    length,
    path: (t) => {
      const s = t * length;
      const along = (w0 / (rho * rho)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { s: Math.min(Math.max(along / u, 0), 1), w: (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0) };
    },
  };
}

/** How people and dogs move and what they are made of. A person is worked out bone by bone from how far they have walked. */
import { ANKLE, BONE, ELBOW, HAND, HEEL, HIP, KNEE, NECK, SHOULDER, SLOT, type Slot } from './folk-body.ts';
import { CHAPAN, COMPLEXION, HOLES, KAMZOL, PAINT } from './folk-guests.ts';
import { STREET } from './glsl.ts';
import { LAID, LAMPWARD } from './vehicle-ground.ts';

const n = (v: number) => v.toFixed(4);
const list = (name: string, all: readonly (readonly number[])[]) => `const vec3 ${name}[${all.length}] = vec3[${all.length}](${all.map((c) => `vec3(${c.map(n).join(', ')})`).join(', ')});`;
/** What the guests are painted with, by slot, and their skin, one by one. */
const COLOURS = [list('PAINT', Array.from({ length: Math.max(...Object.values(SLOT)) + 1 }, (_, i) => PAINT[Object.keys(SLOT)[i] as Slot] ?? [0.5, 0.5, 0.5])), list('COMPLEXION', COMPLEXION)].join('\n');
/** Metres of a whole cycle of two steps for somebody 1.72 m tall, walking and running; a dog of half a metre. */
export const STRIDE = [1.34, 2.3, 0.66] as const;

/** The walk of one leg: shared by those who walk and by their shadows. */
const GAIT = /* glsl */ `
const float TAU = 6.2831853;
vec2 spin(vec2 v, float a) { float s = sin(a), c = cos(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
/**
 * The ankle before and above the ground under the hips and how far the toes point up. While it
 * carries the foot goes back as fast as the body goes on, so it does not slide.
 */
vec3 footAt(float t, float run, float old) {
  float duty = mix(0.62, 0.36, run), c = mix(-0.055, -0.025, run), stride = mix(${n(STRIDE[0])} * (1.0 - 0.25 * old), ${n(STRIDE[1])}, run), down = 0.91 * (1.0 - 0.4 * old) + 0.17 * run;
  float y, z = 0.0, pitch;
  if (t < duty) {
    y = stride * (duty * 0.5 - t) + c;
    pitch = 0.35 * (1.0 - smoothstep(0.0, 0.09, t)) * (1.0 - run) - down * pow(max(smoothstep(duty * 0.5, duty, t), 1e-4), 1.3);
  } else {
    float u = (t - duty) / (1.0 - duty), a = stride * duty * 0.5, m = -(1.0 - duty) / duty, s = sin(3.1415927 * u);
    y = -a + 2.0 * a * (3.0 * u * u - 2.0 * u * u * u + m * (2.0 * u * u * u - 3.0 * u * u + u)) + c;
    z = (0.045 + 0.16 * run) * s * s;
    pitch = 0.35 * smoothstep(0.55, 1.0, u) * (1.0 - run) - down * (1.0 - smoothstep(0.0, 0.55, u));
  }
  // it rolls over the heel first, over the ball at the end
  float pivot = pitch > 0.0 ? -0.06 : 0.13;
  return vec3(vec2(y + pivot, z) + spin(vec2(-pivot, ${n(ANKLE)}), pitch), pitch);
}
/** Forwards and backwards of an arm; it goes with the other leg. */
float swing(float t) { return -cos(TAU * (t - 0.02)); }
`;

export const FOLK_VERTEX = /* glsl */ `
in vec3 aPlace;
in vec4 aFace;            // normal, slot
in vec4 aBone;            // two bones, how much of the second one, light in the hollows
in vec2 aRun;
in vec4 aSpot;            // x, y, z from the anchor, turned clockwise from north
in vec4 aGait;            // place in the cycle 0..1, metres a second, size (less than nothing: sits), dice
in vec4 aInk;             // colours: above, below, hair, hat or bag
in vec4 aKind;            // woman 0..1, girth, what the arms do (four digits: left and right of somebody who stands, left and right of somebody who walks), old 0..1; a dog: 1 = on a leash
// a guest (GUEST is defined): aInk = who it is, how far it stoops, how far it holds the head down, how far the arms are off the body; aKind.x = how deep it goes into the knees, metres
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vPos;
out vec3 vNormal;
out vec3 vTone;
out vec4 vRun;            // place in the pattern, light in the hollows, height over the feet
out vec3 vRest;           // place on somebody who stands still
flat out int vSlot;
flat out vec4 vWho;       // dice, woman (or which guest), what the right arm does, old
#ifdef GUEST
${COLOURS}
#endif
${GAIT}
const float L1 = ${n(HIP - KNEE)}, L2 = ${n(KNEE - ANKLE)};
float phase, speed, dice, go, run, old, sits, hips;
struct Leg { vec2 hip, knee, ankle; float thigh, shin, foot; };
Leg legOf(float side) {
  float t = fract(phase + (side > 0.0 ? 0.5 : 0.0));
  vec3 rest = sits > 0.5 ? vec3(0.41 + side * (dice - 0.5) * 0.16, ${n(ANKLE)}, 0.0) : vec3(side * (dice - 0.5) * 0.07, ${n(ANKLE)}, 0.0);
  vec3 f = mix(rest, footAt(t, run, old), go);
  Leg l;
  l.hip = vec2(0.028 * cos(TAU * (t - 0.02)) * go, hips);
  vec2 d = f.xy - l.hip;
  float far = max(length(d), 0.05), len = min(far, L1 + L2 - 0.003);
  l.thigh = atan(d.x, -d.y) + acos(clamp((L1 * L1 + len * len - L2 * L2) / (2.0 * L1 * len), -1.0, 1.0));
  l.knee = l.hip + L1 * vec2(sin(l.thigh), -cos(l.thigh));
  vec2 e = l.hip + d / far * len - l.knee;
  l.shin = atan(e.x, -e.y);
  l.ankle = l.knee + L2 * vec2(sin(l.shin), -cos(l.shin));
  l.foot = f.z;
  return l;
}
float lean, sway, yaw, twist = 0.0;
/** How far somebody stoops, holds the head down and keeps the arms off the body: ordinary people do none of it. */
#ifdef GUEST
#define STOOP aInk.yzw
#else
#define STOOP vec3(0.0)
#endif
/** What an arm does, walking or not: see ARMS in folk.ts. */
int does(bool walking, float side) {
  int code = int(aKind.z + 0.5) / (walking ? 1 : 100);
  return (side > 0.0 ? code : code / 10) % 10;
}
/** Things hang from the right hand. Whoever leads a rope with it has a coat over the left arm. */
#ifdef GUEST
#define HOLDS (does(true, 1.0) == 9 ? -1.0 : 1.0)
#else
#define HOLDS 1.0
#endif
vec3 pelvis(vec3 v) { v.xy = spin(v.xy, -0.75 * yaw); return v + vec3(sway, 0.0, hips - ${n(HIP)}); }
vec3 chest(vec3 v) {
  v.yz = spin(v.yz - vec2(0.0, 1.0), -lean) + vec2(0.0, 1.0);
  v.xy = spin(v.xy, yaw);
  return v + vec3(sway * 0.4, 0.0, hips - ${n(HIP)});
}
/** How far an arm is lifted, how the elbow is bent, how the forearm points to the middle. */
vec3 armOf(int what, float way) {
  if (what == 1) return vec3(0.42, 1.95 + 0.03 * sin(uTime * 1.3 + dice * 9.0), 0.52);
  if (what == 2) return vec3(0.30, 1.75, 0.10);
  if (what == 3) return vec3(-0.40 + 0.05 * way, 1.02, 0.24);
  if (what == 4) return vec3(0.10 * way, 0.06, 0.0);
  if (what == 5) return vec3(0.16, 1.36, 1.05);
  if (what == 6) return vec3(0.36, 0.42, 0.05);
  if (what == 7) return vec3(0.10, 0.12, 0.0);
  if (what == 8) return vec3(0.12, 1.30, 0.04);
  if (what == 9) return vec3(-0.58 + 0.06 * way, 0.16, 0.06);
  if (sits > 0.5) {
    // the wrists lie on the thighs, the elbows find their place
    Leg l = legOf(1.0);
    float upper = ${n(SHOULDER[2] - ELBOW[2])}, fore = ${n(ELBOW[2] - HAND.wrist)};
    vec2 d = mix(l.hip, l.knee, 0.50 + 0.95 * lean) + vec2(cos(l.thigh), sin(l.thigh)) * 0.118 - chest(vec3(0.0, 0.0, ${n(SHOULDER[2])})).yz;
    float far = clamp(length(d), 0.1, upper + fore - 0.004), lift = atan(d.x, -d.y) - acos(clamp((upper * upper + far * far - fore * fore) / (2.0 * upper * far), -1.0, 1.0));
    vec2 e = d - upper * vec2(sin(lift), -cos(lift));
    return vec3(lift, atan(e.x, -e.y) - lift, 0.30 + 0.25 * fract(dice * 5.3));
  }
  return vec3((0.33 + 0.10 * fract(dice * 7.3) + 0.25 * run) * way + 0.03, 0.14 + 0.24 * max(way, 0.0) + 1.3 * run, 0.12 + 0.3 * run);
}
/** A hand: how far the palm is turned to the back, how the wrist gives way, how much every joint of the fingers is closed. */
vec3 gripOf(int what) {
  if (what == 1) return vec3(-1.15, 0.0, 0.25);
  if (what == 2 || what == 4) return vec3(0.0, 0.0, 1.5);
  if (what == 5) return vec3(0.35, 0.0, 0.2);
  if (what == 6) return vec3(0.9, 0.0, 1.45);
  if (what == 7) return vec3(-1.45, 0.0, 0.05);
  if (what == 8) return vec3(-0.55, 0.0, 0.55);
  if (what == 9) return vec3(0.4, 0.0, 1.5);
  if (sits > 0.5) return vec3(1.45, 0.42, 0.13);
  return vec3(0.5, 0.0, 0.34 + 0.2 * fract(dice * 3.7) + 0.6 * run);
}
vec3 tone(float ink) {
  vec3 c = vec3(floor(ink / 65536.0), mod(floor(ink / 256.0), 256.0), mod(ink, 256.0)) / 255.0;
  return c * c;
}

/** Turns a point and a direction of one bone. */
void move(int bone, float side, inout vec3 p, inout vec3 f) {
#ifdef GUEST
  // fur between the legs hangs over the middle and still goes with its own leg: of a pair the left one comes first
  if (bone >= ${BONE.arm} && bone < ${BONE.skirt}) side = bone % 2 == 0 ? 1.0 : -1.0;
#endif
  if (bone == ${BONE.hips}) {
    p = pelvis(p);
    f.xy = spin(f.xy, -0.75 * yaw);
  } else if (bone == ${BONE.chest}) {
    p = chest(p);
    f.yz = spin(f.yz, -lean);
    f.xy = spin(f.xy, yaw);
  } else if (bone == ${BONE.head}) {
    // whoever looks at a phone looks down; whoever waits looks about
    float idle = 1.0 - go, about = sin(uTime * 0.31 + dice * 50.0) + sin(uTime * 0.53 + dice * 90.0), reads = mix(does(false, 1.0) == 1 ? 1.0 : 0.0, does(true, 1.0) == 1 ? 1.0 : 0.0, go);
    float nod = mix(0.02 + 0.05 * sin(uTime * 0.7 + dice * 70.0) * idle, -0.42, reads) + 0.5 * lean * old - 0.12 * old - STOOP.y, turn = (1.0 - reads) * clamp(about, -1.2, 1.2) * mix(0.10, 0.52, idle);
    vec3 neck = vec3(0.0, -0.008, ${n(NECK)}), q = p - neck;
    q.yz = spin(q.yz, nod);
    q.xy = spin(q.xy, turn);
    p = chest(neck) + q;
    f.yz = spin(f.yz, nod);
    f.xy = spin(f.xy, turn);
  } else if (bone < ${BONE.thigh} || bone == ${BONE.hang}) {
    if (bone == ${BONE.hang}) side = HOLDS;
    float way = swing(fract(phase + (side > 0.0 ? 0.5 : 0.0))) * go;
    vec3 a = mix(armOf(does(false, side), way), armOf(does(true, side), way), go);
    float more = side * ((aKind.y - 1.0) * 0.13 - aKind.x * 0.020);
    vec3 s = vec3(side * ${n(SHOULDER[0])} + more, ${n(SHOULDER[1])}, ${n(SHOULDER[2])}), e = vec3(side * ${n(ELBOW[0])} + more, ${n(ELBOW[1])}, ${n(ELBOW[2])});
    vec3 hand = vec3(side * ${n(HAND.grip[0])} + more, ${n(HAND.grip[1])}, ${n(HAND.grip[2])}), q = bone == ${BONE.hang} ? hand - e : p - e;
    bool below = bone == ${BONE.hand} || bone == ${BONE.hand + 1} || bone == ${BONE.hang};
#ifdef GUEST
    // who waves lifts the arm sideways and bends it up
    float waves = mix(does(false, side) == 7 ? 1.0 : 0.0, does(true, side) == 7 ? 1.0 : 0.0, go);
    vec2 aside = side * vec2(STOOP.z + 1.50 * waves, (0.92 + 0.34 * sin(uTime * 5.0)) * waves);
#endif
    if (below) {
      // the forearm turns with the hand
      float t = bone == ${BONE.hang} ? side * twist : side * twist * smoothstep(1.12, 0.92, p.z);
      vec2 axis = vec2(side * ${n(HAND.x - ELBOW[0])}, 0.024) * clamp((${n(ELBOW[2])} - p.z) / 0.25, 0.0, 1.0);
      q.xy = axis + spin(q.xy - axis, t);
      if (bone != ${BONE.hang}) f.xy = spin(f.xy, t);
      q.yz = spin(q.yz, a.y);
      q.xy = spin(q.xy, side * a.z);
      f.yz = bone == ${BONE.hang} ? f.yz : spin(f.yz, a.y);
      f.xy = bone == ${BONE.hang} ? f.xy : spin(f.xy, side * a.z);
#ifdef GUEST
      q.xz = spin(q.xz, aside.y);
      if (bone != ${BONE.hang}) f.xz = spin(f.xz, aside.y);
#endif
      q += e - s;
    } else q = p - s;
    q.yz = spin(q.yz, a.x);
    if (bone != ${BONE.hang}) f.yz = spin(f.yz, a.x);
#ifdef GUEST
    q.xz = spin(q.xz, aside.x);
    if (bone != ${BONE.hang}) f.xz = spin(f.xz, aside.x);
    if (bone == ${BONE.hang} && does(true, 1.0) == 8) {
      // in both hands: it lies between them and goes with the shoulders
      p = chest(vec3(0.0, s.yz)) + vec3(spin(p.xy - vec2(0.0, hand.y), yaw) + vec2(0.0, q.y), q.z + p.z - hand.z);
      f.xy = spin(f.xy, yaw);
      return;
    }
#endif
    q = chest(s) + q;
#ifdef GUEST
    // what hangs there swings with the leg next to it
    if (bone == ${BONE.hang}) p.y += 0.09 * max(hand.z - p.z, 0.0) * cos(TAU * phase) * go;
#endif
    p = bone == ${BONE.hang} ? q + p - hand : q;
  } else if (bone < ${BONE.skirt}) {
    Leg l = legOf(side);
    float out_ = sway + (sits > 0.5 ? side * 0.03 : -side * 0.012 * go);
    if (bone < ${BONE.shin}) {
      p.yz = l.hip + spin(p.yz - vec2(0.0, ${n(HIP)}), l.thigh);
      f.yz = spin(f.yz, l.thigh);
    } else if (bone < ${BONE.foot}) {
      p.yz = l.knee + spin(p.yz - vec2(0.0, ${n(KNEE)}), l.shin);
      f.yz = spin(f.yz, l.shin);
    } else {
      // toes stay on the ground when the heel has left it
      float a = p.y > 0.11 && l.foot < 0.0 ? l.foot * 0.3 : l.foot;
      vec2 ball = l.ankle + spin(vec2(0.11, -${n(ANKLE)}), l.foot);
      p.yz = p.y > 0.11 ? ball + spin(p.yz - vec2(0.11, 0.0), a) : l.ankle + spin(p.yz - vec2(0.0, ${n(ANKLE)}), l.foot);
      f.yz = spin(f.yz, a);
    }
    p.x += out_;
  } else {
    // cloth that hangs around both legs: the one before pushes it forwards, the one behind back
    Leg a = legOf(-1.0), b = legOf(1.0);
    if (sits > 0.5) {
      // over the lap to the knees and down from there; behind it lies on the seat
      float l = ${n(HIP)} - p.z, bent = mix(a.thigh, a.shin, smoothstep(L1 - 0.03, L1 + 0.09, l));
      vec2 way = a.hip + min(l, L1) * vec2(sin(a.thigh), -cos(a.thigh)) + max(l - L1, 0.0) * vec2(sin(a.shin), -cos(a.shin));
      // it is as thick as what it lies on, and hangs through between the legs
      float thin = smoothstep(0.14, 0.40, l), over = mix(0.108, 0.076, thin) + 0.014 * smoothstep(0.10, 0.0, abs(l - L1 - 0.03)) - 0.030 * thin * smoothstep(0.07, 0.0, abs(p.x));
      p.yz = way + vec2(cos(bent), sin(bent)) * clamp(p.y, -mix(0.070, 0.025, thin), over);
      p.x = side * min(abs(p.x) * 1.05, mix(0.225, 0.192, thin));
      f.yz = spin(f.yz, bent);
    } else {
      float low = clamp((p.z - ${n(ANKLE)}) / L2, 0.0, 1.0), high = clamp((p.z - ${n(KNEE)}) / L1, 0.0, 1.0);
      float left = high > 0.0 ? mix(a.knee.x, a.hip.x, high) : mix(a.ankle.x, a.knee.x, low), right = high > 0.0 ? mix(b.knee.x, b.hip.x, high) : mix(b.ankle.x, b.knee.x, low);
      float own = mix(left, right, smoothstep(-0.15, 0.15, p.x)), front = smoothstep(-0.5, 0.5, f.y);
      p.y += mix(mix(own, min(left, right), 0.45), mix(own, max(left, right), 0.45), front) * 0.82 + 0.02 * sin(TAU * phase * 2.0 + p.x * 9.0) * go * (1.0 - high);
      p.z += hips - ${n(HIP)};
      p.x += sway;
    }
  }
}

void main() {
  phase = aGait.x; speed = aGait.y; dice = aGait.w; old = aKind.w;
  sits = step(aGait.z, 0.0);
  float size = abs(aGait.z);
  go = smoothstep(0.05, 0.6, speed) * (1.0 - sits);
  run = smoothstep(1.9, 2.8, speed / max(sqrt(size), 0.5));
  vec3 p = aPlace, f = aFace.xyz / 127.0;
  int slot = int(aFace.w + 0.5), bone = int(aBone.x + 0.5), other = int(aBone.y + 0.5);
  float weight = aBone.z / 255.0, side = p.x < 0.0 ? -1.0 : 1.0;
  vRest = p;
  vRun = vec4(aRun, aBone.w / 255.0, 0.0);
  if (bone < ${BONE.trunk}) {
    if (bone == ${BONE.hand} || bone == ${BONE.hand + 1} || bone == ${BONE.hang}) {
      float at = bone == ${BONE.hang} ? HOLDS : side;
      int waits = does(false, at), walks = does(true, at);
      vec3 grip = mix(gripOf(waits), gripOf(walks), go);
      twist = grip.x;
      if (slot == ${SLOT.skin} && p.z < 0.89) {
        if ((go > 0.5 ? walks : waits) == 3) p = vec3(side * 0.236, 0.022, 0.885); // it is in the pocket
        else {
          vec3 turn = side * vec3(-grip.z * clamp((${n(HAND.knuckle)} - p.z) / 0.09, 0.0, 1.0), -grip.z * clamp((0.86 - p.z) / 0.09, 0.0, 1.0), grip.y);
          vec2 tip = vec2(side * 0.231, ${n(HAND.joint)}), knuckle = vec2(side * 0.231, ${n(HAND.knuckle)}), wrist = vec2(side * 0.236, ${n(HAND.wrist)});
          p.xz = tip + spin(p.xz - tip, turn.x);
          p.xz = knuckle + spin(p.xz - knuckle, turn.y);
          p.xz = wrist + spin(p.xz - wrist, turn.z);
          f.xz = spin(f.xz, turn.x + turn.y + turn.z);
        }
      }
    }
    // a shirt does not follow the legs of somebody who sits
    if (sits > 0.5 && other == ${BONE.skirt}) weight = 0.0;

#ifdef GUEST
    // they are built as they are, only their breath moves them
    if (bone <= ${BONE.chest}) p.y += 0.010 * (1.0 - go) * sin(uTime * 1.4 + dice * 40.0) * exp(-pow((p.z - 1.25) / 0.15, 2.0)) * step(0.0, f.y);
#else
    // ---- a person: first how they are built
    float woman = aKind.x, girth = aKind.y, young = clamp((0.93 - size) / 0.33, 0.0, 1.0);
    if (bone <= ${BONE.chest} || bone == ${BONE.skirt}) {
      float waist = exp(-pow((p.z - 1.07) / 0.10, 2.0));
      p.x *= 1.0 - woman * (0.10 * smoothstep(1.0, 1.4, p.z) + 0.06 * waist - 0.05 * exp(-pow((p.z - 0.88) / 0.10, 2.0)));
      p.xy *= 1.0 + (girth - 1.0) * (0.75 + 0.6 * waist * step(0.0, p.y));
      p.y += (woman * 0.034 * exp(-pow((p.z - 1.275) / 0.060, 2.0) - pow((abs(p.x) - 0.072) / 0.055, 2.0)) + 0.012 * (1.0 - go) * sin(uTime * 1.5 + dice * 40.0) * exp(-pow((p.z - 1.25) / 0.15, 2.0))) * step(0.0, f.y);
    } else if (bone == ${BONE.head}) p = vec3(0.0, -0.008, ${n(NECK)}) + (p - vec3(0.0, -0.008, ${n(NECK)})) * (1.0 + 0.30 * young - 0.03 * woman);
    else if (bone < ${BONE.thigh} || bone == ${BONE.hang}) {
      float axis = side * (${n(SHOULDER[0])} + 0.150 * clamp(${n(SHOULDER[2])} - p.z, 0.0, 0.3));
      p.xy = vec2(axis, 0.0) + (p.xy - vec2(axis, 0.0)) * (bone == ${BONE.hang} ? 1.0 : mix(1.0, 0.84, woman) * mix(1.0, girth, 0.5));
      p.x += side * ((girth - 1.0) * 0.13 - woman * 0.020);
    }
    else if (bone < ${BONE.foot}) p.x = side * 0.087 + (p.x - side * 0.087) * mix(1.0, girth, 0.6);
#endif

    // cloth goes on from the breast to the arm, without an edge
    if (other == ${BONE.arm} || other == ${BONE.arm + 1}) f.x = mix(f.x, side * max(side * f.x, 0.05), smoothstep(1.18, 1.32, p.z));

    // ---- then how they move
    hips = sits > 0.5 ? 0.535 : ${n(HIP)} - 0.002 - go * (1.0 - run) * (1.0 - 0.6 * old) * (0.002 + 0.031 * (0.5 + 0.5 * cos(2.0 * TAU * (phase - 0.04)))) - run * (0.05 - 0.045 * cos(2.0 * TAU * (phase + 0.07)));
#ifdef GUEST
    hips -= aKind.x;
#endif
    sway = mix(0.014 * sin(uTime * 0.45 + dice * 30.0) * (1.0 - sits), -0.016 * cos(TAU * (phase - 0.31)), go);
    yaw = 0.085 * cos(TAU * phase) * go;
    lean = 0.035 * go + 0.11 * run + 0.20 * old + (does(go > 0.5, 1.0) == 1 ? 0.05 : 0.0) + sits * (dice < 0.4 ? 0.30 : -0.10) + STOOP.x;
    vec3 p2 = p, f2 = f;
    move(bone, side, p, f);
    if (other != bone && weight > 0.0) {
      move(other, side, p2, f2);
      p = mix(p, p2, weight);
      f = mix(f, f2, weight);
    }
  } else {
    // ---- a dog, trotting: two legs across from each other go together
    vec2 heel = aKind.z > 0.5 ? vec2(${n(HEEL[0])}, ${n(HEEL[1])}) : vec2(0.0);
    float held = bone == ${BONE.leash} ? 1.0 : 0.0, bob = 0.012 * cos(2.0 * TAU * phase) * go;
    p.xy -= heel;
    vRest.xy -= heel;
    side = p.x < 0.0 ? -1.0 : 1.0;
    if (held < 0.5) p.xz *= vec2(aKind.y, 1.0);
    if (bone >= ${BONE.fore} && bone < ${BONE.tail}) {
      bool rear = bone >= ${BONE.hind};
      // skin and flesh give way little by little around a joint
      float t = fract(phase + (side > 0.0 == rear ? 0.0 : 0.5)), up = 0.42 * cos(TAU * t) * go * smoothstep(0.53, 0.36, vRest.z), fold = (0.15 + 1.0 * max(sin(TAU * (t - 0.52)), 0.0)) * go * smoothstep(0.30, 0.18, vRest.z);
      vec2 hip = vec2(rear ? -0.23 : 0.19, 0.44), knee = vec2(hip.x + (rear ? -0.03 : -0.008), 0.24);
      p.yz = knee + spin(p.yz - knee, -fold);
      p.yz = hip + spin(p.yz - hip, up);
      f.yz = spin(f.yz, up - fold);
    } else if (bone == ${BONE.skull}) {
      // it looks about, or reads the news on the ground
      float idle = 1.0 - go, sniff = smoothstep(0.35, 0.6, sin(uTime * 0.23 + dice * 60.0)) * idle;
      vec2 neck = vec2(0.22, 0.49);
      // the ears of some do not stay up
      if (vRest.z > 0.76 && fract(dice * 3.3) > 0.42) p += vec3(side * 0.024, 0.040, -0.082);
      float nod = 0.07 * cos(2.0 * TAU * phase + 0.6) * go - 1.15 * sniff, turn = 0.45 * sin(uTime * 0.6 + dice * 40.0) * idle * (1.0 - sniff);
      p.yz = neck + spin(p.yz - neck, nod);
      p.xy = vec2(0.0, neck.x) + spin(p.xy - vec2(0.0, neck.x), turn);
      f.yz = spin(f.yz, nod);
      f.xy = spin(f.xy, turn);
    } else if (bone == ${BONE.tail}) {
      float wag = 0.42 * sin(uTime * 8.0 + dice * 20.0) * step(0.4, fract(dice * 5.7)) * smoothstep(-0.27, -0.45, p.y);
      p.xy = vec2(0.0, -0.27) + spin(p.xy - vec2(0.0, -0.27), wag);
      f.xy = spin(f.xy, wag);
    }
    if (held < 0.5) p.z += bob;
    p.xy += heel;
  }
  vRun.w = p.z * size;
  f = f / max(length(f), 1e-4);
  float s = sin(aSpot.w), c = cos(aSpot.w);
  mat2 turn = mat2(c, -s, s, c);
  p.xy = turn * p.xy;
  vNormal = vec3(turn * f.xy, f.z);
  vec4 at = modelMatrix * vec4(p * size + aSpot.xyz, 1.0);
  vPos = at.xyz;

  // ---- colours
#ifdef GUEST
  vTone = slot <= ${SLOT.face} ? COMPLEXION[int(aInk.x + 0.5)] : PAINT[slot];
  vSlot = slot;
  vWho = vec4(dice, aInk.x, 0.0, old);
#else
  const vec3 SKIN[5] = vec3[5](vec3(0.50, 0.345, 0.260), vec3(0.45, 0.300, 0.218), vec3(0.40, 0.258, 0.182), vec3(0.335, 0.208, 0.142), vec3(0.475, 0.318, 0.232));
  float third = fract(dice * 37.7);
  bool snow = uGrass.w < 400.0;
  // gloves
  if (snow && slot == ${SLOT.skin} && (bone == ${BONE.hand} || bone == ${BONE.hand + 1}) && third < 0.62) slot = ${SLOT.dark};
  if (slot <= ${SLOT.face}) vTone = SKIN[int(fract(dice * 11.3) * 4.99)];
  else if (slot == ${SLOT.top} || slot == ${SLOT.puff} || slot == ${SLOT.print}) vTone = tone(aInk.x);
  else if (slot == ${SLOT.low} || slot == ${SLOT.denim}) vTone = tone(aInk.y);
  else if (slot == ${SLOT.shoe}) vTone = snow ? mix(vec3(0.018), vec3(0.07, 0.042, 0.025), step(0.75, third)) : third < 0.42 ? vec3(0.58) : third < 0.75 ? vec3(0.022) : third < 0.9 ? vec3(0.10, 0.055, 0.03) : vec3(0.16);
  else if (slot == ${SLOT.hair} || slot == ${SLOT.fur}) vTone = tone(aInk.z);
  else if (slot == ${SLOT.extra} || slot == ${SLOT.brolly}) vTone = tone(aInk.w);
  else vTone = slot == ${SLOT.dark} ? vec3(0.016) : vec3(0.6);
  vSlot = slot;
  vWho = vec4(dice, aKind.x, bone < ${BONE.trunk} ? float(does(go > 0.5, 1.0)) : 0.0, old);
#endif
  gl_Position = projectionMatrix * (viewMatrix * at);
}
`;

/** Eyes, brows and a mouth, only hinted at. Reads r = metres from the middle between the eyes, e = metres in a pixel, dice, man, old; paints body. */
export const FACE = /* glsl */ `{
      // eyes, brows and a mouth, only hinted at
      vec2 q = vec2(abs(r.x), r.y);
      float fine = 1.0 - smoothstep(0.0035, 0.009, e);
      float socket = exp(-dot((q - vec2(0.031, 0.002)) * vec2(38.0, 62.0), (q - vec2(0.031, 0.002)) * vec2(38.0, 62.0)));
      body *= 1.0 - 0.30 * socket;
      float eye = length((q - vec2(0.031, -0.001)) * vec2(1.0, 2.1 + 8.0 * abs(q.x - 0.031)));
      float slit = smoothstep(e * 0.7, -e * 0.7, eye - 0.0125), iris = smoothstep(e * 0.7, -e * 0.7, length(q - vec2(0.0305, -0.0005)) - 0.0056);
      body = mix(body, mix(vec3(0.36, 0.33, 0.31), vec3(0.018, 0.012, 0.009), iris), slit * fine);
      body = mix(body, vec3(0.03, 0.02, 0.016), smoothstep(e * 0.7, -e * 0.7, abs(eye - 0.0128) - 0.0013) * step(-0.001, q.y) * fine);
      float brow = smoothstep(0.0035 + e, 0.0010, abs(q.y - 0.0215 - 0.10 * (q.x - 0.03) * (0.055 - q.x) * 10.0)) * smoothstep(0.012, 0.018, q.x) * smoothstep(0.052, 0.042, q.x);
      body = mix(body, vec3(0.03, 0.022, 0.018), brow * mix(0.55, 0.75, man));
      float lips = smoothstep(0.0075, 0.0035, abs(q.y + 0.0605)) * smoothstep(0.027, 0.017, q.x);
      body = mix(body, body * vec3(0.92, 0.52, 0.48), lips * mix(0.85, 0.45, man));
      body *= 1.0 - 0.45 * smoothstep(0.0016 + e, 0.0004, abs(q.y + 0.0600)) * smoothstep(0.026, 0.020, q.x) * fine;
      body *= mix(vec3(1.0), vec3(1.10, 0.86, 0.82), 0.5 * exp(-dot((q - vec2(0.045, -0.028)) * 45.0, (q - vec2(0.045, -0.028)) * 45.0)));
      // some men shave, some do not
      float beard = man * step(0.62, fract(dice * 17.3)) * step(0.85, 1.0 - old * 0.2) * smoothstep(-0.030, -0.052, q.y + 0.35 * max(0.045 - q.x, 0.0) * step(-0.05, q.y));
      body = mix(body, vec3(0.045, 0.034, 0.028), beard * 0.62 * (1.0 - lips));
      }`;

export const FOLK_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec3 vNormal;
in vec3 vTone;
in vec4 vRun;
in vec3 vRest;
flat in int vSlot;
flat in vec4 vWho;
out vec4 fragColour;
${STREET}
void main() {
  vec3 n = vNormal / max(length(vNormal), 1e-4) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 way = vPos - uEye;
  float far = length(way), dice = vWho.x, e = max(far * 0.0011, 5e-4), up = vRun.w;
  vec3 look = way / max(far, 1e-3), body = vTone, own = vec3(0.0);
  float detail = 1.0 - smoothstep(7.0, 26.0, far), shade = vRun.z, gloss = 0.0, warm = 0.0;
  vec2 bend = vec2(0.0), r = vRun.xy;
  if (vSlot <= ${SLOT.face}) {
    warm = 1.0;
    body *= 0.94 + 0.12 * texture(uNoise, r * 2.3 + dice).z;
    if (vSlot == ${SLOT.face} && vRest.y > 0.02 && detail > 0.0) {
      float man = 1.0 - step(0.5, vWho.y), old = vWho.w;
      ${FACE}
    }
  } else if (vSlot == ${SLOT.hair}) {
    float strand = texture(uNoise, vec2(r.x * 9.0 + dice * 5.0, r.y * 0.8)).w;
    body *= 0.80 + 0.40 * strand;
    bend.x = (strand - 0.5) * 0.4;
    gloss = 0.10;
  } else if (vSlot == ${SLOT.puff}) {
    // filled with down between two seams, one every nine centimetres
    float row = r.y / 0.088, f = fract(row), blur = smoothstep(0.012, 0.045, e);
    float seam = min(f, 1.0 - f) * 0.088;
    vec4 a = texture(uNoise, vec2(r.x * 2.2 + dice * 3.0, row * 0.31));
    bend = vec2((a.x - 0.5) * 0.55, mix((f - 0.5) * 1.35, 0.0, blur) + (a.y - 0.5) * 0.5);
    body *= mix(0.42 + 0.58 * smoothstep(0.0, 0.016, seam), 0.86, blur) * (0.9 + 0.2 * a.z);
    gloss = 0.30;
  } else if (vSlot == ${SLOT.denim}) {
    vec4 a = texture(uNoise, vec2(r.x * 1.3 + dice, r.y * 1.9));
    body *= (0.78 + 0.44 * a.w) * mix(1.0, 1.35, smoothstep(0.18, 0.0, abs(r.y - 0.68)) * smoothstep(0.0, 0.05, vRest.y));
    bend = (a.xy - 0.5) * vec2(0.45, 0.75);
  } else if (vSlot == ${SLOT.print}) {
    // small flowers, or none
    vec4 a = texture(uNoise, r * vec2(1.5, 0.8) + dice * 9.0);
    if (fract(dice * 7.7) > 0.35) {
      vec2 g = r / 0.055 + vec2(floor(r.y / 0.055) * 0.5, 0.0), k = floor(g);
      float d = length(fract(g) - 0.5 - 0.22 * vec2(hash(k) - 0.5, hash(k + 9.0) - 0.5));
      body = mix(body, mix(vec3(0.62, 0.58, 0.50), body.brg, step(0.6, fract(dice * 3.1))), smoothstep(0.26, 0.20, d) * mix(0.75, 0.25, smoothstep(0.008, 0.03, e)));
    }
    // it falls in folds, deeper towards the hem
    bend = (a.xy - 0.5) * vec2(0.40, 0.25) + vec2(0.42 * sin(r.x * 38.0 + dice * 9.0 + 2.0 * a.z) * smoothstep(1.0, 0.55, r.y), 0.0);
    body *= 0.94 + 0.12 * a.z;
  } else if (vSlot == ${SLOT.top} || vSlot == ${SLOT.low}) {
    vec4 a = texture(uNoise, r * vec2(1.4, 1.1) + dice * 9.0);
    float sort = fract(dice * 23.1), blur = smoothstep(0.006, 0.03, e);
    if (vSlot == ${SLOT.top}) {
      // checked, striped, buttoned, or plain
      if (sort < 0.09) body = mix(body, mix(vec3(0.55), body * 0.25, 0.5), 0.5 * mix(step(0.5, fract(r.x / 0.06)) + step(0.5, fract(r.y / 0.06)), 1.0, blur));
      else if (sort < 0.17) body = mix(body, vec3(0.58), mix(step(0.62, fract(r.y / 0.045)), 0.38, blur));
      else if (sort < 0.45 && vRest.y > 0.05 && abs(vRest.x) < 0.02) body *= 1.0 - 0.35 * smoothstep(0.004 + e, 0.001, abs(vRest.x - 0.012));
      else if (sort > 0.88 && vRest.y > 0.05) {
        // something is printed on the chest, too small to read
        vec2 c = vec2(vRest.x, vRest.z - 1.27);
        float ink = step(0.42, hash(floor(c / vec2(0.012, 0.022)))) * step(abs(c.x), 0.075) * step(abs(c.y), 0.033) * step(0.25, fract(c.y / 0.022));
        body = mix(body, dot(body, vec3(0.33)) > 0.2 ? vec3(0.03) : vec3(0.55), ink * (1.0 - blur) * 0.85);
      }
    }
    bend = (a.xy - 0.5) * vec2(0.55, 0.50);
    body *= 0.92 + 0.16 * a.z;
  } else if (vSlot == ${SLOT.shoe}) {
    // soles are white on dark shoes too, but not in winter
    float sole = smoothstep(0.024 + e, 0.024 - e, r.y);
    body = mix(body, uGrass.w < 400.0 ? vec3(0.012) : mix(vec3(0.42), vec3(0.03), step(0.55, fract(dice * 5.1))), sole);
    gloss = 0.15;
  } else if (vSlot == ${SLOT.extra}) {
    vec4 a = texture(uNoise, r * vec2(2.0, 2.0) + dice * 5.0);
    bend = (a.xy - 0.5) * 0.6;
    body *= 0.85 + 0.3 * a.w;
    gloss = 0.08;
  } else if (vSlot == ${SLOT.fur}) {
    vec4 a = texture(uNoise, vec2(vRest.y * 1.2, vRest.z * 1.9) + vRest.x * 1.7 + dice * 3.0);
    vec3 eye = vec3(abs(vRest.x), vRest.y, vRest.z) - vec3(0.050, 0.430, 0.655);
    // most dogs of the yards are of two colours: a white chest, a dark back
    body = mix(body, vec3(0.42, 0.38, 0.33), smoothstep(0.42, 0.30, vRest.z + 0.25 * (a.z - 0.5)) * step(0.3, fract(dice * 9.1)) * 0.8);
    body *= mix(1.0, 0.45, smoothstep(0.50, 0.56, vRest.z + 0.1 * (a.w - 0.5)) * step(0.55, fract(dice * 4.3))) * (0.86 + 0.28 * a.w);
    bend = (a.xy - 0.5) * 0.35;
    float seen = 1.0 - smoothstep(0.004, 0.012, e);
    body = mix(body, vec3(0.008, 0.006, 0.005), smoothstep(0.0125, 0.0085, length(eye)) * seen);
    body *= 1.0 - 0.6 * smoothstep(0.004, 0.001, abs(vRest.z - 0.590 - 0.10 * max(0.50 - vRest.y, 0.0))) * step(0.455, vRest.y) * seen;
  } else if (vSlot == ${SLOT.brolly}) {
    // light comes through the cloth
    float rib = abs(fract(r.x * 8.0 + 0.5) - 0.5) * r.y;
    body *= 1.0 - 0.35 * smoothstep(0.02, 0.0, rib);
    own = body * uUp * 0.25 * step(n.z, 0.0);
    gloss = 0.25;
  } else {
    gloss = 0.4;
    if (vWho.z > 0.5 && vWho.z < 1.5 && vRest.x > 0.205 && vRest.x < 0.2115 && vRest.z > 0.732 && vRest.z < 0.873 && abs(vRest.y - 0.052) < 0.0335) {
      // a phone from its front: lines of something to read
      vec2 g = vec2(vRest.y - 0.052, vRest.z - 0.80) / vec2(0.034, 0.017);
      float line = step(0.45, hash(floor(g) + floor(dice * 90.0))) * step(0.12, abs(fract(g.y) - 0.5));
      own = mix(vec3(0.30, 0.36, 0.44), vec3(0.09, 0.12, 0.19), mix(line, 0.4, smoothstep(0.004, 0.012, e))) * mix(0.35, 1.0, uNight) * uDim;
    }
  }
  if (vRest.z < ${n(HAND.knuckle)} && abs(vRest.x) > 0.213 && (vSlot == ${SLOT.skin} || vSlot == ${SLOT.dark})) {
    // between the fingers
    float gap = abs(fract((vRest.y - ${n(HAND.y)}) / 0.0185 + 0.5) - 0.5) * 0.0185;
    body *= 1.0 - 0.62 * smoothstep(0.0028 + e * 0.5, 0.0006, gap) * smoothstep(${n(HAND.knuckle)}, 0.80, vRest.z) * (1.0 - smoothstep(0.004, 0.010, e));
  }

  // ---- light
  vec3 side = cross(vec3(0.0, 0.0, 1.0), n);
  side /= max(length(side), 1e-3);
  n = normalize(n + (side * bend.x + cross(n, side) * bend.y) * detail);
  vec2 uv = vPos.xy * uWrap;
  float key = shadowAt(vPos, n) * cloudShade(vPos);
  float open = shade * mix(0.62, 1.0, smoothstep(0.0, 1.1, up)) * corner(texture(uPlace, uv).b);
  vec3 lamps = lampsAt(uv, up), to = vec3(0.0, 0.0, 1.0);
    ${LAMPWARD}
  vec3 c = body * (daylight(n, 0.9, key, open) + lamps * (0.30 + 0.80 * max(dot(n, to), 0.0)) * shade);
  // the sun goes a little way into skin
  float sun = dot(n, uSun);
  c += warm * body * vec3(0.55, 0.16, 0.09) * uSunLight * key * max(smoothstep(-0.35, 0.35, sun) - max(sun, 0.0), 0.0) * 0.30;
  float rim = pow(1.0 - clamp(-dot(look, n), 0.0, 1.0), 4.0);
  vec3 away = reflect(look, n);
  c += (skyColour(vec3(away.xy, max(away.z, 0.0))) * rim * 0.5 + uSunLight * key * pow(max(dot(away, uSun), 0.0), 24.0) * 0.35 + lamps * pow(max(dot(away, to), 0.0), 24.0) * 0.6) * gloss * shade;
  // whoever looks at a phone at night has a blue face
  if (vWho.z > 0.5 && vWho.z < 1.5 && vSlot <= ${SLOT.face} && uNight > 0.0) c += body * vec3(0.35, 0.45, 0.62) * uNight * uDim * 0.24 * smoothstep(0.0, 0.09, vRest.y) * smoothstep(1.4, 1.5, vRest.z) * smoothstep(1.76, 1.54, vRest.z);
  c *= mix(1.0, 0.45 + 0.55 * uDim, uNight);
  fragColour = vec4(air(c + own, vPos), 1.0);
}
`;

/** What the golden man walks in at night: floodlights, a little paler than the lamps. */
const FLOOD = 'vec3(1.0, 0.80, 0.54)';
/** The face of a guest: 0 a Saka prince, 3 the trickster who laughs, 4 nobody in the shade, 5 a grandmother who smiles. Reads r, e, who, old, b; paints body. */
const GUEST_FACE = /* glsl */ `{
      vec2 q = vec2(abs(r.x), r.y);
      float seen = 1.0 - smoothstep(0.0035, 0.009, e), soft = e * 0.7, smile = who == 3 ? 1.0 : who == 5 ? 0.8 : 0.12;
      if (who == 1) {
        // skin like an old glove, lighter around a mouth that smiles
        body *= 0.75 + 0.55 * b.z;
        body = mix(body, body * vec3(1.75, 1.62, 1.55), exp(-dot(vec2(q.x / 0.040, (q.y + 0.056) / 0.022), vec2(q.x / 0.040, (q.y + 0.056) / 0.022))) * 0.6);
        float line = -0.0600 + 6.5 * q.x * q.x, ends = smoothstep(0.047, 0.040, q.x);
        body *= 1.0 - 0.85 * smoothstep(0.0022 + soft, 0.0008, abs(q.y - line)) * ends * seen;
        body *= 1.0 - 0.8 * smoothstep(0.0052 + soft, 0.0035, length((q - vec2(0.0105, -0.0305)) * vec2(0.8, 1.2))) * seen;
      } else if (who != 4) {
        body *= 1.0 - 0.26 * exp(-dot((q - vec2(0.030, 0.003)) * vec2(38.0, 58.0), (q - vec2(0.030, 0.003)) * vec2(38.0, 58.0)));
        body *= mix(vec3(1.0), vec3(1.16, 0.80, 0.76), (0.32 + 0.26 * smile) * exp(-dot((q - vec2(0.045, -0.030)) * vec2(48.0, 60.0), (q - vec2(0.045, -0.030)) * vec2(48.0, 60.0))));
        // an eye like an almond, the outer corner a little higher; who smiles narrows it
        vec2 p = spin(q - vec2(0.0310, -0.0005), -0.10);
        float w = 0.0142, arc = max(1.0 - p.x * p.x / (w * w), 0.0), lid = mix(0.0062, 0.0036, smile) * arc, low = -mix(0.0048, 0.0014, smile) * arc;
        float slit = smoothstep(soft, -soft, max(p.y - lid, low - p.y)) * step(abs(p.x), w);
        float iris = smoothstep(soft, -soft, length(p - vec2(0.0, 0.0006)) - 0.0060), spark = smoothstep(soft, -soft, length(p - vec2(sign(r.x) * 0.0016, 0.0026)) - 0.0012);
        body = mix(body, mix(vec3(0.44, 0.41, 0.38), vec3(0.016, 0.009, 0.006), iris) + spark * 0.5, slit * seen);
        body = mix(body, vec3(0.018, 0.012, 0.010), smoothstep(0.0012 + soft, 0.0004, abs(p.y - lid - 0.0006)) * step(abs(p.x), w + 0.0015) * seen);
        body *= 1.0 - 0.30 * smoothstep(0.0012 + soft, 0.0002, abs(p.y - lid - 0.0050 + 14.0 * p.x * p.x)) * step(abs(p.x), 0.013) * seen;
        // brows
        float bow = 0.0205 + 0.0035 * smile + (who == 3 ? 0.0045 * step(0.0, r.x) : 0.0) - 9.0 * (q.x - 0.036) * (q.x - 0.036), thick = mix(0.0030, 0.0016, smoothstep(0.026, 0.050, q.x));
        body = mix(body, mix(vec3(0.020, 0.014, 0.011), vec3(0.32, 0.31, 0.30), old * 0.85), smoothstep(thick + soft, thick - soft, abs(q.y - bow)) * smoothstep(0.013, 0.018, q.x) * smoothstep(0.055, 0.046, q.x) * 0.78);
        // a mouth: its corners go up, and who laughs shows the teeth
        float line = -0.0615 + smile * (9.0 * q.x * q.x - 0.0015), wide = mix(0.0235, 0.0300, smile), m = clamp(1.0 - q.x * q.x / (wide * wide), 0.0, 1.0), gape = who == 3 ? 0.0088 * m : who == 5 ? 0.0024 * m : 0.0;
        float upper = q.y - line, lower = line - gape - q.y, lips = smoothstep(0.0, 0.25, m);
        float red = max(smoothstep(0.0060 * sqrt(m) + soft, 0.0045 * sqrt(m), upper) * step(0.0, upper), smoothstep(0.0072 * sqrt(m) + soft, 0.0050 * sqrt(m), lower) * step(0.0, lower)) * lips;
        body = mix(body, body * vec3(0.94, 0.50, 0.46), red * 0.85);
        float mouth = step(upper, 0.0) * step(lower, 0.0) * lips;
        if (gape > 0.0) body = mix(body, mix(vec3(0.62, 0.59, 0.54) * (0.75 + 0.25 * smoothstep(0.0004, 0.0012, abs(fract(q.x / 0.0072) - 0.5) * 0.0072)), vec3(0.05, 0.010, 0.010), smoothstep(-0.0052, -0.0066, upper)), mouth * seen);
        else body *= 1.0 - 0.55 * smoothstep(0.0011 + soft, 0.0003, abs(upper)) * lips * seen;
        body *= 1.0 - 0.25 * smoothstep(0.0045, 0.001, length((q - vec2(wide + 0.0005, line + 0.0004)) * vec2(1.0, 0.8))) * seen;
        // the fold from the nose to the corner of the mouth, crow's feet, lines of eighty summers
        float fold = abs(q.x - 0.0205 - (0.55 + 0.25 * smile) * max(-0.034 - q.y, 0.0)) + 0.03 * smoothstep(-0.041, -0.032, q.y) + 0.03 * smoothstep(-0.060, -0.070, q.y);
        body *= 1.0 - (0.06 + 0.08 * smile + 0.10 * old) * smoothstep(0.0075, 0.0005, fold) * seen;
        float crow = abs(fract(atan(q.y + 0.002, q.x - 0.040) * 2.6) - 0.5);
        body *= 1.0 - (0.24 * old + 0.06 * smile) * smoothstep(0.16, 0.02, crow) * smoothstep(0.046, 0.050, q.x) * smoothstep(0.063, 0.052, q.x) * smoothstep(0.012, 0.005, abs(q.y + 0.002)) * seen;
        body *= 1.0 - 0.16 * old * smoothstep(0.35, 0.1, abs(fract(q.y / 0.0105 + 0.5 * b.x) - 0.5)) * (smoothstep(0.030, 0.036, q.y) + 0.35 * smoothstep(-0.010, -0.014, q.y) * smoothstep(-0.026, -0.020, q.y) * step(q.x, 0.046) * step(0.016, q.x)) * seen;
      }
      }`;

/** What the guests of folk-guests.ts are made of: gold, fur, velvet, felt, a space suit. */
export const GUEST_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec3 vNormal;
in vec3 vTone;
in vec4 vRun;
in vec3 vRest;
flat in int vSlot;
flat in vec4 vWho;
out vec4 fragColour;
${STREET}
const vec3 PLATE = vec3(${PAINT.gold!.map(n).join(', ')});
${list('HOLES', HOLES)}
vec2 spin(vec2 v, float a) { float s = sin(a), c = cos(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
/** The horns of a ram, the oldest ornament of the steppe: a stem and two curls. p = -1..1, e = a pixel in the same measure. */
float horns(vec2 p, float e) {
  p.x = abs(p.x);
  vec2 q = p - vec2(0.50, 0.22);
  float r = length(q), a = atan(q.y, -q.x + step(r, 1e-4));
  a += 6.2831853 * step(a, -0.12);
  // from the stem up, around and inwards
  float curl = min(abs(r - 0.40 + 0.036 * a) - 0.105 + 0.007 * a, abs(r - 0.174 + 0.036 * a) - 0.061 + max(a - 2.2, 0.0));
  float stem = max(abs(p.x - 0.085) - 0.085, abs(p.y + 0.38) - 0.62);
  float foot = max(p.x + 0.9 * abs(p.y + 0.80) - 0.42, -p.y - 0.96);
  float bud = abs(p.x) + 0.8 * abs(p.y - 0.62) - 0.17;
  return smoothstep(e, -e, min(min(curl, stem), min(foot, bud)));
}
/** A border of them between two lines, h metres wide; r = metres along it and up from its lower edge. */
float frieze(vec2 r, float h, float e) {
  float wide = h * 0.94, k = floor(r.x / wide);
  vec2 p = vec2(fract(r.x / wide) * 2.0 - 1.0, (r.y / h * 2.0 - 1.0) * 1.38);
  // every other one hangs down
  if (mod(k, 2.0) > 0.5) p.y = -p.y;
  float soft = max(e * 2.0 / h, 0.03), line = smoothstep(0.045 + soft * 0.5, 0.045 - soft * 0.5, abs(abs(r.y / h - 0.5) - 0.44));
  return mix(max(horns(p * 1.04, soft) * step(abs(r.y / h - 0.5), 0.40), line), 0.42, smoothstep(0.20, 0.60, soft)) * step(0.0, r.y) * step(r.y, h);
}
/** Red, gold and green thread by turns. */
vec3 hue_(float k) {
  float t = fract(k * 0.381);
  return t < 0.42 ? vec3(0.32, 0.014, 0.018) : t < 0.72 ? vec3(0.42, 0.22, 0.025) : vec3(0.016, 0.13, 0.09);
}
/** How high a goldsmith has driven the sheet: a row of horns on a band (r.x from 20 on), one pair in a frame on a plaque (around 30). */
float stamped(vec2 r, float e) {
  if (r.x < 25.0) return frieze(vec2(r.x - 20.0, r.y), 0.035, max(e, 0.002));
  vec2 p = vec2(r.x - 30.0, r.y) / 0.0225;
  return max(horns(p * 1.12, max(e * 40.0, 0.14)), smoothstep(0.86, 0.98, max(abs(p.x), abs(p.y))));
}
/**
 * Plaques sewn on in rows like scales: each with a straight lower edge, its tip under the row above,
 * a small pyramid that does not lie quite flat. Gives how much of it is metal; bend = the slope of
 * what one sees, deep = how much light the row above leaves it.
 */
float plaques(vec2 r, vec2 size, float e, out vec2 bend, out float deep) {
  // far away several melt into one, so that they go on glinting
  float many = exp2(ceil(max(log2(e * 1.8 / size.x), 0.0))), melt = smoothstep(0.28, 0.55, e / size.x);
  vec2 g = r / (size * many);
  float row = floor(g.y);
  g.x += 0.5 * mod(row, 2.0);
  vec2 k = vec2(floor(g.x), row), q = vec2(fract(g.x) - 0.5, fract(g.y)), tilt = vec2(hash(k + 40.0), hash(k + 77.0)) - 0.5;
  float soft = e / (size.x * many) * 0.7, side = min(0.475, 0.52 * (1.20 - q.y)) - abs(q.x), low = q.y - 0.02;
  bend = tilt * vec2(0.80, 0.75) + (low * 1.2 < side ? vec2(0.0, -0.45) : vec2(sign(q.x) * 0.40, 0.18)) * smoothstep(0.26, 0.21, min(side, low * 1.2));
  bend *= mix(1.0, 0.7, melt);
  deep = mix(1.0 - 0.6 * smoothstep(0.62 - soft, 1.0, q.y), 0.50, melt);
  return mix(smoothstep(-soft, soft, min(side, low)), 0.66, melt);
}
/** What metal and glass show in a direction: the sky, houses and trees along the horizon, the ground, and the lamps eight metres up, wherever in the street they hang. */
vec3 shown(vec3 d, vec2 uv, vec3 ground, float fine) {
  vec3 sky = skyColour(vec3(d.xy, max(d.z, 0.03)));
  float roofs = 0.16 + 0.20 * sin(d.x * 7.0 + 1.0) * sin(d.y * 5.0) + 0.08 * sin(d.x * 23.0 + d.y * 17.0);
  // houses and trees are darker than the sky above and the ground before them
  vec3 c = mix(sky, ground * 0.40 + uUp * 0.03, smoothstep(0.5, -0.5, (d.z - roofs) * fine * 0.55));
  c = mix(ground, c, smoothstep(-0.9, 0.1, d.z * fine * 0.45));
  if (uNight > 0.0) {
    vec3 lane = lampsAt(uv + d.xy / max(d.z, 0.16) * 7.0 * uWrap, 0.0);
    float x = clamp(max(lane.r, max(lane.g, lane.b)) * 0.85, 0.0, 1.0);
    c += lane * (0.35 * x + 7.0 * pow(x, fine)) * smoothstep(0.02, 0.2, d.z);
  }
  return c;
}
void main() {
  // a lock of fur is lit the same from both sides
  vec3 n = vNormal / max(length(vNormal), 1e-4) * (gl_FrontFacing || vSlot == ${SLOT.wool} || (vSlot == ${SLOT.shag} && vRun.x < 15.0) ? 1.0 : -1.0);
  vec3 way = vPos - uEye;
  float far = length(way), dice = vWho.x, old = vWho.w, e = max(far * 0.0011, 5e-4), up = vRun.w, shade = vRun.z;
  vec3 look = way / max(far, 1e-3), body = vTone, own = vec3(0.0);
  int who = int(vWho.y + 0.5);
  // how much of a mirror it is and how sharp, how it shines at the edge, how far light goes into it
  float detail = 1.0 - smoothstep(12.0, 40.0, far), metal = 0.0, fine = 6.0, gloss = 0.0, nap = 0.0, warm = 0.0;
  vec2 bend = vec2(0.0), glint = vec2(0.0), r = vRun.xy;
  vec4 a = texture(uNoise, r * 1.7 + dice * 9.0), b = texture(uNoise, r * 7.3 + dice);
  if (vSlot <= ${SLOT.face}) {
    warm = 1.0;
    body *= 0.93 + 0.14 * b.z;
    // the man in black has no features, only shade from the brow down, to the ears
    if (who == 4) body *= mix(0.45, 0.8, smoothstep(1.594, 1.494, vRest.z));
    if (vSlot == ${SLOT.face} && vRest.y > 0.02 && detail > 0.0) {
      ${GUEST_FACE}
    }
  } else if (vSlot == ${SLOT.plaques}) {
    float deep;
    metal = plaques(r, vec2(0.030, 0.0275), e, glint, deep);
    vec3 hide = vec3(0.060, 0.0060, 0.0048) * (0.6 + 0.8 * a.z);
    // rows of square plaques along the seams: down the front, around the neck, along hem and cuffs
    float x = abs(vRest.x), front = step(0.0, vRest.y) * step(0.55, vRest.z) * step(x, 0.18);
    float vee = max(vRest.z - 1.285, 0.0) * 0.42, seam = min(abs(x - vee) - 0.0165, 9.0) * front + 9.0 * (1.0 - front);
    seam = min(seam, abs(r.y - 0.016) - 0.016);
    if (seam < 0.0) {
      // each with a boss in the middle
      bool level = seam > abs(r.y - 0.016) - 0.0161;
      float run = (level ? r.x : vRest.z) / 0.024, k = floor(run);
      vec2 p = vec2(level ? r.y - 0.016 : (x - vee) * sign(vRest.x), (run - k - 0.5) * 0.024) / vec2(0.016, 0.012);
      metal = smoothstep(1.0 + e * 60.0, 0.94 - e * 40.0, max(abs(p.x), abs(p.y)));
      p *= smoothstep(0.80, 0.68, length(p)) * 0.85;
      glint = (level ? p.yx : p) + (vec2(hash(vec2(k, 3.0)), hash(vec2(k, 8.0))) - 0.5) * 0.6;
      deep = 1.0;
    } else if (front > 0.5 && x < vee) {
      // a shirt in the opening
      metal = 0.0;
      deep = 0.8;
    }
    shade *= deep;
    body = mix(hide, body, metal);
    fine = 5.0;
  } else if (vSlot == ${SLOT.gold} || vSlot == ${SLOT.silver} || vSlot == ${SLOT.steel}) {
    // beaten by hand, all but the steel
    float hammered = vSlot == ${SLOT.steel} ? 0.15 : 0.9;
    glint = ((b.xy - 0.5) * 0.45 + (a.xy - 0.5) * 0.35) * hammered * detail;
    if (r.x > 19.5) {
      float d = max(e, 0.0012), h = stamped(r, e), near = 1.0 - smoothstep(0.003, 0.008, e);
      glint = glint * 0.6 + (vec2(h) - vec2(stamped(r + vec2(d, 0.0), e), stamped(r + vec2(0.0, d), e))) * 1.1 * near;
      shade *= mix(1.0, 0.55 + 0.45 * h, near);
    } else if (r.x > 4.5 && r.x < 9.5) {
      // a torque: three coils of a thick wire
      float coil = fract(r.y / 0.0127) - 0.5, near = 1.0 - smoothstep(0.004, 0.010, e);
      glint += vec2(0.0, coil * 2.2 * near);
      shade *= mix(1.0, 1.0 - 0.75 * smoothstep(0.36, 0.5, abs(coil)), near);
    } else if (r.x > 9.5) {
      // barbs on both sides of a quill
      float barb = fract((r.y - 0.8 * abs(r.x - 10.0)) / 0.0062) - 0.5;
      glint = glint * 0.5 + vec2(0.0, barb * 0.7 * (1.0 - smoothstep(0.0015, 0.004, e)));
    }
    metal = vSlot == ${SLOT.steel} ? 0.8 : 1.0;
    body *= mix(1.0, 0.45, smoothstep(0.95, 0.5, shade));
    fine = vSlot == ${SLOT.steel} ? 12.0 : 6.0;
  } else if (vSlot == ${SLOT.hide} || vSlot == ${SLOT.boot} || vSlot == ${SLOT.sheath}) {
    body *= 0.72 + 0.56 * a.z;
    bend = (a.xy - 0.5) * vec2(0.5, 0.9) + (b.xy - 0.5) * 0.25;
    gloss = vSlot == ${SLOT.hide} ? 0.10 : 0.45;
    nap = vSlot == ${SLOT.hide} ? 0.35 : 0.0;
    if (vSlot == ${SLOT.hide} && who == 0) {
      // foil on it: a seam down the trousers; mountains and leaves up the tall hat
      float foil = 0.0;
      if (vRest.z < 0.95) {
        foil = smoothstep(0.011 + e * 0.5, 0.011 - e * 0.5, abs(r.x)) * smoothstep(0.0125 + e * 0.5, 0.0115 - e * 0.5, abs(fract(r.y / 0.026) - 0.5) * 0.026);
        glint = vec2(hash(vec2(floor(r.y / 0.026), 5.0)) - 0.5, hash(vec2(floor(r.y / 0.026), 9.0)) - 0.5) * 0.7;
      } else if (vRest.z > 1.66) {
        float h = vRest.z - 1.70, peaks = abs(fract(r.x / 0.052) - 0.5) * 0.10;
        foil = max(smoothstep(e, -e, abs(h - 0.035 + peaks) - 0.007), smoothstep(e, -e, abs(h - 0.150 + peaks) - 0.006));
        vec2 g = vec2(r.x / 0.044, h / 0.056), k = floor(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0)), q = fract(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0)) - 0.5;
        foil = max(foil, smoothstep(e * 14.0, -e * 14.0, abs(q.x) + 0.55 * abs(q.y) - 0.21) * step(0.19, h));
        glint = vec2(hash(k) - 0.5, hash(k + 31.0) - 0.5) * 0.9;
      }
      metal = foil;
      body = mix(body, PLATE, foil);
    }
  } else if (vSlot == ${SLOT.shag} && r.x > 15.0) {
    // the pelt between the locks: holes one can see through, and on the other side its hide
    vec2 q = r - vec2(20.0, 0.0);
    float hole = 9.0, strand = 0.5 * texture(uNoise, vec2(q.x * 7.0, q.y * 1.6)).w + 0.5 * texture(uNoise, vec2(q.x * 26.0, q.y * 3.1)).w;
    for (int i = 0; i < ${HOLES.length}; i++) hole = min(hole, length((q - HOLES[i].xy) * vec2(1.0, 0.8)) - HOLES[i].z);
    hole += 0.050 * (texture(uNoise, q * 4.1).x - 0.5) + 0.016 * (b.x - 0.5);
    // nor has it a straight edge left
    vec4 curl = texture(uNoise, r * 5.3);
    if (min(hole, 0.462 - 0.012 * curl.w - q.x * step(q.x, 1.0)) < 0.0 || (q.x < 1.0 && abs(q.y - 0.12) > 0.585 - 0.035 * strand)) discard;
    if (gl_FrontFacing) {
      body *= mix(0.95, 0.35 + 0.75 * strand, detail);
      nap = 0.4;
      bend = vec2((strand - 0.5) * 0.6, 0.0);
    } else {
      body = vec3(0.105, 0.058, 0.031) * (0.70 + 0.6 * a.z);
      bend = (b.xy - 0.5) * 0.4;
    }
    // worn thin around them
    body = mix(body, vec3(0.20, 0.120, 0.066), 0.7 * smoothstep(0.012, 0.0, hole)) * mix(0.45, 1.0, smoothstep(0.0, 0.004 + e, hole));
    // light curly wool along its front edge and around the sleeves
    float trim = max(smoothstep(0.424 - e, 0.424 + e, q.x + 0.014 * curl.z) * step(q.x, 1.0), step(1.5, q.x) * smoothstep(0.052 + e, 0.052 - e, q.y));
    body = mix(body, vec3(0.52, 0.42, 0.29) * (0.35 + 1.1 * curl.w), trim);
    bend = mix(bend, (curl.xy - 0.5) * 1.1, trim);
  } else if (vSlot == ${SLOT.shag}) {
    // its locks end in a point, hair by hair
    float across = abs(fract(r.x) * 2.0 - 1.0), hair = texture(uNoise, vec2(r.x * 0.37 + dice, r.y * 0.12)).w;
    if (across > 1.0 - 0.96 * pow(max(r.y, 0.0), 1.5) + 1.3 * (hair - 0.5) * r.y) discard;
    body *= (0.62 + 0.40 * hash(vec2(floor(r.x), 7.0)) + 0.5 * (hair - 0.5)) * mix(0.70, 1.22, smoothstep(0.0, 0.9, r.y));
    bend = vec2((hair - 0.5) * 0.5, 0.0);
    nap = 0.4; warm = 0.2;
  } else if (vSlot == ${SLOT.wool}) {
    // locks: dark at the root, bleached at the tip, thinner and thinner until there is nothing
    float strand = texture(uNoise, vec2(r.x * 9.0 + dice, r.y * 0.5)).w, thin = texture(uNoise, vec2(r.x * 21.0, r.y * 0.8 + 0.3)).w, tip = max(shade - 0.62, 0.0) / 0.38;
    if (strand * 0.6 + thin * 0.4 < (0.16 + 0.56 * tip * tip) * step(0.01, tip) * detail) discard;
    body *= (0.80 + 0.26 * strand + 0.18 * thin) * mix(0.30, 1.0, smoothstep(0.25, 0.90, shade));
    body = mix(body, body * vec3(1.0, 0.92, 0.78), a.z * 0.8 * (1.0 - tip));
    bend = vec2((strand - 0.5) * 0.8 + (thin - 0.5) * 0.7, (a.y - 0.5) * 0.3);
    warm = 0.35; nap = 0.55;
    shade = mix(0.45, 1.0, shade);
  } else if (vSlot == ${SLOT.bare}) {
    body *= 0.75 + 0.5 * b.z;
    bend = (b.xy - 0.5) * 0.7;
    gloss = 0.30; warm = 0.4;
  } else if (vSlot == ${SLOT.eye}) {
    // a wet dark ball with a window in it
    vec3 over = normalize(cross(vec3(0.0, 0.0, 1.0), look) * 0.35 - look + vec3(0.0, 0.0, 0.55));
    own = (uUp + uSunLight * 0.12 + lampsAt(vPos.xy * uWrap, up) * 2.5) * smoothstep(0.955, 0.985, dot(n, over)) * 0.9;
    body = mix(body, vec3(0.10, 0.045, 0.018), smoothstep(0.80, 0.90, -dot(n, look)) * smoothstep(0.985, 0.95, -dot(n, look)));
    gloss = 0.8;
  } else if (vSlot == ${SLOT.pass}) {
    // a card on a ribbon: mountains, a name nobody can read
    float peak = 0.012 - abs(fract(r.x / 0.05 + 0.2) - 0.5) * 0.045;
    body = mix(vec3(0.03, 0.22, 0.55), vec3(0.8), smoothstep(e, -e, r.y - peak));
    body = mix(body, vec3(0.75, 0.05, 0.04), step(r.y, -0.030));
    body = mix(body, vec3(0.05), step(abs(r.y + 0.015), 0.006) * step(0.5, fract(r.x / 0.008)) * 0.8);
    gloss = 0.8;
  } else if (vSlot == ${SLOT.suit} || vSlot == ${SLOT.trim}) {
    // stiff cloth under pressure: broad folds, seams with stitches
    float seam = smoothstep(0.004 + e, 0.001, abs(r.x));
    bend = (a.xy - 0.5) * vec2(0.20, 0.38) + (b.xy - 0.5) * 0.05;
    body *= (0.93 + 0.11 * a.z) * (1.0 - 0.35 * seam);
    gloss = 0.12;
    // the helmet is a hard shell
    if (r.x > 2.5) bend = vec2(0.0), body = vTone * 1.05, gloss = 0.55;
    // the flag on the shoulder: the sky, the sun, an eagle under it
    vec2 p = vec2(vRest.y, vRest.z - 1.327) / 0.048;
    if (vRest.x < -0.24 && abs(p.x) < 1.0 && abs(p.y) < 0.56) {
      float d = length(p - vec2(0.0, 0.10)), ray = d + 0.05 * step(0.5, fract(atan(p.y - 0.10, p.x + 1e-5) * 5.093));
      float wing = abs(p.y + 0.20 - 0.34 * p.x * p.x) - 0.055 * (1.0 - abs(p.x) * 1.6);
      body = mix(vec3(0.0, 0.33, 0.42), vec3(0.78, 0.52, 0.03), max(smoothstep(e * 21.0, -e * 21.0, ray - 0.27), smoothstep(e * 21.0, -e * 21.0, wing) * step(abs(p.x), 0.62)));
    }
  } else if (vSlot == ${SLOT.visor}) {
    metal = 0.92; fine = 26.0; gloss = 1.0;
  } else if (vSlot == ${SLOT.hose} || vSlot == ${SLOT.rubber}) {
    body *= vSlot == ${SLOT.hose} && r.y < 5.0 ? 0.55 + 0.45 * smoothstep(0.1, 0.4, abs(fract(r.y / 0.016) - 0.5)) : 0.9 + 0.2 * a.z;
    gloss = 0.35;
  } else if (vSlot == ${SLOT.felt}) {
    // white felt, dark horns sewn on the brim
    body *= 0.90 + 0.18 * b.z;
    bend = (b.xy - 0.5) * 0.35 + (a.xy - 0.5) * 0.3;
    nap = 0.5;
    body = mix(body, vec3(0.020, 0.018, 0.035), frieze(r - vec2(0.0, 0.006), 0.092, e));
  } else if (vSlot == ${SLOT.chapan} || vSlot == ${SLOT.kamzol}) {
    // velvet, and on it horns in gold or silver thread: along the hem and the opening, at the cuffs, on breast and back
    bool sleeve = r.x > 5.0;
    float round_ = who == 3 ? ${n(CHAPAN.round)} : ${n(KAMZOL.round)}, x = abs(r.x - 0.5 * round_), thread;
    // his is open from the sash up, a shirt shows
    if (who == 3 && !sleeve) x -= 0.27 * max(r.y - 0.66, 0.0);
    bool shirt = who == 3 && !sleeve && x < 0.0 && r.y > 0.66;
    if (sleeve) thread = frieze(r - vec2(0.0, 0.006), 0.075, e);
    else if (shirt) thread = 0.0;
    else {
      float edge = who == 3 ? 0.062 : 0.050, over = max(r.y - 0.125, 0.0);
      thread = max(frieze(r - vec2(0.0, 0.008), 0.115, e), frieze(vec2(r.y, x - 0.008), edge, e) * step(0.125, r.y));
      vec2 q = vec2(abs(r.x - 0.5 * round_) - (who == 3 ? 0.182 : 0.142), r.y - (who == 3 ? 0.80 : 0.52)) / 0.062;
      if (max(abs(q.x), abs(q.y)) < 1.0) thread = max(thread, horns(q, max(e / 0.062, 0.03)));
      q = vec2(min(r.x, round_ - r.x), r.y - 0.76) / 0.115;
      if (who == 3 && max(abs(q.x), abs(q.y)) < 1.0) thread = max(thread, max(horns(q, max(e / 0.115, 0.02)), horns(vec2(q.x, -q.y - 0.9) * 1.5, 0.03)));
    }
    bend = (a.xy - 0.5) * vec2(0.55, 0.35) * (1.0 - thread) + (b.xy - 0.5) * 0.12;
    body *= 0.75 + 0.5 * a.z;
    metal = thread * 0.85;
    glint = (b.xy - 0.5) * 1.3;
    body = mix(body, who == 3 ? PLATE : vec3(0.62, 0.63, 0.66), thread);
    nap = 1.0 - thread;
    if (shirt) {
      body = vec3(0.50, 0.48, 0.43) * (0.92 + 0.12 * a.z) * (1.0 - 0.45 * smoothstep(0.012, 0.0, -x)) * (1.0 - 0.4 * smoothstep(0.0012 + e, 0.0004, abs(vRest.x - 0.006)));
      nap = 0.0;
    }
  } else if (vSlot == ${SLOT.lacquer} || vSlot == ${SLOT.neck} || vSlot == ${SLOT.wood}) {
    float grain = vSlot == ${SLOT.wood} ? texture(uNoise, vec2(vRest.y * 8.0 + 0.3 * a.x, vRest.x * 0.7)).w : texture(uNoise, vec2(r.x * 14.0, r.y * 0.9 + dice)).w;
    body *= 0.62 + 0.72 * grain;
    gloss = 0.7;
    if (vSlot == ${SLOT.lacquer} && r.x > 5.0) {
      // the front of a dombra: a small hole, a carved band around it
      float d = length(vec2(r.x - 10.0, r.y));
      body = mix(body, vec3(0.012), smoothstep(0.0135 + e, 0.0135 - e, d));
      body = mix(body, vec3(0.05, 0.018, 0.008), smoothstep(0.003 + e, 0.001, abs(d - 0.021)));
    } else if (vSlot == ${SLOT.wood}) body = mix(body, body * 0.35, frieze(r, 0.045, e) * step(5.0, r.x));
  } else if (vSlot == ${SLOT.dough}) {
    // fried in oil: gold with darker cheeks
    float brown = smoothstep(0.35, 0.75, b.z * 0.6 + a.w * 0.4);
    body = mix(body, body * vec3(0.55, 0.36, 0.22), brown * 0.8) * mix(0.55, 1.0, shade);
    bend = (b.xy - 0.5) * 0.5;
    gloss = 0.35; warm = 0.5;
  } else if (vSlot == ${SLOT.linen}) {
    // white cotton; around the face and along its edge red, green and gold thread, r.y metres in from there
    bend = (a.xy - 0.5) * vec2(0.22, 0.14);
    body *= 0.94 + 0.09 * a.z;
    if (r.y > 3.0) {
      // the turban: wound around and around, a little across each time
      float wound = r.y / 0.026 + 1.3 * sin(r.x * 6.2832 + 0.9) + 0.35 * sin(r.x * 18.85) + 0.4 * a.z, layer = fract(wound);
      bend.y += (0.45 - layer) * 1.1;
      body *= 1.0 - 0.40 * smoothstep(0.80, 1.0, layer) - 0.12 * smoothstep(0.12, 0.0, layer);
    } else if (r.x > 0.5) {
      // the cape falls in folds
      float fold = r.x * 32.6 + 2.0 * a.z;
      bend.x += 0.34 * cos(fold) * smoothstep(0.42, 0.10, r.y);
      body *= 1.0 - 0.16 * (0.5 - 0.5 * sin(fold)) * smoothstep(0.42, 0.10, r.y);
    }
    float in_ = step(0.0, r.y) * step(r.y, 0.060);
    float thread = max(frieze(vec2(r.x, r.y - 0.010), 0.044, e), smoothstep(0.0022 + e * 0.5, 0.0022 - e * 0.5, abs(r.y - 0.005))) * in_;
    body = mix(body, hue_(floor(r.x / 0.0414)), thread * 0.92);
    // down the middle of the breast two rows more
    float x = abs(r.x - 0.675);
    if (r.x > 0.6 && x < 0.05 && r.y > 0.062) body = mix(body, hue_(floor(r.y / 0.0376)), frieze(vec2(r.y, x - 0.003), 0.040, e) * 0.92);
  } else if (vSlot == ${SLOT.gown} || vSlot == ${SLOT.sash} || vSlot == ${SLOT.string}) {
    bend = (a.xy - 0.5) * vec2(0.24, 0.12);
    body *= 0.90 + 0.18 * a.z;
    if (vSlot == ${SLOT.sash}) {
      body = mix(body, vec3(0.19, 0.012, 0.011), mix(smoothstep(0.42, 0.50, abs(fract(r.y / 0.026 + 0.08 * sin(r.x * 47.0)) - 0.5) + 0.22), 0.66, smoothstep(0.004, 0.012, e)));
      gloss = 0.25;
    } else if (vSlot == ${SLOT.gown}) {
      // it falls in folds, deeper towards the hem of each flounce
      float fold = r.x * 41.0 + 1.6 * a.z, deep = r.x > 4.5 ? 0.0 : 0.35 + 0.65 * smoothstep(0.30, 0.08, r.y < 0.335 ? r.y : r.y - 0.25);
      bend.x += 0.42 * cos(fold) * deep;
      body *= 1.0 - 0.22 * (0.5 - 0.5 * sin(fold)) * deep;
      // small roses with two leaves, and buds between them
      vec2 g = r / 0.068 + vec2(floor(r.y / 0.068) * 0.5, 0.0), k = floor(g), q = (fract(g) - 0.5 - 0.30 * (vec2(hash(k), hash(k + 9.0)) - 0.5)) * 0.068;
      q = spin(q, hash(k + 3.0) * 6.28);
      float d = length(q), seen = mix(0.85, 0.25, smoothstep(0.004, 0.02, e)), petals = d - 0.0085 - 0.0016 * cos(5.0 * atan(q.y, q.x + 1e-5));
      float leaves = length(vec2(abs(q.x) - 0.0135, q.y - 0.35 * abs(q.x)) * vec2(1.0, 2.2)) - 0.0062;
      body = mix(body, vec3(0.10, 0.17, 0.06), smoothstep(e, -e, leaves) * seen);
      body = mix(body, mix(vec3(0.40, 0.055, 0.07), vec3(0.50, 0.22, 0.20), smoothstep(0.35, 0.65, fract(d / 0.0052))), smoothstep(e, -e, petals) * seen);
      vec2 s = fract(g + 0.5) - 0.5;
      body = mix(body, vec3(0.40, 0.055, 0.07), smoothstep(e, -e, length(s) * 0.068 - 0.0028) * seen);
      // cuffs with a border
      if (r.x > 4.5 && r.y < 0.05) body = mix(vec3(0.58, 0.52, 0.43), hue_(floor(r.x / 0.0353)), frieze(vec2(r.x, r.y - 0.004), 0.0375, e) * 0.92);
    }
  } else if (vSlot == ${SLOT.coat} || vSlot == ${SLOT.low} || vSlot == ${SLOT.shoe} || vSlot == ${SLOT.ribbon} || vSlot == ${SLOT.top}) {
    bend = (a.xy - 0.5) * vec2(0.42, 0.25);
    body *= 0.90 + 0.20 * b.z;
    gloss = vSlot == ${SLOT.shoe} ? 0.45 : vSlot == ${SLOT.ribbon} ? 0.06 : 0.0;
    nap = vSlot == ${SLOT.coat} ? 0.22 : 0.0;
  } else if (vSlot == ${SLOT.hair}) {
    float strand = texture(uNoise, vec2(r.x * 9.0 + dice * 5.0, r.y * 0.8)).w;
    // it ends in locks, not in a line
    if (who == 4 && r.y < 0.020 * strand + 0.012 * sin(r.x * 95.0 + 2.0 * sin(r.x * 31.0)) + 0.002) discard;
    body *= 0.75 + 0.5 * strand;
    bend.x = (strand - 0.5) * 0.5;
    gloss = 0.14;
  }
  if (vRest.z < ${n(HAND.knuckle)} && abs(vRest.x) > 0.213 && vSlot == ${SLOT.skin}) {
    // between the fingers
    float gap = abs(fract((vRest.y - ${n(HAND.y)}) / 0.0185 + 0.5) - 0.5) * 0.0185;
    body *= 1.0 - 0.62 * smoothstep(0.0028 + e * 0.5, 0.0006, gap) * smoothstep(${n(HAND.knuckle)}, 0.80, vRest.z) * (1.0 - smoothstep(0.004, 0.010, e));
  }

  // ---- light
  vec3 side = cross(n, vec3(0.0, 0.0, 1.0));
  side /= max(length(side), 0.05);
  vec3 rise = cross(side, n), smooth_ = n;
  n = normalize(n + (side * bend.x + rise * bend.y) * detail);
  vec2 uv = vPos.xy * uWrap;
  // the face of the man in black is always in the shade, of the sun and of the lamps
  bool shy = who == 4 && vSlot <= ${SLOT.face};
  float key = shadowAt(vPos, smooth_) * cloudShade(vPos) * (shy ? 0.12 : 1.0);
  float open = shade * mix(0.62, 1.0, smoothstep(0.0, 1.1, up)) * corner(texture(uPlace, uv).b);
  vec3 lamps = lampsAt(uv, up) * (shy ? 0.45 : 1.0), to = vec3(0.0, 0.0, 1.0);
    ${LAMPWARD}
  // light from a lamp comes back from the pavement
  vec3 c = body * (daylight(n, 0.9, key, open) + lamps * (0.34 + 0.76 * smoothstep(-0.45, 1.0, dot(n, to))) * shade);
  // the sun goes a little way into skin
  float sun = dot(n, uSun), facing = clamp(-dot(look, n), 0.0, 1.0);
  c += warm * body * vec3(0.55, 0.16, 0.09) * uSunLight * key * max(smoothstep(-0.35, 0.35, sun) - max(sun, 0.0), 0.0) * 0.30;
  float rim = pow(1.0 - facing, 4.0);
  vec3 away = reflect(look, n);
  c += (skyColour(vec3(away.xy, max(away.z, 0.0))) * rim * 0.5 + uSunLight * key * pow(max(dot(away, uSun), 0.0), 24.0) * 0.35 + lamps * pow(max(dot(away, to), 0.0), 24.0) * 0.6) * gloss * shade;
  // the pile of velvet, felt and fur stands on end and is bright where one looks along it
  c += nap * (body * 1.5 + 0.012) * pow(1.0 - facing, 2.0) * (uUp * open + uSunLight * key * (0.25 + 0.75 * max(sun, 0.0)) + lamps);
  // the statue on the column stands in floodlights: at night the golden man walks in two of his own, a low one before whoever looks at him and a high one behind his shoulder
  vec3 flood = ${FLOOD} * (who == 0 ? uNight * (1.0 + 0.45 * smoothstep(8.0, 30.0, far)) : 0.0), low = vec3(0.0), back = low;
  if (who == 0) {
    vec2 ahead = look.xy / max(length(look.xy), 1e-3), aside = vec2(ahead.y, -ahead.x);
    low = normalize(vec3(-ahead - aside * 0.75, -0.30));
    back = normalize(vec3(ahead * 0.7 + aside * 0.9, 0.75));
    c += body * flood * shade * (0.05 + 0.50 * pow(0.5 + 0.5 * dot(n, low), 3.0) * smoothstep(-1.0, 0.0, n.z) + 1.4 * pow(max(dot(n, back), 0.0), 2.0) * (1.0 - facing));
  }
  if (metal > 0.0) {
    vec3 m = normalize(smooth_ + side * glint.x + rise * glint.y);
    away = reflect(look, m);
    // no ray leaves through the thing itself
    away = normalize(away + smooth_ * max(-dot(away, smooth_), 0.0) * 1.2);
    vec3 ground = mix(vec3(0.13), SNOW * 0.8, snowAt(vPos.z, 0.5)) * (uUp + uSunLight * max(uSun.z, 0.0) * mix(0.35, 1.0, key) + lampsAt(uv, 0.0));
    vec3 f = body + (1.0 - body) * pow(1.0 - clamp(-dot(look, m), 0.0, 1.0), 5.0);
    vec3 seen = shown(away, uv, ground, fine) * mix(0.55, 1.0, shade);
    // gold under a blue sky would be green: the eye knows better
    float bright = dot(seen, vec3(0.30, 0.48, 0.22));
    // and where it is dark it is brown: light has been from plaque to plaque and back
    seen = mix(seen, vec3(bright), 0.85 * (1.0 - body.b)) * mix(f * f * 1.15, f, smoothstep(0.05, 1.1, bright));
    seen += f * uSunLight * key * (pow(max(dot(away, uSun), 0.0), fine * 14.0) * 5.0 + pow(max(dot(away, uSun), 0.0), fine * 1.5) * 0.30) * step(0.0, uSun.z);
    seen += f * lamps * shade * (0.12 + 1.1 * pow(max(dot(away, to), 0.0), fine));
    if (who == 0) {
      float one = max(dot(away, low), 0.0), two = max(dot(away, back), 0.0);
      seen += flood * shade * (f * f * 0.10 + f * (0.75 * pow(one, 5.0) + 4.0 * pow(one, 50.0) + 0.9 * pow(two, 4.0) + 6.0 * pow(two, 50.0)));
    }
    c = mix(c, seen, metal);
  }
  c *= mix(1.0, 0.45 + 0.55 * uDim, uNight);
  fragColour = vec4(air(c + own, vPos), 1.0);
}
`;

/** The shadow somebody throws on the ground: legs, arms, body and head, each thrown by the sun for itself. */
export const TREAD_VERTEX = /* glsl */ `
in vec2 aCorner;
in vec4 aSpot;            // x, y, z from the anchor, turn
in vec4 aGait;            // as for the person
in vec4 aTread;           // how the ground rises to the east and to the north; 0 trousers, 1 skirt or coat, 2 a dog, -1 trousers and light around them, -2 a yeti, -3 a space suit; old
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vPos;
out vec2 vOwn;            // metres to the right and forwards, as if it was 1.72 m tall
flat out vec2 vThrown;
flat out vec4 vFeet;      // y, z of both ankles
flat out vec4 vRest;      // y of both hands, what it wears, sits
flat out vec4 vArm;       // to the right and up: elbow and fingertips of the right arm of the broad ones
${GAIT}
void main() {
  float size = abs(aGait.z), sits = step(aGait.z, 0.0), go = smoothstep(0.05, 0.6, aGait.y) * (1.0 - sits), run = smoothstep(1.9, 2.8, aGait.y / max(sqrt(size), 0.5)), t = aGait.x, dice = aGait.w;
  vec2 s = uSunLight.x > 0.004 ? -uSun.xy / max(uSun.z, 0.12) : vec2(0.0);
  bool broad = aTread.z < -1.5;
  float far = length(s), tall = aTread.z > 1.5 ? 0.75 : broad ? 2.0 : sits > 0.5 ? 1.35 : 1.78, wide = broad ? 1.1 : 0.6;
  vec2 along = far > 0.01 ? s / far : vec2(0.0, 1.0), across = vec2(along.y, -along.x);
  vec2 at = (along * mix(-0.62, far * tall + 0.35, aCorner.y) + across * mix(-wide, wide, aCorner.x)) * size;
  // somebody who shines lights up the ground around them
  if (aTread.z < -0.5 && !broad && far < 0.01) at = (aCorner * 2.0 - 1.0) * 3.4;
  vec4 p = modelMatrix * vec4(aSpot.xyz + vec3(at, dot(at, aTread.xy) + 0.02), 1.0);
  vPos = p.xyz;
  float si = sin(aSpot.w), co = cos(aSpot.w);
  mat2 back = mat2(co, si, -si, co);
  vOwn = back * at / size;
  vThrown = back * s;
  vec3 rest = vec3(sits > 0.5 ? 0.42 : 0.0, ${n(ANKLE)}, 0.0), a = mix(rest, footAt(t, run, aTread.w), go), b = mix(rest, footAt(fract(t + 0.5), run, aTread.w), go);
  vFeet = vec4(a.xy, b.xy);
  vRest = vec4(0.03 + 0.26 * swing(t) * go, 0.03 + 0.26 * swing(fract(t + 0.5)) * go, aTread.z, sits);
  // the yeti waves while it stands
  float lift = 2.56 + 0.34 * sin(uTime * 5.0);
  vArm = mix(vec4(0.55, 1.41, vec2(0.55, 1.41) + 0.47 * vec2(sin(lift), -cos(lift))), vec4(0.33, 1.08, 0.35, 0.68), aTread.z > -2.5 ? go : 1.0);
  gl_Position = projectionMatrix * (viewMatrix * p);
}
`;
export const TREAD_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec2 vOwn;
flat in vec2 vThrown;
flat in vec4 vFeet;
flat in vec4 vRest;
flat in vec4 vArm;
${LAID}
/** Metres from the shadow of a stick between two points: x, y, height. */
float stick(vec2 p, vec3 a, vec3 b, float r) {
  vec2 u = a.xy + vThrown * a.z, v = b.xy + vThrown * b.z - u;
  return length(p - u - v * clamp(dot(p - u, v) / max(dot(v, v), 1e-5), 0.0, 1.0)) - r;
}
/** The same of a ball that is longer one way than another: its middle, its half axes. A low sun draws it out, so shoulders and heads stay round. */
float ball(vec2 p, vec3 at, vec3 r) {
  vec3 from = vec3(p - at.xy, -at.z) / r, way = vec3(-vThrown, 1.0) / r;
  return (length(cross(from, way)) / length(way) - 1.0) * min(r.x, r.y);
}
void main() {
  vec2 p = vOwn, s = vThrown;
  float soft = max(max(fwidth(p.x), fwidth(p.y)), 0.018), d, open = 1.0;
  if (vRest.z > 1.5) {
    d = min(thrown(p - vec2(0.0, 0.0), vec2(0.07, 0.27), s * 0.33, s * 0.54), thrown(p - vec2(0.0, 0.42), vec2(0.04, 0.10), s * 0.57, s * 0.68));
    d = min(d, min(stick(p, vec3(0.0, 0.2, 0.47), vec3(0.0, 0.36, 0.63), 0.075), stick(p, vec3(0.0, -0.3, 0.5), vec3(0.0, -0.45, 0.68), 0.02)));
    for (float k = -1.0; k < 2.0; k += 2.0) d = min(d, min(stick(p, vec3(k * 0.07, 0.19, 0.4), vec3(k * 0.07, 0.19, 0.0), 0.02), stick(p, vec3(k * 0.07, -0.23, 0.4), vec3(k * 0.07, -0.24, 0.0), 0.022)));
    open -= 0.35 * exp(-dot(p * vec2(7.0, 3.2), p * vec2(7.0, 3.2)));
  } else {
    float hips = vRest.w > 0.5 ? 0.53 : 0.90, up = hips - 0.90;
    if (vRest.z < -1.5) {
      // the broad ones: legs down to the soles, for they stand on clean snow in a low sun
      d = min(ball(p, vec3(0.0, 0.15, 1.62), vec3(0.155, 0.165, 0.20)), min(ball(p, vec3(0.0, 0.02, 1.05), vec3(0.29, 0.23, 0.46)), ball(p, vec3(0.0, 0.08, 1.30), vec3(0.31, 0.20, 0.21))));
      for (float k = -1.0; k < 2.0; k += 2.0) {
        vec2 foot = k < 0.0 ? vFeet.xy : vFeet.zw;
        vec3 ankle = vec3(k * 0.10, foot), heel = vec3(k * 0.10, foot.x - 0.05, max(foot.y - 0.09, 0.0));
        d = min(d, min(stick(p, vec3(k * 0.105, 0.0, 0.84), ankle, 0.095), min(stick(p, ankle, heel, 0.075), stick(p, heel, heel + vec3(0.0, 0.20, 0.0), 0.062))));
      }
      vec3 bend = vec3(vArm.x, 0.0, vArm.y);
      d = min(d, min(stick(p, vec3(-0.27, 0.0, 1.34), vec3(-0.35, vRest.x, 0.68), 0.075), min(stick(p, vec3(0.27, 0.0, 1.34), bend, 0.080), stick(p, bend, vec3(vArm.z, vRest.y, vArm.w), 0.060))));
      if (vRest.z < -2.5) d = min(d, thrown(p + vec2(0.0, 0.26), vec2(0.19, 0.09), s * 0.94, s * 1.46));
      else d += 0.05 * (texture(uNoise, p * 0.9).x - 0.5);
    } else {
      d = min(stick(p, vec3(-0.088, 0.0, hips), vec3(-0.082, vFeet.xy), 0.062), stick(p, vec3(0.088, 0.0, hips), vec3(0.082, vFeet.zw), 0.062));
      if (vRest.w > 0.5) d = min(d, thrown(p - vec2(0.0, 0.22), vec2(0.16, 0.22), s * 0.44, s * 0.58));
      // soles
      d = min(d, min(length((p - vec2(-0.082, vFeet.x + 0.05)) * vec2(2.4, 1.0)) - 0.13 + 2.0 * max(vFeet.y - 0.09, 0.0), length((p - vec2(0.082, vFeet.z + 0.05)) * vec2(2.4, 1.0)) - 0.13 + 2.0 * max(vFeet.w - 0.09, 0.0)));
      d = min(d, thrown(p, vec2(0.17, 0.10), s * (0.88 + up), s * (1.36 + up)) - 0.02);
      d = min(d, thrown(p, vec2(0.045, 0.055), s * (1.40 + up), s * (1.68 + up)) - 0.04);
      if (vRest.z > 0.5 && vRest.w < 0.5) d = min(d, thrown(p, vec2(0.19, 0.15), s * 0.50, s * 0.92) - 0.02);
      d = min(d, min(stick(p, vec3(-0.21, 0.0, 1.36 + up), vec3(-0.24, vRest.x, 0.80 + up), 0.045), stick(p, vec3(0.21, 0.0, 1.36 + up), vec3(0.24, vRest.y, 0.80 + up), 0.045)));
    }
    // the ground next to the soles, and all around a little
    vec2 l = (p - vec2(-0.082, vFeet.x + 0.05)) * vec2(1.6, 1.0), r = (p - vec2(0.082, vFeet.z + 0.05)) * vec2(1.6, 1.0);
    open -= 0.50 * max(exp(-dot(l, l) * 34.0) * smoothstep(0.24, 0.08, vFeet.y), exp(-dot(r, r) * 34.0) * smoothstep(0.24, 0.08, vFeet.w)) + 0.20 * exp(-dot(p, p) * 7.0);
  }
  vec3 light = vec3(0.0);
  if (abs(vRest.z + 1.0) < 0.5) light = ${FLOOD} * vec3(1.0, 0.86, 0.66) * uNight * smoothstep(0.004, 0.0005, uSunLight.x) * 0.27 * pow(max(1.0 - dot(p, p) / 11.0, 0.0), 3.0) * max(open, 0.0);
  lay(vPos, smoothstep(-soft, soft, d), max(open, 0.0), light, vec3(0.0));
}
`;

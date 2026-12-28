/**
 * Whatever people have put into the street: kerbs, fences and aryks of a block, and all the
 * things that come in many copies. One shader for everything, by the number in STUFF.
 */
import { STREET } from './glsl.ts';
import { STUFF } from './mold.ts';
import { ALIVE } from './alive.ts';
import { FLAG, PRINT } from './print.ts';
import { WONDER, WONDER_HELP, WONDER_LAST, WONDER_PLACE, WONDER_SHAPE, WONDER_TOOLS } from './wonder-glsl.ts';

/** `${stuffTest.wood}` is the question whether this is wood, to be used after `if`. */
export const stuffTest = Object.fromEntries(STUFF.map((s, i) => [s, `(kind == ${i})`])) as Record<(typeof STUFF)[number], string>;

export const STILL_VERTEX = /* glsl */ `
in vec3 aPlace;
in vec4 aFace;            // normal, stuff
in vec2 aRun;             // metres along and up
in vec4 aTone;            // colour; random, or how much of it a thing chooses by itself
#ifdef THING
in vec4 aSpot;            // x, y, z from the anchor, turned clockwise from north
in vec4 aLook;            // size (less than nothing: it hangs on a wall), colour, two numbers with a meaning of their own
in vec4 aLean;            // how the ground under it rises to the east and to the north; how much wider and taller than its model it is
flat out vec4 vLook;
flat out float vRoll;     // metres along its way: a wheel turns with it
${WONDER_HELP}
#endif
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec4 uBlock;
uniform float uWrap;
uniform vec4 uSlot;
uniform float uPixel;     // how wide a pixel is, one metre away
out vec3 vPos;
out vec4 vAt;
out vec3 vNormal;
out vec3 vRun;            // metres along and up; height over its own foot, or over the corner of the block
out vec4 vTone;
flat out int vKind;
flat out float vPart;     // the fourth number of the tone as the model has it
void main() {
  int kind = int(aFace.w + 0.5);
  vec3 place = aPlace, face = aFace.xyz / 127.0;
#ifdef THING
  if ${stuffTest.flag} {
    // held at r.x = 0; the farther from there, the wider it swings
    float t = aRun.x * 3.3 - uTime * 3.4 + aSpot.x, wide = 0.11 * smoothstep(0.0, 1.4, aRun.x);
    place.y += (sin(t) + 0.35 * sin(t * 1.9 + aRun.y * 2.0)) * wide;
    place.z -= 0.10 * aRun.x * aRun.x * (0.7 + 0.3 * sin(uTime * 0.8 + aSpot.y));
    face = normalize(vec3(-(cos(t) * 3.3 + 2.19 * cos(t * 1.9 + aRun.y * 2.0)) * wide, face.y, 0.0));
  }
  if ${stuffTest.jet} place.z *= smoothstep(0.15, 0.6, uLeaf.a) * (0.94 + 0.06 * sin(uTime * 3.1 + aPlace.x * 7.0 + aPlace.y * 5.0));
${WONDER_SHAPE(stuffTest)}
  float s = sin(aSpot.w), c = cos(aSpot.w);
  mat2 turn = mat2(c, -s, s, c); // its front looks where aSpot.w says
  vec3 p = place * vec3(1.0 + aLean.z, 1.0, 1.0 + aLean.w);
  p.xy = turn * p.xy;
  p.z += dot(aLean.xy, p.xy);
  p = p * abs(aLook.x) + aSpot.xyz;
${WONDER_PLACE(stuffTest)}
  vNormal = vec3(turn * face.xy, face.z);
#else
  vec3 p = place;
  vNormal = face;
#endif
  vPart = aTone.a;
  if ${stuffTest.cable} {
    // never thinner than a pixel, else it would break up. Its normal says where it runs, r.x on which side of it we are
    vec3 way = uBlock.xyz + p - uEye;
    float thin = max(aTone.a * 0.05, 0.6 * uPixel * length(way));
    vPart = clamp(aTone.a * 0.05 / thin, 0.0, 1.0);
    vec3 off = cross(vNormal, way);
    p += off / max(length(off), 1e-4) * thin * aRun.x;
    vNormal = vec3(0.0, 0.0, 1.0);
  }
  vPos = uBlock.xyz + p;
  vRun = vec3(aRun, aPlace.z);
  vTone = vec4(aTone.rgb * aTone.rgb, aTone.a);
#ifdef THING
  vAt = vec4(vPos.xy * uWrap, p.xy);
  vLook = aLook;
  vRoll = dot(mod(uBlock.xy + aSpot.xy, 32.0) - 16.0, vec2(s, c));
  vec3 own = vec3(floor(aLook.y / 65536.0), mod(floor(aLook.y / 256.0), 256.0), mod(aLook.y, 256.0)) / 255.0;
  vTone = vec4(mix(vTone.rgb, vTone.rgb * own * own, aTone.a), fract(aLook.z * 0.137 + aLook.w * 0.391 + aSpot.w * 3.7));
  // two boards in one street do not show the same, two windows are not lit at the same time
  if (${stuffTest.poster} || ${stuffTest.pane}) vTone.a = hash(floor(uBlock.xy + aSpot.xy + 0.23) + 37.0 * floor(uBlock.z + aSpot.z + 0.23));
  if (aLook.x < 0.0) vRun.z += 9.0;
#else
  vAt = vec4(uSlot.xy + p.xy * uWrap, uSlot.zw + p.xy);
#endif
  vKind = kind;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#ifdef THING
${WONDER_LAST(stuffTest)}
#endif
  // the sun, the only eye here without perspective, finds no shade behind bars, nets, wires and clear glass
  if (projectionMatrix[3][3] > 0.5 && (${stuffTest.bars} || ${stuffTest.wire} || ${stuffTest.mesh} || ${stuffTest.cable} || ${stuffTest.jet} || (${stuffTest.pane} && aTone.a > 0.75))) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}
`;

export const STILL_FRAGMENT = /* glsl */ `
in vec3 vPos;
in vec4 vAt;
in vec3 vNormal;
in vec3 vRun;
in vec4 vTone;
flat in int vKind;
flat in float vPart;
#ifdef THING
#define ROLLS
flat in vec4 vLook;
flat in float vRoll;
#endif
out vec4 fragColour;
${STREET}

/** Concrete of posts and kerbs: its pits are smaller than those of a pavement. */
const float FINE_M = 1.25;
/** How much of a pixel p metres wide is covered by a strip 2 w wide whose middle is d away. */
float strip(float d, float w, float p) { return clamp((min(d + p * 0.5, w) - max(d - p * 0.5, -w)) / p, 0.0, 1.0); }
/** The same for a strip in the middle of every gap: however far away, never more or less than there is. */
float strips(float x, float gap, float w, float p) {
  vec2 e = (x + vec2(0.5, -0.5) * p) / gap, k = floor(e);
  vec2 sum = 2.0 * w * k + clamp((e - k - 0.5) * gap + w, 0.0, 2.0 * w);
  return clamp((sum.x - sum.y) / p, 0.0, 1.0);
}
/** Crystals of granite, a finger wide and less; their mean where they are smaller than a pixel. */
float grains(vec2 p, float px) {
  vec2 a = vec2(0.80 * p.x - 0.60 * p.y, 0.60 * p.x + 0.80 * p.y);
  return mix(0.62 * hash(floor(a / 0.011)) + 0.38 * hash(floor(p / 0.0053) + 17.0), 0.5, smoothstep(0.003, 0.010, px));
}
/** Stones that a river has made round, none wider than \`size\` metres: which way a point of them looks, its height 0..1, a number for each. */
vec4 stones(vec2 p, float size, float px) {
  p /= size;
  // no two of them are round in the same way
  p += (textureLod(uNoise, p * 0.21, 3.0).xy - 0.5) * 0.55;
  vec2 c = floor(p), f = p - c;
  vec4 best = vec4(0.0);
  for (int k = 0; k < 9; k++) {
    vec2 o = vec2(float(k % 3), float(k / 3)) - 1.0;
    float a = hash(c + o), b = hash(c + o + 31.7);
    vec2 d = f - o - 0.2 - 0.6 * vec2(a, b);
    d = vec2(d.x * (0.75 + 0.3 * b) + d.y * 0.7 * (a - 0.5), d.y * (0.95 + 0.4 * a));
    float wide = 0.16 + 0.44 * fract(a * 17.3 + b * 5.1), h = 1.0 - dot(d, d) / (wide * wide);
    if (h > best.z) best = vec4(d / wide, h, fract(a * 43.7 + b));
  }
  best.z = sqrt(best.z);
  return mix(best, vec4(0.0, 0.0, 0.45, 0.5), smoothstep(0.12, 0.45, px / size));
}
/** Granite, most of it grey, some of it red, and a dark stone among them. */
vec3 pebble(float luck) { return mix(mix(vec3(0.135, 0.130, 0.120), vec3(0.235, 0.225, 0.208), fract(luck * 7.0)), luck > 0.86 ? vec3(0.172, 0.134, 0.114) : vec3(0.082, 0.079, 0.074), step(0.72, luck)); }
/** The grass of the hills, in the colours landAt() gives them on the map. */
vec3 meadow() {
  vec4 broad = textureLod(uNoise, vPos.xy / 1700.0, 0.0), mid = textureLod(uNoise, vPos.xy / 430.0 + 0.37, 0.0), fine = textureLod(uNoise, vPos.xy / 120.0 + 0.71, 0.0), land = mapAt(vPos.xy);
  float height = vPos.z + (broad.z - 0.5) * 420.0 + (mid.z - 0.5) * 160.0;
  vec3 grass = mix(uGrass.rgb, uMeadow.rgb, smoothstep(1050.0, 1900.0, height)) * (0.70 + 0.60 * broad.w);
  grass = mix(grass, grass * vec3(1.45, 1.16, 0.90), smoothstep(0.50, 0.80, mid.z) * 0.6);
  grass = mix(grass, mix(uLeaf.rgb, uLeaf2.rgb, 0.5) * 1.35, uLeaf.a * max(land.r * 0.75, smoothstep(0.50, 0.30, broad.w * 0.5 + mid.z * 0.5) * 0.55) * (1.0 - uMeadow.w));
  vec3 needles = mix(mix(uLeaf.rgb, uLeaf2.rgb, step(0.62, fine.z)) * (0.55 + 0.7 * fine.w), vec3(0.021, 0.042, 0.026), smoothstep(1150.0, 1500.0, height));
  grass = mix(grass, mix(vec3(0.022, 0.034, 0.036), needles, max(uLeaf.a, 0.35)), (0.35 + 0.45 * fine.z) * smoothstep(0.1, 0.6, land.r) * 0.55);
  vec3 yards = mix(vec3(0.150, 0.122, 0.092), mix(uGrass.rgb * 0.95, lawnGreen(), uLeaf.a * 0.75) * (0.80 + 0.45 * broad.w), smoothstep(0.20, 0.50, fine.z * 0.5 + mid.w * 0.5));
  yards = mix(cityFloor(), yards, 0.85 * (1.0 - snowAt(350.0, 0.5)) * (1.0 - smoothstep(0.10, 0.45, land.a)));
  return mix(grass, yards * (0.75 + 0.5 * fine.w), cityAt(vPos.xy, land.a) * (1.0 - land.r * 0.7));
}
/** The noise of the city, one picture every \`size\` metres of r. */
vec4 cloud(vec2 p, vec2 size) { return textureGrad(uNoise, p / size, gStepX / size, gStepY / size); }
/** What a smooth surface sees: the sky, trees and houses that stand before it, the ground. */
vec3 around(vec3 d, vec3 lamps) {
  float roofs = 0.05 + 0.42 * textureLod(uNoise, d.xy * 0.45 + vPos.xy / 900.0, 1.0).z;
  vec3 low = mix(uDown * 0.9, uUp * 0.13 + uDown * 0.18, smoothstep(-0.10, 0.02, d.z)) + lamps * 0.10;
  return mix(low, skyColour(vec3(d.xy, max(d.z, 0.02))), smoothstep(roofs - 0.05, roofs + 0.05, d.z));
}
#ifdef THING
${PRINT}
${FLAG}
${WONDER_TOOLS}
#endif

void main() {
  int kind = vKind;
  vec3 n = vNormal / max(length(vNormal), 1e-4) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 way = vPos - uEye;
  float far = length(way);
  vec3 look = way / max(far, 1e-3);
  vec2 r = vRun.xy;
  vec2 stepX = dFdx(r), stepY = dFdy(r);
  vec2 px = max(vec2(length(vec2(stepX.x, stepY.x)), length(vec2(stepX.y, stepY.y))), 1e-4);
  bool flat_ = n.z > 0.7;
  vec2 q = r;
  steps(q);
  // where r.x and r.y run on this face
  vec3 near = vec3(vAt.zw, vRun.z);
  vec3 ax = cross(dFdy(near), n), ay = cross(n, dFdx(near));
  vec3 side = ax * stepX.x + ay * stepY.x, rise = ax * stepX.y + ay * stepY.y;
  side /= max(length(side), 1e-9);
  rise /= max(length(rise), 1e-9);
  float detail = 1.0 - smoothstep(12.0, 60.0, far);
  float facing = max(-dot(look, n), 0.0);
  vec3 body = vTone.rgb;
  float cover = 1.0;
  float gloss = 0.0;        // 0 = chalk, 1 = a mirror
  float metal = 0.0;        // shines in its own colour and has no other
  vec2 bend = vec2(0.0);    // slope along r.x and r.y
  float hollow = 1.0;
  vec3 shine = vec3(0.0);   // light of its own
  float soak = 1.0;         // how much darker it gets in the rain
  float settles = 1.0;      // whether snow and dust stay on it
#ifdef THING
  float up = vRun.z;
#else
  float up = max(r.y - 0.2, 0.0);
#endif
  float lies = snowAt(vPos.z, 0.5);
  float runs = smoothstep(0.15, 0.5, uLeaf.a) * (1.0 - lies); // water: only as long as there are leaves

  if ${stuffTest.paint} {
    // worn by wheels, more at some places than at others
    vec4 a = relief(ASPHALT, ASPHALT_M, q);
    float worn = textureLod(uNoise, vPos.xy / 2.3, 0.0).w * 0.6 + textureLod(uNoise, vPos.xy / 19.0, 0.0).z * 0.5;
    cover = smoothstep(0.95, 0.55, worn + (a.w - 0.5) * 0.5 * detail) * (0.55 + 0.45 * vTone.a);
    cover *= 1.0 - 0.75 * lies;
    bend = a.xy * 0.7;
    settles = 0.0;
    up = 1.0;
  } else if ${stuffTest.water} {
    // in a basin it only trembles; in an aryk it is in a hurry
#ifdef THING
    bool still_ = true, lake = false;
#else
    bool still_ = vPart > 0.5, lake = still_ && vPart < 0.8;
    if (!still_ && runs < 0.5) discard;
#endif
    vec2 flow = still_ ? r + vec2(0.07, 0.05) * uTime : vec2(r.x * 0.55 - uTime * 0.75, r.y * 1.4);
    // from the shore one looks over hundreds of these waves: they must not stand in rows
    if (lake) flow += (textureLod(uNoise, r / 61.0, 3.0).xy - 0.5) * 5.0;
    float quick = still_ ? 0.8 : 1.0;
    vec4 a = textureLod(uNoise, flow / 1.9, 0.0), b = textureLod(uNoise, flow / 0.7 + vec2(-uTime * 0.21, 0.3), 0.0);
    vec3 top = normalize(vec3(((a.xy - 0.5) * 0.30 + (b.xy - 0.5) * 0.34) * quick * (0.3 + 0.7 * detail), 1.0));
    float f = 0.03 + 0.97 * pow(clamp(1.0 - dot(-look, top), 0.0, 1.0), 5.0);
    float key = shadowAt(vPos, vec3(0.0, 0.0, 1.0)) * cloudShade(vPos);
    vec3 lamps = lampsAt(vAt.xy, 0.0), light = daylight(vec3(0.0, 0.0, 1.0), 0.8, key, 0.6) + lamps;
    vec3 back = reflect(look, top), c = mix(vTone.rgb * light, around(vec3(back.xy, abs(back.z)), lamps), f);
    // a glitter of the sun, some foam
    c += uSunLight * key * pow(max(dot(back, uSun), 0.0), 220.0) * 1.6;
    float froth = still_ ? textureLod(uNoise, flow * 0.6 - uTime * 0.04, 1.0).w * 0.9 : textureLod(uNoise, flow * vec2(0.30, 2.0) + vec2(-uTime * 0.10, 0.0), 2.0).w;
    c += light * (lake ? 0.025 : still_ ? 0.05 : 0.09) * smoothstep(0.45, 0.95, froth + (a.z - 0.5) * 0.5) * quick * detail;
    // lamps under the water; in winter the bowl is empty, or full of snow
    if (still_ && !lake) c = mix(mix(vTone.rgb * 2.5, SNOW, lies) * light, c + vTone.rgb * vec3(1.2, 1.9, 2.3) * uNight * uDim * (0.2 + 3.2 * a.w * a.w * b.w), runs);
    // a lake has no lamps; it freezes, and the wind leaves some of the ice bare
    if (lake) c = mix(c, mix(vec3(0.34, 0.43, 0.49), SNOW, smoothstep(0.30, 0.55, textureLod(uNoise, r / 29.0, 0.0).w * 0.7 + a.w * 0.3)) * light, lies);
    fragColour = vec4(air(c, vPos), 1.0);
    return;
  } else if ${stuffTest.sheet} {
    // sheet steel, bent into a rib every 14 cm, sold 115 cm wide
    vec2 bent = (fract(vec2(r.x + 0.021, r.x - 0.049) / 0.14) - 0.5) * 0.14 / 0.015;
    vec2 round_ = mix(vec2(1.0), 1.5 * max(1.0 - bent * bent, 0.0), smoothstep(0.012, 0.004, px.x));
    float rib = strips(r.x + 0.021, 0.14, 0.015, px.x) * round_.x - strips(r.x - 0.049, 0.14, 0.015, px.x) * round_.y;
    float low = strips(r.x - 0.084, 0.14, 0.022, px.x);
    vec4 a = cloud(r, vec2(4.6)), b = cloud(r + 0.3, vec2(1.9));
    bend = vec2(-rib * 0.34, 0.0) + (cloud(r, vec2(2.7)).xy - 0.5) * vec2(0.10, 0.16);
    body *= (0.90 + 0.12 * hash(vec2(floor(r.x / 1.15), 3.0)) + 0.14 * (a.z - 0.5)) * mix(1.0, 0.86, low);
    body *= 1.0 - 0.45 * strips(r.x, 1.15, 0.0025, px.x);
    // bleached by the sun on top, scratched and rusty at the foot
    body = mix(body, vec3(dot(body, vec3(0.33))) * 1.25 + 0.02, 0.22 * smoothstep(0.6, 2.2, r.y));
    float rust = smoothstep(0.60, 0.78, b.w) * smoothstep(0.75, 0.1, r.y);
#ifdef THING
    rust *= 0.3;
#endif
    body = mix(body, vec3(0.115, 0.055, 0.030), rust * 0.65);
    gloss = 0.34 * (1.0 - rust);
    soak = 0.35;
  } else if ${stuffTest.bars} {
    // square bars
    float slant = min(abs(dot(look, side)) / max(facing, 0.12), 5.0) * 0.35;
    cover = strips(r.x, 0.125, 0.0085 * (1.0 + slant), px.x);
    bend.x = clamp((fract(r.x / 0.125) - 0.5) * 0.125 / 0.0085, -1.0, 1.0) * 0.8 * smoothstep(0.012, 0.004, px.x);
    body *= 0.85 + 0.3 * hash(vec2(floor(r.x / 0.125), 5.0)) * detail;
    gloss = 0.42;
    settles = 0.4;
  } else if ${stuffTest.wire} {
    // a net of 55 mm
    vec2 d = vec2(r.x + r.y, r.x - r.y) * 0.7071;
    float thin = length(px) * 0.75;
    cover = 1.0 - (1.0 - strips(d.x, 0.055, 0.0016, thin)) * (1.0 - strips(d.y, 0.055, 0.0016, thin));
    gloss = 0.35; metal = 0.4;
    settles = 0.3;
  } else if ${stuffTest.mesh} {
    // rods welded into squares of 5 cm
    cover = 1.0 - (1.0 - strips(r.x, 0.05, 0.0026, px.x)) * (1.0 - strips(r.y, 0.05, 0.0026, px.y));
    gloss = 0.35;
    settles = 0.0;
  } else if (${stuffTest.brick} || ${stuffTest.pillar}) {
    // a pillar without red in it is made of concrete
    bool clay = ${stuffTest.brick} || vTone.r > vTone.g * 1.4;
    float layer = clay ? BRICK : CONCRETE, size = clay ? BRICK_M : FINE_M;
    vec4 b = relief(layer, size, q), a = cloud(r, vec2(5.3));
    body *= stuff(layer, size, q) * (0.88 + 0.24 * a.z);
    if (clay) body = mix(body, vec3(dot(body, vec3(0.45, 0.45, 0.10))) * vec3(1.12, 0.98, 0.88), 0.38) * 0.80;
    // salt comes out of old bricks
    body = mix(body, vec3(0.40, 0.37, 0.33), smoothstep(0.62, 0.85, a.w) * smoothstep(1.0, 0.1, up) * 0.35 * float(clay));
    bend = b.xy * (clay ? 0.7 : 0.4); hollow = mix(1.0, b.z, clay ? 0.8 : 0.5);
  } else if ${stuffTest.diamond} {
    // the concrete panel that every factory of the Union was fenced with: four metres of pyramids
    float x = fract(r.x / 4.0) * 4.0;
    vec2 u = vec2(x / 0.50, (r.y - 0.12) / 0.44), f = fract(vec2(u.x + u.y, u.x - u.y)) - 0.5;
    float inside = step(0.22, x) * step(x, 3.78) * step(0.42, r.y) * (1.0 - smoothstep(0.06, 0.22, max(px.x, px.y)));
    vec4 b = relief(CONCRETE, FINE_M, r);
    // every pyramid has four sides; where two of them meet the edge is as soft as a pixel
    vec2 soft = vec2(clamp(f.x / 0.03, -1.0, 1.0), clamp(f.y / 0.03, -1.0, 1.0));
    bend = mix(vec2(1.0, -1.0) * soft.y, vec2(soft.x), smoothstep(-0.03, 0.03, abs(f.x) - abs(f.y))) * 0.19 * inside + b.xy * 0.3;
    hollow = mix(1.0, b.z, 0.5);
    body *= stuff(CONCRETE, FINE_M, r) * (0.84 + 0.22 * hash(vec2(floor(r.x / 4.0), 9.0)) + 0.18 * (cloud(r, vec2(6.1)).z - 0.5));
    body *= mix(1.0, 0.80 + 0.24 * smoothstep(0.0, 0.20, 0.5 - max(abs(f.x), abs(f.y))), inside) * (1.0 - 0.75 * strips(r.x - 2.0, 4.0, 0.014, px.x));
    // rain has run down here for forty years
    body *= 1.0 - 0.30 * smoothstep(0.50, 0.75, cloud(r, vec2(0.9, 9.0)).w) * smoothstep(0.6, 2.2, r.y);
  } else if ${stuffTest.wood} {
    // planks, nailed up on end
    float luck = hash(vec2(floor(r.x / 0.12), 7.0));
    vec4 a = cloud(vec2(r.x + luck * 0.31, r.y + luck * 5.0), vec2(0.21, 3.1));
    body *= (0.66 + 0.22 * luck) * mix(1.0, 0.74 + 0.48 * a.w, 0.25 + 0.75 * detail);
    // grey where nobody has painted it for years
    body = mix(body, vec3(0.140, 0.130, 0.117), 0.25 + 0.45 * smoothstep(0.35, 0.8, vTone.a) + 0.2 * smoothstep(1.2, 2.2, r.y));
    body *= 1.0 - 0.85 * strips(r.x + 0.06, 0.12, 0.004, px.x);
    bend.x = (luck - 0.5) * 0.08 + (a.x - 0.5) * 0.25;
    gloss = 0.12;
  } else if ${stuffTest.slat} {
    // a board along r.x, planed and varnished, worn where people sit
    vec4 a = cloud(vec2(r.x, r.y + vTone.a * 3.0), vec2(1.9, 0.11)), b = cloud(r, vec2(0.8, 0.35));
    body *= mix(1.0, 0.66 + 0.68 * a.w, 0.3 + 0.7 * detail);
    body = mix(body, vec3(dot(body, vec3(0.4))) + vec3(0.030, 0.026, 0.020), smoothstep(0.50, 0.80, b.z) * 0.55);
    bend.y = (a.y - 0.5) * 0.5;
    gloss = 0.34 * (1.0 - 0.6 * smoothstep(0.45, 0.8, b.z));
  } else if ${stuffTest.hedge} {
    // elm, cut every June
    vec4 a = cloud(r, vec2(2.9)), l = relief(LITTER, 0.62, r), m = relief(LITTER, 0.40, r + 0.31);
    float leaf = max(l.w, m.w * 0.9), full = smoothstep(0.05, 0.5, uLeaf.a), deep = smoothstep(0.02, 0.45, leaf + (a.z - 0.5) * 0.3);
    vec3 green = mix(uLeaf.rgb, uLeaf2.rgb, clamp(a.w * 1.4 - 0.4, 0.0, 1.0)) * 1.75;
    float bare = cloud(r + 0.2, vec2(0.075, 0.42)).w * 0.6 + cloud(r, vec2(0.21, 0.13)).w * 0.4;
    vec3 twigs = vec3(0.105, 0.082, 0.062) * (0.3 + 1.4 * bare);
    body = mix(twigs, green * (0.45 + 0.75 * deep) * mix(0.9, 1.6 * dot(stuff(LITTER, 0.62, r), vec3(0.33)), detail), full);
    // sprigs stick out where one looks along it
    float ragged = 1.0 - smoothstep(0.02, 0.42, facing + leaf * 0.45 - 0.10);
    cover = mix(max(smoothstep(0.34, 0.50, bare + 0.06 * a.z), lies * smoothstep(0.35, 0.75, n.z)), 1.0 - max(0.9 * (1.0 - smoothstep(0.0, 0.10, leaf + a.w * 0.35 - 0.12)) * detail, ragged), full);
    bend = (l.xy + m.xy) * 0.8 + (a.xy - 0.5) * 0.8;
    hollow = 0.55 + 0.45 * deep;
    settles = 0.15 + 0.65 * smoothstep(0.2, 0.7, n.z);
    // leaves look everywhere, and a little more upwards
    n = normalize(n + vec3(0.0, 0.0, 0.45));
  } else if ${stuffTest.aryk} {
    // troughs of concrete three metres long; r.y runs over the edge, down, along the bed and up again
    float down = clamp(min(r.y - 0.09, 1.41 - r.y), 0.0, 0.44), bed = smoothstep(0.42, 0.44, down), deep = smoothstep(0.0, 0.05, down);
    vec4 b = relief(CONCRETE, FINE_M, r), a = cloud(r, vec2(1.7, 0.9));
    body *= stuff(CONCRETE, FINE_M, r) * (0.86 + 0.20 * hash(vec2(floor(r.x / 3.0), 2.0)));
    body *= 1.0 - 0.7 * strips(r.x - 1.5, 3.0, 0.008, px.x);
    bend = b.xy * 0.4; hollow = mix(1.0, b.z, 0.5);
    // moss at the line of the water, silt on the bed
    float mark = smoothstep(0.16, 0.30, down + (a.w - 0.5) * 0.14);
    body = mix(body, mix(vec3(0.085, 0.080, 0.058), vec3(0.052, 0.072, 0.026), smoothstep(0.4, 0.7, a.z)), deep * mark * 0.85);
    body = mix(body, vec3(0.105, 0.090, 0.066) * stuff(SOIL, SOIL_M, r), bed * 0.8);
    // leaves gather where no water takes them away
    float dead = bed * smoothstep(0.02, 0.5, uMeadow.w) * smoothstep(0.35, 0.6, relief(LITTER, LITTER_M, r).w + a.z * 0.5) * (1.0 - 0.6 * runs);
    body = mix(body, mix(vec3(0.20, 0.125, 0.045), vec3(0.11, 0.055, 0.028), a.w) * 1.3 * stuff(LITTER, LITTER_M, r), dead);
    float ice = bed * lies * smoothstep(0.55, 0.35, a.z);
    gloss = 0.8 * ice;
    settles = 1.0 - ice;
    hollow *= mix(1.0, 0.38, smoothstep(0.02, 0.42, down));
    // against the outer side of the rim snow is heaped as high as it is
    up = down > 0.0 ? 1.0 : 0.0;
  } else if ${stuffTest.slab} {
    // the bank of a river: r.x along it, r.y down from its edge; vTone.r * 8 - 0.6 = metres to the water, vPart = 0 slabs of concrete, 1 stones and earth
    vec4 a = textureLod(uNoise, vAt.zw / 7.3, 0.0), b = textureLod(uNoise, vAt.zw / 1.9 + 0.4, 0.0);
    float high = vTone.r * 8.0 - 0.6, wild = smoothstep(0.3, 0.7, vPart + (a.w - 0.5) * 0.7), wet_ = smoothstep(0.75, 0.05, high + (b.z - 0.5) * 0.4);
    // round a corner its lines would run together: one cast wall there, no slabs; stones and earth follow no lines at all
    float square = smoothstep(0.75, 0.45, abs(dot(side, rise)));
    bool free = n.z > 0.6 && (square < 0.5 || wild > 0.5);
    vec2 slab = vec2(r.x / 3.0, r.y / 1.5), o = free ? vAt.zw : square > 0.5 || wild > 0.5 ? r : vec2(vAt.z - vAt.w, vRun.z);
    if (free) { side = vec3(1.0, 0.0, 0.0); rise = vec3(0.0, 1.0, 0.0); }
    vec4 c = relief(CONCRETE, FINE_M, o);
    float joint = max(strips(r.x + 1.5, 3.0, 0.014, px.x), strips(r.y + 0.75, 1.5, 0.012, px.y)) * square;
    vec3 cement = vec3(0.265, 0.255, 0.235) * stuff(CONCRETE, FINE_M, o) * (0.78 + 0.26 * mix(0.5, hash(floor(slab) + 3.0), square) + 0.22 * (b.z - 0.5));
    cement *= 1.0 - 0.26 * smoothstep(0.50, 0.80, cloud(o, vec2(0.8, 8.0)).w) * smoothstep(0.30, 0.65, a.z);
    cement *= 1.0 - 0.62 * joint;
    // grass takes the joints first
    vec2 gap = abs(fract(slab + 0.5) - 0.5) * vec2(3.0, 1.5);
    float weed = smoothstep(0.13, 0.02, min(gap.x, gap.y) + (b.w - 0.5) * 0.16) * smoothstep(0.46, 0.66, a.z + (b.w - 0.5) * 0.4) * square;
    vec3 turf_ = stuff(GRASS, GRASS_M, o), grass = mix(uGrass.rgb * 0.95, lawnGreen(), uLeaf.a * 0.75) * turf_ * (0.8 + 0.4 * b.z);
    cement = mix(cement, grass * 0.85, weed * 0.85);
    cement = mix(cement, mix(vec3(0.080, 0.078, 0.062), vec3(0.055, 0.072, 0.032), smoothstep(0.4, 0.7, b.w)), wet_ * 0.72);
    body = cement;
    bend = c.xy * 0.4;
    hollow = mix(1.0, c.z, 0.5);
    if (wild > 0.0) {
      vec4 s = stones(o, 0.62, max(px.x, px.y)), t = stones(o + 5.0, 0.21, max(px.x, px.y)), e = relief(SOIL, SOIL_M, o);
      float big = smoothstep(0.02, 0.12, s.z) * step(0.35, hash(vec2(s.w, 3.0))), small = smoothstep(0.05, 0.3, t.z) * smoothstep(0.35, 0.6, b.z + 0.25 * wet_);
      vec3 bank = vec3(0.165, 0.138, 0.108) * stuff(SOIL, SOIL_M, o) * (0.8 + 0.5 * a.z), skin = stuff(CONCRETE, 0.55, o);
      bank = mix(bank, mix(pebble(t.w) * skin, bank, 0.25), small);
      grass = mix(grass, meadow() * mix(vec3(1.0), turf_, 0.9) * 1.05, smoothstep(1090.0, 1200.0, vPos.z));
      // grass comes down from the edge, and where a shore is wide it covers all that no flood reaches
      float turf = smoothstep(0.44, 0.64, a.w * 0.40 + b.w * 0.42 + 0.48 * max(smoothstep(1.5, 0.0, r.y), smoothstep(1.6, 4.0, high) * smoothstep(2.0, 5.0, r.y))) * (1.0 - wet_);
      bank = mix(bank, grass, turf);
      bank = mix(bank, pebble(s.w) * skin, big * (1.0 - max(0.6, smoothstep(2.0, 4.0, high)) * turf));
      body = mix(body, bank * (1.0 - 0.35 * wet_), wild);
      bend = mix(bend, mix(mix(e.xy * 0.6, t.xy * 0.6, small), s.xy * 0.8, big), wild);
      hollow = mix(hollow, mix(mix(e.z, 0.45 + 0.55 * t.z, small), 0.35 + 0.65 * s.z, big), wild);
    }
    hollow *= mix(1.0, 0.62, smoothstep(0.0, 3.2, r.y) * smoothstep(0.98, 0.86, n.z));
    gloss = 0.25 * wet_;
    settles = 0.85 * (1.0 - 0.7 * wet_);
    up = 1.0;
  } else if ${stuffTest.bed} {
    // the bottom of a river: r.x downstream, r.y from its middle to the right. vTone: half of its width / 32, how wild it is, how steep; vPart = 1 water only, over a sill
    float wide = vTone.r * 32.0, wild = vTone.g, steep = vTone.b, falls = step(n.z, 0.6), full = smoothstep(0.15, 0.6, uLeaf.a);
    vec4 broad_ = textureLod(uNoise, vec2(r.x / 37.0, 0.37), 0.0), fine_ = textureLod(uNoise, vec2(r.x / 9.0, r.y / 9.0), 0.0);
    // it takes the easiest way, and in winter there is little of it
    float share = mix(mix(0.40, 0.62, full), mix(0.60, 0.86, full), wild), half_ = max(wide * share * (0.8 + 0.4 * broad_.w), 0.16);
    float off = r.y - (broad_.z - 0.5) * 2.0 * max(wide - half_, 0.0), shore = half_ - abs(off) + (fine_.z - 0.5) * 0.5 * min(half_, 1.2);
    vec4 s = stones(r, 0.55, max(px.x, px.y)), t = stones(r + 3.0, 0.17, max(px.x, px.y)), e = relief(SOIL, SOIL_M, r);
    float big = smoothstep(0.02, 0.12, s.z) * step(mix(0.62, 0.25, wild), hash(vec2(s.w, 5.0))), small = smoothstep(0.05, 0.3, t.z) * smoothstep(0.30, 0.55, fine_.w + 0.2 * wild);
    float deep = min(shore * 0.32, 0.34) - max(big * s.z * 0.20, small * t.z * 0.05), wet_ = max(smoothstep(-0.005, 0.02, deep), falls * smoothstep(0.0, 0.2, shore));
    if (vPart > 0.5 && shore < 0.05) discard;
    vec3 dry = vec3(0.190, 0.165, 0.132) * stuff(SOIL, SOIL_M, r) * (0.75 + 0.5 * fine_.z);
    vec3 skin = stuff(CONCRETE, 0.55, r);
    dry = mix(dry, mix(pebble(t.w) * skin, dry, 0.38 - 0.3 * wild), small);
    // what the last flood has left has begun to grow
    float green = smoothstep(0.62, 0.80, fine_.w * 0.7 + e.w * 0.3 + 0.32 * smoothstep(0.4, 1.8, -shore) - 0.35 * wild) * (1.0 - small * 0.7);
    dry = mix(dry, mix(uGrass.rgb * 0.95, lawnGreen(), uLeaf.a * 0.7) * stuff(GRASS, GRASS_M, r) * 0.8, green);
    dry = mix(dry, pebble(s.w) * skin, big);
    dry *= 1.0 - 0.45 * smoothstep(-0.10, 0.0, deep);
    // clear where it is shallow, grey green where it is not
    float quick = 0.55 + 0.9 * sqrt(steep);
    vec2 eddy = r + (textureLod(uNoise, vec2(r.x - uTime * quick * 0.8, r.y) / 5.3, 1.0).xy - 0.5) * 1.5;
    vec4 w1 = textureLod(uNoise, vec2(eddy.x * 0.55 - uTime * quick, eddy.y * 0.9) / 1.7, 0.0), w2 = textureLod(uNoise, vec2(eddy.x * 0.8 - uTime * quick * 1.6, eddy.y * 1.1) / 0.62 + 0.3, 0.0);
    vec3 stream = mix(dry * vec3(0.62, 0.70, 0.66), vec3(0.052, 0.078, 0.070), smoothstep(0.0, 0.30, deep));
    float froth = textureLod(uNoise, vec2(eddy.x * 0.26 - uTime * quick * 0.45, eddy.y * 0.40), 0.0).w * 0.62 + w1.w * 0.30 + w2.w * 0.22, white_ = smoothstep(0.74 - 0.32 * sqrt(steep), 1.02, froth + 0.26 * smoothstep(0.07, 0.0, deep) * (0.3 + steep) + 0.75 * vTone.a * step(vPart, 0.5));
    float streak = textureLod(uNoise, vec2(r.x * 0.22 - uTime * 1.1, r.y * 1.7), 0.0).w * 0.6 + textureLod(uNoise, vec2(r.x * 0.5 - uTime * 1.9, r.y * 4.1), 0.0).w * 0.5;
    white_ = mix(white_, 0.35 + 0.65 * smoothstep(0.30, 0.80, streak), max(falls, step(0.5, vPart) * 0.4));
    stream = mix(stream, vec3(0.52, 0.58, 0.59), white_ * 0.82);
    // ice grows from the banks
    float ice = lies * wet_ * (1.0 - falls) * smoothstep(0.75, 0.35, shore / half_ + (fine_.w - 0.5) * 0.5);
    stream = mix(stream, vec3(0.42, 0.50, 0.56), ice);
    body = mix(dry, stream, wet_);
    vec2 ripple = ((w1.xy - 0.5) * 0.55 + (w2.xy - 0.5) * 0.55) * (0.6 + 0.8 * steep) * (1.0 - ice);
    bend = mix(mix(mix(e.xy * 0.6, t.xy * 0.6, small), s.xy * 0.8, big), ripple, wet_);
    hollow = mix(mix(mix(e.z, 0.45 + 0.55 * t.z, small), 0.35 + 0.65 * s.z, big), 1.0, wet_) * 0.72;
    gloss = wet_ * mix(0.92, 0.25, white_);
    soak = 1.0 - wet_;
    settles = 1.0 - wet_ * (1.0 - 0.7 * ice);
    up = 1.0;
  } else if ${stuffTest.granite} {
    vec4 b = relief(CONCRETE, FINE_M, r);
    body *= stuff(CONCRETE, FINE_M, r) * (0.72 + 0.56 * grains(r, max(px.x, px.y)));
#ifdef THING
    if (vPart > 0.9) {
      // a boulder: cracks and dents, lichen on its back, silt on its foot
      vec4 a = textureLod(uNoise, r / 1.7 + vTone.a * 7.0, 0.0), d = textureLod(uNoise, r / 0.43 + vTone.a * 3.0, 0.0), c = textureLod(uNoise, vec2(r.x * 0.5 + r.y, r.y * 0.5 - r.x) / 0.9, 0.0);
      body *= (0.62 + 0.55 * a.z + 0.30 * (d.z - 0.5)) * (1.0 - 0.55 * smoothstep(0.035, 0.0, abs(c.w - 0.5)) * detail);
      body = mix(body, vec3(0.115, 0.120, 0.070), 0.55 * smoothstep(0.52, 0.72, a.w * 0.6 + d.w * 0.4) * smoothstep(0.1, 0.7, n.z));
      body = mix(body, vec3(0.105, 0.092, 0.074), 0.6 * smoothstep(0.22, -0.10, vRun.z + (d.w - 0.5) * 0.2));
      bend = (a.xy - 0.5) * 0.9 + (d.xy - 0.5) * 0.8;
    }
#endif
#ifndef THING
    // kerb stones a metre long, no two of the same grey
    body *= 0.86 + 0.26 * hash(vec2(floor(r.x), 4.0));
    body *= 1.0 - 0.62 * strips(r.x + 0.5, 1.0, 0.005, px.x);
    body = mix(body, vec3(0.13, 0.118, 0.10), smoothstep(0.22, 0.05, r.y) * 0.55);
    up = 0.35 + r.y;
#endif
    bend += b.xy * 0.35; hollow = mix(1.0, b.z, 0.5);
    gloss = 0.10;
  } else if ${stuffTest.polish} {
    // granite again, ground until one sees the sky in it
    body *= (0.50 + 1.0 * grains(r, max(px.x, px.y))) * (0.90 + 0.20 * cloud(r, vec2(1.9)).z);
    gloss = 0.90;
    soak = 0.3;
  } else if ${stuffTest.bronze} {
    // dark where the rain does not come, green where it runs down
    vec4 a = cloud(r, vec2(0.9, 1.7)), b = cloud(r + 0.2, vec2(0.23));
    float green = smoothstep(0.44, 0.78, a.w * 0.7 + b.w * 0.3) * (0.40 + 0.60 * smoothstep(-0.2, 0.6, n.z));
    body = mix(body, vec3(0.070, 0.120, 0.092), green * 0.60);
    bend = (b.xy - 0.5) * 0.30;
    metal = 0.75 * (1.0 - 0.8 * green);
    gloss = 0.52 * (1.0 - 0.7 * green);
    soak = 0.3;
  } else if ${stuffTest.pane} {
    // the fourth number of its tone: 0 = dark inside, 0.3 = a lamp burns there every night, 1 = it stands free and one looks through
    float through = step(0.75, vPart);
    body = vTone.rgb * 0.10;
    cover = mix(1.0, clamp(0.25 + 0.75 * smoothstep(0.02, 0.6, pow(1.0 - facing, 4.0)), 0.0, 1.0), through);
    bend = (cloud(r, vec2(3.1)).xy - 0.5) * 0.030;
    gloss = 1.0;
    settles = 0.25;
#ifdef THING
    // somebody is still there: a room two metres deep, its lamps under the ceiling, something dark at the back wall
    float there = max(step(0.52, vTone.a), step(0.2, vPart)) * (1.0 - through);
    vec2 deep = r + vec2(dot(look, side), dot(look, rise)) / max(facing, 0.30) * 2.0;
    float no = floor(deep.x / 0.74), tall = 0.5 + 1.3 * hash(vec2(no, 3.0)), blur = 0.03 + px.y;
    float stands = smoothstep(blur, -blur, deep.y - tall) * step(0.3, hash(vec2(no, 8.0)));
    float bright = mix(0.20 + 0.34 * smoothstep(0.0, 2.8, deep.y), 0.07 + 0.10 * hash(vec2(no, floor(deep.y / 0.31))), stands);
    shine = mix(vec3(1.0, 0.70, 0.40), vec3(0.80, 0.86, 0.95), step(0.85, vTone.a)) * there * uNight * uDim * bright * smoothstep(0.0, 0.5, facing);
#endif
  } else if ${stuffTest.glow} {
    // by day the milky glass before the lamp
    body = vTone.rgb * 0.7 * (1.0 - uNight);
    shine = vTone.rgb * 4.2 * uNight * uDim;
    gloss = 0.6;
    settles = 0.3;
  } else if ${stuffTest.cable} {
    cover = max(vPart, 0.26);
    settles = 0.0;
#ifdef THING
  } else if ${stuffTest.poster} {
    body = print(clamp(r, 0.0, 1.0), max(vTone.r * 4.0, 0.1), vTone.g, vTone.a, max(px.y, px.x * vTone.r * 4.0)) * 0.92;
    shine = body * vTone.b * uNight * uDim * 1.25;
    gloss = 0.75;
    soak = 0.0; settles = 0.0;
  } else if ${stuffTest.signal} {
    // one clock for a crossing, see lightAt() in traffic.ts: a = seconds it is late, b = which of the two streets (2 more = has an arm), vPart = 1 for people
    float t = mod(uTime + vLook.z + 28.0 * step(0.5, mod(vLook.w, 2.0)) + 28.0 * vPart, 56.0), blink = step(0.5, fract(t));
    float red = step(t, 28.0), amber = step(25.5, t) * step(t, 28.0) + step(53.5, t), green = step(28.0, t) * step(t, 53.5) * mix(1.0, blink, step(50.0, t));
    if (vPart > 0.5) { green = step(30.0, t) * step(t, 50.5); red = 1.0 - green; green *= mix(1.0, blink, step(46.5, t)); }
    float on = vTone.r > 0.5 ? (vTone.g < 0.2 ? red : amber) : green;
    float dots = mix(1.0, 0.5 + 5.0 * strips(r.x, 0.018, 0.0055, px.x) * strips(r.y, 0.018, 0.0055, px.y), detail * smoothstep(0.018, 0.006, px.y) * 0.6);
    shine = vTone.rgb * on * dots * mix(2.2, 3.4, uNight);
    body *= 0.10;
    gloss = 0.7;
    settles = 0.0;
  } else if ${stuffTest.flag} {
    body = flag(r, max(px.x, px.y)) * (0.90 + 0.2 * cloud(r, vec2(0.12, 0.5)).w);
    // the sun shines through
    shine = body * uSunLight * max(dot(-n, uSun), 0.0) * 0.45;
    settles = 0.0;
#endif
  } else if ${stuffTest.jet} {
    if (runs < 0.05) discard;
    // threads of water, whiter where they fall apart; r.x runs from -1 to 1 across, r.y the way it flows. From 0.5 on the fourth number means a thin veil
    float veil = step(0.5, vPart);
    vec2 at = vec2(r.x * 0.16 + vPart * 5.0 + (vAt.z + vAt.w) * 0.37, r.y * 0.30 - uTime * 0.85);
    vec4 a = textureLod(uNoise, at, 0.0), b = textureLod(uNoise, at * vec2(2.7, 2.3) + 0.4, 0.0);
    float edge = 1.0 - r.x * r.x;
    cover = clamp((a.w * 0.6 + b.w * 0.7 - 0.38 - 0.13 * veil) * 1.6, 0.0, 1.0) * edge * (0.72 - 0.22 * veil);
    body = vec3(0.62, 0.66, 0.70);
    n = normalize(n * 0.3 + vec3(0.0, 0.0, 1.0));
    shine = uSunLight * pow(max(dot(look, uSun), 0.0), 6.0) * 0.35 * edge + vTone.rgb * uNight * uDim * 1.3 * exp(-0.35 * r.y);
    settles = 0.0;
  } ${ALIVE(stuffTest)} ${WONDER(stuffTest)} else if (${stuffTest.steel} || ${stuffTest.yellow}) {
    // grey is zinc from the bath, everything else is paint
    float least = min(vTone.r, min(vTone.g, vTone.b)), most = max(vTone.r, max(vTone.g, vTone.b));
    float zinc = smoothstep(0.16, 0.24, least) * (1.0 - smoothstep(0.42, 0.50, least)) * (1.0 - smoothstep(0.02, 0.08, most - least));
    vec4 a = cloud(r, vec2(0.45, 0.8)), b = cloud(r + 0.3, vec2(2.1));
    // no paint is as bright as on the day it was bought
    body = mix(body, vec3(dot(body, vec3(0.35, 0.45, 0.20))) + 0.006, ${stuffTest.yellow} ? 0.05 : 0.20 + 0.14 * b.z);
    body *= mix(0.93 + 0.14 * b.z, 0.82 + 0.36 * a.z, zinc);
    float chipped = smoothstep(0.70, 0.80, a.w * 0.75 + b.w * 0.25) * smoothstep(0.9, 0.05, up) * (1.0 - zinc);
    body = mix(body, vec3(0.115, 0.052, 0.026), chipped * 0.8);
    bend = (a.xy - 0.5) * 0.10;
    metal = 0.55 * zinc;
    gloss = mix(0.62, 0.45, zinc) * (1.0 - chipped);
    soak = 0.3;
  } else {
    float layer = ${stuffTest.plaster} ? PLASTER : CONCRETE;
    vec4 b = relief(layer, FINE_M, q);
    body *= mix(vec3(1.0), stuff(layer, FINE_M, q), 0.85) * (0.90 + 0.2 * cloud(r, vec2(4.7)).z);
    // grey streaks under every edge
    body *= 1.0 - 0.20 * smoothstep(0.50, 0.75, cloud(r, vec2(0.7, 7.0)).w) * float(!flat_);
    bend = b.xy * 0.35; hollow = mix(1.0, b.z, 0.5);
  }
  if (cover < 0.02) discard;
#ifdef THING
  if ${stuffTest.lens} shine = body * vLook.w * mix(0.6, 5.0, uNight);
  if ${stuffTest.tail} shine = body * vLook.w * mix(0.5, 2.6, uNight);
#endif

  // ---- dust and splashes at the foot, snow on whatever looks up and against whatever stands
  vec4 broad = cloud(r + 0.6, vec2(1.3));
#ifdef THING
  // people sweep around their things
  float foot = 0.24, bank = 0.6 * smoothstep(0.11, 0.02, up + (broad.z - 0.5) * 0.16);
#else
  // the wind has put it there in one long wave
  float drift = 0.04 + 0.26 * cloud(vec2(r.x, 0.0), vec2(5.3)).z, foot = 0.40, bank = smoothstep(drift + 0.04, drift - 0.02, up + (broad.z - 0.5) * 0.05);
#endif
  body = mix(body, vec3(0.150, 0.135, 0.112), foot * settles * smoothstep(0.42, 0.0, up + broad.z * 0.22) * float(!flat_));
  float white = lies * settles * max(smoothstep(0.32, 0.58, n.z + (broad.w - 0.5) * 0.16), bank * step(-0.3, n.z));
  body = mix(body, SNOW * stuff(POWDER, POWDER_M, q), white * (${stuffTest.granite} ? 0.60 : 0.96));
  metal *= 1.0 - white;
  bend *= 1.0 - 0.6 * white;
  float wet = uAir.w * step(0.01, soak) * (1.0 - white);
  body *= 1.0 - 0.42 * wet * soak;
  gloss = mix(gloss * (1.0 - white), max(gloss, flat_ ? 0.85 : 0.55), wet * 0.8);

  // ---- light
  bend *= detail * 0.9;
  vec3 m = normalize(n + side * bend.x + rise * bend.y);
  float key = shadowAt(vPos, n) * cloudShade(vPos);
  float open = mix(corner(texture(uPlace, vAt.xy).b), 1.0, smoothstep(0.5, 4.0, up)) * mix(1.0, 0.45 + 0.55 * hollow, detail) * mix(0.66, 1.0, smoothstep(0.0, 0.45, up + 0.25 * float(flat_)));
  vec3 lamps = lampsAt(vAt.xy, up);
  vec3 colour = body * (1.0 - metal) * (daylight(m, 0.9, key, open) + lamps * (flat_ ? 1.0 : 0.55 + 0.25 * m.z));
  if (gloss > 0.01) {
    vec3 back = reflect(look, m), half_ = normalize(uSun - look);
    float sharp = exp2(4.0 + 5.5 * gloss), edge = pow(1.0 - clamp(dot(-look, m), 0.0, 1.0), 5.0);
    vec3 f = mix(vec3(0.04), body, metal);
    f += max(vec3(0.35 + 0.65 * gloss) - f, 0.0) * edge;
    colour += uSunLight * key * max(dot(m, uSun), 0.0) * f * (sharp + 8.0) * 0.125 * pow(max(dot(m, half_), 0.0), sharp);
    colour += around(back, lamps) * f * mix(gloss * gloss, 1.0, metal * 0.6) * mix(0.45, 1.0, open);
    // the lamp overhead
    colour += lamps * f * 5.0 * gloss * pow(max(back.z, 0.0), 10.0);
  }
  if ${stuffTest.pane} colour /= max(cover, 0.25) * 0.8 + 0.2;
  colour *= mix(1.0, 0.45 + 0.55 * uDim, uNight);
  colour += shine;
  // four samples of a pixel know five shades: a little noise makes the ones in between
  if (cover < 0.98 && !((${stuffTest.pane} || ${stuffTest.cable}) && cover < 0.27)) cover += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.25;
  fragColour = vec4(air(colour, vPos), cover);
}
`;

import { MAX_LAMPS, SKY, SHADOWS, AIR, NOISE } from './detail-shaders.js';
import * as THREE from '../vendor/three.module.min.js';
import { BONES, HIDE } from './animal-shapes.js';

// How the detailed renderer's animals look (animal-herd.js): skin bent by a skeleton, then coats of
// hair, wool and feathers. Close up, the skin is drawn again in layers a little farther out each
// time, with only the hairs that reach each one left in, so a coat has real depth.

// Which markings a coat has.
export const MARKS = {
  plain: 0,
  patches: 1,
  fawn: 2,
  countershade: 3,
  saddle: 4,
  mallard: 5,
  laced: 6,
};

const BENT = `
uniform mat4 uPlace;
uniform mat4 uBones[${BONES.length}];
in vec3 position; in vec3 normal; in vec4 bone; in vec4 weight;
mat4 bent() {
  return uBones[int(bone.x + 0.5)] * weight.x + uBones[int(bone.y + 0.5)] * weight.y
    + uBones[int(bone.z + 0.5)] * weight.z + uBones[int(bone.w + 0.5)] * weight.w;
}`;

export const ANIMAL_VERTEX = `
precision highp float;
precision highp int;
${BENT}
in vec3 tint; in vec4 mixed;
uniform mat4 uViewProjection;
uniform float uFur;
uniform float uLayers;
uniform float uTime;
uniform float uWind;
out vec3 vWorld; out vec3 vNormal; out vec3 vRest; out vec3 vRestNormal; out vec3 vTint; out vec3 vCoat; out float vLayer;
flat out int vHide;
void main() {
  mat4 m = uPlace * bent();
  vHide = int(mixed.z + 0.5);
  float layer = uLayers > 0.0 ? float(gl_InstanceID) / uLayers : 0.0;
  bool hairy = vHide == ${HIDE.fur} || vHide == ${HIDE.wool};
  vec4 world = m * vec4(position, 1.0);
  vec3 n = normalize(mat3(m) * normal);
  if (gl_InstanceID > 0) {
    if (!hairy) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // Shorter on the face and legs, lying back along the body and hanging down with its weight.
    float full = uFur * mix(0.45, 1.0, smoothstep(0.12, 0.45, position.y / max(0.2, uPlace[1][1] * 0.9)));
    vec3 back = normalize(mat3(m) * vec3(-1.0, -0.35, 0.0));
    vec3 lie = vHide == ${HIDE.wool} ? n : normalize(n + (back * 0.75 + vec3(0.0, -0.35, 0.0)) * layer);
    lie.xz += vec2(0.8, 0.6) * sin(uTime * 2.3 + world.x * 3.0 + world.z * 2.0) * uWind * 0.12 * layer;
    world.xyz += lie * full * layer;
  }
  vWorld = world.xyz; vNormal = n; vRest = position; vRestNormal = normal; vTint = tint; vCoat = vec3(mixed.x, mixed.y, mixed.w); vLayer = layer;
  gl_Position = uViewProjection * world;
}`;

// Into the shadow pictures, which are of the world as built or as mirrored (modelMatrix).
export const ANIMAL_DEPTH_VERTEX = `
precision highp float;
precision highp int;
${BENT}
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
void main() {
  gl_Position = gl_InstanceID > 0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * modelMatrix * uPlace * bent() * vec4(position, 1.0);
}`;

export const ANIMAL_DEPTH_FRAGMENT = `
precision highp float;
precision highp int;
out vec4 outColor;
${THREE.ShaderChunk.packing}
void main() { outColor = packDepthToRGBA(gl_FragCoord.z); }`;

export const ANIMAL_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vNormal; in vec3 vRest; in vec3 vRestNormal; in vec3 vTint; in vec3 vCoat; in float vLayer;
flat in int vHide;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uEye;
uniform float uWet;
uniform float uHaze;
uniform float uFogOffset;
uniform int uLampCount;
uniform vec4 uLamps[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform vec3 uCoat;
uniform vec3 uPatch;
uniform int uMarks;
uniform float uOwn;
uniform float uLong;
uniform float uStrands;
${NOISE}
${SKY}
${SHADOWS}
${AIR}
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 ambient(vec3 n) { return mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5); }
// Rows of overlapping feathers. x: how near a feather's edge, y: its own number.
vec2 feathers(vec3 p, vec3 n, float size) {
  vec2 q = vec2(-p.x, abs(n.y) > 0.75 ? p.z : p.y * 1.15 + p.z * 0.2) / size;
  float row = floor(q.x);
  q.y += mod(row, 2.0) * 0.5;
  vec2 f = vec2(fract(q.x), fract(q.y) - 0.5);
  float tip = f.x - (0.72 - f.y * f.y * 1.9);
  if (tip > 0.0) { row += 1.0; }
  return vec2(tip > 0.0 ? 0.0 : smoothstep(-0.34, 0.0, tip), hash2(vec2(row, floor(q.y) + 9.0)));
}
void main() {
  vec3 p = vRest, V = normalize(uEye - vWorld), N = normalize(vNormal);
  if (!gl_FrontFacing && dot(N, V) < 0.0) N = -N;
  vec3 face = N;
  float away = distance(uEye, vWorld), near = 1.0 - smoothstep(5.0, 16.0, away);
  vec3 coat = pow(uCoat, vec3(2.2)), patch_colour = pow(uPatch, vec3(2.2)), colour;
  float share = clamp(vCoat.y / max(vCoat.x + vCoat.y, 0.001), 0.0, 1.0), open = clamp(vCoat.z, 0.0, 1.2), s = uLong;
  // Between the edges of a triangle values can fall a hair below nothing.
  vec3 at = p / s, painted = max(vTint, 0.0), own = clamp(vCoat, 0.0, 1.0);
  if (uMarks == ${MARKS.patches}) {
    // Great uneven patches, different on every animal and clean at the edge.
    float n = noise3(at * vec3(4.4, 3.6, 3.6) + vec3(uOwn * 41.0, 3.7, 5.3)) * 0.74 + noise3(at * 10.0 + uOwn * 17.0) * 0.26;
    float edge = 0.018 + 0.02 * (1.0 - near);
    share = max(share, smoothstep(0.50 - edge, 0.50 + edge, n) * smoothstep(0.18, 0.30, p.y / s) * vCoat.x);
    // A white blaze down the face.
    share *= 1.0 - (1.0 - smoothstep(0.03, 0.045, abs(p.z) / s)) * smoothstep(0.42, 0.5, p.x / s);
  } else if (uMarks == ${MARKS.fawn} || uMarks == ${MARKS.countershade}) {
    // Pale underneath, dark along the back.
    float under = (1.0 - smoothstep(-0.75, 0.1, vRestNormal.y)) * smoothstep(0.3, 0.42, p.y / s);
    share = max(share, under * vCoat.x);
    if (uMarks == ${MARKS.fawn} && vRestNormal.y < 0.9) {
      vec2 g = vec2(at.x, at.y * 1.1) * 11.0, c = floor(g);
      vec2 o = vec2(hash2(c + 3.0), hash2(c + 41.0)) * 0.6 + 0.2;
      float spot = (1.0 - smoothstep(0.13, 0.23, length(fract(g) - o))) * step(0.35, hash2(c + 7.0));
      share = max(share, spot * smoothstep(0.52, 0.6, at.y) * (1.0 - smoothstep(0.2, 0.3, at.x)) * smoothstep(-0.55, 0.1, vRestNormal.y) * vCoat.x);
    }
  } else if (uMarks == ${MARKS.saddle}) {
    share = max(share, (1.0 - smoothstep(-0.5, 0.35, vRestNormal.y + (noise3(at * 9.0) - 0.5) * 0.5)) * 0.85 * vCoat.x);
  }
  colour = mix(pow(painted, vec3(2.2)), mix(coat, patch_colour, share), clamp(own.x + own.y, 0.0, 1.0));
  if (uMarks == ${MARKS.fawn} || uMarks == ${MARKS.countershade}) colour *= mix(1.0, 0.62, smoothstep(0.75, 1.0, vRestNormal.y) * vCoat.x * (1.0 - share));

  float rough = 0.72, spec = 0.04, soft = 0.0, sheen = 0.0;
  vec3 along = normalize(cross(face, vec3(0.0, 0.0, 1.0)) + vec3(0.001));
  if (vHide == ${HIDE.fur} || vHide == ${HIDE.wool}) {
    bool wool = vHide == ${HIDE.wool};
    // Hairs, thinner towards their ends, so each layer keeps fewer of them.
    vec3 q = wool ? p * uStrands * 0.32 : p * uStrands * vec3(0.72, 1.0, 1.0);
    float strand = wool ? noise3(q) * 0.65 + noise3(q * 2.3) * 0.35 : hash3(floor(q)) * 0.75 + noise3(q * 0.35) * 0.35;
    if (vLayer > 0.001 && strand < vLayer * 0.92 + 0.06) discard;
    float clump = noise3(p * vec3(16.0, 26.0, 26.0) / max(0.45, s)) - 0.5, fine = noise3(p * vec3(70.0, 190.0, 190.0)) - 0.5;
    if (wool) {
      // Locks, curled and shaded where they part.
      float locks = noise3(p * 34.0) * 0.6 + noise3(p * 71.0) * 0.4;
      colour *= 0.62 + locks * 0.72;
      N = normalize(N + (vec3(noise3(p * 34.0 + 9.0), noise3(p * 34.0 + 21.0), noise3(p * 34.0 + 35.0)) - 0.5) * 0.9);
    } else {
      colour *= 1.0 + clump * 0.26 + fine * 0.42 * near;
      N = normalize(N + (vec3(clump, fine * near, -clump) * 0.34));
    }
    // Dark at the roots, lighter where the light catches the ends.
    colour *= vLayer > 0.0 ? 0.80 + vLayer * 0.36 : 1.0 - near * 0.16;
    rough = wool ? 0.95 : 0.52; soft = wool ? 0.5 : 0.3; sheen = wool ? 0.0 : 0.6;
  } else if (vHide == ${HIDE.feather}) {
    vec2 f = feathers(p, vRestNormal, s * 0.062);
    if (uMarks == ${MARKS.mallard} && vCoat.y > 0.5 && p.x > 0.1) {
      // A bottle-green head over a white ring, that turns blue as it moves.
      float g = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.6);
      colour = mix(vec3(0.010, 0.115, 0.050), vec3(0.018, 0.045, 0.16), g);
      colour = mix(colour, vec3(0.7), 1.0 - smoothstep(0.004, 0.012, abs(p.y - 0.298 + (p.x - 0.155) * 0.4)));
      rough = 0.28; spec = 0.09;
    } else {
      colour *= mix(1.06, uMarks == ${MARKS.laced} ? 0.52 : 0.78, f.x) * (0.86 + f.y * 0.28);
      float barbs = noise3(p * vec3(60.0, 420.0, 420.0)) - 0.5;
      colour *= 1.0 + barbs * 0.3 * near;
      N = normalize(N + vec3(-(f.x - 0.4) * 0.3, barbs * 0.2 * near, 0.0));
      rough = 0.55;
    }
    soft = 0.2;
  } else if (vHide == ${HIDE.horn}) {
    float rings = noise3(p * vec3(60.0, 30.0, 60.0));
    colour *= 0.78 + rings * 0.4;
    rough = 0.34;
  } else if (vHide == ${HIDE.eye}) {
    // Dark and wet, with a brown ring round a wide pupil.
    float look = smoothstep(0.55, 0.95, dot(face, V));
    colour = mix(colour * 0.55, vec3(0.004), smoothstep(0.45, 0.8, look));
    rough = 0.05; spec = 0.06;
  } else if (vHide == ${HIDE.hair}) {
    colour *= 0.8 + noise3(p * vec3(90.0, 14.0, 90.0)) * 0.45;
    rough = 0.42; sheen = 1.0; soft = 0.25;
    along = normalize(vec3(0.15, -1.0, 0.0));
  } else {
    colour *= 0.85 + noise3(p * 90.0) * 0.3;
    rough = 0.36; spec = 0.035; soft = 0.35;
  }
  if (uWet > 0.01) { colour *= 1.0 - 0.3 * uWet; rough = mix(rough, 0.3, uWet * 0.6); }

  float nl = dot(N, uSun), nv = clamp(dot(N, V), 0.02, 1.0), shadow = sunShadow(face);
  // Light goes a little way round the edge of soft things.
  float round_light = clamp((nl + soft) / (1.0 + soft), 0.0, 1.0);
  vec3 H = normalize(uSun + V), light = uSunLight * shadow * round_light * colour * mix(vec3(1.0), vec3(1.12, 1.0, 0.92), soft);
  float a2 = pow(clamp(rough, 0.05, 1.0), 4.0), nh = max(0.0, dot(N, H)), d = nh * nh * (a2 - 1.0) + 1.0;
  light += uSunLight * shadow * max(0.0, nl) * min(spec * a2 / (d * d) * 0.35, 6.0);
  if (sheen > 0.0) {
    // A band of light across the hairs, as on a brushed coat.
    float th = dot(along, H), band = pow(max(0.0, 1.0 - th * th), 26.0);
    light += uSunLight * shadow * band * max(0.0, nl + 0.15) * sheen * (colour * 0.5 + 0.012);
  }
  light += colour * ambient(N) * open;
  vec3 R = reflect(-V, N);
  vec3 mirrored = R.y > 0.0 ? skyColor(R) : uAmbientGround;
  float edge = pow(1.0 - nv, 5.0);
  light += mix(mirrored, ambient(R), smoothstep(0.1, 0.6, rough)) * (spec + (1.0 - rough) * 0.5 * edge) * open;
  // Fine hairs catch the light round the outline.
  light += (uAmbientSky * 0.5 + uSunLight * shadow * 0.22) * colour * pow(1.0 - nv, 3.0) * soft * 1.6 * open;
  for (int i = 0; i < uLampCount; i++) {
    vec3 to = uLamps[i].xyz - vWorld;
    float d2 = dot(to, to), range = uLamps[i].w, e = clamp(1.0 - d2 / (range * range), 0.0, 1.0);
    if (e <= 0.0) continue;
    light += colour * uLampColor[i] * e * e * range * range * 0.16 / (d2 + 1.1) * (max(0.0, dot(N, normalize(to))) * 0.8 + 0.2);
  }
  outColor = vec4(seenThroughAir(light, V, away, vWorld.y), 1.0);
}`;

import * as THREE from '../vendor/three.module.min.js';
import { LAYERS, TILE_METRES, LAYER } from './detail-textures.js';
import { NOISE, SKY } from './shader-parts.js';
import { CLOTH } from './soft-shapes.js';
import { TANK, WATER, WAVES } from './water-shaders.js';

export { NOISE, SKY };

// Shaders for the detailed renderer (world-renderer-detailed.js). Light is worked out in linear,
// high-range values and only turned into screen colours at the very end (COMPOSITE), together with
// the rigged people three.js draws into the same picture. All GLSL ES 3.00.

export const MAX_LAMPS = 16;
// Surfaces this renderer adds to those in world-materials.js: the soft pool under a street light.
export const LIGHT_POOL = 30,
  PETAL = 31,
  // Lacquered metal and glazing on vehicles.
  PAINT = 32,
  // Steam: solid in the middle, gone at the edges.
  STEAM = 33,
  // The pictures on screens, one number each from here on.
  SCREEN = 40;
export const SCREENS = ['code', 'chart', 'tv', 'pulse'];

// Pastel map greens become the deeper, varied green of real turf; dry ground stays dry.
const TURF = `
vec3 turf(vec3 colour, vec2 at) {
  float luminance = dot(colour, vec3(0.2126, 0.7152, 0.0722)), green = smoothstep(-0.01, 0.05, colour.g - colour.r);
  float broad = noise2(at * 0.055), mid = noise2(at * 0.31 + 40.0), small = noise2(at * 1.7);
  vec3 c = mix(colour * vec3(0.62, 0.55, 0.50), mix(vec3(luminance) * vec3(0.30, 0.40, 0.125), colour * vec3(0.34, 0.37, 0.25), 0.4), green);
  c = mix(c, c * vec3(1.40, 1.12, 0.95), smoothstep(0.52, 0.86, broad * 0.55 + mid * 0.45) * 0.5);
  return c * (0.78 + mid * 0.22 + small * 0.18);
}`;

// Shadows from the sun or moon: a sharp picture near the camera's target, a wide one beyond.
export const SHADOWS = `
uniform float uMirror;
uniform float uShadowOn;
uniform sampler2DShadow uShadowNear;
uniform sampler2DShadow uShadowFar;
uniform mat4 uShadowNearMatrix;
uniform mat4 uShadowFarMatrix;
uniform vec2 uShadowTexel;
// Hardware-filtered shadow taps in a small disc, so edges are soft without grain.
float shadowTaps(sampler2DShadow map, vec3 c, float spread) {
  vec2 texel = spread / vec2(textureSize(map, 0));
  float sum = texture(map, c) * 2.0;
  sum += texture(map, c + vec3(texel * vec2(1.0, 0.35), 0.0));
  sum += texture(map, c + vec3(texel * vec2(-1.0, -0.35), 0.0));
  sum += texture(map, c + vec3(texel * vec2(-0.35, 1.0), 0.0));
  sum += texture(map, c + vec3(texel * vec2(0.35, -1.0), 0.0));
  sum += texture(map, c + vec3(texel * vec2(1.35, 1.35), 0.0)) * 0.7;
  sum += texture(map, c + vec3(texel * vec2(-1.35, 1.35), 0.0)) * 0.7;
  sum += texture(map, c + vec3(texel * vec2(1.35, -1.35), 0.0)) * 0.7;
  sum += texture(map, c + vec3(texel * vec2(-1.35, -1.35), 0.0)) * 0.7;
  return sum / 8.8;
}
float sunShadow(vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = vec3(vWorld.x * uMirror, vWorld.yz), m = vec3(n.x * uMirror, n.yz);
  float lean = 1.0 - clamp(dot(n, uSun), 0.0, 1.0);
  vec3 near = (uShadowNearMatrix * vec4(p + m * uShadowTexel.x * (1.0 + lean * 3.2), 1.0)).xyz;
  vec2 e = abs(near.xy * 2.0 - 1.0);
  float inside = 1.0 - smoothstep(0.86, 0.98, max(e.x, e.y));
  float lit = 1.0;
  if (inside < 1.0) {
    vec3 far = (uShadowFarMatrix * vec4(p + m * uShadowTexel.y * (0.9 + lean * 2.4), 1.0)).xyz;
    vec2 g = abs(far.xy * 2.0 - 1.0);
    float covered = 1.0 - smoothstep(0.88, 0.99, max(g.x, g.y));
    if (covered > 0.0 && far.z < 1.0) lit = mix(1.0, shadowTaps(uShadowFar, far - vec3(0.0, 0.0, 0.0004), 1.1), covered);
  }
  if (inside > 0.0 && near.z < 1.0) lit = mix(lit, shadowTaps(uShadowNear, near - vec3(0.0, 0.0, 0.0003), 1.5), inside);
  return lit;
}`;

// Tilts a normal by a texture's slope, along the surface's own tangent directions, found from how the
// texture position changes across the screen.
export const BUMP = `
vec3 bump(vec3 N, vec2 uv, vec2 slope) {
  vec3 p1 = dFdx(vWorld), p2 = dFdy(vWorld);
  vec2 u1 = dFdx(uv), u2 = dFdy(uv);
  vec3 a = cross(p2, N), b = cross(N, p1);
  vec3 T = a * u1.x + b * u2.x, B = a * u1.y + b * u2.y;
  float most = max(dot(T, T), dot(B, B));
  if (most < 1e-16) return N;
  float scale = inversesqrt(most) * (dot(cross(p1, p2), N) < 0.0 ? -1.0 : 1.0);
  return normalize(N + (T * slope.x + B * slope.y) * scale);
}`;
// The air between here and the eye. In the realm (uRealm) it is clear, and thickens (uDeep) into the
// sea of cloud below the cliffs.
export const AIR = `
uniform float uRealm;
uniform float uDeep;
uniform vec3 uMist;
vec3 seenThroughAir(vec3 light, vec3 V, float away, float height) {
  float through_air = max(0.0, away - uFogOffset);
  float thick = 1.0 - exp(-pow(through_air * mix(mix(0.0030, mix(0.0009, 0.00125, uDeep), uRealm), 0.021, uHaze), 1.3));
  vec3 air = skyColor(normalize(vec3(-V.x, max(0.03, -V.y), -V.z)));
  light = mix(light, air, clamp(thick, 0.0, 1.0));
  return mix(light, uMist, uDeep * smoothstep(-19.0, -45.0, height) * 0.97);
}`;

// Each object's transform, colour and material arrive per instance, as in the standard shader.
// DEPTH draws the same shapes into a shadow map; LEAVES draws sprig cards.
export const WORLD_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
in vec3 normal;
#ifdef LEAVES
in vec2 uv;
out vec2 vUv;
#endif
in vec4 iModel0; in vec4 iModel1; in vec4 iModel2; in vec4 iModel3;
in vec4 iColor; in vec3 iMaterial;
uniform float uTime;
uniform float uWind;
uniform vec4 uPlot;
#ifdef DEPTH
uniform mat4 projectionMatrix; uniform mat4 viewMatrix; uniform mat4 modelMatrix;
#elif defined(GROUND)
uniform mat4 uGroundMatrix;
#else
uniform mat4 uViewProjection;
uniform float uCelestial;
#endif
out vec3 vNormal; out vec3 vWorld; out vec3 vLocal; out vec3 vLocalNormal; out vec3 vUnit;
flat out vec4 vColor; flat out vec3 vMaterial; flat out vec3 vSize; flat out vec3 vSlope; flat out vec2 vTurn;
void main() {
  vec3 size = vec3(iModel0.w, iModel1.w, iModel2.w);
  mat4 model = mat4(vec4(iModel0.xyz, 0.0), vec4(iModel1.xyz, 0.0), vec4(iModel2.xyz, 0.0), iModel3);
  vec4 world = model * vec4(position, 1.0);
  // Land shaped in the World Builder may run on past the realm's cliffs: its edge is drawn in to the
  // plot (its middle and half its size), rounded at the corners.
  if (uPlot.z > 0.0 && min(size.x, size.z) > 40.0) {
    vec2 off = world.xz - uPlot.xy, inner = uPlot.zw - 22.0, over = max(abs(off) - inner, 0.0);
    over *= min(1.0, 22.0 / max(length(over), 0.001));
    world.xz = uPlot.xy + sign(off) * (min(abs(off), inner) + over);
  }
  #if !defined(DEPTH) && !defined(GROUND)
  // Stars are smaller than a pixel at their true size; enlarged enough to twinkle, not to look round.
  if (uCelestial > 1.5 && size.x < 0.3) world.xyz += (model * vec4(position, 0.0)).xyz * 0.9;
  #endif
  #ifdef LEAVES
  // Branches lean together with the wind; sprigs flutter on their own.
  float sway = sin(uTime * 1.1 + iModel3.x * 0.35 + iModel3.z * 0.27);
  float flutter = sin(uTime * 4.3 + dot(world.xyz, vec3(2.1, 1.7, 2.6)));
  world.xz += vec2(0.8, 0.6) * uWind * (sway * 0.05 + 0.02) * (position.y + 0.6);
  world.xyz += vec3(0.6, 0.35, -0.5) * flutter * uWind * 0.016;
  vUv = uv;
  #endif
  #ifndef LEAVES
  // Leaves on their own stalks nod in the wind; house plants stir from the top.
  if (abs(iMaterial.x - 13.0) < 0.5 && iMaterial.y > 2.0) {
    float phase = iModel3.x * 3.1 + iModel3.z * 2.3;
    float nod = sin(uTime * 1.7 + phase) + 0.5 * sin(uTime * 3.9 + phase * 1.7);
    if (iMaterial.y > 3.0) {
      float up = position.y + 0.5;
      world.xz += vec2(nod, sin(uTime * 1.2 + phase + position.x * 3.0)) * up * up * 0.012;
    } else {
      world.y += nod * (0.2 + 0.8 * uWind) * 0.035 * max(size.x, size.z) * (position.x + 0.5);
      world.xz += vec2(0.8, 0.6) * nod * uWind * 0.02 * max(size.x, size.z);
    }
  }
  // Curtains stir from the hem up, in a draught that comes and goes.
  if (abs(iMaterial.x - 6.0) < 0.5 && iMaterial.y > 5.0 && iMaterial.y < 6.0) {
    float loose = 0.5 - position.y, along = size.x > size.z ? position.x * size.x : position.z * size.z;
    float draught = (0.4 + 0.6 * uWind) * (0.6 + 0.4 * sin(uTime * 0.31 + iModel3.x));
    float swing = sin(uTime * 1.25 + along * 1.7 + iModel3.z) + 0.4 * sin(uTime * 2.3 + along * 3.1);
    vec3 out_of = size.x > size.z ? iModel2.xyz / max(iModel2.w, 1e-4) : iModel0.xyz / max(iModel0.w, 1e-4);
    world.xyz += normalize(out_of) * swing * loose * loose * draught * 0.055;
  }
  #endif
  vec3 squared = size * size;
  squared = mix(squared, vec3(1.0), step(squared, vec3(0.0)));
  vWorld = world.xyz; vLocal = position * size; vUnit = position; vSize = size;
  vLocalNormal = normal;
  vNormal = (model * vec4(normal / squared, 0.0)).xyz;
  // How steeply each of the object's own axes runs downhill (roof tiles follow the fall).
  vSlope = abs(vec3(iModel0.y, iModel1.y, iModel2.y)) / max(size, vec3(1e-4));
  // Which way the object's own x axis points.
  vTurn = normalize(iModel0.xz + vec2(1e-6, 0.0));
  vColor = iColor; vMaterial = iMaterial;
  #ifdef DEPTH
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * world;
  #elif defined(GROUND)
  gl_Position = uGroundMatrix * world;
  #else
  gl_Position = uViewProjection * world;
  // The sun, moon and stars sit behind everything, however far away the hills are.
  if (uCelestial > 0.5) gl_Position.z = gl_Position.w * 0.999999;
  #endif
}`;

const LEAF_ALPHA = `
uniform sampler2D uLeaf;
float leafAlpha(vec2 uv) {
  float a = texture(uLeaf, uv).a;
  // Shrunken pictures lose their thin edges; keep distant crowns as full as near ones.
  vec2 d = fwidth(uv) * 256.0;
  float level = max(0.0, 0.5 * log2(max(dot(d, d), 1e-8)));
  return a * (1.0 + level * 0.28);
}`;

export const DEPTH_FRAGMENT = `
precision highp float;
precision highp int;
#ifdef LEAVES
in vec2 vUv;
${LEAF_ALPHA}
#endif
out vec4 outColor;
${THREE.ShaderChunk.packing}
void main() {
  #ifdef LEAVES
  if (leafAlpha(vUv) < 0.5) discard;
  #endif
  outColor = packDepthToRGBA(gl_FragCoord.z);
}`;

// The ground from above: the colour and height of open lawn, and a height far below where
// anything else (a path, a floor, a flower bed) is on top. Grass grows from this.
export const GROUND_FRAGMENT = `
precision highp float;
precision highp int;
in vec3 vNormal; in vec3 vWorld;
flat in vec4 vColor; flat in vec3 vMaterial;
out vec4 outColor;
${NOISE}
${TURF}
void main() {
  bool lawn = int(vMaterial.x + 0.5) == 1 && normalize(vNormal).y > 0.6;
  outColor = lawn ? vec4(turf(pow(vColor.rgb, vec3(2.2)), vWorld.xz), vWorld.y) : vec4(0.0, 0.0, 0.0, -100.0);
}`;

// Grass near the camera: tufts on a jittered grid that slides along with the view, each looking up
// the ground beneath it. aBlade: which blade of the tuft, side (-1 to 1) and height (0 to 1).
export const GRASS_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
uniform mat4 uViewProjection;
uniform mat4 uGroundMatrix;
uniform sampler2D uGround;
uniform vec3 uEye;
uniform vec2 uCentre;
uniform float uSpacing;
uniform float uPixel;
uniform float uTime;
uniform float uWind;
uniform int uAcross;
uniform float uSnowCover;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vTurf;
out float vHeight;
${NOISE}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vWorld = vNormal = vTurf = vec3(0.0); vHeight = 0.0;
  ivec2 grid = ivec2(gl_InstanceID % uAcross, gl_InstanceID / uAcross) - uAcross / 2;
  vec2 cell = floor(uCentre / uSpacing) + vec2(grid);
  vec2 random = vec2(hash2(cell + 0.7), hash2(cell + 53.1));
  vec2 at = (cell + random) * uSpacing;
  float half_width = float(uAcross) * uSpacing * 0.5, out_from = length(at - uCentre) / half_width;
  float far = distance(uEye.xz, at);
  float keep = (1.0 - smoothstep(0.72, 0.98, out_from)) * (1.0 - smoothstep(15.0, 24.0, far));
  if (keep < 0.03 || random.x * 0.8 > keep) return;
  float blade = position.z, seed = hash2(cell * 1.3 + blade * 7.7);
  float turn = (blade * 2.39996 + random.y * 6.2832), lean = 0.25 + seed * 0.65;
  vec2 dir = vec2(cos(turn), sin(turn));
  vec2 root = at + dir * uSpacing * (0.15 + 0.5 * seed);
  vec4 clip = uGroundMatrix * vec4(root.x, 0.0, root.y, 1.0);
  vec2 uv = clip.xy * 0.5 + 0.5;
  if (max(abs(clip.x), abs(clip.y)) > 0.99) return;
  vec4 ground = textureLod(uGround, uv, 0.0);
  // Nor where the picture shows nothing at all, such as the realm's own land.
  if (ground.a < -50.0 || ground.r + ground.g + ground.b <= 0.0) return;
  float tall = (0.045 + 0.055 * seed + 0.03 * noise2(at * 0.8)) * keep * (1.0 - uSnowCover * 0.6);
  float t = position.y;
  float gust = sin(uTime * 1.7 + at.x * 0.7 + at.y * 0.45) + 0.4 * sin(uTime * 4.1 + seed * 6.0);
  vec2 bend = dir * lean * t * t * tall + vec2(0.8, 0.6) * gust * uWind * 0.018 * t * t;
  // Never thinner than about a pixel, so distant blades do not shimmer.
  float width = max(0.0045, uPixel * far * 0.85) * (1.0 - t * 0.75);
  vec3 toEye = normalize(uEye - vec3(root.x, ground.a, root.y));
  vec2 side = normalize(vec2(-toEye.z, toEye.x) + vec2(-dir.y, dir.x) * 0.8);
  vWorld = vec3(root.x + bend.x + side.x * position.x * width, ground.a + t * tall, root.y + bend.y + side.y * position.x * width);
  vNormal = normalize(vec3(dir.x * 0.35 + side.x * position.x * 0.3, 1.0, dir.y * 0.35 + side.y * position.x * 0.3));
  vTurf = ground.rgb * (0.85 + seed * 0.5) * mix(vec3(1.0), vec3(1.35, 1.12, 0.8), step(0.86, seed));
  vTurf = mix(vTurf, vec3(0.6, 0.63, 0.68), uSnowCover * 0.94);
  vHeight = t;
  gl_Position = uViewProjection * vec4(vWorld, 1.0);
}`;
export const GRASS_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vTurf;
in float vHeight;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uEye;
uniform int uLampCount;
uniform vec4 uLamps[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
${SKY}
${SHADOWS}
void main() {
  vec3 N = normalize(vNormal), V = normalize(uEye - vWorld);
  // Dark at the roots, bright and see-through at the tips.
  vec3 colour = vTurf * mix(0.55, 1.45, vHeight);
  float shadow = sunShadow(vec3(0.0, 1.0, 0.0));
  float nl = max(0.0, dot(N, uSun)) * 0.8 + 0.12;
  float behind = pow(max(0.0, dot(-V, uSun)), 3.0) * vHeight;
  vec3 H = normalize(uSun + V);
  vec3 light = colour * (uSunLight * shadow * (nl + behind * 0.9) + mix(uAmbientGround, uAmbientSky, 0.85));
  light += uSunLight * shadow * pow(max(0.0, dot(N, H)), 24.0) * 0.035 * vHeight;
  for (int i = 0; i < uLampCount; i++) {
    vec3 to = uLamps[i].xyz - vWorld;
    float d2 = dot(to, to), range = uLamps[i].w, edge = clamp(1.0 - d2 / (range * range), 0.0, 1.0);
    light += colour * uLampColor[i] * edge * edge * range * range * 0.13 / (d2 + 1.1);
  }
  outColor = vec4(light, 1.0);
}`;

export const WORLD_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2DShadow;
in vec3 vNormal; in vec3 vWorld; in vec3 vLocal; in vec3 vLocalNormal; in vec3 vUnit;
flat in vec4 vColor; flat in vec3 vMaterial; flat in vec3 vSize; flat in vec3 vSlope; flat in vec2 vTurn;
out vec4 outColor;
#define uSurface vMaterial.x
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uEye;
uniform float uTime;
uniform float uWet;
uniform float uRain;
uniform float uSnowCover;
uniform float uHaze;
uniform float uFogOffset;
uniform float uGlow;
uniform int uLampCount;
uniform vec4 uLamps[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform sampler2DArray uSurfaces;
uniform float uCelestial;
uniform vec3 uSkySun;
#ifdef LEAVES
in vec2 vUv;
${LEAF_ALPHA}
#endif
const float TILE[${LAYERS}] = float[${LAYERS}](${TILE_METRES.map((v) => v.toFixed(3)).join(',')});
${NOISE}
${SKY}
${TURF}
${SHADOWS}
${BUMP}
${AIR}
uniform float uShine;
uniform vec3 uWalls;
uniform vec3 uRoads;
uniform vec3 uMarks;
uniform vec3 uLawn;
uniform vec3 uRoofs;
// What a screen shows at a point on it (0 to 1 each way), by its kind.
vec3 screenPicture(int kind, vec2 p, vec3 tint, float seed) {
  float t = uTime + seed * 37.0;
  if (kind == 0) {
    // Lines of a program, scrolling now and then as more is written.
    float line = floor(p.y * 13.0 - floor(t * 0.7)), inside = fract(p.y * 13.0);
    float start = 0.06 + 0.09 * floor(hash2(vec2(line, seed)) * 3.0), ends = start + 0.2 + 0.5 * hash2(vec2(line, seed + 3.0));
    float word = step(0.22, hash2(vec2(floor(p.x * 34.0), line)));
    float on = word * step(start, p.x) * step(p.x, ends) * step(0.3, inside) * step(inside, 0.75);
    vec3 ink = mix(tint * 1.5, vec3(1.0, 0.62, 0.25), step(0.72, hash2(vec2(line, floor(p.x * 7.0)))));
    return vec3(0.010, 0.020, 0.034) + ink * on;
  }
  if (kind == 1) {
    // A reading drawn as it arrives, over bars.
    vec2 grid = smoothstep(vec2(0.94), vec2(1.0), fract(p * vec2(8.0, 5.0)));
    float line = 0.55 + 0.26 * (noise2(vec2(p.x * 5.0 + t * 0.5, seed)) - 0.5) + 0.1 * (noise2(vec2(p.x * 17.0 + t * 1.7, seed + 5.0)) - 0.5);
    float bar = 0.10 + 0.24 * noise2(vec2(floor(p.x * 12.0) * 3.7, floor(t * 1.4) * 0.35 + seed));
    float bars = step(p.y, bar) * step(0.22, fract(p.x * 12.0));
    return vec3(0.008, 0.022, 0.034) + tint * 0.10 * max(grid.x, grid.y) + tint * 1.7 * smoothstep(0.022, 0.006, abs(p.y - line)) + tint * 0.22 * step(p.y, line) + vec3(1.0, 0.55, 0.2) * 0.6 * bars;
  }
  if (kind == 2) {
    // A film: a drive past hills at changing times of day, cutting to somewhere new.
    float shot = floor(t / 7.0), dusk = hash2(vec2(shot, 2.0));
    vec3 sky = mix(mix(vec3(0.9, 0.42, 0.18), vec3(0.25, 0.10, 0.34), p.y), mix(vec3(0.62, 0.82, 0.95), vec3(0.10, 0.34, 0.72), p.y), step(0.45, dusk));
    float sun = smoothstep(0.09, 0.07, distance(p * vec2(1.75, 1.0), vec2(0.5 + dusk, 0.66)));
    vec3 c = sky + vec3(1.0, 0.85, 0.55) * sun;
    for (int i = 0; i < 3; i++) {
      float f = float(i), ridge = 0.52 - f * 0.15 + (0.24 - f * 0.05) * (noise2(vec2(p.x * (2.0 + f * 1.8) + t * (0.12 + f * 0.35), shot * 7.0 + f)) - 0.5);
      c = mix(c, mix(sky * 0.5, vec3(0.05, 0.16, 0.08) * (1.4 - f * 0.4), 0.35 + f * 0.3), step(p.y, ridge));
    }
    return c * 0.75;
  }
  // A heartbeat, with the trace wiped just ahead of the beam.
  float x = p.x * 2.4 - floor(p.x * 2.4), beam = fract(t * 0.42);
  float beat = 0.30 * exp(-pow((x - 0.42) * 26.0, 2.0)) - 0.12 * exp(-pow((x - 0.50) * 30.0, 2.0)) + 0.05 * exp(-pow((x - 0.70) * 12.0, 2.0));
  float gap = fract(p.x - beam);
  float trace = smoothstep(0.03, 0.008, abs(p.y - 0.62 - beat)) * smoothstep(0.0, 0.12, gap);
  float breath = smoothstep(0.03, 0.008, abs(p.y - 0.24 - 0.06 * sin(p.x * 14.0))) * smoothstep(0.0, 0.12, gap);
  return vec3(0.004, 0.018, 0.020) + vec3(0.25, 1.0, 0.45) * trace * 1.6 + vec3(0.25, 0.7, 1.0) * breath * 1.2;
}
vec3 ambient(vec3 n) { return mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5); }
uniform float uWind;
${WAVES}
${WATER}
void main() {
  vec3 colour = pow(vColor.rgb, vec3(2.2));
  if (uCelestial > 0.5) {
    if (uCelestial < 1.5) colour *= 0.03 + 1.9 * max(0.0, dot(normalize(vNormal), uSkySun));
    else colour *= vSize.x < 0.3 ? 4.5 : 1.8;
    outColor = vec4(colour, vColor.a);
    return;
  }
  int kind = int(uSurface + 0.5);
  float alpha = vColor.a;
  if (kind == ${LIGHT_POOL}) {
    float r = length(vUnit.xz) * 2.0;
    float fade = 1.0 - smoothstep(0.0, 1.0, r);
    outColor = vec4(colour * 0.9, alpha * fade * fade * 0.9);
    return;
  }
  vec3 V = normalize(uEye - vWorld), N = normalize(vNormal), face = N;
  float away = distance(uEye, vWorld);
  float rough = vMaterial.y, metal = 0.0, cavity = 1.0, through = 0.0;
  float luminance = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  // Grey as given, before any texture: a road or a yard, not a painted court.
  bool grey = max(colour.r, max(colour.g, colour.b)) - min(colour.r, min(colour.g, colour.b)) < 0.3 * max(colour.r, max(colour.g, colour.b)) + 0.01;
  bool outdoors = true;
  vec3 own_light = vec3(0.0);

  #ifdef LEAVES
  float cover = leafAlpha(vUv);
  // Sharpened to about a pixel, then turned into partial coverage by multisampling.
  cover = clamp((cover - 0.5) / max(fwidth(cover), 0.08) + 0.5, 0.0, 1.0);
  if (cover < 0.05) discard;
  alpha = cover;
  float shade = texture(uLeaf, vUv).r;
  // Sprigs deep inside the crown, and on its underside, sit in the shade of the rest.
  float depth = smoothstep(0.16, 0.5, length(vUnit * vec3(1.0, 0.94, 1.0)));
  cavity = mix(0.30, 1.0, depth) * mix(0.62, 1.0, smoothstep(-0.55, 0.35, vUnit.y));
  float own = hash2(floor(vWorld.xz * 2.3) + floor(vWorld.y * 2.7));
  colour = mix(vec3(luminance) * vec3(0.72, 0.98, 0.34), colour, 0.5) * vec3(0.38, 0.42, 0.24) * (0.30 + shade * 1.25) * (0.76 + own * 0.42);
  colour *= mix(vec3(1.0), vec3(1.22, 1.04, 0.66), own * own * 0.8);
  rough = 0.62;
  through = 0.34;
  #else
  vec3 a = abs(vLocalNormal), w = abs(N);
  if (kind == 7) {
    // (The underside of a see-through surface would cover its top, and its rim would outline it.)
    float style = floor(vMaterial.y), deep = fract(vMaterial.y) * 10.0;
    if (N.y < -0.5 || (N.y < 0.5 && style > 0.5 && style < ${TANK}.0 - 0.5)) discard;
    vec4 seen = N.y > 0.5 && style != ${TANK}.0 ? water(colour, face, V, away, alpha, style, deep) : upright(N, V, alpha, style);
    outColor = vec4(max(seenThroughAir(seen.rgb, V, away, vWorld.y), vec3(0.0)), seen.a);
    return;
  }
  if (kind == 8) {
    colour *= 0.35;
    rough = 0.05;
  } else if (kind >= ${SCREEN}) {
    // The picture is on the widest face; edges and backs are plain casing.
    bool sideways = vSize.x < vSize.z;
    vec3 out_of = sideways ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
    vec2 p = (sideways ? vec2(-vUnit.z, vUnit.y) : vUnit.xy) + 0.5;
    float seed = hash2(floor(vWorld.xz * 0.5));
    colour = vec3(0.012);
    rough = 0.12;
    if (dot(vLocalNormal, out_of) > 0.5) {
      vec2 edge = smoothstep(vec2(0.0), vec2(0.03), p) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - p);
      vec3 tint = vMaterial.z > 0.2 ? pow(vColor.rgb, vec3(2.2)) * 2.2 : vec3(0.16, 0.62, 0.78);
      own_light = screenPicture(kind - ${SCREEN}, p, tint, seed) * edge.x * edge.y * 1.15;
    }
  } else {
    int layer = clamp(kind, 0, ${LAYERS - 1});
    vec2 uv, span;
    vec2 fall = vec2(0.0);
    float stave = 0.5, joined = 0.0;
    if (a.y >= a.x && a.y >= a.z) { uv = vLocal.xz; span = vSize.xz; fall = vSlope.xz; }
    else if (a.x > a.z) { uv = vLocal.zy; span = vSize.zy; }
    else { uv = vLocal.xy; span = vSize.xy; }
    bool flatFace = w.y > 0.72;
    bool grounded = kind == 1 || kind == 11 || kind == 12;
    bool bark = kind == 2 && vMaterial.y > 2.0;
    if (bark) {
      rough = 0.95;
    } else if (kind == 2) {
      // Grain runs along the longer side; wide floors are laid in boards.
      if (span.y > span.x) uv = uv.yx;
      if (flatFace && min(span.x, span.y) > 1.7) layer = ${LAYER.BOARDS};
      else {
        // No two pieces are cut from the same place, and wide ones are planks glued side by side.
        float piece = hash2(floor(vSize.xz * 50.0) + floor(vSize.y * 50.0) * 7.0), wide = min(span.x, span.y);
        stave = piece;
        if (wide > 0.4) {
          float across = uv.y / 0.135 + piece, nth = floor(across), at_edge = abs(fract(across) - 0.5);
          stave = hash2(vec2(nth, piece * 37.0));
          joined = smoothstep(0.5 - max(fwidth(across), 0.012), 0.5, at_edge);
        }
        uv += vec2(stave * 5.0, floor(stave * 7.0) * 0.31);
      }
    } else if (kind == 4) {
      if (flatFace) { uv = vWorld.xz; if (min(span.x, span.y) > 1.1) layer = ${LAYER.PAVING}; }
    } else if (kind == 9) {
      // Tile rows step down the roof's slope.
      if (fall.x > fall.y) uv = uv.yx;
    }
    if ((kind == 3 || kind == 10) && w.y < 0.5) uv.y = vWorld.y;
    if (grounded && w.y > 0.35) uv = vWorld.xz;
    if (kind == 14) uv = w.y > max(w.x, w.z) ? vWorld.xz : w.x > w.z ? vWorld.zy : vWorld.xy;
    vec2 at = uv / TILE[layer];
    vec4 t = texture(uSurfaces, vec3(at, float(layer)));
    if (grounded || kind == 14) {
      // A second, turned and enlarged copy hides the repeat over wide ground.
      vec4 far = texture(uSurfaces, vec3(mat2(0.80, 0.60, -0.60, 0.80) * at * 0.37, float(layer)));
      t.xyz = mix(t.xyz, far.xyz, 0.42);
    }
    vec2 slope = (t.xy * 2.0 - 1.0);
    float tone = t.z * 2.0, mask = t.w;
    float broad = noise2(vWorld.xz * 0.055), mid = noise2(vWorld.xz * 0.31 + 40.0), small = noise2(vWorld.xz * 1.7);
    float strength = 1.0;
    if (kind == 1) {
      colour = turf(colour, vWorld.xz) * tone;
      rough = 0.92;
      strength = 0.75;
      through = 0.08;
    } else if (kind == 12) {
      // Navy map roads are really grey; coloured courts keep their paint.
      colour = mix(vec3(luminance) * vec3(1.04, 1.0, 0.96), colour, colour.r > colour.b * 1.3 || colour.g > colour.r * 1.5 ? 0.9 : 0.12);
      colour *= 0.92 * tone * (0.82 + mid * 0.22 + small * 0.14);
      rough = 0.90 - broad * 0.08;
    } else if (kind == 3) {
      vec3 mortar = vec3(0.36, 0.34, 0.31);
      colour = mix(colour * 0.86, mortar, mask * 0.85) * tone;
      cavity = 1.0 - mask * 0.35;
      rough = 0.88;
    } else if (kind == 4) {
      colour *= tone * (0.86 + broad * 0.12 + mid * 0.10);
      colour = mix(colour, vec3(luminance) * tone, 0.18) * 0.88;
      rough = 0.84 - t.z * 0.08;
    } else if (kind == 5) {
      colour *= tone;
      float vivid = (max(max(colour.r, colour.g), colour.b) - min(min(colour.r, colour.g), colour.b)) / max(0.02, max(max(colour.r, colour.g), colour.b));
      metal = 0.55 * (1.0 - smoothstep(0.12, 0.4, vivid));
      rough = clamp(rough + (mask - 0.5) * 0.16, 0.12, 1.0);
    } else if (kind == 9) {
      colour = colour * 0.82 * tone;
      cavity = 1.0 - mask * 0.45;
      rough = 0.78;
      strength = 0.9;
    } else if (kind == 11) {
      colour *= vec3(0.62, 0.54, 0.46) * tone * (0.8 + small * 0.3);
      rough = 0.96;
    } else if (kind == ${PAINT}) {
      strength = 0.0;
      rough = min(rough, 0.16);
    } else if (kind == ${PETAL}) {
      float out_from = length(vUnit.xz);
      colour *= mix(vec3(0.62, 0.42, 0.25), vec3(1.05), smoothstep(0.05, 0.3, out_from));
      rough = 0.7;
      through = 0.4;
      strength = 0.0;
    } else if (kind == 13) {
      colour *= vec3(0.44, 0.58, 0.30) * tone * 1.1;
      // Single leaves (crops, palms) are smooth; whole distant crowns take the leafy relief.
      strength = min(vSize.y, min(vSize.x, vSize.z)) > 0.3 ? 1.0 : 0.12;
      rough = 0.60;
      through = 0.35;
      cavity = mix(0.55, 1.0, smoothstep(-0.5, 0.3, vUnit.y));
    } else if (kind == 14) {
      // Hills: grass where it can hold, bare rock where it is steep.
      float steep = 1.0 - smoothstep(0.52, 0.86, N.y + (mid - 0.5) * 0.3 + (tone - 1.0) * 0.14);
      vec3 rock = mix(vec3(luminance), colour, 0.35) * vec3(0.72, 0.68, 0.64) * tone;
      vec3 meadow = mix(vec3(luminance) * vec3(0.32, 0.41, 0.15), colour * 0.38, 0.4) * (0.72 + small * 0.2 + mid * 0.34);
      colour = mix(meadow, rock, steep);
      strength = mix(0.25, 1.0, steep);
      rough = 0.93;
    } else if (kind == 15) {
      // White tiles are never quite white, and a wide floor of them wears unevenly.
      colour *= tone * (0.60 + mid * 0.10 + small * 0.05);
      rough = mix(0.24, 0.85, mask);
    } else if (kind == 6) {
      float style = floor(vMaterial.y);
      rough = 0.93;
      // Threads are for looking at closely; further off they would run together into a grid.
      float threads = 1.0 - smoothstep(1.2, 4.5, away);
      colour *= mix(1.0, tone, 0.25 + 0.75 * threads);
      slope *= threads;
      if (style == ${CLOTH.rug}.0) {
        // A woven rug: a border of bands and small steps round a field of diamonds, with a fringe.
        vec2 p = vLocal.xz, half_size = vSize.xz * 0.5;
        if (half_size.x > half_size.y) { p = p.yx; half_size = half_size.yx; }
        vec2 in_from = half_size - abs(p);
        if (in_from.y < 0.055 && fwidth(p.x) < 0.0045 && fract(p.x / 0.017) > 0.62) discard;
        float inset = min(in_from.x, in_from.y - 0.055);
        float along = in_from.x < in_from.y - 0.055 ? p.y : p.x;
        vec3 dye = colour * vec3(0.40, 0.33, 0.36), warm = colour * vec3(0.86, 0.55, 0.40);
        float soft_edge = max(fwidth(inset), 0.002) * 0.7 + 0.002;
        #define BAND(a, b) (smoothstep(a - soft_edge, a + soft_edge, inset) - smoothstep(b - soft_edge, b + soft_edge, inset))
        colour = mix(colour, dye, BAND(0.05, 0.075));
        colour = mix(colour, warm, BAND(0.09, 0.27));
        float step_up = abs(fract(along / 0.18) - 0.5) * 0.18;
        colour = mix(colour, dye, BAND(0.09, 0.27) * smoothstep(-0.004, 0.004, step_up - abs(inset - 0.18) + 0.012));
        colour = mix(colour, dye, BAND(0.285, 0.31));
        if (inset > 0.31) {
          vec2 q = vec2(p.x + p.y * 0.62, p.x - p.y * 0.62) / 0.46;
          vec2 f = abs(fract(q) - 0.5);
          float line = max(f.x, f.y), wide = fwidth(q.x) + 0.012;
          colour = mix(colour, warm, 0.85 * smoothstep(0.455 - wide, 0.455, line));
          colour = mix(colour, dye, 0.9 * (1.0 - smoothstep(0.10, 0.10 + wide, line)));
          colour = mix(colour, warm, 1.0 - smoothstep(0.045, 0.045 + wide, line));
        }
        if (in_from.y < 0.055) colour *= 0.82;
        colour *= 0.86 + 0.28 * noise2(p * 260.0) * smoothstep(9.0, 3.0, away) + 0.10 * noise2(p * vec2(3.0, 40.0));
        strength = 0.8;
      } else if (style >= 2.0) {
        // Shallow folds in the cloth, more of them near the seams than on a full face.
        vec3 half_size = vSize * 0.5, along = abs(vLocal) / max(half_size, vec3(1e-4));
        float least = min(vSize.x, min(vSize.y, vSize.z));
        int thin = vSize.x == least ? 0 : vSize.y == least ? 1 : 2;
        float edge = 0.0;
        for (int i = 0; i < 3; i++) if (i != thin) edge = max(edge, along[i]);
        if (style < ${CLOTH.curtain}.0) {
          // Drawn out along the longer side, as cloth pulls.
          vec2 pull = span.x > span.y ? vec2(3.2, 7.5) : vec2(7.5, 3.2);
          vec2 c = uv * pull + vSize.xz * 7.0 + vLocal.yy;
          float e = 0.35;
          #define CREASE(v) (noise2(v) * 0.7 + noise2((v) * 2.3 + 9.0) * 0.3)
          float here = CREASE(c);
          vec2 push = vec2(CREASE(c + vec2(e, 0.0)), CREASE(c + vec2(0.0, e))) - here;
          float amount = style == ${CLOTH.cover}.0 ? 0.55 : mix(0.12, 0.45, smoothstep(0.35, 0.95, edge));
          slope -= push * amount;
          colour *= 1.0 + (here - 0.5) * amount * 0.22;
        }
        if (style == ${CLOTH.cushion}.0) {
          // Piping round the edge where the panels are sewn together.
          float from_seam = abs(abs(vLocal[thin]) - half_size[thin] * (least > 0.13 ? 0.56 : 0.0));
          float side = 1.0 - smoothstep(0.35, 0.8, abs(normalize(vLocalNormal / vSize)[thin]));
          float cord = 1.0 - smoothstep(0.004, 0.0065, from_seam), groove = 1.0 - smoothstep(0.006, 0.013, from_seam);
          float seen = side * smoothstep(12.0, 5.0, away);
          colour *= 1.0 - seen * (groove * 0.38 - cord * 0.46);
          cavity *= 1.0 - seen * (groove - cord) * 0.4;
        } else if (style == ${CLOTH.pillow}.0) {
          colour *= 1.0 - 0.30 * (1.0 - smoothstep(0.0, 0.05, along[thin])) * smoothstep(0.8, 1.0, edge);
        } else if (style == ${CLOTH.curtain}.0) {
          // Light comes through, less where it gathers.
          through = 0.45;
          colour *= 0.94 + 0.06 * smoothstep(-0.5, 0.45, vUnit.y);
          if (vUnit.y < -0.5 + 0.04 / vSize.y) colour *= 0.86;
        }
      }
      // Cloth has a nap: it lightens where it is seen edge on.
      colour *= 1.0 + 0.45 * pow(1.0 - clamp(dot(face, V), 0.0, 1.0), 3.0);
    } else if (bark) {
      // Ridges run up the trunk, broken across here and there, with moss on the shaded side.
      float round_it = atan(vLocal.z, vLocal.x) / 6.2832, girth = max(vSize.x, vSize.z);
      float ridges = max(6.0, floor(girth * 60.0));
      #define BARK(a, h) abs(noise2(vec2((a) * ridges + noise2(vec2((a) * 6.0, (h) * 3.0)) * 2.2, (h) * 5.0 + 11.0)) * 2.0 - 1.0)
      float here = BARK(round_it, vLocal.y), e = 0.12;
      vec2 push = vec2(BARK(round_it + e / ridges, vLocal.y), BARK(round_it, vLocal.y + 0.02)) - here;
      float close_by = smoothstep(26.0, 7.0, away);
      vec3 round_way = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
      N = normalize(N - (round_way * push.x * 0.9 + vec3(0.0, 1.0, 0.0) * push.y * 0.5) * close_by);
      colour *= mix(0.86, 0.50 + here * 0.95, 0.35 + 0.65 * close_by);
      colour = mix(colour, vec3(0.10, 0.14, 0.045), 0.45 * smoothstep(0.45, 0.8, noise2(vLocal.xy * 4.0 + vLocal.zy)) * smoothstep(1.6, 0.1, vWorld.y));
      cavity = 0.55 + 0.45 * smoothstep(0.0, 0.5, here);
      strength = 0.0;
    } else if (kind == 2) {
      // Grain deepens the colour towards the reds and browns.
      colour *= mix(vec3(0.70, 0.60, 0.50), vec3(1.04, 1.0, 0.94), clamp((tone - 0.76) / 0.4, 0.0, 1.0)) * (0.92 + small * 0.12);
      rough = clamp(rough + 0.06 - mask * 0.05, 0.3, 1.0);
      if (layer == ${LAYER.BOARDS}) colour *= mix(0.8, 1.15, clamp(tone * 0.7, 0.0, 1.0));
      else colour *= (0.93 + stave * 0.13) * (1.0 - joined * 0.28);
    } else {
      colour *= tone;
      // Painted road markings wear thin under the traffic.
      if (kind == 0 && face.y > 0.9 && vWorld.y < 0.25 && vSize.y < 0.06 && luminance > 0.45) {
        float worn = smoothstep(0.35, 0.75, noise2(vWorld.xz * 7.0) * 0.45 + noise2(vWorld.xz * 31.0) * 0.55);
        colour *= mix(0.80, 0.42, worn * 0.8);
        rough = 0.8;
      }
    }
    if (uRealm > 0.5) {
      // The town takes on the realm's stone, slate and gold.
      float light_grey = dot(colour, vec3(0.2126, 0.7152, 0.0722));
      if (kind == 1) colour *= uLawn;
      else if (kind == 9) { colour = mix(vec3(light_grey) * uRoofs * 1.15, colour * uRoofs, 0.35); rough = 0.42; }
      else if (kind == 12) {
        vec4 cobble = texture(uSurfaces, vec3(vWorld.xz / 2.1, float(${LAYER.PAVING})));
        // Judged by the paint it was given, not the grain on it, so no surface is half one, half
        // the other. Yards and driveways are laid in the same stone, a little paler.
        if (grey) {
          colour = uRoads * (0.55 + cobble.z * 0.95) * mix(1.0, 1.45, smoothstep(0.08, 0.26, luminance));
          slope = cobble.xy * 2.0 - 1.0; at = vWorld.xz / 2.1; rough = 0.46; strength = 1.2;
        }
      } else if (vMaterial.z > -0.5 && (kind == 3 || kind == 4 || kind == 10)) colour *= uWalls * (1.05 - 0.12 * clamp(light_grey * 2.0, 0.0, 1.0));
      else if (kind == 0 && vColor.a > 0.99 && face.y > 0.9 && vWorld.y < 0.25 && max(vSize.x, vSize.z) > 0.3) {
        if (vSize.y < 0.06 && light_grey > 0.10) { colour = uMarks * (0.35 + 0.3 * tone); rough = 0.4; }
        else colour *= uWalls * 0.8;
      }
    }
    N = bump(N, at, slope * strength);
  }
  // Rain: darker, glossier ground with standing water in the hollows.
  // Rooms are drawn open to the sky but stay dry: their floors are the ones raised off the ground.
  outdoors = kind == 1 || kind == 9 || kind == 11 || kind == 12 || kind == 14 || ((kind == 2 || kind == 4) && vWorld.y < 0.21);
  if (uWet > 0.01 && outdoors) {
    float up = clamp(face.y, 0.0, 1.0) * uWet;
    float hollow = kind == 1 || kind == 9 ? 0.0 : smoothstep(0.62 - uWet * 0.18, 0.72 - uWet * 0.10, noise2(vWorld.xz * 0.62 + 7.0) * 0.65 + noise2(vWorld.xz * 2.3) * 0.35);
    colour *= 1.0 - up * (0.42 + hollow * 0.25);
    rough = mix(rough, mix(0.34, 0.05, hollow), up * (kind == 1 ? 0.45 : 0.92));
    N = normalize(mix(N, face, up * hollow * 0.94));
    // Rings spread where drops land, on the puddles most.
    float splash = uRain * up * mix(0.22, 1.0, hollow) * smoothstep(26.0, 9.0, away);
    if (splash > 0.01 && kind != 1 && kind != 9) {
      vec2 push = vec2(0.0);
      for (int i = 0; i < 3; i++) {
        vec2 q = vWorld.xz * 3.1 + float(i) * vec2(0.37, 0.71), cell = floor(q);
        float seed = hash2(cell + float(i) * 19.0), age = uTime * 1.35 + seed * 7.0, turn = floor(age);
        age -= turn;
        if (hash2(cell + turn * 3.7 + float(i)) > uRain) continue;
        vec2 from = fract(q) - 0.5 - (vec2(hash2(cell + turn), hash2(cell + turn + 5.0)) - 0.5) * 0.4;
        float r = length(from), ring = r - age * 0.34;
        push += from / max(r, 1e-3) * sin(ring * 52.0) * smoothstep(0.09, 0.0, abs(ring)) * (1.0 - age) * (1.0 - age);
      }
      N = normalize(N + vec3(push.x, 0.0, push.y) * splash * 0.55);
    }
  }
  #endif
  if (uSnowCover > 0.01 && outdoors) {
    float lies = smoothstep(0.45, 0.8, face.y + (noise2(vWorld.xz * 1.3) - 0.5) * 0.5) * uSnowCover;
    lies *= smoothstep(0.0, 0.45, uSnowCover * 1.15 - noise2(vWorld.xz * 0.7 + 3.0) * 0.5 + 0.12);
    colour = mix(colour, vec3(0.80, 0.84, 0.90), lies);
    rough = mix(rough, 0.72, lies); metal *= 1.0 - lies; through *= 1.0 - lies;
    N = normalize(mix(N, face, lies * 0.8));
  }

  float glow = kind >= ${SCREEN} ? 0.0 : clamp(vMaterial.z, 0.0, 1.0);
  float nv = clamp(dot(N, V), 0.02, 1.0);
  vec3 f0 = mix(vec3(0.04), colour, metal);
  #ifdef LEAVES
  // A crown's normals are its volume's, not each leaf's, so it has no glancing edges to shine.
  nv = max(nv, 0.6); f0 = vec3(0.022);
  #endif
  vec3 diffuse = colour * (1.0 - metal);
  rough = clamp(rough, 0.045, 1.0);
  float a2 = pow(rough, 4.0);

  // Sun by day, moon by night.
  float nl = dot(N, uSun), lit = 0.0;
  #ifdef LEAVES
  nl = nl * 0.72 + 0.28;
  #endif
  float shadow = 1.0;
  vec3 light = vec3(0.0);
  if (dot(uSunLight, vec3(1.0)) > 0.001) {
    if (nl > 0.0 || through > 0.0) shadow = sunShadow(face);
    lit = max(0.0, nl) * shadow;
    vec3 H = normalize(uSun + V);
    float nh = max(0.0, dot(N, H)), vh = max(0.0, dot(V, H));
    float d = nh * nh * (a2 - 1.0) + 1.0;
    float k = rough * rough * 0.5 + 0.001;
    float vis = 0.25 / ((nv * (1.0 - k) + k) * (max(nl, 0.0) * (1.0 - k) + k));
    vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
    light += uSunLight * lit * (diffuse + min(fresnel * (a2 / (d * d)) * vis, vec3(24.0)));
    // Sunlight coming through leaves and grass from behind.
    if (through > 0.0) {
      float behind = pow(max(0.0, dot(-V, uSun)), 3.0) * 0.8 + max(0.0, -dot(N, uSun)) * 0.55;
      light += uSunLight * colour * vec3(1.15, 1.25, 0.55) * behind * through * shadow * cavity;
    }
  }

  // Sky light, darker near the ground and in recesses, and its reflection.
  float low = vMaterial.z < -0.5 || face.y > 0.6 ? 1.0 : mix(0.72, 1.0, smoothstep(0.0, 0.45, vWorld.y));
  float open = cavity * low;
  light += diffuse * ambient(N) * open;
  vec3 R = reflect(-V, N);
  vec3 mirrored = R.y > 0.0 ? skyColor(R) : mix(uHorizon * 0.55, uAmbientGround * 0.6, smoothstep(0.0, 0.25, -R.y));
  mirrored = mix(mirrored, ambient(R) * 0.8, smoothstep(0.15, 0.75, rough));
  vec4 r4 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a004 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r4.zw;
  light += mirrored * (f0 * ab.x + ab.y) * open * mix(0.55, 1.0, shadow);

  // Lamps.
  for (int i = 0; i < uLampCount; i++) {
    vec3 to = uLamps[i].xyz - vWorld;
    float d2 = dot(to, to), range = uLamps[i].w;
    float edge = clamp(1.0 - d2 / (range * range), 0.0, 1.0);
    if (edge <= 0.0) continue;
    vec3 L = to * inversesqrt(d2 + 1e-4);
    vec3 power = uLampColor[i] * edge * edge * range * range * 0.16 / (d2 + 1.1);
    float ln = dot(N, L);
    light += power * diffuse * (max(0.0, ln) * 0.82 + 0.18) * cavity;
    vec3 H = normalize(L + V);
    float nh = max(0.0, dot(N, H)), d = nh * nh * (a2 - 1.0) + 1.0;
    vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(V, H)), 5.0);
    light += power * min(fresnel * (a2 / (d * d)) * 0.25, vec3(12.0)) * smoothstep(0.0, 0.15, ln);
  }

  if (kind == 8) {
    // Glass shows more of the sky at a glancing angle and more of the room head on.
    float edge = pow(1.0 - nv, 4.0);
    alpha = clamp(alpha * 0.82 + edge * 0.5, 0.0, 1.0);
    if (glow < 0.05) light += mirrored * (0.05 + edge * 0.5);
  }
  if (kind == ${STEAM}) {
    float inside = clamp(dot(face, V), 0.0, 1.0);
    alpha *= inside * inside * inside;
    light = ambient(vec3(0.0, 1.0, 0.0)) * 1.1 + uSunLight * 0.10;
  }

  light = mix(light, pow(vColor.rgb, vec3(2.0)) * uGlow, glow) + own_light;

  light = seenThroughAir(light, V, away, vWorld.y);
  outColor = vec4(max(light, vec3(0.0)), alpha);
}`;

// The sky behind the world, with drifting clouds.
export const SKY_VERTEX = `
in vec3 position;
uniform mat4 uInverse;
out vec3 vFar;
void main() {
  vec4 p = uInverse * vec4(position.xy, 1.0, 1.0);
  vFar = p.xyz / p.w;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;
export const SKY_FRAGMENT = `
precision highp float;
in vec3 vFar;
out vec4 outColor;
uniform vec3 uEye;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform float uTime;
uniform float uWind;
uniform float uCloud;
uniform float uHaze;
uniform float uStorm;
uniform float uRealm;
uniform vec3 uMist;
uniform vec3 uCrest;
uniform vec3 uShade;
uniform vec2 uCover;
${NOISE}
${SKY}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 low = i.xy + i.z * vec2(37.0, 17.0), high = low + vec2(37.0, 17.0);
  float a = mix(mix(hash2(low), hash2(low + vec2(1.0, 0.0)), f.x), mix(hash2(low + vec2(0.0, 1.0)), hash2(low + vec2(1.0, 1.0)), f.x), f.y);
  float b = mix(mix(hash2(high), hash2(high + vec2(1.0, 0.0)), f.x), mix(hash2(high + vec2(0.0, 1.0)), hash2(high + vec2(1.0, 1.0)), f.x), f.y);
  return mix(a, b, f.z);
}
float billow(vec3 p) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 6; i++) { sum += weight * noise3(p); p = p.zxy * 2.03 + 3.1; weight *= 0.5; }
  return sum;
}
void main() {
  vec3 d = normalize(vFar - uEye);
  vec3 c = skyColor(d);
  if (uRealm > 0.5) {
    // The realm's evening: great violet banks lit rose and gold from the sun's side, with rays
    // fanning out between them.
    float s = max(0.0, dot(d, uSun)), up = max(d.y, 0.0);
    vec3 across = normalize(cross(uSun, vec3(0.13, 1.0, 0.07))), over = cross(across, uSun);
    // Round the sun as a direction, not an angle, which would leave a seam where it starts again.
    vec2 turn = normalize(vec2(dot(d, across), dot(d, over)) + 1e-5);
    float rays = noise2(turn * 5.0 + 20.0 + uTime * 0.02) * noise2(turn * 13.0 + 50.0 - uTime * 0.03);
    c += (uSunGlow * 0.55 + uHorizon * 0.12) * rays * pow(s, 3.0) * 1.5;
    vec3 p = vec3(d.x, d.y * 2.7, d.z) * 2.3 + vec3(uTime * (0.005 + uWind * 0.004), 0.0, uTime * 0.0026);
    float warp = noise3(p * 0.8 + 4.0), body = billow(p + warp * 0.9);
    float edge = mix(0.40, 0.27, uCloud) + uCover.x, density = smoothstep(edge, edge + 0.20, body);
    float towards = billow(p + warp * 0.9 + vec3(uSun.x, uSun.y * 1.2 - 0.25, uSun.z) * 0.24);
    float lit = clamp(0.42 + (body - towards) * 5.0, 0.0, 1.0);
    vec3 shade = uMist * uShade * mix(1.12, 0.78, up);
    vec3 light = uCrest + uSunLight * (0.10 + 0.34 * pow(s, 4.0)) + uSunGlow * pow(s, 8.0) * 0.8;
    vec3 cloud = mix(shade, light, lit * mix(lit, 1.0, uCover.y * uCover.y * 0.5) * mix(uCover.y, 1.0, s));
    c = mix(c, cloud, density * 0.93 * smoothstep(-0.05, 0.05, d.y));
    c = mix(uMist * 0.95, c, smoothstep(-0.07, 0.03, d.y));
  } else if (d.y > 0.015 && uCloud > 0.02) {
    // Heaps of cloud, wider than they are tall, with flatter undersides.
    vec3 p = vec3(d.x, d.y * 2.3, d.z) * 3.4 + vec3(uTime * (0.002 + uWind * 0.003), 0.0, uTime * 0.0012);
    float edge = mix(0.60, 0.22, uCloud);
    float body = billow(p), density = smoothstep(edge, edge + 0.15, body);
    if (density > 0.001) {
      // Thicker towards the sun means less light gets here.
      float towards = billow(p + vec3(uSun.x, uSun.y * 1.4 + 0.5, uSun.z) * 0.22);
      float lit = clamp(0.66 + (body - towards) * 3.4, 0.16, 1.0);
      vec3 cloud = uSunLight * 0.42 * lit + uAmbientSky * 0.85;
      cloud = mix(cloud, vec3(dot(cloud, vec3(0.333))) * vec3(0.52, 0.55, 0.60), uStorm * 0.75);
      float glow = pow(max(0.0, dot(d, uSun)), 24.0);
      cloud += uSunGlow * glow * (1.0 - density) * 0.9;
      c = mix(c, cloud, density * smoothstep(0.015, 0.16, d.y) * 0.96);
    }
  }
  c = mix(c, uHorizon, uHaze * 0.85 * (1.0 - smoothstep(0.0, 0.7, d.y) * 0.4));
  outColor = vec4(c, 1.0);
}`;

// Falling rain and snow around the camera: streaks or flakes wrapped in a box of air that moves
// with the view. position.x: side, position.y: along the streak.
export const FALL_VERTEX = `
precision highp float;
in vec3 position;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uMiddle;
uniform float uTime;
uniform float uWind;
uniform float uSnow;
uniform float uPixel;
out float vAlong;
out float vFade;
out float vSide;
float random(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  float id = float(gl_InstanceID);
  vec3 seed = vec3(random(id), random(id + 0.37), random(id + 0.71)), box = vec3(26.0, 13.0, 26.0);
  float speed = mix(9.5 + seed.x * 3.0, 0.9 + seed.x * 0.5, uSnow);
  vec3 fall = vec3(uWind * mix(2.6, 1.1, uSnow), -speed, uWind * 0.9);
  vec3 p = seed * box + fall * uTime;
  if (uSnow > 0.5) p.xz += vec2(sin(uTime * 0.9 + id), cos(uTime * 0.7 + id * 1.7)) * 0.35;
  p = mod(p - uMiddle + box * 0.5, box) - box * 0.5 + uMiddle;
  p.y = max(p.y, 0.05);
  vec3 to = uEye - p;
  float away = length(to);
  vec3 along = uSnow > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(fall);
  vec3 side = normalize(cross(along, to));
  float width = max(uSnow > 0.5 ? 0.022 : 0.0035, away * uPixel * 0.6), size = uSnow > 0.5 ? width : 0.32;
  gl_Position = uViewProjection * vec4(p + side * position.x * width + along * position.y * size, 1.0);
  vAlong = position.y; vSide = position.x;
  vFade = smoothstep(1.0, 3.0, away) * (1.0 - smoothstep(16.0, 26.0, away));
}`;
export const FALL_FRAGMENT = `
precision highp float;
in float vAlong;
in float vFade;
in float vSide;
out vec4 outColor;
uniform vec3 uAmbientSky;
uniform vec3 uSunLight;
uniform float uSnow;
void main() {
  float shape = uSnow > 0.5 ? 1.0 - smoothstep(0.5, 1.0, length(vec2(vAlong, vSide))) : 1.0 - abs(vAlong);
  vec3 light = uAmbientSky * 1.5 + uSunLight * 0.25 + 0.015;
  outColor = vec4(light * mix(1.0, 1.4, uSnow), shape * vFade * mix(0.30, 0.9, uSnow));
}`;

const SCREEN_HEAD = `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;`;

// Corners and contact lines, from the depth picture: how much of the surroundings nearby surfaces
// hide from each point.
export const OCCLUSION = `${SCREEN_HEAD}
uniform sampler2D uDepth;
uniform vec2 uNearFar;
uniform vec2 uTan;
uniform vec2 uPixel;
uniform float uRadius;
uniform float uFade;
float eyeDepth(vec2 uv) {
  float z = texture(uDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
vec3 place(vec2 uv, float depth) { return vec3((uv * 2.0 - 1.0) * uTan * depth, -depth); }
void main() {
  float depth = eyeDepth(vUv);
  if (depth > uFade) { outColor = vec4(1.0, depth, 0.0, 1.0); return; }
  vec3 p = place(vUv, depth);
  // The surface's direction, from whichever neighbours lie on the same surface.
  vec2 dx = vec2(uPixel.x, 0.0), dy = vec2(0.0, uPixel.y);
  vec3 r = place(vUv + dx, eyeDepth(vUv + dx)) - p, l = p - place(vUv - dx, eyeDepth(vUv - dx));
  vec3 u = place(vUv + dy, eyeDepth(vUv + dy)) - p, d = p - place(vUv - dy, eyeDepth(vUv - dy));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float reach = clamp(uRadius / (depth * uTan.y * 2.0), uPixel.y * 3.0, 0.16);
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float hidden = 0.0;
  const int TAPS = 14;
  for (int i = 0; i < TAPS; i++) {
    float t = (float(i) + 0.5) / float(TAPS), a = turn + t * 6.2832 * 3.0;
    vec2 q = vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * reach * t;
    vec3 v = place(q, eyeDepth(q)) - p;
    float vv = dot(v, v), f = max(0.0, 1.0 - vv / (uRadius * uRadius));
    hidden += f * f * max(0.0, dot(v, n) - 0.012 * uRadius - depth * 0.0012) / (sqrt(vv) * 0.9 + uRadius * 0.04);
  }
  float open = clamp(1.0 - hidden * 2.3 / float(TAPS), 0.0, 1.0);
  // Closer in again, for the dark line where a thing stands on the ground.
  float tight = uRadius * 0.28, near_by = max(reach * 0.28, uPixel.y * 2.5), touching = 0.0;
  const int CLOSE = 7;
  for (int i = 0; i < CLOSE; i++) {
    float t = (float(i) + 0.7) / float(CLOSE), a = turn + 2.0 + t * 6.2832 * 2.0;
    vec2 q = vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * near_by * t;
    vec3 v = place(q, eyeDepth(q)) - p;
    float vv = dot(v, v), f = max(0.0, 1.0 - vv / (tight * tight));
    touching += f * max(0.0, dot(v, n) - 0.02 * tight - depth * 0.0012) / (sqrt(vv) + tight * 0.05);
  }
  open *= clamp(1.0 - touching * 1.5 / float(CLOSE), 0.35, 1.0);
  outColor = vec4(mix(open, 1.0, smoothstep(uFade * 0.6, uFade, depth)), depth, 0.0, 1.0);
}`;
export const OCCLUSION_BLUR = `${SCREEN_HEAD}
uniform sampler2D uMap;
uniform vec2 uStep;
void main() {
  vec2 here = texture(uMap, vUv).rg;
  float sum = here.r, total = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture(uMap, vUv + uStep * float(i)).rg;
    float w = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(s.g - here.g) / (here.g * 0.02 + 0.04));
    sum += s.r * w; total += w;
  }
  outColor = vec4(sum / total, here.g, 0.0, 1.0);
}`;

// Bright light spilling into the lens: shrink the picture step by step, then add it back up.
export const BLOOM_DOWN = `${SCREEN_HEAD}
uniform sampler2D uMap;
uniform vec2 uPixel;
uniform float uThreshold;
vec3 take(vec2 o) {
  vec3 c = min(texture(uMap, vUv + o * uPixel).rgb, vec3(40.0));
  if (uThreshold <= 0.0) return c;
  float bright = max(c.r, max(c.g, c.b)), soft = clamp(bright - uThreshold * 0.6, 0.0, uThreshold * 0.8);
  return c * max(bright - uThreshold, soft * soft / (uThreshold * 1.6 + 1e-4)) / max(bright, 1e-4) / (1.0 + bright * 0.08);
}
void main() {
  vec3 c = take(vec2(0.0)) * 4.0 + take(vec2(-1.0)) + take(vec2(1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0));
  outColor = vec4(c / 8.0, 1.0);
}`;
export const BLOOM_UP = `${SCREEN_HEAD}
uniform sampler2D uMap;
uniform vec2 uPixel;
void main() {
  vec3 c = texture(uMap, vUv + uPixel * vec2(-2.0, 0.0)).rgb + texture(uMap, vUv + uPixel * vec2(2.0, 0.0)).rgb
    + texture(uMap, vUv + uPixel * vec2(0.0, 2.0)).rgb + texture(uMap, vUv + uPixel * vec2(0.0, -2.0)).rgb;
  c += 2.0 * (texture(uMap, vUv + uPixel).rgb + texture(uMap, vUv - uPixel).rgb
    + texture(uMap, vUv + uPixel * vec2(1.0, -1.0)).rgb + texture(uMap, vUv + uPixel * vec2(-1.0, 1.0)).rgb);
  outColor = vec4(c / 12.0, 1.0);
}`;

export const COMPOSITE = `${SCREEN_HEAD}
uniform sampler2D uMap;
uniform sampler2D uOcclusion;
uniform sampler2D uBloom;
uniform float uOcclude;
uniform float uBloomAmount;
uniform float uExposure;
uniform float uNight;
vec3 filmic(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture(uMap, vUv).rgb;
  float open = mix(1.0, texture(uOcclusion, vUv).r, uOcclude);
  // Direct light is hidden less than sky light, and lamps not at all.
  float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(open, 1.0, smoothstep(0.7, 3.0, bright) * 0.6);
  c += texture(uBloom, vUv).rgb * uBloomAmount;
  c *= uExposure;
  // Eyes lose some colour in the dark, and shadows lean blue.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, mix(vec3(l), c, 0.8) * vec3(0.94, 1.0, 1.1), uNight * (1.0 - smoothstep(0.02, 0.4, l)));
  c = filmic(c * 0.8);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.06);
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.22;
  // A trace of grain stops smooth skies from showing bands.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  outColor = vec4(c + (grain - 0.5) / 255.0, 1.0);
}`;

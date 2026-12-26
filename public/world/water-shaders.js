// How water looks in the detailed renderer: pools, basins, ponds, the river and the lake (part of
// WORLD_FRAGMENT in detail-shaders.js), falling water, and the spray of fountains (water.js). The
// realm's falls, streams and lakes (realm/realm-shaders.js) share the same waves. All GLSL ES 3.00.

import { NOISE, SKY } from './shader-parts.js';

export const MAX_SPLASHES = 12;
// Kinds of still water, as water.js tells them apart. An object's material carries the kind, and
// how deep it is in tenths of a metre behind the point.
export const POOL = 1,
  BASIN = 2,
  POND = 3,
  OPEN = 4,
  TANK = 5;

export const WAVES = `
// Small waves crossing at p (metres): their slope in xy and their height, about -1 to 1, in z.
// longest: the length of the longest; blur: metres a pixel covers, beyond which waves are left out.
vec3 waves(vec2 p, float t, float longest, float blur) {
  vec3 sum = vec3(0.0);
  float k = 6.2832 / longest, tall = 1.0, turn = 0.45;
  for (int i = 0; i < 7; i++) {
    float seen = 1.0 - smoothstep(0.6, 2.4, k * blur);
    if (seen <= 0.0) break;
    vec2 way = vec2(cos(turn), sin(turn));
    // Crests are narrower than troughs; longer waves travel faster.
    float at = dot(p, way) * k + t * sqrt(9.8 * k) * 0.42, crest = exp(sin(at) - 1.0), lean = crest * cos(at);
    sum += vec3(way * lean * tall * k * longest * 0.16, (crest - 0.47) * tall) * seen;
    // The small ones ride on the backs of the large.
    p -= way * lean * tall * longest * 0.055;
    turn += 2.31; k *= 1.47; tall *= 0.64;
  }
  return sum;
}
// Sunlight gathered by the waves into a net of bright threads on the floor below: about 1 on average.
float gathered(vec2 p, float t) {
  float near = 1.0;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  for (int layer = 0; layer < 2; layer++) {
    vec2 i = floor(p), f = p - i;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 c = vec2(float(x), float(y));
        float h = hash2(i + c + float(layer) * 31.0) * 6.2832;
        vec2 to = c + 0.5 + 0.4 * vec2(sin(t + h * 3.0), cos(t * 0.83 + h * 5.0)) - f;
        near = min(near, dot(to, to));
      }
    p = turn * p * 1.31 + 4.7; t = t * 1.17 + 2.0;
  }
  float web = smoothstep(0.06, 0.52, near);
  return 0.62 + 2.3 * web * web;
}
// Water coming down: how much of it is white, across (0 to 1 or metres) and by when it left the top,
// so that whatever is in it speeds up as it falls.
float falling(float across, float left, float fine) {
  float n = noise2(vec2(across * 6.0, left * 2.3)) * 0.42 + noise2(vec2(across * 17.0 + 4.0, left * 4.1 + 9.0)) * 0.33;
  return n + noise2(vec2(across * 46.0, left * 8.0)) * 0.25 * fine;
}`;

// The light from water seen from above. style: a kind, above; deep: metres to the floor.
export const WATER = `
uniform int uSplashCount;
uniform vec4 uSplash[${MAX_SPLASHES}];
uniform sampler2D uReflection;
uniform mat4 uReflectionMatrix;
uniform vec2 uReflected;
// Rings spreading from wherever something falls into the water or moves in it: slope, and foam.
vec3 splashes(vec2 p, float t, float blur) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uSplashCount; i++) {
    vec4 s = uSplash[i];
    vec2 off = p - s.xy;
    float r = length(off), out_from = r - s.z, power = abs(s.w), reach = exp(-abs(out_from) * 1.5) * power;
    if (reach < 0.02) continue;
    vec2 way = off / max(r, 0.01) * sign(out_from);
    float wave = abs(out_from) * 17.0 - t * 9.0 + noise2(off * 3.0) * 2.0;
    sum.xy += way * cos(wave) * reach * 0.42 * (1.0 - smoothstep(0.04, 0.16, blur)) * smoothstep(0.0, 0.10, abs(out_from));
    // Broken white water where it lands (not around swimmers, marked by a minus).
    float patchy = noise2(off * 13.0 + t * vec2(1.7, -1.3)) * 0.6 + noise2(off * 31.0 - t * vec2(2.3, 1.9)) * 0.4;
    float white = exp(-out_from * out_from * (s.w < 0.0 ? 22.0 : 34.0)) * power;
    sum.z += smoothstep(0.60 - white * 0.34, 0.80 - white * 0.22, patchy) * smoothstep(0.05, 0.35, white);
  }
  return sum;
}
vec4 water(vec3 colour, vec3 face, vec3 V, float away, float alpha, float style, float deep) {
  vec2 p = vWorld.xz;
  float t = uTime, blur = away * 0.0011 / max(0.12, V.y);
  bool pool = style < 1.5, basin = style > 1.5 && style < 2.5, pond = style > 2.5 && style < 3.5, open = style > 3.5;
  bool bath = pool && deep < 0.4;
  // How far the shore is. Ponds are as irregular as nature makes them, and shallow at the edge.
  float shore = 9.0;
  if (pond) {
    vec2 q = abs(vUnit.xz) * 2.0;
    float ring = pow(pow(q.x, 2.6) + pow(q.y, 2.6), 1.0 / 2.6);
    ring += (noise2(p * 0.9 + 5.0) - 0.5) * 0.24 + (noise2(p * 2.7) - 0.5) * 0.08;
    shore = (0.93 - ring) * min(vSize.x, vSize.z) * 0.5;
    if (shore < -0.12) discard;
    deep *= smoothstep(0.0, 0.9, shore);
  }
  vec3 w = open ? waves(p + vec2(0.12, 0.35) * t, t, 2.6, blur) : waves(p, t, pool ? 1.7 : 0.8, blur);
  vec3 stirred = splashes(p, t, blur);
  float gust = open ? 0.030 + 0.045 * uWind : pool ? 0.085 + 0.02 * uWind : 0.05 + 0.02 * uWind;
  if (bath) gust = 0.022;
  gust *= pond ? smoothstep(0.0, 0.5, shore) : 1.0;
  // Cat's-paws: the wind ruffles some of it and leaves the rest smooth.
  gust *= 0.45 + 1.1 * noise2(p * (open ? 0.16 : 0.35) + t * 0.12);
  if (uWet > 0.02) {
    // Rain: rings where drops land.
    vec2 cell = floor(p * 3.2), drop = fract(p * 3.2) - 0.5;
    float born = t * 1.6 + hash2(cell) * 9.0, age = fract(born);
    drop -= (vec2(hash2(cell + floor(born)), hash2(cell - floor(born) + 7.0)) - 0.5) * 0.5;
    float r = length(drop), ring = r - age * 0.42;
    stirred.xy += drop / max(r, 0.01) * sin(ring * 60.0) * exp(-ring * ring * 420.0) * (1.0 - age) * uWet * 0.7 * (1.0 - smoothstep(0.01, 0.05, blur));
  }
  vec2 slope = w.xy * gust + stirred.xy;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  float nv = clamp(dot(N, V), 0.02, 1.0), shadow = sunShadow(face);

  // Looking down through it: the ray bends at the surface and meets the floor, or a wall.
  vec3 T = refract(-V, normalize(vec3(N.x * 0.45, N.y, N.z * 0.45)), 0.75);
  vec3 floor_colour;
  float path = deep / max(0.2, -T.y), down = deep;
  vec2 at = p + T.xz * path;
  if (pool || basin) {
    vec3 ray = vec3(dot(T.xz, vTurn), T.y, dot(T.xz, vec2(-vTurn.y, vTurn.x)));
    vec2 half_size = vSize.xz * 0.5, q = vLocal.xz;
    float wall;
    if (pool) {
      vec2 to = (sign(ray.xz) * half_size - q) / (abs(ray.xz) + 1e-4) * sign(ray.xz);
      wall = min(abs(to.x), abs(to.y));
    } else {
      float a = dot(ray.xz, ray.xz) + 1e-5, b = dot(q, ray.xz), c = dot(q, q) - half_size.x * half_size.x;
      wall = (-b + sqrt(max(0.0, b * b - a * c))) / a;
    }
    bool side = wall < path;
    path = min(wall, path);
    vec3 hit = vec3(q.x, 0.0, q.y) + ray * path;
    down = -hit.y;
    at = p + T.xz * path;
    if (pool) {
      // Pale glazed tiles, with a dark line down the middle of each lane.
      vec2 tile = side ? vec2(abs(ray.x) * half_size.y > abs(ray.z) * half_size.x ? hit.z : hit.x, hit.y) : hit.xz;
      vec2 grid = abs(fract(tile / 0.25) - 0.5), line = smoothstep(0.5 - 0.035 - blur * 3.0, 0.5, grid);
      float lane = side ? 0.0 : 1.0 - smoothstep(0.11, 0.13 + blur, abs(mod(hit.x, vSize.x * 0.25) - vSize.x * 0.125));
      lane *= step(abs(hit.z), half_size.y - 1.4);
      floor_colour = vec3(0.50, 0.70, 0.74) * (0.94 + 0.12 * hash2(floor(tile / 0.25)));
      floor_colour = mix(floor_colour, vec3(0.30, 0.45, 0.50), max(line.x, line.y) * 0.55 * (1.0 - smoothstep(0.02, 0.09, blur)));
      floor_colour = mix(floor_colour, vec3(0.020, 0.075, 0.16), lane);
      if (side) floor_colour = mix(floor_colour, vec3(0.05, 0.22, 0.38), step(down, 0.25));
      if (bath) floor_colour = vec3(0.68, 0.76, 0.76) * (side ? 0.85 : 1.0);
    } else {
      float worn = noise2(at * 3.0) * 0.6 + noise2(at * 11.0) * 0.4;
      floor_colour = mix(vec3(0.20, 0.21, 0.17), vec3(0.42, 0.40, 0.33), worn) * (side ? 0.7 : 1.0);
      // A few coins, for luck.
      vec2 cell = floor(at * 5.0), coin = fract(at * 5.0) - 0.5 - (vec2(hash2(cell + 3.0), hash2(cell + 8.0)) - 0.5) * 0.6;
      float found = step(0.88, hash2(cell)) * (1.0 - smoothstep(0.055, 0.07, length(coin))) * (side ? 0.0 : 1.0);
      floor_colour = mix(floor_colour, vec3(0.75, 0.48, 0.16), found);
    }
  } else {
    // Mud, sand and pebbles.
    vec2 stone = at * (open ? 2.6 : 5.0), cell = floor(stone);
    float near = 1.0, which = 0.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 c = cell + vec2(float(x), float(y));
        float d = distance(stone, c + 0.5 + (vec2(hash2(c), hash2(c + 19.0)) - 0.5) * 0.7);
        if (d < near) { near = d; which = hash2(c + 5.0); }
      }
    float pebble = 1.0 - smoothstep(0.30, 0.52, near + noise2(at * 0.8) * 0.18);
    vec3 mud = mix(vec3(0.11, 0.085, 0.05), vec3(0.20, 0.16, 0.10), noise2(at * 1.3));
    floor_colour = mix(mud, mix(vec3(0.13, 0.14, 0.13), vec3(0.34, 0.31, 0.26), which) * (1.1 - near * 0.7), pebble * 0.8);
  }
  // Light is lost on the way down and again on the way up, red first.
  vec3 lost = pool ? vec3(0.62, 0.11, 0.055) : basin ? vec3(1.1, 0.30, 0.26) : pond ? vec3(2.6, 1.35, 1.9) : vec3(1.55, 0.62, 0.66);
  vec3 cloudy = pool ? vec3(0.004, 0.10, 0.14) : basin ? vec3(0.01, 0.09, 0.09) : pond ? vec3(0.030, 0.050, 0.022) : vec3(0.008, 0.050, 0.052);
  // The object's own colour leans the water one way or another.
  cloudy *= 0.6 + 0.8 * colour / max(0.05, max(colour.r, max(colour.g, colour.b)));
  float sun_in = max(0.0, uSun.y);
  vec3 bend = refract(-uSun, vec3(0.0, 1.0, 0.0), 0.75);
  float bright = 1.0;
  float net = clamp(1.0 - blur * 9.0, 0.0, 1.0) * smoothstep(0.03, 0.4, down);
  if (net > 0.0) bright = mix(1.0, gathered(at * (pool ? 1.35 : 2.4) - bend.xz * down + w.xy * 0.05, t * 0.75), net * (open ? 0.35 : 0.75));
  vec3 lit = (uSunLight * shadow * sun_in * bright * 0.92 + uAmbientSky * 0.85) * exp(-lost * down);
  vec3 through_it = exp(-lost * path);
  vec3 body = floor_colour * lit * through_it + cloudy * (uAmbientSky + uSunLight * shadow * sun_in * 0.55) * (1.0 - through_it) * 1.6;

  // The sky, and what stands around, in its face.
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.015;
  float mirror = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  mirror *= mix(1.0, 0.72, smoothstep(0.02, 0.4, blur));
  vec3 mirrored = skyColor(normalize(R));
  if (uReflected.x > 0.0 && abs(vWorld.y - uReflected.y) < 0.12) {
    vec4 q = uReflectionMatrix * vec4(vWorld.x, uReflected.y, vWorld.z, 1.0);
    vec2 uv = q.xy / q.w * 0.5 + 0.5 + N.xz * vec2(uMirror, 1.0) * vec2(0.20, 0.34) * (0.4 + 0.6 * nv);
    vec2 e = abs(uv - 0.5);
    mirrored = mix(mirrored, texture(uReflection, clamp(uv, 0.002, 0.998)).rgb, uReflected.x * (1.0 - smoothstep(0.42, 0.5, max(e.x, e.y))));
  }
  vec3 light = mix(body, mirrored, mirror);
  // Sparks of sun.
  vec3 H = normalize(uSun + V);
  float rough = 0.055 + min(0.16, blur * 0.5), a2 = rough * rough, nh = max(0.0, dot(N, H)), d = nh * nh * (a2 - 1.0) + 1.0;
  float spark = min(a2 / (d * d) * 0.08 * (0.02 + 0.98 * pow(1.0 - max(0.0, dot(V, H)), 5.0)) / (nv + 0.1), 18.0);
  light += uSunLight * shadow * spark * step(0.0, uSun.y);
  for (int i = 0; i < uLampCount; i++) {
    vec3 to = uLamps[i].xyz - vWorld;
    float d2 = dot(to, to), range = uLamps[i].w * 2.0, edge = clamp(1.0 - d2 / (range * range), 0.0, 1.0);
    if (edge <= 0.0) continue;
    vec3 L = to * inversesqrt(d2 + 1e-4), power = uLampColor[i] * edge * edge * uLamps[i].w * uLamps[i].w * 0.16;
    float h = max(0.0, dot(N, normalize(L + V))), g = h * h * (a2 - 1.0) + 1.0;
    light += power * (min(a2 / (g * g) * 0.03, 4.0) / (d2 * 0.1 + 1.1) + body * max(0.0, L.y) / (d2 + 1.1));
  }
  // Foam: where water lands, and a thin line lapping at a shore.
  float foam = clamp(stirred.z, 0.0, 1.0);
  if (pond) foam = max(foam, (1.0 - smoothstep(0.0, 0.045, abs(shore - 0.05 - 0.025 * sin(t * 0.9 + noise2(p * 1.5) * 9.0)))) * 0.30 * noise2(p * 9.0));
  vec3 white = vec3(0.80, 0.86, 0.88) * (uAmbientSky * 1.05 + uSunLight * shadow * (0.25 + 0.6 * sun_in));
  light = mix(light, white, foam * 0.85);
  // In the realm water keeps a little light of its own.
  if (uRealm > 0.5 && open) light += vec3(0.010, 0.085, 0.15) * uShine * (0.35 + 0.65 * smoothstep(-0.2, 0.9, w.z));
  if (pond && shore < 0.05) {
    // The wet rim.
    float wet = smoothstep(-0.12, 0.05, shore);
    vec3 mud = vec3(0.060, 0.046, 0.026) * (0.7 + 0.6 * noise2(p * 7.0));
    light = mix(mud * (uSunLight * shadow * sun_in + uAmbientSky) + mirrored * 0.04, light, smoothstep(0.0, 0.05, shore));
    light *= 0.75 + 0.25 * wet;
  }
  if (uSnowCover > 0.01 && !pool) {
    // Thin ice.
    float ice = uSnowCover * (0.55 + 0.3 * noise2(p * 0.8));
    light = mix(light, vec3(0.55, 0.66, 0.74) * (uAmbientSky + uSunLight * shadow * sun_in * 0.7) + mirrored * 0.08, ice);
  }
  return vec4(light, clamp(alpha + (1.0 - alpha) * max(mirror, foam), 0.0, 1.0));
}
// Water standing on end: a tank's side, or a stream from a shower or a spout.
vec4 upright(vec3 N, vec3 V, float alpha, float style) {
  float nv = clamp(dot(N, V), 0.0, 1.0), shadow = sunShadow(N), mirror = 0.02 + 0.7 * pow(1.0 - nv, 4.0);
  vec3 lit = uAmbientSky * 0.9 + uSunLight * shadow * 0.45, mirrored = skyColor(normalize(vec3(reflect(-V, N).x, abs(reflect(-V, N).y) + 0.05, reflect(-V, N).z)));
  if (style > 4.5) return vec4(mix(vec3(0.03, 0.15, 0.20) * lit, mirrored, mirror), alpha);
  float across = atan(vLocal.z, vLocal.x) * 0.55, n = falling(across, sqrt(max(0.0, vSize.y * 0.5 - vLocal.y) * 0.204) * 3.0 - uTime * 1.7, 1.0);
  float white = smoothstep(0.42, 0.72, n);
  return vec4(mix(vec3(0.10, 0.20, 0.24) * lit + mirrored * mirror, vec3(0.85, 0.92, 0.95) * lit, white * 0.8), alpha * (0.22 + 0.6 * white + 0.4 * mirror));
}`;

// A fountain: drops thrown up by the jet that fall back into the bowl, the sheet that spills over the
// bowl's rim, and what it throws up where it lands. Every drop flies as a thrown thing does.
// aSeed: four random numbers for each. uFount: where the jet leaves (metres); uShape: how high it
// rises, the bowl's radius, how far below the rim the basin lies, and how much runs (0 to 1).
export const DROP_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
in vec4 aSeed;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform float uTime;
uniform float uWind;
uniform float uPixel;
uniform vec3 uFount;
uniform vec4 uShape;
out vec2 vAt;
out vec3 vWorld;
out float vAlpha;
const float G = 9.8;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vAt = vec2(0.0); vWorld = vec3(0.0); vAlpha = 0.0;
  float high = uShape.x, bowl = uShape.y, below = uShape.z, turn = aSeed.x * 6.2832, size = 0.0045 + 0.0055 * aSeed.w * aSeed.w;
  vec2 way = vec2(cos(turn), sin(turn));
  vec3 at, going;
  float shown = 1.0;
  if (high < 0.04) return;
  if (aSeed.y < 0.62) {
    // Up, over and back into the bowl.
    float up = sqrt(2.0 * G * high) * (0.80 + 0.22 * aSeed.z), all = 2.0 * up / G;
    float out_by = bowl * (0.10 + 0.78 * aSeed.w) * sqrt(fract(aSeed.x * 91.7)) / all;
    float s = fract(uTime / all + aSeed.y * 37.0) * all;
    at = uFount + vec3(way.x * out_by * s, up * s - 0.5 * G * s * s, way.y * out_by * s);
    going = vec3(way.x * out_by, up - G * s, way.y * out_by);
    size *= 0.8 + 0.7 * smoothstep(0.0, all, s);
  } else if (aSeed.y < 0.90) {
    // Over the rim, in strands that wander.
    float strand = floor(aSeed.x * 34.0) / 34.0 * 6.2832 + 0.10 * sin(uTime * 0.7 + aSeed.x * 40.0) + (aSeed.w - 0.5) * 0.10;
    way = vec2(cos(strand), sin(strand));
    float all = sqrt(2.0 * below / G), s = fract(uTime / all + aSeed.z * 13.0) * all;
    float r = bowl * 1.06 + 0.34 * s;
    at = uFount + vec3(way.x * r, -0.06 - 0.5 * G * s * s, way.y * r);
    going = vec3(way.x * 0.34, -G * s, way.y * 0.34);
    size *= 1.15;
  } else {
    // Thrown up where it lands.
    float up = 0.7 + 1.1 * aSeed.z, all = 2.0 * up / G, s = fract(uTime / all + aSeed.w * 17.0) * all;
    float r = bowl * 1.06 + 0.34 * sqrt(2.0 * below / G) + (aSeed.w - 0.5) * 0.9 * s;
    at = uFount + vec3(way.x * r, -0.06 - below + up * s - 0.5 * G * s * s, way.y * r);
    going = vec3(way.x * 0.3, up - G * s, way.y * 0.3);
    size *= 0.7;
  }
  at.xz += vec2(0.8, 0.6) * uWind * 0.05 * max(0.0, at.y - uFount.y + below) * aSeed.w;
  shown *= smoothstep(0.0, 0.25, uShape.w - aSeed.z * 0.6);
  vec3 V = uEye - at;
  float away = length(V), least = uPixel * away * 0.75, wide = max(size, least);
  // Seen for as long as an eye or a film sees it: a streak along its flight.
  vec3 along = going * 0.011, across = normalize(cross(going + vec3(0.0, 0.0, 0.001), V)) * wide;
  float long_ = max(wide, length(along));
  along = normalize(going) * long_;
  vWorld = at + across * position.x + along * position.y;
  vAt = position.xy;
  vAlpha = shown * min(1.0, size / wide * 1.2) * (0.35 + 0.65 * wide / long_);
  gl_Position = uViewProjection * vec4(vWorld, 1.0);
}`;
export const DROP_FRAGMENT = `
precision highp float;
in vec2 vAt; in vec3 vWorld; in float vAlpha;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uEye;
${SKY}
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0 || vAlpha < 0.01) discard;
  vec3 V = normalize(uEye - vWorld);
  // Each drop bends the whole sky through itself, and burns against the sun.
  float against = pow(max(0.0, dot(-V, uSun)), 6.0);
  vec3 light = uAmbientSky * 1.15 + skyColor(normalize(vec3(-V.x, abs(V.y) + 0.35, -V.z))) * 0.35 + uSunLight * (0.22 + 1.6 * against);
  outColor = vec4(light, vAlpha * (1.0 - r * r) * 0.9);
}`;

// The jet's core and the sheet over the rim: skins of water, streaked by what they carry.
// position: how far round (0 to 1), how far along (0 to 1), and which (0 jet, 1 sheet).
export const SHEET_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
uniform mat4 uViewProjection;
uniform float uTime;
uniform vec3 uFount;
uniform vec4 uShape;
out vec3 vWorld; out vec3 vNormal; out vec3 vRun;
const float G = 9.8;
void main() {
  float turn = position.x * 6.2832, high = uShape.x, bowl = uShape.y, below = uShape.z;
  vec2 way = vec2(cos(turn), sin(turn));
  vec3 at;
  if (position.z < 0.5) {
    float k = position.y, up = sqrt(2.0 * G * high), y = high * 0.98 * k, left = (up - sqrt(max(0.0, up * up - 2.0 * G * y))) / G;
    // Water slows as it climbs, so the jet thickens towards its top.
    float r = 0.020 / max(0.42, pow(1.0 - k, 0.25)) + 0.05 * k * k + 0.012 * k * sin(turn * 3.0 + y * 9.0 - uTime * 14.0);
    at = uFount + vec3(way.x * r, y, way.y * r);
    vRun = vec3(position.x, left, 0.0);
  } else {
    float all = sqrt(2.0 * below / G), s = all * position.y;
    float r = bowl * 1.035 + 0.34 * s + 0.012 * sin(turn * 9.0 + uTime * 1.3) * position.y;
    at = uFount + vec3(way.x * r, -0.045 - 0.5 * G * s * s, way.y * r);
    vRun = vec3(position.x * bowl * 6.2832, s, 1.0);
  }
  vWorld = at; vNormal = vec3(way.x, 0.15, way.y);
  gl_Position = uShape.x < 0.04 ? vec4(2.0, 2.0, 2.0, 1.0) : uViewProjection * vec4(at, 1.0);
}`;
export const SHEET_FRAGMENT = `
precision highp float;
in vec3 vWorld; in vec3 vNormal; in vec3 vRun;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uEye;
uniform float uTime;
uniform vec4 uShape;
${NOISE}
${SKY}
${WAVES}
void main() {
  vec3 V = normalize(uEye - vWorld), N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  float nv = clamp(dot(N, V), 0.0, 1.0), n, cover;
  if (vRun.z < 0.5) {
    n = falling(vRun.x * 1.5, (vRun.y - uTime) * 5.0, 1.0);
    cover = 0.45 + 0.55 * smoothstep(0.35, 0.65, n);
  } else {
    // A glassy skin at the lip that tears into strands on the way down.
    float torn = vRun.y / sqrt(2.0 * uShape.z / 9.8);
    float strand = noise2(vec2(vRun.x * 5.0 + sin(uTime * 0.5) * 0.3, uTime * 0.35)) * 0.6 + noise2(vec2(vRun.x * 13.0, uTime * 0.6 + 7.0)) * 0.4;
    n = falling(vRun.x * 0.9, (vRun.y - uTime) * 4.0, 1.0);
    cover = smoothstep(torn * 0.62 - 0.12, torn * 0.62 + 0.10, strand + (n - 0.5) * 0.35 * torn);
    cover *= mix(0.30, 0.62, smoothstep(0.45, 0.7, n)) * smoothstep(1.02, 0.82, torn);
  }
  float white = smoothstep(0.45, 0.72, n);
  vec3 R = reflect(-V, normalize(N + vec3(n - 0.5, 0.4, 0.5 - n) * 0.5));
  vec3 light = mix(vec3(0.16, 0.26, 0.30), vec3(0.86, 0.93, 0.96), white) * (uAmbientSky * 1.05 + uSunLight * 0.32);
  light += skyColor(normalize(vec3(R.x, abs(R.y) + 0.05, R.z))) * (0.05 + 0.55 * pow(1.0 - nv, 3.0));
  light += uSunLight * pow(max(0.0, dot(R, uSun)), 60.0) * 2.5;
  outColor = vec4(light, clamp(cover * (0.75 + 0.5 * (1.0 - nv)), 0.0, 0.95) * uShape.w);
}`;

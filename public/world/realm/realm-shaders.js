import * as THREE from '../../vendor/three.module.min.js';
import { LAYERS, TILE_METRES, LAYER } from '../detail-textures.js';
import { AIR, BUMP, NOISE, SHADOWS, SKY } from '../detail-shaders.js';
import { WAVES } from '../water-shaders.js';
import { FALL_SECONDS } from './sculpt.js';
import { MATTER as M } from './sculpt.js';

// Shaders for the realm: everything sculpt.js makes, the sea of cloud below the cliffs, the mist
// around them, birds and fireflies. All movement comes from uTime, which stands still while the
// game is paused or the player asks for less motion.

// position, normal, colour (alpha: glow) and matter (what it is, sway, phase, lantern light).
export const REALM_VERTEX = `
precision highp float;
precision highp int;
in vec3 position; in vec4 normal; in vec4 color; in vec4 matter;
uniform mat4 modelMatrix;
uniform float uTime;
uniform float uWind;
#ifdef DEPTH
uniform mat4 projectionMatrix; uniform mat4 viewMatrix;
#elif defined(GROUND)
uniform mat4 uGroundMatrix;
uniform float uMirror;
#else
uniform mat4 uViewProjection;
uniform float uMirror;
#endif
out vec3 vWorld; out vec3 vLocal; out vec3 vNormal; out vec4 vColor; out vec3 vMove;
flat out int vKind;
void main() {
  vKind = int(matter.x + 0.5);
  float sway = matter.y / 255.0, phase = matter.z / 255.0;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 n = mat3(modelMatrix) * normal.xyz;
  #ifndef DEPTH
  // Mirrored homes: worked out as built, and flipped by the camera's matrix.
  world.x *= uMirror; n.x *= uMirror;
  #endif
  if (vKind == ${M.cloth}) {
    float t = uTime * 1.6 + phase * 6.28, wave = sin(t - sway * 4.6 + world.x * 0.4) + 0.4 * sin(t * 2.3 - sway * 9.0);
    world.xyz += normalize(n) * (wave * 0.16 + 0.12) * sway * (0.8 + uWind);
    n.x += cos(t - sway * 4.6) * 0.35 * sway; n.y += sin(t - sway * 5.0) * 0.25 * sway;
  } else if (sway > 0.0 && (vKind == ${M.leaf} || vKind == ${M.petal} || vKind == ${M.bark})) {
    float t = uTime + phase * 6.28;
    float gust = sin(uTime * 0.9 + world.x * 0.16 + world.z * 0.12) + 0.45 * sin(t * 1.7);
    world.xz += vec2(0.8, 0.6) * gust * sway * (0.07 + 0.16 * uWind);
    world.xyz += vec3(0.6, 0.4, -0.5) * sin(t * 3.4 + phase * 19.0) * sway * 0.03;
  }
  vWorld = world.xyz; vLocal = position; vNormal = n; vColor = color; vMove = matter.yzw / 255.0;
  #ifdef DEPTH
  gl_Position = projectionMatrix * viewMatrix * world;
  #elif defined(GROUND)
  gl_Position = uGroundMatrix * world;
  #else
  gl_Position = uViewProjection * world;
  #endif
}`;
export const REALM_DEPTH = `
precision highp float;
precision highp int;
out vec4 outColor;
${THREE.ShaderChunk.packing}
void main() { outColor = packDepthToRGBA(gl_FragCoord.z); }`;

// The realm's lawns from above, for grass to grow on: see GROUND_FRAGMENT (detail-shaders.js).
export const REALM_GROUND = `
precision highp float;
precision highp int;
in vec3 vWorld; in vec3 vLocal; in vec3 vNormal; in vec4 vColor;
flat in int vKind;
out vec4 outColor;
${NOISE}
void main() {
  bool lawn = vKind == ${M.moss} && vColor.a < 0.01 && normalize(vNormal).y > 0.72;
  vec3 colour = pow(vColor.rgb, vec3(2.2)), p = vLocal;
  float broad = noise2(p.xz * 0.09 + p.y * 0.05), patches = noise2(p.xz * 0.31 + 40.0), small = noise2(p.xz * 1.9);
  colour *= 0.20 + broad * 0.30 + patches * 0.26;
  colour = mix(colour, colour * vec3(1.35, 1.1, 0.5), smoothstep(0.45, 0.75, small * 0.6 + patches * 0.4));
  // Thin where the soil shows through.
  bool bare = noise2(p.xz * 0.52 + 9.0) > 0.70;
  outColor = lawn && !bare ? vec4(colour + 0.0005, vWorld.y) : vec4(0.0, 0.0, 0.0, -100.0);
}`;

export const REALM_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vLocal; in vec3 vNormal; in vec4 vColor; in vec3 vMove;
flat in int vKind;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uEye;
uniform float uTime;
uniform float uWet;
uniform float uSnowCover;
uniform float uHaze;
uniform float uFogOffset;
uniform float uDusk;
uniform float uWind;
uniform sampler2DArray uSurfaces;
const float TILE[${LAYERS}] = float[${LAYERS}](${TILE_METRES.map((v) => v.toFixed(3)).join(',')});
${NOISE}
${SKY}
${SHADOWS}
${BUMP}
${AIR}
uniform float uShine;
uniform float uLit;
vec3 ambient(vec3 n) { return mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5); }
${WAVES}
float fbm(vec2 p) { return noise2(p) * 0.5 + noise2(p * 2.1 + 7.0) * 0.28 + noise2(p * 4.4 + 3.0) * 0.22; }
void main() {
  vec3 colour = pow(vColor.rgb, vec3(2.2));
  float glow = vColor.a, sway = vMove.x, phase = vMove.y, warm = vMove.z, t = uTime;
  float away = distance(uEye, vWorld);
  vec3 V = (uEye - vWorld) / away, N = normalize(vNormal);
  // Towards the viewer's side, whichever way the triangle was wound.
  vec3 geo = cross(dFdx(vWorld), dFdy(vWorld));
  if (dot(geo, V) < 0.0) geo = -geo;
  if (dot(N, geo) < 0.0) N = -N;
  vec3 face = N, w = abs(N), p = vLocal;
  float flicker = 0.88 + 0.12 * sin(t * 2.3 + phase * 40.0) * sin(t * 1.1 + phase * 17.0) + 0.05 * sin(t * 9.0 + phase * 60.0);

  if (vKind == ${M.window}) {
    // Leaded panes, each its own shade of amber, brighter towards the hearth below.
    vec2 q = (w.x > w.z ? p.zy : p.xy) * vec2(1.0, 0.8), cell = floor(vec2(q.x + q.y, q.x - q.y) * 1.15);
    float pane = hash2(cell) * 0.6 + noise2(q * 0.6 + t * 0.12) * 0.4;
    vec2 lead = abs(fract(vec2(q.x + q.y, q.x - q.y) * 1.15) - 0.5);
    float came = smoothstep(0.455, 0.485, max(lead.x, lead.y)) * (1.0 - smoothstep(60.0, 160.0, away));
    vec3 fire = colour * mix(vec3(0.95, 0.52, 0.28), vec3(1.05, 0.98, 1.0), pane) * (0.85 + pane * 1.5) * flicker * mix(1.0, 1.5, uDusk) * glow;
    fire *= (1.0 - came * 0.75) * (1.0 + uLit * mix(1.5, 0.9, uDusk));
    // Blue glass is clear, not lit amber: it holds the sky, brighter low down where the hall is.
    float cool = smoothstep(0.0, 0.25, colour.b - colour.r);
    vec3 R = reflect(-V, N);
    fire = mix(fire, fire * (0.16 + 0.5 * pow(pane, 2.0) + 0.35 * uDusk) + skyColor(vec3(R.x, abs(R.y) + 0.1, R.z)) * 0.42 * (1.0 - came), cool);
    outColor = vec4(seenThroughAir(fire, V, away * 0.5, vWorld.y), 1.0);
    return;
  }
  if (vKind == ${M.rune} || vKind == ${M.holo}) {
    float pulse = 0.82 + 0.18 * sin(t * 1.9 + phase * 6.28 + vWorld.y * 0.8);
    float scan = vKind == ${M.holo} ? 0.82 + 0.18 * sin(vWorld.y * 46.0 - t * 5.0) : 1.0;
#ifdef BEAM
    // A floodlight's beam: bright at the lamp, gone at the top, softest where it is seen edge on.
    float soft = pow(w.x + w.z > 0.0 ? abs(dot(normalize(vec3(N.x, 0.0, N.z)), normalize(vec3(V.x, 0.0, V.z)))) : 0.0, 1.6);
    outColor = vec4(colour * uLit * soft * (1.0 - sway) * (1.0 - sway) * mix(0.1, 0.15, uDusk), 0.0);
    return;
#endif
    vec3 c = colour * (0.8 + glow * 3.2) * (1.0 + uLit * 0.8) * pulse * scan;
    outColor = vec4(seenThroughAir(c, V, away * 0.4, max(vWorld.y, -14.0)), vKind == ${M.holo} ? clamp(0.25 + glow * 0.6, 0.0, 0.92) * smoothstep(9.0, 24.0, away) : 1.0);
    return;
  }
  if (vKind == ${M.fall}) {
    // left: seconds since what is here went over the edge, so everything in the water speeds up on
    // its way down; down: how much of the fall is above.
    float u = sway, left = phase * ${FALL_SECONDS}.0, down = warm, blur = away * 0.0011, fine = 1.0 - smoothstep(0.02, 0.10, blur);
    float own = floor(vNormal.x * 9.0 + vNormal.z * 5.0) * 3.7;
    float bent = u + 0.05 * sin(left * 2.6 - t * 1.9 + own) * down;
    float n = falling(bent * 1.05 + own, (left - t) * 1.25, fine);
    // Slower surges: more water, then less.
    float surge = noise2(vec2(bent * 2.4 + own, (left - t) * 0.75 + 20.0));
    float edge = 0.10 + 0.20 * down * noise2(vec2(own, (left - t) * 1.6));
    float rim = smoothstep(0.0, edge, u) * smoothstep(1.0, 1.0 - edge, u);
    // A smooth green lip; then white, torn into strands; then little but spray.
    float broken = smoothstep(0.03, 0.30, left), white = mix(smoothstep(0.62, 0.82, n) * 0.5, smoothstep(0.30, 0.62, n * 0.72 + surge * 0.34), broken);
    float body = mix(0.80, smoothstep(0.16 + down * 0.20, 0.52 + down * 0.16, n * 0.6 + surge * 0.5), broken);
    vec3 R = reflect(-V, normalize(N + vec3(n - 0.5, 0.25, surge - 0.5) * 0.9));
    float shadow = sunShadow(face), behind = pow(max(0.0, dot(-V, uSun)), 4.0);
    vec3 lit = uAmbientSky * 1.25 + uSunLight * shadow * (0.30 + 0.45 * max(0.0, dot(N, uSun)) + 0.9 * behind);
    vec3 clear_ = mix(vec3(0.05, 0.13, 0.15), colour * 0.30, 0.35) * lit + skyColor(normalize(vec3(R.x, abs(R.y) + 0.05, R.z))) * (0.10 + 0.55 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0));
    vec3 foam = mix(vec3(0.80, 0.88, 0.92), colour, 0.10) * lit * (0.62 + 0.55 * n);
    vec3 c = mix(clear_, foam, white) + colour * glow * uShine * (0.05 + 0.16 * white);
    float a = rim * body * mix(0.62, 0.94, white) * (1.0 - smoothstep(0.70, 1.0, down));
    outColor = vec4(seenThroughAir(c, V, away, vWorld.y), clamp(a, 0.0, 1.0));
    return;
  }
  if (vKind == ${M.stream}) {
    float along = phase * 64.0, u = sway, blur = away * 0.0011 / max(0.12, V.y), deep = 0.55 * 4.0 * u * (1.0 - u);
    // Quickest in the middle, and streaked with foam where it hurries.
    float run = along - t * (0.55 + 0.7 * 4.0 * u * (1.0 - u));
    vec3 w_ = waves(vWorld.xz + vec2(0.0, 0.2) * t, t, 1.3, blur);
    float n = noise2(vec2(u * 9.0, run * 0.9)) * 0.55 + noise2(vec2(u * 23.0 + 4.0, run * 2.1)) * 0.45;
    vec2 slope = w_.xy * 0.13 + (vec2(noise2(vec2(u * 9.0 + 0.4, run * 0.9)), noise2(vec2(u * 9.0, run * 0.9 + 0.3))) - noise2(vec2(u * 9.0, run * 0.9))) * 0.22;
    vec3 n_ = normalize(vec3(-slope.x, 1.0, -slope.y)), T = refract(-V, n_, 0.75), R = reflect(-V, n_);
    float path = deep / max(0.25, -T.y), shadow = sunShadow(face), sun_in = max(0.0, uSun.y);
    vec2 at = (vWorld.xz + T.xz * path) * 3.4, cell = floor(at);
    float stone = noise2(at) * 0.6 + noise2(at * 2.7) * 0.4;
    vec3 bed = mix(vec3(0.07, 0.06, 0.04), vec3(0.27, 0.25, 0.20), smoothstep(0.3, 0.75, stone)), lost = vec3(1.9, 0.75, 0.70);
    float net = mix(1.0, gathered(vWorld.xz * 2.0 + T.xz * path, t * 0.8), 0.6 * (1.0 - smoothstep(0.02, 0.09, blur)));
    vec3 through_it = exp(-lost * path);
    vec3 c = bed * (uSunLight * shadow * sun_in * net + uAmbientSky) * exp(-lost * deep) * through_it;
    c += mix(vec3(0.010, 0.060, 0.065), colour * 0.16, 0.35) * (uAmbientSky + uSunLight * shadow * sun_in * 0.5) * (1.0 - through_it) * 1.7;
    c = mix(c, skyColor(normalize(vec3(R.x, abs(R.y) + 0.02, R.z))), 0.02 + 0.9 * pow(1.0 - clamp(dot(n_, V), 0.0, 1.0), 5.0));
    c += uSunLight * shadow * pow(max(0.0, dot(R, uSun)), 260.0) * 4.0;
    float edge_ = min(u, 1.0 - u), lace = noise2(vec2(u * 61.0, run * 7.0)) * 0.6 + noise2(vec2(u * 118.0, run * 15.0)) * 0.4;
    float foam = smoothstep(0.62, 0.95, n + (lace - 0.5) * 0.5) * 0.75 + smoothstep(0.07, 0.0, edge_ + (n - 0.5) * 0.06) * lace * 0.6;
    c = mix(c, vec3(0.80, 0.88, 0.92) * (uAmbientSky * 1.1 + uSunLight * shadow * 0.55), clamp(foam, 0.0, 0.85));
    c += colour * glow * uShine * (0.045 + 0.05 * w_.z);
    outColor = vec4(seenThroughAir(c, V, away, vWorld.y), smoothstep(0.0, 0.05, edge_) * mix(0.85, 1.0, smoothstep(0.05, 0.3, deep)));
    return;
  }
  if (vKind == ${M.lake}) {
    // Open water: long waves and short crossing, calmer and rougher patches, the sky in them all,
    // and the sun's path.
    float blur = away * 0.0011 / max(0.05, V.y), patchy = 0.55 + 0.9 * noise2(p.xz * 0.02 + t * 0.01);
    vec3 w_ = waves(p.xz + vec2(0.3, 0.15) * t, t, 7.0, blur), v_ = waves(p.zx * 1.0 + 31.0, t * 1.2, 1.6, blur);
    vec2 slope = (w_.xy * 0.16 + v_.xy * 0.08) * patchy * (0.8 + 0.5 * uWind);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), R = reflect(-V, n);
    // Waves too far away to see still tilt the water, so it never quite becomes a mirror.
    float unseen = smoothstep(0.3, 4.0, blur), nv = clamp(dot(n, V) + 0.10 * unseen, 0.0, 1.0), mirror = 0.02 + 0.98 * pow(1.0 - nv, 5.0), shadow = sunShadow(face);
    vec3 body = mix(colour * 0.55, vec3(0.012, 0.055, 0.075), 0.5) * (uAmbientSky * 1.1 + uSunLight * shadow * 0.30);
    // Light through the crests.
    body += vec3(0.02, 0.10, 0.10) * smoothstep(0.1, 1.2, w_.z) * (uAmbientSky + uSunLight * shadow * 0.4) * (1.0 - unseen);
    vec3 c = mix(body, skyColor(normalize(vec3(R.x, abs(R.y) + 0.03 + 0.12 * unseen, R.z))), mirror);
    float sharp = mix(420.0, 40.0, unseen);
    c += uSunLight * shadow * pow(max(0.0, dot(R, uSun)), sharp) * mix(9.0, 0.9, unseen);
    // White horses, when it blows.
    float crest = smoothstep(1.25, 1.75, w_.z + 0.5 * noise2(p.xz * 1.9 + t * 0.4)) * smoothstep(0.35, 1.1, uWind) * (1.0 - unseen);
    c = mix(c, vec3(0.80, 0.86, 0.90) * (uAmbientSky + uSunLight * shadow * 0.6), crest * 0.7);
    outColor = vec4(seenThroughAir(c, V, away, 0.0), 0.97);
    return;
  }
  if (vKind == ${M.lava}) {
    vec2 q = p.xz * 0.13 + vec2(t * 0.012, -t * 0.03);
    float warp = fbm(q * 1.4 + 3.0), crust = fbm(q * 2.4 + warp * 1.7 + vec2(0.0, t * 0.02));
    float hot = 1.0 - smoothstep(0.38, 0.62, crust);
    hot *= smoothstep(0.0, 0.7, glow);
    vec3 c = mix(vec3(0.028, 0.014, 0.018), mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.12), hot * hot) * (2.0 + 2.6 * hot), hot);
    c *= 0.86 + 0.14 * sin(t * 0.9 + p.x * 0.1);
    outColor = vec4(seenThroughAir(c, V, away * 0.6, mix(vWorld.y, -24.0, smoothstep(0.15, 0.8, glow))), 1.0);
    return;
  }

  if (vKind == ${M.tower}) {
    // A city block of glass and stone: floors, bays, and a light left on here and there.
    vec2 q = (w.x > w.z ? p.zy : p.xy) / vec2(2.4, 3.3), cell = floor(q), inner = abs(fract(q) - 0.5);
    float pane = (1.0 - smoothstep(0.30, 0.36, inner.x)) * (1.0 - smoothstep(0.32, 0.40, inner.y)) * step(w.y, 0.5);
    pane = mix(pane, 0.62 * step(w.y, 0.5), smoothstep(260.0, 640.0, away));
    vec3 R = reflect(-V, N);
    float edge = 0.14 + 0.7 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0), on = step(mix(0.93, 0.45, uDusk), hash2(cell + floor(phase * 91.0)));
    vec3 wall = colour * (ambient(N) + uSunLight * max(0.0, dot(N, uSun)));
    vec3 glass = colour * 0.16 * ambient(N) + skyColor(vec3(R.x, abs(R.y) + 0.05, R.z)) * (edge + 0.25) + uSunLight * pow(max(0.0, dot(R, uSun)), 40.0) * 1.5;
    glass += vec3(1.0, 0.62, 0.26) * on * mix(0.12, 1.5, uDusk);
    outColor = vec4(seenThroughAir(mix(wall, glass, pane), V, away, vWorld.y), 1.0);
    return;
  }

  float sheen = 0.045, roughness = 0.6, metal = 0.0, through = 0.0, cavity = 1.0, luminance = dot(colour, vec3(0.2126, 0.7152, 0.0722)), alpha = 1.0;
  vec3 shine = vec3(0.0);
  vec2 uv = w.y > max(w.x, w.z) ? p.xz : w.x > w.z ? p.zy : p.xy;
  int layer = -1;
  float size = 1.0, strength = 0.8;
  float broad = noise2(p.xz * 0.09 + p.y * 0.05), small = noise2(uv * 1.9);
  if (vKind == ${M.stone}) { layer = w.y > 0.7 ? ${LAYER.PAVING} : 3; size = w.y > 0.7 ? 2.4 : 5.2; }
  else if (vKind == ${M.rock} || vKind == ${M.earth}) { layer = 14; size = 1.5; strength = 1.5; }
  else if (vKind == ${M.moss}) { layer = 1; size = 2.0; }
  else if (vKind == ${M.roof}) { layer = 9; size = 2.2; }
  else if (vKind == ${M.tile}) { layer = 9; size = 2.8; strength = 1.2; }
  else if (vKind == ${M.wood} || vKind == ${M.bark}) { layer = 2; size = vKind == ${M.bark} ? 2.6 : 1.4; uv = w.y > 0.75 ? uv : uv.yx; strength = vKind == ${M.bark} ? 2.0 : 0.8; }
  else if (vKind == ${M.cloth}) { layer = 6; strength = 0.4; }
  else if (vKind == ${M.plaster}) { layer = 10; size = 2.0; }
  float tone = 1.0, mask = 0.0;
  if (layer >= 0) {
    vec2 at = uv / (TILE[layer] * size);
    vec4 s = texture(uSurfaces, vec3(at, float(layer)));
    tone = s.z * 2.0; mask = s.w;
    N = bump(N, at, (s.xy * 2.0 - 1.0) * strength);
  }

  if (vKind == ${M.stone}) {
    colour *= (0.62 + broad * 0.5) * mix(0.8, 1.2, clamp(tone * 0.6, 0.0, 1.0));
    colour *= 1.0 - mask * 0.45;
    roughness = 0.42 + small * 0.22;
    // Here and there a seam of gold in the dark stone, brightening in turn.
    if (luminance < 0.16 && w.y < 0.5) {
      float vein = abs(noise2(uv * vec2(0.5, 0.16) + 11.0) - 0.5 + 0.12 * noise2(uv * 1.3) - 0.06);
      float thread = 1.0 - smoothstep(0.0, 0.006, vein);
      thread *= smoothstep(0.66, 0.8, noise2(uv * 0.13 + 5.0)) * (1.0 - smoothstep(60.0, 200.0, away));
      shine += vec3(1.0, 0.46, 0.10) * thread * (0.55 + 0.45 * sin(t * 0.8 + p.y * 0.35 + p.x * 0.2)) * 0.8;
    }
  } else if (vKind == ${M.gold}) {
    metal = 0.92; roughness = 0.30;
    // Gilding catches the lanterns; a glint wanders along it.
    shine += colour * (0.10 + 0.16 * uDusk + 0.35 * pow(0.5 + 0.5 * sin(t * 0.7 + p.y * 0.5 + p.x * 0.31 + p.z * 0.27), 12.0));
  } else if (vKind == ${M.metal}) { metal = 0.75; roughness = 0.34; }
  else if (vKind == ${M.roof}) { colour *= tone * (0.75 + broad * 0.4); cavity = 1.0 - mask * 0.4; roughness = 0.44; }
  else if (vKind == ${M.tile}) { colour *= tone * 0.95; cavity = 1.0 - mask * 0.35; roughness = 0.26; }
  else if (vKind == ${M.plaster}) { colour *= tone * (0.78 + broad * 0.3 + small * 0.1); roughness = 0.8; }
  else if (vKind == ${M.wood}) { colour *= mix(0.55, 1.15, clamp(tone * 0.62, 0.0, 1.0)); roughness = 0.62; }
  else if (vKind == ${M.crystal}) {
    // Cut glass: hard facets, a glow deep inside, bright edges against the light.
    float deep_in = fbm(uv * 0.55 + vec2(0.0, t * 0.03) + N.xz * 2.0), rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
    float vein = 1.0 - smoothstep(0.0, 0.03, abs(noise2(uv * 0.5 + 3.0) - 0.5));
    shine += colour * glow * (0.02 + deep_in * deep_in * 1.2 * (0.25 + phase * 1.5) + rim * 1.7 + vein * 0.45) * (0.8 + 0.2 * sin(t * 1.1 + phase * 6.28 + p.y * 0.25));
    colour *= (0.05 + deep_in * 0.24) * (0.3 + phase * 1.4); roughness = 0.07; metal = 0.0; sheen = 0.10 + 0.22 * fract(phase * 7.3);
  } else if (vKind == ${M.rock} || vKind == ${M.earth}) {
    float layers = noise2(vec2(p.y * 0.9 + broad * 3.0, broad * 4.0));
    colour *= tone * (0.75 + layers * 0.85 + broad * 0.35);
    // Strata and cracks, as large as houses.
    colour *= 0.62 + 0.55 * smoothstep(0.25, 0.7, noise2(vec2(uv.x * 0.16, uv.y * 0.42) + 3.0));
    float mossy = vKind == ${M.rock} ? smoothstep(0.42, 0.78, face.y + (small - 0.5) * 0.7 + (broad - 0.5) * 0.5) : 0.0;
    mossy *= smoothstep(-13.0, -3.0, vWorld.y) * (1.0 - smoothstep(40.0, 90.0, vWorld.y));
    colour = mix(colour, mix(vec3(0.045, 0.085, 0.022), vec3(0.13, 0.17, 0.035), small) * (0.7 + tone * 0.35), mossy);
    roughness = mix(0.72, 0.95, mossy);
    if (vWorld.y > 70.0) colour = mix(colour, vec3(0.75, 0.78, 0.86), smoothstep(0.35, 0.6, face.y + (small - 0.5) * 0.3) * smoothstep(0.02, 0.06, sway));
    if (glow > 0.0) {
      // Molten seams in the canyon's walls, hotter lower down.
      float seam = abs(noise2(uv * 0.12 + broad) + 0.45 * noise2(uv * 0.35 + 4.0) - 0.72 - 0.02 * sin(t * 0.4));
      float hot = (1.0 - smoothstep(0.0, 0.035, seam)) * smoothstep(-6.0, -24.0, vWorld.y) * glow;
      shine += mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.6, 0.15), hot) * hot * 3.4 * (0.75 + 0.25 * sin(t * 1.3 + p.y * 0.4));
      shine += vec3(1.0, 0.24, 0.05) * smoothstep(-10.0, -34.0, vWorld.y) * glow * colour * 5.0;
    }
  } else if (vKind == ${M.moss}) {
    float patches = noise2(p.xz * 0.31 + 40.0);
    colour *= tone * (0.20 + broad * 0.30 + patches * 0.26);
    colour = mix(colour, colour * vec3(1.35, 1.1, 0.5), smoothstep(0.45, 0.75, small * 0.6 + patches * 0.4));
    colour = mix(colour, vec3(0.12, 0.05, 0.16), smoothstep(0.66, 0.86, noise2(p.xz * 0.52 + 9.0)) * 0.45 * uShine);
    if (glow > 0.0) {
      // Fields planted in rows (glow), each field its own way (phase).
      vec2 way = vec2(cos(phase * 6.28), sin(phase * 6.28));
      float row = abs(fract(dot(p.xz, way) / 3.2) - 0.5) * 2.0;
      vec3 rows = mix(vec3(0.16, 0.085, 0.045) * (0.7 + tone * 0.4), colour * (0.8 + small * 0.7), smoothstep(0.28, 0.5, row));
      colour = mix(colour, mix(rows, colour * 0.72 + vec3(0.03, 0.017, 0.01), smoothstep(150.0, 420.0, away)), glow);
    }
    // Daisies and small violets, each with its petals and its yellow eye.
    vec2 cell = floor(p.xz * 7.0), off = fract(p.xz * 7.0) - 0.5 - (vec2(hash2(cell + 2.0), hash2(cell + 6.0)) - 0.5) * 0.36;
    float r = length(off), violet = step(0.5, hash2(cell + 9.0)), petals = violet > 0.5 ? 2.5 : 5.5;
    float near = 1.0 - smoothstep(12.0, 40.0, away), out_to = 0.27 * (0.62 + 0.38 * mix(1.0, abs(cos(atan(off.y, off.x) * petals + hash2(cell) * 6.0)), near));
    float speck = step(0.955, hash2(cell)) * (1.0 - smoothstep(out_to - 0.04, out_to + 0.02, r)) * (1.0 - smoothstep(30.0, 90.0, away));
    vec3 bloom = mix(vec3(0.80, 0.80, 0.82), vec3(0.36, 0.16, 0.66), violet) * (0.72 + 1.3 * r);
    bloom = mix(vec3(0.85, 0.52, 0.05), bloom, mix(1.0, smoothstep(0.06, 0.085, r), near));
    colour = mix(colour, bloom, speck * step(0.5, patches + 0.1) * smoothstep(-12.0, -3.0, vWorld.y));
    roughness = 0.95; through = 0.08;
  } else if (vKind == ${M.bark}) {
    colour *= 0.45 + tone * 0.55;
    float mossy = smoothstep(0.25, 0.75, face.y + (small - 0.5) * 0.9) * smoothstep(0.3, 0.6, broad + 0.15);
    colour = mix(colour, vec3(0.10, 0.14, 0.03) * (0.7 + small * 0.7), mossy * 0.85);
    roughness = 0.9;
  } else if (vKind == ${M.leaf}) { colour *= 0.82 + 0.36 * small; through = 0.55; roughness = 0.42; shine += colour * glow * 1.4; }
  else if (vKind == ${M.petal}) {
    through = 0.35; roughness = 0.6;
    shine += colour * glow * (1.7 + 1.4 * uDusk) * (0.82 + 0.18 * sin(t * 1.4 + phase * 6.28));
  } else if (vKind == ${M.cloth}) { colour *= 0.85 + tone * 0.15; roughness = 0.75; through = 0.25; }
  else if (vKind == ${M.panel}) {
    vec2 g = abs(fract(uv * 5.0) - 0.5);
    colour = mix(colour, vec3(0.35, 0.42, 0.6), smoothstep(0.46, 0.49, max(g.x, g.y)) * 0.6);
    roughness = 0.12; metal = 0.3;
    // A band of light sweeps over the cells as they work.
    shine += vec3(0.1, 0.35, 0.8) * pow(0.5 + 0.5 * sin(t * 0.9 - (p.x + p.y) * 1.4), 10.0) * 0.5;
  } else if (vKind == ${M.glass}) { roughness = 0.04; alpha = 0.10; }

  if (uWet > 0.01) { roughness = mix(roughness, 0.16, clamp(face.y, 0.0, 1.0) * uWet * 0.8); colour *= 1.0 - uWet * 0.25 * clamp(face.y, 0.0, 1.0); }
  if (uSnowCover > 0.01 && vKind != ${M.glass}) {
    float lies = smoothstep(0.45, 0.8, face.y + (small - 0.5) * 0.5) * uSnowCover;
    colour = mix(colour, vec3(0.78, 0.80, 0.90), lies); roughness = mix(roughness, 0.7, lies); metal *= 1.0 - lies; shine *= 1.0 - lies * 0.7;
  }

  float nv = clamp(dot(N, V), 0.02, 1.0), nl = dot(N, uSun);
  vec3 f0 = mix(vec3(sheen), colour, metal), diffuse = colour * (1.0 - metal);
  vec3 light = shine;
  float shadow = nl > 0.0 || through > 0.0 ? sunShadow(face) : 0.0;
  float a2 = pow(clamp(roughness, 0.06, 1.0), 4.0);
  vec3 H = normalize(uSun + V);
  float nh = max(0.0, dot(N, H)), d = nh * nh * (a2 - 1.0) + 1.0;
  vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(V, H)), 5.0);
  light += uSunLight * shadow * max(0.0, nl) * (diffuse + min(fresnel * a2 / (d * d) * 0.3, vec3(10.0)));
  if (through > 0.0) light += uSunLight * colour * vec3(1.15, 1.15, 0.7) * through * shadow * (pow(max(0.0, dot(-V, uSun)), 3.0) + max(0.0, -nl) * 0.6);
  light += diffuse * ambient(N) * cavity;
  vec3 R = reflect(-V, N);
  vec3 mirrored = R.y > 0.0 ? skyColor(R) : mix(uHorizon * 0.55, uAmbientGround, smoothstep(0.0, 0.3, -R.y));
  mirrored = mix(mirrored, ambient(R), smoothstep(0.2, 0.8, roughness));
  float edge = pow(1.0 - nv, 5.0);
  light += mirrored * (f0 + (max(vec3(1.0 - roughness), f0) - f0) * edge) * cavity;
  // Lantern light, painted on when the shape was made.
  light += (colour * 1.7 + vec3(0.085)) * vec3(1.0, 0.46, 0.15) * warm * warm * mix(1.7, 2.7, uDusk) * flicker;
  if (vKind == ${M.glass}) {
    alpha = clamp(0.10 + edge * 0.7 + pow(max(0.0, dot(reflect(-V, N), uSun)), 60.0), 0.0, 0.85);
    light = mirrored * (0.35 + edge) + vec3(1.0, 0.62, 0.25) * warm * 0.3;
  }
  outColor = vec4(max(seenThroughAir(light, V, away, vWorld.y), vec3(0.0)), alpha);
}`;

// The sea of cloud the cliffs rise from: a wide sheet heaved into slow billows.
const BILLOWS = `
float heap(vec2 p) { return 1.0 - abs(noise2(p) * 2.0 - 1.0); }
float billow(vec2 p, float t) {
  p += vec2(t * 0.35, t * 0.12);
  vec2 q = p * 0.013;
  float warp = noise2(q * 1.3 + 9.0);
  return noise2(q + warp) * 0.46 + heap(q * 2.3 + warp * 1.4 + t * 0.004) * 0.27 + noise2(q * 5.7 - t * 0.008) * 0.16 + heap(q * 11.0) * 0.07 + noise2(q * 24.0) * 0.04;
}`;
export const CLOUDS_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
uniform mat4 uViewProjection;
uniform vec3 uCentre;
uniform float uTime;
out vec3 vWorld;
${NOISE}
${BILLOWS}
void main() {
  vec3 p = uCentre + position;
  p.y += (billow(p.xz, uTime) - 0.5) * 26.0;
  vWorld = p;
  gl_Position = uViewProjection * vec4(p, 1.0);
}`;
export const CLOUDS_FRAGMENT = `
precision highp float;
precision highp int;
in vec3 vWorld;
out vec4 outColor;
uniform vec3 uEye;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uMist;
uniform vec3 uCrest;
uniform vec3 uShade;
uniform float uTime;
${NOISE}
${SKY}
${BILLOWS}
void main() {
  float h = billow(vWorld.xz, uTime), e = 2.5;
  vec3 n = normalize(vec3(h - billow(vWorld.xz + vec2(e, 0.0), uTime), 0.085, h - billow(vWorld.xz + vec2(0.0, e), uTime)));
  float lit = clamp(dot(n, normalize(uSun + vec3(0.0, 0.25, 0.0))) * 0.75 + 0.3, 0.0, 1.0);
  vec3 c = mix(uMist * uShade, mix(uMist * 1.15, uCrest, 0.45) + uSunLight * vec3(0.20, 0.16, 0.16), lit * smoothstep(0.25, 0.72, h));
  vec3 d = normalize(vWorld - uEye);
  float away = distance(uEye.xz, vWorld.xz);
  c = mix(c, skyColor(vec3(d.x, 0.02, d.z)), smoothstep(330.0, 740.0, away));
  outColor = vec4(c, 1.0);
}`;

// Soft drifting puffs of mist, always turned to the camera. aPuff: where, and how wide.
export const MIST_VERTEX = `
precision highp float;
in vec3 position;
in vec4 aPuff;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform float uTime;
out vec2 vAt;
out float vFade;
out float vSeed;
out vec3 vWorld;
void main() {
  float id = float(gl_InstanceID), t = uTime * 0.05 + id * 1.7;
  vec3 c = aPuff.xyz + vec3(sin(t) * 5.0, sin(t * 1.6) * 1.2, cos(t * 0.8) * 4.0);
  vec3 to = uEye - c;
  float away = length(to);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x)), up = normalize(cross(to, side));
  vWorld = c + side * position.x * aPuff.w + up * position.y * aPuff.w * 0.42;
  vAt = position.xy; vSeed = id;
  vFade = smoothstep(aPuff.w * 0.5, aPuff.w * 1.6, away);
  gl_Position = uViewProjection * vec4(vWorld, 1.0);
}`;
export const MIST_FRAGMENT = `
precision highp float;
precision highp int;
in vec2 vAt;
in float vFade;
in float vSeed;
in vec3 vWorld;
out vec4 outColor;
uniform vec3 uMist;
uniform vec3 uSunLight;
uniform float uTime;
${NOISE}
void main() {
  float r = length(vAt);
  if (r > 1.0) discard;
  vec2 p = vAt * vec2(2.2, 1.4) + vSeed * 7.3;
  float n = noise2(p + vec2(uTime * 0.05, 0.0)) * 0.55 + noise2(p * 2.3 - vec2(uTime * 0.06, 0.0)) * 0.3 + noise2(p * 5.0) * 0.15;
  float a = smoothstep(0.22, 0.72, n * (1.0 - r * r) * 1.5) * (1.0 - r) * vFade;
  outColor = vec4(uMist * (0.72 + vAt.y * 0.22 + n * 0.4) + uSunLight * 0.05, a * 0.72);
}`;

// Spray at the foot of the falls: puffs that leave the water, spread, drift and thin out, and drops
// thrown clear of it. aFall: where it lands and how wide it is; aRun: the way it runs, how far it
// drops, and a random number.
export const SPRAY_VERTEX = `
precision highp float;
precision highp int;
in vec3 position;
in vec4 aFall;
in vec4 aRun;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform float uTime;
uniform float uWind;
uniform float uPixel;
out vec2 vAt;
out vec3 vWorld;
out vec2 vLife;
out float vDrop;
${NOISE}
void main() {
  float a = aRun.w, b = hash2(vec2(a * 91.0, 3.0)), c = hash2(vec2(a * 57.0, 8.0)), w = aFall.w, tall = min(aRun.z, 60.0);
  vec2 run = aRun.xy, side = vec2(run.y, -run.x);
  vDrop = step(0.62, b);
  vec3 at; float size;
  if (vDrop < 0.5) {
    float lasts = 2.2 + 2.4 * c + tall * 0.03, k = fract(uTime / lasts + a * 7.0);
    // Most of it from the foot, some from all down the torn part of the fall.
    float from = (1.0 - sqrt(c)) * tall * 0.55 * step(8.0, tall);
    at = aFall.xyz + vec3(0.0, from, 0.0);
    at.xz += side * (a - 0.5) * w * 1.2 + run * (0.15 + 0.5 * k) * w * (0.5 + b);
    at.y += (0.55 * k - 0.2 * step(0.1, from) * k * tall * 0.3) * (0.5 + min(w, 6.0) * 0.3);
    at.xz += vec2(0.8, 0.6) * uWind * k * lasts * 0.35;
    size = w * (0.22 + 0.60 * sqrt(k)) * (0.6 + 0.6 * b);
    vLife = vec2(smoothstep(0.0, 0.15, k) * (1.0 - k) * (1.0 - k), a * 40.0);
    vec3 to = normalize(uEye - at), x = normalize(vec3(to.z, 0.0, -to.x)), y = cross(to, x);
    vWorld = at + x * position.x * size + y * position.y * size * 0.85;
  } else {
    float up = (1.2 + 2.6 * c) * min(1.5, sqrt(tall / 4.0)), lasts = 2.0 * up / 9.8 + 0.25, s = fract(uTime / lasts + a * 13.0) * lasts;
    vec2 way = run * (0.4 + 1.3 * b) + side * (c - 0.5) * 1.6;
    at = aFall.xyz + vec3(way.x * s, up * s - 4.9 * s * s, way.y * s);
    at.xz += side * (a - 0.5) * w * 1.1;
    vec3 going = vec3(way.x, up - 9.8 * s, way.y), to = uEye - at;
    float wide = max(0.010 + 0.012 * c, uPixel * length(to) * 0.6), long_ = max(wide, length(going) * 0.012);
    vWorld = at + normalize(cross(going, to)) * position.x * wide + normalize(going) * position.y * long_;
    vLife = vec2(min(1.0, 0.018 / wide) * 0.8, 0.0);
  }
  vAt = position.xy;
  gl_Position = uViewProjection * vec4(vWorld, 1.0);
}`;
export const SPRAY_FRAGMENT = `
precision highp float;
precision highp int;
in vec2 vAt; in vec3 vWorld; in vec2 vLife; in float vDrop;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
uniform vec3 uEye;
uniform float uTime;
${NOISE}
${SKY}
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  vec3 V = normalize(uEye - vWorld);
  float behind = pow(max(0.0, dot(-V, uSun)), 5.0), a;
  if (vDrop > 0.5) a = (1.0 - r) * vLife.x;
  else {
    vec2 p = vAt * 1.3 + vLife.y;
    float n = noise2(p + vec2(0.0, uTime * 0.25)) * 0.6 + noise2(p * 2.7 - vec2(uTime * 0.2, 0.0)) * 0.4;
    a = smoothstep(0.15, 0.75, n * (1.0 - r) * 1.5) * (1.0 - r) * vLife.x * 0.62;
    // Not in the viewer's face.
    a *= smoothstep(1.0, 5.0, distance(uEye, vWorld));
  }
  outColor = vec4(vec3(0.86, 0.92, 0.96) * (uAmbientSky * 1.25 + uSunLight * (0.30 + 1.2 * behind)), a);
}`;

// White birds gliding in wide circles. aBird: the circle's middle and radius.
export const BIRD_VERTEX = `
precision highp float;
in vec3 position;
in vec4 aBird;
uniform mat4 uViewProjection;
uniform float uTime;
out float vShade;
void main() {
  float id = float(gl_InstanceID), way = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float a = way * uTime * (5.5 / aBird.w) + id * 2.4;
  vec3 at = aBird.xyz + vec3(sin(a) * aBird.w, sin(uTime * 0.31 + id) * 4.0, cos(a) * aBird.w);
  vec3 ahead = normalize(vec3(cos(a) * way, 0.0, -sin(a) * way)), side = vec3(-ahead.z, 0.0, ahead.x);
  // Beating in bursts, then gliding.
  float beat = sin(uTime * 7.0 + id * 1.9) * (0.35 + 0.65 * smoothstep(-0.2, 0.5, sin(uTime * 0.6 + id)));
  float out_from = abs(position.x), lift = out_from * (0.15 + beat * 0.7) - max(0.0, out_from - 0.55) * 0.5 * (1.0 + beat);
  vec3 p = at + (side * position.x + vec3(0.0, 1.0, 0.0) * lift + ahead * position.z) * 1.9;
  vShade = 0.75 + 0.25 * position.y + lift * 0.3;
  gl_Position = uViewProjection * vec4(p, 1.0);
}`;
export const BIRD_FRAGMENT = `
precision highp float;
in float vShade;
out vec4 outColor;
uniform vec3 uSunLight;
uniform vec3 uAmbientSky;
void main() { outColor = vec4(vec3(0.95, 0.94, 1.0) * vShade * (uAmbientSky * 1.1 + uSunLight * 0.4 + 0.04), 1.0); }`;

// Fireflies and drifting petals of light in the air around what the camera looks at.
export const MOTE_VERTEX = `
precision highp float;
in vec3 position;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uMiddle;
uniform float uTime;
uniform float uPixel;
uniform float uReach;
out vec2 vAt;
out vec3 vTint;
float random(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  float id = float(gl_InstanceID), t = uTime;
  vec3 box = vec3(uReach, uReach * 0.32, uReach), seed = vec3(random(id), random(id + 0.37), random(id + 0.71));
  vec3 p = seed * box + vec3(t * 0.18 + sin(t * 0.5 + id) * 0.9, sin(t * 0.37 + id * 2.1) * 0.7 + t * 0.05, cos(t * 0.43 + id) * 0.9);
  p = mod(p - uMiddle + box * 0.5, box) - box * 0.5 + uMiddle;
  p.y = max(p.y, 0.25);
  vec3 to = uEye - p;
  float away = length(to), blink = pow(0.5 + 0.5 * sin(t * (1.1 + seed.x) + id * 5.0), 3.0);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x)), up = normalize(cross(to, side));
  float size = max(0.032 + seed.y * 0.026, away * uPixel * 1.6);
  vec3 from = abs(p - uMiddle) / (box * 0.5);
  float inside = 1.0 - smoothstep(0.7, 1.0, max(from.x, from.z));
  vTint = mix(vec3(0.25, 0.85, 1.0), seed.z > 0.8 ? vec3(0.85, 0.4, 1.0) : vec3(1.0, 0.72, 0.25), step(0.55, seed.z)) * (0.25 + blink * 1.4) * inside * smoothstep(3.0, 9.0, away);
  vAt = position.xy;
  gl_Position = uViewProjection * vec4(p + side * position.x * size + up * position.y * size, 1.0);
}`;
export const MOTE_FRAGMENT = `
precision highp float;
in vec2 vAt;
in vec3 vTint;
out vec4 outColor;
uniform float uDusk;
void main() {
  float r = 1.0 - min(1.0, length(vAt));
  outColor = vec4(vTint * (r * r * 1.6 + pow(r, 8.0) * 3.0) * mix(0.45, 1.5, uDusk), 0.0);
}`;

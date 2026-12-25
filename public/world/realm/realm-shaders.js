import * as THREE from '../../vendor/three.module.min.js';
import { LAYERS, TILE_METRES, LAYER } from '../detail-textures.js';
import { AIR, BUMP, NOISE, SHADOWS, SKY } from '../detail-shaders.js';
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
  if (vKind == ${M.fall} || vKind == ${M.stream}) {
    bool level = vKind == ${M.stream};
    // Streaks run with the water: down a fall, along a stream.
    float along = level ? -phase * 64.0 : vWorld.y * 0.42, u = sway, rush = level ? 1.3 : 1.9;
    float n = noise2(vec2(u * 7.0, along * 0.6 + t * rush)) * 0.45 + noise2(vec2(u * 19.0 + 4.0, along * 1.1 + t * rush * 1.5)) * 0.35 + noise2(vec2(u * 43.0, along * 2.6 + t * rush * 2.0)) * 0.2;
    float rim = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);
    float foam = smoothstep(0.5, 0.78, n) + (1.0 - rim) * 0.35 * n;
    vec3 deep = colour * vec3(0.5, 0.75, 1.0) * (uAmbientSky * 0.5 + uSunLight * 0.06) + colour * glow * 0.24;
    vec3 white = mix(vec3(0.85, 0.95, 1.0), colour, 0.25) * (uAmbientSky * 1.5 + uSunLight * 0.35 + 0.12) + colour * glow * 0.9;
    vec3 c = mix(deep, white, clamp(foam, 0.0, 1.0));
    float a = rim * mix(level ? 0.72 : 0.42, 0.95, foam);
    if (level) {
      vec3 R = reflect(-V, normalize(vec3((n - 0.5) * 0.5, 1.0, (0.5 - n) * 0.4)));
      c += skyColor(vec3(R.x, abs(R.y), R.z)) * (0.05 + 0.6 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0));
    } else a *= 1.0 - smoothstep(0.72, 1.0, phase);
    outColor = vec4(seenThroughAir(c, V, away, vWorld.y), a);
    return;
  }
  if (vKind == ${M.lake}) {
    // Open water: small waves crossing, the sky in them, and the sun's path.
    float calm = 1.0 - smoothstep(40.0, 420.0, away);
    vec2 a = p.xz * 0.55 + vec2(t * 0.32, t * 0.14), b = p.xz * 1.15 - vec2(t * 0.24, -t * 0.3);
    vec2 slope = vec2(noise2(a + vec2(0.35, 0.0)) - noise2(a - vec2(0.35, 0.0)), noise2(a + vec2(0.0, 0.35)) - noise2(a - vec2(0.0, 0.35))) * 0.30;
    slope += vec2(noise2(b + vec2(0.3, 0.0)) - noise2(b - vec2(0.3, 0.0)), noise2(b + vec2(0.0, 0.3)) - noise2(b - vec2(0.0, 0.3))) * 0.22;
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y) * vec3(0.35 + 0.65 * calm, 1.0, 0.35 + 0.65 * calm)), R = reflect(-V, n);
    float mirror = 0.05 + 0.85 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.6);
    vec3 c = colour * (uAmbientSky * 0.75 + uSunLight * 0.14) + skyColor(vec3(R.x, abs(R.y) + 0.02, R.z)) * mirror;
    c += uSunLight * pow(max(0.0, dot(R, uSun)), 220.0) * 5.0;
    outColor = vec4(seenThroughAir(c, V, away, 0.0), 0.96);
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
    // Specks of small flowers.
    vec2 cell = floor(p.xz * 5.0);
    float speck = step(0.955, hash2(cell)) * (1.0 - smoothstep(0.25, 0.42, length(fract(p.xz * 5.0) - 0.5))) * (1.0 - smoothstep(30.0, 90.0, away));
    colour = mix(colour, hash2(cell + 9.0) > 0.5 ? vec3(0.42, 0.18, 0.75) : vec3(0.75, 0.70, 0.95), speck * step(0.5, patches + 0.1) * smoothstep(-12.0, -3.0, vWorld.y));
    roughness = 0.95; through = 0.08;
  } else if (vKind == ${M.bark}) {
    colour *= 0.45 + tone * 0.55;
    float mossy = smoothstep(0.25, 0.75, face.y + (small - 0.5) * 0.9) * smoothstep(0.3, 0.6, broad + 0.15);
    colour = mix(colour, vec3(0.10, 0.14, 0.03) * (0.7 + small * 0.7), mossy * 0.85);
    roughness = 0.9;
  } else if (vKind == ${M.leaf}) { through = 0.5; roughness = 0.55; shine += colour * glow * 1.4; }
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

import * as THREE from '../vendor/three.module.min.js';

// Surface textures for the detailed renderer (world-renderer-detailed.js). Nothing is downloaded:
// each material's relief and shading are worked out once by the GPU when the world starts, read
// back, and kept as one array texture with mipmaps, so fine detail stays clean at any distance.
// Every layer repeats seamlessly. Channels: red and green hold the surface normal, blue the shade
// (0.5 leaves the object's own colour alone), alpha a mask whose meaning is the layer's own
// (mortar, grout, joints and gaps are 1).

// Layer numbers. The first sixteen match SURFACE in world-materials.js.
export const LAYER = { BOARDS: 16, PAVING: 17 };
export const LAYERS = 18;
const SIZE = 512;
// Metres covered by one repeat of each layer.
export const TILE_METRES = [
  1.0, // plain
  1.6, // grass
  1.0, // timber
  0.96, // brick
  2.0, // stone
  0.8, // steel
  0.3, // fabric
  1.0, // water (drawn by its own waves)
  1.0, // glass
  1.2, // roof
  1.6, // plaster
  1.2, // soil
  1.0, // asphalt
  1.0, // foliage
  9.0, // terrain
  0.6, // tile
  0.96, // boards
  2.4, // paving
];

const BAKE = `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uniform int uLayer;
uniform float uMetres;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// Value noise whose lattice repeats every 'period' cells.
float noise(vec2 p, vec2 period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, period), b = mod(i + 1.0, period);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float fbm(vec2 uv, float cells, int octaves) {
  float sum = 0.0, weight = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += weight * noise(uv * cells + float(i) * 17.0, vec2(cells));
    total += weight; weight *= 0.5; cells *= 2.0;
  }
  return sum / total;
}
// Distance to the nearest scattered point, and that point's own random number.
vec2 cells(vec2 p, float period) {
  vec2 i = floor(p), f = fract(p);
  float best = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, period);
    vec2 o = vec2(hash(c + 3.1), hash(c + 71.7));
    float d = length(g + o - f);
    if (d < best) { best = d; id = hash(c + 131.0); }
  }
  return vec2(best, id);
}
float boardGrain(vec2 p, float seed) {
  // Growth lines wander along the plank, crowding together here and spreading out there.
  float shift = seed * 37.0;
  float wander = noise(vec2(p.x * 2.0, p.y * 3.0) + shift, vec2(2.0, 3.0)) - 0.5;
  float drift = noise(vec2(p.x * 5.0, p.y * 7.0) + shift, vec2(5.0, 7.0)) - 0.5;
  float y = p.y + wander * 0.16 + drift * 0.035;
  float broad = noise(vec2(p.x * 2.0, y * 13.0) + shift, vec2(2.0, 13.0));
  float lines = noise(vec2(p.x * 3.0, y * 44.0) + shift, vec2(3.0, 44.0));
  float fine = noise(vec2(p.x * 5.0, y * 118.0) + shift, vec2(5.0, 118.0));
  float fibre = noise(vec2(p.x * 16.0, y * 236.0) + shift, vec2(16.0, 236.0));
  // Short dark pores lie along the grain.
  float pores = smoothstep(0.74, 0.92, noise(vec2(p.x * 26.0, y * 190.0) + shift, vec2(26.0, 190.0)));
  float g = broad * 0.34 + lines * 0.34 + fine * 0.2 + fibre * 0.12;
  return clamp(smoothstep(0.22, 0.74, g) - pores * 0.3, 0.0, 1.0);
}
// x: height in metres, y: shade (1 = unchanged), z: mask
vec3 surface(vec2 uv) {
  uv = fract(uv);
  if (uLayer == 1) {
    // Grass: short strands lying in several directions.
    vec2 d1 = vec2(uv.x + uv.y, uv.x - uv.y), d2 = uv, d3 = uv.yx;
    float a = noise(vec2(d1.x * 90.0, d1.y * 18.0), vec2(90.0, 18.0));
    float b = noise(vec2(d1.x * 16.0, d1.y * 84.0) + 9.0, vec2(16.0, 84.0));
    float c = noise(vec2(d2.x * 120.0, d2.y * 22.0) + 5.0, vec2(120.0, 22.0));
    float d = noise(vec2(d3.x * 110.0, d3.y * 26.0) + 2.0, vec2(110.0, 26.0));
    float blades = max(max(a, b), max(c, d));
    float clump = fbm(uv, 7.0, 3);
    return vec3(blades * 0.012 + clump * 0.02, 0.42 + blades * 0.68 + (clump - 0.5) * 0.5, blades);
  }
  if (uLayer == 2) {
    float g = boardGrain(uv, 0.0);
    return vec3(g * 0.0006, 0.80 + g * 0.36, g);
  }
  if (uLayer == 3) {
    // Brick: 230 x 70 mm faces in stretcher bond with recessed mortar.
    vec2 p = uv * vec2(4.0, 12.0);
    float row = floor(p.y);
    p.x += mod(row, 2.0) * 0.5;
    vec2 id = vec2(mod(floor(p.x), 4.0), row), f = fract(p);
    vec2 edge = min(f, 1.0 - f) * vec2(0.24, 0.08);
    float rough = fbm(uv, 48.0, 3);
    float inside = smoothstep(0.003, 0.0085, min(edge.x, edge.y) + (rough - 0.5) * 0.004);
    float tone = 0.72 + hash(id + 5.0) * 0.5 + (rough - 0.5) * 0.5;
    return vec3(inside * 0.007 + rough * 0.0025, mix(1.0 + (rough - 0.5) * 0.5, tone, inside), 1.0 - inside);
  }
  if (uLayer == 4 || uLayer == 17) {
    // Concrete: cast texture with pits and stains; paving adds sawn joints.
    float body = fbm(uv, 6.0, 6), fine = fbm(uv + 0.37, 90.0, 2);
    vec2 pit = cells(uv * 46.0, 46.0);
    float hole = (1.0 - smoothstep(0.05, 0.2, pit.x)) * step(0.72, pit.y);
    float h = body * 0.004 + fine * 0.0016 - hole * 0.003;
    float shade = 0.80 + body * 0.32 + (fine - 0.5) * 0.24 - hole * 0.3;
    float joint = 0.0;
    if (uLayer == 17) {
      vec2 g = uv * 2.0, e = min(fract(g), 1.0 - fract(g)) * 1.2;
      float edge = min(e.x, e.y);
      joint = 1.0 - smoothstep(0.004, 0.011, edge);
      shade *= 0.94 + hash(floor(g) + 2.0) * 0.12;
      shade *= 1.0 - joint * 0.45 - (1.0 - smoothstep(0.0, 0.07, edge)) * 0.08;
      h -= joint * 0.008;
    }
    return vec3(h, shade, joint);
  }
  if (uLayer == 5) {
    float brush = noise(vec2(uv.x * 5.0, uv.y * 230.0), vec2(5.0, 230.0));
    float mottled = fbm(uv, 9.0, 4);
    return vec3(brush * 0.00008 + mottled * 0.0006, 0.94 + brush * 0.05 + mottled * 0.07, mottled);
  }
  if (uLayer == 6) {
    // Woven cloth: over-and-under threads.
    vec2 t = uv * 52.0, f = fract(t) - 0.5;
    float over = mod(floor(t.x) + floor(t.y), 2.0);
    float warp = sqrt(max(0.0, 0.25 - f.x * f.x)), weft = sqrt(max(0.0, 0.25 - f.y * f.y));
    float thread = mix(warp * (0.7 + weft), weft * (0.7 + warp), over);
    float slub = noise(vec2(uv.x * 52.0, uv.y * 6.0), vec2(52.0, 6.0));
    return vec3(thread * 0.0011, 0.70 + thread * 0.62 + (slub - 0.5) * 0.12, thread);
  }
  if (uLayer == 9) {
    // Roof: overlapping tiles with a rolled profile.
    vec2 p = uv * vec2(4.0, 4.0);
    vec2 id = vec2(mod(floor(p.x), 4.0), floor(p.y)), f = fract(p);
    float roll = 0.5 + 0.5 * cos((f.x - 0.5) * 6.2832);
    float lap = f.y;
    float edge = smoothstep(0.0, 0.09, f.y);
    float groove = smoothstep(0.0, 0.07, min(f.x, 1.0 - f.x));
    float weather = fbm(uv, 12.0, 4);
    float h = roll * 0.026 + (1.0 - lap) * 0.016 * edge + weather * 0.002;
    float shade = (0.86 + hash(id + 8.0) * 0.2 + (weather - 0.5) * 0.24) * (0.5 + 0.5 * edge) * (0.68 + 0.32 * groove);
    return vec3(h, shade, 1.0 - edge * groove);
  }
  if (uLayer == 10) {
    float stucco = fbm(uv, 44.0, 4), wash = fbm(uv + 0.21, 3.0, 4);
    return vec3(stucco * 0.0017, 0.90 + (stucco - 0.5) * 0.14 + wash * 0.18, stucco);
  }
  if (uLayer == 11) {
    float clods = 1.0 - abs(fbm(uv, 10.0, 5) * 2.0 - 1.0);
    vec2 stone = cells(uv * 20.0, 20.0);
    float pebble = (1.0 - smoothstep(0.12, 0.3, stone.x)) * step(0.66, stone.y);
    float fine = fbm(uv + 0.6, 80.0, 2);
    return vec3(clods * 0.022 + pebble * 0.008 + fine * 0.004, 0.52 + clods * 0.42 + fine * 0.34 + pebble * 0.22, pebble);
  }
  if (uLayer == 12) {
    // Asphalt: crushed stone set in dark binder.
    vec2 a = cells(uv * 92.0, 92.0), b = cells(uv * 48.0 + 0.5, 48.0);
    float stones = max(1.0 - smoothstep(0.18, 0.55, a.x), (1.0 - smoothstep(0.15, 0.5, b.x)) * step(0.55, b.y));
    float wear = fbm(uv, 5.0, 4);
    return vec3(stones * 0.0035 + wear * 0.002, 0.66 + stones * (0.2 + a.y * 0.5) + (wear - 0.5) * 0.4, stones);
  }
  if (uLayer == 13) {
    // Leaves seen from afar.
    vec2 a = cells(uv * 15.0, 15.0), b = cells(uv * 27.0 + 0.4, 27.0);
    float leaf = max(1.0 - a.x, (1.0 - b.x) * 0.86);
    return vec3(leaf * 0.07, 0.25 + leaf * 0.72 + a.y * 0.36, 1.0 - leaf);
  }
  if (uLayer == 14) {
    // Rock: cracked, layered faces.
    float w = fbm(uv, 4.0, 5);
    float ridged = 0.0, weight = 0.5, c = 5.0;
    for (int i = 0; i < 6; i++) {
      ridged += weight * (1.0 - abs(noise(uv * c + float(i) * 7.0 + 0.0, vec2(c)) * 2.0 - 1.0));
      weight *= 0.52; c *= 2.0;
    }
    float strata = noise(vec2(uv.x * 3.0, uv.y * 26.0 + 0.0), vec2(3.0, 26.0));
    return vec3(ridged * 0.75 + strata * 0.12, 0.44 + ridged * 0.55 + (w - 0.5) * 0.5 + (strata - 0.5) * 0.18, ridged);
  }
  if (uLayer == 15) {
    vec2 g = uv * 2.0, e = min(fract(g), 1.0 - fract(g)) * 0.3;
    float edge = min(e.x, e.y), grout = 1.0 - smoothstep(0.0012, 0.0032, edge);
    float cloud = fbm(uv, 5.0, 4);
    return vec3((1.0 - grout) * 0.0016 + smoothstep(0.0, 0.006, edge) * 0.0008,
      mix(0.95 + hash(floor(g) + 4.0) * 0.07 + (cloud - 0.5) * 0.08, 0.74, grout), grout);
  }
  if (uLayer == 16) {
    // Floorboards: 120 mm boards with staggered ends.
    float row = floor(uv.y * 8.0), f = fract(uv.y * 8.0);
    float seed = hash(vec2(row, 3.0)), end = fract(uv.x + seed);
    float side = min(f, 1.0 - f) * 0.12, tip = min(end, 1.0 - end) * 0.96;
    float gap = 1.0 - smoothstep(0.0008, 0.0026, min(side, tip));
    float g = boardGrain(uv, floor(seed * 9.0));
    return vec3(g * 0.0004 - gap * 0.003, (0.78 + g * 0.26 + seed * 0.2) * (1.0 - gap * 0.6), gap);
  }
  float speck = fbm(uv, 70.0, 3);
  return vec3(speck * 0.0004, 0.975 + speck * 0.05, speck);
}
void main() {
  float e = 1.0 / ${SIZE.toFixed(1)};
  vec3 s = surface(vUv);
  float dx = surface(vUv + vec2(e, 0.0)).x - surface(vUv - vec2(e, 0.0)).x;
  float dy = surface(vUv + vec2(0.0, e)).x - surface(vUv - vec2(0.0, e)).x;
  vec3 n = normalize(vec3(-vec2(dx, dy) / (2.0 * e * uMetres), 1.0));
  outColor = vec4(n.xy * 0.5 + 0.5, clamp(s.y * 0.5, 0.0, 1.0), clamp(s.z, 0.0, 1.0));
}`;

export const FULLSCREEN_VERTEX = `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

// One triangle that covers the screen.
export function fullscreenGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  return g;
}

export function bakeSurfaces(renderer) {
  const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BAKE,
      uniforms: { uLayer: { value: 0 }, uMetres: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    }),
    geometry = fullscreenGeometry(),
    mesh = new THREE.Mesh(geometry, material),
    scene = new THREE.Scene(),
    camera = new THREE.Camera(),
    target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false }),
    bytes = SIZE * SIZE * 4,
    data = new Uint8Array(bytes * LAYERS);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const previous = renderer.getRenderTarget();
  for (let layer = 0; layer < LAYERS; layer++) {
    material.uniforms.uLayer.value = layer;
    material.uniforms.uMetres.value = TILE_METRES[layer];
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(
      target,
      0,
      0,
      SIZE,
      SIZE,
      data.subarray(layer * bytes, (layer + 1) * bytes),
    );
  }
  renderer.setRenderTarget(previous);
  target.dispose();
  geometry.dispose();
  material.dispose();
  const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, LAYERS);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

function seeded(seed) {
  let s = seed;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// A sprig of leaves with a clear background, drawn once on a canvas. Its brightness only shades
// the tree's own leaf colour (red channel), and the background keeps the leaf tone so edges do not
// go dark when the picture is shrunk. needles: conifer twigs instead of broad leaves.
export function leafTexture(renderer, { needles = false } = {}) {
  const size = 256,
    canvas = document.createElement('canvas'),
    rand = seeded(needles ? 77 : 41);
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.translate(size / 2, size / 2);
  const grey = (v) => {
    const n = Math.round(Math.max(0, Math.min(1, v)) * 255);
    return `rgb(${n},${n},${n})`;
  };
  if (needles) {
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * Math.PI * 2 + rand() * 0.3,
        reach = size * (0.32 + rand() * 0.15);
      for (let i = 0; i < 26; i++) {
        const t = i / 26,
          x = Math.cos(a) * reach * t,
          y = Math.sin(a) * reach * t;
        for (const side of [-1, 1]) {
          c.strokeStyle = grey(0.42 + rand() * 0.42);
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(x, y);
          const b = a + side * (0.7 + rand() * 0.35),
            l = size * 0.07 * (1.1 - t * 0.6);
          c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
          c.stroke();
        }
      }
    }
  } else {
    // Back leaves first and darkest, so the sprig has depth.
    const count = 64;
    for (let i = 0; i < count; i++) {
      const t = i / count,
        a = i * 2.39996,
        r = size * 0.42 * Math.sqrt(rand()) * (1 - t * 0.2),
        length = size * (0.068 + rand() * 0.036),
        width = length * (0.42 + rand() * 0.12),
        shade = 0.36 + t * 0.4 + rand() * 0.16;
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r);
      c.rotate(a + (rand() - 0.5) * 1.9);
      const blade = new Path2D();
      blade.moveTo(-length, 0);
      blade.quadraticCurveTo(-length * 0.1, -width * 1.25, length, 0);
      blade.quadraticCurveTo(-length * 0.1, width * 1.25, -length, 0);
      c.fillStyle = grey(shade);
      c.fill(blade);
      c.clip(blade);
      // One half of the blade catches more light, either side of a pale midrib.
      c.fillStyle = grey(shade * 0.82);
      c.fillRect(-length, 0, length * 2, width * 2);
      c.strokeStyle = grey(shade * 1.25);
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-length, 0);
      c.lineTo(length, 0);
      c.stroke();
      c.restore();
    }
  }
  const image = c.getImageData(0, 0, size, size),
    data = new Uint8Array(image.data.length);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = image.data[i + 3];
    data[i] = data[i + 1] = data[i + 2] = alpha > 8 ? image.data[i] : 140;
    data[i + 3] = alpha;
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

// A flower head in the unit shape: three rings of cupped petals opening upwards.
export function bloomShape() {
  const position = [],
    normal = [],
    rand = seeded(19);
  for (const [petals, reach, lift, wide] of [
    [9, 0.5, 0.05, 0.2],
    [8, 0.38, 0.2, 0.17],
    [6, 0.22, 0.32, 0.13],
  ])
    for (let i = 0; i < petals; i++) {
      const turn = ((i + rand() * 0.4) / petals) * Math.PI * 2 + reach * 9,
        c = Math.cos(turn),
        s = Math.sin(turn),
        droop = (rand() - 0.5) * 0.08,
        // Along the petal from its base: [distance out, height, half width].
        rows = [
          [0.02, -0.05, 0.03],
          [reach * 0.45, lift * 0.5, wide * 0.8],
          [reach * 0.8, lift + 0.04, wide],
          [reach, lift + droop, wide * 0.45],
        ].map(([out, y, half]) =>
          [-half, half].map((side) => [
            c * out - s * side,
            y + Math.abs(side) * 0.35,
            s * out + c * side,
          ]),
        ),
        n = [c * -0.35, 0.93, s * -0.35];
      for (let k = 0; k < 3; k++) {
        const [a, b] = rows[k],
          [d, e] = rows[k + 1];
        for (const p of [a, b, d, d, b, e]) {
          position.push(...p);
          normal.push(...n);
        }
      }
    }
  return { position: new Float32Array(position), normal: new Float32Array(normal) };
}

// A tree crown (or bush, or tier of a conifer) as many small sprigs facing every way, filling the
// same unit shape as the smooth ball or cone it replaces. Normals point out from the middle, so
// the crown is lit as one soft volume; uv picks the sprig's picture.
// reach: how far sprigs sit from the middle (a clipped bush keeps inside its shape).
export function leafCards({ count, card, cone = false, reach = 0.44, seed = 5 }) {
  const rand = seeded(seed),
    position = new Float32Array(count * 18),
    normal = new Float32Array(count * 18),
    uv = new Float32Array(count * 12);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let i = 0; i < count; i++) {
    const turn = i * 2.39996 + rand() * 0.4;
    let centre, out;
    if (cone) {
      // More sprigs low down, where the tier is widest, drooping outwards.
      const h = 1 - Math.sqrt(rand()),
        r = 0.46 * (1 - h) * (0.72 + rand() * 0.34);
      centre = [Math.cos(turn) * r, h - 0.5 + (rand() - 0.5) * 0.05, Math.sin(turn) * r];
      out = [Math.cos(turn) * 0.8, 0.55, Math.sin(turn) * 0.8];
    } else {
      const y = 1 - ((i + 0.5) / count) * 2,
        flat = Math.sqrt(1 - y * y),
        // Uneven depth breaks up the ball's outline; a few sprigs fill the inside.
        r =
          reach *
          (rand() < 0.2 ? 0.45 + rand() * 0.3 : 0.8 + rand() * 0.3) *
          (1 + 0.1 * Math.sin(turn * 3 + y * 5));
      out = [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
      centre = out.map((v) => v * r);
    }
    // Each sprig faces roughly outwards, tilted at random, and spun in its own plane.
    const facing = new THREE.Vector3(
        out[0] + (rand() - 0.5) * 1.5,
        out[1] + (rand() - 0.5) * 1.5,
        out[2] + (rand() - 0.5) * 1.5,
      ).normalize(),
      across = new THREE.Vector3(0, 1, 0).cross(facing);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
    across.normalize().applyAxisAngle(facing, rand() * Math.PI * 2);
    const up = facing.clone().cross(across),
      half = (card / 2) * (0.75 + rand() * 0.5);
    corners.forEach(([u, v], k) => {
      const p = i * 18 + k * 3,
        point = [0, 1, 2].map(
          (axis) =>
            centre[axis] + (across.getComponent(axis) * u + up.getComponent(axis) * v) * half,
        );
      position.set(point, p);
      const n = new THREE.Vector3(...point.map((x, axis) => x * 0.6 + out[axis] * 0.5)).normalize();
      normal.set([n.x, n.y, n.z], p);
      uv.set([u * 0.5 + 0.5, v * 0.5 + 0.5], i * 12 + k * 2);
    });
  }
  return { position, normal, uv };
}

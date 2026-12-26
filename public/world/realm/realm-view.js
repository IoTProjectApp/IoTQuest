import * as THREE from '../../vendor/three.module.min.js';
import { Sculptor } from './sculpt.js';
import { landmarkFor } from './landmarks.js';
import { sceneFor } from './scenes.js';
import { birdPlaces, mistPlaces, realmPlan, realmTasks } from './realm-scene.js';
import * as SHADERS from './realm-shaders.js';

// Draws the realm (realm-scene.js) in the detailed renderer: makes its geometry a little at a time
// between frames, gives moving pieces their motion, and adds the sea of cloud, mist, birds and
// fireflies.

const TAU = Math.PI * 2;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const scaled = (a, k) => a.map((v) => v * k);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const SQUARE = [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0],
  FACES = [0, 1, 2, 2, 1, 3];

// The frame's own light in the colours of the scene's sky (scenes.js). Brightness still follows the
// time of day and the weather, which quests depend on.
// The sky's colours and the town's between two scenes: f is how much of the second there is.
const TINTS = ['walls', 'roads', 'marks', 'lawn'];
function blended(scene, noon, f) {
  const palette = {};
  for (const [name, value] of Object.entries(scene.palette)) {
    const other = noon.palette[name];
    palette[name] = Array.isArray(value) ? mix(value, other, f) : value + (other - value) * f;
  }
  return {
    ...scene,
    palette,
    ...Object.fromEntries(TINTS.map((name) => [name, mix(scene[name], noon[name], f)])),
  };
}
// How much of the day's plain colours a violet town has: all of them while the sun is well up, none
// at dusk.
export const highDay = (day, height) => {
  const f = clamp01((day - 0.5) / 0.35) * clamp01((height - 0.06) / 0.22);
  return f * f * (3 - 2 * f);
};
export function realmLight(light, frame, scene = sceneFor('legacy')) {
  if (scene.noon) scene = blended(scene, scene.noon, highDay(frame.day, frame.sun.direction[1]));
  const sky = scene.palette,
    day = clamp01(frame.day),
    dull = clamp01(frame.cloud ?? 0.25) ** 2 * 0.8,
    power = Math.max(...light.light),
    byDay = power > 0.35,
    grey = (c) => mix(c, scaled([0.95, 0.96, 1.12], (c[0] + c[1] + c[2]) / 3.6), dull),
    at = (night, colour) => mix(night, grey(colour), day),
    lit = roofTint(landmarkFor(frame.city).theme.roof);
  return {
    ...light,
    light: byDay ? scaled(sky.sun, power * sky.power) : scaled([0.5, 0.52, 1], power * 1.25),
    zenith: at([0.011, 0.007, 0.043], sky.zenith),
    horizon: at([0.06, 0.032, 0.125], sky.horizon),
    sunGlow: scaled(mix(light.sunGlow, sky.glow, 0.6), byDay ? 1.25 : 0.5),
    ambientSky: at([0.062, 0.054, 0.135], sky.above),
    ambientGround: mix([0.024, 0.017, 0.036], sky.below, day),
    mist: at([0.062, 0.04, 0.125], sky.mist),
    glow: Math.max(light.glow, 2.6),
    bloomFrom: Math.min(light.bloomFrom, 1.9),
    dusk: (scene.sky === 'blue' ? 0.12 : 0.35) * (1 - light.night) + light.night,
    // What only the realm's shaders read, by uniform.
    realm: {
      uCrest: at([0.1, 0.066, 0.2], sky.crest),
      uShade: sky.shade,
      uCover: sky.cover,
      uWalls: scene.walls,
      uRoads: scene.roads,
      uMarks: scene.marks,
      uLawn: scene.lawn,
      uRoofs: lit,
      // How thick the air is below the cliffs, and how much water and plants shine by themselves.
      uDeep: scene.open ? 0.12 : 1,
      uShine: scene.magic ? 1 : 0.12,
    },
  };
}
// The town's slates in the city's roof colour: dark roofs stay readable, bright ones are toned down.
const tints = new Map();
function roofTint(hex) {
  if (!tints.has(hex)) {
    const c = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2),
      most = Math.max(...c);
    tints.set(
      hex,
      c.map((v) => (v / most) * (0.42 + 0.5 * Math.min(1, most * 2))),
    );
  }
  return tints.get(hex);
}

// Where a moving piece is at a given moment: see Sculptor.part.
const step = new THREE.Matrix4(),
  turned = new THREE.Matrix4(),
  euler = new THREE.Euler();
const fold = new THREE.Matrix4();
// How far up a roof that folds away is, `passed` seconds on. With the clock stopped (paused, or motion
// reduced) it is simply on or off.
export const folding = (up, shut, passed) =>
  !passed || Math.abs(shut - up) < 0.01 ? shut : up + (shut - up) * Math.min(1, passed * 7);
export function moveTo(
  matrix,
  { spin, bob, swing, sway, rise, drip, slide, track, phase = 0 },
  t,
  out,
) {
  let x = 0,
    y = 0,
    z = 0,
    size = 1;
  euler.set(0, 0, 0);
  if (spin)
    euler.set(((spin[0] * t) % 1) * TAU, ((spin[1] * t) % 1) * TAU, ((spin[2] * t) % 1) * TAU);
  if (sway) euler.y += Math.sin((t / sway[1] + phase) * TAU) * sway[0];
  if (swing) euler[swing[2]] += Math.sin((t / swing[1] + phase) * TAU) * swing[0];
  if (bob) y += Math.sin((t / bob[1] + phase) * TAU) * bob[0];
  if (slide) {
    const v = Math.sin((t / slide[1] + phase) * TAU) * slide[0];
    if (slide[2] === 'x') x += v;
    else z += v;
  }
  if (rise) {
    // Smoke: climbs, spreads, and is gone before it starts again.
    const k = (t / rise[1] + phase) % 1;
    y += k * rise[0];
    x += k * k * rise[0] * 0.3;
    size = Math.sin(Math.PI * Math.min(1, k * 1.02)) * (0.6 + k * 1.3);
  }
  if (drip) {
    const k = (t / drip[1] + phase) % 1;
    size = Math.min(1, k * 1.8);
    if (k > 0.6) y -= ((k - 0.6) / 0.4) ** 2 * drip[0];
  }
  if (track) {
    // Round an oval over hills: [half width, half depth, height, hill, hills, seconds].
    const [rx, rz, high, hill, hills, seconds] = track,
      a = ((t / seconds + phase) % 1) * TAU;
    x += Math.sin(a) * rx;
    z += Math.cos(a) * rz;
    y += high + Math.sin(a * hills) * hill;
    euler.y = Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz);
  }
  step.makeTranslation(x, y, z).multiply(turned.makeRotationFromEuler(euler));
  if (size !== 1) step.multiply(turned.makeScale(size, size, size));
  return out.multiplyMatrices(matrix, step);
}

export class RealmView {
  constructor(scene, light) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    const material = (vertexShader, fragmentShader, options = {}) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader,
        fragmentShader,
        uniforms: light,
        side: THREE.DoubleSide,
        ...options,
      });
    const soft = { transparent: true, depthWrite: false };
    this.materials = {
      solid: material(SHADERS.REALM_VERTEX, SHADERS.REALM_FRAGMENT),
      clear: material(SHADERS.REALM_VERTEX, SHADERS.REALM_FRAGMENT, soft),
      depth: material(SHADERS.REALM_VERTEX, SHADERS.REALM_DEPTH, {
        defines: { DEPTH: 1 },
        uniforms: { uTime: light.uTime, uWind: light.uWind },
      }),
      clouds: material(SHADERS.CLOUDS_VERTEX, SHADERS.CLOUDS_FRAGMENT),
      mist: material(SHADERS.MIST_VERTEX, SHADERS.MIST_FRAGMENT, soft),
      spray: material(SHADERS.SPRAY_VERTEX, SHADERS.SPRAY_FRAGMENT, soft),
      birds: material(SHADERS.BIRD_VERTEX, SHADERS.BIRD_FRAGMENT),
      motes: material(SHADERS.MOTE_VERTEX, SHADERS.MOTE_FRAGMENT, {
        ...soft,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
    };
    // The landmark shines when the technician's program switches its lamps on.
    this.lit = { value: 0 };
    const own = { ...light, uLit: this.lit };
    this.landmarkMaterials = {
      solid: material(SHADERS.REALM_VERTEX, SHADERS.REALM_FRAGMENT, { uniforms: own }),
      clear: material(SHADERS.REALM_VERTEX, SHADERS.REALM_FRAGMENT, { ...soft, uniforms: own }),
    };
    this.beamMaterial = material(SHADERS.REALM_VERTEX, SHADERS.REALM_FRAGMENT, {
      ...soft,
      uniforms: own,
      defines: { BEAM: 1 },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.light = light;
    this.pieces = [];
    this.tasks = [];
  }
  // Draws the realm's own ground around (x, z) into the picture grass grows from.
  drawGround(renderer, camera, matrix, x, z, half) {
    this.groundMaterial ??= new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: { GROUND: 1 },
      vertexShader: SHADERS.REALM_VERTEX,
      fragmentShader: SHADERS.REALM_GROUND,
      uniforms: {
        uTime: this.light.uTime,
        uWind: this.light.uWind,
        uMirror: this.light.uMirror,
        uGroundMatrix: matrix,
      },
      side: THREE.DoubleSide,
    });
    const shown = this.pieces.map(({ mesh }) => [mesh, mesh.visible, mesh.material]);
    for (const { mesh, motion } of this.pieces) {
      const ball = mesh.geometry.boundingSphere,
        solid =
          mesh.material === this.materials.solid || mesh.material === this.landmarkMaterials.solid;
      mesh.visible =
        mesh.visible &&
        solid &&
        !motion &&
        !!ball &&
        Math.abs(ball.center.x - x) < ball.radius + half &&
        Math.abs(ball.center.z - z) < ball.radius + half;
      if (!mesh.visible) continue;
      mesh.material = this.groundMaterial;
      mesh.frustumCulled = false;
    }
    renderer.render(this.group, camera);
    for (const [mesh, visible, material] of shown) {
      mesh.visible = visible;
      if (mesh.material === this.groundMaterial) mesh.frustumCulled = true;
      mesh.material = material;
    }
  }
  // Starts on the scene for a world, if it is not the one already here.
  show(world, city) {
    this.group.visible = true;
    if (this.world === world) return;
    this.clear();
    this.world = world;
    this.plan = realmPlan(world, city);
    this.tasks = realmTasks(this.plan);
    this.air();
  }
  hide() {
    this.group.visible = false;
  }
  get ready() {
    return !this.tasks.length;
  }
  // Makes as much of the scene as fits in a few milliseconds, and moves what moves.
  update({
    mirrored,
    clock,
    shadows,
    eye,
    middle,
    pixel,
    roofs = true,
    open = null,
    light = false,
    landmark = null,
    budget = 9,
  }) {
    this.lit.value = landmark?.lights || 0;
    this.group.scale.x = mirrored ? -1 : 1;
    if (this.tasks.length) {
      const until = performance.now() + budget;
      do this.make(this.tasks.shift());
      while (this.tasks.length && performance.now() < until);
    }
    const passed = Math.max(0, clock - (this.clock ?? clock));
    this.clock = clock;
    for (const piece of this.pieces) {
      if (piece.motion) moveTo(piece.matrix, piece.motion, clock, piece.mesh.matrix);
      piece.mesh.castShadow = shadows && piece.casts;
      // The town's roofs come off with the game's own, to show the rooms: they fold down and back.
      if (piece.folds) {
        const shut = roofs || (open && !open.has(piece.folds.building)) ? 1 : 0;
        piece.up = folding(piece.up, shut, passed);
        piece.mesh.visible = piece.up > 0.02;
        if (!piece.motion) piece.mesh.matrix.identity();
        if (piece.up < 1)
          piece.mesh.matrix.premultiply(
            fold.makeScale(1, piece.up, 1).setPosition(0, piece.folds.foot * (1 - piece.up), 0),
          );
      }
      // Weaker devices leave out the smallest flowers.
      else if (piece.mesh.name === 'meadow') piece.mesh.visible = !light;
      else if (piece.mesh.name === 'beams') piece.mesh.visible = this.lit.value > 0.01;
    }
    this.motes.visible = eye[1] < 70;
    const u = this.light,
      dx = middle[0] - eye[0],
      dz = middle[2] - eye[2],
      l = Math.hypot(dx, dz) || 1,
      ahead = Math.min(1, 15 / l);
    u.uMiddle.value.set(eye[0] + dx * ahead, Math.max(5, eye[1] * 0.6), eye[2] + dz * ahead);
    u.uReach.value = 44;
    u.uPixel.value = pixel;
  }
  make([name, build, casts, folds]) {
    const sculptor = new Sculptor();
    build(sculptor);
    this.add(sculptor, casts, name, null, folds);
    if (sculptor.falls.length) this.spray(sculptor.falls);
  }
  // The spray of some falls (sculpt.js: waterfall()).
  spray(falls) {
    const at = [],
      run = [];
    let n = 0;
    for (const [x, y, z, w, dx, dz, drop] of falls)
      for (let i = 0, all = w > 2 ? 34 : 9; i < all; i++) {
        at.push(x, y, z, w);
        // Spread evenly, never in rows.
        run.push(dx, dz, drop, (++n * 0.6180339) % 1);
      }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SQUARE), 3));
    g.setIndex(FACES);
    g.setAttribute('aFall', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute('aRun', new THREE.InstancedBufferAttribute(new Float32Array(run), 4));
    g.instanceCount = n;
    const mesh = new THREE.Mesh(g, this.materials.spray);
    mesh.name = 'spray';
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    this.group.add(mesh);
    this.pieces.push({ mesh, casts: false });
  }
  // folds: the building it stands on and the height it folds down to, for what comes off with a roof.
  add(sculptor, casts, name, part = null, folds = null) {
    for (const which of ['solid', 'clear']) {
      if (!sculptor[which].position.length) continue;
      const material =
        name === 'beams'
          ? this.beamMaterial
          : (name === 'landmark' ? this.landmarkMaterials : this.materials)[which];
      const mesh = new THREE.Mesh(sculptor.geometry(which), material);
      mesh.name = name;
      mesh.matrixAutoUpdate = false;
      if (part) mesh.matrix.copy(part.matrix);
      mesh.customDepthMaterial = this.materials.depth;
      if (which === 'clear') mesh.renderOrder = 3;
      this.group.add(mesh);
      this.pieces.push({
        mesh,
        matrix: part?.matrix,
        motion: part?.motion,
        casts: casts && which === 'solid',
        folds,
        up: 1,
      });
    }
    for (const p of sculptor.parts) {
      // Pieces of a moving piece move with it.
      const inside = part ? { ...p, matrix: part.matrix.clone().multiply(p.matrix) } : p;
      this.add(
        p.sculptor,
        false,
        name,
        { ...inside, motion: part ? { ...part.motion, ...p.motion } : p.motion },
        folds,
      );
    }
  }
  // Cloud below, mist, birds and fireflies.
  air() {
    const { bounds } = this.plan,
      rings = 70,
      spokes = 84,
      points = [],
      index = [];
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j < spokes; j++) {
        const r = 6 + 760 * (i / rings) ** 1.7,
          a = (j / spokes) * TAU;
        points.push(Math.sin(a) * r, 0, Math.cos(a) * r);
        if (i < rings) {
          const p = i * spokes + j,
            q = i * spokes + ((j + 1) % spokes);
          index.push(p, q, p + spokes, q, q + spokes, p + spokes);
        }
      }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    sheet.setIndex(index);
    this.light.uCentre.value.set(
      (bounds[0] + bounds[1]) / 2,
      -46,
      (bounds[2] + bounds[3]) / 2 - 60,
    );
    const add = (geometry, name, order = 0) => {
      const mesh = new THREE.Mesh(geometry, this.materials[name]);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.name = name;
      this.group.add(mesh);
      this.pieces.push({ mesh, casts: false });
      return mesh;
    };
    if (!this.plan.scene.open) add(sheet, 'clouds', 0.4);
    const many = (corners, faces, attribute, values) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
      g.setIndex(faces);
      if (attribute)
        g.setAttribute(
          attribute,
          new THREE.InstancedBufferAttribute(new Float32Array(values.flat()), 4),
        );
      return g;
    };
    const mist = mistPlaces(this.plan),
      birds = birdPlaces(this.plan);
    const puffs = many(SQUARE, FACES, 'aPuff', mist);
    puffs.instanceCount = mist.length;
    add(puffs, 'mist', 2);
    // A body, two wings in two halves, and a tail.
    const flock = many(
      [
        0, 0, 0.5, 0, 0.3, -0.35, 0.09, 0, 0, -0.09, 0, 0, 0.55, 0, 0.12, 0.5, 0, -0.2, 1.1, 0,
        -0.16, -0.55, 0, 0.12, -0.5, 0, -0.2, -1.1, 0, -0.16, 0.12, 0, -0.62, -0.12, 0, -0.62,
      ],
      [0, 2, 3, 2, 1, 3, 2, 4, 5, 2, 5, 1, 4, 6, 5, 3, 8, 7, 3, 1, 8, 7, 8, 9, 1, 10, 11],
      'aBird',
      birds,
    );
    flock.instanceCount = birds.length;
    add(flock, 'birds');
    const motes = many(SQUARE, FACES);
    motes.instanceCount = 190;
    this.motes = add(motes, 'motes', 4);
  }
  clear() {
    for (const { mesh } of this.pieces) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.pieces = [];
    this.tasks = [];
    this.world = null;
  }
  dispose() {
    this.clear();
    for (const m of [
      ...Object.values(this.materials),
      ...Object.values(this.landmarkMaterials),
      this.beamMaterial,
    ])
      m.dispose();
    this.group.removeFromParent();
  }
}

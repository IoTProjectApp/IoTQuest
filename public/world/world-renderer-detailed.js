import * as THREE from '../vendor/three.module.min.js';
import { ThreeWorldRenderer } from './world-renderer-three.js';
import { color, frustumTest, geometryKey, writeInstance } from './world-renderer-webgl.js';
import { SURFACE, surfaceForMesh } from './world-materials.js';
import {
  bakeSurfaces,
  bloomShape,
  fullscreenGeometry,
  FULLSCREEN_VERTEX,
  leafCards,
  leafTexture,
} from './detail-textures.js';
import * as SHADERS from './detail-shaders.js';
import { RealmView, realmLight } from './realm/realm-view.js';
import { Monuments } from './realm/monuments.js';
import { realmOutlook } from './realm/realm-scene.js';
import { sceneFor } from './realm/scenes.js';
import { AmbientLife } from './ambient-life.js';
import { AnimalHerd } from './animal-herd.js';
import { VehicleFleet } from './vehicle-fleet.js';
import { vehicleShape } from './vehicle-shapes.js';
import { CLOTH, softKey, softKind, softShape } from './soft-shapes.js';
import { plainWater, waterCode, WaterView } from './water.js';
import { MAX_SPLASHES } from './water-shaders.js';

// The world with realistic light, for devices with a graphics processor: sun and moon shadows from
// every object, textured and shiny surfaces, leafy trees, a real sky with clouds, soft shading in
// corners, and lamps that glow. It draws the same objects from the same frame description as
// ThreeWorldRenderer, whose plainer look it falls back to (setDetailed(false)) on software WebGL,
// where all this would be far too slow, or when the player turns detailed graphics off.

// Soft furnishings larger than this on screen (their radius in pixels) are given their full shape.
const SOFT_PIXELS = 13;
const { MAX_LAMPS, LIGHT_POOL, PETAL, PAINT, STEAM, SCREEN, SCREENS } = SHADERS;

// Settings from best to lightest. A device that cannot keep up steps down (see pace()).
export const LEVELS = [
  { scale: 1, samples: 4, shadow: 2048, occlusion: true, bloom: true, grass: 230 },
  { scale: 0.8, samples: 4, shadow: 2048, occlusion: true, bloom: true, grass: 150 },
  { scale: 0.7, samples: 2, shadow: 1024, occlusion: true, bloom: true, grass: 0 },
  { scale: 0.55, samples: 0, shadow: 1024, occlusion: false, bloom: false, grass: 0 },
];

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const scaled = (a, k) => a.map((v) => v * k);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// The light in a frame, in linear values: the sun or moon, the sky's colours, the soft light from
// above and below, and how the eye adjusts to it.
export function frameLight(frame) {
  const { sun, day } = frame,
    cloud = clamp01(frame.cloud ?? 0.25),
    height = Math.max(0, sun.direction[1]),
    warm = clamp01((0.5 - height) * 2.2) ** 1.25,
    sunPower = 3.4 * sun.strength * day,
    dark = 1 - clamp01((day - 0.05) / 0.5),
    dull = cloud ** 2;
  let direction = sun.direction,
    light = scaled(mix([1, 0.94, 0.84], [1, 0.5, 0.2], warm), sunPower);
  // After dark the moon takes over; with no moon up, a faint glow from high in the sky keeps
  // shapes readable.
  if (sunPower < 0.14) {
    const moon = frame.moon,
      up = moon && moon.direction[1] > 0.12;
    direction = up ? moon.direction : [0.36, 0.82, 0.44];
    light = scaled([0.42, 0.56, 0.92], (up ? 0.1 + 0.16 * moon.illumination : 0.09) * dark);
    light = scaled(light, 1 - cloud * 0.55);
  }
  const low = warm * clamp01(sunPower),
    zenith = mix(
      [0.003, 0.0075, 0.023],
      mix(mix([0.075, 0.215, 0.64], [0.13, 0.2, 0.46], low), [0.4, 0.44, 0.5], dull * 0.85),
      day,
    ),
    horizon = mix(
      [0.014, 0.024, 0.052],
      mix(mix([0.44, 0.67, 1.0], [0.95, 0.58, 0.34], low), [0.6, 0.64, 0.68], dull * 0.8),
      day,
    ),
    above = mix(
      mix(zenith, horizon, 0.55),
      [0.5, 0.51, 0.53].map((v) => v * day),
      0.5,
    );
  return {
    direction,
    light,
    zenith,
    horizon,
    sunGlow: scaled(mix([1, 0.9, 0.72], [1, 0.46, 0.16], warm), sunPower * 0.42 * (1 - dull * 0.7)),
    ambientSky: scaled(above, 1.02 + dark * 0.5),
    ambientGround: mix(
      [0.012, 0.014, 0.02],
      mix([0.2, 0.19, 0.17], [0.3, 0.26, 0.19], clamp01(sunPower / 3)),
      day,
    ),
    exposure: 0.92 + dark * 0.8,
    glow: 1.8 + dark * 3.2,
    bloomFrom: 3.6 - dark * 2.7,
    night: dark,
  };
}

// Green balls (bushes, hedges, topiary) get leaves; so do the crowns and tiers of trees.
const leafy = new WeakMap();
export function leafKind(m) {
  let kind = leafy.get(m);
  if (kind === undefined) {
    kind = null;
    if (!m.actor && !m.device && !m.sky && !m.emission && !m.surface && !m.worldSky) {
      const [r, g, b] = color(m.color),
        green = g > r * 1.03 && g > b * 1.1,
        [w, h, d] = m.size;
      if (m.shape === 'foliage') kind = 'crown';
      else if (m.leaves) kind = 'bush';
      else if (m.shape === 'sphere' && green && Math.min(w, h, d) > 0.3 && Math.max(w, d) < 5)
        kind = 'bush';
      else if (m.shape === 'cone' && green && m.vegetation === 'tree') kind = 'tier';
    }
    leafy.set(m, kind);
  }
  return kind;
}
// The dark discs painted under things to suggest a shadow: real ones take their place.
export const paintedShadow = (m) => {
  if (m.shape !== 'sphere' || m.size[1] > 0.05 || !(m.opacity < 0.25)) return false;
  const [r, g, b] = color(m.color);
  return Math.max(r, g, b) < 0.36;
};
// Plants that fill a flower bed around the few the game places in it: low leaves and small blooms,
// always the same for the same bed.
const planted = new WeakMap();
export function bedPlants(bed) {
  let plants = planted.get(bed);
  if (!plants) {
    const [x, y, z] = bed.pos,
      [w, h, d] = bed.size,
      top = y + h / 2;
    let seed = Math.abs(Math.round(x * 73 + z * 179)) + 7;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      spot = () => [x + (rand() - 0.5) * (w - 0.24), z + (rand() - 0.5) * (d - 0.24)],
      colours = ['#e8b23c', '#d9654a', '#e9dfd2', '#c65b86', '#8f74c9'],
      own = Math.floor(rand() * colours.length);
    plants = [];
    for (let i = 0; i < 26; i++) {
      const [px, pz] = spot(),
        size = 0.2 + rand() * 0.16;
      plants.push({
        shape: 'sphere',
        pos: [px, top + size * 0.3, pz],
        size: [size, size * 0.9, size],
        color: i % 3 ? '#6f8f52' : '#83a05c',
        rotation: [0, rand() * 6, 0],
        leaves: true,
      });
    }
    for (let i = 0; i < 24; i++) {
      const [px, pz] = spot(),
        size = 0.08 + rand() * 0.05,
        tall = 0.2 + rand() * 0.12,
        lean = [(rand() - 0.5) * 0.7, rand() * 6, (rand() - 0.5) * 0.7];
      plants.push({
        shape: 'sphere',
        pos: [px, top + tall, pz],
        size: [size, size, size],
        color: colours[(own + (i % 3 === 0 ? 1 : 0)) % colours.length],
        rotation: lean,
        flower: 'head',
        extra: true,
      });
      plants.push({
        shape: 'cylinder',
        pos: [px, top + tall / 2, pz],
        size: [0.009, tall, 0.009],
        color: '#5f8a44',
        surface: 'foliage',
      });
    }
    // Earth inside a stone rim.
    plants.push({
      shape: 'box',
      pos: [x, top + 0.004, z],
      size: [w - 0.16, 0.05, d - 0.16],
      rotation: bed.rotation || [0, 0, 0],
      color: '#7a5a3c',
      surface: 'soil',
      rounded: false,
    });
    planted.set(bed, plants);
  }
  return plants;
}
// Scales one instance on its own axes, as written by writeInstance.
function shrink(out, offset, x, y, z) {
  [x, y, z].forEach((k, axis) => {
    for (let i = 0; i < 4; i++) out[offset + axis * 4 + i] *= k;
  });
}
const CARDS = {
  'leaves:crown:close': { count: 1000, card: 0.145 },
  'leaves:crown:near': { count: 420, card: 0.205 },
  'leaves:crown:mid': { count: 130, card: 0.33, seed: 9 },
  'leaves:bush:close': { count: 760, card: 0.12, reach: 0.36 },
  'leaves:bush:near': { count: 320, card: 0.17, reach: 0.34 },
  'leaves:bush:mid': { count: 110, card: 0.26, reach: 0.31, seed: 9 },
  'leaves:tier:close': { count: 260, card: 0.22, cone: true },
  'leaves:tier:near': { count: 130, card: 0.3, cone: true },
  'leaves:tier:mid': { count: 52, card: 0.42, cone: true, seed: 9 },
};
// Grass blades: how wide a square they cover (metres), and the farthest camera that shows them.
const LAWN = 26,
  LAWN_VIEW = 24;
// Radius on screen, in pixels, above which a crown is drawn with its near and middle versions.
const CLOSE_LEAVES = 130,
  NEAR_LEAVES = 40,
  MID_LEAVES = 9;

// Pieces of the open country that the realm takes the place of.
const REPLACED = new Set(['mountain', 'snowcap', 'foothill']);

export class DetailedWorldRenderer extends ThreeWorldRenderer {
  constructor(canvas, { detailed = true } = {}) {
    super(canvas);
    const has = (name) => this.three.extensions.has(name);
    this.canDetail =
      !this.software && (has('EXT_color_buffer_float') || has('EXT_color_buffer_half_float'));
    this.maxLamps = 8;
    this.level = 0;
    this.intervals = [];
    // A driver that cannot run one of these shaders gets the plainer look, not a black world.
    this.three.debug.onShaderError = (gl, program, vertex, fragment) => {
      const log = [vertex, fragment].map((s) => gl.getShaderInfoLog(s)).join(' ');
      console.warn('Detailed graphics are not available here: ' + log.trim().slice(0, 400));
      this.canDetail = false;
    };
    this.setDetailed(detailed);
  }
  // Where to see the realm from in this world, and what its city built there; null without one.
  outlook(model) {
    return this.detailed && model?.community ? realmOutlook(model) : null;
  }
  // Switches between this renderer's look and the plainer one it extends.
  setDetailed(on) {
    this.detailed = !!on && this.canDetail;
    this.maxLamps = this.detailed ? MAX_LAMPS : 8;
    // How far the camera sees (world3d.js): distance fades into the sky here, so far hills stay.
    this.viewDistance = this.detailed ? 1000 : null;
    if (this.detailed) this.prepare();
    // People's own patches of shadow are for the plainer look, whose ground cannot show real ones.
    const { sunShadowMaterial, shadowMaterial } = this.characters;
    if (sunShadowMaterial) sunShadowMaterial.visible = !this.detailed;
    shadowMaterial.opacity = this.detailed ? 0.12 : 0.22;
    if (this.farLight) this.farLight.castShadow = false;
    for (const lamp of this.lampLights || []) lamp.intensity = 0;
    if (this.sky) this.sky.visible = this.detailed;
    if (this.grass) this.grass.visible = this.fall.visible = false;
    if (!this.detailed) this.realm?.hide();
    if (!this.detailed) this.herd?.hide();
    if (!this.detailed) this.monuments?.hide();
    this.water?.[this.detailed ? 'show' : 'hide']();
    if (!this.detailed) this.plainSun();
    this.batches.scale.x = 1;
    this.settle = 60;
    this.intervals.length = 0;
  }
  // The shadow settings ThreeWorldRenderer expects of its light.
  plainSun() {
    const { shadow } = this.sunLight;
    Object.assign(shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 120 });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.0005;
    shadow.normalBias = 0.02;
    for (const mesh of this.slots.values()) mesh.castShadow = false;
  }
  // Everything only the detailed look needs, made the first time it is used.
  prepare() {
    if (this.prepared) return;
    this.prepared = true;
    const value = (v) => ({ value: v }),
      vec3 = () => value(new THREE.Vector3());
    this.fleet = new VehicleFleet();
    this.life = new AmbientLife();
    this.farLight = new THREE.DirectionalLight(0xffffff, 0);
    this.scene.add(this.farLight, this.farLight.target);
    // For people, whose own materials three.js lights. Always as many: their shaders count them.
    this.lampLights = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 5, 1));
    this.world.add(...this.lampLights);
    const broad = leafTexture(this.three);
    this.leaf = {
      crown: broad,
      bush: broad,
      tier: leafTexture(this.three, { needles: true }),
    };
    this.light = {
      uViewProjection: value(new THREE.Matrix4()),
      uEye: vec3(),
      uTime: value(0),
      uWind: value(0),
      uSun: value(new THREE.Vector3(0, 1, 0)),
      uSunLight: vec3(),
      uSunGlow: vec3(),
      uZenith: vec3(),
      uHorizon: vec3(),
      uAmbientSky: vec3(),
      uAmbientGround: vec3(),
      uWet: value(0),
      uRain: value(0),
      uSnowCover: value(0),
      uHaze: value(0),
      uFogOffset: value(0),
      uGlow: value(2),
      uMirror: value(1),
      uLampCount: value(0),
      uLamps: value(Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4())),
      uLampColor: value(Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3())),
      uShadowOn: value(0),
      uShadowNear: value(null),
      uShadowFar: value(null),
      uShadowNearMatrix: value(this.sunLight.shadow.matrix),
      uShadowFarMatrix: value(this.farLight.shadow.matrix),
      uShadowTexel: value(new THREE.Vector2()),
      uSurfaces: value(bakeSurfaces(this.three)),
      uCloud: value(0.25),
      uStorm: value(0),
      uInverse: value(new THREE.Matrix4()),
      // The realm around the town (realm/): 1 while it is shown, its mist, and how dark it is.
      uRealm: value(0),
      uMist: vec3(),
      uDusk: value(0),
      uDeep: value(0),
      uPlot: value(new THREE.Vector4()),
      uShine: value(1),
      // How brightly the technician's program lights the landmark (realm-view.js).
      uLit: value(0),
      uCover: value(new THREE.Vector2()),
      uCrest: vec3(),
      uShade: vec3(),
      uWalls: vec3(),
      uRoads: vec3(),
      uMarks: vec3(),
      uLawn: vec3(),
      uRoofs: vec3(),
      uCentre: vec3(),
      uMiddle: vec3(),
      uReach: value(40),
      uPixel: value(0.001),
      // Where water is stirred, and the picture for it to mirror (water.js).
      uSplashCount: value(0),
      uSplash: value(Array.from({ length: MAX_SPLASHES }, () => new THREE.Vector4())),
      uReflection: value(null),
      uReflectionMatrix: value(new THREE.Matrix4()),
      uReflected: value(new THREE.Vector2()),
    };
    this.realm = new RealmView(this.scene, this.light);
    this.monuments = new Monuments(this.scene, this.realm);
    this.herd = new AnimalHerd(this.scene, this.light);
    this.water = new WaterView(this.scene, this.light);
    this.detailMaterials = new Map();
    this.depthMaterials = {
      solid: this.depthMaterial(null),
      crown: this.depthMaterial('crown'),
      bush: this.depthMaterial('bush'),
      tier: this.depthMaterial('tier'),
    };
    this.screen = fullscreenGeometry();
    this.sky = new THREE.Mesh(
      this.screen,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADERS.SKY_VERTEX,
        fragmentShader: SHADERS.SKY_FRAGMENT,
        uniforms: this.light,
        depthWrite: false,
      }),
    );
    this.sky.frustumCulled = false;
    // After the world, so only the sky actually seen is worked out; before the sun and stars.
    this.sky.renderOrder = 0.5;
    this.scene.add(this.sky);
    this.prepareGrass();
    this.prepareRain();
    const pass = (fragmentShader, uniforms) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULLSCREEN_VERTEX,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      });
    this.passes = {
      occlusion: pass(SHADERS.OCCLUSION, {
        uDepth: value(null),
        uNearFar: value(new THREE.Vector2()),
        uTan: value(new THREE.Vector2()),
        uPixel: value(new THREE.Vector2()),
        uRadius: value(0.6),
        uFade: value(100),
      }),
      blur: pass(SHADERS.OCCLUSION_BLUR, { uMap: value(null), uStep: value(new THREE.Vector2()) }),
      down: pass(SHADERS.BLOOM_DOWN, {
        uMap: value(null),
        uPixel: value(new THREE.Vector2()),
        uThreshold: value(0),
      }),
      up: pass(SHADERS.BLOOM_UP, { uMap: value(null), uPixel: value(new THREE.Vector2()) }),
      composite: pass(SHADERS.COMPOSITE, {
        uMap: value(null),
        uOcclusion: value(null),
        uBloom: value(null),
        uOcclude: value(1),
        uBloomAmount: value(0),
        uExposure: value(1),
        uNight: value(0),
      }),
    };
    this.passes.up.transparent = true;
    this.passes.up.blending = THREE.CustomBlending;
    this.passes.up.blendSrc = this.passes.up.blendDst = THREE.OneFactor;
    this.passMesh = new THREE.Mesh(this.screen, this.passes.composite);
    this.passMesh.frustumCulled = false;
    this.passScene = new THREE.Scene();
    this.passScene.add(this.passMesh);
    this.passCamera = new THREE.Camera();
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    black.needsUpdate = true;
    this.blank = { white, black };
  }
  prepareGrass() {
    const matrix = { value: new THREE.Matrix4() };
    this.ground = new THREE.WebGLRenderTarget(1024, 1024, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.groundMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: { GROUND: 1 },
      vertexShader: SHADERS.WORLD_VERTEX,
      fragmentShader: SHADERS.GROUND_FRAGMENT,
      uniforms: {
        uTime: this.light.uTime,
        uWind: this.light.uWind,
        uPlot: this.light.uPlot,
        uGroundMatrix: matrix,
      },
      side: THREE.DoubleSide,
    });
    // One tuft of five blades, each three triangles; x: side, y: height, z: which blade.
    const points = [],
      index = [];
    for (let blade = 0; blade < 5; blade++) {
      const first = points.length / 3;
      points.push(-1, 0, blade, 1, 0, blade, -1, 0.55, blade, 1, 0.55, blade, 0, 1, blade);
      for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) index.push(first + i);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(index);
    this.grass = new THREE.Mesh(
      geometry,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADERS.GRASS_VERTEX,
        fragmentShader: SHADERS.GRASS_FRAGMENT,
        uniforms: {
          ...this.light,
          uGroundMatrix: matrix,
          uGround: { value: this.ground.texture },
          uCentre: { value: new THREE.Vector2() },
          uSpacing: { value: 0.1 },
          uPixel: { value: 0.001 },
          uAcross: { value: 1 },
        },
        side: THREE.DoubleSide,
      }),
    );
    this.grass.frustumCulled = false;
    this.grass.visible = false;
    this.scene.add(this.grass);
    this.groundAge = 0;
  }
  prepareRain() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
    );
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.fall = new THREE.Mesh(
      geometry,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADERS.FALL_VERTEX,
        fragmentShader: SHADERS.FALL_FRAGMENT,
        uniforms: {
          ...this.light,
          uMiddle: { value: new THREE.Vector3() },
          uSnow: { value: 0 },
          uPixel: { value: 0.001 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.fall.frustumCulled = false;
    this.fall.visible = false;
    // Over everything see-through as well.
    this.fall.renderOrder = 1e6;
    this.scene.add(this.fall);
  }
  // Rain or snow in the air ahead of the camera, as heavy as the weather says. From high over the
  // town there is no air close enough to see it in.
  letFall({ rain = 0, snow = false, eye, pixelScale }) {
    const u = this.fall.material.uniforms,
      [x, , z] = this.modelTarget,
      dx = x - eye[0],
      dz = z - eye[2],
      ahead = Math.min(1, 10 / (Math.hypot(dx, dz) || 1));
    this.fall.visible = rain > 0 && eye[1] < 60;
    if (!this.fall.visible) return;
    this.fall.geometry.instanceCount = Math.round(500 + 4200 * Math.min(1, rain / 60));
    u.uMiddle.value.set(eye[0] + dx * ahead, Math.max(5, eye[1] - 1), eye[2] + dz * ahead);
    u.uSnow.value = snow ? 1 : 0;
    u.uPixel.value = 1 / pixelScale;
  }
  // Places the grass around what the camera looks at, first drawing the ground there from above
  // (again only when the view has moved on, or now and then for things that move).
  growGrass({ camera, eye, pixelScale, floor = 0 }) {
    const across = LEVELS[this.level].grass,
      [tx, ty, tz] = this.modelTarget,
      distance = Math.hypot(eye[0] - tx, eye[1] - ty, eye[2] - tz);
    this.grass.visible = across > 0 && distance < LAWN_VIEW && camera.fov > 0.4;
    if (!this.grass.visible) return;
    const x = tx + (eye[0] - tx) * 0.3,
      z = tz + (eye[2] - tz) * 0.3,
      u = this.grass.material.uniforms,
      cell = [Math.round(x / 2) * 2, Math.round(z / 2) * 2].join();
    u.uCentre.value.set(x, z);
    u.uAcross.value = across;
    u.uSpacing.value = LAWN / across;
    u.uPixel.value = 1 / pixelScale;
    this.grass.geometry.instanceCount = across * across;
    if (cell === this.groundCell && ++this.groundAge < 8) return;
    this.groundAge = 0;
    this.groundCell = cell;
    const [cx, cz] = cell.split(',').map(Number),
      half = LAWN / 2 + 3,
      // Looking straight down from 1.6 m up, so branches and roofs overhead do not hide the lawn.
      top = 1.6 + floor,
      deep = 12;
    // prettier-ignore
    u.uGroundMatrix.value.set(
      1 / half, 0, 0, -cx / half,
      0, 0, 1 / half, -cz / half,
      0, -2 / deep, 0, (2 * top) / deep - 1,
      0, 0, 0, 1,
    );
    const shown = [];
    for (const mesh of this.slots.values()) {
      if (!mesh.visible) continue;
      shown.push([mesh, mesh.material]);
      if (mesh.castShadow && !mesh.shapeKey.startsWith('leaves:'))
        mesh.material = this.groundMaterial;
      else mesh.visible = false;
    }
    this.three.setRenderTarget(this.ground);
    this.three.setClearColor(0x000000, 0);
    this.three.render(this.batches, this.passCamera);
    if (this.inRealm) {
      this.three.autoClear = false;
      this.realm.drawGround(this.three, this.passCamera, u.uGroundMatrix, cx, cz, half);
      this.three.autoClear = true;
    }
    for (const [mesh, material] of shown) {
      mesh.material = material;
      mesh.visible = true;
    }
  }
  depthMaterial(leaves) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: leaves ? { DEPTH: 1, LEAVES: 1 } : { DEPTH: 1 },
      vertexShader: SHADERS.WORLD_VERTEX,
      fragmentShader: SHADERS.DEPTH_FRAGMENT,
      uniforms: {
        uTime: this.light.uTime,
        uWind: this.light.uWind,
        uPlot: this.light.uPlot,
        uLeaf: { value: leaves && this.leaf[leaves] },
      },
      side: THREE.DoubleSide,
    });
  }
  material(transparent, celestial, skySun, key) {
    if (!this.detailed) return super.material(transparent, celestial, skySun);
    const leaves = key?.startsWith('leaves:') ? key.split(':')[1] : null,
      id = [transparent, celestial, celestial === 1 ? this.skySunId(skySun) : '', leaves].join();
    let m = this.detailMaterials.get(id);
    if (!m) {
      m = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        defines: leaves ? { LEAVES: 1 } : {},
        vertexShader: SHADERS.WORLD_VERTEX,
        fragmentShader: SHADERS.WORLD_FRAGMENT,
        uniforms: {
          ...this.light,
          uCelestial: { value: celestial },
          uSkySun: { value: new THREE.Vector3(...(skySun || [0, 1, 0])) },
          uLeaf: { value: leaves && this.leaf[leaves] },
        },
        side: THREE.DoubleSide,
        transparent,
        depthWrite: !transparent,
        alphaToCoverage: !!leaves,
      });
      this.detailMaterials.set(id, m);
    }
    if (celestial === 1) m.uniforms.uSkySun.value.set(...skySun);
    return m;
  }
  keyFor(m, pixels) {
    if (m.vehicle) return m.shape;
    if (this.detailed) {
      if (m.flower === 'head' && pixels > 2) return 'bloom';
    }
    const kind = this.detailed && leafKind(m);
    if (kind && pixels > MID_LEAVES && (m.opacity ?? 1) >= 0.99)
      return (
        'leaves:' +
        kind +
        (pixels > CLOSE_LEAVES ? ':close' : pixels > NEAR_LEAVES ? ':near' : ':mid')
      );
    const soft = this.detailed && pixels > SOFT_PIXELS && softKind(m);
    return (soft && softKey(m, soft)) || geometryKey(m, pixels);
  }
  shape(key) {
    let g = this.geometries[key];
    if (!g && key.startsWith('soft:')) {
      const { position, normal } = softShape(key);
      g = this.geometries[key] = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    }
    if (key === 'bloom' && !g) {
      const { position, normal } = bloomShape();
      g = this.geometries[key] = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    }
    if (!g && key.startsWith('vehicle:')) {
      const { position, normal } = vehicleShape(key);
      g = this.geometries[key] = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    }
    if (g || !key.startsWith('leaves:')) return g || super.shape(key);
    const { position, normal, uv } = leafCards(CARDS[key]);
    g = this.geometries[key] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
  batch(slot, key, material, count) {
    const mesh = super.batch(slot, key, material, count);
    if (!this.detailed) return mesh;
    const uv = this.shape(key).attributes.uv;
    if (uv && mesh.geometry.attributes.uv !== uv) mesh.geometry.setAttribute('uv', uv);
    const leaves = key.startsWith('leaves:') ? key.split(':')[1] : 'solid';
    mesh.customDepthMaterial = this.depthMaterials[leaves];
    mesh.castShadow = !material.transparent && material.uniforms.uCelestial.value === 0;
    return mesh;
  }
  write(m, out, offset) {
    writeInstance(m, out, offset);
    if (!this.detailed) return;
    if (m.finish === 'paint') out[offset + 20] = PAINT;
    else if (m.finish === 'steam') out[offset + 20] = STEAM;
    else if (m.screen) out[offset + 20] = SCREEN + SCREENS.indexOf(m.screen);
    else if (m.streetLightPool || (m.shape === 'sphere' && m.size[1] < 0.03 && m.size[0] > 1.5))
      out[offset + 20] = LIGHT_POOL;
    else if (leafKind(m)) out[offset + 20] = SURFACE.foliage;
    else if (m.flower === 'head') {
      out[offset + 20] = PETAL;
      if (!m.extra) shrink(out, offset, 0.7, 0.7, 0.7);
    } else if (m.flower === 'stem') shrink(out, offset, 0.3, 1.1, 0.3);
    else if (m.shape === 'sphere' && (m.parkFlower || m.pondGardenFlowers)) {
      // Petals are thin.
      shrink(out, offset, 1.1, 0.3, 1.1);
      out[offset + 20] = PETAL;
    } else if (out[offset + 20] === SURFACE.water) out[offset + 21] = waterCode(m);
    else if (m.flooring) out[offset + 20] = m.flooring === 'boards' ? SURFACE.timber : SURFACE.tile;
    else if (m.shape === 'leaf' && m.vegetation) out[offset + 21] = 2.6;
    else if (m.vegetation === 'tree' && out[offset + 20] === SURFACE.timber) out[offset + 21] = 2.9;
    else if (softKind(m)) {
      out[offset + 20] = SURFACE.fabric;
      out[offset + 21] = CLOTH[softKind(m)] + 0.9;
    } else if (m.material === 'ceramic' && Math.max(...m.size) < 3) {
      // Glazed, not the bare stone it shares its other looks with.
      out[offset + 20] = SURFACE.plain;
      out[offset + 21] = 0.16;
    }
  }
  render(frame) {
    if (this.detailed && !this.canDetail) this.setDetailed(false);
    if (!this.detailed) return super.render(frame);
    this.pace();
    this.dropRetired();
    this.three.setSize(frame.pixelWidth, frame.pixelHeight, false);
    this.resize(frame);
    // The town in its realm (realm/), where the world has a town to put there.
    const inRealm = !!frame.world?.community,
      light = inRealm
        ? realmLight(frameLight(frame), frame, sceneFor(frame.city))
        : frameLight(frame),
      reach = this.placeSun(frame, light);
    this.inRealm = inRealm;
    this.setLight(frame, light);
    this.setCamera(frame);
    this.batches.scale.x = frame.camera.mirrored ? -1 : 1;
    // Beds are found again only when the world's objects change.
    if (this.bedsOf !== frame.objects || this.bedsCount !== frame.objects.length) {
      this.bedsOf = frame.objects;
      this.bedsCount = frame.objects.length;
      this.plants = frame.objects.filter((m) => m.flower === 'bed').flatMap(bedPlants);
    }
    this.fleet.update(frame);
    this.life.update(frame);
    this.herd.update(frame, {
      visible: frustumTest(frame.matrix, frame.pixelScale),
      level: this.level,
      mirrored: frame.camera.mirrored,
    });
    this.water.update(frame, {
      visible: frustumTest(frame.matrix, frame.pixelScale),
      level: this.level,
    });
    this.monuments.show(frame.world?.monuments, {
      clock: this.light.uTime.value,
      shadows: this.level < 2,
      pixel: 1 / frame.pixelScale,
      mirrored: frame.camera.mirrored,
    });
    const objects = frame.objects.concat(this.plants, this.fleet.drawn, this.life.drawn);
    this.fillBatches({ ...frame, objects }, this.sees(frame, reach));
    this.growGrass(frame);
    this.letFall(frame);
    if (inRealm) {
      this.realm.show(frame.world, frame.city);
      const [x0, x1, z0, z1] = this.realm.plan.bounds;
      this.light.uPlot.value.set(
        (x0 + x1) / 2,
        (z0 + z1) / 2,
        (x1 - x0) / 2 - 10,
        (z1 - z0) / 2 - 10,
      );
      this.realm.update({
        mirrored: frame.camera.mirrored,
        clock: this.light.uTime.value,
        shadows: this.level < 2,
        eye: frame.eye,
        middle: this.modelTarget,
        pixel: 1 / frame.pixelScale,
        roofs: frame.roofs !== false,
        open: frame.openRoofs,
        light: this.level > 1,
        landmark: frame.landmark,
      });
    } else {
      this.realm.hide();
      this.light.uPlot.value.set(0, 0, 0, 0);
    }
    this.three.setRenderTarget(this.targets.world);
    this.three.setClearColor(0x000000, 1);
    this.three.render(this.scene, this.camera);
    this.reflect(frame);
    this.finish(frame, light);
  }
  // Draws what stands around the nearest large water as seen from below its face, for the water to
  // mirror from the next frame on. Only at the best setting; elsewhere water mirrors the sky.
  reflect(frame) {
    const u = this.light,
      height =
        this.level === 0
          ? this.water.mirror(frame, frustumTest(frame.matrix, frame.pixelScale))
          : null,
      shown = u.uReflected.value;
    // It fades in and out, so that nothing jumps as the camera moves on.
    shown.x = clamp01(shown.x + (height === null ? -0.08 : 0.08));
    if (height !== null) shown.y = height;
    if (!shown.x) return;
    const { reflection } = this.targets,
      { camera } = frame,
      flip = camera.mirrored ? -1 : 1,
      under = (this.under ??= new THREE.PerspectiveCamera()),
      below = ([x, y, z]) => [x, 2 * shown.y - y, z];
    under.position.set(...below(camera.eye));
    under.lookAt(...below(camera.target));
    under.projectionMatrix.copy(this.camera.projectionMatrix);
    under.updateMatrixWorld(true);
    // Nothing below the water may show: the near side of the view is laid along its face.
    const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(shown.y + 0.015)).applyMatrix4(
        under.matrixWorldInverse,
      ),
      e = under.projectionMatrix.elements,
      plane = new THREE.Vector4(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant),
      far = new THREE.Vector4(
        (Math.sign(plane.x) + e[8]) / e[0],
        (Math.sign(plane.y) + e[9]) / e[5],
        -1,
        (1 + e[10]) / e[14],
      );
    plane.multiplyScalar(2 / plane.dot(far));
    [e[2], e[6], e[10], e[14]] = [plane.x, plane.y, plane.z + 1, plane.w];
    under.projectionMatrixInverse.copy(under.projectionMatrix).invert();
    const matrix = u.uReflectionMatrix.value
        .multiplyMatrices(under.projectionMatrix, under.matrixWorldInverse)
        .multiply(new THREE.Matrix4().makeScale(flip, 1, 1)),
      { shadowMap } = this.three,
      hidden = [this.grass, this.fall].filter((o) => o?.visible);
    u.uViewProjection.value.copy(matrix);
    u.uInverse.value.copy(matrix).invert();
    u.uEye.value.y = 2 * shown.y - frame.eye[1];
    u.uReflection.value = null;
    for (const o of hidden) o.visible = false;
    // The shadows are this frame's own already.
    shadowMap.autoUpdate = false;
    this.three.setRenderTarget(reflection);
    this.three.render(this.scene, under);
    shadowMap.autoUpdate = true;
    for (const o of hidden) o.visible = true;
    u.uReflection.value = reflection.texture;
    u.uViewProjection.value.fromArray(frame.matrix);
    u.uInverse.value.copy(u.uViewProjection.value).invert();
    u.uEye.value.y = frame.eye[1];
  }
  // What to draw: whatever the camera sees, and things outside its view that could throw a shadow
  // into it.
  sees(frame, { near, far }) {
    const visible = frustumTest(frame.matrix, frame.pixelScale),
      [tx, , tz] = this.modelTarget;
    return (m) => {
      if (
        m.cloud ||
        m.cloudPuff ||
        m.raindrop ||
        m.wetFilm ||
        plainWater(m) ||
        m.floorLine ||
        (m.size && paintedShadow(m))
      )
        return 0;
      if (this.fleet.hidden.has(m) || this.herd.hidden.has(m) || m.screenGlare) return 0;
      if (this.monuments.hidden.has(m)) return 0;
      // The realm has its own ground and heights.
      if (this.inRealm && (m.landscapeGround || m.standIn || REPLACED.has(m.terrainFeature)))
        return 0;
      // A cut-away roof is left out, so the rooms below keep their own colours.
      if (m.opacity < 0.3 && surfaceForMesh(m) === SURFACE.roof) return 0;
      const pixels = visible(m);
      if (pixels || !m.shape || m.sky || (m.opacity ?? 1) < 0.99) return pixels;
      const [w, h, d] = m.size,
        size = Math.max(w, h, d);
      if (h < 0.1 || size < 0.25) return 0;
      const away = Math.hypot(m.pos[0] - tx, m.pos[2] - tz) - size / 2;
      return away < near * 1.3 || (size > 5 && away < far) ? 12 : 0;
    };
  }
  // Points both shadow pictures at the scene: a sharp one around what the camera looks at and a
  // wide one beyond it. Each moves in whole steps of its own pixels, so shadow edges do not crawl
  // as the camera glides.
  placeSun({ camera, floor = 0 }, { direction, light }) {
    const flip = camera.mirrored ? -1 : 1,
      distance = Math.hypot(...camera.eye.map((v, i) => v - camera.target[i])),
      near = Math.min(270, Math.max(9, distance * 0.62 + 3)),
      far = Math.min(360, near * 3.8),
      z = new THREE.Vector3(direction[0] * flip, direction[1], direction[2]).normalize(),
      x = new THREE.Vector3(0, 1, 0).cross(z).normalize(),
      y = z.clone().cross(x),
      size = LEVELS[this.level].shadow,
      on = light[0] + light[1] + light[2] > 0.02;
    this.modelTarget = [camera.target[0] * flip, camera.target[1], camera.target[2]];
    for (const [lamp, radius, name] of [
      [this.sunLight, near, 'uShadowNear'],
      [this.farLight, far, 'uShadowFar'],
    ]) {
      const { shadow } = lamp,
        texel = (radius * 2) / size,
        at = new THREE.Vector3(camera.target[0], floor, camera.target[2]),
        snap = (axis) => {
          const v = at.dot(axis);
          return Math.round(v / texel) * texel - v;
        },
        depth = radius + 90;
      at.addScaledVector(x, snap(x)).addScaledVector(y, snap(y));
      lamp.target.position.copy(at);
      lamp.position.copy(at).addScaledVector(z, depth);
      const fresh = shadow.map?.width !== size || !shadow.map.depthTexture;
      // A new picture is drawn once even with no light to throw shadows (a moonless night), because
      // the graphics driver refuses to draw anything with one that has never been filled.
      lamp.castShadow = on || fresh;
      if (fresh) {
        shadow.map?.dispose();
        shadow.mapSize.set(size, size);
        // Compared and blended by the GPU itself, for smooth edges; people read the colour copy.
        const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
        depthTexture.compareFunction = THREE.LessEqualCompare;
        depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
        shadow.map = new THREE.WebGLRenderTarget(size, size, {
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          depthTexture,
        });
        this.light[name].value = depthTexture;
      }
      Object.assign(shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        near: 1,
        far: depth * 2,
      });
      shadow.camera.updateProjectionMatrix();
      shadow.bias = -0.0006;
      shadow.normalBias = texel * 1.6;
    }
    this.light.uShadowTexel.value.set((near * 2) / size, (far * 2) / size);
    this.light.uShadowOn.value = on ? 1 : 0;
    return { near, far };
  }
  setLight(frame, light) {
    const u = this.light;
    u.uViewProjection.value.fromArray(frame.matrix);
    u.uInverse.value.copy(u.uViewProjection.value).invert();
    u.uEye.value.set(...frame.eye);
    // Real seconds, not the game's clock, so wind and water keep their pace when time is sped up.
    u.uTime.value = frame.clock ?? frame.time;
    u.uWind.value = Math.min(1.6, 0.18 + (frame.wind || 0) / 30);
    u.uSun.value.set(...light.direction).normalize();
    u.uSunLight.value.set(...light.light);
    u.uSunGlow.value.set(...light.sunGlow);
    u.uZenith.value.set(...light.zenith);
    u.uHorizon.value.set(...light.horizon);
    u.uAmbientSky.value.set(...light.ambientSky);
    u.uAmbientGround.value.set(...light.ambientGround);
    u.uWet.value = frame.snow ? 0 : frame.wet;
    u.uRain.value = frame.snow || frame.still ? 0 : Math.min(1, (frame.rain || 0) / 55);
    u.uSnowCover.value = frame.snow ? Math.min(1, 0.55 + (frame.rain || 0) / 60) : 0;
    // Heavy rain hides the distance too.
    u.uHaze.value = Math.max(frame.haze, Math.min(0.3, (frame.rain || 0) / 220));
    u.uFogOffset.value = frame.fogOffset;
    u.uGlow.value = light.glow;
    u.uMirror.value = frame.camera.mirrored ? -1 : 1;
    u.uCloud.value = clamp01(frame.cloud ?? 0.25);
    u.uStorm.value = clamp01(frame.storm || 0);
    u.uRealm.value = light.mist ? 1 : 0;
    u.uMist.value.set(...(light.mist || [0, 0, 0]));
    u.uDusk.value = light.dusk ?? light.night;
    u.uDeep.value = 0;
    for (const [name, v] of Object.entries(light.realm || {}))
      if (Array.isArray(v)) u[name].value.set(...v);
      else u[name].value = v;
    const lamps = frame.lights.slice(0, MAX_LAMPS);
    u.uLampCount.value = lamps.length;
    lamps.forEach((lamp, i) => {
      u.uLamps.value[i].set(...lamp.pos, lamp.range ?? 5.5);
      u.uLampColor.value[i].set(...lamp.color.slice(0, 3).map((v) => v ** 1.7));
    });
    this.lightPeople(frame);
    // The same sun and sky for the people; three.js divides by π where the world's shader does not.
    this.sunLight.color.setRGB(...light.light);
    this.sunLight.intensity = Math.PI;
    this.skyLight.color.setRGB(...light.ambientSky);
    this.skyLight.groundColor.setRGB(...light.ambientGround);
    this.skyLight.intensity = Math.PI;
    for (const person of this.characters.people.values()) {
      if (person.receives) continue;
      person.receives = true;
      person.root.traverse((o) => o.isMesh && (o.receiveShadow = true));
    }
  }
  // The lamps nearest to what is looked at light the people there too, much as the shader has them
  // light everything else.
  lightPeople({ lights, camera }) {
    const { target } = camera,
      far = ({ pos }) =>
        Math.hypot((camera.mirrored ? -1 : 1) * pos[0] - target[0], pos[2] - target[2]),
      near = [...lights].sort((a, b) => far(a) - far(b));
    this.lampLights.forEach((light, i) => {
      const lamp = near[i],
        // Faded out by the distance at which another lamp might take its place.
        seen = lamp ? clamp01((18 - far(lamp)) / 6) : 0;
      light.intensity = 0;
      if (!seen) return;
      const range = lamp.range ?? 5.5;
      light.position.set(...lamp.pos);
      light.distance = range;
      light.color.setRGB(...lamp.color.slice(0, 3).map((v) => v ** 1.7));
      light.intensity = 0.19 * range * range * seen;
    });
  }
  resize({ pixelWidth, pixelHeight }) {
    const { scale, samples } = LEVELS[this.level],
      width = Math.max(1, Math.round(pixelWidth * scale)),
      height = Math.max(1, Math.round(pixelHeight * scale)),
      key = [width, height, samples].join();
    if (this.targets?.key === key) return;
    this.dropTargets();
    const target = (w, h, options) =>
      new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        ...options,
      });
    const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    const half = [width >> 1, height >> 1];
    this.targets = {
      key,
      world: target(width, height, { depthBuffer: true, depthTexture, samples }),
      occlusion: [target(...half), target(...half)],
      // What the nearest water mirrors (reflect()).
      reflection: target(...(this.level ? [1, 1] : half), { depthBuffer: true }),
      bloom: Array.from({ length: 5 }, (_, i) => target(width >> (i + 1), height >> (i + 1))),
    };
  }
  dropTargets() {
    if (!this.targets) return;
    const { world, occlusion, reflection, bloom } = this.targets;
    world.depthTexture.dispose();
    for (const t of [world, ...occlusion, reflection, ...bloom]) t.dispose();
    this.light.uReflected.value.x = 0;
    this.targets = null;
  }
  pass(material, target) {
    this.passMesh.material = material;
    this.three.setRenderTarget(target);
    this.three.render(this.passScene, this.passCamera);
  }
  // Turns the finished picture into what the screen shows: corner shading, glow and tone.
  finish({ camera }, light) {
    const { world, occlusion, bloom } = this.targets,
      { composite, blur, down, up } = this.passes,
      settings = LEVELS[this.level],
      distance = Math.hypot(...camera.eye.map((v, i) => v - camera.target[i])),
      final = composite.uniforms;
    if (settings.occlusion) {
      const u = this.passes.occlusion.uniforms,
        tan = Math.tan(camera.fov / 2),
        [first, second] = occlusion;
      u.uDepth.value = world.depthTexture;
      u.uNearFar.value.set(camera.near, camera.far);
      u.uTan.value.set(tan * camera.aspect, tan);
      u.uPixel.value.set(1 / first.width, 1 / first.height);
      // Wider for wider views, so a street has shading as a room does.
      u.uRadius.value = Math.min(4, Math.max(0.45, distance * 0.032));
      u.uFade.value = Math.max(60, distance * 3);
      this.pass(this.passes.occlusion, first);
      blur.uniforms.uMap.value = first.texture;
      blur.uniforms.uStep.value.set(1 / first.width, 0);
      this.pass(blur, second);
      blur.uniforms.uMap.value = second.texture;
      blur.uniforms.uStep.value.set(0, 1 / first.height);
      this.pass(blur, first);
    }
    if (settings.bloom) {
      let from = world;
      for (const to of bloom) {
        down.uniforms.uMap.value = from.texture;
        down.uniforms.uPixel.value.set(1 / from.width, 1 / from.height);
        down.uniforms.uThreshold.value = from === world ? light.bloomFrom : 0;
        this.pass(down, to);
        from = to;
      }
      this.three.autoClear = false;
      for (let i = bloom.length - 1; i > 0; i--) {
        up.uniforms.uMap.value = bloom[i].texture;
        up.uniforms.uPixel.value.set(0.5 / bloom[i].width, 0.5 / bloom[i].height);
        this.pass(up, bloom[i - 1]);
      }
      this.three.autoClear = true;
    }
    final.uMap.value = world.texture;
    final.uOcclusion.value = settings.occlusion ? occlusion[0].texture : this.blank.white;
    final.uBloom.value = settings.bloom ? bloom[0].texture : this.blank.black;
    final.uBloomAmount.value = 0.16 + light.night * 0.16;
    final.uExposure.value = light.exposure;
    final.uNight.value = light.night;
    this.pass(composite, null);
  }
  // Steps down a level when frames keep arriving late. If that does not help, something other than
  // the GPU sets the pace (a browser saving power at 30 frames a second, say), so it steps back
  // up and leaves the picture alone from then on. A single long wait is a tab coming back or
  // something loading; several in a row are a device far out of its depth, so it steps down at once.
  pace(now = performance.now()) {
    const interval = now - (this.lastFrame ?? now);
    this.lastFrame = now;
    if (interval > 250) {
      this.late = (this.late || 0) + 1;
      if (this.late < 6 || this.level >= LEVELS.length - 1) return;
      this.late = this.intervals.length = 0;
      this.before = null;
      this.level++;
      return;
    }
    this.late = 0;
    if (this.steady || interval <= 0) return;
    if (this.settle > 0) return void this.settle--;
    this.intervals.push(interval);
    if (this.intervals.length < 50) return;
    const typical = this.intervals.sort((a, b) => a - b)[25];
    this.intervals.length = 0;
    if (this.before && typical > this.before * 0.9) {
      this.level = this.levelBefore;
      this.steady = true;
      return;
    }
    this.before = null;
    if (typical > 25 && this.level < LEVELS.length - 1) {
      this.before = typical;
      this.levelBefore = this.level;
      this.level++;
      this.settle = 20;
    }
  }
  dispose() {
    if (this.prepared) {
      this.dropTargets();
      this.monuments.dispose();
      this.realm.dispose();
      this.herd.dispose();
      for (const m of [
        ...this.detailMaterials.values(),
        ...Object.values(this.depthMaterials),
        ...Object.values(this.passes),
        this.sky.material,
        this.grass.material,
        this.fall.material,
        this.fall.geometry,
        this.groundMaterial,
        this.ground,
        this.grass.geometry,
      ])
        m.dispose();
      for (const t of [
        this.light.uSurfaces.value,
        ...Object.values(this.leaf),
        ...Object.values(this.blank),
      ])
        t.dispose();
      for (const lamp of [this.sunLight, this.farLight]) {
        lamp.shadow.map?.depthTexture?.dispose();
        lamp.shadow.map?.dispose();
      }
      this.screen.dispose();
    }
    super.dispose();
  }
}

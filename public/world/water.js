import * as THREE from '../vendor/three.module.min.js';
import { SURFACE, surfaceForMesh } from './world-materials.js';
import * as SHADERS from './water-shaders.js';

// Water in the detailed renderer: tells its surface shader what kind of water each object is and
// where it is being stirred, draws fountains as falling water in place of the plain drops the other
// renderers show, and pictures what stands around the nearest water, upside down, for it to mirror.

const { MAX_SPLASHES, POOL, BASIN, POND, OPEN, TANK } = SHADERS;
// Drops of a fountain at each of the renderer's settings, best first, and how far away it has any.
const DROPS = [1500, 900, 380, 160],
  FOUNTAIN_FAR = 90,
  SWIMMING = new Set(['Breaststroke', 'TreadingWater']);

// What kind of water an object is, and how deep in metres.
export function waterKind(m) {
  if (['river', 'lake', 'tributary'].includes(m.terrainFeature)) return { kind: OPEN, deep: 1.1 };
  // A pool too shallow to swim in is a bath: the shader leaves out the tiles.
  if (m.prop === 'bathtub') return { kind: POOL, deep: 0.28 };
  const [w, h, d] = m.size,
    least = Math.min(w, d);
  if (h > least * 0.3) return { kind: least > 0.8 ? TANK : 0, deep: 0 };
  if (m.shape === 'cylinder') return { kind: BASIN, deep: Math.min(0.42, w * 0.11) };
  return least > 6 ? { kind: POOL, deep: 1.5 } : { kind: POND, deep: 0.45 };
}
// The same in one number for the shader: the kind, and the depth in tenths behind the point.
export function waterCode(m) {
  const { kind, deep } = waterKind(m);
  return kind + Math.min(0.99, deep / 10);
}

// Drawn differently here: a fountain's plain jet, drops and rings, and the river's painted ripples.
export const plainWater = (m) =>
  !!(m.fountainJet || m.fountainSpray || m.fountainRipple) ||
  m.terrainFeature === 'water-flow' ||
  m.terrainFeature === 'lake-ripple';

// The skins of a fountain: [round, along, which] for the jet (0) and the sheet over the rim (1).
export function fountainSkin() {
  const points = [],
    faces = [];
  for (const [which, round, along] of [
    [0, 10, 12],
    [1, 72, 9],
  ]) {
    const first = points.length / 3;
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= round; i++) points.push(i / round, j / along, which);
    for (let j = 0; j < along; j++)
      for (let i = 0; i < round; i++) {
        const a = first + j * (round + 1) + i,
          b = a + round + 1;
        faces.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  return { points: new Float32Array(points), faces };
}

export class WaterView {
  constructor(scene, light) {
    this.light = light;
    this.group = new THREE.Group();
    this.group.name = 'fountains';
    scene.add(this.group);
    this.fountains = new Map();
    const skin = fountainSkin();
    this.skin = new THREE.BufferGeometry();
    this.skin.setAttribute('position', new THREE.BufferAttribute(skin.points, 3));
    this.skin.setIndex(skin.faces);
    this.drops = new THREE.InstancedBufferGeometry();
    this.drops.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    this.drops.setIndex([0, 1, 2, 0, 2, 3]);
    // Always the same scatter, so that a picture can be compared with an earlier one.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.drops.setAttribute(
      'aSeed',
      new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS[0] * 4 }, random), 4),
    );
  }
  // The water, jets and swimmers of a world: looked for again only when its objects change.
  gather(objects) {
    if (this.of === objects && this.count === objects.length) return;
    this.of = objects;
    this.count = objects.length;
    this.waters = objects.filter(
      (m) => m.shape && !m.sky && !plainWater(m) && surfaceForMesh(m) === SURFACE.water,
    );
    this.jets = objects.filter((m) => m.fountainJet);
  }
  // visible: an object's radius on screen in pixels (frustumTest).
  update(frame, { visible, level }) {
    this.gather(frame.objects);
    const { uSplash, uSplashCount } = this.light,
      splashes = [],
      [ex, ey, ez] = frame.eye;
    for (const jet of this.jets) {
      const { bowl, below } = jet.fountainJet,
        [x, y, z] = jet.pos,
        high = jet.size[1],
        base = y - high / 2,
        runs = high > 0.04 && (jet.opacity ?? 1) > 0.02,
        away = Math.hypot(x - ex, base - ey, z - ez),
        shown =
          runs &&
          away < FOUNTAIN_FAR &&
          visible({ pos: [x, base, z], size: [bowl * 3, below * 2.4, bowl * 3] }) > 6;
      let f = this.fountains.get(jet);
      if (!shown) {
        if (f) f.visible = false;
        continue;
      }
      f ??= this.fountain(jet);
      f.visible = true;
      f.userData.at.value.set(x, base, z);
      f.userData.shape.value.set(high, bowl, below, Math.min(1, high / 0.5));
      // Fewer drops from far away, where they run together. (They share one scatter.)
      this.drops.instanceCount = DROPS[level] ?? DROPS.at(-1);
      splashes.push([away, x, z, bowl * 1.06 + 0.34 * Math.sqrt((2 * below) / 9.8), 1]);
    }
    for (const [jet, f] of this.fountains)
      if (!this.jets.includes(jet)) {
        this.group.remove(f);
        this.fountains.delete(jet);
      }
    for (const person of frame.characters || [])
      if (person.clips?.some((c) => SWIMMING.has(c.name) && c.weight > 0.3))
        splashes.push([Math.hypot(person.x - ex, person.z - ez), person.x, person.z, 0.42, -0.55]);
    splashes.sort((a, b) => a[0] - b[0]);
    uSplashCount.value = Math.min(MAX_SPLASHES, splashes.length);
    splashes.slice(0, MAX_SPLASHES).forEach(([, ...s], i) => uSplash.value[i].set(...s));
  }
  fountain(jet) {
    const at = { value: new THREE.Vector3() },
      shape = { value: new THREE.Vector4() },
      material = (vertexShader, fragmentShader) =>
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader,
          fragmentShader,
          uniforms: { ...this.light, uFount: at, uShape: shape },
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
        }),
      group = new THREE.Group();
    [
      [this.skin, material(SHADERS.SHEET_VERTEX, SHADERS.SHEET_FRAGMENT)],
      [this.drops, material(SHADERS.DROP_VERTEX, SHADERS.DROP_FRAGMENT)],
    ].forEach(([geometry, m], i) => {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4 + i;
      group.add(mesh);
    });
    Object.assign(group.userData, { at, shape });
    this.group.add(group);
    this.fountains.set(jet, group);
    return group;
  }
  // The height of the still water that fills most of the view and is seen at enough of a slant to
  // mirror what stands around it, or null.
  mirror(frame, visible) {
    let best = null,
      most = 70;
    for (const m of this.waters) {
      const { kind, deep } = waterKind(m),
        // A tank stands upright, a bath is too small to be worth drawing its surroundings twice, and
        // in a fountain's basin the falling water breaks the picture up.
        still = kind === OPEN || kind === POND || (kind === POOL && deep > 1),
        pixels = still ? visible(m) : 0;
      if (pixels <= most) continue;
      const height = m.pos[1] + m.size[1] / 2,
        up = frame.eye[1] - height,
        away = Math.hypot(up, frame.eye[0] - m.pos[0], frame.eye[2] - m.pos[2]);
      if (up < 0.1 || up / away > 0.85) continue;
      most = pixels;
      best = height;
    }
    return best;
  }
  hide() {
    this.group.visible = false;
  }
  show() {
    this.group.visible = true;
  }
}

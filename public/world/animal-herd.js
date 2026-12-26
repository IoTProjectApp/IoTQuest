import * as THREE from '../vendor/three.module.min.js';
import { AnimalMotion } from './animal-motion.js';
import { animalShape } from './animal-shapes.js';
import * as SHADERS from './animal-shaders.js';

// The animals as the detailed renderer draws them: sculpted bodies (animal-shapes.js) that bend at
// their joints (animal-motion.js), in place of the rounded shapes the other renderers show. Every
// frame it reads where the game's own animals are, and hides the plain ones it draws instead.

const { MARKS } = SHADERS;
// marks: the markings of its coat. fur: how long its hair is, in metres, and hairs to a metre.
const LOOKS = {
  cow: { marks: MARKS.patches, fur: 0.012, strands: 300 },
  horse: { marks: MARKS.plain, fur: 0.007, strands: 420 },
  sheep: { marks: MARKS.plain, fur: 0.05, strands: 330 },
  goat: { marks: MARKS.saddle, fur: 0.026, strands: 330 },
  deer: { marks: MARKS.fawn, fur: 0.014, strands: 360 },
  antelope: { marks: MARKS.countershade, fur: 0.01, strands: 380 },
  dog: { marks: MARKS.plain, fur: 0.026, strands: 420 },
  rabbit: { marks: MARKS.saddle, fur: 0.015, strands: 620 },
  kangaroo: { marks: MARKS.countershade, fur: 0.018, strands: 420 },
  chicken: { marks: MARKS.laced, fur: 0, strands: 0 },
  duck: { marks: MARKS.mallard, fur: 0, strands: 0 },
};
// How far away (metres) an animal gives up its hair, its fine shape, and any picture at all.
const HAIR = 13,
  FINE = 26,
  FAR = 170;
// Layers of hair at each of the renderer's settings, best first.
const LAYERS = [9, 6, 0, 0];

export class AnimalHerd {
  constructor(scene, light) {
    this.light = light;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.hidden = new Set();
    this.shapes = new Map();
    this.members = new Map();
  }
  // Animals the game has, but not those the map's editor has taken out of the world.
  gather(model) {
    this.model = model;
    this.count = model.objects.length;
    const shown = new Set(model.objects);
    this.animals = [...(model.animals || []), ...(model.landscape?.wildlife || [])].filter((a) =>
      a.parts.some((p) => shown.has(p.mesh)),
    );
    this.waters = model.objects.filter(
      (m) => m.surface === 'water' && m.size[0] > 1.2 && m.size[2] > 1.2 && m.pos[1] < 0.6,
    );
    for (const [animal, member] of this.members)
      if (!this.animals.includes(animal)) {
        this.remove(member);
        this.members.delete(animal);
      }
  }
  remove({ mesh, material, depth }) {
    this.group.remove(mesh);
    mesh.geometry.dispose();
    material.dispose();
    depth.dispose();
  }
  shape(kind, fine) {
    const id = kind + fine;
    if (!this.shapes.has(id)) {
      // Sculpting takes a while: one a frame, and the coarser one stands in until then.
      if (this.made) return null;
      this.made = true;
      const s = animalShape(kind, fine),
        attribute = (name, size) => new THREE.BufferAttribute(s[name], size);
      this.shapes.set(id, {
        position: attribute('position', 3),
        normal: attribute('normal', 3),
        tint: attribute('tint', 3),
        mixed: attribute('mixed', 4),
        bone: attribute('bone', 4),
        weight: attribute('weight', 4),
        index: new THREE.BufferAttribute(s.index, 1),
        size: s.size,
      });
    }
    return this.shapes.get(id);
  }
  member(animal) {
    let member = this.members.get(animal);
    if (member) return member;
    const look = LOOKS[animal.kind],
      motion = new AnimalMotion(animal.kind, 1 + this.members.size * 3.7 + animal.phase),
      own = {
        uPlace: { value: new THREE.Matrix4() },
        uBones: { value: motion.bones },
        uFur: { value: look.fur },
        uLayers: { value: 0 },
        uStrands: { value: look.strands },
        uMarks: { value: look.marks },
        uOwn: { value: motion.own[0] },
        uLong: { value: 1 },
        uCoat: { value: new THREE.Vector3() },
        uPatch: { value: new THREE.Vector3() },
      },
      material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADERS.ANIMAL_VERTEX,
        fragmentShader: SHADERS.ANIMAL_FRAGMENT,
        uniforms: { ...this.light, ...own },
        side: THREE.DoubleSide,
      }),
      depth = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SHADERS.ANIMAL_DEPTH_VERTEX,
        fragmentShader: SHADERS.ANIMAL_DEPTH_FRAGMENT,
        uniforms: { uPlace: own.uPlace, uBones: own.uBones },
        side: THREE.DoubleSide,
      }),
      mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    member = { motion, own, material, depth, mesh, scale: animal.size || 1 };
    motion.size = member.scale;
    this.members.set(animal, member);
    return member;
  }
  // frame: as passed to the renderer. visible: an object's radius on screen in pixels, or 0 (see
  // frustumTest). level: the renderer's setting, 0 the best.
  update(frame, { visible, level = 0, mirrored = false }) {
    this.hidden.clear();
    this.made = false;
    this.group.visible = !!frame.world?.objects;
    if (!this.group.visible) return;
    if (this.model !== frame.world || this.count !== frame.world.objects.length)
      this.gather(frame.world);
    this.group.scale.x = mirrored ? -1 : 1;
    const t = frame.clock ?? frame.time ?? 0,
      dt = Math.min(0.1, Math.max(0, t - (this.last ?? t)));
    this.last = t;
    for (const animal of this.animals) {
      if (!LOOKS[animal.kind]) continue;
      const away = Math.hypot(animal.x - frame.eye[0], frame.eye[1], animal.z - frame.eye[2]),
        pixels = visible({ pos: [animal.x, 0.9 + (animal.y || 0), animal.z], size: [3, 2.4, 3] }),
        shown = !animal.hidden && away < FAR && pixels > 5,
        shape =
          shown &&
          ((away < FINE && level < 3 && this.shape(animal.kind, true)) ||
            this.shape(animal.kind, false)),
        member = shape ? this.member(animal) : this.members.get(animal);
      if (!shape) {
        // Its plain shapes stand in until it has been sculpted.
        if (member) member.mesh.visible = false;
        if (animal.hidden || away >= FAR)
          for (const part of animal.parts) this.hidden.add(part.mesh);
        continue;
      }
      for (const part of animal.parts) this.hidden.add(part.mesh);
      const { motion, own, mesh, scale } = member;
      animal.swimming = animal.kind === 'duck' && this.waters.some((w) => over(w, animal));
      motion.update(animal, t, dt);
      const g = mesh.geometry;
      if (member.shape !== shape) {
        member.shape = shape;
        for (const name of ['position', 'normal', 'tint', 'mixed', 'bone', 'weight'])
          g.setAttribute(name, shape[name]);
        g.setIndex(shape.index);
        own.uLong.value = shape.size;
      }
      const layers = own.uFur.value && away < HAIR ? LAYERS[level] : 0;
      g.instanceCount = layers + 1;
      own.uLayers.value = layers;
      const c = Math.cos(animal.heading) * scale,
        s = Math.sin(animal.heading) * scale;
      // prettier-ignore
      own.uPlace.value.set(
        c, 0, s, animal.x,
        0, scale, 0, animal.y || 0,
        -s, 0, c, animal.z,
        0, 0, 0, 1,
      );
      tint(own.uCoat.value, animal.coat);
      tint(own.uPatch.value, animal.patch);
      mesh.visible = true;
    }
  }
  hide() {
    this.group.visible = false;
    this.hidden.clear();
  }
  dispose() {
    for (const member of this.members.values()) this.remove(member);
    this.members.clear();
    this.shapes.clear();
  }
}
const tint = (out, hex) =>
  out.set(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
const over = ({ pos, size, shape }, { x, z }) => {
  const u = (x - pos[0]) / size[0],
    v = (z - pos[2]) / size[2];
  return shape === 'cylinder' ? u * u + v * v < 0.2 : Math.abs(u) < 0.44 && Math.abs(v) < 0.44;
};

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/three-addons/GLTFLoader.js';
import { clone } from '../vendor/three-addons/SkeletonUtils.js';
import { Outfits } from './three-outfits.js';
import { Appearance } from './three-appearance.js';
import { Wardrobe } from './three-wardrobe.js';
import { MODEL_PIECES } from './character-wardrobe.js';
import { appearanceScale } from './character-appearance.js';
import { CLIPS, IMPORTED_CLIPS } from './character-clips.js';
import { isImported, modelFile, modelHeight, legsOf } from './character-models.js';
import { layHair, openHair } from './hair-cards.js';
import { fetchModel } from './packed-model.js';
import { PHYSICAL } from './liveliness.js';
import { BodyPhysics } from './three-body.js';
import { Hands } from './three-hands.js';
import { Faces } from './three-face.js';
import { toolbox } from './three-gear.js';

// Rigged, animated people for the three.js renderer. The game describes each person every frame
// and this draws them, loading each character model (public/models/people, the game's own people,
// made by scripts/people) the first time it is needed: the nearest people first, and the light
// version of each before the full one. Until a model has loaded, or if it cannot load, the person's
// stand-in (the game's own jointed figure) is drawn instead.
//
// A character: { key, model ('Adam'…), x, y, z (feet, model space), angle (the direction faced,
// radians, 0 = +x, as figures.js), clips: [{ name, time, weight }] (blended by weight), standIn
// (the meshes drawn while it loads), belt (optional colour), carry (optional colour: a toolbox in
// the right hand), scale (optional; the technician is drawn a little larger to stand out), outfit
// (optional: recoloured clothes, work wear and badges, and their own clothes changed with
// `wardrobe`, see character-outfits.js and character-wardrobe.js), appearance
// (optional: height, build, skin, hair, beard and brows, see character-appearance.js) }.
//
// Also: child (true for a child's proportions), hipsAt ([x, y, z]: sat with their hips there, on a
// chair of any height) and follow (a jointed figure from figures.js whose pose they take, limb by
// limb, for things no clip shows, such as riding a swing); and physical (someone stood or walking,
// whose body moves by physics as well as its clip while they are near the camera: three-body.js;
// they also ease from one clip into the next, and have a living face: three-face.js, look and mood).
//
// Each model comes in full detail and a light version (-low, about 15% of the triangles): people
// far from the camera use the light one, and on software WebGL everyone does, because skinning
// every vertex on the CPU is what costs there.

const BASE = new URL('../models/people/', import.meta.url);
// Distances (metres) at which a person changes to and from the light version; the gap keeps
// someone near the boundary from flickering between the two.
const FAR = 16,
  NEAR = 13,
  // Within this, they blink, look about and move their lips.
  FACES = 11,
  // How quickly someone eases out of one clip and into another (a second's worth, as a rate).
  EASE = 8,
  // How long one frame may spend dressing people, in milliseconds, before the rest wait.
  DRESSING_MS = 6,
  // How many people out of sight are kept ready.
  KEPT = 30,
  // How many models download at once, and how much further off (metres) someone counts as being for
  // their full version: whoever is near is there sooner for not sharing the line with everyone.
  AT_ONCE = 4,
  FULL_WAITS = 20;
// Clips whose hips are where the game puts them, not over legs that stand on the ground.
const AFLOAT = new Set(['Breaststroke', 'TreadingWater']);

export class ThreeCharacters {
  // shadows: cast real shadows from the sun (a renderer with shadow maps on); otherwise each
  // person has a soft round shade under them.
  constructor(parent, { lowDetail = false, shadows = false } = {}) {
    this.parent = parent;
    this.lowDetail = lowDetail;
    this.shadows = shadows;
    this.loader = new GLTFLoader();
    this.models = new Map();
    // The models asked for that are not yet downloading, with how far off the nearest who needs
    // each one is.
    this.wanted = new Map();
    this.loading = 0;
    this.people = new Map();
    this.goings = 0;
    // The world is drawn by the game's own shader, which cannot receive three.js shadows, so
    // each person's shadow falls on a patch of ground under them that shows only the shadow.
    // A soft round shade under everyone keeps them on the ground at night and under cloud too.
    this.shadowGeometry = new THREE.CircleGeometry(0.34, 24).rotateX(-Math.PI / 2);
    this.shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x1d2a20,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    if (shadows) {
      this.sunShadowGeometry = new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2);
      this.sunShadowMaterial = new THREE.ShadowMaterial({ opacity: 0.45, depthWrite: false });
    }
    this.outfits = new Outfits({ shadows });
    this.appearance = new Appearance({ shadows });
    this.wardrobe = new Wardrobe({ shadows });
    this.physics = new BodyPhysics(this);
    this.hands = new Hands(this);
    this.faces = new Faces(this);
    this.clips = null;
    this.simple = new Map();
    this.fittedClips = new Map();
  }
  // The animations, shared by everyone, load with the first person seen.
  loadClips() {
    if (this.clipsRequested) return;
    this.clipsRequested = true;
    this.load('animations').then(
      (gltf) => {
        this.clips = new Map(gltf.animations.map((c) => [c.name, c]));
        // Clips imported in the Character Editor, each in its own file, join as they arrive.
        for (const [name, { file }] of Object.entries(IMPORTED_CLIPS))
          this.loader.loadAsync(new URL(file, BASE).href).then(
            (clipFile) => {
              const clip = clipFile.animations[0];
              if (!clip) return;
              clip.name = name;
              this.clips.set(name, clip);
            },
            (e) => console.warn('Clip ' + name + ' did not load:', e.message),
          );
      },
      () => (this.clips = new Map()),
    );
  }
  load(name) {
    if (!this.models.has(name)) {
      // The game's own are packed (packed-model.js); an imported one is a plain .glb.
      const promise = isImported(name)
        ? this.loader.loadAsync(new URL(name + '.glb', BASE).href)
        : fetchModel(new URL(name + '.glbz', BASE).href).then((glb) =>
            this.loader.parseAsync(glb, BASE.href),
          );
      const entry = { promise };
      this.loading++;
      promise.finally(() => this.loading--).catch(() => {});
      entry.promise.then(
        (gltf) => {
          if (/IoT Quest/.test(gltf.asset?.generator)) layHair(gltf.scene);
          // (Software WebGL keeps the solid cards: they are drawn small there, and cost less.)
          else if (!this.lowDetail) openHair(gltf.scene);
          entry.gltf = gltf;
        },
        (e) => {
          entry.failed = true;
          console.warn('Character model ' + name + ' did not load:', e.message);
        },
      );
      this.models.set(name, entry);
    }
    return this.models.get(name).promise;
  }
  // What has loaded of a model, asking for it (by how far off whoever needs it is) if it has not
  // been asked for before.
  got(file, distance) {
    const entry = this.models.get(file);
    if (!entry) this.wanted.set(file, Math.min(distance, this.wanted.get(file) ?? Infinity));
    return entry;
  }
  // Starts the downloads that are wanted most.
  loadWanted() {
    for (const [file] of [...this.wanted].sort(([, a], [, b]) => a - b)) {
      if (this.loading >= AT_ONCE) break;
      this.load(file).catch(() => {});
    }
    this.wanted.clear();
  }
  // Everything someone is drawn from at one level of detail ({ file, gltf, donors }), or null while
  // any of it is still to come.
  parts(state, low, distance) {
    const file = modelFile(state.model, low),
      entry = this.got(file, distance),
      donors = this.donors(state.outfit?.wardrobe, low, distance);
    return entry?.gltf && donors ? { file, gltf: entry.gltf, donors } : null;
  }
  // The loaded scenes of the models a wardrobe borrows from ({ [model]: scene }), at the same
  // detail, or null while any is still loading. One that fails to load lends nothing.
  donors(wardrobe, low, distance) {
    const names = ['top', 'bottom', 'shoes']
      .map((region) => wardrobe?.[region])
      .filter((name) => name && name !== 'off' && MODEL_PIECES[name]);
    const donors = {};
    let waiting = false;
    for (const name of names) {
      const entry = this.got(modelFile(name, low), distance);
      if (entry?.gltf) donors[name] = entry.gltf.scene;
      else if (!entry?.failed) waiting = true;
    }
    return waiting ? null : donors;
  }
  // One person drawn from a loaded model: its own copy of the skeleton, an animation mixer, a
  // belt round the waist if asked for, and a soft shadow on the ground.
  create(state, gltf) {
    const root = clone(gltf.scene);
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.frustumCulled = false;
      o.castShadow = this.shadows;
      // The textures carry the colour; the grey some makers add would only darken them. (An
      // imported model's untextured pieces keep their colour: character-models.js.)
      for (const m of [].concat(o.material)) if (!m.userData.keepColour) m.color.set(0xffffff);
    });
    this.outfits.dress(root, state.file, state.outfit);
    // Before the appearance, which may change the neck's scale: borrowed clothes are fitted at rest.
    this.wardrobe.apply(root, state.file, state.outfit?.wardrobe, {
      donors: state.donors,
      skin: state.appearance?.skin,
      outfit: state.outfit,
    });
    this.appearance.apply(root, state.file, state.appearance);
    const knot = state.outfit?.knot;
    this.outfits.gear(
      root,
      state.file,
      state.outfit,
      knot ? this.appearance.hairMaterial('tail', knot) : null,
    );
    const hips = root.getObjectByName('mixamorigHips'),
      // How their fingers lie before any clip moves them: grips are bent from there.
      rest = new Map();
    root.traverse(
      (o) => o.isBone && /Hand[A-Z]/.test(o.name) && rest.set(o.name, o.quaternion.clone()),
    );
    const person = {
      model: state.model,
      // Height and build: their size on each axis, or null for as modelled.
      size: appearanceScale(state.appearance),
      root,
      hips,
      rest,
      mixer: new THREE.AnimationMixer(root),
      actions: new Map(),
      shadow: new THREE.Mesh(this.shadowGeometry, this.shadowMaterial),
    };
    if (this.shadows) {
      // Shows only the shadow the person casts in the sun.
      const sunShadow = new THREE.Mesh(this.sunShadowGeometry, this.sunShadowMaterial);
      sunShadow.receiveShadow = true;
      person.shadow.add(sunShadow);
    }
    if (state.belt && hips) {
      // Sized in metres although the skeleton is in centimetres (the model is scaled by 0.01).
      root.updateMatrixWorld(true);
      const scale = hips.getWorldScale(new THREE.Vector3()).x;
      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.05, 24, 1, true),
        new THREE.MeshStandardMaterial({
          color: state.belt,
          roughness: 0.8,
          side: THREE.DoubleSide,
        }),
      );
      belt.scale.set(1.12 / scale, 1 / scale, 0.85 / scale);
      belt.position.set(0, 0.07 / scale, 0.01 / scale);
      hips.add(belt);
      person.belt = belt;
    }
    const hand = root.getObjectByName('mixamorigRightHand');
    if (state.carry && hand) {
      root.updateMatrixWorld(true);
      const scale = hand.getWorldScale(new THREE.Vector3()).x;
      const box = toolbox(state.carry, this.shadows);
      // Held by its handle, in the fist (three-body.js hangs it there).
      box.scale.setScalar(1 / scale);
      hand.add(box);
      person.carry = box;
      person.carryColour = state.carry;
    }
    if (this.lowDetail) this.simplify(root);
    this.parent.add(root, person.shadow);
    return person;
  }
  // On software WebGL: the same colours, textures and dyes with plain matt shading. The full shading
  // is worked out by the processor there, and preparing it when people first come into view held
  // the page up for seconds.
  simplify(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      const swap = (m) => {
        if (!m.isMeshStandardMaterial) return m;
        let simple = this.simple.get(m);
        if (!simple) this.simple.set(m, (simple = simpleMaterial(m)));
        return simple;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  // A clip as a model plays it: hips as high, and as far from side to side, as their legs are long.
  clipFor(name, model) {
    const clip = this.clips.get(name),
      legs = legsOf(model);
    if (!clip || Math.abs(legs - 1) < 0.004 || AFLOAT.has(name)) return clip;
    const key = name + '|' + model;
    if (!this.fittedClips.has(key)) {
      // Where a throw or getting up ends is the game's to know: those keep their travel.
      const across = CLIPS[name]?.end ? 1 : legs,
        tracks = clip.tracks.map((track) => {
          if (!/Hips\.position$/.test(track.name)) return track;
          const made = track.clone();
          for (let i = 0; i < made.values.length; i++)
            made.values[i] *= i % 3 === 1 ? legs : across;
          return made;
        });
      this.fittedClips.set(key, new THREE.AnimationClip(name, clip.duration, tracks));
    }
    return this.fittedClips.get(key);
  }
  // Eases someone from the clips they were playing into those they should be, dt seconds on.
  ease(person, clips, dt) {
    if (!person.playing || dt === undefined) {
      person.playing = new Map(clips.map((c) => [c.name, { ...c }]));
      return clips;
    }
    const k = 1 - Math.exp(-dt * EASE),
      wanted = new Map(clips.map((c) => [c.name, c]));
    for (const [name, now] of person.playing) {
      if (wanted.has(name)) continue;
      now.weight -= now.weight * k;
      now.time = (now.time + dt) % (CLIPS[name]?.duration ?? Infinity);
      if (now.weight < 0.01) person.playing.delete(name);
    }
    for (const [name, { time, weight }] of wanted) {
      const now = person.playing.get(name);
      if (now) Object.assign(now, { time, weight: now.weight + (weight - now.weight) * k });
      else person.playing.set(name, { name, time, weight: weight * k });
    }
    const all = [...person.playing.values()],
      sum = all.reduce((total, c) => total + c.weight, 0) || 1;
    return all.map((c) => ({ ...c, weight: c.weight / sum }));
  }
  // The bones as the animation last had them, before physics and the face turned them further.
  // (The mixer writes a bone only when its clip moves it, so while the game is paused it would
  // otherwise be turned further every frame.)
  restore(person) {
    person.posed?.forEach(([bone, turn, at]) => {
      bone.quaternion.copy(turn);
      bone.position.copy(at);
    });
  }
  remember(person) {
    if (!person.posed) {
      person.posed = [];
      person.hips?.traverse((o) => {
        if (o.isBone) person.posed.push([o, o.quaternion.clone(), o.position.clone()]);
      });
    }
    for (const [bone, turn, at] of person.posed) {
      turn.copy(bone.quaternion);
      at.copy(bone.position);
    }
  }
  // Draws this frame's people seen from eye (model space); returns the stand-in meshes the
  // renderer should leave out.
  // step: the seconds since the last frame (0 while the game is paused, undefined for no physics;
  // a character can have a step of their own, as the technician does, who walks on then);
  // ground: (x, z) => how high the floor is there.
  update(states, eye, { step, ground = null } = {}) {
    const hidden = new Set(),
      seen = new Set();
    if (states.length) this.loadClips();
    // Dressing someone takes a while, so a crowd is dressed over several frames: whoever is still
    // waiting is drawn as they were before (or by their stand-in).
    let spent = 0;
    for (const state of states) {
      let person = this.people.get(state.key);
      const own = state.step ?? step,
        distance = Math.hypot(state.x - eye[0], state.y - eye[1], state.z - eye[2]),
        wasLow = person?.file === modelFile(state.model, true),
        low = this.lowDetail || distance > (wasLow ? NEAR : FAR),
        shown = person?.model === state.model;
      // The light version comes first, and the full one once they can be seen at all. (An imported
      // model, character-models.js, has one file, near and far.)
      const light = low || !shown ? this.parts(state, true, distance) : null,
        parts = low
          ? light
          : (shown || light || this.models.get(modelFile(state.model, true))?.failed) &&
            (this.parts(state, false, distance + FULL_WAITS) || (shown ? null : light));
      // Until the wanted version (and any model it borrows clothes from) has loaded, keep the one
      // already shown, if any.
      if (!parts || !this.clips) {
        if (!shown) continue;
      } else if (
        person?.file !== parts.file ||
        person.dress !== state.dress ||
        (person.carry && person.carryColour !== state.carry)
      ) {
        if (spent > DRESSING_MS) {
          if (!shown) continue;
        } else {
          const started = performance.now(),
            // How their body is moving is theirs, whichever version of them is drawn.
            { body, life, playing } = person || {};
          if (person) this.remove(state.key);
          person = this.create({ ...state, file: parts.file, donors: parts.donors }, parts.gltf);
          Object.assign(person, { body, life, playing });
          person.file = parts.file;
          person.dress = state.dress;
          this.people.set(state.key, person);
          spent += performance.now() - started;
        }
      }
      seen.add(state.key);
      person.root.visible = person.shadow.visible = true;
      person.root.position.set(state.x, state.y, state.z);
      // An imported model's height, then their own height and build (character-appearance.js).
      const scale = (state.scale || 1) * modelHeight(state.model);
      person.root.scale.setScalar(scale);
      if (person.size) person.root.scale.multiply(new THREE.Vector3(...person.size));
      person.shadow.scale.setScalar(scale * (person.size?.[1] || 1));
      // Models face +z; angle 0 faces +x.
      person.root.rotation.set(0, Math.PI / 2 - state.angle, 0);
      this.restore(person);
      for (const action of person.actions.values()) action.setEffectiveWeight(0);
      for (const { name, time, weight } of state.physical
        ? this.ease(person, state.clips, own)
        : state.clips) {
        // An imported clip not here yet (or not downloaded) is stood out in the idle.
        const clip =
          this.clipFor(name, state.model) ||
          (name in IMPORTED_CLIPS && this.clipFor('Idle', state.model));
        if (!clip) continue;
        let action = person.actions.get(clip.name);
        if (!action) {
          action = person.mixer.clipAction(clip);
          action.play();
          person.actions.set(clip.name, action);
        }
        action.setEffectiveWeight(weight);
        action.time = Math.min(time, clip.duration);
      }
      person.mixer.update(0);
      this.remember(person);
      if (state.child) this.childlike(person);
      person.looksAt = state.look;
      if (state.follow) this.follow(person, state.follow);
      else if (state.hipsAt) this.seat(person, state.hipsAt);
      else if (state.physical && own !== undefined && !this.lowDetail && distance < PHYSICAL)
        this.physics.apply(person, state, { dt: Math.min(0.05, own), ground });
      else if (person.carry || person.tablet !== false) {
        // Without physics, what they hold is held all the same.
        const tablet = this.hands.apply(person, state);
        if (tablet && state.reads) person.looksAt = tablet;
        if (person.carry) this.physics.box(person, null);
      }
      if (own !== undefined && !this.lowDetail && distance < FACES && !state.follow)
        this.faces.apply(person, { ...state, look: person.looksAt }, Math.min(0.05, own));
      // The shadow follows the hips, which move away from the feet in a throw or a fall.
      person.root.updateMatrixWorld(true);
      const at = person.hips ? person.hips.getWorldPosition(new THREE.Vector3()) : null;
      if (at) this.parent.worldToLocal(at);
      // A little above the floor height: paths and rugs are drawn slightly raised, and a shadow
      // at floor level would be hidden under them.
      person.shadow.position.set(at ? at.x : state.x, state.y + 0.07, at ? at.z : state.z);
      for (const mesh of state.standIn || []) hidden.add(mesh);
    }
    this.loadWanted();
    this.leave(seen);
    return hidden;
  }
  // Hides whoever is not in this frame. The last few are kept as they are, for coming back to; the
  // rest go, or a journey round the world would end with everyone met on the way still in memory.
  leave(seen) {
    for (const [key, person] of this.people)
      if (seen.has(key)) person.gone = 0;
      else {
        person.root.visible = person.shadow.visible = false;
        person.gone ||= ++this.goings;
      }
    const extra = this.people.size - seen.size - KEPT;
    if (extra > 0)
      [...this.people]
        .filter(([, { gone }]) => gone)
        .sort(([, a], [, b]) => a.gone - b.gone)
        .slice(0, extra)
        .forEach(([key]) => this.remove(key));
  }
  // A child's head is larger for their height.
  childlike(person) {
    person.head ??= person.root.getObjectByName('mixamorigHead');
    person.head?.scale.setScalar(1.24);
  }
  // Where a bone is, and how it is turned, in the world's own space (which may be drawn mirrored).
  place(bone) {
    return this.parent.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  }
  turn(bone) {
    const q = bone.quaternion.clone();
    for (let o = bone.parent; o && o !== this.parent; o = o.parent) q.premultiply(o.quaternion);
    return q;
  }
  // Turns a bone so the one further along the limb lies in the direction given.
  aim(bone, next, direction) {
    const now = this.place(next).sub(this.place(bone)).normalize(),
      turned = this.turn(bone).premultiply(
        new THREE.Quaternion().setFromUnitVectors(now, direction),
      );
    bone.quaternion.copy(this.turn(bone.parent).invert().multiply(turned));
    bone.updateMatrixWorld(true);
  }
  bone(person, name) {
    person.bones ??= {};
    return (person.bones[name] ??= person.root.getObjectByName('mixamorig' + name));
  }
  // Moves someone so the tops of their legs are at a point.
  seat(person, [x, y, z]) {
    person.root.updateMatrixWorld(true);
    const [left, right] = ['LeftUpLeg', 'RightUpLeg'].map((n) => this.bone(person, n));
    if (!left || !right) return;
    const at = this.place(left).add(this.place(right)).multiplyScalar(0.5);
    person.root.position.add(new THREE.Vector3(x, y, z).sub(at));
  }
  follow(person, figure) {
    person.root.updateMatrixWorld(true);
    // Which way the lower end of one of the figure's parts points.
    const down = ({ rotation: [pitch, yaw] }) =>
      new THREE.Vector3(
        -Math.sin(pitch) * Math.sin(yaw),
        -Math.cos(pitch),
        -Math.sin(pitch) * Math.cos(yaw),
      );
    const aim = (from, to, direction) => {
      const [a, b] = [this.bone(person, from), this.bone(person, to)];
      if (a && b) this.aim(a, b, direction);
    };
    aim('Hips', 'Neck', down(figure.torso).negate());
    const tops = new THREE.Vector3();
    for (const { side, thigh, shin } of figure.legs) {
      const name = side < 0 ? 'Left' : 'Right';
      aim(name + 'UpLeg', name + 'Leg', down(thigh));
      aim(name + 'Leg', name + 'Foot', down(shin));
      tops.addScaledVector(
        new THREE.Vector3(...thigh.pos).addScaledVector(down(thigh), -thigh.size[1] / 2),
        0.5,
      );
    }
    for (const { side, upper, lower } of figure.arms) {
      const name = side < 0 ? 'Left' : 'Right';
      aim(name + 'Arm', name + 'ForeArm', down(upper));
      aim(name + 'ForeArm', name + 'Hand', down(lower));
    }
    this.seat(person, tops.toArray());
  }
  remove(key) {
    const person = this.people.get(key);
    person.root.removeFromParent();
    person.shadow.removeFromParent();
    // Where its bones are is kept in a small texture of its own.
    person.root.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose());
    person.belt?.geometry.dispose();
    person.belt?.material.dispose();
    // The toolbox's finish is shared by all the gear; its shape is its own.
    person.carry?.traverse((o) => o.geometry?.dispose());
    this.people.delete(key);
  }
  dispose() {
    for (const key of [...this.people.keys()]) this.remove(key);
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.sunShadowGeometry?.dispose();
    this.sunShadowMaterial?.dispose();
    for (const material of this.simple.values()) material.dispose();
    this.simple.clear();
    this.outfits.dispose();
    this.wardrobe.dispose();
    this.appearance.dispose();
    for (const { gltf } of this.models.values())
      gltf?.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [].concat(o.material)) {
          for (const t of [m.map, m.normalMap]) t?.dispose();
          m.dispose();
        }
      });
  }
}

// A material's plain counterpart (see simplify): what it looks like, without how it shines.
export function simpleMaterial(m) {
  const simple = new THREE.MeshLambertMaterial({
    color: m.color,
    map: m.map,
    alphaMap: m.alphaMap,
    emissive: m.emissive,
    emissiveMap: m.emissiveMap,
    emissiveIntensity: m.emissiveIntensity,
    side: m.side,
    transparent: m.transparent,
    opacity: m.opacity,
    alphaTest: m.alphaTest,
    depthWrite: m.depthWrite,
    vertexColors: m.vertexColors,
    visible: m.visible,
    // Both sides of a hair card in one go.
    forceSinglePass: true,
  });
  // Dyed clothes, skin tones and beards are painted on by changing the shader (three-outfits.js,
  // three-appearance.js), which works the same way in this one.
  simple.onBeforeCompile = m.onBeforeCompile;
  simple.customProgramCacheKey = m.customProgramCacheKey;
  return simple;
}

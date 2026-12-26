import * as THREE from '../../vendor/three.module.min.js';
import { landmarkFor } from './landmarks.js';
import { moveTo } from './realm-view.js';
import { SCENERY } from './scenery.js';

// Landmarks and scenery (scenery.js) stood in a world by hand, where there is no town and no realm
// around it: the World Builder's. Each is { key, build (a city, for its landmark, or a name from
// SCENERY), pos, turn, scale, parts (the plain shapes it takes the place of) }. They are made with
// the realm's own materials and motion.

const TAKES = 14;
export class Monuments {
  // realm: the RealmView whose materials they share.
  constructor(scene, realm) {
    this.realm = realm;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.standing = new Map();
    this.hidden = new Set();
  }
  show(list = [], { clock, shadows, pixel, mirrored = false }) {
    this.hidden.clear();
    this.group.visible = !!list.length || !!this.standing.size;
    if (!this.group.visible) return;
    this.group.scale.x = mirrored ? -1 : 1;
    const wanted = new Set(list.map((m) => m.key)),
      until = performance.now() + TAKES;
    for (const [key, made] of this.standing) if (!wanted.has(key)) this.take(key, made);
    for (const { key, build, pos, turn, scale, parts } of list) {
      let made = this.standing.get(key);
      if (made?.of !== build) {
        // One takes a while to make: a few milliseconds' worth a frame, and its plain shapes until then.
        if (performance.now() > until) continue;
        if (made) this.take(key, made);
        this.standing.set(key, (made = this.make(build)));
      }
      for (const m of parts) this.hidden.add(m);
      made.group.position.set(...pos);
      made.group.rotation.y = turn;
      made.group.scale.setScalar(scale);
      made.rain(pos, turn, scale);
      for (const { mesh, matrix, motion, casts } of made.pieces) {
        if (motion) moveTo(matrix, motion, clock, mesh.matrix);
        mesh.castShadow = shadows && casts;
      }
    }
    this.realm.light.uPixel.value = pixel;
  }
  make(build) {
    // A view of its own on the realm's workshop: the same materials, another place to put things.
    const own = Object.create(this.realm);
    own.group = new THREE.Group();
    own.pieces = [];
    const landmark = SCENERY[build] ? null : landmarkFor(build);
    // Spray is drawn where its falls land in the world, so it is made again when they are moved.
    let falls = [],
      wet = null,
      drawn = '';
    own.spray = (list) => void (falls = list);
    const rain = (pos, turn, scale) => {
      const now = [...pos, turn, scale].join();
      if (!falls.length || now === drawn) return;
      drawn = now;
      if (wet) {
        this.group.remove(wet);
        wet.geometry.dispose();
      }
      const c = Math.cos(turn),
        s = Math.sin(turn),
        view = Object.create(this.realm);
      view.group = this.group;
      view.pieces = [];
      view.spray(
        falls.map(([x, y, z, w, dx, dz, drop]) => [
          pos[0] + (x * c + z * s) * scale,
          pos[1] + y * scale,
          pos[2] + (z * c - x * s) * scale,
          w * scale,
          dx * c + dz * s,
          dz * c - dx * s,
          drop * scale,
        ]),
      );
      wet = rain.mesh = view.pieces[0].mesh;
    };
    own.make([
      landmark ? 'landmark' : 'scenery',
      (s) => {
        s.shine = 0.15;
        if (landmark) landmark.build(s, landmark.theme);
        else SCENERY[build].build(s);
      },
      true,
    ]);
    this.group.add(own.group);
    return { of: build, group: own.group, pieces: own.pieces, rain };
  }
  take(key, { group, pieces, rain }) {
    this.group.remove(group);
    if (rain.mesh) {
      this.group.remove(rain.mesh);
      rain.mesh.geometry.dispose();
    }
    for (const { mesh } of pieces) mesh.geometry.dispose();
    this.standing.delete(key);
  }
  hide() {
    this.group.visible = false;
    this.hidden.clear();
  }
  dispose() {
    for (const [key, made] of this.standing) this.take(key, made);
  }
}

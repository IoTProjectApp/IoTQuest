import * as THREE from '../vendor/three.module.min.js';
import { Life } from './liveliness.js';

// Gives a rigged person (three-characters.js) a living face: their eyes turn to what they look at,
// they blink, and their lips move while they speak (liveliness.js works it out). The game's own
// models have the shapes for it; a light version of one, or a model imported in the Character
// Editor, only breathes and turns its eyes if it has eye bones.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Faces {
  constructor(rig) {
    this.rig = rig;
  }
  // state: the character: look ([x, y, z]) and mood ({ speaking, warm, worried }).
  apply(person, state, dt) {
    const { rig } = this,
      life = (person.life ??= new Life(state.key)),
      head = rig.bone(person, 'Head');
    person.shapes ??= this.shapes(person);
    let aim = null;
    if (state.look && head) {
      // Where it is from between the eyes, in the head's own directions (x their left, z ahead).
      const at = rig.place(rig.bone(person, 'LeftEye') || head);
      if (rig.bone(person, 'RightEye'))
        at.add(rig.place(rig.bone(person, 'RightEye'))).multiplyScalar(0.5);
      const way = new THREE.Vector3(...state.look).sub(at).applyQuaternion(rig.turn(head).invert()),
        yaw = Math.atan2(way.x, way.z);
      if (Math.abs(yaw) < 1.25)
        aim = [
          clamp(yaw, -0.6, 0.6),
          clamp(Math.atan2(way.y, Math.hypot(way.x, way.z)), -0.4, 0.3),
        ];
    }
    const { face, eyes, breath } = life.update({ ...state.mood, aim }, dt);
    for (const [influences, index, name] of person.shapes) influences[index] = face[name];
    for (const side of ['LeftEye', 'RightEye']) {
      const eye = rig.bone(person, side);
      if (!eye) continue;
      eye.userData.rest ??= eye.quaternion.clone();
      eye.quaternion
        .copy(eye.userData.rest)
        .multiply(
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-eyes[1], eyes[0], 0, 'YXZ')),
        );
    }
    // The chest fills and falls.
    const chest = rig.bone(person, 'Spine2');
    if (chest) chest.rotateX(-0.011 * breath);
    for (const name of ['LeftShoulder', 'RightShoulder'])
      rig.bone(person, name)?.rotateX(-0.014 * breath);
  }
  // Every face shape on every piece that has it: [influences, index, name].
  shapes(person) {
    const found = [];
    person.root.traverse((o) => {
      if (!o.morphTargetDictionary) return;
      for (const [name, index] of Object.entries(o.morphTargetDictionary))
        if (name in (person.life?.face ?? {})) found.push([o.morphTargetInfluences, index, name]);
    });
    return found;
  }
}

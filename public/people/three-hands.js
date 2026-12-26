import * as THREE from '../vendor/three.module.min.js';
import { bentLeg, spring } from './body-motion.js';

// Hands that hold things. A clip knows nothing of what someone carries, so for the technician the
// arms are posed here, over the clip: a toolbox hangs from a straight right arm, its handle in the
// fist, and a tablet stays in the left hand, the fingers flat behind it and the thumb over its edge,
// brought up to read or let down beside the thigh. Everything is worked out in the world's own space
// (see three-body.js).
//
// A hand's own directions: y along the fingers, z out of the palm, and x across the knuckles, the
// thumb at -x on the left hand and at +x on the right.

const UP = new THREE.Vector3(0, 1, 0);
const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rad = (d) => (d * Math.PI) / 180;
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];

// How far each joint is bent (degrees, from the knuckle out), and the thumb: which way its first bone
// points and its pad faces, each as [towards the thumb's side, along the fingers, out of the palm],
// and how far its other joints are bent.
const GRIPS = {
  // Round a bar as thick as a toolbox's handle.
  handle: {
    Index: [58, 80, 42],
    Middle: [62, 84, 44],
    Ring: [65, 86, 44],
    Pinky: [68, 86, 42],
    thumb: { points: [0.34, 0.7, 0.62], pad: [-0.8, -0.1, 0.5], bent: [34, 38] },
  },
  // Flat behind a tablet, the thumb on its front.
  tablet: {
    Index: [-4, 9, 6],
    Middle: [-5, 9, 7],
    Ring: [-4, 9, 7],
    Pinky: [-1, 9, 7],
    thumb: { points: [0.5, 0.55, 0.67], pad: [-0.62, 0.62, -0.2], bent: [26, 6] },
  },
};
// Where the tablet lies in the hand: how far along the fingers from the wrist its nearer edge is
// (in the crook of the thumb), and how far out of the palm its middle.
const CROOK = 0.064,
  OFF_PALM = 0.027,
  TABLET_LONG = 0.27;

const turnOf = (x, y, z) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
// The turn whose y is `y`, and whose z is as near `z` as that allows.
function frame(y, z) {
  const yy = y.clone().normalize(),
    xx = new THREE.Vector3().crossVectors(yy, z).normalize();
  return turnOf(xx, yy, new THREE.Vector3().crossVectors(xx, yy));
}
const bend = (degrees) =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(degrees));

export class Hands {
  // rig: the ThreeCharacters whose people these are (for its place, turn and bone).
  constructor(rig) {
    this.rig = rig;
  }
  // Closes someone's hand as GRIPS says.
  grip(person, side, name) {
    const { rig } = this,
      grip = GRIPS[name],
      thumbSide = side === 'Left' ? -1 : 1;
    for (const finger of FINGERS)
      grip[finger].forEach((degrees, i) => {
        const bone = rig.bone(person, `${side}Hand${finger}${i + 1}`),
          rest = bone && person.rest?.get(bone.name);
        if (rest) bone.quaternion.copy(rest).multiply(bend(degrees));
      });
    const thumb = [1, 2, 3].map((i) => rig.bone(person, `${side}HandThumb${i}`));
    if (thumb.every(Boolean)) {
      const { points, pad, bent } = grip.thumb,
        own = ([t, a, p]) => new THREE.Vector3(t * thumbSide, a, p);
      thumb[0].quaternion.copy(frame(own(points), own(pad)));
      bent.forEach((degrees, i) => {
        const rest = person.rest?.get(thumb[i + 1].name);
        if (rest) thumb[i + 1].quaternion.copy(rest).multiply(bend(degrees));
      });
    }
    rig.bone(person, side + 'Hand')?.updateMatrixWorld(true);
  }
  // The bones of an arm that points these ways: `upper` and `fore` along its two halves, `fingers`
  // and `palm` as the hand has them. Returns each bone's turn against the one above it.
  arm(person, side, { upper, fore, fingers, palm }) {
    const sign = side === 'Left' ? 1 : -1,
      hinge = new THREE.Vector3().crossVectors(upper, fore).normalize().multiplyScalar(sign),
      top = frame(upper, hinge),
      hand = frame(fingers, palm),
      straight = frame(fore, hinge),
      // The forearm shares the hand's twist, as real ones do.
      twist = straight.clone().invert().multiply(hand),
      about = 2 * Math.atan2(twist.y, twist.w),
      lower = straight.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          UP,
          Math.atan2(Math.sin(about), Math.cos(about)) / 2,
        ),
      ),
      above = this.rig.turn(this.rig.bone(person, side + 'Arm').parent);
    return [
      above.invert().multiply(top),
      top.clone().invert().multiply(lower),
      lower.clone().invert().multiply(hand),
    ];
  }
  bones(person, side) {
    const found = ['Arm', 'ForeArm', 'Hand'].map((name) => this.rig.bone(person, side + name));
    return found.every(Boolean) ? found : null;
  }
  // An arm that hangs with something in its hand: it swings a part (`swing`) of what the clip swings
  // it, `out` from the side (the forearm `over`) and bent by `elbow` (radians).
  hanging(person, side, { swing, out, over = out * 0.35, elbow, ahead, left }) {
    const [arm, fore] = this.bones(person, side),
      outward = left.clone().multiplyScalar(side === 'Left' ? 1 : -1),
      now = this.rig.place(fore).sub(this.rig.place(arm)),
      theta = clamp(Math.atan2(now.dot(ahead), -now.dot(UP)), -0.9, 0.9) * swing - 0.03,
      hang = (angle, aside) =>
        UP.clone()
          .multiplyScalar(-Math.cos(angle))
          .addScaledVector(ahead, Math.sin(angle))
          .multiplyScalar(Math.cos(aside))
          .addScaledVector(outward, Math.sin(aside)),
      lower = hang(theta + elbow, over);
    return {
      upper: hang(theta, out),
      fore: lower,
      fingers: lower,
      palm: outward.clone().negate().addScaledVector(ahead, -0.12),
    };
  }
  // state: the character (holds: their tablet is up); speed: how fast they go; dt: seconds since the
  // last frame, or undefined to be where they should be at once. Returns where the tablet is while
  // it is up, to look at.
  apply(person, state, { dt, speed = 0, arms = 0 } = {}) {
    person.tablet ??= person.root.getObjectByName('tablet') || false;
    if (!person.carry && !person.tablet) return null;
    const ahead = new THREE.Vector3(Math.cos(state.angle), 0, Math.sin(state.angle)),
      left = new THREE.Vector3(Math.sin(state.angle), 0, -Math.cos(state.angle)),
      run = clamp((speed - 1.9) / 1.4, 0, 1),
      way = { ahead, left };
    if (person.carry && this.bones(person, 'Right')) {
      // The weight keeps the arm straight and nearly still.
      this.set(
        person,
        'Right',
        this.arm(
          person,
          'Right',
          this.hanging(person, 'Right', {
            swing: 0.24 - run * 0.08,
            out: 0.25 + arms * 0.25,
            over: 0.2,
            elbow: 0.1 + run * 0.12,
            ...way,
          }),
        ),
      );
      this.grip(person, 'Right', 'handle');
    }
    return person.tablet && this.bones(person, 'Left')
      ? this.tablet(person, state, { dt, run, arms, ...way })
      : null;
  }
  set(person, side, turns) {
    const bones = this.bones(person, side);
    bones.forEach((bone, i) => bone.quaternion.copy(turns[i]));
    bones[0].updateMatrixWorld(true);
  }
  tablet(person, state, { dt, run, arms, ahead, left }) {
    const { rig } = this,
      held = (person.held ??= { x: state.holds ? 1 : 0, v: 0 });
    if (dt === undefined) Object.assign(held, { x: state.holds ? 1 : 0, v: 0 });
    else if (dt > 0) spring(held, state.holds ? 1 : 0, dt, 6.5, 1);
    const k = clamp(held.x, 0, 1),
      up = k * k * (3 - 2 * k),
      down =
        up < 1 &&
        this.arm(
          person,
          'Left',
          this.hanging(person, 'Left', {
            swing: 0.5,
            out: 0.2 + arms * 0.4,
            elbow: 0.2 + run * 0.85,
            ahead,
            left,
          }),
        ),
      raised = up > 0 && this.arm(person, 'Left', this.reading(person, ahead, left));
    this.set(
      person,
      'Left',
      !down ? raised : !raised ? down : down.map((turn, i) => turn.slerp(raised[i], up)),
    );
    this.grip(person, 'Left', 'tablet');
    this.settle(person);
    return up > 0.5 ? rig.place(person.tablet).toArray() : null;
  }
  // The left arm with the tablet up in front of the chest, turned to the face.
  reading(person, ahead, left) {
    const { rig } = this,
      [arm, fore, hand] = this.bones(person, 'Left'),
      other = rig.bone(person, 'RightArm') || arm,
      shoulder = rig.place(arm),
      elbow = rig.place(fore),
      upper = shoulder.distanceTo(elbow),
      lower = elbow.distanceTo(rig.place(hand)),
      size = (upper + lower) / 0.53,
      // The screen faces up and back at them; the fingers point across, behind it.
      screen = UP.clone().multiplyScalar(0.72).addScaledVector(ahead, -0.7).normalize(),
      across = left.clone().multiplyScalar(-1).addScaledVector(ahead, 0.22);
    across.addScaledVector(screen, -across.dot(screen)).normalize();
    const middle = shoulder
        .clone()
        .add(rig.place(other))
        .multiplyScalar(0.5)
        .addScaledVector(ahead, 0.37 * size)
        .addScaledVector(UP, -0.17 * size)
        .addScaledVector(left, 0.045 * size),
      wrist = middle
        .addScaledVector(across, -(CROOK + TABLET_LONG / 2) * size)
        .addScaledVector(screen, -OFF_PALM * size),
      // The elbow hangs beside the ribs.
      hint = shoulder
        .clone()
        .addScaledVector(UP, -0.4)
        .addScaledVector(left, 0.1)
        .addScaledVector(ahead, -0.1),
      [joint, end] = bentLeg(shoulder.toArray(), hint.toArray(), wrist.toArray(), upper, lower).map(
        vec,
      );
    return {
      upper: joint.clone().sub(shoulder).normalize(),
      fore: end.clone().sub(joint).normalize(),
      fingers: across,
      palm: screen,
    };
  }
  // Lays the tablet in the hand: it stays there however the arm moves.
  settle(person) {
    if (person.tabletIn) return;
    person.tabletIn = true;
    const { tablet } = person,
      scale = tablet.scale.y;
    // Its long side along the fingers, its screen away from the palm, the right way up to read.
    tablet.quaternion.copy(
      turnOf(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
    );
    tablet.position.set(0, (CROOK + TABLET_LONG / 2) * scale, OFF_PALM * scale);
    tablet.updateMatrixWorld(true);
  }
  // The middle of a closed fist, in the hand's own space: where a handle goes.
  fist(person, side) {
    return ((person.fists ??= {})[side] ??= this.middle(person, side));
  }
  middle(person, side) {
    const { rig } = this,
      hand = rig.bone(person, side + 'Hand'),
      joints = ['Middle', 'Ring']
        .flatMap((finger) => [1, 2, 3, 4].map((i) => rig.bone(person, side + 'Hand' + finger + i)))
        .filter(Boolean);
    if (!joints.length) return new THREE.Vector3(0, 8.5, 1.5);
    const sum = new THREE.Vector3();
    for (const joint of joints)
      sum.add(hand.worldToLocal(joint.getWorldPosition(new THREE.Vector3())));
    return sum.divideScalar(joints.length);
  }
}

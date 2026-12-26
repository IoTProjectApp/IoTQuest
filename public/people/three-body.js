import * as THREE from '../vendor/three.module.min.js';
import { Carriage, Feet, Swing, Bounce, bentLeg, nearest, spring } from './body-motion.js';

// Turns the bones of a rigged person (three-characters.js) by the physics worked out in
// body-motion.js, after the animation has posed them. Everything is worked out in the world's own
// space, which may be drawn mirrored. Costs a few dozen small sums a person, so only people near
// the camera get it.
//
// A character asks for it with `physical: true` (someone stood or walking, not sat on a chair or
// taking a figure's pose), and may have: knock ([x, z] in m/s: something ran into them just now),
// landed (m/s: they came down just now), airborne, reach (how much longer, or below 1 shorter, their
// steps are than the clip's), planted ([left, right]: which feet are down as they walk), look ([x, y, z]: what they look at), holds (their tablet, if they have one, is held up in
// front of them) and reads (and they are looking at it).

const UP = new THREE.Vector3(0, 1, 0);
const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class BodyPhysics {
  // rig: the ThreeCharacters whose people these are (for its place, turn, aim and bone).
  constructor(rig) {
    this.rig = rig;
  }
  // The turn of a bone's parent, then the bone turned further by q (in the world's axes).
  turnBy(bone, q) {
    if (!bone) return;
    const parent = this.rig.turn(bone.parent);
    bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
    bone.updateMatrixWorld(true);
  }
  apply(person, state, { dt, ground }) {
    const { rig } = this,
      { root } = person,
      me = (person.body ??= {
        carriage: new Carriage(),
        feet: new Feet(),
        drops: [
          { x: 0, v: 0 },
          { x: 0, v: 0 },
        ],
        low: { x: 0, v: 0 },
        gaze: [
          { x: 0, v: 0 },
          { x: 0, v: 0 },
        ],
        held: { x: 0, v: 0 },
      });
    // Not drawn for a while: what they were doing then has nothing to do with now.
    if (state.knock) me.carriage.knock(state.knock, state.angle);
    if (state.landed) me.carriage.land(state.landed);
    const now = me.carriage.update(state, dt),
      ahead = new THREE.Vector3(Math.cos(state.angle), 0, Math.sin(state.angle)),
      left = new THREE.Vector3(Math.sin(state.angle), 0, -Math.cos(state.angle));
    // The whole body leans from the feet.
    root.quaternion
      .setFromAxisAngle(UP, Math.PI / 2 - state.angle)
      .premultiply(new THREE.Quaternion().setFromAxisAngle(left, now.ahead))
      .premultiply(new THREE.Quaternion().setFromAxisAngle(ahead, -now.left));
    root.updateMatrixWorld(true);
    // The back gives a little at each joint.
    if (Math.abs(now.giveAhead) + Math.abs(now.giveLeft) > 0.004) {
      const give = new THREE.Quaternion()
        .setFromAxisAngle(left, now.giveAhead / 3)
        .premultiply(new THREE.Quaternion().setFromAxisAngle(ahead, -now.giveLeft / 3));
      for (const name of ['Spine', 'Spine1', 'Spine2']) this.turnBy(rig.bone(person, name), give);
    }
    if (now.arms > 0.01) {
      this.turnBy(
        rig.bone(person, 'LeftArm'),
        new THREE.Quaternion().setFromAxisAngle(ahead, now.arms),
      );
      this.turnBy(
        rig.bone(person, 'RightArm'),
        new THREE.Quaternion().setFromAxisAngle(ahead, -now.arms * 0.8),
      );
    }
    this.legs(person, state, me, now, { dt, ground, ahead, left });
    const tablet = this.tablet(person, state, me, dt, ahead, left);
    this.gaze(person, tablet && state.reads ? { ...state, look: tablet } : state, me, dt, left);
    this.gear(person, me, dt);
  }
  // Puts both feet on the ground there really is, holds them where they stand, and lengthens the
  // stride of someone running.
  legs(person, state, me, now, { dt, ground, ahead, left }) {
    const { rig } = this,
      sides = ['Left', 'Right'].map((side) => ({
        hip: rig.bone(person, side + 'UpLeg'),
        knee: rig.bone(person, side + 'Leg'),
        foot: rig.bone(person, side + 'Foot'),
        toe: rig.bone(person, side + 'ToeBase'),
      }));
    if (sides.some((s) => !s.hip || !s.knee || !s.foot)) return;
    const height = (x, z) => (ground ? ground(x, z, state.key) : 0),
      floor = height(state.x, state.z),
      moving = now.speed > 0.14 || state.airborne;
    for (const s of sides) {
      s.hipAt = rig.place(s.hip);
      s.kneeAt = rig.place(s.knee);
      s.footAt = rig.place(s.foot);
      s.turn = rig.turn(s.foot);
      s.upper = s.hipAt.distanceTo(s.kneeAt);
      s.lower = s.kneeAt.distanceTo(s.footAt);
    }
    const middle = sides[0].hipAt.clone().add(sides[1].hipAt).multiplyScalar(0.5),
      stride = (state.reach || 1) - 1;
    const goals = sides.map((s) => {
      const to = s.footAt.clone();
      if (Math.abs(stride) > 0.01)
        to.addScaledVector(ahead, to.clone().sub(middle).dot(ahead) * stride);
      return to;
    });
    const toes =
      state.planted &&
      sides.every((s) => s.toe) &&
      goals.map((to, i) => rig.place(sides[i].toe).sub(sides[i].footAt).add(to));
    const held = me.feet.update(goals, state.angle, moving, dt, { toes, planted: state.planted });
    let lowest = 0;
    goals.forEach((to, i) => {
      to.x += held[i].dx;
      to.z += held[i].dz;
      // How much higher or lower the ground is under this foot than under the middle of them.
      const drop = state.airborne ? 0 : clamp(height(to.x, to.z) - floor, -0.34, 0.34),
        s = me.drops[i];
      if (dt > 0) spring(s, drop, dt, 26, 1);
      to.y += s.x + held[i].lift;
      lowest = Math.min(lowest, s.x);
      if (state.airborne) to.y += 0.1;
    });
    if (dt > 0) spring(me.low, lowest, dt, 18, 1);
    const down = Math.max(0, -me.low.x) + now.sink + Math.max(0, stride) * 0.035;
    const settled =
      down < 0.002 &&
      Math.abs(stride) <= 0.01 &&
      goals.every((to, i) => to.distanceToSquared(sides[i].footAt) < 4e-6 && !held[i].turn);
    if (settled) return;
    if (Math.abs(down) > 1e-4) {
      person.root.position.y -= down;
      person.root.updateMatrixWorld(true);
      for (const s of sides) {
        s.hipAt.y -= down;
        s.kneeAt.y -= down;
      }
    }
    sides.forEach((s, i) => {
      const to = goals[i],
        [knee, foot] = bentLeg(
          s.hipAt.toArray(),
          s.kneeAt.toArray(),
          to.toArray(),
          s.upper,
          s.lower,
        ).map(vec);
      rig.aim(s.hip, s.knee, knee.clone().sub(s.hipAt).normalize());
      rig.aim(s.knee, s.foot, foot.sub(rig.place(s.knee)).normalize());
      // The sole stays as the animation had it, tipped to the slope and turned as it was put down.
      const turn = s.turn;
      if (ground && !state.airborne) {
        const rise =
          height(to.x + ahead.x * 0.13, to.z + ahead.z * 0.13) -
          height(to.x - ahead.x * 0.07, to.z - ahead.z * 0.07);
        // A step is not a slope.
        if (Math.abs(rise) > 0.004 && Math.abs(rise) < 0.09)
          turn.premultiply(new THREE.Quaternion().setFromAxisAngle(left, -Math.atan(rise / 0.2)));
      }
      if (held[i].turn)
        turn.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, -held[i].turn));
      s.foot.quaternion.copy(rig.turn(s.foot.parent).invert().multiply(turn));
      s.foot.updateMatrixWorld(true);
    });
  }
  // Their tablet, brought up in front of the chest on the flat of the left hand, or let down to the
  // side again. Returns where it is while it is up.
  tablet(person, state, me, dt, ahead, left) {
    const { rig } = this;
    person.tablet ??= person.root.getObjectByName('tablet') || false;
    if (!person.tablet) return null;
    if (dt > 0) spring(me.held, state.holds ? 1 : 0, dt, 7, 0.9);
    const up = clamp(me.held.x, 0, 1),
      tablet = person.tablet;
    person.tabletRest ??= { at: tablet.position.clone(), turn: tablet.quaternion.clone() };
    tablet.position.copy(person.tabletRest.at);
    tablet.quaternion.copy(person.tabletRest.turn);
    if (up < 0.01) return null;
    const [arm, fore, hand, finger, index, little] = [
      'LeftArm',
      'LeftForeArm',
      'LeftHand',
      'LeftHandMiddle1',
      'LeftHandIndex1',
      'LeftHandPinky1',
    ].map((name) => rig.bone(person, name));
    if (!arm || !fore || !hand || !finger || !index || !little) return null;
    const shoulder = rig.place(arm),
      elbow = rig.place(fore),
      wrist = rig.place(hand),
      upper = shoulder.distanceTo(elbow),
      lower = elbow.distanceTo(wrist),
      size = (upper + lower) / 0.53,
      goal = shoulder
        .clone()
        .addScaledVector(ahead, 0.27 * size)
        .addScaledVector(UP, -0.19 * size)
        .addScaledVector(left, 0.015 * size),
      // The elbow hangs, a little out from the side.
      hint = shoulder
        .clone()
        .addScaledVector(UP, -0.4)
        .addScaledVector(left, 0.12)
        .addScaledVector(ahead, -0.08),
      at = wrist.clone().lerp(goal, up),
      bend = elbow.clone().lerp(hint, up),
      [joint, end] = bentLeg(shoulder.toArray(), bend.toArray(), at.toArray(), upper, lower).map(
        vec,
      ),
      hung = rig.turn(hand);
    rig.aim(arm, fore, joint.clone().sub(shoulder).normalize());
    rig.aim(fore, hand, end.sub(rig.place(fore)).normalize());
    // The palm under it: worked out from where the fingers start.
    const now = rig.place(hand),
      along = rig.place(finger).sub(now).normalize(),
      across = rig.place(index).sub(rig.place(little)).normalize(),
      palm = new THREE.Vector3().crossVectors(along, across).normalize(),
      facing = new THREE.Vector3()
        .addScaledVector(UP, 0.66)
        .addScaledVector(ahead, -0.75)
        .normalize(),
      reach = new THREE.Vector3()
        .addScaledVector(left, -0.86)
        .addScaledVector(ahead, 0.5)
        .addScaledVector(facing, 0),
      basis = (y, x) => {
        const yy = y.clone().normalize(),
          xx = x.clone().addScaledVector(yy, -x.dot(yy)).normalize();
        return new THREE.Matrix4().makeBasis(xx, yy, new THREE.Vector3().crossVectors(xx, yy));
      },
      flat = new THREE.Quaternion()
        .setFromRotationMatrix(basis(facing, reach))
        .multiply(new THREE.Quaternion().setFromRotationMatrix(basis(palm, along)).invert())
        .multiply(rig.turn(hand));
    hand.quaternion.copy(rig.turn(hand.parent).invert().multiply(hung.slerp(flat, up)));
    hand.updateMatrixWorld(true);
    // And the tablet flat on it, its long side straight across them.
    const turn = rig.turn(hand),
      scale = hand.getWorldScale(new THREE.Vector3()).y,
      lies = new THREE.Quaternion().setFromRotationMatrix(basis(facing, left.clone().negate())),
      middle = rig
        .place(hand)
        .addScaledVector(left, -0.13 * size)
        .addScaledVector(ahead, 0.05 * size)
        .addScaledVector(facing, 0.035 * size),
      back = turn.clone().invert(),
      ease = up * up * (3 - 2 * up);
    tablet.quaternion.slerp(back.clone().multiply(lies), ease);
    tablet.position.lerp(
      middle.clone().sub(rig.place(hand)).applyQuaternion(back).divideScalar(scale),
      ease,
    );
    return up > 0.5 ? middle.toArray() : null;
  }
  // Turns the head, and the neck a little, to what they are looking at.
  gaze(person, state, me, dt, left) {
    const head = this.rig.bone(person, 'Head'),
      neck = this.rig.bone(person, 'Neck');
    if (!head || !neck) return;
    let yaw = 0,
      pitch = 0;
    if (state.look) {
      const from = this.rig.place(head),
        dx = state.look[0] - from.x,
        dy = state.look[1] - from.y,
        dz = state.look[2] - from.z,
        turn = nearest(Math.atan2(dz, dx) - state.angle);
      // Nobody looks at what is behind them.
      if (Math.abs(turn) < 1.9) {
        yaw = clamp(turn, -1.05, 1.05);
        pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.62, 0.4);
      }
    }
    if (dt > 0) {
      spring(me.gaze[0], yaw, dt, 6, 1);
      spring(me.gaze[1], pitch, dt, 6, 1);
    }
    const [y, p] = me.gaze.map((g) => g.x);
    if (Math.abs(y) + Math.abs(p) < 0.004) return;
    for (const [bone, share] of [
      [neck, 0.4],
      [head, 0.6],
    ])
      this.turnBy(
        bone,
        new THREE.Quaternion()
          .setFromAxisAngle(UP, -y * share)
          .multiply(new THREE.Quaternion().setFromAxisAngle(left, -p * share)),
      );
  }
  // What they carry hangs from the hand, and what they wear rides on them.
  gear(person, me, dt) {
    const { rig } = this;
    if (person.carry) {
      const box = person.carry,
        hand = box.parent,
        scale = hand.getWorldScale(new THREE.Vector3()).y,
        grip = rig.place(hand),
        turn = rig.turn(hand),
        // The handle is in the fist, a little below the wrist.
        fist = new THREE.Vector3(0, 0.085, 0.015).applyQuaternion(turn).add(grip);
      me.swing ??= new Swing(0.2);
      const way = vec(me.swing.hang(fist.toArray(), dt)),
        // Its long side stays along the way they face.
        along = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.turn(person.root)),
        up = way.clone().negate(),
        side = new THREE.Vector3().crossVectors(up, along).normalize(),
        front = new THREE.Vector3().crossVectors(side, up),
        upright = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(front, up, side.clone().negate()),
        ),
        back = turn.clone().invert();
      box.quaternion.copy(back).multiply(upright);
      box.position.copy(fist).sub(grip).applyQuaternion(back).divideScalar(scale);
    }
    for (const thing of (person.riders ??= this.riders(person))) {
      const { object, rest } = thing,
        scale = object.parent.getWorldScale(new THREE.Vector3()).y,
        y = rig.place(object.parent).y,
        off = thing.bounce.ride(y, dt);
      object.position.copy(rest);
      object.position.y += off / scale;
    }
  }
  riders(person) {
    const found = [];
    person.root.traverse((o) => {
      if (o.userData.rides)
        found.push({
          object: o,
          rest: o.position.clone(),
          bounce: new Bounce(o.userData.rides),
        });
    });
    return found;
  }
}

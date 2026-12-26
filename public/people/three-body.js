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
// front of them: three-hands.js) and reads (and they are looking at it).

const UP = new THREE.Vector3(0, 1, 0),
  ACROSS = new THREE.Vector3(1, 0, 0),
  // How far someone with a toolbox leans over to the other side (radians).
  LADEN = 0.035;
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
        looks: { x: 0, v: 0 },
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
    if (person.carry) {
      // They lean a little away from the weight.
      const away = new THREE.Quaternion().setFromAxisAngle(ahead, -LADEN);
      this.turnBy(rig.bone(person, 'Spine'), away);
      this.turnBy(rig.bone(person, 'Neck'), away.invert());
    }
    const tablet = rig.hands.apply(person, state, { dt, speed: now.speed, arms: now.arms });
    // What they look at: their tablet while they read it.
    person.looksAt = tablet && state.reads ? tablet : state.look;
    this.gaze(person, { ...state, look: person.looksAt }, me, dt);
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
  // Turns the head to what they are looking at, and the neck half as far.
  gaze(person, state, me, dt) {
    const { rig } = this,
      head = rig.bone(person, 'Head'),
      neck = rig.bone(person, 'Neck');
    if (!head || !neck) return;
    let wanted = 0;
    if (state.look) {
      const from = rig.place(head),
        dx = state.look[0] - from.x,
        // From between the eyes, a little above where the head turns.
        dy = state.look[1] - from.y - 0.08,
        dz = state.look[2] - from.z,
        turn = nearest(Math.atan2(dz, dx) - state.angle);
      // Nobody looks at what is behind them.
      if (Math.abs(turn) < 1.9) {
        wanted = 1;
        // The eyes do the rest of the way up or down.
        const to = [
          clamp(turn, -1.05, 1.05),
          clamp(Math.atan2(dy, Math.hypot(dx, dz)) * 0.72, -0.6, 0.35),
        ];
        // From straight ahead, not from what they looked at a while ago.
        if (me.looks.x < 0.02) me.gaze.forEach((g) => Object.assign(g, { x: 0, v: 0 }));
        if (dt > 0) me.gaze.forEach((g, i) => spring(g, to[i], dt, 6, 1));
      }
    }
    if (dt > 0) spring(me.looks, wanted, dt, 6, 1);
    const much = clamp(me.looks.x, 0, 1);
    if (much < 0.004) return;
    const [yaw, pitch] = me.gaze.map((g) => g.x * much),
      now = rig.turn(head),
      facing = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - state.angle),
      // How the clip moves the head about: less of it while they look at something.
      stirs = facing
        .clone()
        .invert()
        .multiply(now)
        .slerp(new THREE.Quaternion(), 0.5 * much),
      to = new THREE.Quaternion()
        .setFromAxisAngle(UP, Math.PI / 2 - state.angle - yaw)
        .multiply(new THREE.Quaternion().setFromAxisAngle(ACROSS, -pitch))
        .multiply(stirs),
      half = new THREE.Quaternion().slerp(to.clone().multiply(now.invert()), 0.5);
    this.turnBy(neck, half);
    head.quaternion.copy(rig.turn(neck).invert().multiply(to));
    head.updateMatrixWorld(true);
  }
  // What they carry hangs from the hand, and what they wear rides on them.
  gear(person, me, dt) {
    const { rig } = this;
    if (person.carry) this.box(person, me, dt);
    for (const thing of (person.riders ??= this.riders(person))) {
      const { object, rest } = thing,
        scale = object.parent.getWorldScale(new THREE.Vector3()).y,
        y = rig.place(object.parent).y,
        off = thing.bounce.ride(y, dt);
      object.position.copy(rest);
      object.position.y += off / scale;
    }
  }
  // The toolbox hangs from the fist by its handle, its long side the way they face. It sways, but the
  // grip keeps it from tipping far. (me: their body, or null to have it hang still.)
  box(person, me, dt) {
    const { rig } = this,
      box = person.carry,
      hand = box.parent,
      turn = rig.turn(hand),
      fist = rig.hands.fist(person, 'Right'),
      way = new THREE.Vector3(0, -1, 0),
      facing = rig.turn(person.root),
      along = new THREE.Vector3(0, 0, 1).applyQuaternion(facing);
    if (me) {
      const at = rig
        .place(hand)
        .add(
          fist
            .clone()
            .multiplyScalar(hand.getWorldScale(new THREE.Vector3()).y)
            .applyQuaternion(turn),
        );
      me.swing ??= new Swing(0.24, { drag: 4.5, widest: 0.5 });
      const swung = vec(me.swing.hang(at.toArray(), dt)),
        ahead = swung.dot(along);
      way.copy(swung).addScaledVector(along, -ahead * 0.72);
      way.y = Math.min(way.y, -0.2);
      way.normalize();
    }
    const up = way.negate(),
      side = new THREE.Vector3().crossVectors(up, along).normalize(),
      front = new THREE.Vector3().crossVectors(side, up);
    box.quaternion
      .copy(turn.invert())
      .multiply(
        new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(front, up, side.negate()),
        ),
      );
    box.position.copy(fist);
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

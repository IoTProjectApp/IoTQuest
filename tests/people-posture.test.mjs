// How people hold themselves, measured on their real skeletons in the real movements: heads level,
// arms that hang and swing at their sides, and a technician who has hold of what they carry.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.min.js';
import { ThreeCharacters } from '../public/people/three-characters.js';
import { BodyPhysics } from '../public/people/three-body.js';
import { Hands } from '../public/people/three-hands.js';
import { technicianLook, TECHNICIAN_LOOKS } from '../public/people/character-outfits.js';
import { personGlb, personJson } from './people-files.mjs';

const degrees = THREE.MathUtils.radToDeg,
  mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// ---- Skeletons and movements, without a browser --------------------------------------------------
const moves = personJson('animations'),
  data = Buffer.from(personGlb('animations')),
  binary = 20 + data.readUInt32LE(12) + 8;
function numbers(index) {
  const { bufferView, byteOffset = 0, count, type } = moves.accessors[index],
    view = moves.bufferViews[bufferView],
    at = data.byteOffset + binary + (view.byteOffset || 0) + byteOffset,
    size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
  return new Float32Array(data.buffer.slice(at, at + count * size * 4));
}
function movement(name) {
  const { channels, samplers } = moves.animations.find((a) => a.name === name);
  return new THREE.AnimationClip(
    name,
    -1,
    channels.map(({ sampler, target }) => {
      const Track =
        target.path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
      return new Track(
        `${moves.nodes[target.node].name}.${target.path === 'rotation' ? 'quaternion' : 'position'}`,
        numbers(samplers[sampler].input),
        numbers(samplers[sampler].output),
      );
    }),
  );
}
// Someone's bones, as three-characters.js has them (facing +z, at an angle of 90°).
function skeleton(model) {
  const { nodes, scenes } = personJson(model),
    make = (i) => {
      const { name = '', translation, rotation, scale, children = [] } = nodes[i],
        o = name.startsWith('mixamorig') ? new THREE.Bone() : new THREE.Group();
      o.name = name;
      if (translation) o.position.fromArray(translation);
      if (rotation) o.quaternion.fromArray(rotation);
      if (scale) o.scale.fromArray(scale);
      for (const child of children) o.add(make(child));
      return o;
    },
    rig = Object.create(ThreeCharacters.prototype),
    root = make(scenes[0].nodes[0]),
    rest = new Map();
  rig.parent = new THREE.Group();
  rig.parent.add(root);
  root.traverse((o) => o.isBone && rest.set(o.name, o.quaternion.clone()));
  rig.hands = new Hands(rig);
  rig.physics = new BodyPhysics(rig);
  const person = { root, rest, mixer: new THREE.AnimationMixer(root) },
    bone = (name) => rig.bone(person, name);
  return {
    rig,
    person,
    bone,
    bones() {
      const all = [];
      root.traverse((o) => o.isBone && all.push(o));
      return all;
    },
    place: (name) => rig.place(bone(name)),
    way: (name, axis) => new THREE.Vector3(...axis).applyQuaternion(rig.turn(bone(name))),
    // Calls `each` at so many moments of a movement.
    through(name, each, n = 24) {
      const clip = movement(name),
        action = person.mixer.clipAction(clip).play();
      for (let i = 0; i < n; i++) {
        action.time = (clip.duration * i) / n;
        person.mixer.update(0);
        root.updateMatrixWorld(true);
        each(i);
      }
      person.mixer.stopAllAction();
    },
  };
}
const elbow = (at, side) => {
  const [a, b, c] = ['Arm', 'ForeArm', 'Hand'].map((part) => at.place(side + part));
  return degrees(b.clone().sub(a).angleTo(c.sub(b)));
};

// ---- Heads and arms --------------------------------------------------------------------------------
const STANDING = ['Idle', 'IdleLook', 'IdleShift', 'IdleArms', 'Waiting', 'Listening'],
  TALKING = ['Talking', 'TalkingAsk'],
  WALKS = ['Walking', 'WalkingEasy', 'FemaleWalk', 'FemaleWalkEasy'];

test('heads are level and look ahead, on necks that rise from the shoulders', () => {
  const at = skeleton('Adam');
  for (const name of [...STANDING, ...TALKING, ...WALKS, 'Jogging', 'SittingIdle']) {
    const up = [],
      over = [],
      aside = [],
      neck = [];
    at.through(name, () => {
      const ahead = at.way('Head', [0, 0, 1]);
      up.push(degrees(Math.asin(ahead.y)));
      aside.push(degrees(Math.atan2(ahead.x, ahead.z)));
      over.push(degrees(Math.asin(at.way('Head', [1, 0, 0]).y)));
      const line = at.place('Head').sub(at.place('Neck'));
      neck.push(degrees(Math.atan2(line.x, line.y)));
    });
    assert.ok(Math.abs(mean(up)) < 9, `${name}: looks ${mean(up)}° up`);
    assert.ok(Math.abs(mean(over)) < 4, `${name}: head ${mean(over)}° to one side`);
    assert.ok(Math.abs(mean(aside)) < 14, `${name}: turned ${mean(aside)}°`);
    assert.ok(Math.max(...over.map(Math.abs)) < 14, `${name}: head tips over`);
    assert.ok(Math.abs(mean(neck)) < 5, `${name}: neck ${mean(neck)}° to one side`);
  }
});

test('arms hang beside the body with the palms to it, and swing past it in a walk', () => {
  const at = skeleton('Sophie'),
    ahead = (side) => at.place(side + 'Hand').z - at.place(side + 'UpLeg').z;
  for (const name of ['Idle', 'IdleLook', 'IdleShift', 'Listening'])
    for (const side of ['Left', 'Right']) {
      const bent = [],
        front = [],
        palm = [];
      at.through(name, () => {
        bent.push(elbow(at, side));
        front.push(ahead(side));
        palm.push(at.way(side + 'Hand', [0, 0, 1]).x * (side === 'Left' ? -1 : 1));
      });
      assert.ok(mean(bent) < 22, `${name}, ${side}: elbow bent ${mean(bent)}°`);
      assert.ok(mean(front) < 0.14, `${name}, ${side}: hand ${mean(front)} m ahead`);
      assert.ok(mean(palm) > 0.75, `${name}, ${side}: palm turned away (${mean(palm)})`);
    }
  for (const name of WALKS)
    for (const side of ['Left', 'Right']) {
      const front = [];
      at.through(name, () => front.push(ahead(side)));
      const [back, fore] = [Math.min(...front), Math.max(...front)];
      assert.ok(back < 0.03, `${name}, ${side}: never swings back (${back})`);
      assert.ok(fore > 0.14 && fore < 0.4, `${name}, ${side}: swings to ${fore}`);
    }
});

test('someone talking stays turned to the one they talk to', () => {
  const at = skeleton('Adam');
  for (const name of TALKING)
    at.through(name, () => {
      const chest = at.way('Spine2', [0, 0, 1]);
      assert.ok(Math.abs(degrees(Math.atan2(chest.x, chest.z))) < 50, name);
    });
});

// ---- The technician's hands ------------------------------------------------------------------------
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
// Each technician, with a box and (those who have one) a tablet, facing +z.
function technicians() {
  return TECHNICIAN_LOOKS.map((chosen) => {
    const look = technicianLook(chosen),
      at = skeleton(look.model),
      scale = at.bone('RightHand').getWorldScale(new THREE.Vector3()).y,
      thing = (hand, name) => {
        const o = new THREE.Group();
        o.name = name;
        o.scale.setScalar(1 / scale);
        at.bone(hand).add(o);
        return o;
      };
    at.person.carry = thing('RightHand', 'box');
    if (look.outfit.tablet) thing('LeftHand', 'tablet');
    return { at, scale, tablet: !!look.outfit.tablet, name: look.model };
  });
}
const state = { angle: Math.PI / 2, x: 0, y: 0, z: 0 };

test('the toolbox hangs from a closed fist on a straight arm, clear of the leg', () => {
  for (const { at, name } of technicians())
    for (const clip of ['Idle', 'Walking', 'Jogging']) {
      const { rig, person } = at,
        hands = [];
      at.through(clip, () => {
        rig.hands.apply(person, state, { speed: clip === 'Jogging' ? 4 : 1.2 });
        rig.physics.box(person, null);
        person.root.updateMatrixWorld(true);
        const hand = at.place('RightHand');
        assert.ok(elbow(at, 'Right') < 24, `${name}, ${clip}: the arm is straight`);
        assert.ok(at.place('RightUpLeg').x - hand.x > 0.1, `${name}, ${clip}: beside the leg`);
        hands.push(hand.z - at.place('RightArm').z);
        // The handle runs through the fist, and the box hangs below it, the right way up.
        const box = rig.place(person.carry);
        for (const finger of FINGERS) {
          const tip = at.place(`RightHand${finger}4`);
          assert.ok(tip.distanceTo(box) < 0.06, `${name}: the ${finger} is round the handle`);
          assert.ok(tip.x > at.place(`RightHand${finger}2`).x, 'and closed towards the palm');
        }
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.turn(person.carry));
        assert.ok(up.y > 0.99);
      });
      assert.ok(Math.max(...hands) - Math.min(...hands) < 0.26, `${name}, ${clip}: hardly swings`);
    }
});

test('the tablet lies flat on the fingers with the thumb over its edge, up to read or down', () => {
  let some = 0;
  for (const { at, scale, tablet, name } of technicians()) {
    const { rig, person } = at;
    at.through('Idle', () => {}, 1);
    for (const holds of [true, false]) {
      const seen = rig.hands.apply(person, { ...state, holds });
      assert.equal(!!seen, tablet && holds, name + ': there is something to look at');
      if (!tablet) continue;
      some++;
      person.root.updateMatrixWorld(true);
      const thing = person.tablet,
        // In the tablet's own space, in metres: y out of the screen.
        on = (bone) => thing.worldToLocal(at.bone(bone).getWorldPosition(new THREE.Vector3()));
      for (const finger of FINGERS)
        for (const joint of [2, 3, 4]) {
          const p = on(`LeftHand${finger}${joint}`);
          assert.ok(p.y < -0.006, `${name}: the ${finger} is behind it (${p.y})`);
          assert.ok(p.y > -0.045, `${name}: and against it (${p.y})`);
        }
      const thumb = on('LeftHandThumb4');
      assert.ok(thumb.y > 0.006, `${name}: the thumb is in front (${thumb.y})`);
      assert.ok(Math.abs(thumb.x) < 0.135 && Math.abs(thumb.z) < 0.095, name + ': on it');
      const middle = rig.place(thing),
        chest = at.place('Spine2'),
        screen = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.turn(thing));
      if (holds) {
        assert.ok(middle.y > chest.y - 0.2 && middle.y < at.place('Neck').y, name);
        assert.ok(middle.z - chest.z > 0.2 && Math.abs(middle.x) < 0.15, name + ': in front');
        // The screen is turned to their eyes.
        const eyes = at.place('Head').sub(middle).normalize();
        assert.ok(screen.dot(eyes) > 0.8, `${name}: ${screen.dot(eyes)}`);
      } else {
        assert.ok(middle.y < at.place('Hips').y, name + ': down');
        assert.ok(elbow(at, 'Left') < 30, name + ': on a hanging arm');
      }
    }
    assert.ok(scale > 0);
  }
  assert.ok(some >= 4, 'technicians with tablets');
});

test('reading brings the head down level to the tablet, and looking away lifts it again', () => {
  const [{ at }] = technicians(),
    { rig, person } = at,
    ground = () => 0,
    look = (more, seconds) => {
      let ahead, side;
      at.through(
        'Idle',
        () => {
          const before = new Map([...at.bones()].map((bone) => [bone, bone.quaternion.clone()])),
            hips = at.bone('Hips').position.clone();
          rig.physics.apply(person, { ...state, ...more }, { dt: 1 / 60, ground });
          person.root.updateMatrixWorld(true);
          [ahead, side] = [at.way('Head', [0, 0, 1]), at.way('Head', [1, 0, 0])];
          // (three-characters.js puts the clip's pose back before the next frame.)
          for (const [bone, turn] of before) bone.quaternion.copy(turn);
          at.bone('Hips').position.copy(hips);
        },
        seconds * 60,
      );
      return { down: -degrees(Math.asin(ahead.y)), over: Math.abs(degrees(Math.asin(side.y))) };
    };
  const reading = look({ holds: true, reads: true }, 2);
  assert.ok(reading.down > 12 && reading.down < 45, `down ${reading.down}°`);
  assert.ok(reading.over < 8, `not over to one side: ${reading.over}°`);
  const after = look({ holds: false }, 2);
  assert.ok(after.down < 8, `up again: ${after.down}°`);
});

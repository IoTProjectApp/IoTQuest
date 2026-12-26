import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gait, gaitTime, JOG_AT } from '../public/people/gait.js';
import {
  Life,
  Turns,
  STANDING,
  chatting,
  standing,
  timeToSay,
} from '../public/people/liveliness.js';
import { Company, faceOf } from '../public/people/company.js';
import { BUILT_IN_CLIPS, CLIPS } from '../public/people/character-clips.js';
import { Feet } from '../public/people/body-motion.js';
import { runTo } from '../public/world/figures.js';
import { BUILT_IN_MODELS, HIPS_HEIGHT, MODEL_LEGS } from '../public/people/character-models.js';
import { MODEL_PIECES } from '../public/people/character-wardrobe.js';
import { personJson } from './people-files.mjs';

const FRAME = 1 / 60;

// ---- Walking ---------------------------------------------------------------------------------
const WALK = { walk: 'Walking', run: 'Jogging' };
// Someone going at a steady speed for a while.
function going(speed, options = WALK, seconds = 4) {
  const gait = new Gait();
  let now;
  for (let t = 0; t < seconds; t += FRAME) now = gait.update(speed * FRAME, FRAME, options);
  return { gait, now };
}

test('people stand when they stop, walk, and break into a jog when they hurry', () => {
  assert.equal(going(0).now.pace, 0);
  const walking = going(1.2).now;
  assert.equal(walking.pace, 1);
  assert.deepEqual(
    walking.clips.map((c) => c.name),
    ['Walking'],
  );
  const running = going(JOG_AT + 1).now;
  assert.deepEqual(
    running.clips.map((c) => c.name),
    ['Jogging'],
  );
  const between = going(2.1).now;
  assert.equal(between.clips.length, 2);
  assert.ok(Math.abs(between.clips.reduce((sum, c) => sum + c.weight, 0) - 1) < 1e-9);
  // Someone with no running clip only walks faster.
  assert.deepEqual(
    going(3, { walk: 'Walking' }).now.clips.map((c) => c.name),
    ['Walking'],
  );
});

test('steps are longer and quicker the faster people go, and longer on longer legs', () => {
  const steps = (speed, legs = 1) => {
    const { gait, now } = going(speed, { ...WALK, legs }, 10);
    return { length: (speed * 10) / gait.strides, reach: now.reach };
  };
  assert.ok(steps(0.7).length < steps(1.1).length && steps(1.1).length < steps(1.5).length);
  assert.ok(steps(0.7).reach < 1 && steps(1.7).reach > 1);
  // Quicker as well as longer: the length does not make up all of it.
  assert.ok(steps(1.4).length / steps(0.7).length < 1.7);
  assert.ok(steps(1.1, 1.13).length > steps(1.1, 0.88).length * 1.08);
  // The ground covered is what the clip's stride covers, drawn out by `reach`.
  const { stride, strides } = CLIPS.Walking,
    { length, reach } = steps(1.1);
  assert.ok(Math.abs(length - (stride / strides) * reach) < 0.08, `${length} at ${reach}`);
});

test('a walk and a run keep in step, and one foot is always down in a walk', () => {
  for (const name of ['Walking', 'WalkingEasy', 'FemaleWalk', 'FemaleWalkEasy', 'Jogging']) {
    const { duration, strides = 1 } = CLIPS[name],
      time = gaitTime(name, 0.25),
      on = (gaitTime(name, 1.25) - time) / (duration / strides);
    assert.ok(time >= 0 && time < duration, name);
    // One stride on, it is one stride further into the clip, or round at its start again.
    assert.ok(Math.abs((on - 1) / strides - Math.round((on - 1) / strides)) < 1e-6, name);
  }
  const count = (speed) => {
    const gait = new Gait(),
      seen = { none: 0, one: 0, both: 0 };
    for (let i = 0; i < 600; i++) {
      const { planted } = gait.update(speed * FRAME, FRAME, WALK);
      if (i > 120) seen[['none', 'one', 'both'][planted.filter(Boolean).length]]++;
    }
    return seen;
  };
  // (A little both-up is the heel striking and the toes pushing off.)
  assert.ok(count(1.2).none < count(1.2).one * 0.15);
  // A run has both feet off the ground part of the time.
  assert.ok(count(3.4).none > count(3.4).one * 0.4);
});

test('a foot that is down stays where it is until it is lifted, even on a turn', () => {
  const feet = new Feet(),
    toe = (x, angle, side) => ({
      x: x + Math.sin(angle) * 0.1 * side,
      z: -Math.cos(angle) * 0.1 * side,
    });
  const at = [];
  let angle = 0;
  for (let i = 0; i < 30; i++) {
    // The animation has the foot drift by 8 cm and turn by a third of a radian under the body.
    const x = i * (0.08 / 30);
    angle = i * 0.011;
    const toes = [toe(x, angle, 1), toe(x, angle, -1)],
      heels = toes.map((t) => ({
        x: t.x - Math.cos(angle) * 0.13,
        z: t.z - Math.sin(angle) * 0.13,
      })),
      [left] = feet.update(heels, angle, true, FRAME, { toes, planted: [true, false] });
    // Where the toes really are: the heel moved, and the foot turned about it.
    const by = angle + left.turn;
    at.push([
      heels[0].x + left.dx + Math.cos(by) * 0.13,
      heels[0].z + left.dz + Math.sin(by) * 0.13,
      by,
    ]);
  }
  for (const [x, z, by] of at) {
    assert.ok(Math.hypot(x - at[0][0], z - at[0][1]) < 1e-6);
    assert.ok(Math.abs(by - at[0][2]) < 1e-6);
  }
  // Lifted, it goes back to the animation within a few frames rather than at once.
  const free = { toes: [toe(0.08, angle, 1), toe(0.08, angle, -1)], planted: [false, false] },
    heel = [toe(-0.05, angle, 1), toe(-0.05, angle, -1)];
  const first = feet.update(heel, angle, true, FRAME, free)[0];
  assert.ok(Math.hypot(first.dx, first.dz) > 0.02);
  let last;
  for (let i = 0; i < 30; i++) last = feet.update(heel, angle, true, FRAME, free)[0];
  assert.ok(Math.hypot(last.dx, last.dz) < 0.002);
  // And a leg is never stretched after a foot that was left behind.
  const far = feet.update([{ x: 0, z: 0 }], 0, true, FRAME, {
    toes: [{ x: 0.13, z: 0 }],
    planted: [true],
  });
  assert.ok(far);
  const gone = feet.update([{ x: 1, z: 0 }], 0, true, FRAME, {
    toes: [{ x: 1.13, z: 0 }],
    planted: [true],
  })[0];
  assert.ok(Math.hypot(gone.dx, gone.dz) < 0.2);
});

test('players gather speed, curve round and stop where they mean to', () => {
  const p = { px: 0, pz: 0, facing: Math.PI / 2 },
    speeds = [];
  let turned = 0;
  for (let i = 0; i < 360; i++) {
    const was = p.facing;
    speeds.push(runTo(p, 8, 0, FRAME, { top: 5 }));
    turned = Math.max(turned, Math.abs(p.facing - was));
  }
  assert.ok(speeds[0] < 0.2, 'no one sets off at a run');
  assert.ok(Math.max(...speeds) > 3.5 && Math.max(...speeds) <= 5);
  for (let i = 1; i < speeds.length; i++)
    assert.ok(Math.abs(speeds[i] - speeds[i - 1]) < 0.13, `a jolt at ${i}`);
  assert.ok(turned < 0.3, 'no spinning on the spot');
  assert.ok(Math.hypot(p.px - 8, p.pz) < 0.25 && speeds.at(-1) < 0.05);
  // Time standing still moves nobody.
  const before = { ...p };
  runTo(p, 0, 0, 0);
  assert.equal(p.px, before.px);
});

// ---- Standing, talking and faces ----------------------------------------------------------------
test('people do not all stand the same way, nor any of them the same way for long', () => {
  const seen = new Set(),
    kinds = Object.keys(STANDING);
  assert.deepEqual(kinds, ['easy', 'waiting', 'laden']);
  for (const kind of kinds)
    for (const name of STANDING[kind]) assert.ok(CLIPS[name]?.duration > 0, name);
  for (let t = 0; t < 90; t += 0.5) {
    const now = standing('Maya', t);
    assert.ok(now.time >= 0 && now.time <= CLIPS[now.name].duration);
    seen.add(now.name);
  }
  assert.ok(seen.size >= 3);
  const together = new Set(
    ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => JSON.stringify(standing(k, 20))),
  );
  assert.ok(together.size >= 7);
  assert.deepEqual(standing('Maya', 12), standing('Maya', 12));
});

test('in a chat one speaks at a time, for as long as the words take', () => {
  assert.ok(timeToSay('Hello') < 2);
  assert.ok(timeToSay('word '.repeat(20)) > 6 && timeToSay('word '.repeat(900)) <= 14);
  const turns = new Turns();
  assert.equal(turns.speaking(0), null);
  turns.say('npc', 'Good morning, how can I help you today?', 10);
  turns.say('player', 'I have come about the lamp.', 10);
  const order = [];
  for (let t = 10; t < 30; t += 0.1) {
    const who = turns.speaking(t);
    if (who !== order.at(-1)) order.push(who);
  }
  assert.deepEqual(order, ['npc', null, 'player', null]);
  // Two passers-by take turns too, with pauses.
  const said = new Set();
  for (let t = 0; t < 120; t += 0.25) said.add(chatting('a|b', t));
  assert.deepEqual([...said].map(String).sort(), ['0', '1', 'null']);
});

test('faces blink every few seconds, and lips move only while speaking', () => {
  const life = new Life('Maya'),
    lips = ['aa', 'ee', 'oh', 'oo', 'mm', 'ff'];
  let blinks = 0,
    closed = false,
    moved = 0;
  for (let t = 0; t < 60; t += FRAME) {
    const { face, eyes, breath } = life.update({}, FRAME);
    if (face.blink > 0.9 && !closed) blinks++;
    closed = face.blink > (closed ? 0.4 : 0.9);
    moved = Math.max(moved, ...lips.map((l) => face[l]));
    for (const v of Object.values(face)) assert.ok(v >= 0 && v <= 1);
    assert.ok(Math.abs(eyes[0]) <= 0.62 && Math.abs(eyes[1]) <= 0.42 && Math.abs(breath) <= 1);
  }
  assert.ok(blinks >= 10 && blinks <= 30, blinks + ' blinks a minute');
  assert.equal(moved, 0);
  let open = 0,
    shut = 0;
  for (let t = 0; t < 12; t += FRAME) {
    const { face } = life.update({ speaking: true }, FRAME);
    if (Math.max(...lips.map((l) => face[l])) > 0.3) open++;
    else shut++;
  }
  assert.ok(open > 200 && shut > 60, 'words, with breaths between them');
  let smile;
  for (let t = 0; t < 2; t += FRAME) smile = life.update({ warm: 1 }, FRAME).face.smile;
  assert.ok(smile > 0.6);
});

const someone = (key, x, extra = {}) => ({
  key,
  x,
  y: 0,
  z: 0,
  angle: Math.PI / 2,
  settled: true,
  clips: [{ name: 'Idle', time: 0, weight: 1 }],
  ...extra,
});

test('people standing together talk to each other, one at a time, and turn to face', () => {
  const company = new Company();
  let speaking = 0,
    pair;
  for (let t = 0; t < 30; t += FRAME) {
    pair = [someone('a', 0), someone('b', 1.2), someone('far', 9), someone('player', 4)];
    company.gather(pair, t, FRAME);
    const talking = pair.filter((c) => c.mood?.speaking);
    assert.ok(talking.length <= 1);
    speaking += talking.length;
  }
  const [a, b, far, player] = pair;
  assert.ok(speaking > 600);
  assert.equal(a.company, 'b');
  assert.equal(b.company, 'a');
  assert.deepEqual(a.look, faceOf(b));
  // a stands to the west of b: each has turned towards the other.
  assert.ok(a.angle < Math.PI / 2 - 0.8 && b.angle > Math.PI / 2 + 0.8);
  for (const alone of [far, player]) {
    assert.equal(alone.company, undefined);
    assert.equal(alone.angle, Math.PI / 2);
  }
  // Someone walking past, a child beside a grown-up, or a resident in a chat is left alone.
  for (const extra of [{ settled: false }, { child: true }]) {
    const two = [someone('a', 0), someone('b', 1.2, extra)];
    new Company().gather(two, 3, FRAME);
    assert.ok(two.every((c) => !c.company));
  }
  const busy = [someone('a', 0), someone('b', 1.2)];
  new Company().gather(busy, 3, FRAME, 'a');
  assert.ok(busy.every((c) => !c.company));
});

test('how a quest went shows in a face for a while', () => {
  const company = new Company();
  assert.deepEqual(company.mood('Maya', 0), {});
  company.feel('Maya', 'thanks', 10);
  assert.equal(company.mood('Maya', 12).warm, 1);
  assert.deepEqual(company.mood('Maya', 60), {});
  company.feel('Maya', 'fail', 70);
  assert.ok(company.mood('Maya', 71).worried > 0.5);
  company.feel('Maya', 'nothing of the kind', 71);
  assert.ok(company.mood('Maya', 71).worried > 0.5);
});

// ---- The files ------------------------------------------------------------------------------------
test('every person is the game’s own: made by its builder, with a face that moves', () => {
  for (const name of BUILT_IN_MODELS)
    for (const file of [name, name + '-low']) {
      const model = personJson(file),
        bones = new Set(model.skins[0].joints.map((j) => model.nodes[j].name));
      assert.equal(model.asset.generator, 'IoT Quest scripts/people', file);
      for (const bone of ['Hips', 'Spine2', 'Head', 'LeftEye', 'RightEye', 'LeftToeBase'])
        assert.ok(bones.has('mixamorig' + bone), `${file} has no ${bone}`);
      // The clothes others can borrow are the ones there are.
      const pieces = model.meshes.map((m) => m.name);
      for (const piece of MODEL_PIECES[name])
        assert.ok(pieces.includes(piece), `${file} has no ${piece}`);
      if (file === name) {
        const shapes = new Set(model.meshes.flatMap((m) => m.extras?.targetNames || []));
        for (const shape of ['blink', 'smile', 'browUp', 'browDown', 'aa', 'ee', 'oh', 'mm'])
          assert.ok(shapes.has(shape), `${file} cannot do ${shape}`);
      }
      // A patch of clear skin, for limbs that clothes had hidden.
      const skin = model.materials.find((m) => m.name === 'Body').extras.skin;
      assert.equal(skin.length, 3);
      assert.ok(
        skin.every((v) => v > 0 && v < 1),
        file,
      );
    }
});

test('each person’s legs are as long as their steps are worked out with', () => {
  const { hips } = JSON.parse(readFileSync('public/models/people/animations.json', 'utf8'));
  assert.ok(Math.abs(hips - HIPS_HEIGHT) < 0.001);
  for (const name of BUILT_IN_MODELS) {
    const model = personJson(name),
      at = model.nodes.find((n) => n.name === 'mixamorigHips').translation[1] / 100;
    assert.ok(Math.abs(at / hips - MODEL_LEGS[name]) < 0.015, `${name}: ${at / hips}`);
  }
});

test('the movements are the game’s own, all there, and as long as they are said to be', () => {
  const file = personJson('animations'),
    { clips } = JSON.parse(readFileSync('public/models/people/animations.json', 'utf8'));
  assert.equal(file.asset.generator, 'IoT Quest scripts/people');
  assert.deepEqual(file.animations.map((a) => a.name).sort(), Object.keys(BUILT_IN_CLIPS).sort());
  for (const [name, clip] of Object.entries(BUILT_IN_CLIPS)) {
    const real = clips[name];
    assert.ok(real, name);
    assert.equal(clip.duration, real.duration, name);
    assert.equal(clip.stride, real.stride, name);
    assert.equal(clip.strides ?? 1, real.strides ?? 1, name);
    assert.equal(clip.phase, real.phase, name);
    assert.deepEqual(clip.start, real.start, name);
    assert.deepEqual(clip.end, real.end, name);
  }
});

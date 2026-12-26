import { animalFrame, BONES, dice } from './animal-shapes.js';

// How the detailed renderer's animals move (see animal-herd.js). Each reads where the game has put
// the animal and works out the rest: feet that stay where they are set down, knees that bend to
// reach them, heads that go down to graze and come up to look round, tails, ears and breath.
// Nothing here needs a browser, so it can be tested in Node.
//
// Angles are in radians. In an animal's own frame +x is forward and +y up, so turning about z tips
// it nose up, about y turns it to its left, and about x rolls it.

const { abs, acos, atan2, cos, exp, floor, hypot, max, min, PI, sin } = Math;
const TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const part = (v) => v - floor(v);
// A number from 0 to 1 that is always the same for the same two.
const pick = (a, b) => part(sin(a * 127.1 + b * 311.7) * 43758.5453);
// Quick up, slower down: 0 to 1 to 0 as t goes from 0 to 1.
const flick = (t) => (t <= 0 || t >= 1 ? 0 : t < 0.25 ? ease(t / 0.25) : ease((1 - t) / 0.75));

// gait: how it gets about. stride: metres covered by one round of its legs at an easy pace, for
// `pace` metres a second. lift: how high it picks its feet up. feeds: the share of its time at rest
// with its head down. muzzle: the end of its nose, which reaches the ground.
// bow: how far the whole body tips to help it get there. breath: breaths a second.
const HABITS = {
  cow: {
    gait: 'walk',
    stride: 1.25,
    pace: 0.45,
    lift: 0.075,
    feeds: 0.74,
    muzzle: [1.44, 1.06],
    breath: 0.32,
    swish: 1,
  },
  horse: {
    gait: 'walk',
    stride: 1.55,
    pace: 0.9,
    lift: 0.11,
    feeds: 0.66,
    muzzle: [1.48, 1.62],
    breath: 0.28,
    swish: 1.1,
  },
  sheep: {
    gait: 'walk',
    stride: 0.72,
    pace: 0.55,
    lift: 0.05,
    feeds: 0.78,
    muzzle: [0.87, 0.83],
    breath: 0.4,
    swish: 0.4,
  },
  goat: {
    gait: 'walk',
    stride: 0.74,
    pace: 0.6,
    lift: 0.055,
    feeds: 0.6,
    muzzle: [0.75, 0.91],
    breath: 0.4,
    swish: 0.9,
    wag: true,
  },
  deer: {
    gait: 'walk',
    stride: 1.05,
    pace: 0.7,
    lift: 0.09,
    feeds: 0.56,
    muzzle: [0.93, 1.23],
    breath: 0.4,
    swish: 0.6,
  },
  antelope: {
    gait: 'walk',
    stride: 1.1,
    pace: 0.8,
    lift: 0.09,
    feeds: 0.6,
    muzzle: [0.93, 1.23],
    breath: 0.4,
    swish: 0.7,
  },
  dog: {
    gait: 'trot',
    stride: 0.78,
    pace: 1.5,
    lift: 0.06,
    feeds: 0.22,
    muzzle: [0.74, 0.73],
    breath: 1.6,
    swish: 1.5,
    wag: true,
    pant: true,
  },
  rabbit: {
    gait: 'hop',
    stride: 0.34,
    pace: 0.5,
    lift: 0.075,
    feeds: 0.5,
    muzzle: [0.29, 0.29],
    breath: 2,
    bow: 0.12,
    swish: 0,
  },
  kangaroo: {
    gait: 'hop',
    stride: 0.9,
    pace: 0.8,
    lift: 0.2,
    feeds: 0.55,
    muzzle: [0.57, 1.3],
    breath: 0.45,
    bow: 0.82,
    swish: 0.12,
  },
  chicken: {
    gait: 'bird',
    stride: 0.24,
    pace: 0.35,
    lift: 0.045,
    feeds: 0.8,
    muzzle: [0.245, 0.47],
    breath: 0.6,
    bow: 0.5,
    swish: 0.2,
    peck: true,
  },
  duck: {
    gait: 'bird',
    stride: 0.2,
    pace: 0.3,
    lift: 0.03,
    feeds: 0.45,
    muzzle: [0.32, 0.38],
    breath: 0.6,
    bow: 0.32,
    swish: 0.5,
    peck: true,
    wag: true,
    waddle: 0.13,
  },
};
export const animalHabits = (kind) => HABITS[kind];

// When each foot comes down, as a share of the stride.
const STEPS = {
  walk: { hindL: 0, foreL: 0.25, hindR: 0.5, foreR: 0.75, down: 0.64 },
  trot: { hindL: 0, foreR: 0.02, hindR: 0.5, foreL: 0.52, down: 0.52 },
  hop: { hindL: 0, hindR: 0.02, foreL: 0.72, foreR: 0.76, down: 0.55 },
  bird: { hindL: 0, hindR: 0.5, down: 0.62 },
};
const at = Object.fromEntries(BONES.map((name, i) => [name, i]));

// --- Small matrices: 16 numbers, column by column ---------------------------------------------
function turned(rx, ry, rz) {
  const [a, b, c, d, e, f] = [cos(rx), sin(rx), cos(ry), sin(ry), cos(rz), sin(rz)];
  // First about z, then y, then x.
  return [
    c * e,
    a * f + b * d * e,
    b * f - a * d * e,
    0,
    -c * f,
    a * e - b * d * f,
    b * e + a * d * f,
    0,
    d,
    -b * c,
    a * c,
    0,
    0,
    0,
    0,
    1,
  ];
}
function times(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      out[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
  return out;
}
export const carried = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];
// Turns about a point, and moves by `by` as well.
function about([x, y, z], rotation, by = [0, 0, 0], scale = null) {
  const m = rotation;
  if (scale) for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] *= scale[c];
  m[12] = x + by[0] - (m[0] * x + m[4] * y + m[8] * z);
  m[13] = y + by[1] - (m[1] * x + m[5] * y + m[9] * z);
  m[14] = z + by[2] - (m[2] * x + m[6] * y + m[10] * z);
  return m;
}

export class AnimalMotion {
  constructor(kind, seed = 1) {
    this.kind = kind;
    this.habits = HABITS[kind];
    this.frame = animalFrame(kind);
    this.bones = new Float32Array(BONES.length * 16);
    const rand = dice(seed);
    this.own = Array.from({ length: 6 }, () => rand());
    this.size = 1;
    this.legs = this.measure();
    // Everything that eases from one state to another.
    Object.assign(this, {
      phase: this.own[0],
      go: 0,
      speed: 0,
      down: 0,
      bend: 0,
      look: 0,
      nod: 0,
      float: 0,
    });
    this.dip = this.reachDown();
    this.pose(0);
  }
  // A leg's joints at rest, the lengths between them, and which way its knee points.
  measure() {
    const { joints } = this.frame,
      legs = [];
    for (const name of ['foreL', 'foreR', 'hindL', 'hindR']) {
      if (this.habits.gait === 'bird' && name.startsWith('fore')) continue;
      const [hip, knee, ankle] = ['', '2', '3'].map((n) => joints[at[name + n]]);
      if (!hip) continue;
      const upper = [knee[0] - hip[0], knee[1] - hip[1]],
        lower = [ankle[0] - knee[0], ankle[1] - knee[1]];
      legs.push({
        name,
        hip,
        knee,
        ankle,
        a: hypot(...upper),
        b: hypot(...lower),
        upper: atan2(upper[1], upper[0]),
        lower: atan2(lower[1], lower[0]),
        bend: upper[0] * lower[1] - upper[1] * lower[0] > 0 ? -1 : 1,
        side: name.endsWith('L') ? -1 : 1,
        fore: name.startsWith('fore'),
        toe: [ankle[0] + (this.kind === 'kangaroo' && !name.startsWith('fore') ? 0.3 : 0.03), 0],
      });
    }
    return legs;
  }
  // How its neck and head must turn for its nose to reach the ground: no steeper than an animal can,
  // with the shoulders sinking to help where the neck is too short.
  reachDown() {
    const { joints } = this.frame,
      { muzzle, bow = 0 } = this.habits,
      base = joints[at.neck],
      poll = joints[at.head],
      neckAngle = atan2(poll[1] - base[1], poll[0] - base[0]) - bow,
      faceAngle = atan2(muzzle[1] - poll[1], muzzle[0] - poll[0]) - bow;
    this.turn = neckAngle + 1.3;
    this.face = -1.4 - faceAngle + this.turn;
    this.sink = 0;
    this.lean = 0;
    const height = (g) => {
      const body = about(this.pivot(), turned(0, 0, -bow - this.lean));
      return carried(this.reach(g, body).head, [...muzzle, 0])[1] - 0.04;
    };
    const short = height(1);
    if (short > 0) {
      this.lean = min(0.11, (short * 0.6) / (muzzle[0] - this.pivot()[0]));
      this.sink = max(0, height(1));
      return 1;
    }
    let low = 0,
      high = 1;
    for (let i = 0; i < 20; i++) {
      const g = (low + high) / 2;
      if (height(g) > 0) low = g;
      else high = g;
    }
    return low;
  }
  // The point the body tips about: over its hips.
  pivot() {
    const hind = this.legs.find((l) => !l.fore);
    return [hind.hip[0], hind.hip[1], 0];
  }
  // The neck and head bent down by g (0 to 1, where 1 is all the way), and turned and nodded.
  reach(g, body, turn = 0, nod = 0, roll = 0) {
    const { joints } = this.frame,
      neck = times(
        body,
        about(joints[at.neck], turned(0, turn * 0.4, -g * this.turn * 0.62 + nod * 0.4), [
          0,
          -g * this.sink,
          0,
        ]),
      ),
      nape = times(
        neck,
        about(joints[at.nape], turned(0, turn * 0.3, -g * this.turn * 0.38 + nod * 0.3)),
      ),
      head = times(
        nape,
        about(joints[at.head], turned(roll, turn * 0.3, g * this.face + nod * 0.3)),
      );
    return { neck, nape, head };
  }
  // animal: where the game has it ({ x, z, heading, walking, grazing }). t: seconds, standing still
  // while the game is paused or the player asks for less motion. dt: since the last picture.
  update(animal, t, dt) {
    const dx = animal.x - (this.x ?? animal.x),
      dz = animal.z - (this.z ?? animal.z),
      // Heading: forward is (cos, -sin).
      ahead = dx * cos(animal.heading) - dz * sin(animal.heading),
      swing = this.heading === undefined ? 0 : animal.heading - this.heading;
    Object.assign(this, { x: animal.x, z: animal.z, heading: animal.heading });
    if (dt > 0) {
      const { stride, pace, feeds } = this.habits,
        near = (rate) => 1 - exp(-dt * rate),
        moved = abs(ahead) < 2 ? ahead : 0,
        speed = moved / dt;
      this.speed += (speed - this.speed) * near(6);
      // Longer steps at speed, not only quicker ones.
      const long = stride * this.size * clamp(0.7 + (0.3 * this.speed) / pace, 0.7, 1.7);
      this.long = long;
      this.phase += moved / long;
      this.go += (clamp(this.speed / (pace * 0.55)) - this.go) * near(5);
      this.bend += (clamp(atan2(sin(swing), cos(swing)) / dt / 2.4, -1, 1) - this.bend) * near(4);
      this.float += ((animal.swimming ? 1 : 0) - this.float) * near(3);
      // At rest it feeds for a while, looks up for a while, and feeds again.
      const spell = 13 + this.own[1] * 9,
        run = t / spell + this.own[2] * 7,
        feeding = animal.grazing && part(run) < feeds;
      this.down += ((feeding ? 1 : 0) - this.down) * near(this.habits.peck ? 5 : 1.9);
      const glance = floor(t / (2.6 + this.own[3] * 2) + this.own[4] * 9),
        towards =
          (pick(glance, this.own[5] * 50) - 0.5) * (1 - this.down * 0.75) * (1 - this.go * 0.7);
      this.look += (towards * 1.9 - this.look) * near(3.2);
      this.nod +=
        ((pick(glance, 7 + this.own[1]) - 0.35) * 0.3 * (1 - this.down) - this.nod) * near(3);
    }
    this.pose(t);
    return this.bones;
  }
  set(name, matrix) {
    this.bones.set(matrix, at[name] * 16);
    return matrix;
  }
  pose(t) {
    const { habits, own, go, down, legs } = this,
      { joints } = this.frame,
      { gait, lift } = habits,
      steps = STEPS[gait],
      round = part(this.phase) * TAU,
      hip = this.pivot(),
      breath = sin(t * habits.breath * TAU + own[0] * 9);
    let up = 0,
      tip = 0,
      roll = 0,
      yaw = 0;
    if (gait === 'walk') {
      up = (sin(round * 2 + 0.6) * 0.012 - 0.01) * go;
      tip = sin(round * 2) * 0.012 * go;
      roll = sin(round) * 0.022 * go;
      yaw = sin(round + 0.8) * 0.02 * go;
    } else if (gait === 'trot') {
      up = (abs(sin(round)) * 0.03 - 0.02) * go;
      tip = sin(round * 2) * 0.02 * go;
      yaw = sin(round) * 0.035 * go;
    } else if (gait === 'bird') {
      up = (abs(sin(round)) * 0.008 - 0.004) * go;
      roll = sin(round) * (habits.waddle || 0.05) * go;
      yaw = sin(round) * (habits.waddle || 0.03) * 0.8 * go;
    } else {
      // In the air for the first part of each hop.
      const air = part(this.phase) / (1 - steps.down),
        flown = air < 1 ? 4 * air * (1 - air) : 0,
        landed = air < 1 ? 0 : sin(((air - 1) / (1 / (1 - steps.down) - 1)) * PI);
      up = (flown * lift - landed * lift * 0.22) * go;
      tip = (sin(round + 0.7) * 0.16 - (this.kind === 'kangaroo' ? 0.42 : 0.05)) * go;
    }
    const bow = ((habits.bow || 0) + this.lean) * down * (1 - go);
    // Now and then a bird on the water rises and beats its wings; one on land only shakes them.
    const beat = floor(t / 11 + own[3] * 5),
      flap =
        gait === 'bird'
          ? clamp((part(t / 11 + own[3] * 5) - 0.86) / 0.14) *
            (pick(beat, own[2] * 9) > 0.45 ? 1 : 0)
          : 0,
      flapping = sin(flap * PI) * (1 - down);
    if (this.float > 0.001) {
      up = mix(up, -0.075 + sin(t * 1.9 + own[0] * 8) * 0.006, this.float);
      roll = mix(roll, sin(t * 1.4 + own[1] * 8) * 0.035, this.float);
      tip = mix(tip, sin(t * 1.1 + own[4] * 8) * 0.025, this.float);
    }
    tip += flapping * (0.2 + this.float * 0.35);
    // A rabbit at rest sometimes sits up.
    const alert =
      this.kind === 'rabbit' ? clamp((this.nod - 0.08) * 14) * (1 - go) * (1 - down) : 0;
    const body = this.set(
      'body',
      about(hip, turned(roll, yaw, tip - bow + alert * 0.6), [0, up, 0]),
    );
    this.set(
      'chest',
      times(
        body,
        about(
          joints[at.chest],
          turned(0, 0, 0),
          [0, 0, 0],
          [1, 1 + breath * 0.012, 1 + breath * 0.022],
        ),
      ),
    );

    // Head and neck.
    const chew =
        down * (0.5 + 0.5 * sin(t * 8.5 + own[1] * 9)) +
        (1 - down) * max(0, sin(t * 7 + own[2] * 9)) * (part(t / 17 + own[5]) < 0.5 ? 0.6 : 0),
      sweep = sin(t * 0.7 + own[2] * 8) * 0.2 * down;
    let dip = this.dip * down * (1 - go),
      nod = this.nod - go * 0.05 + sin(round * 2 + 1.1) * 0.05 * go * (gait === 'walk' ? 1 : 0),
      push = 0;
    if (habits.peck) {
      // Pecks come in quick runs; between them the bird looks at what it has found.
      const pecks = part(t * 1.7 + own[4] * 3),
        run = pick(floor(t * 1.7 + own[4] * 3), 3) > 0.3 ? flick(pecks * 2.2) : 0;
      dip *= 0.62 + 0.38 * run;
      // Walking, its head stays put while the body catches up, then shoots forward.
      const w = part(this.phase * 2);
      push =
        (w < 0.7 ? mix(0.5, -0.5, w / 0.7) : mix(-0.5, 0.5, ease((w - 0.7) / 0.3))) * 0.05 * go;
    } else if (down > 0.01) dip *= 1 - 0.045 * (0.5 + 0.5 * sin(t * 2.3 + own[3] * 7)) * down;
    if (gait === 'hop' && this.kind === 'kangaroo') nod += (0.42 * go + bow * 0.12) * 0.9;
    if (this.kind === 'rabbit') nod -= alert * 0.35;
    const { neck, nape, head } = this.reach(
      dip,
      push ? times(body, about([0, 0, 0], turned(0, 0, 0), [push, 0, 0])) : body,
      this.look + sweep + this.bend * 0.45 * go,
      nod,
      this.look * 0.12,
    );
    this.set('neck', neck);
    this.set('nape', nape);
    this.set('head', head);
    const pant = habits.pant ? (0.16 + 0.05 * sin(t * 19)) * (1 - down) : 0;
    this.set(
      'jaw',
      times(
        head,
        about(
          joints[at.jaw],
          turned(0, sin(t * 4.2 + own[1] * 9) * 0.05 * chew, -chew * 0.09 - pant),
        ),
      ),
    );

    // Ears turn towards sounds, and flick at flies.
    for (const [name, side, n] of [
      ['earL', -1, 1],
      ['earR', 1, 2],
    ]) {
      if (!joints[at[name]]) {
        this.set(name, head);
        continue;
      }
      const beatOf = t / 1.7 + own[n] * 6,
        twitch = pick(floor(beatOf), n + own[0]) > 0.62 ? flick(part(beatOf) * 3) : 0,
        turn = (pick(floor(t / 3.1 + own[n + 2] * 4), n) - 0.5) * 0.5;
      this.set(
        name,
        times(
          head,
          about(
            joints[at[name]],
            turned(-side * twitch * 0.5, side * (turn + twitch * 0.35), -go * 0.12 - twitch * 0.2),
          ),
        ),
      );
    }

    // The tail follows on, each piece a little behind the last.
    const flies =
        pick(floor(t / 3.3 + own[5] * 5), 4) > 0.4 ? flick(part(t / 3.3 + own[5] * 5) * 1.6) : 0,
      happy = this.kind === 'dog' ? 7.5 : 1.9;
    let last = body;
    ['tail', 'tail2', 'tail3'].forEach((name, i) => {
      if (!joints[at[name]]) return void this.set(name, last);
      const lag = t * happy - i * 0.75 + own[4] * 8,
        w =
          (sin(lag) * (this.kind === 'dog' ? 0.32 : 0.1) +
            sin(lag * 0.43) * 0.06 +
            flies * sin(t * 5.5 - i) * 0.34) *
            habits.swish +
          yaw * -2,
        // A kangaroo's tail lies along the ground, and streams out behind when it leaps.
        rise =
          this.kind === 'kangaroo'
            ? go * (0.36 + sin(round + i) * 0.12) * (i ? 0.45 : 1) - bow * [0.8, 0.08, 0][i]
            : 0;
      last = this.set(
        name,
        times(
          last,
          about(
            joints[at[name]],
            habits.wag ? turned(0, w, rise) : turned(w, 0, -go * 0.05 - rise),
          ),
        ),
      );
    });

    this.walk(t, legs, body, steps, go * (1 - this.float), bow);
    if (gait === 'bird') this.wings(t, body, flapping);
  }
  walk(t, legs, body, steps, go, bow) {
    const { habits, own } = this,
      long = (this.long || habits.stride) / this.size,
      sweep = steps.down * long * go,
      hop = habits.gait === 'hop';
    for (const leg of legs) {
      const start = carried(body, leg.hip),
        u = part(this.phase + (hop ? steps[leg.name] + steps.down : steps[leg.name])),
        swinging = u >= steps.down,
        v = swinging ? (u - steps.down) / (1 - steps.down) : u / steps.down,
        toe = [...leg.toe];
      let foot = 0;
      if (swinging) {
        toe[0] += mix(-0.5, 0.5, ease(v)) * sweep;
        toe[1] += sin(v * PI) * habits.lift * go * (hop ? 0.9 : 1);
        foot = -sin(min(1, v * 1.25) * PI) * (leg.fore ? 1.05 : 0.8) * go;
      } else {
        toe[0] += mix(0.5, -0.5, v) * sweep;
        // Up on its toes as the leg is left behind.
        foot = -clamp((v - 0.72) / 0.28) * 0.5 * go;
      }
      if (this.kind === 'kangaroo' && leg.fore) {
        // Held up in front, and put down to lean on when it feeds.
        this.arm(leg, body, bow, t, go);
        continue;
      }
      if (hop) toe[1] += max(0, body[13] ? this.risen(body, leg) : 0);
      if (this.kind === 'rabbit' && leg.fore && !go) toe[1] += max(0, start[1] - leg.hip[1]) * 0.9;
      if (this.float > 0.001) {
        // Paddling, one foot after the other.
        const kick = sin(t * 3.4 + (leg.side > 0 ? PI : 0) + own[0] * 5);
        toe[0] += (kick * 0.05 - 0.03) * this.float;
        toe[1] += (0.02 + max(0, kick) * 0.02) * this.float;
        foot -= (0.6 + kick * 0.5) * this.float;
      }
      this.solve(leg, start, toe, foot);
    }
  }
  // How far a hop has carried the body off the ground: its feet come too.
  risen(body, leg) {
    const flown = carried(body, [leg.hip[0], leg.hip[1], 0])[1] - leg.hip[1];
    return flown * 0.92;
  }
  // Bends one leg so that its foot is at `toe`, turned by `foot`.
  solve(leg, start, toe, foot) {
    const c = cos(foot),
      s = sin(foot),
      from = [leg.ankle[0] - leg.toe[0], leg.ankle[1]],
      ankle = [toe[0] + from[0] * c - from[1] * s, toe[1] + from[0] * s + from[1] * c],
      dx = ankle[0] - start[0],
      dy = ankle[1] - start[1],
      { a, b } = leg,
      d = clamp(hypot(dx, dy), abs(a - b) + 0.004, a + b - 0.002),
      first = atan2(dy, dx) + leg.bend * acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)),
      knee = [start[0] + cos(first) * a, start[1] + sin(first) * a],
      second = atan2(ankle[1] - knee[1], ankle[0] - knee[0]),
      end = [knee[0] + cos(second) * b, knee[1] + sin(second) * b],
      // Moves with the body from side to side.
      z = start[2] - leg.hip[2],
      put = (name, joint, now, angle) =>
        this.set(
          name,
          about(joint, turned(0, 0, angle), [now[0] - joint[0], now[1] - joint[1], z]),
        );
    put(leg.name, leg.hip, start, first - leg.upper);
    put(leg.name + '2', leg.knee, knee, second - leg.lower);
    put(leg.name + '3', leg.ankle, end, foot);
  }
  arm(leg, body, bow, t, go) {
    const reach = clamp(bow / 0.82),
      idle = sin(t * 0.9 + leg.side) * 0.05,
      upper = times(
        body,
        about(leg.hip, turned(0, 0, reach * 0.55 + idle * (1 - reach) - go * 0.1)),
      ),
      lower = times(
        upper,
        about(leg.knee, turned(0, 0, mix(0.25 + idle, -0.35, reach) + go * 0.3)),
      );
    this.set(leg.name, upper);
    this.set(leg.name + '2', lower);
    this.set(leg.name + '3', times(lower, about(leg.ankle, turned(0, 0, mix(-0.5, 0.35, reach)))));
  }
  wings(t, body, flapping) {
    const { joints } = this.frame;
    for (const [name, side] of [
      ['foreL', -1],
      ['foreR', 1],
    ]) {
      const open = flapping * (0.95 + 0.55 * sin(t * 26)),
        wing = times(
          body,
          about(joints[at[name]], turned(-side * open, side * -flapping * 0.75, flapping * 0.25)),
        );
      for (const n of ['', '2', '3']) this.set(name + n, wing);
    }
  }
}

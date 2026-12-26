// What keeps people alive while they stand about, as numbers (three-face.js turns eyes and shapes
// faces by them): blinking, eyes that move from point to point, lips that shape words, a smile for
// someone they are glad to see, breathing, and never standing the same way for long. Each person
// has their own rhythm, from their key, so that no two do the same thing at once.
import { CLIPS } from './character-clips.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const hash = (text) => {
  let h = [...String(text)].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
// Numbers from 0 to 1 that are the same every time for the same key.
export function randomOf(key) {
  let a = hash(key);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Standing ------------------------------------------------------------------------------------
// The ways of standing someone goes through, over and over, from a place of their own in the list:
// mostly quietly, with a shift of weight, a look round or folded hands in between.
const EASY = ['Idle', 'Idle', 'IdleShift', 'Idle', 'IdleLook', 'Idle', 'Idle', 'IdleArms'],
  WAITING = ['Idle', 'IdleShift', 'Waiting', 'Idle', 'IdleLook', 'IdleArms'],
  // With something in their hands.
  LADEN = ['Idle', 'Idle', 'IdleShift'];
export const STANDING = { easy: EASY, waiting: WAITING, laden: LADEN };
// How long the technician stands (seconds) before they bring their tablet up to read.
export const STOOD = 0.8;
// How near the camera (metres) bodies move by physics as well as by their clips (three-body.js).
export const PHYSICAL = 15;
// Which clip someone is standing in, and how far into it, at time t (seconds).
export function standing(key, t, kind = 'easy') {
  const list = STANDING[kind],
    whole = list.reduce((sum, name) => sum + CLIPS[name].duration, 0);
  let left = (((t + (hash(key) % 997) * 0.37) % whole) + whole) % whole;
  for (const name of list) {
    const { duration } = CLIPS[name];
    if (left < duration) return { name, time: left };
    left -= duration;
  }
  return { name: list[0], time: 0 };
}

// ---- Taking turns ---------------------------------------------------------------------------------
// How long something takes to say, in seconds.
export const timeToSay = (text) =>
  clamp(String(text).trim().split(/\s+/).length / 2.7 + 0.4, 1.1, 14);
// Who is speaking in a chat: each thing said waits its turn.
export class Turns {
  constructor() {
    this.list = [];
  }
  // who says `text`, from `now` (seconds) or as soon as the others have finished.
  say(who, text, now) {
    const last = this.list.at(-1),
      from = Math.max(now, last ? last.to + 0.35 : now);
    this.list = this.list.filter((turn) => turn.to > now);
    this.list.push({ who, from, to: from + timeToSay(text) });
  }
  speaking(now) {
    return this.list.find((turn) => now >= turn.from && now < turn.to)?.who ?? null;
  }
}
// Two people passing the time of day: which of them (0 or 1) is speaking at time t, or null in the
// pauses between. key: the pair's own.
export function chatting(key, t) {
  const span = 5.5,
    at = t + (hash(key) % 101) * 0.3,
    turn = Math.floor(at / span),
    into = at - turn * span,
    draw = randomOf(key + '|' + turn),
    who = draw() < 0.86 ? turn % 2 : null,
    length = 2.6 + draw() * 2.6;
  return into < length ? who : null;
}

// ---- The face -------------------------------------------------------------------------------------
// The shapes a mouth goes through while talking, and how often each is met.
const SHAPES = [
  ['aa', 5],
  ['ee', 5],
  ['oh', 4],
  ['oo', 3],
  ['mm', 3],
  ['ff', 1.5],
];
const TOTAL = SHAPES.reduce((sum, [, n]) => sum + n, 0);
const near = (value, goal, dt, speed) => value + (goal - value) * (1 - Math.exp(-dt * speed));

export class Life {
  constructor(key) {
    this.random = randomOf(key);
    this.clock = this.random() * 10;
    this.blinkAt = this.clock + this.random() * 4;
    this.blinkFor = 0;
    this.blinkLength = 0.2;
    this.lookAt = 0;
    this.off = [0, 0];
    this.eyes = [0, 0];
    this.shape = null;
    this.shapeUntil = 0;
    this.quietUntil = 0;
    this.phraseUntil = 0;
    this.face = { blink: 0, smile: 0, browUp: 0, browDown: 0, frown: 0 };
    for (const [name] of SHAPES) this.face[name] = 0;
  }
  // One step of dt seconds. mood: { speaking, warm (0 to 1: how glad they are), worried (0 to 1),
  // aim ([yaw, pitch] from straight ahead to what they are looking at, or null) }. Returns
  // { face: how far each shape is taken, eyes: [yaw, pitch], breath: -1 to 1 }.
  update({ speaking = false, warm = 0, worried = 0, aim = null } = {}, dt) {
    const { random, face } = this;
    this.clock += dt;
    const t = this.clock;
    // Eyes jump from one point to another and rest there: about a face when they look at someone,
    // further afield when they do not.
    if (t >= this.lookAt) {
      const wide = aim ? 0.045 : 0.3,
        was = this.off;
      this.off = [(random() - 0.5) * 2 * wide, (random() - 0.55) * wide * (aim ? 1.2 : 0.55)];
      this.lookAt = t + (aim ? 0.5 + random() * 1.6 : 0.9 + random() * 2.8);
      // A big jump often comes with a blink.
      if (Math.abs(was[0] - this.off[0]) > 0.24 && random() < 0.6) this.blinkAt = t;
    }
    const goal = [
      clamp((aim?.[0] ?? 0) + this.off[0], -0.62, 0.62),
      clamp((aim?.[1] ?? 0) + this.off[1], -0.42, 0.32),
    ];
    this.eyes = this.eyes.map((v, i) => near(v, goal[i], dt, 34));
    // Blinks: quick to close, slower to open.
    if (t >= this.blinkAt) {
      this.blinkFor = 1e-6;
      this.blinkLength = 0.17 + random() * 0.08;
      this.blinkAt = t + (random() < 0.14 ? 0.32 : 2 + random() * (speaking ? 2.6 : 4.4));
    }
    if (this.blinkFor) {
      this.blinkFor += dt;
      const k = this.blinkFor / this.blinkLength;
      face.blink = k < 0.35 ? k / 0.35 : k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.5);
      if (k >= 1) this.blinkFor = face.blink = 0;
    }
    // Looking down, the lids come down with the eyes.
    const lids = clamp(-this.eyes[1] * 0.9, 0, 0.35);
    // Words: a shape for each sound, a few a second, in phrases with breaths between.
    if (!speaking) this.shape = null;
    else if (t >= this.phraseUntil && t >= this.quietUntil) {
      this.quietUntil = t + 0.22 + random() * 0.4;
      this.phraseUntil = this.quietUntil + 1 + random() * 2.4;
      this.shape = null;
    } else if (t >= this.quietUntil && t >= this.shapeUntil) {
      let draw = random() * TOTAL;
      const [name] = SHAPES.find(([, n]) => (draw -= n) <= 0) || SHAPES[0];
      this.shape = { name, much: 0.45 + random() * 0.5 };
      this.shapeUntil = t + 0.085 + random() * 0.12;
      // Brows go up on a word that matters.
      if (random() < 0.09) this.stress = t + 0.35;
    }
    const quiet = t < this.quietUntil;
    for (const [name] of SHAPES)
      face[name] = near(
        face[name],
        this.shape?.name === name && !quiet ? this.shape.much : 0,
        dt,
        22,
      );
    face.smile = near(face.smile, warm * (speaking ? 0.45 : 0.75), dt, 5);
    face.browUp = near(face.browUp, (speaking && t < this.stress ? 0.7 : 0) + warm * 0.18, dt, 9);
    face.browDown = near(face.browDown, worried * 0.55, dt, 4);
    face.frown = near(face.frown, worried * 0.6, dt, 4);
    return {
      face: { ...face, blink: Math.max(face.blink, lids) },
      eyes: this.eyes,
      breath: Math.sin((t * Math.PI * 2) / (speaking ? 3.1 : 4.3)),
    };
  }
}

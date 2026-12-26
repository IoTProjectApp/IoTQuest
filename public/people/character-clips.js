// The clips characters play (public/models/people/animations.glb, made by scripts/people/motions.py
// mostly from recordings of real people): each one's length, and for walks the distance one cycle
// covers, how many strides (left and right) that is and where in one it starts, so feet keep pace
// with the ground. Values come from animations.json (a test checks they match). Travel is in metres
// in the character's frame: [sideways, forward].
//
// Clips imported in the Character Editor (editor/workspaces/character-editor, launched with
// scripts/world-editor.sh) join them from data/clips.js:
//   { version: 1, clips: { [Name]: { file: 'clip-Name.glb', duration, stride? } } }
// each in its own file beside the models (public/models/people), played in place; a walk has a
// stride. One that is not valid, or is named like a built-in clip, is left out.
import IMPORTED from '../data/clips.js';

const BUILT_IN = {
  Walking: { duration: 2.267, stride: 2.575, strides: 2, phase: 0.143 },
  WalkingEasy: { duration: 2.433, stride: 2.87, strides: 2, phase: 0.734 },
  FemaleWalk: { duration: 2.133, stride: 3.087, strides: 2, phase: 0.283 },
  FemaleWalkEasy: { duration: 2.467, stride: 2.241, strides: 2, phase: 0.682 },
  Jogging: { duration: 0.767, stride: 2.343, phase: 0.829 },
  Idle: { duration: 5.333 },
  IdleLook: { duration: 6.967 },
  IdleShift: { duration: 9.3 },
  IdleArms: { duration: 4.833 },
  Waiting: { duration: 5.767 },
  Talking: { duration: 10.167 },
  TalkingAsk: { duration: 4 },
  Listening: { duration: 5.333 },
  Wave: { duration: 3.033 },
  Handshake: { duration: 3.667 },
  Laugh: { duration: 5.267 },
  Phone: { duration: 3.867 },
  Bow: { duration: 2.7 },
  SittingIdle: { duration: 6 },
  Dribble: { duration: 1.8 },
  AirSquat: { duration: 2.367 },
  OverheadSquat: { duration: 2.367 },
  KettlebellSwing: { duration: 1.967 },
  SoccerPass: { duration: 1.567 },
  GoalkeeperIdle: { duration: 4.633 },
  Breaststroke: { duration: 1.833 },
  TreadingWater: { duration: 3 },
  FightingIdle: { duration: 3.3 },
  TakedownAttacker: { duration: 3.467, end: [-0.057, 0.268] },
  TakedownVictim: { duration: 3.467, end: [-0.05, -0.62] },
  GettingUp: { duration: 4.967, start: [-0.299, -0.038], end: [0.026, -0.046] },
};
export const CLIP_NAME = /^[A-Z][A-Za-z0-9]{0,39}$/;
// Whether an imported clip's entry can be played.
export const validClip = (name, clip) =>
  CLIP_NAME.test(name) &&
  !(name in BUILT_IN) &&
  clip?.file === 'clip-' + name + '.glb' &&
  Number.isFinite(clip.duration) &&
  clip.duration > 0 &&
  clip.duration <= 600 &&
  (clip.stride === undefined ||
    (Number.isFinite(clip.stride) && clip.stride > 0 && clip.stride <= 10));
// The imported clips that can be played, by name.
export function importedClips(saved = IMPORTED) {
  return Object.fromEntries(
    Object.entries(saved?.clips || {}).filter(([name, clip]) => {
      const ok = validClip(name, clip);
      if (!ok) console.warn(`Imported clip "${name}" left out: its entry is not valid.`);
      return ok;
    }),
  );
}
export const IMPORTED_CLIPS = importedClips();
export const BUILT_IN_CLIPS = BUILT_IN;
export const CLIPS = {
  ...BUILT_IN,
  ...Object.fromEntries(
    Object.entries(IMPORTED_CLIPS).map(([name, { duration, stride }]) => [
      name,
      stride ? { duration, stride } : { duration },
    ]),
  ),
};
// The time a walk clip has reached after `distance` metres (negative walks backwards).
export function walkTime(clip, distance) {
  const { duration, stride } = CLIPS[clip];
  return ((((distance / stride) * duration) % duration) + duration) % duration;
}

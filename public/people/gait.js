// How walking and running go together, as numbers (three-characters.js plays the clips). People
// take shorter, slower steps when they stroll and longer, quicker ones when they hurry; past a
// brisk walk they break into a jog, and the two stay in step while one turns into the other.
import { CLIPS } from './character-clips.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
// The ground one stride of a walk covers, and how long it takes, as it was recorded.
const strideOf = (name) => {
  const { duration, stride, strides = 1 } = CLIPS[name];
  return { length: stride / strides, time: duration / strides };
};
// The time in a walk's clip after this many strides (whole numbers: the left foot furthest ahead).
export function gaitTime(name, walked) {
  const { duration, strides = 1, phase = 0 } = CLIPS[name],
    t = (walked + phase) / strides;
  return (t - Math.floor(t)) * duration;
}
// Between these speeds (metres a second) a walk becomes a jog, for someone with average legs.
export const JOG_FROM = 1.75,
  JOG_AT = 2.5;

// Which part of a stride each foot is down for, counted from when it is furthest ahead.
const DOWN = 0.09,
  UP_WALKING = 0.55,
  UP_RUNNING = 0.34;

export class Gait {
  constructor() {
    this.strides = 0;
    this.speed = 0;
    this.reach = 1;
  }
  // moved: the metres covered in the last dt seconds; walk and run: their clips (no run: they only
  // walk faster); legs: how long their legs are against the clips'; stretch: whether their steps can
  // be drawn longer or shorter than the clip's (three-body.js). If not, only how quick they are
  // changes, so that no foot slides. Returns the clips, blended,
  // with `pace` (0 stood still, 1 walking), `reach` (how much longer than the clip's to step) and
  // `planted` (whether the left and the right foot are down).
  update(moved, dt, { walk, run = null, legs = 1, stretch = true }) {
    if (dt > 0) this.speed += (moved / dt - this.speed) * Math.min(1, dt * 8);
    const w = strideOf(walk),
      r = run && strideOf(run),
      k = r ? smooth(JOG_FROM, JOG_AT, this.speed / Math.sqrt(legs)) : 0,
      length = (w.length + (r ? (r.length - w.length) * k : 0)) * legs,
      time = w.time + (r ? (r.time - w.time) * k : 0),
      // Half of going faster is longer steps, half is quicker ones.
      reach = stretch ? clamp(Math.sqrt(this.speed / (length / time)), 0.55, 1.5) : 1;
    this.reach = reach;
    // (Never so far between two frames that the legs would seem to stand or to go backwards.)
    this.strides += Math.min(0.3, moved / (length * reach));
    // From soon after the heel strikes until the toes push off, a foot is on the ground: for over
    // half of a stride walking, and a third of it running.
    const into = (part) => {
        const at = this.strides + part;
        return at - Math.floor(at);
      },
      down = (at) => at > DOWN && at < UP_WALKING + (UP_RUNNING - UP_WALKING) * k;
    const clips = [{ name: walk, time: gaitTime(walk, this.strides), weight: 1 - k }];
    if (k > 0) clips.push({ name: run, time: gaitTime(run, this.strides), weight: k });
    return {
      clips: clips.filter((c) => c.weight > 0),
      pace: smooth(0.04, 0.42, this.speed),
      reach,
      planted: [down(into(0)), down(into(0.5))],
    };
  }
}

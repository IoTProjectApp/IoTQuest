// People together: those standing by one another talk, one at a time, and look at each other while
// they do; and how someone feels about what just happened shows in their face. World3D has it look
// over everyone in the frame (characters as three-characters.js draws them).
import { chatting, hash } from './liveliness.js';
import { CLIPS } from './character-clips.js';

// How near two people stand to talk (metres), and the furthest from the technician it is worth
// working out.
const NEAR = 1.9,
  FAR = 24;
const nearest = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Where someone's face is: what others look at.
export const faceOf = (c) => {
  const tall = c.child ? (c.scale || 1) * 1.6 : 1.58 * (c.scale || 1);
  return [c.x, c.y + tall, c.z];
};
// How each thing that happens to someone shows, and for how long (seconds).
const FEELINGS = {
  chat: { mood: { warm: 0.8 }, for: 6 },
  thanks: { mood: { warm: 1 }, for: 9 },
  fail: { mood: { warm: 0, worried: 0.8 }, for: 7 },
};

export class Company {
  constructor() {
    // How far each person has turned towards whoever they talk to (radians).
    this.turned = new Map();
    this.feelings = new Map();
  }
  feel(id, trigger, now) {
    const feeling = FEELINGS[trigger];
    if (feeling) this.feelings.set(id, { ...feeling.mood, until: now + feeling.for });
  }
  mood(id, now) {
    const feeling = this.feelings.get(id);
    if (!feeling) return {};
    if (now > feeling.until || now < feeling.until - 60) {
      this.feelings.delete(id);
      return {};
    }
    const { until, ...mood } = feeling;
    return mood;
  }
  // Finds who stands with whom, and has them talk: characters are changed in place. now: seconds;
  // dt: since the last frame.
  gather(characters, now, dt, talkingNpc = null) {
    const player = characters.find((c) => c.key === 'player'),
      free = characters.filter(
        (c) =>
          c.settled &&
          c.key !== 'player' &&
          c.key !== talkingNpc &&
          (!player || Math.hypot(c.x - player.x, c.z - player.z) < FAR),
      ),
      closest = (c) => {
        let best = null,
          least = NEAR;
        for (const other of free) {
          if (other === c || Math.abs(other.y - c.y) > 0.3 || !!other.child !== !!c.child) continue;
          const d = Math.hypot(other.x - c.x, other.z - c.z);
          if (d < least && d > 0.45) [best, least] = [other, d];
        }
        return best;
      },
      with_ = new Map(free.map((c) => [c, closest(c)])),
      goals = new Map();
    for (const [a, b] of with_) {
      if (!b || with_.get(b) !== a || a.key > b.key) continue;
      const pair = a.key + '|' + b.key,
        who = chatting(pair, now);
      [a, b].forEach((c, i) => {
        const other = i ? a : b,
          speaking = who === i,
          clip = speaking ? (hash(pair) % 2 === i ? 'Talking' : 'TalkingAsk') : 'Listening',
          to = nearest(Math.atan2(other.z - c.z, other.x - c.x) - c.angle);
        c.company = other.key;
        c.look = faceOf(other);
        c.mood = { ...c.mood, speaking, warm: 0.3 };
        c.clips = [{ name: clip, time: (now + i * 1.7) % CLIPS[clip].duration, weight: 1 }];
        goals.set(c.key, Math.max(-1.2, Math.min(1.2, to * 0.8)));
      });
    }
    const k = 1 - Math.exp(-dt * 2.5);
    for (const c of characters) {
      const goal = goals.get(c.key) ?? 0,
        was = this.turned.get(c.key) ?? 0;
      if (!goal && Math.abs(was) < 0.01) {
        this.turned.delete(c.key);
        continue;
      }
      const turn = was + (goal - was) * k;
      this.turned.set(c.key, turn);
      c.angle += turn;
    }
  }
}

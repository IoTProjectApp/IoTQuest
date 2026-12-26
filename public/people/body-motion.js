// What physics adds to a rigged person's animation, as numbers (three-body.js turns the bones by
// them): leaning into a start, a stop or a bend, a stumble when they are knocked, knees giving on
// landing, feet that stay where they were put, and things that swing from the hand or bounce on
// the back. Springs are stepped so that they stay calm at any frame rate.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const G = 9.81;
export const nearest = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Moves s ({ x, v }) towards goal: `speed` in radians a second, `ease` 1 to arrive without
// overshooting and less to swing about it.
export function spring(s, goal, dt, speed, ease) {
  const f = 1 + 2 * dt * ease * speed,
    k = dt * speed * speed,
    v = (s.v + k * (goal - s.x)) / (f + dt * k);
  s.x += v * dt;
  s.v = v;
  return s.x;
}
const at = (x = 0) => ({ x, v: 0 });

// How someone carries themselves: from where they are each frame, how far they lean ahead and to
// their left (radians, the whole body), how far their back gives (ahead, left), how far their
// knees bend (metres) and how far their arms go out for balance (radians).
export class Carriage {
  constructor() {
    this.ahead = at();
    this.left = at();
    this.giveAhead = at();
    this.giveLeft = at();
    this.sink = at();
    this.arms = at();
    this.last = null;
    this.velocity = [0, 0];
  }
  // A knock from someone or something, in m/s (world x and z).
  knock([x, z], angle) {
    const f = Math.cos(angle) * x + Math.sin(angle) * z,
      l = Math.sin(angle) * x - Math.cos(angle) * z;
    this.giveAhead.v = clamp(this.giveAhead.v + f * 0.85, -4, 4);
    this.giveLeft.v = clamp(this.giveLeft.v + l * 0.85, -4, 4);
    this.arms.v += Math.min(6, Math.hypot(x, z) * 1.6);
  }
  land(speed) {
    this.sink.v += Math.min(2.4, speed * 0.6);
    this.arms.v += Math.min(3, speed * 0.7);
  }
  update({ x, z, angle, airborne = false }, dt) {
    const from = this.last;
    this.last = [x, z];
    if (dt > 0) {
      const moved = from ? [x - from[0], z - from[1]] : [0, 0],
        // Put somewhere else, not walked there.
        jumped = Math.hypot(...moved) > Math.max(0.5, dt * 14),
        seen = jumped ? [0, 0] : moved.map((m) => m / dt),
        blend = 1 - Math.exp(-dt * 16),
        before = this.velocity,
        now = before.map((v, i) => v + (seen[i] - v) * blend),
        [ax, az] = jumped || !from ? [0, 0] : now.map((v, i) => (v - before[i]) / dt),
        c = Math.cos(angle),
        s = Math.sin(angle);
      this.velocity = jumped ? [0, 0] : now;
      const speed = Math.hypot(...this.velocity),
        goAhead = airborne
          ? 0.05
          : clamp(((ax * c + az * s) / G) * 0.3, -0.17, 0.2) + speed * 0.008,
        goLeft = airborne ? 0 : clamp(((ax * s - az * c) / G) * 0.34, -0.2, 0.2);
      spring(this.ahead, goAhead, dt, 9, 0.75);
      spring(this.left, goLeft, dt, 9, 0.75);
      spring(this.giveAhead, 0, dt, 7.5, 0.26);
      spring(this.giveLeft, 0, dt, 7.5, 0.26);
      spring(this.sink, 0, dt, 12, 0.6);
      spring(this.arms, airborne ? 0.55 : 0, dt, 8, 0.6);
    }
    return {
      ahead: this.ahead.x,
      left: this.left.x,
      giveAhead: clamp(this.giveAhead.x, -0.5, 0.6),
      giveLeft: clamp(this.giveLeft.x, -0.5, 0.5),
      sink: clamp(this.sink.x, -0.03, 0.26),
      arms: clamp(this.arms.x, 0, 1.1),
      speed: Math.hypot(...this.velocity),
    };
  }
}

// Feet that hold their place while someone stands, however the body above them turns or is moved,
// and are lifted over to where they should be, one at a time, once that is too far off. Walking,
// the animation places them, and a foot that is down stays where its toes came down until it is
// lifted again, whatever the body does over it meanwhile.
const STEP_TIME = 0.27,
  STEP_LIFT = 0.075,
  TOO_FAR = 0.12,
  TOO_TURNED = 0.42,
  // As far as a foot that is down is kept from where the animation has it, and as far turned.
  GIVE = 0.17,
  GIVE_TURNED = 0.6;
export class Feet {
  constructor() {
    this.feet = [0, 1].map(() => ({
      held: null,
      plant: null,
      stepping: 0,
      dx: 0,
      dz: 0,
      dturn: 0,
    }));
    this.stillFor = 0;
  }
  // places: where the animation has each foot ({ x, z }); angle: which way the person faces.
  // toes: where it has the balls of the feet, and planted: which of them are down (both only for
  // someone walking). Returns, for each, how far from there it really is: { dx, dz, lift, turn }.
  update(places, angle, moving, dt, { toes, planted } = {}) {
    this.stillFor = moving ? 0 : this.stillFor + dt;
    const hold = this.stillFor > 0.22;
    return this.feet.map((foot, i) => {
      const goal = places[i],
        other = this.feet[1 - i];
      let lift = 0;
      if (!hold) {
        foot.held = null;
        foot.stepping = 0;
        if (moving && planted?.[i] && toes) return this.plant(foot, goal, toes[i], angle);
        // Off again: from where it stood into the animation's step.
        const fade = Math.exp(-dt * 11);
        foot.plant = null;
        foot.dx *= fade;
        foot.dz *= fade;
        foot.dturn *= fade;
        return { dx: foot.dx, dz: foot.dz, lift, turn: foot.dturn };
      }
      foot.plant = null;
      foot.held ??= {
        x: goal.x + foot.dx,
        z: goal.z + foot.dz,
        angle: angle + foot.dturn,
      };
      const off = Math.hypot(foot.held.x - goal.x, foot.held.z - goal.z),
        turnedBy = nearest(foot.held.angle - angle);
      if (off > 0.7) foot.held = { ...goal, angle };
      else if (foot.stepping) {
        foot.stepping += dt / STEP_TIME;
        const t = Math.min(1, foot.stepping),
          k = t * t * (3 - 2 * t),
          { from } = foot;
        foot.held = {
          x: from.x + (goal.x - from.x) * k,
          z: from.z + (goal.z - from.z) * k,
          angle: from.angle + nearest(angle - from.angle) * k,
        };
        lift = Math.sin(Math.PI * t) * STEP_LIFT;
        if (t === 1) foot.stepping = 0;
      } else if ((off > TOO_FAR || Math.abs(turnedBy) > TOO_TURNED) && !other.stepping) {
        foot.from = { ...foot.held };
        foot.stepping = 1e-6;
      }
      foot.dx = foot.held.x - goal.x;
      foot.dz = foot.held.z - goal.z;
      foot.dturn = nearest(foot.held.angle - angle);
      return { dx: foot.dx, dz: foot.dz, lift, turn: foot.dturn };
    });
  }
  // A foot that is down while its owner walks: its toes stay where they are, and the rest of it
  // rolls over them as the animation has it.
  plant(foot, heel, toe, angle) {
    const back = [heel.x - toe.x, heel.z - toe.z],
      turned = (by) => [
        back[0] * Math.cos(by) - back[1] * Math.sin(by),
        back[0] * Math.sin(by) + back[1] * Math.cos(by),
      ];
    if (!foot.plant) {
      const [x, z] = turned(foot.dturn);
      foot.plant = {
        x: heel.x + foot.dx - x,
        z: heel.z + foot.dz - z,
        angle: angle + foot.dturn,
      };
    }
    const { plant } = foot;
    let dx = plant.x - toe.x,
      dz = plant.z - toe.z;
    const off = Math.hypot(dx, dz);
    // Dragged along once the leg can no longer reach.
    if (off > GIVE) {
      dx *= GIVE / off;
      dz *= GIVE / off;
      plant.x = toe.x + dx;
      plant.z = toe.z + dz;
    }
    const by = Math.max(-GIVE_TURNED, Math.min(GIVE_TURNED, nearest(plant.angle - angle))),
      [x, z] = turned(by);
    plant.angle = angle + by;
    foot.dturn = by;
    foot.dx = dx + x - back[0];
    foot.dz = dz + z - back[1];
    return { dx: foot.dx, dz: foot.dz, lift: 0, turn: by };
  }
}

// A weight on the end of a line, `length` metres below whatever carries it. hang() takes where it
// is held and gives which way it hangs (a unit vector, down at rest). What slows it (drag) is the
// grip, so it hangs straight down from a hand that goes steadily along.
export class Swing {
  constructor(length, { drag = 2.2, widest = 0.75 } = {}) {
    Object.assign(this, { length, drag, widest, bob: null });
  }
  hang([x, y, z], dt) {
    const L = this.length;
    if (!this.bob || Math.hypot(this.bob[0] - x, this.bob[1] - y, this.bob[2] - z) > L * 6) {
      this.bob = [x, y - L, z];
      this.v = [0, 0, 0];
      this.from = [x, y, z];
    }
    const steps = Math.min(8, Math.max(1, Math.ceil(dt * 120))),
      h = dt / steps,
      start = this.from,
      hand = [x, y, z].map((v, k) => (dt > 0 ? (v - start[k]) / dt : 0));
    for (let i = 1; i <= steps && h > 0; i++) {
      // The hand gets there evenly, not all at once.
      const at = [x, y, z].map((v, k) => start[k] + ((v - start[k]) * i) / steps),
        slower = Math.exp(-this.drag * h);
      this.v = this.v.map((v, k) => hand[k] + (v - hand[k]) * slower);
      this.v[1] -= G * h;
      const next = this.bob.map((b, k) => b + this.v[k] * h - at[k]);
      let l = Math.hypot(...next) || 1;
      let way = next.map((n) => n / l);
      // No further out than its handle lets it.
      const out = Math.hypot(way[0], way[2]),
        most = Math.sin(this.widest);
      if (way[1] > -Math.cos(this.widest)) {
        const k = out > 1e-6 ? most / out : 0;
        way = [way[0] * k, -Math.cos(this.widest), way[2] * k];
      }
      const now = way.map((w, k) => at[k] + w * L);
      this.v = now.map((n, k) => (n - this.bob[k]) / h);
      const fast = Math.hypot(...this.v);
      if (fast > 9) this.v = this.v.map((v) => (v * 9) / fast);
      this.bob = now;
    }
    this.from = [x, y, z];
    return [this.bob[0] - x, this.bob[1] - y, this.bob[2] - z].map((n) => n / L);
  }
}

// Something strapped on, that rides up and down after whoever wears it: how far (metres) it is
// from its place, given how high its place is.
export class Bounce {
  constructor({ speed = 17, ease = 0.32, most = 0.028 } = {}) {
    Object.assign(this, { speed, ease, most, s: at(), last: null, rate: 0 });
  }
  ride(y, dt) {
    if (dt > 0) {
      const rate = this.last === null || Math.abs(y - this.last) > 0.4 ? 0 : (y - this.last) / dt;
      this.s.v -= clamp(rate - this.rate, -1.2, 1.2) * 0.55;
      this.rate = rate;
      this.last = y;
      spring(this.s, 0, dt, this.speed, this.ease);
    }
    return clamp(this.s.x, -this.most, this.most);
  }
}
// Where a knee goes so that a leg of two lengths reaches from hip to foot, bent the way it is now:
// [knee, foot], the foot brought back to where the leg can reach.
export function bentLeg(hip, knee, foot, upper, lower) {
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    line = sub(foot, hip),
    l = Math.hypot(...line) || 1e-6,
    way = line.map((v) => v / l),
    d = clamp(l, Math.abs(upper - lower) + 0.02, (upper + lower) * 0.9985),
    toKnee = sub(knee, hip),
    along = dot(toKnee, way);
  let out = toKnee.map((v, i) => v - way[i] * along),
    o = Math.hypot(...out);
  if (o < 1e-5) {
    out = [0, 0, 1];
    o = 1;
  }
  const a = (upper * upper - lower * lower + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, upper * upper - a * a));
  return [hip.map((v, i) => v + way[i] * a + (out[i] / o) * h), hip.map((v, i) => v + way[i] * d)];
}

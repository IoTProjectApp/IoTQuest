// Things nobody has fixed down: footballs, cardboard boxes, traffic cones and buckets that fall,
// roll, topple and stack, and that the technician can kick, push and knock over.
//
// A small rigid-body engine, all numbers: no drawing here, so it runs under Node in the tests. Each
// body is a ball or a shape known by its corners. It is moved in steps of 1/120 s: gravity, then
// the forces at every place it touches the ground, a wall, a person or another body, with friction
// and bounce. One that has lain still for a moment sleeps, and costs nothing until it is touched.
//
// They are only for play: they never block the technician, and no device or quest depends on them.

export const GRAVITY = 9.81;
const STEP = 1 / 120,
  // At most this many steps for one frame, so a slow device slows the things down, not the game.
  MOST_STEPS = 8,
  ROUNDS = 8,
  SLOP = 0.004,
  // A rise of the floor taller than this is a wall to whatever runs into it.
  KERB = 0.12;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// A vector turned by a quaternion [x, y, z, w], and turned back.
export function turned(q, v) {
  const [x, y, z, w] = q,
    t = cross([x, y, z], v).map((n) => n * 2),
    c = cross([x, y, z], t);
  return [v[0] + w * t[0] + c[0], v[1] + w * t[1] + c[1], v[2] + w * t[2] + c[2]];
}
const unturned = ([x, y, z, w], v) => turned([-x, -y, -z, w], v);
const about = (y) => [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
// A quaternion as the [x, y, z] rotation the game's shapes are drawn with (modelMatrix).
export function rotationOf([x, y, z, w]) {
  const s = clamp(2 * (w * y - x * z), -1, 1);
  // Pointing straight along the axis, two of the turns are the same one.
  if (Math.abs(s) > 0.99999)
    return [Math.atan2(-2 * (y * z - w * x) * s, 1 - 2 * (x * x + z * z)), (Math.PI / 2) * s, 0];
  return [
    Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + y * y)),
    Math.asin(s),
    Math.atan2(2 * (x * y + w * z), 1 - 2 * (y * y + z * z)),
  ];
}

const corners = ([x, y, z]) =>
  [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i * x, j * y, k * z])));
const ring = (r, y, n = 8) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });

// The black patches of a football: at the corners of an icosahedron.
const PATCHES = (() => {
  const g = (1 + Math.sqrt(5)) / 2,
    l = Math.hypot(1, g);
  return [-1, 1].flatMap((a) =>
    [-g, g].flatMap((b) => [
      [0, a / l, b / l],
      [a / l, b / l, 0],
      [b / l, 0, a / l],
    ]),
  );
})();

// What each kind weighs (kg), how it is shaped (half: its half sizes, or radius for a ball), how
// it grips and bounces, and the shapes it is drawn with (`at`: from its middle).
export const KINDS = {
  football: {
    radius: 0.11,
    mass: 0.43,
    grip: 0.55,
    bounce: 0.68,
    drag: 0.42,
    parts: [
      { shape: 'sphere', size: [0.22, 0.22, 0.22], color: '#f3f1ea', surface: 'plain' },
      ...PATCHES.map((p) => ({
        shape: 'sphere',
        size: [0.085, 0.085, 0.085],
        color: '#23262b',
        surface: 'plain',
        at: p.map((v) => v * 0.0725),
      })),
    ],
  },
  basketball: {
    radius: 0.12,
    mass: 0.6,
    grip: 0.7,
    bounce: 0.76,
    drag: 0.4,
    parts: [
      { shape: 'sphere', size: [0.24, 0.24, 0.24], color: '#c8641f', surface: 'fabric' },
      ...[
        [0, 0, 0],
        [Math.PI / 2, 0, 0],
        [0, 0, Math.PI / 2],
      ].map((rotation) => ({
        shape: 'cylinder',
        size: [0.2425, 0.006, 0.2425],
        color: '#2a1c14',
        surface: 'plain',
        rotation,
      })),
    ],
  },
  carton: {
    half: [0.21, 0.16, 0.17],
    mass: 3.2,
    grip: 0.55,
    bounce: 0.08,
    drag: 0.25,
    parts: [
      { shape: 'box', size: [0.42, 0.32, 0.34], color: '#b98a56', surface: 'fabric' },
      {
        shape: 'box',
        size: [0.424, 0.324, 0.05],
        color: '#d9c08e',
        surface: 'plain',
      },
      {
        shape: 'box',
        size: [0.12, 0.09, 0.344],
        color: '#ece7da',
        surface: 'plain',
        at: [0.1, 0.03, 0],
      },
    ],
  },
  parcel: {
    half: [0.14, 0.1, 0.12],
    mass: 1.1,
    grip: 0.5,
    bounce: 0.12,
    drag: 0.25,
    parts: [
      { shape: 'box', size: [0.28, 0.2, 0.24], color: '#c79a63', surface: 'fabric' },
      { shape: 'box', size: [0.284, 0.204, 0.035], color: '#2f8f9a', surface: 'plain' },
    ],
  },
  cone: {
    half: [0.17, 0.24, 0.17],
    // Heavy at the foot, so it rocks and often comes back up.
    low: 0.14,
    mass: 1.6,
    grip: 0.8,
    bounce: 0.18,
    drag: 0.3,
    points: [
      ...ring(0.2, -0.24, 4).map(([x, y, z]) => [x * 1.2, y, z * 1.2]),
      ...ring(0.045, 0.24, 4),
      ...ring(0.12, -0.05, 4),
    ],
    parts: [
      {
        shape: 'box',
        size: [0.34, 0.035, 0.34],
        color: '#24272c',
        surface: 'plain',
        at: [0, -0.2225, 0],
      },
      {
        shape: 'cone',
        size: [0.27, 0.46, 0.27],
        color: '#f0621d',
        surface: 'plain',
        at: [0, 0.01, 0],
      },
      {
        shape: 'cylinder',
        size: [0.158, 0.07, 0.158],
        color: '#f4f4ee',
        surface: 'plain',
        at: [0, 0.03, 0],
      },
    ],
  },
  bucket: {
    half: [0.14, 0.14, 0.14],
    mass: 0.9,
    grip: 0.5,
    bounce: 0.3,
    drag: 0.3,
    points: [...ring(0.115, -0.14), ...ring(0.145, 0.14)],
    parts: [
      {
        shape: 'cylinder',
        size: [0.25, 0.26, 0.25],
        color: '#3f7fa6',
        surface: 'steel',
        at: [0, -0.01, 0],
      },
      {
        shape: 'cylinder',
        size: [0.29, 0.03, 0.29],
        color: '#5a9cc4',
        surface: 'steel',
        at: [0, 0.125, 0],
      },
      {
        shape: 'cylinder',
        size: [0.25, 0.012, 0.25],
        color: '#1f3a4c',
        surface: 'plain',
        at: [0, 0.137, 0],
      },
    ],
  },
};

export class Body {
  constructor(kind, [x, y, z], turn = 0) {
    const spec = KINDS[kind];
    Object.assign(this, { kind, spec, turn, radius: spec.radius || 0, half: spec.half });
    this.home = [x, y + (spec.radius || spec.half[1]) + 0.002, z];
    this.points = spec.points || (spec.half ? corners(spec.half) : null);
    // Measured from the middle of its weight, not of its shape.
    if (spec.low) this.points = this.points.map(([a, b, c]) => [a, b + spec.low, c]);
    this.reach = this.radius || Math.max(...this.points.map((p) => Math.hypot(...p)));
    this.weigh = 1 / spec.mass;
    const m = spec.mass;
    if (this.radius) this.spin = Array(3).fill(1 / (0.55 * m * this.radius ** 2));
    else {
      const [a, b, c] = spec.half.map((h) => (h * 2) ** 2);
      this.spin = [b + c, a + c, a + b].map((s) => 12 / (m * s));
    }
    this.meshes = spec.parts.map((p) => ({
      shape: p.shape,
      size: [...p.size],
      color: p.color,
      surface: p.surface,
      loose: kind,
      pos: [0, 0, 0],
      rotation: [0, 0, 0],
    }));
    this.reset();
  }
  // Back where it was put, at rest.
  reset() {
    this.p = [...this.home];
    if (this.spec.low) this.p[1] -= this.spec.low;
    this.q = about(this.turn);
    this.v = [0, 0, 0];
    this.w = [0, 0, 0];
    this.still = 0;
    this.asleep = true;
    this.pose();
  }
  wake() {
    this.asleep = false;
    this.still = 0;
  }
  // How fast it goes round when turned by t (in the world's axes).
  spun(t) {
    if (this.radius) return t.map((n) => n * this.spin[0]);
    const local = unturned(this.q, t);
    return turned(
      this.q,
      local.map((n, i) => n * this.spin[i]),
    );
  }
  push(impulse, arm) {
    const w = this.spun(cross(arm, impulse));
    for (let i = 0; i < 3; i++) {
      this.v[i] += impulse[i] * this.weigh;
      this.w[i] += w[i];
    }
  }
  // The middle of its shape.
  middle() {
    if (!this.spec.low) return this.p;
    const up = turned(this.q, [0, this.spec.low, 0]);
    return this.p.map((v, i) => v + up[i]);
  }
  // How fast the point of it at `arm` from its middle is moving.
  at(arm) {
    const s = cross(this.w, arm);
    return [this.v[0] + s[0], this.v[1] + s[1], this.v[2] + s[2]];
  }
  // Puts the shapes it is drawn with where it is.
  pose() {
    const lift = this.spec.low || 0;
    this.spec.parts.forEach((part, i) => {
      const [x, y, z] = part.at || [0, 0, 0],
        o = turned(this.q, [x, y + lift, z]),
        m = this.meshes[i];
      m.pos = [this.p[0] + o[0], this.p[1] + o[1], this.p[2] + o[2]];
      m.rotation = rotationOf(part.rotation ? joined(this.q, part.rotation) : this.q);
    });
  }
}
// Where two box shapes touch: [{ point, n (from b towards a), deep }]. The face they are least far
// through is the one they meet at; the nearest face of the other, cut to its edges, gives the
// points, so a box sits flat on another however they are turned.
function boxesTouching(a, b) {
  const sides = [a, b].map((one) =>
      [0, 1, 2].map((i) =>
        turned(
          one.q,
          [0, 1, 2].map((k) => (k === i ? 1 : 0)),
        ),
      ),
    ),
    middles = [a.middle(), b.middle()],
    between = middles[0].map((v, i) => v - middles[1][i]);
  let best = null;
  for (const [k, one] of [a, b].entries())
    for (let i = 0; i < 3; i++) {
      const axis = sides[k][i],
        other = k ? a : b,
        reach = other.half.reduce((t, h, j) => t + h * Math.abs(dot(sides[1 - k][j], axis)), 0),
        gap = dot(between, axis),
        deep = one.half[i] + reach - Math.abs(gap);
      if (deep <= 0) return [];
      // A little in favour of the first found, so that the choice does not flicker.
      if (!best || deep < best.deep - 0.002) best = { deep, k, i, way: Math.sign(gap) || 1 };
    }
  const { k, i, way } = best,
    // Out of the box whose face it is, towards the other.
    out = sides[k][i].map((v) => v * (k ? way : -way)),
    [face, other] = k ? [b, a] : [a, b],
    [faceAt, otherAt] = k ? [middles[1], middles[0]] : middles,
    theirs = sides[1 - k];
  let j = 0;
  for (let n = 1; n < 3; n++)
    if (Math.abs(dot(theirs[n], out)) > Math.abs(dot(theirs[j], out))) j = n;
  const toward = dot(theirs[j], out) > 0 ? -1 : 1,
    [u, v] = [(j + 1) % 3, (j + 2) % 3];
  let shape = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].map(([s, t]) =>
    otherAt.map(
      (c, n) =>
        c +
        theirs[j][n] * toward * other.half[j] +
        theirs[u][n] * s * other.half[u] +
        theirs[v][n] * t * other.half[v] -
        faceAt[n],
    ),
  );
  for (const n of [(i + 1) % 3, (i + 2) % 3])
    for (const s of [1, -1]) {
      const over = (p) => dot(p, sides[k][n]) * s - face.half[n],
        kept = [];
      shape.forEach((p, at) => {
        const q = shape[(at + 1) % shape.length],
          [f, g] = [over(p), over(q)];
        if (f <= 0) kept.push(p);
        if (f * g < 0) kept.push(p.map((c, m) => c + ((q[m] - c) * f) / (f - g)));
      });
      shape = kept;
    }
  return shape
    .map((p) => ({ p, deep: face.half[i] - dot(p, out) }))
    .filter(({ deep }) => deep > 0)
    .map(({ p, deep }) => ({
      point: p.map((c, n) => c + faceAt[n]),
      n: out.map((c) => (k ? c : -c)),
      deep: Math.min(deep, 0.1),
    }));
}
// A turn about one axis (a part's own, in its body), then the body's.
function joined([x, y, z, w], rotation) {
  const i = rotation.findIndex((r) => r);
  if (i < 0) return [x, y, z, w];
  const s = Math.sin(rotation[i] / 2),
    c = Math.cos(rotation[i] / 2),
    [a, b, d] = [0, 1, 2].map((k) => (k === i ? s : 0));
  return [
    w * a + x * c + y * d - z * b,
    w * b - x * d + y * c + z * a,
    w * d + x * b - y * a + z * c,
    w * c - x * a - y * b - z * d,
  ];
}

export class LooseThings {
  // ground: (x, z) => how high the floor is; colliders: walls and furniture ({ x, z, w, d }).
  constructor({ ground = () => 0, colliders = [] } = {}) {
    this.ground = ground;
    this.colliders = colliders;
    this.bodies = [];
    this.left = 0;
  }
  // room: the floor it stays on ({ minX, maxX, minZ, maxZ }).
  add(kind, at, turn = 0, room = null) {
    const body = new Body(kind, at, turn);
    body.room = room;
    this.bodies.push(body);
    return body;
  }
  get meshes() {
    return this.bodies.flatMap((b) => b.meshes);
  }
  // Moves everything on by dt seconds. people: whoever may touch them, { x, y, z, r, vx, vz };
  // one with `push` false stands in the way without knocking things about.
  update(dt, people = []) {
    for (const b of this.bodies)
      if (b.asleep)
        for (const who of people)
          if (
            Math.hypot(who.vx || 0, who.vz || 0) > 0.05 &&
            Math.hypot(b.p[0] - who.x, b.p[2] - who.z) < b.reach + who.r + 0.05 &&
            Math.abs(b.p[1] - who.y) < 2
          )
            b.wake();
    const awake = this.bodies.filter((b) => !b.asleep);
    if (!awake.length) {
      this.left = 0;
      return false;
    }
    this.left = Math.min(this.left + dt, STEP * MOST_STEPS);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.step(people);
    }
    for (const b of awake) b.pose();
    return true;
  }
  step(people) {
    const moving = this.bodies.filter((b) => !b.asleep);
    for (const b of moving) {
      b.v[1] -= GRAVITY * STEP;
      const slower = Math.max(0, 1 - b.spec.drag * STEP),
        // A ball on grass runs down; in the air it spins on.
        rolling = Math.max(0, 1 - (b.touching ? (b.radius ? 1.3 : 2.2) : 0.3) * STEP);
      b.v = b.v.map((n) => n * slower);
      b.w = b.w.map((n) => n * rolling);
      b.touching = false;
    }
    const touches = [];
    for (const b of moving) {
      this.onGround(b, touches);
      this.onWalls(b, touches);
      for (const who of people) this.onPerson(b, who, touches);
    }
    for (const a of moving)
      for (const b of this.bodies) {
        // Two that are both moving meet once, not twice.
        if (a === b || (!b.asleep && this.bodies.indexOf(a) > this.bodies.indexOf(b))) continue;
        const far = a.reach + b.reach;
        if (
          Math.abs(a.p[0] - b.p[0]) < far &&
          Math.abs(a.p[1] - b.p[1]) < far &&
          Math.abs(a.p[2] - b.p[2]) < far
        )
          this.onBody(a, b, touches);
      }
    this.settle(touches);
    for (const b of this.bodies) {
      if (b.asleep) continue;
      const fast = Math.hypot(...b.v),
        most = 9;
      if (fast > most) b.v = b.v.map((n) => (n * most) / fast);
      b.p = b.p.map((n, i) => n + b.v[i] * STEP);
      const [x, y, z, w] = b.q,
        [i, j, k] = b.w.map((n) => (n * STEP) / 2),
        q = [
          x + i * w + j * z - k * y,
          y + j * w + k * x - i * z,
          z + k * w + i * y - j * x,
          w - i * x - j * y - k * z,
        ],
        l = Math.hypot(...q);
      b.q = q.map((n) => n / l);
      const quiet = b.touching && Math.hypot(...b.v) < 0.09 && Math.hypot(...b.w) < 0.5;
      b.still = quiet ? b.still + STEP : 0;
      if (b.still > 0.45) {
        b.asleep = true;
        b.v = [0, 0, 0];
        b.w = [0, 0, 0];
      }
      // Lost under the floor (something was built where it lay): back to where it was put.
      if (!Number.isFinite(l) || !(b.p[1] > this.ground(b.p[0], b.p[2]) - 1.2)) b.reset();
    }
  }
  // A touch: b at `arm` from its middle, pushed along `n`, `deep` metres in. `other` is a body and
  // its arm, or `speed`, how fast what it touches is moving.
  touch(list, b, arm, n, deep, { other = null, otherArm = null, speed = null, grip, bounce } = {}) {
    b.touching = true;
    if (other) other.touching = true;
    list.push({
      b,
      arm,
      n,
      deep,
      other,
      otherArm,
      speed,
      grip: grip ?? b.spec.grip,
      bounce: bounce ?? b.spec.bounce,
      total: 0,
      rub: [0, 0],
    });
  }
  onGround(b, list) {
    const under = b.radius
      ? [[0, -b.radius, 0]]
      : b.p[1] - b.reach > this.ground(b.p[0], b.p[2]) + 0.4
        ? []
        : b.points.map((p) => turned(b.q, p));
    for (const arm of under) {
      const x = b.p[0] + arm[0],
        z = b.p[2] + arm[2],
        deep = this.ground(x, z) - b.p[1] - arm[1];
      if (deep <= 0) continue;
      if (deep < KERB) this.touch(list, b, arm, [0, 1, 0], deep);
      else {
        // It has run into the side of a step: back the way the floor is lower.
        const low = (dx, dz) => this.ground(x + dx, z + dz),
          gx = low(-0.12, 0) - low(0.12, 0),
          gz = low(0, -0.12) - low(0, 0.12),
          l = Math.hypot(gx, gz);
        if (l > 0.01) this.touch(list, b, arm, [gx / l, 0, gz / l], 0.02);
        else this.touch(list, b, arm, [0, 1, 0], KERB);
      }
    }
  }
  onWalls(b, list) {
    const arms = b.radius ? null : b.points.map((p) => turned(b.q, p));
    const wall = (n, deep, arm) => deep > 0 && this.touch(list, b, arm, n, deep, { grip: 0.2 });
    if (b.room) {
      const { minX, maxX, minZ, maxZ } = b.room;
      for (const arm of arms || [[0, 0, 0]]) {
        const x = b.p[0] + arm[0],
          z = b.p[2] + arm[2];
        wall([1, 0, 0], minX - x + b.radius, arm);
        wall([-1, 0, 0], x + b.radius - maxX, arm);
        wall([0, 0, 1], minZ - z + b.radius, arm);
        wall([0, 0, -1], z + b.radius - maxZ, arm);
      }
    }
    for (const c of this.colliders) {
      if (c.disabled) continue;
      const w = c.w / 2,
        d = c.d / 2,
        dx = b.p[0] - c.x,
        dz = b.p[2] - c.z;
      if (Math.abs(dx) > w + b.reach || Math.abs(dz) > d + b.reach) continue;
      if (b.radius) {
        const nx = dx - clamp(dx, -w, w),
          nz = dz - clamp(dz, -d, d),
          l = Math.hypot(nx, nz);
        if (l > 1e-6)
          wall([nx / l, 0, nz / l], b.radius - l, [(-nx / l) * b.radius, 0, (-nz / l) * b.radius]);
        else if (w - Math.abs(dx) < d - Math.abs(dz))
          wall([Math.sign(dx) || 1, 0, 0], w - Math.abs(dx) + b.radius, [0, 0, 0]);
        else wall([0, 0, Math.sign(dz) || 1], d - Math.abs(dz) + b.radius, [0, 0, 0]);
        continue;
      }
      // The side its middle is on, or is nearest to.
      const outX = Math.abs(dx) - w,
        outZ = Math.abs(dz) - d,
        alongX = outX > outZ,
        n = alongX ? [Math.sign(dx) || 1, 0, 0] : [0, 0, Math.sign(dz) || 1];
      for (const arm of arms) {
        const x = dx + arm[0],
          z = dz + arm[2];
        if (Math.abs(x) >= w || Math.abs(z) >= d) continue;
        wall(n, alongX ? w - x * n[0] : d - z * n[2], arm);
      }
    }
  }
  onPerson(b, who, list) {
    const dx = b.p[0] - who.x,
      dz = b.p[2] - who.z;
    if (Math.hypot(dx, dz) > b.reach + who.r || b.p[1] - b.reach > who.y + 1.7) return;
    if (b.p[1] + b.reach < who.y) return;
    // Where on it they touch: its nearest point, no higher than a shin or a knee.
    let arm;
    if (b.radius) {
      const l = Math.hypot(dx, dz) || 1e-6;
      arm = [(-dx / l) * b.radius, 0, (-dz / l) * b.radius];
    } else {
      const local = unturned(b.q, [-dx, 0, -dz]),
        half = b.half;
      arm = turned(
        b.q,
        local.map((n, i) => clamp(n, -half[i], half[i])),
      );
      arm[1] = Math.min(arm[1], who.y + 0.42 - b.p[1]);
    }
    // Something tall is caught near its top, and goes over.
    if (b.half && b.half[1] > b.half[0])
      arm[1] = Math.max(arm[1], Math.min(0.4, b.half[1] * 1.6) - (b.p[1] - who.y));
    const nx = b.p[0] + arm[0] - who.x,
      nz = b.p[2] + arm[2] - who.z,
      l = Math.hypot(nx, nz);
    // Their middle is inside it: straight away from them.
    const n =
        l > 0.02 ? [nx / l, 0, nz / l] : [dx || 1, 0, dz].map((v) => v / (Math.hypot(dx, dz) || 1)),
      deep = who.r - (l > 0.02 ? l : 0);
    if (deep <= 0) return;
    // A box is shoved along at a walk, however fast they run into it.
    const pace = Math.hypot(who.vx || 0, who.vz || 0),
      share = who.push === false ? 0 : b.radius ? 1 : Math.min(1, 2.4 / (pace || 1)),
      speed = [(who.vx || 0) * share, 0, (who.vz || 0) * share],
      closing = dot(speed, n) - dot(b.at(arm), n);
    // A foot that meets a ball sends it off a little faster than it was going, and up.
    if (b.radius && closing > 0.8 && who.push !== false && !(b.kicked > 0)) {
      b.kicked = 0.25;
      b.v[1] += Math.min(2.4, closing * 0.38);
      for (const i of [0, 2]) b.v[i] += n[i] * closing * 1.5;
    }
    this.touch(list, b, arm, n, Math.min(deep, 0.08), { speed, grip: 0.25, bounce: 0.15 });
  }
  onBody(a, b, list) {
    const wake = () => {
      for (const one of [a, b])
        if (one.asleep) {
          const mover = one === a ? b : a;
          if (Math.hypot(...mover.v) > 0.12 || Math.hypot(...mover.w) > 0.6) one.wake();
        }
    };
    // n points from b to a.
    const meet = (point, n, deep) => {
      wake();
      const bounce = Math.min(a.spec.bounce, b.spec.bounce),
        grip = Math.sqrt(a.spec.grip * b.spec.grip);
      this.touch(
        list,
        a,
        point.map((v, i) => v - a.p[i]),
        n,
        deep,
        {
          other: b,
          otherArm: point.map((v, i) => v - b.p[i]),
          grip,
          bounce,
        },
      );
    };
    if (a.radius && b.radius) {
      const d = a.p.map((v, i) => v - b.p[i]),
        l = Math.hypot(...d) || 1e-6,
        deep = a.radius + b.radius - l;
      if (deep > 0) {
        const n = d.map((v) => v / l);
        meet(
          b.p.map((v, i) => v + n[i] * b.radius),
          n,
          deep,
        );
      }
      return;
    }
    if (a.radius || b.radius) {
      const [ball, box] = a.radius ? [a, b] : [b, a],
        middle = box.middle(),
        local = unturned(
          box.q,
          ball.p.map((v, i) => v - middle[i]),
        ),
        near = local.map((v, i) => clamp(v, -box.half[i], box.half[i])),
        gap = local.map((v, i) => v - near[i]),
        l = Math.hypot(...gap);
      if (l >= ball.radius || l < 1e-6) return;
      const out = turned(
          box.q,
          gap.map((v) => v / l),
        ),
        point = turned(box.q, near).map((v, i) => v + middle[i]);
      meet(point, ball === a ? out : out.map((v) => -v), ball.radius - l);
      return;
    }
    for (const { point, n, deep } of boxesTouching(a, b)) meet(point, n, deep);
  }
  // Finds the pushes that stop everything going into what it touches.
  settle(touches) {
    const heft = (b, arm, n) =>
      b && !b.asleep ? b.weigh + dot(cross(b.spun(cross(arm, n)), arm), n) : 0;
    for (const t of touches) {
      const { b, arm, n, other, otherArm } = t,
        tilt = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
        one = cross(n, tilt),
        l = Math.hypot(...one);
      t.sides = [one.map((v) => v / l)];
      t.sides.push(cross(n, t.sides[0]));
      const share = (d) => 1 / (heft(b, arm, d) + heft(other, otherArm, d) || 1);
      t.massN = share(n);
      t.massT = t.sides.map(share);
      const closing = -dot(this.apart(t), n);
      // Real bounces only: at rest, everything would shiver.
      t.goal = Math.max(
        closing > 0.45 ? closing * t.bounce : 0,
        Math.min(1.6, (Math.max(0, t.deep - SLOP) * 0.18) / STEP),
      );
    }
    for (let round = 0; round < ROUNDS; round++)
      for (const t of touches) {
        t.sides.forEach((side, i) => {
          const most = t.grip * t.total,
            before = t.rub[i];
          t.rub[i] = clamp(before - dot(this.apart(t), side) * t.massT[i], -most, most);
          this.shove(t, side, t.rub[i] - before);
        });
        const before = t.total;
        t.total = Math.max(0, before + (t.goal - dot(this.apart(t), t.n)) * t.massN);
        this.shove(t, t.n, t.total - before);
      }
    for (const b of this.bodies) if (b.kicked > 0) b.kicked -= STEP;
  }
  // How fast the two sides of a touch are moving apart.
  apart({ b, arm, other, otherArm, speed }) {
    const v = b.asleep ? [0, 0, 0] : b.at(arm),
      u = speed || (other && !other.asleep ? other.at(otherArm) : [0, 0, 0]);
    return [v[0] - u[0], v[1] - u[1], v[2] - u[2]];
  }
  shove({ b, arm, other, otherArm }, along, amount) {
    if (!amount) return;
    const p = along.map((v) => v * amount);
    if (!b.asleep) b.push(p, arm);
    if (other && !other.asleep)
      other.push(
        p.map((v) => -v),
        otherArm,
      );
  }
}

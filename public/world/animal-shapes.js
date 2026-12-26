// The animals of the detailed renderer (see animal-herd.js): one smooth body each, sculpted from
// rounded limbs and muscles that melt into one another, over a skeleton that bends it
// (animal-motion.js). No WebGL here, so it can be tested in Node.
//
// An animal faces +x with its feet on y = 0 and its left side towards -z, in metres. Its skin is
// the surface of all its `blobs` together; ears, horns, hooves, feathers and hair are added on top.

const { abs, cos, exp, hypot, max, min, PI, pow, sin, sqrt } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => max(0, min(1, t));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v) => {
  const l = hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// What a point of the skin is made of, as the shader reads it.
export const HIDE = { fur: 0, horn: 1, eye: 2, skin: 3, feather: 4, wool: 5, hair: 6 };
// The bones every animal has room for; birds and four-legged animals use the same names.
export const BONES = [
  'body',
  'neck',
  'nape',
  'head',
  'jaw',
  'tail',
  'tail2',
  'tail3',
  'earL',
  'earR',
  'chest',
  ...['foreL', 'foreR', 'hindL', 'hindR'].flatMap((leg) => [leg, leg + '2', leg + '3']),
];
const BONE = Object.fromEntries(BONES.map((name, i) => [name, i]));
// A wing hangs where a bird's front leg would.
BONE.wingL = BONE.foreL;
BONE.wingR = BONE.foreR;

// How far a point is from a limb that tapers from radius r0 at a to r1 at b (negative inside).
function taper(p, blob) {
  const { a, ab, l2, r0, dr, a2, il2, wide } = blob;
  let px = p[0] - a[0],
    py = p[1] - a[1],
    pz = (p[2] - a[2]) / wide;
  if (l2 < 1e-9) return (hypot(px, py, pz) - r0) * min(1, wide);
  const y = px * ab[0] + py * ab[1] + pz * ab[2],
    z = y - l2,
    qx = px * l2 - ab[0] * y,
    qy = py * l2 - ab[1] * y,
    qz = pz * l2 - ab[2] * y,
    x2 = qx * qx + qy * qy + qz * qz,
    y2 = y * y * l2,
    z2 = z * z * l2,
    k = Math.sign(dr) * dr * dr * x2;
  let d;
  if (Math.sign(z) * a2 * z2 > k) d = sqrt(x2 + z2) * il2 - blob.r1;
  else if (Math.sign(y) * a2 * y2 < k) d = sqrt(x2 + y2) * il2 - r0;
  else d = (sqrt(x2 * a2 * il2) + y * dr) * il2 - r0;
  return d * min(1, wide);
}

// Builds one kind of animal: `make(kit)` adds its joints, blobs and extras.
class Kit {
  constructor() {
    this.joints = { body: [0, 0, 0] };
    this.parents = { body: null };
    this.blobs = [];
    this.extra = { position: [], normal: [], tint: [], mixed: [], bone: [], weight: [], index: [] };
    this.look = { coat: 1 };
  }
  joint(name, at, parent = 'body') {
    this.joints[name] = at;
    this.parents[name] = parent;
    return this;
  }
  // What the next shapes look like: coat or patch (the animal's own two colours) or a fixed tint,
  // and what they are made of.
  use(look) {
    this.look = typeof look === 'string' ? { tint: rgb(look) } : look;
    return this;
  }
  // A limb from a to b. melt: how softly it runs into what is there already. bone: what moves it,
  // or two bones it is shared between from one end to the other. wide: thickness across.
  blob(bone, a, b, r0, r1 = r0, { melt = 0.05, wide = 1 } = {}) {
    // Side to side it is worked out as round, then flattened.
    const ab = [b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / wide],
      l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2,
      bones = (Array.isArray(bone) ? bone : [bone, bone]).map((n) => BONE[n]);
    this.blobs.push({
      a,
      b,
      ab,
      l2,
      il2: l2 ? 1 / l2 : 0,
      r0,
      r1,
      dr: r0 - r1,
      a2: l2 - (r0 - r1) ** 2,
      wide,
      melt,
      bones,
      look: this.look,
    });
    return this;
  }
  // The same limb on both sides. Bones ending in L are on the left (-z).
  pair(bone, a, b, r0, r1, options) {
    for (const side of [-1, 1]) {
      const own = (n) => (/L\d?$/.test(n) && side > 0 ? n.replace(/L(\d?)$/, 'R$1') : n),
        at = ([x, y, z]) => [x, y, z * side];
      this.blob(Array.isArray(bone) ? bone.map(own) : own(bone), at(a), at(b), r0, r1, options);
    }
    return this;
  }
  // A leg on both sides: its joints from the hip or shoulder down, and how thick it is at each.
  // points: [shoulder, elbow or stifle, knee or hock, fetlock, toe], as [x, y]; z: how far out.
  leg(name, points, z, thick, { hoof, melt = 0.06, top = 0.12, foot = null, wide = 1 } = {}) {
    const [hip, mid, knee, ankle, toe] = points,
      at = ([x, y], out = z) => [x, y, out];
    for (const [side, sign] of [
      ['L', -1],
      ['R', 1],
    ]) {
      this.joint(name + side, [hip[0], hip[1], sign * z * 0.85]);
      this.joint(name + side + '2', [knee[0], knee[1], sign * z], name + side);
      this.joint(name + side + '3', [ankle[0], ankle[1], sign * z], name + side + '2');
    }
    const own = [name + 'L', name + 'L2', name + 'L3'];
    this.pair(own[0], at(hip, z * 0.82), at(mid, z * 0.98), thick[0], thick[1], {
      melt: top,
      wide: wide * 0.72,
    });
    this.pair([own[0], own[0]], at(mid, z * 0.98), at(knee), thick[1] * 0.92, thick[2], { melt });
    this.pair(own[1], at(knee), at(ankle), thick[2] * 0.88, thick[3], { melt: melt * 0.5 });
    if (foot) this.use(foot);
    this.pair(own[2], at(ankle), at(toe), thick[3] * 1.12, thick[4], { melt: melt * 0.4 });
    if (hoof) this.hoof(own[2], toe, z, hoof);
    return this;
  }
  // --- Added on top of the skin ---------------------------------------------------------------
  // A corner of a surface: where, which way it faces, and the bones that carry it.
  corner(p, n, bones, { shade = 1, look = this.look } = {}) {
    const e = this.extra,
      weights = Array.isArray(bones) ? bones : [[bones, 1]];
    e.position.push(...p);
    e.normal.push(...n);
    e.tint.push(...(look.tint || [0, 0, 0]));
    e.mixed.push(look.coat || 0, look.patch || 0, look.hide || 0, shade);
    for (let i = 0; i < 4; i++) {
      e.bone.push(weights[i] ? BONE[weights[i][0]] : 0);
      e.weight.push(weights[i]?.[1] || 0);
    }
    return e.position.length / 3 - 1;
  }
  sheet(rows, { closed = false, flip = false } = {}) {
    for (let i = 1; i < rows.length; i++)
      for (let j = closed ? 0 : 1; j < rows[i].length; j++) {
        const l = (j || rows[i].length) - 1,
          [a, b, c, d] = [rows[i - 1][l], rows[i - 1][j], rows[i][j], rows[i][l]];
        this.extra.index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
      }
  }
  // A tube along points of [x, y, z, radius]; bones(t) says what carries it along its length.
  tube(points, bones, { sides = 8, flat = 1, up = [0, 1, 0], ridges = 0, shade = () => 1 } = {}) {
    const rows = points.map((p, i) => {
      const t = i / (points.length - 1),
        along = unit(sub(points[min(points.length - 1, i + 1)], points[max(0, i - 1)])),
        side = unit(cross(along, abs(along[1]) > 0.9 ? [1, 0, 0] : up)),
        over = cross(side, along),
        r = p[3] * (1 + ridges * (i % 2 ? 0.5 : -0.5));
      return Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * PI * 2,
          n = add(
            side.map((v) => v * cos(a)),
            over.map((v) => (v * sin(a)) / flat),
          ),
          out = add(
            side.map((v) => v * cos(a) * r),
            over.map((v) => v * sin(a) * r * flat),
          );
        return this.corner(add(p, out), unit(n), typeof bones === 'function' ? bones(t) : bones, {
          shade: shade(t),
        });
      });
    });
    this.sheet(rows, { closed: true });
    return this;
  }
  ball(at, r, bone, { n = 8, squash = [1, 1, 1], shade = 1 } = {}) {
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const p = (i / n) * PI;
      return Array.from({ length: n * 2 }, (__, j) => {
        const a = (j / (n * 2)) * PI * 2,
          d = [sin(p) * cos(a), cos(p), sin(p) * sin(a)];
        return this.corner(
          d.map((v, k) => at[k] + v * r * squash[k]),
          unit(d.map((v, k) => v / squash[k])),
          bone,
          { shade },
        );
      });
    });
    this.sheet(rows, { closed: true });
    return this;
  }
  // A thin curved leaf: an ear or a feather. dir: where it points; face: the way its hollow opens.
  blade(at, dir, face, length, width, bones, options = {}) {
    const { cup = 0.3, curl = 0, inner = null, thick = 0.006, point = 0.8, base = 0.35 } = options,
      steps = options.steps || 7,
      across = 5,
      d = unit(dir),
      side = unit(cross(d, face)),
      out = unit(cross(side, d));
    for (const back of [1, -1]) {
      const look = back < 0 && inner ? inner : this.look,
        rows = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          // Wide part way along and narrowing to its tip.
          w = width * 0.5 * pow(max(0, sin(PI * mix(base * 0.5, 1, pow(t, point)))), 0.75),
          middle = add(add(at, d, length * t), out, curl * length * t * t);
        rows.push(
          Array.from({ length: across }, (_, j) => {
            const u = (j / (across - 1)) * 2 - 1,
              hollow = cup * w * u * u,
              p = add(add(middle, side, u * w), out, hollow + (back < 0 ? thick * 0.5 : 0)),
              n = unit(add(out, side, -u * cup * 1.6)).map((v) => v * -back * -1);
            return this.corner(
              p,
              back > 0 ? n.map((v) => -v) : n,
              typeof bones === 'function' ? bones(t) : bones,
              { look, shade: (back < 0 ? 0.82 : 1) * (0.72 + 0.28 * min(1, t * 3)) },
            );
          }),
        );
      }
      this.sheet(rows, { flip: back < 0 });
    }
    return this;
  }
  // Both sides at once: build(side, own) with side -1 on the left; own('ear') names its bone.
  both(build) {
    for (const side of [-1, 1]) build(side, (name) => name + (side < 0 ? 'L' : 'R'));
    return this;
  }
  eyes([x, y, z], r, { iris = '#2a1a10', lid = 0.8 } = {}) {
    const before = this.look;
    this.both((side) => {
      this.use({ tint: rgb(iris), hide: HIDE.eye });
      this.ball([x, y, z * side], r, 'head', { n: 7 });
      // A rim of skin over and under the eye, so it sits in the face.
      this.use({ tint: [0.07, 0.05, 0.045], hide: HIDE.skin });
      const rim = Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10) * PI * 2;
        return [
          x + cos(a) * r * 1.02,
          y + sin(a) * r * lid,
          (z + r * (0.34 - 0.3 * cos(a) ** 2)) * side,
          r * 0.2,
        ];
      });
      this.tube(rim, 'head', { sides: 5 });
    });
    this.look = before;
    return this;
  }
  ears(at, dir, face, length, width, options = {}) {
    return this.both((side, own) => {
      const flip = ([x, y, z]) => [x, y, z * side];
      if (side > 0 || !this.joints.earL) this.joint(own('ear'), flip(at), 'head');
      this.blade(flip(at), flip(dir), flip(face), length, width, own('ear'), {
        cup: 0.75,
        thick: 0.012,
        inner: { tint: rgb('#c79a8a'), hide: HIDE.skin },
        ...options,
      });
    });
  }
  hoof(own, [x, y], z, [r, high, color = '#2f2a26']) {
    const before = this.look;
    this.use({ tint: rgb(color), hide: HIDE.horn });
    this.both((side) => {
      const bone = side < 0 ? own : own.replace('L', 'R');
      // Two toes, side by side.
      for (const toe of [-1, 1])
        this.tube(
          [
            [x - r * 0.1, high * 1.25, z * side + toe * r * 0.42, r * 0.42],
            [x, high, z * side + toe * r * 0.46, r * 0.62],
            [x + r * 0.22, high * 0.4, z * side + toe * r * 0.48, r * 0.72],
            [x + r * 0.32, 0.004, z * side + toe * r * 0.5, r * 0.8],
            [x + r * 0.32, 0.003, z * side + toe * r * 0.5, 0.001],
          ],
          bone,
          { sides: 9, up: [1, 0, 0], shade: (t) => 0.75 + t * 0.35 },
        );
    });
    this.look = before;
    return this;
  }
  // A horn (or antler tine) through points, thinning to its tip, on both sides.
  horns(points, r, { sides = 8, ridges = 0, tip = 0.12 } = {}) {
    return this.both((side) =>
      this.tube(
        curveThrough(points, points.length * 5).map(([x, y, z], i, all) => [
          x,
          y,
          z * side,
          r * mix(1, tip, pow(i / (all.length - 1), 0.85)),
        ]),
        'head',
        { sides, ridges, shade: (t) => mix(0.75, 1.15, t) },
      ),
    );
  }
  // Strands of hair hanging from a line of points: mane and tail. fall: where each one goes.
  hair(roots, fall, bones, { width = 0.02, look = this.look, seed = 3 } = {}) {
    const rand = dice(seed);
    for (const [i, root] of roots.entries()) {
      const u = i / max(1, roots.length - 1),
        steps = 6,
        path = Array.from({ length: steps + 1 }, (_, k) => fall(root, k / steps, u, rand)),
        w = width * (0.7 + rand() * 0.6),
        tone = 0.72 + rand() * 0.5,
        turn = rand() * PI;
      const rows = path.map((p, k) => {
        const t = k / steps,
          along = unit(sub(path[min(steps, k + 1)], path[max(0, k - 1)])),
          s = unit(cross(along, [cos(turn), 0.2, sin(turn)])),
          n = unit(cross(s, along)),
          half = w * (t < 0.15 ? 0.6 : 1) * (1 - t * t * 0.86);
        return [-1, 1].map((e) =>
          this.corner(add(p, s, half * e), unit(add(n, s, e * 0.8)), bones(u, t), {
            look,
            shade: tone * mix(0.65, 1.12, t),
          }),
        );
      });
      this.sheet(rows);
    }
    return this;
  }
}

// Always the same run of numbers from 0 to 1 for the same seed.
export function dice(seed) {
  let s = (Math.floor(seed * 7919) >>> 0) + 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// A smooth line through points, as `n` + 1 of them.
function curveThrough(points, n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = (i / n) * (points.length - 1),
      k = min(points.length - 2, Math.floor(f)),
      t = f - k,
      [a, b, c, d] = [-1, 0, 1, 2].map((o) => points[max(0, min(points.length - 1, k + o))]);
    return b.map(
      (_, j) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t),
    );
  });
}

// --- The animals ---------------------------------------------------------------------------------
const SKIN = { tint: rgb('#c9968a'), hide: HIDE.skin };
const NOSE = { tint: rgb('#3a2c29'), hide: HIDE.skin };
const COAT = { coat: 1 };
const PATCH = { patch: 1 };
const tail = (k, points, parent = 'body') =>
  points.forEach((p, i) =>
    k.joint('tail' + (i ? i + 1 : ''), p, i ? 'tail' + (i > 1 ? i : '') : parent),
  );
// Which tail bones carry a point t of the way down it.
const tailBones = (t) => {
  const f = clamp01(t) * 2,
    i = min(1, Math.floor(f));
  return [
    ['tail' + (i ? 2 : ''), 1 - (f - i)],
    ['tail' + (i + 2), f - i],
  ];
};
// The neck and head of a four-legged animal: joints, and the points they bend at.
const neck = (k, base, middle, head, jaw) =>
  k
    .joint('neck', base)
    .joint('nape', middle, 'neck')
    .joint('head', head, 'nape')
    .joint('jaw', jaw, 'head');

const MAKE = {
  cow(k) {
    neck(k, [0.55, 1.18, 0], [0.8, 1.27, 0], [1.0, 1.37, 0], [1.08, 1.25, 0]);
    k.joint('chest', [0, 1.0, 0]);
    k.use(COAT)
      .blob('chest', [-0.4, 1.03, 0], [0.36, 1.03, 0], 0.35, 0.34, { wide: 0.9, melt: 0.1 })
      .blob('chest', [-0.22, 0.9, 0], [0.22, 0.87, 0], 0.32, 0.29, { wide: 1.04, melt: 0.12 })
      .blob('body', [-0.66, 1.12, 0], [-0.4, 1.1, 0], 0.24, 0.32, { wide: 0.9, melt: 0.12 })
      .blob('body', [-0.7, 1.33, 0], [0.5, 1.33, 0], 0.05, 0.075, { melt: 0.14 })
      .pair('body', [-0.45, 1.3, 0.19], [-0.72, 1.17, 0.1], 0.06, 0.05, { melt: 0.1 })
      .blob('body', [0.42, 1.03, 0], [0.62, 0.92, 0], 0.31, 0.2, { wide: 0.82, melt: 0.12 })
      .blob(['body', 'neck'], [0.42, 1.14, 0], [0.78, 1.24, 0], 0.27, 0.19, {
        wide: 0.66,
        melt: 0.1,
      })
      .blob(['neck', 'nape'], [0.76, 1.24, 0], [1.0, 1.36, 0], 0.185, 0.135, {
        wide: 0.72,
        melt: 0.06,
      })
      .blob(['body', 'nape'], [0.62, 0.92, 0], [0.98, 1.17, 0], 0.07, 0.045, {
        wide: 0.45,
        melt: 0.1,
      })
      .blob('head', [1.02, 1.38, 0], [1.14, 1.31, 0], 0.125, 0.115, { wide: 0.95, melt: 0.04 })
      .blob('head', [1.0, 1.46, 0], [1.02, 1.47, 0], 0.07, 0.06, { wide: 1.3, melt: 0.05 })
      .blob('head', [1.14, 1.31, 0], [1.36, 1.14, 0], 0.105, 0.082, { wide: 0.92, melt: 0.04 })
      .pair('head', [1.1, 1.36, 0.075], [1.17, 1.33, 0.07], 0.045, 0.03, { melt: 0.04 })
      .blob('jaw', [1.08, 1.24, 0], [1.33, 1.06, 0], 0.075, 0.05, { wide: 0.9, melt: 0.035 });
    k.leg(
      'fore',
      [
        [0.44, 0.98],
        [0.45, 0.72],
        [0.47, 0.4],
        [0.47, 0.13],
        [0.5, 0.07],
      ],
      0.2,
      [0.19, 0.1, 0.058, 0.044, 0.04],
      { hoof: [0.062, 0.07] },
    );
    k.leg(
      'hind',
      [
        [-0.52, 1.02],
        [-0.46, 0.74],
        [-0.66, 0.5],
        [-0.62, 0.14],
        [-0.58, 0.07],
      ],
      0.2,
      [0.27, 0.15, 0.062, 0.046, 0.04],
      { hoof: [0.062, 0.07], top: 0.14 },
    );
    k.use(SKIN)
      .blob('head', [1.37, 1.12, 0], [1.4, 1.1, 0], 0.085, 0.076, { wide: 1.12, melt: 0.03 })
      .blob('body', [-0.36, 0.7, 0], [-0.28, 0.72, 0], 0.14, 0.12, { wide: 1.15, melt: 0.05 });
    for (const x of [-0.42, -0.3])
      k.pair('body', [x, 0.58, 0.075], [x, 0.5, 0.08], 0.022, 0.015, { melt: 0.02 });
    k.use({ tint: [0.05, 0.03, 0.03], hide: HIDE.skin }).both((side) =>
      k.ball([1.455, 1.125, side * 0.05], 0.016, 'head', { n: 5, squash: [0.7, 1, 1] }),
    );
    k.eyes([1.135, 1.355, 0.1], 0.026);
    k.use(COAT).ears([0.99, 1.42, 0.12], [-0.12, -0.12, 1], [0.8, -0.35, 0], 0.22, 0.13);
    k.use({ tint: rgb('#cfc3a4'), hide: HIDE.horn }).horns(
      [
        [0.99, 1.48, 0.09],
        [0.99, 1.52, 0.17],
        [1.03, 1.6, 0.2],
        [1.06, 1.66, 0.17],
      ],
      0.026,
    );
    tail(k, [
      [-0.86, 1.28, 0],
      [-0.92, 0.98, 0],
      [-0.92, 0.72, 0],
    ]);
    k.use(COAT).tube(
      [
        [-0.8, 1.3, 0, 0.045],
        [-0.88, 1.24, 0, 0.035],
        [-0.92, 1.1, 0, 0.024],
        [-0.93, 0.9, 0, 0.018],
        [-0.92, 0.7, 0, 0.015],
      ],
      tailBones,
    );
    tuft(k, [-0.92, 0.72, 0], 0.3, 26, { patch: 1, hide: HIDE.hair });
  },
  horse(k) {
    neck(k, [0.56, 1.5, 0], [0.84, 1.78, 0], [1.03, 2.05, 0], [1.1, 1.94, 0]);
    k.joint('chest', [0, 1.3, 0]);
    k.use(COAT)
      .blob('chest', [-0.36, 1.31, 0], [0.34, 1.3, 0], 0.29, 0.31, { wide: 0.86, melt: 0.12 })
      .blob('chest', [-0.2, 1.24, 0], [0.24, 1.18, 0], 0.26, 0.27, { wide: 0.92, melt: 0.12 })
      .blob('body', [-0.66, 1.38, 0], [-0.4, 1.36, 0], 0.25, 0.29, { wide: 0.92, melt: 0.14 })
      .pair('body', [-0.62, 1.42, 0.12], [-0.72, 1.24, 0.12], 0.17, 0.15, { melt: 0.12 })
      .blob('body', [-0.5, 1.58, 0], [0.42, 1.63, 0], 0.05, 0.08, { melt: 0.14 })
      .blob('body', [0.44, 1.34, 0], [0.64, 1.24, 0], 0.27, 0.19, { wide: 0.86, melt: 0.12 })
      .pair('body', [0.62, 1.22, 0.09], [0.6, 1.1, 0.09], 0.11, 0.08, { melt: 0.08 })
      .blob(['body', 'neck'], [0.42, 1.42, 0], [0.76, 1.68, 0], 0.27, 0.175, {
        wide: 0.6,
        melt: 0.12,
      })
      .blob(['neck', 'nape'], [0.74, 1.67, 0], [1.0, 2.0, 0], 0.18, 0.12, {
        wide: 0.62,
        melt: 0.08,
      })
      .blob(['neck', 'nape'], [0.62, 1.78, 0], [0.95, 2.1, 0], 0.05, 0.045, {
        wide: 0.7,
        melt: 0.1,
      })
      .blob('head', [1.03, 2.04, 0], [1.16, 1.97, 0], 0.115, 0.112, { wide: 0.8, melt: 0.05 })
      .pair('head', [1.09, 1.94, 0.045], [1.13, 1.92, 0.045], 0.078, 0.07, {
        wide: 0.6,
        melt: 0.05,
      })
      .blob('head', [1.16, 1.98, 0], [1.42, 1.7, 0], 0.095, 0.064, { wide: 0.78, melt: 0.05 })
      .blob('head', [1.42, 1.69, 0], [1.46, 1.64, 0], 0.066, 0.056, { wide: 0.95, melt: 0.04 })
      .blob('jaw', [1.13, 1.88, 0], [1.4, 1.63, 0], 0.06, 0.04, { wide: 0.8, melt: 0.04 });
    k.leg(
      'fore',
      [
        [0.44, 1.26],
        [0.46, 0.98],
        [0.5, 0.58],
        [0.5, 0.2],
        [0.55, 0.09],
      ],
      0.17,
      [0.19, 0.115, 0.062, 0.04, 0.04],
      {},
    );
    k.leg(
      'hind',
      [
        [-0.6, 1.3],
        [-0.5, 1.0],
        [-0.74, 0.62],
        [-0.69, 0.2],
        [-0.64, 0.09],
      ],
      0.17,
      [0.26, 0.155, 0.064, 0.042, 0.04],
      { top: 0.14 },
    );
    k.use({ tint: rgb('#3a322c'), hide: HIDE.horn }).both((side) => {
      for (const [bone, x] of [
        ['fore', 0.57],
        ['hind', -0.62],
      ])
        k.tube(
          [
            [x - 0.02, 0.11, side * 0.17, 0.045],
            [x, 0.06, side * 0.17, 0.056],
            [x + 0.015, 0.004, side * 0.17, 0.068],
            [x + 0.015, 0.003, side * 0.17, 0.001],
          ],
          bone + (side < 0 ? 'L3' : 'R3'),
          { sides: 12, up: [1, 0, 0] },
        );
    });
    k.use(NOSE).both((side) =>
      k.ball([1.475, 1.68, side * 0.038], 0.018, 'head', { n: 5, squash: [0.6, 1.2, 0.8] }),
    );
    k.eyes([1.155, 2.01, 0.077], 0.026);
    k.use(COAT).ears([1.0, 2.13, 0.05], [0.1, 1, 0.12], [0.8, 0, 0.5], 0.17, 0.085, { point: 0.7 });
    const crest = curveThrough(
      [
        [0.45, 1.68, 0],
        [0.68, 1.85, 0],
        [0.86, 2.04, 0],
        [1.0, 2.17, 0],
      ],
      74,
    );
    k.hair(
      crest,
      (root, t, u, rand) => {
        // The mane falls to one side, the last of it forward between the ears.
        const long = 0.34 - u * 0.1,
          lock = u > 0.9;
        return [
          root[0] + (lock ? 0.2 * t : -0.05 * t) + (rand() - 0.5) * 0.02,
          root[1] + 0.035 * sin(t * PI) - (lock ? 0.16 : long) * t * t - 0.05 * t,
          root[2] + (lock ? 0.02 : 0.1 * sin(min(1, t * 1.6) * PI * 0.5)) + (rand() - 0.5) * 0.02,
        ];
      },
      (u) =>
        u < 0.5
          ? [
              ['neck', 1 - u],
              ['nape', u],
            ]
          : [
              ['nape', 1.4 - u],
              ['head', u - 0.4],
            ],
      { width: 0.02, look: { patch: 1, hide: HIDE.hair } },
    );
    tail(k, [
      [-0.86, 1.48, 0],
      [-0.98, 1.14, 0],
      [-1.0, 0.8, 0],
    ]);
    k.hair(
      Array.from({ length: 80 }, (_, i) => [
        -0.86 - (i % 5) * 0.006,
        1.5 - (i % 7) * 0.012,
        ((i % 9) - 4) * 0.007,
      ]),
      (root, t, u, rand) => [
        root[0] - 0.14 * sin(min(1, t * 1.5) * PI * 0.5) + (rand() - 0.5) * 0.03,
        root[1] + 0.05 * sin(min(1, t * 3) * PI) - (0.75 + u * 0.2) * t * (0.4 + t * 0.6),
        root[2] + (((u * 13) % 1) - 0.5) * 0.17 * sin(t * PI * 0.7) + (rand() - 0.5) * 0.02,
      ],
      (_, t) => tailBones(t * 0.95),
      { width: 0.022, look: { patch: 1, hide: HIDE.hair }, seed: 9 },
    );
  },
  sheep(k) {
    neck(k, [0.38, 0.86, 0], [0.5, 0.93, 0], [0.6, 1.0, 0], [0.65, 0.92, 0]);
    k.joint('chest', [0, 0.72, 0]);
    k.use({ coat: 1, hide: HIDE.wool })
      .blob('chest', [-0.3, 0.76, 0], [0.24, 0.76, 0], 0.285, 0.275, { wide: 0.95, melt: 0.12 })
      .blob('body', [-0.4, 0.78, 0], [-0.34, 0.74, 0], 0.24, 0.25, { wide: 0.95, melt: 0.12 })
      .blob('body', [0.3, 0.8, 0], [0.36, 0.7, 0], 0.24, 0.2, { wide: 0.9, melt: 0.12 })
      .blob(['body', 'nape'], [0.32, 0.85, 0], [0.54, 0.97, 0], 0.2, 0.135, {
        wide: 0.88,
        melt: 0.09,
      })
      .blob('head', [0.55, 1.07, 0], [0.57, 1.09, 0], 0.075, 0.06, { melt: 0.05 })
      .pair('foreL', [0.27, 0.64, 0.14], [0.28, 0.44, 0.15], 0.13, 0.07, { melt: 0.08 })
      .pair('hindL', [-0.33, 0.66, 0.14], [-0.34, 0.44, 0.15], 0.17, 0.085, { melt: 0.08 });
    k.use(PATCH)
      .blob('head', [0.6, 1.02, 0], [0.7, 0.97, 0], 0.085, 0.072, { wide: 0.9, melt: 0.03 })
      .blob('head', [0.7, 0.97, 0], [0.83, 0.87, 0], 0.07, 0.05, { wide: 0.88, melt: 0.03 })
      .blob('jaw', [0.65, 0.92, 0], [0.8, 0.83, 0], 0.045, 0.034, { wide: 0.9, melt: 0.025 });
    k.leg(
      'fore',
      [
        [0.27, 0.6],
        [0.28, 0.46],
        [0.29, 0.27],
        [0.29, 0.09],
        [0.31, 0.045],
      ],
      0.14,
      [0.09, 0.05, 0.032, 0.026, 0.024],
      { hoof: [0.036, 0.045] },
    );
    k.leg(
      'hind',
      [
        [-0.34, 0.62],
        [-0.32, 0.47],
        [-0.42, 0.33],
        [-0.4, 0.09],
        [-0.375, 0.045],
      ],
      0.14,
      [0.11, 0.06, 0.034, 0.027, 0.024],
      { hoof: [0.036, 0.045] },
    );
    k.use(NOSE).both((side) => k.ball([0.872, 0.875, side * 0.022], 0.01, 'head', { n: 5 }));
    k.eyes([0.688, 1.005, 0.062], 0.017, { iris: '#7a5a2a' });
    k.use(PATCH).ears([0.58, 1.04, 0.08], [-0.15, -0.2, 1], [0.7, -0.5, 0], 0.14, 0.07);
    tail(k, [
      [-0.6, 0.82, 0],
      [-0.66, 0.7, 0],
      [-0.67, 0.58, 0],
    ]);
    k.use({ coat: 1, hide: HIDE.wool })
      .blob(['tail', 'tail2'], [-0.6, 0.84, 0], [-0.66, 0.66, 0], 0.075, 0.06, { melt: 0.06 })
      .blob(['tail2', 'tail3'], [-0.66, 0.66, 0], [-0.67, 0.56, 0], 0.06, 0.04, { melt: 0.03 });
  },
  goat(k) {
    neck(k, [0.32, 0.82, 0], [0.42, 0.94, 0], [0.5, 1.07, 0], [0.54, 1.0, 0]);
    k.joint('chest', [0, 0.72, 0]);
    k.use(COAT)
      .blob('chest', [-0.26, 0.75, 0], [0.2, 0.75, 0], 0.2, 0.195, { wide: 0.88, melt: 0.08 })
      .blob('chest', [-0.16, 0.68, 0], [0.12, 0.67, 0], 0.18, 0.17, { wide: 1.02, melt: 0.08 })
      .blob('body', [-0.36, 0.8, 0], [-0.24, 0.78, 0], 0.15, 0.18, { wide: 0.86, melt: 0.08 })
      .blob('body', [-0.36, 0.93, 0], [0.24, 0.94, 0], 0.03, 0.045, { melt: 0.09 })
      .blob('body', [0.24, 0.75, 0], [0.32, 0.68, 0], 0.17, 0.11, { wide: 0.8, melt: 0.08 })
      .blob(['body', 'nape'], [0.26, 0.8, 0], [0.46, 1.0, 0], 0.145, 0.075, {
        wide: 0.72,
        melt: 0.07,
      })
      .blob('head', [0.49, 1.08, 0], [0.57, 1.05, 0], 0.07, 0.066, { wide: 0.88, melt: 0.03 })
      .blob('head', [0.57, 1.05, 0], [0.71, 0.94, 0], 0.062, 0.042, { wide: 0.85, melt: 0.03 })
      .blob('jaw', [0.54, 1.0, 0], [0.68, 0.9, 0], 0.042, 0.03, { wide: 0.85, melt: 0.025 });
    k.leg(
      'fore',
      [
        [0.24, 0.72],
        [0.25, 0.55],
        [0.26, 0.31],
        [0.26, 0.1],
        [0.285, 0.045],
      ],
      0.115,
      [0.11, 0.06, 0.034, 0.025, 0.023],
      { hoof: [0.034, 0.045] },
    );
    k.leg(
      'hind',
      [
        [-0.3, 0.74],
        [-0.26, 0.55],
        [-0.39, 0.38],
        [-0.36, 0.1],
        [-0.335, 0.045],
      ],
      0.115,
      [0.14, 0.08, 0.036, 0.026, 0.023],
      { hoof: [0.034, 0.045] },
    );
    k.use(NOSE).both((side) => k.ball([0.748, 0.945, side * 0.018], 0.009, 'head', { n: 5 }));
    k.eyes([0.575, 1.08, 0.052], 0.016, { iris: '#b08a3a' });
    k.use(COAT).ears([0.475, 1.1, 0.065], [-0.05, -0.18, 1], [0.8, -0.4, 0], 0.17, 0.07);
    k.use({ tint: rgb('#8f7a5a'), hide: HIDE.horn }).horns(
      [
        [0.49, 1.14, 0.035],
        [0.46, 1.27, 0.05],
        [0.36, 1.36, 0.08],
        [0.23, 1.34, 0.11],
      ],
      0.024,
      { ridges: 0.12 },
    );
    const chin = Array.from({ length: 16 }, (_, i) => [
      0.64 + (i % 4) * 0.012,
      0.885,
      ((i % 5) - 2) * 0.008,
    ]);
    k.hair(
      chin,
      (root, t, u, rand) => [
        root[0] - 0.02 * t + (rand() - 0.5) * 0.012,
        root[1] - 0.17 * t,
        root[2] * (1 - t * 0.6),
      ],
      () => 'jaw',
      { width: 0.012, look: { patch: 1, hide: HIDE.hair } },
    );
    tail(k, [
      [-0.47, 0.9, 0],
      [-0.53, 0.96, 0],
      [-0.55, 1.03, 0],
    ]);
    k.use(COAT)
      .blob(['tail', 'tail2'], [-0.46, 0.89, 0], [-0.54, 0.98, 0], 0.04, 0.035, {
        wide: 1.2,
        melt: 0.04,
      })
      .blob(['tail2', 'tail3'], [-0.54, 0.98, 0], [-0.56, 1.05, 0], 0.035, 0.016, {
        wide: 1.2,
        melt: 0.02,
      });
  },
  deer: (k) => fleet(k, true),
  antelope: (k) => fleet(k, false),
  dog(k) {
    neck(k, [0.3, 0.62, 0], [0.38, 0.7, 0], [0.44, 0.79, 0], [0.5, 0.75, 0]);
    k.joint('chest', [0.05, 0.52, 0]);
    k.use(COAT)
      .blob('chest', [-0.02, 0.51, 0], [0.22, 0.51, 0], 0.135, 0.155, { wide: 0.84, melt: 0.07 })
      .blob('body', [-0.24, 0.56, 0], [0.0, 0.54, 0], 0.115, 0.12, { wide: 0.85, melt: 0.08 })
      .blob('body', [0.2, 0.55, 0], [0.3, 0.52, 0], 0.13, 0.09, { wide: 0.85, melt: 0.07 })
      .blob(['body', 'nape'], [0.22, 0.6, 0], [0.42, 0.77, 0], 0.115, 0.08, {
        wide: 0.85,
        melt: 0.06,
      })
      .blob('head', [0.44, 0.81, 0], [0.5, 0.8, 0], 0.082, 0.072, { wide: 0.95, melt: 0.03 });
    k.use(PATCH)
      .blob('head', [0.52, 0.785, 0], [0.7, 0.75, 0], 0.046, 0.029, { wide: 0.9, melt: 0.03 })
      .blob('jaw', [0.5, 0.755, 0], [0.675, 0.717, 0], 0.028, 0.018, { wide: 0.9, melt: 0.012 })
      .blob('body', [0.3, 0.52, 0], [0.33, 0.6, 0], 0.075, 0.06, { wide: 0.9, melt: 0.05 });
    k.use(COAT);
    k.leg(
      'fore',
      [
        [0.22, 0.5],
        [0.2, 0.38],
        [0.22, 0.2],
        [0.22, 0.05],
        [0.26, 0.025],
      ],
      0.085,
      [0.085, 0.045, 0.028, 0.025, 0.024],
      { foot: PATCH },
    );
    k.use(COAT);
    k.leg(
      'hind',
      [
        [-0.24, 0.53],
        [-0.2, 0.36],
        [-0.32, 0.21],
        [-0.3, 0.05],
        [-0.255, 0.025],
      ],
      0.09,
      [0.115, 0.065, 0.029, 0.026, 0.024],
      { foot: PATCH },
    );
    k.use({ tint: rgb('#1d1816'), hide: HIDE.skin }).ball([0.732, 0.764, 0], 0.017, 'head', {
      n: 6,
      squash: [0.8, 0.8, 1.1],
    });
    k.eyes([0.525, 0.822, 0.046], 0.014, { iris: '#4a2c14' });
    k.use(COAT).ears([0.43, 0.87, 0.05], [0.05, 1, 0.22], [0.8, 0, 0.45], 0.13, 0.085, {
      point: 0.65,
    });
    tail(k, [
      [-0.34, 0.6, 0],
      [-0.48, 0.66, 0],
      [-0.6, 0.76, 0],
    ]);
    k.blob(['tail', 'tail2'], [-0.33, 0.6, 0], [-0.48, 0.66, 0], 0.036, 0.05, { melt: 0.04 }).blob(
      ['tail2', 'tail3'],
      [-0.48, 0.66, 0],
      [-0.62, 0.78, 0],
      0.05,
      0.02,
      { melt: 0.03 },
    );
  },
  rabbit(k) {
    neck(k, [0.1, 0.24, 0], [0.14, 0.28, 0], [0.17, 0.32, 0], [0.22, 0.29, 0]);
    k.joint('chest', [0, 0.18, 0]);
    k.use(COAT)
      .blob('chest', [-0.07, 0.17, 0], [0.08, 0.17, 0], 0.115, 0.085, { wide: 0.88, melt: 0.05 })
      .blob('body', [-0.13, 0.16, 0], [-0.08, 0.18, 0], 0.11, 0.12, { wide: 0.92, melt: 0.05 })
      .blob(['body', 'nape'], [0.07, 0.2, 0], [0.16, 0.29, 0], 0.08, 0.06, { melt: 0.04 })
      .blob('head', [0.17, 0.32, 0], [0.22, 0.31, 0], 0.062, 0.05, { wide: 0.92, melt: 0.02 })
      .blob('head', [0.22, 0.31, 0], [0.265, 0.295, 0], 0.045, 0.03, { wide: 0.95, melt: 0.02 })
      .pair('head', [0.235, 0.285, 0.016], [0.24, 0.285, 0.018], 0.026, 0.024, { melt: 0.015 });
    k.leg(
      'fore',
      [
        [0.09, 0.17],
        [0.08, 0.12],
        [0.1, 0.07],
        [0.11, 0.025],
        [0.15, 0.016],
      ],
      0.045,
      [0.05, 0.03, 0.018, 0.017, 0.016],
      { melt: 0.03, top: 0.05 },
    );
    k.leg(
      'hind',
      [
        [-0.1, 0.17],
        [-0.03, 0.1],
        [-0.14, 0.05],
        [-0.14, 0.03],
        [-0.0, 0.02],
      ],
      0.07,
      [0.1, 0.055, 0.03, 0.024, 0.018],
      { melt: 0.03, top: 0.06 },
    );
    k.use({ tint: rgb('#f1ece2') }).ball([-0.235, 0.2, 0], 0.045, 'tail', { n: 7 });
    k.use(SKIN).ball([0.292, 0.3, 0], 0.009, 'head', { n: 5 });
    k.eyes([0.205, 0.34, 0.048], 0.014);
    k.use(COAT).ears([0.15, 0.37, 0.024], [-0.25, 1, 0.12], [0.55, 0, 0.85], 0.17, 0.058, {
      point: 0.95,
    });
    tail(k, [
      [-0.22, 0.2, 0],
      [-0.24, 0.2, 0],
      [-0.26, 0.2, 0],
    ]);
  },
  kangaroo(k) {
    neck(k, [0.2, 1.12, 0], [0.27, 1.25, 0], [0.33, 1.38, 0], [0.38, 1.32, 0]);
    k.joint('chest', [0.08, 0.95, 0]);
    k.use(COAT)
      .blob('body', [-0.2, 0.62, 0], [-0.04, 0.8, 0], 0.22, 0.2, { wide: 0.92, melt: 0.1 })
      .blob('chest', [-0.04, 0.8, 0], [0.15, 1.05, 0], 0.18, 0.135, { wide: 0.86, melt: 0.1 })
      .blob(['body', 'nape'], [0.15, 1.06, 0], [0.31, 1.34, 0], 0.115, 0.062, {
        wide: 0.84,
        melt: 0.07,
      })
      .blob('head', [0.33, 1.4, 0], [0.4, 1.38, 0], 0.07, 0.062, { wide: 0.88, melt: 0.03 })
      .blob('head', [0.4, 1.38, 0], [0.54, 1.31, 0], 0.056, 0.036, { wide: 0.85, melt: 0.03 })
      .blob('jaw', [0.39, 1.33, 0], [0.52, 1.28, 0], 0.036, 0.025, { wide: 0.85, melt: 0.02 });
    k.leg(
      'fore',
      [
        [0.2, 1.05],
        [0.2, 0.93],
        [0.24, 0.84],
        [0.31, 0.74],
        [0.34, 0.68],
      ],
      0.105,
      [0.055, 0.04, 0.027, 0.023, 0.018],
      { melt: 0.04, top: 0.06, foot: PATCH },
    );
    k.use(COAT);
    // Great springs of hind legs, with long flat feet.
    k.leg(
      'hind',
      [
        [-0.16, 0.62],
        [0.1, 0.44],
        [-0.2, 0.17],
        [-0.17, 0.07],
        [0.2, 0.03],
      ],
      0.14,
      [0.2, 0.105, 0.045, 0.036, 0.024],
      { melt: 0.05, top: 0.12, foot: PATCH, wide: 0.9 },
    );
    k.use(NOSE).ball([0.572, 1.315, 0], 0.02, 'head', { n: 6, squash: [0.7, 0.8, 1.1] });
    k.eyes([0.408, 1.415, 0.05], 0.017);
    k.use(COAT).ears([0.31, 1.46, 0.04], [-0.12, 1, 0.3], [0.8, 0, 0.6], 0.2, 0.085, {
      point: 0.85,
    });
    tail(k, [
      [-0.34, 0.52, 0],
      [-0.62, 0.2, 0],
      [-0.98, 0.07, 0],
    ]);
    k.blob(['tail', 'tail'], [-0.3, 0.56, 0], [-0.5, 0.32, 0], 0.13, 0.085, { melt: 0.09 })
      .blob(['tail', 'tail2'], [-0.5, 0.32, 0], [-0.74, 0.13, 0], 0.085, 0.06, { melt: 0.04 })
      .blob(['tail2', 'tail3'], [-0.74, 0.13, 0], [-1.2, 0.05, 0], 0.06, 0.028, { melt: 0.04 });
  },
  chicken(k) {
    neck(k, [0.1, 0.36, 0], [0.13, 0.42, 0], [0.16, 0.48, 0], [0.2, 0.47, 0]);
    k.joint('chest', [0, 0.28, 0]);
    k.use({ coat: 1, hide: HIDE.feather })
      .blob('chest', [-0.05, 0.28, 0], [0.07, 0.29, 0], 0.115, 0.115, { wide: 0.9, melt: 0.05 })
      .blob('body', [-0.14, 0.33, 0], [-0.05, 0.3, 0], 0.07, 0.11, { wide: 0.85, melt: 0.05 })
      .blob(['body', 'nape'], [0.07, 0.33, 0], [0.15, 0.46, 0], 0.085, 0.042, {
        wide: 0.9,
        melt: 0.05,
      })
      .blob('head', [0.16, 0.485, 0], [0.18, 0.487, 0], 0.041, 0.036, { wide: 0.92, melt: 0.02 });
    bird(k, 'hind', 0.02, 0.2, 0.055, '#c79a45', 0.75);
    wings(k, [0.05, 0.34, 0.09], 0.24, 0.13, { feathers: 5 });
    k.joint('tail', [-0.18, 0.36, 0])
      .joint('tail2', [-0.24, 0.42, 0], 'tail')
      .joint('tail3', [-0.3, 0.48, 0], 'tail2');
    k.use({ patch: 1, hide: HIDE.feather });
    for (let i = 0; i < 9; i++) {
      const u = i / 8 - 0.5;
      k.blade(
        [-0.16, 0.35 + abs(u) * 0.01, u * 0.05],
        [-0.72 - abs(u) * 0.3, 0.95 - abs(u) * 0.8, u * 0.5],
        [0.8, 0.6, u],
        0.21 - abs(u) * 0.05,
        0.05,
        'tail',
        { cup: -0.35, curl: -0.28, thick: 0.004 },
      );
    }
    k.use({ tint: rgb('#b32a22'), hide: HIDE.skin });
    for (let i = 0; i < 5; i++)
      k.ball([0.135 + i * 0.018, 0.522 + [0, 0.012, 0.016, 0.01, 0][i], 0], 0.014, 'head', {
        n: 5,
        squash: [0.8, 1.5, 0.35],
      });
    k.both((side) =>
      k.ball([0.198, 0.447, side * 0.012], 0.014, 'jaw', { n: 6, squash: [0.6, 1.4, 0.45] }),
    );
    k.both((side) =>
      k.ball([0.182, 0.487, side * 0.03], 0.017, 'head', { n: 5, squash: [1, 0.9, 0.35] }),
    );
    k.use({ tint: rgb('#d2a045'), hide: HIDE.horn });
    k.tube(
      [
        [0.2, 0.488, 0, 0.015],
        [0.225, 0.484, 0, 0.01],
        [0.245, 0.474, 0, 0.002],
      ],
      'head',
      { sides: 7 },
    );
    k.tube(
      [
        [0.2, 0.478, 0, 0.01],
        [0.222, 0.474, 0, 0.007],
        [0.236, 0.471, 0, 0.001],
      ],
      'jaw',
      { sides: 7 },
    );
    k.eyes([0.186, 0.494, 0.034], 0.0085, { iris: '#a04a14' });
  },
  duck(k) {
    neck(k, [0.13, 0.27, 0], [0.165, 0.33, 0], [0.18, 0.4, 0], [0.23, 0.39, 0]);
    k.joint('chest', [0, 0.18, 0]);
    k.use({ coat: 1, hide: HIDE.feather })
      .blob('chest', [-0.09, 0.185, 0], [0.09, 0.185, 0], 0.105, 0.1, { wide: 1.02, melt: 0.05 })
      .blob('body', [-0.25, 0.225, 0], [-0.1, 0.2, 0], 0.03, 0.09, { wide: 1.2, melt: 0.05 })
      .blob('body', [0.1, 0.2, 0], [0.14, 0.23, 0], 0.085, 0.07, { melt: 0.05 });
    k.use({ patch: 1, hide: HIDE.feather })
      .blob(['neck', 'nape'], [0.15, 0.285, 0], [0.175, 0.37, 0], 0.045, 0.036, { melt: 0.035 })
      .blob('head', [0.18, 0.41, 0], [0.21, 0.41, 0], 0.05, 0.043, { wide: 0.88, melt: 0.02 });
    bird(k, 'hind', -0.01, 0.14, 0.055, '#d07a26', 0.5, true);
    wings(k, [0.07, 0.24, 0.09], 0.27, 0.12, { feathers: 6 });
    k.joint('tail', [-0.24, 0.23, 0])
      .joint('tail2', [-0.28, 0.25, 0], 'tail')
      .joint('tail3', [-0.32, 0.26, 0], 'tail2');
    k.use({ coat: 1, hide: HIDE.feather });
    for (let i = 0; i < 7; i++) {
      const u = i / 6 - 0.5;
      k.blade(
        [-0.23, 0.225, u * 0.07],
        [-1, 0.42 - abs(u) * 0.3, u * 0.8],
        [0.3, 1, 0],
        0.12,
        0.045,
        'tail',
        { cup: -0.3, thick: 0.004 },
      );
    }
    k.use({ tint: rgb('#d99a2e'), hide: HIDE.horn });
    k.tube(
      [
        [0.235, 0.405, 0, 0.022],
        [0.265, 0.396, 0, 0.022],
        [0.3, 0.389, 0, 0.027],
        [0.32, 0.386, 0, 0.018],
        [0.326, 0.386, 0, 0.002],
      ],
      'head',
      { sides: 10, flat: 0.42 },
    );
    k.tube(
      [
        [0.235, 0.392, 0, 0.018],
        [0.27, 0.383, 0, 0.018],
        [0.305, 0.379, 0, 0.02],
        [0.315, 0.379, 0, 0.002],
      ],
      'jaw',
      { sides: 10, flat: 0.3 },
    );
    k.eyes([0.212, 0.42, 0.037], 0.0085);
  },
};
// Deer and antelope: light bodies on long thin legs.
function fleet(k, antlers) {
  neck(k, [0.42, 1.02, 0], [0.55, 1.2, 0], [0.65, 1.39, 0], [0.7, 1.31, 0]);
  k.joint('chest', [0, 0.92, 0]);
  k.use(COAT)
    .blob('chest', [-0.28, 0.93, 0], [0.26, 0.94, 0], 0.205, 0.215, { wide: 0.86, melt: 0.1 })
    .blob('body', [-0.44, 0.98, 0], [-0.26, 0.97, 0], 0.18, 0.2, { wide: 0.88, melt: 0.1 })
    .blob('body', [-0.42, 1.1, 0], [0.32, 1.13, 0], 0.045, 0.055, { melt: 0.1 })
    .blob('body', [0.32, 0.96, 0], [0.44, 0.9, 0], 0.18, 0.12, { wide: 0.82, melt: 0.09 })
    .blob(['body', 'neck'], [0.34, 1.0, 0], [0.53, 1.17, 0], 0.165, 0.105, {
      wide: 0.72,
      melt: 0.09,
    })
    .blob(['neck', 'nape'], [0.52, 1.16, 0], [0.64, 1.36, 0], 0.105, 0.07, {
      wide: 0.78,
      melt: 0.05,
    })
    .blob('head', [0.65, 1.4, 0], [0.74, 1.37, 0], 0.075, 0.068, { wide: 0.86, melt: 0.035 })
    .blob('head', [0.74, 1.37, 0], [0.9, 1.26, 0], 0.062, 0.038, { wide: 0.82, melt: 0.035 });
  k.use(PATCH)
    .blob('jaw', [0.7, 1.31, 0], [0.86, 1.22, 0], 0.045, 0.028, { wide: 0.82, melt: 0.025 })
    .blob('chest', [-0.16, 0.84, 0], [0.16, 0.82, 0], 0.15, 0.155, { wide: 0.86, melt: 0.08 });
  k.use(COAT);
  k.leg(
    'fore',
    [
      [0.32, 0.9],
      [0.33, 0.7],
      [0.36, 0.4],
      [0.36, 0.12],
      [0.39, 0.05],
    ],
    0.125,
    [0.125, 0.062, 0.034, 0.024, 0.023],
    { hoof: [0.034, 0.05] },
  );
  k.leg(
    'hind',
    [
      [-0.4, 0.95],
      [-0.34, 0.7],
      [-0.52, 0.48],
      [-0.47, 0.12],
      [-0.44, 0.05],
    ],
    0.125,
    [0.175, 0.09, 0.036, 0.025, 0.023],
    { hoof: [0.034, 0.05] },
  );
  k.use(NOSE).ball([0.93, 1.255, 0], 0.024, 'head', { n: 6, squash: [0.7, 0.8, 1.05] });
  k.eyes([0.745, 1.405, 0.053], 0.021);
  k.use(COAT).ears(
    [0.63, 1.45, 0.06],
    [-0.35, 0.75, 0.75],
    [0.8, 0.1, 0.35],
    antlers ? 0.2 : 0.17,
    0.09,
  );
  if (antlers) {
    k.use({ tint: rgb('#a8906c'), hide: HIDE.horn })
      .horns(
        [
          [0.67, 1.46, 0.035],
          [0.62, 1.58, 0.1],
          [0.52, 1.74, 0.2],
          [0.56, 1.94, 0.24],
          [0.68, 2.03, 0.2],
        ],
        0.019,
        { sides: 7 },
      )
      .horns(
        [
          [0.645, 1.52, 0.07],
          [0.74, 1.57, 0.1],
          [0.8, 1.66, 0.11],
        ],
        0.013,
        { sides: 6 },
      )
      .horns(
        [
          [0.52, 1.74, 0.2],
          [0.62, 1.79, 0.24],
          [0.68, 1.88, 0.24],
        ],
        0.012,
        { sides: 6 },
      )
      .horns(
        [
          [0.54, 1.86, 0.23],
          [0.45, 1.95, 0.27],
          [0.43, 2.04, 0.27],
        ],
        0.011,
        { sides: 6 },
      );
  } else
    k.use({ tint: rgb('#3f362b'), hide: HIDE.horn }).horns(
      [
        [0.665, 1.46, 0.035],
        [0.6, 1.6, 0.06],
        [0.5, 1.76, 0.11],
        [0.5, 1.93, 0.12],
        [0.56, 2.05, 0.09],
      ],
      0.021,
      { ridges: 0.16 },
    );
  tail(k, [
    [-0.6, 1.06, 0],
    [-0.66, 0.99, 0],
    [-0.68, 0.9, 0],
  ]);
  k.use({ tint: rgb('#efe6d6') }).blob(
    ['tail', 'tail2'],
    [-0.6, 1.02, 0],
    [-0.65, 0.95, 0],
    0.045,
    0.04,
    { melt: 0.03 },
  );
  k.use(COAT).blob(['tail', 'tail3'], [-0.61, 1.06, 0], [-0.68, 0.9, 0], 0.04, 0.02, {
    melt: 0.02,
  });
}
// The scaly legs and toes of a bird.
function bird(k, name, x, hip, z, color, thick, webbed = false) {
  const shin = hip * 0.5;
  k.use({ coat: 1, hide: HIDE.feather });
  k.both((side, own) => {
    const b = own(name),
      at = z * side;
    k.joint(b, [x, hip, at * 0.9])
      .joint(b + '2', [x - 0.015, shin, at], b)
      .joint(b + '3', [x, 0.02, at], b + '2');
    k.blob(
      b,
      [x + 0.01, hip + 0.02, at * 0.9],
      [x - 0.01, shin + 0.02, at],
      0.055 * thick + 0.01,
      0.016,
      { melt: 0.04 },
    );
  });
  k.use({ tint: rgb(color), hide: HIDE.horn });
  k.both((side, own) => {
    const b = own(name),
      at = z * side,
      r = 0.0105 * (0.6 + thick * 0.5);
    k.tube(
      [
        [x - 0.01, shin + 0.03, at, r],
        [x - 0.015, shin, at, r * 1.25],
        [x - 0.012, shin - 0.01, at, r],
      ],
      [
        [b, 0.5],
        [b + '2', 0.5],
      ],
      { sides: 7, up: [1, 0, 0] },
    );
    k.tube(
      [
        [x - 0.015, shin, at, r * 1.1],
        [x, 0.02, at, r],
        [x, 0.012, at, r * 1.2],
      ],
      b + '2',
      { sides: 7, up: [1, 0, 0] },
    );
    const toes = webbed ? [-0.5, 0, 0.5] : [-0.62, 0, 0.62];
    for (const a of [...toes, PI]) {
      const l = a === PI ? 0.035 : 0.075;
      k.tube(
        [
          [x, 0.014, at, r],
          [x + cos(a) * l * 0.5, 0.011, at + sin(a) * l * 0.5, r * 0.8],
          [x + cos(a) * l, 0.005, at + sin(a) * l, r * 0.35],
        ],
        b + '3',
        { sides: 6 },
      );
    }
    if (webbed)
      for (let i = 0; i < 2; i++)
        k.sheet(
          [0.12, 1].map((t) =>
            [toes[i], (toes[i] + toes[i + 1]) / 2, toes[i + 1]].map((a, j) =>
              k.corner(
                [x + cos(a) * t * (j === 1 ? 0.062 : 0.074), 0.009, at + sin(a) * t * 0.074],
                [0, 1, 0],
                b + '3',
                { shade: 0.9 },
              ),
            ),
          ),
        );
  });
}
// Folded wings: a rounded shoulder with long feathers laid over one another behind it.
function wings(k, [x, y, z], length, high, { feathers }) {
  k.both((side, own) => {
    const bone = own('fore');
    k.joint(bone, [x, y, z * side])
      .joint(bone + '2', [x - 0.05, y, z * side], bone)
      .joint(bone + '3', [x - 0.1, y, z * side], bone + '2');
    k.use({ coat: 0.6, patch: 0.4, hide: HIDE.feather });
    k.ball([x - length * 0.27, y - high * 0.16, z * side * 0.97], 1, bone, {
      n: 9,
      squash: [length * 0.42, high * 0.46, 0.03],
    });
    k.use({ patch: 1, hide: HIDE.feather });
    for (let i = 0; i < feathers; i++) {
      const u = i / (feathers - 1);
      k.blade(
        [x - length * 0.32, y - high * (0.02 + u * 0.36), (z + 0.016 - u * 0.006) * side],
        [-1, 0.06 - u * 0.12, -0.16 * side],
        [0, 0.1, side],
        length * (0.74 - u * 0.2),
        high * 0.34,
        bone,
        { cup: -0.25, thick: 0.004, point: 0.6 },
      );
    }
  });
}
// The brush at the end of a tail.
function tuft(k, [x, y, z], long, count, look) {
  k.hair(
    Array.from({ length: count }, (_, i) => [
      x + cos(i * 2.4) * 0.012,
      y + 0.05 - (i % 4) * 0.02,
      z + sin(i * 2.4) * 0.012,
    ]),
    (root, t, u, rand) => [
      root[0] + (root[0] - x) * 2.4 * sin(t * PI * 0.8) + (rand() - 0.5) * 0.012,
      root[1] - long * t * (0.8 + u * 0.3),
      root[2] + (root[2] - z) * 2.4 * sin(t * PI * 0.8) + (rand() - 0.5) * 0.012,
    ],
    () => 'tail3',
    { width: 0.014, look },
  );
}
export const ANIMAL_KINDS = Object.keys(MAKE);

const kits = new Map();
// An animal's skeleton: where its joints are and what each hangs from.
export function animalFrame(kind) {
  if (!kits.has(kind)) {
    const kit = new Kit();
    MAKE[kind](kit);
    const joints = BONES.map((name) => kit.joints[name] || null),
      parents = BONES.map((name) => (kit.parents[name] ? BONE[kit.parents[name]] : -1));
    kits.set(kind, { kit, joints, parents });
  }
  return kits.get(kind);
}

// The skin of everything in a kit's blobs, as a net of squares `cell` metres apart pulled onto the
// surface. Only the neighbourhood of the surface is worked out.
function skin({ blobs }, cell) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const b of blobs)
    for (const [p, r] of [
      [b.a, b.r0],
      [b.b, b.r1],
    ])
      for (let i = 0; i < 3; i++) {
        const reach = r * (i === 2 ? b.wide : 1) + cell * 3 + 0.02;
        lo[i] = min(lo[i], p[i] - reach);
        hi[i] = max(hi[i], p[i] + reach);
      }
  const BLOCK = 4,
    n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell / BLOCK) * BLOCK + 1),
    at = (i, j, k) => (i * n[1] + j) * n[2] + k,
    field = new Float32Array(n[0] * n[1] * n[2]).fill(1),
    p = [0, 0, 0];
  const melted = Math.max(...blobs.map((b) => b.melt)),
    distance = (q, list = blobs) => {
      let d = 1e3;
      for (const b of list) {
        const e = taper(q, b),
          h = max(b.melt - abs(d - e), 0) / b.melt;
        d = min(d, e) - h * h * b.melt * 0.25;
      }
      return d;
    };
  // Blocks the surface may pass through, each with the few blobs that reach it.
  const reach = (cell * BLOCK * sqrt(3)) / 2,
    close = new Map();
  for (let i = 0; i < n[0] - 1; i += BLOCK)
    for (let j = 0; j < n[1] - 1; j += BLOCK)
      for (let k = 0; k < n[2] - 1; k += BLOCK) {
        [i, j, k].forEach((v, axis) => (p[axis] = lo[axis] + (v + BLOCK / 2) * cell));
        let closest = 1e3;
        const near = blobs.filter((b) => {
          const d = taper(p, b);
          closest = min(closest, d);
          return d < reach * 1.8 + melted;
        });
        if (closest > reach * 1.8 + melted * 0.25 || !near.length) continue;
        const deep = closest < -reach * 2.4;
        if (!deep) close.set(at(i, j, k), near);
        for (let a = i; a <= i + BLOCK; a++)
          for (let b = j; b <= j + BLOCK; b++)
            for (let c = k; c <= k + BLOCK; c++) {
              if (deep) {
                field[at(a, b, c)] = -1;
                continue;
              }
              p[0] = lo[0] + a * cell;
              p[1] = lo[1] + b * cell;
              p[2] = lo[2] + c * cell;
              field[at(a, b, c)] = distance(p, near);
            }
      }
  const slope = (q, list, e = cell * 0.5) => {
    const d = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const v = q[i];
      q[i] = v + e;
      d[i] = distance(q, list);
      q[i] = v - e;
      d[i] -= distance(q, list);
      q[i] = v;
    }
    return unit(d);
  };
  // One point in each small cube the surface crosses, then a square across each crossed edge.
  const points = [],
    lists = [],
    index = [],
    start = (v) => v - (v % BLOCK),
    ids = new Int32Array(field.length).fill(-1);
  for (let i = 0; i < n[0] - 1; i++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let k = 0; k < n[2] - 1; k++) {
        let inside = 0;
        const v = [];
        for (let c = 0; c < 8; c++) {
          v[c] = field[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
          if (v[c] < 0) inside++;
        }
        if (!inside || inside === 8) continue;
        const sum = [0, 0, 0];
        let count = 0;
        for (let c = 0; c < 8; c++)
          for (let axis = 0; axis < 3; axis++) {
            const e = c | (1 << axis);
            if (e === c || v[c] < 0 === v[e] < 0) continue;
            const t = v[c] / (v[c] - v[e]);
            for (let a = 0; a < 3; a++) sum[a] += ((c >> a) & 1) + (a === axis ? t : 0);
            count++;
          }
        const q = [i, j, k].map((o, a) => lo[a] + (o + sum[a] / count) * cell);
        ids[at(i, j, k)] = points.length;
        points.push(q);
        lists.push(close.get(at(start(i), start(j), start(k))) || blobs);
      }
  for (let i = 1; i < n[0] - 1; i++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let k = 1; k < n[2] - 1; k++) {
        const here = field[at(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const there = field[at(i + (axis === 0), j + (axis === 1), k + (axis === 2))] < 0;
          if (here === there) continue;
          const u = (axis + 1) % 3,
            v = (axis + 2) % 3,
            id = (du, dv) => {
              const c = [i, j, k];
              c[u] -= du;
              c[v] -= dv;
              return ids[at(c[0], c[1], c[2])];
            },
            q = [id(0, 0), id(1, 0), id(1, 1), id(0, 1)];
          if (q.some((id) => id < 0)) continue;
          index.push(
            ...(here ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]),
          );
        }
      }
  const normals = points.map((q, i) => {
    // Pulled the last little way onto the surface itself.
    const out = slope(q, lists[i]),
      d = max(-cell, min(cell, distance(q, lists[i])));
    for (let a = 0; a < 3; a++) q[a] -= out[a] * d;
    return slope(q, lists[i]);
  });
  return { points, normals, lists, index, distance };
}

const shapes = new Map();
// Everything needed to draw a kind of animal: `fine` close up, coarser from afar. The attributes
// are position, normal, tint (colour), mixed (share of coat and patch, what it is made of, shade),
// and four bones with their weights.
export function animalShape(kind, fine = true) {
  const id = kind + (fine ? '' : ':far');
  if (shapes.has(id)) return shapes.get(id);
  const { kit } = animalFrame(kind),
    long = Math.max(...kit.blobs.map((b) => b.a[0])) - Math.min(...kit.blobs.map((b) => b.a[0])),
    { points, normals, lists, index, distance } = skin(kit, max(0.0055, long / (fine ? 66 : 32))),
    { extra } = kit,
    count = points.length + extra.position.length / 3,
    out = {
      position: new Float32Array(count * 3),
      normal: new Float32Array(count * 3),
      tint: new Float32Array(count * 3),
      mixed: new Float32Array(count * 4),
      bone: new Uint8Array(count * 4),
      weight: new Float32Array(count * 4),
      index: new Uint32Array(index.length + extra.index.length),
      size: long,
    };
  points.forEach((p, i) => {
    // The blobs a point lies on or near share it out: its bones and its colour.
    const share = new Float32Array(BONES.length),
      tint = [0, 0, 0],
      d = lists[i].map((b) => taper(p, b)),
      least = Math.min(...d);
    let coat = 0,
      patch = 0,
      total = 0,
      hide = 0,
      most = 0;
    lists[i].forEach((b, k) => {
      const w = exp(-(d[k] - least) / max(0.012, b.melt * 0.42));
      if (w < 0.02) return;
      const along = b.l2
          ? clamp01(
              ((p[0] - b.a[0]) * b.ab[0] +
                (p[1] - b.a[1]) * b.ab[1] +
                ((p[2] - b.a[2]) / b.wide) * b.ab[2]) /
                b.l2,
            )
          : 0,
        t = smooth(0.1, 0.9, along);
      share[b.bones[0]] += w * (1 - t);
      share[b.bones[1]] += w * t;
      // Colours change over a shorter way than bones do.
      const c = w ** 3;
      total += c;
      coat += c * (b.look.coat || 0);
      patch += c * (b.look.patch || 0);
      if (b.look.tint) for (let a = 0; a < 3; a++) tint[a] += c * b.look.tint[a];
      if (c > most) {
        most = c;
        hide = b.look.hide || 0;
      }
    });
    const order = [...share.keys()].sort((a, b) => share[b] - share[a]).slice(0, 4),
      sum = order.reduce((s, b) => s + share[b], 0);
    out.position.set(p, i * 3);
    out.normal.set(normals[i], i * 3);
    out.tint.set(
      tint.map((v) => v / total),
      i * 3,
    );
    // Creases and the underside are darker: how open the air is a little way out.
    const n = normals[i],
      open =
        [0.03, 0.08, 0.17].reduce(
          (s, r) => s + clamp01(distance(add(p, n, r * long)) / (r * long)),
          0,
        ) / 3;
    out.mixed.set([coat / total, patch / total, hide, mix(0.42, 1, open)], i * 4);
    order.forEach((b, j) => {
      out.bone[i * 4 + j] = b;
      out.weight[i * 4 + j] = share[b] / sum;
    });
  });
  const first = points.length;
  for (const name of ['position', 'normal', 'tint', 'mixed', 'bone', 'weight'])
    out[name].set(extra[name], first * (['position', 'normal', 'tint'].includes(name) ? 3 : 4));
  out.index.set(index);
  out.index.set(
    extra.index.map((i) => i + first),
    index.length,
  );
  shapes.set(id, out);
  return out;
}

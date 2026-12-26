import * as THREE from '../../vendor/three.module.min.js';

// Shapes for the realm around the town (realm-scene.js) and each city's great building
// (landmarks.js), written straight into vertex lists: no files to download. Every vertex carries
// its colour, how brightly it glows, what it is made of (MATTER), how it moves in the wind and how
// much lantern light falls on it. Lengths are metres; y is up; a shape's front faces +z.

export const MATTER = {
  stone: 0,
  gold: 1,
  window: 2,
  roof: 3,
  crystal: 4,
  rock: 5,
  moss: 6,
  leaf: 7,
  cloth: 8,
  bark: 9,
  petal: 10,
  wood: 11,
  earth: 12,
  lava: 13,
  rune: 14,
  metal: 15,
  tile: 16,
  panel: 17,
  plaster: 18,
  tower: 19,
  // See-through, drawn after everything solid.
  glass: 20,
  fall: 21,
  holo: 22,
  stream: 23,
  lake: 24,
};
const CLEAR = 20;
// The longest fall there is, in seconds: how a fall's points carry their time (waterfall()).
export const FALL_SECONDS = 5;
// A line of points made into a smooth one, with `n` steps between each two.
function smoothLine(points, n) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      (k) => points[Math.max(0, Math.min(points.length - 1, i + k))],
    );
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push(
        b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] -
                a[k] +
                t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
        ),
      );
    }
  }
  return [...out, points.at(-1)];
}

const TAU = Math.PI * 2;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const lerp = (a, b, t) => a + (b - a) * t;

// The same numbers every time for the same seed.
export function dice(seed) {
  let value = Math.abs(Math.round(seed)) + 11;
  return () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Smooth noise in three dimensions, 0 to 1.
export function noise(x, y, z) {
  const i = [Math.floor(x), Math.floor(y), Math.floor(z)],
    f = [x - i[0], y - i[1], z - i[2]].map((t) => t * t * (3 - 2 * t)),
    at = (a, b, c) => {
      const n = Math.sin((i[0] + a) * 127.1 + (i[1] + b) * 311.7 + (i[2] + c) * 74.7) * 43758.5453;
      return n - Math.floor(n);
    },
    row = (b, c) => lerp(at(0, b, c), at(1, b, c), f[0]);
  return lerp(lerp(row(0, 0), row(1, 0), f[1]), lerp(row(0, 1), row(1, 1), f[1]), f[2]);
}
export const rough = (x, y, z) =>
  noise(x, y, z) * 0.55 +
  noise(x * 2.1 + 9, y * 2.1, z * 2.1) * 0.28 +
  noise(x * 4.3, y * 4.3 + 5, z * 4.3) * 0.17;

// An arch's outline from its left foot over the top to its right foot.
export function archLine(w, h, style = 'gothic', steps = 7) {
  const r = w / 2,
    out = [];
  if (style === 'flat')
    return [
      [-r, 0],
      [-r, h],
      [r, h],
      [r, 0],
    ];
  if (style === 'trapezoid')
    return [
      [-r, 0],
      [-r * 0.72, h],
      [r * 0.72, h],
      [r, 0],
    ];
  if (style === 'triangle')
    return [
      [-r, 0],
      [0, h],
      [r, 0],
    ];
  if (style === 'horseshoe') {
    // More than half a circle, pinched in at the springing.
    const cy = h - r;
    out.push([-r * 0.8, 0], [-r * 0.8, Math.max(0.05, cy - r * 0.6)]);
    for (let i = 0; i <= steps * 2; i++) {
      const a = Math.PI + 0.64 - ((Math.PI + 1.28) * i) / (steps * 2);
      out.push([Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    out.push([r * 0.8, Math.max(0.05, cy - r * 0.6)], [r * 0.8, 0]);
    return out;
  }
  const rise = style === 'round' ? r : style === 'ogee' ? w * 0.85 : w * 0.95,
    spring = Math.max(0, h - rise);
  const side = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (style === 'round')
      side.push([-Math.cos((t * Math.PI) / 2) * r, Math.sin((t * Math.PI) / 2) * rise]);
    else if (style === 'ogee')
      side.push([-r * (1 - t) * (1 - 0.35 * Math.sin(t * TAU)), rise * (t * 0.75 + 0.25 * t ** 4)]);
    else {
      // Two arcs, each struck from the far foot.
      const a = (t * Math.PI) / 3;
      side.push([r - Math.cos(a) * w, (Math.sin(a) / 0.866) * rise]);
    }
  }
  for (const [x, y] of side) out.push([x, spring + y]);
  if (spring > 0) out.unshift([-r, 0]);
  for (const [x, y] of side.slice(0, -1).reverse()) out.push([-x, spring + y]);
  if (spring > 0) out.push([r, 0]);
  return out;
}

export class Sculptor {
  constructor() {
    this.solid = { position: [], normal: [], color: [], matter: [] };
    this.clear = { position: [], normal: [], color: [], matter: [] };
    // Lanterns and lit windows, whose light is painted onto the stone around them (geometry()).
    this.lights = [];
    // Pieces that turn, rise or swing on their own: { matrix, motion, sculptor }.
    this.parts = [];
    // Where water lands: [x, y, z, width, which way it runs in x and z, how far it dropped].
    this.falls = [];
    // How brightly plants shine by themselves (scenes.js: magic).
    this.shine = 1;
    // Columns: x axis, y axis, z axis, origin.
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    this.paint('stone', '#3a3440');
  }
  // What the shapes that follow are made of. sway: how far wind moves it; phase: 0–1.
  paint(kind, color = '#ffffff', { glow = 0, sway = 0, phase = 0 } = {}) {
    const [r, g, b] = Array.isArray(color) ? color : hex(color);
    this.look = { kind: MATTER[kind], r, g, b, glow, sway, phase };
    this.out = this.look.kind >= CLEAR ? this.clear : this.solid;
    return this;
  }
  // Runs fn with the origin moved, turned about y, tilted (about x, then z) and scaled.
  at(x, y, z, { turn = 0, tilt = 0, lean = 0, scale = 1 } = {}, fn) {
    const old = this.m,
      cy = Math.cos(turn),
      sy = Math.sin(turn),
      cx = Math.cos(tilt),
      sx = Math.sin(tilt),
      cz = Math.cos(lean),
      sz = Math.sin(lean),
      // Ry * Rx * Rz
      r = [
        cy * cz + sy * sx * sz,
        cx * sz,
        -sy * cz + cy * sx * sz,
        -cy * sz + sy * sx * cz,
        cx * cz,
        sy * sz + cy * sx * cz,
        sy * cx,
        -sx,
        cy * cx,
      ].map((v) => v * scale),
      axis = (a, b, c) => [
        old[0] * a + old[3] * b + old[6] * c,
        old[1] * a + old[4] * b + old[7] * c,
        old[2] * a + old[5] * b + old[8] * c,
      ];
    this.m = [
      ...axis(r[0], r[1], r[2]),
      ...axis(r[3], r[4], r[5]),
      ...axis(r[6], r[7], r[8]),
      ...axis(x, y, z).map((v, i) => v + old[9 + i]),
    ];
    fn(this);
    this.m = old;
    return this;
  }
  // Repeats fn n times around the middle, facing outwards.
  ring(n, radius, y, fn, { turn = 0, from = 0, to = n } = {}) {
    for (let i = from; i < to; i++) {
      const a = turn + (i / n) * TAU;
      this.at(Math.sin(a) * radius, y, Math.cos(a) * radius, { turn: a }, () => fn(i, a));
    }
    return this;
  }
  // A piece with its own motion: { spin: [x, y, z] turns a second, bob: [metres, seconds],
  // swing: [radians, seconds, 'x' | 'z'], phase }.
  part(x, y, z, motion, fn) {
    this.at(x, y, z, {}, () => {
      const m = this.m,
        child = new Sculptor();
      child.look = this.look;
      child.shine = this.shine;
      child.out = child.look.kind >= CLEAR ? child.clear : child.solid;
      fn(child);
      this.parts.push({
        // prettier-ignore
        matrix: new THREE.Matrix4().set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1),
        motion,
        sculptor: child,
      });
    });
    return this;
  }
  place([x, y, z]) {
    const m = this.m;
    return [
      m[0] * x + m[3] * y + m[6] * z + m[9],
      m[1] * x + m[4] * y + m[7] * z + m[10],
      m[2] * x + m[5] * y + m[8] * z + m[11],
    ];
  }
  point(p, n, shade = 1, sway = this.look.sway, phase = this.look.phase, extra = 0) {
    const m = this.m,
      { kind, r, g, b, glow } = this.look,
      { position, normal, color, matter } = this.out;
    position.push(
      m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9],
      m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10],
      m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11],
    );
    normal.push(
      m[0] * n[0] + m[3] * n[1] + m[6] * n[2],
      m[1] * n[0] + m[4] * n[1] + m[7] * n[2],
      m[2] * n[0] + m[5] * n[1] + m[8] * n[2],
    );
    color.push(r * shade, g * shade, b * shade, glow * 255);
    matter.push(kind, sway * 255, phase * 255, extra * 255);
  }
  light(x, y, z, power = 1, reach = 7) {
    this.lights.push([...this.place([x, y, z]), power, reach]);
    return this;
  }
  tri(a, b, c, { shades = [1, 1, 1], n = unit(cross(sub(b, a), sub(c, a))) } = {}) {
    this.point(a, n, shades[0]);
    this.point(b, n, shades[1]);
    this.point(c, n, shades[2]);
    return this;
  }
  quad(a, b, c, d, { shades = [1, 1, 1, 1], n } = {}) {
    const face = n || unit(cross(sub(c, a), sub(d, b)));
    this.tri(a, b, c, { n: face, shades: [shades[0], shades[1], shades[2]] });
    this.tri(a, c, d, { n: face, shades: [shades[0], shades[2], shades[3]] });
    return this;
  }
  // A box standing on (x, y, z). top: how wide the top is of the base; dark: shading at its foot.
  box(x, y, z, w, h, d, { top = 1, topD = top, dark = 0.72 } = {}) {
    const a = w / 2,
      c = d / 2,
      b = a * top,
      e = c * topD,
      lo = [
        [x - a, y, z + c],
        [x + a, y, z + c],
        [x + a, y, z - c],
        [x - a, y, z - c],
      ],
      hi = [
        [x - b, y + h, z + e],
        [x + b, y + h, z + e],
        [x + b, y + h, z - e],
        [x - b, y + h, z - e],
      ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(lo[i], lo[j], hi[j], hi[i], { shades: [dark, dark, 1, 1] });
    }
    this.quad(hi[0], hi[1], hi[2], hi[3]);
    return this;
  }
  // A many-sided column, or a cone when r1 is 0.
  prism(x, y, z, n, r0, r1, h, { turn = 0, dark = 0.72, cap = true, smooth = false } = {}) {
    const slope = (r0 - r1) / (h || 1),
      corner = (i) => {
        const a = turn + ((i + 0.5) / n) * TAU;
        return [Math.sin(a), Math.cos(a)];
      };
    for (let i = 0; i < n; i++) {
      const [s, c] = corner(i),
        [s2, c2] = corner(i + 1),
        a = [x + s * r0, y, z + c * r0],
        b = [x + s2 * r0, y, z + c2 * r0],
        e = [x + s2 * r1, y + h, z + c2 * r1],
        f = [x + s * r1, y + h, z + c * r1];
      if (smooth) {
        const na = unit([s, slope, c]),
          nb = unit([s2, slope, c2]);
        for (const [p, m, k] of [
          [a, na, dark],
          [b, nb, dark],
          [e, nb, 1],
          [a, na, dark],
          [e, nb, 1],
          [f, na, 1],
        ])
          this.point(p, m, k);
      } else {
        const face = unit([(s + s2) / 2, slope * Math.cos(Math.PI / n), (c + c2) / 2]);
        this.tri(a, b, e, { n: face, shades: [dark, dark, 1] });
        if (r1 > 0) this.tri(a, e, f, { n: face, shades: [dark, 1, 1] });
      }
      if (cap && r1 > 0) this.tri([x, y + h, z], f, e, { n: [0, 1, 0] });
    }
    return this;
  }
  // A shape turned on a lathe: profile is [radius, height] from the bottom up. ribs: how many
  // swellings run round it, and how deep.
  lathe(x, y, z, profile, n = 24, { ribs = 0, depth = 0.08, dark = 1, smooth = true } = {}) {
    const wave = (a) => (ribs ? 1 - depth * (0.5 + 0.5 * Math.cos(a * ribs)) : 1),
      slope = profile.map((p, i) => {
        const [a, b] = [profile[Math.max(0, i - 1)], profile[Math.min(profile.length - 1, i + 1)]];
        return unit([b[1] - a[1], a[0] - b[0], 0]);
      });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        b = ((i + 1) / n) * TAU;
      for (let j = 0; j < profile.length - 1; j++) {
        const at = (angle, k) => {
            const r = profile[k][0] * wave(angle);
            return [x + Math.sin(angle) * r, y + profile[k][1], z + Math.cos(angle) * r];
          },
          nm = (angle, k) => [
            Math.sin(angle) * slope[k][0],
            slope[k][1],
            Math.cos(angle) * slope[k][0],
          ],
          low = j === 0 ? dark : 1;
        if (!smooth) {
          this.quad(at(a, j), at(b, j), at(b, j + 1), at(a, j + 1), { shades: [low, low, 1, 1] });
          continue;
        }
        for (const [angle, k, s] of [
          [a, j, low],
          [b, j, low],
          [b, j + 1, 1],
          [a, j, low],
          [b, j + 1, 1],
          [a, j + 1, 1],
        ])
          this.point(at(angle, k), nm(angle, k), s);
      }
    }
    return this;
  }
  // A flat outline [[x, y], …] given thickness, its front at z. holes: outlines cut out of it.
  plate(outline, z, depth, { holes = [], sides = true } = {}) {
    const clean = (points) => points.map(([x, y]) => new THREE.Vector2(x, y)),
      rings = [outline, ...holes],
      points = rings.flat(),
      faces = THREE.ShapeUtils.triangulateShape(clean(outline), holes.map(clean));
    for (const [a, b, c] of faces) {
      const at = (i, zz) => [points[i][0], points[i][1], zz];
      this.tri(at(a, z), at(b, z), at(c, z), { n: [0, 0, 1] });
      if (depth) this.tri(at(a, z - depth), at(c, z - depth), at(b, z - depth), { n: [0, 0, -1] });
    }
    if (depth && sides)
      for (const ring of rings)
        ring.forEach(([x, y], i) => {
          const [u, v] = ring[(i + 1) % ring.length];
          this.quad([x, y, z], [x, y, z - depth], [u, v, z - depth], [u, v, z]);
        });
    return this;
  }
  // A rod along a line of points. radius: a number, or a function of how far along (0–1).
  tube(points, radius = 0.1, n = 5, { sway = null, smooth = true, close = false } = {}) {
    const line = close ? [...points, points[0]] : points,
      rings = line.map((p, i) => {
        const ahead = line[Math.min(line.length - 1, i + 1)],
          behind = line[Math.max(0, i - 1)],
          t = unit(sub(ahead, behind)),
          side = unit(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t)),
          up = cross(t, side),
          k = i / (line.length - 1),
          r = typeof radius === 'function' ? radius(k) : radius;
        return Array.from({ length: n }, (_, j) => {
          const a = ((j + 0.5) / n) * TAU,
            out = side.map((v, c) => v * Math.cos(a) + up[c] * Math.sin(a));
          return { p: p.map((v, c) => v + out[c] * r), n: out, sway: sway ? sway(k) : undefined };
        });
      });
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = rings[i][j],
          b = rings[i][(j + 1) % n],
          c = rings[i + 1][(j + 1) % n],
          d = rings[i + 1][j],
          face = smooth ? null : unit(cross(sub(c.p, a.p), sub(d.p, b.p)));
        for (const q of [a, b, c, a, c, d]) this.point(q.p, face || q.n, 1, q.sway);
      }
    return this;
  }

  // --- Building pieces ---------------------------------------------------------------------------

  // A lit window or door against a wall whose face is at z: glowing panes, a gold frame and bars.
  window(
    x,
    y,
    z,
    w,
    h,
    {
      style = 'gothic',
      bars = 2,
      rows = 3,
      color = '#ffb347',
      frame = '#c9953c',
      deep = 0.25,
      power = 1,
    } = {},
  ) {
    const old = this.look,
      out = this.out,
      line = archLine(w, h, style, style === 'flat' ? 1 : 5);
    this.at(x, y, z, {}, () => {
      this.paint('window', color, { glow: 1, phase: Math.abs(Math.sin(x * 12.9 + y * 7.3 + w)) });
      this.plate(line, 0.02, 0);
      this.paint('gold', frame);
      const thick = Math.min(0.22, 0.03 + w * 0.05);
      this.tube(
        line.map(([a, b]) => [a, b, deep * 0.5]),
        thick,
        4,
        { smooth: false },
      );
      for (let i = 1; i <= bars; i++) {
        const u = (i / (bars + 1) - 0.5) * w,
          top = h - (style === 'flat' ? 0 : Math.abs(u / w) * w * 1.1) - thick;
        if (top > 0.2) this.box(u, 0, 0.06, thick * 0.7, Math.max(0.1, top), 0.08, { dark: 1 });
      }
      for (let i = 1; i <= rows; i++)
        this.box(0, (h * 0.72 * i) / (rows + 1), 0.06, w * 0.96, thick * 0.6, 0.07, { dark: 1 });
      this.light(
        0,
        h * 0.4,
        0.9,
        power * Math.min(3, 0.4 + w * h * 0.12),
        3 + Math.max(w, h) * 1.1,
      );
    });
    this.look = old;
    this.out = out;
    return this;
  }
  // A slim gothic pinnacle: a square shaft, a gold collar and a long spire.
  spire(
    x,
    y,
    z,
    r,
    shaft,
    tip,
    { roof = '#241f33', stone, gold = '#c9953c', n = 4, turn = 0 } = {},
  ) {
    if (stone) this.paint('stone', stone);
    this.prism(x, y, z, n, r, r * 0.92, shaft, { turn });
    this.paint('gold', gold).prism(x, y + shaft, z, n, r * 1.22, r * 1.22, r * 0.28, {
      turn,
      dark: 1,
    });
    this.paint('roof', roof).prism(x, y + shaft + r * 0.28, z, n, r * 1.08, 0, tip, { turn });
    this.paint('gold', gold).prism(x, y + shaft + tip * 0.94, z, 4, r * 0.14, 0, tip * 0.2, {
      dark: 1,
    });
    return this;
  }
  // A roof of four curved sides whose corners turn up. top: size of the ridge, of the eaves.
  sweep(
    x,
    y,
    z,
    w,
    d,
    h,
    {
      top = 0.12,
      topD = top,
      curl = 0.8,
      bow = 1.7,
      edge = '#c9953c',
      color = '#2c3a52',
      steps = 5,
    } = {},
  ) {
    const at = (side, u, t) => {
      const a = lerp(w / 2, (w / 2) * top, t),
        c = lerp(d / 2, (d / 2) * topD, t),
        up = h * t ** bow + curl * Math.abs(u) ** 5 * (1 - t) ** 2,
        out = 1 + 0.04 * Math.abs(u) ** 5 * (1 - t);
      const p = side % 2 ? [a * out, up, u * c * out] : [u * a * out, up, c * out];
      return side < 2 ? [x + p[0], y + p[1], z + p[2]] : [x - p[0], y + p[1], z - p[2]];
    };
    this.paint('tile', color);
    for (let side = 0; side < 4; side++)
      for (let i = 0; i < steps * 2; i++)
        for (let j = 0; j < steps; j++) {
          const u = i / steps - 1,
            v = (i + 1) / steps - 1;
          const q = [
            at(side, u, j / steps),
            at(side, v, j / steps),
            at(side, v, (j + 1) / steps),
            at(side, u, (j + 1) / steps),
          ];
          let n = unit(cross(sub(q[2], q[0]), sub(q[3], q[1])));
          if (n[1] < 0) n = n.map((k) => -k);
          this.quad(...q, { n });
        }
    // Dark underside, gilded eaves and hips.
    this.paint('wood', '#2a2028').quad(at(0, -1, 0), at(0, 1, 0), at(2, -1, 0), at(2, 1, 0), {
      n: [0, -1, 0],
    });
    this.paint('gold', edge);
    const g = Math.min(0.28, 0.05 + w * 0.008);
    for (let side = 0; side < 4; side++) {
      this.tube(
        Array.from({ length: 9 }, (_, i) => at(side, i / 4 - 1, 0)),
        g,
        4,
        { smooth: false },
      );
      this.tube(
        Array.from({ length: 5 }, (_, i) => at(side, 1, i / 4)),
        g,
        4,
        { smooth: false },
      );
    }
    return this;
  }
  // A straight ridge roof along x, with gold on its edges and closed ends.
  gable(
    x,
    y,
    z,
    w,
    d,
    h,
    { color = '#241f33', edge = '#c9953c', end = null, over = 0.6, kind = 'roof' } = {},
  ) {
    const a = w / 2 + over,
      c = d / 2 + over,
      drop = (h * over) / (d / 2),
      eave = y - drop;
    if (end)
      for (const s of [-1, 1]) {
        this.paint('stone', end);
        this.tri(
          [x + (s * w) / 2, y, z + d / 2],
          [x + (s * w) / 2, y, z - d / 2],
          [x + (s * w) / 2, y + h, z],
          { n: [s, 0, 0] },
        );
      }
    this.paint(kind, color);
    for (const s of [-1, 1])
      this.quad(
        [x - a, eave, z + s * c],
        [x + a, eave, z + s * c],
        [x + a, y + h, z],
        [x - a, y + h, z],
        {
          n: unit([0, d / 2, s * h]),
        },
      );
    if (edge) {
      const g = Math.min(0.24, 0.05 + h * 0.012);
      this.paint('gold', edge).tube(
        [
          [x - a, y + h, z],
          [x + a, y + h, z],
        ],
        g,
        4,
        { smooth: false },
      );
      for (const s of [-1, 1])
        for (const e of [-1, 1])
          this.tube(
            [
              [x + s * a, eave, z + e * c],
              [x + s * a, y + h, z],
            ],
            g,
            4,
            { smooth: false },
          );
    }
    return this;
  }
  // A dome on a drum. style: half, onion, bulb, tall or shallow.
  dome(
    x,
    y,
    z,
    r,
    { style = 'half', color = '#3d5a78', ribs = 0, finial = '#e0ae4c', kind = 'tile', n = 24 } = {},
  ) {
    const shape = {
      half: Array.from({ length: 9 }, (_, i) => [
        Math.cos((i / 8) * 1.57),
        Math.sin((i / 8) * 1.57),
      ]),
      shallow: Array.from({ length: 7 }, (_, i) => [
        Math.cos((i / 6) * 1.57),
        0.45 * Math.sin((i / 6) * 1.57),
      ]),
      tall: Array.from({ length: 10 }, (_, i) => [
        Math.cos((i / 9) * 1.57) ** 0.8,
        1.5 * Math.sin((i / 9) * 1.57),
      ]),
      onion: [
        [0.86, 0],
        [1.02, 0.22],
        [1.08, 0.45],
        [1, 0.75],
        [0.76, 1.05],
        [0.45, 1.3],
        [0.2, 1.5],
        [0.07, 1.72],
        [0, 1.95],
      ],
      bulb: [
        [0.6, 0],
        [0.92, 0.2],
        [1, 0.5],
        [0.86, 0.82],
        [0.55, 1.05],
        [0.3, 1.15],
        [0.16, 1.4],
        [0, 1.8],
      ],
    }[style].map(([a, b]) => [a * r, b * r]);
    this.paint(kind, color).lathe(x, y, z, shape, n, { ribs, depth: ribs ? 0.1 : 0 });
    if (finial) {
      const top = y + shape.at(-1)[1] - r * 0.03;
      this.paint('gold', finial);
      this.lathe(
        x,
        top,
        z,
        [
          [r * 0.05, 0],
          [r * 0.09, r * 0.1],
          [r * 0.03, r * 0.2],
          [r * 0.055, r * 0.28],
          [r * 0.012, r * 0.36],
          [0, r * 0.66],
        ],
        8,
      );
    }
    return this;
  }
  // Battlements between two points. style: square, step, triangle or round.
  merlons(x1, z1, x2, z2, y, { size = 0.9, style = 'square', thick = 0.5 } = {}) {
    const length = Math.hypot(x2 - x1, z2 - z1),
      count = Math.max(2, Math.round(length / (size * 1.9)));
    this.at(x1, y, z1, { turn: Math.atan2(-(z2 - z1), x2 - x1) }, () => {
      for (let i = 0; i < count; i++) {
        const at = ((i + 0.5) / count) * length;
        if (style === 'triangle')
          this.at(at, 0, 0, {}, () =>
            this.plate(
              [
                [-size * 0.6, 0],
                [size * 0.6, 0],
                [0, size * 1.3],
              ],
              thick / 2,
              thick,
            ),
          );
        else if (style === 'step') {
          this.box(at, 0, 0, size * 1.15, size * 0.5, thick, { dark: 1 });
          this.box(at, size * 0.5, 0, size * 0.62, size * 0.5, thick, { dark: 1 });
        } else if (style === 'round')
          this.prism(at, 0, 0, 6, size * 0.45, size * 0.1, size * 1.2, { dark: 1 });
        else this.box(at, 0, 0, size, size, thick, { dark: 1 });
      }
    });
    return this;
  }
  // Steps climbing away from the viewer: the foot of the flight is at (x, y, z).
  stairs(x, y, z, w, steps, rise = 0.32, run = 0.5) {
    for (let i = 0; i < steps; i++)
      this.box(
        x,
        y,
        z - run * (i + 0.5) - ((steps - i - 1) * run) / 2,
        w,
        rise * (i + 1),
        run * (steps - i),
        { dark: 0.9 },
      );
    return this;
  }
  lantern(x, y, z, size = 1, { post = 0, color = '#ffb03a', gold = '#b9842f', reach = 6 } = {}) {
    if (post)
      this.paint('metal', '#1d1a24').prism(x, y, z, 6, size * 0.09, size * 0.06, post, { dark: 1 });
    const b = y + post;
    this.paint('gold', gold).prism(x, b, z, 4, size * 0.24, size * 0.3, size * 0.1, { dark: 1 });
    this.paint('window', color, {
      glow: 1,
      phase: ((Math.abs(x * 0.37 + z * 0.73) % 1) + 1) % 1,
    }).prism(x, b + size * 0.1, z, 4, size * 0.22, size * 0.26, size * 0.55, {
      dark: 1,
      cap: false,
    });
    this.paint('gold', gold).prism(x, b + size * 0.65, z, 4, size * 0.36, 0, size * 0.42, {
      dark: 1,
    });
    this.light(x, b + size * 0.4, z, size, reach * Math.max(0.7, size));
    return this;
  }
  // A long pennant hanging from its top edge, with a gold emblem.
  banner(x, y, z, w, h, color = '#12503f', { emblem = 'leaf', gold = '#e0b04a' } = {}) {
    const rows = 8,
      phase = Math.abs(Math.sin(x * 3.1 + z * 1.7)),
      put = (kind, tint, shape, dz) => {
        this.paint(kind, tint, { phase });
        shape((u, v) => {
          const taper = v > 0.82 ? (1 - Math.abs(u) * 2) * (v - 0.82) * h * 0.8 : 0;
          this.point([x + u * w, y - v * h - taper, z + dz], [0, 0, 1], 1, v);
        });
      };
    const grid = (at) => {
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < 4; j++)
          for (const [a, b] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
          ])
            at((j + a) / 4 - 0.5, (i + b) / rows);
    };
    put('cloth', color, grid, 0);
    const shapes = {
      leaf: [
        [0, 0.2],
        [0.09, 0.36],
        [0.02, 0.44],
        [0.24, 0.4],
        [0.2, 0.56],
        [0.05, 0.55],
        [0.05, 0.66],
        [0, 0.7],
        [-0.05, 0.66],
        [-0.05, 0.55],
        [-0.2, 0.56],
        [-0.24, 0.4],
        [-0.02, 0.44],
        [-0.09, 0.36],
      ],
      star: Array.from({ length: 16 }, (_, i) => [
        Math.sin((i / 16) * TAU) * (i % 2 ? 0.1 : 0.27),
        0.45 - (Math.cos((i / 16) * TAU) * (i % 2 ? 0.1 : 0.27) * w) / h,
      ]),
      sun: Array.from({ length: 24 }, (_, i) => [
        Math.sin((i / 24) * TAU) * (i % 2 ? 0.17 : 0.27),
        0.45 - (Math.cos((i / 24) * TAU) * (i % 2 ? 0.17 : 0.27) * w) / h,
      ]),
      diamond: [
        [0, 0.25],
        [0.24, 0.45],
        [0, 0.65],
        [-0.24, 0.45],
      ],
    };
    const mark = shapes[emblem] || shapes.leaf,
      faces = THREE.ShapeUtils.triangulateShape(
        mark.map(([a, b]) => new THREE.Vector2(a, b)),
        [],
      );
    put('cloth', gold, (at) => faces.forEach((f) => f.forEach((i) => at(...mark[i]))), 0.05);
    for (const s of [-1, 1])
      put(
        'cloth',
        gold,
        (at) => {
          for (let i = 0; i < rows; i++)
            for (const [a, b] of [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 0],
              [1, 1],
              [0, 1],
            ])
              at(s * (0.5 - a * 0.06), (i + b) / rows);
        },
        0.03,
      );
    this.paint('gold', gold).tube(
      [
        [x - w * 0.6, y, z],
        [x + w * 0.6, y, z],
      ],
      0.09,
      5,
    );
    return this;
  }

  // --- Nature ------------------------------------------------------------------------------------

  // A lump of rock: a ball pushed in and out by noise, flat underneath.
  boulder(x, y, z, rx, ry, rz, seed = 1, { color = '#5a5260', detail = 2, kind = 'rock' } = {}) {
    this.paint(kind, color);
    const ball = new THREE.IcosahedronGeometry(1, detail).attributes.position.array,
      out = [];
    for (let i = 0; i < ball.length; i += 3) {
      const [a, b, c] = [ball[i], ball[i + 1], ball[i + 2]],
        k = 0.74 + rough(a * 1.6 + seed, b * 1.6 + seed * 1.7, c * 1.6) * 0.52;
      out.push([x + a * rx * k, y + Math.max(-0.35, b * k) * ry, z + c * rz * k]);
    }
    for (let i = 0; i < out.length; i += 3) this.tri(out[i], out[i + 1], out[i + 2]);
    return this;
  }
  crystal(x, y, z, r, h, { color = '#58d8ff', tilt = 0, turn = 0, glow = 0.55 } = {}) {
    this.at(x, y, z, { turn, tilt }, () => {
      this.paint('crystal', color, { glow, phase: Math.abs(Math.sin(x * 5.3 + z * 9.1)) });
      this.prism(0, 0, 0, 6, r * 0.72, r, h * 0.66, { dark: 0.7, cap: false });
      this.prism(0, h * 0.66, 0, 6, r, 0, h * 0.34, { dark: 1 });
    });
    return this;
  }
  crystals(x, y, z, size, seed = 1, options = {}) {
    const rand = dice(seed * 977);
    for (let i = 0; i < 6; i++) {
      const a = rand() * TAU,
        far = i ? size * (0.2 + rand() * 0.35) : 0;
      this.crystal(
        x + Math.sin(a) * far,
        y,
        z + Math.cos(a) * far,
        size * (i ? 0.1 + rand() * 0.07 : 0.2),
        size * (i ? 0.5 + rand() * 0.6 : 1.5),
        {
          turn: a,
          tilt: i ? 0.25 + rand() * 0.4 : 0.05,
          ...options,
        },
      );
    }
    this.light(x, y + size * 0.6, z, 0, 0);
    return this;
  }
  // Loose leaves filling a ball: pairs of small folded blades facing outwards.
  leaves(
    x,
    y,
    z,
    r,
    count,
    color,
    { seed = 1, size = 0.34, flat = 0.75, sway = 0.5, glow = 0, kind = 'leaf' } = {},
  ) {
    const rand = dice(seed * 1313 + x * 17 + z * 31),
      [cr, cg, cb] = hex(color);
    for (let i = 0; i < count; i++) {
      const u = rand() * 2 - 1,
        a = rand() * TAU,
        q = Math.sqrt(1 - u * u),
        out = [q * Math.sin(a), u, q * Math.cos(a)],
        far = r * (0.55 + 0.45 * Math.sqrt(rand())),
        c = [x + out[0] * far, y + out[1] * far * flat, z + out[2] * far],
        shade = 0.55 + 0.45 * (out[1] * 0.5 + 0.5) + (rand() - 0.5) * 0.25,
        spin = rand() * TAU,
        side = unit(cross(out, [Math.sin(spin), 0.3, Math.cos(spin)])),
        along = unit(cross(side, out)),
        s = size * (0.7 + rand() * 0.6),
        // [along the leaf, across it, up from it]: folded a little along its middle, and arched.
        at = (l, w, up) =>
          c.map((v, k) => v + along[k] * s * l + side[k] * s * w + out[k] * s * up),
        tip = at(1, 0, -0.06),
        tail = at(-0.6, 0, -0.04),
        halves = [1, -1].map((h) => ({
          // Each half of the blade catches the light its own way.
          n: unit(out.map((v, k) => v - side[k] * h * 0.38)),
          low: at(-0.12, 0.38 * h, 0.14),
          high: at(0.42, 0.33 * h, 0.12),
        }));
      this.paint(kind, [cr * shade, cg * shade, cb * shade], { sway, phase: rand(), glow });
      for (const { n, low, high } of halves)
        if (s > 0.2) {
          this.tri(tail, low, high, { n, shades: [0.8, 1, 1] });
          this.tri(tail, high, tip, { n, shades: [0.8, 1, 1.12] });
        } else this.tri(tail, at(0.1, n === halves[0].n ? 0.42 : -0.42, 0.12), tip, { n });
    }
    return this;
  }
  // A strand of small glowing leaves hanging from (x, y, z), swinging more towards its end.
  strand(x, y, z, length, color, { seed = 1, glow = 0.9, size = 0.13 } = {}) {
    const rand = dice(seed * 733 + x * 91 + z * 57),
      count = Math.round(length / (size * 0.62)),
      phase = rand();
    for (let i = 0; i < count; i++) {
      const v = i / count,
        yy = y - v * length,
        a = i * 2.4 + rand() * 0.5,
        s = size * (0.9 - v * 0.45) * (0.8 + rand() * 0.4),
        dx = Math.sin(a) * s,
        dz = Math.cos(a) * s,
        shade = 0.7 + rand() * 0.45;
      this.paint('petal', color, { glow: glow * this.shine * (0.35 + 0.45 * rand()), phase });
      // A slim leaf, arching out and down, in two halves folded along the middle.
      const stalk = [x, yy, z],
        tip = [x + dx * 0.85, yy - s * 1.55, z + dz * 0.85];
      for (const h of [1, -1]) {
        const n = unit([dx + dz * h * 0.6, 0.35 * s, dz - dx * h * 0.6]),
          edge = [x + dx * 0.62 + dz * 0.4 * h, yy - s * 0.6, z + dz * 0.62 - dx * 0.4 * h];
        for (const [p, k] of [
          [stalk, 0.75],
          [edge, 1],
          [tip, 1.1],
        ])
          this.point(p, n, shade * k, v * 0.9 + 0.05, phase);
      }
    }
    return this;
  }
  // A round head of many small four-petalled flowers.
  blossom(x, y, z, r, color, { seed = 1, count = 46, glow = 0.05, sway = 0.25 } = {}) {
    const rand = dice(seed * 389 + x * 13 + z * 7),
      [cr, cg, cb] = hex(color),
      phase = rand();
    for (let i = 0; i < count; i++) {
      const u = 0.15 + rand() * 0.85,
        a = rand() * TAU,
        q = Math.sqrt(1 - u * u),
        n = [q * Math.sin(a), u, q * Math.cos(a)],
        c = [x + n[0] * r, y + n[1] * r * 0.85, z + n[2] * r],
        side = unit(cross(n, [0.3, 0.2, 1])),
        up = cross(n, side),
        s = r * 0.26 * (0.8 + rand() * 0.5),
        k = 0.7 + rand() * 0.45;
      this.paint(
        'petal',
        [cr * k, cg * k, cb * k].map((v) => Math.min(255, v)),
        { glow, sway, phase },
      );
      const p = (e, f) => c.map((v, j) => v + side[j] * e * s + up[j] * f * s);
      this.tri(p(-1, 0), p(0, -0.42), p(1, 0), { n });
      this.tri(p(-1, 0), p(1, 0), p(0, 0.42), { n });
      this.tri(p(0, -1), p(0.42, 0), p(0, 1), { n });
      this.tri(p(0, -1), p(0, 1), p(-0.42, 0), { n });
    }
    return this;
  }
  // A luminous lily: two rings of long petals curling outwards from a bright heart.
  lily(x, y, z, r, color = '#7fe0ff', { heart = '#ffffff', seed = 1 } = {}) {
    const phase = Math.abs(Math.sin(seed * 4.7 + x * 3 + z)),
      sway = 0.2;
    this.paint('leaf', '#2f7a4c', { sway, phase }).tube(
      [
        [x, y, z],
        [x, y + r * 0.9, z],
      ],
      r * 0.05,
      4,
    );
    for (const [count, lift, reach, turn] of [
      [6, 0.75, 1, 0],
      [5, 1.05, 0.62, 0.5],
    ])
      for (let i = 0; i < count; i++) {
        const a = ((i + turn) / count) * TAU + seed,
          s = Math.sin(a),
          c = Math.cos(a),
          // Along a petal: how far out, how high, half its width. Narrow where it leaves the heart,
          // full past the middle, its pointed tip curling over.
          rows = [
            [0.03, 0, 0.035],
            [0.17, 0.34, 0.1],
            [0.38, 0.64, 0.19],
            [0.62, 0.84, 0.225],
            [0.84, 0.88, 0.16],
            [1, 0.74, 0.012],
          ].map(([out, up, half], j) =>
            [-half, 0, half].map((side) => [
              x + (s * out * reach + c * side) * r,
              // The edges stand up from the middle, and wave.
              y +
                r *
                  (0.85 +
                    up * lift * 0.7 +
                    Math.abs(side) * 0.62 +
                    side * 0.22 * Math.sin(j * 2.1 + i * 1.7 + seed)),
              z + (c * out * reach - s * side) * r,
            ]),
          ),
          glow = [0.8, 0.42, 0.22, 0.15, 0.13, 0.2];
        for (let j = 0; j < rows.length - 1; j++)
          for (let k = 0; k < 2; k++) {
            const q = [rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]],
              tilt = k ? -0.42 : 0.42,
              n = unit([-s * 0.45 + c * tilt, 0.85, -c * 0.45 - s * tilt]);
            // Paler down the middle, deeper at the edges.
            for (const [p, g, edge] of [
              [q[0], j, !k],
              [q[1], j, k],
              [q[2], j + 1, k],
              [q[0], j, !k],
              [q[2], j + 1, k],
              [q[3], j + 1, !k],
            ]) {
              this.paint('petal', g === 0 ? heart : color, {
                glow: glow[g] * Math.max(0.12, this.shine),
                sway,
                phase,
              });
              this.point(p, n, edge ? 0.78 : 1.05);
            }
          }
        // A stamen with its pollen beside each petal of the inner ring.
        if (count === 5) {
          const tip = [x + s * r * 0.2, y + r * 1.5, z + c * r * 0.2];
          this.paint('petal', '#fff2c0', { glow: 0.25, sway, phase });
          this.tube([[x, y + r * 0.86, z], tip], r * 0.012, 3);
          this.paint('petal', '#f2a93b', { glow: 0.35, sway, phase });
          this.prism(tip[0], tip[1], tip[2], 5, r * 0.03, r * 0.018, r * 0.06);
        }
      }
    return this;
  }
  // Long arching blades from one root: ferns, irises and reeds.
  tuft(x, y, z, r, color, { count = 11, seed = 1, wide = 0.07, sway = 0.45, glow = 0 } = {}) {
    const rand = dice(seed * 641 + x * 23 + z * 41),
      [cr, cg, cb] = hex(color);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(),
        lean = 0.35 + rand() * 0.65,
        s = Math.sin(a),
        c = Math.cos(a),
        tall = r * (0.75 + rand() * 0.5),
        k = 0.7 + rand() * 0.5,
        phase = rand(),
        at = (t) => [
          x + s * lean * tall * t * (0.4 + t * 0.6),
          y + tall * (t - lean * 0.55 * t * t),
          z + c * lean * tall * t * (0.4 + t * 0.6),
        ],
        n = unit([s * 0.5, 0.8, c * 0.5]);
      this.paint(
        'leaf',
        [cr * k, cg * k, cb * k].map((v) => Math.min(255, v)),
        { sway, phase, glow },
      );
      for (let j = 0; j < 4; j++) {
        const t = j / 4,
          u = (j + 1) / 4,
          w = r * wide * Math.sin(Math.PI * (0.2 + t * 0.8)),
          v = r * wide * Math.sin(Math.PI * (0.2 + u * 0.8)),
          p = at(t),
          q = at(u),
          e = [
            [p[0] + c * w, p[1], p[2] - s * w],
            [p[0] - c * w, p[1], p[2] + s * w],
            [q[0] - c * v, q[1], q[2] + s * v],
            [q[0] + c * v, q[1], q[2] - s * v],
          ];
        for (const [m, b] of [
          [0, t],
          [1, t],
          [2, u],
          [0, t],
          [2, u],
          [3, u],
        ])
          this.point(e[m], n, 0.55 + b * 0.6, sway * b, phase);
      }
    }
    return this;
  }
  // The top and sides of a piece of land. outline: [[x, z], …]; height(x, z): its surface; deep: how
  // far down its cliffs go; narrow: how much smaller it is at the bottom (0 hangs to a point).
  land(
    outline,
    height,
    deep,
    {
      narrow = 0.8,
      color = '#4a4350',
      top = '#4f7a4a',
      seed = 1,
      rings = 7,
      lift = 1,
      veins = 0,
    } = {},
  ) {
    const n = outline.length,
      mid = outline.reduce((a, [x, z]) => [a[0] + x / n, a[1] + z / n], [0, 0]),
      bands = 5;
    this.paint('moss', top);
    const surface = (i, k) => {
        const [x, z] = outline[i % n],
          px = lerp(mid[0], x, k),
          pz = lerp(mid[1], z, k);
        return [px, height(px, pz, k), pz];
      },
      up = (p, k) => {
        const e = 0.6;
        return unit([
          height(p[0] - e, p[2], k) - height(p[0] + e, p[2], k),
          2 * e,
          height(p[0], p[2] - e, k) - height(p[0], p[2] + e, k),
        ]);
      };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < bands; j++) {
        const [k, l] = [j / bands, (j + 1) / bands],
          q = [surface(i, k), surface(i + 1, k), surface(i + 1, l), surface(i, l)];
        for (const [m, e] of [
          [0, k],
          [1, k],
          [2, l],
          ...(j
            ? [
                [0, k],
                [2, l],
                [3, l],
              ]
            : [
                [0, k],
                [2, l],
                [3, l],
              ]),
        ])
          this.point(q[m], up(q[m], e));
      }
    const wall = (i, j) => {
      const t = j / rings,
        [x, z] = outline[i % n],
        k = lerp(1, narrow, t ** (narrow < 0.3 ? 1.5 : 0.8)),
        px = lerp(mid[0], x, k),
        pz = lerp(mid[1], z, k),
        out =
          j === 0
            ? 0
            : (rough(px * 0.09 + seed, t * 4.5, pz * 0.09) - 0.42) *
              deep *
              0.24 *
              Math.sin(Math.min(1, t * 2.2) * 1.57),
        l = Math.hypot(px - mid[0], pz - mid[1]) || 1;
      return [
        px + ((px - mid[0]) / l) * out,
        lerp(height(x, z, 1), -deep, t) +
          (j && j < rings
            ? (rough(px * 0.2, t * 9 + seed, pz * 0.2) - 0.5) * (deep / rings) * 0.7
            : 0) *
            lift,
        pz + ((pz - mid[1]) / l) * out,
      ];
    };
    this.paint('rock', color, { glow: veins });
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rings; j++) {
        const s = [1 - (j / rings) * 0.35, 1 - ((j + 1) / rings) * 0.35];
        const a = wall(i, j),
          b = wall(i + 1, j),
          c = wall(i + 1, j + 1),
          d = wall(i, j + 1);
        this.tri(a, c, b, { shades: [s[0], s[1], s[0]] });
        this.tri(a, d, c, { shades: [s[0], s[1], s[1]] });
      }
    return this;
  }
  // Falling water following a line of points; w: how wide. A body of water with a thinner veil
  // thrown a little further out in front of it. Each point carries how far across it is, how long
  // ago what is there left the top (in FALL_SECONDS), and how far down the whole fall it is, so that
  // the water can be seen to gather speed (realm-shaders.js).
  waterfall(points, w, { color = '#4fc3ff', glow = 0.6, turn = 0 } = {}) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      across = w > 2 ? 8 : 4,
      line = smoothLine(points, points.length > 5 ? 3 : 4),
      top = Math.max(...line.map((p) => p[1])),
      peak = line.findIndex((p) => p[1] === top),
      // Seconds before or after the water is at its highest, falling freely.
      since = line.map((p, k) => Math.sqrt((top - p[1]) / 4.9) * (k < peak ? -1 : 1)),
      foot = line.at(-1);
    this.paint('fall', color, { glow });
    for (const [veil, wider, forward] of w > 2
      ? [
          [0, 1, 0],
          [1, 0.86, 0.09],
        ]
      : [[0, 1, 0]])
      for (let i = 0; i < line.length - 1; i++)
        for (let j = 0; j < across; j++) {
          const at = (k, e) => {
            const p = line[k],
              down = k / (line.length - 1),
              u = e / across - 0.5,
              wide = w * wider * (1 + down * 0.35),
              bulge = (0.25 - u * u) * w * 0.35 + forward * w * Math.sqrt(down);
            return [p[0] + c * u * wide + s * bulge, p[1], p[2] - s * u * wide + c * bulge];
          };
          for (const [k, e] of [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j],
            [i + 1, j + 1],
            [i, j + 1],
          ])
            this.point(
              at(k, e),
              unit([s, 0.25, c]),
              1 - veil * 0.5,
              e / across,
              Math.min(1, (since[k] - since[0]) / FALL_SECONDS),
              k / (line.length - 1),
            );
        }
    // Where it lands, for its spray (realm-view.js): the place, its width, the way it runs, its drop.
    const [fx, fy, fz] = this.place(foot),
      [ox, , oz] = this.place([foot[0] + s, foot[1], foot[2] + c]);
    this.falls.push([fx, fy, fz, w, ox - fx, oz - fz, top - foot[1]]);
    return this;
  }

  // Water running over the ground along a line of points.
  stream(points, w, { color = '#35b6ff', glow = 0.6 } = {}) {
    let along = 0;
    const rows = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
        wide = (typeof w === 'function' ? w(i / (points.length - 1)) : w) / 2;
      if (i) along += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
      return {
        p,
        side: [(-(b[2] - a[2]) / l) * wide, ((b[0] - a[0]) / l) * wide],
        v: Math.min(1, along / 64),
      };
    });
    this.paint('stream', color, { glow });
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 4; j++)
        for (const [k, e] of [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j],
          [i + 1, j + 1],
          [i, j + 1],
        ]) {
          const { p, side, v } = rows[k],
            u = e / 4;
          this.point(
            [p[0] + side[0] * (u * 2 - 1), p[1], p[2] + side[1] * (u * 2 - 1)],
            [0, 1, 0],
            1,
            u,
            v,
          );
        }
    return this;
  }

  // --- Finished geometry -------------------------------------------------------------------------

  get empty() {
    return !this.solid.position.length && !this.clear.position.length;
  }
  // Three.js geometry for the solid or the see-through shapes, with the lights' warmth painted on.
  geometry(which = 'solid') {
    const { position, normal, color, matter } = this[which],
      count = position.length / 3,
      warm = which === 'solid' && this.lights.some((l) => l[3] > 0) ? this.warmth() : null,
      normals = new Int8Array(count * 4),
      bytes = new Uint8Array(count * 4),
      m = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      const l = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round((normal[i * 3 + k] / l) * 127);
      for (let k = 0; k < 4; k++) {
        bytes[i * 4 + k] = Math.max(0, Math.min(255, Math.round(color[i * 4 + k])));
        m[i * 4 + k] = Math.max(0, Math.min(255, Math.round(matter[i * 4 + k])));
      }
      if (warm) m[i * 4 + 3] = Math.min(255, Math.round(warm[i] * 255));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(bytes, 4, true));
    g.setAttribute('matter', new THREE.BufferAttribute(m, 4));
    g.computeBoundingSphere();
    return g;
  }
  // How much lantern and window light reaches each vertex (0–1).
  warmth() {
    const { position, normal } = this.solid,
      count = position.length / 3,
      out = new Float32Array(count),
      cell = 8,
      grid = new Map(),
      key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (const light of this.lights) {
      if (light[3] <= 0) continue;
      const [x, y, z, , reach] = light;
      for (let a = Math.floor((x - reach) / cell); a <= Math.floor((x + reach) / cell); a++)
        for (let b = Math.floor((y - reach) / cell); b <= Math.floor((y + reach) / cell); b++)
          for (let c = Math.floor((z - reach) / cell); c <= Math.floor((z + reach) / cell); c++) {
            const k = `${a},${b},${c}`;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(light);
          }
    }
    for (let i = 0; i < count; i++) {
      const [px, py, pz] = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]],
        near = grid.get(key(px, py, pz));
      if (!near) continue;
      const l = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
      let sum = 0;
      for (const [x, y, z, power, reach] of near) {
        const dx = x - px,
          dy = y - py,
          dz = z - pz,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2) || 1e-3,
          facing = (dx * normal[i * 3] + dy * normal[i * 3 + 1] + dz * normal[i * 3 + 2]) / (d * l),
          fade = 1 - d2 / (reach * reach);
        sum += (power * fade * fade * (Math.max(0, facing) * 0.75 + 0.25)) / (0.6 + d2 * 0.09);
      }
      out[i] = 1 - Math.exp(-sum * 0.8);
    }
    return out;
  }
}

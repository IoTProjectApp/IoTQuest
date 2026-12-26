import { SURFACE, surfaceForMesh } from './world-materials.js';

// Soft furnishings for the detailed renderer (world-renderer-detailed.js): seats that bulge between
// their seams, pillows pinched at the edges, covers that hang down a bed in folds, pleated curtains,
// and house plants. The world describes each as a plain box; the other renderers draw that box.
//
// Each shape fills a box one unit across, like every shape in world-geometry.js, but is worked out in
// metres for one size of box, so that a wide seat and a narrow one have the same rounding.

// How a cloth is made up. The shader reads the number (the whole part of the roughness it is given)
// to draw seams, creases, a rug's pattern or a curtain's sway: see WORLD_FRAGMENT.
export const CLOTH = { cushion: 2, pillow: 3, cover: 4, fold: 4, curtain: 5, rug: 6 };

// The kind of soft furnishing an object is, or null. Set by `soft` on the object (false: none), or
// worked out from anything made of fabric that has the shape of a seat or a curtain.
const kinds = new WeakMap();
export function softKind(m) {
  if (m.soft !== undefined) return m.soft || null;
  let kind = kinds.get(m);
  if (kind === undefined) {
    kind = null;
    if (m.shape === 'box' && !m.actor && !m.device && !m.loose && m.rounded !== false)
      if (surfaceForMesh(m) === SURFACE.fabric) {
        const [w, h, d] = m.size,
          [least, middle, most] = [w, h, d].sort((a, b) => a - b);
        if (h > 1.2 && least < 0.12 && middle > 0.5) kind = 'curtain';
        else if (least >= 0.07 && middle >= 0.25 && most < 4) kind = 'cushion';
      }
    kinds.set(m, kind);
  }
  return kind;
}
const near = (v) => (v < 0.3 ? 0.02 : v < 1 ? 0.05 : 0.1);
// The name of the shape to draw it with. Sizes that differ by a centimetre or two share one.
export function softKey(m, kind) {
  if (kind === 'rug') return null;
  const size = m.size.map((v) => {
    const step = near(v);
    return (Math.max(1, Math.round(v / step)) * step).toFixed(2);
  });
  return ['soft', kind, ...size].join(':');
}

// Triangles from points on a grid, with normals averaged where faces meet at the same place, given
// back in the box one unit across that the renderer scales to size.
function skin(size) {
  const corners = [],
    sums = new Map(),
    name = (p) => p.map((v) => Math.round(v * 5000)).join();
  const triangle = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-10) return;
    for (const p of [a, b, c]) {
      const key = name(p),
        sum = sums.get(key) || [0, 0, 0];
      sums.set(
        key,
        sum.map((s, i) => s + n[i]),
      );
      corners.push(p);
    }
  };
  return {
    // rows[j][i], anticlockwise seen from outside when i runs right and j runs up.
    grid(rows) {
      for (let j = 0; j + 1 < rows.length; j++)
        for (let i = 0; i + 1 < rows[j].length; i++) {
          const a = rows[j][i],
            b = rows[j][i + 1],
            c = rows[j + 1][i + 1],
            d = rows[j + 1][i];
          triangle(a, b, c);
          triangle(a, c, d);
        }
    },
    finish() {
      const position = new Float32Array(corners.length * 3),
        normal = new Float32Array(corners.length * 3);
      corners.forEach((p, i) => {
        // A normal scales the other way from the points it belongs to.
        const n = sums.get(name(p)).map((v, k) => v * size[k]),
          length = Math.hypot(...n) || 1;
        for (let k = 0; k < 3; k++) {
          position[i * 3 + k] = p[k] / size[k];
          normal[i * 3 + k] = n[k] / length;
        }
      });
      return { position, normal };
    },
  };
}
// Points along one side of a box: close together round its corners, wider apart between them.
const steps = (half, round, count) => {
  const inner = half - round,
    ends = [1, 0.72, 0.4, 0].map((k) => inner + round * k),
    list = [];
  for (const v of ends) list.push(-v);
  for (let i = 1; i < count; i++) list.push(-inner + (2 * inner * i) / count);
  for (const v of ends.toReversed()) list.push(v);
  return list;
};
const FACES = [
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [2, 1],
  [2, -1],
];
// The surface of a box, face by face, each point moved by `shape`.
function boxSkin(size, round, count, shape) {
  const out = skin(size),
    half = size.map((v) => v / 2),
    along = half.map((h) => steps(h, round, count));
  for (const [axis, side] of FACES) {
    // The other two, in the order that makes the face look outward.
    const [u, v] = side > 0 ? [(axis + 1) % 3, (axis + 2) % 3] : [(axis + 2) % 3, (axis + 1) % 3];
    out.grid(
      along[v].map((b) =>
        along[u].map((a) => {
          const p = [0, 0, 0];
          p[axis] = side * half[axis];
          p[u] = a;
          p[v] = b;
          return shape(p, half);
        }),
      ),
    );
  }
  return out.finish();
}
// The nearest point to it on a box whose edges are rounded.
const rounded = (p, half, round) => {
  const core = p.map((v, i) => Math.min(half[i] - round, Math.max(round - half[i], v))),
    out = p.map((v, i) => v - core[i]),
    length = Math.hypot(...out) || 1;
  return core.map((v, i) => v + (out[i] / length) * round);
};
const thinnest = (size) => size.indexOf(Math.min(...size));

function cushion(size) {
  const thin = thinnest(size),
    round = Math.min(0.07, size[thin] * 0.4),
    // It is fullest in the middle: its edges are held in by the seams.
    full = Math.min(0.035, size[thin] * 0.15);
  return boxSkin(size, round, 7, (p, half) => {
    const q = rounded(p, half, round),
      others = [0, 1, 2].filter((i) => i !== thin),
      edge = 1 - others.reduce((k, i) => k * (1 - Math.abs(q[i] / half[i]) ** 3), 1);
    const level = q[thin] / half[thin];
    q[thin] -= Math.sign(q[thin]) * full * edge * Math.abs(level);
    for (const i of others) q[i] *= 1 - (Math.min(0.02, full * 0.6) * level * level) / half[i];
    return q;
  });
}

function pillow(size) {
  const thin = thinnest(size),
    [a, b] = [(thin + 1) % 3, (thin + 2) % 3],
    out = skin(size),
    half = size.map((v) => v / 2),
    n = 18;
  for (const side of [1, -1]) {
    const rows = [];
    for (let j = 0; j <= n; j++) {
      const row = [];
      for (let i = 0; i <= n; i++) {
        // Finer towards the edges, where it curves most.
        const u = Math.sin((i / n - 0.5) * Math.PI),
          v = Math.sin((j / n - 0.5) * Math.PI),
          p = [0, 0, 0];
        // The stuffing pulls the edges in between the corners.
        p[a] = half[a] * u * (1 - 0.09 * (1 - v * v) * u * u);
        p[b] = half[b] * v * (1 - 0.09 * (1 - u * u) * v * v);
        let thick = ((1 - u ** 4) * (1 - v ** 4)) ** 0.55;
        // Puckers run in from the seam, and a head has rested on the top.
        const pucker = Math.sin(u * 9 + 1) * Math.sin(v * 7 + 2);
        thick *= 1 + 0.05 * pucker * (u ** 4 + v ** 4);
        if (thin === 1 && side > 0) thick *= 1 - 0.24 * Math.exp(-(u * u * 2.6 + v * v * 4));
        p[thin] = side * half[thin] * thick;
        row.push(p);
      }
      rows.push(side > 0 ? row : row.toReversed());
    }
    out.grid(rows);
  }
  return out.finish();
}

// A cover over a bed: flat on top, then down over the sides in folds. `drop` is how far it hangs at
// each side, the head end and the foot end (the head is towards -z).
function cover(size, { side, head, foot }) {
  const out = skin(size),
    [hx, hy, hz] = size.map((v) => v / 2),
    round = Math.min(0.09, hy * 1.6),
    cloth = (flat, drops, count) => {
      // Distances across the cloth: over one side, across the top, over the other.
      const list = [],
        hang = [0, 0.05, 0.1, 0.18, 0.3, 0.45, 0.62, 0.8, 0.94, 1];
      for (const k of hang.toReversed()) list.push(-flat - drops[0] * k);
      for (let i = 1; i < count; i++) list.push(-flat + (2 * flat * i) / count);
      for (const k of hang) list.push(flat + drops[1] * k);
      return list;
    },
    flatX = hx - round,
    flatZ = hz - round,
    across = cloth(flatX, [side, side], 30),
    along = cloth(flatZ, [head, foot], 24),
    bend = (round * Math.PI) / 2;
  const place = (s, t) => {
    const ox = Math.max(0, Math.abs(s) - flatX),
      oz = Math.max(0, Math.abs(t) - flatZ),
      over = Math.max(ox, oz),
      length = Math.hypot(ox, oz) || 1,
      dx = (ox / length) * Math.sign(s),
      dz = (oz / length) * Math.sign(t),
      px = Math.sign(s) * Math.min(Math.abs(s), flatX),
      pz = Math.sign(t) * Math.min(Math.abs(t), flatZ);
    let away, down;
    if (over < bend) {
      const angle = over / round;
      away = Math.sin(angle) * round;
      down = (1 - Math.cos(angle)) * round;
    } else {
      away = round;
      down = round + over - bend;
    }
    // Folds deepen towards the hem; the top is only a little uneven.
    const hanging = Math.max(0, over - bend * 0.7),
      deep = Math.min(1, hanging / 0.22),
      where = Math.abs(dx) > Math.abs(dz) ? pz : px,
      corner = Math.atan2(Math.abs(dz), Math.abs(dx)) * 0.35,
      wave = where * 15 + corner * 9 + (dx + dz) * 2;
    away += deep * (0.012 + 0.016 * Math.sin(wave) + 0.008 * Math.sin(wave * 1.9 + 1.3));
    const puff =
      0.012 * Math.sin(px * 5.1 + 0.6) * Math.sin(pz * 4.3 + 1) +
      0.007 * Math.sin(px * 11 + pz * 7 + 2) +
      0.005 * Math.sin(px * 6 - pz * 14);
    return [px + dx * away, hy - down + puff * (1 - deep), pz + dz * away];
  };
  out.grid(along.toReversed().map((t) => across.map((s) => place(s, t))));
  return out.finish();
}

// Hung in pleats, both faces of it.
function curtain(size) {
  const thin = size[0] < size[2] ? 0 : 2,
    wide = 2 - thin,
    out = skin(size),
    width = size[wide],
    pleats = Math.max(3, Math.round(width / 0.17)),
    count = pleats * 8,
    deep = Math.min(0.055, Math.max(0.02, size[1] * 0.03)),
    point = (i, k, off) => {
      const u = i / count,
        a = u * pleats * Math.PI * 2,
        // Gathered tight at the rail, opening out and drifting a little lower down.
        open = 0.55 + 0.45 * (1 - k),
        p = [0, (k - 0.5) * size[1], 0];
      p[thin] =
        deep * open * (Math.sin(a) + 0.28 * Math.sin(a * 2 + 1)) +
        off +
        0.02 * (1 - k) * Math.sin(u * 5 + 1);
      p[wide] = (u - 0.5) * width + 0.012 * open * Math.sin(a * 2);
      return p;
    };
  for (const face of [1, -1]) {
    const rows = [];
    for (let j = 0; j <= 8; j++)
      rows.push(Array.from({ length: count + 1 }, (_, i) => point(i, j / 8, face * 0.006)));
    // Seen from +z, x runs right; seen from +x, z runs left.
    const flip = (thin === 2) === face > 0;
    out.grid(flip ? rows : rows.map((row) => row.toReversed()));
  }
  return out.finish();
}

// A plant in a pot, a metre across and a metre high with its base at -0.5: broad leaves on arching
// stalks. It is scaled to size like any other shape.
function houseplant(leaves, spread, broad) {
  const out = skin([1, 1, 1]);
  for (let i = 0; i < leaves; i++) {
    const turn = i * 2.39996,
      k = (i + 0.5) / leaves,
      reach = spread * (0.45 + 0.55 * k) * 0.5,
      tall = 0.94 - 0.55 * k + 0.05 * Math.sin(i * 5),
      cos = Math.cos(turn),
      sin = Math.sin(turn),
      // A curve out from the middle: up, over and down at the tip.
      stalk = (t) => {
        const r = reach * (t * 0.35 + 0.65 * t * t),
          y = -0.5 + tall * (1.55 * t - 0.68 * t * t * t * (1 + 0.35 * k));
        return [cos * r, Math.min(0.5, y), sin * r];
      },
      half = (t) => {
        if (t < 0.45) return 0.007;
        const l = (t - 0.45) / 0.55;
        return Math.max(0.001, broad * Math.sin(Math.PI * Math.min(1, l * 0.94 + 0.06) ** 0.72));
      };
    const top = [],
      n = 12;
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        p = stalk(t),
        w = half(t),
        fold = t < 0.45 ? 0 : w * 0.42;
      // Across the leaf: edge, midrib, edge. The midrib lies in a shallow fold.
      top.push(
        [-1, -0.5, 0, 0.5, 1].map((s) => [
          p[0] - sin * w * s,
          p[1] + fold * Math.abs(s) ** 1.4 - 0.012 * Math.sin(t * 26) * Math.abs(s) * (t > 0.45),
          p[2] + cos * w * s,
        ]),
      );
    }
    out.grid(top);
    // The underside, a hair below so that the two do not flicker.
    out.grid(top.map((row) => row.toReversed().map((p) => [p[0], p[1] - 0.004, p[2]])));
  }
  return out.finish();
}

const PLANTS = {
  broad: () => houseplant(13, 1, 0.13),
  fern: () => houseplant(34, 1, 0.045),
  spear: () => houseplant(16, 0.42, 0.05),
};

// The positions and normals of a shape named by softKey, or by 'soft:plant:' and a kind of plant.
export function softShape(key) {
  const [, kind, ...rest] = key.split(':');
  if (kind === 'plant') return PLANTS[rest[0]]();
  const size = rest.map(Number);
  if (kind === 'pillow') return pillow(size);
  if (kind === 'curtain') return curtain(size);
  if (kind === 'cover') return cover(size, { side: 0.34, head: size[1], foot: 0.36 });
  if (kind === 'fold') return cover(size, { side: 0.26, head: size[1], foot: size[1] });
  return cushion(size);
}

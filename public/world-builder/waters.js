// The ponds, lakes and rivers of a World Builder world: each has a shore of its own shape and lies in
// a bed it cuts into the land (terrain.js), so its banks slope into it and nothing floats. Free of
// the DOM.
import { registerGeometry } from '../world/world-geometry.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const ease = (v) => v * v * (3 - 2 * v);
const TAU = Math.PI * 2;
// The ground goes down evenly through the water's edge, so that its shoreline is smooth: this much
// for every metre. So far from the shore it is a low bank, and by here the land is as it was.
const SLOPE = 0.2,
  LIP = 0.9,
  BANK = 4;

const shapes = new WeakMap();
// A water's shape in its own directions: `shore(u, v)` is how many metres inside its shore a place
// is (outside: below nothing), and `rim(out)` the shore itself, `out` metres further out.
function shapeOf(w) {
  let shape = shapes.get(w);
  const key = [w.id, w.kind, w.width, w.depth].join();
  if (shape?.key === key) return shape;
  const width = Number(w.width) || 12,
    depth = Number(w.depth) || 12;
  let seed = 0;
  for (const c of String(w.id)) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
  const [p, q, r] = [seed * 0.37, seed * 0.71, seed * 1.13];
  if (w.kind === 'pond' || w.kind === 'lake') {
    const reach = (a) =>
      (0.9 +
        0.055 * Math.sin(2 * a + p) +
        0.045 * Math.sin(3 * a + q) +
        0.025 * Math.sin(5 * a + r)) /
      Math.hypot(Math.cos(a) / (width / 2), Math.sin(a) / (depth / 2));
    shape = {
      shore: (u, v) => reach(Math.atan2(v, u)) - Math.hypot(u, v),
      rim(out) {
        const around = Math.max(28, Math.round((width + depth) * 1.2)),
          at = Array.from({ length: around }, (_, i) => {
            const a = (i / around) * TAU,
              far = reach(a) + out;
            return [Math.cos(a) * far, Math.sin(a) * far];
          });
        return at.map((b, i) => [[0, 0], b, at[(i + 1) % around]]);
      },
      deep: clamp(Math.min(width, depth) * 0.12, 0.35, 1.1),
    };
  } else {
    // A river: along its longer side, bending a little, narrower in places, and closing at its ends.
    const long = Math.max(width, depth),
      wide = Math.min(width, depth),
      along = width > depth,
      bends = Math.max(1, long / Math.max(26, wide * 3)),
      close = (s) => Math.sqrt(Math.max(0, 1 - Math.abs((2 * s) / long) ** 7)),
      middle = (s) => wide * 0.17 * Math.sin((s / long) * bends * TAU + p),
      half = (s) => wide * (0.3 + 0.035 * Math.sin((s / long) * bends * 2.3 * TAU + q)) * close(s);
    shape = {
      shore(u, v) {
        const [s, t] = along ? [u, v] : [v, u];
        return Math.min(
          half(clamp(s, -long / 2, long / 2)) - Math.abs(t - middle(s)),
          long / 2 - Math.abs(s),
        );
      },
      rim(out) {
        const steps = Math.max(12, Math.round(long / 1.4)),
          edge = (i) => {
            const s = (i / steps - 0.5) * (long + out * 2),
              h = half(clamp(s, -long / 2, long / 2)) + out,
              m = middle(s);
            return [m - h, m + h].map((t) => (along ? [s, t] : [t, s]));
          };
        return Array.from({ length: steps }, (_, i) => {
          const [a, b] = edge(i),
            [c, d] = edge(i + 1);
          return [
            [a, b, d],
            [a, d, c],
          ];
        }).flat();
      },
      deep: clamp(wide * 0.12, 0.35, 1),
    };
  }
  shape.key = key;
  shape.far = Math.hypot(width, depth) / 2 + BANK;
  shapes.set(w, shape);
  return shape;
}
const within = (w, x, z) => {
  const dx = x - (w.x || 0),
    dz = z - (w.z || 0),
    c = Math.cos(w.turn || 0),
    s = Math.sin(w.turn || 0);
  return [dx * c - dz * s, dx * s + dz * c];
};
// How far inside the shore of a water a place is, in metres; null when it is nowhere near.
export function insideShore(w, x, z) {
  const shape = shapeOf(w);
  if (Math.hypot(x - (w.x || 0), z - (w.z || 0)) > shape.far) return null;
  return shape.shore(...within(w, x, z));
}
// How high the water stands: a little below the land round it unless it is given another level.
// `land` is the height of the land there without any water.
export const waterLevel = (w, land) => (w.level ?? 0.15) - 0.24 + land(w.x || 0, w.z || 0);

// The height of the land at a place once the waters have cut their beds into it.
export function cutBeds(waters, x, z, y, land) {
  for (const w of waters) {
    const d = insideShore(w, x, z);
    if (d === null || d < -BANK) continue;
    const level = waterLevel(w, land);
    if (d >= 0) {
      const { deep } = shapeOf(w);
      y = level - deep * (1 - Math.exp((-SLOPE * d) / deep));
    } else {
      const bank = level + SLOPE * Math.min(-d, LIP);
      y = bank + (y - bank) * ease(clamp((-d - LIP) / (BANK - LIP), 0, 1));
    }
  }
  return y;
}
// How much the ground at a place is a shore's wet earth and gravel, from 0 to 1.
export function shoreGround(waters, x, z) {
  let most = 0;
  for (const w of waters || []) {
    const d = insideShore(w, x, z);
    if (d !== null) most = Math.max(most, ease(clamp((d + 1.7) / 1.5, 0, 1)));
  }
  return most;
}

const surfaces = new Map();
// Puts the waters into a model: the surface of each, and stones along its shore.
export function buildWaters(model, waters, land) {
  for (const w of waters || []) {
    const shape = shapeOf(w),
      level = waterLevel(w, land),
      tag = { waterId: w.id, rounded: false },
      c = Math.cos(w.turn || 0),
      s = Math.sin(w.turn || 0),
      place = (u, v) => [(w.x || 0) + u * c + v * s, (w.z || 0) - u * s + v * c];
    if (!surfaces.has(shape.key)) {
      const positions = [],
        normals = [];
      // A little beyond its shore, under the bank.
      for (const [a, b, d] of shape.rim(0.5))
        for (const [u, v] of [a, d, b]) {
          positions.push(u, 0, v);
          normals.push(0, 1, 0);
        }
      surfaces.set(shape.key, registerGeometry(positions, normals));
    }
    const { key, pos, size } = surfaces.get(shape.key),
      [mx, mz] = place(pos[0], pos[2]);
    model.mesh(key, [mx, level, mz], size, '#4d879c', {
      ...tag,
      surface: 'water',
      terrainFeature: 'lake',
      rotation: [0, w.turn || 0, 0],
      opacity: 0.86,
      roughness: 0.15,
    });
    // Stones in ones and twos.
    const rim = shape.rim(0.1);
    rim.forEach(([a, b, d], i) => {
      const [u, v] = a[0] || a[1] ? (i % 2 ? d : a) : b,
        chance = Math.abs(Math.sin((u + (w.x || 0)) * 12.7 + v * 78.2) * 43758.5) % 1;
      if (chance > 0.34) return;
      const [x, z] = place(u, v),
        big = 0.28 + chance * 1.5;
      model.mesh(
        'sphere',
        [x, level + big * 0.06, z],
        [big * 1.35, big * 0.62, big],
        chance < 0.15 ? '#8e897c' : '#9c9686',
        { ...tag, surface: 'terrain', terrainFeature: 'shore-rock', rotation: [0, chance * 19, 0] },
      );
    });
  }
}

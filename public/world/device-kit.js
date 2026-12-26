// A small workbench for modelling devices: parts are placed in the device's own frame (x to its
// right, y up, z out of its front) wherever it is fixed and whichever way it faces.
//
// at: { x, y, z, facing } in the world's metres; facing 0 looks along +z.
import { registerGeometry } from './world-geometry.js';
const TAU = Math.PI * 2;
// A thin hoop, for a wire guard or a wave going out: the usual torus is as thick as a doughnut.
const HOOP = (() => {
  const positions = [],
    normals = [],
    around = 48,
    rings = 6,
    at = (i, j) => {
      const a = (i / around) * TAU,
        b = (j / rings) * TAU,
        r = 0.488 + Math.cos(b) * 0.012;
      return [
        [Math.cos(a) * r, Math.sin(b) * 0.012, Math.sin(a) * r],
        [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)],
      ];
    };
  for (let i = 0; i < around; i++)
    for (let j = 0; j < rings; j++)
      for (const [p, q] of [
        [i, j],
        [i + 1, j + 1],
        [i + 1, j],
        [i, j],
        [i, j + 1],
        [i + 1, j + 1],
      ]) {
        const [point, normal] = at(p, q);
        positions.push(...point);
        normals.push(...normal);
      }
  return registerGeometry(positions, normals);
})();
// A rotation in the device's frame as the world's (modelMatrix turns about x, then y, then z).
export function turned(facing, [rx = 0, ry = 0, rz = 0] = []) {
  if (!facing) return [rx, ry, rz];
  if (!rz) return [rx, ry + facing, 0];
  const cx = Math.cos(rx),
    sx = Math.sin(rx),
    cy = Math.cos(ry),
    sy = Math.sin(ry),
    cz = Math.cos(rz),
    sz = Math.sin(rz),
    c = Math.cos(facing),
    s = Math.sin(facing),
    // The part's own rotation, by rows, then the turn about y in front of it.
    row0 = [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz],
    row1 = [cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz],
    row2 = [-sy, sx * cy, cx * cy],
    m0 = row0.map((v, i) => c * v + s * row2[i]),
    m2 = row2.map((v, i) => c * v - s * row0[i]),
    y = Math.asin(Math.max(-1, Math.min(1, -m2[0])));
  // Looking straight along an axis, turning about x and about z are the same thing.
  if (Math.abs(m2[0]) > 0.99999) return [Math.atan2(m0[1] * Math.sign(y), row1[1]), y, 0];
  return [Math.atan2(m2[1], m2[2]), y, Math.atan2(row1[0], m0[0])];
}
// The rotation that stands a cylinder along (dx, dy, dz).
export function along([dx, dy, dz]) {
  const length = Math.hypot(dx, dy, dz) || 1,
    x = Math.asin(Math.max(-1, Math.min(1, dz / length)));
  return [x, 0, Math.atan2(-dx, dy)];
}
const FLAT = [Math.PI / 2, 0, 0],
  SIDEWAYS = [0, 0, Math.PI / 2];
export const hoopSize = (r) => HOOP.size.map((v) => v * r * 2);
export class Kit {
  constructor(model, record, at) {
    this.model = model;
    this.record = record;
    this.at = at;
    this.facing = at.facing || 0;
    this.sin = Math.sin(this.facing);
    this.cos = Math.cos(this.facing);
    // Homes drawn the other way round: figures and digits are laid out so they still read right.
    this.hand = model.mirrored ? -1 : 1;
    this.extra = { device: record.device.id, devicePin: record.device.pin };
    record.updates ??= [];
  }
  world([x, y, z]) {
    const { at, sin, cos } = this;
    return [at.x + cos * x + sin * z, at.y + y, at.z - sin * x + cos * z];
  }
  add(shape, p, size, color, { rotation, ...props } = {}) {
    return this.model.mesh(shape, this.world(p), size, color, {
      ...this.extra,
      ...props,
      rotation: turned(this.facing, rotation),
    });
  }
  box(x, y, z, w, h, d, color, props = {}) {
    return this.add('box', [x, y, z], [w, h, d], color, {
      rounded: Math.min(w, h, d) > 0.015,
      ...props,
    });
  }
  ball(x, y, z, r, color, props) {
    const [w, h, d] = Array.isArray(r) ? r : [r * 2, r * 2, r * 2];
    return this.add('sphere', [x, y, z], [w, h, d], color, props);
  }
  // A cylinder along one of the device's axes.
  can(x, y, z, r, length, color, axis = 'z', props = {}) {
    return this.add('cylinder', [x, y, z], [r * 2, length, r * 2], color, {
      rotation: axis === 'z' ? FLAT : axis === 'x' ? SIDEWAYS : [0, 0, 0],
      ...props,
    });
  }
  // A ring seen from the front, or lying down.
  ring(x, y, z, r, color, props = {}) {
    const { lying, ...rest } = props;
    return this.add('torus', [x, y, z], [r * 2, r * 2, r * 2], color, {
      rotation: lying ? [0, 0, 0] : FLAT,
      ...rest,
    });
  }
  hoop(x, y, z, r, color, props = {}) {
    return this.add(HOOP.key, [x, y, z], hoopSize(r), color, { rotation: FLAT, ...props });
  }
  // A straight rod between two points of the device's frame.
  rod(a, b, r, color, props = {}) {
    return this.wire(this.world(a), this.world(b), r, color, props);
  }
  // The same between two points of the world.
  wire(a, b, r, color, props = {}) {
    const d = b.map((v, i) => v - a[i]);
    return this.model.mesh(
      'cylinder',
      a.map((v, i) => (v + b[i]) / 2),
      [r * 2, Math.hypot(...d), r * 2],
      color,
      { ...this.extra, ...props, rotation: along(d) },
    );
  }
  // Moves a part to another place and rotation in the device's frame.
  put(part, p, rotation) {
    if (p) {
      const [x, y, z] = this.world(p);
      part.pos[0] = x;
      part.pos[1] = y;
      part.pos[2] = z;
    }
    if (rotation) part.rotation = turned(this.facing, rotation);
  }
  screws(w, h, z, y = 0) {
    for (const x of [-1, 1])
      for (const up of [-1, 1])
        this.can((x * w) / 2, y + (up * h) / 2, z, 0.008, 0.008, '#9aa3a8', 'z', STEEL);
  }
  // What it does each frame: called with { s, env, t, dt, reduced, live, ... } (see World3D).
  each(update) {
    this.record.updates.push(update);
  }
}
export const STEEL = { surface: 'steel', roughness: 0.32 },
  GLASS = { surface: 'glass', opacity: 0.32, roughness: 0.08 },
  PLASTIC = { surface: 'plain', roughness: 0.45 },
  RUBBER = { surface: 'plain', roughness: 0.85 };
export { TAU };

// Seven-segment figures that show a number: kit.digits(...) gives back show(text, lit).
const SEGMENTS = {
  0: 'abcdef',
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  '-': 'g',
  ' ': '',
};
export function digits(kit, { x = 0, y = 0, z, count = 3, height = 0.09, color = '#ff8a2a' }) {
  const wide = height * 0.52,
    step = height * 0.82,
    thick = height * 0.13,
    figures = [];
  for (let i = 0; i < count; i++) {
    const cx = x + kit.hand * (i - (count - 1) / 2) * step,
      segment = (dx, dy, w, h) =>
        kit.box(cx + kit.hand * dx, y + dy, z, w, h, 0.004, '#241812', {
          rounded: false,
          surface: 'plain',
        }),
      half = height / 2 - thick / 2,
      side = wide / 2 - thick / 2,
      flat = wide - thick * 1.4,
      tall = height / 2 - thick * 1.1;
    figures.push({
      a: segment(0, half, flat, thick),
      g: segment(0, 0, flat, thick),
      d: segment(0, -half, flat, thick),
      f: segment(-side, height / 4, thick, tall),
      b: segment(side, height / 4, thick, tall),
      e: segment(-side, -height / 4, thick, tall),
      c: segment(side, -height / 4, thick, tall),
    });
  }
  let shown = null;
  return (value, lit = true, shade = color) => {
    const text = lit ? String(value).slice(0, count).padStart(count) : ' '.repeat(count);
    if (text + shade === shown) return;
    shown = text + shade;
    figures.forEach((figure, i) => {
      const on = SEGMENTS[text[i]] ?? '';
      for (const [name, part] of Object.entries(figure)) {
        const bright = on.includes(name);
        part.color = bright ? shade : '#241812';
        part.emission = bright ? 0.9 : 0;
      }
    });
  };
}
// Lights a part up in a colour, or lets it go dark.
export function glow(part, on, color, dark = '#3a3f42') {
  const level = Number(on);
  part.color = level > 0 ? color : dark;
  part.emission = level;
}

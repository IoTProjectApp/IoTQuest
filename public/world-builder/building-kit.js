// Buildings and building parts to any size: walls with framed windows and hinged doors, tiled roofs
// with gutters, stairs, fences and balconies. The World Builder's own buildings (made-pieces.js) are
// put together from these.
// Everything is drawn with `add(shape, [x, y, z], [width, height, depth], colour, rest)` in the
// building's own metres: y up from its base, its front to +z.

import { registerGeometry } from '../world/world-geometry.js';
import { turnRotation } from '../world/world-layout.js';

const HALF = Math.PI / 2;
// A flat outline pulled out along z into a solid: [[x, y], ...] going round to the left.
export function extruded(outline, deep) {
  const positions = [],
    normals = [],
    [cx, cy] = [0, 1].map((k) => outline.reduce((sum, p) => sum + p[k], 0) / outline.length),
    put = (points, normal) => {
      for (const p of points) {
        positions.push(...p);
        normals.push(...normal);
      }
    };
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length],
      long = Math.hypot(bx - ax, by - ay),
      f = deep / 2;
    put(
      [
        [cx, cy, f],
        [ax, ay, f],
        [bx, by, f],
      ],
      [0, 0, 1],
    );
    put(
      [
        [cx, cy, -f],
        [bx, by, -f],
        [ax, ay, -f],
      ],
      [0, 0, -1],
    );
    const out = [(by - ay) / long, (ax - bx) / long, 0];
    put(
      [
        [ax, ay, f],
        [ax, ay, -f],
        [bx, by, -f],
      ],
      out,
    );
    put(
      [
        [ax, ay, f],
        [bx, by, -f],
        [bx, by, f],
      ],
      out,
    );
  });
  return registerGeometry(positions, normals);
}
export function shade(hex, by) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export const GLASS = { surface: 'glass', opacity: 0.5, roughness: 0.12, isWindow: true };
const SQUARE = { rounded: false };

// Draws on a wall instead: u along it from its middle, y up, n out from its face. turn: which way it
// faces, 0 being +z. `more` goes on every piece.
export const onWall =
  (add, [x, y, z], turn = 0, more = {}) =>
  (shape, [u, up, n], size, color, { rotation = [0, 0, 0], ...extra } = {}) =>
    add(
      shape,
      [
        x + u * Math.cos(turn) + n * Math.sin(turn),
        y + up,
        z - u * Math.sin(turn) + n * Math.cos(turn),
      ],
      size,
      color,
      { ...more, ...extra, rotation: turnRotation(rotation, turn) },
    );

// ---- Openings --------------------------------------------------------------------------------------
// A framed window with a sill, `panes` across and one or two rows. u: its middle; y: its foot.
export function windowIn(put, { u = 0, y, w, h, trim, glass, panes, bars = true, thick = 0.22 }) {
  const f = 0.07,
    out = thick / 2 + 0.02,
    across = panes || Math.max(1, Math.round(w / 0.75));
  put('box', [u, y + h / 2, 0], [w - 0.02, h - 0.02, 0.03], glass, GLASS);
  for (const e of [-1, 1]) {
    put('box', [u + (e * (w - f)) / 2, y + h / 2, 0], [f, h, thick + 0.05], trim, SQUARE);
    put('box', [u, y + h / 2 + (e * (h - f)) / 2, 0], [w, f, thick + 0.05], trim, SQUARE);
  }
  for (let i = 1; i < across; i++)
    put('box', [u - w / 2 + (w * i) / across, y + h / 2, 0], [0.045, h - f, 0.07], trim, SQUARE);
  if (bars && h > 1.05) put('box', [u, y + h * 0.62, 0], [w - f, 0.04, 0.06], trim, SQUARE);
  put('box', [u, y - 0.03, out], [w + 0.2, 0.07, 0.16], shade(trim, 0.92), SQUARE);
  put('box', [u, y + h + 0.06, out - 0.03], [w + 0.14, 0.1, 0.07], trim, SQUARE);
}
// A door on hinges in its frame, standing `open` radians open. hinge: which side it hangs on.
export function doorIn(
  put,
  { u = 0, y = 0, w, h, color, trim, open = 0, hinge = 'left', thick = 0.22, light = false },
) {
  const f = 0.08,
    dir = hinge === 'right' ? -1 : 1,
    leaf = w - f * 2 - 0.02,
    tall = h - f - 0.03,
    from = u - dir * (w / 2 - f),
    a = dir * open,
    // Along the leaf from its hinges, up, and out of its face.
    on = (along, up, n, size, c, extra = {}) =>
      put(
        extra.shape || 'box',
        [
          from + dir * along * Math.cos(open) + n * Math.sin(a),
          y + 0.02 + up,
          -along * Math.sin(open) + n * Math.cos(a),
        ],
        size,
        c,
        { ...SQUARE, ...extra, rotation: [0, a, 0] },
      );
  for (const e of [-1, 1])
    put('box', [u + e * (w / 2 - f / 2), y + h / 2, 0], [f, h, thick + 0.05], trim, SQUARE);
  put('box', [u, y + h - f / 2, 0], [w, f, thick + 0.05], trim, SQUARE);
  on(leaf / 2, tall / 2, 0, [leaf, tall, 0.05], color, { surface: 'timber' });
  for (const face of [-1, 1]) {
    for (const [at, high] of light
      ? [[0.24, 0.32]]
      : [
          [0.25, 0.34],
          [0.71, 0.44],
        ])
      on(leaf / 2, tall * at, face * 0.031, [leaf - 0.24, tall * high, 0.018], shade(color, 1.13), {
        surface: 'timber',
      });
    on(leaf - 0.1, tall * 0.47, face * 0.065, [0.13, 0.03, 0.03], '#c9b071', { roughness: 0.28 });
    on(leaf - 0.1, tall * 0.47, face * 0.035, [0.05, 0.16, 0.02], '#a8925c', { roughness: 0.35 });
  }
  if (light)
    on(leaf / 2, tall * 0.7, 0, [leaf - 0.26, tall * 0.42, 0.056], '#9fc0c8', {
      surface: 'glass',
      roughness: 0.1,
    });
}
// A roller door of ribbed slats, `open` of the way up (0–1).
export function rollerIn(put, { u = 0, y = 0, w, h, color, trim, open = 0 }) {
  const slats = Math.max(3, Math.round(h / 0.32)),
    each = h / slats,
    shown = Math.round(slats * (1 - open * 0.9));
  for (const e of [-1, 1])
    put('box', [u + e * (w / 2 + 0.05), y + h / 2, 0.02], [0.12, h, 0.3], trim, SQUARE);
  put('box', [u, y + h + 0.12, 0.04], [w + 0.34, 0.28, 0.4], trim, SQUARE);
  for (let i = 0; i < shown; i++)
    put(
      'box',
      [u, y + h - (i + 0.5) * each, -0.02],
      [w, each - 0.025, 0.07],
      shade(color, i % 2 ? 0.97 : 1.02),
      { ...SQUARE, surface: 'steel', roughness: 0.5 },
    );
}
// A wall from the ground up, `length` long, with holes for its openings:
// { u, w, y (its foot), h, kind: 'window' | 'door' | 'roller' | 'gap', ... }.
export function wall(
  put,
  { length, height, thick = 0.22, color, surface, openings = [], ...look },
) {
  const extra = { architectureMesh: true, ...(surface && { surface }) },
    block = (u0, u1, y0, y1) =>
      u1 - u0 > 0.01 &&
      y1 - y0 > 0.01 &&
      put('box', [(u0 + u1) / 2, (y0 + y1) / 2, 0], [u1 - u0, y1 - y0, thick], color, extra),
    holes = [...openings].sort((a, b) => (a.u || 0) - (b.u || 0));
  let from = -length / 2;
  for (const hole of holes) {
    const { u = 0, w, y = 0, h, kind } = hole,
      left = u - w / 2,
      right = u + w / 2;
    block(from, left, 0, height);
    block(left, right, 0, y);
    block(left, right, y + h, height);
    from = right;
    const about = { ...look, thick, ...hole };
    if (kind === 'window') windowIn(put, about);
    else if (kind === 'door') doorIn(put, { ...about, color: hole.color || look.door });
    else if (kind === 'roller') rollerIn(put, { ...about, color: hole.color || look.door });
  }
  block(from, length / 2, 0, height);
}
// Windows spread evenly along a wall, keeping clear of what else is in it.
export function windowsAlong(length, { y, h, w = 1.5, every = 3, clear = [] }) {
  const n = Math.max(1, Math.floor(length / every));
  return Array.from({ length: n }, (_, i) => ({
    kind: 'window',
    u: ((i + 0.5) / n - 0.5) * length,
    w: Math.min(w, length / n - 0.7),
    y,
    h,
  })).filter(
    (o) => o.w > 0.5 && clear.every((c) => Math.abs((c.u || 0) - o.u) > (c.w + o.w) / 2 + 0.25),
  );
}

// ---- Roofs -----------------------------------------------------------------------------------------
// A pitched roof over w × d from the top of its walls (y), ridge along the longer side, with tiled
// slopes, gable ends in the wall's colour, ridge tiles, bargeboards and gutters.
export function pitchedRoof(
  add,
  { y, w, d, rise, eaves = 0.35, color, wallColor, trim, surface, more },
) {
  const along = w >= d,
    long = along ? w : d,
    deep = along ? d : w,
    roof = { ...more, isRoof: true },
    put = onWall(add, [0, y, 0], along ? 0 : HALF, roof),
    pitch = Math.atan2(rise, deep / 2),
    slope = Math.hypot(rise, deep / 2) + eaves,
    thick = 0.12;
  for (const e of [-1, 1]) {
    const mid = slope / 2 - eaves,
      // From the ridge down.
      z = deep / 2 - mid * Math.cos(pitch),
      up = mid * Math.sin(pitch);
    put('box', [0, up + thick / 2, e * z], [long + eaves * 2, thick, slope], color, {
      ...SQUARE,
      surface: 'roof',
      rotation: [e * pitch, 0, 0],
    });
    // The board and gutter along the eaves.
    const ez = deep / 2 + eaves * Math.cos(pitch),
      ey = -eaves * Math.sin(pitch);
    put('box', [0, ey, e * ez], [long + eaves * 2, 0.16, 0.04], trim, SQUARE);
    put(
      'cylinder',
      [0, ey + 0.02, e * (ez + 0.07)],
      [0.12, long + eaves * 2, 0.12],
      shade(trim, 0.9),
      {
        surface: 'steel',
        rotation: [0, 0, HALF],
      },
    );
    for (const s of [-1, 1])
      put('box', [s * (long / 2 + eaves), up - 0.02, e * z], [0.05, 0.2, slope], trim, {
        ...SQUARE,
        rotation: [e * pitch, 0, 0],
      });
  }
  put('cylinder', [0, rise + thick * 1.1, 0], [0.2, long + eaves * 2, 0.2], shade(color, 0.86), {
    surface: 'roof',
    rotation: [0, 0, HALF],
  });
  for (const s of [-1, 1])
    put('gable', [s * (long / 2 - 0.11), rise / 2 - 0.02, 0], [deep, rise, 0.2], wallColor, {
      rotation: [0, HALF, 0],
      ...(surface && { surface }),
      architectureMesh: true,
    });
}
// A flat roof behind a parapet.
export function flatRoof(add, { y, w, d, color, trim, more }) {
  const roof = { ...more, isRoof: true };
  add('box', [0, y + 0.09, 0], [w, 0.18, d], color, { ...roof, ...SQUARE, surface: 'stone' });
  for (const [x, z, lw, ld] of [
    [0, d / 2, w + 0.24, 0.2],
    [0, -d / 2, w + 0.24, 0.2],
    [w / 2, 0, 0.2, d],
    [-w / 2, 0, 0.2, d],
  ]) {
    add('box', [x, y + 0.3, z], [lw, 0.6, ld], trim, {
      ...roof,
      ...SQUARE,
      architectureMesh: true,
    });
    add('box', [x, y + 0.62, z], [lw + 0.08, 0.06, ld + 0.08], shade(trim, 0.86), {
      ...roof,
      ...SQUARE,
    });
  }
}
export function chimney(add, { x, y, z, high = 1.5, color = '#a5654d', more }) {
  add('box', [x, y + high / 2, z], [0.62, high, 0.5], color, {
    ...more,
    isRoof: true,
    surface: 'brick',
  });
  add('box', [x, y + high + 0.05, z], [0.76, 0.1, 0.64], '#8f8a80', {
    ...more,
    isRoof: true,
    ...SQUARE,
  });
  for (const dx of [-0.15, 0.15])
    add('cylinder', [x + dx, y + high + 0.2, z], [0.18, 0.26, 0.18], '#b5694a', {
      ...more,
      isRoof: true,
    });
}
// A striped awning over a shopfront, sloping out from the wall.
export function awning(put, { u = 0, y, w, reach = 1.2, color, more }) {
  const n = Math.max(4, Math.round(w / 0.42)),
    each = w / n,
    tilt = 0.34;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? '#f3efe4' : color,
      at = u - w / 2 + (i + 0.5) * each;
    put('box', [at, y - Math.sin(tilt) * reach * 0.5, reach * 0.5 + 0.1], [each, 0.04, reach], c, {
      ...more,
      ...SQUARE,
      surface: 'fabric',
      rotation: [tilt, 0, 0],
    });
    put('box', [at, y - Math.sin(tilt) * reach - 0.1, reach * 0.96 + 0.1], [each, 0.2, 0.03], c, {
      ...more,
      ...SQUARE,
      surface: 'fabric',
    });
  }
}

// ---- Smaller parts ---------------------------------------------------------------------------------
export function railing(put, { length, height = 1, color, every = 0.13, glass = false }) {
  const posts = Math.max(1, Math.round(length / 1.5));
  for (let i = 0; i <= posts; i++)
    put('box', [-length / 2 + (length * i) / posts, height / 2, 0], [0.06, height, 0.06], color, {
      surface: 'steel',
    });
  put('box', [0, height, 0], [length + 0.06, 0.05, 0.08], color, {
    surface: 'steel',
    rounded: true,
  });
  put('box', [0, 0.1, 0], [length, 0.035, 0.035], color, { surface: 'steel' });
  if (glass)
    put('box', [0, height * 0.53, 0], [length - 0.1, height * 0.78, 0.02], '#a9c9cf', {
      surface: 'glass',
      opacity: 0.35,
    });
  else
    for (let i = 1; i < length / every; i++)
      put(
        'cylinder',
        [-length / 2 + i * every, height * 0.54, 0],
        [0.022, height * 0.88, 0.022],
        color,
        {
          surface: 'steel',
        },
      );
}
export function fence(put, { length, height = 1.15, color }) {
  const posts = Math.max(1, Math.round(length / 1.5)),
    boards = Math.round(length / 0.155);
  for (let i = 0; i <= posts; i++) {
    const u = -length / 2 + (length * i) / posts;
    put('box', [u, height / 2 + 0.03, 0], [0.1, height + 0.1, 0.1], shade(color, 0.86), {
      surface: 'timber',
    });
    put('box', [u, height + 0.1, 0], [0.14, 0.04, 0.14], shade(color, 0.8), { surface: 'timber' });
  }
  for (const y of [0.3, 0.86])
    put('box', [0, y * height, -0.035], [length, 0.08, 0.04], shade(color, 0.9), {
      surface: 'timber',
    });
  for (let i = 0; i < boards; i++) {
    const u = -length / 2 + ((i + 0.5) * length) / boards,
      lift = ((i * 37) % 5) * 0.004;
    put(
      'box',
      [u, height * 0.5 + 0.05 + lift, 0.012],
      [0.115, height * 0.92, 0.022],
      shade(color, 0.96 + ((i * 53) % 7) * 0.013),
      {
        surface: 'timber',
        rounded: false,
      },
    );
    put(
      'box',
      [u, height * 0.96 + 0.05 + lift, 0.012],
      [0.081, 0.081, 0.022],
      shade(color, 0.96 + ((i * 53) % 7) * 0.013),
      {
        surface: 'timber',
        rounded: false,
        rotation: [0, 0, Math.PI / 4],
      },
    );
  }
}

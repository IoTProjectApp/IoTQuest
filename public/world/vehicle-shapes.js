// The shapes of the town's vehicles for the detailed renderer (see vehicle-fleet.js): sculpted
// bodies with wheel arches, glazing, seats, lamps and trim. No WebGL here, so it can be tested
// in Node.
//
// A vehicle faces +z with its wheels on y = 0, in metres. Its parts are grouped by what they are
// made of ('paint', 'glass', 'dark'…), and each group is one shape, drawn under the key
// 'vehicle:<kind>:<group>' (vehicleShape). Shapes come out one unit across, `reach` metres to a
// unit, centred `middle` metres up, so they are placed and scaled like the game's other shapes.
// Wheels are shapes of their own, one unit across with their axle along x.

const { abs, cos, hypot, max, min, PI, sin, sqrt } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => max(0, min(1, t));
const smooth = (t) => (t = clamp01(t)) * t * (3 - 2 * t);
// A line through [at, value] points, eased from each to the next.
const curve = (points) => (z) => {
  if (z <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++)
    if (z <= points[i][0]) {
      const [z0, a] = points[i - 1],
        [z1, b] = points[i];
      return mix(a, b, smooth((z - z0) / (z1 - z0)));
    }
  return points.at(-1)[1];
};

// Edges sharper than this stay sharp; gentler ones are shaded as one curved surface.
const CREASE = cos((38 * PI) / 180);

class Builder {
  constructor() {
    this.groups = new Map();
    this.group = 'paint';
  }
  use(group, fn) {
    const before = this.group;
    this.group = group;
    fn();
    this.group = before;
  }
  tri(a, b, c) {
    if (!this.groups.has(this.group)) this.groups.set(this.group, []);
    this.groups.get(this.group).push(a, b, c);
  }
  // Corners anticlockwise as seen from outside.
  quad(a, b, c, d) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  // A grid of points, rows × columns, as a surface; flip turns it to face the other way.
  sheet(rows, { flip = false, group = null } = {}) {
    for (let i = 1; i < rows.length; i++)
      for (let j = 1; j < rows[i].length; j++) {
        const [a, b, c, d] = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]],
          add = () => (flip ? this.quad(a, d, c, b) : this.quad(a, b, c, d));
        const name = group?.(i, j);
        if (name) this.use(name, add);
        else add();
      }
  }
  // A box with its edges rounded by r.
  box(x, y, z, w, h, d, r = 0.02) {
    r = min(r, w / 2, h / 2, d / 2);
    const [a, b, c] = [w / 2, h / 2, d / 2],
      steps = r > 0.03 ? 2 : 1,
      n = steps * 2 + 2,
      // Positions along one face of the cube the box is swelled from.
      line = Array.from({ length: n }, (_, i) =>
        i <= steps ? -1 + (i / steps) * 0.0001 : 1 - ((n - 1 - i) / steps) * 0.0001,
      ),
      corner = (i) => (i <= steps ? i / steps - 1 : (i - steps - 1) / steps);
    for (const [axis, sign] of [0, 1, 2].flatMap((k) => [
      [k, 1],
      [k, -1],
    ])) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3,
        half = [a, b, c],
        rows = line.map((_, i) =>
          line.map((__, j) => {
            // A direction from the corner's centre, pushed out to the rounding.
            const dir = [0, 0, 0],
              core = [0, 0, 0];
            dir[axis] = sign;
            dir[u] = corner(i);
            dir[v] = corner(j);
            core[axis] = sign * (half[axis] - r);
            core[u] = (i <= steps ? -1 : 1) * (half[u] - r);
            core[v] = (j <= steps ? -1 : 1) * (half[v] - r);
            const l = hypot(...dir) || 1;
            return [
              x + core[0] + (dir[0] / l) * r,
              y + core[1] + (dir[1] / l) * r,
              z + core[2] + (dir[2] / l) * r,
            ];
          }),
        );
      this.sheet(rows, { flip: sign > 0 });
    }
  }
  // A flat bar from p to q, `across` wide in the direction given and `thick` deep.
  bar(p, q, across, wide, thick) {
    const along = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      out = unit(cross(along, across)),
      side = unit(across),
      at = (e, s, o) => e.map((v, i) => v + side[i] * s * wide * 0.5 + out[i] * o * thick * 0.5),
      ring = (e) => [at(e, -1, -1), at(e, 1, -1), at(e, 1, 1), at(e, -1, 1)],
      [a, b] = [ring(p), ring(q)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(a[i], a[j], b[j], b[i]);
    }
    this.quad(a[3], a[2], a[1], a[0]);
    this.quad(b[0], b[1], b[2], b[3]);
  }
  // A curved pane between four corners (anticlockwise from outside), bulging outward.
  pane(a, b, c, d, bulge = 0.03, n = 6) {
    const normal = unit(cross(sub(b, a), sub(d, a))),
      rows = Array.from({ length: n + 1 }, (_, i) =>
        Array.from({ length: n + 1 }, (__, j) => {
          const [u, v] = [j / n, i / n],
            out = bulge * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2 * 0.5);
          return [0, 1, 2].map(
            (k) => mix(mix(a[k], b[k], u), mix(d[k], c[k], u), v) + normal[k] * out,
          );
        }),
      );
    this.sheet(rows);
  }
  // Something turned round an axle along x: [distance out, along the axle] points.
  turned(profile, n = 28, [x, y, z] = [0, 0, 0]) {
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * PI * 2;
      return profile.map(([r, along]) => [x + along, y + cos(t) * r, z + sin(t) * r]);
    });
    this.sheet(rows);
  }
  ball(x, y, z, rx, ry = rx, rz = rx, n = 10) {
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const p = (i / n) * PI;
      return Array.from({ length: n * 2 + 1 }, (__, j) => {
        const t = (j / n) * PI;
        return [x + sin(p) * cos(t) * rx, y + cos(p) * ry, z + sin(p) * sin(t) * rz];
      });
    });
    this.sheet(rows);
  }
  shape(group, { reach = 1, middle = 0 } = {}) {
    const points = this.groups.get(group);
    if (!points) return null;
    const corners = new Map(),
      faces = [];
    for (let i = 0; i < points.length; i += 3) {
      const [a, b, c] = points.slice(i, i + 3),
        n = cross(sub(b, a), sub(c, a)),
        l = hypot(...n);
      faces.push(l > 1e-10 ? n : null);
    }
    const id = (p) => p.map((v) => Math.round(v * 2000)).join();
    points.forEach((p, i) => {
      const face = faces[Math.floor(i / 3)];
      if (!face) return;
      const key = id(p);
      if (!corners.has(key)) corners.set(key, []);
      corners.get(key).push(face);
    });
    const position = [],
      normal = [];
    points.forEach((p, i) => {
      const face = faces[Math.floor(i / 3)];
      if (!face) return;
      const own = unit(face),
        sum = [0, 0, 0];
      for (const other of corners.get(id(p)))
        if (dot(own, unit(other)) > CREASE) other.forEach((v, k) => (sum[k] += v));
      position.push(p[0] / reach, (p[1] - middle) / reach, p[2] / reach);
      normal.push(...unit(sum));
    });
    return { position: new Float32Array(position), normal: new Float32Array(normal) };
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (a) => {
    const l = hypot(...a) || 1;
    return a.map((v) => v / l);
  };

// A body drawn out along z: how high its top is and how wide it is at each point, with arches cut
// for the wheels and its ends rounded. Returns ways to lay panes and trim on its surface.
function hull(b, spec) {
  const { L, W, top, sill = 0.2, wheel, axles, round = 0.14, barrel = 0.045, tuck = null } = spec,
    end = L / 2,
    arch = wheel + 0.075,
    // How far in from the ends' full outline, 0 along the body to 1 at the very end.
    near = (z) => clamp01((abs(z) - (end - round)) / round),
    inset = (z) => (1 - sqrt(max(0, 1 - near(z) ** 2))) * round,
    half = (z) => (W / 2) * (1 - 0.09 * (abs(z) / end) ** 6) - inset(z) * 0.8,
    crown = (z) => top(z) - inset(z) * 0.6,
    floor = (z) => {
      let y = sill + inset(z) * 0.5;
      for (const at of axles) {
        const d = abs(z - at);
        if (d < arch) y = max(y, wheel + sqrt(arch * arch - d * d));
      }
      return y;
    },
    side = (z, y) => {
      const s = clamp01((y - sill) / (min(top(z), spec.shoulder ?? 9) - sill)),
        lean = tuck ? tuck(z, y) : 0;
      return half(z) * (1 - barrel + barrel * sin(PI * s ** 0.75)) - lean;
    };
  const at = new Set();
  for (let i = 0, n = Math.round(L / 0.085); i <= n; i++) at.add(-end + (i / n) * L);
  for (let i = 1; i <= 4; i++)
    for (const e of [-1, 1]) at.add(e * (end - round * (1 - i / 4) ** 2));
  for (const a of axles) {
    for (const e of [-1, 1]) at.add(a + e * (arch + 0.004));
    for (let i = 0; i <= 14; i++) at.add(a + arch * cos((PI * i) / 14));
  }
  for (const z of spec.stations || []) at.add(z);
  const stations = [...at].filter((z) => abs(z) <= end + 1e-9).sort((p, q) => p - q),
    SIDE = spec.rows ?? 9,
    section = (z) => {
      const y0 = floor(z),
        y1 = crown(z) - (spec.edge ?? 0.05),
        half1 = side(z, y1),
        right = [[side(z, y0) * 0.8, y0]];
      for (let j = 0; j <= SIDE; j++) {
        const y = mix(y0, y1, j / SIDE);
        right.push([side(z, y), y]);
      }
      const edge = spec.edge ?? 0.05;
      for (const [k, h] of [
        [0.35, 0.62],
        [0.9, 0.93],
        [1.8, 1.02],
      ])
        right.push([half1 - edge * k, y1 + edge * h]);
      right.push([half1 * 0.5, y1 + edge * 1.25], [0, y1 + edge * 1.32]);
      return [
        [0, y0, z],
        ...right.map(([x, y]) => [x, y, z]),
        ...right
          .slice(0, -1)
          .reverse()
          .map(([x, y]) => [-x, y, z]),
        [0, y0, z],
      ];
    },
    rows = stations.map(section),
    n = rows[0].length;
  b.sheet(rows, {
    group: (i, j) => {
      const under = j === 1 || j === n - 1 || j === 2 || j === n - 2;
      if (under) return 'dark';
      const [z0, z1] = [stations[i - 1], stations[i]],
        above = j > SIDE + 4 && j < n - SIDE - 4;
      return above && spec.open && z0 > spec.open[0] && z1 < spec.open[1] ? 'dark' : null;
    },
  });
  // The ends.
  for (const [row, forward] of [
    [rows[0], false],
    [rows.at(-1), true],
  ]) {
    const z = row[0][2],
      mid = [0, (floor(z) + crown(z)) / 2, z];
    for (let j = 1; j < n; j++)
      if (forward) b.tri(mid, row[j - 1], row[j]);
      else b.tri(mid, row[j], row[j - 1]);
  }
  return {
    side,
    crown,
    // Something thin on both sides: between z0 and z1 (which may lean, as functions of how far up)
    // and y0 and y1.
    flank(z0, z1, y0, y1, { lift = 0.006, only = 0, n: count = 5, m = 4 } = {}) {
      const value = (v, t) => (typeof v === 'function' ? v(t) : v);
      for (const e of only ? [only] : [-1, 1])
        b.sheet(
          Array.from({ length: m + 1 }, (_, i) => {
            const v = i / m,
              y = mix(y0, y1, v);
            return Array.from({ length: count + 1 }, (__, j) => {
              const z = mix(value(z0, v), value(z1, v), j / count);
              return [e * (side(z, y) + lift), y, z];
            });
          }),
          { flip: e > 0 },
        );
    },
    // Something thin lying on top, such as a windscreen on a sloping front.
    over(z0, z1, wide, { lift = 0.008, n: count = 8, m = 8 } = {}) {
      b.sheet(
        Array.from({ length: m + 1 }, (_, i) => {
          const z = mix(z0, z1, i / m),
            w = side(z, crown(z) - 0.06) * wide;
          return Array.from({ length: count + 1 }, (__, j) => {
            const u = (j / count) * 2 - 1;
            return [u * w, crown(z) + lift + 0.016 * (1 - u * u), z];
          });
        }),
        { flip: true },
      );
    },
  };
}

// Lamps, plates and bumpers shared by everything on the road.
function ends(b, { L, W, y = 0.64, tail = 0.72, grille = [0.8, 0.16, 0.5], low = 0.3 }) {
  const f = L / 2;
  b.use('dark', () => {
    b.box(0, grille[2], f - 0.02, W * grille[0] * 0.62, grille[1], 0.06, 0.02);
    b.box(0, low, f - 0.035, W * 0.84, 0.13, 0.1, 0.045);
    b.box(0, low, -f + 0.035, W * 0.84, 0.13, 0.1, 0.045);
  });
  b.use('chrome', () => {
    for (let i = -1; i <= 1; i++)
      b.box(
        0,
        grille[2] + (i * grille[1]) / 3.4,
        f + 0.012,
        W * grille[0] * 0.58,
        0.012,
        0.02,
        0.004,
      );
    b.box(0, grille[2], f + 0.02, 0.11, 0.07, 0.02, 0.01);
  });
  for (const e of [-1, 1]) {
    b.use('dark', () => b.box(e * W * 0.355, y, f - 0.055, W * 0.2, 0.15, 0.09, 0.035));
    b.use('head', () => {
      b.box(e * W * 0.33, y, f - 0.026, W * 0.085, 0.09, 0.07, 0.03);
      b.box(e * W * 0.41, y, f - 0.04, W * 0.06, 0.09, 0.07, 0.03);
    });
    b.use('tail', () => b.box(e * W * 0.37, tail, -f + 0.035, W * 0.17, 0.13, 0.09, 0.03));
    b.use(e > 0 ? 'left' : 'right', () => {
      b.box(e * W * 0.385, y - 0.105, f - 0.05, W * 0.12, 0.03, 0.07, 0.01);
      b.box(e * W * 0.37, tail - 0.095, -f + 0.035, W * 0.13, 0.035, 0.08, 0.01);
    });
  }
  b.use('plate', () => {
    b.box(0, low + 0.045, f + 0.022, 0.4, 0.09, 0.012, 0.004);
    b.box(0, tail - 0.12, -f - 0.008, 0.4, 0.09, 0.012, 0.004);
  });
}
// Somebody at the wheel: head, hair, shoulders and arms reaching forward.
function driver(b, x, y, z) {
  b.use('skin', () => {
    b.ball(x, y + 0.27, z, 0.088, 0.112, 0.1);
    b.box(x, y + 0.15, z - 0.01, 0.09, 0.1, 0.09, 0.03);
    for (const e of [-1, 1]) b.ball(x + e * 0.14, y + 0.0, z + 0.34, 0.036, 0.036, 0.036, 6);
  });
  b.use('hair', () => {
    b.ball(x, y + 0.31, z - 0.022, 0.094, 0.095, 0.102);
  });
  b.use('shirt', () => {
    b.box(x, y - 0.05, z, 0.38, 0.32, 0.2, 0.09);
    for (const e of [-1, 1])
      b.bar(
        [x + e * 0.18, y + 0.03, z + 0.03],
        [x + e * 0.15, y - 0.01, z + 0.32],
        [1, 0, 0],
        0.08,
        0.08,
      );
  });
}

// Cars differ in where the roof starts and ends, and how high they stand.
const CARS = {
  sedan: {
    L: 4.05,
    W: 1.74,
    H: 1.38,
    top: [
      [-2.0, 0.84],
      [-1.75, 0.94],
      [-1.2, 0.95],
      [0.72, 0.9],
      [1.5, 0.82],
      [2.02, 0.68],
    ],
    base: [-1.5, 0.88],
    roof: [-0.86, 0.14],
    doors: [-1.02, -0.2, 0.72],
  },
  hatch: {
    L: 3.8,
    W: 1.7,
    H: 1.46,
    top: [
      [-1.9, 0.92],
      [-1.5, 0.97],
      [0.7, 0.93],
      [1.4, 0.84],
      [1.9, 0.7],
    ],
    base: [-1.78, 0.9],
    roof: [-1.36, 0.16],
    doors: [-1.0, -0.18, 0.74],
  },
  suv: {
    L: 4.15,
    W: 1.8,
    H: 1.66,
    sill: 0.27,
    wheel: 0.355,
    top: [
      [-2.07, 1.0],
      [-1.7, 1.08],
      [0.7, 1.04],
      [1.5, 0.98],
      [2.07, 0.82],
    ],
    base: [-1.94, 0.92],
    roof: [-1.62, 0.22],
    doors: [-1.06, -0.2, 0.74],
    rails: true,
  },
};
function car(b, name) {
  const c = CARS[name],
    { L, W, H, base, roof, doors, sill = 0.2, wheel = 0.315 } = c,
    top = curve(c.top),
    axles = [L * 0.315, -L * 0.3],
    body = hull(b, { L, W, top, sill, wheel, axles, open: [base[0] + 0.12, base[1] - 0.12] });
  const y0 = (z) => body.crown(z) - 0.035,
    y1 = H - 0.05,
    low = W * 0.445,
    high = W * 0.35,
    F = (e) => [e * low * 0.97, y0(base[1]), base[1]],
    R = (e) => [e * low * 0.95, y0(base[0]), base[0]],
    f = (e) => [e * high, y1, roof[1]],
    r = (e) => [e * high, y1, roof[0]];
  b.use('glass', () => {
    b.pane(F(-1), F(1), f(1), f(-1), 0.07, 8);
    b.pane(R(1), R(-1), r(-1), r(1), 0.05, 8);
    b.pane(F(1), R(1), r(1), f(1), 0.022);
    b.pane(R(-1), F(-1), f(-1), r(-1), 0.022);
  });
  // The roof, a gently domed skin.
  const rows = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      z = mix(roof[0] - 0.06, roof[1] + 0.05, t),
      dome = 0.055 * (1 - (2 * t - 1) ** 4);
    return Array.from({ length: 13 }, (__, j) => {
      const u = j / 6 - 1;
      return [u * (high + 0.02), y1 - 0.012 + dome * (1 - u ** 4) + 0.012 * (1 - abs(u) ** 8), z];
    });
  });
  b.sheet(rows, { flip: true });
  b.sheet(
    rows.map((row) => row.map(([x, , z]) => [x, y1 - 0.02, z])),
    { group: () => 'dark' },
  );
  const middle = doors[1],
    along = (e, z) => {
      const t = (z - base[0]) / (base[1] - base[0]);
      return [e * low * mix(0.95, 0.97, t), y0(z) + 0.02, z];
    };
  for (const e of [-1, 1]) {
    const out = [0, 0, 1];
    b.bar(F(e), f(e), [0.5 * e, 0, 1], 0.075, 0.045);
    b.bar(R(e), r(e), [0.5 * e, 0, -1], name === 'sedan' ? 0.13 : 0.2, 0.05);
    b.use('dark', () => {
      b.bar(along(e, middle), [e * high * 1.02, y1, middle - 0.04], out, 0.07, 0.04);
      if (name !== 'sedan')
        b.bar(
          along(e, doors[0]),
          [e * high * 1.02, y1, max(doors[0], roof[0]) - 0.02],
          out,
          0.07,
          0.04,
        );
      // Rubber round the foot of the glass.
      b.bar(along(e, base[0]), along(e, base[1]), [0, 1, 0], 0.03, 0.03);
    });
    // Wing mirrors.
    const z = base[1] - 0.2;
    b.box(e * (W / 2 + 0.07), y0(z) + 0.1, z, 0.15, 0.115, 0.1, 0.045);
    b.use('dark', () => b.box(e * (W / 2 - 0.03), y0(z) + 0.05, z, 0.12, 0.03, 0.05, 0.01));
    b.use('chrome', () =>
      b.box(e * (W / 2 + 0.07), y0(z) + 0.1, z - 0.052, 0.12, 0.085, 0.008, 0.003),
    );
  }
  b.use('dark', () => {
    // Shut lines, sills and a line along the foot of each screen.
    for (const z of doors)
      body.flank(z - 0.006, z + 0.006, sill + 0.1, y0(z) - 0.035, { n: 1, m: 8 });
    body.flank(axles[1] + wheel + 0.1, axles[0] - wheel - 0.1, sill + 0.005, sill + 0.085, {
      lift: 0.012,
    });
    for (const [z, rowsAt] of [
      [base[1], 0.97],
      [base[0], 0.95],
    ])
      b.bar(
        [-low * rowsAt, y0(z) + 0.012, z],
        [low * rowsAt, y0(z) + 0.012, z],
        [0, 0, 1],
        0.04,
        0.03,
      );
    // Bonnet and boot lines.
    b.box(0, body.crown(base[1] + 0.12) - 0.002, base[1] + 0.12, W * 0.8, 0.008, 0.012, 0.002);
    if (name === 'sedan')
      b.box(0, body.crown(base[0] - 0.08) - 0.002, base[0] - 0.08, W * 0.76, 0.008, 0.012, 0.002);
    // Wipers.
    for (const x of [-0.42, 0.12])
      b.bar(
        [x, y0(base[1]) + 0.045, base[1] - 0.02],
        [x + 0.42, y0(base[1]) + 0.06, base[1] - 0.05],
        [0, 0, 1],
        0.018,
        0.018,
      );
  });
  b.use('chrome', () => {
    for (const z of [doors[1] + 0.13, doors[0] + 0.13])
      for (const e of [-1, 1])
        b.box(e * (body.side(z, y0(z) - 0.12) + 0.012), y0(z) - 0.12, z, 0.024, 0.026, 0.15, 0.01);
  });
  b.use('dark', () => {
    for (const e of [-1, 1]) b.box(e * W * 0.27, 0.235, -L / 2 + 0.02, 0.09, 0.055, 0.12, 0.025);
  });
  if (c.rails)
    b.use('dark', () => {
      for (const e of [-1, 1])
        b.box(
          e * (high - 0.05),
          H + 0.02,
          mix(roof[0], roof[1], 0.5),
          0.035,
          0.035,
          roof[1] - roof[0] - 0.1,
          0.015,
        );
    });
  // Seats and the wheel, seen through the glass.
  const seat = y0(0);
  b.use('seat', () => {
    for (const e of [-1, 1])
      for (const z of [-0.32, -1.02]) {
        if (z < roof[0] - 0.2) continue;
        b.box(e * 0.36, seat + 0.05, z - 0.02, 0.44, 0.24, 0.13, 0.05);
        b.box(e * 0.36, seat + 0.24, z - 0.03, 0.24, 0.13, 0.08, 0.035);
      }
    b.box(0, seat + 0.02, base[1] - 0.24, W * 0.76, 0.07, 0.22, 0.03);
  });
  ends(b, {
    L,
    W,
    y: top(L / 2) - 0.08,
    tail: top(-L / 2) - 0.1,
    grille: [0.8, 0.13, top(L / 2) - 0.1],
    low: sill + 0.1,
  });
  return {
    reach: L,
    middle: H / 2,
    wheel,
    track: W / 2 - 0.1,
    axles,
    seat: [0.36, seat + 0.02, -0.18],
    height: H,
    length: L,
    width: W,
  };
}

function van(b) {
  const L = 4.5,
    W = 1.82,
    H = 2.08,
    wheel = 0.33,
    top = curve([
      [-2.25, 2.02],
      [-1.9, 2.06],
      [0.62, 2.06],
      [1.42, 1.08],
      [1.8, 1.0],
      [2.25, 0.82],
    ]),
    axles = [L * 0.315, -L * 0.29],
    body = hull(b, {
      L,
      W,
      top,
      sill: 0.24,
      wheel,
      axles,
      edge: 0.09,
      rows: 14,
      shoulder: 2.0,
      tuck: (z, y) => max(0, y - 1.05) * 0.1,
    });
  b.use('window', () => {
    body.over(0.74, 1.36, 0.9, { lift: 0.034 });
    body.flank(
      (t) => 0.2,
      (t) => mix(1.26, 0.82, t),
      1.12,
      1.72,
    );
  });
  b.use('dark', () => {
    for (const z of [0.12, -0.02, -1.12])
      body.flank(z - 0.007, z + 0.007, 0.34, 1.88, { n: 1, m: 10 });
    body.flank((t) => 1.32, 1.334, 0.34, 1.06, { n: 1, m: 8 });
    body.flank(-1.9, 0.0, 1.0, 1.02, { m: 1, lift: 0.012 });
    body.flank(axles[1] + 0.43, axles[0] - 0.43, 0.25, 0.4, { lift: 0.014 });
    b.box(0, 1.2, -L / 2 - 0.004, 0.016, 1.5, 0.012, 0.004);
    for (const x of [-0.5, 0.16])
      b.bar([x, 1.12, 1.42], [x + 0.5, 1.2, 1.33], [0, 0, 1], 0.02, 0.02);
    for (const e of [-1, 1]) b.box(e * (W / 2 + 0.08), 1.22, 1.18, 0.14, 0.24, 0.1, 0.04);
  });
  b.use('window', () => {
    for (const e of [-1, 1]) b.box(e * 0.36, 1.52, -L / 2 - 0.002, 0.56, 0.5, 0.02, 0.01);
  });
  b.use('chrome', () => {
    for (const e of [-1, 1]) b.box(e * 0.1, 1.05, -L / 2 - 0.014, 0.04, 0.16, 0.03, 0.01);
    for (const e of [-1, 1])
      b.box(e * (body.side(0.26, 0.98) + 0.014), 0.98, 0.28, 0.026, 0.03, 0.17, 0.01);
  });
  ends(b, { L, W, y: 0.76, tail: 0.92, grille: [0.86, 0.15, 0.62], low: 0.34 });
  return {
    reach: L,
    middle: H / 2,
    wheel,
    track: W / 2 - 0.1,
    axles,
    height: H,
    length: L,
    width: W,
  };
}

// The bus's panes are laid out from the front; the door is a part of its own (see DOOR).
function bus(b) {
  const L = 6.2,
    W = 2.08,
    H = 2.78,
    wheel = 0.4,
    axles = [L * 0.28, -L * 0.27],
    body = hull(b, {
      L,
      W,
      top: () => H,
      sill: 0.28,
      wheel,
      axles,
      edge: 0.12,
      round: 0.2,
      rows: 14,
      barrel: 0.02,
      tuck: (z, y) => max(0, y - 1.3) * 0.045,
    }),
    f = L / 2;
  b.use('window', () => {
    // Side windows between slim posts, then the wide screens at both ends.
    const from = -f + 0.3,
      to = f - 1.35,
      count = 5,
      each = (to - from) / count;
    for (let i = 0; i < count; i++)
      body.flank(from + i * each + 0.03, from + (i + 1) * each - 0.03, 1.36, 2.24, { lift: 0.008 });
    body.flank(f - 0.42, f - 0.18, 1.3, 2.24, { lift: 0.008 });
    b.pane(
      [-W * 0.41, 1.12, f + 0.012],
      [W * 0.41, 1.12, f + 0.012],
      [W * 0.39, 2.3, f + 0.004],
      [-W * 0.39, 2.3, f + 0.004],
      0.05,
      8,
    );
    b.pane(
      [W * 0.36, 1.5, -f - 0.01],
      [-W * 0.36, 1.5, -f - 0.01],
      [-W * 0.35, 2.2, -f - 0.004],
      [W * 0.35, 2.2, -f - 0.004],
      0.03,
      6,
    );
  });
  b.use('dark', () => {
    b.box(0, 2.46, f - 0.02, W * 0.78, 0.25, 0.08, 0.03);
    body.flank(-f + 0.24, f - 0.2, 0.36, 0.5, { lift: 0.01, n: 30, m: 1 });
    for (const e of [-1, 1]) {
      b.bar(
        [e * W * 0.42, 2.35, f - 0.1],
        [e * (W * 0.5 + 0.14), 2.28, f + 0.16],
        [0, 1, 0],
        0.04,
        0.04,
      );
      b.box(e * (W * 0.5 + 0.14), 2.05, f + 0.16, 0.12, 0.4, 0.09, 0.04);
    }
    for (const x of [-0.62, 0.08])
      b.bar([x, 1.12, f + 0.05], [x + 0.55, 1.42, f + 0.075], [0, 0, 1], 0.025, 0.025);
    // Air conditioning on the roof.
    b.box(0, H + 0.06, -0.9, 1.3, 0.16, 1.7, 0.06);
  });
  b.use('stripe', () => {
    body.flank(-f + 0.24, f - 0.24, 0.98, 1.1, { lift: 0.009, n: 36, m: 1 });
    b.box(0, H + 0.03, 1.1, 0.9, 0.08, 0.9, 0.03);
  });
  // The destination, as rows of lit dots.
  b.use('sign', () => {
    // A number that reads the same in the towns drawn as mirror images.
    const word = [
      '001110111011100',
      '001010101010100',
      '001110101011100',
      '001010101010100',
      '001110111011100',
    ];
    word.forEach((row, i) =>
      [...row].forEach((on, j) => {
        if (+on) b.box((7 - j) * -0.075, 2.54 - i * 0.042, f + 0.024, 0.056, 0.03, 0.012, 0.004);
      }),
    );
  });
  ends(b, { L, W, y: 0.78, tail: 0.96, grille: [0.86, 0.12, 0.62], low: 0.4 });
  return {
    reach: L,
    middle: H / 2,
    wheel,
    track: W / 2 - 0.13,
    axles,
    height: H,
    length: L,
    width: W,
    door: [body.side(1.62, 1.3), 0, f - 0.88],
  };
}
// One pair of bus doors, seen from the +x side: a doorway, and the two leaves that slide open.
function doorway(b) {
  b.use('dark', () => b.box(0.0, 1.33, 0, 0.03, 1.96, 0.88, 0.012));
  b.use('stripe', () => b.box(0.0, 0.44, 0, 0.12, 0.05, 0.86, 0.02));
  return { reach: 2, middle: 1.33 };
}
function leaf(b) {
  b.use('dark', () => {
    for (const z of [-0.19, 0.19]) b.box(0, 0, z, 0.036, 1.86, 0.045, 0.012);
    for (const y of [-0.91, 0.91]) b.box(0, y, 0, 0.036, 0.05, 0.42, 0.012);
  });
  b.use('window', () => b.box(0, 0, 0, 0.018, 1.8, 0.36, 0.006));
  return { reach: 2, middle: 0 };
}

// A box lorry; also the fire engine, whose body has roller shutters, a ladder and a light bar.
function lorry(b, fire) {
  const L = fire ? 6.4 : 6.0,
    W = 2.02,
    H = 2.72,
    f = L / 2,
    wheel = 0.4,
    axles = [f - 0.95, -f + 1.25],
    cab = fire ? 1.95 : 1.62,
    front = new Builder(),
    body = hull(front, {
      L: cab,
      W: W * 0.97,
      top: curve([
        [-cab / 2, fire ? 2.32 : 2.24],
        [cab / 2 - 0.34, fire ? 2.32 : 2.22],
        [cab / 2, fire ? 2.12 : 1.98],
      ]),
      sill: 0.42,
      wheel,
      axles: [axles[0] - (f - cab / 2)],
      edge: 0.12,
      round: 0.16,
      rows: 12,
      barrel: 0.02,
      tuck: (z, y) => max(0, y - 1.3) * 0.06,
    });
  const c = cab / 2;
  front.use('window', () => {
    front.pane(
      [-W * 0.4, 1.28, c + 0.012],
      [W * 0.4, 1.28, c + 0.012],
      [W * 0.38, 1.98, c - 0.02],
      [-W * 0.38, 1.98, c - 0.02],
      0.04,
      8,
    );
    body.flank(c - 0.86, (t) => c - mix(0.16, 0.26, t), 1.3, 1.95);
    if (fire) body.flank(-c + 0.16, c - 0.98, 1.3, 1.95);
  });
  front.use('dark', () => {
    body.flank(c - 0.92, c - 0.906, 0.55, 2.02, { n: 1, m: 8 });
    for (const e of [-1, 1]) {
      front.box(e * (W * 0.5 + 0.12), 1.66, c - 0.06, 0.12, 0.44, 0.08, 0.035);
      front.bar(
        [e * W * 0.44, 1.92, c - 0.1],
        [e * (W * 0.5 + 0.12), 1.84, c - 0.06],
        [0, 1, 0],
        0.035,
        0.035,
      );
    }
    front.box(0, 1.16, c + 0.0, W * 0.7, 0.05, 0.04, 0.015);
    for (const x of [-0.6, 0.06])
      front.bar([x, 1.27, c + 0.045], [x + 0.52, 1.44, c + 0.055], [0, 0, 1], 0.022, 0.022);
  });
  front.use('chrome', () => {
    for (const e of [-1, 1])
      front.box(e * (body.side(c - 0.8, 1.14) + 0.014), 1.14, c - 0.76, 0.026, 0.03, 0.16, 0.01);
  });
  for (const [group, points] of front.groups)
    b.use(group, () => {
      for (let i = 0; i < points.length; i += 3)
        b.tri(...points.slice(i, i + 3).map(([x, y, z]) => [x, y, z + f - c]));
    });
  const back = -f + 0.04,
    ahead = f - cab - 0.1,
    mid = (back + ahead) / 2,
    long = ahead - back;
  b.use('dark', () => {
    for (const e of [-1, 1]) b.box(e * 0.42, 0.62, -0.35, 0.12, 0.18, L - 1.2, 0.03);
    for (const e of [-1, 1]) {
      b.box(e * (W / 2 - 0.16), 0.93, axles[1], 0.3, 0.05, 1.05, 0.02);
      b.box(e * (W / 2 - 0.16), 0.62, axles[1] - 0.56, 0.3, 0.42, 0.03, 0.01);
    }
    b.box(0, 0.46, -f + 0.1, W * 0.86, 0.12, 0.1, 0.03);
  });
  b.use('chrome', () => b.box(-W * 0.4, 0.62, ahead - 0.7, 0.34, 0.36, 0.7, 0.12));
  if (fire) {
    b.box(0, 1.62, mid, W, 1.32, long, 0.07);
    b.use('chrome', () => {
      for (const e of [-1, 1]) {
        // Roller shutters.
        for (let i = 0; i < 3; i++) {
          const w = (long - 0.3) / 3,
            z = back + 0.15 + w * (i + 0.5);
          for (let y = 1.12; y < 2.1; y += 0.075)
            b.box(e * (W / 2 + 0.008), y, z, 0.024, 0.066, w - 0.1, 0.01);
          b.box(e * (W / 2 + 0.03), 1.1, z, 0.03, 0.03, 0.4, 0.01);
        }
        b.box(e * 0.34, 2.46, mid + 0.35, 0.06, 0.08, long + 0.9, 0.02);
      }
      for (let z = back; z < ahead + 0.8; z += 0.3) b.box(0, 2.46, z, 0.68, 0.035, 0.035, 0.012);
    });
    b.use('stripe', () => {
      for (const e of [-1, 1]) {
        b.box(e * (W / 2 + 0.012), 0.99, mid, 0.02, 0.1, long - 0.04, 0.005);
        b.box(e * (W * 0.485 + 0.014), 0.99, f - 0.36, 0.02, 0.1, 0.5, 0.005);
      }
      b.box(0, 0.98, f + 0.01, W * 0.7, 0.1, 0.02, 0.005);
    });
    b.use('dark', () => b.box(0, 2.36, f - 0.72, 1.5, 0.06, 0.3, 0.02));
    b.use('beaconA', () => b.box(-0.42, 2.45, f - 0.72, 0.6, 0.14, 0.24, 0.05));
    b.use('beaconB', () => b.box(0.42, 2.45, f - 0.72, 0.6, 0.14, 0.24, 0.05));
  } else {
    b.use('cargo', () => {
      b.box(0, 1.76, mid, W + 0.04, 1.86, long, 0.03);
      for (const e of [-1, 1])
        for (let z = back + 0.35; z < ahead - 0.2; z += 0.42)
          b.box(e * (W / 2 + 0.024), 1.76, z, 0.016, 1.72, 0.05, 0.007);
    });
    b.use('chrome', () => {
      for (const x of [-0.62, -0.2, 0.2, 0.62]) b.box(x, 1.7, back - 0.02, 0.03, 1.66, 0.03, 0.01);
      for (const e of [-1, 1])
        for (const y of [0.86, 2.66])
          b.box(e * (W / 2 + 0.02), y, mid, 0.05, 0.06, long + 0.02, 0.015);
    });
    b.use('dark', () => b.box(0, 1.76, back - 0.008, 0.016, 1.72, 0.012, 0.004));
    b.use('stripe', () => {
      for (const e of [-1, 1])
        b.box(e * (W / 2 + 0.034), 1.86, mid, 0.012, 0.36, long * 0.62, 0.004);
    });
  }
  ends(b, { L, W, y: 0.84, tail: 0.74, grille: [0.86, 0.2, 0.92], low: 0.5 });
  return {
    reach: L,
    middle: H / 2,
    wheel,
    track: W / 2 - 0.15,
    axles,
    height: H,
    length: L,
    width: W,
  };
}

// A saloon with a light bar and a chequered band along its doors.
function police(b) {
  const spec = car(b, 'sedan'),
    { W } = CARS.sedan,
    H = CARS.sedan.H;
  b.use('stripe', () => {
    for (let i = 0; i < 13; i++)
      for (const [row, y] of [
        [0, 0.6],
        [1, 0.71],
      ])
        if ((i + row) % 2 === 0)
          for (const e of [-1, 1])
            b.box(e * (W / 2 - 0.0), y, -1.3 + 0.55 + i * 0.12, 0.026, 0.11, 0.12, 0.001);
  });
  b.use('dark', () => b.box(0, H + 0.035, -0.35, 1.0, 0.05, 0.22, 0.02));
  b.use('beaconA', () => b.box(-0.29, H + 0.1, -0.35, 0.46, 0.1, 0.2, 0.04));
  b.use('beaconB', () => b.box(0.29, H + 0.1, -0.35, 0.46, 0.1, 0.2, 0.04));
  return spec;
}

// Wheels, one unit across: the tyre with its tread, and an alloy or a steel rim.
function wheelShape(b, kind) {
  const w = kind === 'steel' ? 0.17 : 0.155;
  b.use('tyre', () => {
    b.turned(
      [
        [0.33, w * 0.92],
        [0.4, w],
        [0.462, w * 0.96],
        [0.49, w * 0.8],
        [0.5, w * 0.56],
        [0.488, w * 0.52],
        [0.488, w * 0.44],
        [0.5, w * 0.4],
        [0.5, -w * 0.4],
        [0.488, -w * 0.44],
        [0.488, -w * 0.52],
        [0.5, -w * 0.56],
        [0.49, -w * 0.8],
        [0.462, -w * 0.96],
        [0.4, -w],
        [0.33, -w * 0.92],
      ],
      36,
    );
    // The dark well behind the spokes.
    for (const e of [-1, 1])
      b.turned(
        e > 0
          ? [
              [0, 0.03],
              [0.34, 0.03],
            ]
          : [
              [0.34, -0.03],
              [0, -0.03],
            ],
        24,
      );
  });
  b.use('rim', () => {
    for (const e of [-1, 1]) {
      const profile = [
        [0.3, w * 0.55],
        [0.315, w * 0.94],
        [0.342, w * 0.96],
        [0.35, w * 0.8],
      ].map(([r, x]) => [r, x * e]);
      b.turned(e > 0 ? profile : profile.reverse(), 32);
      if (kind === 'steel') {
        b.turned(
          e > 0
            ? [
                [0, w * 0.7],
                [0.13, w * 0.7],
                [0.2, w * 0.45],
                [0.31, w * 0.6],
              ]
            : [
                [0.31, -w * 0.6],
                [0.2, -w * 0.45],
                [0.13, -w * 0.7],
                [0, -w * 0.7],
              ],
          24,
        );
        for (let i = 0; i < 8; i++) {
          const t = (i / 8) * PI * 2;
          b.box(e * w * 0.72, cos(t) * 0.09, sin(t) * 0.09, 0.04, 0.025, 0.025, 0.008);
        }
      } else {
        for (let i = 0; i < 5; i++)
          for (const lean of [-0.13, 0.13]) {
            const t = (i / 5) * PI * 2;
            b.bar(
              [e * w * 0.78, cos(t) * 0.05, sin(t) * 0.05],
              [e * w * 0.84, cos(t + lean) * 0.325, sin(t + lean) * 0.325],
              [0, -sin(t), cos(t)],
              0.05,
              0.035,
            );
          }
        b.turned(
          e > 0
            ? [
                [0, w * 0.92],
                [0.05, w * 0.9],
                [0.065, w * 0.7],
              ]
            : [
                [0.065, -w * 0.7],
                [0.05, -w * 0.9],
                [0, -w * 0.92],
              ],
          16,
        );
      }
    }
  });
  return { reach: 1, middle: 0 };
}

const KINDS = {
  sedan: (b) => car(b, 'sedan'),
  hatch: (b) => car(b, 'hatch'),
  suv: (b) => car(b, 'suv'),
  van,
  bus,
  truck: (b) => lorry(b, false),
  fire: (b) => lorry(b, true),
  police,
  alloy: (b) => wheelShape(b, 'alloy'),
  steel: (b) => wheelShape(b, 'steel'),
  doorway,
  leaf,
  driver: (b) => {
    driver(b, 0, 0, 0);
    return { reach: 1, middle: 0 };
  },
};
export const VEHICLE_KINDS = Object.keys(KINDS);

const made = new Map();
// One vehicle's measurements ({ reach, middle, wheel, track, axles, length, width, height … }) and
// the groups it is made of.
export function vehicleKind(kind) {
  let entry = made.get(kind);
  if (!entry) {
    const builder = new Builder(),
      spec = KINDS[kind](builder);
    made.set(kind, (entry = { ...spec, groups: [...builder.groups.keys()], builder }));
  }
  return entry;
}
// The corners of one group's triangles, for its key: { position, normal }.
export function vehicleShape(key) {
  const [, kind, group] = key.split(':'),
    entry = vehicleKind(kind);
  return entry.builder.shape(group, entry);
}

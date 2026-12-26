import { dice, lerp, noise, rough } from './sculpt.js';

// Open country round a town whose scene (scenes.js) is a valley: rolling ground with a river under
// the bridge, hills, mountains, dunes or a skyline on the horizon, woods, farms and houses in the
// city's own style, boats on the water, and people or a tram crossing the bridge. Also what a
// garden is built round: a koi pond, a fountain, a kitchen garden or a vineyard.

const TAU = Math.PI * 2;
const GROUND = -13,
  WATER = -16.5,
  // The middle of the river under the bridge.
  CHANNEL = -170;
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

export function lieOfTheLand(plan) {
  const { roadX: X, bounds, scene } = plan,
    [x0, x1, z0, z1] = bounds,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    middle = [cx, -90];
  const river = (x) =>
      CHANNEL +
      58 * Math.sin((x - X) / 118) * smooth(105, 260, Math.abs(x - X)) -
      6 * Math.sin(x / 37),
    // A lake or the sea opens out to the west.
    width = (x) => 15 + (scene.sea ? 150 * smooth(95, 300, X - x) : 0),
    // How far a place is from the cliffs the town and the great building stand on.
    clear = (x, z) =>
      Math.min(
        Math.hypot(
          Math.max(0, Math.abs(x - cx) - (x1 - x0) / 2),
          Math.max(0, Math.abs(z - cz) - (z1 - z0) / 2),
        ),
        Math.max(0, Math.hypot((x - X) / 116, (z + 282) / 74) - 1) * 80,
      );
  const height = (x, z) => {
    const d = clear(x, z),
      far = Math.hypot(x - middle[0], z - middle[1]),
      // Highest in a band, so its ridge stands against the sky and not at the edge of the world.
      band = smooth(270, 500, far) * (1 - 0.6 * smooth(560, 690, far)),
      north = 0.62 + 0.38 * smooth(120, -260, z);
    let y =
      GROUND + (rough(x * 0.011 + 5, 1, z * 0.011) - 0.42) * scene.hills * 1.7 * smooth(8, 150, d);
    if (scene.beyond === 'mountains' || scene.beyond === 'peaks') {
      const high = scene.beyond === 'peaks' ? 215 : 142,
        ridge = 1 - Math.abs(2 * rough(x * 0.0042 + 11, 2, z * 0.0042 + 3) - 0.92),
        crag = 1 - Math.abs(2 * noise(x * 0.021, 4, z * 0.021) - 1);
      y +=
        (Math.max(0, ridge) ** 2.6 * high +
          crag * 24 +
          (1 - Math.abs(2 * noise(x * 0.047, 6, z * 0.047) - 1)) * 13) *
        band *
        north;
    } else if (scene.beyond === 'woods')
      y +=
        (rough(x * 0.0065 + 2, 3, z * 0.0065) * 105 + noise(x * 0.02, 5, z * 0.02) * 16) *
        band *
        north;
    else if (scene.beyond === 'dunes')
      y += (1 - Math.abs(2 * noise(x * 0.008 + z * 0.004, 1, z * 0.011) - 1)) ** 2 * 44 * band;
    else y += rough(x * 0.006, 3, z * 0.006) * (scene.beyond === 'fields' ? 46 : 26) * band;
    const off = Math.abs(z - river(x)) - width(x);
    return lerp(WATER - 5, Math.max(y, WATER + 1.4), smooth(-5, 15, off));
  };
  return { river, width, clear, height, middle };
}

const RINGS = 86,
  SPOKES = 156,
  SECTORS = 6;
function terrain(s, plan, sector) {
  const { scene } = plan,
    land = plan.land;
  land.grid ??= Array.from({ length: RINGS + 1 }, (_, i) => {
    const r = 58 + 632 * (i / RINGS) ** 1.25;
    return Array.from({ length: SPOKES }, (_, j) => {
      const a = (j / SPOKES) * TAU,
        x = land.middle[0] + Math.sin(a) * r,
        z = land.middle[1] + Math.cos(a) * r;
      return [x, land.height(x, z), z];
    });
  });
  const { grid } = land,
    at = (i, j) => grid[Math.min(RINGS, Math.max(0, i))][(j + SPOKES) % SPOKES],
    normal = (i, j) => {
      const a = at(i - 1, j),
        b = at(i + 1, j),
        c = at(i, j - 1),
        d = at(i, j + 1),
        u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      return [v[2] * u[1] - v[1] * u[2], v[0] * u[2] - v[2] * u[0], v[1] * u[0] - v[0] * u[1]].map(
        (q, k, n) => (n[1] < 0 ? -q : q),
      );
    },
    meadow = hex(scene.dry ? '#a5854f' : '#5b7f34'),
    crop = [scene.dry ? '#8f8a44' : '#6f8f36', '#8a9a3c', '#4f7a30', '#b39a4a'].map(hex),
    rock = hex(scene.rock),
    forest = scene.trees.map(hex);
  const from = (sector * SPOKES) / SECTORS,
    to = ((sector + 1) * SPOKES) / SECTORS;
  for (let i = 0; i < RINGS; i++)
    for (let j = from; j < to; j++) {
      const corners = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        [x, y, z] = at(i, j),
        n = normal(i, j),
        steep = n[1] / (Math.hypot(...n) || 1),
        // Fields are patches about seventy metres across, their edges a little crooked.
        fx = Math.floor((x + 14 * noise(x * 0.03, 1, z * 0.03)) / 72),
        fz = Math.floor((z + 14 * noise(x * 0.03, 9, z * 0.03)) / 58),
        pick = Math.abs(Math.sin(fx * 127.1 + fz * 311.7) * 43758.5) % 1,
        field =
          scene.fields &&
          steep > 0.86 &&
          y > WATER + 3 &&
          y < 34 &&
          pick > (scene.fields === 'vines' ? 0.22 : 0.45),
        bare =
          !scene.dry &&
          (steep < 0.8 || (y > 58 && (steep < 0.93 || /mountains|peaks/.test(scene.beyond))));
      const shade = 0.82 + 0.36 * noise(x * 0.024, 2, z * 0.024);
      if (field)
        s.paint('moss', crop[Math.floor(pick * 91) % (scene.fields === 'vines' ? 3 : 4)], {
          glow: 1,
          phase: (pick * 7) % 1,
        });
      else if (scene.dry)
        s.paint(
          'earth',
          meadow.map((v) => v * shade * 1.05),
        );
      else if (bare)
        s.paint(
          'rock',
          rock.map((v) => v * shade),
          { sway: scene.beyond === 'peaks' ? 1 : 0 },
        );
      else {
        // Wooded slopes are the colour of their trees.
        const pickOf = noise(x * 0.021, 8, z * 0.021) * (forest.length - 1),
          one = forest[Math.floor(pickOf)],
          two = forest[Math.min(forest.length - 1, Math.floor(pickOf) + 1)],
          tree = one.map((v, k) => lerp(v, two[k], pickOf % 1)),
          far = Math.hypot(x - land.middle[0], z - land.middle[1]),
          leafy = scene.beyond === 'skyline' ? 0 : smooth(150, 300, far) * 0.8;
        s.paint(
          'moss',
          meadow.map((v, k) => lerp(v, tree[k], leafy) * shade),
        );
      }
      const [a, b, c, d] = corners.map(([p, q]) => [at(p, q), normal(p, q)]);
      for (const [p, q] of [a, b, c, a, c, d]) {
        if (field)
          s.look.glow =
            smooth(16, 40, Math.abs(p[2] - land.river(p[0])) - land.width(p[0])) *
            smooth(2, 12, land.clear(p[0], p[2]));
        s.point(p, q);
      }
    }
}
// The river from one side of the valley to the other, wide where it is a lake or the sea.
function water(s, { land, roadX: X }) {
  s.paint('lake', '#1f5f6a');
  const step = 16;
  for (let x = X - 640; x < X + 640; x += step) {
    const edge = (at, e) => [at, WATER, land.river(at) + e * (land.width(at) + 13)];
    s.quad(edge(x, 1), edge(x + step, 1), edge(x + step, -1), edge(x, -1), { n: [0, 1, 0] });
  }
}

// Woods in clumps, thicker away from the town.
function woods(s, plan, part) {
  const { land, scene } = plan,
    rand = dice(61 + part * 17),
    pine = scene.beyond === 'peaks';
  for (let i = 0; i < (scene.beyond === 'woods' ? 620 : 420); i++) {
    const a = rand() * TAU,
      r = 100 + 470 * Math.sqrt(rand()),
      x = land.middle[0] + Math.sin(a) * r,
      z = land.middle[1] + Math.cos(a) * r,
      y = land.height(x, z);
    if (land.clear(x, z) < 9 || y < WATER + 2 || y > (scene.beyond === 'peaks' ? 120 : 96))
      continue;
    if (
      noise(x * 0.013 + 3, 7, z * 0.013) <
      (scene.dry ? 0.62 : scene.beyond === 'woods' ? 0.34 : 0.5)
    )
      continue;
    const size = (scene.dry ? 1.7 : 2.6) + rand() * 2.4 + r * 0.0075,
      color = scene.trees[Math.floor(rand() * scene.trees.length)];
    if (pine)
      s.leaves(x, y + size * 1.7, z, size * 0.72, 26, color, {
        seed: i,
        size: size * 0.33,
        flat: 2.3,
        sway: 0.15,
      });
    else {
      s.leaves(x, y + size * 0.95, z, size, 26, color, {
        seed: i,
        size: size * 0.37,
        flat: 0.78,
        sway: 0.2,
      });
      if (r < 330)
        s.paint('bark', '#5b4636').prism(x, y - 0.5, z, 5, size * 0.13, size * 0.09, size);
    }
  }
}

// Houses along both banks and on the slopes, under the city's own roofs.
function village(s, plan) {
  const { land, theme, roadX: X, scene } = plan,
    rand = dice(29),
    places = [];
  for (let x = X - 250; x <= X + 250; x += 17)
    for (const e of [-1, 1]) {
      const z = land.river(x) + e * (land.width(x) + 24 + rand() * 3);
      if (Math.abs(x - X) > 14) places.push([x, z, e > 0 ? Math.PI : 0, 1]);
    }
  for (let i = 0; i < 60; i++) {
    const a = rand() * TAU,
      r = 190 + rand() * 150;
    places.push([
      land.middle[0] + Math.sin(a) * r,
      land.middle[1] + Math.cos(a) * r,
      rand() * TAU,
      0,
    ]);
  }
  let count = 0;
  places.forEach(([x, z, turn, bank], i) => {
    if (count > (scene.beyond === 'skyline' ? 48 : 34) || land.clear(x, z) < (bank ? 2 : 14))
      return;
    const y = Math.min(
      land.height(x - 5, z),
      land.height(x + 5, z),
      land.height(x, z + 4),
      land.height(x, z - 4),
    );
    if (y < WATER + 1 || y > 40) return;
    count++;
    const w = 9 + rand() * 4,
      d = 7.5 + rand() * 2,
      h = 5 + rand() * 3.4;
    s.at(x, y - 1, z, { turn }, () => {
      s.paint('plaster', rand() > 0.35 ? theme.stone2 : theme.stone).box(0, 0, 0, w, h + 1, d);
      s.paint('wood', theme.wood).box(0, h * 0.52, d / 2 + 0.05, w * 0.98, 0.22, 0.12);
      for (const face of [0, Math.PI])
        s.at(0, 1, 0, { turn: face }, () => {
          for (let k = 0; k < 3; k++)
            s.window(
              (k - 1) * w * 0.3,
              k === 1 ? 0 : 1,
              d / 2 + 0.06,
              w * 0.17,
              k === 1 ? h * 0.42 : h * 0.3,
              {
                style: 'flat',
                color: theme.glow,
                frame: theme.wood,
                bars: 1,
                rows: 1,
                power: 0.7,
              },
            ).window((k - 1) * w * 0.3, h * 0.58, d / 2 + 0.06, w * 0.15, h * 0.26, {
              style: 'flat',
              color: theme.glow,
              frame: theme.wood,
              bars: 1,
              rows: 1,
              power: 0,
            });
        });
      if (scene.beyond === 'skyline' && bank) {
        // Verandas trimmed with iron lace, one above the other.
        for (const [k, floor] of [h * 0.52, h + 0.4].entries()) {
          s.paint('roof', theme.roof).box(0, floor, d / 2 + 0.9, w * 0.99, 0.16, 1.9);
          s.paint('metal', '#dfe3e0');
          for (let q = 0; q <= 5; q++) {
            const px = lerp(-w * 0.48, w * 0.48, q / 5);
            s.box(px, floor - h * 0.48, d / 2 + 1.7, 0.09, h * 0.48, 0.09);
            if (q < 5)
              s.box(px + w * 0.096, floor - 0.42, d / 2 + 1.7, w * 0.19, 0.4, 0.04, { dark: 1 });
          }
          if (k)
            s.box(0, h * 0.52 + 0.7, d / 2 + 1.7, w * 0.96, 0.1, 0.06, { dark: 1 }).box(
              0,
              h * 0.52 + 0.2,
              d / 2 + 1.7,
              w * 0.96,
              0.34,
              0.03,
              { dark: 1 },
            );
        }
        for (const e of [-1, 1])
          s.blossom(e * w * 0.3, h * 0.52 + 0.75, d / 2 + 1.8, 0.5, theme.bloom, {
            seed: i + e,
            count: 18,
          });
      }
      // Small versions of the roofs on the town's own buildings.
      s.at(0, h + 1, 0, {}, () => theme.homes(s, w + 0.8, d + 0.8, theme, i));
    });
  });
}

// A city of glass and stone beyond the river, with a spire of lattice and a domed station.
function skyline(s, plan) {
  const { land, roadX: X, theme } = plan,
    rand = dice(47),
    tints = ['#8fa8c0', '#5f7f9f', '#b8a888', '#7f8fa0', '#c2b49a', '#4f6f8f', '#9a8f88'];
  for (let i = 0; i < 74; i++) {
    const a = Math.PI + lerp(-1.25, 1.25, (i + rand()) / 74),
      r = 395 + rand() * 130,
      x = X + Math.sin(a) * r,
      z = -80 + Math.cos(a) * r,
      // Lower right behind the great building, which keeps the sky to itself.
      open = smooth(0.1, 0.34, Math.abs(a - Math.PI)),
      h = (34 + rand() ** 2 * 118) * (0.45 + 0.55 * open),
      w = 15 + rand() * 17,
      y = land.height(x, z) - 6;
    if (land.clear(x, z) < 20) continue;
    s.at(x, y, z, { turn: (rand() - 0.5) * 0.7 }, () => {
      s.paint('tower', tints[i % tints.length], { phase: rand() }).box(0, 0, 0, w, h, w * 0.85, {
        dark: 0.85,
      });
      if (i % 3 === 0) s.box(0, h, 0, w * 0.66, h * 0.16, w * 0.56, { dark: 1 });
      if (i % 4 === 1)
        s.paint('gold', theme.gold).box(0, h, 0, w * 0.8, 3, w * 0.7, { dark: 1, top: 0.6 });
      if (h > 95) {
        s.paint('metal', '#d5dbe2').prism(0, h, 0, 6, 0.9, 0.2, h * 0.3);
        s.part(0, h * 1.3, 0, { spin: [0, 0.2, 0] }, (c) =>
          c.paint('rune', '#ff5a4a', { glow: 0.8 }).box(0, 0, 0, 1.6, 1, 1.6),
        );
      }
    });
  }
  // The arts centre's white lattice.
  const sx = X + 168,
    sz = -262;
  s.at(sx, land.height(sx, sz) - 5, sz, {}, () => {
    s.paint('metal', '#eef2f6');
    const swoop = (a) =>
      [0, 1, 2, 3, 4, 5].map((k) => [
        Math.sin(a) * 19 * (1 - k / 5) ** 2.2,
        k * 14,
        Math.cos(a) * 19 * (1 - k / 5) ** 2.2,
      ]);
    for (let i = 0; i < 10; i++) s.tube(swoop((i / 10) * TAU), 0.42, 4);
    for (let k = 1; k < 5; k++) {
      const r = 19 * (1 - k / 5) ** 2.2;
      s.tube(
        Array.from({ length: 12 }, (_, i) => [
          Math.sin((i / 12) * TAU) * r,
          k * 14,
          Math.cos((i / 12) * TAU) * r,
        ]),
        0.3,
        4,
        { close: true },
      );
    }
    s.prism(0, 66, 0, 6, 0.7, 0.1, 24);
    s.paint('plaster', '#d8cbb4').prism(0, -6, 0, 20, 27, 22, 11, { smooth: true });
  });
  // The station by the river.
  const dx = X - 150,
    dz = land.river(dx) - land.width(dx) - 40;
  s.at(dx, land.height(dx, dz) - 1, dz, {}, () => {
    s.paint('plaster', '#d9a63f').box(0, 0, 0, 52, 13, 14).box(0, 0, 4, 18, 18, 14);
    s.paint('plaster', '#efe0bd').box(0, 13, 0, 53, 1, 15);
    s.window(0, 2, 11.1, 11, 12, {
      style: 'round',
      color: theme.glow,
      frame: '#efe0bd',
      bars: 5,
      rows: 2,
      power: 2,
    });
    for (let i = 0; i < 9; i++)
      if (Math.abs(i - 4) > 1)
        s.window((i - 4) * 5.6, 2, 7.1, 3, 8, {
          style: 'round',
          color: theme.glow,
          frame: '#efe0bd',
          bars: 1,
          power: 0.8,
        });
    s.paint('plaster', '#efe0bd').prism(0, 18, 4, 16, 8, 7.6, 3, { smooth: true });
    s.dome(0, 21, 4, 7.6, { color: '#4f8a78', ribs: 16, finial: '#e0b04a' });
    for (const e of [-1, 1])
      s.dome(e * 23, 14, 0, 3.4, { color: '#4f8a78', ribs: 10, finial: '#e0b04a', n: 14 });
  });
}

// Boats going round and round on the water, each its own way.
function boats(s, plan) {
  const { land, roadX: X, theme, scene } = plan,
    rand = dice(83),
    hull = [theme.banner, theme.wood, '#e9e2d2', theme.roof];
  for (let i = 0; i < (scene.sea ? 10 : 6); i++) {
    const far = i > 2,
      x = X + (scene.sea && far ? -150 - rand() * 120 : (rand() - 0.5) * 60),
      size = 0.9 + rand() * 0.6;
    s.part(
      x,
      WATER + 0.15,
      land.river(x),
      {
        track: [
          far ? 70 : 82,
          scene.sea && far ? 26 : 5 + (i % 3) * 1.6,
          0,
          0.12,
          9,
          80 + rand() * 60,
        ],
        phase: rand(),
      },
      (c) =>
        c.at(0, 0, 0, { turn: Math.PI, scale: size }, () => {
          c.paint('wood', hull[i % 4]);
          const side = [
            [0, 0.9, 4.6],
            [1.25, 0.62, 2],
            [1.4, 0.6, -1.4],
            [1, 0.75, -3.8],
          ];
          for (const e of [-1, 1])
            for (let k = 0; k < 3; k++) {
              const [a, b] = [side[k], side[k + 1]].map(([px, py, pz]) => [px * e, py, pz]);
              c.quad(a, b, [b[0] * 0.5, -0.5, b[2] * 0.85], [a[0] * 0.5, -0.5, a[2] * 0.85]);
            }
          c.quad([1, 0.75, -3.8], [-1, 0.75, -3.8], [-0.5, -0.5, -3.2], [0.5, -0.5, -3.2]);
          c.paint('wood', theme.wood).box(0, 0.28, -0.7, 2.2, 0.1, 5.4);
          if (scene.dry || i % 2) {
            c.paint('wood', '#5d3f2a').tube(
              [
                [0, 0.3, 0.5],
                [0, 7.2, 0.2],
              ],
              0.09,
              5,
            );
            c.paint('cloth', i % 3 ? '#f2ead8' : theme.banner, { sway: 0.5 });
            c.tri([0, 7, 0.2], [0.5, 1.2, 0.4], [0.9, 1.4, -3.6]).tri(
              [0, 6, 0.4],
              [0.3, 1.2, 0.7],
              [0.5, 1.3, 3.9],
            );
          } else {
            for (const a of [-1, 1])
              for (const b of [-2.2, 1])
                c.paint('wood', '#5d3f2a').prism(a, 0.4, b, 5, 0.07, 0.07, 1.9);
            c.sweep(0, 2.2, -0.6, 2.9, 4.4, 0.8, {
              color: theme.banner,
              edge: theme.gold,
              curl: 0.1,
              steps: 2,
            });
            c.paint('window', theme.glow, { glow: 0.9 }).prism(0, 1.7, 1.6, 6, 0.16, 0.16, 0.36);
          }
        }),
    );
  }
}

// What goes to and fro over the bridge, whose deck climbs from the town to the terrace.
function crossing(s, plan, { from, long, rise }) {
  const { theme, roadX: X, scene } = plan,
    deck = (fn) => s.at(X, 0, from, { tilt: Math.atan2(rise, long) }, fn);
  if (scene.crossing === 'tram')
    deck(() => {
      s.paint('metal', '#8f959e');
      for (const e of [-0.75, 0.75])
        s.box(-1.6 + e, -0.08, -long / 2, 0.1, 0.06, long * 0.99, { dark: 1 });
      for (let i = 0; i <= 5; i++)
        s.paint('metal', '#2f343c')
          .prism(-3.9, 0, (-long * i) / 5, 6, 0.09, 0.07, 6)
          .box(-2.6, 5.8, (-long * i) / 5, 2.8, 0.07, 0.07);
      s.paint('metal', '#2f343c').tube(
        [
          [-1.6, 5.76, 0],
          [-1.6, 5.76, -long],
        ],
        0.025,
        3,
      );
      s.part(-1.6, 0.05, -long / 2, { slide: [long / 2 - 12, 44, 'z'] }, (c) => {
        for (const e of [-1, 1]) {
          c.at(0, 0, e * 5.2, {}, () => {
            c.paint('plaster', '#2f6b45').box(0, 0.35, 0, 2.5, 1.25, 10);
            c.paint('plaster', '#efe3b4')
              .box(0, 1.6, 0, 2.5, 0.34, 10)
              .box(0, 2.95, 0, 2.5, 0.36, 10);
            c.paint('window', '#ffd89a', { glow: 0.55, phase: 0.3 }).box(
              0,
              1.94,
              0,
              2.4,
              1.01,
              9.8,
              { dark: 1 },
            );
            c.paint('plaster', '#2f6b45');
            for (let k = 0; k <= 6; k++)
              c.box(0, 1.9, lerp(-4.9, 4.9, k / 6), 2.52, 1.08, 0.16, { dark: 1 });
            c.paint('metal', '#7a828c').box(0, 3.3, 0, 2.1, 0.22, 9.2);
            c.paint('metal', '#1d2026')
              .box(0, 0.05, -2.8, 2.1, 0.4, 2.2)
              .box(0, 0.05, 2.8, 2.1, 0.4, 2.2);
          });
          c.paint('window', '#fff0c8', { glow: 1 });
          for (const k of [-0.8, 0.8]) c.box(k, 0.85, e * 10.24, 0.28, 0.28, 0.1, { dark: 1 });
          c.paint('rune', '#ffb03a', { glow: 0.7 }).box(0, 3.02, e * 10.22, 1.5, 0.24, 0.1, {
            dark: 1,
          });
        }
        c.paint('metal', '#1d2026').box(0, 0.5, 0, 2.1, 2.7, 0.5, { dark: 1 });
        c.tube(
          [
            [0, 3.5, 2],
            [0, 4.6, 3.1],
            [0, 5.7, 2],
          ],
          0.05,
          4,
        ).box(0, 5.68, 2, 1.7, 0.06, 0.1);
      });
    });
  // People out for a walk, some with parasols.
  const rand = dice(37),
    clothes = [theme.banner, '#3f5f7a', '#b98a4a', '#7a3f5a', '#e6dcc8', '#4f7a5a'];
  deck(() => {
    for (let i = 0; i < 9; i++)
      s.part(
        1 + rand() * 2.9,
        0,
        -long * (0.2 + rand() * 0.6),
        {
          slide: [long * (0.08 + rand() * 0.1), 38 + rand() * 40, 'z'],
          bob: [0.035, 0.62],
          phase: rand(),
        },
        (c) => {
          const tint = clothes[i % clothes.length];
          c.paint('wood', '#2f2a30')
            .box(-0.1, 0, 0, 0.15, 0.8, 0.2)
            .box(0.1, 0, 0.1, 0.15, 0.8, 0.2);
          c.paint('plaster', tint).lathe(
            0,
            0.66,
            0,
            [
              [0.27, 0],
              [0.22, 0.3],
              [0.25, 0.68],
              [0.09, 0.82],
            ],
            9,
          );
          c.paint('plaster', '#c98f6a').lathe(
            0,
            1.48,
            0,
            [
              [0.05, 0],
              [0.13, 0.1],
              [0.13, 0.22],
              [0.02, 0.33],
            ],
            8,
          );
          c.paint('wood', ['#2a201c', '#5a3a24', '#1c1a1e'][i % 3]).lathe(
            0,
            1.62,
            -0.03,
            [
              [0.15, 0],
              [0.14, 0.13],
              [0.03, 0.22],
            ],
            8,
          );
          if (i % 3 === 0) {
            c.paint('wood', '#5d3f2a').tube(
              [
                [0.3, 1, 0],
                [0.24, 2.3, 0],
              ],
              0.02,
              4,
            );
            c.paint('cloth', theme.bloom).prism(0.24, 2.1, 0, 10, 0.78, 0.03, 0.3);
          }
        },
      );
  });
}

export function countryTasks(plan, span) {
  return [
    ...Array.from({ length: SECTORS }, (_, i) => ['country', (s) => terrain(s, plan, i), false]),
    ['river', (s) => water(s, plan), false],
    ['woods', (s) => woods(s, plan, 0), false],
    ['woods', (s) => woods(s, plan, 2), false],
    ['woods', (s) => woods(s, plan, 1), false],
    ['village', (s) => village(s, plan), false],
    ['boats', (s) => boats(s, plan), false],
    ['crossing', (s) => crossing(s, plan, span), false],
    ...(plan.scene.beyond === 'skyline' ? [['skyline', (s) => skyline(s, plan), false]] : []),
  ];
}

// --- What the garden is built round ---------------------------------------------------------------

const disc = (s, r, y, n = 22) => {
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / n) * TAU);
    s.tri([0, y, 0], [Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(b) * r, y, Math.cos(b) * r], {
      n: [0, 1, 0],
    });
  }
};
export const FEATURES = {
  // Koi circling under stone lanterns and red maples.
  koi(s, theme) {
    s.paint('lake', '#143f46');
    disc(s, 5.6, 0.05);
    for (let i = 0; i < 19; i++) {
      const a = (i / 19) * TAU;
      s.boulder(
        Math.sin(a) * 5.7,
        -0.15,
        Math.cos(a) * 5.4,
        0.75 + (i % 3) * 0.3,
        0.55 + (i % 4) * 0.16,
        0.8,
        i + 5,
        { color: theme.rock, detail: 1 },
      );
    }
    for (let i = 0; i < 7; i++)
      s.part(
        0,
        0.09,
        0,
        {
          track: [1.6 + (i % 4) * 0.8, 1.3 + (i % 3) * 0.9, 0, 0.01, 3, 13 + i * 2.3],
          phase: i / 7,
        },
        (c) => {
          const paint = ['#ff6a2a', '#f4efe6', '#ffb03a'][i % 3];
          c.paint('petal', paint, { glow: 0.12 });
          c.tri([0, 0, 0.42], [0.11, 0, 0], [-0.11, 0, 0], { n: [0, 1, 0] }).tri(
            [0.11, 0, 0],
            [0, 0, -0.36],
            [-0.11, 0, 0],
            { n: [0, 1, 0] },
          );
          c.tri([0, 0, -0.3], [0.13, 0, -0.56], [-0.13, 0, -0.56], { n: [0, 1, 0] });
          if (i % 3 !== 1)
            c.paint('petal', '#fff4ea').tri([0, 0.01, 0.2], [0.07, 0.01, 0], [-0.05, 0.01, -0.12], {
              n: [0, 1, 0],
            });
        },
      );
    for (const [x, z, r] of [
      [2.6, 1.8, 0.4],
      [-2.4, -1.2, 0.5],
      [3, -1.6, 0.36],
    ])
      s.lily(x, 0.05, z, r, theme.bloom, { seed: x });
    for (const [x, z] of [
      [-6.6, 3.4],
      [6.8, 2],
      [1.4, -6.8],
    ])
      stoneLantern(s, x, z, theme);
    for (let i = 0; i < 6; i++)
      s.paint('stone', '#9a9088').prism(
        -4.5 + i * 1.9,
        -0.18,
        7.2 + Math.sin(i) * 0.7,
        9,
        0.85,
        0.75,
        0.3,
        { turn: i },
      );
  },
  // A three-tiered marble fountain in an eight-sided pool.
  fountain(s, theme) {
    const marble = '#e6d6c2';
    s.paint('stone', theme.paving).prism(0, -0.12, 0, 16, 8.4, 8.4, 0.16);
    s.paint('plaster', marble).lathe(
      0,
      0,
      0,
      [
        [6, 0],
        [6, 0.9],
        [6.25, 0.95],
        [6.25, 1.12],
        [5.5, 1.12],
        [5.5, 0.6],
      ],
      8,
      { smooth: false },
    );
    s.paint('gold', theme.gold);
    s.ring(8, 5.62, 0.45, () => s.box(0, 0, 0, 2.6, 0.1, 0.08, { dark: 1 }));
    s.paint('lake', '#1f6a6e');
    disc(s, 5.6, 0.86, 8);
    s.paint('plaster', marble).lathe(
      0,
      0.4,
      0,
      [
        [1.1, 0],
        [0.7, 0.7],
        [0.55, 1.7],
        [0.9, 2],
        [2.9, 2.5],
        [3, 2.7],
        [2.5, 2.62],
        [0.5, 2.5],
        [0.42, 3.7],
        [0.7, 3.9],
        [1.8, 4.3],
        [1.86, 4.45],
        [1.5, 4.4],
        [0.34, 4.3],
        [0.28, 5.2],
        [0.9, 5.5],
        [0.94, 5.62],
        [0.3, 5.55],
        [0.16, 6.1],
        [0, 6.5],
      ],
      24,
      { ribs: 12, depth: 0.05 },
    );
    const curtain = (r, y, drop, n, w) =>
      s.ring(n, r, y, () =>
        s.waterfall(
          [
            [0, 0, 0],
            [0, -0.05, 0.16],
            [0, -drop * 0.3, 0.42],
            [0, -drop, 0.62],
          ],
          w,
          { color: theme.water, glow: 0.35 },
        ),
      );
    curtain(2.9, 3.05, 2.2, 12, 0.7);
    curtain(1.8, 4.8, 1.8, 9, 0.55);
    curtain(0.9, 6, 1.3, 7, 0.36);
    for (let i = 0; i < 12; i++)
      s.part(
        Math.sin(i * 2.4) * 0.3,
        7,
        Math.cos(i * 2.4) * 0.3,
        { drip: [1.2, 0.9 + (i % 4) * 0.13], phase: i / 12 },
        (c) => c.paint('petal', '#e8fbff', { glow: 0.4 }).prism(0, 0, 0, 5, 0.05, 0, 0.12),
      );
    for (let i = 0; i < 6; i++)
      s.lily(
        Math.sin(i * 1.05 + 0.4) * 4.6,
        0.88,
        Math.cos(i * 1.05 + 0.4) * 4.6,
        0.42,
        theme.bloom,
        { seed: i },
      );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5,
        x = Math.sin(a) * 7.7,
        z = Math.cos(a) * 7.7;
      s.paint('gold', theme.gold).lathe(
        x,
        0,
        z,
        [
          [0.3, 0],
          [0.62, 0.35],
          [0.6, 0.7],
          [0.36, 0.95],
          [0.5, 1.1],
        ],
        14,
        { ribs: 7, depth: 0.05 },
      );
      s.leaves(x, 1.55, z, 0.75, 60, '#3f7a35', { seed: i, size: 0.24, flat: 0.8 });
      for (let k = 0; k < 7; k++)
        s.blossom(
          x + Math.sin(k * 2.4) * 0.5,
          1.6 + (k % 3) * 0.24,
          z + Math.cos(k * 2.4) * 0.5,
          0.26,
          theme.bloom,
          { seed: i * 9 + k, count: 16 },
        );
    }
  },
  // A rain tank with its gauge, feeding raised beds through a drip line.
  beds(s, theme) {
    s.paint('stone', theme.stone2).prism(-4.4, -0.2, -1, 18, 2.9, 2.9, 0.6);
    s.paint('metal', '#aab2b8').lathe(
      -4.4,
      0.4,
      -1,
      Array.from({ length: 27 }, (_, i) => [2.6 + (i % 2) * 0.09, i * 0.13]),
      26,
    );
    s.paint('metal', '#8f989e').prism(-4.4, 3.78, -1, 26, 2.75, 0.4, 0.7, { smooth: true });
    s.paint('metal', '#7f8890').tube(
      [
        [-4.4, 4.4, -1],
        [-4.4, 5.2, -1],
        [-5.4, 5.5, -1.6],
        [-6.8, 5.5, -2.4],
      ],
      0.17,
      8,
    );
    s.paint('metal', '#2a3a40').box(-4.4, 0.9, 1.66, 0.66, 2.5, 0.1);
    s.part(-4.4, 1.6, 1.74, { bob: [0.16, 9] }, (c) =>
      c.paint('rune', '#4fe3e0', { glow: 0.55 }).box(0, -0.62, 0, 0.44, 1.5, 0.05, { dark: 1 }),
    );
    for (const [x, z, crop] of [
      [0.6, 1.8, 0],
      [0.6, -2.4, 1],
      [5, 1.8, 2],
      [5, -2.4, 3],
    ]) {
      s.paint('wood', '#8a5d3c');
      for (const e of [-1, 1])
        s.box(x, -0.1, z + e * 1.45, 3.8, 0.9, 0.14).box(x + e * 1.85, -0.1, z, 0.14, 0.9, 3);
      s.paint('metal', '#3a3f47');
      for (const a of [-1, 1])
        for (const b of [-1, 1]) s.box(x + a * 1.87, -0.1, z + b * 1.47, 0.2, 0.94, 0.2);
      s.paint('earth', '#4a3222').quad(
        [x - 1.8, 0.7, z + 1.4],
        [x + 1.8, 0.7, z + 1.4],
        [x + 1.8, 0.7, z - 1.4],
        [x - 1.8, 0.7, z - 1.4],
        { n: [0, 1, 0] },
      );
      for (let i = 0; i < 8; i++) {
        const px = x - 1.35 + (i % 4) * 0.9,
          pz = z - 0.6 + Math.floor(i / 4) * 1.2;
        if (crop === 2) {
          s.leaves(px, 1.3, pz, 0.42, 34, '#4f8a35', { seed: i, size: 0.17, flat: 1.3 });
          for (let k = 0; k < 4; k++)
            s.paint('petal', '#e8402a', { glow: 0.05 }).lathe(
              px + Math.sin(k * 2) * 0.34,
              1 + k * 0.17,
              pz + Math.cos(k * 2) * 0.34,
              [
                [0.02, 0],
                [0.1, 0.06],
                [0.1, 0.14],
                [0.01, 0.19],
              ],
              7,
            );
        } else
          s.leaves(px, 0.92, pz, 0.38, 26, ['#6fa83e', '#3f7a3a', '', '#8a3a4a'][crop], {
            seed: i + crop * 9,
            size: 0.24,
            flat: 0.7,
          });
      }
      s.paint('metal', '#23262c').tube(
        [
          [x - 1.8, 0.86, z],
          [x + 1.8, 0.86, z],
        ],
        0.04,
        5,
      );
    }
    s.tube(
      [
        [-1.8, 0.7, -0.2],
        [-1.4, 0.86, 0],
        [-1.2, 0.86, 1.8],
      ],
      0.06,
      6,
    ).tube(
      [
        [-1.4, 0.86, 0],
        [-1.2, 0.86, -2.4],
      ],
      0.06,
      6,
    );
  },
  // Rows of vines on wires, heavy with grapes, a drip line under each.
  vines(s, theme) {
    for (let row = 0; row < 7; row++) {
      const x = -9 + row * 3;
      s.paint('wood', '#8a7258');
      for (let k = 0; k <= 5; k++) s.prism(x, -0.1, -9 + k * 3.7, 7, 0.1, 0.09, 1.75);
      s.paint('metal', '#23262c').tube(
        [
          [x, 0.42, -9],
          [x, 0.42, 9.5],
        ],
        0.035,
        5,
      );
      s.paint('metal', '#a8adb4').tube(
        [
          [x, 1.5, -9],
          [x, 1.5, 9.5],
        ],
        0.012,
        3,
      );
      for (let k = 0; k < 20; k++) {
        const z = -8.6 + k * 0.93;
        if (k % 2)
          s.paint('bark', '#5a4232').tube(
            [
              [x, -0.1, z],
              [x + 0.06, 0.4, z + 0.05],
              [x - 0.04, 0.9, z],
            ],
            0.05,
            5,
          );
        s.leaves(x, 1.2, z, 0.62, 26, k % 3 ? '#6f9a34' : '#8fae3c', {
          seed: row * 31 + k,
          size: 0.22,
          flat: 0.95,
          sway: 0.35,
        });
        if (k % 2 === 0)
          for (const e of [-1, 1])
            s.blossom(x + e * 0.42, 0.72, z, 0.14, '#4a2a6a', {
              seed: k + row,
              count: 16,
              glow: 0,
            });
      }
    }
    for (let i = 0; i < 9; i++)
      s.blossom(-11 + (i % 3) * 0.9, 0.5 + (i % 2) * 0.2, -6 + i * 1.6, 0.34, '#ff6a3a', {
        seed: i,
        count: 26,
      }).tuft(-11 + (i % 3) * 0.9, -0.1, -6 + i * 1.6, 0.8, '#5f8a3a', { seed: i });
  },
};
function stoneLantern(s, x, z, theme) {
  const stone = '#8f8880';
  s.paint('stone', stone)
    .prism(x, -0.1, z, 6, 0.5, 0.45, 0.25)
    .prism(x, 0.15, z, 6, 0.2, 0.17, 1.1)
    .prism(x, 1.25, z, 6, 0.3, 0.5, 0.2);
  s.paint('window', theme.glow, { glow: 1, phase: Math.abs(x * 0.13) % 1 }).prism(
    x,
    1.45,
    z,
    6,
    0.3,
    0.3,
    0.5,
    { dark: 1 },
  );
  s.paint('stone', stone).prism(x, 1.95, z, 6, 0.78, 0.14, 0.4).prism(x, 2.35, z, 6, 0.12, 0, 0.3);
  s.light(x, 1.7, z, 1, 5);
}
// Where the garden's feature stands, from the end of the street, and how much room it takes.
export const FEATURE_AT = [-34, -96.5];
export function feature(s, plan) {
  const { scene, theme, roadX } = plan;
  FEATURES[scene.feature] &&
    s.at(roadX + FEATURE_AT[0], -0.05, FEATURE_AT[1], {}, () => FEATURES[scene.feature](s, theme));
}
export const featureRoom = (scene) =>
  ({ koi: 8.6, fountain: 9.2, beds: 8.4, vines: 12.6 })[scene.feature] || 0;

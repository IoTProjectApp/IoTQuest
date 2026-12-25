import { archLine, dice, lerp } from './sculpt.js';
import { halo } from './landmark-parts.js';
import { landmarkPlace } from '../landmark-places.js';
import { crystal, limestone, sandstone, titanium } from './castles.js';

// The great building of each city: one for every place in game/locations.js and one for the original
// home, all different, each with its own colours and something that moves. They stand on the rock
// across the bridge (realm-scene.js), front towards +z, middle at the origin, in metres before
// `scale`. A city's theme also colours its town, garden and floating islands.

const TAU = Math.PI * 2;
const around = (n, r, y, turn = 0) =>
  Array.from({ length: n }, (_, i) => [
    Math.sin(turn + (i / n) * TAU) * r,
    y,
    Math.cos(turn + (i / n) * TAU) * r,
  ]);
const each = (list, fn) => list.forEach(fn);
const FOUR = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);
const PAIR = [-1, 1];

// --- Posts for the corners of the town's buildings ----------------------------------------------
const POSTS = {
  spire: (s, x, y, z, h, t) =>
    s.spire(x, y, z, 0.42, h, 2.8, { stone: t.stone, gold: t.gold, roof: t.roof }),
  onion(s, x, y, z, h, t) {
    s.paint('plaster', t.stone2).prism(x, y, z, 8, 0.4, 0.34, h);
    s.paint('gold', t.gold).prism(x, y + h, z, 8, 0.5, 0.5, 0.14, { dark: 1 });
    s.dome(x, y + h + 0.1, z, 0.42, { style: 'onion', color: t.roof, finial: t.gold, n: 10 });
  },
  pagoda(s, x, y, z, h, t) {
    s.paint('wood', t.wood || '#7a2f26').prism(x, y, z, 8, 0.24, 0.24, h);
    s.sweep(x, y + h, z, 1.7, 1.7, 0.75, { color: t.roof, edge: t.gold, curl: 0.3, steps: 2 });
    s.paint('gold', t.gold).prism(x, y + h + 0.6, z, 6, 0.1, 0, 0.8);
  },
  mud(s, x, y, z, h, t) {
    s.paint('plaster', t.stone).lathe(
      x,
      y,
      z,
      [
        [0.62, 0],
        [0.5, h * 0.6],
        [0.32, h + 0.6],
        [0.12, h + 1.4],
        [0, h + 1.6],
      ],
      9,
    );
    s.paint('wood', '#5a3a24');
    for (let i = 0; i < 3; i++)
      s.box(x, y + h * (0.35 + i * 0.25), z, 1.4 - i * 0.2, 0.09, 0.09).box(
        x,
        y + h * (0.35 + i * 0.25),
        z,
        0.09,
        0.09,
        1.4 - i * 0.2,
      );
  },
  obelisk(s, x, y, z, h, t) {
    s.paint('stone', t.stone2)
      .box(x, y, z, 0.95, 0.5, 0.95)
      .box(x, y + 0.5, z, 0.7, h + 1, 0.7, { top: 0.62 });
    s.paint('gold', t.gold).prism(x, y + h + 1.5, z, 4, 0.32, 0, 0.6, { turn: 0, dark: 1 });
  },
  chimney(s, x, y, z, h, t) {
    s.paint('stone', t.stone2)
      .box(x, y, z, 0.78, h, 0.78, { top: 0.86 })
      .box(x, y + h, z, 0.9, 0.3, 0.9);
    s.paint('gold', t.gold).prism(x, y + h + 0.3, z, 6, 0.24, 0.18, 0.55, { dark: 1 });
  },
  deco(s, x, y, z, h, t) {
    s.paint('plaster', t.stone2)
      .box(x, y, z, 0.8, h, 0.8)
      .box(x, y + h, z, 0.55, 0.7, 0.55);
    s.paint('gold', t.gold);
    for (let i = 0; i < 3; i++) s.box(x, y + h * 0.78 + i * 0.22, z, 0.9, 0.08, 0.9, { dark: 1 });
    s.paint('window', t.glow, { glow: 1 }).prism(x, y + h + 0.7, z, 8, 0.2, 0.2, 0.4, { dark: 1 });
    s.paint('gold', t.gold).prism(x, y + h + 1.1, z, 8, 0.3, 0, 0.8);
  },
  cone(s, x, y, z, h, t) {
    s.paint('stone', t.stone2).prism(x, y, z, 10, 0.5, 0.42, h, { smooth: true });
    s.paint('roof', t.roof).prism(x, y + h, z, 10, 0.72, 0, 1.7, { smooth: true });
    s.paint('gold', t.gold).prism(x, y + h + 1.6, z, 6, 0.07, 0, 0.6);
  },
  timber(s, x, y, z, h, t) {
    s.paint('wood', t.wood || '#6d4a31').box(x, y, z, 0.42, h, 0.42);
    s.paint('gold', t.gold).box(x, y + h * 0.82, z, 0.52, 0.12, 0.52);
    s.gable(x, y + h, z, 0.9, 0.9, 0.7, { color: t.roof, edge: t.gold, over: 0.18 });
  },
  // A cut crystal in a silver collar.
  crystal(s, x, y, z, h, t) {
    s.paint('stone', t.stone2).prism(x, y, z, 6, 0.5, 0.4, h * 0.45);
    s.paint('gold', t.gold).prism(x, y + h * 0.45, z, 6, 0.5, 0.5, 0.14, { dark: 1 });
    s.paint('crystal', t.crystal, { glow: 0.75, phase: Math.abs(x * 0.13 + z * 0.07) % 1 })
      .prism(x, y + h * 0.45, z, 6, 0.34, 0.3, h * 0.6)
      .prism(x, y + h * 1.05, z, 6, 0.3, 0, h * 0.45);
  },
  // A curved fin with a line of light.
  fin(s, x, y, z, h, t) {
    s.paint('metal', '#dfe4e8')
      .prism(x, y, z, 12, 0.62, 0.3, h * 0.7, { smooth: true })
      .prism(x, y + h * 0.7, z, 12, 0.3, 0, h * 0.8, { smooth: true });
    s.paint('rune', t.vine, { glow: 0.9 }).prism(x, y + h * 0.68, z, 12, 0.36, 0.36, 0.16);
  },
  merlon(s, x, y, z, h, t) {
    s.paint('plaster', t.stone2).box(x, y, z, 1, h, 1, { top: 0.8 });
    for (const a of PAIR)
      for (const b of PAIR) s.box(x + a * 0.28, y + h, z + b * 0.28, 0.26, 0.42, 0.26);
    s.paint('gold', t.gold).box(x, y + h * 0.86, z, 0.92, 0.1, 0.92, { dark: 1 });
  },
};

// --- Pieces several buildings share ---------------------------------------------------------------

// Lit windows along a wall facing +z.
function row(s, t, y, z, w, n, ww, h, options = {}) {
  for (let i = 0; i < n; i++)
    s.window(n > 1 ? lerp(-w / 2, w / 2, i / (n - 1)) : 0, y, z, ww, h, {
      color: t.glow,
      frame: t.gold,
      bars: 1,
      rows: 2,
      ...options,
    });
}
// The same on all four sides of a square building w wide.
const sides = (s, w, d, fn) =>
  FOUR.forEach((turn, i) =>
    s.at(0, 0, 0, { turn }, () => fn((i % 2 ? w : d) / 2, i, i % 2 ? d : w)),
  );
function trim(s, t, y, w, d, size = 0.35) {
  s.paint('gold', t.gold).box(0, y, 0, w + size, size, d + size, { dark: 1 });
}
function column(s, x, y, z, r, h, color, t, kind = 'stone') {
  s.paint(kind, color).prism(x, y, z, 10, r, r * 0.86, h, { smooth: true, cap: false });
  s.paint('gold', t.gold)
    .prism(x, y, z, 10, r * 1.3, r * 1.2, r * 0.5, { dark: 1 })
    .prism(x, y + h - r * 0.5, z, 10, r * 1.05, r * 1.35, r * 0.5, { dark: 1 });
}
function flag(s, x, y, z, w, h, color) {
  s.paint('metal', '#c9b27a').prism(x, y, z, 6, 0.14, 0.07, h);
  s.paint('cloth', color, { phase: Math.abs(Math.sin(x)) });
  const top = y + h - 0.3,
    tall = w * 0.6;
  for (let i = 0; i < 8; i++)
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ])
      s.point([x + ((i + a) / 8) * w, top - b * tall, z], [0, 0, 1], 1, (i + a) / 8);
}
function palm(s, x, y, z, h, seed) {
  const rand = dice(seed * 37);
  s.paint('bark', '#7d6248').tube(
    [
      [x, y, z],
      [x + 0.3, y + h * 0.5, z],
      [x + 0.8, y + h, z + 0.2],
    ],
    (k) => 0.36 - k * 0.14,
    6,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rand(),
      l = h * 0.42;
    s.paint('leaf', i % 2 ? '#4f8a35' : '#6aa040', { sway: 0.5, phase: rand() });
    let old = null;
    for (let j = 0; j <= 5; j++) {
      const k = j / 5,
        p = [
          x + 0.8 + Math.sin(a) * l * k,
          y + h + l * (0.5 * k - 0.95 * k * k),
          z + 0.2 + Math.cos(a) * l * k,
        ],
        w = 0.75 * Math.sin(Math.PI * (0.12 + k * 0.86)),
        now = [
          [p[0] + Math.cos(a) * w, p[1] - w * 0.45, p[2] - Math.sin(a) * w],
          p,
          [p[0] - Math.cos(a) * w, p[1] - w * 0.45, p[2] + Math.sin(a) * w],
        ];
      if (old) {
        s.quad(old[0], old[1], now[1], now[0]);
        s.quad(old[1], old[2], now[2], now[1]);
      }
      old = now;
    }
  }
  s.leaves(x + 0.8, y + h - 0.4, z + 0.2, 0.6, 14, '#c98a2e', { seed, size: 0.3, sway: 0.1 });
}
function bell(s, x, y, z, r, t, phase = 0) {
  s.part(x, y, z, { swing: [0.32, 2.6, 'x'], phase }, (c) =>
    c.paint('gold', t.gold).lathe(
      0,
      -r * 1.7,
      0,
      [
        [r, 0],
        [r * 0.82, r * 0.35],
        [r * 0.62, r * 0.9],
        [r * 0.5, r * 1.35],
        [0, r * 1.65],
      ],
      12,
    ),
  );
}
// Blades or spokes turning in the wind, facing +z.
function rotor(
  s,
  x,
  y,
  z,
  r,
  n,
  {
    color = '#efe6d2',
    frame = '#6b5138',
    spin = 0.09,
    sail = 0.2,
    kind = 'cloth',
    hub = 0.06,
  } = {},
) {
  s.part(x, y, z, { spin: [0, 0, spin] }, (c) => {
    c.paint('metal', frame).at(0, 0, 0, { tilt: Math.PI / 2 }, () =>
      c.prism(0, -r * 0.04, 0, 10, r * hub, r * hub, r * 0.09, { dark: 1 }),
    );
    for (let i = 0; i < n; i++)
      c.at(0, 0, 0, { lean: (i / n) * TAU }, () => {
        c.paint('wood', frame).box(0, 0, 0, r * 0.03, r, r * 0.03, { dark: 1 });
        c.paint(kind, color).quad(
          [0, r * 0.18, r * 0.02],
          [r * sail, r * 0.2, -r * 0.02],
          [r * sail, r * 0.98, -r * 0.02],
          [0, r * 0.98, r * 0.02],
        );
      });
  });
}
function smoke(s, x, y, z, r, seed) {
  for (let i = 0; i < 4; i++)
    s.part(x, y, z, { rise: [r * 9, 9], phase: (i / 4 + seed * 0.13) % 1 }, (c) =>
      c.paint('cloth', '#b9a7c8').leaves(0, 0, 0, r, 26, '#c9b8d6', {
        seed: seed + i,
        size: r * 0.75,
        kind: 'cloth',
        sway: 0,
      }),
    );
}
const plinth = (s, color, steps, w, d, h = 1.1, shrink = 3) => {
  s.paint('stone', color);
  for (let i = 0; i < steps; i++)
    s.box(0, i * h, 0, w - i * shrink, h, d - i * shrink, { dark: 0.8 });
  return steps * h;
};

// --- Roofs for the town's buildings, w by d, sitting on their walls -------------------------------
const lit = (s, t, x, y, z, w, h, style, turn = 0) =>
  s.at(x, y, z, { turn }, () =>
    s.window(0, 0, 0, w, h, { style, color: t.glow, frame: t.gold, bars: 1, rows: 1 }),
  );
// A steep roof along the longer side with lit gables let into it.
function pitched(
  s,
  w,
  d,
  t,
  { steep = 0.62, style = 'gothic', kind = 'roof', end = t.stone2 } = {},
) {
  const across = d > w,
    long = across ? d : w,
    deep = across ? w : d,
    h = Math.min(7, deep * steep * 0.62),
    n = Math.max(1, Math.round(long / 9));
  s.at(0, 0, 0, { turn: across ? Math.PI / 2 : 0 }, () => {
    s.gable(0, 0, 0, long - 0.6, deep, h, { color: t.roof, edge: t.gold, end, over: 0.5, kind });
    for (const e of PAIR)
      lit(
        s,
        t,
        (e * (long - 0.6)) / 2 + e * 0.06,
        h * 0.14,
        0,
        h * 0.3,
        h * 0.52,
        style,
        (e * Math.PI) / 2,
      );
    for (let i = 0; i < n; i++)
      for (const e of PAIR)
        s.at(
          lerp(-long / 2, long / 2, (i + 0.5) / n),
          h * 0.18,
          (e * deep) / 2 - e * deep * 0.1,
          { turn: e > 0 ? 0 : Math.PI },
          () => {
            const g = Math.min(2.6, h * 0.62);
            s.paint('stone', end).box(0, 0, -g * 0.7, g * 0.9, g * 0.75, g * 1.4);
            s.at(0, g * 0.75, -g * 0.7, { turn: Math.PI / 2 }, () =>
              s.gable(0, 0, 0, g * 1.5, g * 0.9, g * 0.7, {
                color: t.roof,
                edge: t.gold,
                end,
                over: 0.14,
                kind,
              }),
            );
            lit(s, t, 0, 0.05, 0.03, g * 0.5, g * 0.85, style);
          },
        );
  });
  return h;
}
const flatTop = (s, w, d, t, kind = 'plaster') => {
  s.paint(kind, t.stone2).box(0, 0, 0, w, 0.5, d);
  s.paint('gold', t.gold).box(0, 0.5, 0, w + 0.2, 0.16, d + 0.2, { dark: 1 });
  s.paint('roof', t.roof).box(0, 0.6, 0, w - 0.5, 0.12, d - 0.5, { dark: 1 });
};
export const CROWNS = {
  spire(s, w, d, t, i) {
    const h = pitched(s, w, d, t, { end: t.stone });
    s.spire(0, h * 0.72, 0, Math.min(1.1, w * 0.06), h * 0.7, h * (i % 2 ? 1.5 : 1.9), {
      stone: t.stone,
      gold: t.gold,
      roof: t.roof,
    });
    if (w > 15)
      for (const e of PAIR)
        s.spire(e * w * 0.3, h * 0.6, 0, 0.5, h * 0.4, h * 0.8, {
          stone: t.stone,
          gold: t.gold,
          roof: t.roof,
        });
  },
  onion(s, w, d, t, i) {
    flatTop(s, w, d, t);
    const r = Math.min(w, d) * 0.24;
    s.paint('plaster', t.stone2).prism(0, 0.5, 0, 16, r * 1.1, r * 1.05, r * 0.7, { smooth: true });
    s.at(0, 0.7, 0, {}, () =>
      s.ring(8, r * 1.08, 0, () => lit(s, t, 0, 0, 0, r * 0.26, r * 0.42, 'ogee')),
    );
    s.dome(0, 0.5 + r * 0.7, 0, r, {
      style: i % 2 ? 'half' : 'onion',
      color: t.roof,
      ribs: 14,
      finial: t.gold,
    });
    for (const a of PAIR)
      for (const b of PAIR)
        s.dome(a * w * 0.38, 0.6, b * d * 0.36, r * 0.36, {
          style: 'onion',
          color: t.roof,
          finial: t.gold,
          n: 12,
        });
  },
  pagoda(s, w, d, t, i) {
    const k = Math.min(w, d);
    s.sweep(0, 0, 0, w + 2, d + 2, k * 0.2, {
      color: t.roof,
      edge: t.gold,
      curl: 0.9,
      top: 0.52,
      topD: 0.44,
      steps: 4,
    });
    s.paint('wood', t.wood).box(0, k * 0.16, 0, w * 0.42, k * 0.14, d * 0.36);
    for (const e of PAIR)
      s.at(0, k * 0.17, (e * d * 0.36) / 2, { turn: e > 0 ? 0 : Math.PI }, () =>
        row(s, t, 0.1, 0.03, w * 0.32, 4, w * 0.05, k * 0.1, { style: 'flat', bars: 1, rows: 0 }),
      );
    s.sweep(0, k * 0.3, 0, w * 0.62, d * 0.58, k * 0.2, {
      color: t.roof,
      edge: t.gold,
      curl: 0.7,
      top: i % 2 ? 0.5 : 0.06,
      topD: 0.06,
      steps: 4,
    });
  },
  mud(s, w, d, t) {
    s.paint('plaster', t.stone).box(0, 0, 0, w, 0.9, d, { top: 0.97 });
    s.paint('plaster', t.stone2);
    for (const e of PAIR)
      s.merlons(-w / 2, (e * d) / 2, w / 2, (e * d) / 2, 0.8, {
        style: 'round',
        size: 0.9,
      }).merlons((e * w) / 2, -d / 2, (e * w) / 2, d / 2, 0.8, { style: 'round', size: 0.9 });
    for (const [x, z, k] of [
      [0, 0, 1],
      [-w * 0.3, 0, 0.7],
      [w * 0.3, 0, 0.7],
    ])
      s.at(x, 0.5, z, { scale: k * 1.5 }, () => POSTS.mud(s, 0, 0, 0, 2.6, t));
  },
  obelisk(s, w, d, t) {
    s.paint('stone', t.stone2)
      .box(0, 0, 0, w, 0.7, d)
      .box(0, 0.7, 0, w * 1.03, 0.5, d * 1.03, { top: 1.04 });
    const k = Math.min(w, d) * 0.5;
    s.paint('stone', t.stone)
      .box(0, 1.2, 0, k * 1.2, 0.5, k * 1.2)
      .prism(0, 1.7, 0, 4, k * 0.8, k * 0.18, k * 0.62, { dark: 0.9 });
    s.paint('gold', t.gold).prism(0, 1.7 + k * 0.62, 0, 4, k * 0.19, 0, k * 0.2, { dark: 1 });
    for (const a of PAIR)
      s.at(a * w * 0.38, 1.1, 0, { scale: 0.8 }, () => POSTS.obelisk(s, 0, 0, 0, 1.8, t));
  },
  chimney(s, w, d, t, i) {
    const h = pitched(s, w, d, t, { steep: 0.5, style: 'round' });
    for (const e of PAIR) {
      s.paint('stone', t.stone2)
        .box(e * w * 0.36, h * 0.3, -d * 0.12, 1, h * 0.95, 0.9)
        .paint('gold', t.gold)
        .box(e * w * 0.36, h * 1.25, -d * 0.12, 1.2, 0.16, 1.1);
      if ((i + e) % 3 === 0) smoke(s, e * w * 0.36, h * 1.35, -d * 0.12, 0.45, i);
    }
  },
  deco(s, w, d, t, i) {
    flatTop(s, w, d, t);
    each(
      [
        [0.62, 1.3],
        [0.42, 2.5],
        [0.24, 4],
        [0.1, 5.6],
      ],
      ([k, h], n) => {
        s.paint('plaster', n % 2 ? t.stone : t.stone2).box(0, 0.5, 0, w * k, h, d * k);
        s.paint('gold', t.gold).box(0, 0.5 + h, 0, w * k + 0.16, 0.12, d * k + 0.16, { dark: 1 });
        s.paint('roof', t.roof).box(0, 0.54 + h, 0, w * k - 0.3, 0.12, d * k - 0.3, { dark: 1 });
        for (const e of PAIR)
          s.paint('rune', n % 2 ? t.vine : t.vine2, { glow: 0.65, phase: (i * 0.17 + n * 0.2) % 1 })
            .box((e * w * k) / 2, 0.6, 0, 0.12, h - 0.2, 0.3)
            .box(0, 0.6, (e * d * k) / 2, 0.3, h - 0.2, 0.12);
      },
    );
    s.paint('gold', t.gold).prism(0, 6.1, 0, 6, 0.16, 0, 2.6, { dark: 1 });
  },
  cone(s, w, d, t, i) {
    const k = Math.min(w, d);
    s.sweep(0, 0, 0, w + 0.8, d + 0.8, k * 0.3, {
      color: t.roof,
      edge: t.gold,
      curl: 0,
      bow: 1,
      top: 0.3,
      topD: 0.04,
      steps: 3,
    });
    for (const e of i % 2 ? [-1] : PAIR) {
      s.paint('stone', t.stone2).prism(e * w * 0.36, 0, d * 0.3, 12, k * 0.13, k * 0.12, k * 0.3, {
        smooth: true,
      });
      s.at(e * w * 0.36, k * 0.1, d * 0.3, {}, () =>
        s.ring(5, k * 0.125, 0, () => lit(s, t, 0, 0, 0, k * 0.055, k * 0.14, 'round')),
      );
      s.paint('roof', t.roof).prism(e * w * 0.36, k * 0.3, d * 0.3, 12, k * 0.18, 0, k * 0.36, {
        smooth: true,
      });
      s.paint('gold', t.gold).prism(e * w * 0.36, k * 0.65, d * 0.3, 6, 0.09, 0, 0.9);
    }
  },
  timber(s, w, d, t) {
    const h = pitched(s, w, d, t, { steep: 0.7, style: 'flat', end: t.wood });
    s.at(0, h * 0.2, 0, { turn: d > w ? 0 : Math.PI / 2 }, () =>
      s.gable(0, 0, 0, Math.min(w, d) + 0.6, Math.min(w, d) * 0.4, h * 0.7, {
        color: t.roof,
        edge: t.gold,
        end: t.wood,
        over: 0.4,
      }),
    );
    s.paint('gold', t.gold).prism(0, h * 0.95, 0, 6, 0.16, 0, 1.8);
  },
  merlon(s, w, d, t, i) {
    flatTop(s, w, d, t);
    s.paint('plaster', t.stone2);
    for (const e of PAIR)
      s.merlons(-w / 2, (e * d) / 2, w / 2, (e * d) / 2, 0.6, {
        style: i % 2 ? 'step' : 'square',
        size: 0.8,
      }).merlons((e * w) / 2, -d / 2, (e * w) / 2, d / 2, 0.6, {
        style: i % 2 ? 'step' : 'square',
        size: 0.8,
      });
    const k = Math.min(w, d) * 0.3;
    s.paint('plaster', t.stone).box(-w * 0.24, 0.5, -d * 0.18, k, k * (1.1 + (i % 3) * 0.3), k, {
      top: 0.9,
    });
    s.at(-w * 0.24, 0.9, -d * 0.18, {}, () =>
      sides(s, k, k, (z) => lit(s, t, 0, 0, z, k * 0.3, k * 0.6, 'ogee')),
    );
    s.dome(-w * 0.24, 0.5 + k * (1.1 + (i % 3) * 0.3), -d * 0.18, k * 0.44, {
      color: t.roof,
      ribs: 10,
      finial: t.gold,
      n: 16,
    });
    if (i % 2 === 0)
      s.dome(w * 0.22, 0.5, d * 0.1, k * 0.6, { color: t.roof, ribs: 12, finial: t.gold, n: 18 });
  },
};

// --- The buildings ------------------------------------------------------------------------------

const BUILDINGS = {
  legacy: {
    theme: {},
    scale: 1.08,
    build(s, t) {
      const gothic = (x, z, r, h, tip, windows = 2) => {
        s.at(x, 0, z, {}, () => {
          s.paint('stone', t.stone).box(0, 0, 0, r * 2, h, r * 2, { top: 0.88 });
          for (const a of PAIR)
            for (const b of PAIR) {
              s.spire(a * r, 0, b * r, r * 0.27, h * (a * b > 0 ? 1.02 : 0.94), tip * 0.5, {
                stone: t.stone,
                gold: t.gold,
                roof: t.roof,
              });
              s.paint('gold', t.gold).tube(
                [
                  [a * r * 0.7, h * 0.08, b * r * 1.02],
                  [a * r * 0.66, h, b * r * 0.91],
                ],
                r * 0.03,
                4,
              );
            }
          each([0.36, 0.7, 1], (k) =>
            s
              .paint('gold', t.gold)
              .box(0, h * k, 0, r * (2.08 - k * 0.24), r * 0.11, r * (2.08 - k * 0.24), {
                dark: 1,
              }),
          );
          s.paint('roof', t.roof).prism(0, h, 0, 4, r * 1.24, 0, tip);
          s.paint('gold', t.gold).prism(0, h + tip * 0.95, 0, 4, r * 0.09, 0, tip * 0.2, {
            dark: 1,
          });
          each(FOUR, (turn) =>
            s.at(0, 0, 0, { turn }, () => {
              for (let i = 0; i < windows; i++) {
                const wh = (h * 0.76) / windows,
                  wy = h * 0.16 + i * wh * 1.04;
                s.window(0, wy, r * (1 - (0.12 * wy) / h) + 0.05, r * 0.86, wh * 0.84, {
                  color: t.glow,
                  frame: t.gold,
                  bars: 1,
                  rows: 4,
                  power: 1.4,
                });
              }
              // A gable with a gold edge over each face.
              s.paint('gold', t.gold).tube(
                [
                  [-r * 0.86, h * 0.98, r * 0.93],
                  [0, h + r * 1.15, r * 0.86],
                  [r * 0.86, h * 0.98, r * 0.93],
                ],
                r * 0.045,
                4,
                { smooth: false },
              );
            }),
          );
        });
      };
      // The keep, stepping up to its crown of spires.
      s.paint('stone', t.stone).box(0, 0, -6, 26, 30, 26, { top: 0.86 });
      s.box(0, 30, -6, 17, 14, 17, { top: 0.84 });
      gothic(0, -6, 5.4, 56, 30, 3);
      each(
        [
          [-7.5, 0.5],
          [7.5, 0.5],
          [-7.5, -12.5],
          [7.5, -12.5],
        ],
        ([x, z]) => gothic(x, z, 1.9, 48, 17, 3),
      );
      each(
        [
          [-12, 5],
          [12, 5],
          [-12, -17],
          [12, -17],
        ],
        ([x, z]) => gothic(x, z, 2.7, 36, 15, 2),
      );
      // The porch: a tall pointed door in nested gilded arches under a steep gable.
      s.at(0, 0, 9, {}, () => {
        const gable = [
          [-10, 0],
          [-10, 19],
          [0, 34],
          [10, 19],
          [10, 0],
        ];
        s.paint('stone', t.stone).plate(
          [...gable, ...archLine(9.4, 20, 'gothic', 9).reverse()],
          2,
          6,
        );
        s.paint('gold', t.gold).tube(
          gable.map(([x, y]) => [x, y, 2.1]),
          0.34,
          4,
          { smooth: false },
        );
        s.tube(
          [
            [-6.6, 21, 2.2],
            [0, 30.4, 2.2],
            [6.6, 21, 2.2],
          ],
          0.2,
          4,
          { smooth: false },
        );
        for (const [k, z] of [
          [1.06, 2.1],
          [0.94, 1],
          [0.82, -0.2],
        ])
          s.tube(
            archLine(9.4 * k, 20 * k + (1 - k) * 3, 'gothic', 9).map(([x, y]) => [x, y, z]),
            0.24,
            5,
            { smooth: false },
          );
        s.window(0, 0.1, -1.4, 8, 18.4, {
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 5,
          power: 3,
        });
        s.window(0, 21.4, 2.05, 2.6, 6.4, { color: t.glow, frame: t.gold, bars: 1, rows: 2 });
        for (const a of PAIR)
          s.spire(a * 10.6, 0, 1.4, 1.2, 24, 11, { stone: t.stone, gold: t.gold, roof: t.roof });
      });
      s.paint('stone', t.stone2).stairs(0, 0, 21.5, 15, 14, 0.2, 0.62);
      for (const a of PAIR)
        for (let i = 0; i < 4; i++)
          s.lantern(a * 8.6, i * 0.7, 21 - i * 2.6, 1.25, { post: 1.5, gold: t.gold, reach: 9 });
      for (const a of PAIR) {
        // Wings falling away in steps, faced with great cut crystals.
        each(
          [
            [19, 4, 3.1, 28, 15],
            [30, 1, 2.7, 21, 12],
            [40, -3, 2.4, 15, 10],
            [49, -8, 2, 10, 8],
          ],
          ([x, z, r, h, tip], i) => {
            gothic(a * x, z, r, h, tip, 2);
            gothic(a * (x - 2), z - 17 + i * 2, r * 0.85, h * 1.12, tip, 2);
            if (i < 2)
              s.banner(a * (x - 5.4), h * 0.72, z + 3.2, 3.2, 9.5, t.banner, {
                emblem: t.emblem,
                gold: t.gold,
              });
          },
        );
        const ridge = [
            [12, 33, -6],
            [23, 27, -7],
            [34, 20, -8],
            [44, 13, -9],
            [54, 5, -10],
          ],
          front = [
            [14, 15, 5],
            [24.5, 13, 5.5],
            [35, 9.5, 2.5],
            [45, 6, -1],
            [56, 0, -5],
          ],
          foot = [
            [15, 0, 11],
            [27, 0, 12],
            [38, 0, 8.5],
            [48, 0, 4],
            [58, 0, -2],
          ];
        const facet = (p, q, r, glow) => {
          const at = [p, q, r].map(([x, y, z]) => [a * x, y, z]);
          s.paint('crystal', t.facet, { glow, phase: Math.abs(Math.sin(p[0] * 3.7 + q[1])) }).tri(
            ...at,
          );
          s.paint('gold', t.gold).tube([...at, at[0]], 0.13, 3, { smooth: false });
        };
        for (let i = 0; i < 4; i++) {
          facet(ridge[i], front[i], ridge[i + 1], 0.26);
          facet(front[i], front[i + 1], ridge[i + 1], 0.38);
          facet(front[i], foot[i], front[i + 1], 0.2);
          facet(foot[i], foot[i + 1], front[i + 1], 0.32);
          const back = ([x, y, z]) => [x, y, -14 - z];
          facet(back(ridge[i]), back(foot[i]), back(ridge[i + 1]), 0.2);
          facet(back(foot[i]), back(foot[i + 1]), back(ridge[i + 1]), 0.3);
        }
      }
      halo(s, 84, 11, '#58dcff', { beam: 60 });
    },
  },

  kyoto: {
    theme: {
      stone: '#4a3a3c',
      stone2: '#8f8790',
      roof: '#2f3f4c',
      gold: '#d8a441',
      banner: '#a3222c',
      emblem: 'sun',
      bloom: '#ff8fc0',
      bloom2: '#ffc4dc',
      leaf: '#f39ab8',
      leaf2: '#e8637f',
      vine: '#ffb3d9',
      vine2: '#ffe08a',
      facet: '#d06fa8',
      post: 'pagoda',
    },
    build(s, t) {
      let y = plinth(s, '#7b727d', 3, 34, 34, 1.2);
      for (let i = 0; i < 5; i++) {
        const w = 17 - i * 2.1,
          h = 6.4 - i * 0.35;
        s.paint('wood', '#8f2f26').box(0, y, 0, w, h, w, { dark: 0.85 });
        s.paint('plaster', '#e9dfd0').box(0, y + h * 0.18, 0, w + 0.1, h * 0.5, w + 0.1, {
          dark: 0.9,
        });
        sides(s, w, w, (z) => {
          row(s, t, y + h * 0.16, z + 0.12, w * 0.62, 3, w * 0.17, h * 0.56, {
            style: 'flat',
            bars: 3,
            rows: 3,
          });
          s.paint('wood', '#7a2620');
          for (let k = 0; k < 5; k++)
            s.box(lerp(-w / 2, w / 2, k / 4), y, z + 0.15, 0.5, h, 0.5, { dark: 0.9 });
          s.paint('gold', t.gold)
            .box(0, y + h * 0.08, z + 1.1, w + 2, 0.16, 0.16)
            .box(0, y + h * 0.26, z + 1.1, w + 2, 0.12, 0.12);
        });
        s.sweep(0, y + h, 0, w + 10, w + 10, 3.4, {
          color: t.roof,
          edge: t.gold,
          curl: 1.7,
          top: (w - 2) / (w + 10),
        });
        each(
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ],
          ([a, b], k) =>
            s.part(
              a * (w / 2 + 4.9),
              y + h + 1.5,
              b * (w / 2 + 4.9),
              { swing: [0.2, 3 + k * 0.3, 'x'], phase: i * 0.2 },
              (c) => c.lantern(0, -1.7, 0, 0.9, { gold: t.gold, color: '#ff7a3a' }),
            ),
        );
        y += h + 2.6;
      }
      s.paint('gold', t.gold).prism(0, y, 0, 8, 0.4, 0.16, 15);
      for (let i = 0; i < 9; i++)
        s.part(0, y + 2 + i * 1.15, 0, { spin: [0, i % 2 ? 0.12 : -0.12, 0] }, (c) =>
          c.paint('gold', t.gold).tube(around(16, 1.5 - i * 0.09, 0), 0.14, 5, { close: true }),
        );
      s.crystal(0, y + 13.5, 0, 0.7, 2.6, { color: '#ff9ad0', glow: 0.9 });
      // The great red gate, and halls to either side.
      s.at(0, 0, 25, {}, () => {
        for (const a of PAIR)
          s.paint('wood', '#c73a28')
            .prism(a * 9, 0, 0, 14, 1.15, 0.95, 17, { smooth: true })
            .prism(a * 9, 0, 0, 14, 1.5, 1.5, 1.2);
        s.box(0, 12.4, 0, 20, 1.3, 1.1);
        s.box(0, 16.4, 0, 25, 1.3, 1.7)
          .paint('roof', '#23202a')
          .box(0, 17.7, 0, 27, 0.8, 2.4, { top: 1.03 });
        s.paint('gold', t.gold).box(0, 13.7, 0, 2, 2.7, 0.7);
      });
      for (const a of PAIR) {
        s.paint('stone', '#7b727d').box(a * 34, 0, -2, 24, 1.6, 17);
        s.paint('wood', '#7a2b22').box(a * 34, 1.6, -2, 20, 6, 13);
        s.at(a * 34, 1.6, 4.6, {}, () =>
          row(s, t, 1, 0, 14, 5, 2, 4, { style: 'flat', bars: 3, rows: 3 }),
        );
        s.sweep(a * 34, 7.4, -2, 28, 21, 7, {
          color: t.roof,
          edge: t.gold,
          curl: 1.8,
          top: 0.5,
          topD: 0.04,
        });
        for (let i = 0; i < 3; i++)
          s.lantern(a * (13 + i * 5), 0, 18 - i * 4, 1.6, { post: 1.8, gold: '#6d6670' });
      }
    },
  },

  marrakech: {
    theme: {
      stone: '#a8583a',
      stone2: '#c27a52',
      paving: '#8a5a48',
      roof: '#2f7d62',
      gold: '#e3a43f',
      banner: '#1f6f5c',
      emblem: 'star',
      bloom: '#ff4f9a',
      bloom2: '#ff9a4f',
      leaf: '#8fae4a',
      leaf2: '#d9a441',
      vine: '#ff7ac0',
      vine2: '#ffd36a',
      facet: '#d07a4a',
      crystal: '#4fe0c0',
      ground: '#7a7a42',
      post: 'merlon',
    },
    build(s, t) {
      const fort = (x, z, w, h, d = w) => {
        s.paint('plaster', t.stone).box(x, 0, z, w, h, d, { top: 0.84 });
        s.at(x, 0, z, {}, () => {
          const a = (w / 2) * 0.86,
            b = (d / 2) * 0.86;
          s.paint('plaster', t.stone2);
          each(
            [
              [-a, b, a, b],
              [a, -b, -a, -b],
              [a, b, a, -b],
              [-a, -b, -a, b],
            ],
            (p) => s.merlons(p[0], p[1], p[2], p[3], h, { style: 'step', size: 1.3, thick: 0.8 }),
          );
          sides(s, w * 0.86, d * 0.86, (e, i, wide) => {
            row(s, t, h * 0.62, e + w * 0.03, wide * 0.55, 3, 1.1, h * 0.16, {
              style: 'horseshoe',
              rows: 1,
            });
            s.paint('gold', t.gold);
            for (let k = 0; k < 5; k++)
              s.at(lerp(-wide * 0.36, wide * 0.36, k / 4), h * 0.86, e + 0.2, {}, () =>
                s.plate(
                  [
                    [0, 0],
                    [0.8, 0.9],
                    [0, 1.8],
                    [-0.8, 0.9],
                  ],
                  0.3,
                  0.3,
                ),
              );
          });
        });
      };
      fort(-30, 4, 13, 19);
      fort(30, 4, 13, 19);
      fort(-42, -14, 11, 14);
      fort(42, -14, 11, 14);
      s.paint('plaster', t.stone).box(0, 0, -6, 58, 14, 22, { top: 0.95 });
      s.paint('plaster', t.stone2).merlons(-27, 4.6, 27, 4.6, 14, {
        style: 'step',
        size: 1.4,
        thick: 0.9,
      });
      // A horseshoe gate framed in green and gold tilework.
      s.at(0, 0, 6, {}, () => {
        s.paint('plaster', t.stone2).box(0, 0, -2, 20, 19, 8);
        s.merlons(-9.6, 1.6, 9.6, 1.6, 19, { style: 'step', size: 1.2 });
        s.paint('tile', '#1f7f6c').box(0, 0.2, 1.9, 15, 16.4, 0.5, { dark: 1 });
        s.paint('gold', t.gold);
        for (let i = 0; i < 7; i++)
          for (let j = 0; j < 2; j++)
            s.at(lerp(-6.4, 6.4, i / 6), 13 + j * 1.7, 2.3, {}, () =>
              s.plate(
                [
                  [0, -0.7],
                  [0.7, 0],
                  [0, 0.7],
                  [-0.7, 0],
                ],
                0.1,
                0.1,
              ),
            );
        s.window(0, 0.2, 2.35, 8.6, 11.6, {
          style: 'horseshoe',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
      });
      // The square minaret.
      s.at(-10, 0, -16, {}, () => {
        s.paint('stone', t.stone).box(0, 0, 0, 12, 48, 12, { top: 0.94 });
        sides(s, 12, 12, (z) => {
          each([14, 24, 34], (y, i) => {
            s.paint('plaster', t.stone2).box(0, y - 1, z - 0.1, 8, 8.4, 0.3);
            row(s, t, y, z + 0.05, 4.4, 2, 2, 5.4, { style: i % 2 ? 'ogee' : 'horseshoe' });
          });
          s.paint('tile', '#1f8f78').box(0, 43, z - 0.35, 11, 3.4, 0.3, { dark: 1 });
        });
        s.paint('plaster', t.stone2);
        each(
          [
            [-5.6, 5.6, 5.6, 5.6],
            [5.6, -5.6, -5.6, -5.6],
            [5.6, 5.6, 5.6, -5.6],
            [-5.6, -5.6, -5.6, 5.6],
          ],
          (p) => s.merlons(...p, 48, { style: 'step', size: 1.1 }),
        );
        s.paint('stone', t.stone).box(0, 48, 0, 6, 10, 6);
        sides(s, 6, 6, (z) =>
          s.window(0, 50, z, 2.4, 5.4, { style: 'horseshoe', color: t.glow, frame: t.gold }),
        );
        s.dome(0, 58, 0, 3.1, { color: t.roof, ribs: 12, finial: null });
        s.paint('gold', t.gold);
        each([1.1, 0.8, 0.55], (r, i) =>
          s.dome(0, 61 + [0, 2, 3.5][i], 0, r, {
            style: 'onion',
            color: t.gold,
            kind: 'gold',
            finial: null,
            n: 10,
          }),
        );
        s.part(0, 68, 0, { spin: [0, 0.1, 0] }, (c) =>
          c.paint('rune', '#ffd36a', { glow: 0.9 }).plate(
            Array.from({ length: 16 }, (_, i) => [
              Math.sin((i / 16) * TAU) * (i % 2 ? 0.9 : 2),
              Math.cos((i / 16) * TAU) * (i % 2 ? 0.9 : 2),
            ]),
            0.12,
            0.24,
          ),
        );
      });
      for (const a of PAIR) {
        s.banner(a * 14, 13, 5.6, 3, 8, t.banner, { emblem: 'star', gold: t.gold });
        for (let i = 0; i < 3; i++)
          palm(s, a * (17 + i * 9), 0, 18 - i * 3, 9 + i * 1.6, i + 5 + a);
      }
      s.dome(16, 14, -8, 6, { style: 'half', color: '#2f8f74', ribs: 16, finial: t.gold });
    },
  },

  brisbane: {
    theme: {
      stone: '#4b5668',
      stone2: '#7b8798',
      roof: '#8d3f38',
      gold: '#e8b45a',
      banner: '#7a2f8f',
      emblem: 'sun',
      bloom: '#9a6cff',
      bloom2: '#c79aff',
      leaf: '#9d7be0',
      leaf2: '#7fae4a',
      vine: '#b894ff',
      vine2: '#7fe8ff',
      facet: '#6b7fd0',
      wood: '#e9e2d2',
      post: 'timber',
    },
    build(s, t) {
      plinth(s, '#5a5f6e', 2, 104, 34, 1, 3);
      // Two steel pylons with a stepped truss between, after the city's great river bridge.
      for (const a of PAIR)
        s.at(a * 31, 2, 0, {}, () => {
          for (const e of PAIR) {
            s.paint('metal', '#8a97ab');
            for (const b of PAIR) s.box(b * 4.4, 0, e * 6, 1.5, 58, 1.5, { top: 0.6 });
            for (let i = 0; i < 6; i++) {
              const y = 4 + i * 9,
                k = 1 - i * 0.03;
              s.tube(
                [
                  [-4.4 * k, y, e * 6],
                  [4.4 * k, y + 8, e * 6],
                ],
                0.35,
                4,
              ).tube(
                [
                  [4.4 * k, y, e * 6],
                  [-4.4 * k, y + 8, e * 6],
                ],
                0.35,
                4,
              );
              s.box(0, y + 8, e * 6, 9, 0.7, 0.9);
            }
          }
          s.box(0, 57, 0, 11, 1.6, 14);
          s.paint('window', t.glow, { glow: 1 }).box(0, 52, 0, 6, 4, 10, { dark: 1 });
          s.paint('gold', t.gold).prism(0, 58.6, 0, 4, 5, 0, 7).prism(0, 65, 0, 6, 0.3, 0, 8);
        });
      const chord = (x) => 24 + 30 * Math.abs(x / 31) ** 1.7;
      for (const e of PAIR) {
        s.paint('metal', '#97a4b8');
        s.tube(
          Array.from({ length: 21 }, (_, i) => {
            const x = lerp(-31, 31, i / 20);
            return [x, chord(x) + 2, e * 6];
          }),
          0.7,
          4,
          { smooth: false },
        );
        for (const a of PAIR)
          s.tube(
            Array.from({ length: 9 }, (_, i) => {
              const k = i / 8;
              return [a * lerp(31, 54, k), 56 * (1 - k) ** 1.8 + 3, e * 6];
            }),
            0.7,
            4,
            { smooth: false },
          );
        s.box(0, 20, e * 6, 62, 1.1, 1);
        for (let i = 1; i < 12; i++) {
          const x = lerp(-31, 31, i / 12),
            n = lerp(-31, 31, (i + (i < 6 ? 1 : -1)) / 12);
          s.tube(
            [
              [x, 21, e * 6],
              [x, chord(x) + 2, e * 6],
            ],
            0.28,
            4,
          ).tube(
            [
              [x, 21, e * 6],
              [n, chord(n) + 2, e * 6],
            ],
            0.22,
            4,
          );
          s.paint('rune', '#b48cff', { glow: 0.9 })
            .box(x, 19.4, e * 6.7, 3, 0.35, 0.3)
            .paint('metal', '#97a4b8');
        }
      }
      // A veranda hall on stumps underneath, white lattice and a broad iron roof.
      s.at(0, 2, 2, {}, () => {
        for (let i = 0; i < 10; i++)
          for (const e of [-7, 7])
            s.paint('wood', '#6d4a31').box(lerp(-21, 21, i / 9), 0, e, 0.6, 3.4, 0.6);
        s.paint('wood', '#efe8da').box(0, 3.4, 0, 46, 0.6, 18).box(0, 4, 0, 40, 6.4, 12);
        s.at(0, 4, 6.1, {}, () =>
          row(s, t, 0.6, 0, 34, 9, 2.4, 4.6, { style: 'flat', bars: 1, rows: 3 }),
        );
        for (let i = 0; i < 12; i++)
          for (const e of [-8.6, 8.6])
            s.paint('wood', '#f4eee2').box(lerp(-22.4, 22.4, i / 11), 4, e, 0.4, 5.4, 0.4);
        s.box(0, 4.9, 8.6, 45, 0.25, 0.25).box(0, 4.9, -8.6, 45, 0.25, 0.25);
        s.gable(0, 9.4, 0, 47, 20, 6.4, { color: t.roof, edge: t.gold, end: '#efe8da' });
        s.gable(0, 9.4, 7, 12, 9, 5, { color: t.roof, edge: t.gold });
        s.paint('stone', t.stone2).stairs(0, 0, 13.6, 9, 9, 0.38, 0.55);
      });
      s.part(0, 33, 0, { spin: [0, 0.07, 0], bob: [1, 8] }, (c) =>
        c
          .crystal(0, -3, 0, 2, 7, { color: '#b48cff', glow: 0.9 })
          .paint('rune', '#7fe8ff', { glow: 0.9 })
          .tube(around(28, 5, 0), 0.16, 4, { close: true }),
      );
    },
  },

  lamu: {
    theme: {
      stone: '#b7a78f',
      stone2: '#d8cab0',
      paving: '#a3957f',
      roof: '#7a5236',
      gold: '#dba545',
      banner: '#1d6f8f',
      emblem: 'star',
      bloom: '#ff6ab0',
      bloom2: '#ffb36a',
      leaf: '#7fb04a',
      leaf2: '#d6a23e',
      vine: '#6ff0e0',
      vine2: '#ffd98a',
      facet: '#4fb8c8',
      crystal: '#4ff0e0',
      wood: '#5d3a25',
      post: 'merlon',
    },
    build(s, t) {
      s.paint('stone', t.stone).box(0, 0, 0, 52, 15, 30, { top: 0.96 });
      each(
        [
          [-25, 14, 25, 14],
          [25, -14, -25, -14],
          [25, 14, 25, -14],
          [-25, -14, -25, 14],
        ],
        (p) =>
          s.paint('plaster', t.stone2).merlons(...p, 15, { style: 'round', size: 1.5, thick: 1 }),
      );
      each(
        [
          [-26, 15],
          [26, 15],
          [-26, -15],
          [26, -15],
        ],
        ([x, z]) => {
          s.paint('stone', t.stone).lathe(
            x,
            0,
            z,
            [
              [6.4, 0],
              [5.6, 10],
              [5.4, 20],
              [6, 21],
              [6, 23],
            ],
            18,
          );
          s.paint('gold', t.gold).prism(x, 20.4, z, 18, 6.2, 6.2, 0.5, { smooth: true });
          s.ring(
            4,
            5.65,
            9,
            () => s.window(0, 0, 0, 1.7, 5, { style: 'ogee', color: t.glow, frame: t.gold }),
            { turn: 0.78 },
          );
          s.at(x, 0, z, {}, () => {
            s.ring(8, 5.55, 10, () =>
              s.window(0, 0, 0, 1.5, 5, { style: 'ogee', color: t.glow, frame: t.gold, bars: 1 }),
            );
            s.ring(12, 5.6, 23, () => s.paint('plaster', t.stone2).prism(0, 0, 0, 5, 0.75, 0.1, 2));
          });
        },
      );
      // A carved doorway of dark wood studded with brass.
      s.at(0, 0, 15, {}, () => {
        s.paint('plaster', '#efe5d2').box(0, 0, 0, 17, 18, 3);
        s.paint('wood', '#4b2c1c').plate([...archLine(11, 14.6, 'ogee', 8)], 1.7, 0.4);
        s.window(0, 0.1, 1.95, 6.6, 11, {
          style: 'ogee',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        s.paint('gold', t.gold);
        for (let i = 0; i < 9; i++)
          for (const a of PAIR) s.prism(a * 4.4, 0.8 + i * 1.1, 1.8, 6, 0.2, 0.05, 0.3);
        s.paint('plaster', t.stone2).merlons(-8, 0.6, 8, 0.6, 18, { style: 'round', size: 1.3 });
      });
      // Three dhow masts rise from the roof, their sails breathing.
      each(
        [
          [-13, -2, 34, '#f5ecd8'],
          [2, -6, 46, '#fff6e2'],
          [16, -1, 30, '#e9c98f'],
        ],
        ([x, z, h, color], i) => {
          s.part(x, 15, z, { swing: [0.035, 6 + i, 'z'], phase: i * 0.3 }, (c) => {
            c.paint('wood', '#6b452c').prism(0, 0, 0, 8, 0.6, 0.26, h, { smooth: true });
            const yard = Array.from({ length: 9 }, (_, k) => [
              lerp(-9, 7, k / 8),
              lerp(6, h + 5, (k / 8) ** 0.85),
              0.6,
            ]);
            c.tube(yard, 0.28, 5);
            c.paint('cloth', color, { phase: i * 0.3 });
            for (let k = 0; k < 8; k++)
              for (let v = 0; v < 6; v++) {
                const at = (a, b) => {
                  const p = yard[a];
                  return [
                    lerp(p[0], 9.4, b / 6),
                    lerp(p[1], 4.4, b / 6),
                    0.6 + Math.sin((b / 6) * Math.PI) * 3.4 * Math.sin((a / 8) * Math.PI),
                  ];
                };
                const q = [at(k, v), at(k + 1, v), at(k + 1, v + 1), at(k, v + 1)],
                  put = (j, b) =>
                    c.point(
                      q[j],
                      [0.2, 0.1, 1],
                      0.8 + 0.2 * Math.sin(k),
                      Math.sin((b / 6) * Math.PI) * 0.8,
                    );
                (put(0, v), put(1, v), put(2, v + 1), put(0, v), put(2, v + 1), put(3, v + 1));
              }
            c.paint('gold', t.gold).prism(0, h, 0, 6, 0.4, 0, 2);
          });
        },
      );
      s.dome(-9, 15, 6, 4.2, { color: '#e9dfca', kind: 'plaster', finial: t.gold });
      s.dome(10, 15, 7, 3.4, { color: '#e9dfca', kind: 'plaster', finial: t.gold });
      for (const a of PAIR)
        for (let i = 0; i < 3; i++)
          palm(s, a * (34 + i * 5), 0, 14 - i * 9, 12 + i * 2, i + 3 * a + 9);
    },
  },

  bolgatanga: {
    theme: {
      stone: '#a5673f',
      stone2: '#c98a58',
      paving: '#8f6246',
      roof: '#6b4426',
      gold: '#e2a23c',
      banner: '#c2501f',
      emblem: 'diamond',
      bloom: '#ffb03a',
      bloom2: '#ff5f4a',
      leaf: '#b8b04a',
      leaf2: '#8fa53e',
      vine: '#ffc45a',
      vine2: '#ff8a5a',
      facet: '#c9743a',
      crystal: '#ff9d4a',
      ground: '#7d7038',
      post: 'mud',
    },
    build(s, t) {
      const horn = (x, z, r, h) => {
        s.paint('plaster', t.stone).lathe(
          x,
          0,
          z,
          [
            [r, 0],
            [r * 0.92, h * 0.4],
            [r * 0.7, h * 0.75],
            [r * 0.4, h * 0.94],
            [r * 0.16, h],
            [0, h + r * 0.2],
          ],
          12,
        );
        s.paint('wood', '#4f321e');
        for (let i = 1; i < 6; i++) {
          const y = (h * i) / 6.6,
            k = r * (1.55 - i * 0.12);
          for (let j = 0; j < 4; j++)
            s.at(x, y, z, { turn: (j / 4) * Math.PI + i * 0.3 }, () =>
              s.box(0, 0, 0, k * 2, 0.24, 0.24, { dark: 1 }),
            );
        }
        s.paint('cloth', '#f3ead8', { sway: 0 }).lathe(
          x,
          h + r * 0.1,
          z,
          [
            [0, 0],
            [0.45, 0.4],
            [0.5, 0.8],
            [0.25, 1.3],
            [0, 1.4],
          ],
          8,
        );
      };
      s.paint('plaster', t.stone).box(0, 0, 0, 66, 13, 28, { top: 0.93 });
      for (let i = 0; i < 9; i++)
        for (const e of PAIR) horn(lerp(-31, 31, i / 8), e * 13.4, 2.2, i % 2 ? 17 : 21);
      each(
        [
          [-22, 0, 4.2, 32],
          [0, -2, 5.4, 46],
          [22, 0, 4.2, 32],
        ],
        ([x, z, r, h]) => horn(x, z, r, h),
      );
      // Bold black, white and red patterns, as painted on the region's compounds.
      s.at(0, 0, 13.3, {}, () => {
        const band = (y, h, colors, n) => {
          for (let i = 0; i < n; i++) {
            const x = lerp(-29, 29, (i + 0.5) / n),
              w = 58 / n;
            if (Math.abs(x) < 6) continue;
            s.paint('plaster', colors[i % colors.length]).plate(
              [
                [x - w / 2, y],
                [x + w / 2, y],
                [x, y + h],
              ],
              1.0,
              0.3,
            );
            s.paint('plaster', colors[(i + 1) % colors.length]).plate(
              [
                [x - w / 2, y + h],
                [x, y],
                [x + w / 2, y + h],
              ],
              0.9,
              0.3,
            );
          }
        };
        band(1.2, 3, ['#241a1a', '#efe3cc'], 22);
        band(5, 2.4, ['#b03a22', '#efe3cc'], 28);
        band(8.2, 3, ['#efe3cc', '#241a1a', '#b03a22'], 18);
        s.paint('plaster', t.stone2).box(0, 0, -0.5, 12, 17, 4, { top: 0.8 });
        s.window(0, 0.1, 1.7, 5.4, 11, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 2,
          rows: 4,
          power: 3,
        });
      });
      // Round huts with thatched caps, and calabash lanterns swinging between poles.
      each(
        [
          [-43, 6, 5],
          [43, 6, 5],
          [-40, -16, 6],
          [40, -16, 6],
        ],
        ([x, z, r], i) => {
          s.paint('plaster', t.stone2).lathe(
            x,
            0,
            z,
            [
              [r, 0],
              [r * 0.96, 6.4],
            ],
            16,
          );
          s.paint('plaster', '#241a1a').lathe(
            x,
            2,
            z,
            [
              [r * 1.005, 0],
              [r * 1, 0.7],
            ],
            16,
          );
          s.paint('plaster', '#efe3cc').lathe(
            x,
            2.9,
            z,
            [
              [r * 1.005, 0],
              [r * 1, 0.7],
            ],
            16,
          );
          s.at(x, 0, z, {}, () =>
            s.window(0, 0, r, 2.2, 4.4, { style: 'round', color: t.glow, frame: t.gold }),
          );
          s.paint('roof', '#b08a4c').lathe(
            x,
            5.8,
            z,
            [
              [r * 1.4, 0],
              [r * 0.7, r * 0.8],
              [0, r * 1.5],
            ],
            16,
          );
          s.part(x, 5.8 + r * 1.5, z, { spin: [0, 0.14 * (i % 2 ? 1 : -1), 0] }, (c) =>
            c
              .paint('gold', t.gold)
              .prism(0, 0, 0, 6, 0.3, 0.1, 2)
              .tube(around(12, 1.2, 1.4), 0.12, 4, { close: true }),
          );
        },
      );
      s.part(0, 54, -2, { spin: [0, 0.06, 0], bob: [0.8, 7] }, (c) => {
        c.paint('rune', '#ffb84a', { glow: 0.95 }).at(0, 0, 0, { tilt: Math.PI / 2 }, () =>
          c.tube(around(24, 4, 0), 0.24, 5, { close: true }),
        );
        c.ring(12, 5.2, 0, () => c.box(0, -0.2, 0, 0.3, 0.4, 1.4));
        c.crystal(0, -2, 0, 1.2, 4, { color: '#ff9d4a', glow: 0.9 });
      });
    },
  },

  stellenbosch: {
    theme: {
      stone: '#cfc8c0',
      stone2: '#e9e3d8',
      paving: '#8f8890',
      roof: '#4b4038',
      gold: '#cf9f4a',
      banner: '#6d1f3c',
      emblem: 'leaf',
      bloom: '#b06ae0',
      bloom2: '#ff8fae',
      leaf: '#6f9a3c',
      leaf2: '#c2502e',
      vine: '#a47aff',
      vine2: '#c6ef6a',
      facet: '#7a4a9a',
      wood: '#3f5a42',
      post: 'chimney',
    },
    build(s, t) {
      const gable = (w, h) => {
        // The curling outline of a Cape gable.
        const half = [
          [1, 0],
          [1, 0.42],
          [0.86, 0.46],
          [0.92, 0.56],
          [0.72, 0.62],
          [0.62, 0.74],
          [0.66, 0.8],
          [0.4, 0.86],
          [0.22, 0.96],
          [0, 1],
        ];
        return [
          ...half.map(([a, b]) => [(-a * w) / 2, b * h]),
          ...half
            .slice(0, -1)
            .reverse()
            .map(([a, b]) => [(a * w) / 2, b * h]),
        ];
      };
      s.paint('stone', '#7d7680').box(0, 0, 0, 92, 1.6, 34);
      s.at(0, 1.6, 0, {}, () => {
        s.paint('plaster', '#f3eee4').box(0, 0, 0, 78, 9, 16);
        s.gable(0, 9, 0, 78, 16, 11, { color: '#6d5a44', edge: null, end: '#f3eee4', over: 0.9 });
        each(
          [
            [0, 22, 27],
            [-32, 15, 19],
            [32, 15, 19],
          ],
          ([x, w, h]) =>
            s.at(x, 0, 8, {}, () => {
              s.paint('plaster', '#f3eee4').box(0, 0, 2, w * 0.92, 9, 8);
              s.at(0, 9, -1, { turn: Math.PI / 2 }, () =>
                s.gable(0, 0, 0, 13, w * 0.8, h * 0.4, { color: '#6d5a44', edge: null }),
              );
              s.paint('plaster', '#fbf8f0').plate(gable(w, h), 6.6, 1.1);
              s.paint('gold', t.gold).tube(
                gable(w, h).map(([a, b]) => [a, b, 6.7]),
                0.2,
                4,
                { smooth: false },
              );
              const n = w > 18 ? 5 : 3;
              for (let i = 0; i < n; i++) {
                const u = lerp(-w * 0.34, w * 0.34, i / (n - 1));
                if (w > 18 && i === 2) continue;
                s.window(u, 1.6, 6.65, 2.1, 4.8, {
                  style: 'flat',
                  color: t.glow,
                  frame: t.wood,
                  bars: 1,
                  rows: 4,
                });
              }
              s.window(0, h * 0.44, 6.65, w * 0.16, h * 0.24, {
                style: 'round',
                color: t.glow,
                frame: t.gold,
              });
            }),
        );
        s.window(0, 0, 14.75, 4, 8, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        for (let i = 0; i < 6; i++)
          s.paint('plaster', '#f3eee4')
            .box(lerp(-26, 26, i / 5), 14, -2, 2.4, 9, 1.8)
            .paint('gold', t.gold)
            .box(lerp(-26, 26, i / 5), 23, -2, 2.8, 0.4, 2.2);
      });
      // The bell arch, and rows of vines on their trellises.
      s.at(0, 1.6, -18, {}, () => {
        s.paint('plaster', '#f3eee4').plate(
          [
            ...[
              [-7, 0],
              [-7, 26],
              [-4, 32],
              [0, 37],
              [4, 32],
              [7, 26],
              [7, 0],
            ],
            ...archLine(7, 24, 'round', 7).reverse(),
          ],
          1.5,
          3,
        );
        s.paint('gold', t.gold).prism(0, 37, 0, 6, 0.5, 0, 5);
        bell(s, 0, 25, 0, 2.3, t);
      });
      for (const a of PAIR)
        for (let i = 0; i < 3; i++) {
          const z = 18 + i * 3.4;
          s.paint('wood', '#6b4c36');
          for (let k = 0; k < 6; k++) s.box(a * (12 + k * 5), 0, z, 0.24, 2.6, 0.24);
          for (let k = 0; k < 13; k++) {
            s.leaves(a * (12 + k * 2.1), 2, z, 1, 20, k % 3 ? '#5f9a38' : '#b8602e', {
              seed: k + i * 20,
              size: 0.55,
            });
            s.paint('petal', '#7a3ad0', { glow: 0.2, sway: 0.1 }).lathe(
              a * (12 + k * 2.1),
              0.9,
              z + 0.5,
              [
                [0, 0],
                [0.22, 0.3],
                [0.3, 0.7],
                [0, 0.9],
              ],
              6,
            );
          }
        }
    },
  },

  hawassa: {
    theme: {
      stone: '#6d4a35',
      stone2: '#96694a',
      paving: '#8a6a55',
      roof: '#a57f45',
      gold: '#e6b04a',
      banner: '#1f7a48',
      emblem: 'sun',
      bloom: '#ffd23a',
      bloom2: '#ff7a5a',
      leaf: '#6ba03c',
      leaf2: '#c9b23e',
      vine: '#8ff0a0',
      vine2: '#ffe27a',
      facet: '#5aa07a',
      crystal: '#6af0c0',
      wood: '#6a452c',
      post: 'cone',
    },
    build(s, t) {
      plinth(s, '#665a63', 2, 74, 60, 1, 5);
      const hut = (x, y, z, r, h, tiers) => {
        s.paint('wood', '#8a5c3a').lathe(
          x,
          y,
          z,
          [
            [r, 0],
            [r * 1.02, h],
          ],
          24,
        );
        s.at(x, y, z, {}, () => {
          s.ring(24, r * 1.03, 0, () =>
            s.paint('wood', '#5b3a24').prism(0, 0, 0, 6, r * 0.04, r * 0.035, h),
          );
          // Woven bands in red, green and gold.
          each(['#c23b2a', '#e6b04a', '#2f8a4c'], (c, i) =>
            s.paint('cloth', c, { sway: 0 }).lathe(
              0,
              h * (0.62 + i * 0.1),
              0,
              [
                [r * 1.05, 0],
                [r * 1.05, h * 0.08],
              ],
              24,
            ),
          );
          s.ring(
            8,
            r * 1.05,
            0.6,
            (i) =>
              i &&
              s.window(0, 0, 0, r * 0.2, h * 0.56, {
                style: 'round',
                color: t.glow,
                frame: t.gold,
              }),
          );
        });
        let base = y + h,
          k = r * 1.42;
        for (let i = 0; i < tiers; i++) {
          const top = k * (i === tiers - 1 ? 0 : 0.56),
            tall = k * (i === tiers - 1 ? 1.25 : 0.62);
          s.paint('roof', i % 2 ? '#b98f50' : '#a57f45').lathe(
            x,
            base - tall * 0.12,
            z,
            [
              [k, 0],
              [(k + top) / 2 + k * 0.05, tall * 0.42],
              [top, tall],
            ],
            26,
            { ribs: 26, depth: 0.03 },
          );
          s.paint('gold', t.gold).lathe(
            x,
            base - tall * 0.13,
            z,
            [
              [k * 0.98, 0],
              [k * 1.02, 0.18],
              [k * 0.98, 0.36],
            ],
            26,
          );
          base += tall * 0.88;
          if (i < tiers - 1) {
            s.paint('window', t.glow, { glow: 0.9 }).lathe(
              x,
              base - 0.2,
              z,
              [
                [top * 0.86, 0],
                [top * 0.86, r * 0.14],
              ],
              24,
            );
            s.light(x, base, z + top, 2, 9);
            base += r * 0.13;
          }
          k = top * 1.12;
        }
        return base;
      };
      const top = hut(0, 2, -2, 17, 11, 4);
      s.paint('gold', t.gold).prism(0, top - 0.5, -2, 8, 0.7, 0.2, 9);
      each([2, 4.4, 6.4], (y, i) =>
        s.part(0, top + y, -2, { spin: [0, i % 2 ? -0.12 : 0.1, 0] }, (c) => {
          c.paint('gold', t.gold).tube(around(20, 3 - i * 0.8, 0), 0.2, 5, { close: true });
          c.ring(6, 3 - i * 0.8, 0, () =>
            c.paint('rune', '#ffe27a', { glow: 0.9 }).prism(0, -0.3, 0, 4, 0.3, 0, 1),
          );
        }),
      );
      s.at(0, 2, 15.6, {}, () => {
        for (const a of PAIR) column(s, a * 4.6, 0, 3, 0.7, 9, '#7a5234', t, 'wood');
        s.paint('roof', '#b98f50').gable(0, 9, 0, 11, 9, 5, { color: '#a57f45', edge: t.gold });
        s.window(0, 0, 1, 5.4, 8.6, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 3,
          power: 3,
        });
      });
      each(
        [
          [-34, 6, 6.4],
          [34, 6, 6.4],
          [-30, -20, 7],
          [30, -20, 7],
        ],
        ([x, z, r]) => {
          const y = hut(x, 0, z, r, 6, 2);
          s.paint('gold', t.gold).prism(x, y - 0.3, z, 6, 0.3, 0, 3);
        },
      );
      for (let i = 0; i < 7; i++)
        for (const a of PAIR)
          s.paint('leaf', '#4f9a3a', { sway: 0.4 }).tuft(
            a * (14 + i * 4),
            0,
            25 - i,
            4.2,
            '#5fae44',
            { seed: i + a * 9, count: 9, wide: 0.13 },
          );
    },
  },

  aswan: {
    theme: {
      stone: '#c39a63',
      stone2: '#dcb982',
      paving: '#a98a63',
      roof: '#2f6f9a',
      gold: '#f0b83f',
      banner: '#1f5f9f',
      emblem: 'sun',
      bloom: '#5f8fff',
      bloom2: '#ffd36a',
      leaf: '#8fae4a',
      leaf2: '#d9b54a',
      vine: '#6fd0ff',
      vine2: '#ffe08a',
      facet: '#3f8fd0',
      crystal: '#3fb8ff',
      ground: '#8a7a48',
      post: 'obelisk',
    },
    build(s, t) {
      const glyphs = (w, y, h, z, seed) => {
        const rand = dice(seed);
        for (let i = 0; i < 26; i++) {
          const x = (rand() - 0.5) * w,
            v = y + rand() * h;
          s.paint('rune', rand() > 0.4 ? '#ffc24a' : '#4fb8ff', { glow: 0.42 });
          if (i % 3 === 0) s.box(x, v, z, 0.24, 1.2, 0.1);
          else if (i % 3 === 1) s.box(x, v, z, 1, 0.22, 0.1);
          else
            s.at(x, v, z, {}, () =>
              s.plate(
                [
                  [0, 0],
                  [0.4, 0.5],
                  [0, 1],
                  [-0.4, 0.5],
                ],
                0.05,
                0.05,
              ),
            );
        }
      };
      for (const a of PAIR) {
        s.at(a * 19, 0, 6, {}, () => {
          s.paint('stone', t.stone).box(0, 0, 0, 25, 31, 10, { top: 0.82, topD: 0.6 });
          s.box(0, 31, 0, 22.4, 1.8, 7.4, { top: 1.08 });
          s.paint('gold', t.gold).box(0, 30.4, 0, 21, 0.7, 6.6);
          s.at(0, 0, 0, { tilt: -0.062 }, () => glyphs(19, 4, 22, 5.2, a + 9));
          for (const e of PAIR) flag(s, e * 6, 6, 6.2, 5, 32, e > 0 ? '#1f5f9f' : '#c23a2a');
        });
        // Obelisks tipped with gold, and seated kings.
        s.at(a * 9.5, 0, 24, {}, () => {
          s.paint('stone', t.stone2)
            .box(0, 0, 0, 3.4, 1.6, 3.4)
            .box(0, 1.6, 0, 2.5, 25, 2.5, { top: 0.66 });
          s.paint('gold', t.gold).prism(0, 26.6, 0, 4, 1.16, 0, 2.6, { dark: 1 });
          glyphs(1.2, 4, 18, 1.2, a + 30);
        });
        s.at(a * 17, 0, 16, {}, () => {
          s.paint('stone', t.stone2)
            .box(0, 0, 0, 5.4, 5, 6)
            .box(0, 5, -2.2, 5.4, 6, 1.6)
            .box(0, 5, 0.6, 4, 1.8, 4);
          s.box(0, 6.4, -0.8, 3.8, 5, 2.4, { top: 0.9 }).lathe(
            0,
            11.2,
            -0.7,
            [
              [0.9, 0],
              [1.25, 0.8],
              [1.2, 1.8],
              [0.7, 2.6],
              [0, 2.8],
            ],
            12,
          );
          s.paint('gold', t.gold)
            .box(0, 11, -0.7, 3.8, 2.6, 1.6, { top: 0.7 })
            .prism(0, 13.8, -0.7, 8, 0.9, 0.5, 2.6);
          for (const e of PAIR) s.paint('stone', t.stone2).box(e * 1.1, 0, 3.4, 1.4, 5.4, 1.6);
        });
      }
      s.paint('stone', t.stone).box(0, 0, 5, 15, 20, 8).box(0, 20, 5, 16, 2, 9, { top: 1.1 });
      s.window(0, 0, 9.05, 7, 15, {
        style: 'trapezoid',
        color: t.glow,
        frame: t.gold,
        bars: 2,
        rows: 5,
        power: 3,
      });
      s.at(0, 21.2, 9.6, {}, () => {
        s.paint('gold', t.gold).at(0, 0, 0, { tilt: Math.PI / 2 }, () =>
          s.prism(0, 0, 0, 16, 1.4, 1.4, 0.5),
        );
        for (const a of PAIR)
          for (let i = 0; i < 4; i++)
            s.paint('gold', t.gold).plate(
              [
                [a * 1.2, 0.6 - i * 0.36],
                [a * (6.6 - i * 1.2), 1 - i * 0.44],
                [a * (6 - i * 1.2), 0.62 - i * 0.44],
                [a * 1.2, 0.3 - i * 0.36],
              ],
              0.2,
              0.2,
            );
      });
      // Columned hall, then the pyramid with its capstone afloat.
      s.paint('stone', t.stone2).box(0, 0, -10, 46, 1.4, 22);
      for (let i = 0; i < 8; i++)
        for (const z of [-2, -18])
          column(s, lerp(-20, 20, i / 7), 1.4, z, 1.25, 12, i % 2 ? '#d9b27a' : '#cfa56c', t);
      s.paint('stone', t.stone).box(0, 13.4, -10, 47, 2.6, 22);
      s.at(0, 0, -42, {}, () => {
        s.paint('stone', t.stone2);
        for (let i = 0; i < 13; i++)
          s.box(0, i * 3, 0, 62 - i * 4.4, 3, 62 - i * 4.4, { top: 0.975, dark: 0.86 });
        s.part(0, 44, 0, { spin: [0, 0.05, 0], bob: [1.2, 8] }, (c) => {
          c.paint('gold', t.gold).prism(0, 0, 0, 4, 5, 0, 7, { dark: 1 });
          c.paint('rune', '#4fb8ff', { glow: 1 }).prism(0, -1.4, 0, 4, 3, 3.4, 0.4);
        });
        s.paint('holo', '#6fd0ff', { glow: 0.35 }).prism(0, 40, 0, 4, 2.4, 0.4, 50, { dark: 1 });
      });
      for (const a of PAIR)
        for (let i = 0; i < 4; i++)
          palm(s, a * (36 + (i % 2) * 6), 0, 16 - i * 9, 11 + i, i + a * 5 + 8);
    },
  },

  chendamangalam: {
    theme: {
      stone: '#5a4038',
      stone2: '#8a6a58',
      paving: '#7d5f55',
      roof: '#a5482e',
      gold: '#f0b340',
      banner: '#d0761f',
      emblem: 'leaf',
      bloom: '#ff8a2a',
      bloom2: '#ffd23a',
      leaf: '#5fa03c',
      leaf2: '#8fc04a',
      vine: '#ffc04a',
      vine2: '#8ff08a',
      facet: '#c97a2f',
      crystal: '#6af0a0',
      wood: '#5b3320',
      post: 'timber',
    },
    build(s, t) {
      let y = plinth(s, '#6d5a58', 2, 70, 42, 1.1, 3);
      // Steep tiled roofs in tiers, each with a carved gable window.
      each(
        [
          [54, 28, 7, 10],
          [38, 20, 5.4, 9],
          [22, 13, 4.6, 8.6],
        ],
        ([w, d, h, r], i) => {
          s.paint('wood', '#6a3d26').box(0, y, 0, w, h, d, { dark: 0.85 });
          sides(s, w, d, (z, k, wide) => {
            const n = Math.max(3, Math.round(wide / 5));
            row(s, t, y + 0.5, z + 0.05, wide * 0.84, n, 2.1, h * 0.72, {
              style: 'flat',
              bars: 3,
              rows: 1,
            });
            for (let q = 0; q <= n; q++)
              column(
                s,
                lerp(-wide / 2 - 1.6, wide / 2 + 1.6, q / n),
                y,
                z + 2,
                0.42,
                h,
                '#7d4a2c',
                t,
                'wood',
              );
          });
          s.sweep(0, y + h, 0, w + 9, d + 9, r, {
            color: t.roof,
            edge: t.gold,
            curl: 0.7,
            bow: 1.15,
            top: 0.62,
            topD: 0.08,
          });
          for (const a of PAIR) {
            s.at(a * (w + 9) * 0.3, y + h + r * 0.36, 0, { turn: (a * Math.PI) / 2 }, () => {
              s.paint('wood', '#7a4a2c').plate(
                [
                  [-3.4, 0],
                  [3.4, 0],
                  [0, 5.6],
                ],
                1.6,
                1.6,
              );
              s.paint('gold', t.gold).tube(
                [
                  [-3.6, 0, 1.7],
                  [0, 6, 1.7],
                  [3.6, 0, 1.7],
                ],
                0.2,
                4,
                { smooth: false },
              );
              s.window(0, 0.6, 1.62, 1.8, 2.8, {
                style: 'triangle',
                color: t.glow,
                frame: t.gold,
                bars: 0,
                rows: 0,
              });
            });
          }
          for (let q = 0; q < 5; q++)
            s.paint('gold', t.gold).lathe(
              lerp(-w * 0.26, w * 0.26, q / 4),
              y + h + r - 0.2,
              0,
              [
                [0.5, 0],
                [0.7, 0.6],
                [0.2, 1.1],
                [0.36, 1.5],
                [0, 2.4],
              ],
              8,
            );
          y += h + r * 0.62;
        },
      );
      s.at(0, 2.2, 14, {}, () => {
        s.paint('wood', '#5b3320').box(0, 0, 1.6, 10, 9, 3);
        s.window(0, 0, 3.15, 5, 7.6, {
          style: 'flat',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        s.sweep(0, 9, 2, 16, 10, 5, {
          color: t.roof,
          edge: t.gold,
          curl: 0.8,
          top: 0.4,
          topD: 0.05,
        });
        s.paint('stone', t.stone2).stairs(0, -2.2, 10.6, 8, 7, 0.32, 0.6);
      });
      // Two stone lamp towers, a ring of flames on every tier.
      for (const a of PAIR)
        s.at(a * 26, 0, 25, {}, () => {
          s.paint('stone', '#4a3a3c').prism(0, 0, 0, 12, 3, 2.6, 1.6);
          for (let i = 0; i < 9; i++) {
            const r = 2.5 - i * 0.2,
              h = 1.6 + i * 2.5;
            s.paint('stone', '#574448').lathe(
              0,
              h,
              0,
              [
                [r * 0.42, 0],
                [r * 0.36, 1.6],
                [r, 2.1],
                [r, 2.4],
              ],
              14,
            );
            s.ring(10 - (i >> 1), r * 0.86, h + 2.4, (k) =>
              s
                .paint('rune', '#ffb03a', { glow: 0.95, phase: ((k * 7 + i) % 10) / 10 })
                .prism(0, 0, 0, 5, 0.17, 0, 0.62, { dark: 1 }),
            );
            s.light(0, h + 3, 0, 2, 7);
          }
          s.paint('gold', t.gold).lathe(
            0,
            24,
            0,
            [
              [0.6, 0],
              [0.9, 0.8],
              [0.2, 1.8],
              [0, 3.6],
            ],
            10,
          );
        });
      s.part(0, y + 9, 0, { spin: [0, 0, 0.05], bob: [0.6, 8] }, (c) => {
        c.paint('gold', t.gold).at(0, 0, 0, { tilt: Math.PI / 2 }, () =>
          c
            .tube(around(28, 4.4, 0), 0.36, 5, { close: true })
            .tube(around(16, 1.4, 0), 0.26, 5, { close: true }),
        );
        for (let i = 0; i < 12; i++)
          c.at(0, 0, 0, { lean: (i / 12) * TAU }, () =>
            c
              .box(0, 1.2, 0, 0.22, 3.2, 0.22)
              .paint('rune', '#ffc24a', { glow: 0.9 })
              .prism(0, 4.8, 0, 4, 0.3, 0, 0.9)
              .paint('gold', t.gold),
          );
      });
      for (const a of PAIR)
        for (let i = 0; i < 4; i++)
          palm(s, a * (40 + (i % 2) * 5), 0, 14 - i * 9, 14 + i, i * 3 + a + 4);
    },
  },

  mandawa: sandstone,

  shimla: {
    theme: {
      stone: '#5a5560',
      stone2: '#8a8490',
      paving: '#77717d',
      roof: '#3a4250',
      gold: '#d9a23f',
      banner: '#9f2f3f',
      emblem: 'diamond',
      bloom: '#8f7aff',
      bloom2: '#ffd0f0',
      leaf: '#3f7a52',
      leaf2: '#6f9a5a',
      vine: '#8fd0ff',
      vine2: '#e0f08a',
      facet: '#5f7ab0',
      crystal: '#8fd8ff',
      wood: '#6a4028',
      post: 'timber',
    },
    build(s, t) {
      const courses = (w, h, d, y) => {
        // Walls laid in turn with deodar beams and dry stone.
        for (let i = 0; i * 1.5 < h; i++) {
          s.paint('stone', '#76707c').box(0, y + i * 1.5, 0, w, 0.95, d, { dark: 0.9 });
          s.paint('wood', '#7a4a2c').box(0, y + i * 1.5 + 0.95, 0, w + 0.35, 0.55, d + 0.35, {
            dark: 1,
          });
        }
      };
      s.paint('stone', '#5d5865').box(0, 0, 0, 40, 3, 34, { top: 0.94 });
      s.at(0, 3, 0, {}, () => {
        courses(17, 34, 17, 0);
        sides(s, 17, 17, (z) =>
          each([4, 12, 20, 27], (y) =>
            row(s, t, y, z + 0.25, 8, 2, 2, 4.4, { style: 'flat', bars: 1 }),
          ),
        );
        s.paint('wood', '#5f3820').box(0, 33, 0, 27, 1, 27);
        for (let i = 0; i < 4; i++)
          s.at(0, 29, 0, { turn: (i * Math.PI) / 2 }, () => {
            for (let k = 0; k < 6; k++)
              s.at(lerp(-9, 9, k / 5), 0, 9, { tilt: 0.75 }, () => s.box(0, 0, 0, 0.6, 5.6, 0.6));
          });
        s.box(0, 34, 0, 22, 8, 22);
        sides(s, 22, 22, (z) => {
          row(s, t, 35, z + 0.05, 17, 6, 2.2, 5.4, { style: 'round' });
          s.paint('wood', '#8a5a34');
          for (let k = 0; k < 13; k++) s.box(lerp(-13, 13, k / 12), 34, z + 2, 0.32, 2.2, 0.32);
          s.box(0, 36.2, z + 2, 26.6, 0.4, 0.4).box(0, 42, z + 2.6, 27, 0.5, 0.5);
        });
        s.sweep(0, 42, 0, 34, 34, 9, {
          color: t.roof,
          edge: t.gold,
          curl: 1.2,
          bow: 1.25,
          top: 0.42,
        });
        s.paint('wood', '#6a4028').box(0, 49, 0, 11, 6, 11);
        sides(s, 11, 11, (z) => row(s, t, 50, z + 0.05, 6, 3, 1.6, 3.8, { style: 'round' }));
        s.sweep(0, 55, 0, 19, 19, 9, {
          color: t.roof,
          edge: t.gold,
          curl: 1,
          bow: 1.25,
          top: 0.04,
        });
        s.paint('gold', t.gold).lathe(
          0,
          63.4,
          0,
          [
            [0.9, 0],
            [1.3, 1],
            [0.4, 2.2],
            [0.8, 3],
            [0.2, 4],
            [0, 7],
          ],
          12,
        );
      });
      s.paint('stone', t.stone2).stairs(0, 0, 21, 8, 9, 0.34, 0.6);
      for (const a of PAIR) {
        s.at(a * 28, 0, 2, {}, () => {
          s.paint('stone', '#5d5865').box(0, 0, 0, 20, 2, 18);
          courses(15, 9, 12, 2);
          s.at(0, 2, 6.2, {}, () => row(s, t, 2, 0, 10, 4, 1.8, 4.6, { style: 'flat' }));
          s.gable(0, 11.4, 0, 17, 14, 8, {
            color: t.roof,
            edge: t.gold,
            end: '#7a4a2c',
            over: 1.4,
          });
        });
        // Great prayer drums, always turning.
        for (let i = 0; i < 3; i++) {
          const x = a * (13 + i * 5);
          s.paint('wood', '#6a4028');
          for (const e of PAIR) s.box(x + e * 1.9, 0, 19, 0.4, 7, 0.4);
          s.box(x, 7, 19, 4.6, 0.5, 2).gable(x, 7.4, 19, 4.4, 3, 1.6, {
            color: t.roof,
            edge: t.gold,
          });
          s.part(x, 3.6, 19, { spin: [0, 0.16, 0] }, (c) => {
            c.paint('gold', t.gold).prism(0, -2.4, 0, 14, 1.35, 1.35, 4.8, {
              smooth: true,
              dark: 1,
            });
            c.ring(6, 1.4, -1, () =>
              c.paint('rune', '#ff8a5a', { glow: 0.5 }).box(0, 0, 0, 0.5, 2, 0.08),
            );
          });
        }
      }
      // Strings of flags from the top of the tower.
      each(
        [
          [-34, 16],
          [34, 16],
          [-30, -20],
          [30, -20],
        ],
        ([x, z], k) => {
          for (let i = 1; i < 16; i++) {
            const v = i / 16,
              y = lerp(64, 9, v) - Math.sin(v * Math.PI) * 7;
            s.paint('cloth', ['#3f7fd0', '#f2f0ea', '#d0402f', '#3f9a52', '#f0c23a'][i % 5], {
              phase: (i * 0.13 + k * 0.2) % 1,
            });
            for (const [a, b] of [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 0],
              [1, 1],
              [0, 1],
            ])
              s.point([x * v + (a - 0.5) * 1.7, y - b * 2, z * v], [0, 0, 1], 1, b);
          }
        },
      );
    },
  },

  beijing: {
    theme: {
      stone: '#8d2f28',
      stone2: '#d9d2ca',
      paving: '#a39c98',
      roof: '#1f4f9f',
      gold: '#f0b83a',
      banner: '#b3202a',
      emblem: 'sun',
      bloom: '#ff6a7a',
      bloom2: '#ffe0a0',
      leaf: '#e0a83a',
      leaf2: '#6f9a4a',
      vine: '#ffd36a',
      vine2: '#8fd0ff',
      facet: '#3f6fd0',
      crystal: '#4f9aff',
      wood: '#9f2a22',
      post: 'pagoda',
    },
    build(s, t) {
      let y = 0;
      each([36, 30, 24], (r) => {
        s.paint('stone', '#e6e0d8').prism(0, y, 0, 40, r, r, 2.4, { smooth: true });
        s.paint('stone', '#f3efe8').at(0, y + 2.4, 0, {}, () =>
          s.ring(48, r - 0.6, 0, () => s.box(0, 0, 0, 0.6, 1.6, 0.6)),
        );
        s.paint('stone', '#f3efe8').tube(around(40, r - 0.6, y + 3.5), 0.22, 4, { close: true });
        y += 2.4;
      });
      s.paint('stone', '#efe9e0').stairs(0, 0, 40, 11, 20, 0.36, 0.8);
      each(
        [
          [15, 9, 23, 6.5],
          [11.6, 5.4, 18, 5.6],
          [8.6, 4.8, 14, 10],
        ],
        ([r, h, eave, rise], i) => {
          s.paint('wood', '#a82a22').lathe(
            0,
            y,
            0,
            [
              [r, 0],
              [r, h],
            ],
            36,
          );
          s.at(0, y, 0, {}, () => {
            s.ring(i ? 16 : 18, r + 0.1, 0.6, (k) =>
              s.window(0, 0, 0, r * 0.24, h * 0.68, {
                style: 'flat',
                color: t.glow,
                frame: t.gold,
                bars: 2,
                rows: 3,
              }),
            );
            s.ring(
              i ? 16 : 18,
              r + 0.4,
              0,
              () => column(s, 0, 0, 0, r * 0.05, h, '#c2372a', t, 'wood'),
              { turn: Math.PI / (i ? 16 : 18) },
            );
            s.paint('tile', '#1f7f6c').lathe(
              0,
              h * 0.82,
              0,
              [
                [r * 1.05, 0],
                [r * 1.08, h * 0.2],
              ],
              36,
            );
          });
          const top = i === 2 ? 0.8 : r * 0.76,
            p = Array.from({ length: 7 }, (_, k) => {
              const v = k / 6;
              return [lerp(eave, top, v ** 0.72), rise * v ** 1.45];
            });
          s.paint('tile', t.roof).lathe(0, y + h - 0.6, 0, p, 48, { ribs: 48, depth: 0.025 });
          s.paint('gold', t.gold).lathe(
            0,
            y + h - 0.9,
            0,
            [
              [eave * 0.99, 0],
              [eave * 1.015, 0.35],
              [eave * 0.99, 0.7],
            ],
            48,
          );
          s.at(0, y + h - 0.9, 0, {}, () =>
            s.ring(12, eave * 0.95, 0, (k) =>
              s.part(0, 0, 0, { swing: [0.18, 3.4, 'x'], phase: k / 12 }, (c) => {
                c.paint('window', '#ff5a3a', { glow: 0.85 }).lathe(
                  0,
                  -2.4,
                  0,
                  [
                    [0.2, 0],
                    [0.75, 0.4],
                    [0.85, 0.9],
                    [0.75, 1.4],
                    [0.2, 1.8],
                  ],
                  10,
                );
                c.paint('gold', t.gold).prism(0, -3.4, 0, 6, 0.08, 0.1, 1);
              }),
            ),
          );
          y += h + rise * (i === 2 ? 1 : 0.86) - 0.6;
        },
      );
      s.dome(0, y - 0.4, 0, 1.6, { style: 'bulb', color: t.gold, kind: 'gold', finial: null });
      s.part(0, y + 4.6, 0, { spin: [0, 0.08, 0], bob: [0.5, 6] }, (c) =>
        c
          .paint('rune', '#ffd36a', { glow: 0.9 })
          .tube(around(24, 4, 0), 0.18, 4, { close: true })
          .tube(around(18, 2.6, 0.8), 0.12, 4, { close: true }),
      );
      for (const a of PAIR)
        s.at(a * 45, 0, 4, {}, () => {
          s.paint('stone', '#9d2f28').box(0, 0, 0, 16, 7, 16, { top: 0.94 });
          s.window(0, 0, 7.95, 4, 5.6, { style: 'round', color: t.glow, frame: t.gold });
          s.paint('wood', '#a82a22').box(0, 7, 0, 11, 5, 11);
          sides(s, 11, 11, (z) => row(s, t, 7.6, z + 0.05, 7, 4, 1.4, 3.4, { style: 'flat' }));
          s.sweep(0, 12, 0, 17, 17, 6, { color: '#e0a02a', edge: t.gold, curl: 1.2, top: 0.05 });
        });
    },
  },

  yogyakarta: {
    theme: {
      stone: '#57505a',
      stone2: '#7f7680',
      paving: '#6d6570',
      roof: '#4a434f',
      gold: '#dca640',
      banner: '#5d3a1f',
      emblem: 'leaf',
      bloom: '#ffcf4a',
      bloom2: '#ff8ab0',
      leaf: '#4f9a4a',
      leaf2: '#a5c04a',
      vine: '#7af0c0',
      vine2: '#ffe27a',
      facet: '#5aa08a',
      crystal: '#5af0c8',
      wood: '#5b3a24',
      post: 'cone',
    },
    build(s, t) {
      plinth(s, '#625a66', 3, 88, 46, 1.3, 4);
      const candi = (x, z, w, h) =>
        s.at(x, 3.9, z, {}, () => {
          let y = 0,
            k = w;
          // Star-shaped storeys, each edged with small bells of stone.
          const n = 7;
          for (let i = 0; i < n; i++) {
            const fh = (h / n) * (i ? 0.82 : 1.9);
            s.paint('stone', i % 2 ? '#5d5561' : '#6a616d');
            s.box(0, y, 0, k, fh, k * 0.72, { top: 0.94 }).box(0, y, 0, k * 0.72, fh, k, {
              top: 0.94,
            });
            s.paint('stone', '#7d7480')
              .box(0, y + fh, 0, k * 1.04, fh * 0.16, k * 0.76)
              .box(0, y + fh, 0, k * 0.76, fh * 0.16, k * 1.04);
            each(FOUR, (turn) =>
              s.at(0, y, 0, { turn }, () => {
                for (const a of [-0.32, 0, 0.32])
                  s.paint('stone', '#8a808c').lathe(
                    a * k,
                    fh * 1.16,
                    k * 0.44,
                    [
                      [k * 0.075, 0],
                      [k * 0.07, k * 0.07],
                      [k * 0.03, k * 0.12],
                      [0, k * 0.24],
                    ],
                    8,
                  );
                s.window(0, fh * 0.1, k * 0.505, k * 0.17, fh * 0.66, {
                  style: 'ogee',
                  color: t.glow,
                  frame: t.gold,
                  bars: 1,
                  rows: 1,
                });
              }),
            );
            y += fh * 1.12;
            k *= 0.83;
          }
          s.paint('stone', '#8a808c').lathe(
            0,
            y,
            0,
            [
              [k * 0.6, 0],
              [k * 0.66, k * 0.3],
              [k * 0.5, k * 0.8],
              [k * 0.14, k * 1.1],
              [0, k * 2.2],
            ],
            14,
          );
          s.part(
            0,
            y + k * 3,
            0,
            { spin: [0, 0.09, 0], bob: [0.6, 6], phase: Math.abs(x % 1) },
            (c) => {
              // A lotus of light opening above each tower.
              for (let r = 0; r < 2; r++)
                c.ring(
                  8,
                  0.4,
                  0,
                  () =>
                    c
                      .paint('petal', r ? '#ffe08a' : '#ff9ac8', { glow: 0.85 })
                      .tri([-0.6, 0, 0.3], [0.6, 0, 0.3], [0, 1.6 + r * 0.5, 2.1 - r]),
                  { turn: r * 0.4 },
                );
            },
          );
        });
      candi(0, -2, 21, 44);
      candi(-28, -1, 15, 31);
      candi(28, -1, 15, 31);
      s.paint('stone', t.stone2).stairs(0, 0, 29, 9, 12, 0.33, 0.6);
      each(
        [
          [-14, 17],
          [14, 17],
          [-38, 17],
          [38, 17],
          [-26, 17],
          [26, 17],
        ],
        ([x, z]) => {
          // Bell-shaped stupas of open stonework with a light inside.
          s.paint('stone', '#7d7480').prism(x, 1.3, z, 12, 3.6, 3.4, 1.2, { smooth: true });
          s.paint('stone', '#6a616d').lathe(
            x,
            2.5,
            z,
            [
              [3, 0],
              [3, 1.6],
              [2.5, 3],
              [1, 3.8],
              [0.6, 4.4],
              [0.5, 5.4],
              [0, 7.6],
            ],
            16,
          );
          s.at(x, 3.2, z, {}, () =>
            s.ring(8, 2.92, 0, () =>
              s.paint('window', t.glow, { glow: 0.9 }).at(0, 0, 0, {}, () =>
                s.plate(
                  [
                    [0, 0],
                    [0.5, 0.7],
                    [0, 1.4],
                    [-0.5, 0.7],
                  ],
                  0.12,
                  0,
                ),
              ),
            ),
          );
          s.light(x, 4, z + 3, 1, 6);
        },
      );
      for (const a of PAIR)
        for (let i = 0; i < 3; i++)
          palm(s, a * (46 + i * 2), 0, 10 - i * 11, 12 + i * 2, i + a + 20);
    },
  },

  hue: {
    theme: {
      stone: '#6b5a5c',
      stone2: '#a08c84',
      paving: '#8a7974',
      roof: '#d9962a',
      gold: '#f0ba48',
      banner: '#6a2f9f',
      emblem: 'sun',
      bloom: '#c78aff',
      bloom2: '#ff9ad8',
      leaf: '#5fa04a',
      leaf2: '#9fc04a',
      vine: '#c89aff',
      vine2: '#8ff0d0',
      facet: '#8f5fd0',
      crystal: '#b06aff',
      wood: '#7a2a22',
      post: 'pagoda',
    },
    build(s, t) {
      // A brick rampart in a horseshoe, five gates, and the royal pavilion above.
      s.paint('stone', '#7d6560').box(0, 0, 0, 60, 11, 16, { top: 0.96 });
      for (const a of PAIR) s.box(a * 26, 0, 12, 12, 11, 16, { top: 0.95 });
      s.paint('gold', t.gold).box(0, 11, 0, 58, 0.5, 15.6);
      each(
        [
          [0, 5.4, 8.4],
          [-8, 4, 6.8],
          [8, 4, 6.8],
          [-15.4, 3.4, 6],
          [15.4, 3.4, 6],
        ],
        ([x, w, h]) =>
          s.window(x, 0, 7.95, w, h, {
            style: x ? 'round' : 'flat',
            color: t.glow,
            frame: t.gold,
            bars: 3,
            rows: 3,
            power: 2.4,
          }),
      );
      const pavilion = (x, z, w, d, tiers) => {
        let y = 11.5;
        for (let i = 0; i < tiers; i++) {
          const k = 1 - i * 0.26;
          s.at(x, 0, z, {}, () => {
            for (let q = 0; q < 8; q++)
              for (const e of PAIR)
                column(
                  s,
                  lerp((-w * k) / 2, (w * k) / 2, q / 7),
                  y,
                  (e * d * k) / 2,
                  0.36,
                  5,
                  '#b3302a',
                  t,
                  'wood',
                );
            s.paint('wood', '#8a2a22').box(0, y, 0, w * k * 0.82, 5, d * k * 0.7);
            s.at(0, y, (d * k * 0.7) / 2, {}, () =>
              row(s, t, 0.4, 0.05, w * k * 0.7, 6, w * k * 0.08, 3.8, { style: 'flat' }),
            );
          });
          s.sweep(x, y + 5, z, w * k + 6, d * k + 6, 4.6, {
            color: i % 2 ? '#3f9a62' : t.roof,
            edge: t.gold,
            curl: 1.5,
            top: 0.6,
            topD: i === tiers - 1 ? 0.06 : 0.4,
          });
          y += 5 + 3.4;
        }
        return y;
      };
      pavilion(0, 0, 34, 11, 3);
      for (const a of PAIR) pavilion(a * 26, 13, 9, 9, 2);
      // The seven-storey octagonal tower behind.
      let y = plinth(s, '#6d5f66', 2, 30, 30, 1.2) * 0;
      s.at(0, 0, -27, {}, () => {
        for (let i = 0; i < 7; i++) {
          const r = 8.4 - i * 0.82,
            h = 7.4 - i * 0.3;
          s.paint('stone', i % 2 ? '#c98a78' : '#b87766').prism(0, y, 0, 8, r, r * 0.96, h);
          s.ring(
            8,
            r * 0.925,
            y + 1,
            () =>
              s.window(0, 0, 0, r * 0.3, h * 0.6, { style: 'round', color: t.glow, frame: t.gold }),
            { turn: 0 },
          );
          s.paint('tile', t.roof).prism(0, y + h, 0, 8, r * 1.34, r * 0.92, 1.7);
          s.paint('gold', t.gold).prism(0, y + h - 0.2, 0, 8, r * 1.36, r * 1.36, 0.26);
          y += h + 1.5;
        }
        s.paint('gold', t.gold).lathe(
          0,
          y,
          0,
          [
            [2.4, 0],
            [2.6, 1],
            [0.8, 2.4],
            [1.2, 3.4],
            [0.3, 4.6],
            [0, 9],
          ],
          12,
        );
        s.part(0, y + 6, 0, { spin: [0, 0.07, 0] }, (c) =>
          c
            .paint('rune', '#c78aff', { glow: 0.95 })
            .tube(around(24, 4.4, 0), 0.2, 4, { close: true }),
        );
      });
      flag(s, -44, 0, 6, 13, 40, '#c2202a');
      flag(s, 44, 0, 6, 13, 40, '#f0b83a');
      // Lotus lamps on the pond in front.
      s.stream(
        [
          [-34, 0.2, 26],
          [0, 0.2, 27],
          [34, 0.2, 26],
        ],
        9,
        { color: '#5f7aff', glow: 0.35 },
      );
      for (let i = 0; i < 10; i++)
        s.part(
          lerp(-31, 31, i / 9),
          0.4,
          26 + Math.sin(i * 2) * 2.6,
          { bob: [0.12, 3 + (i % 3)], phase: i / 10 },
          (c) => c.lily(0, -0.4, 0, 1.3, i % 2 ? '#ff9ad8' : '#c78aff', { seed: i }),
        );
    },
  },

  safranbolu: {
    theme: {
      stone: '#8a8590',
      stone2: '#c2bbb4',
      paving: '#8a838c',
      roof: '#5a6f86',
      gold: '#e6b34a',
      banner: '#a3252f',
      emblem: 'star',
      bloom: '#b07aff',
      bloom2: '#ff7a9a',
      leaf: '#6f9a44',
      leaf2: '#d98a3a',
      vine: '#9ad0ff',
      vine2: '#ffb0d0',
      facet: '#5f7fc0',
      crystal: '#6fb0ff',
      wood: '#6a4a34',
      post: 'onion',
    },
    build(s, t) {
      s.paint('stone', t.stone2).box(0, 0, 0, 46, 14, 40);
      trim(s, t, 14, 46, 40);
      sides(s, 46, 40, (z, i, wide) => {
        row(s, t, 1.4, z + 0.05, wide * 0.84, 7, 2.2, 5, { style: 'ogee' });
        row(s, t, 8.4, z + 0.05, wide * 0.84, 9, 1.5, 3.6, { style: 'round' });
      });
      s.paint('stone', '#a8a2a8').prism(0, 14, 0, 8, 19, 18, 6);
      each(
        [
          [-15, 13],
          [15, 13],
          [-15, -13],
          [15, -13],
        ],
        ([x, z]) => s.dome(x, 14, z, 5.4, { color: t.roof, ribs: 16 }),
      );
      each(FOUR, (turn) =>
        s.at(0, 0, 0, { turn }, () => {
          s.at(0, 17, 12, {}, () => s.dome(0, 0, 0, 9, { color: t.roof, ribs: 20, finial: null }));
        }),
      );
      s.paint('stone', t.stone2).lathe(
        0,
        20,
        0,
        [
          [13.6, 0],
          [13.6, 7],
        ],
        32,
      );
      s.at(0, 21, 0, {}, () =>
        s.ring(20, 13.65, 0, () =>
          s.window(0, 0, 0, 1.9, 4.8, {
            style: 'round',
            color: t.glow,
            frame: t.gold,
            bars: 1,
            rows: 2,
          }),
        ),
      );
      s.dome(0, 27, 0, 13.8, { color: t.roof, ribs: 32, finial: t.gold, n: 48 });
      // Arcaded court and doorway.
      s.at(0, 0, 25, {}, () => {
        for (let i = 0; i < 9; i++) {
          const x = lerp(-20, 20, i / 8);
          column(s, x - 2.5, 0, 3, 0.45, 6, '#e6dfd6', t);
          s.dome(x, 9, 0, 2.5, { color: t.roof, finial: t.gold, n: 12 });
          s.window(x, 0, -2.6, 2.6, 6, {
            style: i === 4 ? 'ogee' : 'round',
            color: t.glow,
            frame: t.gold,
          });
        }
        s.paint('stone', t.stone2).box(0, 6, 0, 46, 3, 7);
        s.box(0, 0, 3, 9, 15, 3);
        s.window(0, 0, 4.55, 5, 11, {
          style: 'ogee',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
      });
      // Pencil-slim minarets with ringed balconies.
      each(
        [
          [-26, 23, 58],
          [26, 23, 58],
          [-26, -21, 50],
          [26, -21, 50],
        ],
        ([x, z, h]) => {
          s.paint('stone', t.stone2)
            .box(x, 0, z, 5, 9, 5)
            .prism(x, 9, z, 14, 1.7, 1.4, h - 9, { smooth: true });
          each([0.5, 0.74, 0.92], (k) => {
            s.lathe(
              x,
              h * k,
              z,
              [
                [1.5, 0],
                [2.7, 1.2],
                [2.7, 2],
              ],
              14,
            );
            s.paint('window', t.glow, { glow: 0.8 }).lathe(
              x,
              h * k + 2.1,
              z,
              [
                [1.62, 0],
                [1.6, 0.6],
              ],
              14,
            );
            s.light(x, h * k + 3, z, 1.4, 5);
            s.paint('stone', t.stone2);
          });
          s.paint('roof', '#4a5d72').prism(x, h, z, 14, 1.9, 0, 10, { smooth: true });
          s.part(x, h + 11.6, z, { spin: [0, 0.06, 0] }, (c) =>
            c.paint('gold', t.gold).plate(
              Array.from({ length: 22 }, (_, i) =>
                i < 13
                  ? [Math.sin(0.5 + (i / 12) * 5.3) * 1.3, Math.cos(0.5 + (i / 12) * 5.3) * 1.3]
                  : [
                      Math.sin(5.8 - ((i - 13) / 8) * 5.3) * 0.95 + 0.0,
                      Math.cos(5.8 - ((i - 13) / 8) * 5.3) * 0.95 + 0.42,
                    ],
              ),
              0.12,
              0.24,
            ),
          );
        },
      );
      // The clock tower.
      s.at(42, 0, 8, {}, () => {
        s.paint('stone', '#b7a48c').box(0, 0, 0, 7, 24, 7, { top: 0.92 });
        sides(s, 6.5, 6.5, (z) => {
          s.at(0, 19, z + 0.2, { tilt: Math.PI / 2 }, () =>
            s
              .paint('window', '#ffe6b0', { glow: 0.8 })
              .prism(0, 0, 0, 20, 2.3, 2.3, 0.15, { dark: 1 }),
          );
        });
        s.part(0, 19, 3.7, { spin: [0, 0, -0.03] }, (c) =>
          c.paint('metal', '#201c26').box(0, 0, 0, 0.24, 2, 0.12),
        );
        s.part(0, 19, 3.75, { spin: [0, 0, -0.0035] }, (c) =>
          c.paint('metal', '#201c26').box(0, 0, 0, 0.3, 1.3, 0.12),
        );
        s.dome(0, 24, 0, 3.4, { color: '#a5482e', finial: t.gold, ribs: 8 });
      });
      // Timber-framed houses climbing the other side.
      each(
        [
          [-41, 10],
          [-45, -4],
          [-39, -17],
        ],
        ([x, z], i) => {
          s.paint('stone', '#8f8890').box(x, 0, z, 9, 4, 9);
          s.paint('plaster', '#f0e9dc').box(x, 4, z, 10.4, 7, 10.4);
          s.at(x, 4, z, {}, () =>
            sides(s, 10.4, 10.4, (e) => {
              row(s, t, 1.6, e + 0.05, 7, 4, 1.3, 3.6, { style: 'flat' });
              s.paint('wood', '#5d3f2a')
                .box(0, 0, e, 10.6, 0.4, 0.2)
                .box(0, 6.6, e, 10.6, 0.4, 0.2);
            }),
          );
          s.sweep(x, 11, z, 14, 14, 4, {
            color: '#a5583a',
            edge: t.gold,
            curl: 0,
            bow: 1,
            top: 0.04,
          });
        },
      );
    },
  },

  diriyah: {
    theme: {
      stone: '#b98a5c',
      stone2: '#d3a878',
      paving: '#a07f60',
      roof: '#8a5f3a',
      gold: '#ecb548',
      banner: '#1f6a44',
      emblem: 'diamond',
      bloom: '#d06aff',
      bloom2: '#ffce7a',
      leaf: '#8fa54a',
      leaf2: '#c9b04a',
      vine: '#b0ffb0',
      vine2: '#ffd98a',
      facet: '#5f9a6a',
      crystal: '#6af08a',
      ground: '#8a7a45',
      post: 'merlon',
    },
    build(s, t) {
      const mud = (x, z, w, h, d, tone = t.stone) =>
        s.at(x, 0, z, {}, () => {
          s.paint('plaster', tone).box(0, 0, 0, w, h, d, { top: 0.86 });
          const a = (w / 2) * 0.86,
            b = (d / 2) * 0.86;
          s.paint('plaster', '#f0dcc0');
          each(
            [
              [-a, b, a, b],
              [a, -b, -a, -b],
              [a, b, a, -b],
              [-a, -b, -a, b],
            ],
            (p) => s.merlons(...p, h, { style: 'triangle', size: 1, thick: 0.6 }),
          );
          each(FOUR, (turn, i) =>
            s.at(0, 0, 0, { turn }, () => {
              const e = (i % 2 ? w : d) / 2,
                wide = i % 2 ? d : w;
              // Rows of small triangular openings.
              for (let r = 0; r < 3; r++)
                for (let k = 0; k < Math.round(wide / 3); k++) {
                  const y = h * (0.42 + r * 0.17);
                  s.window(
                    lerp(-wide * 0.34, wide * 0.34, (k + 0.5) / Math.round(wide / 3)),
                    y,
                    e * (1 - (0.14 * y) / h) + 0.05,
                    1,
                    1.3,
                    {
                      style: 'triangle',
                      color: t.glow,
                      frame: t.gold,
                      bars: 0,
                      rows: 0,
                      power: 1.4,
                    },
                  );
                }
            }),
          );
        });
      mud(0, -10, 34, 30, 22);
      mud(-26, -4, 20, 21, 18, t.stone2);
      mud(26, -4, 20, 24, 18, t.stone2);
      mud(-14, 9, 16, 15, 12);
      mud(14, 9, 16, 15, 12);
      mud(0, -14, 13, 44, 13, t.stone2);
      each(
        [
          [-41, 8, 5.4, 25],
          [41, 8, 5.4, 28],
          [-37, -20, 6, 31],
          [37, -20, 6, 31],
        ],
        ([x, z, r, h]) => {
          s.paint('plaster', t.stone).lathe(
            x,
            0,
            z,
            [
              [r, 0],
              [r * 0.86, h * 0.5],
              [r * 0.7, h],
              [r * 0.8, h + 0.6],
              [r * 0.78, h + 1.6],
            ],
            18,
          );
          s.at(x, 0, z, {}, () => {
            s.ring(9, r * 0.78, h + 1.6, () =>
              s.paint('plaster', '#f0dcc0').plate(
                [
                  [-0.8, 0],
                  [0.8, 0],
                  [0, 1.9],
                ],
                0.3,
                0.6,
              ),
            );
            each([0.35, 0.58, 0.8], (k) =>
              s.ring(7, r * (1.02 - 0.3 * k), h * k, () =>
                s.window(0, 0, 0, 0.9, 1.4, {
                  style: 'triangle',
                  color: t.glow,
                  frame: t.gold,
                  bars: 0,
                  rows: 0,
                }),
              ),
            );
          });
        },
      );
      s.paint('plaster', t.stone).box(0, 0, 14, 78, 8, 3, { top: 0.98 });
      s.paint('plaster', '#f0dcc0').merlons(-38, 14, 38, 14, 8, {
        style: 'triangle',
        size: 1.1,
        thick: 0.7,
      });
      s.at(0, 0, 14, {}, () => {
        s.paint('plaster', t.stone2).box(0, 0, 0.6, 13, 15, 5, { top: 0.92 });
        s.paint('plaster', '#f0dcc0').merlons(-6, 0.6, 6, 0.6, 15, {
          style: 'triangle',
          size: 1.2,
        });
        s.window(0, 0, 3.2, 6, 9.6, {
          style: 'flat',
          color: t.glow,
          frame: '#6b4326',
          bars: 3,
          rows: 4,
          power: 3,
        });
        s.paint('gold', t.gold);
        for (let i = 0; i < 5; i++)
          s.at(-4 + i * 2, 11.4, 3, {}, () =>
            s.plate(
              [
                [-0.8, 0],
                [0.8, 0],
                [0, 1.6],
              ],
              0.2,
              0.2,
            ),
          );
      });
      flag(s, 0, 44, -14, 10, 18, '#1f8a4c');
      for (const a of PAIR)
        for (let i = 0; i < 4; i++)
          palm(s, a * (12 + i * 8), 0, 22 - (i % 2) * 2, 10 + (i % 3) * 2, i + a * 3 + 30);
      s.part(0, 54, -14, { spin: [0, 0.05, 0], bob: [0.8, 9] }, (c) =>
        c
          .paint('rune', '#ffd27a', { glow: 0.85 })
          .tube(around(5, 9, 0), 0.24, 4, { close: true })
          .tube(around(5, 9, 0, 0.63), 0.24, 4, { close: true }),
      );
    },
  },

  pontremoli: limestone,

  cordoba: {
    theme: {
      stone: '#b5865c',
      stone2: '#e6cda5',
      paving: '#a88a6a',
      roof: '#b0643c',
      gold: '#e8b548',
      banner: '#a32a3a',
      emblem: 'star',
      bloom: '#ff4a6a',
      bloom2: '#ff9a3a',
      leaf: '#6f9a3a',
      leaf2: '#e89a2e',
      vine: '#ff8aa0',
      vine2: '#ffd36a',
      facet: '#c05a4a',
      crystal: '#ff8a5a',
      post: 'merlon',
    },
    build(s, t) {
      const striped = (x, y, z, w, h) =>
        s.at(x, y, z, {}, () => {
          // A horseshoe arch of red and cream voussoirs on slim columns, with a second arch above.
          each(
            [
              [h * 0.62, w * 0.5],
              [h * 0.98, w * 0.5],
            ],
            ([cy, r], tier) => {
              const n = 13;
              for (let i = 0; i < n; i++) {
                const a = lerp(-2.05, 2.05, i / n),
                  b = lerp(-2.05, 2.05, (i + 0.92) / n),
                  from = r * 0.72,
                  to = r * 1.06;
                s.paint('stone', i % 2 ? '#c2432f' : '#f0dfbd').plate(
                  [
                    [Math.sin(a) * from, cy + Math.cos(a) * from],
                    [Math.sin(a) * to, cy + Math.cos(a) * to],
                    [Math.sin(b) * to, cy + Math.cos(b) * to],
                    [Math.sin(b) * from, cy + Math.cos(b) * from],
                  ],
                  0.7,
                  1.4,
                );
              }
              if (!tier)
                for (const e of PAIR)
                  column(s, (e * w) / 2, 0, 0, w * 0.075, h * 0.48, '#d8cbb8', t);
              else
                for (const e of PAIR)
                  s.paint('stone', '#e6cda5').box((e * w) / 2, h * 0.5, 0, w * 0.14, h * 0.5, 1.2);
            },
          );
        });
      s.paint('stone', t.stone).box(0, 0, -10, 72, 16, 26);
      s.paint('stone', t.stone2).merlons(-35, 2.6, 35, 2.6, 16, {
        style: 'step',
        size: 1.5,
        thick: 1,
      });
      sides(
        s,
        72,
        46,
        (z, i, wide) =>
          i % 2 && row(s, t, 5, z + 0.02, wide * 0.3, 3, 2.6, 7, { style: 'horseshoe' }),
      );
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < 9; i++) striped(lerp(-28, 28, i / 8), 0, 6 + r * 6, 7, 12);
      for (let i = 0; i < 9; i++)
        s.window(lerp(-28, 28, i / 8), 0, 3.1, 4.2, 8.6, {
          style: 'horseshoe',
          color: t.glow,
          frame: t.gold,
          power: 1.8,
        });
      s.paint('stone', t.stone2).box(0, 13.4, 9, 65, 1.6, 9);
      s.paint('roof', t.roof);
      for (let i = 0; i < 5; i++)
        s.gable(0, 16, -20 + i * 5, 70, 5, 2.6, { color: t.roof, edge: null });
      // The golden dome over the inner room, and the bell tower.
      s.paint('stone', t.stone2).prism(0, 16, -10, 8, 9, 8.6, 7);
      s.at(0, 17, -10, {}, () =>
        s.ring(8, 8.2, 0, () =>
          s.window(0, 0, 0, 2.2, 4.6, { style: 'horseshoe', color: t.glow, frame: t.gold }),
        ),
      );
      s.dome(0, 23, -10, 8.4, { color: t.gold, kind: 'gold', ribs: 16, finial: t.gold });
      s.at(24, 0, -16, {}, () => {
        s.paint('stone', t.stone2).box(0, 0, 0, 11, 38, 11);
        each([10, 20, 30], (y) =>
          sides(s, 11, 11, (z) => row(s, t, y, z + 0.02, 4, 2, 2, 5.4, { style: 'horseshoe' })),
        );
        trim(s, t, 38, 11, 11, 0.7);
        s.paint('stone', t.stone2).box(0, 38.6, 0, 8.6, 11, 8.6);
        sides(s, 8.6, 8.6, (z) =>
          s.window(0, 40, z + 0.02, 3.6, 7.6, { style: 'round', color: t.glow, frame: t.gold }),
        );
        bell(s, 0, 47, 5.6, 1.4, t);
        trim(s, t, 49.6, 8.6, 8.6, 0.6);
        s.paint('stone', t.stone2).box(0, 50, 0, 5.4, 7, 5.4);
        s.dome(0, 57, 0, 2.8, { color: '#c9853a', ribs: 8, finial: t.gold });
        s.part(0, 64, 0, { spin: [0, 0.05, 0] }, (c) =>
          c
            .paint('gold', t.gold)
            .box(0, -2, 0, 0.2, 4, 0.2)
            .plate(
              [
                [0, 0],
                [2.6, 0.7],
                [0, 1.6],
              ],
              0.1,
              0.2,
            ),
        );
      });
      // A star-shaped fountain among orange trees.
      s.paint('stone', t.stone2).prism(0, 0, 22, 8, 5, 5, 1);
      s.paint('stream', '#4fd0ff', { glow: 0.5 }).prism(0, 0.4, 22, 8, 4.4, 4.4, 0.4);
      s.paint('stone', t.stone2).lathe(
        0,
        0.8,
        22,
        [
          [0.6, 0],
          [0.4, 2],
          [2, 2.7],
          [2, 3],
        ],
        12,
      );
      for (let i = 0; i < 8; i++)
        s.waterfall(
          [
            [Math.sin(i * 0.785) * 0.3, 4.4, 22 + Math.cos(i * 0.785) * 0.3],
            [Math.sin(i * 0.785) * 1.7, 4.8, 22 + Math.cos(i * 0.785) * 1.7],
            [Math.sin(i * 0.785) * 2.8, 3.4, 22 + Math.cos(i * 0.785) * 2.8],
            [Math.sin(i * 0.785) * 3.5, 0.9, 22 + Math.cos(i * 0.785) * 3.5],
          ],
          0.7,
          { color: '#6fe0ff', turn: i * 0.785 },
        );
      for (const a of PAIR)
        for (let i = 0; i < 4; i++) {
          const x = a * (12 + i * 7);
          s.paint('bark', '#6b4c36').prism(x, 0, 21, 6, 0.4, 0.3, 4);
          s.leaves(x, 5.6, 21, 2.4, 110, '#4f8a35', { seed: i + a, size: 0.8, flat: 0.9 });
          for (let k = 0; k < 9; k++)
            s.paint('petal', '#ff8a1e', { glow: 0.25, sway: 0.2 }).lathe(
              x + Math.sin(k * 2.4) * 2.1,
              4.4 + (k % 4) * 0.8,
              21 + Math.cos(k * 2.4) * 2.1,
              [
                [0, 0],
                [0.3, 0.12],
                [0.36, 0.34],
                [0.2, 0.6],
                [0, 0.66],
              ],
              7,
            );
        }
    },
  },

  falmouth: {
    theme: {
      stone: '#69707c',
      stone2: '#a3a9b0',
      paving: '#7d828c',
      roof: '#39465a',
      gold: '#d9a94a',
      banner: '#1f4f8f',
      emblem: 'star',
      bloom: '#ff7ab8',
      bloom2: '#8fb0ff',
      leaf: '#6f9a4a',
      leaf2: '#4f8a5a',
      vine: '#7fd8ff',
      vine2: '#ffd0e8',
      facet: '#4f7fb0',
      crystal: '#6fd0ff',
      post: 'cone',
    },
    build(s, t) {
      const drum = (x, z, r, h, k = 1.4) => {
        s.paint('stone', t.stone2).lathe(
          x,
          0,
          z,
          [
            [r * 1.12, 0],
            [r, h * 0.3],
            [r, h],
          ],
          30,
        );
        s.at(x, 0, z, {}, () => {
          s.ring(Math.round(r * 1.7), r - 0.4, h, () =>
            s.paint('stone', t.stone2).box(0, 0, 0, k * 1.1, k, 0.9),
          );
          s.paint('gold', t.gold).lathe(
            0,
            h - 0.8,
            0,
            [
              [r * 1.02, 0],
              [r * 1.03, 0.3],
            ],
            30,
          );
        });
      };
      // The low clover-leaf fort with gun ports, a round keep, and the light rising from its middle.
      drum(0, 0, 24, 9);
      each(
        [
          [-22, 12],
          [22, 12],
          [-22, -14],
          [22, -14],
        ],
        ([x, z]) => drum(x, z, 11, 11),
      );
      drum(0, 0, 15, 18);
      s.at(0, 0, 0, {}, () => {
        s.ring(12, 15.05, 11, () =>
          s.window(0, 0, 0, 2.2, 4.4, { style: 'round', color: t.glow, frame: t.gold }),
        );
        s.ring(
          9,
          24.05,
          3.4,
          (i) => i && s.window(0, 0, 0, 2.6, 2.4, { style: 'round', color: t.glow, frame: t.gold }),
        );
      });
      each([0, 1, 2, 3, 4], (i) =>
        s.paint('plaster', i % 2 ? '#c2352f' : '#f3f0ea').lathe(
          0,
          18 + i * 7,
          0,
          [
            [7 - i * 0.55, 0],
            [7 - (i + 1) * 0.55, 7],
          ],
          26,
        ),
      );
      s.at(0, 0, 0, {}, () =>
        each([22, 36], (y) =>
          s.ring(4, 6.6 - (y - 18) * 0.078, y, () =>
            s.window(0, 0, 0, 1.4, 3, { style: 'round', color: t.glow, frame: t.gold }),
          ),
        ),
      );
      s.paint('metal', '#2a2f3a').lathe(
        0,
        53,
        0,
        [
          [4.2, 0],
          [6.4, 1.6],
          [6.4, 2.2],
        ],
        22,
      );
      s.paint('gold', t.gold).tube(around(22, 6.2, 56.6), 0.12, 4, { close: true });
      s.at(0, 55.2, 0, {}, () => s.ring(16, 6.2, 0, () => s.box(0, 0, 0, 0.14, 1.5, 0.14)));
      s.paint('window', '#fff0c0', { glow: 1 }).lathe(
        0,
        55.4,
        0,
        [
          [1.4, 0],
          [2, 2.4],
          [1.4, 5],
        ],
        12,
      );
      s.light(0, 58, 0, 3, 12);
      s.at(0, 55.2, 0, {}, () =>
        s.ring(10, 3.6, 0, () => s.paint('metal', '#c9d0da').box(0, 0, 0, 0.18, 5.6, 0.18)),
      );
      s.dome(0, 60.8, 0, 4.2, { style: 'half', color: '#b32f2a', ribs: 10, finial: t.gold });
      // The beam sweeping round.
      s.part(0, 58, 0, { spin: [0, 0.055, 0] }, (c) => {
        for (const a of PAIR)
          c.at(0, 0, 0, { tilt: (a * Math.PI) / 2 }, () =>
            c
              .paint('holo', '#fff2c0', { glow: 0.22 })
              .prism(0, 2, 0, 12, 0.9, 7.5, 74, { smooth: true, cap: false, dark: 1 }),
          );
      });
      s.at(0, 0, 23, {}, () => {
        s.paint('stone', t.stone)
          .box(0, 0, 0, 14, 15, 7, { top: 0.96 })
          .merlons(-6.6, 2.8, 6.6, 2.8, 15, { size: 1.4 });
        s.window(0, 0, 3.55, 6, 10, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        for (const a of PAIR)
          s.banner(a * 5, 14, 3.8, 1.8, 6, t.banner, { emblem: 'star', gold: t.gold });
      });
      // Cottages and a small boat rocking in the cove.
      each(
        [
          [-42, 4, '#f2efe6'],
          [-46, -10, '#cfe0ea'],
          [42, 6, '#f2e3c4'],
          [47, -8, '#e9c9c4'],
        ],
        ([x, z, c], i) => {
          s.paint('plaster', c).box(x, 0, z, 9, 5.4, 7);
          s.at(x, 0, z + 3.5, {}, () => row(s, t, 1.2, 0.02, 5.6, 3, 1.3, 2.8, { style: 'flat' }));
          s.gable(x, 5.4, z, 9, 7, 4, { color: t.roof, edge: null, end: c });
          smoke(s, x + 3, 11, z, 0.6, i + 5);
        },
      );
      s.stream(
        [
          [-40, 0.25, 24],
          [0, 0.25, 31],
          [40, 0.25, 24],
        ],
        7,
        { color: '#3fa0ff', glow: 0.4 },
      );
      s.part(24, 0.8, 27, { swing: [0.09, 3.6, 'z'], bob: [0.2, 3] }, (c) => {
        c.paint('wood', '#b3392f').plate(
          [
            [-4, 1.2],
            [-3, -0.4],
            [2.6, -0.4],
            [4.4, 1.4],
          ],
          1.1,
          2.2,
        );
        c.paint('wood', '#7a5a3c').prism(0, 0, 0, 6, 0.14, 0.08, 9);
        c.paint('cloth', '#f5efdf', { sway: 0.4 }).tri([0.2, 8.6, 0], [0.2, 1.6, 0], [4, 1.8, 0.4]);
        c.tri([-0.2, 8, 0], [-0.2, 1.8, 0], [-3.4, 1.8, 0.3]);
      });
    },
  },

  cusco: {
    theme: {
      stone: '#7b7472',
      stone2: '#a59c94',
      paving: '#857d7a',
      roof: '#a57a3e',
      gold: '#ffbf3a',
      banner: '#c2352a',
      emblem: 'sun',
      bloom: '#ff5a7a',
      bloom2: '#ffd03a',
      leaf: '#7fa53a',
      leaf2: '#d9b03a',
      vine: '#ffcf5a',
      vine2: '#7ff0b0',
      facet: '#d08a2a',
      crystal: '#ffc04a',
      wood: '#7a5232',
      post: 'cone',
    },
    build(s, t) {
      // Curved terraces of fitted stone, planted, climbing to the temple.
      const rand = dice(3);
      for (let i = 0; i < 7; i++) {
        const w = 47 - i * 4.8,
          d = 30 - i * 2.9,
          y = i * 4;
        const line = Array.from({ length: 40 }, (_, k) => {
          const a = (k / 40) * TAU;
          return [
            Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * w,
            Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * d,
          ];
        });
        s.paint('stone', i % 2 ? '#8a827e' : '#7d7572');
        line.forEach(([x, z], k) => {
          const [u, v] = line[(k + 1) % 40];
          s.quad([x * 1.03, y, z * 1.03], [u * 1.03, y, v * 1.03], [u, y + 4, v], [x, y + 4, z], {
            shades: [0.7, 0.7, 1, 1],
          });
        });
        s.paint('moss', '#7a9a3c');
        line.forEach(([x, z], k) => {
          const [u, v] = line[(k + 1) % 40];
          s.tri([0, y + 4, 0], [x, y + 4, z], [u, y + 4, v], { n: [0, 1, 0] });
        });
        line.forEach(([x, z], k) => {
          if (Math.abs(x) < 7 && z > 0) return;
          if (k % 2)
            s.tuft(x * 0.94, y + 4, z * 0.94, 1.6, rand() > 0.4 ? '#9ab83a' : '#d9a83a', {
              seed: k + i * 40,
              count: 7,
              wide: 0.1,
            });
          else
            s.blossom(x * 0.95, y + 4.3, z * 0.95, 0.5, rand() > 0.5 ? t.bloom : t.bloom2, {
              seed: k,
              count: 10,
            });
        });
      }
      s.paint('stone', t.stone2);
      for (let i = 0; i < 7; i++) s.stairs(0, i * 4, 31.6 - i * 2.95, 8, 10, 0.4, 0.3);
      s.at(0, 28, -2, {}, () => {
        s.paint('stone', '#8a827e').box(0, 0, 0, 26, 12, 14, { top: 0.93 });
        s.paint('gold', t.gold).box(0, 8.4, 0, 24.9, 1.4, 13.6, { dark: 1 });
        s.at(0, 0, 7, {}, () =>
          row(s, t, 1.4, -0.12, 17, 5, 2.4, 6, { style: 'trapezoid', power: 1.8 }),
        );
        s.gable(0, 12, 0, 26, 14, 9, { color: '#b08a46', edge: t.gold, end: '#8a827e', over: 1.6 });
        s.window(0, 0, 7.02, 4, 8, {
          style: 'trapezoid',
          color: t.glow,
          frame: t.gold,
          bars: 2,
          rows: 4,
          power: 3,
        });
      });
      // The golden sun, its rays turning.
      s.at(0, 56, -4, {}, () => {
        s.at(0, 0, 0, { tilt: Math.PI / 2 }, () =>
          s.paint('gold', t.gold).prism(0, -0.5, 0, 32, 6, 6, 1.4, { smooth: true, dark: 1 }),
        );
        s.paint('rune', '#ffd86a', { glow: 0.85 });
        for (const a of PAIR)
          s.box(a * 2, 0.8, 1, 1.5, 0.7, 0.3).box(a * 1.6, -2.6, 1, 0.8, 0.5, 0.3);
        s.box(0, -1.6, 1, 0.8, 2.6, 0.4).box(0, -3, 1, 3.4, 0.6, 0.3);
        s.part(0, 0, 0, { spin: [0, 0, 0.022] }, (c) => {
          for (let i = 0; i < 24; i++)
            c.at(0, 0, 0, { lean: (i / 24) * TAU }, () =>
              c.paint(i % 2 ? 'gold' : 'rune', i % 2 ? t.gold : '#ffb03a', { glow: 0.8 }).plate(
                [
                  [-0.8, 6.4],
                  [0.8, 6.4],
                  [0, i % 2 ? 11 : 9],
                ],
                0.25,
                0.5,
              ),
            );
        });
        s.light(0, 0, 3, 3, 14);
      });
      s.paint('stone', '#8a827e').box(0, 40, -4, 5, 11, 3, { top: 0.8 });
      each(
        [
          [-38, 14],
          [38, 14],
          [-43, -6],
          [43, -6],
        ],
        ([x, z], i) => {
          s.paint('stone', '#8a827e').box(x, 0, z, 10, 7, 9, { top: 0.93 });
          s.at(x, 0, z + 4.45, {}, () => row(s, t, 1, 0, 6, 3, 1.4, 4, { style: 'trapezoid' }));
          s.gable(x, 7, z, 10, 9, 6, { color: '#b08a46', edge: null, end: '#8a827e', over: 1 });
          s.banner(x, 6.6, z + 5.4, 1.4, 4, ['#c2352a', '#f0b83a', '#3f8a4c', '#3f6fb0'][i], {
            emblem: 'sun',
            gold: t.gold,
          });
        },
      );
    },
  },

  merida: {
    theme: {
      stone: '#9a8f80',
      stone2: '#c9bda5',
      paving: '#968a7d',
      roof: '#7d6f60',
      gold: '#eab548',
      banner: '#1f8a72',
      emblem: 'sun',
      bloom: '#ff4a8a',
      bloom2: '#ffa03a',
      leaf: '#5fa53a',
      leaf2: '#8fc03a',
      vine: '#5ff0d0',
      vine2: '#ffb0e0',
      facet: '#3fa58a',
      crystal: '#3ff0c0',
      post: 'merlon',
    },
    build(s, t) {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const w = 58 - i * 5;
        s.paint('stone', t.stone2).box(0, i * 3.5, -4, w, 3.5, w, { top: 0.965, dark: 0.75 });
        s.at(0, i * 3.5, -4, {}, () =>
          sides(s, w, w, (z, q, wide) => {
            s.paint('stone', '#b3a78f');
            for (let k = 0; k < 8; k++) {
              const x = lerp(-wide * 0.46, wide * 0.46, k / 7);
              if (Math.abs(x) > 6) s.box(x, 0.8, z - 0.3, wide * 0.08, 1.7, 0.5);
            }
          }),
        );
      }
      s.at(0, 0, -4, {}, () =>
        each(FOUR, (turn, q) =>
          s.at(0, 0, 0, { turn }, () => {
            // The stair on each side; a serpent of light runs down the front rail.
            const rise = 31.5,
              run = 21;
            for (let i = 0; i < 26; i++)
              s.paint('stone', '#d8ccb4').box(
                0,
                (i * rise) / 26,
                30.4 - (i * run) / 26 - 1.6,
                9,
                rise / 26 + 0.05,
                3.4,
                { dark: 0.85 },
              );
            for (const a of PAIR) {
              s.paint('stone', t.stone2).tube(
                [
                  [a * 5.2, 0.4, 31],
                  [a * 5.2, rise + 0.6, 9.6],
                ],
                0.75,
                4,
                { smooth: false },
              );
              if (!q) {
                s.paint('rune', '#5ff0d0', { glow: 0.8 }).tube(
                  Array.from({ length: 30 }, (_, k) => {
                    const v = k / 29;
                    return [
                      a * 5.2 + Math.sin(v * 34) * 0.55,
                      lerp(1.6, rise + 1.6, v),
                      lerp(31, 9.8, v),
                    ];
                  }),
                  (v) => 0.42 * (1 - v * 0.5),
                  5,
                );
                s.paint('stone', '#d8ccb4').box(a * 5.2, 0, 32.4, 2.4, 2.4, 3.6, { top: 0.7 });
                s.paint('rune', '#ffb03a', { glow: 0.9 })
                  .box(a * 5.2 + 0.7, 1.5, 33.6, 0.4, 0.4, 0.4)
                  .box(a * 5.2 - 0.7, 1.5, 33.6, 0.4, 0.4, 0.4);
              }
            }
          }),
        ),
      );
      s.at(0, 31.5, -4, {}, () => {
        s.paint('stone', t.stone2).box(0, 0, 0, 14, 8, 14);
        sides(s, 14, 14, (z) => {
          row(s, t, 0.2, z + 0.02, 8, 3, 2.2, 5.6, { style: 'flat', power: 2 });
          s.paint('gold', t.gold).box(0, 6.6, z - 0.1, 14.4, 0.7, 0.4);
        });
        s.paint('stone', t.stone2).box(0, 8, 0, 15.4, 1.4, 15.4).box(0, 9.4, 0, 11, 1.6, 3);
        s.paint('stone', '#b3a78f').merlons(-7, 7, 7, 7, 9.4, { style: 'step', size: 1.3 });
      });
      s.part(0, 49, -4, { spin: [0, 0.045, 0], bob: [1, 9] }, (c) => {
        c.paint('gold', t.gold).tube(around(32, 7, 0), 0.4, 5, { close: true });
        c.paint('rune', '#5ff0d0', { glow: 0.9 });
        c.ring(20, 6, -0.4, (i) =>
          i % 2 ? c.box(0, 0, 0, 0.8, 0.8, 0.8) : c.prism(0, 0, 0, 3, 0.6, 0, 1.2),
        );
        c.tube(around(24, 4.6, 0), 0.18, 4, { close: true });
        c.crystal(0, -3, 0, 1.5, 6, { color: '#3ff0c0', glow: 0.95 });
      });
      // The round observatory.
      s.at(-43, 0, 4, {}, () => {
        s.paint('stone', t.stone2)
          .box(0, 0, 0, 22, 4, 20, { top: 0.94 })
          .lathe(
            0,
            4,
            0,
            [
              [7, 0],
              [6.8, 8],
              [7.6, 9],
              [7.6, 10],
              [5.4, 10],
              [5.2, 14],
            ],
            24,
          );
        s.at(0, 5, 0, {}, () =>
          s.ring(7, 6.95, 0, () =>
            s.window(0, 0, 0, 1.8, 4.8, { style: 'flat', color: t.glow, frame: t.gold }),
          ),
        );
        s.dome(0, 18, 0, 5.2, { color: '#c9bda5', kind: 'plaster', ribs: 10, finial: t.gold });
      });
      s.at(43, 0, 4, {}, () => {
        s.paint('stone', t.stone2).box(0, 0, 0, 20, 5, 18, { top: 0.95 });
        for (let r = 0; r < 3; r++)
          for (let i = 0; i < 6; i++)
            column(
              s,
              lerp(-7.6, 7.6, i / 5),
              5,
              -6 + r * 6,
              0.7,
              7,
              i % 2 ? '#c2503a' : '#d8ccb4',
              t,
            );
        s.paint('stone', t.stone2).box(0, 12, 0, 18, 1.4, 16);
      });
      for (const a of PAIR)
        for (let i = 0; i < 4; i++)
          palm(s, a * (24 + i * 8), 0, 26 - i * 4, 10 + (i % 3) * 2, i * 2 + a + 40);
    },
  },

  paraty: {
    theme: {
      stone: '#d8d2c8',
      stone2: '#f0ebe0',
      paving: '#8f8890',
      roof: '#b3603a',
      gold: '#e6b040',
      banner: '#1f6fae',
      emblem: 'star',
      bloom: '#ff6ad0',
      bloom2: '#ffc03a',
      leaf: '#5fa84a',
      leaf2: '#a0c84a',
      vine: '#ff9ae0',
      vine2: '#8ff0c0',
      facet: '#3f8fd0',
      crystal: '#4fd8ff',
      wood: '#2f6fa8',
      post: 'onion',
    },
    build(s, t) {
      s.paint('stone', '#7f7882').box(0, 0, 0, 74, 2, 40);
      s.at(0, 2, 0, {}, () => {
        // White front with a curling pediment between two bell towers.
        s.paint('plaster', '#f7f3ea').box(0, 0, -6, 26, 20, 28);
        s.at(0, 20, -6, { turn: Math.PI / 2 }, () =>
          s.gable(0, 0, 0, 28, 26, 9, { color: t.roof, edge: null, end: '#f7f3ea' }),
        );
        const curl = [
          [-13, 0],
          [-13, 3],
          [-10.4, 3.6],
          [-8.6, 6.4],
          [-9.2, 8.4],
          [-6, 9.4],
          [-3.6, 12.6],
          [0, 14],
          [3.6, 12.6],
          [6, 9.4],
          [9.2, 8.4],
          [8.6, 6.4],
          [10.4, 3.6],
          [13, 3],
          [13, 0],
        ];
        s.at(0, 20, 8.4, {}, () => {
          s.paint('plaster', '#f7f3ea').plate(curl, 0.8, 1.6);
          s.paint('gold', t.gold).tube(
            curl.map(([x, y]) => [x, y, 0.9]),
            0.26,
            5,
            { smooth: false },
          );
          s.at(0, 6, 0.85, { tilt: Math.PI / 2 }, () =>
            s
              .paint('window', '#7fd0ff', { glow: 0.9 })
              .prism(0, 0, 0, 16, 2.2, 2.2, 0.1, { dark: 1 }),
          );
          s.part(0, 6, 1.1, { spin: [0, 0, 0.03] }, (c) => {
            c.paint('gold', t.gold);
            for (let i = 0; i < 8; i++)
              c.at(0, 0, 0, { lean: (i / 8) * TAU }, () => c.box(0, 0.3, 0, 0.16, 2, 0.1));
          });
          s.paint('gold', t.gold).box(0, 14, 0, 0.4, 4.4, 0.4).box(0, 16.4, 0, 2.2, 0.4, 0.4);
        });
        s.at(0, 0, 8.05, {}, () => {
          s.window(0, 0, 0, 5.4, 9.6, {
            style: 'round',
            color: t.glow,
            frame: t.gold,
            bars: 3,
            rows: 4,
            power: 3,
          });
          for (const a of PAIR)
            s.window(a * 8, 0, 0, 2.8, 6.6, { style: 'round', color: t.glow, frame: t.wood });
          row(s, t, 11.6, 0, 16, 3, 2.8, 5.4, { style: 'round', frame: t.wood });
          for (let i = 0; i < 4; i++)
            s.paint('stone', '#e6b86a').box(lerp(-13, 13, i / 3), 0, 0.2, 1, 20, 0.7);
          s.paint('gold', t.gold).box(0, 19.6, 0.3, 27, 0.8, 1).box(0, 10.4, 0.2, 27, 0.4, 0.8);
        });
        for (const a of PAIR)
          s.at(a * 18, 0, 3, {}, () => {
            s.paint('plaster', '#f7f3ea').box(0, 0, 0, 10, 28, 10);
            sides(s, 10, 10, (z) => {
              s.window(0, 3, z + 0.03, 2.4, 6, { style: 'round', color: t.glow, frame: t.wood });
              s.window(0, 13, z + 0.03, 2.4, 6, { style: 'round', color: t.glow, frame: t.wood });
              s.paint('stone', '#e6b86a')
                .box(-4.7, 0, z - 0.2, 0.9, 28, 0.6)
                .box(4.7, 0, z - 0.2, 0.9, 28, 0.6);
            });
            trim(s, t, 28, 10, 10, 0.8);
            each(
              [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
              ],
              ([p, q]) =>
                s
                  .paint('plaster', '#f7f3ea')
                  .box(p * 3.6, 28.8, q * 3.6, 2, 8, 2)
                  .paint('gold', t.gold)
                  .lathe(
                    p * 4.2,
                    37.6,
                    q * 4.2,
                    [
                      [0.5, 0],
                      [0.7, 0.8],
                      [0.2, 1.6],
                      [0, 3],
                    ],
                    8,
                  ),
            );
            bell(s, 0, 36, 0, 1.8, t, a > 0 ? 0.5 : 0);
            s.light(0, 32, 0, 3, 8);
            s.paint('plaster', '#f7f3ea').box(0, 36.8, 0, 9.6, 1, 9.6);
            s.dome(0, 37.8, 0, 4.2, { style: 'bulb', color: '#2f7fb8', ribs: 8, finial: t.gold });
          });
      });
      // Bright doors on white town houses, palms, and boats rocking on the bay.
      each(
        [
          [-34, 6, '#e0a02a'],
          [-44, -2, '#2f8a5a'],
          [34, 6, '#c2402f'],
          [44, -2, '#2f6fae'],
        ],
        ([x, z, c]) => {
          s.paint('plaster', '#f7f3ea').box(x, 0, z, 9.6, 9, 10);
          s.at(x, 0, z + 5.02, {}, () => {
            row(s, t, 0.2, 0, 6, 3, 1.5, 3.4, { style: 'round', frame: c });
            row(s, t, 4.8, 0, 6, 3, 1.5, 3, { style: 'round', frame: c });
            s.paint('wood', c).box(0, 4.2, 0.5, 9, 0.3, 1.2).box(0, 5.2, 1, 9, 0.12, 0.12);
          });
          s.sweep(x, 9, z, 12, 12, 3, { color: t.roof, edge: c, curl: 0.4, bow: 1, top: 0.1 });
        },
      );
      s.stream(
        [
          [-46, 0.25, 23],
          [0, 0.25, 30],
          [46, 0.25, 23],
        ],
        9,
        { color: '#2fc8ff', glow: 0.45 },
      );
      each(
        [
          [-26, 26, '#e0402f'],
          [-12, 28.4, '#f0b03a'],
          [17, 28, '#2f8a5a'],
          [31, 25.6, '#3f6fd0'],
        ],
        ([x, z, c], i) =>
          s.part(
            x,
            0.7,
            z,
            { swing: [0.08, 3 + i * 0.4, 'z'], bob: [0.18, 2.8 + i * 0.3], phase: i * 0.21 },
            (b) => {
              b.paint('wood', c).plate(
                [
                  [-4, 1.4],
                  [-3, -0.4],
                  [3, -0.4],
                  [4.4, 1.7],
                ],
                1,
                2,
              );
              b.paint('wood', '#f3efe4')
                .box(-0.6, 0.6, 0, 3, 1.8, 1.6)
                .paint('wood', c)
                .box(-0.6, 2.4, 0, 3.6, 0.2, 2);
              b.paint('wood', '#8a6a48').prism(2, 0.6, 0, 5, 0.1, 0.06, 6);
              b.lantern(2, 6, 0, 0.5, { gold: t.gold });
            },
          ),
      );
      for (const a of PAIR)
        for (let i = 0; i < 3; i++)
          palm(s, a * (26 + i * 9), 0, 16 - i * 12, 14 + i, i * 5 + a + 50);
    },
  },

  auckland: {
    theme: {
      stone: '#4a5a5c',
      stone2: '#8a9a98',
      paving: '#6f7d7c',
      roof: '#6d2f28',
      gold: '#d9a548',
      banner: '#a3282a',
      emblem: 'leaf',
      bloom: '#ff4a4a',
      bloom2: '#ffe08a',
      leaf: '#4f9a4a',
      leaf2: '#d9402f',
      vine: '#6affc8',
      vine2: '#ffe27a',
      facet: '#3f9a8a',
      crystal: '#4affc0',
      wood: '#8a2f26',
      post: 'timber',
    },
    scale: 0.94,
    build(s, t) {
      const koru = (x, y, z, r, flip, glow = 0.6) =>
        s.at(x, y, z, {}, () =>
          s.paint('rune', '#6affc8', { glow }).tube(
            Array.from({ length: 22 }, (_, i) => {
              const v = i / 21,
                a = v * 9.6,
                k = r * (1 - v * 0.86);
              return [flip * (Math.sin(a) * k), Math.cos(a) * k, 0];
            }),
            (v) => r * 0.11 * (1 - v * 0.4),
            5,
          ),
        );
      // A long gabled hall with a deep porch, carved barge boards and patterned panels.
      s.paint('stone', t.stone).box(0, 0, 0, 44, 1.6, 40);
      s.at(0, 1.6, 0, {}, () => {
        s.paint('wood', '#7a2f26').box(0, 0, -4, 30, 8, 26);
        s.at(0, 8, 0, { turn: Math.PI / 2 }, () =>
          s.gable(0, 0, 0, 36, 30, 15, { color: t.roof, edge: t.gold, end: null, over: 2 }),
        );
        s.at(0, 0, 9, {}, () => {
          s.paint('wood', '#8a3a2c').plate(
            [
              [-15, 0],
              [-15, 8],
              [0, 23],
              [15, 8],
              [15, 0],
            ],
            0,
            0.6,
          );
          for (let i = 0; i < 9; i++) {
            const x = lerp(-13, 13, i / 8);
            if (Math.abs(x) < 2) continue;
            s.paint('cloth', i % 2 ? '#f3ead8' : '#2a2226', { sway: 0 }).box(
              x,
              0.6,
              0.1,
              1.9,
              6.6,
              0.3,
            );
            for (let k = 0; k < 4; k++)
              s.paint('cloth', i % 2 ? '#a3282a' : '#e0b04a', { sway: 0 }).at(
                x,
                1.2 + k * 1.5,
                0.3,
                {},
                () =>
                  s.plate(
                    [
                      [-0.8, 0],
                      [0, 0.7],
                      [0.8, 0],
                      [0, 1.2],
                    ],
                    0.1,
                    0.1,
                  ),
              );
          }
          s.window(0, 0, 0.3, 3.4, 7.4, {
            style: 'flat',
            color: t.glow,
            frame: t.gold,
            bars: 2,
            rows: 4,
            power: 3,
          });
          s.window(-6.5, 9, 0.2, 2.4, 3, { style: 'flat', color: t.glow, frame: t.gold });
          s.window(6.5, 9, 0.2, 2.4, 3, { style: 'flat', color: t.glow, frame: t.gold });
        });
        s.at(0, 0, 18, {}, () => {
          for (const a of PAIR) {
            s.paint('wood', '#9a3527').at(a * 8.6, 15.4, 0, { lean: a * 0.785 }, () =>
              s.box(0, -11.6, 0, 1.8, 23.4, 1),
            );
            for (let i = 0; i < 4; i++) koru(a * (3.6 + i * 3.8), 20.4 - i * 3.8, 0.7, 1.1, a);
            s.paint('wood', '#9a3527').box(a * 15.6, 0, 0, 2, 9.6, 1.4);
            koru(a * 15.6, 6, 0.9, 0.9, a);
          }
          s.paint('wood', '#9a3527').lathe(
            0,
            23,
            0,
            [
              [1.2, 0],
              [1.4, 1.6],
              [0.8, 2.8],
              [1, 4],
              [0.5, 5.4],
              [0, 7],
            ],
            10,
          );
          s.paint('rune', '#6affc8', { glow: 0.95 })
            .box(0.45, 26.4, 0.8, 0.3, 0.3, 0.2)
            .box(-0.45, 26.4, 0.8, 0.3, 0.3, 0.2);
        });
      });
      // The slim tower, its lookout turning slowly.
      s.at(0, 0, -30, {}, () => {
        s.paint('stone', '#b3bcc0').lathe(
          0,
          0,
          0,
          [
            [9, 0],
            [4.4, 7],
            [3.2, 16],
            [2.7, 62],
            [3, 64],
          ],
          22,
        );
        s.ring(8, 5.2, 0, () =>
          s
            .paint('stone', '#9aa5aa')
            .at(0, 0, 0, { tilt: -0.24 }, () => s.box(0, 0, 0, 0.9, 15, 0.9)),
        );
        each([18, 28, 38, 48, 58], (y) =>
          s.paint('rune', '#6affc8', { glow: 0.8 }).lathe(
            0,
            y,
            0,
            [
              [3.2, 0],
              [3.2, 0.5],
            ],
            22,
          ),
        );
        s.paint('metal', '#8f9aa5').lathe(
          0,
          62,
          0,
          [
            [3, 0],
            [7.4, 3.4],
            [7.8, 4.4],
          ],
          28,
        );
        s.part(0, 66.4, 0, { spin: [0, 0.025, 0] }, (c) => {
          c.ring(18, 7.4, 0, (i) =>
            c
              .paint('window', i % 3 ? t.glow : '#7fe0ff', { glow: 0.95 })
              .box(0, 0, 0, 2.2, 2.6, 0.3, { dark: 1 }),
          );
          c.paint('metal', '#c9d2da').lathe(
            0,
            2.6,
            0,
            [
              [8.2, 0],
              [8.4, 0.5],
              [6, 2.4],
              [5.4, 3],
            ],
            28,
          );
          c.paint('window', t.glow, { glow: 0.9 }).lathe(
            0,
            5.6,
            0,
            [
              [5, 0],
              [5, 1.8],
            ],
            24,
          );
          c.paint('metal', '#c9d2da').lathe(
            0,
            7.4,
            0,
            [
              [5.6, 0],
              [2.2, 3],
              [1.6, 6],
            ],
            24,
          );
        });
        s.paint('metal', '#dfe5ea')
          .prism(0, 79, 0, 8, 1.2, 0.4, 14, { smooth: true })
          .prism(0, 93, 0, 6, 0.3, 0, 12);
        s.paint('rune', '#ff5a4a', { glow: 1 }).lathe(
          0,
          92.6,
          0,
          [
            [0.5, 0],
            [0.7, 0.5],
            [0, 1.2],
          ],
          8,
        );
      });
      for (const a of PAIR) {
        s.at(a * 32, 0, 6, {}, () => {
          s.paint('wood', '#8a3a2c');
          for (let i = 0; i < 9; i++)
            s.at(-9 + i * 2.2, 0, 0, {}, () => {
              s.box(0, 0, 0, 1, 7 + (i % 3), 0.8, { top: 0.6 });
            });
          s.box(0, 4, -0.5, 20, 0.6, 0.4);
        });
        for (let i = 0; i < 5; i++)
          s.tuft(a * (24 + i * 5), 0, 17 - i * 2, 4, '#4f9a4a', {
            seed: i + a * 7,
            count: 11,
            wide: 0.09,
          });
      }
    },
  },

  bergen: {
    theme: {
      stone: '#3f3436',
      stone2: '#6d5f60',
      paving: '#6f6a72',
      roof: '#2f2a2e',
      gold: '#dba23e',
      banner: '#8a2030',
      emblem: 'diamond',
      bloom: '#8fa8ff',
      bloom2: '#ffb0d0',
      leaf: '#3f8060',
      leaf2: '#d98a3a',
      vine: '#8ff0ff',
      vine2: '#b0a0ff',
      facet: '#4f6fb0',
      crystal: '#7fd8ff',
      wood: '#5a3626',
      post: 'timber',
    },
    build(s, t) {
      let y = 0;
      s.paint('stone', '#6a6670').box(0, 0, 0, 44, 2, 38);
      y = 2;
      const dragon = (x, h, z, a, size) =>
        s.at(x, h, z, { turn: a > 0 ? 0 : Math.PI }, () => {
          s.paint('wood', '#8a5a32').tube(
            [
              [0, 0, 0],
              [size, size * 0.5, 0],
              [size * 1.7, size * 1.5, 0],
              [size * 2.1, size * 2.4, 0],
              [size * 2.9, size * 2.5, 0],
            ],
            (v) => size * (0.26 - v * 0.1),
            6,
          );
          s.paint('gold', t.gold)
            .tube(
              [
                [size * 2.1, size * 2.5, 0],
                [size * 1.7, size * 3.1, 0],
              ],
              size * 0.07,
              4,
            )
            .tube(
              [
                [size * 2.9, size * 2.4, 0],
                [size * 3.4, size * 2.1, 0],
              ],
              size * 0.07,
              4,
            );
        });
      // Roof upon steep roof, shingled like scales, gables crowned with dragons.
      each(
        [
          [34, 30, 6, 6, 8],
          [25, 22, 6, 7, 7],
          [16, 15, 7, 12, 6],
          [8.4, 8.4, 6, 8, 4],
        ],
        ([w, d, h, r, n], i) => {
          s.paint('wood', i % 2 ? '#5a3626' : '#4d2e22').box(0, y, 0, w, h, d);
          sides(s, w, d, (z, k, wide) => {
            row(
              s,
              t,
              y + 0.8,
              z + 0.03,
              wide * 0.72,
              Math.max(2, n - i * 2),
              wide * 0.055 + 0.6,
              h * 0.62,
              { style: 'round' },
            );
            s.paint('wood', '#7a4a30');
            for (let q = 0; q <= n; q++)
              s.prism(lerp(-wide / 2, wide / 2, q / n), y, z + 0.1, 8, 0.34, 0.3, h);
          });
          if (i < 2) {
            s.sweep(0, y + h, 0, w + 4.6, d + 4.6, r, {
              color: '#3d3034',
              edge: t.gold,
              curl: 0,
              bow: 1,
              top: 0.66,
            });
            y += h + r * 0.62;
          } else {
            s.at(0, y + h, 0, {}, () => {
              s.gable(0, 0, 0, w + 1, d, r, {
                color: '#3d3034',
                edge: t.gold,
                end: '#4d2e22',
                over: 1.2,
              });
              for (const a of PAIR) dragon(a * (w / 2 + 1), r - 0.4, 0, a, i === 2 ? 1.9 : 1.2);
              if (i === 2)
                s.at(0, 0, 0, { turn: Math.PI / 2 }, () => {
                  s.gable(0, 0, 0, d + 1, w, r * 0.86, {
                    color: '#3d3034',
                    edge: t.gold,
                    end: '#4d2e22',
                    over: 1.2,
                  });
                  for (const a of PAIR) dragon(a * (d / 2 + 1), r * 0.82, 0, a, 1.5);
                });
            });
            y += h + r * (i === 2 ? 0.66 : 0.9);
          }
        },
      );
      s.paint('roof', '#3d3034').prism(0, y - 1, 0, 8, 2.6, 0, 13);
      s.part(0, y + 12.6, 0, { spin: [0, 0.045, 0] }, (c) =>
        c
          .paint('gold', t.gold)
          .box(0, -1, 0, 0.2, 4, 0.2)
          .at(0, 2, 0, {}, () =>
            c.plate(
              [
                [-2.6, 0],
                [0, 0.4],
                [2, 1.3],
                [2.8, 0.7],
                [1.6, 0],
                [2.4, -0.9],
                [0, -0.5],
              ],
              0.08,
              0.16,
            ),
          ),
      );
      s.at(0, 2, 18.6, {}, () => {
        s.paint('wood', '#5a3626').box(0, 0, 0, 10, 8, 6);
        s.window(0, 0, 3.05, 5, 7, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 2,
          rows: 3,
          power: 3,
        });
        s.at(0, 8, 0, { turn: Math.PI / 2 }, () => {
          s.gable(0, 0, 0, 7, 10, 8, { color: '#3d3034', edge: t.gold, end: '#4d2e22', over: 1 });
        });
      });
      // Coloured wharf houses shoulder to shoulder.
      for (const a of PAIR)
        each(['#b3382c', '#e0a43a', '#f0e9da', '#a54a2c', '#3f6f7a'], (c, i) => {
          const x = a * (27 + i * 5.6),
            h = 10 + (i % 3) * 1.4;
          s.paint('wood', c).box(x, 0, 6, 5.4, h, 14);
          s.at(x, 0, 13.02, {}, () =>
            each([1, 5], (v) => row(s, t, v, 0, 2.4, 2, 1.1, 2.6, { style: 'flat' })),
          );
          s.at(x, h, 6, { turn: Math.PI / 2 }, () =>
            s.gable(0, 0, 0, 14, 5.4, 5, { color: '#4a3236', edge: null, end: c, over: 0.4 }),
          );
        });
      s.part(0, y + 4, 0, { spin: [0, -0.02, 0] }, (c) => {
        // Northern lights round the spire.
        each(['#6affc0', '#7fb0ff', '#c08aff'], (color, i) =>
          c.paint('holo', color, { glow: 0.16 }).lathe(
            0,
            i * 3,
            0,
            Array.from({ length: 4 }, (_, k) => [17 + i * 5 + k * 1.2, k * 4]),
            36,
            { ribs: 5 + i, depth: 0.3 },
          ),
        );
      });
    },
  },

  fitzroy: {
    theme: {
      stone: '#a89a88',
      stone2: '#d9cbb3',
      paving: '#77727a',
      roof: '#6a7078',
      gold: '#dcae52',
      banner: '#2f3f7a',
      emblem: 'star',
      bloom: '#c78aff',
      bloom2: '#ffd0e0',
      leaf: '#5f8f44',
      leaf2: '#d9a43a',
      vine: '#b8a0ff',
      vine2: '#ffe08a',
      facet: '#6f6fc0',
      crystal: '#9f9aff',
      wood: '#3f4a5a',
      post: 'deco',
    },
    build(s, t) {
      const lace = (x, y, z, w, n, h) =>
        s.at(x, y, z, {}, () => {
          // Two decks of cast-iron lace on slim posts.
          s.paint('metal', '#f3eee4');
          for (let i = 0; i <= n; i++) s.box(lerp(-w / 2, w / 2, i / n), 0, 0, 0.24, h * 2, 0.24);
          for (const f of [0, 1])
            for (let i = 0; i < n; i++) {
              const u = lerp(-w / 2, w / 2, (i + 0.5) / n),
                k = w / n;
              s.tube(
                Array.from({ length: 9 }, (_, q) => [
                  u + Math.cos((q / 8) * Math.PI) * k * 0.46,
                  h * (f + 0.98) -
                    Math.sin((q / 8) * Math.PI) * -0.02 -
                    (1 - Math.sin((q / 8) * Math.PI)) * 1.3,
                  0,
                ]),
                0.07,
                3,
              );
              for (let q = 0; q < 3; q++)
                s.tube(
                  Array.from({ length: 7 }, (_, m) => [
                    u + (q - 1) * k * 0.3 + Math.sin((m / 6) * TAU) * 0.3,
                    h * f + 0.6 + Math.cos((m / 6) * TAU) * 0.4,
                    0,
                  ]),
                  0.045,
                  3,
                );
              s.box(u, h * f + 1.1, 0, k, 0.12, 0.12).box(u, h * f + 0.08, 0, k, 0.12, 0.12);
            }
          s.paint('roof', t.roof).quad(
            [-w / 2 - 0.5, h * 2, 0.4],
            [w / 2 + 0.5, h * 2, 0.4],
            [w / 2 + 0.5, h * 2 + 1.2, -3.4],
            [-w / 2 - 0.5, h * 2 + 1.2, -3.4],
          );
        });
      s.paint('stone', t.stone2).box(0, 0, 0, 84, 13, 20).box(0, 0, 0, 24, 18, 40);
      trim(s, t, 13, 84, 20, 0.7);
      s.at(0, 0, 10, {}, () => {
        for (const a of PAIR)
          s.at(a * 27, 0, 0, {}, () => {
            row(s, t, 1, 0.03, 24, 7, 2.2, 4.4, { style: 'round' });
            row(s, t, 7.2, 0.03, 24, 7, 2.2, 4, { style: 'round' });
          });
      });
      for (const a of PAIR) lace(a * 27, 0, 13.4, 28, 9, 6);
      for (const a of PAIR) s.gable(a * 27, 13.6, 0, 30, 20, 6, { color: t.roof, edge: t.gold });
      s.at(0, 0, 20, {}, () => {
        s.paint('stone', '#e6d9c2').plate(
          [
            [-12, 0],
            [-12, 18],
            [-9, 22],
            [0, 25],
            [9, 22],
            [12, 18],
            [12, 0],
            ...archLine(14, 17, 'round', 9).reverse(),
          ],
          1.4,
          3,
        );
        s.window(0, 0, -0.6, 13, 16.4, {
          style: 'round',
          color: t.glow,
          frame: t.gold,
          bars: 5,
          rows: 4,
          power: 3,
        });
        s.paint('gold', t.gold).tube(
          archLine(14, 17, 'round', 9).map(([x, y]) => [x, y, 1.5]),
          0.3,
          5,
        );
        for (const a of PAIR) {
          s.paint('stone', '#e6d9c2').box(a * 13.4, 0, 0, 5, 25, 5);
          s.dome(a * 13.4, 25, 0, 2.6, { color: '#6d7f6a', ribs: 8, finial: t.gold });
          s.window(a * 13.4, 3, 2.55, 1.8, 6, { style: 'round', color: t.glow, frame: t.gold });
          s.window(a * 13.4, 13, 2.55, 1.8, 6, { style: 'round', color: t.glow, frame: t.gold });
        }
      });
      // The great drum and dome with its lantern and flag.
      s.paint('stone', t.stone2).box(0, 18, 0, 25, 6, 25).prism(0, 24, 0, 8, 13, 12.4, 10);
      s.at(0, 25, 0, {}, () =>
        s.ring(8, 11.8, 0, () => {
          s.window(0, 0, 0, 5.4, 7.6, {
            style: 'round',
            color: t.glow,
            frame: t.gold,
            bars: 3,
            rows: 2,
          });
        }),
      );
      s.paint('gold', t.gold).prism(0, 34, 0, 8, 13.4, 13.4, 0.8);
      s.dome(0, 34.8, 0, 11.6, { style: 'tall', color: '#7a8590', ribs: 8, finial: null, n: 32 });
      s.paint('stone', t.stone2).prism(0, 51, 0, 8, 2.6, 2.4, 5);
      s.at(0, 51.4, 0, {}, () =>
        s.ring(8, 2.42, 0, () =>
          s.paint('window', t.glow, { glow: 1 }).box(0, 0, 0, 1.1, 3.6, 0.1, { dark: 1 }),
        ),
      );
      s.light(0, 54, 0, 2, 8);
      s.dome(0, 56, 0, 2.7, { style: 'tall', color: t.gold, kind: 'gold', ribs: 8, finial: null });
      flag(s, 0, 60, 0, 7, 10, '#2f3f9a');
      // Tram-bell lanterns running on a looped wire of light.
      s.part(0, 30, 0, { spin: [0, 0.03, 0] }, (c) => {
        c.paint('holo', '#b8a0ff', { glow: 0.5 }).tube(around(40, 20, 0), 0.12, 4, { close: true });
        c.ring(8, 20, -0.9, () => c.lantern(0, 0, 0, 1, { gold: t.gold, color: '#c9b0ff' }));
      });
    },
  },

  brunswick: {
    theme: {
      stone: '#7d3a2c',
      stone2: '#a5543c',
      paving: '#6d5f62',
      roof: '#3f3a42',
      gold: '#d9963a',
      banner: '#2f5f6a',
      emblem: 'diamond',
      bloom: '#ff8a5a',
      bloom2: '#ffd06a',
      leaf: '#7f9a3f',
      leaf2: '#c9602e',
      vine: '#ffb06a',
      vine2: '#8fe0c0',
      facet: '#b3502f',
      crystal: '#ff9a4a',
      post: 'chimney',
    },
    build(s, t) {
      // The long oval kiln with fire in every arch.
      const kiln = 26;
      s.at(0, 0, 6, {}, () => {
        const line = Array.from({ length: 44 }, (_, i) => {
          const a = (i / 44) * TAU,
            x = Math.sin(a),
            z = Math.cos(a);
          return [Math.sign(x) * Math.min(1, Math.abs(x) * 1.5) * kiln + x * 8, z * 13];
        });
        line.forEach(([x, z], i) => {
          const [u, v] = line[(i + 1) % 44];
          s.paint('stone', t.stone2).quad(
            [x * 1.04, 0, z * 1.08],
            [u * 1.04, 0, v * 1.08],
            [u, 9, v],
            [x, 9, z],
            { shades: [0.7, 0.7, 1, 1] },
          );
          s.paint('stone', '#6a3026').tri([0, 9, 0], [x, 9, z], [u, 9, v], { n: [0, 1, 0] });
          s.paint('gold', t.gold).tube(
            [
              [x, 9.1, z],
              [u, 9.1, v],
            ],
            0.24,
            4,
          );
        });
        for (let i = 0; i < 8; i++)
          s.window(lerp(-23, 23, i / 7), 0, 14.02, 4.2, 6.4, {
            style: 'round',
            color: '#ff7a2a',
            frame: '#3a2a2a',
            bars: 0,
            rows: 3,
            power: 2.6,
          });
        s.paint('metal', '#4a4550');
        for (let i = 0; i < 9; i++)
          for (const e of [-10, 10]) s.box(lerp(-26, 26, i / 8), 9, e, 0.7, 7, 0.7);
        s.gable(0, 16, 0, 60, 26, 7, { color: t.roof, edge: t.gold, over: 2 });
      });
      // Three tall chimneys, banded and smoking.
      each(
        [
          [-24, -14, 58],
          [0, -18, 70],
          [24, -14, 58],
        ],
        ([x, z, h], k) => {
          s.paint('stone', t.stone).box(x, 0, z, 9, 8, 9);
          s.paint('stone', t.stone2).prism(x, 8, z, 8, 3.8, 2.3, h - 8);
          each([0.35, 0.6, 0.82], (v) =>
            s
              .paint('gold', t.gold)
              .prism(x, h * v, z, 8, lerp(3.8, 2.3, v) * 1.09, lerp(3.8, 2.3, v) * 1.08, 0.7, {
                dark: 1,
              }),
          );
          s.paint('stone', '#5d2a22').lathe(
            x,
            h - 1,
            z,
            [
              [2.3, 0],
              [3.3, 1.6],
              [3.3, 2.6],
              [2.8, 3],
            ],
            8,
            { smooth: false },
          );
          s.paint('rune', '#ff7a2a', { glow: 0.8 }).prism(x, h + 1.6, z, 8, 2.4, 2.4, 0.2);
          for (let i = 0; i < 4; i++)
            s.window(x, 14 + i * ((h - 22) / 4), z + lerp(3.6, 2.6, i / 4) + 0.02, 1, 3.4, {
              style: 'round',
              color: t.glow,
              frame: t.gold,
              bars: 0,
            });
          smoke(s, x, h + 3, z, 1.8, k + 3);
        },
      );
      // Saw-toothed sheds with glowing north lights.
      for (const a of PAIR)
        s.at(a * 45, 0, 0, {}, () => {
          s.paint('stone', t.stone2).box(0, 0, 0, 18, 8, 32);
          s.at(0, 0, 16, {}, () => row(s, t, 1, 0.03, 12, 4, 2.2, 5, { style: 'round' }));
          for (let i = 0; i < 4; i++) {
            const z = -12 + i * 8;
            s.paint('roof', t.roof).quad(
              [-9.4, 8, z - 4],
              [9.4, 8, z - 4],
              [9.4, 13, z + 3.6],
              [-9.4, 13, z + 3.6],
            );
            s.paint('window', t.glow, { glow: 0.85 }).quad(
              [-9, 8.4, z + 4],
              [9, 8.4, z + 4],
              [9, 12.8, z + 3.7],
              [-9, 12.8, z + 3.7],
              { n: [0, 0, 1] },
            );
            s.paint('metal', '#3a353f');
            for (let k = 0; k < 7; k++) s.box(lerp(-9, 9, k / 6), 8.2, z + 4, 0.2, 4.8, 0.2);
            s.light(0, 11, z + 6, 2, 9);
          }
        });
      // Cogs turning on the front, and wagons of new bricks rolling by.
      each(
        [
          [0, 23, 21, 5.4, 0.04],
          [7.6, 19, 21.2, 3.2, -0.068],
          [-7, 18.6, 21.2, 2.8, -0.078],
        ],
        ([x, y, z, r, spin]) =>
          s.part(x, y, z, { spin: [0, 0, spin] }, (c) => {
            const n = Math.round(r * 5);
            c.paint('gold', t.gold).plate(
              Array.from({ length: n * 4 }, (_, i) => [
                Math.sin((i / (n * 4)) * TAU) * r * (i % 4 < 2 ? 1 : 0.84),
                Math.cos((i / (n * 4)) * TAU) * r * (i % 4 < 2 ? 1 : 0.84),
              ]),
              0.5,
              1,
              {
                holes: [
                  Array.from({ length: 16 }, (_, i) => [
                    Math.sin((-i / 16) * TAU) * r * 0.6,
                    Math.cos((-i / 16) * TAU) * r * 0.6,
                  ]),
                ],
              },
            );
            for (let i = 0; i < 5; i++)
              c.at(0, 0, 0, { lean: (i / 5) * TAU }, () => c.box(0, 0, 0, r * 0.12, r * 0.7, 0.5));
          }),
      );
      s.paint('metal', '#5a5560').box(0, 0.05, 25, 72, 0.16, 0.3).box(0, 0.05, 27, 72, 0.16, 0.3);
      for (let i = 0; i < 4; i++)
        s.part(0, 0.4, 26, { slide: [30, 26, 'x'], phase: i / 4 }, (c) => {
          c.paint('metal', '#3a353f').box(0, 0, 0, 4.4, 0.5, 2.6);
          c.paint('stone', '#c2583a').box(0, 0.5, 0, 3.8, 1.7, 2.2);
        });
    },
  },

  footscray: {
    theme: {
      stone: '#7a7f8a',
      stone2: '#b3b6b8',
      paving: '#6a6d76',
      roof: '#4a5260',
      gold: '#f0a030',
      banner: '#d0502a',
      emblem: 'diamond',
      bloom: '#ff7a4a',
      bloom2: '#5ac8ff',
      leaf: '#6f9a4a',
      leaf2: '#e0a03a',
      vine: '#5ad8ff',
      vine2: '#ffc05a',
      facet: '#3f8fb0',
      crystal: '#4ac8ff',
      wood: '#8a6a4a',
      post: 'chimney',
    },
    build(s, t) {
      // Painted grain silos.
      const art = ['#e0502f', '#f0b03a', '#2f9ab0', '#7a4aa8', '#3fa06a', '#e86aa0'];
      for (let i = 0; i < 6; i++) {
        const x = lerp(-20, 20, i / 5);
        for (const z of [-4, -12])
          s.paint('stone', t.stone2).prism(x, 0, z, 22, 4.1, 4.1, 38, { smooth: true });
        s.at(x, 0, -4, {}, () => {
          // A river winding across all the silos.
          for (let k = 0; k < 11; k++) {
            const a = lerp(-1.1, 1.1, k / 10),
              b = lerp(-1.1, 1.1, (k + 1) / 10),
              w = (q) => 17 + Math.sin((i + q) * 1.6) * 7,
              at = (q, y) => [Math.sin(q) * 4.16, y, Math.cos(q) * 4.16];
            each(
              [
                [0, art[i]],
                [5, art[(i + 2) % 6]],
                [10, art[(i + 4) % 6]],
              ],
              ([d, c], m) =>
                s
                  .paint('plaster', c)
                  .quad(
                    at(a, w(a / 2.2) + d),
                    at(b, w(b / 2.2) + d),
                    at(b, w(b / 2.2) + d + 4.2),
                    at(a, w(a / 2.2) + d + 4.2),
                  ),
            );
          }
          s.paint('rune', '#5ad8ff', { glow: 0.7 }).tube(
            Array.from({ length: 12 }, (_, k) => {
              const a = lerp(-1.2, 1.2, k / 11);
              return [
                Math.sin(a) * 4.3,
                15.6 + Math.sin((i + a / 2.2) * 1.6) * 7,
                Math.cos(a) * 4.3,
              ];
            }),
            0.16,
            4,
          );
        });
      }
      s.paint('stone', t.stone2).box(0, 38, -8, 50, 7, 16);
      s.at(0, 38, 0, {}, () => row(s, t, 1.4, 0.03, 44, 13, 2.2, 4, { style: 'flat' }));
      s.box(18, 45, -8, 10, 9, 12);
      s.at(18, 45, -2, {}, () => row(s, t, 2, 0.03, 6, 3, 1.8, 5, { style: 'flat' }));
      s.at(0, 0, 3, {}, () => {
        s.paint('stone', t.stone).box(0, 0, 0, 16, 11, 8);
        s.window(0, 0, 4.03, 7, 8.4, {
          style: 'flat',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        s.paint('roof', t.roof).box(0, 11, 0, 18, 1, 10);
      });
      // Two port cranes, their trolleys running out and back with a container.
      for (const a of PAIR)
        s.at(a * 40, 0, 2, {}, () => {
          const c = a > 0 ? '#e0402f' : '#f0a030';
          s.paint('metal', c);
          for (const x of [-5, 5]) for (const z of [-6, 6]) s.box(x, 0, z, 1.4, 32, 1.4);
          for (const y of [10, 32])
            s.box(0, y, -6, 12, 1.2, 1.2)
              .box(0, y, 6, 12, 1.2, 1.2)
              .box(-5, y, 0, 1.2, 1.2, 13)
              .box(5, y, 0, 1.2, 1.2, 13);
          for (const z of [-6, 6])
            s.tube(
              [
                [-5, 11, z],
                [5, 32, z],
              ],
              0.3,
              4,
            ).tube(
              [
                [5, 11, z],
                [-5, 32, z],
              ],
              0.3,
              4,
            );
          s.box(0, 34, 6, 3, 1.4, 48).box(0, 33, -2, 5, 5, 6);
          s.box(0, 34, 0, 1.4, 18, 1.4);
          s.tube(
            [
              [0, 51.6, 0],
              [0, 35.4, 28],
            ],
            0.24,
            4,
          )
            .tube(
              [
                [0, 51.6, 0],
                [0, 35.4, 14],
              ],
              0.24,
              4,
            )
            .tube(
              [
                [0, 51.6, 0],
                [0, 35.4, -16],
              ],
              0.24,
              4,
            );
          s.paint('window', t.glow, { glow: 0.9 }).box(0, 34.6, 1.05, 4.4, 2.6, 0.1);
          s.part(0, 33.4, 14, { slide: [11, 17, 'z'], phase: a > 0 ? 0.5 : 0 }, (k) => {
            k.paint('metal', '#3a3f4a')
              .box(0, 0, 0, 3.6, 1, 3)
              .box(-1, -14, 0, 0.12, 14, 0.12)
              .box(1, -14, 0, 0.12, 14, 0.12);
            k.paint('metal', a > 0 ? '#2f7fae' : '#3f9a5f').box(0, -17.2, 0, 3.6, 3.4, 9);
          });
          s.paint('rune', '#ff4a3a', { glow: 1 }).lathe(
            0,
            52,
            0,
            [
              [0.5, 0],
              [0.6, 0.5],
              [0, 1.1],
            ],
            8,
          );
        });
      // Stacked containers and the river itself.
      const rand = dice(6);
      for (const a of PAIR)
        for (let i = 0; i < 9; i++)
          s.paint('metal', art[Math.floor(rand() * 6)]).box(
            a * (24 + (i % 3) * 3.9),
            Math.floor(i / 3) * 3.3,
            14 - (i % 2) * 0.6,
            3.6,
            3.2,
            9,
          );
      s.stream(
        [
          [-52, 0.3, 27],
          [0, 0.3, 30],
          [52, 0.3, 27],
        ],
        9,
        { color: '#3fb0ff', glow: 0.45 },
      );
    },
  },

  richmond: {
    theme: {
      stone: '#39404f',
      stone2: '#6f7b8f',
      paving: '#5a6070',
      roof: '#2a303d',
      gold: '#c9d6e6',
      banner: '#c2a02a',
      emblem: 'diamond',
      bloom: '#5fe0ff',
      bloom2: '#ff8af0',
      leaf: '#6fae5a',
      leaf2: '#3fa08a',
      vine: '#5fe8ff',
      vine2: '#ff9af0',
      facet: '#4fa0ff',
      crystal: '#5fd8ff',
      post: 'deco',
    },
    scale: 0.92,
    build(s, t) {
      const n = 30,
        w = (i) => 21 - 7.5 * Math.sin((i / n) * Math.PI * 0.92),
        turn = (i) => (i / n) * 2.1;
      for (let i = 0; i < n; i++) {
        const y = 6 + i * 2.7,
          corner = (k, q, v) => {
            const a = turn(k) + ((q + 0.5) * Math.PI) / 2,
              r = (w(k) / 2) * 1.414;
            return [Math.sin(a) * r, v, Math.cos(a) * r - 4];
          };
        for (let q = 0; q < 4; q++) {
          s.paint('crystal', i % 5 === 4 ? '#8fe8ff' : t.facet, {
            glow: 0.2 + 0.18 * ((i * 7 + q * 3) % 5 === 0),
            phase: ((i * 3 + q) % 10) / 10,
          }).quad(
            corner(i, q, y),
            corner(i, q + 1, y),
            corner(i + 1, q + 1, y + 2.5),
            corner(i + 1, q, y + 2.5),
          );
          s.paint('metal', '#dfe8f5').tube([corner(i, q, y), corner(i, q + 1, y)], 0.17, 3);
          if ((i * 5 + q * 7) % 3 === 0) {
            const a = corner(i, q, y + 0.5),
              b = corner(i, q + 1, y + 0.5),
              at = (u, h) => [
                lerp(a[0], b[0], u) * 1.012,
                y + h,
                (lerp(a[2], b[2], u) + 4) * 1.012 - 4,
              ];
            const u = 0.12 + ((i * 11 + q * 5) % 7) / 10;
            s.paint('window', i % 2 ? '#ffd9a0' : '#a8ecff', { glow: 0.85 }).quad(
              at(u, 0.5),
              at(u + 0.2, 0.5),
              at(u + 0.2, 2.1),
              at(u, 2.1),
            );
          }
        }
        s.paint('rune', '#5fe8ff', { glow: 0.75, phase: i / n })
          .tube([corner(i, 0, y), corner(i + 1, 0, y + 2.7)], 0.3, 4)
          .tube([corner(i, 2, y), corner(i + 1, 2, y + 2.7)], 0.3, 4);
      }
      const top = 6 + n * 2.7;
      s.at(0, top, -4, { turn: turn(n) }, () => {
        s.paint('metal', '#c9d6e6').box(0, 0, 0, w(n), 1, w(n));
        s.leaves(0, 2, 0, w(n) * 0.36, 90, '#5fae5a', { seed: 5, size: 1.2, flat: 0.4 });
        s.paint('metal', '#dfe8f5').prism(0, 1, 0, 6, 0.7, 0.1, 18);
      });
      each(
        [
          [13, 0.06],
          [16.5, -0.04],
        ],
        ([r, spin], i) =>
          s.part(0, 34 + i * 24, -4, { spin: [0, spin, 0], bob: [1.4, 9 + i] }, (c) => {
            c.paint('rune', i ? '#ff9af0' : '#5fe8ff', { glow: 0.85 });
            for (let k = 0; k < 3; k++)
              c.tube(
                Array.from({ length: 14 }, (_, q) => {
                  const a = ((k + (q / 13) * 0.7) / 3) * TAU;
                  return [Math.sin(a) * r, 0, Math.cos(a) * r];
                }),
                0.22,
                4,
              );
          }),
      );
      // A folded glass podium and sharp-roofed townhouses.
      s.paint('stone', t.stone).box(0, 0, -2, 44, 6, 30);
      s.at(0, 0, 13, {}, () => {
        row(s, t, 0.4, 0.05, 36, 9, 3.4, 4.8, {
          style: 'flat',
          color: '#ffd9a0',
          frame: '#c9d6e6',
        });
        s.window(0, 0, 0.4, 7, 5.6, {
          style: 'flat',
          color: t.glow,
          frame: '#c9d6e6',
          bars: 3,
          rows: 1,
          power: 3,
        });
      });
      for (const a of PAIR)
        for (let i = 0; i < 4; i++) {
          const x = a * (27 + i * 6.4),
            h = 11 + ((i * 5) % 4) * 2.4;
          s.paint(i % 2 ? 'stone' : 'wood', i % 2 ? '#4a5262' : '#8a6a4c').box(x, 0, 0, 6, h, 16);
          s.at(x, 0, 8, {}, () =>
            each(
              [1, 5, 9].filter((y) => y + 3.4 < h),
              (y) =>
                s.window(0, y, 0.05, 4.2, 3, {
                  style: 'flat',
                  color: t.glow,
                  frame: '#c9d6e6',
                  bars: 2,
                  rows: 0,
                }),
            ),
          );
          s.paint('metal', '#39404f').quad(
            [x - 3.2, h, 8.4],
            [x + 3.2, h, 8.4],
            [x + 3.2, h + 4.6, -8.4],
            [x - 3.2, h + 4.6, -8.4],
          );
          s.paint('stone', '#4a5262').tri([x - 3, h, 8], [x - 3, h, -8], [x - 3, h + 4.4, -8]);
          s.tri([x + 3, h, 8], [x + 3, h, -8], [x + 3, h + 4.4, -8]);
          s.paint('panel', '#16306e').quad(
            [x - 2.2, h + 1, 6.4],
            [x + 2.2, h + 1, 6.4],
            [x + 2.2, h + 3.9, -4.4],
            [x - 2.2, h + 3.9, -4.4],
          );
        }
    },
  },

  boxhill: {
    theme: {
      stone: '#5a4a5a',
      stone2: '#a8949a',
      paving: '#76697a',
      roof: '#c2402f',
      gold: '#ffbf45',
      banner: '#c2232f',
      emblem: 'sun',
      bloom: '#ff6a9a',
      bloom2: '#ffd06a',
      leaf: '#ff9ab8',
      leaf2: '#6fae4a',
      vine: '#ffd06a',
      vine2: '#ff9ac0',
      facet: '#d0506a',
      crystal: '#ff7a8a',
      wood: '#a32a28',
      post: 'pagoda',
    },
    build(s, t) {
      for (const a of PAIR)
        s.at(a * 22, 0, -6, {}, () => {
          let y = 0;
          each(
            [
              [17, 22],
              [15, 18],
              [13, 16],
            ],
            ([w, h], i) => {
              s.paint('stone', '#6a5a6a').box(0, y, 0, w, h, w);
              sides(s, w, w, (z) => {
                for (let f = 0; f < Math.floor(h / 4); f++)
                  row(s, t, y + 0.8 + f * 4, z + 0.03, w * 0.76, 5, w * 0.12, 2.8, {
                    style: 'flat',
                    bars: 1,
                    rows: 0,
                    power: 0.7,
                  });
                s.paint('gold', t.gold)
                  .box(-w / 2, y, z - 0.1, 0.5, h, 0.5)
                  .box(w / 2, y, z - 0.1, 0.5, h, 0.5);
              });
              s.sweep(0, y + h, 0, w + 6, w + 6, 3.6, {
                color: t.roof,
                edge: t.gold,
                curl: 1.6,
                top: i === 2 ? 0.06 : 0.62,
              });
              y += h + (i === 2 ? 3.4 : 2.4);
            },
          );
          s.paint('gold', t.gold).lathe(
            0,
            y - 0.3,
            0,
            [
              [0.9, 0],
              [1.4, 1],
              [0.4, 2.2],
              [0, 6],
            ],
            10,
          );
        });
      // The great round gate between them, with a bridge across and a dragon of light circling it.
      s.at(0, 0, 0, {}, () => {
        const r = 14,
          cy = 16,
          hole = Array.from({ length: 36 }, (_, i) => [
            Math.sin((-i / 36) * TAU) * r * 0.8,
            cy + Math.cos((-i / 36) * TAU) * r * 0.8,
          ]);
        s.paint('stone', '#8a3a3a').plate(
          Array.from({ length: 36 }, (_, i) => [
            Math.sin((i / 36) * TAU) * r,
            cy + Math.cos((i / 36) * TAU) * r,
          ]),
          2,
          4,
          { holes: [hole] },
        );
        s.paint('gold', t.gold);
        for (const z of [2.1, -2.1])
          s.tube(
            hole.map(([x, y]) => [x, y, z]),
            0.4,
            5,
            { close: true },
          ).tube(
            Array.from({ length: 36 }, (_, i) => [
              Math.sin((i / 36) * TAU) * r,
              cy + Math.cos((i / 36) * TAU) * r,
              z,
            ]),
            0.4,
            5,
            { close: true },
          );
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          s.paint('rune', '#ffcf5a', { glow: 0.8, phase: i / 16 }).at(
            Math.sin(a) * r * 0.9,
            cy + Math.cos(a) * r * 0.9,
            2.05,
            {},
            () =>
              s.plate(
                [
                  [0, 0.7],
                  [0.7, 0],
                  [0, -0.7],
                  [-0.7, 0],
                ],
                0.1,
                0.1,
              ),
          );
        }
        s.light(0, 14, 3, 3, 14);
      });
      s.paint('stone', '#6a5a6a').box(0, 40, -6, 30, 6, 8);
      s.at(0, 40, -2, {}, () => row(s, t, 1, 0.03, 24, 8, 2, 3.8, { style: 'flat' }));
      s.sweep(0, 46, -6, 34, 13, 3.4, {
        color: t.roof,
        edge: t.gold,
        curl: 1,
        top: 0.7,
        topD: 0.05,
      });
      s.part(0, 16, 0, { spin: [0, 0, 0.05] }, (c) => {
        const r = 11.6;
        c.paint('rune', '#ff8a3a', { glow: 0.85 }).tube(
          Array.from({ length: 40 }, (_, i) => {
            const a = (i / 39) * 4.4;
            return [
              Math.sin(a) * (r + Math.sin(i * 0.9) * 0.9),
              Math.cos(a) * (r + Math.sin(i * 0.9) * 0.9),
              Math.cos(i * 0.9) * 1.2,
            ];
          }),
          (v) => 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8)) + 0.1,
          6,
        );
        c.paint('gold', t.gold);
        for (let i = 3; i < 36; i += 3) {
          const a = (i / 39) * 4.4;
          c.at(Math.sin(a) * (r + 1.2), Math.cos(a) * (r + 1.2), 0, { lean: a }, () =>
            c.prism(0, 0, 0, 4, 0.34, 0, 1.3),
          );
        }
      });
      s.part(0, 16, 0, { bob: [0.8, 6], spin: [0, 0.1, 0] }, (c) => {
        c.paint('rune', '#fff0b0', { glow: 0.9 }).lathe(
          0,
          -2,
          0,
          [
            [0, 0],
            [1.2, 0.5],
            [1.9, 1.6],
            [1.9, 2.4],
            [1.2, 3.5],
            [0, 4],
          ],
          16,
        );
      });
      for (const a of PAIR)
        for (let i = 0; i < 3; i++) {
          const x = a * (12 + i * 9);
          s.paint('wood', '#a32a28').prism(x, 0, 16 - i, 8, 0.4, 0.34, 9);
          s.sweep(x, 9, 16 - i, 3.6, 3.6, 1.4, {
            color: t.roof,
            edge: t.gold,
            curl: 0.6,
            steps: 2,
          });
          for (const e of PAIR)
            s.part(
              x + e * 1.6,
              8.8,
              16 - i,
              { swing: [0.2, 3 + i * 0.3, 'z'], phase: i * 0.3 },
              (c) =>
                c.paint('window', '#ff5a3a', { glow: 0.9 }).lathe(
                  0,
                  -2.4,
                  0,
                  [
                    [0.2, 0],
                    [0.9, 0.5],
                    [1, 1],
                    [0.9, 1.5],
                    [0.2, 2],
                  ],
                  10,
                ),
            );
        }
    },
  },

  stkilda: {
    theme: {
      stone: '#5f7f8f',
      stone2: '#f0dcc8',
      paving: '#7d7a85',
      roof: '#c25a6a',
      gold: '#ffc25a',
      banner: '#d0407a',
      emblem: 'star',
      bloom: '#ff6ac0',
      bloom2: '#5fe0e0',
      leaf: '#6fb05a',
      leaf2: '#ffa05a',
      vine: '#5ff0e8',
      vine2: '#ff9ad0',
      facet: '#d05a9a',
      crystal: '#ff6ad0',
      post: 'deco',
    },
    build(s, t) {
      // Stepped picture-palace tower with fins of light.
      each(
        [
          [52, 12, 22],
          [34, 20, 18],
          [18, 34, 15],
          [11, 46, 11],
          [6, 56, 7],
        ],
        ([w, h, d], i) => {
          s.paint('plaster', i % 2 ? '#e6c8b0' : t.stone2).box(-8, 0, -4, w, h, d);
          for (const a of PAIR)
            s.paint('rune', i % 2 ? '#5ff0e8' : '#ff7ad0', { glow: 0.8 }).box(
              -8 + a * (w / 2 + 0.1),
              1,
              d / 2 - 4,
              0.4,
              h - 1,
              0.4,
            );
          s.paint('gold', t.gold).box(-8, h, -4, w + 0.7, 0.5, d + 0.7);
        },
      );
      s.at(-8, 0, -4, {}, () => {
        for (let k = 0; k < 5; k++)
          s.paint('window', k % 2 ? '#ff9ad8' : t.glow, { glow: 0.9 }).box(
            -3.4 + k * 1.7,
            14,
            7.55,
            0.8,
            18,
            0.1,
          );
        s.light(0, 24, 9, 3, 14);
        for (const a of PAIR) {
          s.at(a * 17, 0, 11, {}, () => {
            row(s, t, 1, 0.03, 12, 4, 2.2, 3.6, { style: 'flat' });
            row(s, t, 6.6, 0.03, 12, 4, 2.2, 3.6, { style: 'flat' });
          });
        }
        s.paint('plaster', '#f7ead8').box(0, 6, 13, 24, 2, 6);
        s.paint('rune', '#ff7ad0', { glow: 0.9 })
          .box(0, 6.3, 16.1, 24, 0.3, 0.2)
          .box(0, 7.4, 16.1, 24, 0.3, 0.2);
        for (let i = 0; i < 16; i++)
          s.paint('rune', '#fff0b0', { glow: 0.9, phase: i / 16 }).box(
            lerp(-11, 11, i / 15),
            6.8,
            16.1,
            0.4,
            0.4,
            0.2,
          );
        s.window(0, 0, 11.4, 9, 5.8, {
          style: 'flat',
          color: t.glow,
          frame: t.gold,
          bars: 5,
          rows: 1,
          power: 3,
        });
      });
      s.part(-8, 58, -4, { spin: [0, 0.09, 0] }, (c) => {
        c.paint('rune', '#ffe08a', { glow: 0.95 });
        for (let i = 0; i < 2; i++)
          c.at(0, 2, 0, { turn: (i * Math.PI) / 2 }, () =>
            c.plate(
              Array.from({ length: 10 }, (_, k) => [
                Math.sin((k / 10) * TAU) * (k % 2 ? 1.3 : 3),
                Math.cos((k / 10) * TAU) * (k % 2 ? 1.3 : 3),
              ]),
              0.15,
              0.3,
            ),
          );
      });
      // The great wheel, its cabins swinging as it turns.
      s.at(33, 0, -2, {}, () => {
        const r = 21,
          hub = 25;
        for (const e of PAIR)
          for (const a of PAIR)
            s.paint('metal', '#e6ecf2').tube(
              [
                [a * 11, 0, e * 4],
                [0, hub, e * 1.8],
              ],
              0.5,
              6,
            );
        s.part(0, hub, 0, { spin: [0, 0, 0.018] }, (c) => {
          for (const z of [-1.5, 1.5]) {
            c.paint('metal', '#e6ecf2').at(0, 0, z, { tilt: Math.PI / 2 }, () =>
              c
                .tube(around(36, r, 0), 0.24, 4, { close: true })
                .tube(around(36, r * 0.9, 0), 0.14, 4, { close: true }),
            );
            for (let i = 0; i < 18; i++) {
              const a = (i / 18) * TAU;
              c.paint(i % 2 ? 'rune' : 'metal', i % 2 ? '#5ff0e8' : '#e6ecf2', {
                glow: 0.7,
                phase: i / 18,
              }).tube(
                [
                  [0, 0, z],
                  [Math.sin(a) * r, Math.cos(a) * r, z],
                ],
                0.11,
                3,
              );
            }
          }
          for (let i = 0; i < 18; i++) {
            const a = ((i + 0.5) / 18) * TAU,
              x = Math.sin(a) * r,
              y = Math.cos(a) * r;
            c.paint('metal', ['#ff5a7a', '#ffc25a', '#5fd0e0'][i % 3])
              .prism(x, y - 1.2, 0, 8, 1.2, 1.2, 2.2)
              .paint('window', t.glow, { glow: 0.8 })
              .prism(x, y - 0.4, 0, 8, 1.25, 1.25, 0.8);
            c.paint('rune', '#ff9ad8', { glow: 0.9, phase: i / 18 }).at(x, y, 1.9, {}, () =>
              c.plate(
                [
                  [0, 0.4],
                  [0.4, 0],
                  [0, -0.4],
                  [-0.4, 0],
                ],
                0.1,
                0.1,
              ),
            );
          }
        });
        s.paint('plaster', t.stone2).box(0, 0, 0, 16, 4, 11);
      });
      // A wooden scenic railway looping round, its train always running.
      const track = Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * TAU;
        return [Math.sin(a) * 26 - 36 + 6, 8 + Math.sin(a * 4) * 4, Math.cos(a) * 11 - 2];
      });
      s.paint('wood', '#f3ead8').tube(track, 0.3, 4, { close: true });
      track.forEach((p, i) => i % 2 && s.tube([[p[0], 0, p[2]], p], 0.17, 4));
      s.part(-30, 0, -2, { track: [26, 11, 8, 4, 4, 22] }, (c) => {
        c.paint('metal', '#ff4a6a')
          .box(0, 0.3, 0, 2, 1.5, 4)
          .paint('gold', t.gold)
          .box(0, 1.8, 0, 2.1, 0.2, 4.1)
          .lantern(0, 1.8, 2, 0.6, { gold: t.gold });
      });
      s.at(0, 0, 21, {}, () => {
        // A laughing sun over the gate rather than a face: rays and a round door.
        s.paint('plaster', '#ffcf6a').plate(
          [
            ...Array.from({ length: 25 }, (_, i) => {
              const a = -Math.PI / 2 + (i / 24) * Math.PI;
              return [Math.sin(a) * 8, 5 + Math.cos(a) * 8];
            }),
            [8, 0],
            [3.4, 0],
            [3.4, 5],
            [0, 8],
            [-3.4, 5],
            [-3.4, 0],
            [-8, 0],
          ],
          0.6,
          1.2,
        );
        for (let i = 0; i < 9; i++) {
          const a = -1.35 + (i / 8) * 2.7;
          s.paint('rune', '#ff9a4a', { glow: 0.8, phase: i / 9 }).at(
            Math.sin(a) * 8.4,
            5 + Math.cos(a) * 8.4,
            0,
            { lean: -a },
            () =>
              s.plate(
                [
                  [-0.9, 0],
                  [0.9, 0],
                  [0, 3],
                ],
                0.3,
                0.6,
              ),
          );
        }
      });
      for (const a of PAIR)
        for (let i = 0; i < 3; i++) palm(s, a * (12 + i * 9), 0, 22 - i * 1.5, 11 + i, i + a + 60);
    },
  },

  broadmeadows: titanium,

  frankston: {
    theme: {
      stone: '#8a9aa8',
      stone2: '#f0e6d8',
      paving: '#a39a92',
      roof: '#e08a7a',
      gold: '#f2c27a',
      banner: '#1f8a9a',
      emblem: 'star',
      bloom: '#ff8a9a',
      bloom2: '#5fe8e0',
      leaf: '#6fae7a',
      leaf2: '#ffb07a',
      vine: '#5ff0f0',
      vine2: '#ffc0d8',
      facet: '#e88a9a',
      crystal: '#5fe8f0',
      wood: '#8a7a68',
      post: 'onion',
    },
    build(s, t) {
      // A shell winding up to a point, ridged, with light in its mouth.
      const coils = 5,
        n = coils * 22;
      const at = (v, q) => {
        const a = v * coils * TAU,
          k = (1 - v) ** 1.15,
          R = 15 * k,
          r = 9.4 * k + 0.3,
          y = 60 * (1 - (1 - v) ** 1.3) + 7 * k + 2,
          b = (q / 12) * TAU,
          ridge = 1 + 0.07 * Math.sin(v * coils * TAU * 5);
        return [
          Math.sin(a) * (R + Math.cos(b) * r * ridge),
          y + Math.sin(b) * r * ridge,
          Math.cos(a) * (R + Math.cos(b) * r * ridge) - 4,
        ];
      };
      for (let i = 0; i < n; i++)
        for (let q = 0; q < 12; q++) {
          const tint =
            Math.sin((i / n) * coils * TAU * 5) > 0.3
              ? '#f7c9b8'
              : i % 22 < 11
                ? '#fdf0e2'
                : '#f3dccb';
          s.paint('tile', tint).quad(
            at(i / n, q),
            at((i + 1) / n, q),
            at((i + 1) / n, q + 1),
            at(i / n, q + 1),
          );
        }
      s.paint('gold', t.gold);
      each([1.4, 4.6], (q) =>
        s.tube(
          Array.from({ length: n + 1 }, (_, i) => at(i / n, q)),
          (v) => 0.32 * (1 - v) + 0.08,
          4,
        ),
      );
      for (let i = 6; i < n - 16; i += 5) {
        const p = at(i / n, 0.2),
          a = Math.atan2(p[0], p[2] + 4),
          k = 1 - i / n;
        s.at(p[0], p[1], p[2], { turn: a }, () =>
          s.window(0, -1.2 * k - 0.4, 0.25, 0.7 + 1.5 * k, 1 + 2.8 * k, {
            style: 'round',
            color: t.glow,
            frame: t.gold,
            bars: 1,
            rows: 1,
          }),
        );
      }
      s.at(0, 0, 13, {}, () => {
        s.paint('plaster', '#fbeadb').plate(
          [
            [-9, 0],
            [-10, 7],
            [-6.6, 14],
            [0, 17],
            [6.6, 14],
            [10, 7],
            [9, 0],
            ...archLine(10, 12, 'round', 8).reverse(),
          ],
          2,
          5,
        );
        s.window(0, 0, -0.6, 9.4, 11.6, {
          style: 'round',
          color: '#ffd0a8',
          frame: t.gold,
          bars: 4,
          rows: 3,
          power: 3,
        });
        s.paint('gold', t.gold).tube(
          archLine(10, 12, 'round', 8).map(([x, y]) => [x, y, 2.1]),
          0.34,
          5,
        );
      });
      s.part(0, 66, -4, { spin: [0, 0.07, 0], bob: [0.8, 7] }, (c) => {
        c.paint('petal', '#ffe6f0', { glow: 0.95 }).lathe(
          0,
          -1.6,
          0,
          [
            [0, 0],
            [1.2, 0.5],
            [1.7, 1.6],
            [1.2, 2.7],
            [0, 3.2],
          ],
          16,
        );
        c.paint('rune', '#5ff0f0', { glow: 0.9 }).tube(around(20, 3.6, 0), 0.16, 4, {
          close: true,
        });
      });
      // The long pier, bathing boxes in bright stripes, and glowing jellyfish adrift.
      for (const a of PAIR) {
        s.paint('wood', '#8a7a68').box(a * 34, 2.6, 12, 34, 0.5, 5);
        for (let i = 0; i < 8; i++)
          for (const e of PAIR) s.box(a * (19 + i * 4.4), 0, 12 + e * 2.2, 0.5, 4, 0.5);
        for (let i = 0; i < 4; i++)
          s.lantern(a * (20 + i * 9), 3.1, 14, 1, { post: 2.4, gold: t.gold });
        each(['#ff5a6a', '#ffc04a', '#3fb8b0', '#4f8fe0', '#ff8ac0'], (c, i) => {
          const x = a * (21 + i * 6);
          for (let k = 0; k < 6; k++)
            s.paint('wood', k % 2 ? '#fbf6ec' : c).box(x - 2 + k * 0.8, 0, -8, 0.8, 5, 5);
          s.at(x, 5, -8, { turn: Math.PI / 2 }, () =>
            s.gable(0, 0, 0, 5, 4.8, 2.4, { color: c, edge: null, end: '#fbf6ec', over: 0.4 }),
          );
          s.window(x, 0, -5.45, 1.7, 3.6, { style: 'flat', color: t.glow, frame: c });
        });
      }
      s.stream(
        [
          [-52, 0.4, 20],
          [0, 0.4, 26],
          [52, 0.4, 20],
        ],
        12,
        { color: '#2fd8e8', glow: 0.5 },
      );
      const rand = dice(21);
      for (let i = 0; i < 9; i++)
        s.part(
          (rand() - 0.5) * 84,
          16 + rand() * 34,
          8 + rand() * 14,
          { bob: [3, 7 + rand() * 4], phase: rand() },
          (c) => {
            const color = i % 2 ? '#ff9ad8' : '#6ff0ff';
            c.paint('holo', color, { glow: 0.5 }).lathe(
              0,
              0,
              0,
              [
                [1.7, 0],
                [1.8, 0.6],
                [1.2, 1.6],
                [0, 2],
              ],
              14,
            );
            for (let k = 0; k < 6; k++)
              c.tube(
                Array.from({ length: 5 }, (_, q) => [
                  Math.sin(k) * (1.2 - q * 0.1) + Math.sin(q + k) * 0.3,
                  -q * 1.1,
                  Math.cos(k) * (1.2 - q * 0.1),
                ]),
                0.08,
                3,
              );
          },
        );
    },
  },

  gippsland: {
    theme: {
      stone: '#7a4438',
      stone2: '#e6dcc8',
      paving: '#7d7578',
      roof: '#8a3a30',
      gold: '#e6b34a',
      banner: '#2f7a48',
      emblem: 'leaf',
      bloom: '#ffe05a',
      bloom2: '#ffffff',
      leaf: '#6fa83f',
      leaf2: '#4f8f3a',
      vine: '#c8ff8a',
      vine2: '#ffe68a',
      facet: '#5f9a5a',
      crystal: '#8affa0',
      wood: '#f0e8d8',
      ground: '#5f9a3f',
      post: 'timber',
    },
    build(s, t) {
      // Red-brick factory with stepped gables.
      s.paint('stone', t.stone).box(-14, 0, 0, 44, 14, 24);
      const stepped = [
        [-9, 0],
        [-9, 15],
        [-7, 15],
        [-7, 18],
        [-4.6, 18],
        [-4.6, 21],
        [-2.2, 21],
        [-2.2, 24],
        [2.2, 24],
        [2.2, 21],
        [4.6, 21],
        [4.6, 18],
        [7, 18],
        [7, 15],
        [9, 15],
        [9, 0],
      ];
      each([-27, -14, -1], (x, i) => {
        s.at(x, 0, 12, {}, () => {
          s.paint('stone', i % 2 ? '#8a4c3e' : t.stone).plate(
            stepped.map(([a, b]) => [a * 0.7, b]),
            1,
            2,
          );
          s.paint('stone', t.stone2).tube(
            stepped.slice(1, -1).map(([a, b]) => [a * 0.7, b, 1.1]),
            0.22,
            4,
            { smooth: false },
          );
          s.window(0, 14.4, 1.05, 2.6, 5, { style: 'round', color: t.glow, frame: t.stone2 });
          if (i !== 1) row(s, t, 2, 1.05, 6, 2, 2.6, 6.6, { style: 'round', frame: t.stone2 });
        });
        s.at(x, 14, 0, { turn: Math.PI / 2 }, () =>
          s.gable(0, 0, 0, 24, 13, 7, { color: t.roof, edge: null }),
        );
      });
      s.window(-14, 0, 13.1, 6, 10, {
        style: 'round',
        color: t.glow,
        frame: t.gold,
        bars: 3,
        rows: 4,
        power: 3,
      });
      s.paint('stone', t.stone)
        .prism(-32, 0, -10, 10, 2.8, 1.8, 38)
        .paint('stone', t.stone2)
        .prism(-32, 38, -10, 10, 2.4, 2.4, 1.4);
      smoke(s, -32, 40, -10, 1.6, 2);
      // The great windmill.
      s.at(24, 0, 0, {}, () => {
        s.paint('stone', t.stone2).prism(0, 0, 0, 8, 11, 6.2, 34);
        for (let f = 0; f < 4; f++)
          s.ring(
            8,
            9.6 - f * 1.22,
            3 + f * 7.6,
            (i) =>
              (i + f) % 2 ||
              s.window(0, 0, 0.1, 1.9, 4.4, { style: 'round', color: t.glow, frame: t.gold }),
          );
        s.paint('wood', '#8a5a3a').prism(0, 12, 0, 16, 13, 13, 0.8);
        s.paint('wood', '#f0e8d8').tube(around(24, 12.6, 14.4), 0.16, 4, { close: true });
        s.at(0, 12.8, 0, {}, () => s.ring(24, 12.6, 0, () => s.box(0, 0, 0, 0.2, 1.7, 0.2)));
        s.dome(0, 34, 0, 6.8, { style: 'half', color: t.roof, ribs: 8, finial: t.gold });
        s.at(0, 37, 6, { tilt: Math.PI / 2 }, () =>
          s.paint('wood', '#6b4a33').prism(0, -2, 0, 8, 0.8, 0.8, 5),
        );
        rotor(s, 0, 37, 9.4, 22, 4, {
          color: '#fbf5e6',
          frame: '#7a5236',
          spin: 0.045,
          sail: 0.21,
        });
      });
      // Shining silos and giant milk churns.
      each(
        [
          [44, -8, 5.4, 22],
          [44, 6, 4.6, 18],
        ],
        ([x, z, r, h]) => {
          s.paint('metal', '#d5dbe2').prism(x, 0, z, 20, r, r, h, { smooth: true });
          for (let y = 2; y < h; y += 2.4)
            s.paint('metal', '#aab3bd').lathe(
              x,
              y,
              z,
              [
                [r, 0],
                [r * 1.02, 0.15],
                [r, 0.3],
              ],
              20,
            );
          s.dome(x, h, z, r, { color: '#c2cad3', kind: 'metal', finial: t.gold });
        },
      );
      each(
        [
          [-44, 10, 1],
          [-39.6, 14, 0.76],
          [-46, 16, 0.6],
        ],
        ([x, z, k]) =>
          s.at(x, 0, z, { scale: k }, () => {
            s.paint('metal', '#d5dbe2').lathe(
              0,
              0,
              0,
              [
                [3.2, 0],
                [3.4, 7],
                [2, 9.4],
                [1.9, 11],
                [2.7, 11.6],
                [2.6, 12.2],
                [0, 12.8],
              ],
              20,
            );
            s.paint('gold', t.gold).lathe(
              0,
              3,
              0,
              [
                [3.42, 0],
                [3.42, 0.6],
              ],
              20,
            );
            for (const a of PAIR)
              s.paint('metal', '#aab3bd').tube(
                [
                  [a * 2.6, 8, 0],
                  [a * 4.4, 8.6, 0],
                  [a * 4, 6, 0],
                  [a * 3.3, 6, 0],
                ],
                0.24,
                5,
              );
          }),
      );
      // White rails and hay.
      for (const a of PAIR)
        for (let i = 0; i < 6; i++) {
          s.paint('wood', '#f7f2e6').box(a * (11 + i * 6), 0, 22, 0.4, 2.8, 0.4);
          if (i < 5)
            s.box(a * (14 + i * 6), 1, 22, 6, 0.3, 0.2).box(a * (14 + i * 6), 2.1, 22, 6, 0.3, 0.2);
        }
      each(
        [
          [14, 17],
          [17.6, 18.6],
          [-46, 0],
        ],
        ([x, z]) =>
          s.at(x, 1.8, z, { lean: Math.PI / 2 }, () =>
            s
              .paint('cloth', '#e0bf5a', { sway: 0 })
              .prism(0, -1.6, 0, 16, 1.8, 1.8, 3.2, { smooth: true }),
          ),
      );
    },
  },

  westerndistrict: {
    theme: {
      stone: '#3f4552',
      stone2: '#6f7685',
      paving: '#5d626e',
      roof: '#7d8792',
      gold: '#d9b25a',
      banner: '#7a2f3a',
      emblem: 'star',
      bloom: '#ffe88a',
      bloom2: '#b8a0ff',
      leaf: '#8fae5a',
      leaf2: '#d0b84a',
      vine: '#a0d8ff',
      vine2: '#fff0a0',
      facet: '#5f78b0',
      crystal: '#8fb8ff',
      wood: '#8a7a64',
      ground: '#7f9a48',
      post: 'cone',
    },
    scale: 1.16,
    build(s, t) {
      // Three long bluestone sheds under sweeping iron roofs with a clerestory.
      each(
        [
          [0, 28, 15, 13],
          [-28, 24, 11, 10],
          [28, 24, 11, 10],
        ],
        ([x, w, h, r], i) => {
          s.at(x, 0, 0, {}, () => {
            s.paint('stone', t.stone).box(0, 0, 0, w, h, 36);
            s.paint('stone', t.stone2);
            for (const a of PAIR)
              for (let k = 0; k < 9; k++)
                s.box((a * w) / 2, k * (h / 9), 18, 1.4 - (k % 2) * 0.5, h / 9, 1);
            s.at(0, h, 0, { turn: Math.PI / 2 }, () =>
              s.gable(0, 0, 0, 36, w, r, {
                color: t.roof,
                edge: t.gold,
                end: t.stone,
                over: 1.6,
                kind: 'metal',
              }),
            );
            s.at(0, h + r * 0.72, 0, {}, () => {
              s.paint('window', t.glow, { glow: 0.8 }).box(0, 0, 0, w * 0.3, 3, 30);
              s.at(0, 3, 0, { turn: Math.PI / 2 }, () =>
                s.gable(0, 0, 0, 30, w * 0.3, 3, {
                  color: t.roof,
                  edge: t.gold,
                  over: 0.8,
                  kind: 'metal',
                }),
              );
              s.light(w * 0.3, 1, 8, 1.6, 7).light(-w * 0.3, 1, 8, 1.6, 7);
            });
            s.at(0, 0, 18, {}, () => {
              if (i) {
                row(s, t, 2, 0.05, w * 0.6, 3, 3, 6.4, { style: 'round' });
                s.window(0, h + 1.6, 0.05, 3, 4, { style: 'round', color: t.glow, frame: t.gold });
              } else {
                s.window(0, 0, 0.05, 9, 12, {
                  style: 'round',
                  color: t.glow,
                  frame: t.gold,
                  bars: 3,
                  rows: 4,
                  power: 3,
                });
                for (const a of PAIR)
                  s.window(a * 9.6, 2, 0.05, 3, 7, {
                    style: 'round',
                    color: t.glow,
                    frame: t.gold,
                  });
                s.paint('gold', t.gold);
                s.at(0, h + 5, 0.6, {}, () => {
                  s.tube(
                    Array.from({ length: 24 }, (_, k) => {
                      const v = k / 23,
                        a = v * 8,
                        q = 2.6 * (1 - v * 0.8);
                      return [-1.6 - Math.sin(a) * q, Math.cos(a) * q, 0];
                    }),
                    (v) => 0.42 - v * 0.26,
                    5,
                  );
                  s.tube(
                    Array.from({ length: 24 }, (_, k) => {
                      const v = k / 23,
                        a = v * 8,
                        q = 2.6 * (1 - v * 0.8);
                      return [1.6 + Math.sin(a) * q, Math.cos(a) * q, 0];
                    }),
                    (v) => 0.42 - v * 0.26,
                    5,
                  );
                });
              }
            });
          });
        },
      );
      // Tall wind pumps over their tanks.
      each(
        [
          [-48, 4, 40, 0.13],
          [48, 4, 46, -0.11],
          [40, -22, 32, 0.15],
        ],
        ([x, z, h, spin]) => {
          s.at(x, 0, z, {}, () => {
            s.paint('metal', '#aab3bd');
            for (const a of PAIR)
              for (const b of PAIR)
                s.tube(
                  [
                    [a * 4.4, 0, b * 4.4],
                    [a * 0.5, h, b * 0.5],
                  ],
                  0.24,
                  4,
                );
            for (let k = 1; k < 5; k++) {
              const q = lerp(4.4, 0.5, k / 5),
                y = (h * k) / 5;
              for (const e of PAIR)
                s.box(0, y, e * q, q * 2, 0.24, 0.24).box(e * q, y, 0, 0.24, 0.24, q * 2);
            }
            s.at(0, h, 0, {}, () =>
              s
                .box(0, -0.2, -3.4, 0.2, 0.4, 7)
                .paint('metal', '#c23a2f')
                .at(0, 0, -7, { turn: Math.PI / 2 }, () =>
                  s.plate(
                    [
                      [-2.6, -1.6],
                      [1.6, -0.9],
                      [1.6, 0.9],
                      [-2.6, 1.6],
                    ],
                    0.1,
                    0.2,
                  ),
                ),
            );
            rotor(s, 0, h, 1.6, 7.4, 16, {
              color: '#dfe5ea',
              frame: '#8a939e',
              spin,
              sail: 0.24,
              kind: 'metal',
            });
            s.paint('metal', '#97a1ac')
              .prism(9, 0, 0, 18, 4.4, 4.4, 5, { smooth: true })
              .paint('stream', '#4fc0ff', { glow: 0.5 })
              .prism(9, 4.7, 0, 18, 4.2, 4.2, 0.2);
          });
        },
      );
      // A flock of stone sheep that nod as they graze.
      const rand = dice(14);
      for (let i = 0; i < 14; i++) {
        const x = (rand() - 0.5) * 74,
          z = 23 + rand() * 9;
        if (Math.abs(x) < 9) continue;
        s.at(x, 0, z, { turn: rand() * TAU }, () => {
          s.leaves(0, 1.7, 0, 1.25, 90, '#f3ede0', {
            seed: i,
            size: 0.5,
            flat: 0.8,
            kind: 'cloth',
            sway: 0,
          });
          s.paint('stone', '#2f2a30');
          for (const a of PAIR) for (const b of PAIR) s.box(a * 0.5, 0, b * 0.7, 0.24, 1, 0.24);
          s.part(0, 2, 1.1, { swing: [0.35, 4 + rand() * 3, 'x'], phase: rand() }, (c) =>
            c.paint('stone', '#2f2a30').box(0, -0.5, 0.5, 0.6, 0.9, 1.1, { top: 0.8 }),
          );
        });
      }
      s.part(0, 44, 0, { spin: [0, 0.04, 0], bob: [0.9, 9] }, (c) =>
        c.paint('rune', '#a0d8ff', { glow: 0.8 }).tube(
          Array.from({ length: 90 }, (_, i) => {
            const a = (i / 90) * TAU;
            return [
              Math.sin(a) * (9 + Math.cos(a * 9) * 1.4),
              Math.sin(a * 9) * 1.4,
              Math.cos(a) * (9 + Math.cos(a * 9) * 1.4),
            ];
          }),
          0.15,
          4,
          { close: true },
        ),
      );
    },
  },

  yarravalley: crystal,

  macedon: {
    theme: {
      stone: '#55505a',
      stone2: '#8a8288',
      paving: '#6d6870',
      roof: '#33404a',
      gold: '#d9aa50',
      banner: '#5a2f6a',
      emblem: 'diamond',
      bloom: '#c0a0ff',
      bloom2: '#ff9a8a',
      leaf: '#e8883a',
      leaf2: '#c2402f',
      vine: '#c8b8ff',
      vine2: '#ffb06a',
      facet: '#7a6fb0',
      crystal: '#b09aff',
      wood: '#5d4232',
      ground: '#5f8a42',
      post: 'cone',
    },
    build(s, t) {
      // A cluster of weathered rock pillars with towers grown out of their tops.
      const rand = dice(66),
        pillar = (x, z, r, h, seed) => {
          s.paint('rock', '#6d6470');
          const n = 11,
            rows = 9,
            at = (i, j) => {
              const a = ((i % n) / n) * TAU,
                v = j / rows,
                k =
                  r *
                  (1.12 -
                    0.3 * v +
                    0.13 * Math.sin(v * 13 + seed) +
                    0.2 * Math.sin(i * 2.7 + seed) +
                    0.09 * Math.sin(i * 5.1 + j));
              return [x + Math.sin(a) * k, h * v, z + Math.cos(a) * k];
            };
          for (let i = 0; i < n; i++)
            for (let j = 0; j < rows; j++) {
              const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
              s.tri(a, b, c, { shades: [0.75, 0.75, 0.9] });
              s.tri(a, c, d, { shades: [0.75, 0.9, 0.9] });
              if (j === rows - 1) s.tri([x, h + 0.6, z], d, c, { n: [0, 1, 0] });
            }
        },
        keep = (x, z, y, r, h, tip) => {
          s.paint('stone', t.stone2).lathe(
            x,
            y - 2,
            z,
            [
              [r * 1.1, 0],
              [r, 3],
              [r * 0.96, h],
              [r * 1.24, h + 1.4],
              [r * 1.24, h + 3],
            ],
            16,
          );
          s.at(x, y, z, {}, () => {
            s.ring(12, r * 1.16, h + 1, () => s.box(0, 0, 0, r * 0.36, 1.2, 0.6));
            each([0.2, 0.56], (k) =>
              s.ring(5, r * 1.0, h * k, () =>
                s.window(0, 0, 0, r * 0.36, h * 0.26, {
                  style: 'gothic',
                  color: t.glow,
                  frame: t.gold,
                }),
              ),
            );
          });
          s.paint('roof', t.roof).lathe(
            x,
            y + h + 0.6,
            z,
            [
              [r * 1.08, 0],
              [r * 0.5, tip * 0.45],
              [0, tip],
            ],
            16,
          );
          s.paint('gold', t.gold).prism(x, y + h + tip, z, 6, 0.2, 0, 3);
        };
      const spots = [
        [0, -10, 9.4, 38],
        [-15, -5, 7.4, 28],
        [15, -5, 7.4, 30],
        [-28, 0, 6.4, 19],
        [28, 0, 6.6, 21],
        [-8, -23, 7, 33],
        [10, -22, 7, 34],
        [-40, 4, 5, 11],
        [40, 4, 5, 12],
        [-20, 10, 3.6, 11],
        [21, 11, 3.6, 12],
      ];
      spots.forEach(([x, z, r, h], i) => {
        pillar(x, z, r, h, i * 3.1);
        if (i < 7) keep(x, z, h, r * 0.62, 11 - i * 0.6, 10 - i * 0.7);
        else smallPine(s, x, h, z, 7 + rand() * 3, i);
      });
      // Rope bridges from top to top.
      each(
        [
          [3, 1],
          [1, 0],
          [0, 2],
          [2, 4],
        ],
        ([a, b]) => {
          const p = spots[a],
            q = spots[b],
            line = Array.from({ length: 15 }, (_, i) => {
              const v = i / 14;
              return [
                lerp(p[0], q[0], v),
                lerp(p[3], q[3], v) + 1 - Math.sin(v * Math.PI) * 3,
                lerp(p[1], q[1], v) + 5,
              ];
            });
          s.paint('wood', '#8a6a4c');
          line.forEach((e) => s.box(e[0], e[1], e[2], 1.5, 0.2, 2.2));
          for (const e of PAIR)
            s.tube(
              line.map(([x, y, z]) => [x, y + 1.7, z + e * 1.1]),
              0.09,
              3,
            );
          [3, 7, 11].forEach((i) =>
            s.lantern(line[i][0], line[i][1] + 0.2, line[i][2] + 1.2, 0.9, { gold: t.gold }),
          );
        },
      );
      s.at(0, 0, 3, {}, () => {
        s.paint('stone', t.stone)
          .box(0, 0, 0, 17, 17, 8, { top: 0.94 })
          .merlons(-7.6, 3.4, 7.6, 3.4, 17, { size: 1.5 });
        s.window(0, 0, 3.95, 7, 13, {
          style: 'gothic',
          color: t.glow,
          frame: t.gold,
          bars: 3,
          rows: 4,
          power: 3,
        });
        for (const a of PAIR)
          s.banner(a * 6.2, 15.4, 4.2, 2, 7, t.banner, { emblem: 'diamond', gold: t.gold });
        s.paint('stone', t.stone2).stairs(0, 0, 11, 9, 8, 0.02, 0.8);
      });
      // A golden horse rears on its plinth; another turns with the wind on the highest roof.
      const horse = (c, k) => {
        c.paint('gold', t.gold);
        const tube = (points, r) =>
          c.tube(
            points.map((p) => p.map((v) => v * k)),
            (v) => r(v) * k,
            7,
          );
        tube(
          [
            [-1.3, 1.9, 0],
            [-0.4, 2.3, 0],
            [0.6, 3, 0],
            [1, 3.6, 0],
          ],
          (v) => 0.62 - 0.1 * Math.sin(v * 3),
        );
        tube(
          [
            [0.8, 3.4, 0],
            [1.3, 4.3, 0],
            [1.5, 5, 0],
          ],
          (v) => 0.46 - v * 0.2,
        );
        tube(
          [
            [1.4, 5, 0],
            [2, 4.7, 0],
            [2.4, 4.3, 0],
          ],
          (v) => 0.32 - v * 0.14,
        );
        for (const e of [-0.32, 0.32]) {
          tube(
            [
              [-1.3, 1.9, e],
              [-1.1, 1, e],
              [-1.6, 0.1, e],
            ],
            (v) => 0.34 - v * 0.2,
          );
          tube(
            [
              [0.9, 3.2, e],
              [1.9, 3, e],
              [2, 2.1, e],
            ],
            (v) => 0.26 - v * 0.14,
          );
        }
        tube(
          [
            [-1.8, 2, 0],
            [-2.6, 2, 0],
            [-3, 0.9, 0],
          ],
          (v) => 0.24 - v * 0.14,
        );
        tube(
          [
            [1.3, 5.1, 0],
            [0.8, 4.5, 0],
            [0.4, 3.6, 0],
          ],
          (v) => 0.2 - v * 0.1,
        );
      };
      for (const a of PAIR) {
        s.paint('stone', t.stone2).box(a * 14, 0, 19, 6, 3.4, 4);
        s.at(a * 14, 3.4, 19, { turn: a > 0 ? Math.PI : 0 }, () => horse(s, 1.5));
      }
      s.part(0, 62, -10, { spin: [0, 0.035, 0] }, (c) => {
        c.paint('gold', t.gold).prism(0, -4, 0, 6, 0.2, 0.2, 4);
        horse(c, 1.1);
      });
    },
  },
};
function smallPine(s, x, y, z, h, seed) {
  s.paint('bark', '#5b4334').prism(x, y - 0.5, z, 6, h * 0.05, h * 0.03, h);
  for (let i = 0; i < 4; i++)
    s.leaves(
      x,
      y + h * (0.35 + i * 0.2),
      z,
      h * (0.26 - i * 0.05),
      40,
      i % 2 ? '#3f7a4a' : '#4f8f4a',
      { seed: seed + i, size: h * 0.09, flat: 0.5 },
    );
}

// The colours of the picture the realm follows; each city changes what it needs.
const THEME = {
  stone: '#2a2530',
  stone2: '#5d5566',
  paving: '#5a5262',
  roof: '#1d1a28',
  gold: '#d79a3c',
  glow: '#ff9e2c',
  crystal: '#46c8ff',
  facet: '#8a5fd8',
  banner: '#0f4a3a',
  emblem: 'leaf',
  bloom: '#a24ff0',
  bloom2: '#d68cff',
  leaf: '#d6b13a',
  leaf2: '#9fae3a',
  vine: '#4fd8ff',
  vine2: '#ffe14a',
  lily: '#7fe4ff',
  lily2: '#e59cff',
  water: '#38b4ff',
  ground: '#4d7034',
  wood: '#6a4a34',
  post: 'spire',
};

export const LANDMARKS = Object.fromEntries(
  Object.entries(BUILDINGS).map(([city, b]) => {
    const theme = { ...THEME, ...b.theme };
    // The shape of the bridge's arches follows the towers.
    theme.arch ??= { spire: 'gothic', onion: 'ogee' }[theme.post] || 'round';
    theme.crown = CROWNS[theme.crown || theme.post];
    theme.post = POSTS[theme.post];
    return [city, { ...b, name: landmarkPlace(city).name, city, theme }];
  }),
);
export const landmarkFor = (city) => LANDMARKS[city] || LANDMARKS.legacy;

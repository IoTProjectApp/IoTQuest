import { archLine, dice, lerp } from './sculpt.js';
import { halo } from './landmark-parts.js';

// Four great buildings after pictures of castles above the clouds: red sandstone, limestone, crystal
// and titanium. Like those in landmarks.js, they stand at the origin with their front towards +z.

const TAU = Math.PI * 2,
  PAIR = [-1, 1],
  FACES = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);

// A great door of timber and iron in a carved arch, its lamps lit.
function gate(s, t, z, w, h, style) {
  s.paint('stone', t.stone).plate(archLine(w * 1.5, h * 1.3, style, 9), z + 0.05, 0.5);
  s.paint('gold', t.gold);
  for (const k of [1.42, 1.18, 1])
    s.tube(
      archLine(w * k, h * (k * 0.75 + 0.25), style, 9).map(([x, y]) => [x, y, z + 0.4]),
      k > 1.3 ? 0.34 : 0.22,
      5,
    );
  s.paint('wood', t.wood).plate(archLine(w, h, style, 9), z + 0.35, 0.3);
  s.paint('gold', t.gold).box(0, 0, z + 0.5, 0.22, h * 0.94, 0.12, { dark: 1 });
  for (const e of PAIR) {
    for (const y of [0.18, 0.42, 0.64])
      s.box(e * w * 0.24, h * y, z + 0.5, w * 0.44, 0.24, 0.12, { dark: 1 });
    s.tube(
      Array.from({ length: 10 }, (_, i) => [
        e * w * 0.12 + Math.sin((i / 10) * TAU) * 0.62,
        h * 0.33 + Math.cos((i / 10) * TAU) * 0.62,
        z + 0.7,
      ]),
      0.1,
      5,
      { close: true },
    );
    s.lantern(e * w * 0.98, h * 0.6, z + 1.2, 2.8, { gold: t.gold, reach: 13 });
  }
  s.light(0, h * 0.6, z + 5, 2.4, 20);
}
// Flowers and ivy pouring over a wall from (x, y, z), w wide and h deep.
function cascade(s, x, y, z, w, h, color, seed, flowers = true) {
  const rand = dice(seed * 91 + 3),
    n = Math.round(w * h * 0.2) + 5;
  for (let i = 0; i < n; i++) {
    const v = rand() ** 1.6,
      px = x + (rand() - 0.5) * w * (1 - v * 0.55),
      py = y - v * h;
    s.leaves(px, py, z + 0.3, 1.1, 11, rand() > 0.4 ? '#4c7a2e' : '#6a9438', {
      seed: seed + i,
      size: 0.52,
      flat: 1,
      sway: 0.3,
    });
    if (flowers && rand() > 0.24)
      s.blossom(px, py + 0.1, z + 0.7, 0.75, color, { seed: seed + i, count: 15, glow: 0.05 });
  }
}
function cypress(s, x, y, z, h, seed) {
  for (let i = 0; i < 3; i++)
    s.leaves(
      x,
      y + h * (0.24 + i * 0.27),
      z,
      h * (0.14 - i * 0.03),
      34,
      i % 2 ? '#33623a' : '#3f7040',
      { seed: seed + i, size: h * 0.055, flat: 1.7, sway: 0.15 },
    );
}

export const sandstone = {
  theme: {
    stone: '#a4492f',
    stone2: '#cf8156',
    paving: '#b27a5a',
    roof: '#efe3cf',
    gold: '#e6a83c',
    banner: '#0f5a44',
    emblem: 'leaf',
    bloom: '#e8308c',
    bloom2: '#ff7ac0',
    leaf: '#7f9a36',
    leaf2: '#a8a83c',
    vine: '#4fdcff',
    vine2: '#c6e04a',
    facet: '#c9603f',
    crystal: '#4fd0ff',
    wood: '#7a4a2a',
    ground: '#54782f',
    post: 'onion',
  },
  scale: 1.12,
  build(s, t) {
    // An open pavilion under a ribbed white dome.
    const chhatri = (x, y, z, r) =>
      s.at(x, y, z, {}, () => {
        s.paint('stone', t.stone2).prism(0, 0, 0, 8, r * 1.2, r * 1.15, r * 0.24);
        s.ring(8, r * 0.95, r * 0.24, () =>
          s.paint('stone', t.stone2).prism(0, 0, 0, 6, r * 0.1, r * 0.08, r * 1.35),
        );
        s.paint('stone', t.stone2).prism(0, r * 1.56, 0, 8, r * 1.5, r * 1.12, r * 0.2);
        s.dome(0, r * 1.74, 0, r, {
          style: 'onion',
          color: t.roof,
          kind: 'plaster',
          ribs: 12,
          finial: t.gold,
          n: 24,
        });
        s.paint('window', t.glow, { glow: 0.85 }).prism(
          0,
          r * 0.3,
          0,
          6,
          r * 0.2,
          r * 0.17,
          r * 0.5,
        );
        s.light(0, r, 0, 1.5, r * 3);
      });
    // A wall round four sides, battlements along the top, a row of lit windows in each side.
    const tier = (y, w, h, d, z, n, wh, style = 'ogee') =>
      s.at(0, y, z, {}, () => {
        s.paint('stone', t.stone).box(0, 0, 0, w, h, d, { top: 0.985 });
        s.paint('stone', t.stone2)
          .box(0, h * 0.86, 0, w * 1.005, h * 0.05, d * 1.01)
          .box(0, 0, 0, w * 1.01, 1.2, d * 1.02);
        for (const e of PAIR)
          s.merlons(-w / 2, (e * d) / 2, w / 2, (e * d) / 2, h, {
            style: 'round',
            size: 1.5,
            thick: 1,
          }).merlons((e * w) / 2, -d / 2, (e * w) / 2, d / 2, h, {
            style: 'round',
            size: 1.5,
            thick: 1,
          });
        for (let i = 0; i < n; i++) {
          const x = lerp(-w / 2 + 4, w / 2 - 4, i / (n - 1));
          if (Math.abs(x) < 15 && y < 1) continue;
          s.paint('stone', t.stone2).box(x, h * 0.2, d / 2, 4, wh * 1.5, 0.3);
          s.window(x, h * 0.28, d / 2 + 0.2, 2.5, wh, {
            style,
            color: t.glow,
            frame: t.gold,
            bars: 2,
            rows: 3,
          });
        }
      });
    tier(0, 104, 15, 44, -8, 15, 6);
    tier(15, 74, 11, 32, -10, 13, 5);
    tier(26, 48, 9, 24, -12, 9, 4.6);
    // The gatehouse: carved screens either side of a deep arch.
    s.at(0, 0, 16, {}, () => {
      s.paint('stone', t.stone).box(0, 0, 0, 34, 30, 12, { top: 0.985 });
      s.paint('stone', t.stone2).box(0, 27, 0, 34.4, 1, 12.4).box(0, 0, 0, 35, 1.4, 12.6);
      s.merlons(-17, 6, 17, 6, 30, { style: 'round', size: 1.7, thick: 1.2 });
      gate(s, t, 6, 12, 17, 'ogee');
      for (const e of PAIR) {
        for (const y of [3, 11, 19]) {
          s.paint('stone', t.stone2).box(e * 13.2, y, 6, 4.8, 6.6, 0.5);
          s.paint('stone', t.stone);
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 5; j++)
              if ((i + j) % 2)
                s.box(e * 13.2 - 1.65 + i * 1.1, y + 0.7 + j * 1.1, 6.28, 0.85, 0.85, 0.12, {
                  dark: 1,
                });
        }
        s.banner(e * 9.1, 24, 6.7, 3, 11, t.banner, { emblem: t.emblem, gold: t.gold });
        chhatri(e * 14.4, 30, 3, 3);
        cascade(s, e * 21, 15.4, 0.4, 9, 9, t.bloom, 3 + e);
      }
    });
    // Eight-sided towers at the corners of every level.
    for (const e of PAIR) {
      for (const [x, z, r, h] of [
        [52, 14, 5.4, 21],
        [52, -30, 5.4, 21],
        [37, 6, 4.2, 32],
        [37, -26, 4.2, 32],
        [24, 0, 3.4, 41],
        [24, -24, 3.4, 41],
      ]) {
        s.paint('stone', t.stone).prism(e * x, 0, z, 8, r * 1.06, r * 0.94, h);
        s.paint('stone', t.stone2);
        for (const k of [0.45, 0.72, 0.97])
          s.prism(e * x, h * k, z, 8, r * 1.05, r * 1.05, 0.6, { dark: 1 });
        s.window(e * x, h * 0.54, z + r * 0.93, r * 0.5, h * 0.13, {
          style: 'ogee',
          color: t.glow,
          frame: t.gold,
        });
        chhatri(e * x, h, z, r * 0.98);
      }
      cascade(s, e * 30, 26.4, 6.3, 16, 8, t.bloom, 11 + e);
      cascade(s, e * 44, 15.4, 14.3, 12, 7, t.bloom2, 17 + e);
      for (let i = 0; i < 5; i++)
        cypress(s, e * (24 + i * 6.4), 0, 19 + (i % 2) * 3, 9 + (i % 3) * 2, i * 7 + e);
      // Jets of water in long pools.
      s.paint('stone', t.stone2).box(e * 33, 0, 27, 26, 0.9, 6);
      s.paint('lake', '#1f7a7e').quad(
        [e * 33 - 12.4, 0.95, 29.5],
        [e * 33 + 12.4, 0.95, 29.5],
        [e * 33 + 12.4, 0.95, 24.5],
        [e * 33 - 12.4, 0.95, 24.5],
        { n: [0, 1, 0] },
      );
      for (let i = 0; i < 4; i++)
        s.part(e * 33 - 9 + i * 6, 0.9, 27, { bob: [0.5, 2.2], phase: i / 4 }, (c) =>
          c.paint('petal', '#d8f6ff', { glow: 0.3 }).prism(0, -0.6, 0, 6, 0.24, 0.05, 3.8),
        );
    }
    // The great dome on its arcade.
    s.paint('stone', t.stone2).prism(0, 35, -12, 16, 13.4, 13, 7, { smooth: true });
    s.at(0, 35, -12, {}, () =>
      s.ring(14, 13.3, 1, () =>
        s.window(0, 0, 0, 3, 5, { style: 'ogee', color: t.glow, frame: t.gold }),
      ),
    );
    s.paint('stone', t.stone2).prism(0, 42, -12, 24, 14.6, 13, 0.8, { smooth: true });
    s.dome(0, 42.8, -12, 13, {
      style: 'onion',
      color: t.roof,
      kind: 'plaster',
      ribs: 24,
      finial: t.gold,
      n: 48,
    });
    for (const a of PAIR) for (const b of PAIR) chhatri(a * 17, 35, -12 + b * 7, 2.7);
    // Paper kites at play above the roofs.
    const rand = dice(12);
    for (let i = 0; i < 7; i++)
      s.part(
        (rand() - 0.5) * 96,
        52 + rand() * 16,
        4 + rand() * 14,
        { bob: [2.5, 4 + rand() * 3], swing: [0.4, 3 + rand() * 2, 'z'], phase: rand() },
        (c) => {
          c.paint('cloth', ['#ff5f8a', '#ffb84a', '#4fb8ff', '#7fe06a'][i % 4], {
            sway: 0.4,
          }).plate(
            [
              [0, 1.7],
              [1.3, 0],
              [0, -1.7],
              [-1.3, 0],
            ],
            0,
            0,
          );
          c.paint('cloth', '#fff0d0', { sway: 1 }).tube(
            [
              [0, -1.7, 0],
              [0.4, -3, 0.2],
              [-0.3, -4.6, 0],
            ],
            0.06,
            3,
          );
        },
      );
    s.at(0, 0, -12, {}, () => halo(s, 66, 17, t.crystal));
  },
};

export const limestone = {
  theme: {
    stone: '#b3a282',
    stone2: '#d6c8a6',
    paving: '#a79a84',
    roof: '#1f7a6a',
    gold: '#e0b048',
    banner: '#0f4a44',
    emblem: 'leaf',
    bloom: '#a45fe0',
    bloom2: '#e07ad0',
    leaf: '#8fa03a',
    leaf2: '#6f8f34',
    vine: '#4fdcff',
    vine2: '#c6e04a',
    facet: '#4fa89a',
    crystal: '#4fd8ff',
    wood: '#7a4526',
    ground: '#4f7a34',
    post: 'cone',
  },
  scale: 0.96,
  wide: 158,
  build(s, t) {
    const cone = (x, y, z, r, h) => {
      s.paint('tile', t.roof).prism(x, y, z, 14, r * 1.24, 0, h, { smooth: true });
      s.paint('gold', t.gold)
        .prism(x, y + h * 0.97, z, 6, r * 0.1, 0, h * 0.16, { dark: 1 })
        .prism(x, y - 0.1, z, 14, r * 1.27, r * 1.27, 0.24, { dark: 1 });
    };
    // A round tower: lit windows, a crown of battlements on corbels, and a cone of green copper.
    const tower = (x, z, r, h, tip, { crown = true, rows = 2 } = {}) =>
      s.at(x, 0, z, {}, () => {
        s.paint('stone', t.stone).lathe(
          0,
          0,
          0,
          [
            [r * 1.16, 0],
            [r * 1.03, h * 0.12],
            [r, h],
          ],
          20,
        );
        for (let i = 0; i < rows; i++)
          s.at(0, h * (0.3 + (i * 0.52) / rows), 0, {}, () =>
            s.ring(
              5,
              r * 1.02,
              0,
              () =>
                s.window(0, 0, 0, r * 0.3, Math.min(5, h * 0.12), {
                  style: 'gothic',
                  color: t.glow,
                  frame: t.gold,
                  bars: 1,
                }),
              { turn: 0 },
            ),
          );
        if (crown) {
          s.paint('stone', t.stone2);
          s.ring(16, r * 1.08, h - r * 0.32, () =>
            s.box(0, 0, 0, r * 0.2, r * 0.36, r * 0.3, { top: 1.3 }),
          );
          s.prism(0, h, 0, 20, r * 1.24, r * 1.24, r * 0.2, { smooth: true });
          s.ring(12, r * 1.17, h + r * 0.2, () => s.box(0, 0, 0, r * 0.36, r * 0.34, r * 0.2));
        }
        if (tip) {
          const k = crown ? 0.76 : 1;
          if (crown)
            s.paint('stone', t.stone2).prism(0, h, 0, 14, r * k, r * k, r * 0.8, { smooth: true });
          cone(0, h + (crown ? r * 0.8 : 0), 0, r * k, tip);
        }
      });
    const hall = (x, z, w, h, d, n) =>
      s.at(x, 0, z, {}, () => {
        s.paint('stone', t.stone).box(0, 0, 0, w, h, d);
        s.paint('stone', t.stone2)
          .box(0, h - 0.7, 0, w + 0.7, 0.7, d + 0.7)
          .box(0, 0, 0, w + 0.8, 1.6, d + 0.8);
        s.gable(0, h, 0, w, d, d * 0.58, {
          color: t.roof,
          edge: t.gold,
          end: t.stone,
          kind: 'tile',
        });
        for (let i = 0; i < n; i++)
          s.window(
            lerp(-w / 2 + 3, w / 2 - 3, n > 1 ? i / (n - 1) : 0.5),
            h * 0.42,
            d / 2 + 0.1,
            2,
            h * 0.36,
            { style: 'gothic', color: t.glow, frame: t.gold },
          );
      });
    // The gate between two broad towers.
    s.paint('stone', t.stone).box(0, 0, 12, 24, 27, 14);
    s.paint('stone', t.stone2).box(0, 26, 12, 24.6, 1, 14.6);
    s.merlons(-12, 19, 12, 19, 27, { size: 1.5, thick: 1.1 });
    s.at(0, 0, 0, {}, () => gate(s, t, 19.1, 10.5, 15, 'gothic'));
    s.paint('stone', t.stone2).lathe(0, 0, 0, [[0, 0]], 3);
    s.at(0, 18.2, 19.5, { tilt: Math.PI / 2 }, () =>
      s.paint('stone', t.stone2).prism(0, 0, 0, 6, 1.9, 1.5, 0.6),
    );
    for (const e of PAIR) {
      tower(e * 18, 14, 8.4, 33, 0);
      s.banner(e * 10.6, 21, 20.4, 3, 12, t.banner, { emblem: t.emblem, gold: t.gold });
      s.banner(e * 18, 25, 23.4, 3.4, 13, t.banner, { emblem: t.emblem, gold: t.gold });
      cascade(s, e * 26, 28, 15, 6, 16, t.bloom, 5 + e, false);
      cascade(s, e * 12.4, 25.5, 19.6, 3, 11, t.bloom, 9 + e, false);
      // Wings stepping down on either hand, propped by flying buttresses.
      hall(e * 39, 4, 34, 21, 15, 7);
      hall(e * 64, 0, 22, 14, 12, 5);
      for (let i = 0; i < 4; i++) {
        const x = e * (28 + i * 7.6);
        s.paint('stone', t.stone2).box(x, 0, 19, 1.7, 13 - i, 2.4, { top: 0.8 });
        s.paint('gold', t.gold).prism(x, 13 - i, 19, 4, 0.9, 0, 2.8, { turn: Math.PI / 4 });
        s.paint('stone', t.stone2).tube(
          [
            [x, 17, 11.4],
            [x, 16.4, 13.6],
            [x, 14.4, 16.2],
            [x, 11.5 - i, 18.6],
          ],
          0.85,
          4,
          { smooth: false },
        );
      }
      tower(e * 54, 10, 4.4, 26, 13, { rows: 1 });
      tower(e * 76, 4, 4, 19, 11, { rows: 1 });
      tower(e * 28, -4, 3.6, 38, 15);
      tower(e * 12, -16, 3.4, 47, 16);
      tower(e * 46, -8, 3, 29, 12, { crown: false, rows: 1 });
      s.part(e * 18, 40, 14, {}, (c) => {
        c.paint('metal', '#8f8a80').prism(0, -7, 0, 6, 0.16, 0.1, 13);
        c.paint('cloth', t.banner, { sway: 0 });
        for (let i = 0; i < 6; i++) {
          c.paint('cloth', t.banner, { phase: e > 0 ? 0.2 : 0.6 });
          const at = (k) => [
            [(k / 6) * 6, 5.6 - k * 0.12, 0],
            [(k / 6) * 6, 3 + k * 0.12, 0],
          ];
          const [a, b] = at(i),
            [d, f] = at(i + 1);
          for (const [p, v] of [
            [a, i],
            [b, i],
            [f, i + 1],
            [a, i],
            [f, i + 1],
            [d, i + 1],
          ])
            c.point(p, [0, 0, 1], 1, v / 6);
        }
      });
    }
    // The keep: eight sides, buttressed, under a tall green spire.
    s.paint('stone', t.stone).prism(0, 0, -10, 8, 15, 13.4, 46, { turn: Math.PI / 8 });
    s.at(0, 0, -10, {}, () => {
      s.ring(8, 13.1, 0, (i) => {
        for (const y of [22, 34])
          s.window(0, y, 0.3, 3.4, 8, { style: 'gothic', color: t.glow, frame: t.gold, bars: 2 });
        s.paint('gold', t.gold).box(0, 45.4, 0, 10.6, 0.5, 0.9, { dark: 1 });
      });
      s.ring(
        8,
        14.2,
        0,
        () => {
          s.paint('stone', t.stone2).box(0, 0, 0, 1.8, 47, 1.8, { top: 0.8 });
          cone(0, 47, 0, 1.15, 6);
        },
        { turn: Math.PI / 8 },
      );
      s.paint('tile', t.roof).prism(0, 46, 0, 8, 14.4, 5.4, 13, { turn: Math.PI / 8 });
      s.paint('stone', t.stone2).prism(0, 58, 0, 8, 5, 5, 6, { turn: Math.PI / 8 });
      s.ring(8, 4.75, 58.6, () =>
        s.window(0, 0, 0, 1.5, 4.2, { style: 'gothic', color: t.glow, frame: t.gold, bars: 1 }),
      );
      cone(0, 64, 0, 5, 24);
      halo(s, 78, 15, '#58dcff', { beam: 26 });
    });
  },
};

export const crystal = {
  theme: {
    stone: '#7f94a4',
    stone2: '#cfdde6',
    paving: '#8f9caa',
    roof: '#7fb4cc',
    gold: '#c9dbe6',
    glow: '#2fb4e0',
    banner: '#1f6f9a',
    emblem: 'diamond',
    bloom: '#a86af0',
    bloom2: '#e08af0',
    leaf: '#8f9f3a',
    leaf2: '#b48ae6',
    vine: '#4fe0ff',
    vine2: '#c6e04a',
    facet: '#7fdcff',
    crystal: '#6fe4ff',
    wood: '#6a5240',
    ground: '#4d7a3c',
    post: 'crystal',
    crown: 'spire',
    arch: 'round',
    trim: 'rune',
  },
  scale: 1.06,
  build(s, t) {
    // A cut shaft of crystal with a long point, held in silver ribs.
    const shard = (x, z, r, h, tip, glow, i) => {
      const phase = Math.abs(Math.sin(x * 1.7 + z + i));
      s.paint('crystal', t.crystal, { glow, phase }).prism(x, 0, z, 6, r * 1.05, r * 0.86, h, {
        turn: i,
      });
      s.prism(x, h, z, 6, r * 0.86, 0, tip, { turn: i });
      s.paint('metal', '#e6f0f6');
      for (let k = 0; k < 6; k++) {
        const a = i + (k / 6) * TAU,
          p = (q) => [x + Math.sin(a) * r * q, z + Math.cos(a) * r * q];
        const [ax, az] = p(1.06),
          [bx, bz] = p(0.87);
        s.tube(
          [
            [ax, 0, az],
            [bx, h, bz],
            [x, h + tip, z],
          ],
          Math.max(0.1, r * 0.05),
          4,
          { smooth: false },
        );
      }
      s.prism(x, h * 0.62, z, 6, r * 0.98, r * 0.98, r * 0.2, { turn: i, dark: 1 });
    };
    // Pointed glass halls between silver frames, bright inside.
    const porch = (x, z, w, h, turn = 0) =>
      s.at(x, 0, z, { turn }, () => {
        s.paint('plaster', t.stone2).plate(archLine(w * 1.34, h * 1.24, 'gothic', 9), 0, w * 0.9);
        s.window(0, 0, w * 0.45 + 0.15, w, h, {
          style: 'gothic',
          color: t.glow,
          frame: '#f2f8fc',
          bars: 3,
          rows: 4,
          power: 2.4,
        });
        s.paint('metal', '#eef6fa').tube(
          archLine(w * 1.36, h * 1.26, 'gothic', 9).map(([px, py]) => [px, py, w * 0.46]),
          0.34,
          5,
        );
        s.paint('crystal', t.crystal, { glow: 0.7, phase: 0.5 }).prism(
          0,
          h * 1.22,
          w * 0.3,
          5,
          0.7,
          0,
          4.5,
        );
      });
    shard(0, -8, 8.4, 58, 25, 0.62, 0.2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5;
      shard(Math.sin(a) * 11, -8 + Math.cos(a) * 9, 4.4, 40 + (i % 3) * 6, 17, 0.5, i);
    }
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.28;
      shard(
        Math.sin(a) * 21,
        -8 + Math.cos(a) * 15,
        3.3,
        24 + ((i * 5) % 4) * 4.5,
        12,
        0.42,
        i * 1.3,
      );
    }
    porch(0, 14, 13, 21);
    for (const e of PAIR) {
      porch(e * 13.6, 10, 8, 14, e * 0.24);
      porch(e * 25, 5, 7, 11, e * 0.42);
      for (const [x, z, r, h, tip] of [
        [34, -2, 3.6, 25, 13],
        [42, 3, 2.7, 17, 10],
        [50, -6, 3, 20, 11],
        [59, 2, 2.2, 11, 8],
        [40, -20, 3.2, 27, 13],
        [66, -8, 2, 8, 7],
      ])
        shard(e * x, z, r, h, tip, 0.42, x);
      // Winter gardens under faceted domes.
      s.paint('plaster', t.stone2).prism(e * 50, 0, 12, 12, 7.4, 7.4, 1.4);
      s.dome(e * 50, 1.4, 12, 7, {
        color: '#a9ecff',
        kind: 'glass',
        ribs: 0,
        finial: '#e6f4fa',
        n: 12,
      });
      s.paint('metal', '#eaf3f8');
      for (let k = 0; k < 6; k++)
        s.at(e * 50, 1.4, 12, { turn: (k / 6) * Math.PI }, () =>
          s.tube(
            Array.from({ length: 13 }, (_, i) => [
              Math.cos((i / 12) * Math.PI) * 7.05,
              Math.sin((i / 12) * Math.PI) * 7.05,
              0,
            ]),
            0.13,
            4,
          ),
        );
      s.leaves(e * 50, 4, 12, 3.4, 90, '#5f9a3f', { seed: 5, size: 0.7 });
      s.light(e * 50, 4, 12, 1.2, 9);
      // Lines of light along the paths.
      s.paint('rune', t.vine, { glow: 0.8 }).tube(
        [
          [e * 7, 0.2, 40],
          [e * 9, 0.2, 28],
          [e * 20, 0.2, 21],
          [e * 44, 0.2, 22],
          [e * 66, 0.2, 12],
        ],
        0.2,
        4,
      );
      for (let k = 0; k < 5; k++) {
        const x = e * (12 + k * 12);
        s.paint('crystal', t.crystal, { glow: 0.8, phase: k / 5 })
          .prism(x, 0, 27 - k * 2, 5, 0.9, 0.7, 3.6)
          .prism(x, 3.6, 27 - k * 2, 5, 0.7, 0, 2.6);
      }
    }
    s.at(0, 0, -8, {}, () => {
      halo(s, 52, 26, '#58e4ff');
      halo(s, 72, 15, '#8af0ff', { beam: 46 });
    });
    // Motes of crystal circling the tallest tower.
    for (let i = 0; i < 9; i++)
      s.part(
        0,
        44 + (i % 3) * 9,
        -8,
        { track: [26 + (i % 3) * 4, 24 + (i % 2) * 5, 0, 2, 2, 40 + (i % 4) * 9], phase: i / 9 },
        (c) =>
          c
            .paint('crystal', '#b8f6ff', { glow: 1, phase: i / 9 })
            .prism(0, 0, 0, 5, 0.7, 0, 2)
            .at(0, 0, 0, { tilt: Math.PI }, () => c.prism(0, 0, 0, 5, 0.7, 0, 1.3)),
      );
  },
};

export const titanium = {
  theme: {
    stone: '#8f98a2',
    stone2: '#d5dade',
    paving: '#b3b9c0',
    roof: '#4f8fae',
    gold: '#d5dce2',
    glow: '#2394c8',
    banner: '#1f6f9a',
    emblem: 'diamond',
    bloom: '#ee7ab4',
    bloom2: '#b07af0',
    leaf: '#8fa53a',
    leaf2: '#ee9ac0',
    vine: '#4fe0ff',
    vine2: '#c6e04a',
    facet: '#5fc8ee',
    crystal: '#5fd8ff',
    wood: '#8a6a50',
    ground: '#4d7f38',
    post: 'fin',
    crown: 'deco',
    arch: 'round',
    trim: 'rune',
  },
  scale: 0.94,
  wide: 162,
  build(s, t) {
    const steel = '#cfd4da',
      bend = (p, q, r, k) =>
        p.map((v, i) => (1 - k) ** 2 * v + 2 * k * (1 - k) * q[i] + k * k * r[i]);
    // A broad band of metal sweeping up from p, over q and down to r; its edge is a line of light.
    const band = (p, q, r, wide, { taper = 0.35, tint = steel, light = true } = {}) => {
      const n = 26,
        rows = Array.from({ length: n + 1 }, (_, i) => {
          const k = i / n,
            c = bend(p, q, r, k),
            a = bend(p, q, r, Math.max(0, k - 0.02)),
            b = bend(p, q, r, Math.min(1, k + 0.02)),
            along = b.map((v, j) => v - a[j]),
            l = Math.hypot(...along) || 1,
            up = [-along[1] / l, along[0] / l, 0],
            half = (wide / 2) * (1 - taper * Math.abs(k * 2 - 1) ** 1.5);
          return { c, up: up[1] < 0 ? up.map((v) => -v) : up, half };
        }),
        put = ({ c, up, half }, e, lift, normal) =>
          s.point([c[0] + up[0] * lift, c[1] + up[1] * lift, c[2] + e * half], normal);
      s.paint('metal', tint);
      for (let i = 0; i < n; i++) {
        const [a, b] = [rows[i], rows[i + 1]];
        // Bowed across, so it catches the light like a shell.
        for (const [e, f, h, g] of [
          [1, 0.4, 0, 0.9],
          [0.4, -0.4, 0.9, 0.9],
          [-0.4, -1, 0.9, 0],
        ]) {
          const tilt = (row, v) => [row.up[0], row.up[1], v * 0.75];
          for (const [row, v, lift] of [
            [a, e, h],
            [b, e, h],
            [b, f, g],
            [a, e, h],
            [b, f, g],
            [a, f, g],
          ])
            put(row, v, lift, tilt(row, v));
        }
        for (const e of [1, -1])
          for (const [row, lift] of [
            [a, 0],
            [b, 0],
            [b, -1.2],
            [a, 0],
            [b, -1.2],
            [a, -1.2],
          ])
            put(row, e, lift, [0, 0.1, e]);
      }
      if (light)
        s.paint('rune', t.vine, { glow: 0.75, phase: Math.abs(p[0] * 0.01) % 1 }).tube(
          rows.map(({ c, up, half }) => [
            c[0] - up[0] * 0.6,
            c[1] - up[1] * 0.6,
            c[2] + half + 0.1,
          ]),
          0.22,
          4,
        );
    };
    // A curved horn with a slit of blue glass up its front.
    const horn = (x, z, r, h, lean, base = 0) => {
      const n = 14,
        row = (i) => {
          const k = i / n;
          return {
            x: x + lean * k ** 2.1,
            y: base + h * k,
            w: r * (1 - k) ** 0.72 * (1 + 0.35 * Math.sin(k * 3.1)),
          };
        };
      for (let i = 0; i < n; i++) {
        const a = row(i),
          b = row(i + 1),
          ringOf = ({ x: cx, y, w }) => [
            [cx - w, y, z],
            [cx - w * 0.32, y, z + w * 0.85],
            [cx + w * 0.32, y, z + w * 0.85],
            [cx + w, y, z],
            [cx, y, z - w * 0.9],
          ],
          p = ringOf(a),
          q = ringOf(b);
        for (let k = 0; k < 5; k++) {
          const m = (k + 1) % 5;
          if (k === 1) s.paint('window', t.glow, { glow: 0.8, phase: 0.4 });
          else s.paint('metal', k === 0 || k === 2 ? steel : '#a9b1ba');
          s.quad(p[k], p[m], q[m], q[k]);
        }
      }
    };
    // Glass halls under the wings.
    const vault = (x, z, w, h, d) => {
      s.at(x, 0, z, {}, () => {
        s.window(0, 0, d / 2, w, h, {
          style: 'round',
          color: '#1f86bc',
          frame: steel,
          bars: 6,
          rows: 5,
          power: 2,
        });
        s.paint('tower', '#7fd0ee', { phase: 0.3 });
        const arch = Array.from({ length: 13 }, (_, i) => [
          Math.cos((i / 12) * Math.PI) * w * 0.5,
          Math.sin((i / 12) * Math.PI) * h,
        ]);
        for (let i = 0; i < 12; i++)
          s.quad(
            [arch[i + 1][0], arch[i + 1][1], d / 2],
            [arch[i][0], arch[i][1], d / 2],
            [arch[i][0], arch[i][1], -d / 2],
            [arch[i + 1][0], arch[i + 1][1], -d / 2],
          );
      });
    };
    vault(0, 2, 40, 27, 22);
    band([-30, 0, 15], [0, 66, 13], [30, 0, 15], 7, { light: true });
    band([-23, 0, 17], [0, 52, 15], [23, 0, 17], 4, { tint: '#e2e6ea' });
    for (const e of PAIR) {
      vault(e * 37, 0, 30, 14, 16);
      vault(e * 62, 0, 20, 8, 12);
      // Wings laid one over the next, out to the edges of the terrace.
      band([e * 58, 0, 13], [e * 16, 58, 8], [e * -16, 24, 0], 10);
      band([e * 76, 0, 7], [e * 34, 48, 3], [e * 2, 34, -8], 12);
      band([e * 52, 0, 17], [e * 34, 34, 13], [e * 12, 0, 18], 6, { tint: '#e2e6ea' });
      band([e * 80, 0, 13], [e * 60, 24, 10], [e * 40, 0, 15], 5);
      band([e * 70, 0, -12], [e * 30, 62, -14], [e * -10, 40, -14], 11, { light: false });
      horn(e * 15, -8, 5, 58, e * 5, 6);
      horn(e * 27, -6, 4.6, 46, e * 9, 4);
      horn(e * 45, -4, 4, 36, e * 10, 0);
      horn(e * 73, -2, 3.2, 25, e * 7, 0);
      for (let i = 0; i < 5; i++) {
        const x = e * (20 + i * 12);
        s.leaves(x, 3.4, 25 - i, 2.6, 80, i % 2 ? t.leaf2 : '#5f8f3a', { seed: i + 3, size: 0.5 });
        s.paint('bark', '#6a5040').prism(x, 0, 25 - i, 6, 0.3, 0.2, 2.6);
        s.paint('stone', t.stone2).prism(x, 0, 25 - i, 14, 3, 2.8, 0.9, { smooth: true });
      }
      s.paint('rune', t.vine, { glow: 0.8 }).tube(
        [
          [e * 8, 0.3, 40],
          [e * 8, 1.4, 30],
          [e * 10, 2.4, 22],
        ],
        0.24,
        4,
      );
    }
    horn(0, -10, 8.6, 88, 0, 8);
    // The pillar of light in the hall, with rings rising round it.
    s.paint('rune', '#8af0ff', { glow: 0.95 }).prism(0, 0, 14.6, 8, 0.6, 0.6, 21, { dark: 1 });
    for (let i = 0; i < 3; i++)
      s.part(
        0,
        7 + i * 5,
        14.6,
        { spin: [0, 0.08 + i * 0.03, 0], bob: [1, 5 + i], phase: i / 3 },
        (c) =>
          c.paint('holo', '#8af0ff', { glow: 0.8 }).tube(
            Array.from({ length: 28 }, (_, k) => [
              Math.sin((k / 28) * TAU) * (3.4 - i * 0.5),
              0,
              Math.cos((k / 28) * TAU) * (3.4 - i * 0.5),
            ]),
            0.13,
            4,
            { close: true },
          ),
      );
    s.at(0, 0, -10, {}, () => halo(s, 80, 21, '#58dcff', { beam: 40 }));
  },
};

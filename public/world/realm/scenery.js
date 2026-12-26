import { landmarkFor } from './landmarks.js';
import { FEATURES } from './country.js';
import { floatingIsland } from './realm-scene.js';

// Scenery that can be stood anywhere by hand (the World Builder's): what the realm's gardens are
// built round, and water to go with it. Each: { name, build(s) } about the middle of its base, its
// front to +z, in metres.

const TAU = Math.PI * 2;
const theme = (city) => landmarkFor(city).theme;
const ROCK = '#7d786f',
  WATER = '#4fb4d8';

// A pool of clear water with stones round its edge.
function pool(s, rx, rz, stones, seed = 1) {
  s.paint('lake', '#1f6a6e');
  const n = 28,
    rim = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU,
        k = 1 + Math.sin(a * 3 + seed) * 0.06 + Math.sin(a * 5 + seed * 2) * 0.04;
      return [Math.sin(a) * rx * k, 0.06, Math.cos(a) * rz * k];
    });
  rim.forEach((p, i) => s.tri([0, 0.06, 0], p, rim[(i + 1) % n], { n: [0, 1, 0] }));
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * TAU + 0.1;
    s.boulder(
      Math.sin(a) * rx * 1.04,
      -0.12,
      Math.cos(a) * rz * 1.04,
      0.34 + (i % 3) * 0.13,
      0.26 + (i % 4) * 0.09,
      0.36 + (i % 2) * 0.12,
      i + seed * 7,
      { color: i % 3 ? ROCK : '#8f8a80', detail: 1 },
    );
  }
}
const reeds = (s, spots) =>
  spots.forEach(([x, z, h], i) => {
    s.tuft(x, -0.05, z, h, '#5f8a3a', { seed: i + 3, count: 13, wide: 0.05 });
    if (i % 2) s.leaves(x + 0.3, 0.2, z, 0.34, 26, '#4f7f38', { seed: i, size: 0.2, flat: 0.7 });
  });

export const SCENERY = {
  waterfall: {
    name: 'Rock waterfall',
    build(s) {
      // A cliff in steps, wider at its foot, with the water let down the middle of it.
      const rows = [
        [0, -3.1, 4.6, 1.6, 2.2],
        [1.3, -3.4, 3.9, 1.7, 2],
        [2.8, -3.7, 3.2, 1.8, 1.8],
        [4.3, -3.9, 2.4, 1.6, 1.6],
      ];
      rows.forEach(([y, z, wide, high, deep], row) => {
        const n = 7 - row;
        for (let i = 0; i < n; i++) {
          const u = n > 1 ? i / (n - 1) - 0.5 : 0,
            middle = Math.abs(u) < 0.12;
          s.boulder(
            u * wide * 2,
            y,
            z - Math.abs(u) * 0.6 - (middle ? 0.5 : 0),
            1.25 + ((i * 7 + row) % 3) * 0.2,
            high * (0.9 + ((i + row) % 3) * 0.14),
            deep,
            row * 11 + i + 2,
            { color: (i + row) % 3 ? ROCK : '#8b857a', detail: 2 },
          );
        }
      });
      for (const [x, y, z, r] of [
        [-3.6, 1.6, -2.6, 0.7],
        [3.7, 1.5, -2.7, 0.75],
        [-2.4, 4, -3.2, 0.6],
        [2.5, 3.8, -3.3, 0.55],
        [0.2, 6.2, -4.4, 0.8],
        [-4.6, 0.6, -1.6, 0.6],
      ])
        s.leaves(x, y, z, r, 60, '#4c7d38', { seed: x * 3 + y, size: 0.24, flat: 0.7 });
      pool(s, 3.9, 3, 17);
      const { fall } = {
        fall: (x, w, top, z) =>
          s.waterfall(
            [
              [x, top, z - 1.1],
              [x, top - 0.02, z - 0.4],
              [x, top - 0.3, z],
              [x, top * 0.55, z + 0.35],
              [x, 0.1, z + 0.6],
            ],
            w,
            { color: WATER, glow: 0.25 },
          ),
      };
      fall(0, 2.3, 5.5, -2.3);
      fall(-1.9, 0.9, 3.6, -1.9);
      fall(1.95, 0.8, 3.2, -1.9);
      reeds(s, [
        [-3.9, 1.5, 1],
        [3.8, 1.8, 0.9],
        [-3.2, 2.5, 0.8],
        [2.6, 2.9, 0.7],
      ]);
      for (const [x, z] of [
        [-1.4, 1.5],
        [1.7, 1.2],
      ])
        s.lily(x, 0.07, z, 0.3, '#f6b8cf', { seed: x });
    },
  },
  stream: {
    name: 'Garden stream',
    build(s) {
      const line = Array.from({ length: 25 }, (_, i) => {
        const z = -8 + (i / 24) * 16;
        return [Math.sin(z * 0.5) * 1.5, 0.05, z];
      });
      s.paint('earth', '#6d6152');
      s.stream(
        line.map(([x, , z]) => [x, 0.07, z]),
        (u) => 1.7 + Math.sin(u * 9) * 0.25,
        { color: WATER, glow: 0.2 },
      );
      line.forEach(([x, , z], i) => {
        for (const e of [-1, 1]) {
          if ((i * 3 + (e > 0 ? 1 : 0)) % 4 === 0) continue;
          s.boulder(
            x + e * (1.12 + ((i * 5) % 3) * 0.09),
            -0.1,
            z + ((i * 7) % 5) * 0.05,
            0.3 + ((i * 3) % 4) * 0.07,
            0.24 + ((i * 5) % 3) * 0.08,
            0.34,
            i * 2 + e + 5,
            { color: i % 3 ? ROCK : '#928c81', detail: 1 },
          );
        }
      });
      for (const i of [3, 11, 18])
        s.boulder(line[i][0] + 0.2, -0.06, line[i][2], 0.32, 0.3, 0.3, i, {
          color: ROCK,
          detail: 1,
        });
      reeds(
        s,
        [2, 6, 10, 14, 19, 22].map((i, n) => [line[i][0] + (n % 2 ? 1.6 : -1.6), line[i][2], 0.8]),
      );
    },
  },
  koi: { name: 'Koi pond', build: (s) => FEATURES.koi(s, theme('kyoto')) },
  fountain: { name: 'Marble fountain', build: (s) => FEATURES.fountain(s, theme('cordoba')) },
  beds: { name: 'Kitchen garden and rain tank', build: (s) => FEATURES.beds(s, theme('falmouth')) },
  vines: { name: 'Vineyard', build: (s) => FEATURES.vines(s, theme('yarravalley')) },
  island: {
    name: 'Floating island',
    build: (s) =>
      s.at(0, 34, 0, {}, () =>
        s.part(0, 0, 0, { bob: [0.8, 11] }, (c) =>
          floatingIsland(c, theme('legacy'), { r: 18, seed: 3, ruin: 2, falls: 2 }),
        ),
      ),
  },
};

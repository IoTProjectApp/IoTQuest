import { dice, lerp, noise, rough } from './sculpt.js';
import { CROWNS, landmarkFor } from './landmarks.js';
import { sceneFor } from './scenes.js';
import { countryTasks, feature, featureRoom, FEATURE_AT, lieOfTheLand } from './country.js';
import { SURFACE, surfaceForMesh } from '../world-materials.js';
import { bridgeX, CHASM, COURT, RIM, RISE, TERRACE } from '../landmark-places.js';

// The land the town stands on: a garden on top of a cliff above a sea of cloud, a chasm of lava to
// the north with a lit bridge over it, the city's great building on its own rock beyond, floating
// islands, and dressing for the town itself. Nothing here can be bumped into or clicked, and
// nothing the game places is moved: it is scenery around the same homes, streets and devices.

const TAU = Math.PI * 2;
// What the scene is built around, from the world the game made for this city.
export function realmPlan(model, city = 'legacy') {
  const { origin, sim } = model.community,
    landmark = landmarkFor(city),
    scene = sceneFor(city),
    rivers = [],
    box = [Infinity, -Infinity, Infinity, -Infinity],
    cover = (x, z, w, d) => {
      box[0] = Math.min(box[0], x - w / 2);
      box[1] = Math.max(box[1], x + w / 2);
      box[2] = Math.min(box[2], z - d / 2);
      box[3] = Math.max(box[3], z + d / 2);
    };
  for (const o of model.objects) {
    if (o.terrainFeature === 'river') rivers.push(o);
    if (/^(river|lake-bank|wildlife-clearing)$/.test(o.terrainFeature || ''))
      cover(o.pos[0], o.pos[2], o.size[0], o.size[2]);
  }
  // The town's own ground, and the home's.
  cover(origin.x + 72, 24, 266, 218);
  cover(0, 0, 72, 64);
  const buildings = sim.map.buildings.map((b) => ({
    building: b,
    type: b.type,
    x: b.x + origin.x,
    z: b.z + origin.z,
    w: b.w,
    d: b.d,
    // The top of its walls: where its own roof lies.
    height: Math.max(
      ...(model.roofs || [])
        .filter(
          ({ pos, size }) =>
            Math.abs(pos[0] - b.x - origin.x) < b.w / 2 &&
            Math.abs(pos[2] - b.z - origin.z) < b.d / 2 &&
            size[1] < 1,
        )
        .map(({ pos, size }) => pos[1] + size[1] / 2),
      b.height || 3,
    ),
  }));
  const head = rivers.reduce((a, b) => (a && a.pos[2] < b.pos[2] ? a : b), null);
  const plan = {
    city,
    farm: !!model.farm,
    landmark,
    scene,
    theme: {
      ...landmark.theme,
      rock: scene.rock,
      ...(!scene.magic && {
        vine: '#7f9a3e',
        vine2: '#a3b04a',
        lily: landmark.theme.bloom,
        lily2: '#f4ead8',
      }),
      ...scene.colours,
      homes: CROWNS[scene.homes] || landmark.theme.crown,
    },
    bounds: [box[0] - 14, box[1] + 14, RIM, box[3] + 16],
    // The bridge carries on from the end of a street.
    roadX: bridgeX(model.farm),
    river: head && [head.pos[0], head.pos[2] - 3],
    buildings,
    free: freeGround(model),
  };
  plan.outline = cliffEdge(plan);
  if (scene.open) plan.land = lieOfTheLand(plan);
  plan.site = [plan.roadX, RISE + TERRACE, RIM - CHASM - 74];
  return plan;
}

// The view over the garden to the city's building, and the building's name (see world3d.js).
export function realmOutlook(model) {
  const roadX = bridgeX(model.farm);
  return {
    name: landmarkFor(model.cityId).name,
    open: sceneFor(model.cityId).open,
    target: [roadX - 24, 14.2, RIM + 2],
    distance: 50,
    pitch: -0.045,
    yaw: 0.1,
  };
}
// Which square metres of open ground have nothing standing on them, so flowers do not grow through
// paths, cars or walls.
function freeGround(model) {
  const taken = new Set(),
    mark = (x, z, w, d) => {
      for (let i = Math.floor(x - w / 2); i <= Math.floor(x + w / 2); i++)
        for (let j = Math.floor(z - d / 2); j <= Math.floor(z + d / 2); j++)
          taken.add(i * 4096 + j);
    };
  for (const o of model.objects) {
    if (o.sky || o.cloud || o.actor || o.flyingBird || !o.size || o.terrainFeature === 'mountain')
      continue;
    // Rain's film on the ground and a lamp's pool of light cover nothing.
    if (o.wetFilm || o.streetLightPool) continue;
    const [w, h, d] = o.size,
      bottom = o.pos[1] - h / 2;
    if (bottom > 2.2 || o.pos[1] + h / 2 < -0.02 || o.landscapeGround) continue;
    // Lawns are what things grow on.
    if (surfaceForMesh(o) === SURFACE.grass || (Math.max(w, d) > 60 && o.pos[1] < 0)) continue;
    const angle = o.rotation?.[1] || 0,
      [x, , z] = o.pos;
    if (Math.abs(Math.sin(angle * 2)) < 0.1) {
      const quarter = Math.abs(Math.sin(angle)) > 0.5;
      mark(x, z, quarter ? d : w, quarter ? w : d);
      continue;
    }
    // One that stands at an angle covers the squares along it, not the whole box round it.
    const cos = Math.cos(angle),
      sin = Math.sin(angle),
      across = Math.ceil(w / 0.8),
      along = Math.ceil(d / 0.8);
    for (let i = 0; i <= across; i++)
      for (let j = 0; j <= along; j++) {
        const u = (i / across - 0.5) * w,
          v = (j / along - 0.5) * d;
        mark(x + u * cos + v * sin, z - u * sin + v * cos, 0, 0);
      }
  }
  for (const c of model.colliders) mark(c.x, c.z, c.w, c.d);
  // Nor on the grounds people play, train and park buses on, grass or not.
  const { sim, origin } = model.community || {};
  for (const b of sim?.map.buildings || [])
    if (/^(playground2?|football|outdoorgym|basketball|busdepot)$/.test(b.type))
      mark(b.x + origin.x, b.z + origin.z, b.w, b.d);
  return (x, z, r = 0.6) => {
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
      for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++)
        if (taken.has(i * 4096 + j)) return false;
    return true;
  };
}

const spline = (points, steps = 5) => {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p = [
      points[Math.max(0, i - 1)],
      points[i],
      points[i + 1],
      points[Math.min(points.length - 1, i + 2)],
    ];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push(
        [0, 1, 2].map(
          (k) =>
            0.5 *
            (2 * p[1][k] +
              (p[2][k] - p[0][k]) * t +
              (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t +
              (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3),
        ),
      );
    }
  }
  return [...out, points.at(-1)];
};

// --- Plants -------------------------------------------------------------------------------------

function flowerBush(s, x, y, z, size, theme, seed) {
  const rand = dice(seed * 71 + x * 3);
  s.leaves(x, y + size * 0.4, z, size, Math.round(26 + size * 26), '#3f7a35', {
    seed,
    size: 0.2 + size * 0.13,
    flat: 0.7,
    sway: 0.3,
  });
  const heads = Math.round(4 + size * 4);
  for (let i = 0; i < heads; i++) {
    const a = rand() * TAU,
      r = size * Math.sqrt(rand()) * 0.95;
    s.blossom(
      x + Math.sin(a) * r,
      y + size * (0.45 + 0.5 * Math.sqrt(1 - (r / size) ** 2)),
      z + Math.cos(a) * r,
      0.17 + size * 0.09,
      rand() > 0.3 ? theme.bloom : theme.bloom2,
      { seed: seed + i, count: size > 1.1 ? 13 : 18, glow: 0.07 },
    );
  }
}
function smallTree(s, x, y, z, h, color, seed) {
  const rand = dice(seed * 131 + 5),
    lean = (rand() - 0.5) * 0.5;
  s.paint('bark', '#5b4334').tube(
    spline(
      [
        [x, y - 0.3, z],
        [x + lean, y + h * 0.35, z + lean * 0.4],
        [x - lean * 0.4, y + h * 0.75, z],
      ],
      3,
    ),
    (k) => h * 0.055 * (1.2 - k * 0.8),
    6,
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + rand(),
      r = h * (i ? 0.26 : 0);
    s.leaves(
      x + Math.sin(a) * r,
      y + h * (0.72 + rand() * 0.18 + (i ? 0 : 0.14)),
      z + Math.cos(a) * r,
      h * 0.25,
      44,
      color,
      { seed: seed + i, size: h * 0.075, flat: 0.62 },
    );
  }
}
// The great tree: a twisted trunk on spreading roots, boughs reaching over the garden, golden leaves
// and strands of light.
function greatTree(s, x, z, theme, size = 1, strands = true) {
  s.at(x, 0, z, { scale: size }, () => {
    const rand = dice(77),
      bark = (path, r0, r1, n = 9) =>
        s
          .paint('bark', '#6a4c37')
          .tube(
            spline(path, 6),
            (k) => lerp(r0, r1, k ** 0.8) * (1 + 0.13 * Math.sin(k * 23 + r0 * 9)),
            n,
          );
    bark(
      [
        [0, -1, 0],
        [-0.6, 2.5, 0.2],
        [0.7, 6, -0.3],
        [-0.2, 9.5, 0.2],
        [1.2, 13, 0],
      ],
      2.5,
      1.15,
      12,
    );
    bark(
      [
        [-1, -1, 0.7],
        [-1.5, 3, 0.9],
        [-0.2, 7, 1],
        [-1.4, 10.4, 0.6],
        [-3.4, 13.8, 0],
      ],
      1.5,
      0.7,
    );
    bark(
      [
        [1.4, -1, 0.3],
        [1.4, 3, -0.5],
        [0.2, 6.6, -0.9],
        [1.6, 10, -0.6],
      ],
      1.2,
      0.8,
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rand() * 0.4,
        r = 5.4 + rand() * 4,
        b = a + (rand() - 0.5) * 0.9;
      bark(
        [
          [Math.sin(a) * 1.2, 2.6 + rand(), Math.cos(a) * 1.2],
          [Math.sin(a) * 2.9, 1.2, Math.cos(a) * 2.9],
          [Math.sin(b) * r * 0.7, 0.35, Math.cos(b) * r * 0.7],
          [Math.sin(b) * r, -0.7, Math.cos(b) * r],
        ],
        1.05,
        0.25,
        7,
      );
    }
    const boughs = [
      [
        [0.8, 11.4, 0],
        [5, 14.6, 1.4],
        [11, 15.6, 2.2],
        [17.6, 14.6, 2.8],
        [23, 13.2, 2],
      ],
      [
        [1.2, 12.6, 0],
        [4.6, 17.4, -2],
        [10, 20.6, -3.4],
        [15.6, 21, -3.6],
      ],
      [
        [-0.4, 12, 0],
        [-4.8, 16, 1.6],
        [-10.6, 17.4, 3],
        [-15, 16.6, 3.8],
      ],
      [
        [0, 11.6, 0.2],
        [0.6, 14.4, 5],
        [2.8, 16, 9.6],
        [6.4, 15.6, 13],
      ],
      [
        [-1.4, 13, 0],
        [-3.4, 18, -3.6],
        [-7.6, 21.4, -6],
      ],
      [
        [0.6, 12.6, 0],
        [1.4, 18.6, 0.8],
        [0.4, 23.4, 0.4],
      ],
      [
        [0.4, 11.4, -0.4],
        [2.8, 14.6, -5],
        [7, 16.4, -9],
      ],
    ];
    for (const [i, path] of boughs.entries()) {
      bark(path, i < 3 ? 0.95 : 0.72, 0.16, 7);
      const line = spline(path, 6);
      line.forEach((p, j) => {
        const k = j / line.length;
        if (k < 0.3) return;
        // Twigs and their leaves, thicker towards the ends.
        for (let t = 0; t < 2; t++) {
          const a = rand() * TAU,
            r = 1.2 + rand() * 1.9,
            q = [p[0] + Math.sin(a) * r, p[1] + 0.5 + rand() * 1.7, p[2] + Math.cos(a) * r];
          if (j % 2) s.paint('bark', '#5d4431').tube([p, q], (v) => 0.13 - v * 0.09, 4);
          s.leaves(
            q[0],
            q[1],
            q[2],
            1.35 + rand() * 0.7,
            84,
            rand() > 0.35 ? theme.leaf : theme.leaf2,
            { seed: i * 50 + j * 2 + t, size: 0.25, flat: 0.62, sway: 0.55 },
          );
        }
        if (strands && k < 0.95)
          for (let t = 0; t < 2; t++)
            s.strand(
              p[0] + (rand() - 0.5) * 2.2,
              p[1] - 0.1,
              p[2] + (rand() - 0.5) * 2.2,
              2.4 + rand() * 5.4,
              rand() > 0.34 ? theme.vine : theme.vine2,
              { seed: i * 31 + j * 3 + t, size: 0.115 },
            );
      });
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      flowerBush(
        s,
        Math.sin(a) * (5 + (i % 3)),
        0,
        Math.cos(a) * (5 + (i % 3)),
        0.9 + (i % 2) * 0.4,
        theme,
        i + 3,
      );
    }
    if (s.shine < 1) return;
    s.crystals(3.8, 0.1, 3.4, 1.7, 3, { color: theme.crystal });
    s.crystals(-4.2, 0.1, 4, 1.2, 4, { color: theme.crystal });
  });
}

// --- Holograms ----------------------------------------------------------------------------------

const ring = (r, n = 28, y = 0) =>
  Array.from({ length: n }, (_, i) => [
    Math.sin((i / n) * TAU) * r,
    y + Math.cos((i / n) * TAU) * r,
    0,
  ]);
const arc = (cx, cy, r, from, to, n = 8) =>
  Array.from({ length: n + 1 }, (_, i) => [
    cx + Math.sin(lerp(from, to, i / n)) * r,
    cy + Math.cos(lerp(from, to, i / n)) * r,
    0,
  ]);
const ICONS = {
  wifi: [
    arc(0, -0.45, 0.95, -0.8, 0.8),
    arc(0, -0.45, 0.62, -0.8, 0.8),
    arc(0, -0.45, 0.3, -0.8, 0.8),
    arc(0, -0.45, 0.06, 0, 5.2, 5),
  ],
  drop: [
    [
      [0, 0.72, 0],
      [-0.3, 0.2, 0],
      [-0.44, -0.18, 0],
      [-0.3, -0.52, 0],
      [0, -0.66, 0],
      [0.3, -0.52, 0],
      [0.44, -0.18, 0],
      [0.3, 0.2, 0],
      [0, 0.72, 0],
    ],
    arc(0, -0.2, 0.24, 1.9, 3.3, 5),
  ],
  heat: [
    [
      [-0.14, 0.62, 0],
      [-0.14, -0.2, 0],
      ...arc(0, -0.42, 0.28, -0.5, -5.78, 10),
      [0.14, -0.2, 0],
      [0.14, 0.62, 0],
      [0, 0.74, 0],
      [-0.14, 0.62, 0],
    ],
    [
      [0, 0.3, 0],
      [0, -0.42, 0],
    ],
  ],
  bolt: [
    [
      [0.16, 0.75, 0],
      [-0.34, -0.06, 0],
      [0.04, -0.06, 0],
      [-0.16, -0.75, 0],
      [0.36, 0.14, 0],
      [-0.02, 0.14, 0],
      [0.16, 0.75, 0],
    ],
  ],
  gear: [
    Array.from({ length: 33 }, (_, i) => [
      Math.sin((i / 32) * TAU) * (i % 4 < 2 ? 0.7 : 0.52),
      Math.cos((i / 32) * TAU) * (i % 4 < 2 ? 0.7 : 0.52),
      0,
    ]),
    arc(0, 0, 0.22, 0, TAU, 10),
  ],
  cross: [
    [
      [-0.2, 0.66, 0],
      [0.2, 0.66, 0],
      [0.2, 0.2, 0],
      [0.66, 0.2, 0],
      [0.66, -0.2, 0],
      [0.2, -0.2, 0],
      [0.2, -0.66, 0],
      [-0.2, -0.66, 0],
      [-0.2, -0.2, 0],
      [-0.66, -0.2, 0],
      [-0.66, 0.2, 0],
      [-0.2, 0.2, 0],
      [-0.2, 0.66, 0],
    ],
  ],
  book: [
    [
      [0, 0.42, 0],
      [-0.7, 0.56, 0],
      [-0.7, -0.44, 0],
      [0, -0.56, 0],
      [0.7, -0.44, 0],
      [0.7, 0.56, 0],
      [0, 0.42, 0],
      [0, -0.56, 0],
    ],
  ],
  shield: [
    [
      [0, 0.72, 0],
      [-0.56, 0.5, 0],
      [-0.5, -0.2, 0],
      [0, -0.74, 0],
      [0.5, -0.2, 0],
      [0.56, 0.5, 0],
      [0, 0.72, 0],
    ],
    [
      [-0.24, 0, 0],
      [-0.04, -0.24, 0],
      [0.28, 0.26, 0],
    ],
  ],
  flame: [
    [
      [0, 0.78, 0],
      [-0.16, 0.3, 0],
      [-0.46, 0, 0],
      [-0.44, -0.44, 0],
      [0, -0.7, 0],
      [0.44, -0.44, 0],
      [0.42, 0.02, 0],
      [0.18, 0.12, 0],
      [0, 0.78, 0],
    ],
    [
      [0, 0.02, 0],
      [-0.18, -0.34, 0],
      [0, -0.54, 0],
      [0.18, -0.34, 0],
      [0, 0.02, 0],
    ],
  ],
  cart: [
    [
      [-0.74, 0.46, 0],
      [-0.46, 0.46, 0],
      [-0.24, -0.24, 0],
      [0.5, -0.24, 0],
      [0.68, 0.28, 0],
      [-0.4, 0.28, 0],
    ],
    arc(-0.14, -0.52, 0.12, 0, TAU, 8),
    arc(0.42, -0.52, 0.12, 0, TAU, 8),
  ],
  chart: [
    [
      [-0.66, 0.6, 0],
      [-0.66, -0.56, 0],
      [0.7, -0.56, 0],
    ],
    [
      [-0.44, -0.2, 0],
      [-0.1, 0.16, 0],
      [0.16, -0.1, 0],
      [0.62, 0.48, 0],
    ],
  ],
  box: [
    [
      [0, 0.7, 0],
      [-0.62, 0.36, 0],
      [-0.62, -0.36, 0],
      [0, -0.7, 0],
      [0.62, -0.36, 0],
      [0.62, 0.36, 0],
      [0, 0.7, 0],
    ],
    [
      [-0.62, 0.36, 0],
      [0, 0.02, 0],
      [0.62, 0.36, 0],
    ],
    [
      [0, 0.02, 0],
      [0, -0.7, 0],
    ],
  ],
  letter: [
    [
      [-0.7, 0.44, 0],
      [0.7, 0.44, 0],
      [0.7, -0.44, 0],
      [-0.7, -0.44, 0],
      [-0.7, 0.44, 0],
      [0, -0.08, 0],
      [0.7, 0.44, 0],
    ],
  ],
  leaf: [
    [
      [0, -0.72, 0],
      [0, 0.1, 0],
      [0.42, 0.62, 0],
      [0.52, 0, 0],
      [0, -0.34, 0],
      [-0.52, 0, 0],
      [-0.42, 0.62, 0],
      [0, 0.1, 0],
    ],
  ],
  home: [
    [
      [-0.72, 0, 0],
      [0, 0.66, 0],
      [0.72, 0, 0],
    ],
    [
      [-0.5, 0.14, 0],
      [-0.5, -0.6, 0],
      [0.5, -0.6, 0],
      [0.5, 0.14, 0],
    ],
  ],
  ball: [
    arc(0, 0, 0.66, 0, TAU, 18),
    arc(-0.9, 0, 0.66, 0.8, 2.34),
    arc(0.9, 0, 0.66, -0.8, -2.34),
  ],
  diamond: [
    [
      [0, 0.72, 0],
      [-0.5, 0, 0],
      [0, -0.72, 0],
      [0.5, 0, 0],
      [0, 0.72, 0],
    ],
    [
      [0, 0.34, 0],
      [-0.24, 0, 0],
      [0, -0.34, 0],
      [0.24, 0, 0],
      [0, 0.34, 0],
    ],
  ],
};
// A sign made of light that turns gently from side to side over the thing it stands for.
export function hologram(s, x, y, z, size, icon, { color = '#4fe3ff', stem = 0, seed = 0 } = {}) {
  s.part(
    x,
    y,
    z,
    { bob: [size * 0.14, 5 + (seed % 3)], sway: [0.55, 9 + (seed % 5)], phase: (seed * 0.37) % 1 },
    (c) => {
      c.at(0, 0, 0, { scale: size }, () => {
        c.paint('holo', color, { glow: 0.95 });
        if (icon !== 'diamond') c.tube(ring(1, 32), 0.05, 4, { close: true });
        for (const line of ICONS[icon] || ICONS.wifi)
          c.tube(line, icon === 'diamond' ? 0.09 : 0.065, 4);
      });
    },
  );
  if (!stem) return;
  s.paint('holo', color, { glow: 0.45 }).tube(
    [
      [x, y - size * 1.05, z],
      [x, y - stem, z],
    ],
    size * 0.03,
    4,
  );
  for (const [r, spin] of [
    [0.9, 0.1],
    [1.4, -0.06],
  ])
    s.part(x, y - stem + 0.06, z, { spin: [0, spin, 0] }, (c) => {
      c.paint('holo', color, { glow: 0.7 });
      const gap = Array.from({ length: 20 }, (_, i) => [
        Math.sin((i / 24) * TAU) * r * size,
        0,
        Math.cos((i / 24) * TAU) * r * size,
      ]);
      c.tube(gap, size * 0.035, 4);
    });
}

// --- The land -----------------------------------------------------------------------------------

// The line of the cliff: a rectangle round everything the game placed, with ragged edges.
function cliffEdge(plan) {
  const [x0, x1, z0, z1] = plan.bounds,
    outline = [],
    push = (x, z, nx, nz) => {
      // Ragged everywhere but where the bridge meets the cliff.
      const calm = Math.min(1, Math.max(0, (Math.hypot(x - plan.roadX, z - RIM) - 10) / 22)),
        k = (rough(x * 0.05, 3, z * 0.05) - 0.45) * 20 * calm;
      outline.push([x + nx * k, z + nz * k]);
    },
    step = 7,
    corner = 26;
  const side = (ax, az, bx, bz, nx, nz) => {
    const l = Math.hypot(bx - ax, bz - az),
      n = Math.round(l / step);
    for (let i = 0; i < n; i++) push(lerp(ax, bx, i / n), lerp(az, bz, i / n), nx, nz);
  };
  const turn = (cx, cz, from) => {
    for (let i = 0; i < 5; i++) {
      const a = from + (i / 5) * (Math.PI / 2);
      push(cx + Math.cos(a) * corner, cz + Math.sin(a) * corner, Math.cos(a), Math.sin(a));
    }
  };
  side(x0 + corner, z0, x1 - corner, z0, 0, -1);
  turn(x1 - corner, z0 + corner, -Math.PI / 2);
  side(x1, z0 + corner, x1, z1 - corner, 1, 0);
  turn(x1 - corner, z1 - corner, 0);
  side(x1 - corner, z1, x0 + corner, z1, 0, 1);
  turn(x0 + corner, z1 - corner, Math.PI / 2);
  side(x0, z1 - corner, x0, z0 + corner, -1, 0);
  turn(x0 + corner, z0 + corner, Math.PI);
  return outline;
}
function plateau(s, { outline, theme, scene }) {
  // Slightly under the game's own ground, which covers most of it.
  s.land(outline, () => -0.17, 62, {
    narrow: 0.86,
    color: theme.rock,
    top: theme.ground,
    seed: 2,
    rings: 8,
    veins: scene.lava ? 0.35 : 0,
  });
}

// Lava at the bottom of the chasm, between broken black rocks.
function chasm(s, plan) {
  const x0 = plan.roadX - 150,
    x1 = plan.roadX + 150,
    z0 = RIM - CHASM - 40,
    z1 = RIM + 10;
  // It cools and sinks under the clouds at both ends of the canyon.
  const strips = 48,
    across = (i) => {
      const k = Math.abs((i / strips) * 2 - 1);
      return {
        x: lerp(x0, x1, i / strips),
        y: -36 - 34 * k ** 5,
        heat: Math.max(0, 1 - k ** 3 * 1.3),
      };
    };
  for (let i = 0; i < strips; i++) {
    const a = across(i),
      b = across(i + 1);
    s.paint('lava', '#ff6a1c', { glow: (a.heat + b.heat) / 2 });
    s.quad([a.x, a.y, z1], [b.x, b.y, z1], [b.x, b.y, z0], [a.x, a.y, z0], { n: [0, 1, 0] });
  }
  const rand = dice(9);
  for (let i = 0; i < 90; i++) {
    const x = plan.roadX + (rand() - 0.5) * 230,
      z = lerp(z0 + 44, z1 - 12, rand()),
      r = 3 + rand() * 9;
    s.boulder(
      x,
      -36.5 + rand() * 1.5,
      z,
      r,
      r * (0.3 + rand() * 0.8),
      r * (0.7 + rand() * 0.5),
      i + 1,
      { color: '#2c2530', detail: 1, kind: 'earth' },
    );
  }
  // Shelves of rock stepping down both walls, seamed with fire.
  for (let i = 0; i < 26; i++) {
    const far = i % 2,
      x = lerp(plan.roadX - 120, plan.roadX + 120, (i + rand()) / 26);
    if (Math.abs(x - plan.roadX) < 7) continue;
    const z = far ? RIM - CHASM + 6 + rand() * 4 : RIM - 4 - rand() * 4,
      r = 6 + rand() * 7;
    s.paint('rock', '#4a3b48', { glow: 1 });
    s.at(x, -30 + rand() * 13, z, { turn: rand() * 3 }, () =>
      s.prism(0, -14, 0, 7, r * 1.3, r * 0.8, 14, { dark: 0.5 }),
    );
  }
}

// Pointed arches on tall piers, gilded, with a lantern over every pier.
// The opening under one span, from the foot of one pier over to the next: pointed for gothic towns,
// drawn up to a tip for domed ones, round for the rest.
function spanArch(style, half, deep) {
  const n = style === 'gothic' ? 12 : 16,
    spring = -Math.max(2.8 + half, 6);
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n,
      side = t < 0.5 ? -1 : 1,
      u = t < 0.5 ? t * 2 : (1 - t) * 2;
    if (style === 'gothic') {
      const ang = (u * Math.PI) / 3;
      return [
        side * (2 * half * Math.cos(ang) - half),
        -deep + (Math.sin(ang) / 0.866) * (deep - 2.8),
      ];
    }
    // Straight up from the foot, then over.
    if (!k || k === n) return [side * half, -deep];
    const ang = (((u * n) / 2 - 1) / (n / 2 - 1)) * (Math.PI / 2),
      rise = Math.sin(ang) + (style === 'ogee' ? 0.16 * Math.max(0, Math.sin(ang) - 0.8) * 5 : 0),
      top = style === 'ogee' ? 1.16 : 1;
    return [side * half * Math.cos(ang), spring + (rise / top) * (-2.8 - spring)];
  });
}

function bridge(s, plan) {
  const { theme, roadX } = plan,
    spans = 7,
    long = CHASM / spans,
    wide = 10,
    deep = 15,
    // The lines along it: gilded, or of light.
    trim = () =>
      theme.trim === 'rune'
        ? s.paint('rune', theme.vine, { glow: 0.8 })
        : s.paint('gold', theme.gold);
  s.at(roadX, 0, RIM, {}, () => {
    for (let i = 0; i < spans; i++) {
      const lift = (k) => RISE * Math.min(1, Math.max(0, k)),
        a = i / spans,
        b = (i + 1) / spans,
        half = long / 2 - 1.5,
        arch = spanArch(theme.arch, half, deep);
      const outline = [
        [-long / 2, lift(a) - 0.2],
        [-long / 2, -deep],
        ...arch.map(([x, y]) => [x, y + lift((a + b) / 2)]),
        [long / 2, -deep],
        [long / 2, lift(b) - 0.2],
      ];
      s.at(0, 0, -long * (i + 0.5), { turn: Math.PI / 2 }, () => {
        s.paint('stone', theme.stone).plate(outline, wide / 2, wide);
        // Gilded edges on both faces, and light under every arch.
        trim();
        for (const f of [-1, 1]) {
          s.tube(
            arch.map(([x, y]) => [x, y + lift((a + b) / 2), f * (wide / 2 + 0.08)]),
            0.16,
            4,
            { smooth: false },
          );
          s.tube(
            [
              [-long / 2, lift(a) - 1.5, f * (wide / 2 + 0.08)],
              [long / 2, lift(b) - 1.5, f * (wide / 2 + 0.08)],
            ],
            0.12,
            4,
            { smooth: false },
          );
          s.tube(
            [
              [-long / 2, lift(a) + 1.15, f * (wide / 2 + 0.1)],
              [long / 2, lift(b) + 1.15, f * (wide / 2 + 0.1)],
            ],
            0.14,
            4,
            { smooth: false },
          );
          s.tube(
            [
              [-1.1, lift((a + b) / 2) - 2.1, f * (wide / 2 + 0.1)],
              [0, lift((a + b) / 2) - 0.8, f * (wide / 2 + 0.1)],
              [1.1, lift((a + b) / 2) - 2.1, f * (wide / 2 + 0.1)],
            ],
            0.08,
            4,
            { smooth: false },
          );
          // Parapet of small openings.
          s.paint('stone', theme.stone2);
          for (let k = 0; k < 7; k++) {
            const u = (k + 0.5) / 7;
            s.box(
              lerp(-long / 2, long / 2, u),
              lerp(lift(a), lift(b), u) - 0.2,
              f * (wide / 2 - 0.25),
              long / 7 - 0.7,
              1.3,
              0.4,
              { dark: 0.9 },
            );
          }
          trim();
          s.light(-half * 0.72, lift(a) - 9, f * 1.5, 2.4, 9).light(
            half * 0.72,
            lift(b) - 9,
            f * 1.5,
            2.4,
            9,
          );
        }
        s.paint('stone', theme.paving).quad(
          [-long / 2, lift(a) - 0.12, wide / 2 - 0.4],
          [long / 2, lift(b) - 0.12, wide / 2 - 0.4],
          [long / 2, lift(b) - 0.12, -wide / 2 + 0.4],
          [-long / 2, lift(a) - 0.12, -wide / 2 + 0.4],
        );
      });
    }
    for (let i = 0; i <= spans; i++) {
      const y = (RISE * i) / spans;
      for (const e of [-1, 1])
        s.at(e * (wide / 2 + 0.2), 0, -long * i, {}, () => {
          s.paint('stone', theme.stone);
          s.prism(0, -40, 0, 4, 2.6, 1.9, 26, { turn: Math.PI / 4, dark: 0.4 });
          s.prism(0, -14, 0, 4, 1.9, 1.35, 14 + y + 1.9, { turn: Math.PI / 4 });
          s.paint('gold', theme.gold).prism(0, y + 1.9, 0, 4, 1.65, 1.65, 0.3, {
            turn: Math.PI / 4,
            dark: 1,
          });
          for (const h of [-13.6, -4])
            s.prism(0, h, 0, 4, 2.0 - (h + 14) * 0.02, 2.0 - (h + 14) * 0.02, 0.26, {
              turn: Math.PI / 4,
              dark: 1,
            });
          if (i === 0 || i === spans)
            s.at(0, y + 2.2, 0, { scale: 2 }, () => theme.post(s, 0, 0, 0, 1.9, theme));
          else s.lantern(0, y + 2.2, 0, 2.1, { gold: theme.gold, reach: 9 });
        });
    }
  });
}

// The rock across the chasm, terraced and planted, that carries the city's building.
function massif(s, plan) {
  const { theme, roadX } = plan,
    cz = RIM - CHASM - 70,
    outline = Array.from({ length: 56 }, (_, i) => {
      const a = (i / 56) * TAU,
        x = Math.sin(a),
        z = Math.cos(a),
        front = Math.max(0, z),
        k = 1 + (rough(x * 2.2 + 4, 2, z * 2.2) - 0.45) * 0.34 * (1 - front ** 6);
      return [roadX + x * 112 * k, cz + z * (z > 0 ? 70 : 62) * k];
    });
  const top = (x, z, k) =>
    RISE - Math.max(0, k - 0.86) * 24 * Math.min(1, Math.abs(x - roadX) / 20);
  s.land(outline, top, 74, {
    narrow: 0.62,
    color: theme.rock,
    top: theme.ground,
    seed: 5,
    rings: 11,
    veins: plan.scene.lava ? 1 : 0,
  });
  // A paved court before the doors, and a walled terrace the building stands on.
  forecourt(s, plan);
  const wide = plan.landmark.wide || 148,
    deep = 84,
    face = cz - 4 + deep / 2;
  s.at(roadX, RISE - 0.6, cz - 4, {}, () => {
    s.paint('stone', theme.stone).box(0, 0, 0, wide, TERRACE + 0.6, deep, { top: 0.985 });
    s.paint('stone', theme.paving).box(0, TERRACE + 0.5, 0, wide * 0.99, 0.12, deep * 0.98);
    s.paint('gold', theme.gold).box(0, TERRACE + 0.1, 0, wide * 0.992, 0.4, deep * 0.99, {
      dark: 1,
    });
    for (let i = 0; i <= 14; i++) {
      const x = lerp(-wide / 2, wide / 2, i / 14);
      if (Math.abs(x) < 15) continue;
      s.paint('stone', theme.stone2).box(x, 0, deep / 2, 1.6, TERRACE + 1.7, 1.6, { top: 0.9 });
      if (i % 2) s.lantern(x, TERRACE + 1.7, deep / 2, 1.7, { gold: theme.gold, reach: 9 });
      else theme.post(s, x, TERRACE + 1.7, deep / 2, 1.6, theme);
      if (i < 14 && Math.abs(x + 5) > 15)
        for (let j = 0; j < 3; j++)
          flowerBush(s, x + 2.6 + j * 2.7, TERRACE + 0.4, deep / 2 - 1.6, 1.2, theme, i * 3 + j);
      if (i < 14 && i % 3 === 0)
        for (let j = 0; j < 3; j++)
          s.strand(
            x + 2 + j * 2.4,
            TERRACE + 0.9,
            deep / 2 + 0.7,
            2.4 + (j % 2) * 1.3,
            theme.vine,
            { seed: i + j, size: 0.3 },
          );
    }
  });
  s.paint('stone', theme.stone2).stairs(roadX, RISE, face + 5.6, 26, 12, TERRACE / 12, 0.5);
  const rand = dice(31);
  outline.forEach(([x, z], i) => {
    const kx = lerp(roadX, x, 0.9),
      kz = lerp(cz, z, 0.9);
    if (Math.abs(x - roadX) < 12 && z > cz) return;
    const y = top(kx, kz, 0.9) - 0.4;
    if (i % 2) flowerBush(s, kx, y, kz, 2 + rand() * 1.6, theme, i);
    else if (i % 4 === 0)
      smallTree(
        s,
        lerp(roadX, x, 0.84),
        RISE - 0.3,
        lerp(cz, z, 0.84),
        7 + rand() * 5,
        rand() > 0.5 ? theme.leaf2 : '#4d7a3c',
        i,
      );
    else s.boulder(kx, y, kz, 3, 2.4, 2.6, i, { color: theme.rock });
    // Crags break the line of the edge.
    if (i % 4 === 1) {
      const r = 5 + rand() * 6;
      s.boulder(
        lerp(roadX, x, 0.97),
        RISE - 4,
        lerp(cz, z, 0.97),
        r,
        r * (0.9 + rand() * 0.8),
        r * 0.9,
        i + 3,
        { color: theme.rock },
      );
    }
    if (i % 3 === 0)
      for (let j = 0; j < 4; j++)
        s.strand(
          x + (rand() - 0.5) * 6,
          top(x, z, 1) + 0.4,
          z + (rand() - 0.5) * 4,
          4 + rand() * 7,
          theme.vine,
          { seed: i * 9 + j, size: 0.42, glow: 0.6 },
        );
  });
  fringe(
    s,
    outline,
    (x, z) => top(x, z, 1),
    theme,
    1.9,
    (x, z) => Math.abs(x - roadX) < 9 && z > cz,
  );
  // Gardens on the terraces: clipped hedges, trees, crystals and beds of light.
  for (let i = 0; i < 150; i++) {
    const a = rand() * TAU,
      k = 0.5 + rand() * 0.36,
      x = roadX + Math.sin(a) * 112 * k,
      z = cz + Math.cos(a) * 68 * k,
      n = rand();
    if (Math.abs(x - roadX) < 22 && z > cz + 20) continue;
    if (Math.abs(x - roadX) < 66 && Math.abs(z - cz) < 36) continue;
    if (n < 0.16)
      smallTree(s, x, RISE - 0.4, z, 6 + rand() * 6, rand() > 0.4 ? theme.leaf : '#4d7a3c', i + 90);
    else if (n < 0.5) flowerBush(s, x, RISE - 0.3, z, 1.4 + rand() * 1.4, theme, i + 90);
    else if (n < 0.62 && plan.scene.magic)
      s.crystals(x, RISE - 0.2, z, 2 + rand() * 2, i, { color: theme.crystal });
    else if (n < 0.75)
      s.boulder(x, RISE - 0.5, z, 1.6 + rand() * 1.6, 1.4 + rand(), 1.6 + rand(), i, {
        color: theme.rock,
      });
    else s.tuft(x, RISE - 0.2, z, 2 + rand() * 1.6, '#4f8f3a', { seed: i, count: 9 });
  }
  // Falls from the terraces into the chasm.
  for (const [a, w] of [
    [-0.62, 9],
    [0.52, 10],
    [0.86, 7],
    [-1.0, 7],
    [2.3, 9],
    [-2.2, 9],
  ]) {
    const [x, z] = outline[Math.round((((a + TAU) % TAU) / TAU) * 56) % 56],
      nx = Math.sin(a),
      nz = Math.cos(a),
      y = top(x, z, 1);
    fall(s, x - nx * 3, y + 0.5, z - nz * 3, nx, nz, w, 52, theme);
  }
}
// The paved court at the end of the bridge. The gate, the fountains and everything the technician
// works at are the game's own (../landmark-court.js); this is the ground they stand on, in the
// colours of the city, with lanterns, planting and signs of light over the bench and the desk.
function forecourt(s, { theme, roadX }) {
  const [half, deep] = COURT.half,
    { z, y, gateZ, gateHalf } = COURT;
  s.at(roadX, 0, z, {}, () => {
    s.paint('stone', theme.stone).box(0, y - 5, 0, half * 2 + 1.4, 4.9, deep * 2 + 1, {
      top: 0.99,
    });
    s.paint('stone', theme.paving).box(0, y - 0.1, 0, half * 2 + 1, 0.1, deep * 2 + 0.8);
    // On to the end of the bridge.
    s.box(0, y - 0.32, deep + 1.4, 10, 0.3, 3);
    // Courses of lighter stone, and a ring where devices are installed.
    s.paint('stone', theme.stone2);
    for (const e of [-1, 1]) {
      s.box(e * (half - 0.2), y, 0, 0.7, 0.05, deep * 2);
    }
    s.paint('gold', theme.gold);
    for (const r of [4.6, 4.9])
      s.tube(
        ring(r, 48).map(([a, b]) => [a, y + 0.01, b]),
        0.045,
        4,
        { close: true },
      );
    // A low wall down each side, with lanterns on it, and flowers behind.
    for (const e of [-1, 1]) {
      s.paint('stone', theme.stone2).box(e * (half + 0.2), y - 0.2, 0.4, 0.6, 1, deep * 2 - 0.6);
      for (let i = 0; i < 4; i++) {
        const at = deep - 1.4 - i * 7.2;
        s.paint('stone', theme.stone).box(e * (half + 0.2), y - 0.2, at, 1, 1.4, 1, { top: 0.9 });
        s.lantern(e * (half + 0.2), y + 1.2, at, 1.25, { gold: theme.gold, reach: 9 });
        if (i < 3)
          for (let j = 0; j < 3; j++)
            flowerBush(s, e * (half + 1.7), y - 0.7, at - 1.8 - j * 1.8, 1, theme, i * 3 + j);
      }
      // The posts of the gate, in the city's own style.
      s.at(e * (gateHalf + 0.4), y + 2.86, gateZ - z, {}, () => theme.post(s, 0, 0, 0, 1.1, theme));
      s.strand(e * (half - 1.2), y + 1.5, gateZ - z + 0.4, 1.3, theme.vine, { seed: 3, size: 0.2 });
    }
  });
  hologram(s, roadX - 5.4, y + 3.1, z - 0.6, 0.5, 'wifi', { stem: 1.5, seed: 1 });
  hologram(s, roadX + 5.4, y + 3.1, z - 0.6, 0.5, 'gear', { stem: 1.4, seed: 2 });
}
// Floodlight beams up the front of the building, seen while the technician's program has its lamps
// on (RealmView draws them with a material of their own).
function beams(s, { roadX, theme }) {
  s.paint('holo', theme.glow);
  const steps = 14,
    high = 62;
  for (const [x, lean] of [
    [-13.4, -0.2],
    [-8.6, 0.16],
    [8.6, -0.16],
    [13.4, 0.2],
  ])
    s.at(roadX + x, COURT.y + 2.1, COURT.gateZ - 0.2, { lean, tilt: -0.34 }, () => {
      for (let i = 0; i < steps; i++) {
        const corners = [i, i + 1].map((j) => {
          const a = (j / steps) * TAU;
          return [Math.sin(a), Math.cos(a)];
        });
        // Matter's sway says how far up the beam a point is: 0 at the lamp, 1 where it is gone.
        const at = ([a, b], top) =>
          s.point([a * (top ? 7 : 0.3), top ? high : 0, b * (top ? 7 : 0.3)], [a, 0, b], 1, top);
        const [p, q] = corners;
        for (const [corner, top] of [
          [p, 0],
          [q, 0],
          [q, 1],
          [p, 0],
          [q, 1],
          [p, 1],
        ])
          at(corner, top);
      }
    });
}
// Moss and ivy spilling over the edge of a cliff all the way round.
function fringe(s, outline, height, theme, size, skip = () => false) {
  const rand = dice(outline.length * 7 + 1);
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length],
      n = Math.max(1, Math.round(Math.hypot(u - x, v - z) / (size * 1.5)));
    for (let j = 0; j < n; j++) {
      const px = lerp(x, u, (j + rand() * 0.6) / n),
        pz = lerp(z, v, (j + rand() * 0.6) / n);
      if (skip(px, pz)) continue;
      const r = size * (0.6 + rand() * 0.7);
      s.leaves(
        px,
        height(px, pz) - r * 0.45,
        pz,
        r,
        Math.round(26 + r * 7),
        rand() > 0.3 ? '#4a7a2c' : '#6b8f2f',
        { seed: i * 9 + j, size: r * 0.3, flat: 0.95, sway: 0.25 },
      );
    }
  });
}
// Water running over an edge and dropping: dir is the way it goes.
function fall(s, x, y, z, dx, dz, w, drop, theme) {
  const line = [
    [0, 0],
    [2.4, -0.2],
    [3.9, -1.6],
    [4.9, -5],
    [5.6, -drop * 0.3],
    [6.1, -drop * 0.6],
    [6.5, -drop],
  ];
  s.waterfall(
    line.map(([o, h]) => [x + dx * o, y + h, z + dz * o]),
    w,
    { color: theme.water, glow: 0.62, turn: Math.atan2(dx, dz) },
  );
}

export function floatingIsland(s, theme, { r, seed, ruin = 1, falls = 1, arcade = 0 }) {
  const rand = dice(seed * 53 + 2),
    outline = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU,
        k = r * (0.8 + rough(Math.sin(a) * 1.7 + seed, 1, Math.cos(a) * 1.7) * 0.45);
      return [Math.sin(a) * k, Math.cos(a) * k * 0.82];
    }),
    top = (x, z, k) =>
      (1 - k * k) * r * 0.16 + (noise(x * 0.2 + seed, 1, z * 0.2) - 0.5) * r * 0.08;
  s.land(outline, top, r * 1.35, {
    narrow: 0.1,
    color: theme.rock,
    top: theme.ground,
    seed: seed + 7,
    rings: 8,
  });
  for (let i = 0; i < 6; i++) {
    const a = rand() * TAU,
      k = 0.45 + rand() * 0.35,
      x = Math.sin(a) * r * k,
      z = Math.cos(a) * r * k * 0.8,
      y = top(x, z, k) - 0.3;
    if (i < 3)
      smallTree(
        s,
        x,
        y,
        z,
        r * (0.3 + rand() * 0.18),
        rand() > 0.5 ? theme.leaf : theme.leaf2,
        seed * 7 + i,
      );
    else flowerBush(s, x, y, z, r * 0.11, theme, seed + i);
  }
  for (let i = 0; i < 16; i++) {
    const [x, z] = outline[Math.floor(rand() * 22)];
    s.strand(
      x * 0.97,
      top(x, z, 1) + 0.2,
      z * 0.97,
      r * (0.2 + rand() * 0.5),
      rand() > 0.3 ? theme.vine : theme.vine2,
      { seed: seed + i, size: 0.24 + r * 0.008, glow: 0.7 },
    );
  }
  if (ruin) {
    const g = r * 0.06;
    for (const [x, z, k] of [
      [0, 0, 1],
      [r * 0.24, r * 0.1, 0.66],
      [-r * 0.2, -r * 0.14, 0.78],
      [r * 0.1, -r * 0.26, 0.55],
    ].slice(0, ruin + 1))
      tower(s, x, r * 0.1, z, g * 2 * k, r * 0.62 * k, r * 0.46 * k, theme, { windows: 1 });
  }
  if (arcade)
    // A broken aqueduct striding off into the air.
    for (let i = 0; i < arcade; i++)
      s.at(r * 0.6 + (i + 0.5) * r * 0.3, 0, -r * 0.1, {}, () => {
        const w = r * 0.3,
          h = r * 0.52;
        s.paint('stone', theme.stone).plate(
          [
            [-w / 2, h * 0.18],
            [-w / 2, -h * 0.75],
            [-w * 0.36, -h * 0.75],
            [-w * 0.36, -h * 0.2],
            [-w * 0.2, 0],
            [0, h * 0.09],
            [w * 0.2, 0],
            [w * 0.36, -h * 0.2],
            [w * 0.36, -h * 0.75],
            [w / 2, -h * 0.75],
            [w / 2, h * 0.18],
          ],
          r * 0.04,
          r * 0.08,
        );
        s.paint('gold', theme.gold).tube(
          [
            [-w / 2, h * 0.19, r * 0.045],
            [w / 2, h * 0.19, r * 0.045],
          ],
          r * 0.007,
          4,
        );
        if (i === arcade - 1)
          tower(s, w * 0.6, -h * 0.75, 0, r * 0.07, h * 1.25, h * 0.7, theme, { windows: 1 });
      });
  for (let i = 0; i < falls; i++) {
    const a = 0.3 + i * 2.1 + rand() * 0.5,
      k = 0.86;
    fall(
      s,
      Math.sin(a) * r * k,
      top(0, 0, 0.9) + 0.2,
      Math.cos(a) * r * k * 0.8,
      Math.sin(a),
      Math.cos(a),
      r * 0.24,
      r * 2.6,
      theme,
    );
  }
}
// A slim gothic tower with lit windows on every side.
export function tower(s, x, y, z, r, h, tip, theme, { windows = 2 } = {}) {
  s.at(x, y, z, {}, () => {
    s.paint('stone', theme.stone).box(0, 0, 0, r * 2, h, r * 2, { top: 0.9 });
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      s.spire(a * r, 0, b * r, r * 0.26, h * 1.02, tip * 0.42, {
        stone: theme.stone,
        gold: theme.gold,
        roof: theme.roof,
      });
      s.paint('gold', theme.gold).tube(
        [
          [a * r * 0.72, h * 0.12, b * r * 1.0],
          [a * r * 0.68, h, b * r * 0.92],
        ],
        r * 0.035,
        4,
      );
    }
    s.paint('gold', theme.gold).box(0, h, 0, r * 2.05, r * 0.16, r * 2.05, { dark: 1 });
    s.paint('roof', theme.roof).prism(0, h + r * 0.16, 0, 4, r * 1.2, 0, tip, { turn: 0 });
    s.paint('gold', theme.gold).prism(0, h + tip * 0.96, 0, 4, r * 0.1, 0, tip * 0.18, { dark: 1 });
    for (let side = 0; side < 4; side++)
      s.at(0, 0, 0, { turn: (side * Math.PI) / 2 }, () => {
        for (let i = 0; i < windows; i++) {
          const wh = (h * 0.72) / windows,
            wy = h * 0.2 + i * wh * 1.02;
          s.window(0, wy, r * (1 - 0.1 * (wy / h)) + 0.04, r * 0.82, wh * 0.86, {
            rows: 3,
            bars: 1,
            color: theme.glow,
            frame: theme.gold,
            power: 1.3,
          });
        }
      });
  });
}

// --- The garden before the bridge, where the technician's instruments stand -----------------------

function garden(s, plan) {
  const { theme, roadX: X } = plan,
    rand = dice(17);
  // The street runs on to the bridge between lanterns, just above the town's own ground.
  s.paint('stone', theme.paving).quad(
    [X - 5, -0.02, -79],
    [X + 5, -0.02, -79],
    [X + 5, -0.02, RIM + 0.5],
    [X - 5, -0.02, RIM + 0.5],
    { n: [0, 1, 0] },
  );
  for (let i = 0; i < 4; i++)
    for (const e of [-1, 1])
      s.lantern(X + e * 6.4, -0.1, -84 - i * 8, 1.05, { post: 2.6, gold: theme.gold });
  greatTree(s, X - 51, -99, theme, 1, plan.scene.strands ?? plan.scene.magic);
  feature(s, plan);
  const room = featureRoom(plan.scene);
  // A spring at the tree's foot, running past the instruments and over the cliff.
  const run = spline(
    [
      [X - 23, 0.75, -87],
      [X - 19.5, 0.62, -90.5],
      [X - 15.6, 0.4, -91.4],
      [X - 12.6, 0.3, -94.6],
      [X - 13.6, 0.22, -98.6],
      [X - 11.4, 0.1, -103],
      [X - 12.6, 0.02, -108],
      [X - 12.4, -0.1, RIM - 1],
    ],
    5,
  );
  s.stream(run, (k) => 1.7 + 2.0 * Math.sin(k * 3.1) ** 2 + k * 0.9, {
    color: theme.water,
    glow: 0.75,
  });
  fall(s, X - 12.4, -0.1, RIM - 1.5, 0, -1, 3.8, 40, theme);
  run.forEach((p, i) => {
    if (i % 2) return;
    for (const e of [-1, 1]) {
      const wide = 1.5 + rand() * 0.8 + (i > 12 ? 0.7 : 0);
      s.boulder(
        p[0] + e * wide * 1.1,
        -0.2,
        p[2] + (rand() - 0.5) * 1.2,
        0.5 + rand() * 0.7,
        0.5 + rand() * 0.6,
        0.5 + rand() * 0.6,
        i * 3 + e,
        { color: theme.rock, detail: 1 },
      );
    }
  });
  // Broad stepping stones up from the street to the tree.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    s.paint('stone', theme.stone2).prism(
      X - 11 - t * 8.4 + Math.sin(i * 1.7) * 0.5,
      -0.2,
      -82.6 - t * 4.5 + (i % 2) * 0.6,
      8,
      1.15 - t * 0.2,
      1.0 - t * 0.2,
      0.32 + t * 0.12,
      { turn: i },
    );
  }
  instruments(s, X, theme);
  // Beds of flowers, ferns, lilies and small red blooms in the grass between.
  const busy = (x, z) =>
    Math.abs(x - X) < 7.4 ||
    run.some((p) => Math.hypot(p[0] - x, p[2] - z) < 2.5) ||
    Math.hypot(x - X + 51, z + 99) < 4.5 ||
    (room && Math.max(Math.abs(x - X - FEATURE_AT[0]), Math.abs(z - FEATURE_AT[1])) < room) ||
    Math.hypot(x - X - 34, z + 97) < 13 ||
    (Math.abs(x - X + 14) < 7 && z > -88.6 && z < -81) ||
    Math.hypot(x - X + 17.5, z + 95.5) < 2.6;
  for (let i = 0; i < 460; i++) {
    const x = X - 6 + (rand() - 0.5) * 130,
      z = lerp(-83.5, RIM + 4, rand());
    if (busy(x, z)) continue;
    const k = rand();
    if (k < 0.2) flowerBush(s, x, -0.1, z, 0.7 + rand() * 0.7, theme, i);
    else if (k < 0.52)
      s.tuft(x, -0.15, z, 0.8 + rand() * 0.9, rand() > 0.5 ? '#4f9a3a' : '#3f8a55', {
        seed: i,
        count: 12,
      });
    else if (k < 0.72)
      s.lily(x, -0.1, z, 0.5 + rand() * 0.45, rand() > 0.4 ? theme.lily : theme.lily2, {
        seed: i,
      });
    else if (k < 0.8)
      s.boulder(x, -0.2, z, 0.8 + rand(), 0.6 + rand() * 0.6, 0.8 + rand() * 0.6, i, {
        color: theme.rock,
      });
    else if (k < 0.85 && plan.scene.magic)
      s.crystals(x, -0.1, z, 1 + rand() * 0.9, i, { color: theme.crystal });
    else
      for (let j = 0; j < 7; j++)
        s.blossom(
          x + (rand() - 0.5) * 1.8,
          0.06 + rand() * 0.1,
          z + (rand() - 0.5) * 1.8,
          0.13,
          '#ff4a5e',
          { seed: i + j, count: 9, glow: 0.12 },
        );
  }
  for (const [dx, dz, r, c] of [
    [-9.4, -99.6, 0.95, 0],
    [-8.4, -101, 0.75, 0],
    [-9.8, -102.2, 0.7, 1],
    [-16.4, -100.8, 0.85, 1],
    [-15.8, -89.4, 0.7, 0],
    [-20.4, -93, 0.8, 0],
  ])
    s.lily(X + dx, -0.05, dz, r, c ? theme.lily2 : theme.lily, { seed: dx });
  greenhouse(s, X + 34, -97, theme);
}

// Real things the game teaches: a solar panel, a weather station, a control box, a water probe with
// its valve, and a drip line, each marked by its hologram.
function instruments(s, X, theme) {
  const x = X - 17.5,
    z = -95.5;
  s.at(x, 0, z, { turn: 0.25 }, () => {
    // Solar panel on its post.
    s.paint('metal', '#7d8492').prism(-0.9, -0.1, 0, 8, 0.11, 0.11, 2.9);
    s.box(-0.9, -0.12, 0, 0.7, 0.16, 0.7);
    s.at(-0.9, 2.95, 0, { tilt: 0.62 }, () => {
      s.paint('metal', '#b9c0cc').box(0, -0.06, 0, 2.7, 0.1, 1.7);
      s.paint('panel', '#16306e').quad(
        [-1.27, 0.06, 0.78],
        [1.27, 0.06, 0.78],
        [1.27, 0.06, -0.78],
        [-1.27, 0.06, -0.78],
        { n: [0, 1, 0] },
      );
    });
    // Weather station: mast, spinning cups, and a stack of white plates round the thermometer.
    s.paint('metal', '#9aa2ad').prism(0.7, -0.1, 0, 8, 0.1, 0.08, 4.5);
    s.box(0.9, 3.3, 0, 1.3, 0.07, 0.07);
    s.part(0.7, 4.5, 0, { spin: [0, 0.55, 0] }, (c) => {
      c.paint('metal', '#2a2c33').prism(0, -0.05, 0, 8, 0.09, 0.07, 0.2);
      for (let i = 0; i < 3; i++)
        c.at(0, 0.1, 0, { turn: (i / 3) * TAU }, () => {
          c.tube(
            [
              [0, 0, 0],
              [0, 0, 0.46],
            ],
            0.025,
            4,
          );
          c.lathe(
            0,
            -0.12,
            0.52,
            [
              [0.02, 0],
              [0.12, 0.04],
              [0.15, 0.13],
              [0.12, 0.22],
              [0.02, 0.26],
            ],
            8,
          );
        });
    });
    s.paint('cloth', '#e9ebee', { sway: 0 });
    for (let i = 0; i < 6; i++)
      s.lathe(
        1.52,
        3.36 + i * 0.13,
        0,
        [
          [0.1, 0.1],
          [0.27, 0],
          [0.28, 0.03],
          [0.1, 0.12],
        ],
        12,
      );
    // Control box with a working light.
    s.paint('metal', '#aeb4bd').box(0.7, 1.15, 0.24, 1.05, 1.25, 0.42);
    s.paint('metal', '#7f8691').box(0.7, 1.22, 0.46, 0.9, 1.1, 0.03);
    s.paint('rune', '#58ff7a', { glow: 0.9 }).lathe(
      1.05,
      2.12,
      0.5,
      [
        [0.05, 0],
        [0.05, 0.05],
        [0, 0.07],
      ],
      8,
    );
    s.paint('metal', '#1c1d23');
    s.tube(
      spline(
        [
          [0.45, 1.15, 0.2],
          [0.4, 0.6, 0.35],
          [0.9, 0.15, 0.9],
          [1.7, 0.4, 1.4],
          [2.4, 0.9, 1.6],
        ],
        4,
      ),
      0.05,
      5,
    );
    s.tube(
      spline(
        [
          [-0.8, 2.6, 0],
          [-0.5, 1.9, 0.2],
          [0.2, 1.7, 0.25],
        ],
        4,
      ),
      0.035,
      5,
    );
    // Pump line with a brass valve, down into the stream.
    s.paint('metal', '#4a4f5a').tube(
      spline(
        [
          [0.7, -0.1, 1.2],
          [0.75, 0.62, 1.3],
          [1.3, 0.78, 1.5],
          [2.3, 0.78, 1.7],
          [3.5, 0.78, 1.9],
          [4.3, 0.74, 2.1],
          [4.62, 0.4, 2.2],
          [4.66, 0.02, 2.2],
        ],
        4,
      ),
      0.13,
      8,
    );
    s.paint('gold', '#d99b3d');
    s.box(2.45, 0.55, 1.72, 0.55, 0.46, 0.46).box(2.45, 1.02, 1.72, 0.42, 0.32, 0.36);
    for (const e of [-0.42, 0.42, 1.15])
      s.at(2.45 + e, 0.78, 1.72 + e * 0.17, { lean: Math.PI / 2 }, () =>
        s.prism(0, -0.06, 0, 10, 0.23, 0.23, 0.12, { dark: 1 }),
      );
    s.paint('rune', '#7dff6a', { glow: 0.8 }).lathe(
      2.6,
      1.34,
      1.84,
      [
        [0.04, 0],
        [0, 0.05],
      ],
      6,
    );
    s.paint('metal', '#c9d2de').prism(4.66, 0.05, 2.2, 10, 0.17, 0.17, 0.5);
    s.paint('rune', '#4fd8ff', { glow: 0.95 }).prism(4.66, -0.04, 2.2, 10, 0.13, 0.13, 0.12, {
      dark: 1,
    });
    hologram(s, 0.7, 6.3, 0, 0.62, 'wifi', { seed: 1 });
    hologram(s, 4.66, 2.7, 2.2, 0.52, 'drop', { stem: 2.3, seed: 2 });
    hologram(s, 2.45, 2.25, 1.72, 0.5, 'diamond', { color: '#ff9d2e', seed: 3 });
    // The signal, arching across to the great building.
    s.paint('holo', '#4fe3ff', { glow: 0.12 });
    s.tube(
      spline(
        [
          [1.3, 6.4, -0.3],
          [9, 13, -14],
          [16, 15, -46],
          [20, 12, -84],
        ],
        8,
      ),
      0.05,
      3,
    );
    s.tube(
      spline(
        [
          [0.1, 6.4, 0],
          [-6, 8.4, 0.6],
          [-14, 7.4, 1],
        ],
        6,
      ),
      0.03,
      3,
    );
  });
  // Drip line along the flower bed, a drop swelling and falling at each outlet.
  const hose = spline(
    [
      [X - 9.2, 0.2, -96.5],
      [X - 8.6, 0.55, -98],
      [X - 8.1, 0.62, -100.4],
      [X - 8.3, 0.6, -102.8],
      [X - 8.9, 0.5, -105],
      [X - 9.2, 0.1, -106],
    ],
    5,
  );
  s.paint('metal', '#20222a').tube(hose, 0.085, 7);
  hose.forEach((p, i) => {
    if (i % 3 !== 1) return;
    s.paint('gold', '#d99b3d').prism(p[0], p[1] - 0.14, p[2], 6, 0.11, 0.11, 0.2);
    s.part(p[0], p[1] - 0.2, p[2], { drip: [0.42, 1.6], phase: (i * 0.23) % 1 }, (c) =>
      c.paint('rune', '#7fe2ff', { glow: 0.5 }).lathe(
        0,
        -0.06,
        0,
        [
          [0, 0],
          [0.045, 0.03],
          [0.05, 0.06],
          [0.02, 0.12],
          [0, 0.16],
        ],
        7,
      ),
    );
  });
}

// A lit glasshouse of ripening tomatoes on a corner of the cliff, with falls on both sides.
function greenhouse(s, x, z, theme) {
  const w = 9,
    l = 13,
    h = 5.2;
  s.at(x, 0, z, { turn: 0.18 }, () => {
    s.paint('stone', theme.stone2).box(0, -0.4, 0, l + 1.6, 0.7, w + 1.6);
    const rib = (u, r = 0.09) => {
        const line = Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * Math.PI;
          return [u, 0.3 + Math.max(0, Math.sin(a)) ** 0.75 * h, -Math.cos(a) * (w / 2)];
        });
        s.tube(line, r, 5);
        return line;
      },
      lines = [];
    s.paint('metal', '#c8cede');
    for (let i = 0; i <= 6; i++) lines.push(rib(lerp(-l / 2, l / 2, i / 6)));
    for (const k of [0, 2, 4, 6, 8, 10, 12]) s.tube([lines[0][k], lines[6][k]], 0.055, 4);
    for (const e of [0, 6])
      for (const k of [3, 4, 5, 7, 8, 9])
        s.tube([lines[e][k], [lines[e][k][0], 0.3, lines[e][k][2]]], 0.05, 4);
    const rand = dice(5);
    for (let row = -1; row <= 1; row++)
      for (let i = 0; i < 9; i++) {
        const px = lerp(-l / 2 + 1, l / 2 - 1, i / 8),
          pz = row * 2.6;
        s.paint('wood', '#6b4a33');
        if (i === 4) s.box(0, 0.3, pz, l - 1, 0.45, 0.9);
        s.leaves(px, 1.75, pz, 0.85, 34, '#4d9a3c', {
          seed: i + row * 20,
          size: 0.34,
          flat: 1.25,
          sway: 0.2,
        });
        for (let j = 0; j < 7; j++)
          s.paint('petal', rand() > 0.25 ? '#ff3a24' : '#ff9a2c', { glow: 0.16 }).lathe(
            px + (rand() - 0.5) * 1.3,
            0.95 + rand() * 1.5,
            pz + (rand() - 0.5) * 1.3,
            [
              [0, 0],
              [0.1, 0.03],
              [0.13, 0.1],
              [0.1, 0.18],
              [0, 0.21],
            ],
            7,
          );
      }
    for (const e of [-1, 0, 1]) {
      s.paint('window', '#ffc56a', { glow: 0.9 }).box(0, 4.1, e * 2.6, l - 2, 0.07, 0.12, {
        dark: 1,
      });
      for (let i = 0; i < 4; i++) s.light(-4.5 + i * 3, 3.6, e * 2.6, 1.6, 6);
    }
    s.paint('glass', '#dff0ff');
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 12; k++)
        s.quad(lines[i][k], lines[i + 1][k], lines[i + 1][k + 1], lines[i][k + 1]);
    hologram(s, -l / 2 - 2.4, 4.6, 1.5, 0.75, 'heat', { stem: 4.2, seed: 4 });
  });
  for (const [dx, dw] of [
    [-12, 4.6],
    [13, 5.2],
  ]) {
    s.stream(
      [
        [x + dx, -0.05, z - 2],
        [x + dx + 0.6, -0.05, z - 7],
        [x + dx, -0.1, RIM - 1],
      ],
      dw,
      { color: theme.water },
    );
    fall(s, x + dx, -0.1, RIM - 1.5, 0, -1, dw, 44, theme);
  }
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU;
    if (i % 3 === 0)
      s.lily(x + Math.sin(a) * 9.6, 0, z + Math.cos(a) * 7.6, 0.8, theme.lily, { seed: i });
    else flowerBush(s, x + Math.sin(a) * 9.4, -0.1, z + Math.cos(a) * 7.4, 0.9, theme, i + 60);
  }
}

// Flowers, lanterns, rocks and falls along the rest of the cliff.
function rim(s, plan, part) {
  const { outline, theme, bounds, river, roadX } = plan;
  if (!part)
    fringe(
      s,
      outline,
      () => -0.1,
      theme,
      1.3,
      (x, z) => Math.abs(x - roadX) < 7 && z < RIM + 9,
    );
  const mid = [(bounds[0] + bounds[1]) / 2, (bounds[2] + bounds[3]) / 2],
    rand = dice(23 + part);
  outline.forEach(([x, z], i) => {
    if (Math.floor((i / outline.length) * SECTIONS) !== part) return;
    const l = Math.hypot(x - mid[0], z - mid[1]),
      nx = (x - mid[0]) / l,
      nz = (z - mid[1]) / l,
      inside = (d) => [x - nx * d, z - nz * d];
    for (let j = 0; j < 2; j++)
      s.strand(
        x + (rand() - 0.5) * 6,
        -0.1,
        z + (rand() - 0.5) * 6,
        3 + rand() * 7,
        rand() > 0.4 ? theme.vine : theme.vine2,
        { seed: i * 7 + j, size: 0.34, glow: 0.6 },
      );
    // The garden sees to its own stretch.
    if (z < RIM + 20 && Math.abs(x - plan.roadX) < 62) return;
    const [bx, bz] = inside(3 + rand() * 2);
    if (i % 5 === 0)
      smallTree(s, ...[bx, -0.2, bz], 6 + rand() * 4, rand() > 0.4 ? theme.leaf : '#4d7a3c', i);
    else if (i % 5 === 1) {
      s.boulder(bx, -0.4, bz, 2.4, 2 + rand() * 1.6, 2, i, { color: theme.rock });
      s.crystals(bx - nx * 2.6, -0.1, bz - nz * 2.6, 1.7, i, { color: theme.crystal });
    } else if (i % 5 === 3) {
      s.lantern(bx, -0.1, bz, 1.2, { post: 2.6, gold: theme.gold });
      s.lily(bx - nx * 1.6, -0.1, bz + 1, 0.9, theme.lily, { seed: i });
      s.lily(bx + 1, -0.1, bz - nz * 1.7, 0.7, theme.lily2, { seed: i + 2 });
    } else {
      flowerBush(s, bx, -0.1, bz, 1.3 + rand(), theme, i);
      s.tuft(bx - nx * 2, -0.1, bz - nz * 2, 1.3, '#4f9a3a', { seed: i });
    }
    if (i % 17 === 8 && Math.abs(z - RIM) > 24)
      fall(s, x - nx * 2.5, -0.1, z - nz * 2.5, nx, nz, 6 + rand() * 3, 46, theme);
  });
  if (river && !part) {
    // The river carries on north and drops over the edge.
    const [x, z] = river,
      end = RIM - 3;
    s.stream(
      [
        [x, 0.05, z + 5],
        [x - 1, 0.03, z - 6],
        [x + 1.5, 0, z - 16],
        [x, -0.05, lerp(z, end, 0.75)],
        [x - 0.5, -0.1, end],
      ],
      5.4,
      { color: theme.water },
    );
    fall(s, x - 0.5, -0.1, end - 0.5, 0, -1, 5.6, 46, theme);
  }
}

// The town in the same style: posts with the city's own finials at the corners of its buildings,
// banners, a hologram over each place showing what it is for, and flowers on the open grass.
const SIGNS = {
  home: 'home',
  shop: 'cart',
  office: 'chart',
  warehouse: 'box',
  factory: 'gear',
  hospital: 'cross',
  school: 'book',
  police: 'shield',
  fire: 'flame',
  pool: 'drop',
  postoffice: 'letter',
  busdepot: 'bolt',
  park: 'leaf',
  zoo: 'leaf',
  gym: 'heat',
  football: 'ball',
  basketball: 'ball',
};
function town(s, plan) {
  const { theme, buildings } = plan;
  buildings.forEach((b, i) => {
    const icon = SIGNS[b.type];
    if (icon)
      hologram(s, b.x, b.type === 'home' ? 11 : b.height + 6.5, b.z, 1.5, icon, {
        seed: i,
        color: b.type === 'fire' ? '#ff9d2e' : '#4fe3ff',
      });
    if (OPEN_AIR.test(b.type)) corners(s, theme, b, i);
  });
}
const PLAIN = /^(home|roads|parking)$/,
  OPEN_AIR = /^(park|playground|playground2|basketball|football|outdoorgym|pool)$/;
function corners(s, theme, b, i) {
  const open = OPEN_AIR.test(b.type);
  for (const [a, c] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = b.x + a * (b.w / 2 + 0.45),
      z = b.z + c * (b.d / 2 + 0.45),
      h = open ? 2.6 : b.height + 0.9;
    theme.post(s, x, -0.05, z, h, theme);
    if (!open || i % 2) s.lantern(x, h * 0.62, z + c * 0.5, 0.62, { gold: theme.gold, reach: 5 });
  }
}
// Roofs in the city's own style on the town's buildings, and the posts and banners round them. Each
// building's are pieces of their own, folded away when the player looks inside it.
const buildingTasks = ({ theme, buildings }) =>
  buildings.flatMap((b, i) => [
    ...(CROWNED.test(b.type)
      ? [
          [
            'crowns',
            (s) =>
              s.at(b.x, b.height + 0.05, b.z, {}, () =>
                theme.crown(s, b.w + 0.9, b.d + 0.9, theme, i),
              ),
            true,
            { building: b.building, foot: b.height },
          ],
        ]
      : []),
    ...(PLAIN.test(b.type) || OPEN_AIR.test(b.type)
      ? []
      : [
          [
            'posts',
            (s) => {
              corners(s, theme, b, i);
              for (const e of [-1, 1])
                s.banner(
                  b.x + e * (b.w / 2 - 1.5),
                  b.height + 0.1,
                  b.z + b.d / 2 + 0.62,
                  1.2,
                  2.7,
                  theme.banner,
                  { emblem: theme.emblem, gold: theme.gold },
                );
            },
            true,
            { building: b.building, foot: 0 },
          ],
        ]),
  ]);
// Lanterns, posts and flower beds round the edge of the home's own plot, clear of its gates and paths.
function home(s, plan) {
  const { theme, free, buildings } = plan,
    b = buildings.find((q) => q.type === 'home');
  if (!b) return;
  const w = b.w / 2 + 0.4,
    d = b.d / 2 + 0.4,
    round = [];
  for (let x = -w; x < w; x += 1.7) round.push([x, -d], [x, d]);
  for (let z = -d; z < d; z += 1.7) round.push([-w, z], [w, z]);
  round.forEach(([x, z], i) => {
    if (!free(b.x + x, b.z + z, 0.7)) return;
    if (i % 9 === 0)
      s.lantern(b.x + x, -0.05, b.z + z, 0.62, { post: 1.5, gold: theme.gold, reach: 5 });
    else if (i % 3 === 0) flowerBush(s, b.x + x, -0.05, b.z + z, 0.55, theme, i);
    else if (i % 3 === 1)
      s.lily(b.x + x, -0.05, b.z + z, 0.42, i % 2 ? theme.lily : theme.lily2, { seed: i });
    else s.tuft(b.x + x, -0.05, b.z + z, 0.7, '#4f9a3a', { seed: i, count: 8 });
  });
  for (const e of [-1, 1])
    for (const f of [-1, 1])
      if (free(b.x + e * (w + 0.5), b.z + f * (d + 0.5), 0.5))
        theme.post(s, b.x + e * (w + 0.5), -0.05, b.z + f * (d + 0.5), 2.6, theme);
}
// Planting is made in sections, so what is out of sight need not be drawn.
const SECTIONS = 6;
const CROWNED =
  /^(shop|office|warehouse|factory|residence\d|hospital|school|police|fire|gym|dojo|postoffice)$/;
function meadow(s, plan, part) {
  const { theme, bounds, free } = plan,
    rand = dice(41);
  for (let i = 0, grown = 0; i < 5200 && grown < 900; i++) {
    const x = lerp(bounds[0] + 10, bounds[1] - 10, rand()),
      z = lerp(-82, bounds[3] - 8, rand()),
      k = rand();
    if (!free(x, z, k < 0.24 ? 1.5 : 0.8)) continue;
    grown++;
    if (Math.floor(((x - bounds[0]) / (bounds[1] - bounds[0])) * SECTIONS) !== part) continue;
    if (k < 0.1) flowerBush(s, x, -0.08, z, 0.55 + rand() * 0.4, theme, i);
    else if (k < 0.24) {
      s.boulder(x, -0.2, z, 0.7, 0.6, 0.6, i, { color: theme.rock, detail: 1 });
      s.crystals(x + 0.8, -0.1, z, 0.8 + rand() * 0.5, i, { color: theme.crystal });
    } else if (k < 0.5)
      s.lily(x, -0.08, z, 0.34 + rand() * 0.3, rand() > 0.4 ? theme.lily : theme.lily2, {
        seed: i,
      });
    else if (k < 0.78)
      s.tuft(x, -0.08, z, 0.5 + rand() * 0.5, rand() > 0.5 ? '#4f9a3a' : '#3f8a55', {
        seed: i,
        count: 7,
      });
    else
      for (let j = 0; j < 4; j++)
        s.blossom(
          x + (rand() - 0.5) * 1.1,
          0.12 + rand() * 0.1,
          z + (rand() - 0.5) * 1.1,
          0.14,
          j % 2 ? theme.bloom : theme.bloom2,
          { seed: i + j, count: 9, glow: 0.12 },
        );
  }
}

// --- The whole scene, in pieces small enough to make between frames -------------------------------

// Each task: a name, what makes it, and whether it is big enough to throw shadows.
export function realmTasks(plan) {
  const { theme, landmark, roadX: X } = plan,
    [x0, x1, , z1] = plan.bounds,
    isle = (x, y, z, options, seed) => [
      'island',
      (s) =>
        s.part(
          x,
          y,
          z,
          { bob: [1.6 + (seed % 3) * 0.5, 11 + seed * 1.3], phase: (seed * 0.29) % 1 },
          (c) => floatingIsland(c, theme, { seed, ...options }),
        ),
      false,
    ];
  const tasks = [
    ['plateau', (s) => plateau(s, plan), true],
    ['massif', (s) => massif(s, plan), true],
    [
      'landmark',
      (s) =>
        s.at(plan.site[0], plan.site[1], plan.site[2], { scale: landmark.scale || 1.3 }, () =>
          landmark.build(s, theme),
        ),
      true,
    ],
    ['beams', (s) => beams(s, plan), false],
    ['bridge', (s) => bridge(s, plan), true],
    ['garden', (s) => garden(s, plan), true],
    ...(plan.scene.lava ? [['chasm', (s) => chasm(s, plan), false]] : []),
    ['town', (s) => town(s, plan), true],
    ...buildingTasks(plan),
    ...Array.from({ length: SECTIONS }, (_, i) => ['rim', (s) => rim(s, plan, i), false]),
    ...Array.from({ length: SECTIONS }, (_, i) => ['meadow', (s) => meadow(s, plan, i), false]),
    ['home', (s) => home(s, plan), true],
    ...(plan.scene.open
      ? countryTasks(plan, { from: RIM, long: CHASM, rise: RISE })
      : [
          isle(X - 96, 38, -236, { r: 27, ruin: 3, falls: 2, arcade: 4 }, 1),
          isle(X - 168, 60, -330, { r: 34, ruin: 2, falls: 1 }, 2),
          isle(X + 128, 74, -262, { r: 26, ruin: 0, falls: 1 }, 3),
          isle(X + 196, 40, -300, { r: 30, ruin: 2, falls: 2 }, 4),
          isle(x1 + 70, 26, -20, { r: 24, ruin: 2, falls: 1 }, 5),
          isle(x0 - 66, 24, 10, { r: 22, ruin: 1, falls: 1, arcade: 3 }, 6),
          isle(x0 - 95, -4, z1 - 10, { r: 28, ruin: 2, falls: 1 }, 7),
          isle(X + 74, 58, -160, { r: 12, ruin: 0, falls: 1 }, 8),
          isle(X - 60, 52, -150, { r: 9, ruin: 0, falls: 1 }, 9),
          ['drones', (s) => drones(s, plan), false],
        ]),
  ];
  // Plants shine by themselves only where there is magic.
  return tasks.map(([name, build, casts, folds]) => [
    name,
    (s) => {
      s.shine = plan.scene.magic ? 1 : 0.08;
      build(s);
    },
    casts,
    folds,
  ]);
}
// Crystals adrift between the islands, each turning inside a ring of light.
function drones(s, plan) {
  const { theme, roadX: X } = plan;
  for (const [i, [x, y, z, r]] of [
    [44, 22, -150, 1.6],
    [-74, 30, -176, 1.9],
    [92, 34, -196, 2.2],
    [-36, 44, -214, 1.8],
    [128, 20, -138, 1.7],
    [-118, 16, -150, 2],
  ].entries())
    s.part(
      X + x,
      y,
      z,
      { bob: [1.4, 7 + i], spin: [0, 0.05 + i * 0.006, 0], phase: i / 6 },
      (c) => {
        c.paint('crystal', theme.crystal, { glow: 0.8, phase: i / 6 });
        c.prism(0, 0, 0, 5, r * 0.5, 0, r * 1.7).at(0, 0, 0, { tilt: Math.PI }, () =>
          c.prism(0, 0, 0, 5, r * 0.5, 0, r * 1.1),
        );
        c.paint('holo', theme.crystal, { glow: 0.6 });
        for (const k of [1.7, 2.1])
          c.tube(
            ring(r * k, 40).map(([a, b]) => [a, 0.1, b]),
            0.05,
            4,
            { close: true },
          );
      },
    );
}
// Where mist gathers: [x, y, z, width].
export function mistPlaces(plan) {
  const out = [],
    rand = dice(3),
    { roadX: X, outline, bounds } = plan;
  if (plan.scene.open) {
    // Only at the feet of the falls.
    for (let i = 0; i < 12; i++)
      out.push([X + (rand() - 0.5) * 210, -13 + rand() * 3, -214 - rand() * 8, 6 + rand() * 6]);
    return out;
  }
  for (let i = 0; i < 34; i++)
    out.push([
      X + (rand() - 0.5) * 230,
      -27 + rand() * 12,
      RIM - 12 - rand() * (CHASM - 20),
      13 + rand() * 15,
    ]);
  for (let i = 0; i < 22; i++)
    out.push([
      X + (rand() - 0.5) * 300,
      -14 + rand() * 26,
      RIM - CHASM - 40 - rand() * 160,
      26 + rand() * 24,
    ]);
  for (let i = 0; i < outline.length; i += 3) {
    const [x, z] = outline[i],
      cx = (bounds[0] + bounds[1]) / 2,
      cz = (bounds[2] + bounds[3]) / 2;
    out.push([cx + (x - cx) * 1.1, -22 + rand() * 8, cz + (z - cz) * 1.12, 20 + rand() * 14]);
  }
  return out;
}
// Circles the white birds fly: [x, y, z, radius].
export function birdPlaces(plan) {
  const rand = dice(8),
    { roadX: X } = plan;
  return Array.from({ length: 26 }, (_, i) =>
    i < 14
      ? [X + (rand() - 0.5) * 120, 16 + rand() * 40, RIM - 20 - rand() * 110, 12 + rand() * 30]
      : [X + (rand() - 0.2) * 260, 24 + rand() * 30, -60 + rand() * 200, 18 + rand() * 40],
  );
}

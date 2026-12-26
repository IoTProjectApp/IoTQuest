import { neighbourProfiles } from '../people/neighbour-profiles.js';
import { buildTree } from './vegetation.js';
import { extraLocations } from '../game/destination-catalog.js';
import { melbourneSuburbs } from '../game/melbourne.js';
import { victorianFarms } from './farms.js';
import { buildFarm } from './farm-assets.js';
import { createWorldModel, WALL_TOP } from './world-model.js';
import { courtAnnex } from './court-annex.js';
import { buildRoundHomes } from './round-homes.js';
import { addVeranda } from './veranda.js';
import { addClouds } from './clouds.js';
import { addSky } from './sky.js';
import { homeVariant } from './home-variants.js';
// Reusable geometry builders: courts, round enclosures, roof forms and planting.
// Each destination has an explicit layout/material/style configuration.
export function buildDestinationModel(id) {
  const l = [...extraLocations, ...melbourneSuburbs, ...victorianFarms].find((l) => l.id === id);
  if (!l) return null;
  const m = createWorldModel(homeVariant(l)),
    { box, cylinder, sphere, mesh, roof, facade, flatRoof, pitchedRoof } = m;
  m.region = id;
  m.architecture = l.style;
  m.gardenLayout = l.planting;
  m.floorHeight = (x, z) => (x > -13.1 && x < 1.4 && z > -11 && z < -1 ? 0.23 : 0);
  m.areaOverrides = {};
  // Style filters remove interior geometry only. Objects animated through m.rain and
  // m.dynamic are always kept or rebuilt so the animation loop never updates hidden meshes.
  const rainDrops = new Set(m.rain);
  const removeObjects = (remove) => {
    const kept = m.objects.filter((o) => o.actor || rainDrops.has(o) || !remove(o));
    m.objects.splice(0, m.objects.length, ...kept);
  };
  for (const o of m.objects) {
    if (['#f1e5cc', '#eadbbf'].includes(o.color)) o.color = l.wall;
    if (o.color === '#abc68b')
      o.color = ['desert', 'dry'].includes(l.climate)
        ? '#c6bb8b'
        : ['cold', 'highland'].includes(l.climate)
          ? '#92ab8d'
          : '#a5bd87';
  }
  const courtStyles = [
    'swahili',
    'nubian',
    'nalukettu',
    'haveli',
    'siheyuan',
    'najdi',
    'andalusian',
    'mexican',
  ];
  if (courtStyles.includes(l.style)) {
    // Open the central two room bays into a genuine central court. Service rooms
    // are moved to a small side annex so the house remains fully explorable.
    const annex = courtAnnex(m, l);
    removeObjects(
      (o) =>
        o.pos[0] > -8.1 && o.pos[0] < -3.5 && o.pos[2] < -1 && o.pos[2] > -10.9 && !annex.keeps(o),
    );
    m.colliders.splice(
      0,
      m.colliders.length,
      ...m.colliders.filter((c) => !(c.x > -8.1 && c.x < -3.5 && c.z < -1 && c.z > -10.9)),
    );
    // The floor under the rooms and the court alike.
    box(-5.8, 0.07, -6, 14.9, 0.2, 10.4, '#e9ddc6');
    box(
      -5.8,
      0.21,
      -6,
      4.5,
      0.09,
      9.7,
      ['siheyuan', 'nalukettu'].includes(l.style) ? '#b0b8a6' : '#d7c1a0',
    );
    for (const x of [-7.9, -3.65])
      for (const z of [-10.6, -8, -5.2, -1.4])
        box(
          x,
          1.1,
          z,
          0.16,
          1.8,
          0.16,
          ['nalukettu', 'siheyuan'].includes(l.style) ? '#7a5b43' : l.wall,
        );
    m.areaOverrides = { Bathroom: [62, 17], Kitchen: [62, 31], 'Garden path': [32, 26] };
    annex.build();
    // Service annex roof, and roofs over the two room bays either side of the open court.
    flatRoof(l.accent, { x: annex.x, z: annex.z, w: annex.w + 0.3, d: annex.d + 0.3 });
    if (l.style === 'nubian')
      for (const x of [-10.65, -1]) flatRoof(l.wall, { x, w: 5.1, d: 10.3 });
    if (['swahili', 'haveli', 'najdi'].includes(l.style))
      for (const x of [-10.65, -1])
        flatRoof(l.wall, { x, w: 5.1, d: 10.3, parapet: l.style === 'najdi' ? null : l.wall });
    if (['andalusian', 'mexican'].includes(l.style))
      // Low terracotta roofs over the rooms either side of the courtyard.
      for (const x of [-10.65, -1])
        pitchedRoof('#b5694a', { x, w: 4.9, along: 'z', pitch: 0.3, overhang: 0.25 });
    if (['swahili', 'nubian', 'najdi', 'haveli', 'andalusian', 'mexican'].includes(l.style)) {
      cylinder(-5.8, 0.36, -6, 0.55, 0.38, l.accent);
      cylinder(-5.8, 0.57, -6, 0.4, 0.02, '#8bbabd');
    }
    for (const x of [-6.8, -4.8]) {
      cylinder(x, 0.4, -8.7, 0.32, 0.45, '#ae8b67');
      sphere(x, 1.2, -8.7, 0.4, ['desert', 'dry'].includes(l.climate) ? '#99a374' : '#7b9e66');
    }
  }
  // Gables over the rooms at both sides, their ends to the garden, and a roof joining them over the
  // middle rooms when there are any.
  const SIDES = [
      [-10.65, 4.9],
      [-1, 4.8],
    ],
    STEEP = 0.55;
  const gables = (color, joined) => {
    for (const [x, w] of SIDES)
      pitchedRoof(color, { x, w, along: 'z', pitch: STEEP, overhang: 0.3 });
    if (!joined) return;
    // It runs into the side roofs, and has eaves only between them.
    const across = {
      x: -5.825,
      pitch: Math.atan((2.4 * Math.tan(STEEP)) / 5),
      ends: [],
    };
    pitchedRoof(color, { ...across, w: 9.65, overhang: 0 });
    pitchedRoof(color, { ...across, w: 4.1, overhang: 0.3, top: WALL_TOP + 0.015 });
  };
  if (
    [
      'cape',
      'stonefarm',
      'cottage',
      'nzcottage',
      'norwegian',
      'kathkuni',
      'ottoman',
      'brazilian',
      'pondhouse',
    ].includes(l.style)
  ) {
    gables(l.accent, true);
    [-11.5, -6.7, -1.9].forEach((x, i) => {
      for (const sign of [-1, 1])
        box(x + sign * 0.65, 1.1, -10.81, 0.12, 0.85, 0.1, l.accent, {
          editGroup: 'house/window#' + (i + 1),
        });
    });
  }
  if (l.style === 'cape') {
    // A curved white gable over each end, and one over the front door.
    const curved = (x, y, k) => {
      facade('box', [x, y + 0.45 * k, -0.94], [2 * k, 0.9 * k, 0.26], l.wall);
      for (const [dx, dy, r] of [
        [0, 1, 0.72],
        [-0.85, 0.55, 0.42],
        [0.85, 0.55, 0.42],
      ])
        facade('cylinder', [x + dx * k, y + dy * k, -0.94], [2 * r * k, 0.26, 2 * r * k], l.wall, {
          rotation: [Math.PI / 2, 0, 0],
        });
      facade('cylinder', [x, y + 0.85 * k, -0.79], [0.5 * k, 0.04, 0.5 * k], '#8aa39b', {
        rotation: [Math.PI / 2, 0, 0],
      });
    };
    for (const x of [-10.65, -1]) curved(x, WALL_TOP + 0.2, 0.8);
    curved(-5.8, WALL_TOP - 0.05, 1.05);
    // The stoep in front of the two doors.
    box(-7.3, 0.11, 0.05, 8.4, 0.2, 1.9, '#bdbca6');
    m.front = { door: '#3f5f4d', frame: '#f6f3e8', shutters: '#4f7059', step: null };
  }
  if (l.style === 'kathkuni' || l.style === 'ottoman')
    m.front =
      l.style === 'kathkuni'
        ? { wall: 'stone', door: '#5d4330', frame: '#5b4632', courses: '#725d46', timber: l.accent }
        : { door: '#5a4030', frame: l.accent, timber: '#755640', shutters: '#7d5c43' };
  if (l.style === 'stonefarm') {
    for (let i = 0; i < 25; i++)
      box(
        -12.8 + (i % 13) * 1.05,
        0.4 + Math.floor(i / 13) * 0.4,
        -10.7,
        0.9,
        0.3,
        0.16,
        i % 2 ? '#ada491' : '#c5bba4',
      );
    for (const [x, z] of [
      [7.8, 9.9],
      [13, 8.7],
    ]) {
      cylinder(x, 1.4, z, 0.12, 2.4, '#8f8467');
      sphere(x, 2.5, z, 1.0, '#8e9e73');
    }
    m.front = { wall: 'stone', door: '#6b4a33', frame: '#cfc4ab', shutters: '#7d8f6a' };
  }
  if (l.style === 'cottage' || l.style === 'nzcottage' || l.style === 'norwegian') {
    m.front = {
      cottage: { door: '#4c6a5a', frame: '#f4efe0' },
      nzcottage: { door: '#a8503f', frame: '#f7f6ee', boards: '#bcc3ad' },
      norwegian: { door: '#3f5648', frame: '#f6f2e6', boards: '#9c5a4a' },
    }[l.style];
    // The chimney, through the roof over the bedroom.
    facade('box', [-10.65, WALL_TOP + 1.7, -8.9], [0.7, 1.4, 0.7], '#9a9789');
    facade('box', [-10.65, WALL_TOP + 2.43, -8.9], [0.84, 0.1, 0.84], '#7f7c70');
    // A row of flowers by the front fence.
    m.tag('garden/front-flowers');
    box(8.4, 0.12, 9.5, 3.4, 0.2, 0.7, '#b9a98a', { flower: 'bed' });
    for (let i = 0; i < 9; i++) {
      const x = 7 + i * 0.35,
        z = 9.5 + (i % 2 ? 0.14 : -0.14);
      cylinder(x, 0.4, z, 0.03, 0.4, '#7c965d', { flower: 'stem' });
      sphere(x, 0.65, z, 0.12, i % 2 ? '#d5b6a6' : '#b2a6bc', { flower: 'head' });
    }
    m.tag();
  }
  if (l.style === 'nalukettu' || l.style === 'siheyuan') {
    gables(l.style === 'nalukettu' ? '#aa7859' : '#7c8580', false);
    for (const z of [-10.9, -1])
      roof(
        'box',
        [-5.8, WALL_TOP + 0.2, z],
        [4.6, 0.12, 1.3],
        l.style === 'nalukettu' ? '#a87555' : '#758482',
        [z < -5 ? -0.35 : 0.35, 0, 0],
      );
    m.front =
      l.style === 'nalukettu'
        ? { door: '#6e4a30', frame: '#7a5b43', timber: '#7a5b43', lattice: '#7a5b43' }
        : { door: '#a63f32', frame: '#8f4a3c', lattice: '#8f4a3c', gate: '#a63f32' };
  }
  if (l.style === 'haveli') {
    // Carved balconies over the front wall, and small battlements along the roof.
    for (const x of [-11.9, 0]) {
      facade('box', [x, WALL_TOP + 0.35, -0.8], [1, 0.75, 0.6], '#d5b08a');
      facade('box', [x, WALL_TOP + 0.78, -0.8], [1.15, 0.1, 0.75], '#c79d74');
      for (let i = 0; i < 5; i++)
        facade('box', [x - 0.4 + i * 0.2, WALL_TOP + 0.38, -0.48], [0.04, 0.5, 0.04], '#916b50');
    }
    for (const z of [-11.1, -0.9])
      for (let i = 0; i < 21; i++) {
        const x = -12.95 + i * 0.7;
        if (x > -8.3 && x < -3.4) continue;
        facade('box', [x, WALL_TOP + 0.52, z], [0.24, 0.24, 0.2], l.accent);
      }
    m.front = { door: '#7c5237', frame: '#b98d64', arch: '#c79d74', lattice: '#916b50' };
  }
  if (l.style === 'najdi') {
    // Stepped battlements round the flat roofs, and rows of triangular vents under them.
    for (const z of [-11.1, -0.9])
      for (let i = 0; i < 25; i++) {
        const x = -12.95 + i * 0.59;
        if (x > -8.3 && x < -3.3) continue;
        facade('box', [x, WALL_TOP + 0.28, z], [0.3, 0.3, 0.22], l.wall);
      }
    for (const x of [-12.4, -8.7, -7.6, -4, 1])
      for (let i = 0; i < 3; i++)
        facade('cone', [x - 0.24 + i * 0.24, 2.5, -0.86], [0.18, 0.2, 0.05], '#755f48');
    m.front = { door: '#7a4f31', frame: '#8f6a48', studs: '#4d3826', gate: '#7a4f31' };
  }
  if (l.style === 'nubian') {
    for (const x of [-10.65, -1])
      for (const z of [-8.4, -3.6]) roof('sphere', [x, WALL_TOP + 0.1, z], [4.2, 2, 4.2], l.accent);
    for (const x of [-11.5, -6.7, -1.9])
      box(
        x,
        0.48,
        -10.68,
        1.6,
        0.45,
        0.07,
        ['#7ca9b0', '#cc966e', '#e1bb73'][Math.round(x + 12) % 3],
      );
    m.front = {
      door: '#3f7f94',
      frame: '#f4efe0',
      arch: '#f0dfb4',
      aprons: ['#7ca9b0', '#cc966e', '#e1bb73'],
    };
  }
  if (l.style === 'swahili')
    m.front = { door: '#6a4630', frame: '#7a5a40', arch: '#f6ecd6', studs: '#c9a35c' };
  if (l.style === 'andalusian')
    m.front = {
      door: '#5b3f2c',
      frame: '#d9b36a',
      arch: '#e0b85f',
      lattice: '#3f4447',
      flowers: true,
    };
  if (l.style === 'mexican')
    m.front = { door: '#2f7a78', frame: '#f6efdf', arch: '#f6efdf', bars: '#3f4447' };
  if (l.style === 'brazilian') m.front = { door: '#2f6f9f', frame: '#e6b94f', shutters: '#2f6f9f' };
  if (l.style === 'pondhouse')
    m.front = { door: '#7a4632', frame: '#8a5a43', timber: '#8a5a43', lattice: '#7a4632' };
  if (l.style === 'joglo') {
    // Four carved pillars on the lines of the inner walls carry the high middle roof.
    for (const x of [-8.2, -3.4])
      for (const z of [-7.2, -4.8]) box(x, 0.75, z, 0.22, 1.25, 0.22, '#745638');
    pitchedRoof(l.accent, { pitch: 0.3, overhang: 0.6 });
    pitchedRoof('#846348', {
      x: -5.85,
      w: 6.4,
      d: 4.4,
      top: WALL_TOP + 0.9,
      pitch: 0.75,
      overhang: 0.25,
      ridge: '#6b4d36',
    });
    m.front = { door: '#6d4a31', frame: '#5f4630', timber: '#745638', lattice: '#6d4a31' };
  }
  if (l.style === 'adobe') {
    // Low-pitched clay tile roof with projecting timber vigas over thick earthen walls.
    pitchedRoof(l.accent, { pitch: 0.24, overhang: 0.45, ridge: '#94694f' });
    for (let i = 0; i < 12; i++)
      facade('cylinder', [-12.6 + i * 1.23, 2.52, -0.75], [0.14, 0.5, 0.14], '#7b5a3e', {
        rotation: [Math.PI / 2, 0, 0],
      });
    // Thick earthen side walls, open at the side door.
    box(-13.1, 0.65, -6, 0.45, 1.1, 10.2, l.wall);
    box(1.4, 0.65, -7.675, 0.45, 1.1, 6.85, l.wall);
    box(1.4, 0.65, -1.825, 0.45, 1.1, 1.85, l.wall);
    m.front = { door: '#3f6f86', frame: '#7b5a3e', step: '#a08e76' };
  }
  if (l.style === 'round' || l.style === 'compound') {
    buildRoundHomes(m, l, removeObjects);
  }
  // Species-inspired silhouettes and growing layouts, not botanical specimens.
  if (['terrace', 'seasonal'].includes(l.planting)) {
    for (let i = 0; i < 3; i++) {
      const x = 6 + i * 3.25;
      m.tag('garden/terrace#');
      box(x, 0.25 + i * 0.23, 4.6, 2.55, 0.45 + i * 0.46, 5.8, '#aca68c');
      box(x, 0.48 + i * 0.46, 4.6, 2.2, 0.03, 5.45, '#746a47', { surface: 'soil' });
      for (const p of m.plants)
        if (Math.abs(p.stem.pos[0] - x) < 1 && p.stem.pos[2] > 0) {
          for (const o of p.parts || [p.stem, ...p.leaves, p.fruit]) o.pos[1] += i * 0.46;
        }
    }
  }
  if (['banana', 'palm', 'tropical', 'enset-inspired'].includes(l.planting)) {
    for (const [x, z] of [
      [3.8, 8.1],
      [13.2, -4.2],
    ]) {
      m.tag('garden/palm#');
      buildTree(m, x, z, 0.85, { style: 'palm', foliage: ['#72915d', '#7f9e64', '#8da674'] });
    }
  }
  if (l.planting === 'xeric') {
    m.tag('garden/succulents');
    for (let i = 0; i < 6; i++) {
      const x = 3.5 + i * 0.45;
      mesh('cone', [x, 0.52, 8.7], [0.16, 0.9, 0.16], '#88a58a');
    }
    for (const p of m.plants) for (const leaf of p.leaves) leaf.color = '#91a579';
  }
  if (l.planting === 'bamboo') {
    for (const [x, z] of [
      [3.8, 8.1],
      [13.2, -4.2],
    ]) {
      m.tag('garden/bamboo#');
      for (let i = 0; i < 7; i++) {
        const bx = x + Math.sin(i * 2.4) * 0.45,
          bz = z + Math.cos(i * 2.4) * 0.45;
        cylinder(bx, 1.6, bz, 0.06, 3 + (i % 3) * 0.3, '#8fa65f');
        for (let j = 0; j < 4; j++) cylinder(bx, 0.65 + j * 0.58, bz, 0.067, 0.045, '#a9b17c');
        for (let j = 0; j < 3; j++) {
          const a = i * 2.4 + j * 1.8;
          mesh(
            'leaf',
            [bx + Math.cos(a) * 0.21, 1.65 + j * 0.34, bz + Math.sin(a) * 0.21],
            [0.66, 0.24, 0.12],
            '#6f945b',
            { vegetation: 'tree', rotation: [0, -a, 0.16] },
          );
        }
      }
    }
  }
  if (['herb', 'flower', 'vegetable', 'mixed'].includes(l.planting)) {
    // A raised bed whose plants follow the layout: low herbs, bright flowers or vegetable rows.
    const kinds = l.planting === 'mixed' ? ['herb', 'flower', 'vegetable'] : [l.planting];
    m.tag('garden/planting-bed');
    box(4.6, 0.15, 8.7, 3.4, 0.3, 0.9, '#9c8466');
    for (let i = 0; i < 9; i++) {
      const kind = kinds[i % kinds.length],
        x = 3.2 + i * 0.35;
      if (kind === 'herb')
        mesh('foliage', [x, 0.42, 8.7], [0.32, 0.32, 0.32], i % 2 ? '#7f9f6a' : '#94a77a');
      else if (kind === 'flower') {
        cylinder(x, 0.45, 8.7, 0.025, 0.3, '#6f8e57');
        sphere(x, 0.63, 8.7, 0.035, '#d9bb68');
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal * Math.PI * 2) / 5;
          mesh(
            'leaf',
            [x + Math.cos(a) * 0.055, 0.63, 8.7 + Math.sin(a) * 0.055],
            [0.13, 0.12, 0.07],
            ['#d98c8c', '#e2c56e', '#b495c9'][i % 3],
            { rotation: [0, -a, 0] },
          );
        }
      } else mesh('leaf', [x, 0.4, 8.7], [0.5, 0.24, 0.28], i % 2 ? '#6f9a52' : '#88ad5e');
    }
  }
  m.tag();
  buildMelbourneStyle(l, m);
  if (l.farm) {
    buildFarm(l, m);
    // Paddocks reach well beyond the property, so the sky sits further out.
    m.skyDistance = 24;
  }
  if (l.metro === 'Melbourne') {
    addMelbourneStreet(l, m);
    // The neighbourhood widens the scene, so the sky sits further out.
    m.skyDistance = 16;
  }
  if (l.planting === 'pond') {
    m.tag('garden/pond');
    cylinder(3.5, 0.12, 6.8, 1.5, 0.2, '#a9bba5');
    m.pondWater = cylinder(3.5, 0.25, 6.8, 1.3, 0.04, '#7eb6bd');
    m.colliders.push({ x: 3.5, z: 6.8, w: 3, d: 3 });
    m.areaOverrides['Water tank'] = [61, 76];
    m.tag();
  }
  m.windObjects = m.objects
    .filter(
      (o) => ['foliage', 'leaf'].includes(o.shape) && o.vegetation === 'tree' && o.pos[1] > 1.5,
    )
    .map((o) => ({ mesh: o, base: [...o.pos] }));
  m.clouds = addClouds(m);
  m.sky = addSky(m);
  m.wetSurface = box(0, 0.025, 3, 29, 0.005, 18, '#6c9296', { opacity: 0, wetFilm: true });
  return m;
}

// Melbourne suburb house styles. The base house spans x -13.1..1.4 and z -11..-1, with its
// front wall at z -1 facing the garden. Roof parts use `roof`, so the Roof toggle applies.
function buildMelbourneStyle(l, m) {
  const { box, cylinder, roof, facade, flatRoof, pitchedRoof } = m,
    front = -1,
    across = (from, to, step, draw) => {
      for (let x = from; x <= to + 1e-9; x += step) draw(x);
    },
    veranda = (options) => {
      m.tag('house/veranda');
      addVeranda(m, options);
      m.tag();
    };
  switch (l.style) {
    case 'terrace':
      // Slate roof, firewalls at each side, decorated parapet and a cast-iron lace veranda.
      pitchedRoof('#4f5a63', { pitch: 0.5, ridge: '#3d464d' });
      m.front = { wall: 'brick', door: '#39534f', frame: '#efe9da', bare: ['left', 'right'] };
      facade('box', [-13.3, 1.85, -6], [0.3, 3.6, 10.6], l.wall);
      // Broken by the garage's side door.
      facade('box', [1.6, 1.85, -7.78], [0.3, 3.6, 7.05], l.wall);
      facade('box', [1.6, 1.85, -1.73], [0.3, 3.6, 2.05], l.wall);
      facade('box', [1.6, 3, -3.5], [0.3, 1.3, 1.5], l.wall);
      facade('box', [-5.85, WALL_TOP + 0.35, front - 0.02], [14.8, 0.7, 0.24], l.wall);
      facade('box', [-5.85, WALL_TOP + 0.74, front], [14.9, 0.1, 0.36], '#e6dcc4');
      across(-12.4, 0.8, 1.65, (x) =>
        facade('sphere', [x, WALL_TOP + 0.92, front], [0.28, 0.28, 0.28], l.wall),
      );
      veranda({ depth: 1.5, roof: '#76828a', post: '#2f3a40', lace: '#2f3a40', slope: 0.1 });
      break;
    case 'federation':
      // Terracotta hipped roof, projecting front gable, roughcast band and fretwork veranda.
      pitchedRoof(l.accent, { pitch: 0.55, ridge: '#8c4a30' });
      pitchedRoof(l.accent, {
        x: -10.65,
        z: -1.55,
        w: 4.9,
        d: 2.7,
        along: 'z',
        pitch: 0.6,
        overhang: 0.25,
        ends: [1],
      });
      m.front = { wall: 'brick', door: '#7d2f2a', frame: '#f1ece0', band: '#e6d8bd' };
      veranda({ depth: 1.4, roof: '#a9573b', post: '#f1ece0', lace: '#f1ece0' });
      break;
    case 'cottage-wb':
      // Weatherboards, corrugated-iron gable, skillion veranda and a white picket fence.
      m.front = { door: '#5f7d8a', frame: '#fbf8ee', boards: '#d2cab4' };
      pitchedRoof('#9aa4a8', { pitch: 0.5, ridge: '#7f898d' });
      veranda({ depth: 1.4, roof: '#a7b0b3', post: '#efece2' });
      m.tag('garden/picket-fence');
      // Along the lawn, as far as the driveway.
      across(-13, -3.1, 0.35, (x) => box(x, 0.32, 3.2, 0.08, 0.55, 0.05, '#f4f2ea'));
      box(-8.05, 0.45, 3.2, 10, 0.06, 0.05, '#f4f2ea');
      m.tag();
      break;
    case 'townhouse':
      // Flat roof, a timber-battened upper storey and a glass balcony.
      flatRoof('#3d4247');
      m.front = { door: '#c7a27c', frame: '#2b2f33', garage: '#c7a27c' };
      facade('box', [-3.5, WALL_TOP + 1.3, -6.2], [9.6, 2.45, 9.2], l.wall);
      facade('box', [-3.5, WALL_TOP + 2.58, -6.2], [9.9, 0.12, 9.5], '#2f3438');
      across(-8.1, -4.9, 0.32, (x) =>
        facade('box', [x, WALL_TOP + 1.3, -1.55], [0.1, 2.3, 0.08], l.accent),
      );
      for (const x of [-3.2, -0.6]) {
        facade('box', [x, WALL_TOP + 1.25, -1.58], [2.1, 1.7, 0.06], '#2b2f33');
        facade('box', [x, WALL_TOP + 1.25, -1.54], [1.95, 1.55, 0.05], '#7fa3b2', {
          surface: 'glass',
        });
      }
      m.tag('house/balcony');
      facade('box', [-3.5, WALL_TOP + 0.55, -0.9], [9.6, 0.85, 0.05], '#bfdbe6', {
        surface: 'glass',
      });
      facade('box', [-3.5, WALL_TOP + 1, -0.9], [9.7, 0.06, 0.08], '#2f3438');
      m.tag();
      break;
    case 'creambrick':
      // Cream brick, a low hipped terracotta roof and a wrought-iron porch.
      pitchedRoof(l.accent, { pitch: 0.32, overhang: 0.5, ridge: '#8b4a31' });
      m.front = { wall: 'brick', door: '#7a4a35', frame: '#fbf4dc', band: '#c98f63' };
      // The porch over the front door, with its iron railings either side of the step.
      m.tag('house/porch');
      roof('box', [-5.8, 2.52, front + 0.8], [3.8, 0.1, 1.8], l.accent, [0.08, 0, 0]);
      for (const x of [-7.5, -4.1]) {
        facade('cylinder', [x, 1.25, front + 1.6], [0.1, 2.4, 0.1], '#2e3134');
        const inner = x < -5.8 ? x + 0.75 : x - 0.75;
        box((x + inner) / 2, 0.85, front + 1.6, 0.8, 0.04, 0.04, '#2e3134');
        for (let i = 0; i <= 3; i++)
          box(x + ((inner - x) * i) / 3, 0.5, front + 1.6, 0.03, 0.7, 0.03, '#2e3134');
      }
      m.tag();
      break;
    case 'artdeco':
      // Flat roof with a stepped parapet, speed-line bands and a rounded front corner.
      flatRoof(l.wall, { parapet: l.wall });
      facade('box', [-5.85, WALL_TOP + 0.55, front - 0.05], [5, 0.5, 0.25], l.wall);
      facade('box', [-5.85, WALL_TOP + 0.9, front - 0.05], [2.4, 0.3, 0.25], l.wall);
      m.front = { door: '#2f5f5d', frame: '#f7ede0', stripes: l.accent };
      facade('cylinder', [1.3, WALL_TOP / 2 + 0.05, front - 0.1], [0.9, WALL_TOP, 0.9], l.wall);
      break;
    case 'postwar-wb': {
      // Weatherboards, a low corrugated gable, a small porch and a rotary clothesline.
      m.front = { door: '#8c5a4a', frame: '#f6f4e6', boards: '#bfc8ab' };
      pitchedRoof('#868e90', { pitch: 0.36, ridge: '#6f7779' });
      m.tag('house/porch');
      roof('box', [-5.8, 2.45, front + 0.7], [3, 0.08, 1.5], '#969ea0', [0.15, 0, 0]);
      for (const x of [-7.15, -4.45])
        facade('cylinder', [x, 1.2, front + 1.3], [0.1, 2.3, 0.1], '#f6f4e6');
      m.tag('garden/clothesline');
      const [cx, cz] = [-11.4, 3.4];
      cylinder(cx, 1.0, cz, 0.05, 2.0, '#9aa0a2');
      for (const angle of [0, Math.PI / 2])
        box(cx, 1.95, cz, 2.6, 0.04, 0.04, '#9aa0a2', { rotation: [0, angle, 0] });
      for (const r of [0.5, 0.9, 1.25])
        for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5])
          box(
            cx + Math.cos(angle) * r,
            1.93,
            cz + Math.sin(angle) * r,
            0.02,
            0.02,
            r * 1.4,
            '#d8d8d0',
            {
              rotation: [0, angle, 0],
            },
          );
      m.tag();
      break;
    }
    case 'beachhouse':
      // Weatherboards, a skillion roof and a raised timber deck with a balustrade.
      m.front = { door: '#e0a84f', frame: '#fdfcf6', boards: '#a3b8c2', step: null };
      pitchedRoof('#d9d6cc', { pitch: 0.2, overhang: 0.6, ridge: '#c2bfb4' });
      m.tag('house/deck');
      box(-8.15, 0.3, front + 1.4, 10.1, 0.12, 2.8, '#b28b62');
      for (const x of [-13, -8.1, -3.3]) box(x, 0.15, front + 2.7, 0.15, 0.3, 0.15, '#8f6e4c');
      // The rail along its edge, open where the steps go down.
      for (const [from, to] of [
        [-13.1, -6.7],
        [-4.9, -3.2],
      ]) {
        across(from, to, (to - from) / Math.round((to - from) / 0.4), (x) =>
          box(x, 0.65, front + 2.72, 0.05, 0.6, 0.05, l.accent),
        );
        box((from + to) / 2, 0.97, front + 2.72, to - from, 0.06, 0.08, l.accent);
        m.colliders.push({ x: (from + to) / 2, z: front + 2.72, w: to - from, d: 0.1 });
      }
      box(-5.8, 0.12, front + 3.05, 1.7, 0.2, 0.55, '#a37c55');
      m.tag();
      break;
  }
}

// A Melbourne street around the property: footpaths, nature strips, kerbs, a road with a centre
// line, street trees and lights, and neighbouring houses in the suburb's style. Neighbours sit
// across the road and on both sides, outside the playable property.
const NEIGHBOUR_LOOK = {
  terrace: {
    attached: true,
    roof: 'gable',
    walls: ['#c9a98a', '#b9886a', '#d8c3a5', '#a77e66'],
    roofs: ['#4f5a63'],
  },
  federation: {
    roof: 'gable',
    walls: ['#a6573f', '#b2644a', '#9a4f3a'],
    roofs: ['#b5633f', '#a9573b'],
  },
  'cottage-wb': {
    roof: 'gable',
    walls: ['#e4ddc9', '#d8e0d4', '#e8d9c4', '#cfd9dd'],
    roofs: ['#9aa4a8', '#8a9497'],
  },
  townhouse: {
    attached: true,
    roof: 'flat',
    upper: true,
    walls: ['#5d676f', '#7a6f66', '#4f5a60', '#8a8f91'],
    roofs: ['#3d4247'],
  },
  creambrick: {
    roof: 'hip',
    walls: ['#e7d6a6', '#dccb98', '#efe0b6'],
    roofs: ['#a85a3c', '#9c4f34'],
  },
  artdeco: {
    roof: 'flat',
    walls: ['#ead7c1', '#e3cfb6', '#d9e2dc', '#f0e2cf'],
    roofs: ['#cbbba6'],
  },
  'postwar-wb': {
    roof: 'gable',
    walls: ['#d5dcc2', '#e2dcc8', '#c9d6d8', '#dfd3bd'],
    roofs: ['#868e90', '#7d8789'],
  },
  beachhouse: {
    roof: 'skillion',
    walls: ['#b9cbd3', '#d6dcd5', '#c4d3c9', '#e1d6c3'],
    roofs: ['#d9d6cc', '#c8ccc8'],
  },
};
function addMelbourneStreet(l, m) {
  const look = NEIGHBOUR_LOOK[l.style];
  if (!look) return;
  const streetStart = m.objects.length;
  m.neighbourHouses = [];
  const { box, cylinder, sphere, windows } = m,
    grass = '#a5bd87',
    pick = (list, i) => list[i % list.length];
  // Ground beyond the property: the road and the opposite side, and the lots either side.
  box(0, -0.53, 23.6, 69, 1, 19.7, '#a9b585');
  box(0, -0.035, 23.6, 68.8, 0.1, 19.5, grass);
  for (const side of [-1, 1]) {
    box(side * 25.65, -0.53, 0, 17.7, 1, 27.5, '#a9b585');
    box(side * 25.65, -0.035, 0, 17.5, 0.1, 27.3, grass);
  }
  // Footpath and kerb on the property side; road with a dashed centre line; far side.
  box(0, 0.025, 12.9, 33.6, 0.03, 1.2, '#d8d3c6');
  box(0, 0.035, 13.75, 68.8, 0.09, 0.22, '#c9c8c2');
  box(0, 0.02, 17.25, 68.8, 0.04, 6.8, '#4b5157');
  for (let x = -32; x <= 32; x += 4) box(x, 0.045, 17.25, 2, 0.01, 0.14, '#f2f0e6');
  box(0, 0.035, 20.75, 68.8, 0.09, 0.22, '#c9c8c2');
  box(0, 0.025, 21.6, 68.8, 0.03, 1.2, '#d8d3c6');
  box(0, 0.03, 12.9, 3, 0.04, 1.8, '#cfcabd'); // crossover at the front gate
  // Street trees and lights along both nature strips.
  for (const [z, offset] of [
    [12.25, 0],
    [22.75, 3.5],
  ])
    for (let x = -28 + offset; x <= 28; x += 8) {
      if (z < 13 && Math.abs(x) > 16) continue;
      if (Math.abs(x) < 2.5) continue;
      cylinder(x, 0.9, z, 0.12, 1.8, '#7a6249');
      sphere(x, 2.2, z, 1.1, '#6f9a5c');
    }
  for (const [x, z] of [
    [-10, 13.4],
    [10, 13.4],
    [-24, 21.1],
    [0, 21.1],
    [24, 21.1],
  ]) {
    cylinder(x, 1.4, z, 0.06, 2.8, '#6c7377');
    box(x, 2.85, z + (z < 17 ? 0.35 : -0.35), 0.25, 0.1, 0.7, '#6c7377');
    box(x, 2.78, z + (z < 17 ? 0.6 : -0.6), 0.22, 0.06, 0.22, '#f3e7c3', { streetLight: true });
    // The warm pool it casts on the street at night (toggled with the lamp in world3d.js).
    for (const [i, [size, poolOpacity, color]] of [
      [6, 0.13, '#ffbf6a'],
      [3, 0.2, '#ffd08a'],
    ].entries())
      box(x, 0.12 + i * 0.004, z + (z < 17 ? 0.6 : -0.6), size, 0.01, size, color, {
        shape: 'cylinder',
        opacity: 0,
        emission: 1,
        rounded: false,
        streetLightPool: true,
        poolOpacity,
      });
  }
  // Neighbouring houses: fronts face the street.
  const house = (x, z, width, depth, facing, i) => {
    const first = m.objects.length;
    // Vary each lot's built form as well as its paint; keep attached terraces
    // within their narrow frontage and detached houses within their own lot.
    width *= look.attached ? 0.96 + (i % 3) * 0.018 : 0.91 + (i % 4) * 0.035;
    depth *= 0.95 + (i % 3) * 0.035;
    const wall = pick(look.walls, i),
      roofColor = pick(look.roofs, i),
      height = 2.65 + i * 0.03,
      frontZ = z + (facing * depth) / 2;
    box(x, height / 2 + 0.05, z, width, height, depth, wall, { neighbour: true });
    if (look.roof === 'flat') {
      box(x, height + 0.12, z, width + 0.2, 0.16, depth + 0.2, roofColor);
      if (look.upper) box(x - width * 0.15, height + 1.2, z, width * 0.7, 2.2, depth * 0.85, wall);
    } else if (look.roof === 'skillion')
      box(x, height + 0.35, z, width + 0.5, 0.12, depth + 0.6, roofColor, {
        rotation: [facing * 0.14, 0, 0],
      });
    else {
      const pitch = look.roof === 'hip' ? 0.32 : 0.5,
        run = depth / 2 + 0.3,
        rise = run * Math.tan(pitch);
      for (const side of [-1, 1])
        box(
          x,
          height + rise / 2,
          z + (side * run) / 2,
          width + 0.4,
          0.1,
          run / Math.cos(pitch),
          roofColor,
          {
            rotation: [side * pitch, 0, 0],
          },
        );
    }
    // Front door and windows (windows glow at night like the property's).
    if (i % 3 === 0) {
      // Covered entry with two slim posts.
      const canopyX = x - width * 0.25,
        canopyZ = frontZ + facing * 0.5;
      box(canopyX, 2.35, canopyZ, 1.3, 0.08, 0.95, roofColor);
      for (const side of [-1, 1])
        cylinder(canopyX + side * 0.58, 1.17, frontZ + facing * 0.9, 0.04, 2.3, wall);
    } else if (i % 3 === 1) {
      // Projecting bay window on this lot.
      box(x + width * 0.17, 1.35, frontZ + facing * 0.2, width * 0.37, 1.7, 0.4, wall);
      windows.push(
        box(x + width * 0.17, 1.55, frontZ + facing * 0.41, width * 0.3, 1.05, 0.045, '#8abec5', {
          opacity: 0.68,
        }),
      );
    } else {
      // Slatted window shade and a planted front box.
      for (let j = 0; j < 5; j++)
        box(
          x + width * 0.15,
          2.16 + j * 0.05,
          frontZ + facing * 0.12,
          width * 0.39,
          0.018,
          0.16,
          roofColor,
        );
      box(x + width * 0.15, 0.78, frontZ + facing * 0.2, width * 0.4, 0.24, 0.35, '#9a8870');
      for (const side of [-1, 0, 1])
        sphere(
          x + width * 0.15 + side * width * 0.12,
          0.96,
          frontZ + facing * 0.2,
          0.17,
          '#79916a',
        );
    }
    box(x - width * 0.25, 1.12, frontZ + facing * 0.03, 1, 2.1, 0.06, '#5b4636');
    windows.push(
      box(x + width * 0.15, 1.55, frontZ + facing * 0.03, width * 0.35, 1.1, 0.05, '#8abec5', {
        opacity: 0.68,
      }),
    );
    if (!look.attached)
      box(x, 0.45, frontZ + facing * 1.6, width + 1.6, 0.7, 0.08, i % 2 ? '#f1ede2' : '#8d7a63');
    const type = 'neighbour' + (i + 1),
      parts = m.objects.slice(first);
    for (const part of parts) part.neighbourHouse = type;
    m.neighbourHouses.push({
      ...neighbourProfiles[i],
      type,
      x,
      z,
      w: width,
      d: depth,
      facing,
      attached: !!look.attached,
      parts,
    });
  };
  const across = look.attached ? 4.8 : 11,
    width = look.attached ? 4.6 : 7.4;
  let i = 0;
  // Keep each facade inside the street (attached: 12 across + 6 beside = 18 profiles).
  for (let x = -30 + across / 2; x + across / 2 <= 30; x += across)
    house(x, 27.2, width, 6.4, -1, i++);
  for (const side of [-1, 1]) {
    // Beside the property: houses facing the same street, set back from the footpath.
    if (look.attached) {
      for (let k = 0; k < 3; k++) house(side * (19.6 + k * across), -2.5, width, 9, 1, i++);
    } else house(side * 25.5, -1.5, width + 1.5, 8.5, 1, i++);
  }
  for (const part of m.objects.slice(streetStart)) part.regionalStreet = true;
}

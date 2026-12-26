// The two homes with round rooms: one great round house, and a compound of small ones round a court
// with a sitting room and a store at the front. Their walls are built low, to look into; the full
// height and the thatched roofs are parts that go while the rooms are open (see house-front.js).

const THATCH = '#9f946b',
  EARTH = '#8d6f4c',
  WOOD = '#7b5a3e',
  CLAY = '#a4623f',
  LOW = 1,
  FLOOR = 0.23;

export function buildRoundHomes(m, l, removeObjects) {
  const { box, cylinder, sphere, mesh, facade, roof, flatRoof, colliders, tag } = m,
    great = l.style === 'round',
    wall = l.wall;
  // The rooms as they were, but not the garden round them. The great house stands clear of the old
  // front walls too; the compound keeps them.
  const inHouse = (x, z) => x > -13.3 && x < 1.6 && z < (great ? -0.9 : -1) && z > -11.3;
  removeObjects((o) => o !== m.dynamic.garageDoor && inHouse(o.pos[0], o.pos[2]));
  colliders.splice(0, colliders.length, ...colliders.filter((c) => !inHouse(c.x, c.z)));
  m.windows.splice(0, m.windows.length, ...m.windows.filter((w) => m.objects.includes(w)));

  const solid = (x, z, w, d) => colliders.push({ x, z, w, d });
  // A round wall with openings at given angles (from +x towards the garden), and its thatched roof.
  const room = (cx, cz, r, openings, { top, over, high, panes = [] }) => {
    cylinder(cx, 0.12, cz, r + 0.1, 0.22, '#cfb78b');
    const gaps = openings
        .map(({ a, width }) => [a - width / 2 / r, a + width / 2 / r])
        .sort((p, q) => p[0] - q[0]),
      arcs = gaps.map(([, end], i) => [
        end,
        i + 1 < gaps.length ? gaps[i + 1][0] : gaps[0][0] + Math.PI * 2,
      ]);
    for (const [from, to] of arcs) {
      const count = Math.ceil(((to - from) * r) / 0.75),
        step = (to - from) / count,
        long = 2 * (r + 0.12) * Math.tan(step / 2);
      for (let i = 0; i < count; i++) {
        const a = from + (i + 0.5) * step,
          x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r,
          rotation = [0, -a + Math.PI / 2, 0];
        box(x, 0.1 + LOW / 2, z, long, LOW, 0.2, wall, { rotation, rounded: false });
        facade('box', [x, 0.1 + top / 2, z], [long, top, 0.25], wall, { rotation, rounded: false });
        // A painted band round the wall.
        facade('box', [x, 0.62, z], [long, 0.34, 0.27], EARTH, { rotation, rounded: false });
        for (const e of [-0.25, 0.25])
          solid(x - Math.sin(a) * long * e, z + Math.cos(a) * long * e, 0.36, 0.36);
      }
    }
    for (const { a, width } of openings) {
      const x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r;
      facade('box', [x, (2.05 + top + 0.1) / 2, z], [width + 0.1, top + 0.1 - 2.05, 0.25], wall, {
        rotation: [0, -a + Math.PI / 2, 0],
      });
    }
    for (const a of panes) {
      const x = cx + Math.cos(a) * (r + 0.02),
        z = cz + Math.sin(a) * (r + 0.02),
        rotation = [0, -a + Math.PI / 2, 0];
      facade('box', [x, 1.55, z], [0.8, 0.8, 0.3], WOOD, { rotation });
      const pane = facade('box', [x, 1.55, z], [0.64, 0.64, 0.34], '#8abec5', { rotation });
      pane.facadePane = true;
      m.windows.push(pane);
    }
    // Thatch, laid in courses that lap over one another.
    const eave = top + 0.1 - 0.35;
    for (let i = 0; i < 4; i++) {
      const part = 1 - i * 0.23,
        cone = roof(
          'cone',
          [cx, eave + high * (i * 0.23 + part / 2) + 0.05 * i, cz],
          [over * 2 * (part + 0.02), high * part, over * 2 * (part + 0.02)],
          i % 2 ? '#a89a6c' : THATCH,
        );
      cone.surface = 'timber';
    }
    roof(
      'cylinder',
      [cx, top + 0.1 - 0.35 + high - 0.05, cz],
      [over * 0.12, over * 0.1, over * 0.12],
      EARTH,
    );
  };
  // Servo-driven woven shutter inside a rear wall replaces the removed blinds.
  const shutter = (cx, cz, r) => {
    tag('house/shutter');
    m.dynamic.blinds = box(cx, 0.85, cz - r + 0.24, 1.2, 0.5, 0.05, '#c6ad83');
    tag();
  };

  // --- What they live with, all made here ----------------------------------------------------------
  const bed = (x, z, w = 1.4, d = 2.05) => {
    tag('furniture/woven-bed#');
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        cylinder(x + a * (w / 2 - 0.06), 0.4, z + b * (d / 2 - 0.06), 0.045, 0.36, WOOD);
    box(x, 0.56, z, w, 0.09, d, WOOD);
    box(x, 0.68, z, w - 0.08, 0.16, d - 0.08, '#efe4cf', { soft: 'cushion', roughness: 1 });
    box(x, 0.77, z + d * 0.14, w - 0.02, 0.1, d * 0.68, l.accent, { soft: 'cover', roughness: 1 });
    box(x, 0.84, z - d * 0.38, w * 0.62, 0.14, 0.36, '#f4ead6', { soft: 'pillow', roughness: 1 });
    solid(x, z, w, d);
  };
  const stool = (x, z) => {
    tag('furniture/stool#');
    cylinder(x, 0.42, z, 0.12, 0.38, WOOD);
    cylinder(x, 0.63, z, 0.21, 0.07, '#966f4b');
  };
  const lowTable = (x, z) => {
    tag('furniture/low-table#');
    cylinder(x, 0.4, z, 0.16, 0.36, WOOD);
    cylinder(x, 0.61, z, 0.48, 0.08, '#a37c55');
    mesh('bowl', [x - 0.12, 0.7, z + 0.05], [0.26, 0.13, 0.26], CLAY);
    mesh('vase', [x + 0.18, 0.75, z - 0.1], [0.15, 0.22, 0.15], '#8a4f33');
    solid(x, z, 0.8, 0.8);
  };
  const jar = (x, z, s = 1, color = CLAY) => {
    tag('furniture/water-jar#');
    sphere(x, FLOOR + 0.3 * s, z, 0.3 * s, color, { roughness: 0.9 });
    cylinder(x, FLOOR + 0.6 * s, z, 0.13 * s, 0.14 * s, color);
    cylinder(x, FLOOR + 0.67 * s, z, 0.17 * s, 0.04 * s, '#8a4f33');
    solid(x, z, 0.5 * s, 0.5 * s);
  };
  const basket = (x, z, s = 1) => {
    tag('furniture/basket#');
    cylinder(x, FLOOR + 0.2 * s, z, 0.24 * s, 0.4 * s, '#c19a5f');
    for (const y of [0.1, 0.25]) cylinder(x, FLOOR + y * s, z, 0.25 * s, 0.05 * s, '#9a5a3a');
    cylinder(x, FLOOR + 0.43 * s, z, 0.26 * s, 0.06 * s, '#d6b37a');
  };
  const hearth = (x, z) => {
    tag('furniture/hearth#');
    cylinder(x, FLOOR + 0.03, z, 0.55, 0.06, '#6f665b');
    for (let i = 0; i < 3; i++)
      sphere(
        x + Math.cos(i * 2.1) * 0.27,
        FLOOR + 0.14,
        z + Math.sin(i * 2.1) * 0.27,
        0.13,
        '#7f776b',
      );
    sphere(x, FLOOR + 0.42, z, 0.27, '#3c3833', { roughness: 0.6 });
    cylinder(x, FLOOR + 0.62, z, 0.2, 0.05, '#4a443d');
    solid(x, z, 1, 1);
  };
  const shelf = (x, z, w, d) => {
    tag('furniture/shelf#');
    for (const y of [0.5, 0.95, 1.35]) box(x, y, z, w, 0.05, d, WOOD);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        box(x + a * (w / 2 - 0.04), 0.8, z + b * (d / 2 - 0.04), 0.06, 1.16, 0.06, '#6b4d35');
    const long = Math.max(w, d);
    for (let i = 0; i < 3; i++) {
      const at = (i - 1) * long * 0.3;
      cylinder(
        x + (w > d ? at : 0),
        1.09,
        z + (w > d ? 0 : at),
        0.12,
        0.22,
        [CLAY, '#c19a5f', '#8a4f33'][i],
      );
    }
    solid(x, z, w, d);
  };
  const washstand = (x, z) => {
    tag('furniture/wash-stand#');
    box(x, 0.55, z, 0.7, 0.62, 0.5, '#a37c55');
    mesh('bowl', [x, 0.94, z], [0.52, 0.18, 0.44], '#efe8d8', { roughness: 0.3 });
    mesh('vase', [x + 0.24, 0.98, z - 0.14], [0.14, 0.26, 0.14], CLAY);
    solid(x, z, 0.7, 0.5);
  };
  const mat = (x, z, w, d, color) => {
    tag('furniture/woven-mat#');
    box(x, FLOOR + 0.012, z, w, 0.02, d, color, { soft: 'rug', roughness: 1 });
  };
  const sacks = (x, z) => {
    tag('furniture/grain-sacks#');
    for (const [dx, y, dz] of [
      [-0.3, 0.42, 0],
      [0.3, 0.42, 0.04],
      [0, 0.75, 0.02],
    ])
      box(x + dx, y, z + dz, 0.56, 0.36, 0.42, '#d8c39a', { soft: 'pillow', roughness: 1 });
    solid(x, z, 1.15, 0.5);
  };

  if (great) {
    const [cx, cz, r] = [-6, -6, 5.2],
      door = { a: Math.PI / 2, width: 1.5 },
      store = { a: 0.72, width: 2.2 };
    room(cx, cz, r, [door, store], {
      top: 2.4,
      over: 6,
      high: 3.9,
      panes: [Math.PI, 2.45, -0.75, -2.4],
    });
    shutter(cx, cz, r);
    // The pole in the middle that holds up the roof.
    cylinder(cx, 0.8, cz, 0.13, 1.2, WOOD);
    facade('cylinder', [cx, 2.9, cz], [0.26, 5.4, 0.26], WOOD);
    solid(cx, cz, 0.3, 0.3);
    m.homeDoors = [
      { x: cx, z: cz + r, yaw: 0, width: door.width, head: 2.05 },
      {
        x: cx + Math.cos(store.a) * r,
        z: cz + Math.sin(store.a) * r,
        yaw: Math.PI / 2 - store.a,
        width: store.width,
        head: 2.05,
        garage: true,
      },
    ];
    const roller = m.dynamic.garageDoor;
    roller.pos[0] = m.homeDoors[1].x;
    roller.pos[2] = m.homeDoors[1].z;
    roller.size[0] = 2.1;
    roller.color = '#b48f57';
    roller.rotation[1] = m.homeDoors[1].yaw;
    bed(-9.35, -7.7);
    mat(-8.1, -4.6, 1.9, 1.5, '#b5803f');
    lowTable(-8.1, -4.9);
    for (const [x, z] of [
      [-8.9, -4.5],
      [-7.4, -4.4],
      [-8.2, -5.75],
    ])
      stool(x, z);
    washstand(-6.6, -10.3);
    jar(-5.3, -10.25, 1.1);
    hearth(-2.35, -8.5);
    shelf(-1.45, -6.2, 0.35, 1.3);
    for (const [x, z, s] of [
      [-1.75, -4.9, 1.1],
      [-2.15, -4.3, 0.85],
    ])
      basket(x, z, s);
    // One round room shared by six areas: each area is a zone around its point, kept inside the
    // wall, so devices for one area do not land among another's. Zones are [x0, x1, z0, z1]
    // relative to the centre.
    for (const [name, x0, x1, z0, z1] of [
      ['Bedroom', -3.6, -1.0, -3.0, 0.0],
      ['Bathroom', -0.9, 1.3, -4.4, -1.4],
      ['Kitchen', 1.32, 4.1, -2.7, 0.25],
      ['Utility room', 1.4, 4.3, 0.3, 1.8],
      ['Living room', -3.6, -0.9, 0.1, 3.0],
      ['Garage', -0.8, 3.0, 1.9, 3.6],
    ]) {
      const zone = m.rooms.find((room) => room[0] === name);
      zone.splice(1, 4, cx + (x0 + x1) / 2, cz + (z0 + z1) / 2, wall, [x1 - x0, z1 - z0]);
    }
    m.areaOverrides = {
      Bedroom: [25, 20],
      Bathroom: [32, 17],
      Kitchen: [38, 24],
      'Utility room': [40, 32],
      'Living room': [25, 35],
      Garage: [40, 39],
      Entrance: [31, 48],
    };
    m.floorHeight = (x, z) => (Math.hypot(x - cx, z - cz) < r + 0.1 ? FLOOR : 0);
    m.front = { door: '#7a5638', frame: WOOD, garage: '#b48f57' };
  } else {
    // The yard they all stand in.
    box(-5.85, 0.12, -6, 14.7, 0.22, 10.2, '#cfb78b');
    m.floorHeight = (x, z) => (x > -13.2 && x < 1.5 && z < -0.9 && z > -11.1 ? FLOOR : 0);
    const huts = [
      [-10.6, Math.PI / 4],
      [-5.8, Math.PI / 2],
      [-1, (Math.PI * 3) / 4],
    ];
    for (const [x, a] of huts)
      room(x, -8.4, 2.2, [{ a, width: 1.25 }], {
        top: 2.3,
        over: 2.75,
        high: 2,
        panes: x < -9 ? [Math.PI] : x > -2 ? [0] : [],
      });
    shutter(-10.6, -8.4, 2.2);
    m.homeDoors = huts.map(([x, a]) => ({
      x: x + Math.cos(a) * 2.2,
      z: -8.4 + Math.sin(a) * 2.2,
      yaw: Math.PI / 2 - a,
      width: 1.25,
      head: 2.05,
    }));
    // The sitting room and the store, flat-roofed, either side of the way in.
    m.extraWalls = [
      ['living-left', 'z', -13.1, -5.4, -1, [], -1],
      ['living-back', 'x', -5.4, -13.1, -8.2, [], -1],
      ['living-right', 'z', -8.2, -5.4, -1, [{ at: -3.2, width: 1.3, open: true }], 1],
      ['store-left', 'z', -3.4, -5.4, -1, [{ at: -3.2, width: 1.3, open: true }], -1],
      ['store-back', 'x', -5.4, -3.4, 1.4, [], -1],
      ['store-right', 'z', 1.4, -5.4, -1, [], 1],
    ].map(([id, axis, at, from, to, openings, out]) => ({
      id,
      axis,
      at,
      from,
      to,
      openings,
      out,
      parts: [],
    }));
    for (const w of m.extraWalls) {
      const stops = [
        w.from,
        ...w.openings.flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2]),
        w.to,
      ];
      for (let i = 0; i < stops.length; i += 2) {
        const middle = (stops[i] + stops[i + 1]) / 2,
          long = stops[i + 1] - stops[i],
          [x, z, wide, deep] =
            w.axis === 'x' ? [middle, w.at, long, 0.18] : [w.at, middle, 0.18, long];
        w.parts.push(box(x, 0.1 + 0.95 / 2, z, wide, 0.95, deep, wall));
        solid(x, z, wide, deep);
      }
    }
    for (const x of [-10.65, -1]) flatRoof(wall, { x, z: -3.2, w: 5.1, d: 4.7, parapet: wall });
    bed(-11.6, -8.5, 1.3, 2);
    basket(-9.4, -9.7, 0.9);
    washstand(-6.4, -10);
    jar(-5, -9.9, 1.1);
    shelf(0.1, -9.4, 0.35, 1.2);
    for (const [x, z] of [
      [-2.2, -9.4],
      [-1.6, -9.9],
    ])
      basket(x, z);
    mat(-10.7, -3.1, 2.1, 1.8, '#b5803f');
    lowTable(-10.9, -3);
    for (const [x, z] of [
      [-11.8, -3.2],
      [-10.1, -2.4],
      [-10.4, -4],
    ])
      stool(x, z);
    hearth(-7.2, -5);
    jar(-7.4, -1.7, 0.9);
    sacks(0.5, -4.9);
    sacks(-2.5, -4.9);
    m.front = { door: '#6d4a31', frame: WOOD, diamonds: ['#5a3a2c', '#efe6d2'], garage: '#8a6a47' };
  }
  tag();
}

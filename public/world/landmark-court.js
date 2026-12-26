import { fromWorld } from './world-math.js';
import {
  bridgeX,
  CHASM,
  COURT,
  inSentence,
  LANDMARK_AREA,
  landmarkFloor,
  landmarkPlace,
  RIM,
  RISE,
  TERRACE,
} from './landmark-places.js';

// The forecourt of the city's landmark (landmark-places.js), where the technician installs devices
// and runs the quests in quests/landmark-quests.js: a bench and a control desk, two fountains, and
// the gate to the steps. The building's lamps, the gate and the fountains do what the devices
// installed here are told to do, and nothing else in the world moves them.
//
// The pieces marked `standIn` are a plain picture of the building, its rock and the bridge. The
// detailed renderer leaves them out and draws its own (realm/).

const DROPS = 20;
const TAU = Math.PI * 2;
// A bridge rising evenly from the town's level to the forecourt.
const SLOPE = Math.atan2(RISE, CHASM),
  SPAN = Math.hypot(CHASM, RISE);

export function addLandmarkCourt(model, city) {
  const about = landmarkPlace(city),
    X = bridgeX(model.farm),
    { z: Z, y: Y, half, gateZ, gateHalf } = COURT,
    // Laid out here, and moved by nothing else: the Map Editor shows it locked (world-detach.js).
    mine = { landmarkCourt: true, editLock: 'landmark' };
  const box = (x, y, z, w, h, d, color, extra = {}) =>
      model.box(X + x, y, z, w, h, d, color, { ...mine, ...extra }),
    cylinder = (x, y, z, r, h, color, extra = {}) =>
      model.cylinder(X + x, y, z, r, h, color, { ...mine, ...extra }),
    solid = (x, z, w, d) => {
      const c = { x: X + x, z, w, d, editLock: 'landmark' };
      model.colliders.push(c);
      return c;
    };
  buildStandIn(model, about, X, mine);

  // The wall across the far side of the forecourt, with the gate in the middle of it.
  const wall = half[0] - gateHalf - 0.4;
  for (const side of [-1, 1]) {
    const x = side * (gateHalf + 0.4 + wall / 2);
    box(x, Y + 0.75, gateZ, wall, 1.5, 0.55, about.wall, { surface: 'stone' });
    box(x, Y + 1.56, gateZ, wall + 0.1, 0.14, 0.75, about.trim, { surface: 'plain' });
    solid(x, gateZ, wall, 0.6);
    const post = side * (gateHalf + 0.4);
    box(post, Y + 1.35, gateZ, 0.8, 2.7, 0.8, about.wall, { surface: 'stone' });
    box(post, Y + 2.78, gateZ, 1, 0.18, 1, about.trim, { surface: 'plain' });
    solid(post, gateZ, 0.8, 0.8);
  }
  // Each leaf turns on its post: parts are kept with how far along the leaf they are.
  const leaves = [-1, 1].map((side) => {
    const parts = [],
      part = (along, y, w, h, color) =>
        parts.push({
          along,
          mesh: box(side * (gateHalf - along), Y + y, gateZ, w, h, 0.1, color, {
            surface: 'steel',
            rounded: false,
          }),
        });
    for (let i = 0; i < 7; i++) part(0.24 + i * 0.44, 1.12, 0.07, 1.9, '#3b3f48');
    for (const y of [0.3, 1.15, 2]) part(gateHalf / 2, y, gateHalf - 0.1, 0.11, about.trim);
    return { side, pivot: X + side * gateHalf, parts };
  });
  const gateCollider = solid(0, gateZ, gateHalf * 2, 0.3);

  // Floodlights along the wall, looking up at the building.
  const lamps = [-13.4, -8.6, 8.6, 13.4].map((x) => {
    box(x, Y + 1.74, gateZ, 0.5, 0.24, 0.4, '#3b3f48', { surface: 'steel' });
    return box(x, Y + 1.98, gateZ - 0.06, 0.7, 0.3, 0.36, '#c9bf9c', {
      rotation: [0.6, 0, 0],
      emission: 0,
      surface: 'plain',
    });
  });

  // A fountain on each side of the way to the gate.
  const fountains = [-8.2, 8.2].map((x) => {
    const z = Z - 5.6;
    cylinder(x, Y + 0.28, z, 2.1, 0.56, about.wall, { surface: 'stone' });
    cylinder(x, Y + 0.6, z, 2.2, 0.12, about.trim, { surface: 'stone' });
    cylinder(x, Y + 0.67, z, 1.85, 0.03, '#4aa9bd', { surface: 'water', roughness: 0.12 });
    cylinder(x, Y + 1.05, z, 0.2, 0.9, about.wall, { surface: 'stone' });
    cylinder(x, Y + 1.52, z, 0.75, 0.14, about.trim, { surface: 'stone' });
    solid(x, z, 4.2, 4.2);
    return {
      at: [X + x, Y, z],
      jet: cylinder(x, Y + 2, z, 0.08, 0.01, '#90e1df', {
        opacity: 0,
        surface: 'water',
        fountainJet: { bowl: 0.76, below: 0.92 },
      }),
      drops: Array.from({ length: DROPS }, () =>
        Object.assign(
          box(x, Y + 1.6, z, 0.09, 0.2, 0.09, '#d4f1f2', {
            surface: 'water',
            opacity: 0,
            fountainSpray: true,
          }),
          { shape: 'sphere' },
        ),
      ),
    };
  });

  // The technician's bench: a laptop, a meter and a box of parts under a lamp.
  const bx = -5.4,
    bz = Z - 0.4,
    timber = { surface: 'timber' },
    steel = { surface: 'steel' };
  box(bx, Y + 0.92, bz, 2.6, 0.1, 1.1, '#a97f52', timber);
  box(bx, Y + 0.36, bz, 2.3, 0.06, 0.9, '#8d6a45', timber);
  for (const dx of [-1.18, 1.18])
    for (const dz of [-0.45, 0.45])
      box(bx + dx, Y + 0.45, bz + dz, 0.1, 0.9, 0.1, '#6f5236', timber);
  box(bx - 0.3, Y + 0.985, bz + 0.05, 0.62, 0.03, 0.42, '#4b5560', steel);
  box(bx - 0.3, Y + 1.2, bz - 0.19, 0.62, 0.42, 0.03, '#39424d', {
    ...steel,
    rotation: [-0.2, 0, 0],
  });
  const laptop = box(bx - 0.3, Y + 1.2, bz - 0.17, 0.55, 0.34, 0.02, '#5fd0e8', {
    screen: 'code',
    rotation: [-0.2, 0, 0],
    emission: 0.55,
    surface: 'plain',
  });
  box(bx + 0.45, Y + 1.03, bz + 0.1, 0.2, 0.12, 0.3, '#d9a441', { surface: 'plain' });
  box(bx + 0.92, Y + 1.11, bz - 0.12, 0.5, 0.28, 0.34, '#a8443a', { surface: 'plain' });
  box(bx + 0.4, Y + 0.52, bz, 0.8, 0.26, 0.6, '#5d7a86', { surface: 'plain' });
  solid(bx, bz, 2.6, 1.1);

  // The control desk: a lamp for what the program is doing with each of the three.
  const dx = 5.4;
  box(dx, Y + 0.55, bz, 1.9, 1.1, 0.8, '#596673', steel);
  box(dx, Y + 1.24, bz - 0.12, 1.9, 0.5, 0.5, '#46525e', { ...steel, rotation: [-0.5, 0, 0] });
  const signs = ['lights', 'gate', 'water'].map((what, i) => ({
    what,
    mesh: box(dx - 0.55 + i * 0.55, Y + 1.34, bz + 0.13, 0.34, 0.26, 0.05, '#46525e', {
      rotation: [-0.5, 0, 0],
      emission: 0,
      surface: 'plain',
    }),
  }));
  solid(dx, bz, 1.9, 0.9);

  // Beside the bridge there is nothing to stand on.
  for (const side of [-1, 1])
    solid(side * (half[0] / 2 + 2.5), RIM - CHASM / 2 - 0.7, half[0] - 4.4, CHASM + 1.4);

  // Its place among the rooms and areas the game installs devices in.
  const point = fromWorld(X, Z);
  model.rooms.push([
    about.name,
    X,
    Z,
    {
      community: true,
      type: 'landmark',
      bounds: {
        minX: X - half[0] + 0.5,
        maxX: X + half[0] - 0.5,
        minZ: COURT.topZ - 1.6,
        maxZ: RIM - 1,
      },
    },
    // Where devices stand: across the middle of the forecourt.
    [7.6, 6],
  ]);
  const area = [about.name, point.x, point.y, { ...LANDMARK_AREA }];
  model.community.areas.push(area);
  const floor = model.floorHeight;
  model.floorHeight = (x, z) => landmarkFloor(x, z, X) ?? floor?.(x, z) ?? 0;
  // Beside where the technician arrives, near enough to talk to at once.
  model.addActor('landmark:keeper', X + 1.9, Z + 0.9, '#6b5a86', '#bc9276');
  Object.assign(model.actors.at(-1), {
    community: true,
    name: about.keeper,
    area: about.name,
    section: about.name,
    role: 'Looks after ' + inSentence(about.name),
    heading: 0.3,
  });
  model.landmark = {
    type: 'landmark',
    name: about.name,
    area,
    // Everything a click on the building may land on.
    box: { min: [X - 60, 6, -330], max: [X + 60, 62, COURT.topZ] },
    // Where its name is shown from the town.
    sign: [X, RISE + TERRACE + 6, COURT.topZ],
    leaves,
    gateCollider,
    lamps,
    fountains,
    signs,
    laptop,
    now: { lights: 0, gate: 0, water: 0 },
  };
  return model.landmark;
}

// The building as plain shapes: its rock, the bridge, the terrace and a front in the city's colours.
function buildStandIn(model, { form, wall, roof, trim }, X, mine) {
  const extra = { ...mine, standIn: true },
    shape = (kind, x, y, z, w, h, d, color, more = {}) =>
      model.mesh(kind, [X + x, y, z], [w, h, d], color, { ...extra, ...more }),
    box = (...a) => shape('box', ...a),
    stone = { surface: 'stone' },
    top = RISE + TERRACE;
  box(0, RISE / 2 - 0.1, -267, 128, RISE - 0.1, 110, '#8b8578', { surface: 'terrain' });
  box(0, RISE - 0.1, -267, 128, 0.12, 110, '#93a878', { surface: 'grass' });
  box(0, RISE, COURT.z + 0.2, COURT.half[0] * 2 + 1, 0.24, 25, '#d3c8ae', stone);
  box(0, RISE - 0.05, -211.4, 10, 0.3, 6, '#d3c8ae', stone);
  box(0, RISE + TERRACE / 2, -286, 124, TERRACE, 84, wall, stone);
  for (let i = 0; i < 12; i++)
    box(
      0,
      RISE + ((i + 1) * TERRACE) / 24,
      COURT.stepsZ - 0.25 - i * 0.5,
      26,
      ((i + 1) * TERRACE) / 12,
      0.5,
      '#d3c8ae',
      stone,
    );
  // The bridge.
  // From the pavement at the end of the street to the bridge.
  box(0, -0.12, -96.6, 9, 0.2, 30.8, '#d3c8ae', stone);
  const deck = { ...stone, rotation: [SLOPE, 0, 0] },
    middle = RIM - CHASM / 2;
  box(0, RISE / 2 - 0.28, middle, 10, 0.5, SPAN, '#cbbfa4', deck);
  for (const side of [-1, 1]) box(side * 4.8, RISE / 2 + 0.45, middle, 0.35, 0.9, SPAN, wall, deck);
  for (let i = 0; i <= 5; i++)
    box(
      0,
      (RISE * i) / 5 / 2 - 4.5,
      RIM - (CHASM * i) / 5,
      8,
      (RISE * i) / 5 + 8,
      2.4,
      '#b3a88f',
      stone,
    );
  // The front: a hall with a door, and two towers.
  const z = -276,
    hall = (y, w, h, d, color = wall) => box(0, top + y + h / 2, z, w, h, d, color, stone);
  const windows = (y, w, n) => {
    for (let i = 0; i < n; i++)
      box((i - (n - 1) / 2) * (w / n), top + y, z + 12.6, 1.6, 3, 0.3, '#ffcf7a', {
        emission: 0.5,
        surface: 'plain',
        landmarkWindow: true,
      });
  };
  if (form === 'pagoda') {
    for (let i = 0; i < 5; i++) {
      hall(i * 7, 34 - i * 5, 5.6, 25 - i * 3);
      box(0, top + i * 7 + 6.2, z, 44 - i * 5.6, 1.1, 34 - i * 4, roof);
    }
    shape('cone', 0, top + 39, z, 3, 9, 3, trim);
    windows(3, 28, 5);
  } else {
    hall(0, 52, 15, 25);
    box(0, top + 15.4, z, 53, 0.9, 26, trim);
    windows(9, 44, 7);
    if (form === 'gable') shape('gable', 0, top + 20.5, z, 54, 9.6, 27, roof);
    if (form === 'cone') shape('cone', 0, top + 23, z, 34, 15, 27, roof);
    if (form === 'onion') {
      shape('cylinder', 0, top + 18, z, 19, 5, 19, wall, stone);
      shape('sphere', 0, top + 24, z, 21, 19, 21, roof);
      shape('cone', 0, top + 36, z, 2.4, 8, 2.4, trim);
    }
    if (form === 'spire') shape('cone', 0, top + 29, z, 15, 27, 15, roof);
    if (form === 'flat') {
      hall(15.8, 34, 9, 19);
      box(0, top + 25.2, z, 35, 0.9, 20, trim);
    }
    for (const side of [-1, 1]) {
      const x = side * 32;
      shape('cylinder', x, top + 11.5, z + 5, 11, 23, 11, wall, stone);
      shape('cylinder', x, top + 23.4, z + 5, 12.4, 1, 12.4, trim);
      if (form === 'onion') shape('sphere', x, top + 27.4, z + 5, 10.6, 10, 10.6, roof);
      else if (form === 'flat') shape('cylinder', x, top + 25, z + 5, 9.4, 2.6, 9.4, wall, stone);
      else
        shape(
          'cone',
          x,
          top + 24 + (form === 'spire' ? 8 : 5),
          z + 5,
          12,
          form === 'spire' ? 16 : 10,
          12,
          roof,
        );
    }
  }
  box(0, top + 3.6, z + 12.7, 6.4, 7.2, 0.4, '#5a4030', { surface: 'timber' });
  box(0, top + 7.4, z + 12.7, 7.4, 0.5, 0.6, trim);
}

// Moves what the program controls here. `levels` is how far on each is told to be, 0 to 1; the
// lamps fade up, the gate swings and the water rises rather than jumping.
export function updateLandmarkCourt(model, levels, dt, t, reduced) {
  const court = model.landmark;
  if (!court) return;
  const { now } = court;
  for (const [what, speed] of [
    ['lights', 2.2],
    ['gate', 0.9],
    ['water', 1.4],
  ]) {
    const to = Math.min(1, Math.max(0, levels[what] || 0)),
      step = dt * speed;
    now[what] = reduced ? to : now[what] + Math.min(step, Math.max(-step, to - now[what]));
  }
  for (const lamp of court.lamps) {
    lamp.emission = now.lights;
    lamp.color = now.lights > 0.02 ? '#ffe4a0' : '#c9bf9c';
  }
  // The leaves open away from whoever is coming up from the bridge.
  const eased = now.gate * now.gate * (3 - 2 * now.gate),
    turn = eased * 1.75,
    cos = Math.cos(turn),
    sin = Math.sin(turn);
  for (const { side, pivot, parts } of court.leaves)
    for (const { along, mesh } of parts) {
      mesh.pos[0] = pivot - side * along * cos;
      mesh.pos[2] = COURT.gateZ - along * sin;
      mesh.rotation[1] = -side * turn;
    }
  court.gateCollider.disabled = now.gate > 0.6;
  for (const { at, jet, drops } of court.fountains) {
    const [x, y, z] = at,
      high = 1.7 * now.water * (reduced ? 1 : 0.94 + 0.06 * Math.sin(t * 2.3));
    jet.size[1] = Math.max(0.01, high);
    jet.pos[1] = y + 1.6 + high / 2;
    jet.opacity = now.water > 0.02 ? 0.85 : 0;
    drops.forEach((drop, i) => {
      const k = ((reduced ? 0 : t) * 0.9 + i / DROPS) % 1,
        a = (i * 2.39996) % TAU,
        r = 0.1 + 1.55 * k;
      drop.pos[0] = x + Math.cos(a) * r;
      drop.pos[1] = y + 1.6 + high * (1 + 0.7 * k) - (high * 1.7 + 0.9) * k * k;
      drop.pos[2] = z + Math.sin(a) * r;
      drop.opacity = now.water > 0.25 ? 0.9 : 0;
    });
  }
  for (const { what, mesh } of court.signs) {
    mesh.emission = 0.15 + now[what] * 0.85;
    mesh.color = now[what] > 0.05 ? '#6fe39a' : '#8a5a4a';
  }
}

// How far on the devices installed at the landmark have its lamps, its gate and its fountains.
export function landmarkLevels(model, records, stateOf) {
  const levels = { lights: 0, gate: 0, water: 0 };
  for (const { device } of records) {
    if (device.area !== model.landmark?.name) continue;
    const s = stateOf(device);
    if (device.id === 'led')
      levels.lights = s.on ? Math.max(levels.lights, s.brightness) : levels.lights;
    if (device.id === 'gate' && s.on) levels.gate = 1;
    if (device.id === 'pump' && s.flow) levels.water = 1;
  }
  return levels;
}

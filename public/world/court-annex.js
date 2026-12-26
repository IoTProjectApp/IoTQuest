// The side wing of the courtyard homes: with their middle rooms open to the sky, the bathroom and the
// kitchen stand beside the garage instead, with the same furniture. The furniture is moved over from
// the rooms it was built in, and stood against the wing's walls.
import { editGroups, partBounds, snapshotGroup, transformGroup } from './world-layout.js';

const LEFT = 1.4,
  RIGHT = 5.45,
  BACK = -10.95,
  FRONT = -2.6,
  MIDDLE = -7.2,
  THICK = 0.18,
  HEIGHT = 0.95;
// Each piece: how it is turned, and the wall or place its sides go to. Numbers are where that edge
// (or middle, x and z) stands, in metres.
const INSIDE = { left: LEFT + 0.14, right: RIGHT - 0.12, back: BACK + 0.12, middle: MIDDLE - 0.12 };
const PLACES = {
  'furniture/bathtub#1': { turn: 0, left: INSIDE.left, back: INSIDE.back },
  'furniture/toilet#1': { turn: 0, x: 3.5, back: INSIDE.back },
  'furniture/vanity#1': { turn: 0, x: 4.75, back: INSIDE.back },
  'furniture/bathroom-mirror#1': { turn: 0, x: 4.75, back: INSIDE.back },
  'furniture/kitchen-cabinets#1': { turn: -Math.PI / 2, right: INSIDE.right, z: -4.95 },
  'furniture/refrigerator#1': { turn: 0, left: INSIDE.left, back: MIDDLE + 0.12 },
  // The table stands at the back of the court, clear of the doors.
  'furniture/dining-table#1': { turn: 0, x: -5.8, z: -9.85 },
};
// Pieces standing on another go with it.
const ON = {
  'furniture/kitchen-sink#1': 'furniture/kitchen-cabinets#1',
  'furniture/cooktop#1': 'furniture/kitchen-cabinets#1',
  'furniture/dining-chair#1': 'furniture/dining-table#1',
  'furniture/dining-chair#2': 'furniture/dining-table#1',
};

export function courtAnnex(model, location) {
  const annex = {
    x: (LEFT + RIGHT) / 2,
    z: (BACK + FRONT) / 2,
    w: RIGHT - LEFT,
    d: FRONT - BACK,
    keeps: (o) => o.editGroup in PLACES || o.editGroup in ON,
    build,
  };
  model.annex = { x0: LEFT, x1: RIGHT, z0: BACK, z1: FRONT };
  // Its furniture is solid where it now stands; what it stood on before is cleared away with the
  // rooms it came from.
  const solid = model.colliders.filter((c) => c.editGroup in PLACES);
  return annex;

  function build() {
    const { box, tag, rooms } = model,
      floor = location.wall,
      first = model.objects.length;
    tag();
    box(annex.x, 0.13, annex.z, annex.w + 0.1, 0.2, annex.d + 0.1, '#e9ddc6');
    for (const [z0, z1] of [
      [BACK, MIDDLE],
      [MIDDLE, FRONT],
    ])
      box(annex.x, 0.215, (z0 + z1) / 2, annex.w - 0.2, 0.04, z1 - z0 - 0.1, floor, {
        flooring: 'tiles',
      });
    model.extraWalls = [
      { id: 'annex-back', axis: 'x', at: BACK, from: LEFT, to: RIGHT, openings: [], out: -1 },
      { id: 'annex-right', axis: 'z', at: RIGHT, from: BACK, to: FRONT, openings: [], out: 1 },
      {
        id: 'annex-front',
        axis: 'x',
        at: FRONT,
        from: LEFT,
        to: RIGHT,
        openings: [{ at: 3.2, width: 1.5 }],
        out: 1,
      },
      {
        id: 'annex-middle',
        axis: 'x',
        at: MIDDLE,
        from: LEFT,
        to: RIGHT,
        openings: [{ at: 3.3, width: 1.3 }],
        inside: true,
      },
    ];
    for (const wall of model.extraWalls) {
      wall.parts = [];
      const ends = wall.openings.flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2]),
        stops = [wall.from, ...ends, wall.to];
      for (let i = 0; i < stops.length; i += 2) {
        const middle = (stops[i] + stops[i + 1]) / 2,
          long = stops[i + 1] - stops[i],
          across = wall.axis === 'x';
        const [x, z, w, d] = across
          ? [middle, wall.at, long, THICK]
          : [wall.at, middle, THICK, long];
        wall.parts.push(box(x, HEIGHT / 2 + 0.1, z, w, HEIGHT, d, location.wall));
        model.colliders.push({ x, z, w, d });
      }
    }
    // Its floor and walls are the house's, not garden ornaments to be moved about one by one.
    for (const part of model.objects.slice(first)) part.editLock = 'house';
    furnish();
    for (const room of rooms) {
      if (room[0] === 'Bathroom') room.splice(1, 4, annex.x, -9.05, location.wall, [3.7, 3.4]);
      if (room[0] === 'Kitchen') room.splice(1, 4, annex.x, -4.95, location.wall, [3.7, 4.2]);
    }
  }
  function furnish() {
    model.colliders.push(...solid.filter((c) => !model.colliders.includes(c)));
    const groups = editGroups(model);
    // The flower bed the wing would stand on goes under its front window.
    const bed = groups.get('garden/flowers#3');
    if (bed) transformGroup(bed, snapshotGroup(bed), { pos: [5.15, bed.pivot[1], -1.75] });
    for (const [id, place] of Object.entries(PLACES)) {
      const group = groups.get(id);
      if (!group) continue;
      const riders = Object.keys(ON)
        .filter((k) => ON[k] === id && groups.has(k))
        .map((k) => groups.get(k));
      // One thing made of the piece and all that stands on it, turned and moved together.
      const all = {
          parts: [group, ...riders].flatMap((g) => g.parts),
          colliders: [group, ...riders].flatMap((g) => g.colliders),
          pivot: group.pivot,
        },
        from = snapshotGroup(all),
        pos = [...from.pivot];
      transformGroup(all, from, { pos, turn: place.turn });
      const { min, max } = partBounds(group.parts),
        x =
          place.x !== undefined
            ? place.x - (min[0] + max[0]) / 2
            : place.left !== undefined
              ? place.left - min[0]
              : place.right - max[0],
        z = place.z !== undefined ? place.z - (min[2] + max[2]) / 2 : place.back - min[2];
      transformGroup(all, from, { pos: [pos[0] + x, pos[1], pos[2] + z], turn: place.turn });
    }
  }
}

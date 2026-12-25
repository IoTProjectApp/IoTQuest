// Where a city's loose things lie (loose-things.js): a ball on the lawn, boxes and cones where
// people work. Each is put on free, level floor as near as can be to where it is wanted, so that
// the same list suits every home and building.
import { collides, communityRoomBounds, toWorld } from './world-math.js';
import { LooseThings } from './loose-things.js';

const HOME = { minX: -13.2, maxX: 13.8, minZ: -10.1, maxZ: 11.8 };
// Where the technician starts (the map's 48, 77).
const [START_X, , START_Z] = toWorld({ x: 48, y: 77 });
// From there: [kind, x, z, how it is turned, what lies on top of it].
const AT_HOME = [
  ['football', START_X + 2.1, START_Z + 0.4],
  ['basketball', START_X - 4.6, START_Z + 0.6],
  ['carton', 8.6, 1.6, 0.2, ['carton', 'parcel']],
  ['carton', 9.4, 2.1, -0.5],
  ['cone', 7.4, 2.6],
  ['cone', 7.4, 4.2],
  ['bucket', -4.6, 3.2],
];
// In the town, by what a building is for; offsets are shares of the room, from its middle.
const IN_TOWN = [
  [
    /warehouse|loading|factory|depot/i,
    [
      ['carton', -0.6, 0.5, 0.15, ['carton', 'parcel']],
      ['carton', -0.35, 0.65, -0.4],
      ['cone', 0.6, 0.6],
      ['cone', 0.6, 0.3],
    ],
  ],
  [
    /shop|store|market|post/i,
    [
      ['carton', -0.65, 0.6, 0.3, ['parcel']],
      ['parcel', 0.6, 0.65, 0.6],
    ],
  ],
  [/park|playground|football|garden|pitch/i, [['football', 0.4, 0.5]]],
  [/basketball|gym|school/i, [['basketball', 0.55, 0.6]]],
  [
    /fire|police|garage|workshop/i,
    [
      ['cone', 0.65, 0.65],
      ['bucket', -0.65, 0.65],
    ],
  ],
  [/farm|barn|greenhouse|orchard/i, [['bucket', 0.5, 0.6]]],
];
const AT_LANDMARK = [
  ['cone', 0.45, 0.55],
  ['cone', 0.55, 0.35],
  ['carton', -0.5, 0.5, 0.25, ['parcel']],
  ['football', 0.2, 0.7],
];

// Everything drawn that a thing on the floor could be inside.
function solids(model) {
  return model.objects.filter(
    (m) =>
      m.size &&
      !m.sky &&
      !m.actor &&
      (m.opacity ?? 1) > 0.3 &&
      m.size[1] > 0.06 &&
      Math.max(m.size[0], m.size[2]) < 9,
  );
}
export function scatterLoose(model, ground) {
  const loose = new LooseThings({ ground, colliders: model.colliders }),
    inTheWay = solids(model),
    placed = [],
    people = (model.actors || []).map((a) => [a.x, a.z]);
  // Ground drawn higher than people walk on (thick turf): things would lie half inside it.
  const raised = model.objects.filter(
    (m) => m.size && !m.sky && !m.rotation?.[0] && Math.min(m.size[0], m.size[2]) >= 3,
  );
  const free = (x, z, r, room) => {
    if (x < room.minX + r || x > room.maxX - r || z < room.minZ + r || z > room.maxZ - r)
      return false;
    if (collides(x, z, model.colliders, r + 0.08)) return false;
    if (Math.hypot(x - START_X, z - START_Z) < 1) return false;
    if (placed.some(([a, b, s]) => Math.hypot(a - x, b - z) < s + r + 0.12)) return false;
    if (people.some(([a, b]) => Math.hypot(a - x, b - z) < r + 0.55)) return false;
    // Clear of where devices and their people stand.
    if (model.rooms.some(([, a, b]) => Math.hypot(a - x, b - z) < r + 0.75)) return false;
    const floor = ground(x, z);
    for (const [dx, dz] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ])
      if (Math.abs(ground(x + dx, z + dz) - floor) > 0.012) return false;
    const over = (m) => m.pos[1] + m.size[1] / 2 - floor;
    if (
      raised.some(
        (m) =>
          Math.abs(m.pos[0] - x) < m.size[0] / 2 &&
          Math.abs(m.pos[2] - z) < m.size[2] / 2 &&
          over(m) > 0.03 &&
          over(m) < 0.4,
      )
    )
      return false;
    return !inTheWay.some((m) => {
      const turned = m.rotation && Math.abs(Math.sin(2 * m.rotation[1])) > 0.05,
        half = Math.max(m.size[0], m.size[2]) / 2,
        [w, d] = turned ? [half, half] : [m.size[0] / 2, m.size[2] / 2];
      return (
        Math.abs(m.pos[0] - x) < w + r &&
        Math.abs(m.pos[2] - z) < d + r &&
        m.pos[1] + m.size[1] / 2 > floor + 0.05 &&
        m.pos[1] - m.size[1] / 2 < floor + 0.9
      );
    });
  };
  const put = ([kind, x, z, turn = 0, above = []], room, most) => {
    const r = kind === 'carton' ? 0.29 : 0.22;
    for (let away = 0; away <= most; away += 0.3)
      for (let i = 0; i < (away ? 12 : 1); i++) {
        const a = (i / 12) * Math.PI * 2,
          px = x + Math.cos(a) * away,
          pz = z + Math.sin(a) * away;
        if (!free(px, pz, r, room)) continue;
        placed.push([px, pz, r]);
        let y = ground(px, pz);
        for (const [n, one] of [kind, ...above].entries()) {
          const body = loose.add(one, [px + n * 0.015, y, pz - n * 0.01], turn + n * 0.22, room);
          y += (body.radius || body.half[1]) * 2 + 0.003;
        }
        return;
      }
  };
  for (const thing of AT_HOME) put(thing, HOME, 5);
  for (const room of model.rooms) {
    const [name] = room,
      landmark = name === model.landmark?.name;
    if (!room[3]?.community && !landmark) continue;
    const bounds = communityRoomBounds(room),
      list = landmark ? AT_LANDMARK : IN_TOWN.find(([is]) => is.test(name))?.[1];
    for (const [kind, x, z, ...rest] of list || []) {
      const w = (bounds.maxX - bounds.minX) / 2,
        d = (bounds.maxZ - bounds.minZ) / 2;
      put(
        [kind, bounds.minX + w + x * w, bounds.minZ + d + z * d, ...rest],
        bounds,
        Math.min(4, Math.max(w, d)),
      );
    }
  }
  return loose;
}

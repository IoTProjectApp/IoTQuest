// Where a technician would fix each device. deviceSpots (world-math.js) finds a free place on the
// floor for every one; here it is hung on the wall beside that place, pushed into the soil of the
// nearest bed, stood on the floor or put on a post there, whichever its kind is made for.
//
// wants: 'wall' | 'post' | 'mast' | 'floor' | 'soil'. A device made for a wall goes on a post where
// there is no free wall within reach.
import { roomHalf } from './world-math.js';
export const POST = 1.12,
  MAST = 1.75;
const REACH = 2.8,
  HALF = 0.2, // Half the wall a device needs, each way,
  CLEAR = 0.3; // and how far out of the wall nothing else may be.
// The space a mesh takes up, as { x0, x1, y0, y1, z0, z1 }.
export function extent({ pos: [x, y, z], size: [w, h, d], rotation }) {
  let ex = w / 2,
    ey = h / 2,
    ez = d / 2;
  if (rotation?.some((v) => v)) {
    const [rx, ry, rz] = rotation,
      cx = Math.abs(Math.cos(rx)),
      sx = Math.abs(Math.sin(rx)),
      cy = Math.abs(Math.cos(ry)),
      sy = Math.abs(Math.sin(ry)),
      cz = Math.abs(Math.cos(rz)),
      sz = Math.abs(Math.sin(rz)),
      [a, b, c] = [ex, ey, ez];
    ex = cy * cz * a + (sx * sy * cz + cx * sz) * b + (cx * sy * cz + sx * sz) * c;
    ey = cy * sz * a + (sx * sy * sz + cx * cz) * b + (cx * sy * sz + sx * cz) * c;
    ez = sy * a + sx * cy * b + cx * cy * c;
  }
  return { x0: x - ex, x1: x + ex, y0: y - ey, y1: y + ey, z0: z - ez, z1: z + ez };
}
const upright = (m) => !m.rotation?.some((v) => Math.abs(v) > 0.001);
// A wall of a building: long, thin, plain and standing on the floor.
const isWall = (m, floor) =>
  m.shape === 'box' &&
  upright(m) &&
  !m.actor &&
  !m.device &&
  !m.cutawayFacade &&
  !m.communityFurnishing &&
  !m.furnitureKind &&
  !m.prop &&
  !['fabric', 'steel', 'timber', 'glass'].includes(m.surface || m.material) &&
  (m.opacity ?? 1) > 0.9 &&
  Math.min(m.size[0], m.size[2]) <= 0.3 &&
  Math.min(m.size[0], m.size[2]) >= 0.1 &&
  Math.max(m.size[0], m.size[2]) >= 0.9 &&
  m.size[1] >= 0.8 &&
  m.pos[1] - m.size[1] / 2 < floor + 0.35;
// Whether the straight way over the floor from a to b crosses a box.
function crosses(a, b, box) {
  let from = 0,
    to = 1;
  for (const [p, q, low, high] of [
    [a.x, b.x, box.x0, box.x1],
    [a.z, b.z, box.z0, box.z1],
  ]) {
    const d = q - p;
    if (Math.abs(d) < 1e-6) {
      if (p < low || p > high) return false;
      continue;
    }
    const t0 = (low - p) / d,
      t1 = (high - p) / d;
    from = Math.max(from, Math.min(t0, t1));
    to = Math.min(to, Math.max(t0, t1));
  }
  return from < to;
}
// Free places on the walls round a spot, best first. Those facing the camera's usual side come
// before the others: a sensor on the back of a wall is seen by nobody.
function wallPlaces(spot, near, room, taken, half) {
  const { x, z, floor } = spot,
    places = [];
  for (const { m, box } of near) {
    if (!isWall(m, floor)) continue;
    const runsX = m.size[0] >= m.size[2],
      top = box.y1,
      y = Math.min(floor + 1.4, top - 0.24);
    if (y < floor + 0.55) continue;
    for (const side of [1, -1]) {
      const face = runsX ? (side > 0 ? box.z1 : box.z0) : side > 0 ? box.x1 : box.x0;
      // Only the side the technician stands on.
      if (((runsX ? z : x) - face) * side < 0.1) continue;
      const facing = runsX ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2,
        penalty = runsX ? (side > 0 ? 0 : 1.6) : 0.35,
        [from, to] = runsX ? [box.x0, box.x1] : [box.z0, box.z1];
      for (let a = from + half + 0.06; a <= to - half - 0.06; a += 0.2) {
        const px = runsX ? a : face,
          pz = runsX ? face : a,
          away = Math.hypot(px - x, pz - z);
        if (away > REACH) continue;
        if (
          room &&
          (Math.abs(px - room[1]) > roomHalf(room)[0] + 0.1 ||
            Math.abs(pz - room[2]) > roomHalf(room)[1] + 0.1)
        )
          continue;
        places.push({ x: px, y, z: pz, facing, runsX, side, score: away + penalty, wall: m });
      }
    }
  }
  places.sort((a, b) => a.score - b.score);
  return places.find(({ x: px, y, z: pz, runsX, side, wall }) => {
    const out = side * CLEAR,
      zone = {
        x0: runsX ? px - half : Math.min(px, px + out),
        x1: runsX ? px + half : Math.max(px, px + out),
        z0: runsX ? Math.min(pz, pz + out) : pz - half,
        z1: runsX ? Math.max(pz, pz + out) : pz + half,
        y0: y - HALF,
        y1: y + HALF,
      },
      meets = (b) =>
        b.x0 < zone.x1 - 0.01 &&
        b.x1 > zone.x0 + 0.01 &&
        b.y0 < zone.y1 &&
        b.y1 > zone.y0 &&
        b.z0 < zone.z1 - 0.01 &&
        b.z1 > zone.z0 + 0.01,
      // Nothing tall may stand between it and the technician, or nobody could see or reach it.
      hides = ({ m, box }) =>
        m !== wall &&
        (m.opacity ?? 1) > 0.5 &&
        box.y1 > floor + 0.75 &&
        box.y0 < floor + 1.3 &&
        crosses(spot, { x: runsX ? px : px + out, z: runsX ? pz + out : pz }, box);
    return (
      !near.some(({ m, box }) => m !== wall && meets(box)) &&
      !near.some(hides) &&
      !taken.some((t) => Math.hypot(t.x - px, t.z - pz) < half + (t.half ?? HALF) + 0.06)
    );
  });
}
// Where a cable leaves a bed: over the side nearest to where the technician stands.
function overEdge(box, x, z, cx, cz) {
  const sides = [
    [Math.abs(x - box.x0), { x: box.x0 - 0.09, z: cz }],
    [Math.abs(x - box.x1), { x: box.x1 + 0.09, z: cz }],
    [Math.abs(z - box.z0), { x: cx, z: box.z0 - 0.09 }],
    [Math.abs(z - box.z1), { x: cx, z: box.z1 + 0.09 }],
  ];
  return sides.sort((a, b) => a[0] - b[0])[0][1];
}
// The nearest bed of soil, and the place in it closest to the spot.
function bedPlace({ x, z }, near, taken) {
  let best = null;
  for (const { m, box } of near) {
    if (m.surface !== 'soil' && m.material !== 'soil') continue;
    if (m.size[0] < 0.5 || m.size[2] < 0.5) continue;
    for (let i = 0; i < 9; i++) {
      const inset = 0.22,
        cx = Math.max(box.x0 + inset, Math.min(box.x1 - inset, x + ((i % 3) - 1) * 0.5)),
        cz = Math.max(box.z0 + inset, Math.min(box.z1 - inset, z + (Math.floor(i / 3) - 1) * 0.5)),
        away = Math.hypot(cx - x, cz - z);
      if (away > 5 || taken.some((t) => Math.hypot(t.x - cx, t.z - cz) < 0.4)) continue;
      // Not under something: some gardens have a terrace over the old bed.
      const under = ({ m: o, box: b }) =>
        o !== m &&
        (o.opacity ?? 1) > 0.5 &&
        b.x0 < cx &&
        b.x1 > cx &&
        b.z0 < cz &&
        b.z1 > cz &&
        b.y0 < box.y1 + 0.02 &&
        b.y1 > box.y1 + 0.02;
      if (near.some(under)) continue;
      if (!best || away < best.away)
        best = { x: cx, y: box.y1, z: cz, facing: 0, away, over: overEdge(box, x, z, cx, cz) };
    }
  }
  return best;
}
// Where something stands on the floor by a spot, clear of what is about: { x, z, facing }, with
// something long lying along x, or along z where that is into something.
const ASIDE = [[0, 0]];
for (const r of [0.12, 0.24, 0.36, 0.5, 0.7, 0.9])
  for (let i = 0; i < 8; i++)
    ASIDE.push([Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r]);
function floorPlace({ x, z, floor }, near, long) {
  const tall = near.filter(
      ({ m, box }) =>
        (m.opacity ?? 1) > 0.5 &&
        box.y1 > floor + 0.3 &&
        box.y0 < floor + 1.6 &&
        // Well inside something is under its roof, not in its way.
        !(x - box.x0 > 0.35 && box.x1 - x > 0.35 && z - box.z0 > 0.35 && box.z1 - z > 0.35),
    ),
    clear = (cx, cz, hx, hz) =>
      !tall.some(
        ({ box: b }) => b.x0 < cx + hx && b.x1 > cx - hx && b.z0 < cz + hz && b.z1 > cz - hz,
      );
  for (const [dx, dz] of ASIDE) {
    if (clear(x + dx, z + dz, long, 0.09)) return { x: x + dx, z: z + dz, facing: 0 };
    if (long > 0.2 && clear(x + dx, z + dz, 0.09, long))
      return { x: x + dx, z: z + dz, facing: Math.PI / 2 };
  }
  return { x, z, facing: 0 };
}
// devices: [{ device, x, z, wants }], with their places on the floor. Gives each { kind, x, y, z,
// facing } in the same order.
export function mountDevices(devices, model, floorAt = (x, z) => model.floorHeight?.(x, z) || 0) {
  const taken = [];
  return devices.map(({ x, z, wants, half = HALF }) => {
    const floor = floorAt(x, z),
      spot = { x, z, floor },
      put = (kind, place) => {
        taken.push({ ...place, half });
        const { x, y, z, facing = 0, over } = place;
        return { kind, x, y, z, facing, floor, over };
      };
    const reach = wants === 'soil' ? 5.5 : wants === 'wall' ? REACH + 0.6 : 1.1,
      near = [];
    for (const m of model.objects) {
      if (m.actor || m.sky || m.device || m.shape === 'custom') continue;
      const reachX = Math.abs(m.pos[0] - x) - (m.size[0] + m.size[2]) / 2,
        reachZ = Math.abs(m.pos[2] - z) - (m.size[0] + m.size[2]) / 2;
      if (reachX > reach || reachZ > reach) continue;
      near.push({ m, box: extent(m) });
    }
    const room = model.rooms.find(
        (r) => Math.abs(x - r[1]) <= roomHalf(r)[0] && Math.abs(z - r[2]) <= roomHalf(r)[1],
      ),
      // Things that stand by themselves look the way their work area does.
      front = room?.[3]?.facing || 0;
    if (wants === 'wall' || wants === 'soil') {
      const place =
        wants === 'soil' ? bedPlace(spot, near, taken) : wallPlaces(spot, near, room, taken, half);
      if (place) return put(wants, place);
      if (wants === 'soil') return put('pot', { x, y: floor, z });
    }
    const at = floorPlace(spot, near, wants === 'floor' ? half : 0.12);
    if (wants === 'floor') return put('floor', { ...at, y: floor, facing: at.facing + front });
    if (wants === 'mast') return put('mast', { ...at, y: floor + MAST, facing: front });
    return put('post', { ...at, y: floor + POST, facing: front });
  });
}

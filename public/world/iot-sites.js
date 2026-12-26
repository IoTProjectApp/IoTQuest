// The town's outdoor work areas (iot-site-list.js): eighteen paved pads all round every city, each
// with a board to fix devices to, a beacon that says how the work there is going, and something that
// does what the devices are told to do (iot-site-fixtures.js). The technician can also put down an
// area of their own on any free ground: the same pad and board without the rest (addOwnSpot).
//
// Every city's streets and lots differ, so nothing here has a fixed place: freeGround() reads what
// has been built and each area takes the nearest free ground to where it would like to be.
import { Kit, PLASTIC, STEEL } from './device-kit.js';
import { FIXTURES } from './iot-site-fixtures.js';
import { IOT_SITES } from './iot-site-list.js';
import { ROAD_SIZES } from './street-network.js';
import { footprint, within } from './walk-ground.js';
import { fromWorld } from './world-math.js';

// The pad, across its front and from front to back; and one the technician puts down.
export const SITE_SIZE = [5.4, 3.2],
  SPOT_SIZE = [3, 2.6];
const TOP = 0.15, // the paving's height
  GROUND = 0.075, // and the grass's, beside the roads
  CELL = 0.5,
  APART = 13; // areas are at least this far from one another
// Lots that are open ground, where an area may stand between the things on them.
const OPEN = ['home', 'roads', 'park', 'football', 'outdoorgym', 'playground', 'playground2'];
// Not built on, whatever lies there.
const PASSING = [
  'actor',
  'animal',
  'landscape',
  'wetFilm',
  'streetLightPool',
  'raindrop',
  'sky',
  'worldSky',
  'standIn',
  'device',
  'wildlife',
  'flyingBird',
];

// The town as a grid of half-metre cells: which are built on, driven on or walked along. Gives
// free(x, z, w, d), whether a rectangle of ground is clear, and spots(w, d), every place there is.
export function freeGround(model) {
  const { origin: o, sim } = model.community,
    corners = sim.map.junctions.filter((j) => j.id !== 'yard'),
    xs = corners.map((j) => j.x + o.x),
    zs = corners.map((j) => j.z + o.z),
    x0 = Math.min(...xs) - 8,
    z0 = Math.min(...zs) - 8,
    nx = Math.ceil((Math.max(...xs) + 8 - x0) / CELL),
    nz = Math.ceil((Math.max(...zs) + 8 - z0) / CELL),
    taken = new Uint8Array(nx * nz),
    // What stands up out of the ground, for the way in from the street.
    walls = new Uint8Array(nx * nz),
    mark = (a, b, c, d, grid = taken) => {
      const i1 = Math.min(nx - 1, Math.floor((b - x0) / CELL)),
        j1 = Math.min(nz - 1, Math.floor((d - z0) / CELL));
      for (let i = Math.max(0, Math.floor((a - x0) / CELL)); i <= i1; i++)
        for (let j = Math.max(0, Math.floor((c - z0) / CELL)); j <= j1; j++) grid[i * nz + j] = 1;
    },
    cell = (x, z) => Math.floor((x - x0) / CELL) * nz + Math.floor((z - z0) / CELL),
    solid = (a, b, c, d) => {
      mark(a, b, c, d);
      mark(a, b, c, d, walls);
    };
  for (const c of model.colliders)
    solid(c.x - c.w / 2, c.x + c.w / 2, c.z - c.d / 2, c.z + c.d / 2);
  for (const b of sim.map.buildings) {
    if (OPEN.includes(b.type)) continue;
    // A home with the garden round it.
    for (const { x, z, w, d } of [b, b.lot || b])
      mark(
        x + o.x - w / 2 - 0.4,
        x + o.x + w / 2 + 0.4,
        z + o.z - d / 2 - 0.4,
        z + o.z + d / 2 + 0.4,
      );
  }
  // The home's own land.
  mark(-17, 17, -14.5, 18);
  if (model.farm) mark(-60, 41, -60, 62);
  const ways = new Set(),
    along = (network, by, keep) => {
      for (const edges of Object.values(network.edges))
        for (const { points } of edges)
          for (let i = 1; i < points.length; i++) {
            const p = points[i - 1],
              q = points[i],
              steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.8) || 1;
            for (let k = 0; k <= steps; k++) {
              const x = p.x + ((q.x - p.x) * k) / steps + o.x,
                z = p.z + ((q.z - p.z) * k) / steps + o.z;
              mark(x - by, x + by, z - by, z + by);
              if (keep) ways.add(cell(x, z));
            }
          }
    };
  along(sim.map.roads, 3);
  // The asphalt itself, to the kerbs and right across the junctions.
  for (const segment of sim.map.segments) {
    const half = ROAD_SIZES[segment.lanes || 1].asphalt / 2 + 0.5,
      line = segment.line || [segment[0], segment[1]];
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]],
        steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 1.5) || 1;
      for (let k = 0; k <= steps; k++) {
        const x = p.x + ((q.x - p.x) * k) / steps + o.x,
          z = p.z + ((q.z - p.z) * k) / steps + o.z;
        mark(x - half, x + half, z - half, z + half);
      }
    }
  }
  along(sim.map.walks, 0.9, true);
  // Lawns lie at heights of their own: a pad is laid on one, never across its edge.
  const lawns = [],
    level = (x, z) => {
      let top = GROUND;
      for (const f of lawns)
        if (f.y1 > top && Math.abs(x - f.x) < f.hw && Math.abs(z - f.z) < f.hd) top = f.y1;
      return top;
    };
  for (const m of model.objects) {
    if (m.opacity === 0 || PASSING.some((k) => m[k])) continue;
    const f = footprint(m),
      size = 4 * f.hw * f.hd;
    if (f.y0 > 2.7 || f.y1 < 0.06 || size > 1200) continue;
    // Paths, courts and drives are kept clear as well; lawns and the ground itself are not.
    const flat = f.y1 < 0.32;
    if (size > 60 && f.y1 < 0.6 && f.y0 < 0.15) lawns.push(f);
    if (flat && (size > 60 || size < 0.3 || m.surface === 'grass')) continue;
    const w = Math.abs(f.hw * f.cos) + Math.abs(f.hd * f.sin),
      d = Math.abs(f.hw * f.sin) + Math.abs(f.hd * f.cos);
    (flat ? mark : solid)(f.x - w, f.x + w, f.z - d, f.z + d);
  }
  // Running totals, so any rectangle is counted at once.
  const sums = new Int32Array((nx + 1) * (nz + 1)),
    add = () => {
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++)
          sums[(i + 1) * (nz + 1) + j + 1] =
            taken[i * nz + j] +
            sums[i * (nz + 1) + j + 1] +
            sums[(i + 1) * (nz + 1) + j] -
            sums[i * (nz + 1) + j];
    },
    clear = (i, j, w, d) =>
      i >= 0 &&
      j >= 0 &&
      i + w <= nx &&
      j + d <= nz &&
      sums[(i + w) * (nz + 1) + j + d] -
        sums[i * (nz + 1) + j + d] -
        sums[(i + w) * (nz + 1) + j] +
        sums[i * (nz + 1) + j] ===
        0;
  add();
  // Steps from the pavement to every cell near one.
  const far = new Uint8Array(nx * nz);
  let edge = [...ways].filter((c) => far[c] === 0 && (far[c] = 1));
  for (let step = 2; step < 40 && edge.length; step++) {
    const next = [];
    for (const c of edge)
      for (const n of [c - 1, c + 1, c - nz, c + nz])
        if (n >= 0 && n < far.length && !far[n] && !walls[n]) {
          far[n] = step;
          next.push(n);
        }
    edge = next;
  }
  return {
    level,
    // Every place a pad of this size could stand, either way round: [x, z, turned].
    spots(width, depth) {
      const w = Math.ceil(width / CELL),
        d = Math.ceil(depth / CELL),
        list = [];
      for (const [a, b, turned] of [
        [w, d, false],
        [d, w, true],
      ])
        for (let i = 0; i + a <= nx; i++)
          for (let j = 0; j + b <= nz; j++)
            if (clear(i, j, a, b))
              list.push([x0 + (i + a / 2) * CELL, z0 + (j + b / 2) * CELL, turned]);
      return list;
    },
    // How far a point is from the nearest pavement, on foot and round whatever stands in between.
    toPavement: (x, z) => far[cell(x, z)] * CELL || Infinity,
  };
}
// Which way a pad faces: out over whichever long side is nearest to a pavement. null when neither
// side can be walked to.
function facingOf(ground, [x, z, turned], depth) {
  let facing = null,
    least = 14;
  for (const f of turned ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI]) {
    const out = depth / 2 + 0.6,
      // Towards the usual camera when there is nothing in it.
      away =
        ground.toPavement(x + Math.sin(f) * out, z + Math.cos(f) * out) + (f === Math.PI ? 1 : 0);
    if (away < least) [facing, least] = [f, away];
  }
  return facing;
}
// How much higher than the grass beside the roads a pad would lie; null across an edge.
function levelOf(ground, [x, z, turned]) {
  const [w, d] = turned ? [...SITE_SIZE].reverse() : SITE_SIZE,
    heights = [-1, 1].flatMap((a) =>
      [-1, 1].map((b) => ground.level(x + (a * w) / 2, z + (b * d) / 2)),
    ),
    high = Math.max(...heights);
  return high - Math.min(...heights) > 0.06 ? null : high - GROUND;
}
// A pad's place for each area: the nearest free ground to where it would like to be, clear of the
// ones before it.
export function placeSites(model, sites = IOT_SITES) {
  const ground = freeGround(model),
    { origin } = model.community,
    spots = ground.spots(...SITE_SIZE),
    placed = [];
  let left = spots;
  for (const site of sites) {
    const x = origin.x + site.near[0],
      z = origin.z + site.near[1],
      away = (s) => (s[0] - x) ** 2 + (s[1] - z) ** 2;
    while (left.length) {
      let best = null,
        least = Infinity;
      for (const s of left)
        if (away(s) < least) {
          best = s;
          least = away(s);
        }
      const y = levelOf(ground, best),
        facing = y === null ? null : facingOf(ground, best, SITE_SIZE[1]);
      if (facing === null) {
        left.splice(left.indexOf(best), 1);
        continue;
      }
      placed.push({ site, x: best[0], z: best[1], y, facing });
      left = left.filter((s) => (s[0] - best[0]) ** 2 + (s[1] - best[1]) ** 2 >= APART ** 2);
      break;
    }
  }
  return placed;
}

// Boxes turned a quarter at a time keep their sides along the world's axes: a wall that devices are
// fixed to has to be one (device-mounts.js).
class SiteKit extends Kit {
  constructor(model, at, extra) {
    super(model, { device: {} }, at);
    this.extra = { community: true, iotSite: true, editLock: 'site', ...extra };
  }
  slab(x, y, z, w, h, d, color, props = {}) {
    const across = Math.abs(this.cos) > 0.5;
    return this.model.mesh('box', this.world([x, y, z]), across ? [w, h, d] : [d, h, w], color, {
      ...this.extra,
      rounded: false,
      ...props,
    });
  }
  solid(x, z, w, d) {
    const [wx, , wz] = this.world([x, 0, z]),
      across = Math.abs(this.cos) > 0.5,
      c = {
        x: wx,
        z: wz,
        w: across ? w : d,
        d: across ? d : w,
        community: true,
        editLock: 'site',
        ...(this.extra.ownSpot ? { ownSpot: this.extra.ownSpot } : {}),
      };
    this.model.colliders.push(c);
    return c;
  }
}
// The pad with its board, its little roof and its beacon.
function buildPad(kit, [w, d], boardX, boardW) {
  kit.slab(0, 0, 0, w, TOP * 2, d, '#b9b3a4', { surface: 'stone' });
  // A line in the tool case's orange along the front, the same at every area.
  kit.slab(0, TOP, d / 2 - 0.16, w - 0.2, 0.024, 0.12, '#e07a1c', {
    surface: 'plain',
    roughness: 0.95,
  });
  const z = -d / 2 + 0.28;
  kit.slab(boardX, 1.07, z, boardW, 1.84, 0.12, '#e7e0d0');
  for (const side of [-1, 1])
    kit.slab(boardX + side * (boardW / 2 + 0.05), 1.16, z, 0.1, 2.02, 0.16, '#4a555b', STEEL);
  kit.box(boardX, 2.24, z + 0.24, boardW + 0.36, 0.07, 0.8, '#4a555b', {
    ...STEEL,
    rotation: [0.1, 0, 0],
  });
  const strip = kit.box(boardX, 2.17, z + 0.3, boardW - 0.3, 0.03, 0.07, '#d8d4c6', {
    surface: 'plain',
    emission: 0,
  });
  kit.solid(boardX, z, boardW + 0.2, 0.24);
  // The beacon on its mast, high enough to be seen along the street.
  const bx = boardX - boardW / 2 - 0.05;
  kit.can(bx, 2.72, z, 0.024, 1.0, '#4a555b', 'y', STEEL);
  const beacon = kit.ball(bx, 3.3, z, 0.12, '#8b979c', { emission: 0 });
  kit.can(bx, 3.2, z, 0.075, 0.05, '#2f373b', 'y', PLASTIC);
  return { strip, beacon };
}
// Its place among the rooms and areas the game installs devices in.
function addArea(model, { name, type, x, z, facing, size: [w, d], stand, extra }) {
  const across = Math.abs(Math.cos(facing)) > 0.5,
    [hw, hd] = across ? [w / 2, d / 2] : [d / 2, w / 2],
    [sx, sz] = [
      x + Math.cos(facing) * stand[0] + Math.sin(facing) * stand[1],
      z - Math.sin(facing) * stand[0] + Math.cos(facing) * stand[1],
    ],
    point = fromWorld(sx, sz),
    room = [
      name,
      x,
      z,
      {
        community: true,
        type,
        facing,
        bounds: { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd },
      },
      [hw * 2 - 0.1, hd * 2 - 0.1],
    ],
    area = [name, point.x, point.y, { communityType: type, site: true, facing, ...extra }];
  model.rooms.push(room);
  model.community.areas.push(area);
  return { room, area };
}

export function addIotSites(model) {
  model.community.sites = placeSites(model).map(({ site, x, y, z, facing }) => {
    const kit = new SiteKit(model, { x, y, z, facing, floor: y }),
      board = buildPad(kit, SITE_SIZE, -1.4, 2.3),
      item = { ...site, x, y, z, facing, ...board, on: {}, colour: '#ffd98a' };
    // The fixture stands on the paving.
    const above = new SiteKit(model, { x, y: y + TOP, z, facing, floor: y + TOP });
    item.fixture = FIXTURES[site.fixture](above, { colourOf: () => item.colour });
    const { depth = 1.15 } = item.fixture;
    kit.solid(1.45, -1.45 + depth / 2, 2.3, depth);
    Object.assign(
      item,
      addArea(model, {
        name: site.name,
        type: site.type,
        x,
        z,
        facing,
        size: SITE_SIZE,
        stand: [-0.7, 0.55],
      }),
    );
    return item;
  });
  // Areas the technician puts down (addOwnSpot).
  model.community.ownSpots = [];
  return model.community.sites;
}

// Where a technician standing at (x, z) could put an area down: the pad behind them, facing them,
// or turned another way; null when there is no room. `ground` is the WalkGround of the world.
export function spotRoom(model, ground, x, z) {
  const [w, d] = SPOT_SIZE,
    taken = [...model.community.sites, ...model.community.ownSpots],
    roads = model.community.sim.map.roads,
    { origin } = model.community,
    lanes = [],
    [px, pz] = [x - origin.x, z - origin.z],
    // Only the streets close by matter.
    near = (a, b) =>
      Math.min(a.x, b.x) < px + 12 &&
      Math.max(a.x, b.x) > px - 12 &&
      Math.min(a.z, b.z) < pz + 12 &&
      Math.max(a.z, b.z) > pz - 12;
  for (const edges of Object.values(roads.edges))
    for (const { points } of edges)
      for (let i = 1; i < points.length; i++)
        if (near(points[i - 1], points[i])) lanes.push([points[i - 1], points[i]]);
  const onRoad = (px, pz) =>
    lanes.some(([a, b]) => {
      const ax = a.x + origin.x,
        az = a.z + origin.z,
        dx = b.x - a.x,
        dz = b.z - a.z,
        k = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(px - ax - dx * k, pz - az - dz * k) < 3;
    });
  const level = ground.height(x, z),
    fits = (cx, cz, facing) => {
      if (taken.some((t) => Math.hypot(t.x - cx, t.z - cz) < 4.6)) return false;
      const c = Math.cos(facing),
        s = Math.sin(facing);
      for (let a = -w / 2; a <= w / 2 + 0.01; a += w / 6)
        for (let b = -d / 2; b <= d / 2 + 0.01; b += d / 6) {
          const px = cx + c * a + s * b,
            pz = cz - s * a + c * b;
          if (
            !ground.inside(px, pz) ||
            ground.blocked(px, pz, 0.1, level) ||
            Math.abs(ground.height(px, pz, level) - level) > 0.2 ||
            onRoad(px, pz)
          )
            return false;
        }
      return true;
    };
  // Nearest first: round where they stand, then a step or two away.
  for (const r of [0.6, 1.2, 1.8, 2.6, 3.4, 4.4, 5.6])
    for (const facing of [0, Math.PI / 2, -Math.PI / 2, Math.PI])
      for (const aside of [0, -0.8, 0.8]) {
        const cx = x - Math.sin(facing) * r + Math.cos(facing) * aside,
          cz = z - Math.cos(facing) * r - Math.sin(facing) * aside;
        if (fits(cx, cz, facing)) return { x: cx, z: cz, facing, y: level };
      }
  return null;
}
// Puts down an area of the technician's own: { id, name, x, z, facing, y }.
export function addOwnSpot(model, spot) {
  const { id, name, x, z, facing, y = 0 } = spot,
    from = model.objects.length,
    kit = new SiteKit(model, { x, y, z, facing, floor: y }, { ownSpot: id }),
    board = buildPad(kit, SPOT_SIZE, 0, 2.3),
    item = {
      ...spot,
      type: 'spot:' + id,
      ...board,
      ...addArea(model, {
        name,
        type: 'spot:' + id,
        x,
        z,
        facing,
        size: SPOT_SIZE,
        stand: [0, 0.55],
        extra: { ownSpot: id },
      }),
    };
  item.meshes = model.objects.slice(from);
  model.community.ownSpots.push(item);
  return item;
}
export function removeOwnSpot(model, id) {
  const { community } = model,
    item = community.ownSpots.find((s) => s.id === id);
  if (!item) return false;
  const without = (list, gone) => {
    const kept = list.filter((v) => !gone(v));
    list.splice(0, list.length, ...kept);
  };
  without(model.objects, (m) => m.ownSpot === id);
  without(model.colliders, (c) => c.ownSpot === id);
  without(model.rooms, (r) => r === item.room);
  without(community.areas, (a) => a === item.area);
  without(community.ownSpots, (s) => s === item);
  return true;
}

// Which way round a camera looks at a work area so that no pole or lamp stands in the picture: its
// turn from straight on.
export function clearView(ground, [x, y, z], facing, distance, pitch) {
  const hidden = (turn) => {
    const a = facing + turn,
      reach = distance * Math.cos(pitch);
    let count = 0;
    for (let s = 1.8; s < reach; s += 0.25) {
      const px = x + Math.sin(a) * s,
        pz = z + Math.cos(a) * s,
        high = y + s * Math.tan(pitch);
      // Nearer the camera a thing hides more.
      if (
        ground
          .at(px, pz)
          .some(
            (f) =>
              f.mesh && f.y1 > high - 1 && f.y0 < high + 0.6 && within(f, px, pz, 0.35 + s * 0.05),
          )
      )
        count++;
    }
    return count;
  };
  let best = 0.3,
    least = Infinity;
  for (const turn of [0.3, -0.3, 0.55, -0.55, 0.05, 0.8, -0.8]) {
    const count = hidden(turn);
    if (count < least) [best, least] = [turn, count];
    if (!least) break;
  }
  return best;
}

// How the work at a place is going, by the colour of its beacon.
export const BEACONS = {
  empty: ['#8b979c', 0.12],
  installed: ['#f2a43a', 0.8],
  running: ['#35d07a', 1],
};
// Each frame. `records` are the devices in the world with their states and the readings at their
// place: [{ device, state, env }], and
// `progress(name)` is 'empty', 'installed' or 'running'.
export function updateIotSites(model, records, { env, t, dt, reduced, dark, colour, progress }) {
  const { sites, ownSpots } = model.community || {};
  if (!sites) return;
  const here = new Map();
  for (const r of records) {
    if (!here.has(r.device.area)) here.set(r.device.area, []);
    here.get(r.device.area).push(r);
  }
  for (const site of [...sites, ...ownSpots]) {
    const [shade, bright] = BEACONS[progress?.(site.name) || 'empty'];
    site.beacon.color = shade;
    site.beacon.emission = bright;
    site.strip.emission = dark ? 0.7 : 0;
    site.strip.color = dark ? '#ffe9bd' : '#d8d4c6';
    if (!site.fixture) continue;
    const devices = here.get(site.name) || [];
    site.colour = colour || '#ffd98a';
    const on = (...ids) => {
      let level = 0;
      for (const { device, state } of devices)
        if (ids.includes(device.id) && state.on)
          level = Math.max(
            level,
            device.id === 'servo' ? state.angle / Math.PI : (state.brightness ?? 1),
          );
      return level;
    };
    site.fixture.update({ on, env: devices[0]?.env || env, t, dt, reduced });
  }
}
// The lamps that are lit, for the light they throw round them.
export function siteLamps(model) {
  const { sites } = model.community || {};
  return (sites || []).flatMap((s) => (s.fixture.lamps || []).filter((l) => l.emission > 0.05));
}

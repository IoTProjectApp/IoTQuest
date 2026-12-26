// Where the technician can walk, all over town: what is under their feet at any point, and what is in
// their way. Both are read off the pieces the world is drawn from, so a kerb is stepped up, a wall
// stops them and a bench has to be walked round wherever one is built, with no list to keep in step.
//
// A piece they can step up onto (STEP) from where they stand is ground; one higher than that and
// lower than their head (HEAD) stands in the way. The model's own colliders are always in the way.
// All numbers, so it is tested under Node.
import { drivewayHeight } from './home-driveway.js';
import { bridgeX, COURT, RIM } from './landmark-places.js';
import { modelMatrix } from './world-math.js';

export const STEP = 0.36,
  HEAD = 1.7;
const CELL = 4,
  // As far as a camera tips to look over a wall.
  STEEPEST = 0.8,
  // How far past the outermost road the pavement goes.
  VERGE = 8.4,
  // Too small to stand on: a hose, a cone's foot, a paving joint.
  FOOTING = 0.5;
// Leaves and petals are brushed past.
const SOFT = new Set(['foliage', 'leaf', 'blade', 'torus', 'shade', 'vase', 'bowl']);
// Pieces of things that move about, or that are only light and weather.
const PASSING = [
  'actor',
  'animal',
  'wildlife',
  'flyingBird',
  'landscape',
  'raindrop',
  'wetFilm',
  'streetLightPool',
  'fountainSpray',
  'fountainJet',
  'upgrade',
  'device',
  'loose',
  'flower',
  'ground',
  // The plain picture of the landmark; its floors are in landmark-places.js.
  'standIn',
];

// A piece as an upright box: { x, z, hw, hd, cos, sin, y0, y1 }, turned about the upright axis.
export function footprint(m) {
  const [rx = 0, ry = 0, rz = 0] = m.rotation || [];
  if (Math.abs(rx) < 0.03 && Math.abs(rz) < 0.03)
    return {
      x: m.pos[0],
      z: m.pos[2],
      hw: Math.abs(m.size[0]) / 2,
      hd: Math.abs(m.size[2]) / 2,
      cos: Math.cos(ry),
      sin: Math.sin(ry),
      y0: m.pos[1] - Math.abs(m.size[1]) / 2,
      y1: m.pos[1] + Math.abs(m.size[1]) / 2,
      flat: true,
    };
  const M = modelMatrix(m.pos, m.size, m.rotation),
    half = [0, 1, 2].map((r) => (Math.abs(M[r]) + Math.abs(M[4 + r]) + Math.abs(M[8 + r])) / 2);
  return {
    x: m.pos[0],
    z: m.pos[2],
    hw: half[0],
    hd: half[2],
    cos: 1,
    sin: 0,
    y0: m.pos[1] - half[1],
    y1: m.pos[1] + half[1],
    flat: false,
  };
}
// Whether a point is within `by` of a footprint.
export function within(f, x, z, by = 0) {
  const dx = x - f.x,
    dz = z - f.z,
    across = Math.abs(dx * f.cos - dz * f.sin),
    along = Math.abs(dx * f.sin + dz * f.cos);
  if (f.round) return dx * dx + dz * dz < (f.hw + by) ** 2;
  return across < f.hw + by && along < f.hd + by;
}

export class WalkGround {
  constructor(model) {
    this.model = model;
    this.read();
  }
  // Reads the world's pieces again, after something was built or taken away.
  read() {
    const { model } = this,
      town = model.community;
    this.cells = new Map();
    this.solids = [model.colliders.length, model.colliders.at(-1)];
    // Doors and booms: looked at afresh each time, as they open and close.
    this.moving = [...(town?.barriers || []), ...(town?.doors || [])];
    const passing = new Set([
      ...this.moving,
      ...(model.roofs || []),
      ...(model.doors || []).flatMap((d) => d.parts),
      ...(town?.machinery || []).flatMap((m) => [m.mesh, m.tape, m.label]),
      ...(town?.vehicles || []).flatMap(Object.values),
      ...(town?.people || []).flatMap(Object.values),
      ...(model.extraPeople || []).flatMap((p) => [
        ...(p.person?.meshes || []),
        ...(p.standIn || []),
      ]),
      ...['blinds', 'garageDoor', 'gate', 'gateRight', 'tankWater', 'tankGauge'].map(
        (k) => model.dynamic?.[k],
      ),
    ]);
    // The doors that always open: never in the way, but in the way of seeing someone behind them.
    const opening = new Set(
      (town?.entrances || []).flatMap((e) => e.leaves.flatMap((l) => l.parts)),
    );
    for (const m of model.objects)
      if (opening.has(m)) this.add(m, true);
      else if (!passing.has(m)) this.add(m);
    for (const c of model.colliders)
      this.put({ x: c.x, z: c.z, hw: c.w / 2, hd: c.d / 2, cos: 1, sin: 0, solid: c });
    this.bounds = this.edges();
  }
  // Whether something solid has been put down or taken away since.
  get stale() {
    const { colliders } = this.model;
    return colliders.length !== this.solids[0] || colliders.at(-1) !== this.solids[1];
  }
  add(m, seen = false) {
    if (SOFT.has(m.shape) || PASSING.some((k) => m[k])) return;
    // Ground shaped by hand: the model's own floor height knows how high it is (world-nature.js).
    if (m.shape.startsWith('custom:')) return;
    if ((m.opacity ?? 1) < 0.12 || m.pos[1] < -5) return;
    if (m.vegetation && m.size[0] < 0.12) return;
    const f = footprint(m);
    // (What is overhead is only looked over; see lookOver.)
    if (f.y0 > 9 || f.y1 < 0.02) return;
    const least = Math.min(f.hw, f.hd) * 2,
      most = Math.max(f.hw, f.hd) * 2;
    if (m.shape === 'sphere') {
      // A bush gives a little; a shadow on the ground is nothing to stand on.
      if (f.y1 < 0.3 || most < 0.3) return;
      f.hw *= 0.72;
      f.hd *= 0.72;
    } else if (most < 0.05) return;
    f.mesh = m;
    f.seen = seen;
    f.round = f.flat && f.hw === f.hd && ['cylinder', 'cone', 'sphere'].includes(m.shape);
    f.small = most < 0.3;
    // Water is not walked on, however shallow.
    f.water = m.surface === 'water';
    f.ground =
      f.flat &&
      !seen &&
      !f.water &&
      ['box', 'cylinder'].includes(m.shape) &&
      least >= FOOTING &&
      f.y1 < 4;
    this.put(f);
  }
  put(f) {
    const reach = Math.hypot(f.hw, f.hd) + 0.3;
    for (let i = Math.floor((f.x - reach) / CELL); i <= Math.floor((f.x + reach) / CELL); i++)
      for (let j = Math.floor((f.z - reach) / CELL); j <= Math.floor((f.z + reach) / CELL); j++) {
        const key = i * 4096 + j,
          cell = this.cells.get(key);
        if (cell) cell.push(f);
        else this.cells.set(key, [f]);
      }
  }
  at(x, z) {
    return this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || [];
  }
  // The floor the world's own code knows about: rooms, ramps and the landmark's bridge.
  base(x, z) {
    return Math.max(this.model.floorHeight?.(x, z) || 0, drivewayHeight(this.model, x, z));
  }
  // How high the ground is at a point, for someone whose feet are at `from` (by default, on the
  // floor there): the highest thing they could step up onto.
  height(x, z, from) {
    const base = this.base(x, z);
    let top = base;
    const reach = (from ?? base) + STEP;
    for (const f of this.at(x, z))
      if (f.ground && f.y1 > top && f.y1 <= reach && within(f, x, z)) top = f.y1;
    return top;
  }
  // Whether something is in the way of someone standing at a point, feet at `from`.
  blocked(x, z, radius, from = this.height(x, z)) {
    const over = from + STEP,
      under = from + HEAD;
    for (const f of this.at(x, z)) {
      if (f.seen) continue;
      if (f.solid ? f.solid.disabled : !f.water && (f.y1 <= over || f.y0 >= under)) continue;
      // A tassel or a lamp hanging down is brushed past.
      if (f.small && f.y0 > from + 1) continue;
      if (f.water && (f.y1 < from - 1 || f.y0 > under)) continue;
      if (within(f, x, z, radius)) return true;
    }
    for (const m of this.moving) {
      if (Math.abs(m.pos[0] - x) > 6 || Math.abs(m.pos[2] - z) > 6) continue;
      const f = footprint(m);
      if (f.y1 > over && f.y0 < under && within(f, x, z, radius)) return true;
    }
    for (const f of this.traffic(x, z)) if (within(f, x, z, radius)) return true;
    // A drop or a wall of ground too high to climb.
    return this.height(x, z, from) > from + STEP;
  }
  // How a camera sees a point (at height y) with walls round it, looking from the direction
  // [dx, dz] and up to `reach` metres away on the ground: { pitch, through }, the least pitch from
  // `pitch` up that looks over the walls between, and the pieces to look through where that would be
  // too steep.
  lookOver([x, y, z], [dx, dz], pitch, reach) {
    const wallsAt = (aside) => {
      const walls = [];
      for (let s = 0.4; s < reach; s += 0.2) {
        const px = x + dx * s + dz * aside,
          pz = z + dz * s - dx * aside;
        for (const f of this.at(px, pz))
          if (f.mesh && f.y1 > y + 0.5 && Math.max(f.hw, f.hd) > 0.6 && !f.round)
            if (within(f, px, pz, 0.1)) walls.push([(f.y0 - y) / s, (f.y1 + 0.1 - y) / s, f.mesh]);
      }
      return walls;
    };
    const walls = wallsAt(0),
      blocking = (list, rise) => list.filter(([from, to]) => rise > from && rise < to);
    let p = pitch;
    while (p < STEEPEST && blocking(walls, Math.tan(p)).length) p += 0.03;
    const through = new Set();
    if (blocking(walls, Math.tan(p)).length)
      for (const aside of [-1.5, -0.7, 0, 0.7, 1.5])
        for (const [, , mesh] of blocking(wallsAt(aside), Math.tan(p) + 0.1)) through.add(mesh);
    return { pitch: p, through };
  }
  // The vehicles near a point, where they are drawn.
  traffic(x, z) {
    const { sim, origin } = this.model.community || {};
    if (!sim) return [];
    return sim.vehicles
      .filter((v) => Math.abs(v.x + origin.x - x) < 6 && Math.abs(v.z + origin.z - z) < 6)
      .map((v) => {
        const at = sim.drawnAt(v);
        return {
          x: at.x + origin.x,
          z: at.z + origin.z,
          hw: v.length / 2,
          hd: v.width / 2,
          cos: Math.cos(at.angle),
          sin: -Math.sin(at.angle),
        };
      });
  }
  // Whether they can go from one point to the next: nothing in the way, and no higher than a step.
  open(from, x, z, radius) {
    return this.inside(x, z) && !this.blocked(x, z, radius, from);
  }
  // The town with the pavement round it, the home's own land beyond it, and the way over the bridge
  // to the landmark.
  edges() {
    const { model } = this,
      origin = model.community?.origin,
      junctions = (model.community?.sim.map.junctions || []).filter((j) => j.id !== 'yard'),
      xs = junctions.map((j) => j.x + origin.x),
      zs = junctions.map((j) => j.z + origin.z),
      home = { minX: -15.2, maxX: 15.2, minZ: -13.4, maxZ: 13.4 };
    if (!junctions.length) return [home];
    const town = {
        minX: Math.min(...xs) - VERGE,
        maxX: Math.max(...xs) + VERGE,
        minZ: Math.min(...zs) - VERGE,
        maxZ: Math.max(...zs) + VERGE,
      },
      list = [town];
    if (model.farm) list.push({ minX: -40, maxX: town.minX + 1, minZ: -40, maxZ: 60 });
    if (model.landmark) {
      const x = bridgeX(model.farm);
      list.push(
        { minX: x - 4.4, maxX: x + 4.4, minZ: RIM - 101, maxZ: town.minZ + 1 },
        {
          minX: x - COURT.half[0] + 0.5,
          maxX: x + COURT.half[0] - 0.5,
          minZ: COURT.topZ - 1.6,
          maxZ: RIM - 100,
        },
      );
    }
    return list;
  }
  inside(x, z) {
    return this.bounds.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
  }
  // The nearest free place to stand to a point, or the point itself; within a room when given one.
  free(x, z, radius = 0.23, room = null) {
    const ok = (px, pz) =>
      (!room || (px >= room.minX && px <= room.maxX && pz >= room.minZ && pz <= room.maxZ)) &&
      this.inside(px, pz) &&
      !this.blocked(px, pz, radius);
    if (ok(x, z)) return [x, z];
    for (let r = 0.35; r < 9; r += 0.35)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const px = x + Math.cos(a) * r,
          pz = z + Math.sin(a) * r;
        if (ok(px, pz)) return [px, pz];
      }
    return null;
  }
}

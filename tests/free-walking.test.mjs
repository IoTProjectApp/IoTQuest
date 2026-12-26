import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldModel } from '../public/world/world3d.js';
import { updateCommunityWorld } from '../public/world/community-world.js';
import { doorway, moveDoors, updateTownDoors } from '../public/world/town-doors.js';
import { WalkGround } from '../public/world/walk-ground.js';
import { townMap, mapOffset } from '../public/ui/town-map.js';
import { fromWorld, toWorld } from '../public/world/world-math.js';

const RADIUS = 0.23,
  STEP = 0.25,
  key = (i, j) => i * 10000 + j;
// Everywhere that can be walked to from the home's garden, with the gate and the shop's door open.
function walkable(model) {
  const ground = new WalkGround(model),
    seen = new Map(),
    start = ground.free(0, 5),
    first = start.map((v) => Math.round(v / STEP)),
    queue = [[...first, ground.height(...start)]];
  model.dynamic.gateCollider.disabled = true;
  for (const entrance of model.community.entrances) moveDoors(entrance, 1);
  seen.set(key(...first), true);
  for (let n = 0; n < queue.length; n++) {
    const [i, j, y] = queue[n];
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const k = key(i + a, j + b),
        x = (i + a) * STEP,
        z = (j + b) * STEP;
      if (seen.has(k) || !ground.open(y, x, z, RADIUS)) continue;
      seen.set(k, true);
      queue.push([i + a, j + b, ground.height(x, z, y)]);
    }
  }
  return (x, z, within) => {
    for (let i = Math.floor((x - within) / STEP); i <= (x + within) / STEP; i++)
      for (let j = Math.floor((z - within) / STEP); j <= (z + within) / STEP; j++)
        if (seen.has(key(i, j))) return true;
    return false;
  };
}

// A plain home, one with a side wing, the round houses, a hill shaped by hand and two farms.
for (const id of ['legacy', 'lamu', 'hawassa', 'bolgatanga', 'footscray', 'yarravalley', 'macedon'])
  test(`the technician can walk from the garden to every place in ${id}`, () => {
    const model = buildWorldModel(id),
      reached = walkable(model);
    for (const [name, x, y] of model.community.areas) {
      const [wx, , wz] = toWorld({ x, y });
      assert.ok(reached(wx, wz, 1.2), name);
    }
    for (const d of model.house.doors)
      for (const s of [-0.8, 0.8])
        assert.ok(
          reached(d.x + Math.sin(d.yaw) * s, d.z + Math.cos(d.yaw) * s, 0.35),
          `both sides of the door at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`,
        );
  });

test('the ground is stepped up onto, and walls, furniture and water are in the way', () => {
  const model = buildWorldModel('legacy'),
    ground = new WalkGround(model),
    pool = model.community.sim.map.buildings.find((b) => b.type === 'pool'),
    { origin } = model.community;
  assert.equal(ground.stale, false);
  model.colliders.push({ x: 2, z: 6, w: 1, d: 1 });
  assert.equal(ground.stale, true, 'something new was put down');
  model.colliders.pop();
  // The house's front wall between its doors.
  assert.ok(ground.blocked(-8.4, -1, RADIUS));
  // The middle of the pool.
  assert.ok(ground.blocked(origin.x + pool.x, origin.z + pool.z, RADIUS));
  // Out past the edge of the world.
  assert.equal(ground.inside(1000, 0), false);
  const [x, z] = ground.free(-8.4, -1, RADIUS);
  assert.equal(ground.blocked(x, z, RADIUS), false);
});

test('behind a wall the camera looks over it, or through it where that is too steep', () => {
  const model = buildWorldModel('legacy'),
    ground = new WalkGround(model),
    { origin, sim } = model.community,
    office = sim.map.buildings.find((b) => b.type === 'office'),
    x = office.x + origin.x,
    back = office.z + origin.z - office.d / 2,
    south = [0, 1];
  const far = ground.lookOver([x, 0.9, back - 7], south, 0.36, 12),
    near = ground.lookOver([x, 0.9, back - 1.2], south, 0.36, 9),
    clear = ground.lookOver([x, 0.9, back - 1.2], [1, 0], 0.36, 6);
  assert.ok(far.pitch > 0.36, 'looks more steeply');
  assert.ok(near.through.size > 0, 'close by, the wall is looked through');
  assert.equal(clear.pitch, 0.36, 'along the wall nothing is in the way');
  assert.equal(clear.through.size, 0);
});

test('the shop’s door slides open for the technician, and does what its program says', () => {
  const model = buildWorldModel('legacy'),
    { doors, sim } = model.community,
    shut = doors.map((d) => d.pos[0]),
    front = doors[0].pos[2],
    x = (shut[0] + shut[1]) / 2,
    at = (z) => ({
      player: fromWorld(x, z),
      env: {},
      devices: [],
      outputs: {},
      reduced: true,
    }),
    moved = () => doors.every((d, i) => Math.abs(d.pos[0] - shut[i]) > 1.5);
  updateCommunityWorld(model, at(front + 12), 0);
  assert.equal(moved(), false);
  updateCommunityWorld(model, at(front + 2.5), 0);
  assert.equal(moved(), true);
  updateCommunityWorld(model, at(front + 12), 0);
  assert.deepEqual(
    doors.map((d) => +d.pos[0].toFixed(6)),
    shut,
  );
  sim.outputs = { 2: 0 };
  updateCommunityWorld(model, at(front + 2.5), 0);
  assert.equal(moved(), false, 'LOW keeps it closed');
  updateCommunityWorld(model, at(front + 1), 0);
  assert.equal(moved(), true, 'but never in the technician’s face');
  sim.outputs = { 2: 1 };
  updateCommunityWorld(model, at(front + 12), 0);
  assert.equal(moved(), true, 'HIGH opens it');
});

test('crossings are painted on the road only, and the car park’s driveways meet it', () => {
  const { community } = buildWorldModel('legacy'),
    { map } = community.sim;
  assert.ok(map.crossings.some((c) => c.pavement));
  for (const c of map.crossings.filter((c) => c.pavement)) {
    const a = map.walks.nodes[c.a],
      b = map.walks.nodes[c.b],
      stripe = community.objects.find(
        (o) =>
          o.color === '#f5efe0' &&
          Math.hypot(
            o.pos[0] - community.origin.x - (a.x + b.x) / 2,
            o.pos[2] - community.origin.z - (a.z + b.z) / 2,
          ) < 3,
      );
    assert.equal(stripe, undefined, c.id);
  }
  const lot = map.buildings.find((b) => b.type === 'parking');
  assert.ok(lot.z + lot.d / 2 <= map.walks.nodes['1:2/1/-1'].z - 1.2, 'the pavement is left free');
  assert.equal(map.yardDrives.length, 2);
});

test('every building of the town has doors in its doorway, which open for whoever comes near', () => {
  for (const id of ['legacy', 'kyoto', 'marrakech', 'yarravalley']) {
    const model = buildWorldModel(id),
      { entrances, sim } = model.community,
      far = { player: fromWorld(0, 5), env: {}, devices: [], outputs: {}, reduced: true };
    sim.people = [];
    updateCommunityWorld(model, far, 0);
    for (const b of sim.map.buildings) {
      const closed = ['shop', 'office', 'warehouse', 'factory', 'gym', 'dojo', 'postoffice'];
      if (closed.includes(b.type) || b.residential || b.civic)
        assert.ok(
          entrances.some((e) => e.id === b.type),
          `${id}: ${b.type} has no doors`,
        );
    }
    for (const entrance of entrances) {
      const name = `${id}: ${entrance.id}`,
        shut = doorway(entrance),
        [a, b] = entrance.leaves.map((l) => l.parts[0]),
        gap = () => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]),
        // Which way the wall runs, and so which way is in.
        along = Math.abs(a.pos[0] - b.pos[0]) > 0.1 ? 0 : 2,
        level = (part, k) => Math.abs(part.pos[k] - shut[k / 2]);
      assert.ok(Math.abs(gap() - entrance.width) < 0.03, name + ' meets in the middle');
      const before = entrance.leaves.flatMap((l) => l.parts.map((p) => [...p.pos]));
      updateCommunityWorld(model, { ...far, player: fromWorld(...shut) }, 0);
      assert.equal(entrance.open, 1, name);
      for (const part of [a, b])
        assert.ok(level(part, along) > entrance.width * 0.95, name + ' leaves the way clear');
      updateCommunityWorld(model, far, 0);
      assert.equal(entrance.open, 0, name + ' shuts behind');
      entrance.leaves
        .flatMap((l) => l.parts)
        .forEach((p, i) =>
          p.pos.forEach((v, k) => assert.ok(Math.abs(v - before[i][k]) < 1e-9, name)),
        );
      // They open for other people too.
      const passer = [[shut[0], shut[1] + 1]];
      updateTownDoors([entrance], { player: far.player, people: passer, reduced: true });
      assert.equal(entrance.open, 1, name);
      updateTownDoors([entrance], { player: far.player, reduced: true });
    }
  }
});

test('the town map draws the streets and buildings, and slides under the technician', () => {
  const model = buildWorldModel('legacy'),
    svg = townMap(model);
  assert.match(svg, /^<svg /);
  assert.ok(svg.match(/mini-road/g).length > 20);
  assert.ok(svg.match(/mini-place|mini-green/g).length > 15);
  assert.doesNotMatch(svg, /NaN|undefined/);
  const [ax, ay] = mapOffset(model, 0, 0),
    [bx, by] = mapOffset(model, 10, 5);
  assert.ok(ax > bx && ay > by);
});

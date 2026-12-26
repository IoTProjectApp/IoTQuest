import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldModel } from '../public/world/world3d.js';
import { updateCommunityWorld } from '../public/world/community-world.js';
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
  for (const door of model.community.doors) door.pos[0] += door.slideTo;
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

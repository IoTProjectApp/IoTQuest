// What the detailed look adds to the town: vehicles in place of the plain ones, roofs that come off
// only where they are in the way, small movement round the camera, smooth motion between the
// simulation's steps, and the landmark as somewhere to work. What it looks like is tested in a
// browser (browser/detailed-graphics.browser.mjs, browser/landmark.browser.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AmbientLife } from '../public/world/ambient-life.js';
import { openBuildings } from '../public/world/open-roofs.js';
import { VehicleFleet } from '../public/world/vehicle-fleet.js';
import { VEHICLE_KINDS, vehicleKind, vehicleShape } from '../public/world/vehicle-shapes.js';
import {
  COURT,
  LANDMARK_PLACES,
  RIM,
  landmarkFloor,
  landmarkPlace,
} from '../public/world/landmark-places.js';
import { landmarkLevels, updateLandmarkCourt } from '../public/world/landmark-court.js';
import { landmarkQuests, landmarkWords } from '../public/quests/landmark-quests.js';
import { missions } from '../public/quests/missions.js';
import { adaptMissions, locations } from '../public/game/locations.js';
import { baseEnv } from '../public/sim/signals.js';
import { updateCommunityWorld } from '../public/world/community-world.js';
import { lookAt, multiply, perspective } from '../public/world/world-math.js';
import { buildWorldModel, World3D } from '../public/world/world3d.js';

const numbers = (list) => list.every(Number.isFinite);
const frameOf = (world, extra = {}) => ({
  world,
  eye: [0, 6, 0],
  day: 1,
  rain: 0,
  clock: 10,
  ...extra,
});

test('every vehicle is a whole shape that stands on its wheels', () => {
  for (const kind of VEHICLE_KINDS) {
    const { groups, wheel, width, length } = vehicleKind(kind);
    assert.ok(groups.length, kind);
    for (const group of groups) {
      const { position, normal } = vehicleShape(`vehicle:${kind}:${group}`);
      assert.ok(position.length > 0 && position.length % 9 === 0, kind + ' ' + group);
      assert.equal(position.length, normal.length, kind + ' ' + group);
      assert.ok(numbers([...position]) && numbers([...normal]), kind + ' ' + group);
    }
    if (wheel) assert.ok(length > width, kind + ' is longer than it is wide');
  }
});

test('traffic and parked vehicles are drawn in place of the plain ones', () => {
  const model = buildWorldModel('legacy'),
    { sim } = model.community,
    fleet = new VehicleFleet();
  for (let i = 0; i < 400; i++) sim.step(0.05);
  assert.ok(sim.vehicles.length > 0);
  // The world places its vehicles where the simulation has them.
  const parts = model.community.vehicles[0],
    [vehicle] = sim.vehicles;
  Object.assign(parts.body, { opacity: 1 });
  parts.body.pos = [vehicle.x, 0.6, vehicle.z];
  fleet.update(frameOf(model));
  assert.ok(fleet.drawn.length > 0);
  assert.ok(fleet.hidden.has(parts.body), 'the plain body is not drawn as well');
  for (const m of model.objects.filter((m) => m.prop === 'car'))
    assert.ok(fleet.hidden.has(m), 'nor any part of the car at home');
  for (const m of fleet.drawn) assert.ok(numbers([...m.pos, ...m.size, ...m.rotation]), m.shape);
  // A wheel rolls as far as the car has gone.
  const wheels = () =>
    fleet.drawn.filter((m) => /alloy|steel/.test(m.shape)).map((m) => [...m.rotation]);
  const before = wheels();
  parts.body.pos = [vehicle.x + 0.2, 0.6, vehicle.z];
  fleet.update(frameOf(model, { clock: 10.05 }));
  assert.notDeepEqual(wheels(), before);
});

test('vehicles face the way they drive with motion reduced too', () => {
  const model = buildWorldModel('legacy'),
    { community } = model,
    fleet = new VehicleFleet(),
    state = { env: { ...baseEnv }, devices: [], outputs: {}, reduced: true };
  let furthest = 0,
    sum = 0,
    checked = 0;
  for (let i = 0; i < 3600; i++) {
    updateCommunityWorld(model, state, 1 / 30);
    // The picture's clock stands still.
    fleet.update(frameOf(model));
    community.sim.vehicles.forEach((v, n) => {
      const heading = Math.PI / 2 + community.vehicles[n].body.rotation[1],
        { yaw } = fleet.moving.get(v),
        off = Math.abs(Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading)));
      furthest = Math.max(furthest, off);
      sum += off;
      checked++;
    });
  }
  assert.ok(checked > 1000);
  // A right-angled corner is taken over a few frames: 7/10 of it is left after the first of them.
  assert.ok(furthest < (Math.PI / 2) * 0.72, 'part way round a corner at most: ' + furthest);
  assert.ok(sum / checked < 0.03, 'and otherwise straight ahead: ' + sum / checked);
});

test('only the building looked at and those in the way lose their roofs', () => {
  const at = (x, z) => ({ x, z, w: 10, d: 10, height: 4 }),
    [seen, inTheWay, beside, behind] = [at(0, 0), at(0, 16), at(40, 0), at(0, -30)],
    open = openBuildings(
      [seen, inTheWay, beside, behind],
      { x: 100, z: 50 },
      [100, 9, 80],
      [100, 1, 50],
    );
  assert.deepEqual(open, new Set([seen, inTheWay]));
  // From high above, nothing stands in the way.
  assert.deepEqual(
    openBuildings([seen, inTheWay], { x: 0, z: 0 }, [0, 200, 40], [0, 1, 0]),
    new Set([seen]),
  );
});

test('washing tumbles, pans steam and leaves fall near the camera only', () => {
  const model = buildWorldModel('legacy'),
    life = new AmbientLife(),
    seen = (extra) => {
      life.update(frameOf(model, extra));
      return life.drawn.map((m) => ({ shape: m.shape, pos: [...m.pos], finish: m.finish }));
    };
  const now = seen(),
    later = seen({ clock: 10.4 });
  assert.ok(now.some((m) => m.finish === 'steam'));
  assert.equal(now.length, later.length);
  assert.notDeepEqual(now, later, 'it moves');
  for (const m of now) assert.ok(numbers(m.pos) && m.pos[1] > 0, m.shape);
  assert.deepEqual(seen(), now, 'the same moment always looks the same');
  assert.deepEqual(seen({ eye: [0, 5000, 0] }), []);
});

test('vehicles and people move evenly between the simulation’s steps', () => {
  const { sim } = buildWorldModel('legacy').community;
  for (let i = 0; i < 400; i++) sim.advance(0.05);
  const moving = sim.vehicles.find((v) => v.was && Math.hypot(v.x - v.was.x, v.z - v.was.z) > 0.05);
  assert.ok(moving);
  sim.accumulator = 0.025;
  const half = sim.drawnAt(moving);
  assert.ok(Math.abs(half.x - (moving.x + moving.was.x) / 2) < 1e-9);
  assert.ok(Math.abs(half.z - (moving.z + moving.was.z) / 2) < 1e-9);
  // Somebody who has just been moved somewhere else does not slide there.
  const { x, z } = sim.drawnAt({ x: 50, z: 0, angle: 0, was: { x: 0, z: 0, angle: 0 } });
  assert.deepEqual([x, z], [50, 0]);
});

test('the clock shown runs smoothly behind the lab’s ticks and never runs ahead', () => {
  const world = Object.create(World3D.prototype),
    dt = 1 / 60;
  let shown = world.steadyClock({ simClockMs: 0 }, dt),
    longest = 0;
  for (let i = 1; i < 600; i++) {
    const lab = Math.floor((i * dt) / 0.2) * 200,
      next = world.steadyClock({ simClockMs: lab }, dt);
    assert.ok(next >= shown && next <= lab);
    longest = Math.max(longest, next - shown);
    shown = next;
  }
  assert.ok(longest < 30, 'no jump of a whole tick');
  assert.ok(shown > 9000, 'and it keeps up');
  assert.equal(world.steadyClock({ simClockMs: 50 }, dt), 50, 'a new day starts at once');
});

test('every city’s landmark can be worked on, with quests and a keeper of its own', () => {
  const names = new Set();
  for (const location of locations) {
    const { id } = location;
    assert.ok(Object.hasOwn(LANDMARK_PLACES, id), id);
    const place = landmarkPlace(id),
      { landmark, objects, community } = buildWorldModel(id);
    names.add(place.name);
    assert.equal(landmark.name, place.name, id);
    assert.ok(landmark.lamps.length && landmark.fountains.length && landmark.leaves.length, id);
    assert.ok(
      objects.some((m) => m.standIn),
      id + ' has a building on any device',
    );
    assert.ok(community);
    const quests = adaptMissions(missions, location).filter((m) => m.landmarkQuest);
    assert.equal(quests.length, landmarkQuests.length, id);
    for (const q of quests) {
      assert.equal(q.area, place.name);
      assert.equal(q.resident, place.keeper);
      assert.ok(!/undefined/.test(q.title + q.quote + q.goal), q.title);
    }
  }
  assert.equal(names.size, locations.length, 'no two cities share one');
});

test('newer quests come after every older one, so saved progress keeps its place', () => {
  // The landmark's, then those of the work areas. Quests written in the Quest Editor come last.
  const kinds = missions.map((m) =>
    m.authored ? 'authored' : m.siteQuest ? 'site' : m.landmarkQuest ? 'landmark' : 'older',
  );
  assert.deepEqual(
    kinds,
    ['older', 'landmark', 'site', 'authored'].flatMap((kind) => kinds.filter((k) => k === kind)),
  );
  assert.equal(kinds.indexOf('landmark'), 153);
  assert.equal(kinds.indexOf('site'), 153 + landmarkQuests.length);
});

test('words given to a landmark quest in the Quest Editor stay in every city', () => {
  const [built] = landmarkQuests,
    edited = landmarkWords({ ...built, title: 'My own title' }, 'kyoto'),
    place = landmarkPlace('kyoto');
  assert.equal(edited.title, 'My own title');
  assert.equal(edited.area, place.name);
  assert.ok(edited.quote.includes(place.lights), 'the rest is still about this building');
  assert.notEqual(landmarkWords({ ...built }, 'kyoto').title, built.title);
});

test('a click means the landmark only when it is in front of the camera', () => {
  const world = Object.create(World3D.prototype),
    model = buildWorldModel('legacy'),
    { min, max } = model.landmark.box,
    middle = min.map((v, i) => (v + max[i]) / 2),
    shop = model.community.sim.map.buildings.find((b) => b.type === 'shop'),
    { origin } = model.community,
    aim = (eye, at) =>
      Object.assign(world, {
        model,
        communityView: true,
        width: 800,
        height: 500,
        matrix: multiply(perspective(0.78, 1.6, 1, 900), lookAt(eye, at)),
      }).pickCommunityBuilding(400, 250);
  assert.equal(aim([middle[0], 60, 0], middle), 'landmark');
  // From inside the space it takes up, whatever is clicked is what is seen.
  assert.equal(aim(middle, [origin.x + shop.x, 1, origin.z + shop.z]), 'shop');
});

test('pupils stay in their seats with motion reduced', () => {
  const world = Object.create(World3D.prototype),
    pupils = buildWorldModel('legacy').extraPeople.filter((p) => p.hipsAt);
  assert.ok(pupils.length > 0);
  for (const reduced of [false, true])
    for (const pupil of pupils) {
      const { clips } = world.extraCharacter(pupil, 1, 1 / 60, reduced);
      assert.deepEqual(
        clips.map((c) => c.name),
        ['SittingIdle'],
      );
    }
});

test('the way to the landmark climbs the bridge without a step to trip on', () => {
  const middle = 24;
  let last = landmarkFloor(middle, RIM, middle);
  for (let z = RIM; z > COURT.topZ; z -= 0.5) {
    const y = landmarkFloor(middle, z, middle);
    assert.ok(Number.isFinite(y), 'ground at ' + z);
    assert.ok(Math.abs(y - last) < 0.4, 'no cliff at ' + z);
    last = y;
  }
  assert.equal(landmarkFloor(middle + 8, RIM - 40, middle), null, 'nothing beside the bridge');
  assert.equal(landmarkFloor(middle, 0, middle), null, 'the town has its own ground');
});

test('devices at the landmark work its lights, gate and fountains', () => {
  const model = buildWorldModel('legacy'),
    { landmark } = model,
    record = (id, area = landmark.name) => ({ device: { id, area } }),
    on = () => ({ on: true, brightness: 1, flow: true });
  assert.deepEqual(landmarkLevels(model, [record('led', 'Garage'), record('gate', 'Garage')], on), {
    lights: 0,
    gate: 0,
    water: 0,
  });
  const levels = landmarkLevels(model, [record('led'), record('gate'), record('pump')], on);
  assert.deepEqual(levels, { lights: 1, gate: 1, water: 1 });
  updateLandmarkCourt(model, { lights: 0, gate: 0, water: 0 }, 1, 0, true);
  assert.equal(landmark.gateCollider.disabled, false, 'a closed gate stops people');
  for (let i = 0; i < 60; i++) updateLandmarkCourt(model, levels, 0.05, i * 0.05, false);
  assert.equal(landmark.gateCollider.disabled, true, 'an open one lets them through');
  assert.ok(landmark.lamps.every((m) => m.emission === 1));
  assert.ok(landmark.fountains.every(({ jet }) => jet.opacity > 0 && jet.size[1] > 1));
  for (let i = 0; i < 60; i++)
    updateLandmarkCourt(model, { lights: 0, gate: 0, water: 0 }, 0.05, 0, false);
  assert.ok(landmark.lamps.every((m) => m.emission === 0));
  assert.equal(landmark.gateCollider.disabled, false);
});

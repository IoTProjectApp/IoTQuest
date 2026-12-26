// The town's outdoor work areas: where they stand, what they do, and the work left at them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldModel } from '../public/world/build-world.js';
import { IOT_SITES, MOST_SPOTS, siteNamed } from '../public/world/iot-site-list.js';
import {
  addOwnSpot,
  BEACONS,
  clearView,
  removeOwnSpot,
  SITE_SIZE,
  spotRoom,
  updateIotSites,
} from '../public/world/iot-sites.js';
import { WalkGround } from '../public/world/walk-ground.js';
import { communityRoomBounds, toWorld } from '../public/world/world-math.js';
import { locations } from '../public/game/locations.js';
import { baseEnv, components, defaults, missions, program } from '../public/quests/missions.js';
import { siteQuests } from '../public/quests/site-quests.js';
import { boundaryScenarios } from '../public/quests/quest-boundaries.js';
import { Runtime } from '../public/sim/runtime.js';
import { TownRunner } from '../public/sim/town-runner.js';
import {
  freeProjectKey,
  isFreeKey,
  localReadings,
  sanitizeSpots,
  sanitizeStanding,
  sharedPins,
  SPOT_NAME_LENGTH,
  spotName,
  standingWork,
} from '../public/game/town-work.js';
import { workMarks } from '../public/ui/town-map.js';

const cities = ['legacy', ...locations.map((l) => l.id)];
const wired = (ids) =>
  defaults(ids, 'ESP32').map((d) => ({
    ...d,
    power: true,
    ground: true,
    resistorConnected: !!d.resistor,
  }));
// Everywhere that can be walked to from the pavement, on a half-metre grid.
function reachable(model, ground) {
  const { origin, sim } = model.community,
    step = 0.5,
    key = (i, j) => i * 10000 + j,
    from = Object.values(sim.map.walks.nodes)[0],
    queue = [[Math.round((from.x + origin.x) / step), Math.round((from.z + origin.z) / step)]],
    seen = new Set([key(...queue[0])]);
  for (const [i, j] of queue) {
    const height = ground.height(i * step, j * step);
    for (const [a, b] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (seen.has(key(a, b)) || !ground.inside(a * step, b * step)) continue;
      if (ground.blocked(a * step, b * step, 0.23, height)) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  return (x, z) => seen.has(key(Math.round(x / step), Math.round(z / step)));
}

test('every city has every work area, apart from the others and within reach on foot', () => {
  for (const id of cities) {
    const model = buildWorldModel(id),
      ground = new WalkGround(model),
      { sites, areas, origin, sim } = model.community,
      onFoot = reachable(model, ground);
    assert.deepEqual(
      sites.map((s) => s.name),
      IOT_SITES.map((s) => s.name),
      id,
    );
    for (const site of sites) {
      const where = `${id} · ${site.name}`,
        area = areas.find((a) => a[0] === site.name),
        room = model.rooms.find((r) => r[0] === site.name),
        [x, , z] = toWorld({ x: area[1], y: area[2] }),
        b = communityRoomBounds(room);
      assert.ok(area[3].site && area[3].communityType === site.type, where);
      assert.ok(x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ, where + ': stands on it');
      assert.ok(onFoot(x, z), where + ': cannot be walked to');
      for (const other of sites)
        if (other !== site)
          assert.ok(Math.hypot(other.x - site.x, other.z - site.z) > SITE_SIZE[0] * 1.5, where);
      // Not on the road: no lane runs through it.
      for (const edges of Object.values(sim.map.roads.edges))
        for (const { points } of edges)
          for (const p of points)
            assert.ok(
              Math.hypot(p.x + origin.x - site.x, p.z + origin.z - site.z) > 2.5,
              where + ': on the road',
            );
    }
    assert.equal(new Set(areas.map((a) => a[0])).size, areas.length, id + ': one name, one place');
  }
});

test('each work area has a quest its worked solution passes, with devices of the game', () => {
  assert.equal(siteQuests.length, IOT_SITES.length);
  assert.deepEqual(siteQuests.map((q) => q.area).sort(), IOT_SITES.map((s) => s.name).sort());
  const known = new Set(components.map((c) => c.id));
  for (const quest of siteQuests) {
    assert.ok(missions.includes(quest), quest.title);
    assert.ok(siteNamed(quest.area), quest.title);
    assert.ok(
      quest.ids.every((id) => known.has(id)),
      quest.title,
    );
    const devices = wired(quest.ids),
      outs = devices.filter((d) => d.output);
    assert.ok(outs.length && outs.length < devices.length, quest.title + ': senses and acts');
    for (const board of ['ESP32', 'Raspberry Pi Pico'])
      for (const language of ['cpp', 'python']) {
        const ds = defaults(quest.ids, board).map((d, i) => ({ ...devices[i], pin: d.pin })),
          runtime = new Runtime(program(quest, language, ds, true, board), language, ds, board);
        for (const [name, env, expected] of [
          ...quest.scenarios,
          ...boundaryScenarios(quest, baseEnv),
        ]) {
          let result;
          for (let i = 0; i < 25; i++) result = runtime.step({ ...baseEnv, ...env });
          assert.deepEqual(
            ds.filter((d) => d.output).map((d) => +((result.outputs[d.pin] || 0) > 0)),
            expected,
            `${quest.title} · ${name} · ${language} · ${board}`,
          );
        }
      }
  }
});

test('what stands at a work area answers to its devices, and the beacon says how it is going', () => {
  const model = buildWorldModel('legacy'),
    { sites } = model.community,
    frame = { env: baseEnv, t: 3, dt: 0.2, reduced: false, dark: false },
    look = (site) =>
      JSON.stringify(
        site.shown.map((m) => [m.pos, m.size, m.rotation, m.color, m.emission, m.opacity]),
      );
  // What was built at each place, by where it stands.
  for (const site of sites)
    site.shown = model.objects.filter(
      (m) => Math.hypot(m.pos[0] - site.x, m.pos[2] - site.z) < 3.4 && !m.actor,
    );
  for (const quest of siteQuests) {
    const site = sites.find((s) => s.name === quest.area),
      at = (on) => {
        const records = quest.ids
          .map((id) => components.find((c) => c.id === id))
          .map((c) => ({
            device: { ...c, area: quest.area },
            state: { on: on && !!c.output, brightness: on ? 1 : 0, angle: on ? Math.PI : 0 },
            env: baseEnv,
          }));
        for (let i = 0; i < 40; i++)
          updateIotSites(model, records, { ...frame, t: 3, progress: () => 'running' });
        return look(site);
      };
    assert.notEqual(at(true), at(false), quest.area + ' does not show what its program does');
  }
  for (const progress of ['empty', 'installed', 'running']) {
    updateIotSites(model, [], { ...frame, progress: () => progress });
    assert.equal(sites[0].beacon.color, BEACONS[progress][0]);
  }
});

test('a technician can put an area of their own down in the town, and take it away', () => {
  const model = buildWorldModel('kyoto'),
    ground = new WalkGround(model),
    { origin, sim, areas } = model.community,
    before = [model.objects.length, model.colliders.length, model.rooms.length, areas.length];
  let found = 0,
    asked = 0;
  for (const node of Object.values(sim.map.walks.nodes)) {
    const x = node.x + origin.x,
      z = node.z + origin.z;
    if (ground.blocked(x, z, 0.23, ground.height(x, z))) continue;
    asked++;
    const room = spotRoom(model, ground, x, z);
    if (!room) continue;
    found++;
    assert.ok(Math.hypot(room.x - x, room.z - z) < 7, 'near where they stand');
    assert.ok(!ground.blocked(room.x, room.z, 0.1, room.y), 'on open ground');
  }
  assert.ok(found > asked * 0.8, `${found} of ${asked} points on the pavements have room`);
  const node = Object.values(sim.map.walks.nodes).find((n) =>
      spotRoom(model, ground, n.x + origin.x, n.z + origin.z),
    ),
    at = [node.x + origin.x, node.z + origin.z],
    room = spotRoom(model, ground, ...at),
    spot = addOwnSpot(model, { id: 'spot-1', name: 'My corner', ...room });
  assert.deepEqual(areas.at(-1)[3].ownSpot, 'spot-1');
  assert.ok(ground.stale, 'its board is in the way from now on');
  ground.read();
  const next = spotRoom(model, ground, ...at);
  assert.ok(!next || Math.hypot(next.x - spot.x, next.z - spot.z) > 4, 'none on top of it');
  assert.equal(removeOwnSpot(model, 'spot-1'), true);
  assert.deepEqual(
    [model.objects.length, model.colliders.length, model.rooms.length, areas.length],
    before,
    'nothing is left behind',
  );
  assert.equal(removeOwnSpot(model, 'spot-1'), false);
});

test('the camera turns so that no pole stands between it and a work area', () => {
  const pole = { mesh: {}, x: 1.2, z: 4, hw: 0.1, hd: 0.1, cos: 1, sin: 0, y0: 0, y1: 5 },
    ground = { at: (x, z) => (Math.hypot(x - pole.x, z - pole.z) < 2 ? [pole] : []) },
    open = { at: () => [] };
  assert.equal(clearView(open, [0, 1, 0], 0, 9.5, 0.5), 0.3);
  assert.notEqual(clearView(ground, [0, 1, 0], 0, 9.5, 0.5), 0.3);
});

test('programs at several places run side by side, each on its own controller and readings', () => {
  const lamp = wired(['pir', 'led']),
    beds = wired(['soil', 'pump']),
    lampCode = `void setup(){pinMode(${lamp[1].pin},OUTPUT);}
void loop(){digitalWrite(${lamp[1].pin},digitalRead(${lamp[0].pin}));}`,
    bedCode = `void setup(){pinMode(${beds[1].pin},OUTPUT);}
void loop(){digitalWrite(${beds[1].pin},analogRead(${beds[0].pin})<1400?HIGH:LOW);}`,
    runner = new TownRunner(),
    list = [
      { place: 'Path', code: lampCode, devices: lamp, local: { motion: 0 } },
      { place: 'Beds', code: bedCode, devices: beds, local: { soil: 10 } },
    ].map((p) => ({ ...p, language: 'cpp', board: 'ESP32' }));
  runner.set(list);
  // Both boards use the same pins; somebody walks past only one of them.
  let results = runner.step(baseEnv, { Path: true });
  assert.equal(results.Path.outputs[lamp[1].pin], 1);
  assert.equal(results.Beds.outputs[beds[1].pin], 1, 'dry soil: the pump runs');
  results = runner.step(baseEnv, { Path: false });
  assert.equal(results.Path.outputs[lamp[1].pin], 0, 'nobody there: the lamp goes out');
  assert.ok(results.Beds.env.soil > 10, 'the beds are watered');
  // Given the same list again they go on rather than start afresh.
  const soil = results.Beds.env.soil;
  runner.set(list);
  assert.ok(runner.step(baseEnv).Beds.env.soil > soil);
  // Watered enough, the pump stops by itself.
  for (let i = 0; i < 400; i++) results = runner.step(baseEnv, {}, 200, 5);
  assert.ok(results.Beds.env.soil > 33 && results.Beds.env.soil < 40, results.Beds.env.soil);
});

test('a faulty program at one place does not stop the others, and is reported once', () => {
  const led = wired(['led']),
    on = `void setup(){pinMode(${led[0].pin},OUTPUT);} void loop(){digitalWrite(${led[0].pin},HIGH);}`,
    runner = new TownRunner(),
    entry = (place, code) => ({ place, code, language: 'cpp', board: 'ESP32', devices: led });
  runner.set([entry('Good', on), entry('Bad', 'void loop(){ nonsense(; }')]);
  const first = runner.step(baseEnv);
  assert.equal(first.Good.outputs[led[0].pin], 1);
  assert.ok(first.Bad.error);
  assert.equal(runner.step(baseEnv).Bad, undefined);
  runner.set([entry('Good', on), entry('Bad', on)]);
  assert.equal(runner.step(baseEnv).Bad.outputs[led[0].pin], 1, 'mended, it runs again');
});

test('the work standing in the town leaves out the place that is on the bench', () => {
  const [ldr, led] = wired(['ldr', 'led']),
    at = (area) => [
      { ...ldr, area },
      { ...led, area },
    ],
    profile = {
      projects: {
        5: { devices: at('Frog pond'), code: { cpp: 'a' }, board: 'ESP32' },
        'free@Town clock': { devices: at('Town clock'), code: {}, board: 'Raspberry Pi Pico' },
        free: { devices: [...at('Shop floor').slice(0, 1), { ...led, area: 'Kitchen' }] },
        9: { devices: [], code: {} },
      },
      standing: {
        'Frog pond': { key: '5', language: 'cpp', running: true, local: { tank: 3 } },
        'Town clock': { key: 'free@Town clock', language: 'python', running: false },
        'Shop floor': { key: 'free', language: 'cpp', running: true },
        'Bird bath': { key: '9', language: 'cpp', running: true },
        Gone: { key: '5', language: 'cpp', running: true },
      },
    },
    exists = (place) => place !== 'Gone';
  const work = standingWork(profile, { open: 'Town clock', exists });
  assert.deepEqual(
    work.map((w) => w.place),
    ['Frog pond', 'Shop floor'],
  );
  assert.deepEqual(work[0].local, { tank: 3 });
  assert.equal(work[1].devices.length, 1, 'only what is at that place');
  assert.equal(work[1].wired.length, 2, 'but its board controls the rest too');
  // Two boards may use the same pins; in the town they are told apart.
  assert.equal(work[0].shared[1].pin, 'Frog pond:' + led.pin);
  assert.deepEqual(sharedPins('Frog pond', { [led.pin]: 1 }), { ['Frog pond:' + led.pin]: 1 });
  // On the bench in full, the older shared project is not drawn a second time.
  assert.deepEqual(
    standingWork(profile, { openKey: 'free', exists }).map((w) => w.place),
    ['Frog pond', 'Town clock'],
  );
});

test('free build has a project for each place, and older work stays where it was', () => {
  assert.equal(freeProjectKey({}, null), 'free');
  assert.equal(freeProjectKey({}, 'Frog pond'), 'free@Frog pond');
  const older = { free: { devices: [{ id: 'led', area: 'Shop floor' }] } };
  assert.equal(freeProjectKey(older, 'Shop floor'), 'free');
  assert.equal(freeProjectKey(older, 'Frog pond'), 'free@Frog pond');
  assert.deepEqual(['free', 'free@X', '12', 'advanced:3'].map(isFreeKey), [
    true,
    true,
    false,
    false,
  ]);
});

test('a place keeps the readings of its own sensors, not the weather', () => {
  const devices = ['ldr', 'soil', 'pir', 'pump'].map((id) => components.find((c) => c.id === id));
  assert.deepEqual(localReadings(devices, { ...baseEnv, soil: 12, motion: 1, light: 5 }), {
    soil: 12,
    motion: 1,
  });
});

test('names of own areas are short and unlike any other', () => {
  assert.equal(spotName('  Bus   stop ', []), 'Bus stop');
  assert.equal(spotName('', []), 'My work area');
  assert.equal(spotName('constructor', []), 'My work area', 'a name every object has');
  assert.equal(spotName('Frog pond', ['Frog pond', 'frog pond 2']), 'Frog pond 3');
  const long = spotName('x'.repeat(60), ['x'.repeat(SPOT_NAME_LENGTH)]);
  assert.ok(long.length <= SPOT_NAME_LENGTH && long.endsWith(' 2'));
});

test('damaged saved work is left out rather than breaking the town', () => {
  assert.deepEqual(sanitizeStanding(null), {});
  assert.deepEqual(
    sanitizeStanding({
      A: { key: '1', language: 'ruby', running: 'yes', local: { soil: 4, bad: 'x', '<b>': 2 } },
      B: { key: 7 },
      C: null,
    }),
    { A: { key: '1', language: 'cpp', running: false, local: { soil: 4 } } },
  );
  const spot = { id: 'spot-1', name: 'Mine', x: 1, z: 2, facing: 0, y: 0.1 };
  assert.deepEqual(
    sanitizeSpots([
      spot,
      { ...spot, id: 'spot-2' },
      { ...spot, id: 'a"b', name: 'Two' },
      { ...spot, id: 'c', name: 'Three', x: NaN },
      7,
    ]),
    [spot],
  );
  assert.deepEqual(sanitizeSpots('no'), []);
  const many = Array.from({ length: 20 }, (_, i) => ({ ...spot, id: 's' + i, name: 'N' + i }));
  assert.equal(sanitizeSpots(many).length, MOST_SPOTS);
});

test('work areas are marked on the small map by how they are going', () => {
  assert.equal(
    workMarks([{ x: 1, z: 2, progress: 'running' }]),
    '<circle class="mini-site running" cx="1.0" cy="2.0" r="4"/>',
  );
});

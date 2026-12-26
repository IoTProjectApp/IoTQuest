import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ASSET_CATEGORIES, ASSET_LIBRARY, getAssetSpec } from '../public/world-builder/assets.js';
import { PIECES, doorPlaces, pieceTemplate } from '../public/world-builder/game-pieces.js';
import pieceSizes from '../public/world-builder/piece-sizes.js';
import landmarkSizes from '../public/world-builder/landmark-sizes.js';
import { WorldLife, agentOf } from '../public/world-builder/living.js';
import {
  createTerrain,
  landHeightAt,
  terrainHeightAt,
  terrainSurface,
} from '../public/world-builder/terrain.js';
import { standingHeight } from '../public/world-builder/roads.js';
import { insideShore, waterLevel } from '../public/world-builder/waters.js';
import {
  buildWorldScene,
  defaultEnvironment,
  isDark,
  normaliseWorld,
  startFacing,
  usable,
} from '../public/world-builder/world.js';
import { partBounds } from '../public/world/world-layout.js';
import { locations } from '../public/game/locations.js';
import { DEVICE_BODIES } from '../public/world/device-objects.js';
import { searchAssets, pictureOf } from '../editor/workspaces/world-builder/library.js';

const PICTURES = fileURLToPath(new URL('../editor/workspaces/world-builder/', import.meta.url));
const near = (a, b, by = 0.02) => Math.abs(a - b) <= by;
const place = (kind, more = {}) => ({
  id: kind.replace(/\W/g, '-'),
  name: kind,
  kind,
  pos: [0, 0, 0],
  turn: 0,
  scale: 1,
  alignTerrain: true,
  ...more,
  props: { ...getAssetSpec(kind)?.defaultProps, ...more.props },
});
const world = (objects, more = {}) =>
  normaliseWorld({
    id: 'test',
    name: 'Test',
    terrain: createTerrain('flat', 1),
    roads: [],
    environment: defaultEnvironment(),
    ...more,
    objects,
  });
const boundsOf = (model, id) =>
  partBounds(model.objectParts.get(id).filter((m) => (m.opacity ?? 1) > 0.05));

test('Every piece copied from the game is there, and as big as its saved size says', () => {
  assert.equal(new Set(PIECES.map((p) => p.id)).size, PIECES.length);
  assert.deepEqual(Object.keys(pieceSizes).sort(), PIECES.map((p) => p.id).sort());
  for (const { id } of [...PIECES].sort((a, b) => a.from.city.localeCompare(b.from.city))) {
    const { size, parts } = pieceTemplate(id);
    assert.ok(parts.length, id);
    size.forEach((v, i) =>
      assert.ok(near(v, pieceSizes[id][i]), `${id}: run node scripts/measure-pieces.mjs again`),
    );
  }
});

test('There is a home and a landmark of every city, all in a category of the library', () => {
  const ids = new Set(ASSET_LIBRARY.map((a) => a.id));
  assert.equal(ids.size, ASSET_LIBRARY.length, 'no asset twice');
  for (const { id } of locations) {
    assert.ok(ids.has('home/' + id), id);
    assert.ok(ids.has('landmark/' + id) && landmarkSizes[id], id);
  }
  const categories = new Set(ASSET_CATEGORIES.map((c) => c.id));
  for (const a of ASSET_LIBRARY) {
    assert.ok(categories.has(a.category), a.id);
    assert.ok(a.name && a.size?.every((v) => v > 0), a.id);
  }
});

test('The library shows a picture of every asset', () => {
  const none = ASSET_LIBRARY.filter((a) => !a.older && !fs.existsSync(PICTURES + pictureOf(a.id)));
  assert.deepEqual(
    none.map((a) => a.id),
    [],
    'run node scripts/draw-asset-pictures.mjs --missing',
  );
});

test('A search looks through names, sections and tags, from the start of a word', () => {
  const found = (text, options) => searchAssets(text, options).map((a) => a.id);
  assert.ok(found('tree').includes('nature/broadleaf'));
  assert.ok(!found('tree').some((id) => /street|recycling/.test(id)), 'not the middle of a word');
  assert.ok(found('kyoto home').includes('home/kyoto'));
  assert.ok(found('  KYOTO ').includes('landmark/kyoto'));
  assert.ok(found('kyoto', { category: 'homes' }).every((id) => id.startsWith('home/')));
  assert.deepEqual(found('sofa', { only: new Set(['nature/rock']) }), []);
  assert.deepEqual(found('no such thing'), []);
});

test('A copy stands where it is put: turned, resized and on the ground of its place', () => {
  const kind = 'home/bergen',
    [w, h, d] = pieceSizes[kind];
  const flat = world([place(kind, { pos: [10, 0, -5] })]),
    a = boundsOf(buildWorldScene(flat), 'home-bergen');
  assert.ok(near((a.min[0] + a.max[0]) / 2, 10, 0.1) && near((a.min[2] + a.max[2]) / 2, -5, 0.1));
  assert.ok(near(a.max[0] - a.min[0], w, 0.1) && near(a.max[2] - a.min[2], d, 0.1));
  const turned = world([place(kind, { turn: Math.PI / 2, scale: [2, 1.5, 2] })]),
    b = boundsOf(buildWorldScene(turned), 'home-bergen');
  assert.ok(near(b.max[0] - b.min[0], d * 2, 0.25) && near(b.max[2] - b.min[2], w * 2, 0.25));
  assert.ok(near(b.max[1], h * 1.5, 0.25));
});

test('A home opens its doors, loses its roof and brings its garden, and it can be painted', () => {
  const kind = 'home/kyoto',
    parts = (props, options) =>
      buildWorldScene(world([place(kind, { props })]), options).objectParts.get('home-kyoto');
  assert.ok(usable(place(kind)) && doorPlaces(kind).length > 0);
  const shut = parts({ doorOpen: false }),
    open = parts({ doorOpen: true });
  assert.equal(shut.length, open.length);
  assert.ok(shut.some((m, i) => m.pos.some((v, k) => !near(v, open[i].pos[k], 0.05))));
  assert.ok(shut.some((m) => m.isRoof) && !parts({}, { hideRoofs: true }).some((m) => m.isRoof));
  assert.ok(parts({ garden: true }).length > shut.length * 1.3);
  const blue = parts({ color: '#2050c0' });
  assert.ok(blue.some((m, i) => m.color !== shut[i].color));
});

test('Grass and paving stay what they are when they are copied up a hill', () => {
  const parts = buildWorldScene(
    world([place('home/kyoto', { pos: [0, 9, 0], alignTerrain: false, props: { garden: true } })]),
  ).objectParts.get('home-kyoto');
  assert.ok(parts.some((m) => m.surface === 'grass' && Math.max(...m.size) > 20));
});

test('After dark windows glow and street lights come on, and by day they go out again', () => {
  const w = world([
      place('building/house'),
      place('home/bergen', { pos: [20, 0, 0] }),
      place('furniture/streetlight', { pos: [-12, 0, 0] }),
    ]),
    night = { ...w.environment, timeOfDay: 22, sunlight: 0 };
  assert.ok(isDark(night) && !isDark(w.environment));
  const glowing = (m) => m.windows.filter((p) => p.emission > 0.5).length;
  const day = buildWorldScene(w),
    looks = day.windows.map((m) => [m.color, m.opacity]);
  assert.equal(glowing(day), 0);
  assert.equal(day.lamps.length, 0);
  const dark = buildWorldScene(w, { environment: night, last: day });
  assert.ok(glowing(dark) > dark.windows.length / 2);
  assert.ok(dark.lamps.length > 0);
  const morning = buildWorldScene(w, { last: dark });
  assert.equal(glowing(morning), 0);
  assert.deepEqual(
    morning.windows.map((m) => [m.color, m.opacity]),
    looks,
  );
});

test('A scene made again keeps all that has not changed', () => {
  const w = world([place('home/bergen'), place('furniture/sofa', { pos: [12, 0, 0] })]),
    first = buildWorldScene(w);
  assert.equal(buildWorldScene(w, { last: first }), first, 'nothing changed');
  w.objects[1].pos = [14, 0, 0];
  const second = buildWorldScene(w, { last: first });
  assert.notEqual(second, first);
  assert.equal(second.objectParts.get('home-bergen'), first.objectParts.get('home-bergen'));
  assert.notEqual(
    second.objectParts.get('furniture-sofa'),
    first.objectParts.get('furniture-sofa'),
  );
  assert.equal(second.objects.length, first.objects.length);
});

test('People, animals, vehicles and landmarks are the game’s own, and those that can, go about', () => {
  const w = world([
      place('person/technician', { props: { activity: 'wave' } }),
      place('animal/cow', { pos: [10, 0, 0] }),
      place('vehicle/van', { pos: [-10, 0, 0], props: { drives: true, speed: 9 } }),
      place('landmark/kyoto', { pos: [0, 0, -40] }),
    ]),
    model = buildWorldScene(w, { playing: true });
  assert.deepEqual(
    ['people', 'animals', 'vehicles', 'monuments'].map((list) => model[list].length),
    [1, 1, 1, 1],
  );
  assert.deepEqual(agentOf(w.objects[2]), { kind: 'vehicle', speed: 9 });
  assert.equal(agentOf(place('vehicle/van')), null, 'parked unless it is told to drive');
  assert.equal(agentOf(place('person/nurse', { props: { activity: 'walk' } })).kind, 'person');
  const life = new WorldLife(),
    [person] = life.update(model, { playing: true, clock: 1, dt: 0.1, floor: () => 0 });
  assert.ok(person.clips.some((c) => c.name === 'Wave' && c.weight > 0));
  const cow = model.animals[0],
    from = [cow.x, cow.z];
  for (let t = 0; t < 60; t += 0.1)
    life.update(model, { playing: true, clock: 1 + t, dt: 0.1, floor: () => 0 });
  assert.ok(Math.hypot(cow.x - from[0], cow.z - from[1]) > 0.3, 'it walks');
  assert.ok(Math.hypot(cow.x - 10, cow.z) < 9, 'but not away');
});

const water = (kind, more = {}) => ({
  id: 'water-1',
  kind,
  x: 0,
  z: 0,
  width: 24,
  depth: 16,
  level: 0.15,
  ...more,
});
test('Ponds, lakes and rivers lie in the land: a bed under them, a bank round them, land beyond', () => {
  for (const w of [water('pond'), water('lake', { turn: 0.6 }), water('river', { depth: 60 })]) {
    const terrain = { ...createTerrain('flat', 1), waters: [w] },
      land = (x, z) => landHeightAt(terrain, x, z),
      level = waterLevel(w, land);
    let wet = 0;
    for (let x = -40; x <= 40; x += 0.9)
      for (let z = -40; z <= 40; z += 0.9) {
        const d = insideShore(w, x, z),
          y = terrainHeightAt(terrain, x, z);
        if (d > 0.05) {
          wet++;
          assert.ok(y < level, `${w.kind}: under water inside its shore`);
        } else if (d !== null && d < -0.05 && d > -0.9) assert.ok(y > level, `${w.kind}: a bank`);
        else if (d === null || d < -4) assert.equal(y, land(x, z), `${w.kind}: untouched land`);
      }
    assert.ok(wet > 60, w.kind);
    const parts = buildWorldScene(world([], { terrain })).objects.filter((m) => m.waterId === w.id);
    assert.equal(parts.filter((m) => m.surface === 'water').length, 1);
    assert.ok(parts.some((m) => m.terrainFeature === 'shore-rock'));
    assert.ok(terrainSurface(terrain).positions.every(Number.isFinite));
  }
});

test('Roads follow the land, cross water on a causeway, and a bridge carries whoever is on it', () => {
  const terrain = createTerrain('forest', 7),
    line = (z) => [
      { x: -50, z },
      { x: 50, z },
    ],
    w = world([], { terrain, roads: [{ id: 'r', kind: 'road', width: 7, points: line(-20) }] });
  const pieces = buildWorldScene(w).objects.filter((m) => m.wbRoadId === 'r');
  assert.ok(
    pieces.some((m) => m.surface === 'asphalt') && pieces.some((m) => m.surface === 'stone'),
  );
  for (let x = -49; x < 49; x += 0.7)
    for (const z of [-23, -20, -17])
      assert.ok(standingHeight(w, x, z) > terrainHeightAt(terrain, x, z), 'no grass through it');

  const river = { ...createTerrain('flat', 1), waters: [water('river', { width: 12, depth: 60 })] },
    level = waterLevel(river.waters[0], (x, z) => landHeightAt(river, x, z)),
    over = (kind) =>
      world([], { terrain: river, roads: [{ id: 'r', kind, width: 5, points: line(0) }] });
  assert.ok(standingHeight(over('road'), 0, 0) > level + 0.1);
  const bridged = over('bridge');
  assert.ok(standingHeight(bridged, 0, 0) > level + 0.5, 'clear of the water');
  assert.ok(standingHeight(bridged, 0, 6) < level, 'the river goes on beside it');
  assert.ok(near(standingHeight(bridged, -50, 0), terrainHeightAt(river, -50, 0), 0.1), 'its foot');
  let last = standingHeight(bridged, -50, 0);
  for (let x = -50; x <= 50; x += 0.25) {
    const y = standingHeight(bridged, x, 0);
    assert.ok(Math.abs(y - last) < 0.1, 'no step on the way over');
    last = y;
  }
  assert.ok(buildWorldScene(bridged).colliders.length > 100, 'its railings hold people back');
});

test('Whoever plays a world starts looking at what is in it', () => {
  const at = (...spots) => world(spots.map(([kind, x, z]) => place(kind, { pos: [x, 0, z] })));
  const ahead = (w, from) => startFacing(w, from);
  assert.ok(near(ahead(at(['home/bergen', 20, 0]), [0, 0, 0]), Math.PI / 2, 0.01));
  assert.ok(near(Math.abs(ahead(at(['home/bergen', 0, -20]), [0, 0, 12])), Math.PI, 0.01));
  assert.ok(near(Math.abs(ahead(at(), [0, 0, 12])), Math.PI, 0.01), 'an empty world: its middle');
});

test('Devices only the World Builder offers have their own shape too', () => {
  for (const id of ['smoke', 'gas', 'keypad', 'rfid', 'display']) {
    assert.ok(DEVICE_BODIES[id], id);
    const w = world([place('iot/' + id)]),
      parts = buildWorldScene(w).objectParts.get('iot-' + id);
    assert.ok(new Set(parts.map((m) => m.color)).size >= 3, `${id} is more than a box`);
  }
});

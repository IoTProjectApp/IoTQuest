// The realm round the town (public/world/realm/): each city's own building, scenery that moves and
// keeps clear of the game's own things, and the views of it. What it looks like is tested in a
// browser (browser/detailed-graphics.browser.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS, landmarkFor } from '../public/world/realm/landmarks.js';
import { realmOutlook, realmPlan, realmTasks } from '../public/world/realm/realm-scene.js';
import { folding, realmLight } from '../public/world/realm/realm-view.js';
import { sceneFor, SKIES } from '../public/world/realm/scenes.js';
import { Sculptor } from '../public/world/realm/sculpt.js';
import { frameLight } from '../public/world/world-renderer-detailed.js';
import { buildWorldModel, World3D } from '../public/world/world3d.js';
import { locations } from '../public/game/locations.js';
import { baseEnv } from '../public/sim/signals.js';

// Everything a sculptor made: its own points and those of its moving parts.
function pieces(s) {
  return [s, ...s.parts.flatMap((part) => pieces(part.sculptor))];
}
function measured(build) {
  const s = new Sculptor();
  build(s);
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  let points = 0,
    broken = 0;
  for (const piece of pieces(s))
    for (const which of ['solid', 'clear']) {
      const p = piece.geometry(which)?.attributes.position;
      if (!p) continue;
      points += p.count;
      for (let i = 0; i < p.array.length; i++) {
        if (!Number.isFinite(p.array[i])) broken++;
        low[i % 3] = Math.min(low[i % 3], p.array[i]);
        high[i % 3] = Math.max(high[i % 3], p.array[i]);
      }
    }
  return { s, points, broken, low, high };
}
const cities = locations.map(({ id }) => id);

test('every city has a building of its own', () => {
  const names = new Set();
  for (const id of cities) {
    assert.ok(Object.hasOwn(LANDMARKS, id), id + ' has a building');
    names.add(landmarkFor(id).name);
  }
  assert.equal(names.size, cities.length, 'no two share one');
  assert.equal(new Set(Object.values(LANDMARKS).map((l) => l.build)).size, cities.length + 1);
  assert.equal(landmarkFor('nowhere'), LANDMARKS.legacy);
});

test('no two buildings are the same shape, and part of each one moves', () => {
  const shapes = new Map();
  for (const [id, landmark] of Object.entries(LANDMARKS)) {
    const { s, points, broken, low, high } = measured((s) => landmark.build(s, landmark.theme));
    assert.equal(broken, 0, id);
    assert.ok(points > 3000, id + ' is a building, not a block');
    assert.ok(s.parts.length > 0, id + ' has a moving part');
    const shape = [points, ...low, ...high].map((v) => Math.round(v * 10)).join();
    assert.ok(!shapes.has(shape), id + ' differs from ' + shapes.get(shape));
    shapes.set(shape, id);
  }
});

test('the realm grows round any home without changing the game’s own world', () => {
  // The first home, a farm and a mirrored home (built the same way round, then flipped).
  const mirrored = cities.find((id) => buildWorldModel(id).mirrored),
    farm = cities.find((id) => buildWorldModel(id).farm);
  for (const id of ['legacy', mirrored, farm]) {
    const model = buildWorldModel(id === 'legacy' ? undefined : id),
      before = JSON.stringify([model.colliders, model.objects.map((o) => [o.pos, o.size])]);
    assert.equal(model.cityId, id);
    const names = new Set();
    for (const [name, build] of realmTasks(realmPlan(model, id))) {
      const { points, broken } = measured(build);
      assert.equal(broken, 0, id + ' ' + name);
      if (!/^(meadow|rim|home)$/.test(name)) assert.ok(points > 0, id + ' ' + name);
      names.add(name);
    }
    for (const name of ['landmark', 'bridge', 'garden', 'town', 'crowns'])
      assert.ok(names.has(name), name);
    assert.equal(
      JSON.stringify([model.colliders, model.objects.map((o) => [o.pos, o.size])]),
      before,
      id,
    );
  }
});

test('every city has a sky and country of its own round its building', () => {
  for (const id of cities) {
    const scene = sceneFor(id);
    assert.equal(scene.palette, SKIES[scene.sky], id);
    assert.equal(scene.open, scene.land === 'valley', id);
  }
  const tasksOf = (id) => {
    const model = buildWorldModel(id);
    return new Map(realmTasks(realmPlan(model, id)).map(([name, build]) => [name, build]));
  };
  const kyoto = tasksOf('kyoto'),
    fitzroy = tasksOf('fitzroy'),
    castle = tasksOf('pontremoli');
  for (const name of ['country', 'river', 'woods', 'village', 'boats', 'crossing'])
    assert.ok(kyoto.has(name) && !castle.has(name), name + ' is for open country');
  assert.ok(castle.has('island') && !kyoto.has('island'), 'islands float above the clouds');
  assert.ok(fitzroy.has('skyline') && !kyoto.has('skyline'));
  // People, boats and the tram are under way.
  for (const name of ['boats', 'crossing']) {
    const { s } = measured(fitzroy.get(name));
    assert.ok(s.parts.length > 3, name);
  }
});

test('flowers keep off paths, walls and beds, and grow on the lawn', () => {
  const model = buildWorldModel(),
    { free } = realmPlan(model, 'legacy');
  let lawn = 0;
  for (let x = -16; x <= 16; x++) for (let z = -13; z <= 13; z++) lawn += free(x, z, 0.4) ? 1 : 0;
  assert.ok(lawn > 60, 'the lawn is open, under the rain’s film of water: ' + lawn);
  for (const c of model.colliders) assert.ok(!free(c.x, c.z, 0.2), JSON.stringify(c));
});

test('the realm is blue by day, violet at dusk, and darkens at night', () => {
  const frame = (day, y) => ({ sun: { direction: [0.6, y, 0], strength: day }, day, cloud: 0.2 }),
    lit = (f) => realmLight(frameLight(f), f),
    day = lit(frame(1, 0.8)),
    dusk = lit(frame(0.55, 0.05)),
    night = lit(frame(0.05, -0.5));
  const total = (v) => v[0] + v[1] + v[2];
  for (const light of [day, dusk, night])
    assert.ok([...light.light, ...light.zenith, ...light.horizon, ...light.mist].every(isFinite));
  assert.ok(day.zenith[1] > day.zenith[0] * 2, 'blue overhead by day');
  assert.ok(dusk.zenith[0] > dusk.zenith[1], 'violet overhead at dusk');
  assert.ok(total(day.realm.uWalls) > total(dusk.realm.uWalls), 'and plain walls by day');
  assert.ok(total(night.zenith) < total(day.zenith));
  assert.ok(night.dusk > day.dusk);
});

test('roofs fold away over a moment, or at once where nothing moves', () => {
  let up = 1;
  for (let i = 0; i < 10; i++) up = folding(up, 0, 1 / 60);
  assert.ok(up > 0.1 && up < 0.9);
  for (let i = 0; i < 90; i++) up = folding(up, 0, 1 / 60);
  assert.equal(up, 0);
  assert.equal(folding(1, 0, 0), 0, 'the rooms show with motion reduced, or paused');
  assert.equal(folding(0, 1, 0), 1);
});

test('views look out at the realm only where it is drawn', () => {
  const requestFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 0;
  try {
    const canvas = { addEventListener() {}, style: {}, clientWidth: 800, clientHeight: 500 },
      state = { devices: [], env: { ...baseEnv }, player: { x: 48, y: 77 } },
      world = (extra) =>
        new World3D(canvas, {
          getState: () => state,
          createRenderer: () => ({ gl: {}, ...extra }),
        }),
      plain = world({}),
      realm = world({ outlook: realmOutlook });
    assert.equal(plain.realm, null);
    assert.equal(plain.pitch, 0.85);
    assert.equal(plain.lowestPitch, 0.25);
    plain.setView('landscape');
    assert.deepEqual(plain.target, [0, 0.35, 0]);
    // From over the town the building beyond it is in sight; the landscape view is of it.
    assert.ok(realm.pitch < plain.communityPitch);
    realm.setView('landscape');
    assert.equal(realm.realm.name, LANDMARKS.legacy.name);
    assert.deepEqual(realm.target, realm.realm.target);
    assert.ok(realm.pitch >= realm.lowestPitch);
    // However far it is turned down, the camera stays above the ground.
    for (const view of ['home', 'garden', 'world', 'landscape']) {
      realm.setView(view);
      const height = realm.target[1] + Math.sin(realm.lowestPitch) * realm.distance;
      assert.ok(height > 0.5, view + ' ' + height);
    }
    // Zooming keeps the way the player has turned; coming back to the view starts it again.
    realm.setView('landscape');
    const { yaw, pitch } = realm;
    Object.assign(realm, { yaw: 1.2, pitch: 0.3 });
    realm.setView('landscape', null, 1.25);
    assert.deepEqual([realm.yaw, realm.pitch], [1.2, 0.3]);
    realm.setView('garden');
    realm.setView('landscape');
    assert.deepEqual([realm.yaw, realm.pitch], [yaw, pitch]);
    realm.setFollow(true);
    assert.ok(realm.pitch > 0.5, 'following the technician looks down at them');
    realm.setView('landscape');
    assert.deepEqual([realm.yaw, realm.pitch], [yaw, pitch]);
    // A place on the map is still shown close up.
    realm.setView('detail', ['Kitchen', 40, 30]);
    assert.ok(realm.distance < 30 && realm.pitch > 0.5);
  } finally {
    globalThis.requestAnimationFrame = requestFrame;
  }
});

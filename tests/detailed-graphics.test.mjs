// The detailed renderer's decisions that need no graphics chip: its light, what gets leaves, what
// is planted, and the model changes made for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DetailedWorldRenderer,
  LEVELS,
  frameLight,
  leafKind,
  paintedShadow,
  bedPlants,
} from '../public/world/world-renderer-detailed.js';
import { buildWorldModel, World3D } from '../public/world/world3d.js';
import { drivewayHeight } from '../public/world/home-driveway.js';
import { SURFACE, surfaceForMesh } from '../public/world/world-materials.js';
import { baseEnv } from '../public/sim/signals.js';
import { starPoints } from '../public/ui/earth.js';
import { terrainMesh } from '../public/world-builder/terrain-mesh.js';
import { createTerrain, terrainHeightAt } from '../public/world-builder/terrain.js';

const total = (v) => v[0] + v[1] + v[2];
const sun = (y, strength = 1) => ({ direction: [Math.sqrt(1 - y * y), y, 0], strength });

test('daylight comes from the sun, warmer when it is low, and moonlight from the moon', () => {
  const noon = frameLight({ sun: sun(0.9), day: 1, cloud: 0.1 }),
    evening = frameLight({ sun: sun(0.12, 0.5), day: 0.8, cloud: 0.1 }),
    moon = { direction: [0, 0.8, 0.6], illumination: 1 },
    night = frameLight({ sun: sun(-0.5, 0), day: 0.05, cloud: 0.1, moon }),
    dark = frameLight({ sun: sun(-0.5, 0), day: 0.05, cloud: 0.1, moon: null }),
    redness = ({ light }) => light[0] / light[2];
  assert.deepEqual(noon.direction, sun(0.9).direction);
  assert.ok(redness(evening) > redness(noon) * 1.5);
  assert.deepEqual(night.direction, moon.direction);
  assert.ok(night.light[2] > night.light[0], 'moonlight is blue');
  assert.ok(total(night.light) < total(noon.light) / 10);
  assert.ok(total(night.light) > total(dark.light) && total(dark.light) > 0);
  assert.ok(night.exposure > noon.exposure, 'eyes adjust to the dark');
  // World Builder worlds pass no moon, cloud or weather.
  const plain = frameLight({ sun: sun(0.9), day: 1 });
  assert.ok([...plain.light, ...plain.zenith, ...plain.ambientSky].every(Number.isFinite));
});

test('each step down in quality costs less than the one before', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    const [a, b] = [LEVELS[i - 1], LEVELS[i]];
    assert.ok(b.scale < a.scale && b.samples <= a.samples && b.shadow <= a.shadow);
    assert.ok(b.grass < a.grass || (!a.grass && !b.grass));
  }
});

test('slow devices step down in quality, however slow; one long wait does not count', () => {
  // Each level down makes this device's frames `helps` times shorter.
  const after = (frames, helps = 1) => {
    const renderer = Object.assign(Object.create(DetailedWorldRenderer.prototype), {
      level: 0,
      settle: 0,
      intervals: [],
    });
    let now = 1000;
    for (const took of frames) renderer.pace((now += took * helps ** renderer.level));
    return renderer.level;
  };
  const of = (took, count) => Array(count).fill(took),
    lowest = LEVELS.length - 1;
  assert.equal(after(of(16, 400)), 0, 'a fast one stays at the best');
  assert.equal(after(of(33, 400)), 0, 'as does one held to 30 frames a second by its browser');
  assert.equal(after(of(200, 600), 0.8), lowest);
  for (const took of [260, 400, 1500]) assert.equal(after(of(took, 60)), lowest, took + ' ms');
  // A tab that was away twice, and a start with a few things still loading.
  assert.equal(after([...of(700, 4), ...of(16, 60), 9000, ...of(16, 60), 9000, ...of(16, 99)]), 0);
});

test('trees and hedges get leaves; people, devices and green furniture do not', () => {
  const green = { color: '#5f8f4a', pos: [0, 1, 0], size: [1, 1, 1] };
  assert.equal(leafKind({ ...green, shape: 'foliage' }), 'crown');
  assert.equal(leafKind({ ...green, shape: 'sphere' }), 'bush');
  assert.equal(leafKind({ ...green, shape: 'cone', vegetation: 'tree' }), 'tier');
  assert.equal(leafKind({ ...green, shape: 'box' }), null);
  assert.equal(leafKind({ ...green, shape: 'sphere', actor: 'player' }), null);
  assert.equal(leafKind({ ...green, shape: 'sphere', device: 'pump' }), null);
  assert.equal(leafKind({ ...green, shape: 'sphere', size: [0.1, 0.1, 0.1] }), null);
  assert.equal(leafKind({ ...green, shape: 'sphere', color: '#c04030' }), null);
});

test('only faint dark discs count as painted shadows', () => {
  const disc = { shape: 'sphere', size: [2, 0.02, 2], color: '#102018', opacity: 0.15 };
  assert.equal(paintedShadow(disc), true);
  assert.equal(paintedShadow({ ...disc, opacity: 1 }), false);
  assert.equal(paintedShadow({ ...disc, color: '#ffe9a0' }), false, 'a pool of lamplight');
  assert.equal(paintedShadow({ ...disc, size: [2, 2, 2] }), false);
});

test('flower beds are planted inside their edges, the same way every time', () => {
  const beds = buildWorldModel('stkilda').objects.filter((m) => m.flower === 'bed'),
    bed = beds[0] || { pos: [3, 0.12, 4], size: [1.7, 0.2, 1.2], flower: 'bed' };
  const plants = bedPlants(bed);
  assert.equal(bedPlants(bed), plants, 'kept from frame to frame');
  assert.deepEqual(bedPlants({ ...bed }), plants, 'and the same when built again');
  for (const { pos } of plants) {
    assert.ok(Math.abs(pos[0] - bed.pos[0]) < bed.size[0] / 2);
    assert.ok(Math.abs(pos[2] - bed.pos[2]) < bed.size[2] / 2);
    assert.ok(pos[1] > bed.pos[1]);
  }
  assert.ok(plants.some((p) => p.leaves) && plants.some((p) => p.flower === 'head'));
});

test('people on the driveway stand on its slope', () => {
  const model = {
    homeDriveway: {
      parts: [
        { surface: 'asphalt', pos: [0, 0.1, 10], size: [4, 0.1, 6], rotation: [0.02, 0, 0] },
        { surface: 'timber', pos: [0, 2, 10], size: [4, 0.1, 6], rotation: [0, 0, 0] },
      ],
    },
  };
  assert.ok(Math.abs(drivewayHeight(model, 0, 10) - 0.15) < 1e-9, 'its surface, not its middle');
  assert.ok(drivewayHeight(model, 0, 8) > drivewayHeight(model, 0, 12), 'down to the street');
  assert.equal(drivewayHeight(model, 5, 10), 0, 'beside it');
  assert.equal(drivewayHeight({}, 0, 0), 0, 'a home without one');
});

test('timber gates are not drawn as brick', () => {
  const gate = { shape: 'box', pos: [0, 0.6, 0], rotation: [0, 0, 0], color: '#b88a58' };
  assert.equal(
    surfaceForMesh({ ...gate, size: [1.5, 1, 0.06], propertyFence: true }),
    SURFACE.timber,
  );
  assert.equal(surfaceForMesh({ ...gate, size: [1.5, 1, 0.06] }), SURFACE.timber);
});

test('looking at the sky leaves out the technician, whose eyes it is seen through', () => {
  const frames = [],
    canvas = {
      width: 0,
      height: 0,
      clientWidth: 800,
      clientHeight: 500,
      style: {},
      addEventListener() {},
      removeEventListener() {},
    },
    raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  try {
    const world = new World3D(canvas, {
      getState: () => ({
        devices: [],
        env: { ...baseEnv, cloud: 40, wind: 12, rain: 5 },
        outputs: {},
        player: { x: 48, y: 77 },
        speed: 1,
        areas: [],
      }),
      createRenderer: () => ({
        gl: {},
        maxPixelRatio: 1,
        maxLamps: 16,
        viewDistance: 700,
        geometries: {},
        drawsCharacters: true,
        render: (frame) => frames.push(frame),
        restore() {},
        dispose() {},
      }),
    });
    const player = ({ objects, characters }) =>
      objects.some((o) => o.actor === 'player') || characters.some((c) => c.key === 'player');
    world.render(1, 0.016);
    const home = frames.at(-1);
    assert.equal(player(home), true);
    assert.equal(home.camera.far, 700, 'a renderer can ask to see farther');
    assert.deepEqual([home.cloud, home.wind, home.rain, home.snow], [0.4, 12, 5, false]);
    world.skyView = true;
    world.render(1, 0.016);
    assert.equal(player(frames.at(-1)), false);
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
});

test('the stars around the Earth turn once a day', () => {
  const stars = (hour) => starPoints(new Date(Date.UTC(2026, 2, 20, hour)), 0),
    [a, b, day] = [stars(0), stars(6), stars(24)];
  assert.ok([...a].every(Number.isFinite));
  // Sirius (the first star) keeps its height above the equator and moves a quarter turn in 6 h.
  const angle = (s) => Math.atan2(s[0], s[2]),
    turn = (from, to) => (((angle(from) - angle(to)) * 180) / Math.PI + 720) % 360;
  assert.ok(Math.abs(a[1] - b[1]) < 1e-5);
  assert.ok(Math.abs(turn(a, b) - 90.25) < 0.1, `${turn(a, b)}`);
  assert.ok(Math.abs(turn(a, day) - 0.99) < 0.05, 'a sidereal day is four minutes short');
});

test('World Builder ground is a mesh at the height things stand on', () => {
  const terrain = createTerrain(),
    { geometry, receiveShadow } = terrainMesh(terrain);
  const position = geometry.getAttribute('position');
  assert.equal(receiveShadow, true);
  let checked = 0;
  for (let i = 0; i < position.count; i += 97) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (Math.abs(x) > terrain.extent / 2 - 1 || Math.abs(z) > terrain.extent / 2 - 1) continue;
    assert.ok(Math.abs(y - terrainHeightAt(terrain, x, z)) < 0.02);
    checked++;
  }
  assert.ok(checked > 50);
});

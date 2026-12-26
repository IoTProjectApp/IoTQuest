import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.min.js';
import { buildWorldModel } from '../public/world/world3d.js';
import { ThreeWorldRenderer } from '../public/world/world-renderer-three.js';
import { DetailedWorldRenderer } from '../public/world/world-renderer-detailed.js';
import { INSTANCE_FLOATS } from '../public/world/world-renderer-webgl.js';
import { SURFACE } from '../public/world/world-materials.js';
import { CLOTH, softKey, softKind, softShape } from '../public/world/soft-shapes.js';
import { AmbientLife, hoursThere } from '../public/world/ambient-life.js';
import { ANIMAL_KINDS, animalFrame, animalShape } from '../public/world/animal-shapes.js';
import { AnimalMotion } from '../public/world/animal-motion.js';
import { AnimalHerd } from '../public/world/animal-herd.js';
import { plainWater, waterCode, waterKind, WaterView } from '../public/world/water.js';
import { BASIN, MAX_SPLASHES, OPEN, POND, POOL, TANK } from '../public/world/water-shaders.js';

const finite = (list) => list.every(Number.isFinite);
const model = buildWorldModel('legacy');
const uniforms = () => ({
  uSplash: { value: Array.from({ length: MAX_SPLASHES }, () => new THREE.Vector4()) },
  uSplashCount: { value: 0 },
});

test('small balls and leaves keep their shape when they are drawn more simply', () => {
  const shape = (key) =>
    ThreeWorldRenderer.prototype.shape.call({ geometries: {} }, key).attributes.position;
  for (const kind of ['sphere', 'leaf']) {
    const simple = shape(kind + ':low'),
      full = shape(kind),
      heights = new Set();
    assert.ok(simple.count < full.count, kind);
    for (let i = 0; i < simple.count; i++) heights.add(simple.getY(i).toFixed(3));
    assert.ok(heights.size > 3, kind + ' is not a drum: ' + heights.size);
  }
});

test('soft furnishings are told from hard ones and parcels', () => {
  const box = (size, extra = {}) => ({
      shape: 'box',
      pos: [0, 1, 0],
      size,
      color: '#849a89',
      ...extra,
    }),
    cloth = { surface: 'fabric' };
  assert.equal(softKind(box([0.9, 0.2, 0.9], cloth)), 'cushion');
  assert.equal(softKind(box([0.06, 2.5, 3.1], cloth)), 'curtain');
  assert.equal(softKind(box([0.9, 0.2, 0.9], { surface: 'timber' })), null);
  assert.equal(softKind(box([0.42, 0.32, 0.34], { ...cloth, loose: 'parcel' })), null);
  assert.equal(softKind(box([5.7, 1.35, 0.08], { ...cloth, soft: false })), null, 'a banner');
  assert.equal(softKind(box([0.12, 0.33, 0.12], cloth)), null, 'a book');
  // The home has one of each.
  const kinds = new Set(model.objects.map(softKind));
  for (const kind of Object.keys(CLOTH)) assert.ok(kinds.has(kind), kind);
});

test('soft shapes are whole, fit their box and face outward', () => {
  const keys = new Set(['soft:plant:broad', 'soft:plant:fern', 'soft:plant:spear']);
  for (const m of model.objects) {
    const kind = softKind(m),
      key = kind && softKey(m, kind);
    if (key) keys.add(key);
  }
  assert.ok(keys.size > 12 && keys.size < 90, 'a manageable number of shapes: ' + keys.size);
  for (const key of keys) {
    const { position, normal } = softShape(key),
      [, kind, ...rest] = key.split(':'),
      size = kind === 'plant' ? [1, 1, 1] : rest.map(Number);
    assert.equal(position.length % 9, 0, key);
    assert.equal(position.length, normal.length, key);
    assert.ok(finite([...position]) && finite([...normal]), key);
    const hangs = kind === 'cover' || kind === 'fold' || kind === 'curtain';
    let out = 0,
      all = 0;
    for (let i = 0; i < position.length; i += 3) {
      const p = position.subarray(i, i + 3),
        n = normal.subarray(i, i + 3);
      assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-3, key);
      // How far it stands out of its box, in metres.
      const past = p.map((v, k) => (Math.abs(v) - 0.5) * size[k]);
      assert.ok(past[0] < 0.1 && past[2] < 0.1, key + ' ' + past);
      assert.ok(p[1] > 0 || !hangs ? past[1] < 0.04 : past[1] < 0.4, key + ' ' + past);
      out += p[0] * n[0] + p[1] * n[1] + p[2] * n[2] > 0;
      all++;
    }
    if (kind === 'cushion' || kind === 'pillow') assert.ok(out / all > 0.97, key + ' ' + out / all);
  }
});

test('the detailed renderer draws cloth, floors, glaze and bark as what they are', () => {
  const drawn = (m) => {
    const out = new Float32Array(INSTANCE_FLOATS);
    DetailedWorldRenderer.prototype.write.call({ detailed: true }, m, out, 0);
    return { kind: out[20], style: Math.floor(out[21]), rough: out[21] };
  };
  const find = (f) => {
    const m = model.objects.find(f);
    assert.ok(m, String(f));
    return drawn(m);
  };
  assert.deepEqual((({ kind, style }) => [kind, style])(find((m) => m.soft === 'rug')), [
    SURFACE.fabric,
    CLOTH.rug,
  ]);
  assert.equal(find((m) => m.flooring === 'boards').kind, SURFACE.timber);
  assert.equal(find((m) => m.flooring === 'tiles').kind, SURFACE.tile);
  const basin = find((m) => m.material === 'ceramic' && Math.max(...m.size) < 1);
  assert.ok(basin.kind === SURFACE.plain && basin.rough < 0.2);
  assert.ok(find((m) => m.shape === 'leaf' && m.vegetation === 'crop').rough > 2);
  const plain = new Float32Array(INSTANCE_FLOATS),
    rug = model.objects.find((m) => m.soft === 'rug');
  DetailedWorldRenderer.prototype.write.call({ detailed: false }, rug, plain, 0);
  assert.ok(plain[21] <= 1, 'the plainer look is left as it was');
});

test('water is a pool, a basin, a pond, a tank, a bath or open, by where it is', () => {
  const water = (shape, size, extra) => ({
    shape,
    size,
    pos: [0, 0, 0],
    surface: 'water',
    ...extra,
  });
  assert.equal(waterKind(water('box', [10, 0.1, 20])).kind, POOL);
  assert.equal(waterKind(water('cylinder', [3, 0.1, 3])).kind, BASIN);
  assert.equal(waterKind(water('box', [3, 0.1, 4])).kind, POND);
  assert.equal(waterKind(water('cylinder', [2, 2, 2])).kind, TANK);
  assert.equal(waterKind({ ...water('box', [9, 0.1, 90]), terrainFeature: 'river' }).kind, OPEN);
  for (const m of model.objects.filter((o) => o.surface === 'water')) {
    const code = waterCode(m),
      { kind, deep } = waterKind(m);
    assert.equal(Math.floor(code), kind);
    assert.ok(Math.abs((code - kind) * 10 - deep) < 1e-6);
  }
  const bath = model.objects.find((m) => m.prop === 'bathtub' && m.surface === 'water');
  assert.ok(bath && waterKind(bath).deep < 0.4);
});

test('fountains run where there is a jet, ring the water below, and stop when it does', () => {
  const light = uniforms(),
    view = new WaterView(new THREE.Scene(), light),
    jets = model.objects.filter((m) => m.fountainJet),
    frame = (jet) => ({
      objects: model.objects,
      characters: [],
      eye: [jet.pos[0] + 6, 4, jet.pos[2]],
    }),
    see = { visible: () => 200, level: 0 };
  assert.ok(jets.length > 1);
  const [jet] = jets,
    { size, opacity } = jet;
  jet.size = [size[0], 1.2, size[2]];
  jet.opacity = 0.8;
  assert.ok(plainWater(jet), 'the plain jet is left out');
  view.update(frame(jet), see);
  assert.ok(view.fountains.get(jet).visible);
  assert.ok(light.uSplashCount.value >= 1);
  assert.ok(finite([...light.uSplash.value[0]]));
  jet.size = [size[0], 0.01, size[2]];
  view.update(frame(jet), see);
  assert.equal(view.fountains.get(jet).visible, false);
  jet.size = size;
  jet.opacity = opacity;
});

test('only large water seen at a slant mirrors its surroundings', () => {
  const view = new WaterView(new THREE.Scene(), uniforms()),
    lake = {
      shape: 'box',
      pos: [0, 0, 0],
      size: [40, 0.1, 40],
      surface: 'water',
      color: '#5588aa',
    };
  view.gather([lake]);
  const from = (eye, pixels = 400) => view.mirror({ eye }, () => pixels);
  assert.ok(Math.abs(from([30, 5, 0]) - 0.05) < 1e-9);
  assert.equal(from([0, 60, 0]), null, 'from straight above');
  assert.equal(from([30, -1, 0]), null, 'from below');
  assert.equal(from([30, 5, 0], 20), null, 'too small to see');
});

test('every kind of animal is whole, and each point hangs from bones it has', () => {
  assert.ok(ANIMAL_KINDS.length >= 11);
  for (const kind of ANIMAL_KINDS) {
    const rough = animalShape(kind, false),
      points = rough.position.length / 3;
    assert.ok(points > 200, kind);
    for (const name of ['position', 'normal', 'tint', 'mixed', 'weight'])
      assert.ok(finite([...rough[name]]), kind + ' ' + name);
    assert.ok(Math.max(...rough.index) < points, kind);
    assert.equal(rough.index.length % 3, 0, kind);
    for (let i = 0; i < points; i += 7) {
      const sum = rough.weight.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 0.02, kind + ' ' + sum);
    }
    assert.ok(animalFrame(kind), kind);
  }
});

test('animals move without ever breaking a joint', () => {
  for (const kind of ANIMAL_KINDS) {
    const motion = new AnimalMotion(kind, 3),
      animal = { kind, x: 0, z: 0, heading: 0, phase: 0, speed: 0, parts: [], size: 1 };
    let moved = 0,
      before = null;
    for (let i = 0; i < 600; i++) {
      const t = i / 30;
      if (i > 200) {
        animal.x += 0.03;
        animal.moving = true;
      }
      motion.update(animal, t, 1 / 30);
      const now = [...motion.bones];
      assert.ok(finite(now), kind);
      if (before) moved += now.some((v, k) => Math.abs(v - before[k]) > 1e-5);
      before = now;
    }
    assert.ok(moved > 300, kind + ' is alive: ' + moved);
  }
});

test('the herd hides an animal’s plain shapes only once its own is ready', () => {
  const herd = new AnimalHerd(new THREE.Scene(), {}),
    first = (model.animals || []).find((a) => a.kind === 'cow') || model.animals[0],
    frame = { world: model, objects: model.objects, eye: [first.x + 5, 2, first.z], clock: 1 },
    options = { visible: () => 100, level: 2 };
  for (let i = 0; i < 24; i++) herd.update({ ...frame, clock: 1 + i / 30 }, options);
  assert.ok(herd.hidden.size > 0);
  const { mesh } = herd.members.get(first);
  assert.ok(mesh.visible);
  for (const part of first.parts) assert.ok(herd.hidden.has(part.mesh));
  herd.hide();
  assert.equal(herd.hidden.size, 0);
});

test('wall clocks tell the time where the technician is', () => {
  const date = new Date('2026-01-15T03:30:00Z');
  assert.ok(
    Math.abs(hoursThere({ date, location: { timezone: 'Australia/Melbourne' } }) - 14.5) < 1e-9,
  );
  assert.ok(Math.abs(hoursThere({ date, location: { timezone: 'Asia/Kolkata' } }) - 9) < 1e-9);
  assert.equal(hoursThere(undefined), null);
});

test('rooms have clocks, curtains and plants that stand on something', () => {
  const life = new AmbientLife(),
    at = (x, z) => {
      life.update({
        world: model,
        objects: model.objects,
        eye: [x, 3, z],
        clock: 5,
        day: 1,
        when: { date: new Date('2026-01-15T03:30:00Z'), location: { timezone: 'Asia/Tokyo' } },
        camera: { mirrored: false },
      });
      return life.drawn;
    };
  const home = at(-6, -6);
  assert.ok(home.some((m) => m.soft === 'curtain'));
  assert.ok(home.some((m) => m.shape.startsWith('soft:plant:')));
  assert.ok(life.clocks.length && life.beds.length && life.cups.length);
  for (const p of life.plants) {
    assert.ok(finite(p.pos) && p.pos[1] > 0.12, p.kind);
    if (p.kind === 'broad') assert.ok(p.pos[1] < 0.35, 'on the floor');
  }
  const [clock] = life.clocks[0],
    hands = at(clock.pos[0] + 3, clock.pos[2]).filter((m) => m.color === '#20282a');
  assert.equal(hands.length, 2 * life.clocks.length);
  assert.ok(home.every((m) => finite(m.pos)));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { createRegionalModel } from '../public/world/regions.js';
import { addCommunityWorld } from '../public/world/community-world.js';
import { judoCharacters, CAST, ROUND } from '../public/people/judo-characters.js';
import { World3D } from '../public/world/world3d.js';
import { baseEnv } from '../public/quests/missions.js';

const { clips } = JSON.parse(await readFile('public/models/people/animations.json', 'utf8'));
const dojo = () => {
  const model = createRegionalModel('legacy');
  const c = addCommunityWorld(model);
  return {
    judo: c.recreationPeople.find((g) => g.judo).judo,
    mat: c.recreation.find((r) => r.building.type === 'dojo').mat,
  };
};

test('every judoka plays real clips, fully weighted, on the tatami through two rounds', async () => {
  const { judo, mat } = dojo();
  const models = new Set(readdirSync('public/models/people').map((f) => f.replace('.glbz', '')));
  for (let t = 0; t < 40; t += 1 / 15) {
    const people = judoCharacters(judo, t, false);
    assert.equal(people.length, 5);
    for (const p of people) {
      assert.equal(p.model, CAST[p.key]);
      assert.ok(models.has(p.model), p.model + ' has a model');
      assert.ok(p.standIn.length > 10, 'a stand-in figure to hide');
      assert.equal(p.y, 0.27);
      assert.ok(Math.abs(p.x - mat.x) < mat.w / 2 && Math.abs(p.z - mat.z) < mat.d / 2, p.key);
      assert.ok(Number.isFinite(p.angle));
      const total = p.clips.reduce((sum, c) => sum + c.weight, 0);
      assert.ok(Math.abs(total - 1) < 1e-9, `${p.key} weights add to ${total} at ${t}`);
      for (const c of p.clips) {
        assert.ok(clips[c.name], c.name + ' is one of the clips');
        assert.ok(c.time >= 0 && c.time <= clips[c.name].duration + 1e-9, `${c.name} ${c.time}`);
      }
    }
  }
});

test('partners take turns throwing, and reduced motion holds the class still', () => {
  const { judo } = dojo();
  const thrower = (t) =>
    judoCharacters(judo, t, false).find((p) => p.clips.some((c) => c.name === 'TakedownAttacker'))
      ?.key;
  // The first pair throws about 4–7 s into each round.
  assert.equal(thrower(5), 'dojo:student:0');
  assert.equal(thrower(5 + ROUND), 'dojo:student:1');
  assert.deepEqual(judoCharacters(judo, 3, true), judoCharacters(judo, 30, true));
});

test('the world builds characters only for a renderer that draws them', () => {
  const frames = [];
  const fake = (drawsCharacters) => () => ({
    gl: {},
    maxPixelRatio: 1,
    geometries: {},
    drawsCharacters,
    render: (frame) => frames.push(frame),
    restore() {},
    dispose() {},
  });
  const canvas = {
    width: 0,
    height: 0,
    clientWidth: 800,
    clientHeight: 500,
    style: {},
    addEventListener() {},
    removeEventListener() {},
  };
  const state = {
    devices: [],
    env: { ...baseEnv },
    outputs: {},
    player: { x: 48, y: 77 },
    speed: 1,
    areas: [],
  };
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  try {
    for (const draws of [true, false]) {
      const world = new World3D(canvas, { getState: () => state, createRenderer: fake(draws) });
      world.render(1, 0.016);
      const people = frames.at(-1).characters;
      if (!draws) assert.equal(people.length, 0);
      else {
        // The judo class, plus residents and background people (see people-cast.test.mjs).
        const judoka = people.filter((p) => p.key in CAST);
        assert.deepEqual(judoka.map((p) => p.model).sort(), Object.values(CAST).sort());
        assert.ok(people.length > judoka.length);
      }
    }
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
});

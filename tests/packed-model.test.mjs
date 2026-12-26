import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import * as THREE from '../public/vendor/three.module.min.js';
import { packModel, unpackModel } from '../public/people/packed-model.js';
import { ThreeCharacters } from '../public/people/three-characters.js';
import { BUILT_IN_MODELS } from '../public/people/character-models.js';
import { personGlb, personJson } from './people-files.mjs';

// A small person of a kind: three points on two bones, a face shape, a picture and a turn.
function sample() {
  const parts = [],
    json = { asset: { version: '2.0' }, accessors: [], bufferViews: [], buffers: [{}] };
  let at = 0;
  const view = (bytes) => {
    while (at % 4) parts.push(new Uint8Array([(at++, 0)]));
    json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.byteLength });
    parts.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    at += bytes.byteLength;
    return json.bufferViews.length - 1;
  };
  const add = (type, componentType, values, count) =>
    json.accessors.push({ bufferView: view(values), componentType, count, type }) - 1;
  const h = Math.SQRT1_2,
    data = {
      POSITION: new Float32Array([-57.9499, 69.4822, -12.3264, 0, 178.123, 4.5, 57.61, 0.004, 16]),
      NORMAL: new Float32Array([0, 1, 0, h, 0, -h, 0, 0, -1]),
      TEXCOORD_0: new Float32Array([0, 1, 0.25, 0.75, 1.5, -0.5]),
      JOINTS_0: new Uint8Array([0, 1, 0, 0, 1, 0, 0, 0, 66, 2, 1, 0]),
      WEIGHTS_0: new Float32Array([1, 0, 0, 0, 0.335, 0.333, 0.332, 0, 0.7, 0.2, 0.1, 0]),
      bones: Float32Array.from({ length: 32 }, (_, i) => Math.sin(i) * 100),
      indices: new Uint16Array([0, 1, 2, 2, 1, 0]),
      times: new Float32Array([0, 1 / 30, 1 / 15]),
      turns: new Float32Array([0, 0, 0, 1, h, 0, -h, 0, 0, 0.6, 0, -0.8]),
    };
  const attributes = {
    POSITION: add('VEC3', 5126, data.POSITION, 3),
    NORMAL: add('VEC3', 5126, data.NORMAL, 3),
    TEXCOORD_0: add('VEC2', 5126, data.TEXCOORD_0, 3),
    JOINTS_0: add('VEC4', 5121, data.JOINTS_0, 3),
    WEIGHTS_0: add('VEC4', 5126, data.WEIGHTS_0, 3),
  };
  const indices = add('SCALAR', 5123, data.indices, 6);
  data.moved = new Float32Array([0.5, -0.25, 0.1]);
  data.rows = new Uint16Array([2]);
  const target =
    json.accessors.push({
      componentType: 5126,
      count: 3,
      type: 'VEC3',
      sparse: {
        count: 1,
        indices: { bufferView: view(data.rows), componentType: 5123 },
        values: { bufferView: view(data.moved) },
      },
    }) - 1;
  json.meshes = [{ primitives: [{ attributes, indices, targets: [{ POSITION: target }] }] }];
  json.skins = [{ joints: [], inverseBindMatrices: add('MAT4', 5126, data.bones, 2) }];
  json.animations = [
    {
      samplers: [
        { input: add('SCALAR', 5126, data.times, 3), output: add('VEC4', 5126, data.turns, 3) },
      ],
      channels: [{ sampler: 0, target: { path: 'rotation' } }],
    },
  ];
  data.picture = new Uint8Array([82, 73, 70, 70, 0, 255, 7]);
  json.images = [{ bufferView: view(data.picture), mimeType: 'image/webp' }];
  while (at % 4) parts.push(new Uint8Array([(at++, 0)]));
  json.buffers[0].byteLength = at;
  let text = JSON.stringify(json);
  text += ' '.repeat(-text.length & 3);
  const glb = new Uint8Array(28 + text.length + at),
    head = new DataView(glb.buffer);
  [0x46546c67, 2, glb.length, text.length, 0x4e4f534a].forEach((v, i) =>
    head.setUint32(i * 4, v, true),
  );
  glb.set(new TextEncoder().encode(text), 20);
  head.setUint32(20 + text.length, at, true);
  head.setUint32(24 + text.length, 0x004e4942, true);
  let to = 28 + text.length;
  for (const part of parts) {
    glb.set(part, to);
    to += part.length;
  }
  return { glb, json, data };
}
const open = (glb) => {
  const view = new DataView(glb),
    length = view.getUint32(12, true),
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length)));
  return {
    json,
    part: (i, Type) => {
      const { byteOffset, byteLength } = json.bufferViews[i];
      return new Type(glb.slice(28 + length + byteOffset, 28 + length + byteOffset + byteLength));
    },
  };
};

test('a packed model comes back as the same .glb, to finer than can be seen', () => {
  const { glb, json, data } = sample(),
    back = open(unpackModel(packModel(glb)));
  assert.deepEqual(back.json, json);
  const [{ attributes: a, indices }] = json.meshes[0].primitives,
    view = (accessor) => json.accessors[accessor].bufferView,
    near = (index, wanted, within) =>
      back
        .part(index, Float32Array)
        .forEach((v, i) => assert.ok(Math.abs(v - wanted[i]) <= within, `${v} for ${wanted[i]}`));
  near(view(a.POSITION), data.POSITION, 0.00501);
  near(view(a.NORMAL), data.NORMAL, 0.004);
  near(view(a.TEXCOORD_0), data.TEXCOORD_0, 1 / 16000);
  near(view(a.WEIGHTS_0), data.WEIGHTS_0, 1 / 254);
  near(view(json.animations[0].samplers[0].output), data.turns, 1 / 32000);
  // Exactly as they were: which bones, which corners, where the bones rest, when, and pictures.
  const same = (index, wanted) =>
    assert.deepEqual([...back.part(index, wanted.constructor)], [...wanted]);
  same(view(a.JOINTS_0), data.JOINTS_0);
  same(view(indices), data.indices);
  same(view(json.skins[0].inverseBindMatrices), data.bones);
  same(view(json.animations[0].samplers[0].input), data.times);
  same(json.images[0].bufferView, data.picture);
  const { sparse } = json.accessors[json.meshes[0].primitives[0].targets[0].POSITION];
  same(sparse.indices.bufferView, data.rows);
  near(sparse.values.bufferView, data.moved, 0.0026);
  // The weights still add up to one whole.
  const weights = back.part(view(a.WEIGHTS_0), Float32Array);
  for (let i = 0; i < weights.length; i += 4)
    assert.ok(Math.abs(weights.slice(i, i + 4).reduce((s, w) => s + w) - 1) < 1e-6);
});

test('the people’s files are packed, whole, and small enough for a slow line', () => {
  const folder = 'public/models/people/',
    files = readdirSync(folder).filter((f) => /\.glbz$/.test(f)),
    size = (f) => statSync(folder + f).size;
  assert.equal(files.length, BUILT_IN_MODELS.length * 2 + 1);
  assert.ok(files.reduce((sum, f) => sum + size(f), 0) < 20e6);
  for (const f of files) {
    assert.ok(size(f) < (/-low/.test(f) ? 0.3e6 : 1.2e6), f + ' is large');
    const name = f.replace('.glbz', ''),
      json = personJson(name);
    assert.equal(json.packed, undefined);
    assert.equal(new DataView(personGlb(name)).getUint32(8, true), personGlb(name).byteLength);
  }
});

test('the nearest people load first, light versions before full ones, a few at a time', () => {
  const crowd = new ThreeCharacters(new THREE.Group()),
    asked = [];
  crowd.load = (file) => {
    if (!crowd.models.has(file)) {
      asked.push(file);
      crowd.loading++;
      crowd.models.set(file, {});
    }
    return new Promise(() => {});
  };
  const arrive = (file) => {
      crowd.loading--;
      crowd.models.get(file).gltf = { scene: new THREE.Group() };
    },
    at = (model, x) => ({ key: model, model, x, y: 0, z: 0, angle: 0, clips: [] }),
    people = [at('Kate', 30), at('Josh', 3), at('Megan', 9), at('Adam', 50), at('Alex', 12)],
    frame = () => crowd.update(people, [0, 0, 0]);
  frame();
  // (The movements come before anyone: nobody can be drawn without them.)
  assert.deepEqual(asked, ['animations', 'Josh-low', 'Megan-low', 'Alex-low']);
  frame();
  assert.equal(asked.length, 4, 'no more until one has arrived');
  arrive('animations');
  arrive('Josh-low');
  frame();
  // Josh's full version is 23 m off, as it were: before Kate at 30 m, and Adam at 50 m after both.
  assert.deepEqual(asked.slice(4), ['Josh', 'Kate-low']);
  arrive('Megan-low');
  arrive('Alex-low');
  frame();
  assert.deepEqual(asked.slice(6), ['Megan', 'Alex']);
  // Until their full version is here, they are drawn from the light one.
  crowd.clips = new Map();
  frame();
  assert.equal(crowd.people.get('Josh').file, 'Josh-low');
  arrive('Josh');
  frame();
  assert.equal(crowd.people.get('Josh').file, 'Josh');
  assert.deepEqual(asked.slice(8), ['Adam-low']);
});

// The game's people are downloaded packed (public/models/people/*.glbz), about a third of the size
// of the .glb files scripts/people makes: numbers rounded to finer than can be seen, written as the
// change from one to the next and compressed. What is unpacked is an ordinary .glb again, laid out
// as it was, so nothing else needs to know. scripts/people/pack.mjs packs them.
//
// Inside the gzip: the length of the JSON (4 bytes), the glTF's own JSON with how each part is
// packed added under `packed`, then the parts one after another.

const MAGIC = 0x46546c67, // 'glTF'
  JSON_CHUNK = 0x4e4f534a,
  BIN_CHUNK = 0x004e4942,
  FLOAT = 5126;
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
// How finely each kind of number is kept. Lengths are in centimetres: a tenth of a millimetre.
const STEPS = {
  POSITION: 0.01,
  morph: 0.005,
  TEXCOORD_0: 1 / 8192,
  NORMAL: 1 / 511,
  rotation: 1 / 16384,
  translation: 0.005,
  scale: 1 / 4096,
};

const zigzag = (v) => (v << 1) ^ (v >> 31),
  unzigzag = (v) => (v >>> 1) ^ -(v & 1);
// Whole numbers, `width` to a row, as the change down each column, with their low bytes together,
// then the next bytes, and so on: alike bytes side by side compress far better.
function writeRows(values, width) {
  const n = values.length,
    changes = new Uint32Array(n);
  let most = 0;
  for (let c = 0, at = 0; c < width; c++)
    for (let i = c, last = 0; i < n; i += width) {
      const change = zigzag(values[i] - last) >>> 0;
      last = values[i];
      changes[at++] = change;
      if (change > most) most = change;
    }
  const bytes = most < 256 ? 1 : most < 65536 ? 2 : 4,
    out = new Uint8Array(n * bytes);
  for (let b = 0; b < bytes; b++)
    for (let i = 0; i < n; i++) out[b * n + i] = changes[i] >>> (8 * b);
  return { bytes, out };
}
function readRows(data, n, width, bytes) {
  const values = new Int32Array(n);
  for (let c = 0, at = 0; c < width; c++)
    for (let i = c, last = 0; i < n; i += width, at++) {
      let change = 0;
      for (let b = 0; b < bytes; b++) change |= data[b * n + at] << (8 * b);
      values[i] = last += unzigzag(change >>> 0);
    }
  return values;
}

// A direction as two numbers: the ball folded flat (octahedral mapping).
function foldNormals(normals) {
  const flat = new Float64Array((normals.length / 3) * 2);
  for (let i = 0, o = 0; i < normals.length; i += 3, o += 2) {
    const [x, y, z] = [normals[i], normals[i + 1], normals[i + 2]],
      sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let u = x / sum,
      v = y / sum;
    if (z < 0)
      [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
    flat[o] = u;
    flat[o + 1] = v;
  }
  return flat;
}
function unfoldNormals(values, step) {
  const normals = new Float32Array((values.length / 2) * 3);
  for (let i = 0, o = 0; i < values.length; i += 2, o += 3) {
    let u = values[i] * step,
      v = values[i + 1] * step;
    const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0)
      [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
    const long = Math.hypot(u, v, z) || 1;
    normals[o] = u / long;
    normals[o + 1] = v / long;
    normals[o + 2] = z / long;
  }
  return normals;
}
// Which bones hold a point, and how much: in 255ths that add up to one.
function wholeWeights(weights) {
  const out = new Uint8Array(weights.length);
  for (let i = 0; i < weights.length; i += 4) {
    let left = 255,
      top = 0;
    for (let k = 0; k < 4; k++) {
      out[i + k] = Math.round(weights[i + k] * 255);
      left -= out[i + k];
      if (weights[i + k] > weights[i + top]) top = k;
    }
    out[i + top] += left;
  }
  return out;
}

const chunks = (glb) => {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== MAGIC) throw Error('Not a .glb file');
  const length = view.getUint32(12, true),
    json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length)));
  return { json, bin: glb.subarray(28 + length, 28 + length + view.getUint32(20 + length, true)) };
};

// What each buffer view of a glTF holds: { kind, type, count, width } by its index.
function contents(json) {
  const views = new Map(),
    note = (index, kind) => {
      const a = json.accessors[index];
      if (a.bufferView !== undefined)
        views.set(a.bufferView, {
          kind,
          type: a.componentType,
          n: a.count * WIDTH[a.type],
          width: WIDTH[a.type],
        });
      if (!a.sparse) return;
      const { count, indices, values } = a.sparse;
      views.set(indices.bufferView, {
        kind: 'rows',
        type: indices.componentType,
        n: count,
        width: 1,
      });
      views.set(values.bufferView, {
        kind,
        type: a.componentType,
        n: count * WIDTH[a.type],
        width: WIDTH[a.type],
      });
    };
  for (const skin of json.skins || [])
    if (skin.inverseBindMatrices !== undefined) note(skin.inverseBindMatrices, 'exact');
  for (const { primitives } of json.meshes || [])
    for (const { attributes, indices, targets = [] } of primitives) {
      if (indices !== undefined) note(indices, 'rows');
      for (const [name, index] of Object.entries(attributes)) note(index, name);
      for (const target of targets) for (const index of Object.values(target)) note(index, 'morph');
    }
  for (const { channels, samplers } of json.animations || []) {
    for (const { input } of samplers) note(input, 'exact');
    for (const { sampler, target } of channels) note(samplers[sampler].output, target.path);
  }
  return views;
}

// A .glb file's bytes, packed but not yet compressed.
export function packModel(glb) {
  const { json, bin } = chunks(glb),
    known = contents(json),
    parts = [];
  let at = 0;
  const packed = json.bufferViews.map(({ byteOffset = 0, byteLength }, index) => {
    const raw = bin.slice(byteOffset, byteOffset + byteLength),
      { kind, type, n, width } = known.get(index) || { kind: 'raw' };
    let part = raw,
      how = [kind];
    if (kind !== 'raw') {
      const values = new TYPES[type](raw.buffer, 0, n),
        step = STEPS[kind];
      if (type === FLOAT && kind === 'WEIGHTS_0') {
        const { bytes, out } = writeRows(wholeWeights(values), 4);
        part = out;
        how = ['weights', n, 4, bytes];
      } else if (type === FLOAT && step) {
        const folded = kind === 'NORMAL' ? foldNormals(values) : values,
          across = kind === 'NORMAL' ? 2 : width,
          { bytes, out } = writeRows(
            Int32Array.from(folded, (v) => Math.round(v / step)),
            across,
          );
        part = out;
        how = [kind === 'NORMAL' ? 'normals' : 'steps', folded.length, across, bytes, step];
      } else {
        // As it is, to the last bit: whole numbers, or the bits of fractions.
        const { bytes, out } = writeRows(
          type === FLOAT ? new Int32Array(raw.buffer, 0, n) : Int32Array.from(values),
          width,
        );
        part = out;
        how = [type === FLOAT ? 'bits' : 'whole', n, width, bytes, type];
      }
    }
    parts.push(part);
    at += part.length;
    return how;
  });
  const text = new TextEncoder().encode(JSON.stringify({ ...json, packed })),
    all = new Uint8Array(4 + text.length + at);
  new DataView(all.buffer).setUint32(0, text.length, true);
  all.set(text, 4);
  at = 4 + text.length;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

// The .glb file (an ArrayBuffer) that was packed.
export function unpackModel(all) {
  const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true),
    { packed, ...json } = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))),
    text = new TextEncoder().encode(JSON.stringify(json)),
    textLength = Math.ceil(text.length / 4) * 4,
    binLength = Math.ceil(json.buffers[0].byteLength / 4) * 4,
    glb = new Uint8Array(28 + textLength + binLength),
    head = new DataView(glb.buffer);
  [MAGIC, 2, glb.length, textLength, JSON_CHUNK].forEach((v, i) => head.setUint32(i * 4, v, true));
  glb.fill(32, 20, 20 + textLength);
  glb.set(text, 20);
  head.setUint32(20 + textLength, binLength, true);
  head.setUint32(24 + textLength, BIN_CHUNK, true);
  let at = 4 + length;
  json.bufferViews.forEach(({ byteOffset = 0, byteLength }, index) => {
    const [kind, n, width, bytes, more] = packed[index],
      to = 28 + textLength + byteOffset,
      size = kind === 'raw' ? byteLength : n * bytes,
      part = all.subarray(at, at + size);
    at += size;
    if (kind === 'raw') {
      glb.set(part, to);
      return;
    }
    const values = readRows(part, n, width, bytes);
    let made;
    if (kind === 'steps') {
      made = new Float32Array(n);
      for (let i = 0; i < n; i++) made[i] = values[i] * more;
    } else if (kind === 'normals') made = unfoldNormals(values, more);
    else if (kind === 'weights') {
      made = new Float32Array(n);
      for (let i = 0; i < n; i++) made[i] = values[i] / 255;
    } else if (kind === 'bits') made = values;
    else made = TYPES[more].from(values);
    glb.set(new Uint8Array(made.buffer), to);
  });
  return glb.buffer;
}

// Downloads a packed file and unpacks it.
export async function fetchModel(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw Error('HTTP ' + answer.status);
  const open = answer.body.pipeThrough(new DecompressionStream('gzip'));
  return unpackModel(new Uint8Array(await new Response(open).arrayBuffer()));
}

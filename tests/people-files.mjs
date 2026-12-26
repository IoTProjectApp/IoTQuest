// Reads the game's people as the game does: unpacked from public/models/people/<file>.glbz.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackModel } from '../public/people/packed-model.js';

// The .glb file (an ArrayBuffer).
export const personGlb = (file) =>
  unpackModel(new Uint8Array(gunzipSync(readFileSync(`public/models/people/${file}.glbz`))));
export function personJson(file) {
  const glb = Buffer.from(personGlb(file));
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
}

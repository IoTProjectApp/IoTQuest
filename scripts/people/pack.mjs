// Packs the .glb files build.py and motions.py write into the .glbz files the game downloads
// (public/people/packed-model.js), and checks each one.
//   node scripts/people/pack.mjs <folder of .glb files> public/models/people
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packModel, unpackModel } from '../../public/people/packed-model.js';

const [from, to] = process.argv.slice(2);
if (!to) throw Error('Name the folder of .glb files and the folder to write to.');
mkdirSync(to, { recursive: true });
let before = 0,
  after = 0;
for (const file of readdirSync(from).filter(
  (f) => f.endsWith('.glb') && !/^(clip|model)-/.test(f),
)) {
  const glb = new Uint8Array(readFileSync(join(from, file))),
    small = gzipSync(packModel(glb), { level: 9 }),
    again = new Uint8Array(unpackModel(new Uint8Array(gunzipSync(small))));
  if (packModel(again).length !== packModel(glb).length)
    throw Error(file + ' did not survive packing');
  writeFileSync(join(to, file.replace(/\.glb$/, '.glbz')), small);
  before += glb.length;
  after += small.length;
  console.log(file, (glb.length / 1e6).toFixed(2), '→', (small.length / 1e6).toFixed(2), 'MB');
}
console.log('All', (before / 1e6).toFixed(1), '→', (after / 1e6).toFixed(1), 'MB');

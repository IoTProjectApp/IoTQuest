// Measures every asset the World Builder copies from the game (public/world-builder/piece-catalogue.js)
// and each city's landmark, and writes their sizes to piece-sizes.js and landmark-sizes.js beside it.
// Run it after changing the catalogue, or the objects it copies: node scripts/measure-pieces.mjs
import fs from 'node:fs';
import { LANDMARKS } from '../public/world/realm/landmarks.js';
import { Sculptor } from '../public/world/realm/sculpt.js';
import { PIECES, pieceTemplate } from '../public/world-builder/game-pieces.js';

const write = (name, about, sizes) =>
    fs.writeFileSync(
      new URL('../public/world-builder/' + name, import.meta.url),
      `${about}\nexport default {\n${Object.entries(sizes)
        .map(([id, size]) => `  ${/^[a-z]+$/.test(id) ? id : `'${id}'`}: [${size.join(', ')}],\n`)
        .join('')}};\n`,
    ),
  round = (v) => Math.round(v * 100) / 100;

// A city at a time, so that none is built twice.
const sizes = {};
for (const { id } of [...PIECES].sort((a, b) => a.from.city.localeCompare(b.from.city)))
  sizes[id] = pieceTemplate(id).size.map(round);
write(
  'piece-sizes.js',
  `// How big each of the game's pieces is ([width, height, depth] in metres), as measured by
// scripts/measure-pieces.mjs: run it again after changing piece-catalogue.js.`,
  Object.fromEntries(PIECES.map(({ id }) => [id, sizes[id]])),
);

// Each city's great building, measured from its geometry.
const landmarks = {};
for (const [city, { build, theme }] of Object.entries(LANDMARKS)) {
  const sculptor = new Sculptor(),
    reach = [0, 0, 0];
  build(sculptor, theme);
  const walk = (piece, matrix) => {
    for (const { position: p } of [piece.solid, piece.clear])
      for (let i = 0; i < p.length; i += 3) {
        const e = matrix?.elements,
          [x, y, z] = [p[i], p[i + 1], p[i + 2]],
          v = e
            ? [0, 1, 2].map((k) => e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k])
            : [x, y, z];
        reach[0] = Math.max(reach[0], Math.abs(v[0]));
        reach[1] = Math.max(reach[1], v[1]);
        reach[2] = Math.max(reach[2], Math.abs(v[2]));
      }
    for (const part of piece.parts)
      walk(part.sculptor, matrix ? matrix.clone().multiply(part.matrix) : part.matrix);
  };
  walk(sculptor, null);
  landmarks[city] = [reach[0] * 2, reach[1], reach[2] * 2].map((v) => Math.round(v));
}
write(
  'landmark-sizes.js',
  `// How big each city's great building is ([width, height, depth] in metres, about the middle of its
// base), as measured by scripts/measure-pieces.mjs.`,
  landmarks,
);
console.log(`${PIECES.length} pieces and ${Object.keys(landmarks).length} landmarks measured`);

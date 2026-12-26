import * as THREE from '../vendor/three.module.min.js';

// Hair, beards, brows and eyelashes are flat cards painted with strands. The game's own people
// have pictures of them that say which parts are clear (layHair). A model imported from elsewhere
// may not (openHair): its textures are often JPEGs,
// which cannot say which parts are clear: between the strands they are simply black, so the cards
// would be drawn as solid pieces (heavy black lashes, hair in chunks). This finds the clear parts
// again when a model loads: the black ones, with whatever is bright enough to be a strand kept.

const HAIRY = /hair|lash|beard|brow/i;
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// How solid each pixel of an RGBA picture (width × height, black where clear) should be: changes
// its alpha, and its colour where it was darkened towards the black round it. In place.
export function strandsOf(data, width, height) {
  const n = width * height,
    bright = new Uint8Array(n),
    counts = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    bright[i] = v;
    if (v > 6) counts[v]++;
  }
  const lit = counts.reduce((a, b) => a + b, 0);
  // Nothing painted, or no black at all: not strands on a clear card.
  if (lit < n * 0.02 || lit > n * 0.97) return false;
  let high = 255,
    seen = 0;
  while (high > 7 && (seen += counts[high]) < lit * 0.1) high--;
  const mean = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < n; i++)
    if (bright[i] > high * 0.5) {
      for (let k = 0; k < 3; k++) mean[k] += data[i * 4 + k];
      total++;
    }
  for (let k = 0; k < 3; k++) mean[k] /= total || 1;
  for (let i = 0; i < n; i++) {
    const a = smooth(0.05, 0.24, bright[i] / high),
      lift = 1 / Math.max(0.5, a);
    for (let k = 0; k < 3; k++)
      // Clear parts take the hair's own colour, so that no dark edge shows from far off.
      data[i * 4 + k] = a < 0.04 ? mean[k] : Math.min(255, data[i * 4 + k] * lift);
    data[i * 4 + 3] = Math.round(a * 255);
  }
  return true;
}

const done = new WeakMap();
function clearCards(map) {
  if (done.has(map)) return done.get(map);
  const { image } = map;
  let made = null;
  if (image?.width) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const c = canvas.getContext('2d', { willReadFrequently: true });
    c.drawImage(image, 0, 0);
    const picture = c.getImageData(0, 0, canvas.width, canvas.height);
    if (strandsOf(picture.data, canvas.width, canvas.height)) {
      c.putImageData(picture, 0, 0);
      // The same picture otherwise, laid on the cards the same way.
      made = map.clone();
      made.source = new THREE.Source(canvas);
      made.format = THREE.RGBAFormat;
      made.anisotropy = 4;
      made.needsUpdate = true;
    }
  }
  done.set(map, made);
  return made;
}
// Hair whose pictures have their own clear parts: strands fade out at their ends, and still hide
// what is behind them where they are solid.
export function layHair(scene) {
  scene.traverse((o) => {
    if (!o.isMesh || !HAIRY.test(o.name)) return;
    const fine = /lash|brow/i.test(o.name);
    for (const m of [].concat(o.material)) {
      m.transparent = true;
      m.depthWrite = !fine;
      m.alphaTest = fine ? 0.05 : 0.12;
      // Both sides in one go: a card's back is as good as its front.
      m.side = THREE.DoubleSide;
      m.forceSinglePass = true;
      if (m.map) m.map.anisotropy = 4;
    }
    // Over the face, whichever is drawn first.
    o.renderOrder = fine ? 1 : 2;
  });
}
// Gives a loaded model's hair and lashes their clear parts back.
export function openHair(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m.transparent || !m.map || !HAIRY.test(m.name + ' ' + o.name)) continue;
      const map = clearCards(m.map);
      if (!map) continue;
      const lashes = /lash/i.test(m.name + ' ' + o.name);
      m.map.dispose();
      m.map = map;
      // Cut out, not blended: strands hide each other whichever is drawn first, and their edges
      // are smoothed with the rest of the picture's.
      m.transparent = false;
      m.depthWrite = true;
      m.alphaTest = lashes ? 0.5 : 0.3;
      m.alphaToCoverage = true;
      // Those edges are part clear only while they are worked out: the picture itself stays solid,
      // or the page behind it would show through as bright specks.
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.ZeroFactor;
      m.blendSrcAlpha = THREE.ZeroFactor;
      m.blendDstAlpha = THREE.OneFactor;
      m.side = THREE.DoubleSide;
      m.roughness = lashes ? 0.9 : 0.72;
    }
  });
}

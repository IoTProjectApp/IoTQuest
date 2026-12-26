// The town as the small map in the corner of the 3D view shows it once the technician is away from
// home: streets, buildings and greens as one drawing, slid along under the dot that marks them.
import { linePieces, ROAD_SIZES } from '../world/street-network.js';
import { bridgeX, COURT, RIM } from '../world/landmark-places.js';

// Pixels to a metre.
export const MAP_SCALE = 0.62;
const GREEN = /^(park|playground|playground2|football|outdoorgym|zoo|basketball)$/;

// The part of the world drawn: { x, z, w, h } in metres.
const extent = (model) => {
  const { origin, sim } = model.community,
    b = sim.map.viewBounds,
    north = model.landmark ? COURT.topZ - 6 : origin.z + b.z;
  return { x: origin.x + b.x, z: north, w: b.w, h: origin.z + b.z + b.h - north };
};

export function townMap(model) {
  const { origin, sim } = model.community,
    { x, z, w, h } = extent(model),
    n = (v) => Math.round(v * 10) / 10,
    rect = (kind, cx, cz, rw, rd) =>
      `<rect class="${kind}" x="${n(cx - rw / 2)}" y="${n(cz - rd / 2)}" width="${n(rw)}" height="${n(rd)}"/>`,
    parts = [];
  for (const segment of sim.map.segments) {
    const wide = ROAD_SIZES[segment.lanes || 1].asphalt;
    for (const { x, z, dir, length } of linePieces(segment.line || segment))
      parts.push(
        `<rect class="mini-road" x="${n(-length / 2 - 1)}" y="${-wide / 2}" width="${n(length + 2)}" height="${wide}" ` +
          `transform="translate(${n(x + origin.x)} ${n(z + origin.z)}) rotate(${n((Math.atan2(dir[1], dir[0]) * 180) / Math.PI)})"/>`,
      );
  }
  if (model.landmark) {
    const X = bridgeX(model.farm);
    parts.push(rect('mini-road', X, (RIM + COURT.z) / 2 + 12, 9, RIM - COURT.z + 26));
    parts.push(rect('mini-place', X, COURT.z, COURT.half[0] * 2, COURT.half[1] * 2));
  }
  for (const b of sim.map.buildings) {
    if (b.type === 'roads') continue;
    const kind = b.type === 'home' ? 'mini-home' : GREEN.test(b.type) ? 'mini-green' : 'mini-place';
    parts.push(rect(kind, b.x + origin.x, b.z + origin.z, b.w, b.d));
  }
  return (
    `<svg width="${n(w * MAP_SCALE)}" height="${n(h * MAP_SCALE)}" viewBox="${n(x)} ${n(z)} ${n(w)} ${n(h)}" aria-hidden="true">` +
    parts.join('') +
    '<g class="mini-work"></g></svg>'
  );
}
// The work areas on that drawing: [{ x, z, progress }].
export const workMarks = (sites) =>
  sites
    .map(
      ({ x, z, progress }) =>
        `<circle class="mini-site ${progress}" cx="${x.toFixed(1)}" cy="${z.toFixed(1)}" r="4"/>`,
    )
    .join('');

// How far the drawing is slid for a point of the world to lie at its box's top left corner, in pixels.
export function mapOffset(model, x, z) {
  const area = extent(model);
  return [(area.x - x) * MAP_SCALE, (area.z - z) * MAP_SCALE];
}

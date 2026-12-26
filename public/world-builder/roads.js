// The roads, paths, driveways and bridges of a World Builder world: laid over the land as the
// game's streets are (paving below, asphalt over it, so that crossings join cleanly), and how high
// whoever goes along them stands. Free of the DOM.
import { turnRotation } from '../world/world-layout.js';
import { landHeightAt, terrainHeightAt } from './terrain.js';
import { insideShore, waterLevel } from './waters.js';

const WIDTHS = { footpath: 2.2, driveway: 4.2 };
const widthOf = (road) => Number(road.width) || WIDTHS[road.kind] || 8;
// How far each layer's top is above the ground.
const TOPS = { paving: 0.03, path: 0.04, drive: 0.045, asphalt: 0.05, paint: 0.058 };
// The paving on either side of the asphalt.
const VERGE = 0.7;

// The points of a road's centre line: with a bend, a curve of short pieces between two points.
export function sampleRoadPoints(points, curvature = 0) {
  if (!Array.isArray(points) || points.length < 2) return points || [];
  if (!curvature || points.length > 2) return points;
  const [a, b] = points,
    mx = (a.x + b.x) / 2 - (b.z - a.z) * curvature * 0.25,
    mz = (a.z + b.z) / 2 + (b.x - a.x) * curvature * 0.25;
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * mx + t * t * b.x,
      z: u * u * a.z + 2 * u * t * mz + t * t * b.z,
    };
  });
}
const lineOf = (road) => sampleRoadPoints(road.points, Number(road.curvature) || 0);
export const lengthOf = (pts) =>
  pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);
// The nearest place on a line to (x, z): how far along the line it is, and how far off it.
export function nearestOn(pts, x, z) {
  let along = 0,
    best = { off: Infinity, along: 0 };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      dx = pts[i].x - a.x,
      dz = pts[i].z - a.z,
      long = Math.hypot(dx, dz) || 1e-6,
      t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / long ** 2)),
      off = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (off < best.off) best = { off, along: along + long * t };
    along += long;
  }
  return best;
}
// The place so far along a line, and which way the line goes there.
export function placeOn(pts, along) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      long = Math.hypot(b.x - a.x, b.z - a.z);
    if (along <= long || i === pts.length - 1) {
      const t = Math.min(1, along / (long || 1));
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dx: (b.x - a.x) / (long || 1),
        dz: (b.z - a.z) / (long || 1),
      };
    }
    along -= long;
  }
}

// How high the water stands at a place, or far below when there is none.
function waterAt(terrain, x, z) {
  let y = terrain?.waterLevel > -1.5 ? terrain.waterLevel : -99;
  for (const w of terrain?.waters || [])
    if (insideShore(w, x, z) > 0)
      y = Math.max(
        y,
        waterLevel(w, (a, b) => landHeightAt(terrain, a, b)),
      );
  return y;
}
// How high a road's bed lies, so far along it. On the ground it is the highest across its width, so
// that no grass comes through, and it crosses water on a causeway; a bridge arches from bank to bank, clear of the ground and the water.
function bedOf(road, terrain, pts = lineOf(road)) {
  const long = lengthOf(pts),
    half = widthOf(road) / 2;
  const across = (along) => {
    const { x, z, dx, dz } = placeOn(pts, along);
    return [-half, 0, half].map((v) => {
      const [px, pz] = [x + dz * v, z - dx * v];
      return Math.max(terrainHeightAt(terrain, px, pz), waterAt(terrain, px, pz) + 0.2);
    });
  };
  if (road.kind !== 'bridge') return (along) => Math.max(...across(along));
  const from = Math.max(...across(0)),
    to = Math.max(...across(long)),
    level = (t) => from + (to - from) * t;
  let rise = Math.min(1.6, long / 16);
  for (let i = 2; i <= 18; i++) {
    const t = i / 20;
    rise = Math.max(rise, (Math.max(...across(long * t)) + 0.6 - level(t)) / Math.sin(Math.PI * t));
  }
  return (along) => level(along / long) + rise * Math.sin((Math.PI * along) / long);
}

// Where whoever walks or drives stands: on the ground, on a road's surface or on a bridge.
export function standingHeight(w, x, z) {
  let y = terrainHeightAt(w.terrain, x, z);
  for (const road of w.roads || []) {
    const half = widthOf(road) / 2 + (road.kind === 'road' ? VERGE : 0),
      // Too far off to be on it, whatever its bend.
      [a, b] = [road.points?.[0], road.points?.at(-1)];
    if (!a || a === b) continue;
    const pts = lineOf(road),
      { off, along } = nearestOn(pts, x, z);
    if (off > half) continue;
    y = Math.max(
      y,
      bedOf(road, w.terrain, pts)(along) + (road.kind === 'footpath' ? TOPS.path : TOPS.asphalt),
    );
  }
  return y;
}

// Where a road is cut into straight pieces: only as many as the land under it asks for.
function stationsOf(pts, bed, { step, within = 0.03 }) {
  const stations = [];
  let start = 0;
  const cut = (from, to) => {
    const y0 = bed(from),
      y1 = bed(to),
      long = to - from,
      checks = Math.max(2, Math.ceil(long / 1.5));
    if (long > 1.2)
      for (let i = 1; i < checks; i++) {
        const t = i / checks,
          line = y0 + (y1 - y0) * t,
          y = bed(from + long * t);
        if (long > step || y > line + within || y < line - 0.25) {
          cut(from, from + long / 2);
          cut(from + long / 2, to);
          return;
        }
      }
    stations.push({ from, to, y0, y1 });
  };
  for (let i = 1; i < pts.length; i++) {
    const long = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (long > 0.05) cut(start, start + long);
    start += long;
  }
  return stations;
}

// Builds every road into a model.
export function buildRoadMeshes(model, roads = [], terrain = null) {
  const lines = new Map(roads.map((r) => [r, lineOf(r)]));
  for (const road of roads) {
    const pts = lines.get(road);
    if (pts.length < 2 || lengthOf(pts) < 0.05) continue;
    const { kind } = road,
      width = widthOf(road),
      bridge = kind === 'bridge',
      long = lengthOf(pts),
      bed = bedOf(road, terrain, pts),
      stations = stationsOf(pts, bed, { step: bridge ? 3 : 64 }),
      tag = { wbRoadId: road.id, rounded: false };
    // Something lying along the road from one place to another, `over` the bed at its top.
    const lay = (from, to, y0, y1, { wide, over, thick, side = 0, more = 0 }, color, extra) => {
      const a = placeOn(pts, from + 1e-4),
        b = placeOn(pts, to - 1e-4),
        [ax, az, bx, bz] = [
          a.x + a.dz * side,
          a.z - a.dx * side,
          b.x + b.dz * side,
          b.z - b.dx * side,
        ],
        flat = Math.hypot(bx - ax, bz - az),
        pitch = -Math.atan2(y1 - y0, flat);
      return model.mesh(
        'box',
        [(ax + bx) / 2, (y0 + y1) / 2 + over - thick / 2, (az + bz) / 2],
        [wide, thick, Math.hypot(flat, y1 - y0) + more],
        color,
        {
          rotation: turnRotation([pitch, 0, 0], Math.atan2(bx - ax, bz - az)),
          roughness: 0.9,
          ...tag,
          ...extra,
        },
      );
    };
    // How deep it has to go to reach the ground everywhere under a piece of it.
    const deepUnder = (s) => {
      if (bridge) return 0.38;
      let low = Infinity;
      for (const along of [s.from, (s.from + s.to) / 2, s.to]) {
        const { x, z, dx, dz } = placeOn(pts, along);
        for (const v of [-width / 2, 0, width / 2])
          low = Math.min(low, terrainHeightAt(terrain, x + dz * v, z - dx * v));
      }
      return Math.min(4, Math.max(0.34, Math.max(s.y0, s.y1) - low + 0.25));
    };
    const heightAt = (along) => {
      const s = stations.find((q) => along <= q.to + 1e-6) || stations.at(-1);
      return s.y0 + (s.y1 - s.y0) * ((along - s.from) / (s.to - s.from));
    };

    // Its layers, deep enough to reach the ground on the lower side of a slope.
    const paved = bridge ? 0.5 : kind === 'road' ? VERGE : 0,
      layers =
        kind === 'footpath'
          ? [[width, TOPS.path, 0, '#cfc8b4', 'stone']]
          : kind === 'driveway'
            ? [[width, TOPS.drive, 0, '#8d918c', 'asphalt']]
            : [
                [width + paved * 2, TOPS.paving, 0, '#c8c5b5', 'stone'],
                [width, TOPS.asphalt, 0.1, '#414950', 'asphalt'],
              ];
    for (const [wide, over, layer, color, surface] of layers) {
      const thick = layer || 0.34;
      for (const s of stations)
        lay(
          s.from,
          s.to,
          s.y0,
          s.y1,
          { wide, over, thick: layer || deepUnder(s), more: 0.04 },
          color,
          { surface },
        );
      // Rounded where it turns, and where another road joins its end.
      let along = 0;
      pts.forEach((p, i) => {
        if (i) along += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const [q, r] = [pts[i - 1], pts[i + 1]],
          turns =
            q && r
              ? Math.abs((p.x - q.x) * (r.z - p.z) - (p.z - q.z) * (r.x - p.x)) >
                0.05 * Math.hypot(p.x - q.x, p.z - q.z) * Math.hypot(r.x - p.x, r.z - p.z)
              : roads.some(
                  (o) =>
                    o !== road &&
                    o.kind === kind &&
                    [o.points?.[0], o.points?.at(-1)].some(
                      (e) => e && Math.hypot(e.x - p.x, e.z - p.z) < 0.5,
                    ),
                );
        if (turns && !bridge)
          model.mesh(
            'cylinder',
            [p.x, bed(along) + over - thick / 2 - 0.001, p.z],
            [wide, thick, wide],
            color,
            { ...tag, surface, roughness: 0.9 },
          );
      });
    }
    if (kind === 'footpath' || kind === 'driveway') continue;

    // Its markings: a dash every five metres, but none across another road or a crossing.
    const crossing = road.crossing && long > 6,
      clear = ({ x, z }, room = 1) =>
        !roads.some(
          (o) =>
            o !== road &&
            o.kind !== 'footpath' &&
            o.kind !== 'driveway' &&
            nearestOn(lines.get(o), x, z).off < widthOf(o) / 2 + room,
        );
    // The crossing is half way along, or beside the junction that is there.
    let middle = long / 2;
    for (let by = 0; by < long / 2 - 3; by += 0.5) {
      const at = [long / 2 + by, long / 2 - by].find((v) => clear(placeOn(pts, v), 3));
      if (at === undefined) continue;
      middle = at;
      break;
    }
    const paint = (from, to, wide, side, color) =>
      lay(
        from,
        to,
        heightAt(from),
        heightAt(to),
        { wide, side, over: TOPS.paint, thick: 0.02 },
        color,
        { surface: 'plain' },
      );
    if (width >= 5)
      for (let at = 1; at + 2 <= long; at += 5)
        if (!(crossing && Math.abs(at + 1 - middle) < 3.4) && clear(placeOn(pts, at + 1)))
          paint(at, at + 2, 0.15, 0, '#eee7c8');
    if (crossing) {
      const stripes = Math.floor((width - 0.4) / 1);
      for (let i = 0; i < stripes; i++)
        paint(middle - 1.5, middle + 1.5, 0.5, i - (stripes - 1) / 2, '#f2efe4');
    }
    if (bridge)
      bridgeSides(model, { road, pts, long, width, stations, heightAt, terrain, lay, tag });
  }
}

// A bridge's railings, which nobody walks through, and the piers under it.
function bridgeSides(model, { pts, long, width, stations, heightAt, terrain, lay, tag }) {
  const edge = width / 2 + 0.3,
    steel = { surface: 'steel' };
  for (const side of [-edge, edge]) {
    for (const s of stations)
      for (const [over, wide] of [
        [1.08, 0.09],
        [0.62, 0.05],
      ])
        lay(s.from, s.to, s.y0, s.y1, { wide, side, over, thick: wide }, '#5d676b', steel);
    const posts = Math.max(2, Math.round(long / 1.8));
    for (let i = 0; i <= posts; i++) {
      const along = (long * i) / posts,
        { x, z, dx, dz } = placeOn(pts, along);
      model.mesh(
        'box',
        [x + dz * side, heightAt(along) + 0.55, z - dx * side],
        [0.07, 1.06, 0.07],
        '#5d676b',
        { ...tag, ...steel, rotation: [0, Math.atan2(dx, dz), 0] },
      );
    }
    for (let along = 0; along <= long; along += 0.5) {
      const { x, z, dx, dz } = placeOn(pts, along);
      model.colliders?.push({ x: x + dz * side, z: z - dx * side, w: 0.5, d: 0.5 });
    }
  }
  const piers = Math.floor(long / 9);
  for (let i = 1; i <= piers; i++) {
    const along = (long * i) / (piers + 1),
      { x, z, dx, dz } = placeOn(pts, along),
      top = heightAt(along) - 0.33,
      ground = terrainHeightAt(terrain, x, z);
    if (top - ground < 0.5) continue;
    for (const side of [-width / 3, width / 3])
      model.mesh(
        'cylinder',
        [x + dz * side, (top + ground - 0.6) / 2, z - dx * side],
        [0.62, top - ground + 0.6, 0.62],
        '#b3afa4',
        { ...tag, surface: 'stone' },
      );
  }
}

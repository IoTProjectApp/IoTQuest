// Where to look at a device from, close up: in front of it, a little to one side, from wherever
// nothing stands in between.
import { extent } from './device-mounts.js';

// How far a line from a to b gets before it goes into a box: 0–1, or 1 where it misses it.
function reaches(a, b, box) {
  let from = 0,
    to = 1;
  for (const [i, low, high] of [
    [0, box.x0, box.x1],
    [1, box.y0, box.y1],
    [2, box.z0, box.z1],
  ]) {
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-6) {
      if (a[i] < low || a[i] > high) return 1;
      continue;
    }
    const t0 = (low - a[i]) / d,
      t1 = (high - a[i]) / d;
    from = Math.max(from, Math.min(t0, t1));
    to = Math.min(to, Math.max(t0, t1));
  }
  return from < to ? from : 1;
}
const SIDES = [0.42, -0.42, 0.1, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.4, -2.4, Math.PI],
  PITCHES = [0.24, 0.45, 0.75, 1.05];
// The camera for a device at `focus`, facing `facing`: { yaw, pitch, distance }, as seen in the
// world as it is built (a mirrored home turns the other way).
export function closeUp(model, focus, facing, distance = 1.9) {
  const near = [];
  for (const m of model.objects) {
    if (m.device || m.sky || m.worldSky || m.actor || (m.opacity ?? 1) < 0.5) continue;
    if (Math.abs(m.pos[0] - focus[0]) > 30 || Math.abs(m.pos[2] - focus[2]) > 30) continue;
    const box = extent(m);
    if (
      box.x0 < focus[0] + distance &&
      box.x1 > focus[0] - distance &&
      box.z0 < focus[2] + distance &&
      box.z1 > focus[2] - distance &&
      box.y1 > focus[1] - 0.3 &&
      box.y0 < focus[1] + distance
    )
      near.push(box);
  }
  let best = null;
  for (const pitch of PITCHES)
    for (const side of SIDES) {
      const yaw = facing + side,
        way = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)],
        // From just off the device, so that what it is fixed to does not count as in the way.
        from = way.map((v, i) => focus[i] + v * 0.25),
        eye = way.map((v, i) => focus[i] + v * (distance + 0.15));
      let clear = 1;
      for (const box of near) clear = Math.min(clear, reaches(from, eye, box));
      const score =
        clear -
        Math.abs(Math.abs(side) - SIDES[0]) * 0.06 -
        (side < 0 ? 0.005 : 0) -
        (pitch - PITCHES[0]) * 0.16;
      if (!best || score > best.score) best = { yaw, pitch, clear, score };
    }
  const { yaw, pitch, clear } = best;
  return { yaw, pitch, distance: Math.max(0.9, clear === 1 ? distance : distance * clear * 0.94) };
}

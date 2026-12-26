// Which of the town's buildings have their roofs off while roofs are set to cut away: only the one
// the camera looks at and any that stand between it and the camera, so the rest of the town keeps
// its roofs. For the detailed renderer; the plainer ones take every roof off.
//
// buildings: the simulation's ({ x, z, w, d, height } about origin); eye and target: where the
// camera is and what it looks at, in the world's metres. The home's own lot is mostly garden: its
// `view` is the house itself, in the world's metres. `indoors`: a point that keeps the building
// round it open too (where the technician is). Returns the open ones.
const CLEAR = 6.5, // How far round what the camera looks at has to stay in view.
  RIDGE = 8; // How high the tallest roofs rise above their walls.
export function openBuildings(buildings, origin, eye, target, indoors = null) {
  const open = new Set(),
    dx = target[0] - eye[0],
    dz = target[2] - eye[2],
    length = Math.hypot(dx, dz) || 1;
  for (const b of buildings) {
    const { x, z, w, d, height } = b.view || { ...b, x: b.x + origin.x, z: b.z + origin.z },
      within = (px, pz, by) => Math.abs(px - x) < w / 2 + by && Math.abs(pz - z) < d / 2 + by;
    if (
      within(target[0], target[2], b.view ? 0.05 : 0.6) ||
      (indoors && within(indoors[0], indoors[2], -0.1))
    ) {
      open.add(b);
      continue;
    }
    const top = b.view ? height : (height || 3) + RIDGE;
    // The camera's own surroundings, then the way from it to the target.
    if (eye[1] < top && within(eye[0], eye[2], 2)) {
      open.add(b);
      continue;
    }
    for (let i = 1; i < 24; i++) {
      const t = i / 24;
      if (length * (1 - t) < 3) break;
      if (eye[1] + (target[1] - eye[1]) * t > top) continue;
      if (within(eye[0] + dx * t, eye[2] + dz * t, CLEAR * t * 0.5)) {
        open.add(b);
        break;
      }
    }
  }
  return open;
}

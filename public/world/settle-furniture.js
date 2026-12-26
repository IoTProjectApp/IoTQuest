// Stands the home's wall furniture against its walls. Each city sets its furniture a little
// differently, and the Map Editor moves it by hand, which leaves pieces a hand's breadth or more off
// the wall they back onto. A piece is moved straight back to the wall behind it when that is close
// enough to be the one it was meant for, unless something else stands there.
import { editGroups, snapshotGroup, transformGroup } from './world-layout.js';
import { LINES } from './house-shell.js';

// How far off its wall a piece may stand and still be put against it, and the gap that is left.
const REACH = { nightstand: 1.4, any: 1 },
  GAP = 0.03;
// Which way each piece's back is, as built: along x or z, and which side. A bed is known by where its
// headboard is, as cities turn it.
const BACKS = {
  nightstand: ['z', -1],
  sofa: ['x', -1],
  television: ['x', 1],
  'kitchen-cabinets': ['z', -1],
  refrigerator: ['z', -1],
  bathtub: ['z', -1],
  vanity: ['z', -1],
  toilet: ['z', -1],
  'laundry-machine': ['z', -1],
  'storage-shelf': ['x', 1],
  workbench: ['x', 1],
};
// What stands on or belongs with a piece, and goes with it.
const WITH = {
  nightstand: ['table-lamp'],
  'kitchen-cabinets': ['kitchen-sink', 'cooktop'],
};

// Leaves the outside walls clear of the trees that stand beside them: one whose crown would grow
// into the house is set back from it, within the garden.
const SET_BACK = 1.1,
  GARDEN = [16.2, 12.9];
export function setTreesBack(model) {
  if (!model.shell) return;
  const { annex } = model,
    houses = [[-13.2, 1.5, -11.12, -0.88]];
  if (annex) houses.push([annex.x0, annex.x1 + 0.1, annex.z0 - 0.1, annex.z1 + 0.1]);
  for (const tree of editGroups(model).values()) {
    if (!/^garden\/tree#/.test(tree.id)) continue;
    const crown = tree.parts.filter((p) => p.shape === 'foliage' || p.shape === 'sphere'),
      trunk = tree.colliders[0] || { x: tree.pivot[0], z: tree.pivot[2] },
      by = [0, 0];
    for (const [x0, x1, z0, z1] of houses)
      for (const { pos, size } of crown) {
        if (pos[1] < 1 || pos[1] - size[1] / 2 > 3.4) continue;
        const [left, right] = [pos[0] - size[0] * 0.47, pos[0] + size[0] * 0.47],
          [back, front] = [pos[2] - size[2] * 0.47, pos[2] + size[2] * 0.47];
        if (right < x0 || left > x1 || front < z0 || back > z1) continue;
        // Away from the wall its trunk stands outside of.
        if (trunk.x < x0) by[0] = Math.min(by[0], x0 - right);
        else if (trunk.x > x1) by[0] = Math.max(by[0], x1 - left);
        else if (trunk.z < z0) by[1] = Math.min(by[1], z0 - front);
        else if (trunk.z > z1) by[1] = Math.max(by[1], z1 - back);
      }
    const [dx, dz] = by.map((v, i) => {
      const at = i ? trunk.z : trunk.x,
        to = Math.min(
          GARDEN[i],
          Math.max(-GARDEN[i], at + Math.min(SET_BACK, Math.max(-SET_BACK, v))),
        );
      return v ? to - at : 0;
    });
    if (!dx && !dz) continue;
    for (const part of tree.parts) {
      part.pos[0] += dx;
      part.pos[2] += dz;
    }
    for (const c of tree.colliders) {
      c.x += dx;
      c.z += dz;
    }
    for (const item of model.windObjects || [])
      if (tree.parts.includes(item.mesh)) item.base = [...item.mesh.pos];
  }
}
export function settleFurniture(model) {
  if (!model.shell || !model.objects.some((o) => o.prop === 'bed')) return;
  const groups = editGroups(model),
    kinds = new Map();
  for (const g of groups.values()) {
    const kind = /^furniture\/([a-z-]+)#/.exec(g.id)?.[1];
    if (kind && !g.id.includes(':')) kinds.set(g, kind);
  }
  const lines = wallLines(model);
  for (const [group, kind] of kinds) {
    if (kind === 'television') faceRoom(group);
    const body = group.colliders[0] || bounds(group.parts),
      back = kind === 'bed' ? bedBack(group, body) : BACKS[kind];
    if (!body || !back) continue;
    const [axis, side] = back,
      half = (axis === 'x' ? body.w : body.d) / 2,
      edge = body[axis] + side * half,
      gap = lines
        .filter((l) => l.axis === axis && l.from < other(body, axis) && l.to > other(body, axis))
        .map((l) => side * (l.at - edge) - l.half)
        .filter((g) => g > -0.25)
        .sort((a, b) => a - b)[0];
    if (gap === undefined || gap > (REACH[kind] || REACH.any) || Math.abs(gap - GAP) < 0.015)
      continue;
    const by = side * (gap - GAP),
      moved = { ...body, [axis]: body[axis] + by },
      company = [group, ...companions(group, kind, kinds)];
    // Not into anything else that stands there.
    const others = model.colliders.filter(
      (c) =>
        !company.some((g) => g.colliders.includes(c)) &&
        c.w < 5 &&
        c.d < 5 &&
        c.w > 0.2 &&
        c.d > 0.2,
    );
    if (others.some((c) => overlap(moved, c) > overlap(body, c) + 0.02)) continue;
    const i = axis === 'x' ? 0 : 2;
    for (const g of company) {
      for (const part of g.parts) part.pos[i] += by;
      for (const c of g.colliders) c[axis] += by;
    }
  }
}
// A television is watched from the room, not from the wall it stands against.
function faceRoom(group) {
  const screen = group.parts.find((p) => p.screen === 'tv'),
    [axis, side] = BACKS.television,
    i = axis === 'x' ? 0 : 2;
  if (!screen || Math.sign(screen.pos[i] - group.pivot[i]) !== side) return;
  transformGroup(group, snapshotGroup(group), { pos: group.pivot, turn: Math.PI });
}
const other = (c, axis) => (axis === 'x' ? c.z : c.x);
// How much floor two footprints share.
const overlap = (a, b) =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.d + b.d) / 2 - Math.abs(a.z - b.z));
// The house's walls, as lines to stand against: { axis, at, from, to, half }.
function wallLines(model) {
  const list = [];
  for (const w of [...model.shell.walls, ...(model.extraWalls || [])]) {
    const spec = w.built || w,
      line = LINES[w.line];
    if (!w.parts.length || !w.parts.every((p) => model.objects.includes(p))) continue;
    list.push({
      // A wall along x is stood against in z.
      axis: w.axis ? (w.axis === 'x' ? 'z' : 'x') : line[0],
      at: spec.at ?? line[1],
      from: spec.from ?? LINES[w.fromLine][1],
      to: spec.to ?? LINES[w.toLine][1],
      half: 0.09,
    });
  }
  return list;
}
function bounds(parts) {
  const reach = (i, side) =>
    Math[side > 0 ? 'max' : 'min'](
      ...parts.map((p) => {
        const turned = Math.abs(Math.sin(p.rotation?.[1] || 0)) > 0.7 ? 2 - i : i;
        return p.pos[i] + (side * p.size[turned]) / 2;
      }),
    );
  const [x0, x1, z0, z1] = [reach(0, -1), reach(0, 1), reach(2, -1), reach(2, 1)];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}
// The headboard is the tall thin pair of cushions at one end of the bed.
function bedBack(group, body) {
  const heads = group.parts.filter((p) => p.size[1] > 0.7);
  if (!heads.length) return null;
  const x = heads.reduce((sum, p) => sum + p.pos[0], 0) / heads.length - body.x,
    z = heads.reduce((sum, p) => sum + p.pos[2], 0) / heads.length - body.z;
  return Math.abs(x) > Math.abs(z) ? ['x', Math.sign(x)] : ['z', Math.sign(z)];
}
// The pieces that stand on this one.
function companions(group, kind, kinds) {
  return [...kinds]
    .filter(
      ([g, k]) =>
        WITH[kind]?.includes(k) &&
        Math.hypot(g.pivot[0] - group.pivot[0], g.pivot[2] - group.pivot[2]) < 2.2,
    )
    .map(([g]) => g);
}

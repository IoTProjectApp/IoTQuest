// The doors of the town's buildings: glass ones that slide aside, sliding steel doors on the works,
// paper screens on the dojo and front doors on the homes. They open for whoever comes near.
import { toWorld } from './world-math.js';

const SWING = 1.55, // how far a front door turns, in radians,
  PACE = 1.4, // how much of the way a door goes in a second,
  FLOOR = 0.2; // and the height of the floors here.
// How each kind of door is made. `add(u, y, n, w, h, d, colour, extra)` puts a piece on a leaf: u
// from the leaf's middle towards the middle of the doorway, n out from the wall.
const KINDS = {
  glass(add, w, h, { frame = '#46535a' }) {
    add(0, h / 2, 0, w - 0.04, h - 0.04, 0.03, '#a9cdd6', { opacity: 0.38, surface: 'glass' });
    for (const side of [-1, 1]) add(side * (w / 2 - 0.035), h / 2, 0, 0.07, h, 0.06, frame);
    for (const [y, high] of [
      [0.09, 0.18],
      [h - 0.05, 0.1],
    ])
      add(0, y, 0, w, high, 0.055, frame);
    add(w / 2 - 0.14, h * 0.45, 0, 0.035, 0.7, 0.15, '#c5ccca', { surface: 'steel' });
  },
  steel(add, w, h, { color = '#7d8b8e' }) {
    add(0, h / 2, 0, w, h, 0.07, color, { surface: 'steel' });
    for (const at of [0.2, 0.4, 0.6, 0.8])
      add(0, h * at, 0, w - 0.1, 0.09, 0.11, shade(color, 0.86), { surface: 'steel' });
    add(w / 2 - 0.05, h / 2, 0, 0.1, h, 0.12, '#d9a441', { surface: 'plain' });
    add(w / 2 - 0.25, h * 0.45, 0, 0.05, 0.45, 0.17, '#3b4649', { surface: 'steel' });
  },
  paper(add, w, h, { frame = '#6d4f38' }) {
    add(0, h / 2, 0, w - 0.06, h - 0.06, 0.03, '#f2ead6', { surface: 'plain' });
    for (const side of [-1, 1])
      add(side * (w / 2 - 0.04), h / 2, 0, 0.08, h, 0.07, frame, { surface: 'timber' });
    for (const [y, high] of [
      [0.2, 0.4],
      [h - 0.05, 0.1],
    ])
      add(0, y, 0, w, high, 0.065, frame, { surface: 'timber' });
    for (const u of [-w / 6, w / 6])
      add(u, h / 2 + 0.15, 0, 0.03, h - 0.5, 0.05, frame, { surface: 'timber' });
    for (const at of [0.35, 0.53, 0.71, 0.87])
      add(0, h * at, 0, w - 0.1, 0.03, 0.05, frame, { surface: 'timber' });
  },
  front(add, w, h, { color }) {
    add(0, h / 2, 0, w - 0.01, h, 0.055, color, { surface: 'timber' });
    for (const [at, high] of [
      [0.27, 0.36],
      [0.7, 0.42],
    ])
      for (const face of [-1, 1])
        add(0, h * at, face * 0.034, w - 0.24, h * high, 0.02, shade(color, 1.14), {
          surface: 'timber',
        });
    add(w / 2 - 0.1, h * 0.47, 0.06, 0.035, 0.2, 0.06, '#c9b071', { roughness: 0.3 });
  },
};
function shade(hex, by) {
  const part = (i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by));
  return '#' + [1, 3, 5].map((i) => part(i).toString(16).padStart(2, '0')).join('');
}

// Every doorway of the town, where it is: the middle of the gap in the wall, which way it faces, how
// wide it is, and how high the door (`high`) and the gap (`to`) are.
export function townDoorways(buildings, { japan = false, desert = false } = {}) {
  const list = [];
  let homes = 0;
  for (const b of buildings) {
    const south = { id: b.type, x: b.x, z: b.z + b.d / 2, face: 'south' },
      west = { id: b.type, x: b.x - b.w / 2, z: b.z, face: 'west' };
    if (b.type === 'shop')
      list.push({ ...south, width: 4, high: 2.3, to: 2.4, kind: 'glass', output: 2 });
    else if (b.type === 'office')
      list.push({ ...south, width: 4, high: 2.3, to: 2.4, kind: 'glass' });
    else if (b.type === 'warehouse' || b.type === 'factory')
      list.push({
        ...south,
        width: 4,
        high: 2.3,
        to: 2.4,
        kind: 'steel',
        color: b.type === 'factory' ? '#6c8a92' : '#8a8f86',
      });
    else if (b.residential) {
      const colors = japan
        ? ['#6b4f3a']
        : desert
          ? ['#2f7770', '#7a4f33']
          : ['#3f6470', '#8a4b3c', '#4f6b52'];
      list.push({
        ...south,
        width: 2,
        high: 2.4,
        to: 2.5,
        kind: japan ? 'paper' : 'front',
        swing: !japan,
        color: colors[homes++ % colors.length],
      });
    } else if (b.civic)
      list.push({
        ...west,
        width: 2.4,
        high: 2.3,
        to: 2.8,
        kind: b.type === 'fire' ? 'steel' : 'glass',
        color: '#a8483c',
      });
    else if (b.type === 'gym')
      list.push({ ...west, width: 2.4, high: 2.3, to: 3.4, kind: 'glass', wall: '#809b9e' });
    else if (b.type === 'dojo')
      list.push({ ...west, width: 3.2, high: 2.3, to: 3.4, kind: 'paper', wall: '#d5d4be' });
    else if (b.type === 'postoffice')
      list.push({
        ...south,
        z: b.z + 4,
        width: 3,
        high: 2.4,
        to: 2.8,
        kind: 'glass',
        frame: '#a5262c',
      });
  }
  return list;
}

// Hangs the doors. Returns the entrances to give to updateTownDoors: { id, output, swing, leaves,
// open }, a leaf being its pieces, the first of them the door itself.
export function buildTownDoors({ sim, box, look }) {
  return townDoorways(sim.map.buildings, look).map((way) => {
    const { x, z, face, width, high, to, kind, wall } = way,
      south = face === 'south',
      put = (u, y, n, w, h, d, color, extra) =>
        box(
          south ? x + u : x - n,
          FLOOR + y,
          south ? z + n : z + u,
          south ? w : d,
          h,
          south ? d : w,
          color,
          { rounded: false, architectureMesh: true, editGroup: 'town/' + way.id, ...extra },
        );
    // Over the door: a rail and, where the gap is higher, glass or wall up to the top of it.
    const rail = way.frame || (kind === 'paper' || kind === 'front' ? '#6d4f38' : '#46535a');
    put(0, high + 0.05, 0, width, 0.1, 0.2, rail);
    const above = to - high - 0.1;
    if (above > 0.05)
      if (wall)
        put(0, to - above / 2, 0, width, above, 0.18, wall, {
          surface: 'plaster',
          roughness: 0.75,
        });
      else
        put(0, to - above / 2, 0, width, above, 0.04, '#a9cdd6', {
          opacity: 0.45,
          surface: 'glass',
        });
    const leafWidth = width / 2 - 0.01,
      leaves = [-1, 1].map((side) => {
        const parts = [];
        KINDS[kind](
          (u, y, n, ...rest) => parts.push(put(side * (width / 4 - u), y + 0.01, n, ...rest)),
          leafWidth,
          high - 0.02,
          way,
        );
        // Along the wall, from the middle of the doorway to where the leaf goes or hangs.
        return { parts, away: south ? [side, 0] : [0, side], side: south ? side : -side };
      });
    return {
      id: way.id,
      output: way.output,
      swing: !!way.swing,
      width: leafWidth,
      solid: way.output !== undefined,
      leaves,
      open: 0,
    };
  });
}

const smooth = (v) => v * v * (3 - 2 * v);
// Which way a leaf's own direction points now: its building may have been turned in the Map Editor.
function towards([x, z], turn) {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return [x * c + z * s, z * c - x * s];
}
// Moves the leaves on from how far open they are to how far they should be.
export function moveDoors(entrance, open) {
  const from = smooth(entrance.open),
    to = smooth(open);
  entrance.open = open;
  if (from === to) return;
  for (const { parts, away, side } of entrance.leaves) {
    const turn = parts[0].rotation?.[1] || 0,
      [dx, dz] = towards(away, turn);
    if (!entrance.swing) {
      const step = (to - from) * (entrance.width - 0.05);
      for (const { pos } of parts) {
        pos[0] += dx * step;
        pos[2] += dz * step;
      }
      continue;
    }
    // Round its hinges, into the building.
    const angle = (to - from) * SWING * side,
      hinge = [
        parts[0].pos[0] + (dx * entrance.width) / 2,
        parts[0].pos[2] + (dz * entrance.width) / 2,
      ];
    for (const part of parts) {
      const [x, z] = towards([part.pos[0] - hinge[0], part.pos[2] - hinge[1]], angle),
        [pitch = 0, yaw = 0, roll = 0] = part.rotation || [];
      part.pos[0] = hinge[0] + x;
      part.pos[2] = hinge[1] + z;
      part.rotation = [pitch, yaw + angle, roll];
    }
  }
}
// The middle of a doorway: between its leaves, however far open.
export const doorway = ({ leaves }) =>
  [0, 2].map((k) => leaves.reduce((sum, l) => sum + l.parts[0].pos[k], 0) / leaves.length);

// Opens the doors for the technician and for the people about, and shuts them behind. The shop's
// follow the program that drives them (the automatic door quest); without one they open by
// themselves too, and whoever walks right up to them can always get through.
export function updateTownDoors(
  entrances,
  { player, people = [], outputs = {}, seconds, reduced },
) {
  const technician = player && toWorld(player);
  for (const entrance of entrances) {
    const [x, z] = (entrance.at ??= doorway(entrance)),
      away = technician ? Math.hypot(technician[0] - x, technician[2] - z) : Infinity,
      driven = entrance.output !== undefined && entrance.output in outputs,
      open = driven
        ? outputs[entrance.output] || away < 1.4
        : away < (entrance.swing ? 2.2 : 3.2) ||
          people.some((p) => Math.abs(p[0] - x) < 2.2 && Math.abs(p[1] - z) < 2.2),
      most = reduced ? 1 : seconds * PACE;
    moveDoors(
      entrance,
      Math.min(
        1,
        Math.max(0, entrance.open + Math.max(-most, Math.min(most, +!!open - entrance.open))),
      ),
    );
  }
}

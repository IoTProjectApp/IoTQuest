// The controller board in its box, and a cable from every device to it, as the student has wired
// them: a wire that is not connected hangs loose with a red light on it, and one on a wrong or a
// shared pin is marked at the board. While the program runs, a spark goes along each cable, from a
// sensor to the board and from the board to whatever it drives.
import { extent } from './device-mounts.js';
import { glow, Kit, PLASTIC, RUBBER, STEEL } from './device-kit.js';
import { collides } from './world-math.js';

const RED = '#d8402f',
  BLACK = '#16181a',
  LOOSE = '#ff4b33',
  SHEATH = '#33383c',
  TERMINAL = '#3f8f58';
export const SIGNAL_COLOURS = { analog: '#3f8fe0', digital: '#f2c230', output: '#5fd38a' };
export const signalKind = (d) => (d.output ? 'output' : d.analog ? 'analog' : 'digital');
// Each board's header as it is printed on it, top to bottom, on the left and on the right.
export const HEADERS = {
  ESP32: [
    ['3V3', 'EN', 36, 39, 34, 35, 32, 33, 25, 26, 27, 14, 12, 'GND', 13, 9, 10, 11, '5V'],
    ['GND', 23, 22, 1, 3, 21, 'GND', 19, 18, 5, 17, 16, 4, 0, 2, 15, 8, 7, 6],
  ],
  PICO: [
    [0, 1, 'GND', 2, 3, 4, 5, 'GND', 6, 7, 8, 9, 'GND', 10, 11, 12, 13, 'GND', 14, 15],
    [
      'VBUS',
      'VSYS',
      'GND',
      'EN',
      '3V3',
      'REF',
      28,
      'GND',
      27,
      26,
      'RUN',
      22,
      'GND',
      21,
      20,
      19,
      18,
      'GND',
      17,
      16,
    ],
  ],
};
const headerOf = (board) => HEADERS[board === 'ESP32' ? 'ESP32' : 'PICO'];
// Where a pin is on its board: [side (0 left, 1 right), place from the top], or null.
export function pinPlace(board, pin) {
  const header = headerOf(board);
  for (const side of [0, 1]) {
    const at = header[side].indexOf(pin);
    if (at >= 0) return [side, at];
  }
  return null;
}
const PITCH = 0.0185,
  TOP = 0.07 + 0.171, // The highest pin, in the box.
  EDGE = 0.07; // How far the pins are from the middle of the board.

function drawBoard(kit, board) {
  const esp = board === 'ESP32',
    header = headerOf(board),
    y = 0.07;
  kit.box(0, y, 0.044, 0.172, 0.385, 0.012, esp ? '#15191c' : '#1f6b45', {
    rounded: false,
    ...PLASTIC,
  });
  for (const side of [0, 1])
    header[side].forEach((name, i) =>
      kit.box(
        (side ? 1 : -1) * EDGE * kit.hand,
        TOP - i * PITCH,
        0.053,
        0.011,
        0.011,
        0.012,
        '#d8a441',
        { rounded: false, ...STEEL },
      ),
    );
  if (esp) {
    // The radio module under its metal lid, with the aerial's track above it.
    kit.box(0, y + 0.08, 0.057, 0.1, 0.13, 0.016, '#c9ced1', { rounded: false, ...STEEL });
    for (let i = 0; i < 4; i++)
      kit.box(0, y + 0.153 + i * 0.008, 0.051, 0.09, 0.003, 0.003, '#d8a441', { rounded: false });
    kit.box(0, y - 0.055, 0.055, 0.036, 0.036, 0.01, '#050606', { rounded: false });
    for (const x of [-0.035, 0.035])
      kit.box(x, y - 0.14, 0.055, 0.024, 0.02, 0.012, SHEATH, { rounded: false });
    kit.box(0, y - 0.18, 0.058, 0.05, 0.036, 0.018, '#c9ced1', { rounded: false, ...STEEL });
  } else {
    kit.box(0, y - 0.01, 0.055, 0.052, 0.052, 0.01, '#050606', { rounded: false });
    kit.box(0.018, y + 0.095, 0.056, 0.03, 0.022, 0.012, '#e9e8e2', { rounded: false });
    kit.box(0, y + 0.18, 0.058, 0.05, 0.036, 0.018, '#c9ced1', { rounded: false, ...STEEL });
    if (/W/.test(board))
      kit.box(0, y - 0.1, 0.057, 0.07, 0.055, 0.014, '#c9ced1', { rounded: false, ...STEEL });
  }
  return {
    power: kit.ball(-0.035 * kit.hand, y - 0.095, 0.056, 0.007, '#59646a', { emission: 0 }),
    busy: kit.ball(0.035 * kit.hand, y - 0.095, 0.056, 0.007, '#59646a', { emission: 0 }),
  };
}
// The level places a cable passes on its way over the floor from a to b ([x, z] each): along one
// axis and then the other, whichever way meets less, up and down with the floor.
function overFloor(a, b, floorAt, colliders) {
  const legs = (first) => (first ? [a, [b[0], a[1]], b] : [a, [a[0], b[1]], b]),
    met = (route) => {
      let hits = 0;
      for (let i = 1; i < route.length; i++) {
        const [p, q] = [route[i - 1], route[i]],
          long = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let d = 0.2; d < long; d += 0.2)
          if (
            collides(
              p[0] + ((q[0] - p[0]) * d) / long,
              p[1] + ((q[1] - p[1]) * d) / long,
              colliders,
              0.03,
            )
          )
            hits++;
      }
      return hits;
    },
    [one, two] = [legs(true), legs(false)],
    route = met(one) <= met(two) ? one : two,
    points = [];
  let level = null;
  for (let i = 1; i < route.length; i++) {
    const [p, q] = [route[i - 1], route[i]],
      long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 0.01) continue;
    const steps = Math.max(1, Math.ceil(long / 0.15));
    for (let k = 0; k <= steps; k++) {
      const x = p[0] + ((q[0] - p[0]) * k) / steps,
        z = p[1] + ((q[1] - p[1]) * k) / steps,
        y = (floorAt(x, z) || 0) + 0.014;
      if (level === null) points.push([x, y, z]);
      else if (Math.abs(y - level) > 0.008) points.push([x, level, z], [x, y, z]);
      else if (k === steps) points.push([x, y, z]);
      level = y;
    }
  }
  return points;
}
const between = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
// Draws a cable through points of the world, leaving out steps too short to see.
function drawCable(kit, points, r, color, props) {
  const kept = [points[0]];
  for (const p of points.slice(1)) if (between(kept.at(-1), p) > 0.004) kept.push(p);
  for (let i = 1; i < kept.length; i++) {
    kit.wire(kept[i - 1], kept[i], r, color, props);
    if (i < kept.length - 1)
      kit.model.mesh('sphere', kept[i], [r * 2, r * 2, r * 2], color, { ...kit.extra, ...props });
  }
  return kept;
}
// Builds the controller and the cables. records: the devices (device-objects.js), states: their
// wireStates, mount: where the controller's box is fixed. Gives { focus, update(now) }.
export function buildWiring(model, records, states, board, mount, floorAt) {
  const record = { device: { id: 'controller', pin: null }, updates: [] },
    kit = new Kit(model, record, mount),
    loose = [],
    sparks = [],
    mark = (where, r = 0.013) =>
      loose.push(
        where.model
          ? where
          : kit.model.mesh('sphere', where, [r * 2, r * 2, r * 2], LOOSE, {
              ...kit.extra,
              emission: 1,
            }),
      );
  if (mount.kind === 'post') {
    const tall = mount.y - mount.floor;
    kit.can(0, -tall + 0.012, -0.03, 0.11, 0.024, '#5e6c73', 'y', STEEL);
    kit.can(0, -tall / 2, -0.03, 0.026, tall, '#7f8f97', 'y', STEEL);
  }
  // The box: a back plate and a rim, its lid off so that the wires can be followed.
  kit.box(0, 0, 0.016, 0.5, 0.62, 0.028, '#c4c8c8', PLASTIC);
  for (const s of [-1, 1]) {
    kit.box(s * 0.245, 0, 0.05, 0.02, 0.62, 0.075, '#aeb4b5', PLASTIC);
    kit.box(0, s * 0.305, 0.05, 0.5, 0.02, 0.075, '#aeb4b5', PLASTIC);
  }
  const lamps = drawBoard(kit, board),
    // Two rails share 3.3 V and ground out among the devices.
    rails = { power: -0.185, ground: -0.222 },
    header = headerOf(board),
    supply = { power: pinPlace(board, '3V3'), ground: null };
  supply.ground = [supply.power[0], header[supply.power[0]].lastIndexOf('GND')];
  kit.box(0, rails.power, 0.038, 0.4, 0.024, 0.018, RED, { rounded: false, ...PLASTIC });
  kit.box(0, rails.ground, 0.038, 0.4, 0.024, 0.018, BLACK, { rounded: false, ...PLASTIC });
  for (let i = 0; i < 9; i++)
    for (const y of [rails.power, rails.ground])
      kit.can(-0.18 + i * 0.045, y, 0.049, 0.007, 0.004, '#c9ced1', 'z', STEEL);
  const pinAt = ([side, i]) => [(side ? 1 : -1) * EDGE * kit.hand, TOP - i * PITCH, 0.062];
  for (const [name, color, out] of [
    ['power', RED, 0.205],
    ['ground', BLACK, 0.192],
  ]) {
    const [px, py, pz] = pinAt(supply[name]),
      x = Math.sign(px) * out;
    kit.rod([px, py, pz], [x, py, pz], 0.0045, color, RUBBER);
    kit.rod([x, py, pz], [x, rails[name], 0.05], 0.0045, color, RUBBER);
  }
  const used = [0, 0],
    down = mount.floor - mount.y + 0.014;
  records.forEach((r, i) => {
    const state = states[i],
      d = r.device,
      signal = SIGNAL_COLOURS[signalKind(d)],
      lane = (i - (records.length - 1) / 2) * Math.min(0.045, 0.4 / records.length),
      own = r.kit,
      { mount: at } = r;
    // The terminal block under (or beside) the device, and its three wires up into it.
    let block, into;
    if (['wall', 'post', 'mast'].includes(at.kind)) {
      let low = -0.1;
      for (const m of r.meshes) {
        const box = extent(m),
          side = Math.hypot(m.pos[0] - at.x, m.pos[2] - at.z);
        if (side < 0.13 && (m.opacity ?? 1) > 0.5) low = Math.min(low, box.y0 - at.y);
      }
      block = [0, low - 0.1, 0.02];
      into = [0, low + 0.01, 0.03];
    } else if (at.kind === 'floor') {
      block = [0.16, 0.024, 0.27];
      into = [0.09, 0.1, 0.09];
    } else {
      block = [0.17, 0.03, 0.05];
      into = [0.02, 0.2, 0.005];
    }
    own.box(...block, 0.115, 0.046, 0.034, TERMINAL, { rounded: false, ...PLASTIC });
    const upright = block[1] < into[1] - 0.09 || at.kind !== 'floor';
    ['power', 'signal', 'ground'].forEach((name, k) => {
      const x = (k - 1) * 0.034 * own.hand,
        color = name === 'power' ? RED : name === 'ground' ? BLACK : signal,
        from = [block[0] + x, block[1] + 0.02, block[2]],
        to = [into[0] + x * 0.7, into[1], into[2]],
        part = (f) => from.map((v, j) => v + (to[j] - v) * f),
        fitted = name === 'signal' ? state.resistor !== false : state[name];
      own.can(block[0] + x, block[1], block[2] + 0.018, 0.009, 0.004, '#c9ced1', 'z', STEEL);
      if (!fitted) {
        // Hanging loose, a little to one side.
        const end = part(0.45);
        own.rod(
          to,
          [end[0] + 0.03 * (k - 1 || 0.6), end[1], end[2] + 0.035],
          0.0055,
          color,
          RUBBER,
        );
        mark(own.world([end[0] + 0.03 * (k - 1 || 0.6), end[1], end[2] + 0.035]));
      } else {
        own.rod(from, to, 0.0055, color, RUBBER);
        if (name === 'signal' && state.resistor && upright) {
          // The resistor, with its bands.
          own.rod(part(0.28), part(0.78), 0.0115, '#d9c08c', PLASTIC);
          ['#d0342a', '#d0342a', '#7a4a24'].forEach((band, n) =>
            own.rod(part(0.38 + n * 0.12), part(0.42 + n * 0.12), 0.0122, band, { rounded: false }),
          );
        }
      }
    });
    // The cable: down to the floor, across it, and up into the box.
    const start = own.world([block[0], block[1] - 0.02, block[2]]),
      foot = kit.world([lane, down, 0.05]),
      points = [start];
    let leave = [start[0], start[2]];
    if (at.over) {
      const top = at.y + 0.09;
      points.push([start[0], top, start[2]], [at.over.x, top, at.over.z]);
      leave = [at.over.x, at.over.z];
    }
    points.push(...overFloor(leave, [foot[0], foot[2]], floorAt, model.colliders));
    points.push(kit.world([lane, -0.31, 0.05]));
    const path = drawCable(kit, points, 0.0095, SHEATH, RUBBER);
    kit.can(lane, -0.32, 0.05, 0.016, 0.03, BLACK, 'y', PLASTIC);
    // Inside the box each wire goes to its own place.
    const spread = 0.008;
    if (state.power)
      kit.rod([lane - spread, -0.3, 0.05], [lane - spread, rails.power, 0.052], 0.004, RED, RUBBER);
    if (state.ground)
      kit.rod(
        [lane + spread, -0.3, 0.05],
        [lane + spread, rails.ground, 0.052],
        0.004,
        BLACK,
        RUBBER,
      );
    const place = pinPlace(board, d.pin);
    if (place && state.signal !== 'wrong') {
      const [px, py, pz] = pinAt(place),
        x = Math.sign(px) * (0.1 + 0.011 * used[place[0]]++),
        y = -0.262 + (i % 4) * 0.008;
      const wire = [
        [lane, -0.3, 0.055],
        [lane, y, 0.066],
        [x, y, 0.066],
        [x, py, 0.066],
        [px, py, pz],
      ];
      for (let k = 1; k < wire.length; k++) kit.rod(wire[k - 1], wire[k], 0.0045, signal, RUBBER);
      if (state.signal === 'shared') mark(kit.world([px, py, pz + 0.008]), 0.011);
    } else {
      kit.rod([lane, -0.3, 0.055], [lane, -0.155, 0.085], 0.0045, signal, RUBBER);
      mark(kit.world([lane, -0.155, 0.085]), 0.011);
    }
    const lengths = [0];
    for (let k = 1; k < path.length; k++)
      lengths.push(lengths[k - 1] + between(path[k - 1], path[k]));
    sparks.push({
      r,
      state,
      path,
      lengths,
      back: !!d.output,
      mesh: model.mesh('sphere', path[0], [0.034, 0.034, 0.034], signal, {
        ...kit.extra,
        emission: 1,
        opacity: 0,
      }),
      phase: (i * 0.37) % 1,
    });
  });
  const wired = states.length && states.some((s) => s.power && s.ground);
  let clock = 0;
  return {
    record,
    mount,
    focus: [mount.x, mount.y, mount.z],
    update({ t, dt, reduced, running, isOn }) {
      const beat = reduced ? 1 : 0.55 + 0.45 * Math.sin(t * 5);
      for (const m of loose) m.emission = beat;
      glow(lamps.power, wired ? 0.9 : 0, '#e8604c', '#59646a');
      glow(lamps.busy, running && (reduced || t % 1 < 0.5) ? 0.95 : 0, '#5f9ee8', '#59646a');
      if (!reduced) clock += dt;
      for (const s of sparks) {
        const going = running && !reduced && s.state.ok && (!s.back || isOn(s.r)),
          total = s.lengths.at(-1);
        s.mesh.opacity = going ? 0.95 : 0;
        if (!going || !total) continue;
        // About two and a half metres a second, with a rest between one and the next.
        const cycle = total + 1.6,
          along = (clock * 2.5 + s.phase * cycle) % cycle;
        if (along > total) {
          s.mesh.opacity = 0;
          continue;
        }
        const d = s.back ? total - along : along;
        let k = 1;
        while (k < s.lengths.length - 1 && s.lengths[k] < d) k++;
        const f = (d - s.lengths[k - 1]) / (s.lengths[k] - s.lengths[k - 1] || 1);
        for (let axis = 0; axis < 3; axis++)
          s.mesh.pos[axis] = s.path[k - 1][axis] + (s.path[k][axis] - s.path[k - 1][axis]) * f;
      }
    },
  };
}

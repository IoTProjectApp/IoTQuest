import { breezeAt } from './living-results.js';
import { color } from './world-renderer-webgl.js';

// Small movement the detailed renderer adds round the camera: clothes tumbling in the washing
// machines, a pan steaming on the hob and a cup on the table, fans turning in the factory's
// machines, clocks telling the city's time, house plants and curtains stirring in the draught, and
// butterflies over the flower beds,
// and leaves coming down from the trees. Each hangs on something already in the world, so it moves or goes with it.
// (Screens show pictures too; the shader draws those: see SCREEN in detail-shaders.js.)

const NEAR = 42;
const WASH = ['#c9564a', '#e9e3d2', '#4b76a8', '#d8a53c', '#6d9a72'];
const TAU = Math.PI * 2;
// A number between 0 and 1 that is always the same for the same two.
const pick = (a, b) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
// Where a point beside an object ends up, given how the object is turned.
const beside = (m, x, y, z) => {
  const a = m.rotation?.[1] || 0,
    cos = Math.cos(a),
    sin = Math.sin(a);
  return [m.pos[0] + x * cos + z * sin, m.pos[1] + y, m.pos[2] - x * sin + z * cos];
};
// Hours after midnight where the technician is. Asking for a city's time is slow, so its distance
// from universal time is looked up only when another quarter of an hour begins.
const zones = { key: '', offset: 0 };
export function hoursThere(when) {
  if (!when?.date) return null;
  const time = +when.date,
    zone = when.location?.timezone,
    key = zone + Math.floor(time / 9e5);
  if (zones.key !== key) {
    zones.key = key;
    zones.offset = 0;
    if (zone) {
      const at = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(when.date);
      const part = (type) => Number(at.find((p) => p.type === type).value);
      const minutes = Math.floor(time / 6e4) % 1440;
      zones.offset = part('hour') * 60 + part('minute') - minutes;
    }
  }
  return ((((time / 6e4 + zones.offset) % 1440) + 1440) % 1440) / 60;
}
// The middle of the home.
const HOME = { x: -5.8, z: -6 };
const SOFAS = ['waiting-sofa', 'reception-seating'];
const CABINETS = ['reception-files', 'office-files', 'medicine-cabinet'];
const away = (m, eye) => Math.hypot(m.pos[0] - eye[0], m.pos[1] - eye[1], m.pos[2] - eye[2]);

export class AmbientLife {
  constructor() {
    this.drawn = [];
    this.pool = [];
  }
  // Something to draw this frame, reusing last frame's.
  add(shape, pos, size, color, extra = {}) {
    const i = this.drawn.length,
      m = (this.pool[i] ??= {});
    // Settings that depend on the object are remembered by it, so a different look is a new one.
    if (m.shape !== shape || m.color !== color || m.surface !== extra.surface)
      this.pool[i] = { shape, color, ambient: true };
    const mesh = this.pool[i];
    Object.assign(mesh, { rotation: [0, 0, 0], opacity: 1, emission: 0 }, extra, { pos, size });
    this.drawn.push(mesh);
    return mesh;
  }
  find(model) {
    this.model = model;
    this.count = model.objects.length;
    this.washers = [];
    this.hobs = [];
    this.machines = [];
    this.crowns = [];
    this.cups = [];
    this.clocks = [];
    this.plants = [];
    this.curtains = [];
    this.beds = [];
    for (const m of model.objects) {
      if (m.prop === 'laundry-machine' && m.shape === 'sphere' && m.size[1] > 0.2)
        this.washers.push(m);
      else if (m.prop === 'cooktop' && m.size[0] > 0.7) this.hobs.push(m);
      else if (m.machineScreen) this.machines.push(m);
      else if (m.shape === 'foliage' && m.size[0] > 1) this.crowns.push(m);
      else if (m.flower === 'bed') this.beds.push(m);
      else if (m.prop === 'coffee-table' && m.shape === 'bowl') this.cups.push(m);
      // Above the blackboard (its top rail), and above the noticeboard inside a front door.
      else if (m.civicDetail && m.shape === 'box' && m.size[2] > 2.2 && m.size[2] < 2.8) {
        if (m.size[1] === 0.08 && m.pos[1] > 2.7) this.clocks.push([m, 0.24, -1]);
        else if (m.size[1] === 1.1 && m.size[0] < 0.1) this.clocks.push([m, 0.82, 1]);
      }
      if (this.isSofa(m))
        for (const end of [1, -1]) {
          const long = m.size[2] > m.size[0],
            reach = Math.max(m.size[0], m.size[2]) / 2 + 0.34,
            at = long ? beside(m, -0.12, 0, end * reach) : beside(m, end * reach, 0, -0.05);
          const floor = this.floorAt(model, at);
          if (floor === null) continue;
          at[1] = floor;
          this.plants.push({ pos: at, tall: 1.25, wide: 0.95, kind: 'broad', pot: '#c9b79a' });
          break;
        }
      else if (CABINETS.includes(m.furnitureKind) && m.shape === 'box' && m.size[1] > 1.2)
        this.plants.push({
          pos: beside(m, m.size[0] * 0.18, m.size[1] / 2, 0),
          tall: 0.46,
          wide: 0.62,
          kind: 'fern',
          pot: '#a8674a',
        });
      else if (m.prop === 'kitchen-cabinets' && m.size[1] < 0.1 && m.size[2] > 0.75)
        this.plants.push({
          pos: beside(m, -m.size[0] / 2 + 0.24, m.size[1] / 2, -0.12),
          tall: 0.52,
          wide: 0.4,
          kind: 'spear',
          pot: '#e4ded0',
        });
    }
    // A pair of short curtains at each of the home's windows, but not where it has a blind.
    const blind = model.dynamic?.blinds;
    for (const m of model.windows || []) {
      const [w, h, d] = m.size;
      if (m.facadePane || h > 1 || Math.max(w, d) > 2 || m.pos[1] > 1.6) continue;
      if (blind && Math.hypot(blind.pos[0] - m.pos[0], blind.pos[2] - m.pos[2]) < 1.2) continue;
      this.curtains.push(m);
    }
  }
  isSofa(m) {
    if (m.shape !== 'box') return false;
    if (m.prop === 'sofa') return m.soft === 'cushion' && Math.max(...m.size) > 2.5;
    if (SOFAS.includes(m.furnitureKind)) return m.size[1] === 0.54;
    return !!m.communityFurnishing?.endsWith(':sofa') && m.size[1] === 0.3;
  }
  // The height of the floor there, or null when there is none or something stands on it already.
  floorAt(model, [x, , z]) {
    let floor = null;
    for (const m of model.objects) {
      if (m.actor || m.shape === 'sphere') continue;
      const turned = Math.abs(Math.sin(m.rotation?.[1] || 0)) > 0.5,
        w = turned ? m.size[2] : m.size[0],
        d = turned ? m.size[0] : m.size[2],
        dx = Math.abs(m.pos[0] - x) - w / 2,
        dz = Math.abs(m.pos[2] - z) - d / 2,
        low = m.pos[1] - m.size[1] / 2,
        high = m.pos[1] + m.size[1] / 2;
      if (high < 0.32) {
        if (dx < -0.2 && dz < -0.2 && w > 2 && d > 2) floor = Math.max(floor ?? 0, high);
      } else if (low < 1.3 && dx < 0.22 && dz < 0.22) return false;
    }
    return floor > 0.12 ? floor : null;
  }
  update(frame) {
    this.drawn = [];
    const model = frame.world;
    if (!model) return;
    if (this.model !== model || this.count !== model.objects.length) this.find(model);
    const t = frame.clock ?? frame.time ?? 0,
      { eye } = frame;
    for (const m of this.washers) if (away(m, eye) < NEAR) this.wash(m, t);
    for (const m of this.hobs) if (away(m, eye) < NEAR) this.cook(m, t);
    for (const m of this.machines) if (away(m, eye) < NEAR * 1.5) this.fan(m, t);
    for (const m of this.cups) if (away(m, eye) < NEAR / 2) this.steam(m, t);
    for (const p of this.plants) if (away(p, eye) < NEAR) this.houseplant(p);
    for (const m of this.curtains)
      if (away(m, eye) < NEAR) this.dress(m, breezeAt(frame.breezes, m.pos), t);
    if (frame.day > 0.35 && !(frame.rain > 4))
      this.beds.forEach((m, i) => away(m, eye) < NEAR * 0.7 && this.flutter(m, t, i));
    const hours = hoursThere(frame.when);
    for (const [m, up, way] of this.clocks)
      if (hours !== null && away(m, eye) < NEAR)
        this.tell(m, up, way, hours, t, frame.camera?.mirrored);
    let shedding = 0;
    for (const m of this.crowns)
      if (away(m, eye) < NEAR && shedding++ < 26) this.shed(m, t, frame.wind || 0, shedding);
  }
  wash({ pos: [x, y, z], size }, t) {
    // Lifted by the drum, then dropped: a turn one way, a rest, a turn the other.
    const spell = Math.floor(t / 9) + Math.round(x),
      turning = Math.min(1, ((t % 9) / 9) * 8, (1 - (t % 9) / 9) * 8),
      way = spell % 2 ? 1 : -1;
    for (let i = 0; i < WASH.length; i++) {
      const a = way * t * 3.4 * (turning > 0.98 ? 1 : 0.3) + (i / WASH.length) * TAU,
        r = size[0] * (0.2 + 0.09 * Math.sin(t * 5 + i * 2.1) * turning);
      this.add(
        'sphere',
        [x + Math.cos(a) * r, y + Math.sin(a) * r, z + size[2] * 0.38],
        [size[0] * 0.36, size[1] * 0.27, 0.035],
        WASH[i],
        { rotation: [0, 0, a], surface: 'fabric' },
      );
    }
    this.add('sphere', [x, y, z + size[2] * 0.62], [size[0], size[1], 0.05], '#9fc4cf', {
      surface: 'glass',
      opacity: 0.32,
    });
  }
  // Two or three butterflies to a bed: they hang about one flower, then flit across to another.
  flutter({ pos: [x, y, z], size }, t, bed) {
    for (let i = 0; i < 2 + (bed % 2); i++) {
      const n = bed * 5 + i,
        every = 4.5 + pick(n, 1) * 3,
        run = t / every + pick(n, 2) * 10,
        turn = Math.floor(run),
        k = run - turn,
        // Most of the time by a flower, the rest on the way to the next.
        go = Math.min(1, Math.max(0, (k - 0.62) / 0.38)),
        ease = go * go * (3 - 2 * go),
        spot = (which) => [
          x + (pick(n + which, 3) - 0.5) * size[0] * 0.9,
          y + 0.42 + pick(n + which, 4) * 0.16,
          z + (pick(n + which, 5) - 0.5) * size[2] * 0.9,
        ],
        a = spot(turn * 7),
        b = spot(turn * 7 + 7),
        still = go === 0 && k > 0.12 && k < 0.5,
        bob = still ? 0 : Math.sin(t * 9 + n) * 0.03,
        at = [
          a[0] + (b[0] - a[0]) * ease + (still ? 0 : Math.sin(t * 3.1 + n) * 0.05),
          a[1] + (b[1] - a[1]) * ease + Math.sin(Math.PI * go) * 0.35 + bob,
          a[2] + (b[2] - a[2]) * ease + (still ? 0 : Math.cos(t * 2.7 + n) * 0.05),
        ],
        way = Math.atan2(b[0] - a[0], b[2] - a[2]),
        // At rest the wings open and close slowly.
        lift = still ? 0.75 + 0.5 * Math.sin(t * 1.6 + n) : 0.35 + 0.95 * Math.sin(t * 24 + n * 3),
        cos = Math.cos(way),
        sin = Math.sin(way),
        colour = ['#e98a2b', '#f3ead2', '#5b8fd6', '#e8c63f'][n % 4];
      this.add('sphere', at, [0.012, 0.012, 0.07], '#2b2420', { rotation: [0, way, 0] });
      for (const side of [-1, 1])
        for (const [long, wide, along] of [
          [0.075, 0.062, 0.014],
          [0.055, 0.046, -0.026],
        ]) {
          const out = Math.cos(lift) * long * 0.5 * side;
          this.add(
            'sphere',
            [
              at[0] + out * cos + along * sin,
              at[1] + Math.sin(lift) * long * 0.5,
              at[2] - out * sin + along * cos,
            ],
            [long, 0.004, wide],
            colour,
            { rotation: [0, way, side * lift], surface: 'plain' },
          );
        }
    }
  }
  // Thin steam off a hot drink.
  steam({ pos: [x, y, z] }, t) {
    this.add('cylinder', [x, y + 0.045, z], [0.165, 0.012, 0.165], '#5b3a22', { roughness: 0.12 });
    for (let i = 0; i < 6; i++) {
      const k = (t / 3.4 + i / 6) % 1,
        s = 0.045 + k * 0.1;
      this.add(
        'sphere',
        [
          x + Math.sin(t * 0.9 + i * 1.7) * 0.035 * k,
          y + 0.07 + k * 0.34,
          z + Math.cos(t * 0.8 + i * 2.3) * 0.03 * k,
        ],
        [s, s * 1.6, s],
        '#f4f6f6',
        { opacity: 0.3 * Math.sin(Math.PI * k), surface: 'plain', finish: 'steam' },
      );
    }
  }
  houseplant({ pos: [x, y, z], tall, wide, kind, pot }) {
    const high = tall * 0.3,
      across = Math.min(wide * 0.5, tall * 0.36);
    this.add('vase', [x, y + high / 2, z], [across, high, across], pot, { roughness: 0.45 });
    this.add('cylinder', [x, y + high * 0.93, z], [across * 0.62, 0.02, across * 0.62], '#4a3626', {
      surface: 'soil',
    });
    this.add(
      'soft:plant:' + kind,
      [x, y + high * 0.9 + (tall - high) / 2, z],
      [wide, tall - high, wide],
      kind === 'fern' ? '#7fa04e' : '#5f8f4a',
      { rotation: [0, x * 3 + z, 0], surface: 'foliage', roughness: 3.4 },
    );
  }
  // blown: how hard a fan blows at them, 0–1.
  dress(m, blown = 0, t = 0) {
    const [w, h, d] = m.size,
      wide = w > d,
      long = Math.max(w, d) + 0.3,
      // On the side the rooms are.
      inside = 0.17 * Math.sign(wide ? HOME.z - m.pos[2] : HOME.x - m.pos[0]),
      at = (along, y) =>
        wide
          ? [m.pos[0] + along, m.pos[1] + y, m.pos[2] + inside]
          : [m.pos[0] + inside, m.pos[1] + y, m.pos[2] + along];
    this.add('cylinder', at(0, h / 2 + 0.1), [0.028, long, 0.028], '#8b7355', {
      rotation: wide ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
      surface: 'timber',
    });
    for (const side of [-1, 1]) {
      const width = 0.36,
        tall = h + 0.14,
        // Out from the rail it hangs on, in gusts.
        gust = blown
          ? blown * (0.42 + 0.2 * Math.sin(t * 2.6 + side) + 0.1 * Math.sin(t * 5.3 + side * 2))
          : 0,
        swing = gust * Math.sign(inside),
        hang = at(side * (long / 2 - width / 2 - 0.03), 0.02 + (tall / 2) * (1 - Math.cos(swing)));
      hang[wide ? 2 : 0] += Math.sin(swing) * (tall / 2);
      this.add('box', hang, wide ? [width, tall, 0.05] : [0.05, tall, width], '#d9cdb4', {
        surface: 'fabric',
        soft: 'curtain',
        rotation: wide ? [-swing, 0, 0] : [0, 0, swing],
      });
    }
  }
  // A clock with hands, facing along x one way or the other.
  tell(m, up, way, hours, t, mirrored) {
    const x = m.pos[0] + way * (m.size[0] / 2 + 0.03),
      y = m.pos[1] + up,
      z = m.pos[2],
      flat = [0, 0, Math.PI / 2],
      // Clockwise as seen from the front, in a picture that may be drawn the other way round.
      round = mirrored ? way : -way;
    this.add('cylinder', [x, y, z], [0.42, 0.05, 0.42], '#2f3a3d', { rotation: flat });
    this.add('cylinder', [x + way * 0.02, y, z], [0.37, 0.03, 0.37], '#f4f1e6', { rotation: flat });
    const hand = (turn, long, wide, colour, off) => {
      const a = turn * TAU,
        dy = Math.cos(a),
        dz = round * Math.sin(a);
      this.add(
        'box',
        [x + way * off, y + dy * long * 0.42, z + dz * long * 0.42],
        [0.008, long, wide],
        colour,
        { rotation: [Math.atan2(dz, dy), 0, 0] },
      );
    };
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      this.add(
        'box',
        [x + way * 0.036, y + Math.cos(a) * 0.155, z + Math.sin(a) * 0.155],
        [0.004, i % 3 ? 0.018 : 0.034, i % 3 ? 0.007 : 0.012],
        '#2f3a3d',
        { rotation: [a, 0, 0] },
      );
    }
    hand(hours / 12, 0.1, 0.016, '#20282a', 0.04);
    hand(hours % 1, 0.15, 0.011, '#20282a', 0.046);
    // The second hand goes by the picture's own time, a step at a time.
    hand((Math.floor(t) % 60) / 60, 0.155, 0.005, '#b8432f', 0.052);
  }
  cook({ pos: [x, y, z] }, t) {
    const at = [x - 0.2, y + 0.1, z + 0.18];
    this.add('cylinder', at, [0.25, 0.16, 0.25], '#b9bfc1', { surface: 'steel', roughness: 0.25 });
    this.add('cylinder', [at[0], at[1] + 0.076, at[2]], [0.22, 0.012, 0.22], '#c9772f', {
      surface: 'plain',
    });
    this.add('box', [at[0] - 0.22, at[1] + 0.05, at[2]], [0.22, 0.025, 0.035], '#23282b', {});
    for (let i = 0; i < 9; i++) {
      const k = (t / 2.8 + i / 9) % 1,
        s = 0.12 + k * 0.34;
      this.add(
        'sphere',
        [
          at[0] + Math.sin(t * 1.1 + i * 2) * 0.07 * k,
          at[1] + 0.1 + k * 0.85,
          at[2] + Math.cos(t * 0.9 + i) * 0.05 * k,
        ],
        [s, s * 1.3, s],
        '#f4f6f6',
        { opacity: 0.34 * Math.sin(Math.PI * k), surface: 'plain', finish: 'steam' },
      );
    }
  }
  fan({ pos: [x, y, z] }, t) {
    const at = [x - 1.3, y - 0.85, z + 0.02];
    this.add('cylinder', at, [0.78, 0.05, 0.78], '#30383b', { rotation: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const a = t * 7 + (i / 5) * TAU;
      this.add(
        'box',
        [at[0] + Math.cos(a) * 0.18, at[1] + Math.sin(a) * 0.18, at[2] + 0.045],
        [0.3, 0.12, 0.012],
        '#b9c2c4',
        { rotation: [0, 0, a], surface: 'steel' },
      );
    }
    this.add('cylinder', [at[0], at[1], at[2] + 0.05], [0.13, 0.05, 0.13], '#d8dcdc', {
      rotation: [Math.PI / 2, 0, 0],
      surface: 'steel',
    });
    // Its warning beacon goes round while it runs.
    const beat = 0.5 + 0.5 * Math.sin(t * 4 + x);
    this.add('cylinder', [x, y + 0.42, z - 0.08], [0.16, 0.2, 0.16], '#f0a33a', {
      emission: 0.15 + 0.75 * beat,
    });
  }
  // Leaves turning as they fall, blown along by the wind.
  shed(crown, t, wind, n) {
    const [x, y, z] = crown.pos,
      [w, h] = crown.size,
      tall = Math.max(0.4, y - h * 0.3);
    for (let i = 0; i < 2; i++) {
      const every = 7 + pick(n, i) * 6,
        run = t / every + pick(n, i + 9),
        k = run % 1,
        turn = Math.floor(run),
        a = pick(turn, n + i) * TAU,
        r = Math.sqrt(pick(turn + 5, n + i)) * w * 0.45,
        fall = Math.min(1, k * 1.25),
        sway = Math.sin(t * 2.3 + n + i * 2) * 0.22 * (1 - fall * 0.4);
      const [red, green, blue] = color(crown.color),
        autumn = pick(turn, n * 3 + i) > 0.45;
      this.add(
        'sphere',
        [
          x + Math.cos(a) * r + sway + fall * (0.3 + wind * 0.05),
          Math.max(0.2, (1 - fall) * tall + 0.18),
          z + Math.sin(a) * r + Math.cos(t * 1.9 + n) * 0.16 * (1 - fall),
        ],
        [0.1, 0.008, 0.06],
        autumn ? '#c98b35' : green > red && green > blue ? '#7c9a45' : crown.color.slice(0, 7),
        {
          rotation:
            fall < 1
              ? [Math.sin(t * 3 + n) * 0.9, t * 1.7 + n, Math.cos(t * 2.6 + i) * 0.9]
              : [0, n + turn, 0],
          surface: 'plain',
          opacity: 1,
        },
      );
    }
  }
}

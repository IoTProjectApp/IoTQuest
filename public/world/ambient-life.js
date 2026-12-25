import { color } from './world-renderer-webgl.js';

// Small movement the detailed renderer adds round the camera: clothes tumbling in the washing
// machines, a pan steaming on the hob, fans turning in the factory's machines, and leaves coming
// down from the trees. Each hangs on something already in the world, so it moves or goes with it.
// (Screens show pictures too; the shader draws those: see SCREEN in detail-shaders.js.)

const NEAR = 42;
const WASH = ['#c9564a', '#e9e3d2', '#4b76a8', '#d8a53c', '#6d9a72'];
const TAU = Math.PI * 2;
// A number between 0 and 1 that is always the same for the same two.
const pick = (a, b) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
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
    for (const m of model.objects) {
      if (m.prop === 'laundry-machine' && m.shape === 'sphere' && m.size[1] > 0.2)
        this.washers.push(m);
      else if (m.prop === 'cooktop' && m.size[0] > 0.7) this.hobs.push(m);
      else if (m.machineScreen) this.machines.push(m);
      else if (m.shape === 'foliage' && m.size[0] > 1) this.crowns.push(m);
    }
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

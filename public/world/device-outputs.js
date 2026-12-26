// What a program drives: lamps, motors, valves and the rest, built the same way as the sensors in
// device-inputs.js. `s` in a part's update is the device's state from its pin (deviceState).
import { glow, GLASS, hoopSize, PLASTIC, RUBBER, STEEL, TAU } from './device-kit.js';
import { GOLD, GRAPHITE, GREY, pipe, SILVER, WHITE } from './device-inputs.js';

const WARM = '#ffe4a0',
  RED = '#ee2f1d',
  AMBER = '#f58a0c',
  GREEN = '#1ec466',
  BLUE = '#2f74ee';
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v)),
  ease = (from, to, dt, rate = 8) => from + (to - from) * (1 - Math.exp(-dt * rate));
const status = (kit, x, y, z, r = 0.011) =>
  (kit.record.face = kit.ball(x, y, z, r, '#59646a', { emission: 0 }));

// The part of a lamp that shines, and the patch of light it throws on the floor (the detailed
// renderer lights what is round it as well: see World3D's lamps).
function shine(
  kit,
  p,
  size,
  color,
  { range = 6.5, power = 1, dark = '#d8d4c6', shape = 'sphere', props } = {},
) {
  const lamp = kit.add(shape, p, size, dark, { emission: 0, roughness: 0.2, ...props }),
    [x, , z] = kit.world(p);
  kit.record.light = lamp;
  kit.record.range = range;
  kit.record.power = power;
  kit.record.pool = kit.model.mesh('sphere', [x, kit.at.floor + 0.04, z], [3, 0.025, 3], color, {
    ...kit.extra,
    opacity: 0,
  });
  kit.each(({ s, colour }) => {
    const c = colour || color;
    lamp.color = s.on ? c : dark;
    lamp.emission = s.on ? s.brightness : 0;
    kit.record.pool.color = c;
    kit.record.pool.opacity = s.on ? 0.16 * s.brightness : 0;
  });
  return lamp;
}
// A garden lantern on a short post.
function gardenLantern(kit) {
  kit.can(0, 0.015, 0, 0.1, 0.03, GRAPHITE, 'y', PLASTIC);
  kit.can(0, 0.36, 0, 0.034, 0.7, '#3a4044', 'y', PLASTIC);
  kit.can(0, 0.72, 0, 0.1, 0.03, GRAPHITE, 'y', PLASTIC);
  shine(kit, [0, 0.83, 0], [0.12, 0.19, 0.12], WARM, { shape: 'cylinder' });
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + TAU / 8;
    kit.can(Math.sin(a) * 0.088, 0.83, Math.cos(a) * 0.088, 0.007, 0.2, GRAPHITE, 'y', PLASTIC);
  }
  kit.can(0, 0.935, 0, 0.115, 0.022, GRAPHITE, 'y', PLASTIC);
  kit.add('cone', [0, 0.985, 0], [0.23, 0.08, 0.23], '#3a4044', PLASTIC);
  status(kit, 0, 0.66, 0.036);
}
// A coach lamp on a bracket.
function porchLantern(kit) {
  kit.box(0, 0.02, 0.014, 0.1, 0.24, 0.026, GRAPHITE, PLASTIC);
  kit.rod([0, 0.08, 0.02], [0, 0.17, 0.12], 0.012, GRAPHITE, PLASTIC);
  kit.rod([0, 0.17, 0.12], [0, 0.13, 0.13], 0.012, GRAPHITE, PLASTIC);
  kit.add('cone', [0, 0.12, 0.13], [0.2, 0.08, 0.2], '#3a4044', PLASTIC);
  shine(kit, [0, 0.0, 0.13], [0.1, 0.17, 0.1], WARM, { shape: 'cylinder' });
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + TAU / 8;
    kit.can(
      Math.sin(a) * 0.072,
      0.0,
      0.13 + Math.cos(a) * 0.072,
      0.006,
      0.18,
      GRAPHITE,
      'y',
      PLASTIC,
    );
  }
  kit.can(0, -0.1, 0.13, 0.084, 0.022, GRAPHITE, 'y', PLASTIC);
  status(kit, 0, -0.07, 0.03, 0.009);
}
// A bulb of any colour in a stand.
function colourBulb(kit) {
  kit.can(0, 0.015, 0, 0.12, 0.03, WHITE, 'y', PLASTIC);
  kit.can(0, 0.4, 0, 0.016, 0.76, SILVER, 'y', STEEL);
  kit.can(0, 0.82, 0, 0.045, 0.1, WHITE, 'y', PLASTIC);
  kit.can(0, 0.88, 0, 0.038, 0.03, SILVER, 'y', STEEL);
  shine(kit, [0, 0.965, 0], [0.16, 0.18, 0.16], '#ffffff', { dark: '#f0efe9' });
  status(kit, 0, 0.82, 0.047, 0.008);
}
function streetLamp(kit) {
  kit.can(0, 0.02, 0, 0.12, 0.04, GRAPHITE, 'y', PLASTIC);
  kit.can(0, 1.05, 0, 0.036, 2.1, '#5e6c73', 'y', STEEL);
  kit.rod([0, 2.08, 0], [0, 2.2, 0.34], 0.022, '#5e6c73', STEEL);
  kit.box(0, 2.21, 0.45, 0.16, 0.05, 0.36, GRAPHITE, PLASTIC);
  shine(kit, [0, 2.178, 0.47], [0.12, 0.014, 0.26], '#fff0cf', { range: 9, shape: 'box' });
  status(kit, 0, 1.15, 0.038);
}
// A lamp in a panel, with a bright ring round it.
const pilotLamp =
  (color, plate = '#3a4044') =>
  (kit) => {
    kit.box(0, 0, 0.032, 0.2, 0.22, 0.05, plate, PLASTIC);
    kit.screws(0.155, 0.175, 0.059);
    kit.can(0, 0, 0.064, 0.078, 0.022, SILVER, 'z', STEEL);
    kit.can(0, 0, 0.072, 0.066, 0.016, GRAPHITE, 'z', PLASTIC);
    const dark = { [RED]: '#6b2a22', [AMBER]: '#6e4a18', [GREEN]: '#22593a', [BLUE]: '#244a72' }[
      color
    ];
    shine(kit, [0, 0, 0.08], [0.118, 0.118, 0.085], color, { dark, range: 4, power: 0.7 });
    status(kit, 0.078, -0.088, 0.059, 0.007);
  };
// A beacon: the mirror inside sweeps its light round.
const beacon = (color, dark) => (kit) => {
  kit.box(0, -0.1, 0.05, 0.17, 0.05, 0.1, GRAPHITE, PLASTIC);
  kit.can(0, -0.05, 0.075, 0.078, 0.06, GRAPHITE, 'y', PLASTIC);
  const mirror = kit.box(0, 0.045, 0.075, 0.07, 0.1, 0.01, SILVER, STEEL);
  shine(kit, [0, 0.04, 0.075], [0.055, 0.1, 0.055], color, { dark, shape: 'cylinder' });
  kit.can(0, 0.04, 0.075, 0.066, 0.14, color, 'y', { ...GLASS, opacity: 0.4 });
  kit.ball(0, 0.11, 0.075, [0.132, 0.07, 0.132], color, { ...GLASS, opacity: 0.4 });
  status(kit, 0.06, -0.1, 0.102, 0.008);
  let turn = 0;
  kit.each(({ s, dt, reduced }) => {
    if (s.on && !reduced) turn = (turn + dt * 7) % TAU;
    kit.put(mirror, [Math.sin(turn) * 0.036, 0.045, 0.075 + Math.cos(turn) * 0.036], [0, turn, 0]);
  });
};
// A person made of bars: walking, or standing.
function figure(kit, z, y, walking) {
  const h = kit.hand,
    bar = (x, dy, w, tall, lean = 0) =>
      kit.box(x * h, y + dy, z, w, tall, 0.006, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, lean * h],
      }),
    parts = [
      kit.ball(0, y + 0.07, z, [0.034, 0.034, 0.01], GRAPHITE),
      bar(0, 0.02, 0.026, 0.07, walking ? -0.12 : 0),
    ];
  if (walking)
    parts.push(
      bar(0.022, -0.043, 0.014, 0.07, 0.5),
      bar(-0.018, -0.043, 0.014, 0.07, -0.42),
      bar(0.028, 0.022, 0.011, 0.055, 0.8),
      bar(-0.026, 0.022, 0.011, 0.055, -0.7),
    );
  else
    parts.push(
      bar(0.009, -0.047, 0.013, 0.075),
      bar(-0.009, -0.047, 0.013, 0.075),
      bar(0.021, 0.022, 0.01, 0.065),
      bar(-0.021, 0.022, 0.01, 0.065),
    );
  return parts;
}
function signalBox(kit, tall, y = 0) {
  kit.box(0, y, 0.045, 0.21, tall, 0.085, '#1b1d1e', PLASTIC);
  return (at) =>
    kit.box(0, at + 0.095, 0.13, 0.19, 0.012, 0.11, '#1b1d1e', {
      rotation: [0.18, 0, 0],
      ...PLASTIC,
    });
}
const walkerSignal = (walking, color) => (kit) => {
  signalBox(kit, 0.25)(0.01);
  kit.box(0, 0, 0.09, 0.17, 0.2, 0.004, '#0e0f10', { rounded: false });
  const person = figure(kit, 0.096, 0, walking);
  shine(kit, [0, 0, 0.089], [0.01, 0.01, 0.004], color, {
    dark: '#0e0f10',
    shape: 'box',
    range: 4,
  });
  status(kit, 0.085, -0.108, 0.09, 0.007);
  kit.each(({ s }) => person.forEach((p) => glow(p, s.on ? 0.95 : 0, color, '#24282a')));
};
// Both figures: the green one while people may cross.
function crossingSignal(kit) {
  const hood = signalBox(kit, 0.42);
  for (const y of [0.1, -0.1]) {
    hood(y);
    kit.box(0, y, 0.09, 0.17, 0.18, 0.004, '#0e0f10', { rounded: false });
  }
  const stop = figure(kit, 0.096, 0.1, false),
    walk = figure(kit, 0.096, -0.1, true);
  status(kit, 0.09, -0.2, 0.09, 0.007);
  kit.each(({ s, live }) => {
    for (const p of stop) glow(p, live && !s.on ? 0.95 : 0, RED, '#24282a');
    for (const p of walk) glow(p, s.on ? 0.95 : 0, GREEN, '#24282a');
  });
}
function trafficHead(kit) {
  const hood = signalBox(kit, 0.5),
    lamps = [0.16, 0, -0.16].map((y) => {
      hood(y - 0.02);
      return kit.can(0, y, 0.092, 0.062, 0.012, '#24282a', 'z', PLASTIC);
    });
  status(kit, 0.09, -0.235, 0.09, 0.007);
  let amber = 0,
    was = false;
  kit.each(({ s, live, dt }) => {
    // On its way back to red it passes through amber.
    if (was && !s.on) amber = 1.6;
    was = s.on;
    amber = Math.max(0, amber - dt);
    glow(lamps[0], live && !s.on && !amber ? 0.95 : 0, RED, '#3a1f1c');
    glow(lamps[1], live && amber ? 0.95 : 0, AMBER, '#3b2c16');
    glow(lamps[2], s.on ? 0.95 : 0, GREEN, '#1b3325');
  });
}
// A fan on a stand: three broad blades behind a wire guard.
function standFan(kit) {
  const y = 1.05;
  kit.can(0, 0.018, 0, 0.19, 0.036, GRAPHITE, 'y', PLASTIC);
  kit.can(0, 0.48, 0, 0.02, 0.92, SILVER, 'y', STEEL);
  kit.box(0, 0.62, 0.02, 0.09, 0.11, 0.06, GRAPHITE, PLASTIC);
  kit.can(0, y, -0.06, 0.075, 0.17, WHITE, 'z', PLASTIC);
  for (const z of [0.02, 0.055, 0.09, 0.125]) kit.hoop(0, y, z, 0.31, SILVER, STEEL);
  for (const r of [0.25, 0.19, 0.13, 0.08]) kit.hoop(0, y, 0.142, r, SILVER, STEEL);
  for (const r of [0.25, 0.17]) kit.hoop(0, y, 0.005, r, SILVER, STEEL);
  for (let i = 0; i < 10; i++)
    kit.box(0, y, 0.142, 0.6, 0.005, 0.005, SILVER, {
      rounded: false,
      rotation: [0, 0, (i * Math.PI) / 10],
      ...STEEL,
    });
  const blades = [0, 1, 2].map((i) =>
    kit.box(0, y, 0.075, 0.2, 0.15, 0.012, '#6fa9c4', { blade: i, rotation: [0.35, 0, 0] }),
  );
  kit.record.parts.push(...blades);
  kit.can(0, y, 0.085, 0.042, 0.06, WHITE, 'z', PLASTIC);
  kit.can(0, y, 0.15, 0.04, 0.02, WHITE, 'z', PLASTIC);
  status(kit, 0, 0.64, 0.052);
  // The air it moves, as faint streaks.
  const air = Array.from({ length: 7 }, (_, i) =>
    kit.can(0, y, 0.4, 0.004, 0.3, '#cfeaf6', 'z', { opacity: 0, surface: 'plain', lane: i }),
  );
  kit.each(({ s, fanAngle, t, reduced }) => {
    for (const b of blades) {
      const a = (b.blade * TAU) / 3 + (s.on && !reduced ? fanAngle * s.brightness : 0);
      b.pos[0] = kit.at.x + Math.cos(a) * 0.15;
      b.pos[1] = kit.at.y + y + Math.sin(a) * 0.15;
      b.rotation = [0, 0, a];
    }
    air.forEach((streak, i) => {
      const way = (t * (0.6 + s.brightness) + i * 0.29) % 1,
        a = i * 2.4;
      kit.put(streak, [Math.sin(a) * 0.2, y + Math.cos(a) * 0.2, 0.3 + way * 1.3]);
      streak.opacity = s.on && !reduced ? 0.42 * Math.sin(way * Math.PI) * s.brightness : 0;
    });
  });
}
function airConditioner(kit) {
  kit.box(0, 0.05, 0.115, 0.8, 0.27, 0.2, WHITE, PLASTIC);
  kit.box(0, 0.085, 0.218, 0.74, 0.006, 0.004, '#c9c8c0', { rounded: false });
  kit.box(0, -0.068, 0.185, 0.7, 0.03, 0.09, '#33393d', { rounded: false });
  // Louvres tilt open and sweep while it cools.
  const louvres = [0, 1, 2].map((i) =>
    kit.box(0, -0.05 - i * 0.022, 0.215, 0.68, 0.008, 0.05, '#dcdbd4', {
      louvre: i,
      rounded: false,
    }),
  );
  kit.record.parts.push(...louvres);
  status(kit, 0.34, 0.12, 0.217, 0.009);
  const air = Array.from({ length: 8 }, (_, i) =>
    kit.box(0, 0, 0, 0.05, 0.004, 0.2, '#cfeaf6', {
      opacity: 0,
      surface: 'plain',
      rounded: false,
      lane: i,
    }),
  );
  kit.each(({ s, t, reduced }) => {
    for (const l of louvres)
      kit.put(l, null, [
        !s.on ? 0 : reduced ? 0.5 : 0.5 + 0.3 * Math.sin(t * 1.4 + l.louvre * 0.25),
        0,
        0,
      ]);
    air.forEach((streak, i) => {
      const way = (t * 0.7 + i * 0.37) % 1;
      kit.put(streak, [-0.3 + (i / 7) * 0.6, -0.1 - way * 0.5, 0.26 + way * 0.45], [0.8, 0, 0]);
      streak.opacity = s.on && !reduced ? 0.4 * Math.sin(way * Math.PI) : 0;
    });
  });
}
function heater(kit) {
  for (const x of [-0.22, 0.22]) kit.box(x, 0.04, 0, 0.05, 0.08, 0.22, GRAPHITE, PLASTIC);
  kit.box(0, 0.33, -0.05, 0.6, 0.5, 0.03, '#dcdbd4', PLASTIC);
  kit.box(0, 0.6, 0, 0.62, 0.035, 0.14, WHITE, PLASTIC);
  kit.box(0, 0.09, 0, 0.62, 0.035, 0.14, WHITE, PLASTIC);
  const bars = [0.2, 0.33, 0.46].map((y) =>
    kit.can(0, y, 0, 0.018, 0.52, '#6b5a52', 'x', { roughness: 0.5 }),
  );
  for (let i = 0; i < 9; i++)
    kit.can(-0.26 + i * 0.065, 0.34, 0.055, 0.005, 0.48, SILVER, 'y', STEEL);
  status(kit, 0.26, 0.6, 0.072);
  let heat = 0;
  kit.each(({ s, dt }) => {
    heat = ease(heat, s.on ? 1 : 0, dt, 1.6);
    for (const bar of bars)
      glow(bar, heat < 0.02 ? 0 : heat, heat > 0.45 ? '#ff7a35' : '#b8482a', '#6b5a52');
  });
}
// An electric motor on its feet; `fitted` adds what its shaft drives.
const electricMotor = (fitted) => (kit) => {
  const y = 0.24;
  kit.box(0, 0.025, 0, 0.44, 0.05, 0.3, GRAPHITE, PLASTIC);
  kit.box(-0.04, 0.08, 0, 0.2, 0.08, 0.22, '#3a6f8f', PLASTIC);
  kit.can(-0.04, y, 0, 0.125, 0.3, '#3a6f8f', 'x', PLASTIC);
  for (let i = 0; i < 7; i++)
    kit.can(-0.16 + i * 0.04, y, 0, 0.136, 0.008, '#4f87a8', 'x', PLASTIC);
  kit.can(-0.205, y, 0, 0.112, 0.05, GRAPHITE, 'x', PLASTIC);
  kit.box(-0.04, y + 0.155, 0, 0.12, 0.06, 0.12, GRAPHITE, PLASTIC);
  kit.can(0.17, y, 0, 0.022, 0.14, SILVER, 'x', STEEL);
  const wheel = kit.can(0.215, y, 0, 0.082, 0.04, SILVER, 'x', STEEL),
    marks = [0, 1, 2].map((i) =>
      kit.box(0.238, y, 0, 0.006, 0.13, 0.018, '#e2502f', {
        rounded: false,
        rotation: [(i * Math.PI) / 3, 0, 0],
      }),
    );
  status(kit, -0.04, y + 0.155, 0.064);
  const more = fitted?.(kit, y);
  let turn = 0;
  kit.each((now) => {
    const { s, dt, reduced } = now;
    if (s.on && !reduced) turn = (turn + dt * (3 + 9 * s.brightness)) % TAU;
    marks.forEach((m, i) => kit.put(m, null, [turn + (i * Math.PI) / 3, 0, 0]));
    wheel.spin = turn;
    more?.(turn, now);
  });
};
// A short belt with parcels on it, driven by the motor beside it.
const belt = (kit, y) => {
  const x = 0.48;
  for (const s of [-1, 1]) {
    kit.can(x, y - 0.03, s * 0.28, 0.04, 0.34, SILVER, 'x', STEEL);
    for (const e of [-1, 1])
      kit.box(x + e * 0.17, (y - 0.05) / 2, s * 0.26, 0.03, y - 0.05, 0.03, GRAPHITE, PLASTIC);
  }
  kit.box(x, y + 0.005, 0, 0.3, 0.012, 0.56, '#1b1d1e', { rounded: false, ...RUBBER });
  const parcels = [0, 1].map(() => kit.box(x, y + 0.06, 0, 0.13, 0.1, 0.12, '#b98a5a', PLASTIC));
  return (turn, { t, s, reduced, dt }) => {
    parcels.along = ((parcels.along || 0) + (s.on && !reduced ? dt * 0.28 : 0)) % 1;
    parcels.forEach((p, i) => {
      const way = (parcels.along + i * 0.5) % 1;
      kit.put(p, [x, y + 0.06, -0.24 + way * 0.48]);
    });
  };
};
// A small blue servo: its horn turns to the angle written.
function servo(kit) {
  kit.box(0, 0, 0.05, 0.2, 0.17, 0.09, '#2f6fbf', PLASTIC);
  kit.box(0, 0, 0.066, 0.29, 0.05, 0.014, '#2f6fbf', PLASTIC);
  for (const x of [-0.125, 0.125]) kit.can(x, 0, 0.075, 0.011, 0.008, '#15181a', 'z', PLASTIC);
  kit.can(0.045, 0, 0.105, 0.045, 0.026, '#2f6fbf', 'z', PLASTIC);
  kit.can(0.045, 0, 0.126, 0.028, 0.022, WHITE, 'z', PLASTIC);
  const horn = kit.box(0.045, 0.05, 0.14, 0.03, 0.14, 0.012, WHITE, PLASTIC);
  status(kit, -0.075, -0.06, 0.097, 0.008);
  let angle = 0;
  kit.each(({ s, dt, reduced }) => {
    angle = reduced ? s.angle : ease(angle, s.angle, dt, 7);
    const a = (Math.PI / 2 - angle) * kit.hand;
    kit.put(horn, [0.045 + Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0.14], [0, 0, -a]);
  });
}
// A gear motor in a cabinet with an arm: a gate's or a parking barrier's.
const armed = (length, rest, raised) => (kit) => {
  kit.box(0, 0.36, 0, 0.24, 0.72, 0.24, '#e8b21c', PLASTIC);
  kit.box(0, 0.735, 0, 0.26, 0.03, 0.26, GRAPHITE, PLASTIC);
  kit.box(0, 0.03, 0, 0.3, 0.06, 0.3, GRAPHITE, PLASTIC);
  kit.box(0.0, 0.36, 0.122, 0.17, 0.42, 0.006, '#d09d12', { rounded: false });
  const stripes = Array.from({ length: 6 }, (_, i) =>
    kit.box(0, 0.6, 0.16, length / 6, 0.05, 0.025, i % 2 ? '#d0342a' : WHITE, { rounded: false }),
  );
  kit.can(0, 0.6, 0.15, 0.05, 0.06, SILVER, 'z', STEEL);
  status(kit, 0.08, 0.68, 0.124);
  let up = null;
  kit.each(({ s, dt, reduced }) => {
    up = up === null || reduced ? Number(s.on) : ease(up, s.on ? 1 : 0, dt, 3);
    const a = rest + (raised - rest) * up;
    stripes.forEach((bar, i) => {
      const d = 0.06 + ((i + 0.5) * length) / 6;
      kit.put(bar, [Math.cos(a) * d, 0.6 + Math.sin(a) * d, 0.165], [0, 0, a]);
    });
  });
};
// The operator over a sliding door: a belt runs between two wheels and carries the leaves.
function doorOperator(kit) {
  kit.box(0, 0.05, 0.05, 0.72, 0.16, 0.09, SILVER, PLASTIC);
  kit.box(0, 0.05, 0.097, 0.68, 0.12, 0.004, '#1b1d1e', { rounded: false });
  for (const y of [0.012, 0.088])
    kit.box(0, y, 0.105, 0.56, 0.01, 0.014, '#3a4044', { rounded: false });
  const wheels = [-0.28, 0.28].map((x) => {
      kit.can(x, 0.05, 0.106, 0.042, 0.02, GREY, 'z', STEEL);
      return {
        x,
        spoke: kit.box(x, 0.05, 0.118, 0.07, 0.012, 0.005, '#e2502f', { rounded: false }),
      };
    }),
    hangers = [-1, 1].map((side) => ({
      side,
      m: kit.box(side * 0.05, -0.05, 0.1, 0.08, 0.1, 0.014, WHITE, PLASTIC),
    }));
  status(kit, 0.0, 0.05, 0.102);
  let open = 0;
  kit.each(({ s, dt, reduced }) => {
    open = reduced ? Number(s.on) : ease(open, s.on ? 1 : 0, dt, 3);
    for (const { x, spoke } of wheels) kit.put(spoke, [x, 0.05, 0.118], [0, 0, -open * 5]);
    for (const { side, m } of hangers) kit.put(m, [side * (0.05 + open * 0.18), -0.05, 0.1]);
  });
}
// A pump: a motor on a round casing, with a pipe in and a pipe up and out.
function waterPump(kit) {
  const y = 0.2;
  kit.box(0, 0.02, 0, 0.5, 0.04, 0.28, GRAPHITE, PLASTIC);
  kit.can(-0.12, y, 0, 0.09, 0.24, '#2f6fbf', 'x', PLASTIC);
  for (let i = 0; i < 5; i++) kit.can(-0.2 + i * 0.04, y, 0, 0.098, 0.007, '#4a86cf', 'x', PLASTIC);
  kit.can(0.07, y, 0, 0.12, 0.12, '#5e6c73', 'x', STEEL);
  kit.can(0.18, y, 0, 0.042, 0.12, '#7f8f97', 'x', STEEL);
  kit.can(0.245, y, 0, 0.06, 0.02, '#7f8f97', 'x', STEEL);
  kit.can(0.07, y + 0.2, 0, 0.036, 0.26, '#7f8f97', 'y', STEEL);
  kit.can(0.07, y + 0.34, 0, 0.055, 0.02, '#7f8f97', 'y', STEEL);
  for (const x of [-0.16, 0.0]) kit.box(x, 0.07, 0, 0.05, 0.1, 0.16, GRAPHITE, PLASTIC);
  // The gauge on the way out.
  kit.can(0.07, y + 0.22, 0.05, 0.045, 0.03, GOLD, 'z', STEEL);
  kit.can(0.07, y + 0.22, 0.067, 0.038, 0.004, WHITE, 'z', PLASTIC);
  const needle = kit.box(0.07, y + 0.22, 0.071, 0.005, 0.036, 0.003, '#d0342a', { rounded: false });
  status(kit, -0.12, y + 0.097, 0.0);
  let push = 0;
  kit.each(({ s, dt, t, reduced }) => {
    push = ease(push, s.flow ? 1 : 0, dt, 4);
    const a = (-2 + push * 3.2 + (s.flow && !reduced ? Math.sin(t * 19) * 0.05 : 0)) * kit.hand;
    kit.put(
      needle,
      [0.07 + Math.sin(a) * 0.012, y + 0.22 + Math.cos(a) * 0.012, 0.071],
      [0, 0, -a],
    );
  });
}
// A brass valve in a pipe, opened by the coil on top.
function solenoidValve(kit) {
  const y = 0.42;
  pipe(kit, y);
  kit.can(0, y, 0, 0.07, 0.17, '#b98a3c', 'x', STEEL);
  for (const s of [-1, 1]) kit.can(s * 0.095, y, 0, 0.062, 0.035, '#a87a30', 'x', STEEL);
  kit.can(0, y + 0.075, 0, 0.045, 0.05, '#b98a3c', 'y', STEEL);
  kit.box(0, y + 0.165, 0, 0.11, 0.13, 0.12, '#1b1d1e', PLASTIC);
  const plunger = kit.can(0, y + 0.25, 0, 0.018, 0.06, SILVER, 'y', STEEL);
  status(kit, 0, y + 0.18, 0.063, 0.014);
  kit.each(({ s, dt }) => {
    plunger.up = ease(plunger.up ?? 0, s.on ? 1 : 0, dt, 16);
    kit.put(plunger, [0, y + 0.235 + plunger.up * 0.03, 0]);
  });
}
// A wall box with its lead and plug.
function chargePoint(kit) {
  kit.box(0, 0.02, 0.055, 0.24, 0.34, 0.1, WHITE, PLASTIC);
  kit.box(0, 0.06, 0.107, 0.18, 0.16, 0.004, '#1b1d1e', { rounded: false, roughness: 0.15 });
  const ring = kit.ring(0, 0.06, 0.111, 0.05, GRAPHITE, PLASTIC),
    bolt = [
      kit.box(0.006 * kit.hand, 0.074, 0.112, 0.012, 0.04, 0.003, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, -0.45 * kit.hand],
      }),
      kit.box(-0.006 * kit.hand, 0.046, 0.112, 0.012, 0.04, 0.003, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, -0.45 * kit.hand],
      }),
    ];
  kit.can(0, -0.105, 0.115, 0.034, 0.04, GRAPHITE, 'z', PLASTIC);
  for (let i = 0; i < 3; i++) kit.ring(0.0, -0.23, 0.05 + i * 0.022, 0.075, '#1b1d1e', RUBBER);
  status(kit, 0.09, 0.165, 0.107, 0.008);
  kit.each(({ s, live, t, reduced }) => {
    const beat = reduced ? 0.9 : 0.6 + 0.35 * Math.sin(t * 2.6);
    glow(ring, s.on ? beat : live ? 0.25 : 0, s.on ? GREEN : BLUE);
    for (const b of bolt) glow(b, s.on ? 0.95 : 0, GREEN);
  });
}
function buzzer(kit) {
  kit.box(0, 0, 0.02, 0.21, 0.21, 0.016, '#17407a', { rounded: false, ...PLASTIC });
  kit.can(0, 0.01, 0.065, 0.08, 0.075, '#15181a', 'z', PLASTIC);
  kit.can(0, 0.01, 0.104, 0.02, 0.004, '#050606', 'z', RUBBER);
  kit.ring(0, 0.01, 0.103, 0.066, '#2c3033', PLASTIC);
  for (let i = 0; i < 3; i++)
    kit.box((i - 1) * 0.026, -0.117, 0.026, 0.008, 0.045, 0.008, GOLD, STEEL);
  status(kit, 0.082, -0.082, 0.03, 0.008);
  const waves = [0, 1, 2].map(() =>
    kit.hoop(0, 0.01, 0.12, 0.05, RED, { opacity: 0, surface: 'plain' }),
  );
  kit.record.alert = waves[0];
  kit.each(({ s, t, reduced }) =>
    waves.forEach((w, i) => {
      const way = reduced ? (i + 1) / 3 : (t * 1.5 + i / 3) % 1,
        r = 0.08 + way * 0.26;
      kit.put(w, [0, 0.01, 0.12 + way * 0.32]);
      w.size = hoopSize(r);
      w.opacity = s.on ? 0.7 * (1 - way * 0.85) : 0;
    }),
  );
}
// A small screen on its board: a heading, a chart and three lines, once it is switched on (offered
// only by the World Builder).
function screen(kit) {
  kit.box(0, 0, 0.02, 0.38, 0.28, 0.018, '#17407a', { rounded: false, ...PLASTIC });
  for (const x of [-0.172, 0.172])
    for (const y of [-0.122, 0.122]) kit.can(x, y, 0.031, 0.011, 0.004, SILVER, 'z', STEEL);
  for (let i = 0; i < 4; i++)
    kit.box((i - 1.5) * 0.03, 0.152, 0.024, 0.009, 0.04, 0.009, GOLD, STEEL);
  const glass = kit.box(0, -0.006, 0.036, 0.34, 0.2, 0.014, '#0c0f11', {
      rounded: false,
      roughness: 0.1,
    }),
    line = (x, y, w, h, color) => [
      kit.box(kit.hand * x, y, 0.045, w, h, 0.003, '#161b1e', {
        rounded: false,
        surface: 'plain',
      }),
      color,
    ],
    lines = [
      line(-0.06, 0.066, 0.18, 0.02, '#ffb43a'),
      line(-0.085, 0.022, 0.13, 0.01, '#8fdcff'),
      line(-0.1, -0.004, 0.1, 0.01, '#8fdcff'),
      line(-0.075, -0.03, 0.15, 0.01, '#8fdcff'),
      ...[0.05, 0.08, 0.055, 0.1, 0.075].map((h, i) =>
        line(0.05 + i * 0.024, -0.08 + h / 2, 0.015, h, '#5fd38a'),
      ),
      line(-0.075, -0.078, 0.15, 0.006, '#4d6b78'),
    ];
  kit.record.face = glass;
  kit.each(({ s }) =>
    lines.forEach(([part, color]) => glow(part, s.on ? 0.9 : 0, color, '#161b1e')),
  );
}
const wall = (build, half) => ({ wants: 'wall', half, build }),
  post = (build) => ({ wants: 'post', build }),
  floor = (build, half) => ({ wants: 'floor', half, build });
export const OUTPUTS = {
  led: floor(gardenLantern),
  lightB: floor(gardenLantern),
  porch: wall(porchLantern),
  rgb: floor(colourBulb),
  streetLight: floor(streetLamp),
  warningLight: wall(beacon(AMBER, '#6e4a18')),
  faultLed: wall(pilotLamp(RED)),
  red: post(pilotLamp(RED)),
  amber: post(pilotLamp(AMBER)),
  green: post(pilotLamp(GREEN)),
  blue: wall(pilotLamp(BLUE)),
  red2: post(pilotLamp(RED, '#c4940f')),
  amber2: post(pilotLamp(AMBER, '#c4940f')),
  green2: post(pilotLamp(GREEN, '#c4940f')),
  walkLight: post(walkerSignal(true, GREEN)),
  waitLight: post(walkerSignal(false, RED)),
  walkPhase: post(crossingSignal),
  trafficEW: post(trafficHead),
  trafficNS: post(trafficHead),
  fan: floor(standFan),
  ac: wall(airConditioner, 0.42),
  heater: floor(heater),
  motor: floor(electricMotor()),
  conveyor: floor(electricMotor(belt)),
  servo: wall(servo),
  gate: floor(armed(0.62, 0, Math.PI / 2)),
  parkBarrier: floor(armed(0.86, 0, 1.35)),
  autoDoor: wall(doorOperator, 0.38),
  pump: floor(waterPump),
  valve: floor(solenoidValve, 0.42),
  valve2: floor(solenoidValve, 0.42),
  charger: wall(chargePoint),
  buzzer: wall(buzzer),
  display: wall(screen),
};

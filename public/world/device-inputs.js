// The sensors and switches, each modelled on the part it stands for, a few times life size so that
// it can be made out from where the technician stands. See device-objects.js for how they are used:
// every entry is { wants, build(kit, device) }; `wants` is where it is fixed (device-mounts.js).
//
// What a sensor senses is shown too (its field of view, its beam, its echo), faintly while it
// waits and brightly as it finds something, and only once it is wired up.
import { digits, glow, GLASS, hoopSize, PLASTIC, RUBBER, STEEL, TAU } from './device-kit.js';
import { registerGeometry } from './world-geometry.js';

export const WHITE = '#e9e8e2',
  GRAPHITE = '#2c3033',
  GREY = '#8d9599',
  SILVER = '#c9ced1',
  GOLD = '#d8a441',
  PCB = '#17407a',
  PCB_GREEN = '#1d5a3a',
  ORANGE = '#ff8a2a';
const number = (v, otherwise = 0) => (Number.isFinite(Number(v)) ? Number(v) : otherwise),
  clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v)),
  ease = (from, to, dt, rate = 8) => from + (to - from) * (1 - Math.exp(-dt * rate));

// A flat slice of a circle, pointing along +z: the ground a motion sensor watches.
const WEDGE = (() => {
  const positions = [],
    normals = [],
    half = (52 * Math.PI) / 180,
    steps = 18,
    at = (i, y) => {
      const a = -half + (2 * half * i) / steps;
      return [Math.sin(a), y, Math.cos(a)];
    };
  for (let i = 0; i < steps; i++) {
    positions.push(0, 0.01, 0, ...at(i, 0.01), ...at(i + 1, 0.01));
    positions.push(0, 0, 0, ...at(i + 1, 0), ...at(i, 0));
    for (let k = 0; k < 6; k++) normals.push(0, k < 3 ? 1 : -1, 0);
  }
  return registerGeometry(positions, normals);
})();
// A circuit board with the four pins every module has.
function board(kit, w, h, z = 0.02, color = PCB, y = 0) {
  kit.box(0, y, z, w, h, 0.016, color, { rounded: false, ...PLASTIC });
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      kit.can(
        sx * (w / 2 - 0.018),
        y + sy * (h / 2 - 0.018),
        z + 0.009,
        0.009,
        0.003,
        SILVER,
        'z',
        STEEL,
      );
  for (let i = 0; i < 4; i++)
    kit.box((i - 1.5) * 0.026, y - h / 2 - 0.012, z + 0.006, 0.008, 0.045, 0.008, GOLD, STEEL);
}
function housing(kit, w, h, d, color = WHITE, y = 0) {
  kit.box(0, y, 0.006, w + 0.025, h + 0.025, 0.012, GREY, PLASTIC);
  return kit.box(0, y, d / 2 + 0.01, w, h, d, color, PLASTIC);
}
const light = (kit, x, y, z, r = 0.012) =>
  (kit.record.face = kit.ball(x, y, z, r, '#59646a', { emission: 0 }));

function motionSensor(kit, { signal }) {
  housing(kit, 0.17, 0.26, 0.07);
  kit.box(0, 0.085, 0.085, 0.1, 0.012, 0.004, '#c8c8c0', PLASTIC);
  // The faceted lens.
  const lens = kit.ball(0, -0.015, 0.085, [0.145, 0.15, 0.12], '#f6f4ea', { roughness: 0.25 });
  for (const y of [-0.045, -0.015, 0.015])
    kit.add(
      'torus',
      [0, y, 0.085],
      [0.15, 0.15, 0.13].map((v) => v * (1 - Math.abs(y + 0.015) * 2.2)),
      '#d9d6c8',
    );
  for (const x of [-0.035, 0, 0.035])
    kit.box(x, -0.015, 0.142 - Math.abs(x) * 0.42, 0.004, 0.09, 0.006, '#dcd9cc', {
      rounded: false,
    });
  light(kit, 0.06, 0.105, 0.082);
  const drop = kit.at.y - kit.at.floor - 0.035,
    reach = 2.6,
    zone = kit.add(
      WEDGE.key,
      [0, -drop, 0.1 + reach * 0.5 * WEDGE.size[2] + 0.02],
      [reach * WEDGE.size[0], 0.012, reach * WEDGE.size[2]],
      '#ff6a00',
      { opacity: 0, surface: 'plain' },
    );
  let shown = 0;
  kit.each(({ env, live, dt, t, reduced, sensing }) => {
    const seen = live && !!env[signal];
    shown = ease(shown, live && sensing ? (seen ? 0.46 : 0.2) : 0, dt, 6);
    zone.opacity = shown < 0.004 ? 0 : shown + (seen && !reduced ? 0.06 * Math.sin(t * 7) : 0);
    glow(lens, seen ? 0.35 : 0, '#ffb489', '#f6f4ea');
  });
}
// Two round "eyes" on a board: one calls, the other listens.
function eyes(kit, y, z, r, gap, color = SILVER) {
  for (const x of [-gap, gap]) {
    kit.can(x, y, z + 0.045, r, 0.09, color, 'z', STEEL);
    kit.can(x, y, z + 0.091, r * 0.84, 0.006, '#23282b', 'z', RUBBER);
    kit.ring(x, y, z + 0.092, r * 0.93, '#eef0f0', STEEL);
    for (const k of [-1, 0, 1]) {
      const long = 2 * r * 0.78 * Math.sqrt(1 - (k * 0.5) ** 2);
      kit.box(x + k * r * 0.4, y, z + 0.096, 0.004, long, 0.003, '#7d878c', { rounded: false });
      kit.box(x, y + k * r * 0.4, z + 0.096, long, 0.004, 0.003, '#7d878c', { rounded: false });
    }
  }
}
// Sound going out, and what it comes back from.
function echo(kit, from, far) {
  const rings = [0, 1, 2].map(() =>
      kit.hoop(0, 0, from, 0.05, '#69c7ff', { opacity: 0, surface: 'plain' }),
    ),
    hit = kit.hoop(0, 0, from, 0.05, '#69c7ff', { opacity: 0, surface: 'plain' });
  let shown = 0;
  kit.each(({ env, live, t, dt, reduced, sensing }) => {
    const reach = clamp(far(env), 0.25, 3.2);
    shown = ease(shown, live && sensing ? 1 : 0, dt, 6);
    rings.forEach((ring, i) => {
      const way = reduced ? (i + 0.5) / 3 : (t * 0.55 + i / 3) % 1,
        r = 0.06 + way * reach * 0.2;
      kit.put(ring, [0, 0, from + way * reach]);
      ring.size = hoopSize(r);
      ring.opacity = shown * 0.6 * (1 - way * 0.75);
    });
    const r = 0.1 + reach * 0.2;
    kit.put(hit, [0, 0, from + reach]);
    hit.size = hoopSize(r);
    hit.opacity = shown * 0.5;
  });
}
function ultrasonic(kit) {
  board(kit, 0.36, 0.17);
  eyes(kit, 0.012, 0.028, 0.062, 0.1);
  kit.box(0, 0.045, 0.036, 0.055, 0.024, 0.018, SILVER, STEEL);
  light(kit, 0, -0.04, 0.034, 0.008);
  echo(kit, 0.14, (env) => number(env.distance, 100) / 100);
}
function lightSensor(kit) {
  board(kit, 0.2, 0.26, 0.02, PCB, 0);
  // The cell: a pale disc with the red track winding across it, under a clear cap.
  kit.can(0, 0.03, 0.045, 0.076, 0.034, '#e9dcc0', 'z', PLASTIC);
  kit.ring(0, 0.03, 0.062, 0.076, GOLD, STEEL);
  for (let i = -2; i <= 2; i++) {
    const long = 0.115 * Math.sqrt(1 - (i / 3) ** 2);
    kit.box(0, 0.03 + i * 0.022, 0.064, long, 0.008, 0.004, '#a8482f', { rounded: false });
    if (i < 2)
      kit.box(
        (i % 2 ? 1 : -1) * long * 0.46,
        0.041 + i * 0.022,
        0.064,
        0.008,
        0.026,
        0.004,
        '#a8482f',
        { rounded: false },
      );
  }
  kit.ball(0, 0.03, 0.06, [0.15, 0.15, 0.06], '#dff1f7', GLASS);
  for (const x of [-0.03, 0.03])
    kit.rod([x, -0.035, 0.04], [x, -0.095, 0.032], 0.004, SILVER, STEEL);
  light(kit, 0.07, -0.085, 0.032, 0.009);
}
// The white or blue box with a grille that measures temperature and moisture in the air.
const climate = (color, ribs) => (kit) => {
  board(kit, 0.17, 0.31, 0.014, PCB_GREEN);
  kit.box(0, 0.02, 0.06, 0.155, 0.23, 0.075, color, PLASTIC);
  for (let row = 0; row < 7; row++)
    for (const x of [-0.045, 0, 0.045])
      kit.box(x, -0.055 + row * 0.025, 0.0985, 0.034, 0.012, 0.004, ribs, { rounded: false });
  light(kit, 0.055, -0.125, 0.026, 0.009);
};
// Air passes between the white plates; sun and rain stay out.
function weatherShelter(kit) {
  kit.can(0, 0.13, 0, 0.035, 0.27, '#4a5257', 'y', PLASTIC);
  for (let i = 0; i < 7; i++) {
    kit.can(0, 0.015 + i * 0.036, 0, 0.125, 0.009, '#f3f3ee', 'y', PLASTIC);
    kit.add('cone', [0, 0.027 + i * 0.036, 0], [0.24, 0.02, 0.24], '#e7e7e0', PLASTIC);
  }
  kit.ball(0, 0.265, 0, [0.25, 0.09, 0.25], '#f3f3ee', PLASTIC);
  light(kit, 0, -0.035, 0.045);
}
// A panel meter: glowing figures in a dark window.
const meter =
  ({ value, count = 3, color = ORANGE, extra, dark = GRAPHITE, wide = 0.3 }) =>
  (kit, device) => {
    housing(kit, wide, 0.2, 0.08, dark);
    kit.box(0, 0.015, 0.091, wide - 0.035, 0.125, 0.004, '#0e0f10', {
      rounded: false,
      roughness: 0.12,
    });
    const show = digits(kit, { y: 0.015, z: 0.095, count, color, height: 0.1 });
    light(kit, wide / 2 - 0.03, -0.075, 0.09, 0.008);
    kit.each(({ env, live }) => {
      const v = value(env, device);
      show(Number.isFinite(v) ? Math.round(v) : '-', live);
    });
    extra?.(kit, device);
  };
const solarPanel = (kit) => {
  const tilt = [-0.62, 0, 0];
  kit.box(0, 0.25, 0.08, 0.38, 0.016, 0.26, SILVER, { rotation: tilt.map((v) => -v), ...STEEL });
  for (const x of [-0.12, 0, 0.12])
    for (const k of [-0.5, 0.5])
      kit.box(x, 0.262 - k * 0.07, 0.086 + k * 0.095, 0.11, 0.006, 0.112, '#16305c', {
        rotation: tilt.map((v) => -v),
        roughness: 0.12,
        rounded: false,
      });
};
// A clamp round the cable it measures.
const currentClamp = (kit) => {
  kit.ring(0, -0.19, 0.06, 0.055, '#2a5fa8', PLASTIC);
  kit.ring(0, -0.19, 0.068, 0.052, '#2a5fa8', PLASTIC);
  kit.can(0, -0.19, 0.06, 0.02, 0.2, GRAPHITE, 'z', RUBBER);
};
const probe = (kit) => {
  kit.rod([0.11, -0.1, 0.05], [0.15, -0.24, 0.07], 0.009, GRAPHITE, RUBBER);
  kit.rod([0.15, -0.24, 0.07], [0.15, -0.36, 0.07], 0.014, SILVER, STEEL);
};
// A dark blade with a pointed tip, pushed into the soil up to its line.
const soilProbe = (signal) => (kit) => {
  kit.box(0, 0.02, 0, 0.075, 0.26, 0.014, '#20262a', { rounded: false, ...PLASTIC });
  kit.box(0, 0.045, 0.0085, 0.06, 0.004, 0.002, WHITE, { rounded: false });
  for (const x of [-0.022, 0.022])
    kit.box(x, -0.02, 0.0085, 0.006, 0.12, 0.002, GOLD, { rounded: false });
  kit.box(0, 0.16, 0.004, 0.085, 0.075, 0.03, GRAPHITE, PLASTIC);
  kit.box(0, 0.205, 0.004, 0.05, 0.03, 0.026, WHITE, PLASTIC);
  light(kit, 0.026, 0.172, 0.022, 0.009);
  // How moist the soil is, on a small scale of lights.
  const bars = [0, 1, 2, 3].map((i) =>
    kit.box(-0.03 + i * 0.014, 0.142, 0.021, 0.009, 0.012 + i * 0.005, 0.004, GRAPHITE, {
      rounded: false,
    }),
  );
  kit.each(({ env, live }) =>
    bars.forEach((bar, i) =>
      glow(bar, live && number(env[signal]) > 12 + i * 24 ? 0.9 : 0, '#58b7ff'),
    ),
  );
};
// An upright glass with the water standing in it as high as in the tank.
const levelGauge =
  (signal, ticks = 10) =>
  (kit) => {
    const tall = 0.92,
      base = 0.13;
    kit.box(0, 0.03, 0, 0.26, 0.06, 0.22, GRAPHITE, PLASTIC);
    kit.can(0, 0.085, 0, 0.065, 0.06, '#b98a3c', 'y', STEEL);
    kit.can(0, base + tall / 2, 0, 0.052, tall, '#d4edf5', 'y', { ...GLASS, opacity: 0.24 });
    const water = kit.can(0, base + 0.2, 0, 0.042, 0.4, '#3f9fdc', 'y', {
        surface: 'plain',
        opacity: 0.82,
      }),
      float = kit.can(0, base + 0.4, 0, 0.046, 0.045, '#e2502f', 'y', PLASTIC);
    kit.box(-0.075, base + tall / 2, 0, 0.016, tall, 0.05, WHITE, PLASTIC);
    for (let i = 0; i <= ticks; i++)
      kit.box(
        -0.075,
        base + 0.02 + ((tall - 0.04) * i) / ticks,
        0.027,
        i % 5 ? 0.01 : 0.016,
        0.005,
        0.003,
        GRAPHITE,
        { rounded: false },
      );
    kit.can(0, base + tall + 0.035, 0, 0.072, 0.07, GRAPHITE, 'y', PLASTIC);
    light(kit, 0, base + tall + 0.04, 0.072);
    let level = null;
    kit.each(({ env, dt }) => {
      const now = clamp(number(env[signal], 50) / 100);
      level = level === null ? now : ease(level, now, dt, 3);
      const h = Math.max(0.01, level * (tall - 0.05));
      water.size[1] = h;
      kit.put(water, [0, base + h / 2, 0]);
      kit.put(float, [0, base + Math.max(0.03, h), 0]);
    });
  };
// A stretch of pipe on two feet, for the devices that sit in one. `glass` leaves its middle clear.
export function pipe(kit, y = 0.42, { glass = false } = {}) {
  const colour = '#7f8f97';
  if (glass) {
    for (const s of [-1, 1]) kit.can(s * 0.3, y, 0, 0.045, 0.2, colour, 'x', STEEL);
    kit.can(0, y, 0, 0.05, 0.42, '#d4edf5', 'x', { ...GLASS, opacity: 0.22 });
  } else kit.can(0, y, 0, 0.045, 0.8, colour, 'x', STEEL);
  for (const s of [-1, 1]) {
    kit.can(s * 0.4, y, 0, 0.066, 0.022, colour, 'x', STEEL);
    kit.can(s * 0.2, y, 0, 0.062, 0.03, '#5e6c73', 'x', STEEL);
    kit.can(s * 0.3, y / 2, 0, 0.018, y, GRAPHITE, 'y', PLASTIC);
    kit.can(s * 0.3, 0.012, 0, 0.07, 0.024, GRAPHITE, 'y', PLASTIC);
  }
}
function flowMeter(kit) {
  const y = 0.42;
  pipe(kit, y);
  kit.can(0, y, 0.035, 0.105, 0.12, GRAPHITE, 'z', PLASTIC);
  kit.can(0, y, 0.098, 0.088, 0.006, '#10303f', 'z', { roughness: 0.2 });
  const vanes = [0, 1, 2].map((i) =>
    kit.box(0, y, 0.106, 0.15, 0.022, 0.008, '#e2502f', {
      rounded: false,
      rotation: [0, 0, (i * Math.PI) / 3],
    }),
  );
  kit.can(0, y, 0.112, 0.016, 0.012, SILVER, 'z', STEEL);
  kit.ring(0, y, 0.108, 0.094, '#dfe5e6', STEEL);
  kit.ball(0, y, 0.108, [0.17, 0.17, 0.05], '#e6f4fa', { ...GLASS, opacity: 0.16 });
  light(kit, 0.075, y + 0.1, 0.09);
  let turn = 0;
  kit.each(({ env, dt, reduced }) => {
    if (!reduced) turn = (turn + dt * clamp(number(env.flow) * 0.9, 0, 16)) % TAU;
    vanes.forEach((v, i) => kit.put(v, null, [0, 0, -turn + (i * Math.PI) / 3]));
  });
}
// The colour of water at a cloudiness of 0 to 100.
const blendHex = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export { blendHex };
function turbiditySensor(kit) {
  const y = 0.42;
  pipe(kit, y, { glass: true });
  const water = kit.can(0, y, 0, 0.042, 0.41, '#5fb7e0', 'x', { surface: 'plain', opacity: 0.55 });
  for (const s of [-1, 1]) kit.box(s * 0.062, y, 0.0, 0.03, 0.17, 0.13, GRAPHITE, PLASTIC);
  kit.box(0, y + 0.115, 0, 0.17, 0.07, 0.13, GRAPHITE, PLASTIC);
  const beam = kit.can(0, y, 0.02, 0.008, 0.1, '#ff5a3c', 'x', { emission: 0 });
  light(kit, 0.05, y + 0.12, 0.068);
  kit.each(({ env, live }) => {
    const murk = clamp(number(env.turbidity) / 100);
    water.color = blendHex('#5fb7e0', '#7a5a34', murk);
    water.opacity = 0.35 + murk * 0.6;
    glow(beam, live ? 0.9 * (1 - murk * 0.8) : 0, '#ff5a3c');
  });
}
const PH_COLOURS = ['#d8342a', '#ee7b2c', '#f0c23a', '#6cb35a', '#3f9fb0', '#3f63b8', '#6a3fa0'];
function phProbe(kit) {
  const y = 0.42;
  pipe(kit, y);
  kit.can(0, y + 0.075, 0, 0.032, 0.09, '#5e6c73', 'y', STEEL);
  kit.can(0, y + 0.22, 0, 0.021, 0.22, '#e6f4fa', 'y', { ...GLASS, opacity: 0.45 });
  kit.can(0, y + 0.2, 0, 0.007, 0.2, SILVER, 'y', STEEL);
  kit.can(0, y + 0.355, 0, 0.032, 0.07, '#2a5fa8', 'y', PLASTIC);
  kit.can(0, y + 0.405, 0, 0.014, 0.035, SILVER, 'y', STEEL);
  // The indicator strip: the colour that acid, neutral or alkaline water turns the paper.
  kit.box(0, y + 0.02, 0.06, 0.16, 0.075, 0.016, WHITE, PLASTIC);
  const strip = kit.box(0, y + 0.02, 0.071, 0.125, 0.045, 0.006, '#6cb35a', { rounded: false });
  light(kit, 0, y + 0.36, 0.034, 0.009);
  kit.each(({ env, live }) => {
    const ph = number(env.ph, 7),
      at = clamp(ph / 14) * (PH_COLOURS.length - 1),
      i = Math.min(PH_COLOURS.length - 2, Math.floor(at));
    strip.color = live && ph >= 0 ? blendHex(PH_COLOURS[i], PH_COLOURS[i + 1], at - i) : '#d5d3ca';
  });
}
function leakPuck(kit) {
  kit.can(0, 0.026, 0, 0.115, 0.036, WHITE, 'y', PLASTIC);
  kit.can(0, 0.047, 0, 0.09, 0.008, '#dad9d2', 'y', PLASTIC);
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.5;
    kit.can(Math.sin(a) * 0.1, 0.006, Math.cos(a) * 0.1, 0.016, 0.012, GOLD, 'y', STEEL);
  }
  light(kit, 0, 0.055, 0, 0.018);
  const puddle = kit.ball(0.1, 0.006, 0.08, [0.1, 0.012, 0.08], '#7cc3e6', {
    surface: 'plain',
    roughness: 0.05,
    opacity: 0,
  });
  let wet = 0;
  kit.each(({ env, dt }) => {
    wet = ease(wet, env.leak ? 1 : 0, dt, 2.5);
    puddle.opacity = wet < 0.02 ? 0 : 0.62 * wet;
    puddle.size = [0.1 + wet * 0.72, 0.012, 0.08 + wet * 0.55];
  });
}
// A tilted plate of fine tracks: drops join them up.
function rainPlate(kit) {
  const tilt = [0.55, 0, 0];
  kit.can(0, -0.06, 0, 0.022, 0.16, GREY, 'y', STEEL);
  kit.box(0, 0.05, 0.02, 0.3, 0.014, 0.24, PCB_GREEN, {
    rotation: tilt,
    rounded: false,
    ...PLASTIC,
  });
  for (let i = 0; i < 9; i++)
    kit.box(-0.12 + i * 0.03, 0.058, 0.025, 0.012, 0.004, 0.2, '#d9cf9a', {
      rotation: tilt,
      rounded: false,
      ...STEEL,
    });
  light(kit, 0.02, -0.02, 0.05);
  const drops = Array.from({ length: 6 }, (_, i) =>
    kit.ball(0, 0.1, 0.02, 0.014, '#8fd0ee', {
      opacity: 0,
      surface: 'plain',
      roughness: 0.05,
      phase: i / 6,
    }),
  );
  kit.each(({ env, t, reduced }) => {
    const rain = number(env.rain);
    drops.forEach((drop, i) => {
      const way = reduced ? 1 : (t * 1.3 + drop.phase) % 1,
        x = -0.11 + ((i * 0.37) % 1) * 0.22,
        z = -0.06 + ((i * 0.61) % 1) * 0.17;
      drop.opacity = rain > i * 9 ? 0.85 : 0;
      kit.put(drop, [x, 0.075 - (z - 0.02) * 0.6 + (1 - way) * (way < 1 ? 0.4 : 0), z]);
    });
  });
}
// Three cups that the wind drives round, and a vane that swings into it.
function windStation(kit) {
  kit.can(0, 0.02, 0, 0.032, 0.09, GRAPHITE, 'y', PLASTIC);
  kit.can(0, 0.1, 0, 0.012, 0.1, SILVER, 'y', STEEL);
  kit.ball(0, 0.155, 0, 0.026, GRAPHITE, PLASTIC);
  const cups = [0, 1, 2].map((i) => ({
    a: (i * TAU) / 3,
    arm: kit.box(0, 0.155, 0, 0.17, 0.01, 0.012, SILVER, STEEL),
    cup: kit.add('sphere', [0, 0.155, 0], [0.085, 0.085, 0.05], GRAPHITE, PLASTIC),
    hollow: kit.add('sphere', [0, 0.155, 0], [0.068, 0.068, 0.02], '#5b666c', PLASTIC),
  }));
  kit.rod([0, -0.1, 0], [0.24, -0.1, 0], 0.01, SILVER, STEEL);
  kit.can(0.24, -0.06, 0, 0.012, 0.09, SILVER, 'y', STEEL);
  const vane = kit.box(0.24, -0.01, 0.05, 0.007, 0.085, 0.11, '#e2502f', { rounded: false }),
    nose = kit.rod([0.24, -0.01, 0], [0.24, -0.01, -0.12], 0.007, SILVER, STEEL);
  light(kit, 0, 0.02, 0.034);
  let turn = 0,
    swing = 0;
  kit.each(({ env, dt, t, reduced }) => {
    const wind = clamp(number(env.wind) / 60, 0, 1.5);
    if (!reduced) {
      turn = (turn + dt * (wind ? 0.5 + wind * 13 : 0)) % TAU;
      swing = 0.5 + Math.sin(t * 0.5) * 0.35 * wind + Math.sin(t * 2.3) * 0.08 * wind;
    }
    for (const { a, arm, cup, hollow } of cups) {
      const at = a + turn,
        s = Math.sin(at),
        c = Math.cos(at);
      kit.put(arm, [s * 0.09, 0.155, c * 0.09], [0, at + Math.PI / 2, 0]);
      kit.put(cup, [s * 0.185, 0.155, c * 0.185], [0, at + Math.PI / 2, 0]);
      kit.put(
        hollow,
        [s * 0.185 - c * 0.02, 0.155, c * 0.185 + s * 0.02],
        [0, at + Math.PI / 2, 0],
      );
    }
    const s = Math.sin(swing),
      c = Math.cos(swing);
    kit.put(vane, [0.24 + s * 0.09, -0.01, c * 0.09], [0, swing, 0]);
    kit.put(nose, [0.24 - s * 0.06, -0.01, -c * 0.06], [Math.PI / 2, 0, -swing]);
  });
}
// A camera that watches the whole sky through a glass dome.
function skyCamera(kit) {
  kit.can(0, 0.03, 0, 0.12, 0.07, WHITE, 'y', PLASTIC);
  kit.can(0, 0.072, 0, 0.1, 0.014, '#15181a', 'y', { roughness: 0.2 });
  kit.can(0, 0.09, 0, 0.032, 0.03, GRAPHITE, 'y', PLASTIC);
  kit.ball(0, 0.108, 0, 0.026, '#22426a', { roughness: 0.05 });
  kit.ball(0, 0.078, 0, [0.19, 0.17, 0.19], '#dff1f7', { ...GLASS, opacity: 0.26 });
  light(kit, 0.06, 0.03, 0.105);
}
// A small radio box with an aerial: readings that come over the network, not from a wire.
const receiver = (face) => (kit, device) => {
  housing(kit, 0.24, 0.17, 0.06, GRAPHITE);
  kit.can(0.09, 0.19, 0.03, 0.009, 0.22, '#15181a', 'y', RUBBER);
  kit.ball(0.09, 0.3, 0.03, 0.013, '#15181a', RUBBER);
  const waves = [1, 2, 3].map((i) =>
    kit.hoop(0.09, 0.3, 0.03, 0.035 * i, '#69c7ff', { opacity: 0, surface: 'plain' }),
  );
  kit.each(({ live, t, reduced, sensing }) =>
    waves.forEach((wave, i) => {
      wave.opacity =
        live && sensing
          ? 0.12 + (reduced ? 0.2 : 0.35 * Math.max(0, Math.sin(t * 3 - i * 1.1)))
          : 0;
    }),
  );
  light(kit, -0.095, -0.062, 0.072, 0.008);
  face(kit, device);
};
const figures = (value, count, color) => (kit) => {
  kit.box(-0.015, 0.01, 0.071, 0.19, 0.1, 0.004, '#0e0f10', { rounded: false, roughness: 0.12 });
  const show = digits(kit, { x: -0.015, y: 0.01, z: 0.075, count, color, height: 0.076 });
  kit.each(({ env, live }) => {
    const v = value(env);
    show(Number.isFinite(v) ? Math.round(v) : '-', live);
  });
};
function validFlag(kit) {
  kit.box(-0.015, 0.01, 0.071, 0.19, 0.1, 0.004, '#0e0f10', { rounded: false, roughness: 0.12 });
  const tick = [
      kit.box(-0.045, 0.0, 0.076, 0.045, 0.013, 0.004, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, -0.8 * kit.hand],
      }),
      kit.box(0.0, 0.014, 0.076, 0.085, 0.013, 0.004, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, 0.8 * kit.hand],
      }),
    ],
    cross = [1, -1].map((s) =>
      kit.box(-0.015, 0.01, 0.076, 0.085, 0.013, 0.004, GRAPHITE, {
        rounded: false,
        rotation: [0, 0, s * 0.785],
      }),
    );
  if (kit.hand < 0) {
    kit.put(tick[0], [0.015, 0.0, 0.076]);
    kit.put(tick[1], [-0.03, 0.014, 0.076]);
  }
  kit.each(({ env, live }) => {
    const good = !!env.dataOk;
    for (const p of tick) {
      glow(p, live && good ? 0.9 : 0, '#5fd38a');
      p.opacity = live && good ? 1 : 0;
    }
    for (const p of cross) {
      glow(p, live && !good ? 0.9 : 0, '#e8604c');
      p.opacity = live && !good ? 1 : 0;
    }
  });
}
function clock(kit) {
  housing(kit, 0.42, 0.18, 0.07, GRAPHITE);
  kit.box(0, 0, 0.081, 0.39, 0.13, 0.004, '#0e0f10', { rounded: false, roughness: 0.12 });
  const hours = digits(kit, { x: -0.095 * kit.hand, y: 0, z: 0.085, count: 2, height: 0.1 }),
    minutes = digits(kit, { x: 0.095 * kit.hand, y: 0, z: 0.085, count: 2, height: 0.1 }),
    dots = [-0.022, 0.022].map((y) =>
      kit.box(0, y, 0.085, 0.012, 0.012, 0.004, '#241812', { rounded: false }),
    );
  light(kit, 0.185, -0.078, 0.08, 0.007);
  kit.each(({ env, live, t, reduced }) => {
    const now = String(Math.round(number(env.clock))).padStart(4, '0');
    hours(now.slice(0, 2), live);
    minutes(now.slice(2), live);
    for (const dot of dots) glow(dot, live && (reduced || t % 2 < 1) ? 0.9 : 0, ORANGE, '#241812');
  });
}
// Two halves that touch when the door is shut; the magnet moves away as it opens.
function doorContact(kit) {
  kit.box(-0.045, 0, 0.026, 0.075, 0.24, 0.045, WHITE, PLASTIC);
  kit.box(-0.045, 0.085, 0.05, 0.05, 0.012, 0.004, '#c4c3bb', { rounded: false });
  const magnet = [
    kit.box(0.045, 0, 0.026, 0.05, 0.24, 0.045, WHITE, PLASTIC),
    kit.box(0.045, 0, 0.05, 0.022, 0.15, 0.004, '#c8412c', { rounded: false }),
  ];
  light(kit, -0.045, -0.085, 0.052, 0.009);
  let apart = 0;
  kit.each(({ env, dt }) => {
    apart = ease(apart, env.door ? 1 : 0, dt);
    kit.put(magnet[0], [0.045 + apart * 0.13, 0, 0.026]);
    kit.put(magnet[1], [0.045 + apart * 0.13, 0, 0.05]);
  });
}
// The post a bicycle's wheel is pushed into.
function dockPost(kit) {
  for (const x of [-0.075, 0.075]) kit.box(x, 0.36, 0, 0.05, 0.72, 0.2, '#3a6f8f', PLASTIC);
  kit.box(0, 0.05, 0, 0.26, 0.1, 0.32, GRAPHITE, PLASTIC);
  kit.box(0, 0.755, 0, 0.21, 0.07, 0.22, GRAPHITE, PLASTIC);
  kit.box(0, 0.45, 0.02, 0.1, 0.05, 0.1, SILVER, STEEL);
  const latch = kit.box(0, 0.45, 0.1, 0.09, 0.03, 0.05, '#e2502f', PLASTIC),
    ring = kit.ring(0, 0.76, 0.113, 0.042, GRAPHITE, PLASTIC);
  light(kit, 0, 0.76, 0.115, 0.014);
  kit.each(({ env, live, dt }) => {
    latch.in = ease(latch.in ?? 0, env.docked ? 1 : 0, dt);
    kit.put(latch, [0, 0.45, 0.13 - latch.in * 0.08]);
    glow(ring, live ? 0.8 : 0, env.docked ? '#5fd38a' : '#69c7ff');
  });
}
// A button that goes in as it is pressed, on a plate.
const pushButton =
  ({ signal, color, plate = SILVER, collar = GRAPHITE, r = 0.062 }) =>
  (kit) => {
    housing(kit, 0.2, 0.24, 0.055, plate);
    kit.screws(0.15, 0.19, 0.068);
    kit.can(0, 0, 0.075, r + 0.022, 0.03, collar, 'z', STEEL);
    const cap = kit.can(0, 0, 0.1, r, 0.045, color, 'z', PLASTIC);
    light(kit, 0.068, 0.088, 0.068, 0.009);
    kit.each(({ env, live, dt }) => {
      cap.in = ease(cap.in ?? 0, env[signal] ? 1 : 0, dt, 18);
      kit.put(cap, [0, 0, 0.1 - cap.in * 0.022]);
      cap.emission = live && env[signal] ? 0.45 : 0;
    });
  };
// A key switch: turned to arm the alarm.
function armSwitch(kit) {
  housing(kit, 0.2, 0.26, 0.06, SILVER);
  kit.screws(0.15, 0.21, 0.073);
  kit.can(0, 0.0, 0.08, 0.058, 0.03, GRAPHITE, 'z', STEEL);
  const key = [
      kit.can(0, 0, 0.11, 0.022, 0.04, GOLD, 'z', STEEL),
      kit.box(0, 0, 0.15, 0.034, 0.085, 0.012, GOLD, STEEL),
    ],
    lamps = [
      kit.can(-0.05, 0.085, 0.074, 0.014, 0.012, GRAPHITE, 'z', PLASTIC),
      kit.can(0.05, 0.085, 0.074, 0.014, 0.012, GRAPHITE, 'z', PLASTIC),
    ];
  light(kit, 0, -0.095, 0.074, 0.009);
  kit.each(({ env, live, dt }) => {
    key.turn = ease(key.turn ?? 0, env.armed ? 1 : 0, dt, 10);
    kit.put(key[1], null, [0, 0, -key.turn * (Math.PI / 2)]);
    glow(lamps[0], live && !env.armed ? 0.9 : 0, '#5fd38a');
    glow(lamps[1], live && env.armed ? 0.9 : 0, '#e8604c');
  });
}
function emergencySwitch(kit) {
  housing(kit, 0.21, 0.24, 0.075, '#f0bd1f');
  kit.ring(0, 0, 0.09, 0.083, '#1b1d1e', PLASTIC);
  kit.can(0, 0, 0.1, 0.04, 0.04, GRAPHITE, 'z', PLASTIC);
  const cap = kit.ball(0, 0, 0.135, [0.15, 0.15, 0.07], '#d0261c', { roughness: 0.3 }),
    stem = kit.can(0, 0, 0.125, 0.074, 0.02, '#b01f16', 'z', PLASTIC);
  light(kit, 0.075, 0.09, 0.09, 0.01);
  kit.each(({ env, live, t, dt, reduced }) => {
    cap.in = ease(cap.in ?? 0, env.emergency ? 1 : 0, dt, 18);
    kit.put(cap, [0, 0, 0.135 - cap.in * 0.024]);
    kit.put(stem, [0, 0, 0.125 - cap.in * 0.024]);
    cap.emission = live && env.emergency ? (reduced ? 0.5 : 0.35 + 0.3 * Math.sin(t * 9)) : 0;
  });
}
function crossingButton(kit) {
  housing(kit, 0.19, 0.36, 0.09, '#e8b21c');
  kit.box(0, 0.1, 0.103, 0.14, 0.075, 0.006, '#141617', { rounded: false });
  const wait = [-0.04, 0, 0.04].map((x) =>
    kit.box(x, 0.1, 0.108, 0.028, 0.03, 0.004, GRAPHITE, { rounded: false }),
  );
  kit.can(0, -0.06, 0.1, 0.066, 0.02, GRAPHITE, 'z', PLASTIC);
  const cap = kit.ball(0, -0.06, 0.108, [0.1, 0.1, 0.045], SILVER, STEEL);
  light(kit, 0.065, -0.145, 0.102, 0.009);
  kit.each(({ env, live, dt }) => {
    cap.in = ease(cap.in ?? 0, env.pedRequest ? 1 : 0, dt, 18);
    kit.put(cap, [0, -0.06, 0.108 - cap.in * 0.014]);
    for (const lamp of wait) glow(lamp, live && env.pedRequest ? 0.95 : 0, '#ffb23a');
  });
}
// A knob over a scale; its pointer stands at the reading.
function dial(kit) {
  housing(kit, 0.24, 0.24, 0.05, WHITE);
  for (let i = 0; i <= 10; i++) {
    const a = ((-135 + i * 27) * Math.PI) / 180;
    kit.box(
      Math.sin(a) * 0.094 * kit.hand,
      Math.cos(a) * 0.094,
      0.062,
      0.005,
      i % 5 ? 0.012 : 0.02,
      0.003,
      GRAPHITE,
      {
        rounded: false,
        rotation: [0, 0, -a * kit.hand],
      },
    );
  }
  kit.can(0, 0, 0.066, 0.075, 0.014, GRAPHITE, 'z', PLASTIC);
  kit.can(0, 0, 0.09, 0.06, 0.05, '#3a4044', 'z', PLASTIC);
  const pointer = kit.box(0, 0.035, 0.117, 0.01, 0.042, 0.005, ORANGE, { rounded: false });
  light(kit, 0.095, -0.1, 0.062, 0.008);
  let shown = null;
  kit.each(({ env, dt }) => {
    const now = ((-135 + clamp(number(env.pot) / 100) * 270) * Math.PI) / 180;
    shown = shown === null ? now : ease(shown, now, dt, 12);
    const a = shown * kit.hand;
    kit.put(pointer, [Math.sin(a) * 0.036, Math.cos(a) * 0.036, 0.117], [0, 0, -a]);
  });
}
// Bolted to the machine; it shakes with it.
function vibrationPuck(kit) {
  kit.box(0, 0, 0.014, 0.26, 0.2, 0.024, GREY, STEEL);
  kit.screws(0.21, 0.15, 0.028);
  const puck = [
      kit.can(0, 0, 0.06, 0.068, 0.075, '#3a6f8f', 'z', PLASTIC),
      kit.can(0, 0, 0.1, 0.058, 0.008, SILVER, 'z', STEEL),
    ],
    waves = [0.085, 0.11].map((r) =>
      kit.hoop(0, 0, 0.055, r, ORANGE, { opacity: 0, surface: 'plain' }),
    );
  light(kit, 0.1, -0.075, 0.03, 0.009);
  kit.each(({ env, live, t, reduced, sensing }) => {
    const shake = clamp(number(env.vibration) / 100);
    const x = reduced ? 0 : Math.sin(t * 61) * 0.007 * shake,
      y = reduced ? 0 : Math.sin(t * 47 + 1) * 0.006 * shake;
    kit.put(puck[0], [x, y, 0.06]);
    kit.put(puck[1], [x, y, 0.1]);
    waves.forEach((w, i) => (w.opacity = live && sensing ? shake * (0.75 - i * 0.3) : 0));
  });
}
// A fan draws the room's air through it, dust and all.
function dustSensor(kit) {
  housing(kit, 0.24, 0.24, 0.08, '#3a4044');
  kit.can(-0.045, 0.02, 0.092, 0.066, 0.008, '#101213', 'z', PLASTIC);
  const blades = [0, 1, 2].map((i) =>
    kit.box(-0.045, 0.02, 0.097, 0.11, 0.022, 0.005, GREY, {
      rounded: false,
      rotation: [0, 0, (i * Math.PI) / 3],
    }),
  );
  kit.ring(-0.045, 0.02, 0.099, 0.068, GREY, PLASTIC);
  kit.can(0.075, 0.055, 0.1, 0.022, 0.04, SILVER, 'z', STEEL);
  light(kit, 0.08, -0.085, 0.092, 0.009);
  const motes = Array.from({ length: 9 }, (_, i) =>
    kit.ball(0, 0, 0.2, 0.007 + (i % 3) * 0.002, '#c9b48e', { opacity: 0, surface: 'plain' }),
  );
  let turn = 0;
  kit.each(({ env, live, dt, t, reduced }) => {
    if (live && !reduced) turn = (turn + dt * 14) % TAU;
    blades.forEach((b, i) => kit.put(b, null, [0, 0, turn + (i * Math.PI) / 3]));
    motes.forEach((mote, i) => {
      const way = reduced ? 0.5 : (t * 0.16 + i * 0.37) % 1,
        a = i * 2.4 + t * (reduced ? 0 : 0.4),
        wide = 0.05 + (1 - way) * 0.24;
      mote.opacity = number(env.dust) > i * 10 ? 0.75 : 0;
      kit.put(mote, [
        -0.045 + Math.sin(a) * wide,
        0.02 + Math.cos(a) * wide,
        0.11 + (1 - way) * 0.42,
      ]);
    });
  });
}
function soundSensor(kit) {
  board(kit, 0.2, 0.28);
  kit.can(0, 0.055, 0.06, 0.055, 0.07, SILVER, 'z', STEEL);
  kit.can(0, 0.055, 0.096, 0.046, 0.006, '#15181a', 'z', RUBBER);
  kit.box(0.055, -0.03, 0.04, 0.04, 0.04, 0.03, '#2f6fbf', PLASTIC);
  const bars = Array.from({ length: 7 }, (_, i) =>
    kit.box(-0.075 + i * 0.019, -0.095, 0.031, 0.013, 0.03, 0.005, GRAPHITE, { rounded: false }),
  );
  light(kit, 0.078, -0.12, 0.031, 0.007);
  kit.each(({ env, live, t, reduced }) => {
    const loud =
      clamp(number(env.sound) / 100) *
      (reduced ? 1 : 0.88 + 0.12 * Math.sin(t * 13) * Math.sin(t * 5.3));
    bars.forEach((bar, i) =>
      glow(
        bar,
        live && loud * 7 > i + 0.2 ? 0.9 : 0,
        i > 5 ? '#e8604c' : i > 3 ? '#f0a73a' : '#5fd38a',
      ),
    );
  });
}
// A beam between two short posts; what stands in it stops the light.
const lightBeam = (signal) => (kit) => {
  const half = 0.3,
    y = 0.52;
  for (const s of [-1, 1]) {
    kit.can(s * half, 0.012, 0, 0.07, 0.024, GRAPHITE, 'y', PLASTIC);
    kit.can(s * half, y / 2, 0, 0.02, y, GREY, 'y', STEEL);
    kit.box(s * half, y + 0.04, 0, 0.075, 0.15, 0.09, GRAPHITE, PLASTIC);
    kit.can(s * (half - 0.04), y + 0.04, 0, 0.026, 0.016, '#c8412c', 'x', { roughness: 0.15 });
  }
  const beam = [0, 1].map(() =>
    kit.can(0, y + 0.04, 0, 0.006, 0.4, '#ff4b33', 'x', { opacity: 0, emission: 1 }),
  );
  light(kit, half, y + 0.135, 0, 0.014);
  kit.each(({ env, live }) => {
    // Whole, or cut short in the middle where someone stands.
    const span = half - 0.05,
      reach = env[signal] ? span * 0.8 : span * 2;
    beam[0].size[1] = reach;
    kit.put(beam[0], [-span + reach / 2, y + 0.04, 0]);
    beam[0].opacity = live ? 0.9 : 0;
    beam[1].opacity = 0;
  });
};
// A camera on a bracket, with a hood against the sun.
function camera(kit) {
  kit.box(0, 0, 0.012, 0.1, 0.13, 0.022, WHITE, PLASTIC);
  kit.rod([0, 0, 0.02], [0, 0.05, 0.1], 0.018, WHITE, PLASTIC);
  const tilt = 0.2,
    s = Math.sin(tilt),
    c = Math.cos(tilt),
    on = (d, up = 0) => [0, 0.07 - s * d + c * up, 0.1 + c * d + s * up];
  kit.rod(on(-0.08), on(0.17), 0.055, WHITE, PLASTIC);
  kit.rod(on(0.168), on(0.178), 0.05, '#101213', { roughness: 0.15 });
  kit.rod(on(0.175), on(0.185), 0.022, '#22426a', { roughness: 0.05 });
  kit.add('box', on(0.05, 0.062), [0.135, 0.012, 0.32], '#dddcd5', {
    rotation: [tilt, 0, 0],
    ...PLASTIC,
  });
  const lamps = [-0.034, 0.034].map((x) => {
    const p = on(0.18);
    return kit.ball(x, p[1], p[2], 0.007, GRAPHITE, { emission: 0 });
  });
  light(kit, 0.035, 0.045, 0.024, 0.008);
  kit.each(({ live }) => lamps.forEach((lamp) => glow(lamp, live ? 0.6 : 0, '#d0342a')));
}
// A round detector for a room: its ring shows whether anyone is home.
function presence(kit) {
  kit.can(0, 0, 0.022, 0.135, 0.044, WHITE, 'z', PLASTIC);
  kit.can(0, 0, 0.048, 0.1, 0.014, '#dad9d2', 'z', PLASTIC);
  kit.ball(0, 0, 0.055, [0.1, 0.1, 0.05], '#33393d', { roughness: 0.2 });
  const ring = kit.ring(0, 0, 0.055, 0.085, GRAPHITE, PLASTIC);
  light(kit, 0, -0.112, 0.046, 0.008);
  kit.each(({ env, live }) =>
    glow(ring, live ? (env.occupied ? 0.95 : 0.25) : 0, env.occupied ? '#5fd38a' : '#69c7ff'),
  );
}
function bayDetector(kit) {
  housing(kit, 0.32, 0.2, 0.07, '#e8b21c');
  kit.box(0, 0.112, 0.085, 0.34, 0.012, 0.15, '#c4940f', PLASTIC);
  eyes(kit, 0.005, 0.03, 0.052, 0.082, '#3a4044');
  light(kit, 0, -0.075, 0.083);
  echo(kit, 0.16, (env) => (env.bay ? 1 : 2.6));
}
// Set in the ground of a parking space.
function parkingPuck(kit) {
  kit.can(0, 0.012, 0, 0.17, 0.024, '#3a4044', 'y', PLASTIC);
  kit.ball(0, 0.022, 0, [0.29, 0.07, 0.29], '#2c3033', PLASTIC);
  const ring = kit.ring(0, 0.042, 0, 0.098, GRAPHITE, { lying: true });
  light(kit, 0, 0.06, 0, 0.018);
  kit.each(({ env, live }) =>
    glow(ring, live ? 0.95 : 0, number(env.spaces) >= 1 ? '#5fd38a' : '#e8604c'),
  );
}
// A flat aerial, and the speed it reads below.
function radar(kit) {
  housing(kit, 0.3, 0.38, 0.06, '#dfe0da');
  kit.box(0, 0.075, 0.073, 0.24, 0.19, 0.008, '#50595e', PLASTIC);
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 3; k++)
      kit.box(-0.081 + i * 0.054, 0.018 + k * 0.057, 0.079, 0.036, 0.036, 0.004, GOLD, {
        rounded: false,
        ...STEEL,
      });
  kit.box(0, -0.105, 0.073, 0.24, 0.115, 0.006, '#0e0f10', { rounded: false, roughness: 0.12 });
  const show = digits(kit, { y: -0.105, z: 0.078, count: 3, height: 0.085 });
  light(kit, 0.13, -0.175, 0.072, 0.007);
  kit.each(({ env, live }) => show(Math.round(number(env.speed)), live));
}
function batteryPack(kit) {
  housing(kit, 0.2, 0.34, 0.1, '#3a4044');
  kit.can(0, 0.19, 0.06, 0.035, 0.03, SILVER, 'y', STEEL);
  kit.box(0, 0, 0.111, 0.14, 0.26, 0.004, '#101213', { rounded: false });
  const cells = Array.from({ length: 5 }, (_, i) =>
    kit.box(0, -0.1 + i * 0.05, 0.115, 0.115, 0.036, 0.005, GRAPHITE, { rounded: false }),
  );
  light(kit, 0.082, 0.15, 0.112, 0.008);
  kit.each(({ env, live }) => {
    const charge = number(env.battery, 50);
    cells.forEach((cell, i) =>
      glow(
        cell,
        live && charge > i * 20 + 2 ? 0.85 : 0,
        charge < 20 ? '#e8604c' : charge < 45 ? '#f0a73a' : '#5fd38a',
      ),
    );
  });
}

// ---- Offered only by the World Builder -------------------------------------------------------------
// A smoke detector as on a ceiling: vents all round, a test button and a light that warns.
function smokeDetector(kit) {
  kit.can(0, 0, 0.018, 0.15, 0.036, '#dcdbd4', 'z', PLASTIC);
  kit.can(0, 0, 0.05, 0.132, 0.03, '#4a5256', 'z', RUBBER);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    kit.box(Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0.05, 0.016, 0.012, 0.03, WHITE, {
      rounded: false,
      rotation: [0, 0, -a],
    });
  }
  kit.can(0, 0, 0.072, 0.14, 0.018, WHITE, 'z', PLASTIC);
  kit.can(0, 0, 0.084, 0.1, 0.012, '#f3f2ec', 'z', PLASTIC);
  kit.can(0, -0.035, 0.092, 0.03, 0.01, '#c9ced1', 'z', PLASTIC);
  const lamp = kit.ball(0, 0.045, 0.092, 0.014, '#6b2a24', { emission: 0 });
  kit.record.face = lamp;
  kit.each(({ env, live, t, reduced }) => {
    const smoky = number(env.dust) > 40;
    glow(
      lamp,
      !live ? 0 : smoky ? (reduced || Math.sin(t * 9) > 0 ? 1 : 0.15) : 0.25,
      smoky ? '#ff3b28' : '#5fd38a',
      '#6b2a24',
    );
  });
}
// The gas sensor of the workshop kits: a steel gauze cap on a blue board, warm while it measures.
function gasSensor(kit) {
  board(kit, 0.24, 0.32);
  kit.can(0, 0.04, 0.045, 0.085, 0.035, '#b9793f', 'z', PLASTIC);
  kit.can(0, 0.04, 0.085, 0.078, 0.05, SILVER, 'z', STEEL);
  const gauze = kit.can(0, 0.04, 0.112, 0.062, 0.008, '#7d878c', 'z', STEEL);
  for (const k of [-2, -1, 0, 1, 2]) {
    const long = 2 * 0.06 * Math.sqrt(1 - (k * 0.36) ** 2);
    kit.box(k * 0.022, 0.04, 0.118, 0.004, long, 0.003, '#dfe3e4', { rounded: false });
    kit.box(0, 0.04 + k * 0.022, 0.118, long, 0.004, 0.003, '#dfe3e4', { rounded: false });
  }
  kit.box(0.075, -0.095, 0.04, 0.045, 0.045, 0.03, '#2f6fbf', PLASTIC);
  kit.can(0.075, -0.095, 0.058, 0.012, 0.008, GOLD, 'z', STEEL);
  light(kit, -0.08, -0.1, 0.034, 0.009);
  kit.each(({ env, live }) => {
    const level = clamp(number(env.dust) / 100);
    glow(gauze, live ? 0.15 + level * 0.75 : 0, level > 0.4 ? '#ff7a3a' : '#c98a5a', '#7d878c');
  });
}
// A door keypad: four rows of four keys under a strip that turns green once the code is right.
function keypad(kit) {
  housing(kit, 0.28, 0.38, 0.05, '#3a4044');
  const strip = kit.box(0, 0.152, 0.064, 0.22, 0.03, 0.006, GRAPHITE, { rounded: false });
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      const letter = col === 3,
        sign = row === 3 && col !== 1 && !letter,
        x = kit.hand * (col - 1.5) * 0.062,
        y = 0.098 - row * 0.068;
      kit.box(x, y, 0.068, 0.05, 0.052, 0.018, letter || sign ? '#c0392b' : '#e9e8e2', PLASTIC);
      if (!letter && !sign)
        digits(kit, { x, y, z: 0.079, count: 1, height: 0.03, color: '#20262a' })(
          row === 3 ? 0 : row * 3 + col + 1,
        );
      else
        kit.box(x, y, 0.079, 0.022, 0.006, 0.003, '#f4f2ea', { rounded: false, surface: 'plain' });
    }
  kit.record.face = strip;
  kit.each(({ env, live }) =>
    glow(strip, live ? (env.pressed ? 1 : 0.35) : 0, env.pressed ? '#5fd38a' : '#e8604c', GRAPHITE),
  );
}
// A card reader, its rings lighting up as a card is held to it.
function cardReader(kit) {
  housing(kit, 0.24, 0.34, 0.05, '#262b2e');
  const rings = [0.03, 0.055, 0.08].map((r) => kit.ring(0, 0.045, 0.064, r, GRAPHITE, PLASTIC));
  const lamp = kit.box(0, -0.115, 0.063, 0.15, 0.018, 0.006, GRAPHITE, { rounded: false });
  kit.record.face = lamp;
  const card = kit.box(0.02, 0.03, 0.17, 0.2, 0.125, 0.006, '#f2f1ea', { opacity: 0 }),
    stripe = kit.box(0.02, 0.066, 0.174, 0.2, 0.028, 0.002, '#ff8a2a', {
      opacity: 0,
      rounded: false,
    });
  kit.each(({ env, live, t, reduced }) => {
    const read = !!env.docked;
    card.opacity = stripe.opacity = read ? 1 : 0;
    rings.forEach((ring, i) =>
      glow(
        ring,
        !live ? 0 : read ? 0.9 : reduced ? 0.3 : 0.2 + 0.35 * Math.max(0, Math.sin(t * 2.4 - i)),
        read ? '#5fd38a' : '#69c7ff',
        GRAPHITE,
      ),
    );
    glow(lamp, live ? 0.8 : 0, read ? '#5fd38a' : '#69c7ff', GRAPHITE);
  });
}

const wall = (build) => ({ wants: 'wall', build }),
  post = (build) => ({ wants: 'post', build }),
  mast = (build) => ({ wants: 'mast', build }),
  floor = (build, half) => ({ wants: 'floor', half, build });
export const INPUTS = {
  pir: wall(motionSensor),
  pir2: wall(motionSensor),
  occupancy: wall(presence),
  ultra: post(ultrasonic),
  baySensor: post(bayDetector),
  spaceSensor: floor(parkingPuck),
  queue: post(camera),
  queue2: post(camera),
  speed: post(radar),
  ldr: post(lightSensor),
  temp: wall(climate(WHITE, '#6f7a80')),
  humidity: wall(climate('#3f87c9', '#1f4f80')),
  outside: mast(weatherShelter),
  motorTemp: wall(meter({ value: (env) => number(env.motorTemp), extra: probe })),
  soil: { wants: 'soil', build: soilProbe('soil') },
  soil2: { wants: 'soil', build: soilProbe('soil2') },
  level: floor(levelGauge('tank')),
  tank2: floor(levelGauge('tank2')),
  pond: floor(levelGauge('pond', 5)),
  flow: floor(flowMeter, 0.42),
  turbidity: floor(turbiditySensor, 0.42),
  ph: floor(phProbe, 0.42),
  leak: floor(leakPuck),
  rain: mast(rainPlate),
  wind: mast(windStation),
  cloud: mast(skyCamera),
  forecast: wall(receiver(figures((env) => number(env.forecast, NaN), 3, '#69c7ff'))),
  dataAge: wall(receiver(figures((env) => number(env.dataAge, NaN), 3, ORANGE))),
  dataOk: wall(receiver(validFlag)),
  clock: wall(clock),
  door: wall(doorContact),
  dock: floor(dockPost),
  button: wall(armSwitch),
  pushButton: post(pushButton({ signal: 'pressed', color: '#2f6fbf' })),
  pushButton2: post(pushButton({ signal: 'pressed2', color: '#3f9a5c' })),
  resetButton: wall(pushButton({ signal: 'reset', color: '#e9e8e2', plate: '#3a4044' })),
  emergencyButton: wall(emergencySwitch),
  walkButton: post(crossingButton),
  pot: wall(dial),
  vibration: wall(vibrationPuck),
  dust: wall(dustSensor),
  sound: wall(soundSensor),
  entryBeam: floor(lightBeam('entry')),
  exitBeam: floor(lightBeam('exit')),
  battery: wall(batteryPack),
  solar: wall(
    meter({ value: (env) => number(env.solar), count: 4, wide: 0.36, extra: solarPanel }),
  ),
  load: wall(
    meter({ value: (env) => number(env.load), count: 4, wide: 0.36, extra: currentClamp }),
  ),
  smoke: wall(smokeDetector),
  gas: wall(gasSensor),
  keypad: wall(keypad),
  rfid: wall(cardReader),
};

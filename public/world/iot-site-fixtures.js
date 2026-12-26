// What stands in each of the town's outdoor work areas (iot-sites.js) and answers the devices the
// technician installs there: lamps that light, lids that lift, water that runs. Each is built in the
// right-hand half of its pad, in the pad's own frame (x to the right, z towards the pavement), and
// gives back { update, lamps, depth }: how far it comes forward from the back of the pad.
//
// update({ on, env, t, dt, reduced }): `on(...ids)` is how far on, 0 to 1, the strongest of those
// devices is told to be. Without a program nothing here moves but the weather and the readings.
import { digits, glow, GLASS, hoopSize, PLASTIC, RUBBER, STEEL, TAU } from './device-kit.js';

const TIMBER = { surface: 'timber' },
  STONE = { surface: 'stone' },
  WATER = { surface: 'water', roughness: 0.12 },
  PLAIN = { surface: 'plain' };
const GREY = '#5b666c',
  DARK = '#2f373b',
  WARM = '#ffe4a0',
  AMBER = '#f28c28',
  RED = '#ee2f1d',
  GREEN = '#1ec466';
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
// Moves towards what it is told to be, `speed` a second.
const toward = (from, to, dt, speed, reduced) =>
  reduced ? to : from + clamp(to - from, -dt * speed, dt * speed);
// A lamp's pool of light on the ground.
const pool = (kit, x, z, r = 3) =>
  kit.add('sphere', [x, 0.03, z], [r, 0.025, r], WARM, { opacity: 0 });
const light = (lamp, level, colour = WARM, dark = '#d8d4c6') => {
  lamp.color = level > 0.02 ? colour : dark;
  lamp.emission = level;
};
// Drops falling or thrown along a path: p(k) gives where a drop is, k from 0 to 1.
function drops(kit, n, size, path, colour = '#bfe6ea') {
  const list = Array.from({ length: n }, () =>
    kit.add('sphere', [0, 0.5, 0], [size, size * 1.6, size], colour, { ...WATER, opacity: 0 }),
  );
  return (level, t, reduced) =>
    list.forEach((drop, i) => {
      const k = reduced ? i / n : (t * 1.6 + i / n) % 1;
      kit.put(drop, path(k, i));
      drop.opacity = level > 0.02 ? 0.85 : 0;
    });
}
const leafBall = (kit, x, y, z, r, colour) => kit.ball(x, y, z, r, colour, { leaves: true });

export const FIXTURES = {
  // Lamps along a footpath.
  lights(kit) {
    const lamps = [0.45, 1.45, 2.4].map((x) => {
      const z = -1.15;
      kit.can(x, 0.05, z, 0.12, 0.1, DARK, 'y', PLASTIC);
      kit.can(x, 1.35, z, 0.045, 2.6, DARK, 'y', STEEL);
      kit.can(x, 2.66, z, 0.13, 0.04, DARK, 'y', PLASTIC);
      kit.add('cone', [x, 3.08, z], [0.36, 0.16, 0.36], DARK, PLASTIC);
      return {
        head: kit.add('cylinder', [x, 2.84, z], [0.2, 0.32, 0.2], '#d8d4c6', { roughness: 0.2 }),
        pool: pool(kit, x, z + 0.7, 3.4),
      };
    });
    return {
      lamps: lamps.map((l) => l.head),
      update({ on }) {
        const level = on('streetLight', 'led', 'porch', 'lightB');
        for (const l of lamps) {
          light(l.head, level);
          l.pool.opacity = 0.16 * level;
        }
      },
    };
  },
  // Three bins that fill up, with lids on a motor.
  recycling(kit) {
    const bins = [
      [0.52, '#3f6f8c'],
      [1.42, '#5c7f58'],
      [2.32, '#c79a3c'],
    ].map(([x, colour]) => {
      const z = -1.05;
      kit.box(x, 0.52, z, 0.72, 0.94, 0.7, colour, { ...PLASTIC, bevel: 0.05 });
      kit.box(x, 0.98, z, 0.78, 0.07, 0.76, DARK, PLASTIC);
      kit.box(x, 0.6, z + 0.36, 0.34, 0.34, 0.02, '#f2efe4', PLAIN);
      const heap = kit.add('sphere', [x, 0.86, z], [0.6, 0.3, 0.56], '#8f8b80', PLASTIC),
        lid = kit.box(x, 1.05, z, 0.76, 0.06, 0.74, colour, PLASTIC);
      return { x, z, heap, lid, mark: kit.ball(x, 0.6, z + 0.375, [0.18, 0.18, 0.02], colour) };
    });
    let open = 0;
    return {
      update({ on, env, dt, reduced }) {
        open = toward(open, on('servo', 'motor'), dt, 0.9, reduced);
        // The nearer the rubbish is to the sensor in the lid, the fuller the bin.
        const full = clamp(1 - (env.distance ?? 100) / 90),
          turn = -open * 1.35;
        for (const b of bins) {
          kit.put(b.heap, [b.x, 0.72 + full * 0.28, b.z]);
          kit.put(
            b.lid,
            [b.x, 1.04 - Math.sin(turn) * 0.37, b.z - 0.37 + Math.cos(turn) * 0.37],
            [turn, 0, 0],
          );
        }
      },
    };
  },
  // A charging post and a small car plugged in to it.
  charging(kit) {
    const x = 0.45,
      z = -1.15;
    kit.box(x, 0.8, z, 0.46, 1.6, 0.32, '#e9e8e2', { ...PLASTIC, bevel: 0.06 });
    kit.box(x, 1.64, z, 0.5, 0.08, 0.36, DARK, PLASTIC);
    kit.box(x, 1.2, z + 0.165, 0.34, 0.44, 0.02, '#1f272b', { ...PLAIN, roughness: 0.2 });
    const bars = Array.from({ length: 5 }, (_, i) =>
        kit.box(x, 1.05 + i * 0.075, z + 0.18, 0.24, 0.05, 0.012, '#3a4a42', PLAIN),
      ),
      cx = 1.75,
      cz = -0.62,
      paint = '#4f7f9a';
    // The car, seen from the pavement: its nose towards the post's side of the pad.
    kit.box(cx, 0.5, cz, 1.24, 0.44, 1.92, paint, { ...PLASTIC, bevel: 0.12 });
    kit.box(cx, 0.9, cz - 0.12, 1.08, 0.44, 1.12, '#2a3a42', { ...GLASS, opacity: 0.85 });
    kit.box(cx, 1.14, cz - 0.12, 1.02, 0.07, 0.98, paint, { ...PLASTIC, bevel: 0.03 });
    for (const side of [-1, 1]) {
      for (const end of [-0.6, 0.6]) {
        kit.can(cx + side * 0.58, 0.27, cz + end, 0.25, 0.16, '#23282a', 'x', RUBBER);
        kit.can(cx + side * 0.67, 0.27, cz + end, 0.13, 0.02, '#b7bfc2', 'x', STEEL);
      }
      kit.ball(cx + side * 0.42, 0.56, cz + 0.95, [0.22, 0.12, 0.05], '#f4efda', PLAIN);
      kit.ball(cx + side * 0.42, 0.56, cz - 0.95, [0.2, 0.1, 0.05], '#a83a2e', PLAIN);
    }
    kit.box(cx, 0.34, cz + 0.96, 0.44, 0.1, 0.03, '#f2efe4', PLAIN);
    // The cable, slack between the two.
    const from = [x + 0.24, 1.0, z + 0.05],
      to = [cx - 0.63, 0.72, cz - 0.55],
      cable = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      cable.push(
        from.map((v, a) => v + (to[a] - v) * k - (a === 1 ? 0.42 * Math.sin(Math.PI * k) : 0)),
      );
    }
    for (let i = 1; i < cable.length; i++)
      kit.rod(cable[i - 1], cable[i], 0.022, '#20262a', RUBBER);
    const plug = kit.ball(to[0], to[1], to[2], 0.055, GREY, PLASTIC);
    return {
      depth: 1.85,
      update({ on, env, t, reduced }) {
        const going = on('charger') > 0,
          charge = clamp((env.battery ?? 80) / 100),
          lit = Math.max(1, Math.round(charge * 5)),
          run = reduced ? 5 : lit + (Math.floor(t * 2.2) % (6 - lit || 1));
        bars.forEach((bar, i) =>
          glow(bar, going ? (i < run ? 0.9 : 0.12) : i < lit ? 0.25 : 0, GREEN, '#3a4a42'),
        );
        glow(plug, going ? 0.8 : 0, GREEN, GREY);
      },
    };
  },
  // Two raised beds of vegetables with a watering line.
  garden(kit) {
    const plants = [],
      heads = [];
    for (const x of [0.75, 2.05]) {
      const z = -0.75;
      kit.box(x, 0.2, z, 1.12, 0.4, 1.5, '#8d6a45', TIMBER);
      kit.box(x, 0.4, z, 1.0, 0.06, 1.38, '#4b3a28', { surface: 'soil' });
      for (let i = 0; i < 8; i++) {
        const px = x - 0.33 + (i % 2) * 0.66,
          pz = z - 0.5 + Math.floor(i / 2) * 0.33,
          r = 0.13 + ((i * 7) % 5) * 0.012;
        plants.push({ mesh: leafBall(kit, px, 0.52, pz, r, '#6f8f52'), p: [px, 0.43, pz], r });
        if (i % 3 === 0)
          kit.ball(px + 0.05, 0.6, pz + 0.07, 0.045, i % 2 ? '#c4453a' : '#d9a441', PLASTIC);
      }
      kit.can(x, 0.52, z, 0.014, 1.34, '#2f373b', 'z', PLASTIC);
      for (const dz of [-0.45, 0, 0.45]) heads.push([x, 0.56, z + dz]);
      for (const dz of [-0.45, 0, 0.45]) kit.ball(x, 0.55, z + dz, 0.025, AMBER, PLASTIC);
    }
    const spray = drops(kit, 30, 0.035, (k, i) => {
      const [hx, hy, hz] = heads[i % heads.length],
        a = i * 2.4;
      return [
        hx + Math.cos(a) * 0.42 * k,
        hy + Math.sin(Math.PI * k) * 0.3 - 0.1 * k,
        hz + Math.sin(a) * 0.42 * k,
      ];
    });
    return {
      depth: 1.5,
      update({ on, env, t, reduced }) {
        spray(on('valve', 'valve2', 'pump'), t, reduced);
        const dry = clamp((34 - (env.soil ?? 50)) / 30);
        for (const { mesh, p, r } of plants) {
          mesh.color = dry > 0.35 ? '#a79c5b' : '#6f8f52';
          mesh.size = [r * 2, r * (2 - dry), r * 2];
          kit.put(mesh, [p[0], p[1] + r * (0.75 - dry * 0.35), p[2]]);
        }
      },
    };
  },
  // A mast with a wind meter, a wind sock and a storm siren.
  weather(kit) {
    const x = 1.45,
      z = -1.05,
      top = 4.4;
    kit.box(x, 0.12, z, 0.8, 0.24, 0.8, '#b7b2a4', STONE);
    kit.can(x, top / 2, z, 0.05, top, '#8b979c', 'y', STEEL);
    for (const a of [0.5, 2.6, 4.7])
      kit.rod(
        [x, 2.7, z],
        [x + Math.cos(a) * 0.95, 0.05, z + Math.sin(a) * 0.45],
        0.008,
        '#8b979c',
        STEEL,
      );
    // The instrument screen: white louvres on the mast.
    kit.box(x, 1.72, z + 0.2, 0.44, 0.5, 0.34, '#efede6', PLASTIC);
    for (let i = 0; i < 5; i++)
      kit.box(x, 1.54 + i * 0.09, z + 0.375, 0.4, 0.03, 0.02, '#c9c6bc', PLASTIC);
    const cups = [0, 1, 2].map((i) => ({
        a: (i * TAU) / 3,
        arm: kit.can(x, top, z, 0.012, 0.34, GREY, 'x', STEEL),
        cup: kit.ball(x, top, z, 0.075, AMBER, PLASTIC),
      })),
      sock = [0, 1, 2, 3].map((i) =>
        kit.can(x, 3.75, z, 0.13 - i * 0.018, 0.2, i % 2 ? '#f2efe4' : '#e0662c', 'x', PLASTIC),
      );
    // Two horns, and the rings of sound they send out.
    for (const side of [-1, 1])
      kit.add('cone', [x + side * 0.24, 2.85, z], [0.26, 0.34, 0.26], '#d9d5c8', {
        ...PLASTIC,
        rotation: [0, 0, side * 1.57],
      });
    const rings = [0, 1, 2].map(() =>
        kit.hoop(x, 2.85, z, 0.3, AMBER, { opacity: 0, emission: 0.4, rotation: [0, 0, 1.57] }),
      ),
      beacon = kit.can(x, top + 0.24, z, 0.08, 0.16, '#6b3a34', 'y', PLASTIC);
    let turn = 0;
    return {
      lamps: [beacon],
      update({ on, env, t, dt, reduced }) {
        const wind = env.wind ?? 12;
        if (!reduced) turn += dt * (0.4 + wind * 0.16);
        for (const { a, arm, cup } of cups) {
          const b = a + turn;
          kit.put(arm, [x + Math.cos(b) * 0.17, top, z + Math.sin(b) * 0.17], [0, -b, 1.57]);
          kit.put(cup, [x + Math.cos(b) * 0.34, top, z + Math.sin(b) * 0.34]);
        }
        // The sock hangs in a calm and stands straight out in a gale.
        const droop = 1.35 * (1 - clamp(wind / 55)),
          sway = reduced ? 0 : Math.sin(t * 2.1) * 0.06;
        sock.forEach((part, i) => {
          const d = 0.16 + i * 0.19,
            down = droop + sway * (i + 1);
          kit.put(
            part,
            [x + Math.cos(down) * d, 3.75 - Math.sin(down) * d, z],
            [0, 0, 1.57 - down],
          );
        });
        const siren = on('buzzer'),
          warn = on('red', 'warningLight', 'amber', 'led');
        rings.forEach((ring, i) => {
          const k = reduced ? i / 3 : (t * 0.8 + i / 3) % 1;
          ring.size = hoopSize(0.25 + k * 1.1);
          ring.opacity = siren ? 0.55 * (1 - k) : 0;
        });
        const flash = warn * (reduced || Math.sin(t * 5) > -0.2 ? 1 : 0.15);
        light(beacon, flash, RED, '#6b3a34');
      },
    };
  },
  // A sump beside the road that fills in the rain, and a pump that clears it.
  drain(kit) {
    const x = 1.45,
      z = -0.85;
    for (const side of [-1, 1]) {
      kit.box(x + side * 0.95, 0.22, z, 0.16, 0.44, 1.3, '#a9a497', STONE);
      kit.box(x, 0.22, z + side * 0.62, 2.06, 0.44, 0.16, '#a9a497', STONE);
    }
    kit.box(x, 0.03, z, 1.8, 0.05, 1.14, '#3b3a36', PLAIN);
    const water = kit.box(x, 0.2, z, 1.76, 0.03, 1.1, '#4d8794', { ...WATER, rounded: false }),
      bars = 7;
    for (let i = 0; i < bars; i++)
      kit.box(x - 0.78 + i * 0.26, 0.45, z, 0.045, 0.03, 1.2, '#4a5358', STEEL);
    // The pump and the pipe that carries the water away to the gutter.
    kit.can(2.28, 0.68, z - 0.38, 0.16, 0.42, '#3f6f8c', 'y', PLASTIC);
    kit.can(2.28, 0.92, z - 0.38, 0.18, 0.05, DARK, 'y', PLASTIC);
    kit.rod([2.28, 0.6, z - 0.38], [2.55, 0.6, z - 0.38], 0.05, '#8b979c', STEEL);
    kit.rod([2.55, 0.6, z - 0.42], [2.55, 0.6, 0.62], 0.05, '#8b979c', STEEL);
    kit.rod([2.55, 0.62, 0.6], [2.55, 0.34, 0.74], 0.05, '#8b979c', STEEL);
    // A gauge board: how deep it is.
    kit.box(0.42, 0.75, z + 0.1, 0.05, 1.1, 0.16, '#f2efe4', PLASTIC);
    for (let i = 0; i < 6; i++)
      kit.box(0.45, 0.35 + i * 0.16, z + 0.1, 0.012, 0.025, 0.14, i > 3 ? '#b8352a' : DARK, PLAIN);
    const float = kit.box(0.46, 0.4, z + 0.1, 0.03, 0.05, 0.2, AMBER, PLASTIC),
      flow = drops(kit, 12, 0.06, (k) => [2.55, 0.32 - k * k * 0.3, 0.76 + k * 0.2], '#9fd0d8');
    let level = 0.5;
    return {
      depth: 1.4,
      update({ on, env, t, dt, reduced }) {
        level = toward(level, clamp((env.tank ?? 50) / 100), dt, 0.6, reduced);
        kit.put(water, [x, 0.08 + level * 0.33, z]);
        kit.put(float, [0.46, 0.32 + level * 0.86, z + 0.1]);
        flow(on('pump', 'valve', 'motor'), t, reduced);
      },
    };
  },
  // A wall of moss that a fan pulls the street's air through.
  air(kit) {
    const x = 1.5,
      z = -1.02;
    kit.box(x, 0.16, z, 1.7, 0.32, 0.78, '#a97f52', TIMBER);
    kit.box(x, 1.32, z, 1.56, 2.0, 0.42, '#3f4a44', PLASTIC);
    for (let i = 0; i < 24; i++) {
      const px = x - 0.62 + (i % 6) * 0.25,
        py = 0.52 + Math.floor(i / 6) * 0.25;
      leafBall(kit, px, py, z + 0.24, 0.15 + ((i * 5) % 4) * 0.008, i % 3 ? '#6b8a4c' : '#83a05c');
    }
    kit.can(x, 1.9, z + 0.22, 0.34, 0.06, DARK, 'z', PLASTIC);
    const blades = [0, 1, 2, 3].map(() =>
      kit.box(x, 1.9, z + 0.262, 0.6, 0.12, 0.014, '#aeb8bb', PLASTIC),
    );
    kit.ball(x, 1.9, z + 0.28, 0.06, GREY, PLASTIC);
    const band = kit.box(x, 2.38, z, 1.6, 0.1, 0.46, GREEN, { ...PLAIN, emission: 0.3 }),
      motes = Array.from({ length: 14 }, () => kit.ball(x, 1, z, 0.025, '#8d8779', { opacity: 0 }));
    let turn = 0,
      speed = 0;
    return {
      update({ on, env, t, dt, reduced }) {
        const dust = clamp((env.dust ?? 10) / 100);
        speed = toward(speed, on('fan', 'motor', 'ac'), dt, 0.7, reduced);
        if (!reduced) turn += dt * speed * 11;
        blades.forEach((b, i) =>
          kit.put(b, null, [0.25, 0, turn + (i * TAU) / 8 + (i % 2 ? TAU / 4 : 0)]),
        );
        const colour = dust < 0.3 ? GREEN : dust < 0.6 ? AMBER : RED;
        band.color = colour;
        band.emission = 0.35 + 0.4 * speed;
        motes.forEach((m, i) => {
          // Dust hangs about until the fan draws it in.
          const k = reduced ? i / 14 : (t * (0.05 + speed * 0.4) + i / 14) % 1,
            far = 1 - k,
            a = i * 2.1;
          kit.put(m, [
            x + Math.cos(a) * 0.9 * far,
            1.9 + Math.sin(a) * 0.7 * far,
            z + 0.3 + 1.1 * far,
          ]);
          m.opacity = dust > 0.15 ? 0.75 * dust * Math.min(1, k * 4) : 0;
        });
      },
    };
  },
  // A stall with crates of fruit under an awning that runs out.
  market(kit) {
    const x = 1.45,
      z = -0.85;
    kit.box(x, 0.8, z, 2.2, 0.08, 0.86, '#a97f52', TIMBER);
    kit.box(x, 0.4, z, 2.1, 0.76, 0.7, '#8d6a45', TIMBER);
    for (const sx of [-1.05, 1.05]) {
      kit.box(x + sx, 1.2, z - 0.42, 0.08, 2.4, 0.08, '#6f5236', TIMBER);
      kit.box(x + sx, 1.12, z + 0.42, 0.08, 2.24, 0.08, '#6f5236', TIMBER);
    }
    kit.box(x, 2.38, z - 0.4, 2.3, 0.1, 0.12, '#6f5236', TIMBER);
    [
      ['#c4453a', -0.72],
      ['#d9862c', 0],
      ['#8ba04a', 0.72],
    ].forEach(([colour, dx]) => {
      kit.box(x + dx, 0.93, z + 0.06, 0.6, 0.18, 0.56, '#b98f5e', TIMBER);
      for (let i = 0; i < 9; i++)
        kit.ball(
          x + dx - 0.18 + (i % 3) * 0.18,
          1.05 + ((i * 3) % 2) * 0.015,
          z - 0.1 + Math.floor(i / 3) * 0.17,
          0.085,
          colour,
          PLASTIC,
        );
    });
    const strips = Array.from({ length: 6 }, (_, i) =>
        kit.box(x - 0.958 + i * 0.383, 2.4, z, 0.383, 0.03, 0.3, i % 2 ? '#ddd5c2' : '#b0452f', {
          surface: 'fabric',
          roughness: 0.95,
          rounded: false,
        }),
      ),
      blades = [0, 1].map(() => kit.box(x, 2.16, z - 0.1, 0.9, 0.012, 0.1, '#6f5236', TIMBER));
    kit.can(x, 2.26, z - 0.1, 0.02, 0.2, GREY, 'y', STEEL);
    let out = 0,
      turn = 0,
      speed = 0;
    return {
      update({ on, dt, reduced }) {
        out = toward(out, on('servo', 'motor'), dt, 0.5, reduced);
        speed = toward(speed, on('fan', 'ac'), dt, 0.7, reduced);
        if (!reduced) turn += dt * speed * 9;
        blades.forEach((b, i) => kit.put(b, null, [0, turn + (i * TAU) / 4, 0]));
        // The awning unrolls forward and a little down.
        const long = 0.25 + out * 1.25,
          tilt = 0.24;
        for (const s of strips) {
          s.size[2] = long;
          const [lx] = [strips.indexOf(s) * 0.383 + x - 0.958];
          kit.put(
            s,
            [lx, 2.46 - Math.sin(tilt) * (long / 2), z - 0.42 + Math.cos(tilt) * (long / 2)],
            [tilt, 0, 0],
          );
        }
      },
    };
  },
  // A drinking fountain with a bottle under the spout.
  tap(kit) {
    const x = 1.45,
      z = -0.95;
    kit.box(x, 0.05, z + 0.1, 1.5, 0.1, 1.1, '#a9a497', STONE);
    kit.box(x, 0.62, z, 0.62, 1.1, 0.46, '#b7b2a4', { ...STONE, bevel: 0.06 });
    kit.can(x, 1.16, z + 0.1, 0.36, 0.1, '#cfd5d6', 'y', STEEL);
    kit.can(x, 1.215, z + 0.1, 0.3, 0.015, '#5e8f99', 'y', WATER);
    kit.box(x, 1.72, z - 0.18, 0.5, 1.1, 0.08, '#3f6f8c', { ...PLASTIC, bevel: 0.03 });
    kit.ball(x, 1.98, z - 0.135, [0.2, 0.28, 0.02], '#dff0f2', PLAIN);
    kit.rod([x, 1.5, z - 0.14], [x, 1.5, z + 0.1], 0.022, '#cfd5d6', STEEL);
    kit.rod([x, 1.5, z + 0.1], [x, 1.44, z + 0.1], 0.022, '#cfd5d6', STEEL);
    const jet = kit.can(x, 1.34, z + 0.1, 0.014, 0.2, '#cfeef0', 'y', { ...WATER, opacity: 0 }),
      splash = drops(kit, 8, 0.025, (k, i) => [
        x + Math.cos(i * 2.4) * 0.16 * k,
        1.24 + Math.sin(Math.PI * k) * 0.07,
        z + 0.1 + Math.sin(i * 2.4) * 0.16 * k,
      ]);
    // Bowl for the dogs, and a bench for whoever is waiting.
    kit.can(x + 0.62, 0.15, z + 0.42, 0.15, 0.1, '#cfd5d6', 'y', STEEL);
    return {
      update({ on, t, reduced }) {
        const level = on('valve', 'valve2', 'pump');
        jet.opacity = level ? 0.9 : 0;
        splash(level, t, reduced);
      },
    };
  },
  // Hire bikes in a rack with a lock.
  bikes(kit) {
    kit.box(1.45, 0.08, -0.85, 2.3, 0.08, 0.3, GREY, STEEL);
    for (const [x, colour] of [
      [0.85, '#c8553d'],
      [1.85, '#3f7f8c'],
    ]) {
      // Pushed in at an angle, front wheel to the rack. at(along, y, aside): in the bike's own line.
      const lean = 0.62,
        [fx, fz] = [Math.sin(lean), Math.cos(lean)],
        at = (along, y, aside = 0) => [
          x + fx * along + fz * aside,
          y,
          -0.62 - fz * along + fx * aside,
        ],
        wheel = [Math.PI / 2, Math.atan2(fz, fx), 0],
        y = 0.36;
      for (const w of [0.52, -0.52]) {
        for (const r of [0.34, 0.325])
          kit.hoop(...at(w, y), r, '#23282a', { ...RUBBER, rotation: wheel });
        kit.rod(at(w, y, -0.05), at(w, y, 0.05), 0.035, '#b7bfc2', STEEL);
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 10;
          kit.rod(
            at(w + Math.sin(a) * 0.32, y + Math.cos(a) * 0.32),
            at(w - Math.sin(a) * 0.32, y - Math.cos(a) * 0.32),
            0.005,
            '#b7bfc2',
            STEEL,
          );
        }
      }
      const pedal = at(-0.06, 0.34),
        seat = at(-0.2, 0.84),
        head = at(0.36, 0.86),
        back = at(-0.52, y);
      for (const [a, b] of [
        [pedal, seat],
        [seat, head],
        [pedal, head],
        [pedal, back],
        [seat, back],
        [at(0.33, 1.02), at(0.52, y)],
      ])
        kit.rod(a, b, 0.026, colour, PLASTIC);
      kit.box(...at(-0.22, 0.92), 0.17, 0.06, 0.28, DARK, { ...RUBBER, rotation: [0, -lean, 0] });
      kit.rod(at(0.32, 1.05, -0.27), at(0.32, 1.05, 0.27), 0.018, DARK, RUBBER);
      kit.box(...at(0.58, 0.88), 0.32, 0.22, 0.24, '#b98f5e', {
        ...TIMBER,
        rotation: [0, -lean, 0],
      });
    }
    // The lock's arm comes down across the wheels, and a lamp says the bike is in.
    kit.can(2.5, 0.55, -1.2, 0.06, 1.0, DARK, 'y', STEEL);
    const lamp = kit.ball(2.5, 1.1, -1.2, 0.07, '#59646a', { emission: 0 }),
      arm = kit.box(1.5, 0.7, -1.2, 1.96, 0.07, 0.07, AMBER, PLASTIC);
    let shut = 0;
    return {
      depth: 1.45,
      update({ on, dt, reduced }) {
        shut = toward(shut, on('servo', 'gate', 'parkBarrier'), dt, 0.9, reduced);
        const turn = -(1 - shut) * 1.2;
        kit.put(
          arm,
          [2.5 - Math.cos(turn) * 0.98, 0.72 - Math.sin(turn) * 0.98, -1.2],
          [0, 0, turn],
        );
        glow(lamp, on('green', 'led', 'blue'), GREEN, '#59646a');
      },
    };
  },
  // A little stage with loudspeakers and coloured lights.
  stage(kit, { colourOf }) {
    const x = 1.45,
      z = -0.8;
    kit.can(x, 0.14, z, 1.12, 0.28, '#6f5236', 'y', TIMBER);
    kit.can(x, 0.29, z, 1.16, 0.04, '#a97f52', 'y', TIMBER);
    for (const side of [-1, 1]) {
      kit.can(x + side * 1.1, 1.35, z - 0.55, 0.035, 2.7, GREY, 'y', STEEL);
      kit.box(x + side * 0.86, 0.72, z - 0.35, 0.34, 0.8, 0.3, '#23282a', PLASTIC);
      for (const [dy, r] of [
        [-0.18, 0.12],
        [0.16, 0.08],
      ])
        kit.can(x + side * 0.86, 0.72 + dy, z - 0.19, r, 0.03, '#454d51', 'z', RUBBER);
    }
    kit.can(x, 2.68, z - 0.55, 0.035, 2.24, GREY, 'x', STEEL);
    kit.can(x, 0.9, z + 0.05, 0.014, 1.2, GREY, 'y', STEEL);
    kit.ball(x, 1.54, z + 0.05, 0.055, DARK, PLASTIC);
    const spots = [-0.7, 0, 0.7].map((dx, i) => {
        kit.can(x + dx, 2.5, z - 0.5, 0.09, 0.2, DARK, 'y', PLASTIC);
        return {
          dx,
          i,
          lens: kit.ball(x + dx, 2.39, z - 0.5, [0.15, 0.05, 0.15], '#5b666c', { emission: 0 }),
          beam: kit.add('cone', [x + dx, 1.35, z - 0.2], [0.75, 2.0, 0.75], '#fff', {
            opacity: 0,
            emission: 0.6,
          }),
        };
      }),
      bars = Array.from({ length: 7 }, (_, i) =>
        kit.box(x - 0.42 + i * 0.14, 0.6, z - 0.62, 0.09, 0.1, 0.03, GREEN, PLAIN),
      );
    return {
      depth: 1.65,
      lamps: spots.map((s) => s.lens),
      update({ on, env, t, reduced }) {
        const level = on('rgb', 'led', 'red', 'green', 'blue', 'amber'),
          loud = clamp((env.sound ?? 30) / 100),
          base = on('rgb') ? colourOf() : null;
        spots.forEach(({ dx, i, lens, beam }) => {
          const colour =
            base || (on('red') ? RED : on('green') ? GREEN : on('blue') ? '#2f74ee' : '#ffd98a');
          light(lens, level, colour, '#5b666c');
          beam.color = colour;
          beam.opacity = 0.16 * level;
          const sway = reduced ? 0 : Math.sin(t * 1.3 + i * 2) * 0.2;
          kit.put(beam, [x + dx + sway * 0.9, 1.35, z - 0.2], [0.1, 0, sway]);
        });
        // The sound level, as the stage's meter shows it.
        bars.forEach((bar, i) => {
          const h =
            0.06 + 0.5 * loud * (reduced ? 0.7 : 0.55 + 0.45 * Math.abs(Math.sin(t * 6 + i * 1.7)));
          bar.size[1] = h;
          kit.put(bar, [x - 0.42 + i * 0.14, 0.34 + h / 2, z - 0.62]);
          bar.color = h > 0.4 ? RED : h > 0.26 ? AMBER : GREEN;
          bar.emission = 0.3;
        });
      },
    };
  },
  // A solar panel on a motor, and what it is making.
  solar(kit) {
    const x = 1.5,
      z = -0.75;
    kit.box(x, 0.1, z, 0.9, 0.2, 0.7, '#b7b2a4', STONE);
    kit.can(x, 0.8, z, 0.09, 1.3, '#8b979c', 'y', STEEL);
    kit.can(x, 1.46, z, 0.08, 0.7, GREY, 'x', STEEL);
    const parts = [],
      part = (dx, up, dz, w, h, d, colour, props) =>
        parts.push({ p: [dx, up, dz], mesh: kit.box(x, 1.5, z, w, h, d, colour, props) });
    part(0, 0.08, 0, 2.1, 0.05, 1.3, '#c5cccf', STEEL);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++)
        part(-0.85 + i * 0.34, 0.112, -0.42 + j * 0.42, 0.32, 0.014, 0.4, '#23405c', {
          ...PLASTIC,
          roughness: 0.6,
          rounded: false,
        });
    const bars = Array.from({ length: 5 }, (_, i) =>
      kit.box(x - 0.24 + i * 0.12, 0.34, z + 0.36, 0.09, 0.16, 0.03, '#3a4a42', PLAIN),
    );
    let tilt = 0;
    return {
      update({ on, env, dt, reduced }) {
        tilt = toward(tilt, on('servo', 'motor'), dt, 0.5, reduced);
        const a = 0.05 + tilt * 0.72,
          c = Math.cos(a),
          s = Math.sin(a);
        for (const { p, mesh } of parts)
          kit.put(mesh, [x + p[0], 1.5 + p[1] * c - p[2] * s, z + p[1] * s + p[2] * c], [a, 0, 0]);
        // Facing the sun it makes twice what it does lying flat.
        const made = clamp((env.light ?? 70) / 100) * (0.45 + 0.55 * tilt);
        bars.forEach((b, i) => glow(b, made * 5 > i + 0.2 ? 0.85 : 0, GREEN, '#3a4a42'));
      },
    };
  },
  // Lockers for parcels. One holds one for whoever has the code.
  parcels(kit) {
    const x = 1.45,
      z = -1.15,
      wide = 0.72,
      high = 0.58;
    kit.box(x, 0.06, z, 2.3, 0.12, 0.66, DARK, PLASTIC);
    kit.box(x, 1.02, z - 0.24, 2.24, 1.86, 0.06, '#3f6f8c', PLASTIC);
    for (let i = 0; i < 4; i++)
      kit.box(x - 1.11 + i * 0.74, 1.02, z, 0.04, 1.86, 0.54, '#3f6f8c', PLASTIC);
    for (let j = 0; j < 4; j++)
      kit.box(x, 0.11 + j * 0.61, z, 2.24, 0.04, 0.54, '#3f6f8c', PLASTIC);
    kit.box(x, 2.02, z + 0.06, 2.4, 0.08, 0.8, DARK, PLASTIC);
    let door = null;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const px = x - 0.74 + i * 0.74,
          py = 0.41 + j * 0.61;
        if (i === 1 && j === 1) {
          door = {
            left: px - wide / 2,
            y: py,
            leaf: kit.box(px, py, z + 0.27, wide - 0.03, high - 0.02, 0.035, '#e8a24a', PLASTIC),
            knob: kit.ball(px + 0.27, py, z + 0.3, 0.025, DARK, PLASTIC),
          };
          continue;
        }
        kit.box(px, py, z + 0.27, wide - 0.03, high - 0.02, 0.035, '#5f8ba3', PLASTIC);
        kit.ball(px + 0.27, py, z + 0.3, 0.025, DARK, PLASTIC);
      }
    const parcel = [
        kit.box(x, 0.93, z, 0.42, 0.34, 0.34, '#b98f5e', PLASTIC),
        kit.box(x, 0.93, z, 0.06, 0.35, 0.35, '#8a6438', PLASTIC),
      ],
      strip = kit.box(x, 1.93, z + 0.3, 1.9, 0.05, 0.03, '#59646a', { ...PLAIN, emission: 0 });
    let open = 0;
    return {
      update({ on, env, dt, reduced }) {
        open = toward(open, on('servo', 'motor', 'gate'), dt, 1.1, reduced);
        const turn = open * 1.75,
          half = (wide - 0.03) / 2,
          at = (d, out) => [
            door.left + Math.cos(turn) * d + Math.sin(turn) * out,
            door.y,
            z + 0.27 + Math.sin(turn) * d,
          ];
        kit.put(door.leaf, at(half, 0), [0, -turn, 0]);
        kit.put(door.knob, at(half * 2 - 0.08, 0.03));
        // Something close to the sensor is a parcel in the locker.
        for (const m of parcel) m.opacity = (env.distance ?? 100) < 30 ? 1 : 0;
        glow(strip, on('blue', 'led', 'green'), '#5aa9e8', '#59646a');
      },
    };
  },
  // A pond with reeds, lilies and a frog.
  pond(kit) {
    const x = 1.45,
      z = -0.62;
    kit.can(x, 0.05, z, 0.98, 0.1, '#4d4636', 'y', PLAIN);
    const water = kit.can(x, 0.14, z, 0.9, 0.02, '#4d8f8c', 'y', WATER);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      kit.ball(
        x + Math.cos(a) * 0.98,
        0.1,
        z + Math.sin(a) * 0.92,
        [0.32, 0.22 + ((i * 5) % 3) * 0.04, 0.28],
        i % 3 ? '#9b9689' : '#b4ae9f',
        STONE,
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = 3.6 + i * 0.24,
        px = x + Math.cos(a) * 0.78,
        pz = z + Math.sin(a) * 0.72,
        h = 0.7 + ((i * 7) % 4) * 0.12;
      kit.rod([px, 0.1, pz], [px + 0.04, h, pz], 0.012, '#6b8a4c', PLAIN);
      if (i % 2) kit.can(px + 0.04, h, pz, 0.028, 0.16, '#6f4a2c', 'y', PLAIN);
    }
    const lilies = [
      [-0.3, 0.3, 0.3],
      [0.35, 0.1, 0.24],
      [0.05, 0.5, 0.2],
    ].map(([dx, dz, w]) => ({
      p: [x + dx, z + dz],
      mesh: kit.can(x + dx, 0.17, z + dz, w / 2, 0.012, '#5f8a44', 'y', PLAIN),
    }));
    const frog = [
      [0, 0.05, 0, [0.15, 0.1, 0.17], '#6f9c3f'],
      [-0.04, 0.11, 0.05, [0.05, 0.05, 0.05], '#d8e0a0'],
      [0.04, 0.11, 0.05, [0.05, 0.05, 0.05], '#d8e0a0'],
    ].map(([dx, dy, dz, size, colour]) => ({
      p: [x - 0.3 + dx, dy, z + 0.3 + dz],
      mesh: kit.ball(x, 0.2, z, size, colour, PLASTIC),
    }));
    // The spring that tops it up: a spout out of a rock.
    kit.ball(x + 0.86, 0.3, z - 0.55, [0.5, 0.6, 0.46], '#9b9689', STONE);
    kit.rod([x + 0.8, 0.5, z - 0.5], [x + 0.55, 0.48, z - 0.34], 0.035, '#8b979c', STEEL);
    const stream = drops(kit, 14, 0.05, (k) => [
      x + 0.55 - k * 0.14,
      0.47 - k * k * 0.32,
      z - 0.34 + k * 0.1,
    ]);
    let level = 0.6;
    return {
      depth: 1.85,
      update({ on, env, t, dt, reduced }) {
        level = toward(level, clamp((env.pond ?? 60) / 100), dt, 0.5, reduced);
        const y = 0.105 + level * 0.12;
        kit.put(water, [x, y, z]);
        for (const l of lilies) kit.put(l.mesh, [l.p[0], y + 0.014, l.p[1]]);
        const hop = reduced ? 0 : Math.max(0, Math.sin(t * 0.9)) ** 24 * 0.12;
        for (const f of frog) kit.put(f.mesh, [f.p[0], y + f.p[1] + hop, f.p[2]]);
        stream(on('valve', 'valve2', 'pump'), t, reduced);
      },
    };
  },
  // A sign that shows drivers how fast they are going.
  speed(kit) {
    const x = 1.45,
      z = -1.05;
    for (const dx of [-0.4, 0.4]) kit.can(x + dx, 1.2, z, 0.045, 2.4, '#8b979c', 'y', STEEL);
    kit.box(x, 2.1, z + 0.06, 1.3, 1.5, 0.12, DARK, { ...PLASTIC, bevel: 0.06 });
    kit.box(x, 2.1, z + 0.125, 1.18, 1.38, 0.012, '#14181a', PLAIN);
    const show = digits(kit, { x, y: 2.36, z: z + 0.136, count: 2, height: 0.62 }),
      eyes = [-0.13, 0.13].map((dx) =>
        kit.ball(x + dx, 1.8, z + 0.14, [0.06, 0.06, 0.02], GREEN, { emission: 0 }),
      ),
      mouth = [-2, -1, 0, 1, 2].map((i) => ({
        i,
        mesh: kit.ball(x + i * 0.065, 1.6, z + 0.14, [0.06, 0.05, 0.02], GREEN, { emission: 0 }),
      }));
    for (const dx of [-0.85, 0.85]) {
      kit.add('cone', [x + dx, 0.27, z + 0.55], [0.3, 0.54, 0.3], '#e0662c', PLASTIC);
      kit.box(x + dx, 0.03, z + 0.55, 0.36, 0.05, 0.36, '#e0662c', PLASTIC);
    }
    return {
      update({ on, env }) {
        const slow = on('red', 'warningLight', 'buzzer'),
          fine = on('green', 'led', 'blue'),
          lit = Math.max(slow, fine),
          colour = slow ? RED : GREEN;
        show(String(Math.min(99, Math.round(env.speed ?? 30))).padStart(2), lit > 0, colour);
        for (const e of eyes) glow(e, lit, colour, '#2a2f31');
        for (const { i, mesh } of mouth) {
          glow(mesh, lit, colour, '#2a2f31');
          kit.put(mesh, [x + i * 0.065, 1.6 + (slow ? -1 : 1) * i * i * 0.018, z + 0.14]);
        }
      },
    };
  },
  // A small lighthouse for the hills' walkers, and a telescope.
  lookout(kit) {
    const x = 1.75,
      z = -0.95;
    kit.can(x, 0.14, z, 0.66, 0.28, '#9b9689', 'y', STONE);
    for (let i = 0; i < 5; i++)
      kit.can(x, 0.5 + i * 0.46, z, 0.44 - i * 0.045, 0.47, i % 2 ? '#c8553d' : '#efeade', 'y', {
        ...PLAIN,
      });
    kit.can(x, 2.63, z, 0.36, 0.08, DARK, 'y', PLASTIC);
    const lamp = kit.can(x, 2.86, z, 0.17, 0.36, '#d8d4c6', 'y', { roughness: 0.2 });
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      kit.can(x + Math.cos(a) * 0.26, 2.86, z + Math.sin(a) * 0.26, 0.012, 0.42, DARK, 'y', STEEL);
    }
    kit.add('cone', [x, 3.24, z], [0.76, 0.34, 0.76], DARK, PLASTIC);
    // The telescope on its stand.
    kit.can(0.55, 0.5, -0.9, 0.05, 1.0, GREY, 'y', STEEL);
    kit.rod([0.4, 1.0, -1.1], [0.7, 1.2, -0.65], 0.08, '#3f6f8c', PLASTIC);
    kit.ball(0.7, 1.2, -0.65, 0.085, '#20303a', GLASS);
    const beams = [0, 1].map(() =>
      kit.add('cone', [x, 2.86, z], [0.9, 5, 0.9], WARM, { opacity: 0, emission: 0.6 }),
    );
    let turn = 0;
    return {
      lamps: [lamp],
      update({ on, dt, reduced }) {
        const level = on('led', 'porch', 'streetLight', 'warningLight', 'amber', 'red');
        if (!reduced) turn += dt * 0.9 * (level > 0 ? 1 : 0);
        light(lamp, level);
        beams.forEach((b, i) => {
          const a = turn + i * Math.PI,
            d = 2.6;
          // A cone's point is at its top: laid over, the point is at the lamp.
          kit.put(b, [x + Math.sin(a) * d, 2.86, z + Math.cos(a) * d], [-Math.PI / 2, a, 0]);
          b.opacity = 0.13 * level;
        });
      },
    };
  },
  // The town's clock over a case of notices.
  clock(kit) {
    const x = 1.45,
      z = -1.1;
    for (const dx of [-0.9, 0.9]) kit.box(x + dx, 0.95, z, 0.12, 1.9, 0.12, '#6f5236', TIMBER);
    kit.box(x, 1.3, z, 1.76, 1.1, 0.1, '#8d6a45', TIMBER);
    kit.box(x, 1.3, z + 0.055, 1.62, 0.96, 0.012, '#cbb893', PLAIN);
    [
      [-0.52, 0.18, 0.4, 0.5, '#f2efe4'],
      [-0.06, 0.22, 0.34, 0.42, '#d8e4e0'],
      [0.42, 0.14, 0.46, 0.58, '#f4e6c0'],
      [-0.42, -0.28, 0.5, 0.26, '#e8c9b4'],
      [0.1, -0.26, 0.36, 0.3, '#f2efe4'],
    ].forEach(([dx, dy, w, h, colour]) => {
      kit.box(x + dx, 1.3 + dy, z + 0.066, w, h, 0.008, colour, PLAIN);
      for (let i = 0; i < 3; i++)
        kit.box(
          x + dx,
          1.3 + dy + h / 2 - 0.08 - i * 0.07,
          z + 0.072,
          w * (i ? 0.7 : 0.5),
          0.016,
          0.004,
          '#7b7565',
          PLAIN,
        );
    });
    kit.box(x, 1.93, z + 0.08, 1.9, 0.1, 0.34, DARK, PLASTIC);
    const strip = kit.box(x, 1.87, z + 0.16, 1.6, 0.03, 0.08, '#d8d4c6', {
      ...PLAIN,
      emission: 0,
    });
    kit.can(x, 2.62, z, 0.56, 0.16, DARK, 'z', PLASTIC);
    const face = kit.can(x, 2.62, z + 0.085, 0.5, 0.01, '#f4f0e2', 'z', PLAIN),
      hands = [
        [0.28, 0.045],
        [0.41, 0.03],
      ].map(([long, w]) => ({
        long,
        mesh: kit.box(x, 2.62, z + 0.1, w, long, 0.012, DARK, PLAIN),
      }));
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      kit.box(
        x + Math.sin(a) * 0.43,
        2.62 + Math.cos(a) * 0.43,
        z + 0.095,
        i % 3 ? 0.02 : 0.035,
        0.07,
        0.008,
        DARK,
        { ...PLAIN, rotation: [0, 0, -a] },
      );
    }
    return {
      lamps: [strip],
      update({ on, env }) {
        const level = on('led', 'porch', 'streetLight', 'blue'),
          time = env.clock ?? 1200,
          minutes = Math.floor(time / 100) * 60 + (time % 100);
        light(strip, level);
        face.emission = level * 0.12;
        hands.forEach(({ long, mesh }, i) => {
          const a = ((i ? minutes % 60 : (minutes / 12) % 60) / 60) * TAU * kit.hand;
          kit.put(
            mesh,
            [x + Math.sin(a) * long * 0.45, 2.62 + Math.cos(a) * long * 0.45, z + 0.1 + i * 0.012],
            [0, 0, -a],
          );
        });
      },
    };
  },
  // A bird bath that freezes over in the cold, with nest boxes behind it.
  birds(kit) {
    const x = 1.2,
      z = -0.7;
    kit.can(x, 0.08, z, 0.34, 0.16, '#b7b2a4', 'y', STONE);
    kit.can(x, 0.48, z, 0.13, 0.7, '#b7b2a4', 'y', STONE);
    kit.can(x, 0.86, z, 0.56, 0.12, '#c4bfb0', 'y', STONE);
    const water = kit.can(x, 0.925, z, 0.48, 0.02, '#5e9aa3', 'y', WATER);
    kit.can(2.35, 1.3, -1.2, 0.05, 2.6, '#6f5236', 'y', TIMBER);
    for (const [y, side, colour] of [
      [2.3, -1, '#c8553d'],
      [1.8, 1, '#3f7f8c'],
    ]) {
      const bx = 2.35 + side * 0.2;
      kit.box(bx, y, -1.14, 0.3, 0.38, 0.28, '#b98f5e', TIMBER);
      kit.box(bx, y + 0.21, -1.12, 0.38, 0.05, 0.38, colour, PLASTIC);
      kit.can(bx, y + 0.04, -0.995, 0.05, 0.02, '#20262a', 'z', PLAIN);
    }
    const birds = [
      [0.42, 0.5, '#c4453a'],
      [-0.4, 2.2, '#3f6f8c'],
      [0.1, 4.2, '#d9a441'],
    ].map(([, a, colour], i) => ({
      a,
      i,
      parts: [
        [0, 0.07, 0, [0.1, 0.1, 0.16], colour],
        [0, 0.15, 0.06, [0.075, 0.075, 0.075], colour],
        [0, 0.145, 0.105, [0.018, 0.018, 0.04], '#e8a24a'],
        [0, 0.09, -0.11, [0.05, 0.02, 0.1], DARK],
      ].map(([dx, dy, dz, size, c]) => ({
        p: [dx, dy, dz],
        mesh: kit.ball(x, 1, z, size, c, PLASTIC),
      })),
    }));
    const steam = Array.from({ length: 7 }, () =>
      kit.ball(x, 1, z, 0.08, '#eef4f5', { opacity: 0 }),
    );
    return {
      depth: 1.35,
      update({ on, env, t, reduced }) {
        const warm = on('heater') > 0,
          cold = (env.outdoorTemp ?? 24) < 4,
          frozen = cold && !warm;
        water.color = frozen ? '#dbe9ee' : '#5e9aa3';
        water.surface = frozen ? 'plain' : 'water';
        // Nobody bathes on ice: the birds wait on the rim.
        for (const { a, i, parts } of birds) {
          const r = frozen ? 0.5 : 0.24,
            hop = reduced ? 0 : Math.max(0, Math.sin(t * 2.4 + i * 2.1)) ** 8 * 0.07,
            turn = a + (reduced ? 0 : Math.sin(t * 0.5 + i) * 0.5),
            bx = x + Math.cos(a) * r,
            bz = z + Math.sin(a) * r;
          for (const { p, mesh } of parts)
            kit.put(
              mesh,
              [
                bx + Math.cos(turn) * p[0] + Math.sin(turn) * p[2],
                0.93 + p[1] + hop,
                bz - Math.sin(turn) * p[0] + Math.cos(turn) * p[2],
              ],
              [0, turn, 0],
            );
        }
        steam.forEach((s, i) => {
          const k = reduced ? i / 7 : (t * 0.35 + i / 7) % 1;
          kit.put(s, [x + Math.sin(i * 2.2) * 0.25, 1 + k * 0.8, z + Math.cos(i * 2.2) * 0.2]);
          s.opacity = warm ? 0.35 * (1 - k) : 0;
        });
      },
    };
  },
};

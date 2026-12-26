import { vehicleKind } from './vehicle-shapes.js';

// The town's vehicles as the detailed renderer draws them: sculpted bodies (vehicle-shapes.js) in
// place of the plain boxes the other renderers show. Every frame it reads where the plain ones are
// and says what to draw instead; wheels roll and steer, bodies dip under braking, brake lights,
// indicators and headlights work, and bus doors slide open at their stops.

const PAINTS = [
  '#9aa3a8',
  '#c9cac5',
  '#24344a',
  '#9c2e29',
  '#33413c',
  '#2b2d31',
  '#4b7396',
  '#b5ad9b',
];
const VANS = ['#e9e8e2', '#b9c0c2', '#2f5168', '#e2c04a'];
const CARGO = ['#e4e2da', '#4d7f8f', '#c9833f', '#7d9468'];
// What each part of a vehicle is made of. `finish` is for the detailed renderer (paint shines like
// lacquer); the rest are the settings every shape in the game has.
const MADE_OF = {
  paint: { finish: 'paint' },
  cargo: { color: '#e4e2da', finish: 'paint' },
  stripe: { color: '#f0e6cd', finish: 'paint' },
  glass: { color: '#2a3a42', surface: 'glass', opacity: 0.56 },
  window: { color: '#1b272d', finish: 'paint', roughness: 0.05 },
  dark: { color: '#1d2225', roughness: 0.62 },
  chrome: { color: '#d2d6d8', surface: 'steel', roughness: 0.22 },
  head: { color: '#fff4dc' },
  tail: { color: '#d3261b' },
  left: { color: '#f39a2b' },
  right: { color: '#f39a2b' },
  plate: { color: '#eceae0', roughness: 0.5 },
  seat: { color: '#4a4f55', surface: 'fabric' },
  sign: { color: '#ffb23e', emission: 0.85 },
  beaconA: { color: '#e23a2c' },
  beaconB: { color: '#3b7de8' },
  tyre: { color: '#1c1e20', surface: 'rubber', roughness: 0.92 },
  rim: { color: '#c3c8cb', surface: 'steel', roughness: 0.26 },
  skin: { color: '#b98a66' },
  hair: { color: '#2c2420' },
  shirt: { color: '#4d6f86', surface: 'fabric' },
};
const SKINS = ['#c39b7c', '#a57b61', '#dbc0a2', '#7f5a45'];
const SHIRTS = ['#4d6f86', '#8a4b42', '#e0ddd2', '#3d5a48', '#6c5b7d'];
// Small parts are left out when the vehicle is farther off than this (metres).
const FINE = new Set(['seat', 'plate', 'skin', 'hair', 'shirt', 'left', 'right', 'sign']);
const FAR = 90;

const turned = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class VehicleFleet {
  constructor() {
    this.drawn = [];
    this.hidden = new Set();
    this.moving = new WeakMap();
    this.pools = new Map();
  }
  // frame: as passed to the renderer. Fills `drawn` (shapes to draw) and `hidden` (the plain ones
  // they replace).
  update(frame) {
    this.drawn = [];
    this.hidden.clear();
    const model = frame.world;
    if (!model?.community?.sim && !model?.vehicles) return;
    this.eye = frame.eye;
    this.clock = frame.clock ?? frame.time ?? 0;
    this.dusk = frame.day < 0.45 || frame.rain > 0;
    this.night = frame.day < 0.35;
    this.placed(model.vehicles || []);
    if (!model.community?.sim) {
      if (this.model !== model || this.count !== model.objects.length) this.findParked(model);
      for (const parked of this.parked) this.park(parked);
      return;
    }
    // Vehicles turn, brake and open their doors by the simulation's time, which runs on with reduced
    // motion and faster when the game does. Only flashing lights go by the picture's clock.
    const { time = 0, accumulator = 0 } = model.community.sim,
      now = time + accumulator;
    this.dt = Math.max(0, now - (this.last ?? now));
    this.last = now;
    if (this.model !== model || this.count !== model.objects.length) this.findParked(model);
    this.traffic(model.community);
    for (const parked of this.parked) this.park(parked, model.community);
  }
  // Vehicles put in a world by hand (the World Builder's): { key, kind, at, yaw, scale, paint,
  // parts, drives }. Those that drive are moved by whoever keeps them (world-builder/living.js).
  placed(vehicles) {
    const { dt } = this;
    this.dt = Math.min(0.1, Math.max(0, this.clock - (this.lastClock ?? this.clock)));
    this.lastClock = this.clock;
    for (const v of vehicles) {
      for (const m of v.parts) this.hidden.add(m);
      const emergency = v.kind === 'fire' || v.kind === 'police',
        state = v.drives ? this.motion(v, v.at, v.yaw, vehicleKind(v.kind)) : { yaw: v.yaw };
      this.draw('placed:' + v.key, v.kind, {
        at: v.at,
        ...state,
        scale: v.scale,
        colors: {
          paint: v.paint,
          cargo: CARGO[0],
          skin: SKINS[0],
          shirt: SHIRTS[0],
          ...(v.kind === 'police' && { stripe: '#1f3f96' }),
        },
        light: {
          head: v.drives && this.dusk ? 1 : 0.1,
          tail: v.drives && state.braking ? 1 : 0.1,
          beam: v.drives && this.night,
          flash: emergency && (v.drives || this.clock % 24 < 5) ? 1 : 0,
        },
        driver: v.drives ? 1 : 0,
        doorSide: v.kind === 'bus' ? 1 : 0,
        door: 0,
      });
    }
    this.dt = dt;
  }
  // The vehicles that stand still: the household's car, a farm's second car, the depot's buses and
  // the emergency stations' own. Found again when the world's objects change.
  findParked(model) {
    this.model = model;
    this.count = model.objects.length;
    this.parked = [];
    const sets = new Map();
    for (const m of model.objects) {
      const name =
        m.prop === 'car'
          ? 'home'
          : m.parkedFarmCar
            ? 'farm'
            : m.busNumber
              ? 'bus' + m.busNumber
              : m.stationVehicle;
      if (!name) continue;
      // Copies of the same one, in a world made by hand, are told apart by what they belong to.
      const key = name + (m.wbId ? '@' + m.wbId : '');
      if (!sets.has(key)) sets.set(key, { name, parts: [] });
      sets.get(key).parts.push(m);
    }
    for (const [key, { name, parts }] of sets) {
      // The first and largest part is the body: the rest are placed by it.
      const body = parts[0],
        [w, , d] = body.size;
      const set =
        name === 'home' || name === 'farm'
          ? {
              kind: 'hatch',
              scale: 0.87,
              drop: 0.395,
              paint: name === 'home' ? '#4f8078' : '#9c2e29',
            }
          : name === 'fire'
            ? {
                kind: 'fire',
                scale: Math.min(w / 6.4, 1.16),
                drop: 0.76,
                turn: Math.PI / 2,
                paint: '#b3211b',
              }
            : name === 'police'
              ? {
                  kind: 'police',
                  scale: Math.min(w / 4.05, 1.06),
                  drop: 0.76,
                  turn: Math.PI / 2,
                  paint: '#e9ebea',
                  stripe: '#1f3f96',
                }
              : { kind: 'bus', scale: Math.min(d / 6.2, 1.14), drop: 1.44, paint: body.color };
      this.parked.push({ ...set, name, body, parts, key: 'parked:' + key });
    }
  }
  park({ kind, scale, drop, turn = 0, paint, stripe, body, parts, key }, community) {
    // Detached or hidden pieces (the map editor) keep their plain look.
    if (!parts.length) return;
    for (const m of parts) this.hidden.add(m);
    const emergency = kind === 'fire' || kind === 'police',
      yaw = (body.rotation?.[1] || 0) + turn;
    // Crews test their lights now and then; an alarm keeps them flashing.
    const flash = emergency && (community?.sim.outputs[4] || this.clock % 24 < 5) ? 1 : 0;
    this.draw(key, kind, {
      at: [body.pos[0], body.pos[1] - drop, body.pos[2]],
      yaw,
      scale,
      colors: { paint, ...(stripe && { stripe }) },
      light: { head: 0.06, tail: 0.1, flash },
      doorSide: kind === 'bus' ? 1 : 0,
    });
  }
  traffic(community) {
    const { sim } = community,
      kerb = -(sim.map.handedness || 1);
    community.vehicles.forEach((parts, i) => {
      const v = sim.vehicles[i];
      if (!v) return;
      for (const m of Object.values(parts)) if (m !== parts.shadow) this.hidden.add(m);
      const at = [parts.body.pos[0], 0.135, parts.body.pos[2]],
        heading = Math.PI / 2 + parts.body.rotation[1],
        nth = Math.floor(v.id / 4),
        kind =
          v.kind === 'car'
            ? ['sedan', 'suv', 'hatch'][nth % 3]
            : v.kind === 'truck'
              ? 'truck'
              : v.kind,
        spec = vehicleKind(kind),
        state = this.motion(v, at, heading, spec),
        { yaw } = state;
      const paint =
        v.kind === 'bus'
          ? '#2f7f8c'
          : v.kind === 'van'
            ? VANS[nth % VANS.length]
            : PAINTS[(nth * 3 + 1) % PAINTS.length];
      const pullingOut = v.kind === 'bus' && v.atStop && v.dwell <= 0,
        turning = pullingOut ? -kerb : Math.abs(state.steer) > 0.09 ? Math.sign(state.steer) : 0;
      this.draw('road:' + i, kind, {
        at,
        yaw,
        ...state,
        colors: {
          paint,
          cargo: CARGO[nth % CARGO.length],
          skin: SKINS[v.id % SKINS.length],
          shirt: v.kind === 'bus' ? '#28405c' : SHIRTS[v.id % SHIRTS.length],
        },
        light: {
          head: this.dusk ? 1 : 0.12,
          tail: state.braking ? 1 : this.dusk ? 0.4 : 0.06,
          turning: Math.floor(this.clock * 2.8) % 2 ? turning : 0,
          beam: this.night,
        },
        driver: -kerb,
        doorSide: v.kind === 'bus' ? kerb : 0,
        door: state.door,
      });
    });
  }
  // How a moving vehicle is moving, worked out from where it was.
  motion(v, at, heading, spec) {
    let s = this.moving.get(v);
    if (!s)
      this.moving.set(v, (s = { at, yaw: heading, roll: 0, steer: 0, dip: 0, speed: 0, door: 0 }));
    // Corners are made of short straight pieces: the body swings evenly from one to the next.
    const yaw = s.yaw + turned(heading - s.yaw) * Math.min(1, this.dt * 9),
      dx = at[0] - s.at[0],
      dz = at[2] - s.at[2],
      ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw),
      swing = turned(yaw - s.yaw);
    s.at = at;
    s.yaw = yaw;
    if (Math.abs(ahead) < 6) s.roll = (s.roll + ahead / spec.wheel) % (Math.PI * 2);
    if (this.dt > 0) {
      const ease = Math.min(1, this.dt * 7),
        speed = Math.abs(ahead) < 6 ? ahead / this.dt : 0,
        wheelbase = spec.axles[0] - spec.axles[1],
        bend = Math.abs(ahead) > 0.002 ? Math.atan((swing / ahead) * wheelbase) : s.steer,
        push = (speed - s.speed) / this.dt;
      s.steer += (Math.max(-0.6, Math.min(0.6, bend)) - s.steer) * ease;
      s.dip += (Math.max(-0.02, Math.min(0.026, -push * 0.007)) - s.dip) * ease;
      s.braking = push < -0.4 || speed < 0.1;
      s.speed += (speed - s.speed) * Math.min(1, this.dt * 12);
      s.door += ((v.atStop && v.dwell > 0 ? 1 : 0) - s.door) * Math.min(1, this.dt * 3.5);
    }
    return s;
  }
  // Adds one vehicle's shapes to what is drawn. They are kept from frame to frame.
  draw(key, kind, options) {
    const { at, yaw, scale = 1, colors, light = {}, roll = 0, steer = 0, dip = 0 } = options,
      spec = vehicleKind(kind),
      far = Math.hypot(at[0] - this.eye[0], at[1] - this.eye[1], at[2] - this.eye[2]) > FAR,
      sinY = Math.sin(yaw),
      cosY = Math.cos(yaw);
    // From the vehicle's own metres to the world's.
    const place = ([x, y, z]) => [
      at[0] + (x * cosY + z * sinY) * scale,
      at[1] + y * scale,
      at[2] + (-x * sinY + z * cosY) * scale,
    ];
    const add = (part, shape, group, pos, rotation, size) => {
      const id = `${key}|${kind}|${part}|${group}`;
      let m = this.pools.get(id);
      if (!m) {
        m = { shape: `vehicle:${shape}:${group}`, vehicle: true, emission: 0, ...MADE_OF[group] };
        this.pools.set(id, m);
      }
      m.pos = pos;
      m.rotation = rotation;
      m.size = [size, size, size];
      m.color = colors[group] || MADE_OF[group].color;
      if (group === 'head') m.emission = light.head;
      else if (group === 'tail') m.emission = light.tail;
      else if (group === 'left') m.emission = light.turning > 0 ? 1 : 0.02;
      else if (group === 'right') m.emission = light.turning < 0 ? 1 : 0.02;
      else if (group === 'beaconA' || group === 'beaconB') {
        const beat = Math.floor(this.clock * 5) % 2 === (group === 'beaconA' ? 0 : 1);
        m.emission = light.flash && beat ? 1 : 0.05;
      }
      this.drawn.push(m);
    };
    const body = place([0, spec.middle, 0]),
      lean = [dip, yaw, 0];
    for (const group of spec.groups) {
      if (far && FINE.has(group)) continue;
      add('body', kind, group, body, lean, spec.reach * scale);
    }
    const rims = kind === 'bus' || kind === 'truck' || kind === 'fire' || kind === 'van';
    for (const side of [-1, 1])
      spec.axles.forEach((z, axle) => {
        const pos = place([side * spec.track, spec.wheel, z]),
          rotation = [roll, yaw + (axle ? 0 : steer), 0];
        for (const group of ['tyre', 'rim'])
          add(
            `wheel${side}${axle}`,
            rims ? 'steel' : 'alloy',
            group,
            pos,
            rotation,
            spec.wheel * 2 * scale,
          );
      });
    if (options.driver && spec.seat && !far) {
      const [x, y, z] = spec.seat,
        pos = place([x * options.driver, y, z]);
      for (const group of ['skin', 'hair', 'shirt'])
        add('driver', 'driver', group, pos, [0, yaw, 0], scale);
    }
    if (options.doorSide && spec.door) {
      const side = options.doorSide,
        [x, , z] = spec.door,
        // The door is made for the +x side; turned half round for the other.
        face = [0, yaw + (side < 0 ? Math.PI : 0), 0],
        { reach, middle } = vehicleKind('doorway');
      for (const group of vehicleKind('doorway').groups)
        add(
          'doorway',
          'doorway',
          group,
          place([side * (x + 0.012), middle, z]),
          face,
          reach * scale,
        );
      const slide = 0.215 + (options.door || 0) * 0.36;
      for (const e of [-1, 1])
        for (const group of vehicleKind('leaf').groups)
          add(
            'leaf' + e,
            'leaf',
            group,
            place([side * (x + 0.034 + (options.door || 0) * 0.05), 1.35, z + e * slide]),
            face,
            reach * scale,
          );
    }
    // What the headlights throw on the road.
    if (light.beam)
      for (const e of [-1, 1]) {
        const id = `${key}|beam${e}`;
        let m = this.pools.get(id);
        if (!m) {
          m = {
            shape: 'sphere',
            streetLightPool: true,
            vehicle: true,
            color: '#ffe6b4',
            size: [2, 0.02, 6.4],
            emission: 0,
          };
          this.pools.set(id, m);
        }
        m.pos = place([e * 0.55, 0.012, spec.length / 2 + 3.1]);
        m.rotation = [0, yaw + e * 0.05, 0];
        m.opacity = 0.42;
        this.drawn.push(m);
      }
  }
}

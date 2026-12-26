// How the technician gets about: their legs push them up to speed, the ground slows them, walls
// stop them, and gravity brings them down from a jump or a step. World3D steers them (steer) and
// reads how high they are (rise). All numbers, so it is tested under Node.
import { clamp, collides, fromWorld, toWorld } from './world-math.js';

export const GRAVITY = 9.81;
// The garden and house (as resolveMove in world-math.js has it), for walking without the town.
export const HOME_BOUNDS = { minX: -13.44, maxX: 14.08, minZ: -10.4, maxZ: 12.1 };
// Metres a second at a run, and how quickly they reach it, stop, and turn in the air (m/s²).
export const TOP_SPEED = 5.3;
// They set off at a walk, and break into a run if they keep going: how fast they walk, for how many
// seconds, and how quickly the walk becomes a run (m/s²).
export const WALK_SPEED = 1.9;
const WALKS = 0.45,
  RUN_UP = 8;
const PUSH = 17,
  BRAKE = 23,
  AIR = 5,
  JUMP = 3.2,
  // Taller than a kerb or a doorstep: up onto it over a moment, down off it by falling.
  CLIMB = 3.2,
  RADIUS = 0.23;

export class TechnicianBody {
  constructor() {
    this.reset();
  }
  // Standing still, wherever they next are.
  reset() {
    this.vx = this.vz = this.vy = 0;
    // How long they have been on their way (seconds).
    this.under = 0;
    this.y = null;
    this.at = null;
    // How high the ground is that they last stood on.
    this.footing = null;
    // How hard they last ran into something or came down (m/s), for the picture to show.
    this.hit = this.landed = null;
  }
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  get airborne() {
    return this.vy !== 0;
  }
  // Brings them up to speed the way they want to go, or to a stop: dt seconds of it.
  push(wish, dt, reduced = false, top = TOP_SPEED) {
    const l = Math.hypot(wish.x, wish.z);
    this.under = l > 0.001 ? this.under + dt : 0;
    const pace = reduced
        ? top
        : Math.min(top, WALK_SPEED + Math.max(0, this.under - WALKS) * RUN_UP),
      goal = l > 0.001 ? [(wish.x / l) * pace, (wish.z / l) * pace] : [0, 0],
      dvx = goal[0] - this.vx,
      dvz = goal[1] - this.vz,
      change = Math.hypot(dvx, dvz),
      // Turning back brakes and pushes at once.
      against = this.vx * goal[0] + this.vz * goal[1] < 0,
      rate = this.airborne ? AIR : l > 0.001 ? (against ? PUSH + BRAKE * 0.5 : PUSH) : BRAKE,
      part = reduced || change < 1e-6 ? 1 : Math.min(1, (rate * dt) / change);
    this.vx += dvx * part;
    this.vz += dvz * part;
  }
  // Put somewhere else since (a room was opened, a chat moved them): no speed is carried over.
  placed(x, z) {
    if (!this.at || Math.hypot(x - this.at[0], z - this.at[1]) <= 0.02) return;
    this.vx = this.vz = 0;
    this.footing = null;
  }
  // How high the ground under them is now: ground is the town's (walk-ground.js).
  stand(ground, x, z) {
    this.placed(x, z);
    const from = this.footing === null ? undefined : Math.max(this.footing, this.y ?? 0);
    this.at = [x, z];
    return (this.footing = ground.height(x, z, from));
  }
  // Moves them for dt seconds. wish: the direction asked for ({ x, z }, any length; 0 to stop).
  // ground: the town to walk about in (walk-ground.js), or instead colliders and bounds alone.
  // Returns where they are now, in the map's units like the player given.
  steer(player, wish, dt, { ground, colliders = [], bounds = HOME_BOUNDS, reduced = false }) {
    let [x, , z] = toWorld(player);
    this.placed(x, z);
    // Half the change now and half after, so that the distance is the same at any frame rate.
    const from = [this.vx, this.vz];
    this.push(wish, dt, reduced);
    const mx = reduced ? this.vx * dt : ((from[0] + this.vx) / 2) * dt,
      mz = reduced ? this.vz * dt : ((from[1] + this.vz) / 2) * dt,
      steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.08));
    let feet = ground ? Math.max(this.stand(ground, x, z), this.airborne ? this.y : 0) : 0;
    const taken = ground
        ? (px, pz) => ground.blocked(px, pz, RADIUS, feet)
        : (px, pz) => collides(px, pz, colliders, RADIUS),
      within = ground
        ? (px, pz) => ground.inside(px, pz)
        : (px, pz) =>
            px === clamp(px, bounds.minX, bounds.maxX) &&
            pz === clamp(pz, bounds.minZ, bounds.maxZ),
      // Someone already inside an obstacle (an upgrade installed where they stand) can walk out.
      stuck = taken(x, z);
    let hitX = 0,
      hitZ = 0;
    for (let i = 0; i < steps; i++) {
      let nx = x + mx / steps,
        nz = z + mz / steps;
      if (!ground) {
        nx = clamp(nx, bounds.minX, bounds.maxX);
        nz = clamp(nz, bounds.minZ, bounds.maxZ);
      }
      if (!within(nx, z) || (!stuck && taken(nx, z))) nx = x;
      if (!within(nx, nz) || (!stuck && taken(nx, nz))) nz = z;
      if (nx === x && mx) hitX = this.vx;
      if (nz === z && mz) hitZ = this.vz;
      x = nx;
      z = nz;
      if (ground) feet = ground.height(x, z, feet);
    }
    if (ground) this.footing = feet;
    if (hitX) this.vx = 0;
    if (hitZ) this.vz = 0;
    const blow = Math.hypot(hitX, hitZ);
    if (blow > 1.6 && !this.leaning) this.hit = { x: hitX, z: hitZ, speed: blow };
    // Kept pressed against a wall, they hit it once.
    this.leaning = blow > 0;
    this.at = [x, z];
    return fromWorld(x, z);
  }
  jump() {
    if (this.y === null || this.airborne) return false;
    this.vy = JUMP;
    return true;
  }
  // How high their feet are, dt seconds on, over a floor this high here. moved: how far they went.
  rise(floor, dt, moved = 0, reduced = false) {
    if (this.y === null || reduced || Math.abs(floor - this.y) > 1.6 || moved > 1) {
      this.y = floor;
      this.vy = 0;
      return this.y;
    }
    // Down a ramp their feet stay on it.
    if (!this.vy && this.y > floor && this.y - floor < 0.02 + moved * 0.45) this.y = floor;
    if (this.vy > 0 || this.y > floor) {
      this.y += this.vy * dt - (GRAVITY * dt * dt) / 2;
      this.vy -= GRAVITY * dt;
      if (this.y <= floor && this.vy <= 0) {
        this.landed = -this.vy;
        this.y = floor;
        this.vy = 0;
      }
    } else {
      this.vy = 0;
      this.y = Math.min(floor, this.y + CLIMB * dt);
    }
    return this.y;
  }
  // What happened since last asked: { hit, landed }.
  events() {
    const { hit, landed } = this;
    this.hit = this.landed = null;
    return { hit, landed };
  }
}

// People the technician walks into give way: each is moved aside, as little as it takes, and comes
// back when there is room. Keyed by who they are.
const ROOM = 0.56,
  FURTHEST = 0.85;
export class GivingWay {
  constructor() {
    this.people = new Map();
  }
  // Where someone standing at x, z is now, dt seconds on: { x, z, bump }, where bump is how they
  // were just knocked ({ x, z } in m/s), or null.
  place(key, x, z, dt, who, colliders = []) {
    let s = this.people.get(key);
    const near = who && Math.hypot(x - who.x, z - who.z) < ROOM + FURTHEST + 0.1;
    if (!s) {
      if (!near) return { x, z, bump: null };
      this.people.set(key, (s = { x: 0, z: 0, touching: false }));
    }
    let bump = null;
    const back = Math.exp(-dt * 2.4);
    let ox = s.x * back,
      oz = s.z * back,
      touching = false;
    if (near) {
      const dx = x + ox - who.x,
        dz = z + oz - who.z,
        d = Math.hypot(dx, dz);
      if (d < ROOM) {
        touching = true;
        // Straight away from the technician; if they are on the same spot, the way they are going.
        const speed = Math.hypot(who.vx, who.vz),
          [nx, nz] =
            d > 0.03 ? [dx / d, dz / d] : speed > 0.1 ? [who.vx / speed, who.vz / speed] : [1, 0],
          into = who.vx * nx + who.vz * nz;
        ox += nx * (ROOM - d);
        oz += nz * (ROOM - d);
        if (!s.touching && into > 0.6) bump = { x: nx * into, z: nz * into };
      }
    }
    const far = Math.hypot(ox, oz);
    if (far > FURTHEST) {
      ox *= FURTHEST / far;
      oz *= FURTHEST / far;
    }
    // Never into a wall: they stay where they were instead.
    if (
      far > 0.001 &&
      collides(x + ox, z + oz, colliders, 0.12) &&
      !collides(x, z, colliders, 0.12)
    ) {
      ox = s.x * back;
      oz = s.z * back;
    }
    Object.assign(s, { x: ox, z: oz, touching });
    if (!near && Math.hypot(ox, oz) < 0.004) this.people.delete(key);
    return { x: x + ox, z: z + oz, bump };
  }
  clear() {
    this.people.clear();
  }
}

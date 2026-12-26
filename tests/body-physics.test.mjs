// The game's physics: the technician's own body, the people they walk into, and the things lying
// about that they can kick and knock over.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GivingWay,
  HOME_BOUNDS,
  TechnicianBody,
  TOP_SPEED,
  WALK_SPEED,
} from '../public/world/technician-body.js';
import { KINDS, LooseThings, rotationOf, turned } from '../public/world/loose-things.js';
import { Carriage, Feet, Swing, bentLeg } from '../public/people/body-motion.js';
import { collides, fromWorld, modelMatrix, toWorld } from '../public/world/world-math.js';
import { World3D } from '../public/world/world3d.js';
import { CLIPS } from '../public/people/character-clips.js';
import { locations } from '../public/game/locations.js';
import { baseEnv } from '../public/quests/missions.js';

const FRAME = 1 / 60,
  AHEAD = { x: 1, z: 0 },
  STOP = { x: 0, z: 0 },
  open = { bounds: HOME_BOUNDS };
// Walks for some seconds; returns where they are, in metres.
function walk(body, from, wish, seconds, options = open, dt = FRAME) {
  let player = from;
  for (let t = 0; t < seconds - 1e-9; t += dt) player = body.steer(player, wish, dt, options);
  return player;
}

test('the technician sets off at a walk, breaks into a run, and takes a moment to stop', () => {
  const body = new TechnicianBody();
  let player = body.steer(fromWorld(-5, 0), AHEAD, FRAME, open);
  assert.ok(body.speed > 0 && body.speed < TOP_SPEED / 4, 'not at full speed at once');
  player = walk(body, player, AHEAD, 0.4);
  assert.ok(Math.abs(body.speed - WALK_SPEED) < 0.01, 'walking at first');
  player = walk(body, player, AHEAD, 0.6);
  assert.ok(Math.abs(body.speed - TOP_SPEED) < 0.01, 'then as fast as they go');
  const [x] = toWorld(player);
  player = walk(body, player, STOP, 0.6);
  const slid = toWorld(player)[0] - x;
  assert.equal(body.speed, 0);
  assert.ok(slid > 0.2 && slid < 1, 'came to a stop within a metre: ' + slid);
});

test('they get as far on a slow computer as on a fast one', () => {
  const far = [1 / 120, 1 / 60, 1 / 20, 1 / 5].map(
    (dt) => toWorld(walk(new TechnicianBody(), fromWorld(-5, 0), AHEAD, 1, open, dt))[0],
  );
  for (const x of far) assert.ok(Math.abs(x - far[1]) < 0.12, far.join(' '));
});

test('walls and the garden’s edge stop them, once, and they slide along', () => {
  const colliders = [{ x: 0, z: 0, w: 0.4, d: 8 }],
    body = new TechnicianBody();
  let player = walk(body, fromWorld(-3, 0), AHEAD, 2, { ...open, colliders });
  const [x, , z] = toWorld(player);
  assert.ok(x < -0.4 && x > -0.6, 'up against the wall: ' + x);
  assert.ok(!collides(x, z, colliders, 0.22));
  assert.ok(body.events().hit.speed > 4, 'a run into it is felt');
  player = walk(body, player, AHEAD, 0.5, { ...open, colliders });
  assert.equal(body.events().hit, null, 'but not again and again');
  // At an angle they go on along it.
  const along = toWorld(walk(body, player, { x: 1, z: 1 }, 0.5, { ...open, colliders }));
  assert.ok(along[2] > z + 1);
  const edge = toWorld(walk(new TechnicianBody(), fromWorld(10, 0), AHEAD, 4));
  assert.equal(Number(edge[0].toFixed(6)), HOME_BOUNDS.maxX);
});

test('being put somewhere else, or reduced motion, leaves no speed behind', () => {
  const body = new TechnicianBody();
  walk(body, fromWorld(-5, 0), AHEAD, 1);
  const [x] = toWorld(body.steer(fromWorld(6, 3), STOP, FRAME, open));
  assert.ok(Math.abs(x - 6) < 0.001);
  const calm = new TechnicianBody();
  const reduced = { ...open, reduced: true };
  const player = calm.steer(fromWorld(0, 0), AHEAD, FRAME, reduced);
  assert.equal(calm.speed, TOP_SPEED, 'no gathering speed');
  assert.deepEqual(calm.steer(player, STOP, FRAME, reduced), player, 'and no sliding on');
});

test('gravity brings a jump back down, and steps are climbed and dropped off', () => {
  const body = new TechnicianBody();
  body.rise(0, FRAME);
  assert.ok(body.jump());
  assert.equal(body.jump(), false, 'not from the air');
  let top = 0,
    time = 0;
  while (body.airborne && time < 3) {
    top = Math.max(top, body.rise(0, FRAME));
    time += FRAME;
  }
  assert.ok(top > 0.4 && top < 0.65, 'half a metre up: ' + top);
  assert.ok(time > 0.5 && time < 0.8, 'about two thirds of a second: ' + time);
  assert.ok(body.events().landed > 2);
  assert.equal(body.rise(0, FRAME), 0);
  // Up a step over a few frames; off it, falling.
  assert.ok(body.rise(0.2, FRAME, 0.05) < 0.1);
  for (let i = 0; i < 30; i++) body.rise(0.2, FRAME);
  assert.equal(body.y, 0.2);
  const first = body.rise(0, FRAME, 0.05);
  assert.ok(first > 0.15 && body.airborne);
  for (let i = 0; i < 60; i++) body.rise(0, FRAME);
  assert.equal(body.y, 0);
  // A new place is simply where they are.
  assert.equal(body.rise(5, FRAME), 5);
});

test('people walked into step aside, feel it once, and come back; they never go into a wall', () => {
  const way = new GivingWay(),
    who = { x: -2, z: 0.05, vx: 5, vz: 0 };
  let bumps = 0,
    furthest = 0,
    closest = Infinity;
  for (let i = 0; i < 60; i++) {
    who.x += 5 * FRAME;
    const at = way.place('Sam', 0, 0, FRAME, who);
    if (at.bump) bumps++;
    furthest = Math.max(furthest, Math.hypot(at.x, at.z));
    closest = Math.min(closest, Math.hypot(at.x - who.x, at.z - who.z));
  }
  assert.equal(bumps, 1);
  assert.ok(furthest > 0.3 && furthest <= 0.86);
  assert.ok(closest > 0.2, 'nobody is walked through: ' + closest);
  who.x = 50;
  let at;
  for (let i = 0; i < 300; i++) at = way.place('Sam', 0, 0, FRAME, who);
  assert.ok(Math.hypot(at.x, at.z) < 0.01, 'back in their place');
  const wall = [{ x: 0.5, z: 0, w: 0.4, d: 4 }],
    beside = way.place('Alex', 0.1, 0, FRAME, { x: -0.1, z: 0, vx: 3, vz: 0 }, wall);
  assert.ok(!collides(beside.x, beside.z, wall, 0.11));
});

// ---- Loose things ----------------------------------------------------------------------------
const settle = (things, seconds, people = () => []) => {
  for (let t = 0; t < seconds; t += FRAME) things.update(FRAME, people(t));
};
const runner = (t) => [
  { x: Math.min(-2 + 5 * t, 2), y: 0, z: 0.05, r: 0.27, vx: t < 0.8 ? 5 : 0, vz: 0 },
];

test('a thing is drawn turned as its body is', () => {
  for (let i = 0; i < 200; i++) {
    const q = [1, 2, 3, 4].map((k) => Math.sin(i * 7.3 + k * 2.1)),
      l = Math.hypot(...q),
      u = q.map((v) => v / l),
      m = modelMatrix([0, 0, 0], [1, 1, 1], rotationOf(u)),
      v = [0.3, 0.7, -0.4],
      a = turned(u, v);
    for (const r of [0, 1, 2])
      assert.ok(Math.abs(a[r] - (m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2])) < 1e-5);
  }
});

test('everything put down stays put, and costs nothing until it is touched', () => {
  for (const kind of Object.keys(KINDS)) {
    const things = new LooseThings(),
      body = things.add(kind, [0, 0, 0], 0.4),
      home = [...body.p];
    assert.equal(things.update(FRAME), false, 'asleep');
    body.wake();
    settle(things, 4);
    assert.ok(body.asleep, kind + ' comes to rest');
    assert.ok(Math.hypot(...body.p.map((v, i) => v - home[i])) < 0.02, kind + ' has not moved');
    assert.ok(body.meshes.length && body.meshes.every((m) => m.loose === kind));
    for (const m of body.meshes)
      assert.ok(
        [...m.pos, ...m.rotation, ...m.size].every(Number.isFinite),
        kind + ' can be drawn',
      );
  }
});

test('boxes stand on each other; a ball bounces lower each time and lies still', () => {
  const stack = new LooseThings(),
    boxes = [0, 1, 2].map((i) => stack.add('carton', [i * 0.01, i * 0.325, 0], i * 0.15));
  boxes.forEach((b) => b.wake());
  settle(stack, 4);
  boxes.forEach((b, i) => assert.ok(Math.abs(b.p[1] - (0.16 + i * 0.32)) < 0.03, b.p.join()));
  const drop = new LooseThings(),
    ball = drop.add('football', [0, 1.5, 0]);
  ball.wake();
  const peaks = [];
  let last = 0;
  for (let t = 0; t < 8; t += FRAME) {
    drop.update(FRAME);
    if (last > 0 && ball.v[1] <= 0) peaks.push(ball.p[1]);
    last = ball.v[1];
  }
  assert.ok(peaks.length >= 2 && peaks[0] < 1.4 && peaks[1] < peaks[0], peaks.join());
  assert.ok(ball.asleep && Math.abs(ball.p[1] - 0.11) < 0.01);
});

test('run into, a ball flies off, a cone goes over and a stack comes down, all within the room', () => {
  const room = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
  const kicked = (kind, ...above) => {
    const things = new LooseThings(),
      body = things.add(kind, [0, 0, 0], 0, room),
      others = above.map((k, i) => things.add(k, [0, 0.325 * (i + 1), 0], 0, room));
    let furthest = 0;
    for (let t = 0; t < 6; t += FRAME) {
      things.update(FRAME, runner(t));
      furthest = Math.max(furthest, Math.hypot(body.p[0], body.p[2]));
    }
    for (const b of [body, ...others]) {
      assert.ok(b.p.every(Number.isFinite));
      assert.ok(Math.abs(b.p[0]) < 3.2 && Math.abs(b.p[2]) < 3.2, kind + ' stays in: ' + b.p);
      assert.ok(b.p[1] > 0.03 && b.p[1] < 1, kind + ' is on the floor');
      assert.ok(b.asleep, kind + ' is at rest');
    }
    return [body, ...others, furthest];
  };
  assert.ok(kicked('football').at(-1) > 2.5, 'across the room');
  const [cone] = kicked('cone');
  assert.ok(turned(cone.q, [0, 1, 0])[1] < 0.5, 'on its side');
  const [, upper] = kicked('carton', 'carton');
  assert.ok(upper.p[1] < 0.35, 'the top box is down');
});

test('a wall stops a ball, and a slow computer does not send it through', () => {
  for (const dt of [1 / 60, 1 / 12]) {
    const things = new LooseThings({ colliders: [{ x: 1.5, z: 0, w: 0.2, d: 6 }] }),
      ball = things.add('football', [0, 0, 0]);
    ball.wake();
    ball.v = [9, 1, 0];
    for (let t = 0; t < 5; t += dt) {
      things.update(dt);
      assert.ok(ball.p[0] < 1.45, 'on this side: ' + ball.p[0]);
    }
  }
});

// ---- Bodies ----------------------------------------------------------------------------------
test('a body leans into its run, is thrown by a knock and comes upright again', () => {
  const body = new Carriage(),
    state = { x: 0, z: 0, angle: 0 };
  let now;
  for (let i = 0, v = 0; i < 20; i++) {
    v = Math.min(5, v + 0.4);
    state.x += v * FRAME;
    now = body.update(state, FRAME);
  }
  assert.ok(now.ahead > 0.05, 'leaning forward: ' + now.ahead);
  for (let i = 0; i < 200; i++) now = body.update(state, FRAME);
  assert.ok(Math.abs(now.ahead) < 0.01 && Math.abs(now.left) < 0.01);
  body.knock([-3, 0], 0);
  let most = 0;
  for (let i = 0; i < 30; i++) most = Math.max(most, Math.abs(body.update(state, FRAME).giveAhead));
  assert.ok(most > 0.05);
  for (let i = 0; i < 400; i++) now = body.update(state, FRAME);
  assert.ok(Math.abs(now.giveAhead) < 0.01);
});

test('feet stay where they stand while someone turns, then step round one at a time', () => {
  const feet = new Feet(),
    places = (a) => [1, -1].map((s) => ({ x: Math.sin(a) * 0.1 * s, z: -Math.cos(a) * 0.1 * s }));
  for (let i = 0; i < 30; i++) feet.update(places(0), 0, false, FRAME);
  const held = feet.update(places(0.2), 0.2, false, FRAME),
    at = places(0.2)[0];
  assert.ok(Math.abs(at.x + held[0].dx) < 0.002, 'has not slid');
  let both = 0,
    lifted = 0,
    now;
  for (let i = 0; i < 120; i++) {
    now = feet.update(places(1.4), 1.4, false, FRAME);
    if (now[0].lift > 0.005 && now[1].lift > 0.005) both++;
    lifted = Math.max(lifted, now[0].lift, now[1].lift);
  }
  assert.equal(both, 0, 'never both off the ground');
  assert.ok(lifted > 0.03);
  assert.ok(now.every((f) => Math.hypot(f.dx, f.dz) < 0.13 && Math.abs(f.turn) < 0.45));
});

test('what is carried hangs down, swings when the hand moves, and never goes over the top', () => {
  const box = new Swing(0.2);
  assert.deepEqual(
    box.hang([0, 1, 0], FRAME).map((v) => Math.round(v)),
    [0, -1, 0],
  );
  let widest = 0;
  for (let i = 0; i < 40; i++) {
    const way = box.hang([i * 0.09, 1, 0], FRAME);
    widest = Math.max(widest, Math.hypot(way[0], way[2]));
    assert.ok(way[1] < -0.7);
  }
  assert.ok(widest > 0.1);
  let way;
  for (let i = 0; i < 400; i++) way = box.hang([3.6, 1, 0], FRAME);
  assert.ok(way[1] < -0.999, 'hangs still again');
});

test('a bent leg keeps its length and its knee in front', () => {
  const [knee, foot] = bentLeg([0, 1, 0], [0.12, 0.55, 0], [0.1, 0.25, 0], 0.45, 0.45);
  assert.ok(Math.abs(Math.hypot(knee[0], knee[1] - 1, knee[2]) - 0.45) < 1e-6);
  assert.ok(Math.abs(Math.hypot(knee[0] - foot[0], knee[1] - foot[1]) - 0.45) < 1e-6);
  assert.ok(knee[0] > 0.1);
  // Further than it can reach: straight, and no further.
  const [, far] = bentLeg([0, 1, 0], [0.01, 0.55, 0], [0, -1, 0], 0.45, 0.45);
  assert.ok(far[1] > 0.09);
});

// ---- In the game -----------------------------------------------------------------------------
const canvas = {
  width: 0,
  height: 0,
  clientWidth: 800,
  clientHeight: 500,
  style: {},
  addEventListener() {},
  removeEventListener() {},
};
function play(locationId, extra = {}) {
  const frames = [],
    state = {
      locationId,
      devices: [],
      env: { ...baseEnv },
      outputs: {},
      player: { x: 48, y: 77 },
      speed: 1,
      areas: [],
      appearance: '🧑‍🔧',
      ...extra,
    };
  globalThis.requestAnimationFrame = () => 1;
  const world = new World3D(canvas, {
    getState: () => state,
    createRenderer: () => ({
      gl: {},
      maxPixelRatio: 1,
      geometries: {},
      drawsCharacters: true,
      render: (f) => frames.push(f),
      restore() {},
      dispose() {},
    }),
  });
  let t = 0;
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) world.render((t += FRAME), FRAME);
    return frames.at(-1);
  };
  return { world, state, step };
}

test('every city has things to knock about, on free floor and out of the way', () => {
  for (const { id } of [{ id: 'legacy' }, ...locations]) {
    const { world } = play(id),
      { bodies } = world.loose,
      start = toWorld({ x: 48, y: 77 });
    assert.ok(
      bodies.some((b) => b.kind === 'football'),
      id + ' has a football',
    );
    assert.ok(bodies.length >= 6, id + ': ' + bodies.length);
    for (const b of bodies) {
      const [x, y, z] = b.home;
      assert.ok(!collides(x, z, world.model.colliders, 0.1), `${id}: ${b.kind} inside something`);
      assert.ok(Math.hypot(x - start[0], z - start[2]) > 0.9, id + ': clear of the start');
      assert.ok(y > world.floorAt(x, z), id + ': above the floor');
      for (const [name, a, c] of world.model.rooms)
        assert.ok(Math.hypot(a - x, c - z) > 0.7, `${id}: ${b.kind} clear of ${name}`);
      for (const m of b.meshes) assert.ok(world.model.objects.includes(m), 'is drawn');
    }
  }
});

test('the technician kicks the football in the game, and nothing lying about stops them', () => {
  const { world, state, step } = play('legacy');
  step(5);
  const ball = world.loose.bodies.find((b) => b.kind === 'football'),
    from = [...ball.p];
  state.player = fromWorld(from[0] - 1.5, from[2]);
  step(2);
  world.communityView = false;
  // The camera behind them, so that "up" is towards the ball.
  world.yaw = -Math.PI / 2;
  for (let i = 0; i < 70; i++) {
    state.player = world.steer(state.player, ['up'], FRAME);
    step();
  }
  assert.ok(toWorld(state.player)[0] > from[0], 'they ran on past it');
  assert.ok(Math.hypot(ball.p[0] - from[0], ball.p[2] - from[2]) > 0.5, 'and it flew');
});

test('the technician walks as their own body does, and has the tablet up only once they stand', () => {
  for (const [appearance, walk] of [
    ['🧑‍🔧', /^FemaleWalk/],
    ['👩🏽‍🔧', /^FemaleWalk/],
    ['👨🏻‍🔧', /^Walking/],
  ]) {
    const { world, state, step } = play('legacy', { appearance }),
      technician = () => step().characters.find((c) => c.key === 'player');
    step(3);
    world.communityView = false;
    const seen = new Set();
    for (let i = 0; i < 24; i++) {
      state.player = world.steer(state.player, ['up'], FRAME);
      const now = technician();
      assert.ok(!now.holds && !now.reads, 'down on the way');
      for (const { name } of now.clips) if (/Walk/.test(name)) seen.add(name);
    }
    assert.ok(seen.size && [...seen].every((name) => walk.test(name)), [...seen].join());
    for (let i = 0; i < 20; i++) state.player = world.steer(state.player, [], FRAME);
    assert.ok(!technician().holds, 'not the moment they stop');
    step(90);
    assert.ok(technician().holds, 'up once they stand');
    state.talkingNpc = 'Maya';
    assert.ok(!technician().holds, 'and down to talk');
  }
  // With reduced motion it stays at their side: nothing springs up and down.
  const still = play('legacy', { reduced: true });
  still.step(90);
  assert.ok(!still.step().characters.find((c) => c.key === 'player').holds);
});

test('nobody glides: whoever moves takes steps, however the clock goes and with reduced motion', () => {
  // The ground a character's steps cover from one frame to the next, by their clip.
  const covers = (was, now) => {
    const top = (c) => c.clips.reduce((a, b) => (b.weight > a.weight ? b : a)),
      [from, to] = [top(was), top(now)],
      { duration, stride, strides = 1 } = CLIPS[to.name];
    if (!stride || from.name !== to.name) return null;
    const on = (to.time - from.time + duration) % duration;
    return (on / duration) * stride * (now.reach ?? 1) * (now.scale ?? 1);
  };
  for (const [name, options, slack] of [
    ['as usual', {}, 0.2],
    ['with reduced motion', { reduced: true }, 0.2],
    ['with the clock stopped', { speed: 0, paused: true }, 0.2],
    ['with the clock at 4×', { speed: 4 }, 0.2],
    ['with the clock at 12×', { speed: 12 }, 0.2],
  ]) {
    const { world, state, step } = play('legacy', options),
      way = new Map();
    let before = new Map();
    const player = [state.player.x, state.player.y];
    for (let i = 0; i < 360; i++) {
      // Up and down the garden path, a second and a half each way.
      state.player = world.steer(state.player, [i % 180 < 90 ? 'up' : 'down'], FRAME, {
        reduced: !!options.reduced,
      });
      const { characters } = step(1),
        now = new Map(characters.map((c) => [c.key, c]));
      for (const [key, c] of now) {
        const was = before.get(key);
        if (!was || !(key === 'player' || key.startsWith('walker:')) || i % 90 < 30) continue;
        const moved = Math.hypot(c.x - was.x, c.z - was.z),
          sum = way.get(key) ?? { moved: 0, stepped: 0 };
        way.set(key, sum);
        if (moved < 0.002 || moved > 1) continue;
        const by = covers(was, c);
        if (by === null && CLIPS[c.clips[0].name].stride) continue;
        sum.moved += moved;
        sum.stepped += by ?? 0;
      }
      before = now;
    }
    assert.notDeepEqual([state.player.x, state.player.y], player);
    const movers = [...way].filter(([, w]) => w.moved > 1);
    assert.ok(
      movers.some(([key]) => key === 'player'),
      name,
    );
    if (!options.paused) assert.ok(movers.length > 1, name + ': townspeople are about');
    for (const [key, { moved, stepped }] of movers)
      assert.ok(
        Math.abs(stepped / moved - 1) < slack,
        `${name}, ${key} went ${moved.toFixed(1)} m on ${stepped.toFixed(1)} m of steps`,
      );
  }
});
test('everyone on their feet stands on the ground, in every kind of town', () => {
  for (const id of ['legacy', 'kyoto', 'marrakech', 'gippsland']) {
    const { world, step } = play(id),
      wrong = new Set();
    let looked = 0;
    for (let i = 0; i < 40; i++)
      for (const c of step(20).characters) {
        // (Players jump, and children climb and slide.)
        if (!c.physical || /^(basketball|football|child):/.test(c.key)) continue;
        looked++;
        const gap = c.y - world.ground.height(c.x, c.z, c.y + 0.1);
        // Coming down a kerb takes them a few frames.
        if (Math.abs(gap) > (c.key.startsWith('walker:') ? 0.13 : 0.02))
          wrong.add(`${c.key} ${gap.toFixed(2)}`);
      }
    assert.deepEqual([...wrong], [], id);
    assert.ok(looked > 2000, id + ' ' + looked);
  }
});
test('a jump, reduced motion and a pause', () => {
  const { world, state, step } = play('legacy');
  step(3);
  const height = () => step().characters.find((c) => c.key === 'player').y,
    floor = height();
  world.jump();
  step(12);
  assert.ok(height() > floor + 0.3);
  step(60);
  assert.ok(Math.abs(height() - floor) < 0.001);
  const calm = play('legacy', { reduced: true });
  assert.equal(calm.step(3).step, undefined, 'no body physics');
  assert.ok(step().step > 0);
  // Paused, no time passes.
  world.render(10, 0);
  assert.equal(world.step, 0);
  assert.ok(state.player);
  // With the town's clock stopped the technician is still the player's, to walk about and jump.
  const held = play('legacy', { speed: 0, paused: true }),
    technician = () => held.step().characters.find((c) => c.key === 'player');
  held.step(3);
  assert.equal(held.world.step, 0);
  const { y } = technician();
  held.world.jump();
  held.step(12);
  assert.ok(technician().y > y + 0.3);
  assert.ok(technician().step > 0);
});

test('people nearby look at the technician, and those walked into are moved and drawn moved', () => {
  const { world, state, step } = play('legacy');
  step(3);
  const maya = step().characters.find((c) => c.physical && c.key !== 'player' && c.y < 1);
  state.player = fromWorld(maya.x - 0.3, maya.z);
  step(3);
  const now = step().characters,
    her = now.find((c) => c.key === maya.key),
    tech = now.find((c) => c.key === 'player');
  assert.ok(her.look && tech.look);
  assert.ok(Math.hypot(her.x - tech.x, her.z - tech.z) > 0.4, 'room between them');
  assert.ok(world.model.actors.length);
});

test('each way on the keys goes the same way as it always has, in mirrored cities too', () => {
  let mirrored = 0;
  for (const { id } of [{ id: 'legacy' }, ...locations]) {
    const { world } = play(id);
    mirrored += world.model.mirrored ? 1 : 0;
    world.model.colliders.length = 0;
    // Open ground in every direction.
    Object.defineProperty(world, 'ground', {
      value: { height: () => 0, blocked: () => false, inside: () => true },
    });
    for (const overview of [false, true])
      for (const yaw of [0.32, 2.1, -1.4])
        for (const way of ['up', 'down', 'left', 'right']) {
          Object.assign(world, { yaw, communityView: overview });
          const from = { x: 50, y: 50 },
            line = (to) => {
              const [x, , z] = toWorld(to);
              return Math.atan2(z, x);
            },
            // (move() is the single step the game took before, and still offers.)
            before = line(world.move(from, way, 0.4));
          world.body.reset();
          const now = line(world.steer(from, [way], 0.2)),
            off = Math.atan2(Math.sin(now - before), Math.cos(now - before));
          assert.ok(Math.abs(off) < 0.3, `${id} ${way} at ${yaw}: ${off}`);
        }
  }
  assert.ok(mirrored > 0, 'some are mirrored');
});

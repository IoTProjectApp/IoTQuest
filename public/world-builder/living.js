// The people, animals, vehicles and landmarks of a World Builder world: the game's own. What can be
// chosen, the simple shapes that stand in for them (and are clicked on), and what the detailed
// renderer needs to draw them. Shared by the World Builder and the page that plays its worlds.
// Free of the DOM.
import { addAnimal, updateAnimals } from '../world/animals.js';
import { VEHICLE_KINDS, vehicleKind } from '../world/vehicle-shapes.js';
import { landmarkPlace } from '../world/landmark-places.js';
import { locations } from '../game/locations.js';
import { castingFor, wornBy } from '../people/townsfolk.js';
import { technicianLook, TECHNICIAN_LOOKS } from '../people/character-outfits.js';
import { CLIPS } from '../people/character-clips.js';
import { strideScale } from '../people/character-appearance.js';
import { legsOf } from '../people/character-models.js';
import { standing } from '../people/liveliness.js';
import { Gait } from '../people/gait.js';
import SIZES from './landmark-sizes.js';

const TAU = Math.PI * 2;
const round = (v) => Math.round(v * 100) / 100;

// ---- People ----------------------------------------------------------------------------------------
// [id, name, who (an id townsfolk.js casts and dresses), subcategory, options]
const PEOPLE = [
  ['technician', 'Technician in uniform', null, 'Technicians', { look: 0 }],
  ['technician-2', 'Second technician', null, 'Technicians', { look: 1 }],
  ['technician-3', 'Field technician', null, 'Technicians', { look: 2 }],
  ['resident-1', 'Resident', 'wb:amelia', 'Residents', { woman: true }],
  ['resident-2', 'Neighbour', 'wb:noah', 'Residents', { woman: false }],
  ['resident-3', 'Visitor', 'wb:zara', 'Residents', { woman: true }],
  ['resident-4', 'Passer-by', 'wb:hugo', 'Residents', { woman: false }],
  ['resident-5', 'Shopper', 'wb:freya', 'Residents', { woman: true }],
  ['resident-6', 'Commuter', 'bus:4', 'Residents', { woman: false }],
  ['girl', 'Schoolgirl', 'wb:lily', 'Children', { woman: true, child: 0.8 }],
  ['boy', 'Schoolboy', 'wb:finn', 'Children', { woman: false, child: 0.8 }],
  ['nurse', 'Nurse', 'civic:hospital', 'At work', {}],
  ['lifeguard', 'Lifeguard', 'recreation:pool', 'At work', {}],
  ['office-worker', 'Office worker', 'worker:business-office:1', 'At work', {}],
  ['factory-worker', 'Factory worker', 'worker:factory-floor:2', 'At work', { woman: false }],
  ['warehouse-worker', 'Warehouse worker', 'worker:loading-bay:1', 'At work', { woman: true }],
  ['footballer-red', 'Footballer in red', 'football:2', 'Sport', { woman: false }],
  ['footballer-blue', 'Footballer in blue', 'football:7', 'Sport', { woman: true }],
  ['basketballer', 'Basketball player', 'basketball:1', 'Sport', { woman: true }],
];
// What someone placed in a world can be doing, and the clip that shows it.
export const ACTIVITIES = {
  stand: { name: 'Standing' },
  walk: { name: 'Walking about' },
  wave: { name: 'Waving', clip: 'Wave' },
  talk: { name: 'Talking', clip: 'Talking' },
  listen: { name: 'Listening', clip: 'Listening' },
  phone: { name: 'On the phone', clip: 'Phone' },
  laugh: { name: 'Laughing', clip: 'Laugh' },
  dribble: { name: 'Dribbling a ball', clip: 'Dribble' },
  squat: { name: 'Exercising', clip: 'AirSquat' },
};
export const PEOPLE_ASSETS = PEOPLE.map(([id, name, , subcategory, { child }]) => ({
  id: `person/${id}`,
  name,
  category: 'people',
  subcategory,
  size: child ? [0.5, 1.4, 0.4] : [0.6, 1.75, 0.5],
  tags: ['person', 'people', subcategory.toLowerCase()],
  defaultProps: { activity: 'stand', speed: 1.3, range: 6 },
}));
const WHO = new Map(PEOPLE.map(([id, name, who, , options]) => [id, { name, who, ...options }]));

function casting(id) {
  const about = WHO.get(id) || WHO.get('resident-1');
  if (about.cast) return about;
  if (about.look !== undefined) {
    const { model, outfit, appearance } = technicianLook(TECHNICIAN_LOOKS[about.look]);
    about.cast = { model, outfit: wornBy(model, outfit), appearance, carry: '#d9822b' };
  } else
    about.cast = castingFor(about.who, about.name, {
      ...(about.woman !== undefined && { woman: about.woman }),
      child: !!about.child,
    });
  return about;
}

// ---- Animals ---------------------------------------------------------------------------------------
const ANIMALS = [
  ['cow', 'Cow', 'Farm', [0.8, 1.5, 2.3]],
  ['horse', 'Horse', 'Farm', [0.7, 1.8, 2.4]],
  ['sheep', 'Sheep', 'Farm', [0.6, 1, 1.4]],
  ['goat', 'Goat', 'Farm', [0.5, 1, 1.3]],
  ['chicken', 'Chicken', 'Farm', [0.3, 0.5, 0.5]],
  ['duck', 'Duck', 'Farm', [0.3, 0.5, 0.6]],
  ['dog', 'Dog', 'Pets', [0.4, 0.8, 1.1]],
  ['rabbit', 'Rabbit', 'Pets', [0.25, 0.4, 0.5]],
  ['kangaroo', 'Kangaroo', 'Wild', [0.6, 1.5, 1.6]],
  ['deer', 'Deer', 'Wild', [0.5, 1.6, 1.7]],
  ['antelope', 'Antelope', 'Wild', [0.5, 1.4, 1.5]],
];
export const ANIMAL_ASSETS = ANIMALS.map(([id, name, subcategory, size]) => ({
  id: `animal/${id}`,
  name,
  category: 'animals',
  subcategory,
  size,
  tags: ['animal', subcategory.toLowerCase()],
  defaultProps: { range: 6 },
}));

// ---- Vehicles --------------------------------------------------------------------------------------
const VEHICLES = {
  hatch: ['Small car', 'Cars', '#4f8078'],
  sedan: ['Sedan', 'Cars', '#9aa3a8'],
  suv: ['Four-wheel drive', 'Cars', '#24344a'],
  van: ['Delivery van', 'Work', '#e9e8e2'],
  truck: ['Truck', 'Work', '#4b7396'],
  bus: ['City bus', 'Work', '#2f7f8c'],
  fire: ['Fire engine', 'Emergency', '#b3211b'],
  police: ['Police car', 'Emergency', '#e9ebea'],
};
export const VEHICLE_ASSETS = VEHICLE_KINDS.filter((kind) => VEHICLES[kind]).map((kind) => {
  const [name, subcategory, color] = VEHICLES[kind],
    { width, height, length } = vehicleKind(kind);
  return {
    id: `vehicle/${kind}`,
    name,
    category: 'vehicles',
    subcategory,
    size: [width, height, length].map(round),
    tags: ['vehicle', 'traffic', subcategory.toLowerCase()],
    defaultProps: { color, drives: false, speed: 6 },
  };
});

// ---- Landmarks -------------------------------------------------------------------------------------
// The great building of each city, as it stands beyond the town's bridge, but at a size that fits a
// world 128 m across: this much of its own.
export const LANDMARK_SCALE = 0.35;
export const LANDMARK_ASSETS = ['legacy', ...locations.map((l) => l.id)]
  .filter((id, i, all) => all.indexOf(id) === i)
  .map((id) => {
    const at = locations.find((l) => l.id === id);
    return {
      id: `landmark/${id}`,
      name: landmarkPlace(id).name.replace(/^The /, ''),
      category: 'landmarks',
      subcategory: 'Great buildings',
      size: (SIZES[id] || [1, 1, 1]).map((v) => round(v * LANDMARK_SCALE)),
      tags: ['landmark', 'building', ...(at ? [at.city, at.country] : [])],
      defaultProps: {},
    };
  });

// Larger scenery, sculpted as the landmarks are (world/realm/scenery.js).
const SCENES = [
  ['water/waterfall', 'waterfall', 'Rock waterfall', 'water', 'Running water', [11, 8, 9]],
  ['water/stream', 'stream', 'Garden stream', 'water', 'Running water', [6, 0.8, 16.5]],
  ['water/koi-pond', 'koi', 'Koi pond', 'water', 'Ponds and pools', [15, 2.6, 15]],
  ['water/marble-fountain', 'fountain', 'Marble fountain', 'water', 'Fountains', [17, 7.2, 17]],
  ['garden/vineyard', 'vines', 'Vineyard', 'garden', 'Planting', [23, 1.9, 19]],
  ['garden/kitchen-garden', 'beds', 'Kitchen garden and tank', 'garden', 'Planting', [15, 5.5, 8]],
  ['landmark/floating-island', 'island', 'Floating island', 'landmarks', 'Fantasy', [36, 50, 30]],
];
const SCENE = new Map(SCENES.map(([id, build, , , , size]) => [id, { build, size }]));
export const SCENERY_ASSETS = SCENES.map(([id, , name, category, subcategory, size]) => ({
  id,
  name,
  category,
  subcategory,
  size,
  tags: [category, ...name.toLowerCase().split(' ')],
  defaultProps: {},
}));

export const LIVING_ASSETS = [
  ...SCENERY_ASSETS,
  ...LANDMARK_ASSETS,
  ...VEHICLE_ASSETS,
  ...PEOPLE_ASSETS,
  ...ANIMAL_ASSETS,
];

// ---- Placing one -----------------------------------------------------------------------------------
const seedOf = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 100003, 7) / 997 + 1;
const sizeOf = (scale) => (Array.isArray(scale) ? Math.max(...scale) : Number(scale) || 1);
// Older worlds' cars and pedestrians are the same as today's.
const KINDS = { 'infra/vehicle-car': 'vehicle/hatch', 'infra/pedestrian': 'person/resident-2' };

// Adds someone or something of `kind` to the scene. add(shape, local position, size, colour, rest)
// adds a stand-in shape and block(x, z, w, d) a solid footprint. Returns whether it is one of these.
export function placeLiving(kind, obj, model, { add, block }) {
  const [group, id] = (KINDS[kind] || kind).split('/'),
    { props = {}, pos = [0, 0, 0], turn = 0 } = obj,
    size = sizeOf(obj.scale);
  if (group === 'person') {
    const { child = 1 } = casting(id),
      shirt = /^#[0-9a-f]{6}$/i.test(props.color || '') ? props.color : '#5b8a72',
      parts = [
        add('cylinder', [0, 0.42 * child, 0], [0.28, 0.84 * child, 0.28], '#485863'),
        add('box', [0, 1.05 * child, 0], [0.42, 0.55 * child, 0.26], shirt, { rounded: true }),
        add('sphere', [0, 1.52 * child, 0], [0.28, 0.3, 0.28], '#d8b08c'),
      ];
    (model.people ||= []).push({
      key: obj.id,
      who: id,
      pos: [...pos],
      turn,
      size,
      parts,
      rest: restOf(parts, pos, turn),
      activity: ACTIVITIES[props.activity] ? props.activity : walks(kind) ? 'walk' : 'stand',
      speed: Number(props.speed) || 1.3,
      range: Number(props.range) || 6,
      ...(kind === 'infra/pedestrian' && props.color && { top: props.color }),
    });
    return true;
  }
  if (group === 'animal') {
    if (!ANIMALS.some(([k]) => k === id)) return false;
    const range = Math.max(1.5, Number(props.range) || 6),
      [x, y, z] = pos,
      mesh = model.mesh,
      parts = [];
    // The shapes are the animal's own, tagged as this object's.
    model.mesh = (...args) => {
      const m = mesh.apply(model, args);
      Object.assign(m, { wbId: obj.id, editGroup: obj.id });
      parts.push(m);
      return m;
    };
    let animal;
    try {
      animal = addAnimal(model, id, [x - range, z - range, x + range, z + range], seedOf(obj.id));
    } finally {
      model.mesh = mesh;
    }
    // Where it was put, facing the way it was turned, until it wanders off.
    Object.assign(animal, { x, z, y, heading: turn - Math.PI / 2, size: animal.size * size });
    for (const part of animal.parts) {
      part.local = part.local.map((v) => v * size);
      part.mesh.size = part.mesh.size.map((v) => v * size);
    }
    updateAnimals([animal], 0, 0, true);
    return parts;
  }
  if (group === 'vehicle') {
    if (!VEHICLES[id]) return false;
    const { width: w, height: h, length: d, wheel } = vehicleKind(id),
      color = props.color || VEHICLES[id][2],
      tall = ['van', 'bus', 'truck', 'fire'].includes(id),
      parts = [
        add(
          'box',
          [0, wheel + h * (tall ? 0.42 : 0.24), 0],
          [w * 0.94, h * (tall ? 0.8 : 0.4), d],
          color,
          {
            rounded: true,
            roughness: 0.3,
          },
        ),
      ];
    if (!tall)
      parts.push(
        add('box', [0, h * 0.76, -d * 0.05], [w * 0.8, h * 0.42, d * 0.5], '#2a3a42', {
          rounded: true,
          roughness: 0.2,
        }),
      );
    for (const x of [-0.42, 0.42])
      for (const z of [-0.31, 0.31])
        parts.push(
          add('cylinder', [w * x, wheel, d * z], [wheel * 2, 0.2, wheel * 2], '#2b3336', {
            rotation: [0, 0, Math.PI / 2],
          }),
        );
    const drives = !!props.drives || kind === 'infra/vehicle-car';
    // One that drives off leaves nothing in the way where it stood.
    if (!drives) block(0, 0, w, d);
    (model.vehicles ||= []).push({
      key: obj.id,
      kind: id,
      at: [...pos],
      yaw: turn,
      scale: size,
      paint: color,
      parts,
      rest: restOf(parts, pos, turn),
      drives,
    });
    return true;
  }
  const scene = SCENE.get(kind);
  if (scene) {
    const [w, h, d] = scene.size,
      wet = kind.startsWith('water/'),
      island = scene.build === 'island',
      look = wet ? ['#4f9fb0', { surface: 'water' }] : ['#6f9455', {}],
      parts = [
        island
          ? add('sphere', [0, 34, 0], [w * 0.8, 14, d * 0.8], '#6f9455')
          : add('cylinder', [0, 0.12, 0], [w * 0.86, 0.24, d * 0.86], ...look),
      ];
    if (scene.build === 'waterfall')
      parts.push(add('box', [0, h * 0.4, -d * 0.36], [w * 0.7, h * 0.8, d * 0.2], '#7d786f'));
    if (scene.build === 'fountain')
      parts.push(add('cylinder', [0, h * 0.4, 0], [1.4, h * 0.8, 1.4], '#e6d6c2'));
    const SOLID = {
      waterfall: [0, -3, 9.4, 4],
      koi: [0, 0, 11, 11],
      fountain: [0, 0, 12.4, 12.4],
      beds: [-4.4, -1, 5.4, 5.4],
    };
    if (SOLID[scene.build]) block(...SOLID[scene.build]);
    (model.monuments ||= []).push({
      key: obj.id,
      build: scene.build,
      pos: [...pos],
      turn,
      scale: size,
      parts,
    });
    return true;
  }
  if (group === 'landmark') {
    const own = SIZES[id];
    if (!own) return false;
    const [w, h, d] = own.map((v) => v * LANDMARK_SCALE),
      stone = '#b9b2a4',
      parts = [
        add('box', [0, h * 0.14, 0], [w * 0.86, h * 0.28, d * 0.66], stone),
        add('box', [0, h * 0.4, 0], [w * 0.3, h * 0.32, d * 0.4], stone),
        add('cone', [0, h * 0.78, 0], [w * 0.16, h * 0.44, d * 0.3], '#7d766b'),
      ];
    block(0, 0, w * 0.86, d * 0.66);
    (model.monuments ||= []).push({
      key: obj.id,
      build: id,
      pos: [...pos],
      turn,
      scale: size * LANDMARK_SCALE,
      parts,
    });
    return true;
  }
  return false;
}
const walks = (kind) => kind === 'infra/pedestrian';
// Whether an object of a world goes along its roads or paths in a simulation, and how fast.
export function agentOf({ kind, props = {} }) {
  if (kind === 'infra/vehicle-car' || (kind.startsWith('vehicle/') && props.drives))
    return { kind: 'vehicle', speed: Number(props.speed) || 6 };
  if (kind === 'infra/pedestrian' || (kind.startsWith('person/') && props.activity === 'walk'))
    return { kind: 'person', speed: Number(props.speed) || 1.4 };
  return null;
}

// ---- What they do ----------------------------------------------------------------------------------
// The simulation moves cars and walkers a few times a second: `SPELL` is how long they take from one
// place to the next, so that they glide between them.
const SPELL = 0.2;
export class WorldLife {
  constructor() {
    this.known = new Map();
  }
  // Moves everyone on by dt seconds and returns the characters to draw (three-characters.js).
  // agents: the simulation's, when one is running; floor(x, z): the height of the ground;
  // blocked(x, z): whether something solid stands there; still: reduced motion or paused.
  update(
    model,
    { agents = [], playing = false, clock = 0, dt = 0, still = false, floor, blocked },
  ) {
    const going = new Map(playing ? agents.map((a) => [a.objectId, a]) : []);
    if (playing && !still) {
      updateAnimals(model.animals, clock, dt, false);
      for (const a of model.animals || []) if (floor) a.y = floor(a.x, a.z);
    }
    for (const v of model.vehicles || []) {
      const agent = going.get(v.key);
      if (!agent?.moved) continue;
      const to = this.glide(v.key, agent, v, dt);
      v.at = to.pos;
      v.yaw = to.turn;
      stand(v.parts, v.rest, v.at, v.yaw);
    }
    return (model.people || []).map((p) =>
      this.person(p, going.get(p.key), {
        playing,
        clock,
        dt,
        still,
        floor,
        blocked,
      }),
    );
  }
  // Between the last two places the simulation put it.
  glide(key, agent, { at, pos = at, yaw, turn = yaw }, dt) {
    let g = this.known.get(key);
    if (!g?.to)
      this.known.set(key, (g = { ...g, from: { pos, turn }, to: { pos, turn }, since: 0 }));
    if (agent.pos.some((v, i) => v !== g.to.pos[i])) {
      const far = Math.hypot(agent.pos[0] - g.to.pos[0], agent.pos[2] - g.to.pos[2]) > 6,
        next = { pos: [...agent.pos], turn: agent.turn };
      g.from = far ? next : between(g);
      g.to = next;
      g.since = 0;
    }
    g.since += dt;
    return between(g);
  }
  person(p, agent, { playing, clock, dt, still, floor, blocked }) {
    const about = casting(p.who),
      { cast, child } = about;
    let s = this.known.get(p.key);
    if (!s?.gait) this.known.set(p.key, (s = { ...s, gait: new Gait() }));
    let [x, y, z] = p.pos,
      { turn } = p,
      moved = 0;
    if (playing && !still && p.activity === 'walk') {
      const last = s.at || [x, z];
      if (agent?.moved) {
        const to = this.glide(p.key, agent, p, dt);
        s = this.known.get(p.key);
        [x, , z] = to.pos;
        turn = to.turn;
      } else ({ x, z, turn } = this.stroll(p, s, dt, blocked));
      y = floor ? floor(x, z) : y;
      moved = Math.hypot(x - last[0], z - last[1]);
      if (moved > 1) moved = 0;
      s.at = [x, z];
    } else if (!playing) {
      delete s.at;
      delete s.goal;
      delete s.to;
      delete s.heading;
    } else if (s.at) [x, z] = s.at;
    if (moved) stand(p.parts, p.rest, [x, y, z], turn);
    const size = p.size * (child || 1),
      { clip } = ACTIVITIES[p.activity] || {},
      idle = clip
        ? { name: clip, time: still ? 0 : clock % CLIPS[clip].duration }
        : still
          ? { name: 'Idle', time: 0 }
          : standing(p.key, clock),
      { clips, pace, reach, planted } = s.gait.update(moved, dt, {
        walk: about.woman ? 'FemaleWalk' : 'Walking',
        legs: legsOf(cast.model) * strideScale(cast.appearance) * size,
      });
    return {
      key: p.key,
      model: cast.model,
      x,
      y,
      z,
      angle: Math.atan2(Math.cos(turn), Math.sin(turn)),
      scale: size,
      ...(child && { child: true }),
      ...(cast.carry && !clip && { carry: cast.carry }),
      outfit: p.top ? { ...cast.outfit, top: p.top } : cast.outfit,
      dress: p.top,
      appearance: cast.appearance,
      physical: !clip,
      reach,
      planted,
      settled: !clip && pace < 0.05,
      clips: [
        ...clips.map((c) => ({ ...c, weight: c.weight * pace })),
        { ...idle, weight: 1 - pace },
      ].filter((c) => c.weight > 0.001),
      standIn: p.parts,
    };
  }
  // Someone with no path to follow walks about near where they were put, stopping now and then.
  stroll(p, s, dt, blocked) {
    let [x, z] = s.at || [p.pos[0], p.pos[2]],
      turn = s.heading ?? p.turn;
    s.rest = (s.rest ?? 1 + (seedOf(p.key) % 3)) - dt;
    if (!s.goal && s.rest <= 0) {
      s.n = (s.n || 0) + 1;
      const a = (seedOf(p.key + s.n) * 7.77) % TAU,
        r = p.range * (0.35 + ((seedOf(p.key + s.n) * 3.1) % 0.65)),
        goal = [p.pos[0] + Math.cos(a) * r, p.pos[2] + Math.sin(a) * r];
      if (!blocked?.(...goal)) s.goal = goal;
      else s.rest = 0.3;
    }
    if (s.goal) {
      const dx = s.goal[0] - x,
        dz = s.goal[1] - z,
        far = Math.hypot(dx, dz),
        want = Math.atan2(dx, dz),
        off = Math.atan2(Math.sin(want - turn), Math.cos(want - turn));
      turn += Math.max(-dt * 4, Math.min(dt * 4, off));
      const step = Math.abs(off) < 0.9 ? Math.min(far, p.speed * dt) : 0,
        nx = x + Math.sin(turn) * step,
        nz = z + Math.cos(turn) * step;
      if (far < 0.15 || blocked?.(nx, nz)) {
        s.goal = null;
        s.rest = 1.5 + (seedOf(p.key + s.n) % 4);
      } else [x, z] = [nx, nz];
    }
    s.heading = turn;
    s.at ??= [x, z];
    return { x, z, turn };
  }
  // Forgets those who are no longer in the world.
  keep(model) {
    const here = new Set([...(model.people || []), ...(model.vehicles || [])].map((p) => p.key));
    for (const key of this.known.keys()) if (!here.has(key)) this.known.delete(key);
  }
}
function between({ from, to, since }) {
  const k = Math.min(1, since / SPELL),
    off = Math.atan2(Math.sin(to.turn - from.turn), Math.cos(to.turn - from.turn));
  return {
    pos: from.pos.map((v, i) => v + (to.pos[i] - v) * k),
    turn: from.turn + off * k,
  };
}
// Where stand-in shapes are from the middle of their base, and moving them with it.
function restOf(parts, [px, py, pz], turn) {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return parts.map((m) => {
    const dx = m.pos[0] - px,
      dz = m.pos[2] - pz;
    return { x: dx * c - dz * s, y: m.pos[1] - py, z: dx * s + dz * c };
  });
}
function stand(parts, rest, [x, y, z], turn) {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  parts.forEach((m, i) => {
    const at = rest[i];
    m.pos = [x + at.x * c + at.z * s, y + at.y, z + at.z * c - at.x * s];
    m.rotation = [m.rotation[0], turn, m.rotation[2]];
  });
}

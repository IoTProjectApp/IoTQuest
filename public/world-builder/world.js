// A World Builder world (editor/workspaces/world-builder, saved in data/worlds.js): its devices and
// program, the IoT simulation that plays it, and the 3D scene it draws. Shared by the World
// Builder's Play Mode and the game, which plays saved worlds (world.html). Free of the DOM.
import { program, validate } from '../quests/missions.js';
import { Runtime } from '../sim/runtime.js';
import { baseEnv, ADC_SIGNALS } from '../sim/signals.js';
import { prepareWorldMaterials } from '../world/world-materials.js';
import { addSky } from '../world/sky.js';
import { createTerrain, terrainHeightAt, buildTerrainMeshes } from './terrain.js';
import {
  getAssetSpec,
  getComponentSpec,
  buildAssetInstance,
  buildRoadMeshes,
  sampleRoadPoints,
} from './assets.js';
import { doorPlaces } from './game-pieces.js';
import { agentOf } from './living.js';

export const DEFAULT_LAYERS = [
  { id: 'terrain', name: 'Terrain & Water', visible: true, locked: false },
  { id: 'buildings', name: 'Buildings & Structure', visible: true, locked: false },
  { id: 'furniture', name: 'Furniture & Decor', visible: true, locked: false },
  { id: 'infrastructure', name: 'Roads & Infrastructure', visible: true, locked: false },
  { id: 'nature', name: 'Nature & Vegetation', visible: true, locked: false },
  { id: 'iot', name: 'IoT Components', visible: true, locked: false },
];
export const BOARDS = ['ESP32', 'Raspberry Pi Pico'];
export const LANGUAGES = ['cpp', 'python'];

const clone = (v) => JSON.parse(JSON.stringify(v));
const round = (v, p = 3) => Math.round((Number(v) || 0) * 10 ** p) / 10 ** p;

export function defaultEnvironment() {
  return {
    timeOfDay: 11.5, // 0..24 hours
    sunlight: 85, // 0..100
    rain: 0, // 0..100
    fog: 10, // 0..100
    wind: 12, // km/h
    temperature: 24, // °C
    humidity: 50, // %
    soilMoisture: 35, // 0..100 (ADC scaled in program)
    waterLevel: 80, // 0..100
    motion: 0, // 0 or 1
    distance: 120, // cm
    dust: 10, // 0..100 (smoke/gas/dust)
    pressed: 0, // button/keypad
    docked: 0, // rfid/dock
  };
}

const LAYER_OF = {
  building: 'buildings',
  home: 'buildings',
  town: 'buildings',
  landmark: 'buildings',
  modular: 'buildings',
  furniture: 'furniture',
  infra: 'infrastructure',
  vehicle: 'infrastructure',
  person: 'infrastructure',
  nature: 'nature',
  garden: 'nature',
  water: 'nature',
  animal: 'nature',
  iot: 'iot',
};
export const layerForKind = (kind = '') => LAYER_OF[kind.split('/')[0]] || 'furniture';

// Fills in what a world needs, in place. A world can come from a file (Import Project) or a saved
// store: its numbers and names are made what the panels and the game expect, so a hand-edited
// world can neither break them nor put markup in them.
export function normaliseWorld(w) {
  if (!w) return w;
  w.version ??= 1;
  w.units ||= 'm';
  w.terrain ||= createTerrain('flat', 42);
  w.terrain.waters ||= [];
  w.objects ||= [];
  w.roads ||= [];
  w.groups ||= [];
  w.importedAssets ||= [];
  w.layers ||= clone(DEFAULT_LAYERS);
  const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const environment = defaultEnvironment();
  for (const [k, v] of Object.entries(w.environment || {}))
    if (k in environment) environment[k] = num(v, environment[k]);
  w.environment = environment;
  if (!['m', 'cm', 'ft'].includes(w.units)) w.units = 'm';
  w.name = String(w.name ?? 'Imported World');
  w.terrain.waterLevel = num(w.terrain.waterLevel, -2);
  w.spawn = Array.isArray(w.spawn)
    ? [0, 1, 2].map((i) => num(w.spawn[i]))
    : [0, terrainHeightAt(w.terrain, 0, 12), 12];
  for (const o of w.objects) {
    o.id = String(o.id);
    o.name = String(o.name ?? o.kind);
    o.kind = String(o.kind ?? '');
    o.pos = [0, 1, 2].map((i) => num(o.pos?.[i]));
    o.turn = num(o.turn);
    o.scale = Array.isArray(o.scale) ? [0, 1, 2].map((i) => num(o.scale[i], 1)) : num(o.scale, 1);
    o.props ||= {};
    if (o.props.color !== undefined && !/^#[0-9a-f]{6}$/i.test(o.props.color)) delete o.props.color;
  }
  for (const r of w.roads) r.width = num(r.width, 8);
  w.iot ||= { board: 'ESP32', language: 'cpp', code: { cpp: '', python: '' } };
  if (!BOARDS.includes(w.iot.board)) w.iot.board = 'ESP32';
  if (!LANGUAGES.includes(w.iot.language)) w.iot.language = 'cpp';
  w.iot.code ||= { cpp: '', python: '' };
  assignPins(w);
  if (!w.iot.code.cpp && !w.iot.code.python) {
    w.iot.code.cpp = starterCode(w, 'cpp');
    w.iot.code.python = starterCode(w, 'python');
  }
  return w;
}

// ---- Devices and program ----------------------------------------------------------------------
// The world's sensors and outputs, as the game's runtime and wiring checks take devices.
export function worldDevices(w) {
  const list = [];
  for (const obj of w.objects || []) {
    if (!obj.kind.startsWith('iot/') || obj.kind.startsWith('iot/board-')) continue;
    const compId = obj.props?.componentId || obj.kind.slice(4);
    const spec = getComponentSpec(compId);
    if (!spec) continue;
    list.push({
      objectId: obj.id,
      id: spec.id,
      name: obj.name || spec.name,
      signal: spec.signal,
      output: !!spec.output,
      analog: !!spec.analog,
      resistor: spec.resistor,
      pin: obj.props?.pin,
      power: obj.props?.power !== false,
      ground: obj.props?.ground !== false,
      resistorConnected: obj.props?.resistorConnected !== false,
      area: 'World Builder',
    });
  }
  return list;
}

// Gives every device a free pin of the right kind for the world's board, in place; pins already
// set and valid are kept.
export function assignPins(w) {
  const board = w.iot?.board || 'ESP32';
  const analogPins = board === 'ESP32' ? [34, 35, 32, 33, 36, 39] : [26, 27, 28];
  const digitalPins = board === 'ESP32' ? [27, 14, 13, 4, 16, 17] : [16, 17, 18, 19, 20, 21];
  const outputPins =
    board === 'ESP32'
      ? [26, 25, 18, 19, 21, 22, 23, 5, 2, 15]
      : [15, 14, 13, 12, 11, 10, 9, 8, 7, 6];
  const allowed = new Set([...analogPins, ...digitalPins, ...outputPins]);
  const used = new Set();
  let a = 0,
    d = 0,
    o = 0;

  for (const obj of w.objects || []) {
    if (!obj.kind.startsWith('iot/') || obj.kind.startsWith('iot/board-')) continue;
    const compId = obj.props?.componentId || obj.kind.slice(4);
    const spec = getComponentSpec(compId);
    if (!spec) continue;
    obj.props ||= {};
    const currentPin = Number(obj.props.pin);
    if (
      Number.isInteger(currentPin) &&
      allowed.has(currentPin) &&
      !used.has(currentPin) &&
      (!spec.analog || analogPins.includes(currentPin))
    ) {
      used.add(currentPin);
      continue;
    }
    const pool = spec.output ? outputPins : spec.analog ? analogPins : digitalPins;
    let picked = pool.find((p) => !used.has(p));
    if (picked === undefined)
      picked = pool[(spec.output ? o++ : spec.analog ? a++ : d++) % pool.length];
    obj.props.pin = picked;
    used.add(picked);
  }
}

// When each output should be on, guessed from the sensors beside it (a lamp in the dark, a pump in
// dry soil...): the rules a world's starter program follows.
export function starterConditions(w) {
  const devices = worldDevices(w),
    sensors = devices.filter((d) => !d.output && d.signal);
  return devices
    .filter((d) => d.output)
    .map((out) => {
      if (sensors.some((s) => s.signal === 'light') && ['led', 'porch', 'rgb'].includes(out.id))
        return 'light < 1800';
      if (sensors.some((s) => s.signal === 'soil') && ['pump', 'valve'].includes(out.id))
        return 'soil < 2400';
      if (sensors.some((s) => s.signal === 'motion') && ['led', 'porch', 'buzzer'].includes(out.id))
        return 'motion == 1';
      if (sensors.some((s) => s.signal === 'temp') && ['fan', 'ac'].includes(out.id))
        return 'temp > 27';
      if (sensors.some((s) => s.signal === 'distance') && ['servo', 'gate'].includes(out.id))
        return 'distance < 50';
      const s0 = sensors[0];
      if (!s0) return 'true';
      return ADC_SIGNALS.includes(s0.signal) ? `${s0.signal} < 2000` : `${s0.signal} == 1`;
    });
}

// A program for the world's devices, in 'cpp' or 'python': worked (the rules filled in), or a
// starter with the pins, readings and outputs written and every decision left false, for a student
// to complete.
export function starterCode(w, language = w.iot?.language || 'cpp', { worked = true } = {}) {
  const devices = worldDevices(w);
  const board = w.iot?.board || 'ESP32';
  if (!devices.length) {
    return language === 'cpp'
      ? '// Place IoT sensors and actuators in the world, then program them here.\nvoid setup() {\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  delay(200);\n}\n'
      : '# Place IoT sensors and actuators in the world, then program them here.\nfrom machine import Pin, ADC\nimport time\n\nwhile True:\n    time.sleep_ms(200)\n';
  }
  const syntheticMission = {
    title: w.name || 'World Builder Mission',
    goal: 'switch each output on when the world needs it, and off again.',
    conditions: starterConditions(w).map((c) => (worked ? c : 'false')),
  };
  // Deduplicate by signal for starter code generation while preserving device pins
  const uniqueDevices = [];
  const seenSignals = new Set();
  for (const d of devices) {
    if (!d.output && seenSignals.has(d.signal)) continue;
    if (!d.output && d.signal) seenSignals.add(d.signal);
    uniqueDevices.push(d);
  }
  const code = program(syntheticMission, language, uniqueDevices, true, board);
  return worked
    ? code
    : code.replace(
        /Worked example — .*/,
        `Your program: replace each ${language === 'cpp' ? 'false' : 'False'} with when that output should be on.`,
      );
}

// ---- The world's mission ----------------------------------------------------------------------
// Readings each sensor is tested at, low then high, with names for them.
const TEST_READINGS = {
  light: [10, 90, 'Dark', 'Bright'],
  soil: [10, 90, 'Dry soil', 'Wet soil'],
  tank: [10, 90, 'Tank low', 'Tank full'],
  pond: [10, 90, 'Pond low', 'Pond full'],
  rain: [0, 90, 'Dry', 'Raining'],
  temp: [16, 34, 'Cool', 'Hot'],
  outdoorTemp: [8, 34, 'Cold outside', 'Hot outside'],
  humidity: [30, 85, 'Dry air', 'Humid'],
  distance: [20, 200, 'Something close', 'Nothing near'],
  motion: [0, 1, 'No motion', 'Motion'],
  armed: [0, 1, 'Button up', 'Button pressed'],
  pressed: [0, 1, 'Button up', 'Button pressed'],
  docked: [0, 1, 'No card', 'Card scanned'],
};
// The conditions a world's program is tested in: each sensor low and high, every combination
// for up to three kinds of sensor (more vary one at a time). [name, readings] pairs, readings as
// the program's runtime takes them.
export function worldScenarios(w) {
  const base = runtimeEnv(w.environment),
    signals = [
      ...new Set(
        worldDevices(w)
          .filter((d) => !d.output && d.signal)
          .map((d) => d.signal),
      ),
    ],
    levels = (signal) => {
      const known = TEST_READINGS[signal];
      if (known)
        return [
          [known[0], known[2]],
          [known[1], known[3]],
        ];
      return ADC_SIGNALS.includes(signal)
        ? [
            [10, signal + ' low'],
            [90, signal + ' high'],
          ]
        : [
            [0, signal + ' off'],
            [1, signal + ' on'],
          ];
    };
  if (!signals.length) return [['As built', base]];
  if (signals.length > 3)
    return signals.flatMap((signal) =>
      levels(signal).map(([value, name]) => [name, { ...base, [signal]: value }]),
    );
  let list = [['', base]];
  for (const signal of signals)
    list = list.flatMap(([name, env]) =>
      levels(signal).map(([value, label]) => [
        name ? name + ' · ' + label : label,
        { ...env, [signal]: value },
      ]),
    );
  return list;
}
// What a program switches on in each scenario: per output device (in the world's order), 1 or 0;
// or an error.
export function runWorldProgram(w, code, language) {
  const devices = worldDevices(w),
    board = w.iot?.board || 'ESP32',
    outputs = devices.filter((d) => d.output);
  try {
    const runtime = new Runtime(String(code ?? ''), language, devices, board);
    return {
      results: worldScenarios(w).map(([name, env]) => {
        let result;
        for (let i = 0; i < 25; i++) result = runtime.step(env);
        return { name, outputs: outputs.map((d) => ((result.outputs[d.pin] || 0) > 0 ? 1 : 0)) };
      }),
    };
  } catch (error) {
    return { error: error.message || String(error) };
  }
}
// The world's mission: a student's program must switch each output as the world's own program
// (the one written in the World Builder) does, in every scenario.
export function checkWorldProgram(w, code, language = w.iot?.language || 'cpp') {
  const devices = worldDevices(w),
    outputs = devices.filter((d) => d.output),
    board = w.iot?.board || 'ESP32',
    wiring = validate(devices, board),
    actual = runWorldProgram(w, code, language);
  // What the outputs should do: as the world's own program does them, in the language it was
  // written in; one that never switches anything on (never written after placing devices) gives
  // way to the rules guessed from the devices.
  const own = w.iot?.language || 'cpp';
  let expected = runWorldProgram(w, w.iot?.code?.[own] || starterCode(w, own), own);
  if (!expected.error && expected.results.every((r) => r.outputs.every((v) => !v)))
    expected = runWorldProgram(w, starterCode(w, own), own);
  if (!outputs.length)
    return { pass: false, problem: 'This world has no outputs to program.', rows: [], outputs };
  if (expected.error)
    return {
      pass: false,
      problem: "The world's own program does not run: " + expected.error,
      rows: [],
      outputs,
    };
  if (actual.error) return { pass: false, problem: actual.error, rows: [], outputs, wiring };
  const rows = expected.results.map((e, i) => ({
    name: e.name,
    expected: e.outputs,
    actual: actual.results[i].outputs,
    pass: e.outputs.every((v, k) => v === actual.results[i].outputs[k]),
  }));
  return { pass: !wiring.length && rows.every((r) => r.pass), rows, outputs, wiring };
}

// ---- Simulation -------------------------------------------------------------------------------
// The readings a program sees for the world's conditions (as the game stores them: ADC sensors
// 0-100, read by the program as level x 40.95).
export function runtimeEnv(envCfg = defaultEnvironment()) {
  return {
    ...baseEnv,
    light: envCfg.sunlight ?? 80,
    temp: envCfg.temperature ?? 24,
    outdoorTemp: envCfg.temperature ?? 24,
    humidity: envCfg.humidity ?? 50,
    rain: envCfg.rain ?? 0,
    wind: envCfg.wind ?? 12,
    cloud: envCfg.fog ?? 10,
    soil: envCfg.soilMoisture ?? 35,
    tank: envCfg.waterLevel ?? 80,
    pond: envCfg.waterLevel ?? 80,
    motion: envCfg.motion ? 1 : 0,
    occupied: envCfg.motion ? 1 : 0,
    distance: envCfg.distance ?? 120,
    dust: envCfg.dust ?? 10,
    pressed: envCfg.pressed ? 1 : 0,
    docked: envCfg.docked ? 1 : 0,
  };
}
// Sunlight 0..100 for an hour of the day (6:00..18:00 daylight curve).
export const sunlightAt = (hour) =>
  Math.max(5, Math.round(Math.max(0, Math.sin((((Number(hour) || 12) - 6) / 12) * Math.PI)) * 95));

// The cars and people that go along the world's roads and paths in a simulation. Each takes the
// nearest one to where it was put, starting beside there, goes to its end and comes back.
export const worldAgents = (w) =>
  (w.objects || []).flatMap((o) => {
    const goes = agentOf(o);
    return goes
      ? [
          {
            objectId: o.id,
            kind: o.kind,
            by: goes.kind,
            pos: [...o.pos],
            startPos: [...o.pos],
            turn: o.turn || 0,
            speed: goes.speed,
            along: null,
            back: false,
            moved: false,
          },
        ]
      : [];
  });
// The nearest place on a line to (x, z): how far along the line it is, and how far off it.
function nearestOn(pts, x, z) {
  let along = 0,
    best = { off: Infinity, along: 0 };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      dx = pts[i].x - a.x,
      dz = pts[i].z - a.z,
      long = Math.hypot(dx, dz) || 1e-6,
      t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / long ** 2)),
      off = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
    if (off < best.off) best = { off, along: along + long * t };
    along += long;
  }
  return best;
}
function placeOn(pts, along) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      long = Math.hypot(b.x - a.x, b.z - a.z);
    if (along <= long || i === pts.length - 1) {
      const t = Math.min(1, along / (long || 1));
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dx: (b.x - a.x) / (long || 1),
        dz: (b.z - a.z) / (long || 1),
      };
    }
    along -= long;
  }
}
const lengthOf = (pts) =>
  pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);
// How far from a path someone may be put and still take it; others walk about where they are.
const PATH_REACH = 12;
function wayOf(agent, roads) {
  const walks = agent.by === 'person',
    [x, , z] = agent.startPos;
  let best = null;
  for (const road of roads) {
    if ((road.kind === 'footpath') !== walks) continue;
    const pts = sampleRoadPoints(road.points, road.curvature);
    if (pts.length < 2) continue;
    const near = nearestOn(pts, x, z);
    if ((!walks || near.off < PATH_REACH) && (!best || near.off < best.off))
      best = { road, pts, ...near };
  }
  return best;
}
function moveAgent(agent, w, dt) {
  const way = wayOf(agent, w.roads || []);
  if (!way) return;
  const { road, pts } = way,
    long = lengthOf(pts);
  agent.along ??= way.along;
  agent.along += dt * agent.speed * (agent.back ? -1 : 1);
  if (agent.along >= long) {
    agent.along = long;
    agent.back = true;
  } else if (agent.along <= 0) {
    agent.along = 0;
    agent.back = false;
  }
  const at = placeOn(pts, agent.along),
    side = agent.back ? -1 : 1,
    width = Number(road.width) || 8,
    // Cars keep to the left of a road that is wide enough for two.
    lane = agent.by === 'vehicle' && width >= 6 ? width / 4 : 0,
    x = at.x + at.dz * side * lane,
    z = at.z - at.dx * side * lane;
  agent.pos = [round(x, 2), round(terrainHeightAt(w.terrain, x, z), 2), round(z, 2)];
  agent.turn = round(Math.atan2(at.dx * side, at.dz * side), 3);
  agent.moved = true;
}

const isOn = (outputs, d) => (outputs[d.pin] || 0) > 0;
// What the outputs do to the world: whether a gate is open.
export const gateOpen = (w, outputs) =>
  worldDevices(w).some((d) => ['servo', 'gate', 'motor'].includes(d.id) && isOn(outputs, d));

// One step of a simulation. `sim` holds simEnvironment, simOutputs, simAgents, simTime, simLogs,
// simError and runtime (a Runtime running the world's program, or null), as the World Builder's
// session and the game's world player both keep them, and optionally readings: signals set by
// hand (a button pressed, someone in front of a motion sensor) over the conditions. It is updated
// in place.
export function stepWorldSim(sim, w, dtSeconds = 0.2) {
  sim.simTime = round(sim.simTime + dtSeconds, 2);

  // Step microcontroller program
  if (sim.runtime) {
    try {
      const res = sim.runtime.step({
        ...runtimeEnv(sim.simEnvironment || w.environment),
        ...sim.readings,
      });
      sim.simOutputs = res.outputs || {};
      if (res.logs?.length) {
        sim.simLogs.push(...res.logs);
        if (sim.simLogs.length > 40) sim.simLogs.splice(0, sim.simLogs.length - 40);
      }
    } catch (err) {
      sim.simError = err.message || String(err);
    }
  }

  // Apply actuator outputs to world objects (e.g. pump waters soil, fan cools the room)
  const devices = worldDevices(w),
    outputs = sim.simOutputs;
  const pumpActive = devices.some(
    (d) => ['pump', 'valve', 'valve2'].includes(d.id) && isOn(outputs, d),
  );
  const coolingActive = devices.some((d) => ['fan', 'ac'].includes(d.id) && isOn(outputs, d));

  if (pumpActive && sim.simEnvironment) {
    sim.simEnvironment.soilMoisture = Math.min(
      100,
      round(sim.simEnvironment.soilMoisture + dtSeconds * 2, 1),
    );
  }
  if (coolingActive && sim.simEnvironment) {
    sim.simEnvironment.temperature = Math.max(
      16,
      round(sim.simEnvironment.temperature - dtSeconds * 0.4, 1),
    );
  }

  // Step road/path agents while obeying red traffic signals
  const redSignalActive = devices.some(
    (d) => ['red', 'red2', 'waitLight'].includes(d.id) && isOn(outputs, d),
  );
  if (!redSignalActive) for (const agent of sim.simAgents || []) moveAgent(agent, w, dtSeconds);
}

// ---- The 3D scene -----------------------------------------------------------------------------
// Lamps of the program's: while a world has one, its street lights follow it instead of the dark.
const LAMPS = ['led', 'porch', 'rgb', 'lightB'];
// Garden lanterns, which carry their light in one box of glass.
const LANTERNS = ['garden/lantern', 'garden/stone-lantern', 'garden/patio-lamp'];
const LANTERN_GLASS = ['#e3d1a1', '#dac7a1', '#d6c28d'];
// Dark enough for the lights to be on.
export const isDark = ({ sunlight = 85, timeOfDay = 12 } = {}) =>
  Number(sunlight) < 28 || Number(timeOfDay) < 5.5 || Number(timeOfDay) > 19.5;

// Homes and other buildings, whose windows glow after dark as they do in the game's cities, all but
// the odd one.
const LIVED_IN = /^(building|home|town|modular)\//;
const LIT_PANE = { color: '#ffd98a', emission: 0.75, opacity: 0.95 };
const unlit = (m) =>
  Math.abs(Math.sin(m.pos[0] * 12.9898 + m.pos[1] * 4.1 + m.pos[2] * 78.233) * 43758.5) % 1 < 0.22;

// What an object of the world gives light from: { glows: parts with how bright they are by day and
// by night, lamps: where their light falls from, panes: windows with how they look by day }.
function lightsOf(kind, parts) {
  const glows = [],
    lamps = [],
    panes = LIVED_IN.test(kind)
      ? parts
          .filter((m) => m.isWindow && !unlit(m))
          .map((m) => ({
            m,
            day: { color: m.color, emission: m.emission || 0, opacity: m.opacity ?? 1 },
          }))
      : [],
    lamp = (m, range, down = 0.2) =>
      lamps.push({ pos: [m.pos[0], m.pos[1] - down, m.pos[2]], color: [1, 0.86, 0.62], range });
  for (const m of parts) {
    if (m.poolOpacity) glows.push({ m, key: 'opacity', day: 0, night: m.poolOpacity });
    else if (m.streetLamp) {
      glows.push({ m, key: 'emission', day: 0, night: 1 });
      lamp(m, 10, 1);
    } else if (m.nightLight) {
      glows.push({ m, key: 'emission', day: m.emission || 0, night: m.nightLight });
      if (m.lamp) lamp(m, 6);
    } else if (m.shape === 'shade') {
      glows.push({ m, key: 'emission', day: m.emission || 0, night: 0.7 });
      lamp(m, 5);
    } else if (LANTERNS.includes(kind) && LANTERN_GLASS.includes(m.color)) {
      glows.push({ m, key: 'emission', day: 0, night: 0.9 });
      lamp(m, 5.5, 0);
    }
  }
  return { glows, lamps, panes };
}

// What a scene is made of: everything built for one object is kept under its id with what it was
// built from (`key`), so that a scene made again takes over all that has not changed.
const LISTS = [
  'objects',
  'colliders',
  'roofs',
  'windows',
  'people',
  'animals',
  'vehicles',
  'monuments',
];
// The ground as one number, to tell whether it has changed.
function groundKey(terrain) {
  if (!terrain) return 'none';
  let h = 7;
  for (const v of terrain.heights || []) h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0;
  for (const paint of terrain.paints || [])
    h = (Math.imul(h, 31) + paint.charCodeAt(0) * 7 + paint.length) | 0;
  return h + '|' + JSON.stringify(terrain.waters || []);
}
const LIVES = /^(person|animal|vehicle)\/|^infra\/(vehicle-car|pedestrian)$/;

// The world as the game's renderers draw it (objects, colliders, roofs, lamps, sky; people, animals,
// vehicles and landmarks for world-builder/living.js and the renderer). In a simulation (`playing`),
// outputs light lamps and open gates. Returns the model, with each placed object's parts in
// model.objectParts. `last`: the world's scene before this one: what has not changed is taken from
// it, and it is returned itself when nothing has.
export function buildWorldScene(
  w,
  {
    playing = false,
    outputs = {},
    environment = w.environment,
    hideRoofs = false,
    maxVisibleStory = 10,
    layers = w.layers,
    // Doors and gates opened or closed by hand in a simulation, by object id.
    opened = null,
    // Imported models' measured sizes, by asset id ([w, h, d, centre y]), once each has loaded.
    // A model not yet measured gets a faint stand-in box in the editor and nothing in the game,
    // which draws the model itself.
    modelSizes = null,
    last = null,
  } = {},
) {
  const model = {
    ...Object.fromEntries(LISTS.map((list) => [list, []])),
    rooms: [],
    lamps: [],
    objectParts: new Map(),
    made: new Map(),
    mesh(shape, pos, size, color, extra = {}) {
      const m = {
        shape,
        pos: [...pos],
        size: [...size],
        color,
        rotation: [0, 0, 0],
        ...extra,
      };
      this.objects.push(m);
      return m;
    },
    cylinder(x, y, z, r, h, color, extra = {}) {
      return this.mesh('cylinder', [x, y, z], [r * 2, h, r * 2], color, extra);
    },
    sphere(x, y, z, r, color, extra = {}) {
      return this.mesh('sphere', [x, y, z], [r * 2, r * 2, r * 2], color, extra);
    },
    floorHeight: (x, z) => terrainHeightAt(w.terrain, x, z),
  };
  let changed = !last;
  const keep = (id, key, build) => {
    const was = last?.made.get(id);
    if (was?.key === key) {
      for (const list of LISTS) for (const item of was.added[list]) model[list].push(item);
      model.made.set(id, was);
      return was.result;
    }
    changed = true;
    const from = LISTS.map((list) => model[list].length),
      result = build(),
      added = Object.fromEntries(LISTS.map((list, i) => [list, model[list].slice(from[i])]));
    model.made.set(id, { key, result, added });
    return result;
  };

  const layerMap = new Map((layers || DEFAULT_LAYERS).map((l) => [l.id, l]));
  const isLayerVisible = (layerId) => layerMap.get(layerId)?.visible !== false;
  const ground = groundKey(w.terrain);

  model.sky = keep('(sky)', '', () => addSky(model));
  if (isLayerVisible('terrain'))
    keep('(ground)', ground, () => buildTerrainMeshes(model, w.terrain));
  if (isLayerVisible('infrastructure'))
    keep('(roads)', ground + JSON.stringify(w.roads || []), () =>
      buildRoadMeshes(model, w.roads, w.terrain, terrainHeightAt),
    );

  const activeOutputs = playing ? outputs : {},
    devices = worldDevices(w),
    dark = isDark(environment),
    byProgram = playing && devices.some((d) => LAMPS.includes(d.id)),
    lit = byProgram ? devices.some((d) => LAMPS.includes(d.id) && isOn(activeOutputs, d)) : dark,
    gateActive = playing && gateOpen(w, activeOutputs);

  for (const obj of w.objects || []) {
    if (obj.hidden || !isLayerVisible(obj.layer || layerForKind(obj.kind))) continue;
    const imported = obj.kind.startsWith('imported/') ? obj.kind.slice('imported/'.length) : null;
    if (imported && !modelSizes) {
      model.objectParts.set(obj.id, []);
      continue;
    }
    // In a simulation, doors open by hand and gates by the program.
    let instance = obj;
    if (playing) {
      const starts = obj.props?.doorOpen ?? getAssetSpec(obj.kind)?.defaultProps?.doorOpen ?? false,
        byGate =
          gateActive &&
          (['modular/gate', 'modular/door', 'building/garage'].includes(obj.kind) ||
            obj.props?.behavior === 'servo'),
        doorOpen = byGate || (opened?.has(obj.id) ? !starts : starts);
      if (doorOpen !== starts) instance = { ...obj, props: { ...(obj.props || {}), doorOpen } };
    }
    const importedSize = imported ? modelSizes.get(imported) : undefined,
      on = obj.kind.startsWith('iot/') ? activeOutputs[obj.props?.pin] || 0 : 0,
      { parts, lights } = keep(
        obj.id,
        JSON.stringify([
          instance.kind,
          instance.name,
          instance.pos,
          instance.turn,
          instance.scale,
          instance.props,
          hideRoofs,
          maxVisibleStory,
          importedSize,
          on,
          // Whoever moved about in a simulation is back in their place after it.
          LIVES.test(obj.kind) && playing,
        ]),
        () => {
          const built = buildAssetInstance(model, instance, {
            hideRoofs,
            maxVisibleStory,
            deviceOutputs: activeOutputs,
            importedSize,
          });
          return { parts: built.parts, lights: lightsOf(obj.kind, built.parts) };
        },
      );
    model.objectParts.set(obj.id, parts);
    for (const { m, key, day, night } of lights.glows) m[key] = lit ? night : day;
    for (const { m, day } of lights.panes) Object.assign(m, dark ? LIT_PANE : day);
    if (lit) model.lamps.push(...lights.lamps);
    if (on > 0 && ['led', 'porch', 'rgb'].includes(obj.props?.componentId || obj.kind.slice(4)))
      model.lamps.push({
        pos: [obj.pos[0], obj.pos[1] + 2.2, obj.pos[2]],
        color: [1.0, 0.92, 0.72],
        range: 9.5,
      });
  }
  if (!changed && model.made.size === last.made.size) {
    last.lamps = model.lamps;
    return last;
  }
  return model;
}
// The lamps nearest a place, as many as the renderer can light with.
export const nearestLamps = (model, [x, , z], most = 8) =>
  (model.lamps || [])
    .map((lamp) => ({ lamp, d: (lamp.pos[0] - x) ** 2 + (lamp.pos[2] - z) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, most)
    .map(({ lamp }) => lamp);

// Finishes a scene for drawing (materials); kept apart so the editor can add its markers first.
export function prepareWorldScene(model) {
  prepareWorldMaterials(model);
  // Those are the game's own house's: a world has only what was put in it.
  model.visualShadows = [];
  return model;
}

// ---- Walking a world --------------------------------------------------------------------------
// How far from the centre anyone can walk (the terrain is 128 m across), and how wide a walker is.
export const WALK_LIMIT = 62;
const BODY = 0.45;
export const blockedAt = (colliders, x, z) =>
  colliders.some((c) => Math.abs(x - c.x) < c.w / 2 + BODY && Math.abs(z - c.z) < c.d / 2 + BODY);
const inside = (v) => Math.max(-WALK_LIMIT, Math.min(WALK_LIMIT, v));
// A step from [x, y, z] by (dx, dz) across the world: walls and solid objects stop it, sliding
// along them; the walker stands on the ground. Returns the new [x, y, z].
export function walkStep(w, colliders, [x, , z], dx, dz) {
  let nx = x,
    nz = z;
  if (!blockedAt(colliders, inside(x + dx), z)) nx = inside(x + dx);
  if (!blockedAt(colliders, nx, inside(z + dz))) nz = inside(z + dz);
  return [nx, terrainHeightAt(w.terrain, nx, nz), nz];
}
// Where a walker starts: the world's spawn, or the nearest free spot to it.
export function startPosition(w, colliders) {
  const [sx, , sz] = w.spawn || [0, 0, 12];
  for (let r = 0; r <= 30; r += 1.5)
    for (let a = 0; a < (r ? 12 : 1); a++) {
      const x = sx + Math.cos((a / 12) * Math.PI * 2) * r,
        z = sz + Math.sin((a / 12) * Math.PI * 2) * r;
      if (Math.abs(x) <= WALK_LIMIT && Math.abs(z) <= WALK_LIMIT && !blockedAt(colliders, x, z))
        return [x, terrainHeightAt(w.terrain, x, z), z];
    }
  return [sx, terrainHeightAt(w.terrain, sx, sz), sz];
}

// Which way they look first: towards what stands in the world, its devices most of all. As a turn
// about the vertical, 0 being +z.
export function startFacing(w, [x, , z]) {
  let fx = 0,
    fz = 0;
  for (const { kind, pos, hidden } of w.objects || []) {
    if (hidden) continue;
    const dx = pos[0] - x,
      dz = pos[2] - z,
      far = Math.hypot(dx, dz);
    if (far < 0.5) continue;
    const weight = (kind.startsWith('iot/') ? 4 : 1) / (far * (1 + far / 20));
    fx += dx * weight;
    fz += dz * weight;
  }
  // Nothing on one side more than the other: the middle of the world.
  return Math.hypot(fx, fz) > 0.05 ? Math.atan2(fx, fz) : Math.atan2(-x, -z);
}

// What a walker can use by hand: inputs (a button, keypad or card reader, by the signal it sets)
// and doors and gates.
const HAND_SIGNALS = { pressed: 'press', armed: 'press', docked: 'scan a card at' };
const HINGED = ['modular/door', 'modular/gate', 'modular/wall-door'];
export function usable(obj) {
  if (obj.kind.startsWith('iot/')) {
    const signal = getComponentSpec(obj.props?.componentId || obj.kind.slice(4))?.signal;
    return HAND_SIGNALS[signal] ? { kind: 'input', signal, verb: HAND_SIGNALS[signal] } : null;
  }
  if (HINGED.includes(obj.kind)) return { kind: 'door', verb: 'open or close' };
  if (
    obj.kind.startsWith('building/') ||
    getAssetSpec(obj.kind)?.defaultProps?.doorOpen !== undefined
  )
    return { kind: 'door', verb: 'open or close the doors of' };
  return null;
}
// Where an object is used from: its doors, for a building.
function reachedAt(obj) {
  const [x, , z] = obj.pos,
    spots =
      HINGED.includes(obj.kind) || obj.kind.startsWith('iot/')
        ? [[0, 0]]
        : obj.kind.startsWith('building/')
          ? [[0, (Number(obj.props?.depth) || getAssetSpec(obj.kind)?.size?.[2] || 6) / 2]]
          : doorPlaces(obj.kind),
    turn = obj.turn || 0,
    [sx, , sz] = Array.isArray(obj.scale) ? obj.scale : [obj.scale || 1, 1, obj.scale || 1],
    c = Math.cos(turn),
    s = Math.sin(turn);
  return spots.map(([lx, lz]) => [x + lx * sx * c + lz * sz * s, z - lx * sx * s + lz * sz * c]);
}
// The nearest object within reach to use, as { obj, kind, verb }, or null.
export function nearestUsable(w, [x, , z], reach = 2.6) {
  let best = null,
    distance = reach;
  for (const obj of w.objects || []) {
    if (obj.hidden) continue;
    const use = usable(obj);
    if (!use || Math.hypot(obj.pos[0] - x, obj.pos[2] - z) > 60) continue;
    for (const [px, pz] of reachedAt(obj)) {
      const d = Math.hypot(px - x, pz - z);
      if (d <= distance) [best, distance] = [{ obj, ...use }, d];
    }
  }
  return best;
}
// Whether a walker at [x, y, z] is seen by one of the world's motion sensors.
export const motionSeen = (w, [x, , z], range = 4.5) =>
  worldDevices(w).some((d) => {
    if (d.signal !== 'motion') return false;
    const obj = w.objects.find((o) => o.id === d.objectId);
    return !!obj && Math.hypot(obj.pos[0] - x, obj.pos[2] - z) <= range;
  });

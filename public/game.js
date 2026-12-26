import { settingsFor } from './people/character-settings.js';
import { recreationLots } from './world/community-recreation.js';
import { migrateNeighbourAreas } from './people/neighbour-profiles.js';
import { civicLots } from './world/community-civic.js';
import { residentialLots } from './world/community-residences.js';
import { communityStations, COMMUNITY_ORIGIN } from './world/community-world.js';
import { bridgeX, COURT, LANDMARK_AREA, landmarkPlace } from './world/landmark-places.js';
import {
  residentsForSections,
  createGreetingTracker,
  isHousehold,
} from './people/section-residents.js';
import { HOME_AREAS } from './world/home-areas.js';
import { IOT_SITES, MOST_SPOTS, siteOf } from './world/iot-site-list.js';
import {
  createConversation,
  chooseRequest,
  sendConversationMessage,
  nearestCharacter,
} from './people/conversations.js';
import { Turns } from './people/liveliness.js';
import {
  components,
  missions,
  baseEnv,
  defaults,
  validate,
  program,
  missionBudget,
} from './quests/missions.js';
import { localSkyDate, DEFAULT_OBSERVER } from './world/astronomy.js';
import { Runtime } from './sim/runtime.js';
import { World3D } from './world/world3d.js';
import { toWorld, fromWorld, deviceState } from './world/world-math.js';
import { visitRequest, visitEntry, stepToward } from './people/household-visits.js';
import { ADC_SIGNALS, ADC_SCALE, outputLevel } from './sim/signals.js';
import { catalogueEnvMeta, catalogueToggles } from './quests/catalogue-devices.js';
import { locations, locationById, adaptMissions, progressForLocation } from './game/locations.js';
import { WeatherService, advanceEnvironment, servoLevel } from './game/weather.js';
import { advancedMenu } from './sim/advanced-tools.js';
import {
  createLabState,
  simulateBatch,
  residentRoutine,
  updateResources,
  faultCases,
  scenarios,
} from './sim/lab.js';
import {
  renderLabPanel,
  updateCircuit,
  updateResourcesPanel,
  scenarioOptions,
} from './sim/lab-panels.js';
import { projectFiles, zipFiles } from './game/project-package.js';
import { isLocationUnlocked, completedQuestCount } from './game/locations.js';
import { setupTravel, weatherHTML } from './ui/travel.js';
import { esc, setHTML } from './game/html.js';
import { sanitizeSaved } from './game/persistence.js';
import {
  forgetPlace,
  freeProjectKey,
  isFreeKey,
  localReadings,
  sharedPins,
  SPOT_NAME_LENGTH,
  spotName,
  standingWork,
} from './game/town-work.js';
import { highlight } from './sim/syntax-highlight.js';
import { SerialPlotter, findThresholds, PLOT_LIMIT } from './sim/plotter.js';
import { timelineResults } from './quests/quest-timeline.js';
import { expeditionResults } from './quests/expedition.js';
import { diagnose } from './sim/diagnostics.js';
import { createBugHunt, scoreBugHunt } from './quests/bug-hunt.js';
import { explainCode, removeExplanations, hasExplanations } from './sim/code-explain.js';
import { readProject, ImportError, IMPORT_LIMITS, PROJECT_FORMAT } from './game/project-import.js';
import { formatCode as formatSource, FormatError, INDENT } from './sim/code-format.js';
import { coachSteps, readingText } from './sim/code-coach.js';
import { checkPredictions } from './quests/weather-quests.js';
import { neededNow, situationReason } from './quests/situation.js';
import { boundaryScenarios } from './quests/quest-boundaries.js';
import { conversationHTML } from './ui/conversation-view.js';
import { predictionHTML } from './ui/prediction-view.js';
import { declutterLabels, nameNearLabels } from './world/world-labels.js';
import { icon, deviceIcon, badgeIcon } from './ui/icons.js';
import { attachAssist } from './sim/editor-assist.js';
import { simulateDay, dayLogQuestions, dayLogCSV } from './sim/day-log.js';
import { dayLogHTML } from './ui/day-log-view.js';
import { securityCases, dashboardQuests } from './quests/challenges.js';
import { dashboardHTML, dashboardLiveHTML } from './ui/dashboard-view.js';
import { BoardLink, readingsToEnv, outputLine, boardProgram } from './sim/hardware.js';
import { boardPanelHTML } from './ui/board-view.js';
import { technicianLook } from './people/character-outfits.js';
import { townMap, workMarks, mapOffset, MAP_SCALE } from './ui/town-map.js';
import { questWay, inMetres, onMap } from './ui/quest-way.js';
import { sensorReading, outputReading, wireRows, controllerRows } from './ui/device-card.js';
import { wireStates } from './sim/pins.js';
import { townOutputAreas } from './quests/community-quests.js';
import {
  parseQuestFile,
  loadCustomQuests,
  customChallenge,
  QuestError,
  QUEST_LIMITS,
} from './quests/custom-quests.js';
import { buildProgressReport, progressFileName } from './game/progress-report.js';
import {
  understandingQuestions,
  answerQuestion,
  understandingScore,
} from './quests/understanding.js';
import { readPlayTarget, findPerson, besidePerson } from './game/editor-play.js';
import { WORLDS, worldSummaries, worldUrl } from './game/custom-worlds.js';
const $ = (id) => document.getElementById(id);
// The test copy at /dev/ (channel.js) saves separately so trying it never changes the main site's
// progress. It starts from a copy of the main site's progress until it first saves.
const CHANNEL = globalThis.IOTQUEST_CHANNEL || '',
  MAIN_STORAGE_KEY = 'iotquest-v1',
  STORAGE_KEY = CHANNEL ? 'iotquest-' + CHANNEL + '-v1' : MAIN_STORAGE_KEY,
  TICK_MS = 200,
  ADVANCED_COMPONENT_XP = 150,
  EVIDENCE_LIMIT = 50,
  FULL_TEST_EVIDENCE = 5,
  IMPORT_BACKUPS = 3;
const areas = HOME_AREAS.map((a) => [...a]);
const baseAreas = areas.map((a) => [...a]);
// A play-test from the IoT Quest Editor (editor-play.js) starts fresh and never saves.
const PLAY = readPlayTarget(globalThis.location?.search, {
  locationIds: locations.map((l) => l.id),
  questCount: missions.length,
  worldIds: (WORLDS?.worlds || []).map((w) => String(w.id)),
});
// A play-test of a World Builder world: worlds play on their own page, which saves nothing either.
if (PLAY?.world) globalThis.location.replace(worldUrl(PLAY.world, { editorPlay: true }));
let saved = {};
if (!PLAY)
  try {
    saved = sanitizeSaved(
      JSON.parse(
        localStorage.getItem(STORAGE_KEY) ||
          (CHANNEL && localStorage.getItem(MAIN_STORAGE_KEY)) ||
          '{}',
      ),
    );
  } catch {}
let state = {
  mission: 0,
  language: 'cpp',
  board: 'ESP32',
  projects: {},
  completed: {},
  xp: 0,
  env: { ...baseEnv },
  name: 'Technician',
  appearance: '🧑‍🔧',
  color: '#547b5b',
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  sound: false,
  theme: 'system',
  player: { x: 48, y: 77 },
  ...saved,
};
state.env = { ...baseEnv, ...state.env };
state.projects = state.projects || {};
state.completed = state.completed || {};
state.activeLocation = locationById(state.activeLocation) ? state.activeLocation : 'legacy';
state.locationProgress = state.locationProgress || {};
migrateNeighbourAreas(state);
state.weatherByLocation = state.weatherByLocation || {};
state.weatherMode = state.weatherMode || 'live';
state.difficulty = state.difficulty || 'beginner';
state.legacyMission = state.legacyMission ?? state.mission;
state.legacyBoard = state.legacyBoard || state.board;
state.legacyEnv = state.legacyEnv || { ...state.env };
state.travelScreen = true;
let travelController = null;
let weatherRevision = 0,
  weatherLoading = false;
const weatherService = new WeatherService({
  useProxy: true,
  // Relative, so the same build works at a domain root or under a path such as /IoTQuest/.
  proxyURL: 'api/weather',
  fetchImpl:
    typeof fetch === 'function'
      ? fetch
      : async () => {
          throw Error('Weather unavailable');
        },
  storage: localStorage,
});
const currentLocation = () => locationById(state.activeLocation);
function locationProfile() {
  if (state.activeLocation === 'legacy') return state;
  return (state.locationProgress[state.activeLocation] ??= {
    projects: {},
    completed: {},
    mission: 0,
    board: state.board,
    env: { ...baseEnv },
  });
}
const currentCompletions = () => locationProfile().completed;
// Adapting all quests copies each one, and mission() runs many times every 200 ms tick, so the
// list is kept until the destination or difficulty changes (quests are not modified once built).
let adaptedFor = null,
  adaptedMissions = null;
const activeMissions = () => {
  const key = state.activeLocation + '|' + state.difficulty;
  if (adaptedFor !== key) {
    adaptedMissions = adaptMissions(missions, currentLocation(), state.difficulty);
    adaptedFor = key;
  }
  return adaptedMissions;
};
let activeFault = null,
  selectedDevice = null,
  // The device whose card is open, and what had the keyboard's focus before.
  cardFor = null,
  cardOpener = null,
  lastInputs = {},
  outputKinds = {},
  // The full scale of each output's last write (1 digital, 255 analogWrite, 1023 duty, ...).
  outputScales = {},
  inFlight = false,
  requestEnv = null,
  inspectionVariables = {};
const labState = () => (project().lab ??= createLabState());
let world3d = null;
// Free build at a place in the town names that place and whoever looks after it.
function freeAreaHost() {
  const companion = { resident: 'Maya', role: 'Your creative companion' },
    meta = freePlace && nativeAreas().find((a) => a[0] === freePlace)?.[3];
  if (!meta) return { area: 'House & garden', ...companion };
  const actor = world3d?.model.actors?.find((a) => a.community && a.area === freePlace),
    lot = recreationLots.find((b) => b.type === meta.communityType),
    site = siteOf(meta.communityType);
  return {
    area: freePlace,
    resident: lot?.resident ?? site?.keeper ?? actor?.name ?? companion.resident,
    role: lot?.role ?? site?.role ?? actor?.role ?? companion.role,
  };
}

const communityAreaNames = Object.fromEntries(
  Object.entries(communityStations).map(([type, [name]]) => [type, name]),
);
// Without the 3D world (before it loads, or without WebGL) the areas still exist for quests and
// installs; they lie beside the property, off the map, so renderAreas shows no marker for them.
function nativeAreas() {
  if (world3d?.model.community?.areas) return world3d.model.community.areas;
  const landmark = fromWorld(bridgeX(false), COURT.z);
  return [
    ...Object.entries(communityStations).map(([type, [name, x, z]]) => {
      const p = fromWorld(COMMUNITY_ORIGIN.x + x, COMMUNITY_ORIGIN.z + z);
      return [
        name,
        p.x,
        p.y,
        {
          communityType: type,
          ...(recreationLots.some((b) => b.type === type)
            ? { recreation: true, district: recreationLots.find((b) => b.type === type).district }
            : {}),
        },
      ];
    }),
    [landmarkPlace(state.activeLocation).name, landmark.x, landmark.y, { ...LANDMARK_AREA }],
    ...IOT_SITES.map(({ type, name, near }) => {
      const p = fromWorld(COMMUNITY_ORIGIN.x + near[0], COMMUNITY_ORIGIN.z + near[1]);
      return [name, p.x, p.y, { communityType: type, site: true }];
    }),
  ];
}
const isTownPlace = (name) => !!name && nativeAreas().some((a) => a[0] === name);
function allAreas() {
  return [...areas, ...nativeAreas()];
}
function isNativeCommunityProject() {
  return (
    !activeFault &&
    ((!free && missions[state.mission]?.communityQuest) ||
      project().devices.some((d) => Object.values(communityAreaNames).includes(d.area)))
  );
}
// Slider values the student set for scene-driven channels; kept for this quest only, not saved.
let sensorOverrides = {};
function refreshCommunityInputs() {
  delete project().sensorOverrides;
  const sim = world3d?.model.community?.sim;
  if (!sim || !isNativeCommunityProject()) return;
  const sensors = sim.sensors();
  state.env = withBoard({
    ...state.env,
    bay: sensors.bay,
    spaces: sensors.spaces,
    pedRequest: sensors.request,
    vibration: sensors.vibration,
    ...sensorOverrides,
  });
}
// Work left in the town: each place there has a controller of its own, and what is installed at it
// stays when the technician goes on to the next. A program left running there goes on running, in
// one worker for them all (sim/town-worker.js).
const standing = () => (locationProfile().standing ??= {});
// What was left at the place that is on the bench.
const leftHere = () => (activeFault ? undefined : locationProfile().standing?.[openPlace()]);
// The place in the town that is on the bench, or null while work is at the home.
const openPlace = () => {
  const name = !activeFault && free ? freePlace : mission().area;
  return isTownPlace(name) ? name : null;
};
let placed = [],
  townWorker = null,
  // Whether the worker has yet to answer.
  townBusy = false;
// Keeps what is on the bench as the work at its place. Bug hunts and other challenges are exercises
// and leave the place as it was.
function leaveWork(isRunning) {
  const place = activeFault ? null : openPlace();
  if (!place) return;
  const key = projectKey(),
    { devices } = project();
  if (devices.length)
    standing()[place] = {
      key,
      language: state.language,
      running: isRunning,
      local: localReadings(devices, state.env),
    };
  else if (leftHere()?.key === key) delete standing()[place];
}
// The readings a place is left with, for its sensors to go on from.
function leaveReadings() {
  const left = leftHere();
  if (left?.key === projectKey()) left.local = localReadings(project().devices, state.env);
}
// Shows and runs what stands in the town apart from the place on the bench.
function syncTown() {
  const before = new Map(placed.map((work) => [work.place, work]));
  placed = standingWork(locationProfile(), {
    open: openPlace(),
    openKey: projectKey(),
    exists: isTownPlace,
  });
  for (const work of placed) {
    // One that was running is not switched off for a moment.
    const { outputs, scales, env, running: was } = before.get(work.place) || {};
    if (was && work.running) Object.assign(work, { outputs, scales, env });
    work.sharedOutputs = sharedPins(work.place, work.outputs);
    work.streets = townOutputAreas.has(work.place);
  }
  const programs = placed
    .filter((work) => work.running && work.code !== undefined)
    .map(({ place, code, language, wired, board, local }) => ({
      ...{ place, code, language, devices: wired, board, local },
    }));
  if (!programs.length) {
    townWorker?.terminate();
    townWorker = null;
    townBusy = false;
    return;
  }
  if (!townWorker) {
    townWorker = new Worker('sim/town-worker.js', { type: 'module' });
    townBusy = false;
    townWorker.onmessage = ({ data }) => {
      townBusy = false;
      for (const work of placed) {
        const result = data.results?.[work.place];
        if (!result) continue;
        if (result.error) {
          // It stands there switched off until the technician comes back to it.
          Object.assign(work, { running: false, outputs: {}, sharedOutputs: {} });
          if (standing()[work.place]) standing()[work.place].running = false;
          toast('The program at ' + work.place + ' stopped: ' + result.error);
          save();
          continue;
        }
        if (!work.running) continue;
        const { outputs, scales, env } = result;
        Object.assign(work, { outputs, scales, env });
        work.sharedOutputs = sharedPins(work.place, outputs);
        if (standing()[work.place]) standing()[work.place].local = env;
      }
    };
    townWorker.onerror = () => {
      townWorker = null;
      townBusy = false;
    };
  }
  townWorker.postMessage({ programs });
}
// The most steps the town's programs take at once: with the clock turned up each step is longer.
const TOWN_STEPS = 5;
function tickTown() {
  if (!townWorker || townBusy || labState().paused || speed === 0) return;
  const sensors = world3d?.model.community?.sim.sensors(),
    passing = Object.fromEntries(
      placed
        .filter((work) => work.running && 'motion' in work.local)
        .map((work) => [work.place, !!world3d?.someoneAt?.(work.place)]),
    ),
    count = Math.min(TOWN_STEPS, Math.ceil(speed));
  townBusy = true;
  townWorker.postMessage({
    env: {
      ...state.env,
      ...(sensors && {
        bay: sensors.bay,
        spaces: sensors.spaces,
        pedRequest: sensors.request,
        vibration: sensors.vibration,
      }),
    },
    passing,
    ms: (TICK_MS * speed) / count,
    count,
  });
}
// How the work at a place in the town is going: 'empty', 'installed' or 'running'.
function placeProgress(name) {
  if (name === openPlace() && project().devices.length) return running ? 'running' : 'installed';
  const work = placed.find((p) => p.place === name);
  return work ? (work.running ? 'running' : 'installed') : 'empty';
}
// The project last shown on the bench, and the controller and language chosen for everything else
// while the ones at a place in the town are used there.
let onBench = null,
  chosen = null;
function putBackChosen() {
  if (chosen) Object.assign(state, chosen);
  chosen = null;
}
// Coming to a place where work was left, the bench has the controller and language that are there.
const benchKey = () => [state.activeLocation, projectKey()].join(':');
function takeUpWork() {
  const key = benchKey();
  if (onBench === key) return false;
  logs = [];
  onBench = key;
  putBackChosen();
  const left = leftHere();
  if (left?.key !== projectKey()) return false;
  const { board, language } = state,
    there = { board: project().board || board, language: left.language };
  if (there.board !== board || there.language !== language) {
    chosen = { board, language };
    Object.assign(state, there);
  }
  if (!left.running || state.travelScreen) return false;
  // Back where a program was left running, it is still running, on what its sensors read by now.
  Object.assign(state.env, left.local);
  return true;
}
// Free build at another place in the town, or at the home (null): that place's own project. It
// starts from what a quest left there.
function buildAt(place) {
  if (!free || place === freePlace) return false;
  stop(false);
  const { projects } = locationProfile(),
    before = projectKey();
  freePlace = place;
  // A program written before anything was installed comes along to where that is done.
  if (!projects[before]?.devices?.length && !projects[projectKey()] && projects[before]) {
    projects[projectKey()] = projects[before];
    delete projects[before];
  }
  currentPassed = false;
  testResults = [];
  startFreeProject();
  return true;
}
function startFreeProject() {
  const { projects } = locationProfile(),
    left = freePlace && standing()[freePlace],
    from = left && projects[left.key],
    key = projectKey();
  if (!from || left.key === key || projects[key]?.devices?.length) return;
  projects[key] = {
    devices: structuredClone(from.devices),
    code: { ...from.code },
    board: from.board,
  };
  left.key = key;
}
let allConditions = false;
let tab = 'code',
  free = false,
  // Where in the town the free build on the bench is, or null for the home.
  freePlace = null,
  view = 'world',
  focusArea = null,
  zoom = 1,
  speed = 1,
  running = false,
  worker = null,
  timer = null,
  watchdog = null,
  outputs = {},
  logs = [],
  simTime = 0,
  testResults = [],
  currentPassed = false,
  edited = false,
  errorLine = null,
  npcTime = 0;
let activeConversation = null;
// Who is speaking in the open chat: the two take turns, each for as long as their words take to say
// (people/liveliness.js).
let chatTurns = new Turns();
const chatSaid = new WeakSet();
const greetingTracker = createGreetingTracker();
const mission = () =>
  activeFault?.track === 'custom'
    ? activeFault.mission
    : activeFault?.track
      ? {
          ...missions[0],
          title: activeFault.title,
          goal: activeFault.goal,
          ids: activeFault.ids,
          quote:
            activeFault.track === 'security'
              ? '“This works, but it is not safe. Can you find the weakness and fix it?”'
              : '“I would love to see and control the house from my phone. Can you connect it?”',
          hint: activeFault.hints[0],
          learn:
            activeFault.track === 'security'
              ? ['MQTT', 'Security', 'Testing']
              : ['MQTT', 'Publish', 'Subscribe'],
          badge: activeFault.track === 'security' ? 'Security fixer' : 'Dashboard builder',
          conditions: [],
          scenarios: [],
          xp: 40,
        }
      : activeFault
        ? {
            ...(activeFault.mission || missions[0]),
            title: activeFault.title,
            quote: activeFault.mission
              ? '“Someone broke my program. Can you spot what is wrong before you fix it?”'
              : '“Find the fault, repair it, and show why the circuit works.”',
            xp: 40,
          }
        : free
          ? {
              title: 'Your smart world',
              ...freeAreaHost(),
              quote:
                '“What would you like to make smarter? Explore, try an idea, and see what happens. Your toolkit is open.”',
              goal: 'Build your own connected home. Choose any components and use the language guide to program them.',
              ids: [],
              xp: 0,
              badge: 'Maker',
              learn: ['Experiment', 'Create', 'Debug'],
              hint: 'Start with one sensor and one output. Install both, connect 3.3 V, GND and signal pins, then read the sensor and write to the output.',
              conditions: ['light < 1800'],
              scenarios: [],
            }
          : activeMissions()[state.mission];
// Key for a quest's project and completion record in the current location profile.
const missionKey = (index = state.mission) =>
  (state.difficulty === 'advanced' && currentLocation() ? 'advanced:' : '') + index;
const activeKey = () => (activeFault ? 'fault:' + activeFault.id : missionKey());
// Where a pass is recorded; bug hunts reward once per mission, whatever the language or board.
const completionKey = () => activeFault?.rewardKey ?? activeKey();
// The project on the bench: a quest's, or free build's at the place where the technician works.
const projectKey = () =>
  !activeFault && free ? freeProjectKey(locationProfile().projects, freePlace) : activeKey();
const project = () => {
  const key = projectKey();
  const projects = locationProfile().projects;
  // Repair quests start with their devices already installed and wired, with a fault to find.
  if (!projects[key])
    projects[key] = {
      devices: (!activeFault && !free && mission().prewired?.(state.board, defaults)) || [],
      code: {},
      board: state.board,
    };
  return projects[key];
};
// Each project records the controller its pins and code are for. Older saves did not: their
// board is worked out from the pins (ESP32 and Pico pin sets differ), else taken as the current one.
function projectBoard(p) {
  if (p.board) return p.board;
  const ds = (p.devices || []).filter((d) => components.some((c) => c.id === d.id));
  if (!ds.length) return state.board;
  const family = (b) => (b === 'ESP32' ? 'esp' : 'pico'),
    misfit = (b) => {
      const wired = ds.map((d) => ({ ...d, power: true, ground: true, resistorConnected: true })),
        planned = defaults(
          ds.map((d) => d.id),
          b,
        );
      return validate(wired, b).length * 10 - ds.filter((d, i) => d.pin === planned[i].pin).length;
    },
    other = state.board === 'ESP32' ? 'Raspberry Pi Pico' : 'ESP32';
  if (misfit(other) >= misfit(state.board)) return state.board;
  // Pico and Pico W share pins; the one whose code is not stored aside is the one in use.
  if (family(other) === 'pico')
    return ['Raspberry Pi Pico', 'Raspberry Pi Pico W'].find((b) => !p.codeByBoard?.[b]) || other;
  return other;
}
// Moves a project to another controller: pins are remapped and each board keeps its own code
// (its pin numbers differ), so switching back restores it. Returns the restored code, if any.
function remapProject(p, board, previous = projectBoard(p)) {
  const plannedDevices = defaults(
    p.devices.map((d) => d.id),
    board,
  );
  p.devices = p.devices.map((d, i) => ({ ...d, pin: plannedDevices[i].pin }));
  // A repair quest not yet passed starts again from its faulty wiring for the new board, so
  // changing controller cannot repair it.
  const prewired = !activeFault && !free && mission().prewired;
  if (prewired && !currentCompletions()[completionKey()]) p.devices = prewired(board, defaults);
  p.codeByBoard = { ...p.codeByBoard, [previous]: p.code };
  const kept = p.codeByBoard[board];
  delete p.codeByBoard[board];
  // A challenge starts again from its own program (the unsafe one to repair), not a blank one.
  const source = activeFault?.source || activeFault?.starter,
    rebuilt = (lang) => source(lang, plannedDevices);
  p.code = kept || (source ? { cpp: rebuilt('cpp'), python: rebuilt('python') } : {});
  p.board = board;
  return kept;
}
// The controller is chosen per place, so a quest last worked on before the board was changed in
// another quest still has the old board's pins and code: it is moved over as changeBoard would.
// Bug hunts are left alone (each board has its own hunt).
function adaptProjectToBoard() {
  if (activeFault?.kind === 'hunt') return;
  const p = project(),
    from = projectBoard(p);
  if (from === state.board) {
    p.board = state.board;
    return;
  }
  if (!p.devices.length && !Object.keys(p.code || {}).length) {
    p.board = state.board;
    return;
  }
  remapProject(p, state.board, from);
  for (const key of Object.keys(coachStep))
    if (key.startsWith(state.activeLocation + ':' + activeKey() + ':')) delete coachStep[key];
}
const planned = () => defaults(mission().ids.length ? mission().ids : ['ldr', 'led'], state.board);
const code = () =>
  project().code[state.language] ??
  program(mission(), state.language, planned(), false, state.board);
let saveTimer = null;
// Coalesce saves during rapid input such as typing; flushed when the page is hidden.
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 600);
}
window.addEventListener('pagehide', () => saveTimer && save());
// All progress is one saved copy. When another tab (or the installed app) saves, this tab's copy
// is out of date: saving it would write older progress back over the newer one (a forgotten tab
// saves live weather every minute). So this tab stops saving and offers a reload instead.
let staleTab = false;
const RECOVERY_KEY = STORAGE_KEY + '-unsaved';
function keepUnsavedCode() {
  const unsaved = {
    at: new Date().toISOString(),
    location: state.activeLocation,
    project: projectKey(),
    language: state.language,
    code: code(),
  };
  try {
    if (!PLAY) localStorage.setItem(RECOVERY_KEY, JSON.stringify(unsaved));
  } catch {}
  return unsaved;
}
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || staleTab) return;
  staleTab = true;
  // Typing saves 600 ms after the last key. Those edits cannot go into the shared copy without
  // overwriting the other tab's newer progress, so the code is kept in its own recovery entry
  // (never read back automatically) and offered here to copy.
  const unsaved = saveTimer ? keepUnsavedCode() : null;
  clearTimeout(saveTimer);
  saveTimer = null;
  stop(false);
  $('saved').textContent = 'Not saved: progress changed in another tab';
  document.getElementById('updateBar')?.remove();
  const bar = document.createElement('div');
  bar.id = 'updateBar';
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML =
    '<span>Your progress changed in another tab.' +
    (unsaved ? ' Your latest typing was not saved.' : '') +
    '</span>' +
    (unsaved ? '<button type="button" id="showUnsaved">Show unsaved code</button>' : '') +
    '<button type="button" id="reloadStale">Reload</button>';
  document.body.append(bar);
  $('reloadStale').onclick = () => location.reload();
  if (unsaved)
    $('showUnsaved').onclick = () =>
      modal(
        'Unsaved code',
        '<div class="guide"><p>Copy this before you reload: it was typed just before another tab saved, so it is not in your saved progress.</p></div><pre class="unsaved-code">' +
          esc(unsaved.code) +
          '</pre>',
      );
});
// Adopt simulation-owned fields from a worker/batch result without replacing the lab object,
// so panels holding a reference keep writing to the saved state.
function adoptSimulatedLab(next) {
  const lab = labState();
  lab.resources = next.resources;
  lab.elapsedMs = next.elapsedMs;
  if (next.stationSamples) lab.stationSamples = next.stationSamples;
}
// Record evidence; consecutive edits merge into one session entry, and test evidence
// is capped separately so editing cannot evict it.
function recordEvidence(entry) {
  const lab = labState();
  lab.evidence = (Array.isArray(lab.evidence) ? lab.evidence : []).filter(
    (e) => e && typeof e === 'object',
  );
  const last = lab.evidence.at(-1);
  if (
    entry.type === 'edit' &&
    last?.type === 'edit' &&
    last.owner === entry.owner &&
    last.role === entry.role &&
    Date.parse(entry.at) - Date.parse(last.lastAt || last.at) < 60000
  ) {
    last.lastAt = entry.at;
    last.count = (last.count || 1) + 1;
    return;
  }
  lab.evidence.push(entry);
  trimEvidence(lab);
}
function trimEvidence(lab) {
  const tests = lab.evidence.filter((e) => e.type === 'test').slice(-EVIDENCE_LIMIT),
    other = lab.evidence.filter((e) => e.type !== 'test').slice(-EVIDENCE_LIMIT);
  lab.evidence = lab.evidence.filter((e) => tests.includes(e) || other.includes(e));
  // Every saved test run held a full copy of the code, wiring and results (about 2 KB each), and
  // all progress shares one browser store of about 5 MB. Older runs keep a short summary.
  for (const e of tests.slice(0, -FULL_TEST_EVIDENCE)) {
    delete e.code;
    delete e.devices;
    // Defensive: imported or old records may hold anything here.
    if (e.results)
      e.results = (Array.isArray(e.results) ? e.results : [])
        .filter((r) => r && typeof r === 'object')
        .map(({ name, pass }) => ({ name: String(name ?? ''), pass: pass === true }));
  }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (staleTab) return;
  if (PLAY) {
    $('saved').textContent = 'Editor play-test · progress is not saved';
    return;
  }
  // The controller and language of the work area on the bench are kept with it (takeUpWork).
  const { board, language } = chosen || state;
  if (state.activeLocation !== 'legacy') {
    const p = locationProfile();
    p.mission = state.mission;
    p.board = board;
    p.env = { ...state.env };
  } else {
    state.legacyMission = state.mission;
    state.legacyBoard = board;
    state.legacyEnv = { ...state.env };
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, board, language }));
    $('saved').textContent = 'Saved on this device';
  } catch {
    $('saved').textContent = 'Local saving unavailable';
    // Usually the browser's storage is full (or blocked): say so once, clearly, so the student
    // can download their progress before closing the page.
    if (!save.warned) {
      save.warned = true;
      toast(
        'Your progress could not be saved in this browser. Download your progress or project before closing this page.',
      );
    }
  }
}
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('visible');
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => $('toast').classList.remove('visible'), 4300);
}
function modal(title, html) {
  activeConversation = null;
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  $('modal').showModal();
}
$('closeModal').onclick = () => $('modal').close();
$('modal').addEventListener('close', () => {
  activeConversation = null;
});
$('modal').addEventListener('click', (e) => {
  if (e.target === $('modal')) {
    const r = $('modal').getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      $('modal').close();
  }
});
function markEdited({ typing = false } = {}) {
  labState().attempts++;
  recordEvidence({
    at: new Date().toISOString(),
    type: 'edit',
    owner: state.name,
    role: labState().role,
  });
  currentPassed = false;
  edited = true;
  testResults = [];
  errorLine = null;
  // Changed work stands there until it is run again.
  leaveWork(false);
  renderSteps();
  if (typing) saveSoon();
  else save();
}
function renderMission() {
  // Pausing belongs to the clock the student sees (speed 0, or a program held in the debugger),
  // not to each quest's saved lab: otherwise a quest paused earlier stays frozen at 1×.
  labState().paused = speed === 0 || (!!state.debugPaused && running);
  const goesOn = takeUpWork();
  adaptProjectToBoard();
  syncSkyControls();
  let m = mission();
  $('missionTitle').textContent = m.title;
  $('mapMission').textContent = m.title;
  showOnMinimap();
  $('missionArea').innerHTML = icon('map-pin') + esc(m.area);
  $('missionXp').textContent = m.xp + ' XP';
  $('missionBudget').textContent = free
    ? 'Free build · lifetime estimates in Budgets'
    : 'Assessment budget: ' +
      missionBudget(m).wh +
      ' Wh · ' +
      missionBudget(m).litres +
      ' L. Fixed test window.';
  $('missionNumber').innerHTML = free
    ? 'Free build'
    : 'Quest ' +
      (state.mission + 1) +
      ' of ' +
      activeMissions().length +
      (m.weatherQuest ? ' <span>Weather quest</span>' : '');
  $('residentName').textContent = m.resident;
  $('residentRole').textContent = m.role;
  $('residentAvatar').textContent = m.resident[0];
  $('request').textContent = m.quote;
  renderSituation();
  $('hint').textContent = m.hint;
  $('hint').hidden = true;
  $('xp').textContent = state.xp;
  $('testMission').textContent = free ? 'Run your creation' : 'Test your solution';
  renderSteps();
  renderAreas();
  renderEnvironment();
  renderBench();
  renderEffects();
  syncTown();
  if (goesOn) run({ resumed: true });
}
let wire = { quest: null, live: 0 };
function renderSteps() {
  let m = mission(),
    ds = project().devices,
    installed = m.ids.every((id) => ds.some((d) => d.id === id)) && ds.length > 0,
    wired = installed && validate(ds, state.board).length === 0;
  let checks = [installed, wired, running || currentPassed, currentPassed];
  let active = checks.findIndex((x) => !x);
  // The steps are terminals on one wire. It is live as far as the first step still to do, and a
  // length that has just gone live fills in.
  const live = active < 0 ? checks.length : active,
    quest = [state.activeLocation, activeKey(), free].join(),
    before = wire.quest === quest ? wire.live : live;
  wire = { quest, live };
  $('steps').innerHTML = [
    'Install your components',
    'Connect the circuit',
    'Write and run your code',
    'Test in different conditions',
  ]
    .map(
      (s, i) =>
        '<div class="step ' +
        (checks[i] ? 'complete' : i === active ? 'current' : '') +
        (i < live ? ' live' : '') +
        (i < live && i >= before ? ' going-live' : '') +
        '"><i>' +
        (checks[i] ? icon('check', 12) : i + 1) +
        '</i><span>' +
        s +
        '</span></div>',
    )
    .join('');
  $('deviceCount').textContent = ds.length;
}
const envMeta = {
  light: ['Sunlight', '%', 0, 100, 'Night', 'Day'],
  soil: ['Soil moisture', '%', 0, 100, 'Dry', 'Wet'],
  tank: ['Water tank', '%', 0, 100, 'Empty', 'Full'],
  temp: ['Temperature', '°C', 0, 45, 'Cold', 'Hot'],
  outdoorTemp: ['Outdoor temperature', '°C', -10, 45, 'Cold', 'Hot'],
  wind: ['Wind speed', ' km/h', 0, 80, 'Calm', 'Windy'],
  cloud: ['Cloud cover', '%', 0, 100, 'Clear', 'Overcast'],
  rain: ['Rain', '%', 0, 100, 'Clear', 'Downpour'],
  distance: ['Distance', 'cm', 0, 300, 'Near', 'Far'],
  pot: ['Potentiometer', '%', 0, 100, 'Minimum', 'Maximum'],
  humidity: ['Humidity', '%', 0, 100, 'Dry', 'Humid'],
  vibration: ['Machine vibration', '', 0, 100, 'Normal', 'Fault'],
  bay: ['Loading bay occupied', '', 0, 1, 'Clear', 'Vehicle present'],
  pedRequest: ['Pedestrian request', '', 0, 1, 'Released', 'Requested'],
  spaces: ['Available spaces', '', 0, 1, 'Occupied', 'Free'],
  pond: ['Pond level', '%', 0, 100, 'Low', 'Full'],
  ...catalogueEnvMeta,
};
// On/off conditions shown as checkboxes rather than sliders.
const TOGGLE_LABELS = {
  motion: 'Resident moving nearby',
  door: 'Garage door open',
  armed: 'Security armed',
  occupied: 'Residents at home',
  ...catalogueToggles,
};
// Conditions shown in the panel: only what this quest's sensors (and any extra sensors
// installed in the circuit) can read, unless the player asks to explore every condition.
function relevantSignals() {
  return [
    ...new Set([
      ...planned()
        .filter((d) => !d.output)
        .map((d) => d.signal),
      ...project()
        .devices.filter((d) => !d.output)
        .map((d) => d.signal),
      ...(free || allConditions
        ? [
            'light',
            'soil',
            'tank',
            'temp',
            'rain',
            'motion',
            'door',
            'armed',
            'distance',
            'pot',
            'humidity',
            'outdoorTemp',
            'wind',
            'cloud',
            'pond',
            'occupied',
          ]
        : []),
    ]),
  ];
}
// Predict, then check: in a live-weather quest, the student says whether each output will be on
// with today's readings, then compares that with their running program.
let prediction = { key: null, readings: '', picks: {}, result: null };
function renderPrediction(show) {
  const devices = project().devices,
    outputDevices = devices.filter((d) => d.output),
    readings = readingText(state.env, devices),
    key = state.activeLocation + '|' + activeKey();
  $('predictCheck').hidden = !show || !outputDevices.length;
  if ($('predictCheck').hidden) return;
  if (prediction.key !== key) prediction = { key, readings, picks: {}, result: null };
  // New live readings make an old comparison misleading.
  if (prediction.readings !== readings) Object.assign(prediction, { readings, result: null });
  $('predictCheck').innerHTML = predictionHTML(prediction, outputDevices, readings);
  document.querySelectorAll('[data-predict-pin]').forEach(
    (b) =>
      (b.onclick = () => {
        prediction.picks[b.dataset.predictPin] = b.dataset.predictOn === 'true';
        prediction.result = null;
        renderPrediction(true);
      }),
  );
  $('checkPrediction').onclick = () => {
    if (!running) {
      toast('Run your program first, then check your prediction.');
      return;
    }
    prediction.result = checkPredictions(prediction.picks, devices, outputs);
    renderPrediction(true);
  };
}
function renderEnvironment() {
  const weatherQuest = !free && !activeFault && mission().weatherQuest;
  $('weatherQuestNote').hidden = !weatherQuest;
  $('weatherQuestDescription').textContent = currentLocation()
    ? state.weatherMode === 'live'
      ? 'Run your code with local weather readings. Live data may use a labelled fallback if unavailable. Tests check fixed weather scenarios, so you can finish in any weather.'
      : 'Try the practice sliders or switch to live local weather. Tests check fixed weather scenarios, so you can finish in any weather.'
    : 'Choose a destination for live local weather, or use practice readings here. Tests check fixed weather scenarios.';
  $('useLiveQuestWeather').hidden = !!currentLocation() && state.weatherMode === 'live';
  $('useLiveQuestWeather').textContent = currentLocation()
    ? 'Use live weather'
    : 'Choose a destination';
  $('useLiveQuestWeather').onclick = () =>
    currentLocation() ? setWeatherMode('live') : returnToGlobe();
  renderPrediction(weatherQuest && !!currentLocation() && state.weatherMode === 'live');
  const signals = relevantSignals(),
    scope = free || allConditions ? '' : 'Showing what this quest’s sensors read. ';
  $('conditionsNote').textContent =
    scope +
    (currentLocation()
      ? state.weatherMode === 'live'
        ? 'Simulated sensors · outdoor climate follows local weather.'
        : 'Practice conditions · sliders control the simulated climate.'
      : 'Set the weather and the rooms, and watch your devices respond.');
  $('envControls').innerHTML =
    signals
      .map((s) => {
        if (Object.hasOwn(TOGGLE_LABELS, s))
          return (
            '<label class="toggle-row">' +
            TOGGLE_LABELS[s] +
            '<input type="checkbox" data-env="' +
            s +
            '" ' +
            (state.env[s] ? 'checked' : '') +
            '></label>'
          );
        let meta = envMeta[s];
        if (!meta) return '';
        return (
          '<div class="env-row"><label for="env-' +
          s +
          '"><span>' +
          meta[0] +
          '</span><strong id="value-' +
          s +
          '">' +
          Math.round(state.env[s] ?? 0) +
          meta[1] +
          '</strong></label><input id="env-' +
          s +
          '" type="range" data-env="' +
          s +
          '" min="' +
          meta[2] +
          '" max="' +
          meta[3] +
          '" ' +
          (currentLocation() &&
          state.weatherMode === 'live' &&
          ['light', 'rain', 'humidity', 'wind', 'cloud', 'outdoorTemp'].includes(s)
            ? 'disabled'
            : '') +
          ' value="' +
          (state.env[s] ?? 0) +
          '"><div class="range-endpoints"><span>' +
          meta[4] +
          '</span><span>' +
          meta[5] +
          '</span></div></div>'
        );
      })
      .join('') +
    '<button class="text-btn more-conditions" id="moreConditions">' +
    (allConditions ? 'Show quest conditions' : 'Explore all conditions') +
    '</button>';
  $('moreConditions').onclick = () => {
    allConditions = !allConditions;
    renderEnvironment();
  };
  document.querySelectorAll('[data-env]').forEach((el) =>
    el.addEventListener('input', () => {
      state.env[el.dataset.env] = el.type === 'checkbox' ? Number(el.checked) : Number(el.value);
      if (
        isNativeCommunityProject() &&
        ['bay', 'spaces', 'pedRequest', 'vibration'].includes(el.dataset.env)
      )
        sensorOverrides[el.dataset.env] = state.env[el.dataset.env];
      updateReadings();
      renderEffects();
      // A slider fires on every step it moves; save once it settles.
      saveSoon();
    }),
  );
}
function renderAreas() {
  $('areas').innerHTML = allAreas()
    // The 3D world places every marker; the flat map can only show the ones on the property.
    .filter(([, x, y]) => world3d || (x >= 0 && x <= 100 && y >= 0 && y <= 100))
    .map(
      ([name, x, y, meta]) =>
        '<button class="area-marker ' +
        (mission().area === name ? 'mission-area' : '') +
        (meta?.site ? ' site' : '') +
        '" data-area="' +
        esc(name) +
        '" style="left:' +
        x +
        '%;top:' +
        y +
        '%">' +
        esc(name) +
        '</button>',
    )
    .join('');
  mappedWork = '';
  document
    .querySelectorAll('[data-area]')
    .forEach(
      (b) => (b.onclick = () => enterArea(b.dataset.area, { keepProject: keepCurrentProject() })),
    );
}
// Visiting a building by its area marker, the overview or E beside it keeps a free build, a
// teacher quest or other challenge, and a program running at the home; otherwise it starts that
// building's quest. A program running at a place in the town goes on there by itself.
const keepCurrentProject = () => free || !!activeFault || (running && !openPlace());
// Whether the technician came to where they are working on foot, and so stays there afterwards.
let walkedIn = false;
// stay: they are standing in it already, and start work where they are.
function enterArea(name, { keepProject = false, stay = false } = {}) {
  let a = allAreas().find((a) => a[0] === name);
  if (!a) return;
  const native = a[3]?.communityType,
    done = (i) => !!currentCompletions()[missionKey(i)],
    here = (m) => m.communityQuest && m.area === name,
    // The landmark has a run of quests: back there with one done, the next begins.
    next = a[3]?.landmark ? activeMissions().findIndex((m, i) => here(m) && !done(i)) : -1,
    // Where free build of the technician's own stands, that is taken up again.
    ownWork = isFreeKey(locationProfile().standing?.[name]?.key);
  // Selecting a workstation uses the same immediate placement as home/garden areas.
  if (
    native &&
    !keepProject &&
    (free ||
      activeFault ||
      !mission().communityQuest ||
      mission().area !== name ||
      ownWork ||
      (next >= 0 && done(state.mission)))
  ) {
    const index = next >= 0 ? next : activeMissions().findIndex(here);
    if (index >= 0 && !ownWork) selectMission(index);
    else if (!free) buildFreely(name);
  }
  // Free build goes along: every place in the town has a controller of its own.
  const moved = buildAt(native ? name : null);
  walkedIn = stay;
  if (stay) world3d.workIn(name);
  else {
    world3d?.returnToProperty();
    if (native) world3d?.focusCommunityArea(name);
  }
  focusArea = a;
  view = 'detail';
  zoom = 1.9;
  const landing = {
    x: a[1],
    y:
      a[2] +
      (a[3]?.regionalNeighbour || a[3]?.civicSection || a[3]?.recreation || a[3]?.site ? 0 : 5),
  };
  if (!stay) state.player = world3d?.findFree(landing) ?? landing;
  const p = toWorld(state.player);
  greetingTracker.acknowledge({ x: p[0], z: p[2] }, characterPositions());
  save();
  $('worldTip').textContent = 'Press E to install devices here';
  setMapView();
  if (native) {
    if (!stay) world3d?.snapCamera();
    setLayout('split');
    renderMission();
    // Where a program is running there is something to see in its code already.
    switchTab(running ? 'code' : 'inventory');
  } else if (moved) renderMission();
  updatePlayer();
  $('world').focus();
  checkVisits();
}
const landscapeTip = () =>
  world3d?.realm
    ? world3d.realm.name +
      ' · click it to work there' +
      (world3d.realm.open ? ' · river valley · wildlife' : ' · floating isles · wildlife')
    : 'Mountains · river valley · lake · wildlife';
function setMapView() {
  $('world').classList.toggle('sky-view', view === 'sky');
  if (view === 'sky') $('worldTip').textContent = 'Drag to look around · scroll to zoom';
  else if (view === 'landscape') $('worldTip').textContent = landscapeTip();
  const a = focusArea,
    tx = a ? (50 - a[1]) * zoom : 0,
    ty = a ? (50 - a[2]) * zoom : 0;
  $('mapLayer').style.transform = world3d
    ? 'none'
    : 'translate(' + tx + '%,' + ty + '%) scale(' + zoom + ')';
  strolled = 0;
  world3d?.setView(view, a, zoom);
  if ($('followCamera')) $('followCamera').setAttribute?.('aria-pressed', 'false');
  showView();
}
// Names where the picture is: the room or view chosen or, out walking, the place the technician is in.
function showPlace() {
  const walking = view === 'world' && world3d?.follow,
    name =
      focusArea?.[0] ??
      (view === 'house'
        ? 'Inside the house'
        : view === 'garden'
          ? 'The garden'
          : (walking && world3d.placeName?.(state.player)) ||
            currentLocation()?.city ||
            'Willowbrook home');
  if ($('location').dataset.place === name) return;
  $('location').dataset.place = name;
  $('location').innerHTML = icon('map-pin') + esc(name);
}
// Says which view it is: the roofs' button, the minimap, the name of the place and the view buttons.
function showView() {
  const a = focusArea;
  updateRoofToggle();
  // The minimap matches the 3D view, which draws the community (and its buildings close up)
  // unflipped even when the home is mirrored.
  $('minimap')?.classList.toggle('mirrored', !!world3d?.mirrored);
  showPlace();
  $('returnBtn').hidden = view === 'world';
  const inside =
    a && (a[0].includes('room') || ['Kitchen', 'Bathroom', 'Garage', 'Bedroom'].includes(a[0]));
  document
    .querySelectorAll('[data-view]')
    .forEach((b) =>
      b.classList.toggle(
        'selected',
        b.dataset.view === view ||
          (view === 'detail' && b.dataset.view === (inside ? 'house' : 'garden')),
      ),
    );
}
// Leaving a community workstation brings the player back home, unless they walked there.
function leaveCommunityArea() {
  const working = world3d?.indoorArea;
  world3d?.returnToProperty();
  if (!working || walkedIn) return;
  state.player = world3d.findFree({ x: 48, y: 77 });
  updatePlayer();
}
// On foot the technician goes wherever they like: walking out of where they were working ends the
// work there, and once they walk out of the picture the camera comes along.
function keepUp() {
  const left = world3d.indoorArea && !world3d.stillIn(state.player);
  if (left) {
    world3d.leaveArea();
    walkedIn = true;
  } else if (world3d.follow) return;
  // Seen from high over the town, a few steps are enough to go down to them.
  else if (world3d.communityView ? strolled < STROLL : world3d.inPicture(state.player)) return;
  view = 'world';
  focusArea = null;
  world3d.walkAlong();
  showView();
  $('followCamera').setAttribute('aria-pressed', 'true');
}
function changeView(v) {
  if (state.layout === 'code') setLayout('split');
  leaveCommunityArea();
  view = v;
  focusArea = v === 'house' ? ['House', 34, 25] : v === 'garden' ? ['Garden', 74, 52] : null;
  zoom = v === 'world' || v === 'sky' || v === 'landscape' ? 1 : 1.5;
  setMapView();
}
// Where a place is first seen from: close beside the technician.
function arriveBesideTechnician() {
  if (!world3d?.arrive) return;
  world3d.arrive(state.player);
  updateRoofToggle();
  $('minimap')?.classList.toggle('mirrored', !!world3d.model.mirrored);
  $('followCamera').setAttribute('aria-pressed', 'true');
}
document
  .querySelectorAll('[data-view]')
  .forEach((b) => (b.onclick = () => changeView(b.dataset.view)));
$('returnBtn').onclick = () => changeView('world');
$('resetCamera').onclick = () => {
  world3d?.resetCamera(view, focusArea, zoom);
  $('followCamera').setAttribute('aria-pressed', 'false');
};
$('zoomIn').onclick = () => {
  if (world3d?.zoomFollowing?.(true)) return;
  zoom = Math.min(3, zoom + 0.25);
  setMapView();
};
$('zoomOut').onclick = () => {
  if (world3d?.zoomFollowing?.(false)) return;
  zoom = Math.max(view === 'landscape' ? 0.6 : 1, zoom - 0.25);
  if (zoom === 1 && !['sky', 'landscape', 'community'].includes(view)) {
    leaveCommunityArea();
    view = 'world';
    focusArea = null;
  }
  setMapView();
};
$('clockSpeed').onchange = () => setClockSpeed(Number($('clockSpeed').value));
function updatePlayer() {
  $('player').style.left = state.player.x + '%';
  $('player').style.top = state.player.y + '%';
  $('player').querySelector('.player-body').textContent = state.appearance;
  $('player').querySelector('small').textContent = state.name === 'Technician' ? 'You' : state.name;
  $('player').querySelector('small').style.setProperty?.('--toolkit', state.color);
  showOnMinimap();
}
// The minimap: the home and garden, or away from it the town with the technician in the middle.
let mappedTown = null,
  mappedWork = '';
// The work areas on the map and their marks in the world, by how the work at each is going.
function showWork() {
  const { sites, ownSpots } = world3d?.model.community || {};
  if (!sites) return;
  const work = [...sites, ...ownSpots].map((s) => ({ ...s, progress: placeProgress(s.name) })),
    key = work.map((s) => s.name + s.progress).join();
  if (key === mappedWork) return;
  mappedWork = key;
  const marks = $('miniTown').querySelector?.('.mini-work');
  if (marks) marks.innerHTML = workMarks(work);
  for (const el of document.querySelectorAll('[data-area]')) {
    const { progress } = work.find((s) => s.name === el.dataset.area) || {};
    for (const state of ['installed', 'running']) el.classList.toggle(state, progress === state);
  }
}
function showOnMinimap() {
  showPlace();
  const away = !!world3d?.model.community && !world3d.atHome(state.player),
    map = $('minimap'),
    dot = $('miniPlayer').style;
  map?.classList.toggle('in-town', away);
  dot.left = away ? '50%' : state.player.x + '%';
  dot.top = away ? '50%' : state.player.y + '%';
  markQuest(map, away);
  if (!away) return;
  if (mappedTown !== world3d.model) {
    mappedTown = world3d.model;
    $('miniTown').innerHTML = townMap(mappedTown);
    mappedWork = '';
  }
  showWork();
  const [x, , z] = toWorld(state.player),
    [left, top] = mapOffset(mappedTown, x, z);
  $('miniTown').style.transform =
    `translate(${Math.round(left + map.clientWidth / 2)}px, ${Math.round(top + map.clientHeight / 2)}px)`;
}
// Where the quest is to be done, as an area, or null when there is none to go to.
const questArea = () => (!free && allAreas().find((a) => a[0] === mission().area)) || null;
// The quest's mark on the minimap: where it is, or at the edge nearest to it.
function markQuest(map, away) {
  const mark = $('miniQuest'),
    area = questArea();
  mark.hidden = !area || !map?.clientWidth;
  if (mark.hidden) return;
  const { clientWidth: w, clientHeight: h } = map;
  let at = [(area[1] / 100) * w, (area[2] / 100) * h];
  if (away) {
    const [x, , z] = toWorld({ x: area[1], y: area[2] }),
      [px, , pz] = toWorld(state.player);
    at = [w / 2 + (x - px) * MAP_SCALE, h / 2 + (z - pz) * MAP_SCALE];
  }
  const { x, y, beyond } = onMap(...at, w, h);
  mark.style.left = Math.round(x) + 'px';
  mark.style.top = Math.round(y) + 'px';
  mark.classList.toggle('beyond', beyond);
}
// What sets how wide the arrow's button is, so the names in the world keep clear of it.
let questWayShape = '',
  // The work offered where the technician is standing.
  workOffered = '';
// Out walking, an arrow and a distance lead to the quest. Runs every frame, so the page is only
// touched when what it says changes.
function showQuestWay(engine) {
  const button = $('questWay'),
    area = view === 'world' && !activeFault ? questArea() : null;
  if (button.hidden !== !area) button.hidden = !area;
  if (!area) {
    questWayShape = '';
    return;
  }
  const [x, , z] = toWorld({ x: area[1], y: area[2] }),
    [px, , pz] = toWorld(state.player),
    way = questWay([px, pz], [x, z], engine.yaw, engine.mirrored),
    says = way.here ? 'You’re here' : inMetres(way.metres),
    key = area[0] + says + way.words;
  questWayShape = area[0] + way.here;
  if (button.dataset.says !== key) {
    button.dataset.says = key;
    $('questWayPlace').textContent = area[0];
    $('questWayFar').textContent = says;
    button.classList.toggle('here', way.here);
    button.setAttribute(
      'aria-label',
      way.here
        ? 'You are at the quest: ' + area[0]
        : `Quest: ${area[0]}, ${inMetres(way.metres)}, ${way.words}. Go straight there`,
    );
  }
  const turn = `rotate(${way.turn}deg)`;
  if ($('questWayArrow').style.transform !== turn) $('questWayArrow').style.transform = turn;
}
$('questWay').onclick = () => {
  const area = questArea();
  if (area) enterArea(area[0], { keepProject: true });
};
function move(dir, amount = 1.1) {
  if (view === 'sky') return;
  if (state.travelScreen || $('modal').open) return;
  if (world3d) {
    state.player = world3d.move(state.player, dir, amount);
    updatePlayer();
    checkResidentGreetings();
    return;
  }
  state.player.x = Math.max(
    8,
    Math.min(94, state.player.x + (dir === 'right' ? amount : dir === 'left' ? -amount : 0)),
  );
  state.player.y = Math.max(
    10,
    Math.min(92, state.player.y + (dir === 'down' ? amount : dir === 'up' ? -amount : 0)),
  );
  updatePlayer();
  checkResidentGreetings();
}
$('rotateLeft').onclick = () => {
  if (world3d) world3d.yaw -= Math.PI / 6;
};
$('rotateRight').onclick = () => {
  if (world3d) world3d.yaw += Math.PI / 6;
};
$('followCamera').onclick = () => {
  if (!world3d) return;
  if (view === 'sky') changeView('world');
  world3d.setFollow(!world3d.follow);
  $('followCamera').setAttribute('aria-pressed', String(world3d.follow));
};
$('openSky').onclick = () => changeView('sky');
$('findMoon').onclick = () => {
  changeView('sky');
  if (!world3d) toast('Finding the moon needs the 3D world view.');
  else if (world3d.findMoon()) zoom = 3;
  else
    toast(
      'The moon is below the horizon at this location and time. Try simulated time or a different date.',
    );
};
function syncSkyControls() {
  $('skyModeSelect').value = state.skyMode === 'simulated' ? 'simulated' : 'live';
  $('skyDateInput').disabled = state.skyMode !== 'simulated';
  $('skyDateInput').value =
    state.skyDate ||
    localSkyDate(new Date(), currentLocation()?.timezone || DEFAULT_OBSERVER.timezone);
}
$('skyModeSelect').onchange = () => {
  state.skyMode = $('skyModeSelect').value === 'simulated' ? 'simulated' : 'live';
  if (!state.skyDate)
    state.skyDate = localSkyDate(
      new Date(),
      currentLocation()?.timezone || DEFAULT_OBSERVER.timezone,
    );
  syncSkyControls();
  save();
};
$('skyDateInput').onchange = () => {
  if ($('skyDateInput').value && $('skyDateInput').checkValidity?.())
    state.skyDate = $('skyDateInput').value;
  syncSkyControls();
  save();
};
syncSkyControls();
$('expandWorld').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else
    $('world')
      .requestFullscreen?.()
      .catch(() => toast('Fullscreen is unavailable in this browser.'));
};
let keys = new Set(),
  moveFrame = 0;
// Ways only just pressed: a quick tap, over before the next frame, is still a step.
const TAP_MS = 90,
  pressed = new Map();
function hold(dir) {
  if (!keys.has(dir)) pressed.set(dir, performance.now());
  keys.add(dir);
}
const directions = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};
document.addEventListener('keydown', (e) => {
  if (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
    e.ctrlKey ||
    e.metaKey ||
    state.travelScreen
  )
    return;
  if (directions[e.key]) {
    e.preventDefault();
    hold(directions[e.key]);
  }
  // The space bar jumps, except on something it would press.
  if (e.key === ' ' && canWalk() && !e.target.closest?.('button, a, summary, [role="button"]')) {
    e.preventDefault();
    if (!e.repeat) world3d?.jump();
  }
  if (e.key === 'Escape' && !$('modal').open) hideDevice();
  if (e.key.toLowerCase() === 'e' && !$('modal').open) {
    e.preventDefault();
    interact();
  }
  if (e.key.toLowerCase() === 't' && !$('modal').open) {
    e.preventDefault();
    talk();
  }
});
document.addEventListener('keyup', (e) => keys.delete(directions[e.key]));
window.addEventListener('blur', () => keys.clear());
const canWalk = () => view !== 'sky' && !state.travelScreen && !$('modal').open;
// Walks the technician for dt seconds the ways held down; with none, they come to a stop.
function walk(dt) {
  const now = performance.now(),
    ways = new Set(canWalk() ? keys : []);
  for (const [dir, at] of pressed) {
    // Used at least once, however long the last frame took.
    if (canWalk()) ways.add(dir);
    if (now - at > TAP_MS) pressed.delete(dir);
  }
  if (!ways.size && !world3d.underWay) return;
  if (ways.size) hideDevice();
  const { x, y } = state.player;
  state.player = world3d.steer(state.player, [...ways], dt, { reduced: state.reduced });
  if (state.player.x === x && state.player.y === y) return;
  strolled += Math.hypot((state.player.x - x) * 0.32, (state.player.y - y) * 0.26);
  if (strolled > STROLL) giveRoom(true);
  updatePlayer();
  keepUp();
  checkResidentGreetings();
}
let visitFrame = 0;
function movementFrame(t) {
  // Real elapsed time (up to half a second a frame), so a visitor arrives in about the same time
  // on a slow machine as on a fast one rather than walking in slow motion.
  const dt = visitFrame ? Math.min(0.5, (t - visitFrame) / 1000) : 0;
  updateVisit(dt);
  visitFrame = t;
  if (world3d) walk(Math.min(0.25, dt));
  else if (t - moveFrame > 30) {
    for (const dir of keys) move(dir, 0.55);
    moveFrame = t;
  }
  requestAnimationFrame(movementFrame);
}
requestAnimationFrame(movementFrame);
document.querySelectorAll('[data-move]').forEach((b) => {
  b.onpointerdown = (e) => {
    e.preventDefault();
    hold(b.dataset.move);
    b.setPointerCapture(e.pointerId);
  };
  b.onpointerup = b.onpointercancel = () => keys.delete(b.dataset.move);
});
$('jump').onclick = () => canWalk() && world3d?.jump();
// Map-unit radius around an area point where E installs devices even if a resident is close by
// (enterArea lands the technician 5 units from the point, beside that room's resident).
const INSTALL_RADIUS = 6,
  // How far off a place can still be for E to go to it.
  REACH = 13;
function nearestArea() {
  const distance = (a) => Math.hypot(a[1] - state.player.x, a[2] - state.player.y),
    // In one of the town's buildings, anywhere on its floor will do.
    place = world3d?.placeAt?.(state.player),
    here = place && nativeAreas().find((a) => a[0] === place);
  if (here) return { area: here, distance: 0, inside: true };
  const area = allAreas().reduce((best, a) => (distance(a) < distance(best) ? a : best), areas[0]);
  return { area, distance: distance(area) };
}
// The nearest resident within talking range and not behind a wall.
function nearbyResident(engine = world3d) {
  const p = toWorld(state.player);
  return nearestCharacter(
    { x: p[0], z: p[2] },
    characterPositions(engine),
    2.2,
    engine?.model.colliders || [],
  );
}
// The resident E would talk to, or null when installing takes priority or nobody is in reach.
function talkTarget(engine = world3d) {
  return nearestArea().distance <= INSTALL_RADIUS ? null : nearbyResident(engine);
}
// T always talks, even at an install point where E installs instead.
function talk() {
  if ($('modal').open || view === 'sky') return;
  const character = nearbyResident();
  if (character) openConversation(character.key);
  else toast('Walk up to a resident to talk.');
}
$('worldTalk').onclick = talk;
$('worldWork').onclick = () => interact();
function interact() {
  if ($('modal').open || view === 'sky') return;
  if (world3d?.indoorArea) {
    switchTab('inventory');
    toast('Choose a component for ' + world3d.indoorArea + '.');
    return;
  }
  const character = talkTarget();
  if (character) {
    openConversation(character.key);
    return;
  }
  const { area: near, distance, inside } = nearestArea();
  if (distance > REACH) {
    if (outInTown()) offerSpot();
    else toast('Walk closer to a room, garden bed, or installation point.');
    return;
  }
  enterArea(near[0], { keepProject: keepCurrentProject(), stay: inside });
  if (running && openPlace() === near[0]) {
    toast('You’re at ' + near[0] + '. Its program is running.');
    return;
  }
  switchTab('inventory');
  toast('You’re at ' + near[0] + '. Choose a component to install.');
}
// ---- Work areas of the technician's own ------------------------------------------
// Walking about in the town, outside its buildings.
const outInTown = () =>
  !!world3d?.roomForSpot && !world3d.atHome(state.player) && !world3d.placeAt(state.player);
// Whether a work area could be put down where they are: looked at again once they have gone on, or
// the town round them has changed.
let roomSeen = {};
function roomHere() {
  const { x, y } = state.player,
    at = [state.activeLocation, ownSpots().length, Math.round(x / 2), Math.round(y / 2)].join();
  if (roomSeen.at !== at)
    roomSeen = { at, free: outInTown() && !!world3d.roomForSpot(state.player) };
  return roomSeen.free;
}
const ownSpots = () => (locationProfile().spots ??= []);
// Puts the areas set up here before into a world that was just built.
function buildOwnSpots() {
  const built = world3d?.model.community?.ownSpots;
  if (!built) return;
  for (const spot of locationProfile().spots || [])
    if (!built.some((b) => b.id === spot.id)) world3d.addSpot(spot);
}
// Offers to set up a controller where the technician stands.
function offerSpot() {
  if (ownSpots().length >= MOST_SPOTS) {
    toast(
      'You have set up ' + MOST_SPOTS + ' areas here, the most there can be. Remove one in Places.',
    );
    return;
  }
  const room = world3d.roomForSpot(state.player);
  if (!room) {
    toast('There is no room for a board here. Try a few steps away from the road and the walls.');
    return;
  }
  const taken = allAreas().map((a) => a[0]);
  modal(
    'Set up devices here',
    '<div class="guide"><p>This puts up a board with a controller where you are standing. Install, wire and program devices on it like anywhere else. It stays when you walk on, and its program goes on running.</p></div><form class="spot-form"><label for="spotName">Name of this area</label><input id="spotName" maxlength="' +
      SPOT_NAME_LENGTH +
      '" value="' +
      esc(spotName('My work area', taken)) +
      '" autocomplete="off"><button class="primary" id="confirmSpot">Set it up here</button></form>',
  );
  $('confirmSpot').onclick = (e) => {
    e?.preventDefault?.();
    const spot = {
      id: 'spot-' + Date.now().toString(36),
      name: spotName($('spotName').value, taken),
      ...room,
    };
    $('modal').close();
    ownSpots().push(spot);
    world3d.addSpot(spot);
    if (!free) buildFreely(spot.name);
    enterArea(spot.name, { keepProject: true });
    save();
    toast(spot.name + ' is set up. Choose a component to install.');
  };
}
function removeSpot(id) {
  const spot = ownSpots().find((s) => s.id === id);
  if (!spot) return;
  const profile = locationProfile(),
    here = openPlace() === spot.name;
  if (here) stop(false);
  profile.spots = ownSpots().filter((s) => s !== spot);
  forgetPlace(profile, spot.name);
  world3d?.removeSpot(id);
  if (here) setFree(false);
  // They stay where they are, on the ground the board stood on.
  if (focusArea?.[0] === spot.name) {
    world3d.leaveArea();
    walkedIn = true;
    view = 'world';
    focusArea = null;
    world3d.walkAlong();
    showView();
  }
  renderMission();
  save();
}
// ---- The places of the town where devices can be set up ---------------------------
const PROGRESS_WORDS = {
  empty: 'Nothing installed',
  installed: 'Installed',
  running: 'Running',
};
function placesList() {
  const [px, , pz] = toWorld(state.player),
    quests = activeMissions(),
    row = ([name, x, y, meta]) => {
      const [ax, , az] = toWorld({ x, y }),
        progress = placeProgress(name),
        there = quests.map((m, i) => i).filter((i) => quests[i].area === name),
        passed = there.filter((i) => currentCompletions()[missionKey(i)]).length,
        quest = !there.length
          ? 'Free build'
          : there.length > 1
            ? passed + ' of ' + there.length + ' quests passed'
            : quests[there[0]].title.replace(/^.* · /, '') + (passed ? ' · passed' : '');
      return (
        '<div class="place-row"><button class="quest-option" data-place="' +
        esc(name) +
        '"><span><i class="place-dot ' +
        progress +
        '"></i></span><div><strong>' +
        esc(name) +
        '</strong><small>' +
        esc(quest) +
        (world3d ? ' · ' + inMetres(Math.hypot(ax - px, az - pz)) : '') +
        '</small></div><em>' +
        PROGRESS_WORDS[progress] +
        '</em></button>' +
        (meta.ownSpot
          ? '<button class="icon-btn" data-remove-spot="' +
            esc(meta.ownSpot) +
            '" aria-label="Remove ' +
            esc(name) +
            '" title="Remove">' +
            icon('x') +
            '</button>'
          : '') +
        '</div>'
      );
    },
    away = ([, x, y]) => {
      const [ax, , az] = toWorld({ x, y });
      return Math.hypot(ax - px, az - pz);
    },
    section = (title, list, none = '') =>
      '<h3 class="quest-section">' +
      title +
      '</h3>' +
      (list.length
        ? [...list]
            .sort((a, b) => away(a) - away(b))
            .map(row)
            .join('')
        : '<p class="places-none">' + none + '</p>'),
    all = nativeAreas(),
    sites = all.filter((a) => a[3]?.site && !a[3].ownSpot),
    own = all.filter((a) => a[3]?.ownSpot),
    others = all.filter((a) => !a[3]?.site),
    going = all.filter((a) => placeProgress(a[0]) === 'running').length;
  modal(
    'Places',
    '<div class="guide"><p>' +
      (going
        ? going + (going === 1 ? ' place has' : ' places have') + ' a program running. '
        : 'No place has a program running yet. ') +
      'Every place has its own controller. What you install there stays, and its program runs on when you leave.</p></div>' +
      section('Work areas', sites) +
      section(
        'Set up by you',
        own,
        'Walk to an open spot in the town and press E to set up an area of your own.',
      ) +
      section('Buildings, homes and grounds', others),
  );
  document.querySelectorAll('[data-place]').forEach(
    (b) =>
      (b.onclick = () => {
        $('modal').close();
        enterArea(b.dataset.place, { keepProject: keepCurrentProject() });
      }),
  );
  document.querySelectorAll('[data-remove-spot]').forEach(
    (b) =>
      (b.onclick = () => {
        const spot = ownSpots().find((s) => s.id === b.dataset.removeSpot);
        modal(
          'Remove ' + spot.name + '?',
          '<div class="guide"><p>Its board, devices, wiring and program are deleted. This cannot be undone.</p></div><div class="bench-actions"><button class="outline" id="keepSpot">Keep it</button><button class="primary" id="confirmRemoveSpot">Remove it</button></div>',
        );
        $('keepSpot').onclick = placesList;
        $('confirmRemoveSpot').onclick = () => {
          removeSpot(spot.id);
          placesList();
        };
      }),
  );
}
$('openPlaces').onclick = placesList;
// Split shares the column; World or Code enlarges one side (wide screens only, see layout.css).
function setLayout(layout) {
  giveRoom(false);
  state.layout = ['split', 'world', 'code'].includes(layout) ? layout : 'split';
  $('adventureScreen').dataset.layout = state.layout;
  document
    .querySelectorAll('.layout-switch [data-layout]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === state.layout)));
  save();
}
document
  .querySelectorAll('.layout-switch [data-layout]')
  .forEach((b) => (b.onclick = () => setLayout(b.dataset.layout)));
// Share of the column given to the 3D world in Split layout (percent).
const WORLD_SHARE = { min: 25, max: 85, default: 60 };
function showWorldShare(share) {
  $('adventureScreen').style.setProperty?.('--world-share', share + '%');
  $('splitHandle').setAttribute('aria-valuenow', String(share));
}
function setWorldShare(value, persist = true) {
  const share = Math.round(
    Math.min(WORLD_SHARE.max, Math.max(WORLD_SHARE.min, Number(value) || WORLD_SHARE.default)),
  );
  // Sized by hand while the technician walks: that is how large it should be on foot, too.
  if (roomy) ownRoom = true;
  roomy = false;
  state.worldShare = share;
  showWorldShare(share);
  if (persist) save();
}
// While the technician walks about, the world takes most of the column; back at the workbench it
// has its own share again. `strolled` is how far they have gone, in metres, since they last worked.
const WALKING_SHARE = 80,
  STROLL = 3;
let roomy = false,
  ownRoom = false,
  strolled = 0;
function giveRoom(on) {
  if (!on) strolled = 0;
  const own = state.worldShare ?? WORLD_SHARE.default;
  if (roomy === on || (on && (ownRoom || state.layout !== 'split' || own >= WALKING_SHARE))) return;
  roomy = on;
  showWorldShare(on ? WALKING_SHARE : own);
}
// After the click, not on the press: the button under the pointer would move away before it counts.
$('workbench').addEventListener?.('click', () => giveRoom(false), true);
$('workbench').addEventListener?.(
  'keyup',
  (e) => (e.key === 'Tab' || e.target.matches?.('input, textarea, select')) && giveRoom(false),
  true,
);
{
  const handle = $('splitHandle'),
    wideLayout =
      typeof matchMedia === 'function'
        ? matchMedia('(min-width: 1600px) and (min-height: 640px)')
        : null,
    updateOrientation = () =>
      handle.setAttribute('aria-orientation', wideLayout?.matches ? 'vertical' : 'horizontal'),
    shareAt = (event) => {
      const column = handle.parentElement.getBoundingClientRect();
      return wideLayout?.matches
        ? ((event.clientX - column.left) / column.width) * 100
        : ((event.clientY - column.top) / column.height) * 100;
    };
  updateOrientation();
  wideLayout?.addEventListener?.('change', updateOrientation);
  handle.onpointerdown = (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    handle.classList.add('dragging');
    handle.onpointermove = (move) => setWorldShare(shareAt(move), false);
  };
  handle.onpointerup = handle.onpointercancel = () => {
    handle.onpointermove = null;
    handle.classList.remove('dragging');
    setWorldShare(state.worldShare);
  };
  handle.ondblclick = () => setWorldShare(WORLD_SHARE.default);
  handle.addEventListener('keydown', (e) => {
    const step = (
      wideLayout?.matches ? { ArrowLeft: -5, ArrowRight: 5 } : { ArrowUp: -5, ArrowDown: 5 }
    )[e.key];
    if (step) setWorldShare((state.worldShare ?? WORLD_SHARE.default) + step);
    else if (e.key === 'Home') setWorldShare(WORLD_SHARE.min);
    else if (e.key === 'End') setWorldShare(WORLD_SHARE.max);
    else return;
    e.preventDefault();
  });
}
function switchTab(next) {
  giveRoom(false);
  // Opening a workbench tab while the world fills the column brings the workbench back.
  if (state.layout === 'world' && next !== tab) setLayout('split');
  tab = next;
  document
    .querySelectorAll('[data-tab]')
    .forEach((b) => b.classList.toggle('selected', b.dataset.tab === tab));
  renderBench();
}
document
  .querySelectorAll('[data-tab]')
  .forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
function renderBench() {
  if (tab === 'dashboard') return renderDashboard();
  if (['circuit', 'faults', 'resources', 'export'].includes(tab)) {
    renderLabPanel(tab, labContext());
    if (tab === 'circuit') renderBoardPanel();
    return;
  }
  if (tab === 'code') renderCode();
  else if (tab === 'daylog') renderDayLog();
  else if (tab === 'inventory') renderInventory();
  else if (tab === 'wiring') renderWiring();
  else renderTests();
}
// Real board over Web Serial: its readings replace the simulated sensors (withBoard), and the
// running program's outputs can be sent back to drive real pins.
let boardReadings = null,
  boardSendOutputs = true;
const withBoard = (env) => (boardReadings ? { ...env, ...boardReadings } : env);
const boardLink = new BoardLink({
  onReadings(readings) {
    boardReadings = { ...boardReadings, ...readingsToEnv(readings) };
    state.env = withBoard(state.env);
    updateReadings();
    if ($('boardStatus')) $('boardStatus').innerHTML = boardStatusHTML();
  },
  onStatus(status) {
    if (status === 'disconnected') boardReadings = null;
    if (tab === 'circuit') renderBoardPanel();
    toast(status === 'connected' ? 'Board connected.' : 'Board disconnected.');
  },
});
const boardStatusHTML = () =>
  '<span class="status-dot' +
  (boardLink.port ? ' on"></span>Connected' : '"></span>Not connected') +
  (boardLink.port && boardLink.lastLine ? ' · <code>' + esc(boardLink.lastLine) + '</code>' : '');
function sendBoardOutputs(current = outputs, scales = outputScales) {
  if (boardLink.port && boardSendOutputs)
    boardLink.send(outputLine(current, project().devices, scales));
}
function renderBoardPanel() {
  if (!$('boardPanel')) return;
  $('boardPanel').innerHTML = boardPanelHTML({
    supported: BoardLink.supported(),
    connected: !!boardLink.port,
    lastLine: boardLink.lastLine,
    sendOutputs: boardSendOutputs,
    board: state.board,
  });
  if (!BoardLink.supported()) return;
  $('boardProgram').onclick = () =>
    state.board === 'ESP32'
      ? download('iotquest-board.ino', boardProgram(project().devices, state.board))
      : download('main.py', boardProgram(project().devices, state.board));
  if ($('boardConnect'))
    $('boardConnect').onclick = () =>
      boardLink.connect().catch((e) => {
        // Closing the port picker is not an error worth reporting.
        if (e?.name !== 'NotFoundError') toast('Could not open the board: ' + e.message);
      });
  if ($('boardDisconnect'))
    $('boardDisconnect').onclick = () => {
      sendBoardOutputs({});
      boardLink.disconnect();
    };
  $('boardOutputs').onchange = () => {
    boardSendOutputs = $('boardOutputs').checked;
    // Turning sending off leaves the real pins off, not stuck at the last command.
    if (!boardSendOutputs && boardLink.port) boardLink.send(outputLine({}, project().devices));
    else sendBoardOutputs();
  };
}
// Dashboard: MQTT traffic from the running program, and controls that publish back to it.
let mqttMessages = [],
  brokerOnline = true,
  dashboardSwitches = {};
function dashboardPublish(topic, payload, client = 'dashboard') {
  if (!worker || !running) return toast('Run your program first.');
  worker.postMessage({ type: 'publish', topic, payload, client });
}
function renderDashboard() {
  const completions = currentCompletions();
  $('benchContent').innerHTML = dashboardHTML({
    quests: dashboardQuests,
    active: activeFault?.track ? activeFault : null,
    passed: Object.fromEntries(dashboardQuests.map((q) => [q.id, !!completions['fault:' + q.id]])),
    running: !!(worker && running),
    brokerOnline,
    switches: dashboardSwitches,
    messages: mqttMessages,
  });
  document
    .querySelectorAll('[data-dashboard-quest]')
    .forEach((b) => (b.onclick = () => startFault(b.dataset.dashboardQuest)));
  if ($('exitFault')) $('exitFault').onclick = exitFault;
  if ($('testFault')) $('testFault').onclick = testSolution;
  $('progressiveHint')?.addEventListener('click', () => {
    const lab = labState(),
      index = Math.min(lab.hintIndex || 0, activeFault.hints.length - 1);
    $('faultHint').textContent = activeFault.hints[index];
    lab.hintIndex = index + 1;
    save();
  });
  document.querySelectorAll('[data-publish-topic]').forEach(
    (b) =>
      (b.onclick = () => {
        const topic = b.dataset.publishTopic;
        dashboardSwitches[topic] = !dashboardSwitches[topic];
        dashboardPublish(topic, dashboardSwitches[topic] ? 1 : 0);
        renderDashboard();
      }),
  );
  $('dashSend').onsubmit = (event) => {
    event.preventDefault();
    const topic = $('dashTopic').value.trim();
    if (topic) dashboardPublish(topic, Number($('dashPayload').value), $('dashClient').value);
  };
  $('dashBroker').onchange = () => {
    brokerOnline = $('dashBroker').checked;
    worker?.postMessage({ type: 'broker', online: brokerOnline });
  };
}
function updateDashboard() {
  if ($('dashLive'))
    $('dashLive').innerHTML = dashboardLiveHTML(
      mqttMessages,
      activeFault?.track ? activeFault.widgets : [],
    );
}
// Day log: the student's program run through a simulated day, kept until the quest changes.
let dayLog = null;
function renderDayLog() {
  const devices = project().devices,
    key =
      state.activeLocation +
      '|' +
      activeKey() +
      '|' +
      state.language +
      '|' +
      devices.map((d) => d.id + ':' + d.pin).join(',');
  if (dayLog?.key !== key) dayLog = null;
  $('benchContent').innerHTML = dayLogHTML(dayLog, devices);
  $('runDay').onclick = () => {
    const scenario = $('dayScenario').value,
      errors = prerequisites();
    if (errors.length) {
      dayLog = { key, scenario, error: errors[0] };
      return renderDayLog();
    }
    const result = simulateDay(code(), state.language, devices, state.board, { scenario });
    dayLog = result.error
      ? { key, scenario, error: result.error }
      : {
          key,
          scenario,
          rows: result.rows,
          questions: dayLogQuestions(result.rows, devices),
          answers: {},
        };
    renderDayLog();
  };
  if ($('downloadDayLog'))
    $('downloadDayLog').onclick = () =>
      download(
        'iot-quest-day-log-' + dayLog.scenario + '.csv',
        dayLogCSV(dayLog.rows, devices),
        'text/csv',
      );
  document.querySelectorAll('[data-day-q]').forEach(
    (b) =>
      (b.onclick = () => {
        // The first choice counts; the explanation then shows how to read the answer.
        const q = Number(b.dataset.dayQ);
        if (dayLog.answers[q] === undefined) dayLog.answers[q] = Number(b.dataset.dayChoice);
        renderDayLog();
      }),
  );
}
// The step-by-step coding guide: explains each part of the program as the student writes it,
// checks each step against the code, and reveals hints one at a time.
let coachTimer = null;
// Hints and finished explanation steps are saved with the project (they appear in progress
// reports); the step on screen is remembered only for this session.
const coachStep = {};
function renderCoach() {
  const el = $('coach'),
    button = $('coachBtn');
  if (!el) return;
  // Teacher quests are written from scratch, so the Guide helps with them too.
  const available =
    !free &&
    (!activeFault || activeFault.track === 'custom') &&
    !huntPhase() &&
    mission().ids.length > 0;
  if (button) {
    button.hidden = !available;
    button.setAttribute('aria-pressed', String(!state.coachHidden));
  }
  el.hidden = !available || !!state.coachHidden;
  $('editorLayout')?.classList.toggle('with-coach', !el.hidden);
  if (el.hidden) return;
  const devices = project().devices.length ? project().devices : planned(),
    steps = coachSteps(mission(), state.language, devices, state.board),
    key = state.activeLocation + ':' + activeKey() + ':' + state.language,
    progress = ((project().coach ??= {})[state.language] ??= { seen: {}, hints: {} }),
    source = code(),
    results = steps.map((step) =>
      step.manual ? { done: !!progress.seen[step.key] } : step.check(source),
    ),
    firstOpen = results.findIndex((r) => !r.done),
    // Start at the first unfinished step, then stay there until the student moves on, so a
    // finished step shows its explanation and tick before Next.
    index = Math.min(
      steps.length - 1,
      (coachStep[key] ??= firstOpen < 0 ? steps.length - 1 : firstOpen),
    ),
    step = steps[index],
    result = results[index],
    shown = progress.hints[step.key] || 0,
    rich = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>'),
    [lead, rule, ...more] = step.body;
  setHTML(
    el,
    '<div class="coach-head"><strong>Guide</strong><ol class="coach-steps">' +
      steps
        .map(
          (s, i) =>
            '<li><button data-coach-step="' +
            i +
            '" class="' +
            (results[i].done ? 'done' : '') +
            (i === index ? ' current' : '') +
            '"' +
            (i === index ? ' aria-current="step"' : '') +
            ' title="' +
            esc(s.title) +
            '" aria-label="Step ' +
            (i + 1) +
            ': ' +
            esc(s.title) +
            (results[i].done ? ' (done)' : '') +
            '">' +
            (results[i].done ? icon('check', 12) : i + 1) +
            '</button></li>',
        )
        .join('') +
      '</ol><button class="coach-hide" id="coachHide" aria-label="Hide the guide">' +
      icon('x') +
      '</button></div>' +
      '<div class="coach-body"><h4>Step ' +
      (index + 1) +
      ' of ' +
      steps.length +
      ' · ' +
      esc(step.title) +
      '</h4><p>' +
      rich(lead) +
      '</p>' +
      (rule ? '<p>' + rich(rule) + '</p>' : '') +
      (more.length
        ? '<details><summary>More about this</summary>' +
          more.map((t) => '<p>' + rich(t) + '</p>').join('') +
          '</details>'
        : '') +
      '<p class="coach-task">' +
      rich(step.task) +
      '</p>' +
      (step.pattern ? '<pre class="coach-pattern">' + esc(step.pattern) + '</pre>' : '') +
      (step.hints || [])
        .slice(0, shown)
        .map((h, i) => '<p class="coach-hint"><b>Hint ' + (i + 1) + '</b> ' + rich(h) + '</p>')
        .join('') +
      (step.manual
        ? ''
        : '<p class="coach-status ' +
          (result.done ? 'ok' : 'wait') +
          '" role="status">' +
          (result.done ? icon('check') : '') +
          rich(result.message || '') +
          '</p>') +
      '<div class="coach-nav"><button class="text-btn" id="coachBack"' +
      (index === 0 ? ' disabled' : '') +
      '>Back</button>' +
      (step.hints && shown < step.hints.length
        ? '<button class="text-btn" id="coachHint">Hint ' +
          (shown + 1) +
          ' of ' +
          step.hints.length +
          '</button>'
        : '') +
      (index < steps.length - 1
        ? '<button class="' +
          (result.done || step.manual ? 'primary' : 'text-btn') +
          '" id="coachNext">' +
          (result.done || step.manual ? 'Next step' : 'Skip for now') +
          '</button>'
        : '<button class="primary" id="coachTest">Test your solution</button>') +
      '</div></div>',
  );
  const go = (i) => {
    coachStep[key] = Math.max(0, Math.min(steps.length - 1, i));
    renderCoach();
  };
  document
    .querySelectorAll('[data-coach-step]')
    .forEach((b) => (b.onclick = () => go(Number(b.dataset.coachStep))));
  $('coachHide').onclick = () => {
    state.coachHidden = true;
    save();
    renderCoach();
  };
  $('coachBack').onclick = () => go(index - 1);
  if ($('coachHint'))
    $('coachHint').onclick = () => {
      progress.hints[step.key] = shown + 1;
      renderCoach();
    };
  if ($('coachNext'))
    $('coachNext').onclick = () => {
      if (step.manual) progress.seen[step.key] = true;
      go(index + 1);
    };
  if ($('coachTest'))
    $('coachTest').onclick = () => {
      progress.seen[step.key] = true;
      switchTab('tests');
    };
}
function renderCode() {
  $('benchContent').innerHTML =
    '<div class="editor-layout" id="editorLayout"><section class="coach" id="coach" aria-label="Step-by-step coding guide" hidden></section><div class="editor-main"><div class="editor-toolbar"><div class="select-group"><select id="languageSelect" aria-label="Programming language"><option value="cpp">Arduino C++</option><option value="python">MicroPython</option></select><select id="boardSelect" aria-label="Controller"><option>ESP32</option><option>Raspberry Pi Pico</option>' +
    (completedQuestCount(state) >= 4 ||
    state.freeExploration ||
    state.board === 'Raspberry Pi Pico W'
      ? '<option>Raspberry Pi Pico W</option>'
      : '') +
    '</select><button class="text-btn" id="coachBtn" aria-pressed="true" aria-controls="coach">Guide</button><button class="text-btn" id="languageHelp">Language guide</button></div><div class="editor-actions"><button id="explainBtn" aria-pressed="false" title="Add or remove plain-English comments">Explain</button><button id="formatBtn" title="Format code (Shift+Alt+F)" aria-keyshortcuts="Shift+Alt+F">Format</button><button id="resetCode" title="Reset starter code">Reset</button><button id="stopBtn">Stop</button><button class="primary" id="runBtn">' +
    icon('play', 14) +
    'Run</button></div></div><div class="hunt-banner" id="huntBanner" hidden></div><div class="editor-wrap" id="editorWrap"><div class="line-numbers" id="lineNumbers"></div><div class="code-scroll" id="codeScroll"><pre class="highlight" id="highlight" aria-hidden="true"></pre><textarea class="code-input" id="codeInput" spellcheck="false" autocapitalize="off" aria-label="Student program code. Press Escape, then Tab, to leave the editor."></textarea></div></div><div class="diag-panel" id="diagPanel" hidden><ul id="diagList" aria-label="Code checks"></ul></div><p class="diag-message" id="diagMessage" role="status" aria-live="polite" hidden></p><div class="editor-status"><span id="editorStatus">' +
    (running ? 'Running · simulated devices connected' : 'Ready when you are') +
    '</span><button class="diag-summary" id="diagSummary" aria-expanded="false" aria-controls="diagPanel" hidden></button><span id="cursorPos">Ln 1, Col 1</span></div>' +
    SerialPlotter.markup() +
    '</div><aside class="live-panel"><div class="live-title"><span>Live readings</span><span id="liveTime">0.0 s</span></div><div id="liveReadings"></div><div class="serial"><div class="serial-title"><span>Serial monitor</span><button id="clearSerial">Clear</button></div><pre id="serialText"></pre></div></aside></div>';
  $('languageSelect').value = state.language;
  $('boardSelect').value = state.board;
  $('codeInput').value = code();
  $('codeInput').readOnly = labState().coopEnabled && labState().role !== 'Programmer';
  updateHighlight();
  updateReadings();
  $('codeInput').addEventListener('input', () => {
    if (!canEdit('Programmer') || huntPhase() === 'spot') {
      $('codeInput').value = code();
      return;
    }
    project().code[state.language] = $('codeInput').value;
    // Stopping re-renders the readings and effects, so it is skipped on keystrokes when nothing
    // is running (or held in the debugger).
    if (worker || running) stop(false);
    markEdited({ typing: true });
    if (huntPhase() === 'fix') renderHunt();
    updateHighlight();
    clearTimeout(coachTimer);
    coachTimer = setTimeout(renderCoach, 350);
  });
  // Code suggestions and parameter hints (registered first: they claim Enter/Tab while open).
  attachAssist($('codeInput'), $('editorWrap'), () => ({
    enabled: state.codeSuggestions !== false,
    language: state.language,
    devices: project().devices.length ? project().devices : planned(),
  }));
  // Tab indents; Escape releases it so keyboard users can leave the editor (WCAG 2.1.2).
  let tabReleased = false;
  $('codeInput').addEventListener('keydown', (e) => {
    if (e.assistHandled) return;
    if (e.key === 'Escape') {
      tabReleased = true;
      $('editorStatus').textContent = 'Tab now moves focus. Type to resume indenting.';
      return;
    }
    if (e.key === 'Tab' && (tabReleased || e.ctrlKey || e.metaKey || e.altKey)) return;
    if (e.key !== 'Tab' && e.key !== 'Shift') tabReleased = false;
    // Read-only code (Spot the bugs, another role's turn) must not change: browsers let
    // setRangeText edit a read-only field, so the editing keys below are skipped.
    if (e.isComposing || (e.target.readOnly && e.key !== 'F8')) return;
    const el = e.target,
      unit = INDENT[state.language] || '    ',
      start = el.selectionStart,
      lineStart = el.value.lastIndexOf('\n', start - 1) + 1,
      before = el.value.slice(lineStart, start);
    if (e.key === 'F8') {
      e.preventDefault();
      nextDiagnostic();
    } else if (e.key.toLowerCase() === 'f' && e.shiftKey && e.altKey) {
      e.preventDefault();
      formatCode();
    } else if (e.key === 'Tab' && e.shiftKey) {
      // Shift+Tab removes one indentation unit from the current line.
      e.preventDefault();
      const remove = el.value.slice(lineStart).match(/^ */)[0].length;
      if (!remove) return;
      const width = Math.min(remove, unit.length);
      el.setRangeText('', lineStart, lineStart + width, 'preserve');
      el.selectionStart = el.selectionEnd = Math.max(lineStart, start - width);
      el.dispatchEvent(new Event('input'));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      el.setRangeText(unit, start, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input'));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      let indent = before.match(/^ */)[0];
      const opens = /[{:]\s*$/.test(before),
        closesNext = state.language === 'cpp' && el.value[el.selectionEnd] === '}';
      if (opens) indent += unit;
      // Between a pair of braces, put the closing brace on its own line.
      const tail = opens && closesNext ? '\n' + indent.slice(unit.length) : '';
      el.setRangeText('\n' + indent + tail, start, el.selectionEnd, 'end');
      el.selectionStart = el.selectionEnd = start + 1 + indent.length;
      el.dispatchEvent(new Event('input'));
    } else if (e.key === '}' && state.language === 'cpp' && /^ +$/.test(before)) {
      // A closing brace typed on an indentation-only line steps back one level.
      e.preventDefault();
      const width = Math.min(before.length, unit.length);
      el.setRangeText('}', start - width, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input'));
    }
  });
  $('codeInput').addEventListener('blur', () => (tabReleased = false));
  $('codeInput').addEventListener('click', updateCursor);
  $('codeInput').addEventListener('keyup', updateCursor);
  $('codeInput').addEventListener('focus', updateCursor);
  $('codeScroll').onscroll = () => {
    $('lineNumbers').scrollTop = $('codeScroll').scrollTop;
  };
  $('languageSelect').onchange = () => {
    if (huntPhase()) {
      $('languageSelect').value = state.language;
      toast('Leave the bug hunt to change language.');
      return;
    }
    stop(false);
    state.language = $('languageSelect').value;
    currentPassed = false;
    testResults = [];
    save();
    renderCode();
    renderSteps();
    toast('Language changed. Your installed components and wiring are preserved.');
  };
  $('boardSelect').onchange = () => changeBoard($('boardSelect').value);
  $('coachBtn').onclick = () => {
    state.coachHidden = !state.coachHidden;
    save();
    renderCoach();
  };
  renderCoach();
  $('languageHelp').onclick = languageGuide;
  $('formatBtn').onclick = formatCode;
  $('explainBtn').onclick = toggleExplanations;
  $('explainBtn').textContent = hasExplanations(code()) ? 'Hide explanations' : 'Explain';
  $('explainBtn').setAttribute('aria-pressed', String(hasExplanations(code())));
  $('lineNumbers').onclick = (e) => {
    if (huntPhase() !== 'spot') return;
    const gutter = $('lineNumbers'),
      top = parseFloat(getComputedStyle(gutter).paddingTop) || 16;
    toggleBugFlag(Math.floor((e.offsetY + gutter.scrollTop - top) / 21) + 1);
  };
  renderHunt();
  $('resetCode').onclick = () => {
    if (!canEdit('Programmer') || blockedByHunt('Reset')) return;
    stop(false);
    project().code[state.language] = program(
      mission(),
      state.language,
      planned(),
      false,
      state.board,
    );
    // Start the Guide again from the first unfinished step.
    delete coachStep[state.activeLocation + ':' + activeKey() + ':' + state.language];
    markEdited();
    renderCode();
    toast('Starter code restored. Components and wiring are preserved.');
  };
  $('runBtn').onclick = run;
  $('stopBtn').onclick = () => stop(true);
  $('clearSerial').onclick = () => {
    logs = [];
    updateReadings();
  };
  $('diagSummary').onclick = () => {
    const open = $('diagPanel').hidden;
    $('diagPanel').hidden = !open;
    $('diagSummary').setAttribute('aria-expanded', String(open));
  };
  diagnosticsKey = '';
  renderHighlight();
  plotter ??= new SerialPlotter({
    onDownload: (csv) => download('iot-quest-plot.csv', csv, 'text/csv'),
  });
  plotter.attach({
    onClear: () => {
      plotSamples = [];
      refreshPlot();
    },
  });
  refreshPlot();
}
// Serial plotter state: samples survive Stop and tab switches, and reset when a run starts.
let plotter = null,
  plotSamples = [],
  plotPrinted = 0,
  plotThresholds = { key: null, list: [] };
function recordPlot(data) {
  let samples = data.trace;
  if (!samples) {
    const fresh = Math.min((data.printed || 0) - plotPrinted, data.logs?.length || 0);
    samples = [
      {
        t: data.time,
        inputs: data.inputs || {},
        outputs: data.outputs || {},
        scales: data.outputScales || {},
        lines: fresh > 0 ? data.logs.slice(-fresh) : [],
      },
    ];
  }
  plotPrinted = data.printed || 0;
  plotSamples.push(...samples);
  if (plotSamples.length > PLOT_LIMIT) plotSamples.splice(0, plotSamples.length - PLOT_LIMIT);
  refreshPlot();
}
function refreshPlot() {
  if (!plotter || tab !== 'code' || !$('plotLegend')) return;
  const devices = project().devices,
    source = code(),
    key = state.language + '\0' + JSON.stringify(devices.map((d) => d.pin)) + '\0' + source;
  if (plotThresholds.key !== key)
    plotThresholds = { key, list: findThresholds(source, state.language, devices) };
  plotter.update({ samples: plotSamples, devices, thresholds: plotThresholds.list, speed });
}
function updateHighlight() {
  let el = $('codeInput');
  if (!el) return;
  renderHighlight();
  $('lineNumbers').textContent = Array.from(
    { length: el.value.split('\n').length + 1 },
    (_, i) => i + 1,
  ).join('\n');
  el.style.height = Math.max(280, (el.value.split('\n').length + 2) * 21) + 'px';
  $('highlight').style.minWidth = el.scrollWidth + 'px';
  updateCursor();
}
let highlightedKey = '';
// Redraw the highlight overlay; the caret drives the current-line and bracket-match marks.
let diagnostics = [],
  diagnosticsKey = '';
// Re-run the code checks when the source, language or wiring changes.
function refreshDiagnostics(source) {
  const devices = project().devices,
    key = [
      state.language,
      JSON.stringify(devices.map((d) => [d.id, d.pin, d.output, d.signal])),
      huntPhase(),
      source,
    ].join('\0');
  if (key === diagnosticsKey) return false;
  diagnosticsKey = key;
  // While spotting bugs, the checks would give the answers away.
  diagnostics = huntPhase() === 'spot' ? [] : diagnose(source, state.language, devices);
  return true;
}
function renderHighlight() {
  const el = $('codeInput');
  if (!el || !$('highlight')) return;
  const changed = refreshDiagnostics(el.value),
    caret = el.selectionStart === el.selectionEnd ? el.selectionStart : null,
    lineClasses = huntLineClasses(),
    key = [
      state.language,
      caret,
      errorLine,
      diagnosticsKey,
      JSON.stringify([...lineClasses]),
      el.value,
    ].join('\0');
  if (changed) renderDiagnosticList();
  updateDiagnosticMessage();
  if (key === highlightedKey && $('highlight').innerHTML) return;
  highlightedKey = key;
  $('highlight').innerHTML =
    highlight(el.value, state.language, { caret, errorLine, diagnostics, lineClasses }) + '\n';
}
const diagIcon = (d) => icon(d.severity === 'warning' ? 'triangle-alert' : 'info', 14);
function renderDiagnosticList() {
  const summary = $('diagSummary');
  if (!summary) return;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length,
    tips = diagnostics.length - warnings;
  summary.hidden = !diagnostics.length;
  summary.className = 'diag-summary' + (warnings ? ' has-warnings' : '');
  summary.textContent = [
    warnings ? warnings + (warnings === 1 ? ' warning' : ' warnings') : '',
    tips ? tips + (tips === 1 ? ' tip' : ' tips') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  summary.title = 'Show code checks (F8 jumps to the next one)';
  if (!diagnostics.length) {
    $('diagPanel').hidden = true;
    summary.setAttribute('aria-expanded', 'false');
  }
  $('diagList').innerHTML = diagnostics
    .map(
      (d, i) =>
        '<li><button class="diag-item ' +
        d.severity +
        '" data-diag="' +
        i +
        '"><span>' +
        diagIcon(d) +
        'Ln ' +
        d.line +
        '</span>' +
        esc(d.message) +
        '</button></li>',
    )
    .join('');
  document
    .querySelectorAll('[data-diag]')
    .forEach((b) => (b.onclick = () => jumpToDiagnostic(Number(b.dataset.diag))));
}
// Show the check for the caret's line under the editor, so it is readable without hovering.
function updateDiagnosticMessage() {
  const el = $('codeInput'),
    message = $('diagMessage');
  if (!el || !message) return;
  const line = el.value.slice(0, el.selectionStart).split('\n').length,
    here = diagnostics.find((d) => d.line === line);
  message.hidden = !here;
  message.className = 'diag-message ' + (here?.severity || '');
  message.innerHTML = here ? diagIcon(here) + 'Ln ' + here.line + ': ' + esc(here.message) : '';
}
function jumpToDiagnostic(index) {
  const d = diagnostics[index],
    el = $('codeInput');
  if (!d || !el) return;
  el.focus();
  el.selectionStart = d.start;
  el.selectionEnd = d.end;
  updateCursor();
}
function nextDiagnostic() {
  if (!diagnostics.length) return;
  const caret = $('codeInput').selectionEnd,
    next = diagnostics.findIndex((d) => d.start >= caret);
  jumpToDiagnostic(next < 0 ? 0 : next);
}
function updateCursor() {
  if (!$('codeInput')) return;
  if (huntPhase() === 'spot' && $('flagLine')) {
    const line = $('codeInput').value.slice(0, $('codeInput').selectionStart).split('\n').length;
    $('flagLine').textContent =
      (huntState().flagged.includes(line) ? 'Unflag line ' : 'Flag line ') + line;
  }
  let before = $('codeInput').value.slice(0, $('codeInput').selectionStart),
    lines = before.split('\n');
  $('cursorPos').textContent = 'Ln ' + lines.length + ', Col ' + (lines.at(-1).length + 1);
  renderHighlight();
}
// Actions that replace the program would give away (or erase) a bug hunt's answers.
function blockedByHunt(action, phases = ['spot', 'fix']) {
  if (!phases.includes(huntPhase())) return false;
  toast(action + ' is not available during Spot the bugs.');
  return true;
}
// Loads the full worked solution. Students are guided instead (see renderCoach); this remains
// for automated checks of each quest.
function loadExample() {
  if (!canEdit('Programmer') || blockedByHunt('The worked example')) return;
  let ds = project().devices.length ? project().devices : planned();
  project().code[state.language] = activeFault?.solution
    ? activeFault.solution(state.language, ds)
    : activeFault?.source
      ? activeFault.source(state.language, ds, true)
      : program(mission(), state.language, ds, true, state.board);
  stop(false);
  markEdited();
  renderCode();
}
function formatCode() {
  if (!canEdit('Programmer') || blockedByHunt('Format', ['spot'])) return;
  let formatted;
  try {
    formatted = formatSource(code(), state.language);
  } catch (e) {
    if (!(e instanceof FormatError)) throw e;
    toast('Not formatted: ' + e.message);
    return;
  }
  // The formatter normalises the final newline; ignore that alone when deciding if code changed.
  const changed = formatted.trimEnd() !== code().trimEnd();
  if (changed) {
    stop(false);
    project().code[state.language] = formatted;
    markEdited();
  }
  renderCode();
  $('codeInput')?.focus?.();
  toast(changed ? 'Code formatted. Spacing and indentation tidied.' : 'Code is already formatted.');
}
function changeBoard(board) {
  if (huntPhase()) {
    toast('Leave the bug hunt to change controller.');
    renderBench();
    return;
  }
  if (!canEdit('Installer')) {
    renderBench();
    return;
  }
  stop(false);
  const p = project(),
    previous = state.board;
  state.board = board;
  const kept = remapProject(p, board, previous);
  // The editor shows different code now, so the Guide starts from its first unfinished step.
  for (const key of Object.keys(coachStep))
    if (key.startsWith(state.activeLocation + ':' + activeKey() + ':')) delete coachStep[key];
  markEdited();
  renderBench();
  toast(
    kept
      ? 'Controller changed. Pins were remapped and your ' + board + ' code is back.'
      : 'Controller changed. Pins were remapped and starter code loaded for ' +
          board +
          '. Your ' +
          previous +
          ' code is kept: switch back to get it.',
  );
}
function renderInventory() {
  let required = mission().ids,
    ds = project().devices;
  let sorted = [...components].sort(
    (a, b) => Number(required.includes(b.id)) - Number(required.includes(a.id)),
  );
  $('benchContent').innerHTML =
    '<div class="inventory-panel"><div class="bench-heading"><div><h3>Components</h3><p>Choose a device and install it where it is needed. This quest’s are outlined.</p></div><button class="outline" id="goWiring">Open wiring</button></div><div class="component-grid">' +
    sorted
      .map((c) => {
        let installed = ds.some((d) => d.id === c.id),
          unlocked =
            free ||
            required.includes(c.id) ||
            state.xp >= ADVANCED_COMPONENT_XP ||
            ['ldr', 'led', 'pir', 'porch', 'soil', 'pump', 'level'].includes(c.id);
        return (
          '<article class="component-card ' +
          (required.includes(c.id) ? 'required' : '') +
          '">' +
          (installed ? '<span class="installed-badge">Installed</span>' : '') +
          '<div class="component-icon">' +
          deviceIcon(c.id, 18) +
          '</div><h4>' +
          esc(c.name) +
          '</h4><div class="component-label">' +
          (c.output ? 'Actuator · OUT' : c.analog ? 'Sensor · ADC' : 'Sensor · IN') +
          (required.includes(c.id) ? ' · Quest' : '') +
          '</div><p>' +
          esc(c.desc) +
          '</p><button data-install="' +
          esc(c.id) +
          '" ' +
          (installed || !unlocked ? 'disabled' : '') +
          '>' +
          (installed
            ? 'Installed'
            : unlocked
              ? 'Install component'
              : 'Unlock at ' + ADVANCED_COMPONENT_XP + ' XP') +
          '</button></article>'
        );
      })
      .join('') +
    '</div></div>';
  $('goWiring').onclick = () => switchTab('wiring');
  document
    .querySelectorAll('[data-install]')
    .forEach((b) => (b.onclick = () => installDialog(b.dataset.install)));
}
function installDialog(id) {
  if (!canEdit('Installer')) return;
  let c = components.find((c) => c.id === id);
  let valid = free
    ? allAreas().map((a) => a[0])
    : [
        mission().sectionQuest || mission().communityQuest || mission().area === 'Greenhouse'
          ? mission().area
          : c.area,
      ];
  modal(
    'Install ' + c.name,
    '<div class="install-dialog"><div class="component-icon">' +
      deviceIcon(c.id, 18) +
      '</div><p>' +
      esc(c.desc) +
      '</p><label for="installArea">Installation point</label><select id="installArea">' +
      valid.map((a) => '<option>' + esc(a) + '</option>').join('') +
      '</select><p>Signal → GPIO &nbsp; · &nbsp; VCC → 3.3 V &nbsp; · &nbsp; GND → GND' +
      (c.resistor ? '<br>Include a ' + esc(c.resistor) + ' resistor.' : '') +
      '</p><button class="primary" id="confirmInstall">Install here</button></div>',
  );
  if (freePlace && valid.includes(freePlace)) $('installArea').value = freePlace;
  $('confirmInstall').onclick = () => {
    const area = $('installArea').value;
    // In free build the bench changes to the controller at that place.
    if (isTownPlace(area) || freePlace) enterArea(area, { keepProject: true });
    if (project().devices.some((d) => d.id === id)) {
      $('modal').close();
      return;
    }
    const base =
      planned().find((d) => d.id === id) ||
      defaults([...project().devices.map((d) => d.id), id], state.board).at(-1);
    project().devices.push({
      ...base,
      area,
      power: false,
      ground: false,
      resistorConnected: false,
    });
    enterArea(area, { keepProject: true });
    $('modal').close();
    markEdited();
    renderBench();
    renderSteps();
    renderEffects();
    save();
    toast(c.name + ' installed in ' + area + '. Connect it in Wiring.');
  };
}
function renderWiring() {
  let ds = project().devices,
    errors = validate(ds, state.board);
  $('benchContent').innerHTML =
    '<div class="wiring-panel"><div class="bench-heading"><div><h3>Make the connections</h3><p>Assign each signal to a GPIO. Connect power and ground; add the indicated resistor.</p></div><select class="board-select" id="wireBoard" aria-label="Controller"><option>ESP32</option><option>Raspberry Pi Pico</option>' +
    (completedQuestCount(state) >= 4 ||
    state.freeExploration ||
    state.board === 'Raspberry Pi Pico W'
      ? '<option>Raspberry Pi Pico W</option>'
      : '') +
    '</select></div><div class="wiring-layout"><div class="board-card"><div class="board-graphic"><strong>' +
    esc(state.board) +
    '</strong><div class="board-chip">MCU</div><small>3.3 V &nbsp; GND &nbsp; GPIO</small></div><p>' +
    (state.board === 'ESP32'
      ? 'ADC: 32, 33, 34, 35, 36, 39.<br>34–39 are input-only.<br>GPIO 6–11 are reserved for flash.'
      : 'ADC: 26, 27, 28.<br>Digital I/O and PWM: 0–28.<br>GPIO 29 is not exposed.') +
    '<br>All signals use 3.3 V logic.</p></div><div>' +
    (!ds.length
      ? '<div class="empty-bench">No components installed yet. Open Components and install the devices for your quest.</div>'
      : ds
          .map(
            (d) =>
              '<div class="wiring-row"><div><strong>' +
              esc(d.name) +
              '</strong><small>' +
              esc(d.area) +
              ' · ' +
              (d.output ? 'OUT / PWM' : d.analog ? 'ADC input' : 'Digital input') +
              '</small></div><label>Signal pin<input type="number" min="0" max="39" data-pin="' +
              esc(d.id) +
              '" value="' +
              esc(d.pin) +
              '" aria-label="' +
              esc(d.name) +
              ' signal pin"></label><label><input type="checkbox" data-wire="' +
              esc(d.id) +
              '" data-field="power" ' +
              (d.power ? 'checked' : '') +
              '> 3.3 V</label><label><input type="checkbox" data-wire="' +
              esc(d.id) +
              '" data-field="ground" ' +
              (d.ground ? 'checked' : '') +
              '> GND</label><label class="resistor-label">' +
              (d.resistor
                ? '<input type="checkbox" data-wire="' +
                  esc(d.id) +
                  '" data-field="resistorConnected" ' +
                  (d.resistorConnected ? 'checked' : '') +
                  '> ' +
                  esc(d.resistor)
                : 'Driver<br>included') +
              '</label><button class="remove" data-remove="' +
              esc(d.id) +
              '" aria-label="Remove ' +
              esc(d.name) +
              '">' +
              icon('x') +
              '</button></div>',
          )
          .join('')) +
    '<div id="wireErrors">' +
    (errors.length
      ? '<div class="wire-error">' + errors.map(esc).join('<br>') + '</div>'
      : ds.length
        ? '<div class="wire-good">All connections are valid. GPIO numbers in your code must match this panel.</div>'
        : '') +
    '</div><div class="bench-heading bench-foot"><button class="outline" id="connectAll">Connect recommended circuit</button><button class="primary" id="goCode">Open code editor</button></div></div></div></div>';
  $('wireBoard').value = state.board;
  $('wireBoard').onchange = () => changeBoard($('wireBoard').value);
  $('connectAll').onclick = () => {
    if (!canEdit('Installer')) return;
    const defs = defaults(
      ds.map((d) => d.id),
      state.board,
    );
    ds.forEach((d, i) => {
      d.pin = defs[i].pin;
      d.power = true;
      d.ground = true;
      d.resistorConnected = !!d.resistor;
    });
    stop(false);
    markEdited();
    renderWiring();
    renderSteps();
    toast('Power, ground, and resistors connected. Review the signal pins before running.');
  };
  $('goCode').onclick = () => switchTab('code');
  document.querySelectorAll('[data-pin]').forEach(
    (el) =>
      (el.onchange = () => {
        if (!canEdit('Installer')) {
          renderWiring();
          return;
        }
        let d = ds.find((d) => d.id === el.dataset.pin);
        d.pin = Number(el.value);
        stop(false);
        markEdited();
        renderWiring();
      }),
  );
  document.querySelectorAll('[data-wire]').forEach(
    (el) =>
      (el.onchange = () => {
        if (!canEdit('Installer')) {
          renderWiring();
          return;
        }
        let d = ds.find((d) => d.id === el.dataset.wire);
        d[el.dataset.field] = el.checked;
        stop(false);
        markEdited();
        renderWiring();
      }),
  );
  document.querySelectorAll('[data-remove]').forEach(
    (el) =>
      (el.onclick = () => {
        if (!canEdit('Installer')) return;
        stop(false);
        project().devices = ds.filter((d) => d.id !== el.dataset.remove);
        markEdited();
        renderWiring();
        renderEffects();
      }),
  );
}
function prerequisites() {
  let ds = project().devices;
  let missing = mission().ids.filter((id) => !ds.some((d) => d.id === id));
  if (missing.length)
    return [
      'Install ' + missing.map((id) => components.find((c) => c.id === id).name).join(', ') + '.',
    ];
  if (!ds.length) return ['Install at least one component first.'];
  return validate(ds, state.board);
}
const START_TIMEOUT_MS = 15000,
  TICK_TIMEOUT_MS = 10000;
// resumed: a program that was left running goes on, without a word.
function run({ resumed = false } = {}) {
  if (!resumed && !canEdit('Tester')) return;
  state.debugPaused = false;
  stop(false);
  // Pressing Run starts a paused clock again; coming back to a running program does not.
  labState().paused = resumed && speed === 0;
  if (speed === 0 && !resumed) setClockSpeed(1);
  let errors = prerequisites();
  if (errors.length && resumed) return;
  if (errors.length) {
    logs = errors.map((e) => 'Connection: ' + e);
    switchTab('wiring');
    toast(errors[0]);
    return;
  }
  running = true;
  leaveWork(true);
  errorLine = null;
  plotSamples = [];
  plotPrinted = 0;
  renderHighlight();
  logs = ['Controller connected. Program started.'];
  simTime = 0;
  worker = new Worker('sim/sim-worker.js', { type: 'module' });
  // Each run starts with a fresh broker: no messages, network online, switches off.
  mqttMessages = [];
  brokerOnline = true;
  dashboardSwitches = {};
  worker.onmessage = ({ data }) => {
    clearTimeout(watchdog);
    inFlight = false;
    if (data.type === 'error') {
      logs.push('Error' + (data.line ? ' at line ' + data.line : '') + ': ' + data.message);
      errorLine = data.line || null;
      renderHighlight();
      stop(false);
      leaveWork(false);
      toast(data.message);
      updateReadings();
      return;
    }
    outputs = data.outputs;
    // The board line converts each value with the scale of the call that wrote it.
    outputScales = data.outputScales || {};
    sendBoardOutputs();
    if (data.messages) {
      mqttMessages = data.messages;
      if (tab === 'dashboard') updateDashboard();
    }
    simTime = data.time;
    lastInputs = data.inputs || {};
    outputKinds = data.outputKinds || {};
    inspectionVariables = data.variables || {};
    if (data.env) {
      const changes = requestEnv
        ? Object.fromEntries(
            Object.entries(state.env).filter(([key, value]) => !Object.is(value, requestEnv[key])),
          )
        : {};
      state.env = withBoard({ ...data.env, ...changes });
    }
    if (data.lab) {
      adoptSimulatedLab(data.lab);
      labState().paused = !!state.debugPaused || speed === 0;
    }
    if (data.tickComplete) {
      const lab = labState();
      lab.resources = updateResources(
        lab.resources,
        project().devices,
        outputs,
        state.env,
        0.2,
        lab.upgrades,
        outputScales,
      );
      state.env = withBoard(
        advanceEnvironment(state.env, project().devices, outputs, 0.2, {
          scales: outputScales,
          mode: state.weatherMode,
          weather: state.weatherByLocation[state.activeLocation],
          location: currentLocation(),
        }),
      );
      lab.elapsedMs += 200;
    }
    refreshDebugView(data.line);
    updateLabViews();
    recordPlot(data);
    logs = [
      state.debugPaused
        ? 'Controller paused. Step to advance actual execution.'
        : 'Program running on ' + state.board + '.',
      ...data.logs,
      ...(isNativeCommunityProject()
        ? (world3d?.model.community?.sim.signals.messages || []).map(
            (reason) => 'Traffic interlock: ' + reason,
          )
        : []),
      ...(data.pendingLine ? [data.pendingLine] : []),
    ];
    renderEffects();
    updateReadings();
  };
  worker.onerror = (e) => {
    logs.push('Error: ' + e.message);
    stop(false);
    leaveWork(false);
    updateReadings();
  };
  inFlight = true;
  // Only this run's interlock rejections are shown in the Serial log.
  if (world3d?.model.community) world3d.model.community.sim.signals.messages = [];
  refreshCommunityInputs();
  requestEnv = { ...state.env };
  worker.postMessage({
    type: 'start',
    code: code(),
    language: state.language,
    devices: project().devices,
    board: state.board,
    env: state.env,
    ms: 200,
    ...batchOptions(1),
    trace: true,
  });
  // A backstop for a worker that stops answering: the runtime itself stops infinite loops with
  // "Execution limit reached". The first answer includes loading the worker and compiling the
  // program, which takes several seconds on a slow Chromebook, so allow plenty of time.
  watchdog = setTimeout(() => {
    logs.push('Error: execution timed out.');
    stop(false);
    leaveWork(false);
    updateReadings();
  }, START_TIMEOUT_MS);
  renderSteps();
  updateReadings();
  if (tab === 'dashboard') renderDashboard();
  saveSoon();
  if (resumed) return;
  toast(
    openPlace() && !activeFault
      ? 'Your program is running. It goes on running here when you walk on.'
      : 'Your program is running. Try changing the conditions.',
  );
}
// Callers refresh the community inputs first, so state.env holds this step's readings.
function batchOptions(count = speed) {
  return {
    env: state.env,
    lab: labState(),
    devices: project().devices,
    mode: currentLocation() ? state.weatherMode : 'practice',
    weather: state.weatherByLocation[state.activeLocation] || null,
    location: currentLocation(),
    count,
    dtMs: 200,
    routines: !!state.routinesEnabled,
  };
}
function advanceWorld() {
  if (labState().paused || speed === 0) return;
  const passive = {
    outputs: {},
    logs: [],
    time: labState().elapsedMs,
    step(env, ms) {
      this.time += ms;
      return { outputs: {}, logs: [], time: this.time };
    },
  };
  refreshCommunityInputs();
  const result = simulateBatch(passive, batchOptions());
  state.env = withBoard(result.env);
  adoptSimulatedLab(result.lab);
  updateReadings();
  renderEffects();
  updateLabViews();
}
function tick() {
  if (!worker || !running || inFlight || labState().paused || speed === 0) return;
  inFlight = true;
  refreshCommunityInputs();
  requestEnv = { ...state.env };
  worker.postMessage({ type: 'tick', ...batchOptions(), trace: true });
  watchdog = setTimeout(() => {
    logs.push('Error: execution timed out.');
    stop(false);
    leaveWork(false);
    updateReadings();
  }, TICK_TIMEOUT_MS);
}

function stop(notify = false) {
  leaveReadings();
  clearInterval(timer);
  clearTimeout(watchdog);
  worker?.terminate();
  worker = null;
  running = false;
  inFlight = false;
  requestEnv = null;
  outputs = {};
  lastInputs = {};
  outputKinds = {};
  outputScales = {};
  // A stopped program cannot stay held in the debugger: the world clock runs again (unless the
  // clock itself is paused at speed 0).
  state.debugPaused = false;
  labState().paused = speed === 0;
  sendBoardOutputs({});
  renderEffects();
  renderSteps();
  updateReadings();
  if (tab === 'dashboard') renderDashboard();
  if (notify) {
    leaveWork(false);
    saveSoon();
    logs.push('Stopped. Outputs reset to OFF.');
    updateReadings();
    toast('Simulation stopped. All outputs are off.');
  }
}
const isNight = () =>
  currentLocation() && state.weatherMode === 'live' && typeof state.env.isDay === 'boolean'
    ? !state.env.isDay
    : state.env.light < 44;
// Day / Night switch: sets the simulated light level, so students can check that their
// circuits respond, and moves the simulated clock to 12:00 or 22:00 so the clock, the daily
// cycle and resident routines agree. Live weather follows the real sky, so it switches to
// Practice first.
function setDayNight(night) {
  if (currentLocation() && state.weatherMode === 'live') {
    setWeatherMode('practice');
    toast('Switched to Practice Weather so you can choose day or night.');
  }
  const lab = labState(),
    hoursRun = lab.elapsedMs / 3600000;
  lab.startHour = ((((night ? 22 : 12) - hoursRun) % 24) + 24) % 24;
  state.env = { ...state.env, light: night ? 4 : 85, isDay: !night };
  situationAlert = null;
  situationAlertQuiet = true;
  renderEnvironment();
  updateReadings();
  situationAlertQuiet = false;
  renderEffects();
  updateClockLabel();
  save();
  // Say who now needs what, if the switch made a request urgent.
  toast(
    (night ? 'Night: it is dark outside. ' : 'Day: the sun is up. ') +
      (situationAlert || (night ? 'Do your lights come on?' : '')),
  );
}
$('dayNightToggle').onclick = () => setDayNight(!isNight());
// Needed now: residents' requests that the current conditions make urgent (see situation.js).
// Rechecked with every reading; the note and the alert only change when the situation does.
let situationKey = null,
  situationIndices = null,
  situationLocation = null,
  situationAlert = null,
  // Set while needs are not shown (a fault or free build), and while a caller toasts the alert.
  situationPaused = false,
  situationAlertQuiet = false;
function currentNeeds() {
  if (free || activeFault) return [];
  return neededNow(activeMissions(), state.env, (i) => !!currentCompletions()[missionKey(i)]);
}
function checkSituation() {
  const needs = currentNeeds(),
    key = state.activeLocation + '|' + needs.map((n) => n.index + n.reason.text).join('|');
  if (key === situationKey) return;
  // The first check after arriving somewhere sets the scene quietly; later changes are announced.
  // Coming back from a fault or free build is like arriving: nothing changed outside.
  const arrived = situationLocation !== state.activeLocation || situationPaused,
    fresh = !arrived && situationIndices && needs.filter((n) => !situationIndices.has(n.index));
  situationLocation = state.activeLocation;
  situationPaused = !!(free || activeFault);
  situationKey = key;
  situationIndices = new Set(needs.map((n) => n.index));
  renderSituation(needs);
  situationAlert = fresh?.length
    ? fresh[0].reason.text +
      ': ' +
      fresh[0].quest.resident +
      ' needs “' +
      fresh[0].quest.title +
      '”' +
      (fresh.length > 1 ? ' (and ' + (fresh.length - 1) + ' more).' : '.')
    : null;
  if (situationAlert && !situationAlertQuiet) toast(situationAlert);
}
function renderSituation(needs = currentNeeds()) {
  $('neededNow').hidden = !needs.length;
  $('neededNow').innerHTML = needs.length
    ? '<strong>Needed now</strong>' +
      needs
        .slice(0, 4)
        .map(
          (n) =>
            '<button class="needed-request' +
            (n.index === state.mission ? ' current' : '') +
            '" data-needed-quest="' +
            n.index +
            '">' +
            icon(n.reason.icon) +
            '<span><small>' +
            esc(n.reason.text) +
            '</small>' +
            esc(n.quest.resident) +
            ': ' +
            esc(n.quest.title) +
            (n.index === state.mission ? ' · your quest' : '') +
            '</span></button>',
        )
        .join('') +
      (needs.length > 4 ? '<small>and ' + (needs.length - 4) + ' more in All quests</small>' : '')
    : '';
  document
    .querySelectorAll('[data-needed-quest]')
    .forEach((b) => (b.onclick = () => selectMission(Number(b.dataset.neededQuest))));
  const reason = free || activeFault ? null : situationReason(mission(), state.env);
  $('situationLine').hidden = !reason;
  $('situationLine').innerHTML = reason
    ? icon(reason.icon) + esc(reason.text + ', so ' + mission().resident + ' needs this now')
    : '';
}
function updateReadings() {
  updateDeviceCard();
  checkSituation();
  const dark = isNight();
  $('dayLabel').textContent = dark ? 'Nighttime' : 'Daytime';
  $('dayIcon').innerHTML = icon(dark ? 'moon' : 'sun');
  $('dayNightToggle').setAttribute('aria-pressed', String(dark));
  $('dayNightToggle').title = dark ? 'Switch to day' : 'Switch to night';
  for (const [signal, meta] of Object.entries(envMeta)) {
    if ($('value-' + signal))
      $('value-' + signal).textContent = Math.round(state.env[signal]) + meta[1];
    let range = $('env-' + signal);
    if (range && document.activeElement !== range) range.value = state.env[signal];
  }
  if (!$('liveReadings')) return;
  let inputs = project().devices.filter((d) => !d.output),
    outs = project().devices.filter((d) => d.output);
  let readings = inputs.length ? inputs : planned().filter((d) => !d.output);
  setHTML(
    $('liveReadings'),
    readings
      .map((d) => {
        let raw =
          lastInputs[d.pin] ??
          (d.analog && ADC_SIGNALS.includes(d.signal)
            ? Math.round(state.env[d.signal] * ADC_SCALE)
            : state.env[d.signal]);
        return (
          '<div class="live-reading"><span>' +
          deviceIcon(d.id) +
          esc(d.name) +
          '</span><strong>' +
          esc(raw) +
          (d.signal === 'temp' ? '°' : '') +
          '</strong></div>'
        );
      })
      .join('') +
      outs
        .map(
          (d) =>
            '<div class="live-reading"><span>' +
            deviceIcon(d.id) +
            esc(d.name) +
            '</span><strong class="output-state ' +
            ((outputs[d.pin] || 0) > 0 ? 'on' : '') +
            '">' +
            ((outputs[d.pin] || 0) > 0 ? 'ON' : 'OFF') +
            '</strong></div>',
        )
        .join(''),
  );
  $('liveTime').textContent = (simTime / 1000).toFixed(1) + ' s';
  $('serialText').textContent = logs.length
    ? logs.slice(-12).join('\n')
    : project().devices.length
      ? 'Ready. Run your code to connect the controller.'
      : 'Install your devices, then connect the circuit in Wiring.';
  $('serialText').classList.toggle(
    'error',
    logs.some((x) => /^Error(?: at line \d+)?:/.test(x)),
  );
  if ($('editorStatus'))
    $('editorStatus').textContent = running
      ? state.debugPaused || labState().paused
        ? 'Paused · inspect or step your program'
        : 'Running · ' + state.board + ' connected'
      : logs.some((x) => /^Error(?: at line \d+)?:/.test(x))
        ? 'Stopped · program error. See Serial monitor.'
        : 'Ready when you are';
}
function renderEffects() {
  $('nightShade').style.opacity = String(Math.max(0, (44 - state.env.light) / 60));
  $('rainEffect').style.opacity = String(state.env.rain / 100);
  let html = '';
  for (const d of project().devices) {
    const area = allAreas().find((a) => a[0] === d.area) || areas[9];
    let x = area[1],
      y = area[2],
      on = (outputs[d.pin] || 0) > 0;
    const peers = project().devices.filter((p) => p.area === d.area),
      index = peers.indexOf(d);
    x += (index % 3) * 3 - 2;
    y += Math.floor(index / 3) * 4 + 4;
    let effect = '';
    if (['led', 'porch', 'rgb'].includes(d.id) && on)
      effect =
        '<div class="lamp-glow" style="' +
        (d.id === 'rgb'
          ? 'background:radial-gradient(circle,' + esc(state.color) + 'bb,transparent 68%);'
          : '') +
        'opacity:' +
        outputLevel(outputs[d.pin], outputScales[d.pin]) +
        '"></div>';
    if (d.id === 'fan')
      effect =
        '<span class="fan-rotor ' +
        (on ? 'spinning' : '') +
        '" style="animation-duration:' +
        Math.max(0.15, 1 / Math.max(1, 5.1 * outputLevel(outputs[d.pin], outputScales[d.pin]))) +
        's">' +
        icon('fan', 36) +
        '</span>';
    if (['pump', 'valve'].includes(d.id) && on && state.env.tank > 0)
      effect = '<div class="water-flow"></div>';
    if (d.id === 'buzzer' && on)
      effect = '<span class="buzzer-alert">' + icon('bell', 32) + '</span>';
    if (['servo', 'gate'].includes(d.id))
      effect =
        '<span class="servo-door" style="transform:rotate(' +
        (d.id === 'gate'
          ? on
            ? 90
            : 0
          : // The blind turns toward 180° (lowered) as the servo's level rises, as in weather.js.
            Math.round(180 * servoLevel(outputs[d.pin], outputScales[d.pin]))) +
        'deg)"></span>';
    if (d.id === 'level')
      effect = '<div class="tank-meter"><i style="height:' + state.env.tank + '%"></i></div>';
    if (d.id === 'soil')
      effect =
        '<span class="plant-status ' +
        (state.env.soil < 30 ? 'dry' : state.env.soil > 85 ? 'wet' : '') +
        '">' +
        (state.env.soil < 30
          ? 'Dry plants'
          : state.env.soil > 85
            ? 'Overwatered'
            : 'Healthy plants') +
        '</span>';
    if (d.id === 'ac' && on)
      effect = '<span class="buzzer-alert cold">' + icon('snowflake', 32) + '</span>';
    html +=
      '<div class="device-effect" style="left:' +
      x +
      '%;top:' +
      y +
      '%">' +
      effect +
      '<span class="device-label ' +
      (on ? 'on' : '') +
      '">' +
      deviceIcon(d.id, 12) +
      (d.output ? (on ? 'On' : 'Off') : 'GPIO ' + esc(d.pin)) +
      '</span></div>';
  }
  if (project().devices.some((d) => d.id === 'led' && (outputs[d.pin] || 0) > 0)) {
    for (const [x, y] of [
      [35, 51],
      [44, 49],
      [39, 69],
      [53, 73],
      [58, 69],
    ])
      html +=
        '<div class="device-effect" style="left:' +
        x +
        '%;top:' +
        y +
        '%"><div class="lamp-glow"></div></div>';
  }
  setHTML($('deviceEffects'), html);
  if (state.sound && project().devices.some((d) => d.id === 'buzzer' && (outputs[d.pin] || 0) > 0))
    beep();
}
let audio,
  lastBeep = 0;
function beep() {
  if (Date.now() - lastBeep < 1500) return;
  lastBeep = Date.now();
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.frequency.value = 620;
    g.gain.value = 0.035;
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.15);
  } catch {}
}
function testSolution() {
  if (!canEdit('Tester')) return;
  labState().testAttempts = (labState().testAttempts || 0) + 1;
  if (currentLocation() && state.weatherMode === 'live') {
    setWeatherMode('practice');
    toast('Mission tests use repeatable Practice Weather scenarios.');
  }
  if (free) {
    run();
    return;
  }
  stop(false);
  // The final expedition is passed by work saved at destinations, not by a program.
  if (!activeFault && mission().capstone) {
    testResults = expeditionResults(
      state,
      missions,
      state.difficulty === 'advanced' && !!currentLocation(),
      (id) => locationById(id)?.city || id,
    );
    finishTests(mission(), project().devices);
    return;
  }
  // Some quests ask for a prediction before the results are shown; it is scored separately.
  const predict = !activeFault && mission().predictFirst;
  if (predict && !labState().prediction) {
    predictionPending = true;
    testResults = [];
    switchTab('tests');
    return;
  }
  // Each test run asks for a fresh prediction, so it is never scored against old code, even when
  // this run stops early at circuit validation.
  const picks = predict ? labState().prediction : null;
  if (predict) labState().prediction = null;
  const errors = prerequisites();
  if (errors.length) {
    testResults = [{ name: 'Circuit validation', pass: false, detail: errors.join(' ') }];
    currentPassed = false;
    switchTab('tests');
    toast('Finish the circuit before running mission tests.');
    return;
  }
  testResults = [];
  const m = mission(),
    ds = project().devices,
    outs = ds.filter((d) => d.output);
  // Connected challenges (security repairs, dashboard quests) bring their own MQTT tests.
  if (activeFault?.tests) testResults = activeFault.tests(code(), state.language, ds, state.board);
  else {
    let assessment = createLabState().resources;
    try {
      const runtime = new Runtime(code(), state.language, ds, state.board),
        // Limit checks test every threshold from both sides; they are not part of the
        // energy and water budget, which is measured over the quest's own scenarios.
        limitChecks = boundaryScenarios(m, baseEnv);
      for (const [name, env, expected] of [...m.scenarios, ...limitChecks]) {
        let result;
        const budgeted = !limitChecks.some((c) => c[0] === name);
        for (let i = 0; i < 25; i++) {
          result = runtime.step({ ...baseEnv, ...env });
          if (budgeted)
            assessment = updateResources(
              assessment,
              ds,
              result.outputs,
              { ...baseEnv, ...env },
              0.2,
              undefined,
              result.outputScales,
            );
        }
        let actual = m.ids
          .map((id) => ds.find((d) => d.id === id))
          .filter((d) => d.output)
          .map((d) => ((result.outputs[d.pin] || 0) > 0 ? 1 : 0));
        let pass = expected.every((v, i) => v === actual[i]);
        testResults.push({
          name,
          pass,
          detail:
            'Expected ' +
            expected.map((v) => (v ? 'ON' : 'OFF')).join(', ') +
            ' · observed ' +
            actual.map((v) => (v ? 'ON' : 'OFF')).join(', '),
          env,
        });
      }
      // Timers, latches and messages are checked with ordered steps on one running program.
      testResults.push(...timelineResults(m, code(), state.language, ds, state.board));
      if (!activeFault && state.mission === 2) {
        const dynamic = new Runtime(code(), state.language, ds, state.board);
        let env = { ...baseEnv, soil: 20, tank: 80 },
          first = false,
          reached = false,
          stopped = false;
        const pump = ds.find((d) => d.id === 'pump');
        for (let i = 0; i < 220; i++) {
          let r = dynamic.step(env);
          assessment = updateResources(
            assessment,
            ds,
            r.outputs,
            env,
            0.2,
            undefined,
            r.outputScales,
          );
          let on = (r.outputs[pump.pin] || 0) > 0;
          if (i === 0) first = on;
          if (on && env.tank > 0) {
            env.soil += 0.5;
            env.tank -= 0.2;
          }
          if (Math.round(env.soil * ADC_SCALE) >= 2400) {
            reached = true;
            if (!on) stopped = true;
          }
        }
        testResults.push({
          name: 'Water reaches target and stops',
          pass: first && reached && stopped && env.soil < 65,
          detail:
            'Final soil: ' +
            env.soil.toFixed(1) +
            '%. Pump must start dry, reach the target, and switch off before overwatering.',
        });
      }
    } catch (e) {
      testResults.push({ name: 'Program execution', pass: false, detail: e.message });
    }
    const budget = missionBudget(m);
    testResults.push({
      name: 'Energy and water budget',
      pass: assessment.wh <= budget.wh && assessment.litres <= budget.litres,
      detail:
        assessment.wh.toFixed(3) +
        ' / ' +
        budget.wh +
        ' Wh · ' +
        assessment.litres.toFixed(2) +
        ' / ' +
        budget.litres +
        ' L across 5-second scenarios and the irrigation feedback test',
    });
    labState().assessment = { budget, consumption: assessment };
    if (predict) testResults.push(predictionResult(m, ds, picks));
  }
  finishTests(m, ds);
}
// The prediction is reported beside the tests but never decides them.
function predictionResult(m, ds, picks) {
  const outs = m.ids.map((id) => ds.find((d) => d.id === id)).filter((d) => d?.output);
  let result;
  try {
    const runtime = new Runtime(code(), state.language, ds, state.board);
    for (let i = 0; i < 25; i++) result = runtime.step({ ...baseEnv, ...m.predictFirst.env });
  } catch (e) {
    // A program that cannot run has no outputs to compare the prediction with.
    return {
      name: 'Your prediction (scored separately)',
      pass: true,
      detail: 'Not scored: the program stopped with an error (' + e.message + ').',
    };
  }
  const actual = outs.map((d) => ((result?.outputs[d.pin] || 0) > 0 ? 1 : 0)),
    right = actual.filter((v, i) => v === picks[i]).length;
  return {
    name: 'Your prediction (scored separately)',
    pass: true,
    detail:
      right +
      ' of ' +
      outs.length +
      ' predicted correctly for ' +
      m.predictFirst.label +
      ': ' +
      outs.map((d, i) => d.name + ' ' + (actual[i] ? 'ON' : 'OFF')).join(', ') +
      '.',
  };
}
let predictionPending = false;
function finishTests(m, ds) {
  currentPassed = testResults.length > 0 && testResults.every((r) => r.pass);
  if (currentPassed) {
    if (!currentCompletions()[completionKey()]) {
      state.xp += m.xp;
      currentCompletions()[completionKey()] = {
        badge: m.badge,
        xp: m.xp,
        date: new Date().toISOString(),
        language: state.language,
        board: state.board,
        code: code(),
        devices: structuredClone(ds),
        results: structuredClone(testResults),
        // Passing code that arrived by import (and has not been edited since) is flagged.
        imported: importedUnedited(),
      };
    }
    logs = [m.resident + ': Great work! ' + m.title + ' is complete.'];
    residentReacts(m.resident, 'thanks');
    toast('Quest complete: ' + m.badge + ' badge, ' + m.xp + ' XP');
  } else {
    logs = ['Tests found something to improve. Review the failed scenarios.'];
    residentReacts(m.resident, 'fail');
    toast('Some scenarios failed. Check the conditions and try again.');
  }
  recordEvidence({
    at: new Date().toISOString(),
    type: 'test',
    passed: currentPassed,
    results: structuredClone(testResults),
    code: code(),
    devices: structuredClone(ds),
    board: state.board,
  });
  if (currentPassed && activeFault) logs.push(activeFault.explain);
  save();
  $('xp').textContent = state.xp;
  renderSteps();
  switchTab('tests');
  // At a place in the town the tested program is left running, and what stands there shows it.
  if (currentPassed && !activeFault && openPlace() && ds.length) run({ resumed: true });
}
$('testMission').onclick = testSolution;
function predictionForm(m) {
  const outs = m.ids.map((id) => components.find((c) => c.id === id)).filter((c) => c?.output);
  $('benchContent').innerHTML =
    '<div class="tests-panel"><div class="bench-heading"><div><h3>' +
    esc(m.title) +
    ' · predict first</h3><p>Before the results are shown, predict each output for ' +
    esc(m.predictFirst.label) +
    '. Your prediction is scored on its own and never decides the tests.</p></div></div>' +
    outs
      .map(
        (c, i) =>
          '<label class="setting-row">' +
          esc(c.name) +
          '<select data-predict="' +
          i +
          '"><option value="">Choose…</option><option value="1">ON</option><option value="0">OFF</option></select></label>',
      )
      .join('') +
    '<div class="bench-heading"><button class="primary" id="submitPrediction">Save prediction and run the tests</button></div></div>';
  $('submitPrediction').onclick = () => {
    const picks = [...document.querySelectorAll('[data-predict]')].map((el) => el.value);
    if (picks.some((v) => v === '')) {
      toast('Predict every output first.');
      return;
    }
    labState().prediction = picks.map(Number);
    predictionPending = false;
    save();
    testSolution();
  };
}
function renderTests() {
  let m = mission();
  if (predictionPending && !activeFault && m.predictFirst) return predictionForm(m);
  $('benchContent').innerHTML =
    '<div class="tests-panel"><div class="bench-heading"><div><h3>' +
    esc(m.title) +
    ' · mission tests</h3><p>' +
    esc(m.goal) +
    '</p></div><button class="primary" id="testAgain">Run all tests</button></div>' +
    (!testResults.length
      ? '<div class="empty-bench">Your solution is tested against normal conditions, exact thresholds, and relevant failures. Install and wire the components, then test your code.</div>'
      : testResults
          .map(
            (r) =>
              '<div class="test-row"><div><strong>' +
              esc(r.name) +
              '</strong><small>' +
              esc(r.detail) +
              '</small></div><span class="' +
              (r.pass ? 'passed' : 'failed') +
              '">' +
              (r.pass ? 'Passed' : 'Failed') +
              '</span></div>',
          )
          .join('') +
        '<div class="test-summary ' +
        (currentPassed ? '' : 'fail') +
        '">' +
        (currentPassed
          ? 'All scenarios passed. ' +
            esc(m.resident) +
            ' says: “That’s exactly what I needed!” Your ' +
            esc(m.badge) +
            ' badge is saved.'
          : 'Keep going: ' +
            testResults.filter((r) => r.pass).length +
            ' of ' +
            testResults.length +
            ' tests passed. ' +
            esc(m.hint)) +
        '</div>') +
    (currentPassed && activeFault
      ? '<p class="repair-explanation">' + esc(activeFault.explain) + '</p>'
      : '') +
    (!free && !activeFault && solvedOwnCode(state.mission)
      ? '<section class="understand" id="understanding" aria-labelledby="understandTitle"></section>'
      : '') +
    '<div class="bench-heading"><button class="outline" id="backCode">Back to code</button>' +
    (currentPassed && !activeFault && state.mission < activeMissions().length - 1
      ? '<button class="primary" id="nextMission">Next quest</button>'
      : !activeFault && solvedOwnCode(state.mission) && !m.capstone
        ? '<button class="outline" id="debugBtn">Try a debugging challenge</button>'
        : '') +
    (free || activeFault || m.capstone
      ? ''
      : '<button class="outline" id="huntBtn">Spot the bugs</button>') +
    '</div></div>';
  $('testAgain').onclick = testSolution;
  renderUnderstanding();
  $('backCode').onclick = () => switchTab('code');
  if ($('nextMission')) $('nextMission').onclick = () => selectMission(state.mission + 1);
  if ($('debugBtn')) $('debugBtn').onclick = debugChallenge;
  if ($('huntBtn')) $('huntBtn').onclick = tryBugHunt;
}
// "Check your understanding": questions about the passed quest. Answers are saved with the
// quest's completion record (and appear in progress reports); a right first try earns XP.
const understandView = {};
function renderUnderstanding() {
  const el = $('understanding');
  if (!el) return;
  const done = currentCompletions()[completionKey()],
    language = done?.language === 'python' ? 'python' : done?.language ? 'cpp' : state.language,
    devices = done?.devices?.length
      ? done.devices
      : project().devices.length
        ? project().devices
        : planned(),
    questions = understandingQuestions(mission(), language, devices, state.board);
  if (!done || !questions.length) {
    el.hidden = true;
    return;
  }
  const record = (done.understanding ??= {}),
    answers = record.answers || {},
    key = state.activeLocation + ':' + completionKey(),
    firstOpen = questions.findIndex((q) => !answers[q.id]?.solved),
    index = (understandView[key] ??= firstOpen < 0 ? questions.length : firstOpen),
    score = understandingScore(record, questions.length),
    rich = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>'),
    heading =
      '<h4 id="understandTitle">Check your understanding</h4><p class="u-progress">' +
      (index < questions.length
        ? 'Question ' + (index + 1) + ' of ' + questions.length + ' · '
        : '') +
      score.right +
      ' right first time' +
      (record.xp ? ' · +' + record.xp + ' XP' : '') +
      '</p>';
  if (index >= questions.length) {
    setHTML(
      el,
      heading +
        '<p>You answered all ' +
        questions.length +
        ' questions and got <strong>' +
        score.right +
        ' of ' +
        questions.length +
        '</strong> right first time.' +
        (score.right < questions.length
          ? ' Read the explanations again for the ones you missed, then try the simulation at the threshold.'
          : ' Excellent: you understand how your program works.') +
        '</p><ul class="u-summary">' +
        questions
          .map(
            (q) =>
              '<li>' +
              icon(answers[q.id]?.first ? 'check' : 'rotate-ccw') +
              '<span>' +
              rich(q.prompt) +
              '</span></li>',
          )
          .join('') +
        '</ul><button class="outline" id="understandReview">Review the questions</button>',
    );
    $('understandReview').onclick = () => {
      understandView[key] = 0;
      renderUnderstanding();
    };
    return;
  }
  const q = questions[index],
    a = answers[q.id],
    chosen = a?.last,
    solved = !!a?.solved;
  setHTML(
    el,
    heading +
      '<p class="u-prompt">' +
      rich(q.prompt) +
      '</p><div class="u-choices" role="group" aria-label="Answers">' +
      q.choices
        .map(
          (c, i) =>
            '<button class="u-choice' +
            (i === chosen ? (i === q.answer ? ' right' : ' wrong') : '') +
            (solved && i === q.answer ? ' right' : '') +
            '" data-u-choice="' +
            i +
            '" aria-pressed="' +
            (i === chosen) +
            '">' +
            rich(c.text) +
            '</button>',
        )
        .join('') +
      '</div>' +
      (chosen !== undefined
        ? '<p class="u-feedback ' +
          (chosen === q.answer ? 'ok' : 'no') +
          '" role="status">' +
          (chosen === q.answer ? icon('check') + 'Correct. ' : 'Not quite. ') +
          rich(q.choices[chosen].why.replace(/^Right\. /, '')) +
          (chosen === q.answer ? '' : ' Try another answer.') +
          '</p>'
        : '') +
      (solved
        ? '<button class="primary" id="understandNext">' +
          (index < questions.length - 1 ? 'Next question' : 'See your results') +
          '</button>'
        : ''),
  );
  document.querySelectorAll('[data-u-choice]').forEach(
    (b) =>
      (b.onclick = () => {
        const result = answerQuestion(record, q, Number(b.dataset.uChoice));
        if (result.xp) {
          state.xp += result.xp;
          record.xp = (record.xp || 0) + result.xp;
          $('xp').textContent = state.xp;
          toast('Right first time · +' + result.xp + ' XP');
        }
        save();
        renderUnderstanding();
      }),
  );
  if ($('understandNext'))
    $('understandNext').onclick = () => {
      understandView[key] = index + 1;
      renderUnderstanding();
    };
}
function debugChallenge() {
  const m = mission(),
    devices = project().devices.length ? project().devices : planned(),
    example = program(m, state.language, devices, true, state.board),
    flipped = example.replace(
      state.language === 'cpp' ? 'HIGH' : 'value(1)',
      state.language === 'cpp' ? 'LOW' : 'value(0)',
    );
  // Programs that set outputs from variables (timers, latches) have no HIGH to flip: plant one
  // output bug the tests catch instead.
  const hunt =
      flipped === example &&
      createBugHunt(m, state.language, devices, state.board, { count: 1, kinds: ['output'] }),
    planted = !hunt ? flipped : hunt.bugs.length ? hunt.code : null;
  if (!planted) {
    toast('This quest has no output command the tests can catch, so there is no debug challenge.');
    return;
  }
  project().code[state.language] = planted;
  markEdited();
  switchTab('code');
  toast('Debug challenge: one output command is wrong. Use mission tests to find and fix it.');
}
function selectMission(index) {
  stop(false);
  activeFault = null;
  predictionPending = false;
  sensorOverrides = {};
  // Opening the destination restores its 3D graphics and starts the player at home.
  if (state.travelScreen) showLocation();
  setFree(false);
  // A quest chosen because the situation needs it keeps that situation (at sunset the path is
  // still dark); any other quest starts from fresh practice conditions.
  const needed = !!situationReason(activeMissions()[index], state.env);
  state.mission = index;
  currentPassed = false;
  testResults = [];
  edited = false;
  outputs = {};
  if (!needed) state.env = { ...baseEnv, ...(currentLocation()?.practice || {}), temp: 24 };
  $('modal').close();
  changeView('world');
  save();
  renderMission();
  toast(
    running
      ? 'Back at ' + mission().area + '. Its program is still running.'
      : 'New quest: ' + mission().title + '. Start by installing the highlighted components.',
  );
}
function questList() {
  const needed = new Map(currentNeeds().map((n) => [n.index, n.reason]));
  modal(
    'Quests',
    activeMissions()
      .map(
        (m, i) =>
          '<button class="quest-option ' +
          (!free && state.mission === i ? 'selected' : '') +
          '" data-quest="' +
          i +
          '"><span>' +
          (i + 1) +
          '</span><div><strong>' +
          esc(m.title) +
          '</strong><small>' +
          esc(m.area) +
          ' · ' +
          esc(m.learn.join(' · ')) +
          (needed.has(i)
            ? '<b class="needed-tag">' +
              esc('Needed now: ' + needed.get(i).text.toLowerCase()) +
              '</b>'
            : '') +
          '</small></div><em>' +
          (currentCompletions()[missionKey(i)] ? 'Complete' : m.xp + ' XP') +
          '</em></button>',
      )
      .join('') +
      '<h3 class="quest-section">Teacher quests</h3>' +
      teacherQuests()
        .map(
          (q) =>
            '<button class="quest-option ' +
            (activeFault?.id === q.id ? 'selected' : '') +
            '" data-teacher-quest="' +
            q.id +
            '"><span>' +
            icon('pencil') +
            '</span><div><strong>' +
            esc(q.title) +
            '</strong><small>' +
            esc(q.resident) +
            ' · ' +
            esc(q.learn.join(' · ')) +
            '</small></div><em>' +
            (currentCompletions()['fault:' + q.id] ? 'Complete' : q.xp + ' XP') +
            '</em></button>',
        )
        .join('') +
      '<button class="outline" id="importTeacherQuest">Import a teacher quest…</button>',
  );
  document
    .querySelectorAll('[data-quest]')
    .forEach((b) => (b.onclick = () => selectMission(Number(b.dataset.quest))));
  document.querySelectorAll('[data-teacher-quest]').forEach(
    (b) =>
      (b.onclick = () => {
        $('modal').close();
        startFault(b.dataset.teacherQuest);
      }),
  );
  $('importTeacherQuest').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (file) importTeacherQuest(await file.text());
    };
    input.click();
  };
}
// Quests a teacher shared as files (see teacher.html → Create a quest), kept as their choices.
const teacherQuests = () => loadCustomQuests(state.customQuests);
function importTeacherQuest(source) {
  let quest;
  try {
    quest = parseQuestFile(source);
  } catch (e) {
    if (!(e instanceof QuestError)) throw e;
    return toast(e.message);
  }
  const quests = teacherQuests();
  if (quests.some((q) => q.id === quest.id))
    toast('“' + quest.title + '” is already in your quests.');
  else if (quests.length >= QUEST_LIMITS.quests) toast('You have the most teacher quests allowed.');
  else {
    state.customQuests = [...quests.map((q) => q.fields), quest.fields];
    save();
    toast('Added “' + quest.title + '” to your teacher quests.');
  }
  questList();
}
$('questList').onclick = questList;
$('hintBtn').onclick = () => {
  $('hint').hidden = !$('hint').hidden;
};
// Every change to Free build goes through here so the button always names the way back.
function setFree(on, place = null) {
  free = !!on;
  freePlace = free ? place : null;
  $('freeBtn').textContent = free ? 'Back to quests' : 'Free build';
}
// Free build at a place in the town, or at the home (null).
function buildFreely(place = null) {
  stop(false);
  activeFault = null;
  setFree(true, place);
  startFreeProject();
  currentPassed = false;
  testResults = [];
}
$('freeBtn').onclick = () => {
  if (free) {
    stop(false);
    setFree(false);
    currentPassed = false;
    testResults = [];
  } else buildFreely(isTownPlace(focusArea?.[0]) ? focusArea[0] : null);
  renderMission();
  toast(free ? 'Free build unlocked: every component is available.' : 'Back to your active quest.');
};
function progress() {
  modal(
    'Badges',
    '<div class="guide"><p>You’ve earned <strong>' +
      state.xp +
      ' XP</strong> and completed <strong>' +
      activeMissions().filter((_, i) => currentCompletions()[missionKey(i)]).length +
      ' of ' +
      activeMissions().length +
      '</strong> ' +
      (state.difficulty === 'advanced' && currentLocation() ? 'advanced ' : '') +
      'quests.</p></div><div class="badges">' +
      activeMissions()
        .map(
          (m, i) =>
            '<div class="badge ' +
            (currentCompletions()[missionKey(i)] ? '' : 'locked') +
            '"><span class="badge-icon">' +
            badgeIcon(i, 18) +
            '</span><strong>' +
            esc(m.badge) +
            '</strong><small>' +
            (currentCompletions()[missionKey(i)]
              ? 'Earned · ' + m.xp + ' XP'
              : 'Complete ' + esc(m.title)) +
            '</small></div>',
        )
        .join('') +
      '</div><p class="unlock-note">' +
      (state.xp >= ADVANCED_COMPONENT_XP
        ? 'Your advanced components are unlocked.'
        : 'Earn ' +
          ADVANCED_COMPONENT_XP +
          ' XP to unlock advanced components. All components are available in free build.') +
      '</p>',
  );
}
$('progressBtn').onclick = progress;
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
function setTheme(preference, persist = true) {
  state.theme = ['light', 'dark', 'system'].includes(preference) ? preference : 'system';
  const dark = state.theme === 'dark' || (state.theme === 'system' && themeMedia.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const toggle = $('themeToggle'),
    label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  toggle.innerHTML = icon(dark ? 'sun' : 'moon', 18);
  toggle.setAttribute('aria-label', label);
  toggle.setAttribute('title', label);
  toggle.setAttribute('aria-pressed', String(dark));
  if ($('themeSetting')) $('themeSetting').value = state.theme;
  if (persist) save();
}
$('themeToggle').onclick = () =>
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
themeMedia.addEventListener?.('change', () => {
  if (state.theme === 'system') setTheme('system', false);
});
setTheme(state.theme, false);
function settings() {
  modal(
    'Settings',
    '<label class="setting-row"><span>Appearance<small>Choose a theme or follow your device settings.</small></span><select id="themeSetting" aria-label="Appearance theme"><option value="system">System default</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label class="setting-row"><span>Reduced motion<small>Keep effects visible without looping animations.</small></span><input id="reducedSetting" type="checkbox" ' +
      (state.reduced ? 'checked' : '') +
      '></label><label class="setting-row"><span>Detailed graphics<small>' +
      (world3d && world3d.renderer?.canDetail === false
        ? 'Not available on this device: it has no graphics chip the browser can use.'
        : 'Sunlight, shadows, leaves and weather. Turn off if the world feels slow.') +
      '</small></span><input id="detailSetting" type="checkbox" ' +
      (world3d && world3d.renderer?.canDetail === false
        ? 'disabled'
        : state.detailedGraphics !== false
          ? 'checked'
          : '') +
      '></label><label class="setting-row"><span>Code suggestions<small>Suggest names and show what each function needs while you type (Ctrl+Space to ask).</small></span><input id="suggestSetting" type="checkbox" ' +
      (state.codeSuggestions !== false ? 'checked' : '') +
      '></label><label class="setting-row"><span>Sound effects<small>Optional buzzer alerts. Sound is off by default.</small></span><input id="soundSetting" type="checkbox" ' +
      (state.sound ? 'checked' : '') +
      '></label>' +
      (globalThis.iotQuestInstall?.available()
        ? '<div class="setting-row"><span>Install app<small>Add IoT Quest to this device so it opens in its own window and works offline.</small></span><button class="outline" id="installApp">Install</button></div>'
        : '') +
      '<div class="setting-row"><span>Get the latest version<small>Forget the saved offline copy and load the newest IoT Quest. Your progress is kept.<small id="runningVersion"></small></small></span><button class="outline" id="freshStart">Reload latest</button></div>' +
      '<div class="guide"><p>Progress is stored in this browser. Export your project to keep a portable copy.</p></div><div class="bench-actions"><button class="outline" id="exportSettings">Export project</button><button class="outline" id="importSettings">Import project…</button></div><button class="outline" id="resetProgress">Reset local progress…</button>',
  );
  $('resetProgress').onclick = () => {
    if (!confirm('Delete all saved progress, projects and badges in this browser?')) return;
    try {
      // The test copy keeps an empty save, or the reload would copy the main site's back in.
      if (CHANNEL) localStorage.setItem(STORAGE_KEY, '{}');
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
    window.location.reload();
  };
  if ($('installApp'))
    $('installApp').onclick = async () => {
      if (await globalThis.iotQuestInstall.prompt())
        toast('IoT Quest is installed on this device.');
      $('installApp').closest('.setting-row').remove();
    };
  // The build's content stamp: the same on two devices means they run the same copy.
  globalThis.iotQuestVersion?.().then((version) => {
    if (version && $('runningVersion')) $('runningVersion').textContent = 'This copy: ' + version;
  });
  $('freshStart').onclick = () => {
    save();
    globalThis.iotQuestFreshStart?.() ?? location.reload();
  };
  $('themeSetting').value = state.theme;
  $('themeSetting').onchange = () => setTheme($('themeSetting').value);
  $('reducedSetting').onchange = () => {
    state.reduced = $('reducedSetting').checked;
    document.body.classList.toggle('reduced-motion', state.reduced);
    save();
  };
  $('detailSetting').onchange = () => {
    state.detailedGraphics = $('detailSetting').checked;
    world3d?.renderer.setDetailed?.(state.detailedGraphics);
    save();
  };
  $('suggestSetting').onchange = () => {
    state.codeSuggestions = $('suggestSetting').checked;
    save();
  };
  $('soundSetting').onchange = () => {
    state.sound = $('soundSetting').checked;
    save();
  };
  $('exportSettings').onclick = exportProject;
  $('importSettings').onclick = chooseImportFile;
}
$('settingsBtn').onclick = settings;
$('characterBtn').onclick = () => {
  modal(
    'Your technician',
    '<label class="setting-row"><span>Technician name</span><input id="nameSetting" type="text" maxlength="18" value="' +
      esc(state.name) +
      '"></label><label class="setting-row"><span>Character appearance</span><select id="appearanceSetting" class="board-select" aria-label="Character appearance"><option value="🧑‍🔧">Technician</option><option value="👩🏽‍🔧">Garden engineer</option><option value="👨🏻‍🔧">Home engineer</option></select></label><label class="setting-row"><span>Toolkit colour</span><input id="colorSetting" type="color" value="' +
      esc(state.color) +
      '"></label><div class="guide"><p>Your toolkit grows as you solve residents’ requests. Use WASD, the arrow keys, or the on-screen controls to explore.</p></div>',
  );
  $('appearanceSetting').value = state.appearance;
  $('appearanceSetting').onchange = () => {
    state.appearance = $('appearanceSetting').value;
    updatePlayer();
    save();
  };
  $('nameSetting').oninput = () => {
    state.name = $('nameSetting').value || 'Technician';
    $('characterBtn').textContent = state.name[0].toUpperCase();
    updatePlayer();
    save();
  };
  $('colorSetting').oninput = () => {
    state.color = $('colorSetting').value;
    updatePlayer();
    save();
  };
};
function languageGuide() {
  modal(
    'Language guide',
    '<div class="guide"><h3>Arduino C++ and MicroPython</h3><p>Arduino runs <code>setup()</code> once and <code>loop()</code> every simulation tick. MicroPython creates its pin objects once, then runs a <code>while True:</code> loop. Switch languages to load its starter without losing devices or wires.</p><h3>Supported language subset</h3><p>Numbers (including hex such as <code>0xFF</code> and <code>1000UL</code>), booleans, strings, variables, arithmetic (+ − * / %), bit operators (&amp; | ^ ~ &lt;&lt; &gt;&gt;), comparisons, logical operators, assignments including <code>+=</code>, <code>-=</code>, <code>*=</code>, <code>/=</code> and <code>%=</code>, if/else (and Python elif), while loops with <code>break</code> and <code>continue</code>, functions with parameters and return values. Arduino also has casts such as <code>(float)x</code>, the <code>?:</code> operator, <code>static</code> local variables and several declarations on one line (<code>int a, b = 2;</code>); Python has chained comparisons such as <code>18 &lt;= temp &lt;= 26</code>. Use <code>delay(ms)</code> or <code>time.sleep_ms(ms)</code> to pause until the next tick. Integer C variables drop decimals, so <code>7 / 2</code> is 3, and whole numbers wrap at 32 bits like on the board; Python has <code>//</code> and <code>global</code>. Blocks use braces in Arduino and consistent indentation in Python (four spaces per level is usual). Variables must be declared with a type in Arduino before you assign to them. Joining text and a number needs <code>str(x)</code> in Python; in Arduino print the parts separately, e.g. <code>Serial.print("T: "); Serial.println(t);</code>.</p><p>Arduino: <code>pinMode</code>, <code>digitalRead</code>, <code>digitalWrite</code>, <code>analogRead</code>, <code>analogWrite</code>, <code>servoWrite</code>, <code>millis</code>, <code>delay</code>, <code>map</code>, <code>constrain</code>, <code>abs/min/max</code>, <code>Serial.begin/print/println</code> (<code>print</code> continues a line; <code>println</code> ends it; decimals print with 2 places, or <code>println(x, 3)</code> for 3). Print <code>label:value</code> pairs, e.g. <code>Serial.print("light:"); Serial.println(light);</code>, to graph them in the Serial plotter.</p><p>MicroPython: <code>Pin</code>, <code>ADC</code>, <code>PWM</code>; <code>value</code>, <code>on/off</code>, <code>read</code>, <code>read_u16</code>, <code>duty/duty_u16</code>, <code>freq</code>; <code>time.ticks_ms</code>, <code>time.ticks_diff</code>, <code>time.sleep/sleep_ms</code>, <code>print</code>. Helpers: <code>abs/min/max/int/float/round/str</code>. On the Raspberry Pi Pico, analogue pins only have <code>read_u16()</code> (use <code>read_u16() &gt;&gt; 4</code> for 0–4095) and PWM only <code>duty_u16()</code>; <code>read()</code> and <code>duty()</code> are ESP32 only.</p><h3>Virtual device readings</h3><p>Light, moisture, rain, tank and potentiometer: 0–4095, or 0–65520 with <code>read_u16()</code>. Temperature is a calibrated Celsius channel; distance is centimetres. These virtual channels replace physical sensor libraries for beginner exercises. <code>digitalWrite</code> values are 0/1. PWM uses 0–255 (<code>analogWrite</code>), 0–1023 (<code>duty</code>) or 0–65535 (<code>duty_u16</code>); <code>servoWrite</code> uses 0–180 degrees.</p><h3>Timing & sandbox limits</h3><p>One tick is 200 ms at 1× speed. A delay suspends the program until the next tick and resumes on the following line; its argument does not schedule a real sleep. Use <code>millis()</code> or <code>time.ticks_ms()</code> for accurate simulated timing. Every tick has a 20,000-operation budget and runs in an isolated worker. Infinite loops produce a useful error.</p><h3>Unsupported features</h3><p>This is a teaching interpreter, not a complete compiler. Arrays, lists, dictionaries, classes, pointers, for loops, comprehensions, external libraries, #include, hardware interrupts, network access, dynamic code, and file access are unsupported. Unsupported syntax stops the program with an error. Motors and pumps use virtual driver modules.</p></div>',
  );
}
function help() {
  modal(
    'How to play',
    '<div class="guide"><p>You’re the neighbourhood’s IoT technician. People ask for help, and you fix it with sensors, wires and code.</p><ol><li><strong>Explore in 3D:</strong> drag to orbit the camera, scroll to zoom, and click a room or garden area for a detailed view, or walk there and press E.</li><li><strong>Work anywhere in town:</strong> every place has its own controller. Open Places to find one, or walk to open ground and press E to set up your own. Programs go on running when you leave.</li><li><strong>Install:</strong> open Components and select the highlighted devices. Choose their installation point.</li><li><strong>Wire:</strong> assign GPIOs and connect power, ground, and resistors. The recommended circuit can help you get started.</li><li><strong>Program:</strong> pick Arduino C++ or MicroPython, then follow the Guide beside the editor. It explains each part of the program, checks each step as you write it, and offers hints one at a time.</li><li><strong>Run:</strong> change sunlight, motion, or moisture and watch your outputs change.</li><li><strong>Test:</strong> pass every scenario to earn XP and a badge. Failed tests show what to improve.</li></ol><p>Keyboard: WASD / arrow keys walk relative to your camera; the space bar jumps; E interacts. Balls, boxes, cones and buckets can be kicked and knocked over. Drag the world to orbit, scroll to zoom, or use the camera buttons. Follow technician gives a close camera view. On-screen arrows work on touch devices. Use Return to world to leave a detailed area.</p><button class="primary" id="guideLang">Open language guide</button></div>',
  );
  $('guideLang').onclick = () => {
    $('modal').close();
    languageGuide();
  };
}
document.querySelectorAll('[data-nav]').forEach(
  (b) =>
    (b.onclick = () => {
      document.querySelectorAll('[data-nav]').forEach((n) => n.classList.toggle('active', n === b));
      let v = b.dataset.nav;
      if (v === 'world') {
        returnToGlobe();
      } else if (v === 'missions') questList();
      else if (v === 'inventory') {
        switchTab('inventory');
        $('benchContent').scrollIntoView({
          behavior: state.reduced ? 'auto' : 'smooth',
          block: 'start',
        });
      } else if (v === 'progress') progress();
      else help();
    }),
);
// ---- Explain code -------------------------------------------------------------
function toggleExplanations() {
  if (!canEdit('Programmer')) return;
  if (huntPhase() === 'spot') {
    toast('Explanations are off while you spot the bugs.');
    return;
  }
  const source = code(),
    showing = hasExplanations(source);
  if (!showing && explainCode(source, state.language, project().devices) === source) {
    toast('Nothing to explain yet: write some code, then press Explain.');
    return;
  }
  // Comments do not change behaviour, so test results are kept. A running program and an
  // error marker refer to the old line numbers, so they are reset.
  if (running) stop(false);
  errorLine = null;
  project().code[state.language] = showing
    ? removeExplanations(source)
    : explainCode(source, state.language, project().devices);
  save();
  renderCode();
  toast(
    showing
      ? 'Explanations removed. Your own comments are kept.'
      : 'Explanations added as » comments. Press Explain again to remove them.',
  );
}

// Activities that start from finished code (the debugging challenge, Spot the bugs and the
// fault workshop) open only after the student has passed that quest with their own program.
const solvedOwnCode = (index) => !!currentCompletions()[missionKey(index)];
// The gate depends only on that quest: being in Free build or another challenge (a dashboard
// quest needs no solved quest) does not open it.
function ownCodeFirst(index) {
  if (solvedOwnCode(index)) return true;
  toast(
    'First write and pass “' +
      activeMissions()[index].title +
      '” with your own code. This activity starts from finished code.',
  );
  return false;
}
// ---- Spot the bugs ------------------------------------------------------------
const huntState = () => (activeFault?.kind === 'hunt' ? project().hunt : null);
const huntPhase = () => huntState()?.phase || null;
// The quest a hunt started now would plant bugs in: a teacher quest while one is open (its hunt
// and reward are kept under its own id), the hunt's own quest during a hunt, otherwise the current
// quest. `solved` is the completion record that shows it was passed with the student's own code.
function huntTarget() {
  if (free) return null;
  if (activeFault?.kind === 'hunt') return activeFault.target;
  if (activeFault?.track === 'custom')
    return {
      mission: activeFault.mission,
      slot: 'custom:' + activeFault.id,
      solved: 'fault:' + activeFault.id,
    };
  const m = activeMissions()[state.mission];
  return m && { mission: m, slot: missionKey(), solved: missionKey() };
}
const huntAvailable = (target = huntTarget()) => !!target && !!currentCompletions()[target.solved];
// The Spot the bugs buttons: a hunt shows that quest's worked solution once it is checked.
function tryBugHunt() {
  const target = huntTarget();
  if (!target) toast('Choose a quest first: bug hunts use the current mission.');
  else if (!huntAvailable(target))
    toast(
      'First write and pass “' +
        target.mission.title +
        '” with your own code. This activity starts from finished code.',
    );
  else startBugHunt();
}
function startBugHunt(fresh = false) {
  if (fresh && !canEdit('Programmer')) return;
  const target = huntTarget();
  if (!target) {
    toast('Choose a quest first: bug hunts use the current mission.');
    return;
  }
  const base = target.mission,
    id = 'hunt:' + state.board.replace(/\s+/g, '-') + ':' + state.language + ':' + target.slot,
    key = 'fault:' + id,
    profile = locationProfile();
  stop(false);
  let saved = profile.projects[key];
  // Hunts started during a teacher quest used to be saved in the quest's own slot: one whose
  // components are not this quest's is replaced by a new hunt.
  const sameParts = (devices) =>
    [...devices.map((d) => d.id)].sort().join() === [...base.ids].sort().join();
  if (!saved?.hunt || fresh || !sameParts(saved.devices || [])) {
    const devices = defaults(base.ids, state.board).map((d) => ({
        ...d,
        power: true,
        ground: true,
        resistorConnected: !!d.resistor,
      })),
      seed = (saved?.hunt?.seed ?? 0) + 1,
      hunt = createBugHunt(base, state.language, devices, state.board, { seed });
    saved = profile.projects[key] = {
      devices,
      code: { [state.language]: hunt.code },
      lab: saved?.lab,
      hunt: { seed, bugs: hunt.bugs, flagged: [], phase: 'spot' },
      board: state.board,
    };
  }
  activeFault = {
    id,
    kind: 'hunt',
    rewardKey: 'fault:hunt:' + target.slot,
    target,
    mission: base,
    title: 'Spot the bugs · ' + base.title,
    hints: saved.hunt.bugs.map((b) => b.fix),
    explain: 'Every planted bug is fixed and the mission tests pass.',
  };
  currentPassed = false;
  testResults = [];
  renderMission();
  switchTab('code');
  save();
  toast(
    'This program has ' + saved.hunt.bugs.length + ' bugs. Flag the lines you think are wrong.',
  );
}
function toggleBugFlag(line) {
  if (!canEdit('Programmer')) return;
  const hunt = huntState();
  if (!hunt || hunt.phase !== 'spot' || line < 1 || line > code().split('\n').length) return;
  hunt.flagged = hunt.flagged.includes(line)
    ? hunt.flagged.filter((l) => l !== line)
    : [...hunt.flagged, line].sort((a, b) => a - b);
  save();
  renderHunt();
  renderHighlight();
}
function checkBugHunt() {
  const hunt = huntState();
  if (!hunt || !canEdit('Programmer')) return;
  const score = scoreBugHunt(hunt.bugs, hunt.flagged);
  hunt.phase = 'fix';
  hunt.score = score;
  hunt.checkedCode = code();
  hunt.best = Math.max(hunt.best || 0, score.found);
  recordEvidence({
    at: new Date().toISOString(),
    type: 'bughunt',
    mission: activeFault.mission.title,
    language: state.language,
    found: score.found,
    total: score.total,
    wrongFlags: score.wrong.length,
  });
  save();
  renderCode();
  toast(
    score.perfect
      ? 'You spotted every bug! Now fix them and run the tests.'
      : 'You found ' +
          score.found +
          ' of ' +
          score.total +
          '. The answers are shown; now fix them.',
  );
}
// Line classes for the editor overlay: flags while spotting, results afterwards.
function huntLineClasses() {
  const hunt = huntState(),
    classes = new Map();
  if (!hunt) return classes;
  if (hunt.phase === 'spot') for (const line of hunt.flagged) classes.set(line, 'hunt-flag');
  // Result markers refer to the checked code; once it is edited, lines may have moved.
  else if (hunt.checkedCode === code()) {
    for (const bug of hunt.bugs)
      classes.set(bug.line, hunt.flagged.includes(bug.line) ? 'hunt-found' : 'hunt-missed');
    for (const line of scoreBugHunt(hunt.bugs, hunt.flagged).wrong) classes.set(line, 'hunt-wrong');
  }
  return classes;
}
function renderHunt() {
  const banner = $('huntBanner'),
    hunt = huntState();
  if (!banner) return;
  banner.hidden = !hunt;
  $('editorWrap')?.classList.toggle('hunting', hunt?.phase === 'spot');
  if (!hunt) return;
  const input = $('codeInput');
  if (hunt.phase === 'spot') {
    input.readOnly = true;
    const line = input.value.slice(0, input.selectionStart).split('\n').length;
    banner.innerHTML =
      '<div><strong>Spot the bugs</strong><p>This program has <b>' +
      hunt.bugs.length +
      ' bugs</b> on different lines. Click a line number, or put the cursor on a line and press Flag. Then check your answers.</p></div><div class="bench-actions"><button class="outline" id="flagLine">' +
      (hunt.flagged.includes(line) ? 'Unflag line ' : 'Flag line ') +
      line +
      '</button><button class="primary" id="checkHunt"' +
      (hunt.flagged.length ? '' : ' disabled') +
      '>Check ' +
      hunt.flagged.length +
      ' flagged</button><button class="text-btn" id="leaveHunt">Leave</button></div>';
    $('flagLine').onclick = () =>
      toggleBugFlag(
        $('codeInput').value.slice(0, $('codeInput').selectionStart).split('\n').length,
      );
    $('checkHunt').onclick = checkBugHunt;
  } else {
    const score = scoreBugHunt(hunt.bugs, hunt.flagged),
      // After edits, line numbers may no longer match what is on screen.
      at = (line) => (hunt.checkedCode === code() ? ' · Ln ' + line : '');
    banner.innerHTML =
      '<div><strong>' +
      (score.perfect ? 'Every bug found' : 'Found ' + score.found + ' of ' + score.total) +
      '</strong><ul class="hunt-results">' +
      hunt.bugs
        .map(
          (b) =>
            '<li class="' +
            (hunt.flagged.includes(b.line) ? 'found' : 'missed') +
            '"><span>' +
            (hunt.flagged.includes(b.line) ? 'Found' : 'Missed') +
            at(b.line) +
            '</span>' +
            esc(b.explain) +
            ' <em>' +
            esc(b.fix) +
            '</em></li>',
        )
        .join('') +
      score.wrong
        .map((l) => '<li class="wrong"><span>Flagged' + at(l) + '</span>This line was fine.</li>')
        .join('') +
      '</ul><p>Fix the bugs, then run the tests to prove the repair.</p></div><div class="bench-actions"><button class="primary" id="huntTest">Run tests</button><button class="outline" id="huntAgain">New bugs</button><button class="text-btn" id="leaveHunt">Back to quest</button></div>';
    $('huntTest').onclick = testSolution;
    $('huntAgain').onclick = () => startBugHunt(true);
  }
  $('leaveHunt').onclick = exitFault;
}

function exportManifest() {
  return {
    format: PROJECT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    technician: state.name,
    locationId: state.activeLocation,
    slot: activeFault ? 'fault' : free ? 'free' : 'mission',
    missionIndex: activeFault || free ? null : state.mission,
    difficulty: state.difficulty,
    missionTitle: mission().title,
    board: state.board,
    language: state.language,
    code: { ...project().code, [state.language]: code() },
    devices: structuredClone(project().devices),
    results: testResults.length
      ? testResults
      : currentCompletions()[completionKey()]?.results || [],
    lab: { evidence: labState().evidence },
  };
}
function exportProject() {
  const files = projectFiles({
      manifest: exportManifest(),
      name: state.name,
      language: state.language,
      board: state.board,
      code: code(),
      devices: structuredClone(project().devices),
      mission: mission(),
      // In-memory results are lost on reload; fall back to the saved completion record.
      results: testResults.length
        ? testResults
        : currentCompletions()[completionKey()]?.results || [],
      lab: labState(),
      location: currentLocation()
        ? currentLocation().city + ', ' + currentLocation().country
        : 'Original home',
    }),
    bytes = zipFiles(files),
    blob = new Blob([bytes], { type: 'application/zip' }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'iot-quest-' + state.activeLocation + '-project.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Project ZIP exported with source, wiring and assessment evidence.');
}

function chooseImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,application/zip';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > IMPORT_LIMITS.zipBytes) {
      toast('That file is larger than 4 MB, so it is not an IoT Quest project.');
      return;
    }
    previewImport(new Uint8Array(await file.arrayBuffer()), file.name);
  };
  input.click();
}
// Validate an exported project ZIP and show what it contains before anything changes.
async function previewImport(bytes, fileName) {
  let plan;
  try {
    plan = await readProject(bytes, fileName);
  } catch (e) {
    if (!(e instanceof ImportError)) throw e;
    modal('Project not imported', '<div class="guide"><p>' + esc(e.message) + '</p></div>');
    return null;
  }
  const location = locationById(plan.locationId),
    target = targetProfile(plan),
    key = plan.slot === 'free' ? freeImportKey(plan) : importKey(plan),
    existing = target?.projects?.[key],
    occupied = !!(
      existing &&
      (existing.devices?.length || Object.keys(existing.code || {}).length)
    ),
    passed = plan.results.filter((r) => r.pass).length,
    wiring = validate(plan.devices, plan.board);
  const row = (term, value) => '<dt>' + term + '</dt><dd>' + value + '</dd>';
  modal(
    'Import project',
    '<dl class="import-summary">' +
      row('File', esc(plan.fileName)) +
      row('Technician', esc(plan.technician || 'Not recorded')) +
      (plan.exportedAt ? row('Exported', esc(new Date(plan.exportedAt).toLocaleString())) : '') +
      row(
        'Mission',
        plan.slot === 'free'
          ? 'Free build'
          : esc(plan.missionTitle) + (plan.difficulty === 'advanced' ? ' · advanced' : ''),
      ) +
      row(
        'Destination',
        esc(location ? location.city + ', ' + location.country : 'Original home'),
      ) +
      row(
        'Controller',
        esc(plan.board) + ' · ' + (plan.language === 'cpp' ? 'Arduino C++' : 'MicroPython'),
      ) +
      row(
        'Components',
        plan.devices.length
          ? plan.devices.map((d) => esc(d.name) + ' (GPIO ' + d.pin + ')').join(', ')
          : 'None installed',
      ) +
      row(
        'Exported tests',
        plan.results.length ? passed + ' of ' + plan.results.length + ' passed' : 'Not run',
      ) +
      '</dl>' +
      (plan.warnings.length || wiring.length
        ? '<div class="import-warnings">' +
          [...plan.warnings, ...wiring.map((w) => 'Wiring: ' + w)]
            .map((w) => '<p>' + esc(w) + '</p>')
            .join('') +
          '</div>'
        : '') +
      '<div class="guide"><p>' +
      (occupied
        ? 'This replaces your current work on this mission. Your version is kept as a backup in the Teacher dashboard, where you can restore it.'
        : 'The project opens in its mission slot.') +
      ' Badges and XP are not imported: run the tests here to earn them.</p></div>' +
      '<div class="bench-actions"><button class="outline" id="cancelImport">Cancel</button><button class="primary" id="confirmImport">Open project</button></div>',
  );
  $('cancelImport').onclick = () => $('modal').close();
  $('confirmImport').onclick = () => {
    $('modal').close();
    applyImport(plan);
  };
  return plan;
}
function importedUnedited() {
  const evidence = labState().evidence,
    last = evidence.findLastIndex((e) => e.type === 'import');
  return last >= 0 && !evidence.slice(last + 1).some((e) => e.type === 'edit');
}
const importKey = (plan) =>
  (plan.difficulty === 'advanced' && plan.locationId !== 'legacy' ? 'advanced:' : '') +
  plan.missionIndex;
// Free build made at one place in the town goes back to that place.
const freeImportPlace = (plan) => {
  const places = new Set(plan.devices.map((d) => d.area)),
    [place] = places;
  return places.size === 1 && isTownPlace(place) ? place : null;
};
const freeImportKey = (plan) =>
  freeProjectKey(targetProfile(plan)?.projects || {}, freeImportPlace(plan));
const targetProfile = (plan) =>
  plan.locationId === 'legacy' ? state : state.locationProgress[plan.locationId];
function applyImport(plan) {
  stop(false);
  // Save the current place first: opening a destination saves the current quest into it, which
  // would otherwise replace the imported project's quest when importing into the same place.
  save();
  // The imported project is built completely before anything changes.
  const lab = { ...createLabState(), evidence: [...plan.evidence] };
  lab.evidence.push({
    at: new Date().toISOString(),
    type: 'import',
    file: plan.fileName,
    technician: plan.technician,
    exportedAt: plan.exportedAt,
    mission: plan.missionTitle,
    exportedResults: plan.results,
  });
  trimEvidence(lab);
  const imported = { devices: plan.devices, code: plan.code, lab, board: plan.board };
  // If anything still fails, the game goes back to exactly where it was rather than leaving a
  // quest half replaced by the import.
  const snapshot = structuredClone(state),
    before = { free, freePlace, activeFault, chosen };
  try {
    state.difficulty = plan.difficulty;
    $('difficultySelect').value = state.difficulty;
    const here = state.activeLocation === plan.locationId;
    // Imported work opens its destination even if it is still locked for this player.
    if (plan.locationId === 'legacy') {
      state.legacyMission = plan.missionIndex ?? state.legacyMission;
      state.legacyBoard = plan.board;
      if (here) [state.mission, state.board] = [state.legacyMission, plan.board];
      resumeLegacy();
    } else {
      const profile = (state.locationProgress[plan.locationId] ??= {
        projects: {},
        completed: {},
        mission: 0,
        board: plan.board,
        env: { ...baseEnv },
      });
      if (plan.missionIndex !== null) profile.mission = plan.missionIndex;
      profile.board = plan.board;
      if (here) [state.mission, state.board] = [profile.mission, plan.board];
      enterLocation(plan.locationId);
    }
    setFree(plan.slot === 'free', freeImportPlace(plan));
    const projects = locationProfile().projects,
      key = projectKey();
    keepBackup(projects, key);
    // Opening a work area takes up what was left there: that is what the import replaces.
    stop(false);
    chosen = null;
    onBench = benchKey();
    projects[key] = imported;
    state.board = plan.board;
    state.language = plan.language;
    currentPassed = false;
    testResults = [];
    leaveWork(false);
    renderMission();
    switchTab('code');
  } catch (e) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, snapshot);
    ({ activeFault, chosen } = before);
    setFree(before.free, before.freePlace);
    currentPassed = false;
    testResults = [];
    if (!state.travelScreen) showLocation();
    modal(
      'Project not imported',
      '<div class="guide"><p>' +
        esc('Something in this project could not be opened, so nothing was changed. ' + e.message) +
        '</p></div>',
    );
    return;
  }
  save();
  toast('Imported ' + plan.fileName + '. Run the tests to check it here.');
}
// Keeps the project in `key` (if it holds any work) as a timestamped backup, and only the newest
// few backups of that slot (each is a whole project).
function keepBackup(projects, key) {
  const existing = projects[key];
  if (existing && (existing.devices?.length || Object.keys(existing.code || {}).length)) {
    const stamp = key + '~backup-' + new Date().toISOString().slice(0, 19);
    // Two backups in the same second (a restore straight after an import) must not collide.
    let name = stamp;
    for (let i = 2; projects[name]; i++) name = stamp + '-' + i;
    projects[name] = existing;
  }
  for (const old of Object.keys(projects)
    .filter((k) => k.startsWith(key + '~backup-'))
    .sort()
    .slice(0, -IMPORT_BACKUPS))
    delete projects[old];
}
// Teacher dashboard: put a backup (made by an import or an earlier restore) back in its slot.
// The current work is backed up first, so a restore can itself be undone.
function restoreBackup(locationId, backupKey) {
  const profile = locationId === 'legacy' ? state : state.locationProgress[locationId],
    backup = profile?.projects?.[backupKey],
    key = String(backupKey).split('~backup-')[0];
  if (!backup || !String(backupKey).includes('~backup-')) return false;
  stop(false);
  delete profile.projects[backupKey];
  keepBackup(profile.projects, key);
  profile.projects[key] = backup;
  const lab = (backup.lab ??= createLabState());
  lab.evidence = [
    ...(Array.isArray(lab.evidence) ? lab.evidence : []),
    { at: new Date().toISOString(), type: 'restore', from: backupKey },
  ];
  trimEvidence(lab);
  // Where the replaced version was running, the restored one waits to be run.
  for (const left of Object.values(profile.standing || {}))
    if (String(left.key) === key) left.running = false;
  currentPassed = false;
  testResults = [];
  if (!state.travelScreen) renderMission();
  save();
  toast('Backup restored. The version it replaced is kept as a new backup.');
  return true;
}

$('exportBtn').onclick = exportProject;
function residentialResidents(engine = world3d) {
  return [...residentialLots, ...civicLots, ...recreationLots].map((b) => {
    const key = (b.recreation ? 'recreation:' : b.civic ? 'civic:' : 'residence:') + b.type;
    const actor = engine?.model.actors.find((a) => a.id === key);
    const area = nativeAreas().find((a) => a[3]?.communityType === b.type);
    const p = toWorld({ x: area[1], y: area[2] });
    return {
      key,
      name: b.resident,
      area: b.name,
      section: b.civic || b.recreation ? b.name : 'Neighbourhood home',
      x: actor?.x ?? p[0] + 1.7,
      z: actor?.z ?? p[2] + 0.3,
    };
  });
}
// A resident's reaction (character-reactions.js) to one of their quests, found by the name the
// quest gives them.
function residentReacts(name, trigger) {
  if (!world3d) return;
  const key = characterPositions().find((c) => c.name === name)?.key ?? name;
  world3d.reactTo(key, trigger);
}
function characterPositions(engine = world3d) {
  if (engine)
    return engine.model.actors
      .filter((a) => a.id !== 'player' && (!isHousehold(a.id) || a.present))
      .map((actor) => {
        const body = actor.parts.find((p) => p.local[1] === 0.8) || actor.parts[0];
        return {
          key: actor.id,
          name: actor.name || currentLocation()?.names[actor.id] || actor.id,
          area: actor.area,
          section: actor.section,
          x: engine.matrix ? body.pos[0] : actor.x,
          z: engine.matrix ? body.pos[2] : actor.z,
        };
      });
  return [
    ...residentialResidents(null),
    ...residentsForSections(
      currentLocation(),
      Object.fromEntries(areas.map(([area, x, y]) => [area, [x, y]])),
    ),
    ...[
      ['Maya', 70, 51],
      ['Alex', 49, 48],
      ['Sam', 35, 35],
    ].map(([key, x, y]) => {
      const p = toWorld({ x, y });
      return { key, name: currentLocation()?.names[key] || key, x: p[0], z: p[2] };
    }),
  ];
}
function renderSectionResidents() {
  $('sectionResidents').innerHTML = residentsForSections(
    currentLocation(),
    Object.fromEntries(areas.map(([area, x, y]) => [area, [x, y]])),
  )
    .concat(
      residentialResidents(),
      characterPositions().filter(
        (c) =>
          c.key.startsWith('worker:') ||
          c.key.startsWith('neighbour:') ||
          c.key.startsWith('openblock:') ||
          c.key.startsWith('landmark:') ||
          c.key.startsWith('civic-section:'),
      ),
    )
    .map((c) => {
      const point = fromWorld(c.x, c.z);
      return (
        '<button class="map-resident npc section-resident" data-section-npc="' +
        esc(c.key) +
        '" id="resident-' +
        esc(c.key) +
        '" style="left:' +
        point.x +
        '%;top:' +
        point.y +
        '%" aria-label="Talk to ' +
        esc(c.name) +
        ' about ' +
        esc(c.section) +
        '"><span aria-hidden="true">🧑</span><small>' +
        esc(c.name) +
        ' · ' +
        esc(c.section) +
        '</small></button>'
      );
    })
    .join('');
  document
    .querySelectorAll('[data-section-npc]')
    .forEach((b) => (b.onclick = () => openConversation(b.dataset.sectionNpc)));
}
function checkResidentGreetings() {
  checkVisits();
  const p = toWorld(state.player);
  const character = greetingTracker.approach(
    { x: p[0], z: p[2] },
    characterPositions().filter((c) => c.area && !isHousehold(c.key)),
    !state.travelScreen && !$('modal').open && view !== 'sky',
    world3d?.model.colliders || [],
  );
  if (character) {
    keys.clear();
    openConversation(character.key);
  }
}
// Household visits: Maya, Alex, Sam, Nina and Jordan do not wait about the house. Walking into a
// room or garden area with an unfinished request brings whoever asked for it to the technician,
// a step away, and the chat opens on that room's request; they leave when the technician walks on.
const VISIT_ENTER = 7,
  VISIT_LEAVE = 11;
let visit = null;
const areaDistance = (a) => Math.hypot(a[1] - state.player.x, a[2] - state.player.y);
// The household member a quest's resident name refers to (names differ at some destinations).
function householdKey(name) {
  const family = ['Maya', 'Alex', 'Sam'].find((k) => (currentLocation()?.names[k] || k) === name);
  return family || residentsForSections(currentLocation()).find((r) => r.name === name)?.key;
}
function roomRequest(area) {
  return visitRequest({
    quests: activeMissions(),
    done: (i) => !!currentCompletions()[missionKey(i)],
    urgent: new Set(currentNeeds().map((n) => n.index)),
    current: state.mission,
    area,
  });
}
// In the 3D world the visitor walks over (VISIT_SPEED metres a second) from a few metres away,
// along a clear line, starts the chat on arrival, and walks back out the same way afterwards.
const VISIT_SPEED = 1.3;
const visitor = () => visit && world3d?.model.actors.find((a) => a.id === visit.key);
function endVisit() {
  const actor = visitor();
  if (actor) Object.assign(actor, { present: false, walkTo: null });
  visit = null;
}
function leaveVisit() {
  const actor = visitor();
  if (!actor || !visit.entry) return endVisit();
  visit.phase = 'leaving';
  actor.walkTo = visit.entry;
  delete actor.talkPosition;
}
// Moves a walking visitor on by dt seconds; called every frame.
function updateVisit(dt) {
  const actor = visitor();
  if (
    !actor?.walkTo ||
    !stepToward(actor, actor.walkTo, VISIT_SPEED * settingsFor(actor.id).speed, dt)
  )
    return;
  actor.walkTo = null;
  if (visit.phase === 'leaving') return endVisit();
  visit.phase = 'here';
  actor.talkPosition = [actor.x, actor.z];
  if (!$('modal').open && !state.travelScreen) openConversation(visit.key, visit.area);
}
function checkVisits() {
  if (state.travelScreen || view === 'sky') return;
  if (visit && visit.phase !== 'leaving') {
    if (areaDistance(areas.find((a) => a[0] === visit.area)) > VISIT_LEAVE && !$('modal').open)
      leaveVisit();
    return;
  }
  if ($('modal').open) return;
  const room = areas
    .filter((a) => areaDistance(a) <= VISIT_ENTER)
    .sort((a, b) => areaDistance(a) - areaDistance(b))[0];
  const request = room && roomRequest(room[0]);
  const key = request && householdKey(request.mission.resident);
  if (!key) return;
  // Someone still walking out of the last room is simply gone once the next one is entered.
  if (visit) endVisit();
  visit = { key, area: room[0], phase: 'here' };
  const actor = world3d?.model.actors.find((a) => a.id === key);
  if (actor) {
    // A step from the technician towards the middle of the room, clear of walls and furniture.
    const dx = room[1] - state.player.x,
      dy = room[2] - state.player.y,
      d = Math.hypot(dx, dy);
    const spot = world3d.findFree(
      d > 1
        ? { x: state.player.x + (dx / d) * 4, y: state.player.y + (dy / d) * 4 }
        : { x: state.player.x + 4, y: state.player.y },
    );
    const [sx, , sz] = toWorld(spot);
    // With reduced motion the visitor is simply there; otherwise they walk over.
    visit.entry = state.reduced
      ? null
      : visitEntry({
          spot: [sx, sz],
          from: [toWorld(state.player)[0], toWorld(state.player)[2]],
          colliders: world3d.model.colliders,
        });
    if (visit.entry) {
      visit.phase = 'arriving';
      [actor.x, actor.z] = visit.entry;
      Object.assign(actor, { walkTo: [sx, sz], present: true });
      return;
    }
    Object.assign(actor, { x: sx, z: sz, talkPosition: [sx, sz], present: true });
  }
  openConversation(key, room[0]);
}
function openConversation(key, area) {
  const character = characterPositions().find((c) => c.key === key);
  const player = toWorld(state.player);
  greetingTracker.acknowledge({ x: player[0], z: player[2] }, characterPositions());
  const resident = character?.name || currentLocation()?.names[key] || key,
    quests = activeMissions();
  const done = (i) => currentCompletions()[missionKey(i)];
  activeConversation = createConversation({
    key,
    resident,
    quests,
    currentIndex: state.mission,
    completed: Object.fromEntries(quests.map((m, i) => [i, !!done(i)])),
    thanked: Object.fromEntries(quests.map((m, i) => [i, !!done(i)?.thanked])),
    // A resident opens with whatever the current conditions make urgent.
    urgent: Object.fromEntries(currentNeeds().map((n) => [n.index, n.reason.text])),
    // A visit is about the room the technician walked into.
    area: area ?? character?.area,
    looksAfter: area && area !== character?.area ? area : null,
    // Hand-written lines follow the person, whatever the city calls them.
    person: currentLocation()?.names?.[key] ? key : resident,
    location: currentLocation() ?? null,
  });
  activeConversation.section = character?.section;
  chatTurns = new Turns();
  // They react to the chat, or to the quests they are thanking the technician for.
  world3d?.reactTo(key, activeConversation.thanked.length ? 'thanks' : 'chat');
  // Thanks are said once; chats count towards each of this resident's quests in progress reports.
  for (const i of activeConversation.thanked) done(i).thanked = true;
  const chats = (locationProfile().chats ??= {});
  for (const r of activeConversation.requests)
    chats[missionKey(r.index)] = (chats[missionKey(r.index)] || 0) + 1;
  save();
  renderConversation();
}
const chatClock = () => performance.now() / 1000;
function sayNew(chat) {
  for (const message of chat.messages)
    if (!chatSaid.has(message)) {
      chatSaid.add(message);
      chatTurns.say(message.speaker === 'player' ? 'player' : 'npc', message.text, chatClock());
    }
}
function renderConversation() {
  const chat = activeConversation;
  if (!chat) return;
  sayNew(chat);
  const wasOpen = $('modal').open;
  $('modalTitle').textContent = 'A chat with ' + chat.resident;
  $('modalBody').innerHTML = conversationHTML(chat, state.name || 'You');
  if (!wasOpen) $('modal').showModal();
  const log = $('chatMessages');
  log.scrollTop = log.scrollHeight;
  const send = (text) => {
    const failedTests =
      !free && !activeFault && state.mission === chat.selectedIndex ? testResults : [];
    if (
      sendConversationMessage(chat, text, {
        failedTests,
        weatherMode: state.weatherMode,
      })
    ) {
      renderConversation();
      $('chatInput').focus();
    }
  };
  $('chatForm').onsubmit = (event) => {
    event.preventDefault();
    send($('chatInput').value);
  };
  document
    .querySelectorAll('[data-chat-question]')
    .forEach((b) => (b.onclick = () => send(b.dataset.chatQuestion)));
  document.querySelectorAll('[data-chat-request]').forEach(
    (b) =>
      (b.onclick = () => {
        chooseRequest(chat, Number(b.dataset.chatRequest));
        renderConversation();
      }),
  );
  if ($('startChatQuest'))
    $('startChatQuest').onclick = () => {
      const index = chat.selectedIndex;
      activeConversation = null;
      selectMission(index);
    };
}
document
  .querySelectorAll('[data-npc]')
  .forEach((n) => (n.onclick = () => openConversation(n.dataset.npc)));
document.body.classList.toggle('reduced-motion', state.reduced);
$('characterBtn').textContent = state.name[0].toUpperCase();
$('resident').style.left = '70%';
$('resident').style.top = '51%';
renderSectionResidents();
renderMission();
setLayout(state.layout);
setWorldShare(state.worldShare ?? WORLD_SHARE.default, false);
updatePlayer();
setMapView();
save();
function canEdit(role) {
  if (!labState().coopEnabled || labState().role === role) return true;
  toast('Local role mode: ' + role + ' owns this action. Switch roles in Advanced tools.');
  return false;
}
// A progress report for the teacher's class view: quests, attempts, hints, guide steps and code.
function downloadProgress(student, classCode) {
  student = String(student || '').trim();
  classCode = String(classCode || '').trim();
  if (!student) {
    toast('Type your name first, so your teacher knows whose report it is.');
    return false;
  }
  state.reportName = student;
  state.classCode = classCode;
  save();
  const report = buildProgressReport(state, { student, classCode });
  download(progressFileName(report), JSON.stringify(report, null, 2), 'application/json');
  toast('Progress report downloaded. Hand the file in to your teacher.');
  return report;
}
function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function pauseExecution() {
  if (!state.debugPaused) {
    labState().debugAttempts = (labState().debugAttempts || 0) + 1;
  }
  // Nothing to pause when the program could not start (run() explained why).
  if (!worker) run();
  if (!worker) return;
  state.debugPaused = true;
  labState().paused = true;
  save();
}
function resumeExecution() {
  state.debugPaused = false;
  labState().paused = false;
  if (speed === 0) speed = 1;
  if (!worker) run();
  save();
}
function stepExecution() {
  labState().debugSteps = (labState().debugSteps || 0) + 1;
  if (inFlight) {
    toast('Wait for the current controller tick to finish.');
    return;
  }
  if (!worker) {
    run();
    if (worker) pauseExecution();
    return;
  }
  state.debugPaused = true;
  labState().paused = true;
  inFlight = true;
  worker.postMessage({ type: 'debugStep', env: state.env, ms: 200 });
}
function refreshDebugView(line = null) {
  if ($('debugLocation'))
    $('debugLocation').textContent =
      'Controller ' +
      (simTime / 1000).toFixed(1) +
      ' s · ' +
      (line ? 'last executed line ' + line : 'paused at the tick boundary');
  if ($('debugVariables'))
    $('debugVariables').textContent = JSON.stringify(
      { variables: inspectionVariables, GPIO: outputs, inputs: lastInputs },
      null,
      2,
    );
}
$('advancedTools').onclick = () =>
  advancedMenu({
    state,
    lab: labState,
    recordEvidence,
    modal,
    save,
    missions: activeMissions(),
    completed: () => completedQuestCount(state),
    pause: pauseExecution,
    resume: resumeExecution,
    debugStep: stepExecution,
    refreshDebug: refreshDebugView,
    refresh: renderBench,
    download,
    restoreBackup,
    applyAssignment: (index, difficulty, scenario) => {
      setDifficulty(difficulty);
      selectMission(index);
      setScenario(scenario);
      labState().assignment = {
        mission: index,
        difficulty,
        scenario,
        assignedAt: new Date().toISOString(),
        mode: 'local demonstration',
      };
      save();
    },
  });
function labContext() {
  return {
    lab: labState(),
    labState,
    devices: project().devices,
    outputs,
    inputs: lastInputs,
    kinds: outputKinds,
    env: state.env,
    selected: selectedDevice,
    code: code(),
    board: state.board,
    fault: activeFault,
    switchTab,
    selectDevice,
    startFault: (id) => ownCodeFirst(0) && startFault(id),
    exitFault,
    startBugHunt: tryBugHunt,
    // The card shows only while a hunt applies (its quest passed with the student's own code).
    huntTitle: huntAvailable() ? huntTarget().mission.title : null,
    test: testSolution,
    save,
    modal,
    exportProject,
    importProject: chooseImportFile,
    reportName: state.reportName || (state.name !== 'Technician' ? state.name : ''),
    classCode: state.classCode || '',
    downloadProgress,
    repairSensor: (id) => {
      stop(false);
      const d = project().devices.find((d) => d.id === id);
      delete d.faultValue;
      markEdited();
      switchTab('circuit');
      toast('Simulated sensor replaced. Test the repaired circuit.');
    },
  };
}
function updateLabViews() {
  if (tab === 'circuit') updateCircuit(labContext());
  if (tab === 'resources') updateResourcesPanel(labContext());
}
// What a device reads or does just now, as it is said on its name and on its card.
function readingOf(d) {
  return d.output
    ? outputReading(d, deviceState(d, outputs, state.env, outputScales))
    : sensorReading(d, state.env, lastInputs[d.pin], envMeta[d.signal]);
}
// Close up to a device in the world ('controller' for the board), with its card beside it (cardFor,
// cardOpener).
function showDevice(id, { focus = false } = {}) {
  const d = project().devices.find((d) => d.id === id);
  if (!world3d?.inspect?.(id)) return false;
  if (!cardFor) cardOpener = document.activeElement?.id;
  cardFor = id;
  if (d) selectedDevice = id;
  $('deviceCardIcon').innerHTML = d ? deviceIcon(id) : icon('cpu');
  if (d) $('deviceCardName').textContent = d.name;
  $('deviceCardAbout').textContent = d
    ? d.desc
    : 'Runs your program. Every device is wired to one of its pins.';
  $('deviceCardCode').hidden = !d;
  $('deviceCard').hidden = false;
  controlBoxes = null;
  updateDeviceCard();
  // Chosen in the world: the world takes the room.
  if (focus) {
    giveRoom(true);
    $('deviceCardClose').focus?.({ preventScroll: true });
  }
  return true;
}
function hideDevice() {
  if (!cardFor) return;
  cardFor = null;
  const within = $('deviceCard').contains?.(document.activeElement);
  $('deviceCard').hidden = true;
  controlBoxes = null;
  world3d?.leaveDevice?.();
  if (strolled <= STROLL) giveRoom(false);
  if (within) ($(cardOpener) || $('worldCanvas'))?.focus?.({ preventScroll: true });
}
function updateDeviceCard() {
  if (!cardFor) return;
  const { devices } = project(),
    d = devices.find((d) => d.id === cardFor),
    states = wireStates(devices, state.board);
  if (!d) {
    if (cardFor !== 'controller' || !devices.length) return hideDevice();
    const right = states.filter((s) => s.ok).length;
    $('deviceCardName').textContent = state.board + ' controller';
    $('deviceCardReading').textContent = running ? 'Running' : 'Not running';
    $('deviceCardRaw').textContent = right + ' of ' + devices.length + ' wired correctly';
    if (setHTML($('deviceCardPins'), controllerRows(devices, states)))
      document
        .querySelectorAll('[data-card-device]')
        .forEach((b) => (b.onclick = () => showDevice(b.dataset.cardDevice, { focus: true })));
    return;
  }
  const reading = readingOf(d);
  $('deviceCardReading').textContent = reading.text;
  $('deviceCardRaw').textContent = reading.raw === undefined ? '' : reading.raw + ' on the pin';
  setHTML($('deviceCardPins'), wireRows(d, states[devices.indexOf(d)]));
}
$('deviceCardClose').onclick = hideDevice;
$('deviceCardWiring').onclick = () => switchTab('wiring');
$('deviceCardCode').onclick = () => selectDevice(cardFor);
function selectDevice(id) {
  selectedDevice = id;
  if (id !== cardFor) showDevice(id);
  switchTab('circuit');
  $('benchContent').scrollIntoView({
    behavior: state.reduced ? 'auto' : 'smooth',
    block: 'nearest',
  });
}
function startFault(id) {
  stop(false);
  activeFault = [
    ...faultCases,
    ...securityCases,
    ...dashboardQuests,
    ...teacherQuests().map(customChallenge),
  ].find((f) => f.id === id);
  if (!activeFault) return;
  const key = 'fault:' + id,
    profile = locationProfile();
  if (!profile.projects[key] && activeFault.track) {
    // Security repairs start from the unsafe program; dashboard quests from a blank starter.
    const devices = defaults(activeFault.ids, state.board),
      make = (lang) =>
        activeFault.source
          ? activeFault.source(lang, devices)
          : activeFault.starter
            ? activeFault.starter(lang, devices)
            : program(activeFault.mission, lang, devices);
    profile.projects[key] = {
      // Teacher quests are full quests: students install and wire the components themselves.
      devices: activeFault.track === 'custom' ? [] : devices,
      code: { cpp: make('cpp'), python: make('python') },
      board: state.board,
    };
  } else if (!profile.projects[key]) {
    const devices = defaults(missions[0].ids, state.board),
      source = {
        cpp: program(missions[0], 'cpp', devices, true),
        python: program(missions[0], 'python', devices, true),
      };
    if (id === 'ground') devices[1].ground = false;
    if (id === 'pin') devices[0].pin = devices[1].pin;
    if (id === 'sensor') devices[0].faultValue = 100;
    if (id === 'code')
      for (const lang of ['cpp', 'python'])
        source[lang] = source[lang].replace('light < 1800', 'light > 1800');
    profile.projects[key] = { devices, code: source, board: state.board };
  }
  currentPassed = false;
  testResults = [];
  renderMission();
  switchTab(
    activeFault.track === 'dashboard'
      ? 'dashboard'
      : activeFault.track === 'custom'
        ? 'code'
        : 'faults',
  );
  save();
}
function exitFault() {
  stop(false);
  activeFault = null;
  currentPassed = false;
  testResults = [];
  renderMission();
  switchTab('code');
}
function setClockSpeed(value) {
  speed = [0, 1, 4, 12, 60, 360].includes(value) ? value : 1;
  labState().paused = speed === 0;
  labState().dailyCycle = speed >= 60;
  if (speed >= 60) {
    setWeatherMode('practice');
    toast('Accelerated time uses a simulated daily practice scenario, not future live weather.');
  }
  $('clockSpeed').value = String(speed);
  updateClockLabel();
  save();
}
function updateClockLabel() {
  const lab = labState(),
    hours = (lab.startHour + lab.elapsedMs / 3600000) % 24;
  $('simClock').textContent =
    String(Math.floor(hours)).padStart(2, '0') +
    ':' +
    String(Math.floor((hours % 1) * 60)).padStart(2, '0') +
    ' simulated';
  $('weatherClockSource').textContent =
    state.weatherMode === 'live'
      ? 'Weather: current API conditions, held between updates.'
      : 'Weather: simulated ' +
        (lab.dailyCycle ? 'daily cycle · ' : 'practice · ') +
        (scenarios[lab.scenario]?.name || 'normal');
}
function setScenario(id) {
  if (!scenarios[id]) return;
  stop(false);
  setWeatherMode('practice');
  labState().scenario = id;
  const s = scenarios[id];
  state.env = {
    ...state.env,
    outdoorTemp: s.temp,
    temp: s.temp,
    rain: s.rain,
    humidity: s.humidity,
    wind: s.wind,
    cloud: s.cloud,
    soil: s.soil ?? state.env.soil,
    tank: s.tank ?? state.env.tank,
  };
  renderEnvironment();
  renderRegionalWeather();
  updateClockLabel();
  save();
}
function setDifficulty(value) {
  stop(false);
  activeFault = null;
  state.difficulty = value === 'advanced' ? 'advanced' : 'beginner';
  currentPassed = false;
  testResults = [];
  renderMission();
  save();
}
$('clockSpeed').value = String(speed);
$('difficultySelect').value = state.difficulty;
$('difficultySelect').onchange = () => setDifficulty($('difficultySelect').value);
$('scenarioSelect').innerHTML = scenarioOptions();
$('scenarioSelect').onchange = () => setScenario($('scenarioSelect').value);
function updateRoofToggle() {
  const shown = world3d?.communityView
    ? state.overviewRoofsVisible !== false
    : !!state.roofsVisible;
  $('roofToggle').setAttribute('aria-pressed', String(shown));
  $('roofToggle').title = shown ? 'Hide the roofs' : 'Show the roofs';
}
$('roofToggle').onclick = () => {
  if (world3d?.communityView) state.overviewRoofsVisible = state.overviewRoofsVisible === false;
  else state.roofsVisible = !state.roofsVisible;
  updateRoofToggle();
  save();
};
updateRoofToggle();
$('freeExploration').onclick = () => {
  state.freeExploration = !state.freeExploration;
  $('freeExploration').textContent = state.freeExploration
    ? 'Free exploration enabled · all destinations'
    : 'Free exploration · all destinations';
  travelController?.refresh();
  save();
};
// Worlds built in the World Builder (data/worlds.js): a button beside the destinations lists them,
// shown only when there are some.
function setupCustomWorlds() {
  const worlds = worldSummaries();
  if (!worlds.length || !$('resumeLegacy')) return;
  const button = document.createElement('button');
  button.className = 'outline';
  button.id = 'customWorlds';
  button.textContent = 'Custom worlds · ' + worlds.length;
  button.onclick = () =>
    modal(
      'Custom worlds',
      '<p>Worlds built in the IoT Quest World Builder. Each opens on its own page, with its own ' +
        'devices to program; progress there is kept for each world.</p><div class="custom-worlds">' +
        worlds
          .map(
            (w) =>
              '<a class="quest-option" href="' +
              esc(worldUrl(w.id)) +
              '"><span>' +
              icon('globe') +
              '</span><div><strong>' +
              esc(w.name) +
              '</strong><small>' +
              w.objects +
              ' objects · ' +
              w.sensors +
              ' sensors · ' +
              w.outputs +
              ' outputs</small></div></a>',
          )
          .join('') +
        '</div>',
    );
  $('resumeLegacy').after(button);
}
setupCustomWorlds();
function applyLocalWeather(weather) {
  if (weather.locationId !== state.activeLocation) return;
  state.weatherByLocation[weather.locationId] = weather;
  renderRegionalWeather();
  save();
}
function renderRegionalWeather() {
  const location = currentLocation();
  $('regionalWeather').hidden = !location;
  if (!location) return;
  $('weatherModeSelect').value = state.weatherMode;
  $('weatherRetry').hidden = state.weatherMode !== 'live';
  $('weatherRetry').disabled = weatherLoading;
  $('weatherRetry').textContent = weatherLoading
    ? 'Connecting…'
    : state.weatherByLocation[location.id]?.status === 'live'
      ? 'Refresh live weather'
      : 'Retry live weather';
  $('regionalWeatherDetails').innerHTML =
    weatherHTML(state.weatherByLocation[location.id], location, state.weatherMode, state.env) +
    '<div class="weather-readings-note">' +
    (state.weatherMode === 'live' && state.weatherByLocation[location.id]?.status === 'live'
      ? 'API outdoor climate above.'
      : 'Simulated outdoor climate above.') +
    '<br>Simulated: indoor ' +
    state.env.temp.toFixed(1) +
    '°C · soil ' +
    Math.round(state.env.soil) +
    '% · tank ' +
    Math.round(state.env.tank) +
    '%.</div>';
}
$('weatherRetry').onclick = () => refreshWeather(true);
async function refreshWeather(refresh = false) {
  const location = currentLocation(),
    revision = ++weatherRevision;
  if (!location || state.weatherMode !== 'live') return;
  weatherLoading = true;
  renderRegionalWeather();
  const weather = await weatherService.get(location, { refresh });
  if (revision === weatherRevision && state.activeLocation === location.id) {
    weatherLoading = false;
    applyLocalWeather(weather);
  }
}
function setWeatherMode(mode) {
  state.weatherMode = mode === 'live' ? 'live' : 'practice';
  weatherRevision++;
  weatherLoading = false;
  if (mode === 'practice') {
    const p = currentLocation()?.practice || {};
    state.env = { ...state.env, ...p, isDay: true, precipitation: 0, weatherCode: null };
  } else refreshWeather();
  renderEnvironment();
  renderRegionalWeather();
  save();
}
function returnToGlobe() {
  save();
  stop(false);
  state.travelScreen = true;
  world3d?.releaseGraphics();
  travelController?.restoreGraphics();
  $('travelScreen').hidden = false;
  $('adventureScreen').hidden = true;
  keys.clear();
  travelController?.refresh();
  save();
}
function showLocation() {
  greetingTracker.reset();
  travelController?.releaseGraphics();
  world3d?.restoreGraphics();
  state.travelScreen = false;
  $('travelScreen').hidden = true;
  $('adventureScreen').hidden = false;
  const location = currentLocation();
  endVisit();
  // Another town, with other work standing in it.
  placed = [];
  townWorker?.terminate();
  townWorker = null;
  onBench = null;
  world3d?.setRegion(state.activeLocation);
  buildOwnSpots();
  setCommunityDensity();
  for (let i = 0; i < areas.length; i++) {
    const base = baseAreas[i],
      override = world3d?.model.areaOverrides?.[base[0]] || location?.areaOverrides?.[base[0]];
    areas[i] = [base[0], ...(override || base.slice(1))];
  }
  $('regionHeading').textContent = location ? location.title : 'Willowbrook home';
  $('regionSubtitle').textContent = location
    ? location.city + ', ' + location.country + ' · ' + location.architecture
    : 'The original home, with your saved progress';
  for (const [id, key] of [
    ['resident', 'Maya'],
    ['alexNpc', 'Alex'],
    ['samNpc', 'Sam'],
  ]) {
    const name = location?.names[key] || key;
    $(id).querySelector('small').textContent = name;
    $(id).setAttribute('aria-label', 'Talk to ' + name);
  }
  renderSectionResidents();
  state.player = world3d?.findFree({ x: 48, y: 77 }) ?? { x: 48, y: 77 };
  changeView('world');
  arriveBesideTechnician();
  renderMission();
  renderRegionalWeather();
  updatePlayer();
  save();
}
async function enterLocation(id, weather = null, { anyway = false } = {}) {
  const location = locationById(id);
  if (!location) return;
  if (!anyway && !isLocationUnlocked(state, location)) {
    toast(
      'Complete ' +
        location.unlockAfter +
        ' quests to unlock this destination, or choose Free exploration.',
    );
    return;
  }
  stop(false);
  putBackChosen();
  save();
  weatherRevision++;
  weatherLoading = false;
  setFree(false);
  activeFault = null;
  sensorOverrides = {};
  state.activeLocation = id;
  const profile = locationProfile();
  state.mission = profile.mission || 0;
  state.board = profile.board || 'ESP32';
  state.env = { ...baseEnv, ...location.practice, ...profile.env, temp: profile.env?.temp ?? 24 };
  currentPassed = false;
  testResults = [];
  if (state.weatherMode === 'live' && labState().elapsedMs === 0) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: location.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    labState().startHour =
      Number(parts.find((p) => p.type === 'hour').value) +
      Number(parts.find((p) => p.type === 'minute').value) / 60;
  }
  showLocation();
  if (weather) {
    applyLocalWeather(weather);
    if (weather.status !== 'live' && state.weatherMode === 'live') await refreshWeather();
  } else await refreshWeather();
}
function resumeLegacy() {
  stop(false);
  putBackChosen();
  save();
  setFree(false);
  activeFault = null;
  state.activeLocation = 'legacy';
  state.mission = state.legacyMission || 0;
  state.board = state.legacyBoard || 'ESP32';
  state.env = { ...baseEnv, ...state.legacyEnv };
  currentPassed = false;
  testResults = [];
  showLocation();
}
$('backToGlobe').onclick = returnToGlobe;
$('resumeLegacy').onclick = resumeLegacy;
$('weatherModeSelect').onchange = () => setWeatherMode($('weatherModeSelect').value);
setInterval(() => {
  if (state.travelScreen) return;
  if (running) tick();
  else advanceWorld();
  tickTown();
  showWork();
  updateClockLabel();
}, TICK_MS);
setInterval(() => {
  if (state.travelScreen) travelController?.refreshWeather();
  else {
    renderRegionalWeather();
    if (state.weatherMode === 'live') refreshWeather();
  }
}, 60000);
if (typeof fetch === 'function' && typeof $('globeCanvas')?.getContext === 'function')
  setupTravel({
    getState: () => state,
    onEnter: enterLocation,
    onLegacy: resumeLegacy,
    onWeather: applyLocalWeather,
    onMode: setWeatherMode,
    onSave: save,
    modal,
    missions,
    weatherService,
  }).then((controller) => {
    travelController = controller;
  });
renderRegionalWeather();
// How near someone is, in metres, for their name to show while the technician walks about.
const NAMED_WITHIN = 14;
// And how near a place is for its mark to show: further off, only the quest's does.
const MARKED_WITHIN = 40;
function projectWorldLabels(engine) {
  // Any other view ends the close-up.
  if (cardFor && !engine.inspecting) hideDevice();
  showQuestWay(engine);
  if (view !== 'sky' && !$('modal').open) {
    const near = talkTarget(engine),
      place = nearestArea();
    const atPlace = place.distance <= INSTALL_RADIUS,
      // Out in the town: a work area to start at, or open ground to make one on.
      work =
        near || view !== 'world' || !engine.follow
          ? ''
          : atPlace && place.area[3]?.site
            ? 'Work at ' + place.area[0]
            : place.distance > REACH && roomHere()
              ? 'Set up devices here'
              : '';
    const tip = near
      ? 'Press E to talk to ' + near.name
      : (view === 'detail' || atPlace) && !work
        ? 'Press E to install devices here'
        : view === 'landscape'
          ? landscapeTip()
          : 'Drag to orbit · scroll to zoom';
    // Runs every frame: only touch the DOM when the tip actually changes.
    if ($('worldTip').textContent !== tip) $('worldTip').textContent = tip;
    if (workOffered !== work) {
      workOffered = work;
      $('worldWorkName').textContent = work;
      $('worldWork').hidden = !work;
    }
    // At an install point E installs, so offer talking to the resident standing there as well.
    const resident = near ? null : nearbyResident(engine),
      talkLabel = resident ? 'Talk to ' + resident.name + ' (T)' : '';
    if ($('worldTalk').textContent !== talkLabel) {
      $('worldTalk').textContent = talkLabel;
      $('worldTalk').hidden = !resident;
    }
  }
  const sky = engine.model.sky;
  if (sky?.ephemeris) {
    const e = sky.ephemeris,
      key = e.date + ':' + sky.visibleStars + ':' + state.skyMode + ':' + state.activeLocation;
    if ($('skyDetails').dataset.signature !== key) {
      $('skyDetails').dataset.signature = key;
      const location = currentLocation() || DEFAULT_OBSERVER;
      const time = new Intl.DateTimeFormat('en-GB', {
        timeZone: location.timezone,
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(e.date));
      $('skyDetails').textContent =
        time +
        ' · ' +
        location.timezone +
        '\n' +
        e.moon.phase +
        ' · ' +
        Math.round(e.moon.illumination * 100) +
        '% illuminated\nMoon: ' +
        (e.moon.altitude > 0
          ? Math.round(e.moon.altitude) +
            '° above horizon · azimuth ' +
            Math.round(e.moon.azimuth) +
            '°'
          : 'below the horizon') +
        '\n' +
        sky.visibleStars +
        ' bright catalogue stars visible. North 0° · east 90°.';
    }
  }
  // Labels are collected first, then declutterLabels decides which name tags fit on screen.
  const labels = [];
  const place = (el, p, priority, { maxDisplacement, nudge, keepInView, quiet } = {}) => {
    if (!el) return;
    const v = engine.project(p);
    // Close up to a device only that one is named.
    if (engine.inspecting && el.id !== 'world-target-' + engine.inspecting) v.visible = false;
    // Ahead but out of the picture: named at the edge nearest to it, so it can still be chosen.
    if (keepInView && v.ahead) {
      v.visible = true;
      const half = el.offsetWidth / 2 + 8;
      v.x = Math.max(half, Math.min(engine.width - half, v.x));
      v.y = Math.max(el.offsetHeight + 8, Math.min(engine.height - 8, v.y));
    }
    el.style.left = v.x + 'px';
    el.style.top = v.y + 'px';
    if (priority === undefined) el.style.visibility = v.visible ? 'visible' : 'hidden';
    else
      labels.push({
        el,
        x: v.x,
        y: v.y,
        visible: v.visible,
        priority,
        maxDisplacement: maxDisplacement ?? (priority === 3 ? 64 : undefined),
        movable: el.id === 'player' && !!engine.indoorArea,
        nudge,
        quiet,
        // Community building (and crossing) buttons stay reachable by keyboard even when there
        // is no room to show them.
        essential: !!el.classList?.contains('community-building-target'),
      });
  };
  const [walkerX, , walkerZ] = toWorld(state.player),
    // At a work area the picture is for what stands there, so the other places are only dots.
    atSite = view === 'detail' && !!focusArea?.[3]?.site;
  for (const el of document.querySelectorAll('[data-area]')) {
    const a = allAreas().find((a) => a[0] === el.dataset.area);
    const p = toWorld({ x: a[1], y: a[2] });
    const far =
      view === 'world' &&
      !engine.communityView &&
      a[0] !== mission().area &&
      Math.hypot(p[0] - walkerX, p[2] - walkerZ) > MARKED_WITHIN;
    p[1] = 1.65 + (engine.model.floorHeight?.(p[0], p[2]) || 0);
    // Civic sections have their own buttons inside the building. In the overview, home rooms
    // stay at low priority so label decluttering, not a hard hide, keeps the town readable.
    if (
      far ||
      a[3]?.civicSection ||
      (engine.communityView && a[3]?.communityType && !a[3].site) ||
      (atSite && a[0] === focusArea[0]) ||
      a[3]?.landmark
    )
      el.style.visibility = 'hidden';
    else
      // Close up every room is named; from further off, the quest's and the one pointed at.
      place(
        el,
        p,
        !engine.communityView ? 0 : a[0] === mission().area ? 1.2 : a[3]?.site ? 2.5 : 2,
        {
          maxDisplacement: engine.communityView ? 48 : undefined,
          nudge: engine.communityView ? undefined : 40,
          quiet:
            (atSite || ['world', 'landscape'].includes(view)) && a[0] !== mission().area
              ? 'pointed'
              : false,
        },
      );
  }
  const targets = [...(world3d?.deviceObjects || [])];
  if (world3d?.wiring)
    targets.push({
      device: { id: 'controller', name: state.board },
      focus: world3d.wiring.focus,
      above: 0.36,
    });
  const named = targets.map((r) => r.device.id + ':' + r.device.name).join(',');
  if ($('deviceWorldTargets').dataset.signature !== named) {
    $('deviceWorldTargets').dataset.signature = named;
    $('deviceWorldTargets').innerHTML = targets
      .map(
        (r) =>
          '<button class="world-device-target" data-world-device="' +
          esc(r.device.id) +
          '" id="world-target-' +
          esc(r.device.id) +
          '">' +
          esc(r.device.name) +
          '<b></b></button>',
      )
      .join('');
    document
      .querySelectorAll('[data-world-device]')
      .forEach((b) => (b.onclick = () => showDevice(b.dataset.worldDevice, { focus: true })));
  }
  // Device labels go last: several devices at one installation point fan out instead of piling up.
  for (const r of targets) {
    const el = $('world-target-' + r.device.id),
      says = ' ' + (r.device.id === 'controller' ? '' : readingOf(r.device).text),
      reading = el?.lastElementChild;
    if (reading && reading.textContent !== says) reading.textContent = says;
    place(el, [r.focus[0], r.focus[1] + (r.above ?? 0.2), r.focus[2]], 4);
  }
  const p = toWorld(state.player);
  p[1] = 1.95 + (engine.model.floorHeight?.(p[0], p[2]) || 0);
  place($('player'), p, 1);
  for (const actor of engine.model.actors) {
    if (actor.id === 'player') continue;
    const residentEl = $(
      actor.area
        ? 'resident-' + actor.id
        : actor.id === 'Maya'
          ? 'resident'
          : actor.id === 'Alex'
            ? 'alexNpc'
            : 'samNpc',
    );
    // The overview identifies buildings. People get names in the closer building views, and a
    // household member only while visiting the technician.
    if (
      engine.communityView ||
      (actor.id === 'landmark:keeper' && !engine.atLandmark) ||
      (isHousehold(actor.id) && !actor.present && activeConversation?.key !== actor.id)
    ) {
      if (residentEl) residentEl.style.visibility = 'hidden';
      continue;
    }
    const part = actor.parts.find((p) => p.shape === 'sphere' && p.local[1] === 1.27);
    // Out walking, only the people near the technician are named.
    if (
      actor.area &&
      engine.follow &&
      !engine.indoorArea &&
      Math.hypot(part.pos[0] - p[0], part.pos[2] - p[2]) > NAMED_WITHIN
    ) {
      if (residentEl) residentEl.style.visibility = 'hidden';
      continue;
    }
    place(
      $(
        actor.area
          ? 'resident-' + actor.id
          : actor.id === 'Maya'
            ? 'resident'
            : actor.id === 'Alex'
              ? 'alexNpc'
              : 'samNpc',
      ),
      [part.pos[0], part.pos[1] + 0.58, part.pos[2]],
      actor.area ? 3 : 2,
    );
  }
  const sectionTargets = $('civicSectionTargets');
  const selectedArea = nativeAreas().find((a) => a[0] === engine.indoorArea);
  const parent = selectedArea?.[3]?.parentType || selectedArea?.[3]?.communityType;
  const visibleSections = (engine.model.community.sections || []).filter(
    (s) => s.parentType === parent,
  );
  sectionTargets.hidden = engine.communityView || !visibleSections.length;
  const sectionSignature = visibleSections.map((s) => s.type).join(',');
  if (sectionTargets.dataset.signature !== sectionSignature) {
    sectionTargets.dataset.signature = sectionSignature;
    sectionTargets.innerHTML = visibleSections
      .map(
        (s) =>
          `<button class="world-device-target community-building-target" data-civic-section="${esc(s.type)}">${esc(s.name)}</button>`,
      )
      .join('');
    sectionTargets.querySelectorAll('[data-civic-section]').forEach((button) => {
      button.onclick = () =>
        enterArea(visibleSections.find((s) => s.type === button.dataset.civicSection).name);
    });
  }
  if (!sectionTargets.hidden)
    for (const section of visibleSections) {
      const area = nativeAreas().find((a) => a[0] === section.name);
      place(
        sectionTargets.querySelector(`[data-civic-section="${section.type}"]`),
        toWorld({ x: area[1], y: area[2] }).map((v, i) => (i === 1 ? 2 : v)),
        1.5,
      );
    }
  const communityTargets = $('communityWorldTargets');
  // The landmark is named in the town's overview, and alone in the view out to it.
  const { landmark } = engine.model;
  communityTargets.hidden = !(engine.communityView || engine.landscapeView);
  if (!communityTargets.hidden) {
    const sim = engine.model.community.sim;
    if (communityTargets.communitySimulation !== sim) {
      communityTargets.communitySimulation = sim;
      communityTargets.dataset.region = state.activeLocation;
      communityTargets.innerHTML =
        [...sim.map.buildings, ...(landmark ? [landmark] : [])]
          .map(
            (b) =>
              `<button class="world-device-target community-building-target" data-community-building="${esc(b.type)}" title="${esc(b.name)}">${esc(b.type === 'park' || b.type === 'playground2' ? b.district : b.name)}</button>`,
          )
          .join('') +
        '<button class="world-device-target community-building-target" data-community-crossing>Request pedestrian crossing</button><span class="world-device-target" data-community-signal></span>';
      communityTargets.querySelector('[data-community-crossing]').onclick = () => {
        sim.signals.requested = true;
      };
      communityTargets.querySelectorAll('[data-community-building]').forEach((button) => {
        button.onclick = () => {
          const type = button.dataset.communityBuilding;
          if (type === 'home') {
            engine.returnToProperty();
            enterArea('Living room');
            return;
          }
          enterArea(
            communityAreaNames[type] ||
              nativeAreas().find((a) => a[3]?.communityType === type)?.[0],
          );
        };
      });
    }
    if (landmark)
      place(
        communityTargets.querySelector('[data-community-building="landmark"]'),
        landmark.sign,
        1.4,
        { keepInView: true },
      );
  }
  if (engine.landscapeView)
    for (const button of communityTargets.children)
      if (button.dataset.communityBuilding !== 'landmark') button.style.visibility = 'hidden';
  if (engine.communityView) {
    const sim = engine.model.community.sim;
    const signal = communityTargets.querySelector('[data-community-signal]');
    signal.textContent = `${SIGNAL_NAMES[sim.signals.phase]} · ${Math.ceil(sim.signals.remaining)} s`;
    place(signal, [engine.model.community.origin.x, 4, engine.model.community.origin.z], 6);
    place(
      communityTargets.querySelector('[data-community-crossing]'),
      [engine.model.community.origin.x, 1, engine.model.community.origin.z + 8],
      5,
      { quiet: true },
    );
    const questBuilding = nativeAreas().find((a) => a[0] === mission().area)?.[3]?.communityType;
    communityTargets.querySelectorAll('[data-community-building]').forEach((button) => {
      const b = sim.map.buildings.find((b) => b.type === button.dataset.communityBuilding);
      if (!b) return;
      // Placed before resident tags (2) so the buttons get first choice of the free space.
      place(
        button,
        [
          engine.model.community.origin.x + b.x,
          b.residential ? 1 : b.type === 'factory' ? 8 : 5,
          engine.model.community.origin.z + b.z + (b.residential ? b.d / 2 + 3 : 0),
        ],
        1.5,
        { maxDisplacement: b.residential ? 96 : undefined, quiet: b.type !== questBuilding },
      );
    });
  }
  const { rect, blocked } = worldControlBoxes(engine);
  nameNearLabels(labels, {
    from: labels.find((l) => l.el === $('player')),
    pointer: worldPointer,
  });
  declutterLabels(labels, {
    bounds: rect ? { left: 4, top: 4, right: engine.width - 4, bottom: engine.height - 4 } : null,
    blocked,
  });
}
// Where the camera controls cover the 3D view. Measuring forces a page layout, so this runs only
// when the view's size, the layout or the view mode changes, not on every frame.
let controlBoxes = null;
const SIGNAL_NAMES = {
  EW: 'East–west goes',
  NS: 'North–south goes',
  AMBER: 'Amber',
  RED: 'All red',
  WALK: 'Walk',
  CLEAR: 'Crossing clears',
};
// Where the pointer is over the world, for naming the place under it.
let worldPointer = null;
$('world').addEventListener?.('pointermove', (e) => {
  const box = $('world').getBoundingClientRect();
  worldPointer = { x: e.clientX - box.left, y: e.clientY - box.top };
});
$('world').addEventListener?.('pointerleave', () => (worldPointer = null));
function worldControlBoxes(engine) {
  const key = [engine.width, engine.height, state.layout, view, questWayShape, workOffered].join();
  if (controlBoxes?.key === key) return controlBoxes;
  const rect = engine.canvas?.getBoundingClientRect?.();
  const blocked = rect
    ? [
        '.camera-bar',
        '.quest-locator',
        '.quest-way',
        '.world-work',
        '.device-card',
        '.return-btn',
        '.map-tools',
        '.map-location',
        '.minimap',
        '.dpad',
      ]
        .map((selector) => $('world').querySelector(selector)?.getBoundingClientRect())
        .filter((r) => r?.width && r?.height)
        .map((r) => ({
          left: r.left - rect.left,
          right: r.right - rect.left,
          top: r.top - rect.top,
          bottom: r.bottom - rect.top,
        }))
    : [];
  return (controlBoxes = { key, rect, blocked });
}
// While a destination is being chosen, what the technician is drawn from is downloaded, so they are
// there as the town opens. It waits for the globe, which matters more just then.
function fetchPeopleAhead() {
  if (navigator.connection?.saveData) return;
  const { model } = technicianLook(state.appearance);
  setTimeout(() => {
    for (const file of ['animations', model + '-low'])
      fetch(`./models/people/${file}.glbz`, { priority: 'low' }).then(
        (answer) => answer.arrayBuffer().catch(() => {}),
        () => {},
      );
  }, 1500);
}
// The 3D world. createRenderer, when given, picks the renderer (see world-renderer-three.js).
function startWorld(createRenderer) {
  if (typeof $('worldCanvas')?.getContext !== 'function') return;
  try {
    world3d = new World3D($('worldCanvas'), {
      createRenderer,
      getState: () => ({
        devices: project().devices,
        env: state.env,
        outputs,
        outputScales,
        player: state.player,
        color: state.color,
        appearance: state.appearance,
        reduced: state.reduced,
        speed,
        areas: allAreas(),
        running,
        board: state.board,
        placed,
        placeProgress,
        communityMission: isNativeCommunityProject(),
        locationId: state.activeLocation,
        visible: !state.travelScreen,
        upgrades: labState().upgrades,
        batteryWh: labState().resources.batteryWh,
        roofsVisible: world3d?.communityView
          ? state.overviewRoofsVisible !== false
          : state.roofsVisible,
        simClockMs: labState().elapsedMs,
        weatherMode: state.weatherMode,
        skyMode: state.skyMode || 'live',
        skyDate: state.skyDate,
        skyStartHour: labState().startHour,
        talkingNpc: $('modal').open ? activeConversation?.key : null,
        speaking: chatTurns.speaking(chatClock()),
        paused: labState().paused,
        routine: state.routinesEnabled
          ? residentRoutine(labState().elapsedMs, labState().startHour)
          : null,
      }),
      onFrame: projectWorldLabels,
      onBuildingSelect: selectCommunityBuilding,
      onError: (message) => {
        if (state.travelScreen && message.includes('connection was lost')) return;
        $('graphicsMessage').textContent = message;
        $('graphicsMessage').hidden = false;
      },
      onRecover: () => {
        $('graphicsMessage').hidden = true;
      },
    });
    // On the destination screen only the travel globe draws; the world waits with its context.
    if (state.travelScreen) {
      world3d.releaseGraphics();
      if (createRenderer) fetchPeopleAhead();
    }
    $('world').classList.add('is-3d');
    buildOwnSpots();
    syncTown();
    renderAreas();
    renderSectionResidents();
    state.player = world3d.findFree(state.player);
    setMapView();
    // The player may already be in a town by the time the world is ready to draw.
    if (!state.travelScreen) arriveBesideTechnician();
    updatePlayer();
  } catch (e) {
    $('graphicsMessage').textContent = e.message;
    $('graphicsMessage').hidden = false;
  }
  if (PLAY) startEditorPlay();
}
// Takes an editor play-test to what was being edited: the city, a quest, a spot or a person.
let editorPlayStarted = false;
async function startEditorPlay() {
  if (editorPlayStarted) return;
  editorPlayStarted = true;
  const target = PLAY;
  save();
  // From the beginning: the globe, as a new player sees it.
  if (Object.values(target).every((v) => v === null || v === false)) return;
  if (target.city && target.city !== 'legacy')
    await enterLocation(target.city, null, { anyway: true });
  else resumeLegacy();
  if (target.quest !== null) selectMission(target.quest);
  let at = target.at;
  const town = world3d?.model.community?.origin;
  if (!at && target.place === 'town' && town) at = [town.x, town.z + 12];
  const person = target.person ? findPerson(characterPositions(), target) : null;
  if (person) at = besidePerson(person, at || toWorld(state.player));
  if (at) {
    const spot = fromWorld(at[0], at[1]);
    state.player = world3d?.findFree(spot) ?? spot;
    updatePlayer();
    // The camera follows the technician from there.
    if (world3d && !world3d.follow) $('followCamera').click();
    world3d?.snapCamera?.();
  }
  if (person && target.chat) openConversation(person.key);
  // Maya, Alex and Sam talk even while out of sight, as they do when they call the technician over.
  else if (!person && target.chat && ['Maya', 'Alex', 'Sam'].includes(target.person))
    openConversation(target.person);
  else if (target.person && !person)
    toast(`${target.name || target.person} is not out right now, so the play-test starts here.`);
}
// The world is drawn with three.js, which adds the rigged, animated people; the world starts
// once three.js has loaded. ?renderer=webgl uses the game's own WebGL renderer instead (the
// browser tests set IOTQUEST_RENDERER to the same effect). three.js needs WebGL 2, so the game
// also falls back to its own renderer when three.js cannot load or start.
if (
  !/[?&]renderer=webgl(&|$)/.test(globalThis.location?.search || '') &&
  globalThis.IOTQUEST_RENDERER !== 'webgl'
)
  import('./world/world-renderer-detailed.js').then(
    ({ DetailedWorldRenderer }) =>
      startWorld((canvas) => {
        try {
          return new DetailedWorldRenderer(canvas, { detailed: state.detailedGraphics !== false });
        } catch (e) {
          console.warn('three.js renderer unavailable, using WebGL:', e.message);
          return null;
        }
      }),
    (e) => {
      console.warn('three.js renderer did not load, using WebGL:', e.message);
      startWorld();
    },
  );
else startWorld();
// Structured, local WebMCP tools for the game’s primary learning journey.
if (navigator.modelContext?.registerTool) {
  navigator.modelContext.registerTool({
    name: 'iot_quest_read_state',
    description: 'Read current mission, controller, wiring, student code and simulated conditions.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            mission: mission(),
            board: state.board,
            language: state.language,
            devices: project().devices,
            code: code(),
            environment: state.env,
            outputs,
            tests: testResults,
          }),
        },
      ],
    }),
  });
  navigator.modelContext.registerTool({
    name: 'iot_quest_test_solution',
    description:
      'Run all deterministic tests for the active student mission; reports each scenario.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      testSolution();
      return {
        content: [
          { type: 'text', text: JSON.stringify({ passed: currentPassed, results: testResults }) },
        ],
      };
    },
  });
}

// A click in the overview follows the same rule as the area markers (keepCurrentProject).
function selectCommunityBuilding(type) {
  enterArea(
    type === 'home'
      ? 'Living room'
      : communityAreaNames[type] || nativeAreas().find((a) => a[3]?.communityType === type)?.[0],
    {
      keepProject: keepCurrentProject(),
    },
  );
}
function openWorldCommunityProgramming() {
  enterArea(world3d?.indoorArea || 'Factory floor');
}
$('exploreCommunity').onclick = () => {
  if (!world3d) {
    openWorldCommunityProgramming();
    return;
  }
  changeView('world');
  world3d.snapCamera();
};
$('communityProgram').onclick = openWorldCommunityProgramming;

function setCommunityDensity() {
  const settings = locationProfile().community || {};
  $('trafficDensity').value = String(settings.trafficDensity ?? 12);
  $('pedestrianDensity').value = String(settings.pedestrianDensity ?? 10);
  if (world3d?.model.community) {
    world3d.model.community.sim.density = Number($('trafficDensity').value);
    world3d.model.community.sim.pedestrianDensity = Number($('pedestrianDensity').value);
  }
}
for (const [id, key, field] of [
  ['trafficDensity', 'trafficDensity', 'density'],
  ['pedestrianDensity', 'pedestrianDensity', 'pedestrianDensity'],
])
  $(id).oninput = () => {
    const value = Number($(id).value);
    (locationProfile().community ||= {})[key] = value;
    if (world3d?.model.community) world3d.model.community.sim[field] = value;
    save();
  };
setCommunityDensity();

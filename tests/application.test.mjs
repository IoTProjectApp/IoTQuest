import { recreationLots } from '../public/world/community-recreation.js';
import { neighbourProfiles, migrateNeighbourAreas } from '../public/people/neighbour-profiles.js';
import { civicLots } from '../public/world/community-civic.js';
import { residentialLots } from '../public/world/community-residences.js';
import { communityStations, COMMUNITY_ORIGIN } from '../public/world/community-world.js';
import { boundaryScenarios } from '../public/quests/quest-boundaries.js';
import { World3D } from '../public/world/world3d.js';
import { homeVariant } from '../public/world/home-variants.js';
import { collides } from '../public/world/world-math.js';
import {
  createConversation,
  selectedRequest,
  chooseRequest,
  sendConversationMessage,
  conversationQuestions,
  nearestCharacter,
} from '../public/people/conversations.js';
import {
  residentsForSections,
  createGreetingTracker,
  isHousehold,
} from '../public/people/section-residents.js';
import { HOME_AREAS } from '../public/world/home-areas.js';
import { toWorld, fromWorld, deviceState } from '../public/world/world-math.js';
import { bridgeX, COURT, LANDMARK_AREA, landmarkPlace } from '../public/world/landmark-places.js';
import { visitRequest, visitEntry, stepToward } from '../public/people/household-visits.js';
import { ADC_SIGNALS, ADC_SCALE, outputLevel } from '../public/sim/signals.js';
import { checkPredictions } from '../public/quests/weather-quests.js';
import { neededNow, situationReason } from '../public/quests/situation.js';
import { conversationHTML } from '../public/ui/conversation-view.js';
import { Turns } from '../public/people/liveliness.js';
import { readPlayTarget, findPerson, besidePerson } from '../public/game/editor-play.js';
import { WORLDS, worldSummaries, worldUrl } from '../public/game/custom-worlds.js';
import { predictionHTML } from '../public/ui/prediction-view.js';
import { declutterLabels, nameNearLabels } from '../public/world/world-labels.js';
import { icon, deviceIcon, badgeIcon } from '../public/ui/icons.js';
import { attachAssist } from '../public/sim/editor-assist.js';
import { simulateDay, dayLogQuestions, dayLogCSV } from '../public/sim/day-log.js';
import { dayLogHTML } from '../public/ui/day-log-view.js';
import { securityCases, dashboardQuests } from '../public/quests/challenges.js';
import { dashboardHTML, dashboardLiveHTML } from '../public/ui/dashboard-view.js';
import {
  parseQuestFile,
  loadCustomQuests,
  customChallenge,
  QuestError,
  QUEST_LIMITS,
} from '../public/quests/custom-quests.js';
import { BoardLink, readingsToEnv, outputLine, boardProgram } from '../public/sim/hardware.js';
import { boardPanelHTML } from '../public/ui/board-view.js';
import { catalogueEnvMeta, catalogueToggles } from '../public/quests/catalogue-devices.js';
import { timelineResults } from '../public/quests/quest-timeline.js';
import { expeditionResults } from '../public/quests/expedition.js';
import test from 'node:test';
import { localSkyDate, DEFAULT_OBSERVER } from '../public/world/astronomy.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Runtime } from '../public/sim/runtime.js';
import {
  components,
  missions,
  baseEnv,
  defaults,
  validate,
  program,
  missionBudget,
} from '../public/quests/missions.js';
import {
  locations,
  locationById,
  adaptMissions,
  progressForLocation,
} from '../public/game/locations.js';
import {
  WeatherService,
  advanceEnvironment,
  fallbackWeather,
  servoLevel,
} from '../public/game/weather.js';
import {
  createLabState,
  simulateBatch,
  residentRoutine,
  updateResources,
  faultCases,
  scenarios,
} from '../public/sim/lab.js';
import {
  renderLabPanel,
  updateCircuit,
  updateResourcesPanel,
  scenarioOptions,
} from '../public/sim/lab-panels.js';
import { projectFiles, zipFiles } from '../public/game/project-package.js';
import { isLocationUnlocked, completedQuestCount } from '../public/game/locations.js';
import { advancedMenu } from '../public/sim/advanced-tools.js';
import { weatherHTML } from '../public/ui/travel.js';
import { townMap, workMarks, mapOffset, MAP_SCALE } from '../public/ui/town-map.js';
import { IOT_SITES, MOST_SPOTS, siteOf } from '../public/world/iot-site-list.js';
import {
  freeProjectKey,
  isFreeKey,
  localReadings,
  sharedPins,
  SPOT_NAME_LENGTH,
  spotName,
  forgetPlace,
  standingWork,
} from '../public/game/town-work.js';
import { townOutputAreas } from '../public/quests/community-quests.js';
import { TownRunner } from '../public/sim/town-runner.js';
import { questWay, inMetres, onMap } from '../public/ui/quest-way.js';
import {
  sensorReading,
  outputReading,
  wireRows,
  controllerRows,
} from '../public/ui/device-card.js';
import { wireStates } from '../public/sim/pins.js';
import { esc, setHTML } from '../public/game/html.js';
import { sanitizeSaved, sanitizeEvidence } from '../public/game/persistence.js';
import { highlight } from '../public/sim/syntax-highlight.js';
import { SerialPlotter, findThresholds, PLOT_LIMIT } from '../public/sim/plotter.js';
import { diagnose } from '../public/sim/diagnostics.js';
import { createBugHunt, scoreBugHunt } from '../public/quests/bug-hunt.js';
import { explainCode, removeExplanations, hasExplanations } from '../public/sim/code-explain.js';
import {
  readProject,
  ImportError,
  IMPORT_LIMITS,
  PROJECT_FORMAT,
} from '../public/game/project-import.js';
import { formatCode as formatSource, FormatError, INDENT } from '../public/sim/code-format.js';
import { coachSteps, readingText } from '../public/sim/code-coach.js';
import { buildProgressReport, progressFileName } from '../public/game/progress-report.js';
import {
  understandingQuestions,
  answerQuestion,
  understandingScore,
} from '../public/quests/understanding.js';
const html = await readFile('public/game.html', 'utf8'),
  source = await readFile('public/game.js', 'utf8');
class Element {
  constructor(doc, attrs = {}, tag = 'DIV') {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.dataset = {};
    this.style = {};
    this.attrs = attrs;
    this.id = attrs.id;
    this.hidden = false;
    this.checked = 'checked' in attrs;
    this.value = attrs.value || '';
    this.type = attrs.type || '';
    this.listeners = {};
    this.children = [];
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.scrollWidth = 500;
    this.scrollTop = 0;
    this.textContent = '';
    this.open = false;
    this.classes = new Set((attrs.class || '').split(' '));
    this.classList = {
      add: (x) => this.classes.add(x),
      remove: (x) => this.classes.delete(x),
      toggle: (x, force) => {
        if (force === undefined) force = !this.classes.has(x);
        if (force) this.classes.add(x);
        else this.classes.delete(x);
      },
      contains: (x) => this.classes.has(x),
    };
    for (const [k, v] of Object.entries(attrs))
      if (k.startsWith('data-'))
        this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  }
  set innerHTML(s) {
    this._html = s;
    this.doc.removeOwned(this);
    this.doc.parse(s, this);
  }
  get innerHTML() {
    return this._html || '';
  }
  querySelectorAll(selector) {
    return this.doc.querySelectorAll(selector).filter((node) => {
      for (let owner = node.owner; owner; owner = owner.owner) if (owner === this) return true;
      return false;
    });
  }
  querySelector(selector) {
    const found = this.querySelectorAll(selector)[0];
    if (found) return found;
    this.childMap ??= {};
    return (this.childMap[selector] ??= new Element(this.doc, {}, selector));
  }
  addEventListener(name, fn) {
    (this.listeners[name] ??= []).push(fn);
  }
  dispatchEvent(e) {
    // Real Events (from modules loaded outside the harness) have a read-only target.
    if (!(e instanceof Event)) e.target = this;
    for (const fn of this.listeners[e.type] || []) fn(e);
  }
  setAttribute(k, v) {
    this.attrs[k] = v;
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  append(...nodes) {
    (this.children ??= []).push(...nodes);
  }
  focus() {
    this.doc.activeElement = this;
  }
  showModal() {
    this.open = true;
  }
  // As in a browser, closing a dialog fires its close event.
  close() {
    const wasOpen = this.open;
    this.open = false;
    if (wasOpen) for (const fn of this.listeners.close || []) fn({ type: 'close', target: this });
  }
  scrollIntoView() {}
  setPointerCapture() {}
  click() {
    return this.onclick?.({ target: this });
  }
  getBoundingClientRect() {
    return { left: 0, right: 700, top: 0, bottom: 600 };
  }
  setRangeText(t, start, end, mode) {
    this.value = this.value.slice(0, start) + t + this.value.slice(end);
    this.selectionStart = this.selectionEnd = start + t.length;
  }
}
class Document {
  constructor() {
    this.nodes = [];
    this.body = new Element(this);
    this.documentElement = new Element(this);
    this.activeElement = this.body;
    this.listeners = {};
    this.parse(html);
  }
  parse(s, owner) {
    for (const m of s.matchAll(/<([a-zA-Z][\w-]*)([^>]*?)>/g)) {
      let attrs = {};
      for (const a of m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? '';
      if (attrs.id || Object.keys(attrs).some((a) => a.startsWith('data-'))) {
        const el = new Element(this, attrs, m[1]);
        if (m[1].toLowerCase() === 'select') {
          const opt = s.slice(m.index).match(/<option(?: value="([^"]*)")?[^>]*>([^<]*)<\/option>/);
          if (opt) el.value = opt[1] ?? opt[2];
        }
        el.owner = owner;
        this.nodes.push(el);
      }
    }
  }
  removeOwned(owner) {
    const remove = new Set(this.nodes.filter((n) => n.owner === owner));
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of this.nodes)
        if (remove.has(n.owner) && !remove.has(n)) {
          remove.add(n);
          changed = true;
        }
    }
    this.nodes = this.nodes.filter((n) => !remove.has(n));
  }
  getElementById(id) {
    return this.nodes.findLast((n) => n.id === id) || null;
  }
  querySelectorAll(q) {
    let m = q.match(/^\[([^\]]+)\]$/);
    return m ? this.nodes.filter((n) => Object.hasOwn(n.attrs, m[1])) : [];
  }
  addEventListener(t, fn) {
    this.listeners[t] = fn;
  }
  createElement(tag) {
    return new Element(this, {}, tag);
  }
}
function harness(
  initialSaved = null,
  {
    deferWorker = false,
    darkPreference = false,
    weatherFetch = undefined,
    wideScreen = false,
    channel = undefined,
  } = {},
) {
  const pending = [],
    intervals = [];
  const document = new Document(),
    storage = new Map(initialSaved ? [['iotquest-v1', JSON.stringify(initialSaved)]] : []);
  globalThis.document = document;
  class Worker {
    constructor(url) {
      this.rt = null;
      this.terminated = false;
      // town-worker.js runs the programs left standing in the town.
      this.town = url.includes('town-worker') ? new TownRunner() : null;
    }
    postMessage(message) {
      const data = structuredClone(message);
      const deliver = () => {
        if (this.terminated) return;
        if (this.town) {
          if (data.programs) this.town.set(data.programs);
          if (data.env)
            this.onmessage?.({
              data: { results: this.town.step(data.env, data.passing, data.ms, data.count) },
            });
          return;
        }
        try {
          if (data.type === 'start' || data.type === 'debugStart')
            this.rt = new Runtime(data.code, data.language, data.devices, data.board);
          // Mirrors sim-worker.js: dashboard messages and broker changes send no state back.
          if (data.type === 'publish') {
            this.rt.broker.connect(data.client || 'dashboard');
            this.rt.broker.publish(data.client || 'dashboard', data.topic, data.payload);
            return;
          }
          if (data.type === 'broker') return this.rt.broker.setAvailable(data.online);
          const result =
            data.type === 'debugStep' || data.type === 'debugStart'
              ? this.rt.debugStep(data.env, data.ms || 200)
              : data.lab
                ? simulateBatch(this.rt, {
                    ...data,
                    count: data.type === 'start' ? 1 : data.count || 1,
                  })
                : this.rt.step(data.env, data.ms);
          this.onmessage?.({ data: { type: 'state', ...result } });
        } catch (e) {
          this.onmessage?.({
            data: {
              type: 'error',
              message: e.message,
              line: e.line || this.rt?.currentLine || null,
            },
          });
        }
      };
      if (deferWorker) pending.push(deliver);
      else deliver();
    }
    terminate() {
      this.terminated = true;
    }
  }
  const themeListeners = [],
    themeMedia = {
      matches: darkPreference,
      addEventListener: (type, listener) => themeListeners.push(listener),
    };
  const windowListeners = {};
  const ctx = vm.createContext({
    IOTQUEST_CHANNEL: channel,
    document,
    fetch: weatherFetch,
    window: { addEventListener: (type, fn) => (windowListeners[type] = fn) },
    navigator: {},
    matchMedia: (query) => (query.includes('color-scheme') ? themeMedia : { matches: wideScreen }),
    localStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    components,
    performance,
    Turns,
    createConversation,
    selectedRequest,
    chooseRequest,
    sendConversationMessage,
    conversationQuestions,
    nearestCharacter,
    toWorld,
    fromWorld,
    bridgeX,
    COURT,
    LANDMARK_AREA,
    landmarkPlace,
    visitRequest,
    visitEntry,
    stepToward,
    residentsForSections,
    createGreetingTracker,
    isHousehold,
    HOME_AREAS,
    localSkyDate,
    DEFAULT_OBSERVER,
    missions,
    residentialLots,
    civicLots,
    recreationLots,
    migrateNeighbourAreas,
    boundaryScenarios,
    communityStations,
    COMMUNITY_ORIGIN,
    baseEnv,
    defaults,
    validate,
    program,
    Runtime,
    Worker,
    locations,
    locationById,
    adaptMissions,
    progressForLocation,
    WeatherService,
    advanceEnvironment,
    servoLevel,
    weatherHTML,
    createLabState,
    simulateBatch,
    residentRoutine,
    updateResources,
    faultCases,
    scenarios,
    renderLabPanel,
    updateCircuit,
    updateResourcesPanel,
    scenarioOptions,
    projectFiles,
    zipFiles,
    isLocationUnlocked,
    completedQuestCount,
    advancedMenu,
    townMap,
    workMarks,
    IOT_SITES,
    MOST_SPOTS,
    siteOf,
    freeProjectKey,
    isFreeKey,
    localReadings,
    sharedPins,
    SPOT_NAME_LENGTH,
    spotName,
    forgetPlace,
    standingWork,
    townOutputAreas,
    mapOffset,
    MAP_SCALE,
    questWay,
    inMetres,
    onMap,
    sensorReading,
    outputReading,
    wireRows,
    controllerRows,
    wireStates,
    deviceState,
    esc,
    setHTML,
    sanitizeSaved,
    highlight,
    formatSource,
    SerialPlotter,
    diagnose,
    createBugHunt,
    scoreBugHunt,
    explainCode,
    removeExplanations,
    hasExplanations,
    readProject,
    ImportError,
    IMPORT_LIMITS,
    PROJECT_FORMAT,
    findThresholds,
    PLOT_LIMIT,
    FormatError,
    INDENT,
    coachSteps,
    readingText,
    buildProgressReport,
    progressFileName,
    understandingQuestions,
    answerQuestion,
    understandingScore,
    ADC_SIGNALS,
    ADC_SCALE,
    outputLevel,
    missionBudget,
    checkPredictions,
    neededNow,
    situationReason,
    conversationHTML,
    readPlayTarget,
    findPerson,
    besidePerson,
    WORLDS,
    worldSummaries,
    worldUrl,
    predictionHTML,
    declutterLabels,
    nameNearLabels,
    icon,
    deviceIcon,
    badgeIcon,
    attachAssist,
    simulateDay,
    dayLogQuestions,
    dayLogCSV,
    dayLogHTML,
    securityCases,
    dashboardQuests,
    dashboardHTML,
    dashboardLiveHTML,
    parseQuestFile,
    loadCustomQuests,
    customChallenge,
    QuestError,
    QUEST_LIMITS,
    BoardLink,
    readingsToEnv,
    outputLine,
    boardProgram,
    boardPanelHTML,
    catalogueEnvMeta,
    catalogueToggles,
    timelineResults,
    expeditionResults,
    structuredClone,
    Blob,
    URL,
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: (fn, ms) => {
      intervals.push({ fn, ms });
      return intervals.length;
    },
    clearInterval() {},
    requestAnimationFrame() {},
    console,
  });
  vm.runInContext(
    source.replace(/^import [^;]*;\n/gm, '') +
      '\nglobalThis.api={attachWorld:w=>{world3d=w;renderSectionResidents()},allAreas,projectWorldLabels,changeView,state,project,mission,selectMission,installDialog,switchTab,testSolution,run,stop,tick,changeBoard,move,code,loadExample,renderCode,renderMission,getOutputs:()=>outputs,getTests:()=>testResults,getPassed:()=>currentPassed,getRunning:()=>running,labState,startFault,exitFault,setClockSpeed,setDifficulty,pauseExecution,stepExecution,resumeExecution,enterLocation,resumeLegacy,returnToGlobe,applyLocalWeather,setWeatherMode,advanceWorld,refreshWeather,missionKey,getPlotSamples:()=>plotSamples,previewImport,exportManifest,startBugHunt,getActiveFault:()=>activeFault,setLayout,giveRoom,showOnMinimap,showDevice,hideDevice,renderCoach,downloadProgress,labContext,exportProject,interact,enterArea,getConversation:()=>activeConversation,getTab:()=>tab,declutterLabels,startFault,importTeacherQuest,questList,boardLink,selectCommunityBuilding,restoreBackup,placeProgress,getPlaced:()=>placed};',
    ctx,
  );
  return {
    api: ctx.api,
    document,
    storage,
    windowEvent: (type, event) => windowListeners[type]?.(event),
    flushWorker: () => pending.shift()?.(),
    advanceTimer: () => intervals.find((i) => i.ms === 200).fn(),
    changeSystemTheme: (dark) => {
      themeMedia.matches = dark;
      themeListeners.forEach((fn) => fn());
    },
  };
}
function installAndWire(h, index) {
  h.api.selectMission(index);
  h.api.switchTab('inventory');
  for (const id of missions[index].ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
}
test('all referenced local assets exist and module scripts parse', async () => {
  for (const path of [
    'game.css',
    'game.js',
    'world.png',
    'sim/sim-worker.js',
    'sim/runtime.js',
    'quests/missions.js',
    'favicon.svg',
    'world/world3d.js',
    'world/world-model.js',
    'world/world-math.js',
  ])
    await access('public/' + path);
  for (const path of [
    'game.js',
    'sim/sim-worker.js',
    'sim/runtime.js',
    'quests/missions.js',
    'world/world3d.js',
    'world/world-model.js',
    'world/world-math.js',
  ])
    execFileSync(process.execPath, ['--check', 'public/' + path]);
  assert.ok(html.includes('aria-label="Student') === false);
  assert.match(source, /aria-label=\\?"Student program code/);
});
test('game initializes, shows first quest, and saves locally', () => {
  const h = harness();
  assert.equal(h.document.getElementById('missionTitle').textContent, 'Light the Path');
  assert.equal(h.api.project().devices.length, 0);
  assert.ok(h.storage.has('iotquest-v1'));
  assert.match(h.document.getElementById('highlight').innerHTML, /Write your program below/);
});
test('install → wire → example → test completes first mission and awards XP once', () => {
  const h = harness();
  installAndWire(h, 0);
  assert.equal(h.api.project().devices.length, 2);
  assert.deepEqual(validate(h.api.project().devices, 'ESP32'), []);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.state.xp, 100);
  assert.equal(h.api.state.completed[0].badge, 'Night owl');
  h.api.testSolution();
  assert.equal(h.api.state.xp, 100);
});
test('incorrect starter fails tests and receives no rewards', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
  assert.equal(h.api.state.xp, 0);
  assert.ok(h.api.getTests().some((t) => !t.pass));
});
test('language switch preserves installed components and wiring', () => {
  const h = harness();
  installAndWire(h, 0);
  const before = JSON.stringify(h.api.project().devices);
  h.api.switchTab('code');
  const el = h.document.getElementById('languageSelect');
  el.value = 'python';
  el.onchange();
  assert.equal(h.api.state.language, 'python');
  assert.equal(JSON.stringify(h.api.project().devices), before);
  assert.match(h.api.code(), /^# Light the Path/);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
});
test('running student code controls outputs and conditions change them', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.run();
  assert.equal(h.api.getOutputs()[26], 0);
  h.api.state.env.light = 10;
  h.api.tick();
  assert.equal(h.api.getOutputs()[26], 1);
  h.api.state.env.light = 90;
  h.api.tick();
  assert.equal(h.api.getOutputs()[26], 0);
  h.api.stop();
  assert.equal(h.api.getRunning(), false);
  assert.equal(Object.keys(h.api.getOutputs()).length, 0);
});
test('motion mission passes both arrival and departure in UI workflow', () => {
  const h = harness();
  installAndWire(h, 1);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.state.xp, 120);
});
test('watering UI tests include dynamic target stop and dry tank protection', () => {
  const h = harness();
  installAndWire(h, 2);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.ok(h.api.getTests().some((r) => r.name.includes('target and stops')));
  h.api.run();
  h.api.tick();
  assert.ok(h.api.state.env.soil > 32);
  assert.ok(h.api.state.env.tank < 80);
});
test('code edits invalidate the current pass and stop running outputs', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  h.api.switchTab('code');
  h.api.run();
  const el = h.document.getElementById('codeInput');
  el.value = h.api.code().replace('light < 1800', 'true');
  el.dispatchEvent({ type: 'input' });
  assert.equal(h.api.getPassed(), false);
  assert.equal(h.api.getRunning(), false);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
});
test('missing connections prevent execution', () => {
  const h = harness();
  h.api.installDialog('ldr');
  h.document.getElementById('confirmInstall').click();
  h.api.run();
  assert.equal(h.api.getRunning(), false);
  assert.equal(Object.keys(h.api.getOutputs()).length, 0);
});
test('Pico remaps signals and solution works after controller change', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.changeBoard('Raspberry Pi Pico');
  assert.deepEqual(
    Array.from(h.api.project().devices, (d) => d.pin),
    [26, 15],
  );
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
});
test("changing controller keeps each board's code and challenges keep their program", () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const mine = h.api.code() + '\n// my ESP32 work';
  h.api.project().code.cpp = mine;
  h.api.changeBoard('Raspberry Pi Pico');
  assert.notEqual(h.api.code(), mine, 'Pico starts from its own starter');
  h.api.changeBoard('ESP32');
  assert.equal(h.api.code(), mine, 'ESP32 work comes back');
  // A security repair keeps a program to repair on the new board.
  const unsafe = securityCases[0];
  h.api.startFault(unsafe.id);
  h.api.changeBoard('Raspberry Pi Pico');
  const devices = defaults(unsafe.ids, 'Raspberry Pi Pico');
  assert.equal(h.api.code(), unsafe.source(h.api.state.language, devices));
});
test('pausing one quest does not leave another quest or a reload frozen', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.setClockSpeed(0);
  assert.equal(h.api.labState().paused, true);
  h.api.setClockSpeed(1);
  h.api.selectMission(1);
  h.api.labState().paused = true; // saved by an older version
  h.api.selectMission(0);
  h.api.selectMission(1);
  assert.equal(h.api.labState().paused, false, 'The clock runs at 1×');
  const reloaded = harness(JSON.parse(h.storage.get('iotquest-v1')));
  reloaded.api.state.travelScreen = false;
  reloaded.api.renderMission();
  assert.equal(reloaded.api.labState().paused, false);
});
test('movement changes technician coordinates and stays inside world bounds', () => {
  const h = harness();
  h.api.resumeLegacy();
  const x = h.api.state.player.x;
  h.api.move('right');
  assert.ok(h.api.state.player.x > x);
  for (let i = 0; i < 200; i++) h.api.move('left');
  assert.equal(h.api.state.player.x, 8);
});

test('mission installation puts the moisture probe in plant beds and tank sensor at the tank', () => {
  const h = harness();
  installAndWire(h, 2);
  assert.equal(h.api.project().devices.find((d) => d.id === 'soil').area, 'Plant beds');
  assert.equal(h.api.project().devices.find((d) => d.id === 'level').area, 'Water tank');
});
test('deployment Worker routes home and retains asset paths', async () => {
  const { default: worker } = await import('../scripts/asset-worker.mjs');
  const calls = [],
    env = {
      ASSETS: {
        fetch: async (req) => {
          calls.push(req.url);
          return new Response('OK');
        },
      },
    };
  assert.equal((await worker.fetch(new Request('https://quest.example/'), env)).status, 200);
  await worker.fetch(new Request('https://quest.example/sim-worker.js'), env);
  assert.deepEqual(calls, ['https://quest.example/', 'https://quest.example/sim-worker.js']);
});
test('global travel starts on the atlas and preserves legacy code, wiring, XP and badges', async () => {
  const old = {
    mission: 2,
    board: 'ESP32',
    xp: 100,
    name: 'Ari',
    color: '#123456',
    projects: {
      0: { devices: defaults(['ldr', 'led'], 'ESP32'), code: { cpp: 'old saved code' } },
    },
    completed: { 0: { badge: 'Night owl', xp: 100 } },
    env: { ...baseEnv, soil: 42 },
  };
  const h = harness(old);
  assert.equal(h.api.state.travelScreen, true);
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  assert.equal(h.api.state.activeLocation, 'kyoto');
  assert.equal(h.document.getElementById('regionHeading').textContent, locations[0].title);
  assert.equal(h.api.state.projects[0].code.cpp, 'old saved code');
  assert.equal(h.api.state.xp, 100);
  assert.equal(h.api.state.name, 'Ari');
  assert.equal(h.api.state.completed[0].badge, 'Night owl');
  h.api.resumeLegacy();
  assert.equal(h.api.state.mission, 2);
  assert.equal(h.api.state.env.soil, 42);
  assert.equal(h.api.state.projects[0].devices.length, 2);
});
test('travel isolates regional projects and returns to the globe', async () => {
  const h = harness();
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  h.api.project().code.cpp = 'kyoto code';
  await h.api.enterLocation('marrakech', fallbackWeather(locations[1]));
  assert.notEqual(h.api.project().code.cpp, 'kyoto code');
  h.api.project().code.cpp = 'riad code';
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  assert.equal(h.api.code(), 'kyoto code');
  h.api.returnToGlobe();
  assert.equal(h.api.state.travelScreen, true);
  assert.equal(h.document.getElementById('travelScreen').hidden, false);
  assert.equal(h.document.getElementById('adventureScreen').hidden, true);
});
test('live weather changes simulated readings gradually without turning on student actuators', async () => {
  const h = harness(),
    l = locations[0];
  const w = {
    ...fallbackWeather(l),
    status: 'live',
    temperature: 39,
    isDay: false,
    precipitation: 6,
    cloud: 95,
  };
  await h.api.enterLocation(l.id, w);
  h.api.setWeatherMode('live');
  const before = { ...h.api.state.env };
  for (let i = 0; i < 40; i++) h.api.advanceWorld();
  assert.ok(h.api.state.env.temp > before.temp);
  assert.ok(h.api.state.env.rain > before.rain);
  assert.ok(h.api.state.env.soil > before.soil);
  assert.ok(h.api.state.env.light < before.light);
  assert.equal(Object.keys(h.api.getOutputs()).length, 0);
});
test('Landscape camera zoom-out works without leaving the panoramic view', () => {
  const h = harness();
  const button = h.document
    .querySelectorAll('[data-view]')
    .find((b) => b.dataset.view === 'landscape');
  button.click();
  h.document.getElementById('zoomOut').click();
  assert.ok(button.classList.contains('selected'));
  assert.equal(h.document.getElementById('returnBtn').hidden, false);
  // The transformed fallback view also exposes the zoom factor to the UI test.
  assert.match(h.document.getElementById('mapLayer').style.transform, /scale\(0\.75\)/);
});
test('sky controls save the simulated date and sky exploration does not move the technician', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  const before = { ...h.api.state.player };
  h.document.getElementById('openSky').click();
  h.api.move('up');
  assert.deepEqual({ ...h.api.state.player }, before);
  const mode = h.document.getElementById('skyModeSelect'),
    date = h.document.getElementById('skyDateInput');
  mode.value = 'simulated';
  mode.onchange();
  assert.equal(date.disabled, false);
  date.value = '2024-09-18';
  date.checkValidity = () => true;
  date.onchange();
  assert.equal(JSON.parse(h.storage.get('iotquest-v1')).skyDate, '2024-09-18');
  mode.value = 'live';
  mode.onchange();
  assert.equal(date.disabled, true);
  assert.equal(h.api.state.skyMode, 'live');
});
test('weather quests show a live weather action, calibrated sensors and practice controls', async () => {
  const h = harness();
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  h.api.setWeatherMode('practice');
  h.api.selectMission(8);
  assert.equal(h.document.getElementById('weatherQuestNote').hidden, false);
  assert.equal(h.document.getElementById('useLiveQuestWeather').hidden, false);
  assert.match(h.document.getElementById('missionTitle').textContent, /Storm Watch/);
  assert.match(h.document.getElementById('envControls').innerHTML, /data-env="wind"/);
  h.document.getElementById('useLiveQuestWeather').click();
  assert.equal(h.api.state.weatherMode, 'live');
  assert.equal(h.document.getElementById('useLiveQuestWeather').hidden, true);
  assert.match(
    h.document.getElementById('weatherQuestDescription').textContent,
    /fixed weather scenarios/,
  );
  h.api.selectMission(0);
  assert.equal(h.document.getElementById('weatherQuestNote').hidden, true);
});
test('a live weather quest asks for a prediction and checks it against the running program', async () => {
  const h = harness();
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  h.api.selectMission(8);
  installAndWire(h, 8);
  h.api.setWeatherMode('live');
  const panel = h.document.getElementById('predictCheck');
  assert.equal(panel.hidden, false);
  assert.match(panel.innerHTML, /Predict, then check/);
  const check = () => h.document.getElementById('checkPrediction');
  assert.match(panel.innerHTML, /id="checkPrediction" disabled/);
  for (const b of h.document.querySelectorAll('[data-predict-on]'))
    if (b.dataset.predictOn === 'false') b.click();
  assert.doesNotMatch(panel.innerHTML, /id="checkPrediction" disabled/);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.run();
  h.api.tick();
  check().click();
  assert.match(panel.innerHTML, /you predicted off, your program turned it (on|off)/);
  h.api.setWeatherMode('practice');
  assert.equal(panel.hidden, true);
});
test('the day log runs the program through a day, offers a CSV and questions from the data', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.switchTab('daylog');
  const bench = h.document.getElementById('benchContent');
  assert.match(bench.innerHTML, /Run a simulated day/);
  h.document.getElementById('runDay').click();
  assert.match(bench.innerHTML, /<table class="day-log-table">/);
  assert.equal((bench.innerHTML.match(/<tr( class="on")?><th scope="row">/g) || []).length, 24);
  assert.match(bench.innerHTML, /Read the data/);
  const choice = h.document.querySelectorAll('[data-day-q]').find((b) => b.dataset.dayQ === '0');
  choice.click();
  assert.match(bench.innerHTML, /day-log-feedback/);
  assert.ok(h.document.getElementById('downloadDayLog'));
});
test('the day log explains why it cannot run before the circuit is ready', () => {
  const h = harness();
  h.api.switchTab('daylog');
  h.document.getElementById('runDay').click();
  assert.match(h.document.getElementById('benchContent').innerHTML, /day-log-error/);
});
test('a security repair starts from the unsafe program and passes once it is fixed', () => {
  const h = harness();
  h.api.startFault('spoof');
  assert.match(h.api.code(), /command != 0/);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
  assert.ok(h.api.getTests().some((t) => t.name === 'A stranger sends 1' && !t.pass));
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.ok(h.api.state.completed['fault:spoof']);
});
test('the dashboard shows the running program’s messages and its switch controls the fan', () => {
  const h = harness();
  h.api.startFault('remote-fan');
  assert.equal(h.api.getTab(), 'dashboard');
  const bench = () => h.document.getElementById('benchContent').innerHTML;
  assert.match(bench(), /Run your program/);
  h.api.loadExample();
  h.api.run();
  h.api.tick();
  h.api.switchTab('dashboard');
  const fanSwitch = h.document
    .querySelectorAll('[data-publish-topic]')
    .find((b) => b.dataset.publishTopic === 'home/fan/set');
  fanSwitch.click();
  h.api.tick();
  h.api.tick();
  const fan = h.api.project().devices.find((d) => d.id === 'fan');
  assert.ok(h.api.getOutputs()[fan.pin] > 0);
  assert.match(h.document.getElementById('dashLive').innerHTML, /home\/fan\/state/);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
});
test('a student imports a teacher quest, writes it with the Guide and passes its tests', async () => {
  const h = harness();
  const { buildCustomQuest, questFile } = await import('../public/quests/custom-quests.js');
  const quest = buildCustomQuest({
    title: 'Frost guard',
    sensor: 'temp',
    output: 'buzzer',
    operator: '<=',
    threshold: 2,
  });
  h.api.importTeacherQuest(questFile(quest));
  h.api.importTeacherQuest(questFile(quest));
  assert.equal(h.api.state.customQuests.length, 1, 'importing twice keeps one copy');
  h.api.importTeacherQuest('not a quest');
  assert.equal(h.api.state.customQuests.length, 1);
  h.api.questList();
  h.document
    .querySelectorAll('[data-teacher-quest]')
    .find((b) => b.dataset.teacherQuest === quest.id)
    .click();
  assert.equal(h.api.mission().title, 'Frost guard');
  assert.equal(h.document.getElementById('coach').hidden, false, 'the Guide helps');
  assert.equal(h.api.project().devices.length, 0, 'students install the components themselves');
  h.api.switchTab('inventory');
  for (const id of quest.ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.ok(h.api.state.completed['fault:' + quest.id]);
});
test('a real board’s readings replace the simulated sensor while the program runs', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.run();
  h.api.boardLink.onReadings({ light: 100 });
  for (let i = 0; i < 3; i++) h.api.tick();
  assert.ok(Math.abs(h.api.state.env.light - 100 / 40.95) < 1e-9, 'the board’s dark reading holds');
  const lamp = h.api.project().devices.find((d) => d.output);
  assert.ok(h.api.getOutputs()[lamp.pin] > 0, 'the program sees darkness and lights the path');
  h.api.switchTab('circuit');
  assert.ok(h.document.getElementById('boardPanel'));
});
test('when the sun sets, residents ask for their lights and the quest panel says why', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.selectMission(3);
  assert.equal(h.document.getElementById('neededNow').hidden, true, 'nothing urgent by day');
  h.document.getElementById('dayNightToggle').click();
  const note = h.document.getElementById('neededNow');
  assert.equal(note.hidden, false);
  assert.match(note.innerHTML, /It is getting dark/);
  assert.match(note.innerHTML, /Light the Path/);
  assert.match(
    h.document.getElementById('toast').textContent,
    /It is getting dark: Maya needs “Light the Path”/,
  );
  h.document
    .querySelectorAll('[data-needed-quest]')
    .find((b) => b.dataset.neededQuest === '0')
    .click();
  assert.equal(h.api.state.mission, 0);
  assert.match(
    h.document.getElementById('situationLine').innerHTML,
    /It is getting dark, so Maya needs this now/,
  );
});
test('letting the simulated day run into evening brings the sunset requests without any switch', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.selectMission(3);
  h.api.setClockSpeed(360);
  const note = h.document.getElementById('neededNow');
  // Dusk deepens: the Reading Lamp (below 2000) is needed before the path lights (below 1800).
  for (let i = 0; i < 400 && !/Light the Path/.test(note.innerHTML); i++) h.api.advanceWorld();
  assert.match(note.innerHTML, /It is getting dark/);
  assert.match(note.innerHTML, /Light the Path/);
});
test('regional rain-aware watering keeps installation, wiring, student code and deterministic tests', async () => {
  const h = harness();
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  h.api.setDifficulty('advanced');
  h.api.selectMission(2);
  h.api.switchTab('inventory');
  for (const id of h.api.mission().ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.state.weatherMode, 'practice');
  assert.ok(h.api.getTests().some((t) => t.name.includes('Rain at')));
  assert.equal(h.api.state.locationProgress.kyoto.completed['advanced:2'].badge, 'Green thumb');
  assert.equal(h.api.state.completed[2], undefined);
});
test('fault projects preserve normal code, fail while broken, and pass after a real repair', () => {
  const h = harness();
  h.api.resumeLegacy();
  h.api.project().code.cpp = 'saved normal project';
  h.api.startFault('ground');
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
  assert.equal(h.api.state.xp, 0);
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.ok(h.api.getTests().some((r) => r.name.includes('budget')));
  h.api.exitFault();
  assert.equal(h.api.code(), 'saved normal project');
});
test('faulty sensor workshop cannot pass until its simulated reading is repaired', () => {
  const h = harness();
  h.api.resumeLegacy();
  h.api.startFault('sensor');
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
  delete h.api.project().devices[0].faultValue;
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
});
test('main UI clock runs fixed controller substeps at accelerated speed and freezes on pause', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.run();
  const before = h.api.labState().elapsedMs;
  h.api.setClockSpeed(360);
  h.api.tick();
  assert.equal(h.api.labState().elapsedMs - before, 72000);
  const paused = h.api.labState().elapsedMs;
  h.api.setClockSpeed(0);
  h.api.tick();
  h.api.advanceWorld();
  assert.equal(h.api.labState().elapsedMs, paused);
});
test('live circuit can be opened during execution and reports the real lamp output', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.state.env.light = 0;
  h.api.run();
  h.api.switchTab('circuit');
  assert.match(h.document.getElementById('circuitRows').innerHTML, /HIGH/);
  assert.match(h.document.getElementById('circuitRows').innerHTML, /GPIO 26/);
});
test('local cooperative ownership prevents programming-role changes to wiring', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.labState().coopEnabled = true;
  h.api.labState().role = 'Programmer';
  h.api.switchTab('wiring');
  const before = JSON.stringify(h.api.project().devices);
  h.api.project().devices[0].power = false;
  const current = JSON.stringify(h.api.project().devices);
  h.document.getElementById('connectAll').click();
  assert.equal(JSON.stringify(h.api.project().devices), current);
  assert.notEqual(current, before);
});

test('Format stops the old program and invalidates its test evidence when source changes', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value = '   ' + h.api.code();
  input.dispatchEvent({ type: 'input' });
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  h.api.switchTab('code');
  h.api.run();
  h.document.getElementById('formatBtn').click();
  assert.equal(h.api.getRunning(), false);
  assert.equal(h.api.getPassed(), false);
  assert.equal(Object.keys(h.api.getOutputs()).length, 0);
  assert.equal(h.api.getTests().length, 0);
  const restored = harness(JSON.parse(h.storage.get('iotquest-v1')));
  assert.equal(restored.api.code(), h.api.code());
});
test('runtime errors with source lines are visibly identified in the editor', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value = 'void setup() {}\nvoid loop() {\n  int x = unknown;\n}';
  input.dispatchEvent({ type: 'input' });
  h.document.getElementById('runBtn').click();
  assert.equal(h.api.getRunning(), false);
  assert.match(h.document.getElementById('serialText').textContent, /Error at line 3/);
  assert.equal(h.document.getElementById('serialText').classList.contains('error'), true);
  assert.match(h.document.getElementById('editorStatus').textContent, /error/i);
});
test('editor typing, indentation, reset and language switching retain the intended project', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  let input = h.document.getElementById('codeInput');
  input.value = 'void loop() {';
  input.selectionStart = input.selectionEnd = input.value.length;
  input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
  assert.equal(input.value, 'void loop() {\n  ');
  input.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault() {} });
  assert.equal(input.value, 'void loop() {\n    ');
  const cpp = input.value,
    wiring = JSON.stringify(h.api.project().devices);
  let language = h.document.getElementById('languageSelect');
  language.value = 'python';
  language.onchange();
  h.api.loadExample();
  const python = h.api.code();
  language = h.document.getElementById('languageSelect');
  language.value = 'cpp';
  language.onchange();
  assert.equal(h.api.code(), cpp);
  language = h.document.getElementById('languageSelect');
  language.value = 'python';
  language.onchange();
  assert.equal(h.api.code(), python);
  h.document.getElementById('runBtn').click();
  assert.equal(h.api.getRunning(), true);
  h.document.getElementById('resetCode').click();
  assert.equal(h.api.getRunning(), false);
  assert.match(h.api.code(), /^# .*\n# Goal:/);
  assert.equal(JSON.stringify(h.api.project().devices), wiring);
});

for (const language of ['cpp', 'python'])
  test(`${language}: editor Run button advances automatically and Stop cancels queued execution`, () => {
    const h = harness(null, { deferWorker: true });
    installAndWire(h, 0);
    h.api.switchTab('code');
    const lang = h.document.getElementById('languageSelect');
    lang.value = language;
    lang.onchange();
    h.api.loadExample();
    h.api.state.env.light = 10;
    h.document.getElementById('runBtn').click();
    assert.equal(h.api.getRunning(), true);
    assert.equal(Object.keys(h.api.getOutputs()).length, 0);
    h.flushWorker();
    assert.equal(h.api.getOutputs()[26], 1);
    h.api.state.env.light = 90;
    h.advanceTimer();
    h.flushWorker();
    assert.equal(h.api.getOutputs()[26], 0);
    h.api.state.env.light = 10;
    h.advanceTimer();
    h.document.getElementById('stopBtn').click();
    h.flushWorker();
    assert.equal(h.api.getRunning(), false);
    assert.equal(Object.keys(h.api.getOutputs()).length, 0);
  });
test('conditions changed while a worker tick is pending are retained for the next execution', () => {
  const h = harness(null, { deferWorker: true });
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.state.env.light = 10;
  h.api.run();
  const slider = h.document.getElementById('env-light');
  slider.value = '90';
  slider.dispatchEvent({ type: 'input' });
  h.flushWorker();
  assert.equal(h.api.state.env.light, 90);
  h.advanceTimer();
  h.flushWorker();
  assert.equal(h.api.getOutputs()[26], 0);
});

test('appearance toggle persists both themes without changing running code or wiring', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.state.env.light = 10;
  h.api.run();
  const code = h.api.code(),
    wiring = JSON.stringify(h.api.project().devices),
    output = h.api.getOutputs()[26];
  h.document.getElementById('themeToggle').click();
  assert.equal(h.api.state.theme, 'dark');
  assert.equal(h.document.documentElement.dataset.theme, 'dark');
  assert.equal(h.document.documentElement.style.colorScheme, 'dark');
  assert.equal(
    h.document.getElementById('themeToggle').attrs['aria-label'],
    'Switch to light mode',
  );
  assert.equal(h.api.getRunning(), true);
  assert.equal(h.api.code(), code);
  assert.equal(JSON.stringify(h.api.project().devices), wiring);
  assert.equal(h.api.getOutputs()[26], output);
  const restored = harness(JSON.parse(h.storage.get('iotquest-v1')));
  assert.equal(restored.document.documentElement.dataset.theme, 'dark');
  restored.document.getElementById('themeToggle').click();
  assert.equal(restored.api.state.theme, 'light');
  assert.equal(restored.document.documentElement.dataset.theme, 'light');
  assert.equal(JSON.parse(restored.storage.get('iotquest-v1')).theme, 'light');
});
test('appearance settings follow system changes only when System default is selected', () => {
  const h = harness(null, { darkPreference: true });
  assert.equal(h.api.state.theme, 'system');
  assert.equal(h.document.documentElement.dataset.theme, 'dark');
  h.changeSystemTheme(false);
  assert.equal(h.document.documentElement.dataset.theme, 'light');
  h.document.getElementById('settingsBtn').click();
  const select = h.document.getElementById('themeSetting');
  assert.equal(select.value, 'system');
  select.value = 'dark';
  select.onchange();
  assert.equal(h.document.documentElement.dataset.theme, 'dark');
  h.changeSystemTheme(false);
  assert.equal(h.document.documentElement.dataset.theme, 'dark');
  select.value = 'system';
  select.onchange();
  assert.equal(h.document.documentElement.dataset.theme, 'light');
  h.changeSystemTheme(true);
  assert.equal(h.document.documentElement.dataset.theme, 'dark');
  assert.equal(select.value, 'system');
});
test('early appearance bootstrap respects saved preferences and tolerates unavailable storage', async () => {
  const bootstrap = await readFile('public/theme-init.js', 'utf8');
  for (const [saved, dark, expected] of [
    [{ theme: 'dark' }, false, 'dark'],
    [{ theme: 'light' }, true, 'light'],
    [{}, true, 'dark'],
    [{ theme: 'invalid' }, false, 'light'],
  ]) {
    const root = { dataset: {}, style: {} };
    vm.runInNewContext(bootstrap, {
      document: { documentElement: root },
      localStorage: { getItem: () => JSON.stringify(saved) },
      matchMedia: () => ({ matches: dark }),
    });
    assert.equal(root.dataset.theme, expected);
    assert.equal(root.style.colorScheme, expected);
  }
  const root = { dataset: {}, style: {} };
  vm.runInNewContext(bootstrap, {
    document: { documentElement: root },
    localStorage: {
      getItem() {
        throw Error('Storage blocked');
      },
    },
    matchMedia: () => ({ matches: true }),
  });
  assert.equal(root.dataset.theme, 'dark');
});
test('the test copy labels itself and reads its own appearance setting first', async () => {
  const bootstrap = await readFile('public/theme-init.js', 'utf8');
  for (const [entries, expected] of [
    [{ 'iotquest-v1': { theme: 'dark' } }, 'dark'],
    [{ 'iotquest-v1': { theme: 'dark' }, 'iotquest-dev-v1': { theme: 'light' } }, 'light'],
  ]) {
    const root = { dataset: {}, style: {} },
      document = { documentElement: root, title: 'IoT Quest' };
    vm.runInNewContext(bootstrap, {
      IOTQUEST_CHANNEL: 'dev',
      document,
      localStorage: { getItem: (k) => (entries[k] ? JSON.stringify(entries[k]) : null) },
      matchMedia: () => ({ matches: false }),
    });
    assert.equal(root.dataset.theme, expected);
    assert.equal(root.dataset.channel, 'dev');
    assert.equal(document.title, 'Test version · IoT Quest');
  }
});

test('weather Retry restores live readings without stopping running student code', async () => {
  let calls = 0;
  const live = {
    timezone: 'Asia/Tokyo',
    current: {
      temperature_2m: 30,
      relative_humidity_2m: 65,
      precipitation: 2,
      weather_code: 61,
      cloud_cover: 60,
      wind_speed_10m: 12,
      wind_direction_10m: 180,
      is_day: 1,
      time: 1700000000,
    },
  };
  const h = harness(null, {
    weatherFetch: async () => {
      calls++;
      return { ok: true, json: async () => live };
    },
  });
  await h.api.enterLocation('kyoto', fallbackWeather(locations[0]));
  assert.equal(h.api.state.weatherByLocation.kyoto.status, 'live');
  assert.match(h.document.getElementById('regionalWeatherDetails').innerHTML, /Open-Meteo/);
  h.api.selectMission(0);
  for (const id of h.api.mission().ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.loadExample();
  h.api.run();
  const code = h.api.code();
  await h.document.getElementById('weatherRetry').click();
  assert.equal(calls, 2);
  assert.equal(h.api.getRunning(), true);
  assert.equal(h.api.code(), code);
  assert.equal(h.document.getElementById('weatherRetry').disabled, false);
  h.api.setWeatherMode('practice');
  assert.equal(h.document.getElementById('weatherRetry').hidden, true);
});

test('lab edits made through a held reference survive simulation ticks and are saved', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  const lab = h.api.labState();
  lab.coopEnabled = true;
  lab.upgrades.push('solar');
  const before = lab.elapsedMs;
  for (let i = 0; i < 3; i++) h.advanceTimer();
  assert.equal(h.api.labState(), lab);
  assert.ok(lab.elapsedMs > before);
  h.api.setClockSpeed(1);
  const saved = JSON.parse(h.storage.get('iotquest-v1'));
  assert.equal(saved.projects[0].lab.coopEnabled, true);
  assert.deepEqual(saved.projects[0].lab.upgrades, ['solar']);
});
test('typing coalesces edit evidence and never evicts test evidence', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.testSolution();
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  for (let i = 0; i < 80; i++) {
    input.value += ' ';
    input.dispatchEvent({ type: 'input' });
  }
  const evidence = h.api.labState().evidence;
  assert.ok(evidence.some((e) => e.type === 'test'));
  assert.ok(evidence.filter((e) => e.type === 'edit').length <= 3);
  assert.ok(evidence.at(-1).count >= 80);
});
test('syntax highlighting escapes after tokenising so quotes and hashes stay intact', () => {
  const h = harness();
  const cpp = highlight("char c = 'x'; // note <b>", 'cpp');
  assert.match(cpp, /<span class="syn-string">&#39;x&#39;<\/span>/);
  assert.match(cpp, /<span class="syn-comment">\/\/ note &lt;b&gt;<\/span>/);
  assert.doesNotMatch(cpp, /syn-comment">#39/);
  const py = highlight('s = "a # b"  # real\nx = 7 // 2', 'python');
  assert.match(py, /<span class="syn-string">&quot;a # b&quot;<\/span>/);
  assert.match(py, /<span class="syn-comment"># real<\/span>/);
  assert.doesNotMatch(py, /syn-comment">\/\//);
});
test('malformed saved progress falls back to defaults instead of breaking startup', () => {
  const h = harness({
    player: null,
    name: 5,
    color: 'red;background:url(x)',
    mission: 9999,
    completed: [],
    projects: { 0: { devices: 'bad', lab: { evidence: 'bad' } } },
    locationProgress: { kyoto: { completed: null }, broken: 7 },
  });
  assert.equal(h.api.state.name, 'Technician');
  assert.equal(h.api.state.mission, 0);
  assert.equal(h.api.project().devices.length, 0);
  assert.equal(h.api.labState().evidence.length, 0);
  assert.equal(h.api.state.locationProgress.broken, undefined);
  assert.equal(Object.keys(h.api.state.locationProgress.kyoto.projects).length, 0);
});
test('fault repairs do not count as quests and advanced completions use their own key', () => {
  const state = {
    completed: { 0: {}, 'fault:ground': {} },
    locationProgress: {
      kyoto: { completed: { 'advanced:1': { xp: 10 }, 'fault:pin': { xp: 40 } } },
    },
  };
  assert.equal(completedQuestCount(state), 2);
  assert.deepEqual(progressForLocation(state, 'kyoto'), {
    completed: 1,
    total: missions.length * 2,
    xp: 10,
  });
  const h = harness();
  assert.equal(h.api.missionKey(3), '3');
});
test('the interact shortcut is ignored while a dialog is open', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.switchTab('code');
  h.document.getElementById('modal').showModal();
  h.document.listeners.keydown({ key: 'e', target: { tagName: 'BUTTON' }, preventDefault() {} });
  assert.ok(h.document.getElementById('codeInput'));
});
test('arriving at a room brings its resident to chat; afterwards E installs devices there', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.switchTab('code');
  h.api.enterArea('Bedroom');
  assert.equal(h.api.getConversation()?.key, 'section:Bedroom');
  h.document.getElementById('modal').close();
  h.api.interact();
  assert.equal(h.api.getConversation(), null);
  assert.equal(h.api.getTab(), 'inventory');
  // The visit is under way, so a step within the room does not open the chat again.
  h.api.move('left', 0.55);
  assert.equal(h.api.getConversation(), null);
});
test('T talks to the resident at an install point, where E installs instead', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.enterArea('Bedroom');
  const key = (k) =>
    h.document.listeners.keydown({ key: k, target: { tagName: 'DIV' }, preventDefault() {} });
  key('t');
  assert.equal(h.api.getConversation()?.key, 'section:Bedroom');
});
test('resident name tags lift clear of room buttons, or hide, so rooms stay clickable', () => {
  const h = harness();
  const el = (kind) => ({
    offsetWidth: 80,
    offsetHeight: 20,
    classList: { contains: (c) => c === kind },
    style: {},
  });
  const room = { el: el('area-marker'), x: 100, y: 100, visible: true, priority: 0 },
    // Stands on the room button: moved clear of it, still visible.
    resident = { el: el('npc'), x: 100, y: 105, visible: true, priority: 3 },
    // Surrounded on every side by room buttons: hidden rather than covering them.
    boxedIn = { el: el('npc'), x: 400, y: 300, visible: true, priority: 3 },
    walls = [];
  for (let x = 160; x <= 640; x += 40)
    for (let y = 180; y <= 420; y += 12)
      walls.push({ el: el('area-marker'), x, y, visible: true, priority: 0 });
  h.api.declutterLabels([resident, room, boxedIn, ...walls]);
  assert.equal(room.el.style.visibility, 'visible');
  assert.equal(resident.el.style.visibility, 'visible');
  assert.notEqual(resident.el.style.top ?? '105px', '105px');
  assert.equal(boxedIn.el.style.visibility, 'hidden');
  assert.ok(walls.every((w) => w.el.style.visibility === 'visible'));
});
test('in a view of the whole town only the names near the technician or the pointer are shown', () => {
  const label = (x, quiet) => {
    const classes = new Set();
    return {
      el: {
        classList: {
          contains: (c) => classes.has(c),
          toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
        },
      },
      x,
      y: 0,
      visible: true,
      priority: 3,
      quiet,
    };
  };
  const near = label(10, true),
    far = label(500, true),
    room = label(5, 'pointed'),
    named = label(600, false),
    all = [near, far, room, named],
    dots = () => all.map((l) => l.el.classList.contains('is-dot'));
  nameNearLabels(all, { from: { x: 0, y: 0 }, count: 1 });
  assert.deepEqual(dots(), [false, true, true, false]);
  nameNearLabels(all, { from: { x: 0, y: 0 }, count: 1, pointer: { x: 490, y: 0 } });
  assert.deepEqual(dots(), [false, false, true, false], 'the one pointed at is named too');
  assert.equal(far.pinned, true, 'and stays where it is, so a click lands on it');
  nameNearLabels(all, { count: 1, pointer: { x: 4, y: 0 } });
  assert.deepEqual(dots(), [true, true, false, false], 'a room waits for the pointer');
});
test('a building with no room for its name stays on the map as a dot that can be clicked', () => {
  const h = harness();
  const element = (width) => {
    const classes = new Set(['world-device-target', 'community-building-target']);
    return {
      offsetWidth: width,
      offsetHeight: 24,
      style: {},
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
      },
    };
  };
  // Named, because the technician is near it, in a gap only a dot fits.
  const label = (quiet) => ({
    el: element(97),
    x: 100,
    y: 100,
    visible: true,
    priority: 1.5,
    maxDisplacement: 96,
    essential: true,
    quiet,
  });
  const blocked = [
    { left: -400, right: 80, top: -400, bottom: 400 },
    { left: 120, right: 600, top: -400, bottom: 400 },
  ];
  const house = label(true);
  h.api.declutterLabels([house], { blocked });
  assert.equal(house.el.classList.contains('is-dot'), true);
  assert.equal(house.el.style.visibility, 'visible');
  assert.notEqual(house.el.style.opacity, '0');
  assert.notEqual(house.el.style.pointerEvents, 'none');
  // The quest's own building is always named, or waits out of sight for the keyboard.
  const quest = label(false);
  h.api.declutterLabels([quest], { blocked });
  assert.equal(quest.el.classList.contains('is-dot'), false);
  assert.equal(quest.el.style.pointerEvents, 'none');
});
test('several device labels at one installation point fan out and all stay visible', () => {
  const h = harness();
  const el = () => ({
    offsetWidth: 90,
    offsetHeight: 20,
    classList: { contains: (c) => c === 'world-device-target' },
    style: {},
  });
  const devices = [1, 2, 3, 4, 5].map(() => ({
    el: el(),
    x: 300,
    y: 200,
    visible: true,
    priority: 4,
  }));
  h.api.declutterLabels(devices);
  assert.ok(devices.every((d) => d.el.style.visibility === 'visible'));
  const spots = devices.map(
    (d) => (d.el.style.left ?? '300px') + ',' + (d.el.style.top ?? '200px'),
  );
  assert.equal(new Set(spots).size, 5, 'no two labels share a spot');
});
test('the editor suggests names, Enter accepts while the list is open and indents otherwise', () => {
  const h = harness();
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  const type = (value) => {
    input.value = value;
    input.selectionStart = input.selectionEnd = value.length;
    input.dispatchEvent({ type: 'input' });
  };
  const key = (k) => {
    const e = { type: 'keydown', key: k, preventDefault() {} };
    input.dispatchEvent(e);
    return e;
  };
  type('void loop() {\n  digi');
  assert.equal(input.attrs['aria-expanded'], 'true');
  key('ArrowDown');
  assert.equal(key('Enter').assistHandled, true);
  assert.equal(input.value, 'void loop() {\n  digitalWrite()');
  assert.equal(input.attrs['aria-expanded'], 'false');
  // With the list closed, Enter is the editor’s own: a new, indented line.
  type('void loop() {');
  assert.equal(key('Enter').assistHandled, undefined);
  assert.match(input.value, /\{\n {2}/);
  // Suggestions can be turned off in Settings.
  h.api.state.codeSuggestions = false;
  type('void loop() {\n  digi');
  assert.equal(input.attrs['aria-expanded'], 'false');
});
test('Tab indents in the editor until Escape releases focus', () => {
  const h = harness();
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value = '';
  let prevented = false;
  input.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault: () => (prevented = true) });
  assert.equal(prevented, true);
  assert.equal(input.value, '  ');
  prevented = false;
  input.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
  input.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault: () => (prevented = true) });
  assert.equal(prevented, false);
});
test('editor shortcuts format code, split braces and step back on a closing brace', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  let input = h.document.getElementById('codeInput');
  input.value = 'void setup(){pinMode(2,OUTPUT);}\nvoid loop() {}';
  input.dispatchEvent({ type: 'input' });
  input.dispatchEvent({
    type: 'keydown',
    key: 'F',
    shiftKey: true,
    altKey: true,
    preventDefault() {},
  });
  assert.equal(h.api.code(), 'void setup() { pinMode(2, OUTPUT); }\nvoid loop() {}\n');
  input = h.document.getElementById('codeInput');
  input.value = 'void loop() {}';
  input.selectionStart = input.selectionEnd = input.value.indexOf('}');
  input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
  assert.equal(input.value, 'void loop() {\n  \n}');
  input.value = 'void loop() {\n  if (x) {\n    ';
  input.selectionStart = input.selectionEnd = input.value.length;
  input.dispatchEvent({ type: 'keydown', key: '}', preventDefault() {} });
  assert.equal(input.value, 'void loop() {\n  if (x) {\n  }');
});
test('a runtime error line is marked in the editor until the code changes', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value = 'void setup() {}\nvoid loop() {\n  int x = unknown;\n}';
  input.dispatchEvent({ type: 'input' });
  h.document.getElementById('runBtn').click();
  const lines = h.document.getElementById('highlight').innerHTML.split('class="code-line');
  assert.match(lines[3], /^ error-line/);
  input.value += ' ';
  input.dispatchEvent({ type: 'input' });
  assert.doesNotMatch(h.document.getElementById('highlight').innerHTML, /error-line/);
});

test('running a program feeds the serial plotter, which Clear and a new run reset', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.switchTab('code');
  h.api.run();
  for (let i = 0; i < 3; i++) h.advanceTimer();
  const samples = h.api.getPlotSamples();
  assert.ok(samples.length >= 3);
  const ldr = h.api.project().devices.find((d) => d.id === 'ldr');
  assert.ok(samples.every((s) => s.inputs[ldr.pin] !== undefined));
  assert.equal(h.document.getElementById('plotEmpty').hidden, true);
  h.document.getElementById('plotClear').click();
  assert.equal(h.api.getPlotSamples().length, 0);
  h.advanceTimer();
  h.api.run();
  assert.equal(h.api.getPlotSamples().length, 1);
});
test('code checks appear under the editor, jump to the code, and clear when fixed', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  // A program that reads the sensor, so a mis-numbered pin matters.
  h.api.loadExample();
  const ldr = h.api.project().devices.find((d) => d.id === 'ldr');
  let input = h.document.getElementById('codeInput');
  const code = h.api.code().replace('lightPin = ' + ldr.pin, 'lightPin = 33');
  assert.notEqual(code, h.api.code());
  input.value = code;
  input.dispatchEvent({ type: 'input' });
  const summary = h.document.getElementById('diagSummary');
  assert.equal(summary.hidden, false);
  assert.match(summary.textContent, /1 warning/);
  assert.match(
    h.document.getElementById('diagList').innerHTML,
    /lightPin \(GPIO 33\) isn&#39;t connected/,
  );
  input.selectionStart = input.selectionEnd = 0;
  input.dispatchEvent({ type: 'keydown', key: 'F8', preventDefault() {} });
  assert.equal(input.value.slice(input.selectionStart, input.selectionEnd), 'lightPin');
  assert.equal(h.document.getElementById('diagMessage').hidden, false);
  assert.match(h.document.getElementById('diagMessage').innerHTML, /Light sensor \(GPIO 34\)/);
  assert.match(h.document.getElementById('highlight').innerHTML, /diag-warning">lightPin</);
  input.value = code.replace('lightPin = 33', 'lightPin = ' + ldr.pin);
  input.dispatchEvent({ type: 'input' });
  assert.equal(h.document.getElementById('diagSummary').hidden, true);
  assert.doesNotMatch(h.document.getElementById('highlight').innerHTML, /diag-/);
});
test('importing an exported project restores it without granting rewards and backs up existing work', async () => {
  const author = harness();
  installAndWire(author, 0);
  author.api.loadExample();
  author.api.testSolution();
  assert.equal(author.api.getPassed(), true);
  const manifest = author.api.exportManifest(),
    bytes = zipFiles(
      projectFiles({
        name: 'Ari',
        language: manifest.language,
        board: manifest.board,
        code: manifest.code[manifest.language],
        devices: manifest.devices,
        mission: author.api.mission(),
        results: manifest.results,
        lab: manifest.lab,
        location: 'Original home',
        manifest,
      }),
    );
  const reviewer = harness();
  installAndWire(reviewer, 0);
  reviewer.api.switchTab('code');
  const mine = reviewer.api.code() + '\n// mine';
  reviewer.api.project().code.cpp = mine;
  const plan = await reviewer.api.previewImport(bytes, 'ari.zip');
  assert.equal(plan.technician, 'Technician');
  const body = reviewer.document.getElementById('modalBody').innerHTML;
  assert.match(body, /Light the Path/);
  assert.match(body, /replaces your current work/);
  assert.match(body, /\d+ of \d+ passed/);
  reviewer.document.getElementById('confirmImport').click();
  assert.equal(reviewer.api.code(), manifest.code.cpp);
  assert.deepEqual(
    reviewer.api.project().devices.map((d) => [d.id, d.pin]),
    manifest.devices.map((d) => [d.id, d.pin]),
  );
  assert.equal(reviewer.api.state.xp, 0);
  assert.equal(Object.keys(reviewer.api.state.completed).length, 0);
  const backup = Object.entries(reviewer.api.state.projects).find(([k]) =>
    k.startsWith('0~backup-'),
  );
  assert.equal(backup[1].code.cpp, mine);
  const entry = reviewer.api.labState().evidence.at(-1);
  assert.equal(entry.type, 'import');
  assert.equal(entry.file, 'ari.zip');
  reviewer.api.testSolution();
  assert.equal(reviewer.api.getPassed(), true);
  assert.equal(reviewer.api.state.xp, 100);
  assert.equal(reviewer.api.state.completed[0].imported, true);
});
test('importing a project for another quest at the same place opens it in that quest', async () => {
  const author = harness();
  installAndWire(author, 1);
  author.api.loadExample();
  const manifest = author.api.exportManifest(),
    bytes = zipFiles(
      projectFiles({
        name: 'Ari',
        language: manifest.language,
        board: manifest.board,
        code: manifest.code[manifest.language],
        devices: manifest.devices,
        mission: author.api.mission(),
        results: manifest.results,
        lab: manifest.lab,
        location: 'Original home',
        manifest,
      }),
    );
  const student = harness();
  installAndWire(student, 0);
  const mine = student.api.code() + '\n// my quest 1 work';
  student.api.project().code.cpp = mine;
  await student.api.previewImport(bytes, 'ari.zip');
  student.document.getElementById('confirmImport').click();
  assert.equal(student.api.state.mission, 1, 'Opens the imported quest');
  assert.equal(student.api.code(), manifest.code.cpp);
  assert.equal(student.api.state.projects[0].code.cpp, mine, 'Quest 1 work stays in its slot');
  assert.ok(
    !Object.keys(student.api.state.projects).some((k) => k.startsWith('0~backup-')),
    'Nothing in quest 1 was replaced',
  );
});
test('a tab stops saving once another tab saves newer progress', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.state.xp = 50;
  h.document.getElementById('connectAll').click();
  const newer = JSON.stringify({ ...JSON.parse(h.storage.get('iotquest-v1')), xp: 900 });
  h.storage.set('iotquest-v1', newer);
  h.windowEvent('storage', { key: 'iotquest-v1', newValue: newer });
  h.api.state.xp = 60;
  h.api.switchTab('code');
  h.document.getElementById('connectAll')?.click();
  h.api.selectMission(1);
  assert.equal(h.storage.get('iotquest-v1'), newer, "The other tab's progress is kept");
  assert.match(h.document.getElementById('saved').textContent, /another tab/);
});
test('the test copy at /dev/ starts from the main progress but never saves over it', () => {
  const main = { xp: 321, theme: 'dark' };
  const h = harness(main, { channel: 'dev' });
  assert.equal(h.api.state.xp, 321, 'Starts from the main site progress');
  installAndWire(h, 0);
  h.api.state.xp = 400;
  h.document.getElementById('connectAll').click();
  assert.equal(h.storage.get('iotquest-v1'), JSON.stringify(main), 'Main progress untouched');
  assert.equal(JSON.parse(h.storage.get('iotquest-dev-v1')).xp, 400);
  // Another main-site tab saving does not make the test copy stale, and the reverse.
  h.windowEvent('storage', { key: 'iotquest-v1', newValue: '{}' });
  assert.doesNotMatch(h.document.getElementById('saved').textContent, /another tab/);
});
test('saved test evidence keeps full copies only for the latest runs', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  for (let i = 0; i < 8; i++) h.api.testSolution();
  const tests = h.api.labState().evidence.filter((e) => e.type === 'test');
  assert.equal(tests.length, 8);
  assert.equal(tests.filter((e) => e.code).length, 5, 'Latest five keep code and wiring');
  assert.ok(tests[0].results.every((r) => Object.keys(r).join() === 'name,pass'));
  assert.equal(tests[0].passed, true);
});
test('a rejected import explains why and leaves the project untouched', async () => {
  const h = harness();
  installAndWire(h, 0);
  const before = JSON.stringify(h.api.project());
  assert.equal(await h.api.previewImport(new TextEncoder().encode('nope'), 'x.zip'), null);
  assert.match(h.document.getElementById('modalBody').innerHTML, /not a ZIP/);
  assert.equal(JSON.stringify(h.api.project()), before);
});

test('pages load every asset by relative path so the site works under a sub-path', async () => {
  const { readdir } = await import('node:fs/promises');
  for (const file of (await readdir('public', { recursive: true })).filter(
    (f) => /\.(html|js|css)$/.test(f) && !f.startsWith('vendor/'),
  )) {
    const text = await readFile('public/' + file, 'utf8');
    assert.doesNotMatch(
      text,
      /(?:src|href)="\/(?!\/)|(?:fetch|Worker)\(\s*['"`]\/(?!\/)|url\(\s*['"]?\/(?!\/)/,
      file + ' uses a root-absolute path',
    );
  }
});
test('spot the bugs: flag lines, check, fix and pass the tests for XP once', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  installAndWire(h, 0);
  h.api.switchTab('tests');
  // Finished code is shown only after the student has solved the quest themselves.
  h.document.getElementById('huntBtn').click();
  assert.equal(h.api.getActiveFault(), null);
  assert.equal(h.document.getElementById('debugBtn'), null);
  h.api.state.completed[0] = { xp: 0 };
  h.api.switchTab('tests');
  assert.ok(h.document.getElementById('debugBtn'));
  h.document.getElementById('huntBtn').click();
  const hunt = h.api.project().hunt;
  assert.equal(hunt.bugs.length, 3);
  assert.equal(h.document.getElementById('codeInput').readOnly, true);
  assert.equal(h.document.getElementById('huntBanner').hidden, false);
  assert.equal(h.document.getElementById('diagSummary').hidden, true);
  const input = h.document.getElementById('codeInput'),
    caretAt = (line) =>
      input.value
        .split('\n')
        .slice(0, line - 1)
        .join('\n').length + 1;
  for (const line of [hunt.bugs[0].line, hunt.bugs[1].line, 1]) {
    input.selectionStart = input.selectionEnd = caretAt(line);
    h.document.getElementById('flagLine').click();
  }
  assert.match(h.document.getElementById('highlight').innerHTML, /hunt-flag/);
  h.document.getElementById('checkHunt').click();
  assert.deepEqual(hunt.score, { found: 2, total: 3, wrong: [1], perfect: false });
  assert.match(h.document.getElementById('huntBanner').innerHTML, /Found 2 of 3/);
  assert.match(h.document.getElementById('highlight').innerHTML, /hunt-missed/);
  assert.equal(h.api.labState().evidence.at(-1).type, 'bughunt');
  h.api.testSolution();
  assert.equal(h.api.getPassed(), false);
  const m = h.api.getActiveFault().mission;
  h.api.project().code.cpp = program(m, 'cpp', h.api.project().devices, true);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.state.xp, 40);
  // Only the quest solved beforehand counts; a hunt is not a quest.
  assert.equal(completedQuestCount(h.api.state), 1);
  h.api.testSolution();
  assert.equal(h.api.state.xp, 40);
});
test('Explain adds and removes comments without invalidating test results', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  h.api.switchTab('code');
  h.document.getElementById('explainBtn').click();
  assert.match(h.api.code(), /\/\/ » /);
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.document.getElementById('explainBtn').textContent, 'Hide explanations');
  h.document.getElementById('explainBtn').click();
  assert.doesNotMatch(h.api.code(), /» /);
});
test('bug hunts cannot be short-circuited and follow the board, roles and free build', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  installAndWire(h, 0);
  h.api.startBugHunt();
  const buggy = h.api.code();
  // Worked example, Reset and Format would give away or erase the answers while spotting.
  h.api.loadExample();
  h.document.getElementById('resetCode').click();
  h.document.getElementById('formatBtn').click();
  assert.equal(h.api.code(), buggy);
  assert.equal(h.api.state.xp, 0);
  // Roles: only the Programmer may flag or check.
  h.api.labState().coopEnabled = true;
  h.api.labState().role = 'Installer';
  h.api.switchTab('code');
  h.document.getElementById('flagLine').click();
  assert.equal(h.api.project().hunt.flagged.length, 0);
  h.api.labState().coopEnabled = false;
  // Free build leaves the hunt.
  h.document.getElementById('freeBtn').click();
  assert.equal(h.api.getActiveFault(), null);
  h.document.getElementById('freeBtn').click();
  // A hunt started on another board uses that board's pins.
  h.api.changeBoard('Raspberry Pi Pico');
  h.api.startBugHunt();
  assert.deepEqual(validate(h.api.project().devices, 'Raspberry Pi Pico'), []);
});
test('code being checked in Spot the bugs cannot be edited', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.startBugHunt();
  h.api.switchTab('code');
  const before = h.api.code(),
    input = h.document.getElementById('codeInput');
  assert.equal(input.readOnly, true);
  input.value = '\n' + before;
  input.dispatchEvent({ type: 'input' });
  assert.equal(h.api.code(), before, 'Line numbers of the flagged bugs stay put');
  assert.equal(input.value, before);
});
test('bug hunt XP is awarded once per mission across languages', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  installAndWire(h, 0);
  for (const language of ['cpp', 'python']) {
    h.api.state.language = language;
    h.api.startBugHunt();
    const m = h.api.getActiveFault().mission;
    h.api.project().code[language] = program(m, language, h.api.project().devices, true);
    h.api.testSolution();
    assert.equal(h.api.getPassed(), true, language);
    h.api.exitFault();
  }
  assert.equal(h.api.state.xp, 40);
});
test('after fixing starts, result line numbers are dropped and Explain stops a running program', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  installAndWire(h, 0);
  h.api.startBugHunt();
  const input = h.document.getElementById('codeInput');
  input.selectionStart = input.selectionEnd = 0;
  h.document.getElementById('flagLine').click();
  h.document.getElementById('checkHunt').click();
  assert.match(h.document.getElementById('huntBanner').innerHTML, /· Ln \d+/);
  const editor = h.document.getElementById('codeInput');
  editor.value = editor.value + '\n';
  editor.dispatchEvent({ type: 'input' });
  assert.doesNotMatch(h.document.getElementById('huntBanner').innerHTML, /· Ln \d+/);
  h.api.exitFault();
  h.api.loadExample();
  h.api.run();
  assert.equal(h.api.getRunning(), true);
  h.api.switchTab('code');
  h.document.getElementById('explainBtn').click();
  assert.equal(h.api.getRunning(), false);
});
test('the conditions panel shows only what the quest sensors read, unless all are explored', async () => {
  const h = harness();
  const shown = () =>
    h.document
      .querySelectorAll('[data-env]')
      .map((el) => el.dataset.env)
      .sort();
  h.api.selectMission(1); // Welcome Home: motion sensor only
  assert.deepEqual(shown(), ['motion']);
  h.api.state.freeExploration = true;
  await h.api.enterLocation('kyoto');
  h.api.selectMission(5); // Protect the Courtyard Pump: water level and soil
  assert.deepEqual(shown(), ['soil', 'tank']);
  assert.match(h.document.getElementById('conditionsNote').textContent, /this quest’s sensors/);
  h.document.getElementById('moreConditions').onclick();
  assert.ok(shown().includes('outdoorTemp') && shown().includes('pond'));
  h.document.getElementById('moreConditions').onclick();
  assert.deepEqual(shown(), ['soil', 'tank']);
});

test('the World / Split / Code layout is saved and opening a workbench tab brings the bench back', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.setLayout('world');
  assert.equal(h.document.getElementById('adventureScreen').dataset.layout, 'world');
  assert.equal(JSON.parse(h.storage.get('iotquest-v1')).layout, 'world');
  h.api.switchTab('wiring');
  assert.equal(h.api.state.layout, 'split');
  h.api.setLayout('code');
  h.api.setLayout('nonsense');
  assert.equal(h.api.state.layout, 'split');
  assert.equal(
    harness({ layout: 'code' }).document.getElementById('adventureScreen').dataset.layout,
    'code',
  );
});

test('the world/workbench divider resizes by keyboard, is clamped and saved', () => {
  const h = harness();
  const handle = h.document.getElementById('splitHandle');
  assert.equal(handle.attrs['aria-valuenow'], '60');
  handle.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 65);
  handle.dispatchEvent({ type: 'keydown', key: 'End', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 85);
  handle.ondblclick();
  assert.equal(h.api.state.worldShare, 60);
  handle.dispatchEvent({ type: 'keydown', key: 'Home', preventDefault() {} });
  assert.equal(JSON.parse(h.storage.get('iotquest-v1')).worldShare, 25);
  assert.equal(
    harness({ worldShare: 500 }).document.getElementById('splitHandle').attrs['aria-valuenow'],
    '85',
  );
});
test('wide screens use a vertical divider and left/right keys to resize the scene', () => {
  const h = harness(null, { wideScreen: true });
  const handle = h.document.getElementById('splitHandle');
  assert.equal(handle.attrs['aria-orientation'], 'vertical');
  handle.dispatchEvent({ type: 'keydown', key: 'ArrowRight', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 65);
  handle.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 60);
  handle.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 60);
});
test('the Day / Night switch sets the light, leaves live weather and moves the daily-cycle clock', async () => {
  const h = harness();
  h.api.state.travelScreen = false;
  const toggle = h.document.getElementById('dayNightToggle');
  toggle.click();
  assert.equal(h.api.state.env.light, 4);
  assert.equal(h.document.getElementById('dayLabel').textContent, 'Nighttime');
  assert.equal(toggle.attrs['aria-pressed'], 'true');
  for (let i = 0; i < 5; i++) h.advanceTimer();
  assert.ok(h.api.state.env.light < 44, 'night holds while time passes');
  toggle.click();
  assert.equal(h.api.state.env.light, 85);
  assert.equal(h.document.getElementById('dayLabel').textContent, 'Daytime');
  // At a destination with live weather, the switch moves to Practice Weather first.
  h.api.state.freeExploration = true;
  await h.api.enterLocation('kyoto');
  h.api.setWeatherMode('live');
  h.document.getElementById('dayNightToggle').click();
  assert.equal(h.api.state.weatherMode, 'practice');
  assert.equal(h.api.state.env.light, 4);
  // The clock moves with the switch (and the accelerated daily cycle follows it).
  h.api.setClockSpeed(60);
  const lab = h.api.labState(),
    hour = () => Math.round((lab.startHour + lab.elapsedMs / 3600000) % 24) % 24;
  for (let i = 0; i < 2; i++) {
    h.document.getElementById('dayNightToggle').click();
    const night = h.document.getElementById('dayLabel').textContent === 'Nighttime';
    assert.equal(hour(), night ? 22 : 12);
  }
});

test('the guide walks through the program step by step and checks the student’s code', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const coach = () => h.document.getElementById('coach'),
    input = h.document.getElementById('codeInput'),
    pin = (id) => h.api.project().devices.find((d) => d.id === id).pin,
    type = (text) => {
      input.value = h.api.code() + text;
      input.dispatchEvent({ type: 'input' });
      h.api.renderCoach();
    };
  // No code is provided: only the title and goal as comments.
  assert.ok(
    h.api
      .code()
      .split('\n')
      .every((l) => !l.trim() || l.startsWith('//')),
  );
  assert.equal(coach().hidden, false);
  assert.match(coach().innerHTML, /Step 1 of 6 · Name your pins/);
  assert.match(coach().innerHTML, /const int lightPin = ____;/);
  h.document.getElementById('coachHint').click();
  assert.match(coach().innerHTML, /Hint 1/);
  type('const int lightPin = ' + pin('ldr') + ';\nconst int ledPin = ' + pin('led') + ';\n');
  assert.match(coach().innerHTML, /coach-status ok/);
  h.document.getElementById('coachNext').click();
  assert.match(coach().innerHTML, /Step 2 of 6 · Write setup\(\)/);
  assert.match(coach().innerHTML, /coach-status wait/);
  type('\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(ledPin, OUTPUT);\n}\n');
  assert.match(coach().innerHTML, /setup\(\) prepares the board/);
  h.document.getElementById('coachNext').click();
  assert.match(coach().innerHTML, /Write loop\(\)/);
  const body = '  int light = analogRead(lightPin);\n';
  type('\nvoid loop() {\n' + body + '  delay(200);\n}\n');
  h.document.getElementById('coachNext').click();
  assert.match(coach().innerHTML, /Read the light sensor/);
  assert.match(coach().innerHTML, /The reading is stored in/);
  h.document.getElementById('coachNext').click();
  assert.match(coach().innerHTML, /Switch the path lights/);
  assert.match(coach().innerHTML, /ON when the light reading is below 1800/);
  assert.match(coach().innerHTML, /should be ON, but it is OFF/);
  input.value = h.api
    .code()
    .replace(
      body,
      body +
        '  if (light < 1800) {\n    digitalWrite(ledPin, HIGH);\n  } else {\n    digitalWrite(ledPin, LOW);\n  }\n',
    );
  input.dispatchEvent({ type: 'input' });
  h.api.renderCoach();
  assert.match(coach().innerHTML, /Correct in every scenario/);
  h.document.getElementById('coachNext').click();
  // The student's own program passes the quest.
  h.document.getElementById('coachTest').click();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  // The guide can be hidden and brought back.
  h.api.switchTab('code');
  h.document.getElementById('coachBtn').click();
  assert.equal(coach().hidden, true);
  h.document.getElementById('coachBtn').click();
  assert.equal(coach().hidden, false);
});

test('students hand in a progress report with their quests, attempts and hints', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  h.document.getElementById('coachHint').click();
  assert.equal(h.api.project().coach.cpp.hints.pins, 1, 'hints are saved with the project');
  h.api.testSolution();
  h.api.switchTab('export');
  assert.ok(h.document.getElementById('downloadProgress'));
  // A name is required.
  assert.equal(h.api.downloadProgress('  ', '7B'), false);
  const report = h.api.downloadProgress('Amira', '7B');
  assert.equal(h.api.state.reportName, 'Amira');
  assert.equal(h.api.state.classCode, '7B');
  const first = report.quests[0];
  assert.equal(first.title, 'Light the Path');
  assert.equal(first.status, 'started');
  assert.equal(first.attempts, 1);
  assert.equal(first.hints, 1);
  assert.equal(first.stuck, 'Name your pins');
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.downloadProgress('Amira', '7B').quests[0].status, 'passed');
});

test('after passing, students check their understanding and earn XP for right first tries', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.testSolution();
  const xp = h.api.state.xp,
    box = () => h.document.getElementById('understanding');
  h.api.switchTab('tests');
  assert.match(box().innerHTML, /Check your understanding/);
  assert.match(box().innerHTML, /Question 1 of 3/);
  assert.match(box().innerHTML, /“At threshold”/);
  const questions = understandingQuestions(h.api.mission(), 'cpp', h.api.project().devices);
  let current = 0;
  const pick = (text) => {
    const i = questions[current].choices.findIndex((c) => c.text.includes(text));
    h.document
      .querySelectorAll('[data-u-choice]')
      .find((b) => b.attrs['data-u-choice'] === String(i))
      .click();
  };
  pick('ON');
  assert.match(box().innerHTML, /Not quite\./);
  assert.match(box().innerHTML, /less than/);
  assert.equal(h.document.getElementById('understandNext'), null, 'try again before moving on');
  pick('OFF');
  assert.match(box().innerHTML, /Correct\./);
  assert.equal(h.api.state.xp, xp, 'no XP after a wrong first try');
  h.document.getElementById('understandNext').click();
  current++;
  pick('0 to 4095');
  assert.equal(h.api.state.xp, xp + 10);
  h.document.getElementById('understandNext').click();
  current++;
  pick('The number 1800');
  h.document.getElementById('understandNext').click();
  assert.match(box().innerHTML, /got <strong>2 of 3<\/strong> right first time/);
  const q = h.api.downloadProgress('Amira', '7B').quests[0];
  assert.deepEqual([q.understood, q.understandAnswered, q.understandTotal], [2, 3, 3]);
  // Answers are saved: coming back shows the results, not the questions again.
  h.api.switchTab('code');
  h.api.switchTab('tests');
  assert.match(box().innerHTML, /2 of 3/);
});

test('regressions: Explain on an empty editor and Reset restarting the guide', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const before = h.api.code();
  h.document.getElementById('explainBtn').click();
  assert.equal(h.api.code(), before, 'nothing added to a comments-only editor');
  const input = h.document.getElementById('codeInput'),
    pin = (id) => h.api.project().devices.find((d) => d.id === id).pin;
  input.value =
    before + 'const int lightPin = ' + pin('ldr') + ';\nconst int ledPin = ' + pin('led') + ';\n';
  input.dispatchEvent({ type: 'input' });
  h.api.renderCoach();
  h.document.getElementById('coachNext').click();
  assert.match(h.document.getElementById('coach').innerHTML, /Write setup\(\)/);
  h.document.getElementById('resetCode').click();
  assert.match(h.document.getElementById('coach').innerHTML, /Step 1 of 6 · Name your pins/);
});

test('resident chat accepts safe typed questions and starts a chosen request without granting progress', () => {
  const h = harness();
  h.document.getElementById('resident').click();
  assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with Maya');
  assert.ok(h.document.getElementById('modal').open);
  const question = h.document
    .querySelectorAll('[data-chat-question]')
    .find((b) => b.dataset.chatQuestion === 'What will I see animated?');
  question.click();
  assert.match(h.document.getElementById('modalBody').innerHTML, /lights glow/);
  h.document.getElementById('chatInput').value = '<img src=x onerror=alert(1)>';
  h.document.getElementById('chatForm').onsubmit({ preventDefault() {} });
  assert.match(h.document.getElementById('modalBody').innerHTML, /&lt;img/);
  assert.doesNotMatch(h.document.getElementById('modalBody').innerHTML, /<img src=x/);
  h.document
    .querySelectorAll('[data-chat-request]')
    .find((b) => b.dataset.chatRequest === '2')
    .click();
  h.document.getElementById('startChatQuest').click();
  assert.equal(h.api.state.mission, 2);
  assert.equal(h.document.getElementById('modal').open, false);
  assert.equal(h.api.state.xp, 0);
  assert.equal(Object.keys(h.api.state.completed).length, 0);
  assert.equal(h.api.project().devices.length, 0);
});
test('pressing E near a resident opens their chat and typing does not move the technician', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.state.player = { x: 70, y: 51 };
  h.document.listeners.keydown({ key: 'e', target: { tagName: 'BUTTON' }, preventDefault() {} });
  assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with Maya');
  const before = { ...h.api.state.player };
  h.document.listeners.keydown({ key: 'w', target: { tagName: 'INPUT' }, preventDefault() {} });
  h.api.move('up', 1);
  assert.deepEqual({ ...h.api.state.player }, before);
});
test('regional conversations use the destination resident names and requests', () => {
  const h = harness();
  h.api.enterLocation('kyoto');
  h.document.getElementById('resident').click();
  assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with Akari');
  assert.equal(h.document.getElementById('resident').attrs['aria-label'], 'Talk to Akari');
  h.document.getElementById('startChatQuest').click();
  assert.equal(h.api.mission().resident, 'Akari');
  assert.equal(h.api.state.activeLocation, 'kyoto');
});

test('walking into a room with an unfinished request brings its resident to chat, until the technician walks on', () => {
  const h = harness();
  h.api.state.travelScreen = false;
  h.api.state.player = { x: 77, y: 67 };
  h.api.move('up', 0.5);
  // The plant beds' requests are Maya's: she comes to the technician about them, and says she
  // looks after them.
  assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with Maya');
  assert.match(h.document.getElementById('modalBody').innerHTML, /I look after the plant beds/);
  assert.match(h.document.getElementById('modalBody').innerHTML, /Plant beds/);
  assert.ok(
    h.document
      .querySelectorAll('[data-chat-request]')
      .every((b) => missions[Number(b.dataset.chatRequest)].area === 'Plant beds'),
  );
  h.document.getElementById('modal').close();
  h.api.move('right', 0.5);
  assert.equal(h.document.getElementById('modal').open, false);
  h.api.state.player = { x: 77, y: 90 };
  h.api.move('right', 0.5);
  h.api.state.player = { x: 77, y: 67 };
  h.api.move('up', 0.5);
  assert.equal(h.document.getElementById('modal').open, true);
});
test('bedroom resident starts its dedicated quest and installs components in the bedroom', () => {
  const h = harness();
  h.document
    .querySelectorAll('[data-section-npc]')
    .find((b) => b.dataset.sectionNpc === 'section:Bedroom')
    .click();
  assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with Nina');
  h.document.getElementById('startChatQuest').click();
  assert.equal(h.api.mission().title, 'Bedroom Night Light');
  h.api.installDialog('ldr');
  h.document.getElementById('confirmInstall').click();
  assert.equal(h.api.project().devices[0].area, 'Bedroom');
  assert.equal(h.api.state.xp, 0);
});

test('factory uses the normal component installation, wiring, editor, run and assessment workflow', () => {
  const h = harness(),
    index = missions.findIndex((m) => m.communityQuest && m.communityType === 'factory');
  h.document.getElementById('communityProgram').click();
  assert.equal(h.api.state.mission, index);
  assert.equal(h.api.getTab(), 'inventory');
  for (const id of missions[index].ids) {
    h.api.installDialog(id);
    assert.equal(h.document.getElementById('installArea').value, 'Factory floor');
    h.document.getElementById('confirmInstall').click();
  }
  assert.ok(
    h.api.project().devices.every((d) => d.area === 'Factory floor' && !d.power && !d.ground),
  );
  h.api.run();
  assert.equal(h.api.getRunning(), false, 'Missing connections prevent running');
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.switchTab('code');
  h.api.project().code.cpp = program(missions[index], 'cpp', h.api.project().devices, true);
  h.api.renderCode();
  h.api.run();
  h.flushWorker();
  const conveyor = h.api.project().devices.find((d) => d.id === 'conveyor'),
    warning = h.api.project().devices.find((d) => d.id === 'warningLight');
  assert.equal(h.api.getOutputs()[conveyor.pin], 1);
  assert.equal(h.api.getOutputs()[warning.pin], 0);
  assert.ok(
    h.api.labState().resources.wh > 0.002,
    'Conveyor power contributes to the normal energy monitor',
  );
  h.api.state.env.vibration = 95;
  h.api.tick();
  h.flushWorker();
  assert.equal(h.api.getOutputs()[conveyor.pin], 0);
  assert.equal(h.api.getOutputs()[warning.pin], 1);
  h.api.stop(false);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.state.xp, 180);
  const factoryProject = h.api.project();
  h.api.selectMission(0);
  assert.notEqual(h.api.project(), factoryProject);
  h.api.selectMission(index);
  assert.equal(h.api.project(), factoryProject);
  assert.equal(factoryProject.devices.length, 4);
});

// Run building selection against the actual renderer/model, including the WebGL branch
// which the plain DOM harness cannot exercise on its own.
function attachRenderedWorld(h) {
  const noop = () => {},
    gl = new Proxy(
      {
        getShaderParameter: () => true,
        getProgramParameter: () => true,
        getAttribLocation: () => 0,
        getUniformLocation: () => 0,
      },
      { get: (o, key) => (key in o ? o[key] : noop) },
    );
  const canvas = {
    clientWidth: 960,
    clientHeight: 490,
    style: {},
    getContext: () => gl,
    addEventListener: noop,
    removeEventListener: noop,
  };
  const previous = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  let world;
  try {
    world = new World3D(canvas, {
      getState: () => ({
        devices: h.api.project().devices,
        outputs: h.api.getOutputs(),
        env: h.api.state.env,
        player: h.api.state.player,
        areas: h.api.allAreas(),
        color: '#547b5b',
        appearance: '🧑‍🔧',
        reduced: false,
        speed: 1,
        simClockMs: h.api.labState().elapsedMs,
        paused: h.api.labState().paused,
        running: h.api.getRunning(),
        communityMission: !!h.api.mission().communityQuest,
        placed: h.api.getPlaced(),
        placeProgress: h.api.placeProgress,
      }),
    });
  } finally {
    globalThis.requestAnimationFrame = previous;
  }
  h.api.attachWorld(world);
  return world;
}
test('paused 3D building and area clicks immediately place the technician and open every native project', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.api.labState().paused = true;
  // (The outdoor work areas have marks of their own there: see tests/iot-sites.test.mjs.)
  const buildings = world.model.community.areas.filter((a) => !a[3]?.civicSection && !a[3]?.site);
  for (const area of buildings) {
    h.document.getElementById('freeBtn').click();
    h.api.setLayout('world');
    h.api.changeView('world');
    world.render(0, 0.016);
    h.api.projectWorldLabels(world);
    const button = h.document
      .querySelectorAll('[data-community-building]')
      .find((b) => b.dataset.communityBuilding === area[3].communityType);
    assert.ok(button, area[0]);
    button.click();
    assert.equal(world.indoorArea, area[0]);
    assert.equal(h.api.mission().area, area[0]);
    assert.equal(h.api.state.layout, 'split');
    assert.equal(h.api.getTab(), 'inventory');
    const pos = toWorld(h.api.state.player),
      bounds = world.nativeAreaBounds();
    assert.ok(pos[0] >= bounds.minX && pos[0] <= bounds.maxX);
    assert.ok(pos[2] >= bounds.minZ && pos[2] <= bounds.maxZ);
    assert.equal(collides(pos[0], pos[2], world.model.colliders), false);
    assert.deepEqual(world.currentTarget, world.target, 'Camera immediately focuses the area');
    world.render(0, 0.016);
    const head = world.model.actors
      .find((a) => a.id === 'player')
      .parts.find((p) => p.shape === 'sphere' && p.local[1] === 1.27);
    assert.ok(Math.abs(head.pos[0] - pos[0]) < 0.001);
    assert.ok(Math.abs(head.pos[2] - pos[2]) < 0.001);
    assert.ok(world.project(head.pos).visible, 'Technician is visible at the selected workstation');
    h.document
      .querySelectorAll('[data-area]')
      .find((b) => b.dataset.area === area[0])
      .click();
    assert.equal(h.api.getTab(), 'inventory');
  }
});
test('3D factory selection installs real devices and saved student code drives its visible machinery', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.document.getElementById('communityProgram').click();
  const q = h.api.mission();
  for (const id of q.ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
    assert.equal(h.api.project().devices.at(-1).area, q.area);
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.switchTab('code');
  const source = program(q, 'cpp', h.api.project().devices, true);
  h.api.project().code.cpp = source;
  h.api.renderCode();
  h.api.run();
  h.flushWorker();
  world.render(0, 0.016);
  assert.equal(world.deviceObjects.length, q.ids.length);
  assert.equal(world.model.community.sim.outputs[7], 1, 'Student code enables conveyor');
  h.api.stop(false);
  const vibration = h.document
    .querySelectorAll('[data-env]')
    .find((el) => el.dataset.env === 'vibration');
  vibration.value = '95';
  vibration.dispatchEvent({ type: 'input' });
  assert.equal(h.api.project().sensorOverrides, undefined, 'Slider values are not saved');
  h.api.run();
  h.flushWorker();
  world.render(0.2, 0.016);
  assert.equal(world.model.community.sim.outputs[7], 0);
  assert.equal(world.model.community.warning.emission, 1);
  h.api.enterArea('Shop floor');
  assert.equal(h.api.project().devices.length, 0);
  h.api.enterArea(q.area);
  assert.equal(h.api.project().code.cpp, source);
  assert.equal(h.api.project().devices.length, q.ids.length);
});

test('free build installation in a new area keeps the free project and prevents duplicate devices', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.document.getElementById('freeBtn').click();
  const freeProject = h.api.project();
  freeProject.code.cpp = '// my free build';
  h.api.installDialog('conveyor');
  h.document.getElementById('installArea').value = 'Factory floor';
  const confirm = h.document.getElementById('confirmInstall');
  confirm.click();
  confirm.click();
  assert.equal(h.api.project(), freeProject);
  assert.equal(world.indoorArea, 'Factory floor');
  assert.equal(freeProject.code.cpp, '// my free build');
  assert.equal(freeProject.devices.length, 1);
  assert.equal(freeProject.devices[0].id, 'conveyor');
  assert.equal(freeProject.devices[0].area, 'Factory floor');
});

test('clicking a building in the overview keeps a running program and a free build', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.run();
  const quest = h.api.mission();
  h.api.selectCommunityBuilding('shop');
  assert.equal(h.api.mission(), quest, 'Running quest is kept');
  assert.equal(h.api.getRunning(), true, 'Program keeps running');
  assert.equal(world.indoorArea, 'Shop floor');
  h.api.stop(false);
  h.document.getElementById('freeBtn').click();
  const freeProject = h.api.project();
  h.api.selectCommunityBuilding('factory');
  assert.equal(h.api.project(), freeProject, 'Free build is kept');
  assert.equal(world.indoorArea, 'Factory floor');
});

// ---- Work areas out in the town, each with a controller of its own ------------------
const idsOf = (project) => Array.from(project.devices, (d) => d.id),
  areasOf = (project) => Array.from(project.devices, (d) => d.area);
// Does the quest at a work area as far as running its worked solution.
function setUpSite(h, area) {
  h.api.enterArea(area);
  assert.equal(h.api.mission().area, area);
  for (const id of h.api.mission().ids) {
    h.api.installDialog(id);
    h.document.getElementById('confirmInstall').click();
  }
  h.api.switchTab('wiring');
  h.document.getElementById('connectAll').click();
  h.api.loadExample();
}
test('every work area’s quest can be passed, within its budget, with and without the 3D world', () => {
  for (const drawn of [false, true]) {
    const h = harness();
    if (drawn) attachRenderedWorld(h);
    for (const { name } of IOT_SITES) {
      setUpSite(h, name);
      h.api.testSolution();
      const failed = JSON.stringify(h.api.getTests().filter((r) => !r.pass));
      assert.equal(h.api.getPassed(), true, name + (drawn ? ' in 3D ' : ' ') + failed);
    }
    assert.equal(h.api.getPlaced().length, IOT_SITES.length - 1, 'all of them stay');
  }
});
test('a program left at a work area goes on running, and is taken up again there', () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    lights = 'Footpath lights',
    pond = 'Frog pond';
  setUpSite(h, lights);
  Object.assign(h.api.state.env, { light: 5, motion: 1 });
  h.api.run();
  assert.equal(h.api.placeProgress(lights), 'running');
  const pin = h.api.project().devices.find((d) => d.id === 'streetLight').pin;
  assert.equal(h.api.getOutputs()[pin], 1);
  // On to the next: a controller of its own, with nothing on it yet.
  setUpSite(h, pond);
  assert.equal(h.api.placeProgress(pond), 'installed');
  assert.equal(h.api.placeProgress(lights), 'running');
  const [work] = h.api.getPlaced();
  assert.equal(work.place, lights);
  // The lamp answers to whoever walks past there, not to the slider of the quest that is open.
  h.api.state.env.light = 5;
  world.someoneAt = () => true;
  h.advanceTimer();
  assert.equal(work.outputs[pin], 1);
  assert.equal(work.sharedOutputs[lights + ':' + pin], 1);
  world.someoneAt = () => false;
  h.advanceTimer();
  assert.equal(work.outputs[pin], 0);
  // Both are drawn, and what stands at the first follows its own program.
  world.someoneAt = () => true;
  h.advanceTimer();
  world.render(0, 0.2);
  assert.equal(world.placed.get(lights).records.length, 3);
  assert.ok(world.deviceObjects.every((r) => r.device.area === pond));
  const site = world.model.community.sites.find((s) => s.name === lights);
  assert.ok(
    site.fixture.lamps.some((l) => l.emission > 0.3),
    'its lamps are lit',
  );
  assert.equal(world.model.lamps[0].emission, 0, 'the home’s garden lamps are not');
  // Back there it is still running; stopped, it stays stopped.
  h.api.enterArea(lights);
  assert.equal(h.api.getRunning(), true);
  assert.equal(h.api.mission().area, lights);
  world.render(0, 0.2);
  assert.equal(world.placed.has(lights), false, 'not drawn twice');
  h.document.getElementById('stopBtn').click();
  assert.equal(h.api.placeProgress(lights), 'installed');
  h.api.enterArea(pond);
  h.advanceTimer();
  assert.equal(h.api.getPlaced().find((w) => w.place === lights).running, false);
});
test('coming back to a running program leaves a paused clock paused', () => {
  const h = harness();
  setUpSite(h, 'Footpath lights');
  h.api.run();
  h.api.enterArea('Frog pond');
  h.api.setClockSpeed(0);
  h.api.enterArea('Footpath lights');
  assert.equal(h.api.getRunning(), true);
  assert.equal(h.document.getElementById('clockSpeed').value, '0');
  assert.equal(h.api.labState().paused, true);
  // Pressing Run still starts the clock.
  h.api.run();
  assert.equal(h.document.getElementById('clockSpeed').value, '1');
  assert.equal(h.api.labState().paused, false);
});
test('a reload at a work area keeps the controller and language chosen for everything else', () => {
  const h = harness();
  h.api.selectMission(0);
  setUpSite(h, 'Market stall');
  h.api.changeBoard('Raspberry Pi Pico');
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.run();
  h.api.selectMission(0);
  h.api.changeBoard('ESP32');
  h.api.enterArea('Market stall');
  assert.equal(h.api.state.board, 'Raspberry Pi Pico');
  h.windowEvent('pagehide');
  h.api.changeView('world');
  h.api.enterArea('Market stall');
  const later = harness(JSON.parse(h.storage.get('iotquest-v1')));
  later.api.resumeLegacy();
  assert.equal(later.api.mission().area, 'Market stall');
  assert.equal(later.api.state.board, 'Raspberry Pi Pico');
  later.api.selectMission(0);
  assert.equal(later.api.state.board, 'ESP32');
});
test('a backup restored over a program left running waits to be run', async () => {
  const h = harness();
  setUpSite(h, 'Weather mast');
  h.api.run();
  const { mission: missionIndex, projects } = h.api.state;
  await h.api.previewImport(importZip({ missionIndex }), 'mast.zip');
  h.document.getElementById('confirmImport').click();
  h.api.switchTab('code');
  h.api.enterArea('Weather mast');
  h.api.loadExample();
  setUpSite(h, 'Weather mast');
  h.api.run();
  assert.equal(h.api.placeProgress('Weather mast'), 'running');
  h.api.selectMission(0);
  assert.equal(h.api.placeProgress('Weather mast'), 'running');
  const backup = Object.keys(projects).find((k) => k.startsWith(missionIndex + '~backup-'));
  assert.ok(h.api.restoreBackup('legacy', backup));
  assert.equal(h.api.placeProgress('Weather mast'), 'installed');
});
test('changed work at a place stands still until it is run again', () => {
  const h = harness();
  setUpSite(h, 'Weather mast');
  h.api.run();
  assert.equal(h.api.placeProgress('Weather mast'), 'running');
  h.api.changeBoard('Raspberry Pi Pico');
  assert.equal(h.api.placeProgress('Weather mast'), 'installed');
  h.api.enterArea('Bird bath');
  assert.equal(h.api.placeProgress('Weather mast'), 'installed');
});
test('each place keeps its own controller and language, and the others keep theirs', () => {
  const h = harness();
  h.api.selectMission(0);
  setUpSite(h, 'Market stall');
  h.api.changeBoard('Raspberry Pi Pico');
  h.api.switchTab('code');
  h.api.loadExample();
  const devices = structuredClone(h.api.project().devices),
    program = h.api.code();
  h.api.run();
  assert.equal(h.api.getRunning(), true);
  h.api.state.board = 'Raspberry Pi Pico';
  h.api.selectMission(0);
  h.api.changeBoard('ESP32');
  h.api.enterArea('Market stall');
  assert.equal(h.api.state.board, 'Raspberry Pi Pico', 'the one that is there');
  assert.deepEqual(structuredClone(h.api.project().devices), devices);
  assert.equal(h.api.code(), program);
  assert.equal(h.api.getRunning(), true);
  h.api.selectMission(0);
  assert.equal(h.api.state.board, 'ESP32', 'and elsewhere the one chosen there');
});
test('free build takes over what a quest left at a place, and goes with the technician', () => {
  const h = harness();
  attachRenderedWorld(h);
  setUpSite(h, 'Bike dock');
  const quest = h.api.project();
  h.document.getElementById('freeBtn').click();
  assert.equal(h.api.mission().area, 'Bike dock');
  assert.notEqual(h.api.project(), quest);
  assert.deepEqual(idsOf(h.api.project()), idsOf(quest));
  // Another place has none of it, and any device can go there.
  h.api.enterArea('Bird bath', { keepProject: true });
  assert.equal(h.api.project().devices.length, 0);
  h.api.installDialog('fan');
  assert.equal(h.document.getElementById('installArea').value, 'Bird bath');
  h.document.getElementById('confirmInstall').click();
  assert.deepEqual([...idsOf(h.api.project()), ...areasOf(h.api.project())], ['fan', 'Bird bath']);
  // Installing somewhere else in the town is done on that place's own board.
  h.api.installDialog('fan');
  h.document.getElementById('installArea').value = 'Town clock';
  h.document.getElementById('confirmInstall').click();
  assert.equal(h.api.mission().area, 'Town clock');
  assert.deepEqual(areasOf(h.api.project()), ['Town clock']);
  // The home is one place, with one controller for all its rooms.
  h.api.enterArea('Kitchen');
  assert.equal(h.api.project().devices.length, 0);
  assert.equal(h.api.mission().area, 'House & garden');
  // Out of free build, a click where the technician's own work stands takes that up again.
  h.document.getElementById('freeBtn').click();
  h.api.enterArea('Bird bath');
  assert.deepEqual(areasOf(h.api.project()), ['Bird bath']);
});
test('an area of one’s own: set up where one stands, kept with the save, and removed', async () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    $ = (id) => h.document.getElementById(id),
    { origin, sim } = world.model.community,
    // Somewhere on the pavement with no other place near.
    at = Object.values(sim.map.walks.nodes)
      .map((n) => fromWorld(n.x + origin.x, n.z + origin.z))
      .find(
        (p) =>
          world.roomForSpot(p) &&
          h.api.allAreas().every((a) => Math.hypot(a[1] - p.x, a[2] - p.y) > 20),
      );
  h.api.state.travelScreen = false;
  h.api.changeView('world');
  world.arrive(at);
  h.api.state.player = at;
  h.api.projectWorldLabels(world);
  assert.equal($('worldWork').hidden, false);
  assert.equal($('worldWorkName').textContent, 'Set up devices here');
  $('worldWork').click();
  assert.equal($('modalTitle').textContent, 'Set up devices here');
  $('spotName').value = 'Frog pond';
  $('confirmSpot').click();
  assert.equal(h.api.mission().area, 'Frog pond 2', 'names are not used twice');
  assert.equal(world.indoorArea, 'Frog pond 2');
  h.api.installDialog('led');
  assert.equal($('installArea').value, 'Frog pond 2');
  $('confirmInstall').click();
  world.render(0, 0.2);
  assert.equal(world.deviceObjects[0].device.area, 'Frog pond 2');
  // Kept: after a reload it is there again, with what was installed.
  h.api.changeView('world');
  h.windowEvent('pagehide');
  const saved = JSON.parse(h.storage.get('iotquest-v1')),
    later = harness(saved),
    again = attachRenderedWorld(later);
  assert.equal(saved.spots.length, 1);
  later.api.resumeLegacy();
  assert.deepEqual(
    again.model.community.ownSpots.map((s) => s.name),
    ['Frog pond 2'],
  );
  assert.equal(later.api.placeProgress('Frog pond 2'), 'installed');
  // In another city there is none; back here it can be taken away with all that is on it.
  later.api.state.freeExploration = true;
  await later.api.enterLocation('kyoto');
  assert.equal(again.model.community.ownSpots.length, 0);
  later.api.resumeLegacy();
  later.document.getElementById('openPlaces').click();
  later.document.querySelectorAll('[data-remove-spot]')[0].click();
  assert.equal(later.document.getElementById('modalTitle').textContent, 'Remove Frog pond 2?');
  later.document.getElementById('confirmRemoveSpot').click();
  assert.equal(again.model.community.ownSpots.length, 0);
  assert.equal(later.api.state.spots.length, 0);
  assert.equal(
    Object.keys(later.api.state.projects).some((k) => k.includes('Frog pond 2')),
    false,
  );
  assert.ok(!later.api.allAreas().some((a) => a[0] === 'Frog pond 2'));
});
test('taking an area away takes only what was on it, also from a project shared with the home', () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    { state } = h.api,
    device = (id, area, pin) => ({ id, area, pin, power: true, ground: true });
  state.spots = [{ id: 'spot-a', name: 'Shed', x: 30, z: 30, facing: 0, y: 0 }];
  world.addSpot(state.spots[0]);
  // Free build brought in from a file can have devices in several places on the home's board.
  state.projects.free = {
    devices: [device('led', 'Kitchen', 26), device('fan', 'Shed', 27)],
    code: { cpp: 'void loop(){}' },
  };
  state.standing = { Shed: { key: 'free', language: 'cpp', running: false, local: {} } };
  h.document.getElementById('openPlaces').click();
  h.document.querySelectorAll('[data-remove-spot]')[0].click();
  h.document.getElementById('confirmRemoveSpot').click();
  assert.equal(world.model.community.ownSpots.length, 0);
  assert.deepEqual(areasOf(state.projects.free), ['Kitchen']);
  assert.equal(state.projects.free.code.cpp, 'void loop(){}');
  assert.equal(state.standing.Shed, undefined);
});
test('a program left running when its tests pass is kept with the save', () => {
  const h = harness();
  setUpSite(h, 'Storm drain');
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  assert.equal(h.api.placeProgress('Storm drain'), 'running');
  // The page is closed straight away.
  h.windowEvent('pagehide');
  const saved = JSON.parse(h.storage.get('iotquest-v1'));
  assert.equal(saved.standing['Storm drain'].running, true);
});
test('Places lists every place in the town with how the work there is going', () => {
  const h = harness();
  attachRenderedWorld(h);
  setUpSite(h, 'Solar tracker');
  h.api.run();
  h.document.getElementById('openPlaces').click();
  const listed = h.document.querySelectorAll('[data-place]').map((b) => b.dataset.place);
  assert.deepEqual(
    [...listed].sort(),
    Array.from(h.api.allAreas())
      .filter((a) => a[3]?.communityType)
      .map((a) => a[0])
      .sort(),
  );
  assert.match(h.document.getElementById('modalBody').innerHTML, /1 place has a program running/);
  h.document
    .querySelectorAll('[data-place]')
    .find((b) => b.dataset.place === 'Weather mast')
    .click();
  assert.equal(h.api.mission().area, 'Weather mast', 'its program at the tracker does not hold it');
  assert.equal(h.api.placeProgress('Solar tracker'), 'running');
});
test('leaving a community workstation for the world view restores home movement', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.api.enterArea('Shop floor');
  assert.equal(world.indoorArea, 'Shop floor');
  h.api.changeView('world');
  assert.equal(world.indoorArea, null);
  assert.equal(world.nativeAreaBounds(), null);
  const p = toWorld(h.api.state.player);
  assert.ok(Math.abs(p[0]) < 20 && Math.abs(p[2]) < 20, 'Player is back at the home');
  h.api.move('up');
  assert.ok(Math.abs(toWorld(h.api.state.player)[0] - p[0]) < 1, 'No jump on the first step');
});

test('changing destinations from a factory removes old indoor movement bounds', async () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.api.enterArea('Factory floor');
  await h.api.enterLocation('kyoto');
  assert.equal(world.indoorArea, null);
  assert.equal(world.nativeAreaBounds(), null);
  const p = toWorld(h.api.state.player);
  assert.ok(Math.abs(p[0]) < 20 && Math.abs(p[2]) < 20, 'New destination starts at its home');
});

test('the way to the quest is shown while walking: arrow, distance and a mark on the map', () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    $ = (id) => h.document.getElementById(id);
  h.api.state.travelScreen = false;
  Object.assign($('minimap'), { clientWidth: 104, clientHeight: 72 });
  const shop = missions.findIndex((m) => m.area === 'Shop floor');
  h.api.selectMission(shop);
  h.api.changeView('world');
  world.arrive(h.api.state.player);
  h.api.projectWorldLabels(world);
  assert.equal($('questWay').hidden, false);
  assert.equal($('questWayPlace').textContent, 'Shop floor');
  assert.match($('questWayFar').textContent, /^\d+ m$/);
  assert.match(
    $('questWay').attrs['aria-label'],
    /^Quest: Shop floor, \d+ m, .+\. Go straight there$/,
  );
  assert.match($('questWayArrow').style.transform, /^rotate\(\d+deg\)$/);
  // Off the home's own map, so marked at its edge.
  h.api.showOnMinimap();
  assert.equal($('miniQuest').hidden, false);
  assert.equal($('miniQuest').classList.contains('beyond'), true);
  assert.equal($('miniQuest').style.left, '97px');
  // Chosen, it takes them there and keeps the quest.
  $('questWay').click();
  assert.equal(world.indoorArea, 'Shop floor');
  assert.equal(h.api.state.mission, shop);
  h.api.projectWorldLabels(world);
  assert.equal($('questWay').hidden, true, 'at work there is no way to show');
  // Nor in free build, which has nowhere to be.
  $('freeBtn').click();
  h.api.changeView('world');
  h.api.projectWorldLabels(world);
  assert.equal($('questWay').hidden, true);
  assert.equal($('miniQuest').hidden, true);
});
test('a device chosen in the world is seen close up, with what it reads and how it is wired', () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    $ = (id) => h.document.getElementById(id);
  h.api.state.travelScreen = false;
  h.api.project().devices = defaults(['ldr', 'led'], 'ESP32').map((d) =>
    d.id === 'led' ? { ...d, ground: false } : d,
  );
  world.syncDevices(world.getState());
  h.api.projectWorldLabels(world);
  assert.equal(h.api.showDevice('pump'), false, 'not installed');
  assert.equal(h.api.showDevice('led'), true);
  assert.equal(world.inspecting, 'led');
  assert.equal($('deviceCard').hidden, false);
  assert.equal($('deviceCardName').textContent, 'Path lights');
  assert.equal($('deviceCardReading').textContent, 'Off');
  assert.match($('deviceCardPins').innerHTML, /loose[^]*Ground[^]*Loose/);
  h.api.showDevice('ldr');
  assert.match($('deviceCardReading').textContent, /^\d+%$/);
  assert.match($('deviceCardRaw').textContent, /^\d+ on the pin$/);
  assert.doesNotMatch($('deviceCardPins').innerHTML, /loose/);
  // The board says how many are right.
  h.api.showDevice('controller');
  assert.equal($('deviceCardRaw').textContent, '1 of 2 wired correctly');
  assert.match($('deviceCardPins').innerHTML, /Light sensor|Sunlight|light/i);
  assert.equal($('deviceCardName').textContent, 'ESP32 controller');
  $('deviceCardClose').click();
  assert.equal(world.inspecting, null);
  assert.equal($('deviceCard').hidden, true);
  // Any other view closes the card as well.
  h.api.showDevice('ldr');
  h.api.changeView('house');
  h.api.projectWorldLabels(world);
  assert.equal($('deviceCard').hidden, true);
});
test('out walking only near places are marked, and the quest’s however far', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  h.api.state.travelScreen = false;
  h.api.selectMission(missions.findIndex((m) => m.area === 'Shop floor'));
  h.api.changeView('world');
  world.arrive(h.api.state.player);
  world.project = () => ({ x: 300, y: 200, visible: true, ahead: true });
  const [px, , pz] = toWorld(h.api.state.player);
  h.api.projectWorldLabels(world);
  let far = 0;
  for (const el of h.document.querySelectorAll('[data-area]')) {
    const [name, x, y] = h.api.allAreas().find((a) => a[0] === el.dataset.area),
      [ax, , az] = toWorld({ x, y });
    if (name === 'Shop floor' || Math.hypot(ax - px, az - pz) <= 40) continue;
    far++;
    assert.equal(el.style.visibility, 'hidden', name);
  }
  assert.ok(far > 15);
});
test('the world takes more of the page while walking, and gives it back at the workbench', () => {
  const h = harness(),
    screen = h.document.getElementById('adventureScreen'),
    handle = h.document.getElementById('splitHandle'),
    shown = () => handle.attrs['aria-valuenow'];
  h.api.state.travelScreen = false;
  screen.style.setProperty = (name, value) => (screen.style[name] = value);
  h.api.setLayout('split');
  h.api.giveRoom(true);
  assert.equal(shown(), '80');
  assert.equal(screen.style['--world-share'], '80%');
  assert.equal(h.api.state.worldShare, 60, 'the size they chose is kept');
  h.document.getElementById('workbench').dispatchEvent({ type: 'click' });
  assert.equal(shown(), '60');
  h.api.giveRoom(true);
  h.api.switchTab('wiring');
  assert.equal(shown(), '60');
  // Sized by hand while walking: left as it is from then on.
  h.api.giveRoom(true);
  handle.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
  assert.equal(h.api.state.worldShare, 55);
  h.api.giveRoom(true);
  assert.equal(shown(), '55');
});
test('the minimap is flipped only when the 3D home is drawn flipped', async () => {
  const h = harness(),
    world = attachRenderedWorld(h),
    mirrored = locations.find((l) => homeVariant(l).mirror),
    minimap = h.document.getElementById('minimap');
  await h.api.enterLocation(mirrored.id);
  assert.equal(world.model.mirrored, true);
  h.api.changeView('world');
  assert.equal(minimap.classList.contains('mirrored'), !world.communityView);
  h.api.changeView('house');
  assert.equal(minimap.classList.contains('mirrored'), true, 'The house view is flipped');
  h.api.enterArea('Factory floor');
  assert.equal(minimap.classList.contains('mirrored'), false, 'Buildings close up are not');
});
test('labels stay inside the viewport and move clear of camera controls', () => {
  const h = harness();
  const el = h.document.getElementById('player');
  el.offsetWidth = 40;
  el.offsetHeight = 20;
  const controls = { left: 50, right: 150, top: 70, bottom: 95 };
  h.api.declutterLabels([{ el, x: 100, y: 85, visible: true, priority: 1, movable: true }], {
    bounds: { left: 0, right: 200, top: 0, bottom: 100 },
    blocked: [controls],
  });
  assert.equal(el.style.visibility, 'visible');
  assert.ok(Number.parseFloat(el.style.top) < 70);
});

test('edge labels can move diagonally to clear the camera toolbar without being clipped', () => {
  const h = harness(),
    el = h.document.getElementById('player');
  el.offsetWidth = 100;
  el.offsetHeight = 20;
  h.api.declutterLabels([{ el, x: 295, y: 95, visible: true, priority: 5 }], {
    bounds: { left: 0, right: 300, top: 0, bottom: 100 },
    blocked: [{ left: 0, right: 300, top: 60, bottom: 100 }],
  });
  assert.equal(el.style.visibility, 'visible');
  assert.ok(Number.parseFloat(el.style.left) <= 250);
  assert.ok(Number.parseFloat(el.style.top) < 60);
});

for (const language of ['cpp', 'python'])
  test(`new residences support resident conversations and normal installation/programming (${language})`, () => {
    const h = harness(),
      world = attachRenderedWorld(h);
    for (const b of [...residentialLots, ...civicLots]) {
      h.document
        .querySelectorAll('[data-section-npc]')
        .find((n) => n.dataset.sectionNpc === (b.civic ? 'civic:' : 'residence:') + b.type)
        .click();
      assert.equal(
        h.document.getElementById('modalTitle').textContent,
        'A chat with ' + b.resident,
      );
      assert.ok(
        h.document
          .querySelectorAll('[data-chat-request]')
          .every((n) => missions[Number(n.dataset.chatRequest)].area === b.name),
      );
      h.document.getElementById('startChatQuest').click();
      h.api.enterArea(b.name);
      const q = h.api.mission();
      h.api.state.language = language;
      for (const id of q.ids) {
        h.api.installDialog(id);
        h.document.getElementById('confirmInstall').click();
      }
      h.api.switchTab('wiring');
      h.document.getElementById('connectAll').click();
      h.api.switchTab('code');
      h.api.project().code[language] = program(q, language, h.api.project().devices, true);
      h.api.renderCode();
      h.api.state.env = { ...h.api.state.env, ...q.scenarios[0][1] };
      h.api.run();
      h.flushWorker();
      world.render(0, 0.016);
      const out = h.api.project().devices.find((d) => d.output);
      assert.equal(h.api.getOutputs()[out.pin], 1);
      const home = [...world.model.community.residences, ...world.model.community.civic].find(
        (h) => h.building.type === b.type,
      );
      if (b.type === 'residence1') assert.equal(home.lamp.emission, 1);
      if (b.type === 'residence3') {
        assert.ok(home.water.every((d) => d.opacity > 0));
        const pump = world.deviceObjects.find((d) => d.device.id === 'pump');
        assert.ok(
          pump.parts
            .filter((d) => d.droplet !== undefined)
            .every(
              (d) =>
                Math.abs(d.pos[0] - (world.model.community.origin.x + b.x - 3.8)) < 1.2 &&
                d.pos[2] > world.model.community.origin.z + b.z + b.d / 2,
            ),
          'Water belongs to the new garden',
        );
      }
      h.api.stop(false);
      world.render(0.2, 0.016);
      assert.equal(home.lamp.emission, 0);
      if (b.civic) assert.equal(home.indicator.emission, 0);
      else assert.ok(home.water.every((d) => d.opacity === 0));
      h.api.testSolution();
      assert.equal(h.api.getPassed(), true, q.title);
    }
  });

// ---- Regressions from the 2026-10-11 review ---------------------------------------------
const importZip = (manifest) =>
  zipFiles({
    'project.json': JSON.stringify({
      format: 'iot-quest-project',
      version: 1,
      technician: 'Ari',
      locationId: 'legacy',
      slot: 'mission',
      missionIndex: 0,
      difficulty: 'beginner',
      board: 'ESP32',
      language: 'cpp',
      code: { cpp: '// imported\nvoid setup(){}\nvoid loop(){}' },
      devices: [],
      results: [],
      ...manifest,
    }),
  });
const solveQuest = (h, index) => {
  installAndWire(h, index);
  h.api.loadExample();
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
};
test('Spot the bugs opens only for a quest passed with the student’s own code', () => {
  // A brand-new student in a dashboard quest cannot reach a worked solution through the hunt.
  const h = harness();
  h.api.switchTab('dashboard');
  h.document.querySelectorAll('[data-dashboard-quest]')[0].click();
  const dashboard = h.api.getActiveFault();
  assert.ok(dashboard.track);
  h.api.switchTab('faults');
  assert.equal(
    h.document.getElementById('startHunt'),
    null,
    'No hunt card while it does not apply',
  );
  h.api.labContext().startBugHunt();
  assert.equal(h.api.getActiveFault(), dashboard);
  // Nor can a fault workshop: they start from quest 1's finished program.
  h.api.labContext().startFault('ground');
  assert.equal(h.api.getActiveFault(), dashboard);
  // Another challenge does not open the hunt of an unsolved quest either.
  const s = harness();
  solveQuest(s, 0);
  s.api.selectMission(5);
  s.api.startFault('spoof');
  s.api.switchTab('faults');
  assert.equal(s.document.getElementById('startHunt'), null);
  s.api.labContext().startBugHunt();
  assert.equal(s.api.getActiveFault().id, 'spoof');
  // The solved quest offers its hunt.
  s.api.selectMission(0);
  s.api.switchTab('faults');
  assert.ok(s.document.getElementById('startHunt'));
  s.document.getElementById('startHunt').click();
  assert.equal(s.api.getActiveFault().kind, 'hunt');
});
test('a hunt during a teacher quest has its own slot and reward, and does not break the quest’s', async () => {
  const { buildCustomQuest, questFile } = await import('../public/quests/custom-quests.js');
  const h = harness();
  solveQuest(h, 0);
  const quest = buildCustomQuest({
    title: 'Fan on hot',
    sensor: 'temp',
    output: 'fan',
    operator: '>',
    threshold: 28,
  });
  h.api.importTeacherQuest(questFile(quest));
  h.api.startFault(quest.id);
  h.api.labContext().startBugHunt();
  assert.equal(h.api.getActiveFault().id, quest.id, 'Unsolved teacher quest: no hunt');
  h.api.state.completed['fault:' + quest.id] = { xp: 0 };
  h.api.labContext().startBugHunt();
  const hunt = h.api.getActiveFault();
  assert.equal(hunt.kind, 'hunt');
  assert.equal(hunt.id, 'hunt:ESP32:cpp:custom:' + quest.id);
  assert.equal(hunt.rewardKey, 'fault:hunt:custom:' + quest.id);
  assert.equal(hunt.mission.title, 'Fan on hot');
  // A teacher-quest hunt saved by older versions in quest 1's slot is replaced, not reused.
  h.api.state.projects['fault:hunt:ESP32:cpp:0'] = structuredClone(h.api.project());
  h.api.exitFault();
  h.api.selectMission(0);
  h.api.startBugHunt();
  assert.equal(h.api.getActiveFault().mission.title, missions[0].title);
  assert.deepEqual(
    h.api
      .project()
      .devices.map((d) => d.id)
      .sort(),
    [...missions[0].ids].sort(),
  );
  h.api.project().hunt.phase = 'fix';
  h.api.project().code.cpp = program(missions[0], 'cpp', h.api.project().devices, true);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
});
test('quests wired before the controller changed elsewhere follow the new board', () => {
  const h = harness();
  solveQuest(h, 0);
  const esp32Code = h.api.code();
  installAndWire(h, 1);
  h.api.changeBoard('Raspberry Pi Pico');
  h.api.selectMission(0);
  assert.equal(h.api.state.board, 'Raspberry Pi Pico');
  assert.deepEqual(validate(h.api.project().devices, 'Raspberry Pi Pico'), []);
  assert.equal(h.api.project().board, 'Raspberry Pi Pico');
  assert.equal(h.api.project().codeByBoard.ESP32.cpp, esp32Code, 'ESP32 code kept aside');
  h.api.switchTab('code');
  h.api.run();
  assert.notEqual(h.api.getTab(), 'wiring', 'The circuit check passes on the new board');
  h.api.stop(false);
  h.api.changeBoard('ESP32');
  assert.equal(h.api.code(), esp32Code);
  h.api.testSolution();
  assert.equal(h.api.getPassed(), true);
  // Older saves did not record a project's board: it is read from the pins.
  const saved = JSON.parse(h.storage.get('iotquest-v1'));
  for (const p of Object.values(saved.projects)) delete p.board;
  saved.board = saved.legacyBoard = 'Raspberry Pi Pico';
  const old = harness(saved);
  old.api.resumeLegacy();
  old.api.selectMission(0);
  assert.deepEqual(validate(old.api.project().devices, 'Raspberry Pi Pico'), []);
  assert.equal(old.api.project().codeByBoard.ESP32.cpp, esp32Code);
  // An old project already wired for the current board is left exactly as it was.
  const same = JSON.parse(h.storage.get('iotquest-v1'));
  for (const p of Object.values(same.projects)) delete p.board;
  const kept = harness(same);
  kept.api.selectMission(0);
  assert.equal(kept.api.code(), esp32Code);
  assert.equal(
    kept.api
      .project()
      .devices.map((d) => d.pin)
      .join(),
    same.projects[0].devices.map((d) => d.pin).join(),
  );
  assert.equal(kept.api.project().board, 'ESP32');
});
test('Stop, typing and a failed start never leave the world clock paused', () => {
  const h = harness();
  h.api.selectMission(0);
  h.api.pauseExecution(); // Nothing installed: the program cannot start.
  assert.equal(h.api.getRunning(), false);
  assert.equal(h.api.labState().paused, false);
  assert.ok(!h.api.state.debugPaused);
  let t = h.api.labState().elapsedMs;
  h.advanceTimer();
  assert.ok(h.api.labState().elapsedMs > t, 'Clock still runs');
  installAndWire(h, 0);
  h.api.loadExample();
  for (const leave of [
    () => h.api.stop(true),
    () => {
      h.api.switchTab('code');
      const input = h.document.getElementById('codeInput');
      input.value += '\n// typing stops the paused program';
      input.dispatchEvent({ type: 'input' });
    },
  ]) {
    h.api.run();
    h.api.pauseExecution();
    assert.equal(h.api.labState().paused, true);
    leave();
    assert.equal(h.api.getRunning(), false);
    assert.equal(h.api.labState().paused, false);
    t = h.api.labState().elapsedMs;
    h.advanceTimer();
    assert.ok(h.api.labState().elapsedMs > t, 'Clock runs after the program stops');
  }
});
test('malformed imported evidence is cleaned and cannot break saving, even after reload', async () => {
  const evidence = [
    { type: 'test', at: '2026-01-01', results: 'oops' },
    { type: 'test', at: '2026-01-02', results: [null, 3, { name: 'ok', pass: 'yes' }] },
    { type: 'edit', at: 5, count: 'many' },
    null,
    'junk',
    ...Array.from({ length: 70 }, (_, i) => ({ type: 'test', at: '2026-02-' + i, results: [] })),
  ];
  const h = harness();
  installAndWire(h, 0);
  await h.api.previewImport(importZip({ lab: { evidence } }), 'bad.zip');
  h.document.getElementById('confirmImport').click();
  const lab = h.api.labState();
  assert.ok(lab.evidence.every((e) => !('results' in e) || Array.isArray(e.results)));
  assert.ok(lab.evidence.filter((e) => e.type === 'test').length <= 50);
  assert.equal(lab.evidence.at(-1).type, 'import');
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value += '\n// typing';
  input.dispatchEvent({ type: 'input' });
  h.api.testSolution();
  // An old save that already holds such records loads clean.
  const saved = JSON.parse(h.storage.get('iotquest-v1'));
  saved.projects[0].lab.evidence.unshift({ type: 'test', at: 'x', results: [null] }, 7);
  const again = harness(saved);
  again.api.selectMission(0);
  assert.ok(
    again.api.labState().evidence.every((e) => e && (!e.results || Array.isArray(e.results))),
  );
  for (let i = 0; i < 6; i++) again.api.testSolution();
  assert.deepEqual(sanitizeEvidence('nope'), []);
  assert.deepEqual(
    sanitizeEvidence([{ type: 'test', results: [{ name: 'a', pass: true, extra: 1 }], x: 1 }]),
    [{ type: 'test', at: '', results: [{ name: 'a', pass: true }] }],
  );
});
test('an import that fails part way leaves the game exactly as it was', async () => {
  const h = harness();
  installAndWire(h, 0);
  const mine = h.api.code() + '\n// mine';
  h.api.project().code.cpp = mine;
  const plan = await h.api.previewImport(importZip({}), 'odd.zip');
  plan.devices = null; // Something the import cannot open.
  h.document.getElementById('confirmImport').click();
  assert.equal(h.document.getElementById('modalTitle').textContent, 'Project not imported');
  assert.equal(h.api.state.projects[0].code.cpp, mine);
  assert.ok(!Object.keys(h.api.state.projects).some((k) => k.includes('~backup-')));
  assert.equal(h.api.project().devices.length, missions[0].ids.length);
});
test('a failed import at a work area still gives the chosen controller back afterwards', async () => {
  const h = harness();
  h.api.selectMission(0);
  setUpSite(h, 'Weather mast');
  h.api.changeBoard('Raspberry Pi Pico');
  h.api.switchTab('code');
  h.api.loadExample();
  h.api.run();
  h.api.selectMission(0);
  h.api.changeBoard('ESP32');
  h.api.enterArea('Weather mast');
  assert.equal(h.api.state.board, 'Raspberry Pi Pico');
  const plan = await h.api.previewImport(importZip({}), 'odd.zip');
  plan.devices = null;
  h.document.getElementById('confirmImport').click();
  assert.equal(h.document.getElementById('modalTitle').textContent, 'Project not imported');
  assert.equal(h.api.mission().area, 'Weather mast');
  assert.equal(h.api.state.board, 'Raspberry Pi Pico');
  h.api.selectMission(0);
  assert.equal(h.api.state.board, 'ESP32');
});
test('an import for a work area opens in its own language, not that of the work it replaces', async () => {
  const h = harness();
  setUpSite(h, 'Weather mast');
  h.api.run();
  const missionIndex = h.api.state.mission;
  assert.equal(h.api.state.language, 'cpp');
  h.api.selectMission(0);
  await h.api.previewImport(
    importZip({
      missionIndex,
      language: 'python',
      code: { python: '# imported\nwhile True:\n    time.sleep(1)' },
    }),
    'mast.zip',
  );
  h.document.getElementById('confirmImport').click();
  assert.equal(h.api.mission().area, 'Weather mast');
  assert.equal(h.api.state.language, 'python');
  assert.match(h.api.code(), /imported/);
  assert.equal(h.api.getRunning(), false, 'imported work is not started unasked');
});
test('free build imported to a work area replaces what ran there, language and all', async () => {
  const h = harness();
  attachRenderedWorld(h);
  setUpSite(h, 'Bird bath');
  h.document.getElementById('freeBtn').click();
  h.api.run();
  assert.equal(h.api.placeProgress('Bird bath'), 'running');
  const devices = structuredClone(h.api.project().devices);
  h.document.getElementById('freeBtn').click();
  h.api.selectMission(0);
  await h.api.previewImport(
    importZip({
      slot: 'free',
      missionIndex: null,
      devices,
      language: 'python',
      code: { python: '# imported\nwhile True:\n    time.sleep(1)' },
    }),
    'bath.zip',
  );
  h.document.getElementById('confirmImport').click();
  assert.equal(h.api.project().devices.length, devices.length);
  assert.equal(h.api.project().devices[0].area, 'Bird bath');
  assert.equal(h.api.state.language, 'python');
  assert.match(h.api.code(), /imported/);
  assert.equal(h.api.getRunning(), false);
  // Left and come back to, it is still the imported program, still waiting to be run.
  h.api.enterArea('Town clock');
  assert.equal(h.api.placeProgress('Bird bath'), 'installed');
  h.api.enterArea('Bird bath');
  assert.equal(h.api.state.language, 'python');
  assert.match(h.api.code(), /imported/);
});
test('an import for a locked destination opens there', async () => {
  const h = harness();
  installAndWire(h, 0);
  await h.api.previewImport(importZip({ locationId: 'bergen', missionIndex: 5 }), 'bergen.zip');
  h.document.getElementById('confirmImport').click();
  assert.equal(h.api.state.activeLocation, 'bergen');
  assert.equal(h.api.state.mission, 5);
  assert.match(h.api.code(), /imported/);
  assert.doesNotMatch(h.api.state.projects[0].code.cpp ?? '', /imported/);
});
test('area markers and E at a building keep a free build, a challenge and a running program', () => {
  const h = harness();
  attachRenderedWorld(h);
  const marker = (name) =>
    h.document.querySelectorAll('[data-area]').find((b) => b.dataset.area === name);
  h.document.getElementById('freeBtn').click();
  marker('Factory floor').click();
  assert.equal(h.api.mission().title, 'Your smart world');
  assert.equal(h.document.getElementById('freeBtn').textContent, 'Back to quests');
  h.document.getElementById('freeBtn').click();
  installAndWire(h, 0);
  h.api.loadExample();
  h.api.run();
  marker('Shop floor').click();
  assert.equal(h.api.getRunning(), true);
  assert.equal(h.api.mission().title, missions[0].title);
  h.api.stop(false);
  h.api.startFault('spoof');
  h.api.interact(); // E beside the shop floor, where the technician now stands.
  assert.equal(h.api.getActiveFault()?.id, 'spoof');
  // With nothing under way, a marker still opens that building's quest.
  h.api.exitFault();
  marker('Factory floor').click();
  assert.equal(h.api.mission().area, 'Factory floor');
});
test('the Free build button always matches whether Free build is on', async () => {
  const h = harness();
  const btn = h.document.getElementById('freeBtn');
  btn.click();
  assert.equal(btn.textContent, 'Back to quests');
  h.api.selectMission(1);
  assert.equal(btn.textContent, 'Free build');
  btn.click();
  h.api.resumeLegacy();
  assert.equal(btn.textContent, 'Free build');
  btn.click();
  h.api.state.completed = Object.fromEntries(missions.map((_, i) => [i, { xp: 0 }]));
  await h.api.enterLocation(locations[0].id);
  assert.equal(btn.textContent, 'Free build');
});
test('a corrupt saved home quest or controller falls back instead of breaking Original home', async () => {
  for (const saved of [
    { activeLocation: 'kyoto', legacyMission: 9999, legacyBoard: 'Z80' },
    { activeLocation: 'kyoto', legacyMission: '2', board: 7 },
    { locationProgress: { kyoto: { board: 42, projects: { 0: { board: 'x', devices: [] } } } } },
  ]) {
    const clean = sanitizeSaved(saved);
    assert.ok(!('legacyMission' in clean) || Number.isInteger(clean.legacyMission));
    assert.ok(!('legacyBoard' in clean) && !('board' in clean));
    const h = harness(saved);
    h.api.resumeLegacy();
    assert.equal(h.api.mission().title, missions[0].title);
    assert.equal(h.api.state.board, 'ESP32');
    h.api.state.completed = Object.fromEntries(missions.map((_, i) => [i, { xp: 0 }]));
    await h.api.enterLocation('kyoto');
    assert.equal(h.api.state.board, 'ESP32');
    assert.ok(h.api.mission().title);
  }
});
test('a real board receives digital outputs as 1/0 and PWM converted to its 0–255 range', () => {
  const fan = [{ id: 'fan', pin: 26, output: true, name: 'Fan' }];
  const step = (src, board) => new Runtime(src, 'python', fan, board).step({}, 200);
  const pico = step(
    'from machine import Pin, PWM\nfan = PWM(Pin(26))\nwhile True:\n    fan.duty_u16(16384)\n    time.sleep_ms(200)',
    'Raspberry Pi Pico',
  );
  assert.equal(outputLine(pico.outputs, fan, pico.outputScales), 'OUT 26=64\n');
  const esp = step(
    'from machine import Pin, PWM\nfan = PWM(Pin(26))\nwhile True:\n    fan.duty(512)\n    time.sleep_ms(200)',
    'ESP32',
  );
  assert.equal(outputLine(esp.outputs, fan, esp.outputScales), 'OUT 26=128\n');
  assert.equal(outputLine({ 26: 1 }, fan, { 26: 1 }), 'OUT 26=1\n');
  assert.equal(outputLine({ 26: 1 }, fan, { 26: 255 }), 'OUT 26=2\n', '1 would mean HIGH');
  assert.equal(outputLine({ 26: 0 }, fan, { 26: 255 }), 'OUT 26=0\n');
  // The board programs read 0/1 as LOW/HIGH and anything else as an 8-bit level.
  assert.match(boardProgram(fan, 'ESP32'), /analogWrite\(pin, value == 1 \? 255 : value\)/);
  assert.match(boardProgram(fan, 'Raspberry Pi Pico'), /value in \(0, 1\)[\s\S]*min\(value, 255\)/);
  // The game passes the running program's scales.
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const lamp = h.api.project().devices.find((d) => d.output);
  h.api.project().code.cpp =
    'void setup() { pinMode(' +
    lamp.pin +
    ', OUTPUT); }\nvoid loop() { analogWrite(' +
    lamp.pin +
    ', 1); delay(200); }';
  const sent = [];
  h.api.boardLink.port = {};
  h.api.boardLink.send = (line) => sent.push(line);
  h.api.run();
  assert.equal(sent.at(-1), 'OUT ' + lamp.pin + '=2\n');
  h.api.boardLink.port = null;
});
test('lowering the bedroom blind shades the room, whatever call lowers it', () => {
  const servo = [{ id: 'servo', pin: 26, output: true, name: 'Servo' }];
  const temp = (out, scale) => {
    let env = { temp: 24, outdoorTemp: 24, light: 95, soil: 50, tank: 50, humidity: 50 };
    for (let i = 0; i < 600; i++)
      env = advanceEnvironment(env, servo, { 26: out }, 1, { scales: { 26: scale } });
    return env.temp;
  };
  const up = temp(0, 1),
    high = temp(1, 1),
    down = temp(180, 180),
    half = temp(90, 180);
  assert.ok(high < up && down < up, 'Lowered blinds keep the room cooler');
  assert.ok(Math.abs(high - down) < 1e-9);
  assert.ok(half < up && half > down);
  assert.equal(servoLevel(1), 1);
  assert.equal(servoLevel(90), 0.5);
  // The 2D view turns the blind to 180° for digital HIGH too.
  const index = missions.findIndex((m) => m.title === 'Bedroom Sun Blinds'),
    h = harness();
  solveQuest(h, index);
  h.api.state.env.light = 95;
  h.api.run();
  assert.match(h.document.getElementById('deviceEffects').innerHTML, /rotate\(180deg\)/);
});
test('typing does not re-run Stop when nothing is running, and still stops a running program', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const serial = h.document.getElementById('serialText'),
    input = h.document.getElementById('codeInput');
  serial.textContent = 'untouched';
  input.value += '\n// a';
  input.dispatchEvent({ type: 'input' });
  assert.equal(serial.textContent, 'untouched', 'No Stop (and its re-render) per keystroke');
  h.api.loadExample();
  h.api.switchTab('code');
  h.api.run();
  const running = h.document.getElementById('codeInput');
  running.value += '\n// b';
  running.dispatchEvent({ type: 'input' });
  assert.equal(h.api.getRunning(), false);
});
test('typing just before another tab saves is kept for recovery, not lost', () => {
  const h = harness();
  installAndWire(h, 0);
  h.api.switchTab('code');
  const input = h.document.getElementById('codeInput');
  input.value += '\n// typed a moment ago';
  input.dispatchEvent({ type: 'input' }); // Saved 600 ms later, which never comes here.
  const newer = JSON.stringify({ ...JSON.parse(h.storage.get('iotquest-v1')), xp: 900 });
  h.storage.set('iotquest-v1', newer);
  h.windowEvent('storage', { key: 'iotquest-v1', newValue: newer });
  assert.equal(h.storage.get('iotquest-v1'), newer, "The other tab's progress is kept");
  const unsaved = JSON.parse(h.storage.get('iotquest-v1-unsaved'));
  assert.match(unsaved.code, /typed a moment ago/);
  assert.equal(unsaved.project, '0');
  h.document.getElementById('showUnsaved').click();
  assert.match(h.document.getElementById('modalBody').innerHTML, /typed a moment ago/);
  // Without pending typing there is nothing to recover.
  const quiet = harness();
  quiet.windowEvent('storage', { key: 'iotquest-v1', newValue: '{}' });
  assert.equal(quiet.storage.get('iotquest-v1-unsaved'), undefined);
  assert.equal(quiet.document.getElementById('showUnsaved'), null);
});
test('the Teacher dashboard restores an import backup and backs up the current work first', async () => {
  const h = harness();
  installAndWire(h, 0);
  const mine = h.api.code() + '\n// mine';
  h.api.project().code.cpp = mine;
  await h.api.previewImport(importZip({}), 'ari.zip');
  h.document.getElementById('confirmImport').click();
  const imported = h.api.code();
  h.document.getElementById('advancedTools').click();
  h.document.getElementById('openTeacher').click();
  const index = h.document
    .getElementById('modalBody')
    .innerHTML.match(/data-review="(\d+)">0~backup-/)[1];
  h.document
    .querySelectorAll('[data-review]')
    .find((b) => b.dataset.review === index)
    .click();
  h.document.getElementById('restoreBackup').click();
  assert.equal(h.api.code(), mine);
  const backups = Object.keys(h.api.state.projects).filter((k) => k.startsWith('0~backup-'));
  assert.equal(backups.length, 1);
  assert.equal(h.api.state.projects[backups[0]].code.cpp, imported, 'Import kept as a backup');
  assert.equal(h.api.labState().evidence.at(-1).type, 'restore');
  assert.equal(JSON.parse(h.storage.get('iotquest-v1')).projects[0].code.cpp, mine);
  // Plain projects have nothing to restore.
  assert.equal(h.api.restoreBackup('legacy', '0'), false);
});

test('previously decorative Melbourne neighbours open their own labeled free-build sections', async () => {
  const h = harness();
  await h.api.enterLocation('fitzroy', fallbackWeather(locations.find((l) => l.id === 'fitzroy')));
  const world = attachRenderedWorld(h);
  world.setRegion('fitzroy');
  h.api.attachWorld(world);
  for (const b of world.model.community.sim.map.buildings.filter((b) => b.regionalNeighbour)) {
    h.api.selectCommunityBuilding(b.type);
    assert.equal(world.indoorArea, b.name);
    const p = toWorld(h.api.state.player),
      bounds = world.nativeAreaBounds();
    assert.ok(p[0] >= bounds.minX && p[0] <= bounds.maxX);
    assert.ok(
      p[2] >= bounds.minZ - 1e-9 && p[2] <= bounds.maxZ + 1e-9,
      JSON.stringify({ name: b.name, p, bounds }),
    );
    assert.equal(collides(p[0], p[2], world.model.colliders), false, b.name + ' yard landing');
    assert.ok(h.api.allAreas().some((a) => a[0] === b.name));
    const resident = h.document
      .querySelectorAll('[data-section-npc]')
      .find((el) => el.dataset.sectionNpc === 'neighbour:' + b.type);
    assert.ok(resident, b.name + ' resident label');
    resident.click();
    assert.equal(h.document.getElementById('modalTitle').textContent, 'A chat with ' + b.resident);
    h.document.getElementById('closeModal').click();
    h.api.installDialog('led');
    assert.equal(h.document.getElementById('installArea').value, b.name);
    h.document.getElementById('closeModal').click();
  }
});

test('classroom and police section buttons select their own area, staff and installation location', () => {
  const h = harness(),
    world = attachRenderedWorld(h);
  for (const section of world.model.community.sections) {
    h.api.enterArea(
      world.model.community.civic.find((c) => c.building.type === section.parentType).building.name,
    );
    world.render(0, 0.016);
    h.api.projectWorldLabels(world);
    const button = h.document
      .querySelectorAll('[data-civic-section]')
      .find((el) => el.dataset.civicSection === section.type);
    assert.ok(button, section.name);
    button.click();
    assert.equal(world.indoorArea, section.name);
    const p = toWorld(h.api.state.player),
      bounds = world.nativeAreaBounds();
    assert.ok(p[0] >= bounds.minX && p[0] <= bounds.maxX);
    assert.ok(p[2] >= bounds.minZ && p[2] <= bounds.maxZ);
    assert.equal(collides(p[0], p[2], world.model.colliders), false);
    const resident = h.document
      .querySelectorAll('[data-section-npc]')
      .find((el) => el.dataset.sectionNpc === 'civic-section:' + section.type);
    resident.click();
    assert.equal(
      h.document.getElementById('modalTitle').textContent,
      'A chat with ' + section.resident,
    );
    h.document.getElementById('closeModal').click();
    h.api.installDialog('led');
    assert.equal(h.document.getElementById('installArea').value, section.name);
    h.document.getElementById('closeModal').click();
  }
});

// The work a technician leaves behind in the town. Every place there has a controller of its own:
// what was last installed at it stays, and a program left running goes on (sim/town-runner.js).
//
// A destination's profile keeps `standing`, { [place]: { key, language, running, local } }: which
// project is installed there (its key in profile.projects), whether its program runs, and the
// readings it was left with. `spots` are the work areas the technician put down themselves,
// [{ id, name, x, z, facing, y }].
import { MOST_SPOTS } from '../world/iot-site-list.js';

const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// The same all over town, whichever place reads it.
const SHARED = new Set([
  'light',
  'rain',
  'wind',
  'windDirection',
  'cloud',
  'humidity',
  'outdoorTemp',
  'clock',
  'forecast',
  'solar',
  // Read from the streets themselves.
  'vibration',
  'bay',
  'spaces',
  'pedRequest',
]);
// The readings of a place's own sensors that belong to that place alone.
export function localReadings(devices, env) {
  const local = {};
  for (const { signal } of devices)
    if (signal && !SHARED.has(signal) && Number.isFinite(env[signal])) local[signal] = env[signal];
  return local;
}

// Free build has a project for each place in the town, and one for the home. Work done before
// places had their own stays in the home's, wherever its devices are.
export function freeProjectKey(projects, place) {
  if (!place) return 'free';
  const own = 'free@' + place;
  return !projects[own] && projects.free?.devices?.some((d) => d.area === place) ? 'free' : own;
}
// Takes away all that is at a place: its own project, and its devices in one it shares with the home.
export function forgetPlace({ standing, projects }, place) {
  if (standing) delete standing[place];
  delete projects['free@' + place];
  if (projects.free?.devices)
    projects.free.devices = projects.free.devices.filter((d) => d.area !== place);
}
export const isFreeKey = (key) => key === 'free' || !!key?.startsWith('free@');

// What stands in the town apart from the place (and the project) that is open on the bench. `exists` says whether a
// place is there at all. Pins are only unique on one controller, so `shared` has the same devices
// with pins that are unique in the whole town.
export function standingWork(profile, { open = null, openKey = null, exists = () => true } = {}) {
  const work = [];
  for (const [place, { key, language, running, local }] of Object.entries(profile.standing || {})) {
    if (place === open || key === openKey || !exists(place)) continue;
    const project = profile.projects[key],
      devices = (project?.devices || []).filter((d) => d.area === place);
    if (!devices.length) continue;
    work.push({
      place,
      devices,
      // A project kept from before may control other rooms with the same board.
      wired: project.devices,
      shared: devices.map((d) => ({ ...d, pin: place + ':' + d.pin })),
      board: project.board || 'ESP32',
      language,
      code: project.code?.[language],
      running: !!running,
      local: local || {},
      outputs: {},
      scales: {},
      env: local || {},
    });
  }
  return work;
}
// Outputs by the pins that are unique in the whole town.
export const sharedPins = (place, values) =>
  Object.fromEntries(Object.entries(values).map(([pin, v]) => [place + ':' + pin, v]));

export const SPOT_NAME_LENGTH = 28;
// A name for a new work area that no other place has: areas are known by their names.
export function spotName(wanted, taken) {
  const asked = String(wanted || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, SPOT_NAME_LENGTH)
      .trim(),
    // (Work is kept by the place's name, so not one that every object has, such as "constructor".)
    base = asked && !(asked in {}) ? asked : 'My work area',
    used = new Set([...taken].map((n) => n.toLowerCase()));
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) {
    const end = ' ' + i;
    name = base.slice(0, SPOT_NAME_LENGTH - end.length) + end;
  }
  return name;
}

const reading = ([signal, v]) => /^[a-z]+\d?$/i.test(signal) && Number.isFinite(v);
export function sanitizeStanding(standing) {
  if (!isRecord(standing)) return {};
  return Object.fromEntries(
    Object.entries(standing)
      .filter(([place, s]) => place.length <= 80 && isRecord(s) && typeof s.key === 'string')
      .slice(0, 200)
      .map(([place, s]) => [
        place,
        {
          key: s.key,
          language: s.language === 'python' ? 'python' : 'cpp',
          running: s.running === true,
          local: Object.fromEntries(
            Object.entries(isRecord(s.local) ? s.local : {})
              .filter(reading)
              .slice(0, 40),
          ),
        },
      ]),
  );
}
export function sanitizeSpots(spots) {
  if (!Array.isArray(spots)) return [];
  const names = new Set();
  return spots
    .filter(
      (s) =>
        isRecord(s) &&
        typeof s.id === 'string' &&
        /^[\w-]{1,40}$/.test(s.id) &&
        typeof s.name === 'string' &&
        s.name.trim() &&
        s.name.length <= SPOT_NAME_LENGTH &&
        [s.x, s.z, s.facing].every(Number.isFinite) &&
        !names.has(s.name) &&
        names.add(s.name),
    )
    .slice(0, MOST_SPOTS)
    .map(({ id, name, x, z, facing, y }) => ({
      id,
      name,
      x,
      z,
      facing,
      y: Number.isFinite(y) ? y : 0,
    }));
}

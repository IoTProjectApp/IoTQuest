// The programs left running at the town's work areas while the technician is somewhere else. Each
// place has a controller of its own, so each has its own runtime and its own readings.
import { Runtime } from './runtime.js';
import { advanceEnvironment } from '../game/weather.js';

const signature = ({ code, language, board, devices }) =>
  JSON.stringify([
    code,
    language,
    board,
    devices.map((d) => [d.id, d.pin, d.power, d.ground, d.resistorConnected]),
  ]);

export class TownRunner {
  constructor() {
    this.places = new Map();
  }
  // What runs where: [{ place, code, language, devices, board, local }]. A program that is already
  // running goes on; `local` are the readings its place starts with.
  set(list) {
    const next = new Map();
    for (const program of list) {
      const key = signature(program),
        running = this.places.get(program.place);
      if (running?.key === key) next.set(program.place, running);
      else next.set(program.place, { ...program, key, local: { ...program.local } });
    }
    this.places = next;
  }
  // Runs every program `count` times for `ms` each. `shared` is the weather and everything else
  // all places have in common; `passing` says at which places somebody is walking by.
  step(shared, passing = {}, ms = 200, count = 1) {
    const results = {};
    for (const [name, place] of this.places) {
      if (place.error) continue;
      try {
        place.runtime ??= new Runtime(place.code, place.language, place.devices, place.board);
        let result;
        for (let i = 0; i < count; i++) {
          const env = { ...shared, ...place.local };
          if ('motion' in place.local) env.motion = passing[name] ? 1 : 0;
          result = place.runtime.step(env, ms);
          // Beds dry out and are watered, rooms warm up and are cooled, each at its own place.
          const after = advanceEnvironment(env, place.devices, result.outputs, ms / 1000, {
            scales: result.outputScales,
          });
          for (const signal of Object.keys(place.local)) place.local[signal] = after[signal];
        }
        results[name] = {
          outputs: result.outputs,
          scales: result.outputScales,
          env: { ...place.local },
        };
      } catch (e) {
        // Said once; the place then stands still until its program is changed.
        place.error = e.message;
        results[name] = { error: e.message };
      }
    }
    return results;
  }
}

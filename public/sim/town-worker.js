// Runs the town's own programs (town-runner.js) away from the page, one worker for them all.
import { TownRunner } from './town-runner.js';
const runner = new TownRunner();
self.onmessage = ({ data }) => {
  if (data.programs) runner.set(data.programs);
  if (data.env)
    self.postMessage({
      type: 'town',
      results: runner.step(data.env, data.passing, data.ms, data.count),
    });
};

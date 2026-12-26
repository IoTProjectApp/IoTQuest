import { locationById } from '../game/locations.js';
import { addOwnPeople } from '../people/people-settings.js';
import { addCommunityWorld } from './community-world.js';
import { closeHouse } from './house-front.js';
import { addIotSites } from './iot-sites.js';
import { createRegionalModel } from './regions.js';
import { setTreesBack, settleFurniture } from './settle-furniture.js';
import { applyWorldLayout } from './world-layout.js';

// A destination's world: built by code, with the town around it and the hand-placed changes saved by
// the world editor (data/world-layout.js).
export function buildWorldModel(id) {
  const model = createRegionalModel(id || 'legacy');
  model.cityId = id || 'legacy';
  addCommunityWorld(model, locationById(id));
  // People added in the Character Editor (data/people.js) join after the hand-placed changes.
  applyWorldLayout(model, id || 'legacy');
  setTreesBack(model);
  settleFurniture(model);
  closeHouse(model);
  // The outdoor work areas take the ground that everything else has left free.
  addIotSites(model);
  return addOwnPeople(model, id || 'legacy');
}

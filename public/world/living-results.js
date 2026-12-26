// What the student's program changes in the garden and the house, for all to see: watered soil turns
// dark, thirsty plants hang their leaves and lift them again once they have had a drink, and
// curtains blow in the wind of a fan.
import { clamp } from './world-math.js';

const DRY = 30,
  WET = 85;
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, f) =>
  '#' +
  channels(a)
    .map((v, i) =>
      Math.round(v + (channels(b)[i] - v) * clamp(f, 0, 1))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const SOIL = { dry: '#a08a62', damp: '#6f5a3c', wet: '#3b2c1d' },
  LEAF = { dry: '#b6a369', wet: '#809584' },
  FRUIT = { dry: '#b59a66', ripe: '#cf7756' };
export const soilColour = (moisture) =>
  moisture < 45
    ? blend(SOIL.dry, SOIL.damp, (moisture - 8) / 37)
    : blend(SOIL.damp, SOIL.wet, (moisture - 45) / 40);
// How thirsty and how drowned a plant is, each 0–1, a little either side of what the quests call dry
// and wet.
export const plantMood = (moisture) => ({
  dry: clamp((DRY + 4 - moisture) / 10, 0, 1),
  wet: clamp((moisture - WET + 3) / 8, 0, 1),
});
// Turns a leaf about where it joins the stem: rise is how far its tip points up, in radians.
function pose(leaf, rise) {
  if (!leaf.joint) {
    const heading = -(leaf.rotation?.[1] || 0),
      reach = leaf.size[0] * 0.4;
    leaf.joint = {
      heading,
      reach,
      at: [
        leaf.pos[0] - Math.cos(heading) * reach,
        leaf.pos[1],
        leaf.pos[2] - Math.sin(heading) * reach,
      ],
    };
  }
  const { heading, reach, at } = leaf.joint,
    way = [Math.cos(heading) * Math.cos(rise), Math.sin(rise), Math.sin(heading) * Math.cos(rise)],
    turn = Math.asin(-way[2]),
    tilt = Math.atan2(way[1], way[0]);
  // Rolled so that its face stays up.
  leaf.rotation = [Math.atan2(Math.sin(tilt) * Math.sin(turn), Math.cos(tilt)), turn, tilt];
  for (let i = 0; i < 3; i++) leaf.pos[i] = at[i] + way[i] * reach;
}
export class LivingResults {
  // Beds are what the soil sensor stands in, not the open ground.
  find(model) {
    this.model = model;
    this.count = model.objects.length;
    this.beds = model.objects.filter(
      (m) =>
        m.surface === 'soil' &&
        !m.device &&
        m.pos[1] > 0.2 &&
        m.size[0] * m.size[2] < 40 &&
        m.size[1] < 0.2,
    );
  }
  // moisture: 0–100. It is seen to change over a few seconds, however fast the clock runs.
  update(model, moisture, dt, reduced) {
    if (this.model !== model) {
      this.find(model);
      this.moisture = moisture;
    } else if (this.count !== model.objects.length) this.find(model);
    this.moisture =
      reduced || Math.abs(moisture - this.moisture) < 0.05
        ? moisture
        : this.moisture + (moisture - this.moisture) * (1 - Math.exp(-dt * 1.4));
    if (this.moisture === this.shown?.moisture && this.shown.model === model) return;
    this.shown = { moisture: this.moisture, model };
    const soil = soilColour(this.moisture),
      { dry, wet } = plantMood(this.moisture);
    for (const m of this.beds) m.color = soil;
    for (const plant of model.plants) {
      for (const leaf of plant.leaves) {
        leaf.fresh ??= leaf.color;
        leaf.color = blend(blend(leaf.fresh, LEAF.dry, dry), LEAF.wet, wet);
        pose(leaf, (leaf.restTilt ?? 0.25) + 0.1 - dry * 1.05 - wet * 0.4);
      }
      for (const fruit of plant.fruits || [plant.fruit])
        fruit.color = blend(FRUIT.ripe, FRUIT.dry, dry);
    }
  }
}
// How hard the fans and air conditioners blow on something at `pos`, 0–1.
export function breezeAt(breezes, pos) {
  let most = 0;
  for (const b of breezes || []) {
    const far = Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]);
    most = Math.max(most, b.level * clamp(1.15 - far / 14, 0, 1));
  }
  return most;
}

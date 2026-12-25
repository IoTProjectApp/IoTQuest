// What each rigged character wears on top of their model (see three-characters.js): clothes
// recoloured so neighbours who share a model do not look like twins, work wear (hi-vis vests,
// hard hats), caps and backpacks, and badges painted onto the clothes' own texture.
//
// An outfit: { top, bottom (colours for the shirt and the trousers or shorts), stripes (a second
// colour for a striped top), vest ({ color, text }: a hi-vis vest, with lettering on the back),
// hat ({ kind: 'hardhat' | 'cap' | 'beanie' | 'sunhat' | 'bucket' | 'beret' | 'helmet' |
// 'headband' | 'headscarf' | 'turban', color }), glasses ({ kind: 'glasses' | 'sunglasses',
// color: the frame's }), tie ({ kind: 'tie' | 'bowtie', color }), jacket, coat, dress, skirt,
// apron, gloves, shoes, mask, scarf, lanyard, watch, backpack and tablet (colours), badge ('medical' |
// 'lifeguard' | 'name': painted on the chest), wardrobe (their own clothes taken off or swapped for
// another model's, see character-wardrobe.js), and the technicians' gear (three-gear.js): pack
// ({ color, trim, logo }), toolbelt ({ color, pouch, low }), cargo and patch ({ color, trim }) and
// knot (a hair knot's colour) }. Every field is optional; a fixed pick per person
// keeps someone dressed the same from one visit to the next. The code here dresses no one in the
// newer pieces (jackets to watches): the Character Editor can.

const TOPS = [
  '#2f5d8a',
  '#a23b3b',
  '#3f7d4e',
  '#e3d9c6',
  '#5b4a7a',
  '#d08a2e',
  '#2b2f36',
  '#7fa7c9',
  '#b5566e',
  '#6b7b3a',
];
const BOTTOMS = ['#2a3446', '#3b3b3b', '#5a4632', '#6e7681', '#22385c', '#8a7a5c'];
const STRIPES = ['#f2efe6', '#1f2430', '#e8c547'];
const CAPS = ['#1f3b73', '#b23a3a', '#2d2d2d', '#3f7d4e'];
const PACKS = ['#2d3e50', '#7a2e2e', '#3c5a3c', '#5b4a7a', '#222222'];

// The technicians: who plays each appearance in the settings, what they wear and how they look.
// Two wear the dark teal uniform with its yellow tool pack; the third the grey hoodie and the black
// IoTQuest pack. Their toolbox keeps the colour chosen in the settings.
const UNIFORM = {
    top: '#1f5a5c',
    bottom: '#1d4a4e',
    gloves: '#2b2f33',
    watch: '#2b2f36',
    tablet: '#4fd8ff',
    pack: { color: '#cf8420', trim: '#8a5410' },
    toolbelt: { color: '#33302c', pouch: '#3d3a35' },
    cargo: { color: '#1d4a4e', trim: '#d8c9a4' },
    patch: { color: '#d8c9a4', trim: '#143a3c' },
  },
  // Under swapped clothes, in their colour, so that no gap at a hem shows.
  UNDER = { color: '#1f5a5c', bottom: '#1d4a4e', socks: '#17181a' };
const TECHNICIANS = {
  '🧑‍🔧': {
    model: 'Megan',
    outfit: {
      ...UNIFORM,
      knot: '#4a2d18',
      wardrobe: { top: 'Kate', shoes: 'Chad', base: UNDER },
    },
    appearance: { hair: { style: 'own', color: '#4a2d18' } },
  },
  '👩🏽‍🔧': {
    model: 'Kate',
    outfit: {
      ...UNIFORM,
      knot: '#17120f',
      wardrobe: { bottom: 'Megan', shoes: 'Chad', base: UNDER },
    },
    appearance: { skin: '#a86d45', hair: { style: 'own', color: '#17120f' } },
  },
  '👨🏻‍🔧': {
    model: 'Josh',
    outfit: {
      top: '#6b6a68',
      bottom: '#33353a',
      watch: '#1c1e22',
      pack: { color: '#26282d', trim: '#d9a02a', logo: { text: 'IoTQuest', color: '#e8b23a' } },
      toolbelt: { color: '#2c241c', pouch: '#4a3a28', low: 0.05 },
      cargo: { color: '#33353a', trim: '#1f2024' },
      wardrobe: {
        top: 'Adam',
        shoes: 'Chad',
        base: { color: '#5d5c5a', bottom: '#33353a', socks: '#17181a' },
      },
    },
    appearance: {},
  },
};
export const TECHNICIAN_LOOKS = Object.keys(TECHNICIANS);
// The technician { model, outfit, appearance } for the appearance chosen in the settings.
export const technicianLook = (chosen) => TECHNICIANS[chosen] || TECHNICIANS[TECHNICIAN_LOOKS[0]];
// A judo gi: white top and trousers (the belt is drawn by the class).
export const JUDO_GI = Object.freeze({ top: '#f3f1ea', bottom: '#f3f1ea' });

const BY_ID = {
  'civic:hospital': { badge: 'medical' },
  'recreation:pool': { badge: 'lifeguard' },
  'worker:business-office:1': { badge: 'name' },
};
// A string hash with its bits well mixed (MurmurHash3's finish), so ids that differ only in
// their last character ('football:1', 'football:2') still get unrelated picks.
const hash = (text) => {
  let h = [...text].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
const pick = (list, h) => list[h % list.length];

// The outfit for a resident or background person with this id.
export function outfitFor(id) {
  if (BY_ID[id]) return BY_ID[id];
  const h = hash(id);
  const outfit = { top: pick(TOPS, h), bottom: pick(BOTTOMS, h >>> 4) };
  if (id.startsWith('worker:factory-floor'))
    return { ...outfit, vest: { color: '#ff7a1a' }, hat: { kind: 'hardhat', color: '#f2c318' } };
  if (id.startsWith('worker:loading-bay')) return { ...outfit, vest: { color: '#ff7a1a' } };
  if ((h >>> 8) % 4 === 0) outfit.stripes = pick(STRIPES, h >>> 12);
  // Outdoors: some sports players wear caps; some passengers carry backpacks.
  if (/^(football|basketball|outdoorgym):/.test(id) && (h >>> 16) % 3 === 0)
    outfit.hat = { kind: 'cap', color: pick(CAPS, h >>> 18) };
  if (/^(bus|parent):/.test(id) && (h >>> 16) % 2 === 0) outfit.backpack = pick(PACKS, h >>> 18);
  return outfit;
}

// The town's people: which model plays each, what they wear and how they look, so that a street of
// seventeen models is a street of different people. Every pick is fixed by who they are: nobody
// changes from one visit to the next. The household and people in uniform are cast by hand and
// look as their models do. The game and the Character Editor both start from this.
import { HAND_CAST, castFor, isWoman, WOMEN } from './people-cast.js';
import { outfitFor } from './character-outfits.js';
import { canChange, REGIONS } from './character-wardrobe.js';

// Hair, and skin for the models whose skin can be toned (the others are made in one piece).
const BLACK = '#17120f',
  DARK = '#3a2416',
  BROWN = '#5e3b21',
  LIGHT = '#8a5a32',
  FAIR = '#c79a58',
  RED = '#7c2e16',
  GREY = '#9a9590';
const own = {},
  tan = { skin: '#c78e63', hair: BLACK },
  olive = { skin: '#b47a50', hair: DARK },
  brown = { skin: '#a86d45', hair: BLACK },
  deep = { skin: '#86522f', hair: BLACK },
  darkest = { skin: '#633b22', hair: BLACK };
const PALE = [
    own,
    own,
    { hair: BROWN },
    { hair: LIGHT },
    { hair: FAIR },
    { hair: RED },
    tan,
    olive,
    brown,
    deep,
  ],
  DEEP = [own, own, { hair: DARK }, deep, darkest];
const ELDER = [{ hair: GREY }, { hair: '#cfcac2' }];
const COLOURING = {
  Megan: PALE,
  Kate: PALE,
  Sophie: PALE,
  Louise: PALE,
  Jody: PALE,
  Josh: PALE,
  Bryce: PALE,
  Brian: [own, tan, olive, brown, deep],
  Leonard: PALE,
  Elizabeth: DEEP,
  Martha: DEEP,
  Shannon: [own, own, olive, brown, deep],
  Adam: [own, { hair: DARK }, { hair: BROWN }, brown],
};
// Clothes from another model's wardrobe, for some of those who play each.
const SWAPS = {
  Megan: { top: 'Jody' },
  Kate: { top: 'Megan' },
  Louise: { top: 'Kate' },
  Martha: { top: 'Megan', bottom: 'Megan' },
  Josh: { top: 'Leonard' },
  Bryce: { top: 'Adam', bottom: 'Brian' },
  Leonard: { top: 'Brian', bottom: 'Brian' },
  Brian: { top: 'Leonard' },
};
// Children are played by the younger faces, in a child's clothes.
const GIRLS = ['Megan', 'Sophie', 'Jody', 'Shannon'],
  BOYS = ['Leonard', 'Josh', 'Shannon'],
  AT_SCHOOL = {
    Josh: { top: 'Adam', shoes: 'Brian' },
    Leonard: { top: 'Shannon', shoes: 'Brian' },
  };

// Dressed for what they are doing: { women, men (who can wear it), wear(number) → outfit }.
const SWIMWEAR = ['#c8382f', '#1f4e79', '#2b2f36', '#2f7d6b'],
  TEAMS = [
    { top: '#c8322b', bottom: '#f1efe8' },
    { top: '#2a5fb0', bottom: '#1c2740' },
  ],
  KEEPER = { top: '#e0b62c', bottom: '#2b2f36' };
// Their legs are only as slim as the trousers they were modelled in.
const LOOSE_TROUSERS = ['Josh', 'Leonard', 'Brian'];
const DRESSED_FOR = [
  [
    /^swimmer:(\d+)$/,
    {
      women: ['Megan', 'Jody', 'Kate'],
      men: ['Josh', 'Leonard', 'Bryce'],
      wear: (n) => {
        const color = SWIMWEAR[n % SWIMWEAR.length];
        return {
          top: color,
          bottom: color,
          wardrobe: {
            top: 'off',
            bottom: 'off',
            base: { color, sleeves: 'vest', legs: 'shorts', socks: color },
          },
        };
      },
    },
  ],
  [
    /^football:(\d+)$/,
    {
      women: ['Megan', 'Kate', 'Elizabeth', 'Shannon', 'Jody'],
      men: ['Josh', 'Leonard', 'Bryce', 'Adam', 'Brian'],
      wear: (n) => {
        const kit = n % 5 ? TEAMS[Math.floor(n / 5) % 2] : KEEPER;
        return {
          ...kit,
          wardrobe: {
            top: 'Shannon',
            bottom: 'Shannon',
            shoes: 'Shannon',
            base: { color: kit.top, bottom: kit.bottom, socks: '#f1efe8' },
          },
        };
      },
    },
  ],
  [
    /^basketball:(\d+)$/,
    {
      women: ['Kate', 'Megan', 'Elizabeth', 'Shannon', 'Jody'],
      men: ['Josh', 'Leonard', 'Bryce', 'Adam'],
      wear: (n) => {
        const kit =
          n < 3 ? { top: '#d9772b', bottom: '#2b2f36' } : { top: '#f1efe8', bottom: '#5b3f8c' };
        return {
          ...kit,
          wardrobe: {
            top: 'Brian',
            bottom: 'Bryce',
            shoes: 'Bryce',
            base: { color: kit.top, bottom: kit.bottom },
          },
        };
      },
    },
  ],
];

// A hash with its bits well mixed, for one question (salt) about one person.
const pickFor = (id, salt) => {
  let h = [...(salt + '|' + id)].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 11);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};
const round = (v) => Math.round(v * 100) / 100;

// An outfit as this model can wear it: nobody borrows their own clothes, and a model made in one
// piece keeps what it has on.
export function wornBy(model, outfit) {
  if (!outfit.wardrobe) return outfit;
  const { wardrobe, ...rest } = outfit;
  if (!canChange(model)) return rest;
  const theirs = { ...wardrobe };
  for (const region of REGIONS) if (theirs[region] === model) delete theirs[region];
  return { ...rest, wardrobe: theirs };
}

// { model, outfit, appearance } for someone. woman: where their name does not tell; child: a
// child; model: who plays them, if that has been chosen (in the Character Editor).
export function castingFor(
  id,
  name = '',
  { woman = isWoman(id, name), child = false, model } = {},
) {
  const chance = (salt) => pickFor(id, salt),
    pick = (list, salt) => list[Math.floor(chance(salt) * list.length)],
    role = DRESSED_FOR.find(([is]) => is.test(id)),
    number = role && Number(role[0].exec(id)[1]),
    // By number, so that no two of a team are the same.
    among = (list, n) => list[n % list.length],
    plays =
      model ||
      (role
        ? among(woman ? role[1].women : role[1].men, number)
        : child
          ? pick(woman ? GIRLS : BOYS, 'child')
          : castFor(id, name, woman)),
    outfit = role ? role[1].wear(number) : { ...outfitFor(id) },
    appearance = {};
  if (HAND_CAST(id)) return { model: plays, outfit, appearance };
  const colours = COLOURING[plays];
  if (colours) {
    const old = !child && !outfit.hat && chance('old') < 0.12,
      { skin, hair } = pick(old && plays !== 'Adam' ? ELDER : colours, 'colours');
    if (skin) appearance.skin = skin;
    if (hair && plays !== 'Brian') appearance.hair = { style: 'own', color: hair };
    // Tight curls or a close crop suit the darker colourings, under no hat.
    if (skin && !outfit.hat && chance('curls') < 0.35)
      appearance.hair = {
        style: WOMEN.includes(plays) || chance('crop') < 0.4 ? 'curly' : 'buzz',
        color: BLACK,
      };
    // Hair up in a knot, on the models whose hair is drawn back.
    if (
      woman &&
      ['Megan', 'Kate'].includes(plays) &&
      !outfit.hat &&
      appearance.hair?.style !== 'curly' &&
      chance('knot') < 0.4
    )
      outfit.knot = appearance.hair?.color || BROWN;
    if (outfit.knot) appearance.hair = { style: 'own', color: outfit.knot };
    if (!child && !woman && plays !== 'Adam' && chance('beard') < 0.3)
      appearance.beard = { kind: pick(['stubble', 'stubble', 'short'], 'kind') };
  }
  // (Swimmers are placed by how deep a body of the model's own height floats.)
  if (!id.startsWith('swimmer:')) appearance.height = round(0.95 + chance('height') * 0.1);
  if (!child) appearance.build = round(chance('build') * 0.9 - 0.4);
  // Under someone else's clothes, a layer in the same colour: no gap shows at the waist.
  const swap = child ? AT_SCHOOL[plays] : !outfit.vest && chance('swap') < 0.45 && SWAPS[plays];
  if (role) {
    // Loose trousers stay on under a kit.
    if (LOOSE_TROUSERS.includes(plays) && outfit.wardrobe.bottom !== 'off') {
      delete outfit.wardrobe.bottom;
      delete outfit.wardrobe.shoes;
    }
  } else if (swap)
    outfit.wardrobe = { ...swap, base: { color: outfit.top, bottom: outfit.bottom } };
  return { model: plays, outfit: wornBy(plays, outfit), appearance };
}

// Where each city's town stands (realm-scene.js builds it, realm-view.js lights it).
//
// sky: one of SKIES. land: 'isles' (cliffs and floating islands over a sea of cloud) or 'valley'
// (open country with a river, see country.js). beyond: what stands on the horizon of a valley.
// feature: what the garden by the bridge is built round. crossing: a tram on the bridge, besides
// people. strands: whether the great tree is hung with vines. colours: changes to the city's theme.
// magic: whether plants shine and crystals grow. trees: leaf colours in open country.

// Colours by day (linear light); realmLight mixes them with the night, the weather and the hour.
// sun and glow: sunlight and the sky round the sun; crest and shade: the bright tops and the hollows
// of clouds (shade is a share of the mist); cover: more or less cloud, and how evenly it is lit.
export const SKIES = {
  // Early, late and in the night; by day such a town has the `lilac` sky.
  violet: {
    power: 0.86,
    sun: [1, 0.79, 0.63],
    glow: [1, 0.42, 0.26],
    zenith: [0.075, 0.034, 0.235],
    horizon: [0.5, 0.215, 0.4],
    above: [0.38, 0.29, 0.52],
    below: [0.17, 0.115, 0.17],
    mist: [0.42, 0.26, 0.5],
    crest: [0.62, 0.215, 0.44],
    shade: [0.3, 0.22, 0.44],
    cover: [0, 0.45],
  },
  // A clear day over the violet towns: a blue sky, with a breath of lilac in the clouds.
  lilac: {
    power: 1.06,
    sun: [1, 0.9, 0.75],
    glow: [1, 0.82, 0.62],
    zenith: [0.055, 0.155, 0.54],
    horizon: [0.52, 0.6, 0.88],
    above: [0.53, 0.59, 0.76],
    below: [0.33, 0.3, 0.25],
    mist: [0.65, 0.71, 0.95],
    crest: [1.16, 1.06, 1.1],
    shade: [0.57, 0.57, 0.74],
    cover: [0.06, 0.8],
  },
  // Lavender-grey banks edged with gold, and long rays.
  gold: {
    power: 1,
    sun: [1, 0.76, 0.46],
    glow: [1, 0.62, 0.28],
    zenith: [0.17, 0.32, 0.6],
    horizon: [1.5, 0.88, 0.36],
    above: [0.6, 0.59, 0.62],
    below: [0.36, 0.27, 0.18],
    mist: [0.66, 0.6, 0.55],
    crest: [1.6, 1.05, 0.58],
    shade: [0.5, 0.52, 0.58],
    cover: [0.01, 0.58],
  },
  // A clear morning with white heaps of cloud.
  blue: {
    power: 1.06,
    sun: [1, 0.91, 0.74],
    glow: [1, 0.86, 0.6],
    zenith: [0.045, 0.17, 0.56],
    horizon: [0.4, 0.6, 0.86],
    above: [0.52, 0.62, 0.78],
    below: [0.34, 0.31, 0.24],
    mist: [0.66, 0.75, 0.9],
    crest: [1.12, 1.1, 1.06],
    shade: [0.56, 0.61, 0.74],
    cover: [0.075, 0.85],
  },
  // The end of a warm day: pink cloud over an orange horizon.
  rose: {
    power: 0.95,
    sun: [1, 0.68, 0.42],
    glow: [1, 0.48, 0.24],
    zenith: [0.42, 0.31, 0.5],
    horizon: [1.6, 0.66, 0.24],
    above: [0.62, 0.5, 0.54],
    below: [0.36, 0.23, 0.16],
    mist: [0.8, 0.52, 0.42],
    crest: [1.7, 0.78, 0.44],
    shade: [0.56, 0.42, 0.5],
    cover: [-0.01, 0.62],
  },
};

const GREENS = ['#4f7a34', '#5f8a3a', '#3f6a34', '#789a3e'],
  AUTUMN = ['#c8402a', '#d9762a', '#e0a83a', '#a8322e', '#6f8a3a', '#c25a2a'],
  DRY = ['#7f8a44', '#96934a', '#6a7a3a', '#a8944a'],
  PALMS = ['#4f8a3a', '#6a9a3e', '#3f7a3e', '#86a84a'],
  PINES = ['#2f5a3c', '#3a6a44', '#28503a', '#4a7a4a'],
  JACARANDA = ['#6f9a3a', '#86b03e', '#9a78d8', '#5f8a3a', '#7fae44', '#a98ae0'];
// The streets and square Melbourne's suburbs share: its skyline, its river and its trams.
const MELBOURNE = {
  sky: 'blue',
  land: 'valley',
  beyond: 'skyline',
  feature: 'beds',
  crossing: 'tram',
  trees: JACARANDA,
  hills: 14,
  homes: 'chimney',
  // Wisteria on the great tree.
  strands: true,
  colours: { vine: '#a585ee', vine2: '#c3a6ff', leaf: '#8fb83a', leaf2: '#a9c94a' },
};

const SCENES = {
  legacy: { sky: 'violet', land: 'isles', lava: true, magic: true, feature: 'lilies' },
  // From the pictures of a limestone castle, a crystal realm, a titanium castle and a sandstone
  // citadel, each above the clouds.
  pontremoli: { sky: 'gold', land: 'isles', magic: true, feature: 'lilies' },
  yarravalley: { sky: 'gold', land: 'isles', magic: true, feature: 'lilies' },
  broadmeadows: { sky: 'blue', land: 'isles', magic: true, feature: 'lilies' },
  mandawa: { sky: 'blue', land: 'isles', magic: true, feature: 'fountain' },
  macedon: { sky: 'violet', land: 'isles', magic: true, feature: 'lilies' },
  boxhill: { sky: 'rose', land: 'isles', magic: true, feature: 'koi' },
  frankston: { sky: 'blue', land: 'isles', magic: true, feature: 'lilies' },
  merida: { sky: 'gold', land: 'isles', magic: true, feature: 'lilies' },
  bergen: { sky: 'violet', land: 'isles', magic: true, feature: 'lilies' },
  // Open country.
  kyoto: {
    sky: 'rose',
    beyond: 'woods',
    feature: 'koi',
    trees: AUTUMN,
    colours: { leaf: '#d8342a', leaf2: '#ee6a2c' },
  },
  stellenbosch: {
    sky: 'gold',
    beyond: 'mountains',
    feature: 'vines',
    fields: 'vines',
    colours: { leaf: '#a3a236', leaf2: '#7f8f34', bloom: '#e0408a', bloom2: '#9a7ad0' },
  },
  richmond: MELBOURNE,
  fitzroy: MELBOURNE,
  brunswick: MELBOURNE,
  footscray: { ...MELBOURNE, sky: 'gold' },
  stkilda: { ...MELBOURNE, sky: 'rose' },
  brisbane: { ...MELBOURNE, crossing: null, feature: 'lilies', hills: 24 },
  auckland: { sky: 'blue', beyond: 'skyline', feature: 'beds', hills: 40 },
  marrakech: { sky: 'rose', beyond: 'mountains', feature: 'fountain', trees: PALMS, dry: true },
  lamu: { sky: 'blue', beyond: 'dunes', feature: 'lilies', trees: PALMS, dry: true, sea: true },
  bolgatanga: { sky: 'gold', beyond: 'dunes', feature: 'beds', trees: DRY, dry: true, hills: 18 },
  hawassa: { sky: 'gold', beyond: 'woods', feature: 'beds', sea: true },
  aswan: { sky: 'gold', beyond: 'dunes', feature: 'lilies', trees: PALMS, dry: true, hills: 34 },
  chendamangalam: { sky: 'gold', beyond: 'woods', feature: 'koi', trees: PALMS, sea: true },
  shimla: { sky: 'rose', beyond: 'peaks', feature: 'lilies', trees: PINES },
  beijing: { sky: 'gold', beyond: 'woods', feature: 'koi', trees: AUTUMN },
  yogyakarta: { sky: 'rose', beyond: 'mountains', feature: 'koi', trees: PALMS, fields: 'rows' },
  hue: { sky: 'rose', beyond: 'woods', feature: 'koi', trees: PALMS, fields: 'rows' },
  safranbolu: { sky: 'blue', beyond: 'woods', feature: 'fountain' },
  diriyah: { sky: 'rose', beyond: 'dunes', feature: 'fountain', trees: PALMS, dry: true },
  cordoba: { sky: 'blue', beyond: 'woods', feature: 'fountain', trees: DRY, fields: 'rows' },
  falmouth: { sky: 'blue', beyond: 'fields', feature: 'beds', sea: true },
  cusco: { sky: 'blue', beyond: 'peaks', feature: 'beds', trees: DRY, fields: 'rows' },
  paraty: { sky: 'gold', beyond: 'mountains', feature: 'lilies', trees: PALMS, sea: true },
  gippsland: { sky: 'gold', beyond: 'fields', feature: 'beds', fields: 'rows' },
  westerndistrict: { sky: 'blue', beyond: 'fields', feature: 'beds', trees: DRY, fields: 'rows' },
};

// The town's own streets and walls: a violet cast for the gothic towns at dusk, plain daylight
// elsewhere, and in them too by day.
const GOTHIC = {
    walls: [0.44, 0.365, 0.46],
    roads: [0.075, 0.062, 0.088],
    marks: [0.85, 0.5, 0.15],
    lawn: [0.66, 0.6, 0.62],
    rock: '#4f4353',
  },
  PLAIN = {
    walls: [0.74, 0.68, 0.62],
    roads: [0.07, 0.068, 0.072],
    marks: [0.72, 0.66, 0.54],
    lawn: [0.86, 0.88, 0.74],
    rock: '#7a6a58',
  };

const cache = new Map();
export function sceneFor(city) {
  const id = SCENES[city] ? city : 'legacy';
  if (!cache.has(id)) {
    const scene = { land: 'valley', trees: GREENS, hills: 26, ...SCENES[id] };
    cache.set(id, {
      ...(scene.sky === 'violet' ? { ...GOTHIC, noon: { ...PLAIN, palette: SKIES.lilac } } : PLAIN),
      ...scene,
      palette: SKIES[scene.sky],
      open: scene.land === 'valley',
    });
  }
  return cache.get(id);
}

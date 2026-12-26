// The outdoor work areas every city has besides its buildings: what each is called, who looks after
// it and whereabouts in the town it belongs. iot-sites.js finds the ground for them and builds them,
// iot-site-fixtures.js has what stands there, and quests/site-quests.js the quest at each.
//
// near: where it would like to be, in metres from the middle of the first crossroads (the town's
// grid runs from -48 to 192 across and -96 to 96 down). The nearest free ground is taken.
const site = (type, name, keeper, role, fixture, near) => ({
  type: 'site:' + type,
  name,
  keeper,
  role,
  fixture,
  near,
});
export const IOT_SITES = [
  site(
    'lights',
    'Footpath lights',
    'Street lighting crew',
    'Looks after the lamps along the footpaths',
    'lights',
    [15, 11],
  ),
  site(
    'recycling',
    'Recycling point',
    'Recycling collector',
    'Empties the bins',
    'recycling',
    [11, 36],
  ),
  site(
    'charging',
    'Charging bay',
    'Car club manager',
    'Runs the shared cars',
    'charging',
    [59, 12],
  ),
  site(
    'garden',
    'Community garden',
    'Garden volunteer',
    'Grows vegetables with the neighbours',
    'garden',
    [-30, -60],
  ),
  site(
    'weather',
    'Weather mast',
    'Storm warden',
    'Warns the town of bad weather',
    'weather',
    [66, -60],
  ),
  site(
    'drain',
    'Storm drain',
    'Drainage engineer',
    'Keeps the streets from flooding',
    'drain',
    [83, 13],
  ),
  site(
    'air',
    'Air quality post',
    'Air quality officer',
    'Watches over the street’s air',
    'air',
    [83, 30],
  ),
  site('market', 'Market stall', 'Fruit seller', 'Sells fruit from the farms', 'market', [11, -36]),
  site(
    'tap',
    'Drinking fountain',
    'Park keeper',
    'Looks after the fountain by the playground',
    'tap',
    [174, 76],
  ),
  site('bikes', 'Bike dock', 'Bike hire manager', 'Hires out the town’s bikes', 'bikes', [37, -30]),
  site('stage', 'Open-air stage', 'Stage manager', 'Runs the summer concerts', 'stage', [115, 85]),
  site(
    'solar',
    'Solar tracker',
    'Energy officer',
    'Runs the town’s solar panels',
    'solar',
    [169, 59],
  ),
  site(
    'parcels',
    'Parcel lockers',
    'Parcel courier',
    'Delivers to the lockers',
    'parcels',
    [83, -20],
  ),
  site('pond', 'Frog pond', 'Nature ranger', 'Counts the frogs each spring', 'pond', [156, 72]),
  site('speed', 'Speed sign', 'Road safety officer', 'Slows the traffic down', 'speed', [108, -84]),
  site(
    'lookout',
    'Lookout beacon',
    'Mountain guide',
    'Brings walkers safely home',
    'lookout',
    [12, -59],
  ),
  site(
    'clock',
    'Town clock',
    'Town crier',
    'Keeps the notice board up to date',
    'clock',
    [59, -26],
  ),
  site('birds', 'Bird bath', 'Bird watcher', 'Feeds the birds in winter', 'birds', [131, 59]),
];
export const siteOf = (type) => IOT_SITES.find((s) => s.type === type);
export const siteNamed = (name) => IOT_SITES.find((s) => s.name === name);
// The most work areas of their own a technician can put down in one city.
export const MOST_SPOTS = 8;

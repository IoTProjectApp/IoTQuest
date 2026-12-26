// What the World Builder offers from the game's own world: for each asset, its name, where it is
// listed, and which of the game's objects it is a copy of (game-pieces.js takes them out).
//   from: { city, group }   an edit group of that city's world (world/world-layout.js), or a pattern
//         { city, box }     what stands within [x, z, width, depth] there (with a group: of it)
//         { city, lot }     a whole town building or place with everything in it
//         { city, home }    a city's house with its rooms and furniture
//   turn: how far to turn it so that its front faces the viewer; open: nothing of it blocks the way;
//   cabinet: it is let into a worktop, and gets a cabinet of its own to stand in.
import { locations } from '../game/locations.js';
import SIZES from './piece-sizes.js';

const HALF = Math.PI / 2;
const at = (city, group, more = {}) => ({ city, group, ...more });
const cut = (city, box, more = {}) => ({ city, box, ...more });
const lot = (type, more = {}) => ({ city: 'legacy', lot: type, ...more });
const town = (name, more) => at('legacy', 'town/furniture/' + name, more);
const rec = (type, more = {}) => ({ group: 'town/furniture/recreation:' + type, ...more });

// [id, name, tags, from, props]
const FURNITURE = {
  'Living room': [
    ['sofa', 'Sofa', 'couch lounge seat', town('residence1:sofa')],
    [
      'corner-sofa',
      'Sofa and rug',
      'couch lounge seat',
      at('legacy', 'furniture/sofa#1', { turn: -HALF }),
    ],
    ['armchair', 'Padded chair', 'seat', town('hospital:visitor-chair', { turn: HALF })],
    ['coffee-table', 'Coffee table', 'low table', at('legacy', 'furniture/coffee-table#1')],
    [
      'television',
      'Television and stand',
      'tv screen media',
      at('legacy', 'furniture/television#1', { turn: HALF }),
    ],
    [
      'shelf',
      'Shelf with boxes',
      'bookshelf shelving',
      cut('legacy', [0.98, -9.1, 0.8, 2], { group: 'furniture/storage-shelf#1', turn: -HALF }),
    ],
    ['table-lamp', 'Table lamp', 'light', at('legacy', 'furniture/table-lamp#1', { open: true })],
    ['hearth', 'Clay hearth', 'fire cooking bolgatanga', at('bolgatanga', 'furniture/hearth#1')],
    [
      'woven-mat',
      'Woven mat',
      'rug floor',
      at('bolgatanga', 'furniture/woven-mat#1', { open: true }),
    ],
    ['tatami', 'Tatami mat', 'floor kyoto japan', at('kyoto', 'house/tatami#1', { open: true })],
    ['basket', 'Woven basket', 'storage', at('bolgatanga', 'furniture/basket#1', { open: true })],
    ['stool', 'Wooden stool', 'seat', at('bolgatanga', 'furniture/stool#1', { open: true })],
    ['low-table', 'Low table', 'table', at('bolgatanga', 'furniture/low-table#1')],
  ],
  Dining: [
    ['table', 'Dining table', 'wood', at('legacy', 'furniture/dining-table#1')],
    ['chair', 'Dining chair', 'seat', at('legacy', 'furniture/dining-chair#1', { turn: -HALF })],
    ['staff-table', 'Long table', 'meeting staff', town('fire:staff-table')],
  ],
  Bedroom: [
    ['bed', 'Double bed', 'sleep', at('legacy', 'furniture/bed#1')],
    ['single-bed', 'Single bed', 'sleep', town('residence1:bed')],
    ['woven-bed', 'Woven rope bed', 'sleep', at('bolgatanga', 'furniture/woven-bed#1')],
    ['nightstand', 'Bedside table', 'drawers', at('legacy', 'furniture/nightstand#1')],
    ['cupboard', 'Wardrobe', 'cabinet clothes storage', town('residence1:wardrobe')],
    ['lattice-screen', 'Lattice screen', 'divider kyoto', at('kyoto', 'house/lattice-screen#1')],
  ],
  Kitchen: [
    ['counter', 'Kitchen cabinets', 'counter bench', at('legacy', 'furniture/kitchen-cabinets#1')],
    ['fitted-kitchen', 'Fitted kitchen', 'sink stove counter', town('residence1:kitchen')],
    ['staff-kitchen', 'Kitchenette', 'sink counter', town('fire:staff-kitchen')],
    ['fridge', 'Refrigerator', 'freezer appliance', at('legacy', 'furniture/refrigerator#1')],
    [
      'stove',
      'Cooktop',
      'oven stove appliance',
      at('legacy', 'furniture/cooktop#1', { cabinet: true }),
    ],
    [
      'kitchen-sink',
      'Kitchen sink',
      'tap basin',
      at('legacy', 'furniture/kitchen-sink#1', { cabinet: true }),
    ],
    ['water-jar', 'Clay water jar', 'pot', at('bolgatanga', 'furniture/water-jar#1')],
    ['grain-sacks', 'Grain sacks', 'store food', at('bolgatanga', 'furniture/grain-sacks#1')],
  ],
  'Bathroom and laundry': [
    ['bathtub', 'Bathtub', 'bath', at('legacy', 'furniture/bathtub#1')],
    ['toilet', 'Toilet', 'wc', at('legacy', 'furniture/toilet#1')],
    ['vanity', 'Vanity basin', 'sink mirror', at('legacy', 'furniture/vanity#1')],
    ['wash-stand', 'Wash stand', 'basin', at('bolgatanga', 'furniture/wash-stand#1')],
    ['laundry-machine', 'Washer and dryer', 'laundry', at('legacy', 'furniture/laundry-machine#1')],
  ],
  'Shop and office': [
    ['shop-display', 'Shop shelves', 'retail groceries', town('shop:shelf3')],
    ['checkout-counter', 'Checkout counter', 'register till shop', town('shop:counter')],
    ['shop-fridge', 'Shop refrigerators', 'cold drinks retail', town('shop:refrigeration')],
    ['desk', 'Office desk', 'computer screen work', town('office:desk0')],
    ['office-chair', 'Office chair', 'seat work', town('office:chair0')],
    ['printer', 'Office printer', 'copier', town('police:office-printer')],
    ['files', 'Filing cabinet', 'records storage', town('police:office-files')],
  ],
  'School and clinic': [
    [
      'school-desk',
      'School desk and chairs',
      'classroom pupil',
      cut('legacy', [101.8, 9.1, 1.9, 1.5], { group: 'town/school' }),
    ],
    ['lectern', 'Lectern', 'teacher classroom', town('school:classroom-lectern-1')],
    ['nurses-desk', 'Reception desk', 'nurse counter', town('hospital:nurses-desk')],
    [
      'treatment-trolley',
      'Treatment trolley',
      'hospital medical',
      town('hospital:treatment-trolley'),
    ],
    ['medicine-cabinet', 'Medicine cabinet', 'hospital storage', town('hospital:medicine-cabinet')],
    ['washbasin', 'Clinic washbasin', 'sink hospital', town('hospital:washbasin')],
    ['waiting-sofa', 'Waiting room seats', 'bench reception', town('hospital:waiting-sofa')],
  ],
  'Workshop and factory': [
    ['workbench', 'Workbench', 'tools garage', at('legacy', 'furniture/workbench#1')],
    ['factory-bench', 'Factory workbench', 'tools vice', town('factory:workbench')],
    [
      'machinery',
      'Machining centre',
      'cnc factory machine',
      cut('legacy', [-1, 44.1, 3.4, 3.6], {
        group: /^town\/(factory|furniture\/factory:machine0)$/,
      }),
    ],
    ['storage-rack', 'Pallet rack', 'warehouse storage shelves', town('warehouse:rack0')],
    ['pallet-jack', 'Pallet jack', 'warehouse trolley', town('warehouse:pallet-jack')],
    [
      'crates',
      'Stacked crates',
      'pallet boxes',
      cut('legacy', [43.3, 49, 2, 1.6], { group: 'town/warehouse' }),
    ],
    ['materials', 'Material pallet', 'stock factory', town('factory:materials')],
    ['service-tools', 'Service tool cabinet', 'drawers storage', town('roads:service-tools')],
  ],
  Fitness: [
    ['treadmill', 'Treadmill', 'gym running', cut('legacy', [141, 40, 1.9, 3.6], rec('gym'))],
    [
      'bench-press',
      'Bench press',
      'gym weights',
      cut('legacy', [146, 47.5, 3.6, 2], rec('gym', { without: ['person'] })),
    ],
    [
      'changing-bench',
      'Changing room bench',
      'gym pool seat',
      cut('legacy', [133.6, 55.6, 0.8, 3], rec('gym', { turn: HALF })),
    ],
    [
      'changing-lockers',
      'Changing room lockers',
      'gym pool storage',
      cut('legacy', [131.4, 55.6, 0.8, 4], rec('gym', { turn: -HALF })),
    ],
    [
      'steel-locker',
      'Steel locker',
      'dojo gym storage',
      cut('legacy', [185, 60.8, 2.6, 1.6], rec('dojo', { turn: Math.PI })),
    ],
    [
      'shoe-rack',
      'Shoe rack',
      'dojo entrance',
      cut('legacy', [180.5, 52.5, 2.4, 1.4], rec('dojo')),
    ],
    [
      'pull-up-bars',
      'Pull-up bars',
      'outdoor gym',
      cut('legacy', [-4, 89, 7.4, 0.6], rec('outdoorgym')),
    ],
    [
      'parallel-bars',
      'Parallel bars',
      'outdoor gym',
      cut('legacy', [4, 89, 2.6, 1.2], rec('outdoorgym')),
    ],
    [
      'sit-up-bench',
      'Sit-up bench',
      'outdoor gym',
      cut('legacy', [-5.5, 102.6, 0.9, 2.4], rec('outdoorgym')),
    ],
  ],
  Outdoor: [
    ['bench', 'Park bench', 'seat', town('parking:bench')],
    ['garden-table', 'Garden table', 'outdoor patio', town('residence1:garden-table')],
    [
      'garden-chair',
      'Garden chair',
      'outdoor patio seat',
      town('residence1:garden-chair-1', { turn: HALF }),
    ],
    [
      'patio-set',
      'Patio table and chairs',
      'park picnic',
      cut('legacy', [155.8, 95, 3.9, 3.9], rec('park')),
    ],
    [
      'barbecue',
      'Barbecue',
      'bbq cooking park',
      cut('legacy', [155.7, 101.5, 3.1, 1.9], rec('park')),
    ],
    ['sun-lounger', 'Sun lounger', 'pool deck', cut('legacy', [155, -2, 2.8, 1.7], rec('pool'))],
    ['picnic-table', 'Picnic table', 'park seat', cut('legacy', [151, 102.3, 3, 2.4], rec('park'))],
    [
      'parasol',
      'Parasol',
      'pool shade umbrella',
      cut('legacy', [137, 7, 1.5, 1.4], rec('pool', { open: true })),
    ],
    [
      'clothesline',
      'Clothesline',
      'laundry yard',
      at('broadmeadows', 'garden/clothesline', { open: true }),
    ],
    ['streetlight', 'Street light', 'lamp road', at('legacy', 'town/street-light#1')],
    ['water-tank', 'Rainwater tank', 'garden irrigation', at('legacy', 'garden/tank')],
    [
      'garden-bed',
      'Raised vegetable bed',
      'garden plants soil crops',
      at('legacy', 'garden/raised-bed#1'),
    ],
  ],
  Playground: [
    [
      'playground-slide',
      'Slide',
      'children park',
      cut('legacy', [137, -48, 3.7, 8.4], rec('playground')),
    ],
    ['swings', 'Swings', 'children park', cut('legacy', [135, -56, 6.8, 3.6], rec('playground'))],
    ['seesaw', 'Seesaw', 'children park', cut('legacy', [135, -40.5, 4.9, 1], rec('playground'))],
    [
      'climbing-frame',
      'Climbing frame',
      'children park',
      cut('legacy', [132.8, -49.9, 3.6, 4.5], rec('playground')),
    ],
    [
      'sandpit',
      'Sandpit',
      'children park',
      cut('legacy', [132.7, -44.6, 3.9, 4.16], rec('playground', { open: true })),
    ],
  ],
};
const GARDEN = {
  Ornaments: [
    ['stone-lantern', 'Stone lantern', 'kyoto japan', at('kyoto', 'garden/stone-lantern')],
    ['lantern', 'Garden lantern', 'light lamp', at('legacy', 'garden/lantern#1')],
    ['sculpture', 'Ball sculpture', 'ornament cusco peru', at('cusco', 'garden/sculpture')],
    [
      'topiary',
      'Clipped ball tree',
      'topiary pontremoli italy',
      at('pontremoli', 'garden/feature#1'),
    ],
    ['shrubs', 'Clipped shrubs', 'bush kyoto japan', at('kyoto', 'garden/rocks')],
    ['firepit', 'Fire pit', 'falmouth seating', at('falmouth', 'garden/firepit')],
  ],
  Structures: [
    [
      'greenhouse',
      'Greenhouse',
      'glass garden plants',
      at('legacy', /^garden\/greenhouse(-bed#\d)?$/),
    ],
    ['pergola', 'Pergola', 'shade marrakech', at('marrakech', 'garden/pergola', { open: true })],
    ['patio', 'Mosaic patio', 'tiles marrakech', at('marrakech', 'garden/patio', { open: true })],
    [
      'arch',
      'Carved arch',
      'marrakech',
      cut('marrakech', [3.38, -2.6, 2.7, 0.6], { group: /^garden\/arch#[12]$/, open: true }),
    ],
    ['swing', 'Garden swing', 'seat kyoto', at('kyoto', 'garden/swing')],
    ['deck', 'Timber deck', 'kyoto engawa', at('kyoto', 'garden/deck', { open: true })],
    ['courtyard-bench', 'Courtyard bench', 'seat marrakech', at('marrakech', 'garden/bench')],
    [
      'gravel-court',
      'Raked gravel court',
      'kyoto zen',
      at('kyoto', 'garden/gravel-court', { open: true }),
    ],
    [
      'terrace',
      'Stone planting terrace',
      'retaining soil shimla',
      at('shimla', 'garden/terrace#1'),
    ],
  ],
  Planting: [
    ['flowers', 'Flower bed', 'blossom', at('legacy', 'garden/flowers#1', { open: true })],
    [
      'cottage-flowers',
      'Cottage flowers',
      'blossom falmouth',
      at('falmouth', 'garden/front-flowers', { open: true }),
    ],
    [
      'patio-planting',
      'Patio planting bed',
      'flowers cordoba',
      at('cordoba', 'garden/planting-bed'),
    ],
    ['fern-bed', 'Fern bed', 'auckland', at('auckland', 'garden/planting-bed')],
    ['hedge', 'Clipped hedge', 'shrub', at('legacy', 'garden/back-hedge')],
    ['bamboo', 'Bamboo', 'beijing china', at('beijing', 'garden/bamboo#1')],
    ['citrus-tree', 'Citrus tree', 'orange marrakech', at('marrakech', 'garden/citrus-tree#1')],
    ['date-palm', 'Date palm', 'tropical lamu', at('lamu', 'garden/palm#1')],
    ['fruit-tree', 'Fruit tree', 'orchard yarra valley', at('yarravalley', 'garden/plant#1')],
    ['greenhouse-bed', 'Tomato bed', 'greenhouse crops', at('legacy', 'garden/greenhouse-bed#1')],
  ],
  Farm: [
    [
      'feed-station',
      'Feed station',
      'farm animals gippsland',
      at('gippsland', 'farm/feed-station#1'),
    ],
    ['feed-bins', 'Feed bins', 'farm', at('gippsland', 'farm/feed-station#2')],
    ['trough', 'Water trough', 'farm animals', at('gippsland', 'farm/trough#1')],
    ['milk-silo', 'Milk silo', 'dairy farm', at('gippsland', 'farm/feature#7')],
    ['hay-bale', 'Wrapped hay bale', 'farm silage', at('gippsland', 'farm/feature#1')],
  ],
};
const WATER = {
  Fountains: [
    ['park-fountain', 'Park fountain', 'jet bowl', cut('legacy', [144, 94, 5.4, 5.4], rec('park'))],
    [
      'courtyard-fountain',
      'Courtyard fountain',
      'marrakech riad',
      at('marrakech', 'garden/fountain'),
    ],
    ['water-basin', 'Stone water basin', 'kyoto tsukubai', at('kyoto', 'garden/water-basin')],
    ['birdbath', 'Birdbath', 'cordoba', at('cordoba', 'garden/birdbath')],
  ],
  'Ponds and pools': [['lotus-pond', 'Lotus pond', 'hue vietnam', at('hue', 'garden/pond')]],
};
const TRAFFIC = {
  Structures: [
    [
      'bus-stop',
      'Bus shelter and stop',
      'transit',
      cut('legacy', [6.4, 15.6, 5.6, 2], { group: 'town/bus-stop#1' }),
    ],
  ],
};

// Whole places of the town, as every city has them (and how far to turn those that face the side).
const TOWN = [
  ['shop', 'Market and café', 'Shops and work', 'store retail'],
  ['office', 'Business office', 'Shops and work', 'workplace'],
  ['warehouse', 'Warehouse', 'Shops and work', 'loading storage'],
  ['factory', 'Factory', 'Shops and work', 'industrial machines'],
  ['residence1', 'Terrace house', 'Homes', 'residence neighbour'],
  ['hospital', 'Hospital', 'Services', 'clinic medical ward', HALF],
  ['school', 'School', 'Services', 'classroom', HALF],
  ['police', 'Police station', 'Services', 'cells', HALF],
  ['fire', 'Fire station', 'Services', 'engine', HALF],
  ['postoffice', 'Post office', 'Services', 'mail parcels'],
  ['busdepot', 'Bus depot', 'Services', 'transport'],
  ['gym', 'Gym', 'Sport and play', 'fitness', HALF],
  ['dojo', 'Judo dojo', 'Sport and play', 'martial arts', HALF],
  ['pool', 'Swimming pool', 'Sport and play', 'water lanes'],
  ['basketball', 'Basketball court', 'Sport and play', 'hoops'],
  ['football', 'Football field', 'Sport and play', 'soccer goals'],
  ['outdoorgym', 'Outdoor gym', 'Sport and play', 'fitness'],
  ['playground', 'Children’s playground', 'Sport and play', 'swings slide'],
  ['park', 'Park with fountain', 'Sport and play', 'garden benches'],
  ['zoo', 'Wildlife park', 'Sport and play', 'animals enclosures'],
];

const words = (text) => text.split(' ').filter(Boolean);
const listed = (prefix, category, groups) =>
  Object.entries(groups).flatMap(([subcategory, items]) =>
    items.map(([id, name, tags, from, defaultProps = {}]) => ({
      id: `${prefix}/${id}`,
      name,
      category,
      subcategory,
      tags: words(tags),
      from,
      defaultProps,
    })),
  );
const CONTINENTS = {
  Japan: 'Asia',
  India: 'Asia',
  China: 'Asia',
  Indonesia: 'Asia',
  Vietnam: 'Asia',
  Türkiye: 'Middle East',
  'Saudi Arabia': 'Middle East',
  Morocco: 'Africa',
  Kenya: 'Africa',
  Ghana: 'Africa',
  'South Africa': 'Africa',
  Ethiopia: 'Africa',
  Egypt: 'Africa',
  Italy: 'Europe',
  Spain: 'Europe',
  'United Kingdom': 'Europe',
  Norway: 'Europe',
  Peru: 'Americas',
  Mexico: 'Americas',
  Brazil: 'Americas',
  Australia: 'Australia and New Zealand',
  'New Zealand': 'Australia and New Zealand',
};
const HOMES = [
  { id: 'legacy', city: 'Classic', country: '', region: '' },
  ...locations.filter((l) => l.id !== 'legacy'),
].map(({ id, city, country, region = '' }) => ({
  id: `home/${id}`,
  name: `${city} home`,
  category: 'homes',
  subcategory: CONTINENTS[country] || 'The first home',
  tags: words(`house rooms furnished ${city} ${country} ${region.replace(/[/·]/g, ' ')}`),
  from: { city: id, home: true },
  defaultProps: { garden: false, doorOpen: false },
}));

export const PIECES = [
  ...HOMES,
  ...TOWN.map(([id, name, subcategory, tags, turn]) => ({
    id: `town/${id}`,
    name,
    category: 'town',
    subcategory,
    tags: words(tags + ' building'),
    from: lot(id, turn && { turn }),
    defaultProps: { doorOpen: false },
  })),
  ...listed('furniture', 'furniture', FURNITURE),
  ...listed('garden', 'garden', GARDEN),
  ...listed('water', 'water', WATER),
  ...listed('infra', 'infrastructure', TRAFFIC),
].map((piece) => ({ ...piece, size: SIZES[piece.id] || [1, 1, 1] }));

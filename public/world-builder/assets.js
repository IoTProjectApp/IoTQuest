// The World Builder's assets, and how each is put into a scene; shared by the editor
// (editor/workspaces/world-builder) and the game, which plays saved worlds (world.html).
// Homes, town places, furniture and gardens are the game's own objects (piece-catalogue.js,
// game-pieces.js); people, animals, vehicles and landmarks are drawn by the game's renderer
// (living.js); buildings, their parts and road furniture are built to order (made-pieces.js).
// Free of the DOM, so it runs under Node.
import { baseEnv, components } from '../quests/missions.js';
import { addDeviceDetails } from '../world/device-objects.js';
import { deviceState } from '../world/world-math.js';
import { turnRotation } from '../world/world-layout.js';
import { PIECES, placePiece } from './game-pieces.js';
import { LIVING_ASSETS, placeLiving } from './living.js';
import { placeMade } from './made-pieces.js';

export const ARCHITECTURAL_STYLES = {
  contemporary: {
    id: 'contemporary',
    name: 'Contemporary',
    wall: '#d8dcd6',
    trim: '#4f5d63',
    roof: '#5a666b',
    floor: '#b9b2a2',
    timber: '#b39169',
    glass: '#7fa7b2',
  },
  traditional: {
    id: 'traditional',
    name: 'Traditional Brick & Timber',
    wall: '#c79377',
    trim: '#eee7da',
    roof: '#7a4b3a',
    floor: '#c4ab89',
    timber: '#8f6b4a',
    glass: '#89adb5',
  },
  kyoto: {
    id: 'kyoto',
    name: 'East Asian Timber & Tile',
    wall: '#e2dac8',
    trim: '#524438',
    roof: '#494e54',
    floor: '#c9bc9c',
    timber: '#735840',
    glass: '#8da9ad',
  },
  mediterranean: {
    id: 'mediterranean',
    name: 'Mediterranean / Courtyard',
    wall: '#e6ceb0',
    trim: '#a67653',
    roof: '#b86843',
    floor: '#d1b38e',
    timber: '#99714d',
    glass: '#79a1ab',
  },
  nordic: {
    id: 'nordic',
    name: 'Nordic Timber',
    wall: '#a84a41',
    trim: '#f0ece1',
    roof: '#3a4042',
    floor: '#ccb692',
    timber: '#b8966c',
    glass: '#88b0bd',
  },
};

export const ARCH_STYLES = ARCHITECTURAL_STYLES;

export const ASSET_CATEGORIES = [
  { id: 'buildings', name: 'Buildings' },
  { id: 'homes', name: 'City homes' },
  { id: 'town', name: 'Town places' },
  { id: 'landmarks', name: 'Landmarks' },
  { id: 'modular', name: 'Building parts' },
  { id: 'furniture', name: 'Furniture' },
  { id: 'garden', name: 'Gardens' },
  { id: 'nature', name: 'Nature' },
  { id: 'water', name: 'Water' },
  { id: 'infrastructure', name: 'Roads and traffic' },
  { id: 'vehicles', name: 'Vehicles' },
  { id: 'people', name: 'People' },
  { id: 'animals', name: 'Animals' },
  { id: 'iot', name: 'IoT devices' },
];

export const MATERIAL_PRESETS = {
  plaster: { name: 'Plaster', color: '#dcd9ce', roughness: 0.85 },
  brick: { name: 'Brickwork', color: '#b8765c', roughness: 0.9 },
  timber: { name: 'Timber', color: '#a8845e', roughness: 0.78 },
  concrete: { name: 'Concrete', color: '#a5aba6', roughness: 0.92 },
  steel: { name: 'Brushed Steel', color: '#98a6a4', roughness: 0.3 },
  glass: { name: 'Tinted Glass', color: '#7ea5b0', roughness: 0.15, opacity: 0.72 },
  tile: { name: 'Ceramic Tile', color: '#d7dbd4', roughness: 0.38 },
  terracotta: { name: 'Terracotta', color: '#b56545', roughness: 0.82 },
  stone: { name: 'Natural Stone', color: '#8f948e', roughness: 0.94 },
};

// Core expandable asset registry. New content packs can be registered with registerAssetPack().
export const ASSET_LIBRARY = [
  // ---- 1. Ready-Made Buildings ----
  {
    id: 'building/house',
    name: 'Family House',
    category: 'buildings',
    subcategory: 'Residential',
    size: [10, 3.2, 8],
    tags: ['home', 'residential', 'house', 'rooms'],
    defaultProps: {
      style: 'contemporary',
      stories: 1,
      storyHeight: 2.8,
      roofStyle: 'pitched',
      doorOpen: false,
    },
  },
  {
    id: 'building/apartment',
    name: 'Apartment Block',
    category: 'buildings',
    subcategory: 'Residential',
    size: [14, 9, 10],
    tags: ['residential', 'apartments', 'multi-storey', 'flats'],
    defaultProps: {
      style: 'contemporary',
      stories: 3,
      storyHeight: 2.8,
      roofStyle: 'flat',
      doorOpen: false,
    },
  },
  {
    id: 'building/shop',
    name: 'Corner Shop & Café',
    category: 'buildings',
    subcategory: 'Commercial',
    size: [10, 3.6, 8],
    tags: ['store', 'retail', 'cafe', 'market', 'shop'],
    defaultProps: {
      style: 'traditional',
      stories: 1,
      storyHeight: 3.4,
      roofStyle: 'flat',
      doorOpen: true,
    },
  },
  {
    id: 'building/office',
    name: 'Tech Office Hub',
    category: 'buildings',
    subcategory: 'Commercial',
    size: [12, 6.4, 10],
    tags: ['workplace', 'office', 'business', 'commercial'],
    defaultProps: {
      style: 'contemporary',
      stories: 2,
      storyHeight: 3.1,
      roofStyle: 'flat',
      doorOpen: false,
    },
  },
  {
    id: 'building/school',
    name: 'Community School',
    category: 'buildings',
    subcategory: 'Civic',
    size: [16, 3.8, 10],
    tags: ['classroom', 'education', 'school', 'civic'],
    defaultProps: {
      style: 'traditional',
      stories: 1,
      storyHeight: 3.4,
      roofStyle: 'pitched',
      doorOpen: true,
    },
  },
  {
    id: 'building/warehouse',
    name: 'Logistics Warehouse',
    category: 'buildings',
    subcategory: 'Industrial',
    size: [16, 5, 12],
    tags: ['storage', 'industrial', 'depot', 'warehouse'],
    defaultProps: {
      style: 'contemporary',
      stories: 1,
      storyHeight: 4.6,
      roofStyle: 'gable',
      doorOpen: true,
    },
  },
  {
    id: 'building/factory',
    name: 'Automated Factory',
    category: 'buildings',
    subcategory: 'Industrial',
    size: [18, 5.4, 12],
    tags: ['manufacturing', 'plant', 'industrial', 'factory'],
    defaultProps: {
      style: 'contemporary',
      stories: 1,
      storyHeight: 4.8,
      roofStyle: 'pitched',
      doorOpen: true,
    },
  },
  {
    id: 'building/garage',
    name: 'Detached Garage',
    category: 'buildings',
    subcategory: 'Outbuildings',
    size: [6, 2.8, 7],
    tags: ['car', 'parking', 'workshop', 'garage'],
    defaultProps: {
      style: 'contemporary',
      stories: 1,
      storyHeight: 2.6,
      roofStyle: 'pitched',
      doorOpen: false,
    },
  },
  {
    id: 'building/shed',
    name: 'Garden Tool Shed',
    category: 'buildings',
    subcategory: 'Outbuildings',
    size: [3.6, 2.4, 3.2],
    tags: ['storage', 'garden', 'timber', 'shed'],
    defaultProps: {
      style: 'nordic',
      stories: 1,
      storyHeight: 2.2,
      roofStyle: 'pitched',
      doorOpen: false,
    },
  },
  {
    id: 'building/greenhouse',
    name: 'Glass Greenhouse',
    category: 'buildings',
    subcategory: 'Agricultural',
    size: [6, 2.8, 8],
    tags: ['plants', 'crops', 'glass', 'greenhouse', 'garden'],
    defaultProps: {
      style: 'contemporary',
      stories: 1,
      storyHeight: 2.4,
      roofStyle: 'pitched',
      doorOpen: true,
    },
  },
  {
    id: 'building/barn',
    name: 'Farm Barn & Silo',
    category: 'buildings',
    subcategory: 'Agricultural',
    size: [12, 4.8, 10],
    tags: ['farm', 'livestock', 'agriculture', 'barn', 'silo'],
    defaultProps: {
      style: 'nordic',
      stories: 1,
      storyHeight: 4.0,
      roofStyle: 'pitched',
      doorOpen: true,
    },
  },

  // ---- 2. Modular Construction Parts ----
  {
    id: 'modular/foundation',
    name: 'Foundation Slab',
    category: 'modular',
    subcategory: 'Structure',
    size: [4, 0.3, 4],
    tags: ['base', 'concrete', 'floor', 'foundation'],
    defaultProps: { material: 'concrete', color: '#a5aba6' },
  },
  {
    id: 'modular/floor',
    name: 'Floor Tile',
    category: 'modular',
    subcategory: 'Structure',
    size: [4, 0.12, 4],
    tags: ['floor', 'tile', 'wood', 'slab'],
    defaultProps: { material: 'timber', color: '#c4ab89', story: 0 },
  },
  {
    id: 'modular/ceiling',
    name: 'Ceiling Panel',
    category: 'modular',
    subcategory: 'Structure',
    size: [4, 0.12, 4],
    tags: ['ceiling', 'roof', 'top'],
    defaultProps: { material: 'plaster', color: '#ebe8df', story: 0, isRoof: true },
  },
  {
    id: 'modular/wall-straight',
    name: 'Straight Wall (4 m)',
    category: 'modular',
    subcategory: 'Walls',
    size: [4, 2.8, 0.22],
    tags: ['wall', 'exterior', 'interior'],
    defaultProps: { material: 'plaster', color: '#dcd9ce', opening: 'none', story: 0 },
  },
  {
    id: 'modular/wall-corner',
    name: 'Corner Wall Section',
    category: 'modular',
    subcategory: 'Walls',
    size: [2, 2.8, 2],
    tags: ['corner', 'wall', 'angle'],
    defaultProps: { material: 'plaster', color: '#dcd9ce', story: 0 },
  },
  {
    id: 'modular/wall-curved',
    name: 'Curved Wall Arc',
    category: 'modular',
    subcategory: 'Walls',
    size: [3, 2.8, 3],
    tags: ['curved', 'arc', 'wall'],
    defaultProps: { material: 'plaster', color: '#dcd9ce', story: 0 },
  },
  {
    id: 'modular/partition',
    name: 'Interior Partition',
    category: 'modular',
    subcategory: 'Walls',
    size: [3, 2.4, 0.14],
    tags: ['divider', 'room', 'partition', 'wall'],
    defaultProps: { material: 'timber', color: '#cbb08a', story: 0 },
  },
  {
    id: 'modular/wall-door',
    name: 'Wall with Doorway',
    category: 'modular',
    subcategory: 'Openings',
    size: [4, 2.8, 0.22],
    tags: ['door', 'entrance', 'wall', 'opening'],
    defaultProps: {
      material: 'plaster',
      color: '#dcd9ce',
      doorOpen: false,
      hinge: 'left',
      behavior: 'manual',
      story: 0,
    },
  },
  {
    id: 'modular/wall-window',
    name: 'Wall with Window',
    category: 'modular',
    subcategory: 'Openings',
    size: [4, 2.8, 0.22],
    tags: ['window', 'glass', 'wall', 'opening'],
    defaultProps: {
      material: 'plaster',
      color: '#dcd9ce',
      windowWidth: 1.8,
      windowHeight: 1.3,
      story: 0,
    },
  },
  {
    id: 'modular/door',
    name: 'Hinged Door & Frame',
    category: 'modular',
    subcategory: 'Openings',
    size: [1.1, 2.2, 0.24],
    tags: ['door', 'hinge', 'entry'],
    defaultProps: {
      doorOpen: false,
      openAngle: 85,
      hinge: 'left',
      behavior: 'interactive',
      color: '#8f6b4a',
    },
  },
  {
    id: 'modular/window',
    name: 'Framed Casement Window',
    category: 'modular',
    subcategory: 'Openings',
    size: [1.6, 1.3, 0.24],
    tags: ['window', 'glass', 'frame'],
    defaultProps: { color: '#526368' },
  },
  {
    id: 'modular/gate',
    name: 'Swinging Yard Gate',
    category: 'modular',
    subcategory: 'Fencing',
    size: [2.4, 1.3, 0.16],
    tags: ['gate', 'fence', 'entry', 'servo'],
    defaultProps: {
      doorOpen: false,
      openAngle: 90,
      hinge: 'left',
      behavior: 'servo',
      color: '#8c6f52',
    },
  },
  {
    id: 'modular/fence',
    name: 'Timber Fence Section',
    category: 'modular',
    subcategory: 'Fencing',
    size: [3, 1.2, 0.14],
    tags: ['fence', 'boundary', 'garden'],
    defaultProps: { material: 'timber', color: '#a88967' },
  },
  {
    id: 'modular/railing',
    name: 'Safety Balustrade Railing',
    category: 'modular',
    subcategory: 'Fencing',
    size: [3, 1.05, 0.1],
    tags: ['railing', 'balcony', 'guardrail'],
    defaultProps: { material: 'steel', color: '#6b7c80' },
  },
  {
    id: 'modular/stairs',
    name: 'Staircase Flight',
    category: 'modular',
    subcategory: 'Access',
    size: [1.4, 2.8, 3.6],
    tags: ['stairs', 'steps', 'upper floor'],
    defaultProps: { material: 'timber', color: '#ab8965' },
  },
  {
    id: 'modular/ramp',
    name: 'Accessible Ramp',
    category: 'modular',
    subcategory: 'Access',
    size: [1.8, 0.9, 4.2],
    tags: ['ramp', 'slope', 'wheelchair', 'access'],
    defaultProps: { material: 'concrete', color: '#b4b8b2' },
  },
  {
    id: 'modular/balcony',
    name: 'Cantilever Balcony',
    category: 'modular',
    subcategory: 'Access',
    size: [4, 1.2, 2],
    tags: ['balcony', 'terrace', 'deck'],
    defaultProps: { material: 'concrete', color: '#b8bdb6', story: 1 },
  },
  {
    id: 'modular/pillar',
    name: 'Structural Support Pillar',
    category: 'modular',
    subcategory: 'Structure',
    size: [0.35, 2.8, 0.35],
    tags: ['column', 'pillar', 'post'],
    defaultProps: { material: 'concrete', color: '#c4c7c0' },
  },
  {
    id: 'modular/beam',
    name: 'Horizontal Roof Beam',
    category: 'modular',
    subcategory: 'Structure',
    size: [4, 0.28, 0.28],
    tags: ['beam', 'rafter', 'lintel'],
    defaultProps: { material: 'timber', color: '#7d5d3f' },
  },
  {
    id: 'modular/roof-pitched',
    name: 'Pitched Gable Roof',
    category: 'modular',
    subcategory: 'Roofs',
    size: [4.4, 1.5, 4.4],
    tags: ['roof', 'pitched', 'gable', 'tiles'],
    defaultProps: { material: 'terracotta', color: '#9c5a44', roofStyle: 'pitched', isRoof: true },
  },
  {
    id: 'modular/roof-flat',
    name: 'Flat Parapet Roof',
    category: 'modular',
    subcategory: 'Roofs',
    size: [4.2, 0.4, 4.2],
    tags: ['roof', 'flat', 'parapet'],
    defaultProps: { material: 'concrete', color: '#727d80', roofStyle: 'flat', isRoof: true },
  },

  // ---- 3. Furniture & Decor ----
  // Home
  {
    id: 'furniture/floor-lamp',
    name: 'Standing Floor Lamp',
    category: 'furniture',
    subcategory: 'Lighting',
    size: [0.48, 1.65, 0.48],
    tags: ['lamp', 'light', 'interior'],
  },
  // Commercial / Shop
  {
    id: 'furniture/shop-sign',
    name: 'Illuminated Shop Signboard',
    category: 'furniture',
    subcategory: 'Shop & Office',
    size: [2.4, 2.55, 0.3],
    tags: ['sign', 'banner', 'shop'],
  },
  // Industrial / Workplace
  {
    id: 'furniture/conveyor',
    name: 'Roller Conveyor Belt',
    category: 'furniture',
    subcategory: 'Industrial',
    size: [3.4, 0.88, 0.9],
    tags: ['conveyor', 'belt', 'factory', 'line'],
  },
  {
    id: 'furniture/shipping-container',
    name: 'Storage Cargo Container',
    category: 'furniture',
    subcategory: 'Industrial',
    size: [5.2, 2.5, 2.3],
    tags: ['container', 'cargo', 'storage', 'box'],
  },
  // Outdoor & Civic
  {
    id: 'furniture/bin',
    name: 'Recycling & Waste Bin',
    category: 'furniture',
    subcategory: 'Outdoor',
    size: [0.55, 0.95, 0.55],
    tags: ['bin', 'trash', 'waste', 'street'],
  },

  // ---- 4. Roads, Infrastructure & Vehicles ----
  {
    id: 'infra/traffic-light',
    name: 'Traffic Signal Pole',
    category: 'infrastructure',
    subcategory: 'Signals & Signs',
    size: [0.6, 3.6, 0.6],
    tags: ['traffic', 'signal', 'lights', 'intersection'],
    defaultProps: { phase: 'green' },
  },
  {
    id: 'infra/pedestrian-signal',
    name: 'Pedestrian Crossing Signal',
    category: 'infrastructure',
    subcategory: 'Signals & Signs',
    size: [0.45, 2.6, 0.45],
    tags: ['pedestrian', 'walk', 'crossing', 'signal'],
  },
  {
    id: 'infra/road-sign',
    name: 'Stop / Speed Road Sign',
    category: 'infrastructure',
    subcategory: 'Signals & Signs',
    size: [0.6, 2.3, 0.6],
    tags: ['sign', 'stop', 'road', 'traffic'],
    defaultProps: { signType: 'stop' },
  },
  {
    id: 'infra/bridge',
    name: 'Arch Road Bridge',
    category: 'infrastructure',
    subcategory: 'Structures',
    size: [8, 2.2, 14],
    tags: ['bridge', 'river', 'crossing', 'road'],
  },
  {
    id: 'infra/parking-lot',
    name: 'Marked Parking Area (3 Bays)',
    category: 'infrastructure',
    subcategory: 'Surfaces',
    size: [9, 0.08, 5.5],
    tags: ['parking', 'car', 'bays', 'asphalt'],
  },
  {
    id: 'infra/vehicle-car',
    name: 'Electric Passenger Car',
    category: 'infrastructure',
    subcategory: 'Agents',
    size: [1.7, 1.35, 3.4],
    tags: ['car', 'vehicle', 'traffic', 'simulation'],
    // Listed as Vehicles and People now; still drawn in worlds saved before.
    older: true,
    defaultProps: { speed: 6, followRoads: true, color: '#4f8699' },
  },
  {
    id: 'infra/pedestrian',
    name: 'Walking Resident / Pedestrian',
    category: 'infrastructure',
    subcategory: 'Agents',
    size: [0.6, 1.75, 0.6],
    tags: ['person', 'pedestrian', 'resident', 'walker'],
    // Listed as Vehicles and People now; still drawn in worlds saved before.
    older: true,
    defaultProps: { speed: 1.4, followPaths: true, color: '#5b8a72' },
  },

  // ---- 5. Nature & Vegetation ----
  {
    id: 'nature/broadleaf',
    name: 'Broadleaf Shade Tree',
    category: 'nature',
    subcategory: 'Trees',
    size: [3.2, 3.6, 3.2],
    tags: ['tree', 'oak', 'broadleaf', 'forest'],
  },
  {
    id: 'nature/conifer',
    name: 'Alpine Conifer / Pine',
    category: 'nature',
    subcategory: 'Trees',
    size: [2.4, 4.0, 2.4],
    tags: ['tree', 'pine', 'conifer', 'spruce'],
  },
  {
    id: 'nature/palm',
    name: 'Coastal Palm Tree',
    category: 'nature',
    subcategory: 'Trees',
    size: [2.8, 3.8, 2.8],
    tags: ['tree', 'palm', 'tropical', 'island'],
  },
  {
    id: 'nature/eucalypt',
    name: 'Eucalyptus Gum Tree',
    category: 'nature',
    subcategory: 'Trees',
    size: [3.0, 3.6, 3.0],
    tags: ['tree', 'eucalyptus', 'gum'],
  },
  {
    id: 'nature/bush',
    name: 'Leafy Garden Shrub',
    category: 'nature',
    subcategory: 'Foliage',
    size: [1.3, 1.0, 1.3],
    tags: ['bush', 'shrub', 'hedge', 'plant'],
  },
  {
    id: 'nature/flower',
    name: 'Wildflower Patch',
    category: 'nature',
    subcategory: 'Foliage',
    size: [0.9, 0.45, 0.9],
    tags: ['flower', 'blossom', 'garden'],
  },
  {
    id: 'nature/grass-tuft',
    name: 'Tall Meadow Grass',
    category: 'nature',
    subcategory: 'Foliage',
    size: [0.7, 0.4, 0.7],
    tags: ['grass', 'meadow', 'reeds'],
  },
  {
    id: 'nature/rock',
    name: 'Granite Boulder',
    category: 'nature',
    subcategory: 'Rocks',
    size: [1.5, 1.1, 1.4],
    tags: ['rock', 'stone', 'boulder'],
  },

  // ---- 6. Microcontrollers & IoT Devices ----
  {
    id: 'iot/board-esp32',
    name: 'ESP32 Controller Station',
    category: 'iot',
    subcategory: 'Controllers',
    size: [0.7, 1.0, 0.5],
    tags: ['controller', 'esp32', 'board', 'arduino', 'micropython'],
    defaultProps: { boardType: 'ESP32' },
  },
  {
    id: 'iot/board-pico',
    name: 'Raspberry Pi Pico Station',
    category: 'iot',
    subcategory: 'Controllers',
    size: [0.7, 1.0, 0.5],
    tags: ['controller', 'pico', 'board', 'micropython', 'arduino'],
    defaultProps: { boardType: 'Raspberry Pi Pico' },
  },
  ...PIECES,
  ...LIVING_ASSETS,
];

// Extend with additional requested IoT sensors & actuators plus all built-in IoTQuest components
const EXTRA_IOT_DEVICES = [
  {
    id: 'smoke',
    name: 'Smoke detector',
    icon: '☁',
    signal: 'dust',
    analog: true,
    desc: 'Photoelectric smoke & particulate detector (0–100).',
  },
  {
    id: 'gas',
    name: 'Gas sensor (MQ-2)',
    icon: '⚗',
    signal: 'dust',
    analog: true,
    desc: 'Combustible gas & vapour concentration sensor (0–100).',
  },
  {
    id: 'keypad',
    name: 'Matrix Keypad (4×4)',
    icon: '⊞',
    signal: 'pressed',
    desc: 'Entry keypad: HIGH when access PIN is entered.',
  },
  {
    id: 'rfid',
    name: 'RFID Card Reader',
    icon: '▣',
    signal: 'docked',
    desc: 'Contactless smart-card reader: HIGH when an authorised tag is scanned.',
  },
  {
    id: 'display',
    name: 'OLED Status Display',
    icon: '▭',
    output: true,
    desc: 'I2C OLED screen that lights up and displays status messages when driven HIGH or via Serial.',
  },
];

const ALL_IOT_COMPONENTS = [...components, ...EXTRA_IOT_DEVICES];
const seenComponentIds = new Set();
for (const comp of ALL_IOT_COMPONENTS) {
  if (seenComponentIds.has(comp.id)) continue;
  seenComponentIds.add(comp.id);
  ASSET_LIBRARY.push({
    id: 'iot/' + comp.id,
    componentId: comp.id,
    name: comp.name,
    category: 'iot',
    subcategory: comp.output ? 'Actuators & Outputs' : 'Sensors & Inputs',
    size: [0.5, 1.15, 0.5],
    tags: [
      comp.id,
      comp.name.toLowerCase(),
      comp.signal || '',
      comp.output ? 'actuator output' : 'sensor input',
    ].filter(Boolean),
    defaultProps: {
      componentId: comp.id,
      signal: comp.signal || null,
      output: !!comp.output,
      analog: !!comp.analog,
      pin: null,
      power: true,
      ground: true,
      resistorConnected: true,
    },
  });
}

export function getComponentSpec(componentId) {
  return ALL_IOT_COMPONENTS.find((c) => c.id === componentId) || null;
}

export function getAssetSpec(kind) {
  return ASSET_LIBRARY.find((a) => a.id === kind) || null;
}

// Allows external content packs to register new assets at runtime.
export function registerAssetPack(packOrItems = [], maybeItems = null) {
  const items = Array.isArray(packOrItems)
    ? packOrItems
    : Array.isArray(maybeItems)
      ? maybeItems
      : [];
  let added = 0;
  for (const item of items) {
    if (item?.id && !ASSET_LIBRARY.some((a) => a.id === item.id)) {
      ASSET_LIBRARY.push(item);
      added++;
    }
  }
  return added;
}

// Adds a placed object to a scene: its shapes, and what of it is solid. obj: { id, kind, pos, turn,
// scale (a number or [x, y, z]), props }. Everything added is tagged with the object's id, so that
// the editor can pick and mark it. Returns { parts, colliders }.
export function buildAssetInstance(model, obj, options = {}) {
  const { hideRoofs = false, maxVisibleStory = Infinity, deviceOutputs = {} } = options,
    parts = [],
    colliders = [],
    kind = obj.kind || 'modular/floor',
    spec = getAssetSpec(kind),
    pos = obj.pos || [0, 0, 0],
    turn = obj.turn || 0,
    [sx, sy, sz] = Array.isArray(obj.scale)
      ? obj.scale
      : [obj.scale, obj.scale, obj.scale].map((v) => v || 1),
    cos = Math.cos(turn),
    sin = Math.sin(turn),
    props = { ...(spec?.defaultProps || {}), ...(obj.props || {}) },
    tag = { wbId: obj.id, editGroup: obj.id },
    placed = { ...obj, kind, pos, turn, props };

  // In the world's own places; the game's pieces and stand-ins for living things come this way.
  const put = (shape, at, size, color, extra = {}) => {
    const roof = extra.isRoof || props.isRoof;
    if (roof && hideRoofs) return null;
    const m = model.mesh(
      shape,
      at,
      size.map((v) => Math.max(0.004, v)),
      color,
      { ...extra, ...tag },
    );
    if (roof) model.roofs?.push(m);
    if (m.isWindow) model.windows?.push(m);
    parts.push(m);
    return m;
  };
  const blockAt = ({ x, z, w, d }) => {
    const c = { x, z, w, d, ...tag };
    model.colliders?.push(c);
    colliders.push(c);
  };
  // In the object's own places: from the middle of its base, before it is turned and scaled.
  const add = (shape, [x, y, z], [w, h, d], color, extra = {}) => {
    if (extra.story !== undefined && extra.story + 1 > maxVisibleStory) return null;
    const [rx, ry, rz] = extra.rotation || [0, 0, 0],
      // A shape turned a quarter round is as wide as it was deep, so it grows the other way.
      across = Math.abs(Math.sin(ry)) > 0.7,
      over = Math.abs(Math.sin(rz)) > 0.7,
      down = Math.abs(Math.sin(rx)) > 0.7,
      grow = [
        over ? sy : across ? sz : sx,
        over ? sx : down ? sz : sy,
        down ? sy : across ? sx : sz,
      ];
    return put(
      shape,
      [pos[0] + x * sx * cos + z * sz * sin, pos[1] + y * sy, pos[2] - x * sx * sin + z * sz * cos],
      [w * grow[0], h * grow[1], d * grow[2]],
      color,
      {
        ...extra,
        opacity: extra.opacity ?? props.opacity ?? 1,
        rotation: turnRotation([rx, ry, rz], turn),
      },
    );
  };
  const block = (x, z, w, d) => {
    const bw = w * sx,
      bd = d * sz;
    blockAt({
      x: pos[0] + x * sx * cos + z * sz * sin,
      z: pos[2] - x * sx * sin + z * sz * cos,
      w: Math.abs(cos) * bw + Math.abs(sin) * bd,
      d: Math.abs(sin) * bw + Math.abs(cos) * bd,
    });
  };
  // Shapes made elsewhere for this object.
  const own = (meshes) => {
    for (const m of meshes) {
      Object.assign(m, tag);
      parts.push(m);
    }
  };
  const done = { parts, colliders };

  if (placePiece(kind, placed, { hideRoofs, add: put, block: blockAt })) return done;
  const living = placeLiving(kind, placed, model, { add, block });
  if (Array.isArray(living)) own(living);
  if (living) return done;
  const tint = props.color || MATERIAL_PRESETS[props.material]?.color,
    size =
      kind === 'building/footprint'
        ? [Number(props.width) || 8, 3, Number(props.depth) || 6]
        : spec?.size || [10, 3.2, 8];
  if (
    placeMade(kind, {
      model,
      obj: placed,
      size,
      props,
      tint,
      style: ARCHITECTURAL_STYLES[props.style] || ARCHITECTURAL_STYLES.contemporary,
      maxStory: maxVisibleStory,
      add,
      block,
      own,
    })
  )
    return done;

  // ---- IoT devices and controllers ----
  if (kind === 'iot/board-esp32' || kind === 'iot/board-pico') {
    controllerPost(add, kind === 'iot/board-esp32');
    block(0, 0, 0.55, 0.4);
    return done;
  }
  if (kind.startsWith('iot/')) {
    const id = props.componentId || kind.slice(4),
      about = getComponentSpec(id) || { id, name: obj.name || id, output: false },
      active = about.output && props.pin != null && (deviceOutputs[props.pin] || 0) > 0,
      // The same body the game gives it (world/device-objects.js), standing on its own.
      device = { ...about, pin: props.pin ?? 0 },
      record = { device, x: pos[0], z: pos[2], parts: [] },
      before = model.objects.length;
    addDeviceDetails(model, record, pos[1]);
    const s = deviceState(device, active ? { [device.pin]: 1 } : {}, baseEnv);
    for (const update of record.updates)
      update({ s, env: baseEnv, t: 0, dt: 0, live: true, reduced: true, fanAngle: 0 });
    const made = model.objects.slice(before);
    for (const m of made) {
      const x = (m.pos[0] - pos[0]) * sx,
        z = (m.pos[2] - pos[2]) * sz;
      m.pos = [
        pos[0] + x * cos + z * sin,
        pos[1] + (m.pos[1] - pos[1]) * sy,
        pos[2] - x * sin + z * cos,
      ];
      m.size = m.size.map((v, i) => v * [sx, sy, sz][i]);
      m.rotation = turnRotation(m.rotation || [0, 0, 0], turn);
    }
    own(made);
    return done;
  }

  // An imported model is drawn by the viewport; here it is only something to click: the model's
  // own size once it has loaded (nearly invisible), a faint box while it loads.
  if (kind.startsWith('imported/')) {
    const measured = options.importedSize;
    if (measured)
      add('box', [0, measured[3], 0], measured.slice(0, 3), '#a7a59c', { opacity: 0.02 });
    else add('box', [0, 0.5, 0], [1, 1, 1], '#8fa39b', { opacity: 0.35 });
    return done;
  }

  // A pack's asset with no shape of its own, or one this version does not know.
  const [w, h, d] = spec?.size || [1, 1, 1];
  add('box', [0, h / 2, 0], [w, h, d], tint || '#8fa39b');
  return done;
}
// A controller on a post in an open weatherproof case, with its board, headers and power light.
function controllerPost(add, esp) {
  const green = esp ? '#1f2b33' : '#256b46';
  add('cylinder', [0, 0.03, 0], [0.42, 0.06, 0.42], '#8d918c', { surface: 'stone' });
  add('cylinder', [0, 0.42, 0], [0.08, 0.8, 0.08], '#4c585c', { surface: 'steel' });
  const tilt = { rotation: [-0.42, 0, 0] },
    // On the sloping face of the case: across, up it, and out of it.
    on = (x, up, out, size, color, extra = {}) =>
      add(
        'box',
        [
          x,
          0.96 + up * Math.cos(0.42) + out * Math.sin(0.42),
          0.02 - up * Math.sin(0.42) + out * Math.cos(0.42),
        ],
        size,
        color,
        { ...tilt, ...extra },
      );
  on(0, 0, 0, [0.52, 0.4, 0.1], '#d9dcd6', { rounded: true });
  on(0, 0, 0.052, [0.46, 0.34, 0.01], '#39444a', {});
  on(0, 0.005, 0.066, [0.34, 0.2, 0.018], green, { rounded: false });
  if (esp)
    on(0.09, 0.005, 0.08, [0.13, 0.12, 0.02], '#c3c9c8', { surface: 'steel', roughness: 0.3 });
  else on(0.01, 0.005, 0.08, [0.07, 0.07, 0.014], '#23292b', { rounded: false });
  on(-0.17, 0.005, 0.082, [0.05, 0.06, 0.026], '#b7bdbd', { surface: 'steel', roughness: 0.3 });
  for (const row of [-1, 1]) {
    on(0, 0.005 + row * 0.088, 0.082, [0.3, 0.02, 0.02], '#1a1f21', { rounded: false });
    for (let i = 0; i < 14; i++)
      on(-0.137 + i * 0.021, 0.005 + row * 0.088, 0.094, [0.007, 0.007, 0.006], '#d8b75a', {
        rounded: false,
      });
  }
  on(-0.09, 0.045, 0.079, [0.014, 0.01, 0.01], '#ff5a48', { emission: 0.8 });
  on(-0.09, -0.04, 0.079, [0.014, 0.01, 0.01], '#5fd38a', { emission: 0.8 });
}

// Builds road, footpath and driveway segments from control points.
export function buildRoadMeshes(model, roads = [], terrain = null, terrainHeightFn = () => 0) {
  for (const road of roads) {
    const pts = road.points || [];
    if (pts.length < 2) continue;
    const width =
      Number(road.width) || (road.kind === 'footpath' ? 2.2 : road.kind === 'driveway' ? 4.2 : 8);
    const isFootpath = road.kind === 'footpath';
    const isDriveway = road.kind === 'driveway';
    const isBridge = road.kind === 'bridge';
    const surfaceColor = isFootpath ? '#cfc8b4' : isDriveway ? '#8d918c' : '#4a5257';

    // Sample smooth curve if curvature/bend is set or multiple points exist
    const samples = sampleRoadPoints(pts, road.curvature || 0);
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i],
        b = samples[i + 1];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const mx = (a.x + b.x) / 2,
        mz = (a.z + b.z) / 2;
      const groundY = Math.max(
        terrainHeightFn(terrain, a.x, a.z),
        terrainHeightFn(terrain, b.x, b.z),
      );
      const y = isBridge ? Math.max(groundY + 1.5, 1.5) : groundY + 0.05;
      const angle = Math.atan2(dx, dz);

      // Road bed
      model.mesh(
        'box',
        [mx, y, mz],
        [width, isBridge ? 0.35 : 0.08, len + width * 0.25],
        surfaceColor,
        {
          rotation: [0, angle, 0],
          roughness: 0.9,
          wbRoadId: road.id,
          rounded: false,
        },
      );

      // Kerbs & dashed centre line for main roads
      if (!isFootpath && !isDriveway && width >= 6) {
        model.mesh('box', [mx, y + 0.045, mz], [0.16, 0.02, len * 0.55], '#e6e1cf', {
          rotation: [0, angle, 0],
          wbRoadId: road.id,
          rounded: false,
        });
      }

      // Zebra crossing stripes if enabled on road
      if (road.crossing && i === Math.floor((samples.length - 1) / 2)) {
        for (let s = -width * 0.35; s <= width * 0.35; s += 0.75) {
          const cx = mx + Math.cos(angle) * s;
          const cz = mz - Math.sin(angle) * s;
          model.mesh('box', [cx, y + 0.05, cz], [0.38, 0.02, 2.2], '#f2efe4', {
            rotation: [0, angle, 0],
            wbRoadId: road.id,
            rounded: false,
          });
        }
      }
    }
  }
}

export function sampleRoadPoints(points, curvature = 0) {
  if (!Array.isArray(points) || points.length < 2) return points || [];
  if (!curvature || points.length === 2) {
    if (!curvature) return points;
    const [a, b] = points;
    const mx = (a.x + b.x) / 2 - (b.z - a.z) * curvature * 0.25;
    const mz = (a.z + b.z) / 2 + (b.x - a.x) * curvature * 0.25;
    const out = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8,
        u = 1 - t;
      out.push({
        x: u * u * a.x + 2 * u * t * mx + t * t * b.x,
        z: u * u * a.z + 2 * u * t * mz + t * t * b.z,
      });
    }
    return out;
  }
  return points;
}

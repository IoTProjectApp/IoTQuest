// The interface's line icons, one set at one size and stroke (see ui/line-icons.svg). They take the
// colour of the text beside them and are hidden from screen readers: the label says it in words.
const SPRITE = './ui/line-icons.svg';
export const icon = (name, size = 16) =>
  '<svg class="icon" width="' +
  size +
  '" height="' +
  size +
  '" aria-hidden="true"><use href="' +
  SPRITE +
  '#' +
  name +
  '"/></svg>';

// Components carry a text symbol of their own, set in the Component Editor. The game draws the
// ones it knows as line icons.
const DEVICE_ICONS = {
  autoDoor: 'door-open',
  warningLight: 'siren',
  vibration: 'activity',
  conveyor: 'move-right',
  baySensor: 'truck',
  streetLight: 'lamp',
  walkButton: 'hand',
  trafficEW: 'traffic-cone',
  trafficNS: 'traffic-cone',
  walkPhase: 'footprints',
  spaceSensor: 'square-parking',
  parkBarrier: 'fence',
  wind: 'wind',
  cloud: 'cloud',
  occupancy: 'user',
  outside: 'cloud-sun',
  humidity: 'droplets',
  pond: 'waves',
  ldr: 'sun-dim',
  led: 'lightbulb',
  pir: 'scan-eye',
  porch: 'lamp-wall-up',
  soil: 'sprout',
  pump: 'droplet',
  temp: 'thermometer',
  fan: 'fan',
  door: 'door-closed',
  buzzer: 'bell',
  level: 'container',
  button: 'circle-dot',
  rgb: 'palette',
  servo: 'blinds',
  valve: 'faucet',
  ac: 'snowflake',
  ultra: 'ruler',
  rain: 'cloud-rain',
  pot: 'sliders-horizontal',
  gate: 'fence',
  leak: 'droplet',
  clock: 'clock',
  soil2: 'sprout',
  tank2: 'container',
  pir2: 'scan-eye',
  motorTemp: 'thermometer',
  flow: 'waves',
  dust: 'wind',
  speed: 'radar',
  queue: 'users',
  queue2: 'users',
  battery: 'battery-medium',
  solar: 'solar-panel',
  load: 'plug-zap',
  turbidity: 'glasses',
  ph: 'flask-conical',
  sound: 'audio-lines',
  forecast: 'umbrella',
  dataAge: 'hourglass',
  dataOk: 'badge-check',
  pushButton: 'circle-dot',
  pushButton2: 'circle-dot',
  resetButton: 'rotate-ccw',
  emergencyButton: 'octagon-alert',
  entryBeam: 'log-in',
  exitBeam: 'log-out',
  dock: 'anchor',
  heater: 'heater',
  motor: 'cog',
  charger: 'plug-zap',
  valve2: 'faucet',
};
export const deviceIcon = (id, size) =>
  icon(
    DEVICE_ICONS[id] || (/light|led|red|amber|green|blue/i.test(id) ? 'lightbulb' : 'cpu'),
    size,
  );

// One per badge, repeating in order once every icon has been used.
const BADGE_ICONS = [
  'moon',
  'house',
  'leaf',
  'snowflake',
  'gem',
  'waves',
  'sun',
  'star',
  'flag',
  'rocket',
  'flame',
  'umbrella',
  'cog',
  'medal',
  'shield',
  'clover',
];
export const badgeIcon = (index, size) => icon(BADGE_ICONS[index % BADGE_ICONS.length], size);

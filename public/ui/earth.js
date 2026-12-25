// The Earth on the travel screen, as seen from space: real coastlines and borders (countries.json),
// deserts, forests, mountains and ice in their real places, moving cloud, air at the edge and the
// real bright stars behind. Painted by the GPU when the page opens, so there are no pictures to
// download. globe.js uses it on real graphics chips; software WebGL keeps the plain globe.
import { latLonPoint } from '../game/geography.js';
import { brightStars } from '../data/bright-stars.js';

export const RADIUS = 1.8;
const SURVEY = [4096, 2048];

// Dry country: [longitude, latitude, half width, half height, how dry], in degrees.
const DRY = [
  [-8, 23, 13, 9, 1],
  [8, 25, 15, 9, 1],
  [25, 24, 14, 9, 1],
  [5, 14, 32, 4, 0.4],
  [46, 23, 12, 10, 1],
  [56, 32, 10, 7, 0.85],
  [68, 28, 8, 6, 0.75],
  [60, 42, 15, 6, 0.8],
  [83, 39, 11, 4.5, 1],
  [104, 43, 15, 6, 0.85],
  [70, 50, 24, 5, 0.35],
  [122, -23, 12, 8, 0.95],
  [134, -26, 14, 9, 1],
  [142, -29, 7, 6, 0.6],
  [18, -24, 7, 8, 0.85],
  [-69, -22, 4, 10, 0.9],
  [-68, -44, 5, 9, 0.75],
  [-113, 36, 9, 8, 0.8],
  [-104, 28, 6, 6, 0.8],
  [-103, 42, 7, 10, 0.4],
  [45, 6, 7, 7, 0.75],
  [-40, -9, 5, 4, 0.35],
];
// Mountains: how wide (degrees), how high (0–1), then points along the range.
const RANGES = [
  [5, 0.95, [72, 36], [79, 32], [87, 28.5], [96, 28.5]],
  [9, 0.6, [80, 34], [90, 33.5], [99, 32]],
  [5, 0.65, [69, 40], [80, 42], [89, 43]],
  [5, 0.5, [84, 49.5], [97, 51], [112, 55]],
  [7, 0.42, [124, 67], [142, 64], [160, 66], [172, 66]],
  [3, 0.35, [59, 52], [59.5, 60], [65, 67]],
  [3.5, 0.75, [-77, 7], [-79, -3], [-75, -12], [-68, -18], [-69, -30], [-71, -40], [-73, -50]],
  [5, 0.6, [-152, 62], [-137, 60.5], [-123, 53], [-114, 46], [-107, 39], [-105, 33]],
  [4, 0.45, [-108, 29], [-104, 22], [-98, 18]],
  [2.4, 0.7, [6, 44.5], [9, 46.4], [15, 47.2]],
  [2.4, 0.6, [39, 43.7], [48, 41.4]],
  [4, 0.5, [31, 38], [42, 38.5], [48, 34], [55, 29]],
  [3, 0.45, [6.5, 60], [13, 65], [20, 69]],
  [2.6, 0.45, [-8, 31], [0, 34], [8, 35.6]],
  [5, 0.45, [37, 13], [39, 8], [36, 0], [34, -9]],
  [3, 0.4, [28, -31], [31, -26]],
  [3, 0.32, [146, -18], [151, -28], [148, -37]],
  [1.8, 0.6, [168, -45], [172, -42]],
  [1.6, 0.45, [133, 34.5], [138, 36], [141, 40]],
  [2, 0.6, [135, -4], [145, -6]],
  [3, 0.28, [-85, 35], [-75, 42]],
  [5, 0.22, [-47, -20], [-42, -12]],
];

const outlines = (feature) =>
  feature.geometry.type === 'Polygon'
    ? [feature.geometry.coordinates]
    : feature.geometry.coordinates;
function trace(ctx, feature, width, height) {
  ctx.beginPath();
  for (const rings of outlines(feature))
    for (const ring of rings) {
      ring.forEach(([lon, lat], i) => {
        const x = ((lon + 180) / 360) * width,
          y = ((90 - lat) / 180) * height;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.closePath();
    }
}

// What the painter needs to know of each place, as a picture: red is land, green how dry it is and
// blue how high.
export function drawSurvey(ctx, features, width, height) {
  const unit = width / 360,
    at = ([lon, lat]) => [(lon + 180) * unit, (90 - lat) * unit];
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  for (const f of features) {
    trace(ctx, f, width, height);
    // Greenland and Antarctica lie under ice a few kilometres thick.
    ctx.fillStyle = ['GRL', 'ATA'].includes(f.properties.iso) ? '#ff00dc' : '#ff0010';
    ctx.fill('evenodd');
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const [lon, lat, w, h, dry] of DRY) {
    ctx.save();
    ctx.translate(...at([lon, lat]));
    ctx.scale(w * unit, h * unit);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.5);
    g.addColorStop(0, `rgb(0,${Math.round(dry * 200)},0)`);
    g.addColorStop(0.5, `rgb(0,${Math.round(dry * 150)},0)`);
    g.addColorStop(1, 'rgb(0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1.5, -1.5, 3, 3);
    ctx.restore();
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [wide, high, ...points] of RANGES)
    for (let i = 10; i > 0; i--) {
      ctx.beginPath();
      points.forEach((p, k) => (k ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p))));
      ctx.lineWidth = (wide * unit * i) / 5;
      ctx.strokeStyle = `rgb(0,0,${Math.round(high * 24)})`;
      ctx.stroke();
    }
  ctx.globalCompositeOperation = 'source-over';
}

// Borders and names: red is how bright a line or letter is, green the country picked and blue the
// shade behind a name.
export function drawNames(ctx, features, width, height, selected, centre) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  for (const f of features) {
    trace(ctx, f, width, height);
    if (f.properties.iso === selected) {
      ctx.fillStyle = '#0f0';
      ctx.fill('evenodd');
    }
    ctx.strokeStyle = 'rgba(255,0,0,0.42)';
    ctx.lineWidth = width / 3400;
    ctx.stroke();
  }
  const picked = features.find((f) => f.properties.iso === selected);
  if (picked) {
    trace(ctx, picked, width, height);
    ctx.strokeStyle = '#ff6000';
    ctx.lineWidth = width / 1500;
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#f00';
  ctx.strokeStyle = 'rgba(0,0,255,0.3)';
  for (const f of features) {
    const longest = outlines(f).reduce((a, b) => (b[0].length > a.length ? b[0] : a), []),
      xs = longest.map((p) => p[0]),
      ys = longest.map((p) => p[1]),
      wide = Math.max(...xs) - Math.min(...xs),
      tall = Math.max(...ys) - Math.min(...ys);
    if (wide < 6 || tall < 4 || f.properties.iso === 'ATA') continue;
    const { longitude, latitude } = centre(f),
      size = Math.min(1.35, Math.max(0.72, wide / 28));
    ctx.font = `500 ${Math.round((width / 205) * size)}px 'DM Sans', sans-serif`;
    const text = [
      f.properties.name,
      ((longitude + 180) / 360) * width,
      ((90 - latitude) / 180) * height,
      Math.max(60, (wide / 360) * width),
    ];
    for (const wider of [220, 330, 600]) {
      ctx.lineWidth = width / wider;
      ctx.strokeText(...text);
    }
    ctx.fillText(...text);
  }
  ctx.globalCompositeOperation = 'source-over';
}

const NOISE = `
precision highp float;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
      mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
      mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 6; i++) { sum += noise(p) * size; p = p * 2.03 + 7.1; size *= 0.5; }
  return sum;
}
float ridges(vec3 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 6; i++) {
    float r = 1.0 - abs(noise(p) * 2.0 - 1.0);
    sum += r * r * size; p = p * 2.07 + 3.7; size *= 0.5;
  }
  return sum;
}
varying vec2 vAt;
uniform sampler2D uSurvey;
vec3 place() {
  float lon = (vAt.x - 0.5) * 6.2831853, lat = (0.5 - vAt.y) * 3.14159265;
  return vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
}
// The survey with its straight edges broken up into bays, spits and headlands.
vec4 survey(vec3 n, out float height) {
  vec2 shift = vec2(fbm(n * 26.0) - 0.5, fbm(n * 26.0 + 31.0) - 0.5) * vec2(0.0042, 0.0084);
  shift.x /= max(0.25, sqrt(1.0 - n.y * n.y));
  vec4 s = texture2D(uSurvey, vAt + shift);
  height = clamp(s.b * (0.4 + 1.1 * ridges(n * 15.0)) + (fbm(n * 9.0) - 0.45) * 0.12, 0.0, 1.0);
  return s;
}
`;
const FULLSCREEN = `
attribute vec2 aAt;
varying vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(aAt * 2.0 - 1.0, 0.0, 1.0); }`;

// Colours are kept as square roots, which spends the texture's few steps on the darks.
const PAINT_GROUND = `${NOISE}
void main() {
  vec3 n = place();
  float height;
  vec4 s = survey(n, height);
  float land = smoothstep(0.42, 0.56, s.r);
  float lat = abs(degrees(asin(clamp(n.y, -1.0, 1.0))));
  float broad = fbm(n * 5.0), mid = fbm(n * 21.0), fine = fbm(n * 90.0);
  float wobble = (broad - 0.48) * 22.0 + (mid - 0.48) * 8.0;

  float around = texture2D(uSurvey, vAt, 5.5).r, near = texture2D(uSurvey, vAt, 3.5).r;
  float shelf = clamp(around * 0.75 + near * 0.6 + (mid - 0.5) * 0.35, 0.0, 1.0);
  vec3 sea = mix(vec3(0.005, 0.020, 0.066), vec3(0.009, 0.048, 0.110), smoothstep(0.02, 0.4, shelf));
  sea = mix(sea, vec3(0.022, 0.135, 0.165), smoothstep(0.45, 0.95, shelf) * (1.0 - smoothstep(38.0, 62.0, lat)));
  sea *= 0.86 + broad * 0.28;

  float dry = clamp(s.g * 1.35 + (broad - 0.48) * 0.9 + (mid - 0.48) * 0.5, 0.0, 1.0) * step(0.02, s.g);
  float warm = lat + wobble * 0.5;
  vec3 jungle = mix(vec3(0.018, 0.052, 0.012), vec3(0.036, 0.078, 0.018), mid);
  vec3 savanna = mix(vec3(0.115, 0.112, 0.036), vec3(0.17, 0.14, 0.055), mid);
  vec3 fields = mix(vec3(0.045, 0.076, 0.022), vec3(0.105, 0.115, 0.042), mid);
  vec3 taiga = mix(vec3(0.022, 0.042, 0.018), vec3(0.055, 0.070, 0.032), mid);
  vec3 tundra = mix(vec3(0.115, 0.100, 0.066), vec3(0.20, 0.18, 0.135), mid);
  vec3 ground = mix(jungle, savanna, smoothstep(9.0, 17.0, warm));
  ground = mix(ground, fields, smoothstep(21.0, 31.0, warm));
  ground = mix(ground, taiga, smoothstep(47.0, 55.0, warm));
  ground = mix(ground, tundra, smoothstep(62.0, 70.0, warm));
  // Dune seas, gravel and dark rock.
  vec3 sand = mix(vec3(0.20, 0.118, 0.056), vec3(0.37, 0.255, 0.135), smoothstep(0.3, 0.68, fbm(n * vec3(13.0, 27.0, 13.0))));
  sand = mix(sand, vec3(0.115, 0.078, 0.050), smoothstep(0.56, 0.70, fbm(n * 11.0 + 40.0)) * 0.75);
  // Australia's middle is red.
  float red = smoothstep(0.955, 0.985, dot(n, vec3(0.660, -0.422, -0.622)));
  sand = mix(sand, vec3(0.27, 0.088, 0.034) * (0.6 + mid * 0.8), red * 0.85);
  ground = mix(ground, savanna * 1.15, smoothstep(0.12, 0.4, dry));
  ground = mix(ground, sand, smoothstep(0.36, 0.72, dry));
  ground = mix(ground, mix(vec3(0.13, 0.10, 0.075), vec3(0.26, 0.21, 0.165), mid), smoothstep(0.22, 0.6, height) * 0.75);
  ground *= 0.78 + fine * 0.45;
  float line = mix(0.66, 0.36, smoothstep(24.0, 64.0, lat)) + dry * 0.10;
  float snow = smoothstep(line, line + 0.22, height + (fine - 0.5) * 0.45) * 0.9;
  snow = max(snow, smoothstep(72.0, 76.0, lat + wobble * 0.4));
  ground = mix(ground, mix(vec3(0.66, 0.74, 0.84), vec3(0.90, 0.93, 0.96), fine), snow);

  float pack = n.y > 0.0 ? smoothstep(76.0, 82.0, lat + wobble * 0.5) : smoothstep(64.0, 70.0, lat + wobble * 0.5);
  sea = mix(sea, vec3(0.62, 0.72, 0.80) * (0.75 + mid * 0.5), pack * smoothstep(0.34, 0.56, mid + pack * 0.22));
  gl_FragColor = vec4(sqrt(mix(sea, ground, land)), max(land, pack));
}`;
const PAINT_DETAIL = `${NOISE}
void main() {
  vec3 n = place();
  float height;
  vec4 s = survey(n, height);
  float land = smoothstep(0.42, 0.56, s.r);
  // Fronts and swirls: noise carried along by slower noise, thickest near the equator and in the
  // stormy fifties, thin over the deserts between.
  vec3 q = vec3(fbm(n * 2.3), fbm(n * 2.3 + 11.0), fbm(n * 2.3 + 23.0)) - 0.48;
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float big = fbm(n * vec3(3.1, 5.2, 3.1) + q * 4.2), small = fbm(n * vec3(15.0, 22.0, 15.0) + q * 9.0);
  float c = big * 0.72 + small * 0.30 + 0.055 * cos(lat * 6.0) - s.g * 0.10;
  gl_FragColor = vec4(land * height, smoothstep(0.525, 0.72, c), small, 1.0);
}`;

const EARTH_VERTEX = `
attribute vec3 aPosition;
attribute vec2 aUV;
uniform mat4 uVP;
varying vec2 vUV;
varying vec3 vNormal;
void main() { vUV = aUV; vNormal = aPosition; gl_Position = uVP * vec4(aPosition, 1.0); }`;
const EARTH_FRAGMENT = `
precision highp float;
varying vec2 vUV;
varying vec3 vNormal;
uniform sampler2D uGround, uDetail, uNames;
uniform vec3 uEye, uSun;
uniform float uDrift;
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - n * ${RADIUS.toFixed(1)});
  vec4 ground = texture2D(uGround, vUV);
  vec3 colour = ground.rgb * ground.rgb;
  vec3 east = normalize(vec3(n.z, 0.0, -n.x) + 1e-5), north = cross(n, east);
  vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0);
  float dx = texture2D(uDetail, vUV + vec2(px.x, 0.0)).r - texture2D(uDetail, vUV - vec2(px.x, 0.0)).r;
  float dy = texture2D(uDetail, vUV + vec2(0.0, px.y)).r - texture2D(uDetail, vUV - vec2(0.0, px.y)).r;
  vec3 slope = normalize(n - (east * dx - north * dy) * 3.2);
  float facing = dot(n, uSun), day = smoothstep(-0.16, 0.30, facing);
  vec2 cloudAt = vUV + vec2(uDrift, 0.0);
  float cloud = texture2D(uDetail, cloudAt).g;
  vec2 toSun = vec2(dot(uSun, east), -dot(uSun, north)) * vec2(0.0016, 0.0032);
  float shade = texture2D(uDetail, cloudAt + toSun).g;
  vec3 sun = vec3(1.0, 0.95, 0.87) * 2.5 * mix(vec3(1.0, 0.55, 0.32), vec3(1.0), smoothstep(0.0, 0.35, facing));
  vec3 sky = mix(vec3(0.014, 0.022, 0.045), vec3(0.17, 0.25, 0.40), day);
  colour *= sun * max(dot(slope, uSun), 0.0) * day * (1.0 - shade * 0.55) + sky;
  // Sunlight and sky shine off the sea.
  float sea = 1.0 - ground.a, glance = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  float shine = max(dot(n, normalize(v + uSun)), 0.0);
  colour += sea * day * (1.0 - shade) * (vec3(1.0, 0.9, 0.74) * (pow(shine, 420.0) * 0.22 + pow(shine, 60.0) * 0.05) + vec3(0.10, 0.20, 0.34) * glance);
  vec3 marks = texture2D(uNames, vUV).rgb;
  colour = mix(colour, colour * 0.7 + vec3(0.22, 0.52, 0.26) * (0.25 + day * 0.75), marks.g * 0.4);
  float puff = max(facing * 0.92 + 0.08 + (cloud - shade) * 0.7, 0.0);
  colour = mix(colour, vec3(0.86) * (sun * puff * day * 0.42 + sky * 1.1), cloud * 0.86);
  colour *= 1.0 - marks.b * 0.45;
  colour = mix(colour, vec3(1.3) * (0.35 + day * 0.65), marks.r * 0.62);
  // Air: a thin blue veil that thickens towards the edge, orange where the sun is setting.
  float edge = 1.0 - max(dot(n, v), 0.0);
  vec3 air = mix(vec3(0.52, 0.30, 0.24), vec3(0.20, 0.46, 1.0), smoothstep(-0.10, 0.16, facing));
  colour += air * day * (0.030 + pow(edge, 2.6) * 0.85);
  colour = (colour * (2.51 * colour + 0.03)) / (colour * (2.43 * colour + 0.59) + 0.14);
  gl_FragColor = vec4(pow(clamp(colour, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;
// The air seen past the edge of the Earth, from how close each line of sight comes to it.
const HALO_VERTEX = `
attribute vec3 aPosition;
uniform mat4 uVP;
varying vec3 vPosition;
void main() { vPosition = aPosition * 1.12; gl_Position = uVP * vec4(vPosition, 1.0); }`;
const HALO_FRAGMENT = `
precision highp float;
varying vec3 vPosition;
uniform vec3 uEye, uSun;
void main() {
  if (!gl_FrontFacing) discard;
  vec3 d = normalize(vPosition - uEye), nearest = uEye - d * dot(uEye, d);
  float above = (length(nearest) - ${RADIUS.toFixed(1)}) / 0.17;
  if (above < -0.02) discard;
  above = max(above, 0.0);
  float lit = smoothstep(-0.45, 0.45, dot(normalize(nearest), uSun));
  float thick = exp(-above * 5.5) * smoothstep(1.0, 0.6, above);
  gl_FragColor = vec4(mix(vec3(0.16, 0.42, 1.0), vec3(0.62, 0.84, 1.0), thick), thick * (0.06 + lit * 0.9));
}`;
// Stars, the lines between homes and the homes themselves.
const MARK_VERTEX = `
attribute vec3 aPosition;
attribute vec4 aLook;
uniform mat4 uVP;
uniform float uScale;
varying vec4 vLook;
void main() { vLook = aLook; gl_Position = uVP * vec4(aPosition, 1.0); gl_PointSize = aLook.w * uScale; }`;
const MARK_FRAGMENT = `
precision highp float;
varying vec4 vLook;
uniform float uRound, uAlpha;
void main() {
  float a = uAlpha;
  if (uRound > 0.5) a *= smoothstep(0.5, 0.18, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vLook.rgb, a);
}`;

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
// Which way each bright star lies from the Earth at a moment, in the globe's own directions, with
// its colour and size. Faint made-up stars fill in between.
export function starPoints(date = new Date(), extra = 700) {
  const days = date / 86400000 + 2440587.5 - 2451545,
    turned = ((280.46061837 + 360.98564736629 * days) % 360) * (Math.PI / 180),
    out = [];
  for (const { position, mag, color } of brightStars) {
    const [x, y, z] = position,
      far = Math.hypot(x, y, z),
      lon = Math.atan2(y, x) - turned,
      flat = Math.hypot(x, y) / far,
      bright = Math.min(1, Math.max(0.35, 1.05 - mag * 0.2));
    out.push(
      ...[flat * Math.sin(lon), z / far, flat * Math.cos(lon)].map((v) => v * 12),
      ...hex(color).map((c) => c * bright),
      Math.min(4.2, Math.max(1.7, 3.5 - mag * 0.55)),
    );
  }
  let seed = 5;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < extra; i++) {
    const y = rand() * 2 - 1,
      a = rand() * Math.PI * 2,
      flat = Math.sqrt(1 - y * y),
      b = 0.16 + rand() ** 3 * 0.4;
    out.push(flat * Math.sin(a) * 12, y * 12, flat * Math.cos(a) * 12, b, b, b * 1.08, 1.6);
  }
  return new Float32Array(out);
}

export class Earth {
  // globe: { positions, uvs } of the sphere; arcs: lists of points; places: { latitude, longitude }.
  // size: the painted map's, in pixels (a small one makes a quick test).
  constructor(gl, { features, positions, uvs, arcs, places, selected, centre, size = SURVEY }) {
    this.gl = gl;
    this.size = size;
    this.features = features;
    this.centre = centre;
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < size[0]) throw Error('Textures are too small here');
    this.programs = {};
    for (const [name, vertex, fragment] of [
      ['earth', EARTH_VERTEX, EARTH_FRAGMENT],
      ['halo', HALO_VERTEX, HALO_FRAGMENT],
      ['mark', MARK_VERTEX, MARK_FRAGMENT],
    ])
      this.programs[name] = this.program(vertex, fragment);
    this.count = positions.length / 3;
    this.positions = this.buffer(positions);
    this.uvs = this.buffer(uvs);
    const stars = starPoints();
    this.stars = { buffer: this.buffer(stars), count: stars.length / 7 };
    const look = (points, colour, size) => {
      const data = [];
      for (let i = 0; i < points.length; i += 3)
        data.push(points[i], points[i + 1], points[i + 2], ...colour, size);
      return { buffer: this.buffer(data), count: points.length / 3 };
    };
    this.arcs = arcs.map((points) => look(points, [0.62, 0.9, 1], 1));
    const spots = places.flatMap((p) => latLonPoint(p.latitude, p.longitude, 1.86));
    this.spots = look(spots, [1, 0.86, 0.5], 8);
    this.canvas = document.createElement('canvas');
    [this.canvas.width, this.canvas.height] = size;
    this.paint();
    this.namesTexture = gl.createTexture();
    this.select(selected);
  }
  program(vertex, fragment) {
    const { gl } = this,
      program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    const uniforms = {},
      attributes = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(program, i);
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES); i++) {
      const { name } = gl.getActiveAttrib(program, i);
      attributes[name] = gl.getAttribLocation(program, name);
    }
    return { program, uniforms, attributes };
  }
  buffer(data) {
    const { gl } = this,
      b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return b;
  }
  // Points the current program's attributes at a buffer: [name, size, offset] in floats.
  read({ attributes }, buffer, stride, ...fields) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [name, size, offset] of fields) {
      if (attributes[name] === undefined) continue;
      gl.enableVertexAttribArray(attributes[name]);
      gl.vertexAttribPointer(attributes[name], size, gl.FLOAT, false, stride * 4, offset * 4);
    }
  }
  smooth(texture) {
    const { gl } = this,
      sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  upload(texture) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas);
    this.smooth(texture);
  }
  // Paints the ground, and the heights and clouds, once.
  paint() {
    const { gl } = this,
      survey = gl.createTexture(),
      corners = this.buffer([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
      frame = gl.createFramebuffer();
    drawSurvey(this.canvas.getContext('2d'), this.features, ...this.size);
    gl.activeTexture(gl.TEXTURE0);
    this.upload(survey);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    // The plain globe leaves its attributes switched on; one with no buffer stops every drawing.
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    [this.ground, this.detail] = [
      [PAINT_GROUND, this.size],
      [PAINT_DETAIL, this.size.map((v) => v / 2)],
    ].map(([source, [width, height]]) => {
      const painter = this.program(FULLSCREEN, source),
        texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, width, height);
      gl.useProgram(painter.program);
      gl.bindTexture(gl.TEXTURE_2D, survey);
      gl.uniform1i(painter.uniforms.uSurvey, 0);
      this.read(painter, corners, 2, ['aAt', 2, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.deleteProgram(painter.program);
      return texture;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(survey);
    gl.deleteBuffer(corners);
    this.smooth(this.ground);
    this.smooth(this.detail);
  }
  select(iso) {
    drawNames(this.canvas.getContext('2d'), this.features, ...this.size, iso, this.centre);
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.upload(this.namesTexture);
  }
  // The sun stays over the viewer's left shoulder, so the side being looked at is in daylight.
  render({ matrix, eye, yaw, time, scale }) {
    const { gl } = this,
      { earth, halo, mark } = this.programs,
      far = Math.hypot(...eye),
      right = [Math.cos(yaw), 0, -Math.sin(yaw)],
      sun = eye.map((v, i) => (v / far) * 0.8 - right[i] * 0.62 + (i === 1 ? 0.42 : 0)),
      length = Math.hypot(...sun),
      use = ({ program, uniforms }) => {
        gl.useProgram(program);
        gl.uniformMatrix4fv(uniforms.uVP, false, matrix);
        if (uniforms.uEye) gl.uniform3fv(uniforms.uEye, eye);
        if (uniforms.uSun)
          gl.uniform3fv(
            uniforms.uSun,
            sun.map((v) => v / length),
          );
      },
      marks = ({ buffer, count }, mode, round, alpha) => {
        gl.uniform1f(mark.uniforms.uRound, round);
        gl.uniform1f(mark.uniforms.uAlpha, alpha);
        this.read(mark, buffer, 7, ['aPosition', 3, 0], ['aLook', 4, 3]);
        gl.drawArrays(mode, 0, count);
      };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    // Kept opaque where drawn and clear elsewhere, for the page behind.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(mark);
    gl.uniform1f(mark.uniforms.uScale, scale);
    marks(this.stars, gl.POINTS, 1, 1);
    use(earth);
    [this.ground, this.detail, this.namesTexture].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(earth.uniforms[['uGround', 'uDetail', 'uNames'][i]], i);
    });
    gl.uniform1f(earth.uniforms.uDrift, (time * 0.00022) % 1);
    this.read(earth, this.positions, 3, ['aPosition', 3, 0]);
    this.read(earth, this.uvs, 2, ['aUV', 2, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    use(mark);
    for (const arc of this.arcs) marks(arc, gl.LINE_STRIP, 0, 0.42);
    marks(this.spots, gl.POINTS, 1, 1);
    use(halo);
    this.read(halo, this.positions, 3, ['aPosition', 3, 0]);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.depthMask(true);
  }
}

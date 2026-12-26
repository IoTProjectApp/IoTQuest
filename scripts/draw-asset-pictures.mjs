// Draws the small pictures the World Builder's asset library shows, one for each asset, with the
// game's own detailed renderer: editor/workspaces/world-builder/pictures/<category>/<name>.webp.
// Run it after adding or changing assets (tests/world-builder-pieces.test.mjs says when one has no
// picture):
//   node scripts/draw-asset-pictures.mjs                       every asset
//   node scripts/draw-asset-pictures.mjs furniture home/kyoto   a category or single assets
//   node scripts/draw-asset-pictures.mjs --missing              those without a picture
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_LIBRARY } from '../public/world-builder/assets.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'),
  OUT = process.env.OUT || join(ROOT, 'editor/workspaces/world-builder/pictures'),
  WIDTH = 264,
  HEIGHT = 198,
  PAGES = 4;
const { chromium } = await import('playwright');
const picture = (id) => join(OUT, id + '.webp'),
  wanted = process.argv.slice(2),
  there = (file) =>
    access(file).then(
      () => true,
      () => false,
    );
let assets = ASSET_LIBRARY.filter((a) => !a.older);
if (wanted.includes('--missing'))
  assets = (
    await Promise.all(assets.map(async (a) => ((await there(picture(a.id))) ? null : a)))
  ).filter(Boolean);
else if (wanted.length)
  assets = assets.filter((a) => wanted.includes(a.category) || wanted.includes(a.id));

// The page that draws them: a floor, the asset, and a camera that frames it from the front right.
const PAGE = `<!doctype html><canvas id="c" width="${WIDTH * 2}" height="${HEIGHT * 2}"></canvas><script type="module">
import { DetailedWorldRenderer } from '/world/world-renderer-detailed.js';
import { multiply, perspective, lookAt } from '/world/world-math.js';
import { worldSunlight } from '/world/world-materials.js';
import { updateSky } from '/world/sky.js';
import { partBounds } from '/world/world-layout.js';
import { buildWorldScene, prepareWorldScene } from '/world-builder/world.js';
import { getAssetSpec } from '/world-builder/assets.js';
import { WorldLife } from '/world-builder/living.js';
const canvas = document.getElementById('c'),
  renderer = new DetailedWorldRenderer(canvas, { detailed: true }),
  small = Object.assign(document.createElement('canvas'), { width: ${WIDTH}, height: ${HEIGHT} }),
  FOV = 0.32,
  env = { light: 88, cloud: 0, rain: 0, wind: 4 },
  wait = () => new Promise(requestAnimationFrame);
window.draw = async (kind) => {
  const spec = getAssetSpec(kind),
    model = prepareWorldScene(buildWorldScene({ id: 'picture', layers: [{ id: 'terrain', visible: false }], roads: [], iot: {}, environment: {}, objects: [{ id: 'it', kind, name: spec.name, pos: [0, 0, 0], turn: 0, scale: 1, props: {} }] })),
    life = new WorldLife(),
    shown = model.objectParts.get('it').filter((m) => (m.opacity ?? 1) > 0.05),
    people = model.people.length > 0,
    big = model.monuments.length || model.vehicles.length || people,
    [w, h, d] = spec.size || [1, 1, 1];
  let { min, max } = partBounds(shown);
  if (big) [min, max] = [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]];
  model.mesh('box', [0, -0.5, 0], [900, 1, 900], '#8d8c88', { rounded: false, surface: 'plain', roughness: 1 });
  const target = min.map((v, i) => (v + max[i]) / 2),
    yaw = 0.5, pitch = 0.36,
    eyeFrom = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)],
    aspect = canvas.width / canvas.height;
  // As near as the corners of its box allow.
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)],
    up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let far = 0;
  for (let i = 0; i < 8; i++) {
    const at = [0, 1, 2].map((k) => ((i >> k) & 1 ? max[k] : min[k]) - target[k]),
      depth = dot(at, eyeFrom), t = Math.tan(FOV / 2) * 0.9;
    far = Math.max(far, Math.abs(dot(at, up)) / t + depth, Math.abs(dot(at, right)) / t / aspect + depth);
  }
  const eye = target.map((v, i) => v + eyeFrom[i] * far),
    matrix = multiply(perspective(FOV, aspect, far * 0.05, far * 4 + 50), lookAt(eye, target)),
    date = new Date(Date.UTC(2026, 2, 20, 0) + (10 - 145 / 15) * 3600000);
  updateSky(model.sky, 0.9, 0, false, 0, env, 0, { eye, mirrored: false, date });
  const sun = { ...worldSunlight({ env, skyMode: 'simulated' }, model.sky.ephemeris), direction: [0.62, 0.66, 0.42] };
  // People and their clothes arrive a while after they are first asked for.
  const until = performance.now() + 20000;
  let still = people ? 40 : big ? 30 : 12;
  for (let i = 0; still > 0; i++) {
    if (!people || performance.now() > until || (i > 60 && !renderer.characters.loading)) still--;
    renderer.render({
      pixelWidth: canvas.width, pixelHeight: canvas.height,
      camera: { eye, target, fov: FOV, near: far * 0.05, far: far * 4 + 50, aspect, mirrored: false },
      matrix, pixelScale: canvas.height / 2 / Math.tan(FOV / 2), eye,
      fog: [0.72, 0.72, 0.71], day: 0.95, sun, time: i / 60, clock: 3 + i / 60, step: 1 / 60,
      shadows: [], wet: 0, haze: 0, fogOffset: 400, lights: [], cloud: 0, wind: 4, rain: 0,
      world: model, objects: model.objects,
      characters: life.update(model, { clock: 3, dt: 0, still: true, floor: () => 0 }),
      ground: () => 0,
    });
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    await wait();
  }
  return small.toDataURL('image/webp', 0.84);
};
window.ready = true;
</script>`;

const server = spawn(process.execPath, [join(ROOT, 'scripts/serve.mjs'), '0'], {
    cwd: ROOT,
    env: { ...process.env, ROOT: join(ROOT, 'public'), WEATHER: 'offline' },
    stdio: ['ignore', 'pipe', 'inherit'],
  }),
  origin = await new Promise((resolve) =>
    server.stdout.on('data', (d) => {
      const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) resolve(m[0]);
    }),
  ),
  // Real graphics where there are any; Chromium draws in software otherwise.
  browser = await chromium.launch({
    channel: 'chromium',
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
let next = 0,
  bytes = 0;
const problems = [];
async function work() {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.route('**/asset-pictures', (route) =>
    route.fulfill({ contentType: 'text/html', body: PAGE }),
  );
  await page.goto(origin + '/asset-pictures');
  await page.waitForFunction(() => window.ready);
  while (next < assets.length) {
    const { id } = assets[next++],
      url = await page.evaluate((kind) => window.draw(kind), id),
      data = Buffer.from(url.split(',')[1], 'base64');
    if (!url.startsWith('data:image/webp')) throw Error('No WebP picture for ' + id);
    await mkdir(dirname(picture(id)), { recursive: true });
    await writeFile(picture(id), data);
    bytes += data.length;
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(PAGES, assets.length) }, work));
} finally {
  await browser.close();
  server.kill();
}
for (const problem of new Set(problems)) console.error(problem);
console.log(`${assets.length} pictures drawn, ${Math.round(bytes / 1024)} KB.`);

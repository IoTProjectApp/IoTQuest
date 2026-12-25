// The detailed world and the realistic Earth are for real graphics chips, which CI does not have.
// Here the page is told its software WebGL is a real one, and each is drawn once, small, so a
// shader that does not compile or a blank picture is caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame, openPages, browser, origin } from './game-harness.mjs';

startGame();
const skip = process.env.RENDERER === 'webgl' && 'only the three.js renderer has a detailed look';

async function openAsGraphicsChip() {
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } }),
    problems = [];
  openPages.push(page);
  await page.context().tracing.start({ snapshots: false });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (/shader|INVALID_|not available|plain globe/i.test(m.text())) problems.push(m.text());
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.addInitScript(() => {
    for (const { prototype } of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const real = prototype.getParameter;
      prototype.getParameter = function (name) {
        // RENDERER and UNMASKED_RENDERER_WEBGL
        return name === 0x1f01 || name === 0x9246 ? 'A graphics chip' : real.call(this, name);
      };
    }
  });
  // Any page of the game's own, for its modules; this one starts nothing without a world to show.
  await page.goto(origin + '/world.html');
  return { page, problems };
}
// How many colours a canvas shows, and its average brightness (0–255).
const look = `(canvas) => {
  const c = new OffscreenCanvas(canvas.width, canvas.height), x = c.getContext('2d');
  x.drawImage(canvas, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, seen = new Set();
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
  }
  return { colours: seen.size, brightness: sum / (d.length / 4) };
}`;

test('the detailed world draws by day, at night and in snow', { skip }, async () => {
  const { page, problems } = await openAsGraphicsChip();
  const seen = await page.evaluate(async (look) => {
    const { World3D } = await import('/world/world3d.js'),
      { DetailedWorldRenderer } = await import('/world/world-renderer-detailed.js'),
      { baseEnv } = await import('/sim/signals.js');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:200px';
    document.body.append(canvas);
    const state = {
        devices: [],
        env: { ...baseEnv },
        outputs: {},
        player: { x: 48, y: 77 },
        speed: 1,
        areas: [],
        color: '#4f8cff',
        paused: true,
        skyMode: 'simulated',
        skyStartHour: 11,
      },
      world = new World3D(canvas, {
        getState: () => state,
        createRenderer: (c) => new DetailedWorldRenderer(c),
      }),
      measure = eval(look),
      shot = (env, hour) => {
        Object.assign(state, { env: { ...baseEnv, ...env }, skyStartHour: hour });
        world.render(1, 0.016);
        world.render(1, 0.016);
        return measure(canvas);
      };
    cancelAnimationFrame(world.frameId);
    const out = {
      detailed: world.renderer.detailed,
      day: shot({ light: 75, rain: 0, cloud: 20 }, 11),
      night: shot({ light: 4, rain: 0, cloud: 20 }, 23),
      snow: shot({ light: 60, rain: 30, cloud: 90, outdoorTemp: -4 }, 12),
    };
    // Turned off in Settings it goes back to the plainer look, and on again.
    world.renderer.setDetailed(false);
    out.plain = shot({ light: 75, rain: 0, cloud: 20 }, 11);
    world.renderer.setDetailed(true);
    out.again = shot({ light: 75, rain: 0, cloud: 20 }, 11);
    out.still = world.renderer.detailed;
    world.dispose();
    return out;
  }, look);
  assert.deepEqual(problems, []);
  assert.equal(seen.detailed, true);
  assert.equal(seen.still, true, 'no shader sent it back to the plainer look');
  for (const name of ['day', 'night', 'snow', 'plain', 'again'])
    assert.ok(seen[name].colours > 200, `${name}: ${seen[name].colours} colours`);
  assert.ok(seen.night.brightness < seen.day.brightness * 0.7, 'night is darker than day');
  assert.ok(seen.snow.brightness > seen.night.brightness, 'snow is lit');
});

test('each kind of place round a town draws, and moves', { skip }, async () => {
  const { page, problems } = await openAsGraphicsChip();
  const seen = await page.evaluate(async (look) => {
    const { World3D } = await import('/world/world3d.js'),
      { DetailedWorldRenderer } = await import('/world/world-renderer-detailed.js'),
      { baseEnv } = await import('/sim/signals.js');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:200px';
    document.body.append(canvas);
    const state = {
        devices: [],
        env: { ...baseEnv, light: 75, rain: 0, cloud: 20 },
        outputs: {},
        player: { x: 48, y: 77 },
        speed: 1,
        areas: [],
        color: '#4f8cff',
        paused: true,
        skyMode: 'simulated',
        skyStartHour: 11,
      },
      world = new World3D(canvas, {
        getState: () => state,
        createRenderer: (c) => new DetailedWorldRenderer(c),
      }),
      measure = eval(look),
      out = {};
    cancelAnimationFrame(world.frameId);
    // Lava and islands; a skyline, a river and a tram; snowy peaks.
    for (const city of ['legacy', 'fitzroy', 'shimla']) {
      if (city !== 'legacy') world.setRegion(city);
      world.setView('landscape');
      const { realm } = world.renderer;
      for (let i = 0; i < 90 && (i < 2 || !realm.ready); i++) world.render(1, 0.016);
      const moving = realm.pieces.filter((p) => p.motion),
        places = () => moving.map((p) => p.mesh.matrix.elements.join());
      const before = places(),
        picture = measure(canvas);
      realm.update({
        clock: 7.3,
        shadows: false,
        eye: [0, 9, 0],
        middle: [0, 9, -20],
        pixel: 0.001,
      });
      const after = places();
      out[city] = {
        ...picture,
        ready: realm.ready,
        name: world.realm?.name,
        moving: moving.length,
        moved: after.filter((m, i) => m !== before[i]).length,
      };
    }
    out.detailed = world.renderer.detailed;
    world.dispose();
    return out;
  }, look);
  assert.deepEqual(problems, []);
  assert.equal(seen.detailed, true);
  for (const city of ['legacy', 'fitzroy', 'shimla']) {
    const place = seen[city];
    assert.ok(place.ready, city + ' is finished');
    assert.ok(place.colours > 1000, `${city}: ${place.colours} colours`);
    assert.ok(place.moving > 10 && place.moved > place.moving * 0.9, JSON.stringify(place));
  }
  assert.equal(new Set([seen.legacy, seen.fitzroy, seen.shimla].map((v) => v.name)).size, 3);
});

test('the realistic Earth draws land, sea and a picked country', { skip }, async () => {
  const { page, problems } = await openAsGraphicsChip();
  const seen = await page.evaluate(async (look) => {
    const { Earth } = await import('/ui/earth.js'),
      { TravelGlobe } = await import('/ui/globe.js'),
      { countryCentre } = await import('/game/geography.js'),
      { features } = await (await fetch('/data/countries.json')).json();
    const canvas = document.createElement('canvas'),
      map = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:200px';
    document.body.append(canvas);
    let detailed = false;
    const globe = new TravelGlobe(
      canvas,
      map,
      features,
      [
        { id: 'kyoto', latitude: 35, longitude: 135.8 },
        { id: 'aswan', latitude: 24.1, longitude: 32.9 },
      ],
      { detailed: () => detailed, reduced: () => true },
    );
    cancelAnimationFrame(globe.frameId);
    const measure = eval(look);
    globe.yaw = 0.35;
    globe.render();
    const plain = { ...measure(canvas), look: canvas.dataset.look };
    globe.earth = new Earth(globe.gl, {
      ...globe.sphere,
      features,
      arcs: globe.arcPoints,
      places: globe.locations,
      selected: null,
      centre: countryCentre,
      size: [512, 256],
    });
    detailed = true;
    globe.render();
    const earth = { ...measure(canvas), look: canvas.dataset.look };
    globe.earth.select('EGY');
    globe.render();
    const picked = measure(canvas);
    detailed = false;
    globe.render();
    const again = { ...measure(canvas), look: canvas.dataset.look };
    globe.dispose();
    return { plain, earth, picked, again };
  }, look);
  assert.deepEqual(problems, []);
  assert.equal(seen.plain.look, 'plain');
  assert.equal(seen.earth.look, 'space');
  assert.ok(seen.earth.colours > 2000, `${seen.earth.colours} colours`);
  assert.notEqual(seen.picked.brightness, seen.earth.brightness, 'the picked country shows');
  assert.equal(seen.again.look, 'plain');
  assert.ok(Math.abs(seen.again.brightness - seen.plain.brightness) < 1, 'the plain globe returns');
});

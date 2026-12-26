// The connected world in headless Chromium: farms, community buildings, staff and sections (see
// game-harness.mjs). Run with `npm run test:browser`.
import { neighbourProfiles } from '../../public/people/neighbour-profiles.js';
import { civicLots } from '../../public/world/community-civic.js';
import { victorianFarms } from '../../public/world/farms.js';
import { missions, defaults, program } from '../../public/quests/missions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startGame,
  browser,
  openHome,
  settle,
  visitChat,
  modalOpen,
  enterDestination,
} from './game-harness.mjs';

startGame();

test('Victorian farms render and retain homestead and connected town navigation', async () => {
  const { page, errors } = await openHome({ reducedMotion: 'reduce' });
  for (const farm of victorianFarms) {
    await page.locator('#backToGlobe').click();
    await page.locator('#continentSelect').selectOption('Oceania');
    await page.locator('#countrySelect').selectOption('AUS');
    await page.locator(`[data-location="${farm.id}"]`).click();
    await enterDestination(page);
    await page.locator('.layout-switch [data-layout="world"]').click();
    await page.locator('[data-view="landscape"]').click();
    await settle(page);
    assert.equal(await page.locator('#graphicsMessage').isVisible(), false);
    await page.locator('[data-area="Garden path"]').click();
    assert.ok((await page.textContent('#location')).includes('Garden path'));
    // Whoever asked for the path's requests comes over to chat.
    if (await visitChat(page)) await page.locator('#closeModal').click();
    await page.locator('#exploreCommunity').click();
    await settle(page);
    const shop = page.locator('[data-community-building="shop"]');
    await shop.focus();
    await shop.click();
    assert.ok((await page.textContent('#location')).includes('Shop floor'));
  }
  assert.deepEqual(errors, []);
});

test('world overview keeps building names clear and restores staff labels inside buildings', async () => {
  const { page, errors } = await openHome({ reducedMotion: 'reduce' });
  await page.locator('#exploreCommunity').click();
  await settle(page);
  assert.equal(
    await page.locator('#roofToggle').getAttribute('aria-pressed'),
    'true',
    'Overview starts with complete building exteriors',
  );
  await page.locator('#roofToggle').click();
  assert.equal(await page.locator('#roofToggle').getAttribute('aria-pressed'), 'false');
  await page.locator('#roofToggle').click();
  assert.equal(await page.locator('.section-resident:visible').count(), 0);
  const school = page.locator('[data-community-building="school"]');
  await school.focus();
  await school.click();
  await page.locator('.layout-switch [data-layout="world"]').click();
  await settle(page);
  await page.waitForFunction(
    () =>
      getComputedStyle(document.getElementById('resident-civic:school')).visibility === 'visible',
  );
  assert.equal(await page.locator('[id="resident-civic:school"]').isVisible(), true);
  await page.locator('#roofToggle').click();
  assert.equal(await page.locator('#roofToggle').getAttribute('aria-pressed'), 'true');
  await page.locator('#roofToggle').click();
  assert.equal(await page.locator('#roofToggle').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(errors, []);
});

test('every new building label opens its project and the technician remains visible', async () => {
  const { page, errors } = await openHome();
  for (const [type, area] of Object.entries({
    shop: 'Shop floor',
    office: 'Business office',
    warehouse: 'Loading bay',
    factory: 'Factory floor',
    roads: 'Community roads',
    parking: 'Parking area',
    residence1: 'Willow house',
    residence2: 'Courtyard house',
    residence3: 'Garden cottage',
    residence4: 'Maple house',
    residence5: 'Cedar house',
    residence6: 'Birch house',
    hospital: 'Community hospital',
    school: 'Neighbourhood school',
    police: 'Police station',
    fire: 'Fire station',
    pool: 'Riverside swimming pool',
    gym: 'Riverside gym',
    dojo: 'Riverside judo dojo',
    park: 'Riverside fountain park',
    playground: 'Riverside children’s playground',
    playground2: 'Meadow children’s playground',
    basketball: 'Riverside basketball court',
  })) {
    await page.locator('#exploreCommunity').click();
    await settle(page);
    // Clicks use Playwright's default 30 s: the click itself is instant, but Playwright waits a
    // few rendered frames around it, and CI's software WebGL draws the community at 1-2 s a frame.
    await page.locator(`[data-community-building="${type}"]`).click();
    assert.match(await page.textContent('#location'), new RegExp(area));
    if (['pool', 'gym', 'dojo', 'park', 'playground', 'playground2', 'basketball'].includes(type)) {
      await page.locator('[data-install="led"]').click();
      assert.equal(await page.inputValue('#installArea'), area);
      await page.locator(type === 'basketball' ? '#confirmInstall' : '#closeModal').click();
    }
    assert.equal(await page.getAttribute('[data-tab].selected', 'data-tab'), 'inventory');
    assert.equal(await page.getAttribute('#adventureScreen', 'data-layout'), 'split');
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('#player')).visibility === 'visible',
      null,
      { timeout: 5000 },
    );
  }
  assert.deepEqual(errors, []);
  await page.close();
});
for (const language of ['cpp', 'python'])
  test(`new factory accepts installation, wiring and ${language} in the actual browser`, async () => {
    const { page, errors } = await openHome();
    await page.locator('#communityProgram').click();
    const q = missions.find((m) => m.communityType === 'factory');
    for (const id of q.ids) {
      await page.locator(`[data-install="${id}"]`).click();
      assert.equal(await page.inputValue('#installArea'), 'Factory floor');
      await page.locator('#confirmInstall').click();
      assert.equal(await page.locator(`[data-install="${id}"]`).isDisabled(), true);
    }
    await page.locator('[data-tab="wiring"]').click();
    await page.locator('#connectAll').click();
    await page.locator('#goCode').click();
    await page.locator('#languageSelect').selectOption(language);
    await page.locator('#codeInput').fill(program(q, language, defaults(q.ids, 'ESP32'), true));
    await page.locator('#runBtn').click();
    // CI renders the 3D world in software on two cores alongside the program's worker, several
    // times slower than a laptop, so this wait is generous; a failure shows what the page had.
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('#liveReadings .live-reading')].some(
            (row) =>
              row.textContent.includes('Conveyor motor driver') &&
              row.querySelector('.output-state')?.textContent === 'ON',
          ),
        null,
        { timeout: 90000 },
      )
      .catch(async (e) => {
        const seen = await page.evaluate(() => ({
          readings: document.getElementById('liveReadings')?.innerText,
          serial: document.getElementById('serialText')?.innerText,
        }));
        throw Error(e.message + '\n' + JSON.stringify(seen, null, 2));
      });
    await page.locator('#stopBtn').click();
    assert.deepEqual(errors, []);
    await page.close();
  });

test('new residential resident opens its own automation request from inside the home', async () => {
  const { page, errors } = await openHome();
  await page.locator('#exploreCommunity').click();
  await settle(page);
  await page.locator('[data-community-building="residence1"]').click();
  await page.waitForTimeout(1000);
  await page.keyboard.press('t');
  assert.equal(await modalOpen(page), true);
  assert.equal(await page.textContent('#modalTitle'), 'A chat with Avery');
  assert.match(await page.textContent('#modalBody'), /Neighbourhood Porch Lighting/);
  assert.deepEqual(errors, []);
  await page.locator('#closeModal').click();
  await page.close();
});

test('civic staff offer their own building projects and accept wired programs', async () => {
  const { page, errors } = await openHome();
  for (const b of civicLots) {
    await page.locator('#exploreCommunity').click();
    await settle(page);
    await page.locator(`[data-community-building="${b.type}"]`).click();
    await page.keyboard.press('t');
    assert.equal(await page.textContent('#modalTitle'), 'A chat with ' + b.resident);
    const q = missions.find((m) => m.communityType === b.type);
    assert.ok((await page.textContent('#modalBody')).includes(q.title));
    await page.locator('#closeModal').click();
    for (const id of q.ids) {
      await page.locator(`[data-install="${id}"]`).click();
      assert.equal(await page.inputValue('#installArea'), b.name);
      await page.locator('#confirmInstall').click();
    }
    await page.locator('[data-tab="wiring"]').click();
    await page.locator('#connectAll').click();
    await page.locator('#goCode').click();
    await page.locator('#languageSelect').selectOption('cpp');
    await page.locator('#codeInput').fill(program(q, 'cpp', defaults(q.ids, 'ESP32'), true));
    await page.locator('#runBtn').click();
    await page.waitForTimeout(500);
    await page.locator('#stopBtn').click();
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('formerly unlabeled Melbourne houses have accessible individual sections', async () => {
  const { page, errors } = await openHome();
  await page.locator('#backToGlobe').click();
  await page.locator('#continentSelect').selectOption('Oceania');
  await page.locator('#countrySelect').selectOption('AUS');
  await page.locator('[data-location="fitzroy"]').click();
  await enterDestination(page);
  for (const i of [1, 9, 18]) {
    await page.locator('#exploreCommunity').click();
    await settle(page);
    const button = page.locator(`[data-community-building="neighbour${i}"]`);
    await button.focus();
    await button.click();
    assert.ok((await page.textContent('#location')).includes(neighbourProfiles[i - 1].name));
    await page.locator('[data-install="led"]').click();
    assert.equal(await page.inputValue('#installArea'), neighbourProfiles[i - 1].name);
    await page.locator('#closeModal').click();
    await page.keyboard.press('t');
    assert.equal(
      await page.textContent('#modalTitle'),
      'A chat with ' + neighbourProfiles[i - 1].resident,
    );
    await page.locator('#closeModal').click();
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('school classrooms and police office, parking and jail open as separate sections', async () => {
  const { page, errors } = await openHome();
  for (const [parent, sections] of [
    ['school', ['schoolClassroom1', 'schoolClassroom2', 'schoolClassroom3']],
    ['police', ['policeOffice', 'policeParking', 'policeJail']],
  ]) {
    await page.locator('#exploreCommunity').click();
    await settle(page);
    await page.locator(`[data-community-building="${parent}"]`).click();
    for (const type of sections) {
      const target = page.locator(`[data-civic-section="${type}"]`);
      await target.focus();
      await target.click();
      const names = {
        schoolClassroom1: 'School classroom 1',
        schoolClassroom2: 'School classroom 2',
        schoolClassroom3: 'School classroom 3',
        policeOffice: 'Police office',
        policeParking: 'Police parking',
        policeJail: 'Police jail',
      };
      assert.ok((await page.textContent('#location')).includes(names[type]));
      await page.locator('[data-install="led"]').click();
      assert.equal(await page.inputValue('#installArea'), names[type]);
      await page.locator('#closeModal').click();
    }
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('the technician walks while a key is held, slides to a stop and can jump', async () => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const { page, errors } = await openHome({ reducedMotion });
    // Where they are on the mini map: their marker in the world moves with the camera too. Read a
    // few drawn frames later: on CI a frame can take over a second, and two readings with none
    // between them look like standing still.
    const place = () =>
        page.evaluate(async () => {
          for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
          const { left, top } = document.getElementById('miniPlayer').style;
          return [parseFloat(left), parseFloat(top)];
        }),
      apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
      stopped = async () => {
        let last,
          now = await place();
        for (let i = 0; i < 40 && (!last || apart(last, now) > 0); i++) {
          await page.waitForTimeout(300);
          [last, now] = [now, await place()];
        }
        assert.equal(apart(last, now), 0, 'comes to a stop');
        return now;
      };
    const start = await place();
    await page.locator('#worldCanvas').focus();
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(
      (from) => Math.abs(parseFloat(document.getElementById('miniPlayer').style.left) - from) > 2,
      start[0],
    );
    await page.keyboard.up('ArrowRight');
    const there = await stopped();
    assert.ok(apart(start, there) > 2, reducedMotion);
    // A jump goes straight up: from the keyboard and from its button.
    await page.keyboard.press('Space');
    await page.locator('#jump').click();
    const landed = await stopped();
    assert.ok(apart(there, landed) < 0.01, `${there} and ${landed}`);
    // A tap on an on-screen arrow is a step, even when it is over before the next frame.
    await page.locator('[data-move="left"]').click();
    await page.waitForFunction(
      ([from, right]) =>
        (parseFloat(document.getElementById('miniPlayer').style.left) - from) * right < -0.1,
      [there[0], Math.sign(there[0] - start[0])],
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('the technician walks out of the gate into the town, and the map follows', async () => {
  const { page, errors } = await openHome({ reducedMotion: 'reduce' });
  await page.locator('#worldCanvas').focus();
  assert.equal(await page.locator('#minimap.in-town').count(), 0, 'starts at home');
  // Down leads to the left of the gate, right to the right of it, and both together straight on. How
  // far each key takes them depends on how fast the machine draws, so watch where they are.
  const held = new Set(),
    until = Date.now() + 90_000;
  while (!(await page.locator('#minimap.in-town').count())) {
    assert.ok(Date.now() < until, 'the technician gets out of the gate');
    const aside = await page.evaluate(
        () => parseFloat(document.getElementById('miniPlayer').style.left) - 50,
      ),
      ways = { ArrowDown: aside > -1.5, ArrowRight: aside < 1.5 };
    for (const [key, wanted] of Object.entries(ways)) {
      if (wanted === held.has(key)) continue;
      await page.keyboard[wanted ? 'down' : 'up'](key);
      held[wanted ? 'add' : 'delete'](key);
    }
  }
  for (const key of held) await page.keyboard.up(key);
  const map = await page.evaluate(() => ({
    streets: document.querySelectorAll('#miniTown .mini-road').length,
    dot: document.getElementById('miniPlayer').style.left,
    followed: document.getElementById('followCamera').getAttribute('aria-pressed'),
  }));
  assert.ok(map.streets > 20);
  assert.equal(map.dot, '50%');
  assert.equal(map.followed, 'true');
  // An arrow leads back to the quest, whose place is marked on the map.
  assert.match(
    await page.getAttribute('#questWay', 'aria-label'),
    /^Quest: Garden path, \d+ m, .+\. Go straight there$/,
  );
  assert.ok(await page.locator('#questWay').isVisible());
  assert.ok(await page.locator('#miniQuest').isVisible());
  // The world has grown for the walk; the first click at the workbench counts, and gives it back
  // its room.
  assert.equal(await page.getAttribute('#splitHandle', 'aria-valuenow'), '80');
  await page.locator('[data-tab="wiring"]').click();
  assert.equal(await page.getAttribute('#splitHandle', 'aria-valuenow'), '60');
  assert.ok(await page.locator('[data-tab="wiring"].selected').isVisible());
  await page.locator('#questWay').click();
  await page.waitForFunction(
    () => document.getElementById('location').textContent.trim() === 'Garden path',
  );
  assert.deepEqual(errors, []);
  await page.close();
});

test('a sensor chosen in the world is seen close up, with its pins, and its wires follow', async () => {
  const { page, errors } = await openHome({ reducedMotion: 'reduce' });
  await page.locator('[data-tab="inventory"]').click();
  await page.locator('[data-install="led"]').click();
  await page.locator('#confirmInstall').click();
  const label = page.locator('#world-target-led');
  assert.match(await label.textContent(), /^Path lights Off$/);
  await label.focus();
  await page.keyboard.press('Enter');
  const card = page.locator('#deviceCard');
  await card.waitFor({ state: 'visible' });
  assert.equal(await page.textContent('#deviceCardName'), 'Path lights');
  // Nothing is connected yet: every wire is loose. The Wiring tab puts that right.
  assert.equal(await card.locator('li.loose').count(), 3);
  await page.locator('#deviceCardWiring').click();
  await page.locator('#connectAll').click();
  await page.waitForFunction(() => !document.querySelector('#deviceCard li.loose'));
  // The board has its own label, and a list that leads to each device.
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden' });
  const board = page.locator('#world-target-controller');
  await board.waitFor({ state: 'visible' });
  await board.focus();
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#deviceCardRaw'), /^1 of 1 wired correctly$/);
  await page.locator('[data-card-device="led"]').click();
  assert.equal(await page.textContent('#deviceCardName'), 'Path lights');
  await page.locator('#deviceCardClose').click();
  await card.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await page.close();
});

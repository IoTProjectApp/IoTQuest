// The town's outdoor work areas in the real game: the technician installs and programs one, its
// program goes on while they set up an area of their own, and both are there after a reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame, openHome, settle, modalOpen } from './game-harness.mjs';
import { missions, defaults, program } from '../../public/quests/missions.js';

startGame();
const lights = missions.find((m) => m.siteQuest && m.area === 'Footpath lights');

async function goTo(page, name) {
  await page.locator('#openPlaces').click();
  await page.locator(`[data-place="${name}"]`).click();
  await settle(page);
  assert.match(await page.textContent('#location'), new RegExp(name));
}
// How the work at a place is going, as Places lists it.
async function progressOf(page, name) {
  await page.locator('#openPlaces').click();
  const says = await page.locator(`[data-place="${name}"] em`).textContent();
  await page.locator('#closeModal').click();
  return says;
}
async function install(page, ids, code) {
  for (const id of ids) {
    await page.locator(`[data-install="${id}"]`).click();
    await page.locator('#confirmInstall').click();
  }
  await page.locator('[data-tab="wiring"]').click();
  await page.locator('#connectAll').click();
  await page.locator('#goCode').click();
  await page.locator('#codeInput').fill(code);
}

test('programs left at places in the town go on running, also after a reload', async () => {
  const { page, errors } = await openHome();
  await goTo(page, lights.area);
  assert.equal(await page.textContent('#missionTitle'), lights.title);
  await install(page, lights.ids, program(lights, 'cpp', defaults(lights.ids, 'ESP32'), true));
  await page.locator('#testMission').click();
  await page
    .getByText(lights.badge + ' badge is saved')
    .waitFor({ state: 'attached', timeout: 90000 });
  assert.equal(await progressOf(page, lights.area), 'Running');

  // On foot, out of the work area onto open ground, for one of their own.
  await page.locator('#world').focus();
  const offer = page.locator('#worldWork', { hasText: 'Set up devices here' });
  for (const way of ['s', 'a', 's', 'd', 'd', 'w', 'a', 's']) {
    // As long as it takes: a slow computer draws few frames, and they get less far in each second.
    await page.keyboard.down(way);
    await offer.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
    await page.keyboard.up(way);
    // Somebody may have come over for a chat.
    if (await modalOpen(page)) await page.locator('#closeModal').click();
    await settle(page);
    if (await offer.isVisible()) break;
  }
  await offer.click();
  await page.locator('#spotName').fill('Corner lamp');
  await page.locator('#confirmSpot').click();
  await settle(page);
  assert.match(await page.textContent('#location'), /Corner lamp/);
  const [led] = defaults(['led'], 'ESP32');
  await install(
    page,
    ['led'],
    `void setup() { pinMode(${led.pin}, OUTPUT); }\nvoid loop() { digitalWrite(${led.pin}, HIGH); }`,
  );
  await page.locator('#runBtn').click();
  await page.getByText('It goes on running here').waitFor({ state: 'attached', timeout: 60000 });
  assert.equal(await progressOf(page, lights.area), 'Running');

  await page.waitForTimeout(800);
  await page.reload();
  await page.locator('#resumeLegacy').click();
  await settle(page);
  assert.equal(await progressOf(page, lights.area), 'Running');
  assert.equal(await progressOf(page, 'Corner lamp'), 'Running');
  // Back there, it is running on the bench as well.
  await goTo(page, 'Corner lamp');
  await page.getByText('Program running on ESP32').waitFor({ state: 'attached', timeout: 60000 });
  assert.deepEqual(errors, []);
});

// The city's landmark as somewhere to work: the technician goes there from the world, and its
// quests are installed, wired, coded and tested there like any other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame, openHome, settle } from './game-harness.mjs';
import { missions, defaults, program } from '../../public/quests/missions.js';

startGame();
const [lights, gate] = missions.filter((m) => m.landmarkQuest);

test('the technician goes to the landmark and does its quests there', async () => {
  const { page, errors } = await openHome();
  await page.locator('#exploreCommunity').click();
  await settle(page);
  await page.locator('[data-community-building="landmark"]').click();
  assert.match(await page.textContent('#location'), new RegExp(lights.area));
  assert.equal(await page.textContent('#missionTitle'), lights.title);
  // Whoever looks after it stands near enough to talk to straight away.
  await page.keyboard.press('t');
  assert.equal(await page.textContent('#modalTitle'), 'A chat with ' + lights.resident);
  assert.match(await page.textContent('#modalBody'), new RegExp(lights.title));
  await page.locator('#closeModal').click();
  for (const id of lights.ids) {
    await page.locator(`[data-install="${id}"]`).click();
    assert.equal(await page.inputValue('#installArea'), lights.area);
    await page.locator('#confirmInstall').click();
  }
  await page.locator('[data-tab="wiring"]').click();
  await page.locator('#connectAll').click();
  await page.locator('#goCode').click();
  await page.locator('#languageSelect').selectOption('cpp');
  await page
    .locator('#codeInput')
    .fill(program(lights, 'cpp', defaults(lights.ids, 'ESP32'), true));
  await page.locator('#testMission').click();
  await page
    .getByText(lights.badge + ' badge is saved')
    .waitFor({ state: 'attached', timeout: 90000 });
  // With the first one done, going back starts the next.
  await page.locator('#exploreCommunity').click();
  await settle(page);
  await page.locator('[data-community-building="landmark"]').click();
  assert.equal(await page.textContent('#missionTitle'), gate.title);
  assert.deepEqual(errors, []);
});

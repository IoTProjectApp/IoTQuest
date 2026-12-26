import test from 'node:test';
import assert from 'node:assert/strict';
import { ARRIVED, inMetres, onMap, questWay } from '../public/ui/quest-way.js';
import { buildWorldModel, World3D } from '../public/world/world3d.js';
import { fromWorld, toWorld } from '../public/world/world-math.js';

test('the arrow points the way the quest lies in the picture, however it is turned', () => {
  // The camera looks north (−z) at a yaw of 0, and turns to look west (−x) at a quarter turn.
  const from = [10, 20];
  for (const [to, yaw, mirrored, turn, words] of [
    [[10, -20], 0, false, 0, 'ahead'],
    [[50, 20], 0, false, 90, 'to the right'],
    [[10, 60], 0, false, 180, 'behind you'],
    [[-30, 20], 0, false, 270, 'to the left'],
    [[40, -10], 0, false, 45, 'ahead to the right'],
    [[-30, 20], Math.PI / 2, false, 0, 'ahead'],
    // A home drawn the other way round has its east on the left.
    [[50, 20], 0, true, 270, 'to the left'],
  ]) {
    const way = questWay(from, to, yaw, mirrored);
    assert.equal(way.turn, turn, `${to} at ${yaw}`);
    assert.equal(way.words, words);
    assert.equal(way.here, false);
  }
  assert.equal(questWay(from, [10, 20 + ARRIVED - 0.1]).here, true);
});

test('walking the way the arrow points brings the technician to the quest', () => {
  // The same turn of the camera drives both: Up must be the way of an arrow that points up.
  for (const [mirrored, yaw] of [
    [false, 0.4],
    [false, 2.1],
    [true, 0.4],
    [true, -1.2],
  ]) {
    const gone = [];
    World3D.prototype.steer.call(
      { mirrored, yaw, body: { steer: (_, way) => gone.push(way) } },
      {},
      ['up'],
      0.1,
    );
    const [{ x, z }] = gone,
      { turn } = questWay([0, 0], [x * 40, z * 40], yaw, mirrored);
    assert.ok(Math.min(turn, 360 - turn) <= 1, `${turn}° at ${yaw}, mirrored ${mirrored}`);
  }
});

test('distances are said in steps, and a far quest is marked at the edge of the map', () => {
  assert.equal(inMetres(7.4), '7 m');
  assert.equal(inMetres(43.2), '45 m');
  assert.equal(inMetres(181), '180 m');
  assert.deepEqual(onMap(50, 30, 104, 72), { x: 50, y: 30, beyond: false });
  assert.deepEqual(onMap(300, -20, 104, 72), { x: 97, y: 7, beyond: true });
});

test('there is a way to every place a quest can be at', () => {
  const model = buildWorldModel('legacy');
  for (const [name, x, y] of model.community.areas) {
    const [wx, , wz] = toWorld({ x, y }),
      home = fromWorld(0, 5),
      [hx, , hz] = toWorld(home),
      way = questWay([hx, hz], [wx, wz]);
    assert.ok(way.metres < 400 && Number.isFinite(way.turn), name);
  }
});

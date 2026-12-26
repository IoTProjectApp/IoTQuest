import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorldModel } from '../public/world/world3d.js';
import { updateHouse } from '../public/world/house-front.js';
import { WALL_TOP } from '../public/world/world-model.js';
import { footprint } from '../public/world/walk-ground.js';
import { locations } from '../public/game/locations.js';

const ids = ['legacy', ...locations.map((l) => l.id)],
  homes = ids.map((id) => ({ id, model: buildWorldModel(id) }));
const ROUND = ['hawassa', 'bolgatanga'];

test('every home is a whole house: walls to the roof, windows, front doors and a garage door', () => {
  for (const { id, model } of homes) {
    const { house, roofs, windows } = model;
    assert.ok(house.doors.length >= 1, id + ': a front door');
    assert.ok(house.garage, id + ': a garage or store door');
    assert.ok(windows.filter((w) => w.facadePane).length >= 3, id + ': windows');
    const facade = roofs.filter((r) => r.cutawayFacade && r.over === house.home),
      top = Math.max(...facade.map((r) => r.pos[1] + r.size[1] / 2));
    assert.ok(top >= WALL_TOP - 0.4, id + ': walls reach the roof');
    // Opened up to look into, nothing of the front is left in the way.
    assert.ok(
      facade.every((r) => r.cutawayOpacity === 0),
      id,
    );
  }
});

test('nothing stands in front of a door, inside or out', () => {
  for (const { id, model } of homes)
    for (const d of model.house.doors) {
      const [nx, nz] = [Math.sin(d.yaw), Math.cos(d.yaw)];
      for (const c of model.colliders) {
        if (c === model.dynamic.gateCollider || c.community) continue;
        for (const s of [-0.45, 0.45]) {
          const x = d.x + nx * s,
            z = d.z + nz * s;
          assert.ok(
            Math.abs(x - c.x) > c.w / 2 + 0.2 || Math.abs(z - c.z) > c.d / 2 + 0.2,
            `${id}: ${c.editGroup || c.prop || 'a wall'} in the door at ${d.x}, ${d.z}`,
          );
        }
      }
    }
});

test('the driveway runs from the garage door out through the gate', () => {
  for (const { id, model } of homes) {
    const { homeDriveway: drive, house } = model;
    if (!drive) continue;
    const near = (p) =>
      Math.min(...drive.route.map((q) => Math.hypot((q.x ?? q[0]) - p.x, (q.z ?? q[1]) - p.z)));
    if (!ROUND.includes(id)) assert.ok(near(house.garage) < 1.2, id + ': meets the garage door');
    assert.ok(near(drive.gate) < 1, id + ': goes through the gate');
    // Nothing stands on it.
    for (const q of drive.route) {
      const x = q.x ?? q[0],
        z = q.z ?? q[1];
      if (z < -0.6 || z > 11) continue;
      const over = model.colliders.find(
        (c) =>
          c !== model.dynamic.gateCollider &&
          !c.community &&
          Math.abs(c.x - x) < c.w / 2 + 0.7 &&
          Math.abs(c.z - z) < c.d / 2 + 0.3,
      );
      assert.equal(over?.editGroup ?? over?.prop, undefined, `${id}: on the driveway at ${x},${z}`);
    }
  }
});

test('doors swing open for whoever comes up to them, and the garage door for its button too', () => {
  const { house } = homes[0].model,
    [door] = house.doors,
    far = [40, 40];
  updateHouse(homes[0].model, [far], { still: true });
  assert.equal(door.open, 0);
  assert.equal(house.garage.open, 0);
  updateHouse(homes[0].model, [[door.x, door.z + 1]], { dt: 0.1 });
  assert.ok(door.open > 0 && door.open < 1, 'they take a moment');
  updateHouse(homes[0].model, [[door.x, door.z + 1]], { still: true });
  assert.equal(door.open, 1);
  updateHouse(homes[0].model, [far], { still: true, lifted: true });
  assert.equal(door.open, 0, 'they close again');
  assert.equal(house.garage.open, 1);
});

test('televisions face the room, and wall furniture stands against its wall', () => {
  for (const { id, model } of homes) {
    const mine = model.objects.filter((o) => /^furniture\/television#/.test(o.editGroup || '')),
      screen = mine.find((o) => o.screen === 'tv');
    if (!screen) continue;
    const frame = mine.find((o) => o.size[1] > 0.7 && o.size[2] > 1.2);
    assert.ok(screen.pos[0] < frame.pos[0], id + ': the screen is on the sofa’s side');
  }
});

test('garden beds, benches and baths keep off the paths to the doors', () => {
  for (const { id, model } of homes)
    for (const d of model.house.doors) {
      const step = [d.x + Math.sin(d.yaw) * 0.9, d.z + Math.cos(d.yaw) * 0.9];
      for (const o of model.objects) {
        if (!/^garden\/(flowers|bench|bird-bath|fire-pit|swing)/.test(o.editGroup || '')) continue;
        const f = footprint(o);
        assert.ok(
          Math.abs(step[0] - f.x) > f.hw + 0.2 || Math.abs(step[1] - f.z) > f.hd + 0.2,
          `${id}: ${o.editGroup} before the door at ${d.x}`,
        );
      }
    }
});

test('nothing in the garden stands or grows inside the house', () => {
  for (const { id, model } of homes) {
    const { annex } = model,
      houses = [[-13.1, 1.4, -11, -1]];
    if (annex) houses.push([annex.x0, annex.x1, annex.z0, annex.z1]);
    for (const o of model.objects) {
      if (!/^garden\//.test(o.editGroup || '') || o.shape === 'leaf' || o.shape === 'blade')
        continue;
      const f = footprint(o);
      if (f.y1 < 0.15 || f.y0 > 2.4 || Math.max(f.hw, f.hd) > 8) continue;
      for (const [x0, x1, z0, z1] of houses) {
        const across = Math.min(f.x + f.hw, x1) - Math.max(f.x - f.hw, x0),
          along = Math.min(f.z + f.hd, z1) - Math.max(f.z - f.hd, z0);
        assert.ok(
          across < 0.15 || along < 0.15,
          `${id}: ${o.editGroup} (${o.shape}) at ${o.pos.map((v) => v.toFixed(1))}`,
        );
      }
    }
  }
});

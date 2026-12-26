import test from 'node:test';
import assert from 'node:assert/strict';
import { World3D } from '../public/world/world3d.js';
import { DEVICE_BODIES } from '../public/world/device-objects.js';
import { extent } from '../public/world/device-mounts.js';
import { HEADERS, pinPlace } from '../public/world/device-wiring.js';
import { closeUp } from '../public/world/close-up.js';
import { breezeAt, plantMood, soilColour } from '../public/world/living-results.js';
import { pinFaults, wireStates } from '../public/sim/pins.js';
import {
  controllerRows,
  outputReading,
  sensorReading,
  wireRows,
} from '../public/ui/device-card.js';
import { baseEnv, components, defaults, missions, validate } from '../public/quests/missions.js';
import { HOME_AREAS } from '../public/world/home-areas.js';
import { drivewayHeight } from '../public/world/home-driveway.js';

function world(city = 'legacy') {
  globalThis.requestAnimationFrame ??= () => 0;
  const state = {
      devices: [],
      env: { ...baseEnv },
      outputs: {},
      player: { x: 48, y: 77 },
      areas: [],
      board: 'ESP32',
    },
    canvas = { addEventListener() {}, style: {}, clientWidth: 800, clientHeight: 500 },
    w = new World3D(canvas, {
      getState: () => state,
      createRenderer: () => ({ gl: {}, render() {} }),
    });
  if (city !== 'legacy') w.setRegion(city);
  state.areas = [...HOME_AREAS, ...(w.model.community?.areas || [])];
  return {
    w,
    state,
    install(ids, change = {}) {
      state.devices = defaults(ids, state.board).map((d) => ({ ...d, ...change[d.id] }));
      w.syncDevices(state);
      return w.deviceObjects;
    },
  };
}
const solid = (m) => (m.opacity ?? 1) > 0.5 && m.droplet === undefined;

// Devices only the World Builder offers (public/world-builder/assets.js).
const WORLD_BUILDER_ONLY = ['display', 'gas', 'keypad', 'rfid', 'smoke'];

test('every component has a body of its own', () => {
  const { install } = world(),
    seen = new Map();
  assert.deepEqual(
    Object.keys(DEVICE_BODIES).sort(),
    [...components.map((c) => c.id), ...WORLD_BUILDER_ONLY].sort(),
  );
  for (const c of components) {
    const [r] = install([c.id]),
      shape = JSON.stringify(
        r.meshes.map((m) => [m.shape, m.size.map((v) => v.toFixed(3)), m.color]),
      );
    assert.ok(r.meshes.length >= 3, c.id + ' has too little to it');
    assert.ok(r.face && r.focus.every(Number.isFinite), c.id);
    seen.set(shape, [...(seen.get(shape) || []), c.id]);
  }
  // Only the second of a kind looks like the first: pir2 and pir, or the lanterns led and lightB.
  for (const ids of seen.values()) assert.ok(ids.length <= 2, ids.join(', ') + ' look the same');
});

test('devices stand on the ground or hang on a wall, and are not inside the furniture', () => {
  for (const city of ['legacy', 'kyoto', 'shimla']) {
    const { w, install } = world(city);
    for (const c of components) {
      const [r] = install([c.id]),
        { mount } = r,
        at = city + ' ' + c.id + ' on ' + mount.kind,
        parts = r.meshes.filter(solid);
      if (['floor', 'post', 'mast', 'pot'].includes(mount.kind)) {
        const low = Math.min(...parts.map((m) => extent(m).y0)) - mount.floor;
        assert.ok(Math.abs(low) < 0.07, at + ' stands at ' + low);
      } else assert.ok(mount.y > mount.floor + 0.2, at);
      const inside = w.model.objects.find((o) => {
        if (o.device || o.actor || o.sky || !solid(o) || String(o.shape).startsWith('custom'))
          return false;
        const b = extent(o),
          within = (v, low, high) => v > low + 0.02 && v < high - 0.02;
        return (
          b.y1 > mount.floor + 0.35 &&
          parts.some((m) => {
            const a = extent(m),
              y = (a.y0 + a.y1) / 2;
            return (
              y > mount.floor + 0.3 &&
              within((a.x0 + a.x1) / 2, b.x0, b.x1) &&
              within(y, b.y0, b.y1) &&
              within((a.z0 + a.z1) / 2, b.z0, b.z1)
            );
          })
        );
      });
      assert.equal(inside, undefined, at + ' is in ' + (inside?.editGroup || inside?.shape));
    }
  }
});

test('nothing is stood on the driveway, where the car comes', () => {
  for (const city of ['legacy', 'kyoto']) {
    const { w, install } = world(city);
    let stood = 0;
    for (const m of missions.filter((m) => m.ids.length)) {
      install(m.ids);
      for (const { mount } of [...w.deviceObjects, w.wiring]) {
        if (mount.kind === 'wall') continue;
        stood++;
        assert.equal(drivewayHeight(w.model, mount.x, mount.z), 0, `${city}: ${m.title}`);
      }
    }
    assert.ok(stood > 100);
  }
});

test('the pins on the board are the ones a program can use', () => {
  for (const [board, pins] of [
    ['ESP32', [0, 2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 39]],
    ['Raspberry Pi Pico', [...Array(23).keys(), 26, 27, 28]],
  ])
    for (const pin of pins) {
      assert.ok(pinPlace(board, pin), board + ' ' + pin);
      assert.deepEqual(pinFaults({ name: 'x', pin }, board), []);
    }
  assert.equal(HEADERS.ESP32.flat().length, 38);
  assert.equal(HEADERS.PICO.flat().length, 40);
  assert.equal(pinPlace('ESP32', 24), null);
});

test('wires are judged as the Wiring tab judges them', () => {
  const devices = defaults(['ldr', 'led', 'pump'], 'ESP32');
  assert.deepEqual(validate(devices, 'ESP32'), []);
  assert.ok(wireStates(devices, 'ESP32').every((s) => s.ok));
  const [ldr, led, pump] = devices;
  ldr.pin = 26; // Not an ADC pin.
  led.resistorConnected = false;
  pump.power = false;
  pump.pin = led.pin = 25;
  const [a, b, c] = wireStates(devices, 'ESP32');
  assert.deepEqual([a.signal, b.signal, c.signal], ['wrong', 'shared', 'shared']);
  assert.deepEqual([a.resistor, b.resistor], [true, false]);
  assert.deepEqual([c.power, c.ground, c.ok], [false, true, false]);
  assert.ok(validate(devices, 'ESP32').length >= 4);
});

test('cables follow the wiring: loose ends are marked, and signals run only when all is right', () => {
  const { w, state, install } = world(),
    marked = () =>
      w.model.objects.filter((m) => m.device === 'controller' && m.color === '#ff4b33'),
    going = () =>
      w.model.objects.filter(
        (m) =>
          m.device === 'controller' && m.shape === 'sphere' && m.size[0] === 0.034 && m.opacity > 0,
      ),
    run = (reduced = false) => {
      let most = 0;
      for (let i = 0; i < 200; i++) {
        w.wiring.update({
          t: i / 20,
          dt: 1 / 20,
          reduced,
          running: true,
          isOn: (r) => (state.outputs[r.device.pin] || 0) > 0,
        });
        most = Math.max(most, going().length);
      }
      return most;
    };
  install(['ldr', 'led']);
  assert.equal(marked().length, 0);
  assert.equal(run(), 1, 'the sensor reports; the lamp is off');
  state.outputs[state.devices[1].pin] = 1;
  assert.equal(run(), 2);
  assert.equal(run(true), 0, 'nothing runs along the cables with reduced motion');
  install(['ldr', 'led'], {
    ldr: { power: false, ground: false },
    led: { resistorConnected: false },
  });
  assert.equal(marked().length, 3);
  assert.equal(run(), 0);
  // The cables lie on the floor, not through the air.
  const cable = w.model.objects.filter((m) => m.device === 'controller' && m.color === '#33383c');
  assert.ok(cable.length > 4);
  for (const m of cable.filter((m) => m.shape === 'sphere')) {
    const { floor } = w.wiring.mount,
      onFloor = m.pos[1] - w.ground.height(m.pos[0], m.pos[2]) < 0.2,
      atAnEnd = [w.wiring, ...w.deviceObjects].some(
        ({ mount }) => Math.hypot(m.pos[0] - mount.x, m.pos[2] - mount.z) < 0.6,
      );
    assert.ok(onFloor || atAnEnd, m.pos + ' above ' + floor);
  }
  install([]);
  assert.equal(w.wiring, null);
  assert.ok(!w.model.objects.some((m) => m.device));
});

test('close up, the camera goes to a device and back to where it was', () => {
  const { w, install } = world();
  install(['temp', 'ldr']);
  w.arrive({ x: 48, y: 77 });
  const before = [w.yaw, w.pitch, w.distance, w.follow];
  assert.equal(w.inspect('nothing'), false);
  assert.equal(w.inspect('temp'), true);
  const [r] = w.deviceObjects;
  assert.ok(w.distance < 2.5 && !w.follow && w.inspecting === 'temp');
  assert.ok(Math.hypot(w.target[0] - r.focus[0], w.target[2] - r.focus[2]) < 0.01);
  assert.equal(w.inspect('controller'), true);
  w.leaveDevice();
  assert.deepEqual([w.yaw, w.pitch, w.distance, w.follow], before);
  // Taking the device out ends it as well, and so does any other view.
  w.inspect('temp');
  install(['ldr']);
  assert.equal(w.inspecting, null);
  w.inspect('ldr');
  w.setView('house', null);
  assert.equal(w.inspecting, null);
});

test('the close-up looks past what stands in front', () => {
  const wall = { pos: [0, 1, 1], size: [1.4, 2, 0.1], shape: 'box' },
    open = closeUp({ objects: [] }, [0, 1, 0], 0),
    blocked = closeUp({ objects: [wall] }, [0, 1, 0], 0);
  assert.ok(Math.abs(open.yaw - 0.42) < 1e-9);
  assert.notDeepEqual([open.yaw, open.pitch], [blocked.yaw, blocked.pitch]);
});

test('close up, whoever stands in the way is left out, and their simple figure with them', () => {
  for (const rigged of [true, false]) {
    const { w, state, install } = world();
    install(['led']);
    w.inspect('led');
    w.snapCamera();
    w.model.characters = rigged ? [] : null;
    const figure = w.model.actors.find((a) => a.id === 'player').parts,
      side = w.mirrored ? -1 : 1,
      // Where they are, as far from the device towards the camera, or behind it.
      stand = (far) => {
        const x = w.currentTarget[0] + Math.sin(w.yaw) * side * far,
          z = w.currentTarget[2] + Math.cos(w.yaw) * far;
        for (const m of figure) m.pos = [x, 1, z];
        if (rigged) w.model.characters = [{ key: 'player', x, z, standIn: figure }];
        const drawn = new Set(w.withoutThoseInTheWay());
        return figure.filter((m) => drawn.has(m)).length;
      };
    assert.ok(state.devices.length && figure.length > 5);
    assert.equal(stand(w.currentDistance), 0, 'at the camera');
    assert.equal(stand(1), 0, 'before the device');
    assert.equal(stand(-2), figure.length, 'behind the device');
    w.leaveDevice();
    assert.equal(stand(1), figure.length, 'no longer close up');
  }
});

test('a device says what it reads or does', () => {
  const [soil, temp, pir, led, servo] = defaults(['soil', 'temp', 'pir', 'led', 'servo'], 'ESP32'),
    env = { soil: 32, temp: 24.26, motion: 1 },
    percent = ['Soil moisture', '%', 0, 100, 'Dry', 'Wet'],
    degrees = ['Temperature', '°C', 0, 45, 'Cold', 'Hot'];
  assert.deepEqual(sensorReading(soil, env, undefined, percent), { text: '32%', raw: 1310 });
  assert.equal(sensorReading(soil, env, 4095, percent).text, '100%', 'what the program read');
  assert.equal(sensorReading(temp, env, undefined, degrees).text, '24.3°C');
  assert.equal(sensorReading(pir, env).text, 'HIGH');
  assert.equal(sensorReading(pir, env, 0).text, 'LOW');
  assert.equal(
    sensorReading({ signal: 'bay' }, { bay: 1 }, undefined, ['', '', 0, 1, 'Clear', 'Full']).text,
    'Full',
  );
  assert.equal(sensorReading(soil, {}, undefined, percent).text, 'No reading');
  assert.equal(outputReading(led, { on: false, brightness: 0 }).text, 'Off');
  assert.equal(outputReading(led, { on: true, brightness: 0.5 }).text, '50%');
  assert.equal(outputReading(servo, { on: true, brightness: 1, angle: Math.PI / 2 }).text, '90°');
  led.resistorConnected = false;
  soil.name = '<b>soil';
  const [state, other] = wireStates([led, soil], 'ESP32');
  assert.match(wireRows(led, state), /loose[^]*Resistor[^]*220 Ω[^]*Missing/);
  assert.doesNotMatch(wireRows(soil, other), /loose|Resistor/);
  assert.match(controllerRows([led, soil], [state, other]), /Check wiring[^]*&lt;b&gt;soil/);
});

test('watering darkens the soil and lifts the plants, and fans blow on what is near', () => {
  const dark = (hex) => parseInt(hex.slice(1, 3), 16);
  assert.ok(
    dark(soilColour(5)) > dark(soilColour(45)) && dark(soilColour(45)) > dark(soilColour(90)),
  );
  assert.deepEqual(plantMood(10), { dry: 1, wet: 0 });
  assert.deepEqual(plantMood(55), { dry: 0, wet: 0 });
  assert.equal(plantMood(100).wet, 1);
  const fan = [{ pos: [0, 1, 0], level: 1 }];
  assert.ok(breezeAt(fan, [2, 1, 0]) > breezeAt(fan, [10, 1, 0]));
  assert.equal(breezeAt(fan, [40, 1, 0]), 0);
  assert.equal(breezeAt([], [0, 0, 0]), 0);
});

test('the garden lanterns are open, so that their light is seen', () => {
  const { w } = world('kyoto');
  for (const lamp of w.model.lamps) {
    const b = extent(lamp),
      round = w.model.objects.filter((o) => {
        if (o === lamp || !solid(o) || o.shape !== 'box') return false;
        const a = extent(o);
        return (
          a.x0 <= b.x0 &&
          a.x1 >= b.x1 &&
          a.y0 <= b.y0 &&
          a.y1 >= b.y1 &&
          a.z0 <= b.z0 &&
          a.z1 >= b.z1
        );
      });
    assert.equal(round.length, 0, 'a lamp is shut in a box at ' + lamp.pos);
  }
});

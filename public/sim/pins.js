// Which pins a board has for what, and how each device's wires stand: read by the Wiring tab
// (validate in quests/missions.js) and by the cables in the 3D world (world/device-wiring.js).
const PINS = {
    ESP32: [
      0, 2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39,
    ],
    // The Pico's header has GP0–GP22 and GP26–GP28. GP23–GP25 are used on the board itself (power
    // supply control, USB sensing and the onboard LED).
    PICO: [...Array.from({ length: 23 }, (_, i) => i), 26, 27, 28],
  },
  ADC = { ESP32: [32, 33, 34, 35, 36, 39], PICO: [26, 27, 28] };
// What is wrong with the pin a device is on, as messages for the student (none: it is right).
export function pinFaults(d, board) {
  const esp = board === 'ESP32',
    faults = [];
  if (!PINS[esp ? 'ESP32' : 'PICO'].includes(d.pin))
    faults.push(
      'GPIO ' +
        d.pin +
        ' is unavailable on ' +
        board +
        (esp ? '.' : ': use a header pin, GP0–GP22 or GP26–GP28.'),
    );
  if (d.output && esp && d.pin >= 34) faults.push('GPIO ' + d.pin + ' is input-only on ESP32.');
  if (d.analog && !ADC[esp ? 'ESP32' : 'PICO'].includes(d.pin))
    faults.push(d.name + ' needs an ADC pin.');
  return faults;
}
// How each device's wires stand, in order: { power, ground, signal: 'ok' | 'shared' | 'wrong',
// resistor: null | true | false (needed and missing), ok }.
export function wireStates(devices, board) {
  const count = new Map();
  for (const d of devices) count.set(d.pin, (count.get(d.pin) || 0) + 1);
  return devices.map((d) => {
    const state = {
      power: !!d.power,
      ground: !!d.ground,
      signal: count.get(d.pin) > 1 ? 'shared' : pinFaults(d, board).length ? 'wrong' : 'ok',
      resistor: d.resistor ? !!d.resistorConnected : null,
    };
    state.ok = state.power && state.ground && state.signal === 'ok' && state.resistor !== false;
    return state;
  });
}

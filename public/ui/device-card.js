// What a device says about itself: its reading, on its name in the 3D world, and the card shown
// when the camera is close up to it, with what it is for and how its pins are wired.
import { esc } from '../game/html.js';
import { ADC_SCALE, ADC_SIGNALS } from '../sim/signals.js';

const known = (v) => v !== undefined && v !== null && v !== '';
// What a sensor reads just now, in words. meta: how its signal is shown ([name, unit, lowest,
// highest, word for lowest, word for highest]), if it has a scale. read: what the program last read
// from the pin, which a faulty sensor has wrong. Gives { text, raw }: raw is the number on the pin,
// where that is another one.
export function sensorReading(d, env, read, meta) {
  const adc = d.analog && ADC_SIGNALS.includes(d.signal),
    raw = known(read) ? Number(read) : adc ? Math.round(env[d.signal] * ADC_SCALE) : env[d.signal];
  if (!known(raw) || Number.isNaN(raw)) return { text: 'No reading' };
  if (!meta) return { text: Number(raw) ? 'HIGH' : 'LOW' };
  if (meta[3] === 1) return { text: Number(raw) ? meta[5] : meta[4] };
  return adc
    ? { text: Math.round(raw / ADC_SCALE) + meta[1], raw }
    : { text: Math.round(raw * 10) / 10 + (/^[a-z]/i.test(meta[1]) ? ' ' : '') + meta[1] };
}
// What an output is doing, from its deviceState.
export function outputReading(d, s) {
  if (d.id === 'servo') return { text: Math.round((s.angle * 180) / Math.PI) + '°', on: s.on };
  const level = Math.round(s.brightness * 100);
  return { text: !s.on ? 'Off' : level < 100 ? level + '%' : 'On', on: s.on };
}
const row = (wire, name, to, ok, says) =>
  `<li class="${ok ? '' : 'loose'}"><i class="wire-${wire}"></i><span>${esc(name)}</span><b>${esc(to)}</b><small>${esc(says)}</small></li>`;
// The wires of a device, from its wireState (sim/pins.js).
export function wireRows(d, state) {
  const kind = d.output ? 'output' : d.analog ? 'analog' : 'digital',
    joined = (ok) => (ok ? 'Connected' : 'Loose');
  return (
    row('power', 'Power', '3.3 V', state.power, joined(state.power)) +
    row('ground', 'Ground', 'GND', state.ground, joined(state.ground)) +
    row(
      kind,
      'Signal',
      'GPIO ' + d.pin,
      state.signal === 'ok',
      state.signal === 'ok' ? 'Connected' : state.signal === 'shared' ? 'Pin shared' : 'Wrong pin',
    ) +
    (state.resistor === null
      ? ''
      : row(
          'resistor',
          'Resistor',
          d.resistor,
          state.resistor,
          state.resistor ? 'Fitted' : 'Missing',
        ))
  );
}
// The controller's own list: which device is on which pin.
export const controllerRows = (devices, states) =>
  devices
    .map(
      (d, i) =>
        `<li class="${states[i].ok ? '' : 'loose'}"><i class="wire-${d.output ? 'output' : d.analog ? 'analog' : 'digital'}"></i><button type="button" data-card-device="${esc(d.id)}" id="card-device-${esc(d.id)}">${esc(d.name)}</button><b>GPIO ${esc(d.pin)}</b><small>${states[i].ok ? 'Connected' : 'Check wiring'}</small></li>`,
    )
    .join('');

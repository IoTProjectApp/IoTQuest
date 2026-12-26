// Installed devices: what each looks like (device-inputs.js, device-outputs.js), where it is fixed
// (device-mounts.js) and what holds it there.
import { Kit, PLASTIC, STEEL } from './device-kit.js';
import { MAST, mountDevices, POST } from './device-mounts.js';
import { INPUTS } from './device-inputs.js';
import { OUTPUTS } from './device-outputs.js';

export const DEVICE_BODIES = { ...INPUTS, ...OUTPUTS };
// A plain box with a lamp, for devices this file does not know (a teacher's own, say).
const PLAIN = {
  wants: 'post',
  build(kit) {
    kit.box(0, 0, 0.05, 0.22, 0.24, 0.09, '#e9e8e2', PLASTIC);
    kit.record.face = kit.ball(0.07, 0.08, 0.097, 0.012, '#59646a', { emission: 0 });
  },
};
export const bodyOf = (id) => DEVICE_BODIES[id] || PLAIN;
// The post or mast a device stands on, up to where it is fixed.
function stand(kit, tall) {
  kit.can(0, -tall + 0.012, -0.03, 0.1, 0.024, '#5e6c73', 'y', STEEL);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    kit.can(
      Math.sin(a) * 0.078,
      -tall + 0.028,
      -0.03 + Math.cos(a) * 0.078,
      0.01,
      0.01,
      '#9aa3a8',
      'y',
      STEEL,
    );
  }
}
const HOLD = {
  post(kit) {
    stand(kit, POST);
    kit.can(0, -POST / 2 + 0.07, -0.03, 0.024, POST + 0.14, '#7f8f97', 'y', STEEL);
    kit.can(0, 0.145, -0.03, 0.027, 0.012, '#2c3033', 'y', PLASTIC);
    kit.box(0, 0, -0.012, 0.07, 0.1, 0.03, '#5e6c73', STEEL);
  },
  mast(kit) {
    stand(kit, MAST);
    kit.can(0, -MAST / 2 - 0.01, 0, 0.024, MAST - 0.02, '#7f8f97', 'y', STEEL);
  },
  // With no bed in reach, the probe has a pot of its own.
  pot(kit) {
    kit.add('cylinder', [0, 0.13, 0], [0.34, 0.26, 0.34], '#b0623f', PLASTIC);
    kit.add('cylinder', [0, 0.262, 0], [0.38, 0.045, 0.38], '#a4573a', PLASTIC);
    kit.add('cylinder', [0, 0.28, 0], [0.31, 0.02, 0.31], '#4b3a28', { surface: 'soil' });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.9;
      kit.add(
        'leaf',
        [Math.sin(a) * 0.09, 0.38, Math.cos(a) * 0.09 - 0.03],
        [0.2, 0.2, 0.1],
        i % 2 ? '#658b4e' : '#769954',
        {
          rotation: [0, -a, 0.5],
        },
      );
    }
    kit.at = { ...kit.at, y: kit.at.y + 0.29 };
  },
};
// Builds one device at its mount: { kind, x, y, z, facing, floor } from mountDevices.
export function buildDevice(model, record, mount) {
  const kit = new Kit(model, record, mount);
  record.kit = kit;
  record.mount = mount;
  HOLD[mount.kind]?.(kit);
  bodyOf(record.device.id).build(kit, record.device);
  // The middle of the device itself, for its label, the camera and its wires.
  const focus = record.light || record.face;
  record.focus = {
    wall: [mount.x, mount.y, mount.z],
    post: [mount.x, mount.y, mount.z],
    mast: [mount.x, mount.y, mount.z],
  }[mount.kind] || [
    mount.x,
    mount.floor + Math.max(0.3, focus ? focus.pos[1] - mount.floor : 0.5),
    mount.z,
  ];
  return record;
}
// A device by itself on open ground, as the World Builder places one.
export function addDeviceDetails(model, record, floor) {
  const { wants } = bodyOf(record.device.id),
    kind = wants === 'wall' ? 'post' : wants === 'soil' ? 'pot' : wants,
    up = kind === 'post' ? POST : kind === 'mast' ? MAST : 0;
  record.parts ??= [];
  return buildDevice(model, record, {
    kind,
    x: record.x,
    y: floor + up,
    z: record.z,
    facing: 0,
    floor,
  });
}
export { mountDevices };

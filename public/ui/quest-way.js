// The way from the technician to the quest: how far it is, which way it lies in the picture, and
// where its mark goes on the small map.

// Near enough to a quest's place to be there, in metres.
export const ARRIVED = 5;
const WAYS = [
  'ahead',
  'ahead to the right',
  'to the right',
  'behind to the right',
  'behind you',
  'behind to the left',
  'to the left',
  'ahead to the left',
];

// from, to: [x, z] in metres. yaw: which way the camera is turned; mirrored: a home drawn the other
// way round. turn is how far the arrow is turned clockwise from straight up, in degrees.
export function questWay(from, to, yaw = 0, mirrored = false) {
  const dx = to[0] - from[0],
    dz = to[1] - from[1],
    metres = Math.hypot(dx, dz);
  if (metres < ARRIVED) return { here: true, metres, turn: 0, words: 'here' };
  const turned = mirrored ? -yaw : yaw,
    up = -(dx * Math.sin(turned) + dz * Math.cos(turned)),
    right = (dx * Math.cos(turned) - dz * Math.sin(turned)) * (mirrored ? -1 : 1),
    turn = (Math.round((Math.atan2(right, up) * 180) / Math.PI) + 360) % 360;
  return { here: false, metres, turn, words: WAYS[Math.round(turn / 45) % 8] };
}

// Distances as they are said: to the metre close by, then in steps that do not flicker on the way.
export const inMetres = (metres) =>
  metres < 20 ? Math.round(metres) + ' m' : Math.round(metres / 5) * 5 + ' m';

// A point of the small map kept on it: one off its edge is marked at the edge nearest to it.
export function onMap(x, y, width, height, margin = 7) {
  const at = [
    Math.min(width - margin, Math.max(margin, x)),
    Math.min(height - margin, Math.max(margin, y)),
  ];
  return { x: at[0], y: at[1], beyond: at[0] !== x || at[1] !== y };
}

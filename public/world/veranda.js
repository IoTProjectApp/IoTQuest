// A veranda along the front of the house: a sheet of roofing on slim posts, with lace or fretwork
// under its edge. Its posts stand clear of the two front doors and of the driveway.
import { WALL_TOP } from './world-model.js';

const FRONT = -1;
export const VERANDA_POSTS = [-12.95, -9.1, -7.4, -4.2, 1.25];

export function addVeranda(
  m,
  {
    depth,
    roof,
    post,
    from = -13.25,
    to = 1.55,
    slope = 0.12,
    posts = VERANDA_POSTS,
    lace = null,
    ground = 0,
  },
) {
  const y = WALL_TOP - 0.3,
    edge = FRONT + depth,
    low = y - (depth / 2) * Math.tan(slope),
    middle = (from + to) / 2,
    width = to - from;
  m.roof('box', [middle, y, FRONT + depth / 2], [width, 0.08, depth + 0.2], roof, [slope, 0, 0]);
  m.facade('box', [middle, low - 0.1, edge], [width - 0.2, 0.1, 0.08], post);
  for (const x of posts)
    m.facade('cylinder', [x, (low + ground) / 2, edge], [0.13, low - ground - 0.1, 0.13], post);
  if (lace)
    for (let x = from + 0.2; x <= to - 0.1; x += 0.3)
      m.facade('box', [x, low - 0.24, edge], [0.05, 0.2, 0.05], lace);
}

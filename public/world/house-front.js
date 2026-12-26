// The outside of the home. Its walls are built low so the rooms can be looked into; this closes them
// up to the roof, with windows, front doors and a garage door in the openings the rooms already have.
// While the house is open (looked into, or walked into) all of it goes, with the roofs, and the low
// walls are left (see open-roofs.js and World3D.render, which set each part's opacity).
//
// It reads the walls as they stand after the Map Editor's changes (model.shell, house-shell.js), so
// a doorway moved there has its door moved with it. model.front, set by each city's style, says how
// it is finished:
//   wall: what the walls are made of (a surface of world-materials.js; plaster unless given)
//   door, frame, garage: colours; step: the doorstep's colour, or null for none
//   boards | courses: colour of weatherboards | heavy timber courses; timber: posts and beams
//   shutters, lattice, bars, aprons, flowers: what goes with the windows
//   arch: arches over the doors; studs: on the doors; gate: the courtyard's own door
//   band, stripes, plinth, diamonds: painted on the front; bare: walls left without windows
import { LINES } from './house-shell.js';

const TALL = 2.65, // From the foot of the walls to the roof,
  HEAD = 2.2, // to the top of the doors and windows,
  SILL = 0.85, // and to the window sills.
  THICK = 0.24,
  GARAGE_HEAD = 2.4,
  // Openings wider than this are for a car.
  CAR = 2.3,
  SWING = 1.42;
const OUT = { back: -1, left: -1, right: 1, 'front-left': 1, 'front-centre': 1, 'front-right': 1 };
// The walls onto the court are outside walls too, where the middle of the house is open to the sky.
const COURT_OUT = { 'divider-left': 1, 'divider-right': -1 };

// The outside walls as they stand: { id, axis, at, from, to, openings, out, part, low, foot }.
function outsideWalls(model) {
  const drawn = new Set(model.objects),
    out = model.annex ? { ...OUT, ...COURT_OUT } : OUT,
    list = [];
  for (const wall of model.shell?.walls || []) {
    if (!out[wall.id] || !wall.parts.length || !wall.parts.every((p) => drawn.has(p))) continue;
    const spec = wall.built || {
      at: LINES[wall.line][1],
      from: LINES[wall.fromLine][1],
      to: LINES[wall.toLine][1],
      openings: wall.openings,
    };
    list.push({
      id: wall.id,
      axis: LINES[wall.line][0] === 'z' ? 'x' : 'z',
      out: out[wall.id],
      court: wall.id in COURT_OUT,
      parts: wall.parts,
      ...spec,
    });
  }
  for (const wall of model.extraWalls || []) if (!wall.inside) list.push(wall);
  return list.map((wall) => {
    const [part] = wall.parts,
      half = part.size[1] / 2;
    return { ...wall, part, foot: part.pos[1] - half, low: part.pos[1] + half };
  });
}

// A place on the outside of a wall to build from: u metres along it (to the right, seen from
// outside), y up, and off metres out from its middle.
function frameAt(x, z, yaw) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return {
    x,
    z,
    yaw,
    at: (u, y, off = 0) => [x + c * u + s * off, y, z - s * u + c * off],
  };
}
const yawOf = (wall) =>
  wall.axis === 'x' ? (wall.out > 0 ? 0 : Math.PI) : (wall.out * Math.PI) / 2;
const pointOn = (wall, along) => (wall.axis === 'x' ? [along, wall.at] : [wall.at, along]);

export function closeHouse(model) {
  const home = model.community?.sim.map.buildings.find((b) => b.type === 'home'),
    front = { door: '#8a5a3c', frame: '#f4efe2', step: '#c9c3b4', ...model.front },
    { facade } = model;
  model.tag?.();
  const house = (model.house = { doors: [], garage: null, home });
  const walls = outsideWalls(model),
    material = front.wall || 'plaster';
  // One kind of wall all over, inside and out, however long or low each piece of it is.
  for (const wall of [...(model.shell?.walls || []), ...(model.extraWalls || [])])
    for (const p of wall.parts) p.surface = OUT[wall.id] || wall.out ? material : 'plaster';
  const put = (f, u, y, off, w, h, d, color, extra = {}) =>
    facade('box', f.at(u, y, off), [w, h, d], color, {
      ...extra,
      rotation: [extra.lean || 0, f.yaw, extra.turn || 0],
    });

  for (const wall of walls) {
    const { part, foot, low } = wall,
      top = foot + TALL,
      yaw = yawOf(wall),
      looks = {
        surface: material,
        roughness: part.roughness,
        rounded: false,
      },
      along = wall.axis === 'x',
      // The outer corners are filled.
      end = (v, side) => v + (wall.axis === 'x' && !wall.court ? side * THICK * 0.5 : 0);
    const solids = [];
    const solid = (a, b, y0, y1) => {
      if (b - a < 0.02 || y1 - y0 < 0.02) return;
      solids.push([a, b, y0, y1]);
      const [x, z] = pointOn(wall, (a + b) / 2);
      facade(
        'box',
        [x, (y0 + y1) / 2, z],
        along ? [b - a, y1 - y0, THICK] : [THICK, y1 - y0, b - a],
        part.color,
        looks,
      );
    };
    const openings = [...wall.openings].sort((a, b) => a.at - b.at);
    let start = end(wall.from, -1);
    const stretches = [];
    for (const o of openings) {
      stretches.push([start, o.at - o.width / 2]);
      const head = foot + (o.width > CAR ? GARAGE_HEAD : HEAD);
      solid(o.at - o.width / 2, o.at + o.width / 2, head, top);
      start = o.at + o.width / 2;
    }
    stretches.push([start, end(wall.to, 1)]);
    // Windows wherever a stretch of wall has the room: at the back, where the rooms' own ones are.
    const bare = front.bare?.includes(wall.id) || (wall.id === 'right' && model.annex),
      sill = Math.max(foot + SILL, low + 0.08),
      head = foot + HEAD,
      applied = low > foot + 1.35;
    for (const [a, b] of stretches) {
      const long = b - a,
        spots = [];
      if (bare || wall.id === 'annex-back') spots.length = 0;
      else if (wall.id === 'back')
        for (const pane of model.windows) {
          if (!/^house\/window#/.test(pane.editGroup || '') || pane.pos[2] > -10) continue;
          if (model.annex && Math.abs(pane.pos[0] + 5.8) < 2.4) continue;
          spots.push([pane.pos[0], 1.3]);
        }
      else if (long > 5.5) spots.push([a + long * 0.25, 1.3], [a + long * 0.75, 1.3]);
      else if (long > 1.3) spots.push([(a + b) / 2, Math.min(1.3, long - 0.62)]);
      let from = a;
      if (applied) {
        solid(a, b, foot, top);
        for (const [at, w] of spots) pane(wall, yaw, at, w, foot + 1.1, head, true, long);
        continue;
      }
      for (const [at, w] of spots) {
        solid(from, at - w / 2, foot, top);
        solid(at - w / 2, at + w / 2, foot, sill);
        solid(at - w / 2, at + w / 2, head, top);
        from = at + w / 2;
        pane(wall, yaw, at, w, sill, head, false, long / spots.length);
      }
      solid(from, b, foot, top);
    }
    finish(wall, yaw, solids, foot, top);
    for (const o of openings) {
      const [x, z] = pointOn(wall, o.at),
        garage = o.width > CAR;
      door({
        x,
        z,
        yaw,
        width: o.width,
        foot,
        head: foot + (garage ? GARAGE_HEAD : HEAD),
        garage,
        open: o.open || wall.court,
        gate: model.annex && wall.id === 'front-centre',
      });
    }
  }
  for (const d of model.homeDoors || []) door({ foot: 0.1, ...d });

  // --- Windows -------------------------------------------------------------------------------------
  function pane(wall, yaw, along, w, y0, y1, applied, room) {
    const [x, z] = pointOn(wall, along),
      f = frameAt(x, z, yaw),
      y = (y0 + y1) / 2,
      h = y1 - y0,
      off = applied ? THICK / 2 + 0.03 : 0,
      deep = applied ? 0.09 : THICK + 0.07,
      frame = front.frame;
    if (applied) put(f, 0, y, off - 0.01, w, h, 0.03, '#2c363b');
    const glass = put(f, 0, y, off + 0.02, w - 0.06, h - 0.06, 0.03, '#8abec5');
    glass.facadePane = true;
    model.windows.push(glass);
    for (const side of [-1, 1]) {
      put(f, side * (w / 2), y, off, 0.08, h + 0.08, deep, frame);
      put(f, 0, y + side * (h / 2), off, w + 0.08, 0.08, deep, frame);
    }
    put(f, 0, y0 - 0.06, off + 0.05, w + 0.24, 0.06, deep + 0.08, frame);
    if (front.lattice || front.bars) {
      const color = front.lattice || front.bars,
        thick = front.lattice ? 0.035 : 0.022,
        face = off + deep / 2 + 0.01;
      for (let u = -w / 2 + 0.18; u < w / 2 - 0.08; u += 0.18)
        put(f, u, y, face, thick, h, thick, color);
      for (const at of [0.25, 0.75]) put(f, 0, y0 + h * at, face, w, thick, thick, color);
    } else {
      put(f, 0, y, off + 0.03, 0.05, h, 0.06, frame);
      put(f, 0, y + h * 0.18, off + 0.03, w, 0.045, 0.06, frame);
    }
    const face = THICK / 2;
    if (front.shutters && room > w + 1)
      for (const side of [-1, 1]) {
        const u = side * (w / 2 + 0.27);
        put(f, u, y, face + 0.05, 0.42, h + 0.04, 0.05, front.shutters);
        for (let i = 0; i < 5; i++)
          put(f, u, y0 + h * (0.14 + i * 0.18), face + 0.08, 0.32, 0.05, 0.02, front.shutters, {
            lean: 0.5,
          });
      }
    if (front.aprons && y0 - wall.foot > 0.5)
      put(
        f,
        0,
        (wall.foot + y0) / 2 - 0.02,
        face + 0.01,
        w + 0.1,
        y0 - wall.foot - 0.3,
        0.02,
        front.aprons[Math.abs(Math.round(along)) % front.aprons.length],
      );
    if (front.flowers && !applied) {
      put(f, 0, y0 - 0.02, face + 0.2, w - 0.1, 0.18, 0.22, '#a8603f');
      for (let u = -w / 2 + 0.2; u < w / 2 - 0.1; u += 0.22)
        facade(
          'foliage',
          f.at(u, y0 + 0.13, face + 0.2),
          [0.26, 0.24, 0.24],
          Math.round(u * 10) % 2 ? '#c8503f' : '#5f8a4a',
        );
    }
  }

  // --- What the walls are finished with ------------------------------------------------------------
  function finish(wall, yaw, solids, foot, top) {
    const f = frameAt(...pointOn(wall, 0), yaw),
      // Along the wall to u, which runs to the right as seen from outside.
      sign = wall.axis === 'x' ? wall.out : -wall.out,
      strip = (a, b, y, h, off, d, color, extra) =>
        put(f, (sign * (a + b)) / 2, y, off, b - a, h, d, color, extra),
      face = THICK / 2,
      ahead = /^front/.test(wall.id);
    const rows = (color, step, h, d) => {
      for (let y = foot + step; y < top - 0.04; y += step)
        for (const [a, b, y0, y1] of solids)
          if (y - h / 2 > y0 - 0.01 && y + h / 2 < y1 + 0.01) strip(a, b, y, h, face, d, color);
    };
    if (wall.id === 'back') return;
    if (front.boards) rows(front.boards, 0.21, 0.03, 0.05);
    if (front.courses) rows(front.courses, 0.44, 0.13, 0.1);
    if (front.timber) {
      strip(wall.from - 0.1, wall.to + 0.1, top - 0.07, 0.14, face, 0.12, front.timber);
      for (const [a, b, y0, y1] of solids) {
        if (y0 > foot + 0.01) continue;
        if (y1 > foot + 1.2)
          for (const at of [a + 0.07, b - 0.07])
            strip(at - 0.07, at + 0.07, (y0 + y1) / 2, y1 - y0, face, 0.1, front.timber);
        strip(a, b, foot + 0.09, 0.18, face, 0.1, front.timber);
      }
    }
    if (front.plinth)
      for (const [a, b, y0] of solids)
        if (y0 < foot + 0.01) strip(a, b, foot + 0.36, 0.72, face, 0.09, front.plinth);
    if (!ahead) return;
    if (front.band) strip(wall.from, wall.to, foot + 2.44, 0.26, face, 0.05, front.band);
    if (front.stripes)
      for (const y of [2.32, 2.43, 2.54])
        strip(wall.from, wall.to, foot + y, 0.05, face, 0.06, front.stripes);
    if (front.diamonds)
      for (const [a, b, y0, y1] of solids) {
        if (y0 > foot + 0.01) continue;
        const y = Math.min(0.62, (y1 - foot) * 0.6) + foot;
        strip(a, b, y, 0.42, face, 0.02, front.diamonds[0]);
        const count = Math.floor((b - a) / 0.42);
        for (let i = 0; i < count; i++) {
          const at = a + ((i + 0.5) * (b - a)) / count;
          strip(at - 0.12, at + 0.12, y, 0.24, face + 0.015, 0.02, front.diamonds[1], {
            turn: Math.PI / 4,
          });
        }
      }
  }

  // --- Doors ---------------------------------------------------------------------------------------
  function door({ x, z, yaw, width, foot, head, garage = false, open = false, gate = false }) {
    const f = frameAt(x, z, yaw),
      floor = foot + 0.13,
      high = head - floor,
      deep = THICK + 0.08;
    for (const side of [-1, 1])
      put(f, side * (width / 2), (floor + head) / 2, 0, 0.1, high, deep, front.frame);
    put(f, 0, head, 0, width + 0.22, 0.11, deep, front.frame);
    if (front.arch && !garage) {
      // An arch standing a little out from the wall, on slim piers.
      const r = width / 2 + 0.16,
        spring = head + 0.36 - r;
      for (const side of [-1, 1])
        put(f, side * r, (floor + spring) / 2, THICK / 2, 0.2, spring - floor, 0.1, front.arch);
      for (let i = 0; i < 9; i++) {
        const a = ((i + 0.5) / 9) * Math.PI,
          long = (Math.PI * r) / 9 + 0.05,
          place = f.at(Math.cos(a) * r, spring + Math.sin(a) * r, THICK / 2),
          // Along x or along z, whichever way the wall runs.
          across = Math.abs(Math.cos(yaw)) > 0.5;
        facade('box', place, across ? [0.2, long, 0.1] : [0.1, long, 0.2], front.arch, {
          rotation: across ? [0, 0, Math.cos(yaw) * a] : [Math.sin(yaw) * a, 0, 0],
        });
      }
    }
    if (garage) {
      // Four panels that run up and back under the ceiling.
      const count = 4,
        h = high / count,
        color = front.garage || '#c3c8bf',
        panels = [];
      for (let i = 0; i < count; i++) {
        const parts = [
          facade('box', [0, 0, 0], [width - 0.12, h - 0.015, 0.05], color, { rounded: false }),
          facade('box', [0, 0, 0], [width - 0.5, h - 0.2, 0.065], color, { rounded: false }),
        ];
        panels.push({ parts, rest: (i + 0.5) * h });
      }
      if (model.dynamic.garageDoor) model.dynamic.garageDoor.color = color;
      house.garage = { ...f, foot: floor, high, panels, lift: null };
      return moveGarage(house.garage, 0);
    }
    if (front.step && !model.homeDoors) {
      const [sx, , sz] = f.at(0, 0, 0.46);
      model.box(sx, foot, sz, width + 0.5, 0.2, 0.62, front.step, { rotation: [0, yaw, 0] });
    }
    if (open) return;
    const color = (gate && front.gate) || front.door,
      leaf = width / 2 - 0.06,
      leaves = [];
    for (const side of [-1, 1]) {
      const parts = [],
        // off: out from the door's own middle; from: from its hinges.
        add = (from, y, off, w, h, d, c, extra) =>
          parts.push({
            mesh: facade('box', [0, 0, 0], [w, h, d], c, extra),
            from,
            y,
            off,
          });
      add(leaf / 2, floor + high / 2 - 0.03, 0, leaf - 0.01, high - 0.08, 0.055, color, {
        surface: 'timber',
        rounded: false,
      });
      for (const [at, h] of [
        [0.27, 0.36],
        [0.7, 0.42],
      ])
        for (const face of [-1, 1])
          add(
            leaf / 2,
            floor + high * at,
            face * 0.034,
            leaf - 0.22,
            high * h,
            0.02,
            shade(color, 1.12),
            { surface: 'timber', rounded: false },
          );
      add(leaf - 0.1, floor + high * 0.48, 0.07, 0.035, 0.2, 0.05, '#c9b071', { roughness: 0.3 });
      if (front.studs)
        for (const u of [0.14, leaf - 0.2])
          for (const at of [0.12, 0.35, 0.58, 0.9])
            parts.push({
              mesh: facade('sphere', [0, 0, 0], [0.07, 0.07, 0.07], front.studs),
              from: u,
              y: floor + high * at,
              off: 0.05,
            });
      leaves.push({ side, parts });
    }
    const entry = { ...f, width, leaves, open: 0, shown: -1 };
    house.doors.push(entry);
    swing(entry);
  }

  // Everything over the home goes with its roofs, and is shut and opened with them. It is told by
  // the house itself, not by the garden round it.
  if (home) {
    for (const r of model.roofs) if (!r.community && !r.neighbour) r.over = home;
    const { annex } = model;
    home.view = {
      x: annex ? (-13.1 + annex.x1) / 2 : -5.85,
      z: -6,
      w: annex ? annex.x1 + 13.1 : 14.5,
      d: 10,
      height: 5,
    };
  }
  // The gable ends match the side walls, whatever colour those were given.
  const side = walls.find((w) => w.id === 'left')?.part;
  if (side)
    for (const r of model.roofs)
      if (r.gableEnd) Object.assign(r, { color: side.color, surface: material });
  return model;
}
function shade(hex, by) {
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

// Stands a pair of leaves as far open as they are, swung into the house.
function swing(door) {
  if (door.shown === door.open) return;
  door.shown = door.open;
  const eased = door.open ** 2 * (3 - 2 * door.open),
    a = eased * SWING,
    [c, s] = [Math.cos(a), Math.sin(a)],
    [tc, ts] = [Math.cos(door.yaw), Math.sin(door.yaw)];
  for (const { side, parts } of door.leaves) {
    // From the hinges to the middle, and out from the face, as it turns.
    const t = [-side * tc, side * ts],
      n = [ts, tc],
      dir = [t[0] * c - n[0] * s, t[1] * c - n[1] * s],
      face = [n[0] * c + t[0] * s, n[1] * c + t[1] * s],
      u = side * (door.width / 2 - 0.05),
      hinge = [door.x + tc * u, door.z - ts * u],
      yaw = Math.atan2(-dir[1], dir[0]);
    for (const { mesh, from, y, off } of parts) {
      mesh.pos = [
        hinge[0] + dir[0] * from + face[0] * off,
        y,
        hinge[1] + dir[1] * from + face[1] * off,
      ];
      mesh.rotation = [0, yaw, 0];
    }
  }
}
function moveGarage(garage, lift) {
  if (garage.lift === lift) return;
  garage.lift = lift;
  const { high, foot, yaw } = garage;
  for (const { parts, rest } of garage.panels) {
    const up = rest + lift * high * 0.99,
      over = up - high;
    parts.forEach((mesh, i) => {
      if (over <= 0) {
        mesh.pos = garage.at(0, foot + up, 0.03);
        mesh.rotation = [0, yaw, 0];
      } else {
        mesh.pos = garage.at(0, foot + high + 0.04 - i * 0.004, -over);
        mesh.rotation = [Math.PI / 2, yaw, 0];
      }
    });
  }
}
// Opens the doors as someone comes up to them, and shuts them behind. people: where they stand,
// [x, z] in metres; lifted: whether the garage door has been told to open.
export function updateHouse(model, people, { lifted = false, dt = 0, still = false } = {}) {
  const { house } = model;
  if (!house) return;
  const by = (d, reach) => people.some(([x, z]) => Math.hypot(x - d.x, z - d.z) < reach),
    ease = (value, wanted, pace) =>
      still ? +wanted : Math.min(1, Math.max(0, value + (wanted ? pace : -pace) * dt));
  for (const door of house.doors) {
    door.open = ease(door.open, by(door, 1.7), 2.6);
    swing(door);
  }
  if (house.garage) {
    house.garage.open = ease(house.garage.open || 0, lifted || by(house.garage, 2.2), 1.1);
    moveGarage(house.garage, house.garage.open);
  }
}

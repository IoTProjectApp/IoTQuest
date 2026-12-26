// The World Builder's assets that are built to order rather than copied from the game's world:
// buildings of any size, style and number of storeys, building parts, road furniture and rocks.
// Free of the DOM.
import {
  awning,
  chimney,
  doorIn,
  extruded,
  fence,
  flatRoof,
  onWall,
  pitchedRoof,
  railing,
  shade,
  wall,
  windowIn,
  windowsAlong,
} from './building-kit.js';
import { buildTree } from '../world/vegetation.js';

const HALF = Math.PI / 2;
// The side of a ramp, its foot at +x, and the face of a stop sign.
const SLOPE = extruded(
    [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
    ],
    1,
  ),
  OCTAGON = extruded(
    Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) * Math.PI) / 4;
      return [Math.cos(a) / 1.8478, Math.sin(a) / 1.8478];
    }),
    1,
  );
const clamp = (v, min, max) => Math.max(min, Math.min(max, Number(v) || min));
// What walls of each style are faced with, and their doors.
const FACED = {
  contemporary: { surface: 'plaster', door: '#3c4a50' },
  traditional: { surface: 'brick', door: '#39594c' },
  kyoto: { surface: 'plaster', door: '#5d4632' },
  mediterranean: { surface: 'plaster', door: '#3f6f86' },
  nordic: { surface: 'timber', door: '#f0ece1' },
};
const SURFACES = {
  plaster: 'plaster',
  brick: 'brick',
  timber: 'timber',
  concrete: 'stone',
  steel: 'steel',
  glass: 'glass',
  tile: 'tile',
  terracotta: 'roof',
  stone: 'stone',
};

// ---- Whole buildings -------------------------------------------------------------------------------
const FRONTS = {
  shop: { entrance: 'shop', awning: '#b8483a', sign: '#2e4752' },
  office: { entrance: 'glass', band: true },
  school: { entrance: 'porch', sign: '#39594c' },
  apartment: { entrance: 'glass', balconies: true },
  warehouse: { entrance: 'roller', ribbed: true },
  factory: { entrance: 'roller', ribbed: true, stacks: true },
  garage: { entrance: 'roller' },
  barn: { entrance: 'barn', silo: true },
  shed: { entrance: 'door' },
  house: { entrance: 'porch', chimney: true },
  footprint: { entrance: 'porch' },
};
function building(kind, { size: [w, , d], props, style, tint, add, block, maxStory, faced }) {
  if (kind === 'greenhouse') return greenhouse({ w, d, props, style, tint, add, block, maxStory });
  const about = FRONTS[kind] || FRONTS.house,
    storeys = Math.round(clamp(props.stories, 1, 6)),
    sh = clamp(props.storyHeight || 2.8, 2, 8),
    { surface, door } = faced,
    metal = about.ribbed && !props.material && props.style !== 'traditional',
    colour = tint || style.wall,
    look = {
      color: colour,
      surface: metal ? 'steel' : SURFACES[props.material] || surface,
      trim: style.trim,
      glass: style.glass,
      door,
    },
    open = props.doorOpen ? 1.25 : 0,
    roofColour = props.roofColor || style.roof,
    t = 0.22,
    big = about.entrance === 'roller' || about.entrance === 'barn',
    way =
      about.entrance === 'roller'
        ? {
            kind: 'roller',
            w: Math.min(w * 0.55, 5.5),
            h: Math.min(sh - 0.6, 3.8),
            open: open ? 1 : 0,
            color: '#aab4b6',
          }
        : about.entrance === 'barn'
          ? { kind: 'gap', w: Math.min(3.4, w * 0.4), h: Math.min(sh - 0.7, 3) }
          : about.entrance === 'glass' || about.entrance === 'shop'
            ? { kind: 'door', w: 1.5, h: 2.35, open, light: true, color: '#3c4a50' }
            : { kind: 'door', w: 1.15, h: Math.min(2.2, sh - 0.5), open, hinge: props.hinge };

  for (let s = 0; s < storeys && s < maxStory; s++) {
    const base = s * sh,
      more = { story: s },
      face = (at, turn) => onWall(add, [at[0], base + 0.16, at[1]], turn, more),
      high = sh - 0.16,
      ground = s === 0,
      sill = Math.min(1, sh * 0.32),
      tall = Math.min(1.45, sh * 0.44),
      row = { y: sill, h: tall, w: about.band ? 2.4 : 1.4, every: about.band ? 3 : 3.2 };
    add('box', [0, base + 0.08, 0], [w, 0.16, d], ground ? '#a9a59b' : style.floor, {
      ...more,
      rounded: false,
      surface: 'stone',
    });
    add('box', [0, base + 0.166, 0], [w - t * 2, 0.012, d - t * 2], style.floor, {
      ...more,
      rounded: false,
      flooring: big || about.band ? 'tiles' : 'boards',
    });
    if (ground)
      add('box', [0, 0.1, 0], [w + 0.1, 0.34, d + 0.1], shade(style.trim, 0.78), {
        ...more,
        rounded: false,
        surface: 'stone',
        plinth: true,
      });
    // The front.
    const front = face([0, d / 2 - t / 2], 0);
    let openings;
    if (ground && about.entrance === 'shop') {
      const each = (w - way.w - 1.4) / 2;
      openings = [
        way,
        ...[-1, 1].map((e) => ({
          kind: 'window',
          u: e * (way.w / 2 + 0.35 + each / 2),
          w: each,
          y: 0.5,
          h: 1.95,
          panes: Math.max(2, Math.round(each / 1.3)),
          bars: false,
        })),
      ];
    } else
      openings = [
        ...(ground ? [way] : []),
        ...windowsAlong(w - 0.8, { ...row, clear: ground ? [way] : [] }),
      ];
    if (big && ground)
      openings = [way, ...windowsAlong(w - 0.8, { ...row, y: high - 1.1, h: 0.7, clear: [way] })];
    wall(front, { ...look, length: w, height: high, openings });
    if (ground) {
      if (about.entrance === 'barn') barnDoors(front, way, style, open);
      front('box', [0, -0.06, 0.55], [way.w + 0.6, 0.14, 1], '#b9b4a8', {
        surface: 'stone',
        rounded: false,
      });
      if (about.entrance === 'porch') porch(front, { way, style, high });
      if (about.awning)
        awning(front, { y: Math.min(2.68, high - 0.6), w: w * 0.9, color: about.awning });
      if (about.sign)
        signboard(front, {
          // Under the eaves, or on the band above a shop's awning.
          y: Math.min(high - (about.awning ? 0.28 : 0.72), 3.2),
          w: Math.min(w * 0.5, 4.6),
          color: about.sign,
        });
      if (about.entrance === 'glass')
        front('box', [0, 2.62, 0.75], [3.4, 0.12, 1.5], style.trim, { rounded: false });
    } else if (about.balconies) for (const o of openings) balcony(front, o, style);
    // The other three.
    const plain = big ? { ...row, y: high - 1.1, h: 0.7, every: 3.6 } : row;
    wall(face([0, -d / 2 + t / 2], Math.PI), {
      ...look,
      length: w,
      height: high,
      openings: windowsAlong(w - 0.8, plain),
    });
    for (const e of [-1, 1])
      wall(face([(e * (w - t)) / 2, 0], e * HALF), {
        ...look,
        length: d - t * 2,
        height: high,
        openings: windowsAlong(d - 1.2, plain),
      });
    // Corner boards on timber walls, stone corners on brick ones, a band between storeys.
    if (look.surface === 'timber' || look.surface === 'brick')
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          add(
            'box',
            [(x * w) / 2, base + sh / 2, (z * d) / 2],
            [0.2, sh, 0.2],
            look.surface === 'brick' ? shade(style.trim, 0.94) : style.trim,
            { ...more, rounded: false },
          );
    if (metal)
      ribs(add, { w, d, base, sh, color: shade(colour, 0.93), more, way: ground ? way : null });
    if (!ground)
      for (const [x, z, lw, ld] of [
        [0, d / 2, w + 0.08, 0.08],
        [0, -d / 2, w + 0.08, 0.08],
        [w / 2, 0, 0.08, d],
        [-w / 2, 0, 0.08, d],
      ])
        add('box', [x, base + 0.08, z], [lw, 0.2, ld], style.trim, { ...more, rounded: false });
  }
  const top = storeys * sh,
    more = { story: storeys - 1 };
  if (props.roofStyle === 'flat') {
    flatRoof(add, { y: top, w, d, color: roofColour, trim: metal ? style.trim : colour, more });
    add('box', [w * 0.24, top + 0.6, -d * 0.2], [1.7, 0.9, 1.2], '#c3c9c8', {
      ...more,
      isRoof: true,
      surface: 'steel',
    });
    for (const dx of [-0.4, 0.4])
      add('cylinder', [w * 0.24 + dx, top + 1.07, -d * 0.2], [0.58, 0.05, 0.58], '#59646a', {
        ...more,
        isRoof: true,
      });
  } else {
    const rise = Math.min(w, d) * (metal ? 0.17 : 0.27);
    pitchedRoof(add, {
      y: top,
      w,
      d,
      rise,
      color: roofColour,
      wallColor: colour,
      trim: style.trim,
      surface: look.surface,
      more,
    });
    if (about.chimney)
      chimney(add, {
        x: w * 0.27,
        y: top + rise * 0.25,
        z: -d * 0.16,
        high: rise * 0.75 + 0.9,
        more,
      });
  }
  if (about.stacks && maxStory >= storeys)
    for (const dx of [-0.3, -0.16]) {
      add('cylinder', [w * dx, top + 1.5, -d * 0.28], [0.85, 4, 0.85], '#b1aba0', {
        ...more,
        surface: 'brick',
      });
      add('cylinder', [w * dx, top + 3.4, -d * 0.28], [0.98, 0.3, 0.98], '#8d877c', more);
    }
  if (about.silo) silo(add, { x: w / 2 + 1.8, z: -d * 0.16, high: top + 2.6, more });
  // Its walls stop whoever walks into them; the way in is clear while it is open.
  const clear = props.doorOpen || way.kind === 'gap' ? way.w - 0.1 : 0,
    pier = (w - clear) / 2;
  if (clear) for (const e of [-1, 1]) block(e * (clear / 2 + pier / 2), d / 2 - t / 2, pier, t);
  else block(0, d / 2 - t / 2, w, t);
  block(0, -d / 2 + t / 2, w, t);
  for (const e of [-1, 1]) block((e * (w - t)) / 2, 0, t, d);
  if (about.silo) block(w / 2 + 1.8, -d * 0.16, 2.4, 2.4);
}
function porch(put, { way, style, high }) {
  const w = way.w + 1.3,
    y = Math.min(high - 0.1, way.h + 0.32);
  put('box', [0, y, 0.78], [w, 0.1, 1.45], style.roof, {
    surface: 'roof',
    rounded: false,
    rotation: [0.16, 0, 0],
  });
  put('box', [0, y - 0.17, 1.42], [w, 0.12, 0.08], style.trim, { rounded: false });
  for (const e of [-1, 1]) {
    put('box', [e * (w / 2 - 0.1), (y - 0.2) / 2, 1.38], [0.12, y - 0.2, 0.12], style.trim, {
      rounded: false,
    });
    put('box', [e * (w / 2 - 0.1), 0.08, 1.38], [0.2, 0.2, 0.2], shade(style.trim, 0.86), {
      rounded: false,
    });
  }
  // A lantern beside the door.
  put('box', [way.w / 2 + 0.28, 1.85, 0.17], [0.13, 0.24, 0.13], '#39403f', {});
  put('box', [way.w / 2 + 0.28, 1.84, 0.17], [0.09, 0.16, 0.14], '#ffe2a6', {
    emission: 0.35,
    nightLight: 0.9,
  });
}
function signboard(put, { y, w, color }) {
  put('box', [0, y, 0.19], [w, 0.52, 0.08], color, { rounded: true });
  put('box', [0, y, 0.24], [w - 0.24, 0.05, 0.02], '#f1e4c0', { emission: 0.12, nightLight: 0.8 });
  for (const e of [-1, 1])
    put('box', [e * w * 0.3, y + 0.34, 0.32], [0.18, 0.09, 0.22], '#30383a', {});
}
function balcony(put, o, style) {
  const w = Math.min(o.w + 1, 2.6),
    y = -0.06;
  put('box', [o.u, y, 0.72], [w, 0.14, 1.3], '#c8c4ba', { surface: 'stone', rounded: false });
  const rail = (at, length, turn) =>
    railing(
      (shape, [u, up, n], size, color, extra = {}) =>
        put(
          shape,
          [at[0] + u * Math.cos(turn), y + 0.07 + up, at[1] - u * Math.sin(turn) + n],
          size,
          color,
          {
            ...extra,
            rotation: [0, turn, extra.rotation?.[2] || 0],
          },
        ),
      { length, height: 0.95, color: style.trim, glass: true },
    );
  rail([o.u, 1.33], w - 0.08, 0);
  for (const e of [-1, 1]) rail([o.u + e * (w / 2 - 0.05), 0.72], 1.16, HALF);
}
function barnDoors(put, { w, h }, style, open) {
  put('box', [0, h + 0.12, 0.2], [w * 2.05, 0.08, 0.06], '#3a4143', { surface: 'steel' });
  for (const e of [-1, 1]) {
    const u = e * (w / 4 + (open ? w * 0.47 : 0)),
      board = shade(style.wall, 0.82);
    put('box', [u, h / 2, 0.19], [w / 2, h, 0.07], board, { surface: 'timber', rounded: false });
    for (const [y, tilt, long] of [
      [0.12, 0, w / 2],
      [h - 0.12, 0, w / 2],
      [h / 2, e * Math.atan2(h - 0.3, w / 2 - 0.1), Math.hypot(h - 0.3, w / 2 - 0.1)],
    ])
      put('box', [u, y, 0.24], [long, 0.13, 0.04], style.trim, {
        surface: 'timber',
        rounded: false,
        rotation: [0, 0, tilt],
      });
  }
}
function silo(add, { x, z, high, more }) {
  for (let i = 0; i < Math.round(high / 0.55); i++)
    add(
      'cylinder',
      [x, 0.28 + i * 0.55, z],
      [2.36 + (i % 2) * 0.05, 0.55, 2.36 + (i % 2) * 0.05],
      i % 2 ? '#b9c2c4' : '#aeb8ba',
      { ...more, surface: 'steel', roughness: 0.4 },
    );
  add('cone', [x, high + 0.5, z], [2.6, 1, 2.6], '#8f9a9e', { ...more, surface: 'steel' });
  for (const dx of [-0.2, 0.2])
    add('box', [x + dx, high / 2, z + 1.26], [0.04, high, 0.04], '#6c777a', more);
  for (let y = 0.4; y < high; y += 0.4)
    add('box', [x, y, z + 1.26], [0.4, 0.03, 0.03], '#6c777a', more);
}
// The ribs of steel cladding.
function ribs(add, { w, d, base, sh, color, more, way }) {
  const look = { ...more, surface: 'steel', rounded: false, roughness: 0.5 };
  for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) {
    if (!way || Math.abs(x) > way.w / 2 + 0.2)
      add('box', [x, base + sh * 0.31, d / 2 + 0.015], [0.09, sh * 0.6, 0.04], color, look);
    add('box', [x, base + sh * 0.31, -d / 2 - 0.015], [0.09, sh * 0.6, 0.04], color, look);
  }
  for (let z = -d / 2 + 0.3; z < d / 2; z += 0.6)
    for (const e of [-1, 1])
      add('box', [e * (w / 2 + 0.015), base + sh * 0.31, z], [0.04, sh * 0.6, 0.09], color, look);
}
function greenhouse({ w, d, props, tint, add, block, maxStory }) {
  if (maxStory < 1) return;
  const h = clamp(props.storyHeight || 2.4, 1.8, 4),
    frame = tint || '#e6e9e2',
    rise = w * 0.24,
    glass = { surface: 'glass', opacity: 0.26, roughness: 0.08 },
    more = { story: 0 };
  add('box', [0, 0.05, 0], [w, 0.1, d], '#b7ab93', { ...more, rounded: false, surface: 'stone' });
  for (const e of [-1, 1]) {
    add('box', [(e * w) / 2, 0.24, 0], [0.16, 0.4, d], '#a5654d', { ...more, surface: 'brick' });
    add('box', [(e * w) / 2, 0.44 + (h - 0.44) / 2, 0], [0.03, h - 0.44, d], '#bfe0dc', {
      ...more,
      ...glass,
    });
    // Benches of plants down each side.
    add('box', [e * (w / 2 - 0.75), 0.78, 0], [1, 0.07, d - 1], '#b08d63', {
      ...more,
      surface: 'timber',
    });
    for (let z = -d / 2 + 0.9; z < d / 2 - 0.6; z += 0.85) {
      add('box', [e * (w / 2 - 0.75), 0.38, z], [0.06, 0.76, 0.06], '#8e7450', {
        ...more,
        surface: 'timber',
      });
      add('bowl', [e * (w / 2 - 0.75), 0.93, z], [0.36, 0.24, 0.36], '#b5694a', more);
      add(
        'foliage',
        [e * (w / 2 - 0.75), 1.22, z],
        [0.55, 0.5, 0.55],
        (z * 10) % 2 < 1 ? '#5f8f4e' : '#7aa65a',
        more,
      );
    }
    for (let i = 0; i <= Math.round(d); i++) {
      const z = -d / 2 + (d * i) / Math.round(d);
      add('box', [(e * w) / 2, h / 2, z], [0.06, h, 0.06], frame, more);
      add('box', [(e * w) / 4, h + rise / 2, z], [Math.hypot(w / 2, rise), 0.05, 0.05], frame, {
        ...more,
        isRoof: true,
        rotation: [0, 0, -e * Math.atan2(rise, w / 2)],
      });
    }
    add('box', [(e * w) / 4, h + rise / 2, 0], [Math.hypot(w / 2, rise), 0.03, d], '#bfe0dc', {
      ...more,
      ...glass,
      isRoof: true,
      rotation: [0, 0, -e * Math.atan2(rise, w / 2)],
    });
    add('box', [(e * w) / 2, h, 0], [0.09, 0.09, d], frame, more);
    const z = (e * d) / 2;
    for (const s of [-1, 1]) {
      const wide = (w - 1.1) / 2;
      add('box', [s * (0.55 + wide / 2), h / 2 + 0.05, z], [wide, h - 0.1, 0.03], '#bfe0dc', {
        ...more,
        ...glass,
      });
      add('box', [s * 0.55, h / 2, z], [0.07, h, 0.07], frame, more);
    }
    if (e < 0)
      add('box', [0, h / 2 + 0.05, z], [1.1, h - 0.1, 0.03], '#bfe0dc', { ...more, ...glass });
    add('gable', [0, h + rise / 2, z], [w, rise, 0.03], '#bfe0dc', {
      ...more,
      ...glass,
      isRoof: true,
    });
    add('box', [0, h, z], [w, 0.08, 0.08], frame, more);
  }
  add('box', [0, h + rise, 0], [0.12, 0.1, d + 0.1], frame, { ...more, isRoof: true });
  doorIn(onWall(add, [0, 0.1, d / 2], 0, more), {
    w: 1.1,
    h: Math.min(h - 0.1, 2.15),
    color: frame,
    trim: frame,
    open: props.doorOpen ? 1.25 : 0,
    thick: 0.05,
    light: true,
  });
  const clear = props.doorOpen ? 1 : 0;
  for (const e of [-1, 1]) {
    block((e * w) / 2, 0, 0.2, d);
    block(e * (w / 2 - 0.75), 0, 1, d - 1);
    block(e * (clear / 2 + (w - clear) / 4), d / 2, (w - clear) / 2, 0.14);
  }
  block(0, -d / 2, w, 0.14);
}

// ---- Building parts --------------------------------------------------------------------------------
const PARTS = {
  foundation: ({ add, c, look }) => {
    add('box', [0, 0.12, 0], [4, 0.24, 4], c, { ...look, surface: 'stone', rounded: false });
    add('box', [0, 0.265, 0], [3.92, 0.07, 3.92], shade(c, 1.07), {
      ...look,
      surface: 'stone',
      rounded: false,
    });
  },
  floor: ({ add, c, look, props }) => {
    add('box', [0, 0.05, 0], [4, 0.1, 4], shade(c, 0.8), { ...look, rounded: false });
    add('box', [0, 0.11, 0], [4, 0.02, 4], c, {
      ...look,
      rounded: false,
      flooring: /tile|stone|concrete/.test(props.material) ? 'tiles' : 'boards',
    });
  },
  ceiling: ({ add, c, look }) => {
    add('box', [0, 0.06, 0], [4, 0.12, 4], c, { ...look, isRoof: true, rounded: false });
    for (const e of [-1, 1]) {
      add('box', [e * 1.96, -0.03, 0], [0.08, 0.08, 4], shade(c, 1.04), {
        ...look,
        isRoof: true,
        rounded: false,
      });
      add('box', [0, -0.03, e * 1.96], [4, 0.08, 0.08], shade(c, 1.04), {
        ...look,
        isRoof: true,
        rounded: false,
      });
    }
  },
  'wall-straight': ({ put, wallLook, block, skirting }) => {
    wall(put, { ...wallLook, length: 4, height: 2.8 });
    skirting(4);
    block(0, 0, 4, 0.24);
  },
  'wall-corner': ({ add, wallLook, look, block }) => {
    wall(onWall(add, [0, 0, -0.89], 0, look), { ...wallLook, length: 2, height: 2.8 });
    wall(onWall(add, [-0.89, 0, 0.11], HALF, look), { ...wallLook, length: 1.78, height: 2.8 });
    block(0, -0.89, 2, 0.24);
    block(-0.89, 0.11, 0.24, 1.78);
  },
  'wall-curved': ({ add, c, look, wallLook, block }) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * HALF,
        r = 2.6;
      add(
        'box',
        [Math.cos(a) * r - 1.3, 1.4, Math.sin(a) * r - 1.3],
        [0.2, 2.8, (r * HALF) / n + 0.03],
        c,
        {
          ...look,
          surface: wallLook.surface,
          architectureMesh: true,
          rounded: false,
          rotation: [0, -a, 0],
        },
      );
      if (i % 3 === 1) block(Math.cos(a) * r - 1.3, Math.sin(a) * r - 1.3, 0.75, 0.75);
    }
  },
  partition: ({ put, wallLook, c, block }) => {
    wall(put, { ...wallLook, length: 3, height: 2.4, thick: 0.1 });
    for (let u = -1.4; u <= 1.41; u += 0.7)
      put('box', [u, 1.2, 0], [0.09, 2.4, 0.14], shade(c, 0.78), {
        surface: 'timber',
        rounded: false,
      });
    for (const y of [0.05, 2.35])
      put('box', [0, y, 0], [3, 0.1, 0.14], shade(c, 0.78), { surface: 'timber', rounded: false });
    block(0, 0, 3, 0.18);
  },
  'wall-door': ({ put, wallLook, props, open, block, skirting }) => {
    wall(put, {
      ...wallLook,
      length: 4,
      height: 2.8,
      openings: [{ kind: 'door', w: 1.1, h: 2.15, open, hinge: props.hinge }],
    });
    skirting(4, 1.1);
    if (open) for (const e of [-1, 1]) block(e * 1.275, 0, 1.45, 0.24);
    else block(0, 0, 4, 0.24);
  },
  'wall-window': ({ put, wallLook, props, block, skirting }) => {
    const w = clamp(props.windowWidth || 1.8, 0.8, 3.2),
      h = clamp(props.windowHeight || 1.3, 0.6, 1.8);
    wall(put, {
      ...wallLook,
      length: 4,
      height: 2.8,
      openings: [{ kind: 'window', w, h, y: Math.min(0.9, 2.6 - h) }],
    });
    skirting(4);
    block(0, 0, 4, 0.24);
  },
  door: ({ put, c, props, open, block }) => {
    doorIn(put, {
      w: 1.12,
      h: 2.2,
      color: c,
      trim: '#e6e0d2',
      open,
      hinge: props.hinge,
      thick: 0.18,
    });
    if (open) for (const e of [-1, 1]) block(e * 0.52, 0, 0.1, 0.24);
    else block(0, 0, 1.1, 0.24);
  },
  window: ({ put, c }) =>
    windowIn(put, { y: 0.03, w: 1.6, h: 1.24, trim: c, glass: '#7fa7b2', thick: 0.16 }),
  gate: ({ put, add, c, look, props, open, block }) => {
    for (const e of [-1, 1]) {
      put('box', [e * 1.2, 0.72, 0], [0.16, 1.44, 0.16], shade(c, 0.8), { surface: 'timber' });
      put('box', [e * 1.2, 1.47, 0], [0.22, 0.06, 0.22], shade(c, 0.72), { surface: 'timber' });
    }
    const dir = props.hinge === 'right' ? -1 : 1,
      a = dir * open,
      hinge = -dir * 1.1,
      leaf = (along, y, size, color, tilt = 0) =>
        add(
          'box',
          [hinge + dir * along * Math.cos(open), y, -along * Math.sin(open)],
          size,
          color,
          {
            ...look,
            surface: 'timber',
            rounded: false,
            rotation: [0, a, dir * tilt],
          },
        );
    for (const y of [0.24, 1.1]) leaf(1.08, y, [2.12, 0.1, 0.05], shade(c, 0.9));
    leaf(1.08, 0.67, [2.2, 0.09, 0.045], shade(c, 0.86), Math.atan2(0.86, 2.1));
    for (let i = 0; i < 13; i++)
      leaf(
        0.08 + i * 0.167,
        0.68 + Math.sin((i / 12) * Math.PI) * 0.06,
        [0.1, 1.08 + Math.sin((i / 12) * Math.PI) * 0.12, 0.024],
        c,
      );
    leaf(2, 0.78, [0.06, 0.2, 0.1], '#3a4143');
    if (open) for (const e of [-1, 1]) block(e * 1.2, 0, 0.2, 0.2);
    else block(0, 0, 2.5, 0.2);
  },
  fence: ({ put, c, block }) => {
    fence(put, { length: 3, color: c });
    block(0, 0, 3, 0.18);
  },
  railing: ({ put, c, block }) => {
    railing(put, { length: 3, color: c });
    block(0, 0, 3, 0.14);
  },
  stairs: ({ add, put, c, look }) => {
    const n = 14,
      rise = 2.8 / n,
      run = 3.6 / n;
    for (let i = 0; i < n; i++) {
      const z = 1.8 - (i + 0.5) * run;
      add('box', [0, (i + 1) * rise - 0.02, z], [1.3, 0.045, run + 0.04], c, {
        ...look,
        surface: 'timber',
        rounded: false,
      });
      add('box', [0, (i + 0.5) * rise, z - run / 2 + 0.01], [1.24, rise, 0.02], '#ece6d8', {
        ...look,
        rounded: false,
      });
    }
    const pitch = Math.atan2(2.8, 3.6),
      long = Math.hypot(2.8, 3.6);
    for (const e of [-1, 1]) {
      add('box', [e * 0.67, 1.36, 0], [0.05, 0.3, long], shade(c, 0.8), {
        ...look,
        surface: 'timber',
        rounded: false,
        rotation: [pitch, 0, 0],
      });
      add('box', [e * 0.67, 2.36, 0], [0.07, 0.06, long], shade(c, 0.72), {
        ...look,
        surface: 'timber',
        rotation: [pitch, 0, 0],
      });
      for (let i = 0; i < n; i++)
        add(
          'box',
          [e * 0.67, (i + 1) * rise + 0.44, 1.8 - (i + 0.5) * run],
          [0.03, 0.9, 0.03],
          '#ece6d8',
          { ...look, rounded: false },
        );
      put('box', [e * 0.67, 0.55, 1.84], [0.1, 1.15, 0.1], shade(c, 0.72), { surface: 'timber' });
    }
  },
  ramp: ({ add, c, look }) => {
    const tilt = Math.atan2(0.9, 4.2);
    add('box', [0, 0.42, 0], [1.8, 0.12, 4.32], c, {
      ...look,
      surface: 'stone',
      rounded: false,
      rotation: [tilt, 0, 0],
    });
    add(SLOPE.key, [0, 0.42, 0], [4.2, 0.84, 1.7], shade(c, 0.86), {
      ...look,
      surface: 'stone',
      rotation: [0, -HALF, 0],
    });
    for (const e of [-1, 1]) {
      add('cylinder', [e * 0.86, 1.36, 0], [0.05, 4.3, 0.05], '#7c878a', {
        ...look,
        surface: 'steel',
        rotation: [HALF + tilt, 0, 0],
      });
      for (const z of [-1.9, -0.65, 0.65, 1.9])
        add('cylinder', [e * 0.86, 0.9 - z * Math.tan(tilt), z], [0.04, 0.94, 0.04], '#7c878a', {
          ...look,
          surface: 'steel',
        });
    }
  },
  balcony: ({ add, c, look }) => {
    add('box', [0, 0.08, 0], [4, 0.16, 2], c, { ...look, surface: 'stone', rounded: false });
    add('box', [0, 0.17, 0], [3.9, 0.02, 1.9], '#b8966c', {
      ...look,
      rounded: false,
      flooring: 'boards',
    });
    railing(onWall(add, [0, 0.16, 0.94], 0, look), { length: 3.9, color: '#6e7e82', glass: true });
    for (const e of [-1, 1])
      railing(onWall(add, [e * 1.95, 0.16, 0], HALF, look), {
        length: 1.88,
        color: '#6e7e82',
        glass: true,
      });
    for (const e of [-1, 1])
      add('box', [e * 1.5, -0.14, -0.7], [0.14, 0.5, 0.5], shade(c, 0.9), {
        ...look,
        surface: 'stone',
      });
  },
  pillar: ({ add, c, look, block }) => {
    add('box', [0, 0.1, 0], [0.5, 0.2, 0.5], shade(c, 0.92), { ...look, surface: 'stone' });
    add('cylinder', [0, 1.4, 0], [0.34, 2.5, 0.34], c, { ...look, surface: 'stone' });
    add('cylinder', [0, 2.56, 0], [0.44, 0.12, 0.44], shade(c, 0.95), {
      ...look,
      surface: 'stone',
    });
    add('box', [0, 2.71, 0], [0.52, 0.18, 0.52], shade(c, 0.92), { ...look, surface: 'stone' });
    block(0, 0, 0.45, 0.45);
  },
  beam: ({ add, c, look }) => {
    add('box', [0, 0.14, 0], [4, 0.28, 0.24], c, { ...look, surface: 'timber' });
    for (const e of [-1, 1])
      add('box', [e * 1.86, 0.14, 0], [0.07, 0.32, 0.28], '#3f474a', { ...look, surface: 'steel' });
  },
  'roof-pitched': ({ add, c, look }) =>
    pitchedRoof(add, {
      y: 0,
      w: 4,
      d: 4,
      rise: 1.35,
      eaves: 0.25,
      color: c,
      wallColor: '#dcd9ce',
      trim: '#eee7da',
      more: look,
    }),
  'roof-flat': ({ add, c, look }) =>
    flatRoof(add, { y: 0, w: 4, d: 4, color: c, trim: '#d8d6cc', more: look }),
};
function part(kind, { props, tint, add, block, faced, style }) {
  const draw = PARTS[kind];
  if (!draw) return false;
  const c = tint || '#dcd9ce',
    look = { story: Number(props.story) || 0 },
    put = onWall(add, [0, 0, 0], 0, look),
    surface = SURFACES[props.material];
  draw({
    add,
    put,
    c,
    look,
    props,
    block,
    open: props.doorOpen ? (clamp(props.openAngle || 85, 5, 120) * Math.PI) / 180 : 0,
    wallLook: {
      color: c,
      surface,
      trim: style.trim === '#4f5d63' ? '#e6e0d2' : style.trim,
      glass: style.glass,
      door: faced.door === '#f0ece1' ? '#8f6b4a' : '#7a5b40',
    },
    // The board along the foot of an indoor wall.
    skirting: (length, gap = 0) => {
      const each = (length - gap) / 2;
      for (const n of [-1, 1])
        if (gap)
          for (const e of [-1, 1])
            put('box', [e * (gap / 2 + each / 2), 0.06, n * 0.115], [each, 0.12, 0.02], '#ece6d8', {
              rounded: false,
            });
        else put('box', [0, 0.06, n * 0.115], [length, 0.12, 0.02], '#ece6d8', { rounded: false });
    },
  });
  return true;
}

// ---- Things for streets, shops and yards -----------------------------------------------------------
const THINGS = {
  'furniture/floor-lamp': ({ add, c }) => {
    add('cylinder', [0, 0.02, 0], [0.34, 0.04, 0.34], '#3f474a', { surface: 'steel' });
    add('cylinder', [0, 0.75, 0], [0.03, 1.45, 0.03], '#b08d55', {
      surface: 'steel',
      roughness: 0.3,
    });
    add('sphere', [0, 1.42, 0], [0.12, 0.14, 0.12], '#fff1cf', { emission: 0.5, nightLight: 1 });
    add('shade', [0, 1.48, 0], [0.46, 0.34, 0.46], c || '#f5ebd6', {
      emission: 0.2,
      nightLight: 0.6,
      surface: 'fabric',
      lamp: [0, 1.4, 0],
    });
  },
  'furniture/shop-sign': ({ add, c }) => {
    for (const e of [-1, 1])
      add('box', [e * 0.95, 1, 0], [0.08, 2, 0.08], '#39403f', { surface: 'steel' });
    add('box', [0, 2.2, 0], [2.4, 0.7, 0.14], c || '#2e4752', { rounded: true });
    for (const n of [-1, 1]) {
      add('box', [0, 2.2, n * 0.075], [2.2, 0.5, 0.02], '#f7edd2', {
        emission: 0.25,
        nightLight: 0.9,
      });
      for (const [x, w] of [
        [-0.62, 0.5],
        [-0.02, 0.44],
        [0.52, 0.36],
      ])
        add('box', [x, 2.2, n * 0.09], [w, 0.12, 0.015], '#2e4752', { rounded: false });
    }
  },
  'furniture/conveyor': ({ add, block }) => {
    for (const e of [-1, 1]) {
      add('box', [0, 0.78, e * 0.42], [3.4, 0.16, 0.05], '#d9a02a', { surface: 'steel' });
      for (const x of [-1.45, 0, 1.45]) {
        add('box', [x, 0.36, e * 0.4], [0.08, 0.72, 0.08], '#49585e', { surface: 'steel' });
        add('cylinder', [x, 0.02, e * 0.4], [0.16, 0.04, 0.16], '#2f383b');
      }
    }
    for (const x of [-1.45, 0, 1.45])
      add('box', [x, 0.28, 0], [0.06, 0.06, 0.8], '#49585e', { surface: 'steel' });
    for (let x = -1.6; x <= 1.61; x += 0.2)
      add('cylinder', [x, 0.82, 0], [0.13, 0.78, 0.13], '#b7c2c4', {
        surface: 'steel',
        roughness: 0.25,
        rotation: [HALF, 0, 0],
      });
    for (const [x, s, c] of [
      [-0.9, 0.46, '#b98d5b'],
      [0.55, 0.54, '#a97d4d'],
    ]) {
      add('box', [x, 0.89 + s / 2, 0], [s * 1.2, s, s], c, { rounded: true, bevel: 0.02 });
      add('box', [x, 0.89 + s / 2, 0], [s * 1.21, s * 1.01, 0.07], '#d8b98a', { rounded: false });
    }
    block(0, 0, 3.4, 0.9);
  },
  'furniture/shipping-container': ({ add, c = '#476b78', block }) => {
    const w = 5,
      h = 2.5,
      d = 2.3,
      dark = shade(c, 0.84);
    add('box', [0, h / 2, 0], [w - 0.12, h - 0.16, d - 0.12], c, {
      surface: 'steel',
      rounded: false,
      roughness: 0.6,
    });
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.24)
      for (const e of [-1, 1])
        add('box', [x, h / 2, e * (d / 2 - 0.05)], [0.12, h - 0.3, 0.05], shade(c, 1.05), {
          surface: 'steel',
          rounded: false,
        });
    for (const y of [0.08, h - 0.08]) {
      for (const e of [-1, 1]) {
        add('box', [0, y, e * (d / 2 - 0.04)], [w, 0.16, 0.1], dark, { surface: 'steel' });
        add('box', [e * (w / 2 - 0.05), y, 0], [0.1, 0.16, d], dark, { surface: 'steel' });
      }
    }
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        add('box', [x * (w / 2 - 0.05), h / 2, z * (d / 2 - 0.05)], [0.14, h, 0.14], dark, {
          surface: 'steel',
        });
    // Its doors, at one end.
    for (const z of [-0.8, -0.3, 0.3, 0.8]) {
      add('cylinder', [w / 2 + 0.03, h / 2, z], [0.05, h - 0.3, 0.05], '#c3cacb', {
        surface: 'steel',
      });
      add('box', [w / 2 + 0.05, 1.05, z + 0.12], [0.04, 0.05, 0.28], '#c3cacb', {
        surface: 'steel',
      });
    }
    add('box', [w / 2 + 0.005, h / 2, 0], [0.02, h - 0.3, 0.04], '#26302f', { rounded: false });
    add('box', [w * 0.24, h * 0.72, d / 2 + 0.005], [1.2, 0.3, 0.02], '#eceae0', {
      rounded: false,
    });
    block(0, 0, w, d);
  },
  'furniture/bin': ({ add, c = '#3f6b52', block }) => {
    add('box', [0, 0.52, 0], [0.5, 0.86, 0.56], c, { rounded: true, bevel: 0.05, roughness: 0.55 });
    add('box', [0, 0.98, 0.02], [0.56, 0.08, 0.64], '#d9a02a', { rounded: true, roughness: 0.5 });
    add('box', [0, 0.95, -0.32], [0.46, 0.05, 0.06], shade(c, 0.8), { rounded: true });
    for (const e of [-1, 1])
      add('cylinder', [e * 0.25, 0.11, -0.22], [0.22, 0.06, 0.22], '#23292b', {
        surface: 'rubber',
        rotation: [0, 0, HALF],
      });
    add('box', [0, 0.6, 0.285], [0.2, 0.2, 0.01], '#eceae0', {
      rounded: false,
      rotation: [0, 0, Math.PI / 4],
    });
    block(0, 0, 0.55, 0.6);
  },
  'infra/traffic-light': ({ add, props, block }) => {
    add('cylinder', [0, 0.06, 0], [0.4, 0.12, 0.4], '#8d918c', { surface: 'stone' });
    add('cylinder', [0, 1.75, 0], [0.13, 3.5, 0.13], '#4c585c', { surface: 'steel' });
    signalHead(add, 3.1, props.phase || 'green');
    add('box', [0, 1.15, 0.1], [0.12, 0.2, 0.08], '#e0b62c', { rounded: true });
    add('cylinder', [0, 1.17, 0.15], [0.05, 0.02, 0.05], '#eceae0', { rotation: [HALF, 0, 0] });
    block(0, 0, 0.3, 0.3);
  },
  'infra/pedestrian-signal': ({ add, block }) => {
    add('cylinder', [0, 0.05, 0], [0.32, 0.1, 0.32], '#8d918c', { surface: 'stone' });
    add('cylinder', [0, 1.3, 0], [0.1, 2.6, 0.1], '#566366', { surface: 'steel' });
    add('box', [0, 2.25, 0.12], [0.34, 0.64, 0.2], '#23292b', { rounded: true });
    add('cylinder', [0, 2.4, 0.225], [0.22, 0.03, 0.22], '#4a1f1c', { rotation: [HALF, 0, 0] });
    add('cylinder', [0, 2.1, 0.225], [0.22, 0.03, 0.22], '#4ee08a', {
      emission: 0.75,
      rotation: [HALF, 0, 0],
    });
    for (const y of [2.53, 2.23]) add('box', [0, y, 0.27], [0.28, 0.02, 0.12], '#23292b');
    add('box', [0, 1.1, 0.09], [0.14, 0.24, 0.1], '#e0b62c', { rounded: true });
    add('cylinder', [0, 1.12, 0.145], [0.07, 0.02, 0.07], '#d7dcdc', {
      surface: 'steel',
      rotation: [HALF, 0, 0],
    });
    block(0, 0, 0.25, 0.25);
  },
  'infra/road-sign': ({ add, props, block }) => {
    add('cylinder', [0, 1.15, 0], [0.07, 2.3, 0.07], '#8b9598', { surface: 'steel' });
    const flat = { rotation: [HALF, 0, 0] },
      disc = (r, n, c, extra) =>
        add('cylinder', [0, 2.15, n], [r, 0.02, r], c, { ...flat, ...extra });
    if (props.signType === 'speed') {
      disc(0.66, 0.05, '#c6312b');
      disc(0.52, 0.062, '#f4f2ea');
      for (const [x, w] of [
        [-0.09, 0.05],
        [-0.09, 0.05],
        [0.1, 0.13],
      ])
        add('box', [x, 2.15, 0.076], [w, 0.24, 0.01], '#20262a', { rounded: false });
    } else {
      add(OCTAGON.key, [0, 2.15, 0.05], [0.66, 0.66, 0.02], '#f4f2ea');
      add(OCTAGON.key, [0, 2.15, 0.062], [0.59, 0.59, 0.02], '#c6312b');
      add('box', [0, 2.15, 0.077], [0.42, 0.09, 0.01], '#f4f2ea', { rounded: false });
    }
    block(0, 0, 0.2, 0.2);
  },
  'infra/bridge': ({ add, block }) => {
    const stone = '#a8a296',
      n = 12;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n - 0.5,
        z = u * 14,
        y = 0.55 + Math.cos(u * Math.PI) * 0.75,
        tilt = Math.atan2(Math.sin(u * Math.PI) * 0.75 * Math.PI, 14);
      add('box', [0, y, z], [7.6, 0.34, 14 / n + 0.05], '#6b7173', {
        surface: 'asphalt',
        rounded: false,
        rotation: [tilt, 0, 0],
      });
      for (const e of [-1, 1]) {
        add('box', [e * 3.85, y + 0.36, z], [0.4, 1.05, 14 / n + 0.05], stone, {
          surface: 'stone',
          rounded: false,
          rotation: [tilt, 0, 0],
        });
        add('box', [e * 3.85, y + 0.93, z], [0.52, 0.12, 14 / n + 0.06], shade(stone, 1.1), {
          surface: 'stone',
          rounded: false,
          rotation: [tilt, 0, 0],
        });
        if (y > 0.75) continue;
        add('box', [e * 3.7, y / 2 - 0.1, z], [0.6, y, 14 / n + 0.05], shade(stone, 0.9), {
          surface: 'stone',
          rounded: false,
        });
      }
      if (i % 2)
        add('box', [0, y + 0.18, z], [0.14, 0.02, 1], '#e6e1cf', {
          rounded: false,
          rotation: [tilt, 0, 0],
        });
    }
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        add('box', [x * 3.85, 0.85, z * 6.9], [0.7, 1.7, 0.7], shade(stone, 0.96), {
          surface: 'stone',
        });
        add('sphere', [x * 3.85, 1.85, z * 6.9], [0.5, 0.5, 0.5], shade(stone, 1.08), {
          surface: 'stone',
        });
      }
      block(x * 3.85, 0, 0.6, 14);
    }
  },
  'infra/parking-lot': ({ add }) => {
    add('box', [0, 0.03, 0], [9, 0.06, 5.5], '#4e5558', { surface: 'asphalt', rounded: false });
    for (const x of [-4.35, -1.45, 1.45, 4.35])
      add('box', [x, 0.066, 0.15], [0.1, 0.012, 4.9], '#ece8da', { rounded: false });
    for (const x of [-2.9, 0, 2.9])
      add('box', [x, 0.12, -2.2], [1.7, 0.12, 0.18], '#c9c6bb', { surface: 'stone' });
    for (const [x, z, w, d] of [
      [0, -2.75, 9.2, 0.14],
      [-4.55, 0, 0.14, 5.5],
      [4.55, 0, 0.14, 5.5],
    ])
      add('box', [x, 0.07, z], [w, 0.16, d], '#b6b3a8', { surface: 'stone' });
  },
};
function signalHead(add, y, phase) {
  add('box', [0, y, 0.13], [0.42, 1.1, 0.1], '#1d2325', { rounded: true });
  add('box', [0, y, 0.16], [0.32, 1, 0.22], '#2b3336', { rounded: true });
  for (const [name, up, on, off] of [
    ['red', 0.31, '#ff5140', '#4a1f1c'],
    ['amber', 0, '#ffb43a', '#4d3513'],
    ['green', -0.31, '#4ee08a', '#173c29'],
  ]) {
    const lit = phase === name;
    add('cylinder', [0, y + up, 0.275], [0.23, 0.03, 0.23], lit ? on : off, {
      emission: lit ? 0.85 : 0,
      rotation: [HALF, 0, 0],
    });
    add('box', [0, y + up + 0.14, 0.34], [0.26, 0.02, 0.16], '#1d2325', { rounded: false });
    for (const e of [-1, 1])
      add('box', [e * 0.13, y + up + 0.07, 0.33], [0.015, 0.14, 0.13], '#1d2325', {
        rounded: false,
      });
  }
}

// ---- Plants and rocks ------------------------------------------------------------------------------
function plant(kind, { model, obj, add, block, tint, own }) {
  const scale = Array.isArray(obj.scale) ? obj.scale[0] : obj.scale || 1,
    [x, y, z] = obj.pos;
  if (['broadleaf', 'conifer', 'palm', 'eucalypt'].includes(kind)) {
    const tree = buildTree(model, x, z, scale, { style: kind, detailed: true });
    for (const p of tree.parts) p.pos[1] += y;
    own(tree.parts);
    block(0, 0, 0.8, 0.8);
  } else if (kind === 'bush') {
    add('foliage', [0, 0.46, 0], [1.25, 0.95, 1.2], tint || '#5e8756');
    add('foliage', [0.34, 0.36, 0.22], [0.85, 0.7, 0.8], shade(tint || '#6d9663', 1.08));
    add('foliage', [-0.36, 0.34, -0.14], [0.78, 0.66, 0.82], shade(tint || '#557d4c', 0.94));
  } else if (kind === 'flower') {
    const heads = ['#e87a90', '#f2c14e', '#9b7ede', '#f4efe6', '#e2673f'];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.1 + Math.sqrt(i / 9) * 0.36,
        h = 0.3 + (i % 3) * 0.07,
        at = [Math.cos(a) * r, 0, Math.sin(a) * r];
      add('cylinder', [at[0], h / 2, at[2]], [0.02, h, 0.02], '#5c854c', { flower: 'stem' });
      add(
        'sphere',
        [at[0], h, at[2]],
        [0.2, 0.13, 0.2],
        tint && i % 2 ? tint : heads[i % heads.length],
        { flower: 'head' },
      );
      add('leaf', [at[0] + 0.05, h * 0.4, at[2]], [0.18, 0.2, 0.07], '#6d9a52', {
        rotation: [0, a, 0.5],
      });
    }
  } else if (kind === 'grass-tuft') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.04 + (i % 4) * 0.045;
      add(
        'leaf',
        [Math.cos(a) * r, 0.22, Math.sin(a) * r],
        [0.2, 0.4 + (i % 3) * 0.09, 0.06],
        i % 2 ? '#729958' : '#8aa961',
        { rotation: [0, a, 0.22 + (i % 3) * 0.1] },
      );
    }
  } else if (kind === 'rock') {
    for (const [at, size, c, turn] of [
      [[0, 0.34, 0], [1.5, 0.98, 1.2], '#8a867c', 0.3],
      [[0.52, 0.2, 0.34], [0.85, 0.62, 0.75], '#7b776e', 1.2],
      [[-0.5, 0.16, 0.3], [0.62, 0.46, 0.6], '#969288', 2.1],
    ])
      add('sphere', at, size, tint || c, {
        surface: 'stone',
        roughness: 0.95,
        rotation: [0.12, turn, 0.1],
      });
    block(0, 0, 1.3, 1.1);
  } else return false;
  return true;
}

// Builds `kind` for an object of a world. ctx: { size, props, style, tint (a chosen colour), add,
// block(x, z, width, depth), own(parts made elsewhere), maxStory, model, obj }.
// Returns whether it is one of these.
export function placeMade(kind, ctx) {
  const [group, id] = kind.split('/'),
    faced = FACED[ctx.props.style] || FACED.contemporary;
  if (group === 'building') {
    building(id, { ...ctx, faced });
    return true;
  }
  if (group === 'modular') return part(id, { ...ctx, faced });
  if (group === 'nature') return plant(id, ctx);
  if (!THINGS[kind]) return false;
  THINGS[kind]({ ...ctx, c: ctx.tint });
  return true;
}

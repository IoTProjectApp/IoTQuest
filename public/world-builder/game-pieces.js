// The World Builder's assets that are the game's own objects: a city's home, the town's hospital, a
// stone lantern from Kyoto. The game builds a city's world by code (world/build-world.js) and tags
// what belongs together; here one of those is taken out, measured from the middle of its base, and
// copied wherever a World Builder world wants it. So these assets always look as the game does.
// What there is to choose from is in piece-catalogue.js. Free of the DOM.
import { buildWorldModel } from '../world/build-world.js';
import { prepareWorldMaterials, SURFACE, surfaceForMesh } from '../world/world-materials.js';
import { partBounds, scaleOf, turnRotation } from '../world/world-layout.js';
import { updateHouse } from '../world/house-front.js';
import { moveDoors } from '../world/town-doors.js';
import { PIECES } from './piece-catalogue.js';

export { PIECES };
const BY_ID = new Map(PIECES.map((p) => [p.id, p]));
export const pieceFor = (kind) => BY_ID.get(kind) || null;

// What a part says about the place it came from rather than how it looks.
const OF_THE_PLACE = new Set([
  'pos',
  'size',
  'rotation',
  'editGroup',
  'editLock',
  'over',
  'actor',
  'local',
  'anchor',
  'seatTarget',
  'solid',
  'added',
  'community',
  'landscape',
  'cutawayOpacity',
  'wbId',
]);
// Things that move about, belong to the weather or sky, or are drawn some other way.
const NOT_FURNITURE = [
  'actor',
  'sky',
  'worldSky',
  'cloud',
  'cloudPuff',
  'raindrop',
  'wetFilm',
  'standIn',
  'animal',
  'flyingBird',
  'toolkit',
  'classroomStudent',
  'trafficSignal',
  'trafficStopLine',
  'fountainSpray',
  'fountainRipple',
  'landscape',
  'sectionIndicator',
  'iotSite',
];
const isThing = (m) => !NOT_FURNITURE.some((k) => m[k]);
const plain = (v) =>
  v === null || typeof v !== 'object'
    ? typeof v !== 'function'
    : Array.isArray(v)
      ? v.every(plain)
      : Object.getPrototypeOf(v) === Object.prototype && Object.values(v).every(plain);
const looksOf = (m) =>
  Object.fromEntries(
    Object.entries(m).filter(([k, v]) => !OF_THE_PLACE.has(k) && v !== undefined && plain(v)),
  );

// ---- A city's model, kept while its pieces are being taken -----------------------------------------
// Building one takes a moment and holds thousands of parts, so only the last few are kept.
const KEEP = 3;
const cities = new Map();
function cityModel(id) {
  let model = cities.get(id);
  if (!model) {
    model = buildWorldModel(id);
    prepareWorldMaterials(model);
    model.peopleParts = peopleParts(model.community);
    while (cities.size >= KEEP) cities.delete(cities.keys().next().value);
  } else cities.delete(id);
  cities.set(id, model);
  return model;
}

// The plain figures of everyone in the town: players, swimmers, shoppers, people at the bus stops.
function peopleParts(community) {
  const found = new Set(),
    look = (v) => {
      if (!v || typeof v !== 'object') return;
      // What they sit on or swing in is not part of them.
      if (v.shape && v.pos) {
        if (!v.playgroundEquipment && !v.recreationFurniture) found.add(v);
      } else for (const inside of Object.values(v)) look(inside);
    },
    {
      recreationPeople = [],
      people = [],
      workers = [],
      openBlocks = [],
      busStops = [],
    } = community || {},
    { sections = [] } = community || {};
  look([people, workers.map((w) => w.parts), sections.map((s) => s.students)]);
  look([openBlocks.map((b) => b.players), busStops.map((s) => s.waiting)]);
  for (const { item, model, ...rest } of recreationPeople) look(rest);
  return found;
}

// ---- Which parts a piece is made of ----------------------------------------------------------------
const within = ([x, z, w, d], [px, , pz]) => Math.abs(px - x) <= w / 2 && Math.abs(pz - z) <= d / 2;
const lotOf = (model, type) => {
  const { sim, origin } = model.community,
    b = sim.map.buildings.find((lot) => lot.type === type);
  return b && [b.x + origin.x, b.z + origin.z, b.w, b.d];
};
// A home's own parts: the house and what is in it, or (garden) everything on its land.
function homeParts(model, garden) {
  const onLand = (m) =>
      Math.abs(m.pos[0]) < 15.6 &&
      Math.abs(m.pos[2]) < 13.9 &&
      isThing(m) &&
      !m.community &&
      m.editLock !== 'terrain' &&
      !/^town\//.test(m.editGroup || ''),
    ofHouse = (m) =>
      !/^(garden|farm|added)\/|^furniture\/car(#|$)/.test(m.editGroup || '') &&
      m.natureTree === undefined &&
      !m.homeDriveway &&
      !m.farmHomeDriveway &&
      !m.propertyFence &&
      m.editLock !== 'ground' &&
      Math.max(m.size[0], m.size[2]) < 25;
  return model.objects.filter((m) => onLand(m) && (garden || ofHouse(m)));
}
function partsOf(model, from) {
  if (from.home) return homeParts(model, from.garden);
  const group =
      from.group instanceof RegExp
        ? (id) => from.group.test(id)
        : from.group
          ? (id) => id === from.group
          : null,
    lot = from.lot && lotOf(model, from.lot),
    box = from.box || lot;
  return model.objects.filter(
    (m) =>
      (from.only ? from.only.some((k) => m[k]) : isThing(m)) &&
      !model.peopleParts.has(m) &&
      (!group || (m.editGroup && group(m.editGroup))) &&
      (!lot || m.community) &&
      (!box || within(box, m.pos)) &&
      (!box || (m.size[0] < box[2] + 2 && m.size[2] < box[3] + 2)) &&
      !from.without?.some((k) => m[k] !== undefined && m[k] !== false),
  );
}

// A kitchen cabinet for what is let into a worktop, like the ones beside it in the game's kitchen.
function cabinetUnder(parts) {
  const { min, max } = partBounds(parts),
    x = (min[0] + max[0]) / 2,
    back = min[2] - 0.05,
    top = min[1] + 0.04,
    w = max[0] - min[0] + 0.24,
    part = (px, py, z, size, color, extra) => ({
      shape: 'box',
      pos: [x + px, top + py, back + z],
      size,
      rotation: [0, 0, 0],
      color,
      ...extra,
    });
  return [
    part(0, -0.78, 0.33, [w - 0.08, 0.3, 0.6], '#526059'),
    part(0, -0.4, 0.35, [w - 0.04, 0.74, 0.7], '#a5b99a'),
    part(0, 0, 0.38, [w, 0.09, 0.82], '#e7e4dc', { rounded: false }),
    ...[-1, 1].flatMap((e) => [
      part((e * w) / 4.1, -0.38, 0.72, [w / 2 - 0.06, 0.64, 0.03], '#bac6b7', { rounded: false }),
      part((e * w) / 4.1, -0.16, 0.755, [w / 4, 0.02, 0.03], '#69736f'),
    ]),
  ];
}
// ---- Taking a piece out ----------------------------------------------------------------------------
// { parts: [{ shape, color, looks, pos, size, rotation, opened }], colliders, size, doors }: measured
// from the middle of its base and turned so that its front faces +z. `opened` is where a part of a
// door stands when the door is open.
// What a part is made of, where the game goes by its colour, size and height above the ground:
// written down, since a copy may stand on a hill or be painted another colour.
const SURFACE_NAMES = Object.keys(SURFACE);
function madeOf(m) {
  if (m.surface || m.material || m.sky || m.emission || (m.shape || 'box') !== 'box') return {};
  const kind = surfaceForMesh(m);
  return kind === SURFACE.plain ? {} : { surface: SURFACE_NAMES[kind] };
}
function take(model, piece) {
  const { from } = piece,
    turn = from.turn || 0,
    chosen = partsOf(model, from);
  if (from.cabinet) chosen.push(...cabinetUnder(chosen));
  if (!chosen.length) throw new Error(`${piece.id}: nothing like that in ${from.city}`);
  const roofs = new Set(model.roofs || []),
    windows = new Set(model.windows || []),
    { min, max } = partBounds(chosen.filter((m) => !m.streetLightPool)),
    floor = from.floor ?? min[1],
    mid = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2],
    c = Math.cos(turn),
    s = Math.sin(turn),
    local = ([x, y, z]) => {
      const dx = x - mid[0],
        dz = z - mid[1];
      return [dx * c + dz * s, y - floor, dz * c - dx * s];
    },
    placed = (m) => ({
      pos: local(m.pos),
      rotation: turnRotation(m.rotation || [0, 0, 0], turn),
    }),
    parts = chosen.map((m) => ({
      ...looksOf(m),
      ...madeOf(m),
      ...placed(m),
      size: [...m.size],
      // The game keeps them half open; a building stands closed.
      ...(roofs.has(m) && { isRoof: true, opacity: 1 }),
      ...(windows.has(m) && { isWindow: true }),
    }));
  // The same doors again, standing open.
  let doors = 0;
  const swung = openDoors(model, piece);
  if (swung) {
    chosen.forEach((m, i) => {
      if (!swung.parts.has(m)) return;
      doors++;
      parts[i].opened = placed(m);
      parts[i].isDoor = true;
    });
    swung.shut();
  }
  const own = new Set(chosen.map((m) => m.editGroup).filter(Boolean)),
    wide = max[0] - min[0],
    deep = max[2] - min[2],
    here = (k) =>
      Math.abs(k.x - mid[0]) <= wide / 2 + 0.05 &&
      Math.abs(k.z - mid[1]) <= deep / 2 + 0.05 &&
      k.w <= wide + 0.6 &&
      k.d <= deep + 0.6 &&
      k.editLock !== 'property' &&
      k.editLock !== 'site',
    grouped = from.group && !from.box ? model.colliders.filter((k) => own.has(k.editGroup)) : [],
    found = from.open ? [] : grouped.length ? grouped : model.colliders.filter(here),
    colliders = found.map((k) => {
      const [x, , z] = local([k.x, 0, k.z]);
      return {
        x,
        z,
        w: k.w * Math.abs(c) + k.d * Math.abs(s),
        d: k.d * Math.abs(c) + k.w * Math.abs(s),
      };
    }),
    across = Math.abs(c) > 0.5;
  // Something solid that nothing says is solid.
  if (!colliders.length && !from.open && max[1] - min[1] > 0.4)
    colliders.push({
      x: 0,
      z: 0,
      w: (across ? wide : deep) * 0.9,
      d: (across ? deep : wide) * 0.9,
    });
  return {
    parts,
    colliders,
    doors: doors > 0,
    size: [across ? wide : deep, max[1] - floor, across ? deep : wide],
  };
}
// Opens the doors of a home or a town building in the model. Returns which parts are theirs and how
// to shut them again.
function openDoors(model, { from }) {
  if (from.home && model.house) {
    const at = [
        ...model.house.doors.map((d) => [d.x, d.z]),
        ...(from.garden && model.house.garage
          ? [[model.house.garage.x, model.house.garage.z]]
          : []),
      ],
      still = { still: true };
    updateHouse(model, at, still);
    return {
      parts: new Set(
        model.house.doors.flatMap((d) => d.leaves.flatMap((l) => l.parts.map((p) => p.mesh))),
      ),
      shut: () => updateHouse(model, [], still),
    };
  }
  if (!from.lot) return null;
  const lot = lotOf(model, from.lot),
    mine = model.community.entrances.filter((e) => within(lot, e.leaves[0].parts[0].pos));
  if (!mine.length) return null;
  for (const e of mine) moveDoors(e, 1);
  return {
    parts: new Set(mine.flatMap((e) => e.leaves.flatMap((l) => l.parts))),
    shut: () => mine.forEach((e) => moveDoors(e, 0)),
  };
}

const taken = new Map();
// The template of a piece of the catalogue. Taking the first from a city also takes the others the
// catalogue has from there, so that no city is built twice; whole homes and town places wait until
// they are asked for.
export function pieceTemplate(kind, variant = '') {
  const id = kind + variant;
  if (taken.has(id)) return taken.get(id);
  const piece = pieceFor(kind);
  if (!piece) return null;
  const model = cityModel(piece.from.city);
  if (variant === '+garden') {
    const template = take(model, { ...piece, from: { ...piece.from, garden: true } });
    taken.set(id, template);
    return template;
  }
  taken.set(id, take(model, piece));
  for (const other of PIECES)
    if (
      other.from.city === piece.from.city &&
      !other.from.home &&
      !other.from.lot &&
      !taken.has(other.id)
    )
      taken.set(other.id, take(model, other));
  return taken.get(id);
}

// Where the doors of a home or town building are, as [x, z] from its middle.
const doorways = new Map();
export function doorPlaces(kind) {
  if (!doorways.has(kind)) {
    const places = [];
    for (const { isDoor, pos } of pieceTemplate(kind)?.parts || [])
      if (isDoor && !places.some(([x, z]) => Math.hypot(x - pos[0], z - pos[2]) < 0.6))
        places.push([pos[0], pos[2]]);
    doorways.set(kind, places);
  }
  return doorways.get(kind);
}

// ---- Placing a copy --------------------------------------------------------------------------------
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (rgb) =>
  '#' +
  rgb
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
// The colour most of a piece has, by the area it covers.
function mainColour(template) {
  if (template.main) return template.main;
  const area = new Map();
  for (const { color, size, opacity = 1, isRoof } of template.parts) {
    if (opacity < 0.9 || isRoof) continue;
    const [w, h, d] = size;
    area.set(color, (area.get(color) || 0) + w * h + h * d + d * w);
  }
  return (template.main = [...area].sort((a, b) => b[1] - a[1])[0]?.[0] || '#ffffff');
}
// How a colour of the piece looks once its main colour has been changed: shades of the main one
// change with it, everything else keeps its own.
export function recoloured(color, main, wanted) {
  if (!/^#[0-9a-f]{6}$/i.test(color) || !/^#[0-9a-f]{6}$/i.test(wanted || '')) return color;
  const c = channels(color),
    m = channels(main),
    light = (rgb) => rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11,
    k = light(c) / Math.max(1, light(m));
  if (k < 0.55 || k > 1.6 || c.some((v, i) => Math.abs(v - m[i] * k) > 22)) return color;
  return hex(channels(wanted).map((v) => v * k));
}

// Adds a copy of `kind` to a scene as object `obj` ({ id, pos, turn, scale, props }), using `add`
// (shape, position, size, colour, rest) for each part and `block` for each solid footprint.
// Returns whether the piece exists.
export function placePiece(kind, obj, { hideRoofs = false, fit = null, add, block }) {
  const garden = !!obj.props?.garden,
    template = pieceTemplate(kind, garden ? '+garden' : '');
  if (!template) return false;
  const { pos = [0, 0, 0], turn = 0, props = {} } = obj,
    stretch = fit ? fit.map((v, i) => v / template.size[i]) : [1, 1, 1],
    scale = scaleOf(obj.scale || 1).map((v, i) => v * stretch[i]),
    c = Math.cos(turn),
    s = Math.sin(turn),
    main = props.color && mainColour(template);
  for (const {
    pos: at,
    size,
    rotation,
    opened,
    isDoor,
    isRoof,
    color,
    shape,
    ...rest
  } of template.parts) {
    if (isRoof && hideRoofs) continue;
    const stands = (isDoor && props.doorOpen && opened) || { pos: at, rotation },
      [x, y, z] = stands.pos.map((v, i) => v * scale[i]),
      grown = growth(stands.rotation, scale);
    add(
      shape,
      [pos[0] + x * c + z * s, pos[1] + y, pos[2] + z * c - x * s],
      size.map((v, i) => v * grown[i]),
      main ? recoloured(color, main, props.color) : color,
      {
        ...rest,
        ...(isRoof && { isRoof }),
        rotation: turnRotation(stands.rotation, turn),
      },
    );
  }
  for (const k of template.colliders) {
    const x = k.x * scale[0],
      z = k.z * scale[2],
      w = k.w * scale[0],
      d = k.d * scale[2];
    block({
      x: pos[0] + x * c + z * s,
      z: pos[2] + z * c - x * s,
      w: Math.abs(c) * w + Math.abs(s) * d,
      d: Math.abs(s) * w + Math.abs(c) * d,
    });
  }
  return true;
}
// How much each side of a part grows when the piece is stretched: exact for parts square to it.
function growth([rx, ry, rz], [sx, sy, sz]) {
  if (sx === sy && sy === sz) return [sx, sx, sx];
  const cx = Math.cos(rx),
    x = Math.sin(rx),
    cy = Math.cos(ry),
    y = Math.sin(ry),
    cz = Math.cos(rz),
    z = Math.sin(rz);
  return [
    Math.hypot(cy * cz * sx, cy * z * sy, y * sz),
    Math.hypot((x * y * cz - cx * z) * sx, (x * y * z + cx * cz) * sy, x * cy * sz),
    Math.hypot((cx * y * cz + x * z) * sx, (cx * y * z - x * cz) * sy, cx * cy * sz),
  ];
}

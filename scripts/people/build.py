"""Builds the game's people: public/models/people/<Name>.glb and the lighter <Name>-low.glb.

  blender -b --factory-startup --python scripts/people/build.py -- <makehuman data> <packs> <out> [names]

Blender is used for its picture formats and for thinning the light versions; the shapes come from
the CC0 files read by body.py, put together as cast.py says.
"""
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pictures as pic
from body import Fitted, Library
from cast import CAST, EXPRESSIONS
from glb import Glb, quaternion
from skeleton import BONES, INDEX, NAMES, PREFIX, REST, rest_pose, skin_weights, to_rest

SKIN_VERTS = 13380
CREDIT = 'CC0. Made from MakeHuman community assets (CC0).'


# ---- Pieces of mesh ------------------------------------------------------------------------------
class Piece:
    """A part of a person: corners made separate where their texture coordinates differ."""

    def __init__(self, name, points, normals, uv, tris, weights, morphs=None, material=None):
        self.name, self.points, self.normals, self.uv = name, points, normals, uv
        self.tris, self.weights, self.morphs = tris, weights, morphs or {}
        self.material = material


def triangles(mesh, keep=None):
    """(corner vertices, corner texture coordinates) of its triangles, n x 3 each. Quads are cut
    along their shorter diagonal."""
    v, t = [], []
    for i, (face, uv) in enumerate(zip(mesh.faces, mesh.face_uvs)):
        if keep is not None and not keep[i]:
            continue
        if len(face) == 4:
            p = mesh.verts[face]
            first = np.sum((p[0] - p[2]) ** 2) <= np.sum((p[1] - p[3]) ** 2)
            cuts = ((0, 1, 2), (0, 2, 3)) if first else ((0, 1, 3), (1, 2, 3))
        else:
            cuts = [(0, k, k + 1) for k in range(1, len(face) - 1)]
        for c in cuts:
            v.append([face[k] for k in c])
            t.append([uv[k] for k in c])
    return np.array(v, int).reshape(-1, 3), np.array(t, int).reshape(-1, 3)


def vertex_normals(points, tris):
    n = np.zeros_like(points)
    a, b, c = points[tris[:, 0]], points[tris[:, 1]], points[tris[:, 2]]
    face = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def parts_of(mesh):
    """Which separate part of the mesh each vertex is in, numbered from the largest."""
    parent = np.arange(len(mesh.verts))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for face in mesh.faces:
        r = find(face[0])
        for k in face[1:]:
            parent[find(k)] = r
    roots = np.array([find(i) for i in range(len(parent))])
    names, counts = np.unique(roots, return_counts=True)
    order = names[np.argsort(-counts, kind='stable')]
    rank = {r: i for i, r in enumerate(order)}
    return np.array([rank[r] for r in roots])


# ---- A person ------------------------------------------------------------------------------------
class Person:
    def __init__(self, library, name, spec):
        self.library, self.name, self.spec = library, name, spec
        verts = library.shape(**spec['body'])
        for target, amount in spec.get('face', {}).items():
            # A star stands for the left and the right one.
            for name in ([target.replace('*', s) for s in ('l-', 'r-')] if '*' in target else [target]):
                verts += library.target(name) * amount
        self.verts = verts
        # The cloth of their trousers, for shoes to go up inside.
        self.trousers = None
        self.skin = skin_weights(library)
        self.at, self.turns, self.rest = rest_pose(library, verts)
        self.expressions = {}
        for expression, mix in EXPRESSIONS.items():
            moved = np.zeros_like(verts)
            for path, amount in mix.items():
                moved += library.target_file(os.path.join(library.packs, path)) * amount
            self.expressions[expression] = moved
        # Nobody's resting face is quite blank: a trace of a smile, and brows at ease.
        for expression, amount in spec.get('calm', {'smile': 0.3, 'browUp': 0.22}).items():
            verts += self.expressions[expression] * amount
        self.pieces = []
        self.worn, self.hidden = [], set()

    def add(self, name, mesh, points, weights, keep=None, morphs=None, picture=None, rest=None, **material):
        """Puts a mesh, as modelled on this body, into the rest pose as one of its pieces. picture:
        a function of (uv triangles) giving (pictures, new uv triangles)."""
        tris, corners = triangles(mesh, keep)
        whole, _ = triangles(mesh)
        normals = vertex_normals(points, whole)
        used = np.unique(tris)
        moved = {k: m for k, m in (morphs or {}).items() if np.abs(m[used]).max() > 1e-3}
        at, turned, _ = to_rest(points, weights, self.at, self.turns, self.rest, [normals, *moved.values()])
        normal = turned[0] / np.maximum(np.linalg.norm(turned[0], axis=1, keepdims=True), 1e-9)
        uv = mesh.uvs[corners]
        looks, uv = picture(uv, tris) if picture else ({}, uv)
        # One corner for each different pairing of a point and a texture coordinate.
        key = np.concatenate([tris.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 16384)], 1)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        point = tris.reshape(-1)[first]
        self.pieces.append(
            Piece(
                name,
                at[point],
                normal[point],
                uv.reshape(-1, 2)[first],
                back.reshape(-1, 3),
                weights[point],
                {k: v[point] for k, v in zip(moved, turned[1:])},
                {'name': name, **looks, **material},
            )
        )

    def fitted_weights(self, fitted):
        shares = np.clip(fitted.shares, 0, None)
        shares /= np.maximum(shares.sum(1, keepdims=True), 1e-9)
        return np.einsum('ij,ijk->ik', shares, self.skin[fitted.tie])


# ---- Clothes -------------------------------------------------------------------------------------
def shift_uv(uv, box):
    return (uv - box[0]) / (box[1] - box[0])


FOOTWEAR = re.compile('Shoe|Sneaker|Heel|Sock')


def into_trousers(person, mesh, points, keep):
    """Shoes go up inside the trouser legs: what is well inside is left out, and the collar of the
    shoe is drawn in towards the ankle where it would come through the cloth."""
    points = points.copy()
    leg = np.where(points[:, 0] > 0, 1, -1)

    def cloth(y_off):
        # How far out from the middle of the leg the cloth is, at each point's height and bearing.
        out, far = np.full(len(points), np.inf), np.zeros(len(points))
        for i, p in enumerate(points):
            ankle, knee = person.at['LeftFoot'], person.at['LeftLeg']
            y = p[1] + y_off
            k = (y - ankle[1]) / (knee[1] - ankle[1])
            middle = ankle + (knee - ankle) * k
            middle = np.array([middle[0] * leg[i], y, middle[2]])
            way = np.array([p[0] - middle[0], 0, p[2] - middle[2]])
            far[i] = np.linalg.norm(way)
            if far[i] < 1e-4:
                continue
            hit = person.trousers.ray_cast(Vector(middle), Vector(way / far[i]), 2.5)
            if hit[0] is not None:
                out[i] = hit[3]
        return out, far

    here, far = cloth(0)
    below, _ = cloth(-0.3)
    covered = np.isfinite(here) & (far < here + 0.3)
    deep = covered & np.isfinite(below)
    # Drawn in, less and less below the hem, so that the shoe keeps its shape.
    pull = np.where(covered, np.minimum(1, (here - 0.12) / np.maximum(far, 1e-4)), 1)
    near = pull.copy()
    for _ in range(4):
        spread = near.copy()
        for f in mesh.faces:
            spread[f] = np.minimum(spread[f], 1 - (1 - near[f].min()) * 0.6)
        near = np.where(covered, near, spread)
    ankle, knee = person.at['LeftFoot'], person.at['LeftLeg']
    k = ((points[:, 1] - ankle[1]) / (knee[1] - ankle[1]))[:, None]
    middle = ankle + (knee - ankle) * k
    middle[:, 0] *= leg
    points[:, [0, 2]] = middle[:, [0, 2]] + (points - middle)[:, [0, 2]] * near[:, None]
    return points, keep & ~np.array([deep[f].all() for f in mesh.faces])


def hemmed(person, mesh, points, keep, over=0.3):
    """Long trousers end on the shoes, just below the ankle, not on the ground."""
    ankle, knee = person.at['LeftFoot'][1], person.at['LeftLeg'][1]
    hem = points[np.unique([c for f, k in zip(mesh.faces, keep) if k for c in f]), 1].min()
    k = np.clip((knee - points[:, 1]) / (knee - hem), 0, 1)
    return points + np.stack([k * 0, k * k * (3 - 2 * k) * max(0, ankle - over - hem), k * 0], 1)


def lengthen(person, mesh, points, keep, much):
    """Lets the hem of a top down by this much, over whatever is worn below it."""
    used = np.unique([c for f, k in zip(mesh.faces, keep) if k for c in f])
    middle = np.abs(points[:, 0]) < np.abs(person.at['LeftArm'][0]) * 1.05
    hem = points[used][middle[used], 1].min()
    k = np.clip(1 - (points[:, 1] - hem) / (much * 3.5), 0, 1) * middle
    k = k * k * (3 - 2 * k)
    points = points.copy()
    points[:, 1] -= much * k
    # Wider hips need a wider hem.
    skin = BVHTree.FromPolygons(person.verts.tolist(), person.library.base.faces)
    for i in np.nonzero(k > 0)[0]:
        place, normal, _, _ = skin.find_nearest(Vector(points[i]))
        out = (Vector(points[i]) - place).dot(normal)
        room = 0.2
        if out < room:
            points[i] += np.array(normal) * (room - out) * min(1, k[i] * 3)
    return points


def garment(person, spec):
    library = person.library
    fitted = Fitted(library.pack(*spec['from']))
    mesh, points = fitted.mesh, fitted.fit(person.verts)
    weights = person.fitted_weights(fitted)
    keep = chosen(fitted, spec)
    if spec.get('cut'):
        # Legs or sleeves cut to length: everything past the plane goes.
        axis, limit = spec['cut']
        middle = np.array([mesh.verts[f][:, axis].mean() for f in mesh.faces])
        keep &= middle > limit
    if spec.get('out'):
        whole, _ = triangles(mesh)
        points = points + vertex_normals(points, whole) * spec['out']
    if spec.get('longer'):
        points = lengthen(person, mesh, points, keep, spec['longer'])
    if spec['piece'] == 'Pants':
        points = hemmed(person, mesh, points, keep)
    if person.trousers and re.search('Shoe|Sneaker|Heel', spec['piece']):
        points, keep = into_trousers(person, mesh, points, keep)
    else:
        points, keep = tuck(person, mesh, points, keep, spec['from'])
    size, colour = spec.get('size', 1024), spec.get('colour')

    def picture(uv, tris):
        flat = uv.reshape(-1, 2)
        if flat.min() < -0.01 or flat.max() > 1.01:
            # A cloth that repeats: laid once over the whole piece.
            box = np.array([flat.min(0), flat.max(0)])
        else:
            pad = 6 / 1024
            box = np.array([np.maximum(flat.min(0) - pad, 0), np.minimum(flat.max(0) + pad, 1)])
        span = box[1] - box[0]
        aspect = span[0] / span[1]
        w, h = (size, max(128, round(size / aspect / 64) * 64)) if aspect >= 1 else (max(128, round(size * aspect / 64) * 64), size)
        placed = shift_uv(uv, box)
        mask = pic.covered(placed, (w, h))
        crop = lambda path, data=False: pic.resize(
            window(pic.load(path, data=data), box), w, h
        )
        diffuse = fitted.picture('diffuseTexture')
        source = crop(diffuse)[..., :3] if diffuse else np.ones((h, w, 3), 'float32')
        shade = fitted.picture('aomapTexture')
        shade = crop(shade, True)[..., 0] if shade else None
        made = spec.get('make', dyed)(source, mask, colour, shade, spec, (w, h, span))
        looks = {'colour': pic.spread(made.astype('float32'), mask), 'quality': spec.get('quality', 78)}
        bump = fitted.picture('normalmapTexture') if spec.get('normal', True) else None
        if bump:
            n = pic.resize(window(pic.load(bump, data=True), box), w // 2, h // 2)[..., :3]
            looks['normal'] = n
        if spec.get('folds'):
            n = looks.get('normal')
            n = np.dstack([np.full((h // 2, w // 2, 2), 0.5), np.ones((h // 2, w // 2))]) if n is None else n
            dx, dy = folds(w // 2, h // 2, spec['folds'])
            n = n * 2 - 1
            n = np.stack([n[..., 0] - dx, n[..., 1] - dy, n[..., 2]], 2)
            looks['normal'] = (n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5).astype('float32')
        return looks, placed

    person.add(spec['piece'], mesh, points, weights, keep, picture=picture, rough=spec.get('rough', 0.86), sides=spec.get('sides', 2))
    person.worn.append((spec['from'], BVHTree.FromPolygons(points.tolist(), [f for f, k in zip(mesh.faces, keep) if k])))
    if re.search('Pants', spec['piece']):
        person.trousers = person.worn[-1][1]
    if FOOTWEAR.search(spec['piece']):
        # Shoes fit so closely that what they hide is listed with them.
        person.hidden |= fitted.hidden


def cover(person, points, normals, reach, inside=0.3, apart=None):
    """How far out from each point the nearest clothing over it is (infinite if there is none),
    looking from a little under the surface, as cloth may cut through what it should cover."""
    out = np.full(len(points), np.inf)
    for i, (p, n) in enumerate(zip(points - normals * inside, normals)):
        for source, tree in person.worn:
            if source == apart:
                continue
            hit = tree.ray_cast(Vector(p), Vector(n), reach + inside)
            if hit[0] is not None:
                out[i] = min(out[i], hit[3] - inside)
    return out


def tuck(person, mesh, points, keep, source, gap=0.08):
    """Clothes are put on from the outside in: this one goes under those already worn. What they
    cover is drawn in below them, and dropped where it is well out of sight. (Clothes from the same
    set already fit each other.)"""
    if not person.worn:
        return points, keep
    whole, _ = triangles(mesh)
    normals = vertex_normals(points, whole)
    over = cover(person, points, normals, 0.7, apart=source)
    under = np.isfinite(over)
    points = points.copy()
    points[under] += normals[under] * np.minimum(0, over[under] - gap)[:, None]
    # A row of covered faces stays at each edge, so that no gap opens when the body bends.
    near = ~under
    for _ in range(3):
        edge = near.copy()
        for f in mesh.faces:
            if near[f].any():
                edge[f] = True
        near = edge
    return points, keep & np.array([near[f].any() for f in mesh.faces])


def chosen(fitted, spec):
    """Which faces of a set of clothes make this one garment: some of its separate parts (numbered
    from the largest), the part a picture of the set calls the jacket, or what is above or below
    the belt."""
    mesh, parts = fitted.mesh, spec.get('parts')
    ranks = parts_of(mesh)[[f[0] for f in mesh.faces]]
    if parts == 'rest':
        return ~np.isin(ranks, spec['but'])
    if parts is not None:
        return np.isin(ranks, parts)
    if spec.get('pick'):
        wanted = np.zeros(len(ranks), bool)
        for r in np.unique(ranks):
            v = fitted.mesh.verts[np.unique([c for f, k in zip(mesh.faces, ranks) if k == r for c in f])]
            low, high, wide = v[:, 1].min(), v[:, 1].max(), np.ptp(v[:, 0])
            what = 'bottom' if low < -2.5 else 'suit' if wide > 4 or (high < 2.2 and wide < 1) else 'shirt'
            if high - low < 0.35 and np.abs(v[:, 0]).max() < 0.35 and v[:, 1].mean() > 3.8:
                what = 'none'  # the buttons of the shirt under a jacket
            wanted[ranks == r] = what == spec['pick']
        return wanted
    if spec.get('split'):
        side, limit = spec['split']
        ids = islands(np.array([f[:3] for f in mesh.face_uvs]))
        height = np.array([mesh.verts[f][:, 1].mean() for f in mesh.faces])
        above = np.zeros(len(ids), bool)
        for n in np.unique(ids):
            above[ids == n] = height[ids == n].mean() > limit
        return above if side == 'above' else ~above
    return np.ones(len(ranks), bool)


def folds(w, h, amount):
    """The soft creases of cloth that has been worn, as (x, y) leanings of its surface."""
    v, u = np.mgrid[0:h, 0:w].astype('float32')
    height = np.zeros((h, w), 'float32')
    for size, k in ((26, 1.0), (13, 0.45)):
        # Noise stretched along slanting lines, and sharpened into ridges.
        noise = NOISE.random((h, w, 1), 'float32') - 0.5
        noise = pic.blur(noise, size // 2)[..., 0]
        noise /= noise.std()
        slant = pic.blur(NOISE.random((h, w, 1), 'float32') - 0.5, 40)[..., 0]
        slant /= slant.std()
        rows = (v + noise * 7 + u * 0.35 + slant * 22).astype(int) % h
        along = pic.blur(np.take_along_axis(noise, rows, 0)[..., None], size // 3)[..., 0]
        height += k * np.exp(-((along / 0.55) ** 2)) * size / 26
    height = pic.blur(height[..., None], 2)[..., 0]
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * amount * 2.2
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * amount * 2.2
    return dx, dy


def window(picture, box):
    """The part of a picture inside a box of texture coordinates (repeating past its edges)."""
    h, w = picture.shape[:2]
    x0, x1 = int(np.floor(box[0][0] * w)), max(int(np.ceil(box[1][0] * w)), 1)
    y0, y1 = int(np.floor(box[0][1] * h)), max(int(np.ceil(box[1][1] * h)), 1)
    if x0 >= 0 and y0 >= 0 and x1 <= w and y1 <= h:
        return picture[y0:y1, x0:x1]
    step = max(1, (x1 - x0) // 2048)
    return picture[np.arange(y0, y1, step) % h][:, np.arange(x0, x1, step) % w]


NOISE = np.random.default_rng(7)


def weave(w, h, amount=0.05, threads=2):
    """The fine unevenness of cloth."""
    rough = NOISE.random((h, w), 'float32') - 0.5
    lines = np.sin(np.arange(h) * np.pi / threads)[:, None] * np.sin(np.arange(w) * np.pi / threads)
    return 1 + amount * (rough + 0.35 * lines.astype('float32'))


def dyed(source, mask, colour, shade, spec, _):
    """The garment's own folds and wear, in a new colour (or its own, if none is given)."""
    if colour is None:
        return source
    value = pic.light(source)
    middle = np.median(value[mask]) or 1
    folds = np.clip(value / middle, 0.35, 1.7) ** spec.get('contrast', 0.8)
    return np.clip(pic.rgb(colour) * folds[..., None], 0, 1)


def plain(source, mask, colour, shade, spec, _):
    """Flat cloth: only the shading of its folds, and a weave."""
    h, w = mask.shape
    dark = np.ones((h, w), 'float32') if shade is None else 0.45 + 0.55 * shade
    cloth = np.broadcast_to(pic.rgb(colour), (h, w, 3)) * weave(w, h)[..., None]
    v = np.arange(h) / h
    for at, wide, tint in spec.get('bands', []):
        cloth = np.where((np.abs(v - at) < wide)[:, None, None], pic.rgb(tint), cloth)
    if spec.get('stripes'):
        tint, count, wide = spec['stripes']
        cloth = np.where((np.mod(v * count, 1) < wide)[:, None, None], pic.rgb(tint), cloth)
    if spec.get('checks'):
        tint, count = spec['checks']
        u = np.arange(w) / w
        across, along = np.mod(u * count, 1) < 0.28, np.mod(v * count * h / w, 1) < 0.28
        k = (across[None, :].astype('float32') + along[:, None]) * 0.42
        cloth = cloth * (1 - k[..., None]) + pic.rgb(tint) * k[..., None]
    return np.clip(cloth * dark[..., None], 0, 1)


MAKERS = {'plain': plain, 'dyed': dyed}


# ---- Skin ----------------------------------------------------------------------------------------
FACE = np.array([[0.775, 0.36], [0.965, 0.66]])  # the front of the face in the body's own layout


def islands(corners):
    """Which island of texture each triangle is in."""
    n = corners.max() + 1
    parent = np.arange(n)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for t in corners:
        r = find(t[0])
        parent[find(t[1])] = r
        parent[find(t[2])] = r
    return np.array([find(t[0]) for t in corners])


def pack(boxes, wanted, size):
    """Places boxes (w, h in pixels at full scale) in a square, shrinking all until they fit."""
    k = 1.0
    order = np.argsort([-h for _, h in boxes])
    while True:
        x = y = row = 0
        places = [None] * len(boxes)
        for i in order:
            w, h = (max(4, int(np.ceil(s * k * wanted[i]))) + 8 for s in boxes[i])
            if x + w > size:
                x, y, row = 0, y + row, 0
            places[i] = (x + 4, y + 4, w - 8, h - 8)
            x, row = x + w, max(row, h)
        if y + row <= size and all(p[0] + p[2] <= size for p in places):
            return places
        k *= 0.98


def skin_piece(person, size):
    library, spec = person.library, person.spec['skin']
    mesh = library.base
    groups = np.array([g == 'body' for g in mesh.groups])
    # Skin that clothes cover is left out (never on the head or hands).
    whole, _ = triangles(mesh)
    normals = vertex_normals(person.verts, whole)
    bare = person.skin[:, [INDEX[n] for n in NAMES if 'Hand' in n or n == 'Head']].sum(1) > 0.5
    rows = np.nonzero(~bare[:SKIN_VERTS])[0]
    hidden = np.zeros(len(person.verts), bool)
    hidden[rows] = np.isfinite(cover(person, person.verts[rows], normals[rows], 0.75, 0.12))
    hidden[[v for v in person.hidden if v < SKIN_VERTS]] = True
    shown = np.array([not hidden[f].all() for f in mesh.faces]) & groups
    # A little more than can be seen, for when sleeves and collars shift.
    edge = np.zeros(len(person.verts), bool)
    for f, s in zip(mesh.faces, shown):
        if s:
            edge[f] = True
    keep = groups & np.array([edge[f].any() for f in mesh.faces])
    # Drawn in under the clothes, so that none of it shows through them.
    points = person.verts.copy()
    points[hidden] -= normals[hidden] * 0.07
    where = library.pack(*(person.spec.get('skin_file') or spec['from']))
    if os.path.isdir(where):
        where = os.path.join(where, next(f for f in sorted(os.listdir(where)) if f.endswith('.png')))
    source = pic.load(where)[..., :3]
    if source.shape[1] != 2048:
        source = pic.resize(source, 2048, 2048)
    source = tone(source, spec)

    def picture(uv, tris):
        middle = uv.mean(1)
        # The front of the face keeps the most detail, then the hands and the rest of the head.
        front = np.all((middle > FACE[0]) & (middle < FACE[1]), 1)
        ids = islands(corner_ids(uv))
        ids = np.where(front, -1, ids)
        names = [n for n in np.unique(ids)]
        boxes, wanted, bounds = [], [], []
        for n in names:
            own = uv[ids == n].reshape(-1, 2)
            lo, hi = own.min(0), own.max(0)
            bounds.append((lo, hi))
            boxes.append((hi - lo) * 2048)
            centre = (lo + hi) / 2
            head = centre[0] > 0.63 and centre[1] > 0.14
            hand = centre[1] < 0.2 and 0.36 < centre[0] < 0.77
            wanted.append(1.6 if n == -1 else 0.55 if head else 0.5 if hand else 0.3)
        places = pack(boxes, wanted, size)
        out = np.zeros((size, size, 3), 'float32')
        new, solid = uv.copy(), np.zeros((size, size), bool)
        for n, (lo, hi), (x, y, w, h) in zip(names, bounds, places):
            v, u = np.mgrid[-4 : h + 4, -4 : w + 4]
            su, sv = lo[0] + (u + 0.5) / w * (hi[0] - lo[0]), lo[1] + (v + 0.5) / h * (hi[1] - lo[1])
            big = source if n == -1 else half(source)
            out[y - 4 : y + h + 4, x - 4 : x + w + 4] = pic.sample(big, su, sv)
            here = ids == n
            new[here] = (np.array([x, y]) + (uv[here] - lo) / (hi - lo) * [w, h]) / size
        solid = pic.covered(new, (size, size))
        # Painted on: the roots of the hair, and stubble.
        grain = NOISE.random((size, size), 'float32')
        for values, colour, strength, bristle in marks(person):
            k = pic.paint(new, values[tris], (size, size)) * strength
            k = k * (1 - bristle + bristle * 2 * (grain > 0.5))
            out = out * (1 - k[..., None]) + pic.rgb(colour) * k[..., None]
        # Fine pores, which the pictures are too coarse to show.
        value = pic.light(out)
        fine = value - pic.blur(value[..., None], 5)[..., 0]
        pores = NOISE.random((size, size), 'float32') - 0.5
        pores = pores - pic.blur(pores[..., None], 1)[..., 0]
        bump = pic.normals(fine * 0.4 + pores * 0.02, 5.0)
        out = out * (1 + pores[..., None] * 0.05)
        return (
            {'colour': pic.spread(np.clip(out, 0, 1), solid, 6), 'normal': bump, 'quality': 84},
            new,
        )

    person.add(
        'Body', mesh, points, person.skin, keep, person.expressions, picture, rough=0.6, sides=1
    )


def marks(person):
    """What is painted into the skin: (how much at each vertex, colour, strength, bristliness)."""
    spec, verts, made = person.spec, person.verts, []
    smooth = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    if spec.get('hair'):
        # Skin right under hair takes some of its colour, so that its edge thins out into roots.
        fitted = Fitted(person.library.pack(*spec['hair']['from']))
        tree = BVHTree.FromPolygons(fitted.fit(verts).tolist(), fitted.mesh.faces)
        whole, _ = triangles(person.library.base)
        normals = vertex_normals(verts, whole)
        above = person.at['Head'][1]
        roots = np.zeros(len(verts))
        for i in np.nonzero(person.skin[:SKIN_VERTS, INDEX['Head']] > 0.5)[0]:
            if verts[i, 1] > above and tree.ray_cast(Vector(verts[i] - normals[i] * 0.05), Vector(normals[i]), 0.55)[0] is not None:
                roots[i] = 1
        # Never on the face itself, where a fringe only hangs over it.
        eye = person.at['LeftEye']
        face = (verts[:, 2] > eye[2] - 0.55) & (verts[:, 1] < eye[1] + 0.42)
        roots[face] = 0
        for _ in range(2):
            total, count = roots.copy(), np.ones(len(roots))
            for a, c in ((0, 1), (1, 2), (2, 0)):
                np.add.at(total, whole[:, a], roots[whole[:, c]])
                np.add.at(count, whole[:, a], 1)
            roots = total / count
        made.append((roots, spec['hair']['colour'], 0.72, 0.25))
    if spec.get('stubble'):
        eye = person.at['LeftEye']
        mouth = mouth_of(person)
        x, y, z = verts.T
        side = np.abs(x)
        # From the nose down to the throat, back along the jaw to just before the ears.
        low = smooth(mouth[1] - 0.82, mouth[1] - 0.52, y)
        top = 1 - smooth(mouth[1] + 0.12 + side * 0.32, mouth[1] + 0.3 + side * 0.5, y)
        back = smooth(eye[2] - 1.15, eye[2] - 0.85, z)
        lips = 1 - np.exp(-((side / 0.33) ** 4) - ((y - mouth[1]) / 0.12) ** 2 * 1.6)
        cheek = 1 - smooth(0.35, 0.62, side) * smooth(mouth[1] - 0.25, mouth[1] + 0.05, y) * smooth(eye[2] - 0.55, eye[2] - 0.3, z) * 0.75
        colour = spec['hair']['colour'] if spec.get('hair') else '#2a2019'
        # On the face, not down the neck.
        face = smooth(0.4, 0.85, person.skin[: len(verts), INDEX['Head']])
        made.append((low * top * back * lips * cheek * face, colour, spec['stubble'], 0.55))
    return made


def mouth_of(person):
    """The middle of the mouth: between the lips' own joints."""
    names = [n for n in person.library.joints if n.startswith('oris') and n.endswith('____tail')]
    return np.mean([person.library.joint(person.verts, n) for n in names], 0)


def corner_ids(uv):
    flat = np.round(uv.reshape(-1, 2) * 1e5).astype(np.int64)
    _, back = np.unique(flat, axis=0, return_inverse=True)
    return back.reshape(-1, 3)


_half = {}


def half(picture):
    key = id(picture)
    if key not in _half:
        _half.clear()
        _half[key] = pic.resize(picture, picture.shape[1] // 2, picture.shape[0] // 2)
    return _half[key]


def tone(source, spec):
    """The skin a little lighter, darker or warmer, as asked."""
    if spec.get('tone'):
        want = pic.rgb(spec['tone'])
        # The cheek's colour becomes the one asked for; lips and shadows go with it.
        cheek = lambda v: source[int(v * 2048) : int((v + 0.02) * 2048), int(0.875 * 2048) : int(0.895 * 2048)]
        now = (cheek(0.535).mean((0, 1)) + cheek(0.425).mean((0, 1))) / 2
        # Highlights are drawn in rather than cut off, so that pale parts keep their shape.
        source = source * (want / now)
        source = np.where(source > 0.85, 0.85 + 0.15 * np.tanh((source - 0.85) / 0.15), source)
    return np.clip(source, 0, 1)


# ---- Eyes, teeth, lashes, brows, hair ------------------------------------------------------------
def eyes_piece(person):
    """Eyes, teeth and tongue as one piece with one picture."""
    library, spec = person.library, person.spec
    sys_pack = 'makehuman_system_assets'
    items = [
        (Fitted(library.pack(sys_pack, 'eyes/low-poly/low-poly.mhclo')), library.pack(sys_pack, f"eyes/materials/{spec['eyes']}_eye.png"), (0, 0, 0.5, 1)),
        (Fitted(library.pack(sys_pack, 'teeth/teeth_base/teeth_base.mhclo')), None, (0.5, 0.5, 0.5, 0.5)),
        (Fitted(library.pack(sys_pack, 'tongue/tongue01/tongue01.mhclo')), None, (0.5, 0, 0.5, 0.5)),
    ]
    sheet = np.zeros((512, 1024, 3), 'float32')
    for fitted, path, (x, y, w, h) in items:
        made = pic.resize(pic.load(path or fitted.picture()), int(w * 1024), int(h * 512))
        ground = np.array([0.93, 0.91, 0.89]) if path else np.array([0.75, 0.4, 0.38])
        a = made[..., 3:4]
        made = made[..., :3] * a + ground * (1 - a)
        if path:
            # Real eyes sit in the shade of their lids, and their colour is never that strong.
            grey = pic.light(made)[..., None]
            made = (grey + (made - grey) * 0.62) * 0.8
        sheet[int(y * 512) : int((y + h) * 512), int(x * 1024) : int((x + w) * 1024)] = made
    for i, (fitted, path, (x, y, w, h)) in enumerate(items):
        points = fitted.fit(person.verts)
        weights = person.fitted_weights(fitted)
        if path:
            # Each eye turns with its own bone alone.
            weights = np.zeros((len(points), len(NAMES)))
            left = points[:, 0] > 0
            weights[left, INDEX['LeftEye']] = weights[~left, INDEX['RightEye']] = 1
        else:
            weights = np.zeros((len(points), len(NAMES)))
            weights[:, INDEX['Head']] = 1
        morphs = {} if path else {k: fitted.follow(m) for k, m in person.expressions.items()}
        place = lambda uv, tris, b=(x, y, w, h): ({}, np.clip(uv, 0, 1) * [b[2], b[3]] + [b[0], b[1]])
        person.add('Eyes', fitted.mesh, points, weights, None, morphs, place, rough=0.18, sides=1)
    merged = merge(person.pieces[-3:], 'Eyes')
    merged.material.update({'colour': sheet, 'quality': 85, 'rough': 0.22, 'sides': 1})
    person.pieces[-3:] = [merged]


def merge(pieces, name):
    keys = sorted({k for p in pieces for k in p.morphs})
    tris, base = [], 0
    for p in pieces:
        tris.append(p.tris + base)
        base += len(p.points)
    join = lambda f: np.concatenate([f(p) for p in pieces])
    return Piece(
        name,
        join(lambda p: p.points),
        join(lambda p: p.normals),
        join(lambda p: p.uv),
        np.concatenate(tris),
        join(lambda p: p.weights),
        {k: join(lambda p: p.morphs.get(k, np.zeros_like(p.points))) for k in keys},
        {'name': name},
    )


def strands_piece(person, name, spec, size, morphs=True):
    """Hair, brows or lashes: cards painted with strands, clear between them."""
    library = person.library
    fitted = Fitted(library.pack(*spec['from']))
    points = fitted.fit(person.verts)
    weights = person.fitted_weights(fitted)
    if name == 'Hair':
        # Only the head moves hair near the scalp; long hair lies on the neck and back lower down.
        weights = np.zeros((len(points), len(NAMES)))
        down = np.clip((person.at['Head'][1] - 0.15 - points[:, 1]) / 1.6, 0, 1) * spec.get('hang', 0.75)
        weights[:, INDEX['Head']] = 1 - down
        weights[:, INDEX['Neck']] = down * 0.45
        weights[:, INDEX['Spine2']] = down * 0.55
        if spec.get('grow'):
            centre = person.at['Head'] + [0, 1.0, 0.2]
            points = centre + (points - centre) * spec['grow']
    moved = {k: fitted.follow(m) for k, m in person.expressions.items()} if morphs else {}
    source = pic.load(spec['picture'] if spec.get('picture') else fitted.picture())
    if size and source.shape[1] > size:
        source = pic.resize(source, size, max(1, round(source.shape[0] * size / source.shape[1])))
    a = source[..., 3]
    colour = source[..., :3]
    if spec.get('colour'):
        value = pic.light(colour)
        lit = a > 0.5
        middle = np.percentile(value[lit], 60) if lit.any() else 1
        shine = np.clip(value / max(middle, 0.02), 0, 1.9) ** spec.get('contrast', 0.7)
        colour = np.clip(pic.rgb(spec['colour']) * (0.3 + 0.7 * shine[..., None]), 0, 1)
    colour = pic.spread(colour.astype('float32'), a > 0.3, 12)
    out = np.concatenate([colour, a[..., None]], 2)

    def picture(uv, tris):
        return {'colour': out, 'quality': 80, 'clear': spec.get('clear', 'BLEND')}, uv

    person.add(name, fitted.mesh, points, weights, None, moved, picture, rough=spec.get('rough', 0.55), sides=2)


# ---- Files ---------------------------------------------------------------------------------------
def thin(piece, share):
    """The piece with about `share` of its triangles, for people far away."""
    data = bpy.data.meshes.new('thin')
    data.from_pydata(piece.points.tolist(), [], piece.tris.tolist())
    layer = data.uv_layers.new(name='uv')
    layer.data.foreach_set('uv', piece.uv[piece.tris.reshape(-1)].astype('float32').ravel())
    thing = bpy.data.objects.new('thin', data)
    bpy.context.scene.collection.objects.link(thing)
    used = np.nonzero(piece.weights.max(0) > 0)[0]
    for b in used:
        group = thing.vertex_groups.new(name=NAMES[b])
        for v in np.nonzero(piece.weights[:, b] > 0.01)[0]:
            group.add([int(v)], float(piece.weights[v, b]), 'REPLACE')
    # Joined where only the texture parts them, so that no crack opens.
    weld = thing.modifiers.new('weld', 'WELD')
    weld.merge_threshold = 1e-5
    less = thing.modifiers.new('less', 'DECIMATE')
    less.ratio = share
    made = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    made.calc_loop_triangles()
    tris = np.array([t.vertices[:] for t in made.loop_triangles], int).reshape(-1, 3)
    loops = np.array([t.loops[:] for t in made.loop_triangles], int).reshape(-1, 3)
    points = np.array([v.co[:] for v in made.vertices]).reshape(-1, 3)
    uv = np.empty(len(made.loops) * 2, 'float32')
    made.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)[loops]
    weights = np.zeros((len(points), len(NAMES)))
    for i, v in enumerate(made.vertices):
        for g in v.groups:
            weights[i, used[g.group]] = g.weight
    weights /= np.maximum(weights.sum(1, keepdims=True), 1e-9)
    normals = vertex_normals(points, tris)
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(data)
    key = np.concatenate([tris.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 16384)], 1)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    point = tris.reshape(-1)[first]
    return Piece(piece.name, points[point], normals[point], uv.reshape(-1, 2)[first], back.reshape(-1, 3), weights[point], {}, piece.material)


CM = 10.0  # the body data is in decimetres


def write(person, pieces, path, smaller=1):
    glb = Glb(CREDIT)
    # The skeleton, under a root that turns centimetres into metres.
    lift = np.array([0, -person.ground, 0])
    root = glb.add('nodes', {'name': person.name, 'scale': [0.01] * 3, 'children': []})
    glb.doc['scenes'][0]['nodes'].append(root)
    joints = {}
    for name in NAMES:
        parent = BONES[name][0]
        turn = REST[name] if parent is None else REST[parent].T @ REST[name]
        place = person.rest[name] + lift if parent is None else REST[parent].T @ (person.rest[name] - person.rest[parent])
        joints[name] = glb.add('nodes', {'name': PREFIX + name, 'translation': [round(float(v) * CM, 4) for v in place], 'rotation': [round(float(v), 7) for v in quaternion(turn)]})
        above = root if parent is None else joints[parent]
        glb.doc['nodes'][above].setdefault('children', []).append(joints[name])
    inverse = np.zeros((len(NAMES), 4, 4), 'float32')
    for i, name in enumerate(NAMES):
        r = REST[name].T
        inverse[i, :3, :3] = r
        inverse[i, :3, 3] = -r @ (person.rest[name] + lift) * CM
        inverse[i, 3, 3] = 1
    skin = glb.add(
        'skins',
        {
            'joints': [joints[n] for n in NAMES],
            'skeleton': joints['Hips'],
            # (glTF's matrices run down their columns.)
            'inverseBindMatrices': glb.accessor(inverse.transpose(0, 2, 1).reshape(-1, 16)),
        },
    )
    total = 0
    for piece in pieces:
        looks = piece.material
        material = {
            'name': piece.name,
            'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': looks.get('rough', 0.8)},
        }
        for key, slot in (('colour', 'baseColorTexture'), ('normal', 'normalTexture')):
            if looks.get(key) is None or (key == 'normal' and smaller > 1):
                continue
            made = looks[key]
            if smaller > 1:
                made = pic.resize(made, max(64, made.shape[1] // smaller), max(64, made.shape[0] // smaller))
            raw = pic.encode(made, looks.get('quality', 80) if key == 'colour' else 78)
            texture = {'index': glb.picture(raw, piece.name + ('' if key == 'colour' else ' normal'))}
            if key == 'colour':
                material['pbrMetallicRoughness'][slot] = texture
            else:
                material[slot] = texture
        if looks.get('clear'):
            material['alphaMode'] = looks['clear']
            if looks['clear'] == 'MASK':
                material['alphaCutoff'] = 0.35
        if looks.get('sides', 1) == 2:
            material['doubleSided'] = True
        if piece.name == 'Body':
            material['extras'] = {'skin': clear_skin(person, piece)}
        order = np.argsort(-piece.weights, 1)[:, :4]
        share = np.take_along_axis(piece.weights, order, 1)
        share /= share.sum(1, keepdims=True)
        order[share <= 0] = 0
        uv = piece.uv.astype('float32').copy()
        uv[:, 1] = 1 - uv[:, 1]
        points = ((piece.points + lift) * CM).astype('float32')
        primitive = {
            'attributes': {
                'POSITION': glb.accessor(points, bounds=True, target=34962),
                'NORMAL': glb.accessor(piece.normals.astype('float32'), target=34962),
                'TEXCOORD_0': glb.accessor(uv, target=34962),
                'JOINTS_0': glb.accessor(order.astype('uint8'), target=34962),
                'WEIGHTS_0': glb.accessor(share.astype('float32'), target=34962),
            },
            'indices': glb.accessor(piece.tris.astype('uint16' if len(points) < 65535 else 'uint32').reshape(-1), target=34963),
            'material': glb.add('materials', material),
        }
        mesh = {'name': piece.name, 'primitives': [primitive]}
        if piece.morphs:
            primitive['targets'] = [{'POSITION': glb.sparse(m * CM, 0.004)} for m in piece.morphs.values()]
            mesh['extras'] = {'targetNames': list(piece.morphs)}
            mesh['weights'] = [0] * len(piece.morphs)
        # Under the same root as the bones, so that its points are centimetres there too.
        glb.doc['nodes'][root]['children'].append(
            glb.add('nodes', {'name': piece.name, 'mesh': glb.add('meshes', mesh), 'skin': skin})
        )
        total += len(piece.tris)
    size = glb.save(path)
    print(f'{os.path.basename(path)}: {total} triangles, {size / 1024:.0f} KB', flush=True)


def clear_skin(person, piece):
    """Where on the picture clear skin is, for the game to paint limbs with that clothes had hidden,
    and how light it is there: [u, v, lightness]. It is taken from the cheek, below the eye."""
    cheek = person.rest['LeftEye'] + np.array([0.1, -0.36, 0.1])
    at = piece.uv[np.argmin(((piece.points - cheek) ** 2).sum(1))]
    made = piece.material['colour']
    h, w = made.shape[:2]
    row, column = int(at[1] * h), int(at[0] * w)
    patch = made[max(0, row - 8) : row + 9, max(0, column - 8) : column + 9, :3].reshape(-1, 3)
    linear = np.where(patch <= 0.04045, patch / 12.92, ((patch + 0.055) / 1.055) ** 2.4)
    light = float((linear @ [0.2126, 0.7152, 0.0722]).mean())
    print('  cheek', person.spec['skin']['tone'], '#' + ''.join(f'{round(float(c) * 255):02x}' for c in patch.mean(0)), round(light, 3))
    return [round(float(at[0]), 4), round(1 - float(at[1]), 4), round(light, 4)]


def build(library, name, spec, out):
    person = Person(library, name, spec)
    # Listed as they are put on; made from the outside in, so that each layer fits under the next.
    for item in reversed(spec['clothes']):
        item = dict(item)
        before = len(person.pieces)
        if isinstance(item.get('make'), str):
            item['make'] = MAKERS[item['make']]
        garment(person, item)
        if item.get('thin'):
            person.pieces[before] = thin(person.pieces[before], item['thin'])
    skin_piece(person, 1024)
    # The soles stand on the ground, or bare feet do.
    person.ground = min(p.points[:, 1].min() for p in person.pieces)
    eyes_piece(person)
    if spec.get('brows'):
        strands_piece(person, 'Eyebrows', spec['brows'], 256)
    strands_piece(person, 'Eyelashes', spec.get('lashes') or {'from': ('makehuman_system_assets', 'eyelashes/eyelashes01/eyelashes01.mhclo'), 'clear': 'BLEND'}, 256)
    if spec.get('hair'):
        strands_piece(person, 'Hair', spec['hair'], 1024, morphs=False)
    if spec.get('beard'):
        strands_piece(person, 'Beard', spec['beard'], 512)
    write(person, person.pieces, os.path.join(out, name + '.glb'))
    light = []
    for piece in person.pieces:
        if piece.name in ('Eyelashes',):
            continue
        n = len(piece.tris)
        wanted = {'Body': 1500, 'Eyes': 160, 'Hair': 900, 'Shoes': 500, 'Eyebrows': 60}.get(piece.name, 900)
        light.append(thin(piece, min(1, wanted / n)) if n > wanted else piece)
    for piece in light:
        piece.morphs = {}
    write(person, light, os.path.join(out, name + '-low.glb'), smaller=2)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1 :]
    data, packs, out = args[:3]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    library = Library(data, packs)
    for name in args[3:] or CAST:
        build(library, name, CAST[name], out)

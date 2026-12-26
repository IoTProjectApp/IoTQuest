"""Reads the CC0 MakeHuman body data (base mesh, shape targets, joints, weights, fitted clothes).

This is our own reader for the published data files; none of MakeHuman's program is used. A body is
the base mesh moved by a weighted sum of "targets" (how each vertex shifts for an older face, a
broader back, a smile). Clothes, hair and eyes are fitted: each of their vertices is tied to three
vertices of the body, so they follow whatever shape it takes.
"""
import json
import os
import re
from functools import lru_cache

import numpy as np


class Mesh:
    """Quads or triangles with their own corners' texture coordinates."""

    def __init__(self, verts, faces, uvs, face_uvs, groups=None):
        self.verts, self.faces, self.uvs, self.face_uvs = verts, faces, uvs, face_uvs
        self.groups = groups or []


def read_obj(path):
    verts, uvs, faces, face_uvs, groups, group = [], [], [], [], [], ''
    with open(path) as file:
        for line in file:
            word = line.split()
            if not word:
                continue
            if word[0] == 'v':
                verts.append([float(x) for x in word[1:4]])
            elif word[0] == 'vt':
                uvs.append([float(x) for x in word[1:3]])
            elif word[0] == 'g':
                group = word[1] if len(word) > 1 else ''
            elif word[0] == 'f':
                corners = [w.split('/') for w in word[1:]]
                faces.append([int(c[0]) - 1 for c in corners])
                face_uvs.append([int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in corners])
                groups.append(group)
    return Mesh(np.array(verts), faces, np.array(uvs or [[0, 0]]), face_uvs, groups)


class Library:
    def __init__(self, data, packs):
        self.data, self.packs = data, packs
        self.base = read_obj(os.path.join(data, '3dobjs/base.obj'))
        skeleton = json.load(open(os.path.join(data, 'rigs/default.mhskel')))
        self.joints, self.rig = skeleton['joints'], skeleton['bones']
        self.weights = json.load(open(os.path.join(data, 'rigs/default_weights.mhw')))['weights']
        self.count = len(self.base.verts)

    @lru_cache(maxsize=None)
    def target_file(self, path):
        moved = np.zeros((self.count, 3))
        with open(path) as file:
            for line in file:
                word = line.split()
                if len(word) == 4 and word[0].isdigit():
                    moved[int(word[0])] = [float(x) for x in word[1:]]
        return moved

    def target(self, name):
        """A target by its path under targets/, such as 'nose/nose-hump-incr'."""
        return self.target_file(os.path.join(self.data, 'targets', name + '.target'))

    def pack(self, pack, *path):
        return os.path.join(self.packs, pack, 'files', *path)

    # ---- the whole body, from a few numbers between 0 and 1 -----------------------------------
    def shape(self, gender, age, muscle, weight, height, proportions=0.6, race=None, cup=None):
        """gender 1 is a man; age is in years; race weighs african, asian and caucasian faces."""
        t = (age - 1) / 48 if age < 25 else 0.5 + (age - 25) / 130
        ages = (
            {'child': max(0, 1 - (t - 0.1875) * 3.2), 'young': min(1, (t - 0.1875) * 3.2)}
            if t < 0.5
            else {'young': 1 - (t * 2 - 1), 'old': t * 2 - 1}
        )
        three = lambda v, noun: {
            'min' + noun: max(0, 1 - 2 * v),
            'average' + noun: 1 - abs(2 * v - 1),
            'max' + noun: max(0, 2 * v - 1),
        }
        genders = {'male': gender, 'female': 1 - gender}
        muscles, weights = three(muscle, 'muscle'), three(weight, 'weight')
        verts = self.base.verts.copy()
        mac = 'macrodetails/'
        for g, gw in genders.items():
            for a, aw in ages.items():
                if gw * aw <= 0:
                    continue
                for r, rw in (race or {'caucasian': 1}).items():
                    verts += self.target(f'{mac}{r}-{g}-{a}') * gw * aw * rw
                for m, mw in muscles.items():
                    for w, ww in weights.items():
                        k = gw * aw * mw * ww
                        if k <= 0:
                            continue
                        verts += self.target(f'{mac}universal-{g}-{a}-{m}-{w}') * k
                        tall = 'maxheight' if height > 0.5 else 'minheight'
                        verts += self.target(f'{mac}height/{g}-{a}-{m}-{w}-{tall}') * k * abs(
                            2 * height - 1
                        )
                        kind = 'ideal' if proportions > 0.5 else 'uncommon'
                        verts += self.target(
                            f'{mac}proportions/{g}-{a}-{m}-{w}-{kind}proportions'
                        ) * k * abs(2 * proportions - 1)
                        if g == 'female' and cup is not None and abs(cup - 0.5) > 0.01:
                            size = 'maxcup' if cup > 0.5 else 'mincup'
                            name = f'breast/{g}-{a}-{m}-{w}-{size}-averagefirmness'
                            verts += self.target(name) * k * abs(2 * cup - 1)
        return verts

    def joint(self, verts, name):
        return verts[self.joints[name]].mean(0)

    def bone(self, verts, name):
        b = self.rig[name]
        return self.joint(verts, b['head']), self.joint(verts, b['tail'])


class Fitted:
    """Something that follows the body: clothes, hair, eyes, lashes, teeth (.mhclo files)."""

    def __init__(self, path):
        self.folder, self.tie, self.offsets, self.shares = os.path.dirname(path), [], [], []
        self.scales, self.hidden, self.material, state = {}, set(), None, None
        with open(path) as file:
            for line in file:
                word = line.split()
                if not word or word[0].startswith('#'):
                    continue
                if word[0] in ('x_scale', 'y_scale', 'z_scale'):
                    self.scales['xyz'.index(word[0][0])] = (int(word[1]), int(word[2]), float(word[3]))
                elif word[0] == 'obj_file':
                    self.mesh = read_obj(os.path.join(self.folder, word[1]))
                elif word[0] == 'material':
                    self.material = os.path.join(self.folder, word[1])
                elif word[0] == 'verts':
                    state = 'verts'
                elif word[0] == 'delete_verts':
                    state = 'hidden'
                    word = word[1:]
                    if word:
                        self.hide(word)
                elif state == 'verts' and re.match(r'^\d+$', word[0]):
                    if len(word) == 1:
                        n = int(word[0])
                        self.tie.append([n, n, n])
                        self.shares.append([1, 0, 0])
                        self.offsets.append([0, 0, 0])
                    elif len(word) >= 6:
                        self.tie.append([int(x) for x in word[:3]])
                        self.shares.append([float(x) for x in word[3:6]])
                        self.offsets.append([float(x) for x in word[6:9]] if len(word) > 8 else [0] * 3)
                elif state == 'hidden':
                    self.hide(word)
        self.tie = np.array(self.tie)
        self.shares = np.array(self.shares, float)
        self.offsets = np.array(self.offsets, float)
        assert len(self.tie) == len(self.mesh.verts), path

    def hide(self, word):
        word = [w for w in ' '.join(word).replace('-', ' - ').split()]
        i = 0
        while i < len(word):
            if i + 2 < len(word) and word[i + 1] == '-':
                self.hidden.update(range(int(word[i]), int(word[i + 2]) + 1))
                i += 3
            else:
                if word[i].isdigit():
                    self.hidden.add(int(word[i]))
                i += 1

    def scale(self, verts):
        size = np.ones(3)
        for axis, (a, b, span) in self.scales.items():
            size[axis] = abs(verts[a][axis] - verts[b][axis]) / span
        return size

    def fit(self, verts):
        return np.einsum('ij,ijk->ik', self.shares, verts[self.tie]) + self.offsets * self.scale(verts)

    def follow(self, moved):
        """How far its vertices go when the body's move by `moved` (a facial expression)."""
        return np.einsum('ij,ijk->ik', self.shares, moved[self.tie])

    def picture(self, kind='diffuseTexture'):
        if not self.material or not os.path.exists(self.material):
            return None
        for line in open(self.material, errors='replace'):
            word = line.split(maxsplit=1)
            if len(word) == 2 and word[0] == kind:
                path = os.path.normpath(os.path.join(os.path.dirname(self.material), word[1].strip()))
                return path if os.path.exists(path) else None
        return None

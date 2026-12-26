"""Turns recorded human movement into clips for the game's skeleton.

The recordings are from the Carnegie Mellon University motion capture library (mocap.cs.cmu.edu),
free to use, in the BVH form made by B. Hahne, whose first frame is a T-pose facing +z: so each
bone's turn away from that pose carries straight over to our own rest pose.
"""
import numpy as np

from skeleton import BONES, NAMES, REST

SOURCE = {'Hips': 'Hips', 'Spine': 'LowerBack', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Neck1', 'Head': 'Head'}
for _side in ('Left', 'Right'):
    for _bone in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'):
        SOURCE[_side + _bone] = _side + _bone
MOVED = [n for n in NAMES if n in SOURCE]
FPS = 30


# ---- Turns as (n x 4) quaternions, x y z w ------------------------------------------------------
def q_mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack(
        [
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz,
        ],
        -1,
    )


def q_inv(q):
    return q * np.array([-1, -1, -1, 1])


def q_turn(q, v):
    u, w = q[..., :3], q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def q_axis(axis, angle):
    axis = np.asarray(axis, float)
    angle = np.asarray(angle, float)[..., None] / 2
    return np.concatenate([axis * np.sin(angle), np.cos(angle)], -1)


def q_mat(m):
    """Quaternions of turns given as matrices (... x 3 x 3)."""
    m = np.asarray(m)
    k = np.empty(m.shape[:-2] + (4, 4))
    xx, yy, zz = m[..., 0, 0], m[..., 1, 1], m[..., 2, 2]
    xy, xz, yz = m[..., 0, 1], m[..., 0, 2], m[..., 1, 2]
    yx, zx, zy = m[..., 1, 0], m[..., 2, 0], m[..., 2, 1]
    k[..., 0, :] = np.stack([xx - yy - zz, yx + xy, zx + xz, zy - yz], -1)
    k[..., 1, :] = np.stack([yx + xy, yy - xx - zz, zy + yz, xz - zx], -1)
    k[..., 2, :] = np.stack([zx + xz, zy + yz, zz - xx - yy, yx - xy], -1)
    k[..., 3, :] = np.stack([zy - yz, xz - zx, yx - xy, xx + yy + zz], -1)
    _, v = np.linalg.eigh(k)
    q = v[..., -1]
    return q * np.where(q[..., 3:] < 0, -1, 1)


def q_blend(a, b, t):
    """From a towards b by t (n), the short way."""
    t = np.asarray(t, float)[..., None]
    d = (a * b).sum(-1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.clip(np.abs(d), 0, 1)
    angle = np.arccos(d)
    s = np.sin(angle)
    close = s < 1e-5
    s = np.where(close, 1, s)
    out = np.where(close, a * (1 - t) + b * t, (np.sin((1 - t) * angle) * a + np.sin(t * angle) * b) / s)
    return out / np.linalg.norm(out, axis=-1, keepdims=True)


def q_between(a, b):
    """The smallest turns from directions a to b."""
    a = a / np.linalg.norm(a, axis=-1, keepdims=True)
    b = b / np.linalg.norm(b, axis=-1, keepdims=True)
    w = 1 + (a * b).sum(-1, keepdims=True)
    q = np.concatenate([np.cross(a, b), np.maximum(w, 1e-8)], -1)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


# ---- Recordings ----------------------------------------------------------------------------------
def read_bvh(path):
    names, parents, offsets, channels = [], [], [], []
    stack, end = [], False
    with open(path) as file:
        for line in file:
            word = line.split()
            if not word:
                continue
            if word[0] in ('ROOT', 'JOINT'):
                names.append(word[1])
                parents.append(stack[-1] if stack else -1)
                offsets.append([0, 0, 0])
                channels.append([])
                current = len(names) - 1
            elif word[0] == 'End':
                current = -1
            elif word[0] == '{':
                stack.append(current)
            elif word[0] == '}':
                stack.pop()
            elif word[0] == 'OFFSET' and current >= 0:
                offsets[current] = [float(x) for x in word[1:4]]
            elif word[0] == 'CHANNELS':
                channels[current] = word[2:]
            elif word[0] == 'Frame' and word[1] == 'Time:':
                step = float(word[2])
                break
        frames = np.array([[float(x) for x in line.split()] for line in file if line.strip()])
    local, place, at = [], np.zeros((len(frames), 3)), 0
    axes = {'X': [1, 0, 0], 'Y': [0, 1, 0], 'Z': [0, 0, 1]}
    for names_of in channels:
        q = np.tile([0.0, 0, 0, 1], (len(frames), 1))
        for c in names_of:
            v = frames[:, at]
            at += 1
            if c.endswith('position'):
                place[:, 'XYZ'.index(c[0])] = v
            else:
                q = q_mul(q, q_axis(axes[c[0]], np.radians(v)))
        local.append(q)
    whole = []
    for i, p in enumerate(parents):
        whole.append(local[i] if p < 0 else q_mul(whole[p], local[i]))
    return names, parents, np.array(offsets), np.stack(whole, 1), place, step


class Clip:
    """Every bone's turn in the world (frames x bones x 4) and where the hips are, for our own
    skeleton, 30 times a second."""

    def __init__(self, body, turns, hips):
        self.body, self.turns, self.hips = body, turns, hips

    def __len__(self):
        return len(self.hips)

    def cut(self, a, b):
        return Clip(self.body, self.turns[a:b].copy(), self.hips[a:b].copy())

    def of(self, name):
        return self.turns[:, NAMES.index(name)]

    def places(self):
        """Where every joint is (frames x bones x 3)."""
        out = np.zeros((len(self), len(NAMES), 3))
        for i, name in enumerate(NAMES):
            parent = BONES[name][0]
            if parent is None:
                out[:, i] = self.hips
            else:
                p = NAMES.index(parent)
                out[:, i] = out[:, p] + q_turn(self.turns[:, p], self.body.along[i])
        return out

    def turn_all(self, q, centre=(0, 0, 0)):
        """The whole movement turned about the upright through centre."""
        self.turns = q_mul(np.broadcast_to(q, self.turns.shape), self.turns)
        self.hips = q_turn(np.broadcast_to(q, (len(self), 4)), self.hips - centre) + centre
        return self

    def heading(self):
        """The way the hips face, each frame (radians, 0 along +z)."""
        ahead = q_turn(q_mul(self.of('Hips'), q_inv(REST_Q['Hips'])), np.array([0, 0, 1.0]))
        return np.unwrap(np.arctan2(ahead[:, 0], ahead[:, 2]))


REST_Q = {n: q_mat(REST[n]) for n in NAMES}


class Body:
    """The lengths of the skeleton the clips are made on, in metres."""

    def __init__(self, rest):
        self.rest = {n: np.array(p) for n, p in rest.items()}
        self.along = np.array(
            [
                [0, 0, 0] if BONES[n][0] is None else REST[BONES[n][0]].T @ (self.rest[n] - self.rest[BONES[n][0]])
                for n in NAMES
            ]
        )
        self.leg = sum(
            np.linalg.norm(self.rest[a] - self.rest[b]) for a, b in (('LeftUpLeg', 'LeftLeg'), ('LeftLeg', 'LeftFoot'))
        )


def retarget(path, body, start=0, end=None):
    names, parents, offsets, whole, place, step = read_bvh(path)
    index = {n: i for i, n in enumerate(names)}
    first = whole[0]
    leg = sum(np.linalg.norm(offsets[index[n]]) for n in ('LeftLeg', 'LeftFoot'))
    size = body.leg / leg
    # The recording runs at 120 frames a second; ours at 30, each an average of those around it.
    every = 1 / FPS / step
    count = int((len(whole) - 1) / every)
    a, b = int(start * FPS), min(count, int(end * FPS) if end else count)
    rows = 1 + np.round(np.arange(a, b) * every).astype(int)
    rows = rows[rows < len(whole) - 1]
    turns = np.zeros((len(rows), len(NAMES), 4))
    for i, name in enumerate(NAMES):
        source = SOURCE.get(name)
        if source is None:
            continue
        j = index[source]
        now = whole[rows, j]
        for d in (-1, 1):
            near = whole[np.clip(rows + d, 1, len(whole) - 1), j]
            now = now + near * np.sign((near * whole[rows, j]).sum(-1, keepdims=True)) * 0.5
        now /= np.linalg.norm(now, axis=-1, keepdims=True)
        turns[:, i] = q_mul(q_mul(now, np.broadcast_to(q_inv(first[j]), now.shape)), np.broadcast_to(REST_Q[name], now.shape))
    clip = Clip(body, turns, place[rows] * size)
    # Between the source's hips and ours, the leg joints lie a little differently.
    gap = offsets[index['LeftUpLeg']] + offsets[index['RightUpLeg']]
    ours = (body.rest['LeftUpLeg'] + body.rest['RightUpLeg']) / 2 - body.rest['Hips']
    away = q_mul(clip.of('Hips'), np.broadcast_to(q_inv(REST_Q['Hips']), (len(clip), 4)))
    clip.hips = clip.hips + q_turn(away, np.broadcast_to(gap / 2 * size - ours, (len(clip), 3)))
    follow(clip)
    return clip


def follow(clip):
    """Bones the recordings leave out go with the one they hang from; the forearm takes part of
    the hand's twist."""
    for side in ('Left', 'Right'):
        fore, hand = NAMES.index(side + 'ForeArm'), NAMES.index(side + 'Hand')
        between = q_mul(q_inv(clip.turns[:, fore]), clip.turns[:, hand])
        # The turn about the arm's own length (y).
        angle = 2 * np.arctan2(between[:, 1], between[:, 3])
        angle = (angle + np.pi) % (2 * np.pi) - np.pi
        clip.turns[:, fore] = q_mul(clip.turns[:, fore], q_axis([0, 1, 0], np.clip(angle, -1.4, 1.4) * 0.5))
    for i, name in enumerate(NAMES):
        if name not in SOURCE:
            p = NAMES.index(BONES[name][0])
            rest = q_mul(q_inv(REST_Q[BONES[name][0]]), REST_Q[name])
            clip.turns[:, i] = q_mul(clip.turns[:, p], np.broadcast_to(rest, (len(clip), 4)))

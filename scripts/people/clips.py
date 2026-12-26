"""Makes recorded movement ready to play: feet that stay put, loops that close, hands that rest
naturally, and one file with all of it."""
import json
import os

import numpy as np

from capture import FPS, MOVED, REST_Q, Clip, q_axis, q_between, q_blend, q_inv, q_mat, q_mul, q_turn
from glb import Glb, quaternion
from skeleton import BONES, FINGERS, NAMES, PREFIX, REST

I = {n: i for i, n in enumerate(NAMES)}
ease = lambda t: t * t * (3 - 2 * t)


def smooth(values, frames):
    """A soft average over time (first axis)."""
    if frames < 1:
        return values
    k = np.hanning(frames * 2 + 3)[1:-1]
    k /= k.sum()
    pad = np.concatenate([np.repeat(values[:1], frames, 0), values, np.repeat(values[-1:], frames, 0)])
    return np.stack([np.convolve(pad[:, i], k, 'valid') for i in range(pad.shape[1])], 1)


# ---- Feet ----------------------------------------------------------------------------------------
def soles(body, side):
    """The heel, the ball and the toes of a foot, from its ankle and toe joints at rest."""
    foot, ball, tip = (body.rest[side + n] for n in ('Foot', 'ToeBase', 'Toe_End'))
    turn = lambda bone, v: REST[side + bone].T @ v
    return {
        'heel': ('Foot', turn('Foot', np.array([0, -foot[1], -0.055]))),
        'ball': ('Foot', turn('Foot', np.array([ball[0] - foot[0], -foot[1], ball[2] - foot[2]]))),
        'tip': ('ToeBase', turn('ToeBase', np.array([0, -ball[1], tip[2] - ball[2] + 0.01]))),
    }


def bend(clip, side, goal, foot_turn=None):
    """Bends the leg so that the ankle is at goal (frames x 3), keeping the way the knee points."""
    up, knee, foot = (I[side + n] for n in ('UpLeg', 'Leg', 'Foot'))
    places = clip.places()
    hip, was, end = places[:, up], places[:, knee], places[:, foot]
    a = np.linalg.norm(clip.body.along[knee])
    b = np.linalg.norm(clip.body.along[foot])
    line = goal - hip
    d = np.linalg.norm(line, axis=1, keepdims=True)
    way = line / d
    d = np.minimum(d, (a + b) * 0.9995)
    out = (was - hip) - way * ((was - hip) * way).sum(1, keepdims=True)
    # A straight leg still knows which way its knee bends: ahead of the foot.
    ahead = q_turn(clip.turns[:, up], np.array([0, 0, 1.0]))
    out = out + ahead * 0.02
    out -= way * (out * way).sum(1, keepdims=True)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    along = (a * a - b * b + d * d) / (2 * d)
    side_way = np.sqrt(np.maximum(0, a * a - along * along))
    now = hip + way * along + out * side_way
    reach = hip + way * d
    q = q_between(was - hip, now - hip)
    clip.turns[:, up] = q_mul(q, clip.turns[:, up])
    q = q_between(end - was, reach - now)
    clip.turns[:, knee] = q_mul(q, clip.turns[:, knee])
    if foot_turn is not None:
        clip.turns[:, foot] = foot_turn


def leg(clip, side, goal, knee, foot_turn=None):
    """Sets the leg so that the ankle is at goal and the knee points towards `knee` (a direction)."""
    up, shin, foot = (I[side + n] for n in ('UpLeg', 'Leg', 'Foot'))
    hip = clip.places()[:, up]
    a, b = np.linalg.norm(clip.body.along[shin]), np.linalg.norm(clip.body.along[foot])
    line = goal - hip
    d = np.linalg.norm(line, axis=1, keepdims=True)
    way = line / d
    d = np.clip(d, abs(a - b) + 0.02, (a + b) * 0.9995)
    out = np.broadcast_to(np.asarray(knee, float), way.shape)
    out = out - way * (out * way).sum(1, keepdims=True)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    along = (a * a - b * b + d * d) / (2 * d)
    joint = hip + way * along + out * np.sqrt(np.maximum(0, a * a - along * along))
    side_way = np.cross(way, out)
    for bone, y in ((up, joint - hip), (shin, hip + way * d - joint)):
        y = y / np.linalg.norm(y, axis=1, keepdims=True)
        z = np.cross(side_way, y)
        z /= np.linalg.norm(z, axis=1, keepdims=True)
        clip.turns[:, bone] = q_mat_columns(np.cross(y, z), y, z)
    if foot_turn is not None:
        clip.turns[:, foot] = foot_turn
    toes_flat(clip, side)


def upright(clip, lean=0.02):
    """Stands a body up that leans over its feet as a whole (lean: how far the neck should be
    ahead of the ankles, in metres), with the feet left where they are."""
    places = clip.places()
    ankles = places[:, [I['LeftFoot'], I['RightFoot']]]
    way = (places[:, I['Neck']] - ankles.mean(1)).mean(0)
    angle = np.arctan2(way[2] - lean, way[1])
    turn = q_axis([1, 0, 0], np.full(len(clip), -angle))
    feet = {s: clip.of(s + 'Foot').copy() for s in ('Left', 'Right')}
    middle = ankles.mean(1).mean(0)
    clip.hips = middle + q_turn(turn, clip.hips - middle)
    clip.turns = np.stack([q_mul(turn, clip.turns[:, i]) for i in range(len(NAMES))], 1)
    for s, side in enumerate(('Left', 'Right')):
        bend(clip, side, ankles[:, s], feet[side])
        toes_flat(clip, side)
    return clip


def slide(clip, travel=(0, 0)):
    """How fast feet that are on the floor slip along it: the mean, in cm a second."""
    n, seen = len(clip), []
    places = clip.places()
    for side in ('Left', 'Right'):
        points = []
        for bone, off in soles(clip.body, side).values():
            p = places[:, I[side + bone]] + q_turn(clip.turns[:, I[side + bone]], off)
            p = p + np.arange(n)[:, None] / n * np.array([travel[0], 0, travel[1]])
            points.append(p)
        lowest = np.argmin([p[:, 1] for p in points], 0)
        for t in range(n - 1):
            p = points[lowest[t]]
            speed = np.hypot(*(p[t + 1] - p[t])[[0, 2]]) * FPS * 100
            # (Faster than this it is a toe skimming the floor as the leg swings.)
            if lowest[t] == lowest[t + 1] and p[t, 1] < 0.012 and p[t + 1, 1] < 0.012 and speed < 90:
                seen.append(speed)
    return float(np.mean(seen)) if seen else 0.0


def ground_of(clip, still=0.4):
    """How high the floor is in the recording: where the soles are while they stand on it."""
    places, low, slow = clip.places(), [], []
    for side in ('Left', 'Right'):
        for bone, off in soles(clip.body, side).values():
            p = places[:, I[side + bone]] + q_turn(clip.turns[:, I[side + bone]], off)
            low.append(p[:, 1])
            slow.append(np.linalg.norm(np.gradient(p, axis=0), axis=1) * FPS < still)
    low, slow = np.array(low), np.array(slow)
    first = np.argmin(low, 0)
    t = np.arange(len(clip))
    stood = slow[first, t] & (low[first, t] < np.percentile(low[first, t], 50) + 0.05)
    at = low[first, t][stood]
    return np.median(at) if len(at) > 3 else np.percentile(low[first, t], 12)


def plant(clip, still=0.32, near=0.045, drop=True):
    """Holds each foot where it stands, from when it lands to when it leaves, and keeps the soles
    on the floor and never under it."""
    if drop:
        clip.hips[:, 1] -= ground_of(clip)
    for side in ('Left', 'Right'):
        parts = soles(clip.body, side)
        foot = I[side + 'Foot']
        places = clip.places()
        at = {k: places[:, I[side + b]] + q_turn(clip.turns[:, I[side + b]], off) for k, (b, off) in parts.items()}
        ankle = places[:, foot].copy()
        moved = np.zeros((len(clip), 3))
        total = np.zeros(len(clip))
        # The heel and the ball hold in turn, as the foot rolls over them.
        for name in ('heel', 'ball'):
            p = at[name]
            speed = np.linalg.norm(np.gradient(p[:, [0, 2]], axis=0), axis=1) * FPS
            speed = smooth(speed[:, None], 1)[:, 0]
            down = (speed < still) & (p[:, 1] < near)
            down = fill(down, 2, 3)
            hold = np.zeros((len(clip), 3))
            weight = np.zeros(len(clip))
            for a, b in runs(down):
                spot = np.median(p[a:b], 0)
                spot[1] = 0
                lead = 3
                for t in range(max(0, a - lead), min(len(clip), b + lead)):
                    k = 1 if a <= t < b else ease(1 - (a - t if t < a else t - b + 1) / (lead + 1))
                    if k > weight[t]:
                        weight[t], hold[t] = k, spot - p[t]
            moved += hold * weight[:, None]
            total += weight
        k = np.maximum(total, 1)[:, None]
        goal = ankle + smooth(moved / k * np.minimum(total, 1)[:, None], 1)
        # Nothing under the floor.
        shift = goal - ankle
        lowest = np.min([p[:, 1] for p in at.values()], 0) + shift[:, 1]
        goal[:, 1] += np.maximum(0, -lowest)
        bend(clip, side, goal, clip.turns[:, foot].copy())
        toes_flat(clip, side)
    return clip


def toes_flat(clip, side):
    """Toes bend where the ball of the foot is on the floor and the heel is up."""
    toe, foot = I[side + 'ToeBase'], I[side + 'Foot']
    rest = q_mul(q_inv(REST_Q[side + 'Foot']), REST_Q[side + 'ToeBase'])
    straight = q_mul(clip.turns[:, foot], np.broadcast_to(rest, (len(clip), 4)))
    ahead = q_turn(straight, np.array([0, 1.0, 0]))
    ball = clip.places()[:, toe, 1]
    pitch = np.arcsin(np.clip(-ahead[:, 1], -1, 1))
    low = np.clip(1 - (ball - clip.body.rest[side + 'ToeBase'][1] - 0.01) / 0.05, 0, 1)
    # How far to turn them up again, about the foot's own side.
    up = np.clip(pitch, 0, 0.9) * low
    clip.turns[:, toe] = q_mul(straight, q_axis([1, 0, 0], up))
    end = I[side + 'Toe_End']
    clip.turns[:, end] = clip.turns[:, toe]


def fill(mask, gap, least):
    mask = mask.copy()
    for a, b in runs(~mask):
        if a > 0 and b < len(mask) and b - a <= gap:
            mask[a:b] = True
    for a, b in runs(mask):
        if b - a < least:
            mask[a:b] = False
    return mask


def runs(mask):
    edges = np.flatnonzero(np.diff(np.concatenate([[False], mask, [False]]).astype(int)))
    return list(zip(edges[::2], edges[1::2]))


# ---- Loops ---------------------------------------------------------------------------------------
def unlike(clip, a, b, reach=2):
    """How different two moments are: where the limbs are, seen from the hips, and how they move."""
    p = clip.places()
    p = p - p[:, :1] * [1, 0, 1]
    keep = [I[n] for n in MOVED]
    total = 0
    for d in range(-reach, reach + 1):
        x, y = np.clip(a + d, 0, len(p) - 1), np.clip(b + d, 0, len(p) - 1)
        total += np.sqrt(((p[x][keep] - p[y][keep]) ** 2).sum(-1)).mean()
    return total / (2 * reach + 1)


def close(clip, a, b, blend):
    """The loop from frame a to frame b: its last `blend` frames ease into those before a."""
    blend = min(blend, a)
    out = clip.cut(a, b)
    n = len(out)
    travel = clip.hips[b] - clip.hips[a]
    for i in range(blend):
        t = ease(np.full(1, (i + 1) / (blend + 1)))
        j, k = n - blend + i, a - blend + i
        out.turns[j] = q_blend(out.turns[j], clip.turns[k], np.full(len(NAMES), t[0]))
        early = clip.hips[k] + travel
        early[1] = clip.hips[k][1]
        out.hips[j] = out.hips[j] * (1 - t) + early * t
    return out, travel


def best_loop(clip, shortest, longest, start=None, blend=8, still=False):
    """The stretch that comes back closest to how it began."""
    p = clip.places()
    q = p - p[:, :1] * ([0, 0, 0] if still else [1, 0, 1])
    v = np.gradient(q, axis=0) * 4
    keep = [I[n] for n in MOVED]
    f = np.concatenate([q[:, keep], v[:, keep]], 1).reshape(len(q), -1)
    best = (1e9, 0, 0)
    lo, hi = int(shortest * FPS), int(longest * FPS)
    for a in range(blend, len(f) - lo) if start is None else [int(start * FPS)]:
        ends = np.arange(a + lo, min(a + hi, len(f)))
        if not len(ends):
            continue
        d = np.linalg.norm(f[ends] - f[a], axis=1) / np.sqrt(len(keep))
        i = d.argmin()
        if d[i] < best[0]:
            best = (d[i], a, ends[i])
    return best


def onward(clip):
    """Turned so that the way it travels is +z."""
    way = clip.hips[-1] - clip.hips[0]
    return clip.turn_all(q_axis([0, 1, 0], -np.arctan2(way[0], way[2])))


def onward_face(clip):
    """Turned so that its head leads along +z (someone lying forward in the water)."""
    places = clip.places()
    way = (places[:, I['Neck']] - places[:, I['Hips']]).mean(0)
    clip.turn_all(q_axis([0, 1, 0], -np.arctan2(way[0], way[2])), clip.hips[0])
    clip.hips -= clip.hips[0] * [1, 0, 1]
    return clip


def q_mat_columns(x, y, z):
    """Turns whose axes are these directions (frames x 3 each)."""
    return q_mat(np.stack([x, y, z], -1))


def ahead(clip, over=None):
    """Turned to face +z (as it does on average, or in the first `over` frames), over the origin."""
    face = clip.heading()[:over]
    clip.turn_all(q_axis([0, 1, 0], -np.median(face)), clip.hips[0])
    feet = clip.places()[:over][:, [I['LeftFoot'], I['RightFoot']]].mean((0, 1))
    clip.hips -= [feet[0], 0, feet[2] + 0.05]
    return clip


def in_place(clip, travel):
    """A walk without its steady travel."""
    t = np.arange(len(clip)) / len(clip)
    clip.hips = clip.hips - np.stack([t * travel[0], t * 0, t * travel[2]], 1)
    clip.hips[:, [0, 2]] -= clip.hips[:, [0, 2]].mean(0)
    return clip


# ---- Hands ---------------------------------------------------------------------------------------
CURL = {'Index': (10, 20, 12), 'Middle': (15, 25, 15), 'Ring': (19, 28, 17), 'Pinky': (22, 28, 18), 'Thumb': (4, 12, 10)}


THUMB_IN = np.radians(27)


def hands(clip, left=1.0, right=1.0, life=0.3, seed=1):
    """Fingers at rest curl a little, each more than the last, and open and close as the hand is
    raised and moves. left, right: 1 relaxed, 0 flat, 3 a fist (a number, or one a frame)."""
    random = np.random.default_rng(seed)
    places = clip.places()
    for side, amount in (('Left', left), ('Right', right)):
        amount = np.broadcast_to(np.asarray(amount, float), len(clip))
        hand = places[:, I[side + 'Hand']]
        speed = np.linalg.norm(np.gradient(hand, axis=0), axis=1) * FPS
        raised = np.clip((hand[:, 1] - 0.95) / 0.35, 0, 1)
        open_ = smooth((raised * np.clip(speed / 1.2, 0, 1))[:, None], 4)[:, 0]
        for f, finger in enumerate(FINGERS):
            drift = smooth(random.standard_normal((len(clip), 1)), 12)[:, 0]
            drift = np.clip(drift / (drift.std() + 1e-6), -2, 2) * life * 0.2
            for k, angle in enumerate(CURL[finger], 1):
                bone, above = I[f'{side}Hand{finger}{k}'], NAMES.index(BONES[f'{side}Hand{finger}{k}'][0])
                rest = q_mul(q_inv(REST_Q[NAMES[above]]), REST_Q[NAMES[bone]])
                turn = np.radians(angle) * np.clip(amount * (1 - 0.65 * open_ * life / 0.3) + drift, 0, 3.4)
                # (Bodies are modelled with their fingers apart; at rest they lie side by side.)
                spread = 0
                if k == 1 and finger not in ('Thumb', 'Middle'):
                    spread = {'Index': 1, 'Ring': -0.6, 'Pinky': -1.4}[finger] * (0.06 * open_ - 0.09 * (1 - open_))
                if k == 1 and finger == 'Thumb':
                    # The thumb, modelled well out from the hand, comes in beside it.
                    own = REST_Q[NAMES[bone]]
                    come_in = q_axis([0, 1, 0], np.array([THUMB_IN if side == 'Left' else -THUMB_IN]))[0]
                    rest = q_mul(rest, q_mul(q_mul(q_inv(own), come_in), own))
                clip.turns[:, bone] = q_mul(
                    q_mul(clip.turns[:, above], np.broadcast_to(rest, (len(clip), 4))),
                    q_mul(q_axis([0, 0, 1], np.full(len(clip), 1.0) * spread * (1 if side == 'Left' else -1)), q_axis([1, 0, 0], turn)),
                )
            clip.turns[:, I[f'{side}Hand{finger}4']] = clip.turns[:, I[f'{side}Hand{finger}3']]
    return clip


# ---- Files ---------------------------------------------------------------------------------------
def thin(times, values, tolerance, turn=False):
    """The keys that matter: the rest lie on the line between those kept."""
    keep = {0, len(times) - 1}
    work = [(0, len(times) - 1)]
    while work:
        a, b = work.pop()
        if b - a < 2:
            continue
        t = (times[a + 1 : b] - times[a]) / (times[b] - times[a])
        if turn:
            guess = q_blend(np.broadcast_to(values[a], (len(t), 4)), np.broadcast_to(values[b], (len(t), 4)), t)
            off = 2 * np.arccos(np.clip(np.abs((guess * values[a + 1 : b]).sum(-1)), 0, 1))
        else:
            off = np.linalg.norm(values[a] + (values[b] - values[a]) * t[:, None] - values[a + 1 : b], axis=1)
        i = int(off.argmax())
        if off[i] > tolerance:
            keep.add(a + 1 + i)
            work += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(keep)


def write(clips, body, path, credit, tolerance=0.0035):
    """clips: { name: (Clip, whether it loops) }."""
    glb = Glb(credit)
    root = glb.add('nodes', {'name': 'root', 'scale': [0.01] * 3, 'children': []})
    glb.doc['scenes'][0]['nodes'].append(root)
    nodes = {}
    for name in NAMES:
        parent = BONES[name][0]
        turn = REST[name] if parent is None else REST[parent].T @ REST[name]
        place = body.rest[name] if parent is None else body.along[I[name]]
        nodes[name] = glb.add('nodes', {'name': PREFIX + name, 'translation': [round(float(v) * 100, 4) for v in place], 'rotation': [round(float(v), 7) for v in quaternion(turn)]})
        above = root if parent is None else nodes[parent]
        glb.doc['nodes'][above].setdefault('children', []).append(nodes[name])
    shared = {}

    def keys(rows, count):
        """The times of the keys kept (the same list is written once)."""
        rows = tuple(rows)
        if (rows, count) not in shared:
            shared[rows, count] = glb.accessor((np.array(rows) / FPS).astype('float32'), bounds=True)
        return shared[rows, count]

    for name, (clip, loops) in clips.items():
        turns, hips = clip.turns, clip.hips
        if loops:
            turns, hips = np.concatenate([turns, turns[:1]]), np.concatenate([hips, hips[:1]])
        times = np.arange(len(hips)) / FPS
        channels, samplers = [], []

        def track(bone, what, values, rows, normal=False):
            samplers.append({'input': keys(rows, len(hips)), 'output': glb.accessor(values[rows], normalized=normal), 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': nodes[bone], 'path': what}})

        for i, bone in enumerate(NAMES):
            parent = BONES[bone][0]
            if bone in ('HeadTop_End', 'LeftEye', 'RightEye') or bone.endswith(('4', '_End')):
                continue
            local = turns[:, i] if parent is None else q_mul(q_inv(turns[:, I[parent]]), turns[:, i])
            signs = np.cumprod(np.concatenate([[1], np.where((local[1:] * local[:-1]).sum(-1) < 0, -1, 1)]))
            local = local * signs[:, None]
            rows = thin(times, local, tolerance * (3 if 'Hand' in bone and bone[-1].isdigit() else 1), True)
            track(bone, 'rotation', local.astype('float32'), rows)
        track('Hips', 'translation', (hips * 100).astype('float32'), thin(times, hips * 100, 0.12))
        glb.add('animations', {'name': name, 'channels': channels, 'samplers': samplers})
    size = glb.save(path)
    print(f'{os.path.basename(path)}: {len(clips)} clips, {size / 1024:.0f} KB')

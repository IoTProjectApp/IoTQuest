"""Makes public/models/people/animations.glb and animations.json: every movement people make.

  blender -b --factory-startup --python scripts/people/motions.py -- <makehuman data> <packs> <recordings> <out>

Most are recordings of real people from the Carnegie Mellon University motion capture library (their
numbers are given below: subject_take). A few that nobody recorded are put together from them.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clips as C
from bodies import reference
from capture import FPS, REST_Q, Clip, q_axis, q_blend, q_inv, q_mul, q_turn, retarget
from skeleton import NAMES

CREDIT = (
    'Movement from the Carnegie Mellon University motion capture library (mocap.cs.cmu.edu), '
    'created with funding from NSF EIA-0196217.'
)
I = C.I
X, Y, Z = np.eye(3)


class Studio:
    def __init__(self, data, packs, recordings):
        self.body, self.recordings = reference(data, packs), recordings

    def take(self, name, start=0, end=None):
        return retarget(os.path.join(self.recordings, name + '.bvh'), self.body, start, end)

    # ---- Kinds of clip ----------------------------------------------------------------------
    def walk(self, name, shortest, longest, start=0, end=None, blend=8, arms=0.0, swing=None, **grip):
        """One or two whole strides, walked on the spot."""
        clip = C.onward(self.take(name, start, end))
        level(clip)
        C.plant(clip, still=0.55 if shortest > 0.8 else 1.2)
        off, a, b = C.best_loop(clip, shortest, longest, blend=blend)
        out, travel = C.close(clip, a, b, blend)
        C.in_place(out, travel)
        if arms:
            closer(out, arms)
        if swing:
            C.hang(out, upper=-9, elbow=22, palm=10, swing=swing, give=0.6, face=0)
        # Eyes on the way ahead, a few steps in front of the feet.
        C.poise(out, turn=0.45, nod=0.4, tilt=0.35, widest=0.25, look=-0.05, face=0)
        C.hands(out, **grip)
        out.stride, out.off, out.travel = float(np.hypot(travel[0], travel[2])), off, travel[[0, 2]]
        return out

    def stand(self, name, start, end, shortest, longest, blend=20, begin=None, arms=(0, 0), turns=1, **grip):
        """Something done standing in one place, over and over. (turns: how much of the body's turning
        from side to side to keep.)"""
        clip = self.take(name, start, end)
        C.ahead(clip)
        if turns < 1:
            towards(clip, turns)
        C.plant(clip)
        C.upright(clip)
        off, a, b = C.best_loop(clip, shortest, longest, begin, blend, still=True)
        out, _ = C.close(clip, a, b, blend)
        feet_together(out)
        closer(out, *arms)
        C.poise(C.hang(out))
        C.hands(out, **grip)
        out.off = off
        return out

    def once(self, name, start, end, over=10, settle=None, **grip):
        """Something done once, from standing to standing."""
        clip = C.poise(C.hang(C.upright(C.plant(C.ahead(self.take(name, start, end), over)))))
        C.hands(clip, **grip)
        return clip


def level(clip):
    """Takes out a slow rise or fall of the whole recording (its floor was not quite flat)."""
    t = np.arange(len(clip))
    low = np.min([clip.places()[:, I[s + 'ToeBase'], 1] for s in ('Left', 'Right')], 0)
    seen = C.runs(np.r_[False, (low[1:-1] <= low[:-2]) & (low[1:-1] <= low[2:]), False])
    at = np.array([a for a, _ in seen]) if len(seen) > 1 else t[[0, -1]]
    slope, base = np.polyfit(at, low[at], 1)
    clip.hips[:, 1] -= slope * (t - t.mean())


def feet_together(clip):
    """After closing a loop, the feet where they were, so that they do not creep."""
    C.plant(clip, still=0.5, drop=False)


def closer(clip, angle, fore=0.0):
    """Brings the arms in towards the sides (some recordings hold them away, and an actor's markers
    hold a sleeve out), and the forearms by a little more."""
    chest = q_mul(clip.of('Spine2'), q_inv(REST_Q['Spine2']))
    for side, sign in (('Left', 1), ('Right', -1)):
        for by, bones in ((angle, ('Arm', 'ForeArm', 'Hand')), (fore, ('ForeArm', 'Hand'))):
            turn = q_mul(q_mul(chest, q_axis(Z, np.full(len(clip), -sign * by))), q_inv(chest))
            for bone in bones:
                clip.turns[:, I[side + bone]] = q_mul(turn, clip.turns[:, I[side + bone]])


def towards(clip, k):
    """Keeps someone turned to whoever is in front of them: k of the turning they did."""
    yaw = C.smooth(np.unwrap(clip.heading())[:, None], 8)[:, 0]
    turn = q_axis(Y, -(1 - k) * (yaw - np.median(yaw)))
    middle = clip.places()[:, [I['LeftFoot'], I['RightFoot']]].mean(1) * [1, 0, 1]
    clip.hips = middle + q_turn(turn, clip.hips - middle)
    clip.turns = np.stack([q_mul(turn, clip.turns[:, i]) for i in range(len(NAMES))], 1)


def akimbo(clip):
    """Hands on the hips: the recorded ones hover beside them."""
    n = len(clip)
    at = q_axis(Y, C.smooth(np.unwrap(clip.heading())[:, None], 6)[:, 0])
    way = lambda v: q_turn(at, np.broadcast_to(np.asarray(v, float), (n, 3)))
    for side, sign in (('Left', 1), ('Right', -1)):
        reach(clip, side, clip.hips + way([sign * 0.2, 0.065, -0.02]), way([sign, 0, -0.55]))
        # The palm on the hip, the fingers round to the front.
        y, inward = way([-sign * 0.12, -0.5, 0.86]), way([-sign, 0, 0])
        y = y / np.linalg.norm(y, axis=1, keepdims=True)
        x = np.cross(y, inward)
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        clip.turns[:, I[side + 'Hand']] = C.q_mat_columns(x, y, np.cross(x, y))
    C.hands(clip, 0.8, 0.8, life=0.1)
    return clip


def branch(clip, bone, turn):
    """Turns a bone and everything that hangs from it (turn: in the world's axes)."""
    from skeleton import BONES

    moved = {bone}
    for name in NAMES:
        if BONES[name][0] in moved:
            moved.add(name)
    for name in moved:
        clip.turns[:, I[name]] = q_mul(turn, clip.turns[:, I[name]])


def body_axis(clip, axis):
    """A direction of the body (as at rest) as the hips now hold it."""
    return q_turn(q_mul(clip.of('Hips'), q_inv(REST_Q['Hips'])), np.asarray(axis, float))


def stretch(clip, seconds):
    """The same movement in another length of time."""
    n = max(2, round(seconds * FPS))
    t = np.linspace(0, len(clip) - 1, n)
    a = np.minimum(t.astype(int), len(clip) - 2)
    k = t - a
    turns = np.stack([q_blend(clip.turns[a, i], clip.turns[a + 1, i], k) for i in range(len(NAMES))], 1)
    hips = clip.hips[a] + (clip.hips[a + 1] - clip.hips[a]) * k[:, None]
    return Clip(clip.body, turns, hips)


def held(clip, frame, count):
    return Clip(clip.body, np.repeat(clip.turns[frame : frame + 1], count, 0), np.repeat(clip.hips[frame : frame + 1], count, 0))


def mix(a, b, k):
    """From clip a to clip b (as long as each other) by k (one a frame), limb by limb."""
    from skeleton import BONES

    out = Clip(a.body, a.turns.copy(), a.hips + (b.hips - a.hips) * k[:, None])
    local = lambda c, i, p: c.turns[:, i] if p is None else q_mul(q_inv(c.turns[:, p]), c.turns[:, i])
    for i, name in enumerate(NAMES):
        p = I[BONES[name][0]] if BONES[name][0] else None
        q = q_blend(local(a, i, p), local(b, i, p), k)
        out.turns[:, i] = q if p is None else q_mul(out.turns[:, p], q)
    return out


def join(parts, blend):
    """Clips one after another, each eased into the next over `blend` frames."""
    out = parts[0]
    for nxt in parts[1:]:
        k = C.ease(np.arange(1, blend + 1) / (blend + 1))
        over = mix(out.cut(len(out) - blend, len(out)), nxt.cut(0, blend), k)
        out = Clip(
            out.body,
            np.concatenate([out.turns[:-blend], over.turns, nxt.turns[blend:]]),
            np.concatenate([out.hips[:-blend], over.hips, nxt.hips[blend:]]),
        )
    return out


def curve(points, n):
    """Smooth values through (time 0..1, value) points."""
    t = np.linspace(0, 1, n)
    at = np.array([p[0] for p in points], float)
    v = np.array([p[1] for p in points], float)
    i = np.clip(np.searchsorted(at, t, 'right') - 1, 0, len(at) - 2)
    k = C.ease(np.clip((t - at[i]) / (at[i + 1] - at[i]), 0, 1))
    return v[i] + (v[i + 1] - v[i]) * k


def reach(clip, side, goal, elbow, palm=None):
    """Puts a hand at goal (frames x 3), the elbow towards `elbow`."""
    arm, fore, hand = I[side + 'Arm'], I[side + 'ForeArm'], I[side + 'Hand']
    places = clip.places()
    top = places[:, arm]
    a, b = np.linalg.norm(clip.body.along[fore]), np.linalg.norm(clip.body.along[hand])
    line = goal - top
    d = np.linalg.norm(line, axis=1, keepdims=True)
    way = line / d
    d = np.clip(d, abs(a - b) + 0.02, (a + b) * 0.998)
    out = np.broadcast_to(np.asarray(elbow, float), way.shape)
    out = out - way * (out * way).sum(1, keepdims=True)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    along = (a * a - b * b + d * d) / (2 * d)
    joint = top + way * along + out * np.sqrt(np.maximum(0, a * a - along * along))
    end = top + way * d
    sign = 1 if side == 'Left' else -1
    # The elbow's hinge: at rest it bends forwards, so the upper arm's z (down) lies along the hinge.
    hinge = np.cross(joint - top, end - joint)
    hinge /= np.maximum(np.linalg.norm(hinge, axis=1, keepdims=True), 1e-6)
    for bone, way in ((arm, joint - top), (fore, end - joint)):
        y = way / np.linalg.norm(way, axis=1, keepdims=True)
        z = hinge * sign
        x = np.cross(y, z)
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        clip.turns[:, bone] = C.q_mat_columns(x, y, np.cross(x, y))
    if palm is None:
        clip.turns[:, hand] = clip.turns[:, fore]
    else:
        y = clip.turns[:, fore]
        y = q_turn(y, Y)
        z = np.broadcast_to(np.asarray(palm, float), y.shape)
        x = np.cross(y, z)
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        clip.turns[:, hand] = C.q_mat_columns(x, y, np.cross(x, y))


LEGS = [side + bone for side in ('Left', 'Right') for bone in ('UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End')]
ARMS = [n for n in NAMES if n.startswith(('LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand'))]


def around(clip, n):
    """n frames of a clip that goes round."""
    at = np.arange(n) % len(clip)
    return Clip(clip.body, clip.turns[at].copy(), clip.hips[at].copy())


def over(gesture, standing):
    """A gesture made while standing as `standing` stands: its body from the waist up on those legs.
    It begins and ends in that stance."""
    n = len(gesture)
    low = around(standing, n)
    out = Clip(low.body, gesture.turns.copy(), low.hips.copy())
    # The hips take on half of how the gesture's hips turn and lean from where they began.
    first = np.repeat(gesture.turns[:1, 0], n, 0)
    lean = q_blend(np.broadcast_to([0, 0, 0, 1.0], (n, 4)), q_mul(gesture.turns[:, 0], q_inv(first)), np.full(n, 0.5))
    was = low.places()
    turns = {side: low.of(side + 'Foot').copy() for side in ('Left', 'Right')}
    for bone in LEGS:
        out.turns[:, I[bone]] = low.turns[:, I[bone]]
    out.turns[:, 0] = q_mul(lean, low.turns[:, 0])
    k = C.ease(np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 12, 0, 1))
    out = mix(low, out, k)
    for side in ('Left', 'Right'):
        C.bend(out, side, was[:, I[side + 'Foot']], turns[side])
    return out


def calm(clip, standing, k):
    """Smaller gestures: the arms part of the way (k) back to where they hang when standing."""
    from skeleton import BONES

    still = held(standing, 0, len(clip))
    local = lambda c, i, p: q_mul(q_inv(c.turns[:, p]), c.turns[:, i])
    was = clip.turns.copy()
    for name in ARMS:
        i, p = I[name], I[BONES[name][0]]
        old = q_mul(q_inv(was[:, p]), was[:, i])
        part = k if name in ('LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm') else 0
        clip.turns[:, i] = q_mul(clip.turns[:, p], q_blend(old, local(still, i, p), np.full(len(clip), part)))
    return clip


# ---- What people do ------------------------------------------------------------------------------
def everything(studio):
    s, made = studio, {}
    loop = lambda name, clip: made.__setitem__(name, (clip, True))
    once = lambda name, clip: made.__setitem__(name, (clip, False))

    # Walking and running.
    loop('Walking', s.walk('35_28', 1.9, 2.4, blend=8, arms=0.05, swing=34))
    loop('WalkingEasy', s.walk('104_19', 1.9, 2.5, 1.6, 5.4, blend=8, arms=0.04, swing=32))
    loop('FemaleWalk', s.walk('82_13', 1.8, 2.3, 0, 2.9, blend=8, arms=0.03, swing=36))
    loop('FemaleWalkEasy', s.walk('82_11', 1.9, 2.5, 1.9, 4.9, blend=8, arms=0.03, swing=28))
    loop('Jogging', s.walk('35_17', 0.62, 0.8, blend=5, left=1.9, right=1.9))

    # Standing. People stand most of the time, so this is a quiet moment of a real conversation:
    # breathing and easing from one foot to the other.
    idle = s.stand('18_08', 2.0, 10.6, 5.0, 8.4, blend=24, arms=(0.07, 0.09))
    loop('Idle', idle)
    loop('IdleLook', s.stand('77_02', 0, None, 6.0, 7.4, blend=24, arms=(0.05, 0.07)))
    loop('IdleShift', s.stand('113_21', 0, None, 8.0, 10.6, blend=24, arms=(0.04, 0)))
    loop('IdleArms', s.stand('111_28', 7.5, None, 4.5, 7.6, blend=20))
    loop('Waiting', akimbo(s.stand('40_10', 39, 45, 3.6, 5.4, blend=20, turns=0.5)))

    # With other people.
    loop('Talking', calm(s.stand('19_08', 0.8, None, 9.0, 15.5, blend=20, life=0.4, turns=0.3), idle, 0.5))
    loop('TalkingAsk', s.stand('18_08', 9.6, None, 4.0, 7.4, blend=16, life=0.4))
    loop('Listening', nodding(idle))
    once('Wave', over(waving(s), idle))
    once('Handshake', over(s.once('79_06', 0.6, 4.3, 10, right=0.8), idle))
    once('Laugh', over(calm(s.once('79_70', 0.5, 5.8, 10), idle, 0.25), idle))
    once('Phone', over(s.once('79_36', 0.4, None, 10, right=1.8), idle))
    once('Bow', bow(s, idle))

    # Sitting.
    loop('SittingIdle', sitting(s))

    # Sport.
    loop('Dribble', dribble(s))
    loop('AirSquat', squat(s))
    loop('OverheadSquat', overhead(made['AirSquat'][0]))
    loop('KettlebellSwing', kettlebell(s))
    once('SoccerPass', soccer(idle))
    loop('GoalkeeperIdle', keeper(s))
    loop('Breaststroke', breaststroke(s))
    loop('TreadingWater', treading(s))

    # Judo.
    loop('FightingIdle', guard(s))
    throw, thrown, up = takedown(s, made['FightingIdle'][0])
    once('TakedownAttacker', throw)
    once('TakedownVictim', thrown)
    once('GettingUp', up)
    return made


def nodding(idle):
    """Standing and listening: a nod now and then, the head a little to one side."""
    clip = around(idle, len(idle))
    n = len(clip)
    k = np.arange(n) / n
    nod = sum(d * np.exp(-(((k - at) * n / FPS / 0.13) ** 2)) for at, d in ((0.18, 0.16), (0.235, 0.12), (0.29, 0.07), (0.66, 0.15), (0.72, 0.09)))
    side = body_axis(clip, X)
    tilt = 0.07 * np.sin(np.pi * k) ** 2
    branch(clip, 'Neck', q_mul(q_axis_each(body_axis(clip, Z), tilt), q_axis_each(side, nod * 0.45)))
    branch(clip, 'Head', q_axis_each(side, nod * 0.55))
    return clip


def waving(s):
    """The hand comes up, waves and goes down again (the recording starts with it already up)."""
    clip = s.once('111_37', 0, None, None, right=0.35)
    down = held(clip, len(clip) - 1, len(clip) + 16)
    up = clip.cut(len(clip) - 16, len(clip))
    back = Clip(clip.body, up.turns[::-1].copy(), up.hips[::-1].copy())
    return join([held(clip, len(clip) - 1, 8), back, clip], 6)


def bow(s, idle):
    """A standing bow, hands sliding to the thighs, eyes down with it."""
    clip = held(idle, 0, round(2.733 * FPS))
    k = curve([(0, 0), (0.12, 0), (0.4, 1), (0.62, 1), (0.92, 0), (1, 0)], len(clip))
    side = body_axis(clip, X)
    lean = lambda a: q_axis_each(side, k * a)
    hips = clip.places()[:, [I['LeftUpLeg'], I['RightUpLeg']]].mean(1)
    before = clip.hips.copy()
    legs = {n: clip.of(n).copy() for sd in ('Left', 'Right') for n in (sd + 'UpLeg', sd + 'Leg', sd + 'Foot', sd + 'ToeBase', sd + 'Toe_End')}
    feet = clip.places()
    branch(clip, 'Hips', lean(0.36))
    # The hips go back as the body goes forward, so that it stays over the feet.
    clip.hips = before + body_axis(clip, [0, 0, 0]) - k[:, None] * np.array([0, 0.015, 0.075])
    for bone in ('Spine', 'Spine1', 'Spine2'):
        branch(clip, bone, lean(0.09))
    branch(clip, 'Neck', lean(0.1))
    for n, q in legs.items():
        clip.turns[:, I[n]] = q
    for sd, sign in (('Left', 1), ('Right', -1)):
        C.leg(clip, sd, feet[:, I[sd + 'Foot']], q_turn(legs[sd + 'UpLeg'], Z), legs[sd + 'Foot'])
        # Arms hang, then rest on the thighs.
        thigh = clip.places()[:, I[sd + 'UpLeg']]
        knee = clip.places()[:, I[sd + 'Leg']]
        hang = clip.places()[:, I[sd + 'Hand']]
        spot = thigh + (knee - thigh) * 0.42 + np.array([sign * 0.045, 0.02, 0.085])
        goal = hang + (spot - hang) * k[:, None]
        reach(clip, sd, goal, [sign * 0.8, 0.0, -0.6], palm=[-sign * 0.55, -0.35, -0.75])
    C.hands(clip, 0.5, 0.5)
    return clip


def q_axis_each(axis, angle):
    half = np.asarray(angle)[:, None] / 2
    return np.concatenate([axis * np.sin(half), np.cos(half)], 1)


def sitting(s):
    """Sat with the hands on the thighs, breathing and shifting a little."""
    clip = s.take('113_15', 3.6, 5.4)
    C.ahead(clip)
    n = round(6 * FPS)
    clip = C.poise(held(clip, 20, n))
    t = np.arange(n) / n * 2 * np.pi
    side = body_axis(clip, X)
    feet = clip.places()
    legs = {sd + b: clip.of(sd + b).copy() for sd in ('Left', 'Right') for b in ('UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End')}
    sway = 0.02 * np.sin(t) + 0.008 * np.sin(3 * t + 1)
    branch(clip, 'Spine', q_axis_each(side, sway))
    branch(clip, 'Spine2', q_axis_each(side, 0.014 * np.sin(2 * t)))
    branch(clip, 'Neck', q_mul(q_axis(Y, 0.16 * np.sin(t + 0.7) + 0.06 * np.sin(2 * t)), q_axis_each(side, -0.35 * sway + 0.03 * np.sin(2 * t + 2) - 0.02)))
    for sd, sign in (('Left', 1), ('Right', -1)):
        thigh, knee = (feet[:, I[sd + b]] for b in ('UpLeg', 'Leg'))
        goal = thigh + (knee - thigh) * 0.55 + np.array([-sign * 0.01, 0.095, -0.03])
        reach(clip, sd, goal, [sign * 0.7, -0.6, -0.4], palm=[-sign * 0.1, -0.95, -0.25])
    # Soles flat on the floor.
    low = min(feet[0, I[sd + 'Foot'], 1] for sd in ('Left', 'Right'))
    clip.hips[:, 1] -= low - s.body.rest['LeftFoot'][1]
    C.hands(clip, 0.9, 0.9, life=0.2)
    return clip


def dribble(s):
    """Bouncing a ball on the spot with the right hand, twice each time round (0.9 s a bounce, as the
    game's ball does): the hand is at its highest at the start."""
    base = C.plant(C.ahead(s.take('06_02', 0, 1.3)))
    n = round(2 * np.pi / 3.5 * FPS)
    clip = C.poise(held(base, 6, n), look=-0.12)
    t = np.arange(n) / n * 4 * np.pi
    side = body_axis(clip, X)
    up = 0.5 + 0.5 * np.cos(t)
    feet = clip.places()
    turns = {sd: clip.of(sd + 'Foot').copy() for sd in ('Left', 'Right')}
    clip.hips[:, 1] += -0.035 + 0.012 * np.cos(t)
    branch(clip, 'Spine', q_axis_each(side, 0.10 + 0.02 * np.cos(t + 0.5)))
    branch(clip, 'Neck', q_axis_each(side, np.full(n, -0.06)))
    for sd in ('Left', 'Right'):
        C.bend(clip, sd, feet[:, I[sd + 'Foot']], turns[sd])
    top = clip.places()[:, I['RightArm']]
    goal = top + np.array([-0.07, 0, 0.33]) + Y * (-0.30 - 0.20 * (1 - up))[:, None]
    reach(clip, 'Right', goal, [-0.7, -0.35, -0.6], palm=[0.1, -1, -0.1])
    top = clip.places()[:, I['LeftArm']]
    reach(clip, 'Left', top + np.array([0.12, 0, 0.26]) + Y * (-0.33 + 0.02 * np.sin(t / 2))[:, None], [0.7, -0.5, -0.5], palm=[-0.8, -0.5, 0.2])
    C.hands(clip, 1.0, 0.35, life=0.1)
    return clip


def squat(s):
    """Squats with the arms held out in front."""
    clip = s.take('86_02', 7.2, 14.5)
    C.ahead(clip)
    C.plant(clip)
    y = clip.hips[:, 1]
    # From the top of one to the top of the next.
    low = [a + int(np.argmin(y[a:b])) for a, b in C.runs(y < 0.7)]
    a = low[0] + int(np.argmax(y[low[0] : low[1]]))
    b = low[1] + int(np.argmax(y[low[1] : low[2]])) if len(low) > 2 else low[1] + (low[1] - a)
    out, _ = C.close(clip, a, b, 8)
    feet_together(out)
    C.poise(out, look=-0.06)
    C.hands(out, 0.4, 0.4)
    return out


def overhead(squatting):
    """The same squats with the arms straight up."""
    clip = squatting.cut(0, len(squatting))
    for sd, sign in (('Left', 1), ('Right', -1)):
        top = clip.places()[:, I[sd + 'Arm']]
        reach(clip, sd, top + np.array([sign * 0.22, 0.6, 0.02]), [sign * 0.3, 0, -1], palm=[0, 0.2, 1])
    C.hands(clip, 3, 3, life=0)
    return clip


def kettlebell(s):
    """A swing from between the knees up to chest height and back, driven by the hips."""
    base = held(s.stand('18_08', 2.0, 10.6, 5.0, 8.4, blend=24), 0, round(1.967 * FPS))
    clip, n = base, len(base)
    t = np.arange(n) / n * 2 * np.pi
    down = (0.5 + 0.5 * np.cos(t)) ** 0.8
    feet = clip.places().copy()
    turns = {}
    for sd, sign in (('Left', 1), ('Right', -1)):
        feet[:, I[sd + 'Foot'], 0] = sign * 0.2
        feet[:, I[sd + 'Foot'], 2] = -0.06
        turns[sd] = q_mul(q_axis(Y, np.full(n, sign * 0.28)), np.broadcast_to(REST_Q[sd + 'Foot'], (n, 4)))
    clip.hips[:] = [0, 0, 0]
    clip.hips[:, 1] = s.body.rest['Hips'][1] - 0.02 - 0.2 * down
    clip.hips[:, 2] = -0.03 - 0.17 * down
    for name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'):
        clip.turns[:, I[name]] = REST_Q[name]
    side = np.broadcast_to(X, (n, 3))
    branch(clip, 'Hips', q_axis_each(side, 0.86 * down - 0.04))
    branch(clip, 'Spine1', q_axis_each(side, 0.10 * down))
    branch(clip, 'Neck', q_axis_each(side, -0.5 * down))
    for sd, sign in (('Left', 1), ('Right', -1)):
        C.leg(clip, sd, feet[:, I[sd + 'Foot']], [sign * 0.36, 0, 1], turns[sd])
    chest = clip.places()[:, [I['LeftArm'], I['RightArm']]].mean(1)
    # The arms swing from the shoulders, a moment behind the hips.
    late = 0.5 + 0.5 * np.cos(t - 0.22)
    angle = -1.95 * late + 0.06 * (1 - late)
    hold = chest + np.stack([0 * t, np.sin(angle) * 0.5, np.cos(angle) * 0.5], 1)
    for sd, sign in (('Left', 1), ('Right', -1)):
        reach(clip, sd, hold + np.array([sign * 0.045, 0, 0]), [sign, -0.2, -0.3])
    C.hands(clip, 3, 3, life=0)
    return clip


def soccer(idle):
    """A pass with the inside of the right foot, stood on the left, and back to standing."""
    n = round(1.6 * FPS)
    clip = held(idle, 0, n)
    was, turns = clip.places(), {sd: clip.of(sd + 'Foot').copy() for sd in ('Left', 'Right')}
    side = np.broadcast_to(X, (n, 3))
    on = curve([(0, 0), (0.22, 1), (0.74, 1), (1, 0)], n)
    swing = curve([(0, 0), (0.12, 0), (0.33, -1), (0.47, 1), (0.6, 1.25), (0.9, 0), (1, 0)], n)
    left, right = was[:, I['LeftFoot']], was[:, I['RightFoot']]
    # The weight goes over the left foot, that knee softens, and the hips turn with the leg.
    clip.hips[:, 0] += on * (left[:, 0] - clip.hips[:, 0]) * 0.78
    clip.hips[:, 1] -= on * 0.045
    clip.hips[:, 2] += 0.04 * swing * on
    branch(clip, 'Hips', q_mul(q_axis(Y, 0.24 * swing), q_axis_each(side, 0.10 * on - 0.08 * swing)))
    branch(clip, 'Spine1', q_mul(q_axis(Y, -0.38 * swing), q_axis_each(side, 0.08 * on)))
    branch(clip, 'Neck', q_mul(q_axis(Y, 0.12 * swing), q_axis_each(side, 0.22 * on)))
    lift = 0.13 * np.clip(-swing, 0, 1) + 0.05 * np.clip(swing, 0, 1) + 0.06 * on * (1 - np.abs(np.clip(swing, -1, 1)))
    goal = right + np.stack([on * (left[:, 0] - right[:, 0]) * 0.18, lift, np.where(swing < 0, 0.42, 0.40) * swing], 1)
    out = np.clip(swing, -0.2, 1) * 0.0 + 0.75 * on * curve([(0, 0), (0.3, 0.3), (0.45, 1), (0.6, 0.8), (0.85, 0), (1, 0)], n)
    foot = q_mul(q_axis(Y, -out), q_mul(q_axis(X, 0.5 * np.clip(-swing, 0, 1) - 0.12 * np.clip(swing, 0, 1)), turns['Right']))
    C.leg(clip, 'Left', left, q_turn(idle.of('LeftFoot')[:1].repeat(n, 0), np.array([0, 0.8, 0.6])), turns['Left'])
    C.leg(clip, 'Right', goal, np.stack([-0.15 - 0.9 * out, 0 * out, 1 + 0 * out], 1), foot)
    # The arms balance it: the left comes forward and out as the right leg goes back.
    for sd, sign in (('Left', 1), ('Right', -1)):
        branch(clip, sd + 'Arm', q_mul(q_axis(Z, sign * 0.42 * on), q_axis(X, sign * 0.75 * swing * on)))
        branch(clip, sd + 'ForeArm', q_axis_each(side, -0.35 * on))
    C.hands(clip, 0.6, 0.6, life=0.2)
    return clip


def keeper(s):
    """A goalkeeper's crouch, on the toes, hands ready, shifting from foot to foot."""
    clip = held(s.stand('18_08', 2.0, 10.6, 5.0, 8.4, blend=24), 0, round(4.633 * FPS))
    n = len(clip)
    t = np.arange(n) / n * 2 * np.pi
    side = np.broadcast_to(X, (n, 3))
    for name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'):
        clip.turns[:, I[name]] = REST_Q[name]
    sway = 0.07 * np.sin(2 * t) + 0.02 * np.sin(5 * t)
    clip.hips = np.stack([sway, s.body.rest['Hips'][1] - 0.17 + 0.02 * np.cos(4 * t), np.full(n, -0.10)], 1)
    branch(clip, 'Hips', q_axis_each(side, 0.42 + 0.02 * np.sin(4 * t)))
    branch(clip, 'Spine1', q_axis_each(side, np.full(n, 0.12)))
    branch(clip, 'Neck', q_axis_each(side, np.full(n, -0.42)))
    for sd, sign in (('Left', 1), ('Right', -1)):
        lift = 0.035 * np.clip(-sign * np.sin(2 * t + 0.6), 0, 1) ** 2
        goal = np.stack([np.full(n, sign * 0.25), s.body.rest['LeftFoot'][1] + lift, np.full(n, -0.04)], 1)
        turn = q_mul(q_axis(Y, np.full(n, sign * 0.35)), np.broadcast_to(REST_Q[sd + 'Foot'], (n, 4)))
        C.leg(clip, sd, goal, [sign * 0.42, 0, 1], turn)
        top = clip.places()[:, I[sd + 'Arm']]
        reach(clip, sd, top + np.stack([sign * (0.17 + 0.02 * np.sin(2 * t)), -0.27 + 0.03 * np.sin(4 * t + sign), np.full(n, 0.3)], 1), [sign * 0.9, -0.5, -0.3], palm=[-sign * 0.35, -0.2, 0.9])
    C.hands(clip, 0.35, 0.35, life=0.1)
    return clip


SWUM = 1.45  # how high above its place the game expects a swimmer's hips to be


def breaststroke(s):
    clip = s.take('125_02', 9.0, 33.0)
    C.onward_face(clip)
    off, a, b = C.best_loop(clip, 1.6, 3.4, blend=10)
    out, travel = C.close(clip, a, b, 10)
    C.in_place(out, travel)
    out.hips[:, 1] += SWUM - out.hips[:, 1].mean()
    C.hands(out, 0.25, 0.25, life=0)
    out.off = off
    return out


def treading(s):
    """Upright in deep water: hands sculling, legs circling."""
    n = 3 * FPS
    clip = held(s.stand('18_08', 2.0, 10.6, 5.0, 8.4, blend=24), 0, n)
    t = np.arange(n) / n * 4 * np.pi
    side = np.broadcast_to(X, (n, 3))
    for name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'):
        clip.turns[:, I[name]] = REST_Q[name]
    clip.hips = np.stack([0.01 * np.sin(t / 2), SWUM + 0.025 * np.sin(t), 0 * t], 1)
    branch(clip, 'Hips', q_axis_each(side, 0.12 + 0.03 * np.sin(t)))
    branch(clip, 'Neck', q_axis_each(side, np.full(n, -0.16)))
    hip = clip.places()
    for sd, sign in (('Left', 1), ('Right', -1)):
        phase = t + (0 if sign > 0 else np.pi)
        goal = hip[:, I[sd + 'UpLeg']] + np.stack([sign * (0.12 + 0.08 * np.cos(phase)), -0.66 + 0.09 * np.sin(phase), 0.08 + 0.13 * np.cos(phase + 0.6)], 1)
        point = q_mul(q_axis(X, 0.75 + 0.25 * np.sin(phase)), np.broadcast_to(REST_Q[sd + 'Foot'], (n, 4)))
        C.leg(clip, sd, goal, [sign * 0.75, 0.2, 1], point)
        top = clip.places()[:, I[sd + 'Arm']]
        reach(clip, sd, top + np.stack([sign * (0.22 + 0.13 * np.cos(t)), -0.26 + 0.03 * np.sin(2 * t), 0.24 + 0.04 * np.sin(t)], 1), [sign * 0.8, -0.6, -0.3], palm=[sign * 0.25, -0.95, 0])
    C.hands(clip, 0.3, 0.3, life=0)
    return clip


def guard(s):
    """Judo's natural stance: knees soft, hands up to take a hold, shifting."""
    clip = held(s.stand('18_08', 2.0, 10.6, 5.0, 8.4, blend=24), 0, round(3.3 * FPS))
    n = len(clip)
    t = np.arange(n) / n * 2 * np.pi
    side = np.broadcast_to(X, (n, 3))
    for name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'):
        clip.turns[:, I[name]] = REST_Q[name]
    clip.hips = np.stack([0.03 * np.sin(t), s.body.rest['Hips'][1] - 0.075 + 0.012 * np.cos(2 * t), 0.015 * np.sin(t + 1) - 0.02], 1)
    branch(clip, 'Hips', q_mul(q_axis(Y, np.full(n, -0.22)), q_axis_each(side, 0.12 + 0.02 * np.sin(2 * t))))
    branch(clip, 'Spine1', q_mul(q_axis(Y, 0.12 + 0.04 * np.sin(t)), q_axis_each(side, np.full(n, 0.08))))
    branch(clip, 'Neck', q_mul(q_axis(Y, 0.10 - 0.04 * np.sin(t)), q_axis_each(side, np.full(n, -0.14))))
    for sd, sign, ahead in (('Left', 1, 0.16), ('Right', -1, -0.16)):
        goal = np.tile([sign * 0.15, s.body.rest['LeftFoot'][1], ahead - 0.05], (n, 1))
        turn = q_mul(q_axis(Y, np.full(n, sign * 0.3 - 0.12)), np.broadcast_to(REST_Q[sd + 'Foot'], (n, 4)))
        C.leg(clip, sd, goal, [sign * 0.32 - 0.12, 0, 1], turn)
        top = clip.places()[:, I[sd + 'Arm']]
        reach(clip, sd, top + np.stack([-sign * (0.02 + 0.02 * np.sin(t)), -0.1 + 0.03 * np.sin(2 * t + sign), np.full(n, 0.36 + 0.04 * (sign > 0))], 1), [sign * 0.6, -0.9, -0.2], palm=[-sign * 0.75, -0.4, 0.45])
    C.hands(clip, 1.0, 1.0, life=0.15)
    return clip


def takedown(s, stance):
    """A throw to the ground from close in. The one throwing steps in low, lifts and lets down; the
    other goes over backwards, slaps the mat and lies there; then sits up and stands."""
    n = round(3.5 * FPS)
    # The step in, the crouch and the lift: someone walking up to a box and picking it up.
    lift = s.take('69_70', 0, None)
    return throwing(s, stance, lift, n), *falling(s, stance, n)


def throwing(s, stance, lift, n):
    y = lift.hips[:, 1]
    lowest = int(np.argmin(y[: len(y) // 2 + 1]))
    way = lift.hips[lowest] - lift.hips[0]
    up = lowest + int(np.argmax(y[lowest:] > 0.84))
    clip = lift.cut(max(0, lowest - round(1.15 * FPS)), up)
    clip.turn_all(q_axis(Y, -np.arctan2(way[0], way[2])))
    C.plant(clip)
    start = clip.places()[0][[I['LeftFoot'], I['RightFoot']]].mean(0)
    clip.hips -= [start[0], 0, start[2]]
    end = held(stance, 0, 40)
    end.hips = end.hips + [clip.hips[-1, 0], 0, clip.hips[-1, 2]]
    clip = join([held(stance, 0, 12), clip, end], 11)
    clip = stretch(clip, 3.5) if len(clip) != n else clip
    C.plant(clip, drop=False)
    C.hands(clip, 1.4, 1.4, life=0.1)
    return clip


def falling(s, stance, n):
    whole = s.take('113_08', 0, None)
    C.ahead(whole, 20)
    C.plant(whole)
    y = whole.hips[:, 1]
    # Flat on the back: hips and neck both down.
    neck = whole.places()[:, I['Neck'], 1]
    up = int(np.flatnonzero((y < 0.19) & (neck < neck.min() + 0.04))[-1])
    flat = whole.cut(up - 24, up)
    # Up again, from flat on the back.
    rise = whole.cut(up - 24, len(whole))
    still = np.flatnonzero(rise.hips[:, 1] > 0.9)
    rise = rise.cut(0, min(len(rise), int(still[0]) + 30))
    feet = rise.places()[-1][[I['LeftFoot'], I['RightFoot']]].mean(0)
    # The fall: feet swept up from under them, back to the mat, one arm slapping it.
    air = held(stance, 0, n)
    target = held(flat, 0, n)
    target.hips = target.hips - target.hips[0] * [1, 0, 1] + [-0.05, 0, -0.62]
    go = curve([(0, 0), (0.26, 0), (0.47, 1), (1, 1)], n)
    clip = mix(air, target, go)
    k = np.linspace(0, 1, n)
    # Lifted before they drop, and a small bounce as they land.
    flight = np.clip((k - 0.24) / (0.46 - 0.24), 0, 1)
    clip.hips[:, 1] = air.hips[:, 1] * (1 - flight**1.9) + target.hips[:, 1] * flight**1.9 + 0.05 * np.sin(np.pi * flight) * (flight < 1)
    clip.hips[:, 1] += 0.025 * np.exp(-(((k - 0.52) / 0.02) ** 2))
    side = body_axis(clip, X)
    legs = curve([(0, 0), (0.24, 0), (0.42, 1), (0.52, 0.75), (0.72, 0), (1, 0)], n)
    for sd, sign in (('Left', 1), ('Right', -1)):
        # Legs fly up, then come to rest.
        branch(clip, sd + 'UpLeg', q_axis_each(side, -legs * (1.05 + 0.12 * sign)))
        branch(clip, sd + 'Leg', q_axis_each(side, legs * 0.75))
        arm = curve([(0, 0), (0.24, 0), (0.4, 1), (0.47, 0.25), (0.6, 0), (1, 0)], n)
        branch(clip, sd + 'Arm', q_axis_each(side, -arm * 1.2))
    # The chin stays tucked in, off the mat.
    branch(clip, 'Neck', q_axis_each(side, curve([(0, 0), (0.25, 0), (0.4, 0.55), (0.56, 0.35), (0.8, 0.05), (1, 0.05)], n)))
    floor(clip)
    C.hands(clip, 0.9, 0.9, life=0.1)
    C.hands(rise, 0.8, 0.8, life=0.2)
    # Getting up starts exactly as the fall ends.
    rise.hips -= [feet[0], 0, feet[2]]
    here = held(clip, n - 1, len(rise))
    here.hips = here.hips + (rise.hips[0] - clip.hips[-1]) * [1, 0, 1]
    ease_in = 1 - C.ease(np.clip(np.arange(len(rise)) / 20, 0, 1))
    up = mix(rise, here, ease_in)
    C.hands(up, 0.8, 0.8, life=0.2)
    return clip, up


def floor(clip):
    """Keeps every joint above the mat."""
    low = {n: 0.1 for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head')}
    places = clip.places()
    under = np.max([np.clip(h - places[:, I[n], 1], 0, None) for n, h in low.items()], 0)
    clip.hips[:, 1] += under


def describe(clip, loops, name):
    """What the game must know about a clip: its length, and where it starts and ends."""
    first, last = clip.hips[0], clip.hips[-1]
    feet = lambda f: clip.places()[f][[I['LeftFoot'], I['RightFoot']]].mean(0)
    item = {'duration': round((len(clip) - (0 if loops else 1)) / FPS, 3), 'loops': loops}
    if hasattr(clip, 'stride'):
        item['stride'] = round(clip.stride, 3)
        # How many strides (two steps) it has, and how far into the first the left foot is furthest
        # ahead: what keeps a walk and a jog in step while one turns into the other.
        places = clip.places()
        ahead = np.fft.rfft(places[:, I['LeftFoot'], 2] - places[:, I['RightFoot'], 2])
        item['strides'] = int(np.argmax(np.abs(ahead[1:5])) + 1)
        item['phase'] = round(float(-np.angle(ahead[item['strides']]) / (2 * np.pi) % 1), 3)
    return item


if __name__ == '__main__':
    data, packs, recordings, out = sys.argv[sys.argv.index('--') + 1 :][:4]
    studio = Studio(data, packs, recordings)
    made = everything(studio)
    C.write(made, studio.body, os.path.join(out, 'animations.glb'), CREDIT)
    about = {name: describe(clip, loops, name) for name, (clip, loops) in made.items()}
    for name, (clip, loops) in made.items():
        if name.startswith('Takedown') or name == 'GettingUp':
            about[name]['end'] = [round(float(v), 3) for v in clip.hips[-1, [0, 2]]]
            if name == 'GettingUp':
                about[name]['start'] = [round(float(v), 3) for v in clip.hips[0, [0, 2]]]
        slip = C.slide(clip, getattr(clip, 'travel', (0, 0)))
        places = clip.places()
        lean = (places[:, I['Neck'], 2] - places[:, [I['LeftFoot'], I['RightFoot']], 2].mean(1)).mean()
        print(name, about[name], f'slip {slip:.1f} cm/s lean {lean:.2f}', 'closes to', round(getattr(clip, 'off', 0), 3), 'hips', clip.hips[:, 1].min().round(2), clip.hips[:, 1].max().round(2))
    json.dump({'hips': round(float(studio.body.rest['Hips'][1]), 4), 'clips': about}, open(os.path.join(out, 'animations.json'), 'w'), indent=1)

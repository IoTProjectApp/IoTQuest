"""The game's skeleton: which bones, how each lies at rest, and which of the body's own finer bones
each stands in for. Everyone shares the rest directions (arms out, palms down, legs straight), so
that one recorded movement fits every body; only the joints' places differ.

Bone names keep the 'mixamorig' prefix, a common naming scheme for human rigs that the game, its
Character Editor and most animation tools understand.
"""
import numpy as np

PREFIX = 'mixamorig'


def axes(x, y):
    x, y = np.array(x, float), np.array(y, float)
    y /= np.linalg.norm(y)
    x -= y * x.dot(y)
    x /= np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1)


FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
# name: (parent, the body's own joint, the finer bones whose skin it moves)
BONES = {
    'Hips': (None, 'root____head', ['root', 'pelvis.L', 'pelvis.R', 'spine05']),
    'Spine': ('Hips', 'spine04____head', ['spine04', 'spine03']),
    'Spine1': ('Spine', 'spine02____head', ['spine02']),
    'Spine2': ('Spine1', 'spine01____head', ['spine01', 'breast.L', 'breast.R']),
    'Neck': ('Spine2', 'neck01____head', ['neck01', 'neck02', 'neck03']),
    'Head': ('Neck', 'head____head', ['head']),
    'HeadTop_End': ('Head', None, []),
    'LeftEye': ('Head', 'eye.L____head', ['eye.L']),
    'RightEye': ('Head', 'eye.R____head', ['eye.R']),
}
REST = {n: np.eye(3) for n in BONES}
for side, s, sign in (('Left', 'L', 1), ('Right', 'R', -1)):
    arm = axes([0, 0, -sign], [sign, 0, 0])
    leg = axes([-1, 0, 0], [0, -1, 0])
    thumb = axes([0.36 * sign, 0.06, -0.93 * sign], [0.76 * sign, -0.42, 0.49])
    chain = {
        'Shoulder': ('Spine2', 'clavicle', ['clavicle', 'shoulder01'], axes([0, 0, -sign], [0.96 * sign, -0.28, 0])),
        'Arm': (side + 'Shoulder', 'upperarm01', ['upperarm01', 'upperarm02'], arm),
        'ForeArm': (side + 'Arm', 'lowerarm01', ['lowerarm01', 'lowerarm02'], arm),
        'Hand': (side + 'ForeArm', 'wrist', ['wrist'] + [f'metacarpal{i}' for i in (1, 2, 3, 4)], arm),
        'UpLeg': ('Hips', 'upperleg01', ['upperleg01', 'upperleg02'], leg),
        'Leg': (side + 'UpLeg', 'lowerleg01', ['lowerleg01', 'lowerleg02'], leg),
        'Foot': (side + 'Leg', 'foot', ['foot'], axes([-1, 0, 0], [0, -0.581, 0.814])),
        'ToeBase': (side + 'Foot', 'toe1-1', [], axes([-1, 0, 0], [0, 0, 1])),
        'Toe_End': (side + 'ToeBase', None, [], axes([-1, 0, 0], [0, 0, 1])),
    }
    for name, (parent, joint, own, rest) in chain.items():
        BONES[side + name] = (parent, joint and f'{joint}.{s}____head', [f'{o}.{s}' for o in own])
        REST[side + name] = rest
    for f, finger in enumerate(FINGERS, 1):
        for k in (1, 2, 3, 4):
            name = f'{side}Hand{finger}{k}'
            BONES[name] = (
                f'{side}Hand{finger}{k - 1}' if k > 1 else side + 'Hand',
                f'finger{f}-{k}.{s}____head' if k < 4 else f'finger{f}-3.{s}____tail',
                [f'finger{f}-{k}.{s}'] if k < 4 else [],
            )
            REST[name] = thumb if f == 1 else arm
NAMES = list(BONES)
INDEX = {n: i for i, n in enumerate(NAMES)}


def owner_of(rig):
    """Which of our bones moves the skin of each of the body's finer bones."""
    owners = {fine: n for n, (_, _, own) in BONES.items() for fine in own}
    for fine in rig:
        if fine in owners:
            continue
        side = 'Left' if fine.endswith('.L') else 'Right'
        if fine.startswith('toe'):
            owners[fine] = side + 'ToeBase'
        else:
            # Face, jaw, tongue and scalp: the skull carries them, expressions move them.
            up = fine
            while up and up not in owners:
                up = rig[up]['parent']
            owners[fine] = owners.get(up, 'Hips')
    return owners


def skin_weights(library):
    """(vertices x bones) from the body's own weights."""
    table = np.zeros((library.count, len(NAMES)))
    owners = owner_of(library.rig)
    for fine, pairs in library.weights.items():
        column = INDEX[owners.get(fine, 'Hips')]
        for vertex, weight in pairs:
            table[int(vertex), column] += weight
    total = table.sum(1, keepdims=True)
    table[total[:, 0] <= 0, INDEX['Hips']] = 1
    return table / np.maximum(table.sum(1, keepdims=True), 1e-9)


def turn_between(a, b):
    """The smallest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a.dot(b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def rest_pose(library, verts):
    """Where each joint is in the shape as modelled, how each bone turns to reach the rest pose
    and where its joint is then: (places, turns, rest places), all by bone."""
    at = {}
    for name, (_, joint, _) in BONES.items():
        if joint:
            at[name] = library.joint(verts, joint)
    at['HeadTop_End'] = np.array([0, verts[:13380, 1].max(), at['Head'][2]])
    for side, s in (('Left', 'L'), ('Right', 'R')):
        toes = np.stack([library.joint(verts, f'toe{i}-1.{s}____head') for i in (1, 2, 3, 4, 5)])
        at[side + 'ToeBase'] = toes.mean(0)
        tips = np.stack([library.bone(verts, f'toe{i}-{3 if i > 1 else 2}.{s}')[1] for i in (1, 2, 3)])
        at[side + 'Toe_End'] = tips.mean(0)
    turns = {n: np.eye(3) for n in NAMES}
    for side, sign in (('Left', 1), ('Right', -1)):
        x = np.array([sign, 0, 0.0])
        upper = turn_between(at[side + 'ForeArm'] - at[side + 'Arm'], x)
        fore = turn_between(upper @ (at[side + 'Hand'] - at[side + 'ForeArm']), x) @ upper
        # The hand: its middle finger out along the arm, the palm down.
        knuckle = lambda f: at[f'{side}Hand{f}1']
        along = knuckle('Middle') - at[side + 'Hand']
        across = knuckle('Index') - knuckle('Pinky')
        was = axes(across, along)
        hand = axes([0, 0, 1], x) @ was.T
        # The forearm shares the hand's twist, as real ones do.
        twist = hand @ fore.T
        angle = np.arctan2(twist[2, 1] - twist[1, 2], twist[1, 1] + twist[2, 2]) * 0.5
        c, k = np.cos(angle), np.sin(angle)
        fore = np.array([[1, 0, 0], [0, c, -k], [0, k, c]]) @ fore
        turns.update({side + 'Arm': upper, side + 'ForeArm': fore, side + 'Hand': hand})
        for finger in FINGERS:
            last = hand
            for i in (1, 2, 3):
                bone = f'{side}Hand{finger}{i}'
                if finger != 'Thumb':
                    way = last @ (at[f'{side}Hand{finger}{i + 1}'] - at[bone])
                    # Fingers keep the little spread they have, but lie flat and straight.
                    flat = np.array([way[0], 0, way[2] * 0.5])
                    last = turn_between(way, flat) @ last
                turns[bone] = last
            turns[f'{side}Hand{finger}4'] = last
        down = np.array([0, -1.0, 0])
        thigh = turn_between(at[side + 'Leg'] - at[side + 'UpLeg'], down)
        shin = turn_between(at[side + 'Foot'] - at[side + 'Leg'], down)
        # The foot stays flat, turned to point straight ahead.
        ahead = at[side + 'ToeBase'] - at[side + 'Foot']
        yaw = np.arctan2(ahead[0], ahead[2])
        c, k = np.cos(-yaw), np.sin(-yaw)
        foot = np.array([[c, 0, k], [0, 1, 0], [-k, 0, c]])
        turns.update({side + 'UpLeg': thigh, side + 'Leg': shin, side + 'Foot': foot})
        turns[side + 'ToeBase'] = turns[side + 'Toe_End'] = foot
    rest = {}
    for name in NAMES:
        parent = BONES[name][0]
        rest[name] = (
            at[name].copy()
            if parent is None
            else rest[parent] + turns[parent] @ (at[name] - at[parent])
        )
    return at, turns, rest


def to_rest(points, weights, at, turns, rest, directions=None):
    """Moves points (as modelled) to where they must be in the rest pose for the skeleton to bring
    them back exactly when it takes the modelled pose. Also turns `directions` (n x k x 3)."""
    # For each bone, the move from the rest pose back to the modelled one.
    back = np.stack([turns[n].T for n in NAMES])
    shift = np.stack([at[n] - turns[n].T @ rest[n] for n in NAMES])
    m = np.einsum('vb,bij->vij', weights, back)
    s = weights @ shift
    inverse = np.linalg.inv(m)
    moved = np.einsum('vij,vj->vi', inverse, points - s)
    if directions is None:
        return moved
    return moved, [np.einsum('vij,vj->vi', inverse, d) for d in directions], m

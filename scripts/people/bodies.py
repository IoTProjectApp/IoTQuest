"""The skeleton that clips are made on: an ordinary grown body. Everyone else plays them scaled to
their own height (three-characters.js)."""
import numpy as np

from body import Library
from capture import Body
from skeleton import rest_pose


def reference(data, packs):
    library = Library(data, packs)
    verts = library.shape(gender=0.5, age=30, muscle=0.55, weight=0.5, height=0.52, proportions=0.7, race={'caucasian': 1})
    _, _, rest = rest_pose(library, verts)
    # Standing in shoes with a sole of 2 cm, in metres.
    floor = verts[:13380, 1].min() - 0.2
    return Body({n: (p - [0, floor, 0]) / 10 for n, p in rest.items()})

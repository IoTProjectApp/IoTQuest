"""Pictures for the people's skin, clothes and hair, as arrays (rows from the bottom up, as
texture coordinates run)."""
import os
import tempfile

import bpy
import numpy as np


def load(path, width=None, data=False):
    image = bpy.data.images.load(path, check_existing=False)
    if data:
        image.colorspace_settings.name = 'Non-Color'
    if width and image.size[0] != width:
        image.scale(width, max(1, round(image.size[1] * width / image.size[0])))
    w, h = image.size
    out = np.empty(w * h * 4, 'float32')
    image.pixels.foreach_get(out)
    bpy.data.images.remove(image)
    return out.reshape(h, w, 4)


def encode(pixels, quality=82):
    """The picture as WebP."""
    pixels = np.clip(pixels, 0, 1).astype('float32')
    h, w = pixels.shape[:2]
    if pixels.shape[2] == 3:
        pixels = np.concatenate([pixels, np.ones((h, w, 1), 'float32')], 2)
    clear = bool(pixels[..., 3].min() < 0.999)
    image = bpy.data.images.new('out', w, h, alpha=clear)
    image.alpha_mode = 'CHANNEL_PACKED' if clear else 'NONE'
    image.pixels.foreach_set(pixels.ravel())
    image.file_format = 'WEBP'
    path = os.path.join(tempfile.mkdtemp(prefix='people-'), 'out.webp')
    image.save(filepath=path, quality=quality)
    bpy.data.images.remove(image)
    raw = open(path, 'rb').read()
    os.remove(path)
    os.rmdir(os.path.dirname(path))
    return raw


def sample(picture, u, v):
    """The picture's colour at texture coordinates, blended between pixels."""
    h, w = picture.shape[:2]
    x, y = np.clip(u * w - 0.5, 0, w - 1.001), np.clip(v * h - 0.5, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    return (picture[y0, x0] * (1 - fx) + picture[y0, x1] * fx) * (1 - fy) + (
        picture[y1, x0] * (1 - fx) + picture[y1, x1] * fx
    ) * fy


def resize(picture, w, h):
    # Halved first, so that shrinking loses no detail unfairly.
    while picture.shape[0] >= 2 * h and picture.shape[1] >= 2 * w:
        a = picture[: picture.shape[0] // 2 * 2, : picture.shape[1] // 2 * 2]
        picture = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    v, u = np.mgrid[0:h, 0:w]
    return sample(picture, (u + 0.5) / w, (v + 0.5) / h)


def covered(uv, size):
    """Which pixels the triangles (n x 3 x 2 texture coordinates) cover."""
    w, h = size
    mask = np.zeros((h, w), bool)
    p = uv * [w, h] - 0.5
    lo = np.floor(p.min(1)).astype(int).clip(0, [w - 1, h - 1])
    hi = np.ceil(p.max(1)).astype(int).clip(0, [w - 1, h - 1])
    for t, (x0, y0), (x1, y1) in zip(p, lo, hi):
        ys, xs = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        a, b, c = t
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        s = ((b[0] - xs) * (c[1] - ys) - (b[1] - ys) * (c[0] - xs)) / area
        r = ((c[0] - xs) * (a[1] - ys) - (c[1] - ys) * (a[0] - xs)) / area
        mask[y0 : y1 + 1, x0 : x1 + 1] |= (s > -0.02) & (r > -0.02) & (1 - s - r > -0.02)
    return mask


def paint(uv, values, size):
    """Values given at the triangles' corners (n x 3), blended across them."""
    w, h = size
    out = np.zeros((h, w), 'float32')
    p = uv * [w, h] - 0.5
    lo = np.floor(p.min(1)).astype(int).clip(0, [w - 1, h - 1])
    hi = np.ceil(p.max(1)).astype(int).clip(0, [w - 1, h - 1])
    for t, (va, vb, vc), (x0, y0), (x1, y1) in zip(p, values, lo, hi):
        if max(va, vb, vc) <= 0.002:
            continue
        ys, xs = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        a, b, c = t
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        s = ((b[0] - xs) * (c[1] - ys) - (b[1] - ys) * (c[0] - xs)) / area
        r = ((c[0] - xs) * (a[1] - ys) - (c[1] - ys) * (a[0] - xs)) / area
        q = 1 - s - r
        inside = (s > -0.08) & (r > -0.08) & (q > -0.08)
        here = out[y0 : y1 + 1, x0 : x1 + 1]
        here[inside] = (va * s + vb * r + vc * q)[inside]
    return out.clip(0, 1)


def spread(picture, mask, steps=8):
    """Colours just outside the covered part, so that no edge shows when seen from far away; the
    rest is the covered part's average."""
    out, known = picture.copy(), mask.copy()
    mean = picture[mask].mean(0) if mask.any() else np.zeros(picture.shape[2])
    for _ in range(steps):
        total, count = np.zeros_like(out), np.zeros(known.shape, 'float32')
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(out, (dy, dx), (0, 1)) * k[..., None]
            count += k
        new = ~known & (count > 0)
        out[new] = total[new] / count[new][:, None]
        known |= new
    out[~known] = mean
    return out


def blur(picture, r):
    """A soft average over about r pixels, wrapping at the edges."""
    out = picture
    for _ in range(3):
        for axis in (0, 1):
            pad = np.concatenate(
                [np.take(out, range(-r - 1, 0), axis), out, np.take(out, range(r), axis)], axis
            )
            total = np.cumsum(pad, axis, dtype='float64')
            n = out.shape[axis]
            out = (
                np.take(total, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(total, range(n), axis)
            ) / (2 * r + 1)
    return out.astype('float32')


def normals(height, strength):
    """A normal map from heights."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], 2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5).astype('float32')


def rgb(text):
    return np.array([int(text[i : i + 2], 16) / 255 for i in (1, 3, 5)], 'float32')


def light(picture):
    return picture[..., :3] @ np.array([0.2126, 0.7152, 0.0722], 'float32')

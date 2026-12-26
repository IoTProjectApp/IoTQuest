"""Writes .glb files: skinned meshes with expressions, their pictures, and animations."""
import json
import struct

import numpy as np

SIZES = {np.dtype('float32'): 5126, np.dtype('uint16'): 5123, np.dtype('uint32'): 5125, np.dtype('uint8'): 5121}
KINDS = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


class Glb:
    def __init__(self, about):
        self.data = bytearray()
        self.doc = {
            'asset': {'version': '2.0', 'generator': 'IoT Quest scripts/people', 'copyright': about},
            'scene': 0,
            'scenes': [{'nodes': []}],
            'nodes': [],
            'accessors': [],
            'bufferViews': [],
        }

    def add(self, key, item):
        self.doc.setdefault(key, []).append(item)
        return len(self.doc[key]) - 1

    def view(self, raw, **more):
        while len(self.data) % 4:
            self.data.append(0)
        at = len(self.data)
        self.data += raw
        return self.add('bufferViews', {'buffer': 0, 'byteOffset': at, 'byteLength': len(raw), **more})

    def accessor(self, array, bounds=False, target=None, normalized=False):
        array = np.ascontiguousarray(array)
        flat = array.reshape(len(array), -1)
        item = {
            'bufferView': self.view(array.tobytes(), **({'target': target} if target else {})),
            'componentType': SIZES[array.dtype],
            'count': len(array),
            'type': KINDS[flat.shape[1]],
        }
        if normalized:
            item['normalized'] = True
        if bounds:
            item['min'] = [float(v) for v in flat.min(0)]
            item['max'] = [float(v) for v in flat.max(0)]
        return self.add('accessors', item)

    def sparse(self, moved, least=1e-4):
        """Offsets that are nothing for most vertices: only the ones that move are written."""
        moved = np.asarray(moved, 'float32')
        rows = np.nonzero(np.abs(moved).max(1) > least)[0]
        item = {'componentType': 5126, 'count': len(moved), 'type': 'VEC3'}
        if len(rows):
            kept = moved[rows]
            item['sparse'] = {
                'count': len(rows),
                'indices': {'bufferView': self.view(rows.astype('uint16').tobytes()), 'componentType': 5123},
                'values': {'bufferView': self.view(kept.tobytes())},
            }
            item['min'] = [float(min(0, v)) for v in kept.min(0)]
            item['max'] = [float(max(0, v)) for v in kept.max(0)]
        else:
            item['min'] = item['max'] = [0.0, 0.0, 0.0]
        return self.add('accessors', item)

    def picture(self, raw, name, mime='image/webp'):
        image = self.add('images', {'name': name, 'mimeType': mime, 'bufferView': self.view(raw)})
        if not self.doc.get('samplers'):
            self.add('samplers', {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497})
        if mime == 'image/webp':
            for key in ('extensionsUsed', 'extensionsRequired'):
                if 'EXT_texture_webp' not in self.doc.setdefault(key, []):
                    self.doc[key].append('EXT_texture_webp')
            return self.add('textures', {'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': image}}})
        return self.add('textures', {'sampler': 0, 'source': image})

    def save(self, path):
        while len(self.data) % 4:
            self.data.append(0)
        self.doc['buffers'] = [{'byteLength': len(self.data)}]
        text = json.dumps(self.doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as file:
            file.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(self.data)))
            file.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
            file.write(struct.pack('<II', len(self.data), 0x004E4942) + self.data)
        return 28 + len(text) + len(self.data)


def quaternion(m):
    """(x, y, z, w) of a 3 x 3 turn."""
    t = np.trace(m)
    if t > 0:
        s = 2 * np.sqrt(t + 1)
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = 2 * np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k]))
        q = [0, 0, 0, (m[k, j] - m[j, k]) / s]
        q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    q = np.array(q)
    return q / np.linalg.norm(q)

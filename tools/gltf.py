"""Minimal glTF / GLB reader (standard library only)."""
import json, struct, os, base64


class Gltf:
    def __init__(self, path):
        self.dir = os.path.dirname(path)
        raw = open(path, 'rb').read()
        self.bin = None
        if raw[:4] == b'glTF':
            off = 12
            while off < len(raw):
                n, kind = struct.unpack_from('<I4s', raw, off)
                data = raw[off + 8: off + 8 + n]
                if kind == b'JSON':
                    self.j = json.loads(data)
                elif kind[:3] == b'BIN':
                    self.bin = data
                off += 8 + n
        else:
            self.j = json.loads(raw)
        self.bufs = {}

    def buf(self, i):
        if i not in self.bufs:
            b = self.j['buffers'][i]
            if 'uri' not in b:
                self.bufs[i] = self.bin
            elif b['uri'].startswith('data:'):
                self.bufs[i] = base64.b64decode(b['uri'].split(',', 1)[1])
            else:
                self.bufs[i] = open(os.path.join(self.dir, b['uri'].replace('%20', ' ')), 'rb').read()
        return self.bufs[i]

    def acc(self, i):
        """Accessor -> list of tuples (or scalars)."""
        a = self.j['accessors'][i]
        bv = self.j['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        fmt = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}[a['componentType']]
        size = struct.calcsize(fmt) * n
        stride = bv.get('byteStride') or size
        data = self.buf(bv['buffer'])
        base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        out = []
        for k in range(a['count']):
            v = struct.unpack_from('<' + fmt * n, data, base + k * stride)
            if a.get('normalized'):
                d = {'b': 127.0, 'B': 255.0, 'h': 32767.0, 'H': 65535.0}[fmt]
                v = tuple(x / d for x in v)
            out.append(v[0] if n == 1 else v)
        return out

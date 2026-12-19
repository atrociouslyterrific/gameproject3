#!/usr/bin/env python3
"""Unpack the original game's firearms (js/weapons_data.js) into one .glb each, for Studio's File > Import 3D.

usage: python3 roblox/tools/export_weapons.py            (from the repository root; writes roblox/models/<gun>.glb)

Each file holds the gun's parts as separate named meshes (body, slide, mag, sil …) sharing one material. The game
keeps the glow in the colour map's alpha; here the colour map is made opaque and the glow becomes its own emissive
map, because Roblox would read that alpha as transparency. Needs Pillow.
"""
import os, io, json, struct, base64, array
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, 'js', 'weapons_data.js'), encoding='utf-8').read()
DATA = json.loads(src[src.index('G.WEAPONDATA = ') + 15: src.rindex('}') + 1])
OUT = os.path.join(ROOT, 'roblox', 'models')


def image(url): return Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1])))
def png(im): b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()


def export(name, gun):
    blob, views, accessors, meshes, nodes, images = bytearray(), [], [], [], [], []

    def view(data, target=None):
        while len(blob) % 4: blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target: v['target'] = target
        blob.extend(data); views.append(v)
        return len(views) - 1

    def accessor(arr, ctype, kind, n, target, bounds=None):
        a = {'bufferView': view(arr.tobytes(), target), 'componentType': ctype, 'count': len(arr) // n, 'type': kind}
        if bounds: a['min'], a['max'] = bounds
        accessors.append(a)
        return len(accessors) - 1

    albedo = image(gun['tex']['albedo']).convert('RGBA')
    rgb, glow = albedo.convert('RGB'), albedo.getchannel('A')
    emissive = ImageChops.multiply(rgb, Image.merge('RGB', (glow, glow, glow)))
    lit = glow.getextrema()[1] > 8
    for im in (png(rgb), png(image(gun['tex']['norm']).convert('RGB')), png(image(gun['tex']['orm']).convert('RGB'))) + ((png(emissive),) if lit else ()):
        images.append({'bufferView': view(im), 'mimeType': 'image/png'})
    material = {'name': name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}},
                'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2}}
    if lit: material['emissiveTexture'] = {'index': 3}; material['emissiveFactor'] = [1, 1, 1]

    tris = 0
    for part, L in gun['parts'].items():
        q = array.array('H'); q.frombytes(base64.b64decode(L['pos']))
        nq = array.array('b'); nq.frombytes(base64.b64decode(L['nor']))
        uv = array.array('f'); uv.frombytes(base64.b64decode(L['uv']))
        idx = array.array('I' if L['i32'] else 'H'); idx.frombytes(base64.b64decode(L['idx']))
        b = L['box']
        pos, nor = array.array('f'), array.array('f')
        for i in range(L['nv']):
            for k in range(3): pos.append(b[k] + q[i * 3 + k] / 65535 * b[k + 3])
            x, y, z = nq[i * 3] / 127, nq[i * 3 + 1] / 127, nq[i * 3 + 2] / 127
            l = (x * x + y * y + z * z) ** 0.5 or 1
            nor.extend((x / l, y / l, z / l))
        lo = [min(pos[k::3]) for k in range(3)]; hi = [max(pos[k::3]) for k in range(3)]
        prim = {'attributes': {'POSITION': accessor(pos, 5126, 'VEC3', 3, 34962, (lo, hi)), 'NORMAL': accessor(nor, 5126, 'VEC3', 3, 34962),
                               'TEXCOORD_0': accessor(uv, 5126, 'VEC2', 2, 34962)},
                'indices': accessor(idx, 5125 if L['i32'] else 5123, 'SCALAR', 1, 34963), 'material': 0}
        meshes.append({'name': part, 'primitives': [prim]}); nodes.append({'name': part, 'mesh': len(meshes) - 1})
        tris += L['ni'] // 3
    # where things attach, as empty nodes: the muzzle, the ejection port, the sight …
    for key, at in gun['anchors'].items():
        if at: nodes.append({'name': 'at_' + key, 'translation': at})
    root = {'name': name, 'children': list(range(len(nodes)))}
    nodes.append(root)
    while len(blob) % 4: blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'export_weapons.py'}, 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes,
           'meshes': meshes, 'materials': [material], 'textures': [{'source': i, 'sampler': 0} for i in range(len(images))], 'images': images,
           'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
           'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    path = os.path.join(OUT, name + '.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(blob)
    print('%-8s %d parts (%s), %d triangles, %s glow, %d kB' % (name, len(gun['parts']), ' '.join(gun['parts']), tris, 'with' if lit else 'no', os.path.getsize(path) // 1024))


os.makedirs(OUT, exist_ok=True)
for name, gun in DATA.items(): export(name, gun)

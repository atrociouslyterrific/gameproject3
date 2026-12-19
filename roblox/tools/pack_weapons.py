#!/usr/bin/env python3
"""Pack the original game's firearms (js/weapons_data.js) into Luau data the Roblox client builds meshes from at runtime
(src/client/GunData, read by src/client/GunMesh.luau), so nothing has to be uploaded as an asset.

usage: python3 roblox/tools/pack_weapons.py        (from the repository root)

For each gun: one stream of bytes — every part's positions (uint16 x3, within its box), normals (int8 x3), texture
coordinates (uint16 x2) and triangle indices (uint16), then its colour map shrunk to TEX px, RGB, with the glow the
game keeps in the map's alpha added in. The stream is base64 and cut into modules small enough for Studio to hold.
Needs Pillow.
"""
import os, io, json, base64, array, shutil
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, 'js', 'weapons_data.js'), encoding='utf-8').read()
DATA = json.loads(src[src.index('G.WEAPONDATA = ') + 15: src.rindex('}') + 1])
OUT = os.path.join(ROOT, 'roblox', 'src', 'client', 'GunData')
TEX, CHUNK = 256, 180000

shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
manifest = ['-- Written by tools/pack_weapons.py. Do not edit by hand.', 'return {', '\ttex = %d,' % TEX]
for name, gun in DATA.items():
    blob, parts = bytearray(), []
    for part, L in gun['parts'].items():
        assert not L['i32']
        uv = array.array('f'); uv.frombytes(base64.b64decode(L['uv']))
        uq = array.array('H', (max(0, min(65535, round(v * 65535))) for v in uv))
        at = len(blob)
        blob += base64.b64decode(L['pos']) + base64.b64decode(L['nor']) + uq.tobytes() + base64.b64decode(L['idx'])
        parts.append('{ name = "%s", nv = %d, ni = %d, at = %d, box = { %s } }' % (part, L['nv'], L['ni'], at, ', '.join(repr(v) for v in L['box'])))
    im = Image.open(io.BytesIO(base64.b64decode(gun['tex']['albedo'].split(',', 1)[1]))).convert('RGBA')
    rgb, glow = im.convert('RGB'), im.getchannel('A')
    lit = ImageChops.add(rgb, ImageChops.multiply(rgb, Image.merge('RGB', (glow, glow, glow))))
    texAt = len(blob)
    blob += lit.resize((TEX, TEX), Image.LANCZOS).tobytes()
    b64 = base64.b64encode(bytes(blob)).decode()
    n = 0
    for i in range(0, len(b64), CHUNK):
        n += 1
        with open(os.path.join(OUT, '%s_%d.luau' % (name, n)), 'w') as f: f.write('return "%s"\n' % b64[i:i + CHUNK])
    manifest.append('\t%s = { chunks = %d, bytes = %d, texAt = %d, parts = {\n\t\t%s,\n\t} },' % (name, n, len(blob), texAt, ',\n\t\t'.join(parts)))
    print('%-8s %d bytes in %d modules' % (name, len(blob), n))
manifest.append('}')
open(os.path.join(OUT, 'init.luau'), 'w').write('\n'.join(manifest) + '\n')

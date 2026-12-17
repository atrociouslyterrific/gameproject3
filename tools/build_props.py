"""Pack the scanned street props (Poly Haven, CC0) into js/props_data.js.

usage: python3 -I tools/build_props.py assets-src/polyhaven/models js/props_data.js

Each folder under the first argument holds one model as downloaded: <name>_1k.gltf, its .bin and its 1k textures.
Out comes one JavaScript file: every object the game places (a file may hold two, a clean and a rusted one), each as
one or more parts (one per picture, plus anything that glows), each part twice over — the full mesh for close to,
and a much lighter one for further off — and the colour pictures shrunk to 512 px as data URLs, because a page opened
from file:// cannot load image or model files into WebGL any other way.
"""
import sys, os, io, json, math, struct, base64

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltf import Gltf
from PIL import Image

M = 16.6     # world units to a metre
TEX = 512    # size of the packed colour pictures
FAR = 700    # the lighter mesh has at most about this many triangles

# model folder -> the objects made from it: (name in the game, node names or None for all of them, options)
#   centre: the node whose own position becomes the object's middle (files that lay two versions side by side)
#   wall:   the object's back (its lowest z) is put on z = 0, so it can be hung on a wall facing +z
#   lay:    turned on its side to lie flat on the ground
#   scale:  made larger or smaller than life
#   paint_above: triangles above this height (metres) become a part of their own, flagged -1: glossy, and tinted by the game
OBJECTS = {
    'metal_trash_can': [('bin', ['metal_trash_can', 'metal_trash_can_lid', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right'], {'centre': 'metal_trash_can'}),
                        ('bin_rust', ['metal_trash_can_rust', 'metal_trash_can_rust_lid', 'metal_trash_can_rust_handle_left', 'metal_trash_can_rust_handle_right'], {'centre': 'metal_trash_can_rust'})],
    'exterior_aircon_unit': [('aircon', ['exterior_aircon_unit'], {'centre': 'exterior_aircon_unit', 'wall': True}),
                             ('aircon_rust', ['exterior_aircon_unit_rusted'], {'centre': 'exterior_aircon_unit_rusted', 'wall': True})],
    'street_lamp_02': [('wall_lamp', None, {})],          # already made with its back plate on z = 0
    'security_camera_01': [('camera', None, {'wall': True})],
    'utility_box_01': [('cabinet', None, {'wall': True})],
    'utility_box_02': [('cabinet_wide', None, {'wall': True})],
    'old_tyre': [('tyre', None, {'lay': True})],
    'cardboard_box_01': [('box', None, {})],
    'plastic_crate_02': [('crate', None, {})],
    'potted_plant_04': [('plant', None, {'scale': 3.2})],
    'water_manhole_cover': [('manhole', None, {})],
    'street_lamp_01': [('lamp_post', None, {})],
    'covered_car': [('covered_car', None, {})],
    'antique_katana_01': [('katana', None, {'paint_above': 0.012})],   # the blade (everything past the guard) is marked as polished, tintable steel
}


def quat_mat(q):
    x, y, z, w = q
    return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]


def node_xform(n):
    """A node's own placing as (3x3 matrix, translation)."""
    R = quat_mat(n.get('rotation', [0, 0, 0, 1]))
    s = n.get('scale', [1, 1, 1])
    return [[R[r][c] * s[c] for c in range(3)] for r in range(3)], n.get('translation', [0, 0, 0])


def apply(Mx, t, p):
    return tuple(Mx[r][0] * p[0] + Mx[r][1] * p[1] + Mx[r][2] * p[2] + t[r] for r in range(3))


def norm(v):
    l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0
    return (v[0] / l, v[1] / l, v[2] / l)


def thin(P, N, UV, I, target):
    """Merge every vertex that falls in the same box of a grid, coarser and coarser until few enough triangles are left."""
    mn = [min(p[i] for p in P) for i in range(3)]
    mx = [max(p[i] for p in P) for i in range(3)]
    span = max(mx[i] - mn[i] for i in range(3)) or 1.0
    best = None
    for cells in (56, 44, 34, 26, 20, 16, 12, 9, 7):
        size = span / cells
        ids, acc, remap = {}, [], []
        for p, n, uv in zip(P, N, UV):
            k = (int((p[0] - mn[0]) / size), int((p[1] - mn[1]) / size), int((p[2] - mn[2]) / size))
            j = ids.get(k)
            if j is None:
                j = ids[k] = len(acc)
                acc.append([0.0] * 9)
            a = acc[j]
            a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3] += n[0]; a[4] += n[1]; a[5] += n[2]; a[6] += uv[0]; a[7] += uv[1]; a[8] += 1
            remap.append(j)
        seen, out = set(), []
        for t in range(0, len(I), 3):
            a, b, c = remap[I[t]], remap[I[t + 1]], remap[I[t + 2]]
            if a == b or b == c or a == c:
                continue
            k = tuple(sorted((a, b, c)))
            if k in seen:
                continue
            seen.add(k)
            out += [a, b, c]
        best = ([(a[0] / a[8], a[1] / a[8], a[2] / a[8]) for a in acc], [norm(a[3:6]) for a in acc], [(a[6] / a[8], a[7] / a[8]) for a in acc], out)
        if len(out) // 3 <= target:
            break
    return best


def b64(fmt, values):
    return base64.b64encode(struct.pack('<%d%s' % (len(values), fmt), *values)).decode('ascii')


def pack(P, N, UV, I):
    mn = [min(p[i] for p in P) for i in range(3)]
    mx = [max(p[i] for p in P) for i in range(3)]
    sp = [(mx[i] - mn[i]) or 1e-6 for i in range(3)]
    pos = [max(0, min(65535, round((p[i] - mn[i]) / sp[i] * 65535))) for p in P for i in range(3)]
    nor = [max(-127, min(127, round(n[i] * 127))) for n in N for i in range(3)]
    uv = [c for t in UV for c in t]
    big = len(P) > 65535
    return {'nv': len(P), 'ni': len(I), 'box': [round(v, 4) for v in mn + sp], 'pos': b64('H', pos), 'nor': b64('b', nor), 'uv': b64('f', uv), 'idx': b64('I' if big else 'H', I), 'i32': big}


def main(src, out):
    data = {'tex': {}, 'obj': {}}
    for folder in sorted(OBJECTS):
        path = os.path.join(src, folder)
        files = [f for f in os.listdir(path) if f.endswith('.gltf')] if os.path.isdir(path) else []
        if not files:
            print('missing', folder)
            continue
        g = Gltf(os.path.join(path, files[0]))
        j = g.j
        byname = {n.get('name'): n for n in j['nodes']}
        for oname, names, opt in OBJECTS[folder]:
            nodes = [n for n in j['nodes'] if 'mesh' in n and (names is None or n.get('name') in names)]
            cx, cz = (byname[opt['centre']].get('translation', [0, 0, 0])[0], byname[opt['centre']].get('translation', [0, 0, 0])[2]) if 'centre' in opt else (0.0, 0.0)
            sc = M * opt.get('scale', 1.0)
            parts = {}   # (picture, glow) -> [positions, normals, uvs, indices]
            for n in nodes:
                Mx, t = node_xform(n)
                for prim in j['meshes'][n['mesh']]['primitives']:
                    mat = j['materials'][prim['material']]
                    mname = mat.get('name', '')
                    ti = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture', {}).get('index')
                    uri = j['images'][j['textures'][ti]['source']]['uri'] if ti is not None else None
                    if not uri or mname.endswith('_glass') or 'opacity' in uri:
                        continue   # panes of glass and cut-out grilles are left off: the game has no see-through pass for these
                    glow = 3.0 if mname.endswith('_bulb') else 0.0
                    P = g.acc(prim['attributes']['POSITION'])
                    N = g.acc(prim['attributes']['NORMAL'])
                    UV = g.acc(prim['attributes']['TEXCOORD_0'])
                    I = g.acc(prim['indices'])
                    W, Dn = [], []
                    for p, nn in zip(P, N):
                        w = apply(Mx, t, p)
                        w = (w[0] - cx, w[1], w[2] - cz)
                        d = norm(apply(Mx, (0, 0, 0), nn))
                        if opt.get('lay'):   # the wheel's axle, which lay along z, now stands up
                            w = (w[0], w[2], -w[1]); d = (d[0], d[2], -d[1])
                        W.append(w); Dn.append(d)
                    cut = opt.get('paint_above')
                    groups = {glow: I} if cut is None else {-1.0: [], glow: []}
                    if cut is not None:
                        for k in range(0, len(I), 3):
                            tri = I[k:k + 3]
                            groups[-1.0 if (W[tri[0]][1] + W[tri[1]][1] + W[tri[2]][1]) / 3 > cut else glow] += tri
                    for flag, idx in groups.items():
                        dst = parts.setdefault((uri, flag), [[], [], [], []])
                        remap = {}
                        for i in idx:
                            if i not in remap:
                                remap[i] = len(dst[0])
                                w = W[i]
                                dst[0].append((w[0] * sc, w[1] * sc, w[2] * sc)); dst[1].append(Dn[i]); dst[2].append(UV[i])
                            dst[3].append(remap[i])
            allp = [p for v in parts.values() for p in v[0]]
            lo = [min(p[i] for p in allp) for i in range(3)]
            hi = [max(p[i] for p in allp) for i in range(3)]
            dy = -lo[1] if opt.get('lay') else 0.0
            dz = -lo[2] if opt.get('wall') else 0.0
            obj = {'size': [round(hi[i] - lo[i], 2) for i in range(3)], 'parts': []}
            for (uri, glow), (P, N, UV, I) in sorted(parts.items()):
                P = [(p[0], p[1] + dy, p[2] + dz) for p in P]
                key = os.path.splitext(uri)[0]
                if key not in data['tex']:
                    im = Image.open(os.path.join(path, uri)).convert('RGB').resize((TEX, TEX), Image.LANCZOS)
                    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=85)
                    data['tex'][key] = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')
                far = thin(P, N, UV, I, FAR)
                obj['parts'].append({'tex': key, 'glow': glow, 'lods': [pack(P, N, UV, I), pack(*far)]})
                print('%-14s %-44s %6d triangles near, %5d far' % (oname, key, len(I) // 3, len(far[3]) // 3))
            data['obj'][oname] = obj
    with open(out, 'w') as f:
        f.write('// Scanned street props (Poly Haven, CC0), packed by tools/build_props.py. Do not edit by hand.\n')
        f.write('window.G = window.G || {}; G.PROPDATA = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('wrote %s, %.2f MB' % (out, os.path.getsize(out) / 1048576))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

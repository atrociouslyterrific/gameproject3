#!/usr/bin/env python3
"""Turn the Quaternius character packs (CC0) into js/people_data.js, which the game loads with a plain <script> tag.

usage: build_people.py <Universal Base Characters[Standard] folder> <UAL1_Standard.glb> <output .js>

The game is opened straight from disk, where a browser will not let a page fetch model files, so everything the
characters need — meshes, skeleton, textures and animation clips — is packed into one script as base64.
"""
import sys, os, io, json, math, struct, base64
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltf import Gltf
from PIL import Image

BASE, ANIM, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
CLIPS = ['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop',
         'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Pistol_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Shoot', 'Pistol_Reload', 'Sword_Idle', 'Sword_Attack',
         'Death01', 'Hit_Chest', 'Push_Loop', 'Interact', 'Roll', 'Swim_Fwd_Loop', 'Swim_Idle_Loop']
FPS = 30
b64 = lambda b: base64.b64encode(b).decode()


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)


def qrot(q, v):
    x, y, z, w = q
    tx, ty, tz = 2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])
    return (v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx)


def qnorm(q):
    l = math.sqrt(sum(c * c for c in q)) or 1
    return tuple(c / l for c in q)


def skeleton(g):
    """names, parent indices, rest translations and rotations (local), world rest positions, inverse bind matrices."""
    j = g.j
    skin = j['skins'][0]
    par = {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []):
            par[c] = i
    idx = {k: i for i, k in enumerate(skin['joints'])}
    names = [j['nodes'][k]['name'] for k in skin['joints']]
    parent = [idx.get(par.get(k), -1) for k in skin['joints']]
    t = [tuple(j['nodes'][k].get('translation', (0, 0, 0))) for k in skin['joints']]
    r = [qnorm(tuple(j['nodes'][k].get('rotation', (0, 0, 0, 1)))) for k in skin['joints']]
    wt, wr = [], []
    for i in range(len(names)):  # joints are listed parents first
        if parent[i] < 0:
            wt.append(t[i]); wr.append(r[i])
        else:
            p = qrot(wr[parent[i]], t[i])
            wt.append(tuple(a + b for a, b in zip(wt[parent[i]], p))); wr.append(qmul(wr[parent[i]], r[i]))
    ibm = [c for m in g.acc(skin['inverseBindMatrices']) for c in m]
    return dict(names=names, parent=parent, t=t, r=r, world=wt, ibm=ibm)


def mesh(g, prim):
    """One primitive -> packed vertices (position, normal, uv, 4 joints, 4 weights; 32 bytes each) and 16-bit indices."""
    a = prim['attributes']
    pos, nor, uv = g.acc(a['POSITION']), g.acc(a['NORMAL']), g.acc(a['TEXCOORD_0'])
    jn, wt = g.acc(a['JOINTS_0']), g.acc(a['WEIGHTS_0'])
    out = bytearray()
    for i in range(len(pos)):
        w = [max(0.0, x) for x in wt[i]]
        s = sum(w) or 1
        q = [int(round(255 * x / s)) for x in w]
        q[q.index(max(q))] += 255 - sum(q)  # weights must add up exactly
        n = [max(-127, min(127, int(round(c * 127)))) for c in nor[i]]
        out += struct.pack('<3f3bx2f4B4B', *pos[i], *n, *uv[i], *[int(x) for x in jn[i]], *q)
    idx = g.acc(prim['indices'])
    assert len(pos) < 65536
    return dict(n=len(pos), v=b64(bytes(out)), i=b64(struct.pack('<%dH' % len(idx), *idx)), count=len(idx))


def texture(path, size, fmt='JPEG'):
    im = Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, fmt, quality=86)
    return 'data:image/jpeg;base64,' + b64(buf.getvalue())


src = Gltf(ANIM)
sk = skeleton(src)
N = len(sk['names'])
out = dict(joints=sk['names'], parent=sk['parent'], fig={}, hair={}, tex={}, clips={}, credit='Characters and animations: Quaternius (CC0) — quaternius.com')

# ---- the two bodies
TEXDIR = os.path.join(BASE, 'Base Characters', 'Textures')
for key, fname in (('male', 'Superhero_Male_FullBody.gltf'), ('female', 'Superhero_Female_FullBody.gltf')):
    g = Gltf(os.path.join(BASE, 'Base Characters', 'Godot - UE', fname))
    s = skeleton(g)
    assert s['names'] == sk['names'], 'skeletons differ'
    # animation rotations are relative to the mannequin's rest pose; this carries them over to this body's rest pose
    corr = [qmul(s['r'][i], (-sk['r'][i][0], -sk['r'][i][1], -sk['r'][i][2], sk['r'][i][3])) for i in range(N)]
    worst = max(2 * math.degrees(math.acos(min(1, abs(c[3])))) for c in corr)
    at = {n: s['world'][i] for i, n in enumerate(s['names'])}
    parts = {}
    for m in g.j['meshes']:
        for p in m['primitives']:
            mat = g.j['materials'][p['material']]['name']
            parts['body' if 'Superhero' in mat else 'eyes' if 'Eye' in mat else 'brows'] = mesh(g, p)
    out['fig'][key] = dict(
        t=b64(struct.pack('<%df' % (N * 3), *[c for v in s['t'] for c in v])), corr=b64(struct.pack('<%df' % (N * 4), *[c for v in corr for c in v])),
        ibm=b64(struct.pack('<%df' % (N * 16), *s['ibm'])), parts=parts, height=max(v[1] for v in g.acc(g.j['meshes'][-1]['primitives'][0]['attributes']['POSITION'])),
        fit=dict(collar=at['neck_01'][1] - 0.012, waist=at['pelvis'][1] + 0.075, ankle=at['foot_l'][1] + 0.03, wrist=at['hand_l'][0] - 0.012, elbow=at['lowerarm_l'][0], knee=at['calf_l'][1], shoulder=at['upperarm_l'][0]))
    print(key, {k: (v['n'], v['count'] // 3) for k, v in parts.items()}, '| rest pose differs from the mannequin by at most %.1f degrees' % worst)
for name, f, size in (('maleLight', 'T_Superhero_Male_Ligh.png', 1024), ('maleDark', 'T_Superhero_Male_Dark.png', 1024), ('femaleLight', 'T_Superhero_Female_Light_BaseColor.png', 1024),
                      ('femaleDark', 'T_Superhero_Female_Dark_BaseColor.png', 1024), ('eye', 'T_Eye_Brown.png', 128), ('hair1', 'T_Hair_1_BaseColor.png', 512), ('hair2', 'T_Hair_2_BaseColor.png', 512)):
    out['tex'][name] = texture(os.path.join(TEXDIR, f), size)

# ---- hair, already weighted to the head bone
HAIR = os.path.join(BASE, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)')
for f in sorted(os.listdir(HAIR)):
    if not f.endswith('.gltf') or f.startswith('Eyebrows'):
        continue
    g = Gltf(os.path.join(HAIR, f))
    s = skeleton(g)
    assert s['names'] == sk['names']
    p = g.j['meshes'][0]['primitives'][0]
    m = mesh(g, p)
    m['ibm'] = b64(struct.pack('<%df' % (N * 16), *s['ibm']))
    m['tex'] = 'hair2' if 'Hair_2' in g.j['materials'][p['material']]['name'] else 'hair1'
    out['hair'][f[5:-5]] = m
print('hair:', list(out['hair']))

# ---- animation clips, resampled to a fixed rate. Only the hips move through space; every other bone just turns.
node_joint = {k: i for i, k in enumerate(src.j['skins'][0]['joints'])}
pel = sk['names'].index('pelvis')
out['srcHip'] = sk['t'][pel][1]
for clip in src.j['animations']:
    if clip['name'] not in CLIPS:
        continue
    rot, trans, dur = {}, None, 0
    for c in clip['channels']:
        s = clip['samplers'][c['sampler']]
        j = node_joint.get(c['target']['node'])
        if j is None:
            continue
        times, vals = src.acc(s['input']), src.acc(s['output'])
        dur = max(dur, times[-1])
        if c['target']['path'] == 'rotation':
            rot[j] = (times, vals)
        elif c['target']['path'] == 'translation' and j == pel:
            trans = (times, vals)
    n = max(2, int(round(dur * FPS)) + 1)

    def sample(track, k, quat):
        times, vals = track
        t = min(dur, k / FPS)
        hi = next((i for i, x in enumerate(times) if x >= t), len(times) - 1)
        lo = max(0, hi - 1)
        u = 0 if times[hi] == times[lo] else (t - times[lo]) / (times[hi] - times[lo])
        a, b = vals[lo], vals[hi]
        if quat and sum(x * y for x, y in zip(a, b)) < 0:
            b = tuple(-x for x in b)
        v = tuple(x + (y - x) * u for x, y in zip(a, b))
        return qnorm(v) if quat else v

    frames = {j: [sample(rot[j], k, True) for k in range(n)] for j in rot}
    for j, f in frames.items():  # keep neighbouring frames on the same side of the quaternion sphere
        for k in range(1, n):
            if sum(x * y for x, y in zip(f[k - 1], f[k])) < 0:
                f[k] = tuple(-x for x in f[k])
    moving = [j for j in sorted(frames) if max(max(abs(q[c] - frames[j][0][c]) for q in frames[j]) for c in range(4)) > 0.0015]
    base = [frames[j][0] if j in frames else sk['r'][j] for j in range(N)]
    q16 = lambda q: [int(round(max(-1, min(1, c)) * 32767)) for c in q]
    rest_t = sk['t'][pel]
    hips = [tuple(a - b for a, b in zip(sample(trans, k, False), rest_t)) for k in range(n)] if trans else [(0, 0, 0)] * n
    out['clips'][clip['name']] = dict(
        n=n, fps=FPS, joints=moving, base=b64(struct.pack('<%dh' % (N * 4), *[c for q in base for c in q16(q)])),
        rot=b64(struct.pack('<%dh' % (n * len(moving) * 4), *[c for k in range(n) for j in moving for c in q16(frames[j][k])])),
        hip=b64(struct.pack('<%df' % (n * 3), *[c for v in hips for c in v])))
missing = [c for c in CLIPS if c not in out['clips']]
print('clips:', len(out['clips']), '| missing:', missing or 'none')

with open(OUT, 'w') as f:
    f.write('// Generated by tools/build_people.py from the Universal Base Characters and Universal Animation Library by Quaternius (CC0).\n')
    f.write('(window.G = window.G || {}).PEOPLE = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print('wrote', OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB')

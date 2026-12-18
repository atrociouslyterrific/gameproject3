"""Headless Blender 5.3 script: sculpts high-detail Cyberpunk 2077 firearms with beveled geometry,
real recessed ports/rails/optics, animated sub-parts (slide, bolt, pump, mag, suppressor),
Cycles-baked PBR textures (Albedo+Emissive Alpha, Tangent-Space Normal, and ORM Cavity-AO/Roughness/Metalness),
and packs everything into js/weapons_data.js for zero-dependency file:// loading.

Usage:
  /snap/bin/blender --background --python tools/build_weapons.py
"""
import os, sys, io, json, math, struct, base64, time, tempfile
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'js', 'weapons_data.js')
TEX_SZ = 512

# Game weapon coordinates: +X forward, +Y up, +Z right (grip pivot at 0,0,0).
# Blender coordinates:     +X forward, +Z up, -Y right (strictly right-handed: (gx, gy, gz) = (bx, bz, -by)).
def g2b(x, y, z):
    return (x, -z, y)

def b2g_pos(v):
    return (v[0], v[2], -v[1])

def b2g_nor(n):
    l = math.sqrt(n[0]*n[0] + n[1]*n[1] + n[2]*n[2]) or 1.0
    return (n[0]/l, n[2]/l, -n[1]/l)


# ------------------------------------------------------------ Blender scene & Cycles PBR material library
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 16
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 4
    sc.render.bake.use_selected_to_active = False
    sc.world = bpy.data.worlds.new('BakeWorld')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (1.0, 1.0, 1.0, 1.0)
        bg.inputs[1].default_value = 1.0


def make_mat(name, base_col, edge_col, metallic, roughness, bump_kind='brush', bump_str=0.12, emit_col=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # Object coordinates for consistent scale-independent procedural grain & stippling
    tc = nt.nodes.new('ShaderNodeTexCoord')
    geom = nt.nodes.new('ShaderNodeNewGeometry')

    # Edge wear via Geometry Pointiness (brightens beveled metal ridges naturally!)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.515
    ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp.color_ramp.elements[1].position = 0.585
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp.inputs['Fac'])

    # Surface micro-grain noise
    mp = nt.nodes.new('ShaderNodeMapping')
    if bump_kind == 'brush':
        mp.inputs['Scale'].default_value = (4.0, 95.0, 95.0)
    elif bump_kind == 'carbon':
        mp.inputs['Scale'].default_value = (85.0, 85.0, 85.0)
    else:
        mp.inputs['Scale'].default_value = (38.0, 38.0, 38.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.6
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])

    # Mix base colour with subtle grain & beveled edge wear
    mix_g = nt.nodes.new('ShaderNodeMix')
    mix_g.data_type = 'RGBA'
    mix_g.inputs['Factor'].default_value = 0.22
    mix_g.inputs['A'].default_value = (*base_col, 1.0)
    mix_g.inputs['B'].default_value = (base_col[0] * 0.72, base_col[1] * 0.72, base_col[2] * 0.72, 1.0)
    nt.links.new(noise.outputs['Fac'], mix_g.inputs['Factor'])

    mix_e = nt.nodes.new('ShaderNodeMix')
    mix_e.data_type = 'RGBA'
    mix_e.inputs['B'].default_value = (*edge_col, 1.0)
    nt.links.new(ramp.outputs['Color'], mix_e.inputs['Factor'])
    nt.links.new(mix_g.outputs['Result'], mix_e.inputs['A'])
    nt.links.new(mix_e.outputs['Result'], bsdf.inputs['Base Color'])

    # Roughness variation (worn edges are slightly smoother/shinier!)
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.0
    mr.inputs['From Max'].default_value = 1.0
    mr.inputs['To Min'].default_value = max(0.08, roughness - 0.06)
    mr.inputs['To Max'].default_value = min(0.95, roughness + 0.08)
    nt.links.new(noise.outputs['Fac'], mr.inputs['Value'])

    mr_e = nt.nodes.new('ShaderNodeMix')
    mr_e.data_type = 'FLOAT'
    mr_e.inputs['B'].default_value = max(0.10, roughness * 0.62)
    nt.links.new(ramp.outputs['Color'], mr_e.inputs['Factor'])
    nt.links.new(mr.outputs['Result'], mr_e.inputs['A'])
    nt.links.new(mr_e.outputs['Result'], bsdf.inputs['Roughness'])

    bsdf.inputs['Metallic'].default_value = metallic

    # Micro-normal bump (brushed steel anisotropy / carbon diamond stipple / bead-blast)
    if bump_str > 0.0:
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = bump_str
        bump.inputs['Distance'].default_value = 0.012
        if bump_kind == 'carbon':
            vor = nt.nodes.new('ShaderNodeTexVoronoi')
            vor.inputs['Scale'].default_value = 110.0
            nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
            nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
        else:
            nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    # Emissive neon accents (stored in Emit pass -> alpha glow mask)
    if emit_col is not None:
        bsdf.inputs['Base Color'].default_value = (*emit_col, 1.0)
        bsdf.inputs['Emission Color'].default_value = (*emit_col, 1.0)
        bsdf.inputs['Emission Strength'].default_value = 1.0
        bsdf.inputs['Metallic'].default_value = 0.0
        bsdf.inputs['Roughness'].default_value = 0.18

    mat['_meta_metal'] = metallic
    mat['_meta_emit'] = 1.0 if emit_col is not None else 0.0
    return mat


def build_materials():
    return [
        make_mat('titanium',     (0.19, 0.23, 0.29), (0.58, 0.66, 0.76), 0.90, 0.24, 'brush',  0.14),  # 0: brushed gunmetal titanium
        make_mat('gunblk',       (0.075, 0.088, 0.115), (0.34, 0.40, 0.48), 0.74, 0.35, 'blast', 0.10),  # 1: dark anodized alloy
        make_mat('steel_bright', (0.48, 0.54, 0.62), (0.82, 0.88, 0.94), 0.96, 0.16, 'brush',  0.08),  # 2: machined bright steel
        make_mat('carbon',       (0.055, 0.06, 0.072), (0.14, 0.16, 0.19), 0.04, 0.76, 'carbon', 0.28),  # 3: matte stippled polymer/carbon
        make_mat('accent_red',   (0.56, 0.055, 0.10), (0.85, 0.22, 0.28), 0.68, 0.28, 'brush',  0.08),  # 4: Arasaka crimson plate
        make_mat('accent_gold',  (0.76, 0.58, 0.04), (0.95, 0.80, 0.24), 0.58, 0.30, 'brush',  0.08),  # 5: Militech cyber-gold plate
        make_mat('bore',         (0.012, 0.014, 0.018), (0.04, 0.045, 0.05), 0.15, 0.85, 'blast', 0.0),  # 6: dark hollow bore / recess
        make_mat('emit_cyan',    (0.02, 0.90, 1.0), (0.02, 0.90, 1.0), 0.0, 0.18, 'blast', 0.0, (0.02, 0.90, 1.0)),   # 7: neon cyan rail/sight
        make_mat('emit_orange',  (1.0, 0.42, 0.05), (1.0, 0.42, 0.05), 0.0, 0.18, 'blast', 0.0, (1.0, 0.42, 0.05)),   # 8: thermal amber vent
        make_mat('emit_red',     (1.0, 0.10, 0.22), (1.0, 0.10, 0.22), 0.0, 0.18, 'blast', 0.0, (1.0, 0.10, 0.22)),   # 9: crimson cyber LED
        make_mat('brass',        (0.74, 0.56, 0.20), (0.94, 0.80, 0.44), 0.94, 0.20, 'brush',  0.06),  # 10: brass shell head / pin
    ]

M_TI, M_BLK, M_STL, M_CRB, M_RED, M_GLD, M_BOR, M_CYN, M_ORG, M_LRD, M_BRS = range(11)


# ------------------------------------------------------------ bmesh sculptural primitives (all in game space -> Blender)
class Builder:
    """Builds multi-part sculpted meshes in game axes (+X fwd, +Y up, +Z right) with bevels & clean normals."""
    def __init__(self, part_id):
        self.bm = bmesh.new()
        self.part_id = part_id

    def _finish_verts(self, verts, mat, bevel=0.0, segs=2, smooth=False):
        vset = set(verts)
        faces = [f for f in self.bm.faces if all(v in vset for v in f.verts)]
        edges = [e for e in self.bm.edges if e.verts[0] in vset and e.verts[1] in vset]
        for f in faces:
            f.material_index = mat
            f.smooth = smooth
        if bevel > 0.0 and edges:
            ret = bmesh.ops.bevel(
                self.bm, geom=edges, offset=bevel, offset_type='OFFSET',
                segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True
            )
            for f in ret.get('faces', []):
                f.material_index = mat
                f.smooth = True

    def box(self, cx, cy, cz, lx, ly, lz, mat, bevel=0.025, segs=2, rot_x=0, rot_y=0, rot_z=0):
        """Chamfered box centred at (cx,cy,cz) with half-extents (lx,ly,lz) in game space."""
        ret = bmesh.ops.create_cube(self.bm, size=2.0)
        verts = ret['verts']
        S = Matrix.Diagonal((lx, lz, ly, 1.0))  # game (x,y,z) -> blender (x,-z,y)
        # Apply optional Euler rotation in game axes before mapping
        R = Euler((rot_x, rot_y, rot_z), 'XYZ').to_matrix().to_4x4()
        M_map = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        for v in verts:
            # Start with unit cube in game space
            gp = Vector((v.co.x * lx, v.co.y * ly, v.co.z * lz))
            gp = (R @ gp) + Vector((cx, cy, cz))
            v.co = Vector(g2b(gp.x, gp.y, gp.z))
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self._finish_verts(verts, mat, bevel=bevel, segs=segs, smooth=False)

    def profile_x(self, x0, x1, pts_yz, mat, bevel=0.018, segs=2, taper_y=1.0, taper_z=1.0):
        """Extrude an arbitrary 2D cross-section [(y,z), ...] along X from x0 to x1 (great for hexagonal slides & sculpted frames!)."""
        cy = sum(p[0] for p in pts_yz) / len(pts_yz)
        cz = sum(p[1] for p in pts_yz) / len(pts_yz)
        v0 = [self.bm.verts.new(g2b(x0, y, z)) for (y, z) in pts_yz]
        v1 = [self.bm.verts.new(g2b(x1, cy + (y - cy) * taper_y, cz + (z - cz) * taper_z)) for (y, z) in pts_yz]
        n = len(pts_yz)
        new_faces = []
        new_faces.append(self.bm.faces.new(v0[::-1]))
        new_faces.append(self.bm.faces.new(v1))
        for i in range(n):
            j = (i + 1) % n
            new_faces.append(self.bm.faces.new((v0[i], v0[j], v1[j], v1[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=new_faces)
        self._finish_verts(v0 + v1, mat, bevel=bevel, segs=segs, smooth=False)

    def grip_bar(self, x0, y0, x1, y1, half_thick, half_width, mat, z=0.0, bevel=0.03):
        """Angled ergonomic grip/bar running from (x0,y0) to (x1,y1) in the X-Y plane."""
        dx, dy = x1 - x0, y1 - y0
        l = math.hypot(dx, dy) or 1.0
        ang = math.atan2(dy, dx)
        self.box((x0 + x1) * 0.5, (y0 + y1) * 0.5, z, l * 0.5, half_thick, half_width, mat, bevel=bevel, segs=2, rot_z=ang)

    def cyl_x(self, x0, x1, cy, cz, r0, r1=None, segs=18, mat=M_STL, bevel=0.01, smooth=True):
        """Cylinder/cone along X (barrels, tubes, suppressors, pins)."""
        if r1 is None:
            r1 = r0
        l = abs(x1 - x0)
        cx = (x0 + x1) * 0.5
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=r0, radius2=r1, depth=l
        )
        verts = ret['verts']
        # Cone axis in Blender is +Z; rotate +90° around Y so axis becomes +X
        for v in verts:
            # v.co.z in [-l/2, l/2] -> x; v.co.x -> y_game; v.co.y -> z_game
            gx = cx + v.co.z
            gy = cy + v.co.x
            gz = cz + v.co.y
            v.co = Vector(g2b(gx, gy, gz))
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self._finish_verts(verts, mat, bevel=bevel, segs=1, smooth=smooth)

    def cyl_y(self, cx, y0, y1, cz, r0, r1=None, segs=14, mat=M_BLK, bevel=0.01):
        """Vertical cylinder along game Y (turret dials, scope posts)."""
        if r1 is None:
            r1 = r0
        l = abs(y1 - y0)
        cy = (y0 + y1) * 0.5
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=r0, radius2=r1, depth=l
        )
        verts = ret['verts']
        for v in verts:
            v.co = Vector(g2b(cx + v.co.x, cy + v.co.z, cz + v.co.y))
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self._finish_verts(verts, mat, bevel=bevel, segs=1, smooth=True)

    def cyl_z(self, cx, cy, z0, z1, r0, r1=None, segs=14, mat=M_BLK, bevel=0.01):
        """Sideways cylinder along game Z (windage turrets, cross-pins)."""
        if r1 is None:
            r1 = r0
        l = abs(z1 - z0)
        cz = (z0 + z1) * 0.5
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=r0, radius2=r1, depth=l
        )
        verts = ret['verts']
        for v in verts:
            v.co = Vector(g2b(cx + v.co.x, cy + v.co.y, cz + v.co.z))
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))
        self._finish_verts(verts, mat, bevel=bevel, segs=1, smooth=True)

    def hollow_tube_x(self, cy, cz, profile_xr, segs=24, mat_out=M_BLK, mat_in=M_BOR, ring_rings=()):
        """Lathed hollow optical tube along X (open bore for sniper scope!). profile_xr = [(x, r_out, r_in), ...]"""
        rings_out, rings_in = [], []
        for x, ro, ri in profile_xr:
            ro_v = [self.bm.verts.new(g2b(x, cy + ro * math.cos(2 * math.pi * i / segs), cz + ro * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
            ri_v = [self.bm.verts.new(g2b(x, cy + ri * math.cos(2 * math.pi * i / segs), cz + ri * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
            rings_out.append(ro_v)
            rings_in.append(ri_v)
        n = len(profile_xr)
        for j in range(n - 1):
            m = M_CYN if j in ring_rings else mat_out
            for i in range(segs):
                k = (i + 1) % segs
                fo = self.bm.faces.new((rings_out[j][i], rings_out[j][k], rings_out[j + 1][k], rings_out[j + 1][i]))
                fo.material_index = m
                fo.smooth = True
                fi = self.bm.faces.new((rings_in[j][k], rings_in[j][i], rings_in[j + 1][i], rings_in[j + 1][k]))
                fi.material_index = mat_in
                fi.smooth = True
        # End caps connecting outer to inner bore
        for idx, rev in [(0, True), (n - 1, False)]:
            for i in range(segs):
                k = (i + 1) % segs
                vs = (rings_out[idx][k], rings_out[idx][i], rings_in[idx][i], rings_in[idx][k]) if rev else (rings_out[idx][i], rings_out[idx][k], rings_in[idx][k], rings_in[idx][i])
                fc = self.bm.faces.new(vs)
                fc.material_index = M_CRB if idx == 0 else M_BLK
                fc.smooth = False
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))


# ------------------------------------------------------------ 4 sculpted Cyberpunk 2077 firearms
def build_pistol():
    body, slide, mag, sil = Builder(0), Builder(1), Builder(2), Builder(3)

    # --- BODY (lower receiver, ergonomic grip, fluted barrel, tactical laser shroud, bridge-mounted RMR optic)
    # Angled chamfered frame
    frame_prof = [(0.16, -0.17), (0.16, 0.17), (0.30, 0.225), (0.54, 0.225), (0.54, -0.225), (0.30, -0.225)]
    body.profile_x(-0.34, 3.55, frame_prof, M_BLK, bevel=0.018, segs=2)
    # Underbarrel angular smart-link / laser shroud
    shroud_prof = [(0.02, -0.14), (0.02, 0.14), (0.16, 0.19), (0.34, 0.19), (0.34, -0.19), (0.16, -0.19)]
    body.profile_x(1.62, 3.44, shroud_prof, M_TI, bevel=0.016, segs=2)
    body.cyl_x(3.40, 3.54, 0.14, 0.0, 0.085, 0.085, 14, M_STL, bevel=0.005)
    body.cyl_x(3.52, 3.58, 0.14, 0.0, 0.048, 0.048, 12, M_LRD, bevel=0.0)  # tiny crimson laser emitter lens
    # Ergonomic raked grip + flared magwell + stippled carbon grip scales
    body.grip_bar(0.08, 0.22, -0.44, -1.44, 0.36, 0.20, M_BLK, bevel=0.032)
    body.grip_bar(0.02, 0.04, -0.38, -1.24, 0.28, 0.228, M_CRB, bevel=0.022)  # carbon stippled grip panels
    body.box(-0.46, -1.48, 0.0, 0.44, 0.075, 0.245, M_TI, bevel=0.018)       # flared competition magwell
    body.box(-0.44, 0.42, 0.0, 0.22, 0.065, 0.14, M_BLK, bevel=0.018)       # beavertail tang
    # Sculpted open trigger guard + curved bright steel trigger + slide release
    body.box(0.92, -0.42, 0.0, 0.56, 0.048, 0.085, M_BLK, bevel=0.014)
    body.grip_bar(1.44, -0.42, 1.56, 0.22, 0.048, 0.085, M_BLK, bevel=0.012)
    body.grip_bar(0.84, 0.18, 0.72, -0.18, 0.042, 0.042, M_STL, bevel=0.008)
    for sd in (-1, 1):
        body.box(0.58, 0.44, sd * 0.238, 0.24, 0.042, 0.024, M_STL, bevel=0.006)  # ambidextrous slide catch
        body.box(1.88, 0.24, sd * 0.195, 0.52, 0.036, 0.014, M_RED, bevel=0.005)  # Arasaka crimson rail accent
    # Machined stainless steel barrel + chamber block + crowned bore
    body.box(1.96, 0.76, 0.0, 0.40, 0.17, 0.17, M_STL, bevel=0.015)               # visible chamber hood inside port
    body.cyl_x(1.90, 3.82, 0.78, 0.0, 0.148, 0.142, 18, M_STL, bevel=0.008)       # barrel
    body.cyl_x(3.76, 3.85, 0.78, 0.0, 0.088, 0.088, 14, M_BOR, bevel=0.0)         # dark bore
    # Competition bridge-mounted RMR holographic reflex optic (straddles the reciprocating slide!)
    for sd in (-1, 1):
        body.box(0.58, 0.76, sd * 0.258, 0.24, 0.36, 0.022, M_BLK, bevel=0.008)   # optic bridge struts
        body.box(0.58, 1.26, sd * 0.175, 0.11, 0.16, 0.026, M_TI, bevel=0.009)    # beveled optic hood sides
    body.box(0.58, 1.11, 0.0, 0.30, 0.038, 0.22, M_BLK, bevel=0.01)               # optic base plate
    body.box(0.58, 1.42, 0.0, 0.11, 0.028, 0.195, M_TI, bevel=0.009)              # beveled optic top arch
    body.box(0.32, 1.15, 0.0, 0.05, 0.035, 0.04, M_CYN, bevel=0.004)              # recessed holo emitter lens

    # --- SLIDE (hexagonal chamfered reciprocating two-tone cyber slide with cut ejection recess & serrations)
    # Rear half (behind ejection port) & front half (ahead of port) + left spine bridging them so port is truly recessed!
    sl_prof = [(0.52, -0.23), (0.52, 0.23), (0.90, 0.23), (1.06, 0.145), (1.06, -0.145), (0.90, -0.23)]
    slide.profile_x(-0.46, 1.60, sl_prof, M_TI, bevel=0.018, segs=2)
    slide.profile_x(2.34, 3.68, sl_prof, M_TI, bevel=0.018, segs=2, taper_y=0.94, taper_z=0.94)
    # Left bridge & lower right bridge framing the hollowed ejection port!
    slide.box(1.97, 0.79, -0.17, 0.40, 0.26, 0.062, M_TI, bevel=0.012)
    slide.box(1.97, 0.59, 0.185, 0.40, 0.075, 0.045, M_TI, bevel=0.01)
    # Machined top rail strip + front glowing cyan tritium sight blade + rear glowing tech rails
    slide.box(3.05, 1.07, 0.0, 0.55, 0.025, 0.11, M_BLK, bevel=0.006)
    slide.box(3.46, 1.14, 0.0, 0.07, 0.065, 0.036, M_BLK, bevel=0.005)
    slide.box(3.38, 1.15, 0.0, 0.016, 0.028, 0.026, M_CYN, bevel=0.002)           # front sight tritium dot
    for i in range(6):  # real 3D angled rear cocking serrations
        sx = -0.26 + i * 0.115
        for sd in (-1, 1):
            slide.grip_bar(sx, 0.58, sx + 0.06, 0.90, 0.022, 0.018, M_BLK, z=sd * 0.236, bevel=0.005)
    for sd in (-1, 1):
        slide.box(2.88, 0.68, sd * 0.236, 0.58, 0.018, 0.012, M_CYN, bevel=0.003) # glowing cyan tech charge rails
        slide.box(0.88, 0.78, sd * 0.236, 0.34, 0.065, 0.012, M_RED, bevel=0.004) # crimson Arasaka slide badge
    # Recessed dark backplate for live digital ammo readout
    slide.box(-0.46, 0.80, 0.0, 0.025, 0.12, 0.18, M_BOR, bevel=0.005)

    # --- MAG (extended competition magazine + glowing charge pip)
    mag.grip_bar(-0.04, -0.05, -0.44, -1.48, 0.26, 0.135, M_BLK, bevel=0.015)
    mag.box(-0.48, -1.62, 0.0, 0.40, 0.11, 0.20, M_TI, bevel=0.02)
    mag.box(-0.08, -1.62, 0.0, 0.025, 0.04, 0.10, M_CYN, bevel=0.004)

    # --- SIL (Osprey-style hexagonal chamfered cyber suppressor)
    sil.cyl_x(3.76, 4.02, 0.78, 0.0, 0.23, 0.25, 16, M_STL, bevel=0.008)          # locking collar
    sil.cyl_x(4.00, 4.08, 0.78, 0.0, 0.255, 0.255, 16, M_CYN, bevel=0.003)        # glowing cyan lock ring
    sup_prof = [(0.44, -0.22), (0.44, 0.22), (0.64, 0.28), (0.94, 0.28), (1.04, 0.18), (1.04, -0.18), (0.94, -0.28), (0.64, -0.28)]
    sil.profile_x(4.08, 6.62, sup_prof, M_BLK, bevel=0.018, segs=2)
    sil.profile_x(6.58, 6.70, sup_prof, M_TI, bevel=0.012, segs=2, taper_y=0.9, taper_z=0.9)
    sil.cyl_x(6.64, 6.72, 0.78, 0.0, 0.105, 0.105, 14, M_BOR, bevel=0.0)
    for i in range(4):
        for sd in (-1, 1):
            sil.box(4.65 + i * 0.42, 0.74, sd * 0.282, 0.12, 0.06, 0.012, M_TI, bevel=0.004)

    anchors = {
        'muzzle': [3.84, 0.78, 0.0], 'muzzleSil': [6.72, 0.78, 0.0],
        'eject': [1.98, 0.88, 0.25], 'sight': [0.58, 1.28, 0.0],
        'ammoPanel': [-0.49, 0.80, 0.0], 'foregrip': None,
    }
    return {'body': body, 'slide': slide, 'mag': mag, 'sil': sil}, anchors


def build_smg():
    body, slide, mag, sil = Builder(0), Builder(1), Builder(2), Builder(3)

    # --- BODY (monolithic sculpted PDW receiver, Picatinny rail, ventilated front shroud, hooded reflex optic)
    rec_prof = [(0.14, -0.26), (0.14, 0.26), (0.34, 0.31), (0.86, 0.31), (1.04, 0.21), (1.04, -0.21), (0.86, -0.31), (0.34, -0.31)]
    body.profile_x(-1.12, 1.72, rec_prof, M_TI, bevel=0.02, segs=2)
    body.profile_x(2.68, 4.45, rec_prof, M_TI, bevel=0.02, segs=2, taper_y=0.92, taper_z=0.92)
    # Recessed ejection port framing (left full wall + bottom rail)
    body.box(2.20, 0.59, -0.21, 0.52, 0.42, 0.10, M_TI, bevel=0.015)
    body.box(2.20, 0.26, 0.18, 0.52, 0.12, 0.12, M_TI, bevel=0.012)
    body.box(2.20, 0.94, 0.0, 0.52, 0.09, 0.22, M_TI, bevel=0.012)
    # Ventilated front barrel shroud & compensator brake
    body.box(4.78, 0.58, 0.0, 0.52, 0.30, 0.24, M_BLK, bevel=0.02)
    body.cyl_x(4.40, 5.95, 0.58, 0.0, 0.16, 0.145, 16, M_STL, bevel=0.008)
    body.box(5.68, 0.58, 0.0, 0.24, 0.19, 0.19, M_BLK, bevel=0.014)               # angular compensator
    body.cyl_x(5.88, 5.98, 0.58, 0.0, 0.10, 0.10, 14, M_BOR, bevel=0.0)
    # Top Picatinny rail + 10 milled rail teeth
    body.box(1.85, 1.05, 0.0, 2.55, 0.04, 0.145, M_BLK, bevel=0.008)
    for i in range(10):
        body.box(-0.45 + i * 0.48, 1.11, 0.0, 0.14, 0.032, 0.155, M_BLK, bevel=0.005)
    # Militech hazard-gold side shroud plates & glowing cyan rails
    for sd in (-1, 1):
        body.box(0.55, 0.62, sd * 0.318, 0.68, 0.11, 0.018, M_GLD, bevel=0.006)
        body.box(3.45, 0.44, sd * 0.302, 0.85, 0.022, 0.014, M_CYN, bevel=0.003)
        for i in range(4):
            body.box(3.35 + i * 0.36, 0.72, sd * 0.295, 0.10, 0.075, 0.018, M_BOR, bevel=0.004)
    # Pistol grip, trigger guard, forward magwell collar, compact retracted PDW stock
    body.grip_bar(0.08, 0.18, -0.38, -1.36, 0.34, 0.20, M_BLK, bevel=0.03)
    body.grip_bar(0.02, 0.02, -0.32, -1.16, 0.25, 0.225, M_CRB, bevel=0.02)
    body.box(0.92, -0.40, 0.0, 0.52, 0.045, 0.08, M_BLK, bevel=0.012)
    body.grip_bar(1.42, -0.40, 1.54, 0.18, 0.045, 0.08, M_BLK, bevel=0.012)
    body.grip_bar(0.84, 0.16, 0.74, -0.18, 0.04, 0.04, M_STL, bevel=0.006)
    body.box(1.98, 0.08, 0.0, 0.38, 0.22, 0.24, M_BLK, bevel=0.02)                # flared forward magwell
    # Retracted twin-rail PDW stock (compact so it never clips behind eye)
    body.box(-1.22, 0.44, 0.0, 0.14, 0.32, 0.25, M_BLK, bevel=0.018)
    for sd in (-1, 1):
        body.box(-0.48, 0.42, sd * 0.325, 0.84, 0.048, 0.04, M_STL, bevel=0.008)
    # Hooded holographic reflex optic (sight dot at [0.90, 1.35, 0])
    body.box(0.90, 1.16, 0.0, 0.46, 0.048, 0.22, M_BLK, bevel=0.01)
    for sd in (-1, 1):
        body.box(0.90, 1.35, sd * 0.19, 0.22, 0.18, 0.028, M_TI, bevel=0.01)
    body.box(0.90, 1.52, 0.0, 0.22, 0.032, 0.21, M_TI, bevel=0.01)
    body.box(0.62, 1.21, 0.0, 0.05, 0.035, 0.04, M_CYN, bevel=0.004)
    body.box(-1.14, 0.90, 0.0, 0.03, 0.12, 0.19, M_BOR, bevel=0.005)              # rear ammo panel recess

    # --- SLIDE (reciprocating bolt carrier & side charging handle)
    slide.box(2.20, 0.62, 0.05, 0.48, 0.18, 0.18, M_STL, bevel=0.015)
    slide.box(3.05, 0.72, 0.36, 0.14, 0.065, 0.10, M_STL, bevel=0.01)             # charging handle knob

    # --- MAG (extended angled cyber stick magazine with cyan charge bar)
    mag.grip_bar(1.94, 0.12, 2.18, -2.26, 0.28, 0.165, M_BLK, bevel=0.018)
    mag.box(2.18, -2.32, 0.0, 0.34, 0.08, 0.20, M_TI, bevel=0.015)
    for sd in (-1, 1):
        mag.grip_bar(1.94, -0.18, 2.12, -1.96, 0.055, 0.016, M_CYN, z=sd * 0.17, bevel=0.003)

    # --- SIL (chamfered octagonal tactical suppressor)
    sil.cyl_x(5.86, 6.12, 0.58, 0.0, 0.27, 0.31, 16, M_STL, bevel=0.008)
    sil.cyl_x(6.10, 6.20, 0.58, 0.0, 0.32, 0.32, 16, M_CYN, bevel=0.003)
    sil.cyl_x(6.20, 8.85, 0.58, 0.0, 0.31, 0.31, 8, M_BLK, bevel=0.014, smooth=False)
    sil.cyl_x(8.80, 8.92, 0.58, 0.0, 0.12, 0.12, 14, M_BOR, bevel=0.0)

    anchors = {
        'muzzle': [5.98, 0.58, 0.0], 'muzzleSil': [8.92, 0.58, 0.0],
        'eject': [2.25, 0.72, 0.34], 'sight': [0.90, 1.35, 0.0],
        'ammoPanel': [-1.18, 0.90, 0.0], 'foregrip': [2.04, -0.78, 0.0],
    }
    return {'body': body, 'slide': slide, 'mag': mag, 'sil': sil}, anchors


def build_shotgun():
    body, slide, mag, pump = Builder(0), Builder(1), Builder(2), Builder(4)

    # --- BODY (heavy faceted Crusher/Tactician cyber-shotgun receiver, slotted heat shield, twin tubes)
    rec_prof = [(0.06, -0.28), (0.06, 0.28), (0.28, 0.34), (0.86, 0.34), (1.02, 0.22), (1.02, -0.22), (0.86, -0.34), (0.28, -0.34)]
    body.profile_x(-0.88, 1.25, rec_prof, M_TI, bevel=0.022, segs=2)
    body.profile_x(2.38, 3.45, rec_prof, M_TI, bevel=0.022, segs=2)
    body.box(1.82, 0.54, -0.22, 0.62, 0.44, 0.12, M_TI, bevel=0.015)              # left receiver wall
    body.box(1.82, 0.20, 0.18, 0.62, 0.14, 0.14, M_TI, bevel=0.012)
    body.box(1.82, 0.92, 0.0, 0.62, 0.09, 0.26, M_TI, bevel=0.012)
    # Heavy upper barrel + lower magazine tube + front clamp & crowned muzzle
    body.cyl_x(3.30, 11.48, 0.74, 0.0, 0.225, 0.215, 18, M_STL, bevel=0.008)
    body.cyl_x(11.40, 11.54, 0.74, 0.0, 0.155, 0.155, 14, M_BOR, bevel=0.0)
    body.cyl_x(3.30, 10.15, 0.28, 0.0, 0.20, 0.20, 16, M_BLK, bevel=0.008)
    body.cyl_x(9.95, 10.25, 0.28, 0.0, 0.23, 0.22, 16, M_STL, bevel=0.008)        # knurled mag tube endcap
    body.box(9.55, 0.51, 0.0, 0.18, 0.44, 0.27, M_BLK, bevel=0.015)               # heavy barrel clamp
    # Angular slotted upper barrel heat shroud + subtle ember-amber thermal inner strips
    sh_prof = [(0.52, -0.28), (0.52, 0.28), (0.94, 0.28), (1.03, 0.18), (1.03, -0.18), (0.94, -0.28)]
    body.profile_x(3.45, 9.45, sh_prof, M_BLK, bevel=0.018, segs=2)
    for i in range(6):
        for sd in (-1, 1):
            body.box(4.15 + i * 0.95, 0.76, sd * 0.285, 0.28, 0.055, 0.015, M_ORG, bevel=0.003)
    for sd in (-1, 1):
        body.box(0.45, 0.56, sd * 0.348, 0.48, 0.11, 0.018, M_GLD, bevel=0.006)   # Militech gold badge plate
        body.box(6.50, 0.96, sd * 0.24, 2.65, 0.02, 0.016, M_ORG, bevel=0.003)    # glowing amber thermal edge rail
    # Pistol grip, trigger guard, compact rear buttplate & open reflex optic (dot at [1.30, 1.24, 0])
    body.grip_bar(-0.18, 0.12, -0.96, -0.82, 0.30, 0.23, M_CRB, bevel=0.028)
    body.box(0.84, -0.32, 0.0, 0.52, 0.048, 0.085, M_BLK, bevel=0.012)
    body.grip_bar(1.34, -0.32, 1.44, 0.08, 0.048, 0.085, M_BLK, bevel=0.012)
    body.grip_bar(0.76, 0.06, 0.68, -0.22, 0.042, 0.042, M_STL, bevel=0.006)
    body.box(-1.02, 0.42, 0.0, 0.22, 0.32, 0.28, M_BLK, bevel=0.022)
    body.box(1.30, 1.06, 0.0, 0.45, 0.045, 0.22, M_BLK, bevel=0.01)
    for sd in (-1, 1):
        body.box(1.30, 1.24, sd * 0.19, 0.16, 0.17, 0.028, M_TI, bevel=0.01)
    body.box(1.30, 1.40, 0.0, 0.16, 0.032, 0.21, M_TI, bevel=0.01)
    body.box(-0.90, 0.84, 0.0, 0.025, 0.12, 0.20, M_BOR, bevel=0.005)

    # --- SLIDE (bright steel bolt carrier inside ejection port)
    slide.box(1.82, 0.58, 0.08, 0.52, 0.22, 0.18, M_STL, bevel=0.014)

    # --- PUMP (chunky ergonomic ribbed fore-end that cycles back/forward on every shot!)
    pmp_prof = [(-0.02, -0.26), (-0.02, 0.26), (0.18, 0.37), (0.48, 0.37), (0.54, 0.28), (0.54, -0.28), (0.48, -0.37), (0.18, -0.37)]
    pump.profile_x(4.85, 7.85, pmp_prof, M_CRB, bevel=0.022, segs=2)
    pump.box(7.80, 0.18, 0.0, 0.14, 0.28, 0.38, M_TI, bevel=0.016)                # front hand-stop lip
    for i in range(6):
        pump.box(5.20 + i * 0.46, 0.26, 0.0, 0.08, 0.29, 0.395, M_TI, bevel=0.008)

    # --- MAG (tactical side-saddle shell carrier on left receiver flank — super visible in FP!)
    mag.box(1.45, 0.52, -0.37, 0.95, 0.18, 0.035, M_BLK, bevel=0.01)
    for i in range(4):
        sx = 0.78 + i * 0.44
        mag.cyl_y(sx, 0.34, 0.68, -0.42, 0.09, 0.09, 10, M_RED, bevel=0.006)
        mag.cyl_y(sx, 0.68, 0.78, -0.42, 0.098, 0.098, 10, M_BRS, bevel=0.005)

    anchors = {
        'muzzle': [11.54, 0.74, 0.0], 'muzzleSil': [11.54, 0.74, 0.0],
        'eject': [1.82, 0.64, 0.36], 'sight': [1.30, 1.24, 0.0],
        'ammoPanel': [-0.92, 0.84, 0.0], 'foregrip': [6.0, 0.08, 0.0],
    }
    return {'body': body, 'slide': slide, 'mag': mag, 'pump': pump}, anchors


def build_rifle():
    body, slide, mag, sil = Builder(0), Builder(1), Builder(2), Builder(3)

    # --- BODY (Nekomata / Arasaka electromagnetic precision tech sniper + hollow telescopic scope!)
    # Sculpted heavy receiver
    rec_prof = [(0.02, -0.26), (0.02, 0.26), (0.28, 0.33), (0.86, 0.33), (1.06, 0.22), (1.06, -0.22), (0.86, -0.33), (0.28, -0.33)]
    body.profile_x(-0.96, 1.48, rec_prof, M_TI, bevel=0.022, segs=2)
    body.profile_x(2.42, 4.45, rec_prof, M_TI, bevel=0.022, segs=2, taper_y=0.92, taper_z=0.92)
    body.box(1.95, 0.54, -0.21, 0.52, 0.44, 0.11, M_TI, bevel=0.015)
    body.box(1.95, 0.18, 0.18, 0.52, 0.14, 0.14, M_TI, bevel=0.012)
    body.box(1.95, 0.94, 0.0, 0.52, 0.09, 0.24, M_TI, bevel=0.012)
    # Forend chassis + Arasaka crimson armor plates
    body.box(5.65, 0.26, 0.0, 1.85, 0.22, 0.26, M_BLK, bevel=0.018)
    for sd in (-1, 1):
        body.box(0.95, 0.48, sd * 0.34, 0.82, 0.095, 0.018, M_RED, bevel=0.006)
    # Twin-rail electromagnetic barrel shroud with ventilated bridge ribs + central glowing railgun core!
    body.box(8.55, 0.92, 0.0, 4.25, 0.105, 0.21, M_BLK, bevel=0.014)              # upper EM rail beam
    body.box(8.55, 0.42, 0.0, 4.25, 0.095, 0.21, M_BLK, bevel=0.014)              # lower EM rail beam
    body.cyl_x(4.20, 13.15, 0.68, 0.0, 0.165, 0.145, 18, M_STL, bevel=0.006)      # fluted inner railgun barrel
    for i in range(6):
        rx = 4.65 + i * 1.48
        for sd in (-1, 1):
            body.grip_bar(rx, 0.44, rx + 0.34, 0.92, 0.055, 0.036, M_TI, z=sd * 0.22, bevel=0.008)
    for sd in (-1, 1):
        body.box(8.55, 0.68, sd * 0.185, 3.85, 0.026, 0.016, M_CYN, bevel=0.003)  # glowing cyan EM coil rails
    # Heavy ported railgun muzzle brake
    body.box(13.08, 0.68, 0.0, 0.34, 0.26, 0.24, M_TI, bevel=0.016)
    body.cyl_x(13.34, 13.45, 0.68, 0.0, 0.115, 0.115, 14, M_BOR, bevel=0.0)
    # Ergonomic tactical grip, trigger guard, compact rear buttplate
    body.grip_bar(-0.12, 0.04, -0.92, -0.82, 0.28, 0.22, M_CRB, bevel=0.028)
    body.box(1.08, -0.14, 0.0, 0.56, 0.045, 0.08, M_BLK, bevel=0.012)
    body.grip_bar(1.62, -0.14, 1.72, 0.16, 0.045, 0.08, M_BLK, bevel=0.012)
    body.grip_bar(0.96, 0.16, 0.88, -0.06, 0.04, 0.04, M_STL, bevel=0.006)
    body.box(-1.08, 0.44, 0.0, 0.22, 0.30, 0.28, M_BLK, bevel=0.022)
    body.box(-0.98, 0.90, 0.0, 0.025, 0.12, 0.20, M_BOR, bevel=0.005)
    # Hollow sculpted telescopic scope centred at y = 1.62 + twin hollow scope rings + knurled turrets!
    sy = 1.62
    for rx in (1.05, 3.10):
        body.box(rx, 1.15, 0.0, 0.20, 0.16, 0.20, M_BLK, bevel=0.014)
        body.hollow_tube_x(sy, 0.0, [(rx - 0.18, 0.405, 0.345), (rx + 0.18, 0.405, 0.345)], segs=24, mat_out=M_TI, mat_in=M_BOR)
    scope_prof = [
        (-0.34, 0.39, 0.335), (0.35, 0.39, 0.33), (0.72, 0.35, 0.295),
        (3.45, 0.35, 0.295), (4.25, 0.47, 0.40), (4.85, 0.48, 0.415),
    ]
    body.hollow_tube_x(sy, 0.0, scope_prof, segs=24, mat_out=M_BLK, mat_in=M_BOR, ring_rings=(4,))
    body.cyl_y(2.05, sy + 0.34, sy + 0.56, 0.0, 0.13, 0.12, 14, M_TI, bevel=0.008)    # elevation turret (outside bore)
    body.cyl_z(2.05, sy, 0.34, 0.55, 0.12, 0.11, 14, M_TI, bevel=0.008)               # windage turret (outside bore)

    # --- SLIDE (heavy machined bolt carrier + swept bolt handle)
    slide.box(1.95, 0.66, 0.08, 0.48, 0.19, 0.18, M_STL, bevel=0.014)
    slide.cyl_z(0.55, 0.70, 0.26, 0.82, 0.065, 0.055, 10, M_STL, bevel=0.006)
    slide.box(0.55, 0.68, 0.86, 0.13, 0.11, 0.12, M_TI, bevel=0.025)

    # --- MAG (heavy sniper box mag with glowing charge strips)
    mag.box(2.68, -0.58, 0.0, 0.62, 0.62, 0.22, M_BLK, bevel=0.018)
    mag.box(2.68, -1.24, 0.0, 0.68, 0.09, 0.25, M_TI, bevel=0.016)
    for sd in (-1, 1):
        mag.box(2.68, -0.60, sd * 0.226, 0.38, 0.025, 0.012, M_CYN, bevel=0.003)

    # --- SIL (long fluted hexagonal sniper suppressor)
    sil.cyl_x(13.28, 13.56, 0.68, 0.0, 0.26, 0.30, 16, M_STL, bevel=0.008)
    sil.cyl_x(13.54, 13.66, 0.68, 0.0, 0.31, 0.31, 16, M_CYN, bevel=0.003)
    sil.cyl_x(13.66, 16.52, 0.68, 0.0, 0.30, 0.29, 6, M_BLK, bevel=0.016, smooth=False)
    sil.cyl_x(16.46, 16.58, 0.68, 0.0, 0.12, 0.12, 14, M_BOR, bevel=0.0)

    anchors = {
        'muzzle': [13.45, 0.68, 0.0], 'muzzleSil': [16.58, 0.68, 0.0],
        'eject': [1.95, 0.72, 0.36], 'sight': [2.10, 1.62, 0.0],
        'ammoPanel': [-1.00, 0.90, 0.0], 'foregrip': [4.80, 0.12, 0.0],
    }
    return {'body': body, 'slide': slide, 'mag': mag, 'sil': sil}, anchors


# ------------------------------------------------------------ UV pack, Cycles PBR bake & compact binary export
def b64(fmt, values):
    return base64.b64encode(struct.pack('<%d%s' % (len(values), fmt), *values)).decode('ascii')


def pack_mesh(P, N, UV, I):
    if not I:
        return None
    mn = [min(p[i] for p in P) for i in range(3)]
    mx = [max(p[i] for p in P) for i in range(3)]
    sp = [(mx[i] - mn[i]) or 1e-6 for i in range(3)]
    pos = [max(0, min(65535, round((p[i] - mn[i]) / sp[i] * 65535))) for p in P for i in range(3)]
    nor = [max(-127, min(127, round(n[i] * 127))) for n in N for i in range(3)]
    uv = [c for t in UV for c in t]
    big = len(P) > 65535
    return {
        'nv': len(P), 'ni': len(I), 'box': [round(v, 4) for v in mn + sp],
        'pos': b64('H', pos), 'nor': b64('b', nor), 'uv': b64('f', uv),
        'idx': b64('I' if big else 'H', I), 'i32': big,
    }


def img_to_np(bl_img):
    w, h = bl_img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    bl_img.pixels.foreach_get(arr)
    return arr.reshape((h, w, 4))


def encode_np(arr_rgba, fmt='PNG', quality=88, is_data=False):
    """Save float32 RGBA (H, W, 4) array cleanly without AgX/Filmic view-transform distortion."""
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new('_enc', w, h, alpha=(fmt == 'PNG'), float_buffer=False)
    img.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).ravel())
    ext = '.png' if fmt == 'PNG' else '.jpg'
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
        tmp_path = tf.name
    try:
        img.filepath_raw = tmp_path
        img.file_format = fmt
        img.save()
        with open(tmp_path, 'rb') as f:
            raw = f.read()
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        bpy.data.images.remove(img)
    mime = 'image/png' if fmt == 'PNG' else 'image/jpeg'
    return f'data:{mime};base64,' + base64.b64encode(raw).decode('ascii')


def bake_pass(obj, mats, kind, samples=1, color_space='sRGB'):
    bpy.context.scene.cycles.samples = samples
    img = bpy.data.images.new(f'bake_{kind}', TEX_SZ, TEX_SZ, alpha=False, float_buffer=False)
    img.colorspace_settings.name = color_space
    tex_nodes = []
    for mat in mats:
        nt = mat.node_tree
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = img
        nt.nodes.active = tn
        tex_nodes.append((nt, tn))
    if kind == 'DIFFUSE':
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=4)
    elif kind == 'NORMAL':
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=4)
    else:
        bpy.ops.object.bake(type=kind, margin=4)
    arr = img_to_np(img)
    for nt, tn in tex_nodes:
        nt.nodes.remove(tn)
    bpy.data.images.remove(img)
    return arr


def bake_metallic(obj, mats):
    """Temporarily route each material's metallic constant into Emission and bake EMIT cleanly."""
    saved = []
    for mat in mats:
        nt = mat.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        old_c = tuple(bsdf.inputs['Emission Color'].default_value)
        old_s = bsdf.inputs['Emission Strength'].default_value
        m = mat.get('_meta_metal', 0.0)
        bsdf.inputs['Emission Color'].default_value = (m, m, m, 1.0)
        bsdf.inputs['Emission Strength'].default_value = 1.0
        saved.append((bsdf, old_c, old_s))
    pil = bake_pass(obj, mats, 'EMIT', samples=1, color_space='Non-Color')
    for bsdf, old_c, old_s in saved:
        bsdf.inputs['Emission Color'].default_value = old_c
        bsdf.inputs['Emission Strength'].default_value = old_s
    return pil


def process_weapon(name, parts_dict, anchors, mats):
    t0 = time.time()
    part_names = list(parts_dict.keys())
    # Merge all parts into one bmesh with an int face layer tagging which sub-part each face belongs to
    comb = bmesh.new()
    part_layer = comb.faces.layers.int.new('part_id')
    for idx, pname in enumerate(part_names):
        src = parts_dict[pname].bm
        src.faces.ensure_lookup_table()
        # Copy via temporary mesh so material indices & smoothing transfer cleanly
        tmp_me = bpy.data.meshes.new(f'tmp_{pname}')
        src.to_mesh(tmp_me)
        src.free()
        before = len(comb.faces)
        comb.from_mesh(tmp_me)
        bpy.data.meshes.remove(tmp_me)
        comb.faces.ensure_lookup_table()
        for f in comb.faces[before:]:
            f[part_layer] = idx

    me = bpy.data.meshes.new(f'weap_{name}')
    comb.to_mesh(me)
    comb.free()
    for mat in mats:
        me.materials.append(mat)

    obj = bpy.data.objects.new(f'weap_{name}', me)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Clean non-overlapping Smart UV unwrap shared across all sub-parts of this weapon
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.012, area_weight=0.0)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Bake full PBR texture set in Blender Cycles CPU!
    alb_arr = bake_pass(obj, mats, 'DIFFUSE', samples=1, color_space='sRGB')
    em_arr = bake_pass(obj, mats, 'EMIT', samples=1, color_space='sRGB')
    ao_arr = bake_pass(obj, mats, 'AO', samples=16, color_space='Non-Color')
    rg_arr = bake_pass(obj, mats, 'ROUGHNESS', samples=1, color_space='Non-Color')
    mt_arr = bake_metallic(obj, mats)
    norm_arr = bake_pass(obj, mats, 'NORMAL', samples=1, color_space='Non-Color')

    # Pack Albedo + Alpha Glow Mask (alpha = 1 - emit*0.88 so glowing neon rails shine cleanly via 1-tex.a)
    em_peak = np.max(em_arr[:, :, :3], axis=2)
    is_em = em_peak > 0.08
    albedo_out = np.ones_like(alb_arr)
    albedo_out[:, :, :3] = np.where(is_em[:, :, None], em_arr[:, :, :3], alb_arr[:, :, :3])
    albedo_out[:, :, 3] = np.where(is_em, np.clip(1.0 - em_peak * 0.88, 0.08, 1.0), 1.0)

    # Pack ORM (R = Cavity AO, G = Roughness, B = Metalness)
    orm_out = np.ones_like(alb_arr)
    orm_out[:, :, 0] = np.clip(ao_arr[:, :, 0], 0.0, 1.0)
    orm_out[:, :, 1] = np.clip(rg_arr[:, :, 0], 0.0, 1.0)
    orm_out[:, :, 2] = np.clip(mt_arr[:, :, 0], 0.0, 1.0)

    tex_albedo = encode_np(albedo_out, 'PNG', is_data=False)
    tex_norm = encode_np(norm_arr, 'PNG', is_data=True)
    tex_orm = encode_np(orm_out, 'JPEG', 90, is_data=True)

    # Triangulate & extract per-part quantized geometry with split smooth/flat loop normals
    bm_out = bmesh.new()
    bm_out.from_mesh(me)
    bmesh.ops.triangulate(bm_out, faces=list(bm_out.faces))
    me_tri = bpy.data.meshes.new(f'tri_{name}')
    bm_out.to_mesh(me_tri)
    bm_out.free()
    me_tri.calc_loop_triangles()

    uv_layer = me_tri.uv_layers.active.data
    pid_attr = me_tri.attributes.get('part_id')
    buckets = {pn: [[], [], [], [], {}] for pn in part_names}  # P, N, UV, I, dedup

    for poly in me_tri.polygons:
        pid = pid_attr.data[poly.index].value if pid_attr else 0
        pn = part_names[pid]
        P, N, UV, I, dedup = buckets[pn]
        ls = list(poly.loop_indices)
        # Already triangulated (3 loops per poly)
        for li in ls:
            lp = me_tri.loops[li]
            co = b2g_pos(me_tri.vertices[lp.vertex_index].co)
            no = b2g_nor(lp.normal)
            u, v = uv_layer[li].uv
            uv = (u, 1.0 - v)  # flip V for WebGL image orientation
            key = (round(co[0], 4), round(co[1], 4), round(co[2], 4), round(no[0], 3), round(no[1], 3), round(no[2], 3), round(uv[0], 4), round(uv[1], 4))
            vi = dedup.get(key)
            if vi is None:
                vi = dedup[key] = len(P)
                P.append(co); N.append(no); UV.append(uv)
            I.append(vi)

    packed_parts = {}
    tot_tris = 0
    for pn in part_names:
        P, N, UV, I, _ = buckets[pn]
        if I:
            packed_parts[pn] = pack_mesh(P, N, UV, I)
            tot_tris += len(I) // 3

    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(me_tri)

    print(f'  {name:<8s}: {tot_tris:5d} tris across {list(packed_parts.keys())}  ({time.time() - t0:.2f}s)')
    return {
        'anchors': anchors,
        'tex': {
            'albedo': tex_albedo,
            'norm': tex_norm,
            'orm': tex_orm,
        },
        'parts': packed_parts,
    }


def main():
    t_start = time.time()
    clear_scene()
    mats = build_materials()
    weapons = {}
    for name, fn in [('pistol', build_pistol), ('smg', build_smg), ('shotgun', build_shotgun), ('rifle', build_rifle)]:
        parts, anchors = fn()
        weapons[name] = process_weapon(name, parts, anchors, mats)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        f.write('// Sculpted Cyberpunk firearms with Cycles-baked PBR maps (tools/build_weapons.py). Do not edit by hand.\n')
        f.write('window.G = window.G || {}; G.WEAPONDATA = ' + json.dumps(weapons, separators=(',', ':')) + ';\n')
    sz_kb = os.path.getsize(OUT) / 1024.0
    print(f'Wrote {OUT} ({sz_kb:.1f} KB) in {time.time() - t_start:.2f}s')


if __name__ == '__main__':
    main()

# SPDX-License-Identifier: GPL-3.0-or-later
"""One table, one low sun, one camera straight above. Every picture comes from here.

Units are centimetres, so an egg is 5.7 long in every picture. The light is
parallel and the camera has no perspective, so a thing looks the same wherever
it stands on the table. That is what lets us bake each thing once, as a cut-out
with its own shadow, and lay out any count later without opening Blender.

Rules of the look
  Props are things you can hold in one hand, built at their real size.
  Everything is matte (roughness 0.7 to 0.95). Only the thing that went wrong may shine.
  The odd one is changed by force (cracked, burnt, bitten, bent), never repainted.
  Edges are rounded by 0.3 to 0.8 mm. Broken edges are not rounded at all.
"""
import math
import os
import random
import sys
import time

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

PI = math.pi
SUN_HEIGHT = 30      # degrees above the table
SUN_TURN = 38        # degrees below level, so shadows fall to the lower right


def lin(h):
    """'#RRGGBB' to linear RGBA, which is what Blender wants."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


class Table:
    def __init__(s, w=100, h=100, px=(1080, 1080), pct=100, spp=32, ground='#5F86A8', cutout=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        S = s.S = bpy.context.scene
        s.w, s.h, s.mats, s.parts, s.fonts = w, h, {}, [], {}
        S.render.engine = 'CYCLES'
        S.cycles.device = 'CPU'
        S.cycles.samples = spp
        S.cycles.use_denoising = True
        S.cycles.use_adaptive_sampling = True
        S.cycles.adaptive_threshold = 0.02
        S.cycles.max_bounces = 5
        S.cycles.transparent_max_bounces = 12
        S.cycles.caustics_reflective = False
        S.cycles.caustics_refractive = False
        S.render.resolution_x, S.render.resolution_y = px
        S.render.resolution_percentage = pct
        S.render.film_transparent = cutout
        S.render.image_settings.file_format = 'PNG'
        S.render.image_settings.color_mode = 'RGBA' if cutout else 'RGB'
        S.view_settings.view_transform = 'AgX'
        S.view_settings.look = 'AgX - Medium High Contrast'
        # A cool, weak sky. Mirror-like rays see a quarter of it, so rims do not go glassy.
        W = bpy.data.worlds.new('sky')
        S.world = W
        W.use_nodes = True
        nt = W.node_tree
        b = nt.nodes['Background']
        b.inputs[0].default_value = (0.80, 0.90, 1.0, 1)
        lp = nt.nodes.new('ShaderNodeLightPath')
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value = 0.42
        mr.inputs['To Max'].default_value = 0.105
        nt.links.new(lp.outputs['Is Glossy Ray'], mr.inputs['Value'])
        nt.links.new(mr.outputs[0], b.inputs[1])
        # The sun.
        d = bpy.data.lights.new('sun', 'SUN')
        d.energy, d.angle, d.color = 4.2, math.radians(0.7), (1, 0.94, 0.84)
        o = bpy.data.objects.new('sun', d)
        S.collection.objects.link(o)
        E, P = math.radians(SUN_HEIGHT), math.radians(SUN_TURN)
        v = Vector((math.cos(E) * math.cos(P), -math.cos(E) * math.sin(P), -math.sin(E)))
        o.rotation_euler = v.to_track_quat('-Z', 'Y').to_euler()
        # The camera.
        c = bpy.data.cameras.new('camera')
        c.type, c.ortho_scale, c.clip_end = 'ORTHO', max(w, h), 1000
        o = bpy.data.objects.new('camera', c)
        S.collection.objects.link(o)
        o.location = (0, 0, 200)
        S.camera = o
        me = bpy.data.meshes.new('table')
        me.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)])
        g = s.ground = bpy.data.objects.new('table', me)
        S.collection.objects.link(g)
        g.data.materials.append(s.lino(ground))
        g.is_shadow_catcher = cutout

    # ---- surfaces ---------------------------------------------------------
    def _new(s, name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        return m, m.node_tree, m.node_tree.nodes['Principled BSDF']

    def lino(s, col, amt=0.035):
        m, nt, b = s._new('lino')
        N, L = nt.nodes, nt.links
        tc = N.new('ShaderNodeTexCoord')
        hs = N.new('ShaderNodeHueSaturation')
        hs.inputs['Color'].default_value = lin(col)
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 1.6
        n.inputs['Detail'].default_value = 8
        n.inputs['Roughness'].default_value = .75
        L.new(tc.outputs['Object'], n.inputs['Vector'])
        mr = N.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = .3, .7
        mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 1 - amt * 2, 1 + amt * 2
        L.new(n.outputs[0], mr.inputs['Value'])
        L.new(mr.outputs[0], hs.inputs['Value'])
        L.new(hs.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = .7
        b.inputs['Specular IOR Level'].default_value = .25
        return m

    def mat(s, col, rough=.8, spec=.2, var=.05, hue=.006, metal=0, coat=0, sss=0, bump=0, bscale=8,
            mottle=0, mscale=1.2, alpha=1):
        """A painted, wooden, paper or metal surface.
        var, hue   how much each separate object differs from its neighbours
        mottle     blotches of tone across one object, at mscale per cm
        bump       fine relief, at bscale per cm
        coat       a wet or varnished shine. Keep it for the thing that went wrong."""
        k = (col, rough, spec, var, hue, metal, coat, sss, bump, bscale, mottle, mscale, alpha)
        if k in s.mats:
            return s.mats[k]
        m, nt, b = s._new('m' + col)
        N, L = nt.nodes, nt.links
        hs = N.new('ShaderNodeHueSaturation')
        hs.inputs['Color'].default_value = lin(col)
        oi = N.new('ShaderNodeObjectInfo')
        mr = N.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 1 - var * 2, 1 + var
        L.new(oi.outputs['Random'], mr.inputs['Value'])
        val = mr.outputs[0]
        tc = N.new('ShaderNodeTexCoord')
        if mottle:
            n = N.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = mscale, 5
            L.new(tc.outputs['Object'], n.inputs['Vector'])
            r2 = N.new('ShaderNodeMapRange')
            r2.inputs['From Min'].default_value, r2.inputs['From Max'].default_value = .3, .7
            r2.inputs['To Min'].default_value, r2.inputs['To Max'].default_value = 1 - mottle, 1 + mottle
            L.new(n.outputs[0], r2.inputs['Value'])
            mu = N.new('ShaderNodeMath')
            mu.operation = 'MULTIPLY'
            L.new(val, mu.inputs[0])
            L.new(r2.outputs[0], mu.inputs[1])
            val = mu.outputs[0]
        L.new(val, hs.inputs['Value'])
        mh = N.new('ShaderNodeMapRange')
        mh.inputs['To Min'].default_value, mh.inputs['To Max'].default_value = .5 - hue, .5 + hue
        L.new(oi.outputs['Random'], mh.inputs['Value'])
        L.new(mh.outputs[0], hs.inputs['Hue'])
        L.new(hs.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        b.inputs['Specular IOR Level'].default_value = spec
        b.inputs['Metallic'].default_value = metal
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = .04
        b.inputs['Alpha'].default_value = alpha
        if sss:
            b.inputs['Subsurface Weight'].default_value = sss
            b.inputs['Subsurface Radius'].default_value = (1, .35, .1)
            b.inputs['Subsurface Scale'].default_value = .4
        if bump:
            n = N.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = bscale, 4
            L.new(tc.outputs['Object'], n.inputs['Vector'])
            bp = N.new('ShaderNodeBump')
            bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = bump, .05
            L.new(n.outputs[0], bp.inputs['Height'])
            L.new(bp.outputs[0], b.inputs['Normal'])
        s.mats[k] = m
        return m

    def fade(s, a, b, stops=(.35, .65), axis='Z', noise_amt=.25, scale=1.5, rough=.85, bump=.2, bscale=10):
        """One surface that turns into another along an axis, with a ragged border.
        Good for scorch, rust, damp, mould. stops are in centimetres on the object."""
        m, nt, p = s._new('fade')
        N, L = nt.nodes, nt.links
        tc = N.new('ShaderNodeTexCoord')
        sx = N.new('ShaderNodeSeparateXYZ')
        L.new(tc.outputs['Object'], sx.inputs[0])
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, 6
        L.new(tc.outputs['Object'], n.inputs['Vector'])
        ma = N.new('ShaderNodeMath')
        ma.operation = 'MULTIPLY_ADD'
        ma.inputs[1].default_value = noise_amt * 4
        L.new(n.outputs[0], ma.inputs[0])
        L.new(sx.outputs[axis], ma.inputs[2])
        mr = N.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = stops[0] + noise_amt * 2
        mr.inputs['From Max'].default_value = stops[1] + noise_amt * 2
        L.new(ma.outputs[0], mr.inputs['Value'])
        mx = N.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        mx.inputs[6].default_value, mx.inputs[7].default_value = lin(a), lin(b)
        L.new(mr.outputs[0], mx.inputs[0])
        L.new(mx.outputs[2], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = rough
        p.inputs['Specular IOR Level'].default_value = .2
        if bump:
            bn = N.new('ShaderNodeTexNoise')
            bn.inputs['Scale'].default_value = bscale
            L.new(tc.outputs['Object'], bn.inputs['Vector'])
            bp = N.new('ShaderNodeBump')
            bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = bump, .05
            L.new(bn.outputs[0], bp.inputs['Height'])
            L.new(bp.outputs[0], p.inputs['Normal'])
        return m

    def wet(s, tint='#F3EBD0', alpha=.55, rough=.08):
        """A thin pool: milky, a little see-through at the edge, with a hard shine."""
        m, nt, b = s._new('wet')
        N, L = nt.nodes, nt.links
        b.inputs['Base Color'].default_value = lin(tint)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Specular IOR Level'].default_value = .5
        b.inputs['Coat Weight'].default_value = 1
        b.inputs['Coat Roughness'].default_value = .03
        lw = N.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = .35
        mr = N.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = alpha, min(1, alpha + .4)
        L.new(lw.outputs['Facing'], mr.inputs['Value'])
        L.new(mr.outputs[0], b.inputs['Alpha'])
        return m

    # ---- shapes -----------------------------------------------------------
    def mesh(s, verts, faces, name='x', smooth=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        return me

    def box(s, x, y, z, bevel=.05, seg=2):
        """A block with softened edges, sitting on z=0."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0, 0, z / 2), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, x / 2.1, y / 2.1, z / 2.1), segments=seg, affect='EDGES', profile=.5)
        me = bpy.data.meshes.new('box')
        bm.to_mesh(me)
        bm.free()
        return me

    def lathe(s, prof, v=48, name='lathe'):
        """Turn a profile of (radius, height) points round the z axis."""
        V, F, idx = [], [], []
        for r, z in prof:
            if r < 1e-5:
                idx.append([len(V)])
                V.append((0, 0, z))
            else:
                idx.append(list(range(len(V), len(V) + v)))
                V += [(r * math.cos(2 * PI * i / v), r * math.sin(2 * PI * i / v), z) for i in range(v)]
        for a, b in zip(idx, idx[1:]):
            for i in range(v):
                j = (i + 1) % v
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    F.append((a[0], b[j], b[i]))
                elif len(b) == 1:
                    F.append((a[i], a[j], b[0]))
                else:
                    F.append((a[i], a[j], b[j], b[i]))
        return s.mesh(V, F, name)

    def tube(s, pts, r=.1, v=12, closed=False, taper=None):
        """A wire or rope through a list of points. taper(t) scales the radius, t from 0 to 1."""
        P = [Vector(p) for p in pts]
        n = len(P)
        V, F = [], []
        up = Vector((0, 0, 1))
        for i in range(n):
            a = P[(i - 1) % n] if (closed or i > 0) else P[i]
            b = P[(i + 1) % n] if (closed or i < n - 1) else P[i]
            t = (b - a).normalized()
            x = t.cross(up)
            x = x.normalized() if x.length > 1e-4 else Vector((1, 0, 0))
            y = x.cross(t)
            k = r * (taper(i / max(1, n - 1)) if taper else 1)
            V += [P[i] + (x * math.cos(2 * PI * j / v) + y * math.sin(2 * PI * j / v)) * k for j in range(v)]
        for i in range(n if closed else n - 1):
            for j in range(v):
                k, m = (j + 1) % v, ((i + 1) % n) * v
                F.append((i * v + j, i * v + k, m + k, m + j))
        if not closed:
            F += [tuple(range(v))[::-1], tuple(range((n - 1) * v, n * v))]
        return s.mesh(V, F, 'tube')

    def sheet(s, x, y, nx=40, ny=40, z=None, name='sheet'):
        """A thin sheet, x by y, bent by z(u, v) with u and v from -0.5 to 0.5. For paper, cloth, foil."""
        V = [((i / nx - .5) * x, (j / ny - .5) * y, z(i / nx - .5, j / ny - .5) if z else 0) for j in range(ny + 1) for i in range(nx + 1)]
        F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
        return s.mesh(V, F, name)

    def flat(s, outline, depth, bevel=.04, z=0, name='flat'):
        """A flat shape cut from a list of (x, y) points, depth thick, edges softened. For keys, tags, jigsaw pieces."""
        bm = bmesh.new()
        vs = [bm.verts.new((x, y, z)) for x, y in outline]
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[q for q in r['geom'] if isinstance(q, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            top = [e for e in bm.edges if all(abs(q.co.z - z - depth) < 1e-5 for q in e.verts)]
            bmesh.ops.bevel(bm, geom=top, offset=bevel, segments=2, affect='EDGES', profile=.6)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        return me

    def text(s, body, size, font, depth=.002):
        """Printed words, lying flat, centred on the origin. font is a path to a .ttf file."""
        if font not in s.fonts:
            s.fonts[font] = bpy.data.fonts.load(font)
        c = bpy.data.curves.new('t', 'FONT')
        c.body, c.font, c.size, c.extrude = body, s.fonts[font], size, depth
        c.align_x = c.align_y = 'CENTER'
        return c

    # ---- placing things ----------------------------------------------------
    def put(s, me, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
        """Place one copy of a mesh. The same mesh can be placed many times."""
        if isinstance(scale, (int, float)):
            scale = (scale,) * 3
        if not me.materials:
            me.materials.append(mat)
        o = bpy.data.objects.new('o', me)
        s.S.collection.objects.link(o)
        if me.materials[0] != mat:
            o.material_slots[0].link = 'OBJECT'
            o.material_slots[0].material = mat
        o.location, o.rotation_euler, o.scale = loc, rot, scale
        if parent:
            o.parent = parent
        s.parts.append(o)
        return o

    def group(s, loc=(0, 0, 0), rot=(0, 0, 0), scale=1, parent=None):
        e = bpy.data.objects.new('group', None)
        s.S.collection.objects.link(e)
        e.location, e.rotation_euler, e.scale = loc, rot, (scale,) * 3
        if parent:
            e.parent = parent
        return e

    def thick(s, o, t=.05, offset=0):
        m = o.modifiers.new('thick', 'SOLIDIFY')
        m.thickness, m.offset = t, offset
        return o

    def round(s, o, levels=2):
        m = o.modifiers.new('round', 'SUBSURF')
        m.levels = m.render_levels = levels
        return o

    def cut(s, o, cutter, op='DIFFERENCE'):
        """Take a bite out of o. cutter is an object placed with put(); it is hidden afterwards."""
        m = o.modifiers.new('cut', 'BOOLEAN')
        m.operation, m.object, m.solver = op, cutter, 'EXACT'
        cutter.hide_render = True
        cutter.display_type = 'WIRE'
        s.parts.remove(cutter)
        return o

    def shoot(s, path):
        s.S.render.filepath = os.path.abspath(path)
        t = time.time()
        bpy.ops.render.render(write_still=True)
        return time.time() - t


# ---- small helpers props share -------------------------------------------
def wobble(seed, waves=((2, .3), (5, .2), (9, .15), (17, .1))):
    """A smooth random function of an angle, for torn and broken edges."""
    r = random.Random(seed)
    w = [(k, a, r.uniform(0, 2 * PI)) for k, a in waves]
    return lambda th: sum(a * math.sin(k * th + p) for k, a, p in w)


def pool(T, seed, R=3.4, H=.28, v=96, n=18):
    """The outline of something spilt: a flat blob with a thick rounded lip."""
    f = wobble(seed, ((2, .16), (3, .12), (4, .08), (5, .05), (7, .035)))
    lift = wobble(seed + 1, ((3, .25),))
    V, F = [(0, 0, H)], []
    for j in range(1, n + 1):
        q = j / n
        for i in range(v):
            th = 2 * PI * i / v
            r = R * (1 + f(th)) * q
            V.append((r * math.cos(th), r * math.sin(th), max(.004, H * (1 - q ** 4) ** .6 * (1 + lift(th) * q) + .004)))
    F += [(0, 1 + i, 1 + (i + 1) % v) for i in range(v)]
    for j in range(n - 1):
        a = 1 + j * v
        F += [(a + i, a + v + i, a + v + (i + 1) % v, a + (i + 1) % v) for i in range(v)]
    return T.mesh(V, F, 'pool')

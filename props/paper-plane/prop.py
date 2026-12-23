# SPDX-License-Identifier: GPL-3.0-or-later
"""Darts folded from white paper. Flying, or screwed up and crashed.

The dart is the real one: fold the corners to the middle twice, fold in half, fold the wings down.
Crumpling is real folding too: whatever pokes out past a plane is folded back across it, again and again."""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from table import PI, lin

ONE, MANY = 'paper plane', 'paper planes'
CELL = 21.0                                  # centimetres from one plane to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'flying', 'bad': 'crumpled'}
TABLE = 'denim'
SAYS = 'Something you sent off and cannot steer any more.'
GOOD_FOR = ['messages sent', 'posts', 'job applications', 'anything that has to arrive']

HALF, LONG = 10.6, 19.4                      # half the width of the sheet, and its length: nearly square makes a broad dart


# ---- paper ----------------------------------------------------------------
def paper(T, col, rough=.82, spec=.18, mottle=.03, bump=.10, bscale=5, through=.10):
    """White paper. The object colour tints one whole plane at once."""
    m, nt, b = T._new(f'paper|{col}|{col}')
    L = nt.links

    def node(kind, inputs, **props):
        n = nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in inputs.items():
            if isinstance(v, bpy.types.NodeSocket):
                L.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def mix(p, q):
        return node('Mix', {0: 1, 6: p, 7: q}, data_type='RGBA', blend_type='MULTIPLY').outputs[2]
    at = node('TexCoord', {}).outputs['Object']
    blot = node('TexNoise', {'Vector': at, 'Scale': .5, 'Detail': 5}).outputs[0]
    tone = node('MapRange', {'Value': blot, 'From Min': .3, 'From Max': .7, 'To Min': 1 - mottle, 'To Max': 1 + mottle}).outputs[0]
    c = mix(mix(lin(col), tone), node('ObjectInfo', {}).outputs['Color'])
    L.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = rough, spec
    tooth = node('TexNoise', {'Vector': at, 'Scale': bscale, 'Detail': 4}).outputs[0]
    n = node('Bump', {'Strength': bump, 'Distance': .05, 'Height': tooth}).outputs[0]
    L.new(n, b.inputs['Normal'])
    t = node('BsdfTranslucent', {'Color': c, 'Normal': n})
    L.new(node('MixShader', {0: through, 1: b.outputs[0], 2: t.outputs[0]}).outputs[0], nt.nodes['Material Output'].inputs[0])
    return m


# ---- the dart -------------------------------------------------------------
class Dart:
    """A folded dart, nose towards +y. A point on a wing is (along the wing crease, out from it), measured from the nose."""
    def __init__(s, rnd, keel, splay, rise, slip=.12):
        A, LEN = HALF * rnd.uniform(.89, 1.02), LONG * rnd.uniform(.94, 1.0)
        s.keel, s.splay, s.rise, s.nose = keel, splay, rise, np.array([0, LEN, 0.])
        s.slack = [[(rnd.uniform(-.9, .9), rnd.uniform(-.9, .9), rnd.uniform(0, 6.28), rnd.uniform(.012, .04)) for _ in range(5)] for _ in (0, 1)]
        e = math.atan2(keel, LEN)
        def spot(x, y):                      # from the flat, folded sheet to the wing
            r, a = math.hypot(x, LEN - y), math.atan2(x, LEN - y) - e
            return np.array([r * math.cos(a), r * math.sin(a)])
        s.tail, s.parts = spot(keel, 0)[0], {}
        for side in (-1, 1):
            j = lambda q=slip: rnd.uniform(-q, q)
            f = math.radians(rnd.uniform(32.0, 34.5))                          # the second fold, from the centre line
            g, d = 2 * f - PI / 4, A * 1.4142
            s.parts[side] = dict(outer=spot(A + j(), LEN - A / math.tan(f)), corner=spot(A + j(), j()),
                                 under=(spot(keel * A / LEN, LEN - A + j()), spot(A * math.tan(f), LEN - A + j())),
                                 over=(spot(d * math.sin(g) + j(), LEN - d * math.cos(g) + j()), None))
            s.parts[side]['over'] = (s.parts[side]['over'][0], s.parts[side]['outer'])

    def frame(s, side):
        up = np.array([side * math.sin(s.splay), 0, math.cos(s.splay)])
        e1 = s.keel * up - s.nose
        e1 /= np.linalg.norm(e1)
        e2 = np.array([side * math.cos(s.rise[side]), 0, math.sin(s.rise[side])])
        e2 -= e2.dot(e1) * e1
        e2 /= np.linalg.norm(e2)
        return e1, e2, side * np.cross(e1, e2), up

    def panels(s, bow, spring):
        """Grids of points: each wing, the two folded layers lying on it, and its side of the keel."""
        out = []
        p, q = np.linspace(.004, 1, 44)[:, None], np.linspace(0, 1, 16)[None]
        for side in (-1, 1):
            e1, e2, e3, up = s.frame(side)
            def at(a, c, h):
                h = h + bow[0] * (c / 8) ** 2 + bow[1] * np.clip(a / s.tail - .55, 0, 1) ** 2 * (c / 8) * 5
                h = h + sum(w * np.sin(f * a + g * c + t) for f, g, t, w in s.slack[side > 0]) * np.minimum(1, c / 2)
                return s.nose + a[..., None] * e1 + c[..., None] * e2 + h[..., None] * e3
            O, C = s.parts[side]['outer'], s.parts[side]['corner']
            o = O[0] / s.tail
            f = np.clip((p - o) / (1 - o), 0, 1)
            far = [np.where(p < o, p / o * O[i], O[i] + f * (C[i] - O[i])) for i in (0, 1)]
            out.append(at(p * s.tail * (1 - q) + far[0] * q, far[1] * q, 0 * p * q))
            for i, (layer, inner) in enumerate((('under', 0), ('over', 1))):
                a, b = s.parts[side][layer]
                h = .03 + .04 * i + spring[i] * p ** 6 + inner * spring[2] * (1 - q) ** 3 * np.sin(PI * p) ** .7
                out.append(at(p * (a[0] * (1 - q) + b[0] * q), p * (a[1] * (1 - q) + b[1] * q), h * np.minimum(1, p * 9)))
            y, h = p[::2], np.linspace(0, 1, 5)[None]
            out.append(s.nose - y[..., None] * s.nose + (y * h * s.keel)[..., None] * up)
        return out


def skin(P):
    """A sheet through a grid of points in space."""
    m, n = P.shape[:2]
    k = np.arange(m * n).reshape(m, n)
    F = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('panel')
    me.from_pydata(P.reshape(-1, 3).tolist(), [], F.tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.update()
    return me


# ---- folding --------------------------------------------------------------
def slice_(bm, n, d):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=n * d, plane_no=n)


def fold(bm, n, d):
    """Crease the paper along a plane and fold whatever lies beyond it straight back."""
    n = Vector(n).normalized()
    if max(v.co.dot(n) for v in bm.verts) <= d:
        return
    slice_(bm, n, d)
    for v in bm.verts:
        q = v.co.dot(n) - d
        if q > 0:
            v.co -= 2 * q * n


def kink(bm, n, d, m):
    """A soft crease across the whole sheet: beyond the line it climbs or drops at slope m."""
    n = Vector((n[0], n[1], 0)).normalized()
    slice_(bm, n, d)
    for v in bm.verts:
        v.co.z += m * max(0, v.co.dot(n) - d)


def hinge(bm, n, d, a):
    """Bend everything beyond a straight crease up by the angle a."""
    n = Vector((n[0], n[1], 0)).normalized()
    slice_(bm, n, d)
    on = [v.co.z for v in bm.verts if abs(v.co.dot(n) - d) < 1e-3]
    z0, c, s = sum(on) / max(1, len(on)), math.cos(a), math.sin(a)
    for v in bm.verts:
        q, z = v.co.dot(n) - d, v.co.z - z0
        if q > 1e-3:
            v.co += (q * c - z * s - q) * n
            v.co.z = z0 + q * s + z * c


def soften(bm, r, step, amp):
    """Cut the facets smaller and bend them a little, so none of them is as flat as glass."""
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]
    hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    for i in (0, 1):
        n = Vector([float(j == i) for j in range(3)])
        x = lo[i] + step
        while x < hi[i]:
            slice_(bm, n, x)
            x += step
    w = [(Vector([r.uniform(-1.1, 1.1) for _ in range(3)]), r.uniform(0, 6.28), Vector([r.gauss(0, amp) for _ in range(3)])) for _ in range(6)]
    for v in bm.verts:
        c = v.co.copy()
        for k, p, a in w:
            v.co += a * math.sin(c.dot(k) + p)


def pleat(bm, r, step, high):
    """Zigzag folds right across the sheet, no two the same width or height."""
    t = r.uniform(0, PI)
    n, x = Vector((math.cos(t), math.sin(t), 0)), [-16.]
    while x[-1] < 16:
        x.append(x[-1] + r.uniform(*step))
    z = [r.uniform(.25, 1) * high * (1 if j % 2 else -1) for j in range(len(x))]
    at = [v.co.dot(n) for v in bm.verts]
    lo, hi = min(at), max(at)
    for q in x:
        if lo < q < hi:
            slice_(bm, n, q)
    for v in bm.verts:
        v.co.z += float(np.interp(v.co.x * n.x + v.co.y * n.y, x, z))


def ball(r):
    """The same sheet screwed up in the fist: pleated every way, then squeezed from all sides."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x * HALF, y * LONG / 2, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for step, high in (((3, 6), 1.5), ((3, 6), 1.5), ((2, 4), .9), ((1.2, 3), .6), ((1.2, 3), .6)):
        pleat(bm, r, step, high)
    for v in bm.verts:
        v.co = (v.co.x * .8, v.co.y * .8, v.co.z)
    R1, n = r.uniform(3.0, 3.5), r.randint(36, 46)
    out = Vector([r.gauss(0, 1) for _ in range(3)]).normalized()
    for i in range(n):
        v, q = Vector([r.gauss(0, 1) for _ in range(3)]).normalized(), 1 - i / (n - 1)
        fold(bm, v, (R1 + (9.5 - R1) * q ** 1.4) * (1 + .4 * max(0, v.dot(out) - .5) / .5) * r.uniform(.86, 1.1))
    fold(bm, (0, 0, -1), 2.4)
    return bm


def crash(r):
    """A dart that hit something: the nose is an accordion, the keel has splayed, a wing is folded over."""
    d = Dart(r, r.uniform(1.6, 2.0), math.radians(r.uniform(70, 82)), {-1: math.radians(r.uniform(0, 7)), 1: math.radians(r.uniform(0, 7))}, .3)
    bm = bmesh.new()
    for side in (-1, 1):
        e1, e2, e3, up = d.frame(side)
        at = lambda a, c, h=0: bm.verts.new(d.nose + a * e1 + c * e2 + h * e3)
        g = d.parts[side]
        bm.faces.new([at(0, 0), at(*g['outer']), at(*g['corner']), at(d.tail, 0)])
        bm.faces.new([at(0, 0, .02), at(*g['under'][0], .05), at(*g['under'][1], .05)])
        bm.faces.new([at(0, 0, .04), at(*g['over'][0], .14), at(*g['over'][1], .07)])
        bm.faces.new([bm.verts.new(p) for p in (d.nose, (0, 0, 0), d.keel * up)])
    n, deep = r.randint(14, 18), r.uniform(7.0, 9.0)               # the nose, folded up like an accordion
    for i in range(n):
        q = i / (n - 1)
        v = Vector((r.gauss(0, .30), 1, r.gauss(0, .85))).normalized()
        fold(bm, v, v.dot(Vector((r.uniform(-.8, .8), LONG - 1.5 - (deep - 1.5) * q ** .8, r.uniform(.2, 1.2)))))
        fold(bm, (r.gauss(0, .25), r.gauss(0, .15), 1), r.uniform(1.7, 2.7))
        fold(bm, (0, 0, -1), 0)
    for _ in range(r.randint(2, 4)):                               # creases across the wings
        t = r.uniform(0, PI)
        c, s = math.cos(t), math.sin(t)
        kink(bm, (c, s), c * r.uniform(-6, 6) + s * r.uniform(0, 9), r.choice((-1, 1)) * r.uniform(.10, .30))
    w = r.choice((-1, 1))                                          # one wing knocked upright, the tip of the other bent
    t = math.radians(r.uniform(-20, 10))
    hinge(bm, (w * math.cos(t), math.sin(t)), math.cos(t) * r.uniform(3.0, 4.6) + math.sin(t) * 3, math.radians(r.uniform(48, 82)))
    t = math.radians(r.uniform(-60, -30))
    hinge(bm, (-w * math.cos(t), math.sin(t)), math.cos(t) * r.uniform(6.8, 8.0) + math.sin(t) * .8, math.radians(r.uniform(35, 110)))
    return bm


# ---- one plane ------------------------------------------------------------
def setup(T):
    return dict(white=paper(T, '#F5F2EA'))


def make(T, k, state, i, rnd, g):
    """Build one plane inside the group g, centred on it, touching the table."""
    tone, warm = rnd.uniform(.95, 1.03), rnd.uniform(-.015, .025)

    def put(me):
        o = T.put(me, k['white'], parent=g)
        o.color = (tone * (1 + warm), tone, tone * (1 - warm), 1)
        return o

    if state == 'good':
        up = math.radians(rnd.uniform(9, 14.5))
        d = Dart(rnd, rnd.uniform(1.5, 1.95), math.radians(rnd.uniform(6, 12)), {-1: up + rnd.uniform(-.04, .04), 1: up + rnd.uniform(-.04, .04)})
        P = d.panels((rnd.uniform(-.1, .35), rnd.uniform(0, .25)), (rnd.uniform(.02, .10), rnd.uniform(.05, .22), rnd.uniform(.04, .16)))
        head, roll = math.radians(45 + rnd.uniform(-11, 11)) - PI / 2, math.radians(rnd.uniform(-4, 6))
        M = np.array(Matrix.Rotation(head, 3, 'Z') @ Matrix.Rotation(roll, 3, 'Y'))
        P = [p @ M.T for p in P]
        V = np.concatenate([p.reshape(-1, 3) for p in P])
        lo, hi = V.min(0), V.max(0)
        c, s = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]), rnd.uniform(.970, .995) * CELL / max(hi[:2] - lo[:2])
        for p in P:
            put(skin((p - c) * s + (0, 0, .01)))
        return

    round_ = i % 9 in (1, 3, 4, 6, 8)
    bm = ball(rnd) if round_ else crash(rnd)
    soften(bm, rnd, 1.1, .035 if round_ else .05)
    turn = Matrix.Rotation(rnd.uniform(0, 6.28) if round_ else rnd.uniform(.6, 4.9) - PI / 4, 3, 'Z')
    for v in bm.verts:
        v.co = turn @ v.co
    lo, hi = [[f(v.co[a] for v in bm.verts) for a in range(3)] for f in (min, max)]
    c = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] - .01))
    for v in bm.verts:
        v.co -= c
    me = bpy.data.meshes.new('crumpled')
    bm.to_mesh(me)
    bm.free()
    put(me)

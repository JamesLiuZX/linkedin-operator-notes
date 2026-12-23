# SPDX-License-Identifier: GPL-3.0-or-later
"""Ripe bananas. Whole, or only the skin, dropped open on the floor."""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

from table import PI, lin

ONE, MANY = 'banana', 'bananas'
CELL = 11.8                                  # centimetres from one banana to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'ripe', 'bad': 'peeled'}
TABLE = 'denim'
SAYS = 'Fine in the hand. A slip waiting to happen on the floor.'
GOOD_FOR = ['a slip-up', 'small mistakes with a long fall', 'things left lying about']


# ---- small tools -----------------------------------------------------------
class Wire:
    """A short way to wire a surface by hand."""
    def __init__(s, T, name):
        s.m, s.nt, s.b = T._new(name)

    def set(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.nt.links.new(v, sock)
        else:
            sock.default_value = v

    def node(s, kind, out=0, props=None, **at):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in (props or {}).items():
            setattr(n, k, v)
        for k, v in at.items():
            s.set(n.inputs[int(k[1:])], v)
        return n.outputs[out]

    def value(s, name):
        return s.node('Attribute', 2, {'attribute_name': name})

    def noise(s, vec, scale, detail=5, rough=.55):
        return s.node('TexNoise', i0=vec, i2=scale, i3=detail, i4=rough)

    def ramp(s, x, a, b, lo=0, hi=1):
        return s.node('MapRange', i0=x, i1=a, i2=b, i3=lo, i4=hi)

    def math(s, op, a, b=0, c=0):
        return s.node('Math', props={'operation': op}, i0=a, i1=b, i2=c)

    def mix(s, f, a, b):
        return s.node('Mix', 2, {'data_type': 'RGBA'}, i0=f, i6=a, i7=b)

    def out(s, **k):
        for name, v in k.items():
            s.set(s.b.inputs[name.replace('_', ' ')], v)
        return s.m


def curve(*k):
    """A smooth line through (x, y) points that never overshoots."""
    n = len(k)
    d = [(k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]) for i in range(n - 1)]
    t = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]

    def f(x):
        x = min(max(x, k[0][0]), k[-1][0])
        i = min(n - 2, sum(1 for q in k[1:-1] if q[0] <= x))
        h = k[i + 1][0] - k[i][0]
        u = (x - k[i][0]) / h
        return ((1 + 2 * u) * k[i][1] + u * h * t[i]) * (1 - u) ** 2 + ((3 - 2 * u) * k[i + 1][1] + (u - 1) * h * t[i + 1]) * u * u
    return f


def ease(x, a, b):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def tag(me, **values):
    for name, v in values.items():
        me.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', np.array(v, np.float32))
    return me


def fit(g, h, most, up=1):
    """Centre what h holds on its place, at the size that place allows."""
    def box():
        bpy.context.view_layer.update()
        lo, hi, M0 = np.full(3, 9e9), np.full(3, -9e9), np.array(g.matrix_world.inverted())
        for o in h.children_recursive:
            if o.type == 'MESH':
                co = np.empty(len(o.data.vertices) * 3, np.float32)
                o.data.vertices.foreach_get('co', co)
                M = M0 @ np.array(o.matrix_world)
                co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
                lo, hi = np.minimum(lo, co.min(0)), np.maximum(hi, co.max(0))
        return lo, hi
    lo, hi = box()
    h.scale = (min(up, most / float(max(hi[:2] - lo[:2]))),) * 3
    lo, hi = box()
    h.location = (-float(lo[0] + hi[0]) / 2, -float(lo[1] + hi[1]) / 2, -float(lo[2]))


# ---- the fruit -------------------------------------------------------------
def fruit(T, seed):
    """A whole banana lying on its side. Its spine bends most just below the stalk; its section has five soft edges."""
    r = random.Random(seed)
    L, turn, fat = 15.1 * r.uniform(.97, 1.03), math.radians(r.uniform(90, 112)), r.uniform(1.03, 1.12)
    girth = curve((0, .53), (.012, .52), (.04, .45), (.09, .44), (.135, .56), (.185, .92), (.25, 1.36), (.35, 1.70), (.50, 1.84), (.66, 1.81), (.78, 1.60), (.87, 1.18), (.925, .78), (.958, .50), (.975, .37), (1, .31))
    ns, nv, spin = 130, 60, r.uniform(-.35, .35)
    bend = [(.35 if i / ns < .09 else 1) * (.62 + .95 * math.exp(-((i / ns - .24) / .11) ** 2) + .35 * math.exp(-((i / ns - .86) / .10) ** 2)) for i in range(ns + 1)]
    k = turn / sum(bend)
    a, x, y = -turn / 2, 0, 0
    path = []
    for i in range(ns + 1):
        path.append((x, y, a))
        a += bend[i] * k
        x += L / ns * math.cos(a)
        y += L / ns * math.sin(a)
    V, t, ridge, off = [], [], [], r.uniform(0, 90)
    for i, (x, y, a) in enumerate(path):
        q = i / ns
        R = girth(q) * fat
        z = 1.74 * fat - .55 * abs(2 * q - .95) ** 2.4
        for j in range(nv):
            w = 2 * PI * j / nv
            c5 = math.cos(5 * (w + spin))
            soft = ease(q, .06, .30) * (1 - ease(q, .90, .97)) * .75 + .25
            rr = R * (1 + soft * (.058 * c5 + .020 * math.cos(10 * (w + spin)) - .045))
            rr *= 1 + .020 * noise.noise((q * 7, math.cos(w) * .8, math.sin(w) * .8 + off))
            V.append((x - math.sin(a) * rr * math.cos(w), y + math.cos(a) * rr * math.cos(w), max(.0, z + rr * math.sin(w))))
            t.append(q)
            ridge.append(max(0, c5) ** 6 * soft)
    F = [(i * nv + j, i * nv + (j + 1) % nv, (i + 1) * nv + (j + 1) % nv, (i + 1) * nv + j) for i in range(ns) for j in range(nv)]
    for i, at in ((0, 0), (ns, 1)):
        x, y, a = path[i]
        V.append((x + (.05 if i == 0 else .03) * math.cos(a), y + .04 * math.sin(a), 1.74 * fat - .55 * abs(2 * at - .95) ** 2.4))
        t.append(at)
        ridge.append(0)
        F += [(len(V) - 1, i * nv + j, i * nv + (j + 1) % nv) for j in range(nv)]
    return tag(T.mesh(V, F, 'banana'), t=t, ridge=ridge)


# ---- the skin --------------------------------------------------------------
class Flap:
    """One strip of skin, walked outwards from the middle. u runs from -1 to 1 across it; the pale side starts on top."""
    THICK = .23

    def __init__(s, seed, angle, n, kind, stalk):
        r = s.r = random.Random(seed)
        s.kind, s.stalk = kind, stalk
        far = r.uniform(3.5, 4.3)                                              # where a folded strip turns back on itself
        s.L = {'open': r.uniform(6.2, 7.4), 'fold': far + r.uniform(4.4, 5.2), 'roll': r.uniform(6.8, 7.8)}[kind]
        if stalk:
            s.L = r.uniform(5.0, 5.7)
        L, D = s.L, math.radians
        rim = [(0, D(4)), (.6, D(r.uniform(28, 38))), (1.1, D(r.uniform(20, 28))), (1.6, D(-5)), (2.2, D(r.uniform(-36, -28))), (3.0, D(-12)), (3.5, 0)]
        if kind == 'fold':
            pitch = curve(*rim, (far + .1, 0), (far + r.uniform(1.6, 1.9), D(176)), (L, D(r.uniform(188, 198))))
        else:
            pitch = curve(*rim, (L - (.9 if stalk else 1.9), 0), (L, D(r.uniform(4, 14) if stalk else r.uniform(10, 60))))
        hump, beat, start = D(r.uniform(9, 20)), r.uniform(1.7, 2.6), r.uniform(0, 6.28)
        roll = r.choice((-1, 1)) * D(r.uniform(150, 190))
        s.twist = (lambda d: roll * ease(d, 3.0, 5.4)) if kind == 'roll' else (lambda d: 0)
        tan, wide = math.tan(PI / n), (2.05 if n == 3 else 1.68) * r.uniform(.94, 1.06)
        end = .46 if stalk else r.uniform(.22, .55)
        s.wide = curve((0, min(.5 * tan, .8)), (.9, min(1.50 * tan, 1.95)), (2.2, wide), (L - (2.4 if kind != 'fold' else 3.6), wide * .97), (L - .9, wide * .66), (L - .2, end + .10), (L, end))
        flat, s.curl = r.uniform(2.3, 3.4) if kind != 'fold' else 3.6, []
        for _ in (0, 1):                                                       # each edge curls up in its own place, some right over
            s.curl.append((flat, (r.uniform(.12, .66) if kind == 'open' and not stalk else r.uniform(0, .30)), r.uniform(2.6, L - 1.2), r.uniform(1.0, 1.9)))
        s.rag = [(r.uniform(0, 90), r.uniform(0, 90))]
        swing, veer = D(r.uniform(-48, 48)) * (.5 if stalk else 1), r.choice((-1, 1)) * D(r.uniform(22, 58)) if kind == 'fold' else 0
        s.n = 78
        s.path, x, y, z = [], .30 * math.cos(angle), .30 * math.sin(angle), .42
        for i in range(s.n + 1):
            d = L * i / s.n
            yaw, p = angle + swing * ease(d, 1.4, L + 1.5) + veer * ease(d, far, far + 1.8), pitch(d)
            if p < 1.2:
                p += hump * math.sin(beat * d + start) * ease(d, 2.6, 3.6)
            s.path.append((Vector((x, y, z)), yaw, p, d))
            x += L / s.n * math.cos(p) * math.cos(yaw)
            y += L / s.n * math.cos(p) * math.sin(yaw)
            z = max(s.THICK if p < 1.2 else .55, z + L / s.n * math.sin(p))

    def round(s, d, u):
        flat, tight, where, long = s.curl[u > 0]
        near = ease(d, 0, 1.6)
        return 1 / ((1 - near) / 1.3 + near / flat + tight * math.exp(-((d - where) / long) ** 2) * near)

    def at(s, i, u, lift=0):
        """A point on the pale side and the way it faces."""
        c, yaw, p, d = s.path[i]
        run = Vector((math.cos(p) * math.cos(yaw), math.cos(p) * math.sin(yaw), math.sin(p)))
        side = Vector((-math.sin(yaw), math.cos(yaw), 0))
        tw = s.twist(d)
        if tw:
            side = Matrix.Rotation(tw, 3, run) @ side
        up = run.cross(side)
        w = s.wide(d) * (1 + .075 * noise.noise((d * 1.3, 0, s.rag[0][u > 0])) + .05 * noise.noise((d * 5.5, 3, s.rag[0][u > 0])))
        R = s.round(d, u)
        q = max(-2.5, min(2.5, w * u / R))
        face = up * math.cos(q) - side * math.sin(q)
        ripple = .05 * noise.noise((d * 1.4, u * 1.5, s.rag[0][0] + 7))
        P = c + side * (R * math.sin(q)) + up * (R * (1 - math.cos(q)) + ripple) + face * lift
        P.z += abs(math.sin(tw)) * w * .80
        return P, face

    def mesh(s, T, k):
        nu = 14
        V, W, along, across, edge = [], [], [], [], []
        for i in range(s.n + 1):
            d = s.path[i][3]
            for j in range(nu + 1):
                u = 2 * j / nu - 1
                P, face = s.at(i, u)
                th = s.THICK * (.45 + .55 * (1 - abs(u) ** 3)) * (1 - .5 * ease(d, s.L - 1.2, s.L))
                Q = P - face * th
                sink = max(0, -min(P.z, Q.z))                                  # it lies on the table, not in it
                P.z += sink
                Q.z += sink
                V.append(P)
                W.append(Q)
                along.append(d)
                across.append(u * s.wide(d))
                edge.append(max(abs(u), ease(d, s.L - .5, s.L)))
        m, N = nu + 1, len(V)
        F, mats = [], []
        for i in range(s.n):
            for j in range(nu):
                a = i * m + j
                F += [(a, a + 1, a + m + 1, a + m), (N + a, N + a + m, N + a + m + 1, N + a + 1)]
                mats += [0, 1]
        rim = [(i * m, (i + 1) * m) for i in range(s.n)] + [((i + 1) * m + nu, i * m + nu) for i in range(s.n)] + [(s.n * m + j, s.n * m + j + 1) for j in range(nu)] + [(j + 1, j) for j in range(nu)]
        F += [(a, b, N + b, N + a) for a, b in rim]
        mats += [2] * len(rim)
        me = T.mesh(V + W, F, 'flap')
        for x in ('pith', 'old', 'torn'):
            me.materials.append(k[x])
        me.polygons.foreach_set('material_index', mats)
        ridge = [math.exp(-(q / .10) ** 2) for q in across]
        return tag(me, along=along * 2, across=across * 2, edge=edge * 2, t=[.55 - .30 * ease(d, s.L - 1.6, s.L) * s.stalk for d in along] * 2, ridge=ridge * 2)

    def threads(s, T):
        """The strings between skin and fruit. Some have come away."""
        out = []
        for _ in range(s.r.randint(1, 3)):
            u, a, b = s.r.uniform(-.75, .75), s.r.randint(4, 16), s.r.randint(int(s.n * .45), int(s.n * .92))
            loose, drift, p = s.r.random() < .35, s.r.uniform(-.45, .45), s.r.uniform(0, 6)
            pts = []
            for i in range(a, b, 2):
                q = (i - a) / (b - a)
                P, _ = s.at(i, max(-.95, min(.95, u + .035 * math.sin(q * 6 + p) + drift * q)), .035 + (.30 * math.sin(PI * q) ** 2 if loose else 0))
                P.z = max(.06, P.z)
                pts.append(P)
            out.append(T.tube(pts, r=s.r.uniform(.032, .055), v=6, taper=lambda t: 1 - .5 * t))
        return out

    def end(s):
        P, yaw, p, _ = s.path[-1]
        return P, yaw


def stalk(T, seed, P, yaw):
    """The piece you break to open it, still on one strip."""
    r = random.Random(seed)
    n, v, V, t = 16, 14, [], []
    a, x, y, z = yaw, P.x - .55 * math.cos(yaw), P.y - .55 * math.sin(yaw), max(.42, P.z)
    size, swing = curve((0, .40), (.25, .52), (.6, .47), (.9, .46), (1, .54)), r.uniform(-.55, .55)
    for i in range(n + 1):
        q = i / n
        for j in range(v):
            w = 2 * PI * j / v
            R = size(q) * (1 + .05 * math.cos(5 * w))
            V.append((x - math.sin(a) * R * math.cos(w), y + math.cos(a) * R * math.cos(w), max(0, z + R * math.sin(w) * .92)))
            t.append(.17 * (1 - q))
        a += swing / n
        x += 2.05 / n * math.cos(a)
        y += 2.05 / n * math.sin(a)
        z += .10 / n
    F = [(i * v + j, i * v + (j + 1) % v, (i + 1) * v + (j + 1) % v, (i + 1) * v + j) for i in range(n) for j in range(v)]
    F += [tuple(range(v)), tuple(range(n * v, (n + 1) * v))]
    return tag(T.mesh(V, F, 'stalk'), t=t, ridge=[0] * len(V))


# ---- surfaces --------------------------------------------------------------
def rind(T, age):
    """Yellow skin: green by the stalk, brown at both ends, rubbed along its edges, freckled. age 1 is a day on the floor."""
    w = Wire(T, 'rind')
    seed = w.node('CombineXYZ', i0=w.math('MULTIPLY', w.node('ObjectInfo', 3), 13.7), i1=0, i2=0)
    at = w.node('VectorMath', props={'operation': 'ADD'}, i0=w.node('TexCoord', 3), i1=seed)
    t, ridge = w.value('t'), w.value('ridge')
    rnd = w.node('ObjectInfo', 5)
    c = w.mix(w.ramp(w.noise(at, .55, 5, .6), .38, .64), lin('#E8B322'), lin('#D19516'))
    c = w.mix(w.ramp(w.noise(at, 2.6, 4, .6), .45, .68, 0, .26), c, lin('#ECC24C'))
    c = w.mix(w.ramp(rnd, 0, 1, 0, .22), c, lin('#C6A326'))
    c = w.mix(w.ramp(t, .24, .11, 0, .62), c, lin('#A7A03A'))
    c = w.mix(w.ramp(t, .86, .95, 0, .40), c, lin('#A89A3C'))
    # the five edges get rubbed first
    c = w.mix(w.math('MULTIPLY', ridge, w.ramp(w.noise(at, 1.5, 5, .65), .46, .60, .05, .75)), c, lin('#8A5B22'))
    # freckles, then blots
    warp = w.node('VectorMath', props={'operation': 'ADD'}, i0=at, i1=w.node('VectorMath', props={'operation': 'SCALE'}, i0=w.node('TexNoise', 1, i0=at, i2=2.5, i3=3), i3=.35))
    zone = w.ramp(w.noise(at, .45, 3), .38, .60, -.16 + .16 * age, .05 + .14 * age)
    for size, most, few in ((1.9, .34, .60 - .18 * age), (4.6, .30, .62 - .16 * age)):
        v = w.nt.nodes.new('ShaderNodeTexVoronoi')
        w.set(v.inputs[0], warp)
        v.inputs[2].default_value = size
        lot = w.node('SeparateXYZ', i0=v.outputs[1])
        big = w.math('ADD', w.ramp(lot, few, 1, -.04, most), zone)
        spot = w.math('MULTIPLY', w.ramp(w.math('SUBTRACT', big, v.outputs[0]), 0, .07), w.ramp(lot, few, few + .02))
        c = w.mix(w.math('MULTIPLY', spot, .82), c, lin('#5E3B1B'))
    blot = w.ramp(w.noise(at, .8, 6, .62), .60 - .085 * age, .68 - .07 * age, 0, .85)
    c = w.mix(blot, c, lin('#6B431E'))
    tip = w.math('ADD', t, w.math('MULTIPLY', w.math('SUBTRACT', w.noise(at, 3, 4), .5), .03))
    c = w.mix(w.ramp(tip, .030, .008), c, lin('#4A3220'))
    c = w.mix(w.ramp(tip, .955, .972), c, lin('#2B1D14'))
    b = w.node('Bump', i0=.18, i1=.04, i3=w.noise(at, 5, 5, .6))
    return w.out(Base_Color=c, Roughness=.52, Specular_IOR_Level=.32, Subsurface_Weight=.06, Subsurface_Radius=(1, .6, .15), Subsurface_Scale=.25, Normal=b)


def pith(T):
    """The pale side: long fibres, brown where it was trodden on, darker at the torn edge."""
    w = Wire(T, 'pith')
    seed = w.math('MULTIPLY', w.node('ObjectInfo', 3), 9.1)
    along, across, edge = w.value('along'), w.value('across'), w.value('edge')
    fibre = w.node('CombineXYZ', i0=w.math('MULTIPLY', along, .35), i1=w.math('MULTIPLY', across, 5.5), i2=seed)
    at = w.node('VectorMath', props={'operation': 'ADD'}, i0=w.node('TexCoord', 3), i1=w.node('CombineXYZ', i0=seed, i1=0, i2=0))
    f = w.noise(fibre, 1.5, 4, .6)
    c = w.mix(w.ramp(f, .36, .64), lin('#F4E2AA'), lin('#D9BC74'))
    c = w.mix(w.ramp(w.noise(at, .7, 4), .42, .66, 0, .45), c, lin('#E3C97F'))
    c = w.mix(w.ramp(w.math('ADD', edge, w.math('MULTIPLY', w.math('SUBTRACT', w.noise(at, 2.2, 5), .5), 1.1)), .80, 1.08, 0, .85), c, lin('#A97C3E'))
    n = w.math('ADD', w.noise(at, .62, 6, .62), w.math('MULTIPLY', w.math('SUBTRACT', f, .5), .22))
    c = w.mix(w.ramp(n, .556, .612, 0, .82), c, lin('#9C6A33'))
    c = w.mix(w.ramp(n, .598, .650, 0, .90), c, lin('#55341B'))
    b = w.node('Bump', i0=.45, i1=.05, i3=f)
    return w.out(Base_Color=c, Roughness=.62, Specular_IOR_Level=.30, Subsurface_Weight=.10, Subsurface_Radius=(1, .7, .35), Subsurface_Scale=.3, Normal=b)


def setup(T):
    k = dict(fresh=rind(T, 0), old=rind(T, 1), pith=pith(T), torn=T.mat('#B48A4A', rough=.8, spec=.2, var=.10, hue=.01, mottle=.35, mscale=2.5),
             thread=T.mat('#E9D184', rough=.7, spec=.2, var=.10, hue=.01, mottle=.15, mscale=2))
    prof = [(0, .36), (.35, .38), (.7, .52), (1.0, .72), (1.3, .86), (1.5, .86), (1.62, .78)]
    k['cup'] = T.lathe([(r, z - .06) for r, z in prof], 40)
    n = len(k['cup'].vertices)
    tag(k['cup'], along=[math.hypot(v.co.x, v.co.y) for v in k['cup'].vertices], across=[.5 * math.atan2(v.co.y, v.co.x) for v in k['cup'].vertices], edge=[0] * n)
    return k


def make(T, k, state, i, rnd, g):
    """Build one banana, or one skin, inside the group g."""
    h = T.group(parent=g)
    if state == 'good':
        me = fruit(T, 60 + i)
        flip = i % 3 == 2                                                      # a few lie the other way round
        o = T.put(me, k['fresh'], rot=(0, 0, math.radians(45 + rnd.uniform(-11, 11) + 180 * flip)), parent=h)
        o.pass_index = i + 1
        fit(g, h, CELL * .92)
        return
    n = 3 if i % 3 == 1 else 4
    kinds = ('open',) * (n - 1) + (('fold', 'fold', 'roll')[i % 3 if n == 4 else 0],)
    turn, one = rnd.uniform(0, 6.28), rnd.choice([j for j, q in enumerate(kinds) if q == 'open'])
    o = T.put(k['cup'], k['pith'], parent=h)
    o.pass_index = i + 1
    for j, kind in enumerate(kinds):
        f = Flap(1000 + 17 * i + j, turn + 2 * PI * j / n + rnd.uniform(-.36, .36), n, kind, j == one)
        me = f.mesh(T, k)
        o = T.put(me, me.materials[0], parent=h)
        o.pass_index = i * 5 + j + 20
        for m in f.threads(T):
            T.put(m, k['thread'], parent=h)
        if j == one:
            o = T.put(stalk(T, 40 + i, *f.end()), k['old'], parent=h)
            o.pass_index = i + 3
    fit(g, h, CELL * .96, 1.12)

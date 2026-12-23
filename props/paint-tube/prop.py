# SPDX-License-Identifier: GPL-3.0-or-later
"""Artists' metal paint tubes with a deep blue band. Neat, or burst down one side."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise

from table import PI, lin

ONE, MANY = 'paint tube', 'paint tubes'
CELL = 10.6                                  # centimetres from one tube to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'neat', 'bad': 'burst'}
TABLE = 'ochre'
SAYS = 'Good work comes out a little at a time.'
GOOD_FOR = ['design work', 'a creative job', 'making pictures']

ALU, BAND, PAINT, CREAM, CAP = '#CDD0D1', '#2C3F78', '#213A88', '#E9DEC6', '#E2D8C2'
NECK, CAPR = .56, .82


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


def sp(v, e):
    return math.copysign(abs(v) ** e, v)


def ease(x, a, b):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---- the tube --------------------------------------------------------------
class Tube:
    """t runs from 0 at the shoulder to 1 at the crimp; the angle q is 0 on the side the paint goes, 90 degrees on top."""
    def __init__(s, seed, burst):
        r = s.r = random.Random(seed)
        s.burst, s.seed = burst, seed * 3.7
        s.R, s.X1, s.X0 = 1.42 * r.uniform(.97, 1.03), 2.30, -4.35 * r.uniform(.96, 1.03)
        full, s.warp = r.uniform(1.7, 2.7), [r.uniform(-.10, .10), r.uniform(0, 6)]
        s.tq, s.tt = math.radians(r.uniform(34, 48)), r.uniform(.30, .46)       # where it gave way
        s.tab = []
        for i in range(101):
            t = i / 100
            c = .06 + (s.R - .06) * max(0, 1 - t ** full) ** .9
            if burst:
                c *= 1 - .34 * math.exp(-((t - s.tt - .08) / .30) ** 2)
            lo, hi = s.R * .5, s.R * 1.7                                        # the wall keeps its length, so flat means wide
            for _ in range(30):
                a = (lo + hi) / 2
                h = ((a - c) / (a + c)) ** 2
                lo, hi = (a, hi) if PI * (a + c) * (1 + 3 * h / (10 + math.sqrt(4 - 3 * h))) < 2 * PI * s.R else (lo, a)
            lift = (.34 if burst else .44) * t ** 2.6
            s.tab.append((a, c, 2 - .35 * t * t, c * .985 + lift, lift * .9))
        s.dents = []
        for _ in range(r.randint(5, 8) if burst else r.randint(3, 5)):
            s.dents.append((r.uniform(.05, .88), math.radians(r.uniform(15, 165)), r.uniform(.05, .13), r.uniform(.25, .70), r.uniform(.12, .34) if burst else r.uniform(.07, .21), r.uniform(-1.2, 1.2)))

    def tear(s, t, q):
        """Above 0 inside the hole, falling to -1 well away from it."""
        if not s.burst:
            return -1
        u = (t - s.tt) / .20
        if abs(u) >= 1:
            return max(-1, -.25 - (abs(u) - 1) * 2)
        w = .62 * math.sqrt(1 - u * u) * (1 + .75 * noise.noise((t * 26, q * .7 + (q > s.tq) * 9, s.seed)))
        return max(-1, 1 - abs(q - s.tq) / max(.05, w))

    def at(s, t, q, off=0):
        f = min(.9999, max(0, t)) * 100
        i, f = int(f), f % 1
        a, c, n, zc, low = (x * (1 - f) + y * f for x, y in zip(s.tab[i], s.tab[i + 1]))
        ca, sa = math.cos(q), math.sin(q)
        y, z = a * sp(ca, 2 / n), c * sp(sa, 2 / n)
        ny, nz = ca / a, sa / c
        L = math.hypot(ny, nz)
        d = off
        for dt, dq, rt, rq, deep, skew in s.dents:
            p = math.hypot((t - dt + skew * .05 * (q - dq)) / rt, (q - dq) / rq)
            if p < 1:
                d -= deep * (1 - p) ** 1.4
        # creases fan out from the crimp; a crushed tube has them all over
        k = noise.noise((t * 1.5, q * 2.9, s.seed))
        d -= (.085 if s.burst else .050) * max(0, 1 - abs(k) * 4.5) * (.35 + .65 * ease(t, .3, 1) if s.burst else ease(t, .42, 1.0))
        d += .012 * noise.noise((t * 16, q * 5, s.seed + 5))
        if s.burst:
            h = s.tear(t, q)
            if h > -.9:
                d += .30 * ((h + .9) / .9) ** 2 * (.7 + .9 * noise.noise((t * 22, q * 2, s.seed + 9)))
        z = max(low, zc + z + nz / L * d) + (s.warp[0] * math.sin(y * 1.2 + s.warp[1]) * t ** 5)
        return s.X1 + (s.X0 - s.X1) * t, y + ny / L * d, max(.0, z)

    def wall(s):
        """The bare metal: body, shoulder and neck in one piece."""
        v, ts = 88, [i / 84 for i in range(85)]
        rows, zc = [], s.tab[0][3]
        for x, r in ((s.X1 + 1.18, NECK - .13), (s.X1 + 1.20, NECK - .05), (s.X1 + 1.16, NECK)):
            rows.append([(x, r * math.cos(2 * PI * i / v), zc + r * math.sin(2 * PI * i / v)) for i in range(v)])
        for j in range(18):                                                    # the thread
            x = s.X1 + 1.14 - j * .033
            r = NECK + .035 * math.sin(j * 1.25)
            rows.append([(x, r * math.cos(2 * PI * i / v), zc + r * math.sin(2 * PI * i / v)) for i in range(v)])
        for x, r in ((.50, NECK + .07), (.46, NECK + .12), (.14, s.R - .16), (.06, s.R - .03), (.02, s.R + .02), (-.03, s.R + .02)):
            rows.append([(s.X1 + x, r * math.cos(2 * PI * i / v), zc + r * math.sin(2 * PI * i / v)) for i in range(v)])
        flat = len(rows)
        V, F = [p for w in rows for p in w], []
        for t in ts[1:]:
            V += [s.at(t, 2 * PI * i / v) for i in range(v)]
        hole = [-1] * (flat * v) + [s.tear(t, (2 * PI * i / v + PI / 2) % (2 * PI) - PI / 2) for t in ts[1:] for i in range(v)]
        for j in range(flat + len(ts) - 2):
            for i in range(v):
                f = (j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i)
                if min(hole[p] for p in f) <= 0:
                    F.append(f)
        return V, F, [ease(h, -.75, -.1) for h in hole]

    def wrap(s, t0, t1, q0, q1, off, gap=None, step=.080):
        """A piece of paper glued round the tube. gap keeps it away from the hole."""
        n, m = max(2, int((t1 - t0) * 6.7 / step)), max(2, int((q1 - q0) * 1.5 / step))
        T = [t0 + (t1 - t0) * j / n for j in range(n + 1)]
        Q = [q0 + (q1 - q0) * i / m for i in range(m + 1)]
        V = [s.at(t, q, off) for t in T for q in Q]
        hole = [s.tear(t, q) for t in T for q in Q] if s.burst else [-1] * len(V)
        F = []
        for j in range(n):
            for i in range(m):
                f = (j * (m + 1) + i, j * (m + 1) + i + 1, (j + 1) * (m + 1) + i + 1, (j + 1) * (m + 1) + i)
                if gap is None or max(hole[p] for p in f) < gap:
                    F.append(f)
        return V, F, [ease(h, -.8, -.25) for h in hole]

    def crimp(s, T):
        """The end folded over twice and pressed flat, with the marks of the pliers."""
        a, z = s.tab[100][0], s.tab[100][3]
        L, r = .66, s.r
        ph = r.uniform(0, 6)

        def h(u, v):
            y = v * 2 * a
            edge = min(1, (.5 - abs(u)) / .10) ** .5 if abs(u) < .5 else 0
            rib = .015 * math.sin(y * 2 * PI / .15) * max(0, min(1, (.36 - abs(u)) / .08))
            return .10 * edge + rib + .018 * math.sin(y * 3 + ph) + s.warp[0] * math.sin(y * 1.2 + s.warp[1])
        return T.sheet(L, 2 * a + .03, 12, 135, h), (s.X0 - .22, 0, z + .03)


def ribbed(T, prof, n=20, v=120):
    """A turned shape whose side is ribbed. prof holds (radius, height, how deep the ribs are)."""
    V, F = [], []
    for r, z, k in prof:
        V += [((r - k * (.5 - .5 * math.cos(n * 2 * PI * i / v)) ** 1.6) * math.cos(2 * PI * i / v), (r - k * (.5 - .5 * math.cos(n * 2 * PI * i / v)) ** 1.6) * math.sin(2 * PI * i / v), z) for i in range(v)]
    for j in range(len(prof) - 1):
        F += [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for i in range(v)]
    F += [tuple(range(v)), tuple(range((len(prof) - 1) * v, len(prof) * v))]
    return T.mesh(V, F, 'cap')


# ---- the paint -------------------------------------------------------------
def spill(T, seed, source, out, limit):
    """Paint thrown from source in the direction out: a mound, fingers, a smear with a frayed end, drops.
    Worked out as a height above each point of the table, then cut along its own edge."""
    r, step = random.Random(seed), .076
    n = int(2 * limit / step) + 1
    x, y = np.meshgrid(np.linspace(-limit, limit, n), np.linspace(-limit, limit, n))
    X, Y = x.copy(), y.copy()
    for _ in range(5):                                                         # nothing thrown has a straight edge
        k, a, p, q = r.uniform(1.2, 5.5), r.uniform(0, 6.28), r.uniform(0, 6.28), r.uniform(0, 6.28)
        w = .20 / k * np.sin(k * (x * math.cos(a) + y * math.sin(a)) + p)
        X, Y = X + w * math.cos(q), Y + w * math.sin(q)
    d = np.full_like(x, -9.0)

    def join(e, soft):
        nonlocal d
        h = np.clip(.5 + .5 * (e - d) / soft, 0, 1)
        d = d * (1 - h) + e * h + soft * h * (1 - h)

    def bar(ax, ay, bx, by, ra, rb):
        L = (bx - ax) ** 2 + (by - ay) ** 2
        t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / L, 0, 1)
        return ra + (rb - ra) * t - np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay))
    sx, sy = source
    ux, uy = math.cos(out), math.sin(out)
    join(bar(sx - ux * .3, sy - uy * .3, sx + ux * r.uniform(1.2, 1.7), sy + uy * r.uniform(1.2, 1.7), 1.25, r.uniform(1.45, 1.75)), .3)
    far = 0
    for j in range(r.randint(8, 11)):                                          # fingers, each with a heavy tip
        a = out + r.uniform(-1.25, 1.25)
        L = r.uniform(2.3, 4.7) * (.62 + .38 * math.cos(a - out))
        w = r.uniform(.13, .30)
        ex, ey = sx + L * math.cos(a), sy + L * math.sin(a)
        join(bar(sx, sy, ex, ey, .75, w), .34)
        join(r.uniform(1.1, 1.5) * w - np.hypot(X - ex, Y - ey), .16)
        for _ in range(r.randint(1, 3)):                                       # and what flew further
            f, w2 = L + r.uniform(.5, 1.9), r.uniform(.08, .21)
            b = a + r.uniform(-.10, .10)
            join(bar(sx + f * math.cos(b), sy + f * math.sin(b), sx + (f + w2 * 1.3) * math.cos(b), sy + (f + w2 * 1.3) * math.sin(b), w2 * .6, w2), .05)
    # the smear: something dragged through it, so it thins out into streaks
    a = out + r.choice((-1, 1)) * r.uniform(.75, 1.15)
    cx, cy = sx + ux * 1.1, sy + uy * 1.1
    u, v = (X - cx) * math.cos(a) + (Y - cy) * math.sin(a), -(X - cx) * math.sin(a) + (Y - cy) * math.cos(a)
    v = v + .035 * u * u * r.choice((-1, 1))
    hair = sum(q * np.sin(k * v + p) for k, q, p in ((r.uniform(5, 8), .40, r.uniform(0, 6)), (r.uniform(13, 19), .38, r.uniform(0, 6)), (r.uniform(27, 38), .30, r.uniform(0, 6))))
    wide, long = r.uniform(.85, 1.15), r.uniform(3.6, 4.6)
    smear = np.minimum(np.minimum(wide - np.abs(v) - .05 * u, u + 1.2), (long + 1.5 * hair - u) * .22)
    join(smear, .18)
    d = np.minimum(d, limit - .30 - np.maximum(np.abs(x), np.abs(y)) + .16 * np.sin(x * 2.3 + seed) + .12 * np.sin(y * 3.1))
    # how high it stands: a rounded lip, thickest at the hole, combed by the way it was thrown
    dist, ang = np.hypot(x - sx, y - sy), np.arctan2(y - sy, x - sx)
    thin = np.clip(smear * 3, 0, 1) * np.clip((u - .8) / 1.6, 0, 1)
    H = .20 + .16 * np.exp(-(dist / 2.6) ** 2)
    H = H * (1 - .62 * thin)
    lip = np.sqrt(np.clip(1 - (1 - np.clip(d / .30, 0, 1)) ** 2, 0, 1))
    comb = sum(q * np.sin(k * ang + p + .5 * dist) for k, q, p in ((r.randint(9, 13), .5, r.uniform(0, 6)), (r.randint(19, 27), .35, r.uniform(0, 6)), (r.randint(35, 47), .2, r.uniform(0, 6))))
    H = H + .040 * comb * np.clip((dist - 1.3) / 1.6, 0, 1) * (1 - thin) + .040 * hair * thin
    lump = sum(q * np.sin(k * (x * math.cos(b) + y * math.sin(b)) + p) for k, q, b, p in ((r.uniform(1.5, 2.5), .5, r.uniform(0, 6), r.uniform(0, 6)), (r.uniform(3, 4.5), .3, r.uniform(0, 6), r.uniform(0, 6))))
    H = H * (1 + .22 * lump)
    # the mound at the hole, in the folds thick paint makes as it is pushed out
    mx, my = sx - ux * .22, sy - uy * .22
    along, across = (x - mx) * ux + (y - my) * uy, -(x - mx) * uy + (y - my) * ux
    mound = np.exp(-(np.where(along > 0, along / 1.55, along / 1.2)) ** 2 - (across / 1.12) ** 2)
    fold = np.abs(np.sin(3.3 * along + 1.2 * np.sin(1.9 * across + seed) + 1.1 * lump + .5 * np.sin(4.3 * across))) ** .75
    H = H + mound * (1.16 + .24 * fold + .20 * lump) + .07 * fold * np.clip(1.6 - dist / 2.2, 0, 1) * (1 - mound)
    Z = np.maximum(.004, lip * np.maximum(.03, H))
    inside = d > 0
    V, F, name, cut = [], [], {}, {}

    def corner(j, i):
        if (j, i) not in name:
            name[j, i] = len(V)
            V.append((x[j, i], y[j, i], Z[j, i]))
        return name[j, i]

    def edge(p, q):
        k = (p, q) if p < q else (q, p)
        if k not in cut:
            t = d[p] / (d[p] - d[q])
            cut[k] = len(V)
            V.append((x[p] + (x[q] - x[p]) * t, y[p] + (y[q] - y[p]) * t, .003))
        return cut[k]
    some = inside[:-1, :-1] | inside[1:, :-1] | inside[:-1, 1:] | inside[1:, 1:]
    for j, i in zip(*np.nonzero(some)):
        c, f = ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)), []
        for m in range(4):
            p, q = c[m], c[(m + 1) % 4]
            if inside[p]:
                f.append(corner(*p))
            if inside[p] != inside[q]:
                f.append(edge(p, q))
        if len(f) > 2:
            F.append(tuple(f))
    return T.mesh(V, F, 'spill')


# ---- surfaces --------------------------------------------------------------
def soiled(T, name, col, metal=0, rough=.8, spec=.3):
    """A surface with wet paint on it wherever the soil value is high."""
    w = Wire(T, name)
    at = w.node('TexCoord', 3)
    soil = w.node('Attribute', 2, {'attribute_name': 'soil'})
    n = w.noise(at, 1.7, 5, .6)
    wet = w.ramp(w.math('ADD', soil, w.math('MULTIPLY', w.math('SUBTRACT', n, .5), 2.6)), .62, .70)
    wet = w.math('MULTIPLY', wet, w.ramp(soil, .02, .12))
    tone = w.ramp(w.noise(at, 2.2, 5, .6), .35, .65, -.10, .10)
    rnd = w.ramp(w.node('ObjectInfo', 5), 0, 1, -.05, .05)
    c = w.node('HueSaturation', i0=.5, i1=1, i2=w.math('ADD', w.math('ADD', tone, rnd), 1), i4=lin(col))
    if metal:                                                                  # fine rubbing along the tube
        m = w.node('Mapping', i0=at, i3=(.8, 9, 9))
        c = w.mix(w.ramp(w.noise(m, 1.6, 4, .6), .42, .62, 0, .22), c, lin('#8E9396'))
    b = w.node('Bump', i0=.12 if metal else .22, i1=.04, i3=w.noise(at, 9 if metal else 24, 4))
    return w.out(Base_Color=w.mix(wet, c, lin(PAINT)), Metallic=w.math('MULTIPLY', w.math('SUBTRACT', 1, wet), metal), Roughness=w.ramp(wet, 0, 1, rough, .22),
                 Specular_IOR_Level=spec, Coat_Weight=wet, Coat_Roughness=.05, Normal=b)


def setup(T):
    w = Wire(T, 'paint')
    at = w.node('TexCoord', 3)
    c = w.mix(w.ramp(w.noise(at, 1.3, 5, .6), .36, .66), lin('#1A2D74'), lin('#2A4699'))
    wet = w.out(Base_Color=c, Roughness=.24, Specular_IOR_Level=.5, Coat_Weight=1.0, Coat_Roughness=.05,
                Normal=w.node('Bump', i0=.10, i1=.04, i3=w.noise(at, 7, 3)))
    k = dict(alu=soiled(T, 'alu', ALU, .50, .36, .5), band=soiled(T, 'band', BAND, 0, .78, .25), cream=soiled(T, 'cream', CREAM, 0, .85, .2), wet=wet,
             ink=T.mat('#8C8A86', rough=.9, spec=.1, var=.1), cap=T.mat(CAP, rough=.50, spec=.35, var=.05, hue=.006, mottle=.05, mscale=2), hollow=T.mat('#4A4438', rough=.9, spec=.1, var=0))
    c = CAPR
    side = [(c - .012 * j, .07 + .125 * j, .060) for j in range(10)]
    k['lid'] = ribbed(T, [(.60, .30, 0), (.62, .02, 0), (.66, 0, 0), (c - .02, 0, 0), (c + .01, .03, 0)] + side + [(c - .135, 1.25, .03), (c - .16, 1.32, 0), (c - .23, 1.36, 0), (c - .34, 1.35, 0), (c - .37, 1.33, 0)])
    k['well'] = T.lathe([(.62, .02), (.60, .5), (.58, 1.0), (0, 1.02)], 40)
    k['plug'] = T.lathe([(.46 * math.cos(PI / 2 * i / 8) if i < 8 else 0, .30 * math.sin(PI / 2 * i / 8)) for i in range(9)], 32)
    return k


def piece(T, k, part, mat, parent):
    V, F, soil = part
    me = T.mesh(V, F, 'part')
    a = me.attributes.new('soil', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.array(soil, np.float32))
    return T.put(me, k[mat], parent=parent)


def tube(T, k, s, g, roll):
    """Metal, paper and print, in that order."""
    piece(T, k, s.wall(), 'alu', g)
    me, at = s.crimp(T)
    T.thick(T.put(me, k['alu'], at, parent=g), .16, -1)
    q0, q1 = -.45, PI + .45
    if s.burst:
        piece(T, k, s.wrap(.10, .72, q0, q1, .010, -.10), 'cream', g)          # the torn edge of the paper shows white
        piece(T, k, s.wrap(.10, .72, q0, q1, .017, -.22), 'band', g)
    else:
        piece(T, k, s.wrap(.10, .72, q0, q1, .014), 'band', g)
    for a, b in ((.128, .142), (.672, .686)):
        piece(T, k, s.wrap(a, b, q0, q1, .023, -.25), 'cream', g)
    m = PI / 2 + roll
    a, b, w = s.r.uniform(.25, .29), s.r.uniform(.51, .56), s.r.uniform(.44, .58)
    piece(T, k, s.wrap(a, b, m - w, m + w, .023, -.25), 'cream', g)
    for t, w in ((a + .045, w * .78), (a + .105, w * .58), (a + .145, w * .70), (a + .185, w * .46)):          # lines of print, never words
        h = .013 if t < a + .05 else .006
        me = T.mesh(*s.wrap(t - h, t + h, m - w, m + w, .029, -.25)[:2], 'print')
        T.put(me, k['ink'], parent=g)


def cap(T, k, g, at, rot, dirty=False):
    c = T.group(at, rot, 1, g)
    T.put(k['lid'], k['cap'], parent=c)
    T.put(k['well'], k['wet'] if dirty else k['hollow'], parent=c)
    return c


def extent(top, g):
    """How far a group reaches from the centre of its place, in x and in y."""
    bpy.context.view_layer.update()
    lo, hi, M0 = np.full(3, 9e9), np.full(3, -9e9), np.array(g.matrix_world.inverted())
    for o in top.children_recursive:
        if o.type == 'MESH':
            co = np.empty(len(o.data.vertices) * 3, np.float32)
            o.data.vertices.foreach_get('co', co)
            M = M0 @ np.array(o.matrix_world)
            co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
            lo, hi = np.minimum(lo, co.min(0)), np.maximum(hi, co.max(0))
    return lo[:2].tolist(), hi[:2].tolist()


def make(T, k, state, i, rnd, g):
    """Build one tube inside the group g, centred on it, lying on the table."""
    s, room = Tube(300 + i + 50 * (state == 'bad'), state == 'bad'), CELL / 2 - .10
    if state == 'good':
        yaw = math.radians(52 + rnd.uniform(-12, 12))
        p = T.group((.75 * math.cos(yaw), .70 * math.sin(yaw), 0), (0, 0, yaw), rnd.uniform(.98, 1.02), g)
        tube(T, k, s, p, rnd.uniform(-.45, .45))
        cap(T, k, p, (s.X1 + .52, 0, s.tab[0][3]), (0, PI / 2, 0))
        return
    yaw = math.radians(rnd.uniform(30, 74))
    ax, ay = Vector((math.cos(yaw), math.sin(yaw))), Vector((-math.sin(yaw), math.cos(yaw)))     # ay: the side the paint goes, towards the sun
    p = T.group((0, 0, 0), (0, 0, yaw), rnd.uniform(.97, 1.0), g)
    tube(T, k, s, p, rnd.uniform(-.75, -.25))
    lo, hi = extent(p, g)                                                      # as far from the sun as its place allows
    at = ax * .62 - ay * 1.35
    at.x, at.y = (min(max(v, -room - a), room - b) for v, a, b in zip(at, lo, hi))
    p.location = (at.x, at.y, 0)
    x, y, z = s.at(s.tt, s.tq)
    src = at + ax * x + ay * (y + .10)
    T.put(spill(T, 900 + 7 * i, (src.x, src.y), yaw + PI / 2 + rnd.uniform(-.30, .30), CELL / 2 - .1), k['wet'], parent=g)
    T.put(k['plug'], k['wet'], (s.X1 + 1.10, 0, s.tab[0][3]), (0, PI / 2, 0), parent=p)
    # the cap, blown off to wherever there is room
    best = None
    for _ in range(300):
        c = Vector((rnd.uniform(-room, room), rnd.uniform(-room, room))) * .80
        u, v = (c - at).dot(ax), abs((c - at).dot(ay))
        t = min(1, max(0, (s.X1 - u) / (s.X1 - s.X0)))
        free = min(v - (s.tab[int(t * 100)][0] if u < s.X1 + .3 else NECK), 1.7) if s.X0 - 1.6 < u < s.X1 + 2.1 else 1.7
        score = min(free, 1.25) * 3 + min((c - src).length, 4.5) * .5 + rnd.uniform(0, .5)
        if best is None or score > best[0]:
            best = score, c
    c = best[1]
    if i % 3 == 0:
        cap(T, k, g, (c.x, c.y, 1.36), (PI, 0, rnd.uniform(0, 6)), True)
    else:
        q = rnd.uniform(0, 6.28)
        cap(T, k, g, (c.x - .65 * math.cos(q), c.y - .65 * math.sin(q), CAPR - .02), (0, PI / 2 + .06, q), True)

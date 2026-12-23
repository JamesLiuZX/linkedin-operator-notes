# SPDX-License-Identifier: GPL-3.0-or-later
"""Wedges of hard cheese. Lying free, or sitting on a mousetrap that is set."""
import math
import random

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from table import PI, lin, wobble

ONE, MANY = 'piece of cheese', 'pieces of cheese'
CELL = 7.2                                   # centimetres from one piece to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'free', 'bad': 'on a trap'}
TABLE = 'chalk'
SAYS = 'The free cheese is only ever in one place.'
GOOD_FOR = ['an instruction hidden in an email', 'too good to be true', 'bait and scams']

R, WIDE, HIGH = 5.65, .87, 2.1               # length of a wedge, its angle, how thick it is
BOARD, LONG, WOOD = 4.8, 6.7, .62            # the trap: width, length, thickness


# ---- a flat thing with a shaped top ----------------------------------------
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def away(P, A, B):
    """Distance from each point to the nearest of the lines A to B."""
    out = []
    for q in np.array_split(P, max(1, len(P) // 1500 + 1)):
        ab, ap = B - A, q[:, None] - A
        t = np.clip((ap * ab).sum(-1) / np.maximum((ab * ab).sum(-1), 1e-12), 0, 1)
        out.append(np.sqrt(((ap - ab * t[..., None]) ** 2).sum(-1)).min(1))
    return np.concatenate(out)


def walk(loop, gap, closed=True):
    """The same path with points no further apart than gap."""
    out, n = [], len(loop)
    for i in range(n if closed else n - 1):
        a, b = np.array(loop[i][:2], float), np.array(loop[(i + 1) % n][:2], float)
        k = max(1, math.ceil(np.linalg.norm(b - a) / gap))
        out += [tuple(a + (b - a) * j / k) for j in range(k)]
    return out if closed else out + [tuple(loop[-1][:2])]


def relief(T, outer, holes, top, rows, fine=.13, lines=(), marks=None, name='relief'):
    """Cut a flat shape out of metal and press its top. outer runs anticlockwise, holes clockwise.
    top(x, y, d) is the height at each point, d its distance to the nearest edge. marks(x, y, d) gives
    the numbers the surface reads: wear, dirt, rust, raw."""
    loops = [walk(q, .075) for q in (outer, *holes)]
    pts, edges = [], []
    for q in loops:
        k = len(pts)
        edges += [(k + i, k + (i + 1) % len(q)) for i in range(len(q))]
        pts += q
    A = np.array([p for q in loops for p in q])
    B = np.array([p for q in loops for p in q[1:] + q[:1]])

    def inside(P):
        hit = np.zeros(len(P), bool)
        for a, b in zip(A, B):
            if a[1] != b[1]:
                hit ^= ((a[1] > P[:, 1]) != (b[1] > P[:, 1])) & (P[:, 0] < (b[0] - a[0]) * (P[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
        return hit
    extra = []
    for q in loops:                          # rows of points that follow the edge, so it can be rounded
        Q = np.array(q)
        t = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
        nrm = np.stack([-t[:, 1], t[:, 0]], 1) / np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
        for r in rows:
            C = Q + nrm * r
            extra.append(C[inside(C) & (away(C, A, B) > r * .94)])
    for q in lines:
        q = walk(q, .09, False)
        k = len(pts)
        edges += [(k + i, k + i + 1) for i in range(len(q) - 1)]
        pts += q
    lo, hi = A.min(0), A.max(0)
    gx, gy = np.meshgrid(np.arange(lo[0], hi[0], fine), np.arange(lo[1], hi[1], fine * .87))
    gx = gx + (np.arange(len(gx)) % 2)[:, None] * fine / 2
    C = np.stack([gx.ravel(), gy.ravel()], 1)
    extra.append(C[inside(C) & (away(C, A, B) > rows[-1] + .4 * fine)])
    pts = [Vector(p) for p in pts] + [Vector(p) for p in np.concatenate(extra)]
    v, _, f = delaunay_2d_cdt(pts, edges, [], 0, 1e-5, False)[:3]
    v, f = np.array([tuple(p) for p in v]), np.array(f)
    f = f[inside(v[f].mean(1))]
    use, f = np.unique(f, return_inverse=True)
    f, v = f.reshape(-1, 3), v[use]
    d = away(v, A, B)
    x, y = v.T
    z = top(x, y, d)
    E = {(int(a), int(b)) for t in f for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
    rim = [e for e in E if e[::-1] not in E]
    down = {a: len(v) + i for i, a in enumerate(sorted({a for e in rim for a in e}))}
    V = np.concatenate([np.stack([x, y, z], 1), [(x[a], y[a], 0) for a in down]])
    me = T.mesh(V, [tuple(map(int, t)) for t in f] + [(b, a, down[a], down[b]) for a, b in rim], name)
    me.set_sharp_from_angle(angle=math.radians(48))
    for key, val in (marks(x, y, d) if marks else {}).items():
        at = me.attributes.new(key, 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.concatenate([val, [val[a] for a in down]]).astype(np.float32))
    return me


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """Short names for shader nodes."""
    def __init__(s, T, name):
        s.m, s.nt, s.b = T._new(name)
        s.N, s.L = s.nt.nodes, s.nt.links
        s.at = s.add('TexCoord').outputs['Object']
        far = s.add('VectorMath', operation='SCALE')
        far.inputs[0].default_value = (31, 17, 53)
        s.L.new(s.add('ObjectInfo').outputs['Random'], far.inputs['Scale'])
        mv = s.add('VectorMath', operation='ADD')          # no two things share the same blotches
        s.L.new(s.at, mv.inputs[0])
        s.L.new(far.outputs[0], mv.inputs[1])
        s.own = mv.outputs[0]

    def add(s, kind, **k):
        n = s.N.new('ShaderNode' + kind)
        for a, b in k.items():
            setattr(n, a, b)
        return n

    def plug(s, sock, v):
        if hasattr(v, 'is_output'):
            s.L.new(v, sock)
        else:
            sock.default_value = v

    def noise(s, scale, detail=4, rough=.55, stretch=None, turn=0):
        n = s.add('TexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        v = s.own
        if stretch:
            mp = s.add('Mapping')
            mp.inputs['Rotation'].default_value, mp.inputs['Scale'].default_value = (0, 0, turn), stretch
            s.L.new(v, mp.inputs[0])
            v = mp.outputs[0]
        s.L.new(v, n.inputs['Vector'])
        return n.outputs[0]

    def ramp(s, x, a, b, lo=0, hi=1):
        n = s.add('MapRange', interpolation_type='SMOOTHSTEP')
        for i, v in enumerate((x, a, b, lo, hi)):
            s.plug(n.inputs[i], v)
        return n.outputs[0]

    def do(s, op, a, b, c=0):
        n = s.add('Math', operation=op)
        for i, v in enumerate((a, b, c)):
            s.plug(n.inputs[i], v)
        return n.outputs[0]

    def mix(s, f, a, b):
        n = s.add('Mix', data_type='RGBA')
        for i, v in ((0, f), (6, a), (7, b)):
            s.plug(n.inputs[i], lin(v) if isinstance(v, str) else v)
        return n.outputs[2]

    def mark(s, name):
        return s.add('Attribute', attribute_name=name).outputs[2]

    def bump(s, height):
        """height is in centimetres."""
        n = s.add('Bump')
        n.inputs['Strength'].default_value, n.inputs['Distance'].default_value = 1, 1
        s.L.new(height, n.inputs['Height'])
        s.L.new(n.outputs[0], s.b.inputs['Normal'])


# ---- what things are made of --------------------------------------------------
def cheese_skin(T):
    """Waxy yellow, drier at the edges, darker in the holes, a tan rind on the round side."""
    s = Skin(T, 'cheese #EFC452')
    blot = s.noise(.9, 5)
    c = s.mix(s.ramp(blot, .36, .68), '#EFBE46', '#E2A735')
    c = s.mix(s.ramp(s.noise(7, 4, .65), .52, .70, 0, .4), c, '#F5D27A')
    c = s.mix(s.do('MULTIPLY', s.mark('pit'), .42), c, '#D9981F')
    c = s.mix(s.do('MULTIPLY', s.mark('wear'), .45), c, '#D2952E')
    rind = s.ramp(s.do('ADD', s.mark('rind'), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(3, 5), .5), .5)), .35, .60)
    c = s.mix(rind, c, s.mix(s.ramp(s.noise(4, 5, .65), .35, .65), '#C08A46', '#8F5E2C'))
    s.plug(s.b.inputs['Base Color'], c)
    s.plug(s.b.inputs['Roughness'], s.do('SUBTRACT', s.ramp(blot, .3, .7, .50, .66), s.do('MULTIPLY', s.mark('pit'), .22)))
    s.b.inputs['Specular IOR Level'].default_value = .35
    s.b.inputs['Subsurface Weight'].default_value = .12
    s.b.inputs['Subsurface Radius'].default_value = (.30, .16, .05)
    s.b.inputs['Subsurface Scale'].default_value = 1
    knife = s.noise(1, 3, stretch=(1.1, 11, 1), turn=.5)
    h = s.do('ADD', s.do('MULTIPLY', s.noise(1.3, 3), .045), s.do('MULTIPLY', knife, .010))
    s.bump(s.do('ADD', h, s.do('MULTIPLY', s.noise(20, 4, .7), .0035)))
    return s.m


def painted(T):
    """Dull red paint on soft wood, gone at the edges and along the grain."""
    s = Skin(T, 'paint #A5402F')
    grain = s.do('ADD', s.do('MULTIPLY', s.noise(1, 5, .6, stretch=(7, .42, 1)), .62), s.do('MULTIPLY', s.noise(1, 3, .6, stretch=(26, .9, 1)), .38))
    paint = s.mix(s.ramp(grain, .40, .62), '#7D2F24', '#A54A39')
    paint = s.mix(s.ramp(s.noise(.7, 5), .45, .75, 0, .5), paint, '#6A2A20')
    wood = s.mix(s.ramp(grain, .36, .64), '#8A5F38', '#D2A872')
    q = s.do('ADD', s.do('MULTIPLY', s.mark('wear'), .62), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(1.5, 7, .68), .5), 1.15))
    gone = s.ramp(s.do('ADD', q, s.do('MULTIPLY', s.do('SUBTRACT', grain, .5), 1.0)), .37, .45)
    s.plug(s.b.inputs['Base Color'], s.mix(gone, paint, wood))
    s.plug(s.b.inputs['Roughness'], s.do('ADD', .66, s.do('MULTIPLY', gone, .24)))
    s.b.inputs['Specular IOR Level'].default_value = .25
    s.bump(s.do('SUBTRACT', s.do('MULTIPLY', grain, .055), s.do('MULTIPLY', gone, .016)))
    return s.m


def wire(T, name, face, dull, met=.8):
    s = Skin(T, f'{name} {face}')
    s.plug(s.b.inputs['Base Color'], s.mix(s.ramp(s.noise(2.6, 6, .65), .46, .68, 0, .85), face, dull))
    s.plug(s.b.inputs['Roughness'], s.ramp(s.noise(3), .3, .7, .34, .52))
    s.b.inputs['Metallic'].default_value = met
    s.bump(s.do('MULTIPLY', s.noise(9, 4), .006))
    return s.m


# ---- a wedge --------------------------------------------------------------------
class Wedge:
    """One piece, cut a little crooked, with holes that go down like bubbles."""
    def __init__(s, seed):
        r = random.Random(f'wedge {seed}')
        s.r, s.a, s.high = R * r.uniform(.96, 1.04), WIDE * r.uniform(.93, 1.07), HIGH * r.uniform(.94, 1.06)
        f, g = wobble(seed, ((1, .05), (2, .035), (5, .012))), wobble(seed + 50, ((1, .05), (2, .03), (6, .012)))
        a, n = s.a / 2, 26
        tip = r.uniform(.10, .22)
        side = [tip + (s.r - .16 - tip) * i / n for i in range(n + 1)]
        ray = lambda t, m, w: (t * math.cos(a), m * (t * math.sin(a) + w(5 * t / s.r)))             # one cut side, not quite straight
        low = [ray(t, -1, f) for t in side]
        back = []
        for i in range(31):
            q = -a + .035 + (2 * a - .07) * i / 30
            far = s.r + .02 * math.sin(9 * q + seed)
            back.append((far * math.cos(q), far * math.sin(q)))
        s.back = np.array(back)
        s.loop = low + back + [ray(t, 1, g) for t in side[::-1]]
        s.pits = []
        sizes = [r.uniform(.52, .64), r.uniform(.42, .52), r.uniform(.36, .46), r.uniform(.30, .40)] + [r.uniform(.11, .30) for _ in range(r.randint(5, 8))]
        for k, q in enumerate(sizes):
            for _ in range(300):
                t, v = s.r * math.sqrt(r.uniform(.08, .95)), r.uniform(-1, 1)
                if k in (1, 4, 6):                                     # some holes were cut through by the knife
                    v = r.choice((-1, 1)) * (1 + r.uniform(-.3, .25) * q / max(.6, t * math.sin(a)))
                x, y = t * math.cos(v * a), t * math.sin(v * a)
                if x < 1.15 + q or t > s.r - q - .3 or (k not in (1, 4, 6) and t * math.sin(a * (1 - abs(v))) < q + .16):
                    continue
                if all(math.hypot(x - u, y - w) > q + p + .12 for u, w, p, _ in s.pits):
                    s.pits.append((x, y, q, r.uniform(.52, .82)))
                    break
        s.crack = []
        for _ in range(r.randint(1, 2)):
            m, t = r.choice((-1, 1)), r.uniform(.3, .85) * s.r
            p, q = np.array((t * math.cos(m * a), t * math.sin(m * a))), m * a - m * r.uniform(1.0, 2.0)
            line = [tuple(p)]
            for _ in range(r.randint(4, 7)):
                q += r.uniform(-.6, .6)
                p = p + np.array((math.cos(q), math.sin(q))) * r.uniform(.10, .17)
                line.append(tuple(p))
            if all(np.hypot(x - u, y - w) > p_ + .06 for x, y in line for u, w, p_, _ in s.pits):
                s.crack.append(line)

    def depth(s, x, y):
        q = np.zeros(len(x))
        for u, w, p, k in s.pits:
            t = np.hypot(x - u, y - w) / p
            q = np.maximum(q, np.where(t < 1, .015 + p * k * np.sqrt(np.maximum(1 - t * t, 0)), 0))
        return q

    def mesh(s, T):
        P = np.array(s.loop)
        A, B = s.back[:-1], s.back[1:]

        def top(x, y, d):
            b, c = .07, .34
            z = s.high - b + np.sqrt(np.maximum(b * b - (b - np.minimum(d, b)) ** 2, 0))
            q = away(np.stack([x, y], 1), A, B)
            z = z - c * (1 - np.sqrt(np.maximum(1 - (1 - np.minimum(q, c) / c) ** 2, 0))) * .8
            for line in s.crack:
                L = np.array(line)
                q = away(np.stack([x, y], 1), L[:-1], L[1:])
                z = z - .22 * (1 - step(.0, .034, q))
            return np.maximum(.25, z - s.depth(x, y))

        def marks(x, y, d):
            q = away(np.stack([x, y], 1), A, B)
            return dict(wear=1 - step(.03, .22, d), pit=np.clip(s.depth(x, y) / .35, 0, 1), rind=1 - step(.10, .34, q))
        lines = [[(u + p * t * math.cos(2 * PI * i / n), w + p * t * math.sin(2 * PI * i / n)) for i in range(n + 1)]
                 for u, w, p, _ in s.pits for n in (max(18, int(p * 90)),) for t in (1.0, .985, .94, .86, .74, .58, .38)]
        for line in s.crack:
            L = np.array(line)
            t = np.gradient(L, axis=0)
            o = np.stack([-t[:, 1], t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]
            lines += [[tuple(q) for q in L + o * m * .034 * np.linspace(1, .15, len(L))[:, None]] for m in (-1, 0, 1)]
        return relief(T, s.loop, [], top, (.015, .035, .07, .13, .22, .32), fine=.19, lines=lines, marks=marks, name='wedge')


def turned(P, a):
    c, s = math.cos(a), math.sin(a)
    return P @ np.array([[c, s], [-s, c]])


def serve(T, k, wedge, g, at, turn, size=1.0):
    """Put a wedge down with the middle of what you see at the given spot."""
    P = turned(np.array(wedge.loop) * size, turn)
    c = (P.min(0) + P.max(0)) / 2
    return T.put(wedge.mesh(T), k['cheese'], (at[0] - c[0], at[1] - c[1], at[2]), (0, 0, turn), size, g)


def crumbs(T, k, g, rnd, spots, n, mat, z=0.0, size=(.04, .13)):
    for _ in range(n):
        x, y, far = rnd.choice(spots)
        q, r, s = rnd.uniform(0, 2 * PI), abs(rnd.gauss(0, far)), rnd.uniform(*size)
        p = (x + r * math.cos(q), y + r * math.sin(q))
        if max(map(abs, p)) < CELL / 2 - .1:
            T.put(rnd.choice(k['bits']), mat, (*p, z), (0, 0, rnd.uniform(0, 6.28)), (s, s, s * rnd.uniform(.7, 1.2)), g)


def setup(T):
    r = random.Random(11)
    bits = []
    for _ in range(8):
        n = r.choice((5, 6, 7))
        lo = [(r.uniform(.7, 1.1) * math.cos(2 * PI * j / n), r.uniform(.7, 1.1) * math.sin(2 * PI * j / n), 0) for j in range(n)]
        hi = [(x * r.uniform(.5, .85), y * r.uniform(.5, .85), r.uniform(.7, 1.3)) for x, y, _ in lo]
        F = [tuple(range(n)), tuple(range(n, 2 * n))] + [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
        bits.append(T.mesh(lo + hi, F, 'bit', smooth=False))

    def coil(x0, x1, r=.34, turns=8.5):                                # the spring, wound round its rod
        m = int(turns * 18)
        at = [(i / m, 2 * PI * turns * i / m) for i in range(m + 1)]
        return T.tube([(x0 + (x1 - x0) * q, r * math.cos(t), r * math.sin(t)) for q, t in at], .078, 8)
    return dict(cheese=cheese_skin(T), paint=painted(T), steel=wire(T, 'steel', '#C9CAC7', '#6B5A48'), brass=wire(T, 'brass', '#F0D084', '#9A7236', .55),
                bits=bits, crumb=T.mat('#E9BC50', rough=.7, spec=.2, var=.08, hue=.006), chip=T.mat('#C39560', rough=.9, var=.12, hue=.01),
                good=[Wedge(i) for i in range(10)], bait=[Wedge(20 + i) for i in range(9)],
                coils=[coil(-1.78, -.42), coil(.42, 1.78)], rod=T.tube([(-2.12, 0, 0), (2.12, 0, 0)], .075, 10))


def bend(pts, r=.28, n=6):
    """Wire that goes through these points and turns round each corner."""
    P = [np.array(p, float) for p in pts]
    out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, w = a - b, c - b
        k = min(r, np.linalg.norm(u) * .45, np.linalg.norm(w) * .45)
        u, w = b + u / np.linalg.norm(u) * k, b + w / np.linalg.norm(w) * k
        out += [(1 - t) ** 2 * u + 2 * t * (1 - t) * b + t * t * w for t in (i / n for i in range(n + 1))]
    return [tuple(p) for p in out + [P[-1]]]


def trap(T, k, g, rnd, seed):
    """A snap trap, set: the bar is pulled back and one thin rod holds it."""
    w, l = BOARD / 2 * rnd.uniform(.98, 1.02), LONG / 2 * rnd.uniform(.985, 1.01)
    f = wobble(seed, ((3, .012), (7, .010), (13, .006)))
    loop = []
    for sx, sy, q in ((1, -1, -PI / 2), (1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI)):       # corners, a little knocked
        r = rnd.uniform(.08, .24)
        loop += [(sx * (w - r) + r * math.cos(q + PI / 2 * i / 5), sy * (l - r) + r * math.sin(q + PI / 2 * i / 5)) for i in range(6)]
    loop = [(x + f(math.atan2(y, x)), y + f(math.atan2(y, x) + 2)) for x, y in walk(loop, .3)]
    nicks = [(rnd.choice((-1, 1)) * w, rnd.uniform(-l, l), rnd.uniform(.15, .4)) for _ in range(4)]

    def top(x, y, d):
        b = .07
        z = WOOD - b + np.sqrt(np.maximum(b * b - (b - np.minimum(d, b)) ** 2, 0))
        for u, v, q in nicks:
            z = z - .14 * np.clip(1 - np.hypot(x - u, (y - v) * .6) / q, 0, 1)
        return z

    def marks(x, y, d):
        m = 1 - step(.02, .38, d)
        for u, v, q in nicks:
            m = np.maximum(m, 1.3 * np.clip(1.2 - np.hypot(x - u, (y - v) * .6) / q, 0, 1))
        return dict(wear=np.clip(m, 0, 1.2))
    T.put(relief(T, loop, [], top, (.015, .04, .07, .14, .24, .36), fine=.30, marks=marks, name='board'), k['paint'], parent=g)
    y0, z0 = .82, WOOD + .42                                            # the rod the spring turns on
    for c in k['coils']:
        T.put(c, k['steel'], (0, y0, z0), (rnd.uniform(0, 6.28), 0, 0), parent=g)
    T.put(k['rod'], k['steel'], (0, y0, z0), parent=g)
    far, half = rnd.uniform(2.86, 2.98), rnd.uniform(1.93, 2.02)
    T.put(T.tube(bend([(-half, y0, z0), (-half, far, WOOD + .15), (half, far, WOOD + .15), (half, y0, z0)], .34, 7), .105, 12), k['steel'], parent=g)
    for m in (-1, 1):                                                   # spring ends hooked over the bar, staples over the rod
        T.put(T.tube(bend([(m * 1.78, y0 + .3, z0 + .16), (m * 1.72, y0 + .95, WOOD + .52), (m * (half + .10), y0 + 1.05, WOOD + .46)], .2), .07, 8), k['steel'], parent=g)
        T.put(T.tube(bend([(m * 2.12, y0 - .16, WOOD - .05), (m * 2.12, y0 - .12, z0 + .12), (m * 2.12, y0 + .12, z0 + .12), (m * 2.12, y0 + .16, WOOD - .05)], .1), .05, 8), k['steel'], parent=g)
    x = rnd.uniform(-.12, .12)                                            # the thin rod, from its eye over the bar to the catch
    T.put(T.tube(bend([(x + .16, far + .20, WOOD + .05), (x - .10, far + .26, WOOD + .16), (x, far + .02, WOOD + .36), (x * .5, y0, z0 + .24), (0, -.02, WOOD + .30)], .16), .062, 8), k['steel'], parent=g)
    T.put(T.tube(bend([(x - .20, far + .20, WOOD - .04), (x - .14, far + .20, WOOD + .14), (x + .22, far + .20, WOOD + .14), (x + .28, far + .20, WOOD - .04)], .08), .05, 8), k['steel'], parent=g)
    catch = T.box(1.5, .56, .05, .015)                                   # the brass catch, with a lip the rod sits under
    T.put(catch, k['brass'], (0, .02, WOOD + .10), (rnd.uniform(-.04, .04), 0, rnd.uniform(-.05, .05)), parent=g)
    T.put(T.box(.52, .05, .30, .015), k['brass'], (0, .16, WOOD + .12), (-.35, 0, 0), parent=g)
    for m in (-1, 1):
        T.put(k['bits'][0], k['steel'], (m * .58, .02, WOOD + .14), scale=(.09, .09, .05), parent=g)


def make(T, k, state, i, rnd, g):
    """Build one piece inside the group g, centred on it, standing on the table."""
    if state == 'good':
        wedge, turn = k['good'][i % 10], 2 * PI * ((i * 3) % 10) / 10 + rnd.uniform(-.25, .25)
        serve(T, k, wedge, g, (0, 0, 0), turn)
        spots = [(rnd.uniform(-2.4, 2.4), rnd.uniform(-2.4, 2.4), .5) for _ in range(2)]
        crumbs(T, k, g, rnd, spots, rnd.randint(4, 9), k['crumb'])
        return
    e = T.group((0, 0, 0), (0, 0, PI / 2 * ((i * 3) % 4) + rnd.uniform(-.045, .045)), 1, g)
    trap(T, k, e, rnd, 70 + i)
    turn = rnd.choice((0, PI)) + rnd.uniform(-.45, .45)
    serve(T, k, k['bait'][i % 9], e, (rnd.uniform(-.15, .15), -1.86, WOOD + .13), turn, rnd.uniform(.64, .69))
    crumbs(T, k, e, rnd, [(rnd.uniform(-1.5, 1.5), -1.2, .8)], 9, k['crumb'], WOOD, (.04, .10))

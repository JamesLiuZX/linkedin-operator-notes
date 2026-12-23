# SPDX-License-Identifier: GPL-3.0-or-later
"""Padlocks, lying on their backs. Shut, or cut open with bolt cutters."""
import math
import random

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from table import PI, lin, wobble

ONE, MANY = 'padlock', 'padlocks'
CELL = 7.2                                   # centimetres from one lock to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'locked', 'bad': 'cut'}
TABLE = 'denim'
SAYS = 'A lock is a promise. Somebody brought bolt cutters.'
GOOD_FOR = ['security', 'permissions', 'safe or unsafe code']

W, H, DEEP = 2.15, 1.95, 1.7                 # half the width, half the height, and how thick the body is
METAL = {'brass': ('#EFC86E', '#95702F', '#FFF1C4', '#FFE6A2'),        # face, grime, worn edge, fresh cut
         'steel': ('#C6C7C4', '#63645F', '#F6F5F0', '#FBFAF4'),
         'bronze': ('#A9733F', '#4F331F', '#EDBB86', '#FFCB94')}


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


def metal(T, name, bare=None):
    """Handled metal: dull face, dark in the hollows, bright where hands have rubbed it.
    bare is the angle the tool slipped at. Along it the brass skin is scraped off, down to dark iron."""
    face, grime, worn, raw = METAL[name]
    s = Skin(T, f'{name} {face}')
    blot = s.noise(.8, 6, .6)
    dark = s.do('MAXIMUM', s.do('MULTIPLY', s.mark('dirt'), .8), s.ramp(blot, .44, .74, 0, .55))
    c = s.mix(dark, face, grime)
    rub = s.do('MULTIPLY', s.mark('wear'), s.ramp(s.noise(1.6), .25, .75, .1, .8))
    lines = 0
    for wide, turn, few in ((62, .9, .61), (70, -.65, .62), (58, 1.9, .62), (66, 2.65, .625), (74, .3, .63)):   # short scratches, every way
        lines = s.do('MAXIMUM', lines, s.ramp(s.noise(1, 1, stretch=(3.2, wide, 1), turn=turn), few, few + .06))
    c = s.mix(s.do('MAXIMUM', rub, s.do('MULTIPLY', lines, .30)), c, worn)
    rough = s.ramp(blot, .3, .7, .36, .50)
    h = s.do('ADD', s.do('MULTIPLY', s.noise(.6, 2), .11), s.do('MULTIPLY', s.noise(24, 3), .0008))
    if bare is not None:
        streak = s.do('ADD', s.do('MULTIPLY', s.noise(1, 6, .7, stretch=(1.5, 13, 1), turn=bare), .55), s.do('MULTIPLY', s.noise(2.4, 7, .7), .45))
        gone = s.ramp(s.do('ADD', s.mark('bare'), s.do('MULTIPLY', s.do('SUBTRACT', streak, .5), 1.9)), .42, .50)
        iron = s.mix(s.ramp(s.noise(1, 4, .7, stretch=(1.6, 46, 1), turn=bare), .40, .62), '#3D3E3F', '#8C8D8B')
        iron = s.mix(s.ramp(s.noise(2.2, 6, .7), .50, .70, 0, .8), iron, '#33271F')
        c = s.mix(gone, c, iron)
        rough = s.do('MAXIMUM', rough, s.do('MULTIPLY', gone, .58))
        h = s.do('SUBTRACT', h, s.do('MULTIPLY', gone, s.do('ADD', .02, s.do('MULTIPLY', streak, .03))))
    new = s.mark('raw')
    c = s.mix(new, c, s.mix(s.ramp(s.noise(9, 3), .42, .66, 0, .7), raw, face))
    rough, met = s.do('SUBTRACT', rough, s.do('MULTIPLY', new, .06)), .84
    if bare is not None:
        black = s.ramp(s.do('ADD', s.mark('soot'), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(2.1, 8, .72), .5), 1.5)), .42, .70, 0, .93)
        c = s.mix(s.do('MULTIPLY', black, s.do('SUBTRACT', 1, s.do('MULTIPLY', new, .55))), c, '#1D1A18')
        rough = s.do('MAXIMUM', rough, s.do('MULTIPLY', black, .9))
        met = s.do('MULTIPLY', met, s.do('SUBTRACT', 1, black))
    s.plug(s.b.inputs['Base Color'], c)
    s.plug(s.b.inputs['Metallic'], met)
    s.plug(s.b.inputs['Roughness'], rough)
    s.bump(h)
    return s.m


def graphite(T):
    """The black powder a lock is packed with, and the filings, once they are on the table."""
    s = Skin(T, 'graphite #2A2827')
    c = s.mix(s.ramp(s.noise(5, 5), .35, .65), '#1E1C1B', '#45413D')
    s.plug(s.b.inputs['Base Color'], s.mix(s.ramp(s.noise(30, 2), .66, .72, 0, .8), c, '#C9C6BC'))
    s.b.inputs['Roughness'].default_value = .8
    s.b.inputs['Specular IOR Level'].default_value = .15
    q = s.do('ADD', s.mark('near'), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(1.7, 6, .62), .5), 1.2))
    q = s.do('ADD', q, s.do('MULTIPLY', s.do('SUBTRACT', s.noise(22, 3, .7), .5), 1.2))
    s.plug(s.b.inputs['Alpha'], s.ramp(q, .40, .82, 0, .94))
    return s.m


# ---- parts of a lock ----------------------------------------------------------
class Lock:
    """The shape of one lock. No two are the same."""
    def __init__(s, seed):
        r = s.r = random.Random(f'lock {seed}')
        k = r.uniform(.965, 1.03)
        s.w, s.h = W * k * r.uniform(.97, 1.03), H * k * r.uniform(.96, 1.04)
        s.p, s.taper = r.choice((2.7, 3.1, 3.8, 5.0, 6.5)), r.choice((-.05, 0, 0, .04, .07))
        s.leg = r.uniform(1.08, 1.24)                                  # half the gap between the legs
        s.bar = r.uniform(.33, .39)
        s.rise = r.uniform(.45, .85)                                   # how far the legs stand out before the bend
        s.square = r.choice((2, 2, 2.4, 2.8))                            # a round bend, or a squarer one
        s.plate = ('disc', 'shield', 'oval')[seed % 3]
        s.line = r.uniform(.46, .56)
        s.top = s.h * (1 - (s.leg / s.w) ** s.p) ** (1 / s.p)          # where a leg enters the body

    def outline(s, n=150):
        out = []
        for i in range(n):
            c, q = math.cos(2 * PI * i / n), math.sin(2 * PI * i / n)
            y = s.h * math.copysign(abs(q) ** (2 / s.p), q)
            out.append((s.w * math.copysign(abs(c) ** (2 / s.p), c) * (1 + s.taper * y / s.h), y))
        return out

    def rows(s):
        return .015, .05, .10, .17, .26, .36, s.line, s.line + .03, s.line + .07, s.line + .10, s.line + .2

    def face(s, x, y, d):
        b = .40
        z = DEEP - .42 + .42 * np.sqrt(np.maximum(1 - (1 - np.minimum(d, b) / b) ** 2, 0))            # a round shoulder
        return z + s.swell(x, y) - .05 * s.groove(d)

    def swell(s, x, y):
        """The front is a shallow pillow, so the low sun shades it from one side to the other."""
        return .16 - .20 * ((x / s.w) ** 2 + (y / s.h) ** 2)

    def soot(s, x, y, hole):
        """Where the black powder came out: round the hole, down the front, and at the leg that was cut."""
        (hx, hy), hr = hole
        a = 1.32 - np.hypot(x - hx, (y - hy) * (.75 + .25 * np.sign(y - hy))) / (hr * 1.9)
        b = 1.05 - np.hypot(x + s.leg, (y - s.top) * 1.2) / 1.35
        return np.clip(np.maximum(a, b), 0, 1.1)

    def groove(s, d):
        return step(s.line, s.line + .03, d) * (1 - step(s.line + .07, s.line + .10, d))

    def path(s, gap=.05):
        """The middle of the shackle, from the right leg round to the left one."""
        a, y0 = s.leg, s.top + s.rise
        out = [(a, y) for y in np.arange(s.top - .3, y0, gap)]
        n = int(PI * a / gap)
        for i in range(n + 1):
            t = PI * i / n
            c, q = math.cos(t), math.sin(t)
            out.append((a * math.copysign(abs(c) ** (2 / s.square), c), y0 + a * abs(q) ** (2 / s.square)))
        return np.array(out + [(-a, y) for y in np.arange(y0 - gap, s.top - .3, -gap)])


def bar(T, path, r, cut=(False, False), jaw=0.0, bite=.62, v=24):
    """A round steel bar. Where bolt cutters went through, two slanted faces of new metal meet in a ridge."""
    P = np.array([(x, y, 0) for x, y in path], float)
    n = len(P)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    V, raw, F = [], [], []
    for i in range(n):
        t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        side, up = np.array((t[1], -t[0], 0)), np.array((0, 0, 1.))
        q = min(run[i] if cut[0] else 99, run[-1] - run[i] if cut[1] else 99) / bite
        lim, wide = r * min(1, .13 + .87 * q), 1 + .16 * max(0, 1 - q)
        J, K = up * math.cos(jaw) + side * math.sin(jaw), side * math.cos(jaw) - up * math.sin(jaw)
        for j in range(v):
            a = 2 * PI * j / v
            c, k = r * math.sin(a), r * math.cos(a)
            V.append(P[i] + J * max(-lim, min(lim, c)) + K * k * wide)
            raw.append(1.0 if q < 1 and abs(c) > lim * .985 else 0.0)
    for i in range(n - 1):
        F += [(i * v + j, i * v + (j + 1) % v, (i + 1) * v + (j + 1) % v, (i + 1) * v + j) for j in range(v)]
    F += [tuple(range(v))[::-1], tuple(range((n - 1) * v, n * v))]
    me = T.mesh(V, F, 'bar')
    me.set_sharp_from_angle(angle=math.radians(32))
    me.attributes.new('raw', 'FLOAT', 'POINT').data.foreach_set('value', np.array(raw, np.float32))
    return me


def plate(T, kind, seed):
    """The keyhole plate, with a real hole in it."""
    r = random.Random(f'plate {seed}')
    if kind == 'disc':
        q = r.uniform(.90, 1.0)
        out = [(q * math.cos(2 * PI * i / 72), q * math.sin(2 * PI * i / 72)) for i in range(72)]
    elif kind == 'oval':
        a, b = r.uniform(.74, .82), r.uniform(1.04, 1.14)
        out = [(a * math.cos(2 * PI * i / 72), b * math.sin(2 * PI * i / 72)) for i in range(72)]
    else:
        half = [(0, -1.15), (.34, -.98), (.66, -.66), (.84, -.22), (.88, .22), (.86, .62), (.74, .72), (.62, .86), (.40, .84), (.18, .90)]
        out = half + [(0, .98)] + [(-x, y) for x, y in half[:0:-1]]
    hole = [(.215 * math.cos(t), .20 + .215 * math.sin(t)) for t in (math.radians(300 - 300 * i / 22 - 60) for i in range(23))]
    hole = [(x, y) for x, y in hole] + [(-.105, -.02), (-.165, -.46), (.165, -.46), (.105, -.02)]
    c = np.mean(hole, 0)
    hole.sort(key=lambda p: -math.atan2(p[1] - c[1], p[0] - c[0]))      # clockwise, because it is a hole

    def top(x, y, d):
        b = .045
        return .13 - b + np.sqrt(np.maximum(b * b - (b - np.minimum(d, b)) ** 2, 0)) - .03 * step(.13, .15, d) * (1 - step(.18, .20, d))
    return relief(T, out, [hole], top, (.012, .03, .045, .09, .13, .15, .18, .20), fine=.14,
                  marks=lambda x, y, d: dict(wear=1 - step(.01, .07, d), dirt=.7 * step(.13, .15, d) * (1 - step(.18, .20, d))), name='plate')


def body(T, s, hurt=None):
    """The brass body. hurt holds the gouges, scrapes and dents of a lock that was attacked."""
    if not hurt:
        def marks(x, y, d):
            return dict(wear=1 - step(.05, .34, d), dirt=np.maximum(s.groove(d), .5 * (1 - step(0, .03, d))))
        return relief(T, s.outline(), [], s.face, s.rows(), fine=.17, marks=marks, name='body')
    cuts, scrapes, dents, hole = hurt

    def near(x, y, a, b):
        return away(np.stack([x, y], 1), np.array([a], float), np.array([b], float))

    def top(x, y, d):
        z = s.face(x, y, d)
        for (cx, cy), r, deep in dents:
            q = np.hypot(x - cx, y - cy) / r
            z = z - deep * np.clip(1 - q * q, 0, 1) ** 1.5
        for a, b, w in cuts:
            q = near(x, y, a, b) / w
            z = z - .075 * np.clip(1 - q * q, 0, 1) + .022 * np.exp(-((q - 1.35) / .3) ** 2)
        (hx, hy), hr = hole
        q = np.hypot(x - hx, y - hy)
        return z - .60 * (1 - step(hr - .10, hr, q)) - .02 * (1 - step(hr, hr + .1, q))

    def marks(x, y, d):
        raw = np.zeros(len(x))
        for a, b, w in cuts:
            raw = np.maximum(raw, 1 - step(.62 * w, .95 * w, near(x, y, a, b)))
        bare = np.zeros(len(x))
        for (cx, cy), a, long, wide in scrapes:
            u, v = (x - cx) * math.cos(a) + (y - cy) * math.sin(a), -(x - cx) * math.sin(a) + (y - cy) * math.cos(a)
            bare = np.maximum(bare, 1.15 - (u / long) ** 2 - (v / wide) ** 2)
        for (cx, cy), r, _ in dents:                                      # a hammer takes the skin off too
            bare = np.maximum(bare, 1.0 - (np.hypot(x - cx, y - cy) / r) ** 2 * .8)
        (hx, hy), hr = hole
        q = np.hypot(x - hx, y - hy)
        ring = step(hr - .08, hr - .02, q) * (1 - step(hr + .02, hr + .10, q))
        return dict(wear=1 - step(.05, .34, d), dirt=np.maximum(s.groove(d), 1.2 * (1 - step(hr - .12, hr, q))),
                    raw=np.maximum(raw * (q > hr), ring), bare=np.clip(bare, 0, 1.1) * (q > hr - .1), soot=s.soot(x, y, hole))
    lines = []
    for a, b, w in cuts:
        a, b = np.array(a), np.array(b)
        t = (b - a) / np.linalg.norm(b - a)
        o = np.array((-t[1], t[0]))
        lines += [[tuple(a + o * k * w), tuple(b + o * k * w)] for k in (-1, -.5, 0, .5, 1)]
    (hx, hy), hr = hole
    lines += [[(hx + q * math.cos(2 * PI * i / 40), hy + q * math.sin(2 * PI * i / 40)) for i in range(41)] for q in (hr - .10, hr - .05, hr, hr + .06)]
    return relief(T, s.outline(), [], top, s.rows(), fine=.12, lines=lines, marks=marks, name='body')


def spill(T, at, r, seed):
    """A ragged patch of powder that never leaves the lock's own place."""
    f, v, n, room = wobble(seed, ((2, .16), (3, .12), (5, .08))), 64, 14, CELL / 2 - .08
    V, near = [(at[0], at[1], .006)], [1.22]
    for j in range(1, n + 1):
        for i in range(v):
            t = 2 * PI * i / v
            c, q = math.cos(t), math.sin(t)
            far = min(r * (1 + f(t)), (room - at[0] * math.copysign(1, c)) / max(abs(c), 1e-6), (room - at[1] * math.copysign(1, q)) / max(abs(q), 1e-6))
            V.append((at[0] + far * c * j / n, at[1] + far * q * j / n, .006))
            near.append(1.22 * (1 - (j / n) ** 1.8))
    F = [(0, 1 + i, 1 + (i + 1) % v) for i in range(v)]
    F += [(1 + j * v + i, 1 + (j + 1) * v + i, 1 + (j + 1) * v + (i + 1) % v, 1 + j * v + (i + 1) % v) for j in range(n - 1) for i in range(v)]
    me = T.mesh(V, F, 'stain')
    me.attributes.new('near', 'FLOAT', 'POINT').data.foreach_set('value', near)
    return me


def turned(P, a):
    c, s = math.cos(a), math.sin(a)
    return P @ np.array([[c, s], [-s, c]])


def dome(r, h, n=7):
    return [(r * math.cos(PI / 2 * i / n), h * math.sin(PI / 2 * i / n)) for i in range(n)] + [(0, h)]


def setup(T):
    r = random.Random(5)
    slivers = []
    for i in range(8):
        n, bend = 5, r.uniform(-.5, .5)
        V = [(j / n - .5, bend * (j / n - .5) ** 2 + m * .10 * math.sin(PI * (j + .6) / (n + 1)), .16 * r.random()) for j in range(n + 1) for m in (-1, 1)]
        slivers.append(T.mesh(V, [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(n)], 'sliver', smooth=False))
    m = 9 * 14                                                             # a spring that jumped out
    spring = T.tube([(1.35 * i / m, .13 * math.cos(2 * PI * i / 14), .16 + .42 * math.sin(PI * .8 * i / m) + .13 * math.sin(2 * PI * i / 14)) for i in range(m + 1)], .032, 6)
    return dict(spring=spring, plug=T.lathe([(.36, 0), (.36, .20), (.33, .23), (0, .23)], 32, 'plug'), slot=T.box(.075, .46, .02, .005),
                pin=T.lathe([(0, 0), (.055, .015), (.06, .05), (.06, .27), (.05, .31), (0, .32)], 12, 'pin'), graphite=graphite(T),
                metal={m: metal(T, m) for m in METAL}, hurt=[metal(T, 'brass', .62), metal(T, 'brass', -.55), metal(T, 'brass', .25)],
                dark=T.mat('#17120F', rough=.9, spec=.05, var=0), rivet=T.lathe(dome(.17, .12), 28, 'rivet'),
                collar=T.lathe([(.98, 0), (1.32, 0), (1.32, .16), (1.24, .24), (.98, .24)], 36, 'collar'),
                void=T.lathe([(.5, 0), (0, .0)], 24, 'void'), dash=T.box(.05, .15, .02, .008), slivers=slivers,
                chip=[T.mat(c, rough=.4, spec=.5, metal=.7, var=.08) for c in ('#F4F3EC', '#F6DC98')])


def fittings(T, k, s, g, r, skin, trim, hurt=None):
    """Rivets, collars, plate and maker's marks."""
    at = 2 ** (-1 / s.p)
    x, y = s.w * at - .47, s.h * at - .47
    for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        if hurt and i == hurt % 4:
            T.put(k['void'], k['dark'], (a * x, b * y, DEEP + s.swell(x, y) + .02), scale=.34, parent=g)
        else:
            T.put(k['rivet'], trim, (a * x, b * y, DEEP + s.swell(x, y) - .015), scale=r.uniform(.92, 1.08), parent=g)
    for m in (-1, 1):
        T.put(k['collar'], skin, (m * s.leg * (1 + s.taper * .8), s.top - .05, DEEP / 2), (-PI / 2, 0, 0), s.bar * 1.02, g)
    n = r.randint(5, 8)
    for i in range(n):
        if r.random() < .85:
            at = ((i - (n - 1) / 2) * .17, -s.h + s.line + .30)
            T.put(k['dash'], skin, (*at, DEEP + s.swell(*at) - .006), (0, 0, r.choice((0, 0, .4, -.4))), (1, r.uniform(.55, 1), 1), g)


def make(T, k, state, i, rnd, g):
    """Build one lock inside the group g, centred on it, lying on its back."""
    s = Lock(i if state == 'good' else 30 + i)
    r, zc = s.r, DEEP / 2
    path = s.path()
    lean = rnd.uniform(-.13, .13)
    if state == 'good':
        e = T.group((0, 0, 0), (0, 0, lean), 1, g)
        e = T.group((0, -(path[:, 1].max() + s.bar - s.h) / 2, 0), parent=e)
        skin, trim = k['metal']['brass'], k['metal'][('steel', 'steel', 'bronze', 'steel', 'brass')[i % 5]]
        T.put(body(T, s), skin, parent=e)
        fittings(T, k, s, e, r, skin, trim)
        T.put(bar(T, path, s.bar), k['metal']['steel'], (0, 0, zc), parent=e)
        T.put(plate(T, s.plate, i), trim, (0, -.08, DEEP + .095), parent=e)
        T.put(k['void'], k['dark'], (0, -.10, DEEP + .17), scale=(.62, .86, 1), parent=e)
        return
    # The attack: gouges and scrapes, the plate prised round, then the shackle cut twice and swung open.
    way = (.62, -.55, .25)[i % 3]
    cuts = []
    for _ in range(r.randint(4, 6)):
        a, l = way + r.gauss(0, .22), r.uniform(.6, 1.5)
        c = np.array((r.uniform(-1.3, 1.3), r.uniform(-1.3, 1.3)))
        d = np.array((math.cos(a), math.sin(a))) * l
        cuts.append((tuple(c - d), tuple(c + d), r.uniform(.05, .10)))
    scrapes = [((r.uniform(-.9, .9), r.uniform(-1.0, 1.0)), way, r.uniform(1.8, 2.7), r.uniform(.85, 1.2)) for _ in range(5)]
    dents = [((r.choice((-1, 1)) * r.uniform(1.4, 1.9), r.uniform(-1.5, 1.5)), r.uniform(.4, .7), r.uniform(.12, .22)) for _ in range(3)]
    hole = ((0, -.08), r.uniform(.72, .82))
    yt, reach = s.top, np.abs(path[:, 1] - (s.top + r.uniform(.42, .62)))
    left = path[:, 0] < 0
    one = int(np.argmin(np.where(left, reach, 99)))                      # the lower cut, in the left leg
    two = int(one - r.uniform(1.0, 1.55) / .05)                           # the upper cut, in the bend
    swing = math.radians(r.uniform(128, 158))
    out = s.leg + 2 * s.leg * -math.cos(swing) + s.bar
    e = T.group((0, 0, 0), (0, 0, lean), 1, g)
    e = T.group((-(out - s.w) / 2, -(path[:, 1].max() + s.bar - s.h) / 2, 0), parent=e)
    skin, trim, steel = k['hurt'][i % 3], k['metal'][('steel', 'bronze', 'steel')[i % 3]], k['metal']['steel']
    T.put(body(T, s, (cuts, scrapes, dents, hole)), skin, parent=e)
    fittings(T, k, s, e, r, skin, trim, hurt=i + 1)
    jaw = r.uniform(-.35, .35)
    T.put(bar(T, path[one:], s.bar, (True, False), jaw), steel, (0, 0, zc), parent=e)
    T.put(bar(T, path[:two] - (s.leg, 0), s.bar, (False, True), jaw), steel, (s.leg, 0, zc), (0, swing, 0), parent=e)
    bit = path[two:one + 1]
    mid = bit.mean(0)
    spot = (r.uniform(-1.75, -1.3), yt + r.uniform(1.6, 1.9))
    T.put(bar(T, bit - mid, s.bar, (True, True), r.uniform(-.3, .3), bite=.45), steel, (spot[0], spot[1], s.bar + .01), (r.uniform(-.05, .05), 0, r.uniform(0, 2 * PI)), parent=e)
    turn = r.choice((-1, 1)) * r.uniform(1.0, 1.75)                         # the plate hangs from one rivet
    p = T.group((r.uniform(-.1, .1), .66, DEEP + .14), (-r.uniform(.08, .17), r.uniform(-.08, .08), turn), 1, e)
    T.put(plate(T, s.plate, 30 + i), trim, (0, -.75, 0), parent=p)
    T.put(k['rivet'], trim, (0, 0, .11), scale=.7, parent=p)
    T.put(k['plug'], k['metal']['bronze'], (r.uniform(-.2, .2), -.08 + r.uniform(-.2, .1), DEEP - .46), (r.uniform(-.15, .15), r.uniform(-.15, .15), 0), parent=e)
    T.put(k['slot'], k['dark'], (r.uniform(-.1, .1), -.12, DEEP - .22), (0, 0, r.uniform(-.8, .8)), parent=e)
    if i % 3 != 1:
        T.put(k['spring'], steel, (0, -.25, DEEP - .20), (0, -.12, r.uniform(3.4, 6.0)), r.uniform(.9, 1.1), e)
    for n in range(r.randint(2, 4)):
        T.put(k['pin'], k['metal'][('brass', 'steel')[n % 2]], (r.uniform(-1.9, .4), s.h + r.uniform(.45, 1.9), .06), (PI / 2, 0, r.uniform(0, 6.28)), parent=e)
    q = turned(np.array([[-.70, yt + 1.12]]) + (-(out - s.w) / 2, -(path[:, 1].max() + s.bar - s.h) / 2), lean)[0]
    o = T.put(spill(T, q, r.uniform(1.98, 2.3), 80 + i), k['graphite'], parent=g)
    o.visible_shadow = False
    for n in range(16):                                                    # slivers of steel and brass
        q, far = r.uniform(0, 2 * PI), abs(r.gauss(0, .55)) + .35
        c = spot if n % 2 else (-s.leg, yt + .9)
        l = r.uniform(.07, .20)
        T.put(r.choice(k['slivers']), k['chip'][n % 3 == 0], (c[0] + far * math.cos(q), max(s.h + .15, c[1] + far * math.sin(q) * .7), .02), (r.uniform(-.2, .2), 0, r.uniform(0, 6.28)), (l, l, l), e)

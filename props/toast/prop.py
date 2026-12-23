# SPDX-License-Identifier: GPL-3.0-or-later
"""Slices of a tin loaf: golden, scorched down one side, or burnt black.

One number runs the colour: how far the bread has cooked, 0 for raw crumb, .4 golden, .8 dark, 1 char.
"""
import math
import random

import bpy
import numpy as np

from table import PI, lin

ONE, MANY = 'slice of toast', 'slices of toast'
CELL = 12.6                                  # centimetres from one slice to the next
STATES = {'good': 9, 'mixed': 7, 'bad': 9}
WORDS = {'good': 'golden', 'mixed': 'scorched', 'bad': 'burnt'}
TABLE = 'denim'
SAYS = 'Left alone too long.'
GOOD_FOR = ['a job left running with nobody watching', 'overdone', 'a result with a half-ruined middle']

STEP = .085                                  # the crumb is a grid this fine, so the holes are real holes
TURNS = (0, 0, 0, 90, 0, 0, 180, 0, -90)     # most slices stand the way you would draw them


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """A surface made of noise and of numbers painted on the mesh (the 'k' colours)."""
    def __init__(s, T, rough=.8, spec=.2):
        s.m, s.nt, s.b = T._new('skin')
        s.b.inputs['Roughness'].default_value, s.b.inputs['Specular IOR Level'].default_value = rough, spec
        k = s.nd('SeparateColor', c=[s.nd('Attribute', attribute_name='k')])
        s.k = [k.node.outputs[i] for i in range(3)]
        s.luck = s.nd('ObjectInfo', out='Random')
        s.at = s.nd('TexCoord', out='Object')
        s.here = s.nd('VectorMath', operation='ADD', c=[s.at, s.nd('CombineXYZ', c=[s.math('MULTIPLY', s.luck, q) for q in (37, 11, 23)])])

    def nd(s, kind, out=0, c=(), **props):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for i, v in (c.items() if isinstance(c, dict) else enumerate(c)):
            if isinstance(v, bpy.types.NodeSocket):
                s.nt.links.new(v, n.inputs[i])
            elif v is not None:
                n.inputs[i].default_value = v
        return n.outputs[out]

    def math(s, op, a, b=None):
        return s.nd('Math', operation=op, c=[a, b])

    def noise(s, scale, detail=4):
        return s.nd('TexNoise', c={'Vector': s.here, 'Scale': scale, 'Detail': detail})

    def more(s, a, n, amount):
        """a, pushed up and down by the noise n."""
        return s.math('ADD', a, s.math('MULTIPLY', s.math('SUBTRACT', n, .5), amount))

    def step(s, x, lo, hi, a=0., b=1.):
        return s.nd('MapRange', c=[x, lo, hi, a, b], interpolation_type='SMOOTHSTEP')

    def ramp(s, x, stops):
        o = s.nd('ValToRGB', c=[x])
        e = o.node.color_ramp.elements
        for q, (p, h) in ((e[0], stops[0]), (e[1], stops[-1])):
            q.position, q.color = p, lin(h)
        for p, h in stops[1:-1]:
            e.new(p).color = lin(h)
        return o

    def mix(s, f, a, b):
        a, b = (lin(v) if isinstance(v, str) else v for v in (a, b))
        return s.nd('Mix', out=2, c={0: f, 6: a, 7: b}, data_type='RGBA')

    def done(s, colour, bump, amount, far=.06, var=.05, hue=.006):
        v = s.nd('MapRange', c=[s.luck, 0., 1., 1 - var * 2, 1 + var])
        h = s.nd('MapRange', c=[s.math('FRACT', s.math('MULTIPLY', s.luck, 7.13)), 0., 1., .5 - hue, .5 + hue])
        s.nt.links.new(s.nd('HueSaturation', c={'Hue': h, 'Value': v, 'Color': colour}), s.b.inputs['Base Color'])
        s.nt.links.new(s.nd('Bump', c={'Strength': amount, 'Distance': far, 'Height': bump}), s.b.inputs['Normal'])
        return s.m


COOKED = [(0, '#FEDD9A'), (.18, '#FAD08A'), (.32, '#EBB567'), (.46, '#C8915A'), (.60, '#926848'), (.73, '#634A3A'), (.86, '#3E342F'), (1, '#2A2522')]


def surfaces(T):
    M = {}
    for name, rough, spec in (('crumb', .88, .15), ('crust', .62, .28), ('char', .80, .22)):
        s = Skin(T, rough, spec)
        wide, mid, fine = s.noise(.9, 4), s.noise(2.6, 4), s.noise(9, 3)
        x = s.more(s.more(s.more(s.k[0], wide, .22), mid, .22), fine, .26 if name != 'crust' else .10)
        c = s.ramp(x, COOKED)
        relief = s.math('ADD', fine, mid)
        if name != 'crust':
            pore = s.step(s.nd('TexVoronoi', c={'Vector': s.here, 'Scale': 6.5}), .40, .12)
            c = s.mix(s.math('MULTIPLY', s.math('MULTIPLY', pore, .45), s.step(s.k[0], .72, .45)), c, '#FDDC9C')
            relief = s.math('SUBTRACT', relief, s.math('MULTIPLY', pore, 1.2))
        ash = s.ramp(s.noise(1.7, 5), [(.32, '#4A4541'), (.52, '#68625D'), (.70, '#8C857E')])       # a grey bloom on the char
        c = s.mix(s.math('MULTIPLY', s.k[2], s.step(s.noise(1.3, 6), .36, .66, .15, .85)), c, ash)
        M[name] = s.done(c, relief, {'crumb': .9, 'crust': .5, 'char': 1.}[name], var=.05 if name != 'char' else .03)
    M['bit'] = [T.mat(h, rough=.9, spec=.12, var=.12, hue=.01, mottle=.15, mscale=6) for h in ('#D69C50', '#6A4731', '#2B2522')]
    M['ash bit'] = T.mat('#7D766F', rough=.95, spec=.05, var=.15, mottle=.2, mscale=6)
    return M


# ---- shapes -------------------------------------------------------------------
def field(seed, f, octaves=4):
    """Smooth random hills over the table, about -1 to 1, f hills per centimetre."""
    G = np.random.default_rng(seed).uniform(-1, 1, (octaves, 64, 64))

    def at(x, y):
        out, a = 0, 1
        for o in range(octaves):
            X, Y = np.asarray(x) * f * 2 ** o + 31.7, np.asarray(y) * f * 2 ** o + 12.9 + 7 * o
            i, j = np.floor(X).astype(int), np.floor(Y).astype(int)
            u, v = X - i, Y - j
            u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
            g = lambda p, q: G[o][q % 64, p % 64]
            out = out + a * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v)
            a *= .5
        return out
    return at


def soft(x, lo, hi):
    q = np.clip((x - lo) / (hi - lo), 0, 1)
    return q * q * (3 - 2 * q)


def outline(rnd, n=330):
    """The edge of a slice: straight in the tin, then two shoulders and a low dome. Points run anticlockwise."""
    w, W, lo, hi, dip = rnd.uniform(4.62, 4.80), rnd.uniform(4.98, 5.20), rnd.uniform(-4.95, -4.75), rnd.uniform(4.75, 5.0), rnd.uniform(-.18, .16)
    half = [(2.4, lo), (w - .62, lo + .05), (w - .10, lo + .52), (w, lo + 1.5), (w + .02, -1.4), (w + .03, .6), (w + .01, 1.65),
            (W - .10, 2.35), (W, 3.10), (W - .22, 3.92), (W - 1.0, 4.62), (2.5, hi + .02), (1.2, hi)]
    j = lambda: rnd.gauss(0, .055)
    pts = [(0, lo + j())] + [(x + j(), y + j()) for x, y in half] + [(j(), hi - dip)] + [(-x + j(), y + j()) for x, y in half[::-1]]
    P, m = np.array(pts), len(pts)
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    C = [.5 * (2 * P[i] + (P[(i + 1) % m] - P[i - 1]) * t + (2 * P[i - 1] - 5 * P[i] + 4 * P[(i + 1) % m] - P[(i + 2) % m]) * t ** 2
               + (3 * P[i] - P[i - 1] - 3 * P[(i + 1) % m] + P[(i + 2) % m]) * t ** 3) for i in range(m)]
    C = np.concatenate(C)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(C, -1, 0) - C, axis=1))])
    C = np.vstack([C, C[:1]])
    s = np.linspace(0, L[-1], n, endpoint=False)
    return np.stack([np.interp(s, L, C[:, 0]), np.interp(s, L, C[:, 1])], 1)


def inward(P, k=3):
    """The direction to the inside at every point of an anticlockwise edge."""
    d = np.roll(P, -k, 0) - np.roll(P, k, 0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    return np.stack([-d[:, 1], d[:, 0]], 1)


def depth_inside(X, Y, P):
    """How far each place is inside the edge P, negative when it is outside."""
    best, odd = np.full(X.shape, 1e9), np.zeros(X.shape, bool)
    for (ax, ay), (bx, by) in zip(P, np.roll(P, -1, 0)):
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy + 1e-12), 0, 1)
        best = np.minimum(best, (X - ax - t * dx) ** 2 + (Y - ay - t * dy) ** 2)
        if ay != by:
            odd ^= ((ay > Y) != (by > Y)) & (X < dx * (Y - ay) / dy + ax)
    return np.sqrt(best) * np.where(odd, 1, -1)


def painted(T, V, F, K, name):
    me = T.mesh(V.tolist(), F, name)
    a = np.ones((len(V), 4), np.float32)
    a[:, :3] = K
    me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', a.ravel())
    return me


def grain(T, seed):
    """A crumb, about one across."""
    r = np.random.default_rng(seed)
    v, a = 7, np.linspace(.35, PI - .35, 4)[:, None]
    th = 2 * PI * np.arange(v) / v
    P = np.stack([np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a) * np.ones(v)], -1) * .5
    P = (P * r.uniform(.6, 1.25, P.shape[:2])[..., None]).reshape(-1, 3).tolist() + [[0, 0, .42], [0, 0, -.42]]
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(3) for i in range(v)]
    F += [(28, i, (i + 1) % v) for i in range(v)] + [(29, 21 + i, 21 + (i + 1) % v) for i in range(v)]
    return T.mesh(P, F, 'grain', smooth=False)


def slice_of(T, kit, state, rnd, seed, g):
    """Build a slice lying on the table, and say where its edge is and how burnt that is."""
    r = np.random.default_rng(seed)
    P, thick = outline(rnd), rnd.uniform(1.15, 1.40)
    n = len(P)
    bad, mixed = state == 'bad', state == 'mixed'
    rough = field(seed + 1, 1.3, 3)
    I = inward(P)
    P = P - I * (.05 * rough(P[:, 0], P[:, 1]))[:, None]
    gone = np.zeros(n)
    if bad:                                                      # charred crust that has crumbled away
        for _ in range(rnd.choice((1, 1, 2))):
            at, w = rnd.randrange(n), rnd.uniform(7, 15)
            d = np.abs((np.arange(n) - at + n / 2) % n - n / 2)
            gone = np.maximum(gone, np.exp(-np.abs(d / w) ** 2.6) * rnd.uniform(.40, .85))
        gone *= 1 + .35 * field(seed + 9, 1.5, 3)(P[:, 0], P[:, 1])
        P = P + I * np.maximum(gone, 0)[:, None]
        I = inward(P)

    # How far it has cooked, at any place on the slice.
    level = rnd.uniform(.40, .50) if not bad else rnd.uniform(1.0, 1.06)
    clouds, edge = field(seed + 2, .30, 3), field(seed + 3, .45, 4)
    side = math.radians(rnd.uniform(0, 360))
    ux, uy = math.cos(side), math.sin(side)
    turn = rnd.uniform(-.7, .5)

    def cooked(x, y):
        b = level + (.11 * clouds(x, y) + .06 * edge(x * 2.4, y * 2.4)) * (1 if not bad else .5)
        if mixed:
            s = x * ux + y * uy + .9 * edge(x, y) + .5 * clouds(x * 1.7, y * 1.7) - turn
            b = b + .68 * soft(s, -3.2, 4.0) ** 1.25
        if bad:                                                  # one patch that is only dark brown, so you still see bread
            s = np.hypot(x - 2.6 * ux, y - 2.6 * uy) + 1.6 * edge(x, y)
            b = b - .27 * soft(s, 2.6, .2)
        return b

    ash = field(seed + 4, .42, 4)
    grey = lambda x, y, b: soft(ash(x, y), -.15, .75) * soft(b, .84, .98) * (1.0 if bad else .45)

    # The slice has dried and curled: two sides or one corner are off the table.
    a1, a2 = rnd.uniform(0, PI), rnd.uniform(0, 2 * PI)
    c1, c2 = (rnd.uniform(.45, .85), rnd.uniform(.2, .6)) if bad else (rnd.uniform(.18, .50), rnd.uniform(.05, .55))

    def curl(x, y):
        u, v = x * math.cos(a1) + y * math.sin(a1), x * math.cos(a2) + y * math.sin(a2)
        return c1 * (u / 5) ** 2 + c2 * np.clip((v - 1.0) / 5, 0, None) ** 2

    # The crumb, with its holes, on a fine grid.
    xs, ys = np.arange(-5.4, 5.4, STEP), np.arange(-5.3, 5.3, STEP)
    X, Y = np.meshgrid(xs, ys)
    D = depth_inside(X, Y, P)
    pit, ring = np.zeros(X.shape), np.zeros(X.shape)
    holes = [(rnd.uniform(.24, .40), .28) for _ in range(rnd.randint(4, 9))] + [(rnd.uniform(.13, .22), rnd.uniform(.12, .24)) for _ in range(rnd.randint(80, 120))] \
        + [(rnd.uniform(.07, .135), rnd.uniform(.05, .15)) for _ in range(rnd.randint(1100, 1400))]
    for size, deep in holes:
        cx, cy = r.uniform(-4.8, 4.8), r.uniform(-4.7, 4.7)
        a, b = size * r.uniform(1, 1.6), size * r.uniform(.65, 1)
        t = math.atan2(cy + 4.5, cx) + r.normal(0, .8)           # the dough stretched as it rose
        m = int(a * 1.5 / STEP) + 2
        i, j = int((cx + 5.4) / STEP), int((cy + 5.3) / STEP)
        w = np.s_[max(0, j - m):j + m, max(0, i - m):i + m]
        dx, dy = X[w] - cx, Y[w] - cy
        e = np.hypot((dx * math.cos(t) + dy * math.sin(t)) / a, (dy * math.cos(t) - dx * math.sin(t)) / b) + .16 * rough(dx * 3 + cx, dy * 3 + cy)
        pit[w] = np.maximum(pit[w], deep * np.clip(1 - e ** 2, 0, 1) ** .55)
        ring[w] = np.maximum(ring[w], np.exp(-((e - 1.12) / .16) ** 2) * min(1, size / .2))
    hills, small = field(seed + 5, .55, 3), field(seed + 6, 4.5, 2)
    Z = thick - .08 + .08 * hills(X, Y) + .03 * small(X, Y) - pit * (1 if not bad else .85)
    if bad:                                                      # blisters
        for _ in range(rnd.randint(50, 90)):
            cx, cy, s = r.uniform(-4.6, 4.6), r.uniform(-4.6, 4.6), r.uniform(.10, .30)
            Z += .32 * s * np.exp(-(((X - cx) ** 2 + (Y - cy) ** 2) / s ** 2) ** 1.5)
    b = cooked(X, Y)
    b = b + .04 - .95 * pit * (1 if not bad else .5) + .06 * ring - (0 if bad else .10) * np.exp(-np.clip(D - .42, 0, None) / .28) * soft(b, .75, .5)
    keep = D > (.36 if not bad else .12)
    ids = np.full(X.shape, -1)
    ids[keep] = np.arange(keep.sum())
    V = np.stack([X, Y, Z + curl(X, Y)], -1)[keep]
    q = np.stack([ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]], -1).reshape(-1, 4)
    F = q[(q >= 0).all(1)].tolist()
    T.put(painted(T, V, F, np.stack([b, pit / .3, grey(X, Y, b) * (1 - pit / .3)], -1)[keep], 'crumb'), kit['m']['char' if bad else 'crumb'], parent=g)

    # The crust: a rounded wall, a little proud of the crumb, thicker over the top.
    y = P[:, 1]
    fat = (.92 + .30 * soft(y, 1.5, 4.5) - .12 * soft(y, -3.8, -4.7)) * (1 + .14 * rough(P[:, 0] * 1.7, y * 1.7)) * (1 - .72 * np.clip(gone * 1.8, 0, 1))
    prof = [(.14, 0), (.03, .10 * thick), (0, .45 * thick), (0, thick - .36), (.055, thick - .16), (.15, thick - .04),
            (.26, thick + .02), (.38, thick + .005), (.48, thick - .06), (.54, thick - .28)]
    V, K = [], []
    wrinkle = field(seed + 7, 1.8, 3)
    b0 = cooked(P[:, 0], y) + (0 if bad else .25 + .05 * soft(y, 1.5, 4.5) - .05 * soft(y, -3.5, -4.7))
    b0 = np.minimum(b0, 1.08) - .25 * np.clip(gone * 1.6, 0, 1)
    for j, (d, z) in enumerate(prof):
        Q = P + I * (d * fat)[:, None]
        zz = z + (.028 * wrinkle(P[:, 0] * 1.5 + z, y * 1.5) if 2 < j < 9 else 0) - (.10 * np.clip(gone * 1.6, 0, 1) if j > 3 else 0)
        V.append(np.stack([Q[:, 0], Q[:, 1], zz + curl(Q[:, 0], Q[:, 1])], 1))
        K.append(np.stack([b0 - (.12 if j >= 8 else .05 if j == 7 else 0) + .06 * wrinkle(Q[:, 0], Q[:, 1]), 0 * y, grey(Q[:, 0], Q[:, 1], b0) * .8], 1))
    m = len(prof)
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)]
    T.put(painted(T, np.concatenate(V), F, np.concatenate(K), 'crust'), kit['m']['char' if bad else 'crust'], parent=g)
    return P, I, b0, gone, curl


def setup(T):
    return dict(m=surfaces(T), grains=[grain(T, 70 + i) for i in range(8)])


def make(T, kit, state, i, rnd, g):
    """Build one slice inside the group g, centred on it, lying on the table."""
    a = math.radians(TURNS[i % len(TURNS)] + rnd.uniform(-12, 12))
    e = T.group((0, 0, 0), (0, 0, a), 1, g)
    P, I, b, gone, curl = slice_of(T, kit, state, rnd, 1000 * i + {'good': 1, 'mixed': 301, 'bad': 601}[state], e)
    low = min(o.data.vertices[v].co.z for o in e.children for v in range(0, len(o.data.vertices), 3))
    e.location = (0, 0, -low - .01)
    # Crumbs, the colour of the crust they fell from.
    m, n = kit['m'], len(P)
    near = np.clip(gone, 0, None) * 6 + .25 + (1.5 * np.clip(b - .8, 0, 1) if state == 'mixed' else 0)
    lots = {'good': rnd.randint(3, 7), 'mixed': rnd.randint(12, 20), 'bad': rnd.randint(46, 70)}[state]
    for _ in range(lots):
        k = rnd.choices(range(n), near.tolist())[0]
        s = rnd.choice({'good': (.08, .10, .13, .16), 'mixed': (.08, .11, .15, .20, .28), 'bad': (.08, .11, .15, .20, .27, .36, .48)}[state]) * rnd.uniform(.8, 1.2)
        far = .10 + s * .5 + min(.95, abs(rnd.gauss(0, .50)))
        x, y = P[k] - I[k] * far
        if max(abs(x * math.cos(a) - y * math.sin(a)), abs(x * math.sin(a) + y * math.cos(a))) + s * .7 > CELL / 2:
            continue                                             # it would land on the next slice's place
        c = m['bit'][2 if b[k] > .85 else 1 if b[k] > .68 or rnd.random() < .3 else 0]
        T.put(rnd.choice(kit['grains']), m['ash bit'] if state == 'bad' and rnd.random() < .12 else c, (x, y, s * .28 + low + .01),
              (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 6.28)), (s * rnd.uniform(.8, 1.4), s, s * rnd.uniform(.5, .9)), e)

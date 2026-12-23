# SPDX-License-Identifier: GPL-3.0-or-later
"""White side plates with a hand-painted blue line. Whole, cracked in two with a chip out of the rim, or smashed.

A smashed plate starts as a whole one. Cracks run from the place it hit to the rim, neighbours share the same
crack, and every shard then comes to rest the way a real one would: with its weight as low as it can go.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix

from table import PI, lin

ONE, MANY = 'plate', 'plates'
CELL = 19.5                                  # centimetres from one plate to the next
STATES = {'good': 8, 'mixed': 7, 'bad': 9}
WORDS = {'good': 'whole', 'mixed': 'cracked', 'bad': 'smashed'}
TABLE = 'moss'
SAYS = 'Somebody dropped it.'
GOOD_FOR = ['dinner and service', 'a dropped job', 'a rate with a middle state']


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

    def step(s, x, lo, hi, a=0., b=1.):
        return s.nd('MapRange', c=[x, lo, hi, a, b], interpolation_type='SMOOTHSTEP')

    def mix(s, f, a, b):
        a, b = (lin(v) if isinstance(v, str) else v for v in (a, b))
        return s.nd('Mix', out=2, c={0: f, 6: a, 7: b}, data_type='RGBA')


def surfaces(T):
    """k0: 1 where the bare clay shows. k1: 1 underneath. k2: distance from the middle, 1 at the rim."""
    s = Skin(T, .42, .38)
    slow, mid = s.noise(.35, 4), s.noise(1.6, 3)
    c = s.mix(s.step(slow, .32, .68), '#FBF8EA', '#EDEADF')
    pooled = s.math('MULTIPLY', s.step(s.k[2], .50, .57), s.step(s.k[2], .68, .60))              # glaze runs thick in the bend
    c = s.mix(s.math('MULTIPLY', pooled, .45), c, '#D5DAD6')
    v = s.nd('TexVoronoi', c={'Vector': s.here, 'Scale': 1.15})
    fleck = s.math('MULTIPLY', s.step(v, .085, .05), s.step(s.nd('SeparateColor', c=[v.node.outputs['Color']]), .60, .62))
    c = s.mix(s.math('MULTIPLY', fleck, .75), c, '#8E7A63')
    off = s.math('ADD', s.math('SUBTRACT', s.k[2], .882), s.math('MULTIPLY', s.math('SUBTRACT', slow, .5), .016))
    line = s.step(s.math('ABSOLUTE', off), .0235, .0175)                                          # one turn of a loaded brush
    c = s.mix(s.math('MULTIPLY', line, s.step(slow, .25, .60, .86, 1.)), c, s.mix(s.step(slow, .35, .65), '#3B4B7F', '#4C5E96'))
    c = s.mix(s.k[1], c, s.mix(slow, '#EFE9D8', '#D9D1BD'))
    clay = s.mix(s.step(s.noise(2.8, 5), .35, .68), '#FFF8E4', '#E8D6B2')
    c = s.mix(s.k[0], c, clay)
    val = s.nd('MapRange', c=[s.luck, 0., 1., .94, 1.03])
    s.nt.links.new(s.nd('HueSaturation', c={'Value': val, 'Color': c}), s.b.inputs['Base Color'])
    s.nt.links.new(s.nd('MapRange', c=[s.k[0], 0., 1., .40, .95]), s.b.inputs['Roughness'])
    rough = s.math('ADD', s.math('MULTIPLY', s.noise(6, 4), s.k[0]), s.math('MULTIPLY', slow, .25))
    s.nt.links.new(s.nd('Bump', c={'Strength': .8, 'Distance': .06, 'Height': rough}), s.b.inputs['Normal'])
    return s.m


# ---- one plate as a function ------------------------------------------------
class Plate:
    def __init__(s, rnd):
        s.R = rnd.uniform(8.38, 8.60)
        w, k = rnd.uniform(.49, .56), rnd.uniform(.94, 1.08)        # the size of the flat, how deep it is
        s.line = rnd.uniform(-.012, .010)                           # where the blue line runs on this one
        q = np.linspace(-.2, 1.2, 1401)
        z = np.interp(np.abs(q), [0, w - .08, w, w + .055, w + .125, w + .17, .90, .97, 1.2], np.array([.68, .68, .73, .98, 1.50, 1.64, 1.92, 2.10, 2.75]) * k)
        g = np.exp(-(np.arange(-80, 81) / 20) ** 2)
        s.q, s.z = q[80:-80], np.convolve(z, g / g.sum(), 'valid')
        s.foot = w - .015
        r = np.random.default_rng(rnd.randrange(10 ** 6))
        s.ph, s.oval, s.sway = r.uniform(0, 6.28, 3), r.uniform(.002, .007), r.uniform(.01, .035)

    def top(s, q, th=0):
        return np.interp(q, s.q, s.z) + s.sway * np.cos(2 * th + s.ph[0]) * np.clip(q, 0, 1) ** 3

    def thick(s, q):
        return np.interp(q, [0, .5, .7, 1], [.42, .42, .36, .25])

    def under(s, q, th=0):
        return s.top(q, th) - s.thick(q) - .30 * np.clip(1.35 - np.abs(q - s.foot) / .028, 0, 1)

    def out(s, th):
        """The plate is never quite round."""
        return 1 + s.oval * np.cos(2 * th + s.ph[1]) + .003 * np.cos(3 * th + s.ph[2])


def painted(T, V, F, K, name, smooth=True):
    me = T.mesh(V.tolist(), F, name, smooth)
    a = np.ones((len(V), 4), np.float32)
    a[:, :3] = K
    me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', a.ravel())
    return me


def whole(T, p, v=176):
    """A plate in one piece."""
    q0 = np.concatenate([np.linspace(0, p.foot - .06, 10)[1:], np.linspace(p.foot - .05, p.foot + .26, 24), np.linspace(p.foot + .28, .995, 26)])
    q1 = np.concatenate([np.linspace(.98, p.foot + .06, 12), np.linspace(p.foot + .05, p.foot - .05, 12), [p.foot - .08, p.foot * .5, .02]])
    th = 2 * PI * np.arange(v) / v
    rows, K = [], []
    for q in q0:
        rows.append((q * p.R, p.top(q, th))), K.append((0, 0, q + p.line))
    e = p.top(1.0, th)
    for r, dz in ((p.R + .035, .035), (p.R + .055, .10), (p.R + .03, .19), (p.R - .06, .245)):
        rows.append((r, e - dz)), K.append((0, 0, 1))
    for q in q1:
        rows.append((q * p.R, p.under(q, th))), K.append((1. if abs(q - p.foot) < .03 else 0, 1, 0))
    o = p.out(th)
    V = np.concatenate([np.stack([r * o * np.cos(th), r * o * np.sin(th), np.broadcast_to(z, th.shape)], 1) for r, z in rows])
    n = len(rows)
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(n - 1) for i in range(v)]
    F += [(n * v, i, (i + 1) % v) for i in range(v)]
    V = np.vstack([V, [[0, 0, float(p.top(0))]]])
    return painted(T, V, F, np.vstack([np.repeat(np.array(K, float), v, 0), [[0, 0, 0]]]), 'plate')


def kinks(r, amp, n=8, fine=.02):
    """A crack: how far it strays sideways on its way out. It starts at nothing."""
    x = np.linspace(0, 1, n + 1) + np.r_[0, r.uniform(-.045, .045, n - 1), 0]
    y = np.r_[0, np.cumsum(r.normal(0, 1, n))] * amp
    y -= x * y[-1] * .7
    fine = r.uniform(-fine, fine, 80)
    return lambda t: np.interp(t, x, y) + np.interp(t, np.linspace(0, 1, 80), fine) * np.clip(np.asarray(t) * 8, 0, 1)


def piece(T, p, hit, left, right, t0, t1, seed, notch=None, raw=.20):
    """The part of plate p between two cracks, from t0 to t1 on the way from the hit to the rim.
    left, right: (angle, kinks). t0, t1: functions of s, 0 at the left crack and 1 at the right one."""
    r = np.random.default_rng(seed)
    (a, wa), (b, wb) = left, right
    ns, nt = max(8, int(math.degrees(b - a) / 2.0)), 40
    s, u = np.meshgrid(np.linspace(0, 1, ns + 1), np.linspace(0, 1, nt + 1), indexing='ij')
    phi = a + (b - a) * s
    lo, hi = t0(s), t1(s)
    t = lo + (hi - lo) * u
    d = np.stack([np.cos(phi), np.sin(phi)], -1)
    along = d @ np.array(hit)
    L = -along + np.sqrt(along ** 2 - hit[0] ** 2 - hit[1] ** 2 + p.R ** 2)
    na, nb = np.array([-math.sin(a), math.cos(a)]), np.array([-math.sin(b), math.cos(b)])

    def place(t):
        return np.array(hit) + d * (L * t)[..., None] + ((1 - s) * wa(t))[..., None] * na + (s * wb(t))[..., None] * nb
    P, E = place(t), place(np.ones_like(t))
    P = P * (1 + (p.R / np.linalg.norm(E, axis=-1) - 1) * t ** 3)[..., None]          # the rim stays a circle
    rad, th = np.linalg.norm(P, axis=-1), np.arctan2(P[..., 1], P[..., 0])
    cut = np.zeros_like(rad)
    if notch:                                                    # a bite out of the rim
        x = np.abs((th - notch[0] + PI) % (2 * PI) - PI) / notch[1]
        rag = kinks(np.random.default_rng(seed + 3), .12, 8, .03)
        cut = notch[2] * np.clip(1 - x ** 2.2, 0, 1) ** .62 * (1 + rag(np.clip((th - notch[0]) / notch[1] / 2 + .5, 0, 1)))
        new = rad - cut * np.clip((rad / p.R - .55) / .45, 0, 1) ** 1.5
        P, rad = P * (new / np.maximum(rad, 1e-6))[..., None], new
    q = rad / p.R
    P = P * p.out(th)[..., None]
    Vt = np.concatenate([P, p.top(q, th)[..., None]], -1).reshape(-1, 3)
    Vb = np.concatenate([P, p.under(q, th)[..., None]], -1).reshape(-1, 3)
    idx = np.arange((ns + 1) * (nt + 1)).reshape(ns + 1, nt + 1)
    first = [(i, 0) for i in range(ns + 1)] if float(lo.max()) > 1e-6 else [(0, 0)]
    ring = first + [(ns, j) for j in range(1, nt + 1)] + [(i, nt) for i in range(ns - 1, -1, -1)] + [(0, j) for j in range(nt - 1, 0, -1)]
    I, J = np.array(ring).T
    e, m = idx[I, J], len(ring)
    at_rim = (J == nt) & (hi[I, J] > .999) & (cut[I, J] < .04)
    B = P[I, J]
    tan = np.roll(B, -1, 0) - np.roll(B, 1, 0)
    tan /= np.maximum(np.linalg.norm(tan, axis=1), 1e-6)[:, None]
    n = np.stack([tan[:, 1], -tan[:, 0]], 1)
    if ((B - B.mean(0)) * n).sum() < 0:
        n = -n
    # The wall: a rounded glazed lip at the rim, a rough slope of bare clay everywhere else.
    deep = p.thick(q[I, J])
    wide = raw * (1 + .8 * np.interp(np.arange(m), np.linspace(0, m, m // 3 + 2), r.uniform(-1, 1, m // 3 + 2))) + (.22 * np.clip(cut[I, J], 0, 1))
    out, down = [], []
    for lip, f, g in (((0, 0), 0, 0), ((.035, .035), .22, .30), ((.055, .11), .70, .66), ((.02, .20), 1.0, 1.0)):
        out.append(np.where(at_rim, lip[0], wide * f + (r.uniform(-.03, .03, m) if f else 0)))
        down.append(np.where(at_rim, lip[1], deep * g))
    zt = Vt[e, 2]
    W = [np.column_stack([B + n * o[:, None], zt - w]) for o, w in zip(out, down)]
    N, w0 = len(Vt), 2 * len(Vt)
    V = np.concatenate([Vt, Vb] + W)
    K = np.zeros((len(V), 3))
    K[:N, 2] = q.ravel() + p.line
    K[N:w0, 1] = 1
    K[N:w0, 0] = (np.abs(q.ravel() - p.foot) < .03) * 1.
    for k in range(4):
        K[w0 + k * m:w0 + (k + 1) * m, 0] = ~at_rim
        K[w0 + k * m:w0 + (k + 1) * m, 2] = np.where(at_rim, 1, 0)
    start = np.where(at_rim, e, w0 + np.arange(m))               # the lip runs on smoothly from the glaze, a break does not
    F = []
    for off in (0, N):
        c = idx + off
        F += np.stack([c[:-1, :-1], c[1:, :-1], c[1:, 1:], c[:-1, 1:]], -1).reshape(-1, 4).tolist()
    rows = [start] + [w0 + k * m + np.arange(m) for k in (1, 2, 3)] + [e + N]
    for x, y in zip(rows, rows[1:]):
        F += np.stack([x, np.roll(x, -1), np.roll(y, -1), y], 1).tolist()
    F = [f for f in F if len(set(f)) == 4]
    x, y = P[..., 0], P[..., 1]
    area = np.abs((x[1:, 1:] - x[:-1, :-1]) * (y[1:, :-1] - y[:-1, 1:]) - (x[1:, :-1] - x[:-1, 1:]) * (y[1:, 1:] - y[:-1, :-1])) / 2
    mid = (Vt.reshape(ns + 1, nt + 1, 3)[1:, 1:] + Vt.reshape(ns + 1, nt + 1, 3)[:-1, :-1]) / 2
    weight = (mid * area[..., None]).sum((0, 1)) / area.sum() - (0, 0, .2)
    def dense(A):
        A = A.reshape(ns + 1, nt + 1, 3)
        half = (A[1:] + A[:-1]) / 2
        return [A, half, (A[:, 1:] + A[:, :-1]) / 2, (half[:, 1:] + half[:, :-1]) / 2]
    cloud = np.concatenate([q.reshape(-1, 3) for q in dense(Vt) + dense(Vb)] + W)
    return painted(T, V, F, K, 'shard'), V, weight, float(area.sum()), cloud


def spun(way, tilt, roll, face):
    """Turn a shard: tilt drops its outer end, roll drops one side, face turns it over."""
    z = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    y = np.array([[math.cos(tilt), 0, math.sin(tilt)], [0, 1, 0], [-math.sin(tilt), 0, math.cos(tilt)]])
    a = roll + (PI if face else 0)
    x = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    return z(way) @ y @ x @ z(-way)


def rest(V, weight, way, over):
    """The way it lies when its weight is as low as it can go."""
    P, best = V[::5] - weight, None
    for tilt in np.radians(np.arange(-34, 46, 4)):
        for roll in np.radians(np.arange(-24, 25, 6)):
            h = -(P @ spun(way, tilt, roll, over)[2]).min()
            if best is None or h < best[0]:
                best = (h, tilt, roll)
    return best[1:]


# ---- small bits ---------------------------------------------------------------
def flake(T, seed):
    """A chip of plate about one across: glaze on top, bare clay round the side. Some carry a bit of the blue line."""
    r = np.random.default_rng(seed)
    n = int(r.integers(3, 6))
    th = np.sort(2 * PI * (np.arange(n) + r.uniform(-.32, .32, n)) / n)
    P = np.stack([np.cos(th) * r.uniform(.30, .70, n), np.sin(th) * r.uniform(.20, .46, n)], 1)
    V = np.concatenate([np.column_stack([P, np.full(n, 1.)]), np.column_stack([P, np.full(n, 1.)]),
                        np.column_stack([P * r.uniform(1.10, 1.42, (n, 1)), r.uniform(-.04, .06, n)]), [[0, 0, 1.02]]])
    K = np.zeros((len(V), 3))
    K[n:3 * n, 0] = 1
    K[:, 2] = .882 + V[:, 1] * .16 if seed % 3 == 0 else .3
    F = [(3 * n, i, (i + 1) % n) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i) for i in range(n)]
    return painted(T, V, F, K, 'flake', smooth=False)


def grain(T, seed):
    """A crumb of clay, about one across."""
    r = np.random.default_rng(seed)
    v, a = 6, np.linspace(.4, PI - .4, 3)[:, None]
    th = 2 * PI * np.arange(v) / v
    P = np.stack([np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a) * np.ones(v)], -1) * .5
    P = np.vstack([(P * r.uniform(.6, 1.25, P.shape[:2])[..., None]).reshape(-1, 3), [[0, 0, .42], [0, 0, -.42]]])
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(2) for i in range(v)]
    F += [(18, i, (i + 1) % v) for i in range(v)] + [(19, 12 + i, 12 + (i + 1) % v) for i in range(v)]
    return painted(T, P, F, np.tile([1., 0, .3], (20, 1)), 'grain', smooth=False)


def setup(T):
    return dict(plate=surfaces(T), flakes=[flake(T, 30 + i) for i in range(18)], grains=[grain(T, 70 + i) for i in range(8)])


def litter(T, kit, rnd, g, spots, flakes, dust, big=1.25):
    """Chips and dust. spots: (x, y, how far they spread)."""
    room = CELL / 2 - .1
    for k in range(flakes + dust):
        x, y, far = rnd.choice(spots)
        x, y = x + rnd.gauss(0, far), y + rnd.gauss(0, far)
        s = rnd.choice((.36, .48, .62, .85, 1.15, big)) * rnd.uniform(.85, 1.15) if k < flakes else rnd.choice((.08, .11, .15, .20)) * rnd.uniform(.8, 1.2)
        if max(abs(x), abs(y)) + s * .7 > room:
            continue
        if k < flakes:
            u, v = rnd.gauss(0, .16), rnd.gauss(0, .16)
            T.put(rnd.choice(kit['flakes']), kit['plate'], (x, y, .38 * s * (abs(u) + abs(v))), (u, v, rnd.uniform(0, 6.28)), (s, s, rnd.uniform(.14, .26)), g)
        else:
            T.put(rnd.choice(kit['grains']), kit['plate'], (x, y, s * .3), (rnd.uniform(0, 3), 0, rnd.uniform(0, 6.28)), (s * rnd.uniform(.8, 1.4), s, s * .8), g)


def make(T, kit, state, i, rnd, g):
    """Build one plate inside the group g, centred on it, standing on the table."""
    p, seed = Plate(rnd), 1000 * i + {'good': 1, 'mixed': 301, 'bad': 601}[state]
    r = np.random.default_rng(seed)
    if state == 'good':
        T.put(whole(T, p), kit['plate'], (0, 0, 0), (0, 0, rnd.uniform(0, 6.28)), parent=g)
        return

    def lay(me, V, R, x, y, c):
        """Put a piece down with its point c over (x, y) and its lowest point on the table."""
        W = (V - c) @ R.T
        T.put(me, kit['plate'], tuple(np.array([x, y, -W[:, 2].min() - .01]) - R @ c), Matrix(R.tolist()).to_euler(), parent=g)
        return W[:, :2].min(0) + (x, y), W[:, :2].max(0) + (x, y)

    if state == 'mixed':                                         # one crack right across, a chip out of the rim
        a = rnd.uniform(0, 2 * PI)
        hit = (rnd.uniform(-1.6, 1.6), rnd.uniform(-1.6, 1.6))
        one, two = (a, kinks(r, .30, 7)), (a + PI + rnd.uniform(-.35, .35), kinks(r, .30, 7))
        chip = (math.radians((135, 45, 225, 315, 120, 60, 215)[i % 7] + rnd.uniform(-14, 14)), rnd.uniform(.21, .29), rnd.uniform(1.6, 2.4))
        zero, full = (lambda s: 0 * s), (lambda s: 0 * s + 1)
        side, turn = np.array([-math.sin(a), math.cos(a)]), rnd.choice((-1, 1)) * rnd.uniform(.024, .036)
        for k, (l, m) in enumerate(((one, two), (two, (a + 2 * PI, one[1])))):
            me, V, _, _, _ = piece(T, p, hit, l, m, zero, full, seed + k, chip, .13)
            sign = 1 if k == 0 else -1
            R = spun(0, 0, 0, False)
            c, s = math.cos(sign * turn), math.sin(sign * turn)
            lay(me, V, np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ R, *(side * sign * rnd.uniform(.44, .54)), np.zeros(3))
        x, y = (p.R + 1.35) * math.cos(chip[0]), (p.R + 1.35) * math.sin(chip[0])        # it lies in the corner, clear of the gap it left
        litter(T, kit, rnd, g, [(x, y, .55), (x, y, .75)], rnd.randint(8, 12), rnd.randint(14, 22), 1.6)
        return

    # Smashed. Cracks from the hit to the rim, a few of them joined by a cross crack.
    n = rnd.choice((7, 8, 8))
    d, way = rnd.uniform(.5, 2.4), rnd.uniform(0, 2 * PI)
    hit = (d * math.cos(way), d * math.sin(way))
    gaps = r.uniform(.68, 1.30, n)
    turns = rnd.uniform(0, 2 * PI) + np.concatenate([[0], np.cumsum(gaps / gaps.sum())]) * 2 * PI
    cracks = [(turns[j], kinks(r, .36)) for j in range(n)]
    cracks.append((turns[n], cracks[0][1]))
    plan, split = [], set(rnd.sample(range(n), 3))
    for j in range(n):
        tip, cross = kinks(r, .035, 5, .004), kinks(r, .04, 5, .004)
        t = rnd.uniform(.48, .62)
        inner, bend = (lambda s, f=tip: .13 + f(s)), (lambda s, f=cross, t=t: t + f(s))
        rim = lambda s: 0 * s + 1
        plan += [(j, inner, lambda s, b=bend: b(s) - .008), (j, lambda s, b=bend: b(s) + .008, rim)] if j in split else [(j, inner, rim)]
    made = [piece(T, p, hit, cracks[j], cracks[j + 1], a, b, seed + 20 + k) for k, (j, a, b) in enumerate(plan)]
    whole_area = PI * p.R ** 2
    share = [q[3] / whole_area for q in made]
    want = min((rnd.sample(range(len(made)), rnd.randint(5, 7)) for _ in range(300)),       # the rest flew off the table, or went to chips
               key=lambda c: abs(sum(share[k] for k in c) - .47) + 2 * max(0, max(share[k] for k in c) - .14))
    dust = [(float(q[2][0]), float(q[2][1]), 1.3) for k, q in enumerate(made) if k not in want]
    for k, q in enumerate(made):
        if k not in want:
            bpy.data.meshes.remove(q[0])
    keep = sorted((made[k] for k in want), key=lambda q: -q[3])
    flat = len(keep) - rnd.choice((2, 3))                        # the big ones lie flat, the last two or three lean on them
    over = rnd.choice(range(flat)) if rnd.random() < .7 else -1
    room, tile = CELL / 2 - .42, .22                             # a finger's width clear of the next plate
    size = int(CELL / tile) + 3
    high = np.full((size, size), -99.)                           # how high the pile is already, everywhere on this place

    def cells(W, x, y):
        return tuple(((W[:, q] + v) / tile + size / 2).astype(int).clip(0, size - 1) for q, v in enumerate((x, y)))

    def clash(W, x, y):
        """How far a piece would have to rise to clear what is already lying there, and where."""
        low = np.full((size, size), 99.)
        np.minimum.at(low, cells(W, x, y), W[:, 2])
        d = high - low
        k = np.unravel_index(d.argmax(), d.shape)
        return float(d[k]), ((k[0] + .5 - size / 2) * tile, (k[1] + .5 - size / 2) * tile)

    done = []
    for k, (me, V, w, area, cloud) in enumerate(keep):
        way, far = math.atan2(w[1], w[0]), math.hypot(w[0], w[1])
        tilt, roll = rest(V, w, way, k == over)
        best = None
        for go in range(320):
            turn = rnd.gauss(0, .10 + go * .002)
            c, q = math.cos(turn), math.sin(turn)
            Z = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1]])
            if k >= flat and go < 110:                           # propped on another: slide it up until it touches
                x0, y0 = w[0] * rnd.uniform(.9, 1.15) + rnd.gauss(0, .5), w[1] * rnd.uniform(.9, 1.15) + rnd.gauss(0, .5)
                nx, ny = sorted(done, key=lambda o: math.hypot(o[0] - x0, o[1] - y0))[go % 2]
                to = math.atan2(ny - y0, nx - x0) + rnd.gauss(0, .2)
                R = spun(to, -math.radians(rnd.uniform(17, 32)), math.radians(rnd.uniform(-7, 7)), False) @ Z
                W = (cloud - w) @ R.T
                W[:, 2] -= W[:, 2].min()
                x, y, hold, touch = x0 - 2.2 * math.cos(to), y0 - 2.2 * math.sin(to), None, None
                for _ in range(48):
                    d, at = clash(W, x, y)
                    if d > .02:
                        touch = (at[0] - x) * math.cos(to) + (at[1] - y) * math.sin(to)
                        break
                    hold = (x, y)
                    x, y = x + .12 * math.cos(to), y + .12 * math.sin(to)
                if not hold or touch is None or touch < .15:     # it must lie on something, past its middle, or it would fall back
                    continue
                x, y = hold
                if any(abs(v + W[:, q].min()) > room or abs(v + W[:, q].max()) > room for q, v in enumerate((x, y))):
                    continue
            else:
                R = Z @ spun(way, tilt, roll, k == over)
                W = (cloud - w) @ R.T
                W[:, 2] -= W[:, 2].min()
                push = rnd.uniform(.6, 1.9) if far > 3 else rnd.uniform(0, 1.4)
                stray = .1 + go * .006 if go < 110 else .4 + (go - 110) * .035   # no room at home: look further and further out
                x, y = w[0] + push * math.cos(way) + rnd.gauss(0, stray), w[1] + push * math.sin(way) + rnd.gauss(0, stray)
                x, y = (min(max(v, -room - W[:, q].min()), room - W[:, q].max()) for q, v in enumerate((x, y)))
            hurt = max(0, clash(W, x, y)[0])
            if best is None or hurt < best[0]:
                best = (hurt, R, x, y, W)
            if hurt < .04:
                break
        hurt, R, x, y, W = best
        lay(me, V, R, x, y, w)
        np.maximum.at(high, cells(W, x, y), W[:, 2])
        done.append((x, y))
        g['hurt'] = max(g.get('hurt', 0.), float(hurt))
        g['leaning'] = g.get('leaning', 0) + int(k >= flat and go < 110)
    g['lost'] = 1 - sum(q[3] for q in keep) / whole_area
    litter(T, kit, rnd, g, dust + [(hit[0], hit[1], 1.5), (0, 0, 4.4)], rnd.randint(18, 26), rnd.randint(50, 80))

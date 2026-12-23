# SPDX-License-Identifier: GPL-3.0-or-later
"""Chocolate chip cookies. Whole, or with a bite or three gone.

The cookie is a height map on a fine grid: a dome, a network of cracks, a swelling round each chip.
A bite is a circle with a row of smaller circles, one for each tooth, along its edge.
"""
import math
import random

import bpy
import numpy as np

from table import PI, lin

ONE, MANY = 'biscuit', 'biscuits'
CELL = 8.2                                   # centimetres from one biscuit to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'whole', 'bad': 'bitten'}
TABLE = 'denim'
SAYS = 'A piece is missing.'
GOOD_FOR = ['a part left out', 'a share taken', 'an answer with a gap in it']

STEP = .055
# where the bites are (degrees), mostly on the sunny side so the light reaches the broken face, and how many
BITES = ((140, 2), (70, 1), (205, 3), (25, 2), (110, 3), (250, 2), (165, 1), (320, 2), (90, 2))


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """A surface made of noise and of numbers painted on the mesh (the 'k' colours)."""
    def __init__(s, T, rough=.8, spec=.2):
        s.m, s.nt, s.b = T._new('skin')
        s.b.inputs['Roughness'].default_value, s.b.inputs['Specular IOR Level'].default_value = rough, spec
        at = s.nd('Attribute', attribute_name='k')
        k = s.nd('SeparateColor', c=[at])
        s.k = [k.node.outputs[i] for i in range(3)] + [at.node.outputs['Alpha']]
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

    def done(s, colour, bump, amount, far=.05, var=.05, hue=.006):
        v = s.nd('MapRange', c=[s.luck, 0., 1., 1 - var * 2, 1 + var])
        h = s.nd('MapRange', c=[s.math('FRACT', s.math('MULTIPLY', s.luck, 7.13)), 0., 1., .5 - hue, .5 + hue])
        s.nt.links.new(s.nd('HueSaturation', c={'Hue': h, 'Value': v, 'Color': colour}), s.b.inputs['Base Color'])
        s.nt.links.new(s.nd('Bump', c={'Strength': amount, 'Distance': far, 'Height': bump}), s.b.inputs['Normal'])
        return s.m


def surfaces(T):
    M = {}
    # Baked top: k0 how brown, k1 how far down a crack, k2 bitten inside, k3 chocolate showing.
    s = Skin(T, .80, .22)
    wide, mid, fine = s.noise(.8, 4), s.noise(3.2, 4), s.noise(11, 3)
    x = s.more(s.more(s.more(s.k[0], wide, .20), mid, .24), fine, .22)
    c = s.ramp(x, [(0, '#F6C880'), (.22, '#E2AC68'), (.42, '#C78F58'), (.60, '#A67449'), (.78, '#7F573F'), (1, '#5E4334')])
    c = s.mix(s.math('MULTIPLY', s.k[1], .85), c, s.ramp(mid, [(.30, '#D9A460'), (.62, '#FACF86')]))
    inner = s.ramp(s.more(mid, fine, .5), [(.30, '#C4904F'), (.46, '#EDBE74'), (.68, '#FFDC98')])
    c = s.mix(s.k[2], c, inner)
    c = s.mix(s.k[3], c, s.ramp(mid, [(.3, '#3B2A22'), (.7, '#5A4032')]))
    v = s.nd('TexVoronoi', c={'Vector': s.here, 'Scale': 7.5})                  # sugar that did not melt
    luck = s.nd('SeparateColor', c=[v.node.outputs['Color']])
    sugar = s.math('MULTIPLY', s.step(v, .30, .16), s.step(luck, .56, .62))
    c = s.mix(s.math('MULTIPLY', sugar, .55), c, '#FFEFC8')
    M['cookie'] = s.done(c, s.math('ADD', s.math('ADD', fine, s.math('MULTIPLY', mid, .8)), s.math('MULTIPLY', sugar, .6)), 1., var=.06, hue=.008)
    s = Skin(T, .55, .30)
    M['chip'] = s.done(s.ramp(s.noise(2.5, 4), [(.3, '#40302A'), (.55, '#523B31'), (.75, '#6A5044')]), s.noise(6, 3), .30, var=.10, hue=.01)
    M['bit'] = [T.mat(h, rough=.9, spec=.12, var=.08, hue=.005, mottle=.18, mscale=5, bump=.5, bscale=9) for h in ('#F3C680', '#EAC07E', '#C0936A', '#9A785A')]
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


def waves(seed, parts):
    r = np.random.default_rng(seed)
    w = [(k, a * r.uniform(.6, 1.3), r.uniform(0, 2 * PI)) for k, a in parts]
    return lambda th: sum(a * np.sin(k * th + p) for k, a, p in w)


def drop(T, seed, v=20):
    """A chip: a fat drop with its tip pulled over, about one across."""
    r = np.random.default_rng(seed)
    prof = np.array([(.30, -.02), (.44, 0), (.50, .08), (.485, .19), (.41, .30), (.29, .40), (.17, .48), (.085, .55), (.035, .60)])
    prof[:, 1] *= r.uniform(.75, 1.1)
    w = waves(seed, ((2, .07), (3, .05), (5, .03)))
    th, way, pull = 2 * PI * np.arange(v) / v, r.uniform(0, 6.28), r.uniform(0, .16)
    P = np.array([[(a * (1 + w(t)) * math.cos(t) + pull * z * z * 4 * math.cos(way), a * (1 + w(t)) * math.sin(t) + pull * z * z * 4 * math.sin(way), z) for t in th] for a, z in prof])
    tip = P[-1].mean(0) + (0, 0, .015)
    n = len(prof)
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(n - 1) for i in range(v)]
    F += [(n * v, (n - 1) * v + i, (n - 1) * v + (i + 1) % v) for i in range(v)] + [(n * v + 1, i, (i + 1) % v) for i in range(v)]
    return T.mesh(P.reshape(-1, 3).tolist() + [tip.tolist(), [0, 0, .01]], F, 'chip')


def grain(T, seed, v=9, n=6):
    """A crumb, about one across."""
    r = np.random.default_rng(seed)
    a, th = np.linspace(.3, PI - .3, n)[:, None], 2 * PI * np.arange(v) / v
    P = np.stack([np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a) * np.ones(v)], -1) * .5
    P = (P * r.uniform(.62, 1.25, P.shape[:2])[..., None]).reshape(-1, 3).tolist() + [[0, 0, .42], [0, 0, -.42]]
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(n - 1) for i in range(v)]
    F += [(n * v, i, (i + 1) % v) for i in range(v)] + [(n * v + 1, (n - 1) * v + i, (n - 1) * v + (i + 1) % v) for i in range(v)]
    return T.mesh(P, F, 'grain', smooth=False)


def bites(rnd, where, count, R):
    """Circles that are gone, as (x, y, radius): the mouth, and the teeth along its edge."""
    out = []
    spread = {1: (0,), 2: (-36, 34), 3: (-58, 2, 60)}[count]
    for q in spread:
        a = math.radians(where + q + rnd.uniform(-7, 7))
        rb = {1: 2.35, 2: 1.95, 3: 1.75}[count] * rnd.uniform(.95, 1.06)
        far = R * {1: .80, 2: .90, 3: .98}[count] * rnd.uniform(.97, 1.04)
        cx, cy = far * math.cos(a), far * math.sin(a)
        out.append((cx, cy, rb))
        t = rnd.uniform(0, .3)
        while t < 2 * PI - .15:                                  # a row of teeth, each its own width
            w = rnd.uniform(.66, .96)
            out.append((cx + rb * math.cos(t), cy + rb * math.sin(t), w * rnd.uniform(.54, .60)))
            t += w / rb
    return out


def cookie(T, kit, rnd, seed, g, gone_at=None):
    """Build a cookie on the table. Returns a function saying how far inside the cookie a place is."""
    r = np.random.default_rng(seed)
    R, H = rnd.uniform(3.18, 3.36), rnd.uniform(1.12, 1.36)
    edge = waves(seed, ((2, .016), (3, .018), (5, .013), (8, .009), (13, .006)))
    mouth = bites(rnd, *gone_at, R) if gone_at else []

    def inside(x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        rim = R * (1 + edge(np.arctan2(y, x))) - np.hypot(x, y)
        bite = np.full(x.shape, -9 / .052)
        for a, b, c in mouth:
            bite = np.logaddexp(bite, (c - np.hypot(x - a, y - b)) / .052)
        return rim, bite * -.052

    a = np.arange(-3.7, 3.7 + STEP, STEP)
    X, Y = np.meshgrid(a, a)
    rim, bite = inside(X, Y)
    S = -.09 * np.logaddexp(-rim / .09, -bite / .09)             # corners between rim and bite are blunt too
    gy, gx = np.gradient(S, STEP)
    keep = S > 0
    near = ~keep & (np.pad(keep, 1)[2:, 1:-1] | np.pad(keep, 1)[:-2, 1:-1] | np.pad(keep, 1)[1:-1, 2:] | np.pad(keep, 1)[1:-1, :-2]
                    | np.pad(keep, 1)[2:, 2:] | np.pad(keep, 1)[:-2, :-2] | np.pad(keep, 1)[2:, :-2] | np.pad(keep, 1)[:-2, 2:])
    m = np.maximum(gx ** 2 + gy ** 2, .25)
    X, Y = np.where(near, X - S * gx / m, X), np.where(near, Y - S * gy / m, Y)   # pull the ragged edge of the grid on to the true edge
    rim, bite = inside(X, Y)
    q = np.clip(1 - rim / R, 0, 1)                               # 0 in the middle, 1 at the rim

    # The top: a low dome, hills, and plates of crust that have pulled apart.
    puff, hill, sand = field(seed + 1, .42, 3), field(seed + 2, 1.5, 3), field(seed + 3, 5, 2)
    Z = H * (1 - q ** 4.2) ** .52 * (.84 + .16 * (1 - q ** 2)) * (1 + .09 * puff(X, Y)) + .060 * hill(X, Y) + .042 * sand(X, Y)
    wx, wy, wx2, wy2 = (field(seed + k, f, 3) for k, f in ((4, .8), (5, .8), (6, 2.8), (7, 2.8)))
    U, V = X + .30 * wx(X, Y) + .09 * wx2(X, Y), Y + .30 * wy(X, Y) + .09 * wy2(X, Y)
    seeds = [(x * 1.38 + (y % 2) * .69 + r.uniform(-.42, .42), y * 1.22 + r.uniform(-.42, .42)) for x in range(-3, 4) for y in range(-3, 4)]
    D = np.stack([np.hypot(U - x, V - y) for x, y in seeds])
    who = D.argmin(0)
    D.sort(0)
    e = (D[1] - D[0]) / 2
    open_ = .015 + .165 * soft(field(seed + 8, .42, 3)(X, Y), -.75, .22) * soft(q, 1.0, .84)
    crack = np.clip(1 - e / open_, 0, 1) ** .55 * soft(open_, .02, .06)
    lift, tone = r.uniform(-.045, .055, len(seeds)), r.uniform(-.09, .09, len(seeds))
    body = soft(rim, 0, .35)
    Z = Z + (lift[who] * soft(e, 0, .15) + .06 * soft(e, 0, .45) - .34 * crack * (open_ / .18)) * body

    # Chips stand proud, with the dough swollen round them.
    chips, tries = [], 0
    want = rnd.randint(9, 14)
    while len(chips) < want and tries < 600:
        tries += 1
        t, d, s = rnd.uniform(0, 6.28), R * .84 * math.sqrt(rnd.random()), rnd.choice((.62, .85, .95, 1.05, 1.15)) * rnd.uniform(.94, 1.06)
        x, y = d * math.cos(t), d * math.sin(t)
        if all(math.hypot(x - u, y - v) > .62 + .30 * (s + w) - .12 * (len(chips) % 4 == 3) for u, v, w in chips):
            chips.append((x, y, s))
    for x, y, s in chips:
        d = np.hypot(X - x, Y - y)
        Z += .11 * np.exp(-((d - .50 * s) / .15) ** 2) * body - .10 * soft(d, .5 * s, .2) * body
        crack = crack * soft(d, .4, .75)
    top = Z.copy()

    # The bitten face slopes a little, so from above you see the pale inside.
    wide = .47 * (1 + .45 * field(seed + 9, 1.1, 3)(X, Y))
    fall = np.clip(bite / wide, 0, 1)
    raw = 1 - soft(fall, .80, 1.0)
    Z = Z * np.where(fall < 1, np.clip(fall, 0, 1) ** .62, 1) + raw * soft(fall, 0, .3) * (.075 * field(seed + 10, 3.2, 3)(X, Y))
    Z = np.where(near, 0, np.maximum(Z, .01))
    choc = np.zeros(X.shape)
    for x, y, s in chips:                                        # a chip the teeth went through
        b = float(inside(x, y)[1])
        if -.45 < b < .28:
            choc = np.maximum(choc, soft(np.hypot(X - x, Y - y), .50 * s, .36 * s) * raw)

    brown = rnd.uniform(.36, .46) + .38 * soft(q, .62, 1.0) + .15 * field(seed + 11, .5, 3)(X, Y) + tone[who]
    brown = brown + .10 * soft(e, .30, .0) * soft(open_, .05, .12)       # crust is browner along a crack
    K = np.stack([brown, crack * (1 - raw), raw, choc], -1)
    used = keep | near
    ids = np.full(X.shape, -1)
    ids[used] = np.arange(used.sum())
    f = np.stack([ids[:-1, :-1], ids[:-1, 1:], ids[1:, 1:], ids[1:, :-1]], -1).reshape(-1, 4)
    inner = np.stack([keep[:-1, :-1], keep[:-1, 1:], keep[1:, 1:], keep[1:, :-1]], -1).reshape(-1, 4).any(1)
    me = T.mesh(np.stack([X, Y, Z], -1)[used].tolist(), f[(f >= 0).all(1) & inner].tolist(), 'cookie')
    me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', K[used].astype(np.float32).ravel())
    T.put(me, kit['m']['cookie'], parent=g)
    for x, y, s in chips:
        rr, bb = (float(v) for v in inside(x, y))
        if bb < .30:
            continue
        i, j = int(round((x + 3.7) / STEP)), int(round((y + 3.7) / STEP))
        z = top[j - 3:j + 4, i - 3:i + 4].mean()
        w = 6
        slope = (top[j, i + w] - top[j, i - w]) / (2 * w * STEP), (top[j + w, i] - top[j - w, i]) / (2 * w * STEP)
        s2 = s * .92
        if rnd.random() < .28:                                   # some landed upside down: a flat round back
            T.put(rnd.choice(kit['drops']), kit['m']['chip'], (x, y, z + .20), (PI + slope[1] + rnd.gauss(0, .16), -slope[0] + rnd.gauss(0, .16), rnd.uniform(0, 6.28)), (s2, s2, s2 * .8), g)
        else:
            T.put(rnd.choice(kit['drops']), kit['m']['chip'], (x, y, z - .13 * s2), (slope[1] + rnd.gauss(0, .22), -slope[0] + rnd.gauss(0, .22), rnd.uniform(0, 6.28)), s2, g)
    return inside, R, 1 - (S > 0).sum() / (inside(*np.meshgrid(a, a))[0] > 0).sum()


def setup(T):
    return dict(m=surfaces(T), drops=[drop(T, 20 + i) for i in range(9)], grains=[grain(T, 70 + i) for i in range(10)])


def make(T, kit, state, i, rnd, g):
    """Build one cookie inside the group g, centred on it, lying on the table."""
    seed, bad = 1000 * i + (601 if state == 'bad' else 1), state == 'bad'
    where, count = BITES[i % len(BITES)] if bad else (rnd.uniform(0, 360), 0)
    a = math.radians(where)
    push = {0: 0, 1: .25, 2: .40, 3: .55}[count]                 # what is left sits in the middle of its place
    e = T.group((push * math.cos(a), push * math.sin(a), 0), parent=g)
    inside, R, lost = cookie(T, kit, rnd, seed, e, (where, count) if bad else None)
    if bad:
        g['lost'] = float(lost)
    room, m = CELL / 2 - .12, kit['m']
    todo = rnd.randint(34, 50) if bad else rnd.randint(1, 4)
    while todo:
        if bad:                                                  # crumbs lie where the piece was, and a little beyond
            t, d = a + rnd.gauss(0, .55 + .12 * count), R * (rnd.uniform(.35, 1.32))
        else:
            t, d = rnd.uniform(0, 6.28), R + rnd.uniform(.15, .7)
        x, y = d * math.cos(t), d * math.sin(t)
        s = rnd.choice((.07, .09, .12, .15, .20, .27, .36, .52) if bad else (.07, .10, .14)) * rnd.uniform(.8, 1.2)
        rim, bite = inside(x, y)
        todo -= 1
        if min(rim, bite) > -s * .55 or max(abs(x + e.location.x), abs(y + e.location.y)) + s * .6 > room:
            continue
        T.put(rnd.choice(kit['grains']), m['chip'] if rnd.random() < .07 and s < .25 else rnd.choice(m['bit']), (x, y, s * .30),
              (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 6.28)), (s * rnd.uniform(.9, 1.4), s, s * rnd.uniform(.6, .95)), e)

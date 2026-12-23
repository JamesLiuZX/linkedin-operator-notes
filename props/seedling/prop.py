# SPDX-License-Identifier: GPL-3.0-or-later
"""A small plant in a clay pot. Fresh, drooping, or dried to a crisp over cracked soil."""
import math

import bpy
import numpy as np

from table import PI, lin

ONE, MANY = 'plant', 'plants'
CELL = 9.8                                   # centimetres from one pot to the next
STATES = {'good': 10, 'mixed': 7, 'bad': 9}
WORDS = {'good': 'thriving', 'mixed': 'wilting', 'bad': 'dead'}
TABLE = 'denim'
SAYS = 'Left in its care for weeks. Nobody else was watering it.'
GOOD_FOR = ['something looked after for weeks', 'a slow failure', 'a rate with a middle state']

RIM, WELL, TOP, SOIL = 3.55, 2.98, 3.7, 3.08  # the rim outside and inside, its height, and where the soil comes to
FRESH = ('#4C8A2E', '#62A038', '#8CC04E')
WILT = ('#A89A34', '#C2A73E', '#8C9538', '#B08F3A')
DEAD = ('#7E5832', '#66462A', '#9A7444')


def rgb(h):
    return np.array(lin(h)[:3])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Noise:
    """Soft random relief: a handful of waves in random directions, finer and fainter each time."""
    def __init__(s, r, size, n=14):
        th, f = r.uniform(0, 2 * PI, n), (2 * PI / size) * 2 ** r.uniform(-.3, 1.7, n)
        s.k, s.p, s.a = np.stack([f * np.cos(th), f * np.sin(th)]), r.uniform(0, 2 * PI, n), (2 * PI / size / f) ** .6
        s.a /= np.sqrt((s.a ** 2).sum() / 2)

    def __call__(s, x, y):
        return (s.a * np.sin(np.multiply.outer(x, s.k[0]) + np.multiply.outer(y, s.k[1]) + s.p)).sum(-1)


class Bits:
    """Collects patches of surface and hands them over as one mesh, coloured at every point."""
    def __init__(s):
        s.V, s.F, s.C, s.U, s.n = [], [], [], [], 0

    def grid(s, P, C, U=None, keep=None):
        """P is rows by columns of points. keep drops the squares that are not wanted."""
        h, w = P.shape[:2]
        g = np.arange(h * w).reshape(h, w)
        F = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1)
        F = F[keep] if keep is not None else F.reshape(-1, 4)
        s.V.append(P.reshape(-1, 3))
        s.F.append(F + s.n)
        C = np.broadcast_to(C, (h, w, C.shape[-1]))
        s.C.append((C if C.shape[-1] == 4 else np.concatenate([C, np.zeros((h, w, 1))], -1)).reshape(-1, 4))
        s.U.append((U if U is not None else np.zeros((h, w, 2))).reshape(-1, 2)[F])
        s.n += h * w

    def lumps(s, at, size, col, r, squash=.75):
        """Small rough grains, each a different potato."""
        u, v = np.meshgrid(np.linspace(0, 2 * PI, 8), np.linspace(-PI / 2, PI / 2, 5))
        S = np.stack([np.cos(v) * np.cos(u), np.cos(v) * np.sin(u), np.sin(v) * squash], -1)
        for p, q, c in zip(at, size, col):
            k = 1 + r.uniform(-.28, .28, (5, 8, 1))
            k[:, -1], k[0], k[-1] = k[:, 0], k[0, 0], k[-1, 0]
            M = np.linalg.qr(r.normal(size=(3, 3)))[0]
            s.grid((S * k * q * r.uniform(.75, 1.3, 3)) @ M + p, np.asarray(c))

    def mesh(s):
        V, F, C, U = (np.concatenate(q) for q in (s.V, s.F, s.C, s.U))
        me = bpy.data.meshes.new('bits')
        me.from_pydata(V.tolist(), [], F.tolist())
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel())
        me.uv_layers.new(name='leaf').data.foreach_set('uv', U.astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.update()
        return me


# ---- surfaces ---------------------------------------------------------------
class Nodes:
    """Shorthand for wiring a material."""
    def __init__(s, T, name):
        s.m, nt, s.b = T._new(name)
        s.N, s.L = nt.nodes, nt.links

    def new(s, kind, **given):
        n = s.N.new('ShaderNode' + kind)
        for k, q in given.items():
            s.to(q, n.inputs[k.replace('_', ' ')])
        return n

    def to(s, q, socket):
        if isinstance(q, bpy.types.NodeSocket):
            s.L.new(q, socket)
        else:
            socket.default_value = q

    def math(s, op, *given):
        n = s.N.new('ShaderNodeMath')
        n.operation = op
        for k, q in enumerate(given):
            s.to(q, n.inputs[k])
        return n.outputs[0]

    def ramp(s, x, a, b, lo=0., hi=1.):
        n = s.new('MapRange', Value=x, From_Min=a, From_Max=b, To_Min=lo, To_Max=hi)
        n.interpolation_type = 'SMOOTHSTEP'
        return n.outputs[0]

    def noise(s, scale, detail=5, w=None):
        n = s.new('TexNoise', Scale=scale, Detail=detail)
        if w is not None:
            n.noise_dimensions = '4D'
            s.to(w, n.inputs['W'])
        s.L.new(s.new('TexCoord').outputs['Object'], n.inputs['Vector'])
        return n.outputs[0]

    def mix(s, f, a, b):
        n = s.N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        for q, k in ((f, 0), (a, 6), (b, 7)):
            s.to(q, n.inputs[k])
        return n.outputs[2]

    def finish(s, col, rough, height=None, strength=.5, far=.05, spec=.15):
        s.to(col, s.b.inputs['Base Color'])
        s.to(rough, s.b.inputs['Roughness'])
        s.b.inputs['Specular IOR Level'].default_value = spec
        if height is not None:
            s.L.new(s.new('Bump', Height=height, Strength=strength, Distance=far).outputs[0], s.b.inputs['Normal'])
        return s.m


def clay(T, lime):
    """Unglazed terracotta with the white bloom that hard water leaves."""
    n = Nodes(T, 'clay')
    who = n.new('ObjectInfo').outputs['Random']
    w = n.math('MULTIPLY', who, 40.)
    big, fine = n.noise(.75, 7, w), n.noise(9., 4)
    bloom = n.math('MULTIPLY', n.ramp(n.math('MULTIPLY_ADD', fine, .22, big), .56, .78), lime)
    body = n.new('HueSaturation', Color=lin('#B65E3A'), Value=n.math('MULTIPLY_ADD', fine, .5, n.math('MULTIPLY_ADD', who, .16, .66)),
                 Hue=n.math('MULTIPLY_ADD', who, .012, .494)).outputs[0]
    return n.finish(n.mix(bloom, body, lin('#D8C6B2')), .92, n.math('MULTIPLY_ADD', bloom, .5, fine), .45, .05)


def earth(T):
    n = Nodes(T, 'earth')
    at = n.new('Attribute')
    at.attribute_name = 'tint'
    a, b = n.noise(5., 6), n.noise(22., 3)
    v = n.math('MULTIPLY', n.math('MULTIPLY_ADD', a, 1.0, .5), n.math('MULTIPLY_ADD', b, .7, .65))
    return n.finish(n.new('HueSaturation', Color=at.outputs['Color'], Value=v).outputs[0], 1., n.math('MULTIPLY_ADD', b, .6, a), .9, .08, .05)


def leafy(T):
    """A leaf, lit through as well as on top. The veins are drawn from where each point is on the leaf."""
    n = Nodes(T, 'leaf')
    at, uv = n.new('Attribute'), n.new('UVMap')
    at.attribute_name, uv.uv_map = 'tint', 'leaf'
    xy = n.new('SeparateXYZ', Vector=uv.outputs[0])
    a, u = n.math('ABSOLUTE', xy.outputs['X']), xy.outputs['Y']
    mid = n.ramp(a, .03, .085, 1., 0.)
    slant = n.math('SUBTRACT', n.math('MULTIPLY', u, 7.), n.math('MULTIPLY', n.math('POWER', a, .85), 2.1))
    wave = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', slant), .5))                       # .5 on a vein, 0 between two
    side = n.math('MULTIPLY', n.ramp(wave, .40, .49), n.ramp(a, .75, 1., 1., 0.))
    vein = n.math('MULTIPLY', n.math('MAXIMUM', mid, n.math('MULTIPLY', side, .6)), at.outputs['Alpha'])
    blot, fine = n.noise(1.6, 5), n.noise(14., 4)
    v = n.math('MULTIPLY', n.math('MULTIPLY_ADD', blot, .5, .75), n.math('MULTIPLY_ADD', fine, .25, .875))
    body = n.new('HueSaturation', Color=at.outputs['Color'], Value=v).outputs[0]
    pale = n.new('HueSaturation', Color=at.outputs['Color'], Value=2.1, Saturation=.72).outputs[0]
    col = n.mix(n.math('MULTIPLY', vein, .62), body, pale)
    quilt = n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(wave, .5, .1), .55), at.outputs['Alpha'])
    puff = n.math('MULTIPLY_ADD', fine, .25, n.math('SUBTRACT', quilt, vein))
    n.finish(col, .62, puff, .55, .07, .22)
    glow = n.new('BsdfTranslucent', Color=n.new('HueSaturation', Color=col, Value=1.5, Saturation=1.1).outputs[0])
    both = n.new('MixShader')
    both.inputs[0].default_value = .24
    n.L.new(n.b.outputs[0], both.inputs[1])
    n.L.new(glow.outputs[0], both.inputs[2])
    out = next(q for q in n.N if q.type == 'OUTPUT_MATERIAL')
    n.L.new(both.outputs[0], out.inputs['Surface'])
    return n.m


# ---- soil -------------------------------------------------------------------
def soil(B, r, state):
    """Dark and crumbly when it is watered. Pale, shrunk from the pot and split into plates when it is not."""
    if state != 'bad':
        wet, dry = (rgb('#2E2018'), rgb('#49352A')) if state == 'good' else (rgb('#4F3B2C'), rgb('#73583F'))
        th, q = np.meshgrid(np.linspace(0, 2 * PI, 73), np.linspace(0, 1, 27))
        x, y = q * (WELL + .02) * np.cos(th), q * (WELL + .02) * np.sin(th)
        a, b = Noise(r, 1.7), Noise(r, .5)
        h = .055 * a(x, y) + .045 * b(x, y)
        t = smooth(-1.2, 1.2, b(x, y) + .6 * a(x, y))[..., None]
        B.grid(np.stack([x, y, SOIL + h + .05 * q ** 6], -1), wet * (1 - t) + dry * t)
        n = 95
        R, A = (WELL - .12) * np.sqrt(r.random(n)), r.uniform(0, 2 * PI, n)
        kind = r.random(n)
        col = np.where(kind[:, None] < .80, wet * r.uniform(.7, 1.9, (n, 1)), np.where(kind[:, None] < .90, rgb('#D9D2C2'), rgb('#6E4A2C')))
        size = np.where(kind < .80, r.uniform(.07, .19, n), r.uniform(.05, .10, n))
        B.lumps(np.stack([R * np.cos(A), R * np.sin(A), np.full(n, SOIL + .06)], 1), size, col, r)
        return
    s, wide = np.linspace(-WELL, WELL, 76), 2.74
    x, y = np.meshgrid(s, s)
    n1, n2, n3 = Noise(r, 1.1), Noise(r, 1.1), Noise(r, .45)
    X, Y = x + .13 * n1(x, y), y + .13 * n2(x, y)
    seeds = []
    while len(seeds) < 13:                                               # plates of roughly even size
        p = r.uniform(-WELL, WELL, 2)
        if np.hypot(*p) < WELL and all(np.hypot(*(p - q)) > 1.05 for q in seeds) or r.random() < .002:
            seeds.append(p)
    d = np.stack([np.hypot(X - a, Y - b) for a, b in seeds])
    o = np.sort(d, 0)
    edge = np.minimum((o[1] - o[0]) / 2, wide + .06 * n1(x, y) - np.hypot(x, y))        # how far from the nearest crack
    tilt = r.uniform(-.05, .05, (len(seeds), 3))[np.argmin(d, 0)]
    gap = 1 - smooth(.015, .10, edge)
    z = SOIL - .10 + tilt[..., 0] + tilt[..., 1] * x + tilt[..., 2] * y + .07 * (1 - smooth(0, .5, edge)) + .02 * n3(x, y) - .55 * gap
    t = smooth(-1.4, 1.4, n3(x, y) + .5 * n1(x, y))[..., None]
    c = (rgb('#A78C6A') * (1 - t) + rgb('#C6AE8A') * t) * (1 - gap[..., None]) + rgb('#20160F') * gap[..., None]
    q = np.hypot(x, y)
    B.grid(np.stack([x, y, z], -1), c, keep=np.maximum.reduce([q[:-1, :-1], q[1:, 1:], q[:-1, 1:], q[1:, :-1]]) < WELL + .05)
    n = 26
    R, A = (WELL - .3) * np.sqrt(r.random(n)), r.uniform(0, 2 * PI, n)
    B.lumps(np.stack([R * np.cos(A), R * np.sin(A), np.full(n, SOIL + .03)], 1), r.uniform(.04, .10, n), rgb('#B79C78') * r.uniform(.6, 1.1, (n, 1)), r)


# ---- leaves -----------------------------------------------------------------
def through(pts, n):
    """A smooth line through a few points, n steps of equal length."""
    P = np.array(pts, float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    t, out = np.linspace(0, 1, 16, endpoint=False)[:, None], []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    Q = np.concatenate(out + [P[-2:-1]])
    go = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, go[-1], n), go, Q[:, k]) for k in range(2)], 1)


def leaf(B, r, way, path, wide, col, tip, at=(0, 0), fold=.22, roll=0., sag=0., ruffle=.06, twist=0., crumple=0., drift=0., burnt=0., veins=1., stalk=.2, inside=True):
    """One leaf. path is its middle line, as (how far out, how high) points. wide is half its width.
    fold lifts both halves, roll curls the edges in, sag lets them hang, burnt is how far the brown has crept."""
    n, m = 34, 17
    P, a = through(path, n), np.linspace(-1, 1, m)[None]
    u = np.linspace(0, 1, n)[:, None]
    q = np.clip((u - stalk) / (1 - stalk), 0, 1)
    w = np.maximum(wide * q ** .55 * (1 - q) ** .72 / .423, .085 * (1 - q) ** .5 + .004)
    w = w * (1 + .045 * np.sin(2 * PI * 7.5 * q + np.sign(a) * .8) * np.abs(a) ** 3 + r.normal(0, .015))
    if roll:
        c = roll * (.45 + .55 * q) + 1e-6
        X, Z = w * np.sin(a * c) / c, w * (1 - np.cos(a * c)) / c
    else:
        X, Z = w * a, np.zeros((n, m))
    Z = Z + w * (fold * np.abs(a) ** 1.3 - sag * np.abs(a) ** 1.7) + ruffle * a * a * np.sin(2 * PI * 2.3 * q + r.uniform(0, 6.3) + np.sign(a) * 1.2) * np.sin(PI * np.clip(q, 0, 1)) ** .5
    k = twist * q
    X, Z = X * np.cos(k) - Z * np.sin(k), X * np.sin(k) + Z * np.cos(k)
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    if crumple:
        Z = Z + crumple * Noise(r, .75)(q * 3.2 + 9 * r.random(), a * wide) * np.minimum(1, w / .25)
    out, up = P[:, :1] - t[:, 1:] * Z, P[:, 1:] + t[:, :1] * Z
    lean = drift * u ** 2
    x, y = at[0] + out * np.cos(way + lean) - X * np.sin(way), at[1] + out * np.sin(way + lean) + X * np.cos(way)
    if inside:                                                           # rest on the soil and on the rim, never in them
        far = np.hypot(x, y)
        up = np.maximum(up, np.where(far < WELL - .05, SOIL + .10, np.where(far < RIM + .06, TOP + .05, .03)))
    else:
        up = np.maximum(up, .03)
    e = smooth(1.05 - burnt, 1.2 - burnt * .6, np.maximum(np.abs(a), q ** 2 * 1.02) + .10 * Noise(r, .5)(q * 3, a * wide))[..., None]
    c = np.asarray(col) * (1.10 - .16 * np.abs(a) - .10 * q)[..., None] * (1 - e) + np.asarray(tip) * e
    B.grid(np.stack([x, y, up], -1), np.concatenate([c, np.full((n, m, 1), veins)], -1), np.stack(np.broadcast_arrays(a, q), -1))


def setup(T):
    pot = [(0, .3), (2.2, .02), (2.38, .0), (2.46, .06), (3.02, 2.55), (3.40, 2.60), (3.49, 2.68), (3.52, 2.80), (RIM, 3.46), (3.53, 3.58), (3.46, 3.66), (3.37, TOP),
           (3.18, TOP), (3.07, 3.67), (3.0, 3.58), (WELL, 3.46), (2.93, 2.9), (2.88, 2.35), (0, 2.35)]
    return dict(pot=T.lathe(pot, 72, 'pot'), clay={'good': clay(T, .55), 'mixed': clay(T, .70), 'bad': clay(T, .95)}, earth=earth(T), leaf=leafy(T))


def make(T, k, state, i, rnd, g):
    """Pot, soil and leaves inside the group g, centred on it, standing on the table."""
    r, turn = np.random.default_rng(rnd.randrange(1 << 30)), rnd.uniform(0, 2 * PI)
    size = rnd.uniform(.98, 1.03)
    T.put(k['pot'], k['clay'][state], rot=(0, 0, turn), scale=(size, size, 1), parent=g)
    E, L = Bits(), Bits()
    soil(E, r, state)
    tone = rnd.uniform(.90, 1.10)
    hue = np.array((1 + rnd.uniform(-.10, .14), 1, 1 + rnd.uniform(-.1, .1)))
    U = rnd.uniform
    if state == 'good':
        n = 7 + i % 3                                                    # big ones low and wide, small ones upright in the middle
        for j in range(n):
            way, q = turn + j * 2.399 + U(-.14, .14), j / (n - 1)
            far, high = (4.2 - 2.7 * q ** 1.15) * U(.94, 1.06), .95 + .75 * q + U(-.1, .15)
            path = [(.10, SOIL), (far * .30, SOIL + high * .72), (far * .66, SOIL + high * 1.08), (far, SOIL + high * U(.85, 1.15))]
            leaf(L, r, way, path, (1.36 - .70 * q) * U(.93, 1.08), rgb(FRESH[min(2, int(q * 2.99))]) * tone * hue * U(.92, 1.08), rgb('#A7BE62'),
                 fold=U(.16, .34), ruffle=U(.04, .10), drift=U(-.12, .12), burnt=.08)
    elif state == 'mixed':
        n = 6 + i % 3
        for j in range(n):
            way, q = turn + j * 2.399 + U(-.30, .30), j / (n - 1)
            if j < n - 2 and rnd.random() < .72:                         # over the rim and hanging
                path = [(.10, SOIL), (1.25, SOIL + U(.75, 1.05)), (2.55, SOIL + U(1.05, 1.35)), (3.5, TOP + U(.16, .30)), (U(3.95, 4.2), TOP - U(.25, .6)), (U(4.2, 4.7), TOP - U(1.1, 2.0))]
                wide = U(.86, 1.12)
            elif j < n - 2:                                              # only just reaching it
                path = [(.10, SOIL), (.9, SOIL + U(.8, 1.1)), (1.9, SOIL + U(.95, 1.2)), (2.8, TOP + U(.22, .34)), (U(3.3, 3.6), TOP + .10)]
                wide = U(.68, .88)
            else:                                                        # limp in the middle
                far = U(1.4, 2.4)
                path = [(.08, SOIL), (far * .4, SOIL + U(.8, 1.1)), (far * .8, SOIL + U(.6, .9)), (far, SOIL + U(.15, .35))]
                wide = U(.46, .70)
            leaf(L, r, way, path, wide, rgb(rnd.choice(WILT)) * tone * hue * U(.85, 1.1), rgb('#7C5428'),
                 fold=0, sag=U(.35, .75), ruffle=U(.05, .13), twist=U(-.6, .6), drift=U(-.4, .4), burnt=U(.12, .48), veins=.9)
    else:
        n = 6 + i % 2
        for j in range(n):
            way, q = turn + j * 2.399 + U(-.35, .35), j / (n - 1)
            if j < 4:                                                    # fallen over the rim
                path = [(.10, SOIL + .05), (.95, SOIL + U(.3, .6)), (2.1, SOIL + U(.25, .5)), (2.95, TOP + U(.12, .22)), (3.6, TOP + U(.10, .24)),
                        (U(4.1, 4.3), TOP - U(.2, .5)), (U(4.45, 4.75), TOP - U(.8, 1.5))]
            else:                                                        # lying on the soil
                far = U(1.5, 2.5)
                path = [(.08, SOIL + .05), (far * .35, SOIL + U(.25, .5)), (far * .7, SOIL + U(.15, .3)), (far, SOIL + U(.12, .4))]
            leaf(L, r, way, path, (.92 if j < 4 else .62) * U(.85, 1.1), rgb(DEAD[(i + j) % 3]) * tone * U(.85, 1.2), rgb('#3E2A1A'),
                 fold=0, roll=U(1.5, 2.5), ruffle=U(.06, .14), twist=U(-1.1, 1.1), crumple=U(.05, .09), drift=U(-.5, .5), burnt=U(.12, .35), veins=.55)
        for _ in range(1 + i % 2):                                       # one or two have dropped on to the table, on the sunny side
            a, th, s = U(1.5, 3.6), U(0, 2 * PI), U(1.5, 2.0)
            leaf(L, r, th, [(-s / 2, .12), (-s / 6, .30), (s / 5, .26), (s / 2, .10)], U(.42, .58), rgb(DEAD[rnd.randrange(3)]) * U(1.0, 1.3), rgb('#3E2A1A'),
                 at=(4.12 * math.cos(a), 4.12 * math.sin(a)), roll=U(1.3, 2.2),
                 ruffle=.10, crumple=.07, twist=U(-.8, .8), burnt=.22, veins=0., stalk=.16, inside=False)
        n = 12                                                           # and crumbled
        R, A = r.uniform(3.75, 4.75, n), r.uniform(1.0, 4.4, n)
        L.lumps(np.stack([R * np.cos(A), R * np.sin(A), np.full(n, .04)], 1), r.uniform(.04, .10, n), np.c_[rgb(DEAD[0]) * r.uniform(.7, 1.3, (n, 1)), np.zeros(n)], r, .4)
    T.put(E.mesh(), k['earth'], scale=(size, size, 1), parent=g)
    T.put(L.mesh(), k['leaf'], parent=g)

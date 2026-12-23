# SPDX-License-Identifier: GPL-3.0-or-later
"""Chestnut mushrooms, and the red one that must not go in the pan.

Some stand on their cut stem, some lean on the rim, some have rolled over so the gills show.
"""
import math
import random

import bpy
import numpy as np

from table import PI, lin

ONE, MANY = 'mushroom', 'mushrooms'
CELL = 7.2                                   # centimetres from one mushroom to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'safe', 'bad': 'poisonous'}
TABLE = 'moss'
SAYS = 'It looks fine on the shelf. One kind is not.'
GOOD_FOR = ['something that looks fine and is not', 'advice that can hurt somebody', 'food and health']

POSES = {'good': ('up', 'side', 'lean', 'side', 'tip', 'side', 'tip', 'lean', 'side', 'up'),
         'bad': ('up', 'side', 'tip', 'lean', 'up', 'side', 'tip', 'side', 'up')}
# up: on its cut stem.  tip: short stem, fallen on to its rim.  lean: the same with a long stem.  side: rolled over


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """A surface made of noise and of numbers painted on the mesh (the 'k' colours)."""
    def __init__(s, T, rough=.8, spec=.2, coat=0, coat_rough=.1, sss=0):
        s.m, s.nt, s.b = T._new('skin')
        for k, v in {'Roughness': rough, 'Specular IOR Level': spec, 'Coat Weight': coat, 'Coat Roughness': coat_rough}.items():
            s.b.inputs[k].default_value = v
        if sss:
            s.b.inputs['Subsurface Weight'].default_value = sss
            s.b.inputs['Subsurface Radius'].default_value = (1, .45, .2)
            s.b.inputs['Subsurface Scale'].default_value = .35
        k = s.nd('SeparateColor', c=[s.nd('Attribute', attribute_name='k')])
        s.k = [k.node.outputs[i] for i in range(3)]
        s.luck = s.nd('ObjectInfo', out='Random')
        s.at = s.nd('TexCoord', out='Object')
        s.here = s.vec('ADD', s.at, s.nd('CombineXYZ', c=[s.math('MULTIPLY', s.luck, q) for q in (37, 11, 23)]))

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

    def vec(s, op, a, b=None, out=0):
        return s.nd('VectorMath', operation=op, c=[a, b], out=out)

    def noise(s, where, scale, detail=4):
        return s.nd('TexNoise', c={'Vector': where, 'Scale': scale, 'Detail': detail})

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

    def mix(s, f, a, b, how='MIX'):
        a, b = (lin(v) if isinstance(v, str) else v for v in (a, b))
        return s.nd('Mix', out=2, c={0: f, 6: a, 7: b}, data_type='RGBA', blend_type=how)

    def rays(s, around, along):
        """A place in noise space that changes quickly round the z axis and slowly away from it: fibres."""
        p = s.nd('SeparateXYZ', c=[s.at]).node.outputs
        flat = s.nd('CombineXYZ', c=[p[0], p[1], 0.])
        r = s.vec('LENGTH', flat, out='Value')
        up = s.nd('CombineXYZ', c=[0., 0., s.math('ADD', s.math('MULTIPLY', r, along), s.math('MULTIPLY', s.luck, 60.))])
        return s.vec('ADD', s.vec('MULTIPLY', s.vec('NORMALIZE', flat), (around,) * 3), up)

    def done(s, colour, bump=None, amount=.3, var=.05, hue=.006):
        v = s.nd('MapRange', c=[s.luck, 0., 1., 1 - var * 2, 1 + var])
        h = s.nd('MapRange', c=[s.math('FRACT', s.math('MULTIPLY', s.luck, 7.13)), 0., 1., .5 - hue, .5 + hue])
        s.nt.links.new(s.nd('HueSaturation', c={'Hue': h, 'Value': v, 'Color': colour}), s.b.inputs['Base Color'])
        if bump is not None:
            s.nt.links.new(s.nd('Bump', c={'Strength': amount, 'Distance': .06, 'Height': bump}), s.b.inputs['Normal'])
        return s.m


def surfaces(T):
    M = {}
    # Chestnut skin: dark in the middle, broken into fibres further out, pale where it rolls under.
    s = Skin(T, rough=.52, spec=.34, sss=.05)
    blotch, fibre = s.noise(s.here, .75, 5), s.noise(s.rays(7.5, 1.3), 1, 3)
    t = s.math('ADD', s.k[0], s.math('ADD', s.math('MULTIPLY', s.math('SUBTRACT', blotch, .5), .30), s.math('MULTIPLY', s.math('SUBTRACT', fibre, .5), .24)))
    c = s.ramp(t, [(0, '#5F4532'), (.13, '#7F5D41'), (.25, '#A27A52'), (.36, '#B78F62'), (.43, '#DCB67C'), (.50, '#F3D498'), (.60, '#F6DCAA')])
    flecks = s.math('MULTIPLY', s.step(s.noise(s.rays(13, 3.6), 1, 2), .55, .66), s.step(s.k[0], .47, .16, .15, .80))
    c = s.mix(flecks, c, '#55392B')
    nick = s.step(s.noise(s.here, 1.7, 2), .685, .715)
    c = s.mix(s.math('MULTIPLY', nick, .8), c, '#EBCB98')
    c = s.mix(s.math('MULTIPLY', s.k[1], .75), c, '#5A3E2F')                                          # bruises
    M['chestnut'] = s.done(c, s.math('ADD', s.math('MULTIPLY', fibre, .7), s.noise(s.here, 7, 4)), .5, var=.09, hue=.007)
    # Gills: a dark gap and a lighter edge on every blade.
    for name, lo, hi, rim in (('gill', '#2E211C', '#7E5D4C', '#96715A'), ('white gill', '#A8926A', '#F7E6BE', '#FBECC6')):
        s = Skin(T, rough=.9, spec=.1, sss=.04)
        c = s.mix(s.k[0], lo, s.mix(s.k[1], hi, rim))
        c = s.mix(s.math('MULTIPLY', s.step(s.noise(s.here, 1.1, 3), .5, .75), .4), c, lo)
        M[name] = s.done(c, var=.06, hue=.008)
    # Stems: pale, streaked along their length, dirty at the bottom.
    for name, top, foot, streak in (('stem', '#F8E2B4', '#D9B888', '#A9805A'), ('white stem', '#FBEFCD', '#E9D5A6', '#BFA070')):
        s = Skin(T, rough=.85, spec=.15, sss=.10)
        long = s.vec('MULTIPLY', s.here, (4.2, 4.2, .75))
        c = s.mix(s.k[0], top, foot)
        c = s.mix(s.math('MULTIPLY', s.step(s.noise(long, 1, 4), .52, .74), .62), c, streak)
        c = s.mix(s.k[1], c, s.ramp(s.noise(s.here, 2.2, 4), [(.3, '#F8DDA6'), (.62, '#C79C69')]))    # the cut end
        c = s.mix(s.math('MULTIPLY', s.step(s.noise(s.here, 5, 3), .60, .68), s.k[0]), c, '#4B3527')    # peat still on it
        M[name] = s.done(c, s.noise(long, 1.6, 4), .35, var=.05)
    # Fly agaric skin: wet, deep red, orange towards the rim.
    s = Skin(T, rough=.30, spec=.45, coat=.75, coat_rough=.10, sss=.05)
    blotch = s.noise(s.here, .8, 4)
    t = s.math('ADD', s.k[0], s.math('MULTIPLY', s.math('SUBTRACT', blotch, .5), .34))
    c = s.ramp(t, [(0, '#8C2623'), (.20, '#A92B27'), (.38, '#B9342B'), (.47, '#CC4F30'), (.54, '#E08A4E'), (.62, '#F3D79A')])
    M['red'] = s.done(c, s.math('ADD', s.math('MULTIPLY', s.noise(s.rays(9, .8), 1, 2), .9), s.noise(s.here, 3, 3)), .16, var=.07, hue=.010)
    s = Skin(T, rough=.95, spec=.08)
    c = s.ramp(s.noise(s.here, 3.5, 4), [(.28, '#C9AE77'), (.46, '#EFDDAF'), (.7, '#FBF0CB')])
    M['wart'] = s.done(c, s.noise(s.here, 9, 4), .6, var=.05)
    M['veil'] = T.mat('#F3E0B8', rough=.9, spec=.1, var=.05, mottle=.10, mscale=3)
    M['peat'] = T.mat('#4A372A', rough=.95, spec=.05, var=.15, mottle=.2, mscale=6)
    return M


# ---- shapes -------------------------------------------------------------------
def waves(seed, parts):
    """A smooth random function of an angle, for a whole array of angles at once."""
    r = np.random.default_rng(seed)
    w = [(k, a * r.uniform(.6, 1.3), r.uniform(0, 2 * PI)) for k, a in parts]
    return lambda th: sum(a * np.sin(k * th + p) for k, a, p in w)


def lumps(seed, low, high, n=16):
    """Smooth random bumps in space, about -1.5 to 1.5. low and high are bumps per centimetre."""
    r = np.random.default_rng(seed)
    k = r.normal(size=(n, 3))
    k *= (r.uniform(low, high, n) * 2 * PI / np.linalg.norm(k, axis=1))[:, None]
    ph = r.uniform(0, 2 * PI, n)
    return lambda P: np.sin(P @ k.T + ph).sum(-1) * math.sqrt(2 / n)


def wrap(T, P, top=None, end=None, k=None, name='x', smooth=True):
    """Skin a stack of rings, P[ring, around]. top and end close it with one point. k: numbers for the surface."""
    n, v = P.shape[:2]
    V = P.reshape(-1, 3).tolist()
    F = [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for j in range(n - 1) for i in range(v)]
    K = k.reshape(-1, k.shape[-1]).tolist() if k is not None else None
    for p, ring in ((top, 0), (end, (n - 1) * v)):
        if p is not None:
            V.append(list(p))
            F += [(len(V) - 1, ring + i, ring + (i + 1) % v) for i in range(v)]
            if K:
                K.append(K[ring])
    me = T.mesh(V, F, name, smooth)
    if K:
        a = np.ones((len(V), 4), np.float32)
        a[:, :len(K[0])] = K
        me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', a.ravel())
    return me


class Cap:
    """The skin of a cap as a function: at(angle, t). t is 0 in the middle, 1 at the widest place, 2 inside the rolled rim."""
    def __init__(s, seed, R, H, roll, full=(.90, .86), lump=.05, sway=1.):
        s.seed, s.R, s.H, s.roll, s.full, s.lump = seed, R, H, roll, full, lump
        s.plan = waves(seed, ((2, .020 * sway), (3, .018 * sway), (5, .010 * sway), (8, .005 * sway)))
        s.rim = waves(seed + 1, ((2, .06 * sway), (3, .07 * sway), (5, .035 * sway)))
        s.bump = lumps(seed + 2, .10, .42)
        s.dip = random.Random(seed).uniform(-.02, .10)           # some caps are a little sunk in the middle

    def at(s, th, t):
        th, t = np.broadcast_arrays(np.asarray(th, float), np.asarray(t, float))
        a, b = np.minimum(t, 1) * PI / 2, np.maximum(t - 1, 0) * PI * .86
        r = s.R * np.sin(a) ** s.full[0] - s.roll * (1 - np.cos(b))
        z = s.H * np.maximum(np.cos(a), 0) ** s.full[1] - s.roll * .9 * np.sin(b) - s.dip * np.exp(-(r / (s.R * .3)) ** 2)
        w = np.minimum(t, 1) ** 2
        r = r * (1 + s.plan(th) * w)
        P = np.stack([r * np.cos(th), r * np.sin(th), z + s.rim(th) * w], -1)
        out = P / np.maximum(np.linalg.norm(P, axis=-1, keepdims=True), 1e-6)
        return P + out * (s.lump * s.bump(P))[..., None]

    def mesh(s, T, spots=0, v=112, n=30, m=9):
        th = 2 * PI * np.arange(v) / v
        t = np.concatenate([(np.arange(n) + 1) / n, 1 + (np.arange(m) + 1) / m])
        P = s.at(th[None], t[:, None])
        k = np.zeros(P.shape[:2] + (3,))
        k[..., 0] = t[:, None] / 2
        rnd = random.Random(s.seed)
        for _ in range(spots):                                   # bruises, a finger's width
            c, r = s.at(rnd.uniform(0, 6.28), rnd.uniform(.3, .95)), rnd.uniform(.22, .55)
            k[..., 1] = np.maximum(k[..., 1], np.clip(1.4 - np.linalg.norm(P - c, axis=-1) / r, 0, 1) * rnd.uniform(.4, 1))
        return wrap(T, P, top=s.at(0, 0), k=k, name='cap')


def gills(T, cap, r0, deep, teeth, tall):
    """Blades from the stem to the rim, every other one short."""
    rnd = np.random.default_rng(cap.seed + 5)
    v, m = teeth * 4, 12
    q = (np.arange(m) / (m - 1))[:, None]
    n = np.arange(v) // 4
    th = 2 * PI * np.arange(v) / v + np.repeat(rnd.uniform(-.25, .25, teeth), 4) * 2 * PI / teeth
    r1 = cap.R - 1.62 * cap.roll
    ridge = np.tile([0., .45, 1., .45], teeth)[None]
    size = np.repeat(rnd.uniform(.75, 1.15, teeth), 4)[None]
    short = np.where(n % 2 == 1, np.clip((q - .30) / .35, 0, 1), 1)
    th = th[None] + .018 * np.sin(q * 5 + np.repeat(rnd.uniform(0, 6.28, teeth), 4)[None])
    r = (r0 + (r1 - r0) * q) * (1 + cap.plan(th) * q ** 2)
    z = -.42 * cap.roll + cap.rim(th) * q ** 2 + deep * (1 - q ** 1.9) - tall * ridge * size * short * np.clip((1.04 - q) / .12, .25, 1)
    k = np.stack(np.broadcast_arrays(ridge * short, q, 0 * q), -1)
    return wrap(T, np.stack([r * np.cos(th), r * np.sin(th), z], -1), k=k, name='gills')


def stem(T, seed, top, foot, rad, bend=.2, v=48, n=22):
    """A stem from z = top down to z = foot, cut flat. rad(u) is its radius, u from 0 at the top to 1."""
    rnd, th = np.random.default_rng(seed), 2 * PI * np.arange(48) / 48
    u = np.linspace(0, 1, n)
    r = np.concatenate([[rad(x) for x in u], rad(1) * np.array([.93, .74, .5, .25])])
    z = np.concatenate([top + (foot - top) * u, foot - np.array([.05, .04, .015, .02])])
    u = np.concatenate([u, np.ones(4)])
    w = waves(seed, ((2, .05), (3, .03), (7, .015)))
    way = rnd.uniform(0, 2 * PI)
    r = r[:, None] * (1 + w(th)[None])
    P = np.stack([r * np.cos(th) + bend * (u ** 2)[:, None] * math.cos(way), r * np.sin(th) + bend * (u ** 2)[:, None] * math.sin(way),
                  np.broadcast_to(z[:, None], r.shape)], -1)
    side = P.copy()
    side[..., 2] = 0
    P[:n] += (side / np.maximum(np.linalg.norm(side, axis=-1, keepdims=True), 1e-6) * (.05 * lumps(seed + 1, .15, .6)(P))[..., None])[:n]
    k = np.zeros(P.shape)
    k[..., 0] = np.clip(u * 1.25 - .25, 0, 1)[:, None]
    k[n:, :, 1] = 1
    return wrap(T, P, end=(bend * math.cos(way), bend * math.sin(way), foot - .02), k=k, name='stem')


def ragged(T, seed, r0, r1, z0, drop, tear=.35, v=120, n=8, plan=None, pleat=.03):
    """A torn ring of thin skin: what is left of the veil."""
    th, q = 2 * PI * np.arange(v) / v, (np.arange(n) / (n - 1))[:, None]
    rnd = np.random.default_rng(seed)
    e = 1 - tear * np.clip(.5 + waves(seed, ((2, .25), (5, .22), (9, .18), (17, .14), (31, .10)))(th) + rnd.uniform(-.1, .1, v), 0, 1.5)
    q = q * np.maximum(e, .04)[None]
    r = (r0 + (r1 - r0) * q) * (1 + pleat * np.sin(26 * th + 3 * np.sin(th))[None] * q)
    if plan:
        r = r * (1 + plan(th)[None])
    return wrap(T, np.stack([r * np.cos(th), r * np.sin(th), z0 - drop * q ** 1.7 + .02 * np.sin(13 * th)[None] * q], -1), name='veil')


def wart(T, seed):
    """A torn flake of felt, about one across, thick in the middle."""
    r = np.random.default_rng(seed)
    v = 13
    th = 2 * PI * np.arange(v) / v + r.uniform(-.16, .16, v)
    e = .5 * (1 + waves(seed, ((2, .20), (3, .16), (5, .10)))(th) + r.uniform(-.14, .14, v))
    P = []
    for s, z in ((1, -.12), (.97, .06), (.80, .19), (.45, .27)):
        P.append(np.stack([e * s * np.cos(th), e * s * np.sin(th), z + r.uniform(-.035, .035, v)], -1))
    return wrap(T, np.array(P), top=None, end=(0, 0, .30), name='wart')


def grain(T, seed):
    """A crumb of soil, about one across."""
    r = np.random.default_rng(seed)
    v, a = 7, np.linspace(.35, PI - .35, 4)[:, None]
    th = 2 * PI * np.arange(v) / v
    P = np.stack([np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a) * np.ones(v)], -1) * .5
    P *= r.uniform(.65, 1.2, P.shape[:2])[..., None]
    return wrap(T, P, top=(0, 0, .42), end=(0, 0, -.42), name='grain', smooth=False)


# ---- putting it down --------------------------------------------------------
def dots(e):
    """Every point of everything in a group, before the group itself is turned."""
    out = []
    for o in ([e] if e.type == 'MESH' else [c for c in e.children_recursive if c.type == 'MESH']):
        a = np.empty(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', a)
        M, p = o.matrix_basis.copy(), o.parent
        while p is not None and p != e and e.type != 'MESH':
            M, p = p.matrix_basis @ M, p.parent
        M = np.array(M)
        out.append(a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
    return np.concatenate(out)


def turn(P, tilt, way):
    """Lean by tilt, so that the top points to way."""
    c, s = math.cos(tilt), math.sin(tilt)
    P = P @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]).T
    c, s = math.cos(way), math.sin(way)
    return P @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]).T


def settle(e, tilt, way, sink=.03):
    """Lay the group down like that, lowest point on the table, in the middle of its place."""
    P = turn(dots(e), tilt, way)
    lo, hi = P.min(0), P.max(0)
    e.rotation_euler = (0, tilt, way)
    e.location = (-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2] - sink)


def toppled(caps, foot):
    """How far it leans when both the rim and the foot of the stem touch the table."""
    lo, hi = math.radians(8), math.radians(86)
    for _ in range(18):
        a = (lo + hi) / 2
        if turn(caps, a, 0)[:, 2].min() > turn(foot, a, 0)[:, 2].min():
            lo = a
        else:
            hi = a
    return a


def setup(T):
    return dict(m=surfaces(T), warts=[wart(T, 40 + i) for i in range(16)], grains=[grain(T, 70 + i) for i in range(6)])


def make(T, kit, state, i, rnd, g):
    """Build one mushroom inside the group g, centred on it, resting on the table."""
    m, bad, pose = kit['m'], state == 'bad', POSES[state][i]
    seed = 100 * i + (7 if bad else 3)
    e = T.group(parent=g)
    if bad:
        c = Cap(seed, rnd.uniform(2.70, 2.92), rnd.uniform(1.40, 1.75), .17, (.84, .95), .035, .75)
        size = rnd.uniform(.58, .68)
        long = {'up': 1.55, 'tip': 1.7, 'lean': 3.5, 'side': 3.2}[pose] + rnd.uniform(-.15, .15)
        def rad(u):
            z = u * (long + .4) - .4                                # centimetres below the rim
            b = max(0, 1 - (long - z) / 1.25)
            return size * (1 + .10 * (1 - u)) + .50 * b ** .8 * (1 - .28 * b ** 6) + .05 * math.sin(z * 17) * (b > .12)
        cap = T.put(c.mesh(T), m['red'], parent=e)
        T.put(gills(T, c, size * .95, .34, 74, .20), m['white gill'], parent=e)
        foot = T.put(stem(T, seed + 11, .4, -long, rad, rnd.uniform(.05, .25)), m['white stem'], parent=e)
        T.thick(T.put(ragged(T, seed + 12, size * 1.0, rnd.uniform(1.30, 1.5), -.50, rnd.uniform(.45, .7), .38), m['veil'], parent=e), .05)
        spots, tries = [], 0
        for want in sorted((rnd.choice((.62, .5, .4, .3, .22, .17)) * rnd.uniform(.85, 1.15) for _ in range(rnd.randint(40, 58))), reverse=True):
            while tries < 900:
                tries += 1
                th, t = rnd.uniform(0, 2 * PI), math.asin(min(1, math.sqrt(rnd.uniform(0, 1.0)))) / (PI / 2)
                s = want * (1.1 - .45 * t ** 3)
                p = c.at(th, t)
                if all(np.linalg.norm(p - o) > (s + w) * .5 + .07 for o, w in spots):
                    spots.append((p, s))
                    u, v = c.at(th + .02, max(t, .02)) - c.at(th - .02, max(t, .02)), c.at(th, max(t, .02) + .02) - c.at(th, max(t, .02) - .02)
                    n = np.cross(v, u)
                    n = n / np.linalg.norm(n)
                    lie = (0, math.acos(max(-1, min(1, n[2]))), math.atan2(n[1], n[0]))
                    w = T.group(tuple(p), lie, 1, e)
                    T.put(rnd.choice(kit['warts']), m['wart'], (0, 0, 0), (0, 0, rnd.uniform(0, 6.28)), (s * rnd.uniform(.9, 1.2), s * rnd.uniform(.8, 1.0), (.10 + s * .55) * rnd.uniform(.9, 1.4)), w)
                    break
    else:
        c = Cap(seed, rnd.uniform(2.46, 2.74), rnd.uniform(1.90, 2.30), rnd.uniform(.28, .42), (rnd.uniform(.90, 1.0), rnd.uniform(.84, .98)))
        size, flare = rnd.uniform(.74, .92), rnd.uniform(-.05, .22)
        long = {'up': 1.15, 'tip': 1.35, 'lean': 2.75, 'side': 2.2}[pose] + rnd.uniform(-.1, .2)
        cap = T.put(c.mesh(T, rnd.randint(1, 3)), m['chestnut'], parent=e)
        T.put(gills(T, c, size * .95, rnd.uniform(.45, .65), rnd.randint(66, 78), .22), m['gill'], parent=e)
        foot = T.put(stem(T, seed + 11, .5, -long, lambda u: size * (1 + .10 * (1 - u) ** 2 + flare * u ** 2), rnd.uniform(.05, .3)), m['stem'], parent=e)
        T.thick(T.put(ragged(T, seed + 12, c.R - 1.35 * c.roll, c.R - 1.35 * c.roll - rnd.uniform(.12, .5), -.62 * c.roll, .12, 1.0, plan=c.plan, pleat=.01), m['veil'], parent=e), .04)
    # Up, or leaning on its rim, or rolled over with the stem towards the light.
    way = rnd.uniform(0, 2 * PI)
    if pose == 'up':
        tilt = math.radians(rnd.uniform(2, 9))
    elif pose in ('lean', 'tip'):
        tilt = toppled(dots(cap), dots(foot))
        way = PI + math.radians(rnd.uniform(60, 215)) if pose == 'lean' else way
    else:
        tilt = math.radians(rnd.uniform(100, 112) if bad else rnd.uniform(116, 138))
        way = PI + math.radians((rnd.uniform(80, 150), rnd.uniform(165, 215), rnd.uniform(110, 180))[i % 3])
    settle(e, tilt, way)
    for _ in range(rnd.randint(2, 5)):
        q, r, s = rnd.uniform(0, 6.28), rnd.uniform(2.3, 3.4), rnd.uniform(.07, .19)
        T.put(rnd.choice(kit['grains']), m['peat'], (r * math.cos(q), r * math.sin(q), s * .3), (rnd.uniform(0, 3), 0, rnd.uniform(0, 6.28)), s, g)

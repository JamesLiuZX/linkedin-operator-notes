# SPDX-License-Identifier: GPL-3.0-or-later
"""Fortune cookies. Shut, or cracked open with a slip of paper and nothing you can read on it."""
import math
import random

import bpy                                   # mathutils comes with it, so it goes first
import numpy as np
from mathutils import Euler

from table import PI, lin

ONE, MANY = 'fortune cookie', 'fortune cookies'
CELL = 8.7                                   # centimetres from one cookie to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'shut', 'bad': 'cracked'}
TABLE = 'moss'
SAYS = 'A confident answer with nothing behind it.'
GOOD_FOR = ['made-up answers', 'forecasts and predictions', 'advice nobody checked']


# ---- helpers: colour painted on the points, noise for whole arrays ----
def C(h):
    return np.array(lin(h)[:3])


def mix(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def step(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, seed=0):
    """Smooth bumps from -1 to 1, about one per unit of p."""
    p = np.asarray(p, float) + seed * 17.17
    i = np.floor(p).astype(np.int64)
    f = p - i
    f, out = f * f * (3 - 2 * f), 0
    for k in range(8):
        d = np.array([k & 1, k >> 1 & 1, k >> 2])
        q = i + d
        h = q[..., 0] * 374761393 + q[..., 1] * 668265263 + q[..., 2] * 1440662683
        h = (h ^ (h >> 13)) * 1274126177
        out = out + ((h ^ (h >> 16)) & 0xffff) / 65535 * np.prod(np.where(d, f, 1 - f), -1)
    return out * 2 - 1


def rough(p, seed=0, n=3):
    return sum(noise(p * 2 ** k, seed + k) * .5 ** k for k in range(n))


def surface(T, parts, name):
    """One mesh out of several grids of points, each (points, colours, joined at the ends or not)."""
    V, F, K, n = [], [], [], 0
    for P, col, wrap in parts:
        r, c = P.shape[:2]
        i, j = np.arange(r - 1)[:, None] * c, np.arange(c if wrap else c - 1)[None]
        k = (j + 1) % c
        F += (np.stack([i + j, i + k, i + c + k, i + c + j], -1).reshape(-1, 4) + n).tolist()
        V.append(P.reshape(-1, 3))
        K.append(np.broadcast_to(col, P.shape).reshape(-1, 3))
        n += r * c
    me = T.mesh(np.concatenate(V).tolist(), F, name)
    a = np.ones((n, 4), np.float32)
    a[:, :3] = np.concatenate(K)
    me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', a.ravel())
    return me


def crust(T, P, col, wrap=False, t=.17, name='cookie'):
    """A crisp shell: golden outside, pale inside, a brown baked edge and pale torn ones."""
    dv = np.roll(P, -1, 1) - np.roll(P, 1, 1) if wrap else np.gradient(P, axis=1)
    n = np.cross(np.gradient(P, axis=0), dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    n = n if (n * (P - P.mean((0, 1)))).sum() > 0 else -n
    Q = P - n * t
    q = np.linspace(0, 1, len(P))[:, None] + 0 * P[..., 0]
    pale = mix(C('#F2D59C'), C('#E3B870'), .5 + .8 * rough(P * .9, 3))
    pale = mix(pale, C('#BF7A2A'), .9 * step(q + .05 * rough(P * 1.5, 5), .52, .80))      # baked right through near the edge
    pale = mix(pale, C('#874B1A'), .8 * step(q + .05 * rough(P * 1.5, 5), .84, 1.0))
    parts = [(P, col, wrap), (Q, pale, wrap), (np.stack([P[-1], Q[-1]]), C('#8A5122'), wrap)]
    if not wrap:
        parts += [(np.stack([P[:, i], Q[:, i]]), C('#F1D9A6'), False) for i in (0, -1)] + [(np.stack([P[0], Q[0]]), C('#F1D9A6'), False)]
    return surface(T, parts, name)


def painted(T, name, rough, spec, sss=0, grain=.05, scale=9, bump=.2, toast=0):
    """Takes its colour from the points, with fine grain on top. toast: how dark the freckles are that the iron left."""
    m, nt, b = T._new(name)
    N, L = nt.nodes, nt.links
    m['look'] = 'Col'
    a, tc, n, r, h, o, r2, mu = (N.new('ShaderNode' + k) for k in ('Attribute', 'TexCoord', 'TexNoise', 'MapRange', 'HueSaturation', 'ObjectInfo', 'MapRange', 'Math'))
    a.attribute_name = 'Col'
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, 4
    L.new(tc.outputs['Object'], n.inputs['Vector'])
    for q, v in zip(range(1, 5), (.3, .7, 1 - grain, 1 + grain)):
        r.inputs[q].default_value = v
    L.new(n.outputs[0], r.inputs[0])
    r2.inputs[3].default_value, r2.inputs[4].default_value = .93, 1.05
    L.new(o.outputs['Random'], r2.inputs[0])
    mu.operation = 'MULTIPLY'
    L.new(r.outputs[0], mu.inputs[0])
    L.new(r2.outputs[0], mu.inputs[1])
    L.new(mu.outputs[0], h.inputs['Value'])
    L.new(a.outputs['Color'], h.inputs['Color'])
    col, high = h.outputs[0], n.outputs[0]
    if toast:                                # freckles, each a small blister
        w, k, c, up = (N.new('ShaderNode' + q) for q in ('TexNoise', 'MapRange', 'Mix', 'Math'))
        w.inputs['Scale'].default_value, w.inputs['Detail'].default_value = 5.5, 2
        L.new(tc.outputs['Object'], w.inputs['Vector'])
        for q, v in zip(range(1, 5), (.57, .70, 0, toast)):
            k.inputs[q].default_value = v
        L.new(w.outputs[0], k.inputs[0])
        c.data_type, c.inputs[7].default_value = 'RGBA', lin('#93501A')
        L.new(k.outputs[0], c.inputs[0])
        L.new(col, c.inputs[6])
        up.operation = 'ADD'
        L.new(n.outputs[0], up.inputs[0])
        L.new(w.outputs[0], up.inputs[1])
        col, high = c.outputs[2], up.outputs[0]
    L.new(col, b.inputs['Base Color'])
    if bump:
        bp = N.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = bump, .05
        L.new(high, bp.inputs['Height'])
        L.new(bp.outputs[0], b.inputs['Normal'])
    for k, v in (('Roughness', rough), ('Specular IOR Level', spec), ('Subsurface Weight', sss), ('Subsurface Radius', (1, .5, .2)), ('Subsurface Scale', .15)):
        b.inputs[k].default_value = v
    return m


# ---- the cookie --------------------------------------------------------------------------------
class Cookie:
    """A thin round wafer, folded in half and then bent over the rim of a cup.
    at(q, th): q runs from the pinch (0) to the edge of the wafer (1), th once round it (0 to 2 pi).
    The fold lies along th = 0 and pi; 0 to pi is the top layer, pi to 2 pi the one underneath."""
    def __init__(s, seed, flat=1., size=1.):
        r = random.Random(seed)
        s.seed, s.size = seed, size * r.uniform(.97, 1.03)
        s.wing = [math.radians(r.uniform(141, 154)) for _ in range(2)]        # how far each horn is bent round
        s.high = [flat * r.uniform(1.55, 1.85) for _ in range(2)]             # how puffed each horn is
        s.gape = [r.uniform(.50, .70) for _ in range(2)]                      # how far its mouth stands open
        s.short = [r.uniform(.08, .20) for _ in range(2)]                     # how much of the lower layer shows past the upper
        s.long = [r.uniform(.95, 1.06) for _ in range(2)]
        s.waist, s.pinch, s.arch = r.uniform(2.35, 2.65), r.uniform(.58, .70), r.uniform(.02, .06)

    def at(s, q, th):
        c, up = np.cos(th), np.sin(th) >= 0
        right = c >= 0
        pick = lambda v: np.where(right, v[0], v[1])
        a = c * pick(s.wing)
        d = np.degrees(abs(a))
        horn = step(d, 8, 68)
        R = np.interp(d, [0, 20, 45, 70, 95, 120, 140, 160], [s.waist, s.waist + .14, 3.02, 3.40, 3.55, 3.50, 3.26, 2.95])
        R = (s.waist + (R - s.waist) * (1 + (pick(s.long) - 1) * 4 * horn)) * s.size
        R = R * (1 + .035 * noise(np.stack([a * 1.7, up * 3., 0 * a], -1), s.seed)) + .05 * noise(np.stack([a * 7, up * 5., 0 * a], -1), s.seed + 1)
        R = R * (1 - np.where(up, pick(s.short), 0) * horn) * (1 - .24 * np.exp(-(np.sin(th) / .34) ** 2))      # rounded horns
        x, y = q * R * np.sin(a), q * R * np.cos(a)
        g = np.sin(PI / 2 * np.minimum(q / .58, 1)) ** .9
        mouth = .30 + (pick(s.gape) - .30) * horn
        g = g * (1 - (1 - mouth) * np.clip((q - .58) / .42, 0, 1) ** 1.8)
        g = g + .13 * step(q, .84, 1.) * horn
        fold = abs(np.sin(th)) ** .78
        valley = 1 - s.pinch * np.exp(-(d / (15 + 26 * q)) ** 1.35)
        z = np.where(up, 1, -1) * pick(s.high) * fold * valley * g
        p = np.stack([x, y, 0 * x], -1)
        z = z + .05 * noise(p * .9 + up[..., None] * 9., s.seed + 2) * step(q, 0, .4) - s.arch * x ** 2
        crease = noise(np.stack([a * 6.5, 0 * a + 3. * up, q * .8 + 0 * a], -1), s.seed + 7)
        z = z + np.where(up, 1, -1) * .075 * crease * step(q, .02, .22) * step(q, .72, .25) * fold               # it wrinkled where it was bent
        P = np.stack([x, y, z], -1)
        # Golden, paler where it bulges, brown along the fold and the thin edge.
        col = mix(C('#E0982C'), C('#CB7F1F'), .5 + .7 * rough(P * .6, s.seed + 3))
        col = mix(col, C('#ECB355'), .70 * step(abs(z), .5, 1.45) * step(q, 1, .72))
        col = mix(col, C('#A85F1C'), .60 * step(fold, .40, .05) * step(q, .2, .6) + .45 * step(q, .28, .04))
        e = q + .05 * rough(P * 1.6, s.seed + 4)
        col = mix(col, C('#A4591A'), .85 * step(e, .76, .97))
        col = mix(col, C('#643513'), .80 * step(e, .92, 1.02))
        return P, col


def torn(seed, amp):
    """A ragged line: long jags with small teeth on them. Takes centimetres, gives centimetres."""
    r = random.Random(seed)
    big, small = [r.uniform(-1, 1) for _ in range(40)], [r.uniform(-1, 1) for _ in range(160)]
    return lambda s: amp * (np.interp(s * 1.5, range(40), big) + .38 * np.interp(s * 6.5, range(160), small))


def half(ck, side, seed, roof):
    """One horn of a cookie that was snapped in two; the thin middle went to crumbs. side: 1 right, -1 left.
    roof: how much of the top layer is still on it, from 0 to 1."""
    q, t, r = np.linspace(.03, 1, 44)[:, None], np.linspace(-1, 1, 105)[None], random.Random(seed)
    far = q[:, 0] * 2.6
    jag = [torn(seed + k, .34)(far) / np.maximum(far, .7) / 1.9 for k in (0, 1)]
    end = math.acos(r.uniform(.16, .30))                              # how far from the pinch it broke
    top = end * roof * (1 + .30 * np.sin(q[:, 0] * r.uniform(2, 5) + r.uniform(0, 6))) + jag[0] * 1.5
    th = np.where(t >= 0, t * np.clip(top, .12, 1.7)[:, None], t * (end + jag[1])[:, None])
    return ck.at(q + 0 * t, (th if side > 0 else PI - th) % (2 * PI))


def shard(ck, rnd):
    """A piece of the thin edge, with torn sides."""
    a, w, q0 = rnd.uniform(.35, PI - .35), rnd.uniform(.08, .17), rnd.uniform(.60, .80)
    q, t = np.linspace(0, 1, 14)[:, None], np.linspace(-1, 1, 18)[None]
    e1, e2, e3 = (torn(rnd.randint(0, 9999), 1) for _ in range(3))
    Q = q0 + .10 * e1(t * 2 + 3) + (1 - q0 - .10 * e1(t * 2 + 3)) * q
    P, col = ck.at(Q, a + t * w * (1 + .35 * np.where(t > 0, e2(q * 2 + 1), e3(q * 2 + 1))))
    return P - P.mean((0, 1)), col


def rest(me, rot):
    """How far to lift a turned mesh so that its lowest point touches the table."""
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    return -float((v.reshape(-1, 3) @ np.array(Euler(rot).to_matrix())[2]).min())


def slip(T, k, rnd, seed, away):
    """The strip of paper: grey marks where words would be, one end curling up.
    away: which long edge is further from the sun, 1 or -1. That edge is lifted, so the paper catches the light."""
    L, w, nx, ny = rnd.uniform(7.2, 7.7), 1.95, 136, 34
    s, v = np.linspace(0, L, nx)[None], np.linspace(-.5, .5, ny)[:, None]
    # Follow the paper along its length: down out of the cookie, flat on the table, then curling up.
    r = random.Random(seed)
    curl = r.uniform(.95, 1.45)
    bend = np.where(s[0] < 1.3, .55, np.where(s[0] < 2.6, -.42, np.where(s[0] > L - 1.9, -curl, .02)))
    ang = np.cumsum(-bend) * L / nx
    ang = ang - np.interp(3.2, s[0], ang)
    x, z = np.cumsum(np.cos(ang)) * L / nx, np.cumsum(np.sin(ang)) * L / nx
    z = z - z.min()
    V = np.stack([np.broadcast_to(x, (ny, nx)), v * w + 0 * s, z + (.5 + v * away) * (.44 + .16 * np.sin(s * .9 + seed))], -1)
    ink = np.zeros((ny, nx))
    for row, a, b, tall in ((.22, .8, L - .7, .050), (0, .8, L - 1.6, .050), (-.24, 1.9, L - 1.5, .034)):
        q = a
        while q < b:
            n = r.uniform(.18, .62)
            ink = np.maximum(ink, (abs(v - row) < tall) * (s > q) * (s < min(q + n, b)) * (.72 + .28 * noise(np.stack([s * 9 + 0 * v, v * 30 + 0 * s, 0 * v + 0 * s], -1), seed)))
            q += n + .13
    return surface(T, [(V, mix(C('#F3EEE2'), C('#77736C'), ink), False)], 'slip')


def setup(T):
    return dict(wafer=painted(T, 'wafer', .44, .34, sss=.06, grain=.04, scale=4, bump=.20, toast=.42), paper=painted(T, 'paper', .85, .15, grain=.015, scale=5, bump=.05))


def make(T, k, state, i, rnd, g):
    """Build one cookie inside the group g, centred on it, lying on the table."""
    ck = Cookie(i, size=1.07) if state == 'good' else Cookie(i + 50, .76, .90)
    turn = rnd.uniform(0, 2 * PI)
    if state == 'good':
        q, th = np.linspace(.02, 1, 46)[:, None] ** .9, 2 * PI * np.arange(200)[None] / 200
        P, col = ck.at(q + 0 * th, th + 0 * q)
        P[..., 1] -= P[..., 1].min() / 2 + P[..., 1].max() / 2
        rot = (min(.52, max(.12, rnd.gauss(.32, .10))), rnd.gauss(0, .10), turn)
        me = crust(T, P, col, True)
        T.put(me, k['wafer'], (0, 0, rest(me, rot)), rot, parent=g)
        return
    out, a = rnd.choice((-1, 1)), rnd.uniform(.20, .50)               # the half the paper comes out of, and which way it runs
    # The paper lies on the sunny side and across the light, so its curl does not shade it.
    g = T.group((0, 0, 0), (0, 0, math.radians(232 + (-34, 22, -10, 36, 6, -24, 30, -38, 14)[i % 9]) - out * a), 1, g)
    for side in (1, -1):                     # both lie open side up, turned to the light, so you see there is nothing in them
        P, col = half(ck, side, 10 * i + side, rnd.uniform(.70, .92) if side == out else rnd.uniform(.42, .62))
        P = P - np.array([P[..., 0].min() / 2 + P[..., 0].max() / 2, P[..., 1].min() / 2 + P[..., 1].max() / 2, 0])
        rot = (rnd.uniform(-.05, .22), side * rnd.uniform(.0, .28), side * rnd.uniform(.35, .95))
        at = side * rnd.uniform(1.95, 2.2), 1.25 + rnd.uniform(-.3, .3)
        me = crust(T, P, col, name='half')
        T.put(me, k['wafer'], at + (rest(me, rot),), rot, parent=g)
    T.put(slip(T, k, rnd, i, -out), k['paper'], (out * 2.85, -.95, .02), (0, 0, PI + a if out > 0 else -a), parent=g)
    for j in range(rnd.randint(2, 4)):
        P, col = shard(ck, rnd)
        rot = (rnd.uniform(-.4, .4) + (PI if j % 2 else 0), rnd.uniform(-.4, .4), rnd.uniform(0, 6))
        x, y = ((-out * 2.6, -.75), (out * rnd.uniform(1.2, 2.6), -3.3), (rnd.uniform(-.4, .4), 2.9), (-out * 3.6, -1.2), (out * 3.7, -1.7), (rnd.uniform(-1, 1), .3))[j]
        me = crust(T, P, col, name='shard')
        T.put(me, k['wafer'], (x + rnd.uniform(-.3, .3), y + rnd.uniform(-.2, .2), rest(me, rot)), rot, parent=g)
    for j in range(rnd.randint(18, 28)):     # crumbs
        n, r = rnd.randint(4, 6), rnd.uniform(.06, .19)
        V = np.array([[(r * rnd.uniform(.5, 1.1) * math.cos(2 * PI * m / n), r * rnd.uniform(.5, 1.1) * math.sin(2 * PI * m / n), 0) for m in range(n)]])
        me = T.mesh(V[0].tolist(), [tuple(range(n))], 'crumb', smooth=False)
        c = np.ones((n, 4), np.float32)
        c[:, :3] = C(rnd.choice(('#DDA254', '#C98A3E', '#EBC27F', '#B06F30')))
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
        q, far = rnd.uniform(0, 2 * PI), rnd.uniform(.3, 4.0)
        rot = (rnd.uniform(-.45, .45), rnd.uniform(-.45, .45), 0)
        T.thick(T.put(me, k['wafer'], (far * math.cos(q), far * math.sin(q) - .5, rest(me, rot) + .05), rot, parent=g), .11)

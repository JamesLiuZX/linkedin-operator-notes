# SPDX-License-Identifier: GPL-3.0-or-later
"""Red apples. Whole, with one big bite out of them, or eaten down to the core."""
import math
import random

import bpy
import numpy as np
from mathutils import Euler

from table import PI, lin

ONE, MANY = 'apple', 'apples'
CELL = 10.4                                  # centimetres from one apple to the next
STATES = {'good': 10, 'mixed': 8, 'bad': 9}
WORDS = {'good': 'whole', 'mixed': 'bitten', 'bad': 'eaten'}
TABLE = 'denim'
SAYS = 'What is left after somebody had a go.'
GOOD_FOR = ['work that was taken over', 'a share that is used up', 'a rate with a middle state']

HEART = 3.2                                  # height of the middle of an apple; every ray starts here
# Half the outline of an apple cut in two: distance from the stalk line, height.
SIDE = [(0, 5.02), (.12, 5.04), (.3, 5.2), (.55, 5.56), (.9, 6.0), (1.35, 6.33), (1.9, 6.44), (2.5, 6.25), (3.05, 5.78),
        (3.5, 5.0), (3.74, 4.0), (3.72, 3.0), (3.42, 2.0), (2.95, 1.15), (2.45, .52), (1.95, .14), (1.5, 0), (1.15, .1),
        (.8, .36), (.45, .6), (.2, .7), (0, .72)]


# ---- helpers: colour painted on the points, noise for whole arrays, shader nodes in one line each ----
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


def rings(rows, cols):
    """Faces of a tube of points, with both ends closed."""
    i, j = np.arange(rows - 1)[:, None] * cols, np.arange(cols)[None]
    k = (j + 1) % cols
    f = np.stack([i + j, i + k, i + cols + k, i + cols + j], -1).reshape(-1, 4).tolist()
    return f + [list(range(cols))[::-1], list(range((rows - 1) * cols, rows * cols))]


def build(T, V, F, col=None, mats=(), which=None, sharp=(), name='x'):
    """A mesh with colour on its points, a material for each face, and hard edges along the given rings."""
    me = T.mesh(np.asarray(V).reshape(-1, 3).tolist(), F, name)
    if col is not None:
        c = np.ones((len(me.vertices), 4), np.float32)
        c[:, :3] = np.asarray(col).reshape(-1, 3)
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    for m in mats:
        me.materials.append(m)
    if which is not None:
        me.polygons.foreach_set('material_index', np.asarray(which, np.int32))
    if len(sharp):
        e = np.empty(len(me.edges) * 2, np.int32)
        me.edges.foreach_get('vertices', e)
        me.edges.foreach_set('use_edge_sharp', np.isin(e.reshape(-1, 2), sharp).all(1))
    return me


class Shader:
    def __init__(s, T, name, look):
        s.m, s.nt, s.b = T._new(name)
        s.m['look'] = look
        s.p = s.node('TexCoord', out='Object')
        s.rand = s.node('ObjectInfo', out='Random')

    def set(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.nt.links.new(v, sock)
        else:
            sock.default_value = lin(v) if isinstance(v, str) else v

    def node(s, kind, *ins, out=0, **props):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in ins:
            s.set(n.inputs[k], v)
        return n.outputs[out]

    def math(s, op, a, b=0., c=0.):
        return s.node('Math', (0, a), (1, b), (2, c), operation=op)

    def step(s, v, lo, hi, a=0., b=1.):
        return s.node('MapRange', (0, v), (1, lo), (2, hi), (3, a), (4, b), interpolation_type='SMOOTHSTEP')

    def noise(s, v, scale, detail=2, w=None, rough=.5):
        return s.node('TexNoise', ('Vector', v), ('W', s.math('MULTIPLY', s.rand, 71.3) if w is None else w), ('Scale', scale),
                      ('Detail', detail), ('Roughness', rough), noise_dimensions='4D')

    def mix(s, t, a, b):
        return s.node('Mix', (0, t), (6, a), (7, b), out=2, data_type='RGBA')

    def bump(s, h, strength, dist=.05):
        s.set(s.b.inputs['Normal'], s.node('Bump', ('Strength', strength), ('Distance', dist), ('Height', h)))

    def done(s, col, rough=.8, spec=.2, coat=0, sss=0, reach=.25):
        for k, v in (('Base Color', col), ('Roughness', rough), ('Specular IOR Level', spec), ('Coat Weight', coat), ('Coat Roughness', .08),
                     ('Subsurface Weight', sss), ('Subsurface Radius', (1, .5, .25)), ('Subsurface Scale', reach)):
            s.set(s.b.inputs[k], v)
        return s.m


def skin(T):
    """Red streaks from the stalk down over yellow-green, pale specks, brown in the dip."""
    s = Shader(T, 'apple skin', '#A5342A')
    x, y, z = (s.node('SeparateXYZ', (0, s.p), out=k) for k in range(3))
    r = s.math('MAXIMUM', s.math('SQRT', s.math('ADD', s.math('MULTIPLY', x, x), s.math('MULTIPLY', y, y))), .001)
    a = s.math('ARCTAN2', r, s.math('SUBTRACT', z, HEART))            # 0 at the stalk, pi underneath
    cx, cy = s.math('DIVIDE', x, r), s.math('DIVIDE', y, r)

    def along(k, l):                                                  # stretched from pole to pole
        return s.node('CombineXYZ', (0, s.math('MULTIPLY', cx, k)), (1, s.math('MULTIPLY', cy, k)), (2, s.math('MULTIPLY', a, l)))
    streak, fine = s.noise(along(4.2, 1.2), 1, 5, rough=.62), s.noise(along(11, 1.6), 1, 3)
    side = s.noise(s.p, .13, 1)
    v = s.math('ADD', streak, s.math('MULTIPLY', s.math('SUBTRACT', side, .5), .80))
    v = s.math('SUBTRACT', v, s.step(a, .52, .10, 0., .22))
    red = s.mix(s.step(fine, .36, .64), '#7E171B', '#B4332A')
    green = s.mix(s.step(fine, .35, .65), '#CDAA4A', '#A8A548')
    col = s.mix(s.step(v, .315, .475), green, red)
    dots = s.node('TexVoronoi', ('Vector', s.p), ('Scale', 2.1), out='Distance')
    col = s.mix(s.step(dots, .15, .08, 0., .5), col, '#DDB67E')
    col = s.mix(s.step(s.math('ADD', a, s.math('MULTIPLY', s.math('SUBTRACT', streak, .5), .9)), .34, .13, 0., .85), col, '#8A6638')
    s.bump(s.noise(s.p, 3.5, 3), .12)
    return s.done(col, .50, .32, sss=.04)


def painted(T, name, rough, spec=.2, coat=0, sss=0, grain=.06, bump=.2, scale=9):
    """Takes its colour from the points, with fine grain on top."""
    s = Shader(T, name, 'Col')
    n = s.noise(s.p, scale, 3)
    v = s.math('ADD', s.step(n, .3, .7, 1 - grain, 1 + grain), s.math('MULTIPLY', s.math('SUBTRACT', s.rand, .5), .1))
    if bump:
        s.bump(n, bump)
    return s.done(s.node('HueSaturation', ('Value', v), ('Color', s.node('Attribute', out='Color', attribute_name='Col'))), rough, spec, coat, sss)


# ---- the apple ---------------------------------------------------------------------------------
def smooth_line(P, n=16):
    P = np.array([P[0]] + list(P) + [P[-1]], float)
    t = np.arange(n)[:, None] / n
    out = [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(P, P[1:], P[2:], P[3:])]
    return np.concatenate(out + [P[-1:]])


OUT = smooth_line(SIDE)
OUT_A, OUT_R = np.arctan2(OUT[:, 0], OUT[:, 1] - HEART), np.hypot(OUT[:, 0], OUT[:, 1] - HEART)


class Apple:
    """One apple's own shape. surf() gives the distance from the heart to the skin along any ray."""
    def __init__(s, seed):
        r = random.Random(seed)
        s.w, s.h = r.uniform(.95, 1.02), r.uniform(.93, 1.04)
        s.wave = [(2, r.uniform(.004, .022)), (3, r.uniform(0, .014)), (5, r.uniform(.012, .026))]
        s.turn = [r.uniform(0, 2 * PI) for _ in s.wave]
        s.lean = r.uniform(-.05, .05), r.uniform(-.05, .05)

    def surf(s, d):
        a, th = np.arccos(np.clip(d[..., 2], -1, 1)), np.arctan2(d[..., 1], d[..., 0])
        lobes = sum(k * np.cos(n * (th - p)) for (n, k), p in zip(s.wave, s.turn))
        return np.interp(a, OUT_A, OUT_R) * (1 + lobes * np.sin(a) ** .8 * (.8 + .5 * a / PI))

    def warp(s, p):
        """From the round model shape to this apple: its width, height and slant."""
        x, y = p[..., 0], p[..., 1]
        return np.stack([x * s.w, y * s.w, p[..., 2] * s.h * (1 + s.lean[0] * x / 3.7 + s.lean[1] * y / 3.7)], -1)

    def at(s, d, less=0):
        return s.warp(np.array([0, 0, HEART]) + d * (s.surf(d) - less)[..., None])


def ray(a, th):
    return np.stack(np.broadcast_arrays(np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a)), -1)


def whole(T, ap, k):
    nc, a = 128, np.concatenate([np.linspace(.01, .7, 30), np.linspace(.7, PI - .01, 60)[1:]])
    return build(T, ap.at(ray(a[:, None], 2 * PI * np.arange(nc)[None] / nc)), rings(len(a), nc), mats=[k['skin']], name='apple')


def bitten(T, ap, k, seed, az, pol):
    """The same apple with one bite: upper teeth above, lower teeth below, a rough ridge where they met."""
    r = random.Random(seed)
    nc, ni, no = 176, 46, 74
    b = ray(np.array(pol), np.array(az))
    e1 = np.cross([0, 0, 1], b)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(b, e1)
    psi = 2 * PI * np.arange(nc) / nc
    c, s_ = np.cos(psi), np.sin(psi)
    A, B = math.radians(r.uniform(47, 54)), math.radians(r.uniform(47, 52))
    edge = (abs(c / A) ** 2.3 + abs(s_ / B) ** 2.3) ** (-1 / 2.3)
    up, dn, p1, p2 = 1.12, .72, r.uniform(0, 1), r.uniform(0, 1)       # widths of the teeth, cm

    def teeth(x, y):
        x = x + .30 * noise(np.stack([x * .8, 0 * x, 0 * x], -1), seed + 9)
        u, d = abs(np.cos(PI * (x / up + p1))), abs(np.cos(PI * (x / dn + p2)))
        t = step(y, -.35, .35)
        return u * t + d * (1 - t)
    even = edge
    edge = edge * (1 + np.where(s_ > 0, .10, .012) * (teeth(edge * c * 3.8, s_ * 9) ** .6 - .6) * abs(s_) ** .5)
    edge += .024 * noise(np.stack([c * 3.2, s_ * 3.2, 0 * c], -1), seed + 20) * (s_ < 0)
    edge += .010 * noise(np.stack([c * 5, s_ * 5, 0 * c], -1), seed) + .008 * noise(np.stack([c * 13, s_ * 13, 0 * c], -1), seed + 1)

    q = np.sin(PI / 2 * np.linspace(.004, 1, ni))[:, None]
    al = q * edge
    d = np.cos(al)[..., None] * b + np.sin(al)[..., None] * (c[:, None] * e1 + s_[:, None] * e2)
    X, Y = al * c * 3.8, al * s_ * 3.8
    flat = np.stack([X, Y, 0 * X], -1)
    k1 = step(q, .70, 1.)                                             # the teeth only shape the wall, not the middle
    qq = np.minimum(al / (edge * k1 + even * (1 - k1)), 1)
    bowl = r.uniform(2.0, 2.35) * (1 - qq ** 2.4) ** .58
    fade = step(q, 1.0, .88) * step(q, .30, .78) * (.75 + .6 * noise(flat * .9, seed + 8))
    meet = .12 * noise(flat * 1.7, seed + 2)
    deep = bowl + np.where(Y > 0, .13, .02) * (teeth(X, Y) - .62) * fade - .17 * np.exp(-((Y - meet) / .22) ** 2) * (1 - q ** 2) * (.6 + .8 * noise(flat * 2.3, seed + 3))
    facet = abs(noise(flat * np.array([.8, 1.25, 1]), seed + 4)) + .5 * abs(noise(flat * 2.1, seed + 14))            # apple flesh breaks in planes
    deep += (.34 * (facet - .45) + .05 * noise(flat * 5, seed + 5)) * step(q, 1, .70)
    deep = np.maximum(deep, 0) * (q < 1)
    t = np.linspace(0, 1, no + 1)[1:, None] ** 1.25
    ao = edge + (PI - .01 - edge) * t
    do = np.cos(ao)[..., None] * b + np.sin(ao)[..., None] * (c[:, None] * e1 + s_[:, None] * e2)
    V = np.concatenate([ap.at(d, deep), ap.at(do)])
    # Cream, greener just under the skin, turning tan on the ridges.
    ridge = (1 - teeth(X, Y)) * (Y > 0)
    col = mix(C('#EFD992'), C('#DDBB69'), .5 + .8 * rough(flat * 1.1, seed + 6))
    col = mix(col, C('#C28A42'), .35 * step(ridge * fade, .5, 1.) + .42 * step(facet, .30, .02) + .45 * step(rough(flat * 1.4, seed + 7), .25, .9))
    col = mix(col, C('#D3BC62'), step(deep, .55, .05) * .75)
    col = mix(col, C('#B9774A'), step(deep, .10, .0) * .6)
    F = rings(ni + no, nc)
    which = [1] * ((ni - 1) * nc) + [0] * (no * nc) + [1, 0]
    col = np.concatenate([col, np.zeros((no, nc, 3))])
    return build(T, V, F, col, [k['skin'], k['flesh']], which, np.arange((ni - 1) * nc, ni * nc), 'bitten')


def core(T, ap, k, seed):
    """Eaten all round: five or so bites leave an hourglass with skin at both ends. Returns the mesh and where the pips sit."""
    r = random.Random(seed)
    nc = 168
    phi = 2 * PI * np.arange(nc) / nc
    n = r.choice((5, 5, 6))
    bites = []
    for i in range(n):
        D = r.uniform(4.0, 4.5)
        bites.append((PI + 2 * PI * i / n + r.uniform(-.18, .18) * (i > 0), D, D - r.uniform(.74, .98), r.uniform(3.7, 4.7), r.uniform(2.95, 3.35),
                      HEART + r.uniform(-.25, .35), r.uniform(0, 1), r.uniform(0, 1)))

    def tall(off, bite):                                               # tooth marks along the edge of the skin
        *_, h, p1, p2 = bite
        return 1 + .05 * np.where(off[1] > h, abs(np.cos(PI * (off[0] / .84 + p1))), abs(np.cos(PI * (off[0] / .6 + p2))))
    A = np.linspace(.01, PI - .01, 260)
    d = ray(A[:, None], phi[None])
    P = np.array([0, 0, HEART]) + d * ap.surf(d)[..., None]
    rho = np.hypot(P[..., 0], P[..., 1])
    E = np.min([((rho * np.cos(phi - b[0]) - b[1]) / b[2]) ** 2 + (rho * np.sin(phi - b[0]) / b[3]) ** 2 +
                ((P[..., 2] - b[5]) / b[4] / tall((rho * np.sin(phi - b[0]), P[..., 2]), b)) ** 2 for b in bites], 0)
    j = np.arange(nc)
    hi = np.argmax(E < 1, 0)
    lo = len(A) - 1 - np.argmax((E < 1)[::-1], 0)

    def cross(i0, i1):
        t = (E[i0, j] - 1) / (E[i0, j] - E[i1, j])
        return A[i0] + (A[i1] - A[i0]) * t
    top, bot = cross(hi - 1, hi), cross(lo + 1, lo)
    jit = noise(np.stack([np.cos(phi) * 9, np.sin(phi) * 9, 0 * phi], -1), seed)
    top, bot = top + .018 * jit, bot - .02 * jit
    nt, nf, nb = 34, 92, 26
    a1 = top * np.linspace(.01, 1, nt)[:, None] ** .8
    a3 = bot + (PI - .01 - bot) * np.linspace(0, 1, nb)[:, None] ** 1.2
    S1, S3 = (np.array([0, 0, HEART]) + q * ap.surf(q)[..., None] for q in (ray(a1, phi), ray(a3, phi)))
    u = np.linspace(0, 1, nf + 2)[1:-1, None]
    u = .55 * u + .45 * (.5 - .5 * np.cos(PI * u))
    z = S1[-1, :, 2] + (S3[0, :, 2] - S1[-1, :, 2]) * u
    r1, r3 = np.hypot(S1[-1, :, 0], S1[-1, :, 1]), np.hypot(S3[0, :, 0], S3[0, :, 1])
    best, groove = np.full(z.shape, 9.), np.zeros(z.shape)
    for b in bites:
        dl = phi - b[0]
        off = best * 0 + 1.4 * np.sin(dl)
        c2 = 1 - ((z - b[5]) / b[4] / tall((off, z), b)) ** 2
        a2, b2 = np.cos(dl) ** 2 / b[2] ** 2 + np.sin(dl) ** 2 / b[3] ** 2, -2 * b[1] * np.cos(dl) / b[2] ** 2
        disc = b2 ** 2 - 4 * a2 * (b[1] ** 2 / b[2] ** 2 - c2)
        s = np.where((disc > 0) & (np.cos(dl) > 0), (-b2 - np.sqrt(np.maximum(disc, 0))) / 2 / a2, 9.)
        off = np.minimum(s, 4) * np.sin(dl)
        g = np.where(z > b[5], abs(np.cos(PI * (off / .84 + b[6]))), abs(np.cos(PI * (off / .6 + b[7]))))
        groove = np.where(s < best, g, groove)
        best = np.minimum(best, s)
    s = np.minimum(best, np.maximum(r1, r3) + .3)
    s = s + (r1 - s[0]) * (1 - u) ** 14 + (r3 - s[-1]) * u ** 14
    ends = step(u, 0, .10) * step(u, 1, .90)
    xyz = np.stack([s * np.cos(phi), s * np.sin(phi), z], -1)
    s = s + ends * (.075 * (.6 - groove) + .12 * rough(xyz * 1.7, seed + 1) + .04 * noise(xyz * 7, seed + 2))
    # Two open seed chambers on the side the camera sees.
    pips, hole = [], np.zeros(z.shape)
    for f, zz in ((PI + r.uniform(-.25, .25), HEART + r.uniform(-.1, .5)), (PI + r.choice((-1, 1)) * r.uniform(.85, 1.1), HEART + r.uniform(-.5, .2))):
        dl = (phi - f + PI) % (2 * PI) - PI
        w = np.exp(-(((z - zz) / .74) ** 2 + (dl * s / .30) ** 2) ** 1.6)
        hole = np.maximum(hole, w)
        pips.append((f, zz, float(np.interp(zz, z[::-1, int(f / 2 / PI * nc) % nc], s[::-1, int(f / 2 / PI * nc) % nc]))))
    s = s - .36 * hole
    M = np.stack([s * np.cos(phi), s * np.sin(phi), z], -1)
    V = ap.warp(np.concatenate([S1, M, S3]))
    near = np.minimum(abs(z - S1[-1, :, 2]), abs(z - S3[0, :, 2])) + .10 * rough(M * 2, seed + 3)
    col = mix(C('#E3C082'), C('#C48D47'), .5 + .95 * rough(M * .8, seed + 4))
    col = mix(col, C('#98602C'), .75 * step(rough(M * 1.5, seed + 5) + .5 * (1 - groove), .30, 1.0))
    col = mix(col, C('#7F4920'), .85 * step(near, .28, .02))
    col = mix(col, C('#F0DDB0'), .7 * step(hole, .15, .5))
    col = mix(col, C('#7A4A24'), .8 * step(hole, .72, .98))
    col = np.concatenate([np.repeat(col[:1], nt, 0), col, np.repeat(col[-1:], nb, 0)])
    F = rings(nt + nf + nb, nc)
    which = [0] * ((nt - 1) * nc) + [1] * ((nf + 1) * nc) + [0] * ((nb - 1) * nc) + [0, 0]
    edge = np.concatenate([np.arange((nt - 1) * nc, nt * nc), np.arange((nt + nf) * nc, (nt + nf + 1) * nc)])
    return build(T, V, F, col, [k['skin'], k['flesh']], which, edge, 'core'), pips


# ---- the small parts ----------------------------------------------------------------------------
def stalk(T, ap, k, rnd, e, lean=None):
    az, lean, n, long = rnd.uniform(0, 2 * PI), lean or rnd.uniform(.45, .85), 12, rnd.uniform(2.3, 3.0)
    p, pts = np.array([0, 0, (SIDE[0][1] - .08) * ap.h]), []
    for i in range(n):
        pts.append(tuple(p))
        a = lean * (.35 + .9 * i / n)
        p = p + long / n * np.array([math.sin(a) * math.cos(az), math.sin(a) * math.sin(az), math.cos(a)])
    T.put(T.tube(pts, .15, 9, taper=lambda t: 1.25 - 1.1 * t + 1.0 * t ** 2 + (.55 if t > .93 else 0)), k['stalk'], parent=e)
    return az


def leaf(T, ap, k, rnd, e, az):
    L, W, nt, nw = rnd.uniform(3.9, 4.5), rnd.uniform(.98, 1.2), 56, 21
    t, w = np.linspace(0, 1, nt)[:, None], np.linspace(-1, 1, nw)[None]
    far = .5 + L * t
    path = np.array([(.2, 5.95), (.9, 6.38), (1.7, 6.66), (2.7, 6.72), (3.7, 6.42), (4.9, rnd.uniform(5.4, 6.2))])
    up = np.interp(far[:, 0], *smooth_line(path).T)[:, None] * ap.h
    half = W * 2.02 * t ** .62 * (1 - t) ** .74 * (1 + .05 * (t * 17 % 1))
    bend = rnd.uniform(-.5, .5)
    side = w * half + bend * (t ** 2 - t)
    z = up + .34 * abs(w) ** 1.3 * half + .07 * np.sin(t * 11 + w * 2 + az) * abs(w) - .25 * t ** 3 * abs(w)
    x, y = far * math.cos(az) - side * math.sin(az), far * math.sin(az) + side * math.cos(az)
    V = np.stack([np.broadcast_to(x, z.shape), np.broadcast_to(y, z.shape), z], -1)
    vein = abs((t * 7.5 - abs(w) * .9) % 1 - .5) * 2
    col = mix(C(rnd.choice(('#5B7A32', '#66803A', '#4F7030'))), C('#7F9447'), .5 + .6 * rough(V * .8, rnd.randint(0, 99)))
    col = mix(col, C('#A3B067'), .55 * step(vein, .22, .0) * step(abs(w), 1, .7))
    col = mix(col, C('#B9BE7C'), step(abs(w), .10, .04) * np.ones_like(z))
    col = mix(col, C('#94743A'), .8 * step(abs(w) + .35 * t + .25 * noise(V * 2.2, 5), 1.12, 1.35))
    F = [(j * nw + i, j * nw + i + 1, j * nw + nw + i + 1, j * nw + nw + i) for j in range(nt - 1) for i in range(nw - 1)]
    T.thick(T.put(build(T, V, F, col, [k['leaf']], name='leaf'), k['leaf'], parent=e), .035)


def lump(T, rnd, k):
    """A crumb of flesh."""
    nc, a = 9, np.linspace(.3, PI - .3, 6)[:, None]
    d = ray(a, 2 * PI * np.arange(nc)[None] / nc)
    V = d * (1 + .5 * noise(d * 1.6, rnd.randint(0, 999)))[..., None] * np.array([1, .75, .5])
    return build(T, V, rings(6, nc), np.broadcast_to(C(rnd.choice(('#E2C284', '#CFA05E', '#EBD5A2'))), V.shape), [k['flesh']], name='crumb')


def pose(V, rot):
    """The turn as a matrix, and how far to lift so the lowest point touches the table."""
    M = np.array(Euler(rot).to_matrix())
    return M, -float((V @ M[2]).min())


def points(me):
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    return v.reshape(-1, 3)


def setup(T):
    pip = T.lathe([(.5 * math.sin(PI * t) ** .85 * (1.12 - .5 * t), t - .5) for t in (i / 14 for i in range(15))], 18, 'pip')
    return dict(skin=skin(T), flesh=painted(T, 'flesh', .46, .3, coat=.12, sss=.10, bump=.28, scale=8),
                leaf=painted(T, 'leaf', .62, .25, sss=.04, grain=.08, bump=.15, scale=5),
                stalk=T.mat('#6E5032', rough=.85, spec=.15, var=.08, hue=.01, mottle=.25, mscale=3, bump=.3, bscale=10),
                pip=pip, seed=T.mat('#41230F', rough=.32, spec=.4, var=.12, hue=.01, coat=.35, mottle=.2, mscale=5))


def make(T, k, state, i, rnd, g):
    """Build one apple inside the group g, centred on it, standing on the table."""
    ap = Apple(f'{state}{i}')
    if state in ('good', 'mixed'):
        if state == 'good':
            me, rot = whole(T, ap, k), (rnd.gauss(0, .10), rnd.gauss(0, .10), rnd.uniform(0, 2 * PI))
        else:                                # the bite faces the light, or at least the camera
            rot = (rnd.gauss(0, .05), rnd.gauss(0, .05), 0)
            me = bitten(T, ap, k, i + 1, math.radians(142 + (-88, 34, -40, 82, -10, 60, -66, 14)[i % 8] + rnd.uniform(-8, 8)), rnd.uniform(1.14, 1.28))
        _, up = pose(points(me), rot)
        e = T.group((0, 0, up), rot, 1, g)
        T.put(me, k['skin'], parent=e)
        az = stalk(T, ap, k, rnd, e)
        if (state == 'good' and i % 3 == 1) or (state == 'mixed' and i == 5):
            leaf(T, ap, k, rnd, e, az + PI + rnd.uniform(-.9, .9) if state == 'good' else math.radians(-30))
        return
    me, pips = core(T, ap, k, i + 1)
    V, spin = points(me), rnd.uniform(0, 2 * PI)
    best = None
    for q in np.linspace(-.4, .4, 81):       # let it settle until both ends touch
        M, up = pose(V, (0, PI / 2 + q, 0))
        z, x = V @ M[2] + up, V @ M[0]
        x = x - x.mean()
        gap = max(z[x < 0].min(), z[x > 0].min())
        if best is None or gap < best[0]:
            best = gap, q, up, float((V @ M[0]).max() + (V @ M[0]).min()) / 2
    _, q, up, mid = best
    c = T.group((0, 0, 0), (0, 0, spin), 1, g)
    e = T.group((-mid - .3, 0, up), (0, PI / 2 + q, 0), 1, c)
    T.put(me, k['skin'], parent=e)
    stalk(T, ap, k, rnd, e, rnd.uniform(.25, .7))
    for f, z, s in pips:
        s = (s - .24) * ap.w
        T.put(k['pip'], k['seed'], (s * math.cos(f), s * math.sin(f), z * ap.h), (rnd.uniform(-.2, .2), rnd.uniform(-.12, .12), f), (.30, .46, .86), e)
    for j in range(rnd.randint(4, 7)):       # what fell off
        a, far, s = rnd.uniform(0, 2 * PI), rnd.uniform(2.7, 4.2), rnd.uniform(.10, .24)
        T.put(lump(T, rnd, k), k['flesh'], (far * math.cos(a), far * math.sin(a), s * .42), (0, 0, rnd.uniform(0, 6)), s, g)
    for j in range(rnd.choice((0, 1, 1, 2))):
        a, far = spin + PI / 2 + rnd.uniform(-.6, .6) + PI * j, rnd.uniform(2.6, 3.5)
        T.put(k['pip'], k['seed'], (far * math.cos(a), far * math.sin(a), .13), (PI / 2, 0, rnd.uniform(0, 6)), (.46, .27, .86), g)

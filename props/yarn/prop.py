# SPDX-License-Identifier: GPL-3.0-or-later
"""Balls of mustard wool. Wound tight in crossing bands, or come undone in a wide loose tangle."""
import math

import bpy
import numpy as np

from table import PI, lin, wobble

ONE, MANY = 'ball of wool', 'balls of wool'
CELL = 9.6                                   # centimetres from one ball to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'wound', 'bad': 'tangled'}
TABLE = 'denim'
SAYS = 'One long thread. Lose it once and the whole thing is a knot.'
GOOD_FOR = ['a long job with many steps', 'projects', 'anything that has to be done in order']

MUSTARD = '#CF7F12'
R, FLAT, THICK = 2.66, .93, .138             # the ball's radius, how much it sags, the yarn's radius


class Yarn:
    """Collects lengths of plied yarn and loose fibres, and hands them over as one mesh."""
    def __init__(s, rnd):
        s.V, s.F, s.C, s.U, s.n, s.r = [], [], [], [], 0, np.random.default_rng(rnd.randrange(1 << 30))

    def add(s, V, F, C, U):
        s.V.append(V.reshape(-1, 3))
        s.F.append(F.reshape(-1, 4) + s.n)
        s.C.append(C.reshape(-1, 4))
        s.U.append(U.reshape(-1, 2))
        s.n += len(s.V[-1])

    def strand(s, P, r, col, v=7, up=None, taper=None, ply=1.):
        """Yarn through the points P. up is any direction that is never along the strand."""
        P = np.asarray(P, float)
        n = len(P)
        t = np.gradient(P, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        a = np.cross(t, (0, 0, 1) if up is None else up)
        a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
        b = np.cross(a, t)
        k = r * (np.array([taper(q) for q in np.linspace(0, 1, n)]) if taper else np.ones(n))
        ph = 2 * PI * np.arange(v) / v
        V = P[:, None] + (a[:, None] * np.cos(ph)[None, :, None] + b[:, None] * np.sin(ph)[None, :, None]) * k[:, None, None]
        go = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) + s.r.uniform(0, 1)
        i, j = np.meshgrid(np.arange(n - 1), np.arange(v), indexing='ij')
        q = (j + 1) % v
        F = np.stack([i * v + j, i * v + q, (i + 1) * v + q, (i + 1) * v + j], -1)
        U = np.stack([np.stack([go[i], j / v], -1), np.stack([go[i], (j + 1) / v], -1), np.stack([go[i + 1], (j + 1) / v], -1), np.stack([go[i + 1], j / v], -1)], 2)
        s.add(V, F, np.broadcast_to(np.append(col, ply), V.shape[:2] + (4,)), U)

    def fluff(s, n, long=.42, wide=.012):
        """Loose fibres standing off the wool. They soften every edge."""
        V, C, F = np.concatenate(s.V), np.concatenate(s.C), np.concatenate(s.F)
        k = F[s.r.integers(0, len(F), n), 0]
        th, L = s.r.uniform(0, 2 * PI, n), long * s.r.uniform(.4, 1.2, n)
        bend = th + s.r.normal(0, .8, n)
        d = lambda q, u: np.stack([np.cos(q), np.sin(q), np.full(n, u)], 1)
        p0 = V[k]
        p1 = p0 + d(th, .5) * L[:, None] * .5
        p2 = p1 + d(bend, -.1) * L[:, None] * .5
        side = np.stack([-np.sin(th), np.cos(th), np.zeros(n)], 1) * wide / 2
        q = np.stack([p0 - side, p0 + side, p1 + side, p1 - side, p2 + side * .3, p2 - side * .3], 1)
        q[..., 2] = np.maximum(q[..., 2], .01)
        c = np.repeat(np.c_[C[k, :3] ** .85, np.zeros(n)][:, None], 6, 1)
        s.add(q, np.array([[0, 1, 2, 3], [3, 2, 4, 5]])[None] + (np.arange(n) * 6)[:, None, None], c, np.zeros((n * 2, 4, 2)))

    def fray(s, P, col, n=10):
        """The cut end of a strand, opening into fibres."""
        e, d = P[-1], P[-1] - P[-4]
        th, u = math.atan2(d[1], d[0]), np.linspace(0, 1, 7)
        for _ in range(n):
            q, L, bend = th + s.r.normal(0, .42), s.r.uniform(.25, .7), s.r.normal(0, .6)
            s.strand(np.c_[e[0] + L * u * np.cos(q + bend * u), e[1] + L * u * np.sin(q + bend * u), np.maximum(.03, e[2] * (1 - u) + s.r.uniform(.02, .25) * u)],
                     .034, col * s.r.uniform(.85, 1.2), 4, taper=lambda t: 1.1 - .8 * t, ply=0)

    def mesh(s):
        V, F, C, U = (np.concatenate(q) for q in (s.V, s.F, s.C, s.U))
        me = bpy.data.meshes.new('yarn')
        me.from_pydata(V.tolist(), [], F.tolist())
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel())
        uv = me.uv_layers.new(name='along')
        uv.data.foreach_set('uv', U.astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.update()
        return me


def wool(T, plies=3, lay=.40):
    """Three plies twisted together: soft ridges running slantwise round every strand. Matte."""
    m, nt, b = T._new('yarn')
    N, L = nt.nodes, nt.links

    def math_(op, a, c=None, d=None):
        n = N.new('ShaderNodeMath')
        n.operation = op
        for k, q in enumerate((a, c, d)):
            if q is None:
                continue
            if isinstance(q, (int, float)):
                n.inputs[k].default_value = q
            else:
                L.new(q, n.inputs[k])
        return n.outputs[0]
    at, uv, sp, tc, no, hs, bp = (N.new('ShaderNode' + k) for k in ('Attribute', 'UVMap', 'SeparateXYZ', 'TexCoord', 'TexNoise', 'HueSaturation', 'Bump'))
    at.attribute_name, uv.uv_map = 'tint', 'along'
    L.new(uv.outputs[0], sp.inputs[0])
    turn = math_('MULTIPLY_ADD', sp.outputs['Y'], float(plies), math_('DIVIDE', sp.outputs['X'], lay))
    ridge = math_('POWER', math_('ABSOLUTE', math_('COSINE', math_('MULTIPLY', turn, PI))), .7)
    ridge = math_('MULTIPLY_ADD', math_('SUBTRACT', ridge, 1.0), at.outputs['Alpha'], 1.0)          # 1 where there is no ply
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 13, 6
    L.new(tc.outputs['Object'], no.inputs['Vector'])
    val = math_('MULTIPLY', math_('MULTIPLY_ADD', ridge, .36, .64), math_('MULTIPLY_ADD', no.outputs[0], .6, .70))
    L.new(val, hs.inputs['Value'])
    L.new(at.outputs['Color'], hs.inputs['Color'])
    L.new(hs.outputs[0], b.inputs['Base Color'])
    L.new(math_('MULTIPLY_ADD', no.outputs[0], .35, ridge), bp.inputs['Height'])
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .05
    L.new(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = .95, .08
    b.inputs['Sheen Weight'].default_value, b.inputs['Sheen Roughness'].default_value = .22, .5
    b.inputs['Sheen Tint'].default_value = (1, .80, .45, 1)
    return m


# ---- the ball ---------------------------------------------------------------
def unit(v):
    return v / np.linalg.norm(v)


def spin(v, axis, a):
    return v * math.cos(a) + np.cross(axis, v) * math.sin(a) + axis * np.dot(axis, v) * (1 - math.cos(a))


def ball(Y, rnd, col):
    """Wound the way hands do it: a few turns one way, then a few across them. Hidden yarn is left out."""
    bands, first, K = [], rnd.uniform(0, PI), 13
    for k in range(K):
        az, el = first + k * 2.399 + rnd.uniform(-.25, .25), rnd.uniform(-.5, .5)
        n = np.array((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        pole = unit(np.cross(n, unit(np.array((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.uniform(-.5, .5))))))
        M = 13 if k < K - 5 else rnd.randint(6, 9)
        turns = [(unit(spin(n, pole, (m - (M - 1) / 2) * .024 + rnd.gauss(0, .010))), (m - (M - 1) / 2) * .080 + rnd.gauss(0, .005)) for m in range(M)]
        bands.append((R - .052 * min(4, K - 1 - k) - .006 * max(0, K - 5 - k), turns))
    step = .17 / R
    ang = np.arange(0, 2 * PI + step, step)
    for k, (rad, turns) in enumerate(bands):
        for n, off in turns:
            a = unit(np.cross(n, (0, 0, 1)) if abs(n[2]) < .99 else np.array((1., 0, 0)))
            b, c, f0 = np.cross(n, a), math.sqrt(1 - off * off), rnd.uniform(0, 6.28)
            D = n * off + c * (a * np.cos(ang)[:, None] + b * np.sin(ang)[:, None])
            wob = rad + .020 * np.sin(3 * ang + f0) + .016 * np.sin(7 * ang + 2 * f0) + rnd.uniform(-.02, .025)
            under = np.zeros(len(D), bool)                               # under a later band, or round the bottom where nobody looks
            for _, later in bands[k + 1:]:
                under |= np.min([np.abs(D @ n2 - o2) for n2, o2 in later], 0) < .046
            see = ~under & (D[:, 2] > -.5)
            P, tone, i = D * wob[:, None], rnd.uniform(.92, 1.06), 0
            while i < len(see):
                j = i
                while j < len(see) and see[j]:
                    j += 1
                if j > i:
                    lo, hi = max(0, i - 3), min(len(see), j + 3)         # tuck both ends in under what covers them
                    if hi - lo > 4:
                        Y.strand(P[lo:hi] * (1, 1, FLAT) + (0, 0, R * FLAT + .13), THICK, col * tone, v=6, up=D[lo:hi])
                i = j + 1
    # a dark middle, so no light gets through
    u, w = np.meshgrid(np.linspace(0, 2 * PI, 37), np.linspace(-PI / 2, PI / 2, 19))
    q = np.stack([np.cos(w) * np.cos(u), np.cos(w) * np.sin(u), np.sin(w)], -1) * (R - .62) * (1, 1, FLAT)
    q[..., 2] = np.where(q[..., 2] < 0, q[..., 2] * (R + .13 / FLAT) / (R - .62), q[..., 2]) + R * FLAT + .13
    g = np.arange(37 * 19).reshape(19, 37)
    F = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1)
    Y.add(q, F, np.broadcast_to(np.append(col * .35, 0), q.shape[:2] + (4,)), np.zeros((F.size // 4, 4, 2)))


# ---- the tangle -------------------------------------------------------------
def pile(P, r, lift=None, slope=.6, passes=3):
    """Heights for a strand that lies on the table and climbs over itself wherever it crosses."""
    n = len(P)
    z, ds = np.full(n, r) + (lift if lift is not None else 0), np.linalg.norm(np.diff(P, axis=0), axis=1)
    gap = int(3.2 * r / max(ds.mean(), 1e-6)) + 2
    for _ in range(passes):
        for i in range(gap, n):
            d = np.hypot(*(P[:i - gap] - P[i]).T)
            on = d < 1.9 * r
            if on.any():
                z[i] = max(z[i], (z[:i - gap][on] + np.sqrt(3.6 * r * r - d[on] ** 2 * .99)).max())
        for i in range(1, n):
            z[i] = max(z[i], z[i - 1] - slope * ds[i - 1])
        for i in range(n - 2, -1, -1):
            z[i] = max(z[i], z[i + 1] - slope * ds[i])
        z = np.maximum(r, np.convolve(np.pad(z, 3, mode='edge'), np.ones(7) / 7, 'valid'))
    return z


def scribble(rnd, long, far, step=.13):
    """A strand that sweeps one way, then curls the other, and drifts back whenever it strays."""
    edge = wobble(rnd.random(), ((2, .12), (3, .10), (5, .06)))
    a, th = rnd.uniform(0, 6.3), rnd.uniform(0, 6.3)
    x, y, k, want, left, pts = far * .6 * math.cos(a), far * .6 * math.sin(a), 0, .5, 4, []
    for _ in range(int(long / step)):
        pts.append((x, y))
        left -= step
        if left < 0:
            want = rnd.choice((rnd.uniform(.05, .35), rnd.uniform(.45, .9), rnd.uniform(.5, 1.1), rnd.uniform(1.2, 2.3))) * rnd.choice((-1, 1))
            left = max(1.5, min(7, rnd.uniform(.45, 1.25) * 2 * PI / abs(want)))
        out = math.hypot(x, y) / (far * (1 + edge(math.atan2(y, x))))
        back = (math.atan2(-y, -x) - th + PI) % (2 * PI) - PI
        pull = max(0, min(1, (out - .72) / .45))
        k += (want * (1 - pull) + max(-1.5, min(1.5, 1.2 * back)) * pull - k) * .15
        th += (k + rnd.gauss(0, .25)) * step
        x, y = x + math.cos(th) * step, y + math.sin(th) * step
    return np.array(pts)


def setup(T):
    return dict(wool=wool(T))


def make(T, k, state, i, rnd, g):
    """One ball, or what is left of one, inside the group g, centred on it, on the table."""
    Y = Yarn(rnd)
    col = np.array(lin(MUSTARD)[:3]) * rnd.uniform(.90, 1.08) * np.array((1, 1 + rnd.uniform(-.05, .05), 1 + rnd.uniform(-.15, .15)))
    if state == 'good':
        ball(Y, rnd, col)
        t0, way = rnd.uniform(0, 2 * PI), rnd.choice((-1, 1))            # the loose end, leaving the ball and curling on the table
        q = np.linspace(0, 1, 46)
        rad = R * (.80 + .60 * q ** .75) - .55 * np.clip(q - .72, 0, 1) ** 1.2 * 3
        th = t0 + way * q * rnd.uniform(1.1, 1.6)
        z = np.maximum(THICK, 1.5 * (1 - q / .33))
        z = np.convolve(np.pad(z, 3, mode='edge'), np.ones(7) / 7, 'valid')
        P = np.c_[rad * np.cos(th), rad * np.sin(th), z]
        Y.strand(P, THICK, col)
        Y.fray(P, col)
        Y.fluff(4200)
        T.put(Y.mesh(), k['wool'], rot=(0, 0, 0), scale=(rnd.uniform(.97, 1.03), rnd.uniform(.97, 1.03), rnd.uniform(.95, 1.02)), parent=g)
        return
    P = scribble(rnd, rnd.uniform(325, 360), 4.6)
    P -= (P.min(0) + P.max(0)) / 2
    P *= 4.34 / np.abs(P).max(0)
    s = np.linspace(0, 1, len(P))
    lift = np.zeros(len(P))
    for _ in range(9):                                                   # some loops stand up off the table
        lift += rnd.uniform(.2, .8) * np.exp(-((s - rnd.random()) / rnd.uniform(.004, .010)) ** 2)
    P = np.c_[P, pile(P, THICK, lift)]
    Y.strand(P, THICK, col, v=6)
    Y.fray(P, col)
    Y.fray(P[::-1], col)
    Y.fluff(4200)
    T.put(Y.mesh(), k['wool'], parent=g)

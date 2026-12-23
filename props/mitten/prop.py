# SPDX-License-Identifier: GPL-3.0-or-later
"""Small red mittens on a string, knitted stitch by stitch. Both there, or one gone and the string cut."""
import math

import bpy
import numpy as np

from table import PI, lin

ONE, MANY = 'pair of mittens', 'pairs of mittens'
CELL = 14.2                                  # centimetres from one pair to the next
CLOSER = .93                                 # else three quarters of the picture is bare table
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'together', 'bad': 'one missing'}
TABLE = 'chalk'
SAYS = 'Somebody small is waiting for the other half.'
GOOD_FOR = ['children', 'pick-ups and drop-offs', 'things that only work as a pair']

RED = '#A12E2D'
WALE, ROW = .60, .44                         # one stitch, across and along
RIB = 2.3                                    # where the cuff ends and the hand begins
HAND = [(-1.72, -1.2), (1.72, -1.2), (1.68, .8), (1.72, 2.2), (2.0, 3.2), (2.14, 4.6), (2.12, 6.2), (1.92, 7.6), (1.32, 8.75), (0, 9.3),
        (-1.32, 8.75), (-1.92, 7.6), (-2.12, 6.2), (-2.12, 4.6), (-1.98, 3.2), (-1.72, 2.2), (-1.68, .8)]
THUMB = [(-.3, -.92), (.8, -.95), (1.8, -.93), (2.6, -.86), (3.2, -.62), (3.52, 0), (3.2, .62), (2.6, .86), (1.8, .93), (.8, .95), (-.3, .92)]


# ---- wool -------------------------------------------------------------------
def rgb(h):
    return np.array(lin(h)[:3])


def spline(pts, n=9):
    """A smooth closed outline through a few points."""
    P, t, out = np.array(pts, float), np.linspace(0, 1, n, endpoint=False)[:, None], []
    for i in range(len(P)):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out)


class Cloth:
    """Something soft lying flat. Knows how far any point is from its edge, and how high it stands there."""
    def __init__(s, outline, high, soft, rnd, lumps=.10, step=.12):
        s.high, s.soft, s.step, s.folds, s.swell = high, soft, step, [], None
        s.o = outline.min(0) - .6
        nx, ny = np.ceil((outline.max(0) + .6 - s.o) / step).astype(int) + 1
        X, Y = np.meshgrid(s.o[0] + np.arange(nx) * step, s.o[1] + np.arange(ny) * step)
        D, inside = np.full(X.shape, 1e9), np.zeros(X.shape, bool)
        for (ax, ay), (bx, by) in zip(outline, np.roll(outline, -1, 0)):
            t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 + 1e-12), 0, 1)
            D = np.minimum(D, np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)))
            inside ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay + 1e-12) + ax)
        s.D = np.where(inside, D, -D)
        s.waves = [(lumps * rnd.uniform(.5, 1), rnd.uniform(.5, 1.5) * rnd.choice((-1, 1)), rnd.uniform(.5, 1.5), rnd.uniform(0, 6.3)) for _ in range(4)]

    def edge(s, x, y):
        u, v = np.clip((x - s.o[0]) / s.step, 0, s.D.shape[1] - 1.01), np.clip((y - s.o[1]) / s.step, 0, s.D.shape[0] - 1.01)
        i, j = u.astype(int), v.astype(int)
        u, v = u - i, v - j
        return (s.D[j, i] * (1 - u) + s.D[j, i + 1] * u) * (1 - v) + (s.D[j + 1, i] * (1 - u) + s.D[j + 1, i + 1] * u) * v

    def z(s, x, y):
        q = 1 - np.clip(s.edge(x, y) / s.soft, 0, 1)
        k = np.sqrt(1 - q * q)
        h = s.high * (1 + sum(a * np.sin(fx * x + fy * y + p) for a, fx, fy, p in s.waves))
        if s.swell:
            h = h * s.swell(x, y)
        for x0, y0, th, far, amp, wide in s.folds:                      # a crease: a soft ridge that dies away
            along, off = (x - x0) * math.cos(th) + (y - y0) * math.sin(th), -(x - x0) * math.sin(th) + (y - y0) * math.cos(th)
            h = h + amp * np.exp(-(off / wide) ** 2) * np.clip(1 - np.abs(along / far * 2 - 1) ** 3, 0, 1) * (along > 0) * (along < far)
        return h * k


class Wool:
    """Collects stitches, threads and fluff, and hands them over as one mesh with a colour at every point."""
    def __init__(s, rnd):
        s.V, s.F, s.C, s.n, s.r = [], [], [], 0, np.random.default_rng(rnd.randrange(1 << 30))

    def add(s, V, F, C):
        s.V.append(V.reshape(-1, 3))
        s.F.append(F.reshape(-1, 4) + s.n)
        s.C.append(np.broadcast_to(C, V.shape).reshape(-1, 3))
        s.n += len(s.V[-1])

    def knit(s, S, x, y, way, w, h, up, col, tone=.22):
        """Real stitches: each V is two fat legs of yarn laid on the cloth S. way is the direction the column runs."""
        M = len(x)
        if not M:
            return
        x, y, way, w, h, up = (np.broadcast_to(np.asarray(q, float), M)[:, None, None] for q in (x, y, way, w, h, up))
        A, B = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(0, 1, 6))
        A, B = A[None], B[None]
        fat, k = np.sin(PI * (.1 + .8 * B)) ** .5, np.sqrt(1 - A * A)
        g = np.arange(30).reshape(6, 5)
        quad = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 4)
        shade = 1 + tone * s.r.normal(0, .55, (M, 1, 1, 1))
        for side in (-1, 1):
            a, b = (side * (.105 + .30 * B) + .25 * A * fat) * w, (B - .5) * 1.28 * h
            off = w * (.31 * k * (.5 + .5 * fat) + .24 * (.5 - B)) + up
            px, py = x + a * np.sin(way) + b * np.cos(way), y - a * np.cos(way) + b * np.sin(way)
            e = .05
            gx = np.clip((S.z(px + e, py) - S.z(px - e, py)) / (2 * e), -2.5, 2.5)
            gy = np.clip((S.z(px, py + e) - S.z(px, py - e)) / (2 * e), -2.5, 2.5)
            n = 1 / np.sqrt(1 + gx * gx + gy * gy)
            V = np.stack([px - gx * n * off, py - gy * n * off, np.maximum(S.z(px, py) + n * off, .004)], -1)
            c = np.asarray(col)[:, None, None, :] * shade * (.70 + .30 * k * fat)[..., None] * (1 + np.array((.05, .16, .16)) * s.r.normal(size=(M, 1, 1, 3)))
            s.add(V, quad[None] + (np.arange(M) * 30)[:, None, None], c)

    def under(s, S, keep, x, y, col, step=.24, drop=.10):
        """The dark inside of the knitting, seen between the stitches."""
        nx, ny = int(S.D.shape[1] * S.step / step), int(S.D.shape[0] * S.step / step)
        X, Y = np.meshgrid(s_(S.o[0], nx, step), s_(S.o[1], ny, step))
        ok = keep(X, Y) & (S.edge(X, Y) > .05)
        g = np.arange(X.size).reshape(X.shape)
        f = ok[:-1, :-1] & ok[:-1, 1:] & ok[1:, 1:] & ok[1:, :-1]
        F = np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:], g[1:, :-1]], -1)[f]
        near = np.argmin((X.reshape(-1, 1) - x) ** 2 + (Y.reshape(-1, 1) - y) ** 2, 1)
        s.add(np.stack([X, Y, np.maximum(S.z(X, Y) - drop, .01)], -1), F, (np.asarray(col)[near] * .42).reshape(X.shape + (3,)))

    def strand(s, P, r, col, v=6, taper=None, twist=2.6):
        """A length of plied yarn through the points P."""
        P = np.asarray(P, float)
        n = len(P)
        t = np.gradient(P, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        a = np.cross(t, (0, 0, 1))
        a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
        b = np.cross(a, t)
        R = r * (np.array([taper(q) for q in np.linspace(0, 1, n)]) if taper else np.ones(n))
        ph = 2 * PI * np.arange(v) / v
        go = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        V = P[:, None] + (a[:, None] * np.cos(ph)[None, :, None] + b[:, None] * np.sin(ph)[None, :, None]) * R[:, None, None]
        ply = .80 + .20 * np.cos(2 * ph[None] + go[:, None] * twist / r * .35)
        i, j = np.meshgrid(np.arange(n - 1), np.arange(v), indexing='ij')
        F = np.stack([i * v + j, i * v + (j + 1) % v, (i + 1) * v + (j + 1) % v, (i + 1) * v + j], -1)
        s.add(V, F, np.asarray(col) * ply[..., None])

    def edging(s, P, col, r=.09, lay=.50):
        """The cast-on edge: one row of slanting bumps, like a cord sewn along the wool."""
        t = np.gradient(P, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        a = np.cross(t, (0, 0, 1))
        go = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        for k in (0, PI):
            ph = go * 2 * PI / lay + k
            s.strand(P + a * (np.cos(ph) * r * .95)[:, None] + np.array((0, 0, 1)) * (np.sin(ph) * r * .8)[:, None], r, col)

    def hem(s, S, P, col, r=.13):
        """The turn of the cloth at the outline, so the edge is wool and not the points of the stitches."""
        e = .1
        g = np.stack([S.edge(P[:, 0] + e, P[:, 1]) - S.edge(P[:, 0] - e, P[:, 1]), S.edge(P[:, 0], P[:, 1] + e) - S.edge(P[:, 0], P[:, 1] - e)], 1)
        Q = P + g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9) * r * .9
        s.strand(np.c_[Q, np.full(len(Q), r + .10)], r, col * .85)

    def fluff(s, n, long=.42, wide=.013, lift=.55):
        """Loose fibres standing off the wool. They soften every edge."""
        V, C, F = np.concatenate(s.V), np.concatenate(s.C), np.concatenate(s.F)
        k = F[s.r.integers(0, len(F), n), 0]
        k = k[V[k, 2] > .03]
        n = len(k)
        th, L = s.r.uniform(0, 2 * PI, n), long * s.r.uniform(.4, 1.2, n)
        bend = th + s.r.normal(0, .7, n)
        d = lambda q, u: np.stack([np.cos(q), np.sin(q), np.full(n, u)], 1)
        p0 = V[k]
        p1 = p0 + d(th, lift) * L[:, None] * .5
        p2 = p1 + d(bend, -.1) * L[:, None] * .5
        side = np.stack([-np.sin(th), np.cos(th), np.zeros(n)], 1) * wide / 2
        q = np.stack([p0 - side, p0 + side, p1 + side, p1 - side, p2 + side * .3, p2 - side * .3], 1)
        q[..., 2] = np.maximum(q[..., 2], .01)
        F = np.array([[0, 1, 2, 3], [3, 2, 4, 5]])[None] + (np.arange(n) * 6)[:, None, None]
        s.add(q, F, np.repeat((C[k] ** .8)[:, None], 6, 1))

    def mesh(s, shift=(0, 0, 0), warp=None):
        V, F, C = np.concatenate(s.V), np.concatenate(s.F), np.concatenate(s.C)
        V = (warp(V) if warp else V) + np.array(shift)
        used = np.zeros(len(V), bool)
        used[F] = True
        new = np.cumsum(used) - 1
        V, F, C = V[used], new[F], C[used]
        me = bpy.data.meshes.new('wool')
        me.from_pydata(V.tolist(), [], F.tolist())
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.c_[np.clip(C, 0, 1), np.ones(len(C))].astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.update()
        return me


def s_(a, n, step):
    return a + (np.arange(n) + .5) * step


def wool(T):
    """Matte yarn. Takes its colour from the mesh, adds fibre and a little bloom at the edges."""
    m, nt, b = T._new('wool')
    N, L = nt.nodes, nt.links
    at, tc, no, mr, hs, bp = (N.new('ShaderNode' + k) for k in ('Attribute', 'TexCoord', 'TexNoise', 'MapRange', 'HueSaturation', 'Bump'))
    at.attribute_name = 'tint'
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 11, 6
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = .3, .7
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = .84, 1.14
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .04
    L.new(tc.outputs['Object'], no.inputs['Vector'])
    L.new(no.outputs[0], mr.inputs['Value'])
    L.new(mr.outputs[0], hs.inputs['Value'])
    L.new(at.outputs['Color'], hs.inputs['Color'])
    L.new(hs.outputs[0], b.inputs['Base Color'])
    L.new(no.outputs[0], bp.inputs['Height'])
    L.new(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = .95, .08
    b.inputs['Sheen Weight'].default_value, b.inputs['Sheen Roughness'].default_value = .25, .5
    return m


# ---- the mittens ------------------------------------------------------------
def trim(S, x, y, way, w, h):
    """Narrow the stitches along the edge, so the outline stays smooth. Returns which ones are left as well."""
    e, d, keep = .09, S.edge(x, y), np.ones(len(x), bool)
    gx, gy = (S.edge(x + e, y) - S.edge(x - e, y)) / (2 * e), (S.edge(x, y + e) - S.edge(x, y - e)) / (2 * e)
    size = [w, h]
    for n, (ax, ay) in enumerate(((np.sin(way), -np.cos(way)), (np.cos(way), np.sin(way)))):
        k = gx * ax + gy * ay
        cut = np.where(np.abs(k) > .55, np.clip(size[n] / 2 - d / np.maximum(np.abs(k), .55), 0, None), 0)
        x, y = x + ax * np.sign(k) * cut / 2, y + ay * np.sign(k) * cut / 2
        keep &= cut < size[n] * .62
        size[n] = size[n] - cut
    return x, y, size[0], size[1], keep & (d > -.2)


def pile(P, r, slope=.7, passes=3):
    """Heights for a cord that lies on the table and climbs over itself wherever it crosses."""
    n = len(P)
    z, ds = np.full(n, r), np.linalg.norm(np.diff(P, axis=0), axis=1)
    gap = int(3 * r / max(ds.mean(), 1e-6)) + 2
    for _ in range(passes):
        for i in range(gap, n):
            d = np.hypot(*(P[:i - gap] - P[i]).T)
            on = d < 2 * r
            if on.any():
                z[i] = max(z[i], (z[:i - gap][on] + np.sqrt(4 * r * r - d[on] ** 2)).max())
        for i in range(1, n):
            z[i] = max(z[i], z[i - 1] - slope * ds[i - 1])
        for i in range(n - 2, -1, -1):
            z[i] = max(z[i], z[i + 1] - slope * ds[i])
        z = np.maximum(r, np.convolve(np.pad(z, 3, mode='edge'), np.ones(7) / 7, 'valid'))
    return z


def through(pts, step=.11):
    """A smooth open line through a few points, evenly stepped."""
    P = np.array(pts, float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    t, out = np.linspace(0, 1, 24, endpoint=False)[:, None], []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    Q = np.concatenate(out + [P[-2:-1]])
    go = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    u = np.linspace(0, go[-1], int(go[-1] / step) + 2)
    return np.stack([np.interp(u, go, Q[:, k]) for k in range(Q.shape[1])], 1)


def cord(W, P, col, cut=False):
    """Two plies twisted round each other. Where it was cut they come apart and fray."""
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    a = np.cross(t, (0, 0, 1))
    a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
    b, go = np.cross(a, t), np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    wide = .085 + (np.clip(1 - (go[-1] - go) / .9, 0, 1) ** 1.5 * .17 if cut else 0)
    for s in (0, PI):
        ph = go * 2 * PI / .66 + s
        Q = P + (a * np.cos(ph)[:, None] + b * np.sin(ph)[:, None] * .8) * np.reshape(wide, (-1, 1))
        Q[:, 2] = np.maximum(Q[:, 2], .09)
        W.strand(Q, .098, col, v=7)
        if cut:
            e, d = Q[-1], Q[-1] - Q[-4]
            th = math.atan2(d[1], d[0])
            for _ in range(9):
                q, L = th + W.r.normal(0, .5), W.r.uniform(.35, .85)
                u = np.linspace(0, 1, 7)
                bend = W.r.normal(0, .5)
                x, y = e[0] + L * u * np.cos(q + bend * u), e[1] + L * u * np.sin(q + bend * u)
                x, y = x + W.r.normal(0, .03), y + W.r.normal(0, .03)
                z = np.maximum(.03, e[2] * (1 - u) + W.r.uniform(.02, .3) * u)
                W.strand(np.c_[x, y, z], .034, col * W.r.uniform(.85, 1.25), v=4, taper=lambda t: 1.1 - .8 * t)


def mitten(W, rnd, col, side):
    """One mitten, fingers up, cuff at the bottom, thumb to the right if side is 1. Returns where the cord is sewn on."""
    n0 = len(W.V)
    P = spline([(x + rnd.gauss(0, .045), y + rnd.gauss(0, .045)) for x, y in HAND])
    S = Cloth(P, 1.85, 1.75, rnd, lumps=.07)
    S.swell = lambda x, y: .58 + .42 * np.clip((y - .6) / 3.2, 0, 1) ** .8
    for _ in range(rnd.randint(2, 4)):                                   # soft dents where a hand has been
        S.folds.append((rnd.uniform(-1.9, .2), rnd.uniform(2.8, 6.4), rnd.uniform(-.6, .9), rnd.uniform(1.8, 3.4), rnd.choice((-1, 1)) * rnd.uniform(.12, .30), rnd.uniform(.28, .5)))
    way = math.radians(rnd.uniform(39, 46))
    f, across = np.array((math.cos(way), math.sin(way))), np.array((-math.sin(way), math.cos(way)))
    base = np.array((1.08, rnd.uniform(3.0, 3.25)))
    Q = spline([tuple(base + a * f + b * across) for a, b in THUMB])
    TH = Cloth(Q, rnd.uniform(1.3, 1.5), .92, rnd, lumps=.05)
    jit = lambda s, n: W.r.normal(0, s, n)

    X, Y = np.meshgrid(np.arange(-4, 5) * WALE, RIB + (np.arange(17) + .5) * ROW)        # the hand
    X, Y = X.ravel(), Y.ravel()
    x, y, w, h, keep = trim(S, X, Y, np.full(len(X), PI / 2), np.full(len(X), WALE), np.full(len(X), ROW))
    n = len(x)
    c = np.tile(col, (n, 1))
    W.knit(S, (x + jit(.012, n))[keep], (y + jit(.012, n))[keep], (PI / 2 + jit(.05, n))[keep], (w * (1 + jit(.03, n)))[keep], (h * (1 + jit(.04, n)))[keep], 0, c[keep])
    W.under(S, lambda X, Y: Y > RIB - .1, x, y, c)
    W.hem(S, P[(P[:, 1] > RIB + .1)], col)

    A, B = np.meshgrid(np.arange(-.2, 3.6, ROW), (np.arange(4) - 1.5) * .50)               # the thumb
    X, Y = (base[0] + A * f[0] + B * across[0]).ravel(), (base[1] + A * f[1] + B * across[1]).ravel()
    x, y, w, h, keep = trim(TH, X, Y, np.full(len(X), way), np.full(len(X), .50), np.full(len(X), ROW))
    keep &= TH.z(x, y) > S.z(x, y) - .35
    n = len(x)
    c = np.tile(col, (n, 1))
    W.knit(TH, (x + jit(.012, n))[keep], (y + jit(.012, n))[keep], (way + jit(.05, n))[keep], w[keep], h[keep], 0, c[keep])
    W.under(TH, lambda X, Y: X > 1.0, x, y, c)
    W.hem(TH, Q[(Q - base) @ f > 1.5], col, .12)

    ribs, pitch = 6, .585                                                                # the cuff
    X, Y = np.meshgrid((np.arange(ribs) - (ribs - 1) / 2) * pitch, (np.arange(6) + .62) * ROW)
    X, Y = X.ravel(), Y.ravel()
    n = len(X)
    c = np.tile(col * .97, (n, 1))
    W.knit(S, X + jit(.014, n), Y, PI / 2 + jit(.03, n), .50, ROW, .13, c)
    W.under(S, lambda X, Y: (Y > -.06) & (Y < RIB + .15), X, Y, c)
    low = Cloth(P, .16, .2, rnd)
    ex = np.linspace(-1.64, 1.64, 52)
    wave = .04 * np.cos(2 * PI * ex / pitch)
    W.under(low, lambda X, Y: (Y > -.3) & (Y < .3), X, Y, c * 1.2)
    W.edging(np.c_[ex * .98 + rnd.uniform(-.06, .06), -.27 + rnd.uniform(-.05, .03) + wave * .6, np.full(52, .22)], col * .85)
    W.edging(np.c_[ex, .02 + wave, S.z(ex, np.full(52, .05)) + .07 + wave], col)

    turn, at = max(-.13, min(.06, rnd.gauss(-.045, .05))), rnd.uniform(-.7, .3)
    knot = np.array((at, .34))
    top = float(S.z(knot[0], knot[1])) + .24
    q = np.linspace(0, 2 * PI, 12)
    W.strand(np.c_[knot[0] + .15 * np.cos(q), knot[1] + .12 * np.sin(q), top + .05 * np.sin(2 * q)], .085, col * .95)

    def place(x, y):                                                     # lean a little, mirror for the left hand, slide to its side
        c_, s_ = math.cos(turn), math.sin(turn)
        return side * (c_ * x - s_ * y + 2.42), s_ * x + c_ * y
    for V in W.V[n0:]:
        V[:, 0], V[:, 1] = place(V[:, 0].copy(), V[:, 1].copy())
    if side < 0:                                                         # keep the faces the right way out after mirroring
        for j in range(n0, len(W.F)):
            W.F[j] = W.F[j][:, ::-1]
    return np.array((*place(knot[0], knot[1] - .1), top)), np.array((*place(knot[0], -.75), .18))


def setup(T):
    return dict(wool=wool(T))


def make(T, k, state, i, rnd, g):
    """Lay out one pair inside the group g, centred on it, on the table."""
    W, size = Wool(rnd), rnd.uniform(.935, .975)
    col = rgb(RED) * rnd.uniform(.90, 1.08) * np.array((1, 1 + rnd.uniform(-.12, .12), 1 + rnd.uniform(-.12, .12)))
    here = (-1, 1) if state == 'good' else ((-1,) if i % 2 else (1,))
    ends = {s: mitten(W, rnd, col, s) for s in here}
    r = .18
    if state == 'good':
        (a, a2), (b, b2) = ends[-1], ends[1]
        m, d, q = rnd.uniform(-.7, .7), rnd.uniform(.42, .60), rnd.choice((-1, 1))
        mid = [(m + d * math.sin(t) * 1.25, -1.5 + q * d * (.75 - math.cos(t))) for t in np.linspace(-1.9, 1.9 + 2 * PI, 9)[1:-1]] if i % 3 != 1 else \
              [(-.9, -1.75 + rnd.uniform(-.2, .3)), (rnd.uniform(-.3, .3), -1.0 + rnd.uniform(-.3, .3)), (1.0, -1.7 + rnd.uniform(-.2, .3))]
        P = through([a[:2], a2[:2], *mid, b2[:2], b[:2]])
        z = pile(P, r)
        z[:9] = np.maximum(z[:9], np.linspace(a[2], r, 9))
        z[-9:] = np.maximum(z[-9:], np.linspace(r, b[2], 9))
        cord(W, np.c_[P, z], col * 1.05)
    else:                                                                # the cord wanders over to the empty side and stops
        s = here[0]
        a, a2 = ends[s]
        u = -s
        by = [(-1.1, -.5, -1.8, -1.3), (.6, 1.1, -1.1, -.4), (2.6, 3.4, -1.3, -.6), (4.2, 4.8, .5, 1.2), (3.3, 3.9, 2.4, 3.0), (1.9, 2.5, 2.9, 3.6), (1.8, 3.0, 5.0, 6.0)]
        P = through([a[:2], a2[:2]] + [(u * rnd.uniform(x0, x1), rnd.uniform(y0, y1)) for x0, x1, y0, y1 in by])
        z = pile(P, r)
        z[:9] = np.maximum(z[:9], np.linspace(a[2], r, 9))
        cord(W, np.c_[P, z], col * 1.05, cut=True)
    W.fluff(1500 * len(here), long=.48)
    T.put(W.mesh((0, -3.75, 0)), k['wool'], rot=(0, 0, rnd.gauss(0, .035)), scale=(size, size, size), parent=g)

# SPDX-License-Identifier: GPL-3.0-or-later
"""A child's wool sock, knitted stitch by stitch. Whole, or worn right through at the toe and the heel."""
import math

import bpy
import numpy as np

from table import PI, lin, wobble

ONE, MANY = 'sock', 'socks'
CELL = 12.4                                  # centimetres from one sock to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'whole', 'bad': 'holed'}
TABLE = 'moss'
SAYS = 'An everyday chore, done over and over.'
GOOD_FOR = ['everyday chores', 'small jobs repeated many times', 'wear nobody noticed']

CREAM, NAVY, DIRT = '#EADFC7', '#2B3A5E', '#6B5B47'
WALE, ROW = .47, .36                         # one stitch, across and along
TOP, RIB = 4.72, 2.60                        # where the cuff starts and ends
TURN = math.radians(-12)                     # the way the foot points
ANKLE = np.array((0, -2.72))                 # where the middle of the leg meets the middle of the foot
TOE = 7.35                                   # from the ankle to the last row

OUTLINE = [(-2.12, 6.4), (2.12, 6.4), (2.08, 4.2), (2.02, 2.2), (2.0, .5), (2.28, -.62), (3.1, -1.28), (4.5, -1.72),
           (5.9, -2.12), (7.05, -2.72), (7.62, -3.72), (7.42, -4.85), (6.45, -5.52), (4.7, -5.5), (2.6, -5.3), (.7, -5.5),
           (-.9, -5.5), (-2.1, -4.9), (-2.68, -3.7), (-2.5, -2.3), (-2.14, -.8), (-2.04, 1.2), (-2.08, 3.6)]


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
        s.high, s.soft, s.step, s.folds = high, soft, step, []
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

    def knit(s, S, x, y, way, w, h, up, col, tone=.10):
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
            c = np.asarray(col)[:, None, None, :] * shade * (.70 + .30 * k * fat)[..., None] * (1 + .04 * s.r.normal(size=(M, 1, 1, 1)))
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


# ---- the sock ---------------------------------------------------------------
def columns():
    """Every stitch of a sock: down the leg, round the heel, along the foot. Returns x, y, way, colour name."""
    f, n = np.array((math.cos(TURN), math.sin(TURN))), np.array((math.sin(TURN), -math.cos(TURN)))
    out, bend, r = [], TURN + PI / 2, 1.35
    navy_leg, navy_foot = {1, 2, 5, 6}, {5, 6, 9, 10}
    for i in range(-6, 8):
        d = i * WALE + .02
        # the corner this column would make, then the same corner rounded
        lam = -d * (1 + .87 * math.sin(TURN)) / math.cos(TURN)
        q = ANKLE + .87 * d * n + lam * f
        cut = r * math.tan(bend / 2)
        rows = max(0, int((RIB - (q[1] + cut)) / ROW))
        for j in range(rows):
            out.append((-d, RIB - (j + .5) * ROW, -PI / 2, NAVY if j in navy_leg else CREAM, WALE))
        k = max(0, int((TOE - (lam + cut)) / ROW))
        for j in range(k):
            p = ANKLE + .87 * d * n + (TOE - (j + .5) * ROW) * f
            out.append((p[0], p[1], TURN, NAVY if j in navy_foot else CREAM, WALE * .9))
        # the heel: whatever is left between the two straights, stitches evenly spaced round the bend
        a, b, arc = (RIB - rows * ROW) - (q[1] + cut), (TOE - k * ROW) - (lam + cut), r * bend
        m = max(1, round((a + arc + b) / ROW))
        for j in range(m):
            u = (j + .5) * (a + arc + b) / m
            if u < a:
                p, th = (-d, q[1] + cut + a - u), -PI / 2
            elif u < a + arc:
                th = -PI / 2 + (u - a) / r
                p = (-d + r - r * math.cos(th + PI / 2), q[1] + cut - r * math.sin(th + PI / 2))
            else:
                p, th = q + (cut + u - a - arc) * f, TURN
            out.append((p[0], p[1], th, CREAM, WALE))
    return out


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


def crimp(rnd, x, y, way, long, curl, step=.12, kink=.085, home=None):
    """Yarn pulled out of knitting. It keeps the zigzag of the stitches it came from, and curls first one way, then the other.
    home is (x, y, how far it may stray)."""
    pts, th, k, go, left, want, ph = [], way, rnd.uniform(-1, 1) * curl, 0, 0, 0, 0
    while go < long:
        f = kink * (.62 + .38 * math.sin(go * 1.9 + way * 7)) * math.sin(ph)
        pts.append((x - math.sin(th) * f, y + math.cos(th) * f))
        ph += step * (12.5 + 2.5 * math.sin(go * 1.1 + way * 3))
        left -= step
        if left < 0:
            want, left = rnd.choice((-1, 1)) * curl * rnd.choice((.25, .7, 1.1, 1.6)) * rnd.uniform(.8, 1.2), rnd.uniform(1.0, 4.2)
        out = max(0, min(1, (math.hypot(x - home[0], y - home[1]) / home[2] - .7) / .6)) if home else 0
        if out:
            back = (math.atan2(home[1] - y, home[0] - x) - th + PI) % (2 * PI) - PI
            want_ = want * (1 - out) + max(-1.9, min(1.9, 1.3 * back)) * out
        k += ((want_ if out else want) - k) * .22
        th += k * step + rnd.gauss(0, .035)
        x, y, go = x + math.cos(th) * step, y + math.sin(th) * step, go + step
    return np.array(pts)


def lay(P, S, r, start=None):
    """Let a thread fall over the sock and on to the table."""
    z = S.z(P[:, 0], P[:, 1])
    z = np.where(S.edge(P[:, 0], P[:, 1]) > .02, z + .17, 0)
    s = np.convolve(np.pad(z, 4, mode='edge'), np.ones(9) / 9, 'valid')
    z = np.maximum(s, z * .96) + r
    if start is not None:
        w = np.clip(np.arange(len(z)) / 8, 0, 1)
        z = start * (1 - w) + z * w
    return np.c_[P, z]


class Hole:
    """Worn right through. at() is below 1 inside and climbs outwards, rim() walks round the torn edge."""
    def __init__(s, x, y, a, b, th, seed):
        s.x, s.y, s.a, s.b, s.th = x, y, a, b, th
        s.f = wobble(seed, ((2, .07), (3, .07), (5, .07), (9, .07), (14, .05)))

    def at(s, X, Y):
        u, v = (X - s.x) * math.cos(s.th) + (Y - s.y) * math.sin(s.th), -(X - s.x) * math.sin(s.th) + (Y - s.y) * math.cos(s.th)
        q = np.arctan2(v / s.b, u / s.a)
        return np.hypot(u / s.a, v / s.b) / (1 + np.vectorize(s.f)(q))

    def rim(s, q, k=1.):
        k *= 1 + s.f(q)
        u, v = k * s.a * math.cos(q), k * s.b * math.sin(q)
        return s.x + u * math.cos(s.th) - v * math.sin(s.th), s.y + u * math.sin(s.th) + v * math.cos(s.th)


def setup(T):
    return dict(wool=wool(T), stitches=columns())


def make(T, k, state, i, rnd, g):
    """Knit one sock inside the group g, centred on it, lying on the table."""
    size, bad = rnd.uniform(.97, 1.03), state == 'bad'
    P = spline([(x + rnd.gauss(0, .05), y + rnd.gauss(0, .05)) for x, y in OUTLINE])
    S = Cloth(P, 1.10, .68, rnd)
    th = rnd.uniform(2.5, 2.9)
    for q in range(rnd.randint(2, 4)):                                   # creases fan out from the front of the ankle
        S.folds.append((2.5, -.95, th + q * rnd.uniform(.42, .6), rnd.uniform(1.8, 3.4), rnd.uniform(.16, .30), rnd.uniform(.17, .26)))
    if bad:                                                              # and an old sock slouches
        for q in range(rnd.randint(2, 3)):
            S.folds.append((-2.4, rnd.uniform(-1.2, 2.4), rnd.uniform(-.3, .3), 4.8, rnd.uniform(.14, .26), rnd.uniform(.2, .3)))
    W = Wool(rnd)
    tone, hue = rnd.uniform(.93, 1.04), np.array((1 + rnd.uniform(-.02, .02), 1, 1 + rnd.uniform(-.05, .05)))
    col = {CREAM: rgb(CREAM) * tone * hue, NAVY: rgb(NAVY) * tone * rnd.uniform(.9, 1.15)}
    st = k['stitches']
    x, y, way, w = (np.array([q[c] for q in st], float) for c in (0, 1, 2, 4))
    navy = np.array([q[3] == NAVY for q in st])
    c = np.where(navy[:, None], col[NAVY], col[CREAM])
    x, y, w, h, keep = trim(S, x, y, way, w, np.full(len(x), ROW))

    holes = []
    if bad:
        toe = ANKLE + 5.05 * np.array((math.cos(TURN), math.sin(TURN)))
        holes = [Hole(toe[0] + rnd.uniform(-.2, .0), toe[1] + .02 + rnd.uniform(-.08, .08), rnd.uniform(1.58, 1.74), rnd.uniform(1.24, 1.34), TURN, rnd.random()),
                 Hole(-.62 + rnd.uniform(-.1, .1), -3.62 + rnd.uniform(-.1, .1), rnd.uniform(1.45, 1.65), rnd.uniform(1.20, 1.36), rnd.uniform(.5, 1), rnd.random())]
    out = np.min([q.at(x, y) for q in holes], 0) if bad else np.full(len(x), 9.)
    lip = np.clip((1.22 - out) / .22, 0, 1)                              # 0 on sound cloth, 1 on the torn edge
    curl = np.zeros(len(x))
    for q in holes:                                                      # which curls up, so the hole is in shadow
        up = .5 + .5 * np.cos(np.arctan2(y - q.y, x - q.x) - rnd.uniform(1.9, 2.9))
        curl += np.clip((1.5 - q.at(x, y)) / .5, 0, 1) ** 1.5 * (.16 + .62 * up)
    if bad:                                                              # old, grubby, and worn thin round the holes
        far = np.min([np.hypot(x - q.x, y - q.y) for q in holes], 0)
        spots = .10 * np.sin(1.3 * x + i) * np.sin(1.1 * y + 2 * i)
        grime = np.clip(.34 - .030 * y + .50 * np.exp(-(far / 2.1) ** 2) + spots + .05 * W.r.normal(size=len(x)), .1, .85)[:, None]
        c = c * (1 - grime) + rgb(DIRT) * np.where(navy, .45, 1)[:, None] * grime
    on = keep & (out > 1)
    jit = lambda s: W.r.normal(0, s, len(x))
    W.knit(S, (x + jit(.012) + jit(.03) * lip)[on], (y + jit(.012) + jit(.03) * lip)[on], (way + jit(.04) + jit(.22) * lip)[on],
           (w * (1 + jit(.03)) * (1 - .22 * lip))[on], (h * (1 + jit(.04)))[on], (curl + lip * np.abs(jit(.08)))[on], c[on])
    W.under(S, lambda X, Y: (Y < RIB + .1) & (np.min([q.at(X, Y) for q in holes] or [np.full(X.shape, 9.)], 0) > 1.12), x, y, c)

    if bad:                                                              # the far side of the sock, holed as well but not in quite the same place
        floor = Cloth(P, .24, .3, rnd)
        deep = [Hole(q.x + rnd.uniform(-.38, -.05), q.y + rnd.uniform(.0, .30), q.a * rnd.uniform(.70, .82), q.b * rnd.uniform(.72, .84), q.th, rnd.random()) for q in holes]
        inn = np.min([q.at(x, y) for q in deep], 0)
        see = keep & (out < 1.25) & (inn > 1)
        W.knit(floor, x[see], y[see], way[see] + PI / 2 + jit(.12)[see], ROW * 1.1, WALE, 0, c[see] * .40)
        W.under(floor, lambda X, Y: (np.min([q.at(X, Y) for q in holes], 0) < 1.3) & (np.min([q.at(X, Y) for q in deep], 0) > 1.05), x, y, c)

    # The cuff: raised columns with deep grooves between, and the far side of the opening just showing.
    ribs, pitch, old = 8, .515, (1 - .3 + .3 * rgb(DIRT) / rgb(CREAM)) if bad else 1
    rows = int((TOP - RIB) / ROW) + 1
    X, Y = np.meshgrid((np.arange(ribs) - (ribs - 1) / 2) * pitch, TOP - .12 - (np.arange(rows) + .5) * ROW)
    X, Y = X.ravel(), Y.ravel()
    cc = np.tile(col[CREAM] * old, (len(X), 1))
    W.knit(S, X + W.r.normal(0, .014, len(X)), Y, -PI / 2 + W.r.normal(0, .03, len(X)), .43, ROW, .10, cc)
    W.under(S, lambda X, Y: (Y > RIB - .15) & (Y < TOP + .1), X, Y, cc)
    far = Cloth(P, .20, .2, rnd)
    ex = np.linspace(-2.02, 2.02, 62)
    wave = .035 * np.cos(2 * PI * ex / pitch)
    W.under(far, lambda X, Y: (Y > TOP - .3) & (Y < TOP + .3), X, Y, cc * 1.3)
    W.edging(np.c_[ex * .99 + rnd.uniform(-.05, .08), TOP + .24 + rnd.uniform(-.03, .06) + wave * .6, np.full(62, .24)], cc[0] * .84)
    W.edging(np.c_[ex, TOP + wave, S.z(ex, np.full(62, TOP)) + .07 + wave], cc[0])

    if bad:
        yarn, wool_, dull = .085, col[CREAM] * .62 + rgb(DIRT) * .22, col[NAVY] * .95
        for n, o in enumerate(holes):
            for q in np.arange(0, 2 * PI, .62):                          # dropped loops and broken ends round the edge
                q += rnd.uniform(-.25, .25)
                (px, py), inn = o.rim(q, 1.06), q + PI + o.th + rnd.uniform(-.6, .6)
                here = dull if n == 0 and math.cos(q) < -.35 else wool_
                top = float(S.z(np.array(px), np.array(py))) + .22
                if rnd.random() < .5:
                    L, u = rnd.uniform(.20, .36), np.linspace(0, PI, 9)
                    lx, ly = L * np.sin(u), -.16 * np.cos(u)
                    pts = np.c_[px + lx * math.cos(inn) - ly * math.sin(inn), py + lx * math.sin(inn) + ly * math.cos(inn), top - .3 * np.sin(u) * L]
                else:
                    pts = crimp(rnd, px, py, inn if rnd.random() < .5 else inn + PI, rnd.uniform(.4, .9), 2.6)
                    pts = np.c_[pts, np.maximum(yarn, top + .10 - np.linspace(0, 1, len(pts)) ** 1.6 * rnd.uniform(0, .5))]
                W.strand(pts, yarn, here, taper=lambda t: 1 if t < .7 else 1.2 - .9 * (t - .7) / .3)
            q = rnd.uniform(0, 2 * PI)                                   # one thread that still holds, across the gap
            (ax, ay), (bx, by), u = o.rim(q, 1.08), o.rim(q + rnd.uniform(2.0, 2.6), 1.08), np.linspace(0, 1, 14)
            W.strand(np.c_[ax + (bx - ax) * u, ay + (by - ay) * u - .12 * np.sin(PI * u), .8 - .45 * np.sin(PI * u)], .045, wool_ * .9)
        o = holes[0]                                                     # one long end pulled out of the toe
        for _ in range(200):
            pts = crimp(rnd, o.x - 1.2, o.y + 1.0, rnd.uniform(1.2, 1.9), rnd.uniform(24, 30), .85, home=(5.25, 1.75, 2.1))
            t = pts[16:]
            if t[:, 0].min() > 2.7 and t[:, 0].max() < 7.9 and t[:, 1].min() > -1.3 and t[:, 1].max() < 4.7 and np.ptp(t[:, 1]) > 3.4:
                break
        W.strand(lay(pts, S, .112, .5), .112, dull, taper=lambda t: 1 if t < .97 else 1.3)
        for _ in range(rnd.randint(2, 3)):
            pts = crimp(rnd, o.x + rnd.uniform(.6, 1.3), o.y + rnd.uniform(-.5, .8), rnd.uniform(-1, 1.3), rnd.uniform(1.8, 3.2), 2.0)
            W.strand(lay(pts, S, yarn, .5), yarn, wool_, taper=lambda t: 1 if t < .9 else 1.3)
    W.fluff(1700)

    bow, sway = rnd.uniform(-.14, .18), rnd.uniform(-.10, .10)

    def warp(V):                                                         # no two lie quite the same way
        V = V.copy()
        V[:, 0] += bow * np.clip(V[:, 1], 0, None) ** 2 / 10
        V[:, 1] += sway * np.clip(V[:, 0] - 2, 0, None) ** 2 / 10
        return V
    T.put(W.mesh((-2.47, .36, 0), warp), k['wool'], rot=(0, 0, rnd.gauss(.0, .06)), scale=(size, size, size), parent=g)

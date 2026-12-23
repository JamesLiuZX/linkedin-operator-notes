# SPDX-License-Identifier: GPL-3.0-or-later
"""Black coffee in a white cup on a white saucer. Full, or tipped over with the coffee everywhere."""
import math

import bpy                                   # mathutils comes with it, so it goes first
import numpy as np
from mathutils import Matrix

from table import PI, SUN_TURN, lin, wobble

ONE, MANY = 'coffee', 'coffees'
CELL = 16.6                                  # centimetres from one saucer to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'full', 'bad': 'spilt'}
TABLE = 'chalk'
SAYS = 'An accident waiting on the desk.'
GOOD_FOR = ['mishaps at work', 'things that go wrong once in a while', 'mornings']

RS, FULL = 6.0, 4.5                          # radius of the saucer; how high the coffee stands in the cup
# Half the outline of the saucer and the cup, cut through: distance from the middle, height.
UNDER = [(.003, .22), (2.3, .22), (2.42, .02), (2.55, 0), (2.8, 0), (2.92, .05), (3.05, .27), (3.9, .52), (5.0, .90), (5.72, 1.18), (5.94, 1.31), (6.0, 1.41)]
TOP = [(5.95, 1.49), (5.8, 1.50), (5.2, 1.25), (4.3, .92), (3.5, .68), (2.95, .56), (2.7, .57), (2.5, .50), (2.3, .44), (.003, .44)]
WALL = [(.003, .12), (1.8, .12), (1.92, .02), (2.02, 0), (2.25, 0), (2.33, .06), (2.42, .32), (2.70, .62), (2.98, 1.4), (3.24, 2.4), (3.46, 3.6), (3.65, 4.7), (3.75, 5.16)]
LIP = [(3.745, 5.27), (3.67, 5.33), (3.57, 5.30), (3.52, 5.2)]
INNER = [(3.42, 4.6), (3.24, 3.6), (3.01, 2.4), (2.74, 1.5), (2.42, .92), (1.9, .62), (.003, .53)]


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


def rings(rows, cols, open=False):
    """Faces of a tube of points, with both ends closed. open: only the first, for a disc."""
    i, j = np.arange(rows - 1)[:, None] * cols, np.arange(cols)[None]
    k = (j + 1) % cols
    f = np.stack([i + j, i + k, i + cols + k, i + cols + j], -1).reshape(-1, 4).tolist()
    return f + [list(range(cols))[::-1], list(range((rows - 1) * cols, rows * cols))][:1 if open else 2]


def build(T, V, F, col=None, alpha=None, name='x'):
    """A mesh with colour, and how see-through it is, on its points."""
    me = T.mesh(np.asarray(V).reshape(-1, 3).tolist(), F, name)
    if col is not None:
        c = np.ones((len(me.vertices), 4), np.float32)
        c[:, :3] = np.asarray(col).reshape(-1, 3)
        if alpha is not None:
            c[:, 3] = np.asarray(alpha).ravel()
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    return me


def painted(T, name, rough, spec, coat=0, sss=0, wet=False, window=0):
    """Takes its colour from the points. wet: thin edges let the table through, and it shines.
    window: how brightly a soft window, high on the sunny side, is mirrored where the surface leans towards it."""
    m, nt, b = T._new(name)
    N, L = nt.nodes, nt.links
    m['look'] = 'Col'
    a = N.new('ShaderNodeAttribute')
    a.attribute_name = 'Col'
    L.new(a.outputs['Color'], b.inputs['Base Color'])
    if wet:
        L.new(a.outputs['Alpha'], b.inputs['Alpha'])
    for k, v in (('Roughness', rough), ('Specular IOR Level', spec), ('Coat Weight', coat), ('Coat Roughness', .03),
                 ('Subsurface Weight', sss), ('Subsurface Radius', (1, .8, .6)), ('Subsurface Scale', .15)):
        b.inputs[k].default_value = v
    if window:
        geo, q = N.new('ShaderNodeNewGeometry'), math.radians(180 - SUN_TURN)
        lit = None
        for d, lo, hi, soft in (((math.cos(q), math.sin(q), 0), .045, .30, .035), ((-math.sin(q), math.cos(q), 0), -.17, .17, .06)):
            dot = N.new('ShaderNodeVectorMath')
            dot.operation, dot.inputs[1].default_value = 'DOT_PRODUCT', d
            L.new(geo.outputs['Normal'], dot.inputs[0])
            for x, y in ((lo - soft, lo + soft), (hi + soft, hi - soft)):
                r = N.new('ShaderNodeMapRange')
                r.interpolation_type = 'SMOOTHSTEP'
                r.inputs[1].default_value, r.inputs[2].default_value = x, y
                L.new(dot.outputs['Value'], r.inputs[0])
                if lit:
                    k = N.new('ShaderNodeMath')
                    k.operation = 'MULTIPLY'
                    L.new(lit, k.inputs[0])
                    L.new(r.outputs[0], k.inputs[1])
                lit = k.outputs[0] if lit else r.outputs[0]
        k = N.new('ShaderNodeMath')
        k.operation, k.inputs[1].default_value = 'MULTIPLY', window
        L.new(lit, k.inputs[0])
        L.new(k.outputs[0], b.inputs['Emission Strength'])
        b.inputs['Emission Color'].default_value = (.93, .97, 1, 1)
    return m


def smooth_line(P, n=3):
    P = np.array([P[0]] + list(P) + [P[-1]], float)
    t = np.arange(n)[:, None] / n
    out = [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(P, P[1:], P[2:], P[3:])]
    return np.concatenate(out + [P[-1:]])


def turned(prof, nc):
    """Points of a shape turned on a wheel: rows along the outline, nc round it."""
    th = 2 * PI * np.arange(nc) / nc
    r, z = prof[:, :1], prof[:, 1:]
    return np.stack([r * np.cos(th), r * np.sin(th), np.broadcast_to(z, (len(prof), nc))], -1)


def polar(rows, nc):
    """Radius from 0 to 1, close together near the edge, and the angle."""
    q = 1 - (1 - np.linspace(.004, 1, rows)[:, None]) ** 1.9
    return q, 2 * PI * np.arange(nc)[None] / nc


# ---- cup, saucer, spoon ------------------------------------------------------------------------------
SAUCER = smooth_line(UNDER + TOP)
CUP = smooth_line(WALL + LIP + INNER)
IN = smooth_line(INNER)[::-1]
_top = smooth_line(TOP)[::-1]


def saucer_top(r):
    return np.where(r < RS, np.interp(r, _top[:, 0], _top[:, 1]), 0)


def handle():
    """A strap bent into an ear. Returns its points."""
    P = smooth_line([(3.44, 4.28), (4.20, 4.66), (5.10, 4.62), (5.78, 4.02), (5.84, 3.15), (5.30, 2.36), (4.35, 1.88), (2.96, 1.62)], 5)
    n, nc = len(P), 14
    d = np.gradient(P, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    t = np.linspace(-1, 1, n)
    wide, thick = .45 + .22 * abs(t) ** 5, .21 + .11 * abs(t) ** 6
    th = 2 * PI * np.arange(nc) / nc
    out = P[:, None] + np.stack([-d[:, 1], d[:, 0]], -1)[:, None] * (thick[:, None] * np.sin(th))[..., None]
    return np.stack([out[..., 0], wide[:, None] * np.cos(th), out[..., 1]], -1)


def spoon(T):
    L, nt, nw = 9.4, 64, 13
    t, u = np.linspace(0, 1, nt)[:, None], np.linspace(-1, 1, nw)[None]
    bowl = np.sqrt(np.clip(1 - ((t - .165) / .165) ** 2, 0, 1))
    half = np.maximum(.98 * bowl, .17 + .30 * step(t, .42, .95)) * np.sqrt(np.clip((1.0005 - t) / .03, 0, 1))
    half = np.where(t < .165, .98 * bowl + .004, half)
    z = .34 * step(t, .16, .40) - .42 * bowl ** 1.6 * (1 - u ** 2) + .22 * np.sin(PI * np.clip((t - .35) / .65, 0, 1)) - .10 * step(t, .85, 1)
    V = np.stack([np.broadcast_to(t * L, z.shape), u * half, z - z.min()], -1)
    return T.mesh(V.reshape(-1, 3).tolist(), [(j * nw + i, j * nw + i + 1, j * nw + nw + i + 1, j * nw + nw + i) for j in range(nt - 1) for i in range(nw - 1)], 'spoon')


def drop(T, r, rnd, k):
    """A bead of coffee."""
    q, th = polar(7, 18)
    f = wobble(rnd.randint(0, 9999), ((2, .10), (3, .06)))
    e = r * (1 + np.array([[f(a) for a in th[0]]]))
    V = np.stack([q * e * np.cos(th), q * e * np.sin(th), .30 * r ** .6 * np.sqrt(1 - q ** 2 * .999) + 0 * th], -1)
    F = rings(7, 18, True)
    c = np.broadcast_to(1 - q, V.shape[:2])
    return build(T, V, F, mix(C('#5E3215'), C('#1E0F07'), c * 2.2), .86 + .13 * step(c, 0, .4), 'drop')


# ---- coffee ------------------------------------------------------------------------------------------
def brew(T, seed, level):
    """The surface in a full cup: near black, with a thin brown ring where it meets the wall."""
    R = float(np.interp(level, IN[:, 1], IN[:, 0])) + .02
    q, th = polar(40, 120)
    x, y = q * R * np.cos(th), q * R * np.sin(th)
    p = np.stack([x, y, 0 * x], -1)
    rim = R * (1 - q) + .07 * rough(p * .9, seed) + .035 * noise(p * 6, seed + 1)
    col = mix(C('#150A05'), C('#2A150A'), .5 + .8 * rough(p * .55, seed + 2))
    col = mix(col, C('#4A2811'), .45 * step(rough(p * np.array([.7, 1.6, 1]) + .5 * noise(p * .5, seed + 4)[..., None], seed + 3), .45, 1.))
    col = mix(col, C('#6E3F1A'), step(rim, .46, .24))
    col = mix(col, C('#C08C52'), .9 * step(rim, .27, .10))
    z = level + .07 * step(q, .955, 1) - .10 * q ** 2 + 0 * x
    return build(T, np.stack([x, y, z], -1), rings(40, 120, True), col, name='coffee')


def puddle(T, seed, cx, cy, rx, ry, far, H=.20, lip=.42):
    """Coffee on the table: flat, with a rounded lip, thin and lighter at the edge. It never runs past far."""
    q, th = polar(38, 200)
    f = wobble(seed, ((2, .06), (3, .10), (4, .07), (5, .06), (7, .045), (11, .02)))
    e = (np.cos(th) ** 2 / rx ** 2 + np.sin(th) ** 2 / ry ** 2) ** -.5 * (1 + np.array([[f(a) for a in th[0]]]))
    ex, ey = cx + e * np.cos(th), cy + e * np.sin(th)
    r = np.hypot(ex, ey)
    k = np.where(r > far - 1.2, far - 1.2 + 1.2 * np.tanh((r - far + 1.2) / 1.2), r) / r
    ex, ey = ex * k, ey * k
    x, y = cx + (ex - cx) * q, cy + (ey - cy) * q
    d = (1 - q) * np.hypot(ex - cx, ey - cy)
    p = np.stack([x, y, 0 * x], -1)
    z = .006 + H * np.sqrt(1 - (1 - np.clip(d / lip, 0, 1)) ** 2) + .075 * noise(p * .30, seed + 5) * step(d, 0, 1.2)
    deep = step(d, 0, .85)
    col = mix(C('#7C4722'), C('#26130A'), deep ** .7)
    col = mix(col, C('#50290F'), .50 * step(rough(p * np.array([.4, .9, 1]) + .5 * noise(p * .3, seed)[..., None], seed + 1), .30, .9))
    return build(T, np.stack([x, y, z], -1), rings(38, 200, True), col, .74 + .24 * step(d, .05, .7), 'puddle')


def in_saucer(T, seed, rnd):
    """What the saucer caught, and where it ran over the edge."""
    q, th = polar(34, 180)
    f = wobble(seed, ((2, .22), (3, .16), (5, .12), (9, .06)))
    e = 4.55 + np.array([[f(a) for a in th[0]]])
    for c in (rnd.uniform(.75, 1.5), -rnd.uniform(.75, 1.5)):          # only on the side where the table is wet
        w = rnd.uniform(.16, .34)
        e = np.maximum(e, 4.4 + 1.72 * np.exp(-(((th - c + PI) % (2 * PI) - PI) / w) ** 2))
    x, y, r = q * e * np.cos(th), q * e * np.sin(th), q * e
    d = e - r
    p = np.stack([x, y, 0 * x], -1)
    z = np.maximum(1.0 + .055 * noise(p * .34, seed + 5), saucer_top(np.minimum(r, RS - .06)) + .05 * np.sqrt(np.clip(d / .2, 0, 1)) + .012)
    col = mix(C('#7C4722'), C('#26130A'), step(d, 0, .7) ** .8)
    col = mix(col, C('#50290F'), .45 * step(rough(p * .6, seed + 1), .3, .9))
    return build(T, np.stack([x, y, z], -1), rings(34, 180, True), col, .80 + .19 * step(d, .02, .5), 'caught')


def tipped(cx, cy, turn, way, ground):
    """Let a cup on its side settle: the lean and the roll at which it lies lowest without going through anything.
    Returns its turn matrix (columns: handle, side, mouth) and its place."""
    V = turned(smooth_line(WALL + LIP, 2), 60).reshape(-1, 3)
    E = handle().reshape(-1, 3)
    d, side = np.array([math.cos(turn), math.sin(turn), 0]), np.array([-math.sin(turn), math.cos(turn), 0])

    def lay(lean, roll, pts):
        u = d * math.cos(lean) + np.array([0, 0, math.sin(lean)])
        top = np.array([0, 0, math.cos(lean)]) - d * math.sin(lean)
        a = way * side * math.cos(roll) + top * math.sin(roll)
        M = np.stack([a, np.cross(u, a), u], 1)
        P = pts @ M.T - np.array([0, 0, 2.7]) @ M.T
        lift = float((ground(P[:, 0] + cx, P[:, 1] + cy) - P[:, 2]).max())
        return lift - .5 * math.sin(lean), M, np.array([cx, cy, lift]) - M @ np.array([0, 0, 2.7])
    lean = min(np.radians(np.arange(8, 44, 1.)), key=lambda q: lay(q, 0, V)[0])
    base = lay(lean, 0, V)[0]
    A = np.concatenate([V, E])
    roll = 0
    for q in np.radians(np.arange(0, -75, -2)):                       # the cup rolls until its ear stops it
        if lay(lean, q, A)[0] > base + .03:
            break
        roll = q
    _, M, at = lay(lean, roll, A)
    return M, at


def left_over(T, M, at):
    """The coffee that is still in the tipped cup: a level surface, cut off by the wall."""
    ring = np.array([(3.50 * math.cos(a), 3.50 * math.sin(a), 5.24) for a in np.linspace(0, 2 * PI, 90)]) @ M.T + at
    h = float(ring[:, 2].min()) + .02
    inside = lambda P: (lambda q: (np.hypot(q[..., 0], q[..., 1]) < np.interp(q[..., 2], IN[:, 1], IN[:, 0])) & (q[..., 2] > .56) & (q[..., 2] < 5.22))((P - at) @ M)
    g = np.stack(np.meshgrid(np.linspace(-9, 9, 181), np.linspace(-9, 9, 181)), -1)
    P = np.concatenate([g + at[:2], np.full(g.shape[:2] + (1,), h)], -1)
    ok = inside(P)
    if ok.sum() < 30:
        return None
    c = P[ok].mean(0)
    th = np.linspace(0, 2 * PI, 72, endpoint=False)
    far = np.linspace(0, 7, 351)
    ray = c + far[:, None, None] * np.stack([np.cos(th), np.sin(th), 0 * th], -1)
    e = far[np.argmin(inside(ray), 0) - 1] + .02
    q, _ = polar(12, 72)
    V = c + (q * e)[..., None] * np.stack([np.cos(th), np.sin(th), 0 * th], -1)
    d = (1 - q) * e
    col = mix(C('#8A5628'), C('#1C0E07'), step(d, .02, .34))
    return build(T, V, rings(12, 72, True), col, name='left')


def stained(T, seed, down):
    """The cup after the coffee has run out of it. down: which side of it lies lowest, as an angle."""
    V = turned(CUP, 96)
    n0 = 3 * (len(WALL) + 2)                                          # rows before this are the outside
    z, th = V[..., 2], 2 * PI * np.arange(96) / 96
    off = abs((th - down + PI) % (2 * PI) - PI)
    row = np.arange(len(CUP))[:, None]
    n1, n2 = rough(V * 1.1, seed), rough(V * np.array([2.2, 2.2, .5]), seed + 3)
    col = np.broadcast_to(C('#F2EDE1'), V.shape)
    film = (row >= n0) * step(z + .25 * n1, FULL + .12, FULL - .10)
    col = mix(col, C('#C49A6C'), film * np.clip(.42 + .45 * n1 + .35 * np.cos(off), 0, .92))
    col = mix(col, C('#7A4A24'), (row >= n0) * step(abs(z + .12 * n1 - FULL), .13, .03) * .8)
    run = step(off + .5 * n2, .85, .45)
    col = mix(col, C('#6A3C1B'), run * ((row >= n0) * .85 + (row < n0) * step(z + 1.5 * n2, 3.3, 4.6) * .85))
    return build(T, V, rings(len(CUP), 96), col, name='cup')


def setup(T):
    glaze = T.mat('#F1ECE0', rough=.40, spec=.35, var=.03, hue=.006, mottle=.02, mscale=.6)
    ear = handle()
    return dict(glaze=glaze, dirty=painted(T, 'dirty', .38, .35), brew=painted(T, 'brew', .20, .35, window=.05), wet=painted(T, 'wet', .06, .5, coat=1, wet=True, window=.26),
                steel=T.mat('#CBC6BA', rough=.36, spec=.5, var=.04, metal=.72),
                saucer=build(T, turned(SAUCER, 112), rings(len(SAUCER), 112), name='saucer'),
                cup=build(T, turned(CUP, 96), rings(len(CUP), 96), name='cup'),
                ear=build(T, ear, rings(*ear.shape[:2]), name='ear'), spoon=spoon(T))


def lay_spoon(T, k, g, x, y, turn, z, tilt=0):
    T.thick(T.put(k['spoon'], k['steel'], (x, y, z), (0, tilt, turn), parent=g), .09, 1)


def make(T, k, state, i, rnd, g):
    """Build one coffee inside the group g, centred on it, standing on the table."""
    turn = rnd.uniform(0, 2 * PI)
    if state == 'good':
        s = rnd.uniform(.985, 1.02)
        T.put(k['saucer'], k['glaze'], rot=(0, 0, turn), scale=s, parent=g)
        c = T.group((rnd.uniform(-.14, .14), rnd.uniform(-.14, .14), .45), (0, 0, turn), rnd.uniform(.985, 1.02), g)
        T.put(k['cup'], k['glaze'], parent=c)
        T.put(k['ear'], k['glaze'], parent=c)
        T.put(brew(T, i, FULL + rnd.uniform(-.35, .15)), k['brew'], rot=(0, 0, rnd.uniform(0, 6)), parent=c)
        if i % 3 == 1:                       # a spoon beside the cup, clear of the handle
            a = turn + rnd.choice((-1, 1)) * rnd.uniform(1.5, 2.4)
            d = np.array([math.cos(a), math.sin(a)]) * 4.88
            w = a + PI / 2 * rnd.choice((-1, 1))
            lay_spoon(T, k, g, d[0] - 3.6 * math.cos(w), d[1] - 3.6 * math.sin(w), w, 1.30, -.02)
        for _ in range((0, 0, 2, 0, 0, 1, 0, 0, 3, 0)[i]):             # nobody pours perfectly
            a, r = turn + rnd.uniform(1.2, 5), rnd.uniform(4.3, 5.4)
            T.put(drop(T, rnd.uniform(.12, .24), rnd, k), k['wet'], (r * math.cos(a), r * math.sin(a), float(saucer_top(r)) - .01), parent=g)
        return
    g = T.group((0, 0, 0), (0, 0, turn), 1, g)
    flip = rnd.choice((-1, 1))
    sx, sy = -1.25, -flip * rnd.uniform(0, .7)
    T.put(k['saucer'], k['glaze'], (sx, sy, 0), rot=(0, 0, rnd.uniform(0, 6)), parent=g)
    T.put(puddle(T, 10 + i, 1.7, 0, 6.2, 7.4, 8.35), k['wet'], parent=g)
    T.put(in_saucer(T, 30 + i, rnd), k['wet'], (sx, sy, 0), parent=g)
    far, a = rnd.uniform(3.0, 3.9), flip * rnd.uniform(-.1, .35)       # foot in the saucer, belly on its rim, mouth over the table
    M, at = tipped(sx + far * math.cos(a), sy + far * math.sin(a), a + flip * rnd.uniform(-.55, .45), rnd.choice((-1, 1)), lambda x, y: saucer_top(np.hypot(x - sx, y - sy)))
    c = T.group(tuple(at), Matrix(M.tolist()).to_euler(), 1, g)
    down = math.atan2(M[2, 1], M[2, 0]) + PI
    T.put(stained(T, i, down), k['dirty'], parent=c)
    T.put(k['ear'], k['glaze'], parent=c)
    left = left_over(T, M, at)
    if left:
        T.put(left, k['brew'], parent=g)
    for _ in range(rnd.randint(5, 9)):
        a, r = rnd.choice((-1, 1)) * rnd.uniform(.6, 2.3), rnd.uniform(6.9, 8.0)
        T.put(drop(T, rnd.uniform(.10, .36), rnd, k), k['wet'], (r * math.cos(a), r * math.sin(a), 0), parent=g)
    for _ in range(rnd.randint(2, 5)):
        a, r = rnd.uniform(1.6, 4.7), rnd.uniform(5.0, 5.7)
        T.put(drop(T, rnd.uniform(.08, .2), rnd, k), k['wet'], (sx + r * math.cos(a), sy + r * math.sin(a), float(saucer_top(r)) - .01), parent=g)
    if i % 3 == 0:
        a = PI + rnd.uniform(-.45, .45)
        w = a + PI / 2 * rnd.choice((-1, 1)) + rnd.uniform(-.12, .12)
        lay_spoon(T, k, g, sx + 4.88 * math.cos(a) - 3.6 * math.cos(w), sy + 4.88 * math.sin(a) - 3.6 * math.sin(w), w, 1.30, -.02)

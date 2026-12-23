# SPDX-License-Identifier: GPL-3.0-or-later
"""Door keys. Whole, or rusted through and snapped, with the two halves pushed apart."""
import math
import random

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from table import PI, lin, wobble

ONE, MANY = 'key', 'keys'
CELL = 5.5                                   # a key lies across the corners of its place, so it can fill it
CLOSER = .91                                 # else three quarters of the picture is bare table
STATES = {'good': 12, 'bad': 9}
WORDS = {'good': 'whole', 'bad': 'snapped'}
TABLE = 'moss'
SAYS = 'It worked yesterday. Now half of it is in the lock.'
GOOD_FOR = ['a count of stolen or lost keys', 'access and logins', 'locked out']

BRASS, STEEL, BRONZE = 'brass', 'steel', 'bronze'
METAL = {BRASS: ('#E6C478', '#876632', '#FFF0C4', '#FFE39A'),        # face, grime, worn edge, fresh break
         STEEL: ('#CFCFCA', '#70706B', '#F8F7F2', '#F4F4F0'),
         BRONZE: ('#A66F45', '#50331F', '#EDBB86', '#FFCB94')}


# ---- a flat thing with a shaped top ----------------------------------------
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def away(P, A, B):
    """Distance from each point to the nearest of the lines A to B."""
    out = []
    for q in np.array_split(P, max(1, len(P) // 1500 + 1)):
        ab, ap = B - A, q[:, None] - A
        t = np.clip((ap * ab).sum(-1) / np.maximum((ab * ab).sum(-1), 1e-12), 0, 1)
        out.append(np.sqrt(((ap - ab * t[..., None]) ** 2).sum(-1)).min(1))
    return np.concatenate(out)


def walk(loop, gap, closed=True):
    """The same path with points no further apart than gap."""
    out, n = [], len(loop)
    for i in range(n if closed else n - 1):
        a, b = np.array(loop[i][:2], float), np.array(loop[(i + 1) % n][:2], float)
        k = max(1, math.ceil(np.linalg.norm(b - a) / gap))
        out += [tuple(a + (b - a) * j / k) for j in range(k)]
    return out if closed else out + [tuple(loop[-1][:2])]


def relief(T, outer, holes, top, rows, fine=.13, lines=(), marks=None, name='relief'):
    """Cut a flat shape out of metal and press its top. outer runs anticlockwise, holes clockwise.
    top(x, y, d) is the height at each point, d its distance to the nearest edge. marks(x, y, d) gives
    the numbers the surface reads: wear, dirt, rust, raw."""
    loops = [walk(q, .075) for q in (outer, *holes)]
    pts, edges = [], []
    for q in loops:
        k = len(pts)
        edges += [(k + i, k + (i + 1) % len(q)) for i in range(len(q))]
        pts += q
    A = np.array([p for q in loops for p in q])
    B = np.array([p for q in loops for p in q[1:] + q[:1]])

    def inside(P):
        hit = np.zeros(len(P), bool)
        for a, b in zip(A, B):
            if a[1] != b[1]:
                hit ^= ((a[1] > P[:, 1]) != (b[1] > P[:, 1])) & (P[:, 0] < (b[0] - a[0]) * (P[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
        return hit
    extra = []
    for q in loops:                          # rows of points that follow the edge, so it can be rounded
        Q = np.array(q)
        t = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
        nrm = np.stack([-t[:, 1], t[:, 0]], 1) / np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
        for r in rows:
            C = Q + nrm * r
            extra.append(C[inside(C) & (away(C, A, B) > r * .94)])
    for q in lines:
        q = walk(q, .09, False)
        k = len(pts)
        edges += [(k + i, k + i + 1) for i in range(len(q) - 1)]
        pts += q
    lo, hi = A.min(0), A.max(0)
    gx, gy = np.meshgrid(np.arange(lo[0], hi[0], fine), np.arange(lo[1], hi[1], fine * .87))
    gx = gx + (np.arange(len(gx)) % 2)[:, None] * fine / 2
    C = np.stack([gx.ravel(), gy.ravel()], 1)
    extra.append(C[inside(C) & (away(C, A, B) > rows[-1] + .4 * fine)])
    pts = [Vector(p) for p in pts] + [Vector(p) for p in np.concatenate(extra)]
    v, _, f = delaunay_2d_cdt(pts, edges, [], 0, 1e-5, False)[:3]
    v, f = np.array([tuple(p) for p in v]), np.array(f)
    f = f[inside(v[f].mean(1))]
    use, f = np.unique(f, return_inverse=True)
    f, v = f.reshape(-1, 3), v[use]
    d = away(v, A, B)
    x, y = v.T
    z = top(x, y, d)
    E = {(int(a), int(b)) for t in f for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
    rim = [e for e in E if e[::-1] not in E]
    down = {a: len(v) + i for i, a in enumerate(sorted({a for e in rim for a in e}))}
    V = np.concatenate([np.stack([x, y, z], 1), [(x[a], y[a], 0) for a in down]])
    me = T.mesh(V, [tuple(map(int, t)) for t in f] + [(b, a, down[a], down[b]) for a, b in rim], name)
    me.set_sharp_from_angle(angle=math.radians(48))
    for key, val in (marks(x, y, d) if marks else {}).items():
        at = me.attributes.new(key, 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.concatenate([val, [val[a] for a in down]]).astype(np.float32))
    return me


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """Short names for shader nodes."""
    def __init__(s, T, name):
        s.m, s.nt, s.b = T._new(name)
        s.N, s.L = s.nt.nodes, s.nt.links
        s.at = s.add('TexCoord').outputs['Object']
        far = s.add('VectorMath', operation='SCALE')
        far.inputs[0].default_value = (31, 17, 53)
        s.L.new(s.add('ObjectInfo').outputs['Random'], far.inputs['Scale'])
        mv = s.add('VectorMath', operation='ADD')          # no two things share the same blotches
        s.L.new(s.at, mv.inputs[0])
        s.L.new(far.outputs[0], mv.inputs[1])
        s.own = mv.outputs[0]

    def add(s, kind, **k):
        n = s.N.new('ShaderNode' + kind)
        for a, b in k.items():
            setattr(n, a, b)
        return n

    def plug(s, sock, v):
        if hasattr(v, 'is_output'):
            s.L.new(v, sock)
        else:
            sock.default_value = v

    def noise(s, scale, detail=4, rough=.55, stretch=None, turn=0):
        n = s.add('TexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        v = s.own
        if stretch:
            mp = s.add('Mapping')
            mp.inputs['Rotation'].default_value, mp.inputs['Scale'].default_value = (0, 0, turn), stretch
            s.L.new(v, mp.inputs[0])
            v = mp.outputs[0]
        s.L.new(v, n.inputs['Vector'])
        return n.outputs[0]

    def ramp(s, x, a, b, lo=0, hi=1):
        n = s.add('MapRange', interpolation_type='SMOOTHSTEP')
        for i, v in enumerate((x, a, b, lo, hi)):
            s.plug(n.inputs[i], v)
        return n.outputs[0]

    def do(s, op, a, b, c=0):
        n = s.add('Math', operation=op)
        for i, v in enumerate((a, b, c)):
            s.plug(n.inputs[i], v)
        return n.outputs[0]

    def mix(s, f, a, b):
        n = s.add('Mix', data_type='RGBA')
        for i, v in ((0, f), (6, a), (7, b)):
            s.plug(n.inputs[i], lin(v) if isinstance(v, str) else v)
        return n.outputs[2]

    def mark(s, name):
        return s.add('Attribute', attribute_name=name).outputs[2]

    def bump(s, height):
        """height is in centimetres."""
        n = s.add('Bump')
        n.inputs['Strength'].default_value, n.inputs['Distance'].default_value = 1, 1
        s.L.new(height, n.inputs['Height'])
        s.L.new(n.outputs[0], s.b.inputs['Normal'])


def metal(T, name, rusty=False):
    """Handled metal: dull face, dark in the hollows, bright where pockets and locks have rubbed it."""
    face, grime, worn, raw = METAL[name]
    s = Skin(T, f'{name} {face}')
    blot = s.noise(1.3, 5)
    dark = s.do('MAXIMUM', s.do('MULTIPLY', s.mark('dirt'), .85), s.ramp(blot, .42, .72, 0, .55))
    c = s.mix(dark, face, grime)
    rub = s.do('MULTIPLY', s.mark('wear'), s.ramp(s.noise(3.5), .30, .55))
    lines = 0
    for wide, turn, few in ((40, .1, .585), (54, -.75, .60), (48, 1.2, .61), (60, .5, .61)):      # scratches, crossing
        lines = s.do('MAXIMUM', lines, s.ramp(s.noise(1, 1, stretch=(1.7, wide, 1), turn=turn), few, few + .05))
    c = s.mix(s.do('MAXIMUM', rub, s.do('MULTIPLY', lines, .34)), c, worn)
    rough, met = s.ramp(blot, .3, .7, .40, .58), .84
    h = s.do('MULTIPLY', s.noise(.9, 2), .085)
    h = s.do('ADD', h, s.do('MULTIPLY', s.noise(26, 3), .0010))
    if rusty:
        eat = s.ramp(s.do('ADD', s.mark('rust'), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(2.6, 8, .68), .5), 1.5)), .42, .56)
        r = s.mix(s.ramp(s.noise(5, 6, .7), .36, .62), '#361B0F', '#87441F')
        r = s.mix(s.ramp(s.noise(13, 4), .55, .72, 0, .7), r, '#BD7A42')
        c = s.mix(eat, c, r)
        rough = s.do('MAXIMUM', rough, s.do('MULTIPLY', eat, .95))
        met = s.do('MULTIPLY', s.do('SUBTRACT', 1, eat), met)
        h = s.do('ADD', h, s.do('MULTIPLY', eat, s.do('MULTIPLY', s.noise(9, 5, .7), .05)))
    new = s.mark('raw')
    c = s.mix(new, c, s.mix(s.ramp(s.noise(11, 3), .40, .62, 0, .9), raw, face))
    h = s.do('ADD', h, s.do('MULTIPLY', new, s.do('MULTIPLY', s.noise(18, 3), .009)))
    s.plug(s.b.inputs['Base Color'], c)
    s.plug(s.b.inputs['Metallic'], s.do('MAXIMUM', met, s.do('MULTIPLY', new, .9)))
    s.plug(s.b.inputs['Roughness'], s.do('SUBTRACT', s.do('MINIMUM', rough, s.do('SUBTRACT', 1.45, new)), s.do('MULTIPLY', new, .08)))
    s.bump(h)
    return s.m


def dust(T):
    """Rust that has fallen off: a stain in the middle, loose grains at the edge."""
    s = Skin(T, 'dust #7A4526')
    s.plug(s.b.inputs['Base Color'], s.mix(s.ramp(s.noise(6, 5), .35, .65), '#4A2917', '#875130'))
    s.b.inputs['Roughness'].default_value = .95
    s.b.inputs['Specular IOR Level'].default_value = .05
    q = s.do('ADD', s.mark('near'), s.do('MULTIPLY', s.do('SUBTRACT', s.noise(2.2, 6, .6), .5), 1.1))
    q = s.do('ADD', q, s.do('MULTIPLY', s.do('SUBTRACT', s.noise(24, 3, .7), .5), 1.3))
    s.plug(s.b.inputs['Alpha'], s.ramp(q, .40, .80, 0, .92))
    return s.m


# ---- one key ------------------------------------------------------------------
def bow(kind, rnd):
    """The part you hold, as a distance from its middle in each direction."""
    a, b = rnd.uniform(1.30, 1.38), rnd.uniform(1.34, 1.42)
    if kind == 'round':
        return lambda t: a * b / math.hypot(b * math.cos(t), a * math.sin(t))
    if kind == 'square':
        p, a, b = rnd.uniform(5, 7), a * .95, b * .93
        return lambda t: (abs(math.cos(t) / a) ** p + abs(math.sin(t) / b) ** p) ** (-1 / p)
    leaves = [(-.63, 0, .73), (.16, .69, .70), (.16, -.69, .70), (.1, 0, .66)]

    def clover(t):
        r = 2.4
        for _ in range(40):                  # walk in from outside until the leaf is touched
            q = [math.hypot(r * math.cos(t) - x, r * math.sin(t) - y) - w for x, y, w in leaves]
            r -= -.045 * math.log(sum(math.exp(-v / .045) for v in q))
        return r
    return clover


class Key:
    def __init__(s, seed, kind):
        r = s.r = random.Random(f'key {seed}')
        s.kind, f = kind, bow(kind, r)
        s.neck, s.half = r.uniform(.62, .70), r.uniform(.47, .51)
        n = 220
        ring = [(f(2 * PI * i / n) * math.cos(2 * PI * i / n), f(2 * PI * i / n) * math.sin(2 * PI * i / n)) for i in range(n)]
        s.ring = [p for p in ring if p[0] < 0 or abs(p[1]) > s.neck]
        j = max(p[0] for p in s.ring if abs(abs(p[1]) - s.neck) < .06)
        s.xs = max(1.45, j + r.uniform(.26, .42))                      # the shoulder that stops it in the lock
        s.xt = s.xs + r.uniform(2.98, 3.18)                             # the tip
        s.both = r.random() < .18
        s.rim, s.field = r.uniform(.13, .20), r.choice((0, .03, .035, .04)) if seed % 5 != 3 else 0
        k = r.choice((5, 5, 6))
        gap = (s.xt - s.xs - .98) / (k - 1)
        deep = [r.choice((.12, .20, .28, .36, .43)) for _ in range(k)]
        deep[r.randrange(1, 3)] = .43
        s.cuts = [(s.xs + .42 + gap * i, s.half - q) for i, q in enumerate(deep)]
        s.back = [(s.xs + .5 + gap * i, r.choice((.06, .12, .18))) for i in range(k)]
        s.grooves = [(-.06 - r.uniform(0, .05), r.uniform(.12, .16), .085), (-.32, r.uniform(.06, .08), .05)][:r.choice((1, 2, 2))]
        hx = {'round': -.82, 'square': -.78, 'clover': -.72}[kind]
        w, l = r.uniform(.25, .31), r.choice((0, 0, .22, .3)) if kind != 'clover' else 0
        s.holes = [[(hx + w * math.cos(-t), l * (1 if math.sin(-t) > 0 else -1) + w * math.sin(-t)) for t in (2 * PI * i / 36 for i in range(36))]]
        if kind == 'clover' and seed % 2:
            s.holes += [[(.16 + .2 * math.cos(-t), m * .74 + .2 * math.sin(-t)) for t in (2 * PI * i / 28 for i in range(28))] for m in (1, -1)]

    def upper(s, x):
        return min(s.half, min(c + max(0, abs(x - q) - .075) * 1.05 for q, c in s.cuts))

    def lower(s, x):
        return -s.half + (max(0, max(c - max(0, abs(x - q) - .07) * 1.05 for q, c in s.back)) if s.both else 0)

    def path(s):
        """Three parts of the outline: the bow, the underside to the tip, and the cut side coming back."""
        xs, h, n = s.xs, s.half, s.neck
        under = [(xs - .08, -n), (xs, -n + .08), (xs + .02, -h - .05), (xs + .08, -h)]
        x = xs + .2
        while x < s.xt - .30:
            under.append((x, s.lower(x)))
            x += .045
        tip = [(s.xt - .22, -h), (s.xt - .04, -.20), (s.xt, -.12), (s.xt, -.03), (s.xt - .05, .05), (s.xt - .36, s.upper(s.xt - .36))]
        over = []
        x = s.xt - .42
        while x > xs + .06:
            over.append((x, s.upper(x)))
            x -= .04
        over += [(xs - .06, h), (xs - .12, h + .05), (xs - .13, n - .08), (xs - .2, n)]
        return s.ring, under + tip, over

    def top(s, x, y, d):
        h = .30 - .07 * step(s.xs - .55, s.xs - .15, x)
        b = .06
        z = h - b + np.sqrt(np.maximum(b * b - (b - np.minimum(d, b)) ** 2, 0))
        return z - s.hollow(x, y, d)

    def hollow(s, x, y, d):
        """How far the face is pressed in: a field on the bow, and the grooves that guide it into the lock."""
        q = s.field * step(s.rim, s.rim + .035, d) * (1 - step(s.xs - .75, s.xs - .70, x))
        for i, (g, w, deep) in enumerate(s.grooves):
            q = q + deep * step(s.xs - .62 + .25 * i, s.xs - .30 + .25 * i, x) * (1 - step(w / 2, w / 2 + .035, abs(y - g)))
        return q

    def lines(s, a=None, b=None):
        across = [] if a else [[(s.xs - q, -3), (s.xs - q, 3)] for q in (.75, .70, .55, .45, .35, .25, .15)]
        a, b = a or s.xs - .6, b or s.xt
        return across + [[(a, g + m * (w / 2 + o)), (b, g + m * (w / 2 + o))]
                         for g, w, _ in s.grooves for m in (-1, 1) for o in (0, .035)]

    def rows(s):
        return .012, .032, .06, .10, s.rim, s.rim + .018, s.rim + .035, s.rim + .1

    def marks(s, x, y, d):
        return dict(wear=1 - step(.015, .10, d), dirt=np.clip(s.hollow(x, y, d) / .06, 0, 1) * .6)


def whole(T, k):
    ring, under, over = k.path()
    return relief(T, ring + under + over, k.holes, k.top, k.rows(), lines=k.lines(), marks=k.marks, name='key'), ring + under + over


def snapped(T, k):
    """Both halves of a key that broke at its deepest cut. The metal there is new, torn and slopes away."""
    r = k.r
    at = min(k.cuts[:2 if r.random() < .6 else 3], key=lambda c: c[1])[0] + r.uniform(-.05, .05)
    lo, hi = k.lower(at), k.upper(at)
    n, slant = 9, r.uniform(-.22, .22)
    jag = [(at + slant * (i / (n - 1) - .5) + (r.uniform(-.10, .10) if 0 < i < n - 1 else 0), lo + (hi - lo) * i / (n - 1)) for i in range(n)]
    ring, under, over = k.path()
    parts = []
    for side in (-1, 1):
        if side < 0:
            loop = ring + [p for p in under if p[0] < jag[0][0] - .04] + jag + [p for p in over if p[0] < jag[-1][0] - .04]
        else:
            loop = jag[::-1] + [p for p in under if p[0] > jag[0][0] + .04] + [p for p in over if p[0] > jag[-1][0] + .04]
        J, rag = np.array(jag), random.Random(r.random())
        wide = rag.uniform(.24, .34)

        def torn(x, y):
            """How far each point is from the break, and how wide the torn metal is there."""
            return away(np.stack([x, y], 1), J[:-1], J[1:]), wide * (1 + .30 * np.sin(y * 11 + side) + .12 * np.sin(y * 29))

        def edge(x, y):
            return np.maximum(0, [min(k.upper(u) - v, v - k.lower(u), .3) for u, v in zip(x, y)])

        def top(x, y, d):
            q, w = torn(x, y)
            old = k.top(x, y, np.where(q < .3, np.maximum(d, edge(x, y)), d))              # the break itself is not rounded
            chip = np.array([rag.uniform(-.008, .008) for _ in x])
            shelf = .07 + .13 * np.clip(q / w, 0, 1) ** 1.5 + .02 * np.sin(y * 23 + x * 9) + chip
            return np.maximum(.012, np.where(q < w, np.minimum(shelf, old), old))

        def marks(x, y, d):
            q, w = torn(x, y)
            m = k.marks(x, y, d)
            gone = np.hypot(x - at, y * .6)
            m['rust'] = np.clip(1.06 - gone / (3.4 if side < 0 else 4.6), .26, 1)
            m['raw'] = (q < w * .98).astype(float)
            m['wear'] = m['wear'] * (q > .3)
            return m
        me = relief(T, loop, k.holes if side < 0 else [], top, k.rows()[:4] + (.14, .19, .24, .29, .34), fine=.12,
                    lines=k.lines(b=at - .33) if side < 0 else k.lines(a=at + .33), marks=marks, name='half')
        # The break is where it was forced: the last centimetre curls up off the table.
        long, curl = rag.uniform(.8, 1.1), rag.uniform(.30, .62)
        for v in me.vertices:
            u, h = (v.co.x - at) * side, v.co.z
            if u < long and (side > 0 or v.co.x > k.xs - .1):
                a = curl * (1 - max(0, u) / long)
                v.co.x = at + side * (long - long / curl * math.sin(a) + h * math.sin(a))
                v.co.z = long / curl * (1 - math.cos(a)) + h * math.cos(a)
        me.update()
        parts.append((me, np.array(loop)))
    return parts, at


def turned(P, a):
    c, s = math.cos(a), math.sin(a)
    return P @ np.array([[c, s], [-s, c]])


def setup(T):
    kinds = ['round', 'square', 'clover']
    good = [Key(i, kinds[i % 3]) for i in range(12)]
    bad = [Key(40 + i, kinds[(i + 1) % 3]) for i in range(9)]
    r = random.Random(3)
    flakes = []
    for i in range(10):
        n = r.choice((4, 5, 5, 6))
        V = [(r.uniform(.6, 1.1) * math.cos(2 * PI * j / n), r.uniform(.5, 1.0) * math.sin(2 * PI * j / n), r.uniform(-.12, .12)) for j in range(n)]
        F = [tuple(range(n)), tuple(range(n, 2 * n))] + [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)]
        flakes.append(T.mesh(V + [(x * .9, y * .9, z + .4) for x, y, z in V], F, 'flake', smooth=False))
    return dict(metal={m: metal(T, m) for m in METAL}, rusty={m: metal(T, m, True) for m in METAL}, dust=dust(T),
                good=good, bad=bad, flakes=flakes, dash=T.box(.055, .15, .022, .008),
                rust=[T.mat(c, rough=.95, spec=.05, var=.12, hue=.012, mottle=.2, mscale=6) for c in ('#6E3418', '#9C5426', '#3E2013')],
                chip={m: T.mat(METAL[m][3], rough=.4, spec=.5, metal=.6, var=.05) for m in METAL})


def stain(T, at, r, seed):
    """Where the rust lay: a ragged patch that never leaves the key's own place."""
    f, v, n, room = wobble(seed, ((2, .16), (3, .12), (5, .08))), 64, 14, CELL / 2 - .06
    V, near = [(at[0], at[1], .006)], [1.19]
    for j in range(1, n + 1):
        for i in range(v):
            t = 2 * PI * i / v
            c, s = math.cos(t), math.sin(t)
            far = min(r * (1 + f(t)), (room - at[0] * math.copysign(1, c)) / max(abs(c), 1e-6), (room - at[1] * math.copysign(1, s)) / max(abs(s), 1e-6))
            V.append((at[0] + far * c * j / n, at[1] + far * s * j / n, .006))
            near.append(1.19 * (1 - (j / n) ** 1.8))
    F = [(0, 1 + i, 1 + (i + 1) % v) for i in range(v)]
    F += [(1 + j * v + i, 1 + (j + 1) * v + i, 1 + (j + 1) * v + (i + 1) % v, 1 + j * v + (i + 1) % v) for j in range(n - 1) for i in range(v)]
    me = T.mesh(V, F, 'stain')
    me.attributes.new('near', 'FLOAT', 'POINT').data.foreach_set('value', near)
    return me


def stamp(T, k, key, mat, g, rnd):
    """A few pressed marks where a maker would put a number."""
    n = rnd.randint(3, 6)
    for i in range(n):
        if rnd.random() < .85:
            T.put(k['dash'], mat, (.42 + rnd.uniform(-.01, .01), (i - (n - 1) / 2) * .19, .298 - key.field),
                  (0, 0, rnd.choice((0, 0, .5, PI / 2))), (1, rnd.uniform(.6, 1), 1), g)


def make(T, k, state, i, rnd, g):
    """Build one key inside the group g, centred on it, lying on the table."""
    turn = PI / 4 + PI / 2 * ((i * 3 + i // 4) % 4) + rnd.uniform(-.11, .11)
    if state == 'good':
        key = k['good'][i % 12]
        name = (BRASS, STEEL, BRASS, STEEL, BRONZE, BRASS, STEEL, BRASS, STEEL, BRONZE, BRASS, BRONZE)[i % 12]
        flip = (1, -1, -1, 1, 1, -1, 1, 1, -1, -1, 1, -1)[i % 12]          # half of them lie the other way up
        me, loop = whole(T, key)
        P = turned(np.array(loop) * (1, flip), turn)
        c = (P.min(0) + P.max(0)) / 2
        e = T.group((-c[0], -c[1], 0), (0, 0, turn), 1, g)
        e.scale = (1, flip, 1)
        T.put(me, k['metal'][name], parent=e)
        if key.kind != 'clover':
            stamp(T, k, key, k['metal'][name], e, rnd)
        return
    key = k['bad'][i % 9]
    name = (STEEL, BRASS, STEEL, BRASS, STEEL, BRONZE, STEEL, BRASS, STEEL)[i % 9]
    ((bow_end, A), (tip_end, B)), at = snapped(T, key)
    mid = B.mean(0)
    best = None
    for _ in range(900):                     # push the halves apart, but keep both inside their place
        lean, gap, slip = rnd.choice((-1, 1)) * rnd.uniform(.3, 1.5), rnd.uniform(-.2, 1.3), rnd.uniform(-1.5, 1.5)
        t = turn + rnd.uniform(-.3, .3)
        PA = turned(A, t)
        PB = turned(turned(B - mid, lean) + mid + (gap, slip), t)
        both = np.concatenate([PA, PB])
        size = np.ptp(both, 0).max()
        near = np.sqrt(((PA[::3, None] - PB[None, ::3]) ** 2).sum(-1)).min()
        score = 3 * max(0, .36 - near) + 3 * max(0, size - CELL * .985) + abs(near - .55) + .25 * abs(slip) - .2 * abs(lean)
        if best is None or score < best[0]:
            best = (score, t, lean, gap, slip, both)
    _, t, lean, gap, slip, both = best
    c = (both.min(0) + both.max(0)) / 2
    e = T.group((-c[0], -c[1], 0), (0, 0, t), 1, g)
    T.put(bow_end, k['rusty'][name], parent=e)
    if key.kind != 'clover':
        stamp(T, k, key, k['rusty'][name], e, rnd)
    off = turned(-mid[None], lean)[0] + mid + (gap, slip)
    T.put(tip_end, k['rusty'][name], (off[0], off[1], 0), (0, 0, lean), parent=e)
    # What came off: a stain, flakes of rust, and a few bright splinters.
    x, y = at + .35 + gap * .4, slip * .4
    p = turned(np.array([[x, y]]), t)[0] - c
    o = T.put(stain(T, p * .7, rnd.uniform(2.05, 2.4), 60 + i), k['dust'], parent=g)
    o.visible_shadow = False
    for n in range(44):
        q, r = rnd.uniform(0, 6.28), abs(rnd.gauss(0, 1.0)) + .1
        s = rnd.uniform(.03, .11) * (1.5 if n < 9 else .85)
        p = turned(np.array([[x + r * math.cos(q), y + r * math.sin(q)]]), t)[0] - c
        if max(abs(p[0]), abs(p[1])) < CELL / 2 - .15:
            T.put(rnd.choice(k['flakes']), k['chip'][name] if n % 7 == 3 else rnd.choice(k['rust']), (p[0], p[1], s * .1),
                  (rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), rnd.uniform(0, 6.28)), s, g)

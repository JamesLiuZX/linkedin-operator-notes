# SPDX-License-Identifier: GPL-3.0-or-later
"""Small road cones. Standing, or knocked flat with a tyre mark across them."""
import math
import random

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from table import PI, lin, wobble

ONE, MANY = 'cone', 'cones'
CELL = 8.4                                   # room for the shadow, which is what shows a cone from above
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'standing', 'bad': 'knocked down'}
TABLE = 'chalk'
SAYS = 'A warning somebody drove past.'
GOOD_FOR = ['ignored warnings', 'safety rules', 'limits and guard rails']

BASE, TALL, FOOT, TIP = 2.32, 5.5, 1.98, .42     # half the base, the height, and the radius at the foot and the tip
TRACK = 1.08                                      # half the width of the tyre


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


def relief(T, outer, holes, top, rows, fine=.13, lines=(), marks=None, name='relief', under=None):
    """Cut a flat shape out of metal and press its top. outer runs anticlockwise, holes clockwise.
    top(x, y, d) is the height at each point, d its distance to the nearest edge. marks(x, y, d) gives
    the numbers the surface reads. under(x, y, d) shapes the underside, if it will be seen."""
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
    down = {a: len(v) + i for i, a in enumerate(range(len(v)) if under else sorted({a for e in rim for a in e}))}
    V = np.concatenate([np.stack([x, y, z], 1), np.stack([x, y, under(x, y, d)], 1) if under else [(x[a], y[a], 0) for a in down]])
    F = [tuple(map(int, t)) for t in f] + [(b, a, down[a], down[b]) for a, b in rim]
    me = T.mesh(V, F + ([tuple(int(q) + len(v) for q in t[::-1]) for t in f] if under else []), name)
    me.set_sharp_from_angle(angle=math.radians(48))
    for key, val in (marks(x, y, d) if marks else {}).items():
        at = me.attributes.new(key, 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.concatenate([val, [val[a] for a in down]]).astype(np.float32))
    return me


# ---- surfaces ---------------------------------------------------------------
class Skin:
    """Short names for shader nodes."""
    def __init__(s, T, name, on=None):
        s.m, s.nt, s.b = T._new(name)
        s.N, s.L = s.nt.nodes, s.nt.links
        s.at = s.add('TexCoord').outputs['Object']
        far = s.add('VectorMath', operation='SCALE')
        far.inputs[0].default_value = (31, 17, 53)
        s.L.new(s.add('ObjectInfo').outputs['Random'], far.inputs['Scale'])
        mv = s.add('VectorMath', operation='ADD')          # no two things share the same blotches
        s.rest = s.add('Attribute', attribute_name=on).outputs['Vector'] if on else s.at
        s.L.new(s.rest, mv.inputs[0])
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


# ---- rubber ----------------------------------------------------------------------
def tread(s, smear):
    """The print of a tyre that rolled along the x axis: five ribs cut into blocks, smudged and patchy."""
    q = s.add('SeparateXYZ')
    s.L.new(s.at, q.inputs[0])
    jog = lambda k: s.do('MULTIPLY', s.do('SUBTRACT', s.noise(k, 3), .5), .16)
    x, y = s.do('ADD', q.outputs[0], jog(2.3)), s.do('ABSOLUTE', s.do('ADD', q.outputs[1], jog(1.7)), 0)
    f = lambda slant, k, gap: s.ramp(s.do('PINGPONG', s.do('ADD', s.do('MULTIPLY', x, k), s.do('MULTIPLY', y, slant)), .5), gap - .02, gap + .09)
    outer, inner, mid = f(1.5, 1.9, .075), f(-1.3, 1.9, .065), f(0, 1.0, .04)
    rib = lambda a, b: s.do('MULTIPLY', s.ramp(y, a - .01, a + .05), s.ramp(y, b - .05, b + .01, 1, 0))
    m = s.do('MAXIMUM', s.do('MULTIPLY', rib(.66, TRACK), outer), s.do('MAXIMUM', s.do('MULTIPLY', rib(.24, .60), inner), s.do('MULTIPLY', rib(-1, .18), mid)))
    m = s.do('ADD', m, s.do('MULTIPLY', s.do('SUBTRACT', s.noise(11, 5, .7), .5), 1.1))           # ragged edges
    m = s.do('MULTIPLY', s.ramp(m, .40, .78), s.ramp(s.noise(1.1, 6, .66), .28, .54, .25, 1))        # pressed harder here than there
    # The grey film a skidding tyre leaves between its blocks.
    m = s.do('MAXIMUM', m, s.do('MULTIPLY', s.ramp(y, TRACK - .30, TRACK + .05, smear, 0), s.ramp(s.noise(3, 6, .7), .34, .60, .42, 1)))
    return s.do('MULTIPLY', m, s.ramp(s.do('ABSOLUTE', q.outputs[0], 0), 3.0, 3.95, 1, 0))


def rubber(T, name, a, b, dirt, scuff, pale, hit=False):
    """Road rubber: chalky, scuffed, dirtier near the ground."""
    s = Skin(T, f'{name} {a}', 'rest')
    c = s.mix(s.ramp(s.noise(.8, 5), .34, .68), a, b)
    c = s.mix(s.do('MULTIPLY', s.add('ObjectInfo').outputs['Random'], .15 if hit else .55), c, pale)      # some have stood in the sun for years
    low = s.do('MULTIPLY', s.do('SUBTRACT', .30, s.mark('up')), .30)
    c = s.mix(s.ramp(s.do('ADD', s.noise(1.9, 8, .70), low), .50, .74, 0, .72 if hit else .60), c, dirt)
    if name != 'rubber':                                                   # rain has carried the dirt down the sides
        n = s.add('TexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 4.6, 5
        v = s.rest
        for op, by in (('MULTIPLY', (1, 1, 0)), ('NORMALIZE', None)):
            m = s.add('VectorMath', operation=op)
            s.L.new(v, m.inputs[0])
            if by:
                m.inputs[1].default_value = by
            v = m.outputs[0]
        z = s.add('VectorMath', operation='MULTIPLY_ADD')
        s.L.new(s.rest, z.inputs[0])
        z.inputs[1].default_value = (0, 0, .10)
        s.L.new(v, z.inputs[2])
        s.L.new(z.outputs[0], n.inputs['Vector'])
        c = s.mix(s.ramp(n.outputs[0], .52, .70, 0, .55), c, dirt)
    deep = s.mark('inner')
    c = s.mix(s.do('MULTIPLY', deep, .45), c, dirt)
    lines = s.do('MAXIMUM', s.ramp(s.noise(1, 3, .6, stretch=(1.1, 19, 9), turn=.35), .60, .68), s.ramp(s.noise(1, 3, .6, stretch=(1.5, 24, 13), turn=-.9), .62, .69))
    if hit:                                                                # dragged along the road
        drag = s.do('MULTIPLY', s.ramp(s.noise(1, 5, .65, stretch=(.8, 8, 5), turn=.08), .52, .60), s.ramp(s.noise(.7, 3), .42, .60))
        lines = s.do('MAXIMUM', lines, drag)
    lines = s.do('MAXIMUM', s.do('MULTIPLY', lines, .62 if hit else .34), s.do('MULTIPLY', s.mark('wear'), s.ramp(s.noise(3), .3, .6, .1, .7)))
    c = s.mix(s.do('MULTIPLY', lines, s.do('SUBTRACT', 1, s.do('MULTIPLY', deep, .85))), c, scuff)
    h = s.do('ADD', s.do('MULTIPLY', s.noise(1.0, 3), .05), s.do('MULTIPLY', s.noise(15, 4, .7), .0035))
    rough = .80
    if hit:
        m = tread(s, .38)
        c = s.mix(s.do('MULTIPLY', m, .93), c, '#1B1816')
        rough = s.do('SUBTRACT', .80, s.do('MULTIPLY', m, .18))
    s.plug(s.b.inputs['Base Color'], c)
    s.plug(s.b.inputs['Roughness'], rough)
    s.b.inputs['Specular IOR Level'].default_value = .22
    s.bump(h)
    return s.m


def skid(T):
    """What the tyre left on the table on either side."""
    s = Skin(T, 'skid #2A2522')
    s.b.inputs['Base Color'].default_value = lin('#262220')
    s.b.inputs['Roughness'].default_value = .85
    s.b.inputs['Specular IOR Level'].default_value = .1
    s.plug(s.b.inputs['Alpha'], s.do('MULTIPLY', tread(s, .86), s.ramp(s.noise(16, 3, .7), .30, .60, .72, .95)))
    return s.m


# ---- a cone ------------------------------------------------------------------------
class Cone:
    def __init__(s, seed):
        r = s.r = random.Random(f'cone {seed}')
        s.tall, s.half, s.foot = TALL * r.uniform(.965, 1.035), BASE * r.uniform(.975, 1.02), FOOT * r.uniform(.97, 1.02)
        s.cut = r.uniform(.62, .86)                                      # how much the corners of the base are cut
        s.bands = ((1.50 + r.uniform(-.1, .1), 2.82 + r.uniform(-.1, .1)), (3.52 + r.uniform(-.08, .08), 4.42 + r.uniform(-.08, .08)))
        q, far = r.uniform(0, 2 * PI), r.uniform(.12, .42)
        s.lean, s.seed = (far * math.cos(q), far * math.sin(q)), seed

    def rad(s, z):
        return s.foot + (TIP - s.foot) * (z - .45) / (s.tall - .45)

    def parts(s, T, v=80):
        """The cone, its two pale sleeves and the rubber base, all standing upright."""
        r, H = s.r, s.tall
        n = 34
        out = [(s.foot + .26, .30), (s.foot + .16, .375), (s.foot + .07, .43), (s.foot + .015, .52)] + [(s.rad(z), z) for z in (.62 + (H - .70) * i / n for i in range(n + 1))]
        out += [(TIP - .02, H - .025), (TIP - .06, H), (TIP - .12, H - .01), (TIP - .145, H - .07)]
        out += [(s.rad(z) - .15, z) for z in (H - .2 - (H - .2) * i / 20 for i in range(21))]
        cone = T.lathe(out, v, 'cone')
        sleeves = []
        for a, b in s.bands:
            m = 12
            sleeves.append(T.lathe([(s.rad(a) - .02, a - .01)] + [(s.rad(z) + .035, z) for z in (a + (b - a) * i / m for i in range(m + 1))] + [(s.rad(b) - .02, b + .01)], v, 'sleeve'))
        h, c = s.half, s.cut
        f = wobble(s.seed, ((3, .008), (5, .007), (11, .004)))
        loop = [(h, -h + c), (h, h - c), (h - c, h), (-h + c, h), (-h, h - c), (-h, -h + c), (-h + c, -h), (h - c, -h)]
        loop = [(x * (1 + f(math.atan2(y, x))), y * (1 + f(math.atan2(y, x)))) for x, y in walk(loop, .28)]
        q = s.rad(0) - .15
        hole = [(q * math.cos(-2 * PI * i / v), q * math.sin(-2 * PI * i / v)) for i in range(v)]
        chips = [(m * (h - c / 2 + r.uniform(-.1, .1)), k * (h - c / 2 + r.uniform(-.1, .1)), r.uniform(.18, .38)) for m in (-1, 1) for k in (-1, 1) if r.random() < .6]

        def top(x, y, d):
            b = .10
            z = .40 - b + b * np.sqrt(np.maximum(1 - (1 - np.minimum(d, b) / b) ** 2, 0))
            z = z - .045 * step(.24, .29, d)
            for u, w, k in chips:
                z = z - .12 * np.clip(1.1 - np.hypot(x - u, y - w) / k, 0, 1)
            return z

        def marks(x, y, d):
            m = 1 - step(.02, .20, d)
            for u, w, k in chips:
                m = np.maximum(m, np.clip(1.4 - np.hypot(x - u, y - w) / k, 0, 1))
            return dict(wear=m * (np.hypot(x, y) > s.foot + .1))
        base = relief(T, loop, [hole], top, (.02, .05, .10, .17, .24, .29, .38), fine=.24, marks=marks, name='base',
                      under=lambda x, y, d: .13 * step(.20, .27, d))
        for me in (cone, *sleeves, base):
            P = seen(me)
            q = np.hypot(P[:, 0], P[:, 1])
            for key, val in (('up', P[:, 2] / H), ('inner', (q < s.rad(P[:, 2]) - .10) * (me is cone))):
                me.attributes.new(key, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(val, np.float32))
            me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', P.astype(np.float32).ravel())
            t = np.clip(P[:, 2] / H, 0, 1) ** 1.5                                       # it leans, as soft rubber does
            shift(me, P + np.stack([s.lean[0] * t, s.lean[1] * t, 0 * t], 1))
        return cone, sleeves, base


def seen(me):
    P = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', P)
    return P.reshape(-1, 3).astype(float)


def shift(me, P):
    me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.update()


def setup(T):
    look = dict(cone=('orange', '#DE622A', '#C6521F', '#7B4C36', '#EDB391', '#E58F5E'),
                sleeve=('band', '#E4DECF', '#D2CAB9', '#8A8070', '#F3EFE4', '#D9CDB4'),
                base=('rubber', '#3D3A37', '#2D2B29', '#7A756D', '#968F84', '#5C5750'))
    return dict(clean={k: rubber(T, *v) for k, v in look.items()}, hit={k: rubber(T, *v, hit=True) for k, v in look.items()}, skid=skid(T),
                grit=[T.mat(c, rough=.9, spec=.1, var=.12) for c in ('#2B2724', '#C85A26', '#7C746A')],
                dark=T.lathe([(.36, 0), (0, .001)], 24, 'dark'), night=T.mat('#17120F', rough=1, spec=0, var=0),
                print=T.sheet(7.9, TRACK * 2 + .06, 40, 10, name='stain'),
                bit=T.mesh([(1, 0, 0), (.2, .8, 0), (-.9, .4, 0), (-.5, -.7, 0), (.1, .1, .7)],
                           [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 1, 2, 3)], 'bit', smooth=False))


def make(T, k, state, i, rnd, g):
    """Build one cone inside the group g. A standing cone is centred on its tip, a fallen one on its middle."""
    if state == 'good':
        c = Cone(i)
        cone, sleeves, base = c.parts(T)
        e = T.group((0, 0, 0), (0, 0, PI / 2 * ((i * 37 % 100) / 100 * .8 - .4)), 1, g)
        T.put(base, k['clean']['base'], parent=e)
        T.put(cone, k['clean']['cone'], parent=e)
        for q in sleeves:
            T.put(q, k['clean']['sleeve'], parent=e)
        T.put(k['dark'], k['night'], (c.lean[0] * .75, c.lean[1] * .75, c.tall * .84), parent=e)      # it is dark down there
        return
    c = Cone(40 + i)
    r = c.r
    cone, sleeves, base = c.parts(T)
    # Lay it down: it rests on one edge of the base and on its tip.
    corner = r.random() < .25
    edge = (c.half * math.sqrt(2) - c.cut / math.sqrt(2)) if corner else c.half
    fall = math.atan2(edge - TIP, c.tall - .40)
    roll = PI / 4 * corner + PI / 2 * r.randrange(4)
    a = -(PI / 2 + fall)
    Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Rz = np.array([[math.cos(roll), -math.sin(roll), 0], [math.sin(roll), math.cos(roll), 0], [0, 0, 1]])
    skew = r.choice((-1, 1)) * r.uniform(.05, .60)                       # the tyre did not cross it squarely
    Rs = np.array([[math.cos(skew), -math.sin(skew), 0], [math.sin(skew), math.cos(skew), 0], [0, 0, 1]])
    crush = {1: .80, 4: .74, 7: .84}.get(i % 9, r.uniform(.14, .30))      # some never got up again
    where = r.uniform(-.1, .5)
    parts = [(cone, 'cone'), *((q, 'sleeve') for q in sleeves), (base, 'base')]
    P = [seen(me) @ (Rx @ Rz).T for me, _ in parts]
    low = min(p[:, 2].min() for p in P)
    ym = (min(p[:, 1].min() for p in P) + max(p[:, 1].max() for p in P)) / 2
    f, h = (np.vectorize(wobble(q + i, w)) for q, w in ((90, ((2, .5), (3, .4), (5, .25))), (120, ((3, .5), (4, .4), (7, .2)))))
    out = []
    for p in P:
        p = p - (0, ym + where, low)
        p = p @ Rs.T
        far = np.abs(p[:, 1]) / (TRACK * 1.18)
        m = np.exp(-far ** 4) * crush                                     # pressed flat under the wheel, bulging to the sides
        axis = p[:, 1] * -math.tan(skew)
        p[:, 0] = axis + (p[:, 0] - axis) * (1 + .42 * m)
        z = p[:, 2]
        fold = .10 * (f(p[:, 0] * .8) + h(p[:, 1] * .9 + p[:, 0] * .5)) if crush < .5 else .17 * (f(p[:, 0] * .75) + h(p[:, 1] * 1.1 + p[:, 0] * .6))
        p[:, 2] = np.maximum(z * (1 - m) + np.clip(z, 0, 1) * m * (fold + .12), z * .02)
        out.append(p)
    low = min(p[:, 2].min() for p in out)
    way = 2 * PI * ((i * 4) % 9) / 9 + rnd.uniform(-.2, .2)
    slide = rnd.uniform(-.3, .3)                                          # cone and skid together sit in the middle of their place
    all_ = np.concatenate([p[:, :2] for p in out] + [np.array([(m * 3.75 + slide, n * TRACK) for m in (-1, 1) for n in (-1, 1)])])
    all_ = all_ @ np.array([[math.cos(way), math.sin(way)], [-math.sin(way), math.cos(way)]])
    mid = (all_.min(0) + all_.max(0)) / 2
    e = T.group((-mid[0], -mid[1], 0), (0, 0, way), 1, g)
    for (me, kind), p in zip(parts, out):
        shift(me, p - (0, 0, low))
        T.put(me, k['hit'][kind], parent=e)
    o = T.put(k['print'], k['skid'], (slide, 0, .006), parent=e)
    o.visible_shadow = False
    for n in range(26):                                                    # grit and crumbs of rubber
        x, y = rnd.uniform(-3.6, 3.6), rnd.gauss(0, .9)
        s = rnd.uniform(.03, .10)
        T.put(k['bit'], k['grit'][0 if n % 3 else 1 + n % 2], (x, y, 0), (0, 0, rnd.uniform(0, 6.28)), (s, s, s * .7), e)

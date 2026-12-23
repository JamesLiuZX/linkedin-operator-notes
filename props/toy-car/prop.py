# SPDX-License-Identifier: GPL-3.0-or-later
"""Small die-cast saloons in faded red. On their wheels, or on their roof with the wheels in the air."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise

from table import PI, lin

ONE, MANY = 'toy car', 'toy cars'
CELL = 8.1                                   # centimetres from one car to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'on the road', 'bad': 'overturned'}
TABLE = 'chalk'
SAYS = 'Sent out alone. It got there, or it did not.'
GOOD_FOR = ['driving', 'delivering', 'being sent somewhere']

REDS = ['#A2352F', '#932F2C', '#B0463F', '#8A2C2B', '#B4534D', '#9F3A34', '#AB3A32', '#913634', '#AE4841', '#9A322D']
SILL, WAIST, FLOOR = .42, .80, .52           # heights: bottom lip of the body, its widest line, the base plate
FRONT, REAR = 2.02, -2.02                    # the axles
WHEEL = .56


# ---- small tools -----------------------------------------------------------
class Wire:
    """A short way to wire a surface by hand."""
    def __init__(s, T, name):
        s.m, s.nt, s.b = T._new(name)

    def set(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.nt.links.new(v, sock)
        else:
            sock.default_value = v

    def node(s, kind, out=0, props=None, **at):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in (props or {}).items():
            setattr(n, k, v)
        for k, v in at.items():
            s.set(n.inputs[int(k[1:])], v)
        return n.outputs[out]

    def noise(s, vec, w, scale, detail=5, rough=.55):
        return s.node('TexNoise', props={'noise_dimensions': '4D'}, i0=vec, i1=w, i2=scale, i3=detail, i4=rough)

    def ramp(s, x, a, b, lo=0, hi=1):
        return s.node('MapRange', i0=x, i1=a, i2=b, i3=lo, i4=hi)

    def math(s, op, a, b=0, c=0):
        return s.node('Math', props={'operation': op}, i0=a, i1=b, i2=c)

    def mix(s, f, a, b):
        return s.node('Mix', 2, {'data_type': 'RGBA'}, i0=f, i6=a, i7=b)

    def out(s, **k):
        for name, v in k.items():
            s.set(s.b.inputs[name.replace('_', ' ')], v)
        return s.m


def curve(*k):
    """A smooth line through (x, y) points that never overshoots."""
    n = len(k)
    d = [(k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]) for i in range(n - 1)]
    t = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]

    def f(x):
        x = min(max(x, k[0][0]), k[-1][0])
        i = min(n - 2, sum(1 for q in k[1:-1] if q[0] <= x))
        h = k[i + 1][0] - k[i][0]
        u = (x - k[i][0]) / h
        return ((1 + 2 * u) * k[i][1] + u * h * t[i]) * (1 - u) ** 2 + ((3 - 2 * u) * k[i + 1][1] + (u - 1) * h * t[i + 1]) * u * u
    return f


def sp(v, e):
    return math.copysign(abs(v) ** e, v)


def even(f, n, closed=True):
    """n values of an angle that cut the closed line f(angle) into equal lengths."""
    q = [2 * PI * i / 2000 for i in range(2001)]
    p = [f(a) for a in q]
    s = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(p, p[1:])])])
    return [float(v) for v in np.interp(np.linspace(0, s[-1], n + 1)[:-1], s, q)]


def rings(rows, a=None, b=None):
    """Faces between equal rings of points, closed at the ends a and b with single points."""
    V, F, v = [], [], len(rows[0])
    for r in rows:
        V += r
    for j in range(len(rows) - 1):
        F += [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for i in range(v)]
    for p, row in ((a, 0), (b, len(rows) - 1)):
        if p is not None:
            V.append(p)
            F += [(len(V) - 1, row * v + i, row * v + (i + 1) % v) for i in range(v)]
    return V, F


def patch(f, n=6, rows=12, v=56):
    """A rounded oblong laid on a surface. f(s, t) gives the point for s and t from -1 to 1, which come back as a third list."""
    at = [(0, 0)] + [(j / rows * sp(math.cos(2 * PI * i / v), 2 / n), j / rows * sp(math.sin(2 * PI * i / v), 2 / n)) for j in range(1, rows + 1) for i in range(v)]
    V, F = [f(*q) for q in at], []
    F += [(0, 1 + i, 1 + (i + 1) % v) for i in range(v)]
    for j in range(rows - 1):
        a = 1 + j * v
        F += [(a + i, a + v + i, a + v + (i + 1) % v, a + (i + 1) % v) for i in range(v)]
    return V, F, at


def settle(h, stand=None):
    """Drop the group stand onto the table, then centre everything h holds."""
    def box(top):
        bpy.context.view_layer.update()
        lo, hi, M0 = np.full(3, 9e9), np.full(3, -9e9), np.array(h.parent.matrix_world.inverted())
        for o in top.children_recursive:
            if o.type == 'MESH':
                co = np.empty(len(o.data.vertices) * 3, np.float32)
                o.data.vertices.foreach_get('co', co)
                M = M0 @ np.array(o.matrix_world)
                co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
                lo, hi = np.minimum(lo, co.min(0)), np.maximum(hi, co.max(0))
        return lo, hi
    if stand:
        stand.location.z -= float(box(stand)[0][2])
    lo, hi = box(h)
    h.location.x -= float(lo[0] + hi[0]) / 2
    h.location.y -= float(lo[1] + hi[1]) / 2


# ---- the car ---------------------------------------------------------------
class Saloon:
    """One casting. Every length is in centimetres; the nose points along x."""
    def __init__(s, seed):
        r = s.r = random.Random(seed)
        s.A, s.B = 3.35 * r.uniform(.965, 1.03), 1.60 * r.uniform(.97, 1.03)
        cab, bon = r.uniform(-.20, .18), r.uniform(-.03, .06)
        s.side = curve((-s.A, 1.02), (-s.A + .45, 1.25), (-2.2, 1.35), (-.6, 1.43), (1.2, 1.42), (1.95, 1.35 + bon), (2.75, 1.21 + bon), (s.A - .2, 1.07), (s.A, .98))
        s.xf, s.xr, s.hb = 1.84 + cab, -2.30 + cab + r.uniform(-.1, .1), s.B - .18
        s.tall = r.uniform(.96, 1.05)
        s.rake, s.back = 1.08 * r.uniform(.94, 1.06), .92 * r.uniform(.9, 1.1)

    def wide(s, x):
        q = min(1, abs(x) / s.A)
        w = s.B * (1 - q ** (8 if x > 0 else 10)) ** (1 / 2.4) * (1 - .05 * max(0, x / s.A) ** 2)
        return w + .07 * (math.exp(-((x - FRONT) / .6) ** 2) + math.exp(-((x - REAR) / .6) ** 2)) * (1 - q ** 10)

    def tall_at(s, x):
        q = min(1, abs(x) / s.A)
        return (s.side(x) - WAIST) * (1 - q ** 16) ** (1 / 2.2)

    def top(s, x, y):
        """Height of the lower body at a place seen from above."""
        w = max(1e-4, s.wide(x))
        k = max(0, 1 - min(1, abs(y) / w) ** 3.4) ** (1 / 3.4)
        crease = .035 * math.exp(-((abs(y) - .62) / .10) ** 2) * max(0, min(1, (x - 1.7) / .5)) * max(0, min(1, (s.A - .3 - x) / .5))
        return WAIST + s.tall_at(x) * k + crease

    def tub(s):
        def ring(x, a):
            w, up = s.wide(x), math.sin(a) >= 0
            y = w * sp(math.cos(a), 2 / (3.4 if up else 6))
            if up:
                return x, y, s.top(x, y)
            q = min(1, abs(x) / s.A)
            return x, y, WAIST - (WAIST - SILL) * abs(math.sin(a)) ** (2 / 6) * (1 - q ** 16) ** (1 / 3)
        qs = even(lambda a: ring(0, a)[1:], 60)
        xs = [s.A * math.sin(PI / 2 * (2 * i / 78 - 1)) for i in range(1, 78)]
        V, F = rings([[ring(x, a) for a in qs] for x in xs], (-s.A, 0, .72), (s.A, 0, .72))
        # leave the bottom open: a lip all round, with the base plate set back inside it
        def keep(f):
            c = sum((Vector(V[i]) for i in f), Vector()) / len(f)
            return not (c.z < SILL + .035 and abs(c.y) < s.wide(c.x) - .15 and abs(c.x) < s.A - .15)
        return V, [f for f in F if keep(f)]

    # the cabin: v runs from 0 at the waist to 1 at the roof's edge
    def hoop(s, v, inset=0):
        xf, xr = s.xf - s.rake * v ** 1.08, s.xr + s.back * v
        return (xf + xr) / 2, (xf - xr) / 2 - inset * 1.3, s.hb - .27 * v ** 1.25 - inset, 5.2 - .9 * v

    def up(s, v):
        return 1.18 + .88 * v * s.tall

    def cabin(s):
        def ring(v, inset, z, k=1):
            cx, a, b, n = s.hoop(v, inset)
            return [(cx + k * a * sp(math.cos(q), 2 / n), k * b * sp(math.sin(q), 2 / n), z) for q in qs]
        _, a, b, n = s.hoop(.5)
        qs = even(lambda q: (a * sp(math.cos(q), 2 / n), b * sp(math.sin(q), 2 / n)), 84)
        rows = [ring(v / 9, 0, s.up(v / 9)) for v in range(10)]
        z = s.up(1)
        rows += [ring(1, i, z + h) for i, h in ((.02, .035), (.05, .066), (.09, .092), (.15, .115), (.23, .130))]
        rows += [ring(1, .23, z + .130 + .05 * (1 - k * k), k) for k in (.9, .75, .55, .3)]
        return rings(rows, None, (s.hoop(1)[0], 0, z + .182))

    def panes(s):
        """Windscreen, back window and four side windows, a hair proud of the cabin."""
        def ends(front):
            lo, hi, d = (.25, .90, 1) if front else (.24, .90, -1)

            def f(p, t):
                v = (lo + hi) / 2 + t * (hi - lo) / 2
                cx, a, b, n = s.hoop(v)
                y = p * b * .86
                return cx + d * a * (1 - abs(y / b) ** n) ** (1 / n) + d * .010, y, s.up(v) + .013
            return f

        def sides(d, x0, x1):
            def f(p, t):
                v = .54 + t * .36
                cx, a, b, n = s.hoop(v)
                xa, xb = x0(v), x1(v)
                x = (xa + xb) / 2 + p * (xb - xa) / 2
                return x, d * (b * max(0, 1 - abs((x - cx) / a) ** n) ** (1 / n) + .013), s.up(v) + .005
            return f
        mid = (s.hoop(1)[0]) + .06
        out = [patch(ends(1), 7), patch(ends(0), 7)]
        for d in (1, -1):
            out += [patch(sides(d, lambda v: mid + .07, lambda v: s.hoop(v)[0] + s.hoop(v)[1] - .36)),
                    patch(sides(d, lambda v: s.hoop(v)[0] - s.hoop(v)[1] + .40, lambda v: mid - .07))]
        return out

    def seams(s):
        """The gaps round the bonnet, the boot and the doors, as thin dark strips on the body."""
        nose, tail, lid = s.A - .50, -s.A + .30, s.xr - .06
        w0, w1, w2 = s.B - .32, min(1.18, s.wide(nose) - .22), min(1.18, s.wide(tail) - .20)
        lines = [[(s.xf - .12, w0), (2.2, w0 - .01), (nose - .15, w1), (nose, w1 - .16), (nose + .03, 0), (nose, .16 - w1), (nose - .15, -w1), (2.2, .01 - w0), (s.xf - .12, -w0)],
                 [(lid, w0 - .05), (tail + .12, w2), (tail, w2 - .14), (tail - .02, 0), (tail, .14 - w2), (tail + .12, -w2), (lid, .05 - w0)]]
        for x in (1.02, s.hoop(1)[0] + .06, -1.42):
            for d in (1, -1):
                lines.append([(x, d * (s.hb - .11)), (x, d * (s.wide(x) - .035))])
        V, F = [], []
        for ln in lines:
            pts = []
            for a, b in zip(ln, ln[1:]):
                n = max(1, int(math.dist(a, b) / .09))
                pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
            pts.append(ln[-1])
            for i, p in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
                L = math.dist(a, b)
                nx, ny = -(b[1] - a[1]) / L * .021, (b[0] - a[0]) / L * .021
                V += [(p[0] + nx, p[1] + ny, s.top(p[0] + nx, p[1] + ny) + .007), (p[0] - nx, p[1] - ny, s.top(p[0] - nx, p[1] - ny) + .007)]
                if i:
                    k = len(V)
                    F.append((k - 4, k - 3, k - 1, k - 2))
        return V, F

    def bumper(s, T, d):
        """A bare metal bar that follows the end of the car."""
        ys = [(-1 + 2 * i / 30) * .93 for i in range(31)]
        pts = []
        for q in ys:
            y = q * s.B
            lo, hi = 0, s.A
            for _ in range(24):
                m = (lo + hi) / 2
                lo, hi = (m, hi) if s.wide(d * m) > abs(y) else (lo, m)
            pts.append((d * (lo + .035), y * 1.02, .66))
        return T.tube(pts, r=.105, v=10)

    def plate(s):
        """The outline of the base, set in from the body."""
        a = s.A - .13
        xs = [a * math.sin(PI / 2 * (2 * i / 40 - 1)) for i in range(41)]
        up = [(x, max(.02, s.wide(x / a * s.A) - .13)) for x in xs]
        return up[::-1] + [(x, -y) for x, y in up[1:-1]]


def worn(me):
    """How sharply the metal curves at each point: that is where a child's pocket takes the paint off."""
    n = len(me.vertices)
    p, q = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', p)
    me.vertices.foreach_get('normal', q)
    p, q = p.reshape(-1, 3), q.reshape(-1, 3)
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    i, j = np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]])
    d = p[i] - p[j]
    k = np.full(n, 0, np.float32)
    np.maximum.at(k, i, 2 * (q[i] * d).sum(1) / np.maximum((d * d).sum(1), 1e-3))
    for _ in range(2):
        s, c = np.zeros(n, np.float32), np.zeros(n, np.float32)
        np.add.at(s, i, k[j])
        np.add.at(c, i, 1)
        k = .4 * k + .6 * s / np.maximum(c, 1)
    k = np.clip((k - .75) / 2.7, 0, 1)
    ends = np.clip((np.abs(p[:, 0]) - 2.3) / .9, 0, 1) * .34 * (p[:, 2] > .7)      # nose and tail get knocked most
    a = me.attributes.new('wear', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.clip(k + ends, 0, 1).astype(np.float32))
    return me


def buckled(body, s, rnd):
    """The same casting with one corner pushed in and crumpled."""
    me = body.copy()
    sx, sy, deep = rnd.choice((-1, 1)), rnd.choice((-1, 1)), rnd.uniform(.28, .55)
    cx, cy, off = sx * (s.A - .15), sy * (s.B - .25), rnd.uniform(0, 50)
    for v in me.vertices:
        f = max(0, 1 - math.hypot((v.co.x - cx) * .8, v.co.y - cy) / 1.55) ** 1.3
        if f:
            q = noise.noise(v.co * 2.1 + Vector((off, 0, 0)))
            v.co += Vector((-sx * .85 * deep * f + sx * .30 * q * f, -sy * .75 * deep * f + sy * .30 * q * f, .28 * q * f))
    return me, sx, sy


def paint(T):
    """Old enamel: chalky on top, chipped to grey metal where it is knocked. Colour and seed come from the object."""
    w = Wire(T, 'enamel')
    at = w.node('TexCoord', 3)
    col, seed = w.node('ObjectInfo', 1), w.math('MULTIPLY', w.node('ObjectInfo', 3), 7.31)
    wear = w.node('Attribute', 2, {'attribute_name': 'wear'})
    big, zone = w.noise(at, seed, 3.1, 5, .62), w.noise(at, seed, .75, 3, .5)
    # the noise stays within about .06 of .5, so half the paint is gone where wear is 1 and almost none where it is 0
    lim = w.math('MULTIPLY_ADD', wear, -.146, .655)
    lim = w.math('SUBTRACT', lim, w.math('MULTIPLY', w.math('SUBTRACT', zone, .5), .36))
    far = w.math('SUBTRACT', big, lim)
    bare, rim = w.ramp(far, 0, .008), w.ramp(far, -.022, -.004)
    # hairline scratches, mostly along the car
    m = w.node('Mapping', i0=at, i2=(0, 0, .22), i3=(.5, 12, 1))
    hair = w.ramp(w.noise(m, seed, 1.5, 2, .5), .655, .69, 0, .5)
    chalk = w.ramp(w.noise(at, seed, .8, 5, .6), .42, .64, 0, .24)
    c = w.mix(chalk, col, lin('#C48E86'))
    c = w.mix(w.ramp(w.noise(at, seed, 12, 3), .40, .62, 0, .16), c, lin('#3E1512'))
    c = w.mix(w.math('MULTIPLY', rim, .55), c, lin('#521D19'))
    gone = w.math('MAXIMUM', bare, hair)
    c = w.mix(gone, c, lin('#A9A8A3'))
    return w.out(Base_Color=c, Metallic=w.math('MULTIPLY', gone, .30), Roughness=w.ramp(gone, 0, 1, .40, .50), Specular_IOR_Level=.42)


def pane(T, part, kind):
    """A window. Seats show faintly behind the front and back ones; grime gathers round the rubber."""
    V, F, at = part

    def pad(s, t, cx, cy, w, h):
        return max(0, min(1, 3.2 * (1 - max(abs(s - cx) / w, abs(t - cy) / h) ** 2)))
    seat = [max(pad(s, t, -.46, .12, .34, .62), pad(s, t, .46, .12, .34, .62)) if kind == 0 else pad(s, t, 0, -.05, .80, .55) if kind == 1 else 0 for s, t in at]
    me = T.mesh(V, F, 'pane')
    for name, v in (('seat', seat), ('edge', [max(abs(s), abs(t)) ** 13 for s, t in at])):
        me.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', np.array(v, np.float32))
    return me


def glazing(T):
    """Smoked plastic windows with a film of dust."""
    w = Wire(T, 'glass')
    at, seed = w.node('TexCoord', 3), w.math('MULTIPLY', w.node('ObjectInfo', 5), 40)
    c = w.mix(w.math('MULTIPLY', w.node('Attribute', 2, {'attribute_name': 'seat'}), .50), lin('#181D22'), lin('#5A5046'))
    grime = w.math('MULTIPLY', w.node('Attribute', 2, {'attribute_name': 'edge'}), w.ramp(w.noise(at, seed, 2.6, 5, .6), .40, .60, .05, .65))
    film = w.ramp(w.noise(at, seed, 1.1, 5, .65), .46, .64, .01, .15)
    dust = w.math('MAXIMUM', grime, film)
    return w.out(Base_Color=w.mix(dust, c, lin('#8D8B82')), Roughness=w.ramp(dust, 0, 1, .20, .7), Specular_IOR_Level=.5)


def setup(T):
    k = dict(paint=paint(T), glass=glazing(T),
             gap=T.mat('#35120E', rough=.95, spec=0, var=.05), lamp=T.mat('#D9D2BE', rough=.25, spec=.5, var=.06),
             rear=T.mat('#6A1A15', rough=.4, spec=.4, var=.05), steel=T.mat('#A9AAA8', rough=.42, spec=.5, var=.06, hue=0, metal=.45, mottle=.12, mscale=3),
             base=T.mat('#414548', rough=.50, spec=.4, var=.10, hue=.004, metal=.25, mottle=.20, mscale=1.8, bump=.15, bscale=22),
             part=T.mat('#5F6366', rough=.48, spec=.4, var=.08, hue=.004, metal=.25, mottle=.20, mscale=3),
             well=T.mat('#211D1A', rough=.95, spec=0, var=0), tyre=T.mat('#34302D', rough=.74, spec=.30, var=.10, hue=.01, mottle=.22, mscale=3.5))
    k['cars'] = []
    for i in range(6):
        s = Saloon(40 + i)
        (V, F), (V2, F2) = s.tub(), s.cabin()
        body = worn(T.mesh(V + V2, F + [tuple(q + len(V) for q in f) for f in F2], 'body'))
        glass = [pane(T, p, j) for j, p in enumerate(s.panes())]
        k['cars'].append(dict(s=s, body=body, glass=glass, gaps=T.mesh(*s.seams(), 'gaps'), bars=[s.bumper(T, 1), s.bumper(T, -1)],
                              plate=T.flat(s.plate(), .05, bevel=.03)))
    r = WHEEL
    k['rubber'] = T.lathe([(.27, .10), (.27, .19), (.34, .225), (r - .09, .225), (r - .03, .20), (r, .15), (r, .075), (r - .028, .065), (r - .028, .045), (r, .035),
                           (r, -.035), (r - .028, -.045), (r - .028, -.065), (r, -.075), (r, -.15), (r - .03, -.20), (r - .09, -.225), (.2, -.225), (0, -.2)], 40)
    k['hub'] = T.lathe([(0, .175), (.05, .175), (.055, .20), (.07, .20), (.09, .165), (.17, .135), (.22, .15), (.275, .195)], 32)
    k['lens'] = T.lathe([(math.cos(PI / 2 * i / 7) if i < 7 else 0, math.sin(PI / 2 * i / 7)) for i in range(8)], 24)
    k['rivet'] = T.lathe([(.19, 0), (.185, .035), (.15, .07), (.08, .085), (.05, .06), (0, .055)], 24)
    k['door'] = worn(T.box(1.24, .10, .72, .045, 3))
    k['stub'] = T.lathe([(.05, 0), (.05, .24), (.035, .26), (0, .26)], 12)
    k['fig'] = dict(axle=T.tube([(0, -1.34, 0), (0, 1.34, 0)], r=.052, v=10), well=T.box(1.30, .62, .02, .008), clip=T.box(.34, .30, .13, .05),
                    sump=T.box(.95, .74, .15, .06), gear=T.box(.80, .42, .11, .05), can=T.box(1.05, .44, .17, .08, 3), diff=T.lathe([(.27, 0), (.24, .08), (.15, .13), (0, .14)], 28),
                    rib=T.box(.05, 1.5, .035, .012), word=T.box(1, .055, .016, .005))
    return k


def wheel(T, k, at, rot, g):
    w = T.group(at, rot, 1, g)
    T.put(k['rubber'], k['tyre'], scale=(1, 1, 1.14), parent=w)
    T.put(k['hub'], k['steel'], scale=(1, 1, 1.14), parent=w)
    return w


def underside(T, k, c, s, g, rnd):
    """What you only see when it has gone wrong. Built the right way up, in a group turned over."""
    f = k['fig']
    u = T.group((0, 0, FLOOR), (PI, 0, 0), 1, g)
    T.put(c['plate'], k['base'], (0, 0, -.05), parent=u)
    for x in (FRONT, REAR):
        for y in (1.36, -1.36):
            T.put(f['well'], k['well'], (x, y * .97, -.006), parent=u)
        T.put(f['axle'], k['steel'], (x, 0, .03), parent=u)
        for y in (.62, -.62):
            T.put(f['clip'], k['part'], (x, y, 0), parent=u)
    y = rnd.choice((-1, 1)) * .55
    T.put(f['sump'], k['part'], (1.08, 0, 0), parent=u)
    T.put(f['gear'], k['part'], (.22, 0, 0), parent=u)
    T.put(T.tube([(-.15, 0, .03), (REAR + .1, 0, .03)], r=.062, v=10), k['part'], parent=u)
    T.put(f['diff'], k['part'], (REAR, 0, 0), parent=u)
    pipe = [(1.35, y * .75, .05), (.7, y * .95, .05), (0, y, .05), (-.9, y, .05), (-1.62, y, .06), (-1.85, y * 1.06, .10), (-2.1, y * 1.12, .11), (-2.5, y * 1.06, .06), (-s.A + .02, y, .05)]
    T.put(T.tube(pipe, r=.062, v=10), k['steel'], parent=u)
    T.put(f['can'], k['steel'], (-.95, y, 0), parent=u)
    for x in (s.A - .62, -s.A + .50):
        T.put(k['rivet'], k['steel'], (x, -y * .2, 0), parent=u)
    for i, n in enumerate((.92, .64, .80)):
        T.put(f['word'], k['part'], (-.72, -y - .16 + .15 * i, 0), scale=(n, 1, 1), parent=u)
    T.put(f['rib'], k['part'], (.72, 0, 0), parent=u)
    T.put(f['rib'], k['part'], (-1.62, 0, 0), scale=(1, .8, 1), parent=u)


def make(T, k, state, i, rnd, g):
    """Build one car inside the group g, centred on it, standing on the table."""
    h = T.group(parent=g)
    c = k['cars'][i % 6]
    s, red = c['s'], lin(REDS[(i * 3 + (state == 'bad')) % 10])
    size = rnd.uniform(.975, 1.025)
    if state == 'good':
        car = T.group((0, 0, 0), (0, 0, math.radians(52 + rnd.uniform(-13, 13))), size, h)
        lost = None
    else:
        car = T.group((0, 0, 0), (PI + rnd.uniform(-.10, .10), rnd.uniform(-.07, .07), math.radians(i * 137.5 + rnd.uniform(-25, 25))), size, h)
        lost = rnd.randrange(4) if i % 3 == 1 else None
    body, sx, sy = (c['body'], 0, 0) if state == 'good' else buckled(c['body'], s, rnd)
    o = T.put(body, k['paint'], parent=car)
    o.color, o.pass_index = red, i + 11 * (state == 'bad') + 1
    for p in c['glass']:
        T.put(p, k['glass'], parent=car)
    T.put(c['gaps'], k['gap'], parent=car)
    for b in c['bars']:
        T.put(b, k['steel'], parent=car)
    for d in (1, -1):
        x = s.A - .30
        if (sx, sy) != (1, d):
            T.put(k['lens'], k['lamp'], (x, d * (s.wide(x) - .34), s.top(x, s.wide(x) - .34) - .10), (0, .75, d * .25), (.15, .18, .13), car)
        x = -s.A + .16
        T.put(k['lens'], k['rear'], (x, d * (s.wide(x) - .30), s.top(x, s.wide(x) - .30) - .08), (0, -.8, 0), (.12, .20, .12), car)
    for j, (x, d) in enumerate(((FRONT, 1), (FRONT, -1), (REAR, 1), (REAR, -1))):
        if j == lost:
            T.put(k['stub'], k['steel'], (x, d * 1.31, WHEEL), (-d * PI / 2, 0, 0), parent=car)
            continue
        slack = 0 if state == 'good' else rnd.uniform(-.09, .09)
        wheel(T, k, (x, d * (s.B - .035), WHEEL), (-d * PI / 2 + slack, 0, rnd.uniform(-.04, .04) if state == 'good' else rnd.uniform(-.13, .13)), car)
    if state == 'good':
        return settle(h, car)
    underside(T, k, c, s, car, rnd)
    if i % 3 == 2:
        d, a = rnd.choice((-1, 1)), rnd.uniform(.75, 1.15)
        door = T.group((1.0, d * (s.wide(1.0) - .05), .50), (0, 0, d * (PI - a)), 1, car)
        o = T.put(k['door'], k['paint'], (.62, 0, 0), (0, 0, 0), parent=door)
        o.color, o.pass_index = red, i + 40
    yaw = car.rotation_euler.z
    ax, ay = Vector((math.cos(yaw), math.sin(yaw))), Vector((-math.sin(yaw), math.cos(yaw)))
    up = 1 if ay.y > ay.x else -1                       # the side that faces the sun
    if lost is not None:
        p = ax * rnd.uniform(-1.2, 1.2) + ay * up * rnd.uniform(2.45, 2.6)
        wheel(T, k, (p.x, p.y, .265), (rnd.uniform(-.04, .04), rnd.uniform(-.04, .04), rnd.uniform(0, 6)), h)
    # flakes of paint and splinters of window thrown clear
    for j in range(rnd.randint(16, 24)):
        p = ax * rnd.uniform(-3.4, 3.4) + ay * rnd.choice((up, up, -up)) * (1.75 + abs(rnd.gauss(0, .55)))
        if max(abs(p.x), abs(p.y)) > 3.75:
            continue
        n, z = rnd.randint(3, 6), rnd.choice((.06, .08, .11, .15, .21))
        V = [(z * rnd.uniform(.5, 1.2) * math.cos(2 * PI * q / n), z * rnd.uniform(.5, 1.2) * math.sin(2 * PI * q / n), 0) for q in range(n)]
        me = T.mesh(V, [tuple(range(n))], 'flake', smooth=False)
        f = T.put(me, k['glass'] if j % 4 == 3 else k['paint'], (p.x, p.y, .03 + z * .25), (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), 0), parent=h)
        f.color, f.pass_index = red, j
        T.thick(f, .03)
    settle(h, car)

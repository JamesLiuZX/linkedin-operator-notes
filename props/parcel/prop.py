# SPDX-License-Identifier: GPL-3.0-or-later
"""Small cardboard boxes, taped and labelled. Sound, or crushed: a corner stove in, the lid burst, the packing spilling out."""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw

from table import PI, lin

ONE, MANY = 'parcel', 'parcels'
CELL = 21.0                                  # centimetres from one parcel to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'sound', 'bad': 'crushed'}
TABLE = 'denim'
SAYS = 'Something sent in good faith that did not survive the trip.'
GOOD_FOR = ['freight', 'delivery', 'a bill paid wrong', 'orders and returns']

FLUTE, THICK = .72, .26                      # corrugated board: one wave, and the thickness


# ---- surfaces -------------------------------------------------------------
class Look:
    """Short names for building a surface. The object colour tints one whole parcel at once."""
    def __init__(s, T, name):
        s.m, s.nt, s.b = T._new(name)
        s.at = s.node('TexCoord', {})

    def node(s, kind, inputs, **props):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in inputs.items():
            if isinstance(v, bpy.types.NodeSocket):
                s.nt.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def mix(s, f, p, q, how='MIX'):
        return s.node('Mix', {0: f, 6: p, 7: q}, data_type='RGBA', blend_type=how).outputs[2]

    def ramp(s, v, a, z, lo, hi):
        return s.node('MapRange', {'Value': v, 'From Min': a, 'From Max': z, 'To Min': lo, 'To Max': hi}).outputs[0]

    def sum(s, a, b, how='ADD'):
        return s.node('Math', {0: a, 1: b}, operation=how).outputs[0]

    def noise(s, scale, detail=4, stretch=(1, 1, 1)):
        v = s.node('Mapping', {'Vector': s.at.outputs['Object'], 'Scale': stretch}).outputs[0]
        return s.node('TexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail}).outputs[0]

    def done(s, c, rough, spec, height, depth):
        c = s.mix(1, c, s.node('ObjectInfo', {}).outputs['Color'], 'MULTIPLY')
        s.nt.links.new(c, s.b.inputs['Base Color'])
        s.b.inputs['Roughness'].default_value, s.b.inputs['Specular IOR Level'].default_value = rough, spec
        s.nt.links.new(s.node('Bump', {'Height': height, 'Strength': 1, 'Distance': depth}).outputs[0], s.b.inputs['Normal'])
        return s.m


def board(T, col, axis, scuff='#DDBF90'):
    """Corrugated board: blotches, fibres, flecks, scuffed edges, and the ripple of the fluting under the skin."""
    q = Look(T, f'paper|{col}|{col}')
    worn = q.sum(q.node('Attribute', {}, attribute_name='worn').outputs['Fac'], q.ramp(q.noise(3.2, 5), .3, .7, -.45, .45))
    c = q.mix(q.ramp(worn, .45, .85, 0, .8), lin(col), lin(scuff))
    c = q.mix(1, c, q.ramp(q.noise(.28, 6), .3, .7, .90, 1.08), 'MULTIPLY')
    c = q.mix(1, c, q.ramp(q.noise(1.1, 4, (.8, 7, 7) if axis == 'X' else (7, .8, 7)), .3, .7, .94, 1.06), 'MULTIPLY')
    c = q.mix(1, c, q.ramp(q.noise(5.5, 2), .62, .72, 1, .78), 'MULTIPLY')
    x = q.node('SeparateXYZ', {0: q.at.outputs['Object']}).outputs[axis]
    wave = q.node('Math', {0: q.sum(x, 2 * PI / FLUTE, 'MULTIPLY')}, operation='SINE').outputs[0]
    h = q.sum(q.sum(wave, .30, 'MULTIPLY'), q.noise(6, 3))
    return q.done(c, .9, .1, h, .016)


def tape(T):
    """Paper tape: paler, a little shiny, with the seam showing through it as a soft line."""
    q = Look(T, 'paper|#CBAC7E|#CBAC7E')
    y = q.node('Math', {0: q.node('SeparateXYZ', {0: q.at.outputs['Object']}).outputs['Y']}, operation='ABSOLUTE').outputs[0]
    c = q.mix(q.ramp(y, .05, .22, .42, 0), lin('#CBAC7E'), lin('#7C5F3E'))
    c = q.mix(1, c, q.ramp(q.noise(.9, 4, (.5, 3, 1)), .3, .7, .94, 1.05), 'MULTIPLY')
    return q.done(c, .40, .40, q.noise(1.6, 3, (.45, 3.5, 1)), .035)


def plain(T, name, col, rough=.85, spec=.15, scale=5, depth=.012, pic=None):
    q = Look(T, name)
    c = lin(col) if pic is None else q.node('TexImage', {0: q.at.outputs['UV']}, image=pic, extension='EXTEND').outputs[0]
    c = q.mix(1, c, q.ramp(q.noise(.6, 4), .3, .7, .95, 1.05), 'MULTIPLY')
    return q.done(c, rough, spec, q.noise(scale, 4), depth)


def label(seed, w=7.0, h=4.7, px=44):
    """A delivery label: grey lines for the words and a plain pattern of bars."""
    r = random.Random(seed)
    im = Image.new('RGB', (int(w * px), int(h * px)), '#F1EFE8')
    d = ImageDraw.Draw(im)

    def bar(x, y, a, b, c):
        d.rectangle([x * px, y * px, (x + a) * px, (y + b) * px], fill=c)
    flip = r.random() < .5
    for j in range(3):
        bar(.4, .38 + .27 * j, r.uniform(1.1, 2.3), .12, '#A8A49C')
    bar(w - 1.55, .35, 1.15, .72, '#5D5953')
    bar(.25, 1.3, w - .5, .05, '#3A3733')
    for j in range(3):
        x = .5
        for _ in range(r.randint(2, 3)):
            n = r.uniform(.7, 1.6)
            bar(x, 1.56 + .40 * j, n, .20, '#77726A')
            x += n + .2
    y = 2.95
    bar(.25, y - .13, w - .5, .05, '#3A3733')
    x, end = (.5, w - 2.1) if flip else (.5, w - .5)
    while x < end:
        n = r.choice((.09, .09, .15, .24))
        bar(x, y + .12, n, 1.12, '#24211E')
        x += n + r.choice((.09, .12, .20))
    if flip:
        for j in range(4):
            bar(w - 1.75, y + .18 + .28 * j, r.uniform(.7, 1.3), .13, '#A8A49C')
    a = np.ones((im.height, im.width, 4), np.float32)
    a[..., :3] = np.asarray(im, np.float32)[::-1] / 255
    p = bpy.data.images.new('label', im.width, im.height)
    p.pixels.foreach_set(a.ravel())
    p.pack()
    return p


# ---- shapes ---------------------------------------------------------------
def skin(P, worn=None, uv=None, smooth=True):
    """A sheet through a grid of points in space. The front is where columns x rows points."""
    m, n = P.shape[:2]
    k = np.arange(m * n).reshape(m, n)
    F = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('skin')
    me.from_pydata(P.reshape(-1, 3).tolist(), [], F.tolist())
    me.polygons.foreach_set('use_smooth', np.full(len(F), smooth))
    if worn is not None:
        me.attributes.new('worn', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(worn, np.float32).ravel())
    if uv is not None:
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.reshape(-1, 2)[F.ravel()].astype(np.float32).ravel())
    me.update()
    return me


def grid(*a):
    return np.stack(np.broadcast_arrays(*a), -1).astype(float)


def rag(seed, a=.3):
    """A torn edge: long pulls, short bites, fibres."""
    r = random.Random(seed)
    L = []
    for step, k in ((1.8, 1), (.7, .5), (.28, .28)):
        x = [-12.]
        while x[-1] < 12:
            x.append(x[-1] + step * r.uniform(.35, 1.7))
        L.append((x, [a * k * r.uniform(-1, 1) for _ in x]))
    return lambda x: sum(np.interp(x, p, q) for p, q in L)


def tents(r, n, hw, hh, size, slope):
    """Dents with flat sides and straight edges."""
    K = []
    for _ in range(n):
        a, k = r.uniform(0, 6.28), r.choice((3, 3, 4))
        th = [a + 2 * PI * i / k + r.uniform(-.5, .5) for i in range(k)]
        K.append((r.uniform(-hw, hw), r.uniform(-hh, hh), [(math.cos(t), math.sin(t), r.uniform(*size)) for t in th], r.choice((-1, 1)) * r.uniform(*slope)))

    def f(x, y):
        z = np.zeros(np.broadcast(x, y).shape)
        for cx, cy, sides, s in K:
            z = z + s * np.maximum(0, np.minimum.reduce([d - (x - cx) * c - (y - cy) * q for c, q, d in sides]))
        return z
    return f


def wad(r, size, R1):
    """A sheet of packing paper screwed up: pleated every way, then whatever pokes out is folded back in."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x * size, y * size, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])

    def slice_(n, d):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=n * d, plane_no=n)
    for step, high in (((3, 6), 1.6), ((3, 6), 1.6), ((2, 4), 1.0), ((1.3, 3), .7), ((1.3, 3), .7)):
        t = r.uniform(0, PI)
        n, x = Vector((math.cos(t), math.sin(t), 0)), [-18.]
        while x[-1] < 18:
            x.append(x[-1] + r.uniform(*step))
        z = [r.uniform(.25, 1) * high * (1 if j % 2 else -1) for j in range(len(x))]
        reach = max(abs(v.co.dot(n)) for v in bm.verts)
        for q in x:
            if abs(q) < reach:
                slice_(n, q)
        for v in bm.verts:
            v.co.z += float(np.interp(v.co.dot(n), x, z))
    n = r.randint(32, 42)
    for i in range(n):
        v, q = Vector([r.gauss(0, 1) for _ in range(3)]).normalized(), 1 - i / (n - 1)
        d = (R1 + (size - R1) * q ** 1.4) * r.uniform(.86, 1.1)
        if max(p.co.dot(v) for p in bm.verts) > d:
            slice_(v, d)
            for p in bm.verts:
                p.co -= 2 * max(0, p.co.dot(v) - d) * v
    me = bpy.data.meshes.new('wad')
    bm.to_mesh(me)
    bm.free()
    return me


class Heap:
    """A height map of everything so far, so that foam lands on things and not in them."""
    def __init__(s, half=11.5, step=.25):
        s.half, s.step, s.n = half, step, int(2 * half / step)
        s.z = np.zeros((s.n, s.n))
        a = (np.arange(s.n) + .5) * step - half
        s.x, s.y = np.meshgrid(a, a)

    def add(s, P):
        P = P.reshape(-1, 3)
        i = ((P[:, :2] + s.half) / s.step).astype(int)
        ok = ((i >= 0) & (i < s.n)).all(1)
        np.maximum.at(s.z, (i[ok, 1], i[ok, 0]), P[ok, 2])

    def rest(s, x, y, r):
        d = r * r - (s.x - x) ** 2 - (s.y - y) ** 2
        ok = d > 0
        return float((s.z[ok] + np.sqrt(d[ok])).max()) if ok.any() else r

    def drop(s, x, y, th, r=.66, h=.78):
        """Where a piece comes to rest: the height of its middle, and how steeply it leans."""
        c, q = math.cos(th), math.sin(th)
        a, m, b = (s.rest(x + t * h * c, y + t * h * q, r) for t in (-1, 0, 1))
        k = max(-.8, min(.8, (b - a) / (2 * h)))
        return max(a + k * h, m, b - k * h), k

    def stamp(s, x, y, th, z, k, r=.66, h=.78):
        for t in np.linspace(-1, 1, 5) * h:
            d = r * r - (s.x - x - t * math.cos(th)) ** 2 - (s.y - y - t * math.sin(th)) ** 2
            ok = d > 0
            s.z[ok] = np.maximum(s.z[ok], z + k * t + np.sqrt(d[ok]))


class Flap:
    """A flap hinged on a rim. x runs along the hinge, q from the hinge (0) to the free edge (1)."""
    def __init__(s, rim, out, size, angle):
        s.rim, s.out, s.size, s.angle = rim, np.array([*out, 0.]), size, angle

    def __call__(s, x, q, off=0.):
        x, q = np.broadcast_arrays(np.asarray(x, float), np.asarray(q, float))
        P, up = s.rim(x), np.array([0, 0, 1.])
        for j in range(20):
            a = s.angle(x, q * (j + .5) / 20)[..., None]
            P = P + (q * s.size / 20)[..., None] * (np.sin(a) * up - np.cos(a) * s.out)
        a = s.angle(x, q)[..., None]
        return P + np.asarray(off)[..., None] * (np.sin(a) * s.out + np.cos(a) * up)


# ---- the parcel -----------------------------------------------------------
def setup(T):
    foam, q = [], np.linspace(0, 1, 13)
    t = .5 - .5 * np.cos(PI * q)
    for i in range(9):                       # loose fill: fat little S, C and 8 shapes
        r = random.Random(i)
        b, w = r.uniform(.25, .5) * r.choice((-1, 1)), r.uniform(.10, .26)
        y = b * (np.cos(2 * PI * (t - .5)) if i % 3 == 0 else .9 * np.sin(2 * PI * t) if i % 3 == 1 else 0 * t)
        fat = np.maximum(.03, (1 - abs(2 * t - 1) ** 2.6)) ** .5 * (1 - w * np.exp(-((t - .5) / .16) ** 2))
        foam.append(T.tube(list(zip((t - .5) * 2.8, y, 0 * t)), .68, 12, taper=lambda x, f=fat: float(np.interp(x, q, f))))
    kraft, inside = '#A98056', '#EFE9DC'       # brown outside, lined with white
    return dict(x=board(T, kraft, 'X'), y=board(T, kraft, 'Y'), ix=board(T, inside, 'X', '#B98B55'), iy=board(T, inside, 'Y', '#B98B55'), tape=tape(T), foam=foam,
                white=plain(T, 'paper|#F3F0E8|#F3F0E8', '#F3F0E8', .8, .2, 3.5, .05), ink=plain(T, 'paper|#4A3220|#4A3220', '#4A3220'),
                wrap=plain(T, 'paper|#D9B98C|#D9B98C', '#D9B98C', .85, .12, 4, .02), labels=[plain(T, 'paper|pic|pic', '#F1EFE8', .7, .2, 5, .006, label(i)) for i in range(7)])


def make(T, k, state, i, rnd, g):
    """Build one box inside the group g, its seam along x."""
    e = T.group((0, 0, 0), (0, 0, 0), 1, g)
    tone, warm = rnd.uniform(.90, 1.06), rnd.uniform(-.03, .03)
    body = []

    def put(me, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=1, thick=0, shade=1., P=None, own=0):
        o = T.put(me, mat, loc, rot, scale, e)
        t = own or tone * shade
        o.color = (own, own, own, 1) if own else (t * (1 + warm), t, t * (1 - warm), 1)
        if P is not None:
            body.append(np.asarray(P).reshape(-1, 3))
        return T.thick(o, thick, -1) if thick else o

    a = (sound if state == 'good' else crushed)(T, k, i, rnd, put)
    e.rotation_euler = (0, 0, a)
    P = np.concatenate(body)[:, :2] @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    c, fit = (P.min(0) + P.max(0)) / 2, min(1, .985 * CELL / max(P.max(0) - P.min(0)))
    e.location, e.scale = (-c[0] * fit, -c[1] * fit, 0), (fit,) * 3


def sound(T, k, i, rnd, put):
    """Square and shut. Returns how far it is turned on the table."""
    L, W, H = rnd.uniform(16.6, 18.4), rnd.uniform(12.6, 14.4), rnd.uniform(6.0, 7.2)
    if i % 5 == 3:
        L, W = rnd.uniform(14.6, 15.4), rnd.uniform(14.0, 14.8)
    swell, high = rnd.uniform(-.05, .16), {s: rnd.uniform(0, .12) for s in (-1, 1)}
    dent = tents(rnd, 6, L / 2, W / 2, (.8, 2.6), (.008, .03))

    def top(x, y):
        return H + swell * (1 - (2 * x / L) ** 2) * (1 - (2 * y / W) ** 2) + np.where(y > 0, high[1], high[-1]) * np.exp(-abs(y) / 1.6) + dent(x, y)

    # Two flaps, each one sheet with its wall, bent over the long edge. They stop a little short of the ends.
    end, gap, R = L / 2 - .18, rnd.uniform(.07, .15), .26
    wear = [rnd.uniform(.35, 1.1) for _ in range(6)]
    for s in (1, -1):
        x = np.linspace(-end, end, 70)[::-s][None]
        a = np.linspace(0, PI / 2, 7)
        y = np.concatenate([[W / 2] * 3, W / 2 - R + R * np.cos(a), np.linspace(W / 2 - R, gap, 17)[1:]])[:, None]
        z = np.concatenate([[0, H * .5, H - .8], H - R + R * np.sin(a), np.full(16, H)])[:, None]
        f = np.concatenate([[0, 0, 0], np.sin(a), np.ones(16)])[:, None]
        z = z + f * (top(x, s * np.minimum(y, W / 2 - R)) - H)
        over = np.maximum(0, W / 2 - R - y)
        far = end - abs(x)
        worn = np.maximum.reduce(np.broadcast_arrays(np.exp(-over / .16) * wear[0 if s > 0 else 1], np.exp(-far / .12) * wear[2 if s > 0 else 3], 1.2 * np.exp(-np.hypot(over, far) / .55) * wear[4]))
        P = grid(x, s * y, z)
        put(skin(P, worn), k['x'], thick=.24, P=P)
    put(T.box(L, W - .45, H - .30, .09), k['y'], shade=.96)

    # Tape along the seam and down both ends, sagging a little where the flaps meet.
    y0, t, w = rnd.uniform(-.25, .25), rnd.uniform(-.012, .012), rnd.uniform(3.8, 4.4)
    y = np.linspace(-w / 2, w / 2, 27)[None]
    n = 60
    x = np.concatenate([[-L / 2 - .02] * 2, np.linspace(-end, end, n), [L / 2 + .02] * 2])[:, None]
    yy = y0 + y + t * x
    z = np.concatenate([[H - 2.8, H - .27], np.zeros(n), [H - .27, H - 2.8]])[:, None]
    on = np.concatenate([[0, 0], np.ones(n), [0, 0]])[:, None]
    z = z + on * (top(x, yy) + .04 - .07 * np.exp(-(yy / .16) ** 2))
    P = grid(x, yy, z)
    put(skin(P.transpose(1, 0, 2)), k['tape'], P=P)
    if i % 4 == 1:                           # some are taped across the ends as well
        for s in (-1, 1):
            a = rnd.uniform(1.4, 2.2)
            x = np.concatenate([np.full(1, L / 2 + .02), np.linspace(end, end - a, 8)])[:, None]
            y = np.linspace(-W / 2 + .02, W / 2 - .02, 40)[None]
            z = np.concatenate([[H - .9], np.zeros(8)])[:, None] + (np.arange(9) > 0)[:, None] * (top(s * x, y) + .06)
            P = grid(s * x, y + .0 * x, z)
            put(skin(P if s > 0 else P[:, ::-1]), k['tape'], P=P)

    # The label, not quite square, and on some boxes a pair of printed arrows.
    sx, sy, a = rnd.choice((-1, 1)), rnd.choice((-1, 1)), rnd.uniform(-.07, .07) + (PI if rnd.random() < .3 else 0)
    lw, lh = 6.3 * (q := rnd.uniform(.92, 1.06)), 4.23 * q
    cx, cy = sx * (L / 2 - lw / 2 - rnd.uniform(.7, 1.5)), sy * (W / 2 - lh / 2 - rnd.uniform(.6, 1.1))
    u, v = np.meshgrid(np.linspace(-.5, .5, 22), np.linspace(-.5, .5, 16))
    x, y = cx + u * lw * math.cos(a) - v * lh * math.sin(a), cy + u * lw * math.sin(a) + v * lh * math.cos(a)
    edge = np.minimum(.5 - abs(u), .5 - abs(v))
    z = top(x, y) + .085 + .03 * np.exp(-edge / .05) + rnd.uniform(0, .35) * np.maximum(0, u + v - .72) * 3
    put(skin(grid(x, y, z), uv=grid(u + .5, v + .5)), k['labels'][i % 7], own=rnd.uniform(.94, 1.03))
    if i % 4 in (0, 2, 3) and i != 4:
        s = rnd.uniform(.85, 1.05)
        ax, ay = -sx * (L / 2 - rnd.uniform(1.6, 2.2)), -sy * (W / 2 - rnd.uniform(1.5, 1.9))
        for j in (-1, 1):
            q = np.array([(-.16, -.8), (.16, -.8), (.16, .1), (.42, .1), (0, .72), (-.42, .1), (-.16, .1)]) * s + (j * .52 * s, 0)
            q = q * (1, sy * -1) + (ax, ay)
            put(T.mesh([(a, b, float(top(np.array(a), np.array(b))) + .03) for a, b in q], [tuple(range(7))], 'arrow', False), k['ink'])
        q = np.array([(-1, -1.02), (1, -1.02), (1, -.92), (-1, -.92)]) * s * (1, -sy) + (ax, ay)
        put(T.mesh([(a, b, float(top(np.array(a), np.array(b))) + .03) for a, b in q], [(0, 1, 2, 3)], 'arrow', False), k['ink'])
    return rnd.uniform(-.16, .16)


def crushed(T, k, i, rnd, put):
    """One corner stove in, the lid burst, the packing everywhere. Returns how far it is turned on the table."""
    L, W, H = rnd.uniform(13.4, 14.4), rnd.uniform(10.4, 11.2), rnd.uniform(3.4, 4.1)
    turn = rnd.uniform(-.16, .16) + (0, PI, PI / 2, -PI / 2)[i % 4]
    # The blow came from the sunny side, so the light falls into the dent and on to the packing.
    sunny = lambda x, y: -.79 * (x * math.cos(turn) - y * math.sin(turn)) + .62 * (x * math.sin(turn) + y * math.cos(turn)) > 0
    cy, lit = (1 if sunny(0, 1) else -1), (1 if sunny(1, 0) else -1)
    cx = -lit if i % 5 == 3 else lit
    Rc, D, drop = rnd.uniform(6.4, 7.6), rnd.uniform(4.2, 5.2), rnd.uniform(1.3, 2.0)
    rack = rnd.uniform(-.6, .6), rnd.uniform(-.5, .5), rnd.uniform(-.05, .05)

    def shove(x, y, f):
        """Where the blow left a point of the box; f is its height, from 0 at the table to 1 at the rim."""
        near = np.maximum(0, 1 - (abs(x - cx * L / 2) + abs(y - cy * W / 2)) / Rc)
        h = near * np.interp(f, [0, .3, .62, 1], [.05, -.10, .62, 1])
        return grid(x - cx * D * .78 * h + f * (rack[0] - rack[2] * y), y - cy * D * .66 * h + f * (rack[1] + rack[2] * x), H * f - drop * near * f ** 1.5)

    # Walls. The two that took the blow lean in and are full of creases.
    heap = Heap()
    for ox, oy, n in ((0, 1, L), (0, -1, L), (1, 0, W), (-1, 0, W)):
        hit = (ox, oy) in ((cx, 0), (0, cy))
        f = np.linspace(0, 1, 14 if hit else 6)[:, None]
        t = np.linspace(-n / 2, n / 2, 72 if hit else 24)[None] * (-1 if oy > 0 or ox < 0 else 1)
        P = shove(t if oy else np.full_like(t, ox * L / 2), t if ox else np.full_like(t, oy * W / 2), f + 0 * t)
        worn = .9 * np.exp(-(1 - f - 0 * t) / .05)
        if hit:
            far = n / 2 - t * (cx if oy else cy)               # how far along the wall from the broken corner
            here = np.clip(1.5 - 1.5 * far / Rc, 0, 1) * np.clip(far / .7, .25, 1) * np.clip(f * 6, 0, 1)
            d = tents(rnd, 18, n / 2, H / 2, (.7, 2.2), (.15, .42))(t + 0 * f, f * H - H / 2) * here
            P += d[..., None] * np.array([ox, oy, .8]) * .75
            bent = abs(np.diff(d, 2, 1, prepend=d[:, :1], append=d[:, -1:])) + abs(np.diff(d, 2, 0, prepend=d[:1], append=d[-1:]))
            worn = np.maximum(worn, np.clip(bent * 5, 0, .75))
        put(skin(P, worn, smooth=False), k['x' if oy else 'y'], thick=THICK, shade=.97, P=P)
        N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
        N /= np.linalg.norm(N, axis=2, keepdims=True)
        put(skin((P - N * (THICK + .03))[P.shape[0] // 3:]), k['ix' if oy else 'iy'], own=.9)
        heap.add(np.concatenate([P.reshape(-1, 3), ((P[:, 1:] + P[:, :-1]) / 2).reshape(-1, 3)]))

    def flap(side, size, angle, lo, hi, ripped=None, peel=None, columns=54):
        """Two liners with the fluting between them. ripped(x) says how far back the outer liner has torn off,
        peel(q) how far the inner one has torn off at the broken end (the end nearer the blow)."""
        ox, oy = side
        rim = lambda t: shove(t if oy else np.full_like(t, ox * L / 2), t if ox else np.full_like(t, oy * W / 2), np.ones_like(t))
        F, kink = Flap(rim, side, size, angle), tents(rnd, 11, L / 2, size * .6, (.9, 3.2), (.08, .22))

        def on(x, q, off):
            P = F(x, q, off + kink(x, q * size - size / 2) * np.minimum(1, q * 4))
            P[..., 2] = np.maximum(P[..., 2], THICK / 2 + .03 - off)
            return P
        flip = -1 if oy > 0 or ox < 0 else 1
        ax = 'x' if oy else 'y'
        u = np.linspace(0, 1, columns)[::flip][None]
        q = np.linspace(0, 1, 20)[:, None]
        span = lambda u, q: lo(q) + (hi(q) - lo(q)) * u
        x = span(u, q)
        cut = 1 - (ripped(x[-1:]) if ripped else 0)
        qq = q * cut
        near = np.minimum(np.minimum(cut - qq, 1) * size, np.minimum(abs(x - lo(q)), abs(x - hi(q))))
        P = on(x, qq, THICK / 2)
        put(skin(P[::-1], (np.exp(-near / .12) * .9)[::-1]), k[ax], P=P)
        if peel:
            a, z = (lo, lambda q: hi(q) - peel(q)) if cx > 0 else (lambda q: lo(q) + peel(q), hi)
            v = np.linspace(0, 1, 26)[::flip][None]
            y = hi(q) - peel(q) * v if cx > 0 else lo(q) + peel(q) * (1 - v)
            y = np.sort(y, 1)[:, ::flip]
            put(skin(on(y, q, np.arcsin(np.sin(2 * PI * y / FLUTE)) / (PI / 2) * (THICK / 2 - .03)), np.full(y.shape, .62)), k[ax])
            x = a(q) + (z(q) - a(q)) * u
            near = np.minimum((1 - q) * size, abs(x - (z(q) if cx > 0 else a(q))))
        else:
            near = (1 - q + 0 * x) * size
        P = on(x, q, -THICK / 2)
        put(skin(P, np.exp(-near / .14) * .9), k['i' + ax], P=P)
        v = np.linspace(0, 1, 50)[:, None]
        heap.add(on(span(np.linspace(0, 1, 110)[None], v), v, THICK / 2))
        n = int(abs(float(hi(np.zeros((1, 1)))[0, 0] - lo(np.zeros((1, 1)))[0, 0])) / FLUTE * 7)
        x = span(np.linspace(0, 1, n)[::flip][None], np.ones((1, 1)))
        c = 1 - (ripped(x) if ripped else 0) - .05
        q = c + (1 - c) * np.linspace(0, 1, 7)[:, None]
        tri = np.arcsin(np.sin(2 * PI * x / FLUTE)) / (PI / 2)
        put(skin(on(x, q, (tri + 0 * q) * (THICK / 2 - .02))[::-1], np.full((7, n), .75)), k[ax], shade=1.02)
        return on

    size = W / 2 + .1
    # The flap on the shady side: caved in, buckled across, its edge bent up, still carrying the label and its share of the tape.
    a0, tw, bend, qc, m = rnd.uniform(.16, .46) + (.4 if i % 4 == 2 else 0), rnd.uniform(-.25, .25), rnd.uniform(-.70, -.35), rnd.uniform(.38, .56), rnd.uniform(-.35, .35)
    flip, qf, mf = rnd.uniform(.5, 1.1), rnd.uniform(.78, .86), rnd.uniform(-.25, .25)
    shut = lambda x, q: a0 + tw * x / L + bend / (1 + np.exp(-(q - qc - m * x / L) / .025)) + flip / (1 + np.exp(-(q - qf - mf * x / L) / .02)) + .05 * np.sin(x * .8 + q * 5)
    torn, mid, wide = rag(rnd.random(), .10), cx * rnd.uniform(1.5, 4), rnd.uniform(2.4, 3.6)
    rip = lambda x: np.clip(.42 * np.clip(1.25 - abs(x - mid) / wide, 0, 1) ** .6 + torn(x), 0, .55) * (abs(x - mid) < wide * 1.25)
    e1, e2 = -L / 2 + .15, L / 2 - .15
    F = flap((0, -cy), size, shut, lambda q: e1 + 0 * q, lambda q: e2 + 0 * q, rip)
    r = rag(rnd.random(), .5)
    x0, x1 = sorted((-cx * (L / 2 - .15), mid - cx * wide * 1.2))
    u, v = np.linspace(x0, x1, 60)[None], np.linspace(0, 1, 16)[:, None]
    past = v * (2.0 + 1.2 + r(u)) / size + 1 - 2.0 / size
    P = F(u, np.minimum(past, 1), .18)
    over = np.maximum(0, past - 1) * size
    a = shut(u, np.ones_like(u))[..., None] - .35 * over[..., None]
    P = P + over[..., None] * (np.sin(a) * np.array([0, 0, 1.]) + np.cos(a) * np.array([0, cy, 0]))
    put(skin(P if cy > 0 else P[:, ::-1]), k['tape'])
    lw, lh = 6.4, 4.3
    sx = -cx * rnd.uniform(1.2, L / 2 - lw / 2 - .8)
    u, v = np.meshgrid(np.linspace(-.5, .5, 30), np.linspace(-.5, .5, 24))
    c, s = math.cos(t := rnd.uniform(-.1, .1)), math.sin(t)
    q = .47 + (v * lh * c + u * lw * s) / size * .98
    P = card = F(sx + u * lw * c - v * lh * s, np.clip(q, .02, .985), .23)
    put(skin(P if cy > 0 else P[:, ::-1], uv=grid(u + .5, v + .5) if cy > 0 else grid(.5 + u, .5 - v)[:, ::-1]), k['labels'][(i + 3) % 7], own=rnd.uniform(.94, 1.03))

    # The flap on the sunny side: thrown right back, and ripped off short of the crushed corner.
    b0, b1, r = rnd.uniform(2.75, 3.35), rnd.uniform(-.25, .25), rag(rnd.random(), .55)
    c0, c1, c2 = rnd.uniform(-.85, -.35), rnd.uniform(.40, .62), rnd.choice((-1, 1)) * rnd.uniform(.2, .7)
    back = lambda x, q: b0 + b1 * x / L + .30 * q + .07 * np.sin(x * .7 + 4 * q) + c0 / (1 + np.exp(-(q - c1 - c2 * (x + cx * 2) / L) / .02))
    left = cx * (L / 2 - Rc * rnd.uniform(.55, .85))
    stop = lambda q: left + r(q * size) - cx * 1.6 * q
    side = lambda q: -cx * (L / 2 - .15) + 0 * q
    wide, r = rnd.uniform(.5, 1.0), rag(rnd.random(), .5)
    flap((0, cy), size * rnd.uniform(.74, .92), back, *((side, stop) if cx > 0 else (stop, side)), peel=lambda q: np.maximum(.12, wide + r(q * size + 5)))
    # The two end flaps: one knocked flat outwards, one bent back over the wall.
    y1, y2 = -W / 2 + .2, W / 2 - .2
    for s, a, part in ((lit, rnd.uniform(2.7, 3.4), rnd.uniform(.44, .56)), (-lit, rnd.uniform(1.9, 2.5), rnd.uniform(.46, .60))):
        w, c0, c1, c2 = rnd.uniform(-.25, .25), rnd.uniform(-.7, .5), rnd.uniform(.35, .6), rnd.choice((-1, 1)) * rnd.uniform(.2, .8)
        g = lambda y, q, a=a, w=w, c0=c0, c1=c1, c2=c2: a + w * y / W + .10 * np.sin(y + q * 3) + c0 / (1 + np.exp(-(q - c1 - c2 * y / W) / .03))
        cutoff = lambda q, s=s: (.6 * Rc + 1.2 * q) if s == cx else 0 * q
        flap((s, 0), size * part, g, lambda q: y1 + (cutoff(q) if cy < 0 else 0 * q), lambda q: y2 - (cutoff(q) if cy > 0 else 0 * q), columns=36)

    # What was inside: foam to the brim (one lumpy surface, with loose pieces on top) and a wad of packing paper.
    put(T.box(L - .8 - D, W - .8 - D, H - 2.2, .05), k['x'], (-cx * D / 2, -cy * D / 2, 0), shade=.45)
    fine = Heap(8, .2)
    for _ in range(150):
        fine.stamp(rnd.uniform(-L / 2, L / 2), rnd.uniform(-W / 2, W / 2), rnd.uniform(0, 6.28), H - rnd.uniform(1.0, 1.9), rnd.uniform(-.25, .25))
    m, n, o = int(L / 2 / .2) - 2, int(W / 2 / .2) - 2, fine.n // 2
    ok = np.s_[o - n:o + n, o - m:o + m]
    x, y, z = fine.x[ok], fine.y[ok], np.maximum(fine.z[ok], H - 2)
    P = shove(x, y, np.full_like(x, .8))
    P[..., 2] += z - .8 * H
    put(skin(P), k['white'], own=.98)
    heap.add(P)
    heap.add(P + (.1, .1, 0))
    me = wad(rnd, 10, rnd.uniform(2.3, 2.7))
    at, sc = (-cx * rnd.uniform(2.6, 3.8), cy * rnd.uniform(2.5, 3.1), H - .4), (1.1, .92, .72)
    put(me, k['wrap'], at, scale=sc, own=rnd.uniform(.93, 1.04))
    P = np.array([v.co for v in me.vertices]) * sc + at
    tri = np.array([p.vertices[:3] for p in me.polygons])
    heap.add(np.concatenate([P, P[tri].mean(1)] + [P[tri[:, 0]] * (1 - q) + P[tri[:, j]] * q for q in (.33, .66) for j in (1, 2)]))
    card = card.reshape(-1, 3)[::7, :2]

    def pour(n, where, tries, lid):
        """Let n pieces fall one by one, each into the lowest of a few likely spots, mostly clear of the label and the broken corner."""
        for _ in range(n):
            best = None
            for _ in range(tries):
                (x, y), th = where(), rnd.uniform(0, 6.28)
                a, b = L / 2 - cx * x, W / 2 - cy * y
                if (np.hypot(*(card - (x, y)).T).min() < .7 or min(a, b) > -.5 and a + b < .95 * Rc) and rnd.random() < .9:
                    continue
                z, lean = heap.drop(x, y, th)
                if z < lid and (best is None or z < best[0]):
                    best = z, x, y, th, lean
            if best:
                z, x, y, th, lean = best
                heap.stamp(x, y, th, z, lean)
                put(rnd.choice(k['foam']), k['white'], (x, y, z), (rnd.uniform(-.3, .3), -math.atan(lean), th), rnd.uniform(.92, 1.06), own=rnd.uniform(.95, 1.04),
                    P=[(x - .9, y - .9, 0), (x + .9, y + .9, z)])
    pour(rnd.randint(25, 30), lambda: (rnd.uniform(-L / 2 + .6, L / 2 - .6), cy * rnd.uniform(-W / 2 + 3.6, W / 2 + 1.8)), 3, H + 2.4)
    pour(2, lambda: (rnd.uniform(-L / 2 + .6, L / 2 - .6), cy * rnd.uniform(-W / 2 + 1, 0)), 3, H + 2.4)
    kx, ky = cx * L / 2, cy * W / 2

    def fan():
        """Somewhere on the table on either side of the broken corner, mostly not where it would keep the light off it."""
        while True:
            x, y = rnd.uniform(-6.5, 3.0), rnd.uniform(-6.0, 4.2)
            if (x > .7 or y > .7) and (min(x, y) < -1.6 or rnd.random() < .12):
                return kx + cx * x, ky + cy * y
    pour(rnd.randint(17, 20), fan, 6, H + 1)
    pour(rnd.randint(4, 6), lambda: (rnd.uniform(-L / 2 - 1, L / 2 + 1), -cy * (W / 2 + rnd.uniform(1.2, 3.0))), 2, 1.5)      # a few rolled round the back
    for _ in range(rnd.randint(6, 10)):                            # splinters of board
        (x, y), s = fan(), rnd.uniform(.2, .55)
        V = [(s * rnd.uniform(.4, 1.3) * math.cos(1.257 * j), s * rnd.uniform(.4, 1.1) * math.sin(1.257 * j), 0) for j in range(5)]
        z = float(heap.z[int((y + heap.half) / heap.step), int((x + heap.half) / heap.step)])
        if z < .3:
            o = put(T.mesh(V, [(0, 1, 2, 3, 4)], 'chip', False), k['x'], (x, y, .03), (0, 0, rnd.uniform(0, 6)))
            T.thick(o, .1, 1)
    return turn

# SPDX-License-Identifier: GPL-3.0-or-later
"""Letters in cream envelopes. Sealed with red wax, or ripped open along the top with the letter half out."""
import math
import random

import bpy
import numpy as np
from PIL import Image, ImageDraw

from table import PI, lin, wobble

ONE, MANY = 'envelope', 'envelopes'
CELL = 19.5                                  # centimetres from one envelope to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'sealed', 'bad': 'opened'}
TABLE = 'moss'
SAYS = 'Meant for one person. Once it is open it cannot be shut again.'
GOOD_FOR = ['secrets', 'private data', 'messages', 'anything read by the wrong person']


# ---- paper ----------------------------------------------------------------
def paper(T, front, back=None, rough=.86, spec=.15, mottle=.05, bump=.12, bscale=5, through=.08):
    """Paper with two sides, each a colour or a picture. The object colour tints one whole envelope at once.
    Where the mesh says 'torn' (1 at a tear, 0 a few millimetres in) the pale fibres show."""
    back = back or front
    m, nt, b = T._new('|'.join(['paper'] + [c if isinstance(c, str) else 'pic' for c in (front, back)]))
    L = nt.links

    def node(kind, inputs, **props):
        n = nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in inputs.items():
            if isinstance(v, bpy.types.NodeSocket):
                L.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def mix(f, p, q, how='MIX'):
        return node('Mix', {0: f, 6: p, 7: q}, data_type='RGBA', blend_type=how).outputs[2]

    def ramp(v, a, z, lo, hi):
        return node('MapRange', {'Value': v, 'From Min': a, 'From Max': z, 'To Min': lo, 'To Max': hi}).outputs[0]
    at = node('TexCoord', {})
    side = [lin(c) if isinstance(c, str) else node('TexImage', {0: at.outputs['UV']}, image=c, extension='EXTEND').outputs[0]
            for c in (front, back)]
    c = mix(node('NewGeometry', {}).outputs['Backfacing'], *side)
    fine = node('TexNoise', {'Vector': at.outputs['Object'], 'Scale': 5, 'Detail': 3}).outputs[0]
    torn = node('Math', {0: node('Attribute', {}, attribute_name='torn').outputs['Fac'], 1: node('Math', {0: fine, 1: .5}, operation='SUBTRACT').outputs[0]}).outputs[0]
    c = mix(ramp(torn, .35, .65, 0, 1), c, lin('#F3EDDD'))
    blot = node('TexNoise', {'Vector': at.outputs['Object'], 'Scale': .45, 'Detail': 6}).outputs[0]
    c = mix(1, c, ramp(blot, .3, .7, 1 - mottle, 1 + mottle), 'MULTIPLY')
    c = mix(1, c, node('ObjectInfo', {}).outputs['Color'], 'MULTIPLY')
    L.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = rough, spec
    tooth = node('TexNoise', {'Vector': at.outputs['Object'], 'Scale': bscale, 'Detail': 4}).outputs[0]
    n = node('Bump', {'Strength': bump, 'Distance': .05, 'Height': tooth}).outputs[0]
    L.new(n, b.inputs['Normal'])
    t = node('BsdfTranslucent', {'Color': c, 'Normal': n})
    L.new(node('MixShader', {0: through, 1: b.outputs[0], 2: t.outputs[0]}).outputs[0], nt.nodes['Material Output'].inputs[0])
    return m


def picture(name, im):
    """A PIL picture as a Blender one."""
    a = np.ones((im.height, im.width, 4), np.float32)
    a[..., :3] = np.asarray(im.convert('RGB'), np.float32)[::-1] / 255
    p = bpy.data.images.new(name, im.width, im.height)
    p.pixels.foreach_set(a.ravel())
    p.pack()
    return p


def skin(X, Y, Z, torn=None, uv=None):
    """A sheet through a grid of points. Rows run along x, so the front faces up."""
    m, n = X.shape
    k = np.arange(m * n).reshape(m, n)
    F = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('skin')
    me.from_pydata(np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), [], F.tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if torn is not None:
        me.attributes.new('torn', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(torn, np.float32).ravel())
    if uv is not None:
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack(uv, -1).reshape(-1, 2)[F.ravel()].astype(np.float32).ravel())
    me.update()
    return me


def columns(xs, lo, hi, n, crowd=1.8):
    """Points between two curves, one column for each x. Rows crowd together towards hi."""
    q = 1 - (1 - np.linspace(0, 1, n)) ** crowd
    return np.repeat(xs[None], n, 0), lo + (hi - lo) * q[:, None]


def rag(seed, a=.32):
    """A torn edge: long pulls, short bites and single fibres, none of them regular."""
    r = random.Random(seed)
    L = []
    for step, k in ((2.2, 1), (.7, .45), (.24, .20), (.10, .10)):
        x = [-12.]
        while x[-1] < 12:
            x.append(x[-1] + step * r.uniform(.35, 1.7))
        L.append((x, [a * k * r.uniform(-1, 1) for _ in x]))
    return lambda x: sum(np.interp(x, p, q) for p, q in L)


def tents(r, n, hw, hh, size, slope):
    """Creases: flat-sided dents added up, so every crease is short and straight."""
    K = []
    for _ in range(n):
        a, k = r.uniform(0, 6.28), r.choice((3, 3, 4))
        th = [a + 2 * PI * i / k + r.uniform(-.5, .5) for i in range(k)]
        K.append((r.uniform(-hw, hw), r.uniform(-hh, hh), [(math.cos(t), math.sin(t), r.uniform(*size)) for t in th], r.choice((-1, 1)) * r.uniform(*slope)))
    def f(x, y):
        z = np.zeros_like(x)
        for cx, cy, sides, s in K:
            z += s * np.maximum(0, np.minimum.reduce([d - (x - cx) * c - (y - cy) * q for c, q, d in sides]))
        return z
    return f


def letter(seed, w, h, px=46):
    """Blue-lined paper with a page of joined-up handwriting nobody can read."""
    r = random.Random(seed)
    im = Image.new('RGB', (int(w * px), int(h * px)), '#F3F0E8')
    d = ImageDraw.Draw(im)
    d.line([(1.7 * px, 0), (1.7 * px, h * px)], fill='#D3A09A', width=4)
    y, k = .95, 0
    while y < h:
        d.line([(0, y * px), (w * px, y * px)], fill='#94AFD0', width=4)
        x, end = 2.1 + (k % 5 == 0) * 1.1, w - (r.uniform(.5, 1.3) if k % 5 != 4 else r.uniform(3, 7))
        while x < end:
            n, p, q = r.uniform(.6, 2.0), r.uniform(0, 6), r.uniform(.19, .25)
            tall = [r.uniform(0, n) for _ in range(int(n * 1.3) + 1)]
            pts = []
            for i in range(int(n / .025)):
                t = i * .025
                up = .11 + .09 * math.sin(2 * PI * t / q + p) + sum(.26 * math.exp(-((t - s) / .05) ** 2) for s in tall)
                pts.append(((x + t + .05 * math.cos(2 * PI * t / q + p)) * px, (y - up) * px))
            d.line(pts, fill='#5B6A8F', width=2)
            x += n + r.uniform(.22, .38)
        y += .85
        k += 1
    return picture('letter', im)


# ---- wax ------------------------------------------------------------------
def stamp(seed, R0):
    """A blob of wax with a plain ring pressed into it: its outline and its height."""
    f, r = wobble(seed, ((2, .06), (3, .09), (5, .06), (8, .03))), random.Random(seed)
    ox, oy = r.uniform(-.10, .10), r.uniform(-.10, .10)
    out = np.vectorize(lambda th: R0 * (1 + f(th)))
    def height(x, y):
        q = np.hypot(x, y) / out(np.arctan2(y, x))
        p = np.hypot(x - ox, y - oy) / R0
        lip = .36 * np.sqrt(np.clip(1 - q ** 3.4, 0, 1))
        low = .13 + .10 * np.exp(-((p - .44) / .055) ** 2)
        s = np.clip((p - .60) / .11, 0, 1)
        s = s * s * (3 - 2 * s)
        return low * (1 - s) + lip * s
    return out, height


def seal(seed, R0):
    out, height = stamp(seed, R0)
    q, th = np.linspace(.001, 1, 34)[::-1, None], np.linspace(0, 2 * PI, 91)[None]
    r = q * out(th)
    x, y = r * np.cos(th), r * np.sin(th)
    return skin(x, y, height(x, y))


def snapped(seed, R0):
    """The same seal in two halves, along a crooked break."""
    out, height = stamp(seed, R0)
    r = random.Random(seed + 77)
    t = np.linspace(-1, 1, 61)
    zig = np.interp(t, np.linspace(-1, 1, 11), [r.uniform(-.24, .24) for _ in range(11)])
    halves = []
    for s in (1, -1):
        far = np.zeros_like(t)
        lim = R0 * .985
        for i, a in enumerate(t * lim):
            b = np.linspace(0, R0 * 1.5, 160)
            ok = np.hypot(a, b) <= out(np.arctan2(s * b, np.full_like(b, a)))
            far[i] = b[ok].max() if ok.any() else 0
        near = np.minimum(zig * s, far)                       # the break, seen from this half
        v = np.concatenate([[0, 0], np.linspace(0, 1, 22)[1:]])[:, None]
        x, y = np.repeat((t * lim)[None], len(v), 0), s * (near + (far - near) * v)
        z = height(x, y)
        z[0] = 0
        halves.append(skin(*(a[::s] for a in (x, y, z))))
    return halves


# ---- the envelope ---------------------------------------------------------
def soft(x, r, h):                           # a V with a rounded point: 0 in the middle, 1 at the sides
    return (np.sqrt(x * x + r * r) - r) / (math.sqrt(h * h + r * r) - r)


def unsoft(q, r, h):
    return np.sqrt(np.maximum(0, (r + q * (math.sqrt(h * h + r * r) - r)) ** 2 - r * r))


def bend(d, R=.20):                          # paper folded over an edge: 0 on the edge, 1 a little way in
    return np.sqrt(np.clip(1 - (1 - np.clip(d / R, 0, 1)) ** 2, 0, 1))


def setup(T):
    cream, inside = '#E6CC98', '#3C5075'
    pics = [letter(i, 13.6, 10.2) for i in range(4)]
    return dict(cream=paper(T, cream, inside), lining=paper(T, inside, cream), cream2=paper(T, cream, cream),
                sheets=[paper(T, p, '#F3F0E8', bump=.06, through=.14) for p in pics],
                wax=T.mat('#921E1E', rough=.40, spec=.42, var=.05, hue=.004, mottle=.06, mscale=1.5, bump=.12, bscale=4))


def make(T, k, state, i, rnd, g):
    """Build one envelope, flap side up, inside the group g."""
    bad = state == 'bad'
    hw, hh = rnd.uniform(7.35, 7.95), rnd.uniform(5.05, 5.6)
    e = T.group((0, 0, 0), (0, 0, rnd.uniform(-.12, .12) if bad else rnd.uniform(-.36, .36)), 1, g)
    tone, warm = rnd.uniform(.90, 1.05), rnd.uniform(-.035, .035)
    tint = (tone * (1 + warm), tone, tone * (1 - warm), 1)

    def put(me, mat, loc=(0, 0, 0), rot=(0, 0, 0), thick=0):
        o = T.put(me, mat, loc, rot, parent=e)
        o.color = tint
        return T.thick(o, thick) if thick else o

    al, bow = rnd.uniform(-.7, .7), rnd.uniform(.22, .5)
    dent = tents(rnd, 16 if bad else 7, hw, hh, (.8, 3), (.03, .09) if bad else (.008, .028))
    def base(x, y):
        x, y = np.clip(x, -hw, hw), np.clip(y, -hh, hh)
        return .02 + bow * ((x * math.cos(al) + y * math.sin(al)) / hw) ** 2
    def top(x, y):
        return base(x, y) + .13 + .62 * np.clip(1 - (x / hw) ** 2, 0, 1) * np.clip(1 - (y / hh) ** 2, 0, 1) + dent(x, y) * bend(hw - abs(x), 1.5) * bend(hh - abs(y), 1.5)

    # Where the rip runs: a height for every x, deeper towards one end.
    way = rnd.choice((-1, 1))
    slant = lambda x: .5 + .5 * way * np.asarray(x) / hw
    r1, r2, r3 = rag(rnd.random()), rag(rnd.random(), .22), rag(rnd.random(), .3)
    rip = lambda x: hh - .75 - 1.5 * slant(x) ** 1.3 - r1(x)
    never = lambda x: np.full_like(x, 99.)
    cut = (lambda x: hh - .55 - 1.5 * slant(x) ** 1.3 - r3(x)) if bad else never

    # The back panel. Its inside is lined in blue, and only a torn envelope shows it.
    xs = np.linspace(-hw, hw, 130 if bad else 40)
    X, Y = columns(xs, np.full_like(xs, -hh), np.minimum(hh, hh - .12 - np.maximum(-.1, r2(xs) + .08)) if bad else np.full_like(xs, hh), 24)
    put(skin(X, Y, base(X, Y), np.clip(1 - (Y[-1] - Y) / .30, 0, 1) if bad else None), k['lining'])

    # Two side flaps, then the bottom one, then the top one, as an envelope is folded.
    ds, rs = hw * rnd.uniform(.80, .92), rnd.uniform(.5, 1.6)
    for s in (-1, 1):
        q = np.linspace(0, 1, 70 if bad else 30)[::s]
        xs = s * (hw - ds * (q if s > 0 else q))
        h = unsoft(1 - q, rs, hh)
        order = np.argsort(xs)
        xs, h = xs[order], h[order]
        hi = np.minimum(h, cut(xs))
        X, Y = columns(xs, -h, hi, 22)
        gap = np.exp(-(cut(X) - Y) / .9) * .35 if bad else 0
        Z = base(X, Y) + (top(X, Y) - base(X, Y)) * bend(hw - abs(X)) + gap
        torn = np.clip(1 - (cut(X) - Y) / .30, 0, 1) if bad else None
        put(skin(X, Y, Z, torn), k['cream'], thick=.03)
    db, rb = hh * rnd.uniform(1.0, 1.14), rnd.uniform(.5, 1.5)
    xs = np.linspace(-hw, hw, 60)
    hi = -hh + db * (1 - soft(xs, rb, hw))
    X, Y = columns(xs, np.full_like(xs, -hh), hi, 24, 1)
    up = rnd.uniform(.03, .09) * np.exp(-(hi - Y) / .6)
    put(skin(X, Y, base(X, Y) + (top(X, Y) + .05 + up - base(X, Y)) * bend(Y + hh)), k['cream'], thick=.03)

    dt, rt = hh * rnd.uniform(1.06, 1.30), rnd.uniform(.5, 1.7)
    low = lambda x: hh - dt * (1 - soft(x, rt, hw))
    tip = float(low(np.zeros(1))[0])
    lift = rnd.uniform(.14, .26), rnd.uniform(.14, .26)
    side = lambda x: np.where(x < 0, *lift) * np.clip(4 * abs(x / hw) * (1 - abs(x / hw)), 0, 1)
    if not bad:
        X, Y = columns(xs, low(xs), np.full_like(xs, hh), 30)
        Z = top(X, Y) + .10 + side(X) * np.exp(-(Y - low(X)) / .8)
        put(skin(X, Y, base(X, Y) + (Z - base(X, Y)) * bend(hh - Y)), k['cream'], thick=.035)
        sx, sy = rnd.uniform(-.25, .25), tip + rnd.uniform(.45, .75)
        z = float(top(np.array([sx]), np.array([sy]))[0]) + .10
        put(seal(rnd.randrange(999), rnd.uniform(1.42, 1.68)), k['wax'], (sx, sy, z), (0, 0, rnd.uniform(0, 6.28)))
        return

    # The torn flap: loose at the top now, so it rolls back and shows the lining.
    xs = np.linspace(-hw, hw, 170)
    hi = np.maximum(low(xs), rip(xs))
    X, Y = columns(xs, low(xs), hi, 40, 1.4)
    roll = .60 + .34 * slant(X) + .08 * np.sin(X * .9 + rnd.uniform(0, 6))
    start = rip(X) - roll * (rnd.uniform(2.3, 2.7) + .55 * slant(X))
    s = np.maximum(0, Y - start)
    a = s / roll
    torn = np.clip(1 - (hi - Y) / .32, 0, 1) * (hi > low(xs) + .02)
    Z = top(X, np.minimum(Y, start)) + .10 + side(X) * np.exp(-(Y - low(X)) / .8) + roll * (1 - np.cos(a))
    put(skin(X, np.where(s > 0, start + roll * np.sin(a), Y), Z, torn), k['cream'])

    # The letter, half out.
    lw, ll = 2 * hw - rnd.uniform(1.9, 2.4), 10.2
    pull, turn = rnd.uniform(6.6, 7.3), -way * rnd.uniform(.05, .16)
    crease, high = rnd.uniform(-.2, .9), rnd.uniform(.85, 1.25)  # folded in three, and the middle fold still stands up
    skew, sag = rnd.uniform(-.03, .03), tents(rnd, 9, lw / 2, ll / 2, (1.2, 3.5), (.015, .05))
    u, v = np.meshgrid(np.linspace(-.5, .5, 50), np.linspace(-.5, .5, 56))
    for under in (1, 0):                                         # two sheets, fanned from the mouth of the envelope
        lx, ly = u * lw, v * ll
        t = turn + under * way * rnd.uniform(.15, .23)
        c, q, r = math.cos(t), math.sin(t), ly + ll / 2 - .8
        X, Y = c * lx - q * r, q * lx + c * r + pull + .3 - ll / 2 + under * rnd.uniform(-.5, .3)
        out = np.clip((Y - hh + 1) / 2, 0, 1)
        Z = base(X, Y) + .05 + (0 if under else .04) + sag(lx, ly) * out
        if not under:
            q = ly - crease - skew * lx
            Z += high * np.maximum(0, 1 - np.where(q < 0, -q / 2.6, q / (ll / 2 - crease))) * np.clip((Y - hh + 2) / 1.5, 0, 1)
        put(skin(X, Y, np.maximum(Z, .012 if under else .035), uv=(u + .5, v + .5)), k['sheets'][(i + 2 * under) % 4])

    # The seal in two: one half still on the flap, the other left behind on the body.
    R0, sd = rnd.uniform(1.45, 1.65), rnd.randrange(999)
    a, b = snapped(sd, R0)
    psi, sx, sy = rnd.uniform(-.45, .45), rnd.uniform(-.2, .2), tip + .35
    z = lambda x, y: float(top(np.array([x]), np.array([y]))[0])
    far = rnd.uniform(.30, .55)
    put(a, k['wax'], (sx - far * math.sin(psi) * .6, sy + far * .6, z(sx, sy) + .12), (rnd.uniform(.04, .12), 0, psi + rnd.uniform(.05, .2)))
    put(b, k['wax'], (sx + far * math.sin(psi) + rnd.uniform(-.3, .3), sy - far * 1.1, z(sx, sy) + .07), (rnd.uniform(-.10, -.02), 0, psi - rnd.uniform(.15, .45)))
    for _ in range(rnd.randint(5, 8)):
        t, d, s = rnd.uniform(0, 6.28), rnd.uniform(.9, 2.6), rnd.uniform(.09, .24)
        x, y = sx + d * math.cos(t), sy - .3 + .7 * d * math.sin(t)
        V = [(s * rnd.uniform(.5, 1.2) * math.cos(2 * PI * j / 5), s * rnd.uniform(.5, 1.2) * math.sin(2 * PI * j / 5), 0) for j in range(5)]
        put(T.mesh(V, [(0, 1, 2, 3, 4)], 'chip', smooth=False), k['wax'], (x, y, z(x, y) + .16), (rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 0), .12)

    # Strips that came away: one edge torn, the other still the fold of the envelope.
    for j in range(rnd.choice((1, 2, 2))):
        n, w, R = rnd.uniform(3.2, 5.2), rnd.uniform(.75, 1.15), rnd.uniform(1.5, 3.2)
        xs = np.linspace(-n / 2, n / 2, 90)
        ends = np.clip((n / 2 - abs(xs)) / .5, 0, 1) ** .5
        hi = (w + rag(rnd.random(), .22)(xs)) * ends
        X, Y = columns(xs, np.zeros_like(xs), hi, 10, 1)
        s = -way if j else way
        at = (8.15 + w if s > 0 else -8.15, hh + rnd.uniform(1.2, 3.2), .02)
        put(skin(R * np.sin(X / R), Y, R * (1 - np.cos(X / R)) + .12 * np.sin(Y * 2) ** 2, np.clip(1 - (hi - Y) / .22, 0, 1)),
            k['cream'] if j % 2 == i % 2 else k['lining'], at, (0, 0, PI / 2 + rnd.uniform(-.16, .16)))
    e.location = (0, 0, 0)
    t = e.rotation_euler[2]
    d = (pull - .5 + ll / 2 - hh) / 2
    e.location = (d * math.sin(t), -d * math.cos(t), 0)

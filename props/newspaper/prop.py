# SPDX-License-Identifier: GPL-3.0-or-later
"""Folded tabloids. Complete, or with a big hole torn through the middle so the table shows."""
import math
import random

import bpy
import numpy as np
from PIL import Image, ImageDraw

from table import PI, lin, wobble

ONE, MANY = 'newspaper', 'newspapers'
CELL = 30.0                                  # centimetres from one newspaper to the next
STATES = {'good': 10, 'bad': 9}
WORDS = {'good': 'complete', 'bad': 'holed'}
TABLE = 'denim'
SAYS = 'The news, with the middle of it missing.'
GOOD_FOR = ['news summaries', 'search answers', 'anything that leaves out the main part']

W, H = 26.6, 19.6                            # a tabloid page, folded across the middle
PX = 36                                      # printing, dots per centimetre


# ---- paper ----------------------------------------------------------------
def paper(T, front, back, rough=.92, spec=.08, mottle=.05, bump=.10, bscale=5, through=.12):
    """Newsprint with two printed sides. The object colour tints one whole copy at once.
    Where the mesh says 'torn' (1 at a tear, 0 a few millimetres in) the pale fibres show."""
    m, nt, b = T._new('paper|pic|pic')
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
    side = [node('TexImage', {0: at.outputs['UV']}, image=c, extension='EXTEND').outputs[0] for c in (front, back)]
    c = mix(node('NewGeometry', {}).outputs['Backfacing'], *side)
    fine = node('TexNoise', {'Vector': at.outputs['Object'], 'Scale': 4, 'Detail': 3}).outputs[0]
    torn = node('Math', {0: node('Attribute', {}, attribute_name='torn').outputs['Fac'], 1: node('Math', {0: fine, 1: .5}, operation='SUBTRACT').outputs[0]}).outputs[0]
    c = mix(ramp(torn, .35, .65, 0, 1), c, lin('#ECE6D8'))
    blot = node('TexNoise', {'Vector': at.outputs['Object'], 'Scale': .3, 'Detail': 6}).outputs[0]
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


def skin(X, Y, Z, u, v, torn=None):
    """A printed sheet through a grid of points; u and v are where each point was on the flat page."""
    m, n = X.shape
    k = np.arange(m * n).reshape(m, n)
    F = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('page')
    me.from_pydata(np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), [], F.tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    uv = np.stack([u / W + .5, v / H + .5], -1).reshape(-1, 2)[F.ravel()]
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
    if torn is not None:
        me.attributes.new('torn', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(torn, np.float32).ravel())
    me.update()
    return me


def rag(seed, a=.4, period=50.):
    """A torn edge: long pulls, short bites and single fibres, none of them regular. Joins up after one period."""
    r = random.Random(seed)
    L = []
    for step, k in ((3.2, 1), (1.1, .5), (.42, .25), (.17, .13)):
        x = [0.]
        while x[-1] < period - step:
            x.append(x[-1] + step * r.uniform(.35, 1.7))
        q = [a * k * r.uniform(-1, 1) for _ in x]
        L.append((x + [period], q + q[:1]))
    return lambda x: sum(np.interp(np.mod(x, period), p, q) for p, q in L)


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


# ---- printing -------------------------------------------------------------
def photo(seed, w, h):
    """A grey news picture: a sky, a skyline, some ground. Nobody in it."""
    r = random.Random(seed)
    n, m = int(w * PX), int(h * PX)
    y, x = np.mgrid[0:m, 0:n] / PX
    g = .80 - .14 * y / h + sum(.045 * np.sin(x * r.uniform(.3, 1.6) + y * r.uniform(.5, 3) + r.uniform(0, 6)) for _ in range(5))
    for tone, base, a in ((.60, .50, .5), (.46, .62, .7), (.36, .80, .35)):
        s = [0]
        while s[-1] < w:
            s.append(s[-1] + r.uniform(.4, 1.9))
        top = h * base - np.array([r.uniform(-.2, 1.7) * a for _ in s])
        edge = top[np.clip(np.searchsorted(s, x[0], 'right') - 1, 0, len(s) - 1)] if r.random() < .6 else np.interp(x[0], s, top)
        g = np.where(y > edge[None], tone + .10 * (y - edge[None]) / h + .03 * np.sin(x * 9 + tone * 40), g)
    g = np.clip(g + np.random.default_rng(seed).normal(0, .03, g.shape), .06, .9)
    return Image.fromarray((np.stack([g * 1.0, g * .985, g * .95], -1) * 255).astype(np.uint8))


def page(seed, front):
    """One printed page. The type is strokes that look like type from across a room and spell nothing."""
    r = random.Random(seed)
    ink, grey, stock = '#2B2724', '#A29B90', '#EBE3D0'
    im = Image.new('RGB', (int(W * PX), int(H * PX)), stock)
    d = ImageDraw.Draw(im)

    def bar(x, y, w, h, c):
        d.rectangle([x * PX, y * PX, (x + w) * PX, (y + h) * PX], fill=c)

    def heavy(x, y, w, h, c, hole):          # headline type: solid words, nicked and slit, never a letter
        end = x + w
        while x < end - h:
            n = min(h * r.uniform(1.3, 4.2), end - x)
            bar(x, y, n, h, c)
            p = x + h * r.uniform(.22, .5)
            while p < x + n - .2 * h:
                if r.random() < .6:
                    bar(p, y, .07 * h, h, hole)
                else:
                    q = r.uniform(.2, .5)
                    bar(p, y + r.choice((0, 1 - q)) * h, r.uniform(.10, .18) * h, q * h, hole)
                p += h * r.uniform(.2, .52)
            x += n + .36 * h

    def text(x, w, y, end):
        k, n = r.randint(0, 4), r.randint(5, 9)
        while y < end:
            p, stop = x + (.45 if k == 0 else 0), x + (w if k < n else w * r.uniform(.25, .8))
            while p < stop - .15:
                q = min(r.uniform(.35, 1.5), stop - p)
                bar(p, y, q, .20, grey)
                p += q + .17
            y += .60
            k = k + 1 if k < n else 0

    def shot(x, y, w, h):
        im.paste(photo(r.randrange(9999), w, h), (int(x * PX), int(y * PX)))
        text(x, w * .8, y + h + .25, y + h + .8)

    L, R, y = 1.2, W - 1.2, .8
    if front:
        h = r.uniform(2.15, 2.6)
        bar(L, y, R - L, h, ink)
        w = r.uniform(12, 17)
        heavy(L + r.choice((.7, (R - L - w) / 2)), y + h * .22, w, h * .56, '#D8D0BD', ink)
        text(L, R - L, y + h + .28, y + h + .5)
        bar(L, y + h + .78, R - L, .10, ink)
        y += h + 1.25
    kind = r.choice('ABC') if front else 'D'
    col, gap = 5.55, .72
    xs = [L + i * (col + gap) for i in range(4)]
    if kind == 'C':
        heavy(L, y, R - L, 1.5, ink, stock)
        y += 2.1
        shot(xs[1], y, 2 * col + gap, 7.6)
        text(xs[1], col, y + 9, H)
        text(xs[2], col, y + 9, H)
        text(xs[0], col, y, H)
        text(xs[3], col, y, H)
    elif kind == 'D':
        a = r.randint(0, 2)
        heavy(xs[a], y, 2 * col + gap, .9, ink, stock)
        for i in range(4):
            text(xs[i], col, y + (1.5 if i in (a, a + 1) else 0), H)
    else:
        flip = kind == 'B'
        a = 0 if flip else 2                 # the picture takes two columns, the headline the other two
        shot(xs[a], y, 2 * col + gap, 7.9 if flip else 6.6)
        text(xs[a], col, y + (9.4 if flip else 8.0), H)
        text(xs[a + 1], col, y + (9.4 if flip else 8.0), H)
        b = 2 - a
        for i in range(2):
            heavy(xs[b], y + 1.45 * i, 2 * col + gap - (r.uniform(.5, 4) if i else 0), 1.12, ink, stock)
        text(xs[b], col, y + 3.3, H)
        text(xs[b + 1], col, y + 3.3, H)
    return picture('page', im)


# ---- the newspaper --------------------------------------------------------
def bend(d, R):                              # paper going over an edge: 0 on the edge, 1 a little way in
    return np.sqrt(np.clip(1 - (1 - np.clip(d / R, 0, 1)) ** 2, 0, 1))


def setup(T):
    inner = [page(100 + i, False) for i in range(3)]
    return dict(fronts=[paper(T, page(i, True), inner[i % 3]) for i in range(10)],
                inner=[paper(T, p, q) for p, q in zip(inner, inner[1:] + inner[:1])])


def make(T, k, state, i, rnd, g):
    """Build one folded paper inside the group g: six sheets, the fold at the bottom, the loose edges at the top and right."""
    bad = state == 'bad'
    e = T.group((0, 0, 0), (0, 0, rnd.uniform(-.11, .11)), 1, g)
    tone, warm = rnd.uniform(.93, 1.05), rnd.uniform(-.025, .03)

    def put(me, mat, shade=1.):
        o = T.put(me, mat, parent=e)
        t = tone * shade
        o.color = (t * (1 + warm), t, t * (1 - warm), 1)
        return o

    # How the top page lies: thick at the fold, a soft crease down the middle, slow waves, a corner that will not stay down.
    xc, kc = rnd.uniform(-1.5, 1.5), rnd.choice((-1, 1)) * rnd.uniform(.16, .30)
    wave = [(rnd.uniform(.15, .5), rnd.uniform(-.5, .5), rnd.uniform(0, 6.28), rnd.uniform(.03, .07)) for _ in range(5)]
    curl, stiff = (rnd.uniform(5, 7), rnd.uniform(4.5, 6)) if bad else (rnd.uniform(3.0, 5.5), rnd.uniform(4.5, 8))
    flap = rnd.uniform(1.0, 2.4) if bad else rnd.uniform(0, .25)      # how far the right-hand edge has sprung up
    dent = tents(rnd, 26 if bad else 10, W / 2, H / 2, (1.2, 4), (.03, .10) if bad else (.01, .035))

    def pile(x, y):
        d = y + H / 2
        z = .80 + .42 * np.exp(-d / 2.4) + kc * (np.exp(-abs(x - xc) / 2.2) - .4)
        return z + sum(a * np.sin(p * x + q * y + s) for p, q, s, a in wave)

    def height(x, y, j):
        z = .03 + pile(x, y) * (1 - j / 6.2)
        s = np.maximum(0, (x - W / 2 + y - H / 2) / 1.414 + curl - .8 * j)
        z = z + s ** 2 / (2 * stiff) * (j < (4 if bad else 1)) + flap * np.maximum(0, x / W * 2 - .25) ** 2 + dent(x, y) * (1 - j / 7)
        z = .26 + (z - .26) * bend(y + H / 2 - .05 * j, .42)
        return np.maximum(z * (.55 + .45 * bend(x + W / 2 - .03 * j, .3)), .012)

    out = [(0, 0)]                           # inner sheets stick out a little further, as they do in anything folded
    for _ in range(5):
        out.append((out[-1][0] + rnd.uniform(.02, .20), out[-1][1] + rnd.uniform(-.02, .15)))
    skew = [0] + [rnd.uniform(-.006, .006) for _ in range(5)]
    front = k['fronts'][i % 10]

    def sheet_of(j, X, Y, torn=None):
        x, y = X + skew[j] * -Y, Y + skew[j] * X
        return put(skin(x, y, height(X, Y, j), X, Y, torn), front if j == 0 else k['inner'][j % 3], 1 if j == 0 else 1 - .02 * (j % 3))

    if not bad:
        for j in range(6):
            n = 60 if j == 0 else 22
            a = np.linspace(0, 1, n)
            X, D = np.meshgrid(-W / 2 + .03 * j + (W + out[j][0] - .03 * j) * a, .05 * j + (H + out[j][1] - .05 * j) * a ** 1.4)
            sheet_of(j, X, D - H / 2)
        return

    # The hole. Each sheet tore in its own place, so they step down to the table like a quarry.
    cx, cy = rnd.uniform(-.6, .6), rnd.uniform(-1.25, -.8)
    rx, ry = rnd.uniform(10.5, 11.1), rnd.uniform(7.3, 7.7)
    big = np.vectorize(wobble(rnd.random(), ((2, .03), (3, .06), (4, .05), (5, .05), (7, .04))))
    rags = [rag(rnd.random(), .55 if j == 0 else .42) for j in range(6)]
    back = [0]
    for j in range(5):
        back.append(back[-1] + rnd.uniform(.05, .30))

    def rim(th, j, smooth=False):
        p = 1 / ((abs(np.cos(th)) / rx) ** 2.3 + (abs(np.sin(th)) / ry) ** 2.3) ** (1 / 2.3) * (1 + big(th))
        return p - back[j] + (0 if smooth else rags[j](th * 50 / (2 * PI)))

    lift = np.vectorize(wobble(rnd.random(), ((2, .12), (3, .12), (5, .10), (8, .06))))
    for j in range(6):
        n, m = (330, 18) if j == 0 else (190, 7)
        xl, xr, yb, yt = -W / 2 + .03 * j, W / 2 + out[j][0], -H / 2 + .05 * j, H / 2 + out[j][1]
        th = np.concatenate([np.linspace(-PI, PI, n)] + [[math.atan2(y - cy, x - cx)] for x in (xl, xr) for y in (yb, yt)])
        th = np.sort(th)[::-1]
        c, s = np.cos(th), np.sin(th)
        with np.errstate(divide='ignore'):
            R = np.minimum(np.where(c > 0, (xr - cx) / c, (xl - cx) / c), np.where(s > 0, (yt - cy) / s, (yb - cy) / s))
        r0 = np.minimum(rim(th, j), R - 1.2 - .25 * rags[j](th * 8 + 3))
        q = np.linspace(0, 1, m)[:, None]
        q = .55 * (1 - np.cos(PI * q)) / 2 + .45 * q ** 1.7
        r = r0 + (R - r0) * q
        X, Y = cx + r * c, cy + r * s
        o = sheet_of(j, X, Y, np.clip(1 - (r - r0) / .34, 0, 1))
        me = o.data                          # the torn edge stands up a little, here more, there less
        z = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', z)
        z = z.reshape(-1, 3)
        z[:, 2] += ((np.maximum(0, .22 + lift(th)) * (1 if j == 0 else .35)) * np.exp(-(r - r0) / 1.1) * bend(Y + H / 2, 2)).ravel()
        me.vertices.foreach_set('co', z.ravel())
        me.update()

    # What was in the hole, still joined at the rim: broad flaps rolled right back, and narrow strips standing up.
    n = rnd.randint(8, 9)
    t0 = rnd.uniform(0, 6.28)
    for a in range(n):
        t = t0 + 2 * PI * (a + rnd.uniform(-.2, .2)) / n
        sunny = math.cos(t - 2.48)                          # 1 at the upper left, where the light comes from
        j = (0, 0, 0, 1, 0, 2)[a % 6]
        root = float(min(rim(t, j, True), 1.05 * rim(t, j))) + .15
        O = np.array([np.clip(cx + root * math.cos(t), -W / 2 + 1.6, W / 2 - 1.6), np.clip(cy + root * math.sin(t), -H / 2 + 1.5, H / 2 - 3.2)])
        tw = math.atan2(cy - O[1], cx - O[0]) + rnd.uniform(-.3, .3)
        A = np.array([math.cos(tw), math.sin(tw)])
        E = np.array([A[1], -A[0]])
        broad = sunny < .3 and a % 5 != 2
        if broad:                                           # a flap rolled right back over the page
            base, long, turn = rnd.uniform(4.2, 7.0), rnd.uniform(5.2, 8.2), rnd.uniform(3.2, 4.7)
        else:                                               # a strip standing up, with a long shadow into the hole
            base, long, turn = rnd.uniform(1.6, 3.4), rnd.uniform(5.0, 8.0), rnd.uniform(1.5, 2.5)
        u, v = np.meshgrid(np.linspace(-1, 1, 23), np.linspace(0, 1, 40))
        sides = [rag(rnd.random(), .34)(v[:, 0] * long)[:, None] for _ in (0, 1)]
        half = base / 2 * (1 - v) ** (.85 if broad else .4) + rnd.uniform(.12, .35)
        lam = u * half + np.where(u < 0, *sides) * abs(u) + rnd.uniform(-1.2, 1.2) * v ** 2
        alp = v * long * (1 + rag(rnd.random(), .05)(lam * 3 + 9))
        X, Y = O[0] + A[0] * alp + E[0] * lam, O[1] + A[1] * alp + E[1] * lam
        rho = np.maximum(.35, long / turn * (1 + rnd.uniform(-.16, .16) * lam))
        ph = alp / rho
        x, y = O[0] + A[0] * rho * np.sin(ph) + E[0] * lam, O[1] + A[1] * rho * np.sin(ph) + E[1] * lam
        z = float(height(O[:1], O[1:], j)[0]) + .06 + rho * (1 - np.cos(ph)) + .1 * v
        edge = np.minimum((1 - abs(u)) * half, (1 - v) * long)
        put(skin(x, y, z, X, Y, np.clip(1 - edge / .30, 0, 1) * (v > .06)), front if j == 0 else k['inner'][j % 3])

    # Scraps left in the hole.
    spots = []
    while len(spots) < 4:
        t, r = rnd.uniform(0, 6.28), rnd.uniform(.1, .62)
        q = (cx + r * rx * math.cos(t), cy + r * ry * math.sin(t))
        if all(math.dist(q, o) > 3.8 for o in spots):
            spots.append(q)
    for a, spot in enumerate(spots[:rnd.choice((1, 2, 2, 3))]):
        n, w, R = rnd.uniform(1.6, 3.2), rnd.uniform(.9, 1.6), rnd.uniform(1.2, 2.6)
        x = np.linspace(-n / 2, n / 2, 30)
        fit = np.clip(1 - (2 * abs(x) / n) ** rnd.uniform(1.4, 3), 0, 1)
        lo, hi = (-w / 2 + rag(rnd.random(), .5)(x + 9)) * fit, (w / 2 + rag(rnd.random(), .5)(x + 9)) * fit
        hi = np.maximum(hi, lo + .03)
        q = np.linspace(0, 1, 8)[:, None]
        X, Y = np.repeat(x[None], 8, 0), lo + (hi - lo) * q
        o = put(skin(R * np.sin(X / R), Y, .015 + R * (1 - np.cos(X / R)), X + rnd.uniform(-8, 8), Y + rnd.uniform(-6, 2),
                     np.clip(1 - np.minimum(np.minimum(Y - lo, hi - Y), n / 2 - abs(X)) / .16, 0, 1)), k['inner'][a % 3])
        o.location, o.rotation_euler = (*spot, 0), (0, 0, rnd.uniform(0, 6.28))

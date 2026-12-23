# SPDX-License-Identifier: GPL-3.0-or-later
"""Raspberry ice lollies. Frozen hard, half gone, or a puddle with a stick in it."""
import math
import random

import bpy
import numpy as np

from table import PI, SUN_TURN, lin, wobble

ONE, MANY = 'lolly', 'lollies'
CELL = 12.6                                  # centimetres from one lolly to the next
STATES = {'good': 10, 'mixed': 8, 'bad': 9}
WORDS = {'good': 'frozen', 'mixed': 'melting', 'bad': 'melted'}
TABLE = 'chalk'
SAYS = 'A job left running for hours.'
GOOD_FOR = ['work left alone too long', 'anything with a deadline', 'a rate with a middle state']

W, H, FOOT, TIP = 5.3, 2.0, -2.45, 5.55      # the ice: width, thickness, where it starts and ends along the stick
STICK, END = 10.2, -5.55                     # length of the stick, and where its bare end lies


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


def build(T, V, F, col, alpha, name):
    """A mesh with a colour and one more number (how see-through, or how frosted) on each point."""
    me = T.mesh(np.asarray(V).reshape(-1, 3).tolist(), F, name)
    c = np.ones((len(me.vertices), 4), np.float32)
    c[:, :3], c[:, 3] = np.asarray(col).reshape(-1, 3), np.asarray(alpha).ravel()
    me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    return me


def disc(rows, cols):
    """Faces of a disc made of rings of points."""
    i, j = np.arange(rows - 1)[:, None] * cols, np.arange(cols)[None]
    k = (j + 1) % cols
    return np.stack([i + j, i + k, i + cols + k, i + cols + j], -1).reshape(-1, 4).tolist() + [list(range(cols))[::-1]]


def polar(rows, nc, power=1.6):
    """Radius from 0 to 1, closer together near the edge, and the angle."""
    return 1 - (1 - np.linspace(.003, 1, rows)[:, None]) ** power, 2 * PI * np.arange(nc)[None] / nc


class Shader:
    def __init__(s, T, name, look):
        s.m, s.nt, s.b = T._new(name)
        s.m['look'] = look
        s.p = s.node('TexCoord', out='Object')
        s.rand = s.node('ObjectInfo', out='Random')

    def set(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            s.nt.links.new(v, sock)
        else:
            sock.default_value = lin(v) if isinstance(v, str) else v

    def node(s, kind, *ins, out=0, **props):
        n = s.nt.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in ins:
            s.set(n.inputs[k], v)
        return n.outputs[out]

    def math(s, op, a, b=0., c=0.):
        return s.node('Math', (0, a), (1, b), (2, c), operation=op)

    def step(s, v, lo, hi, a=0., b=1.):
        return s.node('MapRange', (0, v), (1, lo), (2, hi), (3, a), (4, b), interpolation_type='SMOOTHSTEP')

    def noise(s, scale, detail=2, stretch=(1, 1, 1), rough=.5):
        v = s.node('VectorMath', (0, s.p), (1, stretch), operation='MULTIPLY')
        return s.node('TexNoise', ('Vector', v), ('W', s.math('MULTIPLY', s.rand, 71.3)), ('Scale', scale), ('Detail', detail), ('Roughness', rough), noise_dimensions='4D')

    def mix(s, t, a, b, how='MIX'):
        return s.node('Mix', (0, t), (6, a), (7, b), out=2, data_type='RGBA', blend_type=how)

    def bump(s, h, strength, dist=.05):
        s.set(s.b.inputs['Normal'], s.node('Bump', ('Strength', strength), ('Distance', dist), ('Height', h)))

    def window(s, bright):
        """A soft window, high on the sunny side, mirrored where the surface leans towards it."""
        n, q, lit = s.node('NewGeometry', out='Normal'), math.radians(180 - SUN_TURN), 1.
        for d, lo, hi, soft in (((math.cos(q), math.sin(q), 0), .045, .30, .035), ((-math.sin(q), math.cos(q), 0), -.17, .17, .06)):
            v = s.node('VectorMath', (0, n), (1, d), out='Value', operation='DOT_PRODUCT')
            lit = s.math('MULTIPLY', lit, s.math('MULTIPLY', s.step(v, lo - soft, lo + soft), s.step(v, hi + soft, hi - soft)))
        s.set(s.b.inputs['Emission Strength'], s.math('MULTIPLY', lit, bright))
        s.b.inputs['Emission Color'].default_value = (.95, .97, 1, 1)

    def done(s, col, rough=.8, spec=.2, coat=0, sss=0, reach=.3, alpha=1.):
        for k, v in (('Base Color', col), ('Roughness', rough), ('Specular IOR Level', spec), ('Coat Weight', coat), ('Coat Roughness', .04), ('Alpha', alpha),
                     ('Subsurface Weight', sss), ('Subsurface Radius', (1, .35, .3)), ('Subsurface Scale', reach)):
            s.set(s.b.inputs[k], v)
        return s.m


def ice(T, name='ice', coat=0):
    """Frozen: the colour under a white bloom, broken into specks."""
    s = Shader(T, name, 'Col')
    col, frost = (s.node('Attribute', out=o, attribute_name='Col') for o in ('Color', 'Alpha'))
    n, f = s.noise(5, 5, rough=.65), s.noise(17, 2)
    bloom = s.math('MULTIPLY', frost, s.math('ADD', s.step(n, .44, .66, .30, .95), s.step(f, .60, .72, 0., .5)))
    s.bump(n, .22)
    return s.done(s.mix(s.math('MINIMUM', bloom, .85), col, '#F1DEDC'), .55, .3, coat=coat, sss=.30)


def wet(T):
    s = Shader(T, 'melt', 'Col')
    col, a = (s.node('Attribute', out=o, attribute_name='Col') for o in ('Color', 'Alpha'))
    s.window(.44)
    return s.done(col, .07, .5, coat=1, sss=.10, alpha=a)


def wood(T, name, stain=None):
    """Pale wood with the grain along the stick. stain: how far up the ice began, where the red soaked in."""
    s = Shader(T, name, '#DDBE8E')
    grain, fibre = s.noise(1, 5, (5, .32, 5), .6), s.noise(1, 3, (19, .8, 9))
    col = s.mix(s.step(grain, .32, .68), '#C6965C', '#EACB98')
    col = s.mix(s.step(fibre, .58, .72, 0., .45), col, '#9F6E3A')
    if stain is not None:
        y = s.node('SeparateXYZ', (0, s.p), out=1)
        v = s.math('ADD', y, s.math('MULTIPLY', s.math('SUBTRACT', s.noise(1, 3, (5, .5, 1)), .5), 4.5))
        col = s.mix(s.step(v, stain - .5, stain + .9, 0., .92), col, '#DC4A5C', 'MULTIPLY')
    s.bump(fibre, .25)
    return s.done(col, .75 if stain is None else .38, .25, coat=0 if stain is None else .35)


# ---- shapes ------------------------------------------------------------------------------------
def frozen(T, seed):
    """The moulded shape: flat faces, rounded edges, two long grooves, the lower half orange."""
    r = random.Random(seed)
    w, tip, foot, mid = W / 2 * r.uniform(.975, 1.02), TIP + r.uniform(-.12, .05), FOOT, (TIP + FOOT) / 2
    rt, rf, edge = r.uniform(1.75, 2.05), .62, .72
    ny, nx = 120, 58
    y = foot + (tip - foot) * (.5 - .5 * np.cos(PI * np.linspace(0, 1, ny)))[:, None]
    u = np.sin(PI / 2 * np.linspace(-1, 1, nx))[None]
    a, b = np.clip(foot + rf - y, 0, rf), np.clip(y - (tip - rt), 0, rt)
    half = (w - rf + np.sqrt(np.maximum(rf ** 2 - a ** 2, 0))) * (y < mid) + (w - rt + np.sqrt(np.maximum(rt ** 2 - b ** 2, 0))) * (y >= mid)
    x = u * half
    rc = np.where(y < mid, rf, rt)
    qx, qy = abs(x) - (w - rc), np.where(y < mid, foot + rc - y, y - (tip - rc))
    d = rc - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
    rim = np.sqrt(1 - (1 - np.clip(d / edge, 0, 1)) ** 2)
    p = np.stack([x, y + 0 * x, 0 * x], -1)
    t = np.clip(abs(abs(x) - 1.06) / .50, 0, 1)
    dent = np.cos(PI / 2 * t) ** 1.5 * step(y, foot + .75, foot + 1.35) * step(y, tip - 1.05, tip - 1.75)
    z = H / 2 + H / 2 * rim - .46 * dent + .018 * noise(p * 1.1, seed) * step(d, 0, .3)
    # Colour, and how much frost lies on it: on the edges, in patches, less in the grooves.
    v = y + .55 * noise(p * .55, seed + 1) + .9 * r.uniform(-.4, .4)
    col = mix(C('#D4572B'), C('#A8193A'), step(v, mid - 1.9, mid + 1.2))
    col = mix(col, C('#7F1130'), .35 * step(rough(p * .6, seed + 2), -.1, .9))
    frost = .10 + .30 * step(d, .75, .05) + .34 * step(rough(p * np.array([.75, .5, 1]), seed + 3), .05, .8) - .08 * dent
    V = np.concatenate([np.stack([x, y + 0 * x, z], -1), np.stack([x, y + 0 * x, H / 2 - H / 2 * rim], -1)])
    F = [(k * nx + i, k * nx + i + 1, k * nx + nx + i + 1, k * nx + nx + i) for k in list(range(ny - 1)) + list(range(ny, 2 * ny - 1)) for i in range(nx - 1)]
    return build(T, V, F, np.concatenate([col, col]), np.clip(np.concatenate([frost, frost]), 0, 1), 'frozen')


def melt(T, seed, spread, lumps, cx, cy, far, thick=.17, lip=.38, grooves=0):
    """What has run out, and what is still ice: one skin over both, so the lump flows into the puddle.
    lumps: (x, y, half width, half length, height, turn) of each soft piece left."""
    q, th = polar(60, 200)
    f = wobble(seed, ((2, .09), (3, .11), (4, .07), (5, .055), (7, .04), (11, .018)))
    e = spread * (1 + np.array([[f(a) for a in th[0]]]))
    ex, ey = cx + e * np.cos(th), cy + e * np.sin(th)
    m = np.hypot(ex, ey)
    k = np.where(m > far - 1, far - 1 + np.tanh(m - far + 1), m) / m
    ex, ey = ex * k, ey * k
    x, y, d = cx + (ex - cx) * q, cy + (ey - cy) * q, (1 - q) * np.hypot(ex - cx, ey - cy)
    p = np.stack([x, y, 0 * x], -1)
    pool = thick * np.sqrt(1 - (1 - np.clip(d / lip, 0, 1)) ** 2) + .085 * noise(p * .34, seed + 5) * step(d, 0, 1.1)
    deep = step(d, 0, .9)
    # Thin at the edge, raspberry in the middle, with the orange half drifting through it.
    drift = step(noise(p * np.array([.30, .42, 1]) + .8 * noise(p * .3, seed + 7)[..., None], seed + 6) - y * .16, -.35, .75)
    col = mix(C('#DF5470'), C('#BE2349'), deep)
    col = mix(col, C('#D8553A'), .50 * drift)
    alpha = .60 + .27 * deep
    z = pool
    for lx, ly, a, b, h, turn in lumps:
        px, py = x - lx + .22 * noise(p * .9, seed + 8), y - ly + .22 * noise(p * .9, seed + 9)
        c, s = math.cos(turn), math.sin(turn)
        px, py = px * c + py * s, py * c - px * s
        n = 3.4
        g = (abs(px / a) ** n + abs(py / b) ** n) ** (1 / n)
        top = np.where(g < 1, h * (1 - np.minimum(g, 1) ** 2.7) ** .62, -(g - 1) * 1.2)
        top = top + np.where(g < 1, .045 * h * rough(p * .9, seed + 10, 2), 0)
        top -= grooves * np.cos(PI / 2 * np.clip(abs(abs(px) - a * .41) / .50, 0, 1)) ** 1.5 * step(abs(py / b), .80, .50) * step(noise(p * .5, seed + 12), -1.1, .1)
        z = (z + top + np.sqrt((z - top) ** 2 + .10 ** 2)) / 2
        on = step(top - pool, .02, .30)
        solid = mix(C('#B31D40'), C('#D2552D'), step(y + .5 * noise(p * .6, seed + 1), 3.0, .2) * .85)
        solid = mix(solid, C('#EBB3B4'), .30 * step(.7 * rough(p * .8, seed + 11) + 1.2 * (1 - g), .10, 1.0))    # still white with cold on top
        col, alpha = mix(col, solid, on), alpha + (1 - alpha) * on
    z = np.maximum(z, .004)
    return build(T, np.stack([x, y, z], -1), disc(60, 200), col, alpha, 'melt')


def sliver(T, seed, a, b, h, groove=.20):
    """The last of the ice: a thin rounded slab, still frosty, with what is left of the two grooves."""
    q, th = polar(34, 96, 1.35)
    ex, ey = np.cos(th), np.sin(th)
    e = (abs(ex / a) ** 3.6 + abs(ey / b) ** 3.6) ** (-1 / 3.6) * (1 + np.array([[wobble(seed, ((2, .05), (3, .045), (5, .025), (8, .012)))(t) for t in th[0]]]))
    x, y = q * e * ex, q * e * ey
    p = np.stack([x, y, 0 * x], -1)
    dent = np.cos(PI / 2 * np.clip(abs(abs(x + .06 * noise(p * .7, seed + 1)) - a * .41) / .30, 0, 1)) ** 1.4 * step(y / b, .92, .55) * step(-y / b, 1.0, .62)
    z = h * (1 - q ** 3.2) ** .55 * (1 + .10 * noise(p * .7, seed + 2)) - groove * dent + .022 * rough(p * 2.2, seed + 3) * step(q, 1, .8)
    col = mix(C('#BC1B3E'), C('#DA562F'), step(y + .5 * noise(p * .9, seed + 4), .6, -b * 1.1))
    frost = .20 + .36 * step(rough(p * .9, seed + 5), -.15, .75) - 1.1 * groove * dent - .30 * step(q, .86, 1.)
    return build(T, np.stack([x, y, np.maximum(z, 0)], -1), disc(34, 96), col, np.clip(frost, 0, 1), 'sliver')


def drop(T, r, rnd):
    q, th = polar(7, 18)
    f = wobble(rnd.randint(0, 9999), ((2, .12), (3, .07)))
    e = r * (1 + np.array([[f(a) for a in th[0]]]))
    V = np.stack([q * e * np.cos(th), q * e * np.sin(th), .28 * r ** .6 * np.sqrt(1 - q ** 2 * .999) + 0 * th], -1)
    c = np.broadcast_to(1 - q, V.shape[:2])
    return build(T, V, disc(7, 18), mix(C('#DF5470'), C('#BE2349'), c * 2), .66 + .2 * step(c, 0, .4), 'drop')


def setup(T):
    n = 12
    line = [(.5 * math.cos(PI + PI * i / n), .5 + .5 * math.sin(PI + PI * i / n)) for i in range(n + 1)]
    line += [(.5 * math.cos(PI * i / n), STICK - .5 + .5 * math.sin(PI * i / n)) for i in range(n + 1)]
    return dict(ice=ice(T), thaw=ice(T, 'thawing', .35), wet=wet(T), stick=T.flat(line, .20, .05), clean=wood(T, 'wood'), half=wood(T, 'half stained', 4.6), stained=wood(T, 'stained', 3.4))


def make(T, k, state, i, rnd, g):
    """Build one lolly inside the group g, centred on it, lying on the table."""
    # The sun should cross the grooves, not run along them: tips point up and to the right, a few the other way.
    turn = math.radians(-38 + (-24, 13, -5, 27, -15, 6, 31, -29, 19, -9)[i % 10] + rnd.uniform(-4, 4)) + (PI if i in (3, 8) else 0)
    g = T.group((0, 0, 0), (0, 0, turn), 1, g)
    if state == 'good':
        T.put(k['stick'], k['clean'], (rnd.uniform(-.06, .06), END, H / 2 - .10), (0, 0, rnd.uniform(-.012, .012)), parent=g)
        T.put(frozen(T, i + 1), k['ice'], parent=g)
        return
    if state == 'mixed':                     # half gone: a soft lump, still round the stick
        a, b, h = rnd.uniform(1.85, 2.1), rnd.uniform(2.55, 2.95), rnd.uniform(1.35, 1.6)
        ly = 5.3 - b + rnd.uniform(-.05, .1)
        T.put(melt(T, 40 + i, rnd.uniform(4.1, 4.45), [(0, ly, a, b, h, rnd.uniform(-.06, .06))], 0, ly - 1.0, 6.2, .20, .42, .30), k['wet'], parent=g)
        T.put(k['stick'], k['half'], (0, END + .1, .07), (.045, 0, rnd.uniform(-.03, .03)), parent=g)
    else:                                    # gone: the stick lies in what is left
        lx, ly = rnd.uniform(-1.5, 1.5), rnd.uniform(1.2, 2.8)
        T.put(melt(T, 60 + i, rnd.uniform(4.75, 5.1), [], 0, .55, 6.15), k['wet'], parent=g)
        T.put(sliver(T, 80 + i, rnd.uniform(1.4, 1.65), rnd.uniform(1.35, 1.9), rnd.uniform(.58, .76)), k['thaw'], (lx, ly, 0), (0, 0, rnd.uniform(-.5, .5)), parent=g)
        if i % 3 == 2:
            T.put(sliver(T, 90 + i, .72, .85, .46, 0), k['thaw'], (math.copysign(rnd.uniform(1.5, 2.1), -lx), ly - rnd.uniform(2.6, 3.2), 0), (0, 0, rnd.uniform(-.5, .5)), parent=g)
        lean = rnd.uniform(-.22, .22)
        T.put(k['stick'], k['stained'], (rnd.uniform(-.5, .5) + 5 * math.sin(lean), END + .15, .055), (.004, rnd.uniform(-.03, .03), lean), parent=g)
    for _ in range(rnd.randint(3, 6)):
        q, far = rnd.uniform(0, 2 * PI), rnd.uniform(5.0, 6.0) if state == 'bad' else rnd.uniform(4.2, 5.4)
        T.put(drop(T, rnd.uniform(.10, .30), rnd), k['wet'], (far * math.cos(q), .6 + far * math.sin(q) * .9, 0), parent=g)

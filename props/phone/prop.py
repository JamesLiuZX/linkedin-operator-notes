# SPDX-License-Identifier: GPL-3.0-or-later
"""A plain phone, face up in a dark case. Lit and working, cracked and still working, or smashed."""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, noise
from PIL import Image, ImageDraw

from table import PI, lin

ONE, MANY = 'phone', 'phones'
CELL = 17.4                                  # centimetres from one phone to the next
STATES = {'good': 10, 'mixed': 6, 'bad': 9}
WORDS = {'good': 'working', 'mixed': 'cracked', 'bad': 'smashed'}
TABLE = 'moss'
SAYS = 'It does everything until it is dropped.'
GOOD_FOR = ['doing things on a phone', 'apps and errands', 'being let into your messages']

HX, HY, R = 3.72, 7.45, 1.12                 # half width, half length and corner of the case
GX, GY, GR = HX - .30, HY - .30, R - .30     # the glass inside its lip
LIP, GLASS = .97, .80                        # heights of the case's lip and of the glass
PPC = 48                                     # screen pixels per centimetre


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

    def noise(s, vec, scale, detail=5, rough=.55):
        return s.node('TexNoise', i0=vec, i2=scale, i3=detail, i4=rough)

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


def rounded(hx, hy, r, n=12, side=10):
    """A rounded oblong as points and outward directions, anticlockwise."""
    out = []
    for cx, cy, a in ((hx - r, hy - r, 0), (r - hx, hy - r, 1), (r - hx, r - hy, 2), (hx - r, r - hy, 3)):
        for i in range(n + 1):
            q = PI / 2 * (a + i / n)
            out.append((cx + r * math.cos(q), cy + r * math.sin(q), math.cos(q), math.sin(q)))
        nx, ny = math.cos(PI / 2 * (a + 1)), math.sin(PI / 2 * (a + 1))
        L = 2 * (hx - r) if a % 2 == 0 else 2 * (hy - r)
        x, y = out[-1][:2]
        out += [(x - ny * L * i / side, y + nx * L * i / side, nx, ny) for i in range(1, side)]
    return out


def frame(T, prof, name='frame'):
    """Carry a profile of (inset, height) points round the case."""
    P = rounded(HX, HY, R)
    V, F, v = [(x - nx * d, y - ny * d, z) for d, z in prof for x, y, nx, ny in P], [], len(P)
    for j in range(len(prof) - 1):
        F += [(j * v + i, j * v + (i + 1) % v, (j + 1) * v + (i + 1) % v, (j + 1) * v + i) for i in range(v)]
    return T.mesh(V, F, name)


def slab(T, hx, hy, r, z, name='slab'):
    P = rounded(hx, hy, r)
    return T.mesh([(0, 0, z)] + [(x, y, z) for x, y, _, _ in P], [(0, 1 + i, 1 + (i + 1) % len(P)) for i in range(len(P))], name, smooth=False)


# ---- what is on the screen -------------------------------------------------
INK, LINE, PAPER, CARD = '#5E5344', '#CDB98F', '#FBE8C6', '#FFF6E2'
TEAL, CORAL, CORN, BLUE, SAGE, ROSE, LILAC, SAND = '#4E9E93', '#E0774F', '#E2A42F', '#5C8FC4', '#7FAC5E', '#D27175', '#8F7CBE', '#EACD94'


class Page:
    """A screen drawn in centimetres from its top left corner. Flat blocks only: no words, no signs."""
    def __init__(s, bg=PAPER):
        s.w, s.h = 2 * GX, 2 * GY
        s.im = Image.new('RGB', (round(s.w * PPC), round(s.h * PPC)), '#0E0F12')
        s.d = ImageDraw.Draw(s.im)
        s.x0, s.y0, s.W, s.H = .22, .24, s.w - .44, s.h - .48
        s.box(0, 0, s.W, s.H, bg, GR - .16)

    def at(s, *v):
        return [round((q + (s.x0 if i % 2 == 0 else s.y0)) * PPC) for i, q in enumerate(v)]

    def box(s, x, y, w, h, c, r=.16):
        s.d.rounded_rectangle(s.at(x, y, x + w, y + h), r * PPC, c)

    def dot(s, x, y, r, c):
        s.d.ellipse(s.at(x - r, y - r, x + r, y + r), c)

    def line(s, pts, w, c):
        s.d.line(s.at(*[q for p in pts for q in p]), c, round(w * PPC), 'curve')

    def shape(s, pts, c):
        s.d.polygon(s.at(*[q for p in pts for q in p]), c)

    def words(s, x, y, *w, c=LINE, h=.17, gap=.38):
        for i, q in enumerate(w):
            s.box(x, y + i * gap, q, h, c, h / 2)

    def done(s, ink=INK):
        s.box(.55, .33, .62, .15, ink, .07)
        for i in range(3):
            s.box(s.W - 1.45 + i * .33, .33, .22, .15, ink, .05)
        s.dot(s.W / 2, .42, .17, '#101114')
        s.box(s.W / 2 - 1.05, s.H - .24, 2.1, .09, ink, .04)
        return s.im


def pages():
    out = []
    # messages
    p = Page()
    p.box(0, 0, p.W, 2.05, TEAL, GR - .16), p.box(0, 1.2, p.W, .85, TEAL, 0), p.dot(.95, 1.32, .42, SAND), p.words(1.7, 1.12, 2.3, 1.3, c='#DDEBDD')
    y = 2.6
    for right, w, h in ((0, 3.9, 1.35), (1, 3.3, .95), (0, 2.6, .95), (1, 4.3, 1.75), (0, 3.7, 1.35), (1, 2.2, .95)):
        x = p.W - w - .35 if right else .35
        p.box(x, y, w, h, '#93CBBC' if right else SAND, .34)
        p.words(x + .32, y + .30, *[w - .7 - .5 * (i % 2) for i in range(round((h - .5) / .4) or 1)], c='#6FA396' if right else '#C2AC83')
        y += h + .33
    p.box(.35, p.H - 1.55, 4.7, .9, CARD, .45), p.dot(p.W - .85, p.H - 1.1, .45, CORAL)
    out.append(p.done())
    # the way there
    p = Page('#E3E2C4')
    p.shape([(0, 1.5), (2.4, 2.4), (2.0, 5.2), (0, 6.2)], '#A9C8D8'), p.box(3.7, 1.2, 2.2, 2.6, '#BCD0A0', .2), p.box(2.9, 6.6, 1.5, 2.2, '#BCD0A0', .2)
    for q in (((0, 6.9), (6.5, 4.9)), ((2.7, .1), (2.4, 10)), ((4.9, .1), (5.0, 10)), ((0, 3.4), (6.5, 1.0)), ((0, 9.1), (6.5, 7.6))):
        p.line(q, .36, '#FDF7E8')
    p.line(((1.2, 8.8), (2.45, 8.45), (2.55, 6.1), (4.95, 5.4), (4.9, 2.6)), .30, CORAL)
    p.dot(4.9, 2.6, .50, CORAL), p.dot(4.9, 2.6, .20, CARD), p.dot(1.2, 8.8, .30, BLUE)
    p.box(0, 9.5, p.W, p.H - 9.5, CARD, .5), p.words(.55, 10.1, 3.0, 2.0, c=LINE, h=.24, gap=.5), p.box(.5, 11.35, p.W - 1.0, 1.25, BLUE, .4), p.box(2.1, 11.88, 2.2, .2, '#DCE6EC', .1)
    out.append(p.done())
    # a list
    p = Page()
    p.words(.5, 1.05, 2.9, c=INK, h=.36), p.box(.4, 1.85, p.W - .8, .85, SAND, .42)
    for i, c in enumerate((CORAL, TEAL, CORN, LILAC, BLUE, ROSE)):
        y = 3.15 + i * 1.62
        p.box(.4, y, 1.25, 1.25, c, .28), p.words(2.0, y + .24, (3.4, 2.7, 3.7, 2.4, 3.1, 2.8)[i], c=INK, h=.20), p.words(2.0, y + .72, (2.3, 3.0, 1.9, 3.2, 2.2, 1.7)[i], c=LINE)
    p.dot(p.W - 1.05, p.H - 1.45, .62, CORAL)
    out.append(p.done())
    # a month
    p = Page()
    p.words(.5, 1.05, 2.1, c=INK, h=.36)
    hot = {9: CORAL, 10: CORAL, 11: CORAL, 17: TEAL, 24: CORN, 30: TEAL}
    for i in range(35):
        p.box(.42 + (i % 7) * .82, 2.0 + (i // 7) * .86, .64, .64, hot.get(i, '#F1E0C0'), .16)
    for i, c in enumerate((CORAL, TEAL, CORN)):
        y = 6.75 + i * 1.75
        p.box(.4, y, p.W - .8, 1.45, CARD, .25), p.box(.4, y, .28, 1.45, c, .12), p.words(1.05, y + .38, (3.3, 2.5, 3.6)[i], c=INK, h=.20), p.words(1.05, y + .84, (2.0, 2.9, 1.7)[i])
    out.append(p.done())
    # pictures
    p = Page()
    p.dot(.95, 1.35, .40, ROSE), p.words(1.6, 1.15, 2.2, 1.4)
    p.box(.4, 2.1, p.W - .8, 5.0, '#A9CBDD', .25), p.dot(4.6, 3.5, .62, '#F3D07A'), p.shape([(.4, 6.0), (2.2, 4.3), (3.6, 5.6), (4.5, 4.9), (6.02, 6.2), (6.02, 6.9), (.4, 6.9)], SAGE), p.box(.4, 6.35, p.W - .8, .75, '#C9B487', .2)
    p.words(.5, 7.45, 4.6, 3.4)
    p.box(.4, 8.55, p.W - .8, 3.9, '#E9B7A2', .25), p.dot(2.4, 10.5, 1.15, CORAL), p.box(3.1, 9.7, 1.9, 1.9, '#F6E3C0', .2)
    out.append(p.done())
    # shelves
    p = Page()
    p.words(.5, 1.05, 2.4, c=INK, h=.36)
    for i, (a, b) in enumerate(((SAND, CORAL), ('#CFE0D3', TEAL), ('#D9E2EC', BLUE), ('#F4E3BB', CORN), ('#EBD3D0', ROSE), ('#DAD4E6', LILAC))):
        x, y = .4 + (i % 2) * 2.98, 1.95 + (i // 2) * 3.35
        p.box(x, y, 2.66, 2.4, a, .25), p.words(x + .1, y + 2.62, (1.9, 1.5)[i % 2], c=INK, h=.17)
        (p.dot(x + 1.33, y + 1.2, .72, b) if i in (0, 3, 4) else p.box(x + .73, y + .55, 1.2, 1.35, b, .2))
    p.box(.4, p.H - 1.7, p.W - .8, 1.1, CORAL, .4), p.box(2.2, p.H - 1.25, 2.0, .2, '#FBE4D4', .1)
    out.append(p.done())
    # how it is going
    p = Page()
    p.words(.5, 1.05, 2.6, c=INK, h=.36), p.box(.4, 1.9, p.W - .8, 4.7, CARD, .3)
    for a, b, c in ((-90, 130, TEAL), (130, 215, CORN), (215, 270, CORAL)):
        p.d.arc(p.at(1.55, 2.6, 4.87, 5.92), a, b, c, round(.62 * PPC))
    for i, h in enumerate((1.2, 1.9, 1.5, 2.6, 2.1, 3.0)):
        p.box(.62 + i * .94, 10.6 - h, .56, h, BLUE if i != 5 else CORAL, .12)
    p.box(.4, 10.75, p.W - .8, .07, LINE, 0), p.box(.4, 11.25, 2.65, 1.3, '#CFE0D3', .25), p.box(3.37, 11.25, 2.65, 1.3, '#F4E3BB', .25)
    out.append(p.done())
    # a song
    p = Page('#F6E6CB')
    p.box(.6, 1.6, p.W - 1.2, p.W - 1.2, LILAC, .3), p.dot(p.W / 2, 1.6 + (p.W - 1.2) / 2, 1.55, CORN), p.dot(p.W / 2, 1.6 + (p.W - 1.2) / 2, .42, '#F6E6CB')
    p.words(.65, 7.5, 3.3, c=INK, h=.32), p.words(.65, 8.1, 2.0)
    p.box(.6, 9.1, p.W - 1.2, .14, LINE, .07), p.box(.6, 9.1, 2.1, .14, CORAL, .07), p.dot(2.7, 9.17, .22, CORAL)
    p.dot(p.W / 2, 11.0, .85, CORAL), p.shape([(p.W / 2 - .22, 10.6), (p.W / 2 - .22, 11.4), (p.W / 2 + .42, 11.0)], CARD), p.dot(1.35, 11.0, .42, SAND), p.dot(p.W - 1.35, 11.0, .42, SAND)
    out.append(p.done())
    # a form
    p = Page()
    p.words(.5, 1.05, 3.1, c=INK, h=.36), p.words(.5, 1.75, 4.6, 3.3)
    for i, w in enumerate((2.6, 3.4, 1.7, 3.0)):
        y = 3.0 + i * 1.75
        p.words(.5, y, 1.1), p.box(.4, y + .35, p.W - .8, 1.05, '#E2D0AF', .25), p.box(.46, y + .41, p.W - .92, .93, CARD, .20), p.box(.8, y + .78, w, .18, INK, .09)
    p.box(.4, 10.95, p.W - .8, 1.4, SAGE, .4), p.box(2.1, 11.55, 2.2, .22, '#EEF1DF', .1)
    out.append(p.done())
    # tiles
    p = Page('#DCE3DC')
    c = (CORAL, SAND, TEAL, BLUE, CORN, ROSE, SAGE, CARD, LILAC, TEAL, SAND, CORAL, BLUE, CORN, CARD, SAGE)
    for i in range(16):
        p.box(.48 + (i % 4) * 1.42, 3.9 + (i // 4) * 1.62, 1.16, 1.16, c[i], .30)
    p.box(.48, 1.25, p.W - .96, 2.15, CARD, .35), p.dot(1.55, 2.32, .58, CORN), p.words(2.6, 1.95, 2.6, 1.8, c=LINE, h=.22, gap=.46)
    p.box(.3, 10.75, p.W - .6, 1.75, '#F0ECDD', .5)
    for i in range(4):
        p.box(.62 + i * 1.37, 11.05, 1.12, 1.12, (SAGE, BLUE, CORAL, INK)[i], .30)
    out.append(p.done())
    return out


def cloud(w, h, size, seed):
    """Soft blotches of about size pixels, from 0 to 1."""
    r, a = np.random.default_rng(seed), np.zeros((h, w), np.float32)
    for k, amp in ((1, .55), (2, .28), (5, .17)):
        g = r.random((max(2, round(h / size * k)) + 2, max(2, round(w / size * k)) + 2)).astype(np.float32)
        a += amp * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))
    return a


def dying(seed, hit):
    """A display that has given up: black, a stain of magenta and green, and stuck columns."""
    r = random.Random(seed)
    w, h = round(2 * GX * PPC / 2), round(2 * GY * PPC / 2)
    k = PPC / 2
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = x / k - GX, GY - y / k
    a = np.ones((h, w, 3), np.float32) * np.array([.045, .048, .058], np.float32)

    def blot(cx, cy, rx, ry, dark, mid, core, s):
        nonlocal a
        f = 1 - np.hypot((x - cx) / rx, (y - cy) / ry) + 1.5 * (cloud(w, h, 60, s) - .5)
        for lo, hi, c in ((-.02, .10, dark), (.06, .40, mid), (.36, .95, core)):
            t = np.clip((f - lo) / (hi - lo), 0, 1)[..., None]
            t = t * t * (3 - 2 * t)
            a = a * (1 - t) + np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) * t
    dx, dy = -hit[0] / GX, -hit[1] / GY
    cx, cy = hit[0] + dx * r.uniform(1.5, 2.6), hit[1] + dy * r.uniform(2.2, 4.2)
    blot(cx + r.uniform(-.8, .8), cy + dy * r.uniform(1.6, 2.6), r.uniform(1.3, 1.8), r.uniform(1.4, 2.3), '#123A31', '#3A8262', '#93BE97', seed + 1)
    blot(cx, cy, r.uniform(1.4, 2.0), r.uniform(1.6, 2.6), '#35183F', '#963A75', '#CF7FA6', seed + 2)
    for _ in range(r.randint(4, 7)):
        px, wd, c = cx + r.gauss(0, 1.3), r.uniform(.025, .07), r.choice(('#B23A86', '#3F9C6E', '#3F9C6E', '#8E6FB8', '#C9C6BC'))
        t = np.clip(1.4 - np.abs(x - px) / wd, 0, 1) * r.uniform(.45, .95) * np.clip(.55 + (y * r.choice((-1, 1))) / GY * .6, .15, 1)
        a = a * (1 - t[..., None]) + np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) * t[..., None]
    edge = (np.abs(x) > GX - .24) | (np.abs(y) > GY - .26)
    a[edge] = (.035, .037, .043)
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def lit(T, im, power, broken=False):
    """A picture that gives off light, laid over the glass by position."""
    a = np.asarray(im.convert('RGBA'), np.float32) / 255
    b = bpy.data.images.new('screen', im.width, im.height)
    b.pixels.foreach_set(a[::-1].ravel())
    b.update()
    w = Wire(T, 'screen')
    at = w.node('TexCoord', 3)
    uv = w.node('Mapping', i0=at, i1=(.5, .5, 0), i3=(.5 / GX, .5 / GY, 1))
    c = w.node('TexImage', props={'image': b, 'extension': 'EXTEND'}, i0=uv)
    smear = w.ramp(w.noise(w.node('Mapping', i0=at, i2=(0, 0, .7), i3=(1, .35, 1)), 1.3, 4, .6), .48, .68, 0, .16)
    if not broken:
        return w.out(Base_Color=w.mix(smear, lin('#0F1013'), lin('#8D9296')), Emission_Color=c, Emission_Strength=power, Roughness=.16, Specular_IOR_Level=.5)
    # each splinter leans its own way, so each has its own grey
    tone, near = w.node('NewGeometry', 8), w.node('Attribute', 2, {'attribute_name': 'near'})
    k = w.math('ADD', w.math('MULTIPLY', w.math('POWER', tone, 3.0), .27), w.math('MULTIPLY', w.math('POWER', tone, 1.6), w.math('MULTIPLY', near, .60)))
    base = w.mix(k, w.mix(smear, lin('#0D0F12'), lin('#70777C')), lin('#AEB9BC'))
    return w.out(Base_Color=base, Emission_Color=c, Emission_Strength=w.math('MULTIPLY', w.ramp(tone, 0, 1, .55, 1.15), power), Roughness=.14, Specular_IOR_Level=.5)


# ---- breaking the glass ----------------------------------------------------
def clip(poly, edge):
    """Keep the part of a shape inside a convex outline. Each corner carries the width of the crack that starts there."""
    for i, a in enumerate(edge):
        b = edge[(i + 1) % len(edge)]
        ex, ey = b[0] - a[0], b[1] - a[1]
        side = [ex * (p[1] - a[1]) - ey * (p[0] - a[0]) for p in poly]
        out = []
        for j, p in enumerate(poly):
            q, s, t = poly[(j + 1) % len(poly)], side[j], side[(j + 1) % len(poly)]
            if s >= 0:
                out.append(p)
            if (s >= 0) != (t >= 0):
                u = s / (s - t)
                out.append((p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, 0 if s >= 0 else p[2]))
        poly = out
        if len(poly) < 3:
            return []
    return poly


def shrink(poly):
    """Pull every side in by half the width of its crack."""
    P = [p for i, p in enumerate(poly) if math.dist(p[:2], poly[i - 1][:2]) > .004]
    n, out = len(P), []
    if n < 3:
        return []
    for i in range(n):
        o, p, q = P[i - 1], P[i], P[(i + 1) % n]
        a, b = (p[0] - o[0], p[1] - o[1]), (q[0] - p[0], q[1] - p[1])
        la, lb = math.hypot(*a), math.hypot(*b)
        n1, n2 = (-a[1] / la, a[0] / la), (-b[1] / lb, b[0] / lb)
        d1, d2, det = o[2], p[2], n1[0] * n2[1] - n1[1] * n2[0]
        if abs(det) > .35:
            out.append((p[0] + (d1 * n2[1] - d2 * n1[1]) / det, p[1] + (n1[0] * d2 - n2[0] * d1) / det))
        else:
            out.append((p[0] + (n1[0] + n2[0]) / 2 * (d1 + d2) / 2, p[1] + (n1[1] + n2[1]) / 2 * (d1 + d2) / 2))
    area = sum(out[i - 1][0] * out[i][1] - out[i][0] * out[i - 1][1] for i in range(n)) / 2
    return out if area > .0025 else []


def web(T, seed, hit, gap=1.0, lost=.20):
    """The front glass as splinters round the place that took the blow, and the holes where some fell out."""
    r = random.Random(seed)
    edge = [p[:2] for p in rounded(GX + .03, GY + .03, GR, 6, 2)]
    n = r.randint(17, 21) if gap == 1 else r.randint(11, 14)      # fewer, wider cracks when the page still shows
    turn = r.uniform(0, 6.28)

    class Ray:
        def __init__(s, q, wide):
            s.q, s.wide, s.w = q, wide, [(r.uniform(.3, .8), r.uniform(0, 6.28), r.uniform(.02, .06)), (r.uniform(1.2, 2.4), r.uniform(0, 6.28), r.uniform(.004, .014))]

        def at(s, d):
            q = s.q + sum(a * math.sin(k * d * 1.7 + p) for k, p, a in s.w) * min(1, 1.6 / (d + .4))
            return hit[0] + d * math.cos(q), hit[1] + d * math.sin(q)

    near_by = lambda far: math.exp(-(far / 1.7) ** 2)
    rays = [Ray(turn + 2 * PI * (i + r.uniform(-.30, .30)) / n, gap * r.choice((.012, .016, .020, .034, .046))) for i in range(n)]
    V, F, near, holes = [], [], [], ([], [])

    def piece(a, b, lo, hi, w0, w1):
        def run(ray, d0, d1, w):
            m = max(1, int(abs(d1 - d0) / .5))
            return [(*ray.at(d0 + (d1 - d0) * j / m), w * (1 + 1.6 * math.exp(-(d0 + (d1 - d0) * j / m) / 1.5))) for j in range(m)]
        poly = run(a, lo[0], hi[0], a.wide) + [(*a.at(hi[0]), w1)] + run(b, hi[1], lo[1], b.wide) + [(*b.at(lo[1]), w0)]
        poly = clip(orient(poly), edge)
        if not poly:
            return
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        far = math.dist((cx, cy), hit)
        if far < 2.0 and r.random() < lost:
            k = len(holes[0])
            holes[0].extend((p[0], p[1], GLASS - .012) for p in poly)
            holes[1].append(tuple(range(k, k + len(poly))))
            return
        poly = shrink(poly)
        if not poly:
            return
        k, q = len(V), r.uniform(0, 6.28)
        run = [(x - cx) * math.cos(q) + (y - cy) * math.sin(q) for x, y in poly]
        lean = (.010 + .030 * near_by(far)) / max(.2, max(map(abs, run)))          # tip it, but never under the layer below
        V.extend((x, y, GLASS + .012 + .030 * near_by(far) + lean * u) for (x, y), u in zip(poly, run))
        F.append(tuple(range(k, k + len(poly))))
        near.extend([near_by(far)] * len(poly))

    def orient(p):
        # corners run anticlockwise; each carries the crack that starts there, so a turned list shifts them by one
        s = sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))
        if s > 0:
            return p
        q = p[::-1]
        return [(q[i][0], q[i][1], q[(i + 1) % len(q)][2]) for i in range(len(q))]

    def wedge(a, b, lo, w0):
        while min(lo) < 15.5:
            grow = r.uniform(1.45, 2.0) if min(lo) < 1.6 else r.uniform(1.8, 3.4)
            hi = (lo[0] * grow * r.uniform(.9, 1.12), lo[1] * grow * r.uniform(.9, 1.12))
            w1 = gap * r.choice((.010, .014, .022, .030))
            p, q = a.at(lo[0]), b.at(lo[1])
            if math.dist(p, q) > 1.25 and r.random() < .55:        # a long crack splits in two on the way
                c = Ray((a.q + b.q) / 2 + r.uniform(-.25, .25) * (b.q - a.q), r.choice((.012, .016, .024)))
                m = (lo[0] + lo[1]) / 2
                off = lambda d: abs((q[0] - p[0]) * (c.at(d)[1] - p[1]) - (q[1] - p[1]) * (c.at(d)[0] - p[0]))
                d = min((m * (.6 + .01 * j) for j in range(70)), key=off)
                wedge(a, c, (lo[0], d), w0), wedge(c, b, (d, lo[1]), w0)
                return
            piece(a, b, lo, hi, w0, w1)
            lo, w0 = hi, w1

    start = [.30 * r.uniform(.85, 1.15) for _ in rays]
    for i in range(n):
        a, b = rays[i], rays[(i + 1) % n]
        if i == n - 1:
            b = Ray(b.q + 2 * PI, b.wide)
            b.w = rays[0].w
        wedge(a, b, (start[i], start[(i + 1) % n]), .02)
    me = T.mesh(V, F, 'web', smooth=False)
    at = me.attributes.new('near', 'FLOAT', 'POINT')
    at.data.foreach_set('value', np.array(near, np.float32))
    return me, (T.mesh(*holes, 'holes', smooth=False) if holes[1] else None)


def sliver(T, r, long, wide):
    """One thin, pointed splinter of glass."""
    n = r.choice((3, 3, 4, 5))
    q = sorted(r.uniform(0, 2 * PI) for _ in range(n))
    P = [(long / 2 * math.cos(a), wide / 2 * math.sin(a) + r.uniform(-.2, .2) * wide) for a in q]
    if abs(sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(n))) < .5 * long * wide * .5:
        P = [(-long / 2, -wide * r.uniform(.1, .5)), (long / 2, r.uniform(-.3, .3) * wide), (-long * r.uniform(.1, .4), wide * .5)]
    m = len(P)
    V = [(x, y, 0) for x, y in P] + [(x, y, .055) for x, y in P]
    return T.mesh(V, [tuple(range(m))[::-1], tuple(range(m, 2 * m))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], 'sliver', smooth=False)


# ---- the phone -------------------------------------------------------------
def setup(T):
    prof = [(.60, 0), (.24, 0), (.09, .045), (.015, .17), (0, .32), (0, .60), (.015, .76), (.06, .89), (.13, .955), (.20, LIP), (.262, .945), (.295, .88), (.31, GLASS - .03)]
    rubber = [T.mat(c, rough=.66, spec=.34, var=.08, hue=.01, mottle=.10, mscale=1.3, bump=.10, bscale=30) for c in ('#30343A', '#38383B', '#2C333D', '#3B3835', '#313836')]
    white = Wire(T, 'crack')                              # the cracks: bright where they catch the sun, dull where they do not
    at = white.node('TexCoord', 3)
    c = white.mix(white.ramp(white.noise(at, 1.1, 4, .6), .38, .60), lin('#7F888B'), lin('#F3F3EC'))
    white.out(Base_Color=c, Roughness=.7, Specular_IOR_Level=.3)
    return dict(case=frame(T, prof, 'case'), rubber=rubber, pages=pages(), slab=slab(T, GX + .02, GY + .02, GR, GLASS), under=slab(T, GX + .02, GY + .02, GR, GLASS - .02),
                screens=[lit(T, p, 1.4) for p in pages()], white=white.m, dark=T.mat('#5B6266', rough=.6, spec=.3, var=.2, hue=.02, metal=.2, mottle=.35, mscale=4), deep=T.mat('#1D2023', rough=.7, spec=.2),
                key=T.box(.16, 1.15, .24, .06), vol=T.box(.16, .95, .24, .06),
                glass=T.mat('#DCE6E2', rough=.10, spec=.5, var=.13, hue=.01, coat=1), black=T.mat('#23262A', rough=.16, spec=.5, var=.2, hue=0, coat=1))


def make(T, k, state, i, rnd, g):
    """Build one phone inside the group g, centred on it, lying on its back."""
    good, on = state == 'good', state == 'mixed'
    p = T.group((0, 0, 0), (0, 0, math.radians(max(-9, min(9, rnd.gauss(0, 5))) if good else rnd.uniform(*((6, 15) if on else (9, 30))) * (-1) ** i)), rnd.uniform(.985, 1.015), g)
    skin = k['rubber'][(i * 2 + (not good)) % 5]
    for d, y, m in ((1, 2.0, 'key'), (-1, 3.1, 'vol'), (-1, 1.8, 'vol')):
        T.put(k[m], skin, (d * HX, y, .36), parent=p)
    if good:
        T.put(k['case'], skin, parent=p)
        T.put(k['slab'], k['screens'][i % 10], parent=p)
        return
    sx, sy = ((1, 1), (-1, 1), (-1, -1), (1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1), (1, 1))[i % 9]
    hit = (sx * (GX - rnd.uniform(.55, 1.15)), sy * (GY - rnd.uniform(.7, 1.6)))
    # the case is squashed where it landed
    me, off = k['case'].copy(), rnd.uniform(0, 40)
    for v in me.vertices:
        f = max(0, 1 - math.hypot(v.co.x - sx * HX, v.co.y - sy * HY) / 1.7)
        if f:
            q = noise.noise(v.co * 1.9 + Vector((off, 0, 0)))
            v.co += Vector((-sx * .34 * f, -sy * .34 * f, (.10 * q - .06) * f * (v.co.z > .5)))
    T.put(me, skin, parent=p)
    T.put(k['under'], k['deep'] if on else k['white'], parent=p)
    if on:                                                # dropped once, and the page still shows behind the cracks
        T.put(web(T, 170 + i, hit, 2.6, 0)[0], lit(T, k['pages'][(i * 3 + 1) % 10], 1.2, True), parent=p)
        return
    glass, holes = web(T, 70 + i, hit)
    T.put(glass, lit(T, dying(500 + 9 * i, hit), .95, True), parent=p)
    if holes:
        T.put(holes, k['dark'], parent=p)
    # glass ground to powder where it struck
    for _ in range(34):
        q, d = rnd.uniform(0, 6.28), abs(rnd.gauss(0, .42))
        s = rnd.uniform(.05, .17)
        T.put(sliver(T, rnd, s * 1.5, s), k['glass'], (hit[0] + d * math.cos(q), hit[1] + d * math.sin(q), GLASS + rnd.uniform(.01, .05)), (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), rnd.uniform(0, 6)), parent=p)
    # splinters thrown out over the table
    turn, n = p.rotation_euler.z, 0
    for _ in range(400):
        x, y = sx * HX + rnd.gauss(sx * .8, 1.5), sy * HY + rnd.gauss(-sy * .9, 2.0)
        L = rnd.choice((.25, .35, .45, .6, .8, 1.1, 1.5))
        wx, wy = x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn)
        if max(abs(wx), abs(wy)) > CELL / 2 - .2 - L / 2 or (abs(x) < HX + .22 and abs(y) < HY + .22):
            continue
        T.put(sliver(T, rnd, L, L * rnd.uniform(.28, .6)), k['black'] if n % 5 == 4 else k['glass'], (x, y, .015), (rnd.uniform(-.12, .12), rnd.uniform(-.12, .12), rnd.uniform(0, 6)), parent=p)
        n += 1
        if n > 21:
            break

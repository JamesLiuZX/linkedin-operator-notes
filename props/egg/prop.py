# SPDX-License-Identifier: GPL-3.0-or-later
"""Hen's eggs. Whole, cracked but holding, or broken on the table."""
import math
import random

from table import PI, pool, wobble

ONE, MANY = 'egg', 'eggs'
CELL = 9.0                                   # centimetres from one egg to the next
STATES = {'good': 10, 'mixed': 7, 'bad': 9}
WORDS = {'good': 'whole', 'mixed': 'cracked', 'bad': 'broken'}
TABLE = 'denim'
SAYS = 'Easy to break, hard to put back.'
GOOD_FOR = ['a rate with a middle state', 'errands', 'anything fragile']

L, W = 5.7, 4.4


def radius(t):                               # t from 0 to 1 along the long axis
    a = PI * t
    return W / 2 * math.sin(a) * (1 + .10 * math.cos(a)), L * (.5 - .5 * math.cos(a))


def half(T, seed):
    """Half a shell with a torn edge."""
    f = wobble(seed, ((2, .30), (5, .22), (9, .20), (17, .16)))
    rnd, v, n = random.Random(seed), 72, 16
    lip = [2.55 + f(2 * PI * i / v) + rnd.uniform(-.13, .13) for i in range(v)]
    V, F = [(0, 0, 0)], []
    for j in range(1, n + 1):
        for i in range(v):
            z = lip[i] * j / n
            r, _ = radius(math.acos(max(-1, min(1, 1 - 2 * z / L))) / PI)
            V.append((r * math.cos(2 * PI * i / v), r * math.sin(2 * PI * i / v), z))
    F += [(0, 1 + (i + 1) % v, 1 + i) for i in range(v)]
    for j in range(n - 1):
        a = 1 + j * v
        F += [(a + i, a + (i + 1) % v, a + v + (i + 1) % v, a + v + i) for i in range(v)]
    return T.mesh(V, F, 'shell')


def setup(T):
    shell = T.mat('#F3E7D3', rough=.62, spec=.25, var=.05, hue=.010, sss=.05, mottle=.03, mscale=2.5, bump=.06, bscale=40)
    yolk = T.mat('#F59A00', rough=.10, spec=.5, var=.03, hue=.006, coat=1, sss=.2)
    dark = T.mat('#4A3B2A', rough=.95, spec=.05, var=0)
    eggs = [T.lathe([(r * k, z - L / 2) for r, z in (radius(i / 28) for i in range(29))], 56, 'egg')
            for k in (.95, .97, .99, 1.0, 1.02, 1.04)]
    return dict(shell=shell, yolk=yolk, dark=dark, white=T.wet('#F6E9C4', .62), leak=T.wet('#FBF0D2', .9), eggs=eggs,
                halves=[half(T, i) for i in range(8)], pools=[pool(T, i, R=2.95, H=.30) for i in range(9)],
                ball=T.lathe([(1.85 * math.cos(PI / 2 * i / 14) ** .8 if i < 14 else 0, 1.3 * math.sin(PI / 2 * i / 14)) for i in range(15)], 48))


def crack(T, k, g, rnd):
    """A dark, forked line and a small hole where the shell gave way, on the side the camera sees."""
    pts, x, y, th = [], rnd.uniform(-2.1, -1.8), rnd.uniform(-.5, .5), rnd.uniform(-.3, .3)
    for i in range(14):
        pts.append((x, y))
        th = th * .5 + rnd.choice((-1, 1)) * rnd.uniform(.4, .95)
        x += .30 * math.cos(th)
        y += .30 * math.sin(th)
    def lift(x, y):
        q = 1 - (x / (L / 2)) ** 2 - (y / (W / 2)) ** 2
        return W / 2 * math.sqrt(max(.02, q)) + .012
    T.put(T.tube([(x, y, lift(x, y)) for x, y in pts], r=.075, v=6, taper=lambda t: .35 + 1.3 * math.sin(PI * t)), k['dark'], parent=g)
    for i in (3, 5, 8, 10):
        a, b = pts[i], pts[i - 1]
        th = math.atan2(a[1] - b[1], a[0] - b[0]) + rnd.choice((-1, 1)) * rnd.uniform(.8, 1.2)
        br = [(a[0] + .34 * j * math.cos(th), a[1] + .34 * j * math.sin(th) + rnd.uniform(-.05, .05)) for j in range(4)]
        T.put(T.tube([(x, y, lift(x, y)) for x, y in br], r=.060, v=6, taper=lambda t: 1 - .8 * t), k['dark'], parent=g)
    cx, cy = pts[7]
    n = 7
    hole = [(cx + rnd.uniform(.55, .95) * math.cos(2 * PI * i / n), cy + rnd.uniform(.5, .8) * math.sin(2 * PI * i / n)) for i in range(n)]
    V = [(cx, cy, lift(cx, cy) + .006)] + [(x, y, lift(x, y) + .006) for x, y in hole]
    T.put(T.mesh(V, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], 'hole', smooth=False), k['dark'], parent=g)


def make(T, k, state, i, rnd, g):
    """Build one egg inside the group g, centred on it, standing on the table."""
    if state in ('good', 'mixed'):
        e = T.group((0, 0, 2.18), (0, 0, rnd.uniform(0, 2 * PI) if state == 'good' else rnd.uniform(-.7, .7)), 1, g)
        T.put(k['eggs'][i % 6], k['shell'], rot=(0, PI / 2 + rnd.gauss(0, .04), 0), parent=e)
        if state == 'mixed':
            crack(T, k, e, rnd)
            q = rnd.uniform(2.0, 3.6)       # on the sunny side, where the leak is not lost in shadow
            T.put(k['pools'][i % 9], k['leak'], (2.05 * math.cos(q), 2.05 * math.sin(q), 0), (0, 0, rnd.uniform(0, 6.28)), rnd.uniform(.55, .68), g)
            T.put(k['pools'][(i + 4) % 9], k['yolk'], (2.75 * math.cos(q), 2.75 * math.sin(q), .10), (0, 0, rnd.uniform(0, 6.28)), rnd.uniform(.20, .27), g)
        return
    T.put(k['pools'][i % 9], k['white'], rot=(0, 0, rnd.uniform(0, 6.28)), parent=g)
    T.put(k['ball'], k['yolk'], (rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), .14), scale=(1, rnd.uniform(.95, 1.05), rnd.uniform(.85, 1.05)), parent=g)
    t = rnd.uniform(0, 6.28)
    for q, far in ((t, 2.55), (t + rnd.uniform(1.6, 2.6), 2.75))[:2 if i % 3 else 1]:
        o = T.put(rnd.choice(k['halves']), k['shell'], (far * math.cos(q), far * math.sin(q), .95),
                  (rnd.uniform(-.55, .55), rnd.uniform(-.45, .45), rnd.uniform(0, 6.28)), .74, g)
        T.thick(o, .05)
    for _ in range(rnd.randint(3, 6)):
        q, r = rnd.uniform(0, 6.28), rnd.uniform(2.4, 3.6)
        s = rnd.uniform(.12, .26)
        V = [(s * rnd.uniform(.5, 1.1) * math.cos(2 * PI * j / 5), s * rnd.uniform(.5, 1.1) * math.sin(2 * PI * j / 5), 0) for j in range(5)]
        o = T.put(T.mesh(V, [(0, 1, 2, 3, 4)], 'crumb', smooth=False), k['shell'], (r * math.cos(q), r * math.sin(q), .06), (rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), 0), parent=g)
        T.thick(o, .05)

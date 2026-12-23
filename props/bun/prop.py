# SPDX-License-Identifier: GPL-3.0-or-later
"""Swedish cinnamon buns in paper cases. Sold: only the case and crumbs are left."""
import math
import random

from table import PI

ONE, MANY = 'bun', 'buns'
CELL = 9.6
STATES = {'good': 9, 'bad': 10}
WORDS = {'good': 'sold', 'bad': 'left over'}
TABLE = 'denim'
SAYS = 'Bought too many.'
GOOD_FOR = ['a shop', 'orders nobody needed', 'a large true count']


def case(T, seed):
    """A pleated paper case, slightly squashed."""
    rnd = random.Random(seed)
    n, v = 26, 26 * 8
    sq, ph = rnd.uniform(.03, .08), rnd.uniform(0, 6.28)
    rows = [(0, .10), (1.4, .10), (3.05, .10), (3.2, .18), (3.55, 1.0), (3.95, 1.75), (4.25, 2.15)]
    V, F = [(0, 0, .10)], []
    lean = [rnd.uniform(-.10, .10) for _ in range(n)]
    for j, (r, z) in enumerate(rows[1:]):
        k = max(0, j - 1) / 4                      # the floor is flat, the wall is pleated
        for i in range(v):
            th = 2 * PI * i / v
            p = math.cos(n * th)
            sharp = abs(p) ** .6 * (1 if p > 0 else -1)
            rr = r * (1 + sq * math.cos(2 * th + ph)) + .17 * k * sharp + lean[i * n // v] * k * .5
            V.append((rr * math.cos(th), rr * math.sin(th), z + .10 * k * math.sin(3 * th + ph)))
    F += [(0, 1 + i, 1 + (i + 1) % v) for i in range(v)]
    for j in range(len(rows) - 2):
        a = 1 + j * v
        F += [(a + i, a + (i + 1) % v, a + v + (i + 1) % v, a + v + i) for i in range(v)]
    return T.mesh(V, F, 'case')


def coil(seed, turns=2.55, out=3.0):
    """The path of the dough, from the outside in, rising to the middle."""
    rnd = random.Random(seed)
    a0, wob = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
    N = 150
    P = []
    for i in range(N + 1):
        t = i / N
        r = out * (1 - t) ** .92 * (1 + .035 * math.sin(7 * t * 6.28 + wob))
        th = a0 + turns * 2 * PI * t
        P.append((r * math.cos(th), r * math.sin(th), 1.35 - .55 * max(0, 1 - t / .07) + .95 * t ** 1.2 + .05 * math.sin(11 * t * 6.28 + wob)))
    return P


def setup(T):
    crust = [T.mat(c, rough=.64, spec=.28, var=.09, hue=.010, coat=.04, mottle=.30, mscale=1.1, bump=.45, bscale=6) for c in ('#B56F2C', '#A8622A', '#C07E38')]
    fill = T.mat('#3E1E0E', rough=.35, spec=.5, var=.05, coat=.35, bump=.5, bscale=9)
    paper = T.mat('#EFE5D0', rough=.85, spec=.15, var=.03, hue=.004, mottle=.05, mscale=.8)
    grease = T.mat('#C9A877', rough=.55, spec=.35, var=.10, mottle=.28, mscale=1.1)
    sugar = T.mat('#F6F1E6', rough=.55, spec=.4, var=.02)
    buns = []
    for i in range(6):
        P = coil(i)
        body = T.tube(P, r=.80, v=18, taper=lambda t: (1.04 - .22 * t) * min(1, .30 + t / .06) ** .5)
        q = [(x * 1.0, y * 1.0, z) for x, y, z in P]
        # the cinnamon shows in the groove, half a turn's pitch further in
        N, step = len(P) - 1, 1 / 2.55
        groove = []
        for k in range(int(N * (1 - step))):
            a, b = P[k], P[min(N, k + round(N * step))]
            groove.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + .26))
        buns.append((body, T.tube(groove, r=.30, v=8), P))
    disc = T.lathe([(0, .13), (2.3, .13), (2.9, .125), (3.0, .11)], 48, 'stain')
    return dict(crust=crust, fill=fill, paper=paper, grease=grease, sugar=sugar, buns=buns, cases=[case(T, i) for i in range(7)], disc=disc,
                cube=T.box(.24, .20, .18, bevel=.03, seg=1), crumb=T.lathe([(0, 0), (.13, .03), (.15, .10), (.07, .17), (0, .18)], 7, 'crumb'))


def make(T, k, state, i, rnd, g):
    c = T.put(k['cases'][i % 7], k['paper'], rot=(rnd.gauss(0, .007), rnd.gauss(0, .007), rnd.uniform(0, 6.28)), scale=(1, 1, 1 if state == 'bad' else rnd.uniform(.75, 1)), parent=g)
    T.thick(c, .03)
    if state == 'bad':
        body, groove, P = k['buns'][i % 6]
        b = T.group((rnd.gauss(0, .06), rnd.gauss(0, .06), 0), (rnd.gauss(0, .03), rnd.gauss(0, .03), rnd.uniform(0, 6.28)), rnd.uniform(.97, 1.04), g)
        T.put(body, k['crust'][i % 3], parent=b)
        T.put(groove, k['fill'], parent=b)
        for _ in range(rnd.randint(24, 34)):
            p = P[rnd.randrange(8, len(P))]
            T.put(k['cube'], k['sugar'], (p[0] + rnd.gauss(0, .30), p[1] + rnd.gauss(0, .30), p[2] + rnd.uniform(.60, .74)),
                  (rnd.uniform(-.6, .6), rnd.uniform(-.6, .6), rnd.uniform(0, 6.28)), rnd.uniform(.7, 1.35), b)
        return
    T.put(k['disc'], k['grease'], (rnd.gauss(0, .15), rnd.gauss(0, .15), .03), (0, 0, rnd.uniform(0, 6.28)), (rnd.uniform(.82, .95), rnd.uniform(.72, .95), 1), g)
    for _ in range(rnd.randint(12, 20)):
        q, r = rnd.uniform(0, 6.28), 2.7 * math.sqrt(rnd.random())
        T.put(k['crumb'], k['crust'][rnd.randrange(3)], (r * math.cos(q), r * math.sin(q), .15), (rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0, 6.28)), rnd.uniform(.6, 1.9), g)
    for _ in range(rnd.randint(2, 5)):
        q, r = rnd.uniform(0, 6.28), 2.6 * math.sqrt(rnd.random())
        T.put(k['cube'], k['sugar'], (r * math.cos(q), r * math.sin(q), .15), (0, 0, rnd.uniform(0, 6.28)), rnd.uniform(.7, 1.1), g)

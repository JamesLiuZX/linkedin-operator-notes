# SPDX-License-Identifier: GPL-3.0-or-later
"""Bake a prop into cut-outs, once. After this no picture needs Blender.

  python studio/bake.py egg --look /tmp/egg.jpg     a quick look, about 15 seconds
  python studio/bake.py egg                         the real thing, a few minutes

Reads   props/egg/prop.py
Writes  props/egg/sheet.webp   every variant, cut out, already lit
        props/egg/shade.webp   its shadow, white where dark (half size)
        props/egg/prop.json    where each variant sits, its size, its words
"""
import argparse
import importlib.util
import json
import math
import os
import random
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

from table import PI, SUN_HEIGHT, SUN_TURN, Table, lin  # noqa: E402

CELL_PX = 192                     # one thing's place on the table, in pixels, at twice the size a desktop shows
TABLES = {'denim': '#5F86A8', 'moss': '#6F9A6A', 'ochre': '#B39A5E', 'chalk': '#C0C7BF'}


def load(name):
    p = os.path.join(ROOT, 'props', name, 'prop.py')
    spec = importlib.util.spec_from_file_location('prop_' + name.replace('-', '_'), p)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def reach(group):
    """The space a thing and its shadow take up, measured from its own centre."""
    dg = bpy.context.evaluated_depsgraph_get()
    kx = math.cos(math.radians(SUN_TURN)) / math.tan(math.radians(SUN_HEIGHT))
    ky = math.sin(math.radians(SUN_TURN)) / math.tan(math.radians(SUN_HEIGHT))
    body, cast, low = [], [], []
    stack = [group]
    while stack:
        o = stack.pop()
        stack += list(o.children)
        if o.type not in ('MESH', 'FONT') or o.hide_render:
            continue
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        M = np.array(e.matrix_world)
        co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        e.to_mesh_clear()
        if not len(co):
            continue
        body.append([co.min(0), co.max(0)])
        z = np.maximum(co[:, 2], 0)
        sh = np.stack([co[:, 0] + z * kx, co[:, 1] - z * ky], 1)
        cast.append([sh.min(0), sh.max(0)])
        low.append(co[:, 2].min())
    c = np.array(group.matrix_world)[:3, 3]
    lo = np.min([b[0] for b in body], 0) - c
    hi = np.max([b[1] for b in body], 0) - c
    slo, shi = np.min([b[0] for b in cast], 0) - c[:2], np.max([b[1] for b in cast], 0) - c[:2]
    return lo, hi, np.minimum(lo[:2], slo), np.maximum(hi[:2], shi), min(low)


def soften(k, w, h):
    """Let each shadow fade to nothing before its tile ends, so a thing alone on a flat table has no faint oblong round it."""
    k = k.copy()
    n = 6
    r = np.ones((h, w), np.float32)
    for i in range(n):
        f = ((i + .5) / n) ** 1.5
        r[i, :], r[h - 1 - i, :] = np.minimum(r[i, :], f), np.minimum(r[h - 1 - i, :], f)
        r[:, i], r[:, w - 1 - i] = np.minimum(r[:, i], f), np.minimum(r[:, w - 1 - i], f)
    for y in range(0, k.shape[0] - h + 1, h):
        for x in range(0, k.shape[1] - w + 1, w):
            t = k[y:y + h, x:x + w]
            rim = np.concatenate([t[1], t[-2], t[:, 1], t[:, -2]])
            b = min(.12, float(np.percentile(rim, 85)))
            k[y:y + h, x:x + w] = np.clip((t - b) / (1 - b), 0, 1) * r
    return k


def lab(rgb):
    """sRGB 0..1 to CIE Lab."""
    c = np.asarray(rgb, np.float64)
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    x = c @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / np.array([.95047, 1, 1.08883])
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def squint(name):
    """Can the states be told apart when a hundred of them are the size of a thumbnail?
    Looks at each state's average place on the table: 8 or more in colour passes, 4 or more in grey is good."""
    d = os.path.join(ROOT, 'props', name)
    J = json.load(open(d + '/prop.json'))
    sheet = np.asarray(Image.open(d + '/sheet.webp').convert('RGBA')).astype(np.float32) / 255
    shade = Image.open(d + '/shade.webp').convert('L').resize((sheet.shape[1], sheet.shape[0]))
    shade = np.asarray(shade).astype(np.float32) / 255
    C, x0, y0 = J['cell'], int(J['ox'] - .40 * J['cell']), int(J['oy'] - .42 * J['cell'])
    out = {}
    for t, h in TABLES.items():
        g = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        mean = {}
        for s, ids in J['states'].items():
            acc = []
            for k in ids:
                cx, cy = (k % J['cols']) * J['w'], (k // J['cols']) * J['h']
                # everything the thing adds, averaged over one place on the table
                q, z = sheet[cy:cy + J['h'], cx:cx + J['w']], shade[cy:cy + J['h'], cx:cx + J['w']]
                a = q[..., 3:4]
                floor = g * (1 - np.clip(z / .8, 0, 1)[..., None] * .52)
                px = q[..., :3] * a + floor * (1 - a)
                acc.append(g + (px - g).sum((0, 1)) / (C * C))
            mean[s] = np.mean(acc, 0)
        L = {s: lab(np.clip(v, 0, 1)) for s, v in mean.items()}
        keys = list(L)
        out[t] = {f'{a}/{b}': (round(float(np.linalg.norm(L[a] - L[b])), 1), round(float(abs(L[a][0] - L[b][0])), 1))
                  for i, a in enumerate(keys) for b in keys[i + 1:]}
    cover = {s: round(float(np.mean([(sheet[(k // J['cols']) * J['h']:(k // J['cols'] + 1) * J['h'], (k % J['cols']) * J['w']:(k % J['cols'] + 1) * J['w'], 3] > .5).sum() for k in ids])) / C / C * 100) for s, ids in J['states'].items()}
    print(f'SQUINT {name} (colour, grey): ' + '; '.join(t + ' ' + ', '.join(f'{k} {v[0]}, {v[1]}' for k, v in d.items()) for t, d in out.items()))
    print(f'COVER {name}: ' + ', '.join(f'{s} fills {v}% of its place' for s, v in cover.items()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('prop')
    ap.add_argument('--look', help='write one quick picture here and stop')
    ap.add_argument('--table', help='denim, moss, ochre or chalk (for --look)')
    ap.add_argument('--each', type=int, default=0, help='with --look: how many of each state')
    ap.add_argument('--spp', type=int, default=0)
    ap.add_argument('--px', type=int, default=0, help='pixels per place')
    ap.add_argument('--squint', action='store_true', help='only repeat the thumbnail test on what is baked')
    a = ap.parse_args()
    if a.squint:
        return squint(a.prop)
    P = load(a.prop)
    t0 = time.time()
    order = [s for s in ('good', 'mixed', 'bad') if s in P.STATES]

    if a.look:
        n = a.each or 5
        rows = [(s, i) for s in order for i in range(n)]
        cell, px = P.CELL, a.px or 150
        W, H = cell * n, cell * len(order)
        T = Table(w=W, h=H, px=(n * px, len(order) * px), spp=a.spp or 16, ground=TABLES[a.table or P.TABLE])
        kit = P.setup(T)
        for k, (s, i) in enumerate(rows):
            rnd = random.Random(f'{a.prop}/{s}/{i}')
            at = ((k % n + .40 - n / 2) * cell, (len(order) / 2 - k // n - .42) * cell, 0)
            P.make(T, kit, s, i, rnd, T.group(at))
        tmp = tempfile.mktemp('.png')
        T.shoot(tmp)
        Image.open(tmp).convert('RGB').save(a.look, quality=88)
        os.remove(tmp)
        print(f'LOOK {a.look}  rows: {", ".join(order)}  {time.time() - t0:.0f}s')
        return

    px = a.px or CELL_PX
    ppc = px / P.CELL
    kinds = [(s, i) for s in order for i in range(P.STATES[s])]
    T = Table(w=10, h=10, px=(64, 64), spp=a.spp or 40, ground='#9A9A92', cutout=True)
    kit = P.setup(T)
    groups = []
    for k, (s, i) in enumerate(kinds):
        g = T.group((k * 60 - 30 * len(kinds), 0, 0))
        P.make(T, kit, s, i, random.Random(f'{a.prop}/{s}/{i}'), g)
        groups.append(g)
    bpy.context.view_layer.update()
    R = [reach(g) for g in groups]
    for (s, i), r in zip(kinds, R):
        size = r[1] - r[0]
        if r[4] < -.35 or r[4] > .12:
            print(f'WARN {s} {i}: lowest point is {r[4]:.2f} cm from the table')
        if max(size[:2]) > P.CELL * 1.02:
            print(f'WARN {s} {i}: {size[0]:.1f} x {size[1]:.1f} cm is wider than its place ({P.CELL} cm)')
    m = .25
    x0, y0 = np.min([r[2] for r in R], 0) - m
    x1, y1 = np.max([r[3] for r in R], 0) + m
    bw, bh = math.ceil((x1 - x0) * ppc / 2) * 2, math.ceil((y1 - y0) * ppc / 2) * 2   # pixels, even
    cols = min(6, len(kinds))
    rows = math.ceil(len(kinds) / cols)
    W, H = cols * bw, rows * bh
    S = T.S
    W, H = W + W % 2, H + H % 2
    S.render.resolution_x, S.render.resolution_y = W, H
    S.camera.data.ortho_scale = max(W, H) / ppc
    for k, g in enumerate(groups):
        cx = (k % cols) * bw / ppc - x0 - W / ppc / 2
        cy = H / ppc / 2 - (k // cols) * bh / ppc - y1
        g.location = (cx, cy, 0)
    d = tempfile.mkdtemp()
    # 1. The things, lit by sun, sky and the light the table throws back. The table itself is not seen.
    T.ground.is_shadow_catcher = False
    T.ground.visible_camera = False
    t1 = T.shoot(d + '/thing.png')
    # 2. The same view with only the table's shadows added.
    T.ground.is_shadow_catcher = True
    T.ground.visible_camera = True
    S.render.resolution_percentage = 50
    S.cycles.samples = max(16, (a.spp or 40) // 2)
    t2 = T.shoot(d + '/cast.png')
    im = Image.open(d + '/thing.png').convert('RGBA')
    thing = np.asarray(im).astype(np.float32) / 255
    cast = np.asarray(Image.open(d + '/cast.png').convert('RGBA')).astype(np.float32) / 255
    ao = np.asarray(im.getchannel('A').resize((W // 2, H // 2), Image.BOX)).astype(np.float32) / 255
    aa = cast[..., 3]
    k = np.clip((aa - ao) / np.maximum(1 - ao, 1e-3), 0, 1)
    k[ao > .96] = 0
    im = Image.fromarray((k * 255).astype(np.uint8))
    under = Image.fromarray(((ao > .96) * 255).astype(np.uint8))
    grown = im
    for _ in range(4):                      # let the shadow run a little way under the thing, so no pale edge shows
        grown = Image.composite(grown.filter(ImageFilter.MaxFilter(3)), im, under)
    grown = Image.fromarray((soften(np.asarray(grown).astype(np.float32) / 255, bw // 2, bh // 2) * 255).astype(np.uint8))
    out = os.path.join(ROOT, 'props', a.prop)
    Image.fromarray((thing * 255).astype(np.uint8)).save(out + '/sheet.webp', quality=88, alpha_quality=95, method=6)
    grown.save(out + '/shade.webp', quality=80, method=6)
    J = dict(name=a.prop, soft=1, one=P.ONE, many=P.MANY, table=P.TABLE, cell_cm=P.CELL, cell=round(px * getattr(P, 'CLOSER', 1)), w=bw, h=bh, cols=cols,
             ox=round(float(-x0 * ppc), 2), oy=round(float(y1 * ppc), 2),
             says=getattr(P, 'SAYS', ''), good_for=getattr(P, 'GOOD_FOR', []),
             words={s: P.WORDS[s] for s in order}, states={s: [k for k, (q, _) in enumerate(kinds) if q == s] for s in order},
             size_cm=[round(float(v), 1) for v in np.median([r[1] - r[0] for r, (s, _) in zip(R, kinds) if s == 'good'], 0)])
    json.dump(J, open(out + '/prop.json', 'w'), indent=1)
    kb = [os.path.getsize(f'{out}/{f}') // 1024 for f in ('sheet.webp', 'shade.webp')]
    print(f'BAKED {a.prop}: {len(kinds)} cut-outs of {bw} x {bh} px, sheet {W} x {H}, {kb[0]} + {kb[1]} KB, render {t1:.0f} + {t2:.0f}s')
    squint(a.prop)


main()

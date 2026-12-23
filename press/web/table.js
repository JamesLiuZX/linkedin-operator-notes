// SPDX-License-Identifier: MIT
// One table, seen from straight above. This file lays out the picture everywhere:
// on the page, on the cards, in the clip and in the email. Nothing here is a chart
// library and nothing opens a 3D program: the things were baked once, as cut-outs.

export const TABLES = {
  //        table      its shadow: 52% as light, same colour, a touch bluer
  denim: ['#5F86A8', '#254562'],
  moss:  ['#6F9A6A', '#23522F'],
  ochre: ['#B39A5E', '#584F1A'],
  chalk: ['#C0C7BF', '#5A645B'],
};
export const FPS = 12;                 // stop motion: twelve pictures a second, no easing
const X = 0.40, Y = 0.42;              // where a thing stands in its place, so its shadow has room
const ORDER = ['good', 'mixed', 'bad'];

// ---- the same shuffle every time, from the job's own name
export function dice(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    let t = (h += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const surface = (w, h) => {
  const c = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, h);
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const x = c.getContext('2d', { willReadFrequently: false });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  return [c, x];
};

// ---- the cupboard
const shelf = new Map();
export function loadProp(base, name) {
  const key = base + name;
  if (!shelf.has(key)) shelf.set(key, (async () => {
    const at = `${base}${name}/`;
    const pic = async (f) => createImageBitmap(await (await fetch(at + f)).blob());
    const [meta, sheet, shade] = await Promise.all([fetch(at + 'prop.json').then((r) => r.json()), pic('sheet.webp'), pic('shade.webp')]);
    return { ...meta, sheet, shade, tint: new Map() };
  })());
  return shelf.get(key);
}

// The shadow sheet holds "how dark", 0 to 1. Turn it into what to multiply this table by.
function tinted(prop, table) {
  if (prop.tint.has(table)) return prop.tint.get(table);
  const [g, s] = TABLES[table].map(rgb), r = g.map((v, i) => s[i] / v);
  const [c, x] = surface(prop.shade.width, prop.shade.height);
  x.drawImage(prop.shade, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const k = Math.min(1, p[i] / 204);
    for (let j = 0; j < 3; j++) p[i + j] = 255 * (1 - k * (1 - r[j]));
    p[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  prop.tint.set(table, c);
  return c;
}

// Linoleum: the table's colour with a little mottling, so it reads as a surface and not a fill.
function ground(w, h, table, roll) {
  const [c, x] = surface(w, h), [r, g, b] = rgb(TABLES[table][0]);
  x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, w, h);
  const [n, nx] = surface(256, 256), d = nx.createImageData(256, 256), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const v = roll() < .5 ? 0 : 255; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 5 + roll() * 7; }
  nx.putImageData(d, 0, 0);
  const cell = Math.max(256, w / 3);
  x.globalCompositeOperation = 'soft-light';
  for (let yy = 0; yy < h; yy += cell) for (let xx = 0; xx < w; xx += cell) x.drawImage(n, xx, yy, cell, cell);
  const [m, mx] = surface(9, 9), e = mx.createImageData(9, 9), q = e.data;
  for (let i = 0; i < q.length; i += 4) { const v = roll() < .5 ? 0 : 255; q[i] = q[i + 1] = q[i + 2] = v; q[i + 3] = 26 * roll(); }
  mx.putImageData(e, 0, 0);
  x.drawImage(m, 0, 0, w, h);
  return c;
}

// Spread the odd ones evenly: the best of 400 shuffles, so no reader sees a pattern that is not there.
function scatter(kinds, cols, roll) {
  const n = kinds.length, rows = Math.ceil(n / cols), odd = (k) => k !== 'good';
  let best = null, low = Infinity;
  for (let t = 0; t < (n > 1500 ? 1 : 400); t++) {
    const a = kinds.slice();
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const q = [0, 0, 0, 0]; let run = 0;
    for (let i = 0; i < n; i++) if (odd(a[i])) {
      q[(i % cols < cols / 2 ? 0 : 1) + (Math.floor(i / cols) < rows / 2 ? 0 : 2)]++;
      if (i % cols > 1 && odd(a[i - 1]) && odd(a[i - 2])) run++;
      if (i >= 2 * cols && odd(a[i - cols]) && odd(a[i - 2 * cols])) run++;
    }
    const s = Math.max(...q) - Math.min(...q) + 3 * run;
    if (s < low) { low = s; best = a; }
  }
  return best;
}

export class Table {
  /** counts: {good, mixed, bad}. cols: things across, ten unless we draw a very large true count. */
  constructor(canvas, { prop, counts, table, seed, cols = 10, rows }) {
    Object.assign(this, { canvas, prop, table: table || prop.table, cols, seed });
    const roll = dice(seed);
    const want = ORDER.flatMap((k) => Array(counts[k] || 0).fill(k));
    this.n = want.length;
    this.rows = rows || Math.ceil(this.n / cols);
    const start = scatter(want, cols, roll), S = prop.states, last = {};
    const draw = (k) => {           // never the same cut-out twice in a row
      const ids = S[k]; let id; do id = ids[Math.floor(roll() * ids.length)]; while (ids.length > 1 && id === last[k]);
      return (last[k] = id);
    };
    this.things = start.map((kind, slot) => ({ kind, slot, is: draw(kind), was: draw('good'), jx: (roll() + roll() - 1) * .045, jy: (roll() + roll() - 1) * .045, steps: [] }));
    this.plan(want, roll);
    this.roll = roll;
  }

  // Beat one: all alike. Beat two: the odd ones turn. Beat three: they walk to the bottom.
  plan(want, roll) {
    const T = this.things, at = T.map((_, i) => i), odd = T.filter((t) => t.kind !== 'good');
    this.hold = 6; this.turn = Math.min(16, 6 + odd.length);
    const order = odd.map((t) => [roll(), t]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    order.forEach((t, i) => { t.turns = this.hold + Math.round((i * this.turn) / Math.max(1, order.length)); });
    let f = this.hold + this.turn + 7, swaps = 0;
    const pairs = [];
    for (let s = T.length - 1; s >= 0; s--) {
      const k = want[s];
      if (T[at[s]].kind === k) continue;
      let t = s - 1; while (t >= 0 && T[at[t]].kind !== k) t--;
      if (t < 0) continue;
      pairs.push([at[s], s, t], [at[t], t, s]);
      [at[s], at[t]] = [at[t], at[s]]; swaps++;
    }
    const step = Math.min(1.35, 48 / Math.max(1, swaps)), LEN = 4;
    this.LEN = LEN;
    pairs.forEach(([i, from, to], j) => {
      const thing = T[i], prev = thing.steps.at(-1);
      let begin = Math.round(f + Math.floor(j / 2) * step);
      if (prev && begin < prev.f + LEN) begin = prev.f + LEN;
      thing.steps.push({ f: begin, from, to });
    });
    this.sortedAt = Math.max(f, ...T.flatMap((t) => t.steps.map((p) => p.f + LEN)));
    this.frames = this.sortedAt + 1;
  }

  size(width) {
    const w = Math.round(width), h = Math.round((w / this.cols) * this.rows);
    if (this.canvas.width === w && this.canvas.height === h && this.floor) return;
    this.canvas.width = w; this.canvas.height = h;
    this.floor = ground(w, h, this.table, dice(this.seed + '/table'));
    [this.sc, this.sx] = surface(w / 2, h / 2);
    this.cell = w / this.cols;
  }

  spot(slot, t) { return [((slot % this.cols) + X + t.jx) * this.cell, (Math.floor(slot / this.cols) + Y + t.jy) * this.cell]; }

  // Where everything is at one frame.
  state(f) {
    return this.things.map((t) => {
      const id = t.kind === 'good' || f >= t.turns ? t.is : t.was;
      let slot = t.slot, xy = null, moving = false;
      for (const s of t.steps) {
        if (f >= s.f + this.LEN) slot = s.to;
        else if (f >= s.f) {
          const u = Math.floor(f - s.f + 1) / this.LEN, a = this.spot(s.from, t), b = this.spot(s.to, t);
          xy = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; moving = true;
          break;
        }
      }
      const jump = t.kind !== 'good' && f === t.turns;
      return { t, id, moving, jump, xy: xy || this.spot(slot, t), slot };
    }).sort((a, b) => a.moving - b.moving || a.slot - b.slot);
  }

  /** f: a frame number, 'mixed' for the shuffled picture, or 'last' for the sorted one. */
  draw(f = 'last') {
    const g = this.canvas.getContext('2d'), P = this.prop, W = this.canvas.width, H = this.canvas.height;
    if (f === 'last') f = this.frames; if (f === 'mixed') f = this.hold + this.turn + 1;
    const list = this.state(f), k = this.cell / P.cell, shade = tinted(P, this.table), sx = this.sx;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'source-over'; g.drawImage(this.floor, 0, 0);
    sx.globalCompositeOperation = 'source-over'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, W / 2, H / 2);
    sx.globalCompositeOperation = 'darken';                      // shadows merge, they never double up
    for (const { id, xy } of list) {
      const u = (id % P.cols) * P.w, v = Math.floor(id / P.cols) * P.h;
      sx.drawImage(shade, u / 2, v / 2, P.w / 2, P.h / 2, (xy[0] - P.ox * k) / 2, (xy[1] - P.oy * k) / 2, (P.w * k) / 2, (P.h * k) / 2);
    }
    g.globalCompositeOperation = 'multiply'; g.drawImage(this.sc, 0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    for (const { id, xy, jump } of list) {
      const u = (id % P.cols) * P.w, v = Math.floor(id / P.cols) * P.h, z = jump ? k * 1.08 : k;
      g.drawImage(P.sheet, u, v, P.w, P.h, xy[0] - P.ox * z, xy[1] - P.oy * z, P.w * z, P.h * z);
    }
    this.at = f;
  }

  /** Play from the first frame to the last. Calls tell(beat) as each beat begins. */
  play(tell = () => {}) {
    cancelAnimationFrame(this.raf);
    const t0 = performance.now(); let shown = -1, beat = '';
    return new Promise((done) => {
      const tick = (now) => {
        const f = Math.min(this.frames, Math.floor(((now - t0) / 1000) * FPS));
        if (f !== shown) {
          this.draw(f); shown = f;
          const b = f < this.hold ? 'alike' : f < this.hold + this.turn ? 'turn' : f < this.sortedAt ? 'sort' : 'done';
          if (b !== beat) tell((beat = b));
        }
        if (f >= this.frames) done(); else this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    });
  }

  /** Count the finished picture. Every thing gets a flat colour of its own; what still shows is counted. */
  proof(f = 'last') {
    if (f === 'last') f = this.frames;
    const P = this.prop, W = 1000, H = Math.round((W / this.cols) * this.rows), old = this.cell;
    this.cell = W / this.cols;
    const list = this.state(f); this.cell = old;
    const k = W / this.cols / P.cell, ids = new Int32Array(W * H).fill(-1), full = new Int32Array(this.n);
    const [c, x] = surface(P.w * k, P.h * k), masks = new Map();
    const mask = (id) => {
      if (!masks.has(id)) {
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(P.sheet, (id % P.cols) * P.w, Math.floor(id / P.cols) * P.h, P.w, P.h, 0, 0, c.width, c.height);
        const d = x.getImageData(0, 0, c.width, c.height).data, m = [];
        for (let i = 3; i < d.length; i += 4) if (d[i] > 127) m.push((i - 3) / 4);
        masks.set(id, m);
      }
      return masks.get(id);
    };
    list.forEach(({ id, xy }, i) => {
      const ox = Math.round(xy[0] - P.ox * k), oy = Math.round(xy[1] - P.oy * k);
      for (const m of mask(id)) {
        const px = ox + (m % c.width), py = oy + Math.floor(m / c.width); full[i]++;
        if (px >= 0 && px < W && py >= 0 && py < H) ids[py * W + px] = i;
      }
    });
    const seen = new Int32Array(this.n); for (const i of ids) if (i >= 0) seen[i]++;
    const counts = { good: 0, mixed: 0, bad: 0 }; let least = 1;
    list.forEach(({ id }, i) => {
      const part = seen[i] / full[i]; least = Math.min(least, part);
      if (part < .6) return;                                      // mostly hidden or off the edge: not counted
      for (const s of ORDER) if ((P.states[s] || []).includes(id)) counts[s]++;
    });
    return { counts, least: Math.round(least * 100) / 100, table: ids.reduce((a, v) => a + (v < 0), 0) / ids.length };
  }
}

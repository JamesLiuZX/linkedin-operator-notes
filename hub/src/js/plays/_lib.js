// hub/src/js/plays/_lib.js
//
// The shared engine behind every play's tool. A play is one piece of product
// management craft (reading a retention curve, sizing a test, pricing a plan)
// with a tool that does its arithmetic in the browser. Every tool has the same
// shape, so a reader learns it once:
//
//   inputs on the left: a case to start from, or their own data pasted in
//   outputs on the right: a chart, the numbers that matter and one verdict
//
// Nothing here calls a server or a model. The same input always gives the same
// answer, and scripts/plays-check.mjs tests the arithmetic in every tool.
//
// A play module exports `compute(model)` (pure, tested in Node) and
// `mount(root, ctx)` (the page). mountWorkbench() below does the wiring that
// every tool shares: case tabs, the data box, recompute on edit, errors,
// downloads, "copy the result", a link to this exact result (the case and the
// settings, kept in the address after the #, so it works on a static site and
// nothing is sent anywhere), and a side panel that stays in view on a wide
// screen while the result changes.

export const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/* ------------------------------------------------------------ numbers */

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs) => (xs.length ? sum(xs) / xs.length : NaN);
export const round = (x, d = 0) => {
  const k = 10 ** d;
  return Math.round(x * k) / k;
};

/** Thousands separators, a fixed number of decimals, and a real minus sign never used. */
export function fmt(x, d = 0) {
  if (x == null || Number.isNaN(x)) return "n/a";
  if (!Number.isFinite(x)) return x > 0 ? "no limit" : "n/a";
  return Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
/** A share as a percentage: pct(0.234) is "23.4%". */
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? "n/a" : `${fmt(x * 100, d)}%`);
/** A difference in percentage points, signed: pp(0.031) is "+3.1 pts". */
export const pp = (x, d = 1) => (x == null || Number.isNaN(x) ? "n/a" : `${x >= 0 ? "+" : "-"}${fmt(Math.abs(x) * 100, d)} pts`);
export const money = (x, d = 0, cur = "$") => (x == null || Number.isNaN(x) ? "n/a" : `${x < 0 ? "-" : ""}${cur}${fmt(Math.abs(x), d)}`);
export const signed = (x, d = 1, unit = "%") => (x == null || Number.isNaN(x) ? "n/a" : `${x >= 0 ? "+" : "-"}${fmt(Math.abs(x), d)}${unit}`);

/** Reads "12%", "0.12", "1,200", "$4.50" or "4.5k" as a number. Percent signs become shares. */
export function num(v) {
  if (typeof v === "number") return v;
  let s = String(v ?? "").trim().replace(/[$£€,\s]/g, "");
  if (!s) return NaN;
  let k = 1;
  if (/%$/.test(s)) {
    k = 0.01;
    s = s.slice(0, -1);
  } else if (/k$/i.test(s)) {
    k = 1e3;
    s = s.slice(0, -1);
  } else if (/m$/i.test(s)) {
    k = 1e6;
    s = s.slice(0, -1);
  }
  const x = Number(s);
  return Number.isFinite(x) ? x * k : NaN;
}

/* ------------------------------------------------------------- stats */

/** Standard normal CDF (Abramowitz and Stegun 26.2.17, error under 7.5e-8). */
export function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

/** Inverse standard normal CDF (Acklam's rational approximation, relative error under 1.15e-9). */
export function normPpf(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  let q, r;
  if (p < lo) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Wilson score interval for a proportion: [low, high] at confidence 1 - alpha. */
export function wilson(k, n, alpha = 0.05) {
  if (!n) return [NaN, NaN];
  const z = normPpf(1 - alpha / 2);
  const p = k / n;
  const den = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

/** Upper tail of a chi-square with k degrees of freedom (series and continued fraction for the incomplete gamma). */
export function chi2Sf(x, k) {
  if (x <= 0) return 1;
  const a = k / 2;
  const xx = x / 2;
  const lnG = lnGamma(a);
  if (xx < a + 1) {
    let sumv = 1 / a;
    let term = sumv;
    for (let n = 1; n < 500; n++) {
      term *= xx / (a + n);
      sumv += term;
      if (Math.abs(term) < Math.abs(sumv) * 1e-14) break;
    }
    return 1 - sumv * Math.exp(-xx + a * Math.log(xx) - lnG);
  }
  let b = xx + 1 - a;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-xx + a * Math.log(xx) - lnG) * h;
}

function lnGamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** A small seeded random generator (mulberry32), so simulations give the same answer every time. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------- tables */

/**
 * Reads pasted CSV or TSV (or a spreadsheet copy, which arrives as tabs).
 * Returns { headers, rows } with rows as arrays of trimmed strings.
 */
export function parseTable(text) {
  const src = String(text ?? "").replace(/\r\n?/g, "\n").trim();
  if (!src) return { headers: [], rows: [] };
  const first = src.split("\n")[0];
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const out = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      out.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  out.push(row);
  const rows = out.filter((r) => r.some((c) => c !== ""));
  const headers = rows.shift() || [];
  return { headers, rows };
}

export function toCSV(headers, rows) {
  const q = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(q).join(",")).join("\n");
}

/** A small HTML table from headers and rows of already-formatted strings. */
export function table(headers, rows, { cls = "", align = [] } = {}) {
  const a = (i) => (align[i] ? ` class="${align[i]}"` : "");
  return `<div class="pt-wrap"><table class="pt ${cls}"><thead><tr>${headers.map((h, i) => `<th${a(i)}>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ""}>${(r.cells || r).map((c, i) => `<td${a(i)}>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;
}

/* -------------------------------------------------------------- charts */

// The width, in CSS pixels, the workbench is drawing a result into. It is set
// only while a tool's render() runs, and stays 0 in Node, so the tests and the
// media script draw every chart at its usual size.
const DRAW = { width: 0 };
// Below this width a chart is drawn at the width it is shown, one unit to a
// pixel, so its words keep their real size instead of shrinking with it.
const TIGHT = 600;

const niceStep = (span, ticks) => {
  const raw = span / Math.max(1, ticks);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
};

/** Evenly spaced round numbers covering [lo, hi]. */
export function ticks(lo, hi, n = 5) {
  if (!(hi > lo)) return [lo];
  const step = niceStep(hi - lo, n);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(round(v, 10));
  return out;
}

/**
 * A line chart as an SVG string. Series are drawn in order, so put the one
 * that matters last. Styling lives in plays.css: .pc-* classes and the
 * page's --c colour.
 *
 *   series: [{ name, points: [[x, y], ...], tone: "c"|"ink"|"muted"|"ok"|"bad"|"warn", dash, width, dots, label }]
 *   bands:  [{ y0, y1, label, tone }]   horizontal ranges, for benchmarks
 *   vlines: [{ x, label, tone }]        vertical markers
 *   marks:  [{ x, y, label, tone }]     labelled points
 *
 * w and h are the drawing's size in its own units (640 by 320 unless given).
 * Inside a workbench narrower than 600 pixels the chart is drawn at the width
 * it is shown instead, taller for its width, with fewer x ticks, and marked
 * .is-tight, so plays.css can set its words in real pixels.
 */
export function lineChart({ series = [], bands = [], vlines = [], marks = [], xLabel = "", yLabel = "", xFmt = (v) => fmt(v), yFmt = (v) => fmt(v), xDomain, yDomain, w: wAsked, h: hAsked, xTicks = 6, yTicks = 5, title = "" }) {
  let w = wAsked ?? 640;
  let h = hAsked ?? 320;
  const tight = DRAW.width > 0 && DRAW.width < TIGHT && w > DRAW.width;
  if (tight) {
    const shown = Math.max(280, Math.round(DRAW.width));
    // A chart drawn at the default size grows taller on a phone; one drawn at a size of its own keeps its shape.
    h = Math.round(h * (shown / w) * (hAsked == null ? 1.5 : 1));
    w = shown;
    xTicks = Math.min(xTicks, Math.max(3, Math.floor((w - 70) / 52)));
  }
  // The axis title sits above the plot, so it never shares a line with a marker's label.
  const pad = { l: 52, r: 18, t: yLabel ? 34 : 16, b: 40 };
  const all = series.flatMap((s) => s.points);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]).concat(bands.flatMap((b) => [b.y0, b.y1]));
  const [x0, x1] = xDomain || [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = yDomain || [Math.min(0, ...ys), Math.max(...ys)];
  if (!yDomain) {
    const yt = ticks(y0, y1, yTicks);
    y1 = Math.max(y1, yt[yt.length - 1]);
  }
  const X = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (w - pad.l - pad.r);
  const Y = (v) => h - pad.b - ((v - y0) / (y1 - y0 || 1)) * (h - pad.t - pad.b);
  const yt = ticks(y0, y1, yTicks);
  const xt = ticks(x0, x1, xTicks).filter((v) => v >= x0 && v <= x1);
  const path = (pts) => pts.filter((p) => Number.isFinite(p[1])).map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  // A mark's label goes above and to the right of its point, or wherever, of
  // twelve places around it, it stays inside the plot and clears the dots and
  // the labels already placed (else wherever it overlaps least). Widths are
  // estimated from the characters, at the size plays.css sets.
  const fs = tight ? 12.5 : 11;
  const wide = (text) => String(text).length * fs * 0.58 + 4;
  const taken = [
    ...vlines.filter((v) => v.label).map((v) => ({ l: X(v.x) + 5, r: X(v.x) + 5 + wide(v.label), t: pad.t + 11 - fs, b: pad.t + 14 })),
    ...marks.map((m) => ({ l: X(m.x) - 6, r: X(m.x) + 6, t: Y(m.y) - 6, b: Y(m.y) + 6 })),
  ];
  const markLabel = (m) => {
    const px = X(m.x);
    const py = Y(m.y);
    const lw = wide(m.label);
    const up = fs + 4;
    const tries = [
      [px + 9, py - 9, "start"], [px - 9, py - 9, "end"], [px, py - 12, "middle"],
      [px + 9, py - 9 - up, "start"], [px - 9, py - 9 - up, "end"],
      [px + 9, py + 9 + fs, "start"], [px - 9, py + 9 + fs, "end"], [px, py + 14 + fs, "middle"],
      [px + 9, py - 9 - 2 * up, "start"], [px - 9, py - 9 - 2 * up, "end"],
      [px + 9, py + 9 + fs + up, "start"], [px - 9, py + 9 + fs + up, "end"],
    ];
    const box = ([x, y, a]) => {
      const l = a === "end" ? x - lw : a === "middle" ? x - lw / 2 : x;
      // The glyphs' own box, with 2 units of air around it.
      return { l: l - 2, r: l + lw + 2, t: y - fs - 2, b: y + 0.35 * fs + 2 };
    };
    const clash = (b) =>
      // Inside the plot, clear of the tick labels to its left and below it.
      (b.l < pad.l || b.r > w || b.t < pad.t - 4 || b.b > h - pad.b ? 1e9 : 0) +
      taken.reduce((sum, o) => sum + Math.max(0, Math.min(b.r, o.r) - Math.max(b.l, o.l)) * Math.max(0, Math.min(b.b, o.b) - Math.max(b.t, o.t)), 0);
    let at = tries[0];
    let worst = Infinity;
    for (const t of tries) {
      const c = clash(box(t));
      if (c < worst) [at, worst] = [t, c];
      if (!c) break;
    }
    taken.push(box(at));
    return `<text class="pc-mark-l t-${m.tone || "ink"}" x="${at[0].toFixed(1)}" y="${at[1].toFixed(1)}"${at[2] === "start" ? "" : ` text-anchor="${at[2]}"`}>${esc(m.label)}</text>`;
  };
  return `<svg class="pc${tight ? " is-tight" : ""}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title || yLabel)}" preserveAspectRatio="xMidYMid meet">
    ${bands.map((b) => `<rect class="pc-band t-${b.tone || "muted"}" x="${pad.l}" y="${Y(b.y1).toFixed(1)}" width="${w - pad.l - pad.r}" height="${Math.max(1, Y(b.y0) - Y(b.y1)).toFixed(1)}"/>${b.label ? `<text class="pc-band-l t-${b.tone || "muted"}" x="${w - pad.r - 6}" y="${(Y(b.y1) + 13).toFixed(1)}" text-anchor="end">${esc(b.label)}</text>` : ""}`).join("")}
    ${yt.map((v) => `<line class="pc-grid" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="pc-tick" x="${pad.l - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${esc(yFmt(v))}</text>`).join("")}
    ${xt.map((v) => `<text class="pc-tick" x="${X(v).toFixed(1)}" y="${h - pad.b + 18}" text-anchor="middle">${esc(xFmt(v))}</text>`).join("")}
    <line class="pc-axis" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(y0).toFixed(1)}" y2="${Y(y0).toFixed(1)}"/>
    ${vlines.map((v) => `<line class="pc-vline t-${v.tone || "ink"}" x1="${X(v.x).toFixed(1)}" x2="${X(v.x).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/>${v.label ? `<text class="pc-vline-l t-${v.tone || "ink"}" x="${(X(v.x) + 5).toFixed(1)}" y="${pad.t + 11}">${esc(v.label)}</text>` : ""}`).join("")}
    ${series
      .map(
        (s) => `<path class="pc-line t-${s.tone || "c"}${s.dash ? " dash" : ""}" d="${path(s.points)}" style="stroke-width:${s.width || 2.5}"/>
      ${s.dots ? s.points.filter((p) => Number.isFinite(p[1])).map((p) => `<circle class="pc-dot t-${s.tone || "c"}" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.2"/>`).join("") : ""}
      ${s.label ? (() => { const last = s.points.filter((p) => Number.isFinite(p[1])).at(-1); return last ? `<text class="pc-series-l t-${s.tone || "c"}" x="${(X(last[0]) - 4).toFixed(1)}" y="${(Y(last[1]) - 8).toFixed(1)}" text-anchor="end">${esc(s.label)}</text>` : ""; })() : ""}`
      )
      .join("")}
    ${marks.map((m) => `<circle class="pc-mark t-${m.tone || "ink"}" cx="${X(m.x).toFixed(1)}" cy="${Y(m.y).toFixed(1)}" r="5"/>${m.label ? markLabel(m) : ""}`).join("")}
    ${xLabel ? `<text class="pc-label" x="${(pad.l + (w - pad.r)) / 2}" y="${h - 6}" text-anchor="middle">${esc(xLabel)}</text>` : ""}
    ${yLabel ? `<text class="pc-label" x="12" y="14" text-anchor="start">${esc(yLabel)}</text>` : ""}
  </svg>`;
}

/**
 * Horizontal bars, one row per item, with an optional range per bar.
 *   rows: [{ label, value, lo, hi, tone, note }]
 */
export function barRows(rows, { max, fmtV = (v) => fmt(v, 1), zero = 0 } = {}) {
  const vals = rows.flatMap((r) => [r.value, r.hi ?? r.value, r.lo ?? r.value]).filter(Number.isFinite);
  const hi = max ?? Math.max(...vals.map(Math.abs), 1e-9);
  const lo = Math.min(zero, ...vals);
  const span = Math.max(hi, ...vals) - lo || 1;
  const at = (v) => ((v - lo) / span) * 100;
  return `<div class="pbars">${rows
    .map((r) => {
      const a = at(Math.min(zero, r.value));
      const b = at(Math.max(zero, r.value));
      return `<div class="pbar t-${r.tone || "c"}">
        <span class="pbar-l">${r.label}</span>
        <span class="pbar-track"><i style="left:${a.toFixed(2)}%;width:${Math.max(0.6, b - a).toFixed(2)}%"></i>${
          Number.isFinite(r.lo) && Number.isFinite(r.hi) ? `<em style="left:${at(r.lo).toFixed(2)}%;width:${Math.max(0.4, at(r.hi) - at(r.lo)).toFixed(2)}%"></em>` : ""
        }${lo < zero ? `<b style="left:${at(zero).toFixed(2)}%"></b>` : ""}</span>
        <span class="pbar-v">${fmtV(r.value)}${r.note ? `<small>${r.note}</small>` : ""}</span>
      </div>`;
    })
    .join("")}</div>`;
}

/** The big numbers at the top of a result. stats: [{ k, v, sub, tone }] */
export function statRow(stats) {
  return `<div class="pstats">${stats
    .map((s) => `<div class="pstat${s.tone ? ` t-${s.tone}` : ""}"><span>${s.k}</span><b>${s.v}</b>${s.sub ? `<small>${s.sub}</small>` : ""}</div>`)
    .join("")}</div>`;
}

/** The one sentence a tool ends on. tone: ok, warn, bad or c. */
export const verdict = (text, tone = "c", label = "The read") => `<div class="pverdict t-${tone}"><span>${esc(label)}</span><p>${text}</p></div>`;

/** A short list of things to watch, each a line of HTML. */
export const notes = (items, label = "Watch for") =>
  items.length ? `<div class="pnotes"><span>${esc(label)}</span><ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul></div>` : "";

/* ------------------------------------------------------------- browser */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function download(name, text, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const debounce = (fn, ms = 180) => {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};

/** The example data a play page carries, keyed by case id. */
export function pageData(root) {
  const el = root.querySelector("[data-play-data]") || document.querySelector("[data-play-data]");
  try {
    return el ? JSON.parse(el.textContent) : {};
  } catch {
    return {};
  }
}

/* --------------------------------------------------- a link to a result */

// A tool's state goes after the # in the address: the case, then every setting
// that is a number, a choice or a tick. The part after the # is never sent to a
// server, and text a reader types or pastes is never put in it.
const CASE_KEY = "case";

/** The state in the address, or null when the # holds none (an anchor such as #tool). */
function linkedState() {
  const h = typeof location === "undefined" ? "" : location.hash.slice(1);
  if (!h.includes("=")) return null;
  const s = new URLSearchParams(h);
  return s.get(CASE_KEY) ? s : null;
}

/** The settings in a form that a link can carry, as [name, value] pairs. Free text is left out. */
function linkSettings(form) {
  const out = [];
  for (const el of form.querySelectorAll("input[name], select[name]")) {
    if (el.disabled || el.name === CASE_KEY) continue;
    const t = String(el.type || "").toLowerCase();
    if (el.tagName === "SELECT") out.push([el.name, el.value]);
    else if (t === "checkbox") out.push([el.name, el.checked ? "1" : "0"]);
    else if (t === "radio") {
      if (el.checked) out.push([el.name, el.value]);
    } else if (t === "number" || t === "range") out.push([el.name, el.value]);
  }
  return out;
}

/** Puts a link's settings back into a form. Returns the fields it changed. */
function applySettings(form, params) {
  const changed = [];
  for (const el of form.querySelectorAll("input[name], select[name]")) {
    if (!params.has(el.name)) continue;
    const v = params.get(el.name);
    const t = String(el.type || "").toLowerCase();
    if (t === "checkbox") {
      if (el.checked !== (v === "1")) (el.checked = v === "1"), changed.push(el);
    } else if (t === "radio") {
      if (el.checked !== (el.value === v)) (el.checked = el.value === v), changed.push(el);
    } else if (el.tagName === "SELECT") {
      if ([...el.options].some((o) => o.value === v) && el.value !== v) (el.value = v), changed.push(el);
    } else if ((t === "number" || t === "range") && el.value !== v) (el.value = v), changed.push(el);
  }
  return changed;
}

/** The tool's own label, and what it reads after a click, for a moment. */
function flash(btn, text, back) {
  const label = btn.querySelector("span") || btn;
  label.textContent = text;
  clearTimeout(btn._flash);
  btn._flash = setTimeout(() => (label.textContent = back), 1600);
}

/**
 * The workbench every play uses.
 *
 *   mountWorkbench(root, {
 *     data,                 { [caseId]: { label, text, ...extra } }  examples, from the page
 *     cases,                [{ id, label }]  the order of the tabs
 *     inputLabel,           what the box holds ("Cohort table, as CSV")
 *     inputHelp,            one line under the box
 *     template,             { name, text }  the blank file a reader downloads
 *     wrap,                 false to keep each line of the box on one line; the default for a .csv or .tsv template
 *     controls(state),      optional HTML for extra inputs (sliders, selects) above the box
 *     readControls(form),   reads those inputs into an object
 *     parse(text, extra),   text to a model; throw an Error with a plain message on bad input
 *     compute(model, opts), the pure arithmetic
 *     render(result, opts), HTML for the output side
 *     summary(result),      plain text for "Copy the result"; the engine adds a link to the result under it
 *     remember,             false when the cases are not the site's three, so a pick is not saved site-wide
 *   })
 *
 * After a reader picks a case or changes a setting, the address holds the case
 * and the settings (#case=vireo&baseline=4.2), so "Copy link" and a reload give
 * back the same result. Text in the data box or in a text field never goes in
 * the link: once the reader has changed the data box, the link opens the tool
 * without it, and says so.
 */
export function mountWorkbench(root, spec) {
  const data = spec.data || {};
  const cases = (spec.cases || Object.keys(data).map((id) => ({ id, label: data[id].label || id }))).filter((c) => data[c.id]);
  const known = (id) => cases.some((c) => c.id === id);
  // Open on the case in a shared link (#case=vireo), else the one in the address
  // (?case=vireo), else the one the reader last picked anywhere on the site, else the first.
  const found = linkedState();
  // A link to a case this play no longer has opens the play as usual.
  const shared = found && (found.get(CASE_KEY) === "own" || known(found.get(CASE_KEY))) ? found : null;
  const linked = shared?.get(CASE_KEY) || "";
  let wanted = "";
  try {
    wanted = new URLSearchParams(location.search).get("case") || localStorage.getItem("hub-case") || "";
  } catch {
    wanted = "";
  }
  const first = [linked, wanted].find(known) || cases[0]?.id || "";
  const start = linked === "own" ? "own" : first;
  let current = start;
  let last = null;
  // Whether the reader has typed into the data box, or into a text field, since the last pick.
  let boxEdited = false;
  let textEdited = false;
  let applying = false;
  const hasBox = spec.box !== false;
  const noWrap = spec.wrap === false || (spec.wrap == null && /\.(csv|tsv)$/i.test(spec.template?.name || ""));

  root.classList.add("pwb");
  root.innerHTML = `
    <div class="pwb-in">
      <div class="pwb-side">
        <div class="pwb-cases" role="tablist" aria-label="Start from a case">
          ${cases.map((c) => `<button type="button" role="tab" data-pcase="${esc(c.id)}" aria-selected="${c.id === start}">${esc(c.label)}</button>`).join("")}
          <button type="button" role="tab" data-pcase="own" aria-selected="${start === "own"}">Your data</button>
        </div>
        <p class="pwb-brief" data-pbrief></p>
        <form class="pwb-controls" data-pcontrols onsubmit="return false"></form>
        <label class="pwb-box"${hasBox ? "" : " hidden"}>
          <span>${esc(spec.inputLabel || "Data")}</span>
          <textarea data-pinput spellcheck="false" rows="${spec.rows || 9}"${noWrap ? ' wrap="off"' : ""}></textarea>
        </label>
        ${spec.inputHelp ? `<p class="pwb-help">${spec.inputHelp}</p>` : ""}
        <div class="pwb-actions">
          ${spec.template ? `<button type="button" class="pbtn ghost" data-ptemplate>Download the template</button>` : ""}
          <button type="button" class="pbtn ghost" data-preset-data>Reset the example</button>
        </div>
        <p class="pwb-error" data-perror role="alert" hidden></p>
        <p class="pwb-fine">Runs in your browser, and nothing you paste leaves this page. A link to a result holds only the case and the settings.</p>
      </div>
      <div class="pwb-out" aria-live="polite">
        <div data-pout></div>
        <div class="pwb-out-foot">
          <button type="button" class="pbtn" data-pcopy><span>Copy the result</span></button>
          <button type="button" class="pbtn ghost" data-plink aria-label="Copy link to this result"><span>Copy link</span></button>
        </div>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const input = $("[data-pinput]");
  const out = $("[data-pout]");
  const err = $("[data-perror]");
  const brief = $("[data-pbrief]");
  const controls = $("[data-pcontrols]");
  const linkBtn = $("[data-plink]");
  const side = $(".pwb-side");
  const outCol = $(".pwb-out");

  const extra = () => (spec.readControls ? spec.readControls(controls) : {});

  function setControls(values) {
    if (!spec.controls) {
      controls.hidden = true;
      return;
    }
    controls.innerHTML = spec.controls(values || {});
    controls.hidden = false;
  }

  /* The link. */
  // A link gives back this result unless the result rests on data the reader typed into the box.
  const exact = () => !(hasBox && boxEdited);
  function state() {
    const p = new URLSearchParams();
    p.set(CASE_KEY, current);
    for (const [k, v] of linkSettings(controls)) p.append(k, v);
    return p;
  }
  // The tool's own section, so a link without the result still opens on the tool.
  const anchor = () => root.closest("[id]")?.id || "";
  const here = () => `${location.origin}${location.pathname}`;
  const link = () => (exact() ? `${here()}#${state()}` : `${here()}${anchor() ? `#${anchor()}` : ""}`);
  /** Writes the state into the address, without a new history entry, or takes a stale one out. */
  function keep() {
    try {
      const url = new URL(location.href);
      if (exact()) url.hash = state().toString();
      else if (linkedState()) url.hash = "";
      else return;
      if (url.href !== location.href) history.replaceState(history.state, "", url.href);
    } catch {
      /* an address that cannot be changed, such as a file opened from disk */
    }
  }
  function linkLabel() {
    linkBtn.setAttribute("aria-label", exact() ? "Copy link to this result" : "Copy link to the tool, without your data");
    linkBtn.title = exact() ? "A link that opens this case with these settings" : "Your data stays on this page, so the link opens the tool, not this result";
  }

  function run({ save = false } = {}) {
    if (applying) return;
    try {
      const opts = extra();
      const model = spec.parse(input.value, opts);
      const result = spec.compute(model, opts);
      last = result;
      // Charts in render() are drawn for the width they will be shown at.
      DRAW.width = out.clientWidth || 0;
      let html;
      try {
        html = spec.render(result, opts);
      } finally {
        DRAW.width = 0;
      }
      out.innerHTML = html;
      err.hidden = true;
      root.classList.remove("has-error");
      spec.after?.(out, result, opts);
    } catch (e) {
      err.textContent = e?.message || String(e);
      err.hidden = false;
      root.classList.add("has-error");
    }
    if (save) keep();
    linkLabel();
  }
  const later = debounce(() => run({ save: true }));

  function pick(id, { remember = true, settings = null, save = false } = {}) {
    current = id;
    boxEdited = false;
    textEdited = false;
    // A play whose cases are not the site's three (spec.remember === false)
    // leaves the reader's site-wide choice alone.
    if (remember && id !== "own" && spec.remember !== false) {
      try {
        localStorage.setItem("hub-case", id);
      } catch {
        /* private mode */
      }
    }
    root.querySelectorAll("[data-pcase]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.pcase === id)));
    if (id === "own") {
      brief.textContent = spec.ownBrief || "Paste your own data in the same shape as the template. Spreadsheet copies work too.";
      input.value = spec.template ? spec.template.text : "";
      setControls(spec.ownControls || data[first]?.controls);
    } else {
      const d = data[id];
      brief.innerHTML = d?.brief ? esc(d.brief) : "";
      input.value = d?.text || "";
      setControls(d?.controls);
    }
    if (settings) {
      // The tool's own listeners hear each change (a unit that follows a select, say); the result is worked out once, after.
      applying = true;
      try {
        for (const el of applySettings(controls, settings)) el.dispatchEvent(new Event("change", { bubbles: true }));
      } finally {
        applying = false;
      }
    }
    run({ save });
  }

  root.addEventListener("click", async (ev) => {
    const c = ev.target.closest("[data-pcase]");
    if (c) return pick(c.dataset.pcase, { save: true });
    if (ev.target.closest("[data-ptemplate]") && spec.template) return download(spec.template.name, spec.template.text);
    if (ev.target.closest("[data-preset-data]")) return pick(current === "own" ? first : current, { save: true });
    const cp = ev.target.closest("[data-pcopy]");
    if (cp && last) {
      const body = String(spec.summary ? spec.summary(last, extra()) : out.innerText).trimEnd();
      const ok = await copyText(`${body}\n${exact() ? "Open this result" : "The free tool"}: ${link()}`);
      return flash(cp, ok ? "Copied" : "Copy failed", "Copy the result");
    }
    const lk = ev.target.closest("[data-plink]");
    if (lk) {
      keep();
      const ok = await copyText(link());
      flash(lk, ok ? (exact() ? (textEdited ? "Copied, not your text" : "Link copied") : "Copied, not your data") : "Copy failed", "Copy link");
    }
  });
  const typed = (ev) => {
    const el = ev.target;
    if (el === input) boxEdited = true;
    else if (el?.tagName === "TEXTAREA" || (el?.tagName === "INPUT" && /^(text|search|email|url|tel)?$/i.test(el.type || ""))) textEdited = true;
  };
  input.addEventListener("input", (ev) => {
    typed(ev);
    later();
  });
  controls.addEventListener("input", (ev) => {
    typed(ev);
    later();
  });
  controls.addEventListener("change", () => run({ save: true }));

  // A link pasted into the same tab changes only the part after the #.
  addEventListener("hashchange", () => {
    const s = linkedState();
    if (!s || s.toString() === state().toString()) return;
    const id = s.get(CASE_KEY);
    if (id === "own" || known(id)) pick(id, { remember: false, settings: s });
  });

  /* On a wide screen the side panel stays in view beside a result longer than
     it: under the header when it fits on the screen, else by its foot, so the
     column never turns into a long run of empty grey. */
  const wide = typeof matchMedia === "function" ? matchMedia("(min-width: 1041px)") : null;
  function pin() {
    if (!wide) return;
    const on = wide.matches && outCol.offsetHeight > side.offsetHeight + 48;
    root.classList.toggle("is-pinned", on);
    if (!on) return root.style.removeProperty("--pwb-top");
    const nav = document.querySelector("[data-nav]");
    const under = (nav ? nav.offsetHeight : 68) + 16;
    root.style.setProperty("--pwb-top", `${Math.min(under, innerHeight - side.offsetHeight - 16)}px`);
  }
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => pin());
    ro.observe(side);
    ro.observe(outCol);
  }
  addEventListener("resize", debounce(pin, 120));

  pick(start || "own", { remember: false, settings: shared });
  pin();
  // A shared result opens on the tool, not at the top of the page. A reload or
  // a step back keeps the place the browser restores.
  let arrived = "navigate";
  try {
    arrived = performance.getEntriesByType("navigation")[0]?.type || "navigate";
  } catch {
    arrived = "navigate";
  }
  // It waits for the fonts, which can still move the tool down the page.
  if (shared && arrived === "navigate") {
    const go = () => requestAnimationFrame(() => (root.closest("[id]") || root).scrollIntoView({ block: "start", behavior: "instant" }));
    Promise.resolve(document.fonts?.ready).then(go, go);
  }
  return { run, pick, get result() { return last; } };
}

/** A labelled number input for a workbench's controls. */
export const field = (name, label, value, { step = "any", min = "", max = "", suffix = "", hint = "" } = {}) =>
  `<label class="pf"><span>${esc(label)}</span><span class="pf-in"><input type="number" name="${esc(name)}" value="${esc(value)}" step="${step}"${min !== "" ? ` min="${min}"` : ""}${max !== "" ? ` max="${max}"` : ""}>${suffix ? `<em>${esc(suffix)}</em>` : ""}</span>${hint ? `<small>${esc(hint)}</small>` : ""}</label>`;

/** A labelled select for a workbench's controls. options: [[value, label]] */
export const select = (name, label, value, options) =>
  `<label class="pf"><span>${esc(label)}</span><span class="pf-in"><select name="${esc(name)}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></span></label>`;

/** Reads every named input in a form into numbers where they parse, strings otherwise. */
export function formValues(form) {
  const out = {};
  for (const el of form.querySelectorAll("[name]")) {
    const v = el.value;
    out[el.name] = el.type === "number" ? num(v) : v;
  }
  return out;
}

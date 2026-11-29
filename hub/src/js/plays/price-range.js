// hub/src/js/plays/price-range.js
//
// Play: find the price range people say they will accept. Each person answers
// four questions (Peter van Westendorp's price sensitivity meter, 1976): at
// what price would it be so cheap you doubt the quality, a bargain, getting
// expensive, too expensive to consider. Each question becomes a cumulative
// curve over price, and where the curves cross gives the acceptable range,
// the optimal price point and the indifference price point.
//
// The conventions, which differ between implementations (page.md says so):
//   too cheap(p)      share whose too_cheap answer is at or above p   (falls)
//   cheap(p)          share whose cheap answer is at or above p       (falls)
//   expensive(p)      share whose expensive answer is at or below p   (rises)
//   too expensive(p)  share whose too_expensive answer is at or below p (rises)
//   not cheap = 1 - cheap, not expensive = 1 - expensive
//   point of marginal cheapness (range start)    too cheap x not cheap
//   point of marginal expensiveness (range end)  too expensive x not expensive
//   optimal price point                          too cheap x too expensive
//   indifference price point                     cheap x expensive
// That is van Westendorp's original range, which the R package
// pricesensitivitymeter calls "original". Its "narrower" option, the one the
// Wikipedia article describes, crosses too cheap with expensive and too
// expensive with cheap. The tool reports that range too, so a reader can
// compare with another tool's output.
//
// Every crossing is found exactly, with no grid. Each curve is flat between
// two neighbouring answers, so reading the curves at every distinct answer and
// once in each gap between two of them shows every curve at every price. Each
// difference used (the falling curve minus the rising one, in people) never
// rises as the price goes up. The crossing is where it first turns negative or,
// where it is zero for a stretch, the middle of the stretch. So a crossing is
// always a typed price or halfway between two of them.
//
// With every row in order, the optimal and indifference points can only sit
// inside the range (and inside the narrower one), except where people give the
// same price to several questions. So the tool does not judge a result by where
// the points sit. It looks at how many people reject even the optimal point.
//
// scripts/plays-check.mjs runs price-range.test.mjs, which pins all of this to
// small sets worked out by hand.

import { mountWorkbench, pageData, lineChart, statRow, verdict, notes, table, field, select, formValues, parseTable, num, fmt, pct, money, round, esc } from "./_lib.js";

const KEYS = ["tooCheap", "cheap", "expensive", "tooExpensive"];
const COLS = ["too_cheap", "cheap", "expensive", "too_expensive"];
/** When this share or more rejects even the optimal point (too cheap plus too expensive), the answers probably mix very different buyers. Every worked case and segment sits at 16% or below. */
const MIXED = 0.25;
/** The answers per segment the page asks for: one person is then a point or less on every curve. */
const ENOUGH = 100;

/** Which column a header names, forgiving case, spaces and underscores. */
function columnOf(h) {
  const k = String(h || "").toLowerCase().replace(/[^a-z]/g, "");
  if (k === "toocheap") return "tooCheap";
  if (k === "cheap" || k === "bargain") return "cheap";
  if (k === "expensive" || k === "gettingexpensive") return "expensive";
  if (k === "tooexpensive") return "tooExpensive";
  if (k === "segment" || k === "group") return "segment";
  return null;
}

/** The currency sign typed most often in the prices, so results are shown in it. Dollars when none is typed. */
function currencyOf(text) {
  const n = new Map();
  for (const [ch] of String(text || "").matchAll(/\p{Sc}/gu)) if (ch !== "¢") n.set(ch, (n.get(ch) || 0) + 1);
  let cur = "$";
  let most = 0;
  for (const [ch, k] of n) if (k > most) [cur, most] = [ch, k];
  return cur;
}

/** One answer as a price. Any currency sign is dropped. A share such as "5%" is not a price, so it is unreadable, as a word is. */
function price(cell) {
  const s = String(cell ?? "");
  if (s.includes("%")) return NaN;
  return num(s.replace(/\p{Sc}/gu, (m) => (m === "¢" ? m : "")));
}

/** The line of the paste each table row came from. parseTable() skips blank lines, so counting rows would point at the wrong ones. */
function lineNumbers(text) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").trim().split("\n");
  return lines.flatMap((l, i) => (l.replace(/[\s,;"]/g, "") ? [i + 1] : []));
}

/**
 * Survey answers to a model. Rows whose four answers are not in order (too
 * cheap <= cheap <= expensive <= too expensive) or that miss an answer are
 * dropped and counted, with their line numbers in the pasted table.
 */
export function parse(text) {
  const { headers, rows } = parseTable(text);
  if (!headers.length) throw new Error("Paste the survey answers first: one row per person, with the columns too_cheap, cheap, expensive and too_expensive.");
  const at = {};
  headers.forEach((h, i) => {
    const c = columnOf(h);
    if (c && at[c] == null) at[c] = i;
  });
  const missing = COLS.filter((_, i) => at[KEYS[i]] == null);
  if (missing.length) throw new Error(`The first row has to name the columns too_cheap, cheap, expensive and too_expensive. Missing: ${missing.join(", ")}.`);
  if (!rows.length) throw new Error("There are column names but no answers yet. Add one row per person.");
  const lines = lineNumbers(text);
  const lineOf = (i) => lines[i + 1] ?? i + 2;
  const wide = rows.findIndex((r) => r.slice(headers.length).some((c) => c !== ""));
  if (wide >= 0) {
    throw new Error(`Row ${lineOf(wide)} has more cells than the first row has column names. A comma inside a number, such as 1,200, splits it in two: write 1200, or put the number in quotes. If the extra cells are a column, give it a name in the first row.`);
  }
  const cells = rows.flatMap((r) => KEYS.map((k) => String(r[at[k]] ?? "")));
  // A spreadsheet set to a decimal-comma language copies 4.50 as "4,50", which would read as 450.
  if (cells.some((c) => /\d,\d{1,2}(?!\d)/.test(c)) && !cells.some((c) => /\d\.\d{1,2}(?!\d)/.test(c))) {
    throw new Error("Some prices use a comma for the decimals, such as 5,50. Change the commas to points, such as 5.50, and paste again.");
  }
  const kept = [];
  const dropped = [];
  const segNames = new Map();
  rows.forEach((r, i) => {
    const v = KEYS.map((k) => price(r[at[k]]));
    const row = lineOf(i);
    if (v.some((x) => !Number.isFinite(x) || x < 0)) return dropped.push({ row, why: "missing" });
    if (!(v[0] <= v[1] && v[1] <= v[2] && v[2] <= v[3])) return dropped.push({ row, why: "order" });
    let segment = "";
    if (at.segment != null) {
      const raw = String(r[at.segment] ?? "").trim();
      const key = raw.toLowerCase();
      if (raw && !segNames.has(key)) segNames.set(key, raw);
      segment = raw ? segNames.get(key) : "";
    }
    kept.push({ tooCheap: v[0], cheap: v[1], expensive: v[2], tooExpensive: v[3], segment });
  });
  if (!kept.length) {
    if (dropped.every((d) => d.why === "missing")) {
      throw new Error(`None of the ${fmt(rows.length)} rows has four prices the tool can read. Write each price as a plain number, such as 12 or 12.50, with no words, no percent sign and no comma inside a number. A currency sign such as $ or € is fine.`);
    }
    throw new Error(`None of the ${fmt(rows.length)} rows can be used. Each needs four prices in order: too cheap at or below cheap, cheap at or below expensive, expensive at or below too expensive.`);
  }
  return { rows: kept, dropped, total: rows.length, segments: [...segNames.values()], cur: currencyOf(cells.join(" ")) };
}

/* ------------------------------------------------------------ curves */

const sorted = (xs) => Float64Array.from(xs).sort();

/** How many values are below p (xs sorted). */
function below(xs, p) {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < p) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** How many values are at or below p (xs sorted). */
function atMost(xs, p) {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= p) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The six curves at one price. s holds each answer column, sorted. */
export function curvesAt(s, p) {
  const n = s.tooCheap.length;
  const tooCheap = (n - below(s.tooCheap, p)) / n;
  const cheap = (n - below(s.cheap, p)) / n;
  const expensive = atMost(s.expensive, p) / n;
  const tooExpensive = atMost(s.tooExpensive, p) / n;
  return { tooCheap, cheap, expensive, tooExpensive, notCheap: 1 - cheap, notExpensive: 1 - expensive };
}

/**
 * The four points, and the narrower range some tools report, for one set of
 * rows. Every difference between two curves is counted in whole people, so a
 * level stretch is exactly zero.
 */
export function analyse(rows) {
  const s = Object.fromEntries(KEYS.map((k) => [k, sorted(rows.map((r) => r[k]))]));
  const n = rows.length;
  // Every distinct answer (odd places) and a price inside each gap (even
  // places), with one price below all the answers and one above them.
  const vals = [...new Set(KEYS.flatMap((k) => [...s[k]]))].sort((x, y) => x - y);
  const probes = [vals[0] - 1];
  vals.forEach((v, i) => probes.push(v, i + 1 < vals.length ? (v + vals[i + 1]) / 2 : v + 1));
  // In people at each probe: too cheap, cheap, expensive, too expensive.
  const at = probes.map((p) => ({ tc: n - below(s.tooCheap, p), ch: n - below(s.cheap, p), ex: atMost(s.expensive, p), te: atMost(s.tooExpensive, p) }));
  // A gap runs from the answer before it to the answer after it.
  const left = (j) => (j % 2 ? probes[j] : probes[j - 1]);
  const right = (j) => (j % 2 ? probes[j] : probes[j + 1]);
  // Below every answer each difference is +n and above every answer -n, so every crossing exists.
  const cross = (f) => {
    let z0 = -1;
    let z1 = -1;
    for (let j = 0; j < at.length; j++) {
      const d = f(at[j]);
      if (d === 0) {
        if (z0 < 0) z0 = j;
        z1 = j;
      } else if (d < 0) return z0 >= 0 ? (left(z0) + right(z1)) / 2 : left(j);
    }
    return NaN;
  };
  return {
    n,
    sorted: s,
    lo: vals[0],
    hi: vals.at(-1),
    pmc: cross((c) => c.tc - (n - c.ch)),
    pme: cross((c) => n - c.ex - c.te),
    opp: cross((c) => c.tc - c.te),
    ipp: cross((c) => c.ch - c.ex),
    narrow: [cross((c) => c.tc - c.ex), cross((c) => c.ch - c.te)],
  };
}

const pointsOnly = (a) => ({ n: a.n, pmc: a.pmc, pme: a.pme, opp: a.opp, ipp: a.ipp });

/**
 * model: parse() output. opts: { segment: "all" | a segment name, check: a price to place on the curves }
 */
export function compute(m, opts = {}) {
  const segments = m.segments || [];
  const want = opts.segment != null && opts.segment !== "all" ? String(opts.segment) : "all";
  const segment = segments.includes(want) ? want : "all";
  const rows = segment === "all" ? m.rows : m.rows.filter((r) => r.segment === segment);
  const a = analyse(rows);
  const bySegment = segments.length > 1 ? segments.map((name) => ({ segment: name, ...pointsOnly(analyse(m.rows.filter((r) => r.segment === name))) })) : [];
  const check = Number.isFinite(opts.check) && opts.check > 0 ? { price: opts.check, ...curvesAt(a.sorted, opts.check) } : null;
  return { ...a, segment, segments, bySegment, dropped: m.dropped || [], total: m.total ?? m.rows.length, all: m.rows.length, cur: m.cur || "$", check };
}

/* ------------------------------------------------------------- page */

/** Decimals the result is shown with: cents, whole units once the range ends at 100 or more, and more places under one unit. */
const decimals = (r) => (r.pme >= 100 ? 0 : r.pme >= 1 || !(r.pme > 0) ? 2 : Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(r.pme)))));

/** Decimals a chart tick needs: none for whole prices, else the fewest from two up that show it. */
function tickDecimals(v) {
  if (Number.isInteger(v)) return 0;
  let k = 2;
  while (k < 6 && Math.abs(round(v, k) - v) > 1e-9 * Math.max(1, Math.abs(v))) k++;
  return k;
}

const quantile = (xs, q) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor(q * (xs.length - 1))))];

/** A price a person would pick for a test: whole units from 10 up, halves from 1, two significant figures under 1. */
const testPrice = (x) => (x >= 10 ? Math.round(x) : x >= 1 ? Math.round(x * 2) / 2 : Number(x.toPrecision(2)));

/**
 * Two prices to test, as the page shows them. The optimal and indifference
 * points when they are at least 10% apart. Otherwise the lower of them and a
 * round price halfway from the upper one to the top of the range, or the top
 * itself, since a test between two near-equal prices cannot tell them apart.
 * The second price is null when the range cannot hold two prices 10% apart.
 */
export function testPair(r) {
  const d = decimals(r);
  const p = round(Math.min(r.opp, r.ipp), d);
  const q = round(Math.max(r.opp, r.ipp), d);
  if (q - p >= p * 0.1) return [p, q];
  const top = round(r.pme, d);
  const mid = round(testPrice((q + top) / 2), d);
  if (mid >= p * 1.1 && mid <= top) return [p, mid];
  return [p, top >= p * 1.1 ? top : null];
}

/**
 * The two segments that want the most different prices: the one's optimal
 * point sits outside the other's range. Only segments of 10 or more people
 * with a range count. Null when no pair is that far apart.
 */
function segmentSplit(r, R) {
  const ok = r.bySegment.filter((s) => s.n >= 10 && R(s.pme) > R(s.pmc));
  let best = null;
  for (const a of ok) {
    for (const b of ok) {
      if (!(R(b.opp) > R(a.opp))) continue;
      const apart = R(b.opp) > R(a.pme) || R(a.opp) < R(b.pmc);
      if (apart && (!best || R(b.opp) - R(a.opp) > R(best.high.opp) - R(best.low.opp))) best = { low: a, high: b };
    }
  }
  return best;
}

const placeOf = (p, lo, hi) => (p < lo ? "below" : p > hi ? "above" : p === lo ? "bottom" : p === hi ? "top" : "inside");

/**
 * The result as the page shows it. Each point is rounded once, to the price on
 * screen, and every share and comparison is read at that price, so the cards,
 * the read and the copied text agree with each other.
 */
function readout(r) {
  const d = decimals(r);
  const R = (x) => round(x, d);
  const M = (x) => money(R(x), d, r.cur);
  const at = (x) => curvesAt(r.sorted, x);
  const lo = R(r.pmc);
  const hi = R(r.pme);
  const opp = R(r.opp);
  const ipp = R(r.ipp);
  const narrow = r.narrow.map(R);
  const o = at(opp);
  const hasRange = hi > lo;
  return {
    R,
    M,
    lo,
    hi,
    opp,
    ipp,
    o,
    i: at(ipp),
    hasRange,
    hasNarrow: narrow[1] > narrow[0],
    mixed: hasRange && o.tooCheap + o.tooExpensive >= MIXED,
    place: r.check ? placeOf(R(r.check.price), lo, hi) : "",
    split: r.segment === "all" ? segmentSplit(r, R) : null,
  };
}

const span = (lo, hi, M) => `${M(lo)} to ${M(hi)}`;

/** "2% call it too cheap and 5% too expensive", with "nobody" where nobody does. */
function bothEnds(a, b, la, lb) {
  if (!a && !b) return `nobody calls it ${la} or ${lb}`;
  if (!a) return `nobody calls it ${la} and ${pct(b, 0)} call it ${lb}`;
  if (!b) return `${pct(a, 0)} call it ${la} and nobody ${lb}`;
  return `${pct(a, 0)} call it ${la} and ${pct(b, 0)} ${lb}`;
}

/** The shares at the optimal and indifference points, read at the price on screen. */
const oppShares = (x) => `At ${x.M(x.opp)}, ${bothEnds(x.o.tooCheap, x.o.tooExpensive, "too cheap", "too expensive")}`;
const ippShares = (x) => `At ${x.M(x.ipp)}, ${bothEnds(x.i.cheap, x.i.expensive, "cheap", "expensive")}`;

/** The prices the chart shows: the middle of the answers, widened to every point, padded a little. */
function domain(r) {
  let x0 = Math.min(quantile(r.sorted.tooCheap, 0.02), r.pmc, r.opp);
  let x1 = Math.max(quantile(r.sorted.tooExpensive, 0.98), r.pme, r.ipp);
  if (r.check) {
    x0 = Math.min(x0, r.check.price);
    x1 = Math.max(x1, r.check.price);
  }
  if (!(x1 > x0)) {
    x0 = Math.max(0, x0 * 0.5);
    x1 = x1 * 1.5 || 1;
  }
  const pad = (x1 - x0) * 0.05;
  return [Math.max(0, x0 - pad), x1 + pad];
}

/** A small line sample for the key, drawn with the chart's own classes. */
const swatch = (tone, dash, width) =>
  `<svg class="pc" viewBox="0 0 28 8" aria-hidden="true"><path class="pc-line t-${tone}${dash ? " dash" : ""}" d="M2 4h24" style="stroke-width:${width}"/></svg>`;

function chart(r, x, compact = false) {
  const { M } = x;
  const [x0, x1] = domain(r);
  const steps = 240;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const p = x0 + ((x1 - x0) * i) / steps;
    pts.push({ x: p, ...curvesAt(r.sorted, p) });
  }
  const line = (k) => pts.map((p) => [p.x, p[k]]);
  // A mark sits halfway between the two curves at its price, where the drawn lines cross.
  const mid = (p, a, b) => {
    const v = curvesAt(r.sorted, p);
    return (v[a] + v[b]) / 2;
  };
  const marks = [
    { x: r.pmc, y: mid(r.pmc, "tooCheap", "notCheap"), label: `Low ${M(r.pmc)}` },
    { x: r.opp, y: mid(r.opp, "tooCheap", "tooExpensive"), label: `Optimal ${M(r.opp)}` },
    { x: r.ipp, y: mid(r.ipp, "notCheap", "notExpensive"), label: `Indifference ${M(r.ipp)}` },
    { x: r.pme, y: mid(r.pme, "tooExpensive", "notExpensive"), label: `High ${M(r.pme)}` },
  ].filter((m) => Number.isFinite(m.x));
  const vlines = [
    { x: r.pmc, tone: "c" },
    { x: r.pme, tone: "c" },
    { x: r.opp, tone: "ink" },
  ].filter((v) => Number.isFinite(v.x));
  if (r.check) vlines.push({ x: r.check.price, tone: "warn", label: `Your ${M(r.check.price)}` });
  const svg = lineChart({
    series: [
      { name: "Not cheap", points: line("notCheap"), tone: "info", dash: true, width: 1.6 },
      { name: "Not expensive", points: line("notExpensive"), tone: "bad", dash: true, width: 1.6 },
      { name: "Too cheap", points: line("tooCheap"), tone: "info", width: 3 },
      { name: "Too expensive", points: line("tooExpensive"), tone: "bad", width: 3 },
    ],
    vlines,
    marks,
    xDomain: [x0, x1],
    // Headroom above 100% keeps the axis title clear of the top tick and leaves room for a label.
    yDomain: [0, 1.1],
    yTicks: 10,
    xTicks: compact ? 6 : 10,
    // A narrow tool gets a taller drawing, so the curves and their labels are not squeezed flat.
    w: compact ? 420 : 640,
    h: compact ? 400 : 330,
    xFmt: (v) => money(v, tickDecimals(v), r.cur),
    yFmt: (v) => pct(v, 0),
    xLabel: "Price",
    yLabel: "Share of people",
    title: `Van Westendorp curves: acceptable range ${span(r.pmc, r.pme, M)}, optimal point ${M(r.opp)}`,
  });
  const key = `<ul class="pr-key" aria-label="What the lines are">
      <li>${swatch("info", false, 3)}Too cheap</li>
      <li>${swatch("info", true, 1.6)}Not cheap (past their bargain price)</li>
      <li>${swatch("bad", true, 1.6)}Not expensive (below their expensive price)</li>
      <li>${swatch("bad", false, 3)}Too expensive</li>
    </ul>`;
  const other = x.hasNarrow ? `That narrower range here is ${span(r.narrow[0], r.narrow[1], M)}.` : "On these answers that narrower range has no width.";
  return `<figure class="pfig">${key}${svg}<figcaption>
      <p>Solid lines are too cheap and too expensive. Dashed lines are not cheap and not expensive: the cheap and expensive answers turned over, which is how van Westendorp's original range is defined. The range runs between the green lines, where each solid line meets the dashed line of its colour. The black line is the optimal point, where the two solid lines cross. The dashed lines cross at the indifference point. It sits high on the chart because one dashed line counts the people who do not call the price cheap, and the other those who do not call it expensive; the card above gives the share who do.</p>
      <p><b>Seen it drawn with cheap and expensive?</b> Those charts end the range where too cheap meets expensive and too expensive meets cheap. ${other} Say which one you used when you share a result.</p>
    </figcaption></figure>`;
}

const rowList = (rows) => (rows.length > 6 ? `${rows.slice(0, 6).join(", ")} and ${fmt(rows.length - 6)} more` : rows.length > 1 ? `${rows.slice(0, -1).join(", ")} and ${rows.at(-1)}` : String(rows[0]));

function droppedNote(r) {
  const order = r.dropped.filter((d) => d.why === "order").map((d) => d.row);
  const miss = r.dropped.filter((d) => d.why === "missing").map((d) => d.row);
  if (!order.length && !miss.length) return "";
  const parts = [];
  if (order.length) parts.push(`${fmt(order.length)} with the four answers out of order (row${order.length > 1 ? "s" : ""} ${rowList(order)})`);
  if (miss.length) parts.push(`${fmt(miss.length)} with a missing or unreadable answer (row${miss.length > 1 ? "s" : ""} ${rowList(miss)})`);
  return `${fmt(r.dropped.length)} of ${fmt(r.total)} rows were left out: ${parts.join(", and ")}. Answers out of order usually mean a question was misread, so check its wording before the next round.`;
}

/** "9% think it too cheap and 3% too expensive", or "nobody" where nobody does. */
function rejects(c) {
  const lo = c.tooCheap > 0 ? `${pct(c.tooCheap, 0)} think it too cheap` : "nobody thinks it too cheap";
  const hi = c.tooExpensive > 0 ? `${pct(c.tooExpensive, 0)} too expensive` : "nobody too expensive";
  return `${lo} and ${hi}`;
}

/** Where to look when many people reject even the optimal point. */
const mixedAdvice = (r) =>
  r.segment !== "all"
    ? "split this segment further, by plan, team size or use, before you choose a price"
    : r.segments.length
      ? "compare the segments before you choose a price"
      : "add a segment question, such as plan, team size or use, and compare the segments before you choose a price";

/** The split read: the two segments, why one price does not suit both, and a test price for each. */
function splitLine(x) {
  const { M, R } = x;
  const [l, h] = [x.split.low, x.split.high];
  const why = R(h.opp) > R(l.pme) ? `the ${esc(h.segment)} one is above the ${esc(l.segment)} range` : `the ${esc(l.segment)} one is below the ${esc(h.segment)} range`;
  return `The segments want different prices: ${esc(l.segment)} ${span(l.pmc, l.pme, M)}, ${esc(h.segment)} ${span(h.pmc, h.pme, M)}. Their optimal points are ${M(l.opp)} and ${M(h.opp)}: ${why}, so no single price sits near both. Consider pricing them as separate plans: test ${esc(l.segment)} near ${M(testPrice(Math.max(l.opp, l.ipp)))} and ${esc(h.segment)} near ${M(testPrice(Math.max(h.opp, h.ipp)))}.`;
}

export function render(r, opts = {}) {
  const x = readout(r);
  const { M, R } = x;
  const used = r.segment !== "all" ? `${esc(r.segment)} only, of ${fmt(r.all)}` : r.dropped.length ? `${fmt(r.dropped.length)} of ${fmt(r.total)} rows left out` : "No rows left out";
  const crossings = "Too cheap meets not cheap, too expensive meets not expensive";
  const stats = statRow([
    { k: "Acceptable range", v: x.hasRange ? `${M(r.pmc)} <i>to</i> ${M(r.pme)}` : "None", sub: x.hasNarrow ? `${crossings}. The narrower convention gives ${span(r.narrow[0], r.narrow[1], M)}` : crossings, tone: x.hasRange ? "c" : "bad" },
    { k: "Optimal price point", v: M(r.opp), sub: oppShares(x) },
    { k: "Indifference point", v: M(r.ipp), sub: ippShares(x) },
    { k: "Respondents used", v: fmt(r.n), sub: used, tone: r.n < ENOUGH ? "warn" : "" },
  ]);

  const segTable = r.bySegment.length
    ? `<div class="pr-segs"><h4>By segment</h4>${table(
        ["Segment", "People", "Range", "Optimal", "Indifference"],
        r.bySegment.map((s) => ({
          cls: s.segment === r.segment ? "is-top" : "",
          // Each end stays whole, so on a phone a range wraps onto two lines at most.
          cells: [esc(s.segment), fmt(s.n), R(s.pme) > R(s.pmc) ? `<span class="pr-nw">${M(s.pmc)} to</span> <span class="pr-nw">${M(s.pme)}</span>` : "none", M(s.opp), M(s.ipp)],
        })),
        { align: ["", "r", "r", "r", "r"] }
      )}</div>`
    : "";

  // The read: the range, where the reader's price sits, whether the answers hang together, then what to test.
  let tone = "c";
  const say = [];
  if (!x.hasRange) {
    tone = "bad";
    say.push(x.lo === x.hi ? `These answers give a range with no width: both ends fall at ${M(r.pmc)}.` : `These answers give no range: it would end at ${M(r.pme)}, before it starts at ${M(r.pmc)}.`);
    say.push("With every row in order, that happens only when many people give the same price to several of the questions. Check that the survey asked for four separate prices, and that everyone was asked about the same product.");
  } else {
    say.push(`The acceptable range is ${M(r.pmc)} to ${M(r.pme)}. Below it, more people doubt a price that low than think it is past a bargain; above it, more refuse to consider it than still think it is not expensive.`);
    if (r.check) {
      const c = r.check;
      if (x.place === "below") {
        tone = "warn";
        say.push(`Your ${M(c.price)} is below the range: ${pct(c.tooCheap, 0)} would think it too cheap to be any good.`);
      } else if (x.place === "above") {
        tone = "warn";
        say.push(`Your ${M(c.price)} is above the range: ${pct(c.tooExpensive, 0)} would not consider it at that price.`);
      } else if (x.place === "bottom" || x.place === "top") {
        say.push(`Your ${M(c.price)} is at the ${x.place} of the range: ${rejects(c)}.`);
      } else {
        const p = R(c.price);
        const where =
          Math.abs(p - x.opp) <= x.opp * 0.05
            ? "close to the optimal point"
            : p < Math.min(x.opp, x.ipp)
              ? "below the optimal and indifference points"
              : p > Math.max(x.opp, x.ipp)
                ? "above the optimal and indifference points"
                : "between the optimal and indifference points";
        say.push(`Your ${M(c.price)} is inside it, ${where}: ${rejects(c)}.`);
      }
    }
    if (x.mixed) {
      tone = "warn";
      say.push(`At the optimal point, ${pct(x.o.tooCheap, 0)} call the price too cheap and ${pct(x.o.tooExpensive, 0)} too expensive, so even the most balanced price loses many people. The answers probably mix very different buyers, or people pictured different products: ${mixedAdvice(r)}.`);
    }
    if (x.split) say.push(splitLine(x));
    else if (!x.mixed) {
      const [a, b] = testPair(r);
      const today = r.check && R(r.check.price) !== a ? `your ${M(r.check.price)}` : "today's price";
      say.push(b == null ? `The range is too narrow to test two prices inside it: test ${M(a)} against ${today}.` : `Test ${M(a)} against ${M(b)} with real buyers before you commit to a price.`);
    }
  }

  const small = r.segment === "all" ? r.bySegment.filter((s) => s.n < ENOUGH).map((s) => `${esc(s.segment)} (${fmt(s.n)})`) : [];
  const watch = [
    droppedNote(r),
    r.n < ENOUGH
      ? `Only ${fmt(r.n)} answer${r.n === 1 ? "" : "s"}: each person moves every curve by ${fmt(100 / r.n, 1)} percentage points, more than the one point to aim for, so treat the points as rough until you have ${fmt(ENOUGH)}.`
      : "",
    small.length ? `Segments under ${fmt(ENOUGH)} answers move every curve by more than a point with each answer: ${small.join(", ")}. Treat their ranges as a first look.` : "",
    "These are stated prices, not behaviour. What people say they would pay and what they pay are different, so use the range to choose what to test, and confirm with a price test on new customers before you move everyone.",
    "Ask only people who understand the product: current users, or prospects who have just seen it work. A price for something they have not seen is a guess.",
    r.segments.length ? "" : "Segment it. One range across very different buyers can hide two markets. Add a segment column (plan, company size, use) and compare.",
    "Pair the price with a value metric, such as per seat, per meeting or per order, so what people pay grows with what they get.",
  ].filter(Boolean);

  return `
    ${stats}
    ${chart(r, x, opts.compact)}
    ${segTable}
    ${verdict(say.join(" "), tone, "The price")}
    ${notes(watch)}`;
}

export function summary(r) {
  const x = readout(r);
  const { M, R } = x;
  const order = r.dropped.filter((d) => d.why === "order").length;
  const miss = r.dropped.length - order;
  const why = [order ? `${fmt(order)} with the answers out of order` : "", miss ? `${fmt(miss)} with a missing or unreadable answer` : ""].filter(Boolean).join(", ");
  const lines = [
    `Price range (van Westendorp price sensitivity meter)${r.segment !== "all" ? `, segment: ${r.segment}` : ""}.`,
    `Respondents used: ${fmt(r.n)}${r.dropped.length ? ` (${fmt(r.dropped.length)} of ${fmt(r.total)} rows left out: ${why})` : ""}.`,
    x.hasRange
      ? `Acceptable range: ${M(r.pmc)} to ${M(r.pme)} (van Westendorp's original crossings: too cheap meets not cheap, too expensive meets not expensive).`
      : `Acceptable range: none, ${x.lo === x.hi ? `both ends fall at ${M(r.pmc)}` : `it would end at ${M(r.pme)}, before it starts at ${M(r.pmc)}`}. With every row in order, that happens only when many people give the same price to several questions.`,
  ];
  if (x.hasNarrow) lines.push(`Narrower range some tools report (too cheap meets expensive, too expensive meets cheap): ${span(r.narrow[0], r.narrow[1], M)}.`);
  lines.push(`Optimal price point: ${M(r.opp)} (too cheap meets too expensive). ${oppShares(x)}.`);
  lines.push(`Indifference price point: ${M(r.ipp)} (cheap meets expensive). ${ippShares(x)}.`);
  if (r.check) {
    const c = r.check;
    const where = { below: ", below the range", above: ", above the range", bottom: ", at the bottom of the range", top: ", at the top of the range", inside: ", inside the range" }[x.place];
    lines.push(`Price checked: ${M(c.price)}${x.hasRange ? where : ""}. ${pct(c.tooCheap, 0)} call it too cheap, ${pct(c.tooExpensive, 0)} too expensive.`);
  }
  if (x.mixed) lines.push(`Warning: at the optimal point ${pct(x.o.tooCheap, 0)} call the price too cheap and ${pct(x.o.tooExpensive, 0)} too expensive, so the answers probably mix very different buyers.`);
  if (r.bySegment.length) lines.push(`By segment: ${r.bySegment.map((s) => `${s.segment} ${R(s.pme) > R(s.pmc) ? span(s.pmc, s.pme, M) : "no range"}, optimal ${M(s.opp)} (${fmt(s.n)} people)`).join("; ")}.`);
  if (x.hasRange && x.split) {
    const [l, h] = [x.split.low, x.split.high];
    lines.push(`Segments that want different prices: ${l.segment} (optimal ${M(l.opp)}) and ${h.segment} (optimal ${M(h.opp)}). Prices to test: ${l.segment} near ${M(testPrice(Math.max(l.opp, l.ipp)))}, ${h.segment} near ${M(testPrice(Math.max(h.opp, h.ipp)))}.`);
  } else if (x.hasRange && !x.mixed) {
    const [a, b] = testPair(r);
    lines.push(b == null ? `Prices to test: the range is too narrow for two prices inside it, so test ${M(a)} against today's price.` : `Prices to test: ${M(a)} against ${M(b)}.`);
  }
  const small = r.segment === "all" ? r.bySegment.filter((s) => s.n < ENOUGH).map((s) => `${s.segment} (${fmt(s.n)})`) : [];
  if (r.n < ENOUGH) lines.push(`Small sample: ${fmt(r.n)} answer${r.n === 1 ? "" : "s"}, so each person moves every curve by ${fmt(100 / r.n, 1)} percentage points.`);
  if (small.length) lines.push(`Small segments, under ${fmt(ENOUGH)} answers each: ${small.join(", ")}. Treat their ranges as a first look.`);
  lines.push("These are stated prices, not behaviour: confirm with a price test before changing the price.");
  lines.push("Made with the price range finder play, AI Workflow Handbook.");
  return lines.join("\n");
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  const opts = { segment: "all", ...(d.controls || {}) };
  return compute(parse(d.text || ""), opts);
}

/** Segment names in pasted text, without throwing on text that does not parse yet. */
function segmentsIn(text) {
  try {
    return parse(text).segments;
  } catch {
    return [];
  }
}

const TEMPLATE_HELP =
  'One row per person, each price in the unit you asked about (a month, a seat, an order). Columns too_cheap, cheap, expensive, too_expensive, and an optional segment. "$12" and "12.00" both work; use a point for decimals (12.50, not 12,50). Rows out of order or with a blank are left out and counted.';

export function mount(root) {
  const data = pageData(root);
  const text = () => root.querySelector("[data-pinput]")?.value || "";
  let shown = [];
  const controls = (v = {}) => {
    shown = segmentsIn(text());
    const seg = shown.includes(v.segment) ? v.segment : "all";
    return `<div class="pf-grid">
      ${shown.length ? select("segment", "Segment", seg, [["all", "All"], ...shown.map((s) => [s, s])]) : ""}
      ${field("check", "Your price (optional)", v.check ?? "", { step: "0.01", min: 0, hint: "Today's price, or the one you plan" })}
    </div>`;
  };
  const readControls = (form) => {
    const v = formValues(form);
    // compact: the tool is phone-narrow, so render() draws a taller chart.
    return { segment: v.segment || "all", check: v.check, compact: root.getBoundingClientRect().width < 640 };
  };
  return mountWorkbench(root, {
    data,
    inputLabel: "Survey answers, as CSV",
    inputHelp: esc(TEMPLATE_HELP),
    template: { name: "price-range-template.csv", text: TEMPLATE },
    rows: 10,
    controls,
    readControls,
    ownControls: { segment: "all" },
    ownBrief: "Paste one row per person with their four prices. Ask everyone the four questions in the same order, for example: too cheap to trust, a bargain, getting expensive, too expensive to consider.",
    parse,
    compute,
    render,
    summary,
    after(out, result, opts) {
      // Keep the segment list in step with the data when someone edits it.
      if (JSON.stringify(result.segments || []) !== JSON.stringify(shown)) {
        const form = root.querySelector("[data-pcontrols]");
        if (form) form.innerHTML = controls({ segment: result.segment, check: Number.isFinite(opts.check) ? opts.check : "" });
      }
    },
  });
}

/** The blank file a reader downloads; the same text as data/price-range-template.csv. */
export const TEMPLATE = `too_cheap,cheap,expensive,too_expensive,segment
5,9,15,22,new
6,10,16,25,new
4,8,14,20,new
7,11,18,28,new
8,12,20,30,existing
6,12,19,27,existing
9,14,22,32,existing
7,13,21,29,existing`;

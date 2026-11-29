// hub/src/js/plays/price-range.js
//
// Play: find the price range people will accept. Each person answers four
// questions (Peter van Westendorp's price sensitivity meter, 1976): at what
// price would it be so cheap you doubt the quality, a bargain, getting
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
// expensive with cheap. The tool reports that range too, so a reader can match
// another tool's output.
//
// The curves are read on a fine grid of prices: a power-of-ten step, at least
// 2,000 steps across the answers and never coarser than a tenth of the unit
// the result is shown in, so a crossing at a jump in the curves reads as the
// round price it is. Each crossing is found by linear interpolation between
// the two grid prices either side of it; where two curves run level for a
// stretch, the crossing is the middle of the stretch.
//
// scripts/plays-check.mjs runs price-range.test.mjs, which pins all of this to
// small sets worked out by hand.

import { mountWorkbench, pageData, lineChart, statRow, verdict, notes, table, field, select, formValues, parseTable, num, fmt, pct, money, esc } from "./_lib.js";

const KEYS = ["tooCheap", "cheap", "expensive", "tooExpensive"];
const COLS = ["too_cheap", "cheap", "expensive", "too_expensive"];
const EPS = 1e-9;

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

/** The currency the answers were typed in, so results are shown in it. Dollars when none is typed. */
function currencyOf(text) {
  const n = { $: 0, "£": 0, "€": 0 };
  for (const ch of String(text || "")) if (ch in n) n[ch]++;
  const [cur, count] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return count ? cur : "$";
}

/**
 * Survey answers to a model. Rows whose four answers are not in order (too
 * cheap <= cheap <= expensive <= too expensive) or that miss an answer are
 * dropped and counted, with their row numbers in the pasted table.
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
  const kept = [];
  const dropped = [];
  const segNames = new Map();
  rows.forEach((r, i) => {
    const v = KEYS.map((k) => num(r[at[k]]));
    const row = i + 2;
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
    throw new Error(`None of the ${fmt(rows.length)} rows can be used. Each needs four prices in order: too cheap at or below cheap, cheap at or below expensive, expensive at or below too expensive.`);
  }
  return { rows: kept, dropped, total: rows.length, segments: [...segNames.values()], cur: currencyOf(text) };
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
 * The grid of prices the curves are read on. The step is a power of ten, so
 * grid prices land exactly on typed prices such as 12.34: about 2,000 steps
 * across the answers or more, never coarser than a tenth of the unit the
 * result is shown in (a tenth of a cent under 100), and never more than about
 * 200,000 steps. One extra step each side, where every curve is at 0 or 100%.
 */
export function priceGrid(lo, hi, typical = hi) {
  let span = hi - lo;
  if (!(span > 0)) span = Math.max(Math.abs(hi), 1);
  let e = Math.floor(Math.log10(span / 2000));
  e = Math.min(e, typical < 100 ? -3 : -1);
  e = Math.max(e, Math.ceil(Math.log10(span / 200000)));
  const step = 10 ** e;
  const inv = e < 0 ? 10 ** -e : 0;
  const k0 = Math.floor(lo / step + EPS) - 1;
  const k1 = Math.ceil(hi / step - EPS) + 1;
  return { step, k0, k1, at: (k) => (inv ? k / inv : k * step) };
}

/**
 * Follows one falling-minus-rising difference along the grid and keeps where
 * it crosses zero. A sign change between two grid prices is placed by linear
 * interpolation; a stretch where the two curves are level gives the middle of
 * the stretch. NaN if it never turns negative.
 */
function tracker() {
  let seen = false;
  let px = NaN;
  let pd = NaN;
  let z0 = NaN;
  let z1 = NaN;
  let out = NaN;
  let done = false;
  return {
    push(x, d) {
      if (done) return;
      if (d > EPS) {
        seen = true;
        px = x;
        pd = d;
        z0 = z1 = NaN;
      } else if (d < -EPS) {
        done = true;
        out = !Number.isNaN(z0) ? (z0 + z1) / 2 : seen ? px + ((x - px) * pd) / (pd - d) : x;
      } else {
        if (Number.isNaN(z0)) z0 = x;
        z1 = x;
      }
    },
    get value() {
      return out;
    },
  };
}

/** Where curve a (falling) meets curve b (rising), both read on the prices xs. */
export function crossing(xs, a, b) {
  const t = tracker();
  for (let i = 0; i < xs.length; i++) t.push(xs[i], a[i] - b[i]);
  return t.value;
}

/**
 * The four points, and the narrower range some tools report, for one set of
 * rows. One pass along the grid with a running count per answer column, so
 * every difference between two curves is a whole number of people.
 */
export function analyse(rows) {
  const s = Object.fromEntries(KEYS.map((k) => [k, sorted(rows.map((r) => r[k]))]));
  const n = rows.length;
  const lo = s.tooCheap[0];
  const hi = s.tooExpensive[n - 1];
  const g = priceGrid(lo, hi, quantile(s.tooExpensive, 0.9));
  const t = { pmc: tracker(), pme: tracker(), opp: tracker(), ipp: tracker(), nlo: tracker(), nhi: tracker() };
  // a: too cheap answers below x; b: cheap answers below x; c: expensive at or below x; e: too expensive at or below x.
  let a = 0;
  let b = 0;
  let c = 0;
  let e = 0;
  for (let k = g.k0; k <= g.k1; k++) {
    const x = g.at(k);
    while (a < n && s.tooCheap[a] < x) a++;
    while (b < n && s.cheap[b] < x) b++;
    while (c < n && s.expensive[c] <= x) c++;
    while (e < n && s.tooExpensive[e] <= x) e++;
    // In people: too cheap n-a, cheap n-b, not cheap b, expensive c, not expensive n-c, too expensive e.
    t.pmc.push(x, n - a - b);
    t.pme.push(x, n - c - e);
    t.opp.push(x, n - a - e);
    t.ipp.push(x, n - b - c);
    t.nlo.push(x, n - a - c);
    t.nhi.push(x, n - b - e);
  }
  return {
    n,
    sorted: s,
    step: g.step,
    lo,
    hi,
    pmc: t.pmc.value,
    pme: t.pme.value,
    opp: t.opp.value,
    ipp: t.ipp.value,
    narrow: [t.nlo.value, t.nhi.value],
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

const decimals = (r) => (Math.max(r.pme || 0, r.check?.price || 0) < 100 ? 2 : 0);
const moneyFor = (r) => {
  const d = decimals(r);
  return (x) => money(x, d, r.cur);
};
const quantile = (xs, q) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor(q * (xs.length - 1))))];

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

const span = (lo, hi, M) => `${M(lo)} to ${M(hi)}`;

function chart(r, M, compact = false) {
  const [x0, x1] = domain(r);
  const steps = 240;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    pts.push({ x, ...curvesAt(r.sorted, x) });
  }
  const line = (k) => pts.map((p) => [p.x, p[k]]);
  const mid = (x, a, b) => {
    const v = curvesAt(r.sorted, x);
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
    xFmt: (v) => money(v, v % 1 ? 2 : 0, r.cur),
    yFmt: (v) => pct(v, 0),
    xLabel: "Price",
    yLabel: "Share of people",
    title: `Van Westendorp curves: acceptable range ${span(r.pmc, r.pme, M)}, optimal point ${M(r.opp)}`,
  });
  const key = `<ul class="pr-key" aria-label="What the lines are">
      <li>${swatch("info", false, 3)}Too cheap</li>
      <li>${swatch("info", true, 1.6)}Not cheap</li>
      <li>${swatch("bad", true, 1.6)}Not expensive</li>
      <li>${swatch("bad", false, 3)}Too expensive</li>
    </ul>`;
  return `<figure class="pfig">${key}${svg}<figcaption>The range runs between the green lines. Below it, more people call the price too cheap than call it not cheap (past their bargain price); above it, more call it too expensive than not expensive (under their expensive price). The black line is the optimal point, where as many call it too cheap as too expensive.</figcaption></figure>`;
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

/** The segment whose range sits lowest and the one that sits highest, if they differ enough to matter. */
function segmentSplit(r) {
  const ok = r.bySegment.filter((s) => s.n >= 10 && s.pme > s.pmc);
  if (ok.length < 2) return null;
  const lowS = ok.reduce((a, b) => (b.pme < a.pme ? b : a));
  const highS = ok.reduce((a, b) => (b.pme > a.pme ? b : a));
  return highS.pme >= lowS.pme * 1.25 ? { low: lowS, high: highS } : null;
}

/** A price a person would pick for a test: whole units from 10 up, halves below. */
const testPrice = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 2) / 2);

/**
 * Two prices to test: the optimal and indifference points when they are at
 * least 10% apart; otherwise the lower of them and a price halfway up the rest
 * of the range, since a test between two near-equal prices cannot tell them apart.
 */
export function testPair(r) {
  const a = Math.min(r.opp, r.ipp);
  const b = Math.max(r.opp, r.ipp);
  if (b - a >= a * 0.1) return [a, b];
  return [a, Math.min(r.pme, testPrice((b + r.pme) / 2))];
}

/** "9% think it too cheap and 3% too expensive", or "nobody" where nobody does. */
function rejects(c) {
  const lo = c.tooCheap > 0 ? `${pct(c.tooCheap, 0)} think it too cheap` : "nobody thinks it too cheap";
  const hi = c.tooExpensive > 0 ? `${pct(c.tooExpensive, 0)} too expensive` : "nobody too expensive";
  return `${lo} and ${hi}`;
}

export function render(r, opts = {}) {
  const M = moneyFor(r);
  const hasRange = r.pme > r.pmc;
  const at = (x) => curvesAt(r.sorted, x);
  // At a crossing the two curves meet, so each is reported as the level where they meet.
  const oppLevel = (at(r.opp).tooCheap + at(r.opp).tooExpensive) / 2;
  const ippLevel = (at(r.ipp).cheap + at(r.ipp).expensive) / 2;
  const used = r.segment !== "all" ? `${esc(r.segment)} only, of ${fmt(r.all)}` : r.dropped.length ? `${fmt(r.dropped.length)} of ${fmt(r.total)} rows left out` : "No rows left out";
  const stats = statRow([
    { k: "Acceptable range", v: hasRange ? `${M(r.pmc)} <i>to</i> ${M(r.pme)}` : "None", sub: "Too cheap meets not cheap, too expensive meets not expensive", tone: hasRange ? "c" : "bad" },
    { k: "Optimal price point", v: M(r.opp), sub: `About ${pct(oppLevel, 0)} call it too cheap, and as many too expensive` },
    { k: "Indifference point", v: M(r.ipp), sub: `About ${pct(ippLevel, 0)} call it cheap, and as many expensive` },
    { k: "Respondents used", v: fmt(r.n), sub: used, tone: r.n < 30 ? "warn" : "" },
  ]);

  const segTable = r.bySegment.length
    ? `<div class="pr-segs"><h4>By segment</h4>${table(
        ["Segment", "People", "Range", "Optimal", "Indifference"],
        r.bySegment.map((s) => ({
          cls: s.segment === r.segment ? "is-top" : "",
          cells: [esc(s.segment), fmt(s.n), s.pme > s.pmc ? span(s.pmc, s.pme, M) : "none", M(s.opp), M(s.ipp)],
        })),
        { align: ["", "r", "r", "r", "r"] }
      )}</div>`
    : "";

  // The read: the range, where the reader's price sits, what the segments say, then what to test.
  let tone = "c";
  const say = [];
  if (!hasRange) {
    tone = "bad";
    say.push(`These answers leave no acceptable range: too expensive overtakes not expensive at ${M(r.pme)}, before too cheap falls below not cheap at ${M(r.pmc)}. That usually means very different buyers are mixed together. Split the answers by segment, or check that everyone was asked about the same product.`);
  } else {
    say.push(`Price inside ${M(r.pmc)} to ${M(r.pme)}. Below it, more people doubt a price that low than think it is past a bargain; above it, more refuse to consider it than still think it is not expensive.`);
    if (r.check) {
      const c = r.check;
      if (c.price < r.pmc) {
        tone = "warn";
        say.push(`Your ${M(c.price)} is below the range: ${pct(c.tooCheap, 0)} would think it too cheap to be any good.`);
      } else if (c.price > r.pme) {
        tone = "warn";
        say.push(`Your ${M(c.price)} is above the range: ${pct(c.tooExpensive, 0)} would not consider it at that price.`);
      } else {
        const lo = Math.min(r.opp, r.ipp);
        const hi = Math.max(r.opp, r.ipp);
        const where =
          Math.abs(c.price - r.opp) <= r.opp * 0.05
            ? "close to the optimal point"
            : c.price < lo
              ? "below the optimal and indifference points"
              : c.price > hi
                ? "above the optimal and indifference points"
                : "between the optimal and indifference points";
        say.push(`Your ${M(c.price)} is inside it, ${where}: ${rejects(c)}.`);
      }
    }
    const split = r.segment === "all" ? segmentSplit(r) : null;
    if (split) {
      const [l, h] = [split.low, split.high];
      say.push(`The segments want different prices: ${esc(l.segment)} ${span(l.pmc, l.pme, M)}, ${esc(h.segment)} ${span(h.pmc, h.pme, M)}. One price leaves money with ${esc(h.segment)} or loses ${esc(l.segment)}, so price them as separate plans: test ${esc(l.segment)} near ${M(testPrice(Math.max(l.opp, l.ipp)))} and ${esc(h.segment)} near ${M(testPrice(Math.max(h.opp, h.ipp)))}.`);
    } else {
      const [a, b] = testPair(r);
      say.push(`Test ${M(a)} against ${M(b)} with real buyers before you commit to a price.`);
    }
  }

  const small = r.bySegment.filter((s) => s.n < 30).map((s) => `${esc(s.segment)} (${fmt(s.n)})`);
  const watch = [
    droppedNote(r),
    r.n < 50 ? `Only ${fmt(r.n)} answers: each person moves every curve by ${pct(1 / r.n, 1)}, so treat the points as rough until you have more.` : "",
    small.length ? `Small segments move a lot with each answer: ${small.join(", ")}.` : "",
    Number.isFinite(r.narrow[0]) && Number.isFinite(r.narrow[1]) && r.narrow[1] > r.narrow[0]
      ? `Some tools cross too cheap with expensive, and too expensive with cheap. That narrower range here is ${M(r.narrow[0])} to ${M(r.narrow[1])}. Say which one you used when you share the result.`
      : "",
    "These are stated prices, not behaviour. What people say they would pay and what they pay are different, so use the range to choose what to test, and confirm with a price test on new customers before you move everyone.",
    "Ask only people who understand the product: current users, or prospects who have just seen it work. A price for something they have not seen is a guess.",
    r.segments.length ? "" : "Segment it. One range across very different buyers can hide two markets. Add a segment column (plan, company size, use) and compare.",
    "Pair the price with a value metric, such as per seat, per meeting or per order, so what people pay grows with what they get.",
  ].filter(Boolean);

  return `
    ${stats}
    ${chart(r, M, opts.compact)}
    ${segTable}
    ${verdict(say.join(" "), tone, "The price")}
    ${notes(watch)}`;
}

export function summary(r) {
  const M = moneyFor(r);
  const lines = [
    `Price range (van Westendorp price sensitivity meter)${r.segment !== "all" ? `, segment: ${r.segment}` : ""}.`,
    `Respondents used: ${fmt(r.n)}${r.dropped.length ? ` (${fmt(r.dropped.length)} of ${fmt(r.total)} rows left out: answers out of order or missing)` : ""}.`,
    r.pme > r.pmc
      ? `Acceptable range: ${M(r.pmc)} to ${M(r.pme)} (point of marginal cheapness: too cheap meets not cheap; point of marginal expensiveness: too expensive meets not expensive).`
      : `Acceptable range: none. Too expensive overtakes not expensive at ${M(r.pme)}, before too cheap falls below not cheap at ${M(r.pmc)}: the answers probably mix very different buyers.`,
    `Optimal price point: ${M(r.opp)} (too cheap meets too expensive).`,
    `Indifference price point: ${M(r.ipp)} (cheap meets expensive).`,
  ];
  if (Number.isFinite(r.narrow[0]) && Number.isFinite(r.narrow[1])) lines.push(`Narrower range some tools report (too cheap meets expensive, too expensive meets cheap): ${M(r.narrow[0])} to ${M(r.narrow[1])}.`);
  if (r.check) {
    const c = r.check;
    const where = c.price < r.pmc ? "below the range" : c.price > r.pme ? "above the range" : "inside the range";
    lines.push(`Price checked: ${M(c.price)}, ${where}. ${pct(c.tooCheap, 0)} call it too cheap, ${pct(c.tooExpensive, 0)} too expensive.`);
  }
  if (r.bySegment.length) lines.push(`By segment: ${r.bySegment.map((s) => `${s.segment} ${M(s.pmc)} to ${M(s.pme)}, optimal ${M(s.opp)} (${fmt(s.n)} people)`).join("; ")}.`);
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
  'One row per person, prices per month. Columns too_cheap, cheap, expensive, too_expensive, and an optional segment. "$12" and "12.00" both work. Rows not in order are left out and counted.';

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
    ownBrief: "Paste one row per person with their four prices. Ask the four questions in this order: too cheap to trust, a bargain, getting expensive, too expensive to consider.",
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

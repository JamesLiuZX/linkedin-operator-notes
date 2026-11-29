// hub/src/js/plays/retention-curve.js
//
// Play: find out if your retention curve flattens. The input is a cohort
// table: one row per sign-up cohort, its size, then how many of it were still
// active in each period after sign-up (counts, or shares, or percentages).
// Cohorts too young to have reached a period leave that cell blank.
//
// The arithmetic, in order:
//   1. Each cohort as shares of its size.
//   2. The average curve: for each period, the size-weighted average of the
//      cohorts that reached it (so it is the share of all those users still
//      active). Periods that rest on a single cohort are drawn but not judged.
//   3. Where it flattens: the first period k after which no period-over-period
//      drop of the average curve reaches 1.5 points, with at least two drops
//      after k to judge by.
//   4. The floor: if it flattened, the mean of the last three judged points.
//      If not, a least squares fit of r(t) = a + (1 - a) * exp(-b t); the floor
//      is a. For each b on a fine log grid the best a has a closed form (clamped
//      to 0..1), which is the same as a grid over both, only finer.
//   5. The shape: "smiling" if the last judged point is at least 1 point above
//      the curve's earlier low, otherwise "flattening" if the floor is 3% or
//      more, otherwise "declining".
//   6. The cohort trend: retention of the newest three cohorts against the
//      oldest three, at the latest period all three newest reached (cohorts
//      that only have period 0 are skipped, since period 0 is everyone).

import { mountWorkbench, pageData, parseTable, lineChart, statRow, verdict, notes, select, formValues, num, fmt, pct, pp, mean, sum, clamp, esc } from "./_lib.js";

/** The blank file a reader downloads. Same text as hub/content/plays/retention-curve/data/retention-curve-template.csv. */
export const TEMPLATE = {
  name: "retention-curve-template.csv",
  text: [
    "cohort,size,p0,p1,p2,p3,p4,p5,p6",
    "2026-01,1200,1200,516,420,378,354,342,338",
    "2026-02,1340,1340,590,472,425,400,388,",
    "2026-03,1180,1180,519,413,372,350,,",
    "2026-04,1260,1260,557,446,401,,,",
  ].join("\n"),
};

/**
 * Sourced benchmarks, filled in by hand. Keyed by a category id from CATEGORIES:
 *   { period, low, high, label, source, url }
 *   period     "month 6" compares the average curve at that period; "month" or
 *              "week" alone compares the floor. The band is drawn only when the
 *              tool's period unit matches.
 *   low, high  shares, for example 0.25 and 0.45
 *   label      the band's words on the chart
 *   source, url  where the numbers come from
 * A category with no entry shows in the select as "(coming)", and cannot be picked.
 */
// Six-month user retention, good to great: averages of 20+ experts and investors,
// "the percentage of users who signed up and are still active" six months later.
// The enterprise range uses the article's table (~70% good); its heading says ~75%.
export const BENCHMARKS = {
  "consumer-social": { period: "month 6", low: 0.25, high: 0.45, label: "Consumer social, good to great", source: "Lenny Rachitsky and Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" },
  "consumer-transactional": { period: "month 6", low: 0.3, high: 0.5, label: "Consumer transactional, good to great", source: "Lenny Rachitsky and Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" },
  "consumer-saas": { period: "month 6", low: 0.4, high: 0.7, label: "Consumer SaaS, good to great", source: "Lenny Rachitsky and Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" },
  "smb-saas": { period: "month 6", low: 0.6, high: 0.8, label: "SMB and mid-market SaaS, good to great", source: "Lenny Rachitsky and Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" },
  "enterprise-saas": { period: "month 6", low: 0.7, high: 0.9, label: "Enterprise SaaS, good to great", source: "Lenny Rachitsky and Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" },
};

export const CATEGORIES = [
  ["consumer-social", "Consumer social"],
  ["consumer-transactional", "Consumer transactional"],
  ["consumer-saas", "Consumer SaaS"],
  ["smb-saas", "SMB and mid-market SaaS"],
  ["enterprise-saas", "Enterprise SaaS"],
];

const STEP = 0.015; // a drop under 1.5 points a period counts as flat
const RISE = 0.01; // a rise of 1 point above the earlier low counts as a smile
const FLOOR_MIN = 0.03; // below 3%, there is no floor to speak of
const TREND = 0.02; // newest against oldest: a gap of 2 points or more is worth a sentence

/* ------------------------------------------------------------- reading */

const PERIOD = /^(?:p|period|m|mo|month|w|wk|week|d|day)?[\s_.-]*\d+$/i;
const BLANK = /^(|-|n\/?a|na|null|none)$/i;
const ISO = /^\d{4}-\d{2}(-\d{2})?$/;

/** The last period a cohort has a value for, or -1. */
export const reach = (c) => c.shares.reduce((r, v, k) => (v != null && Number.isFinite(v) ? k : r), -1);

/**
 * Text (CSV, TSV or a spreadsheet copy) to a model. Values are read as shares
 * when any ends in % or all are at most 1, and otherwise as counts divided by
 * the cohort's size.
 */
export function parse(text, opts = {}) {
  const { headers, rows } = parseTable(text);
  if (!headers.length || !rows.length)
    throw new Error("Paste a cohort table: a header row, then one row per cohort with its name, its size and how many were still active in each period.");
  if (headers.length < 3) throw new Error("A cohort table needs at least three columns: the cohort, its size and period 0.");
  const hasSize = !PERIOD.test(String(headers[1]).trim());
  const first = hasSize ? 2 : 1;
  const width = headers.length - first;
  if (width < 2) throw new Error("Add at least two period columns, p0 and p1, after the cohort and its size.");

  const where = (i, k) => `${rows[i][0] || `row ${i + 1}`}, ${headers[first + k] || `period ${k}`}`;
  const raw = rows.map((r) => Array.from({ length: width }, (_, k) => String(r[first + k] ?? "").trim()));
  let anyPct = false;
  let allShare = true;
  let any = false;
  raw.forEach((r, i) =>
    r.forEach((s, k) => {
      if (BLANK.test(s)) return;
      const v = num(s);
      if (!Number.isFinite(v)) throw new Error(`"${s}" (${where(i, k)}) is not a number. Leave a cell blank if the cohort has not reached that period yet.`);
      if (v < 0) throw new Error(`${where(i, k)} is below zero. A cohort cannot have fewer than no one active.`);
      any = true;
      if (/%$/.test(s)) anyPct = true;
      if (v > 1) allShare = false;
    })
  );
  if (!any) throw new Error("The period columns are empty. Put how many of each cohort were active in each period, or the share.");
  const mode = anyPct ? "percent" : allShare ? "share" : "count";

  let cohorts = rows.map((r, i) => {
    const label = r[0] || `Cohort ${i + 1}`;
    const vals = raw[i].map((s) => (BLANK.test(s) ? null : num(s)));
    let size = hasSize ? num(r[1]) : NaN;
    let shares;
    if (mode === "count") {
      if (!(size > 0)) size = vals[0];
      if (!(size > 0)) throw new Error(`Cohort ${label} has no size. Put how many people signed up in the size column.`);
      vals.forEach((v, k) => {
        if (v != null && v > size * (1 + 1e-9))
          throw new Error(`Cohort ${label} has ${fmt(v)} active in ${headers[first + k]} but a size of ${fmt(size)}. A cohort cannot have more active people than it started with. If these are percentages, add a % sign.`);
      });
      shares = vals.map((v) => (v == null ? null : v / size));
    } else {
      shares = vals.map((v) => (v == null ? null : mode === "percent" && v > 1 ? v / 100 : v));
      shares.forEach((v, k) => {
        if (v != null && v > 1 + 1e-9) throw new Error(`Cohort ${label} shows more than 100% active in ${headers[first + k]}.`);
      });
      if (!(size > 0)) size = hasSize ? NaN : 1;
      if (!(size > 0)) throw new Error(`Cohort ${label} has no size. Put how many people signed up in the size column.`);
    }
    return { label, size, shares };
  });

  // Oldest first. Dates sort; otherwise a table whose first row is the youngest is turned round.
  let reordered = null;
  if (cohorts.length > 1 && cohorts.every((c) => ISO.test(c.label))) {
    const sorted = [...cohorts].sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
    if (sorted.some((c, i) => c !== cohorts[i])) reordered = "sorted";
    cohorts = sorted;
  } else if (cohorts.length > 1 && reach(cohorts[0]) < reach(cohorts[cohorts.length - 1])) {
    cohorts = [...cohorts].reverse();
    reordered = "reversed";
  }

  return {
    cohorts,
    mode,
    hasSize,
    periods: width,
    unit: opts.unit === "week" ? "week" : "month",
    benchmark: opts.benchmark && opts.benchmark !== "none" ? opts.benchmark : null,
    reordered,
  };
}

/* --------------------------------------------------------- arithmetic */

/** For each period, the size-weighted average share of the cohorts that reached it. */
export function averageCurve(cohorts) {
  const N = Math.max(0, ...cohorts.map((c) => c.shares.length));
  const out = [];
  for (let k = 0; k < N; k++) {
    let w = 0;
    let s = 0;
    let n = 0;
    for (const c of cohorts) {
      const v = c.shares[k];
      if (v == null || !Number.isFinite(v)) continue;
      w += c.size;
      s += c.size * v;
      n++;
    }
    out.push({ k, value: w > 0 ? s / w : NaN, cohorts: n, users: w });
  }
  return out;
}

/** The first period after which no drop reaches `step`, judged on at least two drops. Null if there is none. */
export function flattensAt(v, step = STEP) {
  const N = v.length - 1;
  for (let k = 0; k <= N - 2; k++) {
    let flat = true;
    for (let j = k + 1; j <= N; j++) {
      if (v[j - 1] - v[j] >= step - 1e-9) {
        flat = false;
        break;
      }
    }
    if (flat) return k;
  }
  return null;
}

/** A smile: the last point is at least `rise` above the lowest earlier point (period 1 on). */
export function smileOf(v, rise = RISE) {
  const J = v.length - 1;
  if (J < 3) return null;
  let lowAt = 1;
  for (let k = 2; k < J; k++) if (v[k] < v[lowAt]) lowAt = k;
  return v[J] - v[lowAt] >= rise - 1e-9 ? { lowAt, low: v[lowAt], at: J, high: v[J] } : null;
}

/**
 * Least squares fit of r(t) = a + (1 - a) e^(-b t) to points [[t, r]].
 * Returns { a, b, sse }: a is where the curve settles.
 */
export function fitFloor(points) {
  let best = { a: NaN, b: NaN, sse: Infinity };
  const tryB = (b) => {
    let suu = 0;
    let suy = 0;
    for (const [t, r] of points) {
      const e = Math.exp(-b * t);
      const u = 1 - e;
      suu += u * u;
      suy += u * (r - e);
    }
    const a = clamp(suu > 0 ? suy / suu : 0, 0, 1);
    let sse = 0;
    for (const [t, r] of points) sse += (r - (a + (1 - a) * Math.exp(-b * t))) ** 2;
    if (sse < best.sse) best = { a, b, sse };
  };
  for (let i = 0; i <= 400; i++) tryB(0.005 * 2000 ** (i / 400)); // b from 0.005 to 10
  const b0 = best.b;
  const r = 2000 ** (1 / 400);
  for (let i = -100; i <= 100; i++) tryB(b0 * r ** (i / 100));
  return best;
}

/**
 * The newest three cohorts against the oldest three (fewer when there are under
 * six), at the latest period all of the newest reached. Cohorts with only
 * period 0 are skipped. Shares are size-weighted within each group.
 */
export function cohortTrend(cohorts) {
  const grown = cohorts.filter((c) => reach(c) >= 1);
  if (grown.length < 2) return null;
  const k = Math.min(3, Math.floor(grown.length / 2));
  const newest = grown.slice(-k);
  const oldest = grown.slice(0, k);
  const at = Math.min(...newest.map(reach));
  const pooled = (group) => {
    let w = 0;
    let s = 0;
    for (const c of group) {
      const v = c.shares[at];
      if (v == null || !Number.isFinite(v)) continue;
      w += c.size;
      s += c.size * v;
    }
    return w > 0 ? s / w : NaN;
  };
  const a = pooled(newest);
  const b = pooled(oldest);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { at, k, newest: a, oldest: b, diff: a - b, newestLabels: newest.map((c) => c.label), oldestLabels: oldest.map((c) => c.label) };
}

/** A benchmark's period: "month 6" is { unit: "month", at: 6 }; "month" is { unit: "month", at: null }. */
export function benchPeriod(b) {
  const m = /^(week|month)s?(?:\s*(\d+))?$/i.exec(String(b?.period ?? "").trim());
  return m ? { unit: m[1].toLowerCase(), at: m[2] != null ? Number(m[2]) : null } : { unit: null, at: null };
}

export function compute(m, _opts, benchmarks = BENCHMARKS) {
  const curve = averageCurve(m.cohorts);
  const minC = m.cohorts.length >= 2 ? 2 : 1;
  let J = -1;
  for (const p of curve) {
    if (p.cohorts >= minC && Number.isFinite(p.value)) J = p.k;
    else break;
  }
  const judged = curve.slice(0, J + 1).map((p) => p.value);
  const flat = flattensAt(judged);
  const smile = smileOf(judged);

  let floor = NaN;
  let floorHow = "short";
  let fit = null;
  if (smile) {
    floor = smile.low;
    floorHow = "low";
  } else if (flat != null) {
    floor = mean(judged.slice(-3));
    floorHow = "flat";
  } else if (J >= 3) {
    fit = fitFloor(judged.map((v, t) => [t, v]).slice(1));
    floor = fit.a;
    floorHow = "fit";
  }
  const shape = smile ? "smiling" : !Number.isFinite(floor) ? "unclear" : floor >= FLOOR_MIN ? "flattening" : "declining";

  let bench = null;
  const entry = m.benchmark ? benchmarks[m.benchmark] : null;
  if (entry) {
    const { unit, at } = benchPeriod(entry);
    const matches = !unit || unit === m.unit;
    const value = at != null ? curve[at]?.value : floor;
    const where = !Number.isFinite(value) ? null : value < entry.low ? "below" : value > entry.high ? "above" : "within";
    bench = { ...entry, id: m.benchmark, unit, at, matches, value, where };
  }

  return {
    ...m,
    curve,
    J,
    judged,
    thinTail: curve.length - 1 - J,
    p1: J >= 1 ? judged[1] : NaN,
    lastDrop: J >= 1 ? judged[J - 1] - judged[J] : NaN,
    flat,
    smile,
    floor,
    floorHow,
    fit,
    shape,
    trend: cohortTrend(m.cohorts),
    bench,
    users: sum(m.cohorts.map((c) => (Number.isFinite(c.size) ? c.size : 0))),
  };
}

/* ------------------------------------------------------------- words */

const unitWords = (r) => (r.unit === "week" ? ["Week", "week", "weeks", "weekly"] : ["Month", "month", "months", "monthly"]);
const plural = (n, one, many) => (n === 1 ? one : many);

function heat(r) {
  const [U] = unitWords(r);
  const N = r.curve.length;
  const showSize = r.hasSize || r.mode === "count";
  const later = r.cohorts.flatMap((c) => c.shares.slice(1)).filter((v) => v != null && Number.isFinite(v));
  const lo = later.length ? Math.min(...later) : 0;
  const hi = later.length ? Math.max(...later) : 1;
  const mix = (v, k) => Math.round(k === 0 ? 70 : 8 + 62 * (hi > lo ? (v - lo) / (hi - lo) : 1));
  const td = (v, k) =>
    v == null || !Number.isFinite(v) ? `<td class="rc-x"></td>` : `<td class="r" style="background:color-mix(in srgb, var(--c) ${mix(clamp(v, lo, 1), k)}%, var(--paper))">${pct(v, 0)}</td>`;
  const head = `<tr><th>Cohort</th>${showSize ? `<th class="r">Size</th>` : ""}${Array.from({ length: N }, (_, k) => `<th class="r">${U[0]}${k}</th>`).join("")}</tr>`;
  const body = r.cohorts
    .map((c) => `<tr><td>${esc(c.label)}</td>${showSize ? `<td class="r">${fmt(c.size)}</td>` : ""}${Array.from({ length: N }, (_, k) => td(c.shares[k], k)).join("")}</tr>`)
    .join("");
  const avg = `<tr class="rc-avg"><td>Average</td>${showSize ? `<td class="r">${fmt(r.users)}</td>` : ""}${r.curve
    .map((p) => (Number.isFinite(p.value) ? `<td class="r">${pct(p.value, 0)}</td>` : `<td class="rc-x"></td>`))
    .join("")}</tr>`;
  return `<div class="pt-wrap rc-heat"><table class="pt"><caption>Every cohort, ${esc(unitWords(r)[1])} by ${esc(unitWords(r)[1])}. Darker is more people still active.</caption><thead>${head}</thead><tbody>${body}${avg}</tbody></table></div>`;
}

function readLine(r) {
  const [, u, us] = unitWords(r);
  if (r.shape === "smiling") {
    const s = r.smile;
    return {
      tone: "ok",
      text: `The curve smiles: it falls to ${pct(s.low, 0)} at ${u} ${s.lowAt}, then climbs back to ${pct(s.high, 0)} by ${u} ${s.at}. Some people come back, or teams grow into the product. Find out who returns and what brings them back, because that is behaviour worth designing for: interview a few people who came back and a few who never did.`,
    };
  }
  if (r.shape === "flattening" && r.floorHow === "flat")
    return {
      tone: "ok",
      text: `Retention flattens at ${u} ${r.flat}, at about ${pct(r.floor, 0)} of each cohort. The people still here after ${u} ${r.flat} keep coming back: that floor is the base your growth compounds on. The work is before ${u} ${r.flat}. Find out why people leave in the first ${us}: interview some who left and some who stayed, then run the interview synthesis workflow on the transcripts.`,
    };
  if (r.shape === "flattening" && r.lastDrop < STEP)
    return {
      tone: "warn",
      text: `The curve may be flattening: its last ${u} lost only ${fmt(r.lastDrop * 100, 1)} points, but one ${u} is too few to call it. If it keeps the shape it has so far, it settles near ${pct(r.floor, 0)}. Check again in a ${u} or two, and meanwhile find out why people leave early: interview some who left and some who stayed.`,
    };
  if (r.shape === "flattening")
    return {
      tone: "warn",
      text: `The curve has not flattened yet: it lost ${fmt(r.lastDrop * 100, 1)} points in its last ${u}. If it keeps the shape it has so far, it settles near ${pct(r.floor, 0)}. Give it a few more ${us} before you call the floor, and meanwhile find out why people leave early: interview some who left and some who stayed.`,
    };
  if (r.shape === "declining")
    return {
      tone: "bad",
      text: `The curve does not flatten: it keeps falling and points to about ${pct(r.floor, 0)}. No group of users has found a lasting reason to stay, so more sign-ups would leak away too. Fix retention before you spend on growth: interview the people who stayed longest and the ones who left early, and look for what the stayers found.`,
    };
  return {
    tone: "warn",
    text: `Too few periods to judge: the average curve has ${fmt(r.J + 1)} reliable ${plural(r.J + 1, "point", "points")} so far. Add more ${us} of data, or older cohorts, before you read anything into the shape.`,
  };
}

function trendLine(r) {
  const t = r.trend;
  const [, u] = unitWords(r);
  if (!t || Math.abs(t.diff) < TREND - 1e-9) return "";
  return t.diff > 0
    ? ` The newest cohorts keep ${fmt(t.diff * 100, 1)} points more at ${u} ${t.at} than the oldest, so something changed for them. Find out what (a feature, a channel, a season) before you credit it.`
    : ` The newest cohorts keep ${fmt(Math.abs(t.diff) * 100, 1)} points less at ${u} ${t.at} than the oldest. Check where the newest people came from: a new channel or a promotion often brings people who leave sooner.`;
}

function benchLine(r) {
  const b = r.bench;
  if (!b || !b.matches || !b.where) return "";
  const [, u] = unitWords(r);
  const what = b.at != null ? `${u} ${b.at} retention` : "floor";
  return ` Against ${esc(b.label)} (${pct(b.low, 0)} to ${pct(b.high, 0)}, ${esc(b.source)}), your ${what} of ${pct(b.value, 0)} is ${b.where} the range.`;
}

export function render(r) {
  const [U, u, us] = unitWords(r);
  const t = r.trend;
  const floorStat =
    r.floorHow === "low"
      ? { k: "Lowest point", v: pct(r.floor, 1), sub: `at ${u} ${r.smile.lowAt}, then it rises` }
      : r.floorHow === "flat"
        ? { k: "Floor", v: pct(r.floor, 1), sub: `mean of the last three ${us}` }
        : r.floorHow === "fit"
          ? { k: "Floor", v: pct(r.floor, 1), sub: "fitted: where the curve is heading", tone: r.shape === "declining" ? "bad" : "" }
          : { k: "Floor", v: "n/a", sub: "too few periods to tell" };

  const stats = statRow([
    { k: `${U} 1 retention`, v: pct(r.p1, 1), sub: Number.isFinite(r.p1) ? `${fmt(r.curve[1].cohorts)} ${plural(r.curve[1].cohorts, "cohort", "cohorts")}, weighted by size` : "no period 1 yet" },
    floorStat,
    r.flat != null
      ? { k: "Flattens at", v: `${U} ${r.flat}`, sub: "no later drop of 1.5 pts or more" }
      : {
          k: "Flattens at",
          v: "Not yet",
          sub: !Number.isFinite(r.lastDrop) ? "" : r.lastDrop < STEP ? `last ${u} lost ${fmt(r.lastDrop * 100, 1)} pts, too soon to call` : `still losing ${fmt(r.lastDrop * 100, 1)} pts a ${u}`,
          tone: "warn",
        },
    t
      ? { k: "Newest vs oldest", v: pp(t.diff, 1), sub: `at ${u} ${t.at}, newest ${t.k} cohorts against the oldest ${t.k}`, tone: t.diff >= TREND ? "ok" : t.diff <= -TREND ? "bad" : "" }
      : { k: "Newest vs oldest", v: "n/a", sub: "needs two cohorts past period 0" },
  ]);

  const N = r.curve.length - 1;
  const series = r.cohorts.map((c) => ({ name: c.label, points: c.shares.map((v, k) => [k, v == null ? NaN : v * 100]), tone: "muted", width: 1.2 }));
  if (r.thinTail > 0) series.push({ name: "Thin", points: r.curve.slice(Math.max(0, r.J)).map((p) => [p.k, p.value * 100]), tone: "c", dash: true, width: 2 });
  series.push({ name: "Average", points: r.judged.map((v, k) => [k, v * 100]), tone: "c", width: 3.5, dots: true, label: "Average" });
  const bands = [];
  if (Number.isFinite(r.floor) && r.floor >= FLOOR_MIN)
    bands.push({ y0: Math.max(0, r.floor - 0.01) * 100, y1: (r.floor + 0.01) * 100, tone: "c" });
  if (r.bench?.matches) bands.push({ y0: r.bench.low * 100, y1: r.bench.high * 100, tone: "info", label: r.bench.label });
  const chart = lineChart({
    series,
    bands,
    vlines: r.flat != null && r.flat > 0 ? [{ x: r.flat, label: "Flattens", tone: "ink" }] : [],
    marks: r.smile ? [{ x: r.smile.lowAt, y: r.smile.low * 100, tone: "ink" }] : [],
    xLabel: `${U}s since sign-up`,
    yLabel: "Still active",
    xFmt: (v) => fmt(v),
    yFmt: (v) => `${fmt(v)}%`,
    xDomain: [0, Math.max(1, N)],
    yDomain: [0, 108],
    yTicks: 6,
    xTicks: Math.min(N, 12),
    title: `Retention by ${u} since sign-up: every cohort, and the size-weighted average`,
  });

  const rd = readLine(r);
  const watch = [
    `Flattens here means: from that ${u} on, no ${u} loses 1.5 points or more of the cohort.`,
    r.thinTail === 1 ? `The last ${u} of the average rests on a single cohort, so it is drawn dashed and not used to judge the shape.` : "",
    r.thinTail > 1 ? `The last ${fmt(r.thinTail)} ${us} of the average rest on a single cohort, so they are drawn dashed and not used to judge the shape.` : "",
    `Late ${us} average only the oldest cohorts, so the average curve mixes old behaviour with new. Read the newest-against-oldest number before you trust the average.`,
    `Count someone as active when they get the product's value (a plan edited, an order placed), not when they log in. A login curve flattens higher than a value curve.`,
    r.shape === "smiling" ? "A smile can also come from win-back emails, a season or a price change. Check what the returning people do before you celebrate." : "",
    r.bench && !r.bench.matches
      ? `The ${esc(r.bench.label)} benchmark is measured in ${r.bench.unit}s and this table is in ${us}, so it is not drawn. It needs a ${r.bench.unit === "week" ? "weekly" : "monthly"} cohort table.`
      : "",
    r.bench?.matches && r.bench.at != null && !Number.isFinite(r.bench.value) ? `The ${esc(r.bench.label)} benchmark is for ${u} ${r.bench.at}, and this table stops before it.` : "",
    `Read as ${r.mode === "count" ? "counts of active people, divided by each cohort's size" : "shares of each cohort"}${r.reordered ? `, with the cohorts put ${r.reordered === "sorted" ? "in date order" : "oldest first"}` : ""}.`,
  ].filter(Boolean);

  return `
    ${stats}
    <figure class="pfig">${chart}<figcaption>Each thin line is one cohort. The bold line is the average of the cohorts that reached each ${u}, weighted by size${r.thinTail > 0 ? "; it turns dashed where only one cohort is left" : ""}.${
      Number.isFinite(r.floor) && r.floor >= FLOOR_MIN ? (r.floorHow === "low" ? ` The shaded band is the low point, ${pct(r.floor, 0)} at ${u} ${r.smile.lowAt}.` : ` The shaded band is the floor, about ${pct(r.floor, 0)}.`) : ""
    }</figcaption></figure>
    ${heat(r)}
    ${verdict(rd.text + trendLine(r) + benchLine(r), rd.tone, "The read")}
    ${notes(watch)}`;
}

export function summary(r) {
  const [U, u, us, ly] = unitWords(r);
  const t = r.trend;
  const lines = [
    `Retention curve: ${fmt(r.cohorts.length)} ${ly} cohorts${r.hasSize || r.mode === "count" ? `, ${fmt(r.users)} people in all` : ""} (read as ${r.mode === "count" ? "counts" : "shares"}).`,
    `Average curve, share still active (size-weighted): ${r.curve.map((p, k) => `${U[0]}${k} ${Number.isFinite(p.value) ? pct(p.value, 1) : "n/a"}${k > r.J ? " (one cohort)" : ""}`).join(", ")}.`,
    `Shape: ${r.shape}. ${r.flat != null ? `Flattens at ${u} ${r.flat} (no later drop of 1.5 pts or more).` : `Has not flattened (last drop ${fmt(r.lastDrop * 100, 1)} pts).`} ${
      r.floorHow === "low" ? `Lowest point ${pct(r.floor, 1)} at ${u} ${r.smile.lowAt}, then up to ${pct(r.smile.high, 1)} by ${u} ${r.smile.at}.` : r.floorHow === "flat" ? `Floor ${pct(r.floor, 1)} (mean of the last three ${us}).` : r.floorHow === "fit" ? `Fitted floor ${pct(r.floor, 1)}.` : "Too few periods for a floor."
    }`,
    t ? `Newest ${t.k} cohorts against the oldest ${t.k}, at ${u} ${t.at}: ${pct(t.newest, 1)} against ${pct(t.oldest, 1)} (${pp(t.diff, 1)}). Newest: ${t.newestLabels.join(", ")}. Oldest: ${t.oldestLabels.join(", ")}.` : "Cohort trend: not enough cohorts past period 0.",
  ];
  if (r.bench?.matches && r.bench.where) lines.push(`Benchmark (${r.bench.label}, ${r.bench.source}): ${pct(r.bench.low, 0)} to ${pct(r.bench.high, 0)}; this curve is ${r.bench.where} it.`);
  lines.push(`The read: ${(readLine(r).text + trendLine(r) + benchLine(r)).replace(/<[^>]+>/g, "")}`);
  lines.push("Made with the retention curve play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* --------------------------------------------------------------- page */

function controls(v = {}) {
  const c = { unit: "month", benchmark: "none", ...v };
  const sel = BENCHMARKS[c.benchmark] ? c.benchmark : "none";
  const options = [
    `<option value="none"${sel === "none" ? " selected" : ""}>No benchmark</option>`,
    ...CATEGORIES.map(([id, label]) =>
      BENCHMARKS[id] ? `<option value="${esc(id)}"${sel === id ? " selected" : ""}>${esc(label)}</option>` : `<option value="${esc(id)}" disabled>${esc(label)} (coming)</option>`
    ),
  ].join("");
  return `
    <div class="pf-grid">
      ${select("unit", "Each period is a", c.unit, [["month", "Month"], ["week", "Week"]])}
      <label class="pf"><span>Compare with</span><span class="pf-in"><select name="benchmark">${options}</select></span></label>
    </div>`;
}

const readControls = (form) => {
  const v = formValues(form);
  return { unit: v.unit === "week" ? "week" : "month", benchmark: v.benchmark || "none" };
};

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  const opts = { unit: "month", benchmark: "none", ...(d.controls || {}) };
  return compute(parse(d.text || "", opts), opts);
}

export function mount(root) {
  return mountWorkbench(root, {
    data: pageData(root),
    inputLabel: "Cohort table, as CSV",
    inputHelp: "One row per cohort: its name, its size, then how many were active in period 0, 1, 2 and on. Counts, shares or percentages all work. Leave a cell blank where a cohort is too young.",
    template: TEMPLATE,
    rows: 10,
    controls,
    readControls,
    ownControls: { unit: "month", benchmark: "none" },
    ownBrief: "Paste your own cohort table in the shape of the template. Most analytics tools export one: choose sign-up cohorts and the action that means someone got value, not logins.",
    parse,
    compute: (m, opts) => compute(m, opts),
    render,
    summary,
  });
}

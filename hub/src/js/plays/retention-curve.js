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
//      active). Periods that rest on a single cohort are drawn but not judged,
//      unless the table has only one cohort.
//   3. Where it flattens: the first period k after which no period-over-period
//      drop of the average curve reaches 1.5 points, with at least two drops
//      after k to judge by.
//   4. The floor: if the curve smiles (step 5), its low point. If it flattened,
//      the mean of the last three judged points. Otherwise, with at least four
//      judged points, a least squares fit from period 1 on of
//      r(t) = a + (r1 - a) * exp(-b (t - 1)), where r1 is period 1; the floor
//      is a, and never above the last judged point. For each b on a fine log
//      grid the best a has a closed form (clamped to 0..1). With fewer judged
//      points there is no floor and the shape is "unclear".
//   5. The shape: "smiling" if the last two judged points are each at least
//      1 point above the curve's earlier low (and, when the table gives sizes,
//      more than two standard errors above it), otherwise "flattening" if the
//      floor is 3% or more, otherwise "declining".
//   6. The cohort trend: retention of the newest three cohorts against the
//      oldest three (the newest half against the oldest half when there are
//      under six), at the latest period all the newest reached (cohorts that
//      only have period 0 are skipped, since period 0 is everyone). The read
//      names a gap of 2 points or more that is also over two standard errors.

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
 *   { period, low, high, base, label, source, url }
 *   period     "month 6" compares the average curve at that period; "month" or
 *              "week" alone compares the floor. The band is drawn only when the
 *              tool's period unit matches.
 *   low, high  shares, for example 0.25 and 0.45
 *   base       who the band counts from, for example "registered users"; empty
 *              when the source does not say
 *   label      the band's words on the chart
 *   source, url  where the numbers come from
 * A category with no entry shows in the select as "(coming)", and cannot be picked.
 */
// Six-month retention, good to great: the bars Lenny Rachitsky and Casey Winters set
// from the answers of 20 growth practitioners and public data (not averages). Each
// band counts from its own base, which the article gives per category except
// enterprise. The enterprise range uses the article's table (~70% good); its heading
// says ~75%.
const LENNY = { source: "Lenny Rachitsky with Casey Winters, 2020", url: "https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29" };
export const BENCHMARKS = {
  "consumer-social": { period: "month 6", low: 0.25, high: 0.45, base: "registered users", label: "Consumer social, good to great", ...LENNY },
  "consumer-transactional": { period: "month 6", low: 0.3, high: 0.5, base: "people who made at least one transaction", label: "Consumer transactional, good to great", ...LENNY },
  "consumer-saas": { period: "month 6", low: 0.4, high: 0.7, base: "people who started a paid subscription", label: "Consumer SaaS, good to great", ...LENNY },
  "smb-saas": { period: "month 6", low: 0.6, high: 0.8, base: "companies that started a paid subscription", label: "SMB and mid-market SaaS, good to great", ...LENNY },
  "enterprise-saas": { period: "month 6", low: 0.7, high: 0.9, base: "", label: "Enterprise SaaS, good to great", ...LENNY },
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
  let width = headers.length - first;
  // A trailing comma in an export adds a column with no name and no values: drop it.
  while (width > 0 && !String(headers[first + width - 1] ?? "").trim() && rows.every((r) => !String(r[first + width - 1] ?? "").trim())) width--;
  if (width < 2) throw new Error("Add at least two period columns, p0 and p1, after the cohort and its size.");
  const kinds = new Set();
  headers.slice(first, first + width).forEach((h, k) => {
    const name = String(h).trim();
    if (!PERIOD.test(name)) throw new Error(`"${name}" is not a period. Name the period columns p0, p1, p2 and on, one for each week or month since sign-up.`);
    const n = Number(/\d+$/.exec(name)[0]);
    if (n !== k)
      throw new Error(`The period columns must run 0, 1, 2 and on with none missing, but "${name}" is where period ${k} should be.${k === 0 && n === 1 ? " Add a period 0 column, the same as the size, before it." : ""}`);
    const pre = name.replace(/[\s_.-]*\d+$/, "").toLowerCase();
    kinds.add(["w", "wk", "week"].includes(pre) ? "week" : ["m", "mo", "month"].includes(pre) ? "month" : ["d", "day"].includes(pre) ? "day" : "");
  });
  if (kinds.has("day")) throw new Error("This reader works in weeks or months, and these columns are days. Group the days into weeks first: week 0, week 1 and on.");
  const headerUnit = kinds.size === 1 && !kinds.has("") ? [...kinds][0] : null;

  const where = (i, k) => `${rows[i][0] || `row ${i + 1}`}, ${headers[first + k] || `period ${k}`}`;
  const raw = rows.map((r) => Array.from({ length: width }, (_, k) => String(r[first + k] ?? "").trim()));
  let anyPct = false;
  let allShare = true;
  let any = false;
  raw.forEach((r, i) =>
    r.forEach((s, k) => {
      if (BLANK.test(s)) return;
      if (/^\d+,\d{1,2}%?$/.test(s)) throw new Error(`"${s}" (${where(i, k)}) uses a comma for decimals. Use a full stop, as in ${s.replace(",", ".")}.`);
      const v = num(s);
      if (!Number.isFinite(v)) throw new Error(`"${s}" (${where(i, k)}) is not a number. Leave a cell blank if the cohort has not reached that period yet.`);
      if (v < 0) throw new Error(`${where(i, k)} is below zero. Active counts and shares cannot be negative.`);
      any = true;
      if (/%$/.test(s)) anyPct = true;
      if (v > 1) allShare = false;
    })
  );
  if (!any) throw new Error("The period columns are empty. Put how many of each cohort were active in each period, or the share.");
  const mode = anyPct ? "percent" : allShare ? "share" : "count";
  // Period 0 is everyone, so a counts table has its size there. 100 in every row against other sizes is a percentage with no % sign.
  if (mode === "count" && hasSize && raw.every((r) => num(r[0]) === 100) && rows.some((r) => num(r[1]) !== 100))
    throw new Error("Period 0 is 100 in every row but the sizes are not, so these look like percentages. Add a % sign to each value, or give counts of people.");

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
      // num() has already turned "40%" into 0.4, so only a plain number over 1 is a percentage without its sign.
      raw[i].forEach((s, k) => {
        if (mode === "percent" && vals[k] != null && !/%$/.test(s) && vals[k] > 100)
          throw new Error(`Some cells have a % sign and some do not, and "${s}" (${where(i, k)}) is over 100. Use one format for the whole table: counts, or percentages with a % sign.`);
      });
      shares = vals.map((v, k) => (v == null ? null : mode === "percent" && v > 1 && !/%$/.test(raw[i][k]) ? v / 100 : v));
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
    unit: headerUnit || (opts.unit === "week" ? "week" : "month"),
    unitFromHeaders: !!headerUnit && headerUnit !== (opts.unit === "week" ? "week" : "month"),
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

/**
 * A smile: the last two points are each at least `rise` above the lowest earlier point
 * (period 1 on), so one good period at the end is not enough. `users`, when given, is how
 * many people each point rests on: a rise must then also clear two standard errors.
 */
export function smileOf(v, rise = RISE, users = []) {
  const J = v.length - 1;
  if (J < 4) return null;
  let lowAt = 1;
  for (let k = 2; k < J - 1; k++) if (v[k] < v[lowAt]) lowAt = k;
  const need = (k) => Math.max(rise, users[k] > 0 ? 2 * Math.sqrt((v[k] * (1 - v[k])) / users[k]) : 0);
  const up = (k) => v[k] - v[lowAt] >= need(k) - 1e-9;
  return up(J - 1) && up(J) ? { lowAt, low: v[lowAt], at: J, high: v[J] } : null;
}

/**
 * Least squares fit of r(t) = a + (r1 - a) e^(-b (t - t1)) to points [[t, r]], where
 * (t1, r1) is the first point: the curve decays from where it is at period 1 towards a,
 * so a steep first drop cannot pull the floor above the later points.
 * Returns { a, b, sse }: a is where the curve settles.
 */
export function fitFloor(points) {
  let best = { a: NaN, b: NaN, sse: Infinity };
  const [t1, r1] = points[0] || [0, 1];
  const tryB = (b) => {
    let suu = 0;
    let suy = 0;
    for (const [t, r] of points) {
      const e = Math.exp(-b * (t - t1));
      const u = 1 - e;
      suu += u * u;
      suy += u * (r - r1 * e);
    }
    const a = clamp(suu > 0 ? suy / suu : 0, 0, 1);
    let sse = 0;
    for (const [t, r] of points) sse += (r - (a + (r1 - a) * Math.exp(-b * (t - t1)))) ** 2;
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
  // Two standard errors of the gap, counting each person once: a smaller gap is within what chance gives.
  const users = (group) => sum(group.map((c) => (c.shares[at] != null && Number.isFinite(c.shares[at]) ? c.size : 0)));
  const nNew = users(newest);
  const nOld = users(oldest);
  const p = (a * nNew + b * nOld) / (nNew + nOld);
  const noise = 2 * Math.sqrt(p * (1 - p) * (1 / nNew + 1 / nOld));
  return { at, k, newest: a, oldest: b, diff: a - b, noise, newestLabels: newest.map((c) => c.label), oldestLabels: oldest.map((c) => c.label) };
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
  const smile = smileOf(judged, RISE, m.hasSize || m.mode === "count" ? curve.map((p) => p.users) : []);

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
    floor = Math.min(fit.a, judged[J]); // a curve that is still falling cannot settle above where it is now
    floorHow = "fit";
  }
  const shape = smile ? "smiling" : !Number.isFinite(floor) ? "unclear" : floor >= FLOOR_MIN ? "flattening" : "declining";

  let bench = null;
  const entry = m.benchmark ? benchmarks[m.benchmark] : null;
  if (entry) {
    const { unit, at } = benchPeriod(entry);
    const matches = !unit || unit === m.unit;
    const value = at != null ? (at <= J ? curve[at].value : NaN) : floor;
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
/** pp() after rounding to a tenth of a point, so a gap of -0.02 points prints "+0.0 pts", not "-0.0 pts". */
const pp1 = (x) => pp((Math.round(x * 1000) / 1000) || 0, 1);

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
      text: `The curve smiles: it falls to ${pct(s.low, 0)} at ${u} ${s.lowAt}, then climbs back to ${pct(s.high, 0)} by ${u} ${s.at}. Some people come back, or teams grow into the product. Find out who returns and what brings them back before you design for it: interview a few people who came back and a few who never did.`,
    };
  }
  if (r.shape === "flattening" && r.floorHow === "flat")
    return {
      tone: "ok",
      text: `Retention flattens from ${u} ${r.flat} and settles at about ${pct(r.floor, 0)}. After ${u} ${r.flat} the share still active barely falls: that floor is the base your growth builds on. The work is before ${u} ${r.flat}. Find out why people leave in the first ${us}: interview some who left and some who stayed, then run the interview synthesis workflow on the transcripts.`,
    };
  if (r.shape === "flattening" && r.lastDrop < STEP - 1e-9)
    return {
      tone: "warn",
      text: `The curve may be flattening: its last ${u} ${r.lastDrop < 0 ? `rose ${fmt(-r.lastDrop * 100, 1)} points` : `lost only ${fmt(r.lastDrop * 100, 1)} points`}, but one ${u} is too few to call it. If it keeps the shape it has so far, it settles near ${pct(r.floor, 0)}. Check again in a ${u} or two, and meanwhile find out why people leave early: interview some who left and some who stayed.`,
    };
  if (r.shape === "flattening")
    return {
      tone: "warn",
      text: `The curve has not flattened yet: it lost ${fmt(r.lastDrop * 100, 1)} points in its last ${u}. If it keeps the shape it has so far, it settles near ${pct(r.floor, 0)}. Give it a few more ${us} before you call the floor, and meanwhile find out why people leave early: interview some who left and some who stayed.`,
    };
  if (r.shape === "declining" && r.floorHow === "flat")
    return {
      tone: "bad",
      text: `The curve flattens from ${u} ${r.flat}, but only at about ${pct(r.floor, 1)}: almost everyone who signs up leaves, so more sign-ups would leak away too. Fix retention before you spend on growth: interview the few who stayed and some who left early, and look for what the stayers found.`,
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
  if (!t || Math.abs(t.diff) < TREND - 1e-9 || (sized(r) && Math.abs(t.diff) < t.noise)) return "";
  const who = t.k === 1 ? "The newest cohort keeps" : "The newest cohorts keep";
  return t.diff > 0
    ? ` ${who} ${fmt(t.diff * 100, 1)} points more at ${u} ${t.at} than the oldest, so something changed for them. Find out what (a feature, a channel, a season) before you credit it.`
    : ` ${who} ${fmt(Math.abs(t.diff) * 100, 1)} points less at ${u} ${t.at} than the oldest. Check where the newest people came from: a new channel or a promotion often brings people who leave sooner.`;
}

/** A band's category name, "Consumer SaaS", for prose; the label keeps ", good to great" for the chart. */
const benchName = (b) => (CATEGORIES.find(([id]) => id === b.id) || [null, b.label])[1];

function benchLine(r) {
  const b = r.bench;
  if (!b || !b.matches || !b.where) return "";
  const [, u] = unitWords(r);
  const what = b.at != null ? `${u} ${b.at} retention` : "floor";
  const where =
    b.where === "below"
      ? `below the ${pct(b.low, 0)} they call good`
      : b.where === "above"
        ? `above the ${pct(b.high, 0)} they call great`
        : `between the ${pct(b.low, 0)} they call good and the ${pct(b.high, 0)} they call great`;
  return ` Against ${esc(benchName(b))} (${esc(b.source)}), your ${what} of ${pct(b.value, 0)} is ${where}.`;
}

/** A good shape that ends below the band's good line is not a green read. */
const readTone = (r, rd) => (rd.tone === "ok" && r.bench?.matches && r.bench.where === "below" ? "warn" : rd.tone);

/** Tables with no size column count each cohort once, so the average is not weighted by size. */
const sized = (r) => r.hasSize || r.mode === "count";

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
    {
      k: `${U} 1 retention`,
      v: pct(r.p1, 1),
      sub: Number.isFinite(r.p1) ? `${fmt(r.curve[1].cohorts)} ${plural(r.curve[1].cohorts, "cohort", "cohorts")}, ${sized(r) ? "weighted by size" : "counted equally: the table gives no sizes"}` : "no period 1 yet",
    },
    floorStat,
    r.flat != null
      ? { k: "Flattens at", v: `${U} ${r.flat}`, sub: "no later drop of 1.5 pts or more" }
      : {
          k: "Flattens at",
          v: "Not yet",
          sub: !Number.isFinite(r.lastDrop) ? "" : r.lastDrop < 0 ? `last ${u} rose ${fmt(-r.lastDrop * 100, 1)} pts, too soon to call` : r.lastDrop < STEP - 1e-9 ? `last ${u} lost ${fmt(r.lastDrop * 100, 1)} pts, too soon to call` : `still losing ${fmt(r.lastDrop * 100, 1)} pts a ${u}`,
          tone: "warn",
        },
    t
      ? { k: "Newest vs oldest", v: pp1(t.diff), sub: t.k === 1 ? `at ${u} ${t.at}, the newest cohort against the oldest` : `at ${u} ${t.at}, newest ${t.k} cohorts against the oldest ${t.k}`, tone: t.diff >= TREND - 1e-9 ? "ok" : t.diff <= -TREND + 1e-9 ? "bad" : "" }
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
    title: `Retention by ${u} since sign-up: every cohort, and the ${sized(r) ? "size-weighted " : ""}average`,
  });

  const rd = readLine(r);
  const watch = [
    `Flattens here means: from that ${u} on, the average never falls 1.5 points or more from one ${u} to the next, judged over at least two more ${us}.`,
    r.thinTail === 1 ? `The last ${u} of the average rests on a single cohort, so it is drawn dashed and not used to judge the shape.` : "",
    r.thinTail > 1 ? `The last ${fmt(r.thinTail)} ${us} of the average rest on a single cohort, so they are drawn dashed and not used to judge the shape.` : "",
    `Late ${us} average only the oldest cohorts, so the average curve mixes old behaviour with new. Read the newest-against-oldest number before you trust the average.`,
    `Count someone as active when they get the product's value (a plan edited, an order placed), not when they log in. A login curve flattens higher than a value curve.`,
    r.shape === "smiling" ? "A smile can also come from win-back emails, a season or a price change. Check what the returning people do before you celebrate." : "",
    r.bench && !r.bench.matches
      ? `The ${esc(benchName(r.bench))} benchmark is measured in ${r.bench.unit}s and this table is in ${us}, so it is not drawn. It needs a ${r.bench.unit === "week" ? "weekly" : "monthly"} cohort table.`
      : "",
    r.bench?.matches && r.bench.at != null && !Number.isFinite(r.bench.value)
      ? r.bench.at < r.curve.length
        ? `The ${esc(benchName(r.bench))} benchmark is for ${u} ${r.bench.at}, which only one cohort has reached here, so it is not compared.`
        : `The ${esc(benchName(r.bench))} benchmark is for ${u} ${r.bench.at}, and this table stops before it.`
      : "",
    r.bench?.matches
      ? r.bench.base
        ? `The ${esc(benchName(r.bench))} band counts ${esc(r.bench.base)}, so compare it only with a table that starts from the same people.`
        : `The source does not say whom the ${esc(benchName(r.bench))} band counts, so compare with care.`
      : "",
    r.cohorts.length === 1 ? "This table has one cohort, so the whole curve rests on it. Add more cohorts before you trust the shape." : "",
    r.unitFromHeaders ? `The column names say ${r.unit}s, so the periods are read as ${r.unit}s.` : "",
    `Read as ${r.mode === "count" ? "counts of active people, divided by each cohort's size" : "shares of each cohort"}${r.reordered ? `, with the cohorts put ${r.reordered === "sorted" ? "in date order" : "oldest first"}` : ""}.`,
  ].filter(Boolean);

  return `
    ${stats}
    <figure class="pfig">${chart}<figcaption>Each thin line is one cohort. The bold line is the average of the cohorts that reached each ${u}, ${sized(r) ? "weighted by size" : "each cohort counted equally"}${r.thinTail > 0 ? "; it turns dashed where only one cohort is left" : ""}.${
      Number.isFinite(r.floor) && r.floor >= FLOOR_MIN ? (r.floorHow === "low" ? ` The shaded band is the low point, ${pct(r.floor, 0)} at ${u} ${r.smile.lowAt}.` : ` The shaded band is the floor, about ${pct(r.floor, 0)}.`) : ""
    }</figcaption></figure>
    ${heat(r)}
    ${verdict(rd.text + trendLine(r) + benchLine(r), readTone(r, rd), "The read")}
    ${notes(watch)}`;
}

export function summary(r) {
  const [U, u, us, ly] = unitWords(r);
  const t = r.trend;
  const lines = [
    `Retention curve: ${fmt(r.cohorts.length)} ${ly} cohorts${sized(r) ? `, ${fmt(r.users)} people in all` : ""} (read as ${r.mode === "count" ? "counts" : "shares"}).`,
    `Average curve, share still active (${sized(r) ? "size-weighted" : "each cohort counted equally"}): ${r.curve.map((p, k) => `${U[0]}${k} ${Number.isFinite(p.value) ? pct(p.value, 1) : "n/a"}${k > r.J ? " (one cohort)" : ""}`).join(", ")}.`,
    `Shape: ${r.shape}. ${r.flat != null ? `Flattens at ${u} ${r.flat} (no later drop of 1.5 pts or more).` : `Has not flattened yet (last ${u} ${r.lastDrop < 0 ? `rose ${fmt(-r.lastDrop * 100, 1)}` : `lost ${fmt(r.lastDrop * 100, 1)}`} pts).`} ${
      r.floorHow === "low" ? `Lowest point ${pct(r.floor, 1)} at ${u} ${r.smile.lowAt}, then up to ${pct(r.smile.high, 1)} by ${u} ${r.smile.at}.` : r.floorHow === "flat" ? `Floor ${pct(r.floor, 1)} (mean of the last three ${us}).` : r.floorHow === "fit" ? `Fitted floor ${pct(r.floor, 1)}.` : "Too few periods for a floor."
    }`,
    t ? `${t.k === 1 ? "Newest cohort against the oldest" : `Newest ${t.k} cohorts against the oldest ${t.k}`}, at ${u} ${t.at}: ${pct(t.newest, 1)} against ${pct(t.oldest, 1)} (${pp1(t.diff)}). Newest: ${t.newestLabels.join(", ")}. Oldest: ${t.oldestLabels.join(", ")}.` : "Cohort trend: not enough cohorts past period 0.",
  ];
  if (r.bench?.matches && r.bench.where)
    lines.push(
      `Benchmark (${r.bench.label}, ${r.bench.source}${r.bench.base ? `, counting ${r.bench.base}` : ""}): ${pct(r.bench.low, 0)} good, ${pct(r.bench.high, 0)} great. ${r.bench.at != null ? `${U} ${r.bench.at}` : "The floor"} is ${pct(r.bench.value, 1)}, ${r.bench.where} the band.`
    );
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

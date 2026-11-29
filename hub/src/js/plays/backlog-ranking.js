// hub/src/js/plays/backlog-ranking.js
//
// Play: rank the backlog with honest confidence. Each item gets a RICE score,
// reach x impact x confidence / effort (Sean McBride's formula from Intercom,
// 2018), with two changes that make the confidence honest:
//
//   1. Confidence comes from an evidence ladder, not a feeling. The ladder is
//      our own, inspired by Itamar Gilad's Confidence Meter, and its
//      percentages are not his: opinion 10%, one customer request 20%, several
//      interviews 40%, usage data 60%, a test or prototype result 80%,
//      launched and measured elsewhere 90%. No rung claims certainty. A cell
//      that holds only a percentage sets the confidence by hand; a cell with a
//      rung word takes the rung.
//   2. The order is stress-tested. 2,000 seeded runs redraw reach, effort and
//      impact: reach times a log-normal factor (sigma 0.35), effort times
//      another (sigma 0.45: we assume effort is harder to estimate than
//      reach), and the impact one step up or down the scale with probability
//      (1 - confidence) x 0.5. At either end of the scale the only step is
//      inward, so an unproven massive guess can only slip and an unproven
//      minimal one can only rise. Confidence stays as written. Each run ranks
//      the items; the tool reports each item's median rank, its chance of a
//      top 3 place, and how often the top 3 is the same set as on paper. The
//      seed is fixed, so the same backlog always gives the same answer.
//
// Effort usually runs over (the planning fallacy), but a bias shared by every
// estimate (all efforts run long by the same factor) changes no ranks, so the
// factors are centred on 1 and only their spread is modelled.

import { mountWorkbench, pageData, statRow, verdict, notes, table, barRows, parseTable, num, fmt, pct, esc, rng, copyText } from "./_lib.js";

export const RUNS = 2000;
export const SEED = 20260;
export const SIGMA_REACH = 0.35;
export const SIGMA_EFFORT = 0.45;

/** Intercom's impact scale, as words and values. */
export const IMPACT = [
  { v: 3, word: "massive" },
  { v: 2, word: "high" },
  { v: 1, word: "medium" },
  { v: 0.5, word: "low" },
  { v: 0.25, word: "minimal" },
];
const STEPS = [0.25, 0.5, 1, 2, 3];
const impactWord = (v) => IMPACT.find((x) => x.v === v)?.word || fmt(v, 2);

/**
 * The evidence ladder, weakest first. `stems` are the words a cell can use for
 * each rung; `short` is how a sentence names it.
 */
export const LADDER = [
  { id: "opinion", label: "Opinion", conf: 0.1, short: "opinion", what: "Someone believes it, you included.", stems: ["opinion", "gut", "hunch", "belie", "guess", "assum"] },
  { id: "request", label: "One customer request", conf: 0.2, short: "a customer request", what: "A customer asked for it.", stems: ["request", "ask", "anecdot", "ticket"] },
  { id: "interviews", label: "Several interviews", conf: 0.4, short: "interviews", what: "Several of the people it is for described the problem.", stems: ["interview", "research"] },
  { id: "data", label: "Usage data", conf: 0.6, short: "usage data", what: "Your own data shows the behaviour it depends on.", stems: ["data", "usage", "analytic", "metric", "funnel"] },
  { id: "test", label: "A test or prototype result", conf: 0.8, short: "a test", what: "A test, prototype or fake door with real users moved the number.", stems: ["test", "prototype", "experiment", "pilot", "mvp", "fake"] },
  { id: "launched", label: "Launched and measured elsewhere", conf: 0.9, short: "a launch elsewhere", what: "It shipped somewhere comparable and the result was measured.", stems: ["launch", "shipped"] },
];

/**
 * An evidence cell to a confidence. A rung's name or a word for it ("several
 * interviews", "usage data"), or a cell that holds only a percentage ("35%",
 * "0.35" or "35"), which sets the confidence by hand. When a cell names two
 * rungs, the lower one counts. Null if it cannot be read.
 */
export function evidenceOf(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
  // A decimal comma ("0,5" from a spreadsheet set to another locale) is refused, not read as 5%.
  if (/^\d+,\d{1,2}%?$/.test(s)) return null;
  if (/^[\d.,\s]+%?$/.test(s)) {
    let x = num(s);
    if (!s.includes("%") && x > 1) x /= 100;
    x = Math.round(x * 1e6) / 1e6;
    if (!(x > 0 && x <= 1)) return null;
    return { conf: x, rung: LADDER.find((r) => Math.abs(r.conf - x) < 1e-9) || null, custom: true };
  }
  const words = s.split(/[^a-z]+/).filter(Boolean);
  const rung = LADDER.find((r) => r.id === s || r.label.toLowerCase() === s || words.some((w) => r.stems.some((st) => w.startsWith(st))));
  return rung ? { conf: rung.conf, rung, custom: false } : null;
}

/** An impact cell to Intercom's scale: 3, 2, 1, 0.5, 0.25, or massive, high, medium, low, minimal. NaN otherwise. */
export function impactOf(raw) {
  const s = String(raw ?? "").trim().toLowerCase().replace(/x$/, "").trim();
  const w = IMPACT.find((i) => s === i.word || s.startsWith(`${i.word} `));
  if (w) return w.v;
  const x = num(s);
  const hit = STEPS.find((v) => Math.abs(v - x) < 1e-9);
  return hit ?? NaN;
}

/** A reach cell to a number: "4,500", "4.5k", "1.2m" or "4500 people". */
function amount(raw) {
  const x = num(raw);
  if (Number.isFinite(x)) return x;
  const m = /^\s*\$?\s*([\d.,]+)\s*(?:([km])(?![a-z]))?/i.exec(String(raw ?? ""));
  if (!m) return NaN;
  const k = m[2] ? (m[2].toLowerCase() === "k" ? 1e3 : 1e6) : 1;
  return num(m[1]) * k;
}

/** Effort in person-weeks: "3", "2.5", "3 weeks", "3w" or "2 person-weeks". Months, days, ranges and fractions are refused, not guessed. */
function weeksOf(raw) {
  const m = /^(\d*\.?\d+)\s*(?:w|wk|wks|weeks?|person[- ]?weeks?|pw)?$/i.exec(String(raw ?? "").trim());
  return m ? Number(m[1]) : NaN;
}

function columnOf(h) {
  const k = String(h || "").toLowerCase().replace(/[^a-z]/g, "");
  if (["item", "name", "title", "feature", "idea", "initiative"].includes(k)) return "item";
  if (k.startsWith("reach")) return "reach";
  if (k.startsWith("impact")) return "impact";
  if (k.startsWith("evidence") || k.startsWith("confidence")) return "evidence";
  if (k.startsWith("effort")) return "effort";
  return null;
}

const NEED = ["item", "reach", "impact", "evidence", "effort"];
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
const orList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0]);

/** The backlog as pasted, to items. Throws a sentence naming the row and the cell on bad input. */
export function parse(text) {
  const { headers, rows } = parseTable(text);
  if (!headers.length) throw new Error("Paste the backlog first: one row per item, with the columns item, reach, impact, evidence and effort.");
  const at = {};
  headers.forEach((h, i) => {
    const c = columnOf(h);
    if (c && at[c] == null) at[c] = i;
  });
  const missing = NEED.filter((k) => at[k] == null);
  if (missing.length) throw new Error(`The first row has to name the columns item, reach, impact, evidence and effort. Missing: ${list(missing)}.`);
  if (!rows.length) throw new Error("There are column names but no items yet. Add one row per item.");
  if (/month|day|sprint|hour/i.test(headers[at.effort])) throw new Error("The effort column has to be in person-weeks. Convert it first: 2 person-months is about 8.7 person-weeks.");
  const seen = new Set();
  const items = rows.map((r, i) => {
    const name = String(r[at.item] ?? "").trim() || `Item ${i + 1}`;
    const where = `Row ${i + 2} (${name})`;
    if (r.slice(headers.length).some((c) => c !== "")) throw new Error(`${where} has more cells than the first row has column names. Put quotes round a number with a comma ("8,000") or write it as 8000.`);
    if (seen.has(name.toLowerCase())) throw new Error(`${where}: another row already uses this name. Give each item its own name.`);
    seen.add(name.toLowerCase());
    const rawReach = String(r[at.reach] ?? "");
    if (rawReach.includes("%")) throw new Error(`${where}: reach has to be a count of people a quarter, not a share. 12% of 40,000 users is 4,800.`);
    if (/\b(thousand|million|billion)\b/i.test(rawReach)) throw new Error(`${where}: write reach as a number, such as 1.2m or 1,200,000.`);
    const reach = amount(rawReach);
    if (!(reach > 0)) throw new Error(`${where}: reach has to be a number of people a quarter, above zero.`);
    const impact = impactOf(r[at.impact]);
    if (!Number.isFinite(impact)) throw new Error(`${where}: impact has to be 3, 2, 1, 0.5 or 0.25, or a word: massive, high, medium, low or minimal.`);
    if (/\b(no|not|non|without|never|pre|yet)\b/i.test(String(r[at.evidence] ?? ""))) throw new Error(`${where}: write the evidence you have, not what is missing. With nothing yet, write opinion.`);
    const ev = evidenceOf(r[at.evidence]);
    if (!ev) throw new Error(`${where}: evidence has to be a rung of the ladder (opinion, request, interviews, data, test or launched) or a percentage.`);
    const effort = weeksOf(r[at.effort]);
    if (!(effort > 0)) throw new Error(`${where}: effort has to be a number of person-weeks above zero, such as 3, 2.5 or 3 weeks. Convert months first: 2 months is about 8.7 person-weeks.`);
    if (reach > 1e10 || effort > 1e4) throw new Error(`${where}: reach or effort is out of range. Reach is people a quarter and effort is person-weeks.`);
    return { name, reach, impact, conf: ev.conf, rung: ev.rung, custom: ev.custom, effort, row: i + 2 };
  });
  if (items.length < 2) throw new Error("A ranking needs at least two items. Add the other work competing for the same team and goal.");
  return { items };
}

/* ------------------------------------------------------------- maths */

/** Intercom's RICE: reach x impact x confidence / effort. */
export const rice = (it) => (it.reach * it.impact * it.conf) / it.effort;

/** How many places count as "the top": 3, or fewer for a list of two or three. */
export const topK = (n) => (n >= 4 ? 3 : Math.max(1, n - 1));

/** The chance an item's impact moves one step in a run. */
export const moveChance = (conf) => (1 - conf) * 0.5;

/**
 * One run's impact: with probability (1 - conf) x 0.5 it moves one step, up
 * or down with equal chance; at either end of the scale the only step is
 * inward. u and v are uniform draws.
 */
export function stepImpact(impact, conf, u, v) {
  if (!(u < moveChance(conf))) return impact;
  const i = STEPS.indexOf(impact);
  if (i < 0) return impact;
  if (i === 0) return STEPS[1];
  if (i === STEPS.length - 1) return STEPS[i - 1];
  return v < 0.5 ? STEPS[i + 1] : STEPS[i - 1];
}

/**
 * The runs. Every item draws four numbers in every run, in the same order, so
 * two backlogs that differ in one item see the same luck everywhere else.
 * Returns, per item, how often it landed at each rank, and per pair how often
 * one finished above the other.
 */
export function simulate(items, { runs = RUNS, seed = SEED, top = [] } = {}) {
  const n = items.length;
  const r = rng(seed);
  const hist = items.map(() => new Uint32Array(n));
  const beats = items.map(() => new Uint32Array(n));
  const inTop = new Set(top);
  const score = new Float64Array(n);
  const idx = items.map((_, i) => i);
  let same = 0;
  for (let run = 0; run < runs; run++) {
    for (let i = 0; i < n; i++) {
      const it = items[i];
      const u1 = r();
      const u2 = r();
      const u3 = r();
      const u4 = r();
      const rad = Math.sqrt(-2 * Math.log(1 - u1));
      const zReach = rad * Math.cos(2 * Math.PI * u2);
      const zEffort = rad * Math.sin(2 * Math.PI * u2);
      const impact = stepImpact(it.impact, it.conf, u3, u4);
      score[i] = (it.reach * Math.exp(SIGMA_REACH * zReach) * impact * it.conf) / (it.effort * Math.exp(SIGMA_EFFORT * zEffort));
    }
    idx.sort((a, b) => score[b] - score[a] || a - b);
    let kept = 0;
    for (let k = 0; k < n; k++) {
      hist[idx[k]][k]++;
      if (k < inTop.size && inTop.has(idx[k])) kept++;
      for (let j = k + 1; j < n; j++) beats[idx[k]][idx[j]]++;
    }
    if (inTop.size && kept === inTop.size) same++;
  }
  return { hist, beats, same, runs };
}

/** The median of the ranks an item took, from its histogram (ranks start at 1). */
export function medianRank(h, runs) {
  const lo = Math.floor((runs - 1) / 2);
  const hi = Math.floor(runs / 2);
  let cum = 0;
  let a = NaN;
  let b = NaN;
  for (let k = 0; k < h.length; k++) {
    cum += h[k];
    if (Number.isNaN(a) && lo < cum) a = k + 1;
    if (Number.isNaN(b) && hi < cum) b = k + 1;
  }
  return (a + b) / 2;
}

/** Evidence strong enough to start a build on: usage data or better. */
export const STRONG = 0.6;
const strong = (it) => it.conf >= STRONG - 1e-9;

/** A contested pair counts as settled when the two swap in fewer runs than this. */
export const SETTLED = 0.2;
/** Two strong items that swap in this share of runs or more are a close call. */
export const RIVAL = 0.45;
/** A rung that misses SETTLED by less than this is worth naming beside the one that settles the pair. */
const NEAR = 0.03;

/** True when a, scoring ra, sits above b, scoring rb, on paper: ties keep the input order. */
const above = (a, ra, b, rb) => ra > rb || (ra === rb && a.i < b.i);

/**
 * The least evidence that would settle a contested pair: walk the weaker item
 * (both, when their evidence is level) up the ladder one rung at a time, rerun
 * the same seeded runs with only that confidence changed, and stop at the
 * first rung where the two swap in fewer than 1 run in 5. A launch elsewhere
 * is not evidence a team can buy for an item it has not built, so the walk
 * stops below it. This is the branch where the new evidence backs the
 * estimate; evidence against it would settle the pair the other way. Returns
 * the lowest rung found, with the rung below it when that one only just
 * missed, or the highest rung tried with settled: false when no rung settles
 * it, or null when there is no rung to try.
 */
export function settle(items, order, pair, { runs = RUNS, seed = SEED } = {}) {
  const { y, z } = pair;
  const cands = y.conf < z.conf ? [y] : z.conf < y.conf ? [z] : [z, y];
  const rungs = LADDER.filter((r) => r.id !== "launched");
  let best = null;
  for (const it of cands) {
    let prev = null;
    for (const to of rungs.filter((r) => r.conf > it.conf + 1e-9)) {
      const changed = items.map((o) => (o === it ? { ...o, conf: to.conf } : o));
      const newRice = rice({ ...it, conf: to.conf });
      const ry = it === y ? newRice : y.rice;
      const rz = it === z ? newRice : z.rice;
      const upper = above(y, ry, z, rz) ? y : z;
      const lower = upper === y ? z : y;
      const sim = simulate(changed, { runs, seed });
      const swap = sim.beats[lower.i][upper.i] / runs;
      const newRank = 1 + order.filter((o) => o !== it && above(o, o.rice, it, newRice)).length;
      const found = { item: it, other: it === y ? z : y, to, newRice, newRank, swap, settled: swap < SETTLED, tried: cands };
      if (found.settled) {
        if (prev && prev.swap < SETTLED + NEAR) found.near = { to: prev.to, swap: prev.swap };
        if (!best || !best.settled || to.conf < best.to.conf) best = found;
        break;
      }
      prev = found;
      // Unsettled: keep the highest rung tried for the first item, to say that even it is not enough.
      if (!best || (!best.settled && best.item === it)) best = found;
    }
  }
  return best;
}

/**
 * model: parse() output. opts: { runs, seed } for tests; the page uses the defaults.
 */
export function compute(m, opts = {}) {
  const runs = opts.runs ?? RUNS;
  const seed = opts.seed ?? SEED;
  const items = m.items.map((it, i) => ({ ...it, i, rice: rice(it), move: moveChance(it.conf) }));
  const n = items.length;
  const order = [...items].sort((a, b) => b.rice - a.rice || a.i - b.i);
  order.forEach((it, k) => (it.rank = k + 1));
  const K = topK(n);
  const sim = simulate(items, { runs, seed, top: order.slice(0, K).map((it) => it.i) });
  for (const it of items) {
    const h = sim.hist[it.i];
    let inTop = 0;
    for (let k = 0; k < K; k++) inTop += h[k];
    it.p1 = h[0] / runs;
    it.pk = inTop / runs;
    it.median = medianRank(h, runs);
  }
  // The share of runs in which z, below y on paper, finishes above it.
  const swapOf = (y, z) => sim.beats[z.i][y.i] / runs;

  // The pairs that decide the top: each place down to the first one outside it.
  const pairs = [];
  for (let k = 0; k < Math.min(K, n - 1); k++) pairs.push({ y: order[k], z: order[k + 1], swap: swapOf(order[k], order[k + 1]) });
  const contested = pairs.reduce((a, b) => (b.swap > a.swap + 1e-12 ? b : a), pairs[0]);

  // Where to start: the top item, unless it rests on less than usage data.
  const lead = order[0];
  const start = strong(lead) ? lead : order.slice(0, K).find(strong) || lead;
  // Other strong items in the top that swap with the start item in 45% of runs or more: then the start is a close call.
  const rivals = strong(start)
    ? order
        .slice(0, K)
        .filter((it) => it.rank > start.rank && strong(it) && swapOf(start, it) >= RIVAL)
        .sort((a, b) => swapOf(start, b) - swapOf(start, a) || a.rank - b.rank)
    : [];
  const rivalSwaps = rivals.map((it) => swapOf(start, it));
  const rival = rivals[0] || null;
  const rivalSwap = rivalSwaps[0] ?? 0;

  const upgrade = contested ? settle(items, order, contested, { runs, seed }) : null;
  return { items: order, n, K, runs, seed, same: sim.same / runs, pairs, contested, lead, start, rivals, rivalSwaps, rival, rivalSwap, upgrade };
}

/* ------------------------------------------------------------- words */

const ordinal = (k) => {
  const s = k % 100 >= 11 && k % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[k % 10] || "th";
  return `${fmt(k)}${s}`;
};
const topWords = (K) => (K === 1 ? "first" : `in the top ${K}`);
/** "a place in the top 3", or "first place" for a list of two. */
const placeWords = (K) => (K === 1 ? "first place" : `a place in the top ${K}`);
const evidenceWords = (it) => (it.rung && !it.custom ? it.rung.short : `${confFmt(it.conf)} confidence`);
/** What the confidence column says beside the percentage. */
const sourceWords = (it) => (it.rung && !it.custom ? it.rung.short : "set by hand");
const confFmt = (c) => pct(c, c > 0 && c < 0.01 ? 1 : 0);
const riceFmt = (x) => (x < 0.1 ? "under 0.1" : fmt(x, x < 10 ? 1 : 0));
const rankFmt = (x) => fmt(x, Number.isInteger(x) ? 0 : 1);
/** A share of runs: "under 1%" and "over 99%" rather than a rounded 0% or 100%. */
export const share = (x) => (x > 0 && x < 0.005 ? "under 1%" : x < 1 && x >= 0.995 ? "over 99%" : pct(x, 0));
/** How an item's impact can step: a massive guess can only slip, a minimal one only rise. */
const stepVerb = (it) => (it.impact === 3 ? "slips" : it.impact === 0.25 ? "rises" : "moves");

/** Why two items swap: the weaker evidence, an impact at the end of the scale, the closeness of the scores, or all three. */
function because(c, named) {
  const { y, z } = c;
  const gap = y.rice / z.rice - 1;
  const weak = y.conf < z.conf ? y : z.conf < y.conf ? z : null;
  const parts = [];
  if (weak) {
    parts.push(
      weak === named
        ? `the impact of ${weak.name} ${stepVerb(weak)} a step in ${share(weak.move)} of runs`
        : `${weak.name} rests on ${evidenceWords(weak)}, so its impact ${stepVerb(weak)} a step in ${share(weak.move)} of runs`
    );
  } else if (!strong(y)) {
    parts.push(`both rest on ${evidenceWords(y)}, so each impact moves a step in ${share(y.move)} of runs`);
  }
  // An impact at either end of the scale can only step inward: say so where the clause above has not.
  const ends = [y, z].filter((it) => it !== weak && it.move > 0 && (it.impact === 3 || it.impact === 0.25));
  if (ends.length) parts.push(ends.map((it) => `${it.name}'s ${impactWord(it.impact)} impact can only ${it.impact === 3 ? "slip" : "rise"}`).join(" and "));
  if (gap < 0.005) parts.push("the two scores are level");
  else if (gap < 0.5) parts.push(`the two scores are only ${pct(gap, 0)} apart`);
  else parts.push(`reach and effort estimates this rough overlap even when one score is ${fmt(y.rice / z.rice, 1)} times the other`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}` : parts[0];
}

/** The read, as plain sentences: where to start, what is contested, and the evidence that would settle it. */
export function readOut(r) {
  const s = [];
  const { lead, start, K } = r;
  const rivals = r.rivals || [];
  const top = r.items.slice(0, K);
  const allWeak = !top.some(strong);
  // With more than one close rival, give the range of their swap shares.
  const swaps = r.rivalSwaps || [];
  const lo = share(Math.min(...swaps));
  const hi = share(Math.max(...swaps));
  const swapWords = rivals.length < 2 ? share(r.rivalSwap) : lo === hi ? `about ${hi}` : `${lo} to ${hi}`;
  const rivalWords = () => (rivals.length > 1 ? `${list(rivals.map((it) => it.name))} each swap places with it in ${swapWords} of runs` : `${r.rival.name} swaps places with it in ${swapWords} of runs`);
  if (strong(lead) && rivals.length) {
    s.push(`${lead.name} scores highest, but ${rivalWords()}, and ${lead.name} is first in only ${share(lead.p1)}: the scores are simply close. Start with whichever is cheaper to undo, or decide on strategy.`);
  } else if (strong(lead)) {
    s.push(`Start with ${lead.name}: it is first in ${share(lead.p1)} of runs${K > 1 ? ` and ${topWords(K)} in ${share(lead.pk)}` : ""}.`);
  } else if (!allWeak) {
    const first = `${lead.name} scores highest, but on ${evidenceWords(lead)} alone, and it is first in ${lead.p1 < 0.6 ? "only " : ""}${share(lead.p1)} of runs: get evidence before anyone builds or ships it.`;
    const then = rivals.length
      ? `Start the build with ${orList([start, ...rivals].map((it) => it.name))}: ${rivals.length > 1 ? `the others each swap places with ${start.name} in ${swapWords} of runs` : `they swap places in ${swapWords} of runs`}, so the scores are simply close. Pick the one that is cheaper to undo.`
      : `Start the build with ${start.name}, which is ${topWords(K)} in ${share(start.pk)} of runs.`;
    s.push(`${first} ${then}`);
  } else if (K === 1) {
    s.push(`${lead.name} scores highest, on ${evidenceWords(lead)} alone, and it is first in ${share(lead.p1)} of runs, so the order is a guess: get evidence before anyone builds it.`);
  } else {
    const best = top.reduce((a, b) => (b.conf > a.conf ? b : a));
    s.push(`${lead.name} scores highest, on ${evidenceWords(lead)} alone, and it is first in ${share(lead.p1)} of runs. Every item ${topWords(K)} rests on ${evidenceWords(best)} at best, so the order is a guess: get evidence on them before anyone builds one.`);
  }
  const c = r.contested;
  const u = r.upgrade;
  if (c && c.swap >= SETTLED) {
    const named = strong(lead) ? null : lead;
    const head = c.swap > 0.6 ? `${c.z.name} finishes above ${c.y.name} in ${share(c.swap)} of runs, though it is lower on paper` : `${c.y.name} and ${c.z.name} swap places in ${share(c.swap)} of runs`;
    if (rivals.length && [c.y, c.z].every((it) => it === start || rivals.includes(it))) {
      // The first sentence already called this pair a close call: give the reason only.
      s.push(`${c.y.name} and ${c.z.name} swap because ${because(c, named)}.`);
    } else if (strong(c.y) && strong(c.z)) {
      s.push(`${head}, because ${because(c, named)}. Both already rest on usage data or better, so the scores are simply close: decide on strategy, or on which is cheaper to undo.`);
    } else if (u && u.settled) {
      s.push(`${head}, because ${because(c, named)}; the least evidence that would settle it is ${u.to.short} on ${u.item.name}, up from ${evidenceWords(u.item)}.`);
      const move = u.newRank < u.item.rank ? `, move up to ${ordinal(u.newRank)},` : "";
      const near = u.near ? ` One rung lower, ${u.near.to.short} would leave a ${share(u.near.swap)} swap, just over the 1 in 5 bar.` : "";
      s.push(`If ${u.to.short} ${u.to.id === "interviews" ? "back" : "backs"} the current estimates, ${u.item.name} would score ${riceFmt(u.newRice)}${move} and the two would swap in only ${share(u.swap)} of runs. If not, score it again with what you learned.${near}`);
    } else {
      const at = u ? ` Even if ${u.to.short} confirmed the estimates for ${u.item.name}, the two would swap in ${share(u.swap)} of runs.` : "";
      const on = u && u.tried.length === 1 ? u.item.name : "either";
      s.push(`${head}, because ${because(c, named)}.${at} More evidence on ${on} will not settle this pair on its own: split the items to sharpen the estimates, or decide on strategy.`);
    }
  } else if (c) {
    s.push(`The order near the top holds: no two neighbours in the top ${fmt(Math.min(r.n, K + 1))} swap places in 1 run in 5 or more.`);
  }
  return s;
}

/* -------------------------------------------------------------- page */

const HEAD = (K) => ["Rank", "Item", "RICE", "Confidence", "Median rank", K === 1 ? "First" : `In top ${K}`];

function ladderTable() {
  return table(
    ["Evidence you have", "Write", "Confidence"],
    LADDER.map((r) => [esc(r.label), `<code>${r.id}</code>`, pct(r.conf, 0)]),
    { cls: "br-ladder-t", align: ["", "", "r"] }
  );
}

const controls = () => `
  <details class="pf-more br-ladder" open>
    <summary>The evidence ladder</summary>
    <p>Confidence comes from the evidence, not a feeling. Write the word for the best evidence you have. A percentage overrides the ladder: use one only when you can say where it comes from. If a cell names two rungs, the lower one counts.</p>
    ${ladderTable()}
  </details>`;

const rung = (id) => LADDER.find((r) => r.id === id);

export function render(r) {
  const K = r.K;
  const tone = r.same >= 0.7 ? "ok" : r.same >= 0.4 ? "warn" : "bad";
  const stats = statRow([
    { k: "Items", v: fmt(r.n), sub: `Ranked ${fmt(r.runs)} times with reach, effort and impact redrawn` },
    { k: "The top item", v: `<span class="br-name">${esc(r.lead.name)}</span>`, sub: `First in ${share(r.lead.p1)} of runs, on ${esc(evidenceWords(r.lead))}` },
    { k: K === 1 ? "First place holds" : `Top ${K} holds`, v: share(r.same), sub: K === 1 ? "Runs with the same item first as on paper" : `Runs where the top ${K} is the same set as on paper`, tone },
  ]);

  const rows = r.items.map((it) => ({
    cls: it.rank <= K ? "is-top" : "",
    // The item cell repeats the confidence for phones, where the confidence and median columns are hidden.
    cells: [fmt(it.rank), `${esc(it.name)}<small class="br-conf-m">${confFmt(it.conf)} ${esc(sourceWords(it))}</small>`, riceFmt(it.rice), `${confFmt(it.conf)} <small>${esc(sourceWords(it))}</small>`, rankFmt(it.median), share(it.pk)],
  }));
  const ranked = `<div class="br-table">${table(HEAD(K), rows, { align: ["r", "", "r", "", "r", "r"] })}
    <div class="br-copy"><button type="button" class="pbtn ghost" data-br-copy><span>Copy as a table</span></button></div></div>`;

  const bars = `<figure class="pfig br-bars"><h4>${K === 1 ? "Chance of first place" : `Chance of a place ${topWords(K)}`}</h4>${barRows(
    r.items.map((it) => ({ label: esc(it.name), value: it.pk, tone: it.pk >= 0.8 ? "ok" : it.pk >= 0.2 ? "c" : "muted" })),
    { max: 1, fmtV: (v) => share(v) }
  )}<figcaption>Each bar is the share of ${fmt(r.runs)} runs in which the item lands ${topWords(K)}. Every run redraws reach, effort and impact: reach by a factor that falls between ${fmt(Math.exp(-SIGMA_REACH), 2)} and ${fmt(Math.exp(SIGMA_REACH), 2)} in two runs out of three, effort between ${fmt(Math.exp(-SIGMA_EFFORT), 2)} and ${fmt(Math.exp(SIGMA_EFFORT), 2)} (wider: we assume effort is harder to estimate than reach), and impact one step up or down the scale, in ${pct(moveChance(rung("opinion").conf), 0)} of runs for an item on opinion and ${pct(moveChance(rung("test").conf), 0)} for one on a test, and only inward at either end of the scale. Confidence stays as written.</figcaption></figure>`;

  const weakTop = r.items.slice(0, K).filter((it) => !strong(it));
  const big = r.items.filter((it) => it.effort >= 8);
  const watch = [
    ...weakTop.map(
      (it) =>
        `${esc(it.name)} is ${ordinal(it.rank)} on paper on ${esc(evidenceWords(it))} alone. Its impact ${stepVerb(it)} a step in ${share(it.move)} of runs, and it holds ${placeWords(K)} in ${it.pk < 0.6 ? "only " : ""}${share(it.pk)}. Treat it as a bet to test, not a plan.`
    ),
    big.length ? `${list(big.map((it) => esc(it.name)))} ${big.length > 1 ? "are" : "is"} ${big.length > 1 ? "each " : ""}8 person-weeks or more. Split big items and score the parts: one score for a big item hides several bets with different reach and impact.` : "",
    "RICE only compares items that serve the same goal. Rank the work for one goal at a time.",
    "Strategy filters first. Drop what does not serve this quarter's goal before you score anything, or the list ranks distractions.",
    "Re-score after each test. Evidence moves an item up the ladder, or knocks its impact down a step.",
  ].filter(Boolean);

  const vtone = !strong(r.lead) ? "warn" : (r.rivals || []).length || (r.contested?.swap ?? 0) >= 0.35 ? "c" : "ok";
  return `
    ${stats}
    ${ranked}
    ${bars}
    ${verdict(esc(readOut(r).join(" ")), vtone, "Where to start")}
    ${notes(watch)}`;
}

/** The ranked table as Markdown, for a doc or an agent. */
export function markdownTable(r) {
  const head = HEAD(r.K);
  const cell = (s) => String(s).replaceAll("|", "\\|");
  const lines = [`| ${head.join(" | ")} |`, "| ---: | --- | ---: | --- | ---: | ---: |"];
  for (const it of r.items) lines.push(`| ${it.rank} | ${cell(it.name)} | ${riceFmt(it.rice)} | ${confFmt(it.conf)} (${sourceWords(it)}) | ${rankFmt(it.median)} | ${share(it.pk)} |`);
  return lines.join("\n");
}

/** The ranked table as HTML, so it pastes into a doc as a real table. */
function htmlTable(r) {
  const head = HEAD(r.K);
  const td = (s, right) => `<td${right ? ' style="text-align:right"' : ""}>${s}</td>`;
  return `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${r.items
    .map((it) => `<tr>${td(it.rank, 1)}${td(esc(it.name))}${td(riceFmt(it.rice), 1)}${td(`${confFmt(it.conf)} (${esc(sourceWords(it))})`)}${td(rankFmt(it.median), 1)}${td(share(it.pk), 1)}</tr>`)
    .join("")}</tbody></table>`;
}

export function summary(r) {
  return [
    `Backlog ranking: RICE (reach x impact x confidence / effort), with confidence from the evidence ladder, and ${fmt(r.runs)} simulated runs with reach, effort and impact redrawn.`,
    "",
    markdownTable(r),
    "",
    r.K === 1 ? `The same item is first in ${share(r.same)} of runs.` : `The top ${r.K} is the same set as on paper in ${share(r.same)} of runs.`,
    readOut(r).join(" "),
    "Made with the backlog ranker play, AI Workflow Handbook.",
  ].join("\n");
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || ""));
}

async function copyRich(html, text) {
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      return true;
    }
  } catch {
    // Fall through to plain text.
  }
  return copyText(text);
}

export function mount(root) {
  const data = pageData(root);
  const wb = mountWorkbench(root, {
    data,
    inputLabel: "Backlog, as CSV",
    inputHelp:
      "One row per item: item, reach (people a quarter), impact (massive, high, medium, low, minimal, or 3, 2, 1, 0.5, 0.25), evidence (a word from the ladder, or a percentage) and effort (person-weeks).",
    template: { name: "backlog-ranking-template.csv", text: TEMPLATE },
    rows: 11,
    controls,
    ownBrief: "Paste the items competing for the same team and the same goal. Rough numbers are fine: the runs show which places in the order survive them being wrong.",
    parse,
    compute,
    render,
    summary,
  });
  root.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-br-copy]");
    if (!b || !wb.result) return;
    const ok = await copyRich(htmlTable(wb.result), markdownTable(wb.result));
    const label = b.querySelector("span");
    label.textContent = ok ? "Copied" : "Copy failed";
    setTimeout(() => (label.textContent = "Copy as a table"), 1400);
  });
  return wb;
}

/** The blank file a reader downloads; the same text as data/backlog-ranking-template.csv. */
export const TEMPLATE = `item,reach,impact,evidence,effort
Onboarding checklist,8000,medium,usage data,3
Bulk edit,2600,2,interviews,4
Slack alerts,5000,low,one customer request,1
New pricing page,12000,medium,opinion,2
Export to PDF,1500,0.5,35%,1`;

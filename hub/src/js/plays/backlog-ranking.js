// hub/src/js/plays/backlog-ranking.js
//
// Play: rank the backlog with honest confidence. Each item gets a RICE score,
// reach x impact x confidence / effort (Sean McBride's formula from Intercom,
// 2018), with two changes that make the confidence honest:
//
//   1. Confidence comes from an evidence ladder, not a feeling. The ladder is
//      our own simplification, inspired by Itamar Gilad's Confidence Meter:
//      opinion 10%, one customer request 20%, several interviews 40%, usage
//      data 60%, a test or prototype result 80%, launched and measured
//      elsewhere 100%. A percentage in the evidence column overrides it.
//   2. The order is stress-tested. 2,000 seeded runs redraw every estimate:
//      reach times a log-normal factor (sigma 0.35), effort times another
//      (sigma 0.45, wider because effort estimates run optimistic), and the
//      impact one step up or down the scale with probability
//      (1 - confidence) x 0.5. At either end of the scale the only step is
//      inward. Each run ranks the items; the tool reports each item's median
//      rank, its chance of a top 3 place, and how often the top 3 is the same
//      set as on paper. The seed is fixed, so the same backlog always gives
//      the same answer.
//
// A bias shared by every estimate (all efforts run long by the same factor)
// changes no ranks, so the factors are centred on 1 and only their spread is
// modelled.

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
  { id: "test", label: "A test or prototype result", conf: 0.8, short: "a test", what: "A test, prototype or fake door with real users moved the number.", stems: ["test", "prototype", "experiment", "pilot", "mvp"] },
  { id: "launched", label: "Launched and measured elsewhere", conf: 1, short: "a launch elsewhere", what: "It shipped somewhere comparable and the result was measured.", stems: ["launch", "live", "shipped", "measur"] },
];

/**
 * An evidence cell to a confidence. A rung's name or a word for it ("several
 * interviews", "usage data"), or a percentage ("35%", "0.35" or "35"). When a
 * cell names two rungs, the lower one counts. Null if it cannot be read.
 */
export function evidenceOf(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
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

/** "4,500", "4.5k", "4500 people", "3 weeks" or "2w" to a number. */
function amount(raw) {
  const x = num(raw);
  if (Number.isFinite(x)) return x;
  const m = /^\s*\$?\s*([\d.,]+)\s*(?:([km])(?![a-z]))?/i.exec(String(raw ?? ""));
  if (!m) return NaN;
  const k = m[2] ? (m[2].toLowerCase() === "k" ? 1e3 : 1e6) : 1;
  return num(m[1]) * k;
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
  const items = rows.map((r, i) => {
    const name = String(r[at.item] ?? "").trim() || `Item ${i + 1}`;
    const where = `Row ${i + 2} (${name})`;
    const reach = amount(r[at.reach]);
    if (!(reach > 0)) throw new Error(`${where}: reach has to be a number of people a quarter, above zero.`);
    const impact = impactOf(r[at.impact]);
    if (!Number.isFinite(impact)) throw new Error(`${where}: impact has to be 3, 2, 1, 0.5 or 0.25, or a word: massive, high, medium, low or minimal.`);
    const ev = evidenceOf(r[at.evidence]);
    if (!ev) throw new Error(`${where}: evidence has to be a rung of the ladder (opinion, request, interviews, data, test or launched) or a percentage.`);
    const effort = amount(r[at.effort]);
    if (!(effort > 0)) throw new Error(`${where}: effort has to be a number of person-weeks, above zero.`);
    return { name, reach, impact, conf: ev.conf, rung: ev.rung, custom: ev.custom, effort, row: i + 2 };
  });
  if (items.length < 2) throw new Error("A ranking needs at least two items. Add the other work competing for the same people.");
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

const strong = (it) => it.conf >= 0.4;

/** A contested pair counts as settled when the two swap in fewer runs than this. */
export const SETTLED = 0.2;

/**
 * The cheapest evidence that would settle a contested pair: walk the weaker
 * item (both, when their evidence is level) up the ladder one rung at a time,
 * rerun the same seeded runs with only that confidence changed, and stop at
 * the first rung where the two swap in fewer than 1 run in 5. This is the
 * branch where the new evidence backs the estimate; evidence against it would
 * settle the pair the other way. Returns the cheapest rung found, or the top
 * rung with settled: false when no rung settles it.
 */
export function settle(items, order, pair, { runs = RUNS, seed = SEED } = {}) {
  const { y, z } = pair;
  const cands = y.conf < z.conf ? [y] : z.conf < y.conf ? [z] : [z, y];
  let best = null;
  for (const it of cands) {
    for (const to of LADDER.filter((r) => r.conf > it.conf + 1e-9)) {
      const changed = items.map((o) => (o === it ? { ...o, conf: to.conf } : o));
      const newRice = rice({ ...it, conf: to.conf });
      const upper = (it === y ? newRice : y.rice) >= (it === z ? newRice : z.rice) ? y : z;
      const lower = upper === y ? z : y;
      const sim = simulate(changed, { runs, seed });
      const swap = sim.beats[lower.i][upper.i] / runs;
      const newRank = 1 + order.filter((o) => o !== it && o.rice > newRice).length;
      const found = { item: it, other: it === y ? z : y, to, newRice, newRank, swap, settled: swap < SETTLED };
      if (found.settled) {
        if (!best || !best.settled || to.conf < best.to.conf) best = found;
        break;
      }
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
  const swapOf = (y, z) => sim.beats[z.i][y.i] / runs;

  // The pairs that decide the top: each place down to the first one outside it.
  const pairs = [];
  for (let k = 0; k < Math.min(K, n - 1); k++) pairs.push({ y: order[k], z: order[k + 1], swap: swapOf(order[k], order[k + 1]) });
  const contested = pairs.reduce((a, b) => (b.swap > a.swap + 1e-12 ? b : a), pairs[0]);

  // Where to start: the top item, unless it rests on opinion or a single request.
  const lead = order[0];
  const start = strong(lead) ? lead : order.slice(0, K).find(strong) || lead;

  const upgrade = contested ? settle(items, order, contested, { runs, seed }) : null;
  return { items: order, n, K, runs, seed, same: sim.same / runs, pairs, contested, lead, start, upgrade };
}

/* ------------------------------------------------------------- words */

const ordinal = (k) => {
  const s = k % 100 >= 11 && k % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[k % 10] || "th";
  return `${fmt(k)}${s}`;
};
const topWords = (K) => (K === 1 ? "first" : `in the top ${K}`);
const evidenceWords = (it) => (it.rung && !it.custom ? it.rung.short : `${pct(it.conf, 0)} confidence`);
/** What the confidence column says beside the percentage. */
const sourceWords = (it) => (it.rung && !it.custom ? it.rung.short : "set by hand");
const riceFmt = (x) => fmt(x, x < 10 ? 1 : 0);
const rankFmt = (x) => fmt(x, Number.isInteger(x) ? 0 : 1);

/** Why two items swap: the weaker evidence, the closeness of the scores, or both. */
function because(c, named) {
  const { y, z } = c;
  const gap = y.rice / z.rice - 1;
  const weak = y.conf < z.conf ? y : z.conf < y.conf ? z : null;
  const parts = [];
  if (weak) {
    parts.push(
      weak === named
        ? `the impact of ${weak.name} moves a step in ${pct(weak.move, 0)} of runs`
        : `${weak.name} rests on ${evidenceWords(weak)}, so its impact moves a step in ${pct(weak.move, 0)} of runs`
    );
  }
  if (gap < 0.005) parts.push("the two scores are level");
  else if (gap < 0.5) parts.push(`the two scores are only ${pct(gap, 0)} apart`);
  if (!parts.length) parts.push(`reach and effort estimates this rough overlap even when one score is ${fmt(y.rice / z.rice, 1)} times the other`);
  return parts.join(", and ");
}

/** The read, as plain sentences: where to start, what is contested, and the evidence that would settle it. */
export function readOut(r) {
  const s = [];
  const { lead, start, K } = r;
  const allWeak = !r.items.slice(0, K).some(strong);
  if (strong(lead)) {
    s.push(`Start with ${lead.name}: it is first in ${pct(lead.p1, 0)} of runs${K > 1 ? ` and ${topWords(K)} in ${pct(lead.pk, 0)}` : ""}.`);
  } else if (!allWeak) {
    s.push(`${lead.name} scores highest, but on ${evidenceWords(lead)} alone, and it is first in only ${pct(lead.p1, 0)} of runs: get evidence before anyone builds it. Start the build with ${start.name}, which is ${topWords(K)} in ${pct(start.pk, 0)} of runs.`);
  } else {
    s.push(`${lead.name} scores highest, on ${evidenceWords(lead)} alone, and it is first in ${pct(lead.p1, 0)} of runs. Every item ${topWords(K)} rests on opinion or a single request, so the order is a guess: get evidence on them before anyone builds one.`);
  }
  const c = r.contested;
  const u = r.upgrade;
  if (c && c.swap >= 0.1) {
    const named = strong(lead) ? null : lead;
    if (u && u.settled) {
      s.push(`${c.y.name} and ${c.z.name} swap places in ${pct(c.swap, 0)} of runs, because ${because(c, named)}; the cheapest way to settle it is to raise the evidence on ${u.item.name} from ${evidenceWords(u.item)} to ${u.to.short}.`);
      const move = u.newRank < u.item.rank ? `, move up to ${ordinal(u.newRank)},` : "";
      s.push(`With ${u.to.short} behind it, ${u.item.name} would score ${riceFmt(u.newRice)}${move} and the two would swap in only ${pct(u.swap, 0)} of runs.`);
    } else {
      const at = u ? ` Even with ${u.to.short} behind ${u.item.name}, the two would swap in ${pct(u.swap, 0)} of runs.` : "";
      s.push(`${c.y.name} and ${c.z.name} swap places in ${pct(c.swap, 0)} of runs, because ${because(c, named)}.${at} More evidence will not settle this pair on its own: split the items to sharpen the estimates, or decide on strategy.`);
    }
  } else if (c) {
    s.push(`The order near the top holds: no two of the top ${fmt(Math.min(r.n, K + 1))} swap places in more than 1 run in 10.`);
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
    <p>Confidence comes from the evidence, not a feeling. Write the word for the best evidence you have, or your own percentage. If a cell names two rungs, the lower one counts.</p>
    ${ladderTable()}
  </details>`;

export function render(r) {
  const K = r.K;
  const tone = r.same >= 0.7 ? "ok" : r.same >= 0.4 ? "warn" : "bad";
  const stats = statRow([
    { k: "Items", v: fmt(r.n), sub: `Ranked ${fmt(r.runs)} times with the estimates redrawn` },
    { k: "The top item", v: `<span class="br-name">${esc(r.lead.name)}</span>`, sub: `First in ${pct(r.lead.p1, 0)} of runs, on ${esc(evidenceWords(r.lead))}` },
    { k: K === 1 ? "First place holds" : `Top ${K} holds`, v: pct(r.same, 0), sub: K === 1 ? "Runs with the same item first as on paper" : `Runs where the top ${K} is the same set as on paper`, tone },
  ]);

  const rows = r.items.map((it) => ({
    cls: it.rank <= K ? "is-top" : "",
    // The item cell repeats the confidence for phones, where the confidence and median columns are hidden.
    cells: [fmt(it.rank), `${esc(it.name)}<small class="br-conf-m">${pct(it.conf, 0)} ${esc(sourceWords(it))}</small>`, riceFmt(it.rice), `${pct(it.conf, 0)} <small>${esc(sourceWords(it))}</small>`, rankFmt(it.median), pct(it.pk, 0)],
  }));
  const ranked = `<div class="br-table">${table(HEAD(K), rows, { align: ["r", "", "r", "", "r", "r"] })}
    <div class="br-copy"><button type="button" class="pbtn ghost" data-br-copy><span>Copy as a table</span></button></div></div>`;

  const bars = `<figure class="pfig br-bars"><h4>Chance of a place ${topWords(K)}</h4>${barRows(
    r.items.map((it) => ({ label: esc(it.name), value: it.pk, tone: it.pk >= 0.8 ? "ok" : it.pk >= 0.2 ? "c" : "muted" })),
    { max: 1, fmtV: (v) => pct(v, 0) }
  )}<figcaption>Each bar is the share of ${fmt(r.runs)} runs in which the item lands ${topWords(K)}. Every run redraws the estimates: reach by a factor that falls between 0.70 and 1.42 in two runs out of three, effort between 0.64 and 1.57 (wider, because effort estimates run optimistic), and impact one step up or down the scale with a chance of half of one minus the confidence.</figcaption></figure>`;

  const weakTop = r.items.slice(0, K).filter((it) => !strong(it));
  const big = r.items.filter((it) => it.effort >= 8);
  const watch = [
    ...weakTop.map(
      (it) =>
        `${esc(it.name)} is ${ordinal(it.rank)} on paper on ${esc(evidenceWords(it))} alone. Its impact moves a step in ${pct(it.move, 0)} of runs, and it holds a place ${topWords(K)} in ${it.pk < 0.6 ? "only " : ""}${pct(it.pk, 0)}. Treat it as a bet to test, not a plan.`
    ),
    big.length ? `${list(big.map((it) => esc(it.name)))} ${big.length > 1 ? "are" : "is"} ${big.length > 1 ? "each " : ""}8 person-weeks or more. Split big items and score the parts: one score for a big item hides several bets with different reach and impact.` : "",
    "RICE only compares items that serve the same goal. Rank the work for one goal at a time.",
    "Strategy filters first. Drop what does not serve this quarter's goal before you score anything, or the list ranks distractions.",
    "Re-score after each test. Evidence moves an item up the ladder, or knocks its impact down a step.",
  ].filter(Boolean);

  return `
    ${stats}
    ${ranked}
    ${bars}
    ${verdict(esc(readOut(r).join(" ")), !strong(r.lead) ? "warn" : (r.contested?.swap ?? 0) >= 0.35 ? "c" : "ok", "Where to start")}
    ${notes(watch)}`;
}

/** The ranked table as Markdown, for a doc or an agent. */
export function markdownTable(r) {
  const head = HEAD(r.K);
  const cell = (s) => String(s).replaceAll("|", "\\|");
  const lines = [`| ${head.join(" | ")} |`, "| ---: | --- | ---: | --- | ---: | ---: |"];
  for (const it of r.items) lines.push(`| ${it.rank} | ${cell(it.name)} | ${riceFmt(it.rice)} | ${pct(it.conf, 0)} (${sourceWords(it)}) | ${rankFmt(it.median)} | ${pct(it.pk, 0)} |`);
  return lines.join("\n");
}

/** The ranked table as HTML, so it pastes into a doc as a real table. */
function htmlTable(r) {
  const head = HEAD(r.K);
  const td = (s, right) => `<td${right ? ' style="text-align:right"' : ""}>${s}</td>`;
  return `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${r.items
    .map((it) => `<tr>${td(it.rank, 1)}${td(esc(it.name))}${td(riceFmt(it.rice), 1)}${td(`${pct(it.conf, 0)} (${esc(sourceWords(it))})`)}${td(rankFmt(it.median), 1)}${td(pct(it.pk, 0), 1)}</tr>`)
    .join("")}</tbody></table>`;
}

export function summary(r) {
  return [
    `Backlog ranking: RICE (reach x impact x confidence / effort), with confidence from the evidence ladder, and ${fmt(r.runs)} simulated runs with the estimates redrawn.`,
    "",
    markdownTable(r),
    "",
    r.K === 1 ? `The same item is first in ${pct(r.same, 0)} of runs.` : `The top ${r.K} is the same set as on paper in ${pct(r.same, 0)} of runs.`,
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
Bulk edit,2500,2,interviews,4
Slack alerts,5000,low,one customer request,1
New pricing page,12000,medium,opinion,2
Export to PDF,1500,0.5,35%,1`;

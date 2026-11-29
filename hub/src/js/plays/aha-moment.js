// hub/src/js/plays/aha-moment.js
//
// Play: find the action that predicts retention. The input is one row per new
// user (or account): their early actions, as counts or 0/1 flags for the first
// days, and a 0/1 column for whether they stayed. For every action the tool
// tries a range of thresholds ("did it at least t times in the window") and
// asks how well doing it goes with staying.
//
// The score is the Matthews correlation coefficient (MCC) between two yes/no
// facts: "did the action at least t times" and "stayed". It runs from -1 to 1.
// Unlike the gap in stay rates, it falls as fewer users do the action, so a
// rare threshold needs a much bigger gap to win, though it still can: the
// verdict says so when the top candidate is reached by under 10% of users.
// Each action keeps its best threshold (the lower one on a tie) and the
// actions are ranked by that score. Retention among doers and non-doers comes
// with a Wilson 95% interval.
//
// Thresholds: every whole number from 1 to the action's 95th percentile
// (nearest rank). When that is more than 12, twelve spread on a log scale,
// each at least one above the last, so small counts keep more detail than
// large ones. 1 is always tried.

import { mountWorkbench, pageData, parseTable, barRows, statRow, verdict, notes, table, num, fmt, pct, pp, wilson, sum, esc } from "./_lib.js";

/** The blank file a reader downloads. Same text as hub/content/plays/aha-moment/data/aha-moment-template.csv. */
export const TEMPLATE = {
  name: "aha-moment-template.csv",
  text: [
    "user_id,action_a_7d,action_b_7d,action_c_7d,retained",
    "u001,3,1,0,1",
    "u002,0,0,1,0",
    "u003,5,2,0,1",
    "u004,1,0,0,0",
    "u005,2,1,1,1",
    "u006,0,1,0,0",
    "u007,4,0,2,1",
    "u008,1,0,0,0",
  ].join("\n"),
};

/* ------------------------------------------------------------- reading */

/** What spreadsheets and database exports write for a missing value. */
const MISSING = /^(null|na|n\/a|nan|none|-)$/i;

/** One cell as a number: blank or a missing marker (NULL, NA, n/a) is null, yes/true is 1, no/false is 0, other text is NaN. */
export function cell(v) {
  const s = String(v ?? "").trim();
  if (!s || MISSING.test(s)) return null;
  if (/^(true|yes|y)$/i.test(s)) return 1;
  if (/^(false|no|n)$/i.test(s)) return 0;
  const x = num(s);
  return Number.isFinite(x) ? x : NaN;
}

const ID = /^(id|uid|user|users|user[ _-]?id|account|account[ _-]?id|workspace|workspace[ _-]?id|customer|customer[ _-]?id|host|host[ _-]?id|email|name|org|org[ _-]?id|team|team[ _-]?id|company)$|[ _-]id$/i;
const OUTCOME = [
  [/retain|retention|churn|stay|stayed|survive|renew|kept|inactive/i, 3],
  [/convert|subscri|paid|outcome|target|label|success/i, 2],
  [/active|order|return|week|month|day|^[wmd]\d|[ _-][wmd]\d/i, 1],
];
/** A 0/1 outcome whose name says 1 means the user left, so the tool reads it the other way round. */
const LEFT = /churn|cancel|lost|left|dropped|lapsed|inactive/i;
/** "not_churned" or "non_lapsed": the churn word is negated, so 1 still means stayed. */
const NEGATED = /(^|[ _-])(not|non|never|no)[ _-]?(churn|cancel|lost|left|drop|laps|inactive)/i;

/** A window of the first days in the name (invites_7d, orders_14d) marks an early action, not an outcome. */
const earlyWindow = (name) => {
  const d = humanise(name).days;
  return d != null && d <= 14;
};
const outcomeScore = (name) => OUTCOME.reduce((s, [re, w]) => (re.test(name) ? Math.max(s, w) : s), 0) - (earlyWindow(name) ? 2 : 0);

const THINGS = ["workspace", "account", "team", "company", "store", "project", "org"];
const PEOPLE = ["customer", "host", "member", "player", "student", "seller", "buyer", "subscriber"];

/** Who the rows are, from the id column's name: ["workspace", "workspaces", "that"]. */
export function unitOf(idName = "") {
  const s = String(idName).toLowerCase();
  for (const u of THINGS) if (s.includes(u)) return [u, u === "company" ? "companies" : `${u}s`, "that"];
  for (const u of PEOPLE) if (s.includes(u)) return [u, `${u}s`, "who"];
  return ["user", "users", "who"];
}

/** A column name in words, and the window it covers: "teammates_active_7d" is "Teammates active", 7 days. */
export function humanise(col) {
  let s = String(col ?? "").trim();
  let days = null;
  const m = /[ _-]*(?:in[ _-]*)?(?:(?:the|first)[ _-]*)*(\d+)[ _-]*(?:d|days?)$/i.exec(s);
  if (m && m.index > 0) {
    days = Number(m[1]);
    s = s.slice(0, m.index);
  }
  s = s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || String(col);
  return { label: s.charAt(0).toUpperCase() + s.slice(1), days };
}

/**
 * Text (CSV, TSV or a spreadsheet copy) to a model. opts.outcome picks the
 * outcome column by name; otherwise it is detected.
 */
export function parse(text, opts = {}) {
  const { headers, rows } = parseTable(text);
  if (!headers.length || !rows.length)
    throw new Error("Paste a table with a header row and one row per user: an id, a column for each early action, and a 0 or 1 column for who stayed.");
  if (headers.length < 2) throw new Error("The table needs at least two columns: an early action and a 0 or 1 column for who stayed.");
  // More cells than the header means a value was split at a comma (1,200 unquoted), which shifts every later cell of that row.
  const wide = rows.findIndex((r) => r.length > headers.length && r.slice(headers.length).some((c) => c !== ""));
  if (wide >= 0) {
    const where = rows[wide][0] ? `The row that starts with "${rows[wide][0]}"` : `Row ${fmt(wide + 1)}`;
    throw new Error(`${where} has ${fmt(rows[wide].length)} cells, but the header has ${fmt(headers.length)}. A number written with a comma, such as 1,200, needs quotes in a CSV, or paste the table straight from a spreadsheet.`);
  }
  // In a file split by semicolons the comma is the decimal mark, so 1,5 is one and a half.
  const head = String(text ?? "").replace(/\r\n?/g, "\n").trim().split("\n")[0];
  const semi = !head.includes("\t") && (head.match(/;/g) || []).length > (head.match(/,/g) || []).length;
  const read = (v) => cell(semi ? String(v ?? "").trim().replace(/^(-?\d+),(\d+)$/, "$1.$2") : v);

  const seen = new Map();
  const cols = headers.map((h, i) => {
    let name = h || `column ${i + 1}`;
    if (seen.has(name)) name = `${name} (${i + 1})`;
    seen.set(name, true);
    const vals = rows.map((r) => read(r[i]));
    const filled = vals.filter((v) => v !== null);
    const numeric = filled.length > 0 && filled.every(Number.isFinite);
    const binary = numeric && filled.every((v) => v === 0 || v === 1);
    const zeroOne = filled.filter((v) => v === 0 || v === 1).length;
    const distinct = new Set(filled).size;
    return { name, i, vals, numeric, binary, zeroOne, filled: filled.length, distinct };
  });
  const ignored = [];

  // The id column: one named like an id; else a first column of text, or of numbers that count 1, 2, 3
  // or differ on every row (with 10 rows or more). A numeric one read that way is reported.
  const first = cols[0];
  const firstIsId = !first.numeric || first.vals.every((v, k) => v === k + 1) || (rows.length >= 10 && first.distinct === rows.length);
  const idCol = cols.find((c) => ID.test(c.name.trim())) || (firstIsId ? first : null);
  if (idCol && idCol.numeric && !ID.test(idCol.name.trim())) ignored.push({ name: idCol.name, why: "read as the id" });

  // A column named like an outcome that holds 0 and 1 but for a stray value (a 2, a word) is the real
  // outcome with a typo in it: say where, instead of quietly explaining some other column.
  const nearlyBinary = (c) => c !== idCol && !c.binary && c.filled && c.zeroOne >= 0.9 * c.filled;
  const stray = (c) => {
    const bad = c.vals.findIndex((v) => v !== null && v !== 0 && v !== 1);
    const where = idCol && rows[bad][idCol.i] ? `the row for ${rows[bad][idCol.i]}` : `row ${fmt(bad + 1)}`;
    return new Error(`${c.name} looks like the outcome, but ${where} holds "${rows[bad][c.i]}". Use 1 for stayed and 0 for left, and leave the cell blank where you do not know yet.`);
  };

  const candidates = cols.filter((c) => c.binary && c !== idCol);
  if (!candidates.length) {
    const near = cols.filter((c) => nearlyBinary(c) && outcomeScore(c.name) > 0).sort((a, b) => outcomeScore(b.name) - outcomeScore(a.name))[0];
    if (near) throw stray(near);
    throw new Error("No column holds only 0 and 1, so there is no outcome to explain. Add a column such as retained, with 1 for users who stayed and 0 for those who left.");
  }
  const picked = opts.outcome ? candidates.find((c) => c.name === opts.outcome) : undefined;
  // The strongest outcome word wins; on a tie, the later column (outcomes usually come last).
  const outcome = picked || candidates.reduce((best, c) => (outcomeScore(c.name) >= outcomeScore(best.name) ? c : best), candidates[0]);
  if (!picked) {
    const better = cols.find((c) => nearlyBinary(c) && outcomeScore(c.name) > outcomeScore(outcome.name));
    if (better) throw stray(better);
  }
  const inverted = LEFT.test(outcome.name) && !NEGATED.test(outcome.name);

  const keep = [];
  outcome.vals.forEach((v, r) => {
    if (v === 0 || v === 1) keep.push(r);
  });
  const dropped = rows.length - keep.length;
  const y = keep.map((r) => (inverted ? 1 - outcome.vals[r] : outcome.vals[r]));

  const n = y.length;
  if (n < 2) throw new Error(`Only ${n} row has a 0 or 1 in ${outcome.name}. Add more rows: the tool compares people who stayed with people who left.`);
  const R = sum(y);
  if (R === 0 || R === n)
    throw new Error(`Every row has the same outcome (${outcome.name} is ${outcome.vals[keep[0]]} on all ${fmt(n)} rows), so no action can tell stayers from leavers. Check the outcome column.`);

  const behaviours = [];
  for (const c of cols) {
    if (c === idCol || c === outcome) continue;
    if (ID.test(c.name.trim())) {
      ignored.push({ name: c.name, why: "an id, not an action" });
      continue;
    }
    if (!c.numeric) {
      ignored.push({ name: c.name, why: c.filled ? "text, not numbers" : "empty" });
      continue;
    }
    // A share (45%) is not a count: whole-number thresholds would only ever test 100%.
    if (rows.some((r) => /%$/.test(String(r[c.i] ?? "").trim()))) {
      ignored.push({ name: c.name, why: "a percentage, not a count" });
      continue;
    }
    // A blank behaviour cell means the user did not do it.
    const values = keep.map((r) => c.vals[r] ?? 0);
    if (new Set(values).size < 2) {
      ignored.push({ name: c.name, why: "the same for everyone" });
      continue;
    }
    const { label, days } = humanise(c.name);
    behaviours.push({ name: c.name, label, days, binary: values.every((v) => v === 0 || v === 1), values });
  }
  if (!behaviours.length) {
    const why = ignored.length ? ` Left out: ${ignored.map((x) => `${x.name} (${x.why})`).join(", ")}.` : "";
    throw new Error(`There is no column of early actions to test.${why} Add one numeric column per action: counts, or 0 and 1.`);
  }

  return {
    idName: idCol?.name || "",
    unit: unitOf(idCol?.name || ""),
    outcome: outcome.name,
    inverted,
    candidates: candidates.map((c) => c.name),
    y,
    behaviours,
    dropped,
    ignored,
  };
}

/* --------------------------------------------------------- arithmetic */

/**
 * Matthews correlation between "did it" and "stayed", from the 2x2 counts:
 * n people, `doers` did the action, `kept` stayed, `both` did it and stayed.
 * NaN when a margin is empty (everyone did it, or nobody did).
 */
export function mcc(n, doers, kept, both) {
  const den = doers * (n - doers) * kept * (n - kept);
  if (!(den > 0)) return NaN;
  return (n * both - doers * kept) / Math.sqrt(den);
}

/** The 95th percentile by nearest rank. */
export function p95(values) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  return s[Math.max(0, Math.ceil(0.95 * s.length) - 1)];
}

/** The thresholds to try: every whole number from 1 to the 95th percentile, or `cap` of them spread on a log scale. */
export function thresholds(values, cap = 12) {
  const q = p95(values);
  const top = Number.isFinite(q) ? Math.max(1, Math.floor(q)) : 1;
  if (top <= cap) return Array.from({ length: top }, (_, i) => i + 1);
  const out = [];
  let prev = 0;
  for (let i = 0; i < cap; i++) {
    const t = Math.max(prev + 1, Math.round(top ** (i / (cap - 1))));
    out.push(t);
    prev = t;
  }
  return out;
}

/** Every threshold of one action against the outcome y (0/1 per person). */
export function scan(values, y, kept = sum(y)) {
  const n = values.length;
  return thresholds(values).map((t) => {
    let doers = 0;
    let both = 0;
    for (let i = 0; i < n; i++) {
      if (values[i] >= t) {
        doers++;
        both += y[i];
      }
    }
    const rest = n - doers;
    const restKept = kept - both;
    const pd = doers ? both / doers : NaN;
    const pn = rest ? restKept / rest : NaN;
    return {
      t,
      doers,
      both,
      rest,
      restKept,
      coverage: doers / n,
      pd,
      pn,
      ciD: wilson(both, doers),
      ciN: wilson(restKept, rest),
      lift: pd - pn,
      score: mcc(n, doers, kept, both),
    };
  });
}

/** The best threshold of a scan: the highest score, the lower threshold on a tie. Null if no threshold splits the users. */
export function bestOf(rows) {
  let best = null;
  for (const r of rows) if (Number.isFinite(r.score) && (!best || r.score > best.score)) best = r;
  return best;
}

export function compute(m) {
  const n = m.y.length;
  const kept = sum(m.y);
  const all = m.behaviours.map((b, order) => {
    const rows = scan(b.values, m.y, kept);
    return { name: b.name, label: b.label, days: b.days, binary: b.binary, order, rows, best: bestOf(rows) };
  });
  const ranked = all
    .filter((b) => b.best)
    .sort((a, b) => b.best.score - a.best.score || b.best.coverage - a.best.coverage || a.order - b.order);
  const noSplit = all.filter((b) => !b.best).map((b) => b.name);
  const top = ranked[0] || null;
  // The trap: another action with a higher stay rate among its doers than the top candidate,
  // reached by fewer people. Only thresholds with at least 10 people (and 1%) on each side count.
  const floor = Math.max(10, Math.ceil(n * 0.01));
  let trap = null;
  for (const b of ranked) {
    if (b === top) continue;
    for (const x of b.rows) {
      if (x.doers < floor || x.rest < floor || !Number.isFinite(x.pd)) continue;
      if (!trap || x.pd > trap.x.pd) trap = { b, x };
    }
  }
  if (!(trap && top && trap.x.pd >= top.best.pd + 0.05 && trap.x.coverage < top.best.coverage)) trap = null;
  // How many of the top candidate's doers also reach the second action at its best threshold:
  // whether "keen users do both" holds in this data.
  const second = ranked[1];
  let together = null;
  if (top && second) {
    const a = m.behaviours[top.order].values;
    const b = m.behaviours[second.order].values;
    let doers = 0;
    let both = 0;
    for (let i = 0; i < n; i++) {
      if (a[i] >= top.best.t) {
        doers++;
        if (b[i] >= second.best.t) both++;
      }
    }
    together = doers ? both / doers : null;
  }
  return {
    n,
    kept,
    base: kept / n,
    unit: m.unit,
    idName: m.idName,
    outcome: m.outcome,
    inverted: m.inverted,
    candidates: m.candidates,
    dropped: m.dropped,
    ignored: m.ignored,
    behaviours: ranked,
    noSplit,
    top,
    trap,
    together,
  };
}

/* ------------------------------------------------------------- words */

const windowOf = (b) => (b.days ? (b.days === 1 ? "on the first day" : `in the first ${fmt(b.days)} days`) : "in the window");
/** "Teammates active at least 1 in the first 7 days"; a 0/1 action is just its name. */
export const phrase = (b, t = b.best?.t) => (b.binary ? (b.days ? `${b.label} ${windowOf(b)}` : b.label) : `${b.label} at least ${fmt(t)} ${windowOf(b)}`);
const short = (b, t = b.best?.t) => (b.binary ? b.label : `${b.label} at least ${fmt(t)}`);
const range = (ci) => `${pct(ci[0], 0)} to ${pct(ci[1], 0)}`;
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A share and the rest, rounded so the two add to 100%. A share within 1% of 0 or 100% keeps one decimal. */
export function split(c) {
  if ((c > 0 && c < 0.01) || (c > 0.99 && c < 1)) return [pct(c, 1), pct(1 - c, 1)];
  const p = Math.round(c * 100);
  return [pct(p / 100, 0), pct(1 - p / 100, 0)];
}
/** A stay rate in a sentence: a whole percentage, or one decimal under 10%, where rounding would hide most of it. */
const rate = (x) => pct(x, x > 0 && x < 0.1 ? 1 : 0);
/** The gap between two stay rates as they are printed (whole percentages), so it matches the two numbers beside it. */
const gapShown = (x) => pp((Math.round(x.pd * 100) - Math.round(x.pn * 100)) / 100, 0);

const tone = (score) => (!Number.isFinite(score) || score < 0.05 ? "bad" : score < 0.15 ? "warn" : "c");

/** The verdict when the top candidate scores 0.15 or more: a lead worth testing, with what to watch about it. */
function strongRead(r, top) {
  const [, many] = r.unit;
  const t = top.best;
  const few = r.n < 200;
  const rare = t.coverage < 0.1;
  const most = t.coverage >= 0.8;
  const ratio = t.pn > 0 ? t.pd / t.pn : null;
  const times =
    ratio == null
      ? ""
      : ` That is ${ratio >= 2 ? "" : "only "}${ratio >= 5 ? `about ${fmt(ratio, 0)}` : fmt(ratio, 1)} times the rate of the rest, ${ratio >= 2 ? "past" : "short of"} the rule of thumb of at least twice.`;
  const reach = rare
    ? ` That is a small group: it may describe your power users rather than a moment most ${many} can reach, so weigh the next candidates before you build on it.`
    : most
      ? ` Most ${many} already get there, so a nudge can only reach the few who do not, and the split may only mark the ${many} who left at once.`
      : "";
  return verdict(
    `${few ? `On only ${fmt(r.n)} ${many}, read this as a hint, not a finding. ` : ""}<b>${esc(phrase(top))}</b> is the best candidate for your aha moment. ${split(t.coverage)[0]} of ${many} get there, and ${rate(t.pd)} of them stayed (95% range ${range(t.ciD)}), against ${rate(t.pn)} of the rest.${times}${reach} It is a correlation, not yet a cause. Test it next: nudge half of new ${many} towards it, hold the rest back, and see whether more of the nudged half stay. The test plan play sizes that test.`,
    few || rare || most ? "warn" : "c",
    "The read"
  );
}

export function render(r) {
  const [one, many, who] = r.unit;
  const top = r.top;
  const t = top?.best;
  const none = !!t && t.score < 0.05;
  const tested = r.behaviours.length + r.noSplit.length;

  const stats = statRow([
    { k: cap1(many), v: fmt(r.n), sub: `${fmt(tested)} ${tested === 1 ? "action" : "actions"} tested${r.dropped ? `, ${fmt(r.dropped)} ${r.dropped === 1 ? "row" : "rows"} with no outcome left out` : ""}` },
    { k: "Stayed", v: pct(r.base, 1), sub: `${fmt(r.kept)} of ${fmt(r.n)}, from ${esc(r.outcome)}` },
    top
      ? { k: none ? "Highest score" : "Best candidate", v: esc(top.label), sub: `${top.binary ? "did it" : `at least ${fmt(t.t)}`} ${windowOf(top)}, ${split(t.coverage)[0]} of ${many}`, tone: none ? "bad" : tone(t.score) === "c" ? "c" : "" }
      : { k: "Best candidate", v: "None", sub: `no action splits the ${many}`, tone: "bad" },
  ]);

  const shown = r.behaviours.slice(0, 8);
  const pairs = shown
    .map((b) => {
      const [did, not] = split(b.best.coverage);
      return `
      <div class="am-pair${b === top ? " is-top" : ""}">
        <div class="am-pair-h"><b>${esc(short(b))}</b><span>score ${fmt(b.best.score, 2)}</span></div>
        ${barRows(
          [
            { label: `Did it (${did})`, value: b.best.pd, lo: b.best.ciD[0], hi: b.best.ciD[1], tone: "c", note: range(b.best.ciD) },
            { label: `Did not (${not})`, value: b.best.pn, lo: b.best.ciN[0], hi: b.best.ciN[1], tone: "muted", note: range(b.best.ciN) },
          ],
          { max: 1, fmtV: (v) => pct(v, 0) }
        )}
      </div>`;
    })
    .join("");
  const more = r.behaviours.length > shown.length ? `<p class="am-more">And ${fmt(r.behaviours.length - shown.length)} more in the table below.</p>` : "";

  const tableHtml = table(
    ["Action", "At least", "Do it", "Stayed if did", "Stayed if not", "Gap", "Score"],
    r.behaviours.map((b) => ({
      cls: b === top ? "is-top" : b.best.score < 0.05 ? "is-muted" : "",
      cells: [esc(b.label), b.binary ? "yes" : fmt(b.best.t), split(b.best.coverage)[0], pct(b.best.pd, 0), pct(b.best.pn, 0), gapShown(b.best), fmt(b.best.score, 2)],
    })),
    { align: ["", "r", "r", "r", "r", "r", "r"] }
  );

  const every = top && !top.binary && top.rows.length > 1
    ? `<details class="pf-more am-every"><summary>Every threshold tried for ${esc(top.label.toLowerCase())}</summary>${table(
        ["At least", "Do it", "Stayed if did", "Stayed if not", "Score"],
        top.rows.map((x) => ({
          cls: x === t ? "is-top" : "",
          cells: [fmt(x.t), split(x.coverage)[0], Number.isFinite(x.pd) ? pct(x.pd, 0) : "n/a", Number.isFinite(x.pn) ? pct(x.pn, 0) : "n/a", Number.isFinite(x.score) ? fmt(x.score, 2) : "n/a"],
        })),
        { align: ["r", "r", "r", "r", "r"] }
      )}</details>`
    : "";

  let read;
  if (!top) {
    read = verdict(
      `No action splits the ${many}: at every threshold tried, all of them or none of them reach it. The finder tries whole-number thresholds from 1, so give it counts or 0 and 1, not shares or averages.`,
      "bad",
      "The read"
    );
  } else if (t.score <= -0.05) {
    const flip = r.inverted
      ? `The finder read ${esc(r.outcome)} as 1 for left, because of its name. If 1 means the ${one} stayed, rename the column, for example to retained.`
      : `If 1 in ${esc(r.outcome)} means the ${one} left, the finder is reading it the wrong way round: rename the column, for example to churned.`;
    read = verdict(`Every action here goes with leaving, not staying: the best score is ${fmt(t.score, 2)}. Check the outcome column first. ${flip} Then look for actions you are not tracking yet.`, "bad", "The read");
  } else if (none) {
    read = verdict(
      `None of these actions goes with staying: the best score is ${fmt(t.score, 2)}, close to no relation at all. Before you design onboarding around any of them, check the outcome column means what you think, and look for actions you are not tracking yet.`,
      "bad",
      "The read"
    );
  } else if (t.score < 0.15) {
    read = verdict(
      `No action stands out. The best, <b>${esc(phrase(top))}</b>, scores only ${fmt(t.score, 2)}: ${rate(t.pd)} of the ${many} ${who} did it stayed, against ${rate(t.pn)} of the rest. Treat it as a weak lead. Look for actions you are not tracking yet before you build onboarding around this one.`,
      "warn",
      "The read"
    );
  } else read = strongRead(r, top);

  const watch = [];
  const second = r.behaviours[1];
  if (top && second && second.best.score >= 0.15 && second.best.score >= top.best.score * 0.6) {
    // Tied together: the top candidate's doers reach the second action at least 10 points more often than everyone does.
    const both = `${pct(r.together, 0)} of the ${many} with ${esc(short(top).toLowerCase())} also had ${esc(short(second).toLowerCase())}, against ${split(second.best.coverage)[0]} of all ${many}`;
    watch.push(
      r.together >= second.best.coverage + 0.1
        ? `Heavy users do everything. ${esc(second.label)} comes second, with ${fmt(second.best.score, 2)}, and ${both}: keen ${many} tend to do both. An action can go with staying because it is a sign of keenness, not a cause. Of two that score together, push the one that is a real step towards the product's value, not one that only counts activity.`
        : `${esc(second.label)} comes second, with ${fmt(second.best.score, 2)}, but ${both}, so the two are not tied together and may mark different ${many}. Weigh both, and push the one that is a real step towards the product's value.`
    );
  } else watch.push(`Heavy users do everything. Keen ${many} do every action more and also stay, so an action can score well without causing anything. That is why the next step is a test, not a launch.`);
  const trap = r.trap;
  if (trap)
    watch.push(
      `${esc(short(trap.b, trap.x.t))}: ${rate(trap.x.pd)} of the ${many} ${who} get there stay, more than for the top candidate, but only ${pct(trap.x.coverage, 0)} get there, so it scores ${fmt(trap.x.score, 2)}. A high rate on a small group describes your power users, not a moment most ${many} can reach.`
    );
  watch.push(`A threshold picked on one cohort partly fits that cohort's noise. Before you build on it, check that the same action and threshold still split stayers from leavers on a later cohort.`);
  watch.push(`Choose an action the product can push: an invite, a second order, a first share. A count of app opens or logins is a sign of staying, not a lever.`);
  if (r.n < 200) watch.push(`Only ${fmt(r.n)} ${many}, so the ranges are wide. Add more rows before you trust the ranking.`);
  if (r.inverted) watch.push(`The outcome column is called ${esc(r.outcome)}, so 1 is read as left and 0 as stayed. If that is wrong, rename the column.`);
  if (r.ignored.length) watch.push(`Left out: ${r.ignored.map((x) => `${esc(x.name)} (${x.why})`).join(", ")}.`);
  if (r.noSplit.length)
    watch.push(`No whole-number threshold splits the ${many} for ${r.noSplit.map(esc).join(", ")}: at every threshold tried, all of them or none of them reach it. Give counts or 0 and 1, not shares or averages.`);

  return `
    ${stats}
    <figure class="pfig am-fig" aria-label="The share of ${esc(many)} ${who} stayed, among those ${who} did each action and those ${who} did not">
      <div class="am-pairs">${pairs}</div>
      ${more}
      <figcaption>Each action at its best threshold: the share ${who} stayed among ${esc(many)} ${who} did it, and among those ${who} did not. The thin line is the 95% range. The score is how well the action and staying go together, from -1 to 1: 0.15 or more is a lead worth testing, 0.05 to 0.15 a weak lead, and under 0.05 no lead at all.</figcaption>
    </figure>
    ${tableHtml}
    ${every}
    ${read}
    ${notes(watch)}`;
}

export function summary(r) {
  const [, many] = r.unit;
  const lines = [`Aha moment finder: ${fmt(r.n)} ${many}, ${pct(r.base, 1)} stayed (outcome column: ${r.outcome}${r.inverted ? ", read as 1 = left" : ""}).`];
  if (r.top) {
    const t = r.top.best;
    const label = t.score < 0.05 ? "No real candidate. Highest score" : t.score < 0.15 ? "Weak lead" : "Best candidate";
    lines.push(
      `${label}: ${phrase(r.top)}. ${pct(t.coverage, 1)} of ${many} get there; ${pct(t.pd, 1)} of them stayed (95% range ${pct(t.ciD[0], 1)} to ${pct(t.ciD[1], 1)}) against ${pct(t.pn, 1)} of the rest (${pp(t.lift, 1)}). Score ${fmt(t.score, 2)}.`
    );
    if (t.score >= 0.15 && t.coverage < 0.1) lines.push(`Caution: only ${pct(t.coverage, 1)} of ${many} get there, so it may describe power users rather than a moment most ${many} can reach.`);
    if (t.score >= 0.15 && t.coverage >= 0.8) lines.push(`Caution: ${pct(t.coverage, 1)} of ${many} already get there, so a nudge can only reach the few who do not.`);
  } else lines.push(`No action splits the ${many}.`);
  if (r.trap)
    lines.push(`Small-group trap: ${short(r.trap.b, r.trap.x.t)} has a higher stay rate (${pct(r.trap.x.pd, 1)}) than the top candidate, but only ${pct(r.trap.x.coverage, 1)} of ${many} get there (score ${fmt(r.trap.x.score, 2)}).`);
  if (r.n < 200) lines.push(`Only ${fmt(r.n)} ${many}, so read the ranking as a hint, not a finding.`);
  lines.push("Every action at its best threshold, by score (score = how well the action and staying go together, from -1 to 1; 0.15 or more is a lead worth testing, under 0.05 no lead):");
  r.behaviours.forEach((b, i) => {
    const x = b.best;
    lines.push(`${i + 1}. ${short(b)} (${b.name}): ${pct(x.coverage, 1)} of ${many}, stayed ${pct(x.pd, 1)} if did, ${pct(x.pn, 1)} if not, ${pp(x.lift, 1)}, score ${fmt(x.score, 2)}`);
  });
  lines.push(`This is a correlation, not a cause. Next: test it by nudging some new ${many} towards the action and holding others back.`);
  lines.push("Made with the aha moment play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* --------------------------------------------------------------- page */

/** The outcome picker lists the 0/1 columns of whatever is in the box, so it is filled after each run. */
function controls(v = {}) {
  const cur = v.outcome || "";
  return `
    <label class="pf am-outcome">
      <span>Outcome column</span>
      <span class="pf-in"><select name="outcome">${cur ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : `<option value="" selected>Detect it from the names</option>`}</select></span>
      <small>The 0 or 1 column that says who stayed. Change it if the tool picked the wrong one.</small>
    </label>`;
}

function readControls(form) {
  const s = form.querySelector('[name="outcome"]');
  return { outcome: s ? s.value : "" };
}

function syncOutcome(root, r) {
  const s = root.querySelector('[data-pcontrols] [name="outcome"]');
  if (!s) return;
  const key = r.candidates.join("\n");
  if (s.dataset.key !== key) {
    s.innerHTML = r.candidates.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    s.dataset.key = key;
  }
  s.value = r.outcome;
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || "", d.controls || {}));
}

export function mount(root) {
  return mountWorkbench(root, {
    data: pageData(root),
    inputLabel: "One row per user, as CSV",
    inputHelp: "An id, one column per early action (a count, or 0 and 1, for the first days), and a 0 or 1 column for who stayed. A blank action cell counts as zero; a row with a blank outcome is left out. Spreadsheet copies work too.",
    template: TEMPLATE,
    rows: 10,
    controls,
    readControls,
    ownControls: {},
    ownBrief: "Paste one row per new user or account: an id, a column per early action, and a 0 or 1 column for who stayed. Export a few thousand rows if you can.",
    parse,
    compute,
    render,
    summary,
    after: (_out, r) => syncOutcome(root, r),
  });
}

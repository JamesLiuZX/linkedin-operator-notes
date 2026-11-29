// hub/src/js/plays/metric-tree.js
//
// Play: build the metric tree under your north star. The reader writes the
// north star as a formula of the inputs that multiply or add up to it, two
// spaces in per level, and the tool works the tree out from the bottom up. It
// then raises each input by 10% in turn and shows how far the north star moves,
// which is the question a metric tree exists to answer: which input is worth
// the team's next quarter.
//
// The format, one line per box:
//   Name = A x B x C      a formula (x, ×, *, +, -, / and brackets)
//   Name: 12,400          a value (12%, $4.50, 3.5k and 1.2m work too)
//   ! Name: 4.2           a counter-metric: listed, never in the maths
//   # anything            a comment
//
// A formula's parts must be the lines indented directly under it, so the text
// and the tree can never disagree. Values are zero or above: a part that is
// taken away is written as a positive number and subtracted in the formula, so
// "a 10% rise" always means more of it. A percentage stops at 100% when it is
// raised only if its name marks it as a share (see isShare). Everything here is
// arithmetic on what was typed, and metric-tree.test.mjs pins it to values
// worked out by hand.

import { mountWorkbench, pageData, statRow, barRows, verdict, notes, field, select, fmt, pct, money, signed, num, esc } from "./_lib.js";

const keyOf = (name) => String(name).toLowerCase().replace(/\s+/g, " ").trim();
const err = (n, text) => `Line ${fmt(n)}: ${text}`;

/* -------------------------------------------------------------- values */

// A number as people write it: commas only between groups of three digits, so
// a decimal comma (1,18) is refused instead of being read as 118.
const NUM = String.raw`(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)`;
const VALUE = new RegExp(String.raw`^[-+]?\s*[$£€]?\s*${NUM}\s*[%kKmM]?$`);
const DECIMAL_COMMA = /\d,\d{1,2}(?!\d)/;
const notNumber = (raw, plain) =>
  DECIMAL_COMMA.test(raw) ? `"${raw}" is not a number. Use a full stop for decimals (1.18) and commas only between groups of three digits (12,400).` : plain;

/** "12,400" or "91%" or "$4.50" or "3.5k" to { v, fmt }, or null when it is not a number. */
export function readValue(raw) {
  const t = String(raw).trim();
  if (!VALUE.test(t)) return null;
  const v = num(t);
  if (!Number.isFinite(v)) return null;
  const kind = /%$/.test(t) ? "pct" : /[$£€]/.test(t) ? "money" : "count";
  const cur = (/[$£€]/.exec(t) || ["$"])[0];
  const dec = /\.(\d+)/.exec(t);
  const dp = /[kKmM]$/.test(t) ? 0 : dec ? dec[1].length : 0;
  return { v, fmt: { kind, dp, cur } };
}

/** Decimals for a percentage: what was typed, at least one, and more for a small one, so 0.04% does not read as 0.0%. */
const pctDp = (v, typed = 0) => Math.min(4, Math.max(1, typed, v ? 1 - Math.floor(Math.log10(Math.abs(v) * 100)) : 1));

/** A value as the reader would write it: 52,400 or 91.0% or $4.50. */
export function show(v, f = { kind: "count" }) {
  if (!Number.isFinite(v)) return "n/a";
  if (f.kind === "pct") return pct(v, pctDp(v, f.dp || 0));
  if (f.kind === "money") return money(v, Math.abs(v) >= 1000 ? 0 : 2, f.cur || "$");
  const dp = f.dp != null ? f.dp : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  return fmt(v, dp);
}

/** The format for a changed value: a count keeps the decimals it needs, so 4 raised 10% reads 4.40, not 4, and 10 raised 10% reads 11. */
const toFmt = (f, v) => {
  if (f.kind !== "count") return f;
  const whole = Math.abs(v - Math.round(v)) < 1e-9;
  return { ...f, dp: whole ? f.dp || 0 : Math.max(f.dp || 0, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2) };
};

/** A typed change as the reader typed it: +10%, +2.5%, -0.25%. */
const showChange = (c) => signed(c, Number.isInteger(c) ? 0 : Math.abs(c * 10 - Math.round(c * 10)) < 1e-9 ? 1 : 2, "%");

/* ------------------------------------------------------------ formulas */

const NUMBER_TOKEN = new RegExp(String.raw`^[$£€]?${NUM}[%kKmM]?$`);
// Word processors turn " - " into an en dash, and some keyboards type a real minus sign.
const MINUS = new Set(["-", "\u2013", "\u2212"]);

/** Splits "Active customers x Orders per customer" into names, numbers, signs and brackets. */
function tokens(expr) {
  const out = [];
  let buf = "";
  const flush = () => {
    const s = buf.replace(/\s+/g, " ").trim();
    buf = "";
    if (!s) return;
    if (NUMBER_TOKEN.test(s)) out.push({ type: "num", value: num(s), text: s });
    else out.push({ type: "ref", name: s, key: keyOf(s) });
  };
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    const spaced = (i === 0 || /\s/.test(expr[i - 1])) && (i === expr.length - 1 || /\s/.test(expr[i + 1]));
    if (ch === "(" || ch === ")") {
      flush();
      out.push({ type: ch });
    } else if (ch === "×" || ch === "*" || ch === "+") {
      flush();
      out.push({ type: "op", v: ch === "+" ? "+" : "*" });
    } else if ((ch === "x" || ch === "X" || MINUS.has(ch) || ch === "/" || ch === "÷") && spaced) {
      flush();
      out.push({ type: "op", v: MINUS.has(ch) ? "-" : ch === "/" || ch === "÷" ? "/" : "*" });
    } else buf += ch;
  }
  flush();
  return out;
}

/** A formula as a tree: { type: "sum", terms: [{ sign, node }] }, { type: "prod", factors: [{ pow, node }] }, a ref or a number. */
export function parseFormula(expr, n) {
  const toks = tokens(expr);
  let i = 0;
  const fail = (text) => {
    throw new Error(err(n, text));
  };
  if (!toks.length) fail("the formula after = is empty. Write it as Name = A x B.");
  const primary = () => {
    const t = toks[i++];
    if (!t) fail("the formula ends with a sign. Put a name after it, or remove the sign.");
    if (t.type === "(") {
      const e = sum();
      if (toks[i]?.type !== ")") fail("a bracket is opened and never closed.");
      i++;
      return e;
    }
    if (t.type === "ref" || t.type === "num") return t;
    if (t.type === "op" && i === 1) fail("the formula starts with a sign. Start it with a name, like B - A.");
    if (t.type === "op" && toks[i - 2]?.type === "(") fail("a bracket starts with a sign. Start it with a name, like (B - A).");
    fail(t.type === ")" ? "a bracket is closed that was never opened." : "two signs sit next to each other, with no name between them.");
  };
  const product = () => {
    const factors = [{ pow: 1, node: primary() }];
    while (toks[i]?.type === "op" && (toks[i].v === "*" || toks[i].v === "/")) factors.push({ pow: toks[i++].v === "/" ? -1 : 1, node: primary() });
    return factors.length === 1 ? factors[0].node : { type: "prod", factors };
  };
  function sum() {
    const terms = [{ sign: 1, node: product() }];
    while (toks[i]?.type === "op" && (toks[i].v === "+" || toks[i].v === "-")) terms.push({ sign: toks[i++].v === "-" ? -1 : 1, node: product() });
    return terms.length === 1 ? terms[0].node : { type: "sum", terms };
  }
  const e = sum();
  if (i < toks.length) fail(toks[i].type === ")" ? "a bracket is closed that was never opened." : "the formula has something after its last part that is not a sign.");
  return e;
}

const refsOf = (e) => (e.type === "ref" ? [e] : e.type === "sum" ? e.terms.flatMap((t) => refsOf(t.node)) : e.type === "prod" ? e.factors.flatMap((f) => refsOf(f.node)) : []);

/** A formula back as text, with real signs. */
export function formulaText(e, names = new Map(), top = true) {
  const wrap = (s, yes) => (yes ? `(${s})` : s);
  if (e.type === "num") return e.text;
  if (e.type === "ref") return names.get(e.key) || e.name;
  if (e.type === "sum") {
    const s = e.terms.map((t, i) => `${i ? (t.sign < 0 ? " - " : " + ") : t.sign < 0 ? "-" : ""}${formulaText(t.node, names, false)}`).join("");
    return wrap(s, !top);
  }
  return e.factors.map((f, i) => `${i ? (f.pow < 0 ? " ÷ " : " × ") : f.pow < 0 ? "1 ÷ " : ""}${formulaText(f.node, names, false)}`).join("");
}

/* --------------------------------------------------------------- parse */

/**
 * Reads the indented text into { root, nodes, order, counters }. Throws one
 * readable error naming the lines when the tree does not hold together.
 */
export function parse(text) {
  const src = String(text ?? "").replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  const rows = [];
  src.split("\n").forEach((raw, i) => {
    const body = raw.trim();
    if (!body || /^(?:#|\/\/)/.test(body)) return;
    rows.push({ n: i + 1, indent: raw.length - raw.trimStart().length, body });
  });
  if (!rows.length) throw new Error("Paste a metric tree first: the north star on the first line as Name = A x B, then each part on its own line, two spaces further in.");

  const problems = [];
  const counters = [];
  const nodes = new Map();
  const order = [];
  const stack = [];
  let root = null;

  for (const r of rows) {
    if (r.body.startsWith("!")) {
      const b = r.body.replace(/^!\s*/, "");
      const at = b.lastIndexOf(":");
      const name = (at >= 0 ? b.slice(0, at) : b).trim();
      const val = at >= 0 ? b.slice(at + 1).trim() : "";
      const read = val ? readValue(val) : null;
      if (!name) problems.push(err(r.n, "a counter-metric needs a name after the !."));
      else if (val && !read) problems.push(err(r.n, notNumber(val, `"${val}" is not a number. Write it like 4.2, 2.1% or $3, or leave the counter-metric without a value.`)));
      else counters.push({ n: r.n, name, key: keyOf(name), value: read ? read.v : NaN, fmt: read ? read.fmt : { kind: "count" } });
      continue;
    }
    let node;
    const eq = r.body.indexOf("=");
    if (eq >= 0) {
      const name = r.body.slice(0, eq).trim();
      node = { n: r.n, name, kind: "formula", src: r.body.slice(eq + 1).trim() };
      if (!name) problems.push(err(r.n, "the formula has no name before the =."));
    } else {
      const at = r.body.lastIndexOf(":");
      const name = (at >= 0 ? r.body.slice(0, at) : r.body).trim();
      const val = at >= 0 ? r.body.slice(at + 1).trim() : "";
      node = { n: r.n, name, kind: "leaf", raw: val };
      if (!name) problems.push(err(r.n, "the line has a value but no name before the colon."));
    }
    node.key = keyOf(node.name);
    node.indent = r.indent;
    node.children = [];
    while (stack.length && stack.at(-1).indent >= r.indent) stack.pop();
    node.parent = stack.at(-1) || null;
    if (!node.parent) {
      if (root) {
        problems.push(err(r.n, `"${node.name}" starts a second tree. A metric tree has one north star at the top: indent this line under the box it belongs to, or delete it.`));
        continue;
      }
      root = node;
    } else node.parent.children.push(node);
    if (node.name && nodes.has(node.key)) {
      problems.push(err(r.n, `"${node.name}" is already on line ${fmt(nodes.get(node.key).n)}. Every box in the tree needs its own name.`));
      continue;
    }
    if (node.name) nodes.set(node.key, node);
    order.push(node);
    stack.push(node);
  }
  if (!root) throw new Error("There is no north star: every line is a comment or a counter-metric. Put the north star on the first line, as Name = A x B.");

  const counterKeys = new Map(counters.map((c) => [c.key, c]));
  for (const node of order) {
    if (node.kind === "formula") {
      try {
        node.expr = parseFormula(node.src, node.n);
      } catch (e) {
        problems.push(e.message);
        continue;
      }
      const refs = refsOf(node.expr);
      const used = new Set();
      for (const ref of refs) {
        if (used.has(ref.key)) continue;
        used.add(ref.key);
        const target = nodes.get(ref.key);
        const hint = /[x*\/×+\-\u2013\u2212]/.test(ref.name) ? " Put a space either side of each sign, like A x B." : "";
        if (ref.key === node.key) problems.push(err(node.n, `"${node.name}" uses itself in its own formula, so the tree loops. A box can only be made of the boxes under it.`));
        else if (!target && counterKeys.has(ref.key)) problems.push(err(node.n, `"${node.name}" uses "${ref.name}", which is a counter-metric (a line that starts with !). Counter-metrics are watched, never part of the maths.`));
        else if (!target) problems.push(err(node.n, `"${node.name}" uses "${ref.name}", which is not in the tree. Add it on its own line, indented under ${node.name}, with a value or a formula.${hint}`));
        else if (isAbove(target, node)) problems.push(err(node.n, `"${node.name}" uses "${target.name}", which sits above it on line ${fmt(target.n)}, so the tree loops back on itself.`));
        else if (target.parent !== node) problems.push(err(node.n, `"${node.name}" uses "${target.name}", but line ${fmt(target.n)} is not indented directly under it. Move it so it sits one level in from ${node.name}.`));
      }
      for (const child of node.children) {
        if (!used.has(child.key)) problems.push(err(child.n, `"${child.name}" sits under "${node.name}", but the formula on line ${fmt(node.n)} does not use it. Add it to the formula or move it out.`));
      }
    } else {
      if (node.children.length) {
        problems.push(
          node.raw
            ? err(node.n, `"${node.name}" has a value and lines under it. Give it a formula instead, like ${node.name} = ${node.children.map((c) => c.name).join(" + ")}, or remove the lines under it.`)
            : err(node.n, `"${node.name}" has lines under it but no formula. Write it as ${node.name} = ${node.children.map((c) => c.name).join(" x ")}.`)
        );
        continue;
      }
      if (!node.raw) {
        problems.push(err(node.n, `"${node.name}" has no value. Write it as ${node.name}: 1,200 (or 12%, $4.50, 3.5k).`));
        continue;
      }
      const read = readValue(node.raw);
      if (!read) {
        problems.push(err(node.n, notNumber(node.raw, `"${node.raw}" is not a number. Write the number alone, like 12,400, 12.4k, 91% or $4.50, and put the unit in the name.`)));
        continue;
      }
      // A 10% rise on a negative number moves it further down, so every bar would read backwards.
      if (read.v < 0) {
        problems.push(err(node.n, `"${node.name}" is below zero. Write it as a positive number and subtract it in the formula above it, like Net = Gross - ${node.name}.`));
        continue;
      }
      node.value = read.v;
      node.fmt = read.fmt;
    }
  }
  for (const c of counters) {
    if (nodes.has(c.key)) problems.push(err(c.n, `"${c.name}" is both a box in the tree and a counter-metric. Give the counter-metric its own name.`));
  }
  if (root && !problems.length && root.kind === "leaf") {
    problems.push(err(root.n, `the north star "${root.name}" has a value but no formula, so there is nothing to break down. Write it as ${root.name} = A x B, with A and B on the lines below it.`));
  }
  if (problems.length) throw new Error(problems.slice(0, 3).join(" ") + (problems.length > 3 ? ` And ${fmt(problems.length - 3)} more.` : ""));
  return { root, nodes, order, counters };
}

function isAbove(target, node) {
  for (let p = node.parent; p; p = p.parent) if (p === target) return true;
  return false;
}

/* ------------------------------------------------------------- compute */

/**
 * Works the tree out from the bottom up. `over` replaces leaf values by key,
 * which is how the 10% test and the what-if are run. Throws on a loop, and on
 * a division by a part that is zero or below zero, naming the line.
 */
export function evaluate(model, over = {}) {
  const memo = new Map();
  const visiting = new Set();
  const val = (key, from) => {
    if (memo.has(key)) return memo.get(key);
    const node = model.nodes.get(key);
    if (!node) throw new Error(err(from.n, `"${from.name}" uses "${key}", which is not in the tree.`));
    if (visiting.has(key)) throw new Error(err(node.n, `"${node.name}" depends on itself, so the tree loops. Every box must be made only of the boxes under it.`));
    visiting.add(key);
    const v = node.kind === "leaf" ? (key in over ? over[key] : node.value) : expr(node.expr, node);
    visiting.delete(key);
    memo.set(key, v);
    return v;
  };
  const label = (e) => (e.type === "ref" ? `"${model.nodes.get(e.key)?.name || e.name}"` : "a part");
  const expr = (e, node) => {
    if (e.type === "num") return e.value;
    if (e.type === "ref") return val(e.key, node);
    if (e.type === "sum") return e.terms.reduce((a, t) => a + t.sign * expr(t.node, node), 0);
    return e.factors.reduce((a, f) => {
      const x = expr(f.node, node);
      if (f.pow > 0) return a * x;
      if (x === 0) throw new Error(err(node.n, `"${node.name}" divides by ${label(f.node)}, which is zero.`));
      if (x < 0) throw new Error(err(node.n, `"${node.name}" divides by ${label(f.node)}, which works out below zero, so every input under it would read the wrong way round. Check the values, or write the tree so what you divide by stays above zero.`));
      return a / x;
    }, 1);
  };
  const root = val(model.root.key, model.root);
  return { root, values: memo };
}

/**
 * Which percentages stop at 100% when they are raised. A value written with %
 * is a share, and cannot pass 100%, when its name says rate, share, conversion,
 * percent, percentage, proportion, margin or retention (or holds a % sign), and
 * does not say growth, expansion, increase, uplift, lift or net retention (net
 * revenue retention, net dollar retention, NRR, NDR): those can pass 100%, so
 * they are raised in full. Ratio is left out on purpose, because a ratio such
 * as LTV to CAC passes 100% too. A percentage that is not a share is raised in
 * full, and the notes say so whenever that takes it past 100%.
 */
const SHARE_WORDS = /\b(?:rates?|shares?|conversions?|percent|percentage|proportions?|margins?|retention)\b|%/i;
const CAN_PASS_100 = /\b(?:growth|expansion|increase|uplift|lift|net (?:revenue |dollar )?retention|nrr|ndr)\b/i;
export const isShare = (x) => x?.fmt?.kind === "pct" && SHARE_WORDS.test(x.name) && !CAN_PASS_100.test(x.name);

const RATE_NAME = /\b(?:rate|share|ratio|conversion|percent|percentage)\b|%/i;

/** The format of a computed box, from the formats of its parts. */
function formatOf(node, model, values) {
  if (node.kind === "leaf") return node.fmt;
  if (node.fmtCalc) return node.fmtCalc;
  const of = (e) => (e.type === "num" ? null : e.type === "ref" ? formatOf(model.nodes.get(e.key), model, values) : exprFmt(e));
  const exprFmt = (e) => {
    if (e.type === "ref" || e.type === "num") return of(e);
    if (e.type === "sum") {
      const fs = e.terms.map((t) => of(t.node)).filter(Boolean);
      if (fs.some((f) => f.kind === "money")) return { kind: "money", cur: fs.find((f) => f.kind === "money").cur };
      if (fs.length && fs.every((f) => f.kind === "pct")) return { kind: "pct" };
      return { kind: "count" };
    }
    const up = e.factors.filter((f) => f.pow > 0).map((f) => of(f.node)).filter(Boolean);
    const down = e.factors.filter((f) => f.pow < 0).map((f) => of(f.node)).filter(Boolean);
    const moneyUp = up.find((f) => f.kind === "money");
    if (moneyUp && !down.some((f) => f.kind === "money")) return { kind: "money", cur: moneyUp.cur };
    if (up.length && up.every((f) => f.kind === "pct") && !down.length) return { kind: "pct" };
    return { kind: "count", ratio: down.length > 0 };
  };
  // A box that is only a number, like Weeks = 52, is a count.
  let f = exprFmt(node.expr) || { kind: "count" };
  const v = values.get(node.key);
  if (f.kind === "count" && RATE_NAME.test(node.name) && v >= 0 && v <= 1) f = { kind: "pct" };
  node.fmtCalc = f;
  return f;
}

/** How a box's parent combines it, for the sign drawn between boxes: a factor, a divisor, a term of a sum, or something more tangled. */
function roleIn(parent, child) {
  const e = parent.expr;
  const has = (x) => refsOf(x).some((r) => r.key === child.key);
  if (!e) return { kind: "none" };
  if (e.type === "ref") return { kind: "factor" };
  if (e.type === "prod") {
    const f = e.factors.find((x) => has(x.node));
    if (f?.node.type === "ref") return { kind: f.pow > 0 ? "factor" : "divisor" };
    return { kind: "mixed" };
  }
  if (e.type === "sum") {
    const t = e.terms.find((x) => has(x.node));
    return { kind: t?.sign < 0 ? "minus" : "term", term: t };
  }
  return { kind: "mixed" };
}

/** The value of one part of a formula, from the boxes already worked out. */
const valueOf = (e, values) =>
  e.type === "num"
    ? e.value
    : e.type === "ref"
      ? values.get(e.key)
      : e.type === "sum"
        ? e.terms.reduce((a, t) => a + t.sign * valueOf(t.node, values), 0)
        : e.factors.reduce((a, f) => (f.pow > 0 ? a * valueOf(f.node, values) : a / valueOf(f.node, values)), 1);

/** The steps from a formula down to the one place it uses `key`: each sum it passes (with the term) and each product (with the factor). Null when it uses the key twice. */
function stepsTo(e, key) {
  const holds = (x) => refsOf(x).some((r) => r.key === key);
  if (refsOf(e).filter((r) => r.key === key).length !== 1) return null;
  const steps = [];
  for (let cur = e; cur.type !== "ref"; ) {
    if (cur.type === "sum") {
      const term = cur.terms.find((t) => holds(t.node));
      steps.push({ kind: "sum", expr: cur, term });
      cur = term.node;
    } else {
      const factor = cur.factors.find((f) => holds(f.node));
      steps.push({ kind: "prod", expr: cur, factor });
      cur = factor.node;
    }
  }
  return steps;
}

/**
 * How a leaf reaches the north star, which is what explains its bar.
 *   weight  the north star's elasticity to it: 1 through a factor, -1 through
 *           a divisor, and the term's share (minus for a part taken away)
 *           through a sum, multiplied all the way up. For small changes the
 *           what-if moves the north star by weight times the change.
 *   linear  no division on the way up and used once, so the 10% bar is
 *           exactly 10% times the weight (unless the share stops at 100%).
 *   pure    it multiplies straight up: no sum and no division on the way.
 *   divisor it divides straight up: products only, with one division.
 *   above   the first box above it whose formula is a sum, and the share the
 *           term holding the leaf has of that sum.
 */
function pathOf(leaf, model, values) {
  const names = new Map([...model.nodes].map(([k, n]) => [k, n.name]));
  let child = leaf;
  let weight = 1;
  let sums = 0;
  let divs = 0;
  let above = null;
  for (let p = leaf.parent; p; p = p.parent) {
    const steps = stepsTo(p.expr, child.key);
    if (!steps) return { above, weight: NaN, linear: false, pure: false, divisor: false };
    for (const s of steps.reverse()) {
      if (s.kind === "prod") {
        if (s.factor.pow < 0) {
          weight = -weight;
          divs++;
        }
        continue;
      }
      sums++;
      const total = valueOf(s.expr, values);
      const part = valueOf(s.term.node, values);
      const share = total ? part / total : NaN;
      weight *= s.term.sign * share;
      if (!above && s.expr === p.expr) {
        const t = s.term.node;
        const label = t.type === "ref" ? names.get(t.key) : formulaText(t, names);
        above = { sum: p, label, termKey: t.type === "ref" ? t.key : label, box: t.type === "ref", own: t.type === "ref" && t.key === leaf.key, share, part, total, minus: s.term.sign < 0 };
      }
    }
    child = p;
  }
  return { above, weight, linear: divs === 0, pure: sums === 0 && divs === 0, divisor: sums === 0 && divs === 1 };
}

/** One what-if: change one input by `change` percent and work the north star out again. */
export function whatIf(model, base, key, change) {
  const leaf = model.nodes.get(keyOf(key));
  if (!leaf || leaf.kind !== "leaf") return null;
  const c = Number.isFinite(change) ? change : 0;
  let to = leaf.value * (1 + c / 100);
  let capped = false;
  let floored = false;
  if (isShare(leaf) && leaf.value <= 1 && to > 1) {
    to = 1;
    capped = true;
  }
  if (leaf.value >= 0 && to < 0) {
    to = 0;
    floored = true;
  }
  const over = leaf.fmt.kind === "pct" && !isShare(leaf) && leaf.value <= 1 && to > 1;
  const w = { key: leaf.key, name: leaf.name, change: c, from: leaf.value, to, capped, floored, over, rootFrom: base };
  try {
    const rootTo = evaluate(model, { [leaf.key]: to }).root;
    return { ...w, rootTo, delta: (rootTo - base) / Math.abs(base) };
  } catch {
    return { ...w, rootTo: NaN, delta: NaN, error: `A ${showChange(c)} change in ${leaf.name} would make a number the tree divides by zero or less, so ${model.root.name} cannot be worked out.` };
  }
}

/** Two bars tie when they print the same, to 0.1 points. */
const same = (a, b) => Number.isFinite(a.effect) && Number.isFinite(b.effect) && Math.round(a.effect * 1000) === Math.round(b.effect * 1000);

/**
 * The tree's values, each input's 10% effect on the north star, and one
 * what-if. opts: { wiLeaf: name, wiChange: percent }.
 */
export function compute(model, opts = {}) {
  const base = evaluate(model);
  const rootV = base.root;
  if (!Number.isFinite(rootV)) throw new Error(err(model.root.n, `"${model.root.name}" does not work out to a number. Check the values under it.`));
  for (const node of model.order) formatOf(node, model, base.values);
  if (rootV < 0) throw new Error(err(model.root.n, `"${model.root.name}" works out below zero, to ${show(rootV, model.root.fmtCalc)}. A north star counts value delivered, so it should be above zero. Check the signs and values under it.`));
  if (rootV === 0) throw new Error(err(model.root.n, `"${model.root.name}" works out to zero, so a change in it cannot be read as a percentage. Check for an input at zero, or for parts that cancel each other out.`));
  const leaves = model.order.filter((n) => n.kind === "leaf");
  if (!leaves.length) throw new Error(err(model.root.n, `"${model.root.name}" has no inputs to test, because its formulas hold only numbers. Put the parts it is made of on the lines under it, with values, like Customers: 1,200.`));

  const levers = leaves.map((leaf, i) => {
    const share = isShare(leaf);
    let raised = leaf.value * 1.1;
    let capped = false;
    if (share && leaf.value <= 1 && raised > 1) {
      raised = 1;
      capped = true;
    }
    // A percentage that is not named as a share goes past 100%, and the notes say so.
    const over = leaf.fmt.kind === "pct" && !share && leaf.value <= 1 && raised > 1;
    let effect = NaN;
    try {
      effect = (evaluate(model, { [leaf.key]: raised }).root - rootV) / Math.abs(rootV);
    } catch {
      effect = NaN;
    }
    const headroom = share && leaf.value > 0 && leaf.value <= 1 ? 1 / leaf.value - 1 : NaN;
    // perTen is the 10% effect per 1% raised: 1 for a factor, 0.909 for a divisor. The true elasticity is `weight`.
    return { key: leaf.key, name: leaf.name, n: leaf.n, i, value: leaf.value, fmt: leaf.fmt, effect, perTen: effect / 0.1, capped, over, headroom, ...pathOf(leaf, model, base.values) };
  });
  // Ranked by size, so a divisor that takes 9.1% off outranks a part that adds 9.0%. Rounded first, so inputs that tie keep the order they were written in.
  const size = (l) => (Number.isFinite(l.effect) ? Math.round(Math.abs(l.effect) * 1e9) : -1);
  const ranked = [...levers].sort((a, b) => size(b) - size(a) || a.i - b.i);
  const lead = ranked[0];
  const top = Number.isFinite(lead.effect) ? ranked.filter((l) => same(l, lead)) : [lead];
  // The smallest levers are the smallest that can move: an input at zero cannot.
  const movable = ranked.filter((l) => Number.isFinite(l.effect) && l.value !== 0);
  const last = movable.at(-1);
  const bottom = last ? movable.filter((l) => same(l, last) && !top.includes(l)) : [];

  const wiKey = opts.wiLeaf && model.nodes.get(keyOf(opts.wiLeaf))?.kind === "leaf" ? keyOf(opts.wiLeaf) : lead.key;
  const wiChange = Number.isFinite(Number(opts.wiChange)) && opts.wiChange !== "" && opts.wiChange != null ? Number(opts.wiChange) : 10;
  const wi = whatIf(model, rootV, wiKey, wiChange);

  return { model, root: model.root, rootV, values: base.values, leaves, levers: ranked, top, bottom, whatIf: wi, counters: model.counters };
}

/* -------------------------------------------------------------- output */

const listOf = (items, last = "and") => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`);
const eff = (x) => signed(x * 100, 1, "%");
const upper1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function opSign(parent, child) {
  // A formula that mixes signs on one line, like A x B + C, has no single sign
  // per box; its box prints the formula instead.
  if (!simple(parent.expr)) return "";
  const role = roleIn(parent, child);
  const first = parent.children[0] === child;
  if (role.kind === "factor") return first ? "" : "×";
  if (role.kind === "divisor") return "÷";
  if (role.kind === "term") return first ? "" : "+";
  if (role.kind === "minus") return "-";
  return "";
}

const simple = (e) => e.type === "ref" || (e.type === "prod" && e.factors.every((f) => f.node.type === "ref")) || (e.type === "sum" && e.terms.every((t) => t.node.type === "ref"));

function box(node, r, depth) {
  const v = r.values.get(node.key);
  const isTop = r.top.some((l) => l.key === node.key);
  const f = node.kind === "leaf" ? node.fmt : node.fmtCalc;
  const formula = node.kind === "formula" && !simple(node.expr) ? `<small class="mt-f">= ${esc(formulaText(node.expr, new Map([...r.model.nodes].map(([k, n]) => [k, n.name]))))}</small>` : "";
  return `<div class="mt-box${depth === 0 ? " is-root" : ""}${node.kind === "leaf" ? " is-leaf" : ""}${isTop ? " is-top" : ""}">
      <span class="mt-name">${esc(node.name)}</span><b class="mt-val">${esc(show(v, f))}</b>${formula}
    </div>`;
}

function branch(node, r, depth) {
  const kids = node.children.length
    ? `<ul>${node.children
        .map((c) => {
          const s = opSign(node, c);
          return `<li>${s ? `<span class="mt-op" aria-hidden="true">${s}</span>` : ""}${branch(c, r, depth + 1)}</li>`;
        })
        .join("")}</ul>`
    : "";
  return box(node, r, depth) + kids;
}

/** The what-if as plain text. */
export function whatIfLine(r) {
  const w = r.whatIf;
  if (!w) return "Pick an input to try a change.";
  if (w.error) return w.error;
  const leaf = r.model.nodes.get(w.key);
  const to = show(w.to, toFmt(leaf.fmt, w.to));
  const top = `${r.root.name} goes from ${show(w.rootFrom, r.root.fmtCalc)} to ${show(w.rootTo, r.root.fmtCalc)}, ${eff(w.delta)}.`;
  let s = w.capped
    ? `${w.name} is a share, so a ${showChange(w.change)} change stops at 100%: it goes from ${show(w.from, leaf.fmt)} to ${to}, a rise of ${pct(w.to / w.from - 1, 1)}. ${top}`
    : `If ${w.name} goes from ${show(w.from, leaf.fmt)} to ${to} (${showChange(w.change)}), ${top}`;
  if (w.over) s += CAN_PASS_100.test(w.name) ? ` ${w.name} can pass 100%, so it is not stopped there.` : ` ${w.name} is not named as a rate or share, so it is not stopped at 100%.`;
  if (w.floored) s += ` ${w.name} cannot go below zero.`;
  if (w.from === 0) s += ` ${w.name} is zero, so a percentage change cannot move it.`;
  return s;
}

const whatIfText = (r) => esc(whatIfLine(r));

/** "adds 10.0% to" or "takes 9.1% off", for a change in the north star. */
const moves = (e) => (e >= 0 ? `adds ${fmt(e * 100, 1)}% to` : `takes ${fmt(-e * 100, 1)}% off`);

/** "13% of Active customers", or "125% the size of Net revenue, and it is taken away" when the part is not a plain share. */
function sizeOf(a) {
  const p = pct(a.share, 0);
  if (a.share <= 1 && !a.minus) return `${p} of ${a.sum.name}`;
  return `${p} the size of ${a.sum.name}${a.minus ? ", and it is taken away" : ""}`;
}

/**
 * Why one lever, or a group of levers with the same bar, moves the north star
 * by what it does: the share of the sum it sits in, and, when a sum higher up
 * shrinks it again, what it accounts for at the top. Empty when no share backs
 * the bar, so the verdict never names a share that does not explain it.
 */
function shareOf(ls, root) {
  const a = ls[0].above;
  if (!a || !(a.total > 0) || !(a.part > 0) || !Number.isFinite(a.share)) return "";
  if (!ls.every((l) => l.above && l.above.sum === a.sum)) return "";
  const many = ls.length > 1;
  let s;
  if (ls.every((l) => l.above.own)) {
    // Each lever is its own part of the sum, so it only reads as one sentence when the parts are the same size.
    if (!ls.every((l) => pct(l.above.share, 0) === pct(a.share, 0) && l.above.minus === a.minus)) return "";
    s = `${many ? "each is" : "it is"} ${sizeOf(a)}`;
  } else if (ls.every((l) => !l.above.own && l.above.termKey === a.termKey)) {
    const verb = a.box ? (many ? "they feed" : "it feeds") : many ? "they sit in" : "it sits in";
    s = `${verb} ${a.label}, which is ${sizeOf(a)}`;
  } else return "";
  const w = ls[0].weight;
  if (ls.every((l) => l.linear && pct(l.weight, 0) === pct(w, 0)) && w > 0 && pct(w, 0) !== pct(a.share, 0)) s += `, so ${many ? "each accounts" : "it accounts"} for ${pct(w, 0)} of ${root}`;
  return s;
}

/** The verdict, as plain text: which input moves the north star most, why, and what to do. */
export function readText(r) {
  const root = r.root.name;
  const lead = r.top[0];
  const out = [];
  if (!Number.isFinite(lead.effect)) return `No input moves ${root} when it is raised by 10%. Check the formulas.`;
  const inTop = (l) => r.top.some((t) => t.key === l.key);
  const many = r.top.length > 1;
  const names = listOf(r.top.map((l) => l.name));
  const either = r.top.length === 2 ? "either" : "any one of them";
  const capped = r.top.filter((l) => l.capped);
  const groupOf = (ls) => (ls.length ? ls.filter((l) => same(l, ls[0])) : []);
  let tightSkip = null;
  let named = [];

  if (lead.effect < 0) {
    out.push(`${names} ${many ? "move" : "moves"} ${root} the most, in the wrong direction: a 10% rise${many ? ` in ${either}` : ""} ${moves(lead.effect)} it, so the work is to bring ${many ? "them" : lead.name} down.`);
    const best = groupOf(r.levers.filter((l) => l.effect > 0));
    if (best.length) out.push(`If bringing ${many ? "them" : lead.name} down is not the aim, the ${best.length > 1 ? "inputs that add" : "input that adds"} most when raised ${best.length > 1 ? "are" : "is"} ${listOf(best.map((l) => l.name))}: ${eff(best[0].effect)}${best.length > 1 ? " each" : ""} for a 10% rise.`);
  } else if (capped.length === r.top.length) {
    // The top of the 10% test is a share that only gets there by reaching 100%, which page.md warns against pushing.
    const nx = groupOf(r.levers.filter((l) => !inTop(l) && l.effect > 0));
    const why = nx.length ? shareOf(nx, root) : "";
    const next = nx.length ? ` The next ${nx.length > 1 ? "inputs" : "input"}, ${listOf(nx.map((l) => l.name))}, ${nx.length > 1 ? "add" : "adds"} ${fmt(nx[0].effect * 100, 1)}%${nx.length > 1 ? " each" : ""} to it for a 10% rise${why ? `: ${why}` : ""}.` : "";
    named = nx;
    if (many) out.push(`${names} top the 10% test at ${eff(lead.effect)} each, but only by reaching 100%, which a share rarely does.${next}`);
    else {
      out.push(`${lead.name} tops the 10% test at ${eff(lead.effect)}, but only by going from ${show(lead.value, lead.fmt)} to 100%, which a share rarely does.${next}`);
      tightSkip = lead.key;
    }
  } else if (many) {
    out.push(`${names} move ${root} the most: a 10% rise in ${either} ${moves(lead.effect)} it.`);
    if (capped.length) out.push(`${listOf(capped.map((l) => l.name))} ${capped.length > 1 ? "are shares that get" : "is a share that gets"} there only by reaching 100%.`);
    else if (r.top.every((l) => l.pure)) out.push("They multiply, so a 10% gain in one is worth exactly the same as a 10% gain in another.");
    else {
      const s = shareOf(r.top, root);
      if (s) out.push(`${upper1(s)}.`);
    }
    out.push("Work on the one your team can move by 10% soonest.");
  } else {
    out.push(`${lead.name} is the biggest lever for a 10% rise: it ${moves(lead.effect)} ${root}, more than any other input.`);
    if (lead.pure) out.push("It multiplies straight through to the north star, so every 1% there is 1% at the top.");
    else {
      const s = shareOf([lead], root);
      if (s) out.push(`${upper1(s)}.`);
    }
    out.push("Work on it if your team can move it by 10% as readily as the others.");
  }
  // Shares near 100% have little left to give, the fullest first; shares far from it have room.
  const tight = r.levers.filter((l) => Number.isFinite(l.headroom) && l.headroom < 0.25 && l.key !== tightSkip).sort((a, b) => a.headroom - b.headroom || a.i - b.i);
  for (const l of tight.slice(0, 2)) out.push(l.headroom > 0 ? `${l.name} is already ${show(l.value, l.fmt)}, so it can rise only ${pct(l.headroom, 1)} before it reaches 100%.` : `${l.name} is already 100%, so it has no room to rise.`);
  const roomy = r.levers.filter((l) => isShare(l) && l.effect > 0 && l.value > 0 && l.value < 0.5).sort((a, b) => a.value - b.value || a.i - b.i)[0];
  if (roomy && inTop(roomy) && tight.length) out.push(`${roomy.name} is at ${show(roomy.value, roomy.fmt)}, with far more room to grow.`);
  // The smallest levers, and why: an added input matters by its share.
  const b = r.bottom;
  const sameSet = (x, y) => x.length === y.length && x.every((l) => y.includes(l));
  if (b.length && !sameSet(b, named)) {
    const where = shareOf(b, root);
    if (where) out.push(`The smallest ${b.length > 1 ? "levers are" : "lever is"} ${listOf(b.map((l) => l.name))} (${eff(b[0].effect)}${b.length > 1 ? " each" : ""} for a 10% rise): ${where}.`);
  }
  const zeros = r.levers.filter((l) => l.value === 0);
  if (zeros.length) out.push(`${listOf(zeros.map((l) => l.name))} ${zeros.length > 1 ? "are" : "is"} zero, so a percentage change cannot move ${zeros.length > 1 ? "them" : "it"}.`);
  const broken = r.levers.filter((l) => !Number.isFinite(l.effect));
  if (broken.length) out.push(`A 10% rise in ${listOf(broken.map((l) => l.name), "or")} would make a number the tree divides by zero or less, so ${broken.length > 1 ? "they have" : "it has"} no bar.`);
  if (roomy && !inTop(roomy)) out.push(`${roomy.name} is only ${show(roomy.value, roomy.fmt)}, though, so it can move far more than 10%: try a bigger change in the what-if.`);
  return out.join(" ");
}

function watchList(r) {
  const own = [
    ...r.levers
      .filter((l) => l.capped)
      .map((l) =>
        l.value >= 1
          ? `${l.name} is a share already at 100%, so the 10% test cannot raise it, and its bar is zero.`
          : `${l.name} is a share, so the 10% test stops it at 100%: its bar shows a ${pct(l.headroom, 1)} rise, from ${show(l.value, l.fmt)} to 100%, not a 10% one.`
      ),
    ...r.levers
      .filter((l) => l.over)
      .map((l) =>
        CAN_PASS_100.test(l.name)
          ? `${l.name} can pass 100%, so the 10% test raised it in full, to ${show(l.value * 1.1, l.fmt)}.`
          : `${l.name} is written in % but its name does not say rate, share, conversion or retention, so the 10% test raised it past 100%, to ${show(l.value * 1.1, l.fmt)}. If it cannot pass 100%, put rate or share in its name.`
      ),
  ];
  return [
    ...own,
    "A north star should capture the value customers get from the product and lead revenue, not be revenue. Amplitude's guide to the north star metric puts three to five inputs under it, each one a team can move directly.",
    "Every input should be something one team can move this quarter. If nobody owns a box, break it down until someone does.",
    r.counters.length
      ? `Watch the counter-metrics while you push: ${listOf(r.counters.map((c) => c.name))}. A gain that moves one of them the wrong way is borrowed, not earned.`
      : "There are no counter-metrics. Add a line or two that start with ! for what a push on the inputs could break.",
    "The 10% test moves one input and holds the others still. Real inputs move together (a push for new customers can lower the average customer's orders for a while), so read the bars as a ranking, not a forecast.",
    "The tree holds formulas only: parts that multiply or add up exactly. An influence you believe in but cannot write as a formula belongs in a test, not in the maths.",
  ];
}

export function render(r) {
  const names = r.top.map((l) => l.name);
  const formulas = r.model.order.length - r.leaves.length;
  const stats = statRow([
    { k: "North star", v: esc(show(r.rootV, r.root.fmtCalc)), sub: esc(r.root.name), tone: "c" },
    { k: "Inputs", v: fmt(r.leaves.length), sub: `${fmt(r.root.children.length)} under the north star, ${plural(formulas, "formula", "formulas")}, ${plural(r.counters.length, "counter-metric", "counter-metrics")}` },
    {
      k: "Moves it most",
      v: `<span class="mt-lever">${esc(names[0])}</span>`,
      sub: `${esc(eff(r.top[0].effect))} for a 10% rise${r.top[0].capped ? ", capped at 100%" : ""}${names.length > 1 ? `, tied with ${fmt(names.length - 1)} more` : ""}`,
    },
  ]);
  const tree = `<figure class="pfig mt-fig">
      <h4 class="mt-h">The tree</h4>
      <div class="mt-tree">${branch(r.root, r, 0)}</div>
      <figcaption>Each box is worked out from the boxes under it. The outlined ${r.top.length > 1 ? "boxes move" : "box moves"} the north star the most.</figcaption>
    </figure>`;
  // An input whose 10% rise breaks a division has no bar; the verdict says why.
  const bars = barRows(
    r.levers
      .filter((l) => Number.isFinite(l.effect))
      .map((l) => ({
        label: esc(l.name),
        value: l.effect * 100,
        tone: l.effect < 0 ? "bad" : r.top.includes(l) ? "c" : "muted",
        note: l.capped ? "capped at 100%" : l.over ? "past 100%" : "",
      })),
    { fmtV: (v) => signed(v, 1, "%") }
  );
  const caption = ["Each bar raises one input by 10% and holds the rest."];
  if (r.levers.some((l) => l.pure)) caption.push(`An input that multiplies into the north star moves it the full 10%${r.levers.some((l) => l.pure && l.capped) ? ", unless it is a share that stops at 100%" : ""}.`);
  if (r.levers.some((l) => l.divisor)) caption.push("An input you divide by takes about 9.1% off the north star.");
  if (r.levers.some((l) => l.above)) caption.push("An input that is added in moves the north star by its share of the sum, so a part that is 13% of its sum moves it about 1.3%.");
  const sens = `<figure class="pfig mt-fig">
      <h4 class="mt-h">What a 10% rise in each input does to ${esc(r.root.name)}</h4>
      ${bars}
      <figcaption>${esc(caption.join(" "))}</figcaption>
    </figure>`;
  const wiLeaf = r.whatIf?.key || r.levers[0].key;
  const wi = `<div class="mt-wi" data-mt-wi>
      <h4 class="mt-h">What if</h4>
      <div class="mt-wi-in">
        ${select("wiLeaf", "Input", wiLeaf, r.leaves.map((l) => [l.key, l.name]))}
        ${field("wiChange", "Change", r.whatIf ? r.whatIf.change : 10, { step: "any", suffix: "%" })}
      </div>
      <p class="mt-wi-out" data-mt-wi-out aria-live="polite">${whatIfText(r)}</p>
    </div>`;
  const counters = r.counters.length
    ? `<div class="mt-counters">
        <h4 class="mt-h">Counter-metrics, watched and kept out of the maths</h4>
        <ul>${r.counters.map((c) => `<li><span>${esc(c.name)}</span>${Number.isFinite(c.value) ? `<b>${esc(show(c.value, c.fmt))}</b>` : ""}</li>`).join("")}</ul>
      </div>`
    : "";
  return `
    ${stats}
    ${tree}
    ${sens}
    ${wi}
    ${counters}
    ${verdict(esc(readText(r)), "c", "Where to work")}
    ${notes(watchList(r).map(esc))}`;
}

function treeLines(node, r, depth = 0) {
  const v = show(r.values.get(node.key), node.kind === "leaf" ? node.fmt : node.fmtCalc);
  const names = new Map([...r.model.nodes].map(([k, n]) => [k, n.name]));
  const line = `${"  ".repeat(depth)}${node.name}: ${v}${node.kind === "formula" ? ` = ${formulaText(node.expr, names)}` : ""}`;
  return [line, ...node.children.flatMap((c) => treeLines(c, r, depth + 1))];
}

export function summary(r) {
  const lines = [`Metric tree: ${r.root.name} = ${show(r.rootV, r.root.fmtCalc)}`, "", ...treeLines(r.root, r), "", "What a 10% rise in each input does to the north star:"];
  for (const l of r.levers) {
    const note = l.capped ? " (a share, capped at 100%)" : l.over ? " (raised past 100%)" : "";
    lines.push(`- ${l.name}: ${Number.isFinite(l.effect) ? eff(l.effect) : "no bar, because a 10% rise would make a number the tree divides by zero or less"}${note}`);
  }
  const w = r.whatIf;
  if (w && !w.error) {
    const leaf = r.model.nodes.get(w.key);
    lines.push("", `What if: ${w.name} ${showChange(w.change)}, from ${show(w.from, leaf.fmt)} to ${show(w.to, toFmt(leaf.fmt, w.to))}${w.capped ? " (a share, so it stops at 100%)" : ""}. The north star goes from ${show(w.rootFrom, r.root.fmtCalc)} to ${show(w.rootTo, r.root.fmtCalc)}, ${eff(w.delta)}.`);
  }
  if (r.counters.length) lines.push("", `Counter-metrics (watched, not in the maths): ${r.counters.map((c) => `${c.name}${Number.isFinite(c.value) ? ` ${show(c.value, c.fmt)}` : ""}`).join("; ")}.`);
  lines.push("", `Where to work: ${readText(r)}`, "", "Made with the metric tree play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* --------------------------------------------------------------- mount */

export const TEMPLATE = {
  name: "metric-tree-template.txt",
  text: `# A metric tree: the north star on the first line, then what it is made of.
# Indent each part two spaces under the line it belongs to.
# A formula: Name = A x B (or + - /). A value: Name: 1,200 (or 12%, $4.50, 3.5k).
# Lines that start with ! are counter-metrics: watched, never in the maths.
Weekly active customers = Customers x Weekly active rate
  Customers = Returning customers + New customers
    Returning customers: 8,000
    New customers: 2,000
  Weekly active rate: 40%
! Support contacts per 100 customers: 3`,
};

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || ""), d.controls || {});
}

export function mount(root) {
  // The what-if lives beside the chart, so its state is kept here and handed
  // to compute() through readControls on every run.
  const state = { wiLeaf: null, wiChange: 10 };
  const wb = mountWorkbench(root, {
    data: pageData(root),
    inputLabel: "Your metric tree",
    inputHelp:
      "One box per line. A formula: Name = A x B (or + - / and brackets). A value: Name: 12,400 (or 91%, $4.50, 3.5k), zero or above. Indent each part two spaces under the formula that uses it. A % whose name says rate, share, conversion or retention stops at 100% when it is raised; one whose name says growth or net revenue retention can pass 100%. Lines that start with ! are counter-metrics; lines that start with # are comments.",
    template: TEMPLATE,
    rows: 12,
    ownBrief: "Write your own north star and what it is made of, or start from the template. Two spaces in for each level.",
    controls: (values) => {
      state.wiLeaf = values?.wiLeaf ?? null;
      state.wiChange = values?.wiChange ?? 10;
      return "";
    },
    readControls: () => ({ ...state }),
    ownControls: { wiLeaf: null, wiChange: 10 },
    parse,
    compute,
    render,
    summary,
    after(out, result) {
      const boxEl = out.querySelector("[data-mt-wi]");
      if (!boxEl) return;
      const update = () => {
        const leaf = boxEl.querySelector('[name="wiLeaf"]').value;
        const change = num(boxEl.querySelector('[name="wiChange"]').value);
        state.wiLeaf = leaf;
        state.wiChange = Number.isFinite(change) ? change : 0;
        result.whatIf = whatIf(result.model, result.rootV, leaf, state.wiChange);
        boxEl.querySelector("[data-mt-wi-out]").innerHTML = whatIfText(result);
      };
      boxEl.addEventListener("input", update);
      boxEl.addEventListener("change", update);
    },
  });
  return wb;
}

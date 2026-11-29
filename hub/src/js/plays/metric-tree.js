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
// and the tree can never disagree. Everything here is arithmetic on what was
// typed, and metric-tree.test.mjs pins it to values worked out by hand.

import { mountWorkbench, pageData, statRow, barRows, verdict, notes, field, select, fmt, pct, money, signed, num, esc } from "./_lib.js";

const keyOf = (name) => String(name).toLowerCase().replace(/\s+/g, " ").trim();
const err = (n, text) => `Line ${fmt(n)}: ${text}`;

/* -------------------------------------------------------------- values */

/** "12,400" or "91%" or "$4.50" or "3.5k" to { v, fmt }, or null when it is not a number. */
export function readValue(raw) {
  const t = String(raw).trim();
  if (!/^[-+]?\s*[$£€]?\s*(?:\d[\d,]*(?:\.\d+)?|\.\d+)\s*[%kKmM]?$/.test(t)) return null;
  const v = num(t);
  if (!Number.isFinite(v)) return null;
  const kind = /%$/.test(t) ? "pct" : /[$£€]/.test(t) ? "money" : "count";
  const cur = (/[$£€]/.exec(t) || ["$"])[0];
  const dec = /\.(\d+)/.exec(t);
  const dp = /[kKmM]$/.test(t) ? 0 : dec ? dec[1].length : 0;
  return { v, fmt: { kind, dp, cur } };
}

/** A value as the reader would write it: 52,400 or 91.0% or $4.50. */
export function show(v, f = { kind: "count" }) {
  if (!Number.isFinite(v)) return "n/a";
  if (f.kind === "pct") return pct(v, 1);
  if (f.kind === "money") return money(v, Math.abs(v) >= 1000 ? 0 : 2, f.cur || "$");
  const dp = f.dp != null ? f.dp : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  return fmt(v, dp);
}

/* ------------------------------------------------------------ formulas */

const NUMBER_TOKEN = /^[$£€]?\d[\d,]*(?:\.\d+)?[%kKmM]?$|^\.\d+$/;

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
    } else if ((ch === "x" || ch === "X" || ch === "-" || ch === "/" || ch === "÷") && spaced) {
      flush();
      out.push({ type: "op", v: ch === "-" ? "-" : ch === "/" || ch === "÷" ? "/" : "*" });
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
      else if (val && !read) problems.push(err(r.n, `"${val}" is not a number. Write it like 4.2, 2.1% or $3, or leave the counter-metric without a value.`));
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
        const hint = /[x*\/×+-]/.test(ref.name) ? " Put a space either side of each sign, like A x B." : "";
        if (ref.key === node.key) problems.push(err(node.n, `"${node.name}" uses itself in its own formula, so the tree loops. A box can only be made of the boxes under it.`));
        else if (counterKeys.has(ref.key)) problems.push(err(node.n, `"${node.name}" uses "${ref.name}", which is a counter-metric (a line that starts with !). Counter-metrics are watched, never part of the maths.`));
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
        problems.push(err(node.n, `"${node.raw}" is not a number. Write the number alone, like 12,400, 12.4k, 91% or $4.50, and put the unit in the name.`));
        continue;
      }
      node.value = read.v;
      node.fmt = read.fmt;
    }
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
 * which is how the 10% test and the what-if are run. Throws on a loop or on a
 * division by zero, naming the line.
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
      return a / x;
    }, 1);
  };
  const root = val(model.root.key, model.root);
  return { root, values: memo };
}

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
  let f = exprFmt(node.expr);
  const v = values.get(node.key);
  if (f.kind === "count" && RATE_NAME.test(node.name) && v >= 0 && v <= 1) f = { kind: "pct" };
  node.fmtCalc = f;
  return f;
}

/** How a box's parent combines it: a factor, a divisor, a term of a sum, or something more tangled. */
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

/** The share a box's branch has of the first sum above it, for explaining its 10% effect. */
function sumAbove(leaf, model, values) {
  let child = leaf;
  for (let p = leaf.parent; p; p = p.parent) {
    const role = roleIn(p, child);
    if (role.kind === "term" || role.kind === "minus") {
      const total = values.get(p.key);
      const part = values.get(child.key);
      return { sum: p, part: child, share: total ? part / total : NaN };
    }
    child = p;
  }
  return null;
}

/** One what-if: change one input by `change` percent and work the north star out again. */
export function whatIf(model, base, key, change) {
  const leaf = model.nodes.get(keyOf(key));
  if (!leaf || leaf.kind !== "leaf") return null;
  const c = Number.isFinite(change) ? change : 0;
  let to = leaf.value * (1 + c / 100);
  let capped = false;
  let floored = false;
  if (leaf.fmt.kind === "pct" && leaf.value <= 1 && to > 1) {
    to = 1;
    capped = true;
  }
  if (leaf.value >= 0 && to < 0) {
    to = 0;
    floored = true;
  }
  let rootTo;
  try {
    rootTo = evaluate(model, { [leaf.key]: to }).root;
  } catch (e) {
    return { key: leaf.key, name: leaf.name, change: c, from: leaf.value, to, capped, floored, rootFrom: base, rootTo: NaN, delta: NaN, error: e.message };
  }
  return { key: leaf.key, name: leaf.name, change: c, from: leaf.value, to, capped, floored, rootFrom: base, rootTo, delta: (rootTo - base) / Math.abs(base) };
}

/**
 * The tree's values, each input's 10% effect on the north star, and one
 * what-if. opts: { wiLeaf: name, wiChange: percent }.
 */
export function compute(model, opts = {}) {
  const base = evaluate(model);
  const rootV = base.root;
  if (!Number.isFinite(rootV)) throw new Error(err(model.root.n, `"${model.root.name}" does not work out to a number. Check the values under it.`));
  if (rootV === 0) throw new Error(err(model.root.n, `"${model.root.name}" works out to zero, so a change in it cannot be read as a percentage. An input at zero in a product makes the whole tree zero.`));
  for (const node of model.order) formatOf(node, model, base.values);

  const leaves = model.order.filter((n) => n.kind === "leaf");
  const levers = leaves.map((leaf, i) => {
    let raised = leaf.value * 1.1;
    let capped = false;
    if (leaf.fmt.kind === "pct" && leaf.value <= 1 && raised > 1) {
      raised = 1;
      capped = true;
    }
    let effect = NaN;
    try {
      effect = (evaluate(model, { [leaf.key]: raised }).root - rootV) / Math.abs(rootV);
    } catch {
      effect = NaN;
    }
    const headroom = leaf.fmt.kind === "pct" && leaf.value > 0 && leaf.value <= 1 ? 1 / leaf.value - 1 : NaN;
    return { key: leaf.key, name: leaf.name, n: leaf.n, i, value: leaf.value, fmt: leaf.fmt, effect, elasticity: effect / 0.1, capped, headroom, above: sumAbove(leaf, model, base.values) };
  });
  // Rounded before sorting, so inputs that tie (two factors of one product) keep the order they were written in.
  const size = (l) => (Number.isFinite(l.effect) ? Math.round(Math.abs(l.effect) * 1e9) : -1);
  const ranked = [...levers].sort((a, b) => size(b) - size(a) || a.i - b.i);
  const lead = ranked[0];
  const same = (a, b) => Number.isFinite(a.effect) && Number.isFinite(b.effect) && Math.abs(a.effect - b.effect) < 5e-4;
  const top = ranked.filter((l) => same(l, lead));
  const last = ranked.at(-1);
  const bottom = ranked.length > top.length ? ranked.filter((l) => same(l, last) && !top.includes(l)) : [];

  const wiKey = opts.wiLeaf && model.nodes.get(keyOf(opts.wiLeaf))?.kind === "leaf" ? keyOf(opts.wiLeaf) : lead.key;
  const wiChange = Number.isFinite(Number(opts.wiChange)) && opts.wiChange !== "" && opts.wiChange != null ? Number(opts.wiChange) : 10;
  const wi = whatIf(model, rootV, wiKey, wiChange);

  return { model, root: model.root, rootV, values: base.values, leaves, levers: ranked, top, bottom, whatIf: wi, counters: model.counters };
}

/* -------------------------------------------------------------- output */

const listOf = (items, last = "and") => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`);
const eff = (x) => signed(x * 100, 1, "%");

function opSign(parent, child) {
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

function whatIfText(r) {
  const w = r.whatIf;
  if (!w) return "Pick an input to try a change.";
  const leaf = r.model.nodes.get(w.key);
  if (w.error) return esc(w.error);
  let s = `If ${w.name} goes from ${show(w.from, leaf.fmt)} to ${show(w.to, leaf.fmt)} (${signed(w.change, 0, "%")}), ${r.root.name} goes from ${show(w.rootFrom, r.root.fmtCalc)} to ${show(w.rootTo, r.root.fmtCalc)}, ${eff(w.delta)}.`;
  if (w.capped) s += ` ${w.name} is a share, so it stops at 100%.`;
  if (w.floored) s += ` ${w.name} cannot go below zero.`;
  return esc(s);
}

/** "adds 10.0% to" or "takes 9.1% off", for a change in the north star. */
const moves = (e) => (e >= 0 ? `adds ${fmt(e * 100, 1)}% to` : `takes ${fmt(-e * 100, 1)}% off`);

/** The verdict, as plain text: which input to work on, and why. */
export function readText(r) {
  const root = r.root.name;
  const lead = r.top[0];
  const out = [];
  if (!Number.isFinite(lead.effect)) return `No input moves ${root} when raised by 10%. Check the formulas.`;
  const inTop = (l) => r.top.some((t) => t.key === l.key);
  if (r.top.length > 1) {
    out.push(`${listOf(r.top.map((l) => l.name))} move ${root} the most: a 10% rise in ${r.top.length === 2 ? "either" : "any one of them"} ${moves(lead.effect)} it.`);
    if (r.top.every((l) => Math.abs(l.elasticity - 1) < 1e-6)) out.push("They multiply, so a 10% gain in one is worth exactly the same as a 10% gain in another. Work on the one your team can move by 10% soonest.");
    else if (lead.above) out.push(`They feed ${lead.above.part.name}, a ${pct(lead.above.share, 0)} share of ${lead.above.sum.name}.`);
  } else if (lead.effect < 0) {
    out.push(`${lead.name} moves ${root} the most, in the wrong direction: a 10% rise ${moves(lead.effect)} it, so the work is to bring ${lead.name} down.`);
  } else {
    out.push(`Work on ${lead.name}: a 10% rise there ${moves(lead.effect)} ${root}, more than any other input.`);
    if (lead.capped) out.push(`That is with ${lead.name} capped at 100%.`);
    else if (Math.abs(lead.elasticity - 1) < 1e-6) out.push("It multiplies straight through to the north star, so every 1% there is 1% at the top.");
    else if (lead.above) {
      const a = lead.above;
      out.push(a.part.key === lead.key ? `It is a ${pct(a.share, 0)} share of ${a.sum.name}.` : `It feeds ${a.part.name}, a ${pct(a.share, 0)} share of ${a.sum.name}.`);
    }
  }
  // Rates near their ceiling have little left to give; rates far from it have room.
  const tight = r.levers.filter((l) => l.fmt.kind === "pct" && Number.isFinite(l.headroom) && l.headroom < 0.25);
  for (const l of tight.slice(0, 2)) out.push(`${l.name} is already ${show(l.value, l.fmt)}, so it can rise only ${pct(l.headroom, 1)} before it reaches 100%.`);
  const roomy = r.levers.filter((l) => l.fmt.kind === "pct" && l.value > 0 && l.value < 0.5).sort((a, b) => a.value - b.value)[0];
  if (roomy && inTop(roomy) && tight.length) out.push(`${roomy.name} is at ${show(roomy.value, roomy.fmt)}, with far more room to grow.`);
  // The smallest levers, and why: an added input matters by its share.
  if (r.bottom.length && r.bottom[0].above) {
    const b = r.bottom;
    const a = b[0].above;
    const names = listOf(b.map((l) => l.name));
    const where = a.part.key === b[0].key && b.length === 1 ? `it is a ${pct(a.share, 0)} share of ${a.sum.name}` : `${b.length > 1 ? "they feed" : "it feeds"} ${a.part.name}, a ${pct(a.share, 0)} share of ${a.sum.name}`;
    out.push(`The smallest ${b.length > 1 ? "levers are" : "lever is"} ${names} (${eff(b[0].effect)}${b.length > 1 ? " each" : ""} for a 10% rise): ${where}.`);
  }
  if (roomy && !inTop(roomy)) out.push(`${roomy.name} is only ${show(roomy.value, roomy.fmt)}, though, so it can move far more than 10%: try a bigger change in the what-if.`);
  return out.join(" ");
}

function watchList(r) {
  const out = [
    "A north star should capture the value customers get from the product and lead revenue, not be revenue. Amplitude's North Star Playbook puts three to five inputs under it, each one a team can move directly.",
    "Every input should be something one team can move this quarter. If nobody owns a box, break it down until someone does.",
    r.counters.length
      ? `Watch the counter-metrics while you push: ${listOf(r.counters.map((c) => c.name))}. A gain that moves one of them the wrong way is borrowed, not earned.`
      : "There are no counter-metrics. Add a line or two that start with ! for what a push on the inputs could break.",
    "The 10% test moves one input and holds the others still. Real inputs move together (a push for new customers often lowers the average customer's orders for a while), so read the bars as a ranking, not a forecast.",
    "The tree holds formulas only: parts that multiply or add up exactly. An influence you believe in but cannot write as a formula belongs in a test, not in the maths.",
  ];
  return out;
}

export function render(r) {
  const names = r.top.map((l) => l.name);
  const stats = statRow([
    { k: "North star", v: esc(show(r.rootV, r.root.fmtCalc)), sub: esc(r.root.name), tone: "c" },
    { k: "Inputs", v: fmt(r.leaves.length), sub: `${fmt(r.model.order.length - r.leaves.length)} formulas, ${fmt(r.counters.length)} counter-metrics` },
    {
      k: "Moves it most",
      v: `<span class="mt-lever">${esc(names[0])}</span>`,
      sub: `${esc(eff(r.top[0].effect))} for a 10% rise${names.length > 1 ? `, tied with ${fmt(names.length - 1)} more` : ""}`,
    },
  ]);
  const tree = `<figure class="pfig mt-fig">
      <h4 class="mt-h">The tree</h4>
      <div class="mt-tree">${branch(r.root, r, 0)}</div>
      <figcaption>Each box is worked out from the boxes under it. The outlined ${r.top.length > 1 ? "boxes move" : "box moves"} the north star the most.</figcaption>
    </figure>`;
  const bars = barRows(
    r.levers.map((l) => ({
      label: esc(l.name),
      value: l.effect * 100,
      tone: l.effect < 0 ? "bad" : r.top.includes(l) ? "c" : "muted",
      note: l.capped ? "capped at 100%" : "",
    })),
    { fmtV: (v) => signed(v, 1, "%") }
  );
  const sens = `<figure class="pfig mt-fig">
      <h4 class="mt-h">What a 10% rise in each input does to ${esc(r.root.name)}</h4>
      ${bars}
      <figcaption>Each bar raises one input by 10% and holds the rest. Inputs that multiply into the north star move it the full 10%; an input that is added in moves it by its share.</figcaption>
    </figure>`;
  const wiLeaf = r.whatIf?.key || r.levers[0].key;
  const wi = `<div class="mt-wi" data-mt-wi>
      <h4 class="mt-h">What if</h4>
      <div class="mt-wi-in">
        ${select("wiLeaf", "Input", wiLeaf, r.leaves.map((l) => [l.key, l.name]))}
        ${field("wiChange", "Change", r.whatIf ? r.whatIf.change : 10, { step: "1", suffix: "%" })}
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
  for (const l of r.levers) lines.push(`- ${l.name}: ${eff(l.effect)}${l.capped ? " (capped at 100%)" : ""}`);
  if (r.whatIf && !r.whatIf.error) {
    const leaf = r.model.nodes.get(r.whatIf.key);
    lines.push("", `What if: ${r.whatIf.name} ${signed(r.whatIf.change, 0, "%")}, from ${show(r.whatIf.from, leaf.fmt)} to ${show(r.whatIf.to, leaf.fmt)}. The north star goes from ${show(r.whatIf.rootFrom, r.root.fmtCalc)} to ${show(r.whatIf.rootTo, r.root.fmtCalc)}, ${eff(r.whatIf.delta)}.`);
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
      "One box per line. A formula: Name = A x B (or + - / and brackets). A value: Name: 12,400 (or 91%, $4.50, 3.5k). Indent each part two spaces under the formula that uses it. Lines that start with ! are counter-metrics; lines that start with # are comments.",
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

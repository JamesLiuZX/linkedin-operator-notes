// Pins the metric tree to trees worked out by hand: the bottom-up arithmetic,
// the 10% test (a factor moves the root by exactly 10%, an added part by its
// share, a rate stops at 100%), the what-if, and a readable error naming the
// line for every way a tree can fail to hold together.
import { readFileSync } from "node:fs";
import { parse, compute, evaluate, whatIf, readValue, run, render, summary, readText, TEMPLATE } from "./metric-tree.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};
const ok = (cond, what) => {
  if (!cond) throw new Error(what);
};
const throwsWith = (fn, re, what) => {
  try {
    fn();
  } catch (e) {
    if (re.test(e.message)) return;
    throw new Error(`${what}: wrong error "${e.message}"`);
  }
  throw new Error(`${what}: did not throw`);
};
const tree = (lines, opts) => compute(parse(lines.join("\n")), opts);
const lever = (r, name) => r.levers.find((l) => l.name === name);
const data = (f) => readFileSync(new URL(`../../../content/plays/metric-tree/data/${f}`, import.meta.url), "utf8").trim();

// Tangelo's tree with New customers as a plain value: 48,000 x 1.18 x 0.91 = 51,542.4.
const SHOP = [
  "Weekly orders delivered on time = Active customers x Orders per active customer x On-time rate",
  "  Active customers = Returning customers + New customers",
  "    Returning customers: 41,800",
  "    New customers: 6,200",
  "  Orders per active customer: 1.18",
  "  On-time rate: 91%",
  "! Substitution complaints per 100 orders: 4.2",
];

export default [
  {
    name: "the tree works out from the bottom up: (41,800 + 6,200) x 1.18 x 91% = 51,542.4",
    run: () => near(tree(SHOP).rootV, 51542.4, 1e-6, "root"),
  },
  {
    name: "10% more of a factor is 10% more north star; an added part moves it by its share, 41,800 / 48,000 x 10% = 8.708%",
    run: () => {
      const r = tree(SHOP);
      near(lever(r, "Orders per active customer").effect, 0.1, 1e-12, "factor");
      near(lever(r, "Returning customers").effect, (0.1 * 41800) / 48000, 1e-12, "returning");
      near(lever(r, "New customers").effect, (0.1 * 6200) / 48000, 1e-12, "new");
      eq(r.top.map((l) => l.name), ["Orders per active customer"], "the top lever");
    },
  },
  {
    name: "a rate stops at 100%: a 10% rise on 91% is capped, so it adds 1 / 0.91 - 1 = 9.890%",
    run: () => {
      const l = lever(tree(SHOP), "On-time rate");
      ok(l.capped, "capped");
      near(l.effect, 1 / 0.91 - 1, 1e-12, "effect");
      near(l.headroom, 1 / 0.91 - 1, 1e-12, "headroom");
    },
  },
  {
    name: "signs follow the usual order, and brackets change it: 1 + 2 x 3 = 7, (1 + 2) x 3 = 9, 10 - 6 / 4 = 8.5",
    run: () => {
      near(tree(["A = B + C x D", "  B: 1", "  C: 2", "  D: 3"]).rootV, 7, 1e-12, "precedence");
      near(tree(["A = (B + C) * D", "  B: 1", "  C: 2", "  D: 3"]).rootV, 9, 1e-12, "brackets");
      near(tree(["A = B - C / D", "  B: 10", "  C: 6", "  D: 4"]).rootV, 8.5, 1e-12, "minus and divide");
      near(tree(["Revenue = Orders × Basket", "  Orders: 3.5k", "  Basket: $42.50"]).rootV, 148750, 1e-9, "the times sign and suffixes");
    },
  },
  {
    name: "a divisor moves the north star the other way: 10% more of it takes off 1 - 1 / 1.1 = 9.09%",
    run: () => {
      const r = tree(["Revenue per order = Revenue / Orders", "  Revenue: $52,000", "  Orders: 4,000"]);
      near(r.rootV, 13, 1e-12, "root");
      near(lever(r, "Orders").effect, 1 / 1.1 - 1, 1e-12, "divisor");
      eq(r.root.fmtCalc.kind, "money", "money over a count stays money");
    },
  },
  {
    name: "values read the way people write them",
    run: () => {
      eq(readValue("12,400").v, 12400, "commas");
      eq(readValue("12.4k").v, 12400, "k");
      eq(readValue("1.2m").v, 1200000, "m");
      eq([readValue("$4.50").v, readValue("$4.50").fmt.kind], [4.5, "money"], "money");
      eq([readValue("91%").v, readValue("91%").fmt.kind], [0.91, "pct"], "percent");
      eq(readValue("1.18").fmt.dp, 2, "decimals kept");
      eq(readValue("41,800 customers"), null, "a unit belongs in the name");
    },
  },
  {
    name: "every broken tree gets an error that names the line",
    run: () => {
      throwsWith(() => parse(""), /^Paste a metric tree first/, "empty");
      throwsWith(() => parse("A = B x C\n  B: 2"), /^Line 1: "A" uses "C", which is not in the tree/, "unknown name");
      throwsWith(() => parse("A = B x C\n  B = C x D\n    C: 1\n    D: 2"), /^Line 1: "A" uses "C", but line 3 is not indented directly under it/, "not a child");
      throwsWith(() => parse("A = B x C\n  B: 1\n  C: 2\n  D: 3"), /^Line 4: "D" sits under "A", but the formula on line 1 does not use it/, "unused child");
      throwsWith(() => parse("A = B x C\n  B: 1\n  C:"), /^Line 3: "C" has no value/, "missing value");
      throwsWith(() => parse("A = B + C\n  B: 1\n  C = E x D\n    E: 2\n    D: 3\n  B: 4"), /^Line 6: "B" is already on line 2/, "duplicate");
      throwsWith(() => parse("A = B x C\n  B: 2\n! C: 3"), /counter-metric/, "a counter-metric in the maths");
      throwsWith(() => parse("A = B\n  B: 1\nC: 2"), /^Line 3: "C" starts a second tree/, "second root");
      throwsWith(() => parse("A = B\n  B: 41,800 customers"), /^Line 2: "41,800 customers" is not a number/, "words in a value");
      throwsWith(() => parse("A = B x\n  B: 2"), /^Line 1: the formula ends with a sign/, "a dangling sign");
    },
  },
  {
    name: "a loop is caught: a box made of itself, a box made of the box above it, and a model built by hand",
    run: () => {
      throwsWith(() => parse("A = A x B\n  B: 2"), /^Line 1: "A" uses itself/, "itself");
      throwsWith(() => parse("A = B x C\n  B = A x D\n    D: 2\n  C: 3"), /^Line 2: "B" uses "A", which sits above it on line 1, so the tree loops/, "above");
      const a = { n: 1, name: "A", key: "a", kind: "formula", expr: { type: "ref", key: "b", name: "B" } };
      const b = { n: 2, name: "B", key: "b", kind: "formula", expr: { type: "ref", key: "a", name: "A" } };
      throwsWith(() => evaluate({ root: a, nodes: new Map([["a", a], ["b", b]]) }), /depends on itself/, "hand-built loop");
    },
  },
  {
    name: "dividing by zero names the line and the part",
    run: () => throwsWith(() => tree(["A = B / C", "  B: 10", "  C: 0"]), /^Line 1: "A" divides by "C", which is zero/, "division by zero"),
  },
  {
    name: "counter-metrics and comments stay out of the maths",
    run: () => {
      const r = tree(["# a comment", ...SHOP, "! Orders cancelled before delivery: 2.1%"]);
      near(r.rootV, 51542.4, 1e-6, "root unchanged");
      eq(r.counters.map((c) => [c.name, c.value]), [["Substitution complaints per 100 orders", 4.2], ["Orders cancelled before delivery", 0.021]], "counters");
      eq(r.leaves.length, 4, "only real inputs are levers");
    },
  },
  {
    name: "the what-if: +5% on a factor is +5%, +10% on an added part is its share, and a rate is capped",
    run: () => {
      const m = parse(SHOP.join("\n"));
      const base = evaluate(m).root;
      near(whatIf(m, base, "Orders per active customer", 5).delta, 0.05, 1e-12, "factor");
      near(whatIf(m, base, "New customers", 10).delta, (0.1 * 6200) / 48000, 1e-12, "share");
      const w = whatIf(m, base, "On-time rate", 20);
      ok(w.capped && w.to === 1, "capped at 100%");
      near(w.delta, 1 / 0.91 - 1, 1e-12, "capped effect");
    },
  },
  {
    name: "inputs that tie keep the order they were written in",
    run: () => {
      const r = run({ text: data("vireo.txt") });
      eq(r.top.map((l) => l.name), ["Active hosts", "Meetings per host", "Recap opened rate", "Shared rate"], "four-way tie");
      ok(/worth exactly the same/.test(readText(r)), "the verdict explains the tie");
    },
  },
  {
    name: "the worked cases read as intended",
    run: () => {
      const t = run({ text: data("tangelo.txt"), controls: { wiLeaf: "First order rate", wiChange: 50 } });
      near(t.rootV, 51542.4, 1e-6, "tangelo root");
      near(t.whatIf.delta, (0.1 * 31000) / 48000, 1e-12, "tangelo what-if: 50% more first orders adds 3,100 / 48,000");
      const l = run({ text: data("larkspur.txt"), controls: { wiLeaf: "Second person rate", wiChange: 36 } });
      near(l.rootV, 5200 * 0.78 + 13200 * 0.22, 1e-9, "larkspur root");
      eq(l.top.map((x) => x.name), ["Paying workspaces", "Share with a second active person"], "larkspur top pair");
      near(l.whatIf.delta, (13200 * 0.22 * 0.36) / 6960, 1e-12, "larkspur what-if");
      const v = run({ text: data("vireo.txt"), controls: { wiLeaf: "Recap opened rate", wiChange: 20 } });
      ok(v.whatIf.capped, "vireo what-if hits 100%");
    },
  },
  {
    name: "render and summary work on every case, and the summary ends with the credit line",
    run: () => {
      for (const c of ["tangelo.txt", "larkspur.txt", "vireo.txt"]) {
        const r = run({ text: data(c) });
        const html = render(r);
        ok(/class="pstats"/.test(html) && /class="mt-tree"/.test(html) && /class="pbars"/.test(html), `${c}: render`);
        ok(summary(r).endsWith("Made with the metric tree play, AI Workflow Handbook."), `${c}: credit line`);
      }
    },
  },
  {
    name: "the template file matches the tool's template, and runs",
    run: () => {
      eq(data("metric-tree-template.txt"), TEMPLATE.text, "template");
      near(run({ text: TEMPLATE.text }).rootV, 4000, 1e-9, "template root: 10,000 x 40%");
    },
  },
];

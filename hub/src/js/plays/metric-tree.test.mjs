// Pins the metric tree to trees worked out by hand: the bottom-up arithmetic,
// the 10% test (a factor moves the root by exactly 10%, an added part by its
// share, a part taken away by minus its size, and only a percentage named as a
// share stops at 100%, while net revenue retention and growth rates pass it),
// the what-if, every sentence of the verdict, and a readable error naming the
// line for every way a tree can fail to hold together.
import { readFileSync } from "node:fs";
import { parse, compute, evaluate, whatIf, whatIfLine, readValue, show, isShare, run, render, summary, readText, TEMPLATE } from "./metric-tree.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};
const ok = (cond, what) => {
  if (!cond) throw new Error(what);
};
const has = (text, part, what) => {
  if (!text.includes(part)) throw new Error(`${what}: "${part}" not in "${text}"`);
};
const lacks = (text, part, what) => {
  if (text.includes(part)) throw new Error(`${what}: "${part}" should not be in "${text}"`);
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
const meta = JSON.parse(readFileSync(new URL("../../../content/plays/metric-tree/meta.json", import.meta.url), "utf8"));
const html2text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

// A Tangelo-shaped tree with New customers as a plain value: 48,000 x 1.18 x 0.91 = 51,542.4.
const SHOP = [
  "Weekly orders delivered on time = Active customers x Orders per active customer x On-time rate",
  "  Active customers = Returning customers + New customers",
  "    Returning customers: 41,800",
  "    New customers: 6,200",
  "  Orders per active customer: 1.18",
  "  On-time rate: 91%",
  "! Substitution complaints per 100 orders: 4.2",
];
// Next year's ARR: 10m x 98% + 2m = 11.8m. The product term is 9.8m of it.
const ARR = ["ARR next year = Starting ARR x Net revenue retention + New ARR", "  Starting ARR: $10m", "  Net revenue retention: 98%", "  New ARR: $2m"];
// A sum inside a sum: F = 1 + 3 = 4, C = 10 x 4 = 40, A = 40 + 60 = 100, N = 100 x 50% = 50.
const DEEP = ["N = A x B", "  A = C + D", "    C = E x F", "      E: 10", "      F = G + H", "        G: 1", "        H: 3", "    D: 60", "  B: 50%"];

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
      near(lever(r, "Returning customers").weight, 41800 / 48000, 1e-12, "the elasticity of an added part is its share");
      eq(r.top.map((l) => l.name), ["Orders per active customer"], "the top lever");
    },
  },
  {
    name: "a share stops at 100%: a 10% rise on a 91% on-time rate is capped, so it adds 1 / 0.91 - 1 = 9.890%",
    run: () => {
      const l = lever(tree(SHOP), "On-time rate");
      ok(l.capped, "capped");
      near(l.effect, 1 / 0.91 - 1, 1e-12, "effect");
      near(l.headroom, 1 / 0.91 - 1, 1e-12, "headroom");
    },
  },
  {
    name: "only a share stops at 100%: net revenue retention and growth rates pass it, and the notes say which input was stopped or let through",
    run: () => {
      const nrr = tree(["Retained revenue = Starting revenue x Net revenue retention", "  Starting revenue: 1,000", "  Net revenue retention: 95%"]);
      const l = lever(nrr, "Net revenue retention");
      ok(!l.capped && l.over, "retention is raised in full, past 100%");
      near(l.effect, 0.1, 1e-12, "95% to 104.5% is the full 10%");
      near(whatIf(nrr.model, nrr.rootV, "Net revenue retention", 10).to, 1.045, 1e-12, "the what-if goes past 100% too");
      const arr = lever(tree(ARR), "Net revenue retention");
      ok(!arr.capped, "net revenue retention at 98% in a sum is not capped");
      near(arr.effect, (10e6 * 0.098) / 11.8e6, 1e-12, "98% to 107.8% adds 0.98m on 11.8m");
      ok(!lever(tree(["Users next month = Users x Growth rate", "  Users: 1,000", "  Growth rate: 95%"]), "Growth rate").capped, "a growth rate is not capped");
      near(lever(tree(["Users next year = Users x (1 + Annual growth rate)", "  Users: 10,000", "  Annual growth rate: 95%"]), "Annual growth rate").effect, (10000 * 0.095) / 19500, 1e-12, "95% to 104.5% inside 1 + growth");
      const pctOf = (name) => ({ name, fmt: { kind: "pct" } });
      eq(
        ["On-time rate", "Weekly retention", "Gross revenue retention", "Gross margin", "% of orders on time", "Net revenue retention", "Net dollar retention", "NRR", "Annual growth rate", "LTV to CAC ratio", "Uplift"].map((n) => isShare(pctOf(n))),
        [true, true, true, true, true, false, false, false, false, false, false],
        "which names count as shares"
      );
      ok(!isShare({ name: "On-time rate", fmt: { kind: "count" } }), "a rate written without % is not capped");
      const notesOf = (r) => html2text(render(r));
      has(notesOf(tree(SHOP)), "On-time rate is a share, so the 10% test stops it at 100%: its bar shows a 9.9% rise, from 91.0% to 100%, not a 10% one.", "the notes name the capped share");
      has(notesOf(nrr), "Net revenue retention can pass 100%, so the 10% test raised it in full, to 104.5%.", "the notes name a percentage let past 100%");
      has(notesOf(tree(["N = Orders x On time", "  Orders: 1,000", "  On time: 95%"])), "On time is written in % but its name does not say rate, share, conversion or retention, so the 10% test raised it past 100%, to 104.5%.", "an unnamed percentage gets a warning");
    },
  },
  {
    name: "a share at 100% has no room, and the fullest shares are named first: 95% before 90%",
    run: () => {
      const t = readText(tree(["N = Contacts x Open rate x Click rate x Reply rate", "  Contacts: 100", "  Open rate: 85%", "  Click rate: 90%", "  Reply rate: 95%"]));
      has(t, "Reply rate is already 95.0%, so it can rise only 5.3% before it reaches 100%. Click rate is already 90.0%, so it can rise only 11.1% before it reaches 100%.", "fullest first");
      lacks(t, "Open rate is already", "only the two fullest");
      const full = tree(["N = Customers x Paid rate", "  Customers: 1,000", "  Paid rate: 100%"]);
      has(readText(full), "Paid rate is already 100%, so it has no room to rise.", "a full share");
      has(html2text(render(full)), "Paid rate is a share already at 100%, so the 10% test cannot raise it, and its bar is zero.", "its note");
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
    name: "an en dash or a minus sign from a word processor reads as a minus: 10 - 4 = 6",
    run: () => {
      near(tree(["N = A \u2013 B", "  A: 10", "  B: 4"]).rootV, 6, 1e-12, "en dash");
      near(tree(["N = A \u2212 B", "  A: 10", "  B: 4"]).rootV, 6, 1e-12, "minus sign");
    },
  },
  {
    name: "a divisor moves the north star the other way: 10% more of it takes off 1 - 1 / 1.1 = 9.09%",
    run: () => {
      const r = tree(["Revenue per order = Revenue / Orders", "  Revenue: $52,000", "  Orders: 4,000"]);
      near(r.rootV, 13, 1e-12, "root");
      near(lever(r, "Orders").effect, 1 / 1.1 - 1, 1e-12, "divisor");
      eq(lever(r, "Orders").weight, -1, "its elasticity is -1");
      eq(r.root.fmtCalc.kind, "money", "money over a count stays money");
      eq(show(tree(["Conversion rate = Orders / Visits", "  Orders: 50", "  Visits: 1,000"]).rootV, { kind: "pct" }), "5.0%", "a rate-named box shows as a percentage");
      eq(tree(["Conversion rate = Orders / Visits", "  Orders: 50", "  Visits: 1,000"]).root.fmtCalc.kind, "pct", "and is formatted as one");
    },
  },
  {
    name: "values read the way people write them, and a decimal comma is refused instead of read as thousands",
    run: () => {
      eq(readValue("12,400").v, 12400, "commas");
      eq(readValue("1,234,567").v, 1234567, "two groups");
      eq(readValue("12,400.5").v, 12400.5, "commas and decimals");
      eq(readValue("12.4k").v, 12400, "k");
      eq(readValue("1.2m").v, 1200000, "m");
      eq(readValue(".5").v, 0.5, "a leading point");
      eq([readValue("$4.50").v, readValue("$4.50").fmt.kind], [4.5, "money"], "money");
      eq([readValue("91%").v, readValue("91%").fmt.kind], [0.91, "pct"], "percent");
      eq(readValue("1.18").fmt.dp, 2, "decimals kept");
      eq(readValue("41,800 customers"), null, "a unit belongs in the name");
      eq(["1,18", "0,5", "91,5%", "12,", "1,234,5", "12,40,000"].map(readValue), [null, null, null, null, null, null], "decimal commas and odd groups");
    },
  },
  {
    name: "percentages show the decimals they need: 0.04% is not 0.0%, and 90.969% keeps what was typed",
    run: () => {
      eq(show(0.0004, { kind: "pct" }), "0.040%", "a small share");
      eq(show(0.004, { kind: "pct" }), "0.40%", "under 1%");
      eq([0.04, 0.22, 0.91, 1, 1.045].map((v) => show(v, { kind: "pct" })), ["4.0%", "22.0%", "91.0%", "100.0%", "104.5%"], "the usual one decimal");
      eq(show(0.90969, readValue("90.969%").fmt), "90.969%", "typed decimals kept");
      has(whatIfLine(tree(["N = Visits x Click rate", "  Visits: 2,000,000", "  Click rate: 0.04%"], { wiLeaf: "Click rate", wiChange: 10 })), "from 0.040% to 0.044% (+10%)", "in the what-if");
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
      throwsWith(() => parse("A = B x C\n  B: 2\n! C: 3"), /^Line 1: "A" uses "C", which is a counter-metric/, "a counter-metric in the maths");
      throwsWith(() => parse("A = B x C\n  B: 1\n  C: 2\n! B: 3"), /^Line 4: "B" is both a box in the tree and a counter-metric/, "a counter-metric with a box's name");
      throwsWith(() => parse("A = B\n  B: 1\nC: 2"), /^Line 3: "C" starts a second tree/, "second root");
      throwsWith(() => parse("A = B\n  B: 41,800 customers"), /^Line 2: "41,800 customers" is not a number\. Write the number alone/, "words in a value");
      throwsWith(() => parse("A = B x C\n  B: 1,18\n  C: 2"), /^Line 2: "1,18" is not a number\. Use a full stop for decimals \(1\.18\)/, "a decimal comma");
      throwsWith(() => parse("A = B x\n  B: 2"), /^Line 1: the formula ends with a sign/, "a dangling sign");
      throwsWith(() => parse("A = - B + C\n  B: 1\n  C: 2"), /^Line 1: the formula starts with a sign/, "a leading sign");
      throwsWith(() => parse("A = (B + C\n  B: 1\n  C: 2"), /^Line 1: a bracket is opened and never closed/, "an unclosed bracket");
      throwsWith(() => parse("A = B\n  B: 5\n    C: 2"), /^Line 2: "B" has a value and lines under it/, "a value with lines under it");
      throwsWith(() => parse("A: 5"), /^Line 1: the north star "A" has a value but no formula/, "a north star with a value");
    },
  },
  {
    name: "signs: a value below zero, a divisor below zero and a north star below zero each name the line, and a zero north star does not blame a product",
    run: () => {
      throwsWith(() => parse("Net adds = New + Change\n  New: 100\n  Change: -20"), /^Line 3: "Change" is below zero\. Write it as a positive number and subtract it/, "negative value");
      throwsWith(() => tree(["Cost per net add = Spend / Net adds", "  Spend: $10,000", "  Net adds = New - Lost", "    New: 100", "    Lost: 150"]), /^Line 1: "Cost per net add" divides by "Net adds", which works out below zero/, "negative divisor");
      throwsWith(() => tree(["Profit = Revenue - Cost", "  Revenue: 80", "  Cost: 100"]), /^Line 1: "Profit" works out below zero, to -20\.0\. A north star counts value delivered/, "negative north star");
      throwsWith(() => tree(["N = A - B", "  A: 5", "  B: 5"]), /^Line 1: "N" works out to zero, so a change in it cannot be read as a percentage\. Check for an input at zero, or for parts that cancel each other out\.$/, "zero north star");
    },
  },
  {
    name: "a box that is only a number is a constant, and a tree of nothing but numbers is a readable error",
    run: () => {
      near(tree(["N = A x Weeks", "  A: 10", "  Weeks = 52"]).rootV, 520, 1e-12, "a constant box");
      throwsWith(() => tree(["N = 100"]), /^Line 1: "N" has no inputs to test/, "numbers only");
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
    name: "a 10% rise that would divide by zero has no bar, and the verdict and the what-if say why",
    run: () => {
      // N = 100 / (11 - 10); 10% more of the 10 makes the divisor 0.
      const r = tree(["N = A / (B - C)", "  A: 100", "  B: 11", "  C: 10"], { wiLeaf: "C", wiChange: 10 });
      ok(!Number.isFinite(lever(r, "C").effect), "no effect");
      const html = render(r);
      ok(!/<span class="pbar-l">C<\/span>/.test(html) && !/NaN/.test(html), "no bar and no NaN in the page");
      has(readText(r), "A 10% rise in C would make a number the tree divides by zero or less, so it has no bar.", "the verdict");
      ok(/^A \+10% change in C would make a number the tree divides by zero or less, so N cannot be worked out\.$/.test(r.whatIf.error), "the what-if");
    },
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
    name: "an added part matters by its share, and the verdict names that share only where it explains the bar",
    run: () => {
      has(readText(tree(["N = A + B", "  A: 500", "  B: 500"])), "A and B move N the most: a 10% rise in either adds 5.0% to it. Each is 50% of N.", "two equal parts");
      has(readText(tree(["N = A + B + C", "  A: 800", "  B: 100", "  C: 100"])), "The smallest levers are B and C (+1.0% each for a 10% rise): each is 10% of N.", "the two smallest parts");
      const nested = readText(tree(["A = B + C", "  B = D + E", "    D: 10", "    E: 10", "  C: 80"]));
      lacks(nested, "they feed D", "a lever is never its own branch");
      const mixed = readText(tree(["N = A + B", "  A = C x D", "    C: 10", "    D: 5", "  B: 50"]));
      has(mixed, "C, D and B move N the most: a 10% rise in any one of them adds 5.0% to it. Work on the one your team can move by 10% soonest.", "three that tie from different parts");
      lacks(mixed, "feed", "no shared branch is claimed for parts that do not share one");
      has(nested, "The smallest levers are D and E (+1.0% each for a 10% rise): each is 50% of B, so each accounts for 10% of A.", "parts of a part");
      has(readText(run({ text: data("tangelo.txt") })), "The smallest levers are Installs and First order rate (+1.3% each for a 10% rise): they feed New customers, which is 13% of Active customers.", "tangelo");
      has(readText(run({ text: data("larkspur.txt") })), "They feed Paying teams, which is 58% of Weekly active teams.", "larkspur");
    },
  },
  {
    name: "a part taken away: on 100 - 20, 10% more refunds takes off 2.5%, 10% more gross adds 12.5%, and neither is called a share",
    run: () => {
      const r = tree(["Net revenue = Gross revenue - Refunds", "  Gross revenue: 100", "  Refunds: 20"]);
      near(lever(r, "Refunds").effect, -0.025, 1e-12, "refunds");
      near(lever(r, "Gross revenue").effect, 0.125, 1e-12, "gross");
      near(lever(r, "Refunds").weight, -0.25, 1e-12, "the elasticity of a part taken away is minus its size");
      const t = readText(r);
      has(t, "It is 125% the size of Net revenue.", "a part bigger than its sum");
      has(t, "The smallest lever is Refunds (-2.5% for a 10% rise): it is 25% the size of Net revenue, and it is taken away.", "a part taken away");
      lacks(t, "share", "no share for either");
    },
  },
  {
    name: "a product inside a sum takes its whole term's share: 10m x 98% is 9.8m of 11.8m, 83%, which is the +8.3% bar",
    run: () => {
      const r = tree(ARR);
      const l = lever(r, "Starting ARR");
      near(l.above.share, 9.8 / 11.8, 1e-12, "the term's share");
      near(l.effect, 0.1 * (9.8 / 11.8), 1e-12, "the share explains the bar");
      has(readText(r), "They sit in Starting ARR × Net revenue retention, which is 83% of ARR next year.", "the verdict");
      ok(!/<span class="mt-op" aria-hidden="true">\+<\/span>/.test(render(r)), "the tree draws no + before a multiplied input");
    },
  },
  {
    name: "a sum inside a sum: G is 25% of F and F's branch is 40% of A, so G accounts for 10% of N and its bar is +1.0%",
    run: () => {
      const r = tree(DEEP);
      eq(r.levers.map((l) => [l.name, Math.round(l.effect * 1000) / 10]), [["B", 10], ["D", 6], ["E", 4], ["H", 3], ["G", 1]], "bars");
      near(lever(r, "G").weight, 0.1, 1e-12, "weight");
      has(readText(r), "The smallest lever is G (+1.0% for a 10% rise): it is 25% of F, so it accounts for 10% of N.", "the verdict");
    },
  },
  {
    name: "the ranking is by size, so a divisor that takes 9.1% off outranks a part that adds 9.0%, and the verdict then names the best gain",
    run: () => {
      const r = tree(["Revenue per customer = Revenue / Customers", "  Revenue = Subscriptions + Services", "    Subscriptions: 9,000", "    Services: 1,000", "  Customers: 400"]);
      eq(r.top.map((l) => l.name), ["Customers"], "the top lever");
      const t = readText(r);
      has(t, "Customers moves Revenue per customer the most, in the wrong direction: a 10% rise takes 9.1% off it, so the work is to bring Customers down.", "takes off");
      has(t, "If bringing Customers down is not the aim, the input that adds most when raised is Subscriptions: +9.0% for a 10% rise.", "the best gain");
    },
  },
  {
    name: "a capped share at the top is named for what it is, not as the lever to push",
    run: () => {
      const r = tree(["N = Customers x Active rate", "  Customers = A + B", "    A: 500", "    B: 500", "  Active rate: 95%"]);
      ok(readText(r).startsWith("Active rate tops the 10% test at +5.3%, but only by going from 95.0% to 100%, which a share rarely does. The next inputs, A and B, add 5.0% each to it for a 10% rise: each is 50% of Customers."), `the verdict: ${readText(r)}`);
      has(html2text(render(r)), "+5.3% for a 10% rise, capped at 100%", "the stat row says so");
      has(readText(tree(["N = On-time rate x Fill rate", "  On-time rate: 95%", "  Fill rate: 95%"])), "On-time rate and Fill rate top the 10% test at +5.3% each, but only by reaching 100%", "two capped shares that tie");
    },
  },
  {
    name: "the verdict says adds for a gain, names the biggest lever and what to check before working on it, and says when an input is zero",
    run: () => {
      const t = readText(run({ text: data("tangelo.txt") }));
      ok(t.startsWith("Orders per active customer is the biggest lever for a 10% rise: it adds 10.0% to Weekly orders delivered on time, more than any other input. It multiplies straight through to the north star, so every 1% there is 1% at the top. Work on it if your team can move it by 10% as readily as the others."), `tangelo: ${t}`);
      has(t, "On-time rate is already 91.0%, so it can rise only 9.9% before it reaches 100%.", "the tight share");
      has(t, "First order rate is only 20.0%, though, so it can move far more than 10%: try a bigger change in the what-if.", "the roomy share");
      const z = tree(["N = A + B", "  A: 0", "  B: 1,000"], { wiLeaf: "A", wiChange: 50 });
      has(readText(z), "A is zero, so a percentage change cannot move it.", "a zero input");
      eq(z.bottom, [], "a zero input is not the smallest lever");
      has(whatIfLine(z), "A is zero, so a percentage change cannot move it.", "the what-if says so too");
    },
  },
  {
    name: "the what-if: +5% on a factor is +5%, +10% on an added part is its share, a share is capped, and the line says so",
    run: () => {
      const m = parse(SHOP.join("\n"));
      const base = evaluate(m).root;
      near(whatIf(m, base, "Orders per active customer", 5).delta, 0.05, 1e-12, "factor");
      near(whatIf(m, base, "New customers", 10).delta, (0.1 * 6200) / 48000, 1e-12, "share");
      const w = whatIf(m, base, "On-time rate", 20);
      ok(w.capped && w.to === 1, "capped at 100%");
      near(w.delta, 1 / 0.91 - 1, 1e-12, "capped effect");
      const v = run({ text: data("vireo.txt"), controls: { wiLeaf: "Recap opened rate", wiChange: 20 } });
      ok(whatIfLine(v).startsWith("Recap opened rate is a share, so a +20% change stops at 100%: it goes from 88.0% to 100.0%, a rise of 13.6%."), `capped line: ${whatIfLine(v)}`);
    },
  },
  {
    name: "the what-if stops at zero, and with no controls it is +10% on the top lever",
    run: () => {
      const r = tree(["N = A + B", "  A: 1,000", "  B: 400"], { wiLeaf: "B", wiChange: -150 });
      ok(r.whatIf.floored && r.whatIf.to === 0, "floored");
      near(r.whatIf.delta, -400 / 1400, 1e-12, "delta");
      has(whatIfLine(r), "If B goes from 400 to 0 (-150%)", "the line");
      const d = run({ text: TEMPLATE.text });
      eq([d.whatIf.key, d.whatIf.change], ["weekly active rate", 10], "default");
    },
  },
  {
    name: "the what-if at +10% is the bar, and for a 0.01% change it moves the north star by the elasticity: 1 for a factor, the share for a part, -1 for a divisor",
    run: () => {
      const m = parse(data("tangelo.txt"));
      const r = compute(m);
      for (const l of r.levers) near(whatIf(m, r.rootV, l.name, 10).delta, l.effect, 1e-12, `${l.name} at +10%`);
      near(lever(r, "Returning customers").weight, 14000 / 16080, 1e-12, "returning customers' share");
      near(lever(r, "Installs").weight, 2080 / 16080, 1e-12, "installs feed a 13% branch");
      for (const l of r.levers) near(whatIf(m, r.rootV, l.name, 0.01).delta / 1e-4, l.weight, 1e-9, `${l.name} at +0.01%`);
      const d = parse("Revenue per order = Revenue / Orders\n  Revenue: $52,000\n  Orders: 4,000");
      near(whatIf(d, 13, "Orders", 0.01).delta / 1e-4, -1, 2e-4, "a divisor at +0.01%");
    },
  },
  {
    name: "the what-if shows the decimals a change needs: 4 raised 10% is 4.40, 2 raised 25% is 2.50, 10 raised 10% is 11, and +2.5% stays +2.5%",
    run: () => {
      has(whatIfLine(tree(["Recaps = Hosts x Meetings per host", "  Hosts: 30,000", "  Meetings per host: 4"], { wiLeaf: "Meetings per host", wiChange: 10 })), "from 4 to 4.40 (+10%)", "4.40");
      has(whatIfLine(tree(["N = Customers x Orders per customer", "  Customers: 1,000", "  Orders per customer: 2"], { wiLeaf: "Orders per customer", wiChange: 25 })), "from 2 to 2.50 (+25%)", "2.50");
      has(whatIfLine(tree(["N = A x B", "  A: 10", "  B: 4"], { wiLeaf: "A", wiChange: 10 })), "from 10 to 11 (+10%)", "11");
      has(whatIfLine(tree(["N = A x B", "  A: 100", "  B: 40%"], { wiLeaf: "B", wiChange: 2.5 })), "from 40.0% to 41.0% (+2.5%)", "+2.5%");
    },
  },
  {
    name: "inputs that tie keep the order they were written in, and the stat row counts them",
    run: () => {
      const r = run({ text: data("vireo.txt") });
      eq(r.top.map((l) => l.name), ["Active hosts", "Meetings per host", "Recap opened rate", "Shared rate"], "four-way tie");
      ok(/worth exactly the same/.test(readText(r)), "the verdict explains the tie");
      has(html2text(render(r)), "+10.0% for a 10% rise, tied with 3 more", "the stat row");
    },
  },
  {
    name: "the stat row counts in the singular when there is one",
    run: () => {
      const t = html2text(render(run({ text: TEMPLATE.text })));
      has(t, "2 under the north star, 2 formulas, 1 counter-metric ", "template");
      lacks(t, "1 counter-metrics", "no plural for one");
      has(html2text(render(tree(["N = A x B", "  A: 10", "  B: 4"]))), "2 under the north star, 1 formula, 0 counter-metrics", "one formula");
    },
  },
  {
    name: "the worked cases read as their briefs say",
    run: () => {
      const t = run({ text: data("tangelo.txt"), controls: meta.cases.tangelo.controls });
      near(t.rootV, (14000 + 10400 * 0.2) * 1.18 * 0.91, 1e-6, "tangelo root");
      near(t.whatIf.delta, (0.1 * 10400) / 16080, 1e-12, "tangelo what-if: 50% more first orders adds 1,040 / 16,080");
      ok(lever(t, "On-time rate").capped, "tangelo: the on-time rate cannot win the 10% test");
      near(lever(t, "Installs").above.share, 2080 / 16080, 1e-12, "tangelo: new customers are 2,080 of 16,080 active customers, 13%");
      eq(lever(t, "Installs").above.label, "New customers", "tangelo: installs feed new customers");
      const l = run({ text: data("larkspur.txt"), controls: meta.cases.larkspur.controls });
      near(l.rootV, 5200 * 0.78 + 13200 * 0.22, 1e-9, "larkspur root");
      eq(l.top.map((x) => x.name), ["Paying workspaces", "Share with a second active person"], "larkspur top pair");
      near(lever(l, "Second person rate").effect, (0.1 * 13200 * 0.22) / 6960, 1e-12, "larkspur: a 10% gain in the trial branch adds 4.2%");
      near(l.whatIf.delta, (13200 * 0.22 * 0.18) / 6960, 1e-12, "larkspur what-if: 22% to 26% adds 7.5%");
      has(whatIfLine(l), "from 22.0% to 26.0% (+18%), Weekly active teams goes from 6,960 to 7,483, +7.5%.", "larkspur line");
      const v = run({ text: data("vireo.txt"), controls: meta.cases.vireo.controls });
      near(v.rootV, 60000 * 4.2 * 0.88 * 0.19, 1e-6, "vireo root");
      ok(v.whatIf.capped, "vireo what-if hits 100%");
    },
  },
  {
    name: "render and summary work on every case, the summary marks capped shares, and it ends with the credit line",
    run: () => {
      for (const c of ["tangelo", "larkspur", "vireo"]) {
        const r = run({ text: data(`${c}.txt`), controls: meta.cases[c].controls });
        const html = render(r);
        ok(/class="pstats"/.test(html) && /class="mt-tree"/.test(html) && /class="pbars"/.test(html), `${c}: render`);
        ok(!/NaN|undefined/.test(html), `${c}: no NaN or undefined in the page`);
        ok(summary(r).endsWith("Made with the metric tree play, AI Workflow Handbook."), `${c}: credit line`);
      }
      has(summary(run({ text: data("tangelo.txt") })), "- On-time rate: +9.9% (a share, capped at 100%)", "the capped line");
      has(summary(run({ text: data("vireo.txt"), controls: meta.cases.vireo.controls })), "What if: Recap opened rate +20%, from 88.0% to 100.0% (a share, so it stops at 100%).", "the capped what-if");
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

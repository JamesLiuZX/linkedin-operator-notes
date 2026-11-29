// Pins the strategy checker to pages worked through by hand: which rule fires
// on which line, what each finding costs the score, how the caps hold, and how
// DHM bets rank. Each expected score below is 100 less the costs in RULES.
import { readFileSync } from "node:fs";
import { parse, compute, run, render, summary, RULES, actionShape, parseBet, rankBets, cleanPage, topicWords, TEMPLATE } from "./strategy-page.js";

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
const check = (lines) => compute(parse(lines.join("\n")));
const ids = (r) => r.findings.map((f) => f.id);
const data = (f) => readFileSync(new URL(`../../../content/plays/strategy-page/data/${f}`, import.meta.url), "utf8").trim();

// A page that passes every check: lines 1 to 10.
const GOOD = [
  "# Diagnosis",
  "Repeat customers rebuild the same basket by hand each week, because nothing in the app remembers it.",
  "# Guiding policy",
  "Win repeat shoppers by starting every shop from last week's basket.",
  "# Coherent actions",
  "- Put last week's basket on Home",
  "- Hold the usual delivery slot for repeat shoppers",
  "- Check stock when the basket opens",
  "# We will not",
  "- Widen the range this year",
];
const swap = (n, line) => GOOD.map((l, i) => (i === n - 1 ? line : l));

export default [
  {
    name: "an empty page throws a plain error",
    run: () => throwsWith(() => parse("  \n "), /^Paste a strategy page first/, "empty"),
  },
  {
    name: "a page with no headings says which headings it needs",
    run: () => throwsWith(() => parse("We will grow fast and win the market."), /could not find any of the parts.*# Diagnosis/, "no headings"),
  },
  {
    name: "a page with all four parts, a cause and real trade-offs scores 100",
    run: () => {
      const r = check(GOOD);
      eq(ids(r), [], "findings");
      eq(r.score, 100, "score");
      eq(r.present.length, 4, "parts present");
    },
  },
  {
    name: "the empty template finds four missing parts and scores 100 - 3 x 25 - 20 = 5",
    run: () => {
      const r = run({ text: TEMPLATE.text });
      eq(ids(r), ["missing-section", "missing-section", "missing-section", "no-trade-off"], "findings");
      eq(r.findings.map((f) => f.n), [2, 5, 8, 12], "lines");
      eq(r.score, 5, "score");
      ok(/A strategy with no trade-off is a wish/.test(r.findings[3].message), "the wish message");
    },
  },
  {
    name: "a goal as the policy costs 15, and actions that no longer share its words cost 3 each: 76",
    run: () => {
      const r = check(swap(4, "Grow weekly orders 25% by December."));
      const goal = r.findings.find((f) => f.id === "policy-goal");
      eq(goal.message, "That is a goal, not a policy: say how you will get there.", "message");
      eq(goal.n, 4, "line");
      eq(r.findings.filter((f) => f.id === "action-off-policy").map((f) => f.n), [6, 7, 8], "off-policy lines");
      eq(r.score, 76, "score");
    },
  },
  {
    name: "a policy that says how, with no number, is not a goal",
    run: () => eq(ids(check(swap(4, "Compete on the repeat shop, starting from last week's basket, not on range."))), [], "findings"),
  },
  {
    name: "fluff is found word by word, marked in the line, and costs 2 a word: 96",
    run: () => {
      const line = "Customers expect a seamless, world-class repeat shop, because rivals rebuild the basket for them.";
      const r = check(swap(2, line));
      const f = r.findings.find((x) => x.id === "fluff");
      eq(f.units, 2, "words");
      eq(f.spans.map(([a, b]) => line.slice(a, b)).sort(), ["seamless", "world-class"], "marked words");
      eq(r.score, 96, "score");
    },
  },
  {
    name: "fluff stops at its cap of 10, however many words",
    run: () => {
      const r = check(swap(2, "A seamless, world-class, best-in-class, innovative, holistic, robust shop, because the app forgets the basket."));
      eq(r.findings.find((x) => x.id === "fluff").units, 6, "words");
      eq(r.deductions.find((d) => d.id === "fluff").points, 10, "points");
    },
  },
  {
    name: "vague actions and topics are told apart from real actions",
    run: () => {
      const kinds = [
        "Improve the app experience",
        "Explore partnerships",
        "Focus on retention",
        "Optimise the funnel",
        "Better onboarding",
        "Best-in-class delivery slots",
        "Improve search by matching brand names to past orders",
        "Put last week's basket on Home",
        "Instrument the checkout",
        "We will launch a free plan for students",
        "Q2: replace the invite dialog",
      ].map((t) => actionShape(t)?.kind || "fine");
      eq(kinds, ["vague", "vague", "vague", "vague", "noverb", "noverb", "fine", "fine", "fine", "fine", "fine"], "kinds");
    },
  },
  {
    name: "more than five actions fires once, on the sixth: 94",
    run: () => {
      const acts = ["Put last week's basket on Home", "Check stock when the basket opens", "Hold the basket for an hour", "Show the basket total first", "Save a second basket for the weekend", "Email the basket on Friday", "Price the basket before checkout"];
      const r = check([...GOOD.slice(0, 5), ...acts.map((a) => `- ${a}`), ...GOOD.slice(8)]);
      eq(ids(r), ["too-many-actions"], "findings");
      eq(r.findings[0].n, 11, "line of the sixth action");
      eq(r.score, 94, "score");
    },
  },
  {
    name: "an action that shares no words with the policy is asked about, once: 97",
    run: () => {
      ok([...topicWords("Win repeat shoppers")].includes("shopper"), "stems shoppers");
      const r = check([...GOOD.slice(0, 8), "- Hire a growth team", ...GOOD.slice(8)]);
      eq(ids(r), ["action-off-policy"], "findings");
      eq(r.findings[0].n, 9, "line");
      eq(r.score, 97, "score");
    },
  },
  {
    name: "a diagnosis needs a cause, and a target is not a diagnosis",
    run: () => {
      eq(ids(check(swap(2, "Orders are flat and customers are unhappy."))), ["diagnosis-no-cause"], "no cause");
      eq(ids(check(swap(2, "Orders are flat, so the team is spread thin."))), [], "so counts as a cause");
      eq(ids(check(swap(2, "We need to grow weekly orders by 25% by the end of 2027."))), ["diagnosis-no-cause", "diagnosis-target"], "target");
    },
  },
  {
    name: "an empty We will not is a wish, and a non-choice is not a trade-off",
    run: () => {
      const r = check(GOOD.slice(0, 9));
      eq(ids(r), ["no-trade-off"], "empty");
      eq(r.score, 80, "score");
      eq(ids(check(swap(10, "- Compromise on quality"))), ["not-non-choice"], "non-choice");
    },
  },
  {
    name: "DHM bets total and rank, ties broken by delight",
    run: () => {
      const bets = rankBets([parseBet("A | 3 | 4 | 4"), parseBet("B | delight 5 | hard to copy 3 | margin 3"), parseBet("C | d 2 | h 2 | m 2")]);
      eq(bets.map((b) => [b.name, b.total]), [["B", 11], ["A", 11], ["C", 6]], "ranking");
    },
  },
  {
    name: "a bet with a missing or out-of-range score is reported, not scored",
    run: () => {
      ok(/no hard to copy score/.test(parseBet("X | delight 4 | margin 3").problem), "missing score");
      ok(/Scores run from 1 to 5, and margin is 6/.test(parseBet("Y | delight 4 | hard to copy 2 | margin 6").problem), "out of range");
      const r = check([...GOOD, "# Bets", "- X | delight 4 | margin 3"]);
      eq(ids(r), ["bet-unreadable"], "finding");
      eq(r.score, 100, "an unscored bet costs nothing");
      eq(r.bets, [], "no ranked bets");
    },
  },
  {
    name: "the worked cases read as intended",
    run: () => {
      const t = run({ text: data("tangelo.md") });
      eq([t.score, t.bad], [10, 4], "tangelo score and must-fix count");
      const l = run({ text: data("larkspur.md") });
      eq(l.score, 82, "larkspur score");
      eq(l.findings.map((f) => [f.id, f.n]), [["policy-goal", 6], ["action-off-policy", 12]], "larkspur findings");
      const v = run({ text: data("vireo.md") });
      eq([v.score, v.findings.length], [100, 0], "vireo is clean");
      eq(v.bets.map((b) => `${b.name} ${b.total}`), ["Line-level sources 12", "Separate decided list 11", "Draft-first recap 10", "Trimmed recap for guests 7"], "vireo bets");
    },
  },
  {
    name: "the cleaned page puts the parts in order, with one bullet style",
    run: () => {
      const doc = parse(["Tangelo, 2027", "# We will not", "* Widen the range", "## Diagnosis", "Customers rebuild the basket,", "because the app forgets it.", "# Policy", "Start from last week's basket."].join("\n"));
      eq(cleanPage(doc), "Tangelo, 2027\n\n# Diagnosis\nCustomers rebuild the basket, because the app forgets it.\n\n# Guiding policy\nStart from last week's basket.\n\n# We will not\n- Widen the range", "cleaned");
    },
  },
  {
    name: "render and summary work on every case, and the summary ends with the credit line",
    run: () => {
      for (const c of ["tangelo.md", "larkspur.md", "vireo.md"]) {
        const r = run({ text: data(c) });
        ok(/class="pstats"/.test(render(r)) && /class="plint"/.test(render(r)), `${c}: render`);
        ok(summary(r).endsWith("Made with the strategy checker play, AI Workflow Handbook."), `${c}: credit line`);
      }
    },
  },
  {
    name: "the template file matches the tool's template",
    run: () => eq(data("strategy-template.md"), TEMPLATE.text, "template"),
  },
  {
    name: "every rule is data: an id, a severity, a cost and words for the finding and the fix",
    run: () => {
      eq(new Set(RULES.map((r) => r.id)).size, RULES.length, "unique ids");
      for (const r of RULES) {
        ok(r.label && ["bad", "warn"].includes(r.severity) && Number.isFinite(r.cost), `${r.id}: label, severity, cost`);
        ok(typeof r.message === "function" && typeof r.fix === "function", `${r.id}: message and fix`);
        ok(typeof r.check === "function" || (Array.isArray(r.sections) && typeof r.test === "function"), `${r.id}: where it looks`);
      }
    },
  },
];

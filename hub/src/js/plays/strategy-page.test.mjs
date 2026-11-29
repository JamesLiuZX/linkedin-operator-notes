// Pins the strategy checker to pages worked through by hand: which rule fires
// on which line, what each finding costs the score, how the caps hold, how DHM
// bets rank, and what the read says for each kind of page. Each expected score
// below is 100 less the costs in RULES. The sample lines in the later tests are
// good and bad strategy writing the rules must tell apart.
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
const has = (r, id) => r.findings.some((f) => f.id === id);
/** The read, as "Copy the result" prints it. */
const readOf = (r) => summary(r).split("\nThe read: ")[1].split("\n")[0];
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
    name: "a page with all four parts, a cause and a trade-off scores 100",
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
      // Castell and Parley already ship three of the four bets, so they score low on hard to copy.
      eq(v.bets.map((b) => `${b.name} ${b.total}`), ["Line-level sources 10", "Draft-first recap 9", "Separate decided list 9", "Trimmed recap for guests 8"], "vireo bets");
    },
  },
  {
    name: "a non-choice costs 4, and three stop at the cap of 8: 92",
    run: () => {
      const r = check([...GOOD.slice(0, 9), "- Compromise on quality", "- Waste money", "- Cut corners"]);
      eq(ids(r), ["not-non-choice", "not-non-choice", "not-non-choice"], "findings");
      eq(r.deductions.find((d) => d.id === "not-non-choice").points, 8, "points");
      eq(r.score, 92, "score");
      for (const t of ["Compromise on price for enterprise deals", "Settle for a partner's integration instead of building our own", "Stand still on the web app while mobile catches up"]) {
        ok(!has(check(swap(10, `- ${t}`)), "not-non-choice"), `a real trade-off is not a non-choice: ${t}`);
      }
    },
  },
  {
    name: "two vague actions cost 4 each: 92",
    run: () => {
      const r = check(swap(7, "- Focus on repeat shoppers").map((l, i) => (i === 5 ? "- Improve the basket" : l)));
      eq(ids(r), ["vague-action", "vague-action"], "findings");
      eq(r.score, 92, "score");
    },
  },
  {
    name: "a # Goals part is read and left alone, and an unknown heading is skipped for free",
    run: () => {
      const g = check([...GOOD, "# Goals", "- Grow weekly orders 25% by the end of 2027"]);
      eq([ids(g), g.score], [[], 100], "goals");
      ok(cleanPage(g.doc).endsWith("# Goals\n- Grow weekly orders 25% by the end of 2027"), "goals are kept in the cleaned page");
      const u = check([...GOOD, "# Risks", "Grow revenue."]);
      eq([ids(u), u.findings[0].n, u.score], [["unknown-section"], 11, 100], "unknown heading");
    },
  },
  {
    name: "ties in total and delight go to the bet harder to copy, then to the order written",
    run: () => {
      eq(rankBets([parseBet("A | 4 | 2 | 3"), parseBet("B | 4 | 3 | 2")]).map((b) => b.name), ["B", "A"], "hard to copy breaks the tie");
      eq(rankBets([parseBet("X | 3 | 3 | 3"), parseBet("Y | 3 | 3 | 3")]).map((b) => b.name), ["X", "Y"], "as written");
      eq(rankBets([parseBet("Y | 3 | 3 | 3"), parseBet("X | 3 | 3 | 3")]).map((b) => b.name), ["Y", "X"], "as written, reversed");
      // A bet below the top that scores exactly 2 on hard to copy is named in the read.
      const t = readOf(check([...GOOD, "# Bets", "- Alpha | 3 | 4 | 3", "- Beta | 4 | 2 | 3"]));
      ok(t.includes('The strongest bet is "Alpha": 10 of 15 (delight 3, hard to copy 4, margin 3). "Beta" scores 2 or less on hard to copy'), "names Beta");
    },
  },
  {
    name: "the score stops at 0: 75 + 20 + 10 = 105 points lost",
    run: () => {
      const r = check(["# Bets", ...Array(5).fill("- World-class idea | 4 | 2 | 3")]);
      eq(r.deductions.reduce((a, d) => a + d.points, 0), 105, "points lost");
      eq(r.score, 0, "score");
    },
  },
  {
    name: "the read follows the findings, and never calls word checks a verdict",
    run: () => {
      // 91: three actions share no words with the policy.
      const a = check([...GOOD.slice(0, 5), "- Rebuild the reporting dashboard in the new design system", "- Hire a growth team", "- Migrate billing to the new provider", ...GOOD.slice(8)]);
      eq([a.score, a.bad, a.warn], [91, 0, 3], "91");
      ok(/Work through the 3 findings worth a look first\..*judge the rest yourself: is the diagnosis right, do the actions follow from the policy/.test(readOf(a)), "91: asks, does not assert");
      ok(!/actions that follow from it/.test(readOf(a) + render(a)), "91: no claim that the actions follow");
      // A policy with fewer than three topic words is too short to compare actions with.
      ok(!has(check(swap(4, "Win on price.")), "action-off-policy"), "a short policy asks nothing");
      // 85: one must-fix finding, so the read and the score tile are amber.
      const b = check(swap(4, "Grow weekly orders 25% by December, by starting every shop for repeat shoppers from last week's basket."));
      eq([b.score, b.bad], [85, 1], "85");
      ok(readOf(b).startsWith("Close. Fix the must-fix finding first: the policy states a goal."), "85: close");
      ok(render(b).includes('<div class="pstat t-warn"><span>Score</span>'), "85: the score tile matches the read");
      // 84: no must-fix finding, but under 85, so still amber: 100 - 3 x 4 - 4.
      const b2 = check([...GOOD.slice(0, 5), "- Improve the basket", "- Focus on repeat shoppers", "- Optimise the shop", ...GOOD.slice(8), "- Cut corners"]);
      eq([b2.score, b2.bad], [84, 0], "84");
      ok(readOf(b2).startsWith("Close: no must-fix findings, and the 4 findings worth a look cost 16 points."), "84: close");
      // 55: no must-fix finding, so the read does not send the writer back to a diagnosis that passed.
      const c = check([
        "# Diagnosis",
        "Repeat customers rebuild the same basket by hand each week, because nothing in the seamless, world-class, best-in-class, innovative app remembers it.",
        "# Guiding policy",
        GOOD[3],
        "# Coherent actions",
        ...["Improve the app", "Explore partnerships", "Optimise the funnel", "Leverage AI", "Hire a growth team", "Put last week's basket on Home", "Hold the usual slot for repeat shoppers"].map((x) => `- ${x}`),
        "# We will not",
        "- Compromise on quality",
        "- Waste money",
      ]);
      eq([c.score, c.bad, c.warn], [55, 0, 14], "55: 12 + 10 + 9 + 6 + 8 lost");
      ok(readOf(c).startsWith("No must-fix findings, but the 14 findings worth a look cost 45 points") && !/Start again/.test(readOf(c)), "55: advice that fits");
      // 70: two must-fix findings, one in the diagnosis.
      const d = check(swap(2, "Orders are flat and customers are unhappy.").slice(0, 9));
      eq([d.score, d.bad], [70, 2], "70");
      ok(readOf(d).startsWith("This is not a strategy yet: the diagnosis names no cause and nothing is ruled out. Start again from the diagnosis"), "70: not yet");
      // 55: the diagnosis and policy pass, the rest is missing.
      const e = check(GOOD.slice(0, 4));
      eq([e.score, e.bad], [55, 2], "missing parts");
      ok(readOf(e).startsWith("This is not a strategy yet: there are no actions and nothing is ruled out. The diagnosis and policy pass their checks, so keep them"), "keep what passed");
    },
  },
  {
    name: "the Vireo read: the top bet is easy to copy, and the read says so before calling it strong",
    run: () => {
      const r = run({ text: data("vireo.md") });
      const t = readOf(r);
      ok(t.includes('The highest total is "Line-level sources" (10 of 15), but it scores 2 on hard to copy, and "Draft-first recap" and "Separate decided list" score 2 or less too'), "names the three easy to copy");
      ok(t.includes('look again at "Trimmed recap for guests", the bet you scored hardest to copy'), "points at the hardest to copy");
      ok(render(r).includes('<tr class="is-top is-muted"><td>Line-level sources'), "the top row is greyed too");
    },
  },
  {
    name: "a policy that says how passes; a goal, a position or a number in the policy does not",
    run: () => {
      for (const p of [
        "Reach small accountancy firms through the software they already use, not through a sales team.",
        "Double down on self-serve: every plan can be bought, changed and cancelled without talking to us.",
        "Be the first tool a new agency installs, by bundling with its accounting software.",
        "Increase prices for teams over 50 seats and keep the free plan for teams under five.",
        "Price the team plan 20% below the market leader, so a team of five costs less than one hire.",
        "Cut prices 20% for teams under five, and keep the free plan.",
      ]) ok(!has(check(swap(4, p)), "policy-goal"), `not a goal: ${p}`);
      for (const p of ["Our goal is to lead the category.", "Become the number one grocery app in the country.", "Achieve profitability next year.", "Drive growth across every segment.", "Take weekly orders from 40,000 to 50,000.", "Be the most loved grocery app."]) {
        ok(has(check(swap(4, p)), "policy-goal"), `a goal: ${p}`);
      }
      const m = check(swap(4, "Grow weekly orders 25% by December, by starting every shop from last week's basket.")).findings.find((f) => f.id === "policy-goal");
      eq(m.message, "This line says how, and it also carries a target. The number is the measure of success, not part of the approach.", "a target beside a means");
    },
  },
  {
    name: "a diagnosis that reports a number is not a target; one that wants a number is",
    run: () => {
      for (const d of ["Rivals grow 40% a year because they bundle delivery with the subscription.", "We have to be honest: most teams leave in week one because setup takes an afternoon.", "We must reach every store by van, so a delivery costs us $9 against a rival's $5."]) {
        ok(!has(check(swap(2, d)), "diagnosis-target"), `a report: ${d}`);
      }
      for (const d of ["We must become the number one grocery app.", "Our target for this year is 10,000 paying teams.", "Leadership expects us to triple sign-ups."]) ok(has(check(swap(2, d)), "diagnosis-target"), `a target: ${d}`);
      // A full stop inside a number does not end the sentence, so the number stays with its verb.
      const line = "Revenue must grow 12.5% by 2027.";
      const f = check(swap(2, line)).findings.find((x) => x.id === "diagnosis-target");
      ok(f && f.spans.some(([a, b]) => line.slice(a, b) === "12.5%"), "12.5% is marked");
    },
  },
  {
    name: "so, as and since count as a cause only when they give a reason",
    run: () => {
      for (const d of ["Churn has doubled since March.", "Orders have been flat since the 2025 relaunch.", "Activation is low, and so is retention.", "So far, most new teams leave in the first week.", "Competition is intensifying, so we must move faster than ever."]) {
        ok(has(check(swap(2, d)), "diagnosis-no-cause"), `no cause: ${d}`);
      }
      for (const d of ["Buyers compare us on price alone, since nothing in the trial shows what the reports save them.", "Agencies churn after the first project, as the tool has no way to reuse a client brief.", "Setup takes an afternoon so most teams leave in week one.", "Students drop the course in week two, when the first graded task arrives without feedback."]) {
        eq(ids(check(swap(2, d))), [], `a cause: ${d}`);
      }
    },
  },
  {
    name: "real verbs that look like nouns are actions, and a number to hit is a target, not an action",
    run: () => {
      const kinds = [
        "Focus the sales team on agencies under 50 seats",
        "Position the starter plan for agencies under ten people",
        "Market the starter plan through accountants",
        "Invest $2m in the self-serve sign-up for agencies",
        "Experiment with three prices for the agency plan",
        "Market expansion in Europe",
        "Next-day delivery",
        "Pricing strategy",
        "Increase engagement",
        "Focus on retention so we grow",
        "Improve NPS to 50",
        "Lift conversion to 18%",
      ].map((t) => actionShape(t)?.kind || "fine");
      eq(kinds, ["fine", "fine", "fine", "fine", "fine", "noverb", "noverb", "noverb", "vague", "vague", "target", "target"], "kinds");
    },
  },
  {
    name: "fluff: precise uses pass, and the finding quotes the words as written",
    run: () => {
      for (const a of ["Ship end-to-end encryption for every recap", "Unlock editing for a guest only when the admin approves", "Fund a separate innovation lab"]) {
        ok(!has(check([...GOOD.slice(0, 8), `- ${a}`, ...GOOD.slice(8)]), "fluff"), `not fluff: ${a}`);
      }
      const f = check(swap(2, "Repeat customers rebuild the basket each week because our next-gen search and market-leading delivery forget it.")).findings.find((x) => x.id === "fluff");
      eq(f.message, '"next-gen" and "market-leading" sound like strategy and give the team nothing to act on.', "message");
      eq(f.fix, 'Instead of "next-gen", say what changes for the customer. Instead of "market-leading", name the measure and the rival.', "fix");
      ok(has(check(swap(4, "Accelerate growth through innovation and operational excellence.")), "fluff"), "operational excellence");
    },
  },
  {
    name: "bets: whole numbers, a name, readable labels and three scores, and a cleaned page reads back the same",
    run: () => {
      eq(parseBet("| 4 | 2 | 3").problem, "This bet has no name before the first |.", "no name");
      eq(parseBet("X | delight 3.5 | hard to copy 2 | margin 3").problem, "Scores are whole numbers from 1 to 5, and delight is 3.5.", "whole numbers");
      eq(parseBet("A | B | 4 | 2 | 3").problem, 'I cannot read "B" as a score, so this bet cannot be compared.', "an extra part");
      eq(parseBet("X | delight 1e3 | 2 | 3").problem, 'The delight score "1e3" is not a number from 1 to 5.', "an unreadable score");
      ok(/more than three scores/.test(parseBet("X | 4 | 2 | 3 | 5").problem), "four scores");
      eq(parseBet("X | delight 4 | hard to copy 2 | margin-enhancing 3").total, 9, "Biddle's own label");
      const v = run({ text: data("vireo.md") });
      const again = run({ text: cleanPage(v.doc) });
      eq([again.bets.map((b) => b.name), again.findings.length], [v.bets.map((b) => b.name), 0], "the cleaned page, with its totals, reads back");
      ok(render(check([...GOOD, "# Bets", "- X | delight 4 | margin 3"])).includes("plus 0 scored bets"), "the stat counts scored bets");
    },
  },
  {
    name: "notes need a space after >, headings run to ######, and the copied result quotes lines",
    run: () => {
      eq(check(swap(2, ">50% of new teams leave in week one, because setup takes an afternoon.")).score, 100, ">50% is read, not skipped");
      const h = check([...GOOD, "#### Bets", "- Alpha | 5 | 2 | 5"]);
      eq([h.doc.sections.not.items.length, h.bets.map((b) => b.name)], [1, ["Alpha"]], "#### is a heading");
      eq(parse("# Bets (DHM)\n- A | 3 | 3 | 3").sections.bets.items.length, 1, "a note in brackets after a heading");
      const s = summary(run({ text: data("tangelo.md") }));
      ok(s.includes('- Worth a look (Coherent actions, "Hire a growth team"). Does it follow?'), "quotes the line");
      ok(!/\bline \d/.test(s), "no line numbers that would point at the wrong line of the cleaned page");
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

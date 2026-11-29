// Pins the price range finder to answers worked out by hand. The curves are
// step functions of the answers, so on small, regular sets every crossing can
// be found with a pencil: either at a price where both curves jump, or in the
// middle of a stretch where the two run level. The later tests read what the
// page says (render and summary), not a copy of its rules.
import { readFileSync } from "node:fs";
import { parse, compute, analyse, testPair, run, render, summary, TEMPLATE } from "./price-range.js";
import { rng } from "./_lib.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const throwsLike = (fn, re, what) => {
  try {
    fn();
  } catch (e) {
    if (!re.test(e.message)) throw new Error(`${what}: the error was "${e.message}"`);
    return;
  }
  throw new Error(`${what}: no error`);
};
const has = (text, part, what) => {
  if (!text.includes(part)) throw new Error(`${what}: no "${part}" in: ${text.slice(0, 600)}`);
};
const hasNot = (text, part, what) => {
  if (text.includes(part)) throw new Error(`${what}: "${part}" should not appear`);
};
const H = "too_cheap,cheap,expensive,too_expensive";
const csv = (rows, head = H) => [head, ...rows.map((r) => r.join(","))].join("\n");
const rep = (row, k) => Array.from({ length: k }, () => row);
/** The page's words: tags dropped, the chart's SVG dropped, spaces collapsed. */
const words = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const readOf = (html) => words(html.match(/<div class="pverdict[^"]*">([\s\S]*?)<\/div>/)[1]);
const cardsOf = (html) => words(html.split("<figure")[0]);

// Twenty people, each a dollar above the last: too cheap 1 to 20, cheap 11 to
// 30, expensive 21 to 40, too expensive 31 to 50. Too cheap falls by one person
// at each dollar from 1 to 20, and not cheap rises by one person at each dollar
// from 11 to 30. They are level (5 people each) for prices above $15 up to $16,
// so the range starts at $15.50. By the same count it ends at $35.50. Nobody
// calls a price from $21 to $30 too cheap or too expensive, so the optimal
// point is the middle, $25.50; cheap and expensive are level from $25 to $26,
// so the indifference point is $25.50 too.
const LADDER = csv(Array.from({ length: 20 }, (_, k) => [k + 1, k + 11, k + 21, k + 31]));
// Two people $10 apart: each curve jumps at a typed price.
const PAIR = csv([[10, 20, 30, 40], [20, 30, 40, 50]]);
const DATA = new URL("../../../content/plays/price-range/data/", import.meta.url);
const read = (f) => readFileSync(new URL(f, DATA), "utf8");

export default [
  {
    name: "a ladder of 20 people a dollar apart: range $15.50 to $35.50, both points at $25.50, exactly",
    run: () => {
      const r = compute(parse(LADDER));
      near(r.pmc, 15.5, 1e-12, "range start");
      near(r.pme, 35.5, 1e-12, "range end");
      near(r.opp, 25.5, 1e-12, "optimal point");
      near(r.ipp, 25.5, 1e-12, "indifference point");
    },
  },
  {
    name: "the narrower convention (too cheap x expensive, too expensive x cheap) gives $20.50 to $30.50 on the same ladder",
    run: () => {
      const r = compute(parse(LADDER));
      near(r.narrow[0], 20.5, 1e-12, "narrow start");
      near(r.narrow[1], 30.5, 1e-12, "narrow end");
    },
  },
  {
    name: "two people $10 apart cross where both curves jump: range $20 to $40, both points at $30",
    run: () => {
      const r = compute(parse(PAIR));
      near(r.pmc, 20, 1e-12, "range start");
      near(r.pme, 40, 1e-12, "range end");
      near(r.opp, 30, 1e-12, "optimal point");
      near(r.ipp, 30, 1e-12, "indifference point");
    },
  },
  {
    name: "one person still gives the four points: $7.50 to $25, optimal $17.50, indifference $15",
    run: () => {
      const r = compute(parse(csv([[5, 10, 20, 30]])));
      near(r.pmc, 7.5, 1e-12, "range start");
      near(r.pme, 25, 1e-12, "range end");
      near(r.opp, 17.5, 1e-12, "optimal point");
      near(r.ipp, 15, 1e-12, "indifference point");
    },
  },
  {
    name: "a crossing is a typed price or halfway between two, however far one answer sits from the rest",
    run: () => {
      // One too expensive answer of $10,000 next to Tangelo's answers moves no crossing off its price.
      const t = compute(parse(`${read("tangelo.csv").trim()}\n5,10,20,10000`));
      near(t.pmc, 4.5, 1e-12, "range start");
      near(t.pme, 11, 1e-12, "range end");
      near(t.opp, 7.5, 1e-12, "optimal point");
      near(t.narrow[0], 6, 1e-12, "narrow start");
      near(t.narrow[1], 9, 1e-12, "narrow end");
      const big = compute(parse(csv([[1000000, 2000000, 3000000, 4000000], [1500000, 2500000, 3500000, 5000000]])));
      near(big.pmc, 1750000, 1e-6, "range start in millions");
      near(big.pme, 3750000, 1e-6, "range end in millions");
    },
  },
  {
    name: "with every row in order, range start <= narrower start <= both points <= narrower end <= range end (400 seeded surveys)",
    run: () => {
      const r = rng(2026);
      for (let t = 0; t < 400; t++) {
        // One to three very different kinds of buyer, answers on a $1, 50 cent or 1 cent step, often the same price twice.
        const kinds = Array.from({ length: 1 + Math.floor(r() * 3) }, () => 2 + r() * 60);
        const step = [1, 0.5, 0.01][t % 3];
        const tie = r() < 0.5 ? 0 : r() * 0.5;
        const q = (x) => Math.round(Math.max(0, Math.round(x / step) * step) * 100) / 100;
        const rows = Array.from({ length: 1 + Math.floor(r() * 80) }, () => {
          const c = kinds[Math.floor(r() * kinds.length)] * (0.5 + r());
          const v = [q(c * (0.3 + r() * 0.4))];
          for (let k = 1; k < 4; k++) v.push(r() < tie ? v[k - 1] : Math.max(v[k - 1], q(v[k - 1] + r() * c * 0.7)));
          return { tooCheap: v[0], cheap: v[1], expensive: v[2], tooExpensive: v[3], segment: "" };
        });
        const a = analyse(rows);
        const chain = [a.pmc, a.narrow[0], Math.min(a.opp, a.ipp), Math.max(a.opp, a.ipp), a.narrow[1], a.pme];
        if (chain.some((v, i) => !Number.isFinite(v) || (i && v < chain[i - 1] - 1e-9))) throw new Error(`survey ${t}: ${chain.join(", ")}`);
      }
    },
  },
  {
    name: "rows out of order, or with a blank, are left out and counted with their line numbers, blank lines included",
    run: () => {
      const m = parse(csv([[5, 10, 15, 20], [12, 8, 15, 20], [5, "", 7, 9], [20, 15, 10, 5], [4, 4, 4, 4], [-5, 10, 15, 20]]));
      if (m.rows.length !== 2) throw new Error(`kept ${m.rows.length} rows, expected 2 (equal answers are in order, a negative price is not a price)`);
      const got = m.dropped.map((d) => `${d.row}:${d.why}`).join(" ");
      if (got !== "3:order 4:missing 5:order 7:missing") throw new Error(`dropped ${got}`);
      const gaps = parse(`${H}\n5,10,15,20\n\n\n9,8,7,6\n6,11,16,21\n\n4,,9,12`);
      const lines = gaps.dropped.map((d) => `${d.row}:${d.why}`).join(" ");
      if (lines !== "5:order 8:missing") throw new Error(`with blank lines, dropped ${lines}; expected the lines of the paste, 5 and 8`);
      const many = words(render(compute(parse(csv([[5, 10, 15, 20], ...rep([9, 8, 7, 6], 8)])))));
      has(many, "8 with the four answers out of order (rows 3, 4, 5, 6, 7, 8 and 2 more)", "a long list of rows is cut");
      const t = run({ text: read("tangelo.csv") });
      const why = t.dropped.map((d) => d.why);
      if (why.filter((w) => w === "order").length !== 6 || why.filter((w) => w === "missing").length !== 1) throw new Error("Tangelo: the brief says six rows out of order and one with a blank");
    },
  },
  {
    name: '"$12" and "12.00" read as the same price, and answers typed in pounds, euros or yen are shown in that currency',
    run: () => {
      const m = parse(csv([["$5", "$10.00", "15", "20.00"]]));
      const r = m.rows[0];
      if (r.tooCheap !== 5 || r.cheap !== 10 || r.expensive !== 15 || r.tooExpensive !== 20) throw new Error(JSON.stringify(r));
      if (parse(csv([["£5", "£10", "£15", "£20"]])).cur !== "£") throw new Error("pounds not read");
      if (parse(csv([["€5", "€10", "€15", "€20"]])).cur !== "€") throw new Error("euros not read");
      const yen = parse(csv([["¥500", "¥1000", "¥1500", "¥2000"]]));
      if (yen.cur !== "¥" || yen.rows[0].tooExpensive !== 2000) throw new Error("yen not read");
    },
  },
  {
    name: "headers such as Bargain, Getting expensive and Group are read, and Solo and solo are one segment",
    run: () => {
      const m = parse("Too cheap,Bargain,Getting expensive,Too expensive,Group\n5,10,15,20,Solo\n6,11,16,21,solo\n7,12,17,22,Team");
      if (m.rows.length !== 3) throw new Error(`kept ${m.rows.length} rows`);
      if (m.segments.join() !== "Solo,Team") throw new Error(`segments ${m.segments}`);
      if (m.rows[1].segment !== "Solo") throw new Error("solo was not folded into Solo");
    },
  },
  {
    name: "the segment filter uses only that segment's rows, and an unknown segment falls back to all",
    run: () => {
      const text = csv(
        [[1, 11, 21, 31, "a"], [2, 12, 22, 32, "b"], [3, 13, 23, 33, "a"], [10, 20, 30, 40, "b"], [20, 30, 40, 50, "b"]],
        `${H},segment`
      );
      const m = parse(text);
      if (m.segments.join() !== "a,b") throw new Error(`segments ${m.segments}`);
      const b = compute(m, { segment: "b" });
      const alone = analyse(m.rows.filter((r) => r.segment === "b"));
      if (b.n !== 3) throw new Error(`segment b used ${b.n} rows`);
      near(b.pmc, alone.pmc, 1e-12, "segment b range start");
      near(b.opp, alone.opp, 1e-12, "segment b optimal point");
      if (compute(m, { segment: "all" }).n !== 5 || compute(m, { segment: "zzz" }).n !== 5) throw new Error("all should use every row");
      if (compute(m, {}).bySegment.length !== 2) throw new Error("no table by segment");
    },
  },
  {
    name: "empty input, a missing column, unreadable prices, decimal commas and split numbers throw sentences a PM understands",
    run: () => {
      throwsLike(() => parse(""), /Paste the survey answers/, "empty");
      throwsLike(() => parse("cheap,expensive,too_expensive\n1,2,3"), /Missing: too_cheap/, "missing column");
      throwsLike(() => parse(H), /no answers/, "headers only");
      throwsLike(() => parse(csv([[9, 5, 3, 1]])), /None of the 1 rows can be used/, "nothing in order");
      throwsLike(() => parse(csv([["free", "ten", "twenty", "lots"]])), /can read.*plain number/, "words");
      throwsLike(() => parse(csv([["5%", "10%", "15%", "20%"], ["6%", "11%", "16%", "21%"]])), /no percent sign/, "percent signs are not prices");
      throwsLike(() => parse(`${H.replaceAll(",", "\t")}\n4,50\t8,00\t14,00\t20,00\n5,00\t9,00\t15,00\t22,00`), /comma for the decimals/, "spreadsheet copy with decimal commas");
      throwsLike(() => parse(`${H.replaceAll(",", ";")}\n5,50;9,00;15,00;22,00`), /comma for the decimals/, "semicolon file with decimal commas");
      throwsLike(() => parse(`${H}\n5,10,15,20\n1,000,1,500,2,000,3,000`), /Row 3 has more cells/, "unquoted thousands");
      if (parse(`${H}\n"1,000","1,500","2,000","3,000"`).rows[0].tooExpensive !== 3000) throw new Error("quoted thousands should read as 1,000 and so on");
    },
  },
  {
    name: "a price at either end of the range is at the bottom or the top of it, not outside, with the shares at that price",
    run: () => {
      const m = parse(PAIR);
      const lo = compute(m, { check: 20 });
      near(lo.check.tooCheap, 0.5, 1e-12, "too cheap at $20");
      near(lo.check.tooExpensive, 0, 1e-12, "too expensive at $20");
      const r1 = readOf(render(lo));
      has(r1, "Your $20.00 is at the bottom of the range: 50% think it too cheap and nobody too expensive.", "check at the range start");
      hasNot(r1, "below the range", "check at the range start");
      has(summary(lo), "Price checked: $20.00, at the bottom of the range. 50% call it too cheap, 0% too expensive.", "summary at the range start");
      const hi = compute(m, { check: 40 });
      near(hi.check.tooExpensive, 0.5, 1e-12, "too expensive at $40");
      has(readOf(render(hi)), "Your $40.00 is at the top of the range: nobody thinks it too cheap and 50% too expensive.", "check at the range end");
      const under = compute(m, { check: 19.99 });
      has(readOf(render(under)), "Your $19.99 is below the range: 50% would think it too cheap", "check just below the range");
      has(summary(under), "Price checked: $19.99, below the range.", "summary just below the range");
    },
  },
  {
    name: "each worked case reads as its brief says, and the cards quote the shares the read quotes",
    run: () => {
      const t = run({ text: read("tangelo.csv"), controls: { check: 12.99 } });
      if (t.dropped.length !== 7 || t.total !== 200) throw new Error("Tangelo: 7 of 200 rows should be left out");
      const tr = readOf(render(t));
      has(tr, "The acceptable range is $4.50 to $11.00.", "Tangelo");
      has(tr, "Your $12.99 is above the range: 32% would not consider it at that price.", "Tangelo");
      has(tr, "Test $7.00 against $9.50 with real buyers", "Tangelo");
      const l = run({ text: read("larkspur.csv"), controls: { check: 12 } });
      const lr = readOf(render(l));
      has(lr, "Your $12.00 is inside it, close to the optimal point: 3% think it too cheap and 3% too expensive.", "Larkspur");
      has(lr, "Test $12.50 against $17.00", "Larkspur");
      const v = run({ text: read("vireo.csv"), controls: { check: 15 } });
      const [solo, team] = ["solo", "team"].map((s) => v.bySegment.find((x) => x.segment === s));
      if (solo.n !== 91 || team.n !== 59) throw new Error("Vireo: 91 solo hosts and 59 team hosts");
      const vh = render(v);
      has(cardsOf(vh), "At $15.00, 9% call it too cheap and 7% too expensive", "Vireo optimal card");
      has(readOf(vh), "Your $15.00 is inside it, close to the optimal point: 9% think it too cheap and 7% too expensive.", "Vireo read");
      has(readOf(vh), "Consider pricing them as separate plans: test solo near $12.00 and team near $22.00.", "Vireo split");
      const vt = readOf(render(run({ text: read("vireo.csv"), controls: { segment: "team", check: 15 } })));
      has(vt, "Your $15.00 is inside it, below the optimal and indifference points: 20% think it too cheap and nobody too expensive.", "Vireo team at $15");
    },
  },
  {
    name: "test prices: the two points when 10% apart, else a round price higher up the range, and never the same price twice",
    run: () => {
      const same = (a, b, what) => {
        if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
      };
      same(testPair({ opp: 10, ipp: 12, pme: 20 }), [10, 12], "points 20% apart");
      same(testPair({ opp: 7.5, ipp: 7, pme: 11 }), [7, 9.5], "points 7% apart: halfway from $7.50 to $11.00, in halves");
      same(testPair({ opp: 12.5, ipp: 13, pme: 20 }), [12.5, 17], "halfway from $13 to $20, in whole units");
      same(testPair({ opp: 20, ipp: 20, pme: 21 }), [20, null], "no room for a second price 10% higher");
      const [a, b] = testPair({ opp: 0.13, ipp: 0.13, pme: 0.2 });
      if (!(a === 0.13 && b >= a * 1.1 && b <= 0.2)) throw new Error(`prices under $1 round to zero: ${a}, ${b}`);
      has(readOf(render(compute(parse(csv(rep([18, 19.5, 20, 21], 10)))))), "too narrow to test two prices inside it: test $19.50 against today's price", "narrow range");
    },
  },
  {
    name: "segments split only when one's optimal point sits outside the other's range",
    run: () => {
      const overlap = compute(parse(csv([...rep([5, 12, 30, 42, "A"], 20), ...rep([5, 12, 38, 55, "B"], 20)], `${H},segment`)));
      hasNot(readOf(render(overlap)), "separate plans", "A's range sits inside B's");
      const v = run({ text: read("vireo.csv"), controls: { check: 15 } });
      has(readOf(render(v)), "the team one is above the solo range", "Vireo: the team optimal point is above the solo range");
    },
  },
  {
    name: "the price you check does not change how the result is rounded",
    run: () => {
      const t = render(run({ text: read("tangelo.csv"), controls: { check: 120 } }));
      has(cardsOf(t), "$4.50 to $11.00", "Tangelo with a check of $120");
      has(readOf(t), "Your $120.00 is above the range", "Tangelo with a check of $120");
    },
  },
  {
    name: "when many people reject even the optimal point, the read warns that the answers mix buyers and holds back the test prices",
    run: () => {
      const mixed = render(compute(parse(csv([...rep([5, 7, 9, 12], 20), ...rep([40, 55, 70, 90], 20)]))));
      const said = readOf(mixed);
      has(said, "At the optimal point, 50% call the price too cheap and 50% too expensive", "mixed buyers");
      has(said, "probably mix very different buyers", "mixed buyers");
      hasNot(said, "Test $", "mixed buyers");
      if (!/class="pverdict t-warn"/.test(mixed)) throw new Error("the read should be a warning");
      for (const [id, check] of [["tangelo", 12.99], ["larkspur", 12], ["vireo", 15]]) hasNot(render(run({ text: read(`${id}.csv`), controls: { check } })), "mix very different buyers", id);
      // A core of buyers with 15 people far below them and 15 far above: at the optimal point 15% call it too cheap and 15% too expensive.
      const fringe = (k) => csv([...rep([10, 15, 25, 40], 100 - 2 * k), ...rep([2, 3, 4, 5], k), ...rep([60, 70, 80, 90], k)]);
      has(readOf(render(compute(parse(fringe(15))))), "15% call the price too cheap and 15% too expensive", "30% reject the optimal point: a warning");
      hasNot(readOf(render(compute(parse(fringe(10))))), "mix very different buyers", "20% reject the optimal point: no warning");
    },
  },
  {
    name: "answers that give one price to every question leave a range with no width, and the read says why",
    run: () => {
      const r = compute(parse(csv(rep([5, 5, 5, 5], 40))));
      has(readOf(render(r)), "These answers give a range with no width: both ends fall at $5.00.", "no width");
      has(readOf(render(r)), "many people give the same price to several of the questions", "no width");
      has(summary(r), "Acceptable range: none, both ends fall at $5.00.", "summary with no width");
      hasNot(summary(r), "Narrower range", "summary with no width");
    },
  },
  {
    name: "small samples are flagged at the page's own bar of 100 answers, overall and per segment",
    run: () => {
      const v = run({ text: read("vireo.csv"), controls: { check: 15 } });
      has(words(render(v)), "Segments under 100 answers move every curve by more than a point with each answer: solo (91), team (59).", "Vireo pooled");
      const team = words(render(run({ text: read("vireo.csv"), controls: { segment: "team", check: 15 } })));
      has(team, "Only 59 answers: each person moves every curve by 1.7 percentage points", "Vireo team");
      hasNot(words(render(run({ text: read("larkspur.csv"), controls: { check: 12 } }))), "percentage points", "Larkspur has 120 answers");
    },
  },
  {
    name: "the chart names its lines, explains the convention and gives the narrower range for a reader who knows the other drawing",
    run: () => {
      const t = words(render(run({ text: read("tangelo.csv"), controls: { check: 12.99 } })));
      has(t, "Not cheap (past their bargain price)", "key");
      has(t, "Not expensive (below their expensive price)", "key");
      has(t, "the cheap and expensive answers turned over", "caption");
      has(t, "The dashed lines cross at the indifference point.", "caption");
      has(t, "That narrower range here is $6.00 to $9.00.", "caption");
      has(t, "At $7.00, 30% call it cheap and 19% expensive", "indifference card");
    },
  },
  {
    name: "the copied result names the convention, places the price, and ends with the play line",
    run: () => {
      const s = summary(run({ text: read("tangelo.csv"), controls: { check: 12.99 } }));
      has(s, "Acceptable range: $4.50 to $11.00 (van Westendorp's original crossings", "Tangelo summary");
      has(s, "Price checked: $12.99, above the range. 0% call it too cheap, 32% too expensive.", "Tangelo summary");
      has(s, "Prices to test: $7.00 against $9.50.", "Tangelo summary");
      const v = summary(run({ text: read("vireo.csv"), controls: { check: 15 } }));
      has(v, "Prices to test: solo near $12.00, team near $22.00.", "Vireo summary");
      if (!s.endsWith("Made with the price range finder play, AI Workflow Handbook.")) throw new Error("summary does not end with the play line");
    },
  },
  {
    name: "the template in the tool is the file a reader downloads, and it runs",
    run: () => {
      if (read("price-range-template.csv").trim() !== TEMPLATE.trim()) throw new Error("the template file and the tool's TEMPLATE differ");
      const s = summary(run({ text: TEMPLATE }));
      if (!s.endsWith("Made with the price range finder play, AI Workflow Handbook.")) throw new Error("summary does not end with the play line");
    },
  },
];

// Pins the price range finder to answers worked out by hand. The curves are
// step functions of the answers, so on small, regular sets every crossing can
// be found with a pencil: either at a price where both curves jump, or in the
// middle of a stretch where the two run level.
import { readFileSync } from "node:fs";
import { parse, compute, analyse, crossing, run, summary, TEMPLATE } from "./price-range.js";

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
const csv = (rows, head = "too_cheap,cheap,expensive,too_expensive") => [head, ...rows.map((r) => r.join(","))].join("\n");

// Twenty people, each a dollar above the last: too cheap 1 to 20, cheap 11 to
// 30, expensive 21 to 40, too expensive 31 to 50. Too cheap falls by one person
// at each dollar from 1 to 20, and not cheap rises by one person at each dollar
// from 11 to 30. They are level (5 people each) for prices above $15 up to $16,
// so the range starts at $15.50. By the same count it ends at $35.50. Nobody
// calls a price from $21 to $30 too cheap or too expensive, so the optimal
// point is the middle, $25.50; cheap and expensive are level from $25 to $26,
// so the indifference point is $25.50 too.
const LADDER = csv(Array.from({ length: 20 }, (_, k) => [k + 1, k + 11, k + 21, k + 31]));
const DATA = new URL("../../../content/plays/price-range/data/", import.meta.url);
const read = (f) => readFileSync(new URL(f, DATA), "utf8");

export default [
  {
    name: "a ladder of 20 people a dollar apart: range $15.50 to $35.50, both points at $25.50",
    run: () => {
      const r = compute(parse(LADDER));
      near(r.pmc, 15.5, 0.002, "range start");
      near(r.pme, 35.5, 0.002, "range end");
      near(r.opp, 25.5, 0.002, "optimal point");
      near(r.ipp, 25.5, 0.002, "indifference point");
    },
  },
  {
    name: "the narrower convention (too cheap x expensive, too expensive x cheap) gives $20.50 to $30.50 on the same ladder",
    run: () => {
      const r = compute(parse(LADDER));
      near(r.narrow[0], 20.5, 0.002, "narrow start");
      near(r.narrow[1], 30.5, 0.002, "narrow end");
    },
  },
  {
    name: "two people $10 apart cross where both curves jump: range $20 to $40, both points at $30",
    run: () => {
      const r = compute(parse(csv([[10, 20, 30, 40], [20, 30, 40, 50]])));
      near(r.pmc, 20, 0.001, "range start");
      near(r.pme, 40, 0.001, "range end");
      near(r.opp, 30, 0.001, "optimal point");
      near(r.ipp, 30, 0.001, "indifference point");
    },
  },
  {
    name: "one person still gives the four points: $7.50 to $25, optimal $17.50, indifference $15",
    run: () => {
      const r = compute(parse(csv([[5, 10, 20, 30]])));
      near(r.pmc, 7.5, 0.002, "range start");
      near(r.pme, 25, 0.002, "range end");
      near(r.opp, 17.5, 0.002, "optimal point");
      near(r.ipp, 15, 0.002, "indifference point");
    },
  },
  {
    name: "linear interpolation places a crossing between two grid prices, and a level stretch gives its middle",
    run: () => {
      // Differences 0.8, 0.3, -0.2: zero is 0.3 / 0.5 of the way from 11 to 12.
      near(crossing([10, 11, 12, 13], [0.9, 0.7, 0.5, 0.3], [0.1, 0.4, 0.7, 0.9]), 11.6, 1e-12, "interpolated");
      near(crossing([10, 11, 12, 13, 14], [0.9, 0.5, 0.5, 0.5, 0.1], [0.1, 0.5, 0.5, 0.5, 0.9]), 12, 1e-12, "level stretch");
    },
  },
  {
    name: "rows out of order, or with a blank, are left out and counted with their row numbers",
    run: () => {
      const m = parse(csv([[5, 10, 15, 20], [12, 8, 15, 20], [5, "", 7, 9], [20, 15, 10, 5], [4, 4, 4, 4]]));
      if (m.rows.length !== 2) throw new Error(`kept ${m.rows.length} rows, expected 2 (equal answers are in order)`);
      const got = m.dropped.map((d) => `${d.row}:${d.why}`).join(" ");
      if (got !== "3:order 4:missing 5:order") throw new Error(`dropped ${got}`);
    },
  },
  {
    name: '"$12" and "12.00" read as the same price, and answers typed in pounds are shown in pounds',
    run: () => {
      const m = parse(csv([["$5", "$10.00", "15", "20.00"]]));
      const r = m.rows[0];
      if (r.tooCheap !== 5 || r.cheap !== 10 || r.expensive !== 15 || r.tooExpensive !== 20) throw new Error(JSON.stringify(r));
      if (parse(csv([["£5", "£10", "£15", "£20"]])).cur !== "£") throw new Error("currency not read");
    },
  },
  {
    name: "the segment filter uses only that segment's rows, and an unknown segment falls back to all",
    run: () => {
      const text = csv(
        [[1, 11, 21, 31, "a"], [2, 12, 22, 32, "b"], [3, 13, 23, 33, "a"], [10, 20, 30, 40, "b"], [20, 30, 40, 50, "b"]],
        "too_cheap,cheap,expensive,too_expensive,segment"
      );
      const m = parse(text);
      if (m.segments.join() !== "a,b") throw new Error(`segments ${m.segments}`);
      const b = compute(m, { segment: "b" });
      const alone = analyse(m.rows.filter((r) => r.segment === "b"));
      if (b.n !== 3) throw new Error(`segment b used ${b.n} rows`);
      near(b.pmc, alone.pmc, 1e-9, "segment b range start");
      near(b.opp, alone.opp, 1e-9, "segment b optimal point");
      if (compute(m, { segment: "all" }).n !== 5 || compute(m, { segment: "zzz" }).n !== 5) throw new Error("all should use every row");
      if (compute(m, {}).bySegment.length !== 2) throw new Error("no table by segment");
    },
  },
  {
    name: "empty input and a missing column throw sentences a PM understands",
    run: () => {
      throwsLike(() => parse(""), /Paste the survey answers/, "empty");
      throwsLike(() => parse("cheap,expensive,too_expensive\n1,2,3"), /Missing: too_cheap/, "missing column");
      throwsLike(() => parse("too_cheap,cheap,expensive,too_expensive"), /no answers/, "headers only");
      throwsLike(() => parse(csv([[9, 5, 3, 1]])), /None of the 1 rows/, "nothing usable");
    },
  },
  {
    name: "each worked case shows what its brief says",
    run: () => {
      const t = run({ text: read("tangelo.csv"), controls: { check: 12.99 } });
      if (!(t.check.price > t.pme) || t.dropped.length !== 7 || t.total !== 200) throw new Error("Tangelo: $12.99 should sit above the range, with 7 of 200 rows left out");
      const l = run({ text: read("larkspur.csv"), controls: { check: 12 } });
      if (!(l.check.price > l.pmc && l.check.price < l.pme && Math.abs(l.check.price - l.opp) <= l.opp * 0.05)) throw new Error("Larkspur: $12 should sit inside the range, near the optimal point");
      const v = run({ text: read("vireo.csv"), controls: { check: 15 } });
      const [solo, team] = ["solo", "team"].map((s) => v.bySegment.find((x) => x.segment === s));
      if (!(team.pmc > solo.opp && team.pme > solo.pme * 1.25) || solo.n !== 91 || team.n !== 59) throw new Error("Vireo: teams should accept clearly higher prices than solo hosts (91 solo, 59 team)");
    },
  },
  {
    name: "the template in the tool is the file a reader downloads, and the summary ends with the play line",
    run: () => {
      if (read("price-range-template.csv").trim() !== TEMPLATE.trim()) throw new Error("the template file and the tool's TEMPLATE differ");
      const s = summary(run({ text: TEMPLATE }));
      if (!s.endsWith("Made with the price range finder play, AI Workflow Handbook.")) throw new Error("summary does not end with the play line");
    },
  },
];

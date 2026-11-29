// Pins the retention curve reader to values worked out by hand: the
// size-weighted average, where a curve flattens (and that exactly 1.5 points is
// not flat), the floor fit on a curve with a known answer, the smile, and the
// newest-against-oldest trend. Then reading counts against shares, the errors,
// and the worked cases.
import { readFileSync } from "node:fs";
import { averageCurve, flattensAt, smileOf, fitFloor, cohortTrend, parse, compute, run, BENCHMARKS, CATEGORIES, TEMPLATE } from "./retention-curve.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const throws = (fn, re, what) => {
  try {
    fn();
  } catch (e) {
    if (re.test(e.message)) return;
    throw new Error(`${what}: wrong message "${e.message}"`);
  }
  throw new Error(`${what}: did not throw`);
};
const data = (name) => readFileSync(new URL(`../../../content/plays/retention-curve/data/${name}`, import.meta.url), "utf8");

export default [
  {
    // Sizes 100 and 300 at 50% and 30%: (50 + 90) / 400 = 35%. Period 2 only the first cohort reached.
    name: "the average curve is weighted by size and uses only cohorts that reached each period",
    run: () => {
      const c = averageCurve([
        { size: 100, shares: [1, 0.5, 0.4] },
        { size: 300, shares: [1, 0.3, null] },
      ]);
      near(c[1].value, 0.35, 1e-12, "period 1");
      near(c[2].value, 0.4, 1e-12, "period 2");
      near(c[2].cohorts, 1, 0, "cohorts at period 2");
    },
  },
  {
    // Drops 50, 10, 5, 1, 0.5, 0.2 points: from period 3 on, every drop is under 1.5.
    name: "the curve flattens at the first period after which every drop is under 1.5 points",
    run: () => near(flattensAt([1, 0.5, 0.4, 0.35, 0.34, 0.335, 0.333]), 3, 0, "flattens at"),
  },
  {
    name: "a drop of exactly 1.5 points is not flat, and one flat drop at the end is too few",
    run: () => {
      if (flattensAt([1, 0.6, 0.585, 0.57, 0.555]) !== null) throw new Error("1.5 point drops counted as flat");
      near(flattensAt([1, 0.6, 0.586, 0.572, 0.558]), 1, 0, "1.4 point drops are flat");
      if (flattensAt([1, 0.5, 0.4, 0.3, 0.29]) !== null) throw new Error("a single small drop at the end counted as flat");
    },
  },
  {
    // A curve made from a = 25%, b = 0.6: the fit has to give them back.
    name: "the floor fit recovers a known curve, r(t) = 0.25 + 0.75 e^(-0.6 t)",
    run: () => {
      const pts = Array.from({ length: 8 }, (_, i) => [i + 1, 0.25 + 0.75 * Math.exp(-0.6 * (i + 1))]);
      const f = fitFloor(pts);
      near(f.a, 0.25, 0.001, "a");
      near(f.b, 0.6, 0.005, "b");
    },
  },
  {
    // The low is 24% at period 4; the last point is 25.5%, 1.5 points above it. At 24.5% it is only 0.5 above.
    name: "a smile is a last point at least 1 point above the earlier low",
    run: () => {
      const s = smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.255]);
      if (!s || s.lowAt !== 4) throw new Error("missed the smile");
      near(s.high - s.low, 0.015, 1e-12, "rise");
      if (smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.245]) !== null) throw new Error("half a point counted as a smile");
    },
  },
  {
    // Seven cohorts of 100; the youngest has only period 0, so it is skipped. Newest three at period 1: 55, 56, 57; oldest three: 50.
    name: "newest three cohorts against the oldest three, at the latest period the newest all reached",
    run: () => {
      const mk = (p1, reach) => ({ size: 100, shares: [1, p1, 0.4, 0.35].map((v, k) => (k <= reach ? v : null)) });
      const t = cohortTrend([mk(0.5, 3), mk(0.5, 3), mk(0.5, 3), mk(0.55, 3), mk(0.56, 2), mk(0.57, 1), mk(0.6, 0)]);
      near(t.at, 1, 0, "period");
      near(t.newest, 0.56, 1e-12, "newest");
      near(t.oldest, 0.5, 1e-12, "oldest");
      near(t.diff, 0.06, 1e-12, "difference");
    },
  },
  {
    name: "counts, shares and percentages of the same table give the same curve",
    run: () => {
      const counts = run({ text: "cohort,size,p0,p1,p2\na,200,200,100,80\nb,400,400,160," });
      const pcts = run({ text: "cohort,size,p0,p1,p2\na,200,100%,50%,40%\nb,400,100%,40%," });
      const shares = run({ text: "cohort,size,p0,p1,p2\na,200,1,0.5,0.4\nb,400,1,0.4," });
      if (counts.mode !== "count" || pcts.mode !== "percent" || shares.mode !== "share") throw new Error("modes not detected");
      for (const r of [pcts, shares]) r.curve.forEach((p, k) => near(p.value, counts.curve[k].value, 1e-12, `period ${k}`));
      near(counts.curve[1].value, 260 / 600, 1e-12, "pooled period 1");
    },
  },
  {
    name: "a curve that decays towards nothing is declining, with a fitted floor under 3%",
    run: () => {
      const row = (name) => [name, 1000, ...Array.from({ length: 9 }, (_, t) => Math.round(1000 * Math.exp(-0.5 * t)))].join(",");
      const r = run({ text: ["cohort,size,p0,p1,p2,p3,p4,p5,p6,p7,p8", row("a"), row("b")].join("\n") });
      if (r.shape !== "declining") throw new Error(`shape ${r.shape}`);
      if (!(r.floor < 0.03)) throw new Error(`floor ${r.floor}`);
    },
  },
  {
    name: "empty input, too few columns, text in a cell and counts above the size each throw a plain error",
    run: () => {
      throws(() => parse(""), /Paste a cohort table/, "empty");
      throws(() => parse("cohort,size\na,100"), /at least three columns/, "two columns");
      throws(() => parse("cohort,size,p0,p1\na,100,100,lots"), /is not a number/, "text");
      throws(() => parse("cohort,size,p0,p1\nMarch,100,100,120"), /Cohort March has 120 active/, "above size");
    },
  },
  {
    name: "every category has a sourced six-month band, and a band is compared at its period",
    run: () => {
      if (!CATEGORIES.length) throw new Error("no categories");
      for (const [id] of CATEGORIES) {
        const b = BENCHMARKS[id];
        if (!b) throw new Error(`no benchmark for ${id}`);
        if (b.period !== "month 6" || !(b.low > 0 && b.low < b.high && b.high < 1)) throw new Error(`${id}: bad band ${JSON.stringify(b)}`);
        if (!/^https:\/\//.test(b.url || "") || !b.source) throw new Error(`${id}: band has no source`);
      }
      const m = parse(data("vireo.csv"), { unit: "month", benchmark: "consumer-saas" });
      const r = compute(m, {}, { "consumer-saas": { period: "month 6", low: 0.2, high: 0.25, label: "Test band", source: "test", url: "https://example.org" } });
      if (!r.bench || r.bench.at !== 6 || r.bench.where !== "above") throw new Error(`benchmark read as ${JSON.stringify(r.bench)}`);
    },
  },
  {
    name: "the template file matches the tool's copy and runs",
    run: () => {
      if (data("retention-curve-template.csv").trim() !== TEMPLATE.text) throw new Error("template file and TEMPLATE.text differ");
      const r = run({ text: TEMPLATE.text });
      if (r.cohorts.length !== 4 || !Number.isFinite(r.p1)) throw new Error("template did not run");
    },
  },
  {
    name: "the worked cases: Vireo flattens with newer cohorts better, Tangelo flattens, Larkspur smiles",
    run: () => {
      const v = run({ text: data("vireo.csv"), controls: { unit: "month" } });
      if (!(v.shape === "flattening" && v.flat === 5 && v.floor > 0.25 && v.floor < 0.3)) throw new Error(`vireo ${v.shape} ${v.flat} ${v.floor}`);
      if (!(v.trend.diff > 0.04 && v.trend.diff < 0.06)) throw new Error(`vireo trend ${v.trend.diff}`);
      const t = run({ text: data("tangelo.csv"), controls: { unit: "week" } });
      if (!(t.shape === "flattening" && t.floor > 0.35 && t.floor < 0.4 && Math.abs(t.trend.diff) < 0.02)) throw new Error(`tangelo ${t.shape} ${t.floor}`);
      const l = run({ text: data("larkspur.csv"), controls: { unit: "month" } });
      if (!(l.shape === "smiling" && l.smile.lowAt === 6)) throw new Error(`larkspur ${l.shape}`);
    },
  },
];

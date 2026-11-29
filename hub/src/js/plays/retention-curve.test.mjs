// Pins the retention curve reader to values worked out by hand: the
// size-weighted average, where a curve flattens (and that exactly 1.5 points is
// not flat), the floor fit on a curve with a known answer, the smile, and the
// newest-against-oldest trend. Then reading counts against shares, the errors,
// the words the read prints, and the worked cases: their dates against the
// site's today (29 November 2026), their briefs against the tool's numbers, and
// Tangelo against the aha-moment play's numbers for the same customers.
import { readFileSync } from "node:fs";
import { averageCurve, flattensAt, smileOf, fitFloor, cohortTrend, parse, compute, run, render, summary, reach, BENCHMARKS, CATEGORIES, TEMPLATE } from "./retention-curve.js";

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
const meta = () => JSON.parse(readFileSync(new URL("../../../content/plays/retention-curve/meta.json", import.meta.url), "utf8"));
const worked = (id) => run({ text: data(`${id}.csv`), controls: meta().cases[id].controls });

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
    // The low is 24% at period 4; the last two points are 25.2% and 25.5%, both over 1 point above it.
    // At 24.5% they are only 0.5 above, and one good period at the end (24%, then 25.5%) is not a smile.
    name: "a smile is the last two points each at least 1 point above the earlier low",
    run: () => {
      const s = smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.252, 0.255]);
      if (!s || s.lowAt !== 4) throw new Error("missed the smile");
      near(s.high - s.low, 0.015, 1e-12, "rise");
      if (smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.245, 0.245]) !== null) throw new Error("half a point counted as a smile");
      if (smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.24, 0.255]) !== null) throw new Error("one good period at the end counted as a smile");
      // A 1.5 point rise on 500 people is within two standard errors (about 3.9 points); on 100,000 it is not.
      const users = (n) => [n, n, n, n, n, n, n];
      if (smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.252, 0.255], 0.01, users(500)) !== null) throw new Error("noise counted as a smile");
      if (!smileOf([1, 0.4, 0.3, 0.25, 0.24, 0.252, 0.255], 0.01, users(100000))) throw new Error("a clear smile missed");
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
        // The article gives every category's base except enterprise's.
        if (typeof b.base !== "string" || (id !== "enterprise-saas") !== Boolean(b.base)) throw new Error(`${id}: band base ${JSON.stringify(b.base)}`);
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
    name: "the worked cases: Vireo flattens and its newest cohorts match the oldest, Tangelo flattens, Larkspur smiles",
    run: () => {
      const v = worked("vireo");
      if (!(v.shape === "flattening" && v.flat === 5 && v.floor > 0.26 && v.floor < 0.28)) throw new Error(`vireo ${v.shape} ${v.flat} ${v.floor}`);
      if (!(v.trend.at === 1 && Math.abs(v.trend.diff) < 0.01)) throw new Error(`vireo trend ${v.trend.at} ${v.trend.diff}`);
      if (!(v.bench.at === 6 && v.bench.where === "below")) throw new Error(`vireo bench ${v.bench.at} ${v.bench.where}`);
      const t = worked("tangelo");
      if (!(t.shape === "flattening" && t.flat === 5 && t.floor > 0.22 && t.floor < 0.24 && Math.abs(t.trend.diff) < 0.01)) throw new Error(`tangelo ${t.shape} ${t.flat} ${t.floor}`);
      const l = worked("larkspur");
      if (!(l.shape === "smiling" && l.smile.lowAt === 6 && l.smile.at === 10 && l.bench === null)) throw new Error(`larkspur ${l.shape} ${l.bench}`);
    },
  },
  {
    // The site's today is 29 November 2026. A monthly table may run to November 2026 and a weekly one to the
    // week that ends 22 November; Vireo starts no cohort after October 2026. Only Vireo picks a benchmark:
    // Larkspur's table is trials, which no band counts.
    name: "no worked case has data from after 29 November 2026, and only Vireo defaults to a benchmark",
    run: () => {
      const today = Date.UTC(2026, 10, 29);
      for (const id of ["vireo", "tangelo", "larkspur"]) {
        const r = worked(id);
        for (const c of r.cohorts) {
          const [y, m, d] = c.label.split("-").map(Number);
          const end = r.unit === "week" ? Date.UTC(y, m - 1, d + 7 * reach(c) + 6) : Date.UTC(y, m - 1 + reach(c), 1);
          if (end > today) throw new Error(`${id}: cohort ${c.label} has a cell after 29 November 2026`);
          if (id === "vireo" && c.label > "2026-10") throw new Error(`vireo has a cohort after October 2026: ${c.label}`);
        }
      }
      const picked = Object.fromEntries(Object.entries(meta().cases).map(([id, c]) => [id, c.controls.benchmark]));
      if (picked.vireo !== "consumer-saas" || picked.tangelo !== "none" || picked.larkspur !== "none") throw new Error(`benchmarks ${JSON.stringify(picked)}`);
    },
  },
  {
    name: "each worked case's brief states the numbers the tool reads from its table",
    run: () => {
      const cases = meta().cases;
      const says = (id, phrases) => {
        for (const p of phrases) if (!cases[id].brief.includes(p)) throw new Error(`${id} brief does not say "${p}"`);
      };
      const p0 = (x) => `${Math.round(x * 100)}%`;
      const v = worked("vireo");
      says("vireo", [`from month ${v.flat}`, `about ${p0(v.floor)}`, `month 6, at ${p0(v.curve[6].value)}`, `the ${p0(v.bench.low)} the Consumer SaaS benchmark calls good`, "within a point"]);
      const t = worked("tangelo");
      says("tangelo", [`from week ${t.flat}`, `about ${p0(t.floor)}`, "just over a third"]);
      if (!(t.p1 > 1 / 3 && t.p1 < 0.4)) throw new Error(`tangelo week 1 ${t.p1} is not just over a third`);
      const l = worked("larkspur");
      says("larkspur", [`about ${p0(l.smile.low)} at month ${l.smile.lowAt}`, `about ${p0(l.smile.high)} by month ${l.smile.at}`, "No benchmark"]);
    },
  },
  {
    // The aha-moment play's Tangelo case: 39.7% of new customers order twice in their first 14 days, and 35.8%
    // order at all in weeks 6 to 8. An order in week 1 is a second order inside 14 days, and one week cannot
    // beat a three-week window, so this table, counting orders, has to stay under both.
    name: "Tangelo's weekly orders fit the aha-moment play's numbers for the same customers",
    run: () => {
      const t = worked("tangelo");
      for (const c of t.cohorts) if (c.shares[1] != null && !(c.shares[1] < 0.397)) throw new Error(`${c.label}: week 1 is ${c.shares[1]}`);
      for (const k of [6, 7, 8]) if (!(t.curve[k].value < 0.358)) throw new Error(`week ${k} is ${t.curve[k].value}`);
    },
  },
  {
    name: "a good shape that ends below the band's good line reads amber, and the read names whom the band counts",
    run: () => {
      const v = render(worked("vireo"));
      if (!/pverdict t-warn/.test(v) || !/your month 6 retention of 29% is below the 40% they call good/.test(v)) throw new Error("Vireo's read is not amber, or misses the good line");
      if (!/Consumer SaaS band counts people who started a paid subscription/.test(v)) throw new Error("the band's base is not named");
      const social = render(run({ text: data("vireo.csv"), controls: { unit: "month", benchmark: "consumer-social" } }));
      if (!/pverdict t-ok/.test(social) || !/between the 25% they call good and the 45% they call great/.test(social)) throw new Error("inside the band is not a green read");
      const ent = render(run({ text: data("vireo.csv"), controls: { unit: "month", benchmark: "enterprise-saas" } }));
      if (!/below the 70% they call good/.test(ent) || !/does not say whom the Enterprise SaaS band counts/.test(ent)) throw new Error("enterprise read or base note missing");
    },
  },
  {
    name: "a fitted floor is never above the last judged point of a curve that is still falling",
    run: () => {
      for (const curve of [[100, 45, 42, 40, 38, 36, 34, 32], [100, 50, 47, 44, 41, 38, 35, 32]]) {
        const rows = Array.from({ length: 8 }, (_, i) => [`2026-0${i + 1}`, 1000, ...curve.map((v, k) => (k <= 7 - i ? v * 10 : ""))].join(","));
        const r = run({ text: ["cohort,size,p0,p1,p2,p3,p4,p5,p6,p7", ...rows].join("\n") });
        if (!(r.floorHow === "fit" && r.floor <= r.judged[r.J] + 1e-12)) throw new Error(`floor ${r.floor} above last point ${r.judged[r.J]}`);
      }
      const t = run({ text: TEMPLATE.text });
      if (!(t.floor < t.judged[t.J])) throw new Error(`template floor ${t.floor} above ${t.judged[t.J]}`);
    },
  },
  {
    name: "a smiling curve's floor is its low point, and a flat one's is the mean of the last three judged points",
    run: () => {
      const l = run({ text: data("larkspur.csv") });
      if (!(l.floorHow === "low" && l.floor === l.judged[l.smile.lowAt])) throw new Error(`larkspur floor ${l.floorHow} ${l.floor}`);
      const v = run({ text: data("vireo.csv") });
      near(v.floor, (v.judged[v.J] + v.judged[v.J - 1] + v.judged[v.J - 2]) / 3, 1e-12, "vireo floor");
    },
  },
  {
    // Cohort A alone reached period 3: the average is drawn there but not judged.
    name: "periods that rest on one cohort are not judged, unless the table has only one cohort",
    run: () => {
      const r = run({ text: "cohort,size,p0,p1,p2,p3\nA,1000,1000,400,300,100\nB,1000,1000,400,300," });
      if (r.J !== 2 || r.thinTail !== 1) throw new Error(`J ${r.J}, thin ${r.thinTail}`);
      const one = run({ text: "cohort,size,p0,p1,p2,p3,p4\nA,1000,1000,400,300,290,285" });
      if (one.J !== 4) throw new Error(`one cohort judged to ${one.J}`);
    },
  },
  {
    name: "fewer than four judged points give no floor and an unclear shape",
    run: () => {
      const r = run({ text: "cohort,size,p0,p1,p2\nA,1000,1000,400,300\nB,1000,1000,400,300" });
      if (r.shape !== "unclear" || Number.isFinite(r.floor)) throw new Error(`${r.shape} ${r.floor}`);
    },
  },
  {
    name: "a curve flat at 3% is flattening, and one flat at 2% is declining",
    run: () => {
      const mk = (f) => run({ text: ["cohort,size,p0,p1,p2,p3,p4,p5", ...["A", "B", "C"].map((n) => [n, 1000, 1000, 100, 40, f, f, f].join(","))].join("\n") });
      if (mk(30).shape !== "flattening") throw new Error("3% not flattening");
      if (mk(20).shape !== "declining") throw new Error("2% not declining");
    },
  },
  {
    name: "date labels are sorted oldest first, and other labels newest first are turned round",
    run: () => {
      const rows = ["2026-03,1000,1000,500,", "2026-02,1000,1000,450,400", "2026-01,1000,1000,400,350"];
      const s = parse(["cohort,size,p0,p1,p2", ...rows].join("\n"));
      if (s.reordered !== "sorted" || s.cohorts[0].label !== "2026-01") throw new Error("dates not sorted");
      const t = parse(["cohort,size,p0,p1,p2", "March,1000,1000,500,", "February,1000,1000,450,400", "January,1000,1000,400,350"].join("\n"));
      if (t.reordered !== "reversed" || t.cohorts[0].label !== "January") throw new Error("not turned round");
      const tr = compute(s, {}).trend;
      if (!(tr.newestLabels[0] === "2026-03" && tr.diff > 0)) throw new Error(`trend ${JSON.stringify(tr)}`);
    },
  },
  {
    name: "percentages over 100, decimal commas, missing % signs and gaps in the period columns each throw a plain error",
    run: () => {
      throws(() => parse("cohort,size,p0,p1\nA,1000,100%,140%\nB,1000,100%,40%"), /more than 100%/, "140%");
      throws(() => parse("cohort;size;p0;p1\nA;1000;100%;40,5%\nB;1000;100%;41,5%"), /comma for decimals/, "decimal comma");
      throws(() => parse("cohort,size,p0,p1,p2\nA,1000,100,40,30\nB,2000,100,41,"), /look like percentages/, "no % sign");
      throws(() => parse("cohort,size,p0,p1,p2\nA,1000,100,40,30"), /look like percentages/, "no % sign, one row");
      throws(() => parse("cohort,size,p0,p1,p2\nA,1000,1000,400,300\nB,1000,100%,41%,"), /one format for the whole table/, "mixed formats");
      throws(() => parse("cohort,size,alpha,beta\nA,1000,1000,400"), /is not a period/, "named columns");
      throws(() => parse("cohort,size,d0,d1,d7,d30\nA,1000,1000,400,250,150\nB,1000,1000,420,260,"), /must run 0, 1, 2/, "day 7 after day 1");
      throws(() => parse("cohort,users,week 1,week 2\nA,1000,600,520\nB,1000,610,"), /Add a period 0 column/, "no period 0");
      throws(() => parse("cohort,size,p0,p1\nA,1000,1000,-4\nB,1000,1000,400"), /below zero/, "negative");
      throws(() => parse("cohort,size,p0,p1\nA,0,0,0\nB,1000,1000,400"), /has no size/, "size zero");
      if (parse("cohort,size,p0,p1,p2,\nA,1000,1000,400,300,\nB,1000,1000,410,,").periods !== 3) throw new Error("trailing empty column kept");
    },
  },
  {
    name: "the read never contradicts the stat row, and a rise is never printed as a negative loss",
    run: () => {
      const flatLow = run({ text: ["cohort,size,p0,p1,p2,p3,p4,p5", ...["A", "B", "C"].map((n) => [n, 1000, 1000, 100, 40, 21, 20, 20].join(","))].join("\n") });
      const html = render(flatLow);
      if (/does not flatten/.test(html) && flatLow.flat != null) throw new Error("a flat curve read as not flattening");
      const rising = run({ text: ["cohort,size,p0,p1,p2,p3,p4,p5,p6", ...["A", "B", "C"].map((n) => [n, 1000, 1000, 500, 400, 350, 330, 300, 305].join(","))].join("\n") });
      if (/lost (only )?-/.test(render(rising) + summary(rising))) throw new Error("a rise printed as a negative loss");
    },
  },
  {
    name: "a benchmark is compared at its period only when two or more cohorts reached it",
    run: () => {
      const r = run({ text: TEMPLATE.text, controls: { benchmark: "consumer-saas" } });
      if (Number.isFinite(r.bench.value)) throw new Error("month 6 of one cohort compared with the band");
      const w = run({ text: data("tangelo.csv"), controls: { unit: "week", benchmark: "consumer-saas" } });
      if (w.bench.matches) throw new Error("a monthly band drawn on a weekly table");
    },
  },
  {
    name: "blank cells, thousands separators and a missing size column are read as the same table",
    run: () => {
      const a = run({ text: 'cohort,size,p0,p1,p2\nA,"1,000","1,000",400,300\nB,"2,000","2,000",820,n/a\nC,"1,500","1,500",-,' });
      const b = run({ text: "cohort,p0,p1,p2\nA,1000,400,300\nB,2000,820,\nC,1500,," });
      a.curve.forEach((p, k) => near(p.value, b.curve[k].value, 1e-12, `period ${k}`));
      near(a.curve[1].value, 1220 / 3000, 1e-12, "period 1 pools A and B only");
      if (b.hasSize || b.cohorts[1].size !== 2000) throw new Error("size not taken from period 0");
      // Shares with no size column: each cohort counts once, and the words must not say "weighted by size".
      const eq = run({ text: "cohort,p0,p1,p2,p3,p4\nA,100%,40%,30%,28%,27%\nB,100%,60%,50%,45%,\nC,100%,41%,31%,," });
      near(eq.curve[1].value, (0.4 + 0.6 + 0.41) / 3, 1e-12, "plain mean");
      const words = render(eq) + summary(eq);
      if (!/counted equally/.test(words) || /weighted by size|size-weighted/.test(words)) throw new Error("an unweighted average described as weighted by size");
    },
  },
  {
    // Four cohorts past period 0: the newest two against the oldest two, at period 2.
    name: "with under six cohorts, the trend compares the newest half with the oldest half",
    run: () => {
      const mk = (p1, p2, reach) => ({ size: 100, shares: [1, p1, p2].map((v, k) => (k <= reach ? v : null)) });
      const t = cohortTrend([mk(0.5, 0.4, 2), mk(0.5, 0.4, 2), mk(0.52, 0.42, 2), mk(0.54, 0.44, 2)]);
      if (t.k !== 2 || t.at !== 2) throw new Error(`k ${t.k} at ${t.at}`);
      near(t.diff, 0.03, 1e-12, "difference");
    },
  },
  {
    name: "a benchmark band reads below, within or above, and a floor band compares the floor",
    run: () => {
      const m = parse(data("vireo.csv"), { unit: "month", benchmark: "x" });
      const at = (low, high, period = "month 6") => compute(m, {}, { x: { period, low, high, label: "x", source: "x", url: "https://example.org" } }).bench;
      if (at(0.4, 0.7).where !== "below" || at(0.2, 0.4).where !== "within" || at(0.1, 0.2).where !== "above") throw new Error("month 6 band misread");
      const f = at(0.2, 0.3, "month");
      if (f.at !== null || f.value !== compute(m, {}).floor || f.where !== "within") throw new Error("floor band misread");
    },
  },
  {
    name: "the read and the stat row print the numbers the maths produced",
    run: () => {
      const v = run({ text: data("vireo.csv"), controls: { unit: "month", benchmark: "consumer-saas" } });
      const html = render(v);
      for (const s of [`Month ${v.flat}`, `${(v.floor * 100).toFixed(1)}%`, `about ${Math.round(v.floor * 100)}%`, `${(v.p1 * 100).toFixed(1)}%`, `month 6 retention of ${Math.round(v.curve[6].value * 100)}%`])
        if (!html.includes(s)) throw new Error(`"${s}" missing from the read`);
      if (/points (more|less) at month/.test(html)) throw new Error("a trend sentence for a gap under 2 points");
      // Vireo's and Tangelo's gaps are a few hundredths of a point below zero: that is +0.0, not -0.0.
      for (const r of [v, worked("tangelo")]) if (/-0\.0 pts/.test(render(r) + summary(r))) throw new Error("a gap of zero printed as -0.0 pts");
    },
  },
];


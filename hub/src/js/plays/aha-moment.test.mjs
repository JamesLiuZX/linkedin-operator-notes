// Pins the aha moment finder's arithmetic to values worked out by hand: the
// Matthews correlation of small 2x2 tables, the thresholds it tries, ties
// between thresholds, and the ranking rule that stops a rare action winning on
// a big rate alone. Then the reading rules, the errors, and the worked cases.
import { readFileSync } from "node:fs";
import { mcc, p95, thresholds, scan, bestOf, parse, compute, run, humanise, TEMPLATE } from "./aha-moment.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const same = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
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
const data = (name) => readFileSync(new URL(`../../../content/plays/aha-moment/data/${name}`, import.meta.url), "utf8");

export default [
  {
    // 10 people, 4 did it, 5 stayed, 3 did both: TP 3, FP 1, FN 2, TN 4.
    // (3 x 4 - 1 x 2) / sqrt(4 x 5 x 5 x 6) = 10 / sqrt(600) = 0.408248.
    name: "the score of a 2x2 table is the Matthews correlation, 10 / sqrt(600)",
    run: () => near(mcc(10, 4, 5, 3), 10 / Math.sqrt(600), 1e-12, "mcc"),
  },
  {
    name: "the score is 1 for a perfect split, -1 for the reverse, 0 for no relation, n/a when everyone did it",
    run: () => {
      near(mcc(10, 5, 5, 5), 1, 1e-12, "perfect");
      near(mcc(10, 5, 5, 0), -1, 1e-12, "reverse");
      near(mcc(100, 50, 40, 20), 0, 1e-12, "independent");
      if (!Number.isNaN(mcc(10, 10, 5, 5))) throw new Error("everyone did it should give NaN");
    },
  },
  {
    // 94 zeros and 6 forties: the 95th value of 100 is 40. 40^(i/11) for i = 0..11, rounded and kept rising.
    name: "thresholds run 1 to the 95th percentile, and past 12 they spread on a log scale",
    run: () => {
      same(thresholds([0, 0, 1, 2, 3]), [1, 2, 3], "small");
      const wide = [...Array(94).fill(0), ...Array(6).fill(40)];
      near(p95(wide), 40, 0, "p95");
      same(thresholds(wide), [1, 2, 3, 4, 5, 6, 7, 10, 15, 20, 29, 40], "wide");
      same(thresholds([0, 0, 0]), [1], "all zero still tries 1");
    },
  },
  {
    // values 0,1,2,3,0,1 and stayed 0,1,1,1,0,0. At 1 or more: 4 did it, 3 of them stayed, 0 of the other 2.
    // At 2 or more: 2 did it, both stayed, 1 of the other 4. Both score 6 / sqrt(72) = 0.7071.
    name: "a threshold's stay rates and lift by hand, and a tie keeps the lower threshold",
    run: () => {
      const rows = scan([0, 1, 2, 3, 0, 1], [0, 1, 1, 1, 0, 0]);
      same(rows.map((r) => r.t), [1, 2, 3], "thresholds");
      near(rows[0].pd, 0.75, 1e-12, "stayed if did at 1");
      near(rows[0].pn, 0, 1e-12, "stayed if not at 1");
      near(rows[0].coverage, 4 / 6, 1e-12, "coverage at 1");
      near(rows[1].pn, 0.25, 1e-12, "stayed if not at 2");
      near(rows[0].score, 6 / Math.sqrt(72), 1e-12, "score at 1");
      near(rows[1].score, 6 / Math.sqrt(72), 1e-12, "score at 2");
      near(rows[2].score, 3 / Math.sqrt(45), 1e-12, "score at 3");
      near(bestOf(rows).t, 1, 0, "best threshold");
    },
  },
  {
    // 100 people, 30 stayed. A: 30 did it, 18 stayed: (1800 - 900) / 2100 = 0.4286.
    // B: 3 did it, all stayed: (300 - 90) / sqrt(3 x 97 x 30 x 70) = 0.2686. B's rate is higher; A ranks first.
    name: "a common action with a real lift outranks a rare one where every doer stayed",
    run: () => {
      const lines = ["user_id,a,b,retained"];
      for (let i = 0; i < 100; i++) {
        const kept = i < 30;
        const a = kept ? i < 18 : i < 42;
        const b = i < 3;
        lines.push(`u${i},${a ? 1 : 0},${b ? 1 : 0},${kept ? 1 : 0}`);
      }
      const r = compute(parse(lines.join("\n")));
      same(r.behaviours.map((b) => b.name), ["a", "b"], "ranking");
      near(r.behaviours[0].best.score, 900 / 2100, 1e-12, "score a");
      near(r.behaviours[1].best.score, 210 / Math.sqrt(3 * 97 * 30 * 70), 1e-12, "score b");
      near(r.behaviours[1].best.pd, 1, 0, "every b doer stayed");
    },
  },
  {
    name: "the outcome is found by name, churned is read the other way round, blanks count as zero",
    run: () => {
      const m = parse("customer,set_rule,orders_14d,ordered_weeks_6_to_8\nc1,1,2,1\nc2,0,,0\nc3,1,1,0\nc4,0,3,1");
      if (m.outcome !== "ordered_weeks_6_to_8") throw new Error(`picked ${m.outcome}`);
      same(m.candidates, ["set_rule", "ordered_weeks_6_to_8"], "0/1 columns offered");
      same(m.behaviours.find((b) => b.name === "orders_14d").values, [2, 0, 1, 3], "blank as zero");
      same(m.unit, ["customer", "customers", "who"], "unit from the id column");
      const c = parse("user,x,churned\na,1,0\nb,0,1\nc,2,0\nd,0,1");
      if (!c.inverted) throw new Error("churned should be inverted");
      same(c.y, [1, 0, 1, 0], "stayed is 1 - churned");
      const pick = parse("user,x,flag,retained\na,1,1,0\nb,0,0,1\nc,2,1,1", { outcome: "flag" });
      if (pick.outcome !== "flag") throw new Error("the chosen outcome column was ignored");
    },
  },
  {
    name: "column names become words and a window",
    run: () => {
      same(humanise("teammates_active_7d"), { label: "Teammates active", days: 7 }, "7d");
      same(humanise("orders_14d"), { label: "Orders", days: 14 }, "14d");
      same(humanise("plans_in_first_7_days"), { label: "Plans", days: 7 }, "first 7 days");
      same(humanise("saved_list_items"), { label: "Saved list items", days: null }, "no window");
    },
  },
  {
    name: "empty input, a single row and a table where everyone stayed each throw a plain error",
    run: () => {
      throws(() => parse(""), /Paste a table/, "empty");
      throws(() => parse("user,x,retained\na,1,1"), /Only 1 row/, "one row");
      throws(() => parse("user,x,retained\na,1,1\nb,0,1"), /same outcome/, "all stayed");
      throws(() => parse("user,x,y\na,2,3\nb,4,5"), /only 0 and 1/, "no outcome");
      throws(() => parse("user,plan,retained\na,pro,1\nb,free,0"), /no column of early actions/, "no actions");
    },
  },
  {
    name: "the template file matches the tool's copy and runs",
    run: () => {
      if (data("aha-moment-template.csv").trim() !== TEMPLATE.text) throw new Error("template file and TEMPLATE.text differ");
      const r = run({ text: TEMPLATE.text });
      if (r.n !== 8 || !r.top) throw new Error("template did not run");
    },
  },
  {
    name: "Larkspur: a second active person is the top candidate, view links come second, plans created is the trap",
    run: () => {
      const r = run({ text: data("larkspur.csv") });
      same(r.behaviours.slice(0, 2).map((b) => [b.name, b.best.t]), [["teammates_active_7d", 1], ["view_links_shared_7d", 1]], "top two");
      if (!(r.trap && r.trap.b.name === "plans_created_7d" && r.trap.x.coverage < 0.1)) throw new Error("plans created should be flagged as a small-group trap");
    },
  },
  {
    name: "Tangelo and Vireo: a second order, and a first shared recap, come out on top",
    run: () => {
      const t = run({ text: data("tangelo.csv") });
      same([t.top.name, t.top.best.t, t.behaviours[1].name], ["orders_14d", 2, "app_opens_14d"], "tangelo");
      const v = run({ text: data("vireo.csv") });
      same([v.top.name, v.top.best.t], ["recaps_shared_7d", 1], "vireo");
    },
  },
];

// Pins the aha moment finder's arithmetic to values worked out by hand: the
// Matthews correlation of small 2x2 tables, the thresholds it tries, ties
// between thresholds and between actions, the Wilson ranges, and the ranking
// rule that stops a rare action winning on a big rate alone. Then the reading
// rules (outcome, ids, blanks, stray values), the errors, the verdicts and
// notes a reader sees, and the worked cases.
import { readFileSync } from "node:fs";
import { mcc, p95, thresholds, scan, bestOf, parse, compute, run, render, summary, humanise, phrase, split, TEMPLATE } from "./aha-moment.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const same = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};
const yes = (cond, what) => {
  if (!cond) throw new Error(what);
};
const has = (text, part, what) => yes(text.includes(part), `${what}: no "${part}" in the output`);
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
/** The verdict's tone and its text without tags. */
const read = (html) => {
  const m = /class="pverdict t-(\w+)"><span>[^<]*<\/span><p>([\s\S]*?)<\/p>/.exec(html);
  if (!m) throw new Error("no verdict in the output");
  return { tone: m[1], text: m[2].replace(/<[^>]+>/g, "") };
};
const table = (header, rows) => [header, ...rows].join("\n");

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
    name: "a threshold's stay rates by hand, and a tie keeps the lower threshold",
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
    // The same table at 1 or more. Lift is 0.75 - 0. Wilson 95% for 3 of 4: 30.1% to 95.4%; for 0 of 2: 0% to 65.8%.
    name: "the lift is the gap in stay rates, and each rate carries its Wilson 95% range",
    run: () => {
      const [r] = scan([0, 1, 2, 3, 0, 1], [0, 1, 1, 1, 0, 0]);
      near(r.lift, 0.75, 1e-12, "lift");
      near(r.ciD[0], 0.30064, 1e-5, "doers low");
      near(r.ciD[1], 0.95441, 1e-5, "doers high");
      near(r.ciN[0], 0, 1e-12, "rest low");
      near(r.ciN[1], 0.65762, 1e-5, "rest high");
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
    // 100 users, 50 stayed. a: 20 did it (15 stayed, 5 left), so (1,500 - 1,000) / sqrt(20 x 80 x 50 x 50) = 0.25.
    // b: 80 did it (45 stayed, 35 left), so (4,500 - 4,000) / 2,000 = 0.25 as well.
    name: "equal scores rank the wider-reach action first, then the earlier column",
    run: () => {
      const rows = ["user_id,a,b,retained"];
      for (let i = 0; i < 100; i++) rows.push(`u${i},${i < 15 || (i >= 50 && i < 55) ? 1 : 0},${i < 45 || (i >= 50 && i < 85) ? 1 : 0},${i < 50 ? 1 : 0}`);
      const r = run({ text: rows.join("\n") });
      near(r.behaviours[0].best.score, 0.25, 1e-12, "b scores 0.25");
      near(r.behaviours[1].best.score, 0.25, 1e-12, "a scores 0.25");
      same(r.behaviours.map((b) => b.name), ["b", "a"], "80% reach before 20%");
      const twin = ["who,b_first,a_second,retained"];
      for (let i = 0; i < 30; i++) twin.push(`p${i},${i < 12 ? 1 : 0},${i < 12 ? 1 : 0},${i < 10 || i > 25 ? 1 : 0}`);
      const t = run({ text: twin.join("\n") });
      same(t.behaviours.map((b) => b.name), ["b_first", "a_second"], "identical columns keep their order");
      same(t.idName, "who", "a text first column is the id");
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
    name: "the outcome word decides, a first-days window marks an action, and a negated churn word is not inverted",
    run: () => {
      same(parse("user_id,retained,invited_7d\nu1,1,1\nu2,0,0\nu3,1,0\nu4,0,1").outcome, "retained", "retained beats a later 0/1 action");
      same(parse("user_id,x,retained_w2,retained_w4\nu1,1,1,0\nu2,0,0,1\nu3,2,1,1\nu4,0,0,0").outcome, "retained_w4", "a tie goes to the later column");
      const paid = ["user_id,invites_7d,paid_7d,active_week_4"];
      for (let i = 0; i < 30; i++) paid.push(`u${i},${i % 3},${i % 2},${i < 12 ? 1 : 0}`);
      same(parse(paid.join("\n")).outcome, "active_week_4", "paid in the first 7 days is an action, not the outcome");
      same(parse("user_id,x,paid_within_30d\nu1,1,1\nu2,0,0\nu3,1,0").outcome, "paid_within_30d", "a 30-day window is still an outcome");
      const not = parse("user_id,invites_7d,not_churned\nu1,1,1\nu2,0,0\nu3,1,1\nu4,0,0");
      same([not.inverted, not.y], [false, [1, 0, 1, 0]], "not_churned keeps 1 as stayed");
      same(parse("user_id,x,non_lapsed\nu1,1,1\nu2,0,0").inverted, false, "non_lapsed keeps 1 as stayed");
    },
  },
  {
    name: "a blank or NULL outcome leaves the row out and is counted; NULL and n/a in an action count as zero",
    run: () => {
      const r = run({ text: "user_id,x,retained\nu1,1,1\nu2,2,\nu3,0,0\nu4,1,NULL\nu5,3,1\nu6,0,0" });
      same([r.n, r.kept, r.dropped], [4, 2, 2], "n, kept, dropped");
      near(r.base, 0.5, 1e-12, "the share who stayed is over the rows kept");
      has(render(r), "2 rows with no outcome left out", "stat row");
      has(render(run({ text: "user_id,x,retained\nu1,1,1\nu2,2,\nu3,0,0\nu4,1,0" })), "1 row with no outcome left out", "one row, singular");
      same(parse("user_id,invites,retained\nu1,2,1\nu2,n/a,0\nu3,NA,1\nu4,-,0").behaviours[0].values, [2, 0, 0, 0], "missing markers");
    },
  },
  {
    name: "ids, text, constant and percentage columns are left out with a reason; yes and no are read as 1 and 0",
    run: () => {
      const m = parse("user_id,team_id,same,plan,share,invited,retained\nu1,7,2,pro,40%,yes,1\nu2,7,2,free,10%,no,0\nu3,8,2,pro,55%,Y,1\nu4,8,2,free,5%,N,0");
      same(
        m.ignored,
        [
          { name: "team_id", why: "an id, not an action" },
          { name: "same", why: "the same for everyone" },
          { name: "plan", why: "text, not numbers" },
          { name: "share", why: "a percentage, not a count" },
        ],
        "ignored"
      );
      same(m.behaviours.map((b) => [b.name, b.values]), [["invited", [1, 0, 1, 0]]], "yes and no");
      const n = parse("n,invites_7d,retained\n1,1,1\n2,0,0\n3,1,1\n4,0,0\n5,1,0\n6,0,1");
      same([n.idName, n.ignored], ["n", [{ name: "n", why: "read as the id" }]], "a first column counting 1, 2, 3 is the id");
      throws(() => parse("user_id,share,retained\nu1,50%,1\nu2,20%,0"), /no column of early actions to test\. Left out: share \(a percentage, not a count\)/, "only a share");
    },
  },
  {
    name: "a stray value in the outcome stops the run, a row split at a comma stops it, and a semicolon file reads 1,5 as 1.5",
    run: () => {
      const vireo = data("vireo.csv").trim().split("\n");
      throws(() => run({ text: vireo.map((l, k) => (k === 5 ? l.replace(/,\d$/, ",2") : l)).join("\n") }), /active_week_4 looks like the outcome, but the row for h-0005 holds "2"/, "stray 2");
      throws(() => run({ text: vireo.map((l, k) => (k === 5 ? l.replace(/,\d$/, ",2") : l)).join("\n"), controls: { outcome: "active_week_4" } }), /looks like the outcome/, "stray 2 after a run");
      throws(() => parse("user_id,x,retained\nu1,1,1\nu2,0,2\nu3,2,0\nu4,1,1\nu5,0,0\nu6,1,1\nu7,0,0\nu8,1,1\nu9,0,0\nu10,3,1"), /retained looks like the outcome, but the row for u2 holds "2"/, "the only outcome has a stray value");
      const nul = run({ text: vireo.map((l, k) => (k > vireo.length - 121 ? l.replace(/,\d$/, ",NULL") : l)).join("\n") });
      same([nul.outcome, nul.n, nul.dropped, nul.top.name], ["active_week_4", 1200, 120, "recaps_shared_7d"], "NULL outcomes are left out");
      throws(() => parse("user_id,messages_7d,invites_7d,retained\nu1,1,200,0,1\nu2,3,1,0"), /starts with "u1" has 5 cells, but the header has 4/, "ragged row");
      same(parse("user_id,x,retained,\nu1,1,1,\nu2,0,0,").y, [1, 0], "a trailing comma is fine");
      same(parse("user_id;hours;retained\nu1;1,5;1\nu2;0,5;0\nu3;2,5;1\nu4;0;0").behaviours[0].values, [1.5, 0.5, 2.5, 0], "decimal commas");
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
    name: "column names become words and a window, and one day reads as the first day",
    run: () => {
      same(humanise("teammates_active_7d"), { label: "Teammates active", days: 7 }, "7d");
      same(humanise("orders_14d"), { label: "Orders", days: 14 }, "14d");
      same(humanise("plans_in_first_7_days"), { label: "Plans", days: 7 }, "first 7 days");
      same(humanise("saved_list_items"), { label: "Saved list items", days: null }, "no window");
      same(phrase({ label: "Invites", days: 1, binary: false, best: { t: 2 } }), "Invites at least 2 on the first day", "one day");
    },
  },
  {
    name: "shares on screen add to 100% and keep a decimal under 1%",
    run: () => {
      same(split(0.125), ["13%", "87%"], "1 of 8");
      same(split(0.004), ["0.4%", "99.6%"], "4 of 1,000");
      same(split(0.995), ["99.5%", "0.5%"], "near everyone");
      same(split(0.5), ["50%", "50%"], "half");
    },
  },
  {
    // Vireo: no other action beats recaps shared by 5 points among 14 or more hosts.
    // 300 users, 100 stayed: a is done by 60 stayers and 40 leavers. rare is done by 9 stayers, under the floor of 10; one more makes 10.
    name: "the trap needs a rate 5 points above the top among at least 10 people (and 1%) on each side",
    run: () => {
      if (run({ text: data("vireo.csv") }).trap !== null) throw new Error("vireo has no trap");
      const rows = ["user_id,a,rare,retained"];
      for (let i = 0; i < 300; i++) rows.push(`u${i},${(i < 100 ? i < 60 : i < 140) ? 1 : 0},${i < 9 ? 1 : 0},${i < 100 ? 1 : 0}`);
      if (run({ text: rows.join("\n") }).trap !== null) throw new Error("9 people is under the floor of 10");
      rows.push("u300,0,1,1");
      const r = run({ text: rows.join("\n") });
      yes(r.trap && r.trap.b.name === "rare" && r.trap.x.doers === 10, "10 people is at the floor");
    },
  },
  {
    // 1,000 users: a done by half, 40% of them stay against 22.6% of the rest, 313 stay in all:
    // 0.087 / sqrt(0.313 x 0.687) = 0.1876. rare: 13 of 30 stay (43.3%), under 5 points above 40%, so no trap.
    name: "a score of 0.15 or more is a lead worth testing; under twice the rate says so; under 5 points above the top is no trap",
    run: () => {
      const rows = ["user_id,a,rare,retained"];
      for (let i = 0; i < 1000; i++) {
        const a = i < 500;
        const stayed = (a ? i < 200 : i < 600) || (i >= 900 && i < 913);
        rows.push(`u${i},${a ? 1 : 0},${i >= 900 && i < 930 ? 1 : 0},${stayed ? 1 : 0}`);
      }
      const r = run({ text: rows.join("\n") });
      near(r.top.best.score, 0.087 / Math.sqrt(0.313 * 0.687), 1e-9, "top score");
      const v = read(render(r));
      same(v.tone, "c", "0.19 is a lead worth testing");
      has(v.text, "That is only 1.8 times the rate of the rest, short of the rule of thumb of at least twice.", "ratio");
      if (r.trap !== null) throw new Error(`no trap expected, got ${r.trap.b.name} at ${r.trap.x.pd}`);
    },
  },
  {
    name: "the verdict bands: under 0.05 is no lead, 0.05 to 0.15 weak, negative says check the outcome, no split says so",
    run: () => {
      const weak = ["user_id,x,retained"];
      const none = ["user_id,x,retained"];
      for (let i = 0; i < 1000; i++) {
        weak.push(`u${i},${i % 2},${(i % 2 ? i % 100 < 40 : i % 100 < 30) ? 1 : 0}`);
        none.push(`u${i},${i % 2},${i % 4 < 2 ? 1 : 0}`);
      }
      same(read(render(run({ text: weak.join("\n") }))).tone, "warn", "0.10 is a weak lead");
      const n = run({ text: none.join("\n") });
      const nh = render(n);
      same(read(nh).tone, "bad", "0.00 is no lead");
      has(nh, "<span>Highest score</span>", "the stat row does not call it a candidate");
      has(summary(n), "No real candidate. Highest score: X.", "nor does the copied result");
      // 100 users, 30 stayed; errors done by 3 stayers and 50 leavers: score -0.56.
      const neg = ["user_id,errors_7d,retained"];
      for (let i = 0; i < 100; i++) neg.push(`u${i},${(i < 30 ? i < 3 : i < 80) ? 1 : 0},${i < 30 ? 1 : 0}`);
      const g = read(render(run({ text: neg.join("\n") })));
      same(g.tone, "bad", "negative is bad");
      has(g.text, "Every action here goes with leaving, not staying: the best score is -0.56.", "negative wording");
      has(g.text, "rename the column, for example to churned", "how to flip it");
      has(read(render(run({ text: "user_id,share,retained\nu1,0.5,1\nu2,0.2,0\nu3,0.7,1" }))).text, "No action splits the users", "no split");
      const mixed = run({ text: "user_id,x,share,retained\nu1,1,0.5,1\nu2,0,0.2,0\nu3,2,0.7,1\nu4,0,0.1,0" });
      same([mixed.noSplit, mixed.behaviours.map((b) => b.name)], [["share"], ["x"]], "a share column is listed, not ranked");
      has(render(mixed), "No whole-number threshold splits the users for share", "the note");
    },
  },
  {
    // 300 users, 100 stayed. a at 1 or more: 100 did it, 60 stayed (score 0.40). At 5 or more: 20 did it, 17 stayed (85%).
    name: "the top candidate's own higher thresholds are not called a trap; they are in the every-threshold table",
    run: () => {
      const rows = ["user_id,a,retained"];
      for (let i = 0; i < 300; i++) rows.push(`u${i},${i < 17 || (i >= 100 && i < 103) ? 5 : i < 60 || (i >= 100 && i < 140) ? 1 : 0},${i < 100 ? 1 : 0}`);
      const r = run({ text: rows.join("\n") });
      same([r.top.best.t, r.top.rows.length], [1, 5], "best at 1, five thresholds tried");
      near(r.top.best.score, 0.4, 1e-12, "score at 1");
      near(r.top.rows[4].pd, 0.85, 1e-12, "stayed at 5 or more");
      same(r.trap, null, "no trap");
      has(render(r), "Every threshold tried for a", "the table");
    },
  },
  {
    name: "a strong lead reached by few, by nearly all, or on few rows is a warning, not a green light",
    run: () => {
      // Larkspur without the teammate and invite columns: plans created at 6 or more tops the ranking with 6% reach.
      const lark = data("larkspur.csv").trim().split("\n").map((l) => l.split(","));
      const r = run({ text: lark.map((c) => [0, 1, 4, 5, 6].map((i) => c[i]).join(",")).join("\n") });
      same([r.top.name, r.top.best.t], ["plans_created_7d", 6], "plans created comes top");
      const v = read(render(r));
      same(v.tone, "warn", "small group");
      has(v.text, "6% of workspaces get there", "reach");
      has(v.text, "That is a small group: it may describe your power users", "small group wording");
      // 1,000 users, 300 stayed: 90% opened the app, and 5 of the 100 who did not stayed.
      const most = ["user_id,opened_app_7d,retained"];
      for (let i = 0; i < 1000; i++) most.push(`u${i},${i < 900 ? 1 : 0},${(i < 900 ? i < 295 : i < 905) ? 1 : 0}`);
      const m = read(render(run({ text: most.join("\n") })));
      same(m.tone, "warn", "near universal");
      has(m.text, "Most users already get there", "near universal wording");
      const t = read(render(run({ text: TEMPLATE.text })));
      same(t.tone, "warn", "eight rows");
      has(t.text, "On only 8 users, read this as a hint, not a finding.", "few rows wording");
    },
  },
  {
    // 2,000 users: a and b each done by half, independently. Stay rates 20%, 45%, 45% and 70% for neither, a, b and both.
    // Both score 250,000 / sqrt(1,000 x 1,000 x 900 x 1,100) = 0.2513, and half of a's doers did b: the same as everyone.
    name: "the keen-users note says the top two go together only when the data shows it",
    run: () => {
      const rows = ["user_id,a,b,retained"];
      const stay = [[4, 9], [9, 14]];
      for (let i = 0; i < 2000; i++) {
        const a = i % 2;
        const b = Math.floor(i / 2) % 2;
        rows.push(`u${i},${a},${b},${Math.floor(i / 4) % 20 < stay[a][b] ? 1 : 0}`);
      }
      const r = run({ text: rows.join("\n") });
      near(r.top.best.score, 250000 / Math.sqrt(1000 * 1000 * 900 * 1100), 1e-12, "score");
      near(r.together, 0.5, 1e-12, "overlap");
      has(render(r), "but 50% of the users with a also had b, against 50% of all users, so the two are not tied together", "independent");
      const lark = run({ text: data("larkspur.csv") });
      near(lark.together, 1, 0, "every workspace with a teammate sent an invite");
      has(render(lark), "and 100% of the workspaces with teammates active at least 1 also had invites sent at least 1, against 34% of all workspaces: keen workspaces tend to do both", "tied");
    },
  },
  {
    name: "the template file matches the tool's copy and runs",
    run: () => {
      if (data("aha-moment-template.csv").trim() !== TEMPLATE.text) throw new Error("template file and TEMPLATE.text differ");
      const r = run({ text: TEMPLATE.text });
      if (r.n !== 8 || !r.top) throw new Error("template did not run");
      same(r.top.days, 7, "the template's columns carry a window");
    },
  },
  {
    // From larkspur.csv: 1,240 workspaces, 140 paid. A teammate active: 283 workspaces, 98 paid; the other 957, 42 paid.
    // Score (1,240 x 98 - 283 x 140) / sqrt(283 x 957 x 140 x 1,100). Every workspace with a teammate sent an invite (417 did).
    // Plans created at 6 or more: 72 workspaces, 31 paid (43.1%), above the top's 34.6%, so it is the trap.
    name: "Larkspur: a second active person is the top candidate, invites sent come second, plans created is the trap",
    run: () => {
      const r = run({ text: data("larkspur.csv") });
      same([r.n, r.kept, r.outcome], [1240, 140, "paid_within_30d"], "outcome");
      same(r.behaviours.slice(0, 2).map((b) => [b.name, b.best.t]), [["teammates_active_7d", 1], ["invites_sent_7d", 1]], "top two");
      same([r.top.best.doers, r.top.best.both, r.behaviours[1].best.doers, r.behaviours[1].best.both], [283, 98, 417, 103], "counts");
      near(r.top.best.score, (1240 * 98 - 283 * 140) / Math.sqrt(283 * 957 * 140 * 1100), 1e-12, "score");
      yes(r.trap && r.trap.b.name === "plans_created_7d" && r.trap.x.t === 6 && r.trap.x.doers === 72 && r.trap.x.both === 31, "plans created at 6 or more is the small-group trap");
      const html = render(r);
      for (const s of ["<b>1,240</b>", "<b>11.3%</b>", "140 of 1,240, from paid_within_30d", "+31 pts", "23% of workspaces get there, and 35% of them stayed (95% range 29% to 40%), against 4.4% of the rest. That is about 8 times the rate of the rest", "Plans created at least 6: 43% of the workspaces that get there stay", "only 6% get there, so it scores 0.25"])
        has(html, s, "render");
      same(read(html).tone, "c", "a strong lead");
      has(summary(r), "22.8% of workspaces get there; 34.6% of them stayed (95% range 29.3% to 40.3%) against 4.4% of the rest (+30.2 pts). Score 0.40.", "summary");
    },
  },
  {
    name: "Tangelo and Vireo: a second order, and a first shared recap, come out on top",
    run: () => {
      const t = run({ text: data("tangelo.csv") });
      same([t.top.name, t.top.best.t, t.behaviours[1].name], ["orders_14d", 2, "app_opens_14d"], "tangelo");
      yes(t.trap && t.trap.b.name === "app_opens_14d" && t.trap.x.t === 19, "app opens at 19 or more is the trap");
      const v = run({ text: data("vireo.csv") });
      same([v.top.name, v.top.best.t], ["recaps_shared_7d", 1], "vireo");
      same(v.behaviours[v.behaviours.length - 1].name, "calendar_connected", "the setup step comes last");
    },
  },
];

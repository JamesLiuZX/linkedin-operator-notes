// Pins the backlog ranker: RICE arithmetic worked by hand, the evidence ladder
// and the impact scale as words and numbers, the impact step rule, the seeded
// simulation (same input, same answer), and the cases' lessons.
import { readFileSync } from "node:fs";
import { parse, compute, rice, evidenceOf, impactOf, stepImpact, medianRank, simulate, run, summary, TEMPLATE } from "./backlog-ranking.js";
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
const DATA = new URL("../../../content/plays/backlog-ranking/data/", import.meta.url);
const read = (f) => readFileSync(new URL(f, DATA), "utf8");
const byName = (r, name) => r.items.find((it) => it.name === name);

export default [
  {
    name: "RICE is reach x impact x confidence / effort: 1,000 people, high, usage data, 4 weeks scores 300",
    run: () => {
      const m = parse("item,reach,impact,evidence,effort\nA,1000,high,usage data,4\nB,\"4.5k\",0.25,opinion,2w");
      near(rice(m.items[0]), 300, 1e-9, "A");
      // 4,500 x 0.25 x 10% / 2 = 56.25
      near(rice(m.items[1]), 56.25, 1e-9, "B");
    },
  },
  {
    name: "the ladder reads words, phrases and percentages, and takes the lower rung when a cell names two",
    run: () => {
      const want = { opinion: 0.1, "one customer request": 0.2, "several interviews": 0.4, "usage data": 0.6, "a test or prototype result": 0.8, "launched and measured elsewhere": 1, "35%": 0.35, "0.35": 0.35, "35": 0.35, "data from interviews": 0.4, "Gut feel": 0.1 };
      for (const [cell, conf] of Object.entries(want)) near(evidenceOf(cell)?.conf ?? NaN, conf, 1e-9, cell);
      if (evidenceOf("vibes") !== null || evidenceOf("0") !== null) throw new Error("unreadable evidence should be null");
    },
  },
  {
    name: "impact reads Intercom's words and numbers, and nothing else",
    run: () => {
      const want = { massive: 3, High: 2, "medium impact": 1, low: 0.5, minimal: 0.25, "0.5": 0.5, ".25": 0.25, "3x": 3 };
      for (const [cell, v] of Object.entries(want)) near(impactOf(cell), v, 0, cell);
      if (!Number.isNaN(impactOf("huge")) || !Number.isNaN(impactOf("1.5"))) throw new Error("impact off the scale should not read");
    },
  },
  {
    name: "impact moves one step with probability (1 - confidence) x 0.5, and only inward at the ends of the scale",
    run: () => {
      // Opinion: 45%. A draw of 0.44 moves it, 0.46 does not.
      near(stepImpact(1, 0.1, 0.44, 0.2), 2, 0, "up");
      near(stepImpact(1, 0.1, 0.44, 0.7), 0.5, 0, "down");
      near(stepImpact(1, 0.1, 0.46, 0.2), 1, 0, "stays");
      near(stepImpact(3, 0.1, 0.1, 0.2), 2, 0, "massive can only slip");
      near(stepImpact(0.25, 0.1, 0.1, 0.9), 0.5, 0, "minimal can only rise");
      near(stepImpact(2, 1, 0, 0), 2, 0, "launched never moves");
      // Over many uniform draws, a request (20%) moves 40% of the time.
      const r = rng(7);
      let moved = 0;
      for (let i = 0; i < 20000; i++) if (stepImpact(1, 0.2, r(), r()) !== 1) moved++;
      near(moved / 20000, 0.4, 0.015, "share of moves");
    },
  },
  {
    name: "the seeded simulation gives the same answer every time, and the seed is what fixes it",
    run: () => {
      const text = read("larkspur.csv");
      const a = run({ text });
      const b = run({ text });
      const key = (r) => JSON.stringify(r.items.map((it) => [it.name, it.p1, it.pk, it.median]).concat([r.same]));
      if (key(a) !== key(b)) throw new Error("two runs of the same backlog differ");
      if (key(a) === key(compute(parse(text), { seed: 99 }))) throw new Error("a different seed gave identical numbers");
    },
  },
  {
    name: "an item that dominates ranks first in every run",
    run: () => {
      const r = compute(parse("item,reach,impact,evidence,effort\nSmall A,500,low,opinion,6\nBig,90000,massive,launched,1\nSmall B,800,medium,request,5\nSmall C,300,high,interviews,8"));
      const big = byName(r, "Big");
      if (big.rank !== 1 || big.p1 !== 1 || big.median !== 1) throw new Error(`Big: rank ${big.rank}, first in ${big.p1}, median ${big.median}`);
    },
  },
  {
    name: "two identical items keep their input order on paper and split first place about evenly",
    run: () => {
      const r = compute(parse("item,reach,impact,evidence,effort\nTwin A,1000,medium,data,2\nTwin B,1000,medium,data,2\nOther,100,low,opinion,4"));
      if (r.items[0].name !== "Twin A") throw new Error("ties should keep the input order");
      near(byName(r, "Twin A").p1, 0.5, 0.05, "Twin A first");
    },
  },
  {
    name: "the evidence that settles a pair is the cheapest rung that brings its swap rate under 1 in 5",
    run: () => {
      const r = run({ text: read("larkspur.csv") });
      const u = r.upgrade;
      if (u.item.name !== "Usage analytics" || u.to.id !== "interviews" || !u.settled || !(u.swap < 0.2)) throw new Error(`got ${u.item.name} to ${u.to.id}, swap ${u.swap}`);
      // One rung lower, a customer request, is cheaper but leaves the pair swapping in 1 run in 5 or more.
      const items = r.items.slice().sort((a, b) => a.i - b.i);
      const changed = items.map((o) => (o === u.item ? { ...o, conf: 0.2 } : o));
      const sim = simulate(changed, { runs: r.runs, seed: r.seed });
      const swap = sim.beats[u.other.i][u.item.i] / r.runs;
      if (!(swap >= 0.2)) throw new Error(`a customer request already settles it (swap ${swap})`);
      // RICE on paper with interviews: 40% instead of 10% multiplies the score by four.
      near(u.newRice, u.item.rice * 4, 1e-6, "new score");
    },
  },
  {
    name: "the median rank comes from the histogram of ranks",
    run: () => {
      near(medianRank([3, 1, 0], 4), 1, 0, "ranks 1,1,1,2");
      near(medianRank([2, 2, 0], 4), 1.5, 0, "ranks 1,1,2,2");
      near(medianRank([0, 1, 2], 3), 3, 0, "ranks 2,3,3");
    },
  },
  {
    name: "empty input, missing columns, bad cells and a one-item list throw sentences a PM understands",
    run: () => {
      throwsLike(() => parse(""), /Paste the backlog/, "empty");
      throwsLike(() => parse("item,reach,impact\nA,1,1"), /Missing: evidence and effort/, "missing columns");
      throwsLike(() => parse("item,reach,impact,evidence,effort\nA,100,huge,data,2\nB,100,low,data,2"), /Row 2 \(A\): impact/, "bad impact");
      throwsLike(() => parse("item,reach,impact,evidence,effort\nA,100,low,vibes,2\nB,100,low,data,2"), /Row 2 \(A\): evidence/, "bad evidence");
      throwsLike(() => parse("item,reach,impact,evidence,effort\nA,100,low,data,0\nB,100,low,data,2"), /Row 2 \(A\): effort/, "zero effort");
      throwsLike(() => parse("item,reach,impact,evidence,effort\nA,100,low,data,2"), /at least two items/, "one item");
    },
  },
  {
    name: "each worked case shows what its brief says",
    run: () => {
      const l = run({ text: read("larkspur.csv") });
      const ua = byName(l, "Usage analytics");
      const oc = byName(l, "Onboarding checklist");
      const sbl = byName(l, "Share by link");
      if (l.lead !== ua || l.start !== oc) throw new Error("Larkspur: usage analytics should lead on paper, and the build should start with the onboarding checklist");
      if (!(ua.p1 < oc.p1 && ua.p1 < sbl.p1 && sbl.pk >= 0.85 && sbl.pk >= ua.pk)) throw new Error("Larkspur: usage analytics should be first less often than the others, and share by link reliably top 3");
      const t = run({ text: read("tangelo.csv") });
      const map = byName(t, "Live driver map");
      if (t.lead.name !== "Reorder card" || t.lead.pk < 0.9 || map.rank !== 3 || map.pk >= 0.5) throw new Error("Tangelo: the reorder card should hold, and the live driver map should sit third on paper but out of the top 3 in most runs");
      const v = run({ text: read("vireo.csv") });
      const app = byName(v, "Mobile app");
      if (byName(v, "Slack share").pk < 0.9 || app.rank !== 3 || app.pk >= 0.5 || ![v.contested.y, v.contested.z].includes(app)) throw new Error("Vireo: Slack share should hold, and the mobile app should be third on paper, unstable and in the contested pair");
    },
  },
  {
    name: "the template in the tool is the file a reader downloads, and the summary is a Markdown table ending with the play line",
    run: () => {
      if (read("backlog-ranking-template.csv").trim() !== TEMPLATE.trim()) throw new Error("the template file and the tool's TEMPLATE differ");
      const s = summary(run({ text: TEMPLATE }));
      if (!/\| Rank \| Item \| RICE \| Confidence \| Median rank \| In top 3 \|/.test(s)) throw new Error("no Markdown table in the summary");
      if (!s.endsWith("Made with the backlog ranker play, AI Workflow Handbook.")) throw new Error("summary does not end with the play line");
    },
  },
];

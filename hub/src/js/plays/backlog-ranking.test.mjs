// Pins the backlog ranker: RICE arithmetic worked by hand, the evidence ladder
// and the impact scale as words and numbers, the impact step rule, the seeded
// simulation (same input, same answer), the read's branches, and the cases'
// lessons.
import { readFileSync } from "node:fs";
import { parse, compute, rice, evidenceOf, impactOf, stepImpact, medianRank, simulate, settle, run, summary, readOut, render, markdownTable, share, topK, TEMPLATE } from "./backlog-ranking.js";
import { rng, pct, fmt } from "./_lib.js";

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
const H = "item,reach,impact,evidence,effort\n";
const say = (r) => readOut(r).join(" ");
const has = (text, want, what) => {
  if (!text.includes(want)) throw new Error(`${what}: the read lacks "${want}". It says: ${text}`);
};
const lacks = (text, bad, what) => {
  if (text.includes(bad)) throw new Error(`${what}: the read should not say "${bad}". It says: ${text}`);
};

export default [
  {
    name: "RICE is reach x impact x confidence / effort: 1,000 people, high, usage data, 4 weeks scores 300",
    run: () => {
      const m = parse(`${H}A,1000,high,usage data,4\nB,"4.5k",0.25,opinion,2w`);
      near(rice(m.items[0]), 300, 1e-9, "A");
      // 4,500 x 0.25 x 10% / 2 = 56.25
      near(rice(m.items[1]), 56.25, 1e-9, "B");
    },
  },
  {
    name: "the ladder reads words, phrases and percentages, takes the lower rung when a cell names two, and tops out at 90%",
    run: () => {
      const want = { opinion: 0.1, "one customer request": 0.2, "several interviews": 0.4, "usage data": 0.6, "a test or prototype result": 0.8, "fake door": 0.8, "launched and measured elsewhere": 0.9, "shipped to Teams": 0.9, "35%": 0.35, "0.35": 0.35, "35": 0.35, "data from interviews": 0.4, "Gut feel": 0.1, "test, 90%": 0.8 };
      for (const [cell, conf] of Object.entries(want)) near(evidenceOf(cell)?.conf ?? NaN, conf, 1e-9, cell);
      for (const cell of ["vibes", "0", "150%", "task list", "0,5", "live demo", "measured in a survey"]) if (evidenceOf(cell) !== null) throw new Error(`"${cell}" should not read as evidence`);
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
      near(stepImpact(2, 1, 0, 0), 2, 0, "100% set by hand never moves");
      // A launch elsewhere (90%) moves 5% of the time: 0.04 moves it, 0.06 does not.
      near(stepImpact(1, 0.9, 0.04, 0.2), 2, 0, "a launch elsewhere can still move");
      near(stepImpact(1, 0.9, 0.06, 0.2), 1, 0, "a launch elsewhere mostly stays");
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
    name: "the seeded numbers are pinned: a change to the spreads, the draws or the top-set count shows here",
    run: () => {
      const r = run({ text: read("larkspur.csv") });
      const ua = byName(r, "Usage analytics");
      near(r.same, 0.711, 0, "top 3 holds");
      near(r.lead.p1, 0.958, 0, "share by link first");
      near(ua.p1, 0.015, 0, "usage analytics first");
      near(ua.pk, 0.8355, 0, "usage analytics in the top 3");
      near(byName(r, "Setup checklist rework").pk, 0.871, 0, "setup checklist rework in the top 3");
      near(r.contested.swap, 0.5415, 0, "contested swap");
      near(r.upgrade.swap, 0.066, 0, "swap once settled");
    },
  },
  {
    name: "an item that dominates ranks first in every run",
    run: () => {
      const r = compute(parse(`${H}Small A,500,low,opinion,6\nBig,90000,massive,launched,1\nSmall B,800,medium,request,5\nSmall C,300,high,interviews,8`));
      const big = byName(r, "Big");
      if (big.rank !== 1 || big.p1 !== 1 || big.median !== 1) throw new Error(`Big: rank ${big.rank}, first in ${big.p1}, median ${big.median}`);
    },
  },
  {
    name: "two identical items keep their input order on paper and split first place about evenly",
    run: () => {
      const r = compute(parse(`${H}Twin A,1000,medium,data,2\nTwin B,1000,medium,data,2\nOther,100,low,opinion,4`));
      if (r.items[0].name !== "Twin A") throw new Error("ties should keep the input order");
      near(byName(r, "Twin A").p1, 0.5, 0.05, "Twin A first");
    },
  },
  {
    name: "short lists: two items compete for first place, three for the top 2, and the words say so",
    run: () => {
      if (topK(2) !== 1 || topK(3) !== 2 || topK(4) !== 3 || topK(12) !== 3) throw new Error(`topK gave ${[2, 3, 4, 12].map(topK)}`);
      const r = compute(parse(`${H}A,5000,massive,opinion,2\nB,4000,high,opinion,2`));
      const html = render(r);
      has(html, "Chance of first place", "two items, chart title");
      has(html, "it holds first place in", "two items, watch note");
      has(say(r), "so the order is a guess: get evidence before anyone builds it.", "two items, read");
      lacks(say(r) + html, "Every item first", "two items");
      lacks(html, "a place first", "two items");
    },
  },
  {
    name: "the evidence that settles a pair is the lowest rung that brings its swap rate under 1 in 5",
    run: () => {
      const r = run({ text: read("larkspur.csv") });
      const u = r.upgrade;
      if (u.item.name !== "Usage analytics" || u.to.id !== "interviews" || !u.settled || !(u.swap < 0.2)) throw new Error(`got ${u.item.name} to ${u.to.id}, swap ${u.swap}`);
      // One rung lower, a customer request, leaves the pair swapping in 1 run in 5 or more.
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
    name: "settling a pair: the swap counts against the new order, ties keep the input order, level evidence tries both items, and a launch is never the answer",
    run: () => {
      const t = run({ text: TEMPLATE }).upgrade;
      if (t.item.name !== "Slack alerts" || t.to.id !== "data" || !t.settled || t.newRank !== 2 || !(t.swap < 0.2)) throw new Error(`template: ${t.item.name} to ${t.to.id}, rank ${t.newRank}, swap ${t.swap}`);
      // The rung below only just missed, so the read names it.
      if (!t.near || t.near.to.id !== "interviews" || !(t.near.swap < 0.23)) throw new Error("template: interviews only just miss and should be named");
      // Interviews put Weak level with Top at 600; Top's row comes first, so Weak would be 2nd, not 1st.
      const tie = compute(parse(`${H}Top,1000,medium,data,1\nWeak,1500,medium,request,1\nNext,400,medium,data,1\nLow,100,medium,data,1`));
      if (tie.upgrade.item.name !== "Weak" || tie.upgrade.to.id !== "interviews" || tie.upgrade.newRank !== 2) throw new Error(`tie: ${tie.upgrade.item.name} to ${tie.upgrade.to.id}, rank ${tie.upgrade.newRank}`);
      lacks(say(tie), "move up", "tie");
      const v = compute(parse(`${H}A,5000,massive,opinion,2\nB,4000,high,opinion,2`)).upgrade;
      if (v.item.name !== "A" || v.to.id !== "request" || v.tried.length !== 2) throw new Error(`level pair: ${v.item.name} to ${v.to.id}`);
      // Two items on usage data 30% apart: the walk may try a test, never a launch elsewhere.
      const m = compute(parse(`${H}A,1300,medium,usage data,2\nB,1000,medium,usage data,2\nC,200,medium,usage data,2\nD,100,low,usage data,2`));
      const u = settle(m.items.slice().sort((a, b) => a.i - b.i), m.items, m.contested, { runs: m.runs, seed: m.seed });
      if (!u || u.to.id === "launched") throw new Error("the walk should stop below a launch elsewhere");
    },
  },
  {
    name: "the read: both measured means simply close, a near tie at the top is a close call, and under 1 in 5 the order holds",
    run: () => {
      const both = say(compute(parse(`${H}A,1300,medium,usage data,2\nB,1000,medium,usage data,2\nC,200,medium,usage data,2\nD,100,low,usage data,2`)));
      has(both, "Both already rest on usage data or better, so the scores are simply close", "both measured");
      lacks(both, "a launch elsewhere", "both measured");
      const three = compute(parse(`${H}A,1000,medium,usage data,2\nB,990,medium,usage data,2\nC,980,medium,usage data,2\nD,100,low,usage data,2`));
      if (three.rival?.name !== "B" || three.rivals.length !== 2) throw new Error(`close call: rivals ${three.rivals.map((it) => it.name)}`);
      has(say(three), "the scores are simply close. Start with whichever is cheaper to undo", "close call");
      lacks(say(three), "Start with A:", "close call");
      // A contested swap of 19%: under the 1 in 5 bar, so no evidence advice.
      const held = compute(parse(`${H}Lead,20000,high,launched,1\nBet,10000,high,request,1\nSure,1400,high,usage data,1\nTail,100,low,usage data,1`));
      if (!(held.contested.swap >= 0.1 && held.contested.swap < 0.2)) throw new Error(`held: contested swap ${held.contested.swap}`);
      has(say(held), "The order near the top holds", "held");
      lacks(say(held), "least evidence", "held");
      // A massive opinion guess against a minimal one: the runs mark one down and the other up.
      const ends = compute(parse(`${H}Leader,1000,high,launched,1\nBig bet,1000,massive,opinion,1\nSmall bet,11000,minimal,opinion,1\nTail,10,low,opinion,1`));
      has(say(ends), "Small bet finishes above Big bet in", "ends");
      has(say(ends), "Big bet's massive impact can only slip and Small bet's minimal impact can only rise", "ends");
    },
  },
  {
    name: "the read, the stat row and the table print the numbers the maths produced",
    run: () => {
      const l = run({ text: read("larkspur.csv") });
      const t = run({ text: read("tangelo.csv") });
      const v = run({ text: read("vireo.csv") });
      has(say(l), `Start with Share by link: it is first in ${share(l.lead.p1)} of runs and in the top 3 in ${share(l.lead.pk)}.`, "larkspur");
      has(say(l), `swap places in ${share(l.contested.swap)} of runs`, "larkspur");
      has(say(l), `only ${pct(l.contested.y.rice / l.contested.z.rice - 1, 0)} apart`, "larkspur");
      has(say(l), `If interviews back the current estimates, Usage analytics would score ${fmt(l.upgrade.newRice)} and the two would swap in only ${share(l.upgrade.swap)} of runs.`, "larkspur");
      has(say(t), `first in ${share(t.lead.p1)} of runs and in the top 3 in ${share(t.lead.pk)}`, "tangelo");
      has(say(v), `first in ${share(v.lead.p1)} of runs: get evidence before anyone builds or ships it. Start the build with Slack share, which is in the top 3 in ${share(byName(v, "Slack share").pk)} of runs.`, "vireo");
      has(say(compute(parse(`${H}A,1000,medium,launched,2\nB,980,medium,launched,2\nC,500,medium,launched,2\nD,100,low,launched,2`))), "only 2% apart", "launched pair");
      has(say(compute(parse(`${H}A,1600,medium,usage data,1\nB,1000,medium,usage data,1\nC,100,medium,usage data,1\nD,10,medium,usage data,1`))), "swap places in 31% of runs", "data pair");
      if (!render(l).includes(`<b>${share(l.same)}</b>`)) throw new Error("Top 3 holds does not show the share of runs with the same top 3");
      const ua = byName(l, "Usage analytics");
      if (!markdownTable(l).includes(`| ${fmt(ua.median, Number.isInteger(ua.median) ? 0 : 1)} | ${share(ua.pk)} |`)) throw new Error("the table's last columns are not the median rank and the top-3 chance");
      if (share(0.9995) !== "over 99%" || share(0.0005) !== "under 1%" || share(0) !== "0%" || share(1) !== "100%") throw new Error("shares near 0 and 1 should not round to 0% or 100%");
      has(markdownTable(compute(parse(`${H}Tiny,1,minimal,opinion,10\nBig,1000,medium,data,1`))), "| Tiny | under 0.1 |", "tiny score");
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
      throwsLike(() => parse(`${H}A,100,huge,data,2\nB,100,low,data,2`), /Row 2 \(A\): impact/, "bad impact");
      throwsLike(() => parse(`${H}A,100,low,vibes,2\nB,100,low,data,2`), /Row 2 \(A\): evidence/, "bad evidence");
      throwsLike(() => parse(`${H}A,100,low,data,0\nB,100,low,data,2`), /Row 2 \(A\): effort/, "zero effort");
      throwsLike(() => parse(`${H}A,100,low,data,-2\nB,100,low,data,2`), /Row 2 \(A\): effort/, "negative effort");
      throwsLike(() => parse(`${H}A,0,low,data,2\nB,100,low,data,2`), /Row 2 \(A\): reach/, "zero reach");
      throwsLike(() => parse(`${H}A,100,low,data,2`), /at least two items/, "one item");
      throwsLike(() => parse(`${H}Same,100,low,data,2\nsame,90,low,data,2`), /Row 3 \(same\): another row already uses this name/, "duplicate names");
      throwsLike(() => parse(`${H}A,1e11,low,data,2\nB,100,low,data,2`), /out of range/, "reach out of range");
      near(parse(`${H}A,4.5k people,low,data,2\nB,100,low,data,2`).items[0].reach, 4500, 0, "4.5k people");
    },
  },
  {
    name: "effort is person-weeks: months, days, ranges, fractions and a decimal comma are refused, not guessed",
    run: () => {
      for (const cell of ["2 months", "2 person-months", "2m", "10 days", "2-3 weeks", "1/2"]) throwsLike(() => parse(`${H}A,100,1,data,${cell}\nB,100,1,data,2`), /Row 2 \(A\): effort has to be a number of person-weeks/, cell);
      for (const [cell, w] of [["3 weeks", 3], ["3w", 3], ["2 person-weeks", 2], ["2.5", 2.5]]) near(parse(`${H}A,100,1,data,${cell}\nB,100,1,data,2`).items[0].effort, w, 0, cell);
      throwsLike(() => parse("item,reach,impact,evidence,Effort (months)\nA,100,1,data,2\nB,100,1,data,2"), /effort column has to be in person-weeks/, "months header");
      throwsLike(() => parse("item\treach\timpact\tevidence\teffort\nA\t100\t1\tdata\t2,5\nB\t100\t1\tdata\t2"), /Row 2 \(A\): effort/, "decimal comma");
    },
  },
  {
    name: "reach is a count, a split cell is caught, and evidence names what you have, not what is missing",
    run: () => {
      throwsLike(() => parse(`${H}A,12%,1,data,1\nB,100,1,data,2`), /not a share/, "reach as a share");
      throwsLike(() => parse(`${H}A,1.2 million,1,data,1\nB,100,1,data,2`), /write reach as a number/, "reach in words");
      throwsLike(() => parse(`${H}A,8,000,1,data,1\nB,100,1,data,2`), /more cells than the first row/, "unquoted thousands");
      throwsLike(() => parse(`${H}A,100,1,data,1,5\nB,100,1,data,2`), /more cells than the first row/, "decimal comma in effort");
      near(parse(`${H}A,100,1,data,2,\nB,100,1,data,2`).items[0].effort, 2, 0, "a trailing comma is fine");
      for (const cell of ["not tested", "no data yet", "pre-launch survey"]) throwsLike(() => parse(`${H}A,100,1,${cell},1\nB,100,1,data,2`), /not what is missing/, cell);
    },
  },
  {
    name: "each worked case shows what its brief says",
    run: () => {
      const t = run({ text: read("tangelo.csv") });
      const map = byName(t, "Live driver map");
      if (t.lead.name !== "Reorder card" || t.start !== t.lead || !(t.lead.p1 >= 0.7)) throw new Error("Tangelo: the reorder card should lead and be where to start");
      if (map.rank !== 2 || !(map.pk > 0.45 && map.pk < 0.6) || ![t.contested.y, t.contested.z].includes(map)) throw new Error(`Tangelo: the live driver map should be second on paper, in the top 3 in about half the runs (got ${map.pk}), and in the contested pair`);
      const l = run({ text: read("larkspur.csv") });
      const ua = byName(l, "Usage analytics");
      const sc = byName(l, "Setup checklist rework");
      if (l.lead.name !== "Share by link" || !(l.lead.p1 >= 0.9)) throw new Error("Larkspur: share by link should top the list in almost every run");
      if (ua.rank !== 2 || ua.conf !== 0.1 || l.contested.y !== ua || l.contested.z !== sc || !(l.contested.swap > 0.5 && l.contested.swap < 0.6)) throw new Error("Larkspur: usage analytics should be second on paper, and the setup checklist rework should finish above it in just over half the runs");
      // The page quotes this pair as its example of a tie.
      const page = readFileSync(new URL("../page.md", DATA), "utf8");
      if (!page.includes(`${fmt(ua.rice)} against the setup checklist rework at ${fmt(sc.rice)}`)) throw new Error("page.md no longer quotes the Larkspur pair's scores");
      const v = run({ text: read("vireo.csv") });
      const app = byName(v, "Mobile app");
      if (v.lead.name !== "Draft-first recap" || v.lead.conf !== 0.4 || v.start.name !== "Slack share") throw new Error("Vireo: the recap should lead on interviews, and the build should start with Slack share");
      if (v.start.pk < 0.9 || app.rank !== 3 || app.pk >= 0.5 || ![v.contested.y, v.contested.z].includes(app)) throw new Error("Vireo: Slack share should hold, and the mobile app should be third on paper, unstable and in the contested pair");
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

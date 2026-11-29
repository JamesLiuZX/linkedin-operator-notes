// Pins the test planner's arithmetic to values worked out by hand from the
// two-proportion formula (checked against Python's statistics.NormalDist), its
// split check to known chi-square tails, and its verdicts to the sentences a
// reader sees.
import { perArm, powerAt, detectable, srm, compute, run, parse, render, summary, SRM_P } from "./test-plan.js";
import { chi2Sf } from "./_lib.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};
const has = (text, part, what) => {
  if (!text.includes(part)) throw new Error(`${what}: "${part}" not in "${text}"`);
};
const lacks = (text, part, what) => {
  if (text.includes(part)) throw new Error(`${what}: "${part}" should not be in "${text}"`);
};
// Tangelo's plan: 33.4% baseline, a 1 point lift, 21,000 new people a week, 14 days planned.
const TANGELO = { baseline: 0.334, mde: 0.01, mdeKind: "abs", alpha: 0.05, power: 0.8, weekly: 21000, share: 1, arms: 2, plannedDays: 14 };
const plan = (o = {}) => compute({ ...TANGELO, ...o });
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** The plan verdict: its tone and its words. */
const planVerdict = (r) => {
  const m = render(r).match(/<div class="pverdict t-(\w+)"><span>The plan<\/span><p>([\s\S]*?)<\/p><\/div>/);
  if (!m) throw new Error("no plan verdict");
  return { tone: m[1], words: text(m[2]) };
};
const refuses = (controls, what) => {
  let threw = false;
  try {
    run({ controls });
  } catch {
    threw = true;
  }
  if (!threw) throw new Error(`${what}: accepted ${JSON.stringify(controls)}`);
};

export default [
  { name: "10% to 12% needs 3,841 a group (Fleiss, no continuity correction)", run: () => near(perArm(0.1, 0.12), 3841, 0, "n") },
  { name: "33.4% to 34.4% needs 35,175 a group", run: () => near(perArm(0.334, 0.344), 35175, 0, "n") },
  { name: "power at the planned size is the power asked for", run: () => near(powerAt(0.1, 0.12, 3841), 0.8, 0.002, "power") },
  { name: "power counts a significant result in the right direction only (3.2% at 10 a group)", run: () => near(powerAt(0.2, 0.22, 10), 0.0321, 0.0002, "power") },
  { name: "detectable lift inverts the sample size", run: () => near(detectable(0.1, 3841), 0.02, 0.0002, "mde") },
  { name: "chi-square tail with 1 df at 3.841 is 0.05", run: () => near(chi2Sf(3.841, 1), 0.05, 0.0005, "p") },
  { name: "chi-square tail with 2 df at 6 is e^-3", run: () => near(chi2Sf(6, 2), Math.exp(-3), 1e-6, "p") },
  { name: "a 31,204 to 28,975 split is a mismatch", run: () => { if (!(srm([31204, 28975], [1, 1]).p < 1e-10)) throw new Error("missed the mismatch"); } },
  { name: "a 20,912 to 20,958 split is fine", run: () => { if (!(srm([20912, 20958], [1, 1]).p > 0.5)) throw new Error("false alarm"); } },
  { name: "runtime rounds up to whole weeks", run: () => near(plan().weeks, 4, 0, "weeks") },
  {
    name: "three arms split the false positive rate between two comparisons, and that sets the size (42,597 a group)",
    run: () => {
      const r = compute({ ...TANGELO, arms: 3 });
      near(r.alpha, 0.025, 1e-12, "alpha");
      near(r.n, 42597, 0, "n");
    },
  },
  { name: "a relative lift is a share of the baseline: 5% of 20% needs 25,583 a group", run: () => near(plan({ baseline: 0.2, mde: 0.05, mdeKind: "rel" }).n, 25583, 0, "n") },
  { name: "half the traffic in the test: 7 weeks at 50%", run: () => near(plan({ share: 0.5 }).weeks, 7, 0, "weeks") },
  { name: "exactly two weeks of traffic is two weeks, not three", run: () => near(plan({ share: 0.7, mde: 0.015499 }).weeks, 2, 0, "weeks") },
  {
    name: "14 planned days give 21,000 a group, 58.1% power for 1 point, and can detect 1.30 points",
    run: () => {
      const r = plan();
      near(r.planned, 21000, 1e-6, "planned");
      near(r.short, 14175, 0, "short");
      near(r.plannedPower, 0.58111, 0.0005, "power");
      near(r.plannedMde, 0.012956, 0.00002, "mde");
    },
  },
  {
    name: "the worked cases' own counts reach the split check",
    run: () => {
      const vireo = run({ controls: { baseline: 0.19, mde: 0.02, weekly: 30000, plannedDays: 14, observed: [31204, 28975] } });
      if (!(vireo.srm?.p < 1e-10 && vireo.srm.bad)) throw new Error("Vireo's mismatch not flagged");
      const tangelo = run({ controls: { observed: [20912, 20958] } });
      if (!(tangelo.srm?.p > 0.5 && !tangelo.srm.bad)) throw new Error("Tangelo's split not checked");
    },
  },
  {
    name: "nobody in one arm is a mismatch, not a missing check",
    run: () => {
      const r = plan({ observed: [41870, 0] });
      if (!(r.srm?.p < 1e-10 && r.srm.bad)) throw new Error("an empty arm was not flagged");
      has(text(render(r)), "41,870 against 0", "split verdict");
      if (plan({ observed: [0, 0] }).srm !== null) throw new Error("two empty arms should give no check");
    },
  },
  {
    name: "the split line is p = 0.001, the readout workflow's: 0.00047 and 0.00069 fail, 0.0027 passes",
    run: () => {
      near(SRM_P, 0.001, 0, "threshold");
      const a = plan({ observed: [5175, 4825] });
      const b = plan({ observed: [10240, 9760] });
      const c = plan({ observed: [5150, 4850] });
      near(a.srm.p, 0.000465, 0.000001, "p");
      if (!a.srm.bad || !b.srm.bad || c.srm.bad) throw new Error(`wrong side of the line: ${a.srm.p}, ${b.srm.p}, ${c.srm.p}`);
      has(text(render(a)), "0.00047", "a small p-value keeps its digits");
    },
  },
  {
    name: "three arms with two counts check those two, and say so",
    run: () => {
      const r = plan({ arms: 3, observed: [20912, 20958] });
      near(r.srm.p, 0.8221, 0.0001, "p");
      has(text(render(r)), "With 3 arms, this checks the 2 counts you entered", "note");
      has(text(render(run({ controls: { arms: 3, observed: [10000, 10000, 12000] } }))), "10,000 against 10,000 against 12,000", "all three counts");
    },
  },
  {
    name: "Tangelo's 14 days are short: the plan verdict warns and says by how much",
    run: () => {
      const v = planVerdict(plan());
      near(v.tone === "warn" ? 1 : 0, 1, 0, `tone ${v.tone}`);
      has(v.words, "each arm gets 21,000 people, 14,175 short of 35,175", "plan");
      has(v.words, "They can only detect 1.30 pts", "plan");
      has(v.words, "missed about 4 times in 10", "plan");
    },
  },
  {
    name: "Larkspur's 21 days are enough and whole weeks, so the plan is fine",
    run: () => {
      const v = planVerdict(run({ controls: { baseline: 0.22, mde: 0.02, weekly: 6600, plannedDays: 21 } }));
      near(v.tone === "ok" ? 1 : 0, 1, 0, `tone ${v.tone}`);
      has(v.words, "The 21 days you planned are enough: they can detect 1.67 pts.", "plan");
    },
  },
  {
    name: "enough people in 3 days is still not a plan: run whole weeks",
    run: () => {
      const v = planVerdict(run({ controls: { baseline: 0.19, mde: 0.02, weekly: 30000, plannedDays: 3 } }));
      near(v.tone === "warn" ? 1 : 0, 1, 0, `tone ${v.tone}`);
      has(v.words, "The 3 days you planned have enough people to detect 1.98 pts, but they are less than a week. Run 1 week", "plan");
    },
  },
  {
    name: "a plan with exactly the people needed is enough, despite float error",
    run: () => {
      const r = plan({ share: 0.7, mde: 0.015499 });
      near(r.short, 0, 0, "short");
      has(planVerdict(r).words, "The 14 days you planned are enough", "plan");
    },
  },
  {
    name: "a plan a few people short says so, even when the rounded lifts look the same",
    run: () => {
      const v = planVerdict(plan({ alpha: 0.1, power: 0.7 }));
      has(v.words, "each arm gets 21,000 people, 89 short of 21,089", "plan");
      lacks(v.words, "can only detect", "plan");
      has(v.words, "seen 70% of the time, so it would be missed about 3 times in 10", "plan");
    },
  },
  {
    name: "a hopeless plan is named, not dropped",
    run: () => {
      const r = run({ controls: { baseline: 0.2, mde: 0.02, weekly: 50, plannedDays: 1 } });
      has(planVerdict(r).words, "With the 1 day you planned, each arm gets 3 people, 6,507 short of 6,510. That is too few to detect any lift.", "plan");
      has(summary(r), "Planned run: 1 day, giving each arm 3 people, 6,507 short of the size. It cannot detect any lift", "summary");
    },
  },
  {
    name: "the copied result names the false positive rate the team chose, and the share each comparison gets",
    run: () => {
      const two = summary(plan());
      has(two, "false positive rate 5%, power 80%", "two arms");
      has(summary(plan({ arms: 3 })), "false positive rate 5% (2.50% for each of 2 comparisons with control)", "three arms");
      has(summary(run({ controls: { baseline: 0.19, mde: 0.02, weekly: 30000, plannedDays: 14 } })), "with over 99% power", "no 100% power");
      if (!two.endsWith("Made with the test planner play, AI Workflow Handbook.")) throw new Error("summary does not end with the credit line");
    },
  },
  {
    name: "parse refuses what it cannot plan, in words a reader can act on",
    run: () => {
      for (const c of [{ baseline: 0 }, { baseline: 1 }, { mde: 0 }, { baseline: 0.98, mde: 0.02 }, { weekly: 0 }, { weekly: NaN }, { share: NaN }, { share: 0 }, { plannedDays: 10.5 }, { observed: [-5, 100] }, { observed: [20912.5, 20958] }]) refuses(c, "parse");
      let msg = "";
      try {
        parse("", { ...TANGELO, weekly: NaN });
      } catch (e) {
        msg = e.message;
      }
      has(msg, "typed without commas", "weekly error");
      run({ controls: { plannedDays: NaN, observed: [NaN, NaN] } });
    },
  },
];

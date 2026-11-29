// Pins the loop model to values worked out by hand or with a separate cohort by
// cohort sum: K, a three-week run of the simulation, the steady state it
// settles to, the one-trip closed form 1 / (1 - K), the cycle time trade, the
// 10% tests, the doubling week, the verdicts and the form's percent round trip.
import { readFileSync } from "node:fs";
import { kFactor, tripsPerLife, simulate, doublingWeek, parse, compute, run, count, render, summary, controls, readControls, DEFAULTS } from "./growth-loop.js";

const META = JSON.parse(readFileSync(new URL("../../../content/plays/growth-loop/meta.json", import.meta.url), "utf8"));
const LARKSPUR = META.cases.larkspur.controls;
const VIREO = META.cases.vireo.controls;
const TANGELO = META.cases.tangelo.controls;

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
const has = (text, re, what) => {
  if (!re.test(text)) throw new Error(`${what}: no match for ${re}`);
};
const hasNot = (text, re, what) => {
  if (re.test(text)) throw new Error(`${what}: should not match ${re}`);
};
const changes = (r) => Object.fromEntries(r.levers.map((l) => [l.id, l.change]));
/** A stand-in for the page's form: the inputs controls() draws, as formValues() reads them. */
const form = (html, edits = {}) => {
  const els = [...html.matchAll(/<input type="(\w+)" name="(\w+)" value="([^"]*)"/g)].map(([, type, name, value]) => ({ type, name, value: name in edits ? edits[name] : value }));
  return { querySelectorAll: () => els };
};

export default [
  { name: "K is shares x reach x sign-up rate: 1.5 x 3 x 6% = 0.27", run: () => near(kFactor({ shares: 1.5, reach: 3, conv: 0.06 }), 0.27, 1e-12, "K") },
  {
    // 7 / 10 trips a week, for 1 / (1 - 0.55) weeks: 0.7 / 0.45 = 1.5556.
    name: "trips round the loop per active life: (7 / cycle) / (1 - retention)",
    run: () => near(tripsPerLife(10, 0.55), 0.7 / 0.45, 1e-12, "trips"),
  },
  {
    // Seed 100, K 0.5 a week, half still active a week later.
    // Week 1: 100 new, 100 active. Week 2: 50 from the loop, 150 new, 50 + 150 = 200 active.
    // Week 3: 100 from the loop, 200 new, 100 + 200 = 300 active. 450 in all, 150 from the loop.
    name: "three weeks of the simulation by hand",
    run: () => {
      const s = simulate({ seed: 100, k: 0.5, cycle: 7, retention: 0.5, weeks: 3 });
      near(s.rows[0].fresh, 100, 1e-9, "week 1");
      near(s.rows[1].fresh, 150, 1e-9, "week 2");
      near(s.rows[2].fresh, 200, 1e-9, "week 3");
      near(s.rows[2].active, 300, 1e-9, "active in week 3");
      near(s.total, 450, 1e-9, "total");
      near(s.loopTotal, 150, 1e-9, "from the loop");
    },
  },
  {
    // K 0.2, a 7-day cycle and 50% retention: 2 trips a life, 0.4 sign-ups each, so 100 / (1 - 0.4) = 166.67 a week.
    name: "weekly sign-ups settle at seed / (1 - K x trips)",
    run: () => {
      const s = simulate({ seed: 100, k: 0.2, cycle: 7, retention: 0.5, weeks: 200 });
      near(s.last.fresh, 100 / 0.6, 1e-6, "settles");
      near(compute(parse("", { seed: 100, shares: 1, reach: 1, conv: 0.2, cycle: 7, retention: 0.5, horizon: 26 })).settle, 1 / 0.6, 1e-12, "settle");
    },
  },
  {
    // Nobody active after their first week and a 7-day cycle: each user goes round exactly once, so the
    // long-run amplification is the closed form 1 / (1 - K). K = 0.36 gives 1.5625.
    name: "with one trip each, the simulation agrees with the closed form 1 / (1 - K)",
    run: () => {
      const r = compute(parse("", { seed: 1000, shares: 1.2, reach: 3, conv: 0.1, cycle: 7, retention: 0, horizon: 156 }));
      near(r.once, 1 / (1 - 0.36), 1e-12, "closed form");
      near(r.sim.last.fresh / 1000, 1.5625, 1e-6, "simulated");
    },
  },
  {
    name: "halving the cycle time is worth exactly as much as doubling K",
    run: () => {
      const a = simulate({ seed: 500, k: 0.3, cycle: 14, retention: 0.6, weeks: 26 });
      const b = simulate({ seed: 500, k: 0.15, cycle: 7, retention: 0.6, weeks: 26 });
      const c = simulate({ seed: 500, k: 0.3, cycle: 7, retention: 0.6, weeks: 26 });
      near(a.total, b.total, 1e-6, "same K per day");
      if (!(c.total > a.total)) throw new Error("a shorter cycle should bring more");
    },
  },
  {
    // Larkspur: 6,600 a week, K 0.27, a 10-day cycle, 55% retention. Summed cohort by cohort over 26 weeks:
    // 277,557.57 sign-ups against 6,600 x 26 = 171,600, so 1.6174684.
    name: "amplification is sign-ups over the weeks against the seed x weeks",
    run: () => {
      const r = run({ controls: LARKSPUR });
      near(r.amp, 1.6174684, 1e-6, "amplification");
      near(r.sim.total, 277557.5736, 1e-3, "sign-ups");
    },
  },
  {
    // Vireo, summed cohort by cohort: each step of K +4.35792%, going round 10% more often the same,
    // retention 75% to 82.5% +13.89733%, other channels exactly +10%.
    name: "the 10% tests, pinned on Vireo: the yardstick is exactly +10%, K steps and a faster cycle tie",
    run: () => {
      const r = run({ controls: VIREO });
      const by = changes(r);
      near(by.seed, 0.1, 1e-12, "other channels");
      near(by.shares, 0.0435792, 1e-6, "a step of K");
      if (by.shares !== by.reach || by.reach !== by.conv) throw new Error("the K steps should tie exactly");
      near(by.cycle, by.shares, 1e-9, "a 10% faster loop ties with the K steps");
      near(by.retention, 0.1389733, 1e-6, "retention");
      const order = r.levers.map((l) => l.id).join(" ");
      if (order !== "retention seed shares reach conv cycle") throw new Error(`order ${order}`);
      if (r.top.id !== "retention") throw new Error(`top lever ${r.top.id}`);
    },
  },
  {
    // Larkspur's best loop input, retention, gives +8.0%, less than the +10% from other channels.
    name: "the loop input that matters most leaves out other channels",
    run: () => {
      for (const c of [LARKSPUR, TANGELO]) {
        const r = run({ controls: c });
        if (r.top.id !== "retention") throw new Error(`top lever ${r.top.id}`);
        if (!(r.top.change < r.traffic)) throw new Error("retention should be under the yardstick");
      }
      const l = run({ controls: LARKSPUR });
      near(l.top.change, 0.0798373, 1e-6, "Larkspur retention");
      near(l.traffic, 0.1, 1e-12, "yardstick");
      const html = render(l);
      has(html, /<span>The loop input that matters most<\/span><b>Retention<\/b>/, "stat");
      hasNot(html, /<b>Other channels<\/b>/, "stat");
      has(summary(l), /The loop input that matters most: how many new users are still active a week later \(\+8\.0%; 10% more from other channels gives \+10\.0%\)/, "summary");
    },
  },
  {
    // Low retention: a 10% test on 30% only lifts trips by 4.5%, so the four K-and-cycle bars come first.
    name: "when K and the cycle lead, the read says they tie",
    run: () => {
      const r = run({ controls: { retention: 0.3 } });
      if (!["shares", "reach", "conv", "cycle"].includes(r.top.id)) throw new Error(`top lever ${r.top.id}`);
      const html = render(r);
      has(html, /<b>K or the cycle<\/b>/, "stat");
      has(html, /any one of shares, reach, sign-up rate and how often the loop goes round: 10% more gives \+2\.6% sign-ups, less than the \+10\.0%/, "read");
    },
  },
  {
    name: "the retention test never lowers retention, is capped at 99% and shows its size",
    run: () => {
      for (const retention of [0, 0.5, 0.9, 0.95, 0.99]) {
        const l = run({ controls: { retention } }).levers.find((x) => x.id === "retention");
        if (l.change < 0) throw new Error(`retention ${retention} gave ${l.change}`);
        if (l.capped !== retention * 1.1 > 0.99 + 1e-12) throw new Error(`capped flag at ${retention}`);
      }
      const r = run({ controls: { retention: 0.95 } });
      near(r.levers.find((x) => x.id === "retention").to, 0.99, 1e-12, "capped at 99%");
      has(render(r), /capped at 99%/, "cap note");
      has(render(run({ controls: VIREO })), /Still active a week later, 75% to 82\.5%/, "label");
    },
  },
  {
    // The slow loop settles at 1 / (1 - 0.032 x 12.5) = 1.67 times, but over 26 weeks adds only 9.1%.
    name: "verdicts: a channel, a loop still climbing, growth without limit and a loop with K of 0",
    run: () => {
      const t = render(run({ controls: TANGELO }));
      has(t, /one more channel, not a multiplier/, "Tangelo");
      has(t, /The best loop input is how many new users are still active a week later: 10% more gives \+0\.7% sign-ups/, "Tangelo best input");
      const slow = run({ controls: { seed: 1000, shares: 1, reach: 1, conv: 0.032, cycle: 28, retention: 0.98, horizon: 26 } });
      near(slow.amp, 1.0910288, 1e-6, "slow amplification");
      const s = render(slow);
      hasNot(s, /one more channel/, "slow loop");
      has(s, /still climbing/, "slow loop");
      // Tangelo at 97% settles at 1 / (1 - 0.3125) = 1.45 times: above the 1.1 line, though it adds only 10.0% in 26 weeks.
      const t97 = run({ controls: { ...TANGELO, retention: 0.97 } });
      near(t97.settle, 1 / (1 - 0.3125), 1e-9, "Tangelo at 97%");
      has(render(t97), /still climbing/, "Tangelo at 97%");
      has(render(run({ controls: { conv: 1 } })), /grow without limit: over a trillion in week 26 alone\. No real loop keeps that up/, "runaway");
      const zero = run({ controls: { ...VIREO, shares: 0 } });
      has(render(zero), /brings nobody: nobody shares, a share reaches nobody, or nobody signs up\. Fix that step before anything else\./, "K of 0");
      has(summary(zero), /K is 0, so no loop input moves sign-ups yet/, "K of 0 summary");
    },
  },
  {
    // K 0.04016 a cycle of 28 days at 98%: 0.502 a life, so it doubles, but only in week 484.
    // At 0.04008 it would take until week 552, past the ten years searched.
    name: "a doubling after nine years is found, and the search stops at ten",
    run: () => {
      near(doublingWeek({ seed: 100, k: 0.5, cycle: 7, retention: 0.5 }), 3, 0, "three-week run");
      if (doublingWeek({ seed: 100, k: 0.2, cycle: 7, retention: 0.5 }) !== null) throw new Error("0.4 a life should never double");
      near(doublingWeek({ seed: 1000, k: 0.04016, cycle: 28, retention: 0.98 }), 484, 0, "week 484");
      if (doublingWeek({ seed: 1000, k: 0.04008, cycle: 28, retention: 0.98 }) !== null) throw new Error("week 552 is past the search");
      has(render(run({ controls: { seed: 1000, shares: 1, reach: 1, conv: 0.04008, cycle: 28, retention: 0.98, horizon: 26 } })), /more than ten years/, "slow doubling");
    },
  },
  {
    name: "one sign-up or more per active life is flagged as growth without limit",
    run: () => {
      const r = run({ controls: { seed: 100, shares: 1, reach: 1, conv: 0.5, cycle: 7, retention: 0.5, horizon: 52 } });
      if (!r.explosive || Number.isFinite(r.settle)) throw new Error("should be flagged");
      near(r.life, 1, 1e-12, "life");
    },
  },
  {
    name: "sign-ups too big to count leave no broken numbers",
    run: () => {
      const r = run({ controls: { shares: 100, reach: 100, conv: 1, cycle: 1, retention: 0.9, horizon: 156 } });
      const out = render(r) + summary(r);
      hasNot(out, /NaN|undefined|n\/a/, "overflow");
    },
  },
  {
    name: "the loop's cost is its sign-ups times the cost of each",
    run: () => {
      const r = run({ controls: TANGELO });
      near(r.loopCost, r.sim.loopTotal * 20, 1e-6, "cost");
      if (!(r.amp > 1 && r.amp < 1.1)) throw new Error(`tangelo amplification ${r.amp}`);
    },
  },
  {
    name: "the form shows percentages and reads them back as shares",
    run: () => {
      for (const c of [LARKSPUR, VIREO, TANGELO, DEFAULTS]) {
        const back = readControls(form(controls(c)));
        for (const k of ["seed", "shares", "reach", "conv", "cycle", "retention", "horizon"]) near(back[k], c[k], 1e-12, k);
      }
      has(controls(VIREO), /name="conv" value="1.5"/, "conv shown as a percentage");
      has(controls(VIREO), /name="retention" value="75"/, "retention shown as a percentage");
      throws(() => parse("", readControls(form(controls(VIREO), { seed: "" }))), /has to be a number/, "an empty field");
    },
  },
  {
    name: "no seed, 100% retention or a zero cycle each throw a plain error",
    run: () => {
      throws(() => parse("", { seed: 0 }), /at least 1/, "seed");
      throws(() => parse("", { seed: 0.5 }), /at least 1/, "seed under one");
      throws(() => parse("", { retention: 1 }), /between 0% and 99%/, "retention");
      throws(() => parse("", { retention: 0.995 }), /between 0% and 99%/, "retention over the field's limit");
      throws(() => parse("", { cycle: 0 }), /at least one day/, "cycle");
      throws(() => parse("", { horizon: 400 }), /between 1 and 156/, "horizon");
      throws(() => parse("", { conv: 6 }), /between 0% and 100%/, "conv");
      throws(() => parse("", { reach: -1 }), /zero or more/, "reach");
      throws(() => parse("", { shares: -0.5 }), /zero or more/, "shares");
      throws(() => parse("", { shares: Infinity }), /has to be a number/, "infinite shares");
      throws(() => parse("", { seed: "lots" }), /has to be a number/, "text");
    },
  },
  {
    name: "numbers written as text are read as numbers; horizon rounds and a negative cost is none",
    run: () => {
      const p = parse("", { seed: "1100", conv: "1.5%" });
      if (p.seed !== 1100 || p.conv !== 0.015) throw new Error(`read ${p.seed} and ${p.conv}`);
      near(run({ controls: { ...VIREO, seed: "1100" } }).amp, run({ controls: VIREO }).amp, 1e-12, "same as a number");
      if (parse("", { horizon: 1.4 }).horizon !== 1 || parse("", { cost: -5 }).cost !== 0) throw new Error("horizon or cost");
    },
  },
  {
    name: "big numbers read in words, and the tool's words fit the inputs",
    run: () => {
      if (count(2.5e9) !== "2.5 billion" || count(12345) !== "12,345") throw new Error("count words");
      if (count(9999999) !== "9,999,999" || count(1.5e7) !== "15.0 million") throw new Error("the million line");
      if (count(999.96e6) !== "1.0 billion" || count(999.96e9) !== "about a trillion" || count(2e12) !== "over a trillion") throw new Error("rounding up a unit");
      const t = run({ controls: TANGELO });
      has(render(t), /<b>0\.0375<\/b><small>0\.25 shares × 1 reached × 15% sign up<\/small>/, "K stat shows the inputs as typed");
      has(render(run({ controls: { ...VIREO, horizon: 1 } })), /Sign-ups in 1 week</, "one week");
      has(summary(run({ controls: { ...LARKSPUR, cycle: 10.5 } })), /a cycle of 10\.5 days/, "cycle as typed");
      has(summary(t), /Made with the growth loop play, AI Workflow Handbook\.$/, "summary ends with the credit");
    },
  },
];

// Pins the loop model to values worked out by hand: K, a three-week run of the
// simulation, the steady state it settles to, the one-trip closed form
// 1 / (1 - K), the cycle time trade, the 10% tests and the doubling week.
import { kFactor, tripsPerLife, simulate, doublingWeek, parse, compute, run, count } from "./growth-loop.js";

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
    name: "the 10% tests: other channels give exactly +10%, shares, reach and sign-up rate tie, a longer cycle costs",
    run: () => {
      const r = run({ controls: { seed: 1100, shares: 2, reach: 3, conv: 0.015, cycle: 7, retention: 0.75, horizon: 26 } });
      const by = Object.fromEntries(r.levers.map((l) => [l.id, l.change]));
      near(by.seed, 0.1, 1e-12, "seed");
      if (by.shares !== by.reach || by.reach !== by.conv) throw new Error("the K steps should tie exactly");
      if (!(by.cycle < 0)) throw new Error("a longer cycle should cost sign-ups");
      if (r.top.id !== "retention") throw new Error(`top lever ${r.top.id}`);
    },
  },
  {
    // From the three-week run above: week 3 has 200 sign-ups, twice the seed. Under 0.5 per life it never doubles.
    name: "the doubling week, and never when each user brings under 0.5",
    run: () => {
      near(doublingWeek({ seed: 100, k: 0.5, cycle: 7, retention: 0.5 }), 3, 0, "doubling week");
      if (doublingWeek({ seed: 100, k: 0.2, cycle: 7, retention: 0.5 }) !== null) throw new Error("0.4 a life should never double");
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
    name: "the loop's cost is its sign-ups times the cost of each",
    run: () => {
      const r = run({ controls: { seed: 4200, shares: 0.25, reach: 1, conv: 0.15, cycle: 28, retention: 0.7, horizon: 26, cost: 20 } });
      near(r.loopCost, r.sim.loopTotal * 20, 1e-6, "cost");
      if (!(r.amp > 1 && r.amp < 1.1)) throw new Error(`tangelo amplification ${r.amp}`);
    },
  },
  {
    name: "no seed, 100% retention or a zero cycle each throw a plain error; big numbers read in words",
    run: () => {
      throws(() => parse("", { seed: 0 }), /above zero/, "seed");
      throws(() => parse("", { retention: 1 }), /under 100%/, "retention");
      throws(() => parse("", { cycle: 0 }), /at least one day/, "cycle");
      throws(() => parse("", { horizon: 400 }), /between 1 and 156/, "horizon");
      if (count(2.5e9) !== "2.5 billion" || count(12345) !== "12,345") throw new Error("count words");
    },
  },
];

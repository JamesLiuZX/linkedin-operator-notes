// Pins the test planner's arithmetic to values worked out by hand from the
// two-proportion formula, and its split check to known chi-square tails.
import { perArm, powerAt, detectable, srm, compute } from "./test-plan.js";
import { chi2Sf } from "./_lib.js";

const near = (a, b, tol, what) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: got ${a}, expected ${b} within ${tol}`);
};

export default [
  { name: "10% to 12% needs 3,841 a group (Fleiss, no continuity correction)", run: () => near(perArm(0.1, 0.12), 3841, 0, "n") },
  { name: "33.4% to 34.4% needs 35,175 a group", run: () => near(perArm(0.334, 0.344), 35175, 0, "n") },
  { name: "power at the planned size is the power asked for", run: () => near(powerAt(0.1, 0.12, 3841), 0.8, 0.002, "power") },
  { name: "detectable lift inverts the sample size", run: () => near(detectable(0.1, 3841), 0.02, 0.0002, "mde") },
  { name: "chi-square tail with 1 df at 3.841 is 0.05", run: () => near(chi2Sf(3.841, 1), 0.05, 0.0005, "p") },
  { name: "chi-square tail with 2 df at 6 is e^-3", run: () => near(chi2Sf(6, 2), Math.exp(-3), 1e-6, "p") },
  { name: "a 31,204 to 28,975 split is a mismatch", run: () => { if (!(srm([31204, 28975], [1, 1]).p < 1e-10)) throw new Error("missed the mismatch"); } },
  { name: "a 20,912 to 20,958 split is fine", run: () => { if (!(srm([20912, 20958], [1, 1]).p > 0.5)) throw new Error("false alarm"); } },
  {
    name: "runtime rounds up to whole weeks",
    run: () => {
      const r = compute({ baseline: 0.334, mde: 0.01, mdeKind: "abs", alpha: 0.05, power: 0.8, weekly: 21000, share: 1, arms: 2, plannedDays: 14 });
      near(r.weeks, 4, 0, "weeks");
    },
  },
  {
    name: "three arms split the false positive rate between two comparisons",
    run: () => {
      const r = compute({ baseline: 0.2, mde: 0.02, mdeKind: "abs", alpha: 0.05, power: 0.8, weekly: 10000, share: 1, arms: 3, plannedDays: 14, correct: "yes" });
      near(r.alpha, 0.025, 1e-12, "alpha");
    },
  },
];

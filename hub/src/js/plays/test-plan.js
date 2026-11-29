// hub/src/js/plays/test-plan.js
//
// Play: size the test before you run it. Given a baseline rate, the smallest
// lift worth shipping and the traffic, it says how many people each arm needs,
// how many weeks that takes, and what the test can and cannot detect if it runs
// for less. A second part checks a finished test's split for sample ratio
// mismatch, the bug that makes a result untrustworthy before anyone reads it.
//
// The sample size is the standard normal approximation for two proportions
// (pooled variance under the null, unpooled under the alternative), the same
// formula most calculators use. scripts/plays-check.mjs pins it to values
// computed by hand.

import { mountWorkbench, pageData, lineChart, statRow, verdict, notes, field, select, formValues, fmt, pct, normPpf, normCdf, chi2Sf, clamp, round } from "./_lib.js";

/** People needed in each arm to detect p1 -> p2 with a two-sided test at alpha and the given power. */
export function perArm(p1, p2, alpha = 0.05, power = 0.8) {
  if (!(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1) || p1 === p2) return NaN;
  const za = normPpf(1 - alpha / 2);
  const zb = normPpf(power);
  const pbar = (p1 + p2) / 2;
  const top = za * Math.sqrt(2 * pbar * (1 - pbar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((top * top) / ((p2 - p1) * (p2 - p1)));
}

/** The chance a test with n per arm sees a real change from p1 to p2 (two-sided, normal approximation). */
export function powerAt(p1, p2, n, alpha = 0.05) {
  if (!(n > 0) || p1 === p2) return NaN;
  const za = normPpf(1 - alpha / 2);
  const pbar = (p1 + p2) / 2;
  const se0 = Math.sqrt((2 * pbar * (1 - pbar)) / n);
  const se1 = Math.sqrt((p1 * (1 - p1) + p2 * (1 - p2)) / n);
  const d = Math.abs(p2 - p1);
  return normCdf((d - za * se0) / se1) + normCdf((-d - za * se0) / se1);
}

/** The smallest absolute lift a test with n per arm can detect, found by bisection. */
export function detectable(p1, n, alpha = 0.05, power = 0.8) {
  if (!(n > 0)) return NaN;
  let lo = 1e-6;
  let hi = 1 - p1 - 1e-6;
  if (perArm(p1, p1 + hi, alpha, power) > n) return NaN;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (perArm(p1, p1 + mid, alpha, power) > n) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Sample ratio mismatch: chi-square goodness of fit of the observed arm sizes against the planned split. */
export function srm(counts, split) {
  const n = counts.reduce((a, b) => a + b, 0);
  const w = split.reduce((a, b) => a + b, 0);
  const expected = split.map((s) => (n * s) / w);
  const chi2 = counts.reduce((acc, c, i) => acc + ((c - expected[i]) ** 2) / expected[i], 0);
  return { n, expected, chi2, p: chi2Sf(chi2, counts.length - 1) };
}

/**
 * model: { baseline, mde, mdeKind: "abs"|"rel", alpha, power, weekly, share, arms, plannedDays, observed: [a, b] }
 */
export function compute(m) {
  const arms = Math.max(2, Math.round(m.arms || 2));
  // Every variant is compared with control, so the error rate is split between the comparisons.
  const comparisons = arms - 1;
  const alpha = m.correct && comparisons > 1 ? m.alpha / comparisons : m.alpha;
  const lift = m.mdeKind === "rel" ? m.baseline * m.mde : m.mde;
  const p2 = m.baseline + lift;
  const n = perArm(m.baseline, p2, alpha, m.power);
  const total = n * arms;
  const perDay = (m.weekly * m.share) / 7;
  const days = perDay > 0 ? total / perDay : Infinity;
  // Whole weeks, never fewer than one: behaviour on a Monday is not behaviour on a Saturday.
  const weeks = Math.max(1, Math.ceil(days / 7 - 1e-9));
  const curve = [];
  for (let wk = 1; wk <= 12; wk++) {
    const nArm = (perDay * 7 * wk) / arms;
    const d = detectable(m.baseline, nArm, alpha, m.power);
    curve.push([wk, d]);
  }
  const planned = m.plannedDays > 0 ? (perDay * m.plannedDays) / arms : NaN;
  const plannedMde = Number.isFinite(planned) ? detectable(m.baseline, planned, alpha, m.power) : NaN;
  const plannedPower = Number.isFinite(planned) ? powerAt(m.baseline, p2, planned, alpha) : NaN;
  const obs = (m.observed || []).filter((x) => Number.isFinite(x) && x > 0);
  const ratio = obs.length === arms ? srm(obs, Array(arms).fill(1)) : null;
  return { ...m, arms, alpha, comparisons, lift, p2, n, total, perDay, days, weeks, curve, planned, plannedMde, plannedPower, srm: ratio };
}

const DEFAULTS = { baseline: 0.2, mde: 0.02, mdeKind: "abs", alpha: 0.05, power: 0.8, weekly: 10000, share: 1, arms: 2, plannedDays: 14, correct: "yes" };

function controls(v) {
  const c = { ...DEFAULTS, ...v };
  return `
    <div class="pf-grid">
      ${field("baseline", "Baseline rate", round(c.baseline * 100, 2), { suffix: "%", step: "0.1", hint: "The metric in control today" })}
      ${field("mde", "Smallest lift worth shipping", round(c.mde * 100, 2), { suffix: c.mdeKind === "rel" ? "% of base" : "pts", step: "0.1" })}
      ${select("mdeKind", "Lift is", c.mdeKind, [["abs", "Absolute (points)"], ["rel", "Relative (% of base)"]])}
      ${field("weekly", "Eligible people a week", c.weekly, { step: "100" })}
      ${field("share", "Share of them in the test", round(c.share * 100, 0), { suffix: "%", step: "5", min: 1, max: 100 })}
      ${field("arms", "Arms, control included", c.arms, { step: "1", min: 2, max: 6 })}
      ${select("alpha", "False positive rate", c.alpha, [["0.1", "10% (exploratory)"], ["0.05", "5% (usual)"], ["0.01", "1% (strict)"]])}
      ${select("power", "Power", c.power, [["0.7", "70%"], ["0.8", "80% (usual)"], ["0.9", "90%"]])}
      ${field("plannedDays", "Days you planned to run", c.plannedDays, { step: "1", min: 0 })}
    </div>
    <details class="pf-more"${c.observed ? " open" : ""}>
      <summary>Check a finished test's split</summary>
      <div class="pf-grid">
        ${field("obsA", "People in control", c.observed?.[0] ?? "", { step: "1" })}
        ${field("obsB", "People in the variant", c.observed?.[1] ?? "", { step: "1" })}
      </div>
    </details>`;
}

function readControls(form) {
  const v = formValues(form);
  return {
    baseline: v.baseline / 100,
    mde: v.mde / 100,
    mdeKind: v.mdeKind,
    weekly: v.weekly,
    share: clamp(v.share / 100, 0.01, 1),
    arms: v.arms,
    alpha: Number(v.alpha),
    power: Number(v.power),
    plannedDays: v.plannedDays,
    correct: "yes",
    observed: [v.obsA, v.obsB],
  };
}

function parse(_text, opts) {
  const m = { ...DEFAULTS, ...opts };
  if (!(m.baseline > 0 && m.baseline < 1)) throw new Error("The baseline rate has to be between 0% and 100%.");
  if (!(m.mde > 0)) throw new Error("The smallest lift worth shipping has to be above zero.");
  const p2 = m.mdeKind === "rel" ? m.baseline * (1 + m.mde) : m.baseline + m.mde;
  if (!(p2 < 1)) throw new Error("Baseline plus the lift goes past 100%. Lower one of them.");
  if (!(m.weekly > 0)) throw new Error("Eligible people a week has to be above zero.");
  return m;
}

const weeksWord = (n) => (n === 1 ? "1 week" : `${fmt(n)} weeks`);

function render(r) {
  const liftTxt = r.mdeKind === "rel" ? `${fmt(r.mde * 100, 1)}% relative (${fmt(r.lift * 100, 2)} pts)` : `${fmt(r.lift * 100, 2)} pts`;
  const tone = r.weeks <= 4 ? "ok" : r.weeks <= 8 ? "warn" : "bad";
  const chart = lineChart({
    series: [{ name: "Detectable lift", points: r.curve.map(([w, d]) => [w, d * 100]), tone: "c", dots: true }],
    bands: [{ y0: 0, y1: r.lift * 100, tone: "ok", label: "Lifts too small to matter to you" }],
    vlines: [{ x: Math.min(12, r.weeks), label: `${weeksWord(r.weeks)} needed`, tone: tone === "ok" ? "ok" : "bad" }],
    xLabel: "Weeks the test runs",
    yLabel: "Smallest detectable lift (pts)",
    xFmt: (v) => `${fmt(v)}w`,
    yFmt: (v) => fmt(v, 1),
    xDomain: [1, 12],
    yDomain: [0, Math.max(r.lift * 100 * 2.2, ...r.curve.filter(([, d]) => Number.isFinite(d)).map(([, d]) => d * 100))],
    title: "Smallest detectable lift by weeks of runtime",
  });

  const planLine = Number.isFinite(r.plannedMde)
    ? r.plannedMde <= r.lift + 1e-9
      ? `The ${fmt(r.plannedDays)} days you planned are enough: they can detect ${fmt(r.plannedMde * 100, 2)} pts.`
      : `The ${fmt(r.plannedDays)} days you planned can only detect ${fmt(r.plannedMde * 100, 2)} pts. At that length a real lift of ${fmt(r.lift * 100, 2)} pts is seen only ${pct(r.plannedPower, 0)} of the time, so it would be missed about ${fmt(Math.round((1 - r.plannedPower) * 10))} times in 10.`
    : "";

  const watch = [
    r.weeks > 8 ? "Over eight weeks is a long time to hold a decision. Test a bigger change, pick a metric closer to the change, or cut the variance with pre-test data (CUPED)." : "",
    r.arms > 2 ? `With ${r.arms - 1} variants each compared with control, the false positive rate is split between them (${fmt(r.alpha * 100, 2)}% each), which is why more people are needed.` : "",
    r.share < 1 ? `Only ${pct(r.share, 0)} of eligible people enter the test. Raising that share is the cheapest way to finish sooner.` : "",
    "Decide the run length now and read the result once, at the end. Checking every day and stopping on the first good day inflates false wins.",
    "Run whole weeks, even when the people arrive sooner, so every weekday is in both arms.",
  ].filter(Boolean);

  let srmHtml = "";
  if (r.srm) {
    // Microsoft's experimentation platform flags a mismatch below p = 0.0005.
    const bad = r.srm.p < 0.0005;
    srmHtml = `
      <div class="psub">
        <h4>The split check</h4>
        ${statRow([
          { k: "People in the test", v: fmt(r.srm.n) },
          { k: "Expected in each arm", v: fmt(r.srm.expected[0]) },
          { k: "Chi-square p-value", v: r.srm.p < 1e-6 ? "under 0.000001" : fmt(r.srm.p, 4), tone: bad ? "bad" : "ok" },
        ])}
        ${verdict(
          bad
            ? `The arms are not the sizes the split promised (${fmt(r.observed[0])} against ${fmt(r.observed[1])}). Something is losing or adding people in one arm, so do not read the result until you find what. Common causes: a redirect, a crash, a bot filter or a tracking call that fires in one arm only.`
            : `The arms are the sizes the split promised, within chance (${fmt(r.observed[0])} against ${fmt(r.observed[1])}). The result can be read.`,
          bad ? "bad" : "ok",
          "Split"
        )}
      </div>`;
  }

  return `
    ${statRow([
      { k: "People per arm", v: fmt(r.n), sub: `${fmt(r.total)} in total` },
      { k: "Runtime", v: weeksWord(r.weeks), sub: `${fmt(r.days, 1)} days of traffic`, tone },
      { k: "Detects", v: liftTxt, sub: `${pct(r.baseline, 1)} to ${pct(r.p2, 1)}` },
    ])}
    <figure class="pfig">${chart}<figcaption>Each dot is the smallest lift the test can reliably detect if it stops after that many weeks. Below the green band the lift is too small to matter to you anyway.</figcaption></figure>
    ${verdict(
      `To see a lift of ${liftTxt} on a ${pct(r.baseline, 1)} baseline you need ${fmt(r.n)} people in each arm. At ${fmt(r.perDay * 7)} people a week in the test, that is ${weeksWord(r.weeks)}. ${planLine}`,
      tone,
      "The plan"
    )}
    ${notes(watch)}
    ${srmHtml}`;
}

function summary(r) {
  const lines = [
    `Test plan: baseline ${pct(r.baseline, 1)}, smallest lift worth shipping ${fmt(r.lift * 100, 2)} pts, alpha ${r.alpha}, power ${pct(r.power, 0)}.`,
    `People per arm: ${fmt(r.n)} (${fmt(r.total)} total across ${r.arms} arms).`,
    `Traffic in the test: ${fmt(r.perDay * 7)} a week. Runtime: ${weeksWord(r.weeks)}.`,
  ];
  if (Number.isFinite(r.plannedMde)) lines.push(`The planned ${r.plannedDays} days can detect ${fmt(r.plannedMde * 100, 2)} pts, with ${pct(r.plannedPower, 0)} power for the lift above.`);
  if (r.srm) lines.push(`Split check: ${fmt(r.observed[0])} vs ${fmt(r.observed[1])}, p = ${r.srm.p < 1e-6 ? "<0.000001" : fmt(r.srm.p, 4)}${r.srm.p < 0.0005 ? " (sample ratio mismatch: do not read the result)" : " (fine)"}.`);
  lines.push("Made with the test plan play, AI Workflow Handbook.");
  return lines.join("\n");
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || "", { ...DEFAULTS, ...(d.controls || {}) }));
}

export function mount(root) {
  const data = pageData(root);
  return mountWorkbench(root, {
    data,
    box: false,
    controls,
    readControls,
    ownControls: DEFAULTS,
    ownBrief: "Put in your own numbers. The baseline is the metric in control today; the lift is the smallest change you would ship for.",
    parse,
    compute,
    render,
    summary,
  });
}

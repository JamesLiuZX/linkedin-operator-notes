// hub/src/js/plays/test-plan.js
//
// Play: size the test before you run it. Given a baseline rate, the smallest
// lift worth shipping and the traffic, it says how many people each arm needs,
// how many weeks that takes, and what the test can and cannot detect if it runs
// for less. A second part checks a finished test's split for sample ratio
// mismatch, the bug that makes a result untrustworthy before anyone reads it.
//
// The sample size is the normal approximation for two proportions (Fleiss,
// without continuity correction): the variance under the null from the average
// of the two rates, under the alternative from each rate. Evan Miller's
// calculator, linked from the page, takes the null variance from the baseline
// alone, so its answers run a little lower. The tests beside this file pin it
// to values computed by hand.

import { mountWorkbench, pageData, lineChart, statRow, verdict, notes, field, select, formValues, fmt, pct, normPpf, normCdf, chi2Sf, clamp, round } from "./_lib.js";

/**
 * The split check fails below this p-value. The experiment readout workflow
 * uses the same line, so the planner and the readout agree on a broken split.
 * Microsoft's platform uses a stricter 0.0005.
 */
export const SRM_P = 0.001;

/** People needed in each arm to detect p1 -> p2 with a two-sided test at alpha and the given power. */
export function perArm(p1, p2, alpha = 0.05, power = 0.8) {
  if (!(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1) || p1 === p2) return NaN;
  const za = normPpf(1 - alpha / 2);
  const zb = normPpf(power);
  const pbar = (p1 + p2) / 2;
  const top = za * Math.sqrt(2 * pbar * (1 - pbar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((top * top) / ((p2 - p1) * (p2 - p1)));
}

/**
 * The chance a two-sided test with n per arm comes out significant in the
 * right direction when the real change is p1 -> p2 (normal approximation).
 * A significant result the wrong way round is not the lift being seen.
 */
export function powerAt(p1, p2, n, alpha = 0.05) {
  if (!(n > 0) || p1 === p2) return NaN;
  const za = normPpf(1 - alpha / 2);
  const pbar = (p1 + p2) / 2;
  const se0 = Math.sqrt((2 * pbar * (1 - pbar)) / n);
  const se1 = Math.sqrt((p1 * (1 - p1) + p2 * (1 - p2)) / n);
  const d = Math.abs(p2 - p1);
  return normCdf((d - za * se0) / se1);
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
 * model: { baseline, mde, mdeKind: "abs"|"rel", alpha, power, weekly, share, arms, plannedDays, observed: [a, b, ...] }
 */
export function compute(m) {
  const arms = Math.max(2, Math.round(m.arms || 2));
  // Every variant is compared with control, so the false positive rate is split between the comparisons.
  const comparisons = arms - 1;
  const alpha = comparisons > 1 ? m.alpha / comparisons : m.alpha;
  const lift = m.mdeKind === "rel" ? m.baseline * m.mde : m.mde;
  const p2 = m.baseline + lift;
  const n = perArm(m.baseline, p2, alpha, m.power);
  const total = n * arms;
  // New people a week: someone who comes back is already in their arm and adds nobody.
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
  // Whole people in each arm over the planned days. The small allowance stops float error in
  // weekly x share from making an exact plan one person short.
  const plannedPeople = Number.isFinite(planned) ? Math.floor(planned + 1e-6) : NaN;
  const short = Number.isFinite(planned) ? Math.max(0, n - plannedPeople) : NaN;
  const plannedMde = Number.isFinite(planned) ? detectable(m.baseline, planned, alpha, m.power) : NaN;
  const plannedPower = Number.isFinite(planned) ? powerAt(m.baseline, p2, planned, alpha) : NaN;
  // Under an equal split any two arms are expected 1:1, so the check runs on the counts given,
  // two or more of them. An arm that logged nobody stays in: it is the plainest mismatch there is.
  const counts = (m.observed || []).filter((x) => Number.isFinite(x) && x >= 0);
  const ratio = counts.length >= 2 && counts.length <= arms && counts.some((x) => x > 0) ? srm(counts, Array(counts.length).fill(1)) : null;
  return {
    ...m,
    arms,
    alphaTotal: m.alpha,
    alpha,
    comparisons,
    lift,
    p2,
    n,
    total,
    perDay,
    days,
    weeks,
    curve,
    planned,
    plannedPeople,
    short,
    plannedMde,
    plannedPower,
    srm: ratio && { ...ratio, counts, bad: ratio.p < SRM_P },
  };
}

const DEFAULTS = { baseline: 0.2, mde: 0.02, mdeKind: "abs", alpha: 0.05, power: 0.8, weekly: 10000, share: 1, arms: 2, plannedDays: 14 };

const unitOf = (kind) => (kind === "rel" ? "% of base" : "pts");

function controls(v) {
  const c = { ...DEFAULTS, ...v };
  return `
    <div class="pf-grid">
      ${field("baseline", "Baseline rate", round(c.baseline * 100, 2), { suffix: "%", step: "0.1", hint: "The metric today, for the people in the test" })}
      ${field("mde", "Smallest lift worth shipping", round(c.mde * 100, 2), { suffix: unitOf(c.mdeKind), step: "0.1" })}
      ${select("mdeKind", "Lift is", c.mdeKind, [["abs", "Absolute (points)"], ["rel", "Relative (% of base)"]])}
      ${field("weekly", "New eligible people a week", c.weekly, { step: "100", hint: "Count each person once, even if they come back every week" })}
      ${field("share", "Share of them in the test", round(c.share * 100, 0), { suffix: "%", step: "5", min: 1, max: 100 })}
      ${field("arms", "Arms, control included", c.arms, { step: "1", min: 2, max: 6 })}
      ${select("alpha", "False positive rate", c.alpha, [["0.1", "10% (exploratory)"], ["0.05", "5% (usual)"], ["0.01", "1% (strict)"]])}
      ${select("power", "Power", c.power, [["0.7", "70%"], ["0.8", "80% (usual)"], ["0.9", "90%"]])}
      ${field("plannedDays", "Days you planned to run", c.plannedDays, { step: "1", min: 0 })}
    </div>
    <details class="pf-more"${c.observed ? " open" : ""}>
      <summary>Check a finished test's split (equal arms only)</summary>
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
    observed: [v.obsA, v.obsB],
  };
}

export function parse(_text, opts) {
  const m = { ...DEFAULTS, ...opts };
  if (!(m.baseline > 0 && m.baseline < 1)) throw new Error("The baseline rate has to be between 0% and 100%.");
  if (!(m.mde > 0)) throw new Error("The smallest lift worth shipping has to be above zero.");
  const p2 = m.mdeKind === "rel" ? m.baseline * (1 + m.mde) : m.baseline + m.mde;
  if (!(p2 < 1)) throw new Error("Baseline plus the lift goes past 100%. Lower one of them.");
  if (!(m.weekly > 0)) throw new Error("New eligible people a week has to be a number above zero, typed without commas.");
  if (!(m.share > 0 && m.share <= 1)) throw new Error("Share of them in the test has to be between 1% and 100%.");
  if (Number.isFinite(m.plannedDays) && !(m.plannedDays >= 0 && Number.isInteger(m.plannedDays))) throw new Error("Days you planned to run has to be a whole number of days, or blank.");
  if ((m.observed || []).some((x) => Number.isFinite(x) && !(x >= 0 && Number.isInteger(x)))) throw new Error("People in each arm has to be a whole number, zero or more.");
  return m;
}

const weeksWord = (n) => (n === 1 ? "1 week" : `${fmt(n)} weeks`);
const daysWord = (n) => (n === 1 ? "1 day" : `${fmt(n)} days`);
/** Power as a percentage that never rounds up to a certainty. */
const powerTxt = (p) => (p > 0.995 ? "over 99%" : pct(p, 0));
const missedTxt = (p) => {
  const k = Math.round((1 - p) * 10);
  return k >= 10 ? "so it would almost always be missed" : `so it would be missed about ${k} ${k === 1 ? "time" : "times"} in 10`;
};
/** A p-value with enough digits to sit beside the 0.001 line without looking like it, or like zero. */
const pTxt = (p) => (p < 1e-6 ? "under 0.000001" : p < 0.001 ? p.toPrecision(2) : fmt(p, 4));
const liftOf = (r) => (r.mdeKind === "rel" ? `${fmt(r.mde * 100, 1)}% relative (${fmt(r.lift * 100, 2)} pts)` : `${fmt(r.lift * 100, 2)} pts`);
/** Rates near 0% or 100% need a second decimal, or 0.10% to 0.15% reads as 0.1% to 0.2%. */
const rateDigits = (r) => (r.baseline < 0.01 || r.p2 > 0.99 ? 2 : 1);

/** The sentence on the days the team planned: short of the size, enough, or enough but not whole weeks. */
function planText(r) {
  if (!Number.isFinite(r.planned)) return "";
  const days = daysWord(r.plannedDays);
  if (r.short > 0) {
    const can = !Number.isFinite(r.plannedMde)
      ? "That is too few to detect any lift. "
      : fmt(r.plannedMde * 100, 2) !== fmt(r.lift * 100, 2)
        ? `They can only detect ${fmt(r.plannedMde * 100, 2)} pts. `
        : "";
    return `With the ${days} you planned, each arm gets ${fmt(r.plannedPeople)} people, ${fmt(r.short)} short of ${fmt(r.n)}. ${can}A real lift of ${fmt(r.lift * 100, 2)} pts would be seen ${powerTxt(r.plannedPower)} of the time, ${missedTxt(r.plannedPower)}.`;
  }
  if (r.plannedDays % 7) {
    const one = r.plannedDays === 1;
    const but = r.plannedDays < 7 ? `${one ? "it is" : "they are"} less than a week` : "they are not whole weeks";
    return `The ${days} you planned ${one ? "has" : "have"} enough people to detect ${fmt(r.plannedMde * 100, 2)} pts, but ${but}. Run ${weeksWord(Math.ceil(r.plannedDays / 7))}, so each day of the week counts the same number of times.`;
  }
  return `The ${days} you planned are enough: they can detect ${fmt(r.plannedMde * 100, 2)} pts.`;
}

export function render(r) {
  const liftTxt = liftOf(r);
  const dp = rateDigits(r);
  const tone = r.weeks <= 4 ? "ok" : r.weeks <= 8 ? "warn" : "bad";
  // A plan that is short of the size, or not whole weeks, is never shown as fine.
  const planTone = tone === "ok" && Number.isFinite(r.planned) && (r.short > 0 || r.plannedDays % 7) ? "warn" : tone;
  const chart = lineChart({
    series: [{ name: "Detectable lift", points: r.curve.map(([w, d]) => [w, d * 100]), tone: "c", dots: true }],
    bands: [{ y0: 0, y1: r.lift * 100, tone: "ok", label: "Lifts too small to matter to you" }],
    vlines: [{ x: Math.min(12, r.weeks), label: `${weeksWord(r.weeks)} needed`, tone }],
    xLabel: "Weeks the test runs",
    yLabel: "Smallest detectable lift (pts)",
    xFmt: (v) => `${fmt(v)}w`,
    yFmt: (v) => fmt(v, 1),
    xDomain: [1, 12],
    yDomain: [0, Math.max(r.lift * 100 * 2.2, ...r.curve.filter(([, d]) => Number.isFinite(d)).map(([, d]) => d * 100))],
    title: "Smallest detectable lift by weeks of runtime",
  });

  const watch = [
    r.weeks > 8 ? "Over eight weeks is a long time to hold a decision. Test a bolder change, pick a metric closer to the change, include more of the traffic, or, if the people were active before the test, cut the variance with their pre-test data (CUPED)." : "",
    r.weeks === 1 ? "The people arrive within a week, but one week holds each day only once, so a holiday or an outage weighs heavily. If you can spare a second week, run two." : "",
    r.arms > 2 ? `With ${r.comparisons} variants each compared with control, the false positive rate is split between them (${fmt(r.alpha * 100, 2)}% each). Each arm needs more people, and there are more arms to fill.` : "",
    r.share < 1 ? `Only ${pct(r.share, r.share > 0.99 ? 1 : 0)} of eligible people enter the test. Raising that share is the cheapest way to finish sooner.` : "",
    r.lift > r.baseline ? "The lift is bigger than the baseline itself. If that is not what you meant, check the baseline is typed as a percentage: 33.4 for 33.4%." : "",
    r.n * Math.min(r.baseline, 1 - r.p2) < 10 ? "With so few people in each arm, the approximation behind this size is rough. Plan for more, or use an exact test." : "",
    "Decide the run length now and make the call only at the end. Checking every day and stopping on the first good day inflates false wins.",
    "Run whole weeks, even when the people arrive sooner, so each day of the week, weekend included, counts the same number of times.",
    "Read the result only once the last person in has had the metric's full window, such as 7 days for a 7-day metric.",
  ].filter(Boolean);

  let srmHtml = "";
  if (r.srm) {
    const { bad, counts } = r.srm;
    const list = counts.map((x) => fmt(x)).join(" against ");
    srmHtml = `
      <div class="psub">
        <h4>The split check</h4>
        ${statRow([
          { k: "People counted", v: fmt(r.srm.n) },
          { k: "Expected in each arm", v: fmt(r.srm.expected[0]) },
          { k: "Chi-square p-value", v: pTxt(r.srm.p), tone: bad ? "bad" : "ok" },
        ])}
        ${verdict(
          bad
            ? `The arms are further from an even split than chance allows (${list}). Something is losing or adding people in one arm, so do not read the result until you find what. Common causes: a redirect, a crash, a bot filter, or logging that fires in one arm only or at a different moment in each arm.`
            : `The arms are as close to an even split as chance allows (${list}). The split shows no sign of people lost or added, so go on and read the result, guardrails included.`,
          bad ? "bad" : "ok",
          "Split"
        )}
        ${r.arms > counts.length ? notes([`With ${r.arms} arms, this checks the ${fmt(counts.length)} counts you entered against each other. Check each other variant against control the same way.`], "Note") : ""}
      </div>`;
  }

  return `
    ${statRow([
      { k: "People per arm", v: fmt(r.n), sub: `${fmt(r.total)} in total` },
      { k: "Runtime", v: weeksWord(r.weeks), sub: r.days < 0.1 ? "under 0.1 days of traffic" : `${fmt(r.days, 1)} days of traffic`, tone },
      { k: "Sized to detect", v: liftTxt, sub: `${pct(r.baseline, dp)} to ${pct(r.p2, dp)}` },
    ])}
    <figure class="pfig">${chart}<figcaption>Each dot is the smallest lift the test would detect ${pct(r.power, 0)} of the time if it stopped after that many weeks. The green band holds the lifts too small to matter to you, so the first dot inside it marks the shortest run that can see the lift worth shipping.</figcaption></figure>
    ${verdict(
      `To see a real lift of ${liftTxt} ${pct(r.power, 0)} of the time on a ${pct(r.baseline, dp)} baseline, you need ${fmt(r.n)} people in each arm. At ${fmt(r.perDay * 7)} new people a week in the test, that is ${weeksWord(r.weeks)}. ${planText(r)}`,
      planTone,
      "The plan"
    )}
    ${notes(watch)}
    ${srmHtml}`;
}

export function summary(r) {
  const lines = [
    `Test plan: baseline ${pct(r.baseline, rateDigits(r))}, smallest lift worth shipping ${liftOf(r)}, false positive rate ${pct(r.alphaTotal, 0)}${r.comparisons > 1 ? ` (${fmt(r.alpha * 100, 2)}% for each of ${r.comparisons} comparisons with control)` : ""}, power ${pct(r.power, 0)}.`,
    `People per arm: ${fmt(r.n)} (${fmt(r.total)} in total across ${r.arms} arms).`,
    `New people a week in the test: ${fmt(r.perDay * 7)}. Runtime: ${weeksWord(r.weeks)}.`,
  ];
  if (Number.isFinite(r.planned)) {
    lines.push(
      `Planned run: ${daysWord(r.plannedDays)}, giving each arm ${fmt(r.plannedPeople)} people${r.short > 0 ? `, ${fmt(r.short)} short of the size` : ""}. It ${Number.isFinite(r.plannedMde) ? `can detect ${fmt(r.plannedMde * 100, 2)} pts` : "cannot detect any lift"}, with ${powerTxt(r.plannedPower)} power for the lift above.${r.short === 0 && r.plannedDays % 7 ? ` Round it up to ${weeksWord(Math.ceil(r.plannedDays / 7))}.` : ""}`
    );
  }
  if (r.srm) lines.push(`Split check: ${r.srm.counts.map((x) => fmt(x)).join(" against ")}, p ${r.srm.p < 1e-6 ? "" : "= "}${pTxt(r.srm.p)}${r.srm.bad ? " (sample ratio mismatch: do not read the result)" : " (fine)"}.`);
  lines.push("Made with the test planner play, AI Workflow Handbook.");
  return lines.join("\n");
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || "", { ...DEFAULTS, ...(d.controls || {}) }));
}

export function mount(root) {
  const data = pageData(root);
  const bench = mountWorkbench(root, {
    data,
    box: false,
    controls,
    readControls,
    ownControls: DEFAULTS,
    ownBrief: "Put in your own numbers. The baseline is the metric as it is today, for the people the test will reach; the lift is the smallest change you would ship for.",
    parse,
    compute,
    render,
    summary,
  });
  // "Lift is" changes what the number beside it means, and the controls are only redrawn when a
  // case is picked, so the unit follows the select here.
  root.addEventListener("change", (ev) => {
    if (ev.target?.name !== "mdeKind") return;
    const em = root.querySelector('input[name="mde"] + em');
    if (em) em.textContent = unitOf(ev.target.value);
  });
  return bench;
}

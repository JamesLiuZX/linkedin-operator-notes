// hub/src/js/plays/growth-loop.js
//
// Play: model the growth loop before you build it. A loop is a product where
// the people who use it bring the next people in: they share something, the
// people who see it sign up, and some of those share again.
//
// The model, week by week:
//   K per cycle   = shares per active user x people reached per share x the
//                   share of them who sign up. Loop sign-ups per active user
//                   each time round the loop.
//   weekly rate   = K x 7 / cycle days: what each active user brings in a week.
//   active users  = every past week's new users, a cohort of size N active
//                   N x r^a after a weeks (r: share still active a week later).
//   sign-ups      = new users from other channels (the seed), plus the weekly
//                   rate x the users active the week before.
// Each new user goes round the loop L = (7 / cycle) / (1 - r) times while
// active, so brings K x L sign-ups over their active life. When that is under
// 1, weekly sign-ups settle at seed / (1 - K x L). The closed form shown for
// reference is the one-trip version: 1 / (1 - K) users per seed user.
//
// "The input that matters most" raises each input by 10% and compares total
// sign-ups at the horizon. Shares, reach and sign-up rate multiply into K, so
// they always tie.

import { mountWorkbench, pageData, lineChart, barRows, statRow, verdict, notes, field, formValues, fmt, pct, money, signed, round } from "./_lib.js";

export const DEFAULTS = { seed: 1000, shares: 1, reach: 3, conv: 0.05, cycle: 7, retention: 0.6, horizon: 26, cost: 0 };

/** Loop sign-ups each active user brings each time round the loop. */
export const kFactor = (m) => m.shares * m.reach * m.conv;

/** Trips round the loop an average new user makes while active: 7 / cycle a week, for 1 / (1 - r) weeks. */
export const tripsPerLife = (cycle, r) => 7 / cycle / (1 - r);

/**
 * Week by week. p: { seed, k, cycle, retention, weeks }. Sign-ups in a week are
 * the seed plus K x 7 / cycle for every user active the week before. Users who
 * join in a week count as active in it.
 */
export function simulate(p) {
  const perWeek = (p.k * 7) / p.cycle;
  let active = 0;
  let total = 0;
  let loopTotal = 0;
  const rows = [];
  for (let w = 1; w <= p.weeks; w++) {
    const loop = perWeek * active;
    const fresh = p.seed + loop;
    active = active * p.retention + fresh;
    total += fresh;
    loopTotal += loop;
    rows.push({ w, loop, fresh, active, total });
  }
  return { rows, total, loopTotal, seedTotal: p.seed * p.weeks, last: rows[rows.length - 1] };
}

/** The first week weekly sign-ups reach twice the seed, or null if they never do (within ten years). */
export function doublingWeek(p) {
  if (p.k * tripsPerLife(p.cycle, p.retention) < 0.5) return null;
  const perWeek = (p.k * 7) / p.cycle;
  let active = 0;
  for (let w = 1; w <= 520; w++) {
    const fresh = p.seed + perWeek * active;
    if (fresh >= 2 * p.seed) return w;
    active = active * p.retention + fresh;
  }
  return null;
}

const LEVERS = [
  { id: "seed", label: "New users from other channels +10%", short: "Other channels", bump: (p) => ({ ...p, seed: p.seed * 1.1 }) },
  { id: "shares", label: "Shares per active user +10%", short: "Shares per user", k: true, bump: (p) => ({ ...p, k: p.k * 1.1 }) },
  { id: "reach", label: "People reached per share +10%", short: "Reach per share", k: true, bump: (p) => ({ ...p, k: p.k * 1.1 }) },
  { id: "conv", label: "Sign-up rate of those reached +10%", short: "Sign-up rate", k: true, bump: (p) => ({ ...p, k: p.k * 1.1 }) },
  { id: "cycle", label: "Cycle time 10% longer", short: "Cycle time", bump: (p) => ({ ...p, cycle: p.cycle * 1.1 }) },
  {
    id: "retention",
    label: "Still active a week later +10%",
    short: "Retention",
    bump: (p) => {
      const r = Math.min(0.99, p.retention * 1.1);
      return { ...p, retention: r, capped: r < p.retention * 1.1 - 1e-12 };
    },
  },
];

export function compute(m) {
  const k = kFactor(m);
  const trips = tripsPerLife(m.cycle, m.retention);
  const life = k * trips;
  const base = { seed: m.seed, k, cycle: m.cycle, retention: m.retention, weeks: m.horizon };
  const sim = simulate(base);
  const levers = LEVERS.map((l, i) => {
    const p = l.bump(base);
    return { id: l.id, label: l.label, short: l.short, k: !!l.k, i, capped: !!p.capped, change: simulate(p).total / sim.total - 1 };
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.i - b.i);
  return {
    ...m,
    k,
    trips,
    life,
    sim,
    amp: sim.total / sim.seedTotal,
    once: k < 1 ? 1 / (1 - k) : Infinity,
    settle: life < 1 ? 1 / (1 - life) : Infinity,
    explosive: life >= 1,
    doubling: doublingWeek(base),
    levers,
    top: levers[0],
    loopCost: m.cost > 0 ? sim.loopTotal * m.cost : 0,
  };
}

/* ------------------------------------------------------------- words */

/** Whole people, up to the billions; anything past that is a sign the inputs are wrong. */
export function count(x) {
  if (!Number.isFinite(x)) return "no limit";
  if (x >= 1e12) return "over a trillion";
  if (x >= 1e9) return `${fmt(x / 1e9, 1)} billion`;
  if (x >= 1e7) return `${fmt(x / 1e6, 1)} million`;
  return fmt(x);
}

const axis = (v) => (v >= 1e9 ? `${fmt(v / 1e9, 1)}bn` : v >= 1e6 ? `${fmt(v / 1e6, v >= 1e7 ? 0 : 1)}m` : v >= 1e5 ? `${fmt(v / 1e3)}k` : fmt(v));

function topWords(r) {
  const t = r.top;
  const tied = t.k && r.levers.filter((x) => x.k && Math.abs(x.change - t.change) < 1e-9).length === 3;
  const v = tied ? "Any step of K" : t.short;
  const sub = t.id === "cycle" ? `10% longer costs ${fmt(Math.abs(t.change) * 100, 1)}% of sign-ups` : `${tied ? "shares, reach or sign-up rate: " : ""}+10% gives ${signed(t.change * 100, 1)} sign-ups`;
  const phrase = tied ? "any one of shares, reach and sign-up rate" : t.id === "seed" ? "new users from your other channels" : t.id === "cycle" ? "the cycle time" : t.id === "retention" ? "how many new users are still active a week later" : t.short.toLowerCase();
  const gain = t.id === "cycle" ? `10% longer costs ${fmt(Math.abs(t.change) * 100, 1)}% of sign-ups` : `10% more gives ${signed(t.change * 100, 1)} sign-ups`;
  return { v, sub, phrase, gain };
}

export function render(r) {
  const H = r.horizon;
  const top = topWords(r);
  const last = r.sim.last;

  const stats = statRow([
    { k: "K per cycle", v: fmt(r.k, 2), sub: `${fmt(r.shares, 1)} shares × ${fmt(r.reach, 1)} reached × ${pct(r.conv, 1)} sign up`, tone: r.k >= 1 ? "bad" : "" },
    { k: "Amplification", v: r.amp >= 1e4 ? "over 10,000×" : `${fmt(r.amp, 2)}×`, sub: `sign-ups with the loop against other channels alone, over ${fmt(H)} weeks`, tone: r.explosive ? "bad" : r.amp >= 1.2 ? "c" : "" },
    { k: `Sign-ups in ${fmt(H)} weeks`, v: count(r.sim.total), sub: `${count(r.sim.loopTotal)} of them from the loop` },
    { k: "The input that matters most", v: top.v, sub: top.sub },
  ]);

  const loopPts = r.sim.rows.map((x) => [x.w, x.fresh]);
  const gapAtEnd = last.fresh / r.seed - 1;
  const series = [{ name: "Other channels only", points: r.sim.rows.map((x) => [x.w, r.seed]), tone: "muted", dash: true, width: 2, label: gapAtEnd > 0.12 ? "Other channels only" : "" }];
  if (!r.explosive && r.life > 0) series.push({ name: "Where it settles", points: [[1, r.seed * r.settle], [Math.max(2, H), r.seed * r.settle]], tone: "ink", dash: true, width: 1.2 });
  series.push({ name: "With the loop", points: loopPts, tone: "c", width: 3, label: "With the loop" });
  const ymax = Math.max(r.seed * (r.explosive ? 1 : r.settle), ...loopPts.map((p) => p[1])) * 1.12;
  const chart = lineChart({
    series,
    xLabel: "Week",
    yLabel: "Sign-ups a week",
    xFmt: (v) => fmt(v),
    yFmt: axis,
    xDomain: [1, Math.max(2, H)],
    yDomain: [0, ymax],
    title: "Weekly sign-ups with and without the loop",
  });

  const bars = barRows(
    r.levers.map((l) => ({ label: l.label, value: l.change * 100, tone: l.change < 0 ? "bad" : l.id === "seed" ? "muted" : "c" })),
    { fmtV: (v) => signed(v, 1) }
  );

  const math = [
    r.k < 1
      ? `Going round once: if each user went round the loop once and stopped, each user from other channels would bring ${fmt(r.once, 2)} users in all, counting themselves. That is 1 / (1 - K).`
      : `K is 1 or more, so one trip round the loop already replaces every user: the closed form 1 / (1 - K) has no limit.`,
    `Staying active: new users go round about ${fmt(r.trips, 2)} times while active (a ${fmt(r.cycle)}-day cycle, ${pct(r.retention, 0)} still active each week), so each brings ${fmt(r.k, 2)} × ${fmt(r.trips, 2)} = ${fmt(r.life, 2)} sign-ups over their active life${
      r.explosive ? ". That is 1 or more, so in this model sign-ups grow without limit." : `. Weekly sign-ups settle at 1 / (1 - ${fmt(r.life, 2)}) = ${fmt(r.settle, 2)} times your other channels.`
    }`,
    r.doubling
      ? `Doubling: weekly sign-ups reach twice your other channels in week ${fmt(r.doubling)}${r.doubling > H ? ", after the weeks modelled" : ""}.`
      : "Doubling: weekly sign-ups never reach twice your other channels. That takes each new user bringing at least 0.5 more over their active life.",
    r.cost > 0 ? `Cost: at ${money(r.cost, r.cost % 1 ? 2 : 0)} a loop sign-up, the loop's ${count(r.sim.loopTotal)} sign-ups cost ${money(r.loopCost)} over ${fmt(H)} weeks.` : "",
  ].filter(Boolean);

  let read;
  if (r.explosive) {
    read = verdict(
      `Each new user brings ${fmt(r.life, 2)} more over their active life, so in this model sign-ups grow without limit: ${count(last.fresh)} in week ${fmt(H)} alone. No real loop keeps that up, because it runs out of people to reach. Check the inputs first, starting with any step you measured on a small or keen group.`,
      "bad",
      "The read"
    );
  } else if (r.amp < 1.1) {
    read = verdict(
      `The loop adds ${pct(r.amp - 1, 1)} to sign-ups over ${fmt(H)} weeks, about ${count(r.sim.loopTotal / H)} a week. That is a channel, not an engine, so judge it on cost${
        r.cost > 0 ? `: ${money(r.cost, r.cost % 1 ? 2 : 0)} for each sign-up it brings, against what a customer from your other channels costs` : ""
      }. The input that matters most is ${top.phrase}. To make the loop matter, it needs a bigger K or a shorter cycle, not a small tweak.`,
      "warn",
      "The read"
    );
  } else {
    read = verdict(
      `The loop turns ${count(r.seed)} sign-ups a week from other channels into ${count(last.fresh)} by week ${fmt(H)}: ${fmt(r.amp, 2)} times as many over the ${fmt(H)} weeks. The input that matters most is ${top.phrase}: ${top.gain}. Before you build, measure each step on today's users: how many share, how many people each share reaches, and how many of those sign up. Then prototype the weakest step first.`,
      "c",
      "The read"
    );
  }

  const watch = [
    r.k >= 1 && !r.explosive ? `K is ${fmt(r.k, 2)} per cycle, which is rare. It only stays finite here because users leave before they go round again. Check how K was measured.` : "",
    "K is a ratio of averages. A few heavy sharers can carry it, so look at the share of users who share at all: if most never do, the loop is fragile.",
    "Cycle time matters as much as K. In this model what counts is K divided by the cycle, so halving the days from a share to a sign-up is worth as much as doubling the sign-up rate.",
    "Loops decay as the reachable audience is used up. Each user knows a limited number of people, and the first ones reached are the likeliest to sign up, so expect K to fall as the loop matures.",
    "Measure each step separately (shares, reach, sign-ups), because each one has a different fix.",
    "Retention here falls by the same share every week, so nobody stays for ever. If your retention curve flattens (the retention curve play shows whether it does), active users keep sharing and the loop is worth more than this shows.",
    r.cost > 0 ? "Some referred people would have joined anyway, so the real cost of each extra customer is higher than the reward." : "",
    r.levers.some((l) => l.capped) ? "The +10% retention test was capped at 99%." : "",
  ].filter(Boolean);

  return `
    ${stats}
    <figure class="pfig">${chart}<figcaption>Sign-ups each week from other channels alone (grey) and with the loop (colour)${!r.explosive && r.life > 0 ? `. The thin dashed line is where weekly sign-ups settle if nothing changes: ${count(r.seed * r.settle)} a week` : ""}.</figcaption></figure>
    <div class="psub gl-levers">
      <h4>What 10% more of each input does to sign-ups over ${fmt(H)} weeks</h4>
      ${bars}
      <p class="gl-cap">Other channels (grey) is the yardstick: a loop lever beats getting 10% more people from elsewhere only if its bar is longer. Shares, reach and sign-up rate multiply into K, so they always tie.</p>
    </div>
    <div class="psub gl-math"><h4>How the numbers fit</h4><ul>${math.map((x) => `<li>${x}</li>`).join("")}</ul></div>
    ${read}
    ${notes(watch)}`;
}

export function summary(r) {
  const top = topWords(r);
  const lines = [
    `Loop model: ${fmt(r.seed)} new users a week from other channels; ${fmt(r.shares, 2)} shares per active user per cycle, ${fmt(r.reach, 2)} people reached per share, ${pct(r.conv, 2)} of them sign up; ${fmt(r.cycle)}-day cycle; ${pct(r.retention, 0)} of new users still active a week later; ${fmt(r.horizon)} weeks.`,
    `K per cycle: ${fmt(r.k, 3)}. Trips round the loop per active life: ${fmt(r.trips, 2)}. Sign-ups each new user brings over their active life: ${fmt(r.life, 3)}.`,
    r.k < 1 ? `Closed form, one trip each: 1 / (1 - K) = ${fmt(r.once, 2)} users per seed user.` : "Closed form: K is 1 or more, no limit.",
    `Sign-ups over ${fmt(r.horizon)} weeks: ${count(r.sim.total)} with the loop, ${count(r.sim.seedTotal)} from other channels alone. Amplification ${fmt(r.amp, 2)}x. Week ${fmt(r.horizon)}: ${count(r.sim.last.fresh)} sign-ups.`,
    r.explosive ? "Each user brings 1 or more over their life: the model grows without limit. Check the inputs." : `Weekly sign-ups settle at ${fmt(r.settle, 2)}x other channels (${count(r.seed * r.settle)} a week). ${r.doubling ? `They double by week ${r.doubling}.` : "They never double."}`,
    r.cost > 0 ? `Loop cost at ${money(r.cost, r.cost % 1 ? 2 : 0)} a sign-up: ${money(r.loopCost)} over ${fmt(r.horizon)} weeks.` : "",
    `Each input raised 10% (change in sign-ups): ${r.levers.map((l) => `${l.label.replace(/ \+10%$/, "")} ${signed(l.change * 100, 1)}`).join("; ")}.`,
    `The input that matters most: ${top.phrase}.`,
    "Made with the growth loop play, AI Workflow Handbook.",
  ].filter(Boolean);
  return lines.join("\n");
}

/* --------------------------------------------------------------- page */

function controls(v) {
  const c = { ...DEFAULTS, ...v };
  return `
    <div class="pf-grid">
      ${field("seed", "New users a week from other channels", c.seed, { step: "100", min: 1 })}
      ${field("shares", "Shares per active user per cycle", c.shares, { step: "0.1", min: 0 })}
      ${field("reach", "People reached per share", c.reach, { step: "0.5", min: 0 })}
      ${field("conv", "Of those reached, share who sign up", round(c.conv * 100, 2), { suffix: "%", step: "0.1", min: 0, max: 100 })}
      ${field("cycle", "Cycle time", c.cycle, { suffix: "days", step: "1", min: 1, hint: "Days for one trip round the loop" })}
      ${field("retention", "New users still active a week later", round(c.retention * 100, 1), { suffix: "%", step: "1", min: 0, max: 99 })}
      ${field("horizon", "Weeks to model", c.horizon, { step: "1", min: 1, max: 156 })}
      ${field("cost", "Cost per loop sign-up ($)", c.cost || "", { step: "1", min: 0, hint: "Optional: a reward or credit" })}
    </div>`;
}

function readControls(form) {
  const v = formValues(form);
  return {
    seed: v.seed,
    shares: v.shares,
    reach: v.reach,
    conv: v.conv / 100,
    cycle: v.cycle,
    retention: v.retention / 100,
    horizon: v.horizon,
    cost: Number.isFinite(v.cost) ? v.cost : 0,
  };
}

export function parse(_text, opts = {}) {
  const m = { ...DEFAULTS, ...opts };
  if (!(m.seed > 0)) throw new Error("New users a week from other channels has to be above zero: a loop needs people to start it.");
  if (!(m.shares >= 0)) throw new Error("Shares per active user has to be zero or more.");
  if (!(m.reach >= 0)) throw new Error("People reached per share has to be zero or more.");
  if (!(m.conv >= 0 && m.conv <= 1)) throw new Error("The share of people reached who sign up has to be between 0% and 100%.");
  if (!(m.cycle >= 1)) throw new Error("The cycle time has to be at least one day.");
  if (!(m.retention >= 0 && m.retention < 1)) throw new Error("New users still active a week later has to be at least 0% and under 100%. At 100% nobody ever leaves, and the model has no limit.");
  if (!(m.horizon >= 1 && m.horizon <= 156)) throw new Error("Weeks to model has to be between 1 and 156 (three years).");
  return { ...m, horizon: Math.round(m.horizon), cost: m.cost > 0 ? m.cost : 0 };
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || "", { ...DEFAULTS, ...(d.controls || {}) }));
}

export function mount(root) {
  return mountWorkbench(root, {
    data: pageData(root),
    box: false,
    controls,
    readControls,
    ownControls: DEFAULTS,
    ownBrief: "Put in your own guesses, then replace each with a measurement from today's users: how many share, how many people each share reaches, and how many of those sign up.",
    parse,
    compute,
    render,
    summary,
  });
}

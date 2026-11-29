// Pins the risk tier check to the scheme in research/ai-risk-sources.md,
// section 6: its five sanity checks, each rule on its own, the controls table
// (cumulative by tier, with its conditions), the flags and the memo.
import { readFileSync } from "node:fs";
import { run, render, summary, LEVELS } from "./ai-risk-tier.js";

const eq = (a, b, what) => {
  if (a !== b) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};
const yes = (cond, what) => {
  if (!cond) throw new Error(what);
};
const tierName = (r) => LEVELS[r.tier];
const dims = (r) => r.dims.map((d) => LEVELS[d.rating]).join(", ");
const nums = (r) => r.controls.filter((c) => !c.eu).map((c) => c.n);

const IDS = { I: ["I1", "I2", "I3", "I4"], C: ["C1", "C2", "C3", "C4"], R: ["R1", "R2", "R3", "R4"] };
/** Every answer in a dimension set to one code: at(i, c, r, extra). */
const at = (i, c, r, extra = {}) => ({
  ...Object.fromEntries(IDS.I.map((id) => [id, i])),
  ...Object.fromEntries(IDS.C.map((id) => [id, c])),
  ...Object.fromEntries(IDS.R.map((id) => [id, r])),
  useCase: "A test use case",
  ...extra,
});
const rate = (controls) => run({ controls });

export default [
  {
    name: "sanity 1: an internal GenAI summariser (Low, High, Low) is Low, like MAS para 2.4(b)",
    run: () => {
      const r = rate({ ...at("L", "L", "L"), C1: "H", C2: "M", C3: "H", C4: "M", vendor: true });
      eq(dims(r), "Low, High, Low", "dimensions");
      eq(tierName(r), "Low", "tier");
      yes(r.para24, "the para 2.4 note should apply");
    },
  },
  {
    name: "sanity 2: in-house ML spending insights for customers (Medium, Medium, High) is Medium",
    run: () => {
      const r = rate({ ...at("M", "M", "M"), C2: "L", C4: "L", R1: "H", R2: "L", R4: "L", customer: true });
      eq(dims(r), "Medium, Medium, High", "dimensions");
      eq(tierName(r), "Medium", "tier");
    },
  },
  {
    name: "sanity 3: an unreviewed public GenAI chatbot is High, and still High as a small pilot",
    run: () => {
      const pub = { I1: "M", I2: "M", I3: "M", I4: "H", C1: "H", C2: "M", C3: "H", C4: "H", R1: "H", R2: "H", R3: "H", R4: "H", chatbot: true, vendor: true, useCase: "Public chatbot" };
      eq(tierName(rate(pub)), "High", "public chatbot");
      const pilot = rate({ ...pub, I4: "M" });
      eq(dims(pilot), "Medium, High, High", "pilot dimensions");
      eq(tierName(pilot), "High", "pilot tier, raised by complexity and reliance");
      yes(pilot.trace[1].changed, "the raise should be what lifts the pilot");
    },
  },
  {
    name: "sanity 4: credit scoring with underwriter review is High, with the floor met",
    run: () => {
      const r = rate({ ...at("H", "L", "L"), R1: "M", R3: "M", floor: true });
      eq(dims(r), "High, Low, Medium", "dimensions");
      eq(tierName(r), "High", "tier");
      yes(r.trace[2].met, "the floor should be met");
    },
  },
  {
    name: "sanity 5: a low-impact internal agent with write access is Medium, raised by complexity and reliance",
    run: () => {
      const r = rate({ ...at("L", "H", "M"), C2: "M", R2: "H", agent: true, vendor: true });
      eq(dims(r), "Low, High, High", "dimensions");
      eq(tierName(r), "Medium", "tier");
      eq(r.trace[1].from, 0, "raised from Low");
    },
  },
  {
    name: "the floor lifts Low and Medium to High, and Annex III 5(b) sets it without the box",
    run: () => {
      const medium = { ...at("L", "L", "L"), I1: "M" };
      eq(tierName(rate(medium)), "Medium", "without the floor");
      const floored = rate({ ...medium, floor: true });
      eq(tierName(floored), "High", "with the floor");
      yes(floored.trace[2].changed, "the floor should be the rule that changed the tier");
      eq(tierName(rate({ ...at("L", "L", "L"), floor: true })), "High", "Low impact with the floor");
      eq(tierName(rate({ ...at("L", "L", "L"), annex: "5b" })), "High", "5(b) picked, box unticked");
    },
  },
  {
    name: "complexity alone never raises the tier",
    run: () => {
      for (const i of ["L", "M", "H"]) {
        for (const r of ["L", "M"]) {
          const res = rate(at(i, "H", r));
          eq(res.tier, ["L", "M", "H"].indexOf(i), `impact ${i}, complexity High, reliance ${r}`);
          yes(!res.trace[1].met, `the raise should not be met at impact ${i}, reliance ${r}`);
        }
      }
    },
  },
  {
    name: "the raise is one level and stops at High",
    run: () => {
      eq(tierName(rate(at("L", "H", "H"))), "Medium", "Low raised");
      eq(tierName(rate(at("M", "H", "H"))), "High", "Medium raised");
      const capped = rate(at("H", "H", "H"));
      eq(tierName(capped), "High", "High stays High");
      yes(capped.trace[1].met && !capped.trace[1].changed, "met but capped");
    },
  },
  {
    name: "each dimension takes its highest answer, so one severe answer is never averaged away",
    run: () => {
      const r = rate({ ...at("L", "L", "L"), I3: "H" });
      eq(LEVELS[r.impact.rating], "High", "impact");
      eq(r.impact.by.join(","), "I3", "set by");
      eq(tierName(r), "High", "tier");
    },
  },
  {
    name: "Don't know scores High, lands in open items, and says how far the tier could fall",
    run: () => {
      const r = rate({ ...at("L", "L", "L"), I3: "DK" });
      eq(LEVELS[r.impact.rating], "High", "impact with a Don't know");
      eq(tierName(r), "High", "tier");
      yes(r.open.some((o) => o.kind === "dk" && o.id === "I3"), "I3 should be an open item");
      eq(r.dkCount, 1, "Don't know count");
      eq(LEVELS[r.bestTier], "Low", "tier if I3 turns out Low");
      const blank = rate({});
      eq(blank.dkCount, 12, "a blank form is twelve Don't knows");
      yes(blank.open.some((o) => o.kind === "use"), "a blank use case is an open item");
    },
  },
  {
    name: "controls build up by tier, and High replaces the outside review (9) with independent validation (13)",
    run: () => {
      const [low, med, high] = ["L", "M", "H"].map((i) => nums(rate(at(i, "L", "L"))));
      eq(low.join(","), "1,2,3,4,5,6,7", "Low");
      eq(med.join(","), "1,2,3,4,5,6,7,8,9,10,14", "Medium");
      eq(high.join(","), "1,2,3,4,5,6,7,8,10,13,14,15", "High");
      for (const n of low) yes(med.includes(n) && high.includes(n), `Low control ${n} should apply at Medium and High`);
      for (const n of med) yes(high.includes(n) || (n === 9 && high.includes(13)), `Medium control ${n} should apply at High`);
    },
  },
  {
    name: "controls follow their conditions: vendor, customer-facing, agent and GenAI",
    run: () => {
      eq(nums(rate({ ...at("L", "L", "L"), vendor: true })).includes(11), false, "vendor at Low has no due diligence row");
      eq(nums(rate({ ...at("M", "L", "L"), vendor: true })).includes(11), true, "vendor at Medium");
      eq(nums(rate(at("M", "L", "L"))).includes(11), false, "no vendor at Medium");
      eq(nums(rate({ ...at("M", "L", "L"), customer: true })).includes(12), true, "customer-facing at Medium");
      eq(nums(rate(at("M", "L", "L"))).includes(12), false, "internal at Medium");
      eq(nums(rate({ ...at("L", "L", "L"), customer: true })).includes(12), false, "customer-facing at Low");
      const agent = rate({ ...at("M", "H", "M"), agent: true, R2: "M" });
      yes(/tools it can reach/.test(agent.controls[0].name), "an agent's inventory entry names its tools");
      yes(!/tools it can reach/.test(rate(at("M", "H", "M")).controls[0].name), "no agent fields without an agent");
      const gen = rate(at("M", "H", "L"));
      yes(/prompt injection/.test(gen.controls.find((c) => c.n === 8).name), "GenAI adds the GenAI test list");
      yes(/prompt and response logs/.test(gen.controls.find((c) => c.n === 6).name), "GenAI adds prompt logs");
      yes(!/prompt injection/.test(rate(at("M", "M", "L")).controls.find((c) => c.n === 8).name), "no GenAI list for other ML");
    },
  },
  {
    name: "Low with R1 Low says it resembles MAS para 2.4 and that basic governance is a firm-wide call",
    run: () => {
      const r = rate(at("L", "H", "L"));
      yes(r.para24, "Low with R1 Low");
      const html = render(r);
      yes(/para 2\.4/.test(html) && /firm-wide decision/.test(html), "the page should say both");
      yes(/para 2\.4/.test(summary(r)), "the memo should say it too");
      yes(!rate({ ...at("L", "H", "L"), R1: "M" }).para24, "not with R1 Medium");
      yes(!rate({ ...at("M", "L", "L"), R1: "L" }).para24, "not at Medium");
    },
  },
  {
    name: "a possible Article 5 practice flags a stop, beside the tier and without changing it",
    run: () => {
      const base = at("L", "L", "L");
      const r = rate({ ...base, art5: true });
      eq(r.flags[0].id, "art5", "first flag");
      yes(/stop/i.test(r.flags[0].title) && /legal review/.test(r.flags[0].title), "the flag should say stop and get legal review");
      eq(r.tier, rate(base).tier, "the tier is unchanged");
      yes(/<span>Stop<\/span>/.test(render(r)), "the verdict should be a stop");
    },
  },
  {
    name: "EU flags: Annex III needs an EU connection, adds four duties, and Article 50 needs a chatbot or synthetic content",
    run: () => {
      const eu5b = rate({ ...at("H", "L", "M"), floor: true, eu: true, annex: "5b" });
      yes(eu5b.flags.some((f) => f.id === "annex"), "EU and 5(b) should flag");
      eq(eu5b.controls.filter((c) => c.eu).length, 4, "EU duties");
      const no = rate({ ...at("H", "L", "M"), floor: true, annex: "5b" });
      yes(!no.flags.length, "no EU connection, no flag");
      yes(no.open.some((o) => o.id === "eu"), "the mismatch is an open item");
      yes(rate({ ...at("M", "H", "L"), eu: true, chatbot: true }).flags.some((f) => f.id === "art50"), "EU chatbot");
      yes(!rate({ ...at("M", "H", "L"), chatbot: true }).flags.length, "chatbot without EU");
    },
  },
  {
    name: "the three Brindle cases come out Low, Medium and High",
    run: () => {
      const meta = JSON.parse(readFileSync(new URL("../../../content/plays/ai-risk-tier/meta.json", import.meta.url), "utf8"));
      const got = Object.fromEntries(Object.entries(meta.cases).map(([id, c]) => [id, rate(c.controls)]));
      eq(tierName(got["brindle-policy-search"]), "Low", "policy search");
      yes(got["brindle-policy-search"].para24, "policy search looks like para 2.4");
      eq(tierName(got["brindle-spend-insights"]), "Medium", "spending insights");
      const credit = got["brindle-credit-agent"];
      eq(tierName(credit), "High", "credit limit agent");
      yes(credit.trace[1].met && credit.trace[2].met, "credit: both the raise and the floor are met");
      yes(!credit.flags.length, "credit: the EU flag is off");
    },
  },
  {
    name: "the memo has the title, use case, date, footer and sign-off",
    run: () => {
      const r = rate({ ...at("M", "L", "L"), useCase: "Drafts replies for staff to check" });
      const m = summary(r, { today: new Date(2026, 10, 29) });
      yes(m.startsWith("# AI use-case risk memo"), "title");
      yes(m.includes("**Use case:** Drafts replies for staff to check"), "use case");
      yes(m.includes("Indicative self-assessment against public frameworks as at 29 November 2026. Not legal or regulatory advice. Your firm's designated control function sets the risk materiality rating (MAS Guidelines, para 4.13)."), "footer");
      yes(m.trimEnd().endsWith("Made with the Risk tier check play, AI Workflow Handbook."), "sign-off");
    },
  },
  {
    name: "an answer the tool cannot read is a plain error",
    run: () => {
      try {
        rate({ I1: "maybe" });
      } catch (e) {
        yes(/I1/.test(e.message) && /Low, Medium, High or Don't know/.test(e.message), `the error was "${e.message}"`);
        return;
      }
      throw new Error("no error");
    },
  },
];

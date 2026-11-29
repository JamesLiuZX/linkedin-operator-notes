// hub/src/js/plays/ai-risk-tier.js
//
// Play: tier an AI use case the way a risk team will. Twelve questions on the
// three dimensions the Monetary Authority of Singapore names as the minimum for
// rating an AI use case (impact, complexity and reliance, Guidelines para 4.12),
// plus a few facts that add a floor, flags or controls. Out come a proposed
// tier, the rules that set it, the controls a reviewer will expect and a memo.
//
// MAS prescribes no formula (Response to Feedback 7.19), so the scheme is a
// stated synthesis, written out in research/ai-risk-sources.md, section 6:
//   1. each dimension takes its highest answer, and "Don't know" scores High;
//   2. the tier starts at Impact;
//   3. it rises one level when Complexity and Reliance are both High, capped
//      at High (complexity is never decisive on its own, Response 7.9);
//   4. it is never below High when the AI makes or materially informs
//      decisions on individuals' credit, insurance underwriting or pricing,
//      financial advice or fund management. The first box is the only input
//      to this floor: an Annex III pick without it is an open item, not a floor.
// EU AI Act flags sit beside the tier and never change it. The Annex III flag
// and the Article 50 flag need an EU connection; the Article 5 flag does not.
// The firm's control function approves the rating (para 4.13); this tool only
// proposes one.

import { mountWorkbench, pageData, statRow, verdict, notes, table, esc } from "./_lib.js";

export const LEVELS = ["Low", "Medium", "High"];
const TONE = ["ok", "warn", "bad"];
const SCORE = { L: 0, M: 1, H: 2, DK: 2 };
const CODES = ["L", "M", "H", "DK"];
const DK_LABEL = "Don't know";

/** The three dimensions of MAS para 4.12, each with its four questions and their Low, Medium and High answers. */
export const DIMENSIONS = [
  {
    id: "impact",
    name: "Impact",
    line: 'MAS: "The potential consequences of a failure, malfunction, or poor performance of the AI" for the firm and its customers, including how sensitive the data is.',
    questions: [
      {
        id: "I1",
        q: "What does the AI support?",
        L: "internal productivity (drafting, summarising, search)",
        M: "operations or service where errors mean rework or limited loss",
        H: "decisions on individuals' credit, insurance, claims or advice; financial crime, trading, risk or regulatory reporting",
        hint: "Advice here means financial advice to a customer. A service chatbot that answers product questions supports service, so it is Medium.",
      },
      { id: "I2", q: "What is the worst plausible failure?", L: "negligible", M: "a contained loss or a complaint", H: "a material loss (above your firm's threshold), a regulatory breach or unfair customer outcomes" },
      {
        id: "I3",
        q: "What data does it use?",
        L: "none beyond incidental",
        M: "personal or confidential data, not used to decide about people",
        H: "sensitive personal data used to decide about individuals",
        hint: "If personal data feeds a decision about a person and you are not sure your firm counts it as sensitive, pick Don't know and ask.",
      },
      { id: "I4", q: "How far would one systematic error reach?", L: "internal only, or outputs checked before release", M: "one team, segment or pilot", H: "many customers, public-facing or high volume" },
    ],
  },
  {
    id: "complexity",
    name: "Complexity",
    line: 'MAS: "the nature of the AI technology used, the novelty of its application, the data it uses, or the explainability of its outputs", plus how much you can see into third-party AI.',
    questions: [
      { id: "C1", q: "What technology is it?", L: "regression or a scorecard", M: "other machine learning", H: "GenAI or agents" },
      { id: "C2", q: "How much can you see of its design and data?", L: "in-house, with a full view of design and data", M: "a vendor with good documentation, certification or test access", H: "a vendor or open source with limited visibility" },
      {
        id: "C3",
        q: "Can one output be explained?",
        L: "directly",
        M: "through post-hoc methods",
        H: "not reliably",
        hint: "Post-hoc methods explain an output after the fact, for example by showing which inputs moved it most.",
      },
      { id: "C4", q: "How new is it, and how is it set up?", L: "established in the firm, structured data", M: "new to the team, several sources or upstream models", H: "first in the firm, unstructured data, or chained models or agents" },
    ],
  },
  {
    id: "reliance",
    name: "Reliance",
    line: 'MAS: "The level of reliance on AI (including third-party AI) for the associated decision or output", including its autonomy and how closely people oversee it.',
    questions: [
      {
        id: "R1",
        q: "How are its outputs used?",
        L: "drafts reviewed before use",
        M: "one input to a human decision, or sampled afterwards",
        H: "the output is the decision, or is acted on without per-case review",
        hint: "Outputs shown to customers with no review before they see them count as High.",
      },
      { id: "R2", q: "Can it act on its own?", L: "no", M: "low-impact actions within hard limits, or read-only tools", H: "transacts, messages customers, changes records or calls external tools without per-action approval" },
      { id: "R3", q: "Can errors be reversed before harm?", L: "yes", M: "only afterwards, with limited harm", H: "no, harm is immediate or hard to reverse" },
      { id: "R4", q: "Does a third-party AI output drive the outcome?", L: "no, or a person reviews it", M: "it is a key input, but the firm decides", H: "it is the decision" },
    ],
  },
];

export const QUESTIONS = DIMENSIONS.flatMap((d) => d.questions.map((q) => ({ ...q, dim: d.id })));

/** Facts that are not one of the twelve answers. The first sets the floor; the rest add flags and controls. `short` is the memo's wording. */
export const FACTS = [
  { id: "floor", label: "It makes or materially informs decisions on individuals' credit, insurance underwriting or pricing, financial advice or fund management", short: "decisions on individuals' credit, insurance, advice or fund management (the floor)" },
  { id: "customer", label: "Customers see its output or are affected by it", short: "customers see or are affected by its output" },
  { id: "chatbot", label: "It is a customer-facing chatbot", short: "a customer-facing chatbot" },
  { id: "synthetic", label: "It generates synthetic content that people see", short: "synthetic content that people see" },
  { id: "agent", label: "It is an agent that can act through tools", short: "an agent that acts through tools" },
  { id: "vendor", label: "It runs on a third-party or vendor model", short: "a third-party or vendor model" },
  { id: "eu", label: "It has EU users or an EU market", short: "EU users or an EU market" },
  { id: "art5", label: "It might be a practice the EU AI Act prohibits (Article 5)", short: "a possible Article 5 practice" },
];

export const ANNEX = [
  ["none", "Neither"],
  ["5b", "5(b): creditworthiness or credit score of natural persons (not fraud detection)"],
  ["5c", "5(c): risk assessment and pricing for natural persons in life and health insurance"],
];
const ANNEX_TAG = { "5b": "5(b)", "5c": "5(c)" };

const DEFAULTS = {
  useCase: "",
  ...Object.fromEntries(QUESTIONS.map((q) => [q.id, "DK"])),
  ...Object.fromEntries(FACTS.map((f) => [f.id, false])),
  annex: "none",
};

/** What a reader sees for an answer: "Low: internal productivity (...)", or "Don't know". */
export const answerLabel = (q, code) => (code === "DK" ? DK_LABEL : `${LEVELS[SCORE[code]]}: ${q[code]}`);

const andList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const truthy = (v) => v === true || v === "true" || v === "on" || v === 1;

/* ------------------------------------------------------------ parse */

/** The form's values (or a case's controls) to a clean model. Throws a plain sentence on an answer it cannot read. */
export function parse(_text, opts) {
  const o = { ...DEFAULTS, ...(opts || {}) };
  const answers = {};
  for (const q of QUESTIONS) {
    const v = String(o[q.id] ?? "DK").trim().toUpperCase();
    if (!CODES.includes(v)) throw new Error(`${q.id} (${q.q}) has an answer the tool cannot read. Pick Low, Medium, High or Don't know.`);
    answers[q.id] = v;
  }
  const annex = String(o.annex || "none").trim().toLowerCase();
  if (!ANNEX.some(([k]) => k === annex)) throw new Error("The Annex III use has to be 5(b), 5(c) or neither.");
  const facts = Object.fromEntries(FACTS.map((f) => [f.id, truthy(o[f.id])]));
  const useCase = String(o.useCase ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  return { useCase, answers, facts, annex };
}

/* ---------------------------------------------------------- compute */

/** The tier from three ratings (0 Low, 1 Medium, 2 High) and the floor. */
export function tierOf(impact, complexity, reliance, floor) {
  let t = impact;
  if (complexity === 2 && reliance === 2) t = Math.min(2, t + 1);
  if (floor) t = Math.max(t, 2);
  return t;
}

function rate(dim, answers) {
  const qs = dim.questions.map((q) => ({ ...q, code: answers[q.id], score: SCORE[answers[q.id]], label: answerLabel(q, answers[q.id]) }));
  const rating = Math.max(...qs.map((q) => q.score));
  const top = qs.filter((q) => q.score === rating);
  return { id: dim.id, name: dim.name, rating, by: top.map((q) => q.id), dk: qs.filter((q) => q.code === "DK").map((q) => q.id), qs };
}

/** "set by I2 and I4", with any Don't know marked. */
function setBy(d) {
  if (d.by.length === 4 && d.dk.length === 4) return "set by all four, each a Don't know";
  if (d.by.length === 4 && d.dk.length === 0) return "set by all four answers";
  return `set by ${andList(d.by.map((id) => (d.dk.includes(id) ? `${id} (Don't know)` : id)))}`;
}

const FLOOR_TOPICS = "credit, insurance underwriting or pricing, financial advice or fund management";
const PARA_24 =
  "The use resembles the examples in MAS para 2.4, such as summarising or an internal-policy chatbot whose outputs people check. Whether basic governance applies instead is a firm-wide decision (para 2.3), so ask your control function rather than assume it.";

/**
 * model: { useCase, answers: { I1: "L"|"M"|"H"|"DK", ... }, facts: { floor, customer, chatbot, synthetic, agent, vendor, eu, art5 }, annex: "none"|"5b"|"5c" }
 * Pure: the same answers always give the same tier, trace, controls and flags.
 */
export function compute(m) {
  const { answers, facts: f, annex } = m;
  const [impact, complexity, reliance] = DIMENSIONS.map((d) => rate(d, answers));
  const annexTag = ANNEX_TAG[annex] || "";
  // The floor has one input, the first box. An Annex III pick points at it (an open item) but never sets it.
  const floorHit = f.floor;
  const trace = [];

  // 1. Start at impact.
  let tier = impact.rating;
  trace.push({
    rule: "Start at impact",
    met: true,
    changed: true,
    to: tier,
    chip: `Starts ${LEVELS[tier]}`,
    text: `Impact is ${LEVELS[tier]}, ${setBy(impact)}, so the tier starts at ${LEVELS[tier]}.`,
  });

  // 2. Raise one level when complexity and reliance are both High.
  const bothHigh = complexity.rating === 2 && reliance.rating === 2;
  if (bothHigh) {
    const from = tier;
    tier = Math.min(2, tier + 1);
    trace.push({
      rule: "Raise when complexity and reliance are both High",
      met: true,
      changed: tier !== from,
      from,
      to: tier,
      chip: tier !== from ? `Raises to ${LEVELS[tier]}` : "Met, already High",
      text:
        tier !== from
          ? `Complexity and Reliance are both High, so the tier rises one level, from ${LEVELS[from]} to ${LEVELS[tier]}.`
          : "Complexity and Reliance are both High. On their own they would lift a Medium impact to High; here the tier is already High, the top.",
    });
  } else {
    const c = LEVELS[complexity.rating];
    const r = LEVELS[reliance.rating];
    trace.push({
      rule: "Raise when complexity and reliance are both High",
      met: false,
      changed: false,
      to: tier,
      chip: "Not met",
      text:
        complexity.rating === 2
          ? `Complexity is High but Reliance is ${r}, so the tier does not rise. Complexity never moves it on its own.`
          : reliance.rating === 2
            ? `Reliance is High but Complexity is ${c}, so the tier does not rise. It rises only when both are High.`
            : `Complexity is ${c} and Reliance is ${r}, so the tier does not rise. It rises only when both are High.`,
    });
  }

  // 3. Floor at High for decisions about individuals in credit, insurance, advice and fund management.
  const floorWhy = `The AI makes or materially informs decisions on individuals' ${FLOOR_TOPICS}`;
  if (floorHit) {
    const from = tier;
    tier = Math.max(tier, 2);
    trace.push({
      rule: "Floor at High for credit, insurance, advice and fund management",
      met: true,
      changed: tier !== from,
      from,
      to: tier,
      chip: tier !== from ? "Raises to High" : "Met, holds High",
      text:
        tier !== from
          ? `${floorWhy}, so the tier cannot be below High: ${LEVELS[from]} becomes High.`
          : `${floorWhy}, so the tier cannot be below High. It is already High, and this rule alone would hold it there.`,
    });
  } else {
    trace.push({
      rule: "Floor at High for credit, insurance, advice and fund management",
      met: false,
      changed: false,
      to: tier,
      chip: "Not met",
      text: `The box for decisions on individuals' ${FLOOR_TOPICS} is not ticked, so no floor.`,
    });
  }

  // The rule that set the tier: the last one that changed it.
  const decisive = [...trace].reverse().find((s) => s.changed);
  const setByRule = decisive === trace[0] ? "Set by impact" : decisive === trace[1] ? "Raised by complexity and reliance" : "Set by the floor";
  const setText = floorHit && decisive !== trace[2] ? `${setByRule}, held by the floor` : setByRule;

  // Conditions that add controls. A Don't know counts as the High answer here too.
  const hi = (id) => answers[id] === "H" || answers[id] === "DK";
  const genai = f.agent || hi("C1");
  const genaiDk = genai && !f.agent && answers.C1 === "DK";
  const thirdPartyWhy = f.vendor
    ? "a vendor model"
    : ["M", "H"].includes(answers.C2)
      ? "C2 says a vendor or open-source model"
      : answers.C2 === "DK"
        ? "C2 is Don't know, so treated as third-party"
        : ["M", "H"].includes(answers.R4)
          ? "R4 says a third-party AI output drives the outcome"
          : answers.R4 === "DK"
            ? "R4 is Don't know, so treated as third-party"
            : "";
  const thirdParty = Boolean(thirdPartyWhy);
  const customerWhy = f.customer ? "customers see the output" : f.chatbot ? "a customer-facing chatbot" : floorHit ? "it decides about individuals" : "";
  const customerFacing = Boolean(customerWhy);
  // Whether the tool can tell that people are affected, for the fairness row.
  const affects = customerFacing || answers.I3 === "H";
  const euChatbot = f.eu && f.chatbot;
  const euHighRisk = f.eu && annex !== "none";

  const list = controlsFor({ tier, genai, genaiDk, agent: f.agent, thirdParty, thirdPartyWhy, customerFacing, customerWhy, affects, euChatbot, euHighRisk, annexTag, floorHit });

  // Flags: beside the tier, never folded into it.
  const flags = [];
  if (f.art5) {
    flags.push({
      id: "art5",
      tone: "bad",
      short: "Article 5: stop",
      title: "Possible Article 5 practice: stop and get legal review",
      text: `Article 5 of the EU AI Act prohibits some practices outright, and the prohibitions have applied since 2 February 2025. Stop design and build work until legal has reviewed the use: no tier or control makes a prohibited practice acceptable.${f.eu ? "" : " Whether the Act reaches this use is itself a question for legal."}`,
      src: "EU AI Act, Article 5",
    });
  }
  if (euHighRisk) {
    flags.push({
      id: "annex",
      tone: "warn",
      short: `EU high-risk ${annexTag}`,
      title: `EU AI Act high-risk use: Annex III ${annexTag}`,
      text: `${
        annex === "5b"
          ? "Evaluating the creditworthiness of natural persons, or establishing their credit score, is high-risk under Annex III 5(b), except for systems used to detect financial fraud."
          : "Risk assessment and pricing for natural persons in life and health insurance is high-risk under Annex III 5(c)."
      } The Article 6(3) exemption never applies to a system that profiles natural persons. Annex III obligations apply from 2 December 2027, after the Digital Omnibus on AI (Regulation (EU) 2026/1744) changed the timeline. Four deployer duties are added to the controls. The system's provider has further obligations of its own, and a firm that builds the system itself may be its provider: ask legal which role you hold, and confirm the current text.`,
      src: "EU AI Act, Annex III and Articles 6(3), 26, 27 and 86",
    });
  }
  if (f.eu && (f.chatbot || f.synthetic)) {
    const parts = [];
    if (f.chatbot) parts.push("A chatbot must tell people they are dealing with an AI unless that is obvious, at the latest at the first interaction (50(1), 50(5)).");
    if (f.synthetic) parts.push("Synthetic content needs machine-readable marking (50(2)), and deep fakes, and AI text on matters of public interest, must be disclosed (50(4)).");
    flags.push({
      id: "art50",
      tone: "c",
      short: "Article 50",
      title: "EU AI Act transparency: Article 50",
      text: `Article 50 has applied since 2 August 2026. ${parts.join(" ")}`,
      src: "EU AI Act, Article 50",
    });
  }

  // Open items: every Don't know, a missing use case, and answers that disagree with the ticks.
  const open = [];
  if (!m.useCase) open.push({ kind: "use", text: "Describe the use case in one line: what it does and how its output is used." });
  for (const q of QUESTIONS) if (answers[q.id] === "DK") open.push({ kind: "dk", id: q.id, text: `${q.id} ${q.q} Don't know, so scored High until answered.` });
  if (floorHit && (answers.I1 === "L" || answers.I1 === "M")) {
    open.push({ kind: "check", id: "I1", text: `I1 is ${LEVELS[SCORE[answers.I1]]}, but the use decides or informs decisions on individuals' ${FLOOR_TOPICS}. A reviewer will read I1 as High.` });
  }
  if (!floorHit && annex !== "none") {
    open.push({
      kind: "check",
      id: "floor",
      text:
        annex === "5b"
          ? "You picked Annex III 5(b), evaluating the creditworthiness or credit score of natural persons, but not the first box. If the AI makes or materially informs credit decisions on individuals, tick it: the floor then holds the tier at High."
          : "You picked Annex III 5(c), risk assessment and pricing in life and health insurance, but not the first box. If the AI makes or materially informs insurance underwriting or pricing for individuals, tick it: the floor then holds the tier at High.",
    });
  } else if (!floorHit && answers.I1 === "H") {
    open.push({ kind: "check", id: "I1", text: `I1 is High. If that is because the AI makes or materially informs decisions on individuals' ${FLOOR_TOPICS}, tick the first box: the floor then holds the tier at High and adds customer transparency.` });
  }
  if (f.vendor && answers.C2 === "L") open.push({ kind: "check", id: "C2", text: "You ticked a vendor model, but C2 says in-house with a full view of design and data. Check C2." });
  if (f.agent && (answers.C1 === "L" || answers.C1 === "M")) open.push({ kind: "check", id: "C1", text: "You ticked an agent, but C1 is not GenAI or agents. Check C1." });
  if (f.agent && answers.R2 === "L") open.push({ kind: "check", id: "R2", text: "You ticked an agent that can act through tools, but R2 says it cannot act on its own. Check R2." });
  if (!f.eu && annex !== "none") open.push({ kind: "check", id: "eu", text: `You picked Annex III ${annexTag} without EU users or market, so no EU flag shows. Tick the EU box if the use has either.` });

  // How far the tier could fall if every Don't know turned out Low.
  const known = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v === "DK" ? "L" : v]));
  const [bi, bc, br] = DIMENSIONS.map((d) => rate(d, known).rating);
  const bestTier = tierOf(bi, bc, br, floorHit);

  return {
    useCase: m.useCase,
    answers,
    facts: f,
    annex,
    annexTag,
    impact,
    complexity,
    reliance,
    dims: [impact, complexity, reliance],
    tier,
    trace,
    setText,
    floorHit,
    raised: bothHigh,
    genai,
    thirdParty,
    customerFacing,
    controls: list,
    flags,
    open,
    dkCount: open.filter((o) => o.kind === "dk").length,
    bestTier,
    // Never beside a possible Article 5 practice: a stop comes before any talk of basic governance.
    para24: tier === 0 && answers.R1 === "L" && !f.art5,
  };
}

/**
 * The controls a reviewer will expect, from the table in section 6 of the
 * sources file. They build up by tier: everything at Low applies at Medium and
 * High, and everything at Medium applies at High except control 9, which High
 * replaces with formal independent validation (control 13).
 */
function controlsFor(x) {
  const T = LEVELS[x.tier];
  const out = [];
  const add = (n, name, why, src) => out.push({ n, name, why, src, eu: false });
  add(
    1,
    `Inventory entry with its assigned risk rating${x.agent ? ", plus the agent's identifiers, the tools it can reach and its guardrails" : ""}`,
    x.agent
      ? "Every tier. For an agent, MAS gives its identifiers, the tools it can reach and its guardrails as examples of what the entry may record (para 4.8, fn 25)."
      : "Every tier: MAS expects an accurate inventory of AI use cases, systems or models, as far as practicable (para 4.5). The attributes it suggests include the assigned risk materiality rating and the owners (para 4.7).",
    "MAS 4.5 to 4.8, fn 25; NIST AI RMF GOVERN 1.6"
  );
  add(
    2,
    "Documented inherent and residual risk assessment, approved by the control function, reviewed regularly and re-run when something material changes",
    "Every tier: one consistent method across use cases, with the rating approved by a control function.",
    "MAS 4.10 to 4.13"
  );
  add(3, "Use rules: permitted and prohibited uses, mandatory human review points, approved tools and training", "Every tier: staff need to know where the AI may be used and where a person must check it.", "MAS 2.5, fn 22, 6.1");
  add(4, "Data controls: classification, security, privacy and consent, lineage", "Every tier, copilots included (fn 12).", "MAS 5.4, fn 12");
  add(5, "Security review: hardened environment, least privilege, data loss prevention, plugin and API controls", "Every tier; the depth scales with the tier.", "MAS 5.16, 5.22");
  add(
    6,
    `Monitoring thresholds, an incident process and user feedback${x.genai ? ", with prompt and response logs" : ""}`,
    x.genai
      ? `Every tier.${x.genaiDk ? " C1 is Don't know, so treated as GenAI." : ""} For GenAI and agents, MAS suggests considering logs of prompts and responses, with model versions and reasoning (para 5.23(d)).`
      : "Every tier; how closely you watch scales with the tier.",
    `MAS 5.23${x.genai ? ", 5.23(d)" : ""}; NIST AI RMF MANAGE 4.1, 4.3`
  );
  add(
    7,
    `Change control and versioning${x.thirdParty ? ", with change notices from the vendor" : ""}`,
    x.thirdParty ? `Every tier. Third-party AI (${x.thirdPartyWhy}): the contract should require notice of changes.` : "Every tier: significant changes are assessed and re-approved.",
    "MAS 5.25, 5.11(d)"
  );
  if (x.tier >= 1) {
    add(
      8,
      `Pre-deployment testing against agreed thresholds${x.genai ? ", with GenAI tests: hallucination, harmful or biased content, data leakage, adversarial attacks such as prompt injection, and the guardrails" : ""}`,
      x.genai
        ? `${T} tier, ${x.genaiDk ? "C1 is Don't know, so treated as GenAI" : "GenAI or an agent"}: test the key failure modes and the guardrails (para 5.15) and, for GenAI, the risks MAS lists in fn 46.`
        : `${T} tier: agree the thresholds before you test.`,
      `MAS 5.14, 5.15${x.genai ? ", fn 46; NIST AI 600-1" : ""}`
    );
    if (x.tier === 1) add(9, "Documented review by someone outside the build team, with findings to the approval body", "Medium tier. At High this becomes formal independent validation (control 13).", "MAS 5.18, 5.20, 5.21");
    add(10, "Human oversight design: named reviewers with authority to intervene, escalation or deferral triggers, override logs", `${T} tier: decide who can stop or overrule the AI, when, and how that is logged.`, "MAS 5.9; MAS response 10.49, 10.50; NIST AI RMF MAP 3.5");
    if (x.thirdParty) add(11, "Third-party due diligence: testing on your own data, contract clauses, concentration and supply chain", `${T} tier with third-party AI (${x.thirdPartyWhy}).`, "MAS 5.10, 5.11");
    if (x.customerFacing) {
      add(
        12,
        `Customer transparency: notice of AI use, the basis of decisions and a route to redress${x.euChatbot ? ", plus the EU chatbot disclosure" : ""}`,
        `${T} tier, customer-facing (${x.customerWhy}).`,
        `MAS 5.5, 5.6, fn 34${x.euChatbot ? "; EU AI Act Art 50" : ""}`
      );
    }
  }
  if (x.tier === 2) add(13, "Formal independent validation before deployment, regular independent re-validation and reproducible documentation", "High tier. It replaces the outside review expected at Medium.", "MAS 5.17, 5.19, 5.24");
  if (x.tier >= 1) {
    // MAS scales the rigour of the fairness check, not whether fairness is considered (Response to Feedback 10.19).
    const unaffected = x.affects ? "" : " If no person is affected by the outputs, record that and why instead.";
    add(
      14,
      x.tier === 2
        ? "Structured fairness assessment: a fair-outcome definition, protected attributes and proxies, metrics and monitoring"
        : "Simplified fairness assessment: a fair-outcome definition and qualitative checks that outputs show no obvious bias",
      x.tier === 2
        ? x.floorHit
          ? "High tier, decisions about individuals: MAS says higher-materiality uses may need quantitative fairness metrics and thresholds (Response to Feedback 10.20). Monitor them after launch."
          : `High tier, where fairness is relevant: MAS says higher-materiality uses may need a more structured assessment, such as checking protected attributes or close proxies and setting quantitative metrics (Response to Feedback 10.20).${unaffected}`
        : `Medium tier, where fairness is relevant: MAS gives simplified qualitative checks as the lighter end of the scale (Response to Feedback 10.20).${unaffected}`,
      "MAS 5.7, 5.8, fn 36; MAS response 10.19, 10.20; FEAT"
    );
  }
  if (x.tier === 2) {
    add(
      15,
      "Tested contingency plan with a fallback, and a kill switch or override",
      "High tier: MAS expects a tested contingency plan (para 5.3) and asks firms to consider a kill switch or override (para 5.23(b)).",
      "MAS 5.3, 5.23(b); NIST AI RMF MANAGE 2.4"
    );
  }

  // The EU overlay for Annex III 5(b) and 5(c): the deployer's duties.
  if (x.euHighRisk) {
    const why = `EU users or market, and Annex III ${x.annexTag}. Confirm the current text with legal.`;
    out.push({ n: "EU", name: "Fundamental rights impact assessment", why, src: "EU AI Act Art 27", eu: true });
    out.push({ n: "EU", name: "Notice to the people affected that the system is used", why, src: "EU AI Act Art 26(11)", eu: true });
    out.push({ n: "EU", name: "Explanations of decisions, on request", why, src: "EU AI Act Art 86", eu: true });
    out.push({ n: "EU", name: "Logs kept for at least six months", why, src: "EU AI Act Art 26(6)", eu: true });
  }
  return out;
}

/* ----------------------------------------------------------- render */

function verdictFor(r) {
  if (r.flags.some((f) => f.id === "art5")) {
    return {
      tone: "bad",
      label: "Stop",
      text: "Stop and get legal review before any more design or build work. A possible Article 5 practice comes before any tier, and the tier above only matters once legal has cleared the use.",
    };
  }
  let text;
  if (r.tier === 2) {
    text =
      "Take this memo to your control function before you commit to a launch date. At High, MAS expects formal independent validation before deployment (para 5.19) and a tested contingency plan (para 5.3), asks firms to consider a kill switch or override (para 5.23(b)), and says a more structured fairness assessment may be needed where fairness is relevant (Response to Feedback 10.19, 10.20). It also wants lifecycle controls on high-risk uses as soon as possible, not only by the October 2028 deadline (Response to Feedback 13.5). Book the validation first: it sets the timeline.";
  } else if (r.tier === 1) {
    const extra = [r.thirdParty ? "third-party due diligence" : "", r.customerFacing ? "customer transparency" : ""].filter(Boolean);
    text = `Plan for testing against agreed thresholds, a documented review by someone outside the build team, named human reviewers${extra.length ? `, ${extra.join(", ")}` : ""} and a simplified fairness assessment where fairness is relevant. Send the memo to your control function this week, so the review is booked now, not discovered at launch.`;
  } else {
    text = `The baseline controls apply: an inventory entry, an approved risk assessment, use rules, data and security basics, monitoring and change control. Unless your firm uses basic governance (para 2.3), MAS also expects testing before deployment, documentation, a review by people not involved in building it and, for a vendor model, checks on the vendor, all scaled down for low risk (paras 5.10, 5.14, 5.17, 5.18), and a fairness check where fairness is relevant (Response to Feedback 10.19).${
      r.para24 ? " This use resembles the MAS para 2.4 examples, so ask your control function whether basic governance applies: that is a firm-wide decision, not one to assume." : ""
    }`;
  }
  if (r.dkCount) {
    const n = r.dkCount === 1 ? "One answer is" : `${r.dkCount} answers are`;
    text += ` ${n} Don't know and scored High: ${r.bestTier < r.tier ? `once answered, the tier could come down to ${LEVELS[r.bestTier]}` : "answering will not change the tier, but the reviewer will ask"}.`;
  }
  return { tone: TONE[r.tier], label: `Proposed tier: ${LEVELS[r.tier]}`, text };
}

/** "R2 is below High", or "C1, C3 and C4 are all below High". */
const allBelow = (d) => (d.by.length === 1 ? `${d.by[0]} is below High` : `${andList(d.by)} are all below High`);

function watchFor(r) {
  const out = [];
  const [, raise] = r.trace;
  if (r.complexity.rating === 2 && !r.raised) out.push("Complexity is High but did not move the tier. MAS's response to feedback treats complexity as never decisive on its own (7.9).");
  if (raise.changed && !r.floorHit) {
    const how = [r.reliance.by.includes("R1") ? "per-case review lowers R1" : "", r.reliance.by.includes("R2") ? "approval of each action lowers R2" : ""].filter(Boolean);
    out.push(
      `The raise came from Complexity and Reliance both being High, so bringing either below High removes it. Each dimension takes its highest answer, so Reliance comes down only when ${allBelow(r.reliance)}${how.length ? ` (${how.join("; ")})` : ""}, and Complexity only when ${allBelow(r.complexity)}.`
    );
  }
  if (r.facts.agent) out.push("For agents, MAS suggests tool access as a further dimension to rate (Response to Feedback 7.7). List every tool the agent can call, and what each can change, in its inventory entry.");
  if (r.thirdParty) out.push("Third-party AI includes AI embedded in software you buy (MAS fn 10 and 21). Ask the vendor what changes in each release, and how you will hear about it.");
  out.push("This is the inherent tier, before controls. Controls bring the residual risk within appetite before deployment (MAS 4.10 to 4.13); they do not lower the tier that decides which controls apply (Response to Feedback 7.21).");
  out.push("Re-run the check when the model, the vendor, the data, the reach or the way outputs are used changes. Copy the result for the memo in Markdown.");
  return out;
}

export function render(r) {
  const T = r.tier;
  const dimStat = (d) => ({ k: d.name, v: LEVELS[d.rating], sub: setBy(d) });
  const stop = r.flags.some((f) => f.id === "art5")
    ? `<p class="ark-stop"><b>Stop.</b> A possible Article 5 practice comes first: get legal review before any more work.</p>`
    : "";
  const chips = r.flags.length
    ? `<div class="ark-chips" aria-label="Flags beside the tier">${r.flags.map((f) => `<a class="ark-fchip t-${f.tone}" href="#ark-flags">${esc(f.short)}</a>`).join("")}</div>`
    : "";

  const trace = `
    <div class="psub">
      <h4>How the tier was set</h4>
      <ol class="ark-trace">${r.trace
        .map(
          (s, i) => `<li class="${s.met ? "is-on" : "is-off"}">
            <span class="ark-n">${i + 1}</span>
            <div><b>${esc(s.rule)}</b><p>${esc(s.text)}</p></div>
            <span class="ark-chip${s.met ? ` t-${TONE[s.to]}` : ""}">${esc(s.chip)}</span>
          </li>`
        )
        .join("")}</ol>
      <p class="ark-result">Proposed tier: <b class="t-${TONE[T]}">${LEVELS[T]}</b> (${esc(r.setText.toLowerCase())}).${r.para24 ? ` ${esc(PARA_24)}` : ""}</p>
    </div>`;

  const rows = r.controls.map((c) => ({
    cls: c.eu ? "is-eu" : "",
    cells: [`<span class="ark-cn">${esc(String(c.n))}</span>`, esc(c.name), esc(c.why), `<span class="ark-src">${esc(c.src)}</span>`],
  }));
  const mas = r.controls.filter((c) => !c.eu).length;
  const eu = r.controls.length - mas;
  const controlsHtml = `
    <div class="psub">
      <h4>What a reviewer will expect: ${mas} controls${eu ? `, plus ${eu} EU duties` : ""}</h4>
      ${table(["#", "Control", "Why it applies", "Source"], rows, { cls: "ark-controls" })}
    </div>`;

  const noFlags = r.facts.eu
    ? "EU users or market, but no Annex III use, chatbot or synthetic content"
    : r.facts.chatbot || r.facts.synthetic
      ? "No EU users or market ticked, so the Article 50 flag is off for the chatbot or synthetic content ticked above (tick the EU box if that changes)"
      : "No EU users or market ticked";
  const flags = `
    <div class="psub" id="ark-flags">
      <h4>Flags beside the tier (they never change it)</h4>
      ${
        r.flags.length
          ? r.flags.map((f) => `<div class="ark-flag t-${f.tone}"><b>${esc(f.title)}</b><p>${esc(f.text)}</p><small>${esc(f.src)}</small></div>`).join("")
          : `<p class="ark-none">No flags. ${noFlags}, and no sign of an Article 5 practice.</p>`
      }
    </div>`;

  const open = `
    <div class="psub">
      <h4>Open items${r.open.length ? `: ${r.open.length}` : ""}</h4>
      ${
        r.open.length
          ? `<ul class="ark-open">${r.open.map((o) => `<li class="is-${o.kind}">${esc(o.text)}</li>`).join("")}</ul>`
          : `<p class="ark-none">None. Every question has an answer, and the answers agree with the ticks.</p>`
      }
    </div>`;

  const v = verdictFor(r);
  return `
    ${statRow([dimStat(r.impact), dimStat(r.complexity), dimStat(r.reliance), { k: "Proposed tier", v: LEVELS[T], sub: r.setText, tone: TONE[T] }])}
    ${chips}
    ${stop}
    <p class="ark-proposal"><b>A proposal for your control function, not a rating.</b> Your firm's designated control function approves the risk materiality rating (MAS para 4.13), and MAS prescribes no formula (Response to Feedback 7.19). Take this tier to them as the starting point. This is an indicative self-assessment, not legal or regulatory advice.</p>
    ${trace}
    ${controlsHtml}
    ${flags}
    ${open}
    ${verdict(esc(v.text), v.tone, v.label)}
    ${notes(watchFor(r).map(esc))}`;
}

/* ---------------------------------------------------------- summary */

const fmtDate = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const cell = (s) => String(s).replaceAll("|", "\\|");

/** The documents the memo cites, so a reviewer can check every reference. */
const MEMO_SOURCES = [
  'MAS Guidelines on Artificial Intelligence Risk Management, 7 October 2026 ("MAS", with paragraph or footnote numbers): https://www.mas.gov.sg/-/media/mas-media-library/regulation/guidelines/bd/guidelines-on-artificial-intelligence-risk-management-for-financial-institutions/guidelines-on-artificial-intelligence-risk-management.pdf',
  'MAS Response to Feedback Received on the guidelines, 7 October 2026 ("Response to Feedback" or "MAS response"): https://www.mas.gov.sg/-/media/mas-media-library/publications/consultations/bd/2025/response-to-feedback-received-on-guidelines-on-artificial-intelligence-risk-management.pdf',
  "MAS FEAT principles, 2018, updated 2019: https://www.mas.gov.sg/publications/monographs-or-information-paper/2018/feat",
  "EU AI Act, Regulation (EU) 2024/1689, as amended by Regulation (EU) 2026/1744: https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  'NIST AI RMF 1.0, NIST AI 100-1 ("NIST AI RMF"): https://doi.org/10.6028/NIST.AI.100-1',
  "NIST Generative AI Profile, NIST AI 600-1: https://doi.org/10.6028/NIST.AI.600-1",
];

/** The memo, in Markdown, for "Copy the result". opts.today fixes the date (tests); otherwise it is today, in the browser. */
export function summary(r, opts = {}) {
  const today = opts && opts.today instanceof Date ? opts.today : new Date();
  const date = fmtDate(today);
  const stop = r.flags.some((f) => f.id === "art5");
  const lines = ["# AI use-case risk memo", "", `**Use case:** ${r.useCase || "(not described yet)"}`, "", `**Date:** ${date}`, ""];
  if (stop) {
    lines.push("**Stop:** a possible Article 5 practice under the EU AI Act. Get legal review before any more design or build work; the tier below only matters once legal has cleared the use.", "");
  }
  lines.push(`**Proposed inherent tier (before controls):** ${LEVELS[r.tier]}, for the control function to confirm. ${r.setText}.`, "");
  if (r.flags.length) lines.push(`**Flags beside the tier:** ${r.flags.map((f) => f.short).join("; ")}. Details under Flags.`, "");

  lines.push(
    "## For the inventory (MAS para 4.7)",
    "",
    "- Business owner:",
    "- Model or system, and version:",
    "- Vendor and model, if any:",
    "- Data used:",
    "- Lifecycle stage:",
    "- Control function's rating, by whom and when:",
    ""
  );

  lines.push("## Answers", "");
  for (const d of r.dims) {
    lines.push(`### ${d.name}: ${LEVELS[d.rating]} (${setBy(d)})`, "");
    for (const q of d.qs) lines.push(`- ${q.id} ${q.q} ${q.label}${q.code === "DK" ? " (scored High)" : ""}`);
    lines.push("");
  }
  // Every fact as Yes or No, so a reviewer can tell "no" from "not answered".
  const factList = (on) => FACTS.filter((x) => Boolean(r.facts[x.id]) === on).map((x) => x.short).join("; ") || "none";
  const annexLine = r.annex === "none" ? "neither 5(b) nor 5(c)" : ANNEX.find(([k]) => k === r.annex)[1].replace(": ", ", ");
  lines.push("### What else is true", "", `- Yes: ${factList(true)}.`, `- No: ${factList(false)}.`, `- Annex III use: ${annexLine}.`, "");

  lines.push("## How the tier was set", "");
  r.trace.forEach((s, i) => lines.push(`${i + 1}. ${s.rule}: ${s.met ? "" : "not met. "}${s.text}`));
  lines.push(
    "",
    `Proposed inherent tier: ${LEVELS[r.tier]}.${r.para24 ? ` ${PARA_24}` : ""} These rules are this tool's own synthesis, built on the three dimensions MAS names in para 4.12. MAS prescribes no formula (Response to Feedback 7.19), so your firm's own method decides.`,
    ""
  );

  lines.push("## Controls a reviewer will expect", "", "| # | Control | Source | Owner | In place today |", "|---|---|---|---|---|");
  for (const c of r.controls) lines.push(`| ${c.n} | ${cell(c.name)} | ${cell(c.src)} | | |`);
  lines.push("");
  // Why the rows that depend on a condition are there: the vendor notice (7), third-party (11), customer-facing (12) and the EU duties.
  const why = r.controls.filter((c) => (c.n === 7 && r.thirdParty) || c.n === 11 || c.n === 12);
  const euWhy = r.controls.find((c) => c.eu);
  if (why.length || euWhy) {
    lines.push("Why the conditional rows apply:", "", ...why.map((c) => `- ${c.n}: ${c.why}`), ...(euWhy ? [`- EU: ${euWhy.why}`] : []), "");
  }

  lines.push("## Flags", "", ...(r.flags.length ? r.flags.map((f) => `- ${f.title}. ${f.text} (${f.src})`) : ["- None."]), "");
  lines.push("## Open items", "", ...(r.open.length ? r.open.map((o) => `- ${o.text}`) : ["- None."]), "");
  lines.push("## Sources", "", ...MEMO_SOURCES.map((s) => `- ${s}`), "");

  lines.push(
    "---",
    "",
    `Indicative self-assessment against public frameworks as at ${date}. Not legal or regulatory advice. Your firm's designated control function sets the risk materiality rating (MAS Guidelines, para 4.13).`,
    "",
    "Made with the Risk tier check play, AI Workflow Handbook."
  );
  return lines.join("\n");
}

/* ------------------------------------------------------------- page */

const check = (name, label, on) => `<label class="ark-check"><input type="checkbox" name="${esc(name)}"${on ? " checked" : ""}><span>${esc(label)}</span></label>`;

// Each select keeps an empty line under it. fitAnswers() fills it with the chosen
// answer when the closed select cannot show all of it.
const question = (q, value) =>
  `<label class="pf ark-q"><span><b>${esc(q.id)}</b> ${esc(q.q)}</span>${q.hint ? `<small class="ark-q-hint">${esc(q.hint)}</small>` : ""}<span class="pf-in"><select name="${esc(q.id)}">${CODES.map(
    (k) => `<option value="${k}"${value === k ? " selected" : ""}>${esc(answerLabel(q, k))}</option>`
  ).join("")}</select></span><small class="ark-ans" data-ans="${esc(q.id)}"></small></label>`;

function controlsForm(v) {
  const c = { ...DEFAULTS, ...(v || {}) };
  const fact = (id) => check(id, FACTS.find((x) => x.id === id).label, truthy(c[id]));
  return `
    <label class="pf ark-use"><span>Use case</span><span class="pf-in"><textarea name="useCase" rows="4" maxlength="300" spellcheck="true" placeholder="A GenAI assistant that drafts replies for staff to check">${esc(c.useCase)}</textarea></span><small>One line: what it does, and how its output is used.</small></label>
    <p class="ark-dim-p ark-rule">Where two answers fit, pick the higher one: each dimension takes its highest answer.</p>
    ${DIMENSIONS.map(
      (d) => `
    <fieldset class="ark-dim">
      <legend>${esc(d.name)}</legend>
      <p class="ark-dim-p">${esc(d.line)}</p>
      ${d.questions.map((q) => question(q, String(c[q.id] || "DK").toUpperCase())).join("")}
    </fieldset>`
    ).join("")}
    <fieldset class="ark-dim ark-facts">
      <legend>What else is true</legend>
      <p class="ark-dim-p">The first box puts a floor of High under the tier. The other boxes and the Annex III pick add flags, controls and open items; they never change the tier.</p>
      ${["floor", "customer", "chatbot", "synthetic", "agent", "vendor"].map(fact).join("")}
      <div class="ark-eu">
        ${fact("eu")}
        <label class="pf ark-annex"><span>Annex III use (flagged only with EU users or market)</span><span class="pf-in"><select name="annex">${ANNEX.map(
          ([k, l]) => `<option value="${k}"${String(c.annex) === k ? " selected" : ""}>${esc(l)}</option>`
        ).join("")}</select></span><small class="ark-ans" data-ans="annex"></small></label>
      </div>
      ${fact("art5")}
      <small class="ark-art5-hint">Article 5 of the EU AI Act lists practices it bans outright. If you cannot rule them out, tick this and ask legal. <a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj" target="_blank" rel="noopener">The Act on EUR-Lex</a>.</small>
    </fieldset>
    <p class="ark-live" data-ark-live></p>`;
}

function readControls(form) {
  const out = {};
  for (const el of form.querySelectorAll("[name]")) out[el.name] = el.type === "checkbox" ? el.checked : el.value;
  return out;
}

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || "", { ...DEFAULTS, ...(d.controls || {}) }));
}

/** Shows the chosen answer under a select only when the closed select cuts it off. */
function fitAnswers(root) {
  let ctx = null;
  try {
    ctx = document.createElement("canvas").getContext("2d");
  } catch {
    ctx = null;
  }
  for (const el of root.querySelectorAll("[data-ans]")) {
    const sel = root.querySelector(`[data-pcontrols] select[name="${el.dataset.ans}"]`);
    const text = sel?.selectedOptions?.[0]?.text || "";
    let cut = text.length > 44;
    if (ctx && sel && sel.clientWidth) {
      const cs = getComputedStyle(sel);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 22;
      cut = ctx.measureText(text).width > room;
    }
    el.textContent = cut ? text : "";
  }
}

/** The line at the foot of the form, so the tier stays in sight while the answers change. */
function showLive(root, r) {
  const el = root.querySelector("[data-ark-live]");
  if (!el) return;
  const stop = r.flags.some((f) => f.id === "art5") ? " Article 5: stop first." : "";
  el.textContent = `Proposed tier: ${LEVELS[r.tier]}. Impact ${LEVELS[r.impact.rating]}, Complexity ${LEVELS[r.complexity.rating]}, Reliance ${LEVELS[r.reliance.rating]}.${stop} The full result is below.`;
}

export function mount(root) {
  const data = pageData(root);
  // The reader's own answers survive a look at a worked case, and a reload in the
  // same tab, so comparing never costs them their work. Kept in this tab only.
  const KEY = "ai-risk-tier:own";
  let mine = null;
  try {
    mine = JSON.parse(sessionStorage.getItem(KEY) || "null");
  } catch {
    mine = null;
  }
  const onOwn = () => Boolean(root.querySelector('[data-pcase="own"][aria-selected="true"]'));

  const wb = mountWorkbench(root, {
    data,
    box: false,
    // These cases are not the site's three, so a pick here is not remembered
    // site-wide and the reader's Tangelo, Larkspur or Vireo choice survives.
    remember: false,
    controls: controlsForm,
    readControls,
    get ownControls() {
      return mine || DEFAULTS;
    },
    ownBrief:
      "Describe your use case in one line, then answer the twelve questions. Every answer starts at Don't know, which scores High until you change it, the way a reviewer treats a gap. Your answers stay here while you look at a worked case.",
    parse,
    compute,
    render,
    summary,
    after: (_out, r) => {
      showLive(root, r);
      fitAnswers(root);
    },
  });

  const form = root.querySelector("[data-pcontrols]");
  const keep = () => {
    if (!form || !onOwn()) return;
    mine = readControls(form);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(mine));
    } catch {
      /* private mode: kept for this page only */
    }
  };
  form?.addEventListener("input", keep);
  form?.addEventListener("change", keep);
  let t = 0;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => fitAnswers(root), 150);
  });
  document.fonts?.ready?.then(() => fitAnswers(root)).catch(() => {});
  return wb;
}

// hub/src/js/plays/strategy-page.js
//
// Play: write a strategy that makes choices. The reader pastes a one-page
// strategy in Richard Rumelt's shape (a diagnosis, a guiding policy and
// coherent actions) plus the trade-offs it accepts, and a checker reads it line
// by line against his hallmarks of bad strategy: fluff, failing to face the
// challenge, goals dressed up as strategy, and objectives nobody can act on.
// Optional bets are compared with Gibson Biddle's DHM questions.
//
// Every check is a row of data in RULES: where it looks, what it looks for, how
// serious it is, what it costs the score and what to write instead. Nothing is
// guessed, so the same page always gets the same findings, and the tests in
// strategy-page.test.mjs pin them.

import { mountWorkbench, pageData, statRow, verdict, notes, table, fmt, esc } from "./_lib.js";

/* ------------------------------------------------------------ the page */

/** The parts of a strategy page, in the order the cleaned page prints them. */
export const SECTIONS = [
  { key: "diagnosis", title: "Diagnosis", required: true, list: false, aliases: ["diagnosis", "challenge", "the challenge", "problem", "situation"] },
  { key: "policy", title: "Guiding policy", required: true, list: false, aliases: ["guiding policy", "policy", "approach", "our approach"] },
  { key: "actions", title: "Coherent actions", required: true, list: true, aliases: ["coherent actions", "actions", "coordinated actions", "what we will do", "we will"] },
  { key: "not", title: "We will not", required: true, list: true, aliases: ["we will not", "we won't", "we wont", "what we will not do", "what we won't do", "not doing", "trade-offs", "tradeoffs", "non-goals", "what we say no to"] },
  { key: "bets", title: "Bets", required: false, list: true, aliases: ["bets", "dhm bets", "dhm", "big bets", "our bets"] },
];

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/[^a-z' -]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|our) /, "");

const sectionFor = (title) => {
  const t = norm(title);
  return SECTIONS.find((s) => s.aliases.some((a) => norm(a) === t)) || null;
};

/** Splits prose into sentences, keeping each one's place in the line. */
function sentences(text) {
  const out = [];
  const re = /[^.!?]+(?:[.!?]+|$)/g;
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const s = raw.trim();
    if (s) out.push({ text: s, at: m.index + lead });
    if (!raw) re.lastIndex++;
  }
  return out;
}

/** Every place a pattern matches, as [start, end] pairs. */
function spansOf(re, text, offset = 0) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  return [...text.matchAll(g)].map((m) => [offset + m.index, offset + m.index + m[0].length]);
}

/* -------------------------------------------------------------- words */

// Words that carry no topic, left out when an action is compared with the policy.
const STOP = new Set(
  ("a an the and or but nor of to in on at for from by with without into onto over under as is are was were be been being am it its this that these those " +
    "there here we our ours us you your yours they their them he she his her i my me will would can could should may might must shall do does did done doing " +
    "have has had having not no so than then too very more most less least much many any some all each every other another such only own same just also even " +
    "still yet ever never always before after until while when where which who whom whose what why how about against between through during above below up " +
    "down out off again once one two three four five make makes made making get gets got getting way ways thing things something anything " +
    "nothing everything someone anyone everyone new use uses used using let lets put puts take takes give gives keep keeps start starts stop stops sure best")
    .split(" ")
);

/** A rough stem, so "shares", "shared" and "sharing" meet. */
export function stem(word) {
  let w = String(word).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(sses|xes|ches|shes)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  if (w.length > 3 && /([bcdfgklmnprstvz])\1$/.test(w)) w = w.slice(0, -1);
  return w;
}

/** The words of a line that say what it is about, stemmed. */
export function topicWords(text) {
  const out = new Set();
  for (const raw of String(text).toLowerCase().replace(/['’]s\b/g, "").split(/[^a-z0-9]+/)) {
    if (!raw || STOP.has(raw) || /^\d+$/.test(raw)) continue;
    const w = stem(raw);
    if (w.length >= 3 && !STOP.has(w)) out.add(w);
  }
  return out;
}

/* ------------------------------------------------------ what to look for */

/** Words that sound like strategy and commit to nothing, each with what to say instead. */
export const FLUFF = [
  { word: "world-class", re: /\bworld[- ]class\b/i, instead: "say which standard, measured how" },
  { word: "best-in-class", re: /\bbest[- ]in[- ]class\b/i, instead: "name the class and the measure you win on" },
  { word: "best-of-breed", re: /\bbest[- ]of[- ]breed\b/i, instead: "name what it beats, and on what" },
  { word: "synergy", re: /\bsynerg(?:y|ies|istic)\b/i, instead: "say which two things, and what each gives the other" },
  { word: "leverage", re: /\bleverag(?:e|es|ed|ing)\b/i, instead: "say use, and what for" },
  { word: "customer-centric", re: /\bcustomer[- ]centric(?:ity)?\b/i, instead: "name the customer and what they get" },
  { word: "customer-obsessed", re: /\bcustomer[- ]obsess(?:ed|ion)\b/i, instead: "name the customer and what they get" },
  { word: "innovative", re: /\binnovat(?:ive|ion|ions|e)\b/i, instead: "say what is new, and to whom" },
  { word: "seamless", re: /\bseamless(?:ly)?\b/i, instead: "name the step you remove" },
  { word: "frictionless", re: /\bfrictionless\b/i, instead: "name the step you remove" },
  { word: "empower", re: /\bempower(?:s|ed|ing|ment)?\b/i, instead: "say what people can do that they could not before" },
  { word: "holistic", re: /\bholistic(?:ally)?\b/i, instead: "list the parts you mean" },
  { word: "cutting-edge", re: /\b(?:cutting|leading|bleeding)[- ]edge\b/i, instead: "name the technique" },
  { word: "state-of-the-art", re: /\bstate[- ]of[- ]the[- ]art\b/i, instead: "name the technique" },
  { word: "robust", re: /\brobust\b/i, instead: "say what it holds up against" },
  { word: "next-generation", re: /\bnext[- ]gen(?:eration)?\b/i, instead: "say what changes for the customer" },
  { word: "game-changing", re: /\bgame[- ]chang(?:ing|er|ers)\b/i, instead: "say what the customer does differently" },
  { word: "scalable solution", re: /\bscalable (?:solution|platform|approach|architecture)s?\b/i, instead: "say to what size, and what breaks first" },
  { word: "unlock", re: /\bunlock(?:s|ed|ing)?\b/i, instead: "say what becomes possible, for whom" },
  { word: "transformational", re: /\b(?:transformative|transformational|digital transformation)\b/i, instead: "say what changes, from what to what" },
  { word: "industry-leading", re: /\b(?:industry|market)[- ]leading\b/i, instead: "name the measure and the rival" },
  { word: "end-to-end", re: /\bend[- ]to[- ]end\b/i, instead: "name where it starts and where it ends" },
  { word: "drive value", re: /\b(?:drive|deliver|create|add) (?:more )?value\b/i, instead: "say whose value, and how you would see it" },
  { word: "move the needle", re: /\bmove the needle\b/i, instead: "say which number moves, and by how much" },
  { word: "best practice", re: /\bbest practices?\b/i, instead: "say which practice, and where it comes from" },
  { word: "one-stop shop", re: /\bone[- ]stop[- ]shop\b/i, instead: "list what it replaces" },
  { word: "paradigm shift", re: /\bparadigm(?: shift)?\b/i, instead: "say what changes" },
  { word: "disruptive", re: /\b(?:disruptive|disruptor|disrupt the)\b/i, instead: "say who loses, and why" },
  { word: "supercharge", re: /\bsupercharg(?:e|es|ed|ing)\b/i, instead: "say how much faster or bigger" },
];

// A diagnosis explains, so it has a cause in it.
const CAUSE = /\b(?:because|since|so|which means|this means|that means|means that|due to|caused by|driven by|as a result|the reason|that is why|that's why|leads? to|led to|comes? from|thanks to|therefore|hence)\b/i;

// Numbers and dates that make a sentence a target.
const NUMBER_TARGET = [
  /\d+(?:\.\d+)?\s?%/,
  /[$£€]\s?\d[\d,.]*\s?(?:k|m|bn|million|billion)?\b/i,
  /\b\d[\d,.]*\s?(?:k|m|bn|million|billion)\b/i,
  /\bby (?:the end of )?(?:q[1-4]|h[12]|20\d\d|next year|this year|the year|year[- ]end|january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
];

// Verbs and phrases that state where you want to be, not how you will get there.
const GOAL_WORDS = [
  /\b(?:grow|grows|growing|increase|increases|increasing|double|triple|reach|reaching|hit|achieve|achieving|maximi[sz]e|boost|dominate)\b/i,
  /\bbecome (?:the|a|an|our)\b/i,
  /\bbe the (?:leading|best|biggest|largest|first|number one|#1|go-to|default)\b/i,
  /\b(?:number one|#1|market leader|lead the market|win the market)\b/i,
];

// A diagnosis that is really a target: "we need to grow", "our goal is".
const TARGET_FRAMES = [
  /\b(?:we|i|the team|the company|the business)\s+(?:need|needs|want|wants|must|have|has|aim|aims|plan|plans|hope|hopes|intend|intends)\s+to\s+(?:grow|increase|reach|hit|double|triple|achieve|become|get to|deliver|drive|win|beat|lead|be)\b/i,
  /\bour (?:goal|target|ambition|aim|objective|mission|vision) is\b/i,
  /\bwe will (?:grow|increase|reach|hit|double|triple|achieve|become)\b/i,
];

const allSpans = (patterns, text, offset = 0) => patterns.flatMap((re) => spansOf(re, text, offset));

// Verbs that name an area to work on, not a change anyone could ship.
const VAGUE =
  /^(improv(?:e|ing)|optimi[sz](?:e|ing)|enhanc(?:e|ing)|boost(?:ing)?|strengthen(?:ing)?|maximi[sz](?:e|ing)|explor(?:e|ing)|investigat(?:e|ing)|look(?:ing)? into|consider(?:ing)?|rethink(?:ing)?|focus(?:ing)? on|doubl(?:e|ing) down on|invest(?:ing)? in|work(?:ing)? on|continu(?:e|ing) to|driv(?:e|ing)|leverag(?:e|ing)|ensur(?:e|ing)|streamlin(?:e|ing)|foster(?:ing)?|embrac(?:e|ing)|accelerat(?:e|ing)|elevat(?:e|ing)|revamp(?:ing)?|moderni[sz](?:e|ing))\b[\s,:]*(.*)$/i;
// Words in an action that say how, so it is no longer vague.
const HOW = /\b(?:by|so that|so|using|through|via|until|instead of|with|from\s+\S+.*\bto)\b|\d/i;

// First words that are never a verb: articles, owners, comparatives, nouns of the trade.
const NOT_VERB = new Set(
  ("the a an our my your their its this that these those each every all some any more most less fewer better best greater bigger higher faster stronger " +
    "smarter new next key core main top overall total global digital mobile data customer customers user users team teams product products market markets growth " +
    "revenue sales brand culture people quality excellence world best-in-class world-class next-generation cutting-edge seamless robust scalable holistic innovative " +
    "strategic operational premium personal social ai partnerships partnership loyalty omnichannel continuous ongoing focus excellent great").split(" ")
);

// Common verbs an action can start with, so an unusual-looking first word is not flagged by mistake.
const VERBS = new Set(
  ("add adopt allow answer apply approve archive ask assign attach audit automate ban batch bill block book borrow bring build bundle buy call cancel cap capture " +
    "carry catch change charge check choose cite clarify clean close coach collect combine commit compare compete complete confirm connect consolidate contact " +
    "convert copy correct count cover create credit curate cut cycle deal decide default define delay delete deliver demo deploy deprecate design detect develop " +
    "disable discount display distribute divide document double draft drop earn edit eliminate email embed enable end enforce enter equip escalate establish " +
    "estimate evaluate exclude exit expand explain export expose extend fail feed fill filter find finish fix flag follow force forecast form freeze fund gate " +
    "gather generate give grant group guarantee guide halve hand handle help hide highlight hire hold host hunt identify implement import include index inform " +
    "inspect install instrument integrate interview introduce invite isolate issue iterate join keep kill label launch lead learn lend let license lift limit " +
    "link list load lock log lower maintain make manage map mark match measure meet mentor merge migrate minimise minimize mirror model monitor move name " +
    "negotiate notify offer onboard open operate order outsource own pack package pair partner patch pause pay perform permit pick pilot pin place plan play " +
    "plug poll post prefill prepare present prevent preview price print probe process produce prompt promote propose protect prototype prove provide publish " +
    "pull purchase push put qualify quantify queue quote raise rank rate read rebuild recommend record recover recruit redesign redirect reduce refine refresh " +
    "refund register release relaunch remind remove rename render renew reorder repair repeat replace report reprice request require research reserve reset " +
    "resolve restore restrict restructure retain retire return reuse reveal review revise reward rework rewrite roll rotate route run sample save scale " +
    "schedule scope score screen search secure seed segment select sell send separate sequence serve set settle shape share shift ship shorten show shrink " +
    "shut sign signal simplify size skip slow solve sort source speed spend split sponsor staff stage standardise standardize start state steer stock stop " +
    "store structure study submit subscribe subsidise succeed suggest summarise sunset supply support surface survey suspend swap switch sync tag tailor take " +
    "talk tap target teach tell test tie tighten time track trade train translate trial trim try tune turn unblock unbundle undo unify update upgrade upsell " +
    "use validate verify vet waive wait warn watch win wire withdraw work wrap write increase decrease triple reach grow cite").split(" ")
);

const LABEL = /^(?:(?:q[1-4]|h[12]|now|next|later|then|first|second|third|step \d+|phase \d+)\s*[:.)-]\s*)/i;
const WE_WILL = /^(?:we\s+(?:will|shall|must|are going to)|we'll|will|to)\s+/i;

/**
 * What kind of line an action is: "vague" (a verb that names an area, with no
 * how), "noverb" (a topic, not an action) or null (fine).
 */
export function actionShape(text) {
  const t = String(text).trim().replace(LABEL, "").replace(WE_WILL, "");
  const v = VAGUE.exec(t);
  if (v) {
    const rest = v[2].replace(/[.;]+$/, "").trim();
    const n = rest ? rest.split(/\s+/).length : 0;
    if (!rest || (n <= 6 && !HOW.test(rest))) return { kind: "vague", verb: v[1].toLowerCase(), object: rest };
    return null;
  }
  const first = (t.split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z'-]/g, "");
  const head = first.split("-")[0];
  if (!first || VERBS.has(first) || VERBS.has(head)) return null;
  if (NOT_VERB.has(first) || NOT_VERB.has(head)) return { kind: "noverb", first };
  if (/(?:tion|sion|ment|ness|ity|ance|ence|ship|ism|ics|ful|ous|less|able|ible|est)$/.test(first)) return { kind: "noverb", first };
  if (/ed$/.test(first) && first.length > 4) return { kind: "noverb", first };
  return null;
}

// Things nobody would do anyway, so ruling them out costs nothing.
const NON_CHOICE =
  /\b(?:compromise on|cut corners|lose (?:sight|focus|track)|ignore (?:our |the )?(?:customers?|users?)|neglect|waste (?:time|money)|be complacent|settle for|forget (?:about )?(?:our |the )?(?:customers?|users?)|sacrifice (?:quality|safety|trust)|stop listening|break the law|let (?:our |the )?(?:customers?|users?) down|be (?:lazy|sloppy)|stand still|rest on our)\b/i;

/* --------------------------------------------------------------- bets */

const SCORE_KEYS = [
  ["d", "delight", /^(?:delight|d)$/i],
  ["h", "hard to copy", /^(?:hard[\s-]*to[\s-]*copy|hard|h|moat)$/i],
  ["m", "margin", /^(?:margin|m)$/i],
];

/** One bet line: "Name | delight 4 | hard to copy 2 | margin 3", or "Name | 4 | 2 | 3". */
export function parseBet(text) {
  const parts = String(text).split("|").map((s) => s.trim()).filter(Boolean);
  const name = (parts.shift() || "").trim();
  const bet = { name, d: NaN, h: NaN, m: NaN };
  const loose = [];
  for (const p of parts) {
    const mm = /^([a-z][a-z\s-]*?)\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*(?:\/\s*5)?$/i.exec(p);
    const key = mm && SCORE_KEYS.find(([, , re]) => re.test(mm[1].trim()));
    if (key) bet[key[0]] = Number(mm[2]);
    else if (/^-?\d+(?:\.\d+)?$/.test(p)) loose.push(Number(p));
  }
  for (const [k] of SCORE_KEYS) if (!Number.isFinite(bet[k]) && loose.length) bet[k] = loose.shift();
  const missing = SCORE_KEYS.filter(([k]) => !Number.isFinite(bet[k])).map(([, label]) => label);
  const wild = SCORE_KEYS.filter(([k]) => Number.isFinite(bet[k]) && (bet[k] < 1 || bet[k] > 5));
  if (!name) bet.problem = "This bet has no name before the first |.";
  else if (missing.length) bet.problem = `This bet has no ${listOf(missing, "or")} score, so it cannot be compared.`;
  else if (wild.length) bet.problem = `Scores run from 1 to 5, and ${wild.map(([k, label]) => `${label} is ${fmt(bet[k], 1).replace(/\.0$/, "")}`).join(", ")}.`;
  bet.ok = !bet.problem;
  bet.total = bet.ok ? bet.d + bet.h + bet.m : NaN;
  return bet;
}

/** Bets in DHM order: highest total first, then delight, then hard to copy, then as written. */
export const rankBets = (bets) =>
  bets
    .map((b, i) => ({ ...b, i }))
    .filter((b) => b.ok)
    .sort((a, b) => b.total - a.total || b.d - a.d || b.h - a.h || a.i - b.i);

/* -------------------------------------------------------------- rules */

const MISSING = {
  diagnosis: {
    what: "the diagnosis is missing",
    message: (empty) => `${empty ? "The diagnosis is empty" : "There is no diagnosis"}. Without one, nobody can tell which problem the rest of the page solves.`,
    fix: "Add # Diagnosis: what is in the way, and why, in two or three sentences.",
  },
  policy: {
    what: "there is no guiding policy",
    message: (empty) => `${empty ? "The guiding policy is empty" : "There is no guiding policy"}, so the actions have nothing to follow from.`,
    fix: "Add # Guiding policy: one or two sentences on how you will deal with the diagnosis.",
  },
  actions: {
    what: "there are no actions",
    message: (empty) => `${empty ? "Coherent actions is empty" : "There are no coherent actions"}. A policy nobody acts on is a direction, not a strategy.`,
    fix: "Add # Coherent actions: three to five lines, each starting with a verb, that carry out the policy together.",
  },
};

/**
 * The checks, as data. A rule either reads every line of the sections it
 * names (`sections` and `test(text, doc)`, which returns a match or null) or
 * reads the whole page (`check(doc)`, which returns a list of hits). Each
 * finding costs `cost` points, and a rule never takes more than `cap`.
 */
export const RULES = [
  {
    id: "missing-section",
    label: "Missing part",
    severity: "bad",
    cost: 25,
    cap: 75,
    check: (doc) =>
      ["diagnosis", "policy", "actions"]
        .filter((k) => !doc.sections[k]?.items.length)
        .map((k) => ({ key: k, n: doc.sections[k]?.n ?? null, section: k, text: doc.sections[k] ? `# ${doc.sections[k].title}` : "", empty: !!doc.sections[k] })),
    message: (m) => MISSING[m.key].message(m.empty),
    fix: (m) => MISSING[m.key].fix,
    reason: (m) => MISSING[m.key].what,
  },
  {
    id: "no-trade-off",
    label: "No trade-off",
    severity: "bad",
    cost: 20,
    check: (doc) => (doc.sections.not?.items.length ? [] : [{ n: doc.sections.not?.n ?? null, section: "not", text: doc.sections.not ? "# We will not" : "" }]),
    message: () => "A strategy with no trade-off is a wish. Nothing here says what you will give up or say no to.",
    fix: () => "Add # We will not: two or three things a sensible team might do, that you are choosing not to.",
    reason: () => "nothing is ruled out",
  },
  {
    id: "diagnosis-no-cause",
    label: "No cause",
    severity: "bad",
    cost: 10,
    check: (doc) => {
      const items = doc.sections.diagnosis?.items || [];
      if (!items.length || CAUSE.test(items.map((i) => i.text).join(" "))) return [];
      return [{ n: items[0].n, section: "diagnosis", text: items[0].text }];
    },
    message: () => "It says what is happening, not why, so the policy has nothing to push against.",
    fix: () => 'Add the why, with a "because": "New teams leave in the first week because setting up takes an afternoon."',
    reason: () => "the diagnosis names no cause",
  },
  {
    id: "diagnosis-target",
    label: "Target, not diagnosis",
    severity: "bad",
    cost: 8,
    sections: ["diagnosis"],
    test: (text) => {
      for (const s of sentences(text)) {
        const frames = allSpans(TARGET_FRAMES, s.text, s.at);
        const nums = allSpans(NUMBER_TARGET, s.text, s.at);
        const goalNum = nums.length && GOAL_WORDS.some((re) => re.test(s.text));
        if (frames.length || goalNum) return { excerpt: s.text, spans: [...frames, ...(goalNum ? nums : [])] };
      }
      return null;
    },
    message: () => "A target says where you want to be; a diagnosis says what is in the way.",
    fix: () => "Move the number to your goals. In its place, say what stops you from reaching it today, and why.",
    reason: () => "the diagnosis is a target",
  },
  {
    id: "policy-goal",
    label: "Goal posing as a policy",
    severity: "bad",
    cost: 15,
    sections: ["policy"],
    test: (text) => {
      for (const s of sentences(text)) {
        const spans = [...allSpans(NUMBER_TARGET, s.text, s.at), ...allSpans(GOAL_WORDS, s.text, s.at)];
        if (spans.length) return { excerpt: s.text, spans };
      }
      return null;
    },
    message: () => "That is a goal, not a policy: say how you will get there.",
    fix: () => 'Keep the number as the measure of success. The policy is the approach, in one sentence that rules things out: "Compete on the repeat shop, not on range."',
    reason: () => "the policy is a goal",
  },
  {
    id: "fluff",
    label: "Fluff",
    severity: "warn",
    cost: 2,
    cap: 10,
    sections: ["diagnosis", "policy", "actions", "not", "bets"],
    test: (text) => {
      const hits = FLUFF.map((f) => ({ f, spans: spansOf(f.re, text) })).filter((h) => h.spans.length);
      if (!hits.length) return null;
      return { words: hits.map((h) => h.f.word), insteads: hits.map((h) => h.f), spans: hits.flatMap((h) => h.spans), units: hits.reduce((a, h) => a + h.spans.length, 0) };
    },
    message: (m) => `${cap1(listOf(m.words.map((w) => `"${w}"`)))} ${m.words.length > 1 ? "sound" : "sounds"} like strategy and ${m.words.length > 1 ? "give" : "gives"} the team nothing to act on.`,
    fix: (m) => m.insteads.map((f) => `Instead of "${f.word}", ${f.instead}.`).join(" "),
  },
  {
    id: "vague-action",
    label: "Vague action",
    severity: "warn",
    cost: 4,
    cap: 12,
    sections: ["actions"],
    test: (text) => actionShape(text),
    message: (m) =>
      m.kind === "vague"
        ? `"${cap1(m.verb)}${m.object ? ` ${m.object}` : ""}" names an area to work on, not a change: nobody could tell when it is done.`
        : "This does not start with a verb, so it reads as a topic, not an action.",
    fix: (m) =>
      m.kind === "vague"
        ? "Say the change itself: what ships, for whom, and how you will know it is done."
        : 'Start with what you will do, then the thing it changes: "Cut checkout to one screen", not "Better checkout".',
  },
  {
    id: "too-many-actions",
    label: "Too many actions",
    severity: "warn",
    cost: 6,
    check: (doc) => {
      const items = doc.sections.actions?.items || [];
      return items.length > 5 ? [{ n: items[5].n, section: "actions", text: items[5].text, count: items.length }] : [];
    },
    message: (m) => `${fmt(m.count)} actions. Past five, the list is usually a to-do list, and the actions that matter get the same attention as the ones that do not.`,
    fix: () => "Keep the three to five that carry the policy. Move the rest to the backlog.",
  },
  {
    id: "action-off-policy",
    label: "Does it follow?",
    severity: "warn",
    cost: 3,
    cap: 9,
    sections: ["actions"],
    test: (text, doc) => {
      if (doc.policyWords.size < 3) return null;
      for (const w of topicWords(text)) if (doc.policyWords.has(w)) return null;
      return {};
    },
    message: () => "It shares no words with the guiding policy. Is it part of carrying the policy out, or a separate project?",
    fix: () => "If it follows from the policy, say how in the line itself. If it would make sense under any policy, it is a project: move it to the backlog.",
  },
  {
    id: "not-non-choice",
    label: "Not a real trade-off",
    severity: "warn",
    cost: 4,
    cap: 8,
    sections: ["not"],
    test: (text) => {
      const spans = spansOf(NON_CHOICE, text);
      return spans.length ? { spans } : null;
    },
    message: () => "Nobody would do this anyway, so ruling it out costs nothing.",
    fix: () => 'Name something with a real upside that you are giving up: a segment, a channel, a feature. "We will not build a desktop app this year" is a choice.',
  },
  {
    id: "unknown-section",
    label: "Skipped heading",
    severity: "warn",
    cost: 0,
    check: (doc) => doc.unknown.map((u) => ({ n: u.n, text: `# ${u.title}`, title: u.title })),
    message: (m) => `The checker does not read "# ${m.title}", so the lines under it are skipped.`,
    fix: () => "Move what matters into one of the four parts, or delete the heading.",
  },
  {
    id: "bet-unreadable",
    label: "Bet not scored",
    severity: "warn",
    cost: 0,
    sections: ["bets"],
    test: (text) => {
      const b = parseBet(text);
      return b.ok ? null : { problem: b.problem };
    },
    message: (m) => m.problem,
    fix: () => "Write each bet as - Name | delight 4 | hard to copy 2 | margin 3, each scored from 1 (weak) to 5 (strong).",
  },
];

/* -------------------------------------------------------------- parse */

/**
 * Reads the page into { sections, unknown, intro, bets }. Headings start with
 * #; bullets with -, * or a number; lines that start with > are notes to the
 * writer and are skipped.
 */
export function parse(text) {
  const src = String(text ?? "").replace(/\r\n?/g, "\n");
  if (!src.trim()) {
    throw new Error("Paste a strategy page first: a # Diagnosis, a # Guiding policy, # Coherent actions and # We will not, each with a few lines under it.");
  }
  const doc = { sections: {}, unknown: [], intro: [], found: [] };
  let cur = null;
  let para = 0;
  let blank = false;
  src.split("\n").forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (!line) {
      blank = true;
      return;
    }
    if (line.startsWith(">")) return;
    const h = /^#{1,3}\s+(.+?)\s*#*$/.exec(line);
    if (h) {
      const title = h[1].replace(/[:.]+$/, "").trim();
      const def = sectionFor(title);
      if (def) {
        cur = doc.sections[def.key] || (doc.sections[def.key] = { key: def.key, title: def.title, n, items: [] });
        doc.found.push(def.key);
      } else {
        cur = { key: null, title, n, items: [] };
        doc.unknown.push(cur);
      }
      para = 0;
      blank = false;
      return;
    }
    const b = /^(?:[-*•+]|\d+[.)])(?:\s+(.*))?$/.exec(line);
    const body = (b ? b[1] || "" : line).trim();
    if (!body) return;
    if (!cur) {
      doc.intro.push({ n, text: body });
      return;
    }
    if (blank && cur.items.length) para++;
    blank = false;
    cur.items.push({ n, text: body, para });
  });
  if (!doc.found.length) {
    throw new Error("I could not find any of the parts. Start each one on its own heading line: # Diagnosis, # Guiding policy, # Coherent actions and # We will not.");
  }
  doc.bets = (doc.sections.bets?.items || []).map((it) => ({ n: it.n, ...parseBet(it.text) }));
  return doc;
}

/* ------------------------------------------------------------ compute */

const SEV = { bad: 0, warn: 1 };

export function compute(doc) {
  const ctx = { ...doc, policyWords: topicWords((doc.sections.policy?.items || []).map((i) => i.text).join(" ")) };
  const findings = [];
  RULES.forEach((rule, order) => {
    const hits = rule.check
      ? rule.check(ctx)
      : (rule.sections || []).flatMap((k) =>
          (ctx.sections[k]?.items || []).flatMap((it) => {
            const m = rule.test(it.text, ctx);
            return m ? [{ ...m, n: it.n, section: k, text: it.text }] : [];
          })
        );
    for (const h of hits) {
      findings.push({
        id: rule.id,
        label: rule.label,
        severity: rule.severity,
        order,
        n: h.n ?? null,
        section: h.section ?? null,
        text: h.text || "",
        spans: h.spans || [],
        units: h.units || 1,
        message: rule.message(h),
        fix: rule.fix(h),
        reason: rule.reason ? rule.reason(h) : "",
      });
    }
  });
  findings.sort((a, b) => (a.n ?? 0) - (b.n ?? 0) || SEV[a.severity] - SEV[b.severity] || a.order - b.order);

  // The score: 100 less each rule's cost per finding, never more than the rule's cap.
  const deductions = RULES.map((rule) => {
    const mine = findings.filter((f) => f.id === rule.id);
    const units = mine.reduce((a, f) => a + f.units, 0);
    const cap = rule.cap ?? rule.cost;
    return { id: rule.id, label: rule.label, cost: rule.cost, cap, count: mine.length, points: Math.min(cap, rule.cost * units) };
  });
  const lost = deductions.reduce((a, d) => a + d.points, 0);
  const score = Math.max(0, 100 - lost);
  const bad = findings.filter((f) => f.severity === "bad").length;
  const warn = findings.length - bad;
  const present = SECTIONS.filter((s) => s.required && doc.sections[s.key]?.items.length).map((s) => s.key);
  const bets = rankBets(doc.bets || []);
  return { doc, findings, deductions, score, bad, warn, present, bets };
}

/* ------------------------------------------------------------- output */

function listOf(items, last = "and") {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`;
}
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const titleOf = (key) => SECTIONS.find((s) => s.key === key)?.title || "";
const quoteName = (s) => `"${s}"`;
/** A label as the start of a sentence: a full stop, unless it already ends in one or a question mark. */
const stop = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);

/** A line of the page with what the checker matched marked. */
function marked(text, spans = []) {
  const sorted = [...spans].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  let out = "";
  let at = 0;
  for (const [a, b] of sorted) {
    if (a < at) continue;
    out += `${esc(text.slice(at, a))}<mark>${esc(text.slice(a, b))}</mark>`;
    at = b;
  }
  return out + esc(text.slice(at));
}

/** Findings grouped by the line they fired on, page-level ones first. */
function rows(findings) {
  const groups = new Map();
  for (const f of findings) {
    const k = f.n == null ? `p:${f.section || f.id}` : `n:${f.n}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  return [...groups.values()];
}

function verdictText(r) {
  const parts = SECTIONS.filter((s) => s.required);
  const nActions = r.doc.sections.actions?.items.length || 0;
  const nNot = r.doc.sections.not?.items.length || 0;
  let text;
  let tone;
  if (!r.bad && r.score >= 85) {
    tone = "ok";
    text = `This page makes choices: a diagnosis with a cause, a policy that says how, ${plural(nActions, "action", "actions")} that follow from it and ${plural(nNot, "thing", "things")} you will not do. Share it, and ask each reader which "We will not" line they would argue against: that is where the strategy will be tested.`;
  } else if (r.score >= 60) {
    tone = "warn";
    const labels = [...new Set(r.findings.filter((f) => f.severity === "bad").map((f) => f.label.toLowerCase()))];
    text = r.bad
      ? `Close. Fix ${r.bad === 1 ? "the must-fix finding" : `the ${fmt(r.bad)} must-fix findings`} first (${listOf(labels)}), then read each action against the policy: one that would make sense under any policy is a project, not part of the strategy.`
      : `Close. Work through ${r.warn === 1 ? "the finding" : `the ${fmt(r.warn)} findings`} worth a look, then read each action against the policy: one that would make sense under any policy is a project, not part of the strategy.`;
  } else {
    tone = "bad";
    const reasons = [...new Set(r.findings.filter((f) => f.severity === "bad" && f.reason).map((f) => f.reason))].slice(0, 3);
    text = `This is not a strategy yet${reasons.length ? `: ${listOf(reasons)}` : ""}. Start again from the diagnosis: write what is in the way and why, then one policy sentence that says how you will deal with it, and only then the actions and what you will give up.`;
  }
  if (r.bets.length && parts.length) {
    const top = r.bets[0];
    text += ` The strongest bet is ${quoteName(top.name)}: ${fmt(top.total)} of 15 (delight ${fmt(top.d)}, hard to copy ${fmt(top.h)}, margin ${fmt(top.m)}).`;
    const easy = r.bets.filter((b) => b.h <= 2);
    if (easy.length) {
      const one = easy.length === 1;
      text += ` ${listOf(easy.map((b) => quoteName(b.name)))} ${one ? "scores" : "score"} 2 or less on hard to copy, so a rival could match ${one ? "it" : "them"} within a release or two: do not count on ${one ? "it" : "them"} to hold an edge.`;
    }
  }
  return { text, tone };
}

function watchList(r) {
  const out = [
    "The checker reads words, not ideas. A page can pass every check and still name the wrong challenge, so test the diagnosis on the people closest to customers.",
    "Read the actions together: each should make the others more useful. Rumelt calls them coherent because they are coordinated, not a list of separate good ideas.",
  ];
  out.push(
    r.doc.sections.not?.items.length
      ? 'Each "We will not" line should cost something: a segment, a channel or a feature that someone in the room wanted.'
      : 'A good "We will not" line names something a sensible rival might do. Write two before you share the page.'
  );
  if (r.bets.length) {
    out.push("The 1 to 5 scores are this tool's way to compare bets. Gibson Biddle's model is the question behind them: does the bet delight customers in hard-to-copy, margin-enhancing ways?");
    out.push("Hard to copy means an advantage a rival cannot buy quickly. Biddle lists brand, network effects, unique technology, economies of scale, switching costs, counter positioning, a captured resource and process power.");
  }
  return out;
}

export function render(r) {
  const tone = r.score >= 85 ? "ok" : r.score >= 60 ? "warn" : "bad";
  const stats = statRow([
    { k: "Score", v: fmt(r.score), sub: "out of 100", tone },
    { k: "Must fix", v: fmt(r.bad), sub: r.bad === 1 ? "finding" : "findings", tone: r.bad ? "bad" : "ok" },
    { k: "Worth a look", v: fmt(r.warn), sub: r.warn === 1 ? "finding" : "findings", tone: r.warn ? "warn" : "" },
    { k: "Parts present", v: `${fmt(r.present.length)} of 4`, sub: r.doc.bets?.length ? `plus ${plural(r.doc.bets.length, "bet", "bets")}` : "bets are optional" },
  ]);

  const list = r.findings.length
    ? rows(r.findings)
        .map((group) => {
          const f0 = group[0];
          const sev = group.some((f) => f.severity === "bad") ? "bad" : "warn";
          const where = f0.n == null ? `Not on the page${f0.section ? `: ${titleOf(f0.section)}` : ""}` : `Line ${fmt(f0.n)}${f0.section ? `, ${titleOf(f0.section)}` : ""}`;
          const spans = group.flatMap((f) => f.spans);
          return `<div class="plint-row is-${sev}">
            <span class="sp-where">${esc(where)}</span>
            ${f0.text ? `<q>${marked(f0.text, spans)}</q>` : ""}
            <ul>${group.map((f) => `<li><b>${esc(stop(f.label))}</b> ${esc(f.message)}</li>`).join("")}</ul>
            ${group.map((f) => `<p class="fix">${esc(f.fix)}</p>`).join("")}
          </div>`;
        })
        .join("")
    : `<div class="plint-row is-ok"><q>No findings.</q><ul><li>Every check passed. The page has all four parts, a cause, a policy that is not a number, actions that follow from it and real trade-offs.</li></ul></div>`;

  const betTable = r.bets.length
    ? `<figure class="pfig sp-dhm">
        <h4 class="sp-h">Bets, by DHM total</h4>
        ${table(
          ["Bet", "Delight", "Hard to copy", "Margin", "Total"],
          r.bets.map((b, i) => ({ cls: i === 0 ? "is-top" : b.h <= 2 ? "is-muted" : "", cells: [esc(b.name), fmt(b.d), fmt(b.h), fmt(b.m), `${fmt(b.total)} of 15`] })),
          { cls: "sp-dhm-t", align: ["", "r", "r", "r", "r"] }
        )}
        <figcaption>Each score runs from 1 (weak) to 5 (strong); the total is their sum. Greyed rows score 2 or less on hard to copy.</figcaption>
      </figure>`
    : "";

  const v = verdictText(r);
  const how = `<details class="sp-how">
      <summary>How the score is worked out</summary>
      <p>Start at 100. Each finding takes off its points, and no check takes off more than its limit. Skipped headings and unscored bets cost nothing.</p>
      ${table(
        ["Check", "Each", "Limit", "This page"],
        r.deductions.filter((d) => d.cost > 0).map((d) => ({ cls: d.points ? "" : "is-muted", cells: [esc(d.label), fmt(d.cost), fmt(d.cap), d.points ? `-${fmt(d.points)}` : "0"] })),
        { align: ["", "r", "r", "r"] }
      )}
    </details>`;

  return `
    ${stats}
    <div class="sp-findings">
      <h4 class="sp-h">${r.findings.length ? `Findings, in page order (${fmt(r.findings.length)})` : "Findings"}</h4>
      <div class="plint">${list}</div>
    </div>
    ${betTable}
    ${verdict(esc(v.text), v.tone, "The read")}
    ${notes(watchList(r).map(esc))}
    ${how}`;
}

/** The page as clean Markdown: canonical headings in order, one bullet style, bets ranked. */
export function cleanPage(doc) {
  const out = [];
  if (doc.intro?.length) out.push(...doc.intro.map((i) => i.text), "");
  for (const s of SECTIONS) {
    const sec = doc.sections[s.key];
    if (!sec) continue;
    out.push(`# ${s.title}`);
    if (s.key === "bets") {
      const ranked = rankBets(doc.bets || []);
      for (const b of ranked) out.push(`- ${b.name} | delight ${fmt(b.d)} | hard to copy ${fmt(b.h)} | margin ${fmt(b.m)} | total ${fmt(b.total)}`);
      for (const b of (doc.bets || []).filter((x) => !x.ok)) out.push(`- ${sec.items.find((i) => i.n === b.n)?.text || b.name}`);
    } else if (s.list) {
      for (const it of sec.items) out.push(`- ${it.text}`);
    } else {
      const paras = [];
      for (const it of sec.items) (paras[it.para] ||= []).push(it.text);
      out.push(paras.filter(Boolean).map((p) => p.join(" ")).join("\n\n"));
    }
    out.push("");
  }
  for (const u of doc.unknown || []) {
    out.push(`# ${u.title}`, ...u.items.map((i) => i.text), "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function summary(r) {
  const lines = [cleanPage(r.doc), "", "---", "", `Strategy check: ${fmt(r.score)} out of 100. ${plural(r.bad, "must-fix finding", "must-fix findings")}, ${plural(r.warn, "worth a look", "worth a look")}.`];
  for (const f of r.findings) {
    const where = f.n == null ? (f.section ? titleOf(f.section) : "the page") : `line ${f.n}${f.section ? `, ${titleOf(f.section)}` : ""}`;
    lines.push(`- ${f.severity === "bad" ? "Must fix" : "Worth a look"} (${where}). ${stop(f.label)} ${f.message} Try: ${f.fix}`);
  }
  if (!r.findings.length) lines.push("- No findings: every check passed.");
  lines.push("", `The read: ${verdictText(r).text}`, "", "Made with the strategy checker play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* ------------------------------------------------------------- mount */

export const TEMPLATE = {
  name: "strategy-template.md",
  text: `> A one-page strategy in Richard Rumelt's shape. Lines that start with > are notes to you; the checker skips them.
# Diagnosis
> What is in the way, and why? Two or three sentences, with a "because" in them.

# Guiding policy
> How you will deal with that, in one or two sentences. A number is a goal, not a policy.

# Coherent actions
> Three to five things you will do, each starting with a verb, that only make sense together.
-

# We will not
> Two or three things a sensible team might do, that you are choosing not to.
-

# Bets
> Optional. Score each bet from 1 to 5 for delight, hard to copy and margin.
- Your first bet | delight 3 | hard to copy 3 | margin 3`,
};

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  return compute(parse(d.text || ""));
}

export function mount(root) {
  return mountWorkbench(root, {
    data: pageData(root),
    inputLabel: "Your strategy page",
    inputHelp:
      "Start each part on a heading line: # Diagnosis, # Guiding policy, # Coherent actions, # We will not, and # Bets if you score bets. One action or trade-off per line. Lines that start with > are notes and are skipped.",
    template: TEMPLATE,
    rows: 20,
    ownBrief: "Paste your own strategy page, or start from the template: four parts, each under its own # heading.",
    parse,
    compute,
    render,
    summary,
  });
}

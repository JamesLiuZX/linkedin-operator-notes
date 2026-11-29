// hub/src/js/plays/strategy-page.js
//
// Play: write a strategy that makes choices. The reader pastes a one-page
// strategy in Richard Rumelt's shape (a diagnosis, a guiding policy and
// coherent actions) plus the trade-offs it accepts, and a checker reads it line
// by line for the marks his hallmarks of bad strategy leave in the wording:
// fluff, failing to face the challenge, goals dressed up as strategy, and bad
// strategic objectives. Optional bets are compared on Gibson Biddle's three
// DHM parts, scored by the writer on this tool's own 1 to 5 scale.
//
// Every check is a row of data in RULES: where it looks, what it looks for, how
// serious it is, what it costs the score and what to write instead. The checks
// read words, not ideas, so the copy presents each finding as a question to
// answer. The same page always gets the same findings, and the tests in
// strategy-page.test.mjs pin them.

import { mountWorkbench, pageData, statRow, verdict, notes, table, fmt, esc } from "./_lib.js";

/* ------------------------------------------------------------ the page */

/** The parts of a strategy page, in the order the cleaned page prints them. */
export const SECTIONS = [
  { key: "diagnosis", title: "Diagnosis", required: true, list: false, aliases: ["diagnosis", "challenge", "the challenge", "problem", "situation", "what is in the way", "what's in the way"] },
  { key: "policy", title: "Guiding policy", required: true, list: false, aliases: ["guiding policy", "policy", "approach", "our approach"] },
  { key: "actions", title: "Coherent actions", required: true, list: true, aliases: ["coherent actions", "actions", "coordinated actions", "what we will do", "we will"] },
  { key: "not", title: "We will not", required: true, list: true, aliases: ["we will not", "we won't", "we wont", "we will not do", "we won't do", "won't do", "what we will not do", "what we won't do", "not doing", "trade-offs", "tradeoffs", "non-goals", "what we say no to"] },
  { key: "bets", title: "Bets", required: false, list: true, aliases: ["bets", "dhm bets", "dhm", "big bets", "our bets"] },
  // Read and kept, never checked: the place for the numbers a policy should not carry.
  { key: "goals", title: "Goals", required: false, list: true, aliases: ["goals", "goal", "objectives", "targets", "measures", "success measures", "measures of success", "metrics", "okrs"] },
];

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z' -]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|our) /, "");

const sectionFor = (title) => {
  const t = norm(title);
  return SECTIONS.find((s) => s.aliases.some((a) => norm(a) === t)) || null;
};

/** Splits prose into sentences, keeping each one's place in the line. A full stop inside a number does not end one. */
function sentences(text) {
  const out = [];
  const re = /(?:[^.!?]|\.(?=\d))+(?:[.!?]+|$)/g;
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const s = raw.trim();
    if (s) out.push({ text: s, at: m.index + lead });
  }
  return out;
}

/** Every place a pattern matches, as [start, end] pairs. */
function spansOf(re, text, offset = 0) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  return [...text.matchAll(g)].map((m) => [offset + m.index, offset + m.index + m[0].length]);
}

const allSpans = (patterns, text, offset = 0) => patterns.flatMap((re) => spansOf(re, text, offset));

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
  { word: "customer-focused", re: /\bcustomer[- ]focused\b|\bcustomer-(?:first|led)\b/i, instead: "name the customer and what they get" },
  // "Innovation" is fluff in "growth through innovation", not in "an innovation budget".
  { word: "innovative", re: /\binnovat(?:ive|e|es|ing)\b|\binnovations?\b(?! (?:labs?|budgets?|teams?|funds?|hubs?|days?|sprints?|weeks?|centres?|centers?|programmes?|programs?|awards?))/i, instead: "say what is new, and to whom" },
  { word: "seamless", re: /\bseamless(?:ly)?\b/i, instead: "name the step you remove" },
  { word: "frictionless", re: /\bfrictionless\b/i, instead: "name the step you remove" },
  { word: "empower", re: /\bempower(?:s|ed|ing|ment)?\b/i, instead: "say what people can do that they could not before" },
  { word: "unleash", re: /\bunleash(?:es|ed|ing)?\b/i, instead: "say what people will do" },
  { word: "holistic", re: /\bholistic(?:ally)?\b/i, instead: "list the parts you mean" },
  { word: "cutting-edge", re: /\b(?:cutting|leading|bleeding)[- ]edge\b/i, instead: "name the technique" },
  { word: "state-of-the-art", re: /\bstate[- ]of[- ]the[- ]art\b/i, instead: "name the technique" },
  { word: "robust", re: /\brobust\b/i, instead: "say what it holds up against" },
  { word: "next-generation", re: /\bnext[- ]gen(?:eration)?\b/i, instead: "say what changes for the customer" },
  { word: "game-changing", re: /\bgame[- ]chang(?:ing|er|ers)\b/i, instead: "say what the customer does differently" },
  { word: "scalable solution", re: /\bscalable (?:solution|platform|approach|architecture)s?\b/i, instead: "say to what size, and what breaks first" },
  // "Unlock editing for a guest" is a feature; "unlock value" is fluff.
  { word: "unlock", re: /\bunlock(?:s|ed|ing)? (?:value|growth|potential|the power|(?:new )?opportunit(?:y|ies)|insights?)\b/i, instead: "say what becomes possible, for whom" },
  { word: "transformational", re: /\b(?:transformative|transformational|digital transformation)\b/i, instead: "say what changes, from what to what" },
  { word: "industry-leading", re: /\b(?:industry|market)[- ]leading\b/i, instead: "name the measure and the rival" },
  // "End-to-end encryption" and "end-to-end tests" are precise.
  { word: "end-to-end", re: /\bend[- ]to[- ]end\b(?! (?:encrypt|test))/i, instead: "name where it starts and where it ends" },
  { word: "drive value", re: /\b(?:drive|deliver|create|add|unlock) (?:more )?value\b/i, instead: "say whose value, and how you would see it" },
  { word: "move the needle", re: /\bmove the needle\b/i, instead: "say which number moves, and by how much" },
  { word: "best practice", re: /\bbest practices?\b/i, instead: "say which practice, and where it comes from" },
  { word: "one-stop shop", re: /\bone[- ]stop[- ]shop\b/i, instead: "list what it replaces" },
  { word: "paradigm shift", re: /\bparadigm(?: shift)?\b/i, instead: "say what changes" },
  { word: "disruptive", re: /\b(?:disruptive|disruptor|disrupt the)\b/i, instead: "say who loses, and why" },
  { word: "supercharge", re: /\bsupercharg(?:e|es|ed|ing)\b/i, instead: "say how much faster or bigger" },
  { word: "operational excellence", re: /\b(?:operational|commercial) excellence\b/i, instead: "name the process and the number it moves" },
  { word: "data-driven", re: /\bdata[- ]driven\b/i, instead: "name the data and the decision it changes" },
  { word: "mission-critical", re: /\bmission[- ]critical\b/i, instead: "say what breaks without it" },
  { word: "omnichannel", re: /\bomni[- ]?channel\b/i, instead: "name the channels" },
  { word: "win-win", re: /\bwin[- ]win\b/i, instead: "say what each side gets" },
  { word: "of choice", re: /\b(?:platform|partner|provider|brand|destination|tool|app|employer|supplier) of choice\b/i, instead: "say who chooses you, over what, and why" },
  { word: "exceed expectations", re: /\bexceed(?:s|ed|ing)? (?:(?:our |the |their |customer |user |client )?)expectations\b/i, instead: "say which expectation, and what you will do about it" },
  { word: "next level", re: /\bto the next level\b/i, instead: "say what changes, and how you would see it" },
  { word: "every touchpoint", re: /\b(?:every|each|all) touch ?points?\b/i, instead: "name the step and what changes in it" },
  {
    word: "great experience",
    re: /\b(?:great|amazing|exceptional|outstanding|superior|delightful|intuitive)(?:,? (?:and )?(?:great|amazing|exceptional|outstanding|superior|delightful|intuitive|simple|easy))* (?:customer |user |shopping |product |digital )?experiences?\b/i,
    instead: "name the moment and what changes in it",
  },
];

// A diagnosis explains, so it gives a reason. These are the words that give one.
const CAUSE = new RegExp(
  [
    /\b(?:because|caus(?:e|es|ed|ing)|root cause|due to|owing to|driven by|as a result|the reason|(?:that|this|which) is why|that's why|leads? to|led to|comes? from|results? (?:from|in)|stems? from|thanks to|therefore|hence|(?:which|this|that) means|means that)\b/.source,
    // "so" gives a reason after a comma or "and", or before the clause it explains; not in "so far", "so is", "and so on".
    /(?:[,;:]\s*(?:and\s+)?|\band\s+)so\s+(?!(?:far|on|forth|much|many|few|well|too|is|are|do|does|did|was|were|has|have|had)\b)/.source,
    /(?<!\b(?:even|or|not|and)\s)\bso\s+(?=(?:the|a|an|our|their|its|most|every|each|no|nobody|nothing|none|we|they|it|he|she|you|people|customers|users|teams|shoppers|hosts|admins|buyers|drivers|agencies|students|half|only)\b)/.source,
    // "as" after a comma, or before a clause about who or what: "as nothing in the app remembers it".
    /[,;]\s*as\s+(?!(?:well|a result|far|long|soon|much|many|of|for|part|such|if|though|usual|before|ever|always|expected|planned|the (?:default|main|first|only|standard))\b)/.source,
    /(?<!\b(?:such|well|same|just|known|seen|used|treated|act|acts|serve|serves|so)\s)\bas\s+(?=(?:every|each|nothing|nobody|no one|most|few|shoppers|customers|users|teams|hosts|admins|buyers|drivers|agencies|people|they|we)\b)/.source,
    // "since" gives a reason unless it starts a time: "since March", "since 2024", "since we launched".
    /\bsince\s+(?!(?:then|last|early|late|launch|launching|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|spring|summer|autumn|winter|christmas|q[1-4]|h[12])\b|\d|the\s+(?:\d|(?:launch|relaunch|start|end|beginning|spring|summer|autumn|winter|new year|pandemic)\b)|(?:we|they|it)\s+(?:launched|started|began|moved|changed|raised|cut|switched|opened)\b)/.source,
    // A moment that explains: "students drop out in week two, when the first graded task arrives".
    /[,;:]\s*when\s+(?:the|a|an|their|our|its|they|we|it|customers|users|teams|shoppers|hosts|admins|buyers|a slot|every)\b/.source,
    /,\s*which\s+(?:pushes|leads|makes|forces|drives|stops|costs|adds|sends|turns|leaves|hurts|blocks|explains|puts|lets|gives|means)\b/.source,
    /\b(?:stops?|stopping|prevents?|preventing|blocks?|blocking)\s+(?:\S+\s+){1,4}?from\b/.source,
    /(?:^|[.!?]\s+)without\b[^,.;!?]{1,80},/.source,
  ].join("|"),
  "i"
);
// "So we must move faster" urges, it does not explain.
const EXHORT = /\bso (?:we|you|the team|everyone|the company|the business) (?:must|should|will|need to|needs to|have to|has to)\b/gi;

// Numbers and dates that can make a sentence a target.
const NUMBER = [
  /\d+(?:\.\d+)?\s?(?:%|percent\b|per cent\b)/i,
  /[$£€]\s?\d[\d,.]*\s?(?:k|m|bn|million|billion)?\b/i,
  /\b\d[\d,.]*\s?(?:k|m|bn|million|billion)\b/i,
  /\b\d+(?:\.\d+)?\s?x\b/i,
  /\b(?:a|one|two|three|four|five|ten|half a) (?:thousand|million|billion)\b/i,
  /\b\d+(?:\.\d+)?\s?(?:points?|pts|pp)\b/i,
  /\bby (?:the end of |the start of |end of )?(?:q[1-4]|h[12]|(?:19|20)\d\d|next year|this year|the year|year[- ]end|next quarter|this quarter|(?:january|february|march|april|may|june|july|august|september|october|november|december)(?: (?:19|20)\d\d)?)\b/i,
];

// Verbs that state a result. "Double down on" is not one.
const RESULT_VERB =
  "grow|grows|growing|rise|rises|rising|increase|increases|increasing|double(?!\\s+down)|doubles|doubling|triple|triples|tripling|quadruple|reach|reaches|reaching|hit|hits|hitting|achieve|achieves|achieving|boost|boosts|boosting|maximi[sz]e|maximi[sz]es|maximi[sz]ing|accelerate|accelerates|accelerating|gain|gains|capture|captures|get to|gets to|dominate|dominates|cut|cuts|reduce|reduces|reducing|lower|lowers|halve|halves|raise|raises|lift|lifts|improve|improves|improving|drive|drives|driving|deliver|delivers|win|wins|beat|beats";
const RESULT = new RegExp(`\\b(?:${RESULT_VERB})\\b`, "gi");
// The same verbs when a "must", "need to" or "will" puts them in the future: "orders must grow".
const MODAL_RESULT = new RegExp(
  `\\b(?:must|should|shall|will|(?:need|needs|have|has|want|wants|aim|aims|plan|plans|intend|intends|hope|hopes|expect|expects|is going|are going|is|are|expects? \\w+|asks? \\w+)\\s+to)\\s+(?:\\w+ly\\s+)?(?:${RESULT_VERB})\\b`,
  "gi"
);

const LEAD_RESULT = new RegExp(`^(?:${RESULT_VERB})\\b`, "i");
const MODAL = /\b(?:must|should|shall|will|need(?:s)? to|ha(?:ve|s) to|want(?:s)? to|aim(?:s)? to|plan(?:s)? to|intend(?:s)? to)\b/i;

// The results a target names. "Win repeat shoppers" names people; "win market share" names a result.
const OUTCOME =
  /\b(?:revenue|revenues|sales|bookings|orders|order (?:volume|value|frequency)|basket size|aov|gmv|arr|mrr|growth|retention|churn|conversion|conversions|activation|engagement|adoption|usage|nps|csat|users|customers|subscribers|members|sign-?ups|installs|downloads|traffic|deals|market share|share of (?:wallet|voice|spend)|profits?|profitability|margins?|ebitda|break-?even|valuation|ltv|cac|dau|mau|wau|(?:active|paying) (?:users|teams|customers|accounts|members))\b/i;
// What a lever moves is a choice, not a result: "increase prices", "cut spend".
const LEVER = /\b(?:prices?|pricing|discounts?|fees?|spend|spending|budgets?|investment|headcount|hiring|ads|advertising)\b/i;
// "Take weekly orders from 40,000 to 50,000": a result moved from one number to another.
const FROM_TO = /\bfrom\s+[$£€]?\d[\d,.]*\s?(?:%|k|m|bn)?\s+to\s+[$£€]?\d[\d,.]*\s?(?:%|k|m|bn)?/i;

// Where the thing a verb acts on ends, so "grow through accountants" names no result.
const OBJECT_END = /[,;:.!?](?!\d)|\b(?:by\s+[a-z]+ing|through|via|using|with|without|instead|rather|not|only|while|when|where|whereas|because|so|but|and|or|until|unless|if|before|after)\b/i;

/**
 * What the verb that ends at `end` acts on: its next six words, cut where a
 * "how" starts. Returns the numbers in it when it names a result or a number,
 * else null: "grow weekly orders 25%" names one, "increase prices" and "grow
 * through accountants" do not.
 */
function resultAfter(text, end, offset) {
  const rest = text.slice(end);
  const cut = rest.search(OBJECT_END);
  const words = [...(cut < 0 ? rest : rest.slice(0, cut)).matchAll(/\S+/g)].slice(0, 6);
  if (!words.length) return null;
  const last = words.at(-1);
  const obj = rest.slice(0, last.index + last[0].length);
  const lever = LEVER.exec(obj);
  const outcome = OUTCOME.exec(obj);
  if (lever && (!outcome || lever.index < outcome.index)) return null;
  const numbers = allSpans(NUMBER, obj, offset + end);
  return outcome || numbers.length ? numbers : null;
}

// A position you want to hold, not a way to get there.
const POSITION = [
  /\bbecom(?:e|es|ing) (?:the|a|an|our)\b/i,
  /\b(?:be|remain|stay)\s+(?:the|a|an)\s+(?:(?:clear|undisputed|obvious)\s+)?(?:leading|leader|best|biggest|largest|first|number one|no\.? ?1|#1|go-to|default|top|dominant|preferred|favourite|favorite|market leader|category leader|(?:platform|partner|provider|brand|app|tool) of choice)\b/i,
  /\b(?:be|become|remain|stay)\s+the\s+most\b/i,
  /\b(?:lead|win|dominate|own|conquer)\s+(?:the|our|this|its|every)\s+(?:\w+\s+)?(?:market|category|space|industry|sector)\b/i,
  /\b(?:top|number one|first|main|biggest) priority\b/i,
];

// Goal statements: "our goal is", "the aim is to", "we need to grow".
const GOAL_FRAMES = [
  /\bour (?:goal|target|ambition|aim|objective|mission|vision)s?\b(?:\s+(?:for|this|in|over|by)\b[^.!?,;:]{0,30}?)?\s+(?:is|are)\b/i,
  /\b(?:the|my|our main|the main|this year's) (?:goal|target|aim|ambition|objective|plan) (?:is|was) to\b/i,
  /\b(?:we are|we're|i am|i'm) (?:aiming|targeting|shooting) (?:for|to|at)\b/i,
  /\b(?:expects?|expected|wants?|asks?|asked|needs?) (?:us|the team|the business|the company) to (?:grow|increase|double|triple|hit|reach|achieve|deliver|become)\b/i,
  /\bwe need (?:[$£€]?\d|more (?:revenue|sales|orders|users|customers|growth))/i,
];
const WE_FRAME =
  /\b(?:we|i|the team|the company|the business|the group)\s+(?:(?:need|needs|want|wants|have|has|aim|aims|aspire|aspires|plan|plans|hope|hopes|intend|intends|expect|expects|are going|is going)\s+to|must|should|will|shall)\s+(?:grow|increase|double|triple|quadruple|achieve|become|get to|hit|lead|beat|dominate|be (?:the|a|an)\s+(?:leading|leader|best|biggest|largest|first|number one|#1|go-to|default|top|dominant|market leader|category leader)|be the most)\b/i;

// A sentence that says how, or what it gives up.
const MEANS =
  /\b(?:by\s+(?!(?:spring|morning|evening|nothing|something|anything|everything)\b)[a-z]+ing|through|via|using|instead of|rather than|not\s+(?:on|through|by|with|in|for|to|from|as)|(?<!\b(?:the|an?)\s)only|(?:before|until)\s+[a-z]+ing|and (?:leave|stop|drop|turn down|say no|buy no|spend nothing|keep|charge nothing)|nothing (?:on|else))\b/i;

/**
 * Where a sentence states a target: a goal frame, a position, or a result verb
 * acting on a result or a number. `modal` asks for the verb to be put in the
 * future ("must grow"), as a diagnosis reports what is, and a target says what
 * should be.
 */
function targetIn(s, { modal }) {
  const frames = [...allSpans(GOAL_FRAMES, s.text, s.at), ...spansOf(WE_FRAME, s.text, s.at)];
  const position = allSpans(POSITION, s.text, s.at);
  const verbs = [];
  const numbers = [];
  const hit = (start, end) => {
    const nums = resultAfter(s.text, end, s.at);
    if (!nums) return;
    verbs.push([s.at + start, s.at + end]);
    numbers.push(...nums);
  };
  const re = new RegExp(modal ? MODAL_RESULT.source : RESULT.source, "gi");
  let m;
  while ((m = re.exec(s.text))) hit(m.index, m.index + m[0].length);
  if (modal) {
    // A diagnosis line that opens with the verb is an order, not a report: "Grow orders 25%."
    const lead = LEAD_RESULT.exec(s.text);
    if (lead) hit(0, lead[0].length);
    // A position is a target only when it is wanted: "we must become the number one app", not "rivals have become the default".
    if (!MODAL.test(s.text)) position.length = 0;
  }
  if (!modal && OUTCOME.test(s.text)) numbers.push(...spansOf(FROM_TO, s.text, s.at));
  return { frames, position, verbs, numbers, means: MEANS.test(s.text) };
}

// Verbs that name an area to work on, not a change anyone could ship.
const VAGUE =
  /^(improv(?:e|ing)|optimi[sz](?:e|ing)|enhanc(?:e|ing)|boost(?:ing)?|strengthen(?:ing)?|maximi[sz](?:e|ing)|explor(?:e|ing)|investigat(?:e|ing)|look(?:ing)? into|consider(?:ing)?|rethink(?:ing)?|focus(?:ing)? on|doubl(?:e|ing) down on|invest(?:ing)? in|work(?:ing)? on|continu(?:e|ing) to|driv(?:e|ing)|leverag(?:e|ing)|ensur(?:e|ing)|streamlin(?:e|ing)|foster(?:ing)?|embrac(?:e|ing)|accelerat(?:e|ing)|elevat(?:e|ing)|revamp(?:ing)?|moderni[sz](?:e|ing)|increas(?:e|ing)|grow(?:ing)?|get closer to|be(?:come)? more)\b[\s,:]*(.*)$/i;
// Words in an action that say how, so it is no longer vague: a means, or a count of the change.
const HOW =
  /\b(?:by|so that|using|through|via|until|instead of|with|from\s+\S+.*\bto)\b|\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|a single|half an?)\s+(?:days?|weeks?|months?|minutes?|hours?|seconds?|steps?|screens?|clicks?|taps?|seats?|fields?|pages?|stores?|cities)\b/i;

// First words that are never a verb: articles, owners, comparatives, nouns of the trade.
const NOT_VERB = new Set(
  ("the a an our my your their its this that these those each every all some any more most less fewer better best greater bigger higher faster stronger " +
    "smarter new next key core main top overall total global digital mobile data customer customers user users team teams product products markets growth " +
    "revenue sales brand culture people quality excellence world best-in-class world-class next-generation cutting-edge seamless robust scalable holistic innovative " +
    "strategic operational premium personal social ai partnerships partnership loyalty omnichannel continuous ongoing excellent great pricing onboarding " +
    "marketing branding roadmap platform infrastructure content community ecosystem enterprise international self-serve").split(" ")
);

// Common verbs an action can start with, so an unusual-looking first word is not flagged by mistake.
const VERBS = new Set(
  ("add adopt advance allow answer apply approve archive ask assign attach audit automate balance ban batch bill block book borrow bring build bundle buy call " +
    "cancel cap capture carry catch change charge check choose cite clarify clean close coach collect combine commission commit compare compete complete confirm " +
    "connect consolidate contact convert copy correct count cover create credit curate cut cycle deal decide default define delay delete deliver demo deploy " +
    "deprecate design detect develop digest disable discount display distribute divide document double draft drop earn edit eliminate email embed enable end " +
    "enforce enter equip escalate establish estimate evaluate exclude exit expand experiment explain export expose extend fail feed fill filter finance find " +
    "finish fix flag focus follow force forecast form freeze fund gate gather generate give grant group guarantee guide halve hand handle harvest help hide " +
    "highlight hire hold host hunt identify implement import include index inform ingest inspect install instrument integrate interview introduce invest invite " +
    "isolate issue iterate join keep kill label launch lead learn lend let license lift limit link list load lock log lower maintain make manage map mark " +
    "match measure meet mention mentor merge migrate minimise minimize mirror model monitor move name negotiate notify offer onboard open operate order " +
    "outsource own pack package pair partition partner patch pause pay perform permit pick pilot pin place plan play plug poll position post prefill prepare " +
    "present prevent preview price print probe process produce prompt promote propose protect prototype prove provide publish pull purchase push put qualify " +
    "quantify question queue quote raise rank rate read rebuild recommend record recover recruit redesign redirect reduce refine refresh refund register " +
    "release relaunch remind remove rename render renew reorder repair repeat replace report reprice request require research reserve reset resolve restore " +
    "restrict restructure retain retire return reuse reveal review revise reward rework rewrite roll rotate route run sample save scale schedule scope score " +
    "screen search secure seed segment select sell send separate sequence serve set settle shape share shift ship shorten show shrink shut sign signal " +
    "simplify size skip slow solve sort source speed spend split sponsor staff stage standardise standardize start state steer stock stop store structure " +
    "study submit subscribe subsidise succeed suggest summarise sunset supply support surface survey suspend swap switch sync tag tailor take talk tap target " +
    "teach tell test tie tighten time track trade train translate trial trim try tune turn unblock unbundle undo unify update upgrade upsell use validate " +
    "verify vet waive wait warn watch win wire withdraw work wrap write increase decrease triple reach grow").split(" ")
);
// "Market the starter plan" is an action; "Market expansion" is a topic.
const VERB_IF_OBJECT = new Set(["market"]);
const DETERMINER = /^(?:the|a|an|our|my|your|their|its|this|that|these|those|every|each|all|both|one|two|three|it|them)$/i;

const LABEL = /^(?:(?:q[1-4]|h[12]|now|next|later|then|first|second|third|step \d+|phase \d+)\s*(?:[:.)]|-(?=\s))\s*)/i;
const WE_WILL = /^(?:we\s+(?:will|shall|must|are going to)|we'll|will|to)\s+/i;

/**
 * What kind of line an action is: "target" (a result with a number, not a
 * change), "vague" (a verb that names an area, with no how), "noverb" (a topic,
 * not an action) or null (fine).
 */
export function actionShape(text) {
  const t = String(text).trim().replace(LABEL, "").replace(WE_WILL, "");
  const lead = LEAD_RESULT.exec(t) || /^(?:improv(?:e|ing)|optimi[sz]e|enhanc(?:e|ing))\b/i.exec(t);
  if (lead) {
    const rest = t.slice(lead[0].length);
    if (OUTCOME.test(rest) && (/\d/.test(rest) || NUMBER.some((re) => re.test(rest)))) return { kind: "target", line: t.replace(/[.;]+$/, "") };
  }
  const v = VAGUE.exec(t);
  if (v) {
    const rest = v[2].replace(/[.;]+$/, "").trim();
    const n = rest ? rest.split(/\s+/).length : 0;
    if (!rest || (n <= 6 && !HOW.test(rest))) return { kind: "vague", verb: v[1].toLowerCase(), object: rest };
    return null;
  }
  const words = t.split(/\s+/);
  const first = (words[0] || "").toLowerCase().replace(/[^a-z'-]/g, "");
  const head = first.split("-")[0];
  if (!first || VERBS.has(first) || VERBS.has(head)) return null;
  if (VERB_IF_OBJECT.has(first) && DETERMINER.test(words[1] || "")) return null;
  if (NOT_VERB.has(first) || NOT_VERB.has(head) || VERB_IF_OBJECT.has(first)) return { kind: "noverb", first };
  if (/(?:tion|sion|ment|ness|ity|ance|ence|ship|ism|ics|ful|ous|less|able|ible|est)$/.test(first)) return { kind: "noverb", first };
  if (/ed$/.test(first) && first.length > 4) return { kind: "noverb", first };
  return null;
}

// Things nobody would do anyway, so ruling them out costs nothing.
const NON_CHOICE =
  /\b(?:compromise on (?:quality|safety|security|trust)|cut corners|lose (?:sight|focus|track|our way|customers)|ignore (?:our |the )?(?:customers?|users?|feedback)|neglect (?:our |the )?(?:customers?|users?|quality)|waste (?:time|money|resources)|be complacent|forget (?:about )?(?:our |the )?(?:customers?|users?)|sacrifice (?:quality|safety|trust)|stop listening|break the law|let (?:our |the )?(?:customers?|users?) down|let quality slip|be (?:lazy|sloppy)|rest on our|ship bugs|do (?:bad|poor|sloppy) work|lower (?:our|the) (?:standards|bar)|build (?:features|things|products) (?:nobody|no one) (?:wants|needs|uses)|do anything (?:unethical|illegal|that (?:does not|doesn't) fit)|spam (?:our |the )?(?:customers?|users?)|make (?:our |the )?(?:customers?|users?) unhappy|over-?promise|fall behind|disappoint (?:our |the )?(?:customers?|users?|clients?)|lose our (?:edge|way|lead))\b/i;

/* --------------------------------------------------------------- bets */

const SCORE_KEYS = [
  ["d", "delight", /^(?:delight|delights|d)$/i],
  ["h", "hard to copy", /^(?:hard[\s-]*to[\s-]*copy|hard|h|moat)$/i],
  ["m", "margin", /^(?:margin(?:[\s-]*enhancing)?|m)$/i],
];
const SCORE = /^(-?\d+(?:\.\d+)?)\s*(?:\/\s*5)?$/;
const quoted = (xs) => listOf(xs.map((x) => `"${x}"`));

/** One bet line: "Name | delight 4 | hard to copy 2 | margin 3", or "Name | 4 | 2 | 3". */
export function parseBet(text) {
  const cells = String(text).split("|").map((s) => s.trim());
  const name = cells.shift() || "";
  const bet = { name, d: NaN, h: NaN, m: NaN };
  const loose = [];
  const unknown = [];
  const unread = [];
  for (const p of cells.filter(Boolean)) {
    const bare = SCORE.exec(p);
    if (bare) {
      loose.push(Number(bare[1]));
      continue;
    }
    const lab = /^[a-z][a-z\s-]*/i.exec(p);
    const label = lab ? lab[0].replace(/[\s-]+$/, "") : "";
    const value = lab ? p.slice(lab[0].length).replace(/^[\s:=]+/, "").trim() : p;
    const key = SCORE_KEYS.find(([, , re]) => re.test(label));
    // A pasted-back cleaned page carries "total 9": the checker adds the scores itself.
    if (/^total$/i.test(label) && SCORE.test(value)) continue;
    if (!key) unknown.push(p);
    else if (!SCORE.test(value)) unread.push([key[1], value]);
    else bet[key[0]] = Number(SCORE.exec(value)[1]);
  }
  for (const [k] of SCORE_KEYS) if (!Number.isFinite(bet[k]) && loose.length) bet[k] = loose.shift();
  const missing = SCORE_KEYS.filter(([k]) => !Number.isFinite(bet[k])).map(([, label]) => label);
  const frac = SCORE_KEYS.filter(([k]) => Number.isFinite(bet[k]) && !Number.isInteger(bet[k]));
  const wild = SCORE_KEYS.filter(([k]) => Number.isFinite(bet[k]) && (bet[k] < 1 || bet[k] > 5));
  if (!name || SCORE.test(name)) bet.problem = "This bet has no name before the first |.";
  else if (unknown.length) bet.problem = `I cannot read ${quoted(unknown)} as a score, so this bet cannot be compared.`;
  else if (unread.length) bet.problem = `The ${unread.map(([label, v]) => `${label} score${v ? ` "${v}"` : ""}`).join(" and ")} ${unread.length > 1 ? "are not numbers" : "is not a number"} from 1 to 5.`;
  else if (loose.length) bet.problem = "This bet has more than three scores, so it cannot be compared.";
  else if (missing.length) bet.problem = `This bet has no ${listOf(missing, "or")} score, so it cannot be compared.`;
  else if (frac.length) bet.problem = `Scores are whole numbers from 1 to 5, and ${frac.map(([k, label]) => `${label} is ${fmt(bet[k], 2).replace(/\.?0+$/, "")}`).join(", ")}.`;
  else if (wild.length) bet.problem = `Scores run from 1 to 5, and ${wild.map(([k, label]) => `${label} is ${fmt(bet[k])}`).join(", ")}.`;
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
    what: ["the diagnosis", "is missing"],
    message: (empty) => `${empty ? "The diagnosis is empty" : "There is no diagnosis"}. Without one, nobody can tell which problem the rest of the page solves.`,
    fix: "Add # Diagnosis: what is in the way, and why, in two or three sentences.",
  },
  policy: {
    what: ["the guiding policy", "is missing"],
    message: (empty) => `${empty ? "The guiding policy is empty" : "There is no guiding policy"}, so the actions have nothing to follow from.`,
    fix: "Add # Guiding policy: one or two sentences on how you will deal with the diagnosis.",
  },
  actions: {
    what: ["", "there are no actions"],
    message: (empty) => `${empty ? "Coherent actions is empty" : "There are no coherent actions"}. A policy nobody acts on is a direction, not a strategy.`,
    fix: "Add # Coherent actions: three to five lines, each starting with a verb, that carry out the policy together.",
  },
};

const GOALS_FIX = "Move the number to a # Goals part, which the checker reads but leaves alone.";

/**
 * The checks, as data. A rule either reads every line of the sections it
 * names (`sections` and `test(text, doc)`, which returns a match or null) or
 * reads the whole page (`check(doc)`, which returns a list of hits). Each
 * finding costs `cost` points, and a rule never takes more than `cap`. A
 * must-fix rule's `reason` is [whose, what], so the read can say "the
 * diagnosis names no cause and states a target" in one clause.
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
    reason: () => ["", "nothing is ruled out"],
  },
  {
    id: "diagnosis-no-cause",
    label: "No cause",
    severity: "bad",
    cost: 10,
    check: (doc) => {
      const items = doc.sections.diagnosis?.items || [];
      if (!items.length || CAUSE.test(items.map((i) => i.text).join(" ").replace(EXHORT, " "))) return [];
      return [{ n: items[0].n, section: "diagnosis", text: items[0].text }];
    },
    message: () => 'I cannot find a word that gives a reason ("because", "so", "since", "due to"), so this may say what is happening but not why. Without a why, the policy has nothing to push against.',
    fix: () => 'Add the why with a "because": "New teams leave in the first week because setting up takes an afternoon." If the why is there in other words, add the "because" anyway, so a reader can see the cause and argue with it.',
    reason: () => ["the diagnosis", "names no cause"],
  },
  {
    id: "diagnosis-target",
    label: "Target, not diagnosis",
    severity: "bad",
    cost: 8,
    sections: ["diagnosis"],
    test: (text) => {
      for (const s of sentences(text)) {
        const t = targetIn(s, { modal: true });
        if (t.frames.length || t.verbs.length || t.position.length) return { excerpt: s.text, spans: [...t.frames, ...t.position, ...t.verbs, ...t.numbers] };
      }
      return null;
    },
    message: () => "A target says where you want to be; a diagnosis says what is in the way.",
    fix: () => `${GOALS_FIX} In its place, say what stops you from reaching it today, and why.`,
    reason: () => ["the diagnosis", "states a target"],
  },
  {
    id: "policy-goal",
    label: "Goal posing as a policy",
    severity: "bad",
    cost: 15,
    sections: ["policy"],
    test: (text) => {
      for (const s of sentences(text)) {
        const t = targetIn(s, { modal: false });
        const numbered = t.numbers.length > 0;
        // A goal frame or a number is a target even in a sentence that says how; a bare result verb or a position is not.
        const hit = t.frames.length || numbered || ((t.verbs.length || t.position.length) && !t.means);
        if (hit) return { excerpt: s.text, spans: [...t.frames, ...t.position, ...t.verbs, ...t.numbers], means: t.means };
      }
      return null;
    },
    message: (m) =>
      m.means
        ? "This line says how, and it also carries a target. The number is the measure of success, not part of the approach."
        : "That is a goal, not a policy: say how you will get there.",
    fix: () => `${GOALS_FIX} The policy is the approach, in a sentence that rules things out: "Compete on the repeat shop, not on range."`,
    reason: () => ["the policy", "states a goal"],
  },
  {
    id: "fluff",
    label: "Fluff",
    severity: "warn",
    cost: 2,
    cap: 10,
    sections: ["diagnosis", "policy", "actions", "not", "bets"],
    test: (text) => {
      const hits = FLUFF.map((f) => ({ f, spans: spansOf(f.re, text) }))
        .filter((h) => h.spans.length)
        .sort((a, b) => a.spans[0][0] - b.spans[0][0]);
      if (!hits.length) return null;
      // Quote what the writer wrote, not the list's headword.
      const said = hits.map((h) => text.slice(h.spans[0][0], h.spans[0][1]));
      return { words: said, insteads: hits.map((h, i) => ({ word: said[i], instead: h.f.instead })), spans: hits.flatMap((h) => h.spans), units: hits.reduce((a, h) => a + h.spans.length, 0) };
    },
    message: (m) => `${listOf(m.words.map((w) => `"${w}"`))} ${m.words.length > 1 ? "sound" : "sounds"} like strategy and ${m.words.length > 1 ? "give" : "gives"} the team nothing to act on.`,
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
      m.kind === "target"
        ? `"${m.line}" is a target, not an action: nobody can ship a number.`
        : m.kind === "vague"
          ? `"${cap1(m.verb)}${m.object ? ` ${m.object}` : ""}" names an area to work on, not a change: nobody could tell when it is done.`
          : "This seems to start with a noun, not a verb, so it reads as a topic, not an action.",
    fix: (m) =>
      m.kind === "target"
        ? `Say what you will ship to move it, and keep the number in # Goals: "Show what a second seat costs in the invite dialog", not "Lift conversion to 18%".`
        : m.kind === "vague"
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
    message: () => "It shares no words with the guiding policy. That is only a prompt to look: is it part of carrying the policy out, or a separate project?",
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
    message: () => "This reads like something nobody would choose to do anyway, so ruling it out costs nothing.",
    fix: () => 'Name something with a real upside that you are giving up: a segment, a channel, a feature. "We will not build a desktop app in 2027" is a choice.',
  },
  {
    id: "unknown-section",
    label: "Skipped heading",
    severity: "warn",
    cost: 0,
    check: (doc) => doc.unknown.map((u) => ({ n: u.n, text: `# ${u.title}`, title: u.title })),
    message: (m) => `The checker does not read "# ${m.title}", so the lines under it are skipped.`,
    fix: () => "If these lines are part of the strategy, move them under a heading the checker reads: Diagnosis, Guiding policy, Coherent actions, We will not, Bets or Goals. If they are notes to yourself, start each one with >.",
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
    fix: () => "Write each bet as - Name | delight 4 | hard to copy 2 | margin 3, with whole-number scores from 1 (weak) to 5 (strong).",
  },
];

/* -------------------------------------------------------------- parse */

/**
 * Reads the page into { sections, unknown, intro, bets }. Headings start with
 * # (up to six); bullets with -, * or a number; a line that starts with "> "
 * is a note to the writer and is skipped, so ">50% of teams" is still read.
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
    if (/^>(?:\s|$)/.test(line)) return;
    const h = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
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
        reason: rule.reason ? rule.reason(h) : null,
      });
    }
  });
  findings.sort((a, b) => (a.n ?? 0) - (b.n ?? 0) || SEV[a.severity] - SEV[b.severity] || a.order - b.order);

  // The score: 100 less each rule's cost per finding (per word, for fluff), never more than the rule's cap, and never below 0.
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

/** The must-fix reasons as clauses, one per part: "the diagnosis names no cause and states a target". */
function reasonsOf(r) {
  const byWho = new Map();
  for (const f of r.findings) {
    if (f.severity !== "bad" || !f.reason) continue;
    const [who, what] = f.reason;
    const k = who || what;
    if (!byWho.has(k)) byWho.set(k, { who, whats: [] });
    if (!byWho.get(k).whats.includes(what)) byWho.get(k).whats.push(what);
  }
  return [...byWho.values()].map(({ who, whats }) => `${who ? `${who} ` : ""}${listOf(whats)}`);
}

// What to do about each kind of finding worth a look, biggest cost first.
const ADVICE = {
  "vague-action": "write each vague action as a change you could ship",
  fluff: "say the specific thing behind each fluff word",
  "too-many-actions": "cut the actions to the three to five that carry the policy",
  "action-off-policy": "read each action that shares no words with the policy and decide whether it follows from it",
  "not-non-choice": 'replace each "We will not" line that costs nothing with one that does',
};
const adviceFor = (r) =>
  r.deductions
    .filter((d) => d.points && ADVICE[d.id])
    .sort((a, b) => b.points - a.points)
    .map((d) => ADVICE[d.id]);

const READ_ACTIONS = "read each action against the policy: one that would make sense under any policy is a project, not part of the strategy";

function verdictText(r) {
  const nNot = r.doc.sections.not?.items.length || 0;
  const reasons = reasonsOf(r);
  const advice = adviceFor(r);
  const look = r.warn === 1 ? "the finding worth a look" : `the ${fmt(r.warn)} findings worth a look`;
  let text;
  let tone;
  if (!r.bad && r.score >= 85) {
    tone = "ok";
    text = `No must-fix findings: all four parts are here, the diagnosis gives a reason, the policy carries no target and ${plural(nNot, "line says", "lines say")} what you will not do.${r.warn ? ` Work through ${look} first.` : ""} The checker reads words, not ideas, so judge the rest yourself: is the diagnosis right, do the actions follow from the policy, and does each trade-off cost something? Then share the page and ask each reader which "We will not" line they would argue against.`;
  } else if (r.score >= 60 && r.bad <= 1) {
    tone = "warn";
    text = r.bad
      ? `Close. Fix the must-fix finding first: ${reasons[0]}. Then ${advice.length ? listOf(advice) : READ_ACTIONS}.`
      : `Close: no must-fix findings, and ${look} cost ${fmt(100 - r.score)} points. ${cap1(listOf(advice))}.`;
  } else if (!r.bad) {
    tone = "bad";
    text = `No must-fix findings, but ${look} cost ${fmt(100 - r.score)} points, so the page is not ready to share. ${cap1(listOf(advice))}.`;
  } else {
    tone = "bad";
    const core = r.findings.some((f) => f.severity === "bad" && (f.section === "diagnosis" || f.section === "policy"));
    const fresh = !r.present.includes("diagnosis");
    text = `This is not a strategy yet: ${listOf(reasons)}. ${
      core
        ? `Start ${fresh ? "" : "again "}from the diagnosis: write what is in the way and why, then one policy sentence that says how you will deal with it, and only then the actions and what you will give up.`
        : "The diagnosis and policy pass their checks, so keep them, and write what is missing: three to five actions that carry out the policy, and two or three things you will not do."
    }`;
  }
  if (r.bets.length && r.present.length === 4) {
    const [top] = r.bets;
    const easy = r.bets.filter((b) => b.h <= 2 && b.i !== top.i);
    const names = listOf(easy.map((b) => quoteName(b.name)));
    if (top.h <= 2) {
      // The top bet is easy to copy: say so before calling it strong.
      const hardest = [...r.bets].sort((a, b) => b.h - a.h || b.total - a.total || a.i - b.i)[0];
      text += ` The highest total is ${quoteName(top.name)} (${fmt(top.total)} of 15), but it scores ${fmt(top.h)} on hard to copy${easy.length ? `, and ${names} ${easy.length === 1 ? "scores" : "score"} 2 or less too` : ""}: by your own scores, a rival could match ${easy.length ? "them" : "it"} soon.`;
      if (hardest.h > 2) text += ` Before you staff ${easy.length ? "them" : "it"}, look again at ${quoteName(hardest.name)}, the bet you scored hardest to copy.`;
    } else {
      text += ` The strongest bet is ${quoteName(top.name)}: ${fmt(top.total)} of 15 (delight ${fmt(top.d)}, hard to copy ${fmt(top.h)}, margin ${fmt(top.m)}).`;
      if (easy.length) text += ` ${names} ${easy.length === 1 ? "scores" : "score"} 2 or less on hard to copy, so by your own scores a rival could match ${easy.length === 1 ? "it" : "them"} soon: do not count on ${easy.length === 1 ? "it" : "them"} to hold an edge.`;
    }
  }
  return { text, tone };
}

function watchList(r) {
  const out = [
    "The checker reads words, not ideas. It misses plenty, and now and then it flags a good line, so treat each finding as a question. A page can pass every check and still name the wrong challenge, so test the diagnosis on the people closest to customers.",
  ];
  if (r.doc.sections.actions?.items.length) {
    out.push('"Does it follow?" only looks for a word shared with the policy. An action can share a word and not follow, or follow in other words, so read each one against the policy.');
  }
  out.push("Read the actions together: each should make the others more useful. Rumelt calls them coherent because they are coordinated, not a list of separate good ideas.");
  out.push(
    r.doc.sections.not?.items.length
      ? 'Each "We will not" line should cost something: a segment, a channel or a feature that someone in the room wanted.'
      : 'A good "We will not" line names something a sensible rival might do. Write two before you share the page.'
  );
  if (r.bets.length) {
    out.push("The 1 to 5 scores are this tool's way to compare bets, not Gibson Biddle's. His model is the idea behind them: work out how each bet delights customers in hard-to-copy, margin-enhancing ways.");
    out.push("Hard to copy means an advantage a rival cannot copy quickly, even with money. Biddle lists brand, network effects, unique technology, economies of scale, switching costs, counter positioning, a captured resource and process power.");
  }
  return out;
}

export function render(r) {
  const v = verdictText(r);
  const stats = statRow([
    { k: "Score", v: fmt(r.score), sub: "out of 100", tone: v.tone },
    { k: "Must fix", v: fmt(r.bad), sub: r.bad === 1 ? "finding" : "findings", tone: r.bad ? "bad" : "ok" },
    { k: "Worth a look", v: fmt(r.warn), sub: r.warn === 1 ? "finding" : "findings", tone: r.warn ? "warn" : "" },
    { k: "Parts present", v: `${fmt(r.present.length)} of 4`, sub: r.doc.bets?.length ? `plus ${plural(r.bets.length, "scored bet", "scored bets")}` : "bets are optional" },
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
    : `<div class="plint-row is-ok"><q>No findings.</q><ul><li>${esc(
        'Every check passed: all four parts are there, the diagnosis has a "because" or a word like it, the policy has no target, every action shares a word with the policy and the "We will not" list is not empty. The checker reads words, so this is where your own review starts.'
      )}</li></ul></div>`;

  const betTable = r.bets.length
    ? `<figure class="pfig sp-dhm">
        <h4 class="sp-h">Bets, by DHM total</h4>
        ${table(
          ["Bet", "Delight", "Hard to copy", "Margin", "Total"],
          r.bets.map((b, i) => ({ cls: [i === 0 ? "is-top" : "", b.h <= 2 ? "is-muted" : ""].filter(Boolean).join(" "), cells: [esc(b.name), fmt(b.d), fmt(b.h), fmt(b.m), `${fmt(b.total)} of 15`] })),
          { cls: "sp-dhm-t", align: ["", "r", "r", "r", "r"] }
        )}
        <figcaption>Your scores, from 1 (weak) to 5 (strong) on this tool's own scale; the total is their sum. Greyed rows score 2 or less on hard to copy.</figcaption>
      </figure>`
    : "";

  const how = `<details class="sp-how">
      <summary>How the score is worked out</summary>
      <p>Start at 100. Each finding takes off the points in its row, fluff takes 2 for each word it finds, and no check takes off more than its limit. The score stops at 0. Skipped headings and unscored bets cost nothing. The points are this tool's own weights.</p>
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

/**
 * Plain text for "Copy the result": the cleaned page, then each finding. The
 * cleaned page joins and drops lines, so a finding quotes its line instead of
 * giving a line number that would point somewhere else.
 */
export function summary(r) {
  const lines = [cleanPage(r.doc), "", "---", "", `Strategy check: ${fmt(r.score)} out of 100. ${plural(r.bad, "must-fix finding", "must-fix findings")}, ${plural(r.warn, "worth a look", "worth a look")}.`];
  for (const f of r.findings) {
    const where = `${f.section ? titleOf(f.section) : "the page"}${f.text && !f.text.startsWith("#") ? `, "${f.text}"` : ""}`;
    lines.push(`- ${f.severity === "bad" ? "Must fix" : "Worth a look"} (${where}). ${stop(f.label)} ${f.message} Try: ${f.fix}`);
  }
  if (!r.findings.length) lines.push("- No findings: every check passed.");
  lines.push("", `The read: ${verdictText(r).text}`, "", "Made with the strategy checker play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* ------------------------------------------------------------- mount */

export const TEMPLATE = {
  name: "strategy-template.md",
  text: `> A one-page strategy: Richard Rumelt's three parts, plus what you will not do. Lines that start with > are notes to you; the checker skips them.
# Diagnosis
> What is in the way, and why? Two or three sentences, with a "because" in them.

# Guiding policy
> How you will deal with that, in one or two sentences. A target is a goal, not a policy: put numbers under # Goals.

# Coherent actions
> Three to five things you will do, each starting with a verb, that only make sense together.
-

# We will not
> Two or three things a sensible team might do, that you are choosing not to.
-

# Bets
> Optional. One bet per line, scored from 1 (weak) to 5 (strong) on this tool's own scale. For example: Saved baskets | delight 4 | hard to copy 2 | margin 3
-`,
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
      "Start each part on a heading line: # Diagnosis, # Guiding policy, # Coherent actions, # We will not, and # Bets if you score bets. One action or trade-off per line. Put targets under # Goals, which the checker leaves alone. Lines that start with &gt; are notes and are skipped.",
    template: TEMPLATE,
    rows: 20,
    ownBrief: "Paste your own strategy page, or start from the template: four parts, each under its own # heading.",
    parse,
    compute,
    render,
    summary,
  });
}

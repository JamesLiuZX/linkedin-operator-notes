// hub/src/js/plays/interview-questions.js
//
// Play: ask interview questions about what really happened. The reader pastes
// a draft interview guide, one question per line, and a checker flags every
// question that invites a guess, a compliment or a one-word answer, with a
// rewrite that asks about a real moment instead. The rules follow Rob
// Fitzpatrick's The Mom Test (talk about their life, specifics in the past, no
// pitching), plus three checks from common interview practice: yes or no, two
// questions in one, and opening with why. The switch questions below the
// findings come from Bob Moesta and Chris Spiek's four forces (push, pull,
// anxiety and habit).
//
// Every rule is a row of data in RULES, with the patterns it looks for, and
// every rewrite comes from a template that reuses the question's own words
// where it can find them. Nothing is guessed by a model, so the same guide
// always gets the same result, and interview-questions.test.mjs pins it,
// including that the tool's own rewrites and switch questions pass its checks.

import { mountWorkbench, pageData, statRow, verdict, notes, fmt, pct, esc } from "./_lib.js";

/* ------------------------------------------------------------ grammar */

const IRREGULAR = {
  be: "were", become: "became", begin: "began", break: "broke", bring: "brought", build: "built", buy: "bought", catch: "caught", choose: "chose",
  come: "came", cost: "cost", cut: "cut", do: "did", draw: "drew", drink: "drank", drive: "drove", eat: "ate", fall: "fell", feel: "felt", find: "found",
  fly: "flew", forget: "forgot", freeze: "froze", get: "got", give: "gave", go: "went", grow: "grew", hang: "hung", have: "had", hear: "heard", hide: "hid",
  hit: "hit", hold: "held", hurt: "hurt", keep: "kept", know: "knew", lead: "led", leave: "left", lend: "lent", let: "let", lose: "lost", make: "made",
  mean: "meant", meet: "met", pay: "paid", put: "put", quit: "quit", read: "read", ride: "rode", ring: "rang", rise: "rose", run: "ran", say: "said",
  see: "saw", seek: "sought", sell: "sold", send: "sent", set: "set", shut: "shut", sit: "sat", sleep: "slept", speak: "spoke", spend: "spent",
  split: "split", spread: "spread", stand: "stood", steal: "stole", stick: "stuck", swim: "swam", take: "took", teach: "taught", tell: "told",
  think: "thought", throw: "threw", understand: "understood", wake: "woke", wear: "wore", win: "won", write: "wrote", prefer: "preferred",
  refer: "referred", admit: "admitted", commit: "committed", submit: "submitted", regret: "regretted", permit: "permitted", occur: "occurred",
  transfer: "transferred", upset: "upset",
};
// A past participle as its simple past, for "Have you ever taken..." to "the last time you took...". "Been" is handled where it is used.
const PARTICIPLE = {
  taken: "took", given: "gave", written: "wrote", chosen: "chose", done: "did", gone: "went", seen: "saw", eaten: "ate", spoken: "spoke",
  forgotten: "forgot", begun: "began", broken: "broke", driven: "drove", flown: "flew", grown: "grew", known: "knew", ridden: "rode", risen: "rose",
  shown: "showed", stolen: "stole", thrown: "threw", worn: "wore", frozen: "froze", hidden: "hid", got: "got", gotten: "got",
};
const CVC = /^[^aeiou]*[aeiou][bdgklmnprt]$/;

/** The past tense of a base verb: shop to shopped, buy to bought, cancel to cancelled. */
export function past(verb) {
  const v = String(verb).toLowerCase();
  if (IRREGULAR[v]) return IRREGULAR[v];
  if (/e$/.test(v)) return `${v}d`;
  if (/[^aeiou]y$/.test(v)) return `${v.slice(0, -1)}ied`;
  if (CVC.test(v)) return `${v}${v.at(-1)}ed`;
  if (/[^aeiou][aeiou]l$/.test(v)) return `${v}led`;
  return `${v}ed`;
}

/** The -ing form of a base verb: invite to inviting, shop to shopping. */
export function gerund(verb) {
  const v = String(verb).toLowerCase();
  const SPECIAL = { be: "being", see: "seeing", agree: "agreeing", lie: "lying", die: "dying", tie: "tying" };
  if (SPECIAL[v]) return SPECIAL[v];
  if (/ie$/.test(v)) return `${v.slice(0, -2)}ying`;
  if (/[^e]e$/.test(v)) return `${v.slice(0, -1)}ing`;
  if (CVC.test(v)) return `${v}${v.at(-1)}ing`;
  if (/[^aeiou][aeiou]l$/.test(v)) return `${v}ling`;
  return `${v}ing`;
}

const E_BASE = new Set(
  ("use make have come share write save move take give live love like hate type choose close decide change create manage compare schedule invite update " +
    "delete remove leave prepare store rate price place serve solve drive ride hope file describe include continue imagine notice purchase receive replace " +
    "require browse arrange engage charge judge merge page stage trade shape argue issue care cause raise phone vote arrive upgrade prioritise organise " +
    "realise analyse").split(" ")
);
const KEEP_DOUBLE = new Set(["add", "err", "egg", "buzz", "fill", "sell", "tell", "call", "pass", "miss", "press", "kiss", "spell", "roll", "pull", "stuff"]);

/** The base of an -ing form: using to use, shopping to shop, planning to plan. */
export function baseOf(word) {
  const w = String(word).toLowerCase();
  if (!w.endsWith("ing") || w.length < 5) return w;
  const special = { lying: "lie", dying: "die", tying: "tie", being: "be", seeing: "see" };
  if (special[w]) return special[w];
  let b = w.slice(0, -3);
  if (/([bcdfgklmnprstvz])\1$/.test(b) && !KEEP_DOUBLE.has(b)) return b.slice(0, -1);
  if (E_BASE.has(`${b}e`) || /(?:is|iz|ur|v|[aeiou]c)$/.test(b) || (/at$/.test(b) && b.length > 3)) return `${b}e`;
  return b;
}

// Participles back to their base, for "Why haven't you invited..." to "inviting".
const UNPAST = {
  taken: "take", took: "take", given: "give", gave: "give", written: "write", wrote: "write", chosen: "choose", chose: "choose", done: "do", did: "do",
  gone: "go", went: "go", been: "be", seen: "see", saw: "see", sent: "send", paid: "pay", bought: "buy", told: "tell", made: "make", had: "have",
  got: "get", gotten: "get", found: "find", left: "leave", kept: "keep", built: "build", spent: "spend", brought: "bring", thought: "think",
  heard: "hear", met: "meet", sold: "sell", felt: "feel", known: "know", knew: "know", forgotten: "forget", forgot: "forget", broken: "break",
  lost: "lose", read: "read", set: "set", put: "put", run: "run", ran: "run", begun: "begin", began: "begin", shown: "show",
};

/** The -ing form of a past tense or participle: upgraded to upgrading, taken to taking. */
export function gerundOfPast(word) {
  const v = String(word).toLowerCase();
  if (UNPAST[v]) return gerund(UNPAST[v]);
  if (/ied$/.test(v)) return `${v.slice(0, -3)}ying`;
  if (/eed$/.test(v) && v.length > 4) return `${v.slice(0, -1)}ing`;
  if (/ed$/.test(v)) return `${v.slice(0, -2)}ing`;
  return gerund(v);
}

/** The base of a past tense: expected to expect, wanted to want, hoped to hope. */
function baseOfPast(word) {
  const v = String(word).toLowerCase();
  if (UNPAST[v]) return UNPAST[v];
  if (!/ed$/.test(v)) return v;
  return baseOf(gerundOfPast(v));
}

const article = (word) => (/^[aeiou]/i.test(word) ? "an" : "a");
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);
const bare = (q) => String(q).trim().replace(/[?.!]+$/, "").trim();
const lead = (s) => String(s).trim().replace(/^(?:so|and|but|okay|ok|then|now|also),?\s+/i, "");
// "Have you invited anyone" becomes "the last time you invited someone".
const swapAny = (s) =>
  String(s)
    .replace(/\banyone\b/gi, "someone")
    .replace(/\banybody\b/gi, "somebody")
    .replace(/\banything\b/gi, "something")
    .replace(/\bany\b/gi, "some");
const isPlural = (np) => /(?:[^su]s|ies)$/i.test(words(np).at(-1) || "") && !/^(?:this|it|that)$/i.test(np);

/* A clause in the past, for "when the delivery is late" to "the last time the delivery was late". */

const AUX_PAST = {
  is: "was", are: "were", am: "was", "isn't": "wasn't", "aren't": "weren't", has: "had", have: "had", "hasn't": "hadn't", "haven't": "hadn't",
  does: "did", "doesn't": "didn't", "don't": "didn't", can: "could", "can't": "couldn't", cannot: "could not", will: "would", "won't": "wouldn't",
};
const SUBJ_PRON = /^(?:i|you|we|they|it|he|she|someone|something|somebody|anyone|anything|anybody|nobody|nothing|everyone|everything|everybody|people|one)$/;
const DET = /^(?:the|a|an|your|my|our|their|his|her|its|this|that|these|those|every|each|some|any|no)$/;
const ADVERB = new Set("always usually often never sometimes just really still already ever actually also then suddenly finally".split(" "));
const STOP_AT = new Set("when if and but because while that which who whenever before after or".split(" "));
const VERBS = new Set([
  ...Object.keys(IRREGULAR),
  ...E_BASE,
  ..."add appear ask book bounce call cancel check clean cook crash disappear drop end expire fail fix follow happen help join land last list load log look miss need open order pass pick plan play post pull push reach reject renew return sign slip stall start stay stop sync talk turn wait walk want watch work lag double jump glitch reorder deliver ship answer reply respond forward print learn appear show seem sound".split(" "),
]);
const base3 = (w) => (/(?:ss|sh|ch|x|zz|o)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? `${w.slice(0, -3)}y` : /s$/.test(w) ? w.slice(0, -1) : w);
const isVerb = (w) => VERBS.has(w) || (/s$/.test(w) && VERBS.has(base3(w)));

/** A short clause put in the past, or null when its verb cannot be found. Exported for the tests. */
export function pastClause(clause) {
  const w = words(String(clause).replace(/[?.!]+$/, ""));
  if (!w.length) return null;
  const lw = w.map((x) => x.toLowerCase());
  const pron = SUBJ_PRON.test(lw[0]);
  let start = pron ? 1 : DET.test(lw[0]) ? 2 : 1;
  while (start < w.length && ADVERB.has(lw[start])) start++;
  const end = Math.min(w.length, start + 4);
  const put = (j, v) => {
    w[j] = v;
    return w.join(" ");
  };
  // An auxiliary near the start ("is", "has") or, after a noun, a verb in its -s form ("arrives").
  for (let j = start; j < end && !STOP_AT.has(lw[j]); j++) {
    if (AUX_PAST[lw[j]]) return put(j, AUX_PAST[lw[j]]);
    if (pron && j === start && isVerb(lw[j])) return put(j, past(VERBS.has(lw[j]) ? lw[j] : base3(lw[j])));
    if (!pron && /s$/.test(lw[j]) && !VERBS.has(lw[j]) && isVerb(lw[j])) return put(j, past(base3(lw[j])));
  }
  // A base form after "does" ("How often does a recap get something wrong?").
  for (let j = start; j < end && !STOP_AT.has(lw[j]); j++) if (VERBS.has(lw[j])) return put(j, past(lw[j]));
  return null;
}

/* ---------------------------------------------------- jobs behind ideas */

/**
 * The job behind a feature, so a question about a solution can be turned into
 * a question about the last time the person did the job. `past` slots into
 * "the last time you ___"; `noun` into "what does ___ cost you".
 */
export const JOBS = [
  { re: /\b(?:re-?order(?:ing|ed|s)?|order(?:ing)? again|repeat (?:order|basket|shop)|usual (?:shop|basket|order)|last week's (?:shop|basket|order)|one[- ]tap (?:re-?order|order|basket|shop))\b/i, past: "did the same shop as the week before", noun: "doing the same shop as the week before" },
  { re: /\b(?:substitut\w*|swapped items?|item swaps?|missing items?|out of stock)\b/i, past: "had an item swapped or missing", noun: "having items swapped or missing" },
  { re: /\bdelivery slots?\b/i, past: "booked a delivery slot", noun: "booking a delivery slot" },
  { re: /\b(?:basket|cart|shopping list|grocery list)\b/i, past: "built your basket", noun: "building your basket" },
  { re: /\b(?:meal plan\w*|meals?|recipes?)\b/i, past: "planned the week's meals", noun: "planning the week's meals" },
  { re: /\bdecision (?:log|list|record|register)s?\b|\b(?:meetings?|recaps?|minutes|notes)\b[^?]*\bdecisions?\b|\bdecisions?\b[^?]*\b(?:meetings?|recaps?|minutes|notes)\b/i, past: "checked what had been decided", noun: "checking what was decided" },
  { re: /\baction items?\b/i, past: "chased an action from a meeting", noun: "chasing actions from a meeting" },
  { re: /\b(?:recordings?|re-?watch\w*)\b/i, past: "went back to a recording to check something", noun: "going back to a recording" },
  { re: /\b(?:recaps?|meeting (?:notes|summar(?:y|ies))|minutes)\b/i, past: "followed up after a meeting", noun: "following up after a meeting" },
  { re: /\b(?:view[- ]only|guest link|share (?:by|via|with) (?:a )?link)\b/i, past: "showed your work to someone outside the tool", noun: "showing your work to someone outside the tool" },
  { re: /\b(?:invit\w*|teammates?|colleagues?|second person|add (?:a )?(?:member|seat|user))\b/i, past: "brought a colleague into a tool", noun: "bringing a colleague into a tool" },
  { re: /\b(?:keep using|continue using|stop using|keep (?:the|your|my) (?:subscription|plan|account)|renew\w*|upgrad\w*|after the (?:trial|pilot)|end of the (?:trial|pilot))\b/i, past: "decided whether to keep paying for a tool", noun: "deciding whether to keep paying for a tool" },
  { re: /\b(?:share|sharing|send (?:it|them) on|forward\w*)\b/i, past: "passed something on to colleagues", noun: "passing things on to colleagues" },
  { re: /\b(?:remind\w*|notifications?|alerts?|nudges?)\b/i, past: "forgot something you meant to do", noun: "forgetting something you meant to do" },
  { re: /\b(?:search\w*|filters?)\b/i, past: "looked for something specific", noun: "looking for something specific" },
  { re: /\b(?:export\w*|import\w*|integrations?|integrate|sync\w*)\b/i, past: "moved information from one tool to another", noun: "moving information between tools" },
  { re: /\b(?:dashboards?|reports?|reporting|charts?)\b/i, past: "pulled numbers together for someone", noun: "pulling numbers together" },
  { re: /\btemplates?\b/i, past: "started a document from scratch", noun: "starting from scratch" },
  { re: /\b(?:roadmaps?|planning tools?|planners?|sprints?)\b/i, past: "put a plan together for your team", noun: "putting a plan together" },
  { re: /\b(?:calendars?|schedul\w*)\b/i, past: "found a time to meet", noun: "finding a time to meet" },
  { re: /\b(?:discounts?|coupons?|vouchers?|loyalty|reward points|deals?)\b/i, past: "looked for a better deal", noun: "looking for a better deal" },
  { re: /\b(?:onboarding|tutorials?|walkthrough)\b/i, past: "started using a new tool", noun: "starting with a new tool" },
];

export const jobFor = (q) => JOBS.find((j) => j.re.test(q)) || null;

const jobQ = (job, lead = "Tell me about") => `${lead} the last time you ${job.past}. ${lead === "Walk me through" ? "What happened?" : "What did you do?"}`;
const CAME_UP = "Tell me about the last time this came up. What did you do?";
const PROBLEM = "Tell me about the last time you had this problem. What did you do about it?";
const GOT_DONE = "Tell me about the last time you tried to get this done. What did you use?";
const LAST_USE = "Tell me about the last time you used it, start to finish. What happened?";
const CHANGED = "Tell me about the last time you changed how you do this. What happened?";
const RECOMMEND = "Tell me about the last time you recommended a product to someone. What did you say?";
const FALLBACK = "Walk me through the last time you did this, step by step. What happened?";

/* ------------------------------------------------------- verb phrases */

// Words that end the part of a question we can reuse.
const CLAUSE = /\s*(?:,|;|\s(?:if|when|whenever|because|before|after|once|so that|while|unless|until|instead of|or would|or do|or is)\s).*$/i;
const DAYS = "mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|weekends|weekdays|weeknights";
const FREQUENCY = new RegExp(
  String.raw`\s+(?:more often|more|less often|less|again|at all|instead|any ?more|regularly|often|every (?:week|day|month|time)|each (?:week|day|month|time)|next (?:week|month|year|time)|tomorrow|in the future|later|soon|this (?:weekend|week|month|year)|one day|some ?day|yet|so far|already|until now|on (?:${DAYS}))\b`,
  "gi"
);
// What is left when only the frequency changes ("order more often"): the behaviour itself already happens.
const CHANGE_ONLY = /\b(?:more often|more|less often|less|again|any ?more|regularly|still)\b/i;
const STATIVE = new Set("want need like love hate prefer think believe feel know mind care agree trust mean wish hope expect imagine be see understand remember have own live belong seem rate score".split(" "));
const LEAD_ADVERB = /^(?:also|still|really|actually|ever|never|just|even|rarely|often|usually|typically|normally|generally|always|sometimes|probably|definitely|currently)\s+/i;
const SOLUTION_VERB = /^(?:use|try|buy|get|download|install|pay for|sign up(?: for)?|subscribe(?: to)?|switch to|pick|recommend|consider|adopt|turn on|open|value|enjoy|join)\b/i;
const SOLUTION_NOUN = /\b(?:button|feature|features|app|tool|option|setting|settings|version|plan|integration|widget|card|mode|product|service|solution|platform|subscription|bot|assistant|dashboard|template|reminder|notification|link|our|this|that|it|one)\b/i;
// Things a person uses, and things a person goes through, for "Walk me through the last time you used the app".
const USED_NOUN = /^(?:app|apps|tool|tools|feature|features|recap|recaps|plan|basket|dashboard|report|template|screen|page|button|setting|settings|export|planner|reminder|calendar|list|link|bot|assistant|widget|search|filter|integration|platform|product|service|website|site|layout|menu|editor|view)$/i;
const THROUGH_NOUN = /^(?:setup|checkout|onboarding|signup|sign-up|trial|invite|process|flow|tutorial|walkthrough|delivery|order)$/i;
const useOf = (noun) => (THROUGH_NOUN.test(noun) ? `went through the ${noun.toLowerCase()}` : USED_NOUN.test(noun) ? `used the ${noun.toLowerCase()}` : "");
// Things that happen, for "Walk me through your last weekly shop".
const EVENT_NOUN = /^(?:shop|meeting|call|trip|visit|session|review|sprint|stand-up|standup|interview|workshop|retro)$/i;
const eventOf = (s) => {
  const w = words(bare(s)).map((x) => x.toLowerCase());
  for (let i = 0; i < w.length - 1; i++) {
    if (!/^(?:the|your|our|that|this)$/.test(w[i])) continue;
    if (EVENT_NOUN.test(w[i + 1])) return `Walk me through your last ${w[i + 1]}. What happened?`;
    if (EVENT_NOUN.test(w[i + 2] || "")) return `Walk me through your last ${w[i + 1]} ${w[i + 2]}. What happened?`;
  }
  return "";
};

// "Weekly" is an adjective inside a phrase ("the weekly summary email"), so it only goes at the end.
const FREQUENCY_END = /\s+(?:weekly|daily|monthly|easily|quickly|every (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))$/i;

/** The reusable part of a verb phrase: no trailing clause, no "more often", no leading "really". */
function cleanVP(vp) {
  return bare(vp).replace(CLAUSE, "").replace(FREQUENCY, "").replace(FREQUENCY_END, "").replace(LEAD_ADVERB, "").replace(/\s+/g, " ").trim();
}

/** "use a reorder button" to "used a reorder button". "Your last order" becomes "an order", so "the last time" is not said twice. */
function pastVP(vp) {
  const [v, ...rest] = words(swapAny(vp).replace(/\b(?:your|the|their|our)\s+last\s+([a-z]+)/i, (_, n) => `${article(n)} ${n}`));
  return [past(v), ...rest].join(" ");
}

const gerundVP = (vp) => {
  const [v, ...rest] = words(swapAny(vp));
  return [gerund(v), ...rest].join(" ");
};
const thoughtAbout = (vp) => `Tell me about the last time you thought about ${gerundVP(vp)}. What happened?`;

// "Would you walk me through..." and "Could you tell me whether..." are polite requests, not hypotheticals.
const POLITE = /\b(?:would|could|will|can)\s+you\s+(?:please\s+)?(?:mind|walk me|tell me|talk me|show me|take me|describe|say|explain)\b/i;
const POLITE_G = new RegExp(POLITE.source, "gi");
// "Could you tell me whether you would use it?" leaves "you would use it?"; a question that opens with "If" keeps it.
const unpolite = (q) => {
  const s = String(q);
  if (!POLITE.test(s)) return s.trim();
  return s.replace(POLITE_G, " ").replace(/^[\s,]*(?:whether|if)\s+/i, "").replace(/\s+/g, " ").trim();
};

/** The verb phrase of a future question, as written: "Would you use a reorder button?" gives "use a reorder button". */
function futureVP(s) {
  let m;
  const ing = (x) => {
    const [g, ...rest] = words(x);
    return [g.endsWith("ing") ? baseOf(g) : g, ...rest].join(" ");
  };
  if ((m = /\bcould you see yourself\s+(.+)$/i.exec(s))) return ing(m[1]);
  if ((m = /\b(?:can|could) you (?:imagine|picture)(?: yourself)?\s+(.+)$/i.exec(s))) return ing(m[1]);
  if ((m = /\bwould you be (?:interested in|open to|willing to|likely to|keen to|happy to)\s+(.+)$/i.exec(s))) return ing(m[1]);
  if ((m = /\bhow likely (?:are|would) you (?:be )?to\s+(.+)$/i.exec(s))) return m[1];
  if ((m = /\b(?:are|were) you (?:going|planning|hoping|intending|likely|thinking of|thinking about) to\s+(.+)$/i.exec(s))) return m[1];
  if ((m = /\b(?:are|were) you (?:thinking of|thinking about)\s+(.+)$/i.exec(s))) return ing(m[1]);
  if ((m = /\bdo you (?:plan|intend|expect|hope) to\s+(.+)$/i.exec(s))) return m[1];
  if ((m = /\b(?:would|will|might)\s+you\s+(.+)$/i.exec(s))) return m[1];
  if ((m = /\byou(?:'d| would| will|'ll)\s+(?!have\b)(.+)$/i.exec(s))) return m[1];
  return "";
}

const isSolution = (vp) => SOLUTION_VERB.test(vp) && SOLUTION_NOUN.test(vp);

/* ------------------------------------------------------------ rewrites */

function futureRewrite(q, job) {
  const s = bare(unpolite(q));
  let m;
  // "What would you do if the app went down?": ask what they did the last time it did.
  if ((m = /^what would you do if\s+(.+)$/i.exec(s)) && !/^(?:we|i)\b|\b(?:were|could|would|had)\b/i.test(m[1])) return `What did you do the last time ${swapAny(m[1])}?`;
  // "What would you do with an extra hour each week?": the last time they had one.
  if ((m = /^what would you do with\s+(.+)$/i.exec(s))) return `Tell me about the last time you had ${cleanVP(m[1])}. What did you do with it?`;
  // "What would you have done if the tool had not existed?": what they used before it.
  if ((m = /^what would you have (?:done|used) if\s+(.+?)\s+(?:had not|hadn't|did not|didn't|was not|wasn't|had never)\b/i.exec(s))) return `What did you use before ${m[1]}?`;
  // "If you could change one thing about your bank, what would it be?": the last time they used it.
  if ((m = /\bif you could (?:change|fix|improve|add|remove) (?:one thing|anything|something|one feature)(?: about (.+?))?\s*,/i.exec(s))) {
    return m[1] ? `Tell me about the last time you used ${m[1]}, start to finish. What happened?` : LAST_USE;
  }
  if (/\brecommend\b|\btell (?:your |a )?(?:friends?|colleagues?|others|people|anyone) about\b/i.test(s)) return RECOMMEND;
  // "Would you be interested in a free trial?": the object is a thing, not something they did.
  if (/\bwould you be (?:interested in|open to|keen on)\s+(?:a|an|the|some|any|this|that|our|your|more)\b/i.test(s)) return job ? jobQ(job) : GOT_DONE;
  // "What would make you switch to a new bank?": the last time they thought about it.
  if ((m = /\bwhat would (?:make|get|convince|persuade|help) you(?: to)?\s+(.+)$/i.exec(s)) || (m = /\bwhat would it take (?:for you )?to\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    if (job) return jobQ(job);
    if (vp) return thoughtAbout(vp);
  }
  // "What would your dream grocery app do?": the last time they used the real thing.
  if ((m = /\b(?:ideal|dream|perfect)\s+((?:[\w'-]+\s+){0,2}?)(product|tool|app|solution|version|setup|service|platform|feature|workflow|process|week|day|weekend)\b/i.exec(s))) {
    const kind = m[2].toLowerCase();
    const adj = m[1].trim().toLowerCase();
    if (kind === "week") return "Walk me through last week, day by day.";
    if (kind === "day") return "Walk me through yesterday, from start to finish.";
    if (kind === "weekend") return "Walk me through last weekend, from start to finish.";
    if (job) return jobQ(job);
    if (!adj || !/^(?:tool|app)$/.test(kind)) return PROBLEM;
    return `Talk me through the last time you used ${article(adj)} ${adj} ${kind}. What happened?`;
  }
  // "What would you change?", "What should we build next?": how they use it now.
  if (/\bwhat would you (?:change|improve|add|remove|fix|want|like to see|do differently|need)\b|\bshould (?:we|i) (?:build|add|make|offer|change|launch|create|design)\b/i.test(s)) return job ? jobQ(job) : LAST_USE;
  // "Would your team use this?": the last time they took up something new.
  if ((m = /\b(?:would|will)\s+(?:your|their)\s+(team|manager|boss|company|colleagues|organisation|organization|department|clients?|customers?)\b/i.exec(s))) {
    return job ? jobQ(job) : `Tell me about the last time your ${m[1].toLowerCase()} started using a new tool. What happened?`;
  }
  const raw = futureVP(s);
  let vp = cleanVP(raw);
  let v = words(vp)[0]?.toLowerCase() || "";
  // "Would you want to try it?" is about trying it.
  if (/^(?:want|like|love|need|prefer|hope|wish)$/.test(v) && /^\S+\s+to\s+\S/i.test(vp)) {
    vp = vp.replace(/^\S+\s+to\s+/i, "");
    v = words(vp)[0]?.toLowerCase() || "";
  }
  if ((m = /^prefer\s+(.+?)\s+or\s+(.+)$/i.exec(vp))) return `Tell me about the last time you chose between ${m[1]} and ${m[2]}. What did you pick?`;
  // "Would you ever consider switching?" is a thought already.
  if (v === "consider" && /^consider\s+\w+ing\b/i.test(vp)) return job ? jobQ(job) : thoughtAbout(vp.replace(/^consider\s+(\w+)/i, (_, g) => baseOf(g)));
  if (!vp || STATIVE.has(v) || (words(vp).length === 1 && ["do", "go", "say", "have", "get", "be"].includes(v))) return job ? jobQ(job) : null;
  // "Would you switch to us?": the last time they changed how they do it.
  if (/^(?:switch|move|change|go over)(?:\s+to\s+(?:us|you|them|it|this))?$/i.test(vp)) return job ? jobQ(job) : CHANGED;
  if (words(vp).length === 1) {
    if (SOLUTION_VERB.test(vp) || /\b(?:what|which)\s+(?:would|will)\s+you\s+\w+$/i.test(s)) return job ? jobQ(job) : `What did you ${v} last time? Walk me through it.`;
    // "Would you order more often?": they already order. "Will you renew?": the job behind it.
    return job && !CHANGE_ONLY.test(raw) ? jobQ(job) : `Tell me about the last time you ${past(v)}. What did you do?`;
  }
  if (isSolution(vp)) return job ? jobQ(job) : GOT_DONE;
  // Only the frequency changes, so the behaviour already happens: ask about the last time it did.
  if (CHANGE_ONLY.test(raw)) return `Tell me about the last time you ${pastVP(vp)}. What did you do?`;
  // The behaviour may never have happened ("Would you invite your whole team if seats were free?"), so
  // ask about the job behind it, or the last time they thought about it, never as if they had done it.
  if (job) return jobQ(job);
  if (/^(?:do|be|have|get|make)$/.test(v)) return PROBLEM;
  return thoughtAbout(vp);
}

const COMPLIMENT_OBJ = /\b(?:like|love|enjoy|think of|think about|feel about|opinion of|opinion on|impression of|view on|view of|take on|rate|score|experience with|experience of|(?:happy|satisfied|pleased|delighted) (?:are you |were you )?with)\s+(?:most\s+|best\s+)?(?:about\s+)?(.+)$/i;

/** The thing a compliment question asks about: "Do you like the Tangelo app?" gives "the Tangelo app". */
function complimentObject(q) {
  const m = COMPLIMENT_OBJ.exec(bare(q)) || /^(?:is|was|isn't|wasn't)\s+((?:our|the|this|your)\s+\w+)\s+(?:easy|useful|helpful|good|valuable|intuitive|clear|simple)\b/i.exec(bare(q));
  if (!m) return "";
  return cleanVP(m[1]).replace(/^(?:our|my|your)\s+(?:new\s+)?/i, "the ").replace(/^this\s+/i, "the ").trim();
}

function complimentRewrite(q, job) {
  if (job) return jobQ(job);
  if (/\bfavou?rite\b/i.test(q)) return LAST_USE;
  const obj = complimentObject(q);
  if (!obj || /\b(?:idea|ideas|concept|pitch|plan|design|prototype|mock-?ups?|demo)$/i.test(obj)) return PROBLEM;
  if (/^(?:it|this|that|them|the (?:product|thing))$/i.test(obj)) return LAST_USE;
  if (/\b(?:emails?|newsletters?|summar(?:y|ies)|messages?|posts?|updates?)$/i.test(obj)) return `Tell me about the last time you read ${obj}. What did you do next?`;
  if (!SOLUTION_NOUN.test(obj) && !USED_NOUN.test(words(obj).at(-1) || "")) return PROBLEM;
  return `Tell me about the last time you used ${obj}. What were you trying to get done?`;
}

function priceRewrite(q, job) {
  if (job) return `Think of the last time you ${job.past}. What did it cost you, in time or money?`;
  if (/\b(?:fair|right|reasonable) price\b|\bprice (?:is )?(?:fair|reasonable|right|ok|okay)\b/i.test(q)) return "What did you last pay for something like this?";
  const m = /\b(?:for|on)\s+(.+)$/i.exec(bare(q));
  const obj = m ? cleanVP(m[1]).replace(/^(?:our|my)\s+/i, "") : "";
  if (obj && !/^(?:it|this|that|them|one|us)$/i.test(obj) && !/\b(?:like (?:this|that|it|ours)|this|that)$/i.test(obj) && !/^(?:per|each|every)\s/i.test(obj)) {
    return `What did you last pay for ${obj}, if anything?`;
  }
  return "Think of the last time you had this problem. What did it cost you, in time or money?";
}

// Verbs that name something that happened to people, not a choice they made.
const UNCHOSEN = new Set([...STATIVE, ..."forget miss lose fail notice realise realize get become end run happen fall break find hear".split(" ")]);

function whyRewrite(q) {
  const s = bare(lead(q));
  let m;
  if (/^why do you think (?:that|this|it)(?:'s| is| was| happens| happened)\b/i.test(s)) return "What happened just before that?";
  if ((m = /^why\s+(?:did not|didn't)\s+you\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    return `What stopped you from ${[gerund(v), ...rest].join(" ")}?`;
  }
  if ((m = /^why\s+(?:have not|haven't|has not|hasn't)\s+you\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    if (v) return `What has stopped you from ${[gerundOfPast(v), ...rest].join(" ")} so far?`;
  }
  if ((m = /^why\s+(?:do not|don't)\s+you\s+(.+)$/i.exec(s)) || (m = /^why not\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    if (v) return `What has stopped you from ${[gerund(v), ...rest].join(" ")} so far?`;
  }
  if ((m = /^why\s+(?:do|does)\s+you\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    const [v, ...rest] = words(vp);
    if (!v) return "What led to that? Tell me about the last time it happened.";
    // "Why do you still use spreadsheets?": what has kept them there.
    if (/^still\b/i.test(m[1])) return `What has kept you ${[gerund(v), ...rest].join(" ")} so far?`;
    if (STATIVE.has(v.toLowerCase())) return `What happened that made you ${vp}?`;
    // "Why do you shop on Sunday nights?": a habit has a start you can ask about.
    return `Tell me about when you started ${[gerund(v), ...rest].join(" ")}. What was going on at the time?`;
  }
  if ((m = /^why\s+did\s+you\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    const [v, ...rest] = words(vp);
    const lv = (v || "").toLowerCase();
    if (!lv) return "What led to that? Tell me about the last time it happened.";
    if ((m = /^find (?:it|that|this) (.+)$/i.exec(vp))) return `What happened that made it ${m[1]}?`;
    if (UNCHOSEN.has(lv)) return `What led you to ${vp}?`;
    // "Why did you cancel your order?": the day they decided is a story.
    if (/^(?:choose|pick|select|opt)$/.test(lv) && rest.length) return `Tell me about the day you chose ${rest.join(" ").replace(/^for\s+/i, "")}. What happened?`;
    if (lv === "decide") return `Tell me about the day you decided ${rest.join(" ")}. What happened?`;
    return `Tell me about the day you decided to ${vp}. What happened?`;
  }
  return "What led to that? Tell me about the last time it happened.";
}

const GENERAL = /\b(?:usually|typically|normally|generally|in general|ever|always|often|tend to|on average|most of the time|currently|these days|nowadays|right now|at the moment)\b,?\s*/gi;
const ASKING = /^(?:(?:so|and|now|then|okay|ok),?\s+)?(?:(?:tell|walk|talk|take|show)(?:ing)? me|describe|explain)\b/i;

/** "Do you check your order when it arrives?": ask about the last time it arrived, not whether they check. */
function triggerRewrite(raw, vp) {
  const m = /\s(when|whenever|once|before|after)\s+(.+)$/i.exec(bare(raw));
  if (!m) return null;
  let c = m[2];
  const obj = words(vp).slice(1).join(" ").replace(/\s+(?:for|in|on|at|with|from|to|about|by|during)\b.*$/i, "");
  const weak = !obj || /^(?:it|this|that|them|one|anything|something)$/i.test(obj);
  if (/^(?:it|they)\b/i.test(c)) {
    if (weak) return null;
    c = c.replace(/^(?:it|they)\b/i, obj);
  } else if (!weak) c = c.replace(/\b(?:it|them)$/i, obj);
  const p = pastClause(c);
  if (!p) return null;
  const tail = { before: "What did you do just before?", after: "What did you do next?" }[m[1].toLowerCase()] || "What did you do?";
  return `Tell me about the last time ${p}. ${tail}`;
}

function generalRewrite(q) {
  const s = bare(lead(q));
  let m;
  // "Was that typical?" checks one story against the rest: ask for the comparison.
  if (/^(?:(?:would|do) you (?:say|think)\s+)?(?:that|this|it)(?:'s| is| was|\s+was)\s+(?:a\s+)?(?:typical|normal|usual)\b/i.test(s) || /^(?:is|was)\s+(?:that|this|it)\s+(?:a\s+)?(?:typical|normal|usual)\b/i.test(s)) {
    return "How did that compare with the time before?";
  }
  if ((m = /^how often\s+(?:do|did)\s+you\s+(.+)$/i.exec(s))) return `Tell me about the last time you ${pastVP(cleanVP(m[1]))}, and the time before that.`;
  if ((m = /^how often\s+(?:does|do|did)\s+(.+)$/i.exec(s))) {
    const c = pastClause(m[1]);
    if (c) return `Tell me about the last time ${swapAny(c)}. What happened?`;
  }
  if ((m = /^(?:have|has)\s+you\s+always\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    if (v) return `Tell me about when you started ${[gerundOfPast(v), ...rest].join(" ")}. What was going on at the time?`;
  }
  if ((m = /^(?:have|has)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s))) {
    const [v, ...rest] = words(swapAny(cleanVP(m[1])));
    if (!v || v.toLowerCase() === "got") return null;
    return `Tell me about the last time you ${[pastOfParticiple(v, rest[0]), ...rest].join(" ")}. What happened?`;
  }
  if ((m = /^(?:do|does)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s.replace(GENERAL, "")))) {
    const vp = cleanVP(m[1]);
    const v = words(vp)[0]?.toLowerCase();
    if (!v || STATIVE.has(v)) return null;
    return triggerRewrite(m[1], vp) || `Tell me about the last time you ${pastVP(vp)}. What happened?`;
  }
  // "How do you plan the shop?", "What do you usually buy each week?", "Walk me through a typical week."
  let t = s.replace(/^in general,?\s*/i, "").replace(GENERAL, "").replace(/\s+/g, " ").trim();
  t = t.replace(/\b(?:a|your|the)\s+(?:typical|normal|average)\s+(week|day|month|weekend)\b/i, "last $1").replace(/\b(?:a|your|the)\s+(?:typical|normal|average)\s+([a-z]+)/i, "your last $1");
  // "What's a normal week like?" becomes "What was last week like?".
  if (/\blast\b/i.test(t)) t = t.replace(/^(what|how|who)(?:'s| is)\b/i, "$1 was");
  const asking = ASKING.test(t);
  if (!asking && !/\blast\b/i.test(t) && !/\b(?:do|does)\b/i.test(t)) return null;
  t = t.replace(/\b(?:do|does)\b/i, "did");
  // "What do you do when something is missing?": "the last time something was missing".
  const w = /^(.*?)\s+(?:when|whenever|if)\s+(.+)$/i.exec(t);
  if (w && !asking) {
    const c = pastClause(w[2]);
    if (c) return `${cap1(w[1])} the last time ${c}?`;
  }
  t = t.replace(/\bon an? (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, (_, d) => `last ${cap1(d.toLowerCase())}`);
  let timed = /\blast\b/i.test(t);
  t = t.replace(/\b(?:each|every|a|per) (week|day|month|year|weekend)\b/i, (_, unit) => {
    timed = true;
    return `last ${unit}`;
  });
  if (asking) return timed ? `${cap1(t)}.` : null;
  return `${cap1(t)}${timed ? "" : " last time"}?`;
}

/** "taken" to "took"; "been" to "were", or to "went" before "to" ("Have you ever been to a market?"). */
function pastOfParticiple(v, next = "") {
  const lv = v.toLowerCase();
  if (lv === "been") return /^to$/i.test(next) ? "went" : "were";
  return PARTICIPLE[lv] || v;
}

function closedRewrite(q, job) {
  const s = bare(lead(q));
  let m;
  // "Is that what you expected?" becomes "What did you expect?".
  if ((m = /^(?:is|was|isn't|wasn't)\s+(?:that|this|it)\s+(what|how|who|where|when|which)\s+you\s+(\w+)\s*(.*)$/i.exec(s))) {
    const pastForm = /ed$/i.test(m[2]) || (UNPAST[m[2].toLowerCase()] && UNPAST[m[2].toLowerCase()] !== m[2].toLowerCase());
    return `${cap1(m[1].toLowerCase())} ${pastForm ? "did" : "do"} you ${pastForm ? baseOfPast(m[2]) : m[2]}${m[3] ? ` ${m[3]}` : ""}?`;
  }
  // "Did you pay for it yourself?" becomes "Who paid for it?".
  if ((m = /^did\s+you\s+(\w+)\s+(.+?)\s+yourself$/i.exec(s))) return `Who ${past(m[1])} ${m[2]}?`;
  // "Do you prefer email or Slack?": the last real choice.
  if ((m = /^(?:do|would)\s+you\s+prefer\s+(.+?)\s+or\s+(.+)$/i.exec(s))) return `Tell me about the last time you chose between ${m[1]} and ${m[2]}. What did you pick?`;
  if (/^(?:did|do)\s+you\s+find\s+what\s+you\s+(?:were|are)\s+looking\s+for$/i.test(s)) return "Walk me through what you looked for last time, and what you found.";
  // "Are you the person who approves new tools?" becomes "Who approves new tools?".
  if ((m = /^(?:are|were)\s+you\s+the\s+(?:person|one|people)\s+who\s+(.+)$/i.exec(s))) return `Who ${m[1]}?`;
  // "Would you say you plan ahead?" is "Do you plan ahead?".
  if ((m = /^(?:would|do|did)\s+you\s+say\s+(?:that\s+)?you\s+(.+)$/i.exec(s))) return closedRewrite(`Do you ${m[1]}?`, job);
  if ((m = /^(?:do|did|don't|didn't)\s+you\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    const [v0, ...rest] = words(vp);
    const v = (v0 || "").toLowerCase();
    const obj = rest.join(" ");
    const trig = triggerRewrite(m[1], vp);
    if (trig) return trig;
    // "Do you like planning in spreadsheets?": the last time they did it.
    if (/^(?:like|love|enjoy|hate|mind|prefer)$/.test(v) && /^\w{3,}ing$/i.test(rest[0] || "")) return `Tell me about the last time you ${[past(baseOf(rest[0])), ...rest.slice(1)].join(" ")}. What happened?`;
    if (v === "trust" && obj) return `Tell me about the last time you used ${obj}. What did you do with ${isPlural(obj) ? "them" : "it"}?`;
    if ((v === "need" || v === "want") && obj) return `Tell me about the last time you needed ${swapAny(obj)}. What did you do?`;
    if (v === "wish" && /^you had\s+\S/i.test(obj)) return `Tell me about the last time you needed ${obj.replace(/^you had\s+/i, "")}. What did you do?`;
    if (v === "know" && obj) return `Tell me what you know about ${obj}, and where you learned it.`;
    if (v === "have" && /^to\s+\S/i.test(obj)) return `Tell me about the last time you had ${obj.replace(/\bevery\s+(\w+)/i, (_, n) => `${article(n)} ${n}`)}. What happened?`;
    if ((v === "have" || v === "own") && obj && !/^(?:to|got)\b/i.test(obj)) return `Tell me about your ${obj.replace(/^(?:a|an|any|some|your)\s+/i, "")}.`;
    if (!v || STATIVE.has(v)) return job ? jobQ(job) : CAME_UP;
    return `Tell me about the last time you ${pastVP(vp)}. What happened?`;
  }
  if ((m = /^(?:have|has|haven't|hasn't)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s))) {
    const [v0, ...rest] = words(swapAny(cleanVP(m[1])));
    const v = (v0 || "").toLowerCase();
    if (!v || v === "got") return job ? jobQ(job) : CAME_UP;
    if (job && /^(?:tried|used|seen|heard|noticed|found)$/.test(v)) return jobQ(job);
    // "Have you been using it long?": when they started.
    if (v === "been" && /ing$/i.test(rest[0] || "")) return `Tell me about when you started ${rest.join(" ").replace(/\s+(?:for\s+)?(?:long|a while|very long|for long)$/i, "")}. What was going on at the time?`;
    return `Tell me about the last time you ${[pastOfParticiple(v0, rest[0]), ...rest].join(" ")}. What happened?`;
  }
  if ((m = /^(?:can|could|can't|couldn't)\s+you\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    const r = /^(?:remember|recall)\s+(the (?:last|first) time .+)$/i.exec(vp);
    if (r) return `Tell me about ${r[1]}.`;
    return `Show me how you ${vp}. When did you last do it?`;
  }
  if (job) return jobQ(job, "Walk me through");
  if ((m = /^(?:are|were)\s+you\s+(?:happy|satisfied|pleased|unhappy|frustrated|annoyed|ok|okay|comfortable)\s+with\s+(.+)$/i.exec(s))) {
    return `Tell me about the last time you used ${cleanVP(m[1])}. What happened?`;
  }
  if ((m = /^(?:is|are|was|were|isn't|aren't|wasn't|weren't)\s+(?:the|your|our|this|that)\s+([a-z][\w-]*)/i.exec(s)) && useOf(m[1])) {
    return `Walk me through the last time you ${useOf(m[1])}. What happened?`;
  }
  if (/^(?:is|are|was|were|isn't|aren't|wasn't|weren't)\b/i.test(s) && eventOf(s)) return eventOf(s);
  return FALLBACK;
}

// Opinion words that carry the answer: "Isn't it a pain to rebuild the basket?"
const LOADED = String.raw`(?:hard|difficult|annoying|frustrating|painful|a pain|a hassle|tedious|stressful|confusing|slow|time-consuming|a waste of time|easy|easier|great|nice|better|faster)`;

function leadingRewrite(q, job) {
  if (job) return jobQ(job, "Walk me through");
  const s = bare(lead(q));
  let m;
  // "Isn't it hard to make decisions about pricing?": the last time they did it.
  if ((m = new RegExp(String.raw`\b(?:it|that|this)\s+(?:be\s+|is\s+|was\s+)?(?:\w+\s+){0,2}?${LOADED}\s+to\s+([a-z].+)$`, "i").exec(s))) {
    const vp = cleanVP(m[1]);
    if (vp) return `Walk me through the last time you ${pastVP(vp)}. What happened?`;
  }
  // "Don't you hate it when the delivery is late?": the last time it was, without the feeling.
  if ((m = /\b(?:when|whenever)\s+(.+)$/i.exec(s))) {
    const c = pastClause(m[1]);
    if (c) return `What happened the last time ${swapAny(c)}?`;
  }
  // "You plan the shop on Sundays, right?" and "Don't you check the order?": the same question, asked open.
  const st = s.replace(/,\s*(?:right|correct|yes|no|true|isn't it|don't you|didn't you|wasn't it|aren't you|won't you|wouldn't you|haven't you|doesn't it|didn't it)$/i, "");
  if ((m = /^you\s+(?!must\b|would\b|will\b|'d\b)([a-z]+)\s+(.+)$/i.exec(st)) && !STATIVE.has(m[1].toLowerCase())) return `Walk me through the last time you ${pastVP(cleanVP(`${m[1]} ${m[2]}`))}. What happened?`;
  if ((m = /^(?:don't|didn't|doesn't)\s+you\s+(.+)$/i.exec(st))) return closedRewrite(`Do you ${m[1]}?`, null);
  if ((m = /^(?:isn't|wasn't|aren't|weren't)\s+(.+)$/i.exec(st))) {
    const r = closedRewrite(`Is ${m[1]}?`, null);
    if (r !== FALLBACK) return r;
  }
  if (/^why\s+did\s+you\s+find\s+(?:it|that|this)\b/i.test(s)) return "Walk me through what happened, step by step.";
  if (eventOf(s)) return eventOf(s);
  if (/\brather\b/i.test(s)) return GOT_DONE;
  // "What do you hate about the current process?": the last time they went through it.
  if ((m = /\b(?:the|your|our)\s+(?:current\s+|old\s+|new\s+|existing\s+)?([a-z][\w-]*)\b/i.exec(s)) && useOf(m[1])) return `Walk me through the last time you ${useOf(m[1])}. What happened?`;
  return "Walk me through the last time this came up. What happened?";
}

/* --------------------------------------------------------------- rules */

// Two asks joined by "and": "How do you plan the shop and what do you buy?" A request ("Tell me about the
// last time you shopped and what you bought") is one story, unless it tucks a yes or no question in with "whether".
const DOUBLE = /\s(?:,\s*)?and\s+(?=(?:what|how|why|when|where|who|which|do|does|did|is|are|was|were|would|will|can|could|have|has|whether\s+(?:anything|anyone|anybody|something|someone))\b)/i;
const WHETHER = /\s(?:,\s*)?and\s+whether\s+(?:anything|anyone|anybody|something|someone)\b/i;
// A yes or no opener stays open when it asks for a story ("Can you tell me how...") or when a question word comes
// straight after remember, recall, know or notice ("Do you remember when..."). Anywhere else "how", "what", "who",
// "which", "when" and "where" join clauses, so "Is that what you expected?" and "Do you check your order when it
// arrives?" stay closed.
const OPEN = [
  /\b(?:tell(?:ing)?|walk(?:ing)?|talk(?:ing)?|show(?:ing)?|tak(?:e|ing)) me\b/i,
  /\b(?:can|could|would|will) you (?:please )?(?:describe|explain|share)\b/i,
  /\bmind\s+(?:telling|sharing|describing|explaining|walking|showing|talking|taking)\b/i,
  /\b(?:remember|recall|know|notice|forget|find out)\s+(?:how|what|why|who|whom|which|when|where|whether)\b/i,
  /\b(?:remember|recall)\s+(?:the|a|an|your)\s+(?:last|first)\b/i,
  /\b(?:anything|anyone|anybody|something|someone) else\b/i,
];
// "You'd had enough" is the past, not the future: "you'd" before a participle.
const PAST_PERFECT = String.raw`(?:\w+ly\s+)?(?:have|had|been|already|just|never|ever|got|gotten|done|gone|seen|taken|given|made|found|bought|paid|sent|left|lost|met|said|told|thought|felt|kept|heard|held|brought|built|spent|sold|known|chosen|written|spoken|forgotten|begun|broken|agree)\b|(?:\w+ly\s+)?\w+[^e]ed\b`;
const PRODUCT_NOUNS = "app|apps|idea|ideas|feature|features|design|designs|prototype|product|tool|screen|screens|version|recap|recaps|dashboard|button|setting|settings|update|redesign|concept|mock-?ups?|onboarding|interface|layout|demo|flow|page|email|emails|experience|service|platform|website|site|bot|assistant|template|templates|planner|widget|summary|summaries|recordings?";
const OBJ = String.raw`(?:our|my|this|that|it|these|those|the\s+(?!(?:old|previous|former|last|other)\b)(?:[\w'-]+\s+){0,3}?(?:${PRODUCT_NOUNS}))\b`;
// "What did you use before this app?" and "How did you hear about this tool?" are not pitches.
const NOT_AFTER = String.raw`(?<!\b(?:before|instead of|than|from|with|into|to|on|hear about|heard about|find out about|found out about|learn about|learned about)\s)`;

/**
 * The checks, as data: the patterns each looks for, how serious it is, what is
 * wrong and how to rewrite it. A rule fires when any pattern matches and no
 * `unless` pattern does. `prep` readies the question first.
 */
export const RULES = [
  {
    id: "future",
    label: "Future hypothetical",
    severity: "bad",
    prep: unpolite,
    patterns: [
      /\b(?:would|will)\s+you\b/i,
      /\bif\s+(?:we|you|there|it|they)\s+(?:built|build|made|make|added|add|launched|launch|offered|offer|had|have|were|was|created|create|released|introduced|gave|could|changed|removed|dropped|cut|lowered|raised)\b/i,
      /\bcould you see yourself\b/i,
      /\bhow likely (?:are|would) you\b/i,
      /\b(?:are|were) you (?:going|planning|hoping|intending|likely) to\b|\b(?:are|were) you thinking (?:of|about)\b/i,
      /\bdo you (?:plan|intend|expect|hope) to\b/i,
      /\bdo you think\b[^?]*\b(?:would|will)\b|\bdo you think you(?:'d|'ll)\b/i,
      /\byou(?: would| will|'ll)\s+(?!have\b)[a-z]/i,
      new RegExp(String.raw`\byou'd\s+(?!${PAST_PERFECT})[a-z]`, "i"),
      /\b(?:would|will) (?:it|that|this|they) (?:be|help|make|work|save|change|cost|fit)\b/i,
      /\b(?:would|will) (?:a|an|the|your|their|our)\s+\w+(?:\s+\w+)?\s+(?:be|help|make|work|save|change|use|want|need|like|pay|buy|try|switch|keep|cost|fit)\b/i,
      /^(?:would|will)\s+(?:a|an|the|this|that|it|they|your|their)\b/i,
      /\bwhat would (?:make|get|convince|persuade|stop|help) you\b|\bwhat would it take\b/i,
      /\b(?:ideal|dream|perfect) (?:[\w'-]+ ){0,2}?(?:product|tool|app|solution|version|setup|service|platform|feature|workflow|process|week|day|weekend)\b/i,
      /\bshould (?:we|i) (?:build|add|make|offer|change|launch|create|design)\b/i,
      /\bimagine\b|\bwhat if\b|\bin the future\b/i,
    ],
    message: "People are poor at predicting what they would do, and kind when they guess, so a yes here means nothing.",
  },
  {
    id: "compliment",
    label: "Fishing for a compliment",
    severity: "bad",
    patterns: [
      new RegExp(String.raw`^(?:(?:so|and|okay|ok|but),?\s+)?(?:do|did|don't|didn't) you (?:like|love|enjoy|prefer)\b[^?]*?\b${OBJ}`, "i"),
      new RegExp(String.raw`\bwhat (?:do|did) you (?:like|love|enjoy) (?:most |best )?about\s+${OBJ}`, "i"),
      /\bwhat do you think (?:of|about)\b(?!\s+(?:when|while|before|after|if|during|whenever)\b)/i,
      new RegExp(String.raw`\bwhat did you think (?:of|about)\s+${OBJ}`, "i"),
      /\bwhat do you think\s*\?*$|\b(?:any )?thoughts\s*\?+$/i,
      /\bhow (?:much )?do you (?:like|love)\b/i,
      new RegExp(String.raw`\bhow do you feel about\s+${OBJ}`, "i"),
      /\bwhat(?:'s| is| was) your (?:honest |overall |first |gut )?(?:opinion|impression|view|take|verdict) (?:of|on|about)\b/i,
      /\bdo you find (?:it|our|this|the)\b[^?]*\b(?:useful|helpful|easy|valuable|intuitive|clear|simple)\b/i,
      /\b(?:is|was) (?:it|this|that|our \w+) (?:useful|helpful|easy|good|valuable|intuitive|clear|simple)\b/i,
      /\b(?:rate|score) (?:our|the|this|it)\b|\bon a scale of\b/i,
      /\bfavou?rite (?:feature|part|thing|screen|bit)\b/i,
      /\bhow (?:satisfied|happy|pleased|delighted) (?:are|were) you\b|\bhow (?:was|is) your experience\b/i,
      /\b(?:good|great|bad|smart|useful) idea\b/i,
    ],
    message: "Praise is free to give and polite by default, so it tells you nothing about what people do.",
  },
  {
    id: "leading",
    label: "Leading",
    severity: "bad",
    patterns: [
      /^(?:(?:so|and|but|okay|ok),?\s+)?(?:isn't|wasn't|aren't|weren't|don't|doesn't|didn't|won't|wouldn't|haven't|hasn't|can't|couldn't|shouldn't)\b/i,
      /\b(?:don't|do not|didn't|did not) you (?:think|agree|find|feel|hate|love|wish)\b/i,
      /\bwouldn't (?:it|you|that)\b|\b(?:isn't|wasn't) (?:it|that|this)\b|\baren't (?:you|they)\b/i,
      /\bhow (?:great|nice|cool|easy|helpful|useful|much easier|much better|much faster) (?:would|is|was|it|will)\b/i,
      /\bhow (?:frustrating|annoying|painful|hard|difficult|stressful|tedious|bad|confusing|awful|terrible|irritating|time-consuming)\b/i,
      /\b(?:do|did|don't|didn't) you (?:find|feel)\b[^?]*\b(?:frustrating|annoying|painful|hard|difficult|confusing|tedious|stressful|slow|a pain|a hassle|a waste)\b/i,
      /\b(?:is|was|are|were) (?:it|that|this|the \w+|your \w+) (?:a bit |too |really |so |quite )?(?:frustrating|annoying|painful|confusing|a pain|a hassle)\b/i,
      /\b(?:surely|obviously)\b/i,
      /\b(?:would|do|don't) you agree\b|\byou(?:'d| would) agree\b/i,
      /\bmust (?:be|have been) (?:annoying|frustrating|painful|hard|difficult|a pain|a hassle|stressful)\b|\byou must (?:find|feel|hate|love|be|have)\b/i,
      /,\s*(?:right|correct|yes|no|true|isn't it|don't you|didn't you|wasn't it|aren't you|won't you|wouldn't you|haven't you|doesn't it|didn't it)\s*\?+\s*$/i,
      /\bwhat do you (?:hate|dislike)\b/i,
    ],
    message: "The question carries the answer you hope for, and people agree to be helpful.",
  },
  {
    id: "closed",
    label: "Yes or no",
    severity: "warn",
    patterns: [
      /^(?:(?:so|and|okay|ok|but),?\s+)?(?:do|does|did|is|are|was|were|can|could|would|will|have|has|had|should|shall|am|may|might|must|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|can't|couldn't|wouldn't|won't|haven't|hasn't|shouldn't)\b/i,
    ],
    unless: OPEN,
    message: "You get one word back, and no story to learn from.",
  },
  {
    id: "double",
    label: "Two questions in one",
    severity: "warn",
    patterns: [
      /\?[^?]*\?/,
      new RegExp(String.raw`^(?!${ASKING.source.slice(1)}).*${DOUBLE.source}`, "i"),
      WHETHER,
    ],
    message: "People answer one half, often the easier one, and the other goes unanswered.",
  },
  {
    id: "pitching",
    label: "Pitching",
    severity: "bad",
    patterns: [
      new RegExp(String.raw`${NOT_AFTER}\bour\s+(?:app|apps|product|products|feature|features|solution|tool|platform|service|idea|concept|prototype|design|offering|beta)\b`, "i"),
      /\bour\s+(?:new|latest|upcoming|next|planned)\b/i,
      new RegExp(String.raw`${NOT_AFTER}\b(?:my|this)\s+(?:app|idea|product|feature|tool|solution|prototype|concept|design|mock-?up)\b`, "i"),
      /\bwe(?:'re| are)\s+(?:building|launching|making|designing|working on|thinking (?:of|about)|planning|considering|exploring|adding|testing|developing|creating|releasing)\b/i,
      /\bwe(?:'ve| have)?\s+(?:just\s+)?(?:built|launched|designed|released|developed)\b/i,
      /\bour (?:team|company|startup) (?:built|is building|made|has built|launched|is launching|designed)\b/i,
      /\b(?:we|i) (?:want|plan|hope|intend) to (?:build|launch|add|make|offer|release)\b/i,
    ],
    message: "Once people know what you are building, they talk about it instead of their own life.",
  },
  {
    id: "price",
    label: "Price hypothetical",
    severity: "bad",
    patterns: [
      /\bhow much (?:would|will|could|might|should) (?:you|your \w+|they|the \w+|people|a \w+|an \w+|it|this|that)\s+(?:be willing to\s+)?(?:pay|spend|cost|charge)\b/i,
      /\b(?:would|will|might) you (?:be willing to |be happy to |be prepared to |consider )?(?:pay|spend)\b|\byou(?:'d| would) (?:be willing to |be happy to )?(?:pay|spend)\b/i,
      /\bwhat would you (?:pay|spend)\b|\b(?:willing|happy|prepared|ready|expect|want) to (?:pay|spend)\b/i,
      /\b(?:would|will|might)\s+(?:your|their|the|people|anyone)\s+(?:\w+\s+)?(?:pay|spend)\b/i,
      /\bif\s+(?:it|this|that|they|seats?|the \w+|\w+s)\s+(?:were|was|cost)\s+(?:free|cheaper|less)\b/i,
      /\bwhat (?:price (?:would|should|will|might)|would it be worth|is it worth|would you charge)\b|\b(?:would|will) (?:it|that|this) be worth\b/i,
      /\bworth (?:paying|[$\u00a3\u20ac]|\d)|\bworth the (?:money|price|cost)\b|\bworth (?:it )?to you\b/i,
      /\b(?:would|will|might)\b[^.?]*\b(?:pay|spend) (?:extra|more) for\b/i,
      /\b(?:fair|right|reasonable) price\b|\bprice (?:is )?(?:fair|reasonable|right|ok|okay)\b|\bprice should\b/i,
      /^(?:is|isn't|was|would|will|does|do you think)\b[^?]*[$\u00a3\u20ac]\s?\d|\b(?:would|will|could|should|might)\b[^?]*[$\u00a3\u20ac]\s?\d/i,
      /[$\u00a3\u20ac]\s?\d[^?]*\btoo (?:much|expensive|pricey)\b|\btoo (?:expensive|pricey)\b|\b(?:be|is|was|seem)\s+too\s+much\s*\?*$/i,
      /\b(?:would|will|could|might)\b[^?]*\b(?:a fiver|a tenner|\d+\s*(?:pounds|dollars|euros|quid|bucks|pence|cents))\b/i,
    ],
    message: "What people say they would pay is not what they pay. Ask what the problem cost them the last time, or what they pay now.",
  },
  {
    id: "why",
    label: "Why opener",
    severity: "warn",
    patterns: [/^(?:(?:so|and|but|okay|ok|then|now),?\s+)?why\b/i],
    // Fitzpatrick's own "Why do you bother?" is one of the good questions.
    unless: [/^(?:(?:so|and|but|okay|ok),?\s+)?why do you bother\b/i],
    message: "It can sound like an accusation, and people answer it with a reason made up on the spot.",
  },
  {
    id: "general",
    label: "Generality",
    severity: "warn",
    patterns: [
      /\b(?:usually|typically|typical|normally|generally|in general|always|tend to|on average|most of the time|how often|as a rule)\b|\b(?:a|your) (?:normal|average) (?:week|day|month|weekend|morning|evening|shop|order)\b/i,
      /\b(?:have|has|do|does|did)\s+(?:you|they|it|anyone|anybody|people)\s+ever\b/i,
      /^(?:(?:so|and),?\s+)?how do you\s+(?!(?:mean|know|spell|feel|think|say|pronounce|like)\b|find (?:it|that|this|them)\b)\w/i,
      /\bwhat do you (?:do|use|try)\s+(?:when|whenever|if)\b/i,
      /\b(?:do|does)\s+(?:you|they)\b[^?]*\b(?:every|each)\s+(?:week|day|month|time|morning|evening|night|weekend|year)\b/i,
    ],
    // "Tell me about a week when you always seemed to run out of time" asks for one real week.
    unless: [/^(?:(?:tell|walk|talk|take) me|what happened)\b[^?]*\b(?:(?:a|an|the|that) (?:week|day|time|month|meeting|shop|order|call) (?:when|where)|the (?:last|first|worst|best|hardest|most recent) (?:time|week|day|month|meeting|shop|order|call))\b/i],
    message: "People describe the ideal version of themselves; the last real time is more honest.",
  },
];
for (const r of RULES) r.test = (q) => matches(r, q).length > 0;

/** The indexes of a rule's patterns that a question matches; none if an `unless` pattern does. */
export function matches(rule, q) {
  const s = rule.prep ? rule.prep(String(q)) : String(q).trim();
  if ((rule.unless || []).some((re) => re.test(s))) return [];
  return rule.patterns.map((re, i) => (re.test(s) ? i : -1)).filter((i) => i >= 0);
}

/** The questions inside a double-barrelled one. A request half stays a request. */
export function splitAsks(q) {
  const s = String(q).trim();
  const parts = (s.match(/\?/g) || []).length > 1 ? s.split(/(?<=\?)\s*/) : s.split(DOUBLE);
  return parts
    .map((p) => bare(p.replace(/^,\s*/, "")).replace(/[,;:\s]+$/, ""))
    .filter(Boolean)
    .map((p) => {
      const w = /^whether\s+(anything|something|anyone|anybody|someone)\s+(.+)$/i.exec(p);
      if (w) return /^any(?:thing)?$|^something$/i.test(w[1]) ? `What, if anything, ${w[2]}?` : `Who, if anyone, ${w[2]}?`;
      return ASKING.test(p) ? `${cap1(p)}.` : `${cap1(p)}?`;
    });
}

const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

/** Every rule a question breaks, in the order of RULES. */
export function check(q) {
  return RULES.filter((r) => r.test(q)).map((r) => r.id);
}

/** The rewrite for one question, from the most serious problem it has. */
export function rewrite(q, ids = check(q)) {
  const has = new Set(ids);
  if (!has.size) return q;
  const out = draft(q, has);
  // A rewrite that kept the question's own pitch or compliment ("joining our beta") is no rewrite.
  if (has.has("double") || !out.split("\n").some((l) => RULES.some((r) => r.severity === "bad" && r.test(l)))) return out;
  const job = jobFor(q);
  return job ? jobQ(job) : PROBLEM;
}

function draft(q, has) {
  if (has.has("double")) {
    return splitAsks(q)
      .map((h) => {
        const inner = check(h).filter((id) => id !== "double");
        return inner.length ? rewrite(h, inner) : h;
      })
      .join("\n");
  }
  const job = jobFor(q);
  if (has.has("price")) return priceRewrite(q, job);
  if (has.has("future")) {
    const r = futureRewrite(q, job);
    if (r) return r;
  }
  if (has.has("compliment")) return complimentRewrite(q, job);
  if (has.has("pitching")) return job ? jobQ(job) : /\b(?:use|using|used|try|trying|tried)\b/i.test(q) ? LAST_USE : PROBLEM;
  if (has.has("leading")) return leadingRewrite(q, job);
  if (has.has("why")) return whyRewrite(q);
  if (has.has("general")) {
    const r = generalRewrite(q);
    if (r) return r;
  }
  if (has.has("future")) return job ? jobQ(job) : PROBLEM;
  if (has.has("closed")) return closedRewrite(q, job);
  return job ? jobQ(job) : CAME_UP;
}

/* ------------------------------------------------------ the switch set */

/** Bob Moesta and Chris Spiek's four forces: two push people to change, two hold them back. Two questions each. */
export const FORCES = [
  { id: "push", title: "Push", blurb: "What went wrong with the old way", qs: ["Take me back to the day you first thought {from} had stopped working. What had just happened?", "Before you looked for something else, what did you try to make {from} work?"] },
  { id: "pull", title: "Pull", blurb: "What drew them to the new way", qs: ["Tell me about the first time you heard about {to}. What did you hope would change?", "What did {to} promise that {from} could not?"] },
  { id: "anxiety", title: "Anxiety", blurb: "What worried them about the new way", qs: ["What, if anything, nearly stopped you from trying {to}?", "What did you worry would go wrong in your first week with {to}?"] },
  { id: "habit", title: "Habit", blurb: "What kept them in the old way", qs: ["What about {from} did you not want to give up?", "What do you still do the old way, even now?"] },
];

// Spoken by the interviewer, "your product" would mean the participant's product, so the defaults stay neutral.
export const SWITCH_DEFAULTS = { from: "the old way", to: "the new way" };

const tidy = (x) => String(x ?? "").trim().replace(/[.?!,;:]+$/, "").trim();

/** The eight switch questions, filled in with what they switched from and to. */
export function forces(from, to) {
  const f = tidy(from) || SWITCH_DEFAULTS.from;
  const t = tidy(to) || SWITCH_DEFAULTS.to;
  return FORCES.map((x) => ({ ...x, qs: x.qs.map((q) => cap1(q.replaceAll("{from}", f).replaceAll("{to}", t))) }));
}

/* --------------------------------------------------------------- parse */

// A line counts as a question when it ends with a question mark or opens like one. Notes to the interviewer
// ("Thank them for their time.") and headings ("Warm-up") are skipped.
const ASKS = /^(?:(?:so|and|but|okay|ok|now|then|finally|lastly),?\s+)?(?:what|what's|how|how's|why|who|who's|whom|whose|which|when|where|do|does|did|is|are|was|were|can|could|would|will|have|has|had|should|shall|am|may|might|must|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|can't|couldn't|wouldn't|won't|haven't|hasn't|shouldn't|(?:tell|walk|talk|show|take) me|(?:describe|explain) (?:how|what|why|when|where|who|your|the (?:last|first)|a time))\b/i;
// A bullet, a number or a "Q2:" in front: "-", "*", "1.", "1)", "(a)", "#3", "2 -", "Q2:". "2.5 hours" is not a number in front.
const MARK = /^(?:[-*\u2022+\u25cf\u25cb\u25e6\u25aa\u2023\u2013\u2014]|\(?\d+(?:\.(?!\d)|\))|\d+\s+[-\u2013\u2014]|#\d+[.):]?|\(?[a-z]\)|q\d+[:.)])\s*/i;

/** One question per line. Blank lines, lines that start with # (but not #1), headings and notes are skipped. */
export function parse(text, opts = {}) {
  const src = String(text ?? "").replace(/\r\n?/g, "\n");
  const questions = [];
  let lines = 0;
  src.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (!line || (line.startsWith("#") && !/^#\d/.test(line)) || /:$/.test(line)) return;
    lines++;
    const q = line.replace(MARK, "").replace(MARK, "").trim();
    if (q && (/\?\s*$/.test(q) || ASKS.test(q))) questions.push({ n: i + 1, text: q });
  });
  if (!questions.length) {
    throw new Error(
      lines
        ? "None of these lines reads as a question. Put one question per line, as you would ask it, ending with a question mark."
        : "Paste your interview guide first: one question per line. Lines that start with # are skipped."
    );
  }
  return { questions, from: opts?.from, to: opts?.to };
}

/* ------------------------------------------------------------- compute */

export function compute(model, opts = {}) {
  const items = model.questions.map((q, i) => {
    const ids = check(q.text);
    const found = ids.map((id) => RULE_BY_ID[id]);
    return {
      ...q,
      i: i + 1,
      ids,
      findings: found.map((r) => ({ id: r.id, label: r.label, severity: r.severity, message: r.message })),
      severity: found.some((r) => r.severity === "bad") ? "bad" : found.length ? "warn" : "ok",
      rewrite: ids.length ? rewrite(q.text, ids) : q.text,
    };
  });
  const clean = items.filter((x) => !x.ids.length).length;
  const flagged = items.length - clean;
  const bad = items.filter((x) => x.severity === "bad").length;
  const score = items.length ? clean / items.length : NaN;
  // A guide with a must-fix question is never green, however many clean questions it has.
  const tone = score >= 0.8 && !bad ? "ok" : score >= 0.5 ? "warn" : "bad";
  const from = tidy(opts.from ?? model.from) || SWITCH_DEFAULTS.from;
  const to = tidy(opts.to ?? model.to) || SWITCH_DEFAULTS.to;
  const counts = Object.fromEntries(RULES.map((r) => [r.id, items.filter((x) => x.ids.includes(r.id)).length]));
  return { items, total: items.length, clean, flagged, bad, score, tone, counts, from, to, forces: forces(from, to) };
}

/* -------------------------------------------------------------- output */

const listOf = (items, last = "and") => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`);
// 199 clean of 200 is not 100%, while a question is flagged.
const scoreText = (r) => pct(r.flagged ? Math.min(r.score, 0.99) : r.score, 0);

function readText(r) {
  if (!r.flagged) {
    return {
      tone: "ok",
      text: "No question invites a guess, a compliment or a one-word answer. Check that each one points at a real moment, such as the last time, then add the switch questions below and spend the time you saved on recruiting people who switched recently.",
    };
  }
  // The must-fix questions, by what they ask about.
  const topics = [r.counts.future && "the future", r.counts.price && "price", (r.counts.pitching || r.counts.compliment) && "your idea"].filter(Boolean);
  const why = topics.length
    ? `: questions about ${listOf(topics, "or")}${r.counts.leading ? ", and leading ones," : ""} make a weak idea look validated`
    : r.counts.leading
      ? ": leading questions make a weak idea look validated"
      : "";
  const opener = r.total === 1 ? "Your one question" : `${fmt(r.flagged)} of ${fmt(r.total)} questions`;
  // Which rewrites to make first: the must-fix ones, unless every flagged question is one.
  const swap = !r.bad
    ? `Swap in the ${r.flagged === 1 ? "rewrite" : "rewrites"}`
    : r.bad === r.flagged
      ? `Swap in ${r.flagged === 1 ? "the rewrite" : `all ${fmt(r.flagged)} rewrites`}${why}`
      : `Swap in the rewrites, starting with ${r.bad === 1 ? "the one" : `the ${fmt(r.bad)}`} marked must fix${why}`;
  return {
    tone: r.tone,
    text: `${opener} would get you opinions, guesses or one-word answers. ${swap}. Then add the switch questions, so each interview follows one real switch from the first thought to the first weeks after it.`,
  };
}

function watchList() {
  return [
    "Rob Fitzpatrick's three rules in The Mom Test: talk about their life, not your idea; ask about specifics in the past, not generics or the future; and talk less and listen more.",
    "A compliment is not data. If someone says they love it, ask what they did the last time they had the problem.",
    "Recruit people who switched in the last 30 to 90 days, and a few who nearly switched and did not. Their timeline is still fresh.",
    "The rewrites are a starting point. Read each one aloud, put it in your own words if it would sound odd, and keep the past tense. If it asks about something they have never done, that is an answer too: ask what they did instead.",
    "The checker reads wording, not meaning or tone. A clean question can still be vague, so point each one at a real moment, and a clean question asked in a hopeful voice still leads.",
  ];
}

export function render(r) {
  const stats = statRow([
    { k: "Questions", v: fmt(r.total) },
    { k: "Clean", v: fmt(r.clean), tone: r.clean ? "ok" : "" },
    { k: "Flagged", v: fmt(r.flagged), sub: r.bad ? `${fmt(r.bad)} must fix` : "", tone: r.bad ? "bad" : r.flagged ? "warn" : "ok" },
    { k: "Score", v: scoreText(r), sub: "share of clean questions", tone: r.tone },
  ]);
  const list = r.items
    .map((x) => {
      if (!x.ids.length) {
        return `<div class="plint-row is-ok"><span class="iq-n">Question ${fmt(x.i)}</span><q>${esc(x.text)}</q><p class="iq-keep">Keep it. Nothing in the wording invites a guess, a compliment or a one-word answer.</p></div>`;
      }
      const lines = x.rewrite.split("\n");
      return `<div class="plint-row is-${x.severity}">
          <span class="iq-n">Question ${fmt(x.i)}, ${x.severity === "bad" ? "must fix" : "worth fixing"}</span>
          <q>${esc(x.text)}</q>
          <ul>${x.findings.map((f) => `<li><b>${esc(f.label)}.</b> ${esc(f.message)}</li>`).join("")}</ul>
          <p class="fix">${lines.length > 1 ? `Ask instead, as ${fmt(lines.length)} questions: ${lines.map(esc).join("<br>")}` : `Ask instead: ${esc(lines[0])}`}</p>
        </div>`;
    })
    .join("");
  const set = `<section class="iq-forces" aria-label="Switch interview questions">
      <h4 class="iq-h">A switch interview, from ${esc(r.from)} to ${esc(r.to)}</h4>
      <p class="iq-sub">Bob Moesta and Chris Spiek's four forces: push and pull move people to change, anxiety and habit hold them back. Start with the push, then follow their timeline from the first thought to the first weeks after, and listen for all four.</p>
      <div class="iq-grid">
        ${r.forces
          .map(
            (f) => `<div class="iq-force is-${f.id}">
            <b>${esc(f.title)}</b><small>${esc(f.blurb)}</small>
            <ol>${f.qs.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>
          </div>`
          )
          .join("")}
      </div>
    </section>`;
  const v = readText(r);
  return `
    ${stats}
    <div class="iq-findings">
      <h4 class="iq-h">Your guide, question by question</h4>
      <div class="plint">${list}</div>
    </div>
    ${set}
    ${verdict(esc(v.text), v.tone, "The read")}
    ${notes(watchList().map(esc))}`;
}

export function summary(r) {
  const lines = [`Interview guide, checked: ${fmt(r.total)} ${r.total === 1 ? "question" : "questions"}, ${fmt(r.clean)} clean, ${fmt(r.flagged)} rewritten. Score ${scoreText(r)}.`, "", "The guide, rewritten:"];
  for (const x of r.items) {
    const parts = x.rewrite.split("\n");
    // A question split in two keeps its number, with a letter for each half.
    parts.forEach((line, k) => lines.push(`${x.i}${parts.length > 1 ? "abcdefgh"[k] || "" : ""}. ${line}`));
    if (x.ids.length) lines.push(`   (was "${x.text}": ${x.findings.map((f) => f.label.toLowerCase()).join(", ")})`);
  }
  lines.push("", `Switch interview, from ${r.from} to ${r.to}:`);
  for (const f of r.forces) {
    lines.push(`${f.title}: ${f.blurb.toLowerCase()}`);
    for (const q of f.qs) lines.push(`- ${q}`);
  }
  lines.push("", "Made with the question checker play, AI Workflow Handbook.");
  return lines.join("\n");
}

/* --------------------------------------------------------------- mount */

const textField = (name, label, value, hint = "") =>
  `<label class="pf"><span>${esc(label)}</span><span class="pf-in"><input type="text" name="${esc(name)}" value="${esc(value)}" autocomplete="off"></span>${hint ? `<small>${esc(hint)}</small>` : ""}</label>`;

function controls(v) {
  const c = { ...SWITCH_DEFAULTS, ...(v || {}) };
  return `<fieldset class="iq-switch">
      <legend>What did they switch from, and to?</legend>
      <div class="pf-grid">
        ${textField("from", "From", c.from, "The old way, in a few words")}
        ${textField("to", "To", c.to, "What they switched to, such as your product")}
      </div>
    </fieldset>`;
}

function readControls(form) {
  const get = (n) => form.querySelector(`[name="${n}"]`)?.value ?? "";
  return { from: get("from"), to: get("to") };
}

export const TEMPLATE = {
  name: "interview-guide-template.txt",
  text: `# One question per line. Lines that start with # are skipped.
Tell me about the last time you <did the thing>.
What happened just before that?
What did you try first?
Would you use a tool that did it for you?
What do you think of our idea?`,
};

/** One case's example, start to finish, without a page: what scripts/plays-check.mjs runs. */
export function run(d = {}) {
  const c = d.controls || {};
  return compute(parse(d.text || "", c), c);
}

export function mount(root) {
  return mountWorkbench(root, {
    data: pageData(root),
    inputLabel: "Your interview guide, one question per line",
    inputHelp: "Paste the questions as you would ask them, one per line. Numbers and bullets are fine. Headings, notes to yourself and lines that start with # are skipped. The checker reads English only.",
    template: TEMPLATE,
    rows: 12,
    ownBrief: "Paste your own draft guide, one question per line, and say what the people you interview switched from and to.",
    controls,
    readControls,
    ownControls: SWITCH_DEFAULTS,
    parse,
    compute,
    render,
    summary,
  });
}

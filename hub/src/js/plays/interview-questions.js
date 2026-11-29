// hub/src/js/plays/interview-questions.js
//
// Play: ask interview questions that get the truth. The reader pastes a draft
// interview guide, one question per line, and a checker flags every question
// that invites a guess, a compliment or a one-word answer, with a rewrite that
// asks about something that actually happened. The rules come from Rob
// Fitzpatrick's The Mom Test (talk about their life, specifics in the past, no
// pitching); the switch questions below the findings come from Bob Moesta's
// forces of progress (push, pull, anxiety and habit).
//
// Every rule is a row of data in RULES and every rewrite comes from a template
// that reuses the question's own words where it can find them. Nothing is
// guessed by a model, so the same guide always gets the same result, and
// interview-questions.test.mjs pins it.

import { mountWorkbench, pageData, statRow, verdict, notes, fmt, pct, esc } from "./_lib.js";

/* ------------------------------------------------------------ grammar */

const IRREGULAR = {
  be: "were", become: "became", begin: "began", break: "broke", bring: "brought", build: "built", buy: "bought", catch: "caught", choose: "chose",
  come: "came", cut: "cut", do: "did", draw: "drew", drink: "drank", drive: "drove", eat: "ate", fall: "fell", feel: "felt", find: "found", fly: "flew",
  forget: "forgot", get: "got", give: "gave", go: "went", grow: "grew", have: "had", hear: "heard", hide: "hid", hit: "hit", hold: "held", keep: "kept",
  know: "knew", lead: "led", leave: "left", lend: "lent", let: "let", lose: "lost", make: "made", mean: "meant", meet: "met", pay: "paid", put: "put",
  quit: "quit", read: "read", ride: "rode", ring: "rang", rise: "rose", run: "ran", say: "said", see: "saw", seek: "sought", sell: "sold", send: "sent",
  set: "set", shut: "shut", sit: "sat", sleep: "slept", speak: "spoke", spend: "spent", split: "split", stand: "stood", steal: "stole", stick: "stuck",
  swim: "swam", take: "took", teach: "taught", tell: "told", think: "thought", throw: "threw", understand: "understood", wake: "woke", wear: "wore",
  win: "won", write: "wrote", prefer: "preferred", refer: "referred", admit: "admitted", commit: "committed", submit: "submitted", regret: "regretted",
  permit: "permitted", occur: "occurred", transfer: "transferred", upset: "upset",
};
const PARTICIPLE = {
  taken: "took", given: "gave", written: "wrote", chosen: "chose", done: "did", gone: "went", been: "went", seen: "saw", eaten: "ate", spoken: "spoke",
  forgotten: "forgot", begun: "began", broken: "broke", driven: "drove", flown: "flew", grown: "grew", known: "knew", ridden: "rode", risen: "rose",
  shown: "showed", stolen: "stole", thrown: "threw", worn: "wore", got: "got", gotten: "got",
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
    "require browse arrange engage charge judge merge page stage trade shape argue issue care cause raise phone vote").split(" ")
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

const article = (word) => (/^[aeiou]/i.test(word) ? "an" : "a");
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);
const bare = (q) => String(q).trim().replace(/[?.!]+$/, "").trim();

/* ---------------------------------------------------- jobs behind ideas */

/**
 * The job behind a feature, so a question about a solution can be turned into
 * a question about the last time the person did the job. `past` slots into
 * "the last time you ___"; `noun` into "what does ___ cost you".
 */
export const JOBS = [
  { re: /\b(?:re-?order(?:ing|ed|s)?|order(?:ing)? again|repeat (?:order|basket|shop)|usual (?:shop|basket|order)|last week's (?:shop|basket|order)|one[- ]tap)\b/i, past: "repeated a shop", noun: "repeating a shop" },
  { re: /\b(?:substitut\w*|swap(?:ped|s)?|missing items?|out of stock)\b/i, past: "had an item swapped or missing", noun: "having items swapped or missing" },
  { re: /\b(?:delivery slots?|time slots?|slots?)\b/i, past: "booked a delivery slot", noun: "booking a delivery slot" },
  { re: /\b(?:basket|cart|shopping list|grocery list)\b/i, past: "built your basket", noun: "building your basket" },
  { re: /\b(?:meal plan\w*|meals?|recipes?)\b/i, past: "planned the week's meals", noun: "planning the week's meals" },
  { re: /\b(?:decisions?|decided)\b/i, past: "checked what was actually decided in a meeting", noun: "checking what was decided" },
  { re: /\baction items?\b/i, past: "chased an action from a meeting", noun: "chasing actions from a meeting" },
  { re: /\b(?:recordings?|re-?watch\w*)\b/i, past: "checked something in a meeting recording", noun: "checking something in a recording" },
  { re: /\b(?:recaps?|summar(?:y|ies|ise|ize)|meeting notes)\b/i, past: "followed up after a meeting", noun: "following up after a meeting" },
  { re: /\b(?:view[- ]only|guest link|share (?:by|via|with) (?:a )?link)\b/i, past: "showed your work to someone outside the tool", noun: "showing your work to someone outside the tool" },
  { re: /\b(?:invit\w*|teammates?|colleagues?|second person|add (?:a )?(?:member|seat|user))\b/i, past: "brought a colleague into a tool", noun: "bringing a colleague into a tool" },
  { re: /\b(?:share|sharing|send (?:it|them) on|forward\w*)\b/i, past: "passed something on to colleagues", noun: "passing things on to colleagues" },
  { re: /\b(?:remind\w*|notifications?|alerts?|nudges?)\b/i, past: "forgot something you meant to do", noun: "forgetting something you meant to do" },
  { re: /\b(?:search\w*|filters?)\b/i, past: "looked for something specific", noun: "looking for something specific" },
  { re: /\b(?:export\w*|import\w*|integrations?|integrate|sync\w*)\b/i, past: "moved information from one tool to another", noun: "moving information between tools" },
  { re: /\b(?:dashboards?|reports?|reporting|charts?)\b/i, past: "pulled numbers together for someone", noun: "pulling numbers together" },
  { re: /\btemplates?\b/i, past: "started a document from scratch", noun: "starting from scratch" },
  { re: /\b(?:roadmaps?|planning tools?)\b/i, past: "put a plan together for your team", noun: "putting a plan together" },
  { re: /\b(?:calendars?|schedul\w*)\b/i, past: "found a time to meet", noun: "finding a time to meet" },
  { re: /\b(?:discounts?|coupons?|vouchers?|loyalty|reward points|deals?)\b/i, past: "looked for a better deal", noun: "looking for a better deal" },
  { re: /\b(?:onboarding|tutorials?|walkthrough)\b/i, past: "started using a new tool", noun: "starting with a new tool" },
];

export const jobFor = (q) => JOBS.find((j) => j.re.test(q)) || null;

const jobQ = (job, lead = "Tell me about") => `${lead} the last time you ${job.past}. ${lead === "Walk me through" ? "What happened?" : "What did you do?"}`;
const CAME_UP = "Tell me about the last time this came up. What did you do?";
const PROBLEM = "Tell me about the last time you had this problem. What did you do about it?";
const GOT_DONE = "Tell me about the last time you tried to get this done. What did you use?";

/* ------------------------------------------------------- verb phrases */

// Words that end the part of a question we can reuse.
const CLAUSE = /\s*(?:,|;|\s(?:if|when|whenever|because|so that|while|unless|until|instead of|or would|or do|or is)\s).*$/i;
const FREQUENCY = /\s+(?:more often|more|less often|less|again|at all|instead|any ?more|regularly|often|every (?:week|day|month|time)|each (?:week|day|month|time)|weekly|daily|monthly|next (?:week|month|year|time)|tomorrow|in the future|later|soon|this (?:weekend|week|month|year)|one day|some ?day)\b/gi;
const STATIVE = new Set("want need like love hate prefer think believe feel know mind care agree trust mean wish hope expect imagine be see understand remember have own live belong seem".split(" "));
const LEAD_ADVERB = /^(?:also|still|really|actually|ever|never|just|even|rarely|often|usually|typically|normally|generally|always|sometimes|probably|definitely)\s+/i;
const SOLUTION_VERB = /^(?:use|try|buy|get|download|install|pay for|sign up(?: for)?|subscribe(?: to)?|switch to|pick|recommend|consider|adopt|turn on|open|value|enjoy)\b/i;
const SOLUTION_NOUN = /\b(?:button|feature|features|app|tool|option|setting|settings|version|plan|integration|widget|card|mode|product|service|solution|platform|subscription|bot|assistant|dashboard|template|reminder|notification|link|our|this|that|it|one)\b/i;

/** The reusable part of a verb phrase: no trailing clause, no "more often", no leading "really". */
function cleanVP(vp) {
  return bare(vp).replace(CLAUSE, "").replace(FREQUENCY, "").replace(LEAD_ADVERB, "").replace(/\s+/g, " ").trim();
}

/** "use a reorder button" to "used a reorder button". "Your last order" becomes "an order", so "the last time" is not said twice. */
function pastVP(vp) {
  const [v, ...rest] = words(vp.replace(/\b(?:your|the|their|our)\s+last\s+([a-z]+)/i, (_, n) => `${article(n)} ${n}`));
  return [past(v), ...rest].join(" ");
}

/** The verb phrase of a future question: "Would you use a reorder button?" gives "use a reorder button". */
function futureVP(q) {
  const s = bare(q);
  let m;
  if ((m = /\bcould you see yourself\s+(.+)$/i.exec(s))) {
    const [g, ...rest] = words(m[1]);
    return cleanVP([baseOf(g), ...rest].join(" "));
  }
  if ((m = /\bwould you be (?:interested in|open to|willing to|likely to|keen to|happy to)\s+(.+)$/i.exec(s))) {
    const [g, ...rest] = words(m[1]);
    return cleanVP([g.endsWith("ing") ? baseOf(g) : g, ...rest].join(" "));
  }
  if ((m = /\bhow likely (?:are|would) you (?:be )?to\s+(.+)$/i.exec(s))) return cleanVP(m[1]);
  if ((m = /\b(?:are|were) you going to\s+(.+)$/i.exec(s))) return cleanVP(m[1]);
  if ((m = /\b(?:would|will|might)\s+you\s+(.+)$/i.exec(s))) return cleanVP(m[1]);
  if ((m = /\byou(?:'d| would| will|'ll)\s+(?!have\b)(.+)$/i.exec(s))) return cleanVP(m[1]);
  return "";
}

const isSolution = (vp) => SOLUTION_VERB.test(vp) && SOLUTION_NOUN.test(vp);

/* ------------------------------------------------------------ rewrites */

function futureRewrite(q, job) {
  const vp = futureVP(q);
  const v = words(vp)[0]?.toLowerCase() || "";
  if (!vp || STATIVE.has(v) || (words(vp).length === 1 && ["do", "go", "say", "have", "get"].includes(v))) return job ? jobQ(job) : null;
  if (words(vp).length === 1 && SOLUTION_VERB.test(vp)) return job ? jobQ(job) : `What did you ${v} last time? Walk me through it.`;
  if (isSolution(vp)) return job ? jobQ(job) : GOT_DONE;
  return `Tell me about the last time you ${pastVP(vp)}. What did you do?`;
}

/** The thing a compliment question asks about: "Do you like the Tangelo app?" gives "the Tangelo app". */
function complimentObject(q) {
  const m = /\b(?:like|love|enjoy|think of|think about|feel about|opinion of|impression of|view on|rate)\s+(.+)$/i.exec(bare(q));
  if (!m) return "";
  return cleanVP(m[1]).replace(/^(?:our|my|your)\s+(?:new\s+)?/i, "the ").replace(/^this\s+/i, "the ").trim();
}

function complimentRewrite(q, job) {
  if (job) return jobQ(job);
  const obj = complimentObject(q);
  if (!obj || /\b(?:idea|concept|plan|design|prototype|mock-?up|pitch|it|this|that)$/i.test(obj)) return PROBLEM;
  return `When did you last use ${obj}? What were you trying to get done?`;
}

function priceRewrite(q, job) {
  if (job) return `What does ${job.noun} cost you today, in time or money? What have you already paid to make it easier?`;
  const m = /\b(?:for|on)\s+(.+)$/i.exec(bare(q));
  const obj = m ? cleanVP(m[1]).replace(/^(?:our|my)\s+/i, "") : "";
  if (obj && !/^(?:it|this|that|them|one)$/i.test(obj)) return `What do you pay today for ${obj}, if anything? When did you last pay for it?`;
  return "What does this problem cost you today, in time or money? What have you already paid to fix it?";
}

function whyRewrite(q) {
  const s = bare(q);
  let m;
  if ((m = /^why\s+(?:did not|didn't)\s+you\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    return `What stopped you from ${[gerund(v), ...rest].join(" ")}?`;
  }
  if ((m = /^why\s+(?:do not|don't|have not|haven't)\s+you\s+(.+)$/i.exec(s)) || (m = /^why not\s+(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    return `What has stopped you from ${[gerund(v), ...rest].join(" ")} so far?`;
  }
  if ((m = /^why\s+(?:did|do|would)\s+you\s+(.+)$/i.exec(s))) return `What led you to ${cleanVP(m[1])}?`;
  return "What led to that? Tell me about the last time it happened.";
}

const GENERAL = /\b(?:usually|typically|normally|generally|in general|ever|always|often|tend to|on average|most of the time)\b,?\s*/gi;

function generalRewrite(q) {
  const s = bare(q);
  let m;
  if ((m = /^how often\s+(?:do|does|did)\s+you\s+(.+)$/i.exec(s))) return `When did you last ${cleanVP(m[1])}? And the time before that?`;
  if ((m = /^(?:have|has)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    if (!v || v === "got") return null;
    return `Tell me about the last time you ${[PARTICIPLE[v.toLowerCase()] || v, ...rest].join(" ")}. What happened?`;
  }
  if ((m = /^(?:do|does)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s.replace(GENERAL, "")))) {
    const vp = cleanVP(m[1]);
    const v = words(vp)[0]?.toLowerCase();
    if (!v || STATIVE.has(v)) return null;
    return `Tell me about the last time you ${pastVP(vp)}. What happened?`;
  }
  let t = s.replace(/^in general,?\s*/i, "").replace(GENERAL, "").replace(/\s+/g, " ").trim();
  if (!/\b(?:do|does)\s+(?:you|it|they)\b/i.test(t)) return null;
  t = t.replace(/\b(do|does)\s+(you|it|they)\b/i, "did $2");
  let timed = false;
  t = t.replace(/\b(?:each|every|a|per) (week|day|month|time)\b/i, (_, unit) => {
    timed = true;
    return `last ${unit}`;
  });
  return `${cap1(t)}${timed ? "" : " last time"}?`;
}

function closedRewrite(q, job) {
  const s = bare(q).replace(/^(?:so|and|okay|ok),?\s+/i, "");
  let m;
  if ((m = /^(?:do|did|don't|didn't)\s+you\s+(.+)$/i.exec(s))) {
    const vp = cleanVP(m[1]);
    const v = words(vp)[0]?.toLowerCase() || "";
    const obj = words(vp).slice(1).join(" ");
    if (v === "trust" && obj) return `Tell me about the last time you relied on ${obj}. What did you check first?`;
    if ((v === "need" || v === "want") && obj) return `Tell me about the last time you needed ${obj}. What did you do?`;
    if (v === "know" && obj) return `What do you know about ${obj}, and where did you learn it?`;
    if (v === "have" && /^to\s+\S/i.test(obj)) return `Tell me about the last time you had ${obj}. What happened?`;
    if ((v === "have" || v === "own") && obj && !/^(?:to|got)\b/i.test(obj)) return `Tell me about your ${obj.replace(/^(?:a|an|any|some|your)\s+/i, "")}.`;
    if (!v || STATIVE.has(v)) return job ? jobQ(job) : CAME_UP;
    return `Tell me about the last time you ${pastVP(vp)}. What happened?`;
  }
  if ((m = /^(?:have|has|haven't|hasn't)\s+you\s+(?:ever\s+)?(.+)$/i.exec(s))) {
    const [v, ...rest] = words(cleanVP(m[1]));
    if (!v || v.toLowerCase() === "got") return job ? jobQ(job) : CAME_UP;
    return `Tell me about the last time you ${[PARTICIPLE[v.toLowerCase()] || v, ...rest].join(" ")}. What happened?`;
  }
  if ((m = /^(?:can|could|can't|couldn't)\s+you\s+(.+)$/i.exec(s))) return `Show me how you ${cleanVP(m[1])}. When did you last do it?`;
  if (job) return jobQ(job, "Walk me through");
  if ((m = /^(?:are|were)\s+you\s+(?:happy|satisfied|pleased|unhappy|frustrated|annoyed|ok|okay|comfortable)\s+with\s+(.+)$/i.exec(s))) {
    return `When did you last use ${cleanVP(m[1])}? What was the last thing it could not do?`;
  }
  if ((m = /^(?:is|are|was|were)\s+(?:the|your|our|this|that)\s+([a-z][\w-]*)/i.exec(s)) && !/^(?:one|thing|something|kind|sort|part|way)$/i.test(m[1])) {
    return `Walk me through the last time you used the ${m[1].toLowerCase()}. What got in the way?`;
  }
  return "Walk me through the last time you did this, step by step. What got in the way?";
}

/* --------------------------------------------------------------- rules */

const any = (patterns) => (q) => patterns.some((re) => re.test(q));
// Two asks joined by "and": "How do you plan the shop and what do you buy?"
const DOUBLE = /\s(?:,\s*)?and\s+(?=(?:what|how|why|when|where|who|which|do|does|did|is|are|was|were|would|will|can|could|have|has)\b)/i;
// "Would you walk me through..." is a polite request, not a hypothetical.
const POLITE = /\b(?:would|could|will|can)\s+you\s+(?:please\s+)?(?:mind|walk me|tell me|talk me|show me|take me|describe|say|explain)\b/i;
// An embedded question word keeps a yes or no opener open ("Can you tell me how..."). "When" and "where" are
// left out on purpose: in "Do you check your order when it arrives?" they join clauses and the question is still closed.
const OPEN = /\b(?:how|what|why|who|whom|which|tell me|walk me|talk me|show me|take me|describe|explain)\b/i;

/**
 * The checks, as data: what each looks for, how serious it is, what is wrong,
 * and how to rewrite it. `test` takes the question as written.
 */
export const RULES = [
  {
    id: "future",
    label: "Future hypothetical",
    severity: "bad",
    test: (q) =>
      !POLITE.test(q) &&
      any([
        /\b(?:would|will)\s+you\b/i,
        /\bif\s+(?:we|you|there|it)\s+(?:built|build|made|make|added|add|launched|launch|offered|offer|had|have|were|was|created|create|released|introduced|gave|could)\b/i,
        /\bcould you see yourself\b/i,
        /\bhow likely (?:are|would) you\b/i,
        /\b(?:are|were) you going to\b/i,
        /\bdo you think you(?:'d| would| will|'ll)\b/i,
        /\byou(?:'d| would| will|'ll)\s+(?!have\b)[a-z]/i,
        /\b(?:would|will) (?:it|that|this|they) (?:be|help|make|work|save|change)\b/i,
        /\bimagine\b/i,
        /\bin the future\b/i,
      ])(q),
    message: "People are poor at predicting what they would do, and kind when they guess, so a yes here means nothing.",
  },
  {
    id: "compliment",
    label: "Fishing for a compliment",
    severity: "bad",
    test: any([
      /\b(?:do|did) you (?:like|love|enjoy)\b/i,
      /\bwhat do you think (?:of|about)\b/i,
      /\bhow (?:much )?do you (?:like|love)\b/i,
      /\bhow do you feel about (?:our|the|this|my)\b/i,
      /\bwhat(?:'s| is) your (?:opinion|impression|view) (?:of|on)\b/i,
      /\bdo you find (?:it|our|this|the)\b.*\b(?:useful|helpful|easy|valuable|intuitive)\b/i,
      /\bis (?:it|this|our \w+) (?:useful|helpful|easy|good|valuable|intuitive)\b/i,
      /\b(?:rate|score) (?:our|the|this)\b/i,
      /\bon a scale of\b/i,
    ]),
    message: "Praise is free to give and polite by default, so it tells you nothing about what people do.",
  },
  {
    id: "leading",
    label: "Leading",
    severity: "bad",
    test: any([
      /\b(?:don't|do not|didn't|did not) you (?:think|agree|find|feel)\b/i,
      /\bwouldn't (?:it|you|that)\b/i,
      /\b(?:isn't|wasn't) (?:it|that|this)\b/i,
      /\baren't (?:you|they)\b/i,
      /\bhow (?:great|nice|cool|easy|helpful|useful|much easier|much better|much faster) (?:would|is|was|it)\b/i,
      /\b(?:surely|obviously)\b/i,
      /\bwould you agree\b/i,
      /\bmust be (?:annoying|frustrating|painful|hard)\b/i,
    ]),
    message: "The question carries the answer you hope for, and people agree to be helpful.",
  },
  {
    id: "closed",
    label: "Yes or no",
    severity: "warn",
    test: (q) =>
      /^(?:so,?\s+|and\s+|okay,?\s+)?(?:do|does|did|is|are|was|were|can|could|would|will|have|has|had|should|shall|am|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|can't|couldn't|wouldn't|won't|haven't|hasn't|shouldn't)\b/i.test(String(q).trim()) &&
      !OPEN.test(q),
    message: "You get one word back, and no story to learn from.",
  },
  {
    id: "double",
    label: "Two questions in one",
    severity: "warn",
    test: (q) => (String(q).match(/\?/g) || []).length > 1 || DOUBLE.test(q),
    message: "People answer the easier half, and you cannot tell which.",
  },
  {
    id: "pitching",
    label: "Pitching",
    severity: "bad",
    test: any([
      /\bour\s+(?:new\s+|latest\s+|upcoming\s+)?(?:app|product|feature|features|solution|tool|platform|service|idea|concept|prototype|design|offering)\b/i,
      /\bour\s+(?:new|latest|upcoming)\b/i,
      /\b(?:my|this)\s+(?:app|idea|product|feature|tool|solution|prototype|concept)\b/i,
      /\bwe(?:'re| are)\s+(?:building|launching|making|designing|working on|thinking of|planning)\b/i,
      /\bwe(?:'ve| have)?\s+(?:just\s+)?(?:built|launched|designed)\b/i,
    ]),
    message: "Once people know what you are building, they talk about it instead of their own life.",
  },
  {
    id: "price",
    label: "Price hypothetical",
    severity: "bad",
    test: any([
      /\bhow much (?:would|will|could|might) you (?:be willing to )?(?:pay|spend)\b/i,
      /\b(?:would|will) you (?:be willing to )?(?:pay|spend)\b/i,
      /\bwhat would you (?:pay|spend)\b/i,
      /\bwilling to pay\b/i,
      /\bwhat (?:price|would it be worth|is it worth)\b/i,
      /\b(?:would|will) (?:it|that|this) be worth\b/i,
      /\bworth (?:paying|[$\u00a3\u20ac]|\d)/i,
      /\b(?:pay|spend) (?:extra|more) for\b/i,
    ]),
    message: "What people say they would pay is not what they pay. Ask what the problem costs them now.",
  },
  {
    id: "why",
    label: "Why opener",
    severity: "warn",
    test: (q) => /^why\b/i.test(String(q).trim()),
    message: "It can sound like an accusation, and people answer it with a reason made up on the spot.",
  },
  {
    id: "general",
    label: "Generality",
    severity: "warn",
    test: (q) => /\b(?:usually|typically|normally|generally|in general|ever|tend to|on average|most of the time|how often)\b/i.test(q),
    message: "People describe the ideal version of themselves; the last real time is more honest.",
  },
];

/** The questions inside a double-barrelled one. */
export function splitAsks(q) {
  const s = String(q).trim();
  const parts = s.includes("?") && (s.match(/\?/g) || []).length > 1 ? s.split(/(?<=\?)\s*/) : s.split(DOUBLE);
  return parts
    .map((p) => bare(p.replace(/^,\s*/, "")).replace(/[,;:\s]+$/, ""))
    .filter(Boolean)
    .map((p) => `${cap1(p)}?`);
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
  if (has.has("pitching")) return job ? jobQ(job) : PROBLEM;
  if (has.has("leading")) return job ? jobQ(job, "Walk me through") : "Walk me through the last time you ran into this. What did you do?";
  if (has.has("why")) return whyRewrite(q);
  if (has.has("general")) {
    const r = generalRewrite(q);
    if (r) return r;
  }
  if (has.has("closed")) return closedRewrite(q, job);
  return job ? jobQ(job) : CAME_UP;
}

/* ------------------------------------------------------ the switch set */

/** Bob Moesta's four forces: two push people to change, two hold them back. Two questions each. */
export const FORCES = [
  { id: "push", title: "Push", blurb: "What went wrong with the old way", qs: ["Take me back to the day you first thought {from} had stopped working. What had just happened?", "Before you looked for something else, what did you try, to make {from} work?"] },
  { id: "pull", title: "Pull", blurb: "What drew them to the new way", qs: ["Where did you first hear about {to}? What did you picture it doing for you?", "What did {to} promise that {from} could not?"] },
  { id: "anxiety", title: "Anxiety", blurb: "What worried them about the new way", qs: ["What nearly stopped you from trying {to}?", "What did you worry would go wrong in your first week with {to}?"] },
  { id: "habit", title: "Habit", blurb: "What kept them in the old way", qs: ["What did you like about {from} that you did not want to give up?", "What do you still do the old way, even now?"] },
];

export const SWITCH_DEFAULTS = { from: "the old way", to: "your product" };

/** The eight switch questions, filled in with what they switched from and to. */
export function forces(from, to) {
  const f = String(from || "").trim() || SWITCH_DEFAULTS.from;
  const t = String(to || "").trim() || SWITCH_DEFAULTS.to;
  return FORCES.map((x) => ({ ...x, qs: x.qs.map((q) => cap1(q.replaceAll("{from}", f).replaceAll("{to}", t))) }));
}

/* --------------------------------------------------------------- parse */

/** One question per line. Blank lines, lines that start with # and lines that end with a colon (headings) are skipped. */
export function parse(text, opts = {}) {
  const src = String(text ?? "").replace(/\r\n?/g, "\n");
  const questions = [];
  src.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#") || /:$/.test(line)) return;
    // A bullet, a number or a "Q2:" in front, or a bullet and then a "Q2:".
    const mark = /^(?:[-*•+]|\d+[.)]|q\d+[:.)])\s*/i;
    const q = line.replace(mark, "").replace(mark, "").trim();
    if (q) questions.push({ n: i + 1, text: q });
  });
  if (!questions.length) throw new Error("Paste your interview guide first: one question per line. Lines that start with # are skipped.");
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
  const from = String(opts.from ?? model.from ?? "").trim() || SWITCH_DEFAULTS.from;
  const to = String(opts.to ?? model.to ?? "").trim() || SWITCH_DEFAULTS.to;
  const counts = Object.fromEntries(RULES.map((r) => [r.id, items.filter((x) => x.ids.includes(r.id)).length]));
  return { items, total: items.length, clean, flagged, bad: items.filter((x) => x.severity === "bad").length, score: clean / items.length, counts, from, to, forces: forces(from, to) };
}

/* -------------------------------------------------------------- output */

const listOf = (items, last = "and") => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`);

function readText(r) {
  if (!r.flagged) {
    return {
      tone: "ok",
      text: `Every question asks about something that happened. Run the guide as it is, add the switch questions below, and spend the time you saved on recruiting people who switched recently.`,
    };
  }
  const tone = r.score >= 0.8 ? "ok" : r.score >= 0.5 ? "warn" : "bad";
  // The must-fix questions, by what they ask about.
  const topics = [r.counts.future && "the future", r.counts.price && "price", (r.counts.pitching || r.counts.compliment) && "your idea"].filter(Boolean);
  const why = topics.length
    ? `: questions about ${listOf(topics, "or")}${r.counts.leading ? ", and leading ones," : ""} make a weak idea look validated`
    : r.counts.leading
      ? ": leading questions make a weak idea look validated"
      : "";
  return {
    tone,
    text: `${fmt(r.flagged)} of ${fmt(r.total)} questions would get you opinions, guesses or one-word answers. Swap in the rewrites${r.bad ? `, starting with ${r.bad === 1 ? "the one" : `the ${fmt(r.bad)}`} marked must fix${why}` : ""}. Then add the switch questions, so each interview follows one real decision from the first thought to the purchase.`,
  };
}

function watchList() {
  return [
    "Rob Fitzpatrick's three rules in The Mom Test: talk about their life, not your idea; ask about specifics in the past, not generics or the future; and talk less than they do.",
    "A compliment is not data. If someone says they love it, ask what they did the last time they had the problem.",
    "Recruit people who switched in the last 30 to 90 days, and a few who nearly switched and did not. Their timeline is still fresh.",
    "The rewrites are a starting point. Read each one aloud; if it would sound odd to the person in front of you, put it in your own words and keep the past tense.",
    "The checker reads the wording, not your tone. A clean question asked in a hopeful voice still leads.",
  ];
}

export function render(r) {
  const tone = r.score >= 0.8 ? "ok" : r.score >= 0.5 ? "warn" : "bad";
  const stats = statRow([
    { k: "Questions", v: fmt(r.total) },
    { k: "Clean", v: fmt(r.clean), tone: r.clean ? "ok" : "" },
    { k: "Flagged", v: fmt(r.flagged), sub: r.bad ? `${fmt(r.bad)} must fix` : "", tone: r.bad ? "bad" : r.flagged ? "warn" : "ok" },
    { k: "Score", v: pct(r.score, 0), sub: "share of clean questions", tone },
  ]);
  const list = r.items
    .map((x) => {
      if (!x.ids.length) {
        return `<div class="plint-row is-ok"><span class="iq-n">Question ${fmt(x.i)}</span><q>${esc(x.text)}</q><p class="iq-keep">Keep it: it asks about something that happened.</p></div>`;
      }
      const lines = x.rewrite.split("\n");
      return `<div class="plint-row is-${x.severity}">
          <span class="iq-n">Question ${fmt(x.i)}</span>
          <q>${esc(x.text)}</q>
          <ul>${x.findings.map((f) => `<li><b>${esc(f.label)}.</b> ${esc(f.message)}</li>`).join("")}</ul>
          <p class="fix">${lines.length > 1 ? `Ask instead, as ${fmt(lines.length)} questions: ${lines.map(esc).join("<br>")}` : `Ask instead: ${esc(lines[0])}`}</p>
        </div>`;
    })
    .join("");
  const set = `<section class="iq-forces" aria-label="Switch interview questions">
      <h4 class="iq-h">A switch interview, from ${esc(r.from)} to ${esc(r.to)}</h4>
      <p class="iq-sub">Bob Moesta's forces of progress: push and pull move people to change, anxiety and habit hold them back. Ask two questions for each, in this order.</p>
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
  const lines = [`Interview guide, checked: ${fmt(r.total)} questions, ${fmt(r.clean)} clean, ${fmt(r.flagged)} rewritten. Score ${pct(r.score, 0)}.`, "", "The guide, rewritten:"];
  let k = 0;
  for (const x of r.items) {
    for (const line of x.rewrite.split("\n")) lines.push(`${++k}. ${line}`);
    if (x.ids.length) lines.push(`   (was: "${x.text}". ${x.findings.map((f) => f.label).join(", ")}.)`);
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
        ${textField("to", "To", c.to, "The new way, or your product")}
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
    inputHelp: "Paste the questions as you would ask them. Numbers and bullets are fine. Lines that start with # are skipped, so you can keep notes in the guide.",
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

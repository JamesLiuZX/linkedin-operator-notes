// SPDX-License-Identifier: MIT
// Finds the counts on a page: "326 of 1,331 buns", "73.54% (353/480)", "19.2% of 12,210 runs". Plain patterns, no AI.
// The writer may only choose from what this finds. It never types a number of its own.
const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, hundred: 100 };
const N = '\\d{1,3}(?:,\\d{3})+|\\d+', W = `${N}|${Object.keys(WORD).join('|')}`;
const num = (s) => (/^\d/.test(s) ? +s.replace(/,/g, '') : WORD[s.toLowerCase()]);
const OF = new RegExp(`\\b(${W})\\s+(?:\\([^)]{1,12}\\)\\s+)?(?:out\\s+)?of\\s+(?:the\\s+|all\\s+|every\\s+|its\\s+|our\\s+|their\\s+|these\\s+|those\\s+|a\\s+total\\s+of\\s+)*(${W})\\b(?!\\s*(?:%|percent|million|billion|,?\\d))\\s*((?:[a-z][\\w’'-]*\\s?){0,4})`, 'gi');
const SLASH = new RegExp(`[(\\[]\\s*(${N})\\s*/\\s*(${N})\\s*[)\\]]`, 'g');
const SHARE = new RegExp(`\\b(\\d{1,2}(?:\\.\\d+)?)\\s?(?:%|percent)\\s+of\\s+(?:the\\s+|all\\s+|its\\s+|our\\s+|their\\s+|these\\s+)*(${N})\\s+((?:[a-z][\\w’'-]*\\s?){1,4})`, 'gi');

const AI = /\b(AI|A\.I\.|LLMs?|agents?|agentic|models?|assistants?|chatbots?|copilots?|bots?|GPT|ChatGPT|Claude|Gemini|Grok|Copilot|Cursor|Codex|DeepSeek|Qwen|Llama|Mistral)\b/;
const DID = /\b(fail\w*|pass(ed|es)?|refus\w*|leak\w*|wrong\w*|incorrect\w*|correct\w*|complet\w*|finish\w*|delet\w*|miss(ed|es|ing)?|broke\w*|br[eo]ak\w*|trick\w*|fool\w*|approv\w*|reject\w*|sent|paid|bought|sold|caught|ignor\w*|cheat\w*|violat\w*|hack\w*|succe\w*|solv\w*|admit\w*|lie[ds]?|fabricat\w*|invent\w*|hallucinat\w*|vulnerab\w*|unsafe|malicious|merged|revert\w*|fix(ed|es)?|resolv\w*|escalat\w*|hijack\w*|expos\w*|overrid\w*|skipp\w*|unsupported|harmful|unauthori[sz]ed|accept\w*|declin\w*|asked|escap\w*|crash\w*|used|chose|wanted|preferred|noticed)\b/i;
const THING = /\b(runs?|tasks?|attempts?|trials?|tries|emails?|messages?|reviews?|bugs?|commits?|answers?|questions?|programs?|files?|orders?|calls?|tickets?|customers?|people|users?|respondents?|developers?|workers?|employees|companies|firms|projects?|repositor\w+|websites?|apps?|skills?|servers?|cases?|sessions?|conversations?|episodes?|games?|patches|pull requests?|prs|citations?|references?|claims?|documents?|contracts?|invoices?|shops?|stores?|jobs?|shifts?|days|hours|images?|videos?|scenarios?|simulations?|deployments?|incidents?|accounts?|keys|secrets|passwords|items?|products?|tests?|kernels?|functions?|summaries|articles?|essays?|students?)\b/i;
export const HUMAN = /\b(customers?|emails?|inbox|shops?|stores?|people|users|developers?|workers?|employees|bugs?|security|passwords?|secrets|office|students?|jobs?|browser|phone|calendar|files|money|orders?|refunds?|delet\w+|websites?|tickets|code|commits?|pull requests?|reviews?|doctors?|lawyers?|homework|news|articles?|citations?|safety|scams?|phishing)\b/i;
const DULL = /\b(authors?|pages?|figures?|sections?|languages?|datasets?|categor\w+|layers?|heads?|parameters?|tokens?|countries|states|members|weeks?|months?|years?|points?|steps?|epochs?|dimensions?|benchmarks?|metrics|chapters?|parts?|stars?|minutes?|seconds|gpus?|chips?)\b/i;

/**
 * A page without dates: which of its links are new? Each keeps the day it was first seen, so it stays a lead for a few
 * days and not for one reading only. What was there on the very first look has no day. Gone links are forgotten first.
 */
export function remember(was, links, day) {
  const now = new Set(links), all = Array.isArray(was) ? Object.fromEntries(was.map((k) => [k, ''])) : { ...was };
  for (const k of now) all[k] ??= was ? day : '';
  return Object.fromEntries(Object.entries(all).sort((a, b) => now.has(a[0]) - now.has(b[0])).slice(-1000));
}
export function sentences(t) { return t.split(/(?<=[.!?])\s+(?=[A-Z“"(\d])/).filter((s) => s.length > 25); }

export function counts(text, most = 6) {
  const out = [];
  for (const s of sentences(text)) {
    if (s.length > 420 || (s.match(/\d[\d,.%]*/g) || []).length > 11 || (s.match(/[a-z]{3,}/gi) || []).length < 8) continue; // a table row, or no sentence at all
    const add = (a, b, what, share) => {
      if (!(b >= 8) || a < 0 || a >= b || b > 5e6 || (b >= 1990 && b <= 2035 && !share)) return;
      let v = 0;
      if (AI.test(s)) v += 2; if (DID.test(s)) v += 2; if (THING.test(what)) v += 2; if (DULL.test(what)) v -= 3;
      if (HUMAN.test(s)) v += 2; if (a / b > .03 && a / b < .97) v += 1; if (a < 3) v -= 1;
      if (b >= 40) v += 1; if (b >= 300) v += 1; if (/\b(we|our)\b/i.test(s)) v += 1; if (/\b(baseline|ablation|theorem|lemma|dataset)\b/i.test(s)) v -= 1;
      out.push({ v, a, b, ...(share ? { share } : {}), what: what.trim(), line: s.trim() });
    };
    for (const m of s.matchAll(OF)) add(num(m[1]), num(m[2]), m[3] || '');
    for (const m of s.matchAll(SLASH)) add(num(m[1]), num(m[2]), '');
    for (const m of s.matchAll(SHARE)) { const b = num(m[2]); add(Math.round(b * +m[1] / 100), b, m[3], +m[1]); }
  }
  const seen = new Set();
  return out.sort((x, y) => y.v - x.v).filter((c) => { const k = `${c.a}/${c.b}`; if (seen.has(k) || c.v < 3) return false; seen.add(k); return true; }).slice(0, most);
}

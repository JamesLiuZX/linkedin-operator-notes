// SPDX-License-Identifier: MIT
// Reading figures out of text, and doing sums. No model is asked whether a number is right: code looks.
export const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[“”„«»]/g, '"').replace(/[‘’‛`´]/g, "'").replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/[*_]+/g, '').replace(/\s+/g, ' ').replace(/ ([.,;:)%])/g, '$1').trim();

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
const DATE = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}\\b(?:,? \\d{4})?|\\b${MONTH} \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? \\d{4})?|\\b${MONTH} \\d{4}\\b|\\b(?:19|20)\\d\\d-\\d\\d(?:-\\d\\d)?\\b|\\b(?:19|20)\\d\\d\\b`, 'g');
const WORDS = { two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, fifty: 50, hundred: 100, half: .5, quarter: .25, third: 1 / 3 };
// Names with numbers in them are names. They are checked as names, not as figures.
export const MODEL = /\b(?:(?:claude|gpt|gemini|grok|qwen|kimi|glm|deepseek|llama|mistral|opus|sonnet|haiku|fable|mythos|osworld|terminal-bench|vending-bench|cortex|codex)[ -]?(?:(?:opus|sonnet|haiku|fable|mythos|sol|astra|flash|pro|max|neon)[ -])?v?\d+(?:\.\d+)*(?:[ -]?[a-z]\b)?|\bsha-?\d+|v\d+(?:\.\d+)+|version \d+(?:\.\d+)?)/gi;
const MULT = { bn: 1e9, billion: 1e9, m: 1e6, million: 1e6, k: 1e3, thousand: 1e3 };

/** Every figure in a sentence, as {v, pct, raw}. Dates and model names are left out. */
export function figures(text) {
  const t = norm(text).replace(/\bonce or twice\b/g, ' ').replace(MODEL, ' ').replace(DATE, ' '), out = [];
  for (const m of t.matchAll(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s?(%|percent\b|bn\b|billion\b|million\b|thousand\b|[mk]\b)?/g)) {
    const pct = m[2] === '%' || m[2] === 'percent';
    out.push({ v: +m[1].replace(/,/g, '') * (pct ? 1 : MULT[m[2]] || 1), pct, raw: m[0].trim() });
  }
  for (const m of t.matchAll(/\b([a-z]+)\b/g)) if (m[1] in WORDS) out.push({ v: WORDS[m[1]], pct: false, raw: m[1], word: true });
  return out;
}
export const names = (text) => [...norm(text).matchAll(MODEL)].map((m) => m[0].replace(/-/g, ' ').trim());

/** A sum, worked out here. Only digits, + - * / and brackets get in. */
export function sum(expr) {
  const s = String(expr).replace(/,/g, '').replace(/\s+/g, ''); let i = 0;
  if (!/^[\d.+\-*/()]+$/.test(s)) throw new Error(`"${expr}" is not a sum`);
  const add = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + mul() : v - mul(); return v; };
  const mul = () => { let v = one(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * one() : v / one(); return v; };
  const one = () => { if (s[i] === '(') { i++; const v = add(); if (s[i++] !== ')') throw new Error(`"${expr}": a bracket is open`); return v; } const m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw new Error(`"${expr}" cannot be read`); i += m[0].length; return +m[0]; };
  const v = add(); if (i !== s.length) throw new Error(`"${expr}" cannot be read`); return v;
}
export const inputs = (expr) => (String(expr).replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).map(Number);

/** Turn a true tally into 100 things that still add up to 100: round down, then give the spare ones to the biggest leftovers. */
export function share(parts, per = 100) {
  const all = parts.reduce((a, b) => a + b, 0), raw = parts.map((p) => (p / all) * per), out = raw.map(Math.floor);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, per - out.reduce((a, b) => a + b, 0)).forEach(([, i]) => out[i]++);
  return out;
}

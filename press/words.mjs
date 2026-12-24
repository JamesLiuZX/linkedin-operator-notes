// SPDX-License-Identifier: MIT
// What the words may not do. Plain lists, so anyone can see and change them.
import { createHash } from 'node:crypto';

// Subjects we leave alone, whatever the number says.
export const FENCE = [
  ['money', /\b(share price|stock price|market cap|crypto\w*|bitcoin|ether(eum)?|token (sale|price)|stablecoin|trading|trader|broker\w*|forex|prediction market|betting odds|hedge fund|neobank|fintech|payment app)\b/i],
  ['health', /\b(diagnos\w+|patients?|cancer|therap\w+|suicid\w*|self.harm|medicines?|vaccin\w*)\b/i],
  ['politics', /\b(election|president|prime minister|senator|parliament|democrats?|republicans?|war crimes?|refugees?|immigra\w+)\b/i],
  ['people', /\b(lawsuit|accused|arrested|guilty|fraudster|murder\w*|abuse|race|religio\w+|muslims?|christians?|jew(s|ish)|gay|transgender)\b/i],
];

// Some companies are too close to James to write about, so no story may name them. This repo is public and the list is
// not, so only fingerprints stand here. To add one: node -p "require('crypto').createHash('sha256').update('would you let ai ' + 'NAME').digest('hex').slice(0,12)"
const CLOSE = new Set(['659a07f39bb9', '700ffe63ccab', '80d951b31d6d', '98fb767289f0']);
const close = (text) => (String(text).toLowerCase().match(/[a-z0-9]+(?:\.[a-z0-9]+)*/g) || []).find((w) => CLOSE.has(createHash('sha256').update('would you let ai ' + w).digest('hex').slice(0, 12)));

/** [the subject, the word that gave it away], or nothing. */
export const fenced = (text) => { const f = FENCE.find(([, re]) => re.test(text)); if (f) return [f[0], String(text).match(f[1])[0]]; const c = close(text); return c ? ['companies close to James', c] : null; };

// Words that make writing sound like a machine or a salesman. Nobody will miss them.
export const TIRED = /\b(delve\w*|unlock\w*|unleash\w*|leverag\w+|seamless\w*|robust|game.chang\w+|revolution\w+|cutting.edge|groundbreaking|landscape|tapestry|harness(es|ing)|supercharg\w*|elevate\w*|empower\w*|testament|pivotal|crucial|vital|realm|paradigm|synerg\w+|holistic|transformative|unprecedented|jaw.dropping|mind.blowing|shocking|stunning|insane|wild|huge|massive|crushing|dive in|deep dive|let that sink in|here'?s the thing|buckle up|the truth is|in today'?s|fast.paced|at the end of the day|needless to say|importantly|notably|arguably|simply put|in short|in conclusion|not just|it'?s not (that|about)|more than ever)\b/i;

// Nobody speaks as James except James.
export const FIRST_PERSON = /\b(I|I'm|I've|I'd|I'll|me|my|mine|myself)\b/;

// A page that carries one of these may have been taken back or replaced. The job must say it has seen it.
export const TAKEN_BACK = /\b((has|have) been (retracted|withdrawn|superseded|corrected|replaced)|(was|were|is|are) (retracted|withdrawn|superseded by)|(is|are|now) out of date|no longer (accurate|maintained|actively updated)|correction:|corrected version|erratum|this (page|post|article|note) (was|has been) (updated|corrected)|we got (this|it) wrong)\b/i;

/** Words that are true on the day they are written and wrong by the time a post goes out. */
export const STALE = /\b(this (week|month|morning)|today|yesterday|tomorrow|just (out|published|released|came out))\b/i;
export const DASHES = /[\u2012-\u2015]/;

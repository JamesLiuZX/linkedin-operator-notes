// SPDX-License-Identifier: MIT
// The gate. Plain code, no model. Nothing goes on the site that does not pass, and nobody is asked to look the other way.
//   node press/gate.mjs                 every job, every picture, the built site
//   node press/gate.mjs --live <slug>   also opens the sources and looks for each line
import fs from 'node:fs';
import path from 'node:path';
import { at, config, jobs, json, props, STATES, today } from './kit.mjs';
import { figures, inputs, names, norm, share, sum } from './numbers.mjs';
import { DASHES, fenced, FIRST_PERSON, STALE, TAKEN_BACK, TIRED } from './words.mjs';
import { holds, open, recount } from './source.mjs';

const TABLES = ['denim', 'moss', 'ochre', 'chalk'];
const TAKEN = ['jobs', 'about', 'media', 'web', 'props', 'feed', 'assets', 'index', 'email', '404'];
const LONG = { job: 40, short: 64, finding: 165, do: 150, scale: 60, look: 170, story: 470, catch: 260, size: 330 };
const RIVALS = /\b(claude|anthropic|openai|gpt|codex|google|gemini|xai|grok|meta ai|llama|mistral|deepseek|qwen|kimi|glm|copilot)\b/i;
const HEDGE = /\b(up to|about|around|roughly|at least|more than|fewer than|less than|nearly|almost|estimated?)\b/g;

/** Every sentence a reader could see, by where it stands. */
export const copy = (j) => Object.fromEntries([
  ...['job', 'short', 'finding', 'do', 'scale', 'look', 'story', 'catch', 'size', 'noted'].map((k) => [k, j[k]]),
  ...STATES.map((s) => ['key.' + s, j.key?.[s]]),
  ...['by', 'short', 'sells', 'models'].map((k) => ['counted.' + k, j.counted?.[k]]),
  ...(j.history || []).map((h, i) => [`history.${i}`, h.what]),
  ...[...(j.sums || []), ...(j.recounts || [])].map((x, i) => [`sums.${i}`, x.why]),
  ...Object.entries(j.post || {}).map(([k, v]) => ['post.' + k, v]),
].filter(([, v]) => v));

export function checkJob(j, { P = null, now = today() } = {}) {
  const bad = [], stop = (rule, why) => bad.push({ rule, why }), words = copy(j);
  // ---- the shape
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(j.slug || '') || TAKEN.includes(j.slug)) stop('shape', `"${j.slug}" cannot be an address`);
  for (const k of ['job', 'short', 'finding', 'do', 'scale', 'story', 'catch', 'size', 'prop', 'table', 'release']) if (!j[k] || typeof j[k] !== 'string') stop('shape', `"${k}" is missing`);
  for (const k of ['by', 'short', 'sells', 'on', 'models']) if (!j.counted?.[k]) stop('shape', `"counted.${k}" is missing: say who counted, when, on what, and what they sell`);
  for (const [k, n] of Object.entries(LONG)) if ((j[k] || '').length > n) stop('length', `"${k}" is ${j[k].length} letters, the most is ${n}`);
  if (!j.sources?.length) stop('source', 'no source');
  if (!j.facts?.length) stop('source', 'no line from a source');
  if (bad.some((b) => b.rule === 'shape' || b.rule === 'source')) return bad;
  if (/[?.]$/.test(j.job) || /^[A-Z]/.test(j.job)) stop('shape', '"job" starts small and has no full stop: it finishes the question');
  if (!TABLES.includes(j.table)) stop('shape', `no table called "${j.table}"`);
  if (!['fresh', 'shelf'].includes(j.release)) stop('shape', '"release" is "fresh" (goes out on the next free day) or "shelf" (fills an empty day)');
  if (P) { const p = P[j.prop]; if (!p) stop('prop', `there is no "${j.prop}" in the cupboard`); else for (const s of STATES) if (j.counts[s] && !p.states[s]) stop('prop', `the ${p.one} has no "${s}" state`); }

  // ---- the count
  const n = j.counts, total = STATES.reduce((a, s) => a + (n[s] || 0), 0);
  if (STATES.some((s) => n[s] !== undefined && (!Number.isInteger(n[s]) || n[s] < 0)) || total < 4 || total > 2000) stop('count', 'counts must be whole things, 4 to 2,000 of them');
  for (const s of STATES) if (n[s] && !j.key?.[s]) stop('count', `"key.${s}" does not say what it means`);
  const facts = j.facts.flatMap((f) => figures(f.line).map((x) => (f.percent ? { ...x, pct: true } : x))), sums = [];
  const same = (f, x) => x.v === f.v || (f.v >= 10 && !f.word && Math.abs(+x.v.toFixed((f.raw.match(/\.(\d+)/)?.[1] || '').length) - f.v) < 1e-9);   // 55.15 may be said as 55
  const known = (f) => facts.some((x) => same(f, x) && (x.pct === f.pct || (f.word && !f.pct)));
  const told = new Set(figures(j.do).filter((f) => f.word).map((f) => f.raw));                                       // "check it five times" is advice, not a claim
  for (const r of j.recounts || []) { const f = figures(String(r.says))[0]; if (!f || !(r.add || r.count) || !j.sources[r.source]) stop('sum', 'a recount needs "says", "source", and "add" or "count"'); else sums.push(f); }
  for (const x of j.sums || []) {
    try {
      const v = sum(x.is), want = figures(String(x.says))[0], digits = (String(want?.v).split('.')[1] || '').length;
      if (!want || Math.abs(+v.toFixed(digits) - want.v) > 1e-9) stop('sum', `${x.is} is ${+v.toFixed(3)}, not ${x.says}`);
      for (const i of inputs(x.is)) if (i !== 100 && !facts.some((f) => f.v === i) && !sums.some((s) => s.v === i)) stop('sum', `${i} in "${x.is}" is not in any line from a source`);
      if (want) sums.push(want);
    } catch (e) { stop('sum', e.message); }
  }
  if (!j.tally) stop('count', '"tally" is missing: the true numbers behind the picture');
  else {
    const parts = [], used = STATES.filter((s) => j.tally[s] !== undefined);
    for (const s of used) { try { parts.push(sum(j.tally[s])); for (const i of inputs(j.tally[s])) if (i !== 100 && !facts.some((f) => f.v === i) && !sums.some((x) => x.v === i)) stop('count', `${i} in the tally is not in any line from a source`); } catch (e) { stop('count', e.message); } }
    if (parts.length === used.length) {
      const want = j.per ? share(parts, j.per) : parts;
      used.forEach((s, i) => { if (want[i] !== (n[s] || 0)) stop('count', `the picture shows ${n[s] || 0} "${s}", the numbers say ${want[i]}`); });
      for (const s of STATES) if (n[s] && !used.includes(s)) stop('count', `"${s}" is in the picture and not in the tally`);
    }
  }
  if (j.per && total !== j.per) stop('count', `the things add up to ${total}, not ${j.per}`);

  // ---- the scale line and "of 100" against "in every 100"
  if (j.per && !new RegExp(`^1 .+ is 1 .+ in every ${j.per}$`).test(j.scale)) stop('scale', `say "1 egg is 1 try in every ${j.per}"`);
  if (!j.per && (!/^1 .+ is 1 .+/.test(j.scale) || /in every/.test(j.scale))) stop('scale', 'say "1 egg is 1 try"');
  if (j.per && j.of !== j.per) for (const [k, t] of Object.entries(words)) if (new RegExp(`\\b(?:out )?of (?:the |these |those )?${j.per}\\b(?! (?:requests|tasks|everyday))`).test(t)) stop('scale', `${k}: nobody counted ${j.per}. Say "in ${j.per}" or "in every ${j.per}"`);

  // ---- every figure in the words
  const shown = new Set([...STATES.map((s) => n[s]), total, j.per, j.of, n.good + (n.mixed || 0), (n.mixed || 0) + (n.bad || 0)].filter((x) => x > 0));
  for (const [k, t] of Object.entries(words)) {
    for (const f of figures(t)) if (!known(f) && !(f.word && told.has(f.raw) && /^(do|post)/.test(k)) && !sums.some((s) => s.v === f.v && s.pct === f.pct) && !(shown.has(f.v) && !f.pct) && !(f.v === 1) && !(f.v === 0)) stop('figure', `${k}: "${f.raw}" is not in any line from a source, and not a sum of ones that are`);
    const field = fenced(t); if (field) stop('fence', `${k}: we leave ${field[0]} alone ("${field[1]}")`);
    if (TIRED.test(t)) stop('words', `${k}: "${t.match(TIRED)[0]}" is a tired word`);
    if (DASHES.test(t)) stop('words', `${k}: no long dashes`);
    const stale = t.replace(/"[^"]*"/g, ' ').match(STALE); if (stale) stop('stale', `${k}: "${stale[0]}" is wrong by the time someone reads it. Give the date`);
    if (FIRST_PERSON.test(t.replace(/"[^"]*"/g, ' '))) stop('words', `${k}: only James says "I"`);
    if (/!|#\w|[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(t)) stop('words', `${k}: no shouting, hashtags or emoji`);
    if (!k.startsWith('post')) for (const s of t.split(/(?<=[.?])\s+(?=[A-Z0-9])/)) if (s.split(/\s+/).length > 30) stop('words', `${k}: a sentence has ${s.split(/\s+/).length} words, the most is 30`);
  }
  for (const s of j.sources) { const field = fenced(`${s.who} ${s.title} ${s.url}`); if (field) stop('fence', `a source: we leave ${field[0]} alone ("${field[1]}")`); }
  const main = j.facts.filter((f) => f.main), says = norm(j.finding + ' ' + j.short);
  if (!main.length) stop('source', 'mark the line that holds the main number: "main": true');
  for (const h of new Set(main.flatMap((f) => norm(f.line).match(HEDGE) || []))) if (!says.match(HEDGE)) stop('hedge', `the source says "${h}", the finding does not`);
  if (!figures(j.finding).some((f) => shown.has(f.v) || known(f))) stop('figure', 'the finding has no number in it');

  // ---- who, when, and whose machine wrote this
  if (!j.facts.some((f) => f.show)) stop('source', 'show at least one line in their own words');
  for (const [i, f] of j.facts.entries()) { if (!j.sources[f.source]) stop('source', `line ${i} points at a source that is not there`); if (f.show && f.line.split(/\s+/).length > 25) stop('source', `line ${i} is ${f.line.split(/\s+/).length} words. We quote 25 at most`); }
  if (j.facts.filter((f) => f.show).length > 4) stop('source', 'four quoted lines at most');
  for (const s of j.sources) if (!/^https:\/\//.test(s.url) || !s.who || !s.title) stop('source', 'a source needs a name, a title and an https address');
  for (const d of [j.counted.on, j.checked, ...j.sources.map((s) => s.on), ...(j.history || []).map((h) => h.on)].filter(Boolean)) if (!/^\d{4}-\d\d(-\d\d)?$/.test(d)) stop('date', `"${d}" is not a date`); else if (d.slice(0, 7) > now.slice(0, 7) || (d.length === 10 && d > now)) stop('date', `${d} has not happened yet`);
  if (!j.checked) stop('date', '"checked" is missing');
  if (RIVALS.test(Object.values(words).join(' ')) && !j.claude) stop('claude', 'it names Claude, its maker or a rival: set "claude": true so the page says who wrote it');

  // ---- posts
  const li = j.post?.linkedin, x = j.post?.x;
  if (li) {
    const first = li.split('\n')[0];
    if (!/\d/.test(first)) stop('post', 'LinkedIn: the first line carries the number'); if (first.length > 140) stop('post', `LinkedIn: the first line is ${first.length} letters, only 140 show`);
    if (/https?:|www\.|\.com\b/.test(li)) stop('post', 'LinkedIn: no link in the post'); if (li.length < 250 || li.length > 1300) stop('post', `LinkedIn: ${li.length} letters, keep it between 250 and 1,300`);
  }
  if (x && x.length > 270) stop('post', `X: ${x.length} letters, the most is 270`);
  return bad;
}

/** Models named in the words that stand on none of the pages. Where a number was read from the data a page carries for its own chart, the name may stand there too. */
export function strangers(j, pages) {
  const data = new Set([...(j.recounts || []).map((r) => r.source), ...j.facts.filter((f) => !f.show && pages[f.source]?.ok && !holds(pages[f.source].text, f.line)).map((f) => f.source)]);
  const all = pages.map((p, i) => (p?.ok ? norm(p.text + (data.has(i) ? ' ' + (p.raw || '') : '')) : '')).join(' ').replace(/-/g, ' ');
  return all.trim() ? [...new Set(Object.values(copy(j)).flatMap(names))].filter((m) => !all.includes(m.replace(/^claude /, ''))) : [];
}

/** Opens each source and looks for each line, and for any sign the page was taken back. */
export async function checkLive(j) {
  const bad = [], note = [], pages = await Promise.all(j.sources.map((s) => open(s.url)));
  pages.forEach((p, i) => { if (!p.ok) note.push(`source ${i} would not open (${p.status || p.why})`); });
  j.facts.forEach((f, i) => { const p = pages[f.source]; if (!p?.ok) { if (f.main) bad.push({ rule: 'live', why: `the main line cannot be checked: its page would not open (${p?.status || p?.why})` }); return; } if (!holds(p.text, f.line) && !(p.raw && !f.show && holds(p.raw, f.line))) bad.push({ rule: 'live', why: `line ${i} is not on the page: "${f.line.slice(0, 90)}"` }); });
  for (const r of j.recounts || []) { const p = pages[r.source]; if (!p?.ok) { bad.push({ rule: 'live', why: `"${r.says}" cannot be counted again: the page would not open` }); continue; } const v = recount(p, r); if (v !== figures(String(r.says))[0].v) bad.push({ rule: 'live', why: `the page's own data now adds up to ${v}, not ${r.says}` }); }
  for (const m of strangers(j, pages)) bad.push({ rule: 'live', why: `"${m}" is not on any of its pages` });
  const back = new Set(j.facts.filter((f) => f.main).map((f) => f.source)); for (const i of back) { const m = pages[i]?.ok && pages[i].text.match(TAKEN_BACK); if (m && !j.noted) bad.push({ rule: 'taken back', why: `source ${i} says "${pages[i].text.slice(Math.max(0, m.index - 60), m.index + 80).trim()}". Read it, then say what changed in "noted"` }); }
  return { bad, note };
}

/** The pictures: made from today's record, and the finished picture holds what the record says. */
export function checkPictures(j, stamp) {
  const bad = [], stop = (why) => bad.push({ rule: 'picture', why }), dir = at('media', j.slug), p = json(`media/${j.slug}/proof.json`, null);
  if (!p) { stop('not made yet: node press/media.mjs ' + j.slug); return bad; }
  if (stamp && p.stamp !== stamp) stop('older than the job: node press/media.mjs ' + j.slug);
  for (const s of STATES) if ((p.counted[s] || 0) !== (j.counts[s] || 0)) stop(`${p.counted[s]} ${s} can be seen in the finished picture, the job says ${j.counts[s]}`);
  if (p.least < .7) stop(`one thing is ${Math.round((1 - p.least) * 100)}% hidden`);
  if (p.table > .72) stop(`${Math.round(p.table * 100)}% of the picture is bare table`);
  for (const f of ['card.jpg', 'wide.jpg', 'table.webp', 'table-800.webp', 'tile.webp', 'reveal.mp4', 'reveal.gif', ...STATES.filter((s) => j.counts[s]).map((s) => s + '.webp')]) if (!fs.existsSync(path.join(dir, f))) stop(`${f} is missing`);
  const mb = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0) / 1e6; if (mb > 5) stop(`${mb.toFixed(1)} MB for one job. The most is 5`);
  return bad;
}

/** The built site: every link inside it leads somewhere, nothing is loaded from elsewhere. */
export function checkSite(root) {
  const bad = [], stop = (why) => bad.push({ rule: 'site', why }), pages = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') && pages.push(path.join(d, e.name)))); walk(root);
  const base = new URL(config.origin + '/').pathname;
  for (const f of pages) {
    const h = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
    for (const m of h.matchAll(/\b(?:href|src|srcset|url)=(?:"([^"]*)"|'([^']*)')/g)) for (const part of (m[1] ?? m[2]).split(m[0].startsWith('srcset') ? /,\s*/ : /$^/)) {
      let u = part.trim().split(' ')[0].split('#')[0].split('?')[0]; if (u === config.origin || u.startsWith(config.origin + '/')) u = base + u.slice(config.origin.length + 1);   // our own whole addresses are looked up too
      if (!u || /^(https?:|mailto:|data:)/.test(u)) continue;
      let t = u.startsWith('/') ? path.join(root, u.startsWith(base) ? u.slice(base.length) : u) : path.join(path.dirname(f), u); if (fs.existsSync(t) && fs.statSync(t).isDirectory()) t = path.join(t, 'index.html');
      if (!fs.existsSync(t)) stop(`${rel}: ${u} leads nowhere`);
    }
    for (const m of h.matchAll(/<(?:script|img|link rel="stylesheet"|iframe|video|audio)[^>]*\b(?:src|href)="(https?:[^"]+)"/g)) if (!m[1].startsWith(config.origin)) stop(`${rel}: loads ${m[1]} from somewhere else`);
    if (!/http-equiv="refresh"/.test(h)) { if (!/<title>[^<]{4,}/.test(h)) stop(`${rel}: no title`); if (DASHES.test(h.replace(/<q>[\s\S]*?<\/q>/g, ''))) stop(`${rel}: a long dash`); for (const m of h.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) stop(`${rel}: a picture without words`); }
  }
  return bad;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2), live = args.includes('--live'), only = args.filter((a) => !a.startsWith('-')), { stamp } = await import('./media.mjs');
  const P = props(), all = jobs(), L = json('press/ledger.json', []); let fails = 0, n = 0, drawn = 0;
  for (const j of all) {
    if (only.length && !only.includes(j.slug)) continue; n++;
    const bad = checkJob(j, { P }); if (P[j.prop] && fs.existsSync(at('media', j.slug, 'proof.json'))) { bad.push(...checkPictures(j, stamp(j))); drawn++; }
    if (live) { const r = await checkLive(j); bad.push(...r.bad); for (const x of r.note) console.log(`  note  ${j.slug}: ${x}`); }
    console.log(`${bad.length ? 'STOP' : 'pass'}  ${j.slug}`); for (const b of bad) console.log(`      ${b.rule}: ${b.why}`); fails += bad.length;
  }
  L.forEach((r, i) => { if (!all.some((j) => j.slug === r.job)) { console.log(`STOP  ledger: ${r.job} has no job file`); fails++; } if (i && r.on < L[i - 1].on) { console.log(`STOP  ledger: ${r.on} comes after ${L[i - 1].on}`); fails++; } });
  if (new Set(L.map((r) => r.job)).size !== L.length) { console.log('STOP  ledger: a job is in it twice'); fails++; }
  if (!only.length && fs.existsSync(at('dist'))) { const bad = checkSite(at('dist')); for (const b of bad) console.log(`STOP  site: ${b.why}`); fails += bad.length; }
  console.log(fails ? `GATE SHUT. ${fails} things to fix.` : `GATE OPEN. ${n} jobs pass${live ? ', and their lines are on their pages' : ''}. ${drawn} have pictures here, and those were counted.`); process.exit(fails ? 1 : 0);
}

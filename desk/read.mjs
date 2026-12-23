// SPDX-License-Identifier: MIT
// The desk. Every morning it reads the feeds, opens the pages people are pointing at, and lists every count it finds.
// It also opens the sources of every job already out, to see if a number has moved. No AI, no keys, nothing is sent anywhere.
//   node desk/read.mjs            writes desk/leads.json (what the writer chooses from) and desk/seen.json
import fs from 'node:fs';
import { FEEDS } from './feeds.mjs';
import { counts, sentences, HUMAN } from './count.mjs';
import { open, text } from '../press/source.mjs';
import { checkLive } from '../press/gate.mjs';
import { FENCE } from '../press/words.mjs';
import { at, json, published, today } from '../press/kit.mjs';

const DAYS = 5, OPEN = 90, KEEP = 24, now = new Date();
const AI = /\b(AI|A\.I\.|LLMs?|agents?|agentic|GPT|ChatGPT|Claude|Gemini|Copilot|OpenAI|Anthropic|DeepMind|chatbots?|language models?)\b/;
const WORK = /\b(agents?|agentic|assistants?|workflow|tasks?|jobs?|customers?|office|code|coding|developers?|email|inbox|browser|computer|shop|store|support|review|users?|people|workers?|incident|leak\w*|attack\w*|fail\w*|delet\w*|test\w*|study|survey|benchmark|audit|measur\w*|evaluat\w*)\b/i;
const QUIET = new Set(FEEDS.filter((f) => f.quiet).map((f) => new URL(f.url).hostname.replace(/^(www|api|feeds)\./, '')));
const canon = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^(www|m)\./, '') + x.pathname.replace(/\/$/, '').replace(/^\/(abs|pdf)\/(\d{4}\.\d+)(v\d+)?$/, '/html/$2')).toLowerCase(); } catch { return ''; } };
const strip = (s = '') => text(s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'"));
const deep = (o, p) => String(p).split('.').reduce((a, k) => a?.[k], o);

async function get(url, ms = 20000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'Mozilla/5.0 (compatible; feed-reader)' } });
  if (!r.ok) throw new Error(`answered ${r.status}`); return r.text();
}

async function items(f, seen) {
  const t = await get(f.url), tag = (s, n) => (s.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')) || [])[1];
  if (f.kind === 'json') return (f.list ? deep(JSON.parse(t), f.list) : JSON.parse(t)).map((x) => ({ title: deep(x, f.title), url: (f.link && deep(x, f.link)) || (f.url && f.id && !f.link ? `https://arxiv.org/abs/${deep(x, f.id)}` : ''), date: deep(x, f.date), text: f.text ? deep(x, f.text) : '', points: +deep(x, f.votes) || 0, links: [] }));
  if (f.kind === 'html') {
    const out = new Map();
    for (const m of t.matchAll(/<a\s[^>]*href="([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      let u; try { u = new URL(m[1], f.url); } catch { continue; }
      if (u.hostname !== new URL(f.url).hostname || !u.pathname.startsWith(f.at) || u.pathname.length < f.at.length + 3 || /\.(css|js|svg|png|xml|ico|webp|jpg)$/.test(u.pathname)) continue;
      const k = canon(u.href), title = strip(m[2]).trim().slice(0, 160); if (!out.has(k) || title.length > out.get(k).title.length) out.set(k, { title: title || u.pathname, url: u.href, links: [], text: '' });
    }
    const first = !seen[f.url]; const old = new Set(seen[f.url]?.links || []); seen[f.url] = { on: today(now), links: [...new Set([...old, ...out.keys()])].slice(-400) };
    return first ? [] : [...out].filter(([k]) => !old.has(k)).map(([, x]) => ({ ...x, date: now.toISOString(), fresh: true }));
  }
  return [...t.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map(([s]) => {
    const body = tag(s, 'content:encoded') || tag(s, 'content') || tag(s, 'description') || tag(s, 'summary') || '';
    const link = strip(tag(s, 'link') || '') || (s.match(/<link[^>]+href="([^"]+)"/i) || [])[1] || strip(tag(s, 'guid') || '');
    const html = body.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    return { title: strip(tag(s, 'title')).trim(), url: link.trim(), date: strip(tag(s, 'pubDate') || tag(s, 'published') || tag(s, 'updated') || tag(s, 'dc:date') || ''), text: strip(body).slice(0, 4000), links: [...html.matchAll(/href=["'](https?:\/\/[^"']+)/g)].map((m) => m[1]) };
  });
}

const pool = async (list, n, fn) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k).catch((e) => ({ error: e.message })); } })); return out; };

const seen = json('desk/seen.json', {}), told = new Set(published().flatMap((j) => j.sources.map((s) => canon(s.url)))), trouble = [];
const lists = await pool(FEEDS, 12, (f) => items(f, seen));
const pages = new Map();
const put = (u, x) => { const k = canon(u); if (!k || told.has(k)) return; const p = pages.get(k) || { url: u, title: '', text: '', by: new Set(), points: 0, role: null, date: null }; Object.assign(p, { title: p.title || x.title || '', text: p.text.length > (x.text || '').length ? p.text : x.text || '', points: Math.max(p.points, x.points || 0), role: p.role || x.role, who: p.who || x.who, date: p.date || x.date }); if (x.by) p.by.add(x.by); pages.set(k, p); };
lists.forEach((l, i) => {
  const f = FEEDS[i]; if (!Array.isArray(l)) { trouble.push(`${f.name}: ${l?.error}`); return; }
  for (const x of l) {
    const age = (now - new Date(x.date || 0)) / 864e5; if (!(age < DAYS) || age < -1.5) continue;
    if (f.role === 'picker') {
      const own = new URL(f.url).hostname.replace(/^www\./, '');
      if (f.kind === 'json') { if (x.url && AI.test(x.title)) put(x.url, { title: x.title, points: x.points, by: f.name, date: x.date }); continue; }
      for (const u of new Set([x.url, ...x.links])) { let h; try { h = new URL(u); } catch { continue; } if (h.hostname.endsWith(own) || h.pathname.length < 8 || /(twitter|x|youtube|linkedin|substack|bsky|reddit|wikipedia|amazon)\.(com|app|org)$/.test(h.hostname)) continue; put(u, { by: f.name, date: x.date }); }
      if (!/tldr|hacker/i.test(f.name)) put(x.url, { ...x, links: null, role: 'picker', who: f.name }); continue;
    }
    if (f.role !== 'counter' && !AI.test(`${x.title} ${x.text}`)) continue;
    put(x.url, { title: x.title, text: x.text, date: x.date, role: f.role, who: f.name, points: f.role === 'paper' ? x.points : 0, by: f.role === 'press' ? f.name : null });
  }
});

// Open the most promising first. A paper earns its place on its abstract; a page people link to earns it by the links.
const guess = (p) => ({ counter: 9, maker: 5, paper: 0, picker: 2, press: 2 }[p.role] ?? 3) + 3 * p.by.size + Math.min(6, Math.log2(1 + p.points)) + (WORK.test(p.title) ? 2 : 0) + (HUMAN.test(p.title) ? 4 : 0) + (p.role === 'paper' ? 3 * Math.min(3, counts(p.text, 3).length) + (/\bagents?\b/i.test(p.title) ? 3 : 0) + (/\d+(\.\d+)?%/.test(p.text) ? 2 : 0) : 0);
const all = [...pages.values()].filter((p) => !FENCE.some(([, r]) => r.test(p.title))).map((p) => ({ ...p, g: guess(p) })).sort((a, b) => b.g - a.g);
const shut = (u) => { const h = new URL(u).hostname.replace(/^www\./, ''); return [...QUIET].some((q) => h.endsWith(q)); };
const opened = await pool(all.filter((p) => !shut(p.url)).slice(0, OPEN), 10, async (p) => {
  const u = p.url.replace(/arxiv\.org\/(abs|pdf)\/(\d{4}\.\d+)(v\d+)?.*/, 'arxiv.org/html/$2'); let r = await open(u); if (!r.ok && u !== p.url) r = await open(p.url);
  if (!r.ok) return null; const found = counts(r.text, 6).filter((c) => !FENCE.some(([, x]) => x.test(c.line))); if (!found.length || !AI.test(r.text.slice(0, 20000))) return null;
  return { ...p, url: r.ok && u !== p.url ? u : p.url, title: p.title || sentences(r.text)[0]?.slice(0, 120), found };
});
const leads = opened.filter((x) => x?.found).map((p) => ({ ...p, score: +(p.found[0].v * 4 + (p.found[1]?.v || 0) + p.g).toFixed(1) })).sort((a, b) => b.score - a.score).filter((p, i, l) => l.slice(0, i).filter((q) => (q.role === 'paper') === (p.role === 'paper')).length < (p.role === 'paper' ? 9 : KEEP - 9))
  .map((p, i) => ({ id: `L${i + 1}`, title: p.title, url: p.url, who: p.who, role: p.role || 'linked', on: p.date ? today(new Date(p.date)) : null, picked: [...p.by], points: p.points || undefined, score: p.score, counts: p.found.map((c, k) => ({ id: `L${i + 1}.${k + 1}`, a: c.a, b: c.b, share: c.share, line: c.line })) }));

// Has a number we already published moved? A page must say so two mornings running before the site mentions it.
const before = Object.fromEntries((json('desk/leads.json', { moved: [] }).moved || []).map((m) => [m.job, m]));
const moved = (await pool(published(), 4, async (j) => { const why = (await checkLive(j)).bad.map((x) => x.why).filter((w) => !/would not open|answered|timed? ?out/i.test(w)); return why.length ? { job: j.slug, why, days: (before[j.slug]?.days || 0) + (before[j.slug]?.on === today(now) ? 0 : 1), on: today(now) } : null; })).filter((x) => { if (x?.error) trouble.push(`checking what is out: ${x.error}`); return x && !x.error; });

fs.writeFileSync(at('desk/leads.json'), JSON.stringify({ on: today(now), read: FEEDS.length - trouble.length, of: FEEDS.length, opened: opened.filter(Boolean).length, trouble, moved, leads }, null, 1) + '\n');
fs.writeFileSync(at('desk/seen.json'), JSON.stringify(seen) + '\n');
console.log(`DESK ${today(now)}: ${FEEDS.length - trouble.length} of ${FEEDS.length} feeds, ${all.length} pages, ${leads.length} leads, ${moved.length} moved${trouble.length ? `\n  no answer: ${trouble.join('; ')}` : ''}`);
for (const l of leads.slice(0, 14)) console.log(`${l.id.padEnd(4)} ${String(l.score).padStart(5)} ${(l.who || 'linked').slice(0, 18).padEnd(18)} ${l.title.slice(0, 70)}\n       ${l.counts.slice(0, 2).map((c) => `${c.a} of ${c.b}: ${c.line.slice(0, 150)}`).join('\n       ')}`);

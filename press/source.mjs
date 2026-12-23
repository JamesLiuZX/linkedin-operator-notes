// SPDX-License-Identifier: MIT
// Opens a source and gives back its words, so code can look for a line in it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { norm } from './numbers.mjs';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '…', thinsp: ' ', times: '×', shy: '' };
export const text = (html) => String(html)
  .replace(/<(annotation(?:-xml)?)\b[\s\S]*?<\/\1>/gi, '')   // maths is written twice on arXiv pages: once to see, once for machines
  .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/td|\/th|\/section|\/article)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m)
  .replace(/\s+/g, ' ').trim();

const kept = new Map();
/** {ok, status, text}. Never throws: a source that will not open is a fact about the source. */
export function open(url, { tries = 2, wait = 25000 } = {}) {
  if (!kept.has(url)) kept.set(url, (async () => {
    let last = { ok: false, status: 0, text: '' };
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(wait), headers: { 'user-agent': 'Mozilla/5.0 (compatible; source-check/1.0)', accept: 'text/html,application/pdf,application/json,text/plain;q=0.9,*/*;q=0.5' } });
        const kind = r.headers.get('content-type') || '', b = Buffer.from(await r.arrayBuffer());
        last = { ok: r.ok, status: r.status, text: '' };
        if (!r.ok) { if (r.status === 403 || r.status === 404 || r.status === 410 || r.status === 401) return last; continue; }
        if (/pdf/.test(kind) || b.subarray(0, 5).toString() === '%PDF-') {
          const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'src-')), 'a.pdf'); fs.writeFileSync(f, b);
          last.text = execFileSync('pdftotext', ['-q', f, '-'], { maxBuffer: 1 << 28 }).toString().replace(/-\n(?=[a-z])/g, '').replace(/\s+/g, ' '); fs.rmSync(path.dirname(f), { recursive: true });
        } else { last.raw = b.toString('utf8').replace(/\\"/g, '"'); last.text = /json|text\/plain|javascript/.test(kind) ? last.raw : text(last.raw); }
        return last;
      } catch (e) { last = { ok: false, status: 0, text: '', why: String(e.cause?.code || e.name) }; }
    }
    return last;
  })());
  return kept.get(url);
}

const tight = (s) => norm(s).replace(/[\s"']+/g, '');
/** Is this line on that page, word for word? Spaces and the shape of quote marks do not count. */
export const holds = (page, line) => { const l = tight(line); return l.length > 11 && tight(page).includes(l); };
/** Adds up numbers in the data a page carries for its own chart. "inside" narrows it down, one pattern or several in turn.
 *  "add" finds the numbers to add. "count" finds things to count instead. */
export function recount({ text: words = '', raw = '' }, r) {
  const inside = [r.inside || []].flat(), here = inside[0] && new RegExp(inside[0]).test(words) ? words : raw || words;
  let parts = [here];
  for (const p of inside) parts = parts.flatMap((t) => [...t.matchAll(new RegExp(p, 'g'))].map((m) => m[0]));
  if (r.count) return parts.reduce((a, t) => a + [...t.matchAll(new RegExp(r.count, 'g'))].length, 0);
  return parts.reduce((a, t) => a + [...t.matchAll(new RegExp(r.add, 'g'))].reduce((b, m) => b + +m[1], 0), 0);
}

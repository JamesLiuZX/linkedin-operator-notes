// SPDX-License-Identifier: MIT
// Small things every part of the press shares: reading jobs, dates in Singapore, safe text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../config.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const at = (...p) => path.join(ROOT, ...p);
export const read = (f) => fs.readFileSync(at(f), 'utf8');
export const json = (f, spare) => { try { return JSON.parse(read(f)); } catch (e) { if (spare !== undefined && e.code === 'ENOENT') return spare; throw new Error(`${f}: ${e.message}`); } };
export const STATES = ['good', 'mixed', 'bad'];

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A page's address on the web. The host takes a closing slash away, so we never print one. */
export const web = (p = '') => `${config.origin}/${p}`.replace(/\/+$/, '');
/** Text for a page: safe, with curly quotes, and numbers that never break over a line. */
export const say = (s) => esc(String(s ?? '').replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])'/g, '$1‘').replace(/'/g, '’'))
  .replace(/\b(GPT|Terra)-(\d)/g, '$1-&#8288;$2')
  .replace(/(\d) (in|of|out of) (every |the )?(\d)/g, (m, a, b, c, d) => `${a}&nbsp;${b}&nbsp;${c ? c.trim() + '&nbsp;' : ''}${d}`);

/** Today's date in Singapore, as 2026-12-24. The one place a date is worked out. */
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: config.zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const weekday = (d) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
export const long = (d) => {
  const [y, m, day] = d.split('-'); const name = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1];
  return day ? `${+day} ${name} ${y}` : `${name} ${y}`;
};
export const days = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
export const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function jobs() {
  return fs.readdirSync(at('jobs')).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const j = json('jobs/' + f);
    if (j.slug + '.json' !== f) throw new Error(`jobs/${f}: the slug inside says "${j.slug}"`);
    j.counts = { good: 0, mixed: 0, bad: 0, ...j.counts };
    j.total = j.counts.good + j.counts.mixed + j.counts.bad;
    return j;
  });
}
export const props = () => Object.fromEntries(fs.readdirSync(at('props')).filter((d) => fs.existsSync(at('props', d, 'prop.json'))).map((d) => [d, json(`props/${d}/prop.json`)]));

/** What is on the site, newest first. The ledger is the only record of what was published and when. */
export function published(all = jobs(), ledger = json('press/ledger.json', [])) {
  const by = Object.fromEntries(all.map((j) => [j.slug, j]));
  return ledger.map((r, i) => ({ ...by[r.job], out: r.on, no: i + 1 })).filter((j) => j.slug).reverse();
}

/** The picture in words, for people who cannot see it. */
export function alt(j, P) {
  const n = STATES.filter((s) => j.counts[s]).map((s) => `${comma(j.counts[s])} ${P.words[s]}`);
  const list = n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0];
  return `${comma(j.total)} ${P.many} on a ${{ denim: 'blue', moss: 'green', ochre: 'mustard', chalk: 'pale grey' }[j.table || P.table]} table, seen from above: ${list}.`;
}
export { config };

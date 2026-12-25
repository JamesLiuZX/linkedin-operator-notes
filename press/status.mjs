// SPDX-License-Identifier: MIT
// The first thing a scheduled run reads: what to do now, in one line, worked out by code and not by mood.
import { execFileSync } from 'node:child_process';
import { at, config, jobs, json, today, weekday, days, published } from './kit.mjs';
import { isFresh, line, shelf } from './slot.mjs';
import { lastPost, ready } from './bank.mjs';

const day = today(), all = jobs(), L = json('press/ledger.json', []), stock = shelf(all, L), D = json('desk/leads.json', { leads: [], moved: [] }), held = json('press/held.json', []);
/** The day the newest job file was added, from git. A short clone's oldest commit seems to add every file, so it does not count. */
const written = () => { try { const t = execFileSync('git', ['log', '-1', '--diff-filter=A', '--min-parents=1', '--format=%cI', '--', 'jobs'], { cwd: at('.'), encoding: 'utf8' }).trim(); return t && today(new Date(t)); } catch { return ''; } };
const next = [...Array(8).keys()].map((i) => line({ now: new Date(Date.now() + i * 864e5), all, ledger: L, shelf: true })).find((l) => l.jobs.length);
const due = line({ all, ledger: L, shelf: true }).jobs.length > 0;
const first = L[0]?.on || day, idle = days(lastPost() || first, day);
let go = 'WRITE', why = 'one new job, from the best lead on the desk';
if (config.on === false) { go = 'STOP'; why = 'config.mjs says the press is off'; }
else if (held.length) { go = 'MEND'; why = `the gate stopped ${held.map((h) => h.job).join(', ')}. Fix that first, then write`; }
else if (D.moved?.some((m) => m.days >= 2)) { go = 'MEND'; why = `a number we published has moved: ${D.moved.filter((m) => m.days >= 2).map((m) => m.job).join(', ')}. Bring that page up to date first`; }
else if (written() === day) { go = 'REST'; why = 'a job was already written today, and one a day is enough'; }
else if (idle >= 28 && stock.length >= 4) { go = 'REST'; why = `nothing was posted for ${idle} days and the shelf is full. Do not write. Tell James once, then stay quiet`; }
else if (idle >= 14 && weekday(day) !== 'Wed') { go = 'REST'; why = `nothing was posted for ${idle} days, so one a week is enough: only on Wednesdays`; }
console.log(`${go}: ${why}.`);
if (due) console.log('DUE: nothing is out yet today. Do not stop before something is: RUNBOOK.md, step 6.');
console.log(`Today ${day} (${weekday(day)}). Out: ${published(all, L).length}, last ${L.at(-1)?.job || 'none'} on ${L.at(-1)?.on || '-'}. On the shelf: ${stock.length} (${stock.filter((j) => isFresh(j, day)).length} fresh).`);
console.log(`Next out: ${next ? `${weekday(next.day)} ${next.day}, ${next.jobs[0].slug}` : 'nothing'}. Posts ready: ${ready('linkedin').length} LinkedIn, ${ready('x').length} X. Last posted: ${lastPost() || 'never'}.`);
console.log(`Desk: read ${D.on || 'never'}, ${D.leads.length} leads, ${(D.moved || []).length} moved.`);

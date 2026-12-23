// SPDX-License-Identifier: MIT
// The first thing a scheduled run reads: what to do now, in one line, worked out by code and not by mood.
import { config, jobs, json, today, weekday, days, published } from './kit.mjs';
import { line, shelf } from './slot.mjs';
import { lastPost, ready } from './bank.mjs';

const day = today(), all = jobs(), L = json('press/ledger.json', []), stock = shelf(all, L), D = json('desk/leads.json', { leads: [], moved: [] }), held = json('press/held.json', []);
const first = L[0]?.on || day, idle = days(lastPost() || first, day);
let go = 'WRITE', why = 'one new job, from the best lead on the desk';
if (config.on === false) { go = 'STOP'; why = 'config.mjs says the press is off'; }
else if (held.length) { go = 'MEND'; why = `the gate stopped ${held.map((h) => h.job).join(', ')}. Fix that first, then write`; }
else if (D.moved?.some((m) => m.days >= 2)) { go = 'MEND'; why = `a number we published has moved: ${D.moved.filter((m) => m.days >= 2).map((m) => m.job).join(', ')}. Bring that page up to date first`; }
else if (idle >= 28 && stock.length >= 4) { go = 'REST'; why = `nothing was posted for ${idle} days and the shelf is full. Do not write. Tell James once, then stay quiet`; }
else if (idle >= 14 && weekday(day) !== 'Wed') { go = 'REST'; why = `nothing was posted for ${idle} days, so one a week is enough: only on Wednesdays`; }
console.log(`${go}: ${why}.`);
console.log(`Today ${day} (${weekday(day)}). Out: ${published(all, L).length}, last ${L.at(-1)?.job || 'none'} on ${L.at(-1)?.on || '-'}. On the shelf: ${stock.length} (${stock.filter((j) => j.release === 'fresh').length} fresh).`);
console.log(`Next in line now: ${line({ all, ledger: L }).jobs[0]?.slug || 'nothing fresh'}. Posts ready: ${ready('linkedin').length} LinkedIn, ${ready('x').length} X. Last posted: ${lastPost() || 'never'}.`);
console.log(`Desk: read ${D.on || 'never'}, ${D.leads.length} leads, ${(D.moved || []).length} moved.`);

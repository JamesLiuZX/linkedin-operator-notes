// SPDX-License-Identifier: MIT
// Whose turn is it? At most one job a day, only on the days set in config.mjs, never late and never twice.
import { config, jobs, json, today, weekday, days } from './kit.mjs';

const age = (j, day) => days(j.counted.on.length === 7 ? j.counted.on + '-01' : j.counted.on, day);
/** Fresh is about the count: out for two weeks at most, and checked in the last ten days. Anything older waits on the shelf like the rest. */
export const isFresh = (j, day = today()) => j.release === 'fresh' && days(j.checked, day) <= 10 && age(j, day) <= 14;

/** Before eight in the morning the shelf belongs to the writer, who may still land something new. */
export const early = (now = new Date()) => +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: config.zone }).format(now) < 8;

/**
 * The jobs that may take today's place, best first. An empty list means nothing goes out today.
 * Of two counts from the same day, the one checked last goes first. Then the shelf: a job whose sources were opened again today, which is
 * how the writer fills a day without news, or any of them on a morning run (shelf), after the writer has had its turn.
 */
export function line({ now = new Date(), all = jobs(), ledger = json('press/ledger.json', []), shelf = false, rule = config } = {}) {
  const day = today(now), out = new Set(ledger.map((r) => r.job));
  if (rule.on === false) return { day, why: 'the press is switched off in config.mjs', jobs: [] };
  if (!rule.days.includes(weekday(day))) return { day, why: `${weekday(day)} is not one of our days`, jobs: [] };
  if (ledger.some((r) => r.on === day)) return { day, why: 'something already went out today', jobs: [] };
  const left = all.filter((j) => !out.has(j.slug)), fresh = left.filter((j) => isFresh(j, day)).sort((a, b) => age(a, day) - age(b, day) || b.checked.localeCompare(a.checked));
  const last = ledger.slice(-2).map((r) => all.find((j) => j.slug === r.job)).filter(Boolean);
  const same = (j) => last.filter((l) => l.prop === j.prop).length * 2 + last.filter((l) => l.table === j.table).length;
  const again = (j) => j.checked === day, spare = left.filter((j) => !fresh.includes(j) && (shelf || again(j))).sort((a, b) => again(b) - again(a) || same(a) - same(b) || a.slug.localeCompare(b.slug));
  return { day, why: fresh.length ? 'a fresh one is ready' : spare.length ? 'nothing fresh, so one from the shelf' : shelf ? 'the shelf is empty' : 'nothing fresh is waiting', jobs: [...fresh, ...spare] };
}
export const shelf = (all = jobs(), ledger = json('press/ledger.json', [])) => { const out = new Set(ledger.map((r) => r.job)); return all.filter((j) => !out.has(j.slug)); };

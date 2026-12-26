// SPDX-License-Identifier: MIT
// The posts that are ready, and the record of what was posted. Nothing here can post: it only prints and writes things down.
//   node press/bank.mjs                          what is ready, what was posted, how many are left
//   node press/bank.mjs --next 10                the next ten in full, with the picture and a time for each
//   node press/bank.mjs --posted <slug> <linkedin|x> <2026-12-28>    write down that it went out (or is queued for that day)
import fs from 'node:fs';
import { at, config, jobs, json, published, today, weekday, web } from './kit.mjs';

// Say which AI helped when the story is about its maker or a rival of its maker.
const last = (j) => `Researched and drawn with ${j.claude ? 'Claude, an AI made by Anthropic' : 'AI'}. Read and approved by me.`;
const FILE = 'press/posted.json', done = json(FILE, []), args = process.argv.slice(2);
const has = (slug, where) => done.some((r) => r.job === slug && r.where === where);
export const text = (j, where) => (where === 'linkedin' ? `${j.post.linkedin}\n\n${last(j)}` : j.post.x);
export const ready = (where = 'linkedin') => published().filter((j) => j.post?.[where] && !has(j.slug, where)).sort((a, b) => (b.slug === config.start) - (a.slug === config.start));
export const lastPost = () => done.map((r) => r.on).sort().at(-1) || null;

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (args[0] === '--posted') {
    const [, job, where, on] = args; if (!jobs().some((j) => j.slug === job) || !['linkedin', 'x'].includes(where) || !/^\d{4}-\d\d-\d\d$/.test(on || '')) { console.error('Say: --posted <slug> <linkedin|x> <date>'); process.exit(1); }
    if (!has(job, where)) { done.push({ on, job, where }); done.sort((a, b) => a.on.localeCompare(b.on)); fs.writeFileSync(at(FILE), JSON.stringify(done, null, 1) + '\n'); } console.log(`Written down: ${job} on ${where}, ${on}.`);
  } else {
    const n = args[0] === '--next' ? +args[1] || 10 : 0, day = today(), wait = ready('linkedin');
    console.log(`BANK ${day}: ${wait.length} ready for LinkedIn, ${ready('x').length} for X. Last post: ${lastPost() || 'none yet'}.`);
    // Slots in Singapore time that also reach London and New York: Monday 21:00, Wednesday 16:00, Friday 15:00.
    const TIME = { Mon: '21:00', Wed: '16:00', Fri: '15:00' }; let d = new Date(day + 'T04:00:00Z'), used = new Set(done.map((r) => r.on));
    const next = () => { do { d = new Date(+d + 864e5); } while (!TIME[weekday(today(d))] || used.has(today(d))); used.add(today(d)); return `${today(d)} ${TIME[weekday(today(d))]} (${config.zone})`; };
    for (const j of wait.slice(0, n)) console.log(`\n==== ${j.slug}\nwhen: ${next()}\npicture: ${web(`media/${j.slug}/card.jpg`)}\npage: ${web(j.slug)}\n---- LinkedIn\n${text(j, 'linkedin')}${j.post.x ? `\n---- X\n${text(j, 'x')}` : ''}`);
    if (!n) for (const j of wait) console.log(`  ${j.slug}`);
  }
}

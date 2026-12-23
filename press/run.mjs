// SPDX-License-Identifier: MIT
// The press. One command, the same here and on GitHub. No AI, no keys.
//   node press/run.mjs              draw, check and build what is published, and let out a fresh job if it is our day
//   node press/run.mjs --morning    the same, after reading the feeds. An empty day is filled from the shelf
//   node press/run.mjs --live       after the site is up: is the newest job really there?
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { at, config, json, jobs, props, published } from './kit.mjs';
import { checkJob, checkLive, checkPictures, checkSite } from './gate.mjs';
import { line, shelf } from './slot.mjs';
import { make, restore, stamp } from './media.mjs';

const flag = (f) => process.argv.includes(f), node = (...a) => execFileSync('node', a, { cwd: at('.'), stdio: 'inherit' });
const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n\n'); };
const save = (f, o) => fs.writeFileSync(at(f), JSON.stringify(o, null, 1) + '\n');

if (flag('--live')) {
  const want = json('dist/latest.json'), end = Date.now() + 6 * 60e3; let got = null;
  do { got = await fetch(`${config.origin}/latest.json?${Date.now()}`).then((r) => r.json()).catch(() => null); if (got?.latest === want.latest && got?.jobs === want.jobs) break; await new Promise((r) => setTimeout(r, 15e3)); } while (Date.now() < end);
  const ok = got?.latest === want.latest && got?.jobs === want.jobs, page = ok && await fetch(`${config.origin}/${want.latest}/`), card = ok && await fetch(`${config.origin}/media/${want.latest}/card.jpg`);
  if (!ok || !page.ok || !card.ok) { say(`STOP: the live site shows ${got?.latest || 'nothing'}, it should show ${want.latest}`); process.exit(1); }
  say(`LIVE: ${config.origin}/${want.latest}/`); process.exit(0);
}

if (flag('--morning')) { try { node('desk/read.mjs'); } catch { say('The desk could not finish. The press carries on without it.'); } }

// 1. Whose turn is it? The first job in line that passes every check, with its sources opened again, takes the place.
const P = props(), all = jobs(), L = json('press/ledger.json', []), turn = line({ all, ledger: L, shelf: flag('--morning') }), held = [];
let went = null;
for (const j of turn.jobs) {
  const bad = checkJob(j, { P, now: turn.day }); if (!bad.length) bad.push(...(await checkLive(j)).bad);
  if (!bad.length) { L.push({ on: turn.day, job: j.slug }); save('press/ledger.json', L); went = j.slug; break; }
  held.push({ job: j.slug, on: turn.day, why: bad.map((b) => `${b.rule}: ${b.why}`) });
}
if (held.length || fs.existsSync(at('press/held.json'))) save('press/held.json', held);
say(went ? `OUT: ${went} (${turn.why})` : `Nothing new: ${held.length ? 'every job in line was stopped by the gate, see press/held.json' : turn.why}`);

// 2. Pictures: keep what the live site already has, draw the rest.
const list = published(all, L), need = [];
for (const j of list) { const bad = checkJob(j, { P, now: turn.day }); if (bad.length) { say(`STOP: ${j.slug} is out, and no longer passes: ${bad.map((b) => b.why).join('; ')}`); process.exit(1); } if (json(`media/${j.slug}/proof.json`, {}).stamp !== stamp(j) && !(await restore(j))) need.push(j); }
await make(need);
for (const j of list) { const bad = checkPictures(j, stamp(j)); if (bad.length) { say(`STOP: ${j.slug}: ${bad.map((b) => b.why).join('; ')}`); process.exit(1); } }

// 3. The site.
node('press/sources.mjs');
node('press/build.mjs');
const bad = checkSite(at('dist')); if (bad.length) { say('STOP: ' + bad.slice(0, 8).map((b) => b.why).join('; ')); process.exit(1); }
say(`READY: ${list.length} jobs on the site, ${shelf(all, L).length} on the shelf, ${need.length} drawn today.`);

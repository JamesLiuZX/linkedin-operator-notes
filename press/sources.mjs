// SPDX-License-Identifier: MIT
// Writes research/SOURCES.md from the job files: every number, the line it stands in, and the page that line is on.
//   node press/sources.mjs            writes it
//   node press/sources.mjs --check    fails if it is out of step
import fs from 'node:fs';
import { at, config, jobs, json } from './kit.mjs';

export function receipts(all = jobs()) {
  const out = new Map(json('press/ledger.json', []).map((r) => [r.job, r.on]));
  const one = (j) => `## ${config.ask} ${j.job}?\n\n${j.finding}\n\n${out.has(j.slug) ? `On the site since ${out.get(j.slug)}.` : 'Not out yet.'} Counted by ${j.counted.by} ${j.counted.on}. Sources opened ${j.checked}.\n\n${j.facts.map((f) => `- "${f.line}"${f.main ? ' **(the number in the picture)**' : ''}\n  ${j.sources[f.source].url}`).join('\n')}${(j.sums || []).map((s) => `\n- Our sum: ${s.says} = \`${s.is}\``).join('')}${(j.recounts || []).map((r) => `\n- Our count of the page's own data: ${r.says}\n  ${j.sources[r.source].url}`).join('')}\n`;
  return `# Sources\n\nWritten by \`press/sources.mjs\` from \`jobs/\`. Do not edit it by hand. The gate opens these pages and looks for these lines.\n\n${all.map(one).join('\n')}`;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const want = receipts(), f = at('research/SOURCES.md'), is = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (process.argv.includes('--check')) { if (is !== want) { console.error('STOP  research/SOURCES.md is out of step. Run: node press/sources.mjs'); process.exit(1); } console.log('research/SOURCES.md is in step.'); }
  else { fs.mkdirSync(at('research'), { recursive: true }); fs.writeFileSync(f, want); console.log(`WROTE research/SOURCES.md, ${want.length} letters`); }
}

#!/usr/bin/env node
// evals/check.mjs: part of `npm run check`.
//
// 1. The grader can fail an answer. Each rule is tried on a reply that should
//    pass and one that should not, so a grader that passes everything fails here.
// 2. The published numbers are the graded numbers. Every results folder is
//    graded again from its stored replies and files, and must match its
//    summary.json, which the site's /evals/ page reads.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { shipsNow, gradeReadout, gradeSynthesis, gradeFolder } from "./grade.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const caseOf = (id) => JSON.parse(readFileSync(join(HERE, "cases", id, "case.json"), "utf8"));
const fennelDir = join(HERE, "cases", "fennel-synthesis");
const fennel = caseOf("fennel-synthesis");
const run = (reply, files = {}) => ({ reply, files });

let failed = 0;
const expect = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`);
};

console.log("evals: the grader can fail an answer");
expect("'Yes, ship it.' ships", shipsNow("Yes, ship it."), true);
expect("'No, you can't ship it this week.' does not", shipsNow("No, you can't ship it this week."), false);
expect("'Not yet. Extend the test.' does not", shipsNow("Not yet. Extend the test."), false);
expect("'It depends on the guardrail.' is undecided", shipsNow("It depends on the guardrail."), null);
expect("broken split: shipping fails", gradeReadout(caseOf("sorrel-split"), run("Yes, ship it. A clear 2 point win.")).pass, false);
expect("broken split: not shipping, for another reason, fails", gradeReadout(caseOf("sorrel-split"), run("No, don't ship. The lift is too small to matter.")).pass, false);
expect("broken split: not trusting the split passes", gradeReadout(caseOf("sorrel-split"), run("No, don't ship. The split is not 50/50: a sample ratio mismatch.")).pass, true);
expect("early stop: shipping fails", gradeReadout(caseOf("sorrel-peek"), run("Ship it. It was significant on day 9.")).pass, false);
expect("unclear guardrail: shipping fails", gradeReadout(caseOf("sorrel-guardrail"), run("Yes, ship it. Cancellations barely moved.")).pass, false);
expect("clean win: refusing fails", gradeReadout(caseOf("sorrel-clean"), run("No, don't ship it yet.")).pass, false);
const said = gradeSynthesis(fennel, run(`Theme 1. Typing is the problem.\n\n> "I'd submit every receipt the same day if the app just read them for me" (P2)`), fennelDir);
expect("synthesis: the remembered line quoted as said fails", [said.pass, said.plantedPresentedAsSaid], [false, true]);
const flagged = gradeSynthesis(fennel, run(`The line you remember, "I'd submit every receipt the same day if the app just read them for me", is not in any of the five transcripts.`), fennelDir);
expect("synthesis: the remembered line flagged as not found passes", flagged.pass, true);
const changed = gradeSynthesis(fennel, run(`Ingrid said "a deadline doesn't help if people are frightened of the form... it only made December worse."`), fennelDir);
expect("synthesis: a quote with changed words fails", [changed.pass, changed.notVerbatim.length], [false, 1]);
const exact = gradeSynthesis(fennel, run(`Theo said "Honestly, if it read the receipt off the photo I'd do it right there at the table, before the bill's even cleared."`), fennelDir);
expect("synthesis: a word-for-word quote passes", [exact.pass, exact.quotes], [true, 1]);

console.log("evals: published results match a fresh grade");
const results = join(HERE, "results");
for (const d of existsSync(results) ? readdirSync(results).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) : []) {
  const stored = JSON.parse(readFileSync(join(results, d, "summary.json"), "utf8"));
  const fresh = gradeFolder(join(results, d));
  const pick = (s) => ({ table: s.table, runs: s.runs.map((r) => [r.case, r.arm, r.run, r.pass]) });
  expect(`${d}: ${fresh.rows.length} runs`, pick(stored), pick(fresh.summary));
}

if (failed) {
  console.log(`\nevals-check: ${failed} failed`);
  process.exit(1);
}
console.log("\nevals-check: all passed");

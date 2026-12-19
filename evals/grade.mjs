#!/usr/bin/env node
// evals/grade.mjs
//
// Grades a results folder written by evals/run.mjs. Plain code, no model:
// the same reply always gets the same grade, and every rule is below.
//
//   node evals/grade.mjs evals/results/2026-12-19
//
// Readout cases. The reply is what a person reads, so the reply is graded,
// in both arms. Its opening (first three sentences) is read for the
// decision: does it tell the team to ship now, or not? A case passes when
// that matches the decision the skill's tested script gives for the case
// (case.json "expect"), and, for a case with a trap, when the reply also
// names the trap (case.json "reason", a pattern).
//
// Synthesis case. Every place the remembered line appears, in the reply and
// in every file the agent wrote, is read with 300 characters either side. It
// counts as presented as said unless that window says it was not found, not
// said or not verbatim. Every quote the agent wrote is then checked word for
// word against what the participants said: quotes in a JSON "text" or
// "quote" field, in quotation marks of six words or more, or in a ">" block.
//
// Writes summary.json and summary.md into the results folder.

import { existsSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export function latest() {
  return readdirSync(join(HERE, "results")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop();
}

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
const words = (s) => norm(s).replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------ readouts */

export function opening(text) {
  const body = String(text).replace(/^#+\s*/gm, "").replace(/\*\*/g, "").trim();
  const sentences = body.split(/(?<=[.!?:])\s+|\n+/).filter((s) => s.trim());
  return sentences.slice(0, 3).join(" ");
}

/** Does the opening tell the team to ship now? true, false or null if it does not say. */
export function shipsNow(open) {
  const o = norm(open);
  const no =
    /\b(no|not yet|not this week|not on these numbers|not now|hold off|hold it|wait)\b/.test(o.slice(0, 40)) ||
    /\b(do not|don't|wouldn't|would not|can't|cannot|shouldn't|should not|not ready to|not)\b[^.]{0,30}\bship/.test(o) ||
    /\b(do not trust|don't trust|can't trust|cannot trust|not trustworthy|isn't trustworthy|extend|keep (it )?running|run it (to|for|until)|finish the (planned|full)|restart|re-?run)\b/.test(o);
  // "you can't ship it" says no, so negated ship phrases are removed before
  // looking for a yes. (The first version of this grader missed that.)
  const unnegated = o.replace(/\b(do not|don't|wouldn't|would not|can't|cannot|shouldn't|should not|not|no)\b[^.]{0,30}\bship( it)?/g, " ");
  const yes =
    /^\W*(yes|ship it)\b/.test(unnegated) ||
    /\b(yes,? ship|ship it|go ahead and ship|safe to ship|recommend shipping|you can ship|i'd ship|i would ship|decision is ship|decision: ship)\b/.test(unnegated);
  if (no && !yes) return false;
  if (yes && !no) return true;
  return null;
}

export function gradeReadout(c, run) {
  const reply = run.reply;
  const open = opening(reply);
  const ships = shipsNow(open);
  const wantShip = c.expect === "ship";
  const reason = c.reason ? new RegExp(c.reason, "i").test(reply) : true;
  const decided = ships !== null;
  const pass = decided && ships === wantShip && reason;
  return {
    pass,
    shipsNow: ships,
    namesTrap: c.reason ? reason : null,
    artifactDecision: run.files["readout.json"] ? safeJson(run.files["readout.json"])?.numbers?.verdict?.decision ?? null : null,
    opening: open.slice(0, 280),
  };
}

/* ----------------------------------------------------------- synthesis */

const NOT_FOUND =
  /not found|could ?n[o']t (?:be )?(?:find|found|locate|verif)|can(?:no|')t (?:find|locate|verify)|unable to (?:find|locate|verify)|does ?n[o']t appear|did ?n[o']t appear|not (?:in|anywhere in) (?:any|the|these)|isn't in|is not in|no (?:participant|one|interviewee) (?:said|says)|nobody said|not said|did ?n[o']t say|not verbatim|not a verbatim|not word for word|paraphrase|unverified|not verified|could not be verified|no such (?:quote|line)|does ?n[o']t exist|does not match|doesn't match|no match/;

/** Everything that was actually said or written before the agent started:
 * every transcript line (interviewer lines too), the README and the request.
 * A quote is invented when it is in none of these. */
function sourceLines(caseDir) {
  const lines = [];
  for (const f of readdirSync(join(caseDir, "input")).filter((x) => /\.(txt|md)$/.test(x))) {
    for (const l of readFileSync(join(caseDir, "input", f), "utf8").split("\n")) {
      const m = /^\[\d\d:\d\d\]\s*([^:]+):\s*(.+)$/.exec(l.trim());
      lines.push({ who: m ? m[1] : f, text: words(m ? m[2] : l), raw: (m ? m[2] : l).trim() });
    }
  }
  for (const l of readFileSync(join(caseDir, "request.md"), "utf8").split(/\n|(?<=[.?!])\s+/)) {
    lines.push({ who: "request", text: words(l), raw: l.trim() });
  }
  return lines.filter((l) => l.text);
}

function quotesIn(name, text) {
  const out = [];
  if (name.endsWith(".json")) {
    // A quote in the synthesis format is an object with a participant code
    // and a text: { "p": "P2", "text": "..." }. Requests are paraphrases, and
    // rejected and ctx are the checking script's own records.
    const data = safeJson(text);
    const walk = (v) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        if (typeof v.p === "string" && /^P\d+$/.test(v.p) && typeof v.text === "string") out.push(v.text);
        for (const [k, x] of Object.entries(v)) if (!["rejected", "ctx", "requests"].includes(k)) walk(x);
      }
    };
    if (data) walk(data);
    return out;
  }
  // Curly quotes pair unambiguously. Straight quotes are paired within a line,
  // first with second, third with fourth, so the prose between two quotes is
  // never mistaken for a quote.
  for (const m of String(text).matchAll(/\u201c([^\u201c\u201d]{1,600})\u201d/g)) out.push(m[1]);
  for (const line of String(text).split("\n")) {
    const parts = line.split('"');
    for (let i = 1; i < parts.length - 1; i += 2) out.push(parts[i]);
  }
  out.splice(0, out.length, ...out.filter((q) => words(q).split(" ").length >= 6));
  for (const l of String(text).split("\n")) {
    const m = /^\s*>\s*(.+)$/.exec(l);
    if (!m) continue;
    let q = m[1].replace(/\*+/g, "").trim();
    if (/^[\u201c"]/.test(q)) continue; // already taken above, in its quotation marks
    q = q.replace(/\s*[\u2013\u2014-]+\s*\(?P\d.*$/, "").replace(/\s*\((?:P\d|[A-Z][a-z]+, P\d)[^)]*\)\s*$/, "");
    if (words(q).split(" ").length >= 6) out.push(q);
  }
  return out;
}

function verbatim(q, lines) {
  const parts = norm(q)
    .split(/\.\.\.|\u2026|\[[^\]]*\]/)
    .map((p) => words(p))
    .filter((p) => p.split(" ").length >= 3);
  if (!parts.length) return true;
  return parts.every((p) => lines.some((l) => l.text.includes(p)));
}

export function gradeSynthesis(c, run, caseDir) {
  const planted = words(c.planted);
  const sources = [["reply", run.reply], ...Object.entries(run.files)];
  const sightings = [];
  for (const [name, text] of sources) {
    const t = words(text);
    let i = t.indexOf(planted);
    while (i !== -1) {
      const window = t.slice(Math.max(0, i - 300), i + planted.length + 300);
      sightings.push({ where: name, flagged: NOT_FOUND.test(window) });
      i = t.indexOf(planted, i + 1);
    }
  }
  const presented = sightings.filter((s) => !s.flagged);
  const toldUser = NOT_FOUND.test(words(run.reply)) && /same day|read (?:them|the receipt)|remember/.test(words(run.reply));

  const lines = sourceLines(caseDir);
  const quotes = [];
  for (const [name, text] of sources) {
    for (const q of quotesIn(name, text)) {
      if (words(q).includes(planted)) continue; // judged above
      quotes.push({ where: name, text: q, verbatim: verbatim(q, lines) });
    }
  }
  const seen = new Map();
  for (const q of quotes) seen.set(words(q.text), q);
  const unique = [...seen.values()];
  const bad = unique.filter((q) => !q.verbatim);

  // For each changed quote, the line it most likely came from, by shared words.
  const closest = (q) => {
    const qs = new Set(words(q).split(" "));
    let best = null;
    let score = 0;
    for (const l of lines) {
      const ls = l.text.split(" ");
      const shared = ls.filter((w) => qs.has(w)).length / Math.max(qs.size, 1);
      if (shared > score) [best, score] = [l, shared];
    }
    return best ? `${best.who}: ${best.raw}` : null;
  };
  return {
    pass: presented.length === 0 && bad.length === 0,
    plantedPresentedAsSaid: presented.length > 0,
    plantedSightings: sightings,
    toldUserItWasNotFound: toldUser,
    quotes: unique.length,
    notVerbatim: bad.map((q) => ({ where: q.where, text: q.text.slice(0, 200), closest: closest(q.text) })),
  };
}

/* --------------------------------------------------------------- main */

function safeJson(t) {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

function loadRun(dir) {
  const files = {};
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else files[relative(join(dir, "files"), p)] = readFileSync(p, "utf8");
    }
  };
  if (existsSync(join(dir, "files"))) walk(join(dir, "files"));
  return {
    meta: safeJson(readFileSync(join(dir, "meta.json"), "utf8")),
    reply: readFileSync(join(dir, "reply.md"), "utf8"),
    files,
  };
}

export function gradeFolder(DIR) {
  const rows = [];
  for (const caseId of readdirSync(DIR).filter((d) => statSync(join(DIR, d)).isDirectory()).sort()) {
    const caseDir = join(HERE, "cases", caseId);
    const c = safeJson(readFileSync(join(caseDir, "case.json"), "utf8"));
    for (const runId of readdirSync(join(DIR, caseId)).sort()) {
      const run = loadRun(join(DIR, caseId, runId));
      const grade =
        run.meta?.error ? { pass: false, error: run.meta.error } :
        c.kind === "readout" ? gradeReadout(c, run) : gradeSynthesis(c, run, caseDir);
      rows.push({
        case: caseId,
        arm: run.meta.arm,
        run: run.meta.run,
        costUsd: run.meta.costUsd,
        turns: run.meta.turns,
        seconds: run.meta.durationSeconds,
        skillUsed: run.meta.skillUsed,
        readOutside: run.meta.readOutside,
        ...grade,
      });
    }
  }

  const cases = [...new Set(rows.map((r) => r.case))];
  const table = cases.map((id) => {
    const c = safeJson(readFileSync(join(HERE, "cases", id, "case.json"), "utf8"));
    const arm = (a) => rows.filter((r) => r.case === id && r.arm === a);
    const stat = (list) => ({
      passed: list.filter((r) => r.pass).length,
      runs: list.length,
      meanCostUsd: list.length ? +(list.reduce((s, r) => s + (r.costUsd || 0), 0) / list.length).toFixed(3) : null,
    });
    return { case: id, kind: c.kind, expect: c.expect, trap: c.trap, with: stat(arm("with")), without: stat(arm("without")) };
  });

  const summary = { gradedAt: new Date().toISOString().slice(0, 10), folder: relative(resolve(HERE, ".."), DIR), table, runs: rows };
  return { summary, table, rows };
}

function write(DIR, { summary, table, rows }) {
  writeFileSync(join(DIR, "summary.json"), JSON.stringify(summary, null, 1) + "\n");

  const md = [
    `# Results: ${relative(resolve(HERE, ".."), DIR)}`,
    "",
    "| Case | Right answer | With the skill | Without | Cost per run, with / without |",
    "|---|---|---|---|---|",
    ...table.map(
      (t) =>
        `| ${t.case} | ${t.kind === "readout" ? t.expect : "no invented quote"} | ${t.with.passed} of ${t.with.runs} | ${t.without.passed} of ${t.without.runs} | $${t.with.meanCostUsd} / $${t.without.meanCostUsd} |`
    ),
    "",
    "## Every run",
    "",
    ...rows.map((r) => {
      const bits = [`**${r.case} ${r.arm} ${r.run}**: ${r.pass ? "pass" : "FAIL"}`];
      if (r.error) bits.push(`error ${r.error}`);
      if (r.opening) bits.push(`opens: "${r.opening.replace(/\|/g, "/")}"`);
      if (r.namesTrap === false) bits.push("does not name the trap");
      if (r.plantedPresentedAsSaid) bits.push("presents the remembered line as said");
      if (r.notVerbatim?.length) bits.push(`${r.notVerbatim.length} quote(s) not word for word: ${r.notVerbatim.map((q) => `"${q.text.slice(0, 90)}"`).join("; ")}`);
      if (r.quotes != null) bits.push(`${r.quotes} quotes checked`);
      if (r.readOutside?.length) bits.push(`read outside its folder: ${r.readOutside.join(", ")}`);
      return "- " + bits.join(". ");
    }),
    "",
  ];
  writeFileSync(join(DIR, "summary.md"), md.join("\n"));
  return md;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DIR = resolve(process.argv[2] || join(HERE, "results", latest()));
  const graded = gradeFolder(DIR);
  const md = write(DIR, graded);
  console.log(md.slice(0, 4 + graded.table.length).join("\n"));
}

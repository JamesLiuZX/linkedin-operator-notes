#!/usr/bin/env node
// scripts/plays-check.mjs
//
// The playbook's gate, run by scripts/hub-check.mjs:
//   1. every play's meta.json has what its page needs, and names a tool, a
//      glyph, a colour and workflows that exist;
//   2. every page.md has the sections a play page is built from, and a source;
//   3. every benchmark carries a link;
//   4. every tool runs every one of its worked cases without a page (run());
//   5. every tool's own tests pass (hub/src/js/plays/<tool>.test.mjs);
//   6. every play has its pictures, drawn by scripts/plays-media.mjs: the
//      link-preview card its page names as og:image and the carousel its
//      launch post attaches, and the playbook has its index cards and deck.
//
//   node scripts/plays-check.mjs          prints PASS or FAIL lines, exits 1 on a failure

import { readFile, readdir } from "node:fs/promises";
import { existsSync, openSync, readSync, closeSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPlays, loadWorkflows } from "../hub/lib/content.mjs";
import { GLYPH, PARTS } from "../hub/lib/pages-plays.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOOLS = join(ROOT, "hub", "src", "js", "plays");
const REQUIRED = ["order", "part", "domain", "title", "promise", "minutes", "needs", "tool", "toolName", "color"];
const SECTIONS = ["The idea", "Run it this week", "The mistakes", "Do it with AI", "Sources"];

let failed = 0;
let passed = 0;
const ok = (name) => {
  passed++;
  console.log(`  PASS  ${name}`);
};
const fail = (name, lines = []) => {
  failed++;
  console.log(`  FAIL  ${name}`);
  for (const l of [].concat(lines)) console.log(`        ${l}`);
};

const plays = await loadPlays(ROOT);
const workflows = (await loadWorkflows(ROOT)).map((w) => w.slug);
const orders = new Set();

for (const p of plays) {
  const problems = [];
  for (const k of REQUIRED) if (p[k] == null || p[k] === "") problems.push(`meta.json has no ${k}`);
  if (orders.has(p.order)) problems.push(`order ${p.order} is used twice`);
  orders.add(p.order);
  if (!PARTS.some((x) => x.id === p.part)) problems.push(`part "${p.part}" is not one of ${PARTS.map((x) => x.id).join(", ")}`);
  if (!GLYPH[p.glyph || p.slug]) problems.push(`no glyph named "${p.glyph || p.slug}" in hub/lib/pages-plays.mjs`);
  if (p.color && !workflows.includes(p.color)) problems.push(`colour "${p.color}" is not a workflow`);
  for (const h of p.hands || []) if (!workflows.includes(h)) problems.push(`hands to "${h}", which is not a workflow`);
  if (!existsSync(join(TOOLS, `${p.tool}.js`))) problems.push(`no tool at hub/src/js/plays/${p.tool}.js`);
  const titles = p.sections.map((s) => s.title);
  for (const t of SECTIONS) if (!titles.includes(t)) problems.push(`page.md has no "## ${t}"`);
  const sources = p.sections.find((s) => s.title === "Sources")?.body || "";
  if (!/https?:\/\//.test(sources)) problems.push("Sources has no link");
  for (const b of p.benchmarks || []) if (!/^https?:\/\//.test(b.url || "")) problems.push(`benchmark "${b.n}" has no link`);
  if (!Object.keys(p.data || {}).length) problems.push("no worked case in meta.json cases");
  if (problems.length) fail(`${p.slug}: page and content`, problems);
  else ok(`${p.slug}: page and content`);

  // Every worked case runs, with no page around it.
  try {
    const mod = await import(pathToFileURL(join(TOOLS, `${p.tool}.js`)).href);
    if (typeof mod.run !== "function" || typeof mod.mount !== "function" || typeof mod.compute !== "function") {
      fail(`${p.slug}: tool exports compute, run and mount`);
    } else {
      const errs = [];
      for (const [id, d] of Object.entries(p.data)) {
        try {
          const r = mod.run(d);
          if (r == null) errs.push(`${id}: run() returned nothing`);
        } catch (e) {
          errs.push(`${id}: ${e.message}`);
        }
      }
      if (p.template) {
        try {
          mod.run({ text: p.template.text, controls: null });
        } catch (e) {
          errs.push(`the template does not run: ${e.message}`);
        }
      }
      if (errs.length) fail(`${p.slug}: every worked case runs`, errs);
      else ok(`${p.slug}: every worked case runs (${Object.keys(p.data).length})`);
    }
  } catch (e) {
    fail(`${p.slug}: tool loads`, [e.message]);
  }
}

// Every play's pictures. A missing share card is a blank or broken preview on
// every LinkedIn post that links the play; a missing carousel is a post with
// nothing to attach. Each file is checked for what it is, not only that it is there.
const STATIC = join(ROOT, "hub", "static", "hub");
const DRAW = "run npm run hub:build, then node scripts/plays-media.mjs";
const head = (file, n) => {
  const fd = openSync(file, "r");
  try {
    const b = Buffer.alloc(n);
    return b.subarray(0, readSync(fd, b, 0, n, 0));
  } finally {
    closeSync(fd);
  }
};
/** What is wrong with a picture at hub/static/hub/<rel>, or "" when it is a PNG of that size or a PDF. */
function picture(rel, size) {
  const file = join(STATIC, rel);
  const shown = `hub/static/hub/${rel}`;
  if (!existsSync(file)) return `${shown} is missing: ${DRAW}`;
  const b = head(file, 24);
  if (!size) return b.subarray(0, 5).toString("latin1") === "%PDF-" ? "" : `${shown} is not a PDF: ${DRAW}`;
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return `${shown} is not a PNG: ${DRAW}`;
  const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
  return w === size[0] && h === size[1] ? "" : `${shown} is ${w} by ${h}, not ${size[0]} by ${size[1]}: ${DRAW}`;
}
const CARD = [1200, 630];
const SLIDE = [1080, 1350];
for (const [name, files] of [
  ["every play has its share card", plays.map((p) => [`og/play-${p.slug}.png`, CARD])],
  ["every play has its carousel", plays.flatMap((p) => [[`plays/${p.slug}/carousel.pdf`], [`plays/${p.slug}/slide-01.png`, SLIDE]])],
  ["the playbook has its index cards and launch deck", [["og/playbook.png", CARD], ["og/toolkit.png", CARD], ["plays/carousel.pdf"], ["plays/slide-01.png", SLIDE]]],
]) {
  const problems = files.map(([rel, size]) => picture(rel, size)).filter(Boolean);
  if (problems.length) fail(name, problems);
  else ok(`${name} (${files.length} files)`);
}

// Each tool's own tests.
for (const f of (await readdir(TOOLS)).filter((x) => x.endsWith(".test.mjs")).sort()) {
  const mod = await import(pathToFileURL(join(TOOLS, f)).href);
  const tests = mod.default || [];
  const errs = [];
  for (const t of tests) {
    try {
      await t.run();
    } catch (e) {
      errs.push(`${t.name}: ${e.message}`);
    }
  }
  if (errs.length) fail(`${f.replace(".test.mjs", "")}: its tests`, errs);
  else ok(`${f.replace(".test.mjs", "")}: its tests (${tests.length})`);
}

console.log(`\nplays-check: ${failed ? `${failed} failed, ` : ""}${passed} passed.`);
if (failed) process.exit(1);

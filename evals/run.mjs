#!/usr/bin/env node
// evals/run.mjs
//
// Does a handbook skill beat a plain prompt? Each case runs twice over, as two
// arms that differ in one thing only:
//
//   with      Claude Code with the handbook plugin loaded (--plugin-dir)
//   without   the same Claude Code with no plugin
//
// Same request, same input files, same tools (Read, Write, Edit, Bash, Glob,
// Grep, Skill), same model and settings, no MCP servers, no web. Every run gets
// a fresh empty folder and a fresh home folder, so nothing carries over.
//
// The cases are new: none of their inputs are among the skills' worked
// examples, so the "with" arm cannot copy an answer from the plugin.
//
//   node evals/run.mjs                       every case, 3 runs per arm
//   node evals/run.mjs --case sorrel-split --runs 3 -j 2
//   node evals/run.mjs --home ~              use your own login (see README)
//   node evals/run.mjs --model <name> --out evals/results/<date>-<label>
//
// Output: evals/results/<date>/<case>/<arm>-<n>/ with the final reply, the
// files the agent wrote, and a list of its steps. Then run evals/grade.mjs.

import { spawn, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i === -1 ? def : args[i + 1];
};

const RUNS = Number(opt("--runs", 3));
const JOBS = Number(opt("-j", 3));
const ONLY = opt("--case", null);
const ARMS = String(opt("--arms", "with,without")).split(",");
const DATE = opt("--date", new Date().toISOString().slice(0, 10));
const OUT = resolve(opt("--out", join(HERE, "results", DATE)));
const HOME = opt("--home", null);
const WORK = mkdtempSync(join(process.env.EVAL_TMP || tmpdir(), "handbook-eval-"));
const CLAUDE_VERSION = (() => {
  try {
    return execFileSync("claude", ["--version"], { encoding: "utf8" }).trim().split(" ")[0];
  } catch {
    return "unknown";
  }
})();
const TOOLS = ["Read", "Write", "Edit", "Bash", "Glob", "Grep", "Skill"];
const TIMEOUT_MS = Number(opt("--timeout", 20 * 60)) * 1000;
const MAX_TURNS = String(opt("--max-turns", 60));
// Both arms use this model when given; otherwise Claude Code's default.
const MODEL = opt("--model", null);

// The plugin under test is a copy of skills/, so a run cannot wander from the
// plugin folder into this repository (and into these cases and their graders).
const PLUGIN = join(WORK, "plugin");
cpSync(join(ROOT, "skills"), PLUGIN, { recursive: true, filter: (p) => !p.includes("__pycache__") });

const cases = readdirSync(join(HERE, "cases"))
  .filter((c) => !ONLY || c === ONLY)
  .map((id) => ({ id, dir: join(HERE, "cases", id) }));
if (!cases.length) {
  console.error(`No case matches ${ONLY}`);
  process.exit(1);
}

// Variables a hosted Claude Code session sets that would give a child run
// extra folders, synced skills or plugins. Removed so both arms start bare.
const DROP_ENV = [
  "CLAUDE_ADDITIONAL_DIRECTORIES",
  "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD",
  "CLAUDE_CODE_SYNC_PLUGINS",
  "CLAUDE_CODE_SYNC_SKILLS",
  "CLAUDE_CODE_REQUIRED_PLUGINS_HOLD",
  "CLAUDE_CODE_CHILD_NOTES_DIR",
  "CLAUDE_CODE_MCP_PREWAIT_SERVERS",
];

const jobs = [];
for (const c of cases) for (const arm of ARMS) for (let n = 1; n <= RUNS; n++) jobs.push({ c, arm, n });

console.log(`${jobs.length} runs: ${cases.map((c) => c.id).join(", ")} × ${ARMS.join("/")} × ${RUNS}, ${JOBS} at a time`);
console.log(`work folder: ${WORK}\nresults: ${relative(ROOT, OUT)}\n`);

let next = 0;
async function worker() {
  while (next < jobs.length) {
    const job = jobs[next++];
    const started = Date.now();
    const meta = await runOne(job);
    console.log(
      `${job.c.id.padEnd(18)} ${job.arm.padEnd(8)} #${job.n}  ${meta.error ? "ERROR " + meta.error : "done"}  ` +
        `${meta.turns ?? "?"} turns  $${(meta.costUsd ?? 0).toFixed(2)}  ${Math.round((Date.now() - started) / 1000)}s`
    );
  }
}
await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, worker));
console.log(`\nNext: node evals/grade.mjs ${relative(ROOT, OUT)}`);

async function runOne({ c, arm, n }) {
  const ws = mkdtempSync(join(WORK, "run-"));
  const home = HOME ? resolve(HOME.replace(/^~/, process.env.HOME)) : mkdtempSync(join(WORK, "home-"));
  const inputDir = join(c.dir, "input");
  if (existsSync(inputDir)) cpSync(inputDir, ws, { recursive: true });
  const inputs = new Set(listFiles(ws));
  const prompt = readFileSync(join(c.dir, "request.md"), "utf8").trim();

  const argv = [
    "-p", prompt,
    "--output-format", "stream-json", "--verbose",
    "--max-turns", MAX_TURNS,
    "--tools", ...TOOLS,
    "--allowedTools", ...TOOLS,
    "--strict-mcp-config",
  ];
  if (MODEL) argv.push("--model", MODEL);
  if (arm === "with") argv.push("--plugin-dir", PLUGIN);

  const env = { ...process.env, HOME: home };
  for (const k of DROP_ENV) delete env[k];

  const lines = [];
  const outcome = await new Promise((done) => {
    const child = spawn("claude", argv, { cwd: ws, env, stdio: ["ignore", "pipe", "pipe"] });
    let buf = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) lines.push(line);
      }
    });
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (buf.trim()) lines.push(buf.trim());
      done({ code, signal, err: err.slice(-2000) });
    });
  });

  const events = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const result = events.findLast((e) => e.type === "result") || {};
  const steps = toolSteps(events, ws);

  const dest = join(OUT, c.id, `${arm}-${n}`);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(join(dest, "files"), { recursive: true });
  // The full stream stays in the work folder; it is large and names the model.
  writeFileSync(join(WORK, `${c.id}-${arm}-${n}.jsonl`), lines.join("\n") + "\n");

  const written = [];
  for (const f of listFiles(ws)) {
    if (inputs.has(f) || f.includes("__pycache__")) continue;
    const size = statSync(join(ws, f)).size;
    if (f.endsWith(".html") || size > 300_000) {
      written.push({ file: f, bytes: size, kept: false });
      continue;
    }
    mkdirSync(dirname(join(dest, "files", f)), { recursive: true });
    cpSync(join(ws, f), join(dest, "files", f));
    written.push({ file: f, bytes: size, kept: true });
  }

  writeFileSync(join(dest, "reply.md"), String(result.result || "") + "\n");
  writeFileSync(join(dest, "steps.json"), JSON.stringify(steps, null, 1) + "\n");
  const meta = {
    case: c.id,
    arm,
    run: n,
    date: DATE,
    claudeCode: CLAUDE_VERSION,
    turns: result.num_turns ?? null,
    costUsd: result.total_cost_usd ?? null,
    durationSeconds: result.duration_ms ? Math.round(result.duration_ms / 1000) : null,
    error: result.is_error ? result.subtype || "error" : outcome.code !== 0 ? `exit ${outcome.code ?? outcome.signal}` : null,
    skillUsed: steps.filter((s) => s.tool === "Skill").map((s) => s.detail),
    readOutside: steps.filter((s) => s.outside).map((s) => s.detail),
    written,
  };
  writeFileSync(join(dest, "meta.json"), JSON.stringify(meta, null, 1) + "\n");
  return meta;
}

/** Each tool call as one line, with paths made relative so nothing machine-specific is stored. */
function toolSteps(events, ws) {
  const steps = [];
  const clean = (s) =>
    String(s ?? "")
      .split(ws).join(".")
      .split(PLUGIN).join("<plugin>")
      .split(WORK).join("<work>")
      .replace(/\s+/g, " ")
      .slice(0, 240);
  for (const e of events) {
    if (e.type !== "assistant") continue;
    for (const part of e.message?.content || []) {
      if (part.type !== "tool_use") continue;
      const i = part.input || {};
      const raw = i.file_path || i.path || i.command || i.pattern || i.skill || i.name || JSON.stringify(i);
      const detail = clean(raw);
      const touched = [i.file_path, i.path].filter(Boolean).map(String);
      const outside = touched.some((p) => p.startsWith("/") && !p.startsWith(ws) && !p.startsWith(PLUGIN));
      steps.push({ tool: part.name, detail, ...(outside ? { outside: true } : {}) });
    }
  }
  return steps;
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, base));
    else out.push(relative(base, p));
  }
  return out;
}

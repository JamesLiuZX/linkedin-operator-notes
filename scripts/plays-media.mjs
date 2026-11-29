#!/usr/bin/env node
// scripts/plays-media.mjs
//
// Renders the playbook's pictures with the site's own fonts and styles.
//
// Link-preview cards, 1200 by 630, so a play shared on LinkedIn or in Slack
// shows its title, its colour and its drawing instead of a blank card:
//
//   hub/static/hub/og/play-<slug>.png          one per play
//   hub/static/hub/og/playbook.png             the playbook index
//   hub/static/hub/og/toolkit.png              the toolkit page
//
// LinkedIn document posts, 1080 by 1350 a page, printed as vector PDFs so the
// text stays sharp and the files small:
//
//   hub/static/hub/plays/<slug>/carousel.pdf   cover, the idea, the worked case,
//                                              benchmarks, the steps, the mistakes,
//                                              and where to get the tool
//   hub/static/hub/plays/<slug>/slide-01.png   the cover again, as an image
//   hub/static/hub/plays/carousel.pdf          the launch deck: a cover, one slide
//                                              per play, and a close
//   hub/static/hub/plays/slide-01.png          its cover, as an image
//
//   node scripts/plays-media.mjs                        everything, for every play
//   node scripts/plays-media.mjs test-plan aha-moment   some plays
//   node scripts/plays-media.mjs --only og,carousel     some kinds: og, carousel, index
//   node scripts/plays-media.mjs --only index           the playbook and toolkit cards only
//   node scripts/plays-media.mjs --dry                  lay everything out and check it fits; write nothing
//
// Build the site first (npm run hub:build): the stylesheet and the fonts are
// served from site/dist, or from HUB_DIST when it is set, as for
// scripts/hub-build.mjs. Everything else (meta.json, page.md, the tools) is read
// when the script runs, so a play edited since the build is drawn as it is now.
// The index cards and the launch deck are drawn only when no play is named.
// The index cards print no count, so a new play never leaves them out of date.
//
// A link-preview card's title is shrunk in steps until every word sits inside
// the card, clear of its footer; a card that cannot fit is not written.
//
// The worked case runs the play's tool in Node on its first case, the way
// scripts/plays-check.mjs does, and shows what the tool itself shows: its
// verdict and the first three numbers of its stat row (render()), or else the
// first lines of summary(). No number on a slide is typed in this file. A tool
// that fails loses that one slide, with a warning, and the rest is drawn.
//
// Text never runs off a slide: each slide is measured in the page, and its type
// is shrunk in steps, or an optional sentence cut, until it fits. Only then is
// anything printed.
//
// Needs Playwright with Chromium, as scripts/hub-media.mjs does.

import { readFile, mkdir, stat } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { join, dirname, extname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { SITE, CASES } from "../hub/site.config.mjs";
import { loadPlays, loadWorkflows } from "../hub/lib/content.mjs";
import { glyph, PARTS } from "../hub/lib/pages-plays.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = process.env.HUB_DIST ? resolve(process.env.HUB_DIST) : join(ROOT, "site", "dist");
const OUT = join(ROOT, "hub", "static", "hub", "og");
const DECKS = join(ROOT, "hub", "static", "hub", "plays");
const TOOLS = join(ROOT, "hub", "src", "js", "plays");
const PORT = Number(process.env.PLAYS_MEDIA_PORT || 4191);
// The public address, made the way scripts/hub-build.mjs makes it, shown without its scheme.
const HOST = (process.env.SITE_URL || SITE.defaultOrigin).replace(/\/+$/, "").replace(/^https?:\/\//, "");

const argv = process.argv.slice(2);
const onlyAt = argv.indexOf("--only");
const KINDS = new Set((onlyAt === -1 ? "og,carousel" : argv[onlyAt + 1] || "").split(",").filter(Boolean));
const DRY = argv.includes("--dry");
const wanted = argv.filter((a, i) => !a.startsWith("--") && !(onlyAt !== -1 && i === onlyAt + 1));

function loadPlaywright() {
  for (const base of [join(ROOT, "site", "package.json"), join(ROOT, "package.json"), "/opt/node-tools/node_modules/x.js"]) {
    try {
      return createRequire(base)("playwright");
    } catch {
      /* next */
    }
  }
  try {
    return createRequire(import.meta.url)("playwright");
  } catch {
    throw new Error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
  }
}

const MIME = { ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

function serve() {
  return new Promise((resolve, reject) => {
    const srv = createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/[^/]+-notes\//, "/");
      let f = join(DIST, p);
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      try {
        const body = await readFile(f);
        // The pages are set from a string (origin "null"), and a browser loads a
        // web font from another origin only when the response allows it.
        res.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream", "access-control-allow-origin": "*" });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    srv.on("error", (e) => reject(e.code === "EADDRINUSE" ? new Error(`port ${PORT} is in use. Set PLAYS_MEDIA_PORT to a free one.`) : e));
    srv.listen(PORT, () => resolve(srv));
  });
}

const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const hl = (s) => esc(s).replace(/\*([^*]+)\*/g, '<span class="hl">$1</span>');
const nn = (n) => String(n).padStart(2, "0");
const rel = (f) => relative(ROOT, f).split("\\").join("/");
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const warn = (msg) => console.warn(`plays-media: warning: ${msg}`);

/* ------------------------------------------------------ link-preview cards */

function card(css, { kicker, title, sub, art, wf, foot }) {
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${css}">
<style>
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#fff}
  .og{position:relative;display:grid;grid-template-columns:1.25fr 1fr;gap:56px;align-items:center;width:1200px;height:630px;padding:64px 72px 92px;box-sizing:border-box}
  .og-k{display:inline-flex;align-items:center;gap:12px;font:600 26px/1 var(--font-sans);color:var(--ink-2)}
  .og-k b{padding:8px 16px;border-radius:999px;background:var(--c);color:var(--c-ink)}
  .og h1{margin:28px 0 0;font-size:78px;line-height:.95;letter-spacing:-.045em;max-width:11.5ch}
  .og p{margin:26px 0 0;font:500 27px/1.35 var(--font-sans);color:var(--ink-2);max-width:23ch}
  .og-art{display:grid;place-items:center;height:430px;border-radius:44px;background:radial-gradient(120% 90% at 80% 10%, color-mix(in srgb, var(--c) 30%, var(--c-soft)), var(--c-soft) 60%)}
  .og-art svg{width:78%;height:auto}
  .og-foot{position:absolute;left:72px;right:72px;bottom:38px;display:flex;justify-content:space-between;align-items:center;font:600 22px/1 var(--font-sans);color:var(--ink)}
  .og-foot span:last-child{color:var(--muted);font-weight:500}
  .og-foot i{display:inline-block;width:26px;height:26px;margin-right:12px;vertical-align:-6px;border-radius:8px;background:#0c0c0b;box-shadow:inset 0 -9px 0 -5px #d8ff3f}
</style></head>
<body><div class="og" data-wf="${esc(wf || "")}">
  <div><span class="og-k">${kicker}</span><h1>${hl(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div>
  <div class="og-art">${art}</div>
  <div class="og-foot"><span><i></i>${esc(SITE.name)}</span><span>${esc(foot)}</span></div>
</div></body></html>`;
}

/**
 * Runs in the page. Shrinks a card's title (then its line under the title) in
 * steps until every word sits inside the card and clear of its footer.
 * Returns the sizes it settled on, or ok: false.
 */
function fitCard() {
  const og = document.querySelector(".og");
  const copy = og.firstElementChild;
  const h1 = copy.querySelector("h1");
  const sub = copy.querySelector("p");
  const foot = og.querySelector(".og-foot").getBoundingClientRect();
  const box = og.getBoundingClientRect();
  const right = copy.getBoundingClientRect().right;
  const range = document.createRange();
  const inside = () => {
    for (const el of copy.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.top < box.top + 24 || r.bottom > foot.top - 14) return false;
    }
    const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.data.trim()) continue;
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) if (r.right > right + 1 || r.top < box.top + 24 || r.bottom > foot.top - 14) return false;
    }
    return true;
  };
  const h0 = parseFloat(getComputedStyle(h1).fontSize);
  const p0 = sub ? parseFloat(getComputedStyle(sub).fontSize) : 0;
  for (let k = 1; k >= 0.64 - 1e-6; k -= 0.04) {
    h1.style.fontSize = `${Math.round(h0 * k)}px`;
    if (sub) sub.style.fontSize = `${Math.round(p0 * Math.max(k, 0.82))}px`;
    if (inside()) return { ok: true, k: Math.round(k * 100) / 100, title: Math.round(h0 * k) };
  }
  return { ok: false };
}

async function ogCards(browser, css, plays, all, workflows, { index }) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  if (!DRY) await mkdir(OUT, { recursive: true });
  let failed = 0;

  const shoot = async (name, html) => {
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const fit = await page.evaluate(fitCard);
    if (!fit.ok) {
      console.error(`plays-media: ${name}: the title does not fit on the card even at 64% type, so it was not written`);
      failed++;
      return;
    }
    const note = fit.k < 1 ? ` (title set at ${fit.title}px to fit)` : "";
    if (DRY) return console.log(`plays-media: ${name} fits${note}`);
    await page.screenshot({ path: join(OUT, name), type: "png" });
    console.log(`plays-media: wrote hub/static/hub/og/${name}${note}`);
  };

  for (const p of plays) {
    await shoot(
      `play-${p.slug}.png`,
      card(css, {
        kicker: `<b>Play ${nn(p.order)}</b>${esc(p.domain)}`,
        title: p.headline || p.title,
        sub: `A free ${String(p.toolName || "tool").toLowerCase()}. Start from a worked case or paste your own data.`,
        art: glyph(p),
        wf: p.color,
        foot: "Runs in your browser",
      })
    );
  }

  if (index) {
    // No count of plays on these two: a new play every Thursday would leave a number out of date.
    const tiles = all
      .slice(0, 4)
      .map((p) => `<span data-wf="${esc(p.color)}" style="display:grid;place-items:center;border-radius:22px;background:var(--c-soft)">${glyph(p)}</span>`)
      .join("");
    const grid = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;width:88%;height:86%">${tiles}</div>`;
    await shoot(
      "playbook.png",
      card(css, {
        kicker: "<b>Free</b>Every play comes with a tool",
        title: "The PM playbook. *Each play does the maths.*",
        sub: "Strategy, metrics, retention, pricing, testing and AI risk, each with a free tool.",
        art: grid,
        wf: "decision-prd",
        foot: "Runs in your browser",
      })
    );
    const flows = workflows.filter((w) => w.status !== "planned");
    await shoot(
      "toolkit.png",
      card(css, {
        kicker: "<b>Free</b>The PM toolkit",
        title: "Run every play on *your own numbers.*",
        sub: `Templates, checklists and prompts for every play, and ${flows.length} AI skills. One download.`,
        art: grid,
        wf: "flagged-prototype",
        foot: "CSV, Markdown and SKILL.md files",
      })
    );
  }
  await page.close();
  return failed;
}

/* ---------------------------------------------------------- page.md text */

const section = (p, title) => p.sections.find((s) => s.title === title)?.body || "";

/** Inline Markdown from page.md as HTML: bold, italics and code. A link keeps its words. */
const inline = (md) =>
  esc(md)
    .replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^\w*])\*(?=\S)([^*]+?)\*(?!\w)/g, "$1<i>$2</i>");

const ABBR = /\b(?:e\.g|i\.e|vs|etc|cf|approx|para|paras|fig|dr|mr|mrs|ms)\.$/i;

/** Sentences: a full stop, question or exclamation mark, then a capital or a number. Bold stays whole. */
function sentences(text) {
  const out = [];
  for (const part of String(text || "").trim().split(/(?<=[.!?](?:\*\*|["”’')\]])*)\s+(?=(?:\*\*|["“‘(\[$])?[A-Z0-9])/)) {
    const prev = out.at(-1);
    if (prev != null && (ABBR.test(prev) || (prev.match(/\*\*/g) || []).length % 2)) out[out.length - 1] = `${prev} ${part}`;
    else if (part) out.push(part);
  }
  return out;
}

/** A section's paragraphs, each on one line. */
const blocks = (md) =>
  String(md || "")
    .split(/\n\s*\n/)
    .map((b) => b.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

/** The items of the first list in a section, numbered or bulleted, each on one line. */
function items(md) {
  const out = [];
  let gap = false;
  for (const line of String(md || "").split(/\r?\n/)) {
    const m = /^\s*(?:\d+[.)]|[-*+])\s+(.*)$/.exec(line);
    if (m) {
      out.push(m[1].trim());
      gap = false;
    } else if (!line.trim()) gap = true;
    else if (out.length && (!gap || /^\s{2,}/.test(line))) out[out.length - 1] += ` ${line.trim()}`;
    else if (out.length) break;
  }
  return out;
}

const onlyBold = (s) => /^\*\*[^*]+\*\*$/.test(s);
/** Text length without the Markdown marks. */
const plainLength = (s) => String(s || "").replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1").replace(/\*\*|\*|`/g, "").length;

/**
 * "The idea": its first paragraph. A first paragraph that is only a bold line
 * is a notice (the AI risk play's "not legal advice"): it is kept as a note,
 * and the paragraph after it is the idea.
 */
function ideaOf(p) {
  const b = blocks(section(p, "The idea"));
  const notice = b.length > 1 && onlyBold(b[0]) ? b.shift().slice(2, -2) : "";
  return b.length ? { sentences: sentences(b[0]).slice(0, 6), notice } : null;
}

/**
 * "Run it this week": the first five steps, each cut to its first sentence. A
 * step whose first sentence is only its bold lead keeps the next one when the
 * two are short, and that one is the first to go if space runs out.
 */
function stepsOf(p) {
  return items(section(p, "Run it this week"))
    .slice(0, 5)
    .map((it) => {
      const s = sentences(it);
      const extra = s.length > 1 && onlyBold(s[0]) && plainLength(s[0]) + plainLength(s[1]) <= 180 ? s[1] : "";
      return { first: s[0] || it, extra };
    });
}

/** "The mistakes": the first three, each its bold lead and its first sentence, with the second when the two are short. */
function mistakesOf(p) {
  const two = (s) => (s.length > 1 && plainLength(s[0]) + plainLength(s[1]) <= 200 ? s.slice(0, 2) : s.slice(0, 1));
  return items(section(p, "The mistakes"))
    .slice(0, 3)
    .map((it) => {
      const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(it);
      if (m) return { title: m[1], body: two(sentences(m[2].replace(/^[:.]\s*/, ""))) };
      const s = sentences(it);
      return { title: s[0] || it, body: two(s.slice(1)) };
    });
}

/** One or two benchmark cards, exactly as meta.json has them, preferring those whose source carries a year. */
function benchOf(p) {
  const all = (p.benchmarks || []).filter((b) => b && b.n && b.text);
  const dated = all.filter((b) => /\b(?:19|20)\d{2}\b/.test(b.source || ""));
  return (dated.length ? dated : all).slice(0, 2);
}

/* ------------------------------------------------------- the worked case */

/** Runs in the page: the stat row and the verdict a tool's render() drew. */
function readRendered(html) {
  const box = document.createElement("div");
  box.innerHTML = html;
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const row = box.querySelector(".pstats");
  const stats = row
    ? [...row.querySelectorAll(":scope > .pstat")]
        .map((s) => ({ k: text(s.querySelector(":scope > span")), v: text(s.querySelector(":scope > b")), sub: text(s.querySelector(":scope > small")) }))
        .filter((s) => s.v)
    : [];
  const v = box.querySelector(".pverdict");
  return { stats, verdict: v ? { label: text(v.querySelector(":scope > span")), text: text(v.querySelector(":scope > p")) } : null };
}

/** The play's tool on its first case: the case, the tool's headline and at most three of its numbers. */
async function workedCase(p, scratch) {
  const entry = Object.entries(p.data || {})[0];
  if (!entry) {
    warn(`${p.slug}: meta.json has no worked case, so the deck has no worked-case slide`);
    return null;
  }
  const [id, data] = entry;
  const known = CASES.find((c) => c.id === id);
  let mod;
  let result;
  try {
    mod = await import(pathToFileURL(join(TOOLS, `${p.tool}.js`)).href);
    result = mod.run(data);
    if (result == null) throw new Error("run() returned nothing");
  } catch (e) {
    warn(`${p.slug}: the tool failed on its ${id} case (${e.message}), so the deck has no worked-case slide`);
    return null;
  }
  let read = null;
  try {
    if (typeof mod.render === "function") {
      const r = await scratch.evaluate(readRendered, String(mod.render(result)));
      if (r.stats.length || r.verdict?.text) read = { label: r.verdict?.label || "The result", head: r.verdict?.text || "", stats: r.stats, lines: [] };
    }
    if (!read && typeof mod.summary === "function") {
      const lines = String(mod.summary(result))
        .split(/\r?\n/)
        .map((l) => l.replace(/^#+\s*|\*\*|`/g, "").replace(/^[-*]\s+/, "").trim())
        .filter(Boolean);
      if (lines.length) read = { label: "The result", head: lines[0], stats: [], lines: lines.slice(1, 4) };
    }
  } catch (e) {
    warn(`${p.slug}: could not read the tool's result (${e.message}), so the deck has no worked-case slide`);
    return null;
  }
  if (!read) {
    warn(`${p.slug}: the tool exports no render() or summary() with a result in it, so the deck has no worked-case slide`);
    return null;
  }
  // The headline is the verdict's first sentence; a short one keeps the next, the first to go if space is short.
  const s = sentences(read.head);
  return {
    label: data.label || known?.company || id,
    what: known?.what || "",
    tool: p.toolName || "",
    verdict: read.label,
    head: s.slice(0, s[0] && s[0].length < 70 ? 2 : 1),
    stats: read.stats.slice(0, 3),
    lines: read.lines,
  };
}

/* ---------------------------------------------------------------- slides */

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const counted = (n, one, many) => `${NUMBER[n] ?? n} ${n === 1 ? one : many}`;
const partWord = (id) => String(id || "").charAt(0).toUpperCase() + String(id || "").slice(1);
/** A web address that breaks only after a slash. */
const address = (u) => u.split("/").map((seg) => `<span class="nw">${esc(seg)}</span>`).join("/<wbr>");
const playId = (p) => `<span class="s-id"><b class="s-part">${esc(partWord(p.part))}</b>Play ${nn(p.order)} · ${esc(p.domain || "")}</span>`;
/** Sentences as spans; all but the first can be cut ([data-cut]) when a slide is short of space. */
const spans = (list, html = inline) => list.map((s, i) => `<span${i ? " data-cut" : ""}>${html(s)}</span>`).join(" ");

// Chromium rounds a PDF page's height up to a hundredth of an inch (1350 px
// prints as 1350.72), so a slide is made that tall: else a thin white strip
// shows under every tinted slide. Its picture is still cut at 1350.
const PAGE_H = ((Math.ceil((1350 / 96) * 100) / 100) * 96).toFixed(2);

// Every slide is a flex column: header, body, footer. Type inside the body is
// sized against --k, the scale the fitter turns down when a slide is full.
const DECK_CSS = `
@page{size:1080px ${PAGE_H}px;margin:0}
html,body{margin:0;padding:0;background:#fff}
body{width:1080px}
.slide{--k:1;position:relative;display:flex;flex-direction:column;width:1080px;height:${PAGE_H}px;padding:70px 84px 62px;box-sizing:border-box;overflow:hidden;background:var(--paper);color:var(--ink);font-family:var(--font-sans);break-after:page}
.slide:last-child{break-after:auto}
.slide.tint{background:var(--c-soft)}
.s-top,.s-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;white-space:nowrap}
.s-top{font:600 26px/1 var(--font-sans);color:var(--ink-2)}
.s-id{display:inline-flex;align-items:center;gap:16px}
.s-part{padding:11px 20px;border-radius:999px;background:var(--c);color:var(--c-ink);font-weight:700}
.s-n{font:500 24px/1 var(--font-mono);color:var(--muted);letter-spacing:.06em}
.s-foot{font:600 25px/1 var(--font-sans);color:var(--ink)}
.s-brand i{display:inline-block;width:30px;height:30px;margin-right:14px;vertical-align:-7px;border-radius:9px;background:#0c0c0b;box-shadow:inset 0 -10px 0 -6px #d8ff3f}
.s-note{display:inline-flex;align-items:center;gap:10px;color:var(--muted);font-weight:500}
.s-note svg{width:28px;height:28px}
.s-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;padding:58px 0 50px}
.s-k{flex:none;align-self:flex-start;padding:12px 22px;border-radius:999px;background:var(--c-soft);color:var(--c-deep);font:700 28px/1 var(--font-sans)}
.tint .s-k{background:var(--paper)}
.s-fine{flex:none;margin-top:calc(var(--k)*28px);font:500 calc(var(--k)*26px)/1.35 var(--font-sans);color:var(--muted)}
.nw{white-space:nowrap}

.c-h{margin:0;font:800 calc(var(--k)*116px)/.94 var(--font-display);letter-spacing:-.045em;text-wrap:balance}
.c-p{margin-top:calc(var(--k)*38px);max-width:880px;font:500 calc(var(--k)*38px)/1.3 var(--font-sans);color:var(--ink-2)}
.c-art{position:relative;flex:1 1 0;min-height:300px;margin-top:calc(var(--k)*50px);border-radius:48px;background:radial-gradient(120% 90% at 80% 10%,color-mix(in srgb,var(--c) 30%,var(--c-soft)),var(--c-soft) 60%)}
.c-art svg{position:absolute;left:15%;top:13%;width:70%;height:74%}

.i-t{margin:auto 0;padding-top:calc(var(--k)*36px);font:600 calc(var(--k)*68px)/1.13 var(--font-display);letter-spacing:-.032em;text-wrap:pretty}
.i-t b{font-weight:800}

.w-case{display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;margin-top:calc(var(--k)*40px);font:500 calc(var(--k)*34px)/1.25 var(--font-sans);color:var(--ink-2)}
.w-case b{color:var(--ink);font-weight:700}
.w-case em{padding:9px 15px;border:2px solid var(--line);border-radius:999px;font:600 calc(var(--k)*21px)/1 var(--font-mono);font-style:normal;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.w-tool{margin-top:calc(var(--k)*10px);font:500 calc(var(--k)*28px)/1.3 var(--font-sans);color:var(--muted)}
.w-read{margin-top:calc(var(--k)*48px)}
.w-l{display:block;font:700 calc(var(--k)*30px)/1.2 var(--font-sans);color:var(--c-deep)}
.w-h{margin-top:calc(var(--k)*14px);font:700 calc(var(--k)*54px)/1.1 var(--font-display);letter-spacing:-.03em}
.w-stats{display:grid;gap:calc(var(--k)*14px);margin-top:auto;padding-top:calc(var(--k)*40px)}
.w-s{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px;align-items:center;padding:calc(var(--k)*24px) calc(var(--k)*32px);border-radius:28px;background:var(--c-soft)}
.w-s b{font:800 calc(var(--k)*62px)/1.02 var(--font-display);letter-spacing:-.035em;overflow-wrap:anywhere}
.w-s.is-long b{font-size:calc(var(--k)*44px);line-height:1.06}
.w-s strong{display:block;font:700 calc(var(--k)*28px)/1.2 var(--font-sans)}
.w-s small{display:block;margin-top:6px;font:500 calc(var(--k)*23px)/1.3 var(--font-sans);color:var(--ink-2)}
.w-lines{display:grid;gap:calc(var(--k)*14px);margin-top:auto;padding:calc(var(--k)*36px) 0 0;list-style:none;font:500 calc(var(--k)*30px)/1.35 var(--font-sans);color:var(--ink-2)}
.w-lines li{padding:calc(var(--k)*18px) calc(var(--k)*26px);border-radius:22px;background:var(--c-soft)}

.b-list{display:grid;gap:calc(var(--k)*24px);margin:auto 0;padding-top:calc(var(--k)*36px)}
.b-card{margin:0;padding:calc(var(--k)*38px) calc(var(--k)*44px);border-radius:36px;background:var(--c-soft)}
.b-card b{display:block;font:800 calc(var(--k)*100px)/1 var(--font-display);letter-spacing:-.045em;color:var(--c-deep);overflow-wrap:anywhere}
.b-card p{margin-top:calc(var(--k)*20px);font:500 calc(var(--k)*34px)/1.32 var(--font-sans);color:var(--ink)}
.b-card figcaption{margin-top:calc(var(--k)*18px);font:600 calc(var(--k)*25px)/1.3 var(--font-sans);color:var(--muted)}

.l-list{display:grid;gap:calc(var(--k)*30px);margin:auto 0;padding:calc(var(--k)*36px) 0 0;list-style:none}
.l-list li{display:grid;grid-template-columns:calc(var(--k)*56px) minmax(0,1fr);gap:calc(var(--k)*26px);align-items:start}
.l-list li>i{display:grid;place-items:center;width:calc(var(--k)*56px);height:calc(var(--k)*56px);border-radius:50%;background:var(--c);color:var(--c-ink);font:700 calc(var(--k)*27px)/1 var(--font-sans);font-style:normal}
.l-list li>i svg{width:50%;height:50%}
.l-steps p{font:500 calc(var(--k)*37px)/1.32 var(--font-sans);color:var(--ink-2)}
.l-steps b{color:var(--ink);font-weight:700}
.l-mis li>i{background:var(--c-soft);color:var(--c-deep)}
.l-mis h3{font:700 calc(var(--k)*44px)/1.1 var(--font-display);letter-spacing:-.025em}
.l-mis p{margin-top:calc(var(--k)*12px);font:500 calc(var(--k)*33px)/1.33 var(--font-sans);color:var(--ink-2)}

.e-art{position:relative;flex:none;width:340px;height:204px;margin-top:auto;border-radius:36px;background:var(--paper)}
.e-art svg{position:absolute;left:14%;top:16%;width:72%;height:68%}
.e-h{margin-top:calc(var(--k)*48px);font:800 calc(var(--k)*82px)/.98 var(--font-display);letter-spacing:-.04em;text-wrap:balance}
.e-h .hl{white-space:nowrap}
.e-url{margin-top:calc(var(--k)*44px);padding:calc(var(--k)*26px) calc(var(--k)*32px);border-radius:26px;background:var(--paper);font:600 calc(var(--k)*36px)/1.3 var(--font-mono);letter-spacing:-.02em;color:var(--c-deep)}
.e-kit{margin-top:calc(var(--k)*34px);margin-bottom:auto;font:500 calc(var(--k)*30px)/1.4 var(--font-sans);color:var(--ink-2)}
.e-kit b{color:var(--ink);font-weight:700}

.lc-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:1fr;gap:14px;flex:1 1 0;min-height:240px;margin-top:calc(var(--k)*50px)}
.lc-tiles.is-strip{flex:none;height:236px;min-height:0;margin-top:auto}
.lc-tile{position:relative;border-radius:24px;background:var(--c-soft)}
.is-strip .lc-tile{background:var(--paper)}
.lc-tile svg{position:absolute;left:12%;top:16%;width:76%;height:68%}
`;

function frame(s, n, total) {
  return `<section class="slide${s.cls ? ` ${s.cls}` : ""}"${s.wf ? ` data-wf="${esc(s.wf)}"` : ""} data-max="${s.max || 1}" data-soft="${s.soft}" data-min="${s.min}">
  <header class="s-top">${s.id}<span class="s-n">${nn(n)} / ${nn(total)}</span></header>
  <div class="s-body">${s.body}</div>
  <footer class="s-foot"><span class="s-brand"><i></i>${esc(SITE.name)}</span><span class="s-note">${s.last ? "Runs in your browser" : `Swipe ${ARROW}`}</span></footer>
</section>`;
}

const deck = (css, title, slides) =>
  `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="stylesheet" href="${css}"><style>${DECK_CSS}</style></head><body>${slides
    .map((s, i) => frame(s, i + 1, slides.length))
    .join("")}</body></html>`;

// max: the scale the type may grow to when a slide has room to spare.
// soft: the scale it may shrink to before optional sentences are cut.
// min: the scale it may shrink to before optional items are dropped.
const coverSlide = (p) => ({
  wf: p.color,
  id: playId(p),
  soft: 0.8,
  min: 0.62,
  body: `<h1 class="c-h">${hl(p.headline || p.title)}</h1><p class="c-p">${esc(p.promise)}</p><div class="c-art">${glyph(p)}</div>`,
});

const ideaSlide = (p, idea) => ({
  cls: "tint",
  wf: p.color,
  id: playId(p),
  max: 1.12,
  soft: 0.86,
  min: 0.76,
  body: `<span class="s-k">The idea</span><p class="i-t" data-group>${spans(idea.sentences)}</p>${idea.notice ? `<p class="s-fine">${inline(idea.notice)}</p>` : ""}`,
});

const caseSlide = (p, w, notice) => ({
  wf: p.color,
  id: playId(p),
  max: 1.08,
  soft: 0.84,
  min: 0.72,
  body: `<span class="s-k">The worked case</span>
    <p class="w-case"><span><b>${esc(w.label)}</b>${w.what ? `, ${esc(w.what)}` : ""}</span><em>Invented</em></p>
    ${w.tool ? `<p class="w-tool">In the ${esc(w.tool.toLowerCase())}</p>` : ""}
    ${w.head.length ? `<div class="w-read" data-group><span class="w-l">${esc(w.verdict)}</span><p class="w-h">${spans(w.head, esc)}</p></div>` : ""}
    ${w.stats.length ? `<div class="w-stats">${w.stats.map((s, i) => `<div class="w-s${s.v.length > 10 ? " is-long" : ""}"${i ? " data-drop" : ""}><b>${esc(s.v)}</b><span><strong>${esc(s.k)}</strong>${s.sub ? `<small>${esc(s.sub)}</small>` : ""}</span></div>`).join("")}</div>` : ""}
    ${w.lines.length ? `<ul class="w-lines">${w.lines.map((l, i) => `<li${i ? " data-drop" : ""}>${esc(l)}</li>`).join("")}</ul>` : ""}
    ${notice ? `<p class="s-fine">${inline(notice)}</p>` : ""}`,
});

const benchSlide = (p, bench) => ({
  wf: p.color,
  id: playId(p),
  max: 1.1,
  soft: 0.86,
  min: 0.76,
  body: `<span class="s-k">From the sources</span><div class="b-list">${bench
    .map((b, i) => `<figure class="b-card"${i ? " data-drop" : ""}><b>${esc(b.n)}</b><p>${esc(b.text)}</p>${b.source ? `<figcaption>${esc(b.source)}</figcaption>` : ""}</figure>`)
    .join("")}</div>`,
});

const stepsSlide = (p, steps) => ({
  wf: p.color,
  id: playId(p),
  max: 1.1,
  soft: 0.88,
  min: 0.78,
  body: `<span class="s-k">Run it this week</span><ol class="l-list l-steps">${steps
    .map((s, i) => `<li data-group${i >= 3 ? " data-drop" : ""}><i>${i + 1}</i><p>${spans(s.extra ? [s.first, s.extra] : [s.first])}</p></li>`)
    .join("")}</ol>`,
});

const mistakesSlide = (p, mis) => ({
  wf: p.color,
  id: playId(p),
  max: 1.2,
  soft: 0.88,
  min: 0.78,
  body: `<span class="s-k">The mistakes</span><ol class="l-list l-mis">${mis
    .map((m, i) => `<li data-group${i ? " data-drop" : ""}><i>${CROSS}</i><div><h3>${inline(m.title)}</h3>${m.body.length ? `<p>${spans(m.body)}</p>` : ""}</div></li>`)
    .join("")}</ol>`,
});

function closeSlide(p) {
  const n = Object.keys(p.data || {}).length;
  const what = n ? `The *free tool*, ${counted(n, "worked case", "worked cases")} and the sources` : "The *free tool* and the sources";
  return {
    cls: "tint",
    wf: p.color,
    id: playId(p),
    soft: 0.8,
    min: 0.66,
    last: true,
    body: `<div class="e-art">${glyph(p)}</div><h2 class="e-h">${hl(what)}</h2><p class="e-url">${address(`${HOST}/playbook/${p.slug}/`)}</p><p class="e-kit">Free PM toolkit: <b>${address(`${HOST}/toolkit/`)}</b></p>`,
  };
}

function launchSlides(plays) {
  const id = `<span class="s-id"><b class="s-part">Free</b>The playbook</span>`;
  const tiles = (cls = "") => `<div class="lc-tiles${cls}">${plays.map((p) => `<span class="lc-tile" data-wf="${esc(p.color || "")}">${glyph(p)}</span>`).join("")}</div>`;
  return [
    {
      id,
      soft: 0.8,
      min: 0.62,
      body: `<h1 class="c-h">${hl(`${plays.length} PM plays, *each with a working tool*.`)}</h1><p class="c-p">${esc(PARTS.map((x) => x.title).join(". "))}.</p>${tiles()}`,
    },
    ...plays.map(coverSlide),
    {
      cls: "tint",
      id,
      soft: 0.8,
      min: 0.66,
      last: true,
      body: `${tiles(" is-strip")}<h2 class="e-h">${hl("Every play, its *free tool* and the sources")}</h2><p class="e-url">${address(`${HOST}/playbook/`)}</p><p class="e-kit">Free PM toolkit: <b>${address(`${HOST}/toolkit/`)}</b></p>`,
    },
  ];
}

/* ------------------------------------------------------------ the fitter */

/**
 * Runs in the page. Fits every slide: its type (the --k scale) starts at the
 * slide's data-max and shrinks in steps down to data-soft; then optional
 * sentences are cut ([data-cut], from the longest group first); then the type
 * shrinks to data-min; then optional items are dropped ([data-drop], from the
 * end). A slide fits when every box and every line of text sits inside the
 * header, body or footer it belongs to. Returns what was done to each slide.
 */
function fitSlides() {
  const px = (v) => parseFloat(v) || 0;
  const inside = (slide) => {
    for (const part of slide.children) {
      const cs = getComputedStyle(part);
      const b = part.getBoundingClientRect();
      const box = { top: b.top + px(cs.paddingTop), bottom: b.bottom - px(cs.paddingBottom), left: b.left + px(cs.paddingLeft), right: b.right - px(cs.paddingRight) };
      for (const el of part.querySelectorAll("*")) {
        if (el.ownerSVGElement) continue;
        const d = getComputedStyle(el).display;
        if (d === "inline" || d === "contents" || d === "none") continue;
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        if (r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1) return false;
      }
      // A line's glyphs can stand taller than its line box, so text is checked sideways only.
      const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        if (!t.data.trim() || t.parentElement.closest("svg")) continue;
        range.selectNodeContents(t);
        for (const r of range.getClientRects()) if (r.left < box.left - 1 || r.right > box.right + 1) return false;
      }
    }
    return true;
  };
  const report = [];
  for (const slide of document.querySelectorAll(".slide")) {
    const max = Number(slide.dataset.max) || 1;
    const soft = Number(slide.dataset.soft) || 0.86;
    const min = Number(slide.dataset.min) || 0.72;
    const scan = (from, to) => {
      for (let k = from; k >= to - 1e-6; k -= 0.02) {
        slide.style.setProperty("--k", String(Math.round(k * 1000) / 1000));
        if (inside(slide)) return Math.round(k * 1000) / 1000;
      }
      return 0;
    };
    const cut = [];
    let dropped = 0;
    let k = scan(max, soft);
    while (!k) {
      const groups = [...new Set([...slide.querySelectorAll("[data-cut]")].map((el) => el.closest("[data-group]") || slide))];
      if (!groups.length) break;
      const g = groups.sort((a, b) => b.textContent.length - a.textContent.length)[0];
      const last = [...g.querySelectorAll("[data-cut]")].pop();
      cut.push(last.textContent.trim());
      last.remove();
      k = scan(1, soft);
    }
    if (!k) k = scan(soft, min);
    while (!k) {
      const d = [...slide.querySelectorAll("[data-drop]")].pop();
      if (!d) break;
      dropped++;
      d.remove();
      k = scan(1, min);
    }
    let below = false;
    if (!k) {
      k = scan(min, 0.4);
      below = !!k;
    }
    report.push({ k, cut, dropped, below, ok: !!k });
  }
  return report;
}

/** Lays a deck out, fits it, and writes slide-01.png and carousel.pdf into dir. False when a slide would not fit. */
async function printDeck(page, html, dir, name) {
  await page.setContent(html, { waitUntil: "networkidle" });
  const loaded = await page.evaluate(async () => {
    await Promise.all(['800 100px "Bricolage Grotesque"', '500 40px "Geist"', '600 30px "Geist Mono"'].map((f) => document.fonts.load(f)));
    await document.fonts.ready;
    const have = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")));
    return ["Bricolage Grotesque", "Geist", "Geist Mono"].every((f) => have.has(f));
  });
  if (!loaded) throw new Error("the site's fonts did not load. Run npm run hub:build first.");
  const fit = await page.evaluate(fitSlides);
  fit.forEach((f, i) => {
    const did = [
      f.cut.length ? `cut ${f.cut.length} sentence${f.cut.length === 1 ? "" : "s"}` : "",
      f.dropped ? `left out ${f.dropped} item${f.dropped === 1 ? "" : "s"}` : "",
      f.ok && f.k < 1 ? `type at ${Math.round(f.k * 100)}%${f.below ? ", below its minimum" : ""}` : "",
    ].filter(Boolean);
    if (!f.ok) console.error(`plays-media: ${name}: slide ${nn(i + 1)} does not fit even at 40% type`);
    else if (f.cut.length || f.dropped || f.below) console.log(`plays-media: ${name}: slide ${nn(i + 1)}: ${did.join(", ")}`);
  });
  if (fit.some((f) => !f.ok)) return false;
  if (DRY) {
    console.log(`plays-media: ${name}: ${fit.length} slides fit`);
    return true;
  }
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, "slide-01.png"), clip: { x: 0, y: 0, width: 1080, height: 1350 } });
  const pdf = join(dir, "carousel.pdf");
  await page.pdf({ path: pdf, width: "1080px", height: `${PAGE_H}px`, printBackground: true, preferCSSPageSize: true });
  const size = (await stat(pdf)).size;
  console.log(`plays-media: wrote ${rel(pdf)} (${fit.length} slides, ${kb(size)}) and slide-01.png`);
  if (size > 600 * 1024) warn(`${name}: the carousel is ${kb(size)}, over the 600 KB aimed for`);
  return true;
}

async function carousels(browser, css, plays, all) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  // Measure and print with the same styles: page.pdf() would otherwise use print media.
  await page.emulateMedia({ media: "screen" });
  const scratch = await browser.newPage();
  await scratch.setContent("<!doctype html><body></body>");
  let failed = 0;
  for (const p of plays) {
    const idea = ideaOf(p);
    const steps = stepsOf(p);
    const mistakes = mistakesOf(p);
    const bench = benchOf(p);
    if (!idea) warn(`${p.slug}: page.md has no paragraph under "## The idea", so the deck skips it`);
    if (!steps.length) warn(`${p.slug}: page.md has no list under "## Run it this week", so the deck skips it`);
    if (!mistakes.length) warn(`${p.slug}: page.md has no list under "## The mistakes", so the deck skips it`);
    if (!bench.length) warn(`${p.slug}: meta.json has no benchmarks, so the deck has no benchmark slide`);
    const worked = await workedCase(p, scratch);
    const slides = [
      coverSlide(p),
      idea && ideaSlide(p, idea),
      worked && caseSlide(p, worked, idea?.notice),
      bench.length && benchSlide(p, bench),
      steps.length && stepsSlide(p, steps),
      mistakes.length && mistakesSlide(p, mistakes),
      closeSlide(p),
    ].filter(Boolean);
    if (!(await printDeck(page, deck(css, `Play ${nn(p.order)}: ${p.title}`, slides), join(DECKS, p.slug), p.slug))) failed++;
  }
  if (!wanted.length) {
    // The launch deck, in the playbook's own order: part by part.
    const order = PARTS.flatMap((part) => all.filter((p) => p.part === part.id));
    if (!(await printDeck(page, deck(css, "The PM playbook", launchSlides(order)), DECKS, "launch deck"))) failed++;
  }
  await scratch.close();
  await page.close();
  return failed;
}

/* ------------------------------------------------------------------ main */

async function main() {
  for (const k of KINDS) if (!["og", "carousel", "index"].includes(k)) throw new Error(`unknown kind "${k}": use og, carousel or index`);
  if (!KINDS.size) throw new Error("nothing to draw: --only takes og, carousel or index");
  const built = relative(ROOT, DIST) || DIST;
  if (!existsSync(join(DIST, "index.html"))) throw new Error(`${built} has no build. Run npm run hub:build first.`);
  const index = await readFile(join(DIST, "index.html"), "utf8");
  const cssPath = /href="([^"]*hub\/hub\.[^"]+\.css)"/.exec(index)?.[1];
  if (!cssPath) throw new Error(`Could not find the site's stylesheet in ${built}/index.html.`);
  const [all, workflows] = await Promise.all([loadPlays(ROOT), loadWorkflows(ROOT)]);
  const unknown = wanted.filter((s) => !all.some((p) => p.slug === s));
  if (unknown.length) throw new Error(`no play called ${unknown.join(", ")}`);
  const plays = wanted.length ? all.filter((p) => wanted.includes(p.slug)) : all;

  const srv = await serve();
  const css = `http://localhost:${PORT}${cssPath.replace(/^\/[^/]+-notes\//, "/")}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  let failed = 0;
  let cardsFailed = 0;
  try {
    // "index" alone draws the playbook and toolkit cards and no play's.
    const drawIndex = KINDS.has("index") || (KINDS.has("og") && !wanted.length);
    if (KINDS.has("og") || drawIndex) cardsFailed = await ogCards(browser, css, KINDS.has("og") ? plays : [], all, workflows, { index: drawIndex });
    if (KINDS.has("carousel")) failed = await carousels(browser, css, plays, all);
  } finally {
    await browser.close();
    srv.close();
  }
  if (cardsFailed) console.error(`plays-media: ${cardsFailed} card${cardsFailed === 1 ? "" : "s"} not written: a title would not fit`);
  if (failed) console.error(`plays-media: ${failed} carousel${failed === 1 ? "" : "s"} not written: a slide's text would not fit`);
  if (failed || cardsFailed) process.exitCode = 1;
}

await main();

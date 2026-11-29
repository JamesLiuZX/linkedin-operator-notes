#!/usr/bin/env node
// scripts/plays-media.mjs
//
// Renders the playbook's link-preview cards (1200 by 630) with the site's own
// fonts and styles, so a play shared on LinkedIn or in Slack shows its title,
// its colour and its drawing instead of a blank card:
//
//   hub/static/hub/og/play-<slug>.png    one per play
//   hub/static/hub/og/playbook.png       the playbook index
//   hub/static/hub/og/toolkit.png        the toolkit page
//
//   node scripts/plays-media.mjs           build the site first (npm run hub:build)
//
// Needs Playwright with Chromium, as scripts/hub-media.mjs does.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { SITE } from "../hub/site.config.mjs";
import { loadPlays, loadWorkflows } from "../hub/lib/content.mjs";
import { glyph, PARTS } from "../hub/lib/pages-plays.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "site", "dist");
const OUT = join(ROOT, "hub", "static", "hub", "og");
const PORT = Number(process.env.PLAYS_MEDIA_PORT || 4191);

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
  return new Promise((resolve) => {
    const srv = createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/[^/]+-notes\//, "/");
      let f = join(DIST, p);
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      try {
        res.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream" });
        res.end(await readFile(f));
      } catch {
        res.writeHead(404).end();
      }
    }).listen(PORT, () => resolve(srv));
  });
}

const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const hl = (s) => esc(s).replace(/\*([^*]+)\*/g, '<span class="hl">$1</span>');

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

async function main() {
  if (!existsSync(join(DIST, "index.html"))) throw new Error("site/dist has no build. Run npm run hub:build first.");
  const index = await readFile(join(DIST, "index.html"), "utf8");
  const cssPath = /href="([^"]*hub\/hub\.[^"]+\.css)"/.exec(index)?.[1];
  if (!cssPath) throw new Error("Could not find the site's stylesheet in site/dist/index.html.");
  const [plays, workflows] = await Promise.all([loadPlays(ROOT), loadWorkflows(ROOT)]);
  const srv = await serve();
  const css = `http://localhost:${PORT}${cssPath.replace(/^\/[^/]+-notes\//, "/")}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await mkdir(OUT, { recursive: true });

  const shoot = async (name, html) => {
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(OUT, name), type: "png" });
    console.log(`plays-media: wrote hub/static/hub/og/${name}`);
  };

  for (const p of plays) {
    await shoot(
      `play-${p.slug}.png`,
      card(css, {
        kicker: `<b>Play ${String(p.order).padStart(2, "0")}</b>${esc(p.domain)}`,
        title: p.headline || p.title,
        sub: `A free ${String(p.toolName || "tool").toLowerCase()}. Start from a worked case or paste your own data.`,
        art: glyph(p),
        wf: p.color,
        foot: "Runs in your browser",
      })
    );
  }

  const strip = plays
    .slice(0, 4)
    .map((p) => `<span data-wf="${esc(p.color)}" style="display:grid;place-items:center;border-radius:22px;background:var(--c-soft)">${glyph(p)}</span>`)
    .join("");
  const grid = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;width:88%;height:86%">${strip}</div>`;
  await shoot(
    "playbook.png",
    card(css, {
      kicker: `<b>Free</b>${plays.length} plays`,
      title: "The PM playbook. *Each play does the maths.*",
      sub: PARTS.map((x) => x.title).join(", ") + ".",
      art: grid,
      wf: "decision-prd",
      foot: "Retention, activation, pricing, testing",
    })
  );
  const flows = workflows.filter((w) => w.status !== "planned");
  await shoot(
    "toolkit.png",
    card(css, {
      kicker: `<b>Free</b>${plays.length} plays · ${flows.length} AI skills`,
      title: "The product manager's toolkit. *Free.*",
      sub: "Every template, checklist, prompt and agent skill in one download.",
      art: grid,
      wf: "flagged-prototype",
      foot: "CSV, Markdown and SKILL.md files",
    })
  );

  await browser.close();
  srv.close();
}

await main();

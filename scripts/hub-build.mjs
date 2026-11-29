#!/usr/bin/env node
// scripts/hub-build.mjs
//
// Builds the AI Workflow Handbook into site/dist as real HTML files, one per
// page, each with its own title, description and link-preview tags. Run it
// AFTER the Vite build of the older single-page app. scripts/build-seo.mjs
// does that for you: it ends by running this script, so `npm run site:build`
// and both deploy targets build the handbook without a step of their own.
//
//   npm run site:build          the whole site
//   npm run hub:build           the handbook only, into the existing site/dist
//   npm run hub:dev             build and serve on http://localhost:4173
//
// What it does, in order:
//   1. Keeps the old app reachable. Its shell (site/dist/index.html) is copied
//      to 404.html and spa.html, so its client-side routes still resolve on
//      GitHub Pages and Vercel after the handbook takes over "/".
//   2. Bundles hub/src (CSS and JS) with esbuild into site/dist/hub/.
//   3. Renders every page from hub/content, skills/ and digests/.
//   4. Writes the feed, llms.txt, the search index, the skill downloads and
//      hub/routes.json (read by scripts/build-seo.mjs for the sitemap).
//
// Environment: BASE_PATH (e.g. /linkedin-operator-notes/), SITE_URL (the
// public root, used for absolute links). `--serve [port]` builds and then
// serves site/dist for local checking.

import { readFile, writeFile, mkdir, copyFile, readdir, rm, cp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname, extname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "node:http";

import { SITE, STAGES, ROLES, CASES } from "../hub/site.config.mjs";
import { page } from "../hub/lib/html.mjs";
import { loadWorkflows, loadGuides, loadIssues, loadSkills, loadDigests, loadPlays } from "../hub/lib/content.mjs";
import { zip } from "../hub/lib/zip.mjs";
import * as pages from "../hub/lib/pages.mjs";
import { examples } from "./hub-templates.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// HUB_DIST builds into another folder, so two people (or agents) can preview at once.
const DIST = process.env.HUB_DIST ? resolve(process.env.HUB_DIST) : join(ROOT, "site", "dist");
const require = createRequire(join(ROOT, "site", "package.json"));
const esbuild = require("esbuild");
const { marked } = require("marked");

const argv = process.argv.slice(2);
const BASE = ("/" + (process.env.BASE_PATH || "/").replace(/^\/+|\/+$/g, "") + "/").replace(/^\/\/$/, "/");
const SITE_ROOT = (process.env.SITE_URL || SITE.defaultOrigin).replace(/\/+$/, "");

marked.setOptions({ gfm: true, breaks: false });

async function write(route, contents) {
  const file = route.endsWith("/") ? join(DIST, route, "index.html") : join(DIST, route);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, contents);
}

/** The old single-page app keeps working at its own routes. */
async function keepLegacyApp() {
  const shell = join(DIST, "index.html");
  // A second run finds the handbook's own index.html there. The old shell is already kept.
  const kept = existsSync(join(DIST, "spa.html"));
  if (!existsSync(shell)) return kept;
  const html = await readFile(shell, "utf8");
  if (!html.includes('id="app"')) return kept;
  await writeFile(join(DIST, "404.html"), html);
  await writeFile(join(DIST, "spa.html"), html);
  return true;
}

/** The file that holds each skill's output, inside an example folder. */
const EXAMPLE_FILE = {
  "journey-teardown": "teardown.json",
  "interview-synthesis": "synthesis.json",
  premortem: "premortem.json",
  "decision-prd": "prd.json",
  "flagged-prototype": "spec.js",
  "experiment-readout": "readout.json",
};

/**
 * "hub:examples": every worked example on disk, as a module the demos load
 * on demand. A new example folder is picked up by the next build with no
 * change to the site's code.
 */
function examplesPlugin() {
  const order = CASES.map((c) => c.id);
  const lines = [];
  for (const [skill, file] of Object.entries(EXAMPLE_FILE)) {
    const dir = join(ROOT, "skills", skill, "examples");
    const cases = order.filter((id) => existsSync(join(dir, id, file)));
    lines.push(`  ${JSON.stringify(skill)}: {\n${cases.map((id) => `    ${JSON.stringify(id)}: () => import(${JSON.stringify(join(dir, id, file))}),`).join("\n")}\n  },`);
  }
  const contents = `export const EXAMPLES = {\n${lines.join("\n")}\n};\n`;
  return {
    name: "hub-examples",
    setup(build) {
      build.onResolve({ filter: /^hub:examples$/ }, () => ({ path: "hub:examples", namespace: "hub-examples" }));
      build.onLoad({ filter: /.*/, namespace: "hub-examples" }, () => ({ contents, loader: "js", resolveDir: ROOT }));
    },
  };
}

async function bundle() {
  const out = join(DIST, "hub");
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, "fonts"), { recursive: true });

  const fonts = [
    ["@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", "geist-latin-wght-normal.woff2"],
    ["@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", "geist-mono-latin-wght-normal.woff2"],
    ["@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2", "bricolage-grotesque-latin-opsz-normal.woff2"],
  ];
  for (const [from, to] of fonts) await copyFile(require.resolve(from), join(out, "fonts", to));

  const common = {
    bundle: true,
    minify: !argv.includes("--no-minify"),
    metafile: true,
    outdir: out,
    logLevel: "warning",
    absWorkingDir: ROOT,
    target: ["es2022"],
  };
  // Each play's tool is its own entry, loaded only on that play's page. They
  // share the engine in plays/_lib.js through a split chunk.
  const playDir = join(ROOT, "hub", "src", "js", "plays");
  const playTools = existsSync(playDir)
    ? (await readdir(playDir)).filter((f) => f.endsWith(".js") && !f.startsWith("_") && !f.endsWith(".test.js")).map((f) => f.replace(/\.js$/, ""))
    : [];
  const js = await esbuild.build({
    ...common,
    entryPoints: { app: "hub/src/js/app.js", ...Object.fromEntries(playTools.map((t) => [`play-${t}`, `hub/src/js/plays/${t}.entry.js`])) },
    format: "esm",
    splitting: true,
    entryNames: "[name].[hash]",
    chunkNames: "chunks/[name].[hash]",
    loader: { ".json": "json", ".md": "text", ".svg": "text" },
    plugins: [examplesPlugin(), playEntryPlugin(playTools)],
  });
  const css = await esbuild.build({
    ...common,
    entryPoints: { hub: "hub/src/styles/hub.css" },
    entryNames: "[name].[hash]",
    external: ["./fonts/*"],
  });

  const outFile = (meta, entry) => {
    const hit = Object.entries(meta.outputs).find(([, o]) => o.entryPoint === entry);
    return hit ? "/" + relative(DIST, resolve(ROOT, hit[0])).split(sep).join("/") : null;
  };
  return {
    js: outFile(js.metafile, "hub/src/js/app.js"),
    css: outFile(css.metafile, "hub/src/styles/hub.css"),
    plays: Object.fromEntries(playTools.map((t) => [t, outFile(js.metafile, `hub-play:${t}`)])),
  };
}

/**
 * "hub/src/js/plays/<tool>.entry.js": a virtual entry per play tool that
 * mounts the tool on its page. Writing these by hand for every play would be
 * nine copies of the same four lines.
 */
function playEntryPlugin(tools) {
  return {
    name: "hub-play-entries",
    setup(build) {
      build.onResolve({ filter: /plays\/[a-z0-9-]+\.entry\.js$/ }, (args) => {
        const tool = /([a-z0-9-]+)\.entry\.js$/.exec(args.path)[1];
        return tools.includes(tool) ? { path: tool, namespace: "hub-play" } : undefined;
      });
      build.onLoad({ filter: /.*/, namespace: "hub-play" }, (args) => ({
        contents: `import { mount } from ${JSON.stringify(join(ROOT, "hub", "src", "js", "plays", `${args.path}.js`))};\n` +
          `for (const el of document.querySelectorAll('[data-play-tool="${args.path}"]')) { try { mount(el); el.classList.add("is-ready"); } catch (e) { el.innerHTML = '<p class="pb-noscript">The tool could not start: ' + String(e && e.message || e).replace(/[<>&]/g, "") + '</p>'; } }\n`,
        loader: "js",
        resolveDir: ROOT,
      }));
    },
  };
}

/** The old app's main sections as real files, so they answer 200 and not the 404 fallback. */
const LEGACY_SECTIONS = ["/archive/", "/digest/", "/courses/", "/demos/", "/dashboard/"];

/** One sitemap for both: the handbook's pages first, then whatever the old app's build listed. */
async function writeSitemap(routes, legacy) {
  const file = join(DIST, "sitemap.xml");
  const urls = new Map();
  for (const r of routes) {
    urls.set(SITE_ROOT + r.loc, `  <url><loc>${SITE_ROOT}${r.loc}</loc><lastmod>${r.lastmod}</lastmod><priority>${r.priority}</priority></url>`);
  }
  if (legacy) urls.set(SITE_ROOT + "/archive/", `  <url><loc>${SITE_ROOT}/archive/</loc><priority>0.3</priority></url>`);
  if (existsSync(file)) {
    const xml = await readFile(file, "utf8");
    for (const m of xml.matchAll(/<url>[\s\S]*?<\/url>/g)) {
      const loc = /<loc>(.*?)<\/loc>/.exec(m[0])?.[1] || "";
      // "/" belongs to the handbook now, and its own pages are already listed.
      const bare = loc.replace(/\/+$/, "");
      if (!loc || bare === "" || bare === SITE_ROOT || urls.has(loc)) continue;
      urls.set(loc, "  " + m[0].trim());
    }
  }
  await writeFile(file, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls.values()].join("\n")}\n</urlset>\n`);
  if (!existsSync(join(DIST, "robots.txt"))) {
    await writeFile(join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ROOT}/sitemap.xml\n`);
  }
  return urls.size;
}

/** An example output as served on the site: its own preview card, and a badge back to the handbook. */
function framed(ctx, e) {
  const w = ctx.workflow(e.skill);
  const c = CASES.find((x) => x.id === e.case);
  if (!w || !c) return e.contents;
  const title = `${w.title}: ${c.company}, ${c.what}`;
  const desc = `A finished ${String(w.outputName || "output")} from the ${SITE.name}: ${w.promise} The company and its numbers are invented.`;
  const a = (s) => String(s).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const head = [
    `<meta name="description" content="${a(desc)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:title" content="${a(title)}">`,
    `<meta property="og:description" content="${a(desc)}">`,
    `<meta property="og:image" content="${a(ctx.abs(`/hub/og/${w.slug}.png`))}">`,
    `<meta property="og:url" content="${a(ctx.abs(e.path))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join("");
  // The way back to the handbook. On a phone the page keeps a strip clear for
  // it at the bottom, so it never sits on top of the output; the prototype,
  // which fills exactly one screen, gives up the same strip of its height.
  const badgeCss = `<style>.hb-badge{position:fixed;left:12px;bottom:12px;z-index:2147483000;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px 8px 8px;border-radius:12px;background:#0c0c0b;color:#fff;font:600 12.5px/1.2 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-decoration:none;box-shadow:0 10px 24px -12px rgba(0,0,0,.5)}.hb-badge i{display:inline-grid;place-items:center;flex:none;width:22px;height:22px;border-radius:7px;background:#d8ff3f;color:#141a00;font-style:normal;font-weight:800}.hb-badge small{font:inherit;font-weight:500;color:#cfcfc8}@media (max-width:600px){.hb-pre{display:none}body{padding-bottom:68px}.proto-page #root{height:calc(100vh - 68px);height:calc(100dvh - 68px)}}</style>`;
  const badge = `<a class="hb-badge" href="${a(ctx.url(`/workflows/${w.slug}/`))}" aria-label="Made with the ${a(SITE.name)}. See how, and make your own."><i aria-hidden="true">&#10003;</i><span><span class="hb-pre">Made with the </span>${a(SITE.name)} <small>· make your own</small></span></a>`;
  let html = e.contents;
  // The templates carry a generic title ("PRD", "Prototype"); the served page names its case.
  html = /<title>[\s\S]*?<\/title>/.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/, `<title>${a(title)}</title>`)
    : html.replace("</head>", `<title>${a(title)}</title></head>`);
  html = html.replace("</head>", `${head}${badgeCss}</head>`);
  return html.includes("</body>") ? html.replace(/<\/body>(?![\s\S]*<\/body>)/, `${badge}</body>`) : html + badge;
}

/** The paths the old app's own sitemap lists (written by build-seo.mjs before this script runs). */
async function legacyLocs() {
  const file = join(DIST, "sitemap.xml");
  if (!existsSync(file)) return [];
  const xml = await readFile(file, "utf8");
  return [...xml.matchAll(/<loc>(.*?)<\/loc>/g)]
    .map((m) => m[1].replace(/^https?:\/\/[^/]+/, "").replace(BASE.replace(/\/$/, ""), "") || "/")
    .map((loc) => (loc.startsWith("/") ? loc : `/${loc}`))
    .filter((loc) => !/\.[a-z0-9]+$/i.test(loc));
}

/** Titles and descriptions for old-app routes, from the content they render. */
async function legacyTitles(digests) {
  const out = new Map();
  for (const d of digests) out.set(`/digest/${d.slug}`, { title: `${d.title} · AI digest`, description: d.summary || "" });
  const dir = join(ROOT, "articles");
  if (existsSync(dir)) {
    const { parseFrontmatter } = await import("./lib/frontmatter.mjs");
    for (const name of await readdir(dir)) {
      if (!name.endsWith(".md") || /readme/i.test(name)) continue;
      const { data } = parseFrontmatter(await readFile(join(dir, name), "utf8"));
      const loc = `/${data.section || "notes"}/${data.slug || name.replace(/\.md$/, "")}`;
      if (data.title) out.set(loc, { title: String(data.title), description: String(data.summary || data.description || "") });
    }
  }
  return out;
}

const escAttr = (s) => String(s).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/** The old app's shell with one route's title, description and canonical address in its head. */
function retitle(shell, t, url) {
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, `<title>${escAttr(t.title)}</title>`);
  const tags = [
    t.description ? `<meta name="description" content="${escAttr(t.description)}">` : "",
    `<meta property="og:title" content="${escAttr(t.title)}">`,
    t.description ? `<meta property="og:description" content="${escAttr(t.description)}">` : "",
    `<link rel="canonical" href="${escAttr(url)}">`,
  ].join("");
  html = html.replace(/<meta name="description"[^>]*>/, "").replace(/<link rel="canonical"[^>]*>/, "");
  return html.replace("</head>", `${tags}</head>`);
}

/** hub/static is copied as is; it holds rendered images, clips and example outputs. */
async function copyStatic() {
  const from = join(ROOT, "hub", "static");
  if (existsSync(from)) await cp(from, DIST, { recursive: true });
}

/** A play as a one-page Markdown checklist, for the toolkit download. */
function playReadme(p, ctx) {
  const pick = (t) => p.sections.find((s) => s.title === t)?.body || "";
  return [
    `# Play ${String(p.order).padStart(2, "0")}: ${p.title}`,
    "",
    p.promise,
    "",
    `Tool: ${ctx.abs(`/playbook/${p.slug}/`)}`,
    p.template ? `Template: ${p.template.name}, in this folder.` : "",
    "",
    "## Run it this week",
    "",
    pick("Run it this week"),
    "",
    "## The mistakes",
    "",
    pick("The mistakes"),
    "",
    "## Do it with AI",
    "",
    pick("Do it with AI"),
    "",
  ].filter((l) => l !== null).join("\n");
}

function kitReadme(plays, ctx) {
  return [
    `# The PM toolkit, from the ${SITE.name}`,
    "",
    `Every play in the playbook, as a folder: a blank template where the tool takes data, and a one-page checklist with the steps, the mistakes and the prompt to hand the result to an AI agent.`,
    "",
    `The tools themselves run free in the browser: ${ctx.abs("/playbook/")}`,
    "",
    ...plays.map((p) => `- Play ${String(p.order).padStart(2, "0")}, ${p.domain}: ${p.title}`),
    "",
    "The `skills/` folder holds the six agent skills. In Claude Code you can also install them in one line:",
    "",
    `    /plugin install ${SITE.plugin} --marketplace ${SITE.repo.owner}/${SITE.repo.name}`,
    "",
    `Made by ${SITE.author.name}. The weekly issue: ${ctx.abs("/weekly/")}`,
    "",
  ].join("\n");
}

async function main() {
  await mkdir(DIST, { recursive: true });
  const legacy = await keepLegacyApp();
  const assets = await bundle();
  await copyStatic();

  const [workflows, guides, issues, skills, digests, plays] = await Promise.all([
    loadWorkflows(ROOT, CASES.map((c) => c.id)),
    loadGuides(ROOT),
    loadIssues(ROOT),
    loadSkills(ROOT, SITE.repo.skillsDir),
    loadDigests(ROOT),
    loadPlays(ROOT),
  ]);

  const ctx = {
    root: ROOT,
    url: (path) => (BASE + String(path).replace(/^\//, "")).replace(/\/{2,}/g, "/"),
    abs: (path) => SITE_ROOT + (path.startsWith("/") ? path : `/${path}`),
    assets,
    md: (s) => marked.parse(String(s || "")),
    mdInline: (s) => marked.parseInline(String(s || "")),
    site: SITE,
    stages: STAGES,
    roles: ROLES,
    cases: CASES,
    workflows,
    guides,
    issues,
    skills,
    digests,
    plays,
    built: new Date().toISOString().slice(0, 10),
    exists: (rel) => existsSync(join(ROOT, rel)),
    read: (rel) => readFile(join(ROOT, rel), "utf8"),
  };
  ctx.workflow = (slug) => workflows.find((w) => w.slug === slug);
  ctx.skill = (name) => skills.find((s) => s.name === name);

  // When each play went live, and the next one in the queue, from the play
  // bank PLAYBOOK.md works through: "- [x] <slug> (part): ... <date>" is live,
  // the first "- [ ] <slug> (part): <job>." without a skip mark is next.
  const bankFile = join(ROOT, "ideas", "play-bank.md");
  const bank = existsSync(bankFile) ? await readFile(bankFile, "utf8") : "";
  ctx.playLaunched = Object.fromEntries([...bank.matchAll(/^- \[x\] ([a-z0-9-]+)\b.*?(\d{4}-\d{2}-\d{2})\s*$/gm)].map((m) => [m[1], m[2]]));
  const nextPlay = /^- \[ \] [a-z0-9-]+ \(\w+\): ([^.\n]+)\.(?![^\n]*\[skip)/m.exec(bank);
  ctx.playNext = nextPlay ? nextPlay[1][0].toUpperCase() + nextPlay[1].slice(1) : "";

  const routes = [];
  const emit = async (p) => {
    await write(p.path, page(ctx, p));
    if (!p.noindex) routes.push({ loc: p.path, priority: p.priority || "0.7", lastmod: p.lastmod || ctx.built });
  };

  for (const p of await pages.all(ctx)) await emit(p);

  // Machine-readable twins and downloads.
  for (const f of await pages.files(ctx)) await write(f.path, f.contents);

  // Every worked example as a finished page, built from the skill's own template.
  // On the site each one also gets link-preview tags and a small way back, since
  // these are the pages people share. The files in the skill pack stay as they are.
  const built = await examples(ROOT);
  for (const e of built) await write(e.path, framed(ctx, e));

  for (const s of skills) {
    const files = await Promise.all(
      s.files.map(async (f) => ({ name: `${s.name}/${f.path}`, data: await readFile(f.full) }))
    );
    await write(`/skills/${s.name}.zip`, zip(files));
  }

  // The playbook toolkit: every play's template, prompt and checklist in one download.
  if (plays.length) {
    const kit = [];
    for (const p of plays) {
      const dir = `pm-toolkit/${String(p.order).padStart(2, "0")}-${p.slug}`;
      if (p.template) kit.push({ name: `${dir}/${p.template.name}`, data: Buffer.from(p.template.text + "\n") });
      kit.push({ name: `${dir}/README.md`, data: Buffer.from(playReadme(p, ctx)) });
    }
    kit.push({ name: "pm-toolkit/README.md", data: Buffer.from(kitReadme(plays, ctx)) });
    // The six agent skills, as their own folders, so the toolkit is the whole handbook.
    for (const sk of skills) {
      for (const f of sk.files) kit.push({ name: `pm-toolkit/skills/${sk.name}/${f.path}`, data: await readFile(f.full) });
    }
    await write("/playbook/pm-toolkit.zip", zip(kit));
  }

  await write("/hub/routes.json", JSON.stringify(routes, null, 1));

  if (legacy) {
    const shell = await readFile(join(DIST, "spa.html"), "utf8");
    for (const r of LEGACY_SECTIONS) await write(r, shell);
    // Every route the old app lists in its sitemap gets a real file, so it
    // answers 200 to crawlers and link previews instead of the 404 fallback.
    // Each copy carries its own title and description where the content says them.
    const titles = await legacyTitles(digests);
    let n = 0;
    for (const loc of await legacyLocs()) {
      const file = join(DIST, loc, "index.html");
      if (loc === "/" || existsSync(file)) continue;
      const t = titles.get(loc);
      await write(`${loc}/`, t ? retitle(shell, t, SITE_ROOT + loc) : shell);
      n++;
    }
    if (n) console.log(`hub: wrote ${n} old-app routes as real files`);
  }
  const listed = await writeSitemap(routes, legacy);

  console.log(
    `hub: ${routes.length} pages, ${workflows.length} workflows, ${skills.length} skills, ${built.length} examples, ${issues.length} issues` +
      `, ${listed} urls in the sitemap, at base ${BASE}${legacy ? " (old app kept at its routes)" : " (no old app in dist)"}`
  );
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".zip": "application/zip",
  ".mp4": "video/mp4", ".pdf": "application/pdf", ".webm": "video/webm",
};

function serve(port) {
  createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (BASE !== "/" && path.startsWith(BASE)) path = "/" + path.slice(BASE.length);
    let file = join(DIST, path);
    if (existsSync(file) && !extname(file)) file = join(file, "index.html");
    if (!existsSync(file)) file = join(DIST, "404.html");
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  }).listen(port, () => console.log(`hub: serving site/dist on http://localhost:${port}${BASE}`));
}

await main();
const s = argv.indexOf("--serve");
if (s !== -1) serve(Number(argv[s + 1]) || 4173);

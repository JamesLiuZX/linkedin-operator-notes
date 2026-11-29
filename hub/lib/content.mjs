// hub/lib/content.mjs
//
// Loads everything the hub renders from disk:
//   hub/content/workflows/<slug>/meta.json + page.md   the handbook pages
//   hub/content/guides/<slug>.md                        short foundation pages
//   hub/content/issues/<date>.json                      newsletter issues
//   skills/<name>/                                      the installable pack
//   digests/*.md                                        the AI digest (news items)

import { readFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { parseFrontmatter } from "../../scripts/lib/frontmatter.mjs";

async function ls(dir) {
  try {
    return (await readdir(dir)).sort();
  } catch {
    return [];
  }
}

async function walk(dir, base = dir) {
  const out = [];
  for (const name of await ls(dir)) {
    // Dot-files, and the compiled Python a local test run leaves behind (it is
    // gitignored, so it must not reach the skill zips or the toolkit either).
    if (name.startsWith(".") || name === "__pycache__" || name.endsWith(".pyc")) continue;
    const full = join(dir, name);
    const s = await stat(full);
    if (s.isDirectory()) out.push(...(await walk(full, base)));
    else out.push({ path: relative(base, full).split("\\").join("/"), full, size: s.size });
  }
  return out;
}

/** Splits a page.md into its `## ` sections, keyed by a slug of the heading. */
export function sections(md) {
  const out = [];
  let cur = null;
  for (const line of String(md).split(/\r?\n/)) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      cur = { title: m[1], id: slugify(m[1]), body: [] };
      out.push(cur);
    } else if (cur) cur.body.push(line);
  }
  return out.map((s) => ({ ...s, body: s.body.join("\n").trim() }));
}

export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export async function loadWorkflows(root, caseOrder = []) {
  const dir = join(root, "hub", "content", "workflows");
  const out = [];
  for (const slug of await ls(dir)) {
    const metaFile = join(dir, slug, "meta.json");
    if (!existsSync(metaFile)) continue;
    const meta = JSON.parse(await readFile(metaFile, "utf8"));
    const pageFile = join(dir, slug, "page.md");
    const md = existsSync(pageFile) ? await readFile(pageFile, "utf8") : "";
    // One worked example per case. The first case also answers for the fields
    // older code reads straight off the workflow (example, run, ask and so on).
    const cases = Object.entries(meta.cases || {})
      .filter(([id]) => existsSync(join(root, "skills", meta.skill || slug, "examples", id)))
      .map(([id, c]) => ({ id, file: `${meta.skill || slug}.html`, ...c }));
    const order = (id) => {
      const i = caseOrder.indexOf(id);
      return i === -1 ? 99 : i;
    };
    cases.sort((x, y) => order(x.id) - order(y.id));
    const first = cases[0] || {};
    out.push({
      ...meta,
      slug,
      md,
      sections: sections(md),
      cases,
      example: cases[0] ? { case: first.id, file: first.file, label: first.label, note: first.note, inputs: first.inputs || [] } : null,
      run: first.run,
      ask: first.ask,
      demoNote: first.demoNote,
      carousel: first.carousel,
      posterAt: first.posterAt,
    });
  }
  return out.sort((a, b) => (a.order || 99) - (b.order || 99));
}

/**
 * The playbook: hub/content/plays/<slug>/meta.json + page.md, and the example
 * data each tool starts from. A case's data is either `text` in meta.json or a
 * file, data/<case>.csv (or .txt), beside it.
 */
export async function loadPlays(root) {
  const dir = join(root, "hub", "content", "plays");
  const out = [];
  for (const slug of await ls(dir)) {
    const metaFile = join(dir, slug, "meta.json");
    if (!existsSync(metaFile)) continue;
    const meta = JSON.parse(await readFile(metaFile, "utf8"));
    const pageFile = join(dir, slug, "page.md");
    const md = existsSync(pageFile) ? await readFile(pageFile, "utf8") : "";
    const data = {};
    for (const [id, c] of Object.entries(meta.cases || {})) {
      let text = c.text || "";
      for (const ext of [".csv", ".txt", ".md"]) {
        const f = join(dir, slug, "data", `${id}${ext}`);
        if (!text && existsSync(f)) text = (await readFile(f, "utf8")).trim();
      }
      data[id] = { ...c, text };
    }
    const tplFile = meta.template ? join(dir, slug, "data", meta.template) : null;
    const template = tplFile && existsSync(tplFile) ? { name: meta.template, text: (await readFile(tplFile, "utf8")).trim() } : null;
    out.push({ ...meta, slug, md, sections: sections(md), data, template });
  }
  return out.sort((a, b) => (a.order || 99) - (b.order || 99));
}

export async function loadGuides(root) {
  const dir = join(root, "hub", "content", "guides");
  const out = [];
  for (const name of await ls(dir)) {
    if (!name.endsWith(".md")) continue;
    const raw = await readFile(join(dir, name), "utf8");
    const { data, body } = parseFrontmatter(raw);
    out.push({ slug: data.slug || name.replace(/\.md$/, ""), ...data, body });
  }
  return out.sort((a, b) => (a.order || 99) - (b.order || 99));
}

export async function loadIssues(root) {
  const dir = join(root, "hub", "content", "issues");
  const out = [];
  for (const name of await ls(dir)) {
    if (!name.endsWith(".json")) continue;
    const issue = JSON.parse(await readFile(join(dir, name), "utf8"));
    out.push({ slug: name.replace(/\.json$/, ""), ...issue });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** A skill folder: its SKILL.md frontmatter and body, and every file in it. */
export async function loadSkills(root, skillsDir = "skills") {
  const dir = join(root, skillsDir);
  const out = [];
  for (const name of await ls(dir)) {
    const file = join(dir, name, "SKILL.md");
    if (!existsSync(file)) continue;
    const raw = await readFile(file, "utf8");
    const { data, body } = parseFrontmatter(raw);
    const files = await walk(join(dir, name));
    out.push({ name, dir: join(dir, name), raw, body, data, files });
  }
  return out;
}

/** Published AI digests, newest first, with their card data when present. */
export async function loadDigests(root) {
  const dir = join(root, "digests");
  const out = [];
  for (const name of await ls(dir)) {
    if (!name.endsWith(".md") || /readme/i.test(name)) continue;
    const { data, body } = parseFrontmatter(await readFile(join(dir, name), "utf8"));
    if (data.status !== "published") continue;
    const slug = data.slug || name.replace(/\.md$/, "");
    const cardFile = join(dir, name.replace(/\.md$/, ".json"));
    const cards = existsSync(cardFile) ? JSON.parse(await readFile(cardFile, "utf8")) : null;
    out.push({ slug, title: data.title || slug, date: String(data.date || ""), summary: data.summary || "", body, cards });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export { walk };

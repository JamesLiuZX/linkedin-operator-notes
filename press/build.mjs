// SPDX-License-Identifier: MIT
// Builds the whole site into dist/. No framework, no bundler, under a second.
import fs from 'node:fs';
import path from 'node:path';
import { at, config, esc, json, props, published, web } from './kit.mjs';
import { aboutPage, home, jobPage, jobsPage, lost } from './page.mjs';
import { letter } from './letter.mjs';

const out = at(process.env.OUT || 'dist');
const write = (f, s) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const copy = (a, b) => fs.cpSync(at(a), path.join(out, b), { recursive: true });

fs.rmSync(out, { recursive: true, force: true });
const P = props(), list = published(), moved = new Set((json('desk/leads.json', {}).moved || []).filter((m) => m.days >= 2).map((m) => m.job));
for (const j of list) j.moved = moved.has(j.slug);   // the desk saw the source change, two mornings running
if (!list.length) throw new Error('Nothing is published yet: press/ledger.json is empty.');

for (const f of ['site.css', 'play.js', 'table.js', 'fonts']) copy(`press/web/${f}`, `web/${f}`);
for (const name of new Set(list.map((j) => j.prop))) for (const f of ['prop.json', 'sheet.webp', 'shade.webp']) copy(`props/${name}/${f}`, `props/${name}/${f}`);
for (const j of list) copy(`media/${j.slug}`, `media/${j.slug}`);
for (const f of ['cupboard.webp', 'card.jpg']) if (fs.existsSync(at('media', f))) copy(`media/${f}`, `media/${f}`);

write('index.html', home(list, P));
write('jobs/index.html', jobsPage(list, P));
write('about/index.html', aboutPage(P));
write('404.html', lost());
for (const j of list) { write(`${j.slug}/index.html`, jobPage(j, P, list)); write(`${j.slug}/email.html`, letter(j, P[j.prop])); }

// the strip, as an icon
write('icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#fff"/><rect x="20" y="2" width="24" height="60" fill="#fff" stroke="#141412" stroke-width="4"/>${[2, 26, 50].map((y) => `<rect x="20" y="${y}" width="24" height="12" fill="#141412"/>`).join('')}</svg>`);

const when = (d) => new Date(d + 'T00:00:00+08:00').toUTCString();
write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(config.name)}</title><link>${web()}</link><description>${esc(config.line)}</description><language>en</language><atom:link href="${config.origin}/feed.xml" rel="self" type="application/rss+xml"/>
${list.slice(0, 30).map((j) => `<item><title>${esc(`${config.ask} ${j.job}?`)}</title><link>${web(j.slug)}</link><guid isPermaLink="true">${web(j.slug)}</guid><pubDate>${when(j.out)}</pubDate><description>${esc(`<p><img src="${config.origin}/media/${j.slug}/card.jpg" alt="${esc(j.short)}"></p><p>${esc(j.finding)}</p><p>${esc(j.do)}</p>`)}</description></item>`).join('\n')}
</channel></rss>
`);
const pages = [['', list[0].out], ['jobs', list[0].out], ['about'], ...list.map((j) => [j.slug, j.checked > j.out ? j.checked : j.out])];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([p, on]) => `<url><loc>${web(p)}</loc>${on ? `<lastmod>${on}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${config.origin}/sitemap.xml\n`);
write('llms.txt', `# ${config.name}\n\n> ${config.line} By ${config.author.name}.\n\nEach page is one job people hand to AI, how often it went right, who counted, and what the count leaves out.\n\n${list.map((j) => `- [${config.ask} ${j.job}?](${web(j.slug)}): ${j.finding} ${j.scale}. Counted by ${j.counted.by}, ${j.counted.on}.`).join('\n')}\n`);
write('latest.json', JSON.stringify({ jobs: list.length, latest: list[0].slug, on: list[0].out }) + '\n');
if (config.domain) write('CNAME', config.domain + '\n');
write('.nojekyll', '');

// Old addresses still lead somewhere. A page is only a stub if nothing new took its place.
const old = json('press/redirects.json', {});
for (const [from, to] of Object.entries(old)) {
  const f = from.endsWith('.html') || /\.\w+$/.test(from) ? from : `${from.replace(/\/$/, '')}/index.html`;
  if (fs.existsSync(path.join(out, f))) continue;
  const go = /^https:/.test(to) ? to : process.env.LOCAL ? `${'../'.repeat(f.split('/').length - 1) || './'}${to}` : web(to);
  write(f, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Moved</title><meta name="robots" content="noindex"><link rel="canonical" href="${/^https:/.test(to) ? to : web(to)}"><meta http-equiv="refresh" content="0; url=${go}"><p>This page has moved. <a href="${go}">Go to the new one</a>.</p></html>\n`);
}

const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`BUILT ${list.length} jobs, ${Object.keys(old).length} old addresses, ${(size(out) / 1e6).toFixed(1)} MB in ${path.relative(at('.'), out)}/. Latest: ${list[0].slug}, ${list[0].out}`);

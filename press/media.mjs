// SPDX-License-Identifier: MIT
// Makes every picture and clip for the jobs that need them, from the cut-outs. No 3D program, no image generator.
//   node press/media.mjs            only what changed
//   node press/media.mjs <slug>     one job, always
// Everything is laid out by the same file the page uses (press/web/table.js), so they cannot disagree.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { at, config, jobs, json, long, props, published, read, ROOT, STATES } from './kit.mjs';
import { browser } from './browser.mjs';

const MIME = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', webp: 'image/webp', woff2: 'font/woff2', jpg: 'image/jpeg', svg: 'image/svg+xml' };
export const serve = (root) => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  }).listen(0, () => ok({ url: `http://localhost:${s.address().port}`, close: () => s.close() }));
});
const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
const sha = (...parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 16); };

/** What the pictures depend on. If none of it changed, they are not made again. */
export const stamp = (j) => sha(JSON.stringify([j.job, j.counts, j.prop, j.table, j.cols, j.short, j.scale, credit(j), config.ask, config.name, config.author.name]), read('press/web/table.js'), read('press/web/card.html'), read('press/web/site.css').split('/* below the table')[0].split('/* a job:')[0], fs.readFileSync(at('props', j.prop, 'sheet.webp')), fs.readFileSync(at('props', j.prop, 'shade.webp')), fs.readFileSync(at('props', j.prop, 'prop.json')));
export const credit = (j) => `Counted by ${j.counted.short}, ${long(j.counted.on)}`;

/** Fetches finished pictures back from the live site, if they still match the job. Pictures never go into git. */
export async function restore(j) {
  const from = `${config.origin}/media/${j.slug}/`, get = async (f) => {
    for (const wait of [0, 1000, 4000]) {   // one lost download should not cost a whole new drawing
      await new Promise((r) => setTimeout(r, wait));
      try { const r = await fetch(from + f, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.arrayBuffer(); if (r.status === 404) return null; } catch { /* once more */ }
    }
    return null;
  };
  const p = await get('proof.json'); if (!p) return false; let proof; try { proof = JSON.parse(Buffer.from(p)); } catch { return false; } if (proof.stamp !== stamp(j) || !proof.files) return false;
  const got = await Promise.all(proof.files.map(get)); if (got.some((g) => !g)) return false;
  fs.mkdirSync(at('media', j.slug), { recursive: true }); proof.files.forEach((f, i) => fs.writeFileSync(at('media', j.slug, f), Buffer.from(got[i]))); fs.writeFileSync(at('media', j.slug, 'proof.json'), Buffer.from(p)); return true;
}

export async function make(todo) {
  const { chromium, options } = await browser(), s = await serve(ROOT), b = await chromium.launch(options);
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1400 } }), p = await ctx.newPage(), wrong = [];
  p.on('pageerror', (e) => wrong.push(e.message));
  const P = props();
  const jpg = async (f, q, w, h) => { await p.setViewportSize({ width: w, height: h }); fs.writeFileSync(f, await p.screenshot({ type: 'jpeg', quality: q, clip: { x: 0, y: 0, width: w, height: h } })); };
  const url = async (js, arg) => Buffer.from((await p.evaluate(js, arg)).split(',')[1], 'base64');
  const open = async () => { await p.goto(s.url + '/press/web/card.html'); await p.waitForFunction('window.ready'); };

  for (const j of todo) {
    const dir = at('media', j.slug), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'press-')), t0 = Date.now();
    fs.mkdirSync(dir, { recursive: true });
    const job = { ...j, ask: config.ask, credit: credit(j), name: config.name, by: config.author.name };
    // the table on its own: page, tile, keys
    await open();
    for (const [f, w] of [['table.webp', 1600], ['table-800.webp', 800]]) fs.writeFileSync(path.join(dir, f), await url(async ([j, w]) => { const { Table, loadProp } = await import('/press/web/table.js'); const c = document.createElement('canvas'); const T = new Table(c, { prop: await loadProp('/props/', j.prop), counts: j.counts, table: j.table, seed: j.slug, cols: j.cols || 10 }); T.size(w); T.draw('last'); return c.toDataURL('image/webp', .82); }, [job, w]));
    fs.writeFileSync(path.join(dir, 'tile.webp'), await url(async (j) => {
      const { Table, loadProp } = await import('/press/web/table.js'); const c = document.createElement('canvas'), cols = j.cols || 10, n = Math.min(4, Math.ceil(Object.values(j.counts).reduce((x, y) => x + y) / cols));   // a story with three rows fills its square too
      const T = new Table(c, { prop: await loadProp('/props/', j.prop), counts: j.counts, table: j.table, seed: j.slug, cols }); T.size(600 * cols / n); T.draw('last');
      const row = Math.max(0, Math.min(T.rows - n, Math.round((j.counts.good / cols) - n / 2))), d = document.createElement('canvas'); d.width = d.height = 600;
      d.getContext('2d').drawImage(c, c.width - 600, row * T.cell, 600, 600, 0, 0, 600, 600); return d.toDataURL('image/webp', .8);
    }, job));
    for (const k of STATES) {
      for (const e of ['webp', 'jpg']) fs.rmSync(path.join(dir, `${k}.${e}`), { force: true });
      if (!j.counts[k]) continue;
      for (const [e, w, q] of [['webp', 174, .85], ['jpg', 174, .88]]) fs.writeFileSync(path.join(dir, `${k}.${e}`), await url(async ([j, k, e, w, q]) => { const { Table, loadProp } = await import('/press/web/table.js'); const c = document.createElement('canvas'); const n = { good: 0, mixed: 0, bad: 0 }; n[k] = 1; const T = new Table(c, { prop: await loadProp('/props/', j.prop), counts: n, table: j.table, seed: j.slug + k, cols: 1 }); T.size(w); T.draw('last'); return c.toDataURL('image/' + (e === 'jpg' ? 'jpeg' : e), q); }, [job, k, e, w, q]));
    }
    // the cards
    await open(); const info = await p.evaluate(([j, s]) => window.setup(j, s), [job, 'tall']);
    await jpg(path.join(dir, 'card.jpg'), 90, 1080, 1350);
    // the clip: the same card, played. Question first, answer when everything has found its place
    const seq = [...Array(16).fill(0), ...Array.from({ length: info.frames }, (_, i) => i + 1), ...Array(38).fill('last')];
    let n = 0, was = null; for (const f of seq) { const name = path.join(tmp, `t${String(n++).padStart(4, '0')}.jpg`); if (f === was) { fs.copyFileSync(path.join(tmp, `t${String(n - 2).padStart(4, '0')}.jpg`), name); continue; } was = f; await p.evaluate((f) => window.frame(f), f); fs.writeFileSync(name, await p.screenshot({ type: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: 1080, height: 1350 } })); }
    for (const crf of ['25', '29', '33']) { ff('-framerate', '12', '-i', path.join(tmp, 't%04d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-r', '24', '-movflags', '+faststart', '-an', path.join(dir, 'reveal.mp4')); if (fs.statSync(path.join(dir, 'reveal.mp4')).size < 1.1e6) break; }
    // the email's moving picture. Some email programs only show the first frame, so the first frame is the answer
    await open(); const size = await p.evaluate(async (j) => { const { Table, loadProp } = await import('/press/web/table.js'); const c = document.createElement('canvas'); c.id = 'solo'; document.body.replaceChildren(c); c.style.cssText = 'position:absolute;left:0;top:0;width:auto'; window.T = new Table(c, { prop: await loadProp('/props/', j.prop), counts: j.counts, table: j.table, seed: j.slug, cols: j.cols || 10 }); window.T.size(520); return [c.width, c.height]; }, job);
    const S = await p.evaluate(() => ({ hold: T.hold, turned: T.hold + T.turn, end: T.frames })), pick = ['last', 0]; for (let f = S.hold; f <= S.turned; f += 3) pick.push(f); for (let f = S.turned + 7; f < S.end; f += 4) pick.push(f); pick.push('last');
    await p.setViewportSize({ width: size[0], height: size[1] }); pick.forEach(() => 0); let i = 0; const lines = [];
    for (const f of pick) { await p.evaluate((f) => window.T.draw(f), f); const name = path.join(tmp, `g${i}.png`); fs.writeFileSync(name, await p.screenshot({ clip: { x: 0, y: 0, width: size[0], height: size[1] } })); lines.push(`file '${name}'\nduration ${i === 0 ? 1.6 : i === 1 ? 1.2 : i === pick.length - 1 ? 4 : .16}`); i++; }
    fs.writeFileSync(path.join(tmp, 'g.txt'), lines.join('\n') + `\nfile '${path.join(tmp, `g${i - 1}.png`)}'\n`);
    ff('-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'g.txt'), '-vf', 'split[a][b];[a]palettegen=max_colors=72:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-fps_mode', 'vfr', '-loop', '0', path.join(dir, 'reveal.gif'));
    await p.setViewportSize({ width: 1600, height: 1400 }); await open(); await p.evaluate(([j, s]) => window.setup(j, s), [job, 'wide']); await jpg(path.join(dir, 'wide.jpg'), 88, 1600, 900);
    fs.writeFileSync(path.join(dir, 'proof.json'), JSON.stringify({ stamp: stamp(j), counted: info.proof.counts, mixed: info.mixed, least: info.proof.least, table: Math.round(info.proof.table * 100) / 100, files: fs.readdirSync(dir).filter((f) => f !== 'proof.json').sort() }) + '\n');
    fs.rmSync(tmp, { recursive: true });
    const kb = (f) => Math.round(fs.statSync(path.join(dir, f)).size / 1024), all = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    console.log(`MADE ${j.slug}: card ${kb('card.jpg')}, wide ${kb('wide.jpg')}, clip ${kb('reveal.mp4')}, gif ${kb('reveal.gif')}, all ${Math.round(all / 1024)} KB, counted ${JSON.stringify(info.proof.counts)}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  if (wrong.length) throw new Error('The card page reported: ' + wrong.join('; '));
  // one of everything, for the About page and for links to the site itself
  const names = Object.keys(P).sort(), key = sha(names.join(), ...names.map((n) => fs.readFileSync(at('props', n, 'sheet.webp'))), read('press/web/cupboard.html'));
  if (json('media/cupboard.json', {}).stamp !== key) {
    await p.goto(s.url + '/press/web/cupboard.html'); await p.waitForFunction('window.ready');
    fs.writeFileSync(at('media/cupboard.webp'), await url((a) => window.lay(a), { names, w: 1600, h: 1600, cols: Math.ceil(Math.sqrt(names.length)) }));
    await p.setViewportSize({ width: 1600, height: 900 }); await p.evaluate((a) => window.card(a), { names, ask: config.ask, line: config.line, by: config.author.name }); await jpg(at('media/card.jpg'), 88, 1600, 900);
    fs.writeFileSync(at('media/cupboard.json'), JSON.stringify({ stamp: key, props: names.length }) + '\n'); console.log(`MADE cupboard of ${names.length}`);
  }
  await b.close(); s.close();
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-')), all = jobs(), P = props();
  const want = only.length ? all.filter((j) => only.includes(j.slug)) : all.filter((j) => P[j.prop] && json(`media/${j.slug}/proof.json`, {}).stamp !== stamp(j));
  if (only.length && want.length !== only.length) { console.error('No such job: ' + only.filter((s) => !want.some((j) => j.slug === s)).join(', ')); process.exit(1); }
  await make(want); if (!want.length) console.log('Every picture is up to date.');
}

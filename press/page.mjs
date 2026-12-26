// SPDX-License-Identifier: MIT
// The pages. One block, the job, is used everywhere: the question, the strip, the table, what happened.
import { alt, comma, config, esc, long, say, STATES, web } from './kit.mjs';
import { FEEDS } from '../desk/feeds.mjs';

const LABEL = `Found, written and drawn by Claude, an AI. ${config.author.name} answers for it.`;
const read = (j) => (j.read ? `Found, written and drawn by Claude, an AI. Read and approved by ${esc(config.author.name)}, ${long(j.read)}.` : `Found, written and drawn by Claude, an AI. No person read it first. ${esc(config.author.name)} answers for it.`);

// The web gets whole addresses: with no closing slash, "../" would count from the wrong folder.
// LOCAL=1 builds a copy that works from any folder, for a look before it goes out.
const local = !!process.env.LOCAL, root = (deep) => (local ? (deep ? '../' : '') : `${config.origin}/`);
const front = (up) => (local ? up || './' : web());
// GitHub Pages holds the files, so they can be reached there too. Whoever lands there is sent on.
const moved = (url) => (local || /\.github\.io$/.test(new URL(config.origin).hostname) ? '' : `<script>if(/\\.github\\.io$/.test(location.hostname))location.replace('${url}'+location.search+location.hash)</script>\n`);

export function page({ title, tab = title, about, at = '', body, card, type = 'website', up = root(), head = '', cls = '' }) {
  const url = web(at), pic = web(card || 'media/card.jpg');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${at === '404.html' ? '' : moved(url)}<title>${say(tab)}</title>
<meta name="description" content="${esc(about)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(config.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${pic}">
<meta property="og:image:width" content="1600">
<meta property="og:image:height" content="900">
<meta name="twitter:card" content="summary_large_image">
<meta name="author" content="${esc(config.author.name)}">
<meta name="color-scheme" content="light only">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(config.name)}" href="${up}feed.xml">
<link rel="preload" href="${up}web/fonts/caslon-condensed.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}web/site.css">
${head}</head>
<body${cls ? ` class="${cls}"` : ''}>
<a class="skip" href="#main">Skip to the picture</a>
<main id="main">
${body}
</main>
${foot(up)}
<script type="module" src="${up}web/play.js"></script>
</body>
</html>
`;
}

const top = (up, here) => `<div class="top"><a href="${front(up)}">by ${esc(config.author.name)}</a><nav aria-label="Site">${[['jobs', 'All jobs'], ['about', 'About']].map(([h, t]) => `<a href="${up}${h}"${here === h ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`;

function foot(up) {
  const form = config.letter.form
    ? `<form class="letter" action="${esc(config.letter.form)}" method="post"><label for="email">One job at a time, by email</label><div><input id="email" type="email" name="email_address" required autocomplete="email" placeholder="you@work.com"><button>Send me the next one</button></div></form>`
    : `<p class="say">New jobs go up on <a href="${config.author.linkedin}">James’s LinkedIn</a> and in the <a href="${up}feed.xml">feed</a>.</p>`;
  return `<footer class="foot">
<div class="strip" aria-hidden="true"></div>
<div class="footed">
${form}
<div class="small"><p>${LABEL} If a number is wrong, <a href="${up}about#wrong">tell us</a> and the fix goes on the page.</p>
<p>${[['', 'Latest'], ['jobs', 'All jobs'], ['about', 'About'], ['feed.xml', 'RSS']].map(([h, t]) => `<a href="${h ? up + h : front(up)}">${t}</a>`).join(' ')} <a href="https://github.com/JamesLiuZX/linkedin-operator-notes">The code</a></p></div>
</div>
</footer>`;
}

const marks = (j) => {
  let up = 0; const out = [];
  for (const k of ['bad', 'mixed', 'good']) if (j.counts[k]) { const n = j.counts[k]; out.push(`<b class="mark${comma(n).length > 2 ? ' far' : ''}" style="top:${((1 - (up + n / 2) / j.total) * 100).toFixed(2)}%">${comma(n)}</b>`); up += n; }
  return out.join('');
};

/** first: the opening block of a page. asking: hide the answer until the reader has said what they would do. */
export function block(j, P, { first = false, asking = false, up = root(), eager = false, tail = '' } = {}) {
  const H = first ? 'h1' : 'h2', url = `${up}${j.slug}`, m = `${up}media/${j.slug}/`, table = j.table || P.table;
  const q = `<span class="ask">${say(config.ask)}</span> <span class="fill">${say(j.job)}?</span>`;
  const rows = Math.ceil(j.total / (j.cols || 10)), cols = j.cols || 10;
  const data = { prop: j.prop, counts: j.counts, table, seed: j.slug, cols };
  return `<article class="job${first ? ' first' : ''}${asking ? ' may-ask' : ''}" id="${j.slug}" data-job='${esc(JSON.stringify(data)).replace(/&quot;/g, '"')}' data-up="${up}">
<div class="head">${first ? top(up) : ''}
<${H}>${first ? q : `<a href="${url}">${q}</a>`}</${H}>
<div class="strip blank" aria-hidden="true"></div></div>
<div class="tale">
${asking ? `<div class="before"><p class="found">${say(j.look || `Here are ${comma(j.total)} tries. From outside they all look the same.`)}</p>
<div class="answer"><button type="button" data-say="yes">I’d let it</button><button type="button" data-say="no">I wouldn’t</button></div>
<button type="button" class="peek" data-say="">Just show me</button></div>` : ''}
<div class="after" aria-live="polite"><p class="found">${say(j.finding)}</p>
<ul class="key">${STATES.filter((s) => j.counts[s]).map((s) => `<li><img src="${m}${s}.webp" width="58" height="58" alt="" loading="lazy"><b>${comma(j.counts[s])}</b><span>${say(j.key[s])}</span></li>`).join('')}</ul>
<p class="do">${say(j.do)}</p>${asking ? `<p class="still" hidden></p>` : ''}</div>
<p class="meta">${say(j.scale)}. Counted by <a href="${esc(j.sources[0].url)}">${say(j.counted.short)}</a>, ${long(j.counted.on)}.${first ? '' : ` <a href="${url}">How it was counted</a>`}</p>
${j.moved ? `<p class="meta moved">The page this was counted from has changed since ${long(j.checked)}. Read it before you use this number.</p>` : ''}${first ? `<p class="meta by">${read(j)}</p>` : ''}${tail}</div>
<div class="strip up" aria-hidden="true">${marks(j)}</div>
<figure class="table" style="--ground:var(--${table});aspect-ratio:${cols}/${rows}"><img src="${m}table.webp" srcset="${m}table-800.webp 800w, ${m}table.webp 1600w" sizes="(min-width: 1000px) 65vw, 96vw" width="1600" height="${Math.round((1600 * rows) / cols)}" alt="${esc(alt(j, P))}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}></figure>
</article>`;
}

const tag = (rows) => `<dl class="tag">${rows.filter((r) => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/** Below the table on a job's own page: how it was counted, in the words of whoever counted. */
export function evidence(j, up) {
  const c = j.counted, link = (s) => `<a href="${esc(s.url)}">${say(s.title)}</a>, ${say(s.who)}${s.on ? `, ${long(s.on)}` : ''}`;
  return `<section class="proof" aria-label="How it was counted">
<div class="proof-say"><p class="big">${say(j.story)}</p><p>${say(j.catch)}</p>${j.claude ? '<p>Claude, which wrote this, is made by Anthropic. This story is about Anthropic’s work or a rival’s, so check it with that in mind.</p>' : ''}</div>
${tag([
    ['Counted by', say(c.by) + (c.sells ? ` ${say(c.sells)}` : '')],
    ['Out of', say(j.size)],
    ['Which AI', say(c.models)],
    ['In their words', j.facts.filter((f) => f.show).map((f) => `<q>${esc(f.line)}</q>`).join('<br>')],
    ['Our own sums', [...(j.sums || []), ...(j.recounts || [])].filter((x) => x.why).map((x) => say(x.why)).join('<br>')],
    ['Sources', j.sources.map(link).join('<br>')],
    ['Since then', j.noted && say(j.noted)],
    ['The count so far', (j.history || []).map((h) => `${long(h.on)}: ${h.url ? `<a href="${esc(h.url)}">${say(h.what)}</a>` : say(h.what)}`).join('<br>')],
    ['Last checked', long(j.checked)],
    ['Take the picture', `<a href="${up}media/${j.slug}/card.jpg" download>Portrait</a>, <a href="${up}media/${j.slug}/wide.jpg" download>landscape</a>, <a href="${up}media/${j.slug}/reveal.mp4" download>moving</a>. Free to use with a link back.`],
  ])}
</section>`;
}

const verdict = (j) => (j.verdict ? `<div class="verdict"><p class="say">${say(j.verdict.answer)}.</p><p>${say(j.verdict.line)}</p><p class="meta">${esc(config.author.name)}, ${long(j.verdict.on)}</p></div>` : '');

export function home(list, P) {
  const [a, ...rest] = list;
  return page({
    title: config.name, about: `${config.line} By ${config.author.name}.`, card: `media/${a.slug}/wide.jpg`,
    head: `<script>document.documentElement.className='js'</script>\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: config.name, url: web(), author: { '@type': 'Person', name: config.author.name, url: config.author.site } })}</script>\n`,
    body: block(a, P[a.prop], { first: true, asking: true, eager: true, tail: `<p class="meta more"><a href="${root()}${a.slug}">How it was counted</a></p>` }) + '\n' + rest.slice(0, 11).map((j) => block(j, P[j.prop])).join('\n'),
  });
}

export function jobPage(j, P, list) {
  const up = root(true), i = list.findIndex((x) => x.slug === j.slug), next = list[(i + 1) % list.length];
  const title = `${config.ask} ${j.job}?`;
  return page({
    title, tab: `${title} ${j.short}`, about: j.finding, at: j.slug, up, type: 'article', card: `media/${j.slug}/wide.jpg`, cls: 'one',
    head: `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: title, description: j.finding, mainEntityOfPage: web(j.slug), datePublished: j.out, dateModified: j.checked, image: web(`media/${j.slug}/card.jpg`), author: { '@type': 'Person', name: config.author.name, url: config.author.site }, isBasedOn: j.sources.map((s) => s.url) })}</script>\n`,
    body: `${block(j, P[j.prop], { first: true, up, eager: true, tail: verdict(j) + `<p class="meta more"><button type="button" data-replay>Play it again</button></p>` })}
${evidence(j, up)}
${next && next.slug !== j.slug ? `<nav class="next" aria-label="Next job">${block(next, P[next.prop], { up })}</nav>` : ''}`,
  });
}

export function jobsPage(list, P) {
  const up = root(true);
  return page({
    title: `All jobs. ${config.name}`, about: `${list.length} jobs you might hand to AI, each counted out on a table.`, at: 'jobs', up, card: 'media/card.jpg',
    body: `<div class="wall"><div class="wall-list"><div class="head">${top(up, 'jobs')}
<h1><span class="ask">${say(config.ask)}</span></h1><div class="strip blank" aria-hidden="true"></div></div>
<ol>${list.map((j) => `<li><a href="${up}${j.slug}" data-for="${j.slug}"><span class="fill">${say(j.job)}?</span> <span class="read">${say(j.short)}</span></a></li>`).join('')}</ol></div>
<div class="strip up" aria-hidden="true"></div>
<div class="tiles">${list.map((j) => `<a href="${up}${j.slug}" id="t-${j.slug}" tabindex="-1" aria-hidden="true"><img src="${up}media/${j.slug}/tile.webp" width="600" height="600" alt="" loading="lazy"></a>`).join('')}<p>The next one goes here.</p></div></div>`,
  });
}

export function aboutPage(P) {
  const up = root(true);
  return page({
    title: `About. ${config.name}`, about: config.line, at: 'about', up, card: 'media/card.jpg',
    body: `<div class="job first about"><div class="head">${top(up, 'about')}
<h1><span class="ask">Who counts,</span> <span class="fill">and how?</span></h1><div class="strip blank" aria-hidden="true"></div></div>
<div class="tale">
<p class="found">Every claim about AI ends at one question: would you let it do the job? This site takes one job at a time, finds whoever counted, and lays the tries out on a table.</p>
<p>What went wrong is broken, burnt or spilt, so you see the answer before you read a word. The line under each picture says what one thing stands for, and who counted.</p>
<h2 id="who">${esc(config.author.name)}</h2>
<p>A product owner in Singapore, whose working day is this question: what may software do without asking first? This is a personal project. It does not speak for any employer. <a href="${config.author.site}">${new URL(config.author.site).hostname}</a>, <a href="${config.author.linkedin}">LinkedIn</a>.</p>
<h2 id="made">How it is made</h2>
<p>Every morning a small program reads ${FEEDS.length} feeds, opens the pages people point at and lists every count it finds. Claude, an AI made by Anthropic, picks one, writes the words and says what goes on the table. The things on it are modelled in Blender, one by one. No picture here comes from an image generator.</p>
<p>Then plain code opens the source again, checks each number against it word for word, draws the table and counts what can be seen in the finished picture. If anything does not fit, nothing goes out. ${esc(config.author.name)} answers for all of it.</p>
<h2 id="rules">What a number must pass</h2>
<ul class="rules"><li>It comes from whoever did the counting. A news story about it does not count.</li><li>The page says how many were counted, by whom, when, and what they sell.</li><li>Every page we counted from is opened again each morning. If its numbers move, the page here says so.</li><li>We print the best reasons to doubt it.</li><li>No share prices, no coins, no medicine, no politics, no accusations against a person.</li></ul>
<h2 id="wrong">When we are wrong</h2>
<p>Tell us on <a href="https://github.com/JamesLiuZX/linkedin-operator-notes/issues">the issues page</a> or in a <a href="${config.author.linkedin}">message to James</a>. The page is fixed, and it says what changed and when.</p>
<h2 id="use">Use it</h2>
<p>Take any picture for your own slides, with a link back. The code is <a href="https://github.com/JamesLiuZX/linkedin-operator-notes">open</a>, props included.</p>
</div>
<div class="strip up" aria-hidden="true"></div>
<figure class="table" style="--ground:var(--chalk)"><img src="${up}media/cupboard.webp" width="1600" height="1600" alt="${esc(`One of everything in the cupboard, on one table: ${Object.values(P).map((p) => p.one).join(', ')}.`)}"></figure></div>`,
  });
}

export const lost = () => page({
  title: `Not on the table. ${config.name}`, about: 'That page is not here.', at: '404.html', cls: 'plain',
  body: `<div class="alone"><h1><span class="ask">Would you let AI</span> <span class="fill">find this page?</span></h1><div class="strip blank" aria-hidden="true"></div><p class="found">It is not here. <a href="${front('')}">Here is the latest job</a>.</p></div>`,
});
export { LABEL };

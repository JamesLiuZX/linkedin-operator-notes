// hub/lib/pages-plays.mjs
//
// The playbook: the product management craft under the workflows. Each play is
// one thing a good product manager knows how to do (read a retention curve,
// size a test, price a plan), written as a page with a tool that does the
// arithmetic on a worked case or on the reader's own data.
//
// Content lives in hub/content/plays/<slug>/ (meta.json, page.md, data/).
// Tools live in hub/src/js/plays/<tool>.js and are bundled one per page.

import { SITE, CASES } from "../site.config.mjs";
import { esc, hl, ICON } from "./html.mjs";
import { subscribe } from "./partials.mjs";

/** The three parts of the playbook, in reading order. */
export const PARTS = [
  { id: "know", n: "A", title: "Know where you stand", blurb: "Strategy, the metric that sums up the product, and what customers actually do." },
  { id: "grow", n: "B", title: "Grow", blurb: "Activation, retention, the loop that brings people in, and the price they pay." },
  { id: "prove", n: "C", title: "Prove it", blurb: "Rank the work honestly, test it so the result can be trusted, and clear it with risk." },
];

const partOf = (id) => PARTS.find((p) => p.id === id) || PARTS[0];
const caseLabel = (id) => CASES.find((c) => c.id === id)?.company || id;
const nn = (n) => String(n).padStart(2, "0");

/**
 * Each play's mark: a small drawing of what its tool shows. Lines use
 * currentColor; the accent uses the play's colour. No words: the marks are
 * also drawn at thumbnail size, where words turn into smudges.
 */
export const GLYPH = {
  "retention-curve": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-grid" d="M8 64h104M8 44h104M8 24h104"/><path class="g-soft" d="M10 8C26 40 40 50 60 53s34 2 50 2"/><path class="g-c" d="M10 8C24 30 36 38 56 40s36 0 54 0"/><circle class="g-dot" cx="110" cy="40" r="3.4"/></svg>',
  "aha-moment": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-grid" d="M8 64h104"/><rect class="g-soft-f" x="18" y="40" width="22" height="24" rx="3"/><rect class="g-c-f" x="46" y="12" width="22" height="52" rx="3"/><path class="g-ink" d="M82 22l8 8 16-18"/></svg>',
  "growth-loop": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-c" d="M60 10a26 26 0 1 1-25 33"/><path class="g-c" d="M30 38l5 6 6-5"/><circle class="g-dot" cx="60" cy="10" r="3.4"/><circle class="g-soft-f" cx="86" cy="36" r="4"/><circle class="g-soft-f" cx="60" cy="62" r="4"/><circle class="g-soft-f" cx="34" cy="36" r="4"/></svg>',
  "price-range": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-grid" d="M8 64h104"/><path class="g-soft" d="M10 10C40 14 54 50 110 62"/><path class="g-c" d="M10 62C50 56 70 20 110 12"/><path class="g-ink dash" d="M58 8v58"/><circle class="g-dot" cx="58" cy="37" r="3.4"/></svg>',
  "metric-tree": '<svg viewBox="0 0 120 72" aria-hidden="true"><rect class="g-c-f" x="44" y="6" width="32" height="14" rx="4"/><path class="g-ink" d="M60 20v8M24 28h72M24 28v8M60 28v8M96 28v8"/><rect class="g-soft-f" x="10" y="36" width="28" height="12" rx="4"/><rect class="g-soft-f" x="46" y="36" width="28" height="12" rx="4"/><rect class="g-soft-f" x="82" y="36" width="28" height="12" rx="4"/><path class="g-ink" d="M24 48v6M14 54h20M14 54v6M34 54v6"/><rect class="g-soft-f" x="6" y="60" width="16" height="8" rx="3"/><rect class="g-soft-f" x="26" y="60" width="16" height="8" rx="3"/></svg>',
  "backlog-ranking": '<svg viewBox="0 0 120 72" aria-hidden="true"><rect class="g-c-f" x="10" y="8" width="84" height="10" rx="3"/><rect class="g-soft-f" x="10" y="24" width="64" height="10" rx="3"/><rect class="g-soft-f" x="10" y="40" width="46" height="10" rx="3"/><rect class="g-soft-f" x="10" y="56" width="30" height="10" rx="3"/><path class="g-ink" d="M104 10v52M100 58l4 5 4-5"/></svg>',
  "test-plan": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-grid" d="M6 62h108"/><path class="g-soft" d="M8 62C24 62 30 14 44 14s20 48 36 48"/><path class="g-c" d="M40 62C56 62 62 14 76 14s20 48 36 48"/><path class="g-ink dash" d="M60 6v58"/></svg>',
  "interview-questions": '<svg viewBox="0 0 120 72" aria-hidden="true"><rect class="g-soft-f" x="8" y="8" width="62" height="20" rx="8"/><path class="g-bad" d="M14 18h50"/><rect class="g-c-f" x="44" y="38" width="68" height="22" rx="8"/><path class="g-ink-w" d="M52 46h40M52 52h28"/></svg>',
  "strategy-page": '<svg viewBox="0 0 120 72" aria-hidden="true"><rect class="g-soft-f" x="14" y="6" width="92" height="60" rx="6"/><rect class="g-c-f" x="22" y="14" width="40" height="6" rx="3"/><path class="g-ink" d="M22 28h76M22 36h60M22 44h70"/><path class="g-bad" d="M22 56h30"/><path class="g-ink" d="M84 50l6 6 12-12"/></svg>',
  "ai-risk-tier": '<svg viewBox="0 0 120 72" aria-hidden="true"><path class="g-grid" d="M70 64h42"/><path class="g-soft-f" d="M36 6l22 8v18c0 15-9 27-22 33C23 59 14 47 14 32V14z"/><path class="g-c" d="M36 6l22 8v18c0 15-9 27-22 33C23 59 14 47 14 32V14z"/><path class="g-ink" d="M27 35l6 6 12-13"/><rect class="g-soft-f" x="72" y="48" width="10" height="16" rx="2.5"/><rect class="g-soft-f" x="87" y="34" width="10" height="30" rx="2.5"/><rect class="g-c-f" x="102" y="16" width="10" height="48" rx="2.5"/></svg>',
};

export const glyph = (p) => GLYPH[p.glyph || p.slug] || GLYPH["strategy-page"];

/** The share card a play's page names as its og:image, or the playbook's own while the play's is not drawn yet. */
const ogOf = (ctx, p) => (ctx.exists?.(`hub/static/hub/og/play-${p.slug}.png`) ? `/hub/og/play-${p.slug}.png` : "/hub/og/playbook.png");

/**
 * Days since a play went up, from ctx.playLaunched ({ slug: "YYYY-MM-DD" },
 * the ticked lines of ideas/play-bank.md, when the build provides it).
 */
const ageOf = (ctx, slug) => {
  const on = ctx.playLaunched?.[slug];
  if (!on || !ctx.built) return null;
  const days = (Date.parse(`${ctx.built}T00:00:00Z`) - Date.parse(`${on}T00:00:00Z`)) / 864e5;
  return Number.isFinite(days) && days >= 0 ? days : null;
};
/** "New" for a play up for a week or so, unless every play is that new and the mark would say nothing. */
const NEW_DAYS = 8;
const isNew = (ctx, p) => {
  const fresh = (slug) => {
    const a = ageOf(ctx, slug);
    return a != null && a <= NEW_DAYS;
  };
  return fresh(p.slug) && !(ctx.plays || []).every((x) => fresh(x.slug));
};

/** One play as a card for the index and the home page. */
export function playCard(ctx, p, i = 0) {
  return `
  <a class="playcard rise" style="--i:${i % 3}" href="${ctx.url(`/playbook/${p.slug}/`)}" data-wf="${esc(p.color || "")}">
    <span class="playcard-top"><span class="playcard-n">Play ${nn(p.order)}${isNew(ctx, p) ? '<b class="playcard-new">New</b>' : ""}</span><span class="playcard-d">${esc(p.domain)}</span></span>
    <span class="playcard-g">${glyph(p)}</span>
    <span class="playcard-t">${esc(p.title)}</span>
    <span class="playcard-p">${esc(p.promise)}</span>
    <span class="playcard-meta"><span>${esc(p.toolName || "Tool")}</span><span>${esc(p.minutes)} min</span></span>
  </a>`;
}

function playbookIndex(ctx) {
  const plays = ctx.plays;
  const body = `
  <header class="pb-head wrap">
    <span class="label">The playbook</span>
    <h1 class="pb-h">${hl(`${plays.length} plays from the product manager's craft. *Each one comes with a working tool.*`)}</h1>
    <p class="pb-sub">Strategy, metrics, activation, retention, growth loops, pricing, prioritisation, testing and AI risk. Each play is the idea in plain words, the steps to run it this week, the mistakes people make, and a tool that works through a worked case or your own data.</p>
    <p class="pb-next">A new play goes up every Thursday.${ctx.playNext ? ` Next: <b>${esc(ctx.playNext)}</b>.` : ""}</p>
    <div class="pb-how">
      <div><b>1</b><span>Open a play and start from a worked case</span></div>
      <div><b>2</b><span>Paste your own numbers, or a spreadsheet</span></div>
      <div><b>3</b><span>Copy the result or a link to it, then hand it to a workflow</span></div>
    </div>
  </header>
  ${PARTS.map((part) => {
    const items = plays.filter((p) => p.part === part.id);
    if (!items.length) return "";
    return `
  <section class="section wrap pb-part" id="${part.id}" aria-labelledby="part-${part.id}">
    <div class="pb-part-head"><span class="pb-part-n">${part.n}</span><div><h2 id="part-${part.id}">${esc(part.title)}</h2><p>${esc(part.blurb)}</p></div></div>
    <div class="playcards">${items.map((p, i) => playCard(ctx, p, i)).join("")}</div>
  </section>`;
  }).join("")}
  <section class="section wrap">${subscribe(ctx, { compact: true })}</section>`;

  return {
    path: "/playbook/",
    title: "The playbook",
    description: `${plays.length} plays from the product manager's craft, from strategy to pricing to test design. Each has a free tool that does the arithmetic on a worked case or your own data.`,
    body,
    active: "/playbook/",
    priority: "0.95",
    ogImage: "/hub/og/playbook.png",
  };
}

/** The sections of a play page, in order. Missing sections are skipped. */
const ORDER = ["The idea", "Run it this week", "What good looks like", "The mistakes", "Do it with AI", "Sources"];

/** What a search engine or an answer engine reads about a play: an article, by a person. */
function playLd(ctx, p, ogImage) {
  const author = { "@type": "Person", name: SITE.author.name, url: SITE.author.url, sameAs: [SITE.author.linkedin] };
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: p.title,
    description: p.promise,
    url: ctx.abs(`/playbook/${p.slug}/`),
    image: ctx.abs(ogImage),
    ...(ctx.playLaunched?.[p.slug] ? { datePublished: ctx.playLaunched[p.slug] } : {}),
    dateModified: ctx.built,
    isAccessibleForFree: true,
    author,
    publisher: author,
  };
  return `<script type="application/ld+json">${JSON.stringify(ld).replaceAll("<", "\\u003c")}</script>`;
}

function playPage(ctx, p, all) {
  const part = partOf(p.part);
  const i = all.indexOf(p);
  const prev = all[i - 1];
  const next = all[i + 1];
  const cases = Object.keys(p.data || {});
  const hands = (p.hands || []).map((slug) => ctx.workflow(slug)).filter(Boolean);
  const bySection = new Map(p.sections.map((s) => [s.title, s]));
  const extra = p.sections.filter((s) => !ORDER.includes(s.title));
  const ordered = [...ORDER.map((t) => bySection.get(t)).filter(Boolean), ...extra];
  const toc = ordered.map((s) => `<a href="#${s.id}">${esc(s.title)}</a>`).join("");
  const ogImage = ogOf(ctx, p);
  const payload = JSON.stringify(
    Object.fromEntries(
      Object.entries(p.data || {}).map(([id, d]) => [id, { label: d.label || caseLabel(id), brief: d.brief || "", text: d.text || "", controls: d.controls || null }])
    )
  ).replaceAll("<", "\\u003c");

  // Right under the result, where the reader is most willing: the toolkit, a
  // share, and where to take the result next. Copying the result and a link to
  // it are the workbench's own (hub/src/js/plays/_lib.js).
  const share = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(ctx.abs(`/playbook/${p.slug}/`))}`;
  const goTo = [
    hands[0]
      ? `<a class="pb-take-go is-wf" href="${ctx.url(`/workflows/${hands[0].slug}/`)}" data-wf="${esc(hands[0].slug)}"><span>Hand the result to</span><b>${esc(hands[0].title)}</b>${ICON.arrow}</a>`
      : "",
    next
      ? `<a class="pb-take-go" href="${ctx.url(`/playbook/${next.slug}/`)}"><span>Next play</span><b>${esc(next.title)}</b>${ICON.arrow}</a>`
      : `<a class="pb-take-go" href="${ctx.url("/playbook/")}"><span>Back to</span><b>All ${all.length} plays</b>${ICON.arrow}</a>`,
  ].join("");
  const take = `
      <div class="pb-take">
        <div class="pb-take-kit">
          <p><b>Take it with you.</b> ${p.template ? "The blank template, the checklist and the prompt for this play" : "The checklist and the prompt for this play"}, with all ${all.length} plays, in one free download.</p>
          <div class="pb-take-btns">
            <a class="btn" href="${ctx.url("/toolkit/")}" data-goatcounter-click="toolkit-from-tool-${esc(p.slug)}">${ICON.download}Get the free toolkit</a>
            <a class="arrow-link" href="${esc(share)}" target="_blank" rel="noopener" data-goatcounter-click="share-${esc(p.slug)}">${ICON.linkedin}Share the play on LinkedIn</a>
          </div>
        </div>
        <nav class="pb-take-next" aria-label="Where to take the result">${goTo}</nav>
      </div>`;

  const tool = `
    <section class="wrap pb-tool" id="tool" aria-label="${esc(p.toolName || "The tool")}">
      <div class="pb-tool-head">
        <span class="label">${esc(p.toolName || "The tool")}</span>
        <p>${esc(p.toolLine || "Start from a worked case, or switch to your data.")}</p>
      </div>
      <div class="pb-bench" data-play-tool="${esc(p.tool)}">
        <noscript><p class="pb-noscript">This tool runs in your browser and needs JavaScript. Everything else on the page reads without it.</p></noscript>
      </div>
      <script type="application/json" data-play-data>${payload}</script>
      ${take}
    </section>`;

  const benchmarks = (p.benchmarks || []).length
    ? `<div class="pb-bench-facts">${p.benchmarks
        .map((b) => `<figure><b>${esc(b.n)}</b><figcaption>${esc(b.text)} <a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.source)}</a></figcaption></figure>`)
        .join("")}</div>`
    : "";

  const sectionHtml = ordered
    .map((s) => {
      const isBench = s.title === "What good looks like";
      const isAi = s.title === "Do it with AI";
      return `
      <section class="pb-sec${isAi ? " is-ai" : ""}" id="${s.id}">
        <h2>${esc(s.title)}</h2>
        ${isBench ? benchmarks : ""}
        <div class="prose">${ctx.md(s.body)}</div>
        ${
          isAi && hands.length
            ? `<div class="pb-hands">${hands
                .map(
                  (w) => `<a class="pb-hand" data-wf="${esc(w.slug)}" href="${ctx.url(`/workflows/${w.slug}/`)}"><span>Next workflow</span><b>${esc(w.title)}</b><small>${esc(w.promise)}</small>${ICON.arrow}</a>`
                )
                .join("")}</div>`
            : ""
        }
      </section>`;
    })
    .join("");

  const body = `
  <article class="play" data-wf="${esc(p.color || "")}">
    <header class="play-head wrap">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="${ctx.url("/playbook/")}">Playbook</a><span>/</span><span>${esc(part.title)}</span></nav>
      <div class="play-head-in">
        <div>
          <p class="play-kicker"><span>Play ${nn(p.order)}</span>${esc(p.domain)}</p>
          <h1 class="play-h">${hl(p.headline || p.title)}</h1>
          <p class="play-sub">${esc(p.promise)}</p>
          <ul class="play-facts">
            <li><span>Time</span><b>${esc(p.minutes)} minutes</b></li>
            <li><span>Worked on</span><b>${cases.map((id) => p.data[id]?.label || caseLabel(id)).join(", ") || "your data"}</b></li>
            <li class="is-wide"><span>You need</span><b>${esc(p.needs)}</b></li>
          </ul>
          <div class="play-cta">
            <a class="btn" href="#tool">Open the tool ${ICON.arrow}</a>
            ${p.template ? `<a class="btn ghost" href="${ctx.url(`/playbook/${p.slug}/${p.template.name}`)}" download data-goatcounter-click="template-${esc(p.slug)}">${ICON.download}The template</a>` : ""}
          </div>
        </div>
        <div class="play-glyph" aria-hidden="true">${glyph(p)}</div>
      </div>
    </header>
    ${tool}
    <div class="wrap play-body">
      <aside class="play-rail"><nav class="rail-toc" aria-label="On this page">${toc}</nav></aside>
      <div class="play-main">${sectionHtml}</div>
    </div>
    <nav class="wrap play-pager" aria-label="More plays">
      ${prev ? `<a href="${ctx.url(`/playbook/${prev.slug}/`)}"><span>Previous play</span><b>${esc(prev.title)}</b></a>` : "<span></span>"}
      ${next ? `<a class="is-next" href="${ctx.url(`/playbook/${next.slug}/`)}"><span>Next play</span><b>${esc(next.title)}</b></a>` : `<a class="is-next" href="${ctx.url("/workflows/")}"><span>Then</span><b>Hand it to an AI workflow</b></a>`}
    </nav>
  </article>
  <section class="section wrap">${subscribe(ctx, { compact: true })}</section>`;

  return {
    path: `/playbook/${p.slug}/`,
    // A play can carry a title for search (seoTitle) without changing its heading.
    title: p.seoTitle || p.title,
    description: `${p.promise} A free ${String(p.toolName || "tool").toLowerCase()}, worked on a case, with the steps, the benchmarks and the mistakes.`,
    body,
    active: "/playbook/",
    priority: "0.85",
    type: "article",
    ogImage,
    head: playLd(ctx, p, ogImage),
    scripts: [ctx.assets.plays?.[p.tool]],
  };
}

/** A mailto that lets a reader on a phone send the download to themselves, for a laptop later. */
const emailSelf = (ctx) =>
  `mailto:?subject=${encodeURIComponent("The free PM toolkit")}&body=${encodeURIComponent(
    `Download it on a laptop: ${ctx.abs("/playbook/pm-toolkit.zip")}\n\nThe plays and their tools: ${ctx.abs("/playbook/")}`
  )}`;

/** The play whose checklist /toolkit/ shows as a sample, as the zip holds it. */
function samplePlay(ctx) {
  const has = (p) => p?.sections?.some((s) => s.title === "Run it this week" && s.body.trim());
  const pick = ctx.plays.find((p) => p.slug === "test-plan");
  return has(pick) ? pick : ctx.plays.find(has) || null;
}

/** The maker, in one line. A photo once hub/static/hub/author.jpg exists, else the initials. */
function maker(ctx) {
  const photo = ctx.exists?.("hub/static/hub/author.jpg");
  return `
  <div class="tk-maker">
    ${photo ? `<img class="tk-maker-mark" src="${ctx.url("/hub/author.jpg")}" alt="${esc(SITE.author.name)}" width="96" height="96" loading="lazy">` : `<span class="tk-maker-mark" aria-hidden="true">JL</span>`}
    <p>Made by <a href="${ctx.url("/about/")}">${esc(SITE.author.name)}</a>, a trading and AI product manager in Singapore. The worked cases are invented companies, so nothing here comes from an employer.</p>
    <a class="btn ghost" href="${esc(SITE.author.linkedin)}" target="_blank" rel="noopener" data-goatcounter-click="linkedin-follow-toolkit-maker">${ICON.linkedin}Follow on LinkedIn</a>
  </div>`;
}

/**
 * The lead magnet's own page: what is in the toolkit, a real file from it, and
 * the one way to get it. LinkedIn posts link here from their first comment.
 */
function toolkitPage(ctx) {
  const plays = ctx.plays;
  const flows = ctx.workflows.filter((w) => w.status !== "planned");
  const withTemplate = plays.filter((p) => p.template).length;
  const w = SITE.weekly;
  const get = w.formAction
    ? `<form class="tk-form" action="${esc(w.formAction)}" method="post" target="_blank">
        <label class="sr" for="tk-email">Email address</label>
        <input id="tk-email" type="email" name="${esc(w.formEmailField)}" placeholder="you@work.com" autocomplete="email" required>
        <button class="btn" type="submit">${ICON.download}Send me the toolkit</button>
      </form>
      <p class="tk-fine">It arrives in your inbox in a minute, with one new play every Tuesday after it. Unsubscribe in one click.</p>`
    : `<div class="tk-get">
        <a class="btn" href="${ctx.url("/toolkit/thanks/")}" data-goatcounter-click="toolkit-download">${ICON.download}Download the toolkit</a>
        <a class="btn ghost" href="${esc(SITE.author.linkedin)}" target="_blank" rel="noopener" data-goatcounter-click="linkedin-follow-toolkit">${ICON.linkedin}Follow for the next play</a>
      </div>
      <p class="tk-fine">One .zip of plain CSV and Markdown files. No sign-up. A new play is added every Thursday. On a phone? <a href="${esc(emailSelf(ctx))}" data-goatcounter-click="toolkit-email-self">Email yourself the link</a> for later.</p>`;

  const sample = samplePlay(ctx);
  const steps = sample?.sections.find((s) => s.title === "Run it this week");
  const peek = sample
    ? `<figure class="tk-peek">
        <figcaption><b>pm-toolkit/${nn(sample.order)}-${esc(sample.slug)}/README.md</b><span>One of the ${plays.length} checklists, as it opens</span></figcaption>
        <div class="tk-peek-sheet" aria-label="The start of the checklist for ${esc(sample.title)}">
          <p class="tk-peek-h">Play ${nn(sample.order)}: ${esc(sample.title)}</p>
          <p class="tk-peek-p">${esc(sample.promise)}</p>
          <p class="tk-peek-h2">Run it this week</p>
          <div class="prose">${ctx.md(steps.body)}</div>
        </div>
      </figure>`
    : "";

  const body = `
  <section class="tk wrap">
    <div class="tk-in">
      <div class="tk-copy">
        <span class="label">The PM toolkit · free · ${plays.length} ${plays.length === 1 ? "play" : "plays"} · ${flows.length} AI skills</span>
        <h1 class="tk-h">${hl("Run every play on *your own numbers.*")}</h1>
        <p class="tk-sub">A one-page checklist for each of the ${plays.length} plays, a blank template for each of the ${withTemplate} tools that read pasted data, the prompt that turns each result into a document, and the ${flows.length} AI skills that draft PRDs, prototypes, synthesis and test readouts. Plain CSV and Markdown, so it opens in a spreadsheet, a doc or an agent.</p>
        ${get}
      </div>
      <div class="tk-stack" aria-hidden="true">
        ${plays
          .slice(0, 5)
          .map((p, i) => `<span class="tk-card" data-wf="${esc(p.color || "")}" style="--k:${i}"><small>Play ${nn(p.order)}</small><b>${esc(p.short || p.title)}</b>${glyph(p)}</span>`)
          .join("")}
      </div>
    </div>
  </section>

  <section class="section wrap" aria-labelledby="tk-in-h">
    <div class="section-head"><div><span class="label">What is inside</span><h2 id="tk-in-h">One folder per play, one per skill.</h2></div></div>
    <div class="tk-inside">
      ${peek}
      <div class="tk-grid">
        ${plays
          .map(
            (p) => `<a class="tk-item" href="${ctx.url(`/playbook/${p.slug}/`)}" data-wf="${esc(p.color || "")}"><span class="tk-item-g">${glyph(p)}</span><span><small>Play ${nn(p.order)} · ${esc(p.domain)}</small><b>${esc(p.title)}</b><em>${p.template ? "Template, checklist and prompt" : "Checklist and prompt"}</em></span></a>`
          )
          .join("")}
        ${flows
          .map(
            (f) => `<a class="tk-item is-skill" href="${ctx.url(`/workflows/${f.slug}/`)}" data-wf="${esc(f.slug)}"><span class="tk-item-g tk-skill-mark">${esc(String(f.order || "").padStart(2, "0"))}</span><span><small>AI skill · ${esc(f.skill)}</small><b>${esc(f.title)}</b><em>SKILL.md, checker script, template and a worked example</em></span></a>`
          )
          .join("")}
      </div>
    </div>
  </section>

  <section class="section wrap" aria-labelledby="tk-how-h">
    <div class="tk-how">
      <h2 id="tk-how-h">How people use it</h2>
      <ol>
        <li><b>Open the play for this week's problem.</b> Each folder's checklist is one page: the steps, the mistakes, and the prompt.</li>
        <li><b>Fill the template with your numbers</b> in a spreadsheet, then paste it into the play's tool on this site. It runs in your browser.</li>
        <li><b>Hand the result to an AI agent</b> with the prompt in the folder, or install the skills and ask for the workflow by name.</li>
      </ol>
    </div>
  </section>

  <section class="section wrap" aria-labelledby="tk-faq-h">
    <h2 id="tk-faq-h" class="tk-faq-h">Questions</h2>
    <div class="tk-faq">
      <details><summary>Is it really free?</summary><p>Yes. The skills are MIT licensed and the templates are yours to use at work. There is no paid tier hiding behind this page.</p></details>
      <details><summary>Do I need an AI agent?</summary><p>No. The templates open in any spreadsheet and the tools run on this site in your browser. The prompts work in any chat assistant. The skills need an agent such as Claude Code, the Claude app, Cursor, Codex or Gemini CLI.</p></details>
      <details><summary>Does my data go anywhere?</summary><p>No. Every tool on this site runs in your browser, and nothing you paste is sent to a server or a model. A link to a result holds only the case and the settings, never pasted data.</p></details>
      <details><summary>Where do the benchmarks come from?</summary><p>Each one links to its public source on the play's page, with the year and whether it was a survey or a company's own report. The worked cases are invented companies with invented numbers.</p></details>
    </div>
    ${maker(ctx)}
  </section>
  <section class="section wrap">${subscribe(ctx, { compact: true, id: "tk-sub", self: true })}</section>`;
  return {
    path: "/toolkit/",
    title: "The free PM toolkit",
    description: `Every template, checklist, prompt and agent skill from the ${SITE.name} in one free download: ${plays.length} plays and ${flows.length} AI skills for product managers.`,
    body,
    active: "/toolkit/",
    priority: "0.95",
    ogImage: "/hub/og/toolkit.png",
  };
}

/**
 * Where "Download the toolkit" lands: the zip starts on its own, and the page
 * offers the next step while it does. Not in the sitemap.
 */
function toolkitThanks(ctx) {
  const zip = ctx.url("/playbook/pm-toolkit.zip");
  const named = ["retention-curve", "backlog-ranking", "test-plan"].map((s) => ctx.plays.find((p) => p.slug === s)).filter(Boolean);
  const picks = named.length === 3 ? named : ctx.plays.slice(0, 3);
  const body = `
  <section class="tk tk-thanks wrap">
    <span class="label">Your toolkit is downloading</span>
    <h1 class="tk-h">${hl("Now pick *one play* for this week.")}</h1>
    <p class="tk-sub">If the download did not start, <a href="${zip}" download data-goatcounter-click="toolkit-download-again">download it here</a>. Open README.md first: it lists every play and what each folder holds. On a phone? <a href="${esc(emailSelf(ctx))}" data-goatcounter-click="toolkit-email-self-thanks">Email yourself the link</a> and open it on a laptop.</p>
    <div class="playcards tk-picks">${picks.map((p, i) => playCard(ctx, p, i)).join("")}</div>
    <p class="tk-all"><a class="arrow-link" href="${ctx.url("/playbook/")}">All ${ctx.plays.length} plays ${ICON.arrow}</a></p>
  </section>
  <section class="section wrap">${subscribe(ctx, { compact: true, id: "thanks-sub", self: true })}</section>`;
  return {
    path: "/toolkit/thanks/",
    title: "Your toolkit",
    description: "The free PM toolkit is downloading. Pick one play for this week.",
    body,
    active: "/toolkit/",
    noindex: true,
    ogImage: "/hub/og/toolkit.png",
    head: `<meta http-equiv="refresh" content="1;url=${esc(zip)}">`,
  };
}

export function pages(ctx) {
  if (!ctx.plays?.length) return [];
  return [playbookIndex(ctx), toolkitPage(ctx), toolkitThanks(ctx), ...ctx.plays.map((p) => playPage(ctx, p, ctx.plays))];
}

/** Files the playbook adds beside its pages: each template, and the toolkit zip. */
export function files(ctx) {
  const out = [];
  for (const p of ctx.plays || []) {
    if (p.template) out.push({ path: `/playbook/${p.slug}/${p.template.name}`, contents: p.template.text + "\n" });
  }
  return out;
}

/** Search entries for the command palette. */
export function searchEntries(ctx) {
  return (ctx.plays || []).map((p) => ({ title: p.title, kind: "Play", url: ctx.url(`/playbook/${p.slug}/`), text: `${p.domain} ${p.promise}` }));
}

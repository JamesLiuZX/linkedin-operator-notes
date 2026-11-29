# PLAYBOOK.md: one new play a week

The scheduled task "Playbook: a new play (Thursdays)" runs this file in a cloud
session. One run adds one play to the playbook (`/playbook/` on the site), with
its tool, its tests, three worked cases, its share card and its LinkedIn post.
James asked for the site to grow "automated for me" on 2026-11-29.

If a play was already added today (a folder under `hub/content/plays/` whose
first commit is dated today), stop: another run made it.

## What a play is

One piece of the product manager's craft (the kind of thing Reforge programs
teach), written as a page with a tool that does its arithmetic in the browser,
on a worked case or the reader's own data. The bar: a senior PM bookmarks it
and sends it to their team. Practical, specific, correct, honest.

The reference plays are `hub/content/plays/test-plan/` (numbers-only tool) and
any play whose tool takes pasted CSV (for example `retention-curve`). Copy their
shape exactly. `scripts/plays-check.mjs` is the contract and it is strict.

## 1. Choose the play

Take the first unchecked entry in `ideas/play-bank.md`. If it cannot be done
well in one run (it needs data nobody can invent honestly, or a source you
cannot find), mark it `[skip: reason]` and take the next. Never re-plan the
bank's order; that is James's call.

## 2. Research before writing

- Use WebSearch first; WebFetch only URLs a search returned or a fetched page
  linked. Never hand-type a URL into WebFetch.
- Find the framework's public originator and 2 to 4 benchmark figures with
  their exact wording, year, and whether each is a survey, a company's own
  report or a heuristic. Public sources only. Never reproduce paid course
  material (Reforge, Maven or similar) word for word: explain ideas in your own
  words and credit them.
- Add what you used to `research/playbook-sources.md`, and every figure the
  page prints to the "Playbook receipts" table in `research/SOURCES.md`.

## 3. Build it (the contract)

Files, all new, for slug `<slug>`:

1. `hub/src/js/plays/<slug>.js`: exports `compute`, `parse`, `run(d)` and
   `mount(root)`, built on `hub/src/js/plays/_lib.js` (`mountWorkbench` and the
   chart, stat, verdict and notes helpers). `run(d)` must work in Node.
2. `hub/src/js/plays/<slug>.test.mjs`: at least 6 tests that pin the maths to
   values worked out by hand or to a published worked example, plus edge cases.
3. `hub/content/plays/<slug>/meta.json`: `order` (next free number), `part`
   (`know`, `grow` or `prove`), `domain`, `title`, `headline` (one `*phrase*`
   for the highlighter), `promise`, `minutes`, `needs`, `tool`, `toolName`,
   `toolLine`, `glyph`, `color` (a workflow id: the workflow the play hands its
   result to), `hands`, `cases` (tangelo, larkspur, vireo; each with `label`,
   `brief` and either `controls` or a `data/<case>.csv`), `template` (the
   blank file for the toolkit: a CSV for tools that take a table, a Markdown
   worksheet for the rest), and `benchmarks` (2 to 4, each
   `{ n, text, source, url }`, from step 2 only). Use the site's three cases
   unless the method cannot apply to them; then invent three cases inside one
   invented company that fits, as `ai-risk-tier` does with Brindle, a bank,
   and say why in the first case's brief.
4. `hub/content/plays/<slug>/page.md` with `## The idea`, `## Run it this week`,
   `## What good looks like`, `## The mistakes`, `## Do it with AI`, `## Sources`.
5. `hub/content/plays/<slug>/data/`: deterministic fictional example data
   (seeded generator, not committed; commit only its output, under 60 KB each)
   that teaches something real in each case, and the template.
6. A drawing for the card: add an entry to `GLYPH` in `hub/lib/pages-plays.mjs`
   (120 by 72 viewBox, the `g-*` classes), and set `glyph` to its key.
7. `hub/src/styles/plays/<slug>.css` only if the tool needs its own styles,
   every rule scoped under `[data-play-tool="<slug>"]`, and its `@import` added
   to `hub/src/styles/hub.css`.
8. Add the play to the home page router in `hub/lib/pages.mjs` (`jobs`) only if
   it answers a job nobody else answers yet.

House style: no em or en dashes (the gate fails on them), British spelling,
plain specific words, no hype, no "not just X but Y". Fictional case numbers are
fine and labelled; real-world numbers only with a source.

## 4. Media and distribution

1. `npm run hub:build`, then `node scripts/plays-media.mjs` writes the share
   card to `hub/static/hub/og/play-<slug>.png`, and the same command writes
   the play's LinkedIn carousel to `hub/static/hub/plays/<slug>/carousel.pdf`
   (its cover beside it as `slide-01.png`) and redraws the launch deck. Look at
   the card and the carousel once.
2. Write `posts/pb-<slug>.md`, a LinkedIn atom in the shape of
   `posts/pb-test-plan.md`: hook under 12 words with a number or a name, the
   worked case's result, one first-person admission of what went wrong while
   building, the evidence block filled in, a `media:` line that lists the
   carousel first, then the share card
   (`media: /hub/plays/<slug>/carousel.pdf, /hub/og/play-<slug>.png`),
   `## First comment` holding `/playbook/<slug>/`. No "comment KEYWORD" asks.
3. Append one row to `content/schedule.json` copying the shape of the
   `pb-test-plan-li` row: the next free weekday at 09:00 that has no other
   LinkedIn row, `status: ready`. Append only; never move another row.

## 5. Gate, land, log

1. `npm --prefix site ci` once, then `npm run check`. It must pass and is never
   weakened. If it fails and a small fix does not clear it, land nothing, log
   why, and stop.
2. Look at the play once at 1440 by 1000 and once at 390 by 844 with
   Playwright: no console errors, no sideways scroll on the phone.
3. Land on `master` as CLAUDE.md says. The push deploys the site.
4. Tick the entry in `ideas/play-bank.md` with the date.
5. Add one entry at the top of `hub/content/changelog.json`: today's date, the
   `version` from `skills/.claude-plugin/plugin.json` unchanged, and one
   sentence naming the play and what its tool does. The Tuesday issue's
   changelog part reads it.
6. Log one line in the status log of `AUTOPILOT.md` in `JamesLiuZX/command`.

## Hard rules

- Never post to LinkedIn or anywhere else. The post stays `ready` for James.
- Never invent a number, a quote or a source. Every real-world figure has a receipt.
- Nothing from any employer, current or past. Every example is fictional.
- Never create an account, enter a key, spend money or change sending settings.
- Never force-push. Leave `git status` clean.

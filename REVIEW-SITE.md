# Site review, 2026-11-29

James asked for a review "like the top online brand creator of the industry",
then for the site to be made a lot better, smarter, better looking and more
automated, with deeper prototypes, higher conversion and the PM content he had
asked for. This file is the review, what changed because of it, and what is
left, so the next session starts from the same picture.

Evidence used: a full audit of the live site on 29 Nov 2026 (20 pages rendered
at 1440 and 390 px, every sitemap URL and internal link checked), two research
reports (how the top PM and AI creator sites convert, and the public PM
frameworks with sourced benchmarks, now in `research/playbook-sources.md`), and
the code.

## The verdict before the changes: 59 out of 100

The craft scored high and the business scored low: it was a beautiful product
with no funnel.

| Dimension | Weight | Before | Why |
|---|---|---|---|
| Positioning and promise | 15 | 9 | "AI workflows that show their work" is a strong line, but the reader ("product, research, data and strategy people") was everyone, the edge (a trading and AI product manager who ships with agents) was hidden in the footer, and two brands shared one domain. |
| First screen | 10 | 7 | Striking type and a live demo, but the first button asked for a terminal command, and phones had no call to action at all. |
| Depth and usefulness | 20 | 14 | Six deep, checked workflows and three cases with honest endings. No PM craft (strategy, activation, retention, pricing, prioritisation, test design), which is what makes people come back weekly. The prototype stopped at what a change looks like, not what it is worth, how it is measured or how it is tested. |
| Proof and credibility | 10 | 5 | Real proof of work (18 outputs, 34 scripted checks). But faceless, no social proof, a leaked `{{repo}}` link, the posting dashboard and "96/100 READY" scores in public, and 35 sitemap URLs answering 404. |
| Visual design | 15 | 12 | A distinctive system (Bricolage, the lime highlighter, one colour per workflow). Card images four times larger than needed; the archive looked like another site. |
| Conversion system | 20 | 6 | No email field anywhere. Every "Subscribe" led to raw RSS XML or a profile link. No lead magnet. Shareable outputs had no preview tags and no way back. No analytics. |
| Distribution and automation | 10 | 6 | Two working pipelines (digest every two days, weekly issue on Tuesdays), but 55 posts sat "ready" against 5 published. The bottleneck was never content. |
| **Total** | **100** | **59** | Weighted the way a creator business is judged. Judged only as a product, the craft is an A minus. |

## What changed

- **The playbook**: nine plays from the product manager's craft, each a page
  with a browser tool that does the arithmetic, three worked cases, sourced
  benchmark cards, the steps, the mistakes and the prompt that hands the result
  to an agent. Tools are tested in the gate (`scripts/plays-check.mjs`).
- **Deeper prototypes**: impact per switch with the test it would take to prove
  it, a tracking plan with a live event log, a usability test mode, and edge
  states.
- **Conversion**: a sharper home page ("Make product calls you can defend"), a
  "what do you need this week?" router, one primary offer (the free toolkit)
  with its own page, the toolkit as a real download, Kit-ready capture blocks
  whose incentive email delivers it, a call to action on phones, an author
  block, preview cards for every play, and a badge back to the handbook on
  every shared output.
- **Fixes**: the 35 old routes now answer 200 with their own titles; the leaked
  `{{repo}}` link; the stale llms.txt link; the dashboard and gate scores off
  the public build; the feed readable in a browser; card images 60% lighter;
  the blank first frame and the clashing numbers on workflow pages.
- **Automation**: the weekly issue now features a play; a new weekly task
  builds one new play from `ideas/play-bank.md` with its post (`PLAYBOOK.md`).

## What only James can do (the last points)

1. **Turn on email capture** (about 10 minutes): NEWSLETTER.md, "One-time
   setup". Paste the Kit form address into `hub/subscribe.json` and every
   capture block becomes a form whose incentive email sends the toolkit.
2. **Post the queue.** Distribution, not content, is the constraint.
3. **Add a headshot**: save it as `hub/static/hub/author.jpg`; the author block
   uses it automatically.
4. **Decide the brand**: keep "AI Workflow Handbook", or rename now that the
   site is a PM handbook with AI workflows inside it; and whether to lean into
   the regulated, fintech and trading niche, which the research found nobody
   owns.
5. **Analytics**: a free, cookie-free counter (for example GoatCounter) needs an
   account; until then conversion cannot be measured.
6. **The Reforge notes** live on a laptop this session could not reach. Share
   the folder with a session (Remote Control) or put the notes in Drive, and a
   session can fold them into the plays, in its own words.

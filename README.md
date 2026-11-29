# AI Workflow Handbook

The product manager's craft as plays you can run, and AI workflows that check their own work. Each play comes with a free browser tool that does the arithmetic; each of the six agent skills comes with a live demo, a worked example you can open, and a script that checks the output before it reaches you.

**The handbook:** https://jamesliuzx.github.io/linkedin-operator-notes/ · **The playbook:** https://jamesliuzx.github.io/linkedin-operator-notes/playbook/ · **The free toolkit:** https://jamesliuzx.github.io/linkedin-operator-notes/toolkit/

## The six AI workflows

| Workflow | What you get | Skill |
|---|---|---|
| [Journey teardown](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/journey-teardown/) | A board comparing how several products handle one journey, ending in prioritised gaps | [skills/journey-teardown](skills/journey-teardown/) |
| [Interview synthesis](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/interview-synthesis/) | Themes counted by person, with every quote matched to its line in the transcript | [skills/interview-synthesis](skills/interview-synthesis/) |
| [Pre-mortem](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/premortem/) | A ranked risk list where the top risks each carry a tripwire | [skills/premortem](skills/premortem/) |
| [Decision-ready PRD](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/decision-prd/) | Numbered points, each with its problem, change, evidence and how you would know | [skills/decision-prd](skills/decision-prd/) |
| [Flagged prototype](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/flagged-prototype/) | A clickable prototype with one switch per PRD point | [skills/flagged-prototype](skills/flagged-prototype/) |
| [Experiment readout](https://jamesliuzx.github.io/linkedin-operator-notes/workflows/experiment-readout/) | One decision on an A/B test, with a script doing the arithmetic | [skills/experiment-readout](skills/experiment-readout/) |

<!-- playbook:start (written by a script from hub/content/plays/*/meta.json) -->
## The playbook

Ten plays from the product manager's craft, each with a free tool that runs in the browser, three worked cases, sourced benchmarks, the steps, the mistakes and a prompt that hands the result to an agent. Every template, checklist, prompt and skill is in one free download: [the PM toolkit](https://jamesliuzx.github.io/linkedin-operator-notes/toolkit/).

| Play | The tool |
|---|---|
| [Write a strategy that makes choices](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/strategy-page/) | Strategy checker: A one-page strategy that names what is in the way, picks an approach and says what you will give up, with a checker that flags the vague wording it knows and suggests a fix for each. |
| [Build the metric tree under your north star](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/metric-tree/) | Metric tree: Know which input moves your north star most, and by how much, before you pick the quarter's work: write the metric as the numbers that multiply or add up to it, and test each one. |
| [Ask interview questions that get the truth](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/interview-questions/) | Question checker: An interview guide where every question asks about something that happened, not what people would do or what they think of your idea, plus eight switch questions for your case. |
| [Find the action that predicts retention](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/aha-moment/) | Aha moment finder: Find the early action that best separates the users who stay from the ones who leave, and the threshold that splits them best, so onboarding has one clear job and the next test has a target. |
| [Find out if your retention curve flattens](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/retention-curve/) | Retention curve reader: Find out whether people stop leaving, when and at what level, and whether your newer cohorts are doing better than the old ones, from one cohort table. |
| [Model the growth loop before you build it](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/growth-loop/) | Loop model: Find out how many sign-ups a sharing or referral loop would add, whether K, the cycle or retention moves it most, and whether it multiplies your other channels or is just one more channel, before anyone builds it. |
| [Find the price range people say they will accept](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/price-range/) | Price range finder: Get the range of prices your customers say they will accept, where your own price sits in it, and the two prices to test first, from four survey questions. |
| [Rank the backlog with honest confidence](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/backlog-ranking/) | Backlog ranker: Rank the backlog by RICE with confidence set by the evidence you hold, then see which places in the order survive your estimates being wrong. |
| [Size the test before you run it](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/test-plan/) | Test planner: Find out how many people a test needs, how many weeks that takes, and whether the split you got can be trusted, before anyone reads a result. |
| [Tier an AI use case the way a risk team will](https://jamesliuzx.github.io/linkedin-operator-notes/playbook/ai-risk-tier/) | Risk tier check: Answer twelve questions about an AI or agent use case and get the proposed risk tier, the controls a reviewer will expect and a memo to copy, mapped to the Monetary Authority of Singapore's 2026 AI risk management guidelines, with EU AI Act flags. |
<!-- playbook:end -->

## Install

Claude Code:

```
/plugin install handbook --marketplace JamesLiuZX/linkedin-operator-notes
```

Claude on the web, the desktop app or Cowork: Customize, Plugins, Add, Add marketplace, then paste `JamesLiuZX/linkedin-operator-notes`.

Cursor, Codex, Gemini CLI and other agents:

```
npx skills add JamesLiuZX/linkedin-operator-notes
```

More, including what is in a skill folder and how each one was tested: [skills/README.md](skills/README.md).

## Where the handbook lives in this repository

| Path | What it is |
|---|---|
| [skills/](skills/) | The pack. Each skill has its instructions, a checker script, a page template, a worked example and the record of its test run |
| [hub/content/](hub/content/) | The handbook's pages, guides and weekly issues, as data |
| [hub/src/](hub/src/) | The demos and the renderers. A skill's page template is built from the same code as its demo |
| [scripts/hub-build.mjs](scripts/hub-build.mjs) | Builds the site as real pages. Chained from `npm run site:build` |
| [scripts/hub-check.mjs](scripts/hub-check.mjs) | The gate: every checker on every example, the statistics tests, versions and house style |
| [scripts/hub-media.mjs](scripts/hub-media.mjs) | Renders posters, link cards, carousels and clips from the demos |
| [NEWSLETTER.md](NEWSLETTER.md) | The weekly issue: what one run produces, and the one-time email setup |
| [hub/content/plays/](hub/content/plays/) | The playbook: one folder per play (its page, worked cases and template) |
| [hub/src/js/plays/](hub/src/js/plays/) | Each play's tool, on the shared engine `_lib.js`, with its tests |
| [scripts/plays-check.mjs](scripts/plays-check.mjs) | The playbook's gate: every tool run on every case, and every test |
| [scripts/plays-media.mjs](scripts/plays-media.mjs) | Renders each play's link card and LinkedIn carousel |
| [PLAYBOOK.md](PLAYBOOK.md) | The weekly run that adds one play from [ideas/play-bank.md](ideas/play-bank.md) |

```bash
npm run site:install   # once
npm run hub:dev        # build and serve on http://localhost:4173
npm run check          # the whole gate
```

The skills are MIT licensed ([skills/LICENSE](skills/LICENSE)). The worked examples are fictional.

---

## Also in this repository: LinkedIn Operator Notes

A content system, four working demos, and a posting dashboard, in one repo.

Positioning: *operator who ships prediction markets and AI products at scale, not
an AI influencer.* Full argument in [00-positioning.md](./00-positioning.md).

Three pillars:

1. **Prediction markets as products** (primary)
2. **AI that ships** (secondary)
3. **Gen media with taste** (tertiary)

---

## What is in here

| Path | What it is |
|---|---|
| [articles/](./articles/) | Canonical essays. Source of truth for everything else. |
| [posts/](./posts/) | Short LinkedIn atoms, each derived from an essay or a tool. Never composed independently. |
| [site/src/demos/](./site/src/demos/) | Interactive demos. Zero-key, client-side, deterministic. |
| [site/src/dashboard/](./site/src/dashboard/) | The posting dashboard at `/dashboard`. |
| [content/schedule.json](./content/schedule.json) | 13-week posting plan. The only place it lives. |
| [research/SOURCES.md](./research/SOURCES.md) | Receipt bank. Every number in the content traces to a row here. |
| [WRITING.md](./WRITING.md) | Voice contract. `npm run content:check` enforces the mechanical half. |
| [REVIEW.md](./REVIEW.md) | Critique of this pipeline across 12 dimensions, and what changed because of it. |
| [scripts/lib/analyze.mjs](./scripts/lib/analyze.mjs) | The one analyzer. CI, the site, and the desk all import it. |
| [00-positioning.md](./00-positioning.md) | Positioning, pillars, library shape |
| [09-course-funnel.md](./09-course-funnel.md) | How this repo and the [udemy](https://github.com/JamesLiuZX/udemy) course repo form one funnel: posting phases, KDP, distribution, money |
| [PLAN-30-DAYS.md](./PLAN-30-DAYS.md) | First 14-day shipping milestone |
| [PUBLISHING.md](./PUBLISHING.md) | Cross-posting to X, Medium, Substack |
| [BROWSER-POSTING.md](./BROWSER-POSTING.md) | The browser-agent posting prompt: LinkedIn, X, Medium, Substack from the dashboard |
| [PATCHES.md](./PATCHES.md) | Architecture notes from the optimization pass |
| [DEPLOY.md](./DEPLOY.md) | Vercel and Pages setup, and how to publish a draft |
| [01-profile.md](./01-profile.md) | LinkedIn headline, about, featured |
| [ideas/idea-bank.md](./ideas/idea-bank.md) | Idea backlog + spec'd build projects |
| [ideas/demo-bank.md](./ideas/demo-bank.md) | Buildable demo backlog, ranked by ROI |
| [tools/content-desk/](./tools/content-desk/) | Local evidence + gate UI |
| [tools/resolution-risk/](./tools/resolution-risk/) | Scores market criteria by dispute risk (evidence for Essay 1) |
| [scripts/ledger/](./scripts/ledger/) | Calibration Ledger: the Pillar 1 demo, scored in public |
| [apps/](./apps/) | Shipped browser demos (`npm run apps` builds them for Pages) |

---

## The demos

Each one exists to make an argument checkable, and all but one are attached to
an essay. They run entirely in the browser: no backend, no keys, no model
calls, and the same inputs always give the same numbers.

| Category | Demo | Question it answers | Essay |
|---|---|---|---|
| Market design | [Market Rules Check](./site/src/demos/resolution-linter.js) | Where is the dispute surface in this market's rules? 16 rules, 3 real markets that blew up. | 07 |
| Market design | [Rewards Check](./site/src/demos/farm-lab.js) | What does a liquidity rewards program actually buy per filled unit? | 10 |
| Market design | [Market Depth Budget](./site/src/demos/liquidity-lab.js) | What does "this market feels dead" cost to fix, in dollars? | 06 |
| AI & agents | [Forecast Scorecard](./site/src/demos/calibration-lab.js) | Is the agent better than the price it is trading against? | 08 |
| AI & agents | [Draft Check](./site/src/demos/slop-gate.js) | Paste any text: does it pass the same checks this site runs on its own drafts? | 15 |
| Gen media & UGC | [Video Prompt Studio](./site/src/demos/restyle-lab.js) | Compile one scene into a prompt for 4 current video-gen models at once. | 11 |
| Gen media & UGC | [Watch-Time Simulator](./site/src/demos/retention-lab.js) | What does a hook style actually do to a short-form video's retention curve? | 12 |
| Growth & AI workflows | [AI Payback Check](./site/src/demos/workflow-roi-lab.js) | Where does an AI-assisted workflow stop paying for itself? | 13 |

The linter is the flagship. It scores the real Polymarket Ukraine-minerals market
at 3/100 and its rewrite at 95/100, which is the whole argument in one screen.

Six categories total light up on the site once "Field notes" gets its first
entry: Market design, AI & agents, Gen media & UGC, Growth & AI workflows,
Shipping, and Field notes. `site/src/content.js`'s `SECTIONS` array is the one
place that list lives; the homepage groups essays by it, `/demos` groups demos
by it, and `/{section}` renders the filtered page.

---

## Daily commands

```bash
npm run check                  # content gate + schedule integrity. Run before pushing.
npm run content:check          # quality gate (CI enforces on non-drafts)
npm run content:strict         # enforce on drafts too
npm run linkedin:list          # the atom queue, with each post's visible fold
npm run linkedin -- posts/01-resolution-risk-scanner.md   # exact paste + fold + char budget
npm run site:install && npm run site   # dev server, drafts visible
npm run site:build             # production build + sitemap
npm run unsplash               # resolve figures from article frontmatter
npm run publish:list
npm run publish:dry            # see what cross-posting would do
npm run desk:install && npm run desk   # local evidence desk
npm run apps                   # build apps/ into site/public/apps/
npm run ledger -- --help       # calibration ledger CLI
npm run risk                   # score market criteria by dispute risk
npm run risk:test              # pin the rule table
```

---

## Adding an essay

1. Create `articles/your-slug.md` with frontmatter (`title`, `slug`, `section`,
   `status`, `summary`, `publishAt`).
2. Fill the `<!-- EVIDENCE -->` block **before drafting**. If the `Cost:` field is
   empty, the piece is not ready. That field is the difference between a post and
   a press release.
3. `npm run content:check articles/your-slug.md` until it passes.
4. Add a row to `content/schedule.json`, then `npm run schedule:check`.
5. Preview with `npm run site`.

No edits to `site/src/main.js` required. The registry is frontmatter-driven.

## Adding a demo

1. Write `site/src/demos/your-demo.js` exporting `meta` and `mount(root)`.
2. Add one line to `site/src/demos/index.js`.

The route, the card, the sitemap entry, and the dashboard link all follow from
that. If a chart is involved, read the palette note at the top of
`site/src/viz/palette.css` first: the categorical order is a colorblind-safety
mechanism, not decoration, and changing a hex means re-running the validator.

---

## The one rule that makes the rest work

Nothing in this repo invents a number about your work. Where a draft needs a
figure only you have, it carries a `{{ }}` slot and the gate refuses to publish
it. A held draft is the correct state. A fabricated number is not, and on a
public profile it is unrecoverable.

## Nothing is published yet, on purpose

All essays pass the gate and are `status: draft`, so the live site renders none
of them. Publishing is a decision you make per piece, by editing frontmatter.
See [DEPLOY.md](./DEPLOY.md).

The demos and the dashboard are live regardless.

---

## Success metrics

Profile views from PMs, founders, recruiters and trading firms. Inbound DMs that
are not spam. Real opportunities: intros, talks, advisory, roles.

Ignore likes and group-chat reactions. DMs matter more than reach, and a demo
someone reopens matters more than either.

---

## Compliance

Never post non-public metrics, unreleased roadmaps, customer data, or confidential
Crypto.com / ByteDance details. Prefer principles, anonymized patterns, and
publicly shareable outcomes. Every number in the published content comes from
[research/SOURCES.md](./research/SOURCES.md), which is entirely public sources.

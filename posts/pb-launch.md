---
title: "I built 10 PM tools. Reviews caught real errors before launch"
slug: pb-launch
pillar: growth
section: growth
status: ready
derivedFrom: hub/lib/pages-plays.mjs
publishAt: 2026-12-14T01:00:00Z
platforms: linkedin
tags: product-management, growth, pricing
media: /hub/plays/carousel.pdf, /hub/og/playbook.png
---

<!-- EVIDENCE
Claim: A product management play earns its place when it runs on the reader's own numbers and its maths has been checked. Each of the 10 plays ships with a browser tool, three worked cases and sourced benchmarks, and on the worked case shown the price range finder puts Tangelo's $12.99 working price above the $4.50 to $11 range its shoppers' answers allow, so its advice is to test $7 against $9.50 before anyone commits.
Moment: On 29 Nov 2026 reviews of the plays caught real errors, fixed the same day. The one the post names: the first version of the retention curve reader (cases in f924f5e, bands in 495e1d6, both 29 Nov 2026, on the session branch claude/playbook-a-plus) held Vireo, new hosts by the month they joined, against the Consumer SaaS band, and Larkspur, new workspaces, against the SMB and mid-market SaaS band. Both bands count only users or companies that have started a paid subscription: Lenny Rachitsky, What is good retention?, Lenny's Newsletter, 9 Jun 2020, read again on 29 Nov 2026, "The denominator in this category is users who have started a paid subscription" (Consumer SaaS) and "companies that have started a paid subscription" (SMB and mid-market). The fix in feec78e (29 Nov 2026) grouped Vireo by the month hosts started paying for Pro, turned Larkspur's benchmark off and gave each band a note on whom it counts; posts/pb-retention-curve.md holds the full record. The same day, the Reforge notes I asked the playbook to be built from could not be used: they are on a laptop the session could not reach (REVIEW-SITE.md, item 6).
Numbers: In body order. "10" (the hook, and "The 10 plays" in the first comment): 10 play folders under hub/content/plays/, each meta.json with a toolName (Strategy checker, Metric tree, Question checker, Aha moment finder, Retention curve reader, Loop model, Price range finder, Backlog ranker, Test planner, Risk tier check), loaded with loadPlays() on 29 Nov 2026; the launch deck hub/static/hub/plays/carousel.pdf has 12 pages (a cover reading "10 PM plays, each with a working tool.", one slide per play, a closing slide) and hub/static/hub/og/playbook.png reads "10 plays". The ten topics are the plays' domains in meta.json. "three worked cases": every meta.json has three cases (ai-risk-tier's are three use cases inside one invented bank, Brindle, so the post says worked cases, not companies). Worked case, invented, from run() in hub/src/js/plays/price-range.js on hub/content/plays/price-range/data/tangelo.csv with the tangelo controls in meta.json (segment all, check 12.99), loaded with loadPlays() the way scripts/plays-check.mjs runs it, on 29 Nov 2026 (price-range files unchanged since 3e6522f; its 22 tests pass): "200 weekly shoppers" is the case brief and the CSV's 200 rows (total 200); "four price questions" are van Westendorp's (hub/content/plays/price-range/page.md; Wikipedia, read 29 Nov 2026: four questions, introduced by Peter van Westendorp in 1976); "193 usable answers" is n 193, the tool having left out 7 of 200 rows, 6 with the answers out of order and 1 with a blank; "$4.50 to $11" is pmc 4.5 and pme 11, printed "The acceptable range is $4.50 to $11.00"; "$12.99" is the working price in the brief and the controls; "32%" is check.tooExpensive 0.316, 61 of 193, printed "Your $12.99 is above the range: 32% would not consider it at that price"; "$7 against $9.50" is testPair() [7, 9.5], printed "Test $7.00 against $9.50 with real buyers before you commit to a price"; "These are stated prices, not behaviour" is the tool's own note. Re-counted from the CSV in Python, apart from the tool: 200 rows, 193 in order, 6 out of order, 1 blank, 31.6% with a too-expensive answer at or below $12.99, crossings at about $4.50 and $11.00. "one worked case's sign-ups, and another's trials" are two of the retention reader's three cases, Vireo and Larkspur, as committed in 495e1d6. "29 November 2026" is the review and the fix. "one free download" is /playbook/pm-toolkit.zip, built by scripts/hub-build.mjs: a README checklist with the steps, the mistakes and the agent prompt for every play (10), the blank templates (7: growth-loop, test-plan and ai-risk-tier have none, so the post says "the blank templates", never one per play) and "six agent skills", the six folders under skills/ (decision-prd, experiment-readout, flagged-prototype, interview-synthesis, journey-teardown, premortem).
Names: The PM playbook (/playbook/) and the PM toolkit (/toolkit/) in the AI Workflow Handbook; the price range finder (hub/src/js/plays/price-range.js) and Peter van Westendorp's price sensitivity meter; the retention curve reader (hub/src/js/plays/retention-curve.js) and the Lenny Rachitsky and Casey Winters retention bands; Tangelo (an invented grocery delivery app, CASES in hub/site.config.mjs); Vireo and Larkspur (invented, in the Moment only); Reforge.
Cost: My Reforge notes are not in it: the agent could not reach the laptop they are on, so every play is rebuilt from public writing, some of it Reforge's own public essays, linked and credited, and nothing is presented as Reforge course material. My retention curve reader's first version held sign-ups and trials against benchmarks for customers who started paying in two of its three worked cases, and a review caught it, not me. Every worked case is invented; a tool is only as good as the numbers pasted into it; the price range finder reads what people say, not what they pay; three plays have no blank template. The privacy line is scoped to what is pasted: the tools and hub/src/js/plays/_lib.js make no network request, a link to a result carries only the case and the settings, and the only storage is the chosen case in localStorage and the risk tier answers in sessionStorage, while the page's subscribe form, once set up, does send what is typed into it.
Counterexample: A team with an analyst and its own data already has these numbers and needs the decision, not the calculator. And a stated-price survey can put the range in the wrong place, which is why the price range finder ends on a price test, not on a price.
Reader action: Pick the decision on your desk this week, open its play, run the worked case, then paste your own numbers into the tool before the meeting where the decision gets made.
-->

## Draft

I built 10 PM tools. Reviews caught real errors before launch.

Each belongs to one play in a free playbook on my site. The plays cover strategy, metric trees, interview questions, activation, retention, growth loops, pricing, backlog ranking, test sizing and AI risk.

A play gives you the steps to run this week, the common mistakes, sourced benchmarks and a prompt for an AI agent. Its tool runs on three worked cases or your own data.

One tool at work. Tangelo, an invented grocery delivery app, asked 200 weekly shoppers van Westendorp's four price questions about a monthly delivery pass.

From 193 usable answers, the price range finder puts the acceptable range at $4.50 to $11. The team's working price, $12.99, sits above it: 32% would not consider the pass at that price.

These are stated prices, not behaviour. So the tool says to test $7 against $9.50 with real buyers before anyone commits.

One error the reviews caught on 29 November 2026: my retention curve reader held one worked case's sign-ups, and another's trials, against benchmarks that count only customers who started paying. Both are fixed.

What is missing: I asked for the playbook to be built from my Reforge notes. The agent could not reach the laptop they are on. So every play is rebuilt from public writing, credited by name, in my own words.

The tools run in your browser, and nothing you paste leaves the page. The PM toolkit is one free download: a checklist and prompt for every play, the blank templates and six agent skills.

Takeaway: a framework earns its place when it runs on your own numbers and someone has checked the maths.

#ProductManagement #Growth #Pricing

## First comment

The 10 plays, each with its tool and sources: /playbook/ and the free PM toolkit: /toolkit/

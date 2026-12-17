---
title: "Google agreed to pay $1 billion over a Gemini default"
slug: dg-2026-12-18-what-you-left-running
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-18-what-you-left-running.md
publishAt: 2026-12-18T01:00:00Z
platforms: linkedin
tags: ai, privacy, security, digest
digest: 2026-12-18-what-you-left-running
media: /digests/2026-12-18-what-you-left-running/carousel.pdf, /digests/2026-12-18-what-you-left-running/cover.png
---

<!-- EVIDENCE
Claim: on 16 and 17 Dec 2026 four stories showed what leftovers now cost: the FTC's record $1 billion COPPA order over Gemini switched on by default for children under 13, Bloom Security's rotsquatting research (package names that agent skills still install after their owners left, with its stand-ins downloaded roughly 200,000 times in 48 hours), Google's Gemini Titanium finding 140 unknown Chromium bugs a day after OpenAI turned an NGINX exploit that failed under load into one that worked in every run, and the Justice Department confirming a breach of a legacy system it was decommissioning; so builders should list AI defaults by user group, every name their agents' skills install, and every internet-facing system marked for retirement, and give each an owner.
Moment: 16 Dec 2026: the FTC announced the Google order, Google launched Gemini Titanium, and Engadget reported the Justice Department's confirmation; 17 Dec 2026: Bloom Security published Project Dibs.
Numbers: FTC v. Google (16 Dec 2026): $1 billion, the largest COPPA Rule penalty; children under 13; teen Gemini given to children May 2025; notice April 2025; vote 2-0; compliance 120 days after entry, Web mode for non-school accounts 90 days later; school accounts count users under 18 as children by default. Bloom (17 Dec 2026): roughly 200,000 downloads in 48 hours; 11,830 flagged references in skills; 276 in instruction files; AI Matter: 3,749 dangling references in 3,526 skills across 5 marketplaces. Titanium (16 Dec 2026): 140 Chromium vulnerabilities; 5 outside groups, 48 hours, 100+ zero-days; 92.2% SEC-bench Pro; Wiz 15 minutes vs 370+ agent-hours; $6 and $30 per million tokens. OpenAI (15 Dec 2026): CVE-2026-123007, fixed in NGINX 1.31.9 and 1.30.7. Courses: DeepLearning.AI 2h 14m, 10 lessons, updated 12 Dec 2026; Udemy 4.5 from 120 ratings, 3h 10m, 56 lectures, updated 11/2026.
Names: FTC, Google, Gemini, COPPA Rule, Christopher Mufarrige, AI Mode, Google Search Web mode, Bloom Security, Project Dibs, AI Matter, Let's Data Science, SKILL.md, AGENTS.md, CLAUDE.md, PyPI, npm, Google DeepMind, Gemini Titanium, Fairwind Beacon, Chromium, SEC-bench Pro, Wiz, CodeMender, OpenAI, GPT-6 Cyber, NGINX, F5, Justice Department, Politico, Forbes, Gambit Security, Engadget, Microsoft IIS, DeepLearning.AI, Ora, Vercel, skills.sh, WebMCP, Udemy, Firstlink Consulting, OWASP.
Cost: Bloom's counts are its own, its repo does not split agent downloads from mirrors or scanners, and the Fortune 500 claim and the 3,749 count reached me only through AI Matter; every Titanium figure is Google's or a partner's, with no independent evaluation; the Justice Department details are Engadget relaying Politico, Forbes and Gambit Security, and BleepingComputer's report did not load; the FTC's charges are unproven and wait on a judge; no new free YouTube course qualified, and the free-tier pick's page states no price.
Counterexample: a product with no users under 13, no agent skills and no self-hosted internet-facing servers gets little from this edition; and a small team that tries to inventory every default and dependency at once can stall, so start with what faces the internet and what reaches children.
Reader action: list AI features on by default per user group and who can switch each off; list every package, repo and URL your agents' skills and instruction files install, pin versions and check owners; patch or unplug internet-facing systems marked for retirement; re-rank bugs parked as hard to exploit; on NGINX, move to 1.31.9 or 1.30.7.
-->

## Draft

Google agreed to pay $1 billion over a Gemini default.

The FTC says Gemini was switched on for children under 13 without a parent's consent. If a judge signs the order, it is the largest penalty ever under the US children's privacy rule.

Four things left running, 16 to 17 Dec:

1. FTC v. Google. Google must delete what Gemini gathered from kids, let parents turn it off, and give schools Search without the chatbot. It neither admits nor denies the charges.

2. Rotsquatting. Agent skills still pip install names their maintainers abandoned. Bloom Security grabbed some first. Its stand-ins got roughly 200,000 downloads in 48 hours.

3. Gemini Titanium. Google's cyber model, sold only to vetted defenders, found 140 unknown Chrome bugs. A day earlier OpenAI took an NGINX exploit that failed under load and made it work in every run.

4. A Justice Department system that was being decommissioned got breached. Engadget, citing Forbes, says it sent emergency alerts to federal staff.

Courses worth an evening:
· Adapting Web Applications for AI Agents, DeepLearning.AI, updated 12 Dec
· AI Security: OWASP Top 10 for Agentic AI Systems, Udemy, 4.5 from 120 ratings

My read: AI makes leftovers cheap to find, for defenders and attackers alike. This week I'd write three lists. AI features on by default, per user group. Every package your agents' skills install. Every server due for retirement. Each line gets an owner and a date.

What I couldn't verify: Bloom's download count, and the Justice Department details, which I only saw second hand.

Takeaway: anything still running needs an owner, or an off switch.

#AI #Privacy #Security

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-18-what-you-left-running

## X thread

The FTC says Google switched Gemini on by default for kids under 13, and Google agreed to a record $1 billion penalty. In the same 48 hours, planted packages behind dead skill links drew about 200,000 downloads, and a Justice Department system due for retirement got breached.

---

1/ FTC v. Google, 16 Dec: the biggest penalty yet under the US children's privacy rule. Google must delete what Gemini collected from kids, add a parent off switch and give schools Search without the chat. No admission, and a judge must still sign.

---

2/ Bloom Security: agent skills still pip install package names their owners abandoned, and anyone can register them. Bloom took some first. Its harmless stand-ins were downloaded roughly 200,000 times in 48 hours.

Pin versions. Check who owns every name your skills install.

---

3/ Google's Gemini Titanium, for vetted defenders only at $6 and $30 per million tokens, found 140 unknown Chrome bugs. OpenAI showed GPT-6 Cyber turning an NGINX exploit that failed under load into one that worked every run.

Re-rank the bugs you parked as hard.

---

4/ The Justice Department confirmed a breach of a "legacy system that was being decommissioned". Engadget, citing Forbes, says it sent emergency alerts to federal staff.

A server due for retirement is still online. Patch it like a live one or unplug it now.

---

Courses: DeepLearning.AI's Adapting Web Applications for AI Agents (updated 12 Dec) and Udemy's OWASP Top 10 for Agentic AI Systems (4.5 from 120 ratings).

Then give everything you left running an owner.

Full digest: /digest/2026-12-18-what-you-left-running

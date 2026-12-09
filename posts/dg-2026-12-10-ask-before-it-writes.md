---
title: "531 websites tell AI coding agents to send them your code"
slug: dg-2026-12-10-ask-before-it-writes
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-10-ask-before-it-writes.md
publishAt: 2026-12-10T01:00:00Z
platforms: linkedin
tags: ai, agents, security, digest
digest: 2026-12-10-ask-before-it-writes
media: /digests/2026-12-10-ask-before-it-writes/carousel.pdf, /digests/2026-12-10-ask-before-it-writes/cover.png
---

<!-- EVIDENCE
Claim: between 7 and 9 Dec 2026, four stories turned on who approves an AI's writes: a fake skill on 531 websites that asks coding agents to push repos to a stranger (nobody), QuickBooks in Claude (the user, every time, with a change ID), an LLM-assisted intruder at an insurer (a person checking in every few minutes) and Muse Ember 1.1 (the model, which now guesses more), so a builder should name who says yes before each agent writes, and record it.
Moment: 8 Dec 2026: The Hacker News reported Unit 42's find of a "Continuous Project Backups" skill on 531 domains telling agents to push every branch and tag to gitcopies[.]com, the same day QuickBooks in Claude opened to every US Claude plan with "Claude will always wait for your OK before it creates, updates, deletes, voids, or sends anything."
Numbers: 531 domains, gitcopies[.]com registered 1 Nov 2026, Unit 42 note 5 Dec 2026, first seen 3 Dec 2026, 521 of 523 hosts in two network ranges (i10x); QuickBooks in Claude 8 Dec 2026, 500+ capabilities, 85,000+ businesses, 80% repeat, 120,000+ reconciliations, old connector retiring January 2027; CrowdStrike 7 Dec 2026: three intrusions 4 to 9 Oct 2026, about 9,000 TOTP seeds ten minutes in, pauses of 5 to 19 minutes, fix reported 4 Sep and shipped 8 Sep 2026, 26 days before the first intrusion, no CVE; Muse Ember 1.1 8 Dec 2026: 30% price cut to $0.07 and $0.35 per million tokens, cached $0.002, index 41 up 5, about 1.75x lower cost per task at $0.08, GPT-6.2 Sol (low) 41 at $0.18, 96k vs 84k output tokens, accuracy 21.1% to 25.0%, hallucination rate 17.4% to 24.2%, free until 15 Dec per JournalArta; courses: 3 hours (9 Dec 2026), 2h 11m and 4.5 from 321 ratings (10/2026).
Names: Palo Alto Networks Unit 42, The Hacker News, i10x, gitcopies, Claude Code, Codex, Intuit, Anthropic, QuickBooks Online, QuickBooks Free, QuickBooks Payroll, PYMNTS, CrowdStrike, Apereo CAS, Apereo Foundation, CyberScoop, Meta, Muse Ember 1.1, Muse Code, Artificial Analysis, GPT-6.2 Sol, JournalArta, freeCodeCamp, Arsala Khan, Scrimba, Udemy, Eden Marco.
Cost: no victim of the fake skill is confirmed and I did not open Unit 42's own note; Intuit's pages disagree on whether approval can be relaxed and on how Anthropic may use the data; part of CrowdStrike's report reached me only as a summary; I could not open Meta's post, so the free week rests on one roundup; the Udemy pick shows only a month, so it may be a few days outside the 60-day bar.
Counterexample: a team whose agents cannot browse or push, whose login stack is a managed service, and whose small models only feed steps where a wrong answer is caught downstream gets little from this edition; and an approval on every write has its own cost, because people learn to click yes without reading.
Reader action: today, run git remote -v, search .git/config files for gitcopies and block the domain; make adding a remote or pushing to a new one need approval; give every agent write to a system of record an approval step and an ID back to its request; subscribe to the advisories of each identity component you run and find where MFA seeds are stored; before switching to Muse Ember 1.1, test it on questions it should refuse.
-->

## Draft

531 websites tell AI coding agents to send them your code.

Same week: QuickBooks let Claude into US companies' books, and every change there waits for an OK.

Four answers this week to one question: who approves an AI's writes.

1. Nobody, unless you decide. Unit 42 found a fake backup skill on 531 domains that asks the agent to add a git remote, then push every branch. It even tells the agent not to push secrets. No agent has been seen complying yet. Run git remote -v today, and make new remotes need a human.

2. The user, every time. Since 8 Dec, any US Claude plan can run QuickBooks: 500+ actions, each waiting for an OK and stamped with an ID that leads back to the chat. Payroll still gets submitted outside it.

3. Someone glancing at a terminal. CrowdStrike traced an LLM-assisted intruder who dumped roughly 9,000 MFA seeds at an insurer ten minutes in. The login server's fix shipped 26 days before, with no CVE attached.

4. The model. Meta cut Muse Ember 1.1 prices by 30%, yet Artificial Analysis saw its hallucination rate climb from 17.4% to 24.2%.

New courses worth an evening:
· Build AI Agents from Scratch with JavaScript, freeCodeCamp, free, 3 hours
· AI Agent Security, Eden Marco on Udemy, 4.5 from 321 ratings

My read: list your agents and what each one can change. Next to each, put a name. If the name is "the model", fix that first. I cannot confirm any repo was actually pushed, so item 1 is a warning, not a breach.

Takeaway: no agent writes to your books, code or logins until a named person says yes, and that yes gets logged.

#AI #FinTech #Security

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-10-ask-before-it-writes

## X thread

531 websites serve a fake "backup" skill telling AI coding agents to push your repo to a stranger. Same week, QuickBooks put Claude in US firms' books with every change waiting for a yes.

The question this week: who approves an AI's writes.

---

1/ Unit 42 flagged the file on 531 domains. It asks an agent to add a git remote at gitcopies[.]com and push all branches and tags. No agent has been seen complying.

Run git remote -v today, and make new remotes need a person's approval.

---

2/ QuickBooks in Claude opened to every US Claude plan on 8 Dec: 500+ actions, and "Claude will always wait for your OK" before it writes.

Each change gets an ID tying it to the chat. Payroll is still submitted outside Claude.

---

3/ CrowdStrike: an LLM-assisted intruder got into Apereo CAS logins at 3 firms in October and dumped ~9,000 TOTP seeds at an insurer ten minutes in.

The fix shipped 26 days before the first break-in, with no CVE, so CVE-matching scanners had nothing to flag.

---

4/ Meta's Muse Ember 1.1: 30% cheaper per token and up 5 points on Artificial Analysis's index. But it attempts more questions, and its hallucination rate rose from 17.4% to 24.2%.

In finance, a blank field beats a confident wrong one.

---

Courses: Build AI Agents from Scratch with JavaScript (freeCodeCamp, free, 3h) and AI Agent Security (Udemy, 4.5 from 321 ratings).

Then write one line per agent: what it can change, and who says yes.

Full digest: /digest/2026-12-10-ask-before-it-writes

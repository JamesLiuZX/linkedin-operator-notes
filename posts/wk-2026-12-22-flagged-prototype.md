---
title: "6 of 6 checks passed. The link still opened wrong"
slug: wk-2026-12-22-flagged-prototype
pillar: growth
section: growth
status: ready
derivedFrom: skills/flagged-prototype/SKILL.md
publishAt: 2026-12-22T01:00:00Z
platforms: linkedin
tags: ai, prototyping, product-management, skills
media: /hub/launch/flagged-prototype/carousel.pdf, /hub/launch/flagged-prototype/clip.mp4
---

<!-- EVIDENCE
Claim: A prototype can pass every scripted check and still be wrong in ways only a person opening it will find.
Moment: On 19 Dec 2026 a fresh agent session built a browser-window prototype from an invented PRD with only the skill folder. It passed 6 of 6 checks on every run of the checker, and an address ending in on=all still opened with every switch off.
Numbers: 5 screens, 6 switches, a tour of 10 steps; the checker ran 4 times and failed no check; 6 warnings on the first run; 4 screenshots looked at; fixes in version 1.1.1, dated 19 Dec 2026.
Names: AI Workflow Handbook, flagged-prototype skill, check.mjs, Larkspur (an invented planning tool).
Cost: Two of the faults were in my own prototype code, not in the agent's work: on=all was not read, and a dialog was dropped when an action also changed screen. The run did not click through every dialog, preset or tour step, so a page nobody had fully used got a clean pass. One PRD whose sketches of today disagree still has no rule.
Counterexample: A one-screen change with a single switch has no presets or paths to break, and the script's pass covers nearly all of it.
Reader action: After the next AI-built prototype passes its checks, open the link you would send, with every change on, and click the whole path before the review.
-->

## Draft

6 of 6 checks passed. The link still opened wrong.

On 19 December 2026 I gave my prototype skill to a fresh agent session, with one PRD and nothing else. No examples to copy. Nobody to ask.

The PRD is for Larkspur, an invented planning tool that wants an admin to share a project by link. The agent built a prototype in a browser window: 5 screens, 6 switches, one per PRD point, and a tour of 10 steps. With every switch off, you see the product as it is today.

The checker ran 4 times and never failed a check. The first run raised 6 warnings, and the agent cleared them.

Then came what the checker had no way to see:
· an address ending in on=all opened with every switch off
· two pins sat on top of each other on the guest's page, found only in a screenshot
· the guest's page exists only with a switch on, so the agent had to guess what today looks like there

The first was a fault in my code. Version 1.1.1 reads on=all as every switch. The instructions now cover the other two.

One thing held. The PRD leaves the price open, and the prototype shows a labelled gap in its place. No made-up figure.

What the run did not do: it looked at 4 screenshots. It did not click through every dialog or the whole tour. A script that reads HTML passed a page nobody had fully used.

Takeaway: a passing check tells you what the script read, not what a person clicked.

#ProductManagement #Prototyping #AI

## First comment

The demo with live switches, what the test run built, its record and the skill: /workflows/flagged-prototype/

---
title: "An 8.0 point win. The verdict was do not trust"
slug: wk-2026-12-15-experiment-readout
pillar: growth
section: growth
status: ready
derivedFrom: skills/experiment-readout/SKILL.md
publishAt: 2026-12-15T01:00:00Z
platforms: linkedin
tags: ai, experimentation, product-management, skills
media: /hub/launch/experiment-readout/carousel.pdf, /hub/launch/experiment-readout/clip.mp4
---

<!-- EVIDENCE
Claim: A readout that checks how users were split before it reads the lift will refuse a result that a dashboard would call a clear win.
Moment: On 19 Nov 2026 a fresh agent session ran the readout skill on an invented test whose request said "This looks like a clear win", and the script returned do not trust because the two groups were 31,204 and 28,975 hosts against a planned even split.
Numbers: Invented test, 5 to 18 Oct 2026, 14 days; 31,204 and 28,975 hosts; sharing within 24 hours 19.0% to 27.0%, up 8.0 points; sample ratio threshold p = 0.001; 6 of 6 scripted checks passed on 19 Nov 2026; skill version 1.1.0 dated 22 Nov 2026.
Names: AI Workflow Handbook, experiment-readout skill, check.py, sample ratio mismatch, Vireo (an invented meeting recap product).
Cost: My instructions did not say what to do with the data team's remark, so the agent connected it to the broken split on its own judgment. The request hinted at the answer, so one run on one invented case does not show the skill finds a remark buried deeper. A six sentence summary also passed a check that should have limited it to four.
Counterexample: A test with groups within a few users of the planned split reads the same with or without this check. It earns its place only when assignment or logging went wrong.
Reader action: Before the next readout, put the two group sizes beside the planned split and ask whether chance explains the gap.
-->

## Draft

An 8.0 point win. The verdict was do not trust.

The test is invented. Vireo, a meeting recap product in the handbook's examples, tried showing hosts a draft before anything was emailed. It ran 14 days, from 5 to 18 October 2026.

On 19 November 2026 I gave my readout skill and the counts to a fresh agent session. The request said: this looks like a clear win, should we ship?

On the surface it was. Hosts who shared a recap within 24 hours went from 19.0% to 27.0%. Both guardrails got better.

The script looked at something else first. The split was planned 50/50. It came out as 31,204 hosts and 28,975. The script's line is p = 0.001, and this gap was far below it. Rule 1 fired, and under rule 1 the only decision allowed is do not trust.

The cause was sitting in a remark from the data team. One group was logged when the email went out. The other was logged when the draft screen loaded. Two moments, so two different kinds of host.

What the page says:
· the verdict first, before any lift
· both group sizes beside the planned split
· the 8.0 points, marked as not believable yet
· next steps, starting with logging both groups at assignment

What I got wrong: my instructions never said what to do with a remark like that. The agent made the link on its own. Since version 1.1.0, on 22 November 2026, the skill says to name it.

The request also hinted at the answer. I have not tested a remark buried deeper.

Takeaway: count the two groups before you read the lift.

#Experimentation #ProductManagement #AI

## First comment

The demo with editable counts, the Vireo readout, the script and the record of the test run: /workflows/experiment-readout/

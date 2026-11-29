---
title: "Only about 1 in 3 tested ideas move their metric"
slug: pb-test-plan
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/test-plan/page.md
publishAt: 2026-12-09T01:00:00Z
platforms: linkedin
tags: experimentation, product-management, ab-testing
media: /hub/og/play-test-plan.png
---

<!-- EVIDENCE
Claim: The most useful number in an A/B test is chosen before it starts, the smallest lift worth shipping, and the traffic then decides how long the test must run.
Moment: On 29 Nov 2026, while building the test planner, I set the split alarm at p below 0.001 from memory, then found Microsoft's own write-up uses 0.0005 and changed it.
Numbers: About 1 in 3 ideas tested at Microsoft improved their target metric (Kohavi and others, KDD 2012); about 6% of Microsoft tests had a sample ratio mismatch, flagged below p 0.0005 (Microsoft Research, 2020); worked case: 33.4% baseline, 21,000 a week, 1 point, 35,175 per arm, 4 weeks, 58% power at 14 days; a 31,204 to 28,975 split.
Names: Ron Kohavi, Microsoft Research, Evan Miller, AI Workflow Handbook, the test planner, Tangelo and Vireo (invented companies).
Cost: My first version used a threshold I remembered instead of the published one. The worked cases are invented, and the planner uses the normal approximation, which is rough for very small samples.
Counterexample: A team with millions of users a week can detect tiny lifts in days, and for them the plan is mostly about guardrails, not runtime.
Reader action: Before the next test, write down the smallest lift you would ship and put it in the planner with your weekly traffic.
-->

## Draft

Only about 1 in 3 tested ideas move their metric.

That is Ron Kohavi and colleagues at Microsoft, KDD 2012: about a third of the ideas they tested improved the metric they were built for.

So the most useful number in a test is picked before it starts. The smallest lift you would actually ship.

I added a free test planner to the playbook on my site. Put in the baseline, that smallest lift and your weekly traffic. It gives people per arm, the runtime in whole weeks, and what a shorter test can really see.

On the worked grocery case (invented): a 33.4% baseline, 21,000 customers a week, 1 point worth shipping.

The plan needs 35,175 people per arm. That is 4 weeks. The team planned 14 days, and at 14 days a real 1-point lift is seen only 58% of the time.

It also checks a finished test's split. 31,204 against 28,975 on a 50/50 test is far past Microsoft's alarm line of p below 0.0005. Their write-up puts it at about 6% of tests.

What I got wrong: my first version raised the alarm at 0.001, a number I remembered. The published one is 0.0005, so the planner uses that now.

It runs in the browser. Nothing you paste leaves the page.

Takeaway: agree the lift worth shipping first, then let your traffic set the length.

#ProductManagement #Experimentation #ABTesting

## First comment

The planner, three worked cases and the sources: /playbook/test-plan/

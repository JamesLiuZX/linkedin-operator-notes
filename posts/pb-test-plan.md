---
title: "The test needed 4 weeks. It ran for 2"
slug: pb-test-plan
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/test-plan/page.md
publishAt: 2026-12-17T01:00:00Z
platforms: linkedin
tags: experimentation, product-management, ab-testing
media: /hub/plays/test-plan/carousel.pdf, /hub/og/play-test-plan.png
---

<!-- EVIDENCE
Claim: How long an A/B test must run follows from the smallest lift worth shipping, agreed before launch, and the new people entering each week; a test cut shorter than that misses a real lift of that size often, as Tangelo's 14 days would about 4 times in 10.
Moment: On 29 Nov 2026 two reviews of the test planner (logic and facts) found that its first version put Tangelo's 14-day plan in a green box, because the colour came from the 4 weeks the test needed, while the sentence in that box said a real 1-point lift would be missed about 4 times in 10. All 10 of the tool's tests passed with it. The fix the same day made the box amber and has it name the gap.
Numbers: Worked case, invented, from hub/src/js/plays/test-plan.js run() on the tangelo controls in hub/content/plays/test-plan/meta.json: 4 weeks needed (23.45 days of traffic, rounded up to whole weeks); ran for 2 weeks, 14 days; at 14 days a real 1-point lift is seen 58% of the time, so missed about 4 times in 10; 33.4% of returning customers ordered within 7 days; about 21,000 entered the test a week; 1 point, 33.4% to 34.4%; 80% power; 35,175 per arm, 70,350 in all; two weeks give 21,000 per arm, 14,175 short (the plan's arithmetic: the readout's arms came back 20,912 and 20,958, so the post says "give", not "gave"); the chance of seeing a real 1-point lift drops from 80% to 58%. Build: the first version's test file had 10 tests and all passed with the green box (commit 64ff749). Real: only about 1 in 3 ideas tested at Microsoft improved the metric they were designed to improve (Kohavi and others, KDD 2012, page 2). Date: the two reviews and the fix, 29 Nov 2026.
Names: Ron Kohavi, Microsoft, KDD, the test planner, the playbook in the AI Workflow Handbook, Tangelo (an invented grocery app).
Cost: My first version showed a plan 14,175 people per arm short in a green box; all 10 of the tool's own tests passed with it, and two reviews caught it. The worked cases are invented. The planner sizes tests on rates only, not on averages such as revenue per user; it uses the normal approximation, which is rough for very small samples; its split check is for equal arms; and it cannot choose the lift worth shipping for you or say what broke a split.
Counterexample: With plenty of new people a week the runtime stops being the problem and the plan is about whole weeks and guardrails: Vireo, also invented, needs 6,278 people per arm for 2 points on a 19% baseline, 1 week at 30,000 a week.
Reader action: Before the next test, write down the smallest lift you would ship, in points, and put it in the planner with the new people you get each week.
-->

## Draft

The test needed 4 weeks. It ran for 2.

At 2 weeks, a real 1-point lift would be missed about 4 times in 10. That is the worked case in my free test planner: Tangelo, an invented grocery app.

In control, 33.4% of returning customers ordered within 7 days. About 21,000 of them entered the test each week. The smallest lift worth shipping was 1 point, 33.4% to 34.4%.

To see a real lift that size 80% of the time, the planner asks for 35,175 people per arm, 70,350 in all. At 21,000 a week, that is 4 whole weeks.

Two weeks give each arm 21,000 people, 14,175 short. The chance of seeing that lift drops from 80% to 58%.

Ron Kohavi and colleagues reported at KDD 2012 that only about 1 in 3 ideas tested at Microsoft improved the metric they were designed to improve. So size the test for the smallest lift you would ship, not the one you hope for.

What I got wrong: my first version put Tangelo's plan in a green box. The colour came from the 4 weeks the test needed and ignored the 14 days planned, while the sentence inside the box said the lift would be missed about 4 times in 10. The words warned. The colour said fine.

All 10 of my tests passed with that bug in place. Two reviews caught it on 29 November 2026. The box is amber now and names the gap: 14,175 people per arm.

The planner runs in your browser, and nothing you type into it leaves the page.

Takeaway: agree the smallest lift worth shipping before launch, then let the new people you get each week set the length.

#ProductManagement #Experimentation #ABTesting

## First comment

The planner, three worked cases and the sources: /playbook/test-plan/

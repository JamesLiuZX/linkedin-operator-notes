---
title: "A 50% jump in first orders lifts the north star 6.5%"
slug: pb-metric-tree
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/metric-tree/page.md
publishAt: 2027-02-01T01:00:00Z
platforms: linkedin
tags: north-star-metric, metric-trees, product-management
media: /hub/plays/metric-tree/carousel.pdf, /hub/og/play-metric-tree.png
---

<!-- EVIDENCE
Claim: In a metric tree an input that is added in moves the north star only by its share of the sum, so in Tangelo's invented case a 50% jump in first orders, with new customers 13% of active customers, adds 6.5% while a 10% rise in orders per active customer adds 10.0%; and percentage bars cannot show a count that is wrong by the same factor across a whole branch.
Moment: On 29 Nov 2026 a facts review of the metric tree play checked Tangelo's tree against the same invented company's reorder card test and found the tree counted 41,800 returning customers as active every week, while the test held 41,870 returning customers over 14 days and only 33.4% of its control group ordered within 7 days. The fix the same day set returning customers to 14,000 and installs to 10,400 (from 31,000); the north star went from 51,542 to 17,267 orders a week, and every 10% bar and the +6.5% what-if printed the same before and after.
Numbers: Worked case, invented, from hub/src/js/plays/metric-tree.js run() on hub/content/plays/metric-tree/data/tangelo.txt with the tangelo controls in meta.json (what-if on First order rate, +50%): north star 17,267 weekly orders delivered on time (16,080 x 1.18 x 91% = 17,266.7); 16,080 active customers = 14,000 returning + 2,080 new; 2,080 new = 10,400 installs x 20% first order rate; new customers about 13% of active (2,080 / 16,080 = 12.9%; the tool's verdict prints 13%); a 50% jump in first orders is the first order rate going from 20% to 30%, which adds 1,040 new customers (10,400 x 10 points) and takes the north star from 17,267 to 18,383, +6.5% (the tool's what-if), which is 50% of new customers' 12.9% share, 6.47%, because a part that is added in moves the total only by its share; a 10% rise in orders per active customer adds 10.0% (its bar); the on-time rate at 91% can rise only 9.9% before it reaches 100% (1 / 0.91 = 1.0989; the tool's verdict); three inputs sit directly under the north star (active customers, orders per active customer, on-time rate). Real: three to five input metrics under one north star, a rule of thumb, not a survey, from Julia Sholtz's guide on Amplitude's blog, 20 Aug 2024 (meta.json benchmark "3 to 5"; research/playbook-sources.md line 68; the page, re-read on 29 Nov 2026, says "Inputs are a set of three to five influential, complementary factors"). Build: the first tangelo.txt (commit f924f5e, unchanged through 2a89b5c) had 41,800 returning customers and 31,000 installs, so 48,000 active customers and a north star of 51,542 (48,000 x 1.18 x 91% = 51,542.4); Tangelo's reorder card test, also invented, held 41,870 returning customers over 14 days (20,912 control plus 20,958 with the card), and 6,984 of the 20,912 in control ordered within 7 days, 33.4% (skills/experiment-readout/examples/tangelo/input/request.md); the fix set 14,000 returning customers, about a third of 41,870 (41,870 x 33.4% = 13,985), and 10,400 installs, so returning and new customers stay at 87% and 13% of active customers on both versions (41,800 / 48,000 = 87.1% and 14,000 / 16,080 = 87.1%; 6,200 / 48,000 = 12.9% and 2,080 / 16,080 = 12.9%); the current tool run on both files prints the same bars (+10.0%, +9.9%, +8.7%, +1.3%, +1.3%) and the same +6.5% what-if, and so does the tool as committed at f924f5e and at 2a89b5c on the first file (root 51,542, what-if +6.458%), so the bars printed the same before and after the fix. Date: the facts review and the fix, 29 Nov 2026 (landed in commit feec78e).
Names: Tangelo (an invented grocery delivery app), Vireo (invented, for the counterexample), the metric tree tool in the playbook of the AI Workflow Handbook, Julia Sholtz, Amplitude.
Cost: My first Tangelo tree counted 41,800 returning customers as active every week, about three times what the invented case's own test supports, so its north star read 51,542 orders a week instead of 17,267; every bar looked the same either way, and a facts review caught it, not the tool. The worked cases are invented. The tool cannot say which input your team can move, by how much or at what cost; it raises one input at a time and holds the rest, so its bars are a ranking, not a forecast; it holds only exact formulas, so influences stay out of the maths; it cannot check your tree against your dashboard; its what-if changes one input by a percentage, so an input at zero cannot move; and it decides whether a percentage stops at 100% from the input's name alone.
Counterexample: When every input multiplies, shares decide nothing: in Vireo, also invented, recaps shared per week is meetings recorded x recap opened rate x shared rate, all four inputs tie at +10.0% for a 10% rise, and the choice comes down to room, since an 88% opened rate can rise only 13.6% before 100% while a 19% shared rate has far more.
Reader action: Before the next planning round, write your north star as the inputs that multiply or add up to it, make the top match last week's dashboard, then read each input's 10% bar and try the change your team thinks it can make.
-->

## Draft

A 50% jump in first orders lifts the north star 6.5%.

A 10% rise in orders per active customer lifts it 10%. That is the worked case in my free metric tree tool: Tangelo, an invented grocery delivery app.

Tangelo's north star is weekly orders delivered on time: 16,080 active customers, times 1.18 orders each, times a 91% on-time rate. That makes 17,267 a week.

New customers, the ones placing a first order, are 2,080 of the 16,080, about 13%. They are added in, so they move the total only by their share: a 50% jump adds 1,040 and takes the north star from 17,267 to 18,383.

Orders per active customer multiplies straight through, so 10% there is 10% at the top. The on-time rate multiplies too, but at 91% it can rise only 9.9% before it hits 100%.

The tool is for one decision: which input gets the quarter's work. It raises each input by 10% in turn, ranks them, and lets you try the change your team thinks it can make. It cannot know what your team can move.

Julia Sholtz's 2024 guide on Amplitude's blog puts three to five inputs under a north star, as a rule of thumb. Tangelo has three directly under it.

What I got wrong: my first Tangelo tree had 41,800 returning customers active every week. Tangelo's own A/B test, also invented, held 41,870 returning customers over 14 days, and only 33.4% of its control group ordered within 7 days.

A facts review caught it on 29 November 2026. The fix put returning customers at 14,000, about a third, and cut installs in proportion. The north star fell from 51,542 orders a week to 17,267.

Every bar, and the 6.5%, printed the same before and after, because returning and new customers stayed at 87% and 13% of the total. The bars see shares, not counts.

The tool runs in your browser, and nothing you paste into it leaves the page.

Takeaway: check the top of your tree against your dashboard, then let the 10% bars rank the inputs.

#ProductManagement #NorthStarMetric #Metrics

## First comment

The metric tree tool, three worked cases and the sources: /playbook/metric-tree/

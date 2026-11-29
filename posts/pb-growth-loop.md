---
title: "No loop input beat 10% more traffic. Sign-ups still rose 72%"
slug: pb-growth-loop
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/growth-loop/page.md
publishAt: 2027-01-21T01:00:00Z
platforms: linkedin
tags: growth-loops, product-management, growth-modelling
media: /hub/og/play-growth-loop.png
---

<!-- EVIDENCE
Claim: Over the 26 weeks its worked case models, Larkspur's sharing loop loses every 10% test to 10% more trials from other channels, yet its weekly trials settle 72% above other channels alone; so the 10% tests only rank which loop input to push, and where weekly sign-ups settle decides whether a loop multiplies your other channels or is one more channel, judged on cost.
Moment: On 29 Nov 2026 the growth loop play was reviewed and fixed. Its first version, committed that day in f924f5e (12:05 UTC) and 495e1d6 (12:10 UTC) on the session branch claude/playbook-a-plus, said at step 5 of hub/content/plays/growth-loop/page.md: "Compare the top lever with 10% more traffic. If no loop lever beats it, the loop is a channel, and you judge it on what it costs." Its own Larkspur case fails that test: in that version the 10% tests gave other channels +10.0%, retention +8.0%, each step of K +6.5%, and a 10% longer cycle cost 5.3%, so by the page's rule the loop was a channel, though weekly sign-ups settle at 1.72 times other channels. That version's tool did not apply the page's rule: its read for Larkspur went on 26-week amplification (1.62) and did not call the loop a channel, while its "input that matters most" tile named Other channels, +10.0%. The fix, in the working tree from 14:07 UTC and committed in feec78e at 14:19 UTC the same day, rewrote step 5 to judge a loop by where weekly sign-ups settle (one more channel when under 10% above other channels) and moved the tool's verdict to the same line (r.settle < 1.1 in render()); the fixer's report credits that settle rule to the logic reviewer.
Numbers: Worked case, invented, all from run() in hub/src/js/plays/growth-loop.js (fixed version, feec78e) on the larkspur controls in hub/content/plays/growth-loop/meta.json (seed 6600, shares 1.5, reach 3, conv 0.06, cycle 10, retention 0.55, horizon 26, cost 0), run in Node on 29 Nov 2026 the way scripts/plays-check.mjs runs it, in body order. Hook, "10% more traffic": the seed test (seed x 1.1), change 0.1000, printed +10.0%. Hook, "No loop input beat" (and later "Every loop input loses"): over 26 weeks the five loop tests give retention +7.98% (printed +8.0%) and shares, reach, sign-up rate and the cycle +6.49% each (printed +6.5%), all under +10.0%. Hook, "Sign-ups still rose 72%": weekly sign-ups in week 26 are 11,376.8 (the read prints 11,377) against 6,600 a week from other channels, 72.4% more; the settle level is 1.7241 times, also 72.4% above. "The rule I first wrote for it would have called that loop a channel": the first version's step 5, quoted under Moment, applied to this case. 6,600 new trials a week from other channels: seed 6600 (the case brief bases it on the September test's 19,738 trials in three weeks). 1.5 pages every 10 days: shares 1.5 per cycle, cycle 10 days. 3 viewers: reach 3. 6% of them: conv 0.06. 55% of new trials still active a week later: retention 0.55. "My guesses": the case brief calls the loop's inputs guesses. K 0.27 per 10-day cycle: kFactor 1.5 x 3 x 0.06 = 0.27. About 1.56 times while active: tripsPerLife(10, 0.55) = 0.7 / 0.45 = 1.5556, printed 1.56. 0.42 more: life = 0.27 x 1.5556 = 0.420. 1.72 times other channels: settle = 1 / (1 minus 0.42) = 1.7241, printed 1.72. 11,379 instead of 6,600: seed x settle = 11,379.3, printed in the chart caption as 11,379 a week. "The 10% tests, over 26 weeks": horizon 26. "Always adds exactly 10%: it is the yardstick": sign-ups are linear in the seed; the tool's caption says 10% more from other channels always gives exactly 10% more sign-ups. Retention from 55% to 60.5% adds 8.0%: the retention test, 0.55 x 1.1 = 0.605, change +7.98%; "the best loop input" is the tool's "loop input that matters most". 6.5% each: shares, reach and sign-up rate (K x 1.1) and going round 10% more often (cycle / 1.1), each +6.49%. "If no loop input beats 10% more traffic, the loop is a channel, judged on what it costs": step 5 of page.md in f924f5e and 495e1d6. 29 November 2026: the date of the review and the fix (feec78e, 14:19 UTC). "Under 10% above your other channels": the verdict's line, r.settle < 1.1 in render(), and step 5 of page.md since the fix. Real-world figures in the body: none.
Names: Larkspur (an invented planning tool for product teams, CASES in hub/site.config.mjs) and its share-by-link loop (trial admins share view-only pages; the step where a viewer starts a trial is one the model adds, as the case brief says); K, the sign-ups an active user brings each trip round the loop; the loop model (hub/src/js/plays/growth-loop.js) in the growth loop play of the PM playbook in the AI Workflow Handbook (/playbook/growth-loop/).
Cost: My first version told readers at step 5 that a loop losing every 10% test to more traffic is a channel. By that rule its own Larkspur case, settling 72% above its other channels, was one, and I did not see it until the play was reviewed. The model measures nothing: Larkspur's five loop inputs are guesses, and the viewer-to-trial step does not exist in the case. It holds K constant, so it misses the decay as a loop runs out of people within reach; it starts with nobody active, so it leaves out the users a product already has; retention falls by the same share every week, so a flattening curve is worth more than it shows; the delay from a share to the sign-up it brings is fixed at one week; K is an average, so it cannot see a loop carried by a few heavy sharers; the 10% tests compare 26-week totals, so they depend on the horizon (at 104 weeks Larkspur's retention test gives +10.4% and beats the +10.0% from other channels); the 10% settle line is the tool's own threshold, not a published standard; and it does not net out referred people who would have joined anyway. Larkspur, Vireo, Tangelo and every worked-case number are invented. The privacy line covers the tool: growth-loop.js and _lib.js make no network request and store only the chosen case id in localStorage; the page's GoatCounter tag, when it is set up, counts page views and does not read the inputs.
Counterexample: Where a loop settles says whether it multiplies, not how soon. An input set I ran for this note, not a worked case: 1,000 a week from other channels, K 0.08 (1 share x 2 reached x 4%) on a 28-day cycle with 95% still active a week later settles at 1.67 times other channels, yet in week 26 weekly sign-ups are 1,355, 1.36 times. And Tangelo, also invented, is a case where losing every test does go with a channel: its refer-a-friend loop loses every test (retention 70% to 77% +0.7%, the other four +0.3%, against +10.0%) and settles only 3.2% above other channels, so the read calls it one more channel, judged on cost: $20 a referred customer, $61,129 for the loop's 3,056 sign-ups over 26 weeks.
Reader action: Before anyone builds a sharing or referral loop, put your guesses for shares, reach, sign-up rate, cycle and retention into the loop model, read where weekly sign-ups settle before the 10% tests, then measure the top input on today's users.
-->

## Draft

No loop input beat 10% more traffic. Sign-ups still rose 72%.

That is Larkspur, an invented planning tool, in a free loop model I built. The rule I first wrote for it would have called that loop a channel.

The model is for one call: whether a loop multiplies your other channels or is one more channel, judged on cost.

Larkspur gets 6,600 new trials a week from other channels. Trial admins share view-only pages, and the loop adds a step Larkspur lacks: a viewer starts a trial.

My guesses: each active admin shares 1.5 pages every 10 days, each page reaches 3 viewers, 6% of them start a trial, and 55% of new trials are still active a week later. That makes K 0.27 per 10-day cycle.

So each new trial goes round the loop about 1.56 times while active and brings 0.42 more, and those bring more in turn. Weekly trials settle at 1.72 times other channels: 11,379 instead of 6,600.

Then the 10% tests, over 26 weeks. 10% more trials from other channels always adds exactly 10%: it is the yardstick. Retention from 55% to 60.5% adds 8.0%, the best loop input. 10% more shares, reach or sign-up rate, or going round 10% more often: 6.5% each.

Every loop input loses. The loop is still a multiplier.

What I got wrong: the first version of my playbook page said that if no loop input beats 10% more traffic, the loop is a channel, judged on what it costs. I had turned a test of which input to push into a verdict on the whole loop.

Fixed on 29 November 2026, after a review. Now the line is where weekly sign-ups settle: under 10% above your other channels, a loop is one more channel.

The model runs in your browser, and nothing you type into it leaves the page.

Takeaway: the 10% tests rank which input to push; where weekly sign-ups settle tells you whether the loop is worth building.

#ProductManagement #GrowthLoops #Growth

## First comment

The loop model, three worked cases and the sources: /playbook/growth-loop/

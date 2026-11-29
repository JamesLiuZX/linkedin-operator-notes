---
title: "43% of trials that made six plans in week one paid"
slug: pb-aha-moment
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/aha-moment/page.md
publishAt: 2027-01-11T01:00:00Z
platforms: linkedin
tags: activation, retention, product-management
media: /hub/plays/aha-moment/carousel.pdf, /hub/og/play-aha-moment.png
---

<!-- EVIDENCE
Claim: Ranking first-week actions by a score that counts reach picks the action onboarding should push and test first, where sorting by conversion picks a power-user trait; the score still needs a reach check, because a rare action can score above the line the finder calls worth testing, as Larkspur's six or more plans do (6% reach, score 0.25).
Moment: On 29 Nov 2026 a review of the aha moment finder found that the first version of its page said the Matthews score handles the small-group trap ("it is high only when an action both separates stayers from leavers and is reached by enough users"), and that its verdict named a rare top action the best candidate with no warning. The pre-fix code, re-run from git on a table where the top action reaches 6% of users, did exactly that, and its 11 tests passed. The fix the same day rewrote the page (the score is not a full guard, so check each candidate's reach) and made the verdict warn when under 10% of users reach the top action. Editor's re-check, 29 Nov 2026: HEAD's 11 tests pass on HEAD's code; on a made-up 1,000-account table whose top action reaches 6% (score 0.55), HEAD's verdict calls it the best candidate in the default tone with no reach warning, and the current code uses the warn tone and the small-group sentence. HEAD's Larkspur data was different (outcome retained_week4, a view-link column), and there six or more plans scored 0.22, also third and also above 0.15, so the admission holds for the page as first written; the post quotes today's 0.25.
Numbers: Worked case, invented, from hub/src/js/plays/aha-moment.js run() on hub/content/plays/aha-moment/data/larkspur.csv, loaded with loadPlays() the way scripts/plays-check.mjs loads it, run on 29 Nov 2026: 1,240 trial workspaces; staying means paying within 30 days (outcome column paid_within_30d), and 11.3% did (140 of 1,240); six or more plans in week one, the first 7 days (plans_created_7d at least 6, which the hook calls "made six plans"): 72 of 1,240 workspaces, 6% (5.8%), and 43% of them paid (31 of 72, 43.1%), score 0.25 (0.249), third in the ranking, and the highest pay rate at any threshold the finder tries. Not the highest in the raw CSV: the finder stops at each action's 95th percentile (6 for plans), and seven or more plans paid 50% (31 of 62 workspaces, counted from the file), so the hook states the six-plan figure, not "the best conversion rate"; a second active person in the first 7 days (teammates_active_7d at least 1): 23% of workspaces (283 of 1,240, 22.8%), 35% of them paid (98 of 283, 34.6%) against 4.4% of the rest (42 of 957), score 0.40 (0.401), about 8 times the rate of the rest (7.9, printed as "about 8 times" by the tool's verdict); sending an invite in the first 7 days (invites_sent_7d at least 1): score 0.30 (0.302), second, and every workspace with a second active person had sent one (283 of 283, the tool's measured overlap, printed as 100%). Tool constants in hub/src/js/plays/aha-moment.js: up to twelve thresholds per action (thresholds()); 0.15, the score the finder calls a lead worth testing (the figure caption in render()); 10%, the reach under which the verdict now warns (strongRead()). Real: users who hit the activation milestone should retain at a rate at least 2x better than those who do not, a rule of thumb from Lenny Rachitsky and Yuriy Timen, "What is a good activation rate", Lenny's Newsletter, 25 Oct 2022 (the play's benchmark card; wording checked on the page on 29 Nov 2026, and again by the editor the same day: "Users who hit your activation milestone should retain at a rate at least 2x better than those who do not", listed as a test of a good activation metric, and the same page applies "at least 2x" to "long-term retention and/or monetization", which is why setting it beside Larkspur's paid outcome holds), hence 2022 in the text. Date: the review and the fix, 29 November 2026.
Names: Larkspur (an invented planning tool for product teams), Tangelo (an invented grocery app, in the counterexample only), Lenny Rachitsky, Yuriy Timen, Lenny's Newsletter, the Matthews correlation coefficient, the aha moment finder, the playbook in the AI Workflow Handbook.
Cost: The first version of my page claimed the score handles the small-group trap, and my first verdict named a rare top action the best candidate with no warning; the tool's 11 tests passed with it, none of the three worked cases has a rare action on top, and a review caught it. The worked cases are invented. The finder shows correlation, not cause: it cannot tell a lever from a symptom such as app opens, and it cannot run the test that shows whether a nudge moves retention. It scores one action at a time, never combinations; it tries whole-number thresholds from 1, up to twelve per action and only up to each action's 95th percentile, so it needs counts or 0 and 1 flags, not shares or averages, and never shows Larkspur's seven or more plans (62 workspaces, 50% paid); it needs a 0 or 1 outcome from cohorts old enough to have one; it does not check a threshold on a later cohort for you; and its reach warning is a fixed 10% line, so a rare action can still rank first.
Counterexample: A good score can still point at a symptom, and no score catches that: in Tangelo, an invented grocery app, app opens at 9 or more in the first 14 days come second with 0.34, and pushing notifications to raise them adds opens, not value.
Reader action: Before the next onboarding change, export one row per new account (first-week action counts and a 0 or 1 outcome the business already decides on, from cohorts old enough to have it), run the finder, and read the top three with how many accounts reach each before choosing one to test.
-->

## Draft

43% of trials that made six plans in week one paid.

Larkspur is an invented planning tool. Only 72 of its 1,240 trial workspaces got there.

Making six plans is the wrong action to push in onboarding.

It is a trait of power users, not a moment most trials can reach.

I added an aha moment finder to my playbook for one decision: which early action onboarding should push first.

Paste one row per new account. It tries each early action at up to twelve thresholds and scores it against who stayed, with a Matthews correlation. For the same gap in stay rates, the score is lower when few accounts reach an action.

In the Larkspur case, staying means paying within 30 days. 11.3% did.

Ranked first, scoring 0.40: a second active person in the first 7 days. 23% of workspaces had one, and 35% of those paid, against 4.4% of the rest.

That is about 8 times the rate. Lenny Rachitsky and Yuriy Timen's rule of thumb, from 2022: users who reach the activation milestone should retain at least 2x better than the rest.

Second, scoring 0.30: sending an invite. Every workspace with a second person had sent one, because an invite is the only way in today. So onboarding can push the invite. The score shows correlation, not cause, so test the push first.

What I got wrong: my page first said the score handles the six-plan trap, high only when enough accounts reach an action. It only partly does. Six plans scores 0.25: third, but above the 0.15 the finder calls a lead worth testing. And if a rare action came top, the verdict called it the best candidate, with no warning.

A review caught both on 29 November 2026. The page now says to check reach yourself, and the verdict warns when under 10% of accounts reach the top action.

It runs in your browser. Nothing you paste leaves the page.

Takeaway: rank early actions by a score that counts reach, then check the reach yourself before onboarding pushes one.

#ProductManagement #Activation #Retention

## First comment

The finder, its three worked cases and the sources: /playbook/aha-moment/

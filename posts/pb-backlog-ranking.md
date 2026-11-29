---
title: "The top RICE score was 19,400. Don't build it yet"
slug: pb-backlog-ranking
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/backlog-ranking/page.md
publishAt: 2027-01-18T01:00:00Z
platforms: linkedin
tags: prioritisation, product-management, rice-scoring
media: /hub/og/play-backlog-ranking.png
---

<!-- EVIDENCE
Claim: When the top RICE score rests on interviews or less, it is the item to get evidence on, not the one to start building: with confidence set from the evidence held and the order rerun 2,000 times, the ranker's read for Vireo (invented) is to get evidence on the 19,400 draft-first recap before anyone builds or ships it, and to start the build with Slack share, 13,590, in the top 3 in 93% of runs.
Moment: On 29 Nov 2026 a review of the backlog ranker found that its first version, committed that day in f924f5e (12:05 UTC) and 495e1d6 (12:10 UTC), let an item resting on interviews be the one to start: const strong = (it) => it.conf >= 0.4, under the comment "Where to start: the top item, unless it rests on opinion or a single request." Run in Node on that version's own Vireo data, its read began "Start with Draft-first recap: it is first in 57% of runs and in the top 3 in 95%.", though that version's case brief said the recap's test split was broken, and Vireo's experiment readout (skills/experiment-readout/examples/vireo/readout.json, dated 19 Nov 2026, unchanged since 7ed8f66) says "Do not ship on this result." The fixer's report says that for this rule it took the facts reviewer's fix over the logic reviewer's ("Vireo's readout says do not ship the recap"): the bar to start became usage data or better (export const STRONG = 0.6), present in feec78e (14:19 UTC) and the final 0b50f25 (14:27 UTC). The read now opens "Draft-first recap scores highest, but on interviews alone, and it is first in 60% of runs: get evidence before anyone builds or ships it. Start the build with Slack share, which is in the top 3 in 93% of runs."
Numbers: Worked case, invented, all from run() in hub/src/js/plays/backlog-ranking.js (final version, 0b50f25) on hub/content/plays/backlog-ranking/data/vireo.csv, run in Node on 29 Nov 2026 the way scripts/plays-check.mjs runs it (loadPlays data, 2,000 runs, seed 20260), in body order. Hook, "19,400": the draft-first recap's RICE, 97,000 hosts a quarter x 2 (high) x 0.4 (interviews) / 4 person-weeks, the highest of the 8 items. "Sean McBride wrote up at Intercom": his RICE post on the Intercom blog; the body gives no year. The live page, the benchmark card ("Intercom, 2018") and research/playbook-sources.md date it 5 Jan 2018, but the Wayback Machine's availability API returns a capture of the same post at blog.intercom.com/rice-simple-prioritization-for-product-managers/ from 10 Oct 2017 (status 200), so 2018 is not the year he wrote it up (checked 29 Nov 2026). Ladder "opinion 10%, interviews 40%, usage data 60%, a test 80%, a launch measured elsewhere 90%": LADDER in backlog-ranking.js (0.1, 0.4, 0.6, 0.8, 0.9), the play's own percentages, not Gilad's (page.md, Sources); the request rung, 20%, is left out of the body. "2,000 times": RUNS = 2000. "Top 3": topK(8) = 3. "KDD 2012" and "about 1 in 3": the benchmark card in hub/content/plays/backlog-ranking/meta.json, source "Kohavi and others, KDD 2012", ideas tested at Microsoft that improved the metric they were designed to improve, Microsoft's own figure, first reported in 2009 (research/playbook-sources.md: "Only about a third"). Checked in the PDF on 29 Nov 2026: page 2 of Kohavi, Deng, Frasca, Longbotham, Walker and Xu, "Trustworthy Online Controlled Experiments: Five Puzzling Outcomes Explained" (KDD 2012), says "we shared the statistic that only one third of ideas tested at Microsoft improved the metric(s) they were designed to improve". The sentence is reworded so it does not repeat pb-test-plan's (17 Dec 2026) word for word. "13,590 at 90% confidence": Slack share's RICE, 30,200 hosts a quarter x 1 (medium) x 0.9 / 2 person-weeks; its evidence cell is "launched", the 90% rung, because the case brief says the same share is already live for Microsoft Teams users and was measured there. "93%": Slack share is in the top 3 in 1,868 of 2,000 runs (0.934), printed 93%. "Third on paper": the mobile app's RICE, 99,000 x 3 (massive) x 0.1 (opinion) / 5 = 5,940, rank 3 of 8. "37%": the mobile app is in the top 3 in 731 of 2,000 runs (0.3655), printed 37% by the tool's share(); its watch note reads "it holds a place in the top 3 in only 37%". "29 November 2026": the date of the review and the fix (feec78e, 14:19 UTC; 0b50f25, 14:27 UTC). "My first version": f924f5e and 495e1d6, quoted under Moment. Real-world figures in the body: one, the 1 in 3. Takeaway, "in your top 3": the start rule in compute(), order.slice(0, K).find(strong), looks for usage data or better only among the top 3 on paper.
Names: Vireo (an invented AI meeting-recap app, CASES in hub/site.config.mjs), its draft-first recap, Slack share, Microsoft Teams (where Vireo's same share is live and was measured, in the invented case brief), its mobile app; RICE, Sean McBride, Intercom; Ron Kohavi, Microsoft, KDD; Itamar Gilad's Confidence Meter (the idea the ladder is inspired by; its percentages are the play's own, as page.md's Sources say); the backlog ranker (hub/src/js/plays/backlog-ranking.js) in the playbook of the AI Workflow Handbook (/playbook/backlog-ranking/).
Cost: I set the bar to start a build at interviews, so my first version told Vireo to start with an item whose own test readout says do not ship, and I did not catch it; a review did. The worked cases are invented: Vireo, Tangelo, Larkspur and every number in them. What the ranker cannot do: check that the items serve one goal; check reach, impact or effort, which it takes as typed, so one wrong reach can reorder the list (before the fix, Larkspur's share by link had a reach of 14,900, and usage analytics, on opinion alone, scored highest); measure its own ladder, whose percentages are the play's choice, not data; model a bias every estimate shares, since the runs redraw reach and effort by spreads it assumes (log-normal, sigma 0.35 and 0.45) and impact by one step, and keep confidence as written; know whether new evidence will back the estimates (its "least evidence that would settle it" assumes it does). A typed percentage overrides the ladder, and effort must be in person-weeks. The privacy line holds for the tool: backlog-ranking.js and _lib.js make no network request, keep pasted text out of the link, and store only the chosen case id in localStorage; the page's GoatCounter tag is off (there is no hub/subscribe.json, and no workflow sets HUB_GOATCOUNTER) and, once set up, counts page views and clicks on the links marked data-goatcounter-click, never pasted text.
Counterexample: When the top item already rests on usage data or better, the top score is where to start: Larkspur, also invented, starts with share by link (34,200, tested from 7 to 27 September 2026), first in 96% of runs and in the top 3 in over 99%, and Tangelo's reorder card (18,700, on a test) is first in 79%. And when two items that both rest on usage data or better swap places often, the read does not ask for more evidence: it calls the scores simply close and says to decide on strategy, or on which is cheaper to undo.
Reader action: Before the next planning meeting, replace the confidence column with the best evidence you hold for each item (opinion, request, interviews, data, test or launched), paste the list into the ranker, start the build with the highest item in the top 3 that rests on usage data or better, and get evidence on the items above it.
-->

## Draft

The top RICE score was 19,400. Don't build it yet.

It belongs to the draft-first recap at Vireo, an invented AI meeting-recap app, in my free backlog ranker. Its A/B test had a broken split, so the only evidence it can count is interviews.

The ranker scores with RICE, which Sean McBride wrote up at Intercom. You write the evidence you hold, and my own ladder, inspired by Itamar Gilad's Confidence Meter, sets the confidence: opinion 10%, interviews 40%, usage data 60%, a test 80%, a launch measured elsewhere 90%.

Then it ranks the list 2,000 times, redrawing reach, effort and impact, and counts how often each item makes the top 3.

The low rungs are low on purpose. Of the ideas tested at Microsoft, only about 1 in 3 improved the metric they were designed to improve, Ron Kohavi and colleagues reported at KDD 2012.

The read for Vireo: get evidence on the recap before anyone builds or ships it, and start the build with Slack share. It scores 13,590 at 90% confidence, because the same share already runs for Vireo's Microsoft Teams users and was measured there. It makes the top 3 in 93% of runs.

The mobile app sits third on paper, with a massive impact on opinion alone. It holds a top 3 place in only 37% of runs.

What I got wrong: I set the bar to start a build at interviews. So my first version told Vireo to start with the recap, while the recap's own test readout said: do not ship on this result.

A review caught it on 29 November 2026. The bar is now usage data or better.

Interviews tell you the problem is real. They do not show that the build moves the number.

The ranker runs in your browser, and nothing you paste into it leaves the page.

Takeaway: build the highest item in your top 3 that rests on usage data or better, and get evidence on anything above it.

#ProductManagement #Prioritisation #ProductStrategy

## First comment

The ranker, its three invented cases (Vireo is the third tab) and the sources: /playbook/backlog-ranking/

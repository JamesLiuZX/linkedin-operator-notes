---
title: "8 projects under a $120m sales target are not a strategy"
slug: pb-strategy-page
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/strategy-page/page.md
publishAt: 2027-01-25T01:00:00Z
platforms: linkedin
tags: product-strategy, product-management, strategy
media: /hub/plays/strategy-page/carousel.pdf, /hub/og/play-strategy-page.png
---

<!-- EVIDENCE
Claim: A strategy page that puts targets where the diagnosis and the guiding policy should be, lists actions under them and rules nothing out has not made a choice yet; the invented Tangelo page is exactly that, and the strategy checker scores it 10 out of 100 with 4 must-fix findings.
Moment: On 29 Nov 2026 the facts review of the strategy checker (verdicts/strategy-page.facts.json in that session's scratchpad, issue 0) ran a page of platitudes through the tool as it stood before the fix: diagnosis "Competition is intensifying, so we must move faster than ever.", policy "Put the customer at the heart of everything we do.", actions "Increase customer retention", "Deliver a great experience for every customer" and "Get closer to our customers", We will not "Do anything that does not fit our values". It scored 100 with no findings, and the read began "This page makes choices: a diagnosis with a cause, a policy that says how, 3 actions that follow from it and 1 thing you will not do." Reproduced the same day with run() on the first committed version (d002894, 11:51 UTC) and on the version the reviews read (2a89b5c: the same rules as d002894, only message wording changed; the tool is unchanged in 09d272d, the parent of feec78e): 100 and no findings on both. With "so" swapped for "and", both versions give a No cause finding (score 90), so the diagnosis passed on the word "so": that version's CAUSE pattern counted any bare "so". The fix that day (the fix report: "The read: it no longer claims what word overlap cannot know"; fluff "adds 11 phrases"; "so", "as" and "since" count as a cause only when they give a reason) is in feec78e, on the session branch claude/playbook-a-plus, not yet on master. On the working tree the same page scores 76 with 5 findings (1 must-fix, 4 worth a look), its policy line gets none, and the read begins "Close. Fix the must-fix finding first: the diagnosis names no cause."
Numbers: Worked case, invented, from run() in hub/src/js/plays/strategy-page.js on hub/content/plays/strategy-page/data/tangelo.md, 29 Nov 2026: "8 projects" and "8 actions" are the 8 lines under # Coherent actions (data lines 9 to 16; the Too many actions finding reads "8 actions"); "$120m" and "reach $120m in annual sales" are the policy line (data line 6), flagged Goal posing as a policy; "10 out of 100" is the score (r.score 10; 90 points lost: No trade-off 20, No cause 10, Target not diagnosis 8, Goal posing as a policy 15, Fluff 10, Vague action 12, Too many actions 6, Does it follow? 9); "names no cause" is the read's own wording ("the diagnosis names no cause and states a target"); "25%" and "2027" are the diagnosis's second line, "We need to grow weekly orders by 25% by the end of 2027." (data line 3), flagged Target, not diagnosis; "4 must-fix findings" is r.bad 4 (No cause, Target not diagnosis, Goal posing as a policy, No trade-off) and "16 more worth a look" is r.warn 16; "sends Tangelo back to the diagnosis" is the read's "Start again from the diagnosis", and "asks for the $120m to move under Goals" is the Goal posing as a policy fix, "Move the number to a # Goals part". Rumelt's kernel is named from page.md, The idea, with no number. Real-world, from the play's first benchmark card (meta.json benchmarks[0], "Under half", source Ask Gib, 2025): Gibson Biddle, VP of Product at Netflix (his Ask Gib page; the facts review corrected "head of product" to this), wrote "Even world-class product organizations get it right less than half the time" about product strategies, closing his table of Netflix product strategies, of which he says only five achieved their objectives; in A summary of my product strategy frameworks, Ask Gib, dated 5 Mar 2025, checked by the facts review and fetched again by the editor on 29 Nov 2026. The card calls it his estimate from his years at Netflix, his judgement, not a survey, and says it is why he treats each strategy as a hypothesis with a proxy metric; "in 2025" is that post's date, and "less than half the time" is the figure. Build: "29 November 2026" is the date of the review and the fix; "my first version" and "100 out of 100" are the platitude page's score in d002894 and 2a89b5c; "76 out of 100", "five findings" and "Close" are that page's score, findings and read on the current tool (r.score 76, r.findings.length 5, r.bad 1, r.warn 4); "two people who will disagree" is page.md, Run it this week, step 7. Media: the carousel (hub/static/hub/plays/strategy-page/carousel.pdf, 7 slides, rendered 14:05 UTC on 29 Nov 2026, after the tool's last change at 13:58 and the content's at 14:03) repeats Tangelo's 10, 4 and 16 and the read, and prints two benchmark cards: Biddle's "Under half" and Reforge's "20 to 25%" (Product Strategy is Really About Offense vs. Defense, Reforge blog, 21 Jun 2022: for ongoing investments such as core experience improvements, "consider constraining to 20% to 25% of your overall investments" "as a generic heuristic"), which the editor checked at source on 29 Nov 2026. The share card carries no numbers.
Names: Richard Rumelt and his kernel (diagnosis, guiding policy, coherent actions), Gibson Biddle, Netflix, Ask Gib, Reforge (its card is on the carousel only), the strategy checker (hub/src/js/plays/strategy-page.js), the playbook in the AI Workflow Handbook, Tangelo (an invented grocery app).
Cost: My first version gave a page of platitudes 100 out of 100 and told it "This page makes choices"; its diagnosis passed the cause check on the word "so", and a review found it, not me. After the fix that page still scores 76, its read begins "Close", and its policy line still passes. The checker reads words, not ideas: it cannot tell whether a diagnosis is right, whether an action follows from the policy (Does it follow? only looks for one shared word, and Tangelo's basket action passes only because "customers" matches "customer-centric"), or whether a trade-off costs anything. It flags only the wording on its own lists, and it still flags some good lines: 4 of the 15 strong lines the reviewers wrote, and 1 of 15 on the fixer's held-out set. Its points are its own weights, and bet scores are the writer's own on the tool's own 1 to 5 scale, which it only adds and ranks. Tangelo, Larkspur, Vireo and their rivals Castell and Parley are invented. The privacy line is scoped to what is pasted into the checker: strategy-page.js and hub/src/js/plays/_lib.js make no network request; a link to a result holds only the case and the settings, and once the box is edited the link opens the tool without the result; localStorage keeps only the chosen case id; and the site's optional GoatCounter counter is off in the current build.
Counterexample: A page can pass every check and still have no edge. Vireo, also invented, scores 100 with no findings, yet rivals in its own teardown already ship three of its four bets, which score 2 or less on hard to copy. And a page close to right can lose most of its points to one line: Larkspur, also invented, scores 82 because its policy carries "Grow trial-to-paid conversion to 18% by December 2027."; moved under # Goals, the same page scores 97.
Reader action: Before the next planning meeting, paste your strategy page into the checker, move every number out of the diagnosis and the policy into # Goals, write two lines under # We will not, then give the page to two people who will disagree and ask which line they would argue against.
-->

## Draft

8 projects under a $120m sales target are not a strategy.

That is the strategy page of Tangelo, an invented grocery app. My free checker scores it 10 out of 100.

The checker looks for Richard Rumelt's kernel (diagnosis, guiding policy, coherent actions) and a list of what you will not do.

Tangelo's diagnosis says the market is changing fast and names no cause. Its second line is a target: grow weekly orders by 25% by the end of 2027.

The policy is a goal: become the most customer-centric grocery app in the country and reach $120m in annual sales.

Under it, 8 actions. Nothing is ruled out.

That is 4 must-fix findings and 16 more worth a look. The checker sends Tangelo back to the diagnosis, and asks for the $120m to move under Goals.

Gibson Biddle, once VP of Product at Netflix, wrote in 2025 that even the best product organisations get a product strategy right less than half the time. An estimate from his Netflix years, not a survey.

A diagnosis that names a cause can at least be tested.

What I got wrong: on 29 November 2026, a review ran a page of platitudes through my first version. It scored 100 out of 100, and the read began "This page makes choices".

The diagnosis, "Competition is intensifying, so we must move faster than ever", passed my cause check on the word "so".

That page now scores 76 out of 100, with five findings, and the read begins "Close". Its policy, "Put the customer at the heart of everything we do", still passes.

The checker reads words, not ideas. Treat each finding as a question, then give the page to two people who will disagree.

It runs in your browser, and nothing you paste into it leaves the page.

Takeaway: name what is in the way and why before the approach, and keep the numbers under Goals.

#ProductManagement #ProductStrategy #Strategy

## First comment

The strategy checker, its template, three worked cases and the sources: /playbook/strategy-page/

---
title: "The survey's optimal price point was $15. Neither segment's was"
slug: pb-price-range
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/price-range/page.md
publishAt: 2027-01-14T01:00:00Z
platforms: linkedin
tags: pricing, product-management, van-westendorp
media: /hub/plays/price-range/carousel.pdf, /hub/og/play-price-range.png
---

<!-- EVIDENCE
Claim: A price survey pooled across segments can put the optimal price point on today's price while neither segment's own optimal point is near it, so read each segment against the others before keeping one price, and leave what a price earns to a price test, because the four questions ask nobody to buy.
Moment: On 29 Nov 2026 a review and fix of the price range finder took out a sentence the tool had shown on the Vireo case in every committed version since the first (d002894 to 495e1d6): "One price leaves money with team or loses solo, so price them as separate plans". The play's own page, from its first commit (f924f5e, 14 minutes after d002894), said the method asks no purchase question. The fix (commit feec78e) gives the ranges as the reason instead: the team's optimal point, $21.50, is above the solo range, which ends at $20.00, and the verdict now says to consider separate plans. The old sentence never went live: the play has never been on origin/master, the site deploys from master (deploy-site.yml), and no deploy has run since 28 Nov 2026 (gh run list, checked 29 Nov 2026).
Numbers: Worked case, invented, from hub/src/js/plays/price-range.js run() on hub/content/plays/price-range/data/vireo.csv with the vireo controls in hub/content/plays/price-range/meta.json (segment all, check 15), as scripts/plays-check.mjs runs it: 150 answers used, none left out; pooled acceptable range $10.00 to $25.00 (van Westendorp's original crossings; the narrower convention gives $13.00 to $20.00); pooled optimal price point $15.00; by segment, solo 91 hosts, range $7.50 to $20.00, optimal point $11.50; team 59 hosts, range $14.00 to $34.00, optimal point $21.50; the verdict's test prices, solo near $12.00 and team near $22.00; both segments under 100 answers, so the tool says to treat their ranges as a first look (ENOUGH = 100 in the tool; page.md "Run it this week" step 1 asks for at least 100 answers per segment). Case input: the Pro plan at $15 a month per host today (the vireo brief and its check control in meta.json). The four questions: the method's four price questions (page.md, The idea; Wikipedia lists the same four). Derived by me from those outputs: $15 is inside both segment ranges ($7.50 to $20.00 and $14.00 to $34.00) and near neither optimal point ($3.50 above $11.50 and $6.50 below $21.50, where the tool calls a price close to the optimal point only within 5%); the team's optimal point, $21.50, is above the top of the solo range, $20.00, which is the condition the tool's split verdict checks, and it is also above the top of the solo range on the narrower convention ($15.00); $22 is 83% above $12 (22 / 12 = 1.833). Real: a premium edition typically priced 50 to 100% above the base edition, Kyle Poyar's rule of thumb, given without a source, so a heuristic and not a survey (Growth Unhinged, "Your pricing is (probably) broken", 22 Oct 2025, https://www.growthunhinged.com/p/your-pricing-is-broken, the play's third benchmark card in meta.json). Date: the fix, 29 Nov 2026 (commit feec78e, 2026-11-29 14:19 UTC). The old sentence is reproduced by running commits d002894's and 495e1d6's price-range.js on the same vireo data.
Names: Peter van Westendorp's price sensitivity meter, Kyle Poyar, Growth Unhinged, the price range finder, the playbook in the AI Workflow Handbook, Vireo (an invented AI meeting recap app).
Cost: My first version's verdict told the Vireo case that one price "leaves money with team or loses solo", a money claim a survey with no purchase question cannot support, and it stayed beside my own page saying the method asks no purchase question until the fix on 29 Nov 2026. The worked cases are invented. The finder reads stated prices only: it cannot say what a price earns, how many people will buy, or which price to charge; it does not size the price test; segments under 100 answers, as both of Vireo's are, give rough ranges; and tools that cross the curves the other way report a narrower range ($13.00 to $20.00 on Vireo).
Counterexample: With one kind of buyer the pooled range is the thing to test: Larkspur, also invented, 120 workspace admins and no segment column, puts the optimal point at $12.50 with today's $12 seat price inside the $8.00 to $20.00 range, and the tool suggests testing $12.50 against $17.00.
Reader action: Before the next pricing review, add one segment question to the price survey (plan, team size or use), paste the answers into the finder, and check each segment's optimal point against the other's range before you defend one price.
-->

## Draft

The survey's optimal price point was $15. Neither segment's was.

For 91 solo hosts it was $11.50. For 59 team hosts, $21.50.

Vireo, an invented AI meeting recap app, charges $15 a month per host for Pro today.

It is a worked case in my free price range finder. The decision: keep one price, or test a solo plan and a team plan.

Pooled, 150 hosts' answers to van Westendorp's four price questions give an acceptable range of $10 to $25.

The optimal point, where the too cheap and too expensive curves cross, is exactly $15. Read alone, that looks like a reason to keep the price.

Split, the solo range runs $7.50 to $20 and the team range $14 to $34.

Today's $15 is inside both and near neither optimal point. The team's optimal point sits above the top of the solo range.

So the tool suggests two plans to test: solo near $12, team near $22.

For scale, Kyle Poyar's rule of thumb (Growth Unhinged, October 2025) prices a premium edition 50 to 100% above the base. $22 is 83% above $12.

Each segment is under the 100 answers I ask for, so the tool calls their ranges a first look.

What I got wrong: my first version's verdict on Vireo said, "One price leaves money with team or loses solo, so price them as separate plans".

Nobody in the survey was asked to buy anything, so it cannot show money left behind. My own page said as much: the method asks no purchase question.

A review and fix on 29 November 2026, before the play went live, took the money claim out. The verdict now gives the ranges as its reason and says to consider two plans.

The finder runs in your browser, and nothing you paste into it leaves the page.

Takeaway: split a price survey by segment before you defend one price, then let a price test say what each price earns.

#ProductManagement #Pricing #SaaS

## First comment

The price range finder, three worked cases and the sources: /playbook/price-range/

---
title: "7 risk controls for one AI tool. 14 for the other"
slug: pb-ai-risk-tier
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/ai-risk-tier/page.md
publishAt: 2027-01-04T01:00:00Z
platforms: linkedin
tags: ai-governance, risk-management, product-management
media: /hub/og/play-ai-risk-tier.png
---

<!-- EVIDENCE
Claim: In the check, an AI use case's tier starts from what a failure would do and complexity never moves it alone (MAS Response to Feedback 7.9), so a product manager who tiers the use case before the risk review knows which controls belong in the delivery plan from week one.
Moment: On 29 Nov 2026 a review of the risk tier check found that picking an EU AI Act Annex III use (5(b) or 5(c)) lifted the tier to High on its own, while the note above it said every input after the first box only adds flags and controls and never changes the tier. My own test expected that lift, so the tests passed. The pick now raises an open item asking the reader to tick the floor box if the AI makes or materially informs credit or insurance decisions on individuals. Bug in the first committed version (495e1d6), fix and new test in bf84b9d.
Numbers: 7 and 14 controls are worked-case results from run() in hub/src/js/plays/ai-risk-tier.js on the case controls in hub/content/plays/ai-risk-tier/meta.json (invented, 29 Nov 2026). Policy search: vendor model, Complexity High, Impact Low, Reliance Low, tier Low, 7 controls (1 to 7). Credit limit agent: vendor model, Impact, Complexity and Reliance High, tier High (set by impact, held by the credit floor), 14 controls, formal independent validation before deployment among them (control 13). Twelve questions: the tool's QUESTIONS list. 3 dimensions: what MAS expects every AI use case's risk materiality assessment to cover at a minimum, impact, complexity and reliance (MAS Guidelines on Artificial Intelligence Risk Management, para 4.12). 2026: the year those guidelines were issued (7 October 2026, on their cover). 7 October 2027: the date they take effect (para 1.8).
Names: Monetary Authority of Singapore (MAS), its Guidelines on Artificial Intelligence Risk Management (para 5.19: formal independent validation before deployment at high materiality) and its Response to Feedback (7.19: no formula; 7.9: complexity does not decide on its own), EU AI Act Annex III, AI Workflow Handbook, the risk tier check, Brindle (an invented bank) with its Policy search and Credit limit agent cases.
Cost: My first version let the Annex III pick set the High floor against the form's own words, and a test I wrote pinned it until a review caught it. The rules are my synthesis of MAS's three dimensions, not a MAS formula (MAS prescribes none), and the firm's control function approves the rating. The tool cannot see a firm's own method, data or controls, cannot tell whether basic governance applies, and only knows what the reader answers. It is an indicative self-assessment, not legal or regulatory advice. At Low, the 7 listed controls are a baseline: the tool's own verdict adds that, outside basic governance, MAS also expects scaled-down testing, independent review and vendor checks, so the post says "7 baseline controls", never that 7 is enough. The answers stay in the browser tab (sessionStorage) and are never sent; the page's email form, once set up, does send what is typed into it, so the post scopes the privacy line to the answers. Brindle and all three worked cases are invented.
Counterexample: A firm whose control function already has an approved rating method rates by that method, and these rules can disagree with it. A firm on MAS's basic-governance route (para 2.3), or one outside financial services, may not need a per-use-case tier at all.
Reader action: Before the next AI feature's risk review, answer the twelve questions for it and take the tier and the controls list to the control function before anyone sets a launch date.
-->

## Draft

7 risk controls for one AI tool. 14 for the other.

Both run on vendor models at Brindle, an invented bank in my new risk tier check. Both score High on complexity.

The difference is what a failure would do.

Policy search answers staff questions from internal policies, and staff read the cited passage before they act. Impact Low, tier Low, 7 baseline controls.

The credit limit agent proposes limit increases for an analyst to approve, then messages each customer itself. Impact High, tier High, 14 controls, formal independent validation before launch among them. A floor in the rules keeps AI that informs credit decisions about people at High anyway.

So the tier tells a product manager what goes into the delivery plan from week one. At High, book the validation before you promise anyone a date.

The check is built on the 3 dimensions the Monetary Authority of Singapore expects every AI use case's risk assessment to cover, at a minimum, in its 2026 guidelines for financial institutions: impact, complexity and reliance. They take effect on 7 October 2027.

MAS prescribes no formula, so the rules are mine and shown with every result. Twelve questions in. Out come the tier, the rule that set it, the controls and a memo for your control function. It proposes the tier. Your control function approves it. None of it is legal advice.

What I got wrong: in my first version, picking an EU AI Act high-risk use from a dropdown lifted the tier to High on its own. The note above it said it never changes the tier. My own test expected the lift, so the tests passed. A review caught it. Now the pick raises an open item asking whether the floor applies.

It runs in your browser, and your answers stay there.

Takeaway: tier the use case before the risk review, and let the tier set the plan.

#ProductManagement #AIGovernance #RiskManagement

## First comment

The risk tier check, three worked cases and the sources: /playbook/ai-risk-tier/

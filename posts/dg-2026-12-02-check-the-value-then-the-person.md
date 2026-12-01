---
title: "Phone agents: 98% on a benchmark, 10.5% on everyday tasks"
slug: dg-2026-12-02-check-the-value-then-the-person
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-02-check-the-value-then-the-person.md
publishAt: 2026-12-02T01:00:00Z
platforms: linkedin
tags: ai, payments, fintech, digest
digest: 2026-12-02-check-the-value-then-the-person
media: /digests/2026-12-02-check-the-value-then-the-person/carousel.pdf, /digests/2026-12-02-check-the-value-then-the-person/cover.png
---

<!-- EVIDENCE
Claim: in the window 29 Nov to 1 Dec 2026, a benchmark paper showed phone agents fail mostly on the steps that carry a value between apps, while AWS shipped three controls that sit outside the agent (a checkout approval bound to exact terms, a rule engine, a per-person dollar cap on model spend), and each checks only one thing: AWS's own guide says the checkout approval does not authenticate the buyer.
Moment: AWS's AgentCore payments developer guide, read on 2 Dec 2026: "Buyer approval fixes the terms of a payment. It doesn't authenticate the buyer."
Numbers: PhoneBench v1 submitted 30 Nov 2026; 98% on AndroidWorld and 82% on MobileWorld GUI tasks (the field, per the abstract); 10.5% for the best model on PhoneBench-Hard, mean over three tries; 2.8% the most any model solves on all three tries; 178 tasks; 13 apps; up to 89% of ordinary steps against at most 18% of value-carrying steps; 32% of MobileWorld GUI tasks and 14% of audited AndroidWorld tasks accept a wrong end state; AgentCore checkout announced 29 Nov 2026 per PYMNTS, reported 1 Dec 2026 by PYMNTS and The Paypers; an approval works once and expires 15 minutes after confirmation; 5 regions; USD and EUR; Greenlight preview published 1 Dec 2026, 17 companies named; Bedrock Gateway gated preview published 1 Dec 2026, limits per user, group or IAM role; smart routing 40% to 50% lower inference cost (AWS early results) and 57% (a monday.com claim AWS quotes), neither used in the post; Udemy course rated 5.0 from 18 ratings, 205 students, 4h 42m, 48 lectures, updated 10/2026; Strands Agents course 14 videos, about 2 hours, posted 15 Jul 2026; 7 Udemy pages tried, 5 failed to load.
Names: PhoneBench, arXiv, Owais Aijaz, AndroidWorld, MobileWorld, AWS, Amazon Bedrock AgentCore payments, Stripe, PayPal, Amazon Pay, PYMNTS, The Paypers, AWS Greenlight, Strands Box, LoanLogics, Delta Air Lines, Salesforce, ServiceNow, Paylocity, Amazon Bedrock Gateway, smart routing, AWS CloudTrail, Okta, Microsoft Entra ID, monday.com, Nasdaq, Robinhood, ITPro, The Neuron, Anthropic, Udemy, Architect@AWS, AWS Builder Center, Strands Agents.
Cost: three of the four items are one vendor's launches; I could not open AWS's checkout announcement, the Greenlight docs, the Bedrock Gateway product page or the PhoneBench full text, so the 29 Nov date is PYMNTS's and I do not know which model topped PhoneBench; the window's biggest headline, Anthropic delaying its next frontier model, is left out because I could not verify it; both course picks are from the AWS world, the free one dates from July and the Udemy one rests on 18 ratings; 5 of 7 Udemy pages failed to load.
Counterexample: a team whose agents never carry values between apps or move money, or that already makes buyers sign in again before any agent checkout, gets nothing new here; and PhoneBench used stand-in apps on an emulator, so a narrow agent on one well-tested form may do far better than 18%.
Reader action: this week, for each step where an agent moves money, name who checks the value and who checks the person; show every carried value to a person before it moves; authenticate the approver yourself; give each agent its own role and budget; test agents with checks that reject any change you did not ask for.
-->

## Draft

Phone agents: 98% on a benchmark, 10.5% on everyday tasks.

That gap comes from PhoneBench, posted to arXiv on 30 Nov. The agents slip where a number or a name has to travel between apps, which is exactly where money moves.

Four items from 29 Nov to 1 Dec 2026:

1. PhoneBench's hard split has 178 tasks across 13 apps, graded by code. Top models clear up to 89% of ordinary steps and no more than 18% of value-carrying ones. Older test checkers pass wrong answers too: 14% of audited AndroidWorld tasks.

2. AWS opened agent checkout on Stripe, PayPal and Amazon Pay. A buyer confirms merchant, items and total in a widget AWS hosts, and AWS stores a signed mandate. Its guide is plain about the limit: that approval does not prove who the buyer is.

3. AWS Greenlight, now in preview, compiles plain-English rules into checks that an engine outside the agent runs against every action.

4. Amazon Bedrock Gateway, in gated preview, halts requests once a user, group or IAM role uses up its dollar budget, and CloudTrail records every change to a limit.

New courses worth an evening:
· Build Production-Ready AI Agent on AWS with AgentCore, Udemy, 5.0 from 18 ratings, updated October
· AWS's free 14-video Strands Agents course, human-approval hook included, from July

My read: every new control checks one thing. The approval checks the total. The cap checks dollars. What agents get wrong is the value they carried, and only a person reading the screen catches that. I could not open AWS's own checkout announcement, only its docs and two trade reports.

Takeaway: for each step where an agent moves money, name who checks the value and who checks the person.

#AI #FinTech #Payments

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-02-check-the-value-then-the-person

## X thread

Phone agents reach 98% on AndroidWorld, but the best model on PhoneBench's everyday multi-app tasks solves 10.5%. The miss is the step that carries a value between apps.

That weekend AWS let shopping agents take payment. Its docs say the buyer's approval is not authentication.

---

1/ PhoneBench, posted 30 Nov: 178 hard tasks across 13 apps, graded by code that rejects any other change. The best models finish up to 89% of ordinary steps and at most 18% of steps that carry a value. None solves more than 2.8% on all three tries.

---

2/ It audited the old benchmarks too: 32% of MobileWorld GUI tasks and 14% of audited AndroidWorld tasks accept a wrong end state. A headline score can count a wrong answer as a pass.

---

3/ AWS AgentCore payments, announced 29 Nov per PYMNTS: shopping agents take payment through the merchant's Stripe, PayPal or Amazon Pay account. The buyer approves the exact merchant, items and total in an AWS-hosted widget, and AWS records a signed mandate.

---

4/ From AWS's guide: "Buyer approval fixes the terms of a payment. It doesn't authenticate the buyer."

Anyone holding the approval link can confirm it. If you need proof a specific person approved, authenticate them yourself.

---

5/ AWS Greenlight, in preview since 1 Dec: plain-language rules become deterministic checks, run by an engine outside the agent's harness against every action. Support for systems of several agents comes later.

---

6/ Amazon Bedrock Gateway, gated preview, 1 Dec: a dollar limit per user, group or IAM role. Requests stop before they reach a model, and every limit change is recorded in CloudTrail. It caps model spend, not what the agent does with money.

---

Two courses for building the checks:

Build Production-Ready AI Agent on AWS with AgentCore, Udemy, rated 5.0 from 18 ratings, updated Oct 2026
Building AI agent harnesses with Strands Agents, AWS, free, 14 videos with a human-approval hook, from Jul 2026

---

Each control checks one thing. For every step where an agent moves money, name who checks the value and who checks the person. Neither should be the agent.

Full digest with every source: /digest/2026-12-02-check-the-value-then-the-person

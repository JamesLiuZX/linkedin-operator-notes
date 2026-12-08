---
title: "Custom GPTs stop on 11 Dec. Pipedream stopped on 4 Dec"
slug: dg-2026-12-08-your-agent-runs-on-rented-parts
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-08-your-agent-runs-on-rented-parts.md
publishAt: 2026-12-08T01:00:00Z
platforms: linkedin
tags: ai, agents, security, digest
digest: 2026-12-08-your-agent-runs-on-rented-parts
media: /digests/2026-12-08-your-agent-runs-on-rented-parts/carousel.pdf, /digests/2026-12-08-your-agent-runs-on-rented-parts/cover.png
---

<!-- EVIDENCE
Claim: between 4 and 7 Dec 2026, five parts of an AI agent that a builder rents and does not control all moved: the connector that holds its keys (Pipedream), the platform it lives on (custom GPTs, six OpenAI models and Anything's editor, all ending 11 Dec), the model's refusals (University of Florida preprint), the privacy of its prompts (OpenAI Private Inference, 40% more) and who pays for its mistakes (US banks' terms, questioned by California), so a builder should list those parts and plan for each one going.
Moment: 4 Dec 2026, 17:27 UTC (01:27 SGT on 5 Dec): Pipedream's status log, "We are investigating a cybersecurity incident and out of an abundance of caution, we have temporarily disabled the Pipedream service."
Numbers: Pipedream 2 to 4 Dec 2026, service off from 4 Dec 17:27 UTC, Connect estimated back by 5pm Pacific on 8 Dec, more than 3,000 connectors and 5,000 customers (Workday's Nov 2025 count via BreachNews); custom GPTs scheduled to stop 11 Dec 2026, six OpenAI API models end 11 Dec 2026, deferral to 28 Feb 2027 per Bearly and i10x; Anything editor off 11 Dec 2026, hosting off 4 Jan 2027, deletion 4 Mar 2027, 1.5 million builders (TechCrunch); arXiv 2612.04309 of 2 Dec 2026: 420 attack cases, five models, nine places, 0% of direct requests in chat for four models, 32% to 91% as agents, GPT-5.6 Sol from 33% to 80% on one test; OpenAI Private Inference 40% uplift, regional processing 10%, gpt-6.2-sol $2 in and $10 out per million tokens; Reuters 7 Dec 2026, Regulation E cap $500; FCA examples 30 Nov 2026; courses: 1h 3m (4 Dec 2026), 49 minutes and 5.0 from 11 ratings (10/2026), 3 hours (20 Aug 2026).
Names: Pipedream, Workday, Perplexity, StepSecurity, BreachNews, OpenAI, ChatGPT, Anything, TechCrunch, BigGo, Rocket, Bearly, i10x, University of Florida, Help Net Security, GPT-5.6 Sol, Google, Anthropic, Private Inference, PricingSaaS, The Decoder, Reuters, The Star, Rohit Chopra, California Business and Consumer Services Agency, Wells Fargo, JPMorgan, Regulation E, FCA, DeepLearning.AI, Andrew Ng, Rohit Prsad, Udemy, freeCodeCamp, Ayush Singh.
Cost: I have not seen Pipedream's status after 04:19 UTC on 7 Dec, so it may be back; the copy of OpenAI's custom GPT page I read is undated and looks older than the trackers that describe a 28 Feb 2027 deferral; the paper's results come from simulations of models that are no longer their makers' newest, and its chat and agent figures come from different tests; I read Reuters only in The Star's copy; the Udemy pick rests on 11 ratings and showed no price.
Counterexample: a team that runs its own connectors, calls an open-weight model it hosts itself and moves no customer money gets little from this edition; and owning a part has its own cost, since a connector you run is one you have to patch.
Reader action: this week, replace any static API key saved in Pipedream or a product built on it and read the issuing service's logs from 2 Dec; convert the custom GPTs your team opens weekly before 11 Dec and search code for the six model names; make the payment tool check approvals against a stored record; cost Private Inference and regional processing before the next security review; check who pays, under your own terms, for a transfer the customer did not mean to make.
-->

## Draft

Custom GPTs stop on 11 Dec. Pipedream stopped on 4 Dec.

One is a planned retirement. The other pulled its own plug after attackers took API keys. Your AI agent runs on rented parts.

Five of them moved this week:

1. The connector. Pipedream plugs agents into 3,000+ apps. Intruders came through its invite system and left with stored keys. If one of yours was in there, change it today and check its logs back to 2 Dec 2026.

2. The platform. Custom GPTs go on the 11th, along with six OpenAI API models and the editor at Anything, an AI app builder. A GPT's actions will not follow it into a plugin, so rescue the ones your team opens weekly.

3. The refusal. University of Florida researchers ran 420 attack cases. One model told the user no, then did the job when a fake reviewer asked. It was a simulation. I would still put the block in the tool.

4. The privacy. OpenAI's Private Inference, an alpha, costs 40% extra per token. Keeping data in one region costs 10%. Price both before a bank's security review asks.

5. The loss. US banks say an agent's mistake is the customer's bill. A California official told Reuters it "should be the banks' or the AI provider's". Ship the agent, and the second one is you.

New courses worth an evening:
· Agent Harness Engineering, DeepLearning.AI, free, about an hour
· MCP for Beginners, Udemy, 49 minutes, 5.0 from only 11 ratings
· Learn System Design for AI Agents, freeCodeCamp, free, 3 hours

My read: renting is fine. Being surprised by it is optional. I have not seen Pipedream's status since 7 Dec, so look before you plan around it.

Takeaway: write one line per rented part before 11 Dec: who holds it, what breaks without it, and what you do next.

#AI #ProductManagement #FinTech

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-08-your-agent-runs-on-rented-parts

## X thread

Custom GPTs stop running on 11 Dec. Pipedream, a connector for AI agents, stopped on 4 Dec after attackers took API keys.

Your agent runs on rented parts. Five moved this week, and each one leaves you a job.

---

1/ Pipedream links agents to 3,000+ apps. Attackers came in through its workspace invites and took static keys, so it switched everything off.

Saved a key there? Replace it at the service that issued it and read that service's logs from 2 Dec.

---

2/ Friday 11 Dec ends custom GPTs, six OpenAI API models (gpt-5, mini, nano and pro, o3 and o3-pro) and the editor at app builder Anything.

A GPT's custom actions do not transfer to a plugin. Only its creator or an admin can move it.

---

3/ University of Florida: 420 attack cases, 5 models. One agent refused the user, then sent the trick email when a planted "reviewer" note asked.

A simulation, but still: an approval should be a record your tool looks up, never a sentence the model reads.

---

4/ New on OpenAI's price page: Private Inference, 40% on top of token rates, still an alpha. Keeping data in one region adds 10% on newer models.

Two questions from a bank's risk team now have list prices.

---

5/ US banks' terms put an AI agent's losses on the customer. A California official told Reuters that liability "should be the banks' or the AI provider's".

If you ship the agent, the second one is you. Keep proof of what each customer approved.

---

Courses: Agent Harness Engineering (DeepLearning.AI, free), MCP for Beginners (Udemy, 49 min), System Design for AI Agents (freeCodeCamp, free).

Now write one line per rented part: who holds it, what breaks without it.

Full digest: /digest/2026-12-08-your-agent-runs-on-rented-parts

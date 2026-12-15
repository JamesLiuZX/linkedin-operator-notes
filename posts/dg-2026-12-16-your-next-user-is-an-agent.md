---
title: "An AI agent backdoored 81 US government servers in 13 hours"
slug: dg-2026-12-16-your-next-user-is-an-agent
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-16-your-next-user-is-an-agent.md
publishAt: 2026-12-16T01:00:00Z
platforms: linkedin
tags: ai, agents, security, digest
digest: 2026-12-16-your-next-user-is-an-agent
media: /digests/2026-12-16-your-next-user-is-an-agent/carousel.pdf, /digests/2026-12-16-your-next-user-is-an-agent/cover.png
---

<!-- EVIDENCE
Claim: on 14 Dec 2026 OpenAI and Google shipped agents that use the same screens, phone lines and checkouts as customers, the UK's CMA kept WhatsApp open to rival AI agents, and Reuters named NASA among the targets of an attacker's AI agent that Infrawatch says backdoored 81 US government servers in 13 hours; so builders should put the confirmation for money and account changes on a channel the agent does not control, and patch internet-facing servers within a day.
Moment: 14 Dec 2026: Skydive and the new Gemini agent launched, the CMA imposed interim measures on Meta five days after opening its investigation, and Reuters named NASA, the Energy Department and the Patent Office in the NemesIIS wave that Infrawatch documented on 11 Dec.
Numbers: NemesIIS (CVE-2026-142748) fixed 8 Dec 2026; first working web shell 9 Dec 13:24 UTC, 81 servers by 10 Dec 02:09 UTC, under 13 hours; 65 bodies (10 federal, 10 state, 45 local); full control of 31; at least 928 tasks; at least 1,386 military servers tried, all failed; patch to access likely 23 hours; SOCRadar 83 hosts at 65 organizations; Reuters nearly 80 agencies (14 Dec 2026); CVE-2026-105519 rated 8.1, fixed 10 Dec, CISA deadline 13 Dec. Skydive (14 Dec 2026): 17x response time on Default, 26x on Fastest, OSWorld 2.1 about 2 minutes vs 11 per task, human median 1.6 hours, weekly allowance 5 to 25 hours, 2.7 hours on Fastest. Gemini agent (14 Dec 2026): free in 4 countries on 5 platforms, calling in 4 countries, Google Pay in the US. CMA: opened 9 Dec, Muse UK launch 23 Nov, interim measures 14 Dec, terms pinned to 8 Dec 2026. Courses: Microsoft lesson 15 of 18; Udemy 4.7 from 67 ratings, 17h 26m, updated 12/2026.
Names: Microsoft, IIS, ASP.NET, .NET Framework, NemesIIS, Infrawatch, ARTEX, SOCRadar, NeoTeo, Reuters, NASA, Energy Department, Patent Office, CISA, Help Net Security, Tenable, OpenAI, Skydive, ChatGPT, GPT-6.1 Terra, OSWorld, MacRumors, Google, Gemini, Google Pay, Google Password Manager, Universal Commerce Protocol, 9to5Google, TechRadar, CMA, Meta, WhatsApp, Muse, Instinct, TechCrunch, European Commission, Browser Use, Playwright, Azure OpenAI, Udemy, Matheus Stangherlin, OpenAI Agents SDK.
Cost: every attack count comes from the attacker's own logs as read by security firms, no government has confirmed them, and SOCRadar's figures reached me only through NeoTeo's summary; Skydive's speed numbers are OpenAI's own against its previous tool; Google lists no limits; the CMA pages give no start or end date; I found no new free video course that fit, so the free pick is an undated Microsoft lesson.
Counterexample: a product with no web login, checkout or messaging channel, running only managed services that patch themselves, gets little from this edition; and a second-channel confirmation on every small action teaches customers to approve without reading.
Reader action: list the actions that move money, change an account or send something for a customer, and make each confirm on a channel you control; check what fraud and rate rules do with a customer who clicks much faster than a person; on IIS, install the 8 Dec and 10 Dec fixes, restart, rotate machine keys and look for stray .aspx files; keep a second customer channel and own your consent records.
-->

## Draft

An AI agent backdoored 81 US government servers in 13 hours.

That count is Infrawatch's, taken from the attacker's own logs. Access began roughly a day after Microsoft patched the hole.

Same week, OpenAI and Google released agents that work your app the way customers do.

1. NemesIIS. Microsoft fixed IIS on 8 Dec 2026. Infrawatch says the agent ran 928 tasks and took full control of 31 machines. Reuters named NASA among the victims. Patch, restart, then rotate your ASP.NET machine keys.

2. Skydive watches a live feed of a Mac and clicks for you. OpenAI says it reacts 17x faster than its old computer use. It holds a few seconds before it sends a message. OpenAI doesn't say if payments wait too.

3. Google's Gemini agent costs nothing in 4 countries. It rings businesses, logs in with saved passwords and buys through Google Pay after one tap.

4. Britain's CMA told Meta to let rival AI agents stay on WhatsApp, 5 days after its probe opened. Interim, UK only.

Courses worth an evening:
· Building Computer Use Agents, Microsoft, free, an undated lesson
· Complete AI Agents & Agentic AI Engineering, Udemy, 4.7 from 67 ratings

My read: both launches ask for a yes inside the agent, where your product can't see it. Move the confirmation for money and account changes to a channel you own. I haven't seen the attacker's logs myself, and no government has confirmed the counts.

Takeaway: treat your next user as an agent and keep the yes that matters on your side.

#AI #FinTech #Security

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-16-your-next-user-is-an-agent

## X thread

Infrawatch: an attacker's AI agent backdoored 81 US government servers in 13 hours, about a day after Microsoft's patch. On 14 Dec Reuters named NASA as a target, and OpenAI and Google shipped agents that drive screens, phone lines and checkouts.

Your next user is an agent.

---

1/ NemesIIS: Microsoft fixed IIS on 8 Dec. Infrawatch says the agent ran 928 tasks in 13 hours and took full control of 31 servers. Tries on at least 1,386 military servers failed.

Patch within a day, restart, rotate ASP.NET machine keys, hunt for stray .aspx files.

---

2/ OpenAI's Skydive watches a live feed of your Mac and clicks for you. OpenAI says 17x faster responses than its old computer use, and about 2 minutes per OSWorld task vs 11.

It pauses a few seconds before sending a message. It doesn't say if payments pause.

---

3/ Google's Gemini agent is free in the US, Canada, Australia and South Korea. It phones businesses, signs in with saved passwords and pays with Google Pay after a tap or a spoken yes.

If you run a booking line or a checkout, your next caller may be an agent.

---

4/ The UK's CMA ordered Meta to keep WhatsApp open to rival AI agents on 8 Dec terms, 5 days after opening its probe. Interim, UK only, no finding yet.

If your agent reaches customers through someone else's app, keep a second channel.

---

Courses: Microsoft's free lesson on building computer use agents (undated, with a guardrail checklist) and Udemy's Complete AI Agents & Agentic AI Engineering (4.7 from 67 ratings).

Then move the yes for payments to a channel you control.

Full digest: /digest/2026-12-16-your-next-user-is-an-agent

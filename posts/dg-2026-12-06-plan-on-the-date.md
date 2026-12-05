---
title: "Chrome plans to distrust P-256 CA keys from 15 Mar 2027"
slug: dg-2026-12-06-plan-on-the-date
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-06-plan-on-the-date.md
publishAt: 2026-12-06T01:00:00Z
platforms: linkedin
tags: ai, security, cryptography, digest
digest: 2026-12-06-plan-on-the-date
media: /digests/2026-12-06-plan-on-the-date/carousel.pdf, /digests/2026-12-06-plan-on-the-date/cover.png
---

<!-- EVIDENCE
Claim: on 3 to 5 Dec 2026, four things that set a builder's next deadlines arrived with a date and without the detail: Chrome set 15 Mar 2027 to stop trusting ECDSA P-256 CA keys and named no reason beyond urgency; OpenAI and Anthropic said unreleased models found weaknesses in some internet cryptography, named none, and pulled their own migration into the first half of 2027; DoorDash said attackers used automated AI tools to get in, gave no count, and the FBI widened its warning on AI attack frameworks; and New York DFS asked 26 questions on how consumer AI agents prove a customer authorized them, with answers due 16 Feb 2027.
Moment: Google's Chrome Security Team post, timestamped 22:26 UTC on 3 Dec 2026 (06:26 SGT on 4 Dec): "As of March 15, 2027, Chrome intends to stop trusting Certification Authority (CA) keys using ECDSA P-256 (secp256r1)."
Numbers: Chrome cutoff 15 Mar 2027, post dated 3 Dec 2026; a little more than half of certificates issued last month carried a P-256-derived key and CTLogs.dev tracks more than 60 CAs using P-256 (Reuters, 4 Dec 2026); Firefox protects 52% of TLS handshakes with post-quantum key exchange, supported since Oct 2024 (gHacks, 3 Dec 2026); OpenAI and Anthropic statement 5 Dec 2026, own migration in the first half of 2027, NSA announcement 2 Dec 2026; DoorDash access 22 Oct to 25 Nov 2026, 34 days (BleepingComputer 3 Dec, SecurityWeek 4 Dec 2026); FBI public service announcement 5 Dec 2026, earlier FLASH 13 Nov 2026, 5 frameworks named by CISA (The Hacker News, 5 Dec 2026); NYDFS letter 3 Dec 2026, 26 questions, answers due 16 Feb 2027; freeCodeCamp course 5 hours, published 1 Dec 2026; 24 Udemy course pages tried, 12 failed to load, none qualified.
Names: Google, Chrome, Chrome Security Team, Mozilla, Firefox, Reuters, The Star, CTLogs.dev, Netwrix, BleepingComputer, gHacks, Cloudflare, OpenAI, Anthropic, NIST, NSA, CNSA 1.0, ML-KEM, X25519MLKEM768, P-384, DoorDash, SecurityWeek, The Hacker News, FBI, CISA, ARTEX, New York Department of Financial Services, freeCodeCamp, Scrimba, Udemy.
Cost: I could not open the FBI's announcement on ic3.gov or Mozilla's own post, so the FBI wording and advice come from The Hacker News, and Mozilla's plan from gHacks and Reuters; the DoorDash access dates come from two news reports, not DoorDash's own pages, and DoorDash gave no count; the cryptography item rests entirely on the two labs' word; I read the NYDFS letter's footnotes only in summary; 12 of 24 Udemy pages failed to load and none of the rest qualified, so this edition carries one course instead of two or three.
Counterexample: a product with no web front end, no certificate chain through a P-256 CA, no consumer contact data and no agent acting for customers gets little from this edition; and Chrome's date may still move, since Google wrote "intends", while a cryptographer told Reuters nothing indicates a practical break of P-256 today.
Reader action: this week, check every certificate chain for a P-256 CA key and book replacements before 15 Mar 2027, pinned mobile apps included; ask each cryptography vendor for its post-quantum date and set your own; check whether your logs would catch 34 days of automated access, and alert on bulk record reads; draft answers to NYDFS questions 11, 13 and 15 before 16 Feb 2027.
-->

## Draft

Chrome plans to distrust P-256 CA keys from 15 Mar 2027.

Any site whose certificate chain runs through one gets a full-page warning. Google's only stated reason: urgency.

Four things from 3 to 5 Dec 2026, each with a date and almost no detail:

1. Certificates. Ask your CA or host today whether a P-256 key signs anything in your chain. Mozilla is leaving P-256 as well, with no cutoff yet. Pinned mobile apps need the new chain too.

2. Cryptography. On 5 Dec OpenAI and Anthropic said unreleased models found weaknesses in some internet crypto. NIST's post-quantum standards are fine, they say. They named no algorithm and will not publish methods. Their own migration lands in the first half of 2027.

3. AI-run intrusion. DoorDash says attackers got in with automated AI tools. Reported access: 22 Oct to 25 Nov, 34 days. Names, emails, phones and addresses; no cards or passwords. Then the FBI broadened its warning to the whole class of AI attack tools.

4. Consent. New York's financial regulator asked 26 questions about consumer AI agents, including how a firm proves the customer approved what an agent did. Replies due 16 Feb 2027.

New course worth an evening:
· Learn Cybersecurity for Back End Developers, freeCodeCamp, free, 5 hours on tokens, OAuth and rate limits

My read: nobody is publishing the details, so stop waiting for them. I could not open the FBI notice or Mozilla's post, and no Udemy course I could load cleared my bar this week.

Takeaway: put 15 Mar 2027 and 16 Feb 2027 on the roadmap now, and plan on those dates.

#AI #FinTech #Cybersecurity

## First comment

Full digest with every source, the carousel and the course pick: /digest/2026-12-06-plan-on-the-date

## X thread

Chrome plans to stop trusting CA keys on ECDSA P-256 from 15 Mar 2027. Sites whose chain uses one get a full-page warning.

Two days later OpenAI and Anthropic said unreleased models found weaknesses in some internet cryptography. They named no algorithm.

---

1/ Google's post (3 Dec) gives no reason beyond urgency and does not say P-256 is broken.

The work: ask your CA or host whether any certificate in your chain has a P-256 CA key, replace it before March, and ship pinned apps with the new chain.

---

2/ Mozilla is moving off P-256 too, with no cutoff yet. Per gHacks, Firefox already protects 52% of its TLS handshakes with post-quantum key exchange and will prefer P-384 where that is unavailable. Google wants hybrid ML-KEM (X25519MLKEM768) on.

---

3/ OpenAI and Anthropic, 5 Dec: the weaknesses sit in the underlying maths and have always existed. NIST's post-quantum standards are unaffected and there is no immediate threat, they say. Methods stay private. Their own systems move in the first half of 2027.

---

4/ DoorDash says attackers used automated AI tools to get in through a since-closed vulnerability. Reported access: 22 Oct to 25 Nov. Names, emails, phone numbers and addresses; no cards or passwords. No count of people affected.

---

5/ On 5 Dec the FBI widened its warning from one AI attack tool, ARTEX, to the whole class, per The Hacker News. Advice that fits most products: rate-limit high-impact APIs, alert on bulk record reads, swap long-lived credentials for short-lived tokens.

---

6/ New York's financial regulator, 3 Dec: 26 questions on consumer AI agents. Q13: how do you ensure an agent only does what the consumer authorized? Q15: how is that permission kept as evidence? Answers due 16 Feb 2027.

---

Course: Learn Cybersecurity for Back End Developers, free from freeCodeCamp, 5 hours on threat models, tokens, OAuth and rate limits.

Every item came with a date and no detail. Plan on the dates.

Full digest: /digest/2026-12-06-plan-on-the-date

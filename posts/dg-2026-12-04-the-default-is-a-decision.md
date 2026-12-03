---
title: "One EU deadline, three AI vendors, two opposite watermark defaults"
slug: dg-2026-12-04-the-default-is-a-decision
pillar: agents
section: agents
status: ready
derivedFrom: digests/2026-12-04-the-default-is-a-decision.md
publishAt: 2026-12-04T01:00:00Z
platforms: linkedin
tags: ai, regulation, security, digest
digest: 2026-12-04-the-default-is-a-decision
media: /digests/2026-12-04-the-default-is-a-decision/carousel.pdf, /digests/2026-12-04-the-default-is-a-decision/cover.png
---

<!-- EVIDENCE
Claim: on 2 and 3 Dec 2026, four things that decide an AI product's risk were set by someone other than the team shipping it: the EU's grace period for marking AI output ended while OpenAI and Mistral left API watermarking off by default and Anthropic marks Claude's API text; OpenAI turned its dots agents on by default in ChatGPT Enterprise workspaces; US agencies said AI labs disclosed discoveries affecting some cryptography in use without naming any; and Cato showed three zero-click Microsoft 365 Copilot leaks that went out through services around the assistant, one of them through a host left on Copilot's allow list.
Moment: OpenAI's EU text provenance page, read on 4 Dec 2026 SGT: an update dated 2 Dec 2026 says "Eligible text outputs from ChatGPT and Codex in the European Union now contain an invisible watermark", above an unchanged line: "Text watermarking will remain off by default in the API."
Numbers: Article 50(2) grace period for generative AI systems on the EU market before 2 Aug 2026 ended 2 Dec 2026 (Regulation (EU) 2026/1744, published 24 Jul 2026, in force 27 Jul 2026, per Cuatrecasas, Regulation AI and Law & Technology); Article 99(4) fine up to EUR 15 million or 3% of worldwide annual turnover, whichever is higher (lower for SMEs and small mid-caps), Article 99(3) up to EUR 35 million or 7% for Article 5 practices (AI Act Service Desk); OpenAI detection about 80% of 200-token and about 95% of 400-token passages at a 1% false-positive rate, and about 92% down to 66% after replacing 10% of words with synonyms, 17% after 25%; OpenAI page dated 5 Oct 2026 with a 2 Dec 2026 update; Mistral post dated 2 Dec 2026; dots post dated 2 Dec 2026, Enterprise at no extra charge through 13 Jan 2027, billing from 14 Jan; ONCD, NSA and CISA statement dated 2 Dec 2026; 8 companies' statement dated 2 Dec 2026; ReLeak published 3 Dec 2026, 3 chains, disclosed 29 Jul, 6 Aug and 20 Aug 2026, patched 15 Nov, 11 Nov and 17 Sep 2026, so 109, 97 and 28 days, CVE-2026-124115, CVE-2026-124132 and CVE-2026-78501, generated-file fetches one to eight minutes after the conversation; Stanford lecture 78 minutes, dated 1 Dec 2026 by Summify; Udemy course 5.0 from 1 rating, 7 students, 7h 20m, 50 lectures, updated 10/2026; 18 Udemy pages tried, 12 failed to load.
Names: EU AI Act, Article 50, Digital Omnibus on AI, Cuatrecasas, Law & Technology, Regulation AI, European Commission AI Act Service Desk, OpenAI, ChatGPT, Codex, dots, ChatGPT Wallet, Mistral, Mistral Vibe, Studio, Anthropic, Claude, Claude Code, C2PA, Office of the National Cyber Director, NSA, CISA, NIST, Amazon, Apple, Cloudflare, Google, Microsoft, Oracle, The Paypers, Cato Networks, Cato AI Labs, Aim Labs, EchoLeak, ReLeak, Microsoft 365 Copilot, Bing, Stanford CS329Z, Diyi Yang, Stanford Online, Summify, Udemy, Coursera, Edureka.
Cost: I could not read the EU regulation on EUR-Lex (an index page came back), Microsoft's advisories, BleepingComputer, CNBC, AppleInsider or CISA's copy of the guidance, so the 2 Dec legal reading rests on a law firm and two specialist sites, and the ReLeak patch dates and CVE numbers are Cato's; the crypto item has no finding in it because the agencies named none and I would not repeat press guesses; the dots item is OpenAI's own description and I did not read its safety and privacy pages; the Stanford lecture's details come from a summary page, and the Udemy pick rests on one rating; 12 of 18 Udemy pages failed to load.
Counterexample: a team that sends no generated content to EU users, runs neither ChatGPT Enterprise nor Microsoft 365 Copilot, and already uses hybrid post-quantum key exchange gets little here; and switching a watermark on does not make output traceable by itself, since OpenAI's own test drops detection to 66% after a 10% synonym swap and no vendor says its mark settles the customer's duty.
Reader action: this week, for each feature that generates content for EU users, write down the vendor and whether marking is on, and ask counsel whether you are the provider; decide before 14 Jan who keeps dots in a ChatGPT Enterprise workspace and with which connectors; list where the product uses public-key cryptography and ask each vendor for its NIST post-quantum date; list every service that processes an assistant's output and can make a network request, and test each one with injected content.
-->

## Draft

One EU deadline, three AI vendors, two opposite watermark defaults.

The EU's grace period for marking AI output ended on 2 Dec. Claude's API marks text. OpenAI's and Mistral's APIs leave it off unless you switch it on.

Four defaults from 2 and 3 Dec 2026, each one set by somebody else:

1. Marking. OpenAI now watermarks ChatGPT and Codex text in the EU, yet its API stays opt-in. Breaching the AI Act's transparency rules can cost up to 3% of global turnover. And a mark is thin proof: in OpenAI's own test, a 10% synonym swap cut detection from about 92% to 66%.

2. Agents. OpenAI opened dots to Plus, Pro and Business worldwide, and Enterprise workspaces got them switched on, free until billing starts 14 Jan. A dot reads mail, calendar and Drive on a schedule. It asks before sending or buying, not before reading.

3. Cryptography. NSA, CISA and the White House cyber office say AI labs disclosed discoveries affecting some cryptography in use, though not an immediate and widespread threat. Eight companies, Apple and Microsoft among them, backed a fast move to NIST's post-quantum standards. Nobody named an algorithm.

4. Output routes. Cato showed three zero-click ways an unopened email got Microsoft 365 Copilot to send data out, through Bing, a file backend and its code sandbox. Microsoft fixed all three by 15 Nov.

New courses worth an evening:
· Stanford CS329Z lecture 14 on prompt injection and guardrails, free, 78 minutes
· AI Governance Specialist on Udemy, an EU AI Act credit-scoring case, rated 5.0 from one review

My read: these are not scandals. They are settings without an owner. I could not open the EU legal text or Microsoft's advisories, only legal summaries and Cato's post.

Takeaway: this week, put a name next to four defaults: marking, agents, cryptography, and where your assistant's output can go.

#AI #FinTech #Cybersecurity

## First comment

Full digest with every source, the carousel and the course picks: /digest/2026-12-04-the-default-is-a-decision

## X thread

On 2 Dec the EU's grace period for marking AI output ended. Anthropic marks Claude's API text; OpenAI and Mistral leave API watermarks off unless you opt in.

The same day OpenAI switched its dots agents on by default in ChatGPT Enterprise workspaces.

---

1/ The rule is Article 50(2) of the AI Act. Generative AI systems already on the EU market before 2 Aug had until 2 Dec to mark output so a machine can detect it. Breaking Article 50 can cost up to EUR 15M or 3% of worldwide turnover, whichever is higher.

---

2/ How much a mark proves, in OpenAI's own numbers: at a 1% false-positive rate it caught about 80% of 200-token passages and 95% of 400-token ones. Swapping 10% of words for synonyms cut detection from about 92% to 66%. Its text detector is not public.

---

3/ No vendor says its mark settles your duty. OpenAI: opt-in "lets customers decide how watermarking fits their transparency obligations". Anthropic: "independently assess what Article 50 requires". Ask counsel whether you are the provider.

---

4/ Dots, 2 Dec: always-on agents that read mail, calendar and Drive and run on a schedule. Now on Plus, Pro and Business worldwide and on by default in Enterprise, free there until billing starts 14 Jan. They ask before sending, logging in or buying.

---

5/ Crypto, 2 Dec. NSA, CISA and the White House cyber office: AI labs "disclosed discoveries that impact the security of some cryptography currently in use", with no immediate and widespread threat. No algorithm, key size or deadline named.

---

6/ Same day, Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backed moving to NIST's post-quantum standards "as soon as possible". First step: list where your product uses public-key crypto, and ask each vendor for its date.

---

7/ ReLeak, 3 Dec: Cato showed three zero-click ways an unopened email got Microsoft 365 Copilot to send data out, past its injection classifiers, via Bing, a file backend and the code sandbox. All patched by 15 Nov. Test every service that touches your assistant's output.

---

Two courses: Stanford CS329Z lecture 14 on prompt injection, free, and Udemy's AI Governance Specialist, rated 5.0 from one review.

Every default above was someone else's decision. Put a name next to each.

Full digest: /digest/2026-12-04-the-default-is-a-decision

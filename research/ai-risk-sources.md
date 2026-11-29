# AI use-case risk tiering: sources

Research notes behind the playbook's AI risk play, gathered on 2026-11-29 from the regulators' own documents where they could be read. Tags like [M1 4.12] are source and paragraph; the URLs are at the end. Section 6 is a synthesis for the tool, not regulatory text. Nothing here is legal advice.

# AI use-case risk tiering: findings and proposed scheme (as of 29 Nov 2026)

Tags such as [M1 4.12] mean source M1, paragraph 4.12; exact URLs are in the source list at the end. Section 6 is my synthesis except where tagged.

## 1. MAS Guidelines on AI Risk Management

**Dates and titles (confirmed)**
- Consultation: "Consultation Paper on Proposed Guidelines on Artificial Intelligence Risk Management for Financial Institutions", P017-2025, 13 Nov 2025, closed 31 Jan 2026, proposing a 12-month transition [M5][M6][M3 13.1].
- Final: "Guidelines on Artificial Intelligence Risk Management" (web page adds "for Financial Institutions"), issued 7 Oct 2026 with a Response to Feedback [M1][M2][M3][M4].
- "These Guidelines take effect on 7 October 2027. FIs may meet the expectations set out in Sections 3 to 4 from 7 October 2027, and Section 5 and 6 of the Guidelines by 7 October 2028." [M1 1.8]. Sections 3-4 are oversight, identification, inventory and materiality; 5-6 are lifecycle controls and capability. High-risk use cases should get lifecycle controls "as soon as possible" [M3 13.5].

**Scope and definitions**
- AI: "machine-based systems or models that derive outputs through learned premises such as the data or inputs it receives"; purely rule-based tools are excluded [M1 1.3]. In: ML (including logistic regression and gradient boosting), deep learning, NLP, vision, GenAI, AI agents. Out: explicit rules, hand-set formulae, fixed RPA, Monte Carlo not derived from data [M1 fn 6][M3 2.8]. Hybrids and pilots count [M3 2.9]. "A use case refers to a specific real-world context that the model or system is applied to" [M1 1.4]. Third-party AI includes AI embedded in SaaS [M1 fn 10, fn 21].
- Basic-governance route: an FI may apply only basic policies if "the poor performance or unavailability of the AI services or tools used by the FI is unlikely to have a material adverse impact on the FI, its customers or other stakeholders" [M1 2.3]. Examples: drafting customer emails, summarising, initial document review, charts, marketing images, internal-policy chatbots, with humans checking outputs [M1 2.4, fn 13]. Basic policies: accountable senior manager, permitted and prohibited uses with human review rules, approved tools, training, compliance checks, periodic review [M1 2.5].
- Identification and inventory: a control function is "the final arbiter on whether a given use constitutes AI use"; embedded AI must at least be identified for material providers [M1 4.2-4.3]. Keep "an accurate inventory of AI use cases, systems or models across the FI to the extent possible or practicable" [M1 4.5], with attributes such as purpose, scope, model type, data, dependencies, lifecycle status, "assigned risk materiality rating" and owners [M1 4.7]; for agents, identifiers, tools accessible and guardrails [M1 fn 25].

**Risk materiality**
- One consistent per-use-case method covering inherent and residual risk; residual within appetite before deployment; a control function approves ratings [M1 4.10-4.13].
- Minimum dimensions [M1 4.12]:
  - Impact: "The potential consequences of a failure, malfunction, or poor performance of the AI on the FI (e.g., financial, operational, regulatory, reputational) and its customers or other stakeholders (e.g., fairness, ethical breaches, consumer protection)", including data sensitivity.
  - Complexity: "the nature of the AI technology used, the novelty of its application, the data it uses, or the explainability of its outputs", plus visibility into third-party AI.
  - Reliance: "The level of reliance on AI (including third-party AI) for the associated decision or output, including the extent of autonomy granted to the AI system or model and the degree of human involvement or oversight".
- Combining: MAS "does not intend to prescribe a uniform or formulaic approach" or "a universal threshold for 'high' risk materiality", and FIs may treat some dimensions as primary [M3 7.19]. Complexity is never decisive alone [M3 7.9]; limited familiarity or vendor visibility can raise it [M3 7.11]; "availability of alternatives" was dropped from Reliance [M3 7.13][M6 3.10]; tool access is a suggested extra dimension for agents [M3 7.7]; high-materiality controls follow inherent materiality [M3 7.21].
- Illustrations, relative not absolute [M3 7.18]: Impact higher, credit scoring; lower, internal summarisation. Complexity higher, third-party GenAI; lower, in-house regression. Reliance higher, automated trade execution; lower, suggested replies that staff review.

**Lifecycle controls**, all proportionate to materiality [M1 Section 5]:

| Area (para) | Baseline | High materiality |
|---|---|---|
| Data (5.4) | quality, representativeness, classification, security, privacy, lineage; applies even to copilots (fn 12) | |
| Transparency (5.5-5.6), fairness (5.7-5.8) | by context; define "fair" | more for credit, underwriting, advice, fund management; quantitative fairness metrics [M3 10.20] |
| Human oversight (5.9) | roles, authority to intervene, escalation, logs, automation bias | e.g. human review of all credit decisions [M3 10.49] |
| Third-party (5.10-5.11) | own-data testing, compensatory testing, contracts, concentration, change notices | |
| Testing and security (5.14-5.16, 5.22) | agreed thresholds; GenAI and agent failure modes and guardrails (fn 46); red teaming | |
| Pre-deployment review (5.18-5.21) | review by people outside development | "formal independent validation before deployment" |
| Monitoring (5.23-5.24) | metrics, drift, incidents, feedback; agent reasoning, actions and tools; prompt logs | kill switches; "regular re-validations by independent parties" |
| Contingency (5.3), change (5.25-5.26) | change significance, re-approval, versioning, decommissioning | tested fallback plans |

**Oversight.** The board (or a delegated committee) approves the governance approach including "the strategic direction for AI use" and puts AI risk in the risk appetite framework, for example AI incident or single-provider thresholds [M1 3.4, fn 18]. Senior management implements controls, assigns control functions, runs AI incident escalation and resources the work [M1 3.5]. Boards need no hands-on technical expertise [M3 4.10(a)]; high-materiality approvals may sit with the board or senior management [M3 4.10(c)]; no dedicated AI committee is required [M4]; no AI-specific incident reporting to MAS is planned, and existing incident reporting still applies [M3 10.69].

**GenAI and agents.** GenAI amplifies risks such as prompt injection, data leakage, provider concentration and shadow AI [M1 1.10]; agents "could autonomously execute unauthorised or erroneous actions" [M1 1.11]. MAS restricts no technology if risks are addressed [M3 12.3] and "will not mandate specific testing techniques or minimum controls at this time" [M3 12.7]. It cites IMDA's agentic AI framework [M1 fn 11][I1] and plans a 2027 agentic consultation [M4]. The industry SAFR paper (not supervisory guidance) proposes a Deny, Escalate, Auto-Execute or Observe check on each agent action [M9].

## 2. FEAT and Veritas
- FEAT (12 Nov 2018, para 1.4 updated 7 Feb 2019): 14 principles for AI and data analytics, grouped Fairness (1-4), Ethics (5-6), Accountability (7-11), Transparency (12-14) [M10]. It still applies and anchors "fair" outcomes [M1 1.2, fn 35].
- Veritas: MAS-industry consortium (2019-2023) that built FEAT assessment methodologies and the open-source Veritas Toolkit [M11]. Its Document 3 tiering parameters (use in decisions, automation, complexity, severity, financial and regulatory impact, recourse) prefigure MAS's three dimensions, and it rates "credit scoring with auto decline" high risk [M12 3.2.2].

## 3. EU AI Act (Regulation (EU) 2024/1689)
- Tiers: prohibited (unacceptable risk), high-risk (Annex I products, Annex III uses), transparency obligations (chatbots, deep fakes, synthetic content), minimal risk; general-purpose AI models have separate rules [E3].
- Financial-services high-risk: Annex III 5(b) "AI systems intended to be used to evaluate the creditworthiness of natural persons or establish their credit score, with the exception of AI systems used for the purpose of detecting financial fraud"; 5(c) "risk assessment and pricing in relation to natural persons in the case of life and health insurance" [E1]. The Art 6(3) exemption never applies where the system "performs profiling of natural persons" [E1 Art 6(3)].
- Obligations. Providers: risk management, data governance, technical documentation, logging, information to deployers, human oversight, accuracy, robustness and cybersecurity (Arts 9-15), quality management (17), conformity assessment (43), registration (49), post-market monitoring and incident reporting (72-73) [E1]. Deployers (for example a bank using a vendor score): follow instructions, competent oversight, relevant input data, monitoring, logs kept at least six months, notice to affected persons, with financial-services governance rules satisfying the monitoring and log duties [E1 Art 26]; fundamental rights impact assessment for 5(b) and 5(c) [E1 Art 27]; explanations on request [E1 Art 86].
- Dates (status Nov 2026): prohibitions and AI literacy since 2 Feb 2025; general-purpose AI since 2 Aug 2025; Art 50 from 2 Aug 2026; Annex III high-risk from 2 Dec 2027; Annex I from 2 Aug 2028 [E3]. The delay comes from the Digital Omnibus on AI, Regulation (EU) 2026/1744 [E4][E2], in force since 27 July 2026 [E3], which moved Annex III from 2 Aug 2026 and Annex I from 2 Aug 2027 [E2 Art 113][E5]. Generative systems placed on the market before 2 Aug 2026 have until 2 Dec 2026 for Art 50(2) [E2 Art 111(4)]. One harmonised standard (quality management) was published in Oct 2026; the rest are still in development [E4].
- Transparency: disclose AI interaction unless obvious (50(1)); machine-readable marking of synthetic content (50(2)); deployers disclose deep fakes and AI text on public-interest matters (50(4)); by first interaction (50(5)) [E1 Art 50].

## 4. NIST
- AI RMF 1.0 (NIST AI 100-1, 26 Jan 2023) is voluntary [N1][N2]. Trustworthy AI is "valid and reliable, safe, secure and resilient, accountable and transparent, explainable and interpretable, privacy-enhanced, and fair with harmful bias managed". GOVERN is cross-cutting (culture, policy, accountability; GOVERN 1.6 inventory); MAP "establishes the context to frame risks" (MAP 3.5 human oversight); MEASURE assesses and monitors risk with "quantitative, qualitative, or mixed-method tools" (MEASURE 2.11 fairness); MANAGE allocates resources to mapped and measured risks (MANAGE 2.4 "supersede, disengage, or deactivate"; 4.1 monitoring; 4.3 incidents) [N2]. NIST states "The AI RMF 1.0 is being revised as part of the White House AI Action Plan" [N1]; I found no revised text.
- Generative AI Profile (NIST AI 600-1, 26 July 2024): a companion profile naming 12 risks (CBRN information; confabulation; dangerous, violent or hateful content; data privacy; environmental impacts; harmful bias or homogenization; human-AI configuration; information integrity; information security; intellectual property; obscene, degrading or abusive content; value chain and component integration), with about 200 suggested actions mapped to the four functions [N3].

## 5. Banking model-risk tiering
- US: SR 11-7 (2011) [B2] was superseded on 17 Apr 2026 by SR 26-2, the Fed, OCC and FDIC "Revised Guidance on Model Risk Management", most relevant to banks with over $30 billion in assets [B1]. "Model purpose, together with model exposure, determines model materiality"; higher-materiality models "warrant more comprehensive and rigorous oversight"; validation rigor aligns with "the model's approach, use, and materiality" [B1]. Generative and agentic AI models "are not within the scope of this guidance" [B1 fn 3]. The OCC issued it as Bulletin 2026-13 [B4].
- UK: PRA SS1/23 (May 2023, effective 17 May 2024, re-issued April 2026) covers UK banks, building societies and PRA-designated investment firms with internal model approval, not insurers [B3]. Principle 1.3: "Firms should implement a consistent, firm-wide model tiering approach that assigns a risk-based materiality and complexity rating to each of their models", with materiality from size (exposure, value, customer numbers) and purpose, and complexity covering, for new techniques, unstructured data, interpretability, explainability and bias [B3]. Principle 1.3 is unchanged in the 2026 text (my comparison).

## 6. Proposed scoring scheme (SYNTHESIS, anchored where tagged)

Anchors: rate the use case [M3 7.5] on exactly Impact, Complexity and Reliance [M1 4.12]; output a proposed inherent tier for control-function approval [M1 4.13][M3 7.21]; Impact is primary, Complexity never decisive alone [M3 7.9, 7.19]; industry guidance uses scored Low, Medium, High tiers [M8 Consideration 5]. Answers are Low (L), Medium (M) or High (H); "Don't know" scores H and becomes an open item (by analogy with [M3 7.11]).

**Impact**
- I1 What does the AI support? L: internal productivity (drafting, summarising, search). M: operations or service where errors mean rework or limited loss. H: decisions on individuals' credit, insurance, claims or advice; financial crime, trading, risk or regulatory reporting.
- I2 Worst plausible failure? L: negligible. M: contained loss or complaint. H: material loss (FI-set threshold), regulatory breach or unfair customer outcomes.
- I3 What data? L: none beyond incidental. M: personal or confidential data, not used to decide about people. H: sensitive personal data used to decide about individuals.
- I4 Reach of one systematic error? L: internal only, or outputs checked before release. M: one team, segment or pilot. H: many customers, public-facing or high volume.

**Complexity**
- C1 Technology? L: regression or scorecard. M: other ML. H: GenAI or agents.
- C2 Visibility? L: in-house, full view of design and data. M: vendor with good documentation, certification or test access. H: vendor or open source with limited visibility.
- C3 Can one output be explained? L: directly. M: through post-hoc methods. H: not reliably.
- C4 Novelty and set-up? L: established in the FI, structured data. M: new to the team, several sources or upstream models. H: first in the FI, unstructured data, or chained models or agents.

**Reliance**
- R1 How are outputs used? L: drafts reviewed before use. M: one input to a human decision, or sampled afterwards. H: the output is the decision or is acted on without per-case review.
- R2 Can it act on its own? L: no. M: low-impact actions within hard limits, or read-only tools. H: transacts, messages customers, changes records or calls external tools without per-action approval.
- R3 Can errors be reversed before harm? L: yes. M: afterwards, with limited harm. H: immediate or hard to reverse.
- R4 Does a third-party AI output drive the outcome? L: no, or a person reviews it. M: key input, but the FI decides. H: it is the decision.

**Scoring.** Each dimension takes its highest answer, so a severe answer is never averaged away. Then:
1. Start at the Impact rating.
2. If Complexity and Reliance are both High, raise one tier (maximum High).
3. Floor at High where AI makes or materially informs decisions on individuals' credit, insurance underwriting or pricing, financial advice or fund management [M1 5.6, 5.7, fn 12][M3 3.10].
4. Show flags beside the tier: EU nexus with Annex III 5(b) or 5(c); Art 50 (customer chatbot or synthetic content); any Art 5 prohibited-practice indicator, meaning stop and seek legal review [E1].
5. If Low with R1 Low, the memo says the use "resembles MAS para 2.4 examples"; basic-governance eligibility is an FI-level decision [M1 2.3-2.4].

Checks: internal GenAI summariser (L, H, L) is Low, as in [M1 2.4(b)]; in-house ML spending insights for customers (M, M, H) is Medium, like MindForge's medium example [M8 2.4]; unreviewed public GenAI chatbot is High; credit scoring with underwriter review is High (floor); low-impact internal agent with write access is Medium.

**Controls a reviewer will expect** (cumulative)

| # | Control | Tier | Source |
|---|---|---|---|
| 1 | Inventory entry with assigned rating; agents: identifiers, tool access, guardrails | All | M1 4.5-4.7, fn 25; N2 GOVERN 1.6 |
| 2 | Documented inherent and residual assessment approved by the control function, re-run on triggers | All | M1 4.10-4.13 |
| 3 | Use rules: permitted and prohibited uses, mandatory human review points, approved tools, training | All | M1 2.5, fn 22, 6.1 |
| 4 | Data classification, security, privacy and consent, lineage | All | M1 5.4, fn 12 |
| 5 | Security review: hardened environment, least privilege, DLP, plugin and API controls | All (depth scales) | M1 5.16, 5.22 |
| 6 | Monitoring thresholds, incident process, user feedback; prompt and response logs for GenAI and agents | All (intensity scales) | M1 5.23; N2 MANAGE 4.1, 4.3 |
| 7 | Change control, versioning, vendor change notices | All | M1 5.25, 5.11(d) |
| 8 | Pre-deployment testing against agreed thresholds; GenAI and agents: hallucination, harmful content, leakage, prompt injection, guardrails | M, H | M1 5.14-5.15, fn 46; N3 |
| 9 | Documented review by someone outside the build team, findings to the approval body | M | M1 5.18, 5.20-5.21 |
| 10 | Human oversight design: named reviewers with authority, escalation or deferral triggers, override logs | M, H | M1 5.9; M3 10.49-10.50; N2 MAP 3.5 |
| 11 | Third-party due diligence: own-data testing, contract clauses, concentration, supply chain | M, H (if vendor) | M1 5.10-5.11 |
| 12 | Customer transparency: notice of AI use, basis of decision, redress; EU chatbot disclosure | M, H (if customer-facing) | M1 5.5-5.6, fn 34; E1 Art 50 |
| 13 | Formal independent validation before deployment, regular independent re-validation, reproducible documentation | H | M1 5.17, 5.19, 5.24 |
| 14 | Structured fairness assessment: fair-outcome definition, protected attributes and proxies, metrics, monitoring | H (simplified at M) | M1 5.7-5.8, fn 36; M3 10.19-10.20; M10 |
| 15 | Tested contingency plan with fallback and kill switch or override | H | M1 5.3, 5.23(b); N2 MANAGE 2.4 |

EU overlay for Annex III 5(b) and 5(c): impact assessment (Art 27), notice to affected persons (Art 26(11)), explanations (Art 86), logs kept at least six months (Art 26(6)) [E1].

Suggested memo footer: "Indicative self-assessment against public frameworks as at [date]. Not legal or regulatory advice. Your FI's designated control function determines the risk materiality rating (MAS Guidelines para 4.13)." [M1 4.13]

## 7. Could not verify
1. EUR-Lex did not render. AI Act text is from the artificialintelligenceact.eu mirror, dates from the Commission FAQ and EPRS; the provider article list (Arts 9-17, 43, 49, 72-73) is from my knowledge of the official text.
2. Omnibus: the Official Journal date (reported 24 July 2026) is only in secondary sources; adoption dates conflict (EPRS "29 May 2026", Council release dated 29 June 2026, which returned 403); any change to Art 4 (AI literacy) or Arts 26-27 is unconfirmed (no change seen to Annex III 5(b) or 5(c)).
3. The MAS 7 Oct 2026 release was read through a summarising fetch tool (source of the 2027 agentic consultation and "no dedicated AI committee" points).
4. NIST revision: no draft found; one blog claims an August 2026 draft.
5. Not opened: OCC Bulletin 2026-13, the FDIC letter, ISO pages for 42001 and 23894 (403, so not covered), and the MindForge "AI Risk Management Toolkit" named in [M13]. SS1/23's 2026 date differs (page 23 April, PDF 16 April). The legal force of MAS "Guidelines" versus Notices was not checked.

## Sources
- M1 MAS Guidelines PDF, 7 Oct 2026: https://www.mas.gov.sg/-/media/mas-media-library/regulation/guidelines/bd/guidelines-on-artificial-intelligence-risk-management-for-financial-institutions/guidelines-on-artificial-intelligence-risk-management.pdf
- M2 MAS Guidelines page: https://www.mas.gov.sg/regulation/guidelines/guidelines-on-artificial-intelligence-risk-management-for-financial-institutions
- M3 MAS Response to Feedback, 7 Oct 2026: https://www.mas.gov.sg/-/media/mas-media-library/publications/consultations/bd/2025/response-to-feedback-received-on-guidelines-on-artificial-intelligence-risk-management.pdf
- M4 MAS media release, 7 Oct 2026: https://www.mas.gov.sg/news/media-releases/2026/mas-sets-out-supervisory-expectations-on-responsible-ai-adoption-by-financial-institutions
- M5 Consultation page, P017-2025: https://www.mas.gov.sg/publications/consultations/2025/consultation-paper-on-guidelines-on-artificial-intelligence-risk-management
- M6 Consultation paper PDF: https://www.mas.gov.sg/-/media/mas-media-library/publications/consultations/bd/2025/final_consultation_paper_on_guidelines_on_ai_risk_management_forrelease.pdf
- M7 Consultation media release, 13 Nov 2025: https://www.mas.gov.sg/news/media-releases/2025/mas-guidelines-for-artificial-intelligence-risk-management
- M8 MindForge AI Risk Management Operationalisation Handbook, Jan 2026: https://www.mas.gov.sg/-/media/mas-media-library/schemes-and-initiatives/ftig/project-mindforge/mindforge-ai-risk-management-operationalisation-handbook.pdf
- M9 SAFR white paper v1.1, Oct 2026: https://www.mas.gov.sg/-/media/mas-media-library/development/fintech/ai-safr/safr-v1-1.pdf
- M10 FEAT page and PDF: https://www.mas.gov.sg/publications/monographs-or-information-paper/2018/feat and https://www.mas.gov.sg/-/media/mas/news-and-publications/monographs-and-information-papers/feat-principles-updated-7-feb-19.pdf
- M11 Veritas: https://www.mas.gov.sg/schemes-and-initiatives/veritas (toolkit: https://github.com/veritas-toolkit/)
- M12 Veritas Document 3: https://www.mas.gov.sg/-/media/MAS-Media-Library/news/media-releases/2022/Veritas-Document-3---FEAT-Principles-Assessment-Methodology.pdf
- M13 MAS parliamentary reply on agentic AI, 5 Aug 2026: https://www.mas.gov.sg/news/parliamentary-replies/2026/written-reply-to-parliamentary-question-on-agentic-ai-in-financial-services
- I1 IMDA Model AI Governance Framework for Agentic AI: https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf
- E1 AI Act on EUR-Lex: https://eur-lex.europa.eu/eli/reg/2024/1689/oj ; article mirror used: https://artificialintelligenceact.eu/annex/3/ , https://artificialintelligenceact.eu/article/6/ , /article/26/ , /article/27/ , /article/50/ , /article/86/ , /article/113/
- E2 Digital Omnibus, Regulation (EU) 2026/1744, on EUR-Lex: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202601744 ; tracker: https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/
- E3 European Commission "Navigating the AI Act" FAQ (updated 20 Oct 2026): https://digital-strategy.ec.europa.eu/en/faqs/navigating-ai-act
- E4 EPRS "AI Act" at a glance (updated 21 Oct 2026): https://research.europarl.europa.eu/contents/publications/EPRS/2026/10/EPRS_ATA(2025)772906.html
- E5 Council press release, 29 Jun 2026: https://www.consilium.europa.eu/en/press/press-releases/2026/06/29/artificial-intelligence-council-gives-final-green-light-to-simplify-and-streamline-rules/
- N1 NIST AI RMF page: https://www.nist.gov/itl/ai-risk-management-framework
- N2 NIST AI 100-1: https://doi.org/10.6028/NIST.AI.100-1
- N3 NIST AI 600-1: https://doi.org/10.6028/NIST.AI.600-1
- B1 SR 26-2 and attachment: https://www.federalreserve.gov/supervisionreg/srletters/SR2602.htm and https://www.federalreserve.gov/supervisionreg/srletters/SR2602a1.pdf
- B2 SR 11-7 (superseded): https://www.federalreserve.gov/supervisionreg/srletters/sr1107.htm
- B3 PRA SS1/23 page and April 2026 PDF: https://www.bankofengland.co.uk/prudential-regulation/publication/2023/may/model-risk-management-principles-for-banks-ss and https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2026/liaf0126app5.pdf
- B4 OCC Bulletin 2026-13 attachment (not opened): https://www.occ.gov/news-issuances/bulletins/2026/bulletin-2026-13a.pdf

Possible memory item (from your task message, not from memory): you are building a free browser "AI use-case risk tiering" tool for product managers in regulated financial services. Memory was empty, so nothing above came from it.

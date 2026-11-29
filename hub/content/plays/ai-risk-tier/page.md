## The idea

**An indicative self-assessment, not legal or regulatory advice.**

A product manager who walks into the risk review with the use case tiered, the controls listed and the gaps named gets a conversation about how to launch. One who walks in with a demo gets a list of findings and a later date.

The Monetary Authority of Singapore (MAS) issued its Guidelines on AI Risk Management on 7 October 2026. They take effect on 7 October 2027: firms are expected to meet sections 3 and 4 (oversight, identifying AI, the inventory and risk materiality) from that date, and sections 5 and 6 (lifecycle controls and capabilities) by 7 October 2028. At their centre is one habit: rate each use case, the specific context an AI is put to, on at least three dimensions (para 4.12).

- **Impact**: what a failure or poor performance would do to the firm and its customers, including how sensitive the data is.
- **Complexity**: how new, opaque or hard to explain the technology, its application and its data are, including how much you can see inside a vendor's model.
- **Reliance**: how much the decision rests on the AI, how much it does on its own, and how closely people oversee it.

MAS sets no formula and no threshold for "high" (Response to Feedback, 7.19), and your firm's designated control function approves each rating (para 4.13). So the tool proposes a tier with rules you can see: start at impact, go up one level when complexity and reliance are both high, and never go below high for credit, insurance underwriting or pricing, financial advice or fund management. The EU AI Act and the NIST AI Risk Management Framework appear only as cross-checks.

Do it before the review, not after. The tier decides which controls you build, and a High use case needs independent validation before launch: that belongs in the plan from the first week, not in the delay.

## Run it this week

1. **Find the AI first.** List every use of AI in the product, including models inside vendor software and agents with tool access. MAS counts machine learning down to logistic regression, GenAI and agents as AI, and leaves out fixed rules and hand-set formulas (para 1.3 and footnote 6). One row per use case, not per model.
2. **Write the use case in one line**: what it does, who sees the output and what happens next. "Drafts replies that staff edit" and "sends replies" are two use cases with two tiers.
3. **Answer the twelve questions as a reviewer would.** Take the worst plausible failure, not the expected one, and rate the use as it will run, not as the demo runs.
4. **Say "don't know" when you do not know.** It scores High, the way a reviewer treats a gap, and goes on the open items list. An honest gap costs less than a confident answer that turns out wrong.
5. **Copy the memo and fill in the owners.** For each control, write who owns it, what exists already and what is still to build.
6. **Take it to the control function early**, before the design is fixed. They set the rating; your memo gives them the answers, the rule and the gaps on one page, while changes are still cheap.

## What good looks like

- **The memo rates the use case, not the model.** The same vendor model can be Low as an internal search and High inside a credit decision, and the memo says which one this is.
- **Every answer has a reason a reviewer could check**, every "don't know" has an owner and a date, and the tier fits in one sentence: the rule that set it, and what would change it.
- **The controls are in the delivery plan**, each with an owner and a date, not in an appendix nobody reads before launch.
- **The control function's rating is written next to yours**, with where it differs and why. That record is what the next re-rating starts from.

## The mistakes

- **Rating the model instead of the use case.** MAS defines a use case as the specific real-world context a model or system is applied to (para 1.4). Rate that context: one model in two products is two use cases.
- **Treating human review as a rubber stamp.** A person who approves every case without the time, the information or the authority to disagree is not a per-case review. Answer R1 as if they were not there, and design oversight that can intervene and watches for automation bias (para 5.9).
- **Forgetting AI inside vendor software.** MAS counts AI embedded in software you buy as third-party AI (footnotes 10 and 21) and expects it to be identified, at least for material providers (para 4.3). Ask each material vendor what AI its product uses.
- **Leaving an agent's tool access out of the inventory.** MAS expects an agent's entry to record its identifiers, the tools it can reach and its guardrails (footnote 25), and suggests tool access as a further dimension to rate (Response to Feedback, 7.7). The tools are where an agent's mistakes become actions.
- **Rating once and never again.** A tier holds for one version, one vendor, one data set and one reach. Re-run it when any of them changes: a pilot that becomes a full rollout is a new answer to I4.

## Do it with AI

Copy the result: it is the memo in Markdown, with the answers, the tier and the rules that set it, the controls, the flags and the open items. Paste it into your agent with this prompt and it plays the reviewer, pushing back on optimistic answers and turning the controls into a plan.

```
Here is an AI use-case risk memo from the risk tier check. Act as the reviewer
in my firm's control function, and use only what the memo says.

1. Challenge each answer that looks optimistic for this use case, and say what
   evidence would settle it.
2. Turn the controls into a table: control, owner, what exists today, what is
   missing, and when it is needed (before build, before launch, after launch).
3. Rewrite the open items as questions addressed to the role that can answer.
4. Do not change the proposed tier or the rules behind it. If you disagree with
   the tier, say why in one short paragraph at the end.

Mark anything you had to assume. This is not legal advice.
```

When the gaps are named, the pre-mortem workflow turns them into failure stories with tripwires, and the decision-ready PRD workflow writes the controls into the spec.

## Sources

- Monetary Authority of Singapore, [Guidelines on Artificial Intelligence Risk Management](https://www.mas.gov.sg/-/media/mas-media-library/regulation/guidelines/bd/guidelines-on-artificial-intelligence-risk-management-for-financial-institutions/guidelines-on-artificial-intelligence-risk-management.pdf) (7 October 2026), and the [guidelines page](https://www.mas.gov.sg/regulation/guidelines/guidelines-on-artificial-intelligence-risk-management-for-financial-institutions).
- Monetary Authority of Singapore, [Response to Feedback Received](https://www.mas.gov.sg/-/media/mas-media-library/publications/consultations/bd/2025/response-to-feedback-received-on-guidelines-on-artificial-intelligence-risk-management.pdf) on the guidelines (7 October 2026): how the dimensions combine (7.9, 7.19) and when high-risk uses need lifecycle controls (13.5).
- Monetary Authority of Singapore, the [FEAT principles](https://www.mas.gov.sg/publications/monographs-or-information-paper/2018/feat) on fairness, ethics, accountability and transparency in AI and data analytics (2018, updated 2019).
- European Union, [the AI Act, Regulation (EU) 2024/1689](https://eur-lex.europa.eu/eli/reg/2024/1689/oj), with [Annex III](https://artificialintelligenceact.eu/annex/3/) and [Article 50](https://artificialintelligenceact.eu/article/50/), and the current dates in the European Commission's [Navigating the AI Act](https://digital-strategy.ec.europa.eu/en/faqs/navigating-ai-act).
- NIST, [AI Risk Management Framework 1.0](https://doi.org/10.6028/NIST.AI.100-1) (NIST AI 100-1, January 2023) and its [Generative AI Profile](https://doi.org/10.6028/NIST.AI.600-1) (NIST AI 600-1, July 2024).

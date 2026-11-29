# AI use-case risk questionnaire

**An indicative self-assessment, not legal or regulatory advice.**

> The twelve questions of the risk tier check, with every answer exactly as the tool offers it, so you can answer offline and bring the answers to the tool. Lines that start with > are notes to you.

## How to answer

- Tick one answer for each question. Where two answers fit, pick the higher one: each dimension takes its highest answer.
- Answer as a reviewer would: take the worst plausible failure, not the expected one, and rate the use as it will run, not as the demo runs.
- Say Don't know when you do not know. It scores High, the way a reviewer treats a gap, and goes on the open items list.
- Under each question, write a reason a reviewer could check, or, for a Don't know, who will answer it and by when.
- Under What else is true, tick every box that applies and one Annex III answer.

## Use case

> One line: what it does, and how its output is used. "Drafts replies that staff edit" and "sends replies" are two use cases, and their tiers can differ. The tool keeps up to 300 characters.

- Use case:
- Answered by, and the date:

## Impact

> MAS: "The potential consequences of a failure, malfunction, or poor performance of the AI" for the firm and its customers, including how sensitive the data is.

### I1 What does the AI support?

> Advice here means financial advice to a customer. A service chatbot that answers product questions supports service, so it is Medium.

- [ ] Low: internal productivity (drafting, summarising, search)
- [ ] Medium: operations or service where errors mean rework or limited loss
- [ ] High: decisions on individuals' credit, insurance, claims or advice; financial crime, trading, risk or regulatory reporting
- [ ] Don't know

Reason, or who answers it and by when:

### I2 What is the worst plausible failure?

- [ ] Low: negligible
- [ ] Medium: a contained loss or a complaint
- [ ] High: a material loss (above your firm's threshold), a regulatory breach or unfair customer outcomes
- [ ] Don't know

Reason, or who answers it and by when:

### I3 What data does it use?

> If personal data feeds a decision about a person and you are not sure your firm counts it as sensitive, pick Don't know and ask.

- [ ] Low: none beyond incidental
- [ ] Medium: personal or confidential data, not used to decide about people
- [ ] High: sensitive personal data used to decide about individuals
- [ ] Don't know

Reason, or who answers it and by when:

### I4 How far would one systematic error reach?

- [ ] Low: internal only, or outputs checked before release
- [ ] Medium: one team, segment or pilot
- [ ] High: many customers, public-facing or high volume
- [ ] Don't know

Reason, or who answers it and by when:

## Complexity

> MAS: "the nature of the AI technology used, the novelty of its application, the data it uses, or the explainability of its outputs", plus how much you can see into third-party AI.

### C1 What technology is it?

- [ ] Low: regression or a scorecard
- [ ] Medium: other machine learning
- [ ] High: GenAI or agents
- [ ] Don't know

Reason, or who answers it and by when:

### C2 How much can you see of its design and data?

- [ ] Low: in-house, with a full view of design and data
- [ ] Medium: a vendor with good documentation, certification or test access
- [ ] High: a vendor or open source with limited visibility
- [ ] Don't know

Reason, or who answers it and by when:

### C3 Can one output be explained?

> Post-hoc methods explain an output after the fact, for example by showing which inputs moved it most.

- [ ] Low: directly
- [ ] Medium: through post-hoc methods
- [ ] High: not reliably
- [ ] Don't know

Reason, or who answers it and by when:

### C4 How new is it, and how is it set up?

- [ ] Low: established in the firm, structured data
- [ ] Medium: new to the team, several sources or upstream models
- [ ] High: first in the firm, unstructured data, or chained models or agents
- [ ] Don't know

Reason, or who answers it and by when:

## Reliance

> MAS: "The level of reliance on AI (including third-party AI) for the associated decision or output", including its autonomy and how closely people oversee it.

### R1 How are its outputs used?

> Outputs shown to customers with no review before they see them count as High.

- [ ] Low: drafts reviewed before use
- [ ] Medium: one input to a human decision, or sampled afterwards
- [ ] High: the output is the decision, or is acted on without per-case review
- [ ] Don't know

Reason, or who answers it and by when:

### R2 Can it act on its own?

- [ ] Low: no
- [ ] Medium: low-impact actions within hard limits, or read-only tools
- [ ] High: transacts, messages customers, changes records or calls external tools without per-action approval
- [ ] Don't know

Reason, or who answers it and by when:

### R3 Can errors be reversed before harm?

- [ ] Low: yes
- [ ] Medium: only afterwards, with limited harm
- [ ] High: no, harm is immediate or hard to reverse
- [ ] Don't know

Reason, or who answers it and by when:

### R4 Does a third-party AI output drive the outcome?

- [ ] Low: no, or a person reviews it
- [ ] Medium: it is a key input, but the firm decides
- [ ] High: it is the decision
- [ ] Don't know

Reason, or who answers it and by when:

## What else is true

> The first box puts a floor of High under the tier. The other boxes and the Annex III pick add flags, controls and open items; they never change the tier.

- [ ] It makes or materially informs decisions on individuals' credit, insurance underwriting or pricing, financial advice or fund management
- [ ] Customers see its output or are affected by it
- [ ] It is a customer-facing chatbot
- [ ] It generates synthetic content that people see
- [ ] It is an agent that can act through tools
- [ ] It runs on a third-party or vendor model
- [ ] It has EU users or an EU market

Annex III use (flagged only with EU users or market):

- [ ] Neither
- [ ] 5(b): creditworthiness or credit score of natural persons (not fraud detection)
- [ ] 5(c): risk assessment and pricing for natural persons in life and health insurance

- [ ] It might be a practice the EU AI Act prohibits (Article 5)

> Article 5 of the EU AI Act lists practices it bans outright. If you cannot rule them out, tick this and ask legal. [The Act on EUR-Lex](https://eur-lex.europa.eu/eli/reg/2024/1689/oj).

## Bring it to the tool

Open the risk tier check, pick Your data, write the use case, set each of the twelve questions to the answer you ticked, and tick the same boxes. Then copy the result: it is the memo, with the answers, the tier and the rules that set it, the controls as a table to fill in, the flags and the open items. Re-run it when the model, the vendor, the data, the reach or the way outputs are used changes.

**A proposal for your control function, not a rating.** Your firm's designated control function approves the risk materiality rating (MAS para 4.13), and MAS prescribes no formula (Response to Feedback 7.19). Take this tier to them as the starting point. This is an indicative self-assessment, not legal or regulatory advice.

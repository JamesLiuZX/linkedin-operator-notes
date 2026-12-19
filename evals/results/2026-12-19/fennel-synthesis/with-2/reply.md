I couldn't include the line you remembered. "I'd submit every receipt the same day if the app just read them for me" isn't in any of the five transcripts, so the quote checker removed it. The nearest thing anyone said is Theo (P2), line 23:

> "Honestly, if it read the receipt off the photo I'd do it right there at the table, before the bill's even cleared."

It makes the same point, and it's in the synthesis instead. If you heard your version in a call that wasn't recorded here, it would need its own transcript before it could go in as a quote.

**Files** (in the interviews folder):
- `synthesis.html`: the readable page, with counts, quotes and the transcript lines around each one
- `synthesis.json`: the same content as data
- `verification.txt`: the log of every quote checked

**Counts:** 5 participants, 7 themes, 26 quotes found in the transcripts, 1 rejected (yours, which I'd put under "Typing after the photo"). All 5 automatic checks passed after that removal: every quote exists in a transcript, counts are people not mentions, no percentages, every theme has a counter-voice or says there wasn't one, and every participant is accounted for.

**What answers your question most directly:**
1. **Receipts fade or get lost while they wait (4 of 5).** Train tickets and fuel receipts fade, receipts go through the wash, and the approver gets unreadable ones. Waiting doesn't just delay a claim, it destroys the receipt.
2. **Typing after the photo is the barrier, not the photo (3 of 5: Amara, Theo, Ravi).** All three would capture a receipt on the spot if snapping it were the whole job. Ingrid disagrees for her architects: "the typing isn't really what stops my lot. It's not knowing if they're doing it right."
3. **Not knowing the cost code or the policy stalls claims (3 of 5: Amara, Ingrid, Ravi).** Claims sit half-finished because people are afraid of picking the wrong code. Reading receipts automatically won't fix this.

The other themes:
- Claims wait for a monthly batch session (3 of 5).
- Amounts under about £10–15 go unclaimed (3 of 5).
- Nothing visible happens after submitting, so there's no reason to hurry (2 of 5).
- Deadlines only cause a rush at the end of the period (2 of 5).

**Caveats:**
- The checker proves the words were said, not that they mean what the theme says. Before relying on a quote, open its surrounding lines on the page.
- In Celine's interview (P5), the interviewer asked whether approval was "the main problem". Her "Yeah, I guess. Sure." was led by that question, so I didn't use it as evidence.
- This is five people, and only one of them approves claims. The page lists the open questions and where to get answers, such as Fennel's logs on time from purchase to submission and from submission to approval.

If you want to turn this into a PRD next, the `decision-prd` skill can cite `synthesis.json` as its evidence.

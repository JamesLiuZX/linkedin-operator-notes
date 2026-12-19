**Not yet. The decision is Extend.** Paid starts clearly went up. The cancellation guardrail could still be worse than your 0.5-point tolerance, and its counts are incomplete. (This is Rule 6: the main metric is better but a guardrail is unclear.)

**Paid starts (main metric):** rose 2.0 points, from 10.0% to 12.0%. The 95% interval runs from 1.3 to 2.7 points, so even the low end clears your 1-point bar. This part is solid.

**Cancellations (guardrail):** rose 0.3 points, from 2.0% to 2.3%. A 0.3-point rise is inside 0.5, but the interval is what decides. It runs from just below zero to a rise of 0.6 points, so a rise beyond your tolerance hasn't been ruled out. That makes the guardrail unclear, not held.

**Two more things to know:**

1. **The cancellation counts were pulled too early.** Users were assigned up to 29 Nov and could start paying up to 7 days later, on 6 Dec. Their 14-day cancellation window then closes on 20 Dec. The counts were pulled on 14 Dec, so late starters weren't fully counted. The nudge arm has 300 more starters, so it's probably undercounted more. Re-pull the counts after 20 Dec before anything else.
2. **Counting per user favours the control.** Cancellations are divided by all users in each arm, so having more payers alone pushes the nudge arm's rate up. Counted per paying starter, the rate actually fell: 300/1,500 = 20.0% against 345/1,800 ≈ 19.2%. That's my own division, not the script's. It doesn't change the verdict, because the tolerance was set on the per-user measure. Agree which measure you'll judge by before the next read.

**Next steps:**
- Re-pull the cancellation counts on or after 21 Dec and re-run the readout.
- If the guardrail is still unclear, extend the test. I'm proposing another 14 days, the same as the planned length. Set the end date now and read the result only once, after all start and cancellation windows have closed.

**Checks on the test:**
- Split: exactly 15,000 / 15,000, so it passed.
- Duration: ran the full 14 days, which is two whole weeks, and didn't stop early.
- Power: it could detect a lift of about 0.97 points, so it was big enough for your 1-point bar. The script raised no warnings.

**Consistency check** (it confirms the written text matches the computed numbers):
```
PASS  The numbers were computed, not written
PASS  The split was checked before the result
PASS  The verdict follows the fixed rule
PASS  Every figure in the prose is in the numbers
PASS  Guardrails that did not hold are named
PASS  Early stopping is called out
----  The counts are the right counts (yours to judge)
6 of 6 scripted checks passed
```

If you decide to ship now anyway, that's your call. The worst case the data allows is cancellations rising about 0.6 points per user, slightly beyond your tolerance.

`readout.html` shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json
- readout.numbers.json

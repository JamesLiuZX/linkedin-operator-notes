**Don't ship yet. Keep the test running.** The rule that applies is rule 4: the result looks positive, but the test stopped early. You stopped after 9 of the 28 planned days because the dashboard showed p < 0.05. If you keep checking and stop on the first good day, you get far more false wins than the p-value suggests. So that "significant" result can't support a ship decision on its own.

**Main metric: users who created a budget**
- The rate rose 1.2 points, from 10.0% to 11.2%. The 95% interval runs from 0.4 to 2.0 points.
- The 1.2-point estimate is above your 1-point bar, but the interval goes below it. A true lift of only 0.4 points fits this data.

**Guardrail: users who turned off notifications — not held**
- It rose 0.1 points. The interval runs from a fall of 0.3 points to a rise of 0.54 points.
- That top end is just past your 0.5-point tolerance, so harm hasn't been ruled out.

**Checks on the test**
- **Split:** fine. 12,050 vs 12,010 is what a 50/50 split should give (p = 0.80).
- **Duration:** stopped on day 9 of 28, which also isn't a whole number of weeks. Weekday patterns may be uneven between the arms.
- **Power:** at the size it reached, the test could only reliably detect 1.1 points. That's slightly more than the 1.0 point you care about.

**Next steps**
1. Run the full 28 days again at 50/50. I suggest 4 Jan to 31 Jan 2027, which avoids the holiday weeks. That's my proposal, not a rule. Fix the end date before you start.
2. Hide the live p-value and read the test once, on the end date.
3. Ship only if budget creation is still clearly up and the notifications interval no longer goes past 0.5 points.
4. If you need to be sure of a 1-point lift, run somewhat longer than 28 days.

**Output from the readout checker (`check.py`)**
```
PASS  The numbers were computed, not written
PASS  The split was checked before the result
PASS  The verdict follows the fixed rule
PASS  Every figure in the prose is in the numbers
PASS  Guardrails that did not hold are named
PASS  Early stopping is called out
----  The counts are the right counts (yours to judge)
Warnings:
  - "Turned off notifications": the harmful end of the interval is within 0.1 points of the tolerance. Put it in the next steps.
  - test.counted_on is not set. If the metric has a window, say in the summary or next steps that the window was not confirmed.
6 of 6 scripted checks passed
```
I put the guardrail warning in the next steps (step 3). The second warning doesn't apply: "created a budget during the test" has no time window for each user, so I left `counted_on` out.

`readout.html` shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json
- readout.numbers.json

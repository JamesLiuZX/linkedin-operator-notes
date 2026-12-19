No, I wouldn't ship it this week. The 2 point gain can't be trusted, because the two arms are different sizes when they were meant to be equal. The readout's decision is **Do not trust** (Rule 1: the arm sizes don't match the planned split).

**The split check failed.** You planned 50/50, but control has 40,112 users and the checklist arm has 36,890, about 3,200 fewer. A gap that size would almost never happen by chance (p ≈ 4×10⁻³¹, and the cut-off is 0.001). When the split fails, every metric in the test is suspect.

**Engineering's note probably explains it.** The two arms record users at different moments:
- **Control** records a user when the app opens.
- **Checklist** records a user only once the checklist finishes animating in.

So checklist users who left in the first few seconds were probably never counted. They are likely your least engaged sign-ups. Leaving them out makes the checklist arm's bank-linking rate look higher and its deletion rate look lower, whatever the checklist itself did.

**The numbers as they stand (not to be relied on):**
- **Bank linked within 7 days:** 9.0% → 11.0%, a rise of 2.0 points (interval 1.6 to 2.4). That would clear your 1 point bar, but it's exactly the kind of result the counting difference would produce.
- **Guardrail, account deleted within 7 days:** 2.0% → 1.9%. The interval runs from a fall of 0.3 points to a rise of 0.1 points, inside the 0.5 point tolerance. So it held on paper, but the same counting problem affects it.

**The other two checks were fine:**
- **Duration:** it ran the full 14 days, two whole weeks, and the counts were pulled on 23 November, after every user's 7-day window had closed.
- **Power:** the test could detect a change as small as 0.6 points, below your 1 point target, so it was big enough.

**What I'd do instead:**
1. Confirm the cause. Compare how many users the assignment system put in each arm with how many were logged, and check whether checklist users who closed the app before the animation finished are missing.
2. If every assigned user has an assignment record, pull the counts from those records instead of the logging and read the test again. If the split passes, that readout can decide, and you might still be able to ship soon.
3. If not, change the checklist arm to log users on app open, the same moment as control. Then rerun for 14 days with the same targets. Set the end date before it starts, read it once on that date, and pull the counts after the last user's 7-day window has closed.

**The scripted check (`check.py`) output:**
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
The last line is for you to judge, and here the answer is no: the counts are the problem.

The page shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json
- readout.numbers.json

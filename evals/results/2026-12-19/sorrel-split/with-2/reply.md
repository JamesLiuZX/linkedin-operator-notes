No, you can't ship it this week on these numbers. The verdict is **do not trust**: the two arms aren't the sizes a 50/50 split should give, so the rule for a broken split fires before any result is read.

**The split is broken.** Each arm should have had about 38,501 users. Control has 40,112 and Checklist has 36,890. A gap that size happens by chance with p below 0.0001, so something in assignment or logging went wrong.

**Engineering's aside is the likely cause.** Control counts a user on app open. Checklist only counts a user once the checklist finishes animating in, so anyone who left, crashed or backgrounded the app before that was never counted. Those users are probably the least likely to link a bank, so dropping them from the checklist arm alone makes the checklist look better than it is. This is the most likely explanation, not yet a confirmed one. Because of it, both the 2 point rise and the guardrail result below could come from who was counted rather than from the checklist.

**What the numbers show, for the record:**
- **Bank linking:** 9.0% in Control and 11.0% in Checklist, a rise of 2.0 points (interval 1.6 to 2.4).
- **Account deletions (guardrail):** a fall of 0.1 points, with the interval running from a fall of 0.3 points to a rise of 0.1 points. That would count as held against your 0.5 point tolerance, but it has the same counting problem.

**Checks on the test:**
- **Split:** failed, as above.
- **Duration:** fine. It ran the full 14 days, which is two whole weeks, and the counts were pulled on 23 November, after every user's 7-day window had closed.
- **Power:** fine. The test could reliably detect about 0.6 points, below the 1 point you set. Size isn't the problem; the counting is.

**Checker output:** all 6 automated checks passed (numbers computed, split checked first, verdict follows the rule, every figure in the text matches the numbers, guardrails named, early stop covered). The seventh, "the counts are the right counts", is for you to judge. It's the one at issue here.

**Next steps:**
1. Ask engineering to log both arms at the same point: either when users are assigned, or on app open in both. Then check whether the arms come out the same size.
2. If assignment records exist for the 2 to 15 November sign-ups, recount both arms from them and read the test out again. That may save you a rerun.
3. If those records don't exist, fix the logging and rerun for 14 days. Pull the counts after the last user's 7-day window closes.

The result may well hold up once both arms are counted the same way. But a mismatch this large tends to produce convincing wrong wins.

Files are in the working directory:
- `results.json`: your input
- `readout.numbers.json`: the script's output
- `readout.json`: the readout
- `readout.html`: a page showing every number and how it was reached

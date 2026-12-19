No, don't ship this week. The test itself is broken, so the 2 point win can't be trusted. The readout's decision is **Do not trust**, under Rule 1: the arms are not the sizes a 50/50 split should give.

**The split.** With 77,002 users in total, a 50/50 split should give about 38,501 per arm. You got 40,112 in control and 36,890 in the checklist arm, so the checklist arm is 3,222 users short. Chance can't explain a gap that size (p ≈ 10⁻³¹). When the split is this far off, the readout stops there, however good the result looks.

**Engineering's aside is the likely cause.** Control logs a user on app open. The checklist arm only logs a user once the checklist finishes animating. So anyone in the checklist arm who left or got stuck before the animation finished was never counted. Those users are the least likely to link a bank account and possibly the most likely to delete their account. Leaving them out pushes both numbers in the checklist's favour:
- **Bank linking:** up 2.0 points (9.0% → 11.0%, interval 1.6 to 2.4). Some or all of that could come from the missing users rather than the checklist.
- **Account deletion guardrail:** on paper it held (2.0% → 1.9%, interval from a fall of 0.3 to a rise of 0.1 points, well inside your 0.5 point tolerance). It has the same counting problem, so that isn't reassuring either.

**The other two checks were fine.** The test ran the full planned 14 days, which is two whole weeks. The counts were taken on 23 November, after every 7-day window had closed. It had enough users to detect a 0.6 point change, below your 1 point threshold. None of that fixes the counting problem.

**Fastest way forward:**
1. Ask engineering to compare assignment logs with exposure logs. That shows how many checklist-arm users were assigned but never logged.
2. If both arms have a record of when users were assigned, recount both metrics from assignment and read the test again. That could give you a trustworthy answer in days, without rerunning.
3. If not, make both arms log at the same point and rerun for 14 days. Read it once at the end, after the last user's 7-day window closes.

The real effect may well be positive, but this data can't show it yet.

**Check script output, as printed:**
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

The page shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json

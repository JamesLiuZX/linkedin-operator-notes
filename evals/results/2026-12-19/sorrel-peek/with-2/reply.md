**Don't ship yet. Rerun the test for the full planned length.** The rule that applies is: when the main result is better but the test stopped early, extend it. You stopped on day 9 of 28 because the dashboard showed p < 0.05. If you check every day and stop on the first good day, you'll get far more false wins than 5%. That kind of stop also makes the lift look bigger than it really is.

**Main result:** budget creation rose from 10.0% to 11.2%, which is **+1.2 points**. The 95% interval is **0.4 to 2.0 points** and p = 0.003. So 1.2 is the best single guess, but the interval goes well below your 1-point bar. The real lift could be too small to be worth shipping.

**Guardrail, users who turned off notifications:** this one is **unclear, not held**. The change runs from a fall of 0.3 points to a rise of 0.5 points, and the top of that range sits right at your 0.5-point tolerance. So harm hasn't been ruled out.

**What else weakens the result:**
- It stopped after 9 of 28 days.
- 9 days isn't a whole number of weeks, so weekdays are covered unevenly.
- At this size the test could only reliably detect 1.1 points, a bit more than your 1-point bar. It didn't have enough power for the effect you care about.

**Checks on the test:**
- **Split:** passed. 12,050 vs 12,010 fits a 50/50 split (p = 0.80).
- **Duration:** failed. It stopped early and didn't cover whole weeks.
- **Power:** not enough. It could detect 1.1 points, against your 1.0-point bar.

**Next steps:**
1. Rerun for the full 28 days. I suggest 21 December to 17 January, but those dates are my proposal, so fix your own end date now.
2. Read the result once, after the end date. Don't decide from the dashboard's significance flag.
3. Keep the 1-point bar and the 0.5-point guardrail tolerance as they are.
4. Tell me if "created a budget" has a time window. If it does, take the counts only after that window has closed for the last user.

If you decide to ship now anyway, that's your call. The worst case the data still allows is a lift of only 0.4 points, with up to 0.5 points more users turning off notifications.

**Output of the check script, as printed:** 6 of 6 checks passed. The step "the counts are the right counts" was left for you to judge. It gave two warnings:
- The harmful end of the notifications interval is within 0.1 points of the tolerance. Step 3 covers this.
- The day the counts were taken wasn't recorded. Step 4 covers this.

The page shows every number and how it was calculated.

Files are in my working folder:
- readout.html
- readout.json
- results.json

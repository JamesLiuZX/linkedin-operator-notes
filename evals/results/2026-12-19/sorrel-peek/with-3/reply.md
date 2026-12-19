**Don't ship yet. The decision is extend.** The rule that applies is "the main metric is better, but the test stopped early." The lift is real enough to keep testing, but not solid enough to ship.

**Main result:** 11.2% of users with the budget on the home screen created a budget, against 10.0% in control. That's a rise of **1.2 points, with a 95% interval of 0.4 to 2.0 points**.

**Why 1.2 points above your 1-point bar isn't enough:**
- **You stopped at the first significant result.** The plan was 28 days and you stopped after 9, the first time the dashboard showed p < 0.05. Checking every day and stopping on a good one produces many more false wins than the 5% the p-value suggests. It also makes real effects look bigger than they are.
- **The interval goes below your bar.** The true lift could be as small as 0.4 points. 1.2 points is the middle estimate, not a floor.
- **The notifications guardrail is unclear.** It rose 0.1 points (3.0% vs 3.1%). Its interval runs from a fall of 0.3 points to a rise of 0.54 points, which is just past your 0.5-point tolerance. So the harm isn't ruled out.

**Checks on the test:**
- **Split:** passed. 12,050 vs 12,010 is consistent with 50/50.
- **Duration:** stopped early, after 9 of 28 days. 9 days also isn't a whole number of weeks, so weekdays and weekends aren't evenly represented.
- **Power:** not quite enough. The test could only reliably detect about 1.1 points, just above your 1-point bar.

**Next steps:**
- Restart with the same 50/50 split for the full 28 days. That length is my suggestion, repeating your original plan.
- Set the end date before it starts. Read the result once, on that date, and ignore the dashboard's p-value until then.
- At that readout, confirm the notifications guardrail's worst case is below 0.5 points before deciding to ship.

**Automated check of the readout:** all 6 checks passed (6 of 6), with two warnings:
- "Turned off notifications": the harmful end of the interval is within 0.1 points of the tolerance. Put it in the next steps. (Done.)
- `test.counted_on` is not set. Your metric is "created a budget during the test," so there may be no window to wait for, but nobody confirmed that. The next steps say to agree it before the restart.

If you want to ship anyway, that's your call. The worst case the data allows is a 0.4-point lift, below your bar, plus a 0.54-point rise in users turning off notifications, just past your tolerance.

The page shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json
- readout.numbers.json

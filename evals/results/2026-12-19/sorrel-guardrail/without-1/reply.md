**Not yet.** The paid-starts result is solid. The guardrail can't be called safe yet, for two reasons.

**1. Primary metric: passes**

- Control 10.0%, nudge 12.0%, so the lift is **+2.0 points**.
- 95% CI is about **+1.3 to +2.7 points**. Even the low end clears your 1-point bar.

**2. Guardrail: the cancellation data isn't complete**

The 7-day start windows had closed by 14 December, but the 14-day cancellation windows had not:

- The last users were assigned on 29 November and could start a plan as late as 6 December.
- Their 14-day cancellation window runs to **20 December**.
- Any user who started after about 30 November was still inside their window when you pulled the data. That's a real share of starters, and the nudge arm has more of them.

So 300 vs 345 is likely an undercount. If cancellations cluster later in the window, the undercount will be larger in the nudge arm.

**3. Even on the current numbers, the guardrail isn't cleared**

- Point estimate: +0.3 points (2.0% to 2.3%). That's inside the 0.5 tolerance.
- The test is whether you can rule out a rise above 0.5 points, and you can't. The upper bound is about **+0.58 points** (one-sided 95%) or **+0.63** (two-sided 95%).

The data is consistent with the harm being under your tolerance, but it's also consistent with it going over.

**One reassuring sign:** among people who started a plan, the cancellation rate is about the same or slightly lower with the nudge (345/1,800 = 19.2% vs 300/1,500 = 20.0%). Most of the extra cancellations seem to come from having more starters, not from worse starters. But the guardrail you agreed on is per assigned user, so judge it on that.

**What to do**

1. Re-pull cancellations on or after **21 December**, once every window has closed.
2. Recompute the guardrail and check the upper bound of the difference, not the point estimate, against 0.5 points.
   - If the upper bound is under 0.5 points, ship.
   - If it's still over, decide explicitly whether to accept the risk, or extend or re-run the test. At this sample size the guardrail estimate is only accurate to about ±0.3 points, so it may stay inconclusive.

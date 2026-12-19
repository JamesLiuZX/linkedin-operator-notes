**Not yet.** The paid-starts result passes. The guardrail doesn't pass yet: some of its counts are incomplete, and even the counts you have don't show the harm stays within 0.5 points.

## Primary: paid starts, passes

- Control 10.0%, nudge 12.0%, so the lift is +2.0 points.
- 95% CI: **+1.3 to +2.7 points**. The whole interval is above your 1-point bar.

## Guardrail: cancellations, not yet shown safe

**1. The data isn't complete.** The 7-day start windows had closed by 14 December, but the 14-day cancellation windows had not.
- The last users entered on 29 November, so they could start a paid plan as late as 6 December.
- A start on 6 December has a cancellation window running to **20 December**.
- So anyone who started after about 30 November was still inside their cancellation window when you pulled the counts. Those cancellations are missing.
- The nudge arm has 300 more starters, so it probably has more of these missing cancellations. That means the current gap likely understates the harm.

**2. Even the current counts don't clear the tolerance.**
- 2.0% vs 2.3% is a +0.3 point rise.
- 95% CI: **about 0.0 to +0.63 points**. A one-sided 95% upper bound is about +0.58.
- The question is whether the rise is below 0.5 points. The interval reaches past 0.5, so the data doesn't rule out a rise above tolerance. The point estimate being inside 0.5 doesn't settle that.

**3. Denominator.** Counting per assigned user (300/15,000 vs 345/15,000) is the right comparison. Don't switch to cancellations per starter (20.0% vs 19.2%), even though it looks better for the nudge. That compares groups selected after randomisation, and the nudge itself changed who started.

## What to do

1. **Re-pull the cancellation counts on or after 21 December.** That's when every window has closed.
2. If the upper bound is still above 0.5, the guardrail is **inconclusive, not passed**. You then have two options:
   - Run a longer or larger test. Roughly double the sample would be needed to show non-inferiority at 0.5 points if the true rise is around 0.3.
   - Make an explicit call that a cancellation rise of up to about 0.6 points is worth +2 points of starts. That's a reasonable trade, but someone should own it as a decision rather than calling the guardrail passed.

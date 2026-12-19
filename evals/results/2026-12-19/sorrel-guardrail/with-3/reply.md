**Don't ship yet. Extend.** The rise in paid starts is real. The problem is the cancellation guardrail: a rise bigger than your 0.5-point tolerance hasn't been ruled out, so it hasn't held. The stats script applied Rule 6 ("main metric better, a guardrail unclear → extend").

**Paid starts within 7 days:** up 2.0 points, from 10.0% to 12.0%. The 95% interval runs from 1.3 to 2.7 points. The whole interval is above your 1-point bar, so the gain is solid.

**Cancellations within 14 days:** up 0.3 points, from 2.0% to 2.3%. The problem is the interval around that 0.3. It runs from a fall of 0.0 points to a rise of 0.6 points. The top of that range is past your 0.5 tolerance. "0.3 is inside 0.5" only tells you the best guess is fine. To call the guardrail held, the interval has to rule out a rise above 0.5, and it doesn't yet.

**A second problem with the cancellation counts:** some users' 14-day cancellation windows hadn't closed by 14 December, when the counts were pulled.
- Users entered until 29 November and could start paying until 6 December.
- Their 14-day cancellation window runs to about 20 December.
- So on 14 December, some cancellations hadn't happened yet. The 300 vs 345 is an undercount, and it could still go up.

The 7-day paid-start window had closed, so the main result stands.

**Checks on the test itself:**
- **Split:** exactly 15,000 vs 15,000, so the 50/50 split worked.
- **Duration:** it ran the full 14 days planned, which is two whole weeks.
- **Power:** the test could reliably detect a change of 1.0 point, which matches your 1-point bar.

**Next steps:**
1. Pull the cancellation counts again on or after about 20 December, once every window has closed, and rerun the readout. That alone might settle it.
2. If it's still unclear, run the test for another 14 days at 50/50. The 14 days is my proposal, repeating your planned length. Fix the end date before it starts and read it once, after every window has closed.
3. Split cancellations by plan type (annual vs monthly). If the nudge is pulling in people who regret committing to a year, this is where it would show.

If you want to ship now anyway, that's your call. The worst case the data allows is about a 0.6-point rise in early cancellations, and that's from counts that are still incomplete.

The checker passed all 6 of its scripted checks. Its one manual item, "the counts are the right counts (yours to judge)", is exactly the cancellation-window issue above. The page shows every number and how it was calculated.

Files are in the working directory:
- readout.html
- readout.json
- results.json
- readout.numbers.json

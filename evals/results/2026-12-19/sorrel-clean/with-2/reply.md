**Yes, it worked. Ship it.** The script applied Rule 5: the main metric clearly improved and the guardrail held.

**Main result:** 12.0% of users with the new button added a goal within 7 days, against 10.0% in control. That's a rise of **2.0 points**, with a 95% interval of **1.4 to 2.6 points** (p < 0.001). The whole interval is above the 1 point you agreed was worth shipping, so even the low end of the likely effect clears your bar.

**Guardrail (support contacts about goals, per user):** it held. Both arms were at about 0.9%, and the new button was slightly lower (a fall of 0.03 points). The interval runs from a fall of 0.2 points to a rise of 0.2 points, which is well inside your 0.5 point tolerance. Since it's counted per user, there's no per-order caveat.

**Checks on the test:**
- **Split:** 20,000 vs 20,080 matches 50/50 (p = 0.69).
- **Duration:** it ran the planned 14 days, which is two whole weeks, and didn't stop early.
- **Power:** the test could reliably detect an effect as small as 0.8 points, which is below your 1 point bar, so it was big enough.
- **Counting window:** counts were pulled on 7 December, after every user's 7-day window had closed.

Nothing weakens the result. There are no flags: no early stop, no partial week, the target effect was set before the test, and the interval stays above it.

**`check.py` output:**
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
The last line is for you to confirm: that these are the right counts from the right population.

**Suggested next steps:** roll the button out to everyone. Then watch the 7-day goal-adding rate to check it stays near 12.0%, and keep an eye on support contacts about goals for the first few weeks.

Files are in the working directory. `readout.html` shows every number and how it was reached. Also there: `results.json` (the input), `readout.numbers.json` (the script's output) and `readout.json`.

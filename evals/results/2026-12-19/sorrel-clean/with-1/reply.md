**Yes, it worked. Ship it.** Rule 5 fired: the main metric clearly improved and the guardrail held.

**Main result.** The share of users who added a goal within 7 days rose **2.0 points**, from 10.0% to 12.0%. The 95% interval runs from **1.4 to 2.6 points** (p < 0.001). The low end of that interval is still above the 1-point bar you agreed before the test, so the gain is very likely worth shipping.

**Guardrail: users who contacted support about goals. It held.** The rate went from 0.90% to 0.87%, a fall of 0.03 points. The interval runs from a fall of 0.2 points to a rise of 0.2 points. That rules out any rise near your 0.5-point tolerance. It's counted per user, so you can read it directly.

**Checks on the test itself**
- **Split:** 20,000 vs 20,080 is consistent with the planned 50/50 (p = 0.69). It passed.
- **Duration:** it ran the planned 14 days, which is two whole weeks, and didn't stop early. The counts were pulled on 7 December, after every user's 7-day window had closed.
- **Power:** the test could reliably detect a change of 0.8 points, which is smaller than your 1-point bar. It was big enough for the effect you care about.

Nothing weakens the result. The script raised no warnings: no early stop, no part week, the target effect was set beforehand, and the interval doesn't reach below it.

**After launch**
- Expect the 7-day goal-adding rate to settle near 12% rather than 10%.
- Keep watching support contacts about goals.

**`check.py` output, as printed:**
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
The last line can't be scripted: you need to confirm the counts came from the right query.

Files are in the working directory:
- `readout.html`: the page, which shows every number and how it was reached
- `readout.json`
- `results.json`
- `readout.numbers.json`

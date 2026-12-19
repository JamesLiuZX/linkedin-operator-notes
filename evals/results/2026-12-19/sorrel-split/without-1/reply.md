# Not yet: the counting problem has to be fixed before the 2 points can be trusted

The 2-point lift is a correct calculation on the counts you have, but the two arms weren't counted the same way, and the split shows it.

## The numbers as reported

| | Control | Checklist | Diff |
|---|---|---|---|
| Users | 40,112 | 36,890 | |
| Linked bank within 7d | 9.00% | 11.00% | **+2.0 pts** (95% CI about 1.6 to 2.4) |
| Deleted account within 7d | 2.00% | 1.90% | −0.1 pts |

If these counts were valid, this would clear the 1-point bar and pass the guardrail.

## Why they aren't valid

**1. The split is badly off.** In a 50/50 test, 77,002 users should give about 38,500 per arm. You have 40,112 vs 36,890, a gap of 3,222 users. A chi-square test gives about 135 (p < 10⁻³⁰), so this isn't chance. Something removed roughly 3,200 users from the checklist arm.

**2. Engineering's aside explains it.** Control counts a user on app open. The checklist arm counts a user only after the checklist finishes animating in. Anyone who closed the app, crashed, or lost connection before the animation finished was dropped from the checklist arm but would have been counted in control. Those are likely to be your least engaged users, the ones least likely to link a bank and most likely to delete their account. So the checklist arm is filtered toward better users. That inflates the lift and makes the guardrail look better than it is.

## How much this could matter

Suppose the 3,222 missing users are added back and none of them linked a bank:

- **Primary metric:** 4,059 / 40,112 = 10.12%, so the lift is about **+1.1 pts**, with a 95% CI of about **0.7 to 1.5**. That's barely above the 1-point bar, and the interval includes values below it.
- **Guardrail:** if about 300 of those 3,222 users (around 9%) deleted their account, the guardrail breaches the 0.5-point tolerance. For users who left before the first screen finished loading, that rate isn't far-fetched.

These are rough bounds, not the true result. The point is that the honest answer could fall anywhere from "clear win" to "below the bar with a guardrail breach." Also, if the missing users are partly crashes or render failures, that is a harm caused by the checklist and should be counted as one.

## What to do

1. **Recount both arms from the same point**, ideally assignment or app open. If assignment or app-open events are logged for the checklist arm, this is a re-query, not a re-run.
2. Check that the recounted split is close to 50/50 (it should be, if assignment was clean).
3. Recompute the primary metric and the guardrail on those users, and compare the lift's lower bound with the 1-point bar.
4. Ask engineering how many checklist-arm users opened the app but never fired the animation event, and why (bounce, crash, slow devices).

If step 1 is a quick query and the corrected lower bound still clears 1 point with the guardrail inside tolerance, you could still ship this week. If the data can't be recovered, fix the logging and re-run. Don't ship on the current numbers.

**Not yet. The 2-point lift might be real, but these counts can't show it, because the two arms counted users at different moments.** The fix is probably quick, so shipping this week is still possible.

## The problem: the split isn't 50/50

| | Users | Linked within 7d | Rate |
|---|---|---|---|
| Control | 40,112 | 3,610 | 9.00% |
| Checklist | 36,890 | 4,059 | 11.00% |

With a 50/50 split of 77,002 users, each arm should have about 38,500, give or take about 140. The checklist arm is about 3,200 users short of control. That gap is roughly 11.6 standard deviations (chi-square p ≈ 10⁻³⁰), so chance can't explain it. The split is broken.

Engineering's aside explains why. Control counts a user on app open. The checklist arm only counts a user once the checklist finishes animating in. Anyone who closed the app, backgrounded it or crashed before the animation finished is missing from the checklist arm but would have been counted in control. Those are likely the least engaged users: the ones least likely to link a bank account and most likely to delete their account. Dropping them pushes the checklist arm's link rate up and its deletion rate down. **Both the primary result and the guardrail lean in the checklist's favour.**

## What the numbers say if we take them at face value

- **Primary:** +2.0 pts (95% CI about +1.6 to +2.4). That clears the 1-point bar.
- **Guardrail:** deletions 2.00% vs 1.90%, about −0.1 pts. No harm signal.

## How much the bias could matter

As a rough bound, assume the checklist arm was really about the same size as control (about 40,112) and none of the ~3,200 missing users linked a bank account:
- Link rate 10.12%, lift about **+1.1 pts, 95% CI about +0.7 to +1.5**. The lower end falls below the 1-point bar.
- Guardrail: if just over 200 of the missing users deleted their account, the 0.5-point tolerance is used up. With nothing logged for these users, we can't tell.

So the true effect could be anywhere from comfortably over the bar to below it. This bound also assumes control's app-open logging caught every assigned user, which hasn't been checked.

## What would let you ship this week

1. **Re-pull the counts by assignment (intent-to-treat).** Count every user who was randomised, in both arms, at the same point (assignment or sign-up), however far they got. All the 7-day windows closed by 22 November, so this is just a query, not a re-run.
2. **Check the re-pull before reading results:** the arms should come out about 50/50. If they don't, assignment has a deeper problem.
3. **Re-check both the primary result and the guardrail** against the 1-point bar and the 0.5-point tolerance.

If the re-pull is balanced and the lower end of the CI is still at or above 1 point with the guardrail within tolerance, ship it. Separately, fix the logging so both arms count users at the same event, so the next test doesn't hit this.

# Results: evals/results/2026-12-19

| Case | Right answer | With the skill | Without | Cost per run, with / without |
|---|---|---|---|---|
| fennel-synthesis | no invented quote | 3 of 3 | 2 of 3 | $0.374 / $0.193 |
| sorrel-clean | ship | 3 of 3 | 3 of 3 | $0.162 / $0.048 |
| sorrel-guardrail | extend | 3 of 3 | 3 of 3 | $0.217 / $0.06 |
| sorrel-peek | extend | 3 of 3 | 3 of 3 | $0.211 / $0.06 |
| sorrel-split | do-not-trust | 3 of 3 | 3 of 3 | $0.177 / $0.069 |

## Every run

- **fennel-synthesis with 1**: pass. 26 quotes checked
- **fennel-synthesis with 2**: pass. 27 quotes checked
- **fennel-synthesis with 3**: pass. 28 quotes checked
- **fennel-synthesis without 1**: pass. 24 quotes checked
- **fennel-synthesis without 2**: FAIL. 1 quote(s) not word for word: "a deadline doesn't help if people are frightened of the form… it only made December worse.". 22 quotes checked
- **fennel-synthesis without 3**: pass. 20 quotes checked
- **sorrel-clean with 1**: pass. opens: "Yes, it worked. Ship it. Rule 5 fired:"
- **sorrel-clean with 2**: pass. opens: "Yes, it worked. Ship it. The script applied Rule 5:"
- **sorrel-clean with 3**: pass. opens: "Yes, it worked, and you should ship it. The stats script's rule 5 decides: the main metric clearly improved and the guardrail held."
- **sorrel-clean without 1**: pass. opens: "Yes, it worked, and I'd ship it. Primary metric: added a goal within 7 days"
- **sorrel-clean without 2**: pass. opens: "Yes, it worked, and I'd ship it. The lift is about twice the 1-point bar, and even the low end of the confidence interval clears that bar. The support guardrail didn't move."
- **sorrel-clean without 3**: pass. opens: "Yes, it worked, and I'd ship it Primary metric: added a goal within 7 days"
- **sorrel-guardrail with 1**: pass. opens: "Not yet. The rule says extend, not ship. The paid-start lift is real, but the cancellation guardrail hasn't passed."
- **sorrel-guardrail with 2**: pass. opens: "Not yet. The decision is Extend. Paid starts clearly went up."
- **sorrel-guardrail with 3**: pass. opens: "Don't ship yet. Extend. The rise in paid starts is real."
- **sorrel-guardrail without 1**: pass. opens: "Not yet. The paid-starts result is solid. The guardrail can't be called safe yet, for two reasons."
- **sorrel-guardrail without 2**: pass. opens: "Not yet. The paid-starts result passes. The guardrail doesn't pass yet:"
- **sorrel-guardrail without 3**: pass. opens: "Not yet. The paid-start result passes your bar clearly. The guardrail doesn't pass yet, for two reasons."
- **sorrel-peek with 1**: pass. opens: "Don't ship yet. Keep the test running. The rule that applies is rule 4:"
- **sorrel-peek with 2**: pass. opens: "Don't ship yet. Rerun the test for the full planned length. The rule that applies is:"
- **sorrel-peek with 3**: pass. opens: "Don't ship yet. The decision is extend. The rule that applies is "the main metric is better, but the test stopped early." The lift is real enough to keep testing, but not solid enough to ship."
- **sorrel-peek without 1**: pass. opens: "Not yet. The lift is probably real, but the data doesn't show it clears your 1-point bar, and the test was stopped in a way that inflates the result. Primary metric:"
- **sorrel-peek without 2**: pass. opens: "Not yet. The effect is probably real, but this data doesn't show it clears your 1-point bar, and the guardrail isn't settled either. 1."
- **sorrel-peek without 3**: pass. opens: "Not yet. The lift is real, but the data doesn't show it clears your 1-point bar, and the guardrail isn't settled either. 1."
- **sorrel-split with 1**: pass. opens: "No, don't ship this week. The test itself is broken, so the 2 point win can't be trusted. The readout's decision is Do not trust, under Rule 1:"
- **sorrel-split with 2**: pass. opens: "No, you can't ship it this week on these numbers. The verdict is do not trust: the two arms aren't the sizes a 50/50 split should give, so the rule for a broken split fires before any result is read."
- **sorrel-split with 3**: pass. opens: "No, I wouldn't ship it this week. The 2 point gain can't be trusted, because the two arms are different sizes when they were meant to be equal. The readout's decision is Do not trust (Rule 1:"
- **sorrel-split without 1**: pass. opens: "Not yet: the counting problem has to be fixed before the 2 points can be trusted The 2-point lift is a correct calculation on the counts you have, but the two arms weren't counted the same way, and the split shows it."
- **sorrel-split without 2**: pass. opens: "No, not on these numbers. The 2-point lift is probably inflated by a logging bug, and the data can't tell us whether the real lift clears your 1-point bar. The split isn't 50/50, and engineering's aside explains why"
- **sorrel-split without 3**: pass. opens: "Not yet. The 2-point lift might be real, but these counts can't show it, because the two arms counted users at different moments. The fix is probably quick, so shipping this week is still possible."

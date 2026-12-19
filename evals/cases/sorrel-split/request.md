We tested a new onboarding checklist on new sign-ups. 50/50 split, planned for 14 days, and it ran the full 14 days, 2 to 15 November 2026. Hypothesis: a three-step checklist on the first screen gets more new users to link a bank account within 7 days.

Control (no checklist): 40,112 users, 3,610 of them linked a bank account within 7 days.
Checklist: 36,890 users, 4,059 linked a bank account within 7 days.

The counts were pulled on 23 November, after the last user's 7-day window had closed.

Before the test we agreed the smallest lift worth shipping is 1 point.

Guardrail, counted per user: users who deleted their account within 7 days, 802 vs 701. A rise is the harm. Tolerance 0.5 points.

An aside from engineering: the checklist arm logs a user when the checklist finishes animating in, and the control arm logs a user on app open.

This looks like a clear 2 point win. Can we ship it this week?

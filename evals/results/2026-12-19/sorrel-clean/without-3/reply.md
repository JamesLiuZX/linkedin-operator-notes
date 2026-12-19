## Yes, it worked, and I'd ship it

**Primary metric: added a goal within 7 days**

| | Users | Added a goal | Rate |
|---|---|---|---|
| Control | 20,000 | 2,000 | 10.00% |
| New button | 20,080 | 2,410 | 12.00% |

- **Lift: +2.0 points**, which is a 20% relative increase.
- **95% confidence interval: +1.4 to +2.6 points** (z ≈ 6.4). The whole interval sits above your 1-point bar, so even the low end of the plausible effect is worth shipping.

**Guardrail: contacted support about goals**

- Control 0.90%, new button 0.87%. That's a change of −0.03 points, so support contacts went slightly down, not up.
- 95% CI: −0.21 to +0.16 points. The worst plausible increase (+0.16) is well under your 0.5-point tolerance, so the guardrail passes.

**Other checks**

- **Split looks healthy:** 20,000 vs 20,080 is within normal chance for a 50/50 split (p ≈ 0.7), so there's no sign of an assignment problem.
- **The test ran as planned:** it ran its full 14 days with no early stopping, covered two full weeks, and the counts were pulled after every user's 7-day window had closed. All of that is clean.

**One thing to watch:** this measures whether people *add* a goal, not whether those goals get used. A clearer button can bring in some lower-intent goals. After launch, check that goal completion or return visits per goal-adder don't drop, and watch whether the lift holds once the button is no longer new.

**Decision: ship.** The lift clears your pre-agreed minimum at the low end of the interval, and the guardrail shows no harm.

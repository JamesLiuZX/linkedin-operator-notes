## The idea

Somewhere in the first week, the users who stay do something the others do not. Find that action and onboarding has one job: get more new users to do it, sooner.

Reforge describes activation as taking a user from signing up to a habit around the product's core value, in three steps: setup, the aha moment and the habit (Elena Verna's summary is in the sources). The aha moment is the first time a user gets the value. Slack's is the famous one. Stewart Butterfield said a team that had exchanged 2,000 messages had really tried Slack, and that 93% of those customers were still using it.

Finding yours is arithmetic. Take the early actions you already track, try each at a few thresholds ("at least 2 orders in 14 days"), and compare the share who stayed among users who did it with those who did not. Two traps wait. The first is a big gap on a small group: users who built six plans stay, but almost nobody builds six plans, so that describes power users, not a moment. The finder's score, the Matthews correlation, handles that trap: it is high only when an action both separates stayers from leavers and is reached by enough users.

The second trap is a symptom. People who stay open the app more, so app opens predict staying, and pushing notifications to raise them adds opens, not value. No score can catch that. Lenny Rachitsky's test for a good activation metric is that it causes retention, and a correlation alone cannot show that. So treat the finder's answer as a hypothesis, and the next step as a test.

## Run it this week

1. **Decide what stayed means**, and when you measure it: active in week 4, an order in weeks 6 to 8, a renewal. It becomes one column of 1s and 0s.
2. **Pull one row per new user** from a few recent cohorts, a few thousand rows if you have them: an id, the outcome, and a count of each early action in the first 7 or 14 days. Count only actions that happen before the outcome window starts.
3. **List five to ten candidate actions** a new user could reach in the first days: an invite, a share, a second order, a connected tool, a first edit. Leave out pure activity counts such as logins.
4. **Run the finder and read the top three**, not only the top one. Check how many users reach each: a rare action is a trait of power users.
5. **Ask which candidate the product can push.** A saved basket can prompt a second order. Nothing can prompt an app open into value.
6. **Check it on a later cohort.** Run the next month's sign-ups through the same table. If the threshold moves or the ranking changes, the first answer was partly noise.
7. **Write the test.** Nudge half of new users towards the action, hold the rest back, and measure retention, not the action. Size it with the test plan play.

## What good looks like

A clear winner: the top score well ahead of the second, at a threshold that a large share of new users can reach in their first days. If the top two are close, look at which one comes first in the journey and which one the product can influence.

A gap that is big enough to matter. Lenny Rachitsky and Yuriy Timen suggest that users who hit the activation milestone should retain at least twice as well as those who do not. The finder shows both rates, so you can check.

An action that is a step towards the core value (a teammate in the workspace, a recap sent, a second order), not a setup step or an activity count. And a threshold that holds when you run a later cohort.

## The mistakes

- **Sorting by the stay rate.** "Workspaces that created six plans stayed at 67%" sounds like a discovery until you see that 6% of workspaces got there. Rank by a score that counts reach as well as the gap.
- **Treating the correlation as the cause.** Keen users do everything, and they also stay. The aha moment is a hypothesis until a test moves retention by moving the action.
- **Picking a symptom.** App opens, logins and page views go with staying because staying users open the app. Push them and you get opens, not value.
- **Counting actions inside the outcome window.** If the outcome is "active in week 4", an action counted over weeks 1 to 4 includes week 4 itself, and the answer is circular.
- **Fitting the threshold on one cohort.** The best threshold on one month's users is partly that month's noise. Check it on the next cohort before it becomes a goal.
- **Calling a setup step the aha moment.** Connecting a calendar or filling in a profile feels like progress, but it is not the value. In the Vireo case it barely moves retention.

## Do it with AI

Copy the finder's result and paste it to your agent with the prompt below. It turns the top candidates into the places in onboarding where you could push them, and a test that would show whether pushing works.

```
Here is the result of the aha moment finder on our new users. Treat every
candidate as a correlation, not a cause. For the top two candidates:
1. Say in one line why each might cause staying, and why it might only be a
   sign of keen users.
2. List three places in our first-week journey where we could nudge more new
   users towards it, cheapest first.
3. Draft a test: who is in it, what the nudge is, the primary metric (the
   retention outcome, not the action itself) and one guardrail.
Do not change any number, and mark anything you had to assume.
```

The journey teardown workflow shows how other products push the same moment in their first screens, and when the test ends, the experiment readout workflow makes the call.

## Sources

- Elena Verna, [I bet you are doing product activation all wrong](https://www.elenaverna.com/p/hey-b2b-i-bet-you-are-measuring-activation) (2023), on Reforge's definition of activation and its setup, aha and habit moments.
- Lenny Rachitsky, [How to determine your activation metric](https://www.lennysnewsletter.com/p/how-to-determine-your-activation) (2022), on why the metric has to be causal for retention, and checking it with an experiment.
- Lenny Rachitsky and Yuriy Timen, [What is a good activation rate](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate) (2022), including the rule of thumb that activated users should retain at least twice as well.
- First Round Review, [From 0 to $1B: Slack's Founder Shares Their Epic Launch Strategy](https://review.firstround.com/from-0-to-1b-slacks-founder-shares-their-epic-launch-strategy/) (2015), for the 2,000 messages.
- Davide Chicco and Giuseppe Jurman, [The advantages of the Matthews correlation coefficient (MCC) over F1 score and accuracy in binary classification evaluation](https://pmc.ncbi.nlm.nih.gov/articles/PMC6941312/) (BMC Genomics, 2020), on the score the finder uses.

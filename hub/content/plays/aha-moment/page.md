## The idea

In their first days, users who stay tend to do something the others do not, or do more of it. Find that action and onboarding has one job: get more new users to do it, sooner.

Reforge describes activation as three steps from sign-up to a habit around the core value: setup, the aha moment and the habit (as Elena Verna sums it up). The aha moment is the first time a user gets the value. Slack's famous number sits later, nearer the habit. Stewart Butterfield said a team that had exchanged 2,000 messages had really tried Slack, and that 93% of those customers were still using it. First Round Review called it a magic number.

Finding yours is arithmetic: try each early action at a few thresholds ("at least 2 orders in 14 days") and compare the stay rates of those who did it and those who did not. The first trap is a big gap on a small group. In the Larkspur case, 43% of workspaces that made six or more plans in their first week paid, against 11% of all, but only 6% got there: power users, not a moment. The finder's score, the Matthews correlation, falls as fewer users reach an action, so a rare one needs a much bigger gap to rank high. It is not a full guard (those six plans still score 0.25), so check each candidate's reach too.

The second trap is a symptom. Staying users open the app more, so app opens predict staying, but pushing notifications to raise them adds opens, not value. No score catches that. Lenny Rachitsky's test for a good activation metric is that it causes retention, which a correlation cannot show: treat the finder's answer as a hypothesis and the next step as a test.

## Run it this week

1. **Decide what stayed means**, and when you measure it: active in week 4, an order in weeks 6 to 8, a trial that converts to paid, a renewal. It becomes one column of 1s and 0s.
2. **Pull one row per new user** from a few cohorts old enough to have reached the end of the outcome window, a few thousand rows if you have them: an id, the outcome, and a count of each early action in the first 7 or 14 days. Count only actions that happen before the outcome window starts. Someone who signed up three weeks ago cannot yet be active in week 4 and would count as a leaver, so leave their outcome blank: the finder leaves those rows out.
3. **List five to ten candidate actions** a new user could reach in the first days: an invite, a share, a second order, a connected tool, a first edit. Leave out pure activity counts such as logins. (The Tangelo case keeps app opens in on purpose, to show what a symptom does to the ranking.)
4. **Run the finder and read the top three**, not only the top one. Check how many users reach each: a rare action is a trait of power users.
5. **Ask which candidate the product can push.** A prompt to repeat the first basket can push a second order. A notification can raise app opens, but not the value that brings people back.
6. **Check it on a later cohort.** Run the next month's sign-ups through the same table. If the threshold moves or the ranking changes, the first answer was partly noise.
7. **Write the test.** Nudge half of new users towards the action, hold the rest back, and make retention the primary metric. Track the action as well: if the nudge did not move it, the test says nothing about the aha moment. Size it with the test plan play.

## What good looks like

A clear winner: the top score well ahead of the second (the finder calls a second close when it scores at least 60% of the top), at a threshold that a large share of new users can reach in their first days. If the top two are close, look at which one comes first in the journey and which one the product can influence. In the Larkspur case the second is an invite, the only way a teammate gets in today, so it comes first and is the one the product can push.

A gap that is big enough to matter. Lenny Rachitsky and Yuriy Timen suggest that users who hit the activation milestone should retain at least twice as well as those who do not. The finder shows both rates and the ratio between them, so you can check. Its Do it share at that threshold is your activation rate for the milestone, the number to set beside the survey medians above.

An action that is a step towards the core value (a teammate in the workspace, a recap shared, a second order), not a setup step or an activity count. And a threshold that holds when you run a later cohort.

## The mistakes

- **Sorting by the stay rate.** "43% of the workspaces that created six or more plans went on to pay" sounds like a discovery until you see that 6% of workspaces got there. Rank by a score that counts reach as well as the gap.
- **Treating the correlation as the cause.** Keen users do everything, and they also stay. The aha moment is a hypothesis until a test moves retention by moving the action.
- **Picking a symptom.** App opens, logins and page views go with staying because staying users open the app. Push them and you get opens, not value.
- **Counting actions inside the outcome window.** If the outcome is "active in week 4", an action counted over weeks 1 to 4 includes week 4 itself, and the answer is circular.
- **Fitting the threshold on one cohort.** The best threshold on one month's users is partly that month's noise. Check it on the next cohort before it becomes a goal.
- **Calling a setup step the aha moment.** Connecting a calendar or filling in a profile feels like progress, but it is not the value. In the Vireo case, hosts who connected a calendar stayed at 34%, against 27% of those who did not: a score of 0.07, last in the table.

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
   retention outcome, not the action itself), a check that the nudge moved
   the action, and one guardrail.
Do not change any number, and mark anything you had to assume.
```

The journey teardown workflow shows how other products push the same moment in their first screens, and when the test ends, the experiment readout workflow makes the call.

## Sources

- Elena Verna, [I bet you are doing product activation all wrong](https://www.elenaverna.com/p/hey-b2b-i-bet-you-are-measuring-activation) (2023), on Reforge's definition of activation and its setup, aha and habit moments.
- Lenny Rachitsky, [How to determine your activation metric](https://www.lennysnewsletter.com/p/how-to-determine-your-activation) (2022), on why the metric has to be causal for retention, and checking it with an experiment.
- Lenny Rachitsky and Yuriy Timen, [What is a good activation rate](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate) (2022), including the rule of thumb that activated users should retain at least twice as well.
- First Round Review, [From 0 to $1B: Slack's Founder Shares Their Epic Launch Strategy](https://review.firstround.com/from-0-to-1b-slacks-founder-shares-their-epic-launch-strategy/) (2015), for the 2,000 messages.
- Davide Chicco and Giuseppe Jurman, [The advantages of the Matthews correlation coefficient (MCC) over F1 score and accuracy in binary classification evaluation](https://pmc.ncbi.nlm.nih.gov/articles/PMC6941312/) (BMC Genomics, 2020), on the score the finder uses.

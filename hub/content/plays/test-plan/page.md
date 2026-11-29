## The idea

A test cannot see every lift. Below a threshold set by how many people it has, a real improvement looks the same as noise. So the most useful decision in a test is made before it starts: the smallest lift that would be worth shipping. Everything else follows from it.

Four numbers set the size of a test:

- **The baseline**: the metric in control today, for the same people the test will reach.
- **The smallest lift worth shipping**, also called the minimum detectable effect. Halve it and the test needs about four times the people.
- **The false positive rate** you accept, usually 5%. It is the chance of calling a win when nothing changed.
- **The power**, usually 80%. It is the chance of seeing a real lift of the size you named.

Divide the people needed by the people who arrive each week and you have the runtime. Round up to whole weeks, so every weekday is in both arms.

Two rules protect the result once it starts. Fix the length in advance and read the result once, at the end: checking every day and stopping on the first good day turns noise into wins. And before you read anything, check the split. If a 50/50 test did not come back 50/50, something is adding or losing people in one arm, and no amount of statistics can fix that.

## Run it this week

1. **Write the hypothesis in one line**: the change, the metric, the direction, and who sees it. "Putting last week's shop on Home gets more returning customers to order within 7 days."
2. **Pull the baseline** from the last four full weeks, for exactly the people the test will include. A site-wide rate is not the rate for returning customers.
3. **Agree the smallest lift worth shipping** with whoever decides. Ask: below what lift would we not ship this even if it were real? Say it in points, not percent.
4. **Put the numbers in the planner.** If it says more than six to eight weeks, change the plan, not the maths: test a bolder change, pick a metric closer to the change, include more of the traffic, or use pre-test data to cut the variance.
5. **Write the plan down and share it before launch**: run length, primary metric, the guardrails and how much harm each may show, and what result means ship, extend or stop.
6. **When it ends, check the split first.** Only then read the result.

## What good looks like

A good plan fits on a page and was shared before launch: the hypothesis, one primary metric, the guardrails with how much harm each may show, the smallest lift worth shipping, the run length in whole weeks, and what result means ship, extend or stop.

A good runtime is two to four weeks. Shorter misses weekly patterns; much longer and the decision is waiting on the test, not the other way round. If the planner says eight weeks, the fix is upstream: a bolder change or a metric closer to it.

A good split check is boring. When it is not, the test is not read until someone can say what broke.

## The mistakes

- **Choosing the lift from the traffic you have.** "We can detect 3 points in two weeks, so 3 points it is." The lift worth shipping is a business question. If the traffic cannot see it, the test is the wrong tool, not the lift.
- **Mixing relative and absolute.** A "5% lift" on a 20% baseline is 1 point, not 5. Teams agree a number and mean different things by it.
- **Peeking.** Looking every day and stopping when it turns significant. The planned length is part of the test.
- **Stopping mid-week.** A Tuesday-to-Friday test has no weekend in it, and weekend shoppers behave differently.
- **Adding variants for free.** Each extra variant compared with control needs its own share of the false positive rate, so the test gets longer.
- **Reading a result with a broken split.** A sample ratio mismatch means the groups are no longer comparable. Find the cause first: a redirect, a crash, a bot filter or tracking that fires in one arm only.

## Do it with AI

Copy the planner's result and paste it to your agent with this:

```
Here is my test plan from the test planner. Write a one-page test brief from it:
the hypothesis, the primary metric, two or three guardrails with how much harm
each may show, the run length, and the decision rule for ship, extend and stop.
Add a short list of what would make us distrust the result. Do not change any
number, and mark anything you had to assume.
```

When the test ends, the experiment readout workflow takes the counts and makes the call, with a script doing the arithmetic and the split check built in.

## Sources

- Evan Miller, [How Not To Run an A/B Test](https://www.evanmiller.org/how-not-to-run-an-ab-test.html), on peeking and fixing the sample size in advance.
- Evan Miller, [Sample Size Calculator](https://www.evanmiller.org/ab-testing/sample-size.html).
- Ron Kohavi, Diane Tang and Ya Xu, *Trustworthy Online Controlled Experiments* (Cambridge University Press, 2020).
- Aleksander Fabijan and others, [Diagnosing Sample Ratio Mismatch in Online Controlled Experiments](https://www.microsoft.com/en-us/research/publication/diagnosing-sample-ratio-mismatch-in-a-b-testing/) (KDD 2019).
- Alex Deng and others, [Improving the Sensitivity of Online Controlled Experiments by Utilizing Pre-Experiment Data](https://exp-platform.com/cuped/) (WSDM 2013), the method usually called CUPED.

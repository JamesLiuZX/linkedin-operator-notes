## The idea

A test cannot see every lift. Below a threshold set by how many people it has, a real improvement looks the same as noise. So the most useful decision comes before the test starts: the smallest lift worth shipping. Once that is agreed, the rest of the sizing is arithmetic.

Four numbers set the size of a test:

- **The baseline**: the metric as it is today, for the same people the test will reach.
- **The smallest lift worth shipping.** The test's minimum detectable effect, the smallest lift it can see at your chosen power, must be no bigger. Halve the lift and the test needs about four times the people.
- **The false positive rate** you accept, usually 5%. It is the chance of calling a difference, up or down, when nothing changed.
- **The power**, usually 80%. It is the chance of seeing a real lift of the size you named.

Divide the people needed in all arms by the new people entering the test each week: that is the runtime. Count each person once: a weekly shopper adds nobody after their first week. Round up to whole weeks, so each day of the week, weekend included, counts the same number of times. Then add the metric's own window: a 7-day order rate is ready a week after the last person enters.

Two rules protect the result. Fix the length in advance and decide only at the end, unless it is a sequential test with checkpoints set beforehand: stopping on the first good day turns noise into wins. And check the split before you read anything. If a 50/50 test came back further from 50/50 than chance allows, something is adding or losing people in one arm, and no statistics can fix that.

## Run it this week

1. **Write the hypothesis in one line**: the change, the metric, the direction, and who sees it. "Putting last week's shop on Home gets more returning customers to order within 7 days."
2. **Pull the baseline** from the last four full weeks, for exactly the people the test will include. A site-wide rate is not the rate for returning customers.
3. **Agree the smallest lift worth shipping** with whoever decides. Ask: below what lift would we not ship this even if it were real? Say it in points (33.4% to 34.4% is 1 point), not as a percentage of the baseline.
4. **Put the numbers in the planner.** If it says more than eight weeks, change the plan, not the maths: test a bolder change, pick a metric closer to the change, include more of the traffic, or, if the people were active before the test, use their pre-test data to cut the variance.
5. **Write the plan down and share it before launch**: run length, primary metric, the guardrails and how much harm each may show, and what result means ship, extend or stop.
6. **When it ends, check the split first.** Only then read the result.

## What good looks like

A good plan fits on a page and was shared before launch, and its numbers were agreed before anyone saw data: the baseline, the lift worth shipping in points, the run length in whole weeks, and the harm each guardrail may show.

A good runtime is one to four whole weeks. Less than a week misses part of the weekly cycle, and two weeks are safer than one: a single week holds each day only once, so one odd day, such as a holiday, weighs heavily. Much longer and the decision is held up by the test. If the planner says more than eight weeks, the fix is upstream: a bolder change or a metric closer to it.

A good split check is boring. When it is not, the test is not read until someone can say what broke.

## The mistakes

- **Choosing the lift from the traffic you have.** "We can detect 3 points in two weeks, so 3 points it is." The lift worth shipping is a business question. If the traffic cannot see it, the test is the wrong tool, not the lift.
- **Mixing relative and absolute.** A "5% lift" on a 20% baseline is 1 point, not 5. Teams agree a number and mean different things by it.
- **Peeking.** Looking every day and stopping when it turns significant. The planned length is part of the test.
- **Stopping mid-week.** A Tuesday-to-Friday test has no weekend in it, and weekend shoppers behave differently.
- **Adding variants for free.** Each extra variant takes its own share of the traffic and, compared with control, its own share of the false positive rate. At a 5% false positive rate and 80% power, going from two arms to three makes the test about 80% longer.
- **Reading a result with a broken split.** A sample ratio mismatch means the groups are no longer comparable. Find the cause first: a redirect, a crash, a bot filter, or logging that fires in one arm only or at a different moment in each arm.

## Do it with AI

Copy the planner's result and paste it to your agent with this prompt, after filling in the three lines at its end:

```
Here is my test plan from the test planner, with the hypothesis, the primary
metric and the guardrails we agreed. Write a one-page test brief: the
hypothesis, the primary metric, each guardrail with the most harm it may show,
the run length, and the decision rule for ship, extend and stop. Add a short
list of what would make us distrust the result. Do not change or add any
number. Where something is missing, leave a blank and say so.

Hypothesis: [the change, the metric, the direction, who sees it]
Primary metric: [name]
Guardrails: [name, which way is harm, the most harm we accept, in points]
```

When a two-arm test ends, the experiment readout workflow takes the counts and applies fixed rules for ship, extend, stop or do not trust, with a script doing the arithmetic and checking the split first, and the call stays yours.

## Sources

- Evan Miller, [How Not To Run an A/B Test](https://www.evanmiller.org/how-not-to-run-an-ab-test.html), on peeking and fixing the sample size in advance.
- Evan Miller, [Sample Size Calculator](https://www.evanmiller.org/ab-testing/sample-size.html). It takes the variance under the null from the baseline alone, where this planner uses the average of the two rates, so its answers run slightly lower: 34,995 in each arm for Tangelo, against 35,175 here.
- Ron Kohavi, Diane Tang and Ya Xu, *Trustworthy Online Controlled Experiments* (Cambridge University Press, 2020).
- Aleksander Fabijan and others, [Diagnosing Sample Ratio Mismatch in Online Controlled Experiments: A Taxonomy and Rules of Thumb for Practitioners](https://www.microsoft.com/en-us/research/publication/diagnosing-sample-ratio-mismatch-in-online-controlled-experiments-a-taxonomy-and-rules-of-thumb-for-practitioners/) (KDD 2019).
- Alex Deng and others, [Improving the Sensitivity of Online Controlled Experiments by Utilizing Pre-Experiment Data](https://exp-platform.com/cuped/) (WSDM 2013), the method usually called CUPED.

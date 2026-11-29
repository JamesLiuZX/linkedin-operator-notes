# Test plan brief

> One page, written and shared before launch, so every number in it is agreed before anyone sees data. Lines that start with > are prompts: write under each one, then delete it. Lifts and harms go in points: 33.4% to 34.4% is 1 point.

- **Test:**
  > Its name, and who wrote this brief.
- **Shared on:**
  > The date it went to whoever decides and the team, before launch.

## Hypothesis

> One line: the change, the metric, the direction, and who sees it.

## Primary metric

- **Metric:**
  > The one rate the decision rests on, with its window, such as ordered within 7 days.
- **Baseline:**
  > The metric today, from the last four full weeks, for exactly the people the test will include, with those dates.

## Guardrails

> The metrics that must not get worse: for each, which way is harm and the most harm it may show, in points.

| Guardrail | Which way is harm | The most harm it may show, in points |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## Smallest lift worth shipping

- **Lift, in points:**
  > Below what lift would we not ship this even if it were real? Agreed with whoever decides, not picked from the traffic you have.

## Traffic and the split

- **New eligible people a week:**
  > Count each person once, even if they come back every week.
- **Share of them in the test:**
  > The percentage of eligible people who enter it. Raising it is the cheapest way to finish sooner.
- **Arms and split:**
  > Arms, control included, split evenly, such as 50/50: the planner and its split check assume equal arms.

## Run length

- **People per arm:**
  > From the test planner, at the false positive rate and power you set: usually 5% and 80%.
- **Runtime:**
  > Whole weeks, from the planner. One to four is good; over eight, change the plan, not the maths.
- **Dates:**
  > The start, the last day people enter, and the read date: the last day plus the metric's window.

## Decision rule

> Written now and read once, on the read date. Check the split before anything else, and do not stop on the first good day.

- **Do not trust if:**
  > The split check fails, or anything else you name now, such as an outage or logging that changed mid-test.
- **Stop if:**
  > The result that ends it, such as the primary metric or a guardrail clearly worse, or no clear effect after the full run.
- **Extend if:**
  > The result that buys more time, such as a guardrail still unclear, and for how long: set the new end date now.
- **Ship if:**
  > The result that ships it, such as the primary metric clearly better and every guardrail within the most harm it may show.

## Who decides

- **Makes the call:**
  > One person, named now, who agreed the lift and the rule above and decides on the read date.

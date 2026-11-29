## The idea

A north star on its own is a scoreboard. Nobody can work on "weekly orders delivered on time" directly. A team can work on how often customers come back, or how many orders arrive late: what Amazon calls controllable input metrics, in Colin Bryar and Bill Carr's *Working Backwards*. A metric tree writes down which is which, and how much each one counts.

Amplitude's North Star Playbook, co-written by John Cutler, describes the shape: one metric that captures the value customers get and is a leading indicator of revenue, with a handful of inputs under it, three to five in Amplitude's guide, that teams can influence directly. A metric tree writes the links as arithmetic: weekly orders delivered on time is active customers, times orders per active customer, times the on-time rate, and active customers is returning plus new.

Once it is arithmetic, two rules follow that settle most arguments about priorities:

- **Inputs that multiply are worth the same.** A 10% gain in active customers, or in orders per active customer, lifts the north star by 10%. The choice between them is about cost and room, not size: a 91% on-time rate cannot rise a full 10%.
- **An input that is added in matters by its share.** If new customers are 13% of active customers, a 10% gain in new customers lifts the north star by about 1.3%.

Mixpanel's guide to metric trees names two kinds of link: component relationships, which combine exactly, and influence relationships, metrics that move together with no formula linking them. This tool keeps influences out of the maths: an influence is a hypothesis to test, not a box to add up. And every push needs a counter-metric beside it, a number the push could damage, so a gain is not paid for elsewhere.

## Run it this week

1. **Write the north star as value delivered, counted over the period your customers naturally use the product**, often a week. "Orders delivered on time", not "revenue": revenue is what you capture, and it lags.
2. **Break it into three to five inputs that multiply or add up to it exactly.** If you cannot write the formula, you have found an influence, not an input. Note it for a test.
3. **Fill in last week's numbers for every leaf**, from one source and one date range, so the top of the tree matches your dashboard. If it does not, a definition is off.
4. **Paste the tree into the tool and read the 10% bars.** Note which inputs tie, which are capped at 100%, and which sit in a small share of a sum. The tool stops a percentage at 100% only when its name marks it as a share (rate, share, conversion or retention), so net revenue retention and growth rates can rise past 100%.
5. **Try the change your team believes it can make in the what-if**, at the size it believes, and compare it with the best case for the other inputs.
6. **Name one owner for each leaf, and one or two counter-metrics** for the input you choose to push. Write both on the page.
7. **Run it again every quarter** with fresh numbers. Shares drift, and last quarter's best lever may not be this quarter's.

## What good looks like

- The top of the tree works out to the number on your dashboard. Until it does, do not trust any bar.
- Every leaf has one owner: a team that can move it this quarter.
- The input you pick has the biggest effect for a change you can actually make, which is not always the longest bar.
- Each push has a counter-metric beside it, with the line it must not cross.

## The mistakes

- **Putting revenue at the top.** Revenue counts what you capture, not the value customers get, and it moves late. Amplitude's guidance is to sit the north star upstream of revenue, as a leading indicator.
- **Writing influences into the maths.** "Faster delivery raises orders per customer" may be true, but it is a hypothesis. As a formula it makes the tree look more certain than it is.
- **Inputs nobody owns.** A box no team can move this quarter is a report, not a lever. Break it down until someone can.
- **Pushing a rate with no room left.** A 91% on-time rate can rise only 9.9% before it reaches 100%. The same effort on a 20% rate has far more room.
- **Ignoring shares.** Doubling a small branch can move the top less than a modest gain in a big one. Check the share before you staff the work.
- **No counter-metrics.** Every input can be pushed in a way that hurts customers. Name what a push could break, and watch it.

## Do it with AI

Copy the tool's result, which is the tree, the 10% test and your what-if, and give it to your agent with this prompt. It asks for a one-page metrics brief that keeps every number as the tool worked it out; check the numbers in what comes back against the tool's.

```
Here is my metric tree from the metric tree tool, with the 10% test and
one what-if. Write a one-page metrics brief from it: the north star and
why it measures value to customers, each input with a suggested owner,
the input to work on this quarter and why, and one counter-metric for
that input with the line it must not cross. Do not change any number.
Mark anything you assumed, and list the influences (things that may move
an input but are not in the maths) as hypotheses to test.
```

Then take the input you chose to the decision-ready PRD workflow, so the change meant to move it is written as a numbered point a reviewer can approve and a test can check.

## Sources

- Amplitude, [North Star Playbook](https://amplitude.com/books/north-star), co-written by John Cutler.
- Julia Sholtz, [Every Product Needs a North Star Metric: Here's How to Find Yours](https://amplitude.com/blog/product-north-star-metric) (Amplitude, 2024), on three to five inputs and leading indicators.
- Dillon Baker, [What is a metric tree? The complete guide with examples](https://mixpanel.com/blog/metric-tree/) (Mixpanel, 2025), on component and influence relationships.
- Colin Bryar and Bill Carr, *Working Backwards* (St. Martin's Press, 2021), on the controllable input metrics behind Amazon's results.

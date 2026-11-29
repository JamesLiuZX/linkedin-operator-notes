## The idea

Every backlog score hides a guess, and the guess that does the most damage is the one about how sure you are. RICE, the formula Sean McBride described at Intercom in 2018, puts the guesses in the open: reach (people a quarter) times impact (3 massive, 2 high, 1 medium, 0.5 low, 0.25 minimal) times confidence, divided by effort. Intercom counts effort in person-months; this tool uses person-weeks.

Confidence is the weak spot. Teams type 80% because it feels right, and the most certain person in the room wins. Itamar Gilad's Confidence Meter ties confidence to the kind of evidence behind an idea: opinions count for almost nothing, tests and launch data for a lot. This tool uses a simpler ladder of our own, inspired by his:

| The evidence you have | Write | Confidence |
| --- | --- | ---: |
| Opinion, yours included | opinion | 10% |
| One customer request | request | 20% |
| Several interviews | interviews | 40% |
| Usage data | data | 60% |
| A test or prototype result | test | 80% |
| Launched and measured elsewhere | launched | 100% |

The second weak spot is false precision. A score of 6,120 against 5,960 means nothing when reach and effort could each be off by half. So the tool ranks the backlog 2,000 times and redraws every estimate each time: reach by up to a factor of about 1.4 either way in two runs out of three, effort a little wider because effort estimates run optimistic, and impact one step up or down, more often the lower the confidence. A place in the order is worth defending when it holds in most runs.

## Run it this week

1. **Pick one goal** and list only the items that serve it. RICE compares work competing for the same people and the same outcome, not everything the company could do.
2. **Count reach from data**: the people a quarter who would meet the change, from analytics, not from whoever asked loudest.
3. **Agree the impact scale before scoring.** Write down what "massive" means for this goal, so a 3 means the same thing on every row.
4. **Write the evidence, not the confidence.** Put the best evidence you hold for each item in the evidence column, as a word from the ladder. The tool sets the percentage.
5. **Estimate effort with the people who will build it**, in person-weeks across design, engineering and data. Split anything over about two months into parts you can score apart.
6. **Run the ranker and read three things**: how often the top item is really first, how often the top 3 holds, and which pair swaps most.
7. **Buy the cheapest evidence that would settle the contested pair**, then score again. That is often a query or a handful of interviews, not a build.

## What good looks like

A good ranking compares items that serve one goal, with every confidence traced to a rung of the ladder and every effort estimated by the people who will do the work.

A good top item is first in most runs and rests on usage data or better. When the top of the list rests on opinion, the useful output is a test, not a roadmap.

A good read names the pair that swaps most and the evidence that would settle it. When two items swap and both are already measured, the scores are simply close: decide on strategy, or on which is cheaper to undo.

## The mistakes

- **Typing the confidence.** "80%" because it feels right. Write the evidence and let the ladder set the number.
- **Ranking across goals.** Retention work and acquisition work count reach in different people and impact in different outcomes. Rank each goal's list on its own.
- **Reading small differences.** 6,120 against 5,960 is a tie with estimates this rough. Read the runs, not the decimals.
- **Scoring giant items whole.** A twelve-week item hides several bets with different reach and impact. Split it and score the parts.
- **Calling every idea massive.** The top of the impact scale is where opinions go to look important. The ladder's 10% for opinion is the correction, and the runs show how often a massive guess slips.
- **Scoring once.** A backlog scored in January is a record of January's guesses. Score again after every test and every launch.

## Do it with AI

Copy the result, or the table on its own with "Copy as a table", and paste it to your agent with this prompt. It turns the ranking into a short decision note and an evidence plan, without changing a number.

```
Here is my backlog ranking from the backlog ranker: a RICE table with
confidence from an evidence ladder, and how often each item made the top 3
in 2,000 simulated runs. Write a one-page prioritisation note: what we start
now and why, what we test before building and how (the cheapest evidence
that would move it up the ladder), and what we drop this quarter. For the
pair that swaps most, say what result would settle it. Quote every number
exactly as it appears, and mark anything you had to assume.
```

The pre-mortem with tripwires workflow then stresses the item you start with before you commit to it, and the decision-ready PRD turns it into a page a reviewer can approve point by point.

## Sources

- Sean McBride, [RICE: Simple prioritization for product managers](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/), Intercom (2018): the formula and the impact scale.
- Itamar Gilad, [Product Discovery With ICE and The Confidence Meter](https://itamargilad.com/the-tool-that-will-help-you-choose-better-product-ideas/): confidence set by the kind of evidence behind an idea. The ladder here is our own simplification of it.
- Itamar Gilad, *Evidence-Guided: Creating High-Impact Products in the Face of Uncertainty*, on deciding by evidence rather than opinion.
- Daniel Kahneman, *Thinking, Fast and Slow* (2011), on the planning fallacy: why estimates of effort run optimistic.

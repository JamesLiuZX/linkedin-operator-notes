## The idea

Most products grow through channels: you pay or work for each new user, and when you stop, growth stops. A loop is different: the people who use the product bring the next ones in, and some of those bring more.

Brian Balfour, Casey Winters, Kevin Kwok and Andrew Chen made the case in a 2018 Reforge essay, Growth Loops are the New Funnels: the fastest-growing products are better seen as loops, where each cohort of users leads to the next. The arithmetic is older: David Skok's viral coefficient, K, is invitations sent times the share that convert. A sharing loop splits K into three measurable steps: how often an active user shares, how many people each share reaches, and how many of those sign up. Multiply them for K, the sign-ups an active user brings each trip round the loop.

Two more numbers decide whether the loop matters. The cycle time is how often an active user goes round: every 7 days for someone who shares a weekly report. Skok argued it matters more than K, because a faster loop compounds sooner; this model counts in weeks, so in it the two trade one for one. The other is retention: people only share while active, so a user who stays four weeks on a weekly loop goes round four times.

If each new user brings fewer than one more over their active life, the loop cannot grow by itself. It multiplies your other channels instead, by 1 / (1 - K times the trips each user makes). That is the usual case, and a good one: a loop that turns every 1,000 sign-ups into 1,600 is worth building. If your numbers say each user brings more than one, check them: real loops slow as they use up the people within reach.

## Run it this week

1. **Draw the loop in one line**: who shares what, with whom, and what makes them sign up. "Vireo emails a recap to everyone in the meeting; they see Made with Vireo; some sign up."
2. **Measure each step on today's users**: how many shares an active user makes in a cycle, how many people a share reaches, and the share of those who sign up. Use a normal month, not a launch week.
3. **Measure the cycle time and retention**: how many days an active user takes to go round once, from one round of sharing to the next (7 for a weekly recap), and the share of new users still active a week later. Count the shares in step 2 over that same cycle.
4. **Put the numbers in the model** and read three things: the amplification, where weekly sign-ups settle, and the loop input that matters most.
5. **Compare the top loop input with 10% more traffic.** More people from other channels always adds exactly 10%, so it is the yardstick: a loop input with a longer bar is worth more than the same push spent on other channels. A step of K, or a faster cycle, only beats it once each new user brings about half a sign-up or more over their active life, so losing to traffic is normal and does not make the loop a channel. The loop is a channel when weekly sign-ups settle less than 10% above your other channels, and then you judge it on what it costs.
6. **Prototype one step, not the whole loop**: in this model every step of K is worth the same, so pick the one furthest below what similar products manage, or the cheapest to change: the share prompt, the page a viewer lands on, or the reward. Each one can be a switch in a flagged prototype.
7. **Measure again after launch** and update the inputs. K usually falls as the loop reaches past the keenest users.

## What good looks like

Every input measured on real users, with the date and the group it came from, so anyone can check it. Guesses are fine for a first run, as long as they are marked as guesses.

A loop worth the work: weekly sign-ups settle at least 10% above your other channels, the line the tool uses, and the input that matters most is one the team can move. A loop that settles lower is one more channel, and that can still be fine if it is cheap.

For a loop that pays a reward, a cost per loop sign-up below what your other channels pay for a customer, after allowing for the people who would have joined anyway.

## The mistakes

- **Taking K from the launch week.** The first sharers are the keenest users. Measure on a normal month, and expect K to fall as the loop reaches further.
- **Ignoring the cycle time.** Two loops with the same K grow at very different speeds if one goes round in 3 days and the other in 30.
- **Forgetting retention.** People share only while they are active. On a weekly loop, a product people leave within a week gets one trip per user.
- **Measuring the loop as one number.** "Our K is 0.2" hides which step is weak. Measure shares, reach and sign-ups separately, because each has a different fix.
- **Paying for referrals that would have come anyway.** A referral reward is paid on every referred sign-up, including friends who were about to join, so each extra customer costs more than the reward.
- **Building the whole loop before testing one step.** Prototype one step, test it, then build the next.

## Do it with AI

Copy the model's result and paste it to your agent with the prompt below. It turns the numbers into a measurement plan for each input and a prototype brief for the loop input that matters most.

```
Here is my growth loop from the loop model tool. Do three things:
1. For each input (shares, reach, sign-up rate, cycle time, retention), say
   how we would measure it on today's users, which event or table it comes
   from, and how long the measurement takes.
2. For the loop input that matters most, list three product changes that
   could move it, cheapest first, each with the screen it changes.
3. Write a prototype brief for the cheapest change: what the user sees, the
   switch that turns it on, and the number that would tell us it worked.
Do not change any number, and mark anything you had to assume.
```

The flagged prototype workflow turns that brief into a clickable prototype where each change is a switch a reviewer can turn on and off.

## Sources

- Brian Balfour, Casey Winters, Kevin Kwok and Andrew Chen, [Growth Loops are the New Funnels](https://www.reforge.com/blog/growth-loops) (Reforge, 2018).
- David Skok, [Lessons Learned: Viral Marketing](https://www.forentrepreneurs.com/lessons-learnt-viral-marketing/) (For Entrepreneurs, 2009), on the viral coefficient and viral cycle time.
- Brian Balfour, [Product Channel Fit Will Make or Break Your Growth Strategy](https://brianbalfour.com/essays/product-channel-fit-for-growth) (2017), on building the product to fit its channel, including his point that virality thrives when the viral cycles are short.
- Andrew Chen, *The Cold Start Problem* (Harper Business, 2021), on network effects and why growth stalls as it saturates its market.

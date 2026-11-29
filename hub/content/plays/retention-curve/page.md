## The idea

Of the people who start using your product, does anyone stay? If the retention curve keeps falling, every new user leaks away in the end, and more sign-ups only fill a leaking bucket faster. If it flattens, some group found lasting value, and growth builds on them.

The curve comes from a cohort table. Each row is a group of people who signed up in the same week or month, each column a period since sign-up, and each cell the share of that group still active. Average the rows that reached each period, weighted by size, and you have the curve. Alex Schultz, who ran growth at Facebook, put the test plainly in a 2014 Stanford lecture: if the curve ends up flat, parallel to the x-axis, you have a viable business and product-market fit for some part of the market.

Sequoia's data science team describes three shapes. A curve that keeps declining towards zero means no product-market fit yet. A curve that flattens means some users found value, and the higher it flattens, the healthier the product. A rare curve smiles: it rises again as people who left come back.

So read two numbers first: where the curve flattens, which is when most of the leaving is over, and the floor, which is how many stay. Then read a third, because the average hides it: are the newest cohorts doing better or worse than the oldest at the same age? The late periods of the average rest on the oldest cohorts only, so a product that is getting better can still look the same.

The reader calls the average curve flat from the period after which no period loses 1.5 points or more, and it needs at least two later periods to say so.

## Run it this week

1. **Choose what active means**: the action that shows someone got value, such as a plan edited, an order placed or a recap shared. A login curve flattens higher and tells you less.
2. **Pick the period to match how often people should use the product**: weeks for a weekly shop, months for a planning tool.
3. **Export a cohort table** with at least six sign-up cohorts and the count of active people in each period. Leave a cell blank where a cohort is too young to have reached it.
4. **Paste it into the reader** and write down three numbers: where it flattens, the floor, and the newest cohorts against the oldest.
5. **Read the shape before the numbers.** Declining means fix retention before you spend on growth. Flattening means work on the periods before the floor. Smiling means find out who comes back.
6. **Interview both sides of the flattening point**: five people who left before it and five who stayed past it. Ask what they were trying to get done, and what happened in their first weeks.
7. **Run it again every month** with the newest cohort added. The newest-against-oldest number moves before the average does.

## What good looks like

A curve that flattens, early, at a level the business can live on. Sequoia's guide puts it simply: the higher the level at which the curve flattens, the healthier the product.

A floor judged against products like yours, counted the same way. Lenny Rachitsky and Casey Winters set good and great bars for six-month retention by category, from the answers of 20 growth practitioners and public data: from about 25% and 45% for consumer social apps to about 70% and 90% for enterprise software. Each category counts from a different start: registered users for consumer social, people who started a paid subscription for consumer SaaS, companies that started paying for SMB and mid-market software. Compare yourself with your category and its starting point, not with the best number you have heard.

Newer cohorts at least as good as older ones at the same age. If the newest cohorts are worse, find out where they came from before you celebrate the sign-up numbers.

## The mistakes

- **Reading the blended average only.** It mixes old cohorts with new, and its late periods rest on the oldest. A product that is getting better can look flat, and one getting worse can look fine.
- **Counting logins as active.** A login says someone opened the product, not that they got anything from it. Use the action that carries the value.
- **Calling a floor from a thin tail.** The last periods often rest on one or two cohorts. One good month at the end is noise until the next cohort confirms it.
- **Comparing a weekly curve with a monthly one.** The same product looks different in weeks and in months. Compare like with like: use a benchmark only in its own unit, and only if it counts from the same start as your table, such as every sign-up, a first purchase or a first payment.
- **Treating a smile as proof.** Win-back emails, seasons and price changes also bring people back. Find out who returns and what they do before you design for it.
- **Working on the wrong period.** The floor is set before the curve flattens, so the work goes into the periods before it, starting with the first sessions.

## Do it with AI

Copy the reader's result and paste it to your agent with the prompt below. It turns the curve into an interview plan aimed at the periods where people leave.

```
Here is my retention curve from the retention curve reader. Write an
interview plan from it:
1. Who to talk to: people who left before the flattening point and people
   who stayed past it, and how to find each group in our data.
2. Eight open questions about what they were trying to get done and what
   happened in their first weeks. No leading questions.
3. What we would need to hear to explain any gap between the newest
   cohorts and the oldest, or, if there is none, why the floor has not
   moved.
Do not change any number, and mark anything you had to assume.
```

Then run the interview synthesis workflow on the transcripts: it turns them into themes where every claim shows how many people said it and links to their words.

## Sources

- Alex Schultz, [Growth](https://www.youtube.com/watch?v=n_yHZ_vKjno), lecture 6 of How to Start a Startup (Stanford and Y Combinator, 2014), on the curve that flattens parallel to the x-axis.
- Sequoia Capital's data science team, [Retention](https://articles.sequoiacap.com/retention), on declining, flattening and smiling curves and how to read a cohort table.
- Brian Balfour, [Why Retention Is The Silent Killer](https://www.reforge.com/blog/retention-engagement-growth-silent-killer) (Reforge, 2017), on curves that flatten rather than go to zero, and why retention without engagement is half the picture.
- Lenny Rachitsky with Casey Winters, [What is good retention](https://www.lennysnewsletter.com/p/what-is-good-retention-issue-29) (June 2020), good and great six-month retention by category, set from the answers of 20 growth practitioners and public data.

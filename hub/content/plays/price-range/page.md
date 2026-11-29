## The idea

Ask customers what they would pay and you get a polite number. Ask them where a price starts to feel wrong and you get something you can use. That is the idea behind the price sensitivity meter, which the Dutch economist Peter van Westendorp presented at the ESOMAR congress in 1976.

Each person answers four questions about the same product, described the same way:

- **Too cheap**: at what price would it be so cheap that you would doubt the quality?
- **Cheap**: at what price would it be a bargain, a great buy for the money?
- **Expensive**: at what price would it start to feel expensive, though you would still consider it?
- **Too expensive**: at what price would it be so expensive that you would not consider it?

Each question becomes a curve: at each price, the share of people who would put it in that bucket. Turned over, the cheap curve gives "not cheap" (the price is past their bargain price) and the expensive one "not expensive" (still below their expensive price). The acceptable range runs from the point of marginal cheapness, where "too cheap" meets "not cheap", to the point of marginal expensiveness, where "too expensive" meets "not expensive". The optimal price point is where as many call the price too cheap as too expensive, and the indifference point where as many call it cheap as expensive.

Implementations differ on which curves to cross. This tool uses van Westendorp's original range, the default in the R package pricesensitivitymeter. Wikipedia and several survey tools cross "too cheap" with "expensive" and "too expensive" with "cheap", a narrower range the tool also reports, for comparing with other tools.

The method measures what people say, not what they do. Treat the range as where to run a price test, not as the price.

## Run it this week

1. **Pick who to ask**: people who understand the product, such as current users, trial users who have reached its value, or prospects just after a demo. Aim for at least 100 answers per segment you care about, so no single person moves a curve by more than a point.
2. **Describe the product and the unit first**: what is included, and what the price is per (a month, a seat, an order). Everyone reads the same description.
3. **Ask the four questions in the same order for everyone**, each as an open number, plus one question that puts each person in a segment, such as their plan, team size or how often they use it.
4. **Paste the answers into the tool.** Read the range, the optimal point and the indifference point, and check how many rows were left out and why.
5. **Switch between segments.** If one segment's optimal point sits outside another segment's range, no single price suits both well, and two plans may fit better than one.
6. **Put your price on the curves** with "Your price": inside or outside the range, and how many people reject it at each end.
7. **Test two prices inside the range** on new customers before you change anything. The test plan play sizes that test.

## What good looks like

A good survey reaches people who know the product, describes it the same way to everyone, and gets enough answers per segment that one person is a point or less on every curve.

A good result has few people rejecting the optimal point: a small share call it too cheap and a small share too expensive. A range with both points inside it proves little on its own, because when every row is in order the arithmetic almost always produces one. When many people reject even the optimal point, the answers usually mix very different buyers, or people pictured different products. Many rows left out point to a misread question, and a segment whose optimal point sits outside another's range points to two markets.

A good read checks each segment before trusting the pooled range. A pooled range can sit between two segments and fit neither.

A good decision uses the range to choose what to test, and a price test to choose the price. The survey narrows the search; it does not end it.

## The mistakes

- **Asking people who have never used it.** A price for something they cannot picture is a guess, and the curves come out wide and flat.
- **Pooling different buyers.** Solo users and teams often have different ranges. One pooled range can sit between them and fit neither.
- **Reading the optimal point as the price that earns the most.** It is where "too cheap" and "too expensive" balance, not where revenue peaks. The method asks no purchase question; the Newton, Miller and Smith extension adds two for that.
- **Keeping rows that are out of order.** Someone whose bargain price is above their too expensive price misread a question. Their answers count the same person as both cheap and expensive, or both too cheap and too expensive, at some prices, which moves the crossings. Leave them out and fix the wording.
- **Comparing results across tools without checking the convention.** Two tools can report different ranges from the same answers, and even one convention gives slightly different prices: the R package leaves out anyone who gives one price to two questions and, where two curves meet at several prices, takes the lowest, while this tool keeps those people and takes the middle. Say which crossing you used.
- **Stopping at the survey.** Saying a price is acceptable is not paying it. Confirm with a price test on new customers.

## Do it with AI

Copy the result and paste it to your agent with this prompt. It turns the numbers into a short pricing proposal and the test that would confirm it, without treating what people said as proof of what they will pay.

```
Here is my result from the price range finder. Write a one-page pricing
proposal from it: the price or prices you recommend and why, what it means
for each segment, the two prices to test and who sees each, and the result
that would make us change the plan. Quote every number exactly as it appears
in the result, say which range convention it uses, and mark anything you had
to assume. Do not treat stated prices as proof of what people will pay.
```

The decision-ready PRD workflow takes the proposal from there: each pricing change becomes a numbered point, tied to the survey and to the test that would confirm it.

## Sources

- Peter van Westendorp, "NSS-Price Sensitivity Meter (PSM): a new approach to study consumer perception of price", *Proceedings of the ESOMAR Congress* (1976), the original method.
- [Van Westendorp's Price Sensitivity Meter](https://en.wikipedia.org/wiki/Van_Westendorp%27s_Price_Sensitivity_Meter), Wikipedia: the four questions, the narrower range convention, and extensions such as Newton, Miller and Smith's.
- Max Alletsee, [pricesensitivitymeter](https://cran.r-project.org/package=pricesensitivitymeter), an R package on CRAN. Its "original" range is the one this tool uses; its "narrower" range is the one Wikipedia describes.
- Paddle, [How to use value metrics to optimize pricing](https://www.paddle.com/blog/value-metrics-pricing), on pricing by the unit of value a customer gets.
- Madhavan Ramanujam and Georg Tacke, *Monetizing Innovation* (Wiley, 2016), on talking about willingness to pay before you build.

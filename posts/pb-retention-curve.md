---
title: "Lenny Rachitsky's 40% retention bar counts paid subscribers, not sign-ups"
slug: pb-retention-curve
pillar: growth
section: growth
status: ready
derivedFrom: hub/content/plays/retention-curve/page.md
publishAt: 2027-01-07T01:00:00Z
platforms: linkedin
tags: retention, cohort-analysis, product-management
media: /hub/plays/retention-curve/carousel.pdf, /hub/og/play-retention-curve.png
---

<!-- EVIDENCE
Claim: The 40% that Lenny Rachitsky and Casey Winters call good six-month retention for consumer SaaS counts from people who started a paid subscription, so a cohort table counted from sign-up cannot be held against it: the invented Vireo case, grouped by the month hosts started paying for Pro, flattens from month 5 at 27.2%, and its month 6, 29%, is under that bar.
Moment: On 29 Nov 2026 a review of the retention curve reader found that my first version held two of its three worked cases against bars that count from a different start. The cases and their benchmark picks were committed that day in f924f5e and the bars in 495e1d6, on the session branch claude/playbook-a-plus; neither commit is on master. Run on that commit's data, the read told Vireo, whose table was new hosts by the month they joined, that its month 6 retention of 29% was below the Consumer SaaS range of 40% to 70%, and told Larkspur, whose table is new trial workspaces, that its month 6 of 17% was below the SMB and mid-market range of 60% to 80%. The fix, in the working tree the same day, grouped Vireo by the month hosts started paying for Pro, turned Larkspur's benchmark off, and gave every band a note naming whom it counts.
Numbers: Real-world, from the play's first benchmark card in hub/content/plays/retention-curve/meta.json, checked against the article itself on 29 Nov 2026 (Lenny Rachitsky, What is good retention?, Lenny's Newsletter, dated Jun 09, 2020): "Consumer SaaS: ~40% is GOOD, ~70% is GREAT"; "The denominator in this category is users who have started a paid subscription"; the period is the article's question "What do you consider GOOD and GREAT user retention (at 6 months)?", and the tool compares the band at month 6 (BENCHMARKS consumer-saas, period "month 6"). The byline is Lenny Rachitsky alone; he calls Casey Winters "my incredible partner on this research" and writes "Together, we reached out to 20 of the most experienced growth practitioners we know" and "Taking these insights and combining them with available public data, we've come up with a set of concrete recommendations", which is "He and Casey Winters set it in 2020". Worked case, all from run() in hub/src/js/plays/retention-curve.js on hub/content/plays/retention-curve/data/vireo.csv with Vireo's controls in meta.json (unit month, benchmark consumer-saas), invented, 29 Nov 2026: twelve monthly cohorts, November 2025 to October 2026 (cohorts.length 12); 122,190 hosts in all (users); month 1 average 52.9% (p1 0.5291); flattens from month 5 (flat 5); settles at 27.2% (floor 0.2723, mean of months 9 to 11); month 6 is 29% (curve[6] 0.2896, the read prints 29%, below the 40% they call good); the newest three cohorts (2026-08 to 2026-10) keep 53.0% at month 1 and the oldest three (2025-11 to 2026-01) 53.0% (trend k 3, at 1, newest 0.5303, oldest 0.5305, gap printed +0.0 pts); "a year of cohorts" is the twelve monthly cohorts, and "month 1 has not moved" is that +0.0 pts gap, with every cohort's month 1 between 52.4% and 53.5%; "the months before month 5" is the read's "The work is before month 5", and the interviews on both sides of it are the read's "interview some who left and some who stayed" and the page's step 6. "My tool's first example" and "that first example" are the Vireo case as committed in f924f5e and 495e1d6 (new hosts by the month they joined, 45,020 in all), which is "grouped Vireo's hosts by sign-up month and held them against that 40% bar" (that commit's read: "your month 6 retention of 29% is below the range"). "A second case" is Larkspur (controls benchmark smb-saas then, none now). The review and the fix are dated 29 November 2026.
Names: Lenny Rachitsky, Casey Winters, What is good retention? (Lenny's Newsletter), AI Workflow Handbook and its playbook, the retention curve reader (hub/src/js/plays/retention-curve.js), Vireo (an invented AI meeting recap company) and its Pro plan, Larkspur (an invented planning tool for product teams).
Cost: My first version compared tables with bars that count different people, in two of its three worked cases, and I did not see it until a review did. The tool cannot tell what a pasted table counts from: it trusts the reader's choice of band and only prints whom that band counts. It shows where people stop leaving, never why; a period needs two cohorts behind it to be judged, a floor needs four judged periods, and the 1.5 point flattening line is the reader's own threshold, not a published standard. The 40% bar was set from the answers of 20 growth practitioners and public data, so it is a heuristic, not a measured average, and it is from 2020. Vireo, Larkspur and every worked-case number are invented. The privacy line is scoped to the pasted table: the tool and hub/src/js/plays/_lib.js make no network request and keep only the chosen case id in localStorage, while the page's subscribe form, once set up, does send what is typed into it.
Counterexample: A table with no bar counted from its own start, such as Larkspur's trial workspaces, has nothing fair to compare with; there the shape and the newest-against-oldest gap are the whole read, and the benchmark stays off.
Reader action: Before the next growth plan, export a cohort table counted from the same start as the bar you will use (for consumer SaaS, the paid subscription), paste it into the reader, and write down where it flattens, the floor, and the newest cohorts against the oldest.
-->

## Draft

Lenny Rachitsky's 40% retention bar counts paid subscribers, not sign-ups.

He and Casey Winters set it in 2020: good six-month retention for consumer SaaS. My tool's first example held sign-ups against it.

The tool is a free retention curve reader I built for the playbook on my site. Paste a cohort table and it shows where the curve flattens, the floor it settles on, and whether your newest cohorts beat your oldest.

The worked case is Vireo, an invented AI meeting recap app. Twelve monthly cohorts, 122,190 hosts in all, now grouped by the month each started paying for Pro.

In month 1, 52.9% are still active. The curve flattens from month 5 and settles at 27.2%.

Month 6 is 29%, under the 40% bar.

The newest three cohorts keep 53.0% at month 1, and so do the oldest three: a year of cohorts, and month 1 has not moved.

The shape is right. The level is not.

So the work goes into the months before month 5, starting with interviews: hosts who left before it and hosts who stayed past it.

What I got wrong: that first example grouped Vireo's hosts by sign-up month and held them against that 40% bar. I did the same to a second case: trial workspaces against a bar for paying companies.

A review caught both on 29 November 2026, and the tool now says whom each bar counts.

It runs in your browser, and the table you paste never leaves the page.

Takeaway: before you hold your curve against a benchmark, check that both count from the same start.

#ProductManagement #Retention #Growth

## First comment

The retention curve reader, three worked cases and the sources: /playbook/retention-curve/

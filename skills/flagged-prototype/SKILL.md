---
name: flagged-prototype
description: Builds a clickable prototype, a phone app or a web app in a browser window, as a single HTML file in which every proposed change is a switch that can be turned on and off, numbered like the points of a PRD, with a pin on each change and presets for today, the first release and everything. It can also carry what each change is estimated to be worth and how long a test would take to prove it, the analytics events each change adds, tasks for a usability test with one person at a time, and empty, error and extreme states. Use when someone wants a prototype, mock-up or clickable demo of proposed product changes, wants to compare the product today with a proposal, wants reviewers to judge each change separately, or has a PRD (prd.json from decision-prd or any numbered list of changes) to bring to life. Not for production UI or design files, and not for changes with no screen such as pricing logic.
license: MIT
compatibility: The prototype itself needs only a browser. scripts/build.mjs and scripts/check.mjs need Node 18 or later. Without Node, paste the spec into assets/template.html by hand and apply references/quality-bar.md by reading.
metadata:
  author: James Liu
  version: "1.2.0"
  homepage: https://jamesliuzx.github.io/linkedin-operator-notes/workflows/flagged-prototype/
---

# Flagged prototype

Produce `prototype.html`: one file a reviewer opens in a browser. On the left, a phone or a browser window running the product. On the right, a panel with one switch per proposed change. With every switch off the device shows the product as it is today. Each switch adds one change and puts a numbered pin on it. The reviewer can also compare today with the proposal, take a guided tour, and approve, hold or cut each point.

Four more parts make it useful past the first review, each in a tab of the panel or the tools row, and each only when the spec carries it:

- **Impact.** What each change is estimated to add to one metric, where the estimate comes from, and how many people and weeks a test needs to prove its low end.
- **Tracking.** The events each change adds, copied as CSV or Markdown, and a live log of the events a reviewer fires by clicking.
- **Test.** Tasks for a usability test with one person at a time: timed, taps counted, results added up across people.
- **State.** The same screens with empty, error and extreme data.

You write one thing: a **spec**, a JavaScript module that describes the screens and the switches. The runtime in `assets/template.html` does the rest (the device, the panel, navigation, presets, pins, compare, tour, review, the four parts above, links that carry the state). The spec format and the kit of screen classes are in [references/format.md](references/format.md). Read it before writing.

## What you need before building

1. **The changes, numbered.** `prd.json` from `decision-prd`, or any list where each change has an ID. If the changes are not numbered, number them yourself as N.n and show the user the list before building.
2. **The product today.** Screenshots or a description of each screen on the journey. If you have neither, ask. Do not invent the current product. If one screen on the journey was never described and nobody can be asked, draw the plainest version of it, and list it under assumptions when you hand over.
3. **One colour and the product's name.**

## Stop instead of building when

- **A change has no screen.** Say which, and leave it out. A switch that changes nothing visible fails the check.
- **You do not know what the screen looks like today.** The off state is the whole point. Ask for it.
- **There are more than about ten switches.** A reviewer cannot hold more. Propose one prototype per area.

## Procedure

1. **Choose the frame and the journey.** A phone app gets `frame: "phone"`, a web app gets `frame: "desktop"`. Then pick the three to six screens a reviewer walks through, in order, and write them as `journey`.
2. **Draw today first.** Build every screen as it is today, with all switches off, using the kit classes (`p-` for a phone, `d-` for a window). Use realistic, clearly made-up data and keep it in one `state()` function.
3. **Add one switch per change.** For each: the ID from the PRD, a label of a few words, a note of one or two sentences saying what changes and why, and the screens it touches.
4. **Branch the screens on the switches.** Wrap each addition in `ctx.on("1.1")`. Give the added element `ctx.flag("1.1")` so it animates in, and `ctx.pin("1.1")` so it carries its number. When a switch replaces something, render the old version when it is off.
5. **Leave open values open.** Where the PRD has not decided a price, date or limit, draw `<span class="d-slot">price</span>` (in a window) or say it is undecided (on a phone). Do not invent it.
6. **Make every control answer.** A control on the journey navigates or acts. Anything else carries `data-toast-text` saying what it would do: "Opens saved payment methods." No dead taps.
7. **Make the journey finishable** with every switch off, with every switch on, and under each preset. If today's product has a dead end that a change fixes, keep the dead end and give it today's way out.
8. **Add presets:** Today (nothing on), the first release (the IDs in the first rollout row), Everything. Add `paths` so each screen can be opened directly.
9. **Write the tour.** Six to twelve steps that a reviewer could follow cold. Step one shows today. Then one change per step, with a `say` of a sentence. Use `tap`, `set` and `sheet` to reach controls and dialogs. Fields are in [references/format.md](references/format.md).
10. **Size what each change is worth.** Name the one metric the PRD is trying to move and set `metric` from the team's own numbers: the rate today and how many people arrive in a week, with `source` saying where both came from. Then give every switch an `impact`: a low and a high lift on that metric, and one sentence of `evidence`. Fill it from the PRD's evidence and its "how you would know", and say in the sentence where each number came from: an interview count, a competitor, a threshold the PRD states. Never invent precision. Use coarse numbers (whole or half points, or a single tenth for a lift under half a point), keep the range wide where the evidence is thin, write 0 for a low end that may be no lift, and when the PRD gives no size, say so. If the team has no baseline, leave `metric` out and say why: the tab needs a real rate.
11. **Write the tracking plan.** Two or three `events` per switch, in snake_case, each with when it fires and its properties. Put `data-event` on the controls a switch adds, only while it is on.
12. **Write the test tasks.** Three to five `tasks`, each in the words you would read to a person ("Find what you bought on Sunday 8 November"), never using the words on the control that finishes it. Each ends on a screen on the journey, or with a sheet open on one.
13. **Add the edge states.** Three `states`: one empty, one error, one extreme, chosen from what the PRD worries about (a service that fails, a list that is long). Make every screen draw them: say when a list is empty, say what went wrong and what to do next, and make counts read as English.
14. **Label what is made up.** Set `legal` to one or two sentences: it is a concept, and which data is illustrative. Put a short line on the first screen too.
15. **Check.** Run `node scripts/check.mjs spec.js --prd prd.json`, or without `--prd` when the changes did not come from a `prd.json`. Fix every failure. Read the warnings.
16. **Build.** Run `node scripts/build.mjs spec.js prototype.html`. Without Node, copy `assets/template.html`, replace everything between `SPEC START` and `SPEC END` with the spec, and change `export default` to `const spec =`.

Steps 10 to 13 are optional, one by one. Leave a part out when there is nothing true to put in it, and say so when you hand over.

## Rules that keep it honest

- **Off is today.** Never improve the current product in the off state, even where it is embarrassing. The comparison is the deliverable.
- **One change per switch.** If turning a switch on changes two unrelated things, it is two points.
- **Same numbers as the PRD.** Never renumber. If the PRD has a point with no screen, skip it and say so.
- **Deterministic data.** No random values, no dates read from the clock, no network. The same link must show the same thing to everyone. When a change depends on time ("ten minutes before it ends"), freeze the moment in `state()` and say so on the screen: "It is 15:30 in this prototype."
- **Switches that meet on one control.** When two changes touch the same element, each must still do something visible alone. Draw the element for every combination, and say in each switch's note what it adds when the other is already on.
- **A sketch, not a design.** Do not spend effort on pixel polish beyond the kit. Reviewers should argue about scope, not spacing.
- **An estimate is not a result.** Impact ranges are judgements from evidence, and the prototype says so under every list. Never put a measured result from a later test into `impact`, and never round a guess into something that looks measured.

## Handing over

Tell the user:

- the file, the number of screens and switches, and the result of each check;
- any PRD point left out and why;
- every assumption you made about the product today;
- where the metric's baseline came from, and which impact estimates rest on the thinnest evidence;
- two or three links worth sending: the address carries the state, as `prototype.html#basket?on=1.1,2.1&state=five-out`;
- that the first thing to do is compare the Today preset with the live product, then press Tour, then run the test tasks with a few people, one at a time.

Worked examples: [examples/tangelo/](examples/tangelo/), a phone app (five screens, six switches), [examples/larkspur/](examples/larkspur/), a web app in a browser window with two people, and [examples/vireo/](examples/vireo/), an AI feature in a browser window. Each has a metric, impact on every switch, events, three tasks and three edge states.

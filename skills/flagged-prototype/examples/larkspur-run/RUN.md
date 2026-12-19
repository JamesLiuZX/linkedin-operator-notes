# Test run: Larkspur, share by link, 19 December 2026

A check on whether the skill works when it is all an agent has.

## Setup

A fresh agent session was given the skill folder and the PRD in `input/prd.json`. It could read nothing else, and not the other examples. Nobody answered questions. `spec.js` is what it wrote, with only the fixes described below. Everything is fictional.

## Result

```
5 screens, 6 switches
  PASS  Every PRD point has a switch
  PASS  Every switch changes at least one screen
  PASS  Every pin has a switch behind it
  PASS  No dead taps
  PASS  Any preset can finish the journey
  PASS  Made-up data is labelled
  ----  All switches off is the product today (yours to judge)
6 of 6 scripted checks passed
```

The checker ran four times. No run failed a check.

- Run 1 passed 6 of 6 with six warnings: five "also changes a screen it does not list" and one "lists guest but does not change it on its own".
- Run 2 fixed the five screen lists. One warning stayed: 3.1 listed the guest page, which it changes only when 3.2 is also on.
- Run 3 removed the guest page from the 3.1 list. No warnings.
- Run 4 followed a screenshot fix: two pins sat on top of each other on the guest page, so the 3.2 pin moved. Still clean.

The built page opened in a headless browser with no script errors. Four screenshots at 1440 by 900 were looked at.

## What it built

**Frame.** A browser window (`desktop`), because Larkspur is a web app. There are two people: Dana the admin and Kemal the guest.

**Screens.** Home, Project page, Members, Preview as guest, Guest's page. The journey is Home, Project page, Members. The preview and the guest page are reached from the Share dialog and the paths, so every preset can finish the journey.

**Switches.**
- 1.1 Share button and link: a Share button top right on every admin page, and a dialog with a view-only link.
- 1.2 Preview as guest: a button in the top bar, and a step in the Share dialog. With 1.1 on, Copy link waits until the admin has looked.
- 2.1 Share card at three items: a card above the table. It opens the preview if 1.2 is on, the dialog if only 1.1 is on, and says so if neither is on.
- 2.2 Cost in the invite dialog: the dialog says "price a month, from start", with both as gaps.
- 3.1 Ask to edit: a banner on the project page that opens an approval dialog, and an Ask to edit button on the guest page.
- 3.2 Link opens the page: the guest page shows the plan with a "You are viewing as a guest" line. With it off, the guest page is a sign-in wall.

**Presets.** Today, First release (2.2 only, the first rollout row), February experiment (1.1, 1.2, 3.2, the second rollout row) and Everything.

**Tour, ten steps.**
1. Today: the project page, no way to show it except a paid member.
2. 1.1: a Share button appears.
3. The Share dialog, with the link and the open sign-off.
4. 1.2: Preview as guest comes before the link.
5. The preview page, with its banner.
6. 3.2: the link opens onto the page.
7. 3.1: the guest can ask to edit.
8. The admin's approval dialog, with the seat cost as gaps.
9. 2.1: the card on the project page.
10. 2.2: the invite dialog with price and start as gaps.

**Open values.** The PRD leaves the price and the billing start open (2.2 and 3.1). Every place that shows them uses a `d-slot` gap labelled "price" or "start". The only dollar figure is "$12 per month" in today's Add member dialog, which the PRD gives as today's wording. The legal line says so.

## What the run found wrong with the skill

- SKILL.md says "first release (the IDs in the first rollout row)". In this PRD the first row is only 2.2, and the experiment is the second row. I followed the skill and added a fourth preset, February experiment. The skill does not say whether to add presets for later rows.
- SKILL.md never links to `references/quality-bar.md`. It is named only in the `compatibility` line. An agent that reads only the body will not find it.
- The skill does not say what to do when a screen exists only with a switch on (here the guest page and the preview). I guessed: draw a plausible "today" version (a sign-in wall; the project page) and invented that today's guest has to sign in. This is an assumption about the product today that the PRD does not state.
- The journey must work under every preset, so a screen that exists only with a switch on cannot be in it. This is implied by step 7 but not said. I had to work it out.
- The tour `set` field is described as laid over `state()`, but the skill does not say whether `previewed` and similar flags reset when the reviewer jumps back to step 1. I did not test it.
- `{ jump, sheet }` and `{ close, go }` together in one action result are not documented. I used them, and the checker and a quick browser look did not complain, but I did not click through them.
- A hash with `on=all` was not read by the built page (the page opened with every switch off). The format notes show only IDs in the address. The skill should say `all` is not accepted, or accept it.
- The checker warns "lists a screen but does not change it on its own". It does not say whether a switch that needs another one to show its effect should list the screen. I removed the screen from the list.
- The Today screens came from the PRD's evidence blocks, which are schematic. Home shows "Nothing here yet" while a project exists on the next page. The skill gives no rule for contradictions like this. I kept the PRD's screens and left it.
- The pin sits on the top-left or top-right corner of the element, and two pins on near neighbours overlap. The skill says nothing about this. I fixed one case by hand after a screenshot.
- Nothing pointed me to `scripts/check.mjs` source, and I did not read it. The warning text was enough.

## What this does not show

- It is one run by one agent on one PRD. A different agent might choose differently.
- I did not click through every dialog, every preset or the tour in the browser. The checker reads HTML strings, and I looked at four screenshots.
- I did not compare Today with a live product, because there is none. Check 7 is judged against the PRD's own sketches only.
- It does not show that a reviewer finds the prototype clear.

## What was changed after this run

Written by the person who maintains the skill, not by the run.

- The address now reads `on=all` as every switch.
- An action can move to a screen and open a dialog in one result. Before, the dialog was dropped.
- `SKILL.md` now links to the quality bar, says to add a preset for each rollout stage, says what the off version of a switch-only screen should show, says to list only the screens a switch changes by itself, and says what to do when two pins touch.
- The format notes now say that tour steps are rebuilt from the starting state, so stepping back undoes a `set`.
- Not changed: a PRD whose own sketches of today disagree. The skill still gives no rule for that beyond following the PRD's words.

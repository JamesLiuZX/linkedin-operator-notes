# The writer's run

This is what a scheduled Claude session does on Monday, Wednesday and Friday at
05:43 in Singapore. It writes one job. It posts nothing, sends nothing and uses
no connectors. Landing the job starts the press (`.github/workflows/press.yml`),
which checks it again, draws it and puts it on the site. With no new job, the run
opens the sources of one from the shelf again and lands that (step 6), so a day
without news leaves no hole. GitHub's own clock is only a second net: here it
starts hours late.

**James is not here.** Do not ask anything. If something is unclear, choose
the careful option, and write less.

## 1. Look

```bash
git fetch origin master && git merge --no-edit origin/master
npm ci --no-audit --no-fund
node press/status.mjs
```

Do what the first word says.

| Word | Do this |
|---|---|
| `WRITE` | Go on to step 2 |
| `MEND` | Repair first: a job the gate stopped (`press/held.json` says why), or a published number that moved (`desk/leads.json`, `moved`). Then step 2 |
| `REST` | Write nothing. Go to step 6. If the line says to tell James, send one short message and say it was the only one |
| `STOP` | Stop here. Say nothing |

If `desk/leads.json` is not from today, run `node desk/read.mjs`. It takes a few seconds.

## 2. Choose

Read the leads. Pick the one that passes all of these. If none does, write a
shelf job from an older strong source, or write nothing. **Nothing is better than weak.**

1. **A stranger can picture the job.** It finishes "Would you let AI ...?" in
   plain words: run your errands, answer the phone, sign off its own work.
2. **Somebody counted.** So many of so many things, done by the people whose
   page you link. A news article about a count is not the count. Go to the page behind it.
3. **It is not about** share prices, banks, brokers, tokens, betting, health,
   elections, crimes by named people, or any company James has worked for. The
   gate has a list, but it cannot catch everything. When in doubt, leave it.
4. **We have not told it.** Same job, new count: update that page instead. Add
   the old count to `history`, and the count moves on the same address.
5. **It would change what a reader does this week.**

Fresh beats clever. A count from this week beats a better one from last month.
The count has to be new, not the page: a paper updated on 22 December had shown
the same count since August. For a paper, open its older versions and look.

## 3. Write

One file, `jobs/<slug>.json`. Copy the shape of `jobs/sign-off-its-own-work.json`.

| Field | What goes in | Most |
|---|---|---|
| `job` | finishes the question, small first letter, no full stop | 40 letters |
| `look` | what is on the table, before the answer. No numbers from the answer | 170 |
| `short` | the answer in one breath, with its number | 64 |
| `finding` | the answer in one full sentence | 165 |
| `do` | one thing to do on Monday, for someone who builds products | 150 |
| `story` | what happened, in four or five short sentences | 470 |
| `catch` | the two best reasons to doubt it | 260 |
| `size` | how many were counted, and how | 330 |
| `key` | what good, mixed and bad mean, in words | |
| `counts` | what lies on the table. 100 things, or the true number when that fits | |
| `tally` | the sum behind the picture. Every number in it is in a source line | |
| `counted` | who counted, what they sell, on which models. `on` is the day this count first came out | |
| `facts` | exact lines from the page, one marked `main`. Two to four with `show`, 25 words at most each | |
| `release` | `fresh` if the count came out in the last two weeks, `shelf` for any other | |

**How it sounds.** Like a person telling a friend. Short sentences. Everyday
words. Never "I", "me" or "my": only James speaks as James. No long dashes, no
exclamation marks, no words that sound like an advert. Say "in every 100" unless
exactly 100 were counted. Keep "about" and "nearly" if the source has them. Be
fair: say what the test did not show, and what the people who ran it sell.
Name Claude like any other AI, and set `"claude": true`, so the page says who made it.

**The prop.** Look at `props/`. Pick something that fits the job and was not on
the last two tables. It must have a state for each count. If nothing fits, use
the nearest one. Baking a new one is `studio/README.md`, and is never needed in a hurry.

**The posts** (`post.linkedin`, `post.x`). First line: the number, in under 140
letters. Then what happened, the part worth stealing, and the catch. No link, no
hashtags, no question at the end. No "this week" or "today": a post can wait for
weeks, so give the date. LinkedIn 250 to 1,300 letters, X at most 270.
The last line, that it was drawn with AI and approved by James, is added at the moment of approval.

## 4. Prove

```bash
node press/gate.mjs --live <slug>
```

It opens every page, looks for every line word for word, and checks every
number in every sentence. **Fix the job, never the gate.** If the count cannot
be read from the page, use `recounts` (see `check-the-whole-thing`) or drop the story.

Then ask a **second reader**: one subagent that sees only the job file and the
pages. Its job is to prove a sentence wrong, not to praise. This step is not
optional: when four readers checked the first 21 jobs, all of which had passed
the gate, 20 needed a change. On 26 December seven more readers checked 21 jobs,
and 17 needed one again. Seven of those were already live. Give it this list.
Each line is a mistake that was really made.

- **The wrong unit.** 45 tries were called 45 days. 480 tries were called 480
  emails. Ask of every number: how many of *what*?
- **A failed check told as harm done.** "Waved a wrong bill through" was said of
  tries that had handed in nothing, in a test where no money moved. Use the
  count without the empty ones, and say "would have".
- **A sentence that stops too early.** "Has shipped fixes for many" was true.
  The next line on the page said none was fully fixed. Read on for a paragraph.
- **One kind told as the whole.** "Repair jobs" were 7 of 45 tasks.
- **Partly counted as fully.** If the page keeps "in part" apart, so do we.
- **Good that is not so good.** 18 in 100 of the passes had done something unsafe on the way.
- **An interest left out.** Who pays them, who made the judge, who is on the list and helped to count?
- **The mild doubt told, the big one left out.** What would the people who counted warn about first? What would a rival?
- **An older page.** Is there a later version, a follow-up or a correction?
- **An old count called new.** Does an earlier version already have the number? Then that day goes in `counted.on`.
- **People told as an AI.** "An AI tried to slip past the guards." Testers had written every attempt and fed them in as if an AI had. Who really did it?
- **The thing was never made.** "Folders with something private left in them." The AI had written a list and a note, and no folder. Open the task itself, not only the paper.
- **"The top ones."** Which ones, by name? Two did, both from the company whose AI also did the grading.
- **"The only one."** One puzzle was called the one that beat every AI. Eight had. On a list that is still being added to, "the only one" is wrong within days.
- **Help left out.** The AI had a list of names to choose from, and ten days of answers to learn from. Say what it was given.
- **A line of ours told as theirs.** A comparison or a lesson the page never drew has to read as ours, and it has to hold.

Then ask it to read the job once more as **a stranger**, someone who runs a shop
and has never heard of any of these names. It names each spot where it had to go
back and read again. What a stranger tripped on last time:

- **An answer that does not answer.** "26 in 100 passed every check" hid that 98
  had picked the right restaurant. `short` stands alone on a card and in a list:
  who did what, how many of what.
- **"Failed the check."** What check? Say what it did.
- **A name with no face.** Not "JFrog counted", but "a security company called
  JFrog counted". The same for a test, a tool and a list.
- **Shop words.** Ticket, agent, log, payload, "by its own test", "chained".
- **A label that cannot follow its number.** Every `key` is printed straight
  after one: "94 passed, and nothing else was found".
- **A `scale` that miscounts.** If a good one is a pair of mittens, say "1 pair".
- **One maker picked out.** Show the AI that came first, or all of them
  together. Never one because it looks bad.

Then fix what it finds, check its quotes with `--live`, and run the gate again.
If it says do not publish, do not.

```bash
node press/media.mjs <slug>
```

Look at `media/<slug>/card.jpg` once. Can you tell good from bad at arm's length?

## 5. Land

```bash
git checkout -- desk        # the press writes the leads down itself
node press/sources.mjs && npm run check
git add jobs research && git commit -m "job: <slug>" && git push origin HEAD:master
```

If the gate says that another job's picture is older than the job, it was left on
this machine by an earlier run: use the command in that line and check again. If
the push is refused because `master` moved, merge and push again.

If fewer than five jobs are on the shelf (`node press/status.mjs`), write one
more for it. Never more than two in a run.

## 6. Something goes out

On Monday, Wednesday and Friday, do not stop before something is out. A job you
landed today goes out by itself, new or from the shelf, because its `checked` is
today. If you wrote none, take the one that `status.mjs` names after "Next out",
open its sources again with `node press/gate.mjs --live <slug>`, set its
`checked` to today and land it as in step 5. If its page has changed, mend the
job first, or take another.

Then wait and look. This needs no build and no pictures here:

```bash
node press/run.mjs --live --today
```

It says `LIVE` with the address, or `STOP`. The newest count goes first, and of
two from the same day the one checked last. If an older story went out instead
of yours, yours is next.

## What may reach James's phone

Three kinds of message, nothing else.

1. **Posts are ready.** On Mondays, if fewer than three posts are waiting in
   Buffer or nothing was ever posted: up to three, each with its picture and text, ready to paste.
2. **Something only James can fix**, once, with the one click it takes.
3. **A result worth knowing**, once a month: what people read and what they wrote back.

Never a report that all is well.

---

# With James in the chat

**"Posted."** Write it down, then show the next ones.

```bash
node press/bank.mjs --posted <slug> linkedin <date>
node press/bank.mjs --next 10
```

**"Yes, load them."** Only in the same conversation, and only the posts James
has just been shown. Check each text against the private list of employer words in
the HQ repo. Queue them in Buffer through its connector, to James's own LinkedIn
profile and nothing else, each with its `card.jpg`. Write each one down with
`--posted` and its date. A scheduled run never does this.

**"Stop."** Set `on: false` in `config.mjs` and push. Empty the Buffer queue.
Pause the scheduled task. Say what was still in the queue.

**A verdict**, such as "errands yes, inbox no, not yet": put James's exact
words in that job's `verdict`, with the date. Never write one yourself.

**"I read that page."** Set `read` to the date. The label on the page changes by itself.

**A page is wrong.** Fix the job file, say what changed in `noted`, and push.
Never delete a page to hide a mistake.

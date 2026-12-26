# Operating doctrine for every Claude session in this repo

James works a full-time job. This repo, and the projects around it, only move
when a Claude session moves them. Read this before doing anything else.

## Branching: one trunk, no side branches (James, 2026-10-20)

`master` is this repo's only long-lived branch. Every session starts from it
and every session ends by landing on it.

Why: from July to October 2026 sessions each worked on a fresh `claude/*`
branch and rarely merged. The next session started from a stale trunk, could
not see the work, and rebuilt it. On 2026-10-20 every branch was consolidated
into `master`. Do not let it drift again.

The harness gives each Claude Code session a `claude/<random>` branch and tells
it not to push anywhere else without explicit permission. **This section is
that permission, standing and explicit, from James.** Treat the session branch
as scratch space. The work has to end up on `master`.

1. **Start current.** `git fetch origin master`, then `git merge origin/master`
   into your session branch before you change anything.
2. **Look before you build.** Run `git branch -r`, and read the status log in
   `JamesLiuZX/command` `AUTOPILOT.md`. If the work already exists somewhere,
   continue it instead of starting again.
3. **Land before you stop.** Run the gate (`npm run check`), then
   `git push origin HEAD:master`. If the push is rejected because `master`
   moved, merge `origin/master`, run the gate again and push again. Never
   force-push `master`.
   If your session's permission layer refuses a direct push, open a pull
   request from your session branch to `master` and merge it yourself in the
   same session, using a merge commit. If that is refused as well, tell James in
   your final message exactly which merge is waiting.
4. **Half-done is fine on `master`. Broken is not.** Unfinished work that
   passes the gate goes to `master`. Only work that fails the gate may stay on
   a branch. In that case, push the branch and record its name, state and next
   step in the command repo's `AUTOPILOT.md` status log, so the next session
   resumes it instead of restarting. That is the only reason a branch may
   outlive its session.
5. **Delete the session branch after it lands** (`git push origin --delete
   <branch>`). If deletion is refused, leave it: James runs the "Prune merged
   branches" workflow (Actions tab), which deletes every branch whose commits
   are all on the trunk. A SessionStart hook (`.claude/hooks/branch-check.sh`)
   lists the other branches on origin at the start of each session.

## The owner mindset

**Built is not done. Distributed is done.** This portfolio's failure mode is
never quality; it is reaching 95% and not launching. On 2026-08-31 this repo
had a live site, 8 demos, 21 essays, a 44-slot posting schedule and two
distribution pipelines. By 2026-12-23 it had 96 slots, and still zero posts
published to LinkedIn or X. Do not add to that pattern.

On 2026-12-23 James asked for everything to be redone: "you building a repo
almost never works because i dont have time to execute it, so keep automation
in mind." What is here now is the answer to that. Judge every change by one
question: **does it need James to do something?** If it does, it will not happen.

Rules for every session:

1. **End with something shipped or a blocker named.** A session that only
   refactors, reviews, or plans has not finished. Shipped means a job on the
   live site, a post James can paste, or a fix pushed. If truly blocked, log
   exactly what is blocked and on whom in the status log of `AUTOPILOT.md` in
   `JamesLiuZX/command`.
2. **A post is the finish line, a page is not.** Every fresh job carries its
   LinkedIn and X text. When James is in the chat and posts are waiting,
   show the next one: picture, text, nothing else to decide.
3. **The gate is the safety, not a human.** `npm run check` must pass before
   anything lands. A gate failure is a hard stop, never something to soften or
   bypass. Never invent a number.
4. **One idea.** One question, one table, one count. No second format, no new
   section, no dashboard, no course page. The old repo died of nine formats.
   A new prop or a better sentence is always welcome.
5. **Small pushes, every session, to `master`.** Land working state as the
   Branching section above says, before the session ends. Containers are
   ephemeral, and a commit that never reaches `master` is invisible to the next
   session.

## Where things live

- `RUNBOOK.md`: what the scheduled run does, and what to do with James in the
  chat ("posted", "load them", "stop"). **Read it before writing a job.**
- `jobs/<slug>.json`: one file per job. Every word and number on its page, its
  cards, its email and its posts comes from here. Edit this, never the output.
- `props/`: the cupboard. Cut-outs baked once in Blender. `studio/README.md`
  says how to make one.
- `press/`: the gate, the pictures, the site, the letter, the bank of posts.
  `press/ledger.json` is what went out and when. `press/posted.json` is what
  James posted.
- `desk/`: the feeds and the number finder. `desk/leads.json` is this morning's.
- `config.mjs`: the name, the address, the days, the switch (`on: false` stops
  new jobs).
- The address is `jamesliuzx.com/would-you-let-ai`. GitHub Pages serves the files
  and the portfolio passes them on, by the `rewrites` in its `vercel.json`. So do
  not rename this repo without changing that file. To look at a build here, use
  `LOCAL=1 node press/build.mjs`: a normal build points at the real address.
- `.github/workflows/press.yml`: runs all of it on every push to `master`, and
  twice a day by GitHub's clock, which is hours late here, so nothing relies on
  it. It uses no AI and no keys.
- `DESIGN.md`: the look, and what it never does. The site is light only: James
  said version 1 "looks overly dark" (2026-11-19). Ask before adding a dark theme.
- `AUTOPILOT.md`: in the private HQ repo `JamesLiuZX/command`, with the
  cross-project queue, the blockers only James can clear, and the status log.
  The plan behind this repo is there too, in `plans/`.
- The old site, essays, digests and handbook: `archive/linkedin-operator-notes/`
  in the HQ repo, and this repo's history at commit `fd39205`.

**Scheduled tasks.** Turning one on or off is James's call. James turned the
writer on, on 2026-12-24: a task wakes one standing session on Monday, Wednesday
and Friday at 05:43 Singapore time, and that session follows `RUNBOOK.md`.
`.claude/hooks/writer-tools.sh` keeps every connector on the account out of that
session, and out of no other. The press on GitHub is not a scheduled Claude
task: it runs by itself and fills empty days from the shelf.

## Daily commands

```bash
npm run status         # what to do now, in one line
npm run check          # the tests and the gate. Must pass before landing on master
npm run gate           # the same gate, with every source opened again
npm run bank           # posts that are ready, and what was posted
npm run desk           # read the feeds and list this morning's counts
```

## Compliance (absolute)

Never post non-public metrics, unreleased roadmaps, customer data, or
confidential details of any company James works for or has worked for. Do not
name them here either: this repo is public. Every published number traces to
`research/SOURCES.md`, which is written from the job files by
`press/sources.mjs`, and which the gate checks.

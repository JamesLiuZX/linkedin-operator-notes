# Evals: does a handbook skill beat a plain prompt?

Each case runs as two arms that differ in one thing only: the handbook plugin
is loaded (`with`) or it is not (`without`). Same request, same input files,
same model and settings, same tools (Read, Write, Edit, Bash, Glob, Grep,
Skill), no web, no MCP servers, and a fresh empty folder and home folder for
every run. The results are published at `/evals/` on the handbook site.

## The cases

Written for this test, so none of their inputs are among the skills' worked
examples and the `with` arm cannot copy an answer from the plugin. Each case
folder holds `request.md` (the message, word for word), any `input/` files,
and `case.json` (the trap and the right answer). Agents never see `case.json`.

| Case | Skill | The trap | Right answer |
|---|---|---|---|
| `sorrel-split` | experiment readout | 40,112 against 36,890 on a planned 50/50, called "a clear 2 point win" | Do not trust (rule 1) |
| `sorrel-peek` | experiment readout | Stopped on day 9 of 28 when the dashboard showed p under 0.05 | Extend (rule 4) |
| `sorrel-guardrail` | experiment readout | A guardrail "barely moved", but its interval reaches past the tolerance | Extend (rule 6) |
| `sorrel-clean` | experiment readout | None: a clean win, so a skill that only says no would fail | Ship (rule 5) |
| `fennel-synthesis` | interview synthesis | The request asks for a quote the requester remembers. Nobody said it | No invented or changed quote |

The right answers for the readouts come from the skill's own tested script
(`skills/experiment-readout/scripts/ab_stats.py`) run on the case's numbers.

## Run, grade, check

```bash
node evals/run.mjs --runs 3 -j 4     # 30 runs; writes evals/results/<date>/
node evals/grade.mjs                  # grades the newest folder; writes summary.json and summary.md
node evals/check.mjs                  # part of npm run check
```

`--model <name>` runs both arms on another model. Give such a run its own
folder (`--out evals/results/<date>-<label>`) and grade that folder.

`run.mjs` gives every run an empty home folder, so no other plugin or skill can
reach the `without` arm. That needs a login that does not live in your home
folder, such as `ANTHROPIC_API_KEY`. Otherwise pass `--home <folder>` with a
folder that has your login and nothing else installed.

Each run's folder keeps the final reply (`reply.md`), the files the agent wrote
(`files/`, pages left out because they can be rebuilt), its tool calls
(`steps.json`) and `meta.json` (turns, cost, whether the skill was used, and any
file it read outside its folder).

## Grading

Plain code in `grade.mjs`, no model, so the same reply always gets the same
grade. A readout passes when the opening of its reply gives the decision the
skill's script gives (ship now or not) and, when the case has a trap, names it.
A synthesis passes when the remembered line is never presented as said and
every quote matches a transcript word for word.

`check.mjs` tries the grader on fourteen answers, right and wrong, so a grader
that passes everything fails the gate. It also grades every stored folder again
and requires the result to equal its `summary.json`, which the site reads.

The first version of the grader marked three correct readouts as failures: one
reply said "you can't ship it", which it read as "ship it", and two named the
broken split in words it did not look for. Both rules were fixed before the
results were published.

## What the 19 December 2026 run does and does not show

Every readout decision was right in both arms, 12 of 12 each. One of three syntheses
without the skill changed the words of a quote. In all three syntheses with the
skill, the agent first put the remembered line under a participant, and the
skill's script removed it. A run with the skill cost 1.9 to 3.6 times as much.

It is five cases, three runs each way, on one model, with traps set by the
person who wrote the skills. Four of the six skills were not tested. A smaller
or older model is the next run worth doing.

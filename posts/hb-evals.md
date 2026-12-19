---
title: "I tested my AI skills against a plain prompt. The prompt tied"
slug: hb-evals
pillar: growth
section: growth
status: ready
derivedFrom: evals/README.md
publishAt: 2026-12-21T01:00:00Z
platforms: linkedin
tags: ai, product-management, skills, evals
---

<!-- EVIDENCE
Claim: Before claiming an AI skill helps, run it against the same model with no skill, on cases built to trip it, and publish the result even when the skill does not win.
Moment: On 19 Dec 2026, 30 runs of two handbook skills against the same model with no skill came back with every A/B readout decision right in both arms, 12 of 12 each.
Numbers: 5 cases; 3 runs per arm; 30 runs costing $4.71 in all; 12 of 12 readout decisions right with and without the skill; 1 of 3 syntheses without the skill changed a quote's words, 0 of 3 with it; in 3 of 3 runs with the skill the script removed an invented quote; a run with the skill cost 1.9 to 3.6 times as much; a planned 50/50 split that came out 40,112 to 36,890; a test stopped on day 9 of 28.
Names: AI Workflow Handbook, Claude Code, experiment readout, interview synthesis, Sorrel and Fennel (invented companies), Ingrid (an invented participant).
Cost: The skills did not make the model's decisions better on these cases, which undercuts part of the launch pitch.
Counterexample: A smaller or older model may miss the traps a current model catches, and then the skill's script decides more than its formatting. That run has not been done.
Reader action: Before adopting a skill or prompt pack, run it against no skill on three cases from your own work and compare what comes back.
-->

## Draft

I ran my AI skills against a plain prompt. The prompt tied.

5 test cases, built to trip a model up. Each ran 3 times with my handbook skill loaded and 3 times without it. Same model, same files, same tools. 30 runs, $4.71 in all.

The traps:
· A test "won" by 2 points on a 50/50 split that came out 40,112 to 36,890
· A test stopped on day 9 of 28 because the dashboard said significant
· A guardrail that "barely moved", whose interval ran past its tolerance
· A quote the requester remembered and nobody said

Without the skill, the model got every readout right. 12 of 12. Same as with it.

The skill's edge was smaller than I expected:
· 1 of 3 syntheses without it changed the words of a quote. Ingrid said "the only thing it did was make December worse". The synthesis had her say "it only made December worse". With the skill, 0 of 3.
· In all 3 runs with the skill, the agent first filed the invented quote under a participant. The checking script took it out before I saw it.
· It cost 1.9 to 3.6 times as much per run.

So the skill did not make the model smarter. It caught the mistakes the model still makes, before anyone else read them.

What this does not show: 5 cases, 1 model, traps I set myself. 2 of 6 skills tested. A smaller model is the next run.

Takeaway: test the skill against no skill before you claim it helps.

#AI #ProductManagement #ClaudeCode

## First comment

Every case, the grader, all 30 replies and how to run it yourself: /evals/

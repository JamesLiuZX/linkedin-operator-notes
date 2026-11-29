// Pins the question checker: which rule each kind of bad question trips, the
// exact rewrite each template gives (reusing the question's own words where it
// can), the score, the switch set and the grammar the rewrites depend on.
import { readFileSync } from "node:fs";
import { parse, compute, check, rewrite, splitAsks, forces, past, gerund, baseOf, run, render, summary, RULES, TEMPLATE } from "./interview-questions.js";

const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};
const ok = (cond, what) => {
  if (!cond) throw new Error(what);
};
const throwsWith = (fn, re, what) => {
  try {
    fn();
  } catch (e) {
    if (re.test(e.message)) return;
    throw new Error(`${what}: wrong error "${e.message}"`);
  }
  throw new Error(`${what}: did not throw`);
};
const data = (f) => readFileSync(new URL(`../../../content/plays/interview-questions/data/${f}`, import.meta.url), "utf8").trim();

export default [
  {
    name: "a future hypothetical about a feature becomes the last time the job was done",
    run: () => {
      eq(check("Would you use a reorder button?"), ["future", "closed"], "rules");
      eq(rewrite("Would you use a reorder button?"), "Tell me about the last time you repeated a shop. What did you do?", "rewrite");
    },
  },
  {
    name: "a future hypothetical about behaviour keeps its own verb phrase, in the past tense",
    run: () => {
      eq(rewrite("Would you plan your meals ahead?"), "Tell me about the last time you planned your meals ahead. What did you do?", "plan");
      eq(rewrite("If we added a reminder on Sunday, would you order more often?"), "Tell me about the last time you ordered. What did you do?", "condition and frequency dropped");
      eq(rewrite("Could you see yourself planning meals on Sunday?"), "Tell me about the last time you planned meals on Sunday. What did you do?", "gerund");
    },
  },
  {
    name: "compliment fishing, leading and pitching are caught, and rewritten from the job behind them",
    run: () => {
      eq(check("Do you like the Tangelo app?"), ["compliment", "closed"], "compliment");
      eq(rewrite("Do you like the Tangelo app?"), "When did you last use the Tangelo app? What were you trying to get done?", "compliment rewrite");
      eq(check("Don't you think rebuilding the basket every week is a waste of time?"), ["leading", "closed"], "leading");
      eq(rewrite("Don't you think rebuilding the basket every week is a waste of time?"), "Walk me through the last time you built your basket. What happened?", "leading rewrite");
      eq(check("What do you think of our new substitution settings?"), ["compliment", "pitching"], "pitching");
      eq(rewrite("What do you think of our new substitution settings?"), "Tell me about the last time you had an item swapped or missing. What did you do?", "pitching rewrite");
    },
  },
  {
    name: "a yes or no question is opened up, and a joining when does not count as open",
    run: () => {
      eq(check("Do you check your order when it arrives?"), ["closed"], "closed despite when");
      eq(rewrite("Do you check your order when it arrives?"), "Tell me about the last time you checked your order. What happened?", "closed rewrite");
      eq(rewrite("Did you cancel your last order?"), "Tell me about the last time you cancelled an order. What happened?", "no double last");
      eq(rewrite("Do you trust the action items?"), "Tell me about the last time you relied on the action items. What did you check first?", "trust");
      eq(check("Would you walk me through your last shop?"), [], "a polite request is not a hypothetical");
    },
  },
  {
    name: "two questions in one are split, and each half is checked on its own",
    run: () => {
      eq(splitAsks("Who else read your last recap, and what did they do with it?"), ["Who else read your last recap?", "What did they do with it?"], "split");
      eq(rewrite("How do you plan the shop and what do you do when something is missing?"), "How do you plan the shop?\nWhat do you do when something is missing?", "rewrite as two");
      eq(check("What did you try first? What did it cost?"), ["double"], "two question marks");
    },
  },
  {
    name: "price hypotheticals ask what the problem costs now",
    run: () => {
      eq(check("How much would you pay for one-tap reorder?"), ["future", "price"], "rules");
      eq(rewrite("How much would you pay for one-tap reorder?"), "What does repeating a shop cost you today, in time or money? What have you already paid to make it easier?", "from the job");
      eq(rewrite("Would you pay more for faster delivery?"), "What do you pay today for faster delivery, if anything? When did you last pay for it?", "from the object");
      ok(check("Would it be worth $5 a month?").includes("price"), "worth a price");
    },
  },
  {
    name: "why openers become what led you to, and generalities become the last time",
    run: () => {
      eq(rewrite("Why did you cancel your order?"), "What led you to cancel your order?", "why did");
      eq(rewrite("Why don't you invite your team?"), "What has stopped you from inviting your team so far?", "why don't");
      eq(rewrite("Why didn't you add anyone in the first week?"), "What stopped you from adding anyone in the first week?", "why didn't");
      eq(rewrite("What do you usually buy each week?"), "What did you buy last week?", "usually");
      eq(rewrite("How often do you re-watch a recording?"), "When did you last re-watch a recording? And the time before that?", "how often");
      eq(rewrite("Have you ever taken a call about a missing item?"), "Tell me about the last time you took a call about a missing item. What happened?", "ever, with an irregular participle");
    },
  },
  {
    name: "clean questions stay as written, and the score is the share of clean questions: 1 of 4 is 25%",
    run: () => {
      eq(check("Tell me about the last time you did your weekly shop."), [], "clean");
      const r = compute(parse(["Tell me about the last time you did your weekly shop.", "Would you use a reorder button?", "Do you like the app?", "Why do you shop on Sunday?"].join("\n")));
      eq([r.total, r.clean, r.flagged, r.score], [4, 1, 3, 0.25], "counts");
      eq(r.items[0].rewrite, "Tell me about the last time you did your weekly shop.", "kept");
    },
  },
  {
    name: "comments, blank lines and headings are skipped; bullets and numbers are stripped; empty throws",
    run: () => {
      const m = parse("# notes\n\nWarm-up:\n1. Who do you shop for?\n- Q2: What did you buy last week?\n");
      eq(m.questions.map((q) => [q.n, q.text]), [[4, "Who do you shop for?"], [5, "What did you buy last week?"]], "questions");
      throwsWith(() => parse("# only a comment\n"), /^Paste your interview guide first/, "empty");
    },
  },
  {
    name: "the switch set has two questions for each of the four forces, filled in from and to",
    run: () => {
      const f = forces("planning in spreadsheets", "Larkspur");
      eq(f.map((x) => [x.id, x.qs.length]), [["push", 2], ["pull", 2], ["anxiety", 2], ["habit", 2]], "shape");
      eq(f[1].qs[1], "What did Larkspur promise that planning in spreadsheets could not?", "pull");
      eq(forces("", " ")[2].qs[0], "What nearly stopped you from trying your product?", "defaults");
    },
  },
  {
    name: "the grammar behind the rewrites: past tense, -ing forms and their bases",
    run: () => {
      eq(["shop", "plan", "buy", "cancel", "try", "use", "check", "open", "travel", "prefer"].map(past), ["shopped", "planned", "bought", "cancelled", "tried", "used", "checked", "opened", "travelled", "preferred"], "past");
      eq(["invite", "shop", "add", "see", "lie", "cancel"].map(gerund), ["inviting", "shopping", "adding", "seeing", "lying", "cancelling"], "gerund");
      eq(["using", "shopping", "planning", "adding", "opening", "writing", "prioritising"].map(baseOf), ["use", "shop", "plan", "add", "open", "write", "prioritise"], "base");
    },
  },
  {
    name: "the worked cases read as intended",
    run: () => {
      const t = run({ text: data("tangelo.txt"), controls: { from: "the weekly supermarket trip", to: "Tangelo" } });
      eq([t.clean, t.total], [2, 12], "tangelo clean");
      for (const rule of RULES) ok(t.counts[rule.id] > 0, `tangelo trips ${rule.id}`);
      const v = run({ text: data("vireo.txt") });
      eq([v.clean, v.total], [4, 9], "vireo clean");
      const l = run({ text: data("larkspur.txt"), controls: { from: "planning in spreadsheets", to: "Larkspur" } });
      eq([l.clean, l.total], [7, 9], "larkspur clean");
      eq(l.items.filter((x) => x.ids.length).map((x) => [x.i, x.ids[0]]), [[8, "future"], [9, "why"]], "larkspur's two problems");
      eq(l.forces[0].qs[0], "Take me back to the day you first thought planning in spreadsheets had stopped working. What had just happened?", "larkspur push");
    },
  },
  {
    name: "render and summary work on every case, and the summary ends with the credit line",
    run: () => {
      for (const c of ["tangelo.txt", "larkspur.txt", "vireo.txt"]) {
        const r = run({ text: data(c) });
        const html = render(r);
        ok(/class="pstats"/.test(html) && /class="plint"/.test(html) && /class="iq-forces"/.test(html), `${c}: render`);
        ok(summary(r).endsWith("Made with the question checker play, AI Workflow Handbook."), `${c}: credit line`);
      }
    },
  },
  {
    name: "the template file matches the tool's template",
    run: () => eq(data("interview-guide-template.txt"), TEMPLATE.text, "template"),
  },
  {
    name: "every rule is data: an id, a label, a severity, a test and a message",
    run: () => {
      eq(new Set(RULES.map((r) => r.id)).size, RULES.length, "unique ids");
      for (const r of RULES) ok(r.label && ["bad", "warn"].includes(r.severity) && typeof r.test === "function" && r.message, `${r.id}: shape`);
    },
  },
];

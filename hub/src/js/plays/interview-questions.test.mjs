// Pins the question checker: which rule each kind of bad question trips, the
// exact rewrite each template gives (reusing the question's own words where it
// can), that every rewrite and switch question passes the checker itself, the
// score and verdict, the switch set and the grammar the rewrites depend on.
// The precision and recall tables were written before the rules were changed;
// every pattern in every rule is exercised by at least one line of them.
import { readFileSync } from "node:fs";
import { parse, compute, check, rewrite, splitAsks, forces, past, gerund, baseOf, gerundOfPast, pastClause, run, render, summary, RULES, TEMPLATE, SWITCH_DEFAULTS } from "./interview-questions.js";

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
const CASES = {
  tangelo: { from: "the weekly supermarket trip", to: "Tangelo" },
  larkspur: { from: "planning in spreadsheets", to: "Larkspur" },
  vireo: { from: "writing up meeting notes by hand", to: "Vireo's recaps" },
};

// Past behaviour, open and specific: none of these may be flagged.
const GOOD = [
  "Tell me about the last time you booked a delivery slot.",
  "Walk me through the last meeting where you took the notes.",
  "What happened the last time a recap went to the wrong person?",
  "How did you choose the tool you use now?",
  "What did you do right after your trial ended?",
  "Who did you talk to before you signed the contract?",
  "What did you try before you started using a shared spreadsheet?",
  "When was the last time you ran out of something mid-week?",
  "Where did you look first when the numbers did not add up?",
  "What did that cost you, in hours or in money?",
  "How did your manager react when you showed her the plan?",
  "Talk me through what you did the morning after the outage.",
  "What were you doing just before you opened the app?",
  "Take me back to the day you cancelled your old subscription.",
  "Which part of last Sunday's shop took the longest?",
  "What did you send to the customer after your last call?",
  "How much did you spend on takeaways last month?",
  "What happened next?",
  "Who else was in the room when you decided?",
  "What made that week different from the others?",
  "What were you hoping would happen when you invited your colleague?",
  "Tell me about the most recent time a delivery arrived with something missing.",
  "What had you already tried by the time you found us?",
  "What did you do with the action items from Monday's stand-up?",
  "How did you find out the recap had a mistake in it?",
  // Questions The Mom Test recommends, and the false positives the review found.
  "Is there anything else I should have asked?",
  "Is there anyone else on your team I should talk to?",
  "Why do you bother?",
  "What price did you pay for your current plan?",
  "Tell me about the last time you chose to pay more for faster delivery.",
  "Tell me about the worst week you've ever had with the old system.",
  "Tell me about the first time you ever used a planning tool.",
  "Tell me about a week when you always seemed to run out of time.",
  "What did you like least about your old planning tool?",
  "What did you use before this app?",
  "How did you hear about this tool?",
  "Take me back to the moment you'd had enough of the spreadsheet.",
  "What had you tried before you'd decided to switch?",
  "What do you think about when you plan the week?",
  "Would you walk me through your last shop?",
  "Would you mind telling me how you plan the week?",
  "Could you describe where you keep the list?",
  "Do you remember when you first heard about Larkspur?",
  "Can you remember the last time you reordered?",
  "Did you notice when the price changed?",
  "Tell me about the last time you shopped and what you bought.",
  "Who do you shop for?",
];

// [question, the rule it must trip]: every rule, in the forms people write.
const BAD = [
  ["Would you switch to us if we offered a free month?", "future"],
  ["How likely is it that you'd try a meal kit next month?", "future"],
  ["Will your team keep using the tool after the pilot?", "future"],
  ["Could you see yourself planning meals on Sunday?", "future"],
  ["How likely are you to recommend us?", "future"],
  ["Are you planning to change supplier next year?", "future"],
  ["Do you plan to hire this year?", "future"],
  ["Do you think a reminder would help you order on time?", "future"],
  ["Could you tell me whether you would use a reorder button?", "future"],
  ["Would it help if the app reminded you?", "future"],
  ["What would make you switch to a new bank?", "future"],
  ["What would your dream grocery app do?", "future"],
  ["What features should we build next?", "future"],
  ["Imagine you had a button that rebuilt your basket. What then?", "future"],
  ["If we added a reminder on Sunday, would you order more often?", "future"],
  ["Do you love the new recap layout?", "compliment"],
  ["What do you think of our new substitution settings?", "compliment"],
  ["What's your honest opinion of the dashboard?", "compliment"],
  ["How happy are you with the reorder screen?", "compliment"],
  ["What do you like most about our app?", "compliment"],
  ["What did you think of the demo?", "compliment"],
  ["We're building a tool that writes recaps for you. What do you think?", "compliment"],
  ["How much do you like the planner?", "compliment"],
  ["How do you feel about our new checkout?", "compliment"],
  ["Do you find the dashboard useful?", "compliment"],
  ["Is our app easy to use?", "compliment"],
  ["On a scale of 1 to 10, how useful is the recap?", "compliment"],
  ["What's your favourite feature?", "compliment"],
  ["Do you think it's a good idea?", "compliment"],
  ["Wouldn't it be easier if the basket filled itself?", "leading"],
  ["Isn't the checkout a bit slow?", "leading"],
  ["You must find the invite flow confusing?", "leading"],
  ["Don't you think rebuilding the basket every week is a waste of time?", "leading"],
  ["How much easier would it be with one tap?", "leading"],
  ["How frustrating is it when your slot disappears?", "leading"],
  ["Do you find rebuilding the basket frustrating?", "leading"],
  ["Was it confusing to set up?", "leading"],
  ["Surely the weekly shop takes too long?", "leading"],
  ["Do you agree that onboarding is too long?", "leading"],
  ["You plan the shop on Sundays, right?", "leading"],
  ["What do you hate about the current process?", "leading"],
  ["Did the recap help?", "closed"],
  ["Was the setup easy?", "closed"],
  ["Do you use a shopping list?", "closed"],
  ["Is that what you expected?", "closed"],
  ["What did you buy and how did you pay?", "double"],
  ["Who approved the tool and when did they sign off?", "double"],
  ["How did you find us? What made you sign up?", "double"],
  ["Tell me about your last order and whether anything was missing.", "double"],
  ["We just launched smart baskets, have you tried them?", "pitching"],
  ["Our upcoming planner lets you drag tasks into a sprint. Thoughts?", "pitching"],
  ["We're working on an AI that writes your minutes; how would that fit your week?", "pitching"],
  ["How would you use our app at work?", "pitching"],
  ["What would you change about this prototype?", "pitching"],
  ["Our team built a smarter recap; how does it compare with your notes?", "pitching"],
  ["We want to launch a family plan. Would you share it?", "pitching"],
  ["Would you move your notes into our new workspace?", "pitching"],
  ["Would $8 a month be reasonable for this?", "price"],
  ["How much would your company pay per seat?", "price"],
  ["What would you expect to pay for a tool like this?", "price"],
  ["Would you pay more for faster delivery?", "price"],
  ["What price would you put on it?", "price"],
  ["Is it worth paying for?", "price"],
  ["Would you add a seat if it cost less?", "price"],
  ["Is $10 a month too much for this?", "price"],
  ["Would a fiver a week be too much?", "price"],
  ["What's a fair price for a reorder button?", "price"],
  ["Would your team pay for this?", "price"],
  ["Why do you still use spreadsheets?", "why"],
  ["And why did you pick Friday for the shop?", "why"],
  ["What do you normally cook on a weeknight?", "general"],
  ["Do you ever forget to add items?", "general"],
  ["How often does a recap get something wrong?", "general"],
  ["How do you plan the shop?", "general"],
  ["What do you do when something is missing?", "general"],
  ["What do you buy each week?", "general"],
  ["What's a normal week like for you?", "general"],
];

// [question, its rewrite]: grammatical, past or present as the question was, and never asking about
// something the person may not have done as if they had.
const REWRITES = [
  ["Would you invite your whole team if seats were free?", "Think of the last time you brought a colleague into a tool. What did it cost you, in time or money?"],
  ["Would you send the recap to a customer?", "Tell me about the last time you followed up after a meeting. What did you do?"],
  ["Would you go back to the supermarket?", "Tell me about the last time you thought about going back to the supermarket. What happened?"],
  ["Would you ever consider switching?", "Tell me about the last time you thought about switching. What happened?"],
  ["Would you be interested in a free trial?", "Tell me about the last time you tried to get this done. What did you use?"],
  ["What would you do if the app went down?", "What did you do the last time the app went down?"],
  ["What would you have done if the tool had not existed?", "What did you use before the tool?"],
  ["What would you do with an extra hour each week?", "Tell me about the last time you had an extra hour. What did you do with it?"],
  ["What would make you switch to a new bank?", "Tell me about the last time you thought about switching to a new bank. What happened?"],
  ["What would your dream grocery app do?", "Talk me through the last time you used a grocery app. What happened?"],
  ["Will you keep using Larkspur after the trial?", "Tell me about the last time you decided whether to keep paying for a tool. What did you do?"],
  ["How likely are you to recommend us?", "Tell me about the last time you recommended a product to someone. What did you say?"],
  ["Would you prefer a weekly or a monthly plan?", "Tell me about the last time you chose between a weekly and a monthly plan. What did you pick?"],
  ["Would you plan your meals more often?", "Tell me about the last time you planned your meals. What did you do?"],
  ["Would you move your notes into our new workspace?", "Tell me about the last time you had this problem. What did you do about it?"],
  ["Do you like the weekly summary email?", "Tell me about the last time you read the weekly summary email. What did you do next?"],
  ["Is our app easy to use?", "Tell me about the last time you used the app. What were you trying to get done?"],
  ["Isn't it hard to make decisions about pricing?", "Walk me through the last time you made decisions about pricing. What happened?"],
  ["Don't you hate it when the delivery is late?", "What happened the last time the delivery was late?"],
  ["You plan the shop on Sundays, right?", "Walk me through the last time you planned the shop. What happened?"],
  ["Do you check the recap before you send it?", "Tell me about the last time you sent the recap. What did you do just before?"],
  ["Do you enjoy cooking?", "Tell me about the last time you cooked. What happened?"],
  ["Have you ever been charged for a seat you did not expect?", "Tell me about the last time you were charged for a seat you did not expect. What happened?"],
  ["Have you ever been to a farmers market?", "Tell me about the last time you went to a farmers market. What happened?"],
  ["Have you invited anyone yet?", "Tell me about the last time you invited someone. What happened?"],
  ["Have you been using it long?", "Tell me about when you started using it. What was going on at the time?"],
  ["Have you always used spreadsheets?", "Tell me about when you started using spreadsheets. What was going on at the time?"],
  ["Is that what you expected?", "What did you expect?"],
  ["Is that where you keep the list?", "Where do you keep the list?"],
  ["Are you the person who approves new tools?", "Who approves new tools?"],
  ["Did you pay for it yourself?", "Who paid for it?"],
  ["Did you find what you were looking for?", "Walk me through what you looked for last time, and what you found."],
  ["Do you have to approve every order?", "Tell me about the last time you had to approve an order. What happened?"],
  ["Was the meeting useful?", "Walk me through your last meeting. What happened?"],
  ["Is the price fair?", "What did you last pay for something like this?"],
  ["Why haven't you upgraded?", "What has stopped you from upgrading so far?"],
  ["Why haven't you invited anyone yet?", "What has stopped you from inviting anyone so far?"],
  ["Why do you still use spreadsheets?", "What has kept you using spreadsheets so far?"],
  ["And why did you pick Friday for the shop?", "Tell me about the day you chose Friday for the shop. What happened?"],
  ["Why do you think that is?", "What happened just before that?"],
  ["What do you usually do when an item is missing?", "What did you do the last time an item was missing?"],
  ["How often does a recap get something wrong?", "Tell me about the last time a recap got something wrong. What happened?"],
  ["Walk me through a typical week.", "Walk me through last week."],
  ["What's a normal week like for you?", "What was last week like for you?"],
  ["What do you typically buy on a Sunday?", "What did you buy last Sunday?"],
  ["Was that typical?", "How did that compare with the time before?"],
];

export default [
  {
    name: "a future hypothetical about a feature becomes the last time the job was done",
    run: () => {
      eq(check("Would you use a reorder button?"), ["future", "closed"], "rules");
      eq(rewrite("Would you use a reorder button?"), "Tell me about the last time you did the same shop as the week before. What did you do?", "rewrite");
      eq(rewrite("Would you use one-tap login?"), "Tell me about the last time you tried to get this done. What did you use?", "a generic word does not pick a grocery job");
    },
  },
  {
    name: "a future hypothetical never asks about something as if it had happened",
    run: () => {
      // Only the frequency changes, so the behaviour already happens.
      eq(rewrite("If we added a reminder on Sunday, would you order more often?"), "Tell me about the last time you ordered. What did you do?", "order more often");
      // The behaviour may never have happened: the job behind it, or the last time they thought about it.
      eq(rewrite("Would you invite your whole team if seats were free?"), "Think of the last time you brought a colleague into a tool. What did it cost you, in time or money?", "a condition about price");
      eq(rewrite("Could you see yourself planning meals on Sunday?"), "Tell me about the last time you planned the week's meals. What did you do?", "gerund, with a job");
      eq(rewrite("Would you plan your trips further ahead?"), "Tell me about the last time you thought about planning your trips further ahead. What happened?", "no job");
      eq(rewrite("Would you be interested in a reorder button?"), "Tell me about the last time you did the same shop as the week before. What did you do?", "a thing, not an action");
    },
  },
  {
    name: "compliment fishing, leading and pitching are caught, and rewritten from the job behind them",
    run: () => {
      eq(check("Do you like the Tangelo app?"), ["compliment", "closed"], "compliment");
      eq(rewrite("Do you like the Tangelo app?"), "Tell me about the last time you used the Tangelo app. What were you trying to get done?", "compliment rewrite");
      eq(check("Don't you think rebuilding the basket every week is a waste of time?"), ["leading", "closed"], "leading");
      eq(rewrite("Don't you think rebuilding the basket every week is a waste of time?"), "Walk me through the last time you built your basket. What happened?", "leading rewrite");
      eq(check("What do you think of our new substitution settings?"), ["compliment", "pitching"], "pitching");
      eq(rewrite("What do you think of our new substitution settings?"), "Tell me about the last time you had an item swapped or missing. What did you do?", "pitching rewrite");
      // An opinion about their own life is not a compliment to you.
      eq(check("What did you like about the weekly supermarket trip that you did not want to give up?"), [], "the old way");
      eq(check("Do you enjoy cooking?"), ["closed"], "their own life");
    },
  },
  {
    name: "a yes or no question is opened up, and a joining when does not count as open",
    run: () => {
      eq(check("Do you check your order when it arrives?"), ["closed"], "closed despite when");
      eq(rewrite("Do you check your order when it arrives?"), "Tell me about the last time your order arrived. What did you do?", "ask about the moment, not whether they check");
      eq(rewrite("Did you cancel your last order?"), "Tell me about the last time you cancelled an order. What happened?", "no double last");
      eq(rewrite("Do you trust the action items?"), "Tell me about the last time you used the action items. What did you do with them?", "trust");
      eq(check("Would you walk me through your last shop?"), [], "a polite request is not a hypothetical");
      eq(check("Could you tell me whether you would use a reorder button?"), ["future"], "a hypothetical inside a polite request still counts");
      eq(check("Did you find what you were looking for?"), ["closed"], "what joins a clause here");
      eq(check("Do you remember when you first heard about Larkspur?"), [], "a question word after remember asks a question");
    },
  },
  {
    name: "two questions in one are split, each half is checked on its own, and a story request is one question",
    run: () => {
      eq(splitAsks("Who else read your last recap, and what did they do with it?"), ["Who else read your last recap?", "What did they do with it?"], "split");
      eq(rewrite("How do you plan the shop and what do you do when something is missing?"), "How did you plan the shop last time?\nWhat did you do the last time something was missing?", "rewrite as two, both about a real time");
      eq(check("What did you try first? What did it cost?"), ["double"], "two question marks");
      eq(check("Tell me about the last time you shopped and what you bought."), [], "a request for one story");
      eq(splitAsks("Tell me about your last order and whether anything was missing."), ["Tell me about your last order.", "What, if anything, was missing?"], "whether");
    },
  },
  {
    name: "price hypotheticals ask what the problem cost the last time, or what they paid",
    run: () => {
      eq(check("How much would you pay for one-tap reorder?"), ["future", "price"], "rules");
      eq(rewrite("How much would you pay for one-tap reorder?"), "Think of the last time you did the same shop as the week before. What did it cost you, in time or money?", "from the job");
      eq(rewrite("Would you pay more for faster delivery?"), "What did you last pay for faster delivery, if anything?", "from the object");
      ok(check("Would it be worth $5 a month?").includes("price"), "worth a price");
      ok(check("What's the most you'd pay for a recap tool?").includes("price"), "you'd pay");
    },
  },
  {
    name: "why openers ask for the story behind it, and generalities become the last time",
    run: () => {
      eq(rewrite("Why did you cancel your order?"), "Tell me about the day you decided to cancel your order. What happened?", "why did");
      eq(rewrite("Why don't you invite your team?"), "What has stopped you from inviting your team so far?", "why don't");
      eq(rewrite("Why didn't you add anyone in the first week?"), "What stopped you from adding anyone in the first week?", "why didn't");
      eq(rewrite("Why do you shop on Sunday nights?"), "Tell me about when you started shopping on Sunday nights. What was going on at the time?", "a habit has a start");
      eq(rewrite("What do you usually buy each week?"), "What did you buy last week?", "usually");
      eq(rewrite("How often do you re-watch a recording?"), "Tell me about the last time you re-watched a recording, and the time before that.", "how often");
      eq(rewrite("Have you ever taken a call about a missing item?"), "Tell me about the last time you took a call about a missing item. What happened?", "ever, with an irregular participle");
    },
  },
  {
    name: "every rewrite here is grammatical and keeps to what the person has done",
    run: () => {
      for (const [q, want] of REWRITES) eq(rewrite(q), want, q);
    },
  },
  {
    name: "precision: 47 good questions are all clean",
    run: () => {
      const flagged = GOOD.filter((q) => check(q).length).map((q) => `${q} [${check(q)}]`);
      eq(flagged, [], "false positives");
    },
  },
  {
    name: "recall: 77 bad questions each trip the rule they break",
    run: () => {
      const missed = BAD.filter(([q, id]) => !check(q).includes(id)).map(([q, id]) => `${q} (wanted ${id}, got [${check(q)}])`);
      eq(missed, [], "misses");
    },
  },
  {
    name: "every pattern in every rule is exercised by a line of the tables, and so is every exception",
    run: () => {
      const all = [...GOOD, ...BAD.map((x) => x[0])];
      for (const r of RULES) {
        const s = (q) => (r.prep ? r.prep(q) : q.trim());
        r.patterns.forEach((re, i) => ok(all.some((q) => re.test(s(q))), `${r.id} pattern ${i} is not exercised: ${re}`));
        (r.unless || []).forEach((re, i) => ok(GOOD.some((q) => re.test(s(q)) && r.patterns.some((p) => p.test(s(q)))), `${r.id} exception ${i} is not exercised: ${re}`));
      }
    },
  },
  {
    name: "the checker passes its own output: every rewrite and switch question in every case is clean",
    run: () => {
      for (const [c, controls] of Object.entries(CASES)) {
        const r = run({ text: data(`${c}.txt`), controls });
        const lines = [...r.items.flatMap((x) => x.rewrite.split("\n")), ...r.forces.flatMap((f) => f.qs)];
        eq(lines.filter((l) => check(l).length), [], `${c}: lines the checker flags in its own output`);
        eq(run({ text: lines.join("\n") }).flagged, 0, `${c}: the rewritten guide, pasted back in`);
      }
      for (const [f, t] of [["", ""], ["Spreadsheets.", "Larkspur."]]) for (const x of forces(f, t)) for (const q of x.qs) eq(check(q), [], q);
      for (const [q] of BAD) for (const l of rewrite(q).split("\n")) eq(RULES.filter((r) => r.severity === "bad" && r.test(l)).map((r) => r.id), [], `the rewrite of "${q}"`);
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
    name: "the verdict and stat row print the computed numbers, and the must-fix rules are the five that matter",
    run: () => {
      const r = run({ text: data("tangelo.txt"), controls: CASES.tangelo });
      eq([r.total, r.clean, r.flagged, r.bad, r.tone], [12, 2, 10, 6, "bad"], "counts");
      eq(RULES.filter((x) => x.severity === "bad").map((x) => x.id), ["future", "compliment", "leading", "pitching", "price"], "must fix");
      const html = render(r);
      ok(html.includes("10 of 12 questions") && html.includes("starting with the 6 marked must fix") && html.includes("6 must fix") && html.includes("<b>17%</b>") && /pverdict t-bad/.test(html), "verdict and stats");
      ok(html.includes("Question 2, must fix") && html.includes("Question 6, worth fixing") && html.includes("Bob Moesta and Chris Spiek"), "row labels and credit");
      ok(html.includes("A switch interview, from the weekly supermarket trip to Tangelo"), "the switch heading");
    },
  },
  {
    name: "a must-fix question keeps a guide off green, and 199 clean of 200 is not shown as 100%",
    run: () => {
      const clean = "Tell me about the last time you did your weekly shop.";
      const r = compute(parse([clean, clean, clean, clean, "Would you use it?"].join("\n")));
      eq([r.score, r.tone], [0.8, "warn"], "80% with one must fix");
      ok(/pverdict t-warn/.test(render(r)), "verdict tone");
      const big = compute(parse([...Array(199).fill(clean), "Would you use it?"].join("\n")));
      ok(render(big).includes("<b>99%</b>") && summary(big).includes("Score 99%"), "99%");
      const one = compute(parse("Would you use it?"));
      ok(render(one).includes("Your one question would get you") && render(one).includes("Swap in the rewrite:"), "one question");
      const all = compute(parse([clean, clean].join("\n")));
      eq(all.tone, "ok", "all clean");
      ok(render(all).includes("No question invites a guess") && render(all).includes("Keep it. Nothing in the wording"), "all clean wording");
    },
  },
  {
    name: "comments, headings and notes are skipped; bullets and numbers are stripped; empty throws",
    run: () => {
      const m = parse("# notes\n\nWarm-up:\n1. Who do you shop for?\n- Q2: What did you buy last week?\nThank them for their time.\n#3 Would you use it?\n(a) Do you like it?\n2.5 hours a week: is that typical?\n");
      eq(
        m.questions.map((q) => [q.n, q.text]),
        [[4, "Who do you shop for?"], [5, "What did you buy last week?"], [7, "Would you use it?"], [8, "Do you like it?"], [9, "2.5 hours a week: is that typical?"]],
        "questions"
      );
      throwsWith(() => parse("# only a comment\n"), /^Paste your interview guide first/, "empty");
      throwsWith(() => parse("Thank them for their time.\nIntro (5 min)"), /^None of these lines reads as a question/, "notes only");
    },
  },
  {
    name: "the switch set has two questions for each of the four forces, filled in from and to",
    run: () => {
      const f = forces("planning in spreadsheets", "Larkspur");
      eq(f.map((x) => [x.id, x.qs.length]), [["push", 2], ["pull", 2], ["anxiety", 2], ["habit", 2]], "shape");
      eq(f[1].qs, ["Tell me about the first time you heard about Larkspur. What did you hope would change?", "What did Larkspur promise that planning in spreadsheets could not?"], "pull");
      eq(f[3].qs[0], "What about planning in spreadsheets did you not want to give up?", "habit");
      eq(SWITCH_DEFAULTS, { from: "the old way", to: "the new way" }, "defaults");
      eq(forces("", " ")[2].qs[0], "What, if anything, nearly stopped you from trying the new way?", "the default names no one's product");
      eq(forces("Spreadsheets.", "Larkspur.")[1].qs[1], "What did Larkspur promise that Spreadsheets could not?", "trailing punctuation goes");
    },
  },
  {
    name: "the grammar behind the rewrites: past tense, -ing forms, their bases and clauses in the past",
    run: () => {
      eq(["shop", "plan", "buy", "cancel", "try", "use", "check", "open", "travel", "prefer"].map(past), ["shopped", "planned", "bought", "cancelled", "tried", "used", "checked", "opened", "travelled", "preferred"], "past");
      eq(["invite", "shop", "add", "see", "lie", "cancel"].map(gerund), ["inviting", "shopping", "adding", "seeing", "lying", "cancelling"], "gerund");
      eq(["using", "shopping", "planning", "adding", "opening", "writing", "prioritising"].map(baseOf), ["use", "shop", "plan", "add", "open", "write", "prioritise"], "base");
      eq(["upgraded", "invited", "shared", "tried", "planned", "cancelled", "taken", "sent"].map(gerundOfPast), ["upgrading", "inviting", "sharing", "trying", "planning", "cancelling", "taking", "sending"], "gerund of a past");
      eq(["the delivery is late", "your order arrives", "it arrives", "something is missing", "a recap get something wrong", "the delivery slot you wanted is gone"].map(pastClause), ["the delivery was late", "your order arrived", "it arrived", "something was missing", "a recap got something wrong", "the delivery slot you wanted was gone"], "clauses");
      eq(pastClause("the weekly shop"), null, "no verb, no guess");
    },
  },
  {
    name: "the worked cases read as intended",
    run: () => {
      const t = run({ text: data("tangelo.txt"), controls: CASES.tangelo });
      eq([t.clean, t.total], [2, 12], "tangelo clean");
      for (const rule of RULES) ok(t.counts[rule.id] > 0, `tangelo trips ${rule.id}`);
      eq(t.items[9].rewrite, "How did you plan the shop last time?\nWhat did you do the last time something was missing?", "tangelo question 10");
      const v = run({ text: data("vireo.txt"), controls: CASES.vireo });
      eq([v.clean, v.total], [4, 9], "vireo clean");
      eq(v.items[2].rewrite, "Tell me about the last time you followed up after a meeting. What did you do?", "vireo question 3 does not assume they send recaps on");
      const l = run({ text: data("larkspur.txt"), controls: CASES.larkspur });
      eq([l.clean, l.total], [7, 9], "larkspur clean");
      eq(l.items.filter((x) => x.ids.length).map((x) => [x.i, x.ids[0]]), [[8, "future"], [9, "why"]], "larkspur's two problems");
      ok(!/invited your whole team/.test(l.items[7].rewrite), "larkspur question 8 does not assume they invited the team");
      eq(l.forces[0].qs[0], "Take me back to the day you first thought planning in spreadsheets had stopped working. What had just happened?", "larkspur push");
    },
  },
  {
    name: "render and summary work on every case, and the summary letters a split question's halves",
    run: () => {
      for (const c of Object.keys(CASES)) {
        const r = run({ text: data(`${c}.txt`), controls: CASES[c] });
        const html = render(r);
        ok(/class="pstats"/.test(html) && /class="plint"/.test(html) && /class="iq-forces"/.test(html), `${c}: render`);
        ok(summary(r).endsWith("Made with the question checker play, AI Workflow Handbook."), `${c}: credit line`);
      }
      const s = summary(run({ text: data("tangelo.txt"), controls: CASES.tangelo }));
      ok(s.includes("\n10a. How did you plan the shop last time?\n10b. What did you do the last time something was missing?\n"), "lettered halves");
      ok(s.includes('   (was "Would you use a reorder button?": future hypothetical, yes or no)'), "the note under a rewrite");
      ok(s.includes("\n11. Tell me about the last time you had an item swapped or missing."), "numbers follow the questions");
    },
  },
  {
    name: "the template file matches the tool's template",
    run: () => eq(data("interview-guide-template.txt"), TEMPLATE.text, "template"),
  },
  {
    name: "every rule is data: an id, a label, a severity, patterns, a test and a message",
    run: () => {
      eq(new Set(RULES.map((r) => r.id)).size, RULES.length, "unique ids");
      for (const r of RULES) ok(r.label && ["bad", "warn"].includes(r.severity) && r.patterns.length && r.patterns.every((p) => p instanceof RegExp) && typeof r.test === "function" && r.message, `${r.id}: shape`);
    },
  },
];

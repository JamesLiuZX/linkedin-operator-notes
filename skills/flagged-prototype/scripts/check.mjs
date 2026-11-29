#!/usr/bin/env node
// Check a prototype spec against the flagged-prototype quality bar.
//
//   node check.mjs spec.js                  the ten scripted checks
//   node check.mjs spec.js --prd prd.json   also compare switch IDs with the PRD's point IDs
//   node check.mjs spec.js --json           the report as JSON
//
// Exit code 0 when every check passes, 1 when any fails, 2 when the spec cannot
// be loaded. Check 4 also validates the spec's tour. Checks 7 to 10 cover the
// optional parts (impact, tracking, test tasks, edge states) and are skipped
// when the spec does not use them. No dependencies. It imports the spec, calls
// its screen functions and reads the HTML they return. It never opens a browser
// or the network.

import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
const prdAt = argv.indexOf("--prd");
const prdFile = prdAt === -1 ? null : argv[prdAt + 1];
const file = argv.find((a, i) => !a.startsWith("--") && !(prdAt !== -1 && i === prdAt + 1));
const asJson = argv.includes("--json");

if (!file) {
  console.error("usage: node check.mjs spec.js [--prd prd.json] [--json]");
  process.exit(2);
}

let spec;
try {
  spec = (await import(pathToFileURL(resolve(file)).href)).default;
  if (!spec || typeof spec !== "object") throw new Error("the file has no default export");
} catch (err) {
  console.error(`check.mjs: cannot load ${file}: ${err.message}`);
  process.exit(2);
}

const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const flags = spec.flags || [];
const ids = flags.map((f) => String(f.id));
const screens = spec.screens || {};
const names = Object.keys(screens);

/** A stand-in for the runtime's context, enough to call a screen function. */
function context(on, data) {
  return {
    on: (id) => !!on[id],
    pin: (id) => `<button type="button" class="pin" data-pin="${esc(id)}">${esc(id)}</button>`,
    flag: (id) => `data-flag="${esc(id)}"`,
    data,
    esc,
    screen: "",
  };
}

const freshData = () => (spec.state ? spec.state() : {});
const setOf = (list) => Object.fromEntries(ids.map((id) => [id, list === "all" || (list || []).includes(id)]));

function render(name, on, data = freshData()) {
  try {
    return String(screens[name].render(context(on, data)));
  } catch (err) {
    return `<!-- render error: ${err.message} -->`;
  }
}

/**
 * Every sheet or dialog the screens can open in a state, drawn. A change that
 * lives inside a dialog is still a change a reviewer can reach, so the checks
 * below read these as well as the screens.
 */
function sheetsFor(on) {
  const out = new Map();
  for (const n of names) {
    for (const m of render(n, on).matchAll(/data-sheet-open="([^"]+)"(?:[^>]*?data-k="([^"]*)")?/g)) {
      const key = `${m[1]}|${m[2] ?? ""}`;
      if (out.has(key) || !spec.sheets?.[m[1]]) continue;
      let html = "";
      try {
        html = String(spec.sheets[m[1]](context(on, freshData()), m[2]));
      } catch (err) {
        html = `<!-- render error: ${err.message} -->`;
      }
      out.set(key, { screen: n, html });
    }
  }
  return out;
}

const errors = { points: [], changes: [], pins: [], taps: [], journey: [], label: [], impact: [], events: [], tasks: [], states: [] };
const warnings = [];

/* 1. Every PRD point has a switch. */
if (new Set(ids).size !== ids.length) errors.points.push("two switches share an ID");
for (const f of flags) {
  if (!String(f.label || "").trim()) errors.points.push(`${f.id}: the switch has no label`);
  if (!String(f.note || "").trim()) errors.points.push(`${f.id}: the switch has no note saying what changes and why`);
  for (const s of f.screens || []) if (!screens[s]) errors.points.push(`${f.id}: names screen "${s}", which does not exist`);
}
if (prdFile) {
  try {
    const prd = JSON.parse(await readFile(prdFile, "utf8"));
    const pointIds = (prd.sections || []).flatMap((s) => (s.points || []).map((p) => String(p.id)));
    for (const id of pointIds) if (!ids.includes(id)) errors.points.push(`PRD point ${id} has no switch`);
    for (const id of ids) if (!pointIds.includes(id)) errors.points.push(`switch ${id} is not a point in the PRD`);
  } catch (err) {
    errors.points.push(`cannot read ${prdFile}: ${err.message}`);
  }
}
const comparedWithPrd = Boolean(prdFile);

/* 2. Every switch changes at least one screen. */
const off = setOf([]);
const offSheets = sheetsFor(off);
for (const id of ids) {
  const only = setOf([id]);
  const changed = names.filter((n) => render(n, off) !== render(n, only));
  // A dialog that reads differently, or that only exists with the switch on, counts for the screen that opens it.
  const viaSheet = new Set();
  for (const [key, sheet] of sheetsFor(only)) if (offSheets.get(key)?.html !== sheet.html) viaSheet.add(sheet.screen);
  if (!changed.length && !viaSheet.size) errors.changes.push(`${id}: turning it on changes no screen and no dialog`);
  const declared = flags.find((f) => String(f.id) === id).screens || [];
  for (const n of changed) if (!declared.includes(n)) warnings.push(`${id}: also changes "${n}", which its screens list does not name`);
  for (const n of declared) if (screens[n] && !changed.includes(n) && !viaSheet.has(n)) warnings.push(`${id}: lists "${n}" but does not change it on its own`);
}

/* 3. Every pin has a switch behind it. */
const all = setOf("all");
const pinsSeen = new Set();
for (const n of names) {
  for (const m of render(n, all).matchAll(/data-pin="([^"]+)"/g)) {
    pinsSeen.add(m[1]);
    if (!ids.includes(m[1])) errors.pins.push(`screen "${n}" has a pin "${m[1]}" with no switch`);
  }
}
for (const [key, sheet] of sheetsFor(all)) {
  for (const m of sheet.html.matchAll(/data-pin="([^"]+)"/g)) {
    pinsSeen.add(m[1]);
    if (!ids.includes(m[1])) errors.pins.push(`dialog "${key.split("|")[0]}" has a pin "${m[1]}" with no switch`);
  }
}
for (const id of ids) if (!pinsSeen.has(id)) warnings.push(`${id}: no pin marks this change on any screen`);

/* 4. No dead taps. */
const LIVE = /data-(go|back|act|sheet-open|toast-text|close|pin)\b|href=/;
for (const state of [off, all]) {
  for (const n of names) {
    const html = render(n, state);
    if (html.startsWith("<!-- render error")) errors.taps.push(`screen "${n}" failed to render: ${html.slice(19, -4)}`);
    for (const m of html.matchAll(/<(button|a)\b[^>]*>/g)) {
      if (!LIVE.test(m[0])) errors.taps.push(`screen "${n}": a ${m[1]} does nothing: ${m[0].slice(0, 70)}`);
    }
    for (const m of html.matchAll(/data-go="([^"]+)"/g)) if (!screens[m[1]]) errors.taps.push(`screen "${n}" links to "${m[1]}", which does not exist`);
    for (const m of html.matchAll(/data-act="([^"]+)"/g)) if (!spec.actions?.[m[1]]) errors.taps.push(`screen "${n}" calls action "${m[1]}", which does not exist`);
    for (const m of html.matchAll(/data-sheet-open="([^"]+)"/g)) if (!spec.sheets?.[m[1]]) errors.taps.push(`screen "${n}" opens sheet "${m[1]}", which does not exist`);
  }
}
// Sheets are drawn too, once for every key a screen opens them with.
for (const state of [off, all]) {
  const opened = new Map();
  for (const n of names) for (const m of render(n, state).matchAll(/data-sheet-open="([^"]+)"(?:[^>]*?data-k="([^"]*)")?/g)) opened.set(`${m[1]}|${m[2] ?? ""}`, [m[1], m[2]]);
  for (const [name, k] of opened.values()) {
    if (!spec.sheets?.[name]) continue;
    let html = "";
    try {
      html = String(spec.sheets[name](context(state, freshData()), k));
    } catch (err) {
      errors.taps.push(`sheet "${name}" failed to render: ${err.message}`);
    }
    for (const m of html.matchAll(/<(button|a)\b[^>]*>/g)) if (!LIVE.test(m[0])) errors.taps.push(`sheet "${name}": a ${m[1]} does nothing: ${m[0].slice(0, 70)}`);
    for (const m of html.matchAll(/data-go="([^"]+)"/g)) if (!screens[m[1]]) errors.taps.push(`sheet "${name}" links to "${m[1]}", which does not exist`);
    for (const m of html.matchAll(/data-act="([^"]+)"/g)) if (!spec.actions?.[m[1]]) errors.taps.push(`sheet "${name}" calls action "${m[1]}", which does not exist`);
  }
}

// The tour is part of "no dead taps": every name a step uses must exist, and a
// step that presses a control should be pressing one that is on screen.
const tour = Array.isArray(spec.tour) ? spec.tour : [];
if (!tour.length) {
  warnings.push("the spec has no tour. Add tour: [...] with 6 to 12 steps so a reviewer can be walked through the changes.");
} else {
  if (tour.length < 6 || tour.length > 12) warnings.push(`the tour has ${tour.length} steps. Aim for 6 to 12.`);
  const presetsById = new Map((spec.presets || [{ id: "today", on: [] }, { id: "all", on: "all" }]).map((p) => [p.id, p]));
  /** Mirrors the runtime: the state at step i is every step up to i, applied in order. */
  const walk = [];
  let cur = { screen: spec.start || names[0], on: {}, data: {}, sheet: null };
  walk.push(cur); // walk[0] is the state before the first step
  tour.forEach((step, i) => {
    const at = `tour step ${i + 1}`;
    const next = { ...cur, on: { ...cur.on }, data: { ...cur.data } };
    if (step.preset) {
      const p = presetsById.get(step.preset);
      if (!p) errors.taps.push(`${at} names preset "${step.preset}", which does not exist`);
      else next.on = Object.fromEntries(setKeys(p.on).map((id) => [id, true]));
    }
    if (step.flag) {
      if (!ids.includes(String(step.flag))) errors.taps.push(`${at} names switch "${step.flag}", which does not exist`);
      next.on[step.flag] = true;
    }
    if (step.off) {
      if (!ids.includes(String(step.off))) errors.taps.push(`${at} turns off switch "${step.off}", which does not exist`);
      delete next.on[step.off];
    }
    if (step.screen) {
      if (!screens[step.screen]) errors.taps.push(`${at} jumps to screen "${step.screen}", which does not exist`);
      next.screen = step.screen;
    }
    if (step.set) Object.assign(next.data, step.set);
    if ("sheet" in step) {
      if (step.sheet && !spec.sheets?.[step.sheet.name]) errors.taps.push(`${at} shows sheet "${step.sheet.name}", which does not exist`);
      next.sheet = step.sheet || null;
    } else if (step.screen) next.sheet = null;
    // The control this step presses has to exist in the state just before it.
    if (step.tap && screens[cur.screen]) {
      const data = Object.assign(freshData(), cur.data);
      const html = [render(cur.screen, setOf(Object.keys(cur.on)), data)];
      if (cur.sheet && spec.sheets?.[cur.sheet.name]) {
        try {
          html.push(String(spec.sheets[cur.sheet.name](context(setOf(Object.keys(cur.on)), data), cur.sheet.k)));
        } catch {
          /* the sheet error is reported elsewhere */
        }
      }
      if (!selectorFound(step.tap, html.join("\n"))) warnings.push(`${at}: tap ${step.tap} is not on screen "${cur.screen}"${cur.sheet ? ` (or its dialog)` : ""} just before this step`);
    }
    walk.push(next);
    cur = next;
  });
}
function setKeys(list) {
  return list === "all" ? ids : list || [];
}
/** A simple match: [attr="value"], [attr], .class or #id. Anything else is not checked. */
function selectorFound(sel, html) {
  const attr = /^\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]$/.exec(sel.trim());
  if (attr) {
    const [, name, a, b, c] = attr;
    const value = a ?? b ?? c;
    const re = value === undefined ? new RegExp(`\\s${name}(?=[\\s=>/])`) : new RegExp(`\\s${name}\\s*=\\s*["']${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`);
    return re.test(html);
  }
  const cls = /^\.([\w-]+)$/.exec(sel.trim());
  if (cls) return new RegExp(`class="[^"]*\\b${cls[1]}\\b[^"]*"`).test(html);
  const id = /^#([\w-]+)$/.exec(sel.trim());
  if (id) return new RegExp(`\\sid="${id[1]}"`).test(html);
  return true;
}
errors.taps = [...new Set(errors.taps)];

/* 5. Any preset can finish the journey. */
const journey = spec.journey || [];
if (journey.length < 2) {
  errors.journey.push('the spec has no journey. Add journey: ["first", "next", ...] naming the main path.');
} else {
  const presets = [{ label: "everything off", on: [] }, ...(spec.presets || []).map((p) => ({ label: `preset "${p.label}"`, on: p.on }))];
  for (const p of presets) {
    const on = setOf(p.on);
    const data = freshData();
    for (let i = 0; i + 1 < journey.length; i++) {
      const [from, to] = [journey[i], journey[i + 1]];
      if (!screens[from] || !screens[to]) {
        errors.journey.push(`the journey names "${!screens[from] ? from : to}", which is not a screen`);
        break;
      }
      // A step is passable if the screen links to the next one, or one action leads there or unlocks the link.
      const reaches = () => new RegExp(`data-go="${to}"`).test(render(from, on, data));
      let ok = reaches();
      if (!ok) {
        const actions = [...render(from, on, data).matchAll(/data-act="([^"]+)"(?:[^>]*data-k="([^"]*)")?/g)];
        for (const [, name, k] of actions) {
          const res = spec.actions?.[name]?.(context(on, data), k, { reset() {}, jump() {} });
          if (res?.go === to || reaches()) {
            ok = true;
            break;
          }
        }
      }
      if (!ok) {
        errors.journey.push(`with ${p.label}, there is no way from "${from}" to "${to}"`);
        break;
      }
    }
  }
}

/* 6. Made-up data is labelled. */
if (!/illustrative|fictional|made up|made-up|not real|concept|sample data|placeholder/i.test(String(spec.legal || ""))) {
  errors.label.push("the legal line does not say the data is illustrative. Set spec.legal.");
}

/* ------------------------------------------------- the optional parts */

// Every set of switches a reviewer can reach in one click: everything off, each preset, everything on.
const presetSets = [
  { label: "everything off", on: setOf([]) },
  ...(spec.presets || []).map((p) => ({ label: `preset "${p.label}"`, on: setOf(p.on) })),
  { label: "everything on", on: setOf("all") },
];
const SNAKE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/** The data under an edge state: a fresh copy of state(), with the state's apply() run on it. */
function stateData(s) {
  const d = freshData();
  if (!s) return d;
  const out = s.apply(d);
  return out && typeof out === "object" ? out : d;
}

/** Every screen, and every sheet a screen opens, drawn with one set of switches and one state. Throws are returned, not raised. */
function drawAll(on, s) {
  const out = [];
  for (const n of names) {
    let html = "";
    try {
      html = String(screens[n].render(context(on, stateData(s))));
    } catch (err) {
      out.push({ where: `screen "${n}"`, error: err.message });
      continue;
    }
    out.push({ where: `screen "${n}"`, html });
    for (const m of html.matchAll(/data-sheet-open="([^"]+)"(?:[^>]*?data-k="([^"]*)")?/g)) {
      if (!spec.sheets?.[m[1]]) continue;
      try {
        out.push({ where: `sheet "${m[1]}" on "${n}"`, html: String(spec.sheets[m[1]](context(on, stateData(s)), m[2])) });
      } catch (err) {
        out.push({ where: `sheet "${m[1]}" on "${n}"`, error: err.message });
      }
    }
  }
  return out;
}

const edgeStates = Array.isArray(spec.states) ? spec.states.filter((s) => s && typeof s.apply === "function" && /^[\w-]+$/.test(String(s.id || ""))) : [];

/* 7. Impact estimates are in range and sourced. */
const metric = spec.metric;
const estimated = flags.filter((f) => f.impact !== undefined);
const usesImpact = metric !== undefined || estimated.length > 0;
if (usesImpact) {
  const okMetric = metric && typeof metric === "object";
  if (!okMetric) errors.impact.push("switches carry impact estimates, but the spec has no metric: { name, baseline, unit, weekly }");
  else {
    if (!String(metric.name || "").trim()) errors.impact.push("the metric has no name");
    if (!(typeof metric.baseline === "number" && metric.baseline > 0 && metric.baseline < 1)) errors.impact.push(`the metric's baseline is ${metric.baseline}. It is a share between 0 and 1: 33.4% is 0.334`);
    if (!(typeof metric.weekly === "number" && metric.weekly > 0)) errors.impact.push("the metric has no weekly count, so the length of a test cannot be worked out");
    if (!String(metric.unit || "").trim()) warnings.push("the metric has no unit. Say who the baseline counts, such as \"returning customers\".");
    if (!estimated.length) warnings.push("the spec has a metric, but no switch carries an impact estimate");
  }
  for (const f of estimated) {
    const im = f.impact;
    if (!im || typeof im !== "object") {
      errors.impact.push(`${f.id}: impact must be { low, high, evidence }`);
      continue;
    }
    const { low, high } = im;
    if (![low, high].every((x) => typeof x === "number" && Number.isFinite(x))) errors.impact.push(`${f.id}: low and high must be numbers. They are shares: 2 points is 0.02`);
    else {
      if (low > high) errors.impact.push(`${f.id}: low (${low}) is above high (${high})`);
      if (low < -1 || low > 1 || high < -1 || high > 1) errors.impact.push(`${f.id}: low and high are shares between -1 and 1. Write 2 points as 0.02`);
      else if (okMetric && metric.baseline > 0 && metric.baseline < 1 && (metric.baseline + low < 0 || metric.baseline + high > 1)) errors.impact.push(`${f.id}: the estimate takes ${metric.name || "the metric"} below 0% or above 100%`);
      else if (Math.max(Math.abs(low), Math.abs(high)) > 0.1) warnings.push(`${f.id}: an estimate of more than 10 points is rare. Half a point is 0.005, not 0.5`);
      if ([low, high].some((x) => Math.abs(x * 1000 - Math.round(x * 1000)) > 1e-6)) warnings.push(`${f.id}: an estimate finer than a tenth of a point claims more precision than evidence usually carries`);
    }
    if (!String(im.evidence || "").trim()) errors.impact.push(`${f.id}: impact has no evidence: one sentence on where the estimate comes from`);
  }
  if (okMetric && estimated.length && estimated.length < flags.length) {
    warnings.push(`${flags.length - estimated.length} of ${flags.length} switches have no impact estimate: ${flags.filter((f) => f.impact === undefined).map((f) => f.id).join(", ")}`);
  }
}

/* 8. Every tracked event is declared. */
const declared = new Map();
let usesEvents = false;
for (const f of flags) {
  if (f.events === undefined) continue;
  usesEvents = true;
  if (!Array.isArray(f.events)) {
    errors.events.push(`${f.id}: events must be a list of { name, when, props }`);
    continue;
  }
  for (const e of f.events) {
    const name = String(e?.name || "");
    if (!SNAKE.test(name)) errors.events.push(`${f.id}: event "${name}" is not a snake_case name`);
    if (!String(e?.when || "").trim()) errors.events.push(`${f.id}: event ${name} does not say when it fires`);
    if (e?.props !== undefined && !Array.isArray(e.props)) errors.events.push(`${f.id}: the props of ${name} must be a list`);
    for (const p of Array.isArray(e?.props) ? e.props : []) if (!SNAKE.test(String(p))) errors.events.push(`${f.id}: property "${p}" of ${name} is not snake_case`);
    if (name) declared.set(name, [...(declared.get(name) || []), f.id]);
  }
}
for (const [name, by] of declared) if (by.length > 1) warnings.push(`event ${name} is declared by ${by.join(" and ")}. The live log credits ${by[0]}.`);
const carried = new Map();
for (const s of [null, ...edgeStates]) {
  for (const set of presetSets) {
    for (const d of drawAll(set.on, s)) {
      for (const m of String(d.html || "").matchAll(/data-event="([^"]*)"/g)) {
        if (!carried.has(m[1])) carried.set(m[1], `${d.where}, with ${set.label}${s ? ` in state "${s.id}"` : ""}`);
      }
    }
  }
}
if (carried.size) usesEvents = true;
for (const [name, where] of carried) if (!declared.has(name)) errors.events.push(`${where} carries data-event="${name}", which no switch declares in its events`);

/* 9. Every test task ends on the journey. */
const usesTasks = spec.tasks !== undefined;
if (usesTasks) {
  const tasks = spec.tasks;
  const first = spec.start || names[0];
  if (!Array.isArray(tasks) || !tasks.length) errors.tasks.push("tasks must be a list of { id, ask, done: { screen } }");
  else {
    const seen = new Set();
    tasks.forEach((t, i) => {
      const at = `task ${t?.id || i + 1}`;
      if (!t || typeof t !== "object") return errors.tasks.push(`task ${i + 1} is not an object`);
      if (!String(t.id || "").trim()) errors.tasks.push(`task ${i + 1} has no id`);
      else if (seen.has(String(t.id))) errors.tasks.push(`two tasks share the id ${t.id}`);
      seen.add(String(t.id));
      if (!String(t.ask || "").trim()) errors.tasks.push(`${at} has no ask: the words read to the person`);
      const target = t.done?.screen;
      if (!target) errors.tasks.push(`${at} has no done.screen`);
      else if (!screens[target]) errors.tasks.push(`${at} ends on screen "${target}", which does not exist`);
      else if (!journey.includes(target)) errors.tasks.push(`${at} ends on "${target}", which is not on the journey, so no preset is sure to reach it`);
      else if (target === first && !t.done.sheet) errors.tasks.push(`${at} ends on "${target}", where every task starts, so it is over before it begins`);
      if (t.done?.sheet !== undefined) {
        if (!spec.sheets?.[t.done.sheet]) errors.tasks.push(`${at} waits for sheet "${t.done.sheet}", which does not exist`);
        else if (screens[target] && !presetSets.some((set) => new RegExp(`data-sheet-open="${t.done.sheet}"`).test(render(target, set.on)))) {
          warnings.push(`${at}: no preset draws a control on "${target}" that opens ${t.done.sheet}`);
        }
      }
    });
  }
}

/* 10. Every edge state draws every screen. */
const usesStates = spec.states !== undefined;
if (usesStates) {
  if (!Array.isArray(spec.states) || !spec.states.length) errors.states.push("states must be a list of { id, label, apply(data) }");
  else {
    const seen = new Set();
    for (const s of spec.states) {
      const id = String(s?.id || "");
      if (!/^[\w-]+$/.test(id)) {
        errors.states.push(`state "${id}": an id is letters, digits, - and _ only, because it goes in the address`);
        continue;
      }
      if (seen.has(id)) errors.states.push(`two states share the id ${id}`);
      seen.add(id);
      if (!String(s.label || "").trim()) errors.states.push(`state "${id}" has no label`);
      if (typeof s.apply !== "function") {
        errors.states.push(`state "${id}": apply is not a function`);
        continue;
      }
      try {
        stateData(s);
      } catch (err) {
        errors.states.push(`state "${id}": apply throws: ${err.message}`);
        continue;
      }
      for (const set of presetSets) for (const d of drawAll(set.on, s)) if (d.error) errors.states.push(`state "${id}", ${set.label}: ${d.where} throws: ${d.error}`);
      const usual = names.map((n) => render(n, setOf("all")));
      if (names.every((n, i) => render(n, setOf("all"), stateData(s)) === usual[i]) && names.every((n, i) => render(n, setOf([]), stateData(s)) === render(n, setOf([])))) {
        warnings.push(`state "${id}" draws every screen exactly as the usual data does`);
      }
    }
  }
}
errors.states = [...new Set(errors.states)];

const CHECKS = [
  ["points", "Every PRD point has a switch"],
  ["changes", "Every switch changes at least one screen"],
  ["pins", "Every pin has a switch behind it"],
  ["taps", "No dead taps"],
  ["journey", "Any preset can finish the journey"],
  ["label", "Made-up data is labelled"],
  ["impact", "Impact estimates are in range and sourced"],
  ["events", "Every tracked event is declared"],
  ["tasks", "Every test task ends on the journey"],
  ["states", "Every edge state draws every screen"],
];
// The last four check optional parts of a spec. A spec without the part skips the check.
const unused = {
  impact: !usesImpact && "the spec has no metric and no impact estimates",
  events: !usesEvents && "no switch declares events and no screen carries data-event",
  tasks: !usesTasks && "the spec has no tasks",
  states: !usesStates && "the spec has no edge states",
};
const report = {
  screens: names.length,
  switches: ids.length,
  checks: CHECKS.map(([id, name]) => ({
    id,
    name,
    pass: !errors[id].length,
    // Without --prd the IDs were checked against each other only, not against a PRD.
    partial: id === "points" && !comparedWithPrd,
    skipped: Boolean(unused[id]),
    errors: errors[id],
  })),
  warnings,
};
const failed = report.checks.filter((c) => !c.pass);

if (asJson) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log(`${report.screens} screens, ${report.switches} switches`);
  for (const c of report.checks) {
    const note = c.skipped ? ` (${unused[c.id]})` : c.partial && c.pass ? " (no --prd given: IDs not compared with a PRD)" : "";
    console.log(`  ${!c.pass ? "FAIL" : c.skipped ? "SKIP" : c.partial ? "PART" : "PASS"}  ${c.name}${note}`);
    for (const e of c.errors) console.log(`        ${e}`);
  }
  console.log("  ----  All switches off is the product today (yours to judge)");
  if (warnings.length) {
    console.log("Warnings:");
    for (const w of warnings) console.log(`  - ${w}`);
  }
  const partial = report.checks.filter((c) => c.pass && c.partial).length;
  const skipped = report.checks.filter((c) => c.pass && c.skipped).length;
  const extra = [partial && `${partial} only in part`, skipped && `${skipped} not used by this spec`].filter(Boolean).join(", ");
  console.log(`${report.checks.length - failed.length - partial - skipped} of ${report.checks.length} scripted checks passed${extra ? `, ${extra}` : ""}`);
}
process.exit(failed.length ? 1 : 0);

// hub/src/js/artifacts/prototype.js
//
// The runtime behind a flagged prototype: a device (a phone or a browser
// window), a panel of switches, and the wiring between them. A spec (see
// skills/flagged-prototype/references/format.md) supplies the screens as
// functions that return HTML and branch on ctx.on("1.1"). Every switch carries
// the ID of a PRD point, and every change on a screen carries a pin with the
// same ID, so a reviewer can always get from a pixel to the reason for it.
//
// What a reviewer can do with it:
//   - turn each proposed change on and off, alone or in presets
//   - drag a divider across the screen to compare today with the proposal
//   - take the guided tour the author wrote
//   - mark each point approve, hold or cut, and copy the review as text
//   - share the exact state: it is all in the address
//
// Four more, each only when the spec carries what it needs:
//   - Impact: what each change is estimated to be worth on one metric, and
//     how big a test would have to be to prove the low end (spec.metric and
//     flag.impact)
//   - Tracking: the events each change adds, and a live log of the ones the
//     reviewer fires by clicking (flag.events and data-event on elements)
//   - Test: a usability test with one person at a time, timed, with taps
//     counted (spec.tasks)
//   - State: the same screens with empty, error or extreme data (spec.states)
//
// Used twice: bundled into the handbook's demos, and inlined into the
// single-file template the skill fills in. In compact mode (the demos) only
// the switches are shown.

const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const SIZE = { phone: { w: 300, h: 620 }, desktop: { w: 1000, h: 640 } };
const VERDICTS = [
  ["yes", "Approve"],
  ["hold", "Hold"],
  ["no", "Cut"],
];
const TABS = [
  ["switches", "Switches"],
  ["impact", "Impact"],
  ["tracking", "Tracking"],
  ["test", "Test"],
];
const NNG = "https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/";
const NNG_TITLE = "Why You Only Need to Test with 5 Users";

const I = {
  compare: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="1.8" y="2.800" width="12.400" height="10.400" rx="2.200"/><path d="M8 1.500v13"/></svg>',
  tour: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.200v9.600a.6.6 0 0 0 .92.5l7.300-4.800a.6.6 0 0 0 0-1L5.920 2.700a.6.6 0 0 0-.92.5Z"/></svg>',
  yes: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.500 8.500 3 3 6-7"/></svg>',
  hold: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5.500 4v8M10.500 4v8"/></svg>',
  no: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m4.500 4.500 7 7M11.500 4.500l-7 7"/></svg>',
  copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.500" y="5.500" width="8" height="8" rx="1.500"/><path d="M10.500 5.500v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>',
  battery: '<svg viewBox="0 0 26 12" aria-hidden="true"><rect x=".6" y=".6" width="21" height="10.8" rx="3" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="2.4" y="2.4" width="14" height="7.2" rx="1.6" fill="currentColor"/><rect x="23" y="4" width="2" height="4" rx="1" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3.500 5V3.700a2.500 2.500 0 0 1 5 0V5h.400c.500 0 .900.400.900.900v3.700c0 .500-.400.900-.900.900H3.100a.9.9 0 0 1-.900-.900V5.900c0-.500.400-.900.900-.900h.400Zm1.200 0h2.600V3.700a1.300 1.300 0 0 0-2.600 0V5Z"/></svg>',
};

/* ----------------------------------------------- the arithmetic of impact */

// A two-sided test at 5%, with 80% power: the two normal quantiles, fixed.
const Z_ALPHA = 1.959963984540054;
const Z_POWER = 0.8416212335729143;

/**
 * People per arm to tell a rate of p1 from p2 with a two-sided two-proportion
 * test at 5% and 80% power. Normal approximation, pooled under the null:
 * n = (z_a sqrt(2 pbar (1 - pbar)) + z_b sqrt(p1 (1 - p1) + p2 (1 - p2)))^2 / (p2 - p1)^2
 */
export function perArm(p1, p2) {
  if (!(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1) || p1 === p2) return NaN;
  const pbar = (p1 + p2) / 2;
  const top = Z_ALPHA * Math.sqrt(2 * pbar * (1 - pbar)) + Z_POWER * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((top * top) / ((p2 - p1) * (p2 - p1)));
}

/** Whole weeks to fill two arms of n people at `weekly` people a week. Never fewer than one. */
export function weeksFor(n, weekly) {
  if (!(n > 0) || !(weekly > 0)) return NaN;
  return Math.max(1, Math.ceil((2 * n) / weekly - 1e-9));
}

const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
/** A share as signed points: 0.005 is "+0.5". */
const pts = (x) => {
  const v = Math.round(x * 1000) / 10;
  return v === 0 ? "0" : `${v > 0 ? "+" : "\u2212"}${Math.abs(v).toFixed(1)}`;
};
const pctOf = (x) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(1)}%`;
const range = (lo, hi) => (pts(lo) === pts(hi) ? `${pts(lo)} pts` : `${pts(lo)} to ${pts(hi)} pts`);
const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const median = (xs) => {
  const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return NaN;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export function createPrototype(root, spec, opts = {}) {
  const flags = spec.flags || [];
  const ids = flags.map((f) => f.id);
  const frame = spec.frame === "desktop" ? "desktop" : "phone";
  const size = { ...SIZE[frame], ...(spec.size || {}) };
  const tour = Array.isArray(spec.tour) ? spec.tour : [];
  const fresh = () => (spec.state ? spec.state() : {});

  // The optional parts. Each tab appears only when the spec carries what it needs.
  const metric = spec.metric && typeof spec.metric === "object" && spec.metric.baseline > 0 && spec.metric.baseline < 1 ? spec.metric : null;
  const hasImpact = Boolean(metric) && flags.some((f) => f.impact);
  const hasEvents = flags.some((f) => Array.isArray(f.events) && f.events.length);
  const tasks = (Array.isArray(spec.tasks) ? spec.tasks : []).filter((t) => t && t.done && spec.screens[t.done.screen]).map((t, i) => ({ ...t, id: String(t.id || `T${i + 1}`) }));
  const edges = (Array.isArray(spec.states) ? spec.states : []).filter((s) => s && s.id && typeof s.apply === "function");
  const tabs = opts.compact ? [] : TABS.filter(([id]) => id === "switches" || (id === "impact" && hasImpact) || (id === "tracking" && hasEvents) || (id === "test" && tasks.length));
  const tabbed = tabs.length > 1;
  const tracking = tabbed && hasEvents;
  const pointOf = new Map();
  for (const f of flags) for (const e of f.events || []) if (e?.name && !pointOf.has(e.name)) pointOf.set(e.name, f.id);

  const state = {
    stack: [spec.start || Object.keys(spec.screens)[0]],
    on: Object.fromEntries(ids.map((id) => [id, false])),
    pins: true,
    lastOn: null,
    focus: null,
    sheet: null,
    data: fresh(),
    compare: false,
    split: 0.5,
    review: {},
    tour: -1,
    spot: null,
    tab: "switches",
    scope: null, // "on" or "all" for the Impact and Tracking lists; null follows the switches
    edge: null, // the id of a spec state, or null for the usual data
    log: [], // events the reviewer fired: { name, at, point }
    logFresh: false,
    hit: null,
    test: null, // the person being tested right now
    people: [], // everyone tested so far, in order
  };
  const listeners = [];
  const off = new AbortController();
  let toastTimer = 0;
  let testTimer = 0;
  let layout = "";

  const theme = spec.theme || {};
  root.classList.add("proto", `is-${frame}`);
  if (spec.app) root.dataset.app = spec.app;
  if (opts.compact) root.classList.add("is-compact");
  if (tabbed) root.classList.add("is-tabbed");
  root.style.setProperty("--brand", theme.brand || "#0c0c0b");
  root.style.setProperty("--brand-ink", theme.brandInk || "#ffffff");
  root.style.setProperty("--brand-soft", theme.brandSoft || "#eef2ee");
  root.style.setProperty("--app-bg", theme.bg || "#f6f6f2");
  root.style.setProperty("--dev-w", `${size.w}px`);
  root.style.setProperty("--dev-h", `${size.h}px`);

  const sections = spec.sections || [];
  const presets = spec.presets || [
    { id: "today", label: "Today", on: [] },
    { id: "all", label: "Everything", on: "all" },
  ];

  const views = `
          <div class="proto-view is-before" data-before aria-hidden="true"></div>
          <div class="proto-view" data-view></div>
          <div class="proto-split" data-split hidden><span>Today</span><i></i><span>Proposed</span></div>
          <div class="proto-sheet" data-sheet hidden><div class="proto-sheet-scrim" data-close></div><div class="proto-sheet-card" data-sheet-card></div></div>
          <div class="proto-toast" data-toast></div>`;

  root.innerHTML = `
    ${spec.css ? `<style>${spec.css}</style>` : ""}
    <div class="proto-stage" data-device-wrap>
      <div class="proto-device" data-device>
        ${
          frame === "desktop"
            ? `<div class="proto-window" data-phone>
          <div class="proto-chrome"><span class="proto-dots"><i></i><i></i><i></i></span><span class="proto-who" data-who></span><span class="proto-url">${I.lock}<b data-url></b></span></div>
          <div class="proto-screen">${views}</div>
        </div>`
            : `<div class="proto-phone" data-phone>
          <div class="proto-screen">
            <div class="proto-status"><b>9:41</b><i></i><span>${I.battery}</span></div>${views}
          </div>
        </div>`
        }
      </div>
      <div class="proto-tour" data-tour hidden></div>
      ${tasks.length && tabbed ? `<div class="proto-test" data-test-card hidden></div>` : ""}
    </div>
    <aside class="proto-panel" data-panel>
      ${
        tabbed
          ? `<nav class="proto-tabs" role="tablist" aria-label="What the panel shows">${tabs
              .map(([id, label]) => `<button type="button" role="tab" data-panel-tab="${id}" aria-selected="${id === "switches"}">${label}<em data-tab-count="${id}"></em></button>`)
              .join("")}</nav>`
          : ""
      }
      <header class="proto-panel-head">
        <h1>${esc(spec.title || "Prototype")}</h1>
        ${spec.sub ? `<p>${esc(spec.sub)}</p>` : ""}
      </header>
      <div class="proto-tools">
        <div class="proto-presets" role="group" aria-label="Presets">
          ${presets.map((p) => `<button type="button" data-preset="${esc(p.id)}">${esc(p.label)}</button>`).join("")}
        </div>
        <div class="proto-modes">
          <button type="button" class="proto-mode" data-compare aria-pressed="false" title="Drag a divider across the screen: today on the left, the proposal on the right (C)">${I.compare}<span>Compare</span></button>
          ${tour.length ? `<button type="button" class="proto-mode" data-tour-start title="A guided walk through the changes (T)">${I.tour}<span>Tour</span></button>` : ""}
        </div>
        ${
          edges.length && !opts.compact
            ? `<label class="proto-state" title="Show the same screens with other data: empty, error or extreme"><span>State</span><select data-edge><option value="">Usual case</option>${edges
                .map((s) => `<option value="${esc(s.id)}">${esc(s.label || s.id)}</option>`)
                .join("")}</select></label>`
            : ""
        }
      </div>
      <div class="proto-flags" data-flags></div>
      ${tabbed ? `<div class="proto-pane" data-pane hidden></div>` : ""}
      <p class="proto-caption" data-caption></p>
      <div class="proto-panel-foot">
        <div class="proto-review" data-review></div>
        <label class="proto-pins"><input type="checkbox" data-pins checked><span>Show the numbered pins</span></label>
        <div class="proto-screens" data-screens></div>
        ${spec.legal ? `<p class="proto-legal">${esc(spec.legal)}</p>` : ""}
      </div>
    </aside>`;

  const $ = (sel) => root.querySelector(sel);
  const view = $("[data-view]");
  const before = $("[data-before]");
  const splitEl = $("[data-split]");
  const screenEl = $(".proto-screen");
  const sheetEl = $("[data-sheet]");
  const sheetCard = $("[data-sheet-card]");
  const toastEl = $("[data-toast]");
  const flagsEl = $("[data-flags]");
  const screensEl = $("[data-screens]");
  const reviewEl = $("[data-review]");
  const captionEl = $("[data-caption]");
  const tourEl = $("[data-tour]");
  const device = $("[data-device]");
  const phone = $("[data-phone]");
  const wrap = $("[data-device-wrap]");
  const panelEl = $("[data-panel]");
  const paneEl = $("[data-pane]");
  const edgeEl = $("[data-edge]");
  const testEl = $("[data-test-card]");

  const cur = () => state.stack[state.stack.length - 1];
  const flagOf = (id) => flags.find((f) => f.id === id);
  const screenName = (k) => spec.screens[k]?.name || k;

  // Scroll one container to show an element, without ever moving the page around it.
  function scrollWithin(box, el) {
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const k = b.height / (box.offsetHeight || b.height || 1);
    const top = (r.top - b.top) / k;
    const bottom = (r.bottom - b.top) / k;
    const left = (r.left - b.left) / k;
    const right = (r.right - b.left) / k;
    if (top < 12) box.scrollTop += top - 12;
    else if (bottom > box.clientHeight - 12) box.scrollTop += bottom - box.clientHeight + 12;
    if (left < 12) box.scrollLeft += left - 12;
    else if (right > box.clientWidth - 12) box.scrollLeft += right - box.clientWidth + 12;
  }

  const makeCtx = (isOn, withPins) => ({
    on: isOn,
    /** A numbered marker for the PRD point this piece of UI belongs to. */
    pin: (id) => (withPins ? `<button type="button" class="pin" data-pin="${esc(id)}" aria-label="Point ${esc(id)}">${esc(id)}</button>` : ""),
    /** Marks an element as belonging to a switch, so it can animate in when the switch is turned on. */
    flag: (id) => `data-flag="${esc(id)}"${withPins && state.lastOn === id ? " data-new" : ""}`,
    get data() {
      return state.data;
    },
    esc,
    get screen() {
      return cur();
    },
  });
  const ctx = makeCtx((id) => !!state.on[id], true);
  // The same screen with nothing switched on: the left half of the comparison.
  const ctxToday = makeCtx(() => false, false);

  /* ------------------------------------------------------- edge states */

  const edgeOf = (id) => edges.find((s) => s.id === id) || null;

  /** The data a screen starts from: the spec's state(), with the chosen edge state applied to a fresh copy. */
  function seed() {
    const d = fresh();
    const s = edgeOf(state.edge);
    if (!s) return d;
    const out = s.apply(d);
    return out && typeof out === "object" ? out : d;
  }

  function replaceData(next) {
    for (const k of Object.keys(state.data)) delete state.data[k];
    Object.assign(state.data, next);
  }

  function setEdge(id) {
    const next = edgeOf(id)?.id || null;
    state.edge = next;
    replaceData(seed());
    state.spot = null;
    state.lastOn = null;
    closeSheet();
    render();
  }

  /* -------------------------------------------------------------- panel */

  function renderPanel() {
    const here = cur();
    const row = (f, n) => {
      const on = state.on[f.id];
      const onScreen = (f.screens || []).includes(here);
      const open = state.focus === f.id;
      const verdict = state.review[f.id];
      return `
      <div class="proto-flag${on ? " on" : ""}${open ? " focus" : ""}${onScreen ? "" : " away"}${verdict ? ` is-${verdict}` : ""}" data-flag-row="${esc(f.id)}">
        <button type="button" class="proto-switch" role="switch" aria-checked="${on}" data-toggle="${esc(f.id)}" aria-label="${esc(f.label)}" title="${esc(f.label)} (${n})"><i></i></button>
        <div class="proto-flag-copy" data-focus="${esc(f.id)}">
          <div class="proto-flag-top"><span class="proto-id">${esc(f.id)}</span><b>${esc(f.label)}</b>${verdict ? `<em class="proto-verdict">${esc(VERDICTS.find((v) => v[0] === verdict)[1])}</em>` : ""}</div>
          <p>${esc(f.note || "")}</p>
          ${onScreen ? "" : `<small>Shows on ${esc((f.screens || []).map(screenName).join(", "))}</small>`}
          <div class="proto-decide" role="group" aria-label="Your decision on ${esc(f.id)}">
            ${VERDICTS.map(([v, label]) => `<button type="button" data-verdict="${esc(f.id)}:${v}" aria-pressed="${verdict === v}" class="v-${v}">${I[v]}<span>${label}</span></button>`).join("")}
          </div>
        </div>
      </div>`;
    };
    let n = 0;
    flagsEl.innerHTML = sections.length
      ? sections
          .map((s) => {
            const items = flags.filter((f) => f.section === s.n);
            return items.length ? `<div class="proto-group"><h2>${esc(String(s.n))}. ${esc(s.title)}</h2>${items.map((f) => row(f, ++n)).join("")}</div>` : "";
          })
          .join("")
      : flags.map((f) => row(f, ++n)).join("");

    const touched = new Set(flags.filter((f) => state.on[f.id]).flatMap((f) => f.screens || []));
    screensEl.innerHTML = Object.entries(spec.screens)
      .map(([k, s]) => `<button type="button" class="${k === here ? "on" : ""}${touched.has(k) ? " changed" : ""}" data-jump="${esc(k)}">${esc(s.name || k)}</button>`)
      .join("");

    const count = ids.filter((id) => state.on[id]).length;
    root.querySelectorAll("[data-preset]").forEach((b) => {
      const p = presets.find((x) => x.id === b.dataset.preset);
      const want = p.on === "all" ? ids : p.on;
      b.classList.toggle("on", want.length === count && want.every((id) => state.on[id]));
    });

    // The one line a narrow layout has room for: the point in focus.
    const f = flagOf(state.focus) || flags.find((x) => state.on[x.id] && (x.screens || []).includes(here)) || flags[0];
    captionEl.innerHTML = f ? `<span class="proto-id">${esc(f.id)}</span><b>${esc(f.label)}</b> ${esc(f.note || "")}` : "";

    const tally = { yes: 0, hold: 0, no: 0 };
    for (const id of ids) if (state.review[id]) tally[state.review[id]]++;
    const decided = tally.yes + tally.hold + tally.no;
    reviewEl.innerHTML = `
      <div class="proto-review-bar" aria-hidden="true">${ids.map((id) => `<i class="${state.review[id] ? `is-${state.review[id]}` : ""}"></i>`).join("")}</div>
      <p>${decided ? `<b>${tally.yes}</b> approved, <b>${tally.hold}</b> on hold, <b>${tally.no}</b> cut, ${ids.length - decided} to go` : "Open a point to approve it, hold it or cut it."}</p>
      <button type="button" class="proto-copy" data-copy-review${decided ? "" : " disabled"}>${I.copy}<span>Copy the review</span></button>`;

    if (edgeEl) edgeEl.value = state.edge || "";
    renderTabs();
    renderPane();
  }

  function renderTabs() {
    if (!tabbed) return;
    root.dataset.showing = state.tab;
    root.querySelectorAll("[data-panel-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.panelTab === state.tab)));
    const badge = (id, n) => {
      const el = root.querySelector(`[data-tab-count="${id}"]`);
      if (el) el.textContent = n ? String(n) : "";
    };
    badge("tracking", state.log.length);
    badge("test", state.people.length);
  }

  /** The switched-on points first, then the rest when the reviewer asks for all of them. */
  function listed() {
    const onFlags = flags.filter((f) => state.on[f.id]);
    const scope = state.scope || (onFlags.length ? "on" : "all");
    return { scope, onFlags, list: scope === "all" ? [...onFlags, ...flags.filter((f) => !state.on[f.id])] : onFlags };
  }

  function scopeToggle(onCount) {
    const { scope } = listed();
    return `<div class="proto-scope" role="group" aria-label="Which points to list">
        <button type="button" data-list-scope="on" aria-pressed="${scope === "on"}">Switched on <em>${onCount}</em></button>
        <button type="button" data-list-scope="all" aria-pressed="${scope === "all"}">All <em>${flags.length}</em></button>
      </div>`;
  }

  function renderPane() {
    if (!tabbed) return;
    const pane = state.tab !== "switches";
    flagsEl.hidden = pane;
    paneEl.hidden = !pane;
    if (!pane) return;
    paneEl.dataset.kind = state.tab;
    if (state.tab === "impact") paneEl.innerHTML = impactPane();
    else if (state.tab === "tracking") paneEl.innerHTML = trackingPane();
    else if (state.tab === "test") paneEl.innerHTML = testPane();
    state.logFresh = false;
    state.hit = null;
  }

  function setTab(id) {
    if (!tabs.some(([t]) => t === id)) return;
    state.tab = id;
    renderPanel();
    if (paneEl) paneEl.scrollTop = 0;
  }

  /* ------------------------------------------------------------- impact */

  /** What it takes to prove an estimate: the low end when it is a lift, else the high end. */
  function proof(im) {
    const p1 = metric.baseline;
    const line = (x) => {
      const n = perArm(p1, p1 + x);
      const w = weeksFor(n, metric.weekly);
      return Number.isFinite(n) ? `${num(n)} people per arm${Number.isFinite(w) ? `, ${plural(w, "week")}` : ""}` : "";
    };
    if (im.low > 0) return { text: `To prove the low end, ${pts(im.low)} pts: ${line(im.low)}.`, weeks: weeksFor(perArm(p1, p1 + im.low), metric.weekly) };
    const start = im.low === 0 ? "The low end is no lift" : "The low end is a loss";
    if (im.high > 0) return { text: `${start}, so no test can prove it. To detect the high end, ${pts(im.high)} pts: ${line(im.high)}.`, weeks: NaN };
    return { text: `${start}, and so is the high end. Watch it as a guardrail, not a goal.`, weeks: NaN };
  }

  /** An estimate the runtime can use: two numbers, low first. */
  const sized = (f) => f.impact && Number.isFinite(f.impact.low) && Number.isFinite(f.impact.high);
  const named = (f) => `<b>${esc(f.id)}</b> ${esc(f.label)}`;

  function impactPane() {
    const m = metric;
    const { onFlags, list } = listed();
    const rows = list
      .map((f) => {
        const im = sized(f) ? f.impact : null;
        const top = `<div class="proto-im-top"><span class="proto-id">${esc(f.id)}</span><b>${esc(f.label)}</b>${im ? `<em>${range(im.low, im.high)}</em>` : ""}</div>`;
        if (!im) return `<div class="proto-im${state.on[f.id] ? " on" : ""}">${top}<p class="proto-im-why">No estimate for this point.</p></div>`;
        return `<div class="proto-im${state.on[f.id] ? " on" : ""}">${top}<p class="proto-im-why">${esc(im.evidence || "")}</p><p class="proto-im-cost">${proof(im).text}</p></div>`;
      })
      .join("");

    // The switched-on points together. With none on, the timing line covers every point.
    const pool = (onFlags.length ? onFlags : flags).filter(sized);
    let sum = "";
    if (onFlags.length && pool.length) {
      const lo = pool.reduce((a, f) => a + f.impact.low, 0);
      const hi = pool.reduce((a, f) => a + f.impact.high, 0);
      const missing = onFlags.length - pool.length;
      sum = `<p class="proto-im-sum">${onFlags.length === 1 ? "This point" : `These ${onFlags.length} points`}, if the effects simply added up, which they rarely do: <b>${range(lo, hi)}</b>, or ${pctOf(m.baseline + lo)} to ${pctOf(m.baseline + hi)} against ${pctOf(m.baseline)} today.${missing ? ` ${plural(missing, "point")} without an estimate ${missing === 1 ? "is" : "are"} left out.` : ""}</p>`;
    } else if (!onFlags.length) {
      sum = `<p class="proto-im-sum">Turn on switches, or pick a preset, to add their estimates up.</p>`;
    }
    const timed = pool.map((f) => ({ f, w: proof(f.impact).weeks })).filter((x) => Number.isFinite(x.w));
    timed.sort((a, b) => a.w - b.w);
    const flat = pool.filter((f) => !(f.impact.low > 0));
    const of = onFlags.length ? "Of these" : "Of all the points";
    let speed = "";
    if (timed.length > 1) {
      const [a, z] = [timed[0], timed[timed.length - 1]];
      speed = `${of}, the fastest to prove at its low end is ${named(a.f)}, in ${plural(a.w, "week")}, and the slowest is ${named(z.f)}, in ${plural(z.w, "week")}.`;
    } else if (timed.length === 1) {
      speed = `${of}, only ${named(timed[0].f)} can be proved at its low end, in ${plural(timed[0].w, "week")}.`;
    } else if (pool.length) {
      speed = `${of}, none can be proved at its low end: each starts at no lift or a loss.`;
    }
    if (flat.length && timed.length) speed += ` ${flat.map((f) => `<b>${esc(f.id)}</b>`).join(", ")} ${flat.length === 1 ? "starts" : "start"} at no lift or a loss, so no test can prove ${flat.length === 1 ? "it" : "them"}.`;

    return `
      <div class="proto-im-metric">
        <b>${esc(m.name || "The metric")}</b>
        <span>${pctOf(m.baseline)}${m.unit ? ` of ${esc(m.unit)}` : ""} today${m.weekly > 0 ? `, about ${num(m.weekly)} a week` : ""}.</span>
        ${m.source ? `<details class="proto-im-src"><summary>Where these two numbers come from</summary><p>${esc(m.source)}</p></details>` : ""}
      </div>
      ${scopeToggle(onFlags.length)}
      ${list.length ? `<div class="proto-im-list">${rows}</div>` : `<p class="proto-pane-empty">No switch is on. Turn one on, pick a preset, or list all the points.</p>`}
      ${sum}
      ${speed ? `<p class="proto-im-speed">${speed}</p>` : ""}
      <p class="proto-fine">Estimates come from the PRD's evidence, not from a test. Test sizes are for a two-sided test at 5% with 80% power and two arms of equal size${m.weekly > 0 ? `, filled at about ${num(m.weekly)} ${esc(m.unit || "people")} a week` : ""}.</p>`;
  }

  /* ----------------------------------------------------------- tracking */

  function shownEvents() {
    return listed().list.flatMap((f) => (f.events || []).map((e) => ({ name: e.name, when: e.when || "", props: e.props || [], point: f.id })));
  }

  function trackingPane() {
    const { onFlags } = listed();
    const evs = shownEvents();
    const plan = evs
      .map(
        (e) => `
        <div class="proto-ev${state.hit === e.name ? " is-hit" : ""}" data-ev-row="${esc(e.name)}">
          <div class="proto-ev-top"><code>${esc(e.name)}</code><span class="proto-id">${esc(e.point)}</span></div>
          <p>${esc(e.when)}</p>
          ${e.props.length ? `<p class="proto-ev-props">${e.props.map((p) => `<code>${esc(p)}</code>`).join(" ")}</p>` : ""}
        </div>`
      )
      .join("");
    const log = state.log
      .map((e, i) => `<li class="${i === 0 && state.logFresh ? "is-new" : ""}"><time>${esc(e.at)}</time><code>${esc(e.name)}</code>${e.point ? `<span class="proto-id">${esc(e.point)}</span>` : ""}</li>`)
      .join("");
    return `
      ${scopeToggle(onFlags.length)}
      <div class="proto-track-plan">
        ${evs.length ? plan : `<p class="proto-pane-empty">${onFlags.length ? "The switched-on points add no events." : "No switch is on. Turn one on, pick a preset, or list all the points."}</p>`}
      </div>
      ${
        evs.length
          ? `<div class="proto-pane-actions">
        <button type="button" class="proto-copy" data-copy-plan="csv">${I.copy}<span>Copy as CSV</span></button>
        <button type="button" class="proto-copy" data-copy-plan="md">${I.copy}<span>Copy as Markdown</span></button>
      </div>`
          : ""
      }
      <div class="proto-log">
        <div class="proto-log-head"><b>Live log</b>${state.log.length ? `<span>${plural(state.log.length, "event")}</span><button type="button" data-log-clear>Clear</button>` : ""}</div>
        ${log ? `<ol>${log}</ol>` : `<p>Click a tracked control in the prototype. Its event lands here, newest first.</p>`}
      </div>`;
  }

  function logEvent(name) {
    const t = new Date();
    const at = [t.getHours(), t.getMinutes(), t.getSeconds()].map((x) => String(x).padStart(2, "0")).join(":");
    state.log.unshift({ name, at, point: pointOf.get(name) || "" });
    if (state.log.length > 60) state.log.length = 60;
    state.logFresh = true;
    state.hit = name;
  }

  function planText(kind) {
    const evs = shownEvents();
    if (kind === "csv") {
      const cell = (s) => (/[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
      return ["event,when,properties,point", ...evs.map((e) => [e.name, e.when, e.props.join("; "), e.point].map((x) => cell(String(x))).join(","))].join("\n") + "\n";
    }
    const cell = (s) => String(s).replaceAll("|", "\\|").replaceAll("\n", " ");
    return [
      `Tracking plan: ${spec.title || "Prototype"}`,
      "",
      "| Event | When it fires | Properties | Point |",
      "|---|---|---|---|",
      ...evs.map((e) => `| \`${cell(e.name)}\` | ${cell(e.when)} | ${e.props.map((p) => `\`${cell(p)}\``).join(", ")} | ${cell(e.point)} |`),
      "",
    ].join("\n");
  }

  /* --------------------------------------------------------------- test */

  /** The switches a test runs with: the ones on now, else the first release, else everything. */
  function testSwitches() {
    const onNow = ids.filter((id) => state.on[id]);
    if (onNow.length) return { on: onNow, lead: "The test uses the switches that are on now" };
    const first = presets.find((p) => p.id === "first");
    if (first) return { on: first.on === "all" ? ids : first.on, lead: `No switch is on, so the test uses the ${first.label} preset` };
    return { on: ids, lead: "No switch is on, so the test uses every switch" };
  }

  const doneWhen = (t) => `${screenName(t.done.screen)}${t.done.sheet ? `, with the ${t.done.sheet} ${frame === "desktop" ? "dialog" : "sheet"} open` : ""}`;
  const edgeLabel = (id) => (id ? edgeOf(id)?.label || id : "Usual case");

  function summary() {
    return tasks.map((task) => {
      const runs = state.people.map((p) => p.results.find((r) => r.id === task.id)).filter(Boolean);
      const ok = runs.filter((r) => r.ok);
      return { task, n: runs.length, ok: ok.length, time: median(ok.map((r) => r.ms)), taps: median(runs.map((r) => r.taps)) };
    });
  }

  function testPane() {
    const sw = testSwitches();
    const last = state.people[state.people.length - 1];
    const many = state.people.length > 1;
    const mixed = new Set(state.people.map((p) => `${p.on.join(",")}|${p.edge || ""}`)).size > 1;
    const result = (r) =>
      r.ok ? `<span class="proto-ok">Done</span> ${clock(r.ms)}, ${plural(r.taps, "tap")}` : `<span class="proto-stuck">Stuck</span> after ${clock(r.ms)}, ${plural(r.taps, "tap")}`;
    return `
      <p class="proto-test-lead">Hand the prototype to one person and read each task aloud. The panel and the pins hide while they work. Each task starts on ${esc(screenName(spec.start || Object.keys(spec.screens)[0]))} and ends by itself when they reach the screen it names.</p>
      <ol class="proto-tasks">
        ${tasks.map((t) => `<li><span class="proto-id">${esc(t.id)}</span><div><b>${esc(t.ask || "")}</b><small>Ends on ${esc(doneWhen(t))}</small></div></li>`).join("")}
      </ol>
      <p class="proto-test-on">${esc(sw.lead)}: ${esc(sw.on.join(", ") || "none")}. State: ${esc(edgeLabel(state.edge))}.</p>
      <div class="proto-pane-actions">
        <button type="button" class="proto-mode" data-test-start>${I.tour}<span>${state.people.length ? "Add another person" : "Run a test with one person"}</span></button>
      </div>
      <p class="proto-fine">Several small rounds teach more than one big one. Nielsen Norman Group explains why in <a href="${NNG}" target="_blank" rel="noopener">${NNG_TITLE}</a>.</p>
      ${
        last
          ? `<div class="proto-results">
        <h3>Person ${last.n}${mixed ? ` <small>${esc(last.on.join(", ") || "no switches")} · ${esc(edgeLabel(last.edge))}</small>` : ""}</h3>
        <ul>${last.results.map((r) => `<li><span class="proto-id">${esc(r.id)}</span><span>${result(r)}</span></li>`).join("")}</ul>
        ${
          many
            ? `<h3>Across ${plural(state.people.length, "person", "people")}</h3>
        <ul>${summary()
          .map(
            (s) =>
              `<li><span class="proto-id">${esc(s.task.id)}</span><span><b>${s.ok} of ${s.n}</b> succeeded (${s.n ? Math.round((100 * s.ok) / s.n) : 0}%)${s.ok ? `, median ${clock(s.time)}` : ""}, median ${plural(Math.round(s.taps), "tap")}</span></li>`
          )
          .join("")}</ul>
        <p class="proto-fine">Median times count only the people who finished the task.${mixed ? " Not everyone had the same switches or state: the copy says who had which." : ""}</p>`
            : ""
        }
        <div class="proto-pane-actions">
          <button type="button" class="proto-copy" data-copy-results>${I.copy}<span>Copy the results</span></button>
          <button type="button" class="proto-copy" data-test-clear>Clear</button>
        </div>
        <p class="proto-fine">Results stay in this tab until it closes. Copy them before you leave.</p>
      </div>`
          : ""
      }`;
  }

  function resultsText() {
    const where = opts.hash && typeof location !== "undefined" ? location.href.split("#")[0] : "";
    const cell = (s) => String(s).replaceAll("|", "\\|");
    const res = (r) => (r ? `${r.ok ? "done" : "stuck"}, ${clock(r.ms)}, ${plural(r.taps, "tap")}` : "not run");
    const lines = [
      `Usability test: ${spec.title || "Prototype"}`,
      "",
      `${plural(state.people.length, "person", "people")}, one at a time.`,
      "",
      "| Task | What they were asked | Succeeded | Median time to succeed | Median taps |",
      "|---|---|---|---|---|",
      ...summary().map((s) => `| ${cell(s.task.id)} | ${cell(s.task.ask || "")} | ${s.ok} of ${s.n} | ${s.ok ? clock(s.time) : "nobody finished"} | ${Number.isFinite(s.taps) ? Math.round(s.taps) : ""} |`),
      "",
      `| Person | Switches | State | ${tasks.map((t) => cell(t.id)).join(" | ")} |`,
      `|---|---|---|${tasks.map(() => "---").join("|")}|`,
      ...state.people.map((p) => `| ${p.n} | ${cell(p.on.join(", ") || "none")} | ${cell(edgeLabel(p.edge))} | ${tasks.map((t) => res(p.results.find((r) => r.id === t.id))).join(" | ")} |`),
      "",
      "Median times count only the people who finished the task.",
      `Several small rounds teach more than one big one: Nielsen Norman Group, "${NNG_TITLE}", ${NNG}`,
      ...(where ? ["", `The prototype: ${where}`] : []),
      "",
    ];
    return lines.join("\n");
  }

  function startTest() {
    if (!tasks.length || state.test) return;
    if (state.tour >= 0) endTour();
    const sw = testSwitches();
    state.test = { i: 0, phase: "ready", taps: 0, t0: 0, results: [], on: [...sw.on], edge: state.edge, before: { on: { ...state.on }, stack: [...state.stack] } };
    for (const id of ids) state.on[id] = sw.on.includes(id);
    state.compare = false;
    root.classList.add("is-testing");
    prepareTask();
  }

  function prepareTask() {
    const t = state.test;
    const start = spec.start || Object.keys(spec.screens)[0];
    state.stack = [...(spec.paths?.[start] || [start])];
    replaceData(seed());
    state.lastOn = null;
    state.spot = null;
    state.focus = null;
    closeSheet();
    toastEl.classList.remove("on");
    t.phase = "ready";
    t.taps = 0;
    render();
    renderTestCard();
  }

  function goTask() {
    const t = state.test;
    if (!t || t.phase !== "ready") return;
    t.phase = "running";
    t.taps = 0;
    t.t0 = now();
    renderTestCard();
    clearInterval(testTimer);
    testTimer = setInterval(() => {
      const el = testEl?.querySelector("[data-test-clock]");
      if (el && state.test?.phase === "running") el.textContent = clock(now() - state.test.t0);
    }, 250);
  }

  function finishTask(ok) {
    const t = state.test;
    if (!t || t.phase !== "running") return;
    clearInterval(testTimer);
    const task = tasks[t.i];
    t.results.push({ id: task.id, ok, ms: now() - t.t0, taps: t.taps });
    t.phase = "done";
    renderTestCard();
  }

  /** A task is done when its screen is showing, with its sheet open if it names one. */
  function checkTask() {
    const t = state.test;
    if (!t || t.phase !== "running") return;
    const task = tasks[t.i];
    if (cur() !== task.done.screen) return;
    if (task.done.sheet && state.sheet?.name !== task.done.sheet) return;
    finishTask(true);
  }

  function nextTask() {
    const t = state.test;
    if (!t) return;
    if (t.i + 1 < tasks.length) {
      t.i++;
      prepareTask();
    } else endTest(true);
  }

  /** Leave the participant's view. A finished run is kept; an abandoned one is not. */
  function endTest(keep) {
    const t = state.test;
    if (!t) return;
    clearInterval(testTimer);
    if (keep) state.people.push({ n: state.people.length + 1, on: t.on, edge: t.edge, results: t.results });
    state.test = null;
    root.classList.remove("is-testing", "is-test-wait");
    if (testEl) testEl.hidden = true;
    for (const id of ids) state.on[id] = !!t.before.on[id];
    state.stack = t.before.stack;
    replaceData(seed());
    closeSheet();
    if (tabbed) state.tab = "test";
    render();
    fit();
    // Open on this person's results: inside the panel beside the device, or down the page when narrow.
    const res = paneEl?.querySelector(".proto-results");
    if (res && layout === "strip") res.scrollIntoView({ block: "start" });
    else if (res) paneEl.scrollTop += res.getBoundingClientRect().top - paneEl.getBoundingClientRect().top - 8;
  }

  function renderTestCard() {
    const t = state.test;
    if (!testEl || !t) return;
    const task = tasks[t.i];
    const last = t.i === tasks.length - 1;
    const r = t.results[t.results.length - 1];
    root.classList.toggle("is-test-wait", t.phase !== "running");
    testEl.hidden = false;
    testEl.innerHTML = `
      <div class="proto-test-top">
        <span>Task ${t.i + 1} of ${tasks.length}</span>
        ${t.phase === "running" ? `<b data-test-clock>${clock(now() - t.t0)}</b>` : t.phase === "done" ? `<b>${r.ok ? `Done in ${clock(r.ms)}` : "Noted"}</b>` : ""}
        <button type="button" class="proto-tour-x" data-test-end title="End the test. This person's tasks so far are not kept." aria-label="End the test">${I.no}</button>
      </div>
      <p>${esc(task.ask || "")}</p>
      <div class="proto-tour-nav">
        ${
          t.phase === "ready"
            ? `<button type="button" class="is-next" data-test-go>Start</button><small>Read the task, then press Start.</small>`
            : t.phase === "running"
              ? `<button type="button" data-test-stuck>I'm stuck</button>`
              : `<button type="button" class="is-next" data-test-next>${last ? "See the results" : "Next task"}</button><small>${r.ok ? "Thank you. That one is done." : "Thank you. That helps as much as a success."}</small>`
        }
      </div>`;
    fit();
  }

  /* ------------------------------------------------------------- screens */

  function renderScreen(target, c) {
    const name = cur();
    target.innerHTML = spec.screens[name].render(c);
    target.dataset.screen = name;
  }

  function render({ keepScroll = false } = {}) {
    const name = cur();
    const old = view.querySelector(".p-scroll");
    const top = keepScroll && old ? old.scrollTop : 0;
    renderScreen(view, ctx);
    const next = view.querySelector(".p-scroll");
    if (next && top) next.scrollTop = top;
    if (state.compare) {
      renderScreen(before, ctxToday);
      const b = before.querySelector(".p-scroll");
      if (b && top) b.scrollTop = top;
    } else before.innerHTML = "";
    if (frame === "desktop") {
      const s = spec.screens[name];
      const url = typeof s.url === "function" ? s.url(ctx) : s.url || spec.url || "";
      $("[data-url]").textContent = url;
      $("[data-who]").textContent = s.who || spec.who || "";
    }
    root.classList.toggle("pins", state.pins);
    root.classList.toggle("is-compare", state.compare);
    splitEl.hidden = !state.compare;
    $("[data-compare]").setAttribute("aria-pressed", String(state.compare));
    screenEl.style.setProperty("--split", String(state.split));
    renderPanel();
    spot();
    if (opts.hash && !state.test) writeHash();
    listeners.forEach((fn) => fn(api.snapshot()));
    checkTask();
  }

  /** Ring the element a tour step or a pin points at. */
  function spot() {
    view.querySelectorAll(".is-spot").forEach((el) => el.classList.remove("is-spot"));
    if (!state.spot) return;
    let el = null;
    try {
      el = view.querySelector(state.spot) || sheetCard.querySelector(state.spot);
    } catch {
      el = null;
    }
    if (el) {
      el.classList.add("is-spot");
      scrollWithin(view.querySelector(".p-scroll"), el);
    }
  }

  function setFlags(next, { announce = null } = {}) {
    for (const id of ids) state.on[id] = !!next[id];
    state.lastOn = announce;
    render({ keepScroll: true });
  }

  function toggle(id, on = !state.on[id]) {
    if (!flagOf(id)) return;
    state.on[id] = on;
    state.lastOn = on ? id : null;
    state.focus = id;
    state.spot = null;
    // Show the change: jump to the first screen the switch touches.
    const f = flagOf(id);
    if (on && f?.screens?.length && !f.screens.includes(cur()) && opts.follow !== false) {
      state.stack = [...(spec.paths?.[f.screens[0]] || [f.screens[0]])];
      closeSheet();
    }
    render({ keepScroll: true });
    if (on) scrollWithin(view.querySelector(".p-scroll"), view.querySelector(`[data-flag="${CSS.escape(id)}"]`));
    scrollWithin(flagsEl, flagsEl.querySelector(`[data-flag-row="${CSS.escape(id)}"]`));
  }

  function go(name) {
    if (!spec.screens[name]) return;
    state.stack.push(name);
    state.lastOn = null;
    closeSheet();
    render();
  }

  function back() {
    if (state.stack.length > 1) state.stack.pop();
    state.lastOn = null;
    closeSheet();
    render();
  }

  function jump(name) {
    if (!spec.screens[name]) return;
    state.stack = [...(spec.paths?.[name] || [name])];
    state.lastOn = null;
    closeSheet();
    render();
  }

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("on");
    clearTimeout(toastTimer);
    if (!opts.instant) toastTimer = setTimeout(() => toastEl.classList.remove("on"), 2600);
  }

  function openSheet(name, k) {
    const fn = spec.sheets?.[name];
    if (!fn) return;
    state.sheet = { name, k };
    sheetCard.innerHTML = `<i class="proto-grab"></i>${fn(ctx, k)}`;
    sheetCard.dataset.sheetName = name;
    sheetEl.hidden = false;
    checkTask();
  }

  function closeSheet() {
    state.sheet = null;
    sheetEl.hidden = true;
  }

  function focusFlag(id) {
    state.focus = state.focus === id && layout === "side" ? null : id;
    if (tabbed && state.tab !== "switches") state.tab = "switches";
    renderPanel();
    scrollWithin(flagsEl, flagsEl.querySelector(`[data-flag-row="${CSS.escape(id)}"]`));
  }

  function setCompare(on, x = state.split) {
    state.compare = !!on;
    state.split = Math.max(0.04, Math.min(0.96, x));
    if (state.compare) closeSheet();
    render({ keepScroll: true });
  }

  /* ----------------------------------------------------------- the tour */

  /** The whole state a tour step stands for: every step before it, applied in order. */
  function tourState(i) {
    const s = { screen: spec.start || Object.keys(spec.screens)[0], on: {}, data: {}, sheet: null, focus: null, spot: null, say: "" };
    for (let k = 0; k <= i && k < tour.length; k++) {
      const step = tour[k];
      if (step.preset) {
        const p = presets.find((x) => x.id === step.preset);
        const want = p ? (p.on === "all" ? ids : p.on) : [];
        s.on = Object.fromEntries(want.map((id) => [id, true]));
      }
      if (step.flag) s.on[step.flag] = true;
      if (step.off) delete s.on[step.off];
      if (step.screen) s.screen = step.screen;
      if (step.set) Object.assign(s.data, step.set);
      if ("sheet" in step) s.sheet = step.sheet;
      else if (step.screen) s.sheet = null;
      s.focus = step.flag || step.off || (k === i ? null : s.focus);
      s.spot = k === i ? step.spot || (step.flag ? `[data-flag="${step.flag}"]` : null) : null;
      s.announce = k === i ? step.flag || null : null;
      s.say = step.say || "";
    }
    return s;
  }

  function showTour(i) {
    if (!tour.length || state.test) return;
    state.tour = Math.max(0, Math.min(tour.length - 1, i));
    state.compare = false;
    // The tour was written for the usual data.
    state.edge = null;
    if (tabbed) state.tab = "switches";
    api.apply(tourState(state.tour));
    const step = tour[state.tour];
    const f = flagOf(step.flag);
    tourEl.hidden = false;
    tourEl.innerHTML = `
      <div class="proto-tour-dots" aria-hidden="true">${tour.map((_, k) => `<i class="${k === state.tour ? "on" : k < state.tour ? "done" : ""}"></i>`).join("")}</div>
      <p>${f ? `<span class="proto-id">${esc(f.id)}</span>` : ""}${esc(step.say || f?.note || "")}</p>
      <div class="proto-tour-nav">
        <button type="button" data-tour-go="-1"${state.tour === 0 ? " disabled" : ""}>Back</button>
        ${state.tour < tour.length - 1 ? `<button type="button" class="is-next" data-tour-go="1">Next <kbd>→</kbd></button>` : `<button type="button" class="is-next" data-tour-end>Done</button>`}
        <button type="button" class="proto-tour-x" data-tour-end aria-label="Leave the tour">${I.no}</button>
      </div>`;
    root.classList.add("is-touring");
  }

  function endTour() {
    state.tour = -1;
    state.spot = null;
    tourEl.hidden = true;
    root.classList.remove("is-touring");
    spot();
  }

  /* ---------------------------------------------------------- the review */

  function reviewText() {
    const where = opts.hash && typeof location !== "undefined" ? location.href : "";
    const line = (f) => `- ${f.id} ${f.label}`;
    const pick = (v) => flags.filter((f) => state.review[f.id] === v);
    const open = flags.filter((f) => !state.review[f.id]);
    const block = (title, list) => (list.length ? `\n${title}\n${list.map(line).join("\n")}\n` : "");
    return `Review: ${spec.title || "Prototype"}\n${block("Approve", pick("yes"))}${block("Hold", pick("hold"))}${block("Cut", pick("no"))}${block("Not decided", open)}${where ? `\nThe prototype, in the state I reviewed: ${where}\n` : ""}`;
  }

  async function copyText(text, button, label) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      root.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const span = button?.querySelector("span");
    if (span) {
      span.textContent = "Copied";
      setTimeout(() => (span.textContent = label), 1500);
    }
  }

  /* -------------------------------------------------------------- events */

  function onClick(ev) {
    const t = ev.target.closest(
      "[data-pin],[data-toggle],[data-verdict],[data-focus],[data-preset],[data-compare],[data-tour-start],[data-tour-go],[data-tour-end],[data-copy-review],[data-panel-tab],[data-list-scope],[data-copy-plan],[data-log-clear],[data-test-start],[data-test-go],[data-test-stuck],[data-test-next],[data-test-end],[data-copy-results],[data-test-clear],[data-jump],[data-go],[data-back],[data-act],[data-sheet-open],[data-toast-text],[data-close]"
    );
    if (!t || !root.contains(t)) return;
    const d = t.dataset;
    if ("pin" in d) {
      state.focus = null;
      return focusFlag(d.pin);
    }
    if ("toggle" in d) return toggle(d.toggle);
    if ("verdict" in d) {
      const [id, v] = d.verdict.split(":");
      if (state.review[id] === v) delete state.review[id];
      else state.review[id] = v;
      renderPanel();
      if (opts.hash) writeHash();
      return;
    }
    if ("focus" in d) return focusFlag(d.focus);
    if ("preset" in d) {
      const p = presets.find((x) => x.id === d.preset);
      const want = p.on === "all" ? ids : p.on;
      return setFlags(Object.fromEntries(ids.map((id) => [id, want.includes(id)])));
    }
    if ("compare" in d) return setCompare(!state.compare);
    if ("tourStart" in d) return showTour(0);
    if ("tourGo" in d) return showTour(state.tour + Number(d.tourGo));
    if ("tourEnd" in d) return endTour();
    if ("copyReview" in d) return copyText(reviewText(), t, "Copy the review");
    if ("panelTab" in d) return setTab(d.panelTab);
    if ("listScope" in d) {
      state.scope = d.listScope;
      return renderPane();
    }
    if ("copyPlan" in d) return copyText(planText(d.copyPlan), t, d.copyPlan === "csv" ? "Copy as CSV" : "Copy as Markdown");
    if ("logClear" in d) {
      state.log = [];
      renderTabs();
      return renderPane();
    }
    if ("testStart" in d) return startTest();
    if ("testGo" in d) return goTask();
    if ("testStuck" in d) return finishTask(false);
    if ("testNext" in d) return nextTask();
    if ("testEnd" in d) return endTest(false);
    if ("copyResults" in d) return copyText(resultsText(), t, "Copy the results");
    if ("testClear" in d) {
      state.people = [];
      renderTabs();
      return renderPane();
    }
    if ("jump" in d) return jump(d.jump);
    if ("go" in d) return go(d.go);
    if ("back" in d) return back();
    if ("close" in d) return closeSheet();
    if ("sheetOpen" in d) return openSheet(d.sheetOpen, d.k);
    if ("toastText" in d) return toast(d.toastText);
    if ("act" in d) {
      const res = spec.actions?.[d.act]?.(ctx, d.k, api);
      state.lastOn = null;
      state.spot = null;
      if (res?.toast) toast(res.toast);
      if (res?.go) return go(res.go);
      if (res?.jump) return jump(res.jump);
      if (res?.close) closeSheet();
      render({ keepScroll: true });
      if (res?.sheet) openSheet(res.sheet, res.k);
      else if (state.sheet && !res?.close) openSheet(state.sheet.name, state.sheet.k);
    }
  }

  root.addEventListener(
    "click",
    (ev) => {
      const inDevice = screenEl.contains(ev.target);
      if (state.test?.phase === "running" && inDevice) state.test.taps++;
      const tracked = tracking && inDevice ? ev.target.closest("[data-event]") : null;
      if (tracked && screenEl.contains(tracked)) logEvent(tracked.dataset.event);
      onClick(ev);
      // A click that drew nothing still has to show its event in the log.
      if (state.logFresh) {
        renderTabs();
        renderPane();
      }
      state.logFresh = false;
      state.hit = null;
    },
    { signal: off.signal }
  );

  $("[data-pins]").addEventListener("change", (ev) => {
    state.pins = ev.target.checked;
    root.classList.toggle("pins", state.pins);
  });
  edgeEl?.addEventListener("change", (ev) => setEdge(ev.target.value), { signal: off.signal });

  // The comparison divider: drag it, or use the arrow keys.
  const moveSplit = (ev) => {
    const r = screenEl.getBoundingClientRect();
    state.split = Math.max(0.04, Math.min(0.96, (ev.clientX - r.left) / Math.max(1, r.width)));
    screenEl.style.setProperty("--split", String(state.split));
  };
  splitEl.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    splitEl.setPointerCapture(ev.pointerId);
    splitEl.classList.add("is-drag");
    moveSplit(ev);
    const stop = () => {
      splitEl.classList.remove("is-drag");
      splitEl.removeEventListener("pointermove", moveSplit);
      splitEl.removeEventListener("pointerup", stop);
      splitEl.removeEventListener("pointercancel", stop);
    };
    splitEl.addEventListener("pointermove", moveSplit);
    splitEl.addEventListener("pointerup", stop);
    splitEl.addEventListener("pointercancel", stop);
  });
  // The two halves scroll as one.
  view.addEventListener(
    "scroll",
    (ev) => {
      if (!state.compare || !ev.target.classList?.contains("p-scroll")) return;
      const b = before.querySelector(".p-scroll");
      if (b) b.scrollTop = ev.target.scrollTop;
    },
    true
  );
  screenEl.addEventListener(
    "wheel",
    (ev) => {
      if (!state.compare) return;
      const a = view.querySelector(".p-scroll");
      if (a && !view.contains(ev.target)) a.scrollTop += ev.deltaY;
    },
    { passive: true }
  );

  function onKey(ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.closest?.("input, textarea, select, [contenteditable]")) return;
    // While someone is being tested, the keys are theirs, not the reviewer's.
    if (state.test) return;
    const k = ev.key;
    if (k === "Escape") {
      if (state.tour >= 0) return endTour();
      if (state.sheet) return closeSheet();
      if (state.compare) return setCompare(false);
      return;
    }
    if (state.tour >= 0 && (k === "ArrowRight" || k === "ArrowLeft")) {
      ev.preventDefault();
      return showTour(state.tour + (k === "ArrowRight" ? 1 : -1));
    }
    if (state.compare && (k === "ArrowRight" || k === "ArrowLeft")) {
      ev.preventDefault();
      return setCompare(true, state.split + (k === "ArrowRight" ? 0.05 : -0.05));
    }
    if (/^[1-9]$/.test(k) && ids[Number(k) - 1]) return toggle(ids[Number(k) - 1]);
    if (k === "0") return setFlags({});
    if (k === "c" || k === "C") return setCompare(!state.compare);
    if ((k === "t" || k === "T") && tour.length) return state.tour >= 0 ? endTour() : showTour(0);
    if (k === "p" || k === "P") return api.setPins(!state.pins);
  }
  (opts.keys === "page" ? document : root).addEventListener("keydown", onKey, { signal: off.signal });

  /* -------------------------------------------------------------- layout */

  // The device is drawn at a fixed size and scaled to fit, so its type never reflows.
  function fit() {
    const w = root.clientWidth;
    if (!w) return;
    // Side by side when there is room for the device at a readable size, else stacked.
    const need = frame === "desktop" ? 1120 : 700;
    const next = opts.layout && opts.layout !== "auto" ? opts.layout : w >= need ? "side" : "strip";
    if (next !== layout) {
      layout = next;
      root.dataset.layout = layout;
      renderPanel();
    }
    // In a test the task card sits under the device, so the device leaves it room.
    const reserve = state.test && testEl && !testEl.hidden ? testEl.offsetHeight + 12 : 0;
    wrap.style.setProperty("--test-h", `${reserve}px`);
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const k = Math.min(r.width / size.w, Math.max(40, r.height - reserve) / size.h, opts.maxScale || (frame === "desktop" ? 1 : 1.25));
    device.style.width = `${(size.w * k).toFixed(1)}px`;
    device.style.height = `${(size.h * k).toFixed(1)}px`;
    phone.style.transform = `scale(${k.toFixed(4)})`;
  }
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
  ro?.observe(root);
  ro?.observe(wrap);

  /* ---------------------------------------------------------- the address */

  function writeHash() {
    const on = ids.filter((id) => state.on[id]);
    const parts = [];
    if (on.length) parts.push(`on=${on.join(",")}`);
    for (const [v] of VERDICTS) {
      const list = ids.filter((id) => state.review[id] === v);
      if (list.length) parts.push(`${v}=${list.join(",")}`);
    }
    if (state.compare) parts.push("compare=1");
    if (state.edge) parts.push(`state=${encodeURIComponent(state.edge)}`);
    const h = `#${cur()}${parts.length ? `?${parts.join("&")}` : ""}`;
    try {
      history.replaceState(null, "", h);
    } catch {
      /* file:// in some browsers */
    }
  }

  function readHash() {
    const m = /^#([\w-]+)(?:\?(.*))?/.exec(location.hash || "");
    if (!m) return false;
    if (spec.screens[m[1]]) state.stack = [...(spec.paths?.[m[1]] || [m[1]])];
    const q = new URLSearchParams(m[2] || "");
    const want = (q.get("on") || "").split(",");
    for (const id of ids) state.on[id] = want.includes(id);
    state.review = {};
    for (const [v] of VERDICTS) for (const id of (q.get(v) || "").split(",")) if (ids.includes(id)) state.review[id] = v;
    state.compare = q.get("compare") === "1";
    const edge = edgeOf(q.get("state"))?.id || null;
    if (edge !== state.edge) {
      state.edge = edge;
      replaceData(seed());
    }
    return true;
  }

  const api = {
    root,
    spec,
    options: opts,
    frame,
    tour,
    toggle,
    setFlags,
    go,
    back,
    jump,
    toast,
    openSheet,
    closeSheet,
    focusFlag,
    setCompare,
    showTour,
    endTour,
    tourState,
    reviewText,
    setTab,
    setEdge,
    startTest,
    endTest: () => endTest(false),
    planText,
    resultsText,
    render,
    fit,
    setPins(on) {
      state.pins = on;
      $("[data-pins]").checked = on;
      root.classList.toggle("pins", on);
    },
    /**
     * Put the prototype in an exact state. Used by the replay and the tour,
     * which must be able to go to any step from any other.
     * `data` is laid over the spec's starting state, so a step can say
     * "the link has been copied" without replaying the clicks before it.
     */
    apply({ screen, on = {}, focus = null, announce = null, sheet = null, data = null, spot: ring = null, compare = false, split = 0.5, toast: text = "" } = {}) {
      if (screen) state.stack = [...(spec.paths?.[screen] || [screen])];
      for (const id of ids) state.on[id] = !!on[id];
      state.focus = focus;
      state.lastOn = announce;
      state.spot = ring;
      state.compare = !!compare;
      state.split = split;
      if (data) replaceData(Object.assign(seed(), data));
      closeSheet();
      render();
      if (sheet) {
        openSheet(sheet.name, sheet.k);
        spot();
      }
      if (text) toast(text);
      else toastEl.classList.remove("on");
      if (announce) scrollWithin(view.querySelector(".p-scroll"), view.querySelector(`[data-flag="${CSS.escape(announce)}"]`));
      if (focus) scrollWithin(flagsEl, flagsEl.querySelector(`[data-flag-row="${CSS.escape(focus)}"]`));
    },
    reset() {
      replaceData(seed());
      state.spot = null;
      toastEl.classList.remove("on");
    },
    snapshot: () => ({ screen: cur(), on: { ...state.on }, focus: state.focus, compare: state.compare, review: { ...state.review }, edge: state.edge, tab: state.tab }),
    onChange: (fn) => listeners.push(fn),
    destroy() {
      off.abort();
      ro?.disconnect();
      clearTimeout(toastTimer);
      clearInterval(testTimer);
    },
    el: {
      switch: (id) => flagsEl.querySelector(`[data-toggle="${CSS.escape(id)}"]`),
      row: (id) => flagsEl.querySelector(`[data-flag-row="${CSS.escape(id)}"]`),
      view,
      phone,
      device,
      screen: screenEl,
      split: splitEl,
      panel: panelEl,
      compare: $("[data-compare]"),
      find: (sel) => {
        try {
          return (state.sheet && sheetCard.querySelector(sel)) || view.querySelector(sel);
        } catch {
          return null;
        }
      },
    },
  };

  if (opts.hash) {
    readHash();
    addEventListener("hashchange", () => readHash() && render(), { signal: off.signal });
  }
  fit();
  if (!layout) {
    layout = opts.layout && opts.layout !== "auto" ? opts.layout : "side";
    root.dataset.layout = layout;
  }
  render();
  return api;
}

export const PHONE = SIZE.phone;
export const DEVICE = SIZE;

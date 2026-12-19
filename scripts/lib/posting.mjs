// scripts/lib/posting.mjs
//
// What the next posting session posts, decided once, from content/schedule.json.
//
// James chose the order on 19 Dec 2026, when 41 LinkedIn rows and 28 X rows
// were due at once and the old procedure ("every due row, oldest first") would
// have posted all of them in one sitting, starting with August. His answer:
// the handbook launch first, in its planned order, then the weekly issues,
// then digests while they are fresh; at most one LinkedIn post and two X
// posts a session; everything dated before November waits for him.
//
// The rule lives in schedule.json's `posting` block. This module is the only
// code that reads it. The dashboard's "This session" panel (site/src/dashboard)
// and the API publisher (scripts/publish) both call it, so the browser session
// and the X cron cannot disagree about what goes next. No node imports here:
// the dashboard bundles this file for the browser.

const DAY_MS = 86_400_000;

/** A row's slot as a Date, in Singapore time like the rest of the schedule. */
export function rowTime(e) {
  return new Date(`${e.date}T${e.time || "08:30"}:00+08:00`);
}

/** The policy with its defaults filled in, so callers never guess. */
export function postingPolicy(schedule) {
  const p = schedule?.posting || {};
  const lanes = (p.lanes || []).map((l) => ({ order: "date", ...l }));
  lanes.push({ id: "other", label: "Everything else", order: "date" });
  return {
    perSession: { linkedin: 1, x: 2, site: 1, ...(p.perSession || {}) },
    parkedBefore: p.parkedBefore || null,
    lanes,
  };
}

/** The lane a row belongs to: the first whose assetPrefix matches, else "other". */
export function laneOf(policy, e) {
  const asset = String(e.asset || "");
  return (
    policy.lanes.find((l) => l.assetPrefix && asset.startsWith(l.assetPrefix)) ||
    policy.lanes[policy.lanes.length - 1]
  );
}

/**
 * Split the due rows into what this session posts and why everything else waits.
 *
 *   session  rows to post now, in order; at most perSession[channel] each
 *   waiting  due and postable, but over this session's cap
 *   stale    a lane with staleAfterDays, and older than that (never posted)
 *   parked   dated before parkedBefore: waits for James to re-date or drop it
 *   held     the caller's `held(row)` gave a reason (gate failure, no file)
 *
 * Only rows whose status is ready or scheduled and whose slot has arrived are
 * considered. A row marked published is done and never comes back.
 */
export function postingPlan(schedule, { now = new Date(), held = () => null } = {}) {
  const policy = postingPolicy(schedule);
  const out = { session: [], waiting: [], stale: [], parked: [], held: [], policy };
  const ranked = [];

  for (const e of schedule.entries || []) {
    if (!["ready", "scheduled"].includes(e.status)) continue;
    const when = rowTime(e);
    if (when > now) continue;
    if (policy.parkedBefore && e.date < policy.parkedBefore) {
      out.parked.push(e);
      continue;
    }
    const lane = laneOf(policy, e);
    if (lane.staleAfterDays != null && now - when > lane.staleAfterDays * DAY_MS) {
      out.stale.push({ ...e, lane: lane.id });
      continue;
    }
    const why = held(e);
    if (why) {
      out.held.push({ ...e, lane: lane.id, why });
      continue;
    }
    ranked.push({ e, lane, when });
  }

  const laneRank = (id) => policy.lanes.findIndex((l) => l.id === id);
  ranked.sort(
    (a, b) =>
      laneRank(a.lane.id) - laneRank(b.lane.id) ||
      (a.lane.order === "newest" ? b.when - a.when : a.when - b.when) ||
      String(a.e.id).localeCompare(String(b.e.id))
  );

  const used = {};
  for (const { e, lane } of ranked) {
    const cap = policy.perSession[e.channel] ?? 1;
    const row = { ...e, lane: lane.id };
    if ((used[e.channel] || 0) < cap) {
      out.session.push(row);
      used[e.channel] = (used[e.channel] || 0) + 1;
    } else {
      out.waiting.push(row);
    }
  }
  return out;
}

/**
 * The API publisher's version of the same rule. It works on content items
 * (publishAt and platforms in frontmatter), not schedule rows: items dated
 * before parkedBefore wait for James, and one run posts at most perSession.x
 * items, oldest first, so arming the X keys cannot empty the backlog at once.
 */
export function publisherQueue(items, schedule) {
  const policy = postingPolicy(schedule);
  const cutoff = policy.parkedBefore ? new Date(`${policy.parkedBefore}T00:00:00+08:00`) : null;
  const sorted = [...items].sort((a, b) => new Date(a.publishAt) - new Date(b.publishAt));
  const parked = cutoff ? sorted.filter((i) => new Date(i.publishAt) < cutoff) : [];
  const open = sorted.filter((i) => !parked.includes(i));
  const cap = policy.perSession.x;
  return { queue: open.slice(0, cap), waiting: open.slice(cap), parked };
}

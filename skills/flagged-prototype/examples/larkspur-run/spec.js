// Larkspur, share by link. One switch per PRD point.

const URL_PROJECT = "app.larkspur.example/projects/q3-roadmap";

const ITEMS = [
  ["Customer interviews", "You", "12 Jun"],
  ["Scope review", "You", "19 Jun"],
  ["Draft plan", "You", "26 Jun"],
];

const slots = `<span class="d-slot">price</span> a month, from <span class="d-slot">start</span>`;

function shareButton(ctx) {
  return ctx.on("1.1")
    ? `<span class="has-pin" ${ctx.flag("1.1")}>${ctx.pin("1.1")}<button class="d-btn" data-sheet-open="share" data-cta="share">Share</button></span>`
    : "";
}

function previewButton(ctx) {
  return ctx.on("1.2")
    ? `<span class="has-pin" ${ctx.flag("1.2")}>${ctx.pin("1.2")}<button class="d-btn ghost" data-go="preview" data-cta="preview">Preview as guest</button></span>`
    : "";
}

function shell(ctx, active, crumb, body) {
  const nav = (label, on, attrs) =>
    `<button class="d-nav${on ? " on" : ""}" ${attrs}>${label}</button>`;
  return `
    <div class="d-app">
      <aside class="d-side">
        <div class="d-brand">Larkspur</div>
        ${nav("Home", active === "home", 'data-go="home"')}
        ${nav("Projects", active === "project", 'data-go="project"')}
        ${nav("Docs", false, 'data-toast-text="Opens the docs list."')}
        ${nav("Settings", active === "members", 'data-go="members"')}
      </aside>
      <div class="d-main">
        <div class="d-top">
          <div class="d-crumbs">${crumb}</div>
          <span class="d-spacer"></span>
          ${previewButton(ctx)}
          ${shareButton(ctx)}
        </div>
        <div class="p-scroll d-body">${body}</div>
      </div>
    </div>`;
}

function table(rows) {
  return `<div class="d-table" style="--cols: 2fr 1fr 1fr">
    <div class="d-tr head"><span>Item</span><span>Owner</span><span>Due</span></div>
    ${rows.map((r) => `<div class="d-tr"><span>${r[0]}</span><span>${r[1]}</span><span>${r[2]}</span></div>`).join("")}
  </div>`;
}

function projectBody(ctx) {
  const ask = ctx.on("3.1")
    ? `<div class="d-banner has-pin" ${ctx.flag("3.1")}>${ctx.pin("3.1")}<b>Kemal asked to edit this page</b> It needs your answer.
         <button class="d-btn sm" data-sheet-open="approve" data-cta="review-ask">Review request</button></div>`
    : "";
  const card = ctx.on("2.1")
    ? `<div class="d-card has-pin" ${ctx.flag("2.1")}>${ctx.pin("2.1")}
         <b>Ready to show someone?</b>
         <p class="d-sub">A view-only link. Nothing is sent yet.</p>
         <button class="d-btn sm" data-act="cardShare" data-cta="card-share">Share</button></div>`
    : "";
  return `
    <h1 class="d-h1">Q3 roadmap</h1>
    <p class="d-sub">3 items</p>
    ${ask}${card}
    ${table(ITEMS)}`;
}

export default {
  app: "larkspur",
  frame: "desktop",
  title: "Larkspur · share by link",
  sub: "Six proposed changes that let an admin show one page to a second person for free. Turn each on and see what it adds.",
  legal: "Concept for review, not a live product. Larkspur is fictional. Every name, page, date and the $12 figure in today's dialog are illustrative. Prices and billing dates the PRD has not decided are shown as gaps.",
  theme: { brand: "#3157d5", brandInk: "#ffffff", brandSoft: "#e6ecfb", bg: "#f6f7fb" },
  url: "app.larkspur.example",
  who: "Dana, the admin",
  start: "home",
  journey: ["home", "project", "members"],
  paths: {
    home: ["home"],
    project: ["home", "project"],
    members: ["home", "members"],
    preview: ["home", "project", "preview"],
    guest: ["guest"],
  },
  sections: [
    { n: 1, title: "The link" },
    { n: 2, title: "When to ask, and what it costs" },
    { n: 3, title: "The guest's side" },
  ],
  flags: [
    { id: "1.1", section: 1, label: "Share button and link", screens: ["home", "project", "members", "preview"],
      note: "A Share button sits top right on every page and makes a free, view-only link. Needs security sign-off first." },
    { id: "1.2", section: 1, label: "Preview as guest", screens: ["home", "project", "members", "preview"],
      note: "The admin sees the page as a guest gets it before the link is made. With 1.1 on, Copy link waits until the admin has looked." },
    { id: "2.1", section: 2, label: "Share card at three items", screens: ["project", "preview"],
      note: "Once the project has three items, a card asks 'Ready to show someone?'. It sends nothing. With 1.2 on it opens the preview first." },
    { id: "2.2", section: 2, label: "Cost in the invite dialog", screens: ["members"],
      note: "The invite dialog gives the cost and the billing start. The billing owner has not confirmed either, so both are gaps." },
    { id: "3.1", section: 3, label: "Ask to edit", screens: ["project", "preview"],
      note: "A guest can ask to edit, and the admin approves and sees the seat cost. Billing for this is not designed. On the guest page the button needs 3.2 on." },
    { id: "3.2", section: 3, label: "Link opens the page", screens: ["guest"],
      note: "The link opens straight onto the page, view only, with no signup wall. Needs the same security sign-off as 1.1." },
  ],
  presets: [
    { id: "today", label: "Today", on: [] },
    { id: "first", label: "First release", on: ["2.2"] },
    { id: "exp", label: "February experiment", on: ["1.1", "1.2", "3.2"] },
    { id: "all", label: "Everything", on: "all" },
  ],
  tour: [
    { preset: "today", screen: "project", say: "The project page as it is today. There is no way to show it to anyone except by adding them as a paid member." },
    { flag: "1.1", say: "A Share button appears top right, on every page." },
    { tap: '[data-cta="share"]', sheet: { name: "share" }, say: "It makes a view-only link. Guests are free. Security has not signed this off yet." },
    { flag: "1.2", sheet: { name: "share" }, say: "A Preview as guest step comes before the link. Copy link waits until the admin has looked." },
    { screen: "preview", set: { previewed: true }, say: "The page as a guest gets it, with a banner saying so." },
    { flag: "3.2", screen: "guest", say: "The link opens straight onto the page, with no signup wall." },
    { flag: "3.1", say: "The guest can ask to edit." },
    { screen: "project", sheet: { name: "approve" }, say: "The admin sees the request and approves it. The seat cost is a gap until the billing owner decides it." },
    { flag: "2.1", screen: "project", say: "A card on the project page asks 'Ready to show someone?' once there are three items." },
    { flag: "2.2", screen: "members", sheet: { name: "add" }, say: "The invite dialog gives the cost and the billing start. Both are gaps until the billing owner confirms them." },
  ],
  state: () => ({ previewed: false, copied: false, asked: false, approved: false }),
  screens: {
    home: {
      name: "Home",
      url: "app.larkspur.example/home",
      render: (ctx) =>
        shell(ctx, "home", "<b>Home</b>", `
          <h1 class="d-h1">Home</h1>
          <div class="d-card">
            <b>Nothing here yet</b>
            <p class="d-sub">Start with a project</p>
            <button class="d-btn sm" data-go="project">New project</button>
          </div>
          <p class="d-sub"><b>Setup checklist</b></p>
          <div class="d-check on" data-toast-text="Already done.">Name your workspace</div>
          <div class="d-check">Create a project</div>
          <div class="d-check">Add three items</div>
          <div class="d-check">Set a due date</div>
          <div class="d-check">Invite your team</div>
          <p class="d-fine">Concept for review. Larkspur is fictional and every name and date is illustrative.</p>`),
    },
    project: {
      name: "Project page",
      url: URL_PROJECT,
      render: (ctx) => shell(ctx, "project", "Projects <span>/</span> <b>Q3 roadmap</b>", projectBody(ctx)),
    },
    members: {
      name: "Members",
      url: "app.larkspur.example/settings/members",
      render: (ctx) =>
        shell(ctx, "members", "Settings <span>/</span> <b>Members</b>", `
          <h1 class="d-h1">Members</h1>
          <p class="d-sub">Every second person is a paid seat.</p>
          <div style="margin:0 0 12px"><button class="d-btn" data-sheet-open="add" data-cta="add-member">Add member</button></div>
          <div class="d-table" style="--cols: 2fr 1fr 1fr">
            <div class="d-tr head"><span>Name</span><span>Role</span><span>Seat</span></div>
            <div class="d-tr"><span>Dana Whitlock</span><span>Admin</span><span>Paid</span></div>
          </div>`),
    },
    preview: {
      name: "Preview as guest",
      url: "app.larkspur.example/projects/q3-roadmap/preview",
      render: (ctx) =>
        ctx.on("1.2")
          ? `<div class="d-app solo"><div class="p-scroll d-body">
              <div class="d-banner has-pin" ${ctx.flag("1.2")}>${ctx.pin("1.2")}<b>Previewing as a guest</b> This is what anyone with the link sees. View only.</div>
              <h1 class="d-h1">Q3 roadmap</h1>
              <div class="d-table" style="--cols: 2fr 1fr">
                <div class="d-tr head"><span>Item</span><span>Due</span></div>
                ${ITEMS.map((r) => `<div class="d-tr"><span>${r[0]}</span><span>${r[2]}</span></div>`).join("")}
              </div>
              <div style="margin-top:12px"><button class="d-btn ghost" data-act="backToSharing" data-cta="back-sharing">Back to sharing</button></div>
            </div></div>`
          : shell(ctx, "project", "Projects <span>/</span> <b>Q3 roadmap</b>", projectBody(ctx)),
    },
    guest: {
      name: "Guest's page",
      url: "app.larkspur.example/g/q3-roadmap",
      who: "Kemal, a guest",
      render: (ctx) =>
        ctx.on("3.2")
          ? `<div class="d-app solo"><div class="p-scroll d-body">
              <div class="d-top">
                <div class="d-crumbs"><b>Q3 roadmap</b></div>
                <span class="d-sub has-pin" style="margin:0 8px" ${ctx.flag("3.2")}>${ctx.pin("3.2").replace('class="pin"', 'class="pin left"')}You are viewing as a guest</span>
                <span class="d-spacer"></span>
                ${ctx.on("3.1") ? `<span class="has-pin" ${ctx.flag("3.1")}>${ctx.pin("3.1")}<button class="d-btn" data-act="askEdit" data-cta="ask-edit">${ctx.data.asked ? "Request sent" : "Ask to edit"}</button></span>` : ""}
              </div>
              <p class="d-sub">Shared by Dana. View only.</p>
              <div class="d-table" style="--cols: 2fr 1fr">
                <div class="d-tr head"><span>Item</span><span>Due</span></div>
                ${ITEMS.map((r) => `<div class="d-tr"><span>${r[0]}</span><span>${r[2]}</span></div>`).join("")}
              </div>
              <p class="d-fine">No account needed to read this page.</p>
              <div style="margin-top:12px"><button class="d-btn ghost sm" data-go="project">Back to the admin view (prototype only)</button></div>
            </div></div>`
          : `<div class="d-app solo"><div class="p-scroll d-body">
              <h1 class="d-h1">Sign in to see this page</h1>
              <p class="d-sub">Only members of this workspace can open it.</p>
              <button class="d-btn" data-toast-text="Opens the sign-in form.">Sign in</button>
              <button class="d-btn ghost" data-toast-text="Asks a member to send an invite.">Ask a member for an invite</button>
              <div style="margin-top:12px"><button class="d-btn ghost sm" data-go="project">Back to the admin view (prototype only)</button></div>
            </div></div>`,
    },
  },
  sheets: {
    share: (ctx) => `
      <div class="d-dlg">
        <div><h3>Share this page</h3><p>Anyone with the link can view. Guests are free.</p></div>
        ${ctx.on("1.2")
          ? `<div class="has-pin" ${ctx.flag("1.2")}>${ctx.pin("1.2")}<p class="d-fine">Step 1. Check what a guest will see.</p>
               <button class="d-btn ghost sm" data-act="previewFromShare" data-cta="preview-dlg">Preview as guest</button></div>`
          : ""}
        <div class="d-input mono"><span>app.larkspur.example/g/q3-roadmap</span></div>
        <p class="d-fine">View only. ${ctx.data.copied ? "Link copied." : "The admin sends the link to whoever they choose."}</p>
        <div class="d-dlg-foot">
          <button class="d-btn ghost" data-act="openGuest" data-cta="open-guest">Open the link as a guest</button>
          ${ctx.on("1.2") && !ctx.data.previewed
            ? `<button class="d-btn off" data-toast-text="Preview as guest first.">Copy link</button>`
            : `<button class="d-btn" data-act="copy" data-cta="copy">Copy link</button>`}
          <button class="d-btn ghost" data-close>Done</button>
        </div>
      </div>`,
    approve: (ctx) => `
      <div class="d-dlg">
        <div><h3>Kemal asks to edit</h3>
        <p>Seat: <span class="d-slot">price</span> a month, from <span class="d-slot">start</span></p></div>
        <p class="d-fine">Billing for a guest who becomes a member is not designed yet.</p>
        <div class="d-dlg-foot">
          <button class="d-btn ghost" data-close>Not now</button>
          <button class="d-btn" data-act="approve" data-cta="approve">Approve and add seat</button>
        </div>
      </div>`,
    add: (ctx) => `
      <div class="d-dlg">
        <div><h3>Add member</h3>
        <p ${ctx.on("2.2") ? ctx.flag("2.2") : ""}>${ctx.on("2.2") ? `${slots}` : "Adding a member starts billing today: $12 per month"}</p>
        ${ctx.on("2.2") ? ctx.pin("2.2") : ""}</div>
        <div class="d-field"><label>Email address</label><div class="d-input"><span>name@example.com</span></div></div>
        <div class="d-field"><label>Role</label><div class="d-input"><span>Member</span></div></div>
        <div class="d-dlg-foot">
          <button class="d-btn ghost" data-close>Cancel</button>
          <button class="d-btn" data-act="addMember" data-cta="add">Add member</button>
        </div>
      </div>`,
  },
  actions: {
    cardShare: (ctx) => {
      if (ctx.on("1.2")) return { go: "preview" };
      if (ctx.on("1.1")) return { sheet: "share" };
      return { toast: "Opens sharing. The link itself is point 1.1." };
    },
    previewFromShare: (ctx) => ({ close: true, go: "preview" }),
    backToSharing: (ctx) => {
      ctx.data.previewed = true;
      return ctx.on("1.1") ? { jump: "project", sheet: "share" } : { jump: "project" };
    },
    copy: (ctx) => { ctx.data.copied = true; return { toast: "Link copied. Nothing is sent." }; },
    openGuest: () => ({ close: true, jump: "guest" }),
    askEdit: (ctx) => { ctx.data.asked = true; return { toast: "Request sent to Dana. Nothing is billed." }; },
    approve: (ctx) => { ctx.data.approved = true; return { close: true, toast: "Seat added. Nothing is billed in this prototype." }; },
    addMember: () => ({ close: true, toast: "Member added. Nothing is billed in this prototype." }),
  },
};

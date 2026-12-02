/**
 * HTML templates for /admin/leads (board tasks O1 + O7).
 *
 * Same shell and component vocabulary as worker/lib/admin-templates.ts
 * (topbar, table, pills, flash, pane), but on the site's own tokens:
 * #0b0a08 ground, #ede5d6 ink, #ff6b35 accent, Outfit + Poppins.
 * Not customer-facing; noindex. No client JS: plain forms that POST back to
 * /admin/leads/<id> and redirect with a flash.
 *
 * Every dynamic value is HTML-escaped at the template boundary.
 */

import { escapeHtml } from "./markdown";
import {
  LEAD_STATUSES,
  leadStatusLabel,
  toDateInput,
  type LeadFilter,
  type LeadRow,
  type TranscriptLine,
} from "./leads";

type Flash = { kind: "ok" | "error"; text: string };

function shell(opts: { title: string; email: string; body: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0b0a08">
<title>${escapeHtml(opts.title)} · Codantrix admin</title>
<link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600&family=Poppins:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root{
    --bg:#0b0a08;--bg-elev:#131210;--surface-1:#14110d;--surface-2:#181510;--surface-3:#1c1813;
    --ink:#ede5d6;--ink-soft:#a39d8e;--ink-faint:#958d80;
    --line:rgba(237,229,214,.07);--line-strong:rgba(237,229,214,.13);
    --accent:#ff6b35;--accent-deep:#c44a1f;--accent-tint:rgba(255,107,53,.08);
    --ok:#6ee7a8;--warn:#fcd34d;--err:#fca5a5;
    --depth-md:inset 0 1px 0 rgba(237,229,214,.07),0 1px 2px rgba(0,0,0,.5),0 8px 24px -8px rgba(0,0,0,.4);
    --r-sm:10px;--r-md:14px;
    --display:'Outfit',system-ui,sans-serif;--body:'Poppins',system-ui,sans-serif;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{font-family:var(--body);background:var(--bg);color:var(--ink);font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}
  a{color:var(--ink)}
  ::selection{background:var(--accent);color:var(--bg)}
  .topbar{display:flex;align-items:center;gap:24px;padding:12px 24px;background:rgba(11,10,8,.85);backdrop-filter:blur(12px);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:10;flex-wrap:wrap}
  .topbar .brand{font-family:var(--display);font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink);font-weight:600;white-space:nowrap}
  .topbar .brand .sep{color:var(--accent)}
  .topbar nav{display:flex;gap:18px}
  .topbar nav a{font-size:13px;text-decoration:none;color:var(--ink-soft);padding:6px 0;border-bottom:2px solid transparent}
  .topbar nav a:hover{color:var(--ink)}
  .topbar nav a.active{color:var(--ink);border-bottom-color:var(--accent)}
  .topbar .spacer{flex:1}
  .topbar .me{font-size:12px;color:var(--ink-faint)}
  .topbar form{margin:0}
  .topbar button{padding:6px 12px;font-size:12px;background:transparent;border:1px solid var(--line-strong);color:var(--ink-soft);cursor:pointer;border-radius:999px;font-family:inherit}
  .topbar button:hover{color:var(--ink)}
  .layout{padding:28px 24px 64px;max-width:1280px;margin:0 auto}
  .row{display:flex;gap:18px;align-items:center;justify-content:space-between;margin-bottom:18px;flex-wrap:wrap}
  h1{font-family:var(--display);font-size:28px;line-height:1.2;margin:0;font-weight:600;letter-spacing:-.02em}
  h1 .muted{color:var(--ink-faint);font-weight:500}
  h2{font-family:var(--display);font-size:18px;margin:0 0 14px;font-weight:600;letter-spacing:-.01em}
  .btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;background:var(--accent);color:var(--bg);text-decoration:none;border:0;border-radius:999px;font-size:13px;font-family:inherit;cursor:pointer;font-weight:500;white-space:nowrap}
  .btn:hover{background:#ff7d4d}
  .btn--ghost{background:var(--surface-2);color:var(--ink);box-shadow:var(--depth-md)}
  .btn--ghost:hover{background:var(--surface-3);color:var(--accent)}
  .btn--sm{padding:5px 12px;font-size:12px}
  .chips{display:flex;gap:8px;flex-wrap:wrap}
  .chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--surface-1);color:var(--ink-soft);text-decoration:none;font-size:12.5px;box-shadow:var(--depth-md)}
  .chip:hover{color:var(--ink)}
  .chip.active{background:var(--accent-tint);color:var(--accent);box-shadow:inset 0 0 0 1px rgba(255,107,53,.35)}
  .chip .n{font-size:11px;color:var(--ink-faint)}
  .chip.active .n{color:var(--accent)}
  .panel{background:linear-gradient(180deg,var(--surface-2),var(--surface-1));border-radius:var(--r-md);box-shadow:var(--depth-md);overflow:hidden}
  .table-wrap{overflow-x:auto}
  .table{width:100%;border-collapse:collapse;min-width:980px}
  .table th,.table td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
  .table th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-faint);font-weight:500;background:var(--surface-1)}
  .table tr:last-child td{border-bottom:0}
  .table tr:hover td{background:rgba(237,229,214,.015)}
  .who strong{display:block;font-weight:500}
  .who a{color:var(--ink-soft);font-size:12.5px;text-decoration:none}
  .who a:hover{color:var(--accent)}
  .ctx{color:var(--ink-soft);min-width:220px;max-width:360px}
  .meta{color:var(--ink-faint);font-size:12.5px;white-space:nowrap}
  .overdue{color:var(--accent);font-weight:500}
  .inline-status{display:flex;gap:6px;align-items:center;margin:0}
  select,input[type="date"],textarea,input[type="text"]{background:var(--bg);color:var(--ink);border:1px solid var(--line-strong);border-radius:var(--r-sm);font-family:inherit;font-size:13px;padding:7px 10px;color-scheme:dark}
  select:focus,input:focus,textarea:focus{outline:none;border-color:var(--accent)}
  .pill{display:inline-block;padding:2px 9px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;border-radius:999px;font-weight:500;white-space:nowrap}
  .pill--new{background:var(--accent-tint);color:var(--accent)}
  .pill--contacted{background:rgba(237,229,214,.08);color:var(--ink)}
  .pill--qualified{background:rgba(252,211,77,.1);color:var(--warn)}
  .pill--won{background:rgba(110,231,168,.1);color:var(--ok)}
  .pill--lost{background:rgba(252,165,165,.1);color:var(--err)}
  .pill--not-a-fit{background:rgba(237,229,214,.05);color:var(--ink-faint)}
  .empty{padding:48px 24px;text-align:center;color:var(--ink-soft)}
  .flash{padding:10px 14px;background:var(--accent-tint);border-left:2px solid var(--accent);margin:0 0 18px;font-size:13px;border-radius:var(--r-sm)}
  .flash.error{background:rgba(252,165,165,.08);border-left-color:var(--err)}
  .detail{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px}
  @media (max-width:960px){.detail{grid-template-columns:1fr}}
  .pane{padding:20px 22px}
  dl.facts{display:grid;grid-template-columns:130px minmax(0,1fr);gap:8px 14px;margin:0}
  dl.facts dt{color:var(--ink-faint);font-size:12px;letter-spacing:.06em;text-transform:uppercase;padding-top:2px}
  dl.facts dd{margin:0;word-break:break-word}
  .context{white-space:pre-wrap;padding:12px 14px;border-left:2px solid var(--accent);background:var(--bg);border-radius:0 var(--r-sm) var(--r-sm) 0;margin:16px 0 0;color:var(--ink)}
  .field{margin-bottom:16px}
  .field label{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-faint);margin-bottom:6px;font-weight:500}
  .field select,.field input[type="date"],.field textarea{width:100%}
  .field textarea{min-height:180px;resize:vertical;line-height:1.6}
  .field .hint{font-size:12px;color:var(--ink-faint);margin-top:6px}
  .field label.check{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--ink-soft);text-transform:none;letter-spacing:0;margin:0}
  .transcript{display:flex;flex-direction:column;gap:10px;margin-top:4px}
  .msg{padding:10px 12px;border-radius:var(--r-sm);white-space:pre-wrap;font-size:13px}
  .msg.user{background:var(--bg);color:var(--ink)}
  .msg.assistant{background:var(--surface-3);color:var(--ink-soft)}
  .msg .who-said{display:block;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint);margin-bottom:4px}
</style>
</head>
<body>
<header class="topbar">
  <span class="brand">Codantrix <span class="sep">·</span> admin</span>
  <nav>
    <a href="/admin/writing/">Posts</a>
    <a href="/admin/writing/comments/">Comments</a>
    <a class="active" href="/admin/leads/">Leads</a>
  </nav>
  <span class="spacer"></span>
  <span class="me">${escapeHtml(opts.email)}</span>
  <form method="post" action="/api/auth/logout">
    <button type="submit">Sign out</button>
  </form>
</header>
<main class="layout">
${opts.body}
</main>
</body>
</html>`;
}

function flashHtml(flash?: Flash): string {
  if (!flash) return "";
  return `<div class="flash ${flash.kind === "error" ? "error" : ""}">${escapeHtml(flash.text)}</div>`;
}

function statusPill(status: string): string {
  const cls = (LEAD_STATUSES as readonly string[]).includes(status) ? status : "contacted";
  return `<span class="pill pill--${escapeHtml(cls)}">${escapeHtml(leadStatusLabel(status))}</span>`;
}

function statusOptions(current: string): string {
  return LEAD_STATUSES.map(
    (s) => `<option value="${s}"${s === current ? " selected" : ""}>${escapeHtml(leadStatusLabel(s))}</option>`
  ).join("");
}

function isClosed(status: string): boolean {
  return status === "won" || status === "lost" || status === "not-a-fit";
}

function followUpCell(l: LeadRow): string {
  if (!l.follow_up_at) return `<span class="meta">—</span>`;
  const endOfToday = new Date();
  endOfToday.setUTCHours(23, 59, 59, 999);
  const due = !isClosed(l.status) && l.follow_up_at <= endOfToday.getTime();
  return `<span class="meta${due ? " overdue" : ""}">${formatDate(l.follow_up_at)}${due ? " · due" : ""}</span>`;
}

// ============ List ============

export function renderLeadsListPage(opts: {
  email: string;
  leads: LeadRow[];
  filter: LeadFilter;
  counts: { byStatus: Record<string, number>; total: number; due: number };
  flash?: Flash;
}): string {
  const { counts, filter } = opts;
  const openCount = counts.total - (counts.byStatus["won"] ?? 0) - (counts.byStatus["lost"] ?? 0) - (counts.byStatus["not-a-fit"] ?? 0);
  const chipDefs: Array<[LeadFilter, string, number]> = [
    ["all", "All", counts.total],
    ["open", "Open", openCount],
    ["due", "Follow-up due", counts.due],
    ...LEAD_STATUSES.map((s): [LeadFilter, string, number] => [s, leadStatusLabel(s), counts.byStatus[s] ?? 0]),
  ];
  const chips = chipDefs
    .map(
      ([f, label, n]) =>
        `<a class="chip${filter === f ? " active" : ""}" href="/admin/leads/?status=${f}">${escapeHtml(label)} <span class="n">${n}</span></a>`
    )
    .join("");

  const returnTo = `/admin/leads/?status=${filter}`;
  const table =
    opts.leads.length === 0
      ? `<div class="empty">No leads in this view.</div>`
      : `<div class="table-wrap"><table class="table">
  <thead><tr><th>Received</th><th>Who</th><th>Source</th><th>Context</th><th>Status</th><th>Follow-up</th><th>Last touch</th><th></th></tr></thead>
  <tbody>${opts.leads.map((l) => leadRow(l, returnTo)).join("")}</tbody>
</table></div>`;

  return shell({
    title: "Leads",
    email: opts.email,
    body: `${flashHtml(opts.flash)}
<div class="row">
  <h1>Leads <span class="muted">${opts.leads.length}</span></h1>
  <div class="chips">${chips}</div>
</div>
<div class="panel">${table}</div>`,
  });
}

function leadRow(l: LeadRow, returnTo: string): string {
  const ctx = (l.context ?? "").trim();
  const ctxShort = ctx.length > 160 ? `${ctx.slice(0, 157)}…` : ctx;
  return `<tr>
  <td class="meta">${formatDateTime(l.created_at)}</td>
  <td class="who"><strong>${escapeHtml(l.name ?? "—")}</strong><a href="mailto:${escapeHtml(l.email)}">${escapeHtml(l.email)}</a></td>
  <td class="meta">${escapeHtml(l.source ?? "—")}</td>
  <td class="ctx">${ctxShort ? escapeHtml(ctxShort) : `<span class="meta">—</span>`}</td>
  <td>
    <form class="inline-status" method="post" action="/admin/leads/${l.id}">
      <input type="hidden" name="return_to" value="${escapeHtml(returnTo)}">
      <select name="status" aria-label="Status for ${escapeHtml(l.email)}">${statusOptions(l.status)}</select>
      <button class="btn btn--ghost btn--sm" type="submit">Save</button>
    </form>
  </td>
  <td>${followUpCell(l)}</td>
  <td class="meta">${l.last_touch_at ? formatDate(l.last_touch_at) : "—"}</td>
  <td><a class="btn btn--ghost btn--sm" href="/admin/leads/${l.id}">Open</a></td>
</tr>`;
}

// ============ Detail / edit ============

export function renderLeadDetailPage(opts: {
  email: string;
  lead: LeadRow;
  transcript: TranscriptLine[];
  flash?: Flash;
}): string {
  const l = opts.lead;
  const title = l.name ? `${l.name}` : l.email;

  const facts: Array<[string, string]> = [
    ["Email", `<a href="mailto:${escapeHtml(l.email)}">${escapeHtml(l.email)}</a>`],
    ["Status", statusPill(l.status)],
    ["Received", escapeHtml(formatDateTime(l.created_at))],
    ["Source", escapeHtml(l.source ?? "—")],
    ["Heard from", escapeHtml(l.heard_from ?? "—")],
    ["Last touch", l.last_touch_at ? escapeHtml(formatDateTime(l.last_touch_at)) : "—"],
    ["Follow-up", followUpCell(l)],
    ["Conversation", l.conversation_id ? `<span class="meta">${escapeHtml(l.conversation_id)}</span>` : "—"],
  ];

  const transcript =
    opts.transcript.length === 0
      ? ""
      : `<section class="panel pane" style="margin-top:18px">
  <h2>Chat transcript</h2>
  <div class="transcript">${opts.transcript
    .map(
      (m) =>
        `<div class="msg ${m.role}"><span class="who-said">${m.role === "user" ? "Visitor" : "Assistant"} · ${escapeHtml(formatDateTime(m.created_at))}</span>${escapeHtml(m.content)}</div>`
    )
    .join("")}</div>
</section>`;

  return shell({
    title: `Lead · ${title}`,
    email: opts.email,
    body: `${flashHtml(opts.flash)}
<div class="row">
  <h1>${escapeHtml(title)} <span class="muted">#${l.id}</span></h1>
  <div class="chips">
    <a class="btn" href="mailto:${escapeHtml(l.email)}?subject=${encodeURIComponent("Codantrix Labs follow-up")}">Email them</a>
    <a class="btn btn--ghost" href="/admin/leads/">All leads</a>
  </div>
</div>
<div class="detail">
  <div>
    <section class="panel pane">
      <h2>Lead</h2>
      <dl class="facts">${facts.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${v}</dd>`).join("")}</dl>
      ${l.context ? `<div class="context">${escapeHtml(l.context)}</div>` : ""}
    </section>
    ${transcript}
  </div>
  <section class="panel pane">
    <h2>Update</h2>
    <form method="post" action="/admin/leads/${l.id}" autocomplete="off">
      <div class="field">
        <label for="f-status">Status</label>
        <select id="f-status" name="status">${statusOptions(l.status)}</select>
      </div>
      <div class="field">
        <label for="f-follow">Follow-up date (UTC)</label>
        <input id="f-follow" name="follow_up_at" type="date" value="${escapeHtml(toDateInput(l.follow_up_at))}">
        <div class="hint">Leave empty to clear. Shows under "Follow-up due" from that day on, until the lead is won, lost or not a fit.</div>
      </div>
      <div class="field">
        <label for="f-notes">Notes</label>
        <textarea id="f-notes" name="notes" maxlength="5000">${escapeHtml(l.notes ?? "")}</textarea>
      </div>
      <div class="field">
        <label class="check"><input type="checkbox" name="touch" value="1"> We contacted them today (sets last touch)</label>
      </div>
      <button class="btn" type="submit">Save</button>
    </form>
  </section>
</div>`,
  });
}

// ============ Helpers ============

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${formatDate(ms)} ${hh}:${mm} UTC`;
}

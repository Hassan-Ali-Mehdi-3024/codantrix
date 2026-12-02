/**
 * Admin CRM for leads (board tasks O1 + O7).
 *
 *   GET  /admin/leads/?status=<filter>   → list, newest first
 *        filter: all (default) | open | due | new | contacted | qualified | won | lost | not-a-fit
 *   GET  /admin/leads/<id>               → detail + edit form (+ chat transcript)
 *   POST /admin/leads/<id>               → partial update (status / follow_up_at / notes / touch)
 *
 * Auth: identical to /admin/writing — readRequestSession() on the
 * cdx_admin_session cookie, 302 to /admin/login/ when missing. The cookie is
 * SameSite=Strict, so cross-site form posts arrive without it.
 */

import type { Env } from "../types";
import { readRequestSession } from "../lib/auth";
import {
  countLeadsByStatus,
  getLead,
  getLeadTranscript,
  isLeadStatus,
  listLeads,
  parseDateInput,
  parseLeadFilter,
  updateLead,
  type LeadPatch,
} from "../lib/leads";
import { renderLeadDetailPage, renderLeadsListPage } from "../lib/leads-templates";

// Same redirect target and shape as worker/routes/admin.ts requireSession().
async function requireSession(request: Request, env: Env): Promise<{ email: string } | Response> {
  const session = await readRequestSession(env.DB, request);
  if (session) return { email: session.email };
  return new Response(null, {
    status: 302,
    headers: { location: "https://labs.codantrix.com/admin/login/", "cache-control": "no-store" },
  });
}

// ============ GET /admin/leads/ ============

export async function handleAdminLeadsList(request: Request, env: Env): Promise<Response> {
  const auth = await requireSession(request, env);
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const filter = parseLeadFilter(url.searchParams.get("status"));
  const [leads, counts] = await Promise.all([listLeads(env.DB, filter), countLeadsByStatus(env.DB)]);
  return htmlResponse(
    renderLeadsListPage({
      email: auth.email,
      leads,
      filter,
      counts,
      flash: decodeFlash(url.searchParams.get("flash")),
    })
  );
}

// ============ GET /admin/leads/<id> ============

export async function handleAdminLeadDetail(request: Request, env: Env, id: number): Promise<Response> {
  const auth = await requireSession(request, env);
  if (auth instanceof Response) return auth;

  const lead = await getLead(env.DB, id);
  if (!lead) return notFound();
  const transcript = lead.conversation_id
    ? await getLeadTranscript(env.DB, lead.conversation_id).catch(() => [])
    : [];
  const url = new URL(request.url);
  return htmlResponse(
    renderLeadDetailPage({
      email: auth.email,
      lead,
      transcript,
      flash: decodeFlash(url.searchParams.get("flash")),
    })
  );
}

// ============ POST /admin/leads/<id> ============

export async function handleAdminLeadSave(request: Request, env: Env, id: number): Promise<Response> {
  const auth = await requireSession(request, env);
  if (auth instanceof Response) return auth;

  const form = await readForm(request);
  if (!form) return new Response("Bad request", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });

  const back = safeReturnTo(form.get("return_to"), `/admin/leads/${id}`);

  const patch: LeadPatch = {};
  if (form.has("status")) {
    const s = String(form.get("status") ?? "").trim().toLowerCase();
    if (!isLeadStatus(s)) return redirectFlash(back, "error", "status-invalid");
    patch.status = s;
  }
  if (form.has("follow_up_at")) {
    const raw = String(form.get("follow_up_at") ?? "").trim();
    if (raw === "") {
      patch.followUpAt = null;
    } else {
      const ms = parseDateInput(raw);
      if (ms === null) return redirectFlash(back, "error", "date-invalid");
      patch.followUpAt = ms;
    }
  }
  if (form.has("notes")) {
    const notes = String(form.get("notes") ?? "").trim().slice(0, 5000);
    patch.notes = notes || null;
  }
  if (form.get("touch") === "1") patch.touch = true;

  const ok = await updateLead(env.DB, id, patch);
  if (!ok) return notFound();
  return redirectFlash(back, "ok", "saved");
}

// ============ Helpers ============

/** Only allow redirects back into /admin/leads (no open redirect). */
function safeReturnTo(raw: unknown, fallback: string): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (/^\/admin\/leads\/(\d{1,10})?(\?status=[a-z-]{1,20})?$/.test(s)) return s;
  return fallback;
}

async function readForm(request: Request): Promise<FormData | null> {
  try {
    const ct = request.headers.get("content-type") ?? "";
    if (!ct.includes("application/x-www-form-urlencoded") && !ct.includes("multipart/form-data")) return null;
    return await request.formData();
  } catch {
    return null;
  }
}

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex,nofollow",
      "x-frame-options": "DENY",
    },
  });
}

function notFound(): Response {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function redirectFlash(path: string, kind: "ok" | "error", text: string): Response {
  const sep = path.includes("?") ? "&" : "?";
  return new Response(null, {
    status: 302,
    headers: { location: `${path}${sep}flash=${encodeURIComponent(`${kind}:${text}`)}`, "cache-control": "no-store" },
  });
}

function decodeFlash(raw: string | null): { kind: "ok" | "error"; text: string } | undefined {
  if (!raw) return undefined;
  const idx = raw.indexOf(":");
  if (idx < 0) return undefined;
  const kind = raw.slice(0, idx) === "ok" ? "ok" : "error";
  const text = raw.slice(idx + 1);
  const pretty: Record<string, string> = {
    saved: "Saved.",
    "status-invalid": "Unknown status.",
    "date-invalid": "Follow-up date looks invalid. Use the date picker.",
  };
  return { kind, text: pretty[text] ?? "Done." };
}

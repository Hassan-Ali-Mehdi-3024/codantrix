/**
 * Leads CRM helpers (board tasks O1 + O7): notification email on insert,
 * plus the queries behind /admin/leads.
 *
 * Schema: leads (schema/0001_init.sql) + CRM columns (schema/0006_leads_crm.sql).
 * All timestamps are unix ms.
 */

import type { D1Database } from "@cloudflare/workers-types";
import {
  buildLeadConfirmationEmail,
  buildLeadNotificationEmail,
  sendEmail,
  type LeadEmailData,
} from "./email";

export const LEAD_NOTIFY_TO = "contact@codantrix.com";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "won", "lost", "not-a-fit"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Statuses that close a lead (no follow-up expected). */
const CLOSED: readonly LeadStatus[] = ["won", "lost", "not-a-fit"];

export function isLeadStatus(s: string): s is LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(s);
}

export function leadStatusLabel(s: string): string {
  switch (s) {
    case "new": return "New";
    case "contacted": return "Contacted";
    case "qualified": return "Qualified";
    case "won": return "Won";
    case "lost": return "Lost";
    case "not-a-fit": return "Not a fit";
    default: return s;
  }
}

/** Lowercase-kebab, max 40 chars. Anything else becomes null. */
export function normalizeSource(raw: unknown): string | null {
  const s = String(raw ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return s || null;
}

// ============ Notification on insert ============

/**
 * Email contact@ about a new lead and send the lead a short confirmation.
 * Never throws; failures are logged. Call inside ctx.waitUntil() so the
 * visitor's response isn't delayed. Without RESEND_API_KEY this is a logged
 * no-op, and callers must not claim an email was sent.
 */
export async function notifyNewLead(apiKey: string | undefined, lead: LeadEmailData): Promise<void> {
  if (!apiKey) {
    console.warn("lead notify skipped: RESEND_API_KEY not set", lead.id);
    return;
  }
  try {
    const [internal, visitor] = await Promise.all([
      sendEmail(apiKey, buildLeadNotificationEmail(lead, LEAD_NOTIFY_TO)),
      sendEmail(apiKey, buildLeadConfirmationEmail(lead)),
    ]);
    if (!internal.ok) console.error("lead notify (internal) failed", lead.id, internal.status, internal.error);
    if (!visitor.ok) console.error("lead notify (confirmation) failed", lead.id, visitor.status, visitor.error);
  } catch (e) {
    console.error("lead notify threw", lead.id, (e as Error).message);
  }
}

// ============ Admin queries ============

export interface LeadRow {
  id: number;
  conversation_id: string | null;
  email: string;
  name: string | null;
  context: string | null;
  created_at: number;
  status: string;
  follow_up_at: number | null;
  source: string | null;
  heard_from: string | null;
  last_touch_at: number | null;
  notes: string | null;
}

export type LeadFilter = LeadStatus | "all" | "open" | "due";

export function parseLeadFilter(raw: string | null): LeadFilter {
  const f = (raw ?? "").trim().toLowerCase();
  if (f === "open" || f === "due" || f === "all") return f;
  if (isLeadStatus(f)) return f;
  return "all";
}

const LEAD_COLS = `id, conversation_id, email, name, context, created_at, status, follow_up_at, source, heard_from, last_touch_at, notes`;

export async function listLeads(db: D1Database, filter: LeadFilter, limit = 200): Promise<LeadRow[]> {
  const closed = CLOSED.map(() => "?").join(",");
  let sql: string;
  let binds: unknown[];
  if (filter === "all") {
    sql = `SELECT ${LEAD_COLS} FROM leads ORDER BY created_at DESC LIMIT ?`;
    binds = [limit];
  } else if (filter === "open") {
    sql = `SELECT ${LEAD_COLS} FROM leads WHERE status NOT IN (${closed}) ORDER BY created_at DESC LIMIT ?`;
    binds = [...CLOSED, limit];
  } else if (filter === "due") {
    // Follow-up date reached (today or earlier) on a lead that isn't closed.
    sql = `SELECT ${LEAD_COLS} FROM leads
           WHERE follow_up_at IS NOT NULL AND follow_up_at <= ? AND status NOT IN (${closed})
           ORDER BY follow_up_at ASC, created_at DESC LIMIT ?`;
    binds = [endOfTodayUtc(), ...CLOSED, limit];
  } else {
    sql = `SELECT ${LEAD_COLS} FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT ?`;
    binds = [filter, limit];
  }
  const res = await db.prepare(sql).bind(...binds).all<LeadRow>();
  return res.results ?? [];
}

export async function countLeadsByStatus(db: D1Database): Promise<{ byStatus: Record<string, number>; total: number; due: number }> {
  const closed = CLOSED.map(() => "?").join(",");
  const [grouped, due] = await Promise.all([
    db.prepare(`SELECT status, COUNT(*) AS n FROM leads GROUP BY status`).all<{ status: string; n: number }>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM leads WHERE follow_up_at IS NOT NULL AND follow_up_at <= ? AND status NOT IN (${closed})`)
      .bind(endOfTodayUtc(), ...CLOSED)
      .first<{ n: number }>(),
  ]);
  const byStatus: Record<string, number> = {};
  let total = 0;
  for (const r of grouped.results ?? []) {
    byStatus[r.status] = r.n;
    total += r.n;
  }
  return { byStatus, total, due: due?.n ?? 0 };
}

export async function getLead(db: D1Database, id: number): Promise<LeadRow | null> {
  return db.prepare(`SELECT ${LEAD_COLS} FROM leads WHERE id = ? LIMIT 1`).bind(id).first<LeadRow>();
}

export interface LeadPatch {
  status?: LeadStatus;
  /** null clears the follow-up. */
  followUpAt?: number | null;
  notes?: string | null;
  /** Stamp last_touch_at = now. */
  touch?: boolean;
}

/**
 * Apply a partial update. Only the fields present in `patch` change, so the
 * list page's one-field status form and the full edit form share a handler.
 * Moving a 'new' lead to any other status stamps last_touch_at if it was
 * never set (the move itself means someone looked at it).
 */
export async function updateLead(db: D1Database, id: number, patch: LeadPatch): Promise<boolean> {
  const current = await getLead(db, id);
  if (!current) return false;

  const sets: string[] = [];
  const binds: unknown[] = [];
  const now = Date.now();

  if (patch.status !== undefined && patch.status !== current.status) {
    sets.push("status = ?");
    binds.push(patch.status);
    if (current.status === "new" && current.last_touch_at == null && !patch.touch) {
      sets.push("last_touch_at = ?");
      binds.push(now);
    }
  }
  if (patch.followUpAt !== undefined) {
    sets.push("follow_up_at = ?");
    binds.push(patch.followUpAt);
  }
  if (patch.notes !== undefined) {
    sets.push("notes = ?");
    binds.push(patch.notes);
  }
  if (patch.touch) {
    sets.push("last_touch_at = ?");
    binds.push(now);
  }
  if (sets.length === 0) return true;

  binds.push(id);
  await db.prepare(`UPDATE leads SET ${sets.join(", ")} WHERE id = ?`).bind(...binds).run();
  return true;
}

export interface TranscriptLine {
  role: "user" | "assistant";
  content: string;
  created_at: number;
}

/** User/assistant turns of the chat that produced a lead, oldest first. */
export async function getLeadTranscript(db: D1Database, conversationId: string, limit = 40): Promise<TranscriptLine[]> {
  const res = await db
    .prepare(
      `SELECT role, content, created_at FROM messages
       WHERE conversation_id = ? AND role IN ('user', 'assistant')
       ORDER BY id ASC LIMIT ?`
    )
    .bind(conversationId, limit)
    .all<TranscriptLine>();
  return res.results ?? [];
}

// ============ Date helpers ============

/** 'YYYY-MM-DD' → unix ms at 00:00 UTC. Returns null for empty/invalid. */
export function parseDateInput(raw: string): number | null {
  const s = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/** unix ms → 'YYYY-MM-DD' (UTC) for <input type="date">. */
export function toDateInput(ms: number | null): string {
  if (!ms) return "";
  return new Date(ms).toISOString().slice(0, 10);
}

function endOfTodayUtc(): number {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);
}

/**
 * Field notes subscribers (board task O3). Schema: schema/0007_subscribers.sql.
 *
 * Double opt-in: a signup lands 'pending' with a confirm token; the emailed
 * link flips it to 'confirmed'. The unsubscribe token is minted once per
 * row and never rotates, so every email ever sent keeps a working link.
 * All timestamps are unix ms.
 */

import type { D1Database } from "@cloudflare/workers-types";
import { generateToken } from "./auth";

export type SubscriberStatus = "pending" | "confirmed" | "unsubscribed";

export interface SubscriberRow {
  id: number;
  email: string;
  status: SubscriberStatus;
  source: string | null;
  confirm_token: string | null;
  unsubscribe_token: string;
  created_at: number;
  updated_at: number;
  confirmed_at: number | null;
  unsubscribed_at: number | null;
  confirm_sent_at: number | null;
  ip_country: string | null;
}

export const TOKEN_RX = /^[0-9a-f]{64}$/;

/** Don't send a second confirmation/notice to the same address inside this window. */
export const RESEND_THROTTLE_MS = 5 * 60 * 1000;

const COLS = `id, email, status, source, confirm_token, unsubscribe_token, created_at, updated_at, confirmed_at, unsubscribed_at, confirm_sent_at, ip_country`;

async function getByEmail(db: D1Database, email: string): Promise<SubscriberRow | null> {
  return db.prepare(`SELECT ${COLS} FROM subscribers WHERE email = ? LIMIT 1`).bind(email).first<SubscriberRow>();
}

/**
 * Record a signup and return the row as it now stands.
 *   new address        → inserted as 'pending' with fresh tokens
 *   'pending'          → unchanged (same confirm token, so older emails still work)
 *   'unsubscribed'     → back to 'pending' with a NEW confirm token (old links stay dead)
 *   'confirmed'        → unchanged
 */
export async function upsertSubscriber(
  db: D1Database,
  init: { email: string; source: string | null; ipCountry: string | null }
): Promise<SubscriberRow> {
  const email = init.email.toLowerCase();
  const now = Date.now();

  const existing = await getByEmail(db, email);
  if (!existing) {
    // ON CONFLICT covers a race between two signups for the same address.
    await db
      .prepare(
        `INSERT INTO subscribers (email, status, source, confirm_token, unsubscribe_token, created_at, updated_at, ip_country)
         VALUES (?, 'pending', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO NOTHING`
      )
      .bind(email, init.source, generateToken(), generateToken(), now, now, init.ipCountry)
      .run();
    const row = await getByEmail(db, email);
    if (!row) throw new Error("subscriber-insert-failed");
    return row;
  }

  if (existing.status === "unsubscribed") {
    const token = generateToken();
    await db
      .prepare(
        `UPDATE subscribers SET status = 'pending', confirm_token = ?, source = ?, updated_at = ?, confirm_sent_at = NULL
         WHERE id = ?`
      )
      .bind(token, init.source ?? existing.source, now, existing.id)
      .run();
    return { ...existing, status: "pending", confirm_token: token, source: init.source ?? existing.source, updated_at: now, confirm_sent_at: null };
  }

  return existing;
}

export async function markConfirmSent(db: D1Database, id: number): Promise<void> {
  const now = Date.now();
  await db.prepare(`UPDATE subscribers SET confirm_sent_at = ?, updated_at = ? WHERE id = ?`).bind(now, now, id).run();
}

/**
 * Confirm by token. Idempotent: an already-confirmed row returns true.
 * An unsubscribed row or unknown token returns false (the old confirm link
 * must not silently re-subscribe someone who left).
 */
export async function confirmSubscriber(db: D1Database, token: string): Promise<boolean> {
  const now = Date.now();
  const updated = await db
    .prepare(
      `UPDATE subscribers SET status = 'confirmed', confirmed_at = ?, updated_at = ?
       WHERE confirm_token = ? AND status = 'pending'
       RETURNING id`
    )
    .bind(now, now, token)
    .first<{ id: number }>();
  if (updated) return true;
  const row = await db
    .prepare(`SELECT status FROM subscribers WHERE confirm_token = ? LIMIT 1`)
    .bind(token)
    .first<{ status: SubscriberStatus }>();
  return row?.status === "confirmed";
}

/** Unsubscribe by token. Idempotent: an already-unsubscribed row returns true. */
export async function unsubscribeSubscriber(db: D1Database, token: string): Promise<boolean> {
  const now = Date.now();
  const updated = await db
    .prepare(
      `UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ?
       WHERE unsubscribe_token = ? AND status != 'unsubscribed'
       RETURNING id`
    )
    .bind(now, now, token)
    .first<{ id: number }>();
  if (updated) return true;
  const row = await db
    .prepare(`SELECT id FROM subscribers WHERE unsubscribe_token = ? LIMIT 1`)
    .bind(token)
    .first<{ id: number }>();
  return !!row;
}

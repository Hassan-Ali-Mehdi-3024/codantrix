/**
 * Field notes list (board task O3). Implements the subscribe API contract in
 * brand/SHIFT-SPEC.md exactly.
 *
 *   POST /api/subscribe                         form or JSON: email, source, website (honeypot)
 *     form → 303 /field-notes/check-email/ | /field-notes/thanks/ | /field-notes/error/
 *     JSON → { ok, status: "check-email" | "thanks" | "invalid" | "rate-limited" }
 *   GET  /api/subscribe/confirm?token=…         → 303 /field-notes/confirmed/ (or /field-notes/error/)
 *   GET  /api/subscribe/unsubscribe?token=…     → 303 /field-notes/unsubscribed/ (or /field-notes/error/)
 *   POST /api/subscribe/unsubscribe?token=…     → 200 (RFC 8058 one-click from mail clients)
 *
 * Honest degrade: "check-email" only when a confirmation (or already-on-the-
 * list notice) was actually accepted by Resend, now or in the last few
 * minutes. Without RESEND_API_KEY, or if the send fails, the signup is kept
 * as 'pending' and the visitor lands on /field-notes/thanks/.
 *
 * Honeypot: a filled `website` field gets the same response a real signup
 * would get, and nothing is stored or sent.
 */

import type { D1Database } from "@cloudflare/workers-types";
import type { Env } from "../types";
import { checkRateLimit } from "../lib/db";
import { isAllowedOrigin } from "../lib/cors";
import { normalizeSource } from "../lib/leads";
import {
  buildFieldNotesAlreadyEmail,
  buildFieldNotesConfirmEmail,
  sendEmail,
  type EmailMessage,
} from "../lib/email";
import {
  RESEND_THROTTLE_MS,
  TOKEN_RX,
  confirmSubscriber,
  markConfirmSent,
  unsubscribeSubscriber,
  upsertSubscriber,
  type SubscriberRow,
} from "../lib/subscribers";

type SubscribeStatus = "check-email" | "thanks" | "invalid" | "rate-limited";

const REDIRECTS: Record<SubscribeStatus, string> = {
  "check-email": "/field-notes/check-email/",
  thanks: "/field-notes/thanks/",
  invalid: "/field-notes/error/",
  "rate-limited": "/field-notes/error/",
};

const SUBSCRIBE_RATE_LIMIT_PER_MIN = 5;
const TOKEN_RATE_LIMIT_PER_MIN = 30;
const MAX_EMAIL_CHARS = 254;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ============ POST /api/subscribe ============

export async function handleSubscribe(request: Request, env: Env): Promise<Response> {
  const ct = (request.headers.get("content-type") ?? "").toLowerCase();
  const isJson = ct.includes("application/json");

  const respond = (status: SubscribeStatus): Response =>
    isJson ? jsonResult(status) : redirect(REDIRECTS[status]);

  if (!isAllowedOrigin(request)) return respond("invalid");

  // ---- parse ----
  let email = "";
  let source: string | null = null;
  let honeypot = "";
  try {
    if (isJson) {
      const body = (await request.json()) as Record<string, unknown> | null;
      email = String(body?.["email"] ?? "");
      source = normalizeSource(body?.["source"]);
      honeypot = String(body?.["website"] ?? "");
    } else {
      const form = await request.formData();
      email = String(form.get("email") ?? "");
      source = normalizeSource(form.get("source"));
      honeypot = String(form.get("website") ?? "");
    }
  } catch {
    return respond("invalid");
  }

  const apiKey = env.RESEND_API_KEY;

  // ---- honeypot: look exactly like a real signup, store nothing ----
  if (honeypot.trim() !== "") {
    return respond(apiKey ? "check-email" : "thanks");
  }

  // ---- validate ----
  email = email.trim().toLowerCase();
  if (!email || email.length > MAX_EMAIL_CHARS || !EMAIL_RX.test(email)) {
    return respond("invalid");
  }

  // ---- rate limit (same per-IP minute buckets as /api/lead) ----
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const rl = await checkRateLimit(env.DB, `subscribe:${ip}`, SUBSCRIBE_RATE_LIMIT_PER_MIN);
  if (!rl.allowed) return respond("rate-limited");

  // ---- store ----
  let row: SubscriberRow;
  try {
    row = await upsertSubscriber(env.DB, {
      email,
      source,
      ipCountry: request.headers.get("cf-ipcountry") ?? null,
    });
  } catch (e) {
    console.error("subscribe store failed", (e as Error).message);
    return respond("invalid");
  }

  // ---- email (double opt-in) ----
  if (!apiKey) {
    // No provider: stored as pending; confirm_sent_at stays NULL so these
    // rows can be sent a confirmation once email is configured.
    return respond("thanks");
  }
  return respond(await sendSubscribeEmail(env.DB, apiKey, request, row));
}

async function sendSubscribeEmail(
  db: D1Database,
  apiKey: string,
  request: Request,
  row: SubscriberRow
): Promise<"check-email" | "thanks"> {
  // A confirmation/notice went out moments ago: don't send another (stops
  // anyone from mail-bombing an address through the form), but it's still
  // true that there's an email to check.
  if (row.confirm_sent_at && Date.now() - row.confirm_sent_at < RESEND_THROTTLE_MS) {
    return "check-email";
  }

  const origin = new URL(request.url).origin;
  const unsubscribeUrl = `${origin}/api/subscribe/unsubscribe?token=${encodeURIComponent(row.unsubscribe_token)}`;

  let message: EmailMessage;
  if (row.status === "confirmed") {
    message = buildFieldNotesAlreadyEmail({ toEmail: row.email, unsubscribeUrl });
  } else if (row.status === "pending" && row.confirm_token) {
    const confirmUrl = `${origin}/api/subscribe/confirm?token=${encodeURIComponent(row.confirm_token)}`;
    message = buildFieldNotesConfirmEmail({ toEmail: row.email, confirmUrl, unsubscribeUrl });
  } else {
    return "thanks";
  }

  const sent = await sendEmail(apiKey, message);
  if (!sent.ok) {
    console.error("subscribe email failed", row.id, sent.status, sent.error);
    return "thanks";
  }
  await markConfirmSent(db, row.id).catch((e) => console.error("markConfirmSent failed", (e as Error).message));
  return "check-email";
}

// ============ GET /api/subscribe/confirm ============

export async function handleSubscribeConfirm(request: Request, env: Env): Promise<Response> {
  const token = await readToken(request, env);
  if (!token) return redirect("/field-notes/error/");
  const ok = await confirmSubscriber(env.DB, token);
  return redirect(ok ? "/field-notes/confirmed/" : "/field-notes/error/");
}

// ============ GET|POST /api/subscribe/unsubscribe ============

export async function handleSubscribeUnsubscribe(request: Request, env: Env): Promise<Response> {
  const token = await readToken(request, env);
  const ok = token ? await unsubscribeSubscriber(env.DB, token) : false;

  if (request.method === "POST") {
    // One-click unsubscribe (List-Unsubscribe-Post). Mail clients don't
    // follow redirects here; a plain status is what they expect.
    return new Response(ok ? "Unsubscribed." : "Unknown or malformed link.", {
      status: ok ? 200 : 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return redirect(ok ? "/field-notes/unsubscribed/" : "/field-notes/error/");
}

// ============ Helpers ============

/** Validated token from ?token=…, or null (malformed or rate-limited). */
async function readToken(request: Request, env: Env): Promise<string | null> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const rl = await checkRateLimit(env.DB, `subscribe-token:${ip}`, TOKEN_RATE_LIMIT_PER_MIN);
  if (!rl.allowed) return null;
  const token = (new URL(request.url).searchParams.get("token") ?? "").trim().toLowerCase();
  return TOKEN_RX.test(token) ? token : null;
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

function jsonResult(status: SubscribeStatus): Response {
  const ok = status === "check-email" || status === "thanks";
  const code = ok ? 200 : status === "rate-limited" ? 429 : 400;
  return new Response(JSON.stringify({ ok, status }), {
    status: code,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

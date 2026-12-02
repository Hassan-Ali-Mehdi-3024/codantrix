/**
 * POST /api/lead
 *
 * Standalone lead capture (works with or without an active conversation).
 * The chat assistant has its own capture_lead tool; this route exists for
 * the "Email follow-up instead" form that visitors who skip the chat may
 * still want.
 *
 * Request body:
 *   {
 *     email: string,
 *     name?: string,
 *     context?: string,
 *     conversation_id?: string, // optional — if visitor was in a chat
 *     source?: string,          // optional — page/form slug, default 'form'
 *     heard_from?: string       // optional — "how did you hear about us"
 *   }
 *
 * Response: JSON { ok, inserted, message, confirmation } on success, or
 * { ok: false, error } on validation / rate-limit failure.
 *   confirmation: "queued" when a confirmation email was handed to Resend
 *   (in the background, after the response), "none" when email is not
 *   configured or the lead was a duplicate. The UI must only say "check your
 *   inbox" for "queued".
 *
 * On insert, contact@codantrix.com gets a notification and the lead gets a
 * short confirmation (worker/lib/leads.ts → notifyNewLead), via waitUntil.
 */

import type { Env } from "../types";
import { checkRateLimit, insertLead } from "../lib/db";
import { isAllowedOrigin } from "../lib/cors";
import { normalizeSource, notifyNewLead } from "../lib/leads";

const MAX_FIELD_CHARS = 500;
const RATE_LIMIT_PER_MIN = 5;
const DEFAULT_SOURCE = "form";

export async function handleLead(
  request: Request,
  env: Env,
  ctx?: ExecutionContext
): Promise<Response> {
  // Origin enforcement (same-origin, allowlisted, or no Origin at all)
  if (!isAllowedOrigin(request)) {
    return jsonError(403, "origin-not-allowed");
  }

  let body: {
    email?: string;
    name?: string;
    context?: string;
    conversation_id?: string;
    source?: string;
    heard_from?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid-json");
  }

  const email = String(body?.email ?? "").trim().toLowerCase();
  const name = String(body?.name ?? "").trim().slice(0, MAX_FIELD_CHARS) || null;
  const context = String(body?.context ?? "").trim().slice(0, MAX_FIELD_CHARS) || null;
  const conversationId = String(body?.conversation_id ?? "").trim() || null;
  const source = normalizeSource(body?.source) ?? DEFAULT_SOURCE;
  const heardFrom = String(body?.heard_from ?? "").trim().slice(0, 200) || null;

  if (!email) return jsonError(400, "email-required");
  if (email.length > MAX_FIELD_CHARS) return jsonError(400, "email-too-long");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError(400, "email-format-invalid");
  }

  // Rate limit by IP
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const rl = await checkRateLimit(env.DB, `lead:${ip}`, RATE_LIMIT_PER_MIN);
  if (!rl.allowed) {
    return jsonError(429, "rate-limited", {
      limit_per_min: RATE_LIMIT_PER_MIN,
      retry_after_s: 60,
    });
  }

  const result = await insertLead(env.DB, {
    conversationId,
    email,
    name,
    context,
    source,
    heardFrom,
  });

  // Notify in the background. Only an inserted lead triggers mail, so the
  // 24h dedupe also stops repeat confirmations to the same address.
  let confirmation: "queued" | "none" = "none";
  if (result.inserted && env.RESEND_API_KEY) {
    const job = notifyNewLead(env.RESEND_API_KEY, {
      id: result.id ?? null,
      email,
      name,
      context,
      source,
      heardFrom,
      conversationId,
      createdAt: result.createdAt ?? Date.now(),
    });
    if (ctx?.waitUntil) ctx.waitUntil(job);
    else await job;
    confirmation = "queued";
  }

  return new Response(
    JSON.stringify({
      ok: true,
      inserted: result.inserted,
      confirmation,
      message: result.inserted
        ? "Saved. Hassan will follow up within one business day."
        : "Already on file from the last 24 hours. We'll be in touch.",
    }),
    {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
    }
  );
}

function jsonError(
  status: number,
  error: string,
  extra: Record<string, unknown> = {}
): Response {
  return new Response(
    JSON.stringify({ ok: false, error, ...extra }),
    {
      status,
      headers: { "content-type": "application/json; charset=utf-8" },
    }
  );
}

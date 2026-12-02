/**
 * Resend client wrapper. Sends transactional email via api.resend.com.
 *
 * Used for:
 *   - magic-link sign-in for /admin/writing (Phase W1)
 *   - comment-email verification (Phase W4)
 *   - new-lead notification to contact@ + lead confirmation (brand shift, O1)
 *   - field notes double opt-in (brand shift, O3)
 *
 * Every caller must handle a missing RESEND_API_KEY: nothing here throws,
 * and no route may tell a visitor "we emailed you" unless a send was made.
 *
 * Resend free tier: 3K/month, 100/day. More than enough for our volume —
 * a handful of admin sign-ins per week + occasional commenter verifications.
 *
 * Sender: noreply@codantrix.com (DNS verified per project_writing_system_spec.md).
 * Reply-to: contact@codantrix.com so any auto-replies route to the inbox.
 */

const RESEND_API = "https://api.resend.com/emails";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;          // plaintext fallback (required by Resend for deliverability)
  /** Overrides the default reply-to (contact@codantrix.com). */
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe on field notes mail. */
  headers?: Record<string, string>;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;           // Resend message id
  error?: string;
  status?: number;
}

/**
 * Send an email via Resend. Caller supplies html + text; we attach the
 * standard sender/reply-to. Returns ok=false (with error string) on any
 * non-200 — caller decides whether to surface or log silently.
 */
export async function sendEmail(
  apiKey: string,
  message: EmailMessage
): Promise<SendEmailResult> {
  const body: Record<string, unknown> = {
    from: "Codantrix Labs <noreply@codantrix.com>",
    reply_to: message.replyTo ?? "contact@codantrix.com",
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  if (message.headers && Object.keys(message.headers).length > 0) {
    body["headers"] = message.headers;
  }

  let res: Response;
  try {
    res = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    return { ok: false, error: `network: ${(e as Error).message}` };
  }

  // Resend returns 200 with { id } on success, 4xx/5xx with { message } on error.
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // empty body is acceptable on some 4xx — fall through
  }

  if (res.ok) {
    const id = typeof json === "object" && json && "id" in json ? String((json as { id: unknown }).id) : undefined;
    return { ok: true, id, status: res.status };
  }

  const error =
    typeof json === "object" && json && "message" in json
      ? String((json as { message: unknown }).message)
      : `http ${res.status}`;
  return { ok: false, error, status: res.status };
}

// ============ Templates ============

/**
 * Build the magic-link sign-in email. Plain wording — no marketing, no logo
 * (yet), no tracking pixels. Link is single-use, 15-min TTL on server side.
 */
export function buildMagicLinkEmail(opts: {
  toEmail: string;
  signInUrl: string;
  ttlMinutes: number;
  requestIpCountry?: string | null;
}): EmailMessage {
  const { toEmail, signInUrl, ttlMinutes, requestIpCountry } = opts;
  const safeUrl = signInUrl;          // built server-side, already absolute
  const ttl = `${ttlMinutes} minute${ttlMinutes === 1 ? "" : "s"}`;
  const fromCountry = requestIpCountry ? ` from ${requestIpCountry}` : "";

  const text = [
    `Sign in to Codantrix Labs admin.`,
    ``,
    `Click the link below within ${ttl} to sign in:`,
    safeUrl,
    ``,
    `If you didn't request this${fromCountry}, ignore this email — no account action`,
    `was taken. The link is single-use and will expire automatically.`,
    ``,
    `— Codantrix Labs`,
  ].join("\n");

  // Inline-styled HTML — many clients strip <style>. Keep it monochrome and
  // boring on purpose; this is auth, not marketing.
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f4ee;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:48px 24px;color:#1a1a1a;">
    <p style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b6b6b;margin:0 0 24px;">Codantrix Labs admin</p>
    <h1 style="font-size:24px;line-height:1.25;font-weight:600;margin:0 0 16px;">Sign in</h1>
    <p style="font-size:15px;line-height:1.55;margin:0 0 24px;">Click the button below within ${ttl} to sign in. The link is single-use.</p>
    <p style="margin:0 0 32px;">
      <a href="${safeUrl}" style="display:inline-block;padding:14px 22px;background:#1a1a1a;color:#fafaf6;text-decoration:none;font-size:14px;border-radius:2px;">Sign in to admin</a>
    </p>
    <p style="font-size:13px;line-height:1.55;color:#6b6b6b;margin:0 0 8px;">Or paste this URL into your browser:</p>
    <p style="font-size:12px;line-height:1.5;word-break:break-all;color:#3a3a3a;margin:0 0 32px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${safeUrl}</p>
    <p style="font-size:12px;line-height:1.55;color:#6b6b6b;margin:0;">If you didn't request this${fromCountry}, ignore this email. No account action was taken.</p>
  </div>
</body></html>`;

  return { to: toEmail, subject: "Sign in to Codantrix Labs admin", html, text };
}

/**
 * Build the comment-email-verification email. Sent the first time a fresh
 * email address posts a comment. Once clicked, the comment is promoted from
 * 'pending_unverified' to 'pending' (awaiting Hassan's moderation), and the
 * email is cached in verified_emails for 90 days.
 */
export function buildCommentVerifyEmail(opts: {
  toEmail: string;
  verifyUrl: string;
  postTitle: string;
  ttlHours: number;
}): EmailMessage {
  const { toEmail, verifyUrl, postTitle, ttlHours } = opts;
  const ttl = `${ttlHours} hour${ttlHours === 1 ? "" : "s"}`;

  const text = [
    `Confirm your comment on Codantrix Labs.`,
    ``,
    `You commented on: ${postTitle}`,
    ``,
    `Click the link below within ${ttl} to confirm your email and submit your`,
    `comment for moderation:`,
    verifyUrl,
    ``,
    `If you didn't post this, ignore this email — nothing was published.`,
    ``,
    `— Codantrix Labs`,
  ].join("\n");

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f4ee;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:48px 24px;color:#1a1a1a;">
    <p style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b6b6b;margin:0 0 24px;">Codantrix Labs · Comment</p>
    <h1 style="font-size:22px;line-height:1.3;font-weight:600;margin:0 0 12px;">Confirm your comment</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 8px;color:#3a3a3a;">You commented on:</p>
    <p style="font-size:15px;line-height:1.4;font-weight:600;margin:0 0 24px;">${escapeForEmail(postTitle)}</p>
    <p style="font-size:15px;line-height:1.55;margin:0 0 24px;">Click the button below within ${ttl} to confirm your email and submit your comment for moderation.</p>
    <p style="margin:0 0 32px;">
      <a href="${verifyUrl}" style="display:inline-block;padding:14px 22px;background:#1a1a1a;color:#fafaf6;text-decoration:none;font-size:14px;border-radius:2px;">Confirm comment</a>
    </p>
    <p style="font-size:13px;line-height:1.55;color:#6b6b6b;margin:0 0 8px;">Or paste this URL into your browser:</p>
    <p style="font-size:12px;line-height:1.5;word-break:break-all;color:#3a3a3a;margin:0 0 32px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${verifyUrl}</p>
    <p style="font-size:12px;line-height:1.55;color:#6b6b6b;margin:0;">If you didn't post this, ignore this email — nothing was published.</p>
  </div>
</body></html>`;

  return { to: toEmail, subject: "Confirm your comment on Codantrix Labs", html, text };
}

function escapeForEmail(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============ Brand shift templates (2026-09-23) ============
//
// Visitor-facing mail uses the "paper" ground: #FFFCF0 background, #1C1E21
// ink, #C44A1F for orange text, #FF6B35 buttons with #1C1E21 text, Outfit
// (display) + Poppins (body) with safe fallbacks. Table layout + inline
// styles because most clients strip <style>. The wordmark is text-only; the
// mark is a 48×23 PNG hosted on the site (produced by the design agent).

const SITE = "https://labs.codantrix.com";
const MARK_URL = `${SITE}/assets/brand/email-mark.png`;
const MANIFESTO = "Built and published in the open.";

const PAPER = "#FFFCF0";
const INK = "#1C1E21";
const ORANGE_TEXT = "#C44A1F";
const BUTTON = "#FF6B35";
const INK_SOFT = "#6B6C69";   // INK at ~65% on PAPER, as a solid hex (Outlook ignores rgba)
const HAIRLINE = "#DFDDD3";   // INK at ~14% on PAPER
const FONT_DISPLAY = "'Outfit', 'Segoe UI', Helvetica, Arial, sans-serif";
const FONT_BODY = "'Poppins', 'Segoe UI', Helvetica, Arial, sans-serif";

function paperShell(opts: {
  title: string;
  preheader: string;
  content: string;
  footerExtra?: string;
}): string {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeForEmail(opts.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600&amp;family=Poppins:wght@400;500&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAPER};">${escapeForEmail(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};">
<tr><td align="center" style="padding:40px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
  <tr><td style="padding:0 0 36px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding:0 12px 0 0;vertical-align:middle;"><img src="${MARK_URL}" width="48" height="23" alt="Codantrix Labs mark" style="display:block;border:0;outline:none;text-decoration:none;width:48px;height:23px;"></td>
      <td style="vertical-align:middle;font-family:${FONT_DISPLAY};font-size:13px;font-weight:600;letter-spacing:0.12em;color:${INK};white-space:nowrap;">CODANTRIX <span style="color:${ORANGE_TEXT};">&middot;</span> LABS</td>
    </tr></table>
  </td></tr>
  <tr><td style="font-family:${FONT_BODY};color:${INK};font-size:15px;line-height:1.65;">
${opts.content}
  </td></tr>
  <tr><td style="padding:40px 0 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="border-top:1px solid ${HAIRLINE};padding:20px 0 0;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:${INK_SOFT};">
        <p style="margin:0 0 6px;font-family:${FONT_DISPLAY};font-size:14px;font-weight:500;color:${INK};">${MANIFESTO}</p>
        <p style="margin:0 0 6px;">Codantrix Labs &middot; Lahore, Pakistan &middot; <a href="${SITE}/" style="color:${INK_SOFT};">labs.codantrix.com</a></p>
        ${opts.footerExtra ?? ""}
      </td>
    </tr></table>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function paperEyebrow(text: string): string {
  return `<p style="margin:0 0 14px;font-family:${FONT_BODY};font-size:11px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;color:${ORANGE_TEXT};">${escapeForEmail(text)}</p>`;
}

function paperHeading(text: string): string {
  return `<h1 style="margin:0 0 16px;font-family:${FONT_DISPLAY};font-size:28px;line-height:1.2;font-weight:600;letter-spacing:-0.02em;color:${INK};">${escapeForEmail(text)}</h1>`;
}

function paperButton(href: string, label: string): string {
  // Table cell carries the fill so Outlook (no border-radius / padding on <a>)
  // still renders a solid button.
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;"><tr>
  <td bgcolor="${BUTTON}" style="background:${BUTTON};border-radius:999px;">
    <a href="${escapeForEmail(href)}" style="display:inline-block;padding:14px 26px;font-family:${FONT_BODY};font-size:15px;font-weight:500;line-height:1;color:${INK};text-decoration:none;border-radius:999px;">${escapeForEmail(label)}</a>
  </td>
</tr></table>`;
}

function paperFallbackLink(href: string): string {
  return `<p style="margin:0 0 6px;font-size:13px;color:${INK_SOFT};">Or paste this link into your browser:</p>
<p style="margin:0 0 24px;font-size:12px;line-height:1.5;word-break:break-all;color:${INK};font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${escapeForEmail(href)}</p>`;
}

/**
 * Field notes double opt-in. Sent on signup (and re-signup) while the row is
 * pending. The unsubscribe link works before and after confirmation.
 */
export function buildFieldNotesConfirmEmail(opts: {
  toEmail: string;
  confirmUrl: string;
  unsubscribeUrl: string;
}): EmailMessage {
  const { toEmail, confirmUrl, unsubscribeUrl } = opts;
  const text = [
    `Confirm your Codantrix Labs field notes.`,
    ``,
    `One email a month from the lab. No pitch.`,
    `Confirm this address and the next issue comes here:`,
    confirmUrl,
    ``,
    `Didn't sign up? Ignore this email. Nothing happens until you confirm.`,
    ``,
    `${MANIFESTO}`,
    `Codantrix Labs · Lahore, Pakistan · labs.codantrix.com`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  const html = paperShell({
    title: "Confirm your field notes",
    preheader: "One click and you're on the list. One email a month, no pitch.",
    content: `${paperEyebrow("Field notes")}
${paperHeading("Confirm your subscription.")}
<p style="margin:0 0 24px;">One email a month from the lab. No pitch. Confirm this address and the next issue comes here.</p>
${paperButton(confirmUrl, "Confirm subscription")}
${paperFallbackLink(confirmUrl)}
<p style="margin:0;font-size:13px;color:${INK_SOFT};">Didn't sign up? Ignore this email. Nothing happens until you confirm.</p>`,
    footerExtra: `<p style="margin:0;">You're getting this because this address was entered at labs.codantrix.com. <a href="${escapeForEmail(unsubscribeUrl)}" style="color:${ORANGE_TEXT};">Unsubscribe</a>.</p>`,
  });

  return {
    to: toEmail,
    subject: "Confirm your Codantrix Labs field notes",
    html,
    text,
    headers: listUnsubscribeHeaders(unsubscribeUrl),
  };
}

/**
 * Sent when an already-confirmed address signs up again. Keeps the public
 * response identical for new and existing subscribers (no list enumeration)
 * while staying honest: the page says "check your email" and an email exists.
 */
export function buildFieldNotesAlreadyEmail(opts: {
  toEmail: string;
  unsubscribeUrl: string;
}): EmailMessage {
  const { toEmail, unsubscribeUrl } = opts;
  const text = [
    `You're already on the Codantrix Labs field notes list.`,
    ``,
    `This address was entered again at labs.codantrix.com. It's already`,
    `confirmed, so there's nothing to do. The next issue comes here.`,
    ``,
    `${MANIFESTO}`,
    `Codantrix Labs · Lahore, Pakistan · labs.codantrix.com`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  const html = paperShell({
    title: "You're already on the list",
    preheader: "Nothing to do. The next issue comes here.",
    content: `${paperEyebrow("Field notes")}
${paperHeading("You're already on the list.")}
<p style="margin:0 0 16px;">This address was entered again at labs.codantrix.com. It's already confirmed, so there's nothing to do. The next issue comes here.</p>
<p style="margin:0;font-size:13px;color:${INK_SOFT};">Didn't do this? Ignore this email. Nothing has changed.</p>`,
    footerExtra: `<p style="margin:0;"><a href="${escapeForEmail(unsubscribeUrl)}" style="color:${ORANGE_TEXT};">Unsubscribe</a> from field notes.</p>`,
  });

  return {
    to: toEmail,
    subject: "You're already on the Codantrix Labs field notes list",
    html,
    text,
    headers: listUnsubscribeHeaders(unsubscribeUrl),
  };
}

function listUnsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  // RFC 8058 one-click: mail clients POST to the URL (handled by the worker).
  return {
    "List-Unsubscribe": `<${unsubscribeUrl}>, <mailto:contact@codantrix.com?subject=unsubscribe>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export interface LeadEmailData {
  id: number | null;
  email: string;
  name: string | null;
  context: string | null;
  source: string | null;
  heardFrom: string | null;
  conversationId: string | null;
  createdAt: number;
}

/**
 * Confirmation to the person who left their email. Transactional (they asked
 * for a follow-up), so no unsubscribe link; they are not added to any list.
 */
export function buildLeadConfirmationEmail(lead: LeadEmailData): EmailMessage {
  const firstName = (lead.name ?? "").trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? `Got it, ${firstName}.` : "Got it.";
  const context = (lead.context ?? "").trim().slice(0, 500);

  const text = [
    greeting,
    ``,
    `Hassan replies within one business day, from contact@codantrix.com.`,
    `Reply to this email to add anything.`,
    ...(context ? [``, `What you told us:`, context] : []),
    ``,
    `${MANIFESTO}`,
    `Codantrix Labs · Lahore, Pakistan · labs.codantrix.com`,
  ].join("\n");

  const contextBlock = context
    ? `<p style="margin:0 0 6px;font-size:13px;color:${INK_SOFT};">What you told us:</p>
<p style="margin:0 0 24px;padding:0 0 0 14px;border-left:2px solid ${BUTTON};white-space:pre-wrap;">${escapeForEmail(context)}</p>`
    : "";

  const html = paperShell({
    title: "Got it",
    preheader: "Hassan replies within one business day.",
    content: `${paperEyebrow("Codantrix Labs")}
${paperHeading(greeting)}
<p style="margin:0 0 24px;">Hassan replies within one business day, from contact@codantrix.com. Reply to this email to add anything.</p>
${contextBlock}`,
    footerExtra: `<p style="margin:0;">You're getting this because you asked Codantrix Labs to follow up. We don't add you to any list.</p>`,
  });

  return { to: lead.email, subject: "Got it. Hassan replies within one business day", html, text };
}

/**
 * Internal notification to contact@codantrix.com. Plain on purpose. Reply-to
 * is the lead, so hitting reply answers them directly.
 */
export function buildLeadNotificationEmail(lead: LeadEmailData, notifyTo: string): EmailMessage {
  const adminUrl = lead.id ? `${SITE}/admin/leads/${lead.id}` : `${SITE}/admin/leads/`;
  const who = lead.name ? `${lead.name} <${lead.email}>` : lead.email;
  const rows: Array<[string, string]> = [
    ["Name", lead.name ?? "—"],
    ["Email", lead.email],
    ["Source", lead.source ?? "—"],
    ["Heard from", lead.heardFrom ?? "—"],
    ["Context", lead.context ?? "—"],
    ["Conversation", lead.conversationId ?? "—"],
    ["Received", new Date(lead.createdAt).toISOString().replace("T", " ").slice(0, 16) + " UTC"],
  ];

  const text = [
    `New lead${lead.id ? ` #${lead.id}` : ""}`,
    ``,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ``,
    `Open in admin: ${adminUrl}`,
    `Reply to this email to answer ${lead.email} directly.`,
  ].join("\n");

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#ffffff;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1a1a1a;">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
    <p style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b6b6b;margin:0 0 12px;">New lead${lead.id ? ` #${lead.id}` : ""}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;font-size:14px;line-height:1.5;margin:0 0 24px;">
      ${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 16px 6px 0;color:#6b6b6b;vertical-align:top;white-space:nowrap;">${escapeForEmail(k)}</td><td style="padding:6px 0;vertical-align:top;white-space:pre-wrap;">${escapeForEmail(v)}</td></tr>`
        )
        .join("\n      ")}
    </table>
    <p style="margin:0 0 12px;"><a href="${adminUrl}" style="display:inline-block;padding:11px 18px;background:#1a1a1a;color:#fafaf6;text-decoration:none;font-size:14px;border-radius:2px;">Open in admin</a></p>
    <p style="font-size:12px;color:#6b6b6b;margin:0;">Reply to this email to answer ${escapeForEmail(lead.email)} directly.</p>
  </div>
</body></html>`;

  return {
    to: notifyTo,
    subject: `New lead: ${who}${lead.source ? ` via ${lead.source}` : ""}`,
    html,
    text,
    replyTo: lead.email,
  };
}

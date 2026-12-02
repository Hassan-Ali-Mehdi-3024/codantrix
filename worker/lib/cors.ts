/**
 * CORS allowlist for the Codantrix Labs Worker.
 *
 * Since the brand shift (2026-09-23) the site and the API are same-origin:
 * labs.codantrix.com serves static pages and /api/* from one Worker, so the
 * site's own fetches and form posts need no CORS at all. Browsers still send
 * an Origin header on same-origin POSTs, so every Origin check here also
 * accepts the request's own origin (this is what keeps local `wrangler dev`
 * on any port working).
 *
 * The allowlist remains for cross-origin callers: the /book widget still
 * calls the workers.dev host until site/book/index.html switches to
 * same-origin, and that call carries Origin https://labs.codantrix.com.
 *
 * Strategy: echo the Origin header back ONLY if it's allowed — never reflect
 * arbitrary origins. Same approach for OPTIONS preflight. Requests with no
 * Origin (curl, server-to-server) get no CORS headers and are not blocked.
 */

const ALLOWED_ORIGINS = new Set<string>([
  "https://labs.codantrix.com",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
]);

function sameOrigin(request: Request, origin: string): boolean {
  try {
    return new URL(request.url).origin === origin;
  } catch {
    return false;
  }
}

function pickAllowedOrigin(request: Request): string | null {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  return ALLOWED_ORIGINS.has(origin) || sameOrigin(request, origin) ? origin : null;
}

/**
 * Origin gate for state-changing routes (lead, chat, subscribe). True when
 * there is no Origin header (non-browser caller), when the Origin is the
 * request's own origin, or when it's on the allowlist.
 */
export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(origin) || sameOrigin(request, origin);
}

/**
 * Build the CORS headers to attach to a response. Returns an empty object
 * if the request's Origin isn't allowlisted (so non-browser callers like
 * curl still work, but rogue sites can't read responses).
 */
export function corsHeaders(request: Request): Record<string, string> {
  const allowed = pickAllowedOrigin(request);
  if (!allowed) return {};
  return {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}

/**
 * Handle CORS preflight (OPTIONS). Returns 204 with allow headers if the
 * Origin is allowlisted, 403 otherwise. Call this from the dispatcher
 * before route matching for OPTIONS requests on /api/*.
 */
export function handlePreflight(request: Request): Response {
  const headers = corsHeaders(request);
  if (Object.keys(headers).length === 0) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, { status: 204, headers });
}

/**
 * Wrap a Response to attach CORS headers in-place. Useful for routes that
 * already constructed their Response (with Content-Type etc.) and just
 * need CORS appended.
 */
export function withCors(response: Response, request: Request): Response {
  const cors = corsHeaders(request);
  if (Object.keys(cors).length === 0) return response;
  const merged = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) merged.set(k, v);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: merged,
  });
}

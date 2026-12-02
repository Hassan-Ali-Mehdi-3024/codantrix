/**
 * POST /api/chat
 *
 * Streams a chat response from the LLM (OpenRouter Gemma 4 31B IT) with
 * tool-calling against the lab knowledge base (get_info only since 2026-12-02).
 * Logs the conversation + every message + every tool call to D1.
 *
 * Request body:
 *   {
 *     conversation_id?: string,   // omit on first turn; server creates one
 *     message: string             // <= 1000 chars
 *   }
 *
 * Response: text/event-stream of JSON-encoded ChatStreamEvent. See
 * worker/lib/groq.ts for the event shape.
 *
 * Limits enforced (free tier safe):
 *   - per-IP rate limit: 20 req/min on this route
 *   - per-conversation cap: 20 turns
 *   - per-message cap: 1000 characters
 *   - tool-call loop cap: 5 iterations
 */

import type { Env } from "../types";
import { runChatLoop, SSEWriter, type GroqMessage } from "../lib/llm";
import { TOOL_SCHEMAS, runTool, type ToolContext } from "../lib/tools";
import { SYSTEM_PROMPT } from "../system-prompt";
import {
  addMessage,
  bumpMessageCount,
  checkRateLimit,
  createConversation,
  getConversationMessageCount,
} from "../lib/db";
import { isAllowedOrigin } from "../lib/cors";
import { notifyNewLead } from "../lib/leads";

const MAX_MESSAGE_CHARS = 1000;
const MAX_TURNS = 20;
const RATE_LIMIT_PER_MIN = 20;

export async function handleChat(
  request: Request,
  env: Env,
  ctx?: ExecutionContext
): Promise<Response> {
  // Origin enforcement (browser CORS already blocks reads, this also blocks
  // server-to-server abuse: only requests from the same origin, an
  // allowlisted Origin, or with no Origin at all from non-browser tooling
  // are accepted).
  if (!isAllowedOrigin(request)) {
    return jsonError(403, "origin-not-allowed");
  }

  // Body parse + validate
  let body: { conversation_id?: string; message?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid-json");
  }
  const userMessage = (body?.message ?? "").trim();
  if (!userMessage) return jsonError(400, "message-required");
  if (userMessage.length > MAX_MESSAGE_CHARS) {
    return jsonError(400, `message-too-long (max ${MAX_MESSAGE_CHARS} chars)`);
  }

  // Secret check
  if (!env.LLM_API_KEY) {
    return jsonError(503, "chat-not-configured", {
      hint: "LLM_API_KEY secret not set. Run: wrangler secret put LLM_API_KEY",
    });
  }

  // Rate limit by IP
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const rl = await checkRateLimit(env.DB, `chat:${ip}`, RATE_LIMIT_PER_MIN);
  if (!rl.allowed) {
    return jsonError(429, "rate-limited", {
      limit_per_min: RATE_LIMIT_PER_MIN,
      retry_after_s: 60,
    });
  }

  // Conversation: load or create
  const ipCountry = request.headers.get("cf-ipcountry");
  const userAgent = request.headers.get("user-agent");
  let conversationId = body.conversation_id?.trim() || "";
  let history: GroqMessage[] = [];

  if (conversationId) {
    const count = await getConversationMessageCount(env.DB, conversationId);
    if (count === null) {
      // Stale id — start fresh rather than 404, so the widget doesn't have to retry
      conversationId = await createConversation(env.DB, {
        page: "/book/",
        ipCountry,
        userAgent,
      });
    } else if (count >= MAX_TURNS * 2) {
      return jsonError(429, "conversation-full", {
        max_turns: MAX_TURNS,
        suggestion:
          "Start a new chat, or email contact@codantrix.com.",
      });
    } else {
      history = await loadHistory(env.DB, conversationId);
    }
  } else {
    conversationId = await createConversation(env.DB, {
      page: "/book/",
      ipCountry,
      userAgent,
    });
  }

  // Persist user message before streaming starts (so we don't lose it on disconnect)
  await addMessage(env.DB, {
    conversationId,
    role: "user",
    content: userMessage,
  });
  await bumpMessageCount(env.DB, conversationId, 1);

  // Build the message stack
  const messages: GroqMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    { role: "user", content: userMessage },
  ];

  // SSE pipe. CRITICAL: do NOT await any writer.write() before returning the
  // Response below. TransformStream backpressure means write() resolves only
  // after the readable side is being consumed, which doesn't happen until
  // the runtime starts reading the Response body. Awaiting before return
  // deadlocks (Worker hangs, runtime kills it with 1101).
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const sse = new SSEWriter(writer);

  const toolCtx: ToolContext = {
    db: env.DB,
    conversationId,
    calendlyToken: env.CALENDLY_TOKEN,
    // New lead from capture_lead → email contact@ + confirm to the visitor,
    // in the background. No-op (logged) when RESEND_API_KEY isn't set.
    onLeadInserted: (lead) => {
      const job = notifyNewLead(env.RESEND_API_KEY, lead);
      if (ctx?.waitUntil) ctx.waitUntil(job);
      else void job;
    },
  };

  const loopPromise = (async () => {
    try {
      // First write goes here, AFTER the Response is in flight.
      await sse.send({ type: "meta", conversation_id: conversationId });

      await runChatLoop({
        apiKey: env.LLM_API_KEY,
        model: env.LLM_MODEL,
        messages,
        tools: TOOL_SCHEMAS,
        sse,
        onToolCall: (name, args) => runTool(name, args, toolCtx),
        onToolMessagePersisted: async (name, args, result) => {
          await addMessage(env.DB, {
            conversationId,
            role: "tool",
            content: typeof result === "string" ? result : JSON.stringify(result),
            toolName: name,
            toolArgs: args,
          });
        },
        onFinalAssistant: async (text) => {
          if (text) {
            await addMessage(env.DB, {
              conversationId,
              role: "assistant",
              content: text,
            });
            await bumpMessageCount(env.DB, conversationId, 1);
          }
          await sse.send({ type: "done" });
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "chat-failed";
      await sse.send({ type: "error", message });
    } finally {
      await sse.close();
    }
  })();

  // Keep the Worker alive until the loop finishes, even after the response
  // headers have been returned. Without waitUntil, the runtime is allowed
  // to garbage-collect the isolate as soon as the Response is constructed.
  if (ctx?.waitUntil) {
    ctx.waitUntil(loopPromise);
  } else {
    void loopPromise;
  }

  return new Response(readable, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}

// ============ helpers ============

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

interface HistoryRow {
  role: string;
  content: string;
  tool_name: string | null;
  tool_args: string | null;
}

/**
 * Load the most recent N messages for a conversation, oldest-first.
 * We deliberately don't reconstruct OpenAI tool_call_id chains from history —
 * we only feed back user/assistant content. The model gets fresh tool calls
 * each turn, so dropping prior tool_calls is safe and simpler.
 */
async function loadHistory(
  db: import("@cloudflare/workers-types").D1Database,
  conversationId: string,
  limit = 30
): Promise<GroqMessage[]> {
  const stmt = db
    .prepare(
      `SELECT role, content, tool_name, tool_args
       FROM messages
       WHERE conversation_id = ? AND role IN ('user', 'assistant')
       ORDER BY id DESC
       LIMIT ?`
    )
    .bind(conversationId, limit);
  const result = await stmt.all<HistoryRow>();
  const rows = (result.results ?? []).reverse();
  return rows.map((r) => ({
    role: r.role as "user" | "assistant",
    content: r.content,
  }));
}

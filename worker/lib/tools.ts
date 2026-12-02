/**
 * Tools for the lab assistant (/api/chat).
 *
 * Since 2026-12-02 (proof-only lab) there is one tool, get_info: a read-only
 * dispatcher over worker/lib/kb.ts. The lead-capture and Calendly tools were
 * removed with the /book page: the lab takes no client work, so the
 * assistant has nothing to sell, schedule or capture. (Git history has the
 * old executors if they are ever needed again.)
 *
 * One info tool keeps the schema cost low under Groq's 6K TPM cap.
 */

import { KB } from "./kb";
import type { D1Database } from "@cloudflare/workers-types";
import type { LeadEmailData } from "./email";

export interface ToolSchema {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
      additionalProperties?: boolean;
    };
  };
}

export const TOOL_SCHEMAS: ToolSchema[] = [
  {
    type: "function",
    function: {
      name: "get_info",
      description:
        "Fetch read-only facts about the lab by topic. 'about' for who Hassan is and what the lab is; 'work' for what he has built and what his part was; 'research' for his five 2026 journal papers; 'writing' for the blog and field notes; 'links' for where to find him; 'faq:<keywords>' for FAQ search (e.g. 'faq:hire', 'faq:accuracy').",
      parameters: {
        type: "object",
        properties: {
          topic: {
            type: "string",
            description: "One of: about, work, research, writing, links, faq:<keywords>",
          },
        },
        required: ["topic"],
        additionalProperties: false,
      },
    },
  },
];

// ============ Executor ============

/**
 * Kept as-is so worker/routes/chat.ts doesn't change. calendlyToken and
 * onLeadInserted are no longer used by any tool.
 */
export interface ToolContext {
  db: D1Database;
  conversationId: string;
  calendlyToken?: string;
  onLeadInserted?: (lead: LeadEmailData) => void;
}

export async function runTool(
  name: string,
  args: Record<string, unknown>,
  _ctx: ToolContext
): Promise<unknown> {
  switch (name) {
    case "get_info":
      return runGetInfo(args);
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// ============ get_info dispatcher ============

function runGetInfo(args: Record<string, unknown>): unknown {
  const raw = String(args["topic"] ?? "").trim().toLowerCase();
  if (!raw) return { error: "topic required" };

  const key = raw.replace(/[\s-]+/g, "_");
  if (key === "about" || key === "lab" || key === "hassan" || key === "founder") {
    return aboutPayload();
  }
  if (key === "work" || key === "projects" || key === "banknote_reader") {
    return workPayload();
  }
  if (key === "research" || key === "papers" || key === "publications") {
    return researchPayload();
  }
  if (key === "writing" || key === "blog" || key === "posts" || key === "field_notes") {
    return writingPayload();
  }
  if (key === "links" || key === "contact") {
    return linksPayload();
  }
  if (raw.startsWith("faq:") || raw.startsWith("faq ")) {
    return faqPayload(raw.replace(/^faq[: ]/, "").trim());
  }
  // Loose fallback: any unrecognized topic gets treated as a FAQ search.
  return faqPayload(raw);
}

function aboutPayload(): unknown {
  const l = KB.lab;
  return {
    summary: l.summary,
    founder: l.founder_full,
    day_job: l.day_job,
    history: l.founded,
    location: `${l.location} (${l.timezone})`,
    client_work: l.client_work,
    in_the_works: KB.in_the_works,
  };
}

function workPayload(): unknown {
  return {
    items: KB.work.map((w) => ({
      title: w.title,
      kind: w.kind,
      summary: w.description,
      links: w.links ?? [],
    })),
    in_the_works: KB.in_the_works,
    note: "CodAgentic's projects belong to CodAgentic. Never present them as the lab's.",
  };
}

function researchPayload(): unknown {
  return {
    papers: KB.papers.map((p) => ({ title: p.title, venue: p.venue, date: p.date, url: p.url })),
    scholar: KB.links.scholar,
    orcid: KB.links.orcid,
    note: "Co-authored. The three AMARR papers list his affiliation as Codantrix Labs, Lahore.",
  };
}

function writingPayload(): unknown {
  return {
    description: KB.writing.description,
    index_url: KB.links.writing,
    field_notes_url: KB.links.field_notes,
    rss_url: KB.links.rss,
  };
}

function linksPayload(): unknown {
  const k = KB.links;
  return {
    email: KB.contact.email,
    personal_site: k.personal_site,
    founder_page: k.founder_page,
    linkedin: k.linkedin,
    github: k.github,
    scholar: k.scholar,
    orcid: k.orcid,
  };
}

function faqPayload(query: string): unknown {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);
  if (tokens.length === 0) {
    return { matches: [], note: "Topic too short. Point the visitor to " + KB.links.personal_site };
  }
  const scored = KB.faqs.map((f) => {
    const hay = (f.q + " " + f.a).toLowerCase();
    let s = 0;
    for (const tok of tokens) if (hay.includes(tok)) s += 1;
    return { f, s };
  });
  const matches = scored
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map((x) => ({ q: x.f.q, a: x.f.a }));
  if (matches.length === 0) {
    return { matches: [], note: "No FAQ match. Point the visitor to " + KB.links.personal_site + " or " + KB.contact.email };
  }
  return { matches };
}

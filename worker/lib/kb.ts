/**
 * Knowledge base for the lab assistant (/api/chat).
 *
 * Source of truth for everything the LLM can claim. Since 2026-12-02 the lab
 * is proof-only: Codantrix Labs is Hassan Ali Mehdi's independent AI lab, it
 * takes no client work, and it has no prices, engagements or calls to book.
 * Nothing on the site links to /api/chat any more (the /book page and its
 * widget were retired); this file keeps the endpoint honest if it is called.
 *
 * Update policy: brand/facts.md is the source of truth for every claim.
 * Mirror it here. Never invent numbers, clients or dates.
 *
 * Token budget: get_info payloads count against Groq's 6K TPM cap (see
 * worker/system-prompt.ts). Keep entries short.
 *
 * Last synced: 2026-12-02 proof-only lab.
 */

export interface WorkItem {
  title: string;
  kind: string;               // "His own project, public", "Team member at CodAgentic", ...
  description: string;
  links?: string[];
}

export interface Paper {
  title: string;
  venue: string;
  date: string;
  url: string;
}

export interface FAQ {
  q: string;
  a: string;
}

export interface KB {
  lab: {
    name: string;
    descriptor: string;
    legal: string;
    founder: string;
    founder_full: string;
    location: string;
    timezone: string;
    founded: string;
    day_job: string;
    client_work: string;
    summary: string;
  };
  work: WorkItem[];
  in_the_works: string;
  papers: Paper[];
  contact: {
    email: string;
  };
  links: {
    site: string;
    personal_site: string;
    founder_page: string;
    linkedin: string;
    github: string;
    scholar: string;
    orcid: string;
    writing: string;
    rss: string;
    field_notes: string;
  };
  writing: {
    description: string;
  };
  faqs: FAQ[];
}

export const KB: KB = {
  lab: {
    name: "Codantrix Labs",
    descriptor: "The independent AI lab of Hassan Ali Mehdi",
    legal: "Registered with the SECP in Pakistan (2025)",
    founder: "Hassan",
    founder_full: "Hassan Ali Mehdi",
    location: "Lahore, Pakistan",
    timezone: "UTC+5",
    founded: "Started in 2023 as Technologistics.pk. Registered as Codantrix Labs with the SECP in 2025.",
    day_job: "Senior AI Engineer, Growth, at Product Faculty, full-time since March 2026",
    client_work: "The lab takes no client work: no projects, prices or calls to book.",
    summary:
      "Codantrix Labs is the independent AI lab of Hassan Ali Mehdi, an AI engineer in Lahore. He builds and publishes his own AI projects here. Building software since 2019. Co-author of five journal papers in 2026.",
  },

  work: [
    {
      title: "Quiet Assistant",
      kind: "His own project, open source; the system behind his day",
      description:
        "The backend of his personal assistant for tasks and money. Claude writes to it over MCP, a phone app reads it over HTTP, and a scheduler sends two daily digests and urgent alerts. He designed the system and built the backend. Python, FastAPI, PostgreSQL.",
      links: [
        "https://labs.codantrix.com/work/quiet-assistant/",
        "https://github.com/Hassan-Ali-Mehdi-3024/quiet-assistant",
      ],
    },
    {
      title: "Pakistani Banknote Reader",
      kind: "His own project, public and open source",
      description:
        "A talking banknote reader for blind people. Point a phone at a note and it speaks the value in Urdu or English, offline, in any phone browser. 92.1% accurate on 63 photos from other photographers; it speaks only when three frames agree.",
      links: [
        "https://boltanote.vercel.app",
        "https://github.com/Hassan-Ali-Mehdi-3024/boltanote",
      ],
    },
    {
      title: "Construction project platform",
      kind: "His own client build (earlier)",
      description:
        "Project tracking, client progress dashboards, inventory, and investor portals with live returns. One database, three tailored views.",
    },
    {
      title: "Document-to-tutor app (Turbo-Learn)",
      kind: "Semester project with two classmates",
      description: "Upload a document and get quizzes, flashcards and a chat tutor grounded in it. The repo is private.",
    },
    {
      title: "Team work at CodAgentic (2025)",
      kind: "Team member at CodAgentic",
      description:
        "Worked on a real-estate deal copilot, a field-service operations system and a UK data-extraction pipeline as part of CodAgentic's team. Those products belong to CodAgentic.",
    },
  ],

  in_the_works: "GraspEdge, an agentic visual teaching platform.",

  papers: [
    {
      title: "An Enhanced Technique for Retail Sales Forecasting based on Machine Learning and Hybrid Models",
      venue: "The Asian Bulletin of Big Data Management 6(1)",
      date: "Mar 2026",
      url: "https://abbdm.com/index.php/Journal/article/view/528",
    },
    {
      title:
        "An Enhanced 6G-Enabled IoT Network Security Framework Using Edge AI and Machine Learning: A CNN-LSTM Approach for Real-Time Intrusion Detection",
      venue: "The Asian Bulletin of Big Data Management 6(1)",
      date: "Mar 2026",
      url: "https://abbdm.com/index.php/Journal/article/view/529",
    },
    {
      title: "An Enhanced 6G-Enabled IoT Network Security Framework Using Edge AI and Machine Learning",
      venue: "Annual Methodological Archive Research Review 4(1)",
      date: "Jan 2026",
      url: "https://doi.org/10.5281/zenodo.22542631",
    },
    {
      title:
        "Designing Trustworthy Explainable Machine Learning Framework for Cyber Security Threat Analytics for Real-Time Threat Detection in Edge Computing",
      venue: "Annual Methodological Archive Research Review 4(2)",
      date: "Feb 2026",
      url: "https://doi.org/10.5281/zenodo.23943313",
    },
    {
      title:
        "An Efficient Machine Learning and Deep Learning-Enabled Anomaly Detection and Recovery in Academic & Industrial Applications Based on IoT and IIoTs",
      venue: "Annual Methodological Archive Research Review 4(3)",
      date: "Mar 2026",
      url: "https://doi.org/10.5281/zenodo.23761566",
    },
  ],

  contact: {
    email: "contact@codantrix.com",
  },

  links: {
    site: "https://labs.codantrix.com",
    personal_site: "https://hassanalimehdi.com/about/",
    founder_page: "https://labs.codantrix.com/founder/",
    linkedin: "https://www.linkedin.com/in/hassan-ali-mehdi",
    github: "https://github.com/Hassan-Ali-Mehdi-3024",
    scholar: "https://scholar.google.com/citations?user=Ht7rA5kAAAAJ",
    orcid: "https://orcid.org/0009-0004-2319-1994",
    writing: "https://labs.codantrix.com/writing/",
    rss: "https://labs.codantrix.com/writing/rss.xml",
    field_notes: "https://labs.codantrix.com/field-notes/",
  },

  writing: {
    description:
      "Notes from the lab: what Hassan builds, how it was measured, and what broke. Field notes is one email a month, no pitch.",
  },

  faqs: [
    {
      q: "Can I hire Hassan or Codantrix Labs for a project?",
      a: "No. The lab takes no client work while Hassan works full-time at Product Faculty. Questions about his public work go to contact@codantrix.com.",
    },
    {
      q: "Who is Hassan Ali Mehdi?",
      a: "An AI engineer in Lahore, Pakistan. Senior AI Engineer, Growth, at Product Faculty and founder of Codantrix Labs. Building software since 2019. Co-author of five journal papers in 2026.",
    },
    {
      q: "How old is the lab?",
      a: "Started in 2023 as Technologistics.pk. Renamed Codantrix Labs and registered with the SECP in 2025.",
    },
    {
      q: "How accurate is the Banknote Reader?",
      a: "92.1% on 63 photos from other photographers, none used in training, with no wrong value said. It speaks only when three frames agree.",
    },
    {
      q: "Is the code open?",
      a: "The Banknote Reader's code, model card and evaluation are public: https://github.com/Hassan-Ali-Mehdi-3024/boltanote",
    },
    {
      q: "Where can I find Hassan's papers?",
      a: "On Google Scholar (https://scholar.google.com/citations?user=Ht7rA5kAAAAJ) and ORCID (https://orcid.org/0009-0004-2319-1994).",
    },
  ],
};

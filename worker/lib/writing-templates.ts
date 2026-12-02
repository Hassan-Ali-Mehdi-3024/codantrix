/**
 * HTML templates for /writing/* public pages.
 *
 * Renders index, single-post, and tag pages on the Worker. Shares
 * design tokens + components with the rest of the site via
 * /assets/css/writing.css (documented exception, paralleling work-case.css).
 *
 * All dynamic content is HTML-escaped at the template boundary. Body HTML
 * comes pre-rendered from worker/lib/markdown.ts (whitelist tokenizer) so
 * we can safely embed it inside .prose.
 *
 * Comments markup in renderPostPage() is wired to /api/comments/* in W4.
 *
 * Brand shift (2026-09-23, brand/SHIFT-SPEC.md): shared nav, footer and head
 * additions; the Field notes signup form (plain POST to /api/subscribe) at the
 * end of every post and on the index; a visible RSS link. The few rules the
 * signup form and new chrome need live in SHIFT_CSS below (inline, like
 * PRISM_HEAD) so /assets/css/writing.css doesn't have to change.
 */

import { escapeHtml } from "./markdown";
import type { PostListItem, PostWithTags } from "./posts";

// ============ Shared chrome ============

interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  ogImage?: string;
  ogType?: "website" | "article";
  publishedTime?: number;
  noindex?: boolean;
  /** Extra <head> markup (e.g., Prism CSS + JS) appended for specific pages. */
  extraHead?: string;
}

const DEFAULT_OG_IMAGE = "https://labs.codantrix.com/assets/brand/og/writing.png";

function head(meta: PageMeta): string {
  const ogImage = meta.ogImage ?? DEFAULT_OG_IMAGE;
  // The branded OG card is 1200×630. A post's own cover is 1600×900, so the
  // size tags are only emitted for the default.
  const ogSize = meta.ogImage
    ? ""
    : `<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">`;
  const robots = meta.noindex ? "noindex,nofollow" : "index,follow";
  const article = meta.publishedTime
    ? `<meta property="article:published_time" content="${escapeHtml(new Date(meta.publishedTime).toISOString())}">`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(meta.title)}</title>
<meta name="description" content="${escapeHtml(meta.description)}">
<meta property="og:title" content="${escapeHtml(meta.title)}">
<meta property="og:description" content="${escapeHtml(meta.description)}">
<meta property="og:url" content="${escapeHtml(meta.canonical)}">
<meta property="og:image" content="${escapeHtml(ogImage)}">
${ogSize}
<meta property="og:type" content="${meta.ogType ?? "website"}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${escapeHtml(ogImage)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${escapeHtml(meta.canonical)}">
<link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/brand/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0b0a08">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Poppins:wght@300;400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/writing.css">
<link rel="alternate" type="application/rss+xml" title="Codantrix Labs — Writing" href="/writing/rss.xml">
${SHIFT_CSS}
${article}
${meta.extraHead ?? ""}
</head>
<body>`;
}

// Prism.js syntax highlighting — loaded only on /writing/<slug>/ where code
// blocks render. Uses the autoloader plugin so language grammars are fetched
// on-demand based on the `class="language-foo"` attributes our markdown
// parser emits. CSS is the prism-tomorrow dark theme (matches our cream-on-dark
// aesthetic). Total weight on first paint: ~14KB gz (CSS + core + autoloader);
// individual grammar files are <2KB each and lazy-loaded.
const PRISM_HEAD = `<link rel="preconnect" href="https://cdnjs.cloudflare.com">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/themes/prism-tomorrow.min.css" referrerpolicy="no-referrer">
<script src="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components/prism-core.min.js" referrerpolicy="no-referrer" defer></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/plugins/autoloader/prism-autoloader.min.js" referrerpolicy="no-referrer" defer></script>
<style>
  /* Override prism-tomorrow padding to match our .prose pre styling. */
  .prose pre[class*="language-"] { background: var(--surface-2); padding: 18px 20px; border: 1px solid var(--line); border-radius: var(--r-sm); margin: 0; }
  .prose pre[class*="language-"] code { background: transparent; padding: 0; border: 0; color: inherit; font-size: inherit; }
  .prose :not(pre) > code[class*="language-"], .prose code[class*="language-"] { background: var(--surface-2); padding: 2px 6px; border: 1px solid var(--line); border-radius: 4px; }
</style>`;

// Chrome + signup-form rules that /assets/css/writing.css doesn't carry.
// Tokens are the ones writing.css defines on :root.
const SHIFT_CSS = `<style>
  .nav-cta { white-space: nowrap; }
  .nav-cta svg { display: block; }
  /* Phone nav, mirrored from the home page: compact wordmark + CTA, links on their own row. */
  @media (max-width: 760px) {
    nav.top .row { flex-wrap: wrap; gap: 8px 12px; padding: 12px 0 6px; }
    nav.top .wordmark { font-size: 11px; letter-spacing: 0.08em; gap: 8px; }
    nav.top .logo-mark svg { width: 30px; height: 15px; }
    nav.top .nav-cta { padding: 11px 13px; font-size: 12px; min-height: 44px; }
    nav.top .nav-links { display: flex; order: 3; flex: 1 0 100%; justify-content: space-between; gap: 4px; }
    nav.top .nav-links a { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 4px 6px; font-size: 13px; white-space: nowrap; }
  }
  /* writing.css styles every footer link as display:block; keep the wordmark inline-flex (SKILL.md §11.3). */
  .footer-grid .col .wordmark { display: inline-flex; font-size: 14px; color: var(--ink); padding: 0; }
  .subscribe-section { padding: clamp(40px, 6vw, 72px) 0; }
  .subscribe-card { background: linear-gradient(180deg, var(--surface-2) 0%, var(--surface-1) 100%); border-radius: var(--r-lg); padding: clamp(22px, 3.4vw, 36px); box-shadow: inset 0 1px 0 rgba(237, 229, 214, 0.07), 0 1px 2px rgba(0,0,0,0.5), 0 8px 24px -8px rgba(0,0,0,0.4), 0 24px 48px -20px rgba(0,0,0,0.5); }
  .subscribe { position: relative; margin: 0; }
  .subscribe .hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  .subscribe .sub-label { display: block; font-family: var(--display); font-weight: 500; font-size: clamp(18px, 2vw, 22px); line-height: 1.35; letter-spacing: -0.01em; color: var(--ink); margin-bottom: 16px; max-width: 46ch; }
  .subscribe .sub-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .subscribe .sub-input { flex: 1 1 240px; min-width: 0; font-family: var(--body); font-size: 15px; color: var(--ink); background: var(--bg); border: 1px solid var(--line-strong); border-radius: 999px; padding: 13px 20px; box-shadow: inset 0 1px 2px rgba(0,0,0,0.4); }
  .subscribe .sub-input::placeholder { color: var(--ink-faint); }
  .subscribe .sub-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-glow); }
  .subscribe .btn { font-family: var(--body); font-weight: 500; font-size: 14px; padding: 13px 24px; border-radius: 999px; border: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 10px; transition: all 240ms ease; }
  .subscribe .btn.primary { background: var(--accent); color: var(--bg); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 6px 20px -4px rgba(255, 107, 53, 0.4); }
  .subscribe .btn.primary:hover { transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 10px 28px -4px rgba(255, 107, 53, 0.5); }
  .sub-alt { margin-top: 14px; font-size: 13px; color: var(--ink-soft); }
  .sub-alt a, .rss-link { color: var(--accent); }
  .sub-alt a:hover, .rss-link:hover { color: var(--ink); }
  @media (max-width: 520px) { .subscribe .btn { width: 100%; justify-content: center; } }
</style>`;

function logoSprite(): string {
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
  <symbol id="i-logo" viewBox="0 0 2574.62 1200">
    <path fill="currentColor" d="M1168.01 319.48L1024.27 175.74A600 600 0 1 0 1024.27 1024.26L1711.57 336.96A372 372 0 1 1 1711.57 863.04L1567.83 719.3L1406.61 880.52L1550.35 1024.26A600 600 0 1 0 1550.35 175.74L863.05 863.04A372 372 0 1 1 863.05 336.96L1006.79 480.7ZM600 549.84V650.16H1974.62V549.84ZM472.32 600A127.68 127.68 0 1 0 727.68 600A127.68 127.68 0 1 0 472.32 600ZM1846.94 600A127.68 127.68 0 1 0 2102.3 600A127.68 127.68 0 1 0 1846.94 600Z"/>
  </symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
</defs>
</svg>`;
}

// Facts only (brand/facts.md); no dates or availability claims that go stale.
function sysbar(): string {
  return `<div class="sysbar"><div class="wrap"><div class="row">
  <div class="seg"><span class="pulse green"></span><span>Based in Lahore · UTC+5</span></div>
  <div class="seg optional"><span>Field notes, monthly</span></div>
  <div class="seg accent"><span class="pulse"></span><span>Independent AI lab · Since 2023</span></div>
</div></div></div>`;
}

function nav(active: "writing" | "none" = "writing"): string {
  return `<nav class="top">
  <div class="wrap">
    <div class="row">
      <a href="/" class="wordmark">
        <span class="logo-mark"><svg width="38" height="18" viewBox="0 0 2574.62 1200" aria-hidden="true"><use href="#i-logo"/></svg></span>
        <span>CODANTRIX <span class="sep">·</span> LABS</span>
      </a>
      <div class="nav-links">
        <a href="/work/">Work</a>
        <a href="/#research">Research</a>
        <a href="/writing/"${active === "writing" ? ` class="active" aria-current="page"` : ""}>Writing</a>
        <a href="/founder/">Founder</a>
      </div>
      <a href="https://hassanalimehdi.com/about/" class="nav-cta">hassanalimehdi.com <svg width="14" height="14" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
  </div>
</nav>`;
}

function footer(): string {
  return `<footer>
  <div class="wrap">
    <div class="footer-grid">
      <div class="col about">
        <a href="/" class="wordmark">
          <span class="logo-mark"><svg width="38" height="18" viewBox="0 0 2574.62 1200" aria-hidden="true"><use href="#i-logo"/></svg></span>
          <span>CODANTRIX <span class="sep">·</span> LABS</span>
        </a>
        <p>The independent AI lab of Hassan Ali Mehdi, an AI engineer in Lahore, Pakistan. Since 2023. Projects built and published in the open.</p>
      </div>
      <div class="col">
        <h5>Lab</h5>
        <a href="/work/">Work</a>
        <a href="/#research">Research</a>
        <a href="/founder/">Founder</a>
        <a href="/brand/">Brand</a>
      </div>
      <div class="col">
        <h5>Field notes</h5>
        <a href="/writing/">Writing</a>
        <a href="/field-notes/">Get field notes</a>
        <a href="/writing/rss.xml">RSS</a>
      </div>
      <div class="col">
        <h5>Elsewhere</h5>
        <a href="https://hassanalimehdi.com/about/">hassanalimehdi.com</a>
        <a href="https://www.linkedin.com/in/hassan-ali-mehdi">LinkedIn</a>
        <a href="https://github.com/Hassan-Ali-Mehdi-3024">GitHub</a>
        <a href="https://scholar.google.com/citations?user=Ht7rA5kAAAAJ">Google Scholar</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Codantrix Labs · SECP-registered in Pakistan · <a href="mailto:contact@codantrix.com">contact@codantrix.com</a></span>
      <span><a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a></span>
    </div>
    <div class="colophon">Set in Outfit &amp; Poppins. Hand-built. Hosted on Cloudflare.</div>
  </div>
</footer>`;
}

/**
 * Field notes signup. The <form> is the SHIFT-SPEC markup verbatim (plain
 * POST, no JS); SOURCE is the page slug: 'writing' on the index, 'post' on
 * posts. The RSS line sits outside the form.
 */
function subscribeBlock(source: "writing" | "post"): string {
  return `<section class="subscribe-section"><div class="wrap${source === "post" ? " wrap--prose" : ""}"><div class="subscribe-card">
<form class="subscribe" action="/api/subscribe" method="post">
  <input type="hidden" name="source" value="${source}" />
  <div class="hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off" /></label></div>
  <label class="sub-label" for="sub-email-${source}">Field notes. One email a month from the lab. No pitch.</label>
  <div class="sub-row">
    <input id="sub-email-${source}" class="sub-input" type="email" name="email" required placeholder="you@company.com" autocomplete="email" />
    <button type="submit" class="btn primary">Get field notes</button>
  </div>
</form>
<p class="sub-alt">Prefer a feed? <a href="/writing/rss.xml">Subscribe via RSS</a>.</p>
</div></div></section>`;
}

function tail(extraScripts = ""): string {
  return `${extraScripts}\n</body>\n</html>`;
}

// ============ Public pages ============

export function renderWritingIndex(opts: {
  posts: PostListItem[];
  tags: { tag: string; count: number }[];
  activeTag?: string;
  r2PublicUrl: string;
}): string {
  const meta: PageMeta = {
    title: "Writing — Codantrix Labs",
    description:
      "Notes from Codantrix Labs, the independent AI lab of Hassan Ali Mehdi: what he builds, how it was measured, and what broke.",
    canonical: "https://labs.codantrix.com/writing/",
  };

  // Schema.org Blog markup so the index is structurally interpretable.
  const blogJsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Codantrix Labs — Writing",
    url: "https://labs.codantrix.com/writing/",
    description: meta.description,
    publisher: {
      "@type": "Organization",
      name: "Codantrix Labs",
      url: "https://labs.codantrix.com",
    },
    blogPost: opts.posts.slice(0, 10).map((p) => ({
      "@type": "BlogPosting",
      headline: p.title,
      url: `https://labs.codantrix.com/writing/${p.slug}/`,
      datePublished: p.published_at ? new Date(p.published_at).toISOString() : undefined,
      keywords: p.tags.join(", "),
    })),
  };
  const blogScript = `<script type="application/ld+json">${JSON.stringify(blogJsonLd)}</script>`;

  const tagChips = renderTagStrip(opts.tags, opts.activeTag);
  const grid =
    opts.posts.length === 0
      ? `<div class="empty-state">No published writing yet. Soon.</div>`
      : `<div class="cards">${opts.posts.map((p) => renderCard(p, opts.r2PublicUrl)).join("")}</div>`;

  return `${head(meta)}
${blogScript}
${logoSprite()}
${sysbar()}
${nav()}

<section class="writing-hero"><div class="wrap">
  <div class="hero-eyebrow">
    <span class="num">01</span>
    <span class="bar"></span>
    <span class="name">Writing</span>
  </div>
  <h1 class="hero-title">Writing<span class="muted">.</span></h1>
  <p class="hero-lede">Notes from the lab: what I build, how it was measured, and the parts that don't fit a tweet. <a class="rss-link" href="/writing/rss.xml">RSS feed</a></p>
  ${tagChips}
</div></section>

<section class="writing-grid"><div class="wrap">
  ${grid}
</div></section>

${subscribeBlock("writing")}

${footer()}
${tail()}`;
}

function renderTagStrip(tags: { tag: string; count: number }[], active?: string): string {
  if (tags.length === 0) return "";
  const chips: string[] = [];
  chips.push(
    `<a class="chip ${!active ? "active" : ""}" href="/writing/">All</a>`
  );
  for (const t of tags) {
    const isActive = active === t.tag;
    chips.push(
      `<a class="chip ${isActive ? "active" : ""}" href="/writing/tag/${escapeHtml(t.tag)}/">#${escapeHtml(t.tag)}<span class="count">${t.count}</span></a>`
    );
  }
  return `<div class="tag-strip"><span class="label">Filter</span>${chips.join("")}</div>`;
}

function renderCard(p: PostListItem, r2: string): string {
  const cover = p.cover_image_key && r2
    ? `<div class="cover"><img src="${escapeHtml(r2.replace(/\/$/, ""))}/${escapeHtml(p.cover_image_key)}" alt="${escapeHtml(p.cover_alt ?? p.title)}" loading="lazy" decoding="async" width="1600" height="900"></div>`
    : `<div class="cover empty">${escapeHtml(p.tags[0] ?? "writing")}</div>`;
  const date = p.published_at ? formatDate(p.published_at) : "";
  const readTime = p.reading_time_min ? `${p.reading_time_min} min read` : "";
  const meta = [readTime, date, p.tags[0] ? `<span class="pri-tag">#${escapeHtml(p.tags[0])}</span>` : ""]
    .filter(Boolean)
    .join(" · ");
  const excerpt = p.excerpt ? `<p class="excerpt">${escapeHtml(p.excerpt)}</p>` : "";

  return `<a href="/writing/${escapeHtml(p.slug)}/" class="card">
  ${cover}
  <div class="body">
    <div class="meta">${meta}</div>
    <h3>${escapeHtml(p.title)}</h3>
    ${excerpt}
    <span class="read">Read →</span>
  </div>
</a>`;
}

export function renderPostPage(opts: {
  post: PostWithTags;
  bodyHtml: string;
  siblings: PostListItem[];
  approvedComments: Array<{
    id: number;
    author_name: string;
    body: string;
    created_at: number;
  }>;
  r2PublicUrl: string;
}): string {
  const { post, bodyHtml, siblings, approvedComments, r2PublicUrl } = opts;
  const meta: PageMeta = {
    title: `${post.title} — Codantrix Labs`,
    description: post.excerpt ?? `${post.title}. Field notes from Codantrix Labs.`,
    canonical: `https://labs.codantrix.com/writing/${post.slug}/`,
    ogType: "article",
    publishedTime: post.published_at ?? undefined,
    ogImage:
      post.cover_image_key && r2PublicUrl
        ? `${r2PublicUrl.replace(/\/$/, "")}/${post.cover_image_key}`
        : undefined,
    extraHead: PRISM_HEAD,
  };

  const date = post.published_at ? formatDate(post.published_at) : "Draft";
  const readTime = post.reading_time_min ? `${post.reading_time_min} min read` : "";
  const tagsHtml = post.tags
    .map((t) => `<a class="tag-link" href="/writing/tag/${escapeHtml(t)}/">#${escapeHtml(t)}</a>`)
    .join("");

  const cover =
    post.cover_image_key && r2PublicUrl
      ? `<section class="post-cover"><div class="frame"><img src="${escapeHtml(r2PublicUrl.replace(/\/$/, ""))}/${escapeHtml(post.cover_image_key)}" alt="${escapeHtml(post.cover_alt ?? post.title)}" width="1600" height="900" decoding="async"></div></section>`
      : "";

  // Schema.org Article markup for SEO + LLM-extractor consumption.
  const coverImageUrl = post.cover_image_key && r2PublicUrl
    ? `${r2PublicUrl.replace(/\/$/, "")}/${post.cover_image_key}`
    : DEFAULT_OG_IMAGE;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt ?? post.title,
    image: coverImageUrl,
    datePublished: post.published_at ? new Date(post.published_at).toISOString() : undefined,
    dateModified: new Date(post.updated_at).toISOString(),
    author: {
      "@type": "Person",
      name: "Hassan Ali Mehdi",
      url: "https://labs.codantrix.com/founder/",
    },
    publisher: {
      "@type": "Organization",
      name: "Codantrix Labs",
      url: "https://labs.codantrix.com",
      logo: {
        "@type": "ImageObject",
        url: "https://labs.codantrix.com/assets/brand/apple-touch-icon.png",
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `https://labs.codantrix.com/writing/${post.slug}/`,
    },
    keywords: post.tags.join(", "),
  };
  const jsonLdScript = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;

  const siblingsBlock =
    siblings.length === 0
      ? ""
      : `<section class="sibling-section"><div class="wrap">
  <h3>More writing</h3>
  <div class="cards">${siblings.map((s) => renderCard(s, r2PublicUrl)).join("")}</div>
</div></section>`;

  const commentsBlock = renderCommentsBlock(post.id, post.slug, approvedComments);

  return `${head(meta)}
${jsonLdScript}
${logoSprite()}
${sysbar()}
${nav()}

<section class="post-hero"><div class="wrap wrap--prose">
  <div class="hero-eyebrow">
    <span class="num">Writing</span>
    <span class="bar"></span>
    <span class="name">${escapeHtml(date)}</span>
  </div>
  <h1 class="post-title">${escapeHtml(post.title)}</h1>
  <div class="post-meta">
    ${readTime ? `<span>${escapeHtml(readTime)}</span><span class="dot"></span>` : ""}
    <span>${escapeHtml(date)}</span>
    ${tagsHtml ? `<span class="dot"></span>${tagsHtml}` : ""}
  </div>
</div></section>

${cover}

<section class="post-body"><div class="wrap wrap--prose">
  <div class="prose">
${bodyHtml}
  </div>
</div></section>

${subscribeBlock("post")}

${siblingsBlock}

${commentsBlock}

${footer()}
${tail(commentsScript(post.slug))}`;
}

function renderCommentsBlock(
  postId: number,
  postSlug: string,
  comments: Array<{ id: number; author_name: string; body: string; created_at: number }>
): string {
  const list =
    comments.length === 0
      ? `<div class="comment-empty">Be the first to comment.</div>`
      : `<div class="comment-list">${comments
          .map(
            (c) => `<div class="comment">
  <div class="head">
    <span class="name">${escapeHtml(c.author_name)}</span>
    <span class="time">${escapeHtml(formatDate(c.created_at))}</span>
  </div>
  <div class="body">${escapeHtml(c.body)}</div>
</div>`
          )
          .join("")}</div>`;

  return `<section class="comments-section"><div class="wrap">
  <h3>Comments</h3>
  ${list}
  <form class="comment-form" id="comment-form" data-post-id="${postId}" data-post-slug="${escapeHtml(postSlug)}">
    <h4>Leave a comment</h4>
    <div class="flash" id="comment-flash" hidden></div>
    <div class="row">
      <div class="field">
        <label for="cf-name">Name</label>
        <input id="cf-name" name="author_name" type="text" required maxlength="80" autocomplete="name">
      </div>
      <div class="field">
        <label for="cf-email">Email <span style="color:var(--ink-faint)">(never displayed)</span></label>
        <input id="cf-email" name="author_email" type="email" required maxlength="200" autocomplete="email">
      </div>
    </div>
    <div class="field">
      <label for="cf-body">Comment</label>
      <textarea id="cf-body" name="body" required maxlength="3000" placeholder="Be kind, specific, and on-topic."></textarea>
    </div>
    <div class="actions">
      <button type="submit" id="cf-submit">Post comment</button>
      <span class="hint">First-time commenters confirm via email. Comments are moderated.</span>
    </div>
  </form>
</div></section>`;
}

function commentsScript(postSlug: string): string {
  return `<script>
(function(){
  'use strict';
  var API_BASE = ''; // same-origin: labs.codantrix.com serves /api/*
  var form = document.getElementById('comment-form');
  if (!form) return;
  var flashEl = document.getElementById('comment-flash');
  var btn = document.getElementById('cf-submit');
  function flash(text, kind){
    flashEl.hidden = false;
    flashEl.textContent = text;
    flashEl.classList.toggle('error', kind === 'error');
  }
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var fd = new FormData(form);
    var payload = {
      post_slug: ${JSON.stringify(postSlug)},
      author_name: fd.get('author_name'),
      author_email: fd.get('author_email'),
      body: fd.get('body')
    };
    btn.disabled = true; btn.textContent = 'Posting…';
    fetch(API_BASE + '/api/comments/post', {
      method: 'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify(payload)
    }).then(function(r){ return r.json().then(function(j){ return { status:r.status, body:j }; }); })
    .then(function(r){
      if (r.status === 200 && r.body && r.body.ok){
        if (r.body.requires_verification){
          flash('Thanks. We sent a verification link to your email — click it to publish your comment.', 'ok');
        } else {
          flash('Comment submitted. It will appear after moderation.', 'ok');
        }
        form.reset();
      } else if (r.status === 429){
        flash('You\\u2019re posting too fast. Wait a minute and try again.', 'error');
      } else {
        flash((r.body && r.body.error) ? ('Could not post: ' + r.body.error) : 'Could not post comment. Try again.', 'error');
      }
      btn.disabled = false; btn.textContent = 'Post comment';
    }).catch(function(){
      flash('Network error. Check your connection.', 'error');
      btn.disabled = false; btn.textContent = 'Post comment';
    });
  });
})();
</script>`;
}

export function renderTagPage(opts: {
  tag: string;
  posts: PostListItem[];
  totalCount: number;
  r2PublicUrl: string;
}): string {
  const meta: PageMeta = {
    title: `#${opts.tag} — Writing — Codantrix Labs`,
    description: `Writing tagged #${opts.tag} from Codantrix Labs.`,
    canonical: `https://labs.codantrix.com/writing/tag/${opts.tag}/`,
  };

  const grid =
    opts.posts.length === 0
      ? `<div class="empty-state">No published writing under this tag yet.</div>`
      : `<div class="cards">${opts.posts.map((p) => renderCard(p, opts.r2PublicUrl)).join("")}</div>`;

  return `${head(meta)}
${logoSprite()}
${sysbar()}
${nav()}

<section class="writing-hero"><div class="wrap">
  <div class="hero-eyebrow">
    <span class="num">Tag</span>
    <span class="bar"></span>
    <span class="name">${escapeHtml(opts.totalCount + (opts.totalCount === 1 ? " post" : " posts"))}</span>
  </div>
  <h1 class="hero-title">#${escapeHtml(opts.tag)}<span class="muted">.</span></h1>
  <p class="hero-lede">Posts tagged <strong>#${escapeHtml(opts.tag)}</strong>. <a href="/writing/" style="color:var(--accent);">All writing →</a></p>
</div></section>

<section class="writing-grid"><div class="wrap">
  ${grid}
</div></section>

${footer()}
${tail()}`;
}

export function renderWritingNotFound(): string {
  const meta: PageMeta = {
    title: "Not found — Writing — Codantrix Labs",
    description: "That post couldn't be found.",
    canonical: "https://labs.codantrix.com/writing/",
    noindex: true,
  };
  return `${head(meta)}
${logoSprite()}
${sysbar()}
${nav()}

<section class="writing-hero"><div class="wrap">
  <div class="hero-eyebrow"><span class="num">404</span><span class="bar"></span><span class="name">Not found</span></div>
  <h1 class="hero-title">No post here<span class="muted">.</span></h1>
  <p class="hero-lede">That URL doesn't match a published post. <a href="/writing/" style="color:var(--accent);">Back to writing →</a></p>
</div></section>

${footer()}
${tail()}`;
}

// ============ Helpers ============

function formatDate(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[d.getUTCMonth()];
  return `${month} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

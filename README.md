# labs.codantrix.com

Source of [labs.codantrix.com](https://labs.codantrix.com), the site of Codantrix Labs: the independent AI lab of [Hassan Ali Mehdi](https://hassanalimehdi.com/about/) in Lahore, Pakistan. The lab builds and publishes its own AI projects. The lead one is [Quiet Assistant](https://github.com/Hassan-Ali-Mehdi-3024/quiet-assistant), the system behind his day ([how it works](https://labs.codantrix.com/work/quiet-assistant/)). The [Pakistani Banknote Reader](https://github.com/Hassan-Ali-Mehdi-3024/boltanote) is public too.

## How it's built

- **Static pages** in `site/`, served by Cloudflare Workers Static Assets. `site/_redirects` holds the permanent redirects.
- **One Worker** (`worker/`, TypeScript) for the API: a small chat assistant that answers questions about the lab from a fixed knowledge base (`worker/lib/kb.ts`), the `/writing` pages, RSS, and a health check at `/api/health`.
- **Cloudflare D1** for data. Migrations are in `schema/`.
- **LLM:** an OpenAI-compatible endpoint, set by `LLM_MODEL` in `wrangler.jsonc`; the key is a Wrangler secret, never in the repo.

## Run it locally

```bash
npm install
npx wrangler dev
```

Type-check with `npx tsc --noEmit`.

## Deploy

```bash
npx wrangler deploy
```

Secrets are set with `npx wrangler secret put <NAME>`.

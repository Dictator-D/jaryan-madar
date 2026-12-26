# Jaryan Madar — Cloudflare Worker (Serverless AI Proxy)

Standalone zero-dependency ES Module Worker that securely proxies AI requests from the GitHub Pages frontend (`https://dictator-d.github.io/jaryan-madar/`) to Google Gemini or OpenAI-compatible APIs without exposing any API keys in the browser.

## Endpoints

- `GET /health` — Health & secret-presence check (`{ ok: true, service: "jaryan-madar-worker", hasApiKey: boolean, providers: { ... } }`)
- `POST /api/ai/test` (alias: `/api/settings/ai/test`) — Tests live connectivity and classifies errors (`invalid_key`, `model_not_found`, `quota`, `network`, `config`)
- `POST /api/ai/chat` (alias: `/api/chat`) — General completion/chat proxy
- `POST /api/ai/build-workflow` — AI Workflow Architect returning strict JSON nodes/edges
- `POST /api/ai/diagnose-error` — Scrubbed AI Error Diagnosis

## Security & Secrets

Never place API keys in `wrangler.jsonc`, source code, or Git. Set them exclusively as encrypted Cloudflare Worker Secrets:

```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
# Optional OpenAI-compatible key:
npx wrangler secret put OPENAI_API_KEY
```

Optional non-secret defaults can be added via `npx wrangler secret put`:
- `AI_COMPAT_BASE_URL` (default: `https://api.openai.com/v1`)
- `AI_COMPAT_MODEL` (default: `gpt-4o-mini`)
- `GEMINI_DEFAULT_MODEL` (default: `gemini-3.1-flash-lite`)

## Deploy

```bash
cd worker
npm install
npx wrangler deploy
```

CORS is strictly allowed for `https://dictator-d.github.io` and `http://localhost:*` (`http://127.0.0.1:*`).

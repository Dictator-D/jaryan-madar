/**
 * Jaryan Madar — Standalone Cloudflare Worker (Serverless AI Proxy)
 *
 * Strictly proxies AI requests from GitHub Pages (https://dictator-d.github.io)
 * and local dev (http://localhost:*) to Google Gemini or OpenAI-compatible APIs.
 *
 * Secrets (configure via `wrangler secret put` — NEVER hardcode):
 * - GEMINI_API_KEY
 * - OPENAI_API_KEY (or AI_COMPAT_API_KEY / OPENROUTER_API_KEY)
 *
 * Optional config env vars:
 * - GEMINI_DEFAULT_MODEL (default: "gemini-3.1-flash-lite")
 * - AI_COMPAT_BASE_URL (default: "https://api.openai.com/v1")
 * - AI_COMPAT_MODEL (default: "gpt-4o-mini")
 */

const ALLOWED_EXACT_ORIGINS = new Set(['https://dictator-d.github.io']);
const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_COMPAT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_COMPAT_MODEL = 'gpt-4o-mini';

const AVAILABLE_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
];

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{16,}/g,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /ghp_[0-9A-Za-z]{20,}/g,
  /github_pat_[0-9A-Za-z_]{20,}/g,
];

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return ALLOWED_EXACT_ORIGINS.has(origin) || LOCALHOST_ORIGIN_RE.test(origin);
}

function buildCorsHeaders(origin) {
  if (!isAllowedOrigin(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-AI-Provider, X-AI-Model',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(payload, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(origin),
      ...extraHeaders,
    },
  });
}

function logEvent(level, event, fields = {}) {
  const entry = { ts: new Date().toISOString(), level, event, ...fields };
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

function scrubString(input, extraSecrets = []) {
  let out = String(input ?? '');
  for (const s of extraSecrets) {
    if (typeof s === 'string' && s.trim().length >= 6) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}

function scrubValue(val, extraSecrets = [], depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (typeof val === 'string') return scrubString(val, extraSecrets);
  if (typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((item) => scrubValue(item, extraSecrets, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (/api.?key|secret|token|password|authorization|cookie/i.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = scrubValue(v, extraSecrets, depth + 1);
    }
  }
  return out;
}

function resolveEnvKeys(env) {
  const geminiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  const openrouterKey =
    typeof env.OPENROUTER_API_KEY === 'string' ? env.OPENROUTER_API_KEY.trim() : '';
  const compatKey =
    (typeof env.OPENAI_API_KEY === 'string' && env.OPENAI_API_KEY.trim()) ||
    (typeof env.AI_COMPAT_API_KEY === 'string' && env.AI_COMPAT_API_KEY.trim()) ||
    openrouterKey ||
    '';

  const defaultGeminiModel =
    (typeof env.GEMINI_DEFAULT_MODEL === 'string' && env.GEMINI_DEFAULT_MODEL.trim()) ||
    DEFAULT_GEMINI_MODEL;

  const defaultCompatBaseUrl = (
    (typeof env.AI_COMPAT_BASE_URL === 'string' && env.AI_COMPAT_BASE_URL.trim()) ||
    (openrouterKey && !env.OPENAI_API_KEY && !env.AI_COMPAT_API_KEY
      ? 'https://openrouter.ai/api/v1'
      : DEFAULT_COMPAT_BASE_URL)
  ).replace(/\/+$/, '');

  const defaultCompatModel =
    (typeof env.AI_COMPAT_MODEL === 'string' && env.AI_COMPAT_MODEL.trim()) ||
    (defaultCompatBaseUrl.includes('openrouter.ai')
      ? 'google/gemini-3.1-flash-lite'
      : DEFAULT_COMPAT_MODEL);

  return {
    geminiKey,
    compatKey,
    defaultGeminiModel,
    defaultCompatBaseUrl,
    defaultCompatModel,
    hasAnyKey: Boolean(geminiKey || compatKey),
  };
}

function normalizeProvider(requested, envInfo) {
  if (requested === 'gemini' || requested === 'openai_compatible') return requested;
  if (envInfo.geminiKey) return 'gemini';
  if (envInfo.compatKey) return 'openai_compatible';
  return 'gemini';
}

function normalizeCompatBaseUrl(rawUrl, fallback) {
  const cleaned = String(rawUrl || fallback || DEFAULT_COMPAT_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+/i.test(cleaned)) {
    throw new Error('INVALID_BASE_URL: Base URL must start with https://');
  }
  return cleaned;
}

function classifyAIError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (raw.includes('NO_API_KEY')) {
    return {
      errorKind: 'config',
      messageFa:
        'کلید API در Cloudflare Worker تنظیم نشده است. با دستور wrangler secret put GEMINI_API_KEY آن را ثبت کنید یا موقتاً کلید را در فیلد بالا وارد نمایید.',
      messageEn:
        'No API key is configured on the Cloudflare Worker. Set it via `wrangler secret put GEMINI_API_KEY` or enter a key temporarily to test.',
    };
  }
  if (raw.includes('INVALID_BASE_URL')) {
    return {
      errorKind: 'config',
      messageFa: 'آدرس پایه API نامعتبر است (باید با https:// شروع شود).',
      messageEn: 'Invalid Base URL (must begin with https://).',
    };
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized')
  ) {
    return {
      errorKind: 'invalid_key',
      messageFa: 'کلید API نامعتبر است یا دسترسی لازم را ندارد (کد ۴۰۱/۴۰۳).',
      messageEn: 'API key is invalid or lacks permission (401/403).',
    };
  }
  if (lower.includes('404') || lower.includes('not found') || lower.includes('model_not_found')) {
    return {
      errorKind: 'model_not_found',
      messageFa:
        'نام مدل انتخاب‌شده در این سرویس‌دهنده یافت نشد (کد ۴۰۴). شناسه مدل را بررسی کنید.',
      messageEn: 'The specified model ID was not found on this provider (404).',
    };
  }
  if (
    lower.includes('402') ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('credit') ||
    lower.includes('rate limit')
  ) {
    return {
      errorKind: 'quota',
      messageFa: 'اعتبار حساب یا محدودیت نرخ درخواست (402 / 429) کافی نیست.',
      messageEn: 'Insufficient credits or rate limit exceeded (402 / 429).',
    };
  }
  if (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('abort')
  ) {
    return {
      errorKind: 'network',
      messageFa: 'خطا در ارتباط شبکه با سرویس هوش مصنوعی. اتصال و آدرس نقطه پایانی را بررسی کنید.',
      messageEn: 'Network error reaching the AI provider endpoint.',
    };
  }
  return {
    errorKind: 'unknown',
    messageFa: `خطا در ارتباط با هوش مصنوعی: ${scrubString(raw).slice(0, 180)}`,
    messageEn: `AI request failed: ${scrubString(raw).slice(0, 180)}`,
  };
}

async function callUpstreamAI(opts, env) {
  const envInfo = resolveEnvKeys(env);
  const provider = normalizeProvider(opts.provider, envInfo);
  const temperature = typeof opts.temperature === 'number' ? opts.temperature : 0.4;
  const maxTokens = typeof opts.maxTokens === 'number' ? Math.min(Math.max(opts.maxTokens, 16), 8192) : 4096;
  const start = Date.now();

  const messages = [];
  if (Array.isArray(opts.messages) && opts.messages.length > 0) {
    for (const m of opts.messages) {
      if (m && typeof m === 'object' && typeof m.content === 'string') {
        messages.push({
          role: m.role === 'assistant' || m.role === 'model' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
          content: m.content,
        });
      }
    }
  } else {
    const promptText = String(opts.userPrompt || opts.prompt || '').trim();
    if (!promptText) {
      throw new Error('EMPTY_PROMPT: A prompt or messages array is required.');
    }
    messages.push({ role: 'user', content: promptText });
  }

  let systemPrompt = typeof opts.systemPrompt === 'string' ? opts.systemPrompt : '';
  const nonSystemMessages = [];
  for (const m of messages) {
    if (m.role === 'system') {
      systemPrompt = systemPrompt ? `${systemPrompt}\n${m.content}` : m.content;
    } else {
      nonSystemMessages.push(m);
    }
  }

  if (provider === 'gemini') {
    const apiKey = (typeof opts.apiKey === 'string' && opts.apiKey.trim()) || envInfo.geminiKey;
    const model = (typeof opts.model === 'string' && opts.model.trim()) || envInfo.defaultGeminiModel;
    if (!apiKey) {
      throw new Error('NO_API_KEY: Gemini secret is not configured on Worker.');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const body = {
      contents: nonSystemMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (systemPrompt) {
      body.systemInstruction = { parts: [{ text: systemPrompt }] };
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`API_ERROR_${resp.status}: ${scrubString(errText.slice(0, 320), [apiKey])}`);
    }

    const data = await resp.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
    return {
      text,
      provider: 'gemini',
      model,
      latencyMs: Date.now() - start,
    };
  }

  // OpenAI-compatible path
  const apiKey = (typeof opts.apiKey === 'string' && opts.apiKey.trim()) || envInfo.compatKey;
  const baseUrl = normalizeCompatBaseUrl(opts.baseUrl, envInfo.defaultCompatBaseUrl);
  const model = (typeof opts.model === 'string' && opts.model.trim()) || envInfo.defaultCompatModel;

  if (!apiKey) {
    throw new Error('NO_API_KEY: OpenAI-compatible secret is not configured on Worker.');
  }

  const upstreamMessages = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, ...nonSystemMessages]
    : nonSystemMessages;

  const body = {
    model,
    messages: upstreamMessages,
    temperature,
    max_tokens: maxTokens,
    ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`API_ERROR_${resp.status}: ${scrubString(errText.slice(0, 320), [apiKey])}`);
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content || '';
  return {
    text,
    provider: 'openai_compatible',
    model,
    latencyMs: Date.now() - start,
  };
}

function extractJsonObject(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1));
    }
    throw new Error('AI response did not contain a valid JSON object.');
  }
}

async function parseJsonBody(request) {
  const raw = await request.text();
  if (!raw) return {};
  if (raw.length > 512_000) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  return JSON.parse(raw);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const method = request.method.toUpperCase();
    const path = url.pathname.replace(/\/+$/, '') || '/';

    // Handle CORS preflight strictly
    if (method === 'OPTIONS') {
      if (origin && !isAllowedOrigin(origin)) {
        return jsonResponse({ ok: false, error: 'Origin not allowed' }, 403, '');
      }
      return new Response(null, {
        status: 204,
        headers: buildCorsHeaders(origin),
      });
    }

    // Health check (safe for both browser and curl)
    if (method === 'GET' && (path === '/' || path === '/health')) {
      const envInfo = resolveEnvKeys(env);
      return jsonResponse(
        {
          ok: true,
          service: 'jaryan-madar-worker',
          hasApiKey: envInfo.hasAnyKey,
          providers: {
            gemini: Boolean(envInfo.geminiKey),
            openaiCompatible: Boolean(envInfo.compatKey),
          },
          defaultModels: {
            gemini: envInfo.defaultGeminiModel,
            openaiCompatible: envInfo.defaultCompatModel,
          },
          availableGeminiModels: AVAILABLE_GEMINI_MODELS,
          compatBaseUrl: envInfo.defaultCompatBaseUrl,
        },
        200,
        origin
      );
    }

    // Reject disallowed browser origins on API mutation endpoints
    if (origin && !isAllowedOrigin(origin)) {
      logEvent('warn', 'cors_rejected', { path, origin });
      return jsonResponse({ ok: false, error: 'Origin not allowed by CORS policy' }, 403, '');
    }

    if (method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Not Found' }, 404, origin);
    }

    let body;
    try {
      body = await parseJsonBody(request);
    } catch (err) {
      const code = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      return jsonResponse({ ok: false, error: 'Invalid JSON request body' }, code, origin);
    }

    // 1. Test AI connectivity & model validity
    if (path === '/api/ai/test' || path === '/api/settings/ai/test') {
      const envInfo = resolveEnvKeys(env);
      const provider = normalizeProvider(body.provider, envInfo);
      const model =
        (typeof body.model === 'string' && body.model.trim()) ||
        (provider === 'gemini' ? envInfo.defaultGeminiModel : envInfo.defaultCompatModel);
      const start = Date.now();
      try {
        const res = await callUpstreamAI(
          {
            provider,
            model,
            baseUrl: body.baseUrl,
            apiKey: body.apiKey,
            userPrompt: 'Respond with the single word: OK',
            temperature: 0,
            maxTokens: 32,
          },
          env
        );
        logEvent('info', 'ai_test_ok', { provider: res.provider, model: res.model, latencyMs: res.latencyMs });
        return jsonResponse(
          {
            result: {
              ok: true,
              provider: res.provider,
              model: res.model,
              latencyMs: res.latencyMs,
              messageFa: `اتصال موفق بود! مدل ${res.model} در ${res.latencyMs} میلی‌ثانیه از طریق Cloudflare Worker پاسخ داد.`,
              messageEn: `Connection succeeded! Model ${res.model} responded in ${res.latencyMs}ms via Cloudflare Worker.`,
            },
          },
          200,
          origin
        );
      } catch (err) {
        const classified = classifyAIError(err);
        const latencyMs = Date.now() - start;
        logEvent('warn', 'ai_test_failed', { provider, model, errorKind: classified.errorKind, latencyMs });
        return jsonResponse(
          {
            result: {
              ok: false,
              provider,
              model,
              latencyMs,
              ...classified,
            },
          },
          200,
          origin
        );
      }
    }

    // 2. General chat / completion proxy
    if (path === '/api/ai/chat' || path === '/api/chat') {
      try {
        const res = await callUpstreamAI(body, env);
        logEvent('info', 'ai_chat_ok', { provider: res.provider, model: res.model, latencyMs: res.latencyMs });
        return jsonResponse({ ok: true, ...res }, 200, origin);
      } catch (err) {
        const classified = classifyAIError(err);
        const status =
          classified.errorKind === 'config'
            ? 503
            : classified.errorKind === 'invalid_key'
              ? 401
              : classified.errorKind === 'quota'
                ? 429
                : 502;
        logEvent('error', 'ai_chat_failed', { errorKind: classified.errorKind });
        return jsonResponse(
          {
            ok: false,
            error: classified.messageEn,
            errorFa: classified.messageFa,
            errorKind: classified.errorKind,
          },
          status,
          origin
        );
      }
    }

    // 3. AI Workflow Architect
    if (path === '/api/ai/build-workflow') {
      const prompt = String(body.prompt || '').trim();
      if (prompt.length < 4) {
        return jsonResponse({ ok: false, error: 'Prompt is too short' }, 400, origin);
      }
      const language = body.language === 'en' ? 'en' : 'fa';
      const explainLang = language === 'fa' ? 'Persian (فارسی)' : 'English';
      const catalog = Array.isArray(body.catalog) ? body.catalog : [];
      const registrySummary = catalog.map((n) => ({
        type: n?.type,
        name: n?.nameEn || n?.type,
        inputs: Array.isArray(n?.inputs) ? n.inputs.map((i) => i?.id || i) : ['main'],
        outputs: Array.isArray(n?.outputs) ? n.outputs.map((o) => o?.id || o) : ['main'],
        fields: Array.isArray(n?.fields)
          ? n.fields.map((f) => ({ key: f?.key, type: f?.type, required: Boolean(f?.required) }))
          : [],
      }));

      // Strictly strip any unexpected fields — NEVER allow secrets into the prompt
      const safeCreds = (Array.isArray(body.credentials) ? body.credentials : []).map((c) => ({
        id: String(c?.id || ''),
        name: String(c?.name || ''),
        type: String(c?.type || 'custom'),
      }));

      const systemPrompt = `You are the internal Workflow Architect for the Jaryan Madar automation engine.
Return ONLY a strict JSON object with no markdown commentary outside JSON.

CRITICAL RULES:
1. ${
        registrySummary.length > 0
          ? `ONLY use node "type" values from this LIVE Node Registry (never hallucinate nonexistent types):\n${JSON.stringify(registrySummary, null, 2)}`
          : 'Use standard Jaryan Madar node types (manual_trigger, schedule_trigger, webhook_trigger, http_request, code_js, if_condition, set_fields, date_time, kv_storage, telegram, gmail, google_sheets, ai_agent).'
      }

2. Available saved credentials (metadata only, zero secrets):
${JSON.stringify(safeCreds)}

3. HONESTY GUARDRAIL: If the request requires capabilities unavailable in this environment (e.g., interactive captcha bypass or desktop GUI control), set "warning" in ${explainLang}, list details in "limitations", and build the best honest alternative or return empty nodes/edges.

4. Output JSON schema (exact keys):
{
  "suggestedTitle": "Short clear title in ${explainLang}",
  "nodes": [
    {
      "id": "node_1",
      "type": "workflowNode",
      "position": { "x": 0, "y": 0 },
      "data": {
        "nodeType": "<exact type>",
        "label": "Clear label in ${explainLang}",
        "config": {},
        "errorConfig": { "mode": "stop", "maxRetries": 0, "retryDelayMs": 500 }
      }
    }
  ],
  "edges": [
    { "id": "edge_1", "source": "node_1", "sourceHandle": "main", "target": "node_2", "targetHandle": "main" }
  ],
  "explanation": "Clear educational explanation in ${explainLang}.",
  "warning": null,
  "limitations": []
}`;

      try {
        const res = await callUpstreamAI(
          {
            provider: body.provider,
            model: body.model,
            baseUrl: body.baseUrl,
            apiKey: body.apiKey,
            systemPrompt,
            userPrompt: prompt,
            temperature: 0.25,
            jsonMode: true,
            maxTokens: 4096,
          },
          env
        );
        const parsed = extractJsonObject(res.text);
        const validTypes = catalog.length > 0 ? new Set(catalog.map((c) => c?.type)) : null;

        const cleanNodes = (Array.isArray(parsed.nodes) ? parsed.nodes : [])
          .filter((n) => n && typeof n === 'object')
          .map((n, idx) => {
            const data = n.data && typeof n.data === 'object' ? n.data : {};
            const nodeType = String(data.nodeType || n.nodeType || '');
            if (!nodeType || (validTypes && !validTypes.has(nodeType))) return null;
            const catalogItem = catalog.find((c) => c?.type === nodeType);
            return {
              id: String(n.id || `node_${idx + 1}`),
              type: 'workflowNode',
              position: {
                x: Number(n.position?.x ?? idx * 300),
                y: Number(n.position?.y ?? 120),
              },
              data: {
                nodeType,
                label: String(
                  data.label ||
                    (catalogItem
                      ? language === 'fa'
                        ? catalogItem.nameFa
                        : catalogItem.nameEn
                      : nodeType)
                ),
                config: {
                  ...(catalogItem?.defaultConfig || {}),
                  ...(data.config && typeof data.config === 'object' ? data.config : {}),
                },
                errorConfig: {
                  mode: 'stop',
                  maxRetries: 0,
                  retryDelayMs: 500,
                },
              },
            };
          })
          .filter(Boolean);

        const nodeIds = new Set(cleanNodes.map((n) => n.id));
        const cleanEdges = (Array.isArray(parsed.edges) ? parsed.edges : [])
          .filter((e) => e && typeof e === 'object')
          .filter((e) => nodeIds.has(String(e.source)) && nodeIds.has(String(e.target)))
          .map((e, idx) => ({
            id: String(e.id || `edge_${idx + 1}`),
            source: String(e.source),
            sourceHandle: String(e.sourceHandle || 'main'),
            target: String(e.target),
            targetHandle: String(e.targetHandle || 'main'),
            type: 'animatedEdge',
          }));

        logEvent('info', 'ai_build_ok', { nodes: cleanNodes.length, edges: cleanEdges.length, latencyMs: res.latencyMs });
        return jsonResponse(
          {
            result: {
              suggestedTitle:
                typeof parsed.suggestedTitle === 'string' ? parsed.suggestedTitle : undefined,
              nodes: cleanNodes,
              edges: cleanEdges,
              explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
              warning:
                typeof parsed.warning === 'string' && parsed.warning.trim() ? parsed.warning : null,
              limitations: Array.isArray(parsed.limitations) ? parsed.limitations.map(String) : [],
            },
          },
          200,
          origin
        );
      } catch (err) {
        const classified = classifyAIError(err);
        logEvent('error', 'ai_build_failed', { errorKind: classified.errorKind });
        return jsonResponse(
          {
            ok: false,
            error: language === 'fa' ? classified.messageFa : classified.messageEn,
            errorKind: classified.errorKind,
          },
          classified.errorKind === 'config' ? 503 : 502,
          origin
        );
      }
    }

    // 4. AI Error Diagnosis (strictly scrubbed)
    if (path === '/api/ai/diagnose-error') {
      const language = body.language === 'en' ? 'en' : 'fa';
      const explainLang = language === 'fa' ? 'Persian (فارسی)' : 'English';
      const scrubbedErr = scrubString(body.errorMessage || 'Unknown error');
      const scrubbedInput = scrubValue(body.inputJson ?? null);

      const systemPrompt = `You are a concise, expert workflow debugging assistant for Jaryan Madar.
Analyze the failed node execution and return ONLY a strict JSON object written in ${explainLang}:
{
  "summary": "1-sentence clear explanation of what failed",
  "rootCause": "Likely technical root cause",
  "steps": ["Actionable fix step 1", "Actionable fix step 2"],
  "suggestedConfigFix": "Optional exact config value or expression suggestion"
}`;

      const userPrompt = `Workflow: ${String(body.workflowName || 'Workflow')}
Node Name: ${String(body.failedNodeName || 'Node')} (${String(body.failedNodeType || 'unknown')})
Error: ${scrubbedErr}
Scrubbed Input Sample: ${JSON.stringify(scrubbedInput).slice(0, 2000)}`;

      try {
        const res = await callUpstreamAI(
          {
            provider: body.provider,
            model: body.model,
            baseUrl: body.baseUrl,
            apiKey: body.apiKey,
            systemPrompt,
            userPrompt,
            temperature: 0.2,
            jsonMode: true,
            maxTokens: 1024,
          },
          env
        );
        const parsed = extractJsonObject(res.text);
        return jsonResponse(
          {
            diagnosis: {
              summary: String(parsed.summary || ''),
              rootCause: String(parsed.rootCause || ''),
              steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
              suggestedConfigFix:
                typeof parsed.suggestedConfigFix === 'string'
                  ? parsed.suggestedConfigFix
                  : undefined,
            },
          },
          200,
          origin
        );
      } catch (err) {
        const classified = classifyAIError(err);
        return jsonResponse(
          {
            ok: false,
            error: language === 'fa' ? classified.messageFa : classified.messageEn,
            errorKind: classified.errorKind,
          },
          classified.errorKind === 'config' ? 503 : 502,
          origin
        );
      }
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404, origin);
  },
};

import { GoogleGenAI } from '@google/genai';
import type {
  AIBuildWorkflowResponseDTO,
  AIDiagnosisResponseDTO,
  AIProviderType,
  AISettingsPublicDTO,
  AITestResultDTO,
  CredentialDTO,
  NodeCatalogEntry,
} from '@jaryan-madar/shared';
import { config, VERIFIED_GEMINI_MODELS } from '../config.js';
import { settingsRepo } from '../db/repositories/settingsRepo.js';
import { kvRepo } from '../db/repositories/kvRepo.js';
import { maskSecret } from './cryptoService.js';
import { scrubString, scrubValue } from './scrubService.js';

interface ResolvedAIConfig {
  provider: AIProviderType;
  geminiModel: string;
  geminiKey: string;
  geminiSource: 'vault' | 'env' | 'none';
  compatBaseUrl: string;
  compatModel: string;
  compatKey: string;
  compatSource: 'vault' | 'env' | 'none';
}

const SETTINGS_KEYS = {
  provider: 'ai_provider',
  geminiModel: 'ai_gemini_model',
  geminiKey: 'ai_gemini_key',
  compatBaseUrl: 'ai_compat_base_url',
  compatModel: 'ai_compat_model',
  compatKey: 'ai_compat_key',
};

function resolveAIConfig(): ResolvedAIConfig {
  const savedProvider = settingsRepo.get(SETTINGS_KEYS.provider) as AIProviderType | null;
  const geminiVaultKey = settingsRepo.get(SETTINGS_KEYS.geminiKey) || '';
  const geminiEnvKey = process.env.GEMINI_API_KEY?.trim() || '';
  const geminiKey = geminiVaultKey || geminiEnvKey;
  const geminiSource: 'vault' | 'env' | 'none' = geminiVaultKey
    ? 'vault'
    : geminiEnvKey
      ? 'env'
      : 'none';

  const compatVaultKey = settingsRepo.get(SETTINGS_KEYS.compatKey) || '';
  const compatEnvKey =
    process.env.AI_COMPAT_API_KEY?.trim() ||
    process.env.OPENROUTER_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim() ||
    '';
  const compatKey = compatVaultKey || compatEnvKey;
  const compatSource: 'vault' | 'env' | 'none' = compatVaultKey
    ? 'vault'
    : compatEnvKey
      ? 'env'
      : 'none';

  const savedBaseUrl = settingsRepo.get(SETTINGS_KEYS.compatBaseUrl) || '';
  const envBaseUrl =
    process.env.AI_COMPAT_BASE_URL?.trim() ||
    (process.env.OPENROUTER_API_KEY ? 'https://openrouter.ai/api/v1' : 'https://api.openai.com/v1');

  const provider: AIProviderType =
    savedProvider === 'gemini' || savedProvider === 'openai_compatible'
      ? savedProvider
      : geminiKey
        ? 'gemini'
        : compatKey
          ? 'openai_compatible'
          : 'gemini';

  return {
    provider,
    geminiModel: settingsRepo.get(SETTINGS_KEYS.geminiModel) || config.geminiDefaultModel,
    geminiKey,
    geminiSource,
    compatBaseUrl: (savedBaseUrl || envBaseUrl).replace(/\/+$/, ''),
    compatModel:
      settingsRepo.get(SETTINGS_KEYS.compatModel) ||
      process.env.AI_COMPAT_MODEL?.trim() ||
      (envBaseUrl.includes('openrouter.ai') ? 'google/gemini-3.1-flash-lite' : 'gpt-4o-mini'),
    compatKey,
    compatSource,
  };
}

export function getPublicAISettings(): AISettingsPublicDTO {
  const resolved = resolveAIConfig();
  return {
    provider: resolved.provider,
    geminiModel: resolved.geminiModel,
    geminiKeyConfigured: Boolean(resolved.geminiKey),
    geminiKeySource: resolved.geminiSource,
    geminiKeyMask: maskSecret(resolved.geminiKey),
    compatBaseUrl: resolved.compatBaseUrl,
    compatModel: resolved.compatModel,
    compatKeyConfigured: Boolean(resolved.compatKey),
    compatKeySource: resolved.compatSource,
    compatKeyMask: maskSecret(resolved.compatKey),
    availableGeminiModels: VERIFIED_GEMINI_MODELS,
  };
}

export function updateAISettings(patch: {
  provider?: AIProviderType;
  geminiModel?: string;
  geminiApiKey?: string | null;
  compatBaseUrl?: string;
  compatModel?: string;
  compatApiKey?: string | null;
}): AISettingsPublicDTO {
  if (patch.provider === 'gemini' || patch.provider === 'openai_compatible') {
    settingsRepo.set(SETTINGS_KEYS.provider, patch.provider, false);
  }
  if (typeof patch.geminiModel === 'string' && patch.geminiModel.trim()) {
    settingsRepo.set(SETTINGS_KEYS.geminiModel, patch.geminiModel.trim(), false);
  }
  if (patch.geminiApiKey === null) {
    settingsRepo.delete(SETTINGS_KEYS.geminiKey);
  } else if (typeof patch.geminiApiKey === 'string' && patch.geminiApiKey.trim()) {
    settingsRepo.set(SETTINGS_KEYS.geminiKey, patch.geminiApiKey.trim(), true);
  }
  if (typeof patch.compatBaseUrl === 'string' && patch.compatBaseUrl.trim()) {
    settingsRepo.set(SETTINGS_KEYS.compatBaseUrl, patch.compatBaseUrl.trim().replace(/\/+$/, ''), false);
  }
  if (typeof patch.compatModel === 'string' && patch.compatModel.trim()) {
    settingsRepo.set(SETTINGS_KEYS.compatModel, patch.compatModel.trim(), false);
  }
  if (patch.compatApiKey === null) {
    settingsRepo.delete(SETTINGS_KEYS.compatKey);
  } else if (typeof patch.compatApiKey === 'string' && patch.compatApiKey.trim()) {
    settingsRepo.set(SETTINGS_KEYS.compatKey, patch.compatApiKey.trim(), true);
  }
  return getPublicAISettings();
}

export interface GenerateOptions {
  provider?: AIProviderType;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  memoryKey?: string;
}

export async function generateCompletion(opts: GenerateOptions): Promise<{
  text: string;
  provider: AIProviderType;
  model: string;
}> {
  const cfg = resolveAIConfig();
  const provider = opts.provider || cfg.provider;
  const temperature = opts.temperature ?? 0.4;

  const history: Array<{ role: 'user' | 'assistant'; content: string }> = opts.memoryKey
    ? ((kvRepo.get(`ai_mem:${opts.memoryKey}`)?.value as Array<{ role: 'user' | 'assistant'; content: string }>) || [])
    : [];

  let responseText = '';
  let usedModel = '';

  if (provider === 'gemini') {
    const apiKey = opts.apiKey?.trim() || cfg.geminiKey;
    usedModel = opts.model?.trim() || cfg.geminiModel || 'gemini-3.1-flash-lite';
    if (!apiKey) {
      throw new Error('NO_API_KEY: Gemini API key is not configured.');
    }
    const ai = new GoogleGenAI({ apiKey });
    const contents = [
      ...history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: opts.userPrompt }] },
    ];

    const res = await ai.models.generateContent({
      model: usedModel,
      contents,
      config: {
        systemInstruction: opts.systemPrompt || undefined,
        temperature,
        maxOutputTokens: opts.maxTokens ?? 4096,
        responseMimeType: opts.jsonMode ? 'application/json' : undefined,
      },
    });
    responseText = res.text || '';
  } else {
    const apiKey = opts.apiKey?.trim() || cfg.compatKey;
    const baseUrl = (opts.baseUrl?.trim() || cfg.compatBaseUrl).replace(/\/+$/, '');
    usedModel = opts.model?.trim() || cfg.compatModel;
    if (!apiKey || !baseUrl) {
      throw new Error('NO_API_KEY: Compatible API endpoint or key is not configured.');
    }

    const messages: Array<{ role: string; content: string }> = [];
    if (opts.systemPrompt) messages.push({ role: 'system', content: opts.systemPrompt });
    for (const h of history.slice(-10)) {
      messages.push({ role: h.role, content: h.content });
    }
    messages.push({ role: 'user', content: opts.userPrompt });

    const body: Record<string, unknown> = {
      model: usedModel,
      messages,
      temperature,
      max_tokens: opts.maxTokens ?? 4096,
    };
    if (opts.jsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`API_ERROR_${resp.status}: ${scrubString(errBody.slice(0, 300), [apiKey])}`);
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    responseText = json.choices?.[0]?.message?.content || '';
  }

  if (opts.memoryKey) {
    const nextHistory = [
      ...history.slice(-10),
      { role: 'user' as const, content: opts.userPrompt },
      { role: 'assistant' as const, content: responseText },
    ];
    kvRepo.set(`ai_mem:${opts.memoryKey}`, nextHistory);
  }

  return { text: responseText, provider, model: usedModel };
}

function classifyAIError(err: unknown): {
  errorKind: AITestResultDTO['errorKind'];
  messageFa: string;
  messageEn: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (raw.includes('NO_API_KEY')) {
    return {
      errorKind: 'config',
      messageFa: 'کلید API تنظیم نشده است. لطفاً کلید خود را وارد و ذخیره کنید.',
      messageEn: 'API key is not configured. Please enter and save your key first.',
    };
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('api_key_invalid') || lower.includes('invalid api key') || lower.includes('unauthorized')) {
    return {
      errorKind: 'invalid_key',
      messageFa: 'کلید API نامعتبر است یا دسترسی لازم را ندارد (کد ۴۰۱/۴۰۳).',
      messageEn: 'API key is invalid or lacks permission (401/403).',
    };
  }
  if (lower.includes('404') || lower.includes('not found') || lower.includes('model')) {
    return {
      errorKind: 'model_not_found',
      messageFa: 'نام مدل انتخاب‌شده در این سرویس‌دهنده یافت نشد (خطای ۴۰۴). مدل دیگری انتخاب کنید یا شناسه مدل را بررسی کنید.',
      messageEn: 'The specified model name was not found on this provider (404). Check the model ID.',
    };
  }
  if (lower.includes('402') || lower.includes('credit') || lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      errorKind: 'quota',
      messageFa: 'اعتبار حساب یا محدودیت تعداد درخواست (402 / 429) کافی نیست.',
      messageEn: 'Insufficient credits or rate limit exceeded (402 / 429).',
    };
  }
  if (lower.includes('fetch') || lower.includes('enotfound') || lower.includes('econnrefused') || lower.includes('timeout')) {
    return {
      errorKind: 'network',
      messageFa: 'خطا در برقراری ارتباط شبکه با سرویس هوش مصنوعی. اتصال اینترنت یا آدرس سرور را بررسی کنید.',
      messageEn: 'Network error reaching the AI endpoint. Verify connectivity and base URL.',
    };
  }
  return {
    errorKind: 'unknown',
    messageFa: `خطای ناشناخته در تست اتصال: ${raw.slice(0, 180)}`,
    messageEn: `Connection test failed: ${raw.slice(0, 180)}`,
  };
}

export async function testAIConnection(override?: {
  provider?: AIProviderType;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}): Promise<AITestResultDTO> {
  const cfg = resolveAIConfig();
  const provider = override?.provider || cfg.provider;
  const model =
    override?.model?.trim() || (provider === 'gemini' ? cfg.geminiModel : cfg.compatModel);
  const start = Date.now();
  try {
    await generateCompletion({
      provider,
      model,
      apiKey: override?.apiKey,
      baseUrl: override?.baseUrl,
      userPrompt: 'Respond with the single word: OK',
      temperature: 0,
    });
    return {
      ok: true,
      provider,
      model,
      latencyMs: Date.now() - start,
      messageFa: `اتصال موفق بود! مدل ${model} در ${Date.now() - start} میلی‌ثانیه پاسخ داد.`,
      messageEn: `Connection succeeded! Model ${model} responded in ${Date.now() - start}ms.`,
    };
  } catch (err) {
    const classified = classifyAIError(err);
    return {
      ok: false,
      provider,
      model,
      latencyMs: Date.now() - start,
      ...classified,
    };
  }
}

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1)) as Record<string, unknown>;
    }
    throw new Error('AI response did not contain a valid JSON object.');
  }
}

export async function buildWorkflowWithAI(params: {
  prompt: string;
  language: 'fa' | 'en';
  catalog: NodeCatalogEntry[];
  credentials: CredentialDTO[];
}): Promise<AIBuildWorkflowResponseDTO> {
  const registrySummary = params.catalog.map((n) => ({
    type: n.type,
    name: n.nameEn,
    inputs: n.inputs.map((i) => i.id),
    outputs: n.outputs.map((o) => o.id),
    fields: n.fields.map((f) => ({ key: f.key, type: f.type, required: Boolean(f.required) })),
  }));

  // Strictly pass ONLY credential id, name, and type — NEVER secrets!
  const safeCreds = params.credentials.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
  }));

  const explainLang = params.language === 'fa' ? 'Persian (فارسی)' : 'English';

  const systemPrompt = `You are the internal Workflow Architect for the Jaryan Madar automation engine.
Return ONLY a strict JSON object with no markdown commentary outside JSON.

CRITICAL RULES:
1. ONLY use node "type" values from this LIVE Node Registry (never hallucinate nonexistent types):
${JSON.stringify(registrySummary, null, 2)}

2. Available saved credentials (ONLY metadata, never secrets). If a node needs a matching credential type, bind its "credentialId" config field to the matching id:
${JSON.stringify(safeCreds)}

3. HONESTY GUARDRAIL: If the user asks for something impossible with these nodes (for example interactive browser login, bypassing CAPTCHA, desktop GUI control, SMS sending without an API gateway, etc.), DO NOT fabricate a fake broken workflow. Set "warning" describing the limitation in ${explainLang}, list details in "limitations", and either return an empty nodes/edges array OR build the closest practical API/webhook alternative and explain it honestly.

4. Output JSON schema (exact keys):
{
  "suggestedTitle": "Short clear title in ${explainLang}",
  "nodes": [
    {
      "id": "node_1",
      "type": "workflowNode",
      "position": { "x": 0, "y": 0 },
      "data": {
        "nodeType": "<exact type from registry>",
        "label": "Clear label in ${explainLang}",
        "config": { ...valid config matching fields... },
        "errorConfig": { "mode": "stop", "maxRetries": 0, "retryDelayMs": 500 }
      }
    }
  ],
  "edges": [
    { "id": "edge_1", "source": "node_1", "sourceHandle": "main", "target": "node_2", "targetHandle": "main" }
  ],
  "explanation": "Clear educational explanation in ${explainLang} detailing what each node does, how data flows between them, and which manual fields/credentials the user must fill in.",
  "warning": null,
  "limitations": []
}`;

  const result = await generateCompletion({
    systemPrompt,
    userPrompt: params.prompt,
    temperature: 0.25,
    jsonMode: true,
  });

  const parsed = extractJsonObject(result.text);
  const validTypes = new Set(params.catalog.map((c) => c.type));
  const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  const cleanNodes = rawNodes
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n, idx) => {
      const data = (n.data && typeof n.data === 'object' ? n.data : {}) as Record<string, unknown>;
      const nodeType = String(data.nodeType || n.nodeType || '');
      if (!validTypes.has(nodeType)) return null;
      const catalogItem = params.catalog.find((c) => c.type === nodeType)!;
      return {
        id: String(n.id || `node_${idx + 1}`),
        type: 'workflowNode',
        position: {
          x: Number((n.position as Record<string, unknown>)?.x ?? idx * 300),
          y: Number((n.position as Record<string, unknown>)?.y ?? 120),
        },
        data: {
          nodeType,
          label: String(data.label || (params.language === 'fa' ? catalogItem.nameFa : catalogItem.nameEn)),
          config: {
            ...catalogItem.defaultConfig,
            ...((data.config && typeof data.config === 'object' ? data.config : {}) as Record<string, unknown>),
          },
          errorConfig: {
            mode: 'stop' as const,
            maxRetries: 0,
            retryDelayMs: 500,
          },
        },
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const nodeIds = new Set(cleanNodes.map((n) => n.id));
  const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];
  const cleanEdges = rawEdges
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .filter((e) => nodeIds.has(String(e.source)) && nodeIds.has(String(e.target)))
    .map((e, idx) => ({
      id: String(e.id || `edge_${idx + 1}`),
      source: String(e.source),
      sourceHandle: String(e.sourceHandle || 'main'),
      target: String(e.target),
      targetHandle: String(e.targetHandle || 'main'),
      type: 'animatedEdge',
    }));

  return {
    suggestedTitle: typeof parsed.suggestedTitle === 'string' ? parsed.suggestedTitle : undefined,
    nodes: cleanNodes,
    edges: cleanEdges,
    explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
    warning: typeof parsed.warning === 'string' && parsed.warning.trim() ? parsed.warning : null,
    limitations: Array.isArray(parsed.limitations) ? parsed.limitations.map(String) : [],
  };
}

export async function diagnoseErrorWithAI(params: {
  language: 'fa' | 'en';
  workflowName: string;
  failedNodeName: string;
  failedNodeType: string;
  errorMessage: string;
  inputJson: unknown;
  extraSecrets?: string[];
}): Promise<AIDiagnosisResponseDTO> {
  const scrubbedInput = scrubValue(params.inputJson, params.extraSecrets);
  const scrubbedErr = scrubString(params.errorMessage, params.extraSecrets);
  const explainLang = params.language === 'fa' ? 'Persian (فارسی)' : 'English';

  const systemPrompt = `You are a concise, expert workflow debugging assistant for Jaryan Madar.
Analyze the failed node execution and return ONLY a strict JSON object written in ${explainLang}:
{
  "summary": "1-sentence clear explanation of what failed",
  "rootCause": "Likely technical root cause",
  "steps": ["Actionable fix step 1", "Actionable fix step 2"],
  "suggestedConfigFix": "Optional exact config value or expression suggestion"
}`;

  const userPrompt = `Workflow: ${params.workflowName}
Node Name: ${params.failedNodeName} (${params.failedNodeType})
Error: ${scrubbedErr}
Scrubbed Input Sample: ${JSON.stringify(scrubbedInput).slice(0, 2000)}`;

  const res = await generateCompletion({
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    jsonMode: true,
  });

  const parsed = extractJsonObject(res.text);
  return {
    summary: String(parsed.summary || ''),
    rootCause: String(parsed.rootCause || ''),
    steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
    suggestedConfigFix:
      typeof parsed.suggestedConfigFix === 'string' ? parsed.suggestedConfigFix : undefined,
  };
}

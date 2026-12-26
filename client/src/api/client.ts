import type {
  AIBuildWorkflowResponseDTO,
  AIDiagnosisResponseDTO,
  AIProviderType,
  AISettingsPublicDTO,
  AITestResultDTO,
  CredentialDTO,
  CredentialType,
  DashboardStatsDTO,
  ExecutionDTO,
  KvEntryDTO,
  Language,
  NodeCatalogEntry,
  RuntimeMode,
  SSEEventPayload,
  WebhookCaptureDTO,
  WorkflowDTO,
  WorkflowEdgeDTO,
  WorkflowNodeDTO,
} from '@jaryan-madar/shared';
import { LOCAL_NODE_CATALOG } from './localCatalog.ts';
import { localEngine } from './localEngine.ts';
import { DEFAULT_WORKER_URL, useSettingsStore } from '../store/settingsStore.ts';

export interface WorkerHealthDTO {
  ok: boolean;
  service?: string;
  hasApiKey?: boolean;
  providers?: {
    gemini?: boolean;
    openaiCompatible?: boolean;
  };
  defaultModels?: {
    gemini?: string;
    openaiCompatible?: string;
  };
  availableGeminiModels?: string[];
  compatBaseUrl?: string;
  error?: string;
}

export function getEffectiveWorkerUrl(override?: string): string {
  const raw = (override ?? useSettingsStore.getState().workerUrl ?? DEFAULT_WORKER_URL).trim();
  return (raw || DEFAULT_WORKER_URL).replace(/\/+$/, '');
}

export async function checkWorkerHealth(override?: string): Promise<WorkerHealthDTO> {
  const baseUrl = getEffectiveWorkerUrl(override);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`${baseUrl}/health`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const text = await resp.text();
    if (!resp.ok) {
      return { ok: false, error: sanitizeErrorMessage(text, resp.status) };
    }
    const json = JSON.parse(text) as WorkerHealthDTO;
    return json?.ok ? json : { ok: false, error: 'Invalid Worker health response' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Cloudflare Worker',
    };
  }
}

let runtimeMode: RuntimeMode = 'backend';
let detectionPromise: Promise<RuntimeMode> | null = null;
const modeListeners = new Set<(mode: RuntimeMode) => void>();

export function getRuntimeMode(): RuntimeMode {
  return runtimeMode;
}

export function onRuntimeModeChange(fn: (mode: RuntimeMode) => void): () => void {
  modeListeners.add(fn);
  return () => modeListeners.delete(fn);
}

function setRuntimeMode(next: RuntimeMode): void {
  if (runtimeMode !== next) {
    runtimeMode = next;
    for (const fn of modeListeners) fn(next);
  }
}

export function sanitizeErrorMessage(raw: string, status?: number): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return status ? `خطا در ارتباط با سرور (کد ${status})` : 'خطا در ارتباط با سرور';
  if (/<!doctype|<html|<head|<body/i.test(trimmed)) {
    return status === 404
      ? 'سرویس بک‌اند در دسترس نیست؛ برنامه در حالت محلی مرورگر اجرا می‌شود.'
      : `پاسخ نامعتبر از سرور دریافت شد (کد ${status ?? 'خطا'}).`;
  }
  return trimmed.slice(0, 220);
}

export async function detectRuntimeMode(): Promise<RuntimeMode> {
  if (detectionPromise) return detectionPromise;
  detectionPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      const resp = await fetch('/api/health', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!resp.ok) {
        setRuntimeMode('local');
        return 'local';
      }
      const ctype = resp.headers.get('content-type') || '';
      if (!ctype.includes('application/json')) {
        setRuntimeMode('local');
        return 'local';
      }
      const json = (await resp.json()) as { ok?: boolean };
      const mode: RuntimeMode = json?.ok ? 'backend' : 'local';
      setRuntimeMode(mode);
      return mode;
    } catch {
      setRuntimeMode('local');
      return 'local';
    }
  })();
  return detectionPromise;
}

async function ensureMode(): Promise<RuntimeMode> {
  if (!detectionPromise) return detectRuntimeMode();
  return detectionPromise;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const text = await resp.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(sanitizeErrorMessage(text, resp.status));
    }
  }
  if (!resp.ok) {
    throw new Error(sanitizeErrorMessage(String(data.error || ''), resp.status));
  }
  return data as T;
}

const LOCAL_AI_SETTINGS: AISettingsPublicDTO = {
  provider: 'gemini',
  geminiModel: 'gemini-3.1-flash-lite',
  geminiKeyConfigured: false,
  geminiKeySource: 'none',
  geminiKeyMask: '',
  compatBaseUrl: 'https://openrouter.ai/api/v1',
  compatModel: 'google/gemini-3.1-flash-lite',
  compatKeyConfigured: false,
  compatKeySource: 'none',
  compatKeyMask: '',
  availableGeminiModels: [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.8-flash',
  ],
};

export const api = {
  async getNodes() {
    if ((await ensureMode()) === 'local') return { nodes: LOCAL_NODE_CATALOG };
    return request<{ nodes: NodeCatalogEntry[] }>('/api/nodes');
  },

  async getStats() {
    if ((await ensureMode()) === 'local') return localEngine.getStats();
    return request<DashboardStatsDTO>('/api/workflows/stats');
  },

  async listWorkflows() {
    if ((await ensureMode()) === 'local') return { workflows: localEngine.listWorkflows() };
    return request<{ workflows: WorkflowDTO[] }>('/api/workflows');
  },

  async getWorkflow(id: string) {
    if ((await ensureMode()) === 'local') {
      const wf = localEngine.getWorkflow(id);
      if (!wf) throw new Error('Workflow not found');
      return { workflow: wf };
    }
    return request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}`);
  },

  async createWorkflow(payload: {
    name: string;
    description?: string;
    active?: boolean;
    nodes?: WorkflowNodeDTO[];
    edges?: WorkflowEdgeDTO[];
  }) {
    if ((await ensureMode()) === 'local') return { workflow: localEngine.createWorkflow(payload) };
    return request<{ workflow: WorkflowDTO }>('/api/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateWorkflow(
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      active: boolean;
      nodes: WorkflowNodeDTO[];
      edges: WorkflowEdgeDTO[];
    }>
  ) {
    if ((await ensureMode()) === 'local') return { workflow: localEngine.updateWorkflow(id, payload) };
    return request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteWorkflow(id: string) {
    if ((await ensureMode()) === 'local') {
      localEngine.deleteWorkflow(id);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/workflows/${id}`, { method: 'DELETE' });
  },

  async duplicateWorkflow(id: string) {
    if ((await ensureMode()) === 'local') return { workflow: localEngine.duplicateWorkflow(id) };
    return request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}/duplicate`, { method: 'POST' });
  },

  async exportWorkflow(id: string) {
    if ((await ensureMode()) === 'local') {
      const wf = localEngine.getWorkflow(id);
      if (!wf) throw new Error('Workflow not found');
      return {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        name: wf.name,
        description: wf.description,
        nodes: wf.nodes,
        edges: wf.edges,
      };
    }
    return request<Record<string, unknown>>(`/api/workflows/${id}/export`);
  },

  async importWorkflow(payload: Record<string, unknown>) {
    if ((await ensureMode()) === 'local') {
      const wf = localEngine.createWorkflow({
        name: String(payload.name || 'Imported Workflow'),
        description: String(payload.description || ''),
        nodes: (payload.nodes as WorkflowNodeDTO[]) || [],
        edges: (payload.edges as WorkflowEdgeDTO[]) || [],
      });
      return { workflow: wf };
    }
    return request<{ workflow: WorkflowDTO }>('/api/workflows/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async runWorkflow(
    id: string,
    payload?: unknown,
    onLocalEvent?: (evt: SSEEventPayload) => void
  ): Promise<{ executionId: string; workflowId: string; local?: boolean }> {
    if ((await ensureMode()) === 'local') {
      const executionId = await localEngine.runWorkflowLocal(id, (evt) => onLocalEvent?.(evt));
      return { executionId, workflowId: id, local: true };
    }
    return request<{ executionId: string; workflowId: string }>(`/api/workflows/${id}/run`, {
      method: 'POST',
      body: JSON.stringify({ payload }),
    });
  },

  async getLatestWebhookCapture(webhookId: string) {
    if ((await ensureMode()) === 'local') return { capture: null };
    return request<{ capture: WebhookCaptureDTO | null }>(`/api/webhooks/${webhookId}/latest`);
  },

  async listExecutions(limit = 100) {
    if ((await ensureMode()) === 'local') {
      return { executions: localEngine.listExecutions().slice(0, limit) };
    }
    return request<{ executions: ExecutionDTO[] }>(`/api/executions?limit=${limit}`);
  },

  async getExecution(id: string) {
    if ((await ensureMode()) === 'local') {
      const ex = localEngine.getExecution(id);
      if (!ex) throw new Error('Execution not found');
      return { execution: ex };
    }
    return request<{ execution: ExecutionDTO }>(`/api/executions/${id}`);
  },

  async deleteExecution(id: string) {
    if ((await ensureMode()) === 'local') {
      localEngine.deleteExecution(id);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/executions/${id}`, { method: 'DELETE' });
  },

  async listCredentials() {
    if ((await ensureMode()) === 'local') return { credentials: localEngine.listCredentials() };
    return request<{ credentials: CredentialDTO[] }>('/api/credentials');
  },

  async createCredential(payload: {
    name: string;
    type: CredentialType;
    metadata?: Record<string, string>;
    secret: Record<string, string>;
  }) {
    if ((await ensureMode()) === 'local') {
      return { credential: localEngine.createCredential(payload) };
    }
    return request<{ credential: CredentialDTO }>('/api/credentials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteCredential(id: string) {
    if ((await ensureMode()) === 'local') {
      localEngine.deleteCredential(id);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/credentials/${id}`, { method: 'DELETE' });
  },

  async listKv(prefix = '') {
    if ((await ensureMode()) === 'local') {
      const entries = localEngine.listKv();
      return { entries: prefix ? entries.filter((e) => e.key.startsWith(prefix)) : entries };
    }
    return request<{ entries: KvEntryDTO[] }>(
      `/api/kv${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ''}`
    );
  },

  async setKv(key: string, value: unknown) {
    if ((await ensureMode()) === 'local') return { entry: localEngine.setKv(key, value) };
    return request<{ entry: KvEntryDTO }>('/api/kv', {
      method: 'POST',
      body: JSON.stringify({ key, value }),
    });
  },

  async deleteKv(key: string) {
    if ((await ensureMode()) === 'local') {
      localEngine.deleteKv(key);
      return { deleted: true };
    }
    return request<{ deleted: boolean }>(`/api/kv/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },

  async getAISettings(): Promise<{ settings: AISettingsPublicDTO; workerHealth?: WorkerHealthDTO }> {
    if ((await ensureMode()) === 'local') {
      const store = useSettingsStore.getState();
      const health = await checkWorkerHealth();
      const settings: AISettingsPublicDTO = {
        ...LOCAL_AI_SETTINGS,
        provider: store.aiProvider || 'gemini',
        geminiModel: store.aiGeminiModel || health.defaultModels?.gemini || 'gemini-3.1-flash-lite',
        geminiKeyConfigured: Boolean(health.providers?.gemini),
        geminiKeySource: health.providers?.gemini ? 'env' : 'none',
        compatBaseUrl: store.aiCompatBaseUrl || health.compatBaseUrl || 'https://api.openai.com/v1',
        compatModel: store.aiCompatModel || health.defaultModels?.openaiCompatible || 'gpt-4o-mini',
        compatKeyConfigured: Boolean(health.providers?.openaiCompatible),
        compatKeySource: health.providers?.openaiCompatible ? 'env' : 'none',
        availableGeminiModels:
          health.availableGeminiModels && health.availableGeminiModels.length > 0
            ? health.availableGeminiModels
            : LOCAL_AI_SETTINGS.availableGeminiModels,
      };
      return { settings, workerHealth: health };
    }
    return request<{ settings: AISettingsPublicDTO }>('/api/settings/ai');
  },

  async updateAISettings(payload: {
    provider?: AIProviderType;
    geminiModel?: string;
    geminiApiKey?: string | null;
    compatBaseUrl?: string;
    compatModel?: string;
    compatApiKey?: string | null;
    workerUrl?: string;
  }): Promise<{ settings: AISettingsPublicDTO; workerHealth?: WorkerHealthDTO }> {
    if ((await ensureMode()) === 'local') {
      const store = useSettingsStore.getState();
      if (typeof payload.workerUrl === 'string' && payload.workerUrl.trim()) {
        store.setWorkerUrl(payload.workerUrl);
      }
      store.setAiPrefs({
        ...(payload.provider ? { aiProvider: payload.provider } : {}),
        ...(payload.geminiModel ? { aiGeminiModel: payload.geminiModel } : {}),
        ...(payload.compatBaseUrl ? { aiCompatBaseUrl: payload.compatBaseUrl } : {}),
        ...(payload.compatModel ? { aiCompatModel: payload.compatModel } : {}),
      });
      const updated = await this.getAISettings();
      return updated;
    }
    return request<{ settings: AISettingsPublicDTO }>('/api/settings/ai', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async testAIConnection(payload?: {
    provider?: AIProviderType;
    model?: string;
    apiKey?: string;
    baseUrl?: string;
    workerUrl?: string;
  }) {
    if ((await ensureMode()) === 'local') {
      const store = useSettingsStore.getState();
      const base = getEffectiveWorkerUrl(payload?.workerUrl);
      const provider = payload?.provider || store.aiProvider || 'gemini';
      const model =
        payload?.model?.trim() ||
        (provider === 'gemini' ? store.aiGeminiModel : store.aiCompatModel);
      try {
        return await request<{ result: AITestResultDTO }>(`${base}/api/ai/test`, {
          method: 'POST',
          body: JSON.stringify({
            provider,
            model,
            apiKey: payload?.apiKey,
            baseUrl: payload?.baseUrl || (provider === 'openai_compatible' ? store.aiCompatBaseUrl : undefined),
          }),
        });
      } catch (err) {
        return {
          result: {
            ok: false,
            provider,
            model,
            latencyMs: 0,
            errorKind: 'network' as const,
            messageFa: `خطا در ارتباط با Cloudflare Worker (${base}): ${err instanceof Error ? err.message : 'Network error'}`,
            messageEn: `Failed to reach Cloudflare Worker (${base}): ${err instanceof Error ? err.message : 'Network error'}`,
          },
        };
      }
    }
    return request<{ result: AITestResultDTO }>('/api/settings/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async chatWithAI(payload: {
    prompt?: string;
    messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    systemPrompt?: string;
    provider?: AIProviderType;
    model?: string;
    temperature?: number;
  }) {
    const store = useSettingsStore.getState();
    const base = getEffectiveWorkerUrl();
    const provider = payload.provider || store.aiProvider || 'gemini';
    const model =
      payload.model || (provider === 'gemini' ? store.aiGeminiModel : store.aiCompatModel);
    return request<{ ok: boolean; text: string; provider: AIProviderType; model: string; latencyMs: number }>(
      `${base}/api/ai/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, provider, model }),
      }
    );
  },

  async buildWorkflowWithAI(prompt: string, language: Language) {
    if ((await ensureMode()) === 'local') {
      const store = useSettingsStore.getState();
      const base = getEffectiveWorkerUrl();
      const safeCreds = localEngine.listCredentials().map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
      }));
      return request<{ result: AIBuildWorkflowResponseDTO }>(`${base}/api/ai/build-workflow`, {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          language,
          provider: store.aiProvider,
          model: store.aiProvider === 'gemini' ? store.aiGeminiModel : store.aiCompatModel,
          baseUrl: store.aiProvider === 'openai_compatible' ? store.aiCompatBaseUrl : undefined,
          catalog: LOCAL_NODE_CATALOG,
          credentials: safeCreds,
        }),
      });
    }
    return request<{ result: AIBuildWorkflowResponseDTO }>('/api/ai/build-workflow', {
      method: 'POST',
      body: JSON.stringify({ prompt, language }),
    });
  },

  async diagnoseErrorWithAI(payload: {
    executionId?: string;
    workflowName?: string;
    failedNodeName?: string;
    failedNodeType?: string;
    errorMessage?: string;
    inputJson?: unknown;
    language: Language;
  }) {
    if ((await ensureMode()) === 'local') {
      const store = useSettingsStore.getState();
      const base = getEffectiveWorkerUrl();
      return request<{ diagnosis: AIDiagnosisResponseDTO }>(`${base}/api/ai/diagnose-error`, {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          provider: store.aiProvider,
          model: store.aiProvider === 'gemini' ? store.aiGeminiModel : store.aiCompatModel,
          baseUrl: store.aiProvider === 'openai_compatible' ? store.aiCompatBaseUrl : undefined,
        }),
      });
    }
    return request<{ diagnosis: AIDiagnosisResponseDTO }>('/api/ai/diagnose-error', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

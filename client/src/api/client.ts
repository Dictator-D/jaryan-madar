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

  async getAISettings() {
    if ((await ensureMode()) === 'local') return { settings: LOCAL_AI_SETTINGS };
    return request<{ settings: AISettingsPublicDTO }>('/api/settings/ai');
  },

  async updateAISettings(payload: {
    provider?: AIProviderType;
    geminiModel?: string;
    geminiApiKey?: string | null;
    compatBaseUrl?: string;
    compatModel?: string;
    compatApiKey?: string | null;
  }) {
    if ((await ensureMode()) === 'local') {
      return {
        settings: {
          ...LOCAL_AI_SETTINGS,
          provider: payload.provider || LOCAL_AI_SETTINGS.provider,
          geminiModel: payload.geminiModel || LOCAL_AI_SETTINGS.geminiModel,
        },
      };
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
  }) {
    if ((await ensureMode()) === 'local') {
      return {
        result: {
          ok: false,
          provider: payload?.provider || 'gemini',
          model: payload?.model || 'gemini-3.1-flash-lite',
          latencyMs: 0,
          errorKind: 'config' as const,
          messageFa: 'برای تست واقعی اتصال هوش مصنوعی، سرور Node.js باید در حال اجرا باشد.',
          messageEn: 'Start the Node.js backend server to test live AI API connections.',
        },
      };
    }
    return request<{ result: AITestResultDTO }>('/api/settings/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async buildWorkflowWithAI(prompt: string, language: Language) {
    if ((await ensureMode()) === 'local') {
      return {
        result: {
          nodes: [],
          edges: [],
          warning:
            language === 'fa'
              ? 'در پیش‌نمایش استاتیک GitHub Pages سرور هوش مصنوعی متصل نیست. می‌توانید از بوم طراحی یا نمونه‌های آماده استفاده کنید.'
              : 'AI Architect requires the running Node.js backend. Use the Canvas Editor or starter templates in Local Mode.',
          explanation: '',
          limitations: [],
        } as AIBuildWorkflowResponseDTO,
      };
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
      return {
        diagnosis: {
          summary:
            payload.language === 'fa'
              ? 'تشخیص هوشمند خطا نیازمند سرور Node.js متصل است.'
              : 'AI Error Diagnosis requires the connected Node.js backend.',
          rootCause: payload.errorMessage || 'Local mode preview',
          steps: [],
        } as AIDiagnosisResponseDTO,
      };
    }
    return request<{ diagnosis: AIDiagnosisResponseDTO }>('/api/ai/diagnose-error', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

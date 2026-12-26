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
  WebhookCaptureDTO,
  WorkflowDTO,
  WorkflowEdgeDTO,
  WorkflowNodeDTO,
} from '@jaryan-madar/shared';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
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
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${text.slice(0, 160)}`);
      }
      throw new Error(`Invalid JSON response (HTTP ${resp.status})`);
    }
  }
  if (!resp.ok) {
    throw new Error(String(data.error || `HTTP ${resp.status}`));
  }
  return data as T;
}

export const api = {
  getNodes: () => request<{ nodes: NodeCatalogEntry[] }>('/api/nodes'),
  getStats: () => request<DashboardStatsDTO>('/api/workflows/stats'),
  listWorkflows: () => request<{ workflows: WorkflowDTO[] }>('/api/workflows'),
  getWorkflow: (id: string) => request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}`),
  createWorkflow: (payload: {
    name: string;
    description?: string;
    active?: boolean;
    nodes?: WorkflowNodeDTO[];
    edges?: WorkflowEdgeDTO[];
  }) =>
    request<{ workflow: WorkflowDTO }>('/api/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWorkflow: (
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      active: boolean;
      nodes: WorkflowNodeDTO[];
      edges: WorkflowEdgeDTO[];
    }>
  ) =>
    request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWorkflow: (id: string) =>
    request<{ deleted: boolean }>(`/api/workflows/${id}`, { method: 'DELETE' }),
  duplicateWorkflow: (id: string) =>
    request<{ workflow: WorkflowDTO }>(`/api/workflows/${id}/duplicate`, { method: 'POST' }),
  exportWorkflow: (id: string) => request<Record<string, unknown>>(`/api/workflows/${id}/export`),
  importWorkflow: (payload: Record<string, unknown>) =>
    request<{ workflow: WorkflowDTO }>('/api/workflows/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runWorkflow: (id: string, payload?: unknown) =>
    request<{ executionId: string; workflowId: string }>(`/api/workflows/${id}/run`, {
      method: 'POST',
      body: JSON.stringify({ payload }),
    }),
  getLatestWebhookCapture: (webhookId: string) =>
    request<{ capture: WebhookCaptureDTO | null }>(`/api/webhooks/${webhookId}/latest`),

  listExecutions: (limit = 100) =>
    request<{ executions: ExecutionDTO[] }>(`/api/executions?limit=${limit}`),
  getExecution: (id: string) => request<{ execution: ExecutionDTO }>(`/api/executions/${id}`),
  deleteExecution: (id: string) =>
    request<{ deleted: boolean }>(`/api/executions/${id}`, { method: 'DELETE' }),

  listCredentials: () => request<{ credentials: CredentialDTO[] }>('/api/credentials'),
  createCredential: (payload: {
    name: string;
    type: CredentialType;
    metadata?: Record<string, string>;
    secret: Record<string, string>;
  }) =>
    request<{ credential: CredentialDTO }>('/api/credentials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCredential: (id: string) =>
    request<{ deleted: boolean }>(`/api/credentials/${id}`, { method: 'DELETE' }),

  listKv: (prefix = '') =>
    request<{ entries: KvEntryDTO[] }>(`/api/kv${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ''}`),
  setKv: (key: string, value: unknown) =>
    request<{ entry: KvEntryDTO }>('/api/kv', {
      method: 'POST',
      body: JSON.stringify({ key, value }),
    }),
  deleteKv: (key: string) =>
    request<{ deleted: boolean }>(`/api/kv/${encodeURIComponent(key)}`, { method: 'DELETE' }),

  getAISettings: () => request<{ settings: AISettingsPublicDTO }>('/api/settings/ai'),
  updateAISettings: (payload: {
    provider?: AIProviderType;
    geminiModel?: string;
    geminiApiKey?: string | null;
    compatBaseUrl?: string;
    compatModel?: string;
    compatApiKey?: string | null;
  }) =>
    request<{ settings: AISettingsPublicDTO }>('/api/settings/ai', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testAIConnection: (payload?: {
    provider?: AIProviderType;
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  }) =>
    request<{ result: AITestResultDTO }>('/api/settings/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  buildWorkflowWithAI: (prompt: string, language: Language) =>
    request<{ result: AIBuildWorkflowResponseDTO }>('/api/ai/build-workflow', {
      method: 'POST',
      body: JSON.stringify({ prompt, language }),
    }),
  diagnoseErrorWithAI: (payload: {
    executionId?: string;
    workflowName?: string;
    failedNodeName?: string;
    failedNodeType?: string;
    errorMessage?: string;
    inputJson?: unknown;
    language: Language;
  }) =>
    request<{ diagnosis: AIDiagnosisResponseDTO }>('/api/ai/diagnose-error', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

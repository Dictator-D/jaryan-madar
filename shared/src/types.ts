export type Language = 'fa' | 'en';

export type NodeCategory = 'triggers' | 'logic' | 'data' | 'network' | 'ai';

export type NodeStatus = 'idle' | 'running' | 'success' | 'error' | 'skipped';

export type ErrorHandlingMode = 'stop' | 'continue_error_branch';

export interface NodeErrorConfig {
  mode: ErrorHandlingMode;
  maxRetries: number;
  retryDelayMs: number;
}

export interface NodePortDefinition {
  id: string;
  labelFa: string;
  labelEn: string;
  color?: string;
}

export type FieldType =
  | 'string'
  | 'textarea'
  | 'code'
  | 'number'
  | 'boolean'
  | 'select'
  | 'json'
  | 'kv'
  | 'rules'
  | 'credential';

export interface FieldOption {
  value: string;
  labelFa: string;
  labelEn: string;
}

export interface NodeFieldSchema {
  key: string;
  type: FieldType;
  labelFa: string;
  labelEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
  placeholder?: string;
  defaultValue?: unknown;
  required?: boolean;
  options?: FieldOption[];
  credentialType?: CredentialType;
  min?: number;
  max?: number;
  step?: number;
  supportsExpression?: boolean;
  language?: 'javascript' | 'json' | 'html' | 'text';
  showWhen?: { field: string; values: string[] };
}

export interface NodeCatalogEntry {
  type: string;
  category: NodeCategory;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  icon: string;
  version: number;
  inputs: NodePortDefinition[];
  outputs: NodePortDefinition[];
  fields: NodeFieldSchema[];
  defaultConfig: Record<string, unknown>;
  isTrigger?: boolean;
  supportsDynamicOutputs?: boolean;
}

export interface WorkflowNodeData {
  nodeType: string;
  label: string;
  config: Record<string, unknown>;
  errorConfig: NodeErrorConfig;
  notes?: string;
}

export interface WorkflowNodeDTO {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

export interface WorkflowEdgeDTO {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
  type?: string;
  label?: string;
}

export interface WorkflowDTO {
  id: string;
  name: string;
  description: string;
  active: boolean;
  nodes: WorkflowNodeDTO[];
  edges: WorkflowEdgeDTO[];
  webhookId?: string | null;
  createdAt: string;
  updatedAt: string;
  lastRunStatus?: ExecutionStatus | null;
  lastRunAt?: string | null;
}

export type ExecutionStatus = 'pending' | 'running' | 'success' | 'error' | 'cancelled';

export interface ExecutionStepDTO {
  id: string;
  executionId: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: NodeStatus;
  attempt: number;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number;
  inputJson: unknown;
  outputJson: Record<string, unknown[]> | null;
  outputCount: number;
  errorMessage: string | null;
  httpStatus?: number | null;
  portUsed?: string | null;
}

export interface ExecutionDTO {
  id: string;
  workflowId: string;
  workflowName: string;
  triggerType: 'manual' | 'schedule' | 'webhook';
  status: ExecutionStatus;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number;
  errorSummary: string | null;
  steps?: ExecutionStepDTO[];
}

export type SSEEventPayload =
  | {
      type: 'execution:started';
      executionId: string;
      workflowId: string;
      startedAt: string;
    }
  | {
      type: 'node:running';
      executionId: string;
      nodeId: string;
      nodeName: string;
      nodeType: string;
      attempt: number;
      inputJson: unknown;
      startedAt: string;
    }
  | {
      type: 'node:completed';
      executionId: string;
      nodeId: string;
      nodeName: string;
      nodeType: string;
      status: 'success' | 'error' | 'skipped';
      attempt: number;
      durationMs: number;
      outputJson: Record<string, unknown[]> | null;
      outputCount: number;
      errorMessage: string | null;
      httpStatus?: number | null;
      portUsed?: string | null;
      finishedAt: string;
    }
  | {
      type: 'edge:active';
      executionId: string;
      source: string;
      sourceHandle: string;
      target: string;
    }
  | {
      type: 'execution:finished';
      executionId: string;
      workflowId: string;
      status: ExecutionStatus;
      durationMs: number;
      errorSummary: string | null;
      finishedAt: string;
    };

export type CredentialType =
  | 'bearer_token'
  | 'api_key'
  | 'basic_auth'
  | 'telegram_bot'
  | 'github_token'
  | 'discord_bot'
  | 'smtp'
  | 'ai_key'
  | 'google_oauth'
  | 'custom';

export type RuntimeMode = 'backend' | 'local';

export interface CredentialDTO {
  id: string;
  name: string;
  type: CredentialType;
  metadata: Record<string, string>;
  hasSecret: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KvEntryDTO {
  key: string;
  value: unknown;
  updatedAt: string;
}

export type AIProviderType = 'gemini' | 'openai_compatible';

export interface AISettingsPublicDTO {
  provider: AIProviderType;
  geminiModel: string;
  geminiKeyConfigured: boolean;
  geminiKeySource: 'vault' | 'env' | 'none';
  geminiKeyMask: string;
  compatBaseUrl: string;
  compatModel: string;
  compatKeyConfigured: boolean;
  compatKeySource: 'vault' | 'env' | 'none';
  compatKeyMask: string;
  availableGeminiModels: string[];
}

export interface AITestResultDTO {
  ok: boolean;
  provider: AIProviderType;
  model: string;
  latencyMs: number;
  errorKind?: 'invalid_key' | 'model_not_found' | 'network' | 'quota' | 'config' | 'unknown';
  messageFa: string;
  messageEn: string;
}

export interface AIBuildWorkflowResponseDTO {
  nodes: WorkflowNodeDTO[];
  edges: WorkflowEdgeDTO[];
  explanation: string;
  limitations?: string[];
  warning?: string | null;
  suggestedTitle?: string;
}

export interface AIDiagnosisResponseDTO {
  summary: string;
  rootCause: string;
  steps: string[];
  suggestedConfigFix?: string;
}

export interface DashboardStatsDTO {
  totalWorkflows: number;
  activeWorkflows: number;
  totalExecutions: number;
  successRate: number;
  avgDurationMs: number;
  credentialsCount: number;
  kvKeysCount: number;
  recentExecutions: ExecutionDTO[];
}

export interface WebhookCaptureDTO {
  webhookId: string;
  method: string;
  headers: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  receivedAt: string;
}

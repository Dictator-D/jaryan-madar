import type { NodeCatalogEntry, NodeErrorConfig } from '@jaryan-madar/shared';

export type WorkflowItem = Record<string, unknown>;

export interface NodeExecutionContext {
  executionId: string;
  workflowId: string;
  webhookId?: string | null;
  nodeId: string;
  nodeName: string;
  inputItems: WorkflowItem[];
  allNodeOutputs: Map<string, WorkflowItem[]>;
  nodeNamesById: Map<string, string>;
  getCredential: (
    credentialId: string | undefined | null
  ) => { id: string; name: string; type: string; metadata: Record<string, string>; secret: Record<string, string> } | null;
  resolveExpression: <T = unknown>(value: T, item: WorkflowItem, itemIndex?: number) => T;
  getTriggerPayload: () => unknown;
  getSignal: () => AbortSignal;
  setMeta: (meta: { httpStatus?: number | null }) => void;
  logger: (msg: string) => void;
}

export interface NodeExecutionResult {
  outputs: Record<string, WorkflowItem[]>;
  httpStatus?: number | null;
}

export interface ServerNodeModule {
  meta: NodeCatalogEntry;
  execute: (
    config: Record<string, unknown>,
    ctx: NodeExecutionContext
  ) => Promise<NodeExecutionResult>;
}

export const DEFAULT_ERROR_CONFIG: NodeErrorConfig = {
  mode: 'stop',
  maxRetries: 0,
  retryDelayMs: 500,
};

import { create } from 'zustand';
import type { ExecutionStatus, NodeStatus, SSEEventPayload } from '@jaryan-madar/shared';

export interface LiveNodeState {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: NodeStatus;
  attempt: number;
  durationMs: number;
  inputJson: unknown;
  outputJson: Record<string, unknown[]> | null;
  outputCount: number;
  errorMessage: string | null;
  httpStatus?: number | null;
  portUsed?: string | null;
  timestamp: string;
}

interface ExecutionState {
  executionId: string | null;
  executionStatus: ExecutionStatus | null;
  isRunning: boolean;
  totalDurationMs: number;
  errorSummary: string | null;
  nodeStates: Record<string, LiveNodeState>;
  timeline: LiveNodeState[];
  activeEdgeIds: Set<string>;
  selectedStepNodeId: string | null;
  eventSource: EventSource | null;

  subscribeExecution: (executionId: string) => void;
  clearExecution: () => void;
  setSelectedStepNodeId: (nodeId: string | null) => void;
  applyEvent: (evt: SSEEventPayload) => void;
}

export const useExecutionStore = create<ExecutionState>((set, get) => ({
  executionId: null,
  executionStatus: null,
  isRunning: false,
  totalDurationMs: 0,
  errorSummary: null,
  nodeStates: {},
  timeline: [],
  activeEdgeIds: new Set(),
  selectedStepNodeId: null,
  eventSource: null,

  clearExecution: () => {
    const prev = get().eventSource;
    if (prev) prev.close();
    set({
      executionId: null,
      executionStatus: null,
      isRunning: false,
      totalDurationMs: 0,
      errorSummary: null,
      nodeStates: {},
      timeline: [],
      activeEdgeIds: new Set(),
      selectedStepNodeId: null,
      eventSource: null,
    });
  },

  setSelectedStepNodeId: (selectedStepNodeId) => set({ selectedStepNodeId }),

  applyEvent: (evt) => {
    if (evt.type === 'execution:started') {
      set({
        executionId: evt.executionId,
        executionStatus: 'running',
        isRunning: true,
        errorSummary: null,
      });
      return;
    }

    if (evt.type === 'node:running') {
      const next: LiveNodeState = {
        nodeId: evt.nodeId,
        nodeName: evt.nodeName,
        nodeType: evt.nodeType,
        status: 'running',
        attempt: evt.attempt,
        durationMs: 0,
        inputJson: evt.inputJson,
        outputJson: null,
        outputCount: 0,
        errorMessage: null,
        timestamp: evt.startedAt,
      };
      set((s) => ({
        nodeStates: { ...s.nodeStates, [evt.nodeId]: next },
        timeline: [...s.timeline.filter((t) => !(t.nodeId === evt.nodeId && t.status === 'running')), next],
      }));
      return;
    }

    if (evt.type === 'node:completed') {
      const prev = get().nodeStates[evt.nodeId];
      const next: LiveNodeState = {
        nodeId: evt.nodeId,
        nodeName: evt.nodeName,
        nodeType: evt.nodeType,
        status: evt.status,
        attempt: evt.attempt,
        durationMs: evt.durationMs,
        inputJson: prev?.inputJson ?? null,
        outputJson: evt.outputJson,
        outputCount: evt.outputCount,
        errorMessage: evt.errorMessage,
        httpStatus: evt.httpStatus,
        portUsed: evt.portUsed,
        timestamp: evt.finishedAt,
      };
      set((s) => ({
        nodeStates: { ...s.nodeStates, [evt.nodeId]: next },
        timeline: [
          ...s.timeline.filter((t) => t.nodeId !== evt.nodeId),
          next,
        ],
        selectedStepNodeId: s.selectedStepNodeId ?? evt.nodeId,
      }));
      return;
    }

    if (evt.type === 'edge:active') {
      const key = `${evt.source}:${evt.sourceHandle}->${evt.target}`;
      set((s) => {
        const nextSet = new Set(s.activeEdgeIds);
        nextSet.add(key);
        return { activeEdgeIds: nextSet };
      });
      return;
    }

    if (evt.type === 'execution:finished') {
      const es = get().eventSource;
      if (es) es.close();
      set({
        executionStatus: evt.status,
        isRunning: false,
        totalDurationMs: evt.durationMs,
        errorSummary: evt.errorSummary,
        eventSource: null,
      });
    }
  },

  subscribeExecution: (executionId) => {
    const prev = get().eventSource;
    if (prev) prev.close();

    set({
      executionId,
      executionStatus: 'running',
      isRunning: true,
      totalDurationMs: 0,
      errorSummary: null,
      nodeStates: {},
      timeline: [],
      activeEdgeIds: new Set(),
      selectedStepNodeId: null,
    });

    const es = new EventSource(`/api/executions/${executionId}/stream`);
    const eventNames: SSEEventPayload['type'][] = [
      'execution:started',
      'node:running',
      'node:completed',
      'edge:active',
      'execution:finished',
    ];
    for (const name of eventNames) {
      es.addEventListener(name, (raw) => {
        try {
          const payload = JSON.parse((raw as MessageEvent).data) as SSEEventPayload;
          get().applyEvent(payload);
        } catch {
          // ignore malformed event
        }
      });
    }
    es.onerror = () => {
      // Keep UI responsive; stream closes normally after finished event
      if (get().isRunning && es.readyState === EventSource.CLOSED) {
        set({ isRunning: false, eventSource: null });
      }
    };
    set({ eventSource: es });
  },
}));

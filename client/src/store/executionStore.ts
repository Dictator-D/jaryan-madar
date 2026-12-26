import { create } from 'zustand';
import type { ExecutionStatus, NodeStatus, SSEEventPayload } from '@jaryan-madar/shared';
import { playErrorThud, playNodePing, playSuccessChime } from '../utils/sound.ts';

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

const HOP_DELAY_NODE_RUNNING_MS = 420;
const HOP_DELAY_NODE_DONE_MS = 260;
const HOP_DELAY_EDGE_PULSE_MS = 460;

interface ExecutionState {
  executionId: string | null;
  executionStatus: ExecutionStatus | null;
  isRunning: boolean;
  totalDurationMs: number;
  errorSummary: string | null;
  nodeStates: Record<string, LiveNodeState>;
  timeline: LiveNodeState[];
  activeEdgeIds: Set<string>;
  pulsingEdgeIds: Set<string>;
  selectedStepNodeId: string | null;
  eventSource: EventSource | null;

  subscribeExecution: (executionId: string) => void;
  clearExecution: () => void;
  setSelectedStepNodeId: (nodeId: string | null) => void;
  enqueueEvent: (evt: SSEEventPayload) => void;
  applyEvent: (evt: SSEEventPayload) => void;
}

let eventQueue: SSEEventPayload[] = [];
let draining = false;
let stepCounter = 0;
let activeRunToken = 0;
const timers = new Set<ReturnType<typeof setTimeout>>();

function waitMs(ms: number, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      timers.delete(t);
      resolve(token === activeRunToken);
    }, ms);
    timers.add(t);
  });
}

function clearTimers(): void {
  activeRunToken += 1;
  eventQueue = [];
  draining = false;
  stepCounter = 0;
  for (const t of timers) clearTimeout(t);
  timers.clear();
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
  pulsingEdgeIds: new Set(),
  selectedStepNodeId: null,
  eventSource: null,

  clearExecution: () => {
    const prev = get().eventSource;
    if (prev) prev.close();
    clearTimers();
    set({
      executionId: null,
      executionStatus: null,
      isRunning: false,
      totalDurationMs: 0,
      errorSummary: null,
      nodeStates: {},
      timeline: [],
      activeEdgeIds: new Set(),
      pulsingEdgeIds: new Set(),
      selectedStepNodeId: null,
      eventSource: null,
    });
  },

  setSelectedStepNodeId: (selectedStepNodeId) => set({ selectedStepNodeId }),

  enqueueEvent: (evt) => {
    eventQueue.push(evt);
    if (draining) return;
    draining = true;
    const token = activeRunToken;

    void (async () => {
      while (eventQueue.length > 0 && token === activeRunToken) {
        const next = eventQueue.shift()!;
        get().applyEvent(next);

        let delay = 0;
        if (next.type === 'node:running') delay = HOP_DELAY_NODE_RUNNING_MS;
        else if (next.type === 'node:completed') delay = HOP_DELAY_NODE_DONE_MS;
        else if (next.type === 'edge:active') delay = HOP_DELAY_EDGE_PULSE_MS;

        if (delay > 0) {
          const alive = await waitMs(delay, token);
          if (!alive) break;
        }
      }
      if (token === activeRunToken) {
        draining = false;
      }
    })();
  },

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
      playNodePing(stepCounter);
      stepCounter += 1;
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
        timeline: [
          ...s.timeline.filter((t) => !(t.nodeId === evt.nodeId && t.status === 'running')),
          next,
        ],
      }));
      return;
    }

    if (evt.type === 'node:completed') {
      if (evt.status === 'error') playErrorThud();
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
        timeline: [...s.timeline.filter((t) => t.nodeId !== evt.nodeId), next],
        selectedStepNodeId: s.selectedStepNodeId ?? evt.nodeId,
      }));
      return;
    }

    if (evt.type === 'edge:active') {
      const key = `${evt.source}:${evt.sourceHandle}->${evt.target}`;
      const token = activeRunToken;
      set((s) => {
        const nextActive = new Set(s.activeEdgeIds);
        nextActive.add(key);
        const nextPulsing = new Set(s.pulsingEdgeIds);
        nextPulsing.add(key);
        return { activeEdgeIds: nextActive, pulsingEdgeIds: nextPulsing };
      });
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (token !== activeRunToken) return;
        set((s) => {
          const nextPulsing = new Set(s.pulsingEdgeIds);
          nextPulsing.delete(key);
          return { pulsingEdgeIds: nextPulsing };
        });
      }, 520);
      timers.add(timer);
      return;
    }

    if (evt.type === 'execution:finished') {
      const es = get().eventSource;
      if (es) es.close();
      if (evt.status === 'success') playSuccessChime();
      else if (evt.status === 'error') playErrorThud();
      set({
        executionStatus: evt.status,
        isRunning: false,
        totalDurationMs: evt.durationMs,
        errorSummary: evt.errorSummary,
        pulsingEdgeIds: new Set(),
        eventSource: null,
      });
    }
  },

  subscribeExecution: (executionId) => {
    const prev = get().eventSource;
    if (prev) prev.close();
    clearTimers();

    set({
      executionId,
      executionStatus: 'running',
      isRunning: true,
      totalDurationMs: 0,
      errorSummary: null,
      nodeStates: {},
      timeline: [],
      activeEdgeIds: new Set(),
      pulsingEdgeIds: new Set(),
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
          get().enqueueEvent(payload);
        } catch {
          // ignore malformed event
        }
      });
    }
    es.onerror = () => {
      if (get().isRunning && es.readyState === EventSource.CLOSED && eventQueue.length === 0) {
        set({ isRunning: false, eventSource: null });
      }
    };
    set({ eventSource: es });
  },
}));

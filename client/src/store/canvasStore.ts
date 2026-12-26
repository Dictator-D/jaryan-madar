import { create } from 'zustand';
import {
  applyEdgeChanges,
  applyNodeChanges,
  addEdge,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import type {
  CredentialDTO,
  NodeCatalogEntry,
  WorkflowDTO,
  WorkflowEdgeDTO,
  WorkflowNodeDTO,
  WorkflowNodeData,
} from '@jaryan-madar/shared';
import { playSnap } from '../utils/sound.ts';

export type RFWorkflowNode = Node<WorkflowNodeData & Record<string, unknown>, 'workflowNode'>;
export type RFWorkflowEdge = Edge;

interface HistorySnapshot {
  nodes: RFWorkflowNode[];
  edges: RFWorkflowEdge[];
}

interface CanvasState {
  workflowId: string | null;
  workflowName: string;
  workflowDescription: string;
  workflowActive: boolean;
  webhookId: string | null;
  nodes: RFWorkflowNode[];
  edges: RFWorkflowEdge[];
  selectedNodeId: string | null;
  dirty: boolean;
  isAnimatingLayout: boolean;
  catalog: NodeCatalogEntry[];
  credentials: CredentialDTO[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  setCatalog: (catalog: NodeCatalogEntry[]) => void;
  setCredentials: (creds: CredentialDTO[]) => void;
  loadWorkflow: (wf: WorkflowDTO) => void;
  clearCanvas: () => void;
  setMeta: (patch: Partial<{ name: string; description: string; active: boolean }>) => void;
  onNodesChange: (changes: NodeChange<RFWorkflowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<RFWorkflowEdge>[]) => void;
  onConnect: (conn: Connection) => void;
  selectNode: (nodeId: string | null) => void;
  addNodeFromCatalog: (entry: NodeCatalogEntry, position?: { x: number; y: number }) => string;
  updateNodeData: (nodeId: string, patch: Partial<WorkflowNodeData>) => void;
  updateNodeConfig: (nodeId: string, key: string, value: unknown) => void;
  deleteNode: (nodeId: string) => void;
  applyGraph: (nodes: WorkflowNodeDTO[], edges: WorkflowEdgeDTO[], suggestedName?: string) => void;
  setPositionedNodes: (nodes: RFWorkflowNode[]) => void;
  pushSnapshot: () => void;
  undo: () => void;
  redo: () => void;
  markClean: () => void;
  toDTO: () => {
    name: string;
    description: string;
    active: boolean;
    nodes: WorkflowNodeDTO[];
    edges: WorkflowEdgeDTO[];
  };
}

function toRFNode(n: WorkflowNodeDTO): RFWorkflowNode {
  return {
    id: n.id,
    type: 'workflowNode',
    position: n.position || { x: 80, y: 120 },
    data: {
      nodeType: n.data.nodeType,
      label: n.data.label,
      config: n.data.config || {},
      errorConfig: n.data.errorConfig || { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
      notes: n.data.notes,
    },
  };
}

function toRFEdge(e: WorkflowEdgeDTO): RFWorkflowEdge {
  return {
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle || 'main',
    target: e.target,
    targetHandle: e.targetHandle || 'main',
    type: 'animatedEdge',
  };
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  workflowId: null,
  workflowName: 'گردش‌کار بدون عنوان',
  workflowDescription: '',
  workflowActive: false,
  webhookId: null,
  nodes: [],
  edges: [],
  selectedNodeId: null,
  dirty: false,
  isAnimatingLayout: false,
  catalog: [],
  credentials: [],
  past: [],
  future: [],

  setCatalog: (catalog) => set({ catalog }),
  setCredentials: (credentials) => set({ credentials }),

  loadWorkflow: (wf) =>
    set({
      workflowId: wf.id,
      workflowName: wf.name,
      workflowDescription: wf.description || '',
      workflowActive: wf.active,
      webhookId: wf.webhookId || null,
      nodes: (wf.nodes || []).map(toRFNode),
      edges: (wf.edges || []).map(toRFEdge),
      selectedNodeId: null,
      dirty: false,
      past: [],
      future: [],
    }),

  clearCanvas: () =>
    set({
      workflowId: null,
      workflowName: 'گردش‌کار بدون عنوان',
      workflowDescription: '',
      workflowActive: false,
      webhookId: null,
      nodes: [],
      edges: [],
      selectedNodeId: null,
      dirty: false,
      past: [],
      future: [],
    }),

  setMeta: (patch) =>
    set((s) => ({
      workflowName: patch.name ?? s.workflowName,
      workflowDescription: patch.description ?? s.workflowDescription,
      workflowActive: patch.active ?? s.workflowActive,
      dirty: true,
    })),

  pushSnapshot: () => {
    const { nodes, edges, past } = get();
    set({
      past: [...past.slice(-24), { nodes: structuredClone(nodes), edges: structuredClone(edges) }],
      future: [],
    });
  },

  onNodesChange: (changes) => {
    const hasDragEnd = changes.some((c) => c.type === 'position' && c.dragging === false);
    if (hasDragEnd) {
      get().pushSnapshot();
    }
    set((s) => ({
      nodes: applyNodeChanges(changes, s.nodes),
      dirty: changes.some((c) => c.type !== 'select' && c.type !== 'dimensions') ? true : s.dirty,
    }));
  },

  onEdgesChange: (changes) => {
    const meaningful = changes.some((c) => c.type === 'remove');
    if (meaningful) get().pushSnapshot();
    set((s) => ({
      edges: applyEdgeChanges(changes, s.edges),
      dirty: meaningful ? true : s.dirty,
    }));
  },

  onConnect: (conn) => {
    get().pushSnapshot();
    playSnap();
    set((s) => ({
      edges: addEdge(
        {
          ...conn,
          id: `e_${conn.source}_${conn.sourceHandle || 'main'}_${conn.target}_${Date.now()}`,
          type: 'animatedEdge',
        },
        s.edges
      ),
      dirty: true,
    }));
  },

  selectNode: (selectedNodeId) => set({ selectedNodeId }),

  addNodeFromCatalog: (entry, position) => {
    get().pushSnapshot();
    playSnap();
    const { nodes } = get();
    const id = `node_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const xOffset = position?.x ?? (nodes.length ? Math.max(...nodes.map((n) => n.position.x)) + 290 : 100);
    const yOffset = position?.y ?? (nodes.length ? nodes[nodes.length - 1].position.y : 160);
    const newNode: RFWorkflowNode = {
      id,
      type: 'workflowNode',
      position: { x: xOffset, y: yOffset },
      data: {
        nodeType: entry.type,
        label: entry.nameFa,
        config: structuredClone(entry.defaultConfig || {}),
        errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
      },
    };
    set((s) => ({
      nodes: [...s.nodes, newNode],
      selectedNodeId: id,
      dirty: true,
    }));
    return id;
  },

  updateNodeData: (nodeId, patch) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n
      ),
      dirty: true,
    }));
  },

  updateNodeConfig: (nodeId, key, value) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId
          ? { ...n, data: { ...n.data, config: { ...(n.data.config || {}), [key]: value } } }
          : n
      ),
      dirty: true,
    }));
  },

  deleteNode: (nodeId) => {
    get().pushSnapshot();
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== nodeId),
      edges: s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: s.selectedNodeId === nodeId ? null : s.selectedNodeId,
      dirty: true,
    }));
  },

  applyGraph: (nodes, edges, suggestedName) => {
    get().pushSnapshot();
    set((s) => ({
      workflowName: suggestedName || s.workflowName,
      nodes: nodes.map(toRFNode),
      edges: edges.map(toRFEdge),
      selectedNodeId: null,
      dirty: true,
    }));
  },

  setPositionedNodes: (nodes) => {
    get().pushSnapshot();
    set({ nodes, dirty: true, isAnimatingLayout: true });
    setTimeout(() => set({ isAnimatingLayout: false }), 380);
  },

  undo: () => {
    const { past, future, nodes, edges } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      nodes: prev.nodes,
      edges: prev.edges,
      past: past.slice(0, -1),
      future: [{ nodes, edges }, ...future.slice(0, 24)],
      dirty: true,
    });
  },

  redo: () => {
    const { past, future, nodes, edges } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      nodes: next.nodes,
      edges: next.edges,
      future: future.slice(1),
      past: [...past.slice(-24), { nodes, edges }],
      dirty: true,
    });
  },

  markClean: () => set({ dirty: false }),

  toDTO: () => {
    const s = get();
    return {
      name: s.workflowName,
      description: s.workflowDescription,
      active: s.workflowActive,
      nodes: s.nodes.map((n) => ({
        id: n.id,
        type: 'workflowNode',
        position: n.position,
        data: {
          nodeType: n.data.nodeType,
          label: n.data.label,
          config: n.data.config,
          errorConfig: n.data.errorConfig,
          notes: n.data.notes,
        },
      })),
      edges: s.edges.map((e) => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle || 'main',
        target: e.target,
        targetHandle: e.targetHandle || 'main',
        type: 'animatedEdge',
      })),
    };
  },
}));

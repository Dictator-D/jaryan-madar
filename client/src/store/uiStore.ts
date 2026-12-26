import { create } from 'zustand';
import type { AIDiagnosisResponseDTO } from '@jaryan-madar/shared';

export type AppPage = 'dashboard' | 'workflows' | 'editor' | 'credentials' | 'history' | 'settings';
export type InspectorTab = 'config' | 'input' | 'output' | 'error';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export interface DiagnosisTarget {
  executionId?: string;
  workflowName: string;
  failedNodeName: string;
  failedNodeType: string;
  errorMessage: string;
  inputJson?: unknown;
  cached?: AIDiagnosisResponseDTO;
}

interface UIState {
  page: AppPage;
  railExpanded: boolean;
  inspectorOpen: boolean;
  inspectorTab: InspectorTab;
  nodePickerOpen: boolean;
  aiArchitectOpen: boolean;
  consoleOpen: boolean;
  consoleHeight: number;
  diagnosisTarget: DiagnosisTarget | null;
  toasts: ToastMessage[];
  setPage: (page: AppPage) => void;
  toggleRail: () => void;
  setInspectorOpen: (open: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setNodePickerOpen: (open: boolean) => void;
  setAiArchitectOpen: (open: boolean) => void;
  setConsoleOpen: (open: boolean) => void;
  setConsoleHeight: (height: number) => void;
  openDiagnosis: (target: DiagnosisTarget | null) => void;
  pushToast: (kind: ToastMessage['kind'], message: string) => void;
  dismissToast: (id: string) => void;
}

export const useUIStore = create<UIState>((set) => ({
  page: 'dashboard',
  railExpanded: false,
  inspectorOpen: false,
  inspectorTab: 'config',
  nodePickerOpen: false,
  aiArchitectOpen: false,
  consoleOpen: false,
  consoleHeight: 240,
  diagnosisTarget: null,
  toasts: [],
  setPage: (page) => set({ page }),
  toggleRail: () => set((s) => ({ railExpanded: !s.railExpanded })),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setNodePickerOpen: (nodePickerOpen) => set({ nodePickerOpen }),
  setAiArchitectOpen: (aiArchitectOpen) => set({ aiArchitectOpen }),
  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
  setConsoleHeight: (consoleHeight) => set({ consoleHeight: Math.max(140, Math.min(520, consoleHeight)) }),
  openDiagnosis: (diagnosisTarget) => set({ diagnosisTarget }),
  pushToast: (kind, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

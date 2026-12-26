import { useCallback, useEffect, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { api } from '../api/client.ts';
import { useCanvasStore } from '../store/canvasStore.ts';
import { useExecutionStore } from '../store/executionStore.ts';
import { useUIStore } from '../store/uiStore.ts';
import { useIsMobile } from '../hooks/useIsMobile.ts';
import { useI18n } from '../i18n/index.ts';
import { autoLayoutGraph } from '../utils/layout.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { WorkflowCanvas } from '../components/canvas/WorkflowCanvas.tsx';
import { NodePicker } from '../components/canvas/NodePicker.tsx';
import { NodeInspector } from '../components/inspector/NodeInspector.tsx';
import { LiveConsole } from '../components/console/LiveConsole.tsx';
import { AiArchitectDrawer } from '../components/ai/AiArchitectDrawer.tsx';

export function CanvasEditorPage() {
  const [saving, setSaving] = useState(false);
  const workflowId = useCanvasStore((s) => s.workflowId);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const loadWorkflow = useCanvasStore((s) => s.loadWorkflow);
  const toDTO = useCanvasStore((s) => s.toDTO);
  const markClean = useCanvasStore((s) => s.markClean);
  const setPositionedNodes = useCanvasStore((s) => s.setPositionedNodes);
  const setCatalog = useCanvasStore((s) => s.setCatalog);
  const setCredentials = useCanvasStore((s) => s.setCredentials);

  const subscribeExecution = useExecutionStore((s) => s.subscribeExecution);
  const applyEvent = useExecutionStore((s) => s.applyEvent);
  const clearExecution = useExecutionStore((s) => s.clearExecution);
  const setConsoleOpen = useUIStore((s) => s.setConsoleOpen);
  const pushToast = useUIStore((s) => s.pushToast);
  const isMobile = useIsMobile();
  const { t } = useI18n();

  // Keep node catalog and credential metadata fresh
  useEffect(() => {
    void (async () => {
      try {
        const [catRes, credRes] = await Promise.all([api.getNodes(), api.listCredentials()]);
        setCatalog(catRes.nodes);
        setCredentials(credRes.credentials);
      } catch {
        // handled silently on first mount
      }
    })();
  }, [setCatalog, setCredentials]);

  const handleSave = useCallback(async (): Promise<string | null> => {
    setSaving(true);
    try {
      const dto = toDTO();
      if (workflowId) {
        const res = await api.updateWorkflow(workflowId, dto);
        markClean();
        pushToast('success', t.common.saved);
        return res.workflow.id;
      } else {
        const res = await api.createWorkflow(dto);
        loadWorkflow(res.workflow);
        pushToast('success', t.common.saved);
        return res.workflow.id;
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Save failed');
      return null;
    } finally {
      setSaving(false);
    }
  }, [workflowId, toDTO, markClean, loadWorkflow, pushToast, t.common.saved]);

  const handleRun = useCallback(async () => {
    if (nodes.length === 0) return;
    let targetId = workflowId;
    const savedId = await handleSave();
    targetId = savedId || targetId;
    if (!targetId) return;
    try {
      setConsoleOpen(true);
      clearExecution();
      const res = await api.runWorkflow(targetId, undefined, (evt) => applyEvent(evt));
      if (!res.local) {
        subscribeExecution(res.executionId);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Run failed');
    }
  }, [nodes.length, workflowId, handleSave, setConsoleOpen, clearExecution, applyEvent, subscribeExecution, pushToast]);

  const handleAutoLayout = useCallback(() => {
    const laidOut = autoLayoutGraph(nodes, edges, isMobile);
    setPositionedNodes(laidOut);
  }, [nodes, edges, isMobile, setPositionedNodes]);

  const handleExportJson = useCallback(async () => {
    const id = workflowId || (await handleSave());
    if (!id) return;
    try {
      const exported = await api.exportWorkflow(id);
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(toDTO().name || 'workflow').replace(/\s+/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Export failed');
    }
  }, [workflowId, handleSave, toDTO, pushToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
        const res = await api.importWorkflow(parsed);
        loadWorkflow(res.workflow);
        pushToast('success', t.workflows.importedSuccess);
      } catch {
        pushToast('error', t.workflows.importError);
      }
    },
    [loadWorkflow, pushToast, t.workflows]
  );

  return (
    <ReactFlowProvider>
      <div className="flex flex-col h-full min-h-0">
        <TopHeader
          onSave={() => void handleSave()}
          onRun={() => void handleRun()}
          onAutoLayout={handleAutoLayout}
          onExportJson={() => void handleExportJson()}
          onImportJson={(f) => void handleImportJson(f)}
          saving={saving}
        />
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
            <WorkflowCanvas />
            <NodePicker />
            <LiveConsole />
          </div>
          <NodeInspector />
        </div>
        <AiArchitectDrawer />
      </div>
    </ReactFlowProvider>
  );
}

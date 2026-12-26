import { useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useExecutionStore } from '../../store/executionStore.ts';
import { useUIStore } from '../../store/uiStore.ts';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useI18n } from '../../i18n/index.ts';
import { JsonTreeViewer } from '../inspector/JsonTreeViewer.tsx';
import { BottomSheet } from '../layout/BottomSheet.tsx';

export function LiveConsole() {
  const consoleOpen = useUIStore((s) => s.consoleOpen);
  const setConsoleOpen = useUIStore((s) => s.setConsoleOpen);
  const consoleHeight = useUIStore((s) => s.consoleHeight);
  const setConsoleHeight = useUIStore((s) => s.setConsoleHeight);
  const openDiagnosis = useUIStore((s) => s.openDiagnosis);

  const workflowName = useCanvasStore((s) => s.workflowName);
  const executionId = useExecutionStore((s) => s.executionId);
  const executionStatus = useExecutionStore((s) => s.executionStatus);
  const totalDurationMs = useExecutionStore((s) => s.totalDurationMs);
  const timeline = useExecutionStore((s) => s.timeline);
  const selectedStepNodeId = useExecutionStore((s) => s.selectedStepNodeId);
  const setSelectedStepNodeId = useExecutionStore((s) => s.setSelectedStepNodeId);
  const clearExecution = useExecutionStore((s) => s.clearExecution);

  const isMobile = useIsMobile();
  const { t } = useI18n();
  const dragStartY = useRef<number | null>(null);
  const dragStartH = useRef<number>(consoleHeight);

  const activeStep =
    timeline.find((s) => s.nodeId === selectedStepNodeId) || timeline[timeline.length - 1];

  const handleResizeStart = (e: React.PointerEvent) => {
    dragStartY.current = e.clientY;
    dragStartH.current = consoleHeight;
    const onMove = (ev: PointerEvent) => {
      if (dragStartY.current === null) return;
      const delta = dragStartY.current - ev.clientY;
      setConsoleHeight(dragStartH.current + delta);
    };
    const onUp = () => {
      dragStartY.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const innerContent =
    timeline.length === 0 ? (
      <div className="h-full flex items-center justify-center p-6 text-xs text-[#646B7D] text-center">
        {t.console.noLogs}
      </div>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] h-full min-h-0">
        {/* Step Timeline */}
        <div className="border-b lg:border-b-0 lg:border-e border-[#262A35] overflow-y-auto p-2 space-y-1 max-h-[160px] lg:max-h-none">
          {timeline.map((step) => {
            const active = activeStep?.nodeId === step.nodeId;
            return (
              <button
                key={step.nodeId}
                type="button"
                onClick={() => setSelectedStepNodeId(step.nodeId)}
                className={`w-full text-start flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-xs transition-colors ${
                  active
                    ? 'bg-[#222630] border border-[#3A4052] text-[#F3F4F6]'
                    : 'hover:bg-[#1A1D24] text-[#9CA3AF] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {step.status === 'running' && (
                    <Loader2 size={14} strokeWidth={2} className="text-[#E5A93B] animate-spin shrink-0" />
                  )}
                  {step.status === 'success' && (
                    <CheckCircle2 size={14} strokeWidth={2} className="text-[#2FB380] shrink-0" />
                  )}
                  {step.status === 'error' && (
                    <AlertCircle size={14} strokeWidth={2} className="text-[#E05252] shrink-0" />
                  )}
                  <span className="truncate font-medium">{step.nodeName}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono-ltr tabular-nums text-[10px]">
                  {step.httpStatus && (
                    <span
                      className={`px-1.5 py-0.5 rounded ${
                        step.httpStatus >= 400
                          ? 'bg-[#E05252]/18 text-[#E05252]'
                          : 'bg-[#2FB380]/18 text-[#2FB380]'
                      }`}
                    >
                      {step.httpStatus}
                    </span>
                  )}
                  <span className="text-[#646B7D]">{step.durationMs}ms</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Step Payload */}
        <div className="p-3 overflow-y-auto min-w-0 space-y-2.5">
          {activeStep && (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                    {activeStep.nodeName}
                  </span>
                  <span className="text-[11px] font-mono-ltr text-[#646B7D] tabular-nums">
                    {activeStep.durationMs}ms • {activeStep.outputCount} {t.common.items}
                  </span>
                </div>
                {activeStep.status === 'error' && (
                  <button
                    type="button"
                    onClick={() =>
                      openDiagnosis({
                        executionId: executionId || undefined,
                        workflowName,
                        failedNodeName: activeStep.nodeName,
                        failedNodeType: activeStep.nodeType,
                        errorMessage: activeStep.errorMessage || 'Unknown error',
                        inputJson: activeStep.inputJson,
                      })
                    }
                    className="h-8 px-2.5 rounded-[8px] bg-[#7C6FF0]/16 hover:bg-[#7C6FF0]/24 border border-[#7C6FF0]/40 text-[#F3F4F6] text-[11px] font-medium inline-flex items-center gap-1.5"
                  >
                    <Sparkles size={13} strokeWidth={1.75} className="text-[#7C6FF0]" />
                    {t.console.diagnoseAi}
                  </button>
                )}
              </div>

              {activeStep.errorMessage && (
                <div className="p-2.5 rounded-[9px] bg-[#E05252]/12 border border-[#E05252]/30 text-xs font-mono-ltr text-[#E05252] break-words">
                  {activeStep.errorMessage}
                </div>
              )}

              <JsonTreeViewer
                data={activeStep.outputJson ?? activeStep.inputJson ?? {}}
              />
            </>
          )}
        </div>
      </div>
    );

  if (isMobile) {
    return (
      <BottomSheet
        open={consoleOpen}
        title={t.console.title}
        onClose={() => setConsoleOpen(false)}
        initialSnap="half"
      >
        {innerContent}
      </BottomSheet>
    );
  }

  if (!consoleOpen) return null;

  return (
    <div
      style={{ height: consoleHeight }}
      className="hidden lg:flex flex-col shrink-0 bg-[#13151A] border-t border-[#262A35] z-20"
    >
      {/* Drag Resize Bar */}
      <div
        onPointerDown={handleResizeStart}
        className="h-1.5 w-full cursor-row-resize hover:bg-[#3A4052] transition-colors shrink-0"
      />
      {/* Console Header */}
      <div className="h-9 shrink-0 px-4 border-b border-[#262A35] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-[#F3F4F6]">{t.console.title}</span>
          {executionStatus && (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums"
              style={{
                backgroundColor:
                  executionStatus === 'success'
                    ? 'rgba(47,179,128,0.14)'
                    : executionStatus === 'error'
                      ? 'rgba(224,82,82,0.14)'
                      : 'rgba(229,169,59,0.14)',
                color:
                  executionStatus === 'success'
                    ? '#2FB380'
                    : executionStatus === 'error'
                      ? '#E05252'
                      : '#E5A93B',
              }}
            >
              {t.status[executionStatus]} {totalDurationMs > 0 ? `• ${totalDurationMs}ms` : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {timeline.length > 0 && (
            <button
              type="button"
              onClick={clearExecution}
              className="p-1.5 rounded-[7px] text-[#646B7D] hover:text-[#F3F4F6] hover:bg-[#222630]"
              title={t.console.clear}
              aria-label={t.console.clear}
            >
              <Trash2 size={14} strokeWidth={1.75} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setConsoleOpen(false)}
            className="p-1.5 rounded-[7px] text-[#646B7D] hover:text-[#F3F4F6] hover:bg-[#222630]"
            title={t.common.close}
            aria-label={t.common.close}
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">{innerContent}</div>
    </div>
  );
}

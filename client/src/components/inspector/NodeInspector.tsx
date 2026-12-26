import { AnimatePresence, motion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useExecutionStore } from '../../store/executionStore.ts';
import { useUIStore, type InspectorTab } from '../../store/uiStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useI18n } from '../../i18n/index.ts';
import { CATEGORY_META, resolveNodeIcon } from '../../utils/icons.ts';
import { NodeConfigForm } from './NodeConfigForm.tsx';
import { JsonTreeViewer } from './JsonTreeViewer.tsx';
import { ErrorRetryPanel } from './ErrorRetryPanel.tsx';
import { BottomSheet } from '../layout/BottomSheet.tsx';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

export function NodeInspector() {
  const open = useUIStore((s) => s.inspectorOpen);
  const setOpen = useUIStore((s) => s.setInspectorOpen);
  const tab = useUIStore((s) => s.inspectorTab);
  const setTab = useUIStore((s) => s.setInspectorTab);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const nodes = useCanvasStore((s) => s.nodes);
  const catalog = useCanvasStore((s) => s.catalog);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const liveState = useExecutionStore((s) =>
    selectedNodeId ? s.nodeStates[selectedNodeId] : undefined
  );
  const isMobile = useIsMobile();
  const { t, isRtl } = useI18n();

  const node = nodes.find((n) => n.id === selectedNodeId);
  const meta = node ? catalog.find((c) => c.type === node.data.nodeType) : undefined;

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'config', label: t.inspector.tabs.config },
    { id: 'input', label: t.inspector.tabs.input },
    { id: 'output', label: t.inspector.tabs.output },
    { id: 'error', label: t.inspector.tabs.error },
  ];

  const body =
    node && meta ? (
      <div className="flex flex-col h-full gap-4">
        {/* Editable Display Label */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#9CA3AF]">
            {t.inspector.nodeLabel}
          </label>
          <input
            type="text"
            value={node.data.label}
            onChange={(e) => updateNodeData(node.id, { label: e.target.value })}
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] focus:border-[#3A4052] text-sm font-medium text-[#F3F4F6]"
          />
        </div>

        {/* Shared-element Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-[10px] bg-[#0C0D10] border border-[#262A35]">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative h-8 rounded-[7px] text-[11px] font-medium transition-colors truncate px-1 ${
                  active ? 'text-[#F3F4F6]' : 'text-[#646B7D] hover:text-[#9CA3AF]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="inspector-active-tab"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 rounded-[7px] bg-[#222630] border border-[#3A4052]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pb-4">
          {tab === 'config' && (
            <NodeConfigForm
              nodeId={node.id}
              meta={meta}
              config={node.data.config || {}}
            />
          )}
          {tab === 'input' &&
            (liveState?.inputJson !== undefined && liveState?.inputJson !== null ? (
              <JsonTreeViewer data={liveState.inputJson} />
            ) : (
              <div className="text-xs text-[#646B7D] bg-[#0C0D10] border border-[#262A35] rounded-[10px] p-4 text-center">
                {t.inspector.noInputYet}
              </div>
            ))}
          {tab === 'output' &&
            (liveState?.outputJson ? (
              <JsonTreeViewer data={liveState.outputJson} />
            ) : liveState?.errorMessage ? (
              <div className="text-xs text-[#E05252] bg-[#E05252]/10 border border-[#E05252]/30 rounded-[10px] p-3 font-mono-ltr">
                {liveState.errorMessage}
              </div>
            ) : (
              <div className="text-xs text-[#646B7D] bg-[#0C0D10] border border-[#262A35] rounded-[10px] p-4 text-center">
                {t.inspector.noOutputYet}
              </div>
            ))}
          {tab === 'error' && (
            <ErrorRetryPanel
              value={
                node.data.errorConfig || { mode: 'stop', maxRetries: 0, retryDelayMs: 500 }
              }
              onChange={(errorConfig) => updateNodeData(node.id, { errorConfig })}
            />
          )}
        </div>

        {/* Footer Delete */}
        <div className="pt-3 border-t border-[#262A35] shrink-0">
          <button
            type="button"
            onClick={() => {
              deleteNode(node.id);
              setOpen(false);
            }}
            className="w-full h-10 rounded-[10px] bg-[#E05252]/12 hover:bg-[#E05252]/20 border border-[#E05252]/25 text-[#E05252] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Trash2 size={15} strokeWidth={1.75} />
            {t.editor.deleteNode}
          </button>
        </div>
      </div>
    ) : null;

  if (isMobile) {
    return (
      <BottomSheet
        open={open && Boolean(node)}
        title={node?.data.label || t.inspector.title}
        onClose={() => setOpen(false)}
        initialSnap="full"
      >
        {body}
      </BottomSheet>
    );
  }

  const Icon = resolveNodeIcon(meta?.icon);
  const color = meta ? CATEGORY_META[meta.category] : CATEGORY_META.data;

  return (
    <AnimatePresence>
      {open && node && meta && (
        <motion.aside
          initial={{ x: isRtl ? -380 : 380, opacity: 0.6 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: isRtl ? -380 : 380, opacity: 0 }}
          transition={SPRING_TACTILE}
          className={`hidden lg:flex flex-col w-[380px] shrink-0 h-full bg-[#13151A] z-30 ${
            isRtl ? 'border-r border-[#262A35]' : 'border-l border-[#262A35]'
          }`}
        >
          <div className="h-[52px] shrink-0 px-4 border-b border-[#262A35] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: color.tint, color: color.color }}
              >
                <Icon size={15} strokeWidth={1.75} />
              </div>
              <span className="text-sm font-semibold text-[#F3F4F6] truncate">
                {t.inspector.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630]"
              aria-label={t.common.close}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
          <div className="flex-1 min-h-0 p-4 overflow-hidden">{body}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

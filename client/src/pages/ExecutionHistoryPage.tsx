import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ExecutionDTO } from '@jaryan-madar/shared';
import { api } from '../api/client.ts';
import { useUIStore } from '../store/uiStore.ts';
import { useI18n } from '../i18n/index.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { JsonTreeViewer } from '../components/inspector/JsonTreeViewer.tsx';
import { SPRING_TACTILE, TactileButton } from '../components/common/TactileButton.tsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.tsx';

export function ExecutionHistoryPage() {
  const [executions, setExecutions] = useState<ExecutionDTO[]>([]);
  const [detail, setDetail] = useState<ExecutionDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExecutionDTO | null>(null);

  const openDiagnosis = useUIStore((s) => s.openDiagnosis);
  const pushToast = useUIStore((s) => s.pushToast);
  const { t, lang } = useI18n();

  const refresh = async () => {
    try {
      const res = await api.listExecutions(100);
      setExecutions(res.executions);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenDetail = async (exec: ExecutionDTO) => {
    try {
      const res = await api.getExecution(exec.id);
      setDetail(res.execution);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteExecution(deleteTarget.id);
      setDeleteTarget(null);
      if (detail?.id === deleteTarget.id) setDetail(null);
      await refresh();
      pushToast('success', t.common.delete);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="flex flex-col h-full min-h-0">
      <TopHeader />
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-[96px] lg:pb-8">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs lg:text-sm text-[#9CA3AF]">{t.history.subtitle}</p>
            <TactileButton variant="secondary" size="sm" onClick={() => void refresh()}>
              <RefreshCw size={14} strokeWidth={1.75} />
              <span>{t.common.refresh}</span>
            </TactileButton>
          </div>

          {/* Mobile: Strictly Two-Row Stacked Cards */}
          <div className="lg:hidden space-y-3">
            {executions.map((exec) => (
              <article
                key={exec.id}
                className="rounded-[14px] bg-[#1A1D24] border border-[#262A35] p-3.5 space-y-3"
              >
                {/* Top row: status icon, full readable workflow name, timestamp/duration */}
                <button
                  type="button"
                  onClick={() => void handleOpenDetail(exec)}
                  className="w-full text-start flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {exec.status === 'success' && (
                      <CheckCircle2 size={18} strokeWidth={1.75} className="text-[#2FB380] shrink-0 mt-0.5" />
                    )}
                    {exec.status === 'error' && (
                      <AlertCircle size={18} strokeWidth={1.75} className="text-[#E05252] shrink-0 mt-0.5" />
                    )}
                    {(exec.status === 'running' || exec.status === 'pending') && (
                      <Loader2 size={18} strokeWidth={1.75} className="text-[#E5A93B] animate-spin shrink-0 mt-0.5" />
                    )}
                    <span className="text-sm font-semibold text-[#F3F4F6] leading-snug break-words">
                      {exec.workflowName}
                    </span>
                  </div>
                  <div className="text-end shrink-0 space-y-0.5 whitespace-nowrap tabular-nums">
                    <div className="text-[11px] font-mono-ltr text-[#9CA3AF]">
                      {exec.durationMs}ms
                    </div>
                    <div className="text-[10px] text-[#646B7D]">
                      {formatTime(exec.startedAt)}
                    </div>
                  </div>
                </button>

                {/* Bottom row: status pill, AI Error Diagnosis button (on errors), delete action */}
                <div className="pt-2.5 border-t border-[#262A35] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
                      style={{
                        backgroundColor:
                          exec.status === 'success'
                            ? 'rgba(47,179,128,0.14)'
                            : exec.status === 'error'
                              ? 'rgba(224,82,82,0.14)'
                              : 'rgba(229,169,59,0.14)',
                        color:
                          exec.status === 'success'
                            ? '#2FB380'
                            : exec.status === 'error'
                              ? '#E05252'
                              : '#E5A93B',
                      }}
                    >
                      {t.status[exec.status]}
                    </span>
                    <span className="text-[11px] text-[#646B7D]">
                      {t.history.trigger[exec.triggerType]}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {exec.status === 'error' && (
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        className="min-h-[40px] px-2.5 text-[11px] border-[#7C6FF0]/40"
                        onClick={() =>
                          openDiagnosis({
                            executionId: exec.id,
                            workflowName: exec.workflowName,
                            failedNodeName: exec.workflowName,
                            failedNodeType: 'workflow',
                            errorMessage: exec.errorSummary || 'Execution error',
                          })
                        }
                      >
                        <Sparkles size={13} strokeWidth={1.75} className="text-[#7C6FF0]" />
                        <span>{t.history.aiDiagnose}</span>
                      </TactileButton>
                    )}
                    <TactileButton
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(exec)}
                      className="hover:text-[#E05252]"
                      aria-label={t.common.delete}
                    >
                      <Trash2 size={16} strokeWidth={1.75} />
                    </TactileButton>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-[16px] bg-[#13151A] border border-[#262A35] overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#1A1D24] border-b border-[#262A35] text-xs text-[#9CA3AF]">
                <tr>
                  <th className="py-3 px-4 text-start font-medium">{t.common.status}</th>
                  <th className="py-3 px-4 text-start font-medium">{t.nav.workflows}</th>
                  <th className="py-3 px-4 text-start font-medium">Trigger</th>
                  <th className="py-3 px-4 text-start font-medium">{t.common.duration}</th>
                  <th className="py-3 px-4 text-start font-medium">{t.common.time}</th>
                  <th className="py-3 px-4 text-end font-medium">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A35]">
                {executions.map((exec) => (
                  <tr key={exec.id} className="hover:bg-[#1A1D24]/70 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor:
                            exec.status === 'success'
                              ? 'rgba(47,179,128,0.14)'
                              : exec.status === 'error'
                                ? 'rgba(224,82,82,0.14)'
                                : 'rgba(229,169,59,0.14)',
                          color:
                            exec.status === 'success'
                              ? '#2FB380'
                              : exec.status === 'error'
                                ? '#E05252'
                                : '#E5A93B',
                        }}
                      >
                        {t.status[exec.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#F3F4F6]">{exec.workflowName}</td>
                    <td className="py-3 px-4 text-xs text-[#9CA3AF]">
                      {t.history.trigger[exec.triggerType]}
                    </td>
                    <td className="py-3 px-4 font-mono-ltr tabular-nums text-xs text-[#9CA3AF] whitespace-nowrap">
                      {exec.durationMs}ms
                    </td>
                    <td className="py-3 px-4 tabular-nums text-xs text-[#646B7D] whitespace-nowrap">
                      {formatTime(exec.startedAt)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {exec.status === 'error' && (
                          <TactileButton
                            variant="secondary"
                            size="sm"
                            className="border-[#7C6FF0]/40"
                            onClick={() =>
                              openDiagnosis({
                                executionId: exec.id,
                                workflowName: exec.workflowName,
                                failedNodeName: exec.workflowName,
                                failedNodeType: 'workflow',
                                errorMessage: exec.errorSummary || 'Execution error',
                              })
                            }
                          >
                            <Sparkles size={13} strokeWidth={1.75} className="text-[#7C6FF0]" />
                            <span>{t.history.aiDiagnose}</span>
                          </TactileButton>
                        )}
                        <TactileButton
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleOpenDetail(exec)}
                          title={t.history.viewDetails}
                        >
                          <Eye size={15} strokeWidth={1.75} />
                        </TactileButton>
                        <TactileButton
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(exec)}
                          title={t.common.delete}
                          className="hover:text-[#E05252]"
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </TactileButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {executions.length === 0 && (
            <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] py-16 text-center text-sm text-[#646B7D]">
              {t.history.empty}
            </div>
          )}
        </div>
      </div>

      {/* Step Detail Modal */}
      <AnimatePresence>
        {detail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/65"
              onClick={() => setDetail(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={SPRING_TACTILE}
              className="relative w-full max-w-2xl max-h-[85dvh] rounded-[16px] bg-[#13151A] border border-[#262A35] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#262A35] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F3F4F6] truncate">
                    {detail.workflowName}
                  </h3>
                  <p className="text-[11px] font-mono-ltr text-[#646B7D] tabular-nums">
                    {t.status[detail.status]} • {detail.durationMs}ms
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  className="p-2 rounded-[8px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630]"
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {(detail.steps || []).map((st) => (
                  <div
                    key={st.id}
                    className="rounded-[12px] bg-[#1A1D24] border border-[#262A35] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F3F4F6]">{st.nodeName}</span>
                      <span
                        className="font-mono-ltr tabular-nums"
                        style={{ color: st.status === 'error' ? '#E05252' : '#2FB380' }}
                      >
                        {st.durationMs}ms • {st.outputCount} {t.common.items}
                      </span>
                    </div>
                    {st.errorMessage && (
                      <div className="p-2 rounded-[8px] bg-[#E05252]/12 text-xs font-mono-ltr text-[#E05252]">
                        {st.errorMessage}
                      </div>
                    )}
                    {st.outputJson && <JsonTreeViewer data={st.outputJson} searchable={false} />}
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.common.delete}
        description={t.history.deleteConfirm}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

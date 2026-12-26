import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  GitFork,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { WorkflowDTO } from '@jaryan-madar/shared';
import { api } from '../api/client.ts';
import { useCanvasStore } from '../store/canvasStore.ts';
import { useUIStore } from '../store/uiStore.ts';
import { useI18n } from '../i18n/index.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { TactileButton } from '../components/common/TactileButton.tsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.tsx';

export function WorkflowsListPage() {
  const [workflows, setWorkflows] = useState<WorkflowDTO[]>([]);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<WorkflowDTO | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadWorkflow = useCanvasStore((s) => s.loadWorkflow);
  const clearCanvas = useCanvasStore((s) => s.clearCanvas);
  const setPage = useUIStore((s) => s.setPage);
  const pushToast = useUIStore((s) => s.pushToast);
  const { t, lang, isRtl } = useI18n();

  const refresh = async () => {
    try {
      const res = await api.listWorkflows();
      setWorkflows(res.workflows);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q)
    );
  }, [workflows, search]);

  const handleOpen = (wf: WorkflowDTO) => {
    loadWorkflow(wf);
    setPage('editor');
  };

  const handleCreate = () => {
    clearCanvas();
    setPage('editor');
  };

  const handleDuplicate = async (wf: WorkflowDTO) => {
    try {
      await api.duplicateWorkflow(wf.id);
      await refresh();
      pushToast('success', t.common.saved);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleExport = async (wf: WorkflowDTO) => {
    try {
      const data = await api.exportWorkflow(wf.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${wf.name.replace(/\s+/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      await api.importWorkflow(parsed);
      await refresh();
      pushToast('success', t.workflows.importedSuccess);
    } catch {
      pushToast('error', t.workflows.importError);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteWorkflow(deleteTarget.id);
      setDeleteTarget(null);
      await refresh();
      pushToast('success', t.common.delete);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <TopHeader />
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-[96px] lg:pb-8">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* Action bar (single Create button — no duplicate in header!) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={16}
                strokeWidth={1.75}
                className={`absolute top-1/2 -translate-y-1/2 text-[#646B7D] ${
                  isRtl ? 'right-3' : 'left-3'
                }`}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.search}
                className={`w-full h-11 rounded-[12px] bg-[#13151A] border border-[#262A35] focus:border-[#3A4052] text-sm text-[#F3F4F6] placeholder-[#646B7D] ${
                  isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'
                }`}
              />
            </div>

            <div className="flex items-center gap-2">
              <TactileButton
                variant="secondary"
                className="min-h-[44px]"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={16} strokeWidth={1.75} />
                <span>{t.common.import}</span>
              </TactileButton>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImport(f);
                  e.target.value = '';
                }}
              />
              <TactileButton
                variant="primary"
                className="min-h-[44px]"
                onClick={handleCreate}
              >
                <Plus size={16} strokeWidth={2} />
                <span>{t.workflows.createNew}</span>
              </TactileButton>
            </div>
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((wf) => (
              <div
                key={wf.id}
                className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] hover:border-[#3A4052] transition-colors p-4 flex flex-col justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => handleOpen(wf)}
                  className="text-start space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F3F4F6] leading-snug">
                      {wf.name}
                    </h3>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                      style={{
                        backgroundColor: wf.active
                          ? 'rgba(47,179,128,0.14)'
                          : 'rgba(100,107,125,0.18)',
                        color: wf.active ? '#2FB380' : '#9CA3AF',
                      }}
                    >
                      {wf.active ? t.common.active : t.common.inactive}
                    </span>
                  </div>
                  <p className="text-xs text-[#9CA3AF] line-clamp-2 leading-relaxed min-h-[34px]">
                    {wf.description || t.brand.tagline}
                  </p>
                  <div className="text-[11px] text-[#646B7D] tabular-nums">
                    {wf.nodes.length} {t.workflows.nodesCount} • {wf.edges.length}{' '}
                    {t.workflows.edgesCount}
                    {wf.lastRunAt && (
                      <>
                        {' • '}
                        {new Date(wf.lastRunAt).toLocaleDateString(
                          lang === 'fa' ? 'fa-IR' : 'en-US'
                        )}
                      </>
                    )}
                  </div>
                </button>

                <div className="pt-3 border-t border-[#262A35] flex items-center justify-between gap-2">
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpen(wf)}
                  >
                    <GitFork size={14} strokeWidth={1.75} />
                    <span>{t.dashboard.openEditor}</span>
                  </TactileButton>
                  <div className="flex items-center gap-1">
                    <TactileButton
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDuplicate(wf)}
                      title={t.common.duplicate}
                    >
                      <Copy size={15} strokeWidth={1.75} />
                    </TactileButton>
                    <TactileButton
                      variant="ghost"
                      size="icon"
                      onClick={() => handleExport(wf)}
                      title={t.common.export}
                    >
                      <Download size={15} strokeWidth={1.75} />
                    </TactileButton>
                    <TactileButton
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(wf)}
                      title={t.common.delete}
                      className="hover:text-[#E05252]"
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                    </TactileButton>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] py-16 text-center text-sm text-[#646B7D]">
              {t.common.empty}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.workflows.deleteConfirmTitle}
        description={t.workflows.deleteConfirmDesc}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

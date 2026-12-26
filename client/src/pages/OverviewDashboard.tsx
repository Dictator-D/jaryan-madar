import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Plus,
  Sparkles,
  Timer,
} from 'lucide-react';
import type { DashboardStatsDTO, WorkflowDTO } from '@jaryan-madar/shared';
import { api } from '../api/client.ts';
import { useCanvasStore } from '../store/canvasStore.ts';
import { useUIStore } from '../store/uiStore.ts';
import { useI18n } from '../i18n/index.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { TactileButton } from '../components/common/TactileButton.tsx';
import { AiArchitectDrawer } from '../components/ai/AiArchitectDrawer.tsx';

export function OverviewDashboard() {
  const [stats, setStats] = useState<DashboardStatsDTO | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowDTO[]>([]);
  const setPage = useUIStore((s) => s.setPage);
  const setAiArchitectOpen = useUIStore((s) => s.setAiArchitectOpen);
  const pushToast = useUIStore((s) => s.pushToast);
  const loadWorkflow = useCanvasStore((s) => s.loadWorkflow);
  const clearCanvas = useCanvasStore((s) => s.clearCanvas);
  const { t, lang, isRtl } = useI18n();

  const ArrowIcon = isRtl ? ArrowUpLeft : ArrowUpRight;

  useEffect(() => {
    void (async () => {
      try {
        const [s, w] = await Promise.all([api.getStats(), api.listWorkflows()]);
        setStats(s);
        setWorkflows(w.workflows.slice(0, 3));
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Failed to load dashboard');
      }
    })();
  }, [pushToast]);

  const metricTiles = [
    {
      label: t.dashboard.stats.successRate,
      value: `${stats?.successRate ?? 0}%`,
      icon: CheckCircle2,
      color: '#2FB380',
      tint: 'rgba(47, 179, 128, 0.14)',
    },
    {
      label: t.dashboard.stats.executions,
      value: stats?.totalExecutions ?? 0,
      icon: Activity,
      color: '#E85D3F',
      tint: 'rgba(232, 93, 63, 0.14)',
    },
    {
      label: t.dashboard.stats.credentials,
      value: stats?.credentialsCount ?? 0,
      icon: KeyRound,
      color: '#7C6FF0',
      tint: 'rgba(124, 111, 240, 0.14)',
    },
    {
      label: t.dashboard.stats.avgDuration,
      value: `${stats?.avgDurationMs ?? 0}ms`,
      icon: Timer,
      color: '#C95B6E',
      tint: 'rgba(201, 91, 110, 0.14)',
    },
  ];

  const recentExecutions = (stats?.recentExecutions || []).slice(0, 3);
  const hasWorkflows = workflows.length > 0;
  const hasExecutions = recentExecutions.length > 0;

  const handleOpenWorkflow = (wf: WorkflowDTO) => {
    loadWorkflow(wf);
    setPage('editor');
  };

  const handleCreateNew = () => {
    clearCanvas();
    setPage('editor');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <TopHeader />
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-[96px] lg:pb-8">
        <div className="max-w-5xl mx-auto space-y-4 lg:space-y-5">
          {/* Build with AI Hero Card */}
          <section className="rounded-[18px] bg-[#13151A] border border-[#262A35] p-4 lg:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#7C6FF0]/14 text-[#7C6FF0] text-[11px] font-semibold">
                <Sparkles size={12} strokeWidth={1.75} />
                {t.dashboard.aiHeroBadge}
              </span>
              <h1 className="text-lg lg:text-2xl font-bold text-[#F3F4F6] tracking-tight">
                {t.dashboard.aiHeroTitle}
              </h1>
              <p className="text-xs lg:text-sm text-[#9CA3AF] leading-relaxed">
                {t.dashboard.aiHeroDesc}
              </p>
            </div>

            <div className="grid grid-cols-2 lg:flex items-center gap-2 shrink-0">
              <TactileButton
                variant="primary"
                className="w-full lg:w-auto min-h-[42px]"
                onClick={() => setAiArchitectOpen(true)}
              >
                <Sparkles size={15} strokeWidth={1.75} />
                <span>{t.dashboard.buildWithAi}</span>
              </TactileButton>
              <TactileButton
                variant="secondary"
                className="w-full lg:w-auto min-h-[42px]"
                onClick={handleCreateNew}
              >
                <Plus size={15} strokeWidth={1.75} />
                <span>{t.dashboard.newWorkflow}</span>
              </TactileButton>
            </div>
          </section>

          {/* Compact Horizontal Stat Tiles (2x2 mobile, 4-col desktop) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3">
            {metricTiles.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.label}
                  className="rounded-[14px] bg-[#1A1D24] border border-[#262A35] px-3.5 py-3 min-h-[68px] flex items-center gap-3"
                >
                  <div
                    className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: m.tint, color: m.color }}
                  >
                    <Icon size={17} strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base lg:text-lg font-bold text-[#F3F4F6] tabular-nums leading-tight truncate">
                      {m.value}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] truncate mt-0.5">
                      {m.label}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Conditional sections: hidden completely when empty so there is zero clutter */}
          {(hasWorkflows || hasExecutions) && (
            <section
              className={`grid grid-cols-1 gap-4 ${
                hasWorkflows && hasExecutions ? 'lg:grid-cols-2' : ''
              }`}
            >
              {hasWorkflows && (
                <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#F3F4F6]">
                      {t.dashboard.quickStart}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPage('workflows')}
                      className="text-xs text-[#E85D3F] hover:underline"
                    >
                      {t.nav.workflows}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {workflows.map((wf) => (
                      <button
                        key={wf.id}
                        type="button"
                        onClick={() => handleOpenWorkflow(wf)}
                        className="w-full text-start px-3.5 py-3 rounded-[12px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] hover:border-[#3A4052] transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#F3F4F6] truncate">
                            {wf.name}
                          </div>
                          <div className="text-[11px] text-[#646B7D] tabular-nums mt-0.5">
                            {wf.nodes.length} {t.workflows.nodesCount} • {wf.edges.length}{' '}
                            {t.workflows.edgesCount}
                          </div>
                        </div>
                        <ArrowIcon size={16} strokeWidth={1.75} className="text-[#646B7D] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {hasExecutions && (
                <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#F3F4F6]">
                      {t.dashboard.recentExecutions}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPage('history')}
                      className="text-xs text-[#E85D3F] hover:underline"
                    >
                      {t.nav.history}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {recentExecutions.map((exec) => (
                      <div
                        key={exec.id}
                        className="px-3.5 py-2.5 rounded-[12px] bg-[#1A1D24] border border-[#262A35] flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {exec.status === 'success' ? (
                            <CheckCircle2 size={15} strokeWidth={1.75} className="text-[#2FB380] shrink-0" />
                          ) : (
                            <AlertCircle size={15} strokeWidth={1.75} className="text-[#E05252] shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                            {exec.workflowName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] tabular-nums">
                          <span className="font-mono-ltr text-[#9CA3AF]">{exec.durationMs}ms</span>
                          <span className="text-[#646B7D] hidden sm:inline">
                            {new Date(exec.startedAt).toLocaleTimeString(
                              lang === 'fa' ? 'fa-IR' : 'en-US',
                              { hour: '2-digit', minute: '2-digit' }
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <AiArchitectDrawer />
    </div>
  );
}

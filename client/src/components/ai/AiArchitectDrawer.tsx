import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Loader2, Sparkles, X } from 'lucide-react';
import type { AIBuildWorkflowResponseDTO } from '@jaryan-madar/shared';
import { useUIStore } from '../../store/uiStore.ts';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useI18n } from '../../i18n/index.ts';
import { api } from '../../api/client.ts';
import { autoLayoutGraph } from '../../utils/layout.ts';
import { BottomSheet } from '../layout/BottomSheet.tsx';
import { SPRING_TACTILE, TactileButton } from '../common/TactileButton.tsx';

export function AiArchitectDrawer() {
  const open = useUIStore((s) => s.aiArchitectOpen);
  const setOpen = useUIStore((s) => s.setAiArchitectOpen);
  const setPage = useUIStore((s) => s.setPage);
  const pushToast = useUIStore((s) => s.pushToast);
  const applyGraph = useCanvasStore((s) => s.applyGraph);
  const isMobile = useIsMobile();
  const { t, lang, isRtl } = useI18n();

  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AIBuildWorkflowResponseDTO | null>(null);

  const handleGenerate = async () => {
    if (prompt.trim().length < 4) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.buildWorkflowWithAI(prompt.trim(), lang);
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!result || result.nodes.length === 0) return;
    const rfNodes = result.nodes.map((n) => ({
      ...n,
      type: 'workflowNode' as const,
      data: { ...n.data },
    }));
    const rfEdges = result.edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle || 'main',
      target: e.target,
      targetHandle: e.targetHandle || 'main',
      type: 'animatedEdge',
    }));
    const laidOut = autoLayoutGraph(rfNodes, rfEdges, isMobile);
    applyGraph(
      laidOut.map((n) => ({
        id: n.id,
        type: 'workflowNode',
        position: n.position,
        data: n.data,
      })),
      result.edges,
      result.suggestedTitle
    );
    setOpen(false);
    setPage('editor');
    pushToast('success', lang === 'fa' ? 'گردش‌کار هوشمند روی بوم اعمال شد.' : 'AI workflow applied to canvas.');
  };

  const body = (
    <div className="flex flex-col h-full gap-4">
      <p className="text-xs text-[#9CA3AF] leading-relaxed">{t.ai.builderSubtitle}</p>

      <div className="space-y-2.5">
        <textarea
          rows={4}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t.ai.promptPlaceholder}
          className="w-full rounded-[12px] bg-[#111318] border border-[#262A35] focus:border-[#7C6FF0] p-3 text-sm text-[#F3F4F6] placeholder-[#646B7D] leading-relaxed resize-y"
        />
        <TactileButton
          variant="primary"
          className="w-full"
          disabled={loading || prompt.trim().length < 4}
          onClick={handleGenerate}
        >
          {loading ? (
            <Loader2 size={16} strokeWidth={2} className="animate-spin" />
          ) : (
            <Sparkles size={16} strokeWidth={1.75} />
          )}
          {loading ? t.ai.generating : t.ai.generateBtn}
        </TactileButton>
      </div>

      {error && (
        <div className="p-3 rounded-[12px] bg-[#E05252]/12 border border-[#E05252]/30 text-xs text-[#E05252] leading-relaxed">
          {error}
        </div>
      )}

      {result && (
        <div className="flex-1 overflow-y-auto space-y-3 pb-2">
          {/* Honesty Guardrail Warning Card */}
          {result.warning && (
            <div className="p-3.5 rounded-[12px] bg-[#D99B26]/14 border border-[#D99B26]/40 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D99B26]">
                <AlertTriangle size={15} strokeWidth={1.75} />
                <span>{t.ai.warningTitle}</span>
              </div>
              <p className="text-xs text-[#F3F4F6] leading-relaxed">{result.warning}</p>
              {result.limitations && result.limitations.length > 0 && (
                <ul className="list-disc ps-4 text-[11px] text-[#9CA3AF] space-y-0.5">
                  {result.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Educational Walkthrough */}
          {result.explanation && (
            <div className="p-3.5 rounded-[12px] bg-[#1A1D24] border border-[#262A35] space-y-1.5">
              <div className="text-xs font-semibold text-[#F3F4F6]">
                {t.ai.explanationTitle}
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed whitespace-pre-wrap">
                {result.explanation}
              </p>
            </div>
          )}

          {/* Generated Summary & Apply Button */}
          {result.nodes.length > 0 && (
            <div className="p-3.5 rounded-[12px] bg-[#0C0D10] border border-[#262A35] space-y-3">
              <div className="flex items-center justify-between text-xs text-[#9CA3AF] tabular-nums">
                <span className="font-semibold text-[#F3F4F6]">
                  {result.suggestedTitle || t.workflows.untitled}
                </span>
                <span>
                  {result.nodes.length} {t.workflows.nodesCount} • {result.edges.length}{' '}
                  {t.workflows.edgesCount}
                </span>
              </div>
              <TactileButton
                variant="primary"
                className="w-full"
                onClick={handleApply}
              >
                <Check size={16} strokeWidth={2} />
                {t.ai.applyToCanvas}
              </TactileButton>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet
        open={open}
        title={t.ai.builderTitle}
        onClose={() => setOpen(false)}
        initialSnap="full"
      >
        {body}
      </BottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="hidden lg:block fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <motion.aside
            initial={{ x: isRtl ? -440 : 440 }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? -440 : 440 }}
            transition={SPRING_TACTILE}
            className={`absolute top-0 bottom-0 w-[440px] bg-[#13151A] flex flex-col p-5 shadow-2xl ${
              isRtl ? 'left-0 border-r border-[#262A35]' : 'right-0 border-l border-[#262A35]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#262A35]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[10px] bg-[#7C6FF0]/16 flex items-center justify-center text-[#7C6FF0]">
                  <Sparkles size={17} strokeWidth={1.75} />
                </div>
                <h2 className="text-sm font-semibold text-[#F3F4F6]">{t.ai.builderTitle}</h2>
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
            <div className="flex-1 min-h-0">{body}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

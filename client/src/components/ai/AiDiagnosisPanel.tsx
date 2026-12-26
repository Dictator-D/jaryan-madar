import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Sparkles, X } from 'lucide-react';
import type { AIDiagnosisResponseDTO } from '@jaryan-madar/shared';
import { useUIStore } from '../../store/uiStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { api } from '../../api/client.ts';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

export function AiDiagnosisPanel() {
  const target = useUIStore((s) => s.diagnosisTarget);
  const openDiagnosis = useUIStore((s) => s.openDiagnosis);
  const { t, lang } = useI18n();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<AIDiagnosisResponseDTO | null>(null);

  useEffect(() => {
    if (!target) {
      setDiagnosis(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDiagnosis(null);
    api
      .diagnoseErrorWithAI({
        executionId: target.executionId,
        workflowName: target.workflowName,
        failedNodeName: target.failedNodeName,
        failedNodeType: target.failedNodeType,
        errorMessage: target.errorMessage,
        inputJson: target.inputJson,
        language: lang,
      })
      .then((res) => {
        if (!cancelled) setDiagnosis(res.diagnosis);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Diagnosis failed');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target, lang]);

  return (
    <AnimatePresence>
      {target && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/65"
            onClick={() => openDiagnosis(null)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={SPRING_TACTILE}
            className="relative w-full max-w-lg rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 space-y-4 max-h-[85dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#262A35]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[10px] bg-[#7C6FF0]/16 flex items-center justify-center text-[#7C6FF0] shrink-0">
                  <Sparkles size={17} strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F3F4F6] truncate">
                    {t.ai.diagnosisTitle}
                  </h3>
                  <p className="text-[11px] text-[#646B7D] truncate">{target.failedNodeName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openDiagnosis(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[10px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630]"
              >
                <X size={17} strokeWidth={1.75} />
              </button>
            </div>

            <div className="p-2.5 rounded-[10px] bg-[#E05252]/10 border border-[#E05252]/25 text-xs font-mono-ltr text-[#E05252] break-words">
              {target.errorMessage}
            </div>

            {loading && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#9CA3AF]">
                <Loader2 size={16} strokeWidth={2} className="animate-spin text-[#7C6FF0]" />
                <span>{t.ai.diagnosing}</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-[10px] bg-[#D99B26]/14 border border-[#D99B26]/35 text-xs text-[#D99B26] leading-relaxed">
                {error}
              </div>
            )}

            {diagnosis && (
              <div className="space-y-3 text-xs leading-relaxed">
                <p className="text-sm text-[#F3F4F6] font-medium">{diagnosis.summary}</p>
                <div className="p-3 rounded-[10px] bg-[#13151A] border border-[#262A35]">
                  <div className="font-semibold text-[#9CA3AF] mb-1">{t.ai.rootCause}</div>
                  <p className="text-[#F3F4F6]">{diagnosis.rootCause}</p>
                </div>
                {diagnosis.steps.length > 0 && (
                  <div className="p-3 rounded-[10px] bg-[#13151A] border border-[#262A35]">
                    <div className="font-semibold text-[#9CA3AF] mb-1.5">{t.ai.fixSteps}</div>
                    <ol className="list-decimal ps-4 space-y-1 text-[#F3F4F6]">
                      {diagnosis.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {diagnosis.suggestedConfigFix && (
                  <div className="p-3 rounded-[10px] bg-[#0C0D10] border border-[#262A35]">
                    <div className="font-semibold text-[#9CA3AF] mb-1">
                      {t.ai.configSuggestion}
                    </div>
                    <code className="text-[11px] text-[#2FA37C] break-all">
                      {diagnosis.suggestedConfigFix}
                    </code>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

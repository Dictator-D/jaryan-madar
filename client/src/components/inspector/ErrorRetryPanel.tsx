import type { NodeErrorConfig } from '@jaryan-madar/shared';
import { useI18n } from '../../i18n/index.ts';

interface ErrorRetryPanelProps {
  value: NodeErrorConfig;
  onChange: (next: NodeErrorConfig) => void;
}

export function ErrorRetryPanel({ value, onChange }: ErrorRetryPanelProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#9CA3AF]">
          {t.inspector.errorMode}
        </label>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onChange({ ...value, mode: 'stop' })}
            className={`w-full text-start p-3 rounded-[10px] border text-xs transition-colors ${
              value.mode === 'stop'
                ? 'bg-[#222630] border-[#E05252] text-[#F3F4F6]'
                : 'bg-[#111318] border-[#262A35] text-[#9CA3AF] hover:border-[#3A4052]'
            }`}
          >
            {t.inspector.stopOnError}
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...value, mode: 'continue_error_branch' })}
            className={`w-full text-start p-3 rounded-[10px] border text-xs transition-colors ${
              value.mode === 'continue_error_branch'
                ? 'bg-[#222630] border-[#E5A93B] text-[#F3F4F6]'
                : 'bg-[#111318] border-[#262A35] text-[#9CA3AF] hover:border-[#3A4052]'
            }`}
          >
            {t.inspector.continueErrorBranch}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#9CA3AF]">
            {t.inspector.maxRetries}
          </label>
          <input
            type="number"
            min={0}
            max={10}
            value={value.maxRetries}
            onChange={(e) =>
              onChange({ ...value, maxRetries: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })
            }
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6] tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#9CA3AF]">
            {t.inspector.retryDelay}
          </label>
          <input
            type="number"
            min={50}
            max={30000}
            step={100}
            value={value.retryDelayMs}
            onChange={(e) =>
              onChange({
                ...value,
                retryDelayMs: Math.max(50, Math.min(30000, Number(e.target.value) || 500)),
              })
            }
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6] tabular-nums"
          />
        </div>
      </div>
    </div>
  );
}

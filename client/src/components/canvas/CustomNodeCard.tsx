import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useCanvasStore, type RFWorkflowNode } from '../../store/canvasStore.ts';
import { useExecutionStore } from '../../store/executionStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { CATEGORY_META, resolveNodeIcon } from '../../utils/icons.ts';
import { useI18n } from '../../i18n/index.ts';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

export const CustomNodeCard = memo(function CustomNodeCard({
  id,
  data,
  selected,
}: NodeProps<RFWorkflowNode>) {
  const catalog = useCanvasStore((s) => s.catalog);
  const liveState = useExecutionStore((s) => s.nodeStates[id]);
  const isMobile = useIsMobile();
  const { lang } = useI18n();

  const meta = catalog.find((c) => c.type === data.nodeType);
  const category = meta?.category || 'data';
  const catColors = CATEGORY_META[category];
  const Icon = resolveNodeIcon(meta?.icon);
  const status = liveState?.status || 'idle';
  const hasErrorBranch = data.errorConfig?.mode === 'continue_error_branch';

  const inputs = meta?.inputs?.length ? meta.inputs : [];
  const baseOutputs = meta?.outputs?.length ? meta.outputs : [];
  const allOutputs = hasErrorBranch
    ? [...baseOutputs, { id: 'error', labelFa: 'خطا', labelEn: 'Error', color: '#E05252' }]
    : baseOutputs;

  const targetPos = isMobile ? Position.Top : Position.Left;
  const sourcePos = isMobile ? Position.Bottom : Position.Right;

  const borderClass =
    status === 'error'
      ? 'border-[#E05252]'
      : status === 'success'
        ? 'border-[#2FB380]'
        : status === 'running'
          ? 'border-[#E5A93B]/60'
          : selected
            ? 'border-[#3A4052]'
            : 'border-[#262A35] hover:border-[#3A4052]';

  const subtitleMeta = (() => {
    const cfg = data.config || {};
    if (data.nodeType === 'http_request' && cfg.url) {
      return {
        text: `${String(cfg.method || 'GET')} ${String(cfg.url).replace(/^https?:\/\//, '').slice(0, 26)}`,
        isCode: true,
      };
    }
    if (data.nodeType === 'schedule_trigger') {
      return {
        text:
          cfg.mode === 'custom'
            ? String(cfg.cronExpression || '')
            : `${String(cfg.intervalValue || 15)} ${String(cfg.intervalUnit || 'min')}`,
        isCode: true,
      };
    }
    if (data.nodeType === 'kv_storage') {
      return {
        text: `${String(cfg.operation || 'get').toUpperCase()} • ${String(cfg.key || '')}`,
        isCode: true,
      };
    }
    if (data.nodeType === 'if_condition' && Array.isArray(cfg.rules) && cfg.rules[0]) {
      const r = cfg.rules[0] as Record<string, string>;
      return {
        text: `${r.field || ''} ${r.operator || ''} ${r.value || ''}`.trim(),
        isCode: true,
      };
    }
    return {
      text: lang === 'fa' ? meta?.nameFa || data.nodeType : meta?.nameEn || data.nodeType,
      isCode: false,
    };
  })();

  return (
    <motion.div
      initial={{ opacity: 0.9, scale: 0.97 }}
      animate={{
        opacity: 1,
        scale: status === 'running' ? 1.028 : 1,
      }}
      whileHover={{ y: -1.5 }}
      transition={SPRING_TACTILE}
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      className={clsx(
        'relative w-[240px] rounded-[14px] bg-[#1A1D24] border transition-all duration-200 select-none',
        borderClass,
        status === 'running' && 'node-lamp-lit',
        status === 'success' && 'node-lamp-success',
        status === 'error' && 'node-lamp-error'
      )}
    >
      {/* Input Handles */}
      {inputs.map((inp, idx) => {
        const offsetPct = inputs.length === 1 ? 50 : ((idx + 1) / (inputs.length + 1)) * 100;
        return (
          <Handle
            key={inp.id}
            id={inp.id}
            type="target"
            position={targetPos}
            style={
              isMobile
                ? { left: `${offsetPct}%`, width: 12, height: 12, background: '#3A4052' }
                : { top: `${offsetPct}%`, width: 11, height: 11, background: '#3A4052' }
            }
          />
        );
      })}

      {/* Node Body */}
      <div className="p-3.5">
        <div className="flex items-start gap-2.5">
          <div
            className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: catColors.tint, color: catColors.color }}
          >
            <Icon size={18} strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-[#F3F4F6] truncate leading-snug">
              {data.label}
            </div>
            <div
              className={clsx(
                'text-[11px] text-[#646B7D] truncate mt-0.5',
                subtitleMeta.isCode && 'font-mono-ltr'
              )}
            >
              {subtitleMeta.text}
            </div>
          </div>
        </div>

        {/* Status / Duration / Output Badge Row */}
        <div className="mt-3 pt-2.5 border-t border-[#262A35]/80 flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {status === 'running' && (
              <>
                <Loader2 size={13} strokeWidth={2} className="text-[#E5A93B] animate-spin shrink-0" />
                <span className="text-[#E5A93B] font-medium truncate">
                  {lang === 'fa' ? 'در حال اجرا...' : 'Running...'}
                </span>
              </>
            )}
            {status === 'success' && (
              <>
                <CheckCircle2 size={13} strokeWidth={2} className="text-[#2FB380] shrink-0" />
                <span className="text-[#2FB380] font-medium tabular-nums">
                  {liveState?.durationMs ?? 0}ms
                </span>
              </>
            )}
            {status === 'error' && (
              <>
                <AlertCircle size={13} strokeWidth={2} className="text-[#E05252] shrink-0" />
                <span className="text-[#E05252] font-medium truncate">
                  {lang === 'fa' ? 'خطا' : 'Error'}
                </span>
              </>
            )}
            {status === 'idle' && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: catColors.color }}
              />
            )}
          </div>

          {(status === 'success' || status === 'error') && liveState && (
            <motion.span
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_TACTILE}
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0"
              style={{
                backgroundColor:
                  status === 'error' ? 'rgba(224,82,82,0.14)' : 'rgba(47,179,128,0.14)',
                color: status === 'error' ? '#E05252' : '#2FB380',
              }}
            >
              {liveState.outputCount} {lang === 'fa' ? 'آیتم' : 'items'}
            </motion.span>
          )}
        </div>
      </div>

      {/* Output Handles */}
      {allOutputs.map((out, idx) => {
        const offsetPct =
          allOutputs.length === 1 ? 50 : ((idx + 1) / (allOutputs.length + 1)) * 100;
        const handleColor = out.color || catColors.color;
        return (
          <Handle
            key={out.id}
            id={out.id}
            type="source"
            position={sourcePos}
            title={lang === 'fa' ? out.labelFa : out.labelEn}
            style={
              isMobile
                ? { left: `${offsetPct}%`, width: 12, height: 12, background: handleColor }
                : { top: `${offsetPct}%`, width: 11, height: 11, background: handleColor }
            }
          />
        );
      })}
    </motion.div>
  );
});

import { useState } from 'react';
import { Check, Copy, Plus, Trash2, Webhook } from 'lucide-react';
import type { NodeCatalogEntry, NodeFieldSchema } from '@jaryan-madar/shared';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useUIStore } from '../../store/uiStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { api } from '../../api/client.ts';
import { ExpressionEditor } from './ExpressionEditor.tsx';
import { JsonTreeViewer } from './JsonTreeViewer.tsx';

interface NodeConfigFormProps {
  nodeId: string;
  meta: NodeCatalogEntry;
  config: Record<string, unknown>;
}

const OPERATORS = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'greaterThan',
  'lessThan',
  'greaterOrEqual',
  'lessOrEqual',
  'regex',
  'isEmpty',
  'isNotEmpty',
];

export function NodeConfigForm({ nodeId, meta, config }: NodeConfigFormProps) {
  const updateNodeConfig = useCanvasStore((s) => s.updateNodeConfig);
  const credentials = useCanvasStore((s) => s.credentials);
  const webhookId = useCanvasStore((s) => s.webhookId);
  const pushToast = useUIStore((s) => s.pushToast);
  const { t, lang } = useI18n();
  const [copiedWh, setCopiedWh] = useState(false);
  const [latestCapture, setLatestCapture] = useState<unknown>(null);

  const liveWebhookUrl = webhookId
    ? `${
        window.location.port === '5173'
          ? `${window.location.protocol}//${window.location.hostname}:3001`
          : window.location.origin
      }/api/webhooks/${webhookId}`
    : '';

  const renderField = (field: NodeFieldSchema) => {
    if (field.showWhen) {
      const currentVal = String(config[field.showWhen.field] ?? meta.defaultConfig[field.showWhen.field] ?? '');
      if (!field.showWhen.values.includes(currentVal)) return null;
    }

    const label = lang === 'fa' ? field.labelFa : field.labelEn;
    const desc = lang === 'fa' ? field.descriptionFa : field.descriptionEn;
    const rawVal = config[field.key] ?? field.defaultValue ?? '';

    return (
      <div key={field.key} className="space-y-1.5">
        <label className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
          <span>{label}</span>
          {field.required && <span className="text-[10px] text-[#E85D3F]">{t.common.required}</span>}
        </label>

        {field.type === 'string' && (
          <ExpressionEditor
            value={String(rawVal ?? '')}
            onChange={(val) => updateNodeConfig(nodeId, field.key, val)}
            placeholder={field.placeholder}
            supportsExpression={field.supportsExpression}
          />
        )}

        {field.type === 'textarea' && (
          <ExpressionEditor
            multiline
            value={String(rawVal ?? '')}
            onChange={(val) => updateNodeConfig(nodeId, field.key, val)}
            placeholder={field.placeholder}
            supportsExpression={field.supportsExpression}
          />
        )}

        {(field.type === 'code' || field.type === 'json') && (
          <ExpressionEditor
            codeMode
            value={
              typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal ?? {}, null, 2)
            }
            onChange={(val) => updateNodeConfig(nodeId, field.key, val)}
            placeholder={field.placeholder}
            supportsExpression={field.supportsExpression}
          />
        )}

        {field.type === 'number' && (
          <input
            type="number"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={Number(rawVal ?? 0)}
            onChange={(e) => updateNodeConfig(nodeId, field.key, Number(e.target.value))}
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6] tabular-nums"
          />
        )}

        {field.type === 'boolean' && (
          <button
            type="button"
            onClick={() => updateNodeConfig(nodeId, field.key, !Boolean(rawVal))}
            className={`h-9 px-3 rounded-[10px] border text-xs font-medium inline-flex items-center gap-2 transition-colors ${
              Boolean(rawVal)
                ? 'bg-[#2FB380]/14 border-[#2FB380]/50 text-[#2FB380]'
                : 'bg-[#111318] border-[#262A35] text-[#9CA3AF]'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                Boolean(rawVal) ? 'bg-[#2FB380]' : 'bg-[#646B7D]'
              }`}
            />
            {Boolean(rawVal) ? t.common.yes : t.common.no}
          </button>
        )}

        {field.type === 'select' && (
          <select
            value={String(rawVal ?? '')}
            onChange={(e) => updateNodeConfig(nodeId, field.key, e.target.value)}
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs text-[#F3F4F6]"
          >
            {(field.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'fa' ? opt.labelFa : opt.labelEn}
              </option>
            ))}
          </select>
        )}

        {field.type === 'credential' && (
          <select
            value={String(rawVal ?? '')}
            onChange={(e) => updateNodeConfig(nodeId, field.key, e.target.value)}
            className="w-full h-9 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs text-[#F3F4F6]"
          >
            <option value="">{t.inspector.selectCredential}</option>
            {credentials
              .filter((c) => !field.credentialType || c.type === field.credentialType)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({t.credentials.types[c.type]})
                </option>
              ))}
          </select>
        )}

        {field.type === 'kv' && (() => {
          const rows = Array.isArray(rawVal)
            ? (rawVal as Array<{ key: string; value: string }>)
            : [];
          return (
            <div className="space-y-2">
              {rows.map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={row.key}
                    placeholder={t.inspector.keyPlaceholder}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, key: e.target.value };
                      updateNodeConfig(nodeId, field.key, next);
                    }}
                    className="w-[38%] h-8 px-2 rounded-[8px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={row.value}
                    placeholder={t.inspector.valuePlaceholder}
                    onChange={(e) => {
                      const next = [...rows];
                      next[idx] = { ...row, value: e.target.value };
                      updateNodeConfig(nodeId, field.key, next);
                    }}
                    className="flex-1 min-w-0 h-8 px-2 rounded-[8px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                  />
                  <button
                    type="button"
                    onClick={() => updateNodeConfig(nodeId, field.key, rows.filter((_, i) => i !== idx))}
                    className="p-1.5 text-[#646B7D] hover:text-[#E05252]"
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => updateNodeConfig(nodeId, field.key, [...rows, { key: '', value: '' }])}
                className="h-8 px-2.5 rounded-[8px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6] inline-flex items-center gap-1"
              >
                <Plus size={13} strokeWidth={1.75} />
                {t.inspector.addPair}
              </button>
            </div>
          );
        })()}

        {field.type === 'rules' && (() => {
          const rules = Array.isArray(rawVal)
            ? (rawVal as Array<{ field: string; operator: string; value?: string }>)
            : [];
          return (
            <div className="space-y-2">
              {rules.map((r, idx) => (
                <div key={idx} className="p-2.5 rounded-[10px] bg-[#0C0D10] border border-[#262A35] space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={r.field}
                      placeholder={t.inspector.fieldPlaceholder}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, field: e.target.value };
                        updateNodeConfig(nodeId, field.key, next);
                      }}
                      className="flex-1 min-w-0 h-8 px-2 rounded-[8px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                    <button
                      type="button"
                      onClick={() => updateNodeConfig(nodeId, field.key, rules.filter((_, i) => i !== idx))}
                      className="p-1 text-[#646B7D] hover:text-[#E05252]"
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={r.operator}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, operator: e.target.value };
                        updateNodeConfig(nodeId, field.key, next);
                      }}
                      className="h-8 px-2 rounded-[8px] bg-[#111318] border border-[#262A35] text-[11px] font-mono-ltr text-[#F3F4F6]"
                    >
                      {OPERATORS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                    {!['isEmpty', 'isNotEmpty'].includes(r.operator) && (
                      <input
                        type="text"
                        dir="ltr"
                        value={r.value ?? ''}
                        placeholder={t.inspector.valuePlaceholder}
                        onChange={(e) => {
                          const next = [...rules];
                          next[idx] = { ...r, value: e.target.value };
                          updateNodeConfig(nodeId, field.key, next);
                        }}
                        className="h-8 px-2 rounded-[8px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                      />
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateNodeConfig(nodeId, field.key, [
                    ...rules,
                    { field: '', operator: 'equals', value: '' },
                  ])
                }
                className="h-8 px-2.5 rounded-[8px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6] inline-flex items-center gap-1"
              >
                <Plus size={13} strokeWidth={1.75} />
                {t.inspector.addRule}
              </button>
            </div>
          );
        })()}

        {desc && <p className="text-[11px] text-[#646B7D] leading-relaxed">{desc}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Live Webhook URL helper panel */}
      {meta.type === 'webhook_trigger' && liveWebhookUrl && (
        <div className="p-3 rounded-[12px] bg-[#0C0D10] border border-[#262A35] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#D99B26]">
            <Webhook size={14} strokeWidth={1.75} />
            <span>{t.editor.webhookUrlLabel}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <code className="flex-1 min-w-0 truncate px-2 py-1.5 rounded-[8px] bg-[#13151A] border border-[#262A35] text-[11px] text-[#F3F4F6]">
              {liveWebhookUrl}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(liveWebhookUrl);
                setCopiedWh(true);
                setTimeout(() => setCopiedWh(false), 1500);
              }}
              className="h-8 px-2.5 rounded-[8px] bg-[#1A1D24] border border-[#262A35] text-xs text-[#F3F4F6] shrink-0"
            >
              {copiedWh ? <Check size={14} className="text-[#2FB380]" /> : <Copy size={14} />}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#646B7D]">{t.editor.webhookCopyHint}</span>
            <button
              type="button"
              onClick={async () => {
                if (!webhookId) return;
                try {
                  const res = await api.getLatestWebhookCapture(webhookId);
                  if (res.capture) {
                    setLatestCapture(res.capture);
                  } else {
                    pushToast('info', t.editor.noCaptureYet);
                  }
                } catch (err) {
                  pushToast('error', err instanceof Error ? err.message : 'Error');
                }
              }}
              className="text-[11px] text-[#E85D3F] hover:underline shrink-0"
            >
              {t.editor.testCapture}
            </button>
          </div>
          {latestCapture !== null && (
            <JsonTreeViewer data={latestCapture} searchable={false} />
          )}
        </div>
      )}

      {meta.fields.map(renderField)}
    </div>
  );
}

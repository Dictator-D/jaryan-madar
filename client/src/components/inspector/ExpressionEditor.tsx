import { useMemo, useState } from 'react';
import { Braces } from 'lucide-react';
import { useExecutionStore } from '../../store/executionStore.ts';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useI18n } from '../../i18n/index.ts';

interface ExpressionEditorProps {
  value: string;
  onChange: (val: string) => void;
  multiline?: boolean;
  codeMode?: boolean;
  placeholder?: string;
  supportsExpression?: boolean;
}

export function ExpressionEditor({
  value,
  onChange,
  multiline = false,
  codeMode = false,
  placeholder,
  supportsExpression = false,
}: ExpressionEditorProps) {
  const { t } = useI18n();
  const [showHelper, setShowHelper] = useState(false);
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId);
  const nodeStates = useExecutionStore((s) => s.nodeStates);
  const edges = useCanvasStore((s) => s.edges);
  const nodes = useCanvasStore((s) => s.nodes);

  const suggestions = useMemo(() => {
    const out: string[] = ['{{$json}}', '{{$now}}'];
    if (!selectedNodeId) return out;

    const incoming = edges.filter((e) => e.target === selectedNodeId);
    for (const edge of incoming) {
      const srcNode = nodes.find((n) => n.id === edge.source);
      const srcState = nodeStates[edge.source];
      const firstItem = srcState?.outputJson
        ? Object.values(srcState.outputJson).flat()[0]
        : undefined;
      if (firstItem && typeof firstItem === 'object') {
        for (const key of Object.keys(firstItem as Record<string, unknown>).slice(0, 8)) {
          out.push(`{{$json.${key}}}`);
          if (srcNode?.data.label) {
            out.push(`{{$node["${srcNode.data.label}"].json.${key}}}`);
          }
        }
      }
    }
    return Array.from(new Set(out));
  }, [selectedNodeId, edges, nodes, nodeStates]);

  const insertExpr = (token: string) => {
    onChange(value ? `${value}${value.endsWith(' ') ? '' : ''}${token}` : token);
    setShowHelper(false);
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        {multiline || codeMode ? (
          <textarea
            dir={codeMode || value.includes('{{') ? 'ltr' : undefined}
            rows={codeMode ? 6 : 3}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`w-full rounded-[10px] bg-[#111318] border border-[#262A35] focus:border-[#3A4052] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#646B7D] resize-y ${
              codeMode ? 'font-mono-ltr leading-relaxed' : ''
            }`}
          />
        ) : (
          <input
            type="text"
            dir={value.startsWith('http') || value.includes('{{') ? 'ltr' : undefined}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full h-9 rounded-[10px] bg-[#111318] border border-[#262A35] focus:border-[#3A4052] px-3 text-xs text-[#F3F4F6] placeholder-[#646B7D]"
          />
        )}

        {supportsExpression && (
          <button
            type="button"
            onClick={() => setShowHelper((v) => !v)}
            title={t.inspector.expressionHint}
            className="mt-1 inline-flex items-center gap-1 px-2 py-1 rounded-[7px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] text-[10px] font-mono-ltr text-[#4C7EF3]"
          >
            <Braces size={11} strokeWidth={2} />
            <span>{'{{...}}'}</span>
          </button>
        )}
      </div>

      {supportsExpression && showHelper && (
        <div className="flex flex-wrap gap-1.5 p-2 rounded-[10px] bg-[#0C0D10] border border-[#262A35]">
          {suggestions.map((expr) => (
            <button
              key={expr}
              type="button"
              onClick={() => insertExpr(expr)}
              className="px-2 py-1 rounded-[6px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] text-[10px] font-mono-ltr text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              {expr}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

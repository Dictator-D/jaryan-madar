import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Search } from 'lucide-react';
import { useI18n } from '../../i18n/index.ts';

interface JsonTreeViewerProps {
  data: unknown;
  searchable?: boolean;
}

function JsonNode({
  label,
  value,
  depth = 0,
  searchTerm,
}: {
  label?: string;
  value: unknown;
  depth?: number;
  searchTerm: string;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const isObject = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);

  if (!isObject) {
    const strVal =
      value === null
        ? 'null'
        : value === undefined
          ? 'undefined'
          : typeof value === 'string'
            ? `"${value}"`
            : String(value);
    const valColor =
      typeof value === 'string'
        ? 'text-[#2FA37C]'
        : typeof value === 'number'
          ? 'text-[#D99B26]'
          : typeof value === 'boolean'
            ? 'text-[#4C7EF3]'
            : 'text-[#646B7D]';

    if (
      searchTerm &&
      !`${label ?? ''} ${strVal}`.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return null;
    }

    return (
      <div
        className="flex items-start gap-1.5 py-0.5 leading-5 hover:bg-[#222630]/60 rounded px-1"
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
      >
        {label !== undefined && (
          <span className="text-[#9CA3AF] shrink-0">
            {label}
            <span className="text-[#646B7D]">:</span>
          </span>
        )}
        <span className={`${valColor} break-all`}>{strVal}</span>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  if (
    searchTerm &&
    !JSON.stringify(value).toLowerCase().includes(searchTerm.toLowerCase()) &&
    !(label && label.toLowerCase().includes(searchTerm.toLowerCase()))
  ) {
    return null;
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full text-left flex items-center gap-1 py-0.5 hover:bg-[#222630]/60 rounded px-1"
        style={{ paddingLeft: `${depth * 12 + 2}px` }}
      >
        {expanded ? (
          <ChevronDown size={12} strokeWidth={2} className="text-[#646B7D] shrink-0" />
        ) : (
          <ChevronRight size={12} strokeWidth={2} className="text-[#646B7D] shrink-0" />
        )}
        {label !== undefined && (
          <span className="text-[#9CA3AF]">
            {label}
            <span className="text-[#646B7D]">:</span>
          </span>
        )}
        <span className="text-[#646B7D]">
          {isArray ? `Array(${entries.length})` : `{${entries.length}}`}
        </span>
      </button>
      {expanded &&
        entries.map(([k, v]) => (
          <JsonNode key={k} label={k} value={v} depth={depth + 1} searchTerm={searchTerm} />
        ))}
    </div>
  );
}

export function JsonTreeViewer({ data, searchable = true }: JsonTreeViewerProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const formatted = useMemo(() => {
    try {
      return JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }, [data]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex items-center gap-1.5">
        {searchable && (
          <div className="relative flex-1 min-w-0">
            <Search
              size={13}
              strokeWidth={1.75}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#646B7D]"
            />
            <input
              type="text"
              dir="ltr"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.console.searchJson}
              className="w-full h-8 pl-8 pr-2.5 rounded-[8px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6] placeholder-[#646B7D]"
            />
          </div>
        )}
        <button
          type="button"
          onClick={handleCopy}
          className="h-8 px-2.5 rounded-[8px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] text-xs text-[#9CA3AF] hover:text-[#F3F4F6] inline-flex items-center gap-1 shrink-0"
          title={t.common.copy}
        >
          {copied ? (
            <Check size={13} strokeWidth={2} className="text-[#2FB380]" />
          ) : (
            <Copy size={13} strokeWidth={1.75} />
          )}
          <span className="hidden sm:inline">{copied ? t.common.copied : t.common.copy}</span>
        </button>
      </div>

      <div
        dir="ltr"
        className="rounded-[10px] bg-[#0C0D10] border border-[#262A35] p-2.5 font-mono-ltr text-[12px] overflow-auto max-h-[380px] tabular-nums"
      >
        <JsonNode value={data} searchTerm={search} />
      </div>
    </div>
  );
}

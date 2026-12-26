import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import type { NodeCategory, NodeCatalogEntry } from '@jaryan-madar/shared';
import clsx from 'clsx';
import { useCanvasStore } from '../../store/canvasStore.ts';
import { useUIStore } from '../../store/uiStore.ts';
import { useIsMobile } from '../../hooks/useIsMobile.ts';
import { useI18n } from '../../i18n/index.ts';
import { CATEGORY_META, resolveNodeIcon } from '../../utils/icons.ts';
import { BottomSheet } from '../layout/BottomSheet.tsx';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

export function NodePicker() {
  const open = useUIStore((s) => s.nodePickerOpen);
  const setOpen = useUIStore((s) => s.setNodePickerOpen);
  const setInspectorOpen = useUIStore((s) => s.setInspectorOpen);
  const catalog = useCanvasStore((s) => s.catalog);
  const addNodeFromCatalog = useCanvasStore((s) => s.addNodeFromCatalog);
  const isMobile = useIsMobile();
  const { t, lang, isRtl } = useI18n();

  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<NodeCategory | 'all'>('all');

  const categories: Array<{ id: NodeCategory | 'all'; label: string }> = [
    { id: 'all', label: t.categories.all },
    { id: 'triggers', label: t.categories.triggers },
    { id: 'logic', label: t.categories.logic },
    { id: 'data', label: t.categories.data },
    { id: 'network', label: t.categories.network },
    { id: 'ai', label: t.categories.ai },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (activeCategory !== 'all' && entry.category !== activeCategory) return false;
      if (!q) return true;
      return (
        entry.nameFa.toLowerCase().includes(q) ||
        entry.nameEn.toLowerCase().includes(q) ||
        entry.descriptionFa.toLowerCase().includes(q) ||
        entry.descriptionEn.toLowerCase().includes(q) ||
        entry.type.toLowerCase().includes(q)
      );
    });
  }, [catalog, query, activeCategory]);

  const handleSelect = (entry: NodeCatalogEntry) => {
    addNodeFromCatalog(entry);
    setOpen(false);
    setInspectorOpen(true);
  };

  const content = (
    <div className="flex flex-col h-full gap-3">
      {/* Search */}
      <div className="relative">
        <Search
          size={16}
          strokeWidth={1.75}
          className={`absolute top-1/2 -translate-y-1/2 text-[#646B7D] ${
            isRtl ? 'right-3' : 'left-3'
          }`}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.editor.searchNodes}
          className={`w-full h-10 rounded-[10px] bg-[#111318] border border-[#262A35] focus:border-[#3A4052] text-sm text-[#F3F4F6] placeholder-[#646B7D] ${
            isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'
          }`}
        />
      </div>

      {/* Category Filter Pills with layoutId */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={clsx(
                'relative shrink-0 h-8 px-3 rounded-full text-xs font-medium transition-colors',
                active ? 'text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              )}
            >
              {active && (
                <motion.span
                  layoutId="node-picker-cat-pill"
                  transition={SPRING_TACTILE}
                  className="absolute inset-0 rounded-full bg-[#222630] border border-[#3A4052]"
                />
              )}
              <span className="relative z-10">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Node List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
        {filtered.map((entry) => {
          const Icon = resolveNodeIcon(entry.icon);
          const color = CATEGORY_META[entry.category];
          return (
            <button
              key={entry.type}
              type="button"
              onClick={() => handleSelect(entry)}
              className="w-full text-start flex items-start gap-3 p-3 rounded-[12px] bg-[#1A1D24] hover:bg-[#222630] border border-[#262A35] hover:border-[#3A4052] transition-colors min-h-[58px]"
            >
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: color.tint, color: color.color }}
              >
                <Icon size={18} strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#F3F4F6] flex items-center gap-2">
                  <span className="truncate">{lang === 'fa' ? entry.nameFa : entry.nameEn}</span>
                </div>
                <p className="text-xs text-[#9CA3AF] mt-0.5 line-clamp-2 leading-relaxed">
                  {lang === 'fa' ? entry.descriptionFa : entry.descriptionEn}
                </p>
              </div>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="text-center py-10 text-sm text-[#646B7D]">{t.common.empty}</div>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <BottomSheet open={open} title={t.editor.addNode} onClose={() => setOpen(false)} initialSnap="full">
        {content}
      </BottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, x: isRtl ? 24 : -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: isRtl ? 24 : -24 }}
          transition={SPRING_TACTILE}
          className={`hidden lg:flex flex-col absolute top-3 bottom-3 w-[340px] rounded-[16px] bg-[#13151A] border border-[#262A35] z-30 p-4 shadow-xl ${
            isRtl ? 'right-3' : 'left-3'
          }`}
        >
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#262A35]">
            <h2 className="text-sm font-semibold text-[#F3F4F6]">{t.editor.addNode}</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630]"
              aria-label={t.common.close}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
          <div className="flex-1 min-h-0">{content}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

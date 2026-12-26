import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  GitFork,
  History,
  KeyRound,
  Languages,
  LayoutDashboard,
  Settings,
  Workflow,
} from 'lucide-react';
import clsx from 'clsx';
import { useUIStore, type AppPage } from '../../store/uiStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { BrandMark } from '../common/BrandMark.tsx';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';
import { playGlassTick } from '../../utils/sound.ts';

export function NavRail() {
  const page = useUIStore((s) => s.page);
  const setPage = useUIStore((s) => s.setPage);
  const expanded = useUIStore((s) => s.railExpanded);
  const toggleRail = useUIStore((s) => s.toggleRail);
  const { t, isRtl, toggleLanguage } = useI18n();

  const items: Array<{ id: AppPage; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'workflows', label: t.nav.workflows, icon: Workflow },
    { id: 'editor', label: t.nav.editor, icon: GitFork },
    { id: 'credentials', label: t.nav.credentials, icon: KeyRound },
    { id: 'history', label: t.nav.history, icon: History },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const CollapseIcon = isRtl
    ? expanded
      ? ChevronRight
      : ChevronLeft
    : expanded
      ? ChevronLeft
      : ChevronRight;

  return (
    <motion.aside
      animate={{ width: expanded ? 220 : 64 }}
      transition={SPRING_TACTILE}
      className={clsx(
        'hidden lg:flex flex-col shrink-0 h-full bg-[#13151A] z-30 select-none overflow-hidden',
        isRtl ? 'border-l border-[#262A35]' : 'border-r border-[#262A35]'
      )}
    >
      {/* Brand */}
      <div className={clsx('flex items-center h-[56px] shrink-0 px-4 border-b border-[#262A35]', expanded ? 'gap-3' : 'justify-center px-0')}>
        <BrandMark size={30} />
        {expanded && (
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#F3F4F6] truncate">{t.brand.name}</div>
            <div className="text-[11px] text-[#646B7D] truncate">{t.brand.tagline}</div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1.5 p-2.5 overflow-y-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (!active) {
                  playGlassTick();
                  setPage(item.id);
                }
              }}
              title={!expanded ? item.label : undefined}
              className={clsx(
                'relative flex items-center h-11 rounded-full transition-colors',
                expanded ? 'px-3.5 gap-3 justify-start' : 'justify-center w-full',
                active ? 'text-[#F3F4F6]' : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630]'
              )}
            >
              {active && (
                <motion.div
                  layoutId="desktop-rail-active-pill"
                  transition={SPRING_TACTILE}
                  className="liquid-glass-capsule absolute inset-0 rounded-full"
                />
              )}
              <Icon
                size={19}
                strokeWidth={1.75}
                className={clsx('relative z-10 shrink-0', active && 'text-[#E85D3F]')}
              />
              {expanded && (
                <span className="relative z-10 text-sm font-medium truncate">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom utilities */}
      <div className="flex flex-col gap-1.5 p-2.5 border-t border-[#262A35]">
        <button
          type="button"
          onClick={toggleLanguage}
          title={t.settings.languageSection}
          className={clsx(
            'flex items-center h-10 rounded-[10px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630] transition-colors',
            expanded ? 'px-3 gap-3 justify-start' : 'justify-center'
          )}
        >
          <Languages size={18} strokeWidth={1.75} className="shrink-0" />
          {expanded ? (
            <span className="text-xs font-semibold">{isRtl ? 'English (LTR)' : 'فارسی (RTL)'}</span>
          ) : (
            <span className="sr-only">{t.nav.language}</span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleRail}
          title={expanded ? t.nav.collapseRail : t.nav.expandRail}
          className={clsx(
            'flex items-center h-10 rounded-[10px] text-[#646B7D] hover:text-[#F3F4F6] hover:bg-[#222630] transition-colors',
            expanded ? 'px-3 gap-3 justify-start' : 'justify-center'
          )}
        >
          <CollapseIcon size={18} strokeWidth={1.75} className="shrink-0" />
          {expanded && <span className="text-xs font-medium">{t.nav.collapseRail}</span>}
        </button>
      </div>
    </motion.aside>
  );
}

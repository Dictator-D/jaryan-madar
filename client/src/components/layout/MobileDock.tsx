import { motion } from 'framer-motion';
import { GitFork, History, KeyRound, LayoutDashboard, Settings, Workflow } from 'lucide-react';
import clsx from 'clsx';
import { useUIStore, type AppPage } from '../../store/uiStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { playGlassTick } from '../../utils/sound.ts';

const CAPSULE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.72,
};

export function MobileDock() {
  const page = useUIStore((s) => s.page);
  const setPage = useUIStore((s) => s.setPage);
  const { t, lang } = useI18n();

  const items: Array<{ id: AppPage; label: string; shortFa: string; shortEn: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t.nav.dashboard, shortFa: 'خانه', shortEn: 'Home', icon: LayoutDashboard },
    { id: 'workflows', label: t.nav.workflows, shortFa: 'جریان', shortEn: 'Flows', icon: Workflow },
    { id: 'editor', label: t.nav.editor, shortFa: 'بوم', shortEn: 'Canvas', icon: GitFork },
    { id: 'credentials', label: t.nav.credentials, shortFa: 'کلید', shortEn: 'Vault', icon: KeyRound },
    { id: 'history', label: t.nav.history, shortFa: 'اجرا', shortEn: 'Logs', icon: History },
    { id: 'settings', label: t.nav.settings, shortFa: 'تنظیم', shortEn: 'Prefs', icon: Settings },
  ];

  return (
    <div className="lg:hidden fixed bottom-[14px] inset-x-0 z-40 flex justify-center pointer-events-none px-5">
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-auto liquid-glass-dock h-[58px] rounded-full px-1.5 flex items-center gap-0.5 max-w-[350px] w-full justify-between"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              layout
              transition={CAPSULE_SPRING}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                if (!active) {
                  playGlassTick();
                  setPage(item.id);
                }
              }}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'relative flex items-center justify-center h-[44px] rounded-full transition-colors select-none shrink-0',
                active
                  ? 'px-3 gap-1.5 text-[#F3F4F6]'
                  : 'w-[44px] min-w-[42px] text-[#7D8496] hover:text-[#CBD2DF]'
              )}
            >
              {active && (
                <motion.div
                  layoutId="mobile-dock-liquid-capsule"
                  transition={CAPSULE_SPRING}
                  className="liquid-glass-capsule absolute inset-0 rounded-full"
                />
              )}
              <Icon
                size={19}
                strokeWidth={active ? 2 : 1.75}
                className={clsx(
                  'relative z-10 shrink-0 transition-colors duration-200',
                  active && 'text-[#E85D3F]'
                )}
              />
              {active && (
                <motion.span
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 'auto' }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={CAPSULE_SPRING}
                  className="relative z-10 text-[11px] font-semibold whitespace-nowrap overflow-hidden"
                >
                  {lang === 'fa' ? item.shortFa : item.shortEn}
                </motion.span>
              )}
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}

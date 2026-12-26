import { motion } from 'framer-motion';
import { GitFork, History, KeyRound, LayoutDashboard, Settings, Workflow } from 'lucide-react';
import clsx from 'clsx';
import { useUIStore, type AppPage } from '../../store/uiStore.ts';
import { useI18n } from '../../i18n/index.ts';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

export function MobileDock() {
  const page = useUIStore((s) => s.page);
  const setPage = useUIStore((s) => s.setPage);
  const { t } = useI18n();

  const items: Array<{ id: AppPage; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'workflows', label: t.nav.workflows, icon: Workflow },
    { id: 'editor', label: t.nav.editor, icon: GitFork },
    { id: 'credentials', label: t.nav.credentials, icon: KeyRound },
    { id: 'history', label: t.nav.history, icon: History },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-[12px] left-[12px] right-[12px] h-[64px] rounded-[20px] border border-[#262A35] z-40 flex items-center justify-around px-1.5"
      style={{
        backgroundColor: '#13151AE6',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = page === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setPage(item.id)}
            aria-label={item.label}
            className={clsx(
              'relative flex items-center justify-center min-w-[46px] min-h-[46px] rounded-[14px] transition-colors',
              active ? 'text-[#F3F4F6]' : 'text-[#646B7D]'
            )}
          >
            {active && (
              <motion.div
                layoutId="mobile-dock-active-pill"
                transition={SPRING_TACTILE}
                className="absolute inset-0 rounded-[14px] bg-[#222630] border border-[#3A4052]"
              />
            )}
            <Icon
              size={21}
              strokeWidth={1.75}
              className={clsx('relative z-10', active && 'text-[#E85D3F]')}
            />
          </button>
        );
      })}
    </nav>
  );
}

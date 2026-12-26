import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUIStore } from '../../store/uiStore.ts';
import { SPRING_TACTILE } from './TactileButton.tsx';

export function ToastHost() {
  const toasts = useUIStore((s) => s.toasts);
  const dismiss = useUIStore((s) => s.dismissToast);

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={SPRING_TACTILE}
            className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-[12px] bg-[#1A1D24] border border-[#262A35] text-[#F3F4F6] text-sm shadow-lg"
          >
            {toast.kind === 'success' && <CheckCircle2 size={18} strokeWidth={1.75} className="text-[#2FB380] shrink-0" />}
            {toast.kind === 'error' && <AlertCircle size={18} strokeWidth={1.75} className="text-[#E05252] shrink-0" />}
            {toast.kind === 'info' && <Info size={18} strokeWidth={1.75} className="text-[#4C7EF3] shrink-0" />}
            <span className="flex-1 leading-relaxed">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="p-1 text-[#646B7D] hover:text-[#F3F4F6] rounded-md"
              aria-label="Dismiss"
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

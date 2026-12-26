import { AnimatePresence, motion } from 'framer-motion';
import { SPRING_TACTILE, TactileButton } from './TactileButton.tsx';
import { useI18n } from '../../i18n/index.ts';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/65"
            onClick={onCancel}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={SPRING_TACTILE}
            className="relative w-full max-w-md rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-6"
          >
            <h3 className="text-base font-semibold text-[#F3F4F6] mb-2">{title}</h3>
            <p className="text-sm text-[#9CA3AF] leading-relaxed mb-6">{description}</p>
            <div className="flex items-center justify-end gap-2.5">
              <TactileButton variant="secondary" onClick={onCancel}>
                {t.common.cancel}
              </TactileButton>
              <TactileButton variant="danger" onClick={onConfirm}>
                {confirmLabel || t.common.delete}
              </TactileButton>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

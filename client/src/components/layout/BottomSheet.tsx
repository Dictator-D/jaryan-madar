import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_TACTILE } from '../common/TactileButton.tsx';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  initialSnap?: 'half' | 'full';
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
  initialSnap = 'half',
}: BottomSheetProps) {
  const [snap, setSnap] = useState<'half' | 'full'>(initialSnap);

  useEffect(() => {
    if (open) setSnap(initialSnap);
  }, [open, initialSnap]);

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 500) {
      if (snap === 'full') {
        setSnap('half');
      } else {
        onClose();
      }
    } else if (info.offset.y < -80 || info.velocity.y < -400) {
      setSnap('full');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0, height: snap === 'full' ? '92dvh' : '56dvh' }}
            exit={{ y: '100%' }}
            transition={SPRING_TACTILE}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            className="relative w-full rounded-t-[20px] bg-[#13151A] border-t border-x border-[#262A35] flex flex-col overflow-hidden"
          >
            {/* Drag handle bar */}
            <div
              className="flex flex-col items-center pt-2.5 pb-2 px-4 border-b border-[#262A35] shrink-0 touch-none cursor-grab active:cursor-grabbing"
              onClick={() => setSnap((s) => (s === 'half' ? 'full' : 'half'))}
            >
              <div className="w-10 h-1 rounded-full bg-[#3A4052] mb-2.5" />
              <div className="flex items-center justify-between w-full">
                <h2 className="text-sm font-semibold text-[#F3F4F6] truncate">{title}</h2>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  aria-label="Close"
                  className="min-w-[44px] min-h-[44px] -my-2 -mx-2 flex items-center justify-center rounded-[10px] text-[#9CA3AF] hover:text-[#F3F4F6]"
                >
                  <X size={18} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 pb-8" onPointerDown={(e) => e.stopPropagation()}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

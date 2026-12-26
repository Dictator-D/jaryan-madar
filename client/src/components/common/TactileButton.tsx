import { motion, type HTMLMotionProps } from 'framer-motion';
import clsx from 'clsx';

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 0.8,
};

interface TactileButtonProps extends HTMLMotionProps<'button'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'icon';
}

export function TactileButton({
  variant = 'secondary',
  size = 'md',
  className,
  disabled,
  children,
  ...rest
}: TactileButtonProps) {
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={SPRING_TACTILE}
      disabled={disabled}
      className={clsx(
        !className?.includes('hidden') && 'inline-flex',
        'items-center justify-center gap-2 font-medium whitespace-nowrap transition-colors select-none disabled:opacity-45 disabled:cursor-not-allowed',
        variant === 'primary' &&
          'bg-[#E85D3F] hover:bg-[#F06E52] active:bg-[#CC4B2F] text-[#F3F4F6] border border-transparent',
        variant === 'secondary' &&
          'bg-[#1A1D24] hover:bg-[#222630] text-[#F3F4F6] border border-[#262A35] hover:border-[#3A4052]',
        variant === 'ghost' &&
          'bg-transparent hover:bg-[#222630] text-[#9CA3AF] hover:text-[#F3F4F6] border border-transparent',
        variant === 'danger' &&
          'bg-[#E05252]/14 hover:bg-[#E05252]/24 text-[#E05252] border border-[#E05252]/30',
        size === 'sm' && 'h-9 min-h-[36px] px-3 text-xs rounded-[10px]',
        size === 'md' && 'h-10 min-h-[40px] px-4 text-sm rounded-[12px]',
        size === 'icon' && 'h-11 w-11 min-h-[44px] min-w-[44px] lg:h-9 lg:w-9 lg:min-h-[36px] lg:min-w-[36px] rounded-[10px]',
        className
      )}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

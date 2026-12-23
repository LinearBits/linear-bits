import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';

export type VimBadgeTone = 'default' | 'accent' | 'good' | 'muted' | 'bad';

const BADGE_TONE: Record<VimBadgeTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  accent: 'border-accent/30 bg-accentbg text-[color:var(--dojo-accent-ink,var(--accent-contrast))]',
  good: 'border-good/30 bg-[color-mix(in_srgb,var(--good)_12%,transparent)] text-good',
  muted: 'border-edge/60 bg-panel2/80 text-ink3',
  bad: 'border-bad/30 bg-badbg text-bad',
};

export function VimKbd({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <Tooltip label={title}>
      <kbd className={cn('vim-kbd', className)}>{children}</kbd>
    </Tooltip>
  );
}

export function VimBadge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: VimBadgeTone;
  className?: string;
}) {
  return <span className={cn('vim-badge', BADGE_TONE[tone], className)}>{children}</span>;
}

export function VimBtn({
  children,
  className,
  variant = 'default',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'accent' | 'ghost' }) {
  return (
    <button
      type="button"
      className={cn(
        'vim-btn',
        variant === 'accent' && 'vim-btn--accent',
        variant === 'ghost' && 'vim-btn--ghost',
        className,
      )}
      tabIndex={0}
      {...props}
    >
      {children}
    </button>
  );
}

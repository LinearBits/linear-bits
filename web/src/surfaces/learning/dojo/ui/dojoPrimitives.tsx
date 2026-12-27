import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { StarIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';

export type DojoBadgeTone = 'default' | 'accent' | 'good' | 'muted' | 'bad';

const BADGE_TONE: Record<DojoBadgeTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  accent: 'border-accent/30 bg-accentbg text-[color:var(--dojo-accent-ink,var(--accent-contrast))]',
  good: 'border-good/30 bg-[color-mix(in_srgb,var(--good)_12%,transparent)] text-good',
  muted: 'border-edge/60 bg-panel2/80 text-ink3',
  bad: 'border-bad/30 bg-badbg text-bad',
};

export function DojoKbd({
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

export function DojoBadge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: DojoBadgeTone;
  className?: string;
}) {
  return <span className={cn('vim-badge', BADGE_TONE[tone], className)}>{children}</span>;
}

export function DojoCallout({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('vim-callout', className)}>{children}</div>;
}

export function DojoProgressBar({
  value,
  max,
  className,
  label = 'Progress',
}: {
  value: number;
  max: number;
  className?: string;
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={cn('vim-progress-bar', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.min(value, max)}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <div className="vim-progress-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function DojoBtn({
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

export function StarRating({
  stars,
  size = 'sm',
  animate = false,
  className,
}: {
  stars: 0 | 1 | 2 | 3;
  size?: 'sm' | 'lg';
  animate?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn('vim-stars', size === 'lg' && 'vim-stars--lg', className)}
      role="img"
      aria-label={`${stars} of 3 stars`}
    >
      {[0, 1, 2].map((index) => (
        <StarIcon
          key={index}
          className={cn(
            'vim-star',
            index < stars && 'vim-star--filled',
            animate && index < stars && 'vim-star--pop',
          )}
          style={
            animate && index < stars ? { animationDelay: `${0.15 + index * 0.14}s` } : undefined
          }
          aria-hidden
        />
      ))}
    </span>
  );
}

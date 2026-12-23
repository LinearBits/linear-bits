import type { ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { cn } from './cn';

export interface PageHeaderProps {
  onBack?: () => void;
  backLabel?: string;
  icon: ReactNode;
  iconGradient?: { c1: string; c2: string } | undefined;
  eyebrow: string;
  title: ReactNode;
  /** Optional compact status chip or micro-viz filling empty header space. */
  status?: ReactNode;
  center?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** When true, eyebrow renders above title (dojo layout). */
  eyebrowFirst?: boolean;
  /** Slot before trailing actions (e.g. global search). */
  leadingActions?: ReactNode;
  centerClassName?: string;
  headerClassName?: string;
  iconTileClassName?: string;
  /** Render the icon without the accent/gradient tile (e.g. brand mark). */
  iconBare?: boolean;
}

/** Canonical ultra-compact top bar for full-page product surfaces across satellite apps. */
export function PageHeader({
  onBack,
  backLabel = 'Back',
  icon,
  iconGradient,
  eyebrow,
  title,
  status,
  center,
  actions,
  className,
  eyebrowFirst = false,
  leadingActions,
  centerClassName,
  headerClassName,
  iconTileClassName,
  iconBare = false,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'relative z-40 flex min-h-12 min-w-0 shrink-0 items-center gap-2 border-b border-edge bg-panel px-3 py-1',
        headerClassName,
        className,
      )}
    >
      {onBack ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="grid size-8 shrink-0 place-items-center rounded-lg border border-edge text-ink3 transition-colors hover:border-accent/40 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
        </button>
      ) : null}

      <div className={cn('flex min-w-0 items-center gap-2', eyebrowFirst && 'flex-1')}>
        <span
          aria-hidden
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-md text-ink2 [&>svg]:size-4',
            iconGradient && !iconBare && 'text-white',
            iconBare && 'bg-transparent p-0 shadow-none',
            iconTileClassName,
          )}
          style={
            iconBare
              ? undefined
              : iconGradient
                ? { background: `linear-gradient(135deg, ${iconGradient.c1}, ${iconGradient.c2})` }
                : { background: 'var(--studio-selected, var(--surface-2))' }
          }
        >
          {icon}
        </span>
        <span className="min-w-0">
          {eyebrowFirst ? (
            <>
              <p className="truncate text-[length:var(--fs-2xs)] font-medium leading-tight text-ink3">
                {eyebrow}
              </p>
              <h1 className="mt-0.5 truncate text-base font-semibold leading-tight tracking-tight text-ink">
                {title}
              </h1>
            </>
          ) : (
            <>
              <span className="block truncate text-sm font-semibold leading-tight text-ink">
                {title}
              </span>
              <span className="block truncate text-[length:var(--fs-2xs)] font-medium uppercase leading-none tracking-[0.14em] text-ink3">
                {eyebrow}
              </span>
            </>
          )}
        </span>
        {status ? (
          <div className="hidden shrink-0 items-center gap-1.5 border-s border-edge/70 ps-2 sm:inline-flex">
            {status}
          </div>
        ) : null}
      </div>

      {center ? (
        <div className={cn('flex min-w-0 flex-1 justify-center', centerClassName)}>{center}</div>
      ) : null}

      {leadingActions != null || actions != null ? (
        <div
          className={cn(
            'flex shrink-0 items-center gap-1 rounded-lg border border-edge/60 bg-panel2/50 p-0.5',
            !eyebrowFirst && 'ms-auto',
          )}
        >
          {leadingActions}
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/**
 * Header, section, separator, and footer chrome shared by SectionedDialog and SidePanel.
 */
import { XIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { focusRing, RADIUS_CTRL } from './typography';

export interface DialogHeaderProps {
  readonly id?: string | undefined;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly descriptionId?: string | undefined;
  readonly leading?: ReactNode;
  readonly actions?: ReactNode;
  readonly onClose?: (() => void) | undefined;
  readonly closeLabel?: string | undefined;
  readonly className?: string | undefined;
}

export function DialogHeader({
  id,
  title,
  description,
  descriptionId,
  leading,
  actions,
  onClose,
  closeLabel = 'Close dialog',
  className,
}: DialogHeaderProps) {
  return (
    <header
      data-slot="dialog-header"
      className={cn(
        'flex shrink-0 items-start justify-between gap-3 border-b border-edge px-4 py-3',
        className,
      )}
    >
      {leading ? <div className="shrink-0 self-center">{leading}</div> : null}
      <div className="min-w-0 flex-1 space-y-0.5">
        <h2 id={id} className="m-0 text-sm font-semibold leading-snug text-ink">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="m-0 text-xs leading-snug text-ink3">
            {description}
          </p>
        ) : null}
      </div>
      {actions || onClose ? (
        <div className="flex shrink-0 items-center gap-1 self-start">
          {actions}
          {onClose ? (
            <button
              tabIndex={0}
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className={cn(
                focusRing,
                RADIUS_CTRL,
                '-me-1 -mt-0.5 grid size-11 shrink-0 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-[0.95] sm:size-7 pointer-coarse:size-11',
              )}
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

export function DialogSection({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="dialog-section" className={cn('min-w-0 px-4 py-3.5', className)} {...props} />
  );
}

export function DialogSectionSeparator({ className }: { readonly className?: string | undefined }) {
  return <div role="separator" className={cn('h-px w-full shrink-0 bg-edge', className)} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <footer
      data-slot="dialog-footer"
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge bg-surface-75 px-4 py-2.5',
        className,
      )}
      {...props}
    />
  );
}

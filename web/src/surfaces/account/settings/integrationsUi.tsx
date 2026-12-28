import type { ReactNode } from 'react';
import { CheckIcon, type LucideIcon } from 'lucide-react';
import { Button, type ButtonProps } from '@linearbits/shared/ui/formControls';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { CardHeader } from '@/components/shared/profileUi';

/** Inputs share the profile field style; `.profile-app` on the section root scopes it. */
export const integrationInputClass = 'pf-input min-w-0 max-w-full border-border-control bg-field';

/** A write the API reserves for Pro: corner lock while locked, and a click asks to upgrade. */
export function ProActionButton({
  locked,
  requirePro,
  onClick,
  className,
  children,
  ...rest
}: ButtonProps & { locked: boolean; requirePro: () => boolean }) {
  return (
    <Button
      {...rest}
      className={cn(locked && PRO_LOCK_HOST, className)}
      onClick={(event) => {
        if (locked) {
          event.preventDefault();
          requirePro();
          return;
        }
        onClick?.(event);
      }}
    >
      {children}
      {locked ? <ProLockBadge /> : null}
    </Button>
  );
}

export function IntegrationPanel({
  titleId,
  icon,
  title,
  description,
  children,
}: {
  titleId: string;
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={titleId} className="pf-card min-w-0 [overflow-wrap:anywhere]">
      <CardHeader icon={icon} title={title} titleId={titleId} description={description} />
      <div className="pf-card__body space-y-4">{children}</div>
    </section>
  );
}

/** One provider in the picker: name, one line of detail, and its saved/active state. */
export function ProviderTile({
  controls,
  notice,
  label,
  description,
  selected,
  configured,
  active,
  disabled = false,
  onSelect,
}: {
  controls: string;
  notice?: string | undefined;
  label: string;
  description: string;
  selected: boolean;
  configured: boolean;
  active: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      aria-pressed={selected}
      aria-controls={controls}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex min-w-0 flex-col items-stretch gap-1 rounded-md border p-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40',
        selected
          ? 'border-border-brand bg-brand-200/35'
          : 'border-border-default bg-surface-100 hover:border-border-strong hover:bg-surface-200/50',
      )}
    >
      <span className="flex flex-wrap items-center justify-between gap-1">
        <span
          className={cn('min-w-0 font-semibold text-ink [overflow-wrap:anywhere]', chromeText.sm)}
        >
          {label}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-1">
          {active ? <span className="pf-pill">Active</span> : null}
          {configured ? (
            <span className="pf-pill" data-tone="good">
              <CheckIcon className="size-2.5" aria-hidden />
              Connected
            </span>
          ) : null}
        </span>
      </span>
      <span className={cn('block text-ink3 [overflow-wrap:anywhere]', chromeText.xs)}>
        {description}
      </span>
      {notice ? (
        <span className={cn('mt-auto pt-1 font-medium text-ink2', chromeText.xs)}>{notice}</span>
      ) : null}
    </button>
  );
}

/** The panel's one live line: what just happened, or why it did not. */
export function IntegrationMessage({ error, success }: { error: string; success: string }) {
  if (error) {
    return (
      <p role="alert" className={cn('text-bad', chromeText.sm)}>
        {error}
      </p>
    );
  }
  if (!success) return null;
  return (
    <p role="status" className={cn('flex items-center gap-1 text-good', chromeText.sm)}>
      <CheckIcon className="size-3.5 shrink-0" aria-hidden />
      {success}
    </p>
  );
}

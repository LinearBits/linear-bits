import { useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Btn, firstControl, rescueFocus } from '@linearbits/sdk/ui';
import { cn } from '@/lib/utils/cn';
import './profile-hues.css';

/** The light hue each profile section wears; see `profile-hues.css`. */
export type ProfileHue =
  | 'teal'
  | 'violet'
  | 'sky'
  | 'amber'
  | 'cyan'
  | 'fuchsia'
  | 'indigo'
  | 'emerald'
  | 'orange'
  | 'rose';

/** A hued square holding one icon. Decorative: the text beside it names the thing. */
export function IconChip({
  icon: Icon,
  size,
  solid = false,
  className,
}: {
  readonly icon: LucideIcon;
  readonly size?: 'xs' | 'sm' | 'md' | 'lg';
  readonly solid?: boolean;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('pf-chip', className)}
      data-size={size}
      data-solid={solid ? '' : undefined}
    >
      <Icon aria-hidden />
    </span>
  );
}

/** A card's title row: hued icon chip, title, one line of description, and actions. */
export function CardHeader({
  icon,
  title,
  titleId,
  as: Heading = 'h3',
  description,
  actions,
  solid = false,
}: {
  readonly icon: LucideIcon;
  readonly title: ReactNode;
  readonly titleId?: string;
  readonly as?: 'h2' | 'h3' | 'h4' | 'p';
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly solid?: boolean;
}) {
  return (
    <div className="pf-card__head">
      <IconChip icon={icon} solid={solid} />
      <div className="min-w-0 flex-1">
        <Heading id={titleId} className="pf-card__title">
          {title}
        </Heading>
        {description ? <p className="pf-card__desc">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * A boolean preference: title and a one-line hint, with the native checkbox
 * drawn as a switch so its role, label, and form behaviour are unchanged.
 */
export function ToggleRow({
  title,
  hint,
  icon,
  className,
  htmlFor,
  input,
}: {
  readonly title: ReactNode;
  readonly hint?: ReactNode;
  readonly icon?: LucideIcon;
  readonly className?: string;
  readonly htmlFor?: string;
  readonly input: InputHTMLAttributes<HTMLInputElement>;
}) {
  return (
    <label htmlFor={htmlFor} className={cn('pf-toggle', className)}>
      <span className="flex min-w-0 items-start gap-3">
        {icon ? <IconChip icon={icon} size="sm" /> : null}
        <span className="min-w-0">
          <span className="pf-toggle__title">{title}</span>
          {hint ? <span className="pf-toggle__hint">{hint}</span> : null}
        </span>
      </span>
      <input {...input} type="checkbox" className={cn('pf-switch', input.className)} />
    </label>
  );
}

/**
 * "Unsaved changes" beside a save button, with Cancel to put the saved values back.
 * Not a live region, so it never competes with the result.
 */
export function DirtyMark({
  show,
  onCancel,
  disabled,
}: {
  readonly show: boolean;
  readonly onCancel?: (() => void) | undefined;
  readonly disabled?: boolean | undefined;
}) {
  const cancelledForm = useRef<Element | null>(null);

  // Cancel goes away with the edits it undid, so the keyboard goes back to the form.
  useLayoutEffect(() => {
    if (show) return;
    const form = cancelledForm.current;
    cancelledForm.current = null;
    if (form) rescueFocus(() => firstControl(form), { preventScroll: true });
  }, [show]);

  if (!show) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="pf-dirty">Unsaved changes</span>
      {onCancel ? (
        <Btn
          size="sm"
          variant="quiet"
          disabled={disabled}
          onClick={(event) => {
            cancelledForm.current = event.currentTarget.closest('form, section');
            onCancel();
          }}
        >
          Cancel
        </Btn>
      ) : null}
    </span>
  );
}

import { type ReactNode } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '../../../../shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';

/**
 * Dense inspector primitives — a compact, Figma-style property vocabulary used by
 * the right sidebar's Selection panel and the canvas property docks. Small labels,
 * tight two-column rows, icon-prefixed inputs with unit suffixes.
 */

/** A labelled group: small bold heading + tight body. */
export function InsSection({
  title,
  right,
  children,
  className,
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn('ins-section flex min-w-0 flex-col gap-1.5', className)}
    >
      {title && (
        <div className="ins-section__head flex min-h-5 flex-wrap items-center justify-between gap-1">
          <span className={cn('ins-section__title font-semibold text-ink2', chromeText.xs)}>
            {title}
          </span>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/** Equal-width column grid for paired fields (W/H, opacity/radius…). */
export function InsGrid({ children, cols = 2 }: { children: ReactNode; cols?: number }) {
  return (
    <div
      className="ins-grid grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {children}
    </div>
  );
}

/** Compact icon-prefixed input with a trailing unit (the core Figma-style field). */
export function InsField({
  icon,
  value,
  onChange,
  onCommit,
  unit,
  readOnly,
  title,
  type = 'text',
  min,
  max,
  step,
}: {
  icon?: ReactNode;
  value: string | number;
  onChange?: (v: string) => void;
  onCommit?: () => void;
  unit?: ReactNode;
  readOnly?: boolean;
  title?: string;
  type?: 'text' | 'number';
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <Tooltip label={title} className="w-full">
      <label
        className={cn(
          'ins-field flex min-h-8 w-full min-w-0 items-center gap-1 border px-1.5 transition-colors pointer-coarse:min-h-11',
          RADIUS_CTRL,
          readOnly
            ? 'ins-field--readonly border-border-muted bg-surface-75'
            : 'border-border-control bg-field hover:border-border-control-hover focus-within:border-border-brand focus-within:ring-2 focus-within:ring-brand-500/20',
        )}
      >
        {icon != null && (
          <span
            className={cn(
              'ins-field__icon grid h-3.5 w-3.5 shrink-0 place-items-center text-ink3 [&>svg]:h-3 [&>svg]:w-3',
              chromeText.xs,
            )}
          >
            {icon}
          </span>
        )}
        <input
          type={type}
          value={value}
          readOnly={readOnly}
          min={min}
          max={max}
          step={step}
          aria-label={title}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          onBlur={onCommit}
          onKeyDown={
            onCommit
              ? (event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.nativeEvent.isComposing &&
                    event.keyCode !== 229
                  ) {
                    event.currentTarget.blur();
                  }
                }
              : undefined
          }
          className={cn(
            'ins-field__input nodrag w-full min-w-0 bg-transparent text-ink outline-none tabular-nums pointer-coarse:text-base',
            chromeText.sm,
            readOnly && 'cursor-default',
          )}
        />
        {unit != null && (
          <span className={cn('ins-field__unit shrink-0 select-none text-ink3', chromeText.xs)}>
            {unit}
          </span>
        )}
      </label>
    </Tooltip>
  );
}

/** Compact native select styled to match InsField. */
export function InsSelect<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div
      className={cn(
        'ins-select flex min-h-8 min-w-0 items-center border border-border-control bg-field transition-colors pointer-coarse:min-h-11',
        RADIUS_CTRL,
        !disabled && 'hover:border-border-control-hover focus-within:border-border-brand',
        disabled && 'opacity-70',
      )}
    >
      <select
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn(
          'ins-select__input nodrag min-h-8 w-full min-w-0 cursor-pointer bg-transparent px-1.5 text-ink outline-none pointer-coarse:min-h-11 pointer-coarse:text-base',
          chromeText.sm,
        )}
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

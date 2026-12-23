import { chromeText, cn, focusRing } from './base';
import type { ModuleTone } from '../../module';
import { formatCount } from './format';

export interface SegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** A live count shown as a badge (records in that status). */
  readonly count?: number | undefined;
  /** A status dot in the option's tone. */
  readonly tone?: ModuleTone | undefined;
  readonly disabled?: boolean | undefined;
}

/** A row of mutually exclusive choices: status tabs, a period, a range preset. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  readonly label: string;
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** Read-only viewers see the choice but cannot change it. */
  readonly disabled?: boolean | undefined;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="erp-segments inline-flex max-w-full flex-wrap gap-0.5 border-b border-edge"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            tabIndex={disabled || option.disabled ? -1 : 0}
            key={option.value || 'all'}
            type="button"
            aria-pressed={active}
            disabled={disabled || option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              chromeText.xs,
              focusRing,
              'inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1 font-medium whitespace-nowrap transition-colors motion-reduce:transition-none pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-60',
              active
                ? 'text-ink shadow-[inset_0_-2px_var(--accent)]'
                : 'text-ink3 enabled:hover:bg-panel enabled:hover:text-ink',
            )}
          >
            {option.tone && (
              <span
                aria-hidden="true"
                data-tone={option.tone}
                className="erp-dot size-1.5 shrink-0 rounded-full"
              />
            )}
            {option.label}
            {option.count !== undefined && (
              <span className="erp-segments__count rounded-full px-1.5 text-[0.68rem] leading-4 tabular-nums">
                <span className="sr-only">(</span>
                {formatCount(option.count)}
                <span className="sr-only">)</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

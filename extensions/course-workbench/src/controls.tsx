import {
  useLayoutEffect,
  useId,
  useRef,
  type RefObject,
  type SelectHTMLAttributes,
} from 'react';
import { ChevronDownIcon, SearchIcon, XIcon, type LucideIcon } from 'lucide-react';
import { cn, focusRing, INPUT_CLS, RADIUS_CTRL } from '@linearbits/sdk/ui';
import { formatNumber } from './format';

export interface FieldSelectOption {
  readonly value: string;
  readonly label: string;
}

export interface FieldSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  readonly label?: string | undefined;
  readonly hideLabel?: boolean | undefined;
  readonly options: readonly FieldSelectOption[];
  readonly wrapperClassName?: string | undefined;
}

/**
 * Custom-styled accessible native `<select>` with automatic `id` and `name`
 * (preventing browser form-field warnings) and a crisp theme-aware chevron.
 */
export function FieldSelect({
  label,
  hideLabel = false,
  options,
  id,
  name,
  className,
  wrapperClassName,
  ...rest
}: FieldSelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const fieldName = name ?? fieldId;
  const control = (
    <div className="relative min-w-0">
      <select
        id={fieldId}
        name={fieldName}
        aria-label={hideLabel ? label : undefined}
        className={cn(
          focusRing,
          RADIUS_CTRL,
          'h-9 w-full min-w-0 cursor-pointer appearance-none border border-edge bg-panel px-2.5 pe-8 text-[13px] font-medium text-ink transition-[border-color,background-color] duration-150 hover:border-border-control-hover hover:bg-panel2/40 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:min-h-11',
          className,
        )}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-panel text-ink">
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-ink3"
      />
    </div>
  );

  if (!label || hideLabel) {
    return wrapperClassName ? <div className={cn('min-w-0', wrapperClassName)}>{control}</div> : control;
  }

  return (
    <label
      htmlFor={fieldId}
      className={cn(
        'flex min-w-0 flex-col gap-1 text-[11px] font-medium text-ink3',
        wrapperClassName,
      )}
    >
      <span className="truncate">{label}</span>
      {control}
    </label>
  );
}

/** Compact labelled on/off switch for a toolbar. */
export function PrefSwitch({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <button tabIndex={0}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        focusRing,
        'inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-1.5 text-xs font-medium text-ink2 transition-colors duration-150 hover:text-ink active:scale-[0.97] motion-reduce:transition-none pointer-coarse:h-11',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
          checked ? 'border-transparent bg-[var(--accent)]' : 'border-edge bg-panel2',
        )}
      >
        <span
          className={cn(
            'inline-block size-3 rounded-full shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
            checked
              ? 'translate-x-[0.95rem] bg-[var(--accent-contrast)] rtl:-translate-x-[0.95rem]'
              : 'translate-x-0.5 bg-ink3 rtl:-translate-x-0.5',
          )}
        />
      </span>
      {label}
    </button>
  );
}

export interface ViewOption<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly icon: LucideIcon;
}

/** Icon segments that switch between presentations of the same data. */
export function ViewToggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly ViewOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-edge/80 bg-panel2/80 p-0.5"
    >
      {options.map(({ id, label: optionLabel, icon: Icon }) => {
        const active = id === value;
        return (
          <button tabIndex={0}
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={optionLabel}
            title={optionLabel}
            onClick={() => onChange(id)}
            className={cn(
              focusRing,
              'inline-flex size-7 items-center justify-center rounded-md transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.95] motion-reduce:transition-none pointer-coarse:size-10',
              active ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export interface FilterChipOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number | undefined;
}

/** Horizontally scrollable filter pills with tabular counts. */
export function FilterChips({
  label,
  options,
  value,
  onChange,
  className,
}: {
  readonly label: string;
  readonly options: readonly FilterChipOption[];
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly className?: string | undefined;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex min-w-0 flex-wrap items-center gap-1.5', className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button tabIndex={0}
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              focusRing,
              'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none pointer-coarse:h-9',
              active
                ? 'border-[var(--accent)]/45 bg-[var(--accent)]/12 text-ink'
                : 'border-edge/70 bg-panel2/35 text-ink2 hover:border-border-control hover:bg-panel2/80 hover:text-ink',
            )}
          >
            <span>{option.label}</span>
            {option.count !== undefined ? (
              <span
                className={cn(
                  'tabular-nums text-[10px]',
                  active ? 'text-[var(--accent)]' : 'text-ink3',
                )}
              >
                {formatNumber(option.count)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Keys typed into a field or a dialog belong to it, not to the page. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"],[role="alertdialog"]') !== null
  );
}

const CONTROL =
  'button,a[href],summary,[role="button"],[role="link"],[role="tab"],[role="switch"],[role="checkbox"],[role="radio"],[role="option"],[role="menuitem"]';

/**
 * A modal holds the keys: an `aria-modal` dialog, a native `<dialog>` opened with
 * `showModal()`, or an open ERP toolbar popup.
 */
function isBehindModal(): boolean {
  if (document.querySelector('[aria-modal="true"],[data-erp-popup]')) return true;
  return Array.from(document.querySelectorAll('dialog[open]')).some((dialog) => {
    try {
      return dialog.matches(':modal');
    } catch {
      return true;
    }
  });
}

/** Enter and Space on a focused control activate that control. */
function isControlActivation(event: KeyboardEvent): boolean {
  return (
    (event.key === 'Enter' || event.key === ' ') &&
    event.target instanceof HTMLElement &&
    event.target.closest(CONTROL) !== null
  );
}

/**
 * Single-key page shortcuts, matched by `event.key`. They never fire while typing,
 * inside or behind a dialog or popup, with a modifier held, or when Enter or Space
 * would activate a focused control; a handler that returns `false` leaves the key alone.
 */
export function usePageKeys(
  handlers: Readonly<Record<string, () => void | false>>,
  enabled: boolean,
): void {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target) || isControlActivation(event)) return;
      if (isBehindModal()) return;
      const run = latest.current[event.key];
      if (run && run() !== false) event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** A search box; with `slashFocus`, "/" anywhere outside a field jumps to it. */
export function SearchField({
  inputRef,
  value,
  onChange,
  label,
  placeholder,
  slashFocus = false,
  className,
}: {
  /** Lets the view return focus here, e.g. after clearing a search that matched nothing. */
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly placeholder?: string;
  readonly slashFocus?: boolean;
  readonly className?: string;
}) {
  const autoId = useId();
  const ownRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? ownRef;
  usePageKeys({ '/': () => ref.current?.focus() }, slashFocus);

  return (
    <div className={cn('relative min-w-0', className)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink3"
      />
      <input
        ref={ref}
        id={autoId}
        name={autoId}
        type="search"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-keyshortcuts={slashFocus ? '/' : undefined}
        placeholder={placeholder ?? `${label}…`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          INPUT_CLS,
          'shared-text-input h-9 bg-panel ps-8 pe-9 text-[13px] [&::-webkit-search-cancel-button]:hidden',
        )}
      />
      {value ? (
        <button tabIndex={0}
          type="button"
          aria-label="Clear search query"
          onClick={() => {
            onChange('');
            ref.current?.focus();
          }}
          className={cn(
            focusRing,
            'absolute end-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
          )}
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </button>
      ) : slashFocus ? (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 rounded border border-b-2 border-edge bg-panel2 px-1.5 py-px font-mono text-[10px] font-medium text-ink3"
        >
          /
        </kbd>
      ) : null}
    </div>
  );
}

/**
 * Pill & quick-fill selection primitives for DialogStudio:
 * - `PillChoiceGroup` (single-select radio pills with roving arrow keys)
 * - `MultiPillChoiceGroup` (multi-select toggle pills)
 * - `QuickFillChips` (one-click suggestion chips beneath inputs)
 */
import { CheckIcon } from 'lucide-react';
import {
  useId,
  useMemo,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { type UiTone } from './tone';
import { focusRing, RADIUS_CTRL } from './typography';

/* ── PillChoiceGroup (single-select radio pills with arrow-key roving) ── */

export interface PillChoiceOption<V extends string = string> {
  readonly value: V;
  readonly label: ReactNode;
  readonly description?: string | undefined;
  readonly icon?: ReactNode;
  readonly badge?: string | undefined;
  readonly tone?: UiTone | undefined;
  readonly disabled?: boolean | undefined;
}

export interface PillChoiceGroupProps<V extends string = string> {
  readonly name?: string | undefined;
  readonly value: V;
  readonly options: readonly PillChoiceOption<V>[];
  readonly onChange: (value: V) => void;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-labelledby'?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly 'aria-invalid'?: boolean | 'true' | 'false' | undefined;
  readonly 'aria-required'?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly showIndicator?: boolean | undefined;
  readonly allowEmpty?: boolean | undefined;
  readonly size?: 'sm' | 'md' | undefined;
  readonly className?: string | undefined;
}

/**
 * Single-click horizontal radio pills (e.g. `SELECT | INSERT | UPDATE | DELETE | ALL`)
 * replacing hidden dropdowns for low-cardinality choices. Supports full arrow-key roving.
 */
export function PillChoiceGroup<V extends string = string>({
  name,
  value,
  options,
  onChange,
  disabled = false,
  showIndicator = true,
  allowEmpty = false,
  size = 'sm',
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: PillChoiceGroupProps<V>) {
  const autoName = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const resolvedName = name ?? autoName;

  const enabledOptions = useMemo(
    () => options.filter((opt) => !disabled && !opt.disabled),
    [options, disabled],
  );
  const focusValue =
    enabledOptions.find((opt) => opt.value === value)?.value ?? enabledOptions[0]?.value;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (enabledOptions.length === 0) return;
    const isNext = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const isPrev = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!isNext && !isPrev && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const currentIdx = enabledOptions.findIndex((opt) => opt.value === value);
    let nextOpt = enabledOptions[0]!;
    if (event.key === 'Home') nextOpt = enabledOptions[0]!;
    else if (event.key === 'End') nextOpt = enabledOptions[enabledOptions.length - 1]!;
    else {
      const base = currentIdx < 0 ? 0 : currentIdx;
      const step = isNext ? 1 : -1;
      nextOpt = enabledOptions[(base + step + enabledOptions.length) % enabledOptions.length]!;
    }
    onChange(nextOpt.value);
    const radios = groupRef.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    const match = radios
      ? Array.from(radios).find((input) => input.value === nextOpt.value)
      : undefined;
    match?.focus();
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-required={ariaRequired}
      data-slot="pill-choice-group"
      onKeyDown={handleKeyDown}
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {options.map((opt) => {
        const checked = value === opt.value;
        const isDisabled = disabled || Boolean(opt.disabled);
        const isTabStop = !isDisabled && opt.value === focusValue;
        return (
          <label
            key={opt.value}
            title={opt.description}
            data-state={checked ? 'checked' : 'unchecked'}
            className={cn(
              RADIUS_CTRL,
              'relative inline-flex cursor-pointer items-center gap-1.5 border font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] pointer-coarse:min-h-11 pointer-coarse:px-3',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/60 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-bg',
              size === 'md' ? 'px-3 py-1.5 text-[13px]' : 'px-2.5 py-1 text-[12px]',
              checked
                ? 'border-border-brand bg-accent/8 text-ink'
                : 'border-border-default bg-panel text-ink2 hover:border-border-control-hover hover:bg-surface-200/50 hover:text-ink',
              isDisabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <input
              type="radio"
              name={resolvedName}
              value={opt.value}
              checked={checked}
              disabled={isDisabled}
              tabIndex={isTabStop ? 0 : -1}
              onChange={() => onChange(opt.value)}
              onClick={() => {
                if (allowEmpty && checked && !isDisabled) {
                  onChange('' as V);
                }
              }}
              className="sr-only"
            />
            {showIndicator ? (
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-3 shrink-0 place-items-center rounded-full border transition-colors',
                  checked ? 'border-accent bg-accent/15' : 'border-border-control bg-field',
                )}
              >
                {checked ? <span className="size-1.5 rounded-full bg-accent" /> : null}
              </span>
            ) : null}
            {opt.icon ? (
              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                {opt.icon}
              </span>
            ) : null}
            <span className="leading-snug">{opt.label}</span>
            {opt.badge ? (
              <span
                className={cn(
                  'rounded-[3px] px-1 font-mono text-[12px] font-medium',
                  checked ? 'bg-accent/18 text-accent' : 'bg-panel2 text-ink3',
                )}
              >
                {opt.badge}
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

/* ── MultiPillChoiceGroup (multi-select toggle pills replacing checkbox stacks) ── */

export interface MultiPillChoiceGroupProps<V extends string = string> {
  readonly values: readonly V[];
  readonly options: readonly PillChoiceOption<V>[];
  readonly onChange: (values: V[]) => void;
  readonly 'aria-label'?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/** One-click multi-select toggle pills replacing plain vertical checkbox lists. */
export function MultiPillChoiceGroup<V extends string = string>({
  values,
  options,
  onChange,
  disabled = false,
  className,
  'aria-label': ariaLabel,
}: MultiPillChoiceGroupProps<V>) {
  const toggle = (val: V) => {
    if (values.includes(val)) onChange(values.filter((v) => v !== val));
    else onChange([...values, val]);
  };
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-slot="multi-pill-choice-group"
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {options.map((opt) => {
        const selected = values.includes(opt.value);
        const isDisabled = disabled || Boolean(opt.disabled);
        return (
          <button
            key={opt.value}
            tabIndex={0}
            type="button"
            disabled={isDisabled}
            aria-pressed={selected}
            title={opt.description}
            onClick={() => toggle(opt.value)}
            className={cn(
              focusRing,
              RADIUS_CTRL,
              'inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] pointer-coarse:min-h-11 pointer-coarse:px-3',
              selected
                ? 'border-border-brand bg-accent/8 text-ink'
                : 'border-border-default bg-panel text-ink2 hover:border-border-control-hover hover:bg-surface-200/50 hover:text-ink',
              isDisabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-3.5 shrink-0 place-items-center rounded-[3px] border transition-colors',
                selected
                  ? 'border-accent bg-accent text-accent-contrast'
                  : 'border-border-control bg-field',
              )}
            >
              {selected ? <CheckIcon className="size-2.5 stroke-[3]" /> : null}
            </span>
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── QuickFillChips (instant suggestion chips under inputs) ── */

export interface QuickFillOption {
  readonly label: string;
  readonly value: string;
  readonly title?: string | undefined;
}

export interface QuickFillChipsProps {
  readonly options: readonly QuickFillOption[];
  readonly activeValue?: string | undefined;
  readonly onPick: (value: string) => void;
  readonly label?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/** One-click value chips placed below an input (e.g. `7d`, `14d`, `30d`, `Month end`). */
export function QuickFillChips({
  options,
  activeValue,
  onPick,
  label = 'Quick fill',
  disabled = false,
  className,
}: QuickFillChipsProps) {
  if (options.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={label}
      data-slot="quick-fill-chips"
      className={cn('flex flex-wrap items-center gap-1', className)}
    >
      {options.map((opt) => {
        const active = activeValue !== undefined && activeValue === opt.value;
        return (
          <button
            key={`${opt.label}:${opt.value}`}
            tabIndex={0}
            type="button"
            disabled={disabled}
            aria-pressed={activeValue !== undefined ? active : undefined}
            title={opt.title}
            onClick={() => onPick(opt.value)}
            className={cn(
              focusRing,
              'rounded-full border px-2 py-0.5 text-[12px] font-medium transition-colors active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-9 pointer-coarse:px-3',
              active
                ? 'border-accent/55 bg-accent/14 text-ink'
                : 'border-edge bg-panel2/60 text-ink2 hover:border-border-control-hover hover:bg-panel2 hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Compact labeled field group and segmented control primitives for SettingsDialog.
 */
import { useId, type ReactNode } from 'react';
import { Label, RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';

export function FieldGroup({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="shared-field flex min-w-0 flex-col gap-1 wrap-anywhere"
    >
      <span id={labelId}>
        <Label className="shared-field__label">{label}</Label>
      </span>
      {children}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="settings-segmented flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          tabIndex={0}
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            `settings-segmented__button ${RADIUS_CTRL} border px-2 py-0.5 font-medium transition-all active:scale-[0.98]`,
            value === o.v
              ? 'border-border-brand bg-brand-200/50 text-ink shadow-theme-xs'
              : 'border-border-control bg-control text-foreground-light hover:border-border-control-hover hover:bg-surface-200 hover:text-ink',
            value === o.v && 'is-active',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

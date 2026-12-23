/**
 * Rows and controls for the board settings dialog. Card kinds use them in
 * their `Settings` component (the "This card" tab), so every option on the
 * board looks and behaves the same: a label (and hint) on the left, one
 * compact control on the right.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { isImeComposing } from '@/lib/utils/keyboard';
import './idea-board-settings.css';

export function SettingsRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="idea-settings__row">
      <div className="idea-settings__row-text">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className="idea-settings__row-control">{children}</div>
    </div>
  );
}

export function SettingsSegmented<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  disabled?: boolean | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <div className="idea-settings__segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean | undefined;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      className="idea-settings__switch"
      onClick={() => onChange(!checked)}
    />
  );
}

/**
 * Text input that commits on blur / Enter, so an edit is one undo step. Esc
 * commits too, then lets the key through to close the dialog: the field is
 * gone before it could blur.
 */
export function SettingsText({
  label,
  value,
  disabled,
  maxLength,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  disabled?: boolean | undefined;
  maxLength?: number | undefined;
  placeholder?: string | undefined;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <input
      className="idea-settings__input"
      aria-label={label}
      value={draft}
      disabled={disabled}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === 'Escape') && !isImeComposing(event)) commit();
      }}
    />
  );
}

/** Number input, clamped, committed on blur / Enter / Esc. Cleared, it goes back to the saved value. */
export function SettingsNumber({
  label,
  value,
  min,
  max,
  step = 1,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number | undefined;
  disabled?: boolean | undefined;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (!draft.trim() || !Number.isFinite(parsed)) return setDraft(String(value));
    const next = Math.min(max, Math.max(min, parsed));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <input
      type="number"
      className="idea-settings__input idea-settings__input--number"
      aria-label={label}
      value={draft}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === 'Escape') commit();
      }}
    />
  );
}

/** Native select with the dialog's styling. */
export function SettingsSelect<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  disabled?: boolean | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <select
      className="idea-settings__select"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Multi-line text (stdin, expected output, a decision's options). Commits on blur, ⌘⏎ or Esc; Enter adds a line. */
export function SettingsArea({
  label,
  value,
  disabled,
  maxLength,
  placeholder,
  rows = 3,
  mono,
  onCommit,
}: {
  label: string;
  value: string;
  disabled?: boolean | undefined;
  maxLength?: number | undefined;
  placeholder?: string | undefined;
  rows?: number | undefined;
  /** Monospace (program input and output). */
  mono?: boolean | undefined;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <textarea
      className="idea-settings__input idea-settings__area"
      data-mono={mono || undefined}
      aria-label={label}
      value={draft}
      rows={rows}
      disabled={disabled}
      maxLength={maxLength}
      placeholder={placeholder}
      spellCheck={!mono}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          commit();
        } else if (event.key === 'Escape') commit();
      }}
    />
  );
}

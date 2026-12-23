import { useId } from 'react';
import './prefSwitch.css';

/** An accessible on/off row for a remembered presentation choice. */
export function PrefSwitch({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string | undefined;
  disabled?: boolean;
  className?: string;
}) {
  const hintId = useId();
  const control = (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={hint ? hintId : undefined}
      disabled={disabled}
      className={className ? `article-switch ${className}` : 'article-switch'}
      onClick={() => onChange(!checked)}
    >
      <span className="article-switch__track" aria-hidden="true">
        <span />
      </span>
      <span className="article-switch__label">{label}</span>
    </button>
  );
  if (!hint) return control;
  return (
    <span className="article-switch__field">
      {control}
      <span id={hintId} className="article-switch__hint">
        {hint}
      </span>
    </span>
  );
}

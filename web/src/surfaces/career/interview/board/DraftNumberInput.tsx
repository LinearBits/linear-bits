import { useState, type InputHTMLAttributes } from 'react';

type DraftNumberInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> & {
  value: number;
  /** Brings a typed number into range before it is applied. */
  clamp: (value: number) => number;
  onValue: (value: number) => void;
};

/**
 * A number field that clamps without rewriting what is being typed. Clamping
 * each keystroke turned a cleared field into its minimum under the caret, so
 * replacing "20" with "5" by Backspace and typing produced "15". The typed text
 * stays until blur; every parsable value applies, clamped, as it is typed.
 */
export function DraftNumberInput({
  value,
  clamp,
  onValue,
  onBlur,
  ...field
}: DraftNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...field}
      type="number"
      value={draft ?? value}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const parsed = Number(raw);
        if (raw.trim() && Number.isFinite(parsed)) onValue(clamp(parsed));
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}

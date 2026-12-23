import { ChevronDownIcon } from 'lucide-react';
import type { SampleInput } from '@/core/types';
import { cn } from '@/lib/utils/cn';
import './animation-input-select.css';

/** Value the select shows while a learner's own edited input replaces the examples. */
const CUSTOM_INPUT_OPTION = '__custom__';

function animationInputLabel(entry: SampleInput<unknown>, index: number): string {
  return entry.label?.trim() || `Example ${index + 1}`;
}

/**
 * The example-input dropdown every replay surface shares: picking an entry
 * re-records the animation on that input. Renders nothing for a plugin with a
 * single input, since there is nothing to choose.
 */
export function AnimationInputSelect({
  inputs,
  value,
  onChange,
  custom = false,
  disabled = false,
  className,
}: {
  inputs: readonly SampleInput<unknown>[];
  value: string;
  onChange: (inputId: string) => void;
  /** The replay runs an edited input, not one of the examples. */
  custom?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  if (inputs.length < 2 && !custom) return null;
  const index = inputs.findIndex((entry) => entry.id === value);
  const active = index >= 0 ? inputs[index] : undefined;
  const title = custom
    ? 'Custom input — pick an example to replay it'
    : active
      ? active.hint?.trim() || animationInputLabel(active, index)
      : undefined;
  return (
    <span
      className={cn('anim-input-select nodrag', className)}
      data-custom={custom ? '' : undefined}
    >
      <select
        className="anim-input-select__control"
        aria-label="Example input"
        title={title}
        value={custom ? CUSTOM_INPUT_OPTION : (active?.id ?? '')}
        disabled={disabled}
        onChange={(event) => {
          if (event.target.value !== CUSTOM_INPUT_OPTION) onChange(event.target.value);
        }}
      >
        {custom ? (
          <option value={CUSTOM_INPUT_OPTION} disabled>
            Custom input
          </option>
        ) : null}
        {inputs.map((entry, entryIndex) => (
          <option key={entry.id} value={entry.id}>
            {animationInputLabel(entry, entryIndex)}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="anim-input-select__chevron" aria-hidden />
    </span>
  );
}

/**
 * `InputOTP` — a segmented one-time-code input built from one native `<input>`
 * per character (no `input-otp` dependency). Typing advances, Backspace steps
 * back, Arrow/Home/End move, and a paste (or the browser's one-time-code
 * autofill on the first slot) spreads characters across the slots. Characters
 * that fail `pattern` are ignored. The code never has holes: focusing a slot
 * past the first empty one lands on the first empty one. `onComplete` fires
 * when every slot is filled.
 *
 * Adapted from Supabase packages/ui/src/components/shadcn/ui/input-otp.tsx (Apache-2.0).
 */
import { DotIcon } from 'lucide-react';
import {
  forwardRef,
  Fragment,
  useCallback,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { cn } from './cn';

/** Digits only (the default). */
export const OTP_PATTERN_DIGITS = /^\d$/;
/** Latin letters and digits. */
export const OTP_PATTERN_DIGITS_AND_CHARS = /^[a-zA-Z0-9]$/;

export interface InputOTPProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'defaultValue' | 'children'
> {
  /** Number of slots (default 6). */
  readonly length?: number | undefined;
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onChange?: ((value: string) => void) | undefined;
  readonly onComplete?: ((value: string) => void) | undefined;
  /** Single-character test; defaults to digits. */
  readonly pattern?: RegExp | undefined;
  readonly inputMode?: 'numeric' | 'text' | undefined;
  /** Draws a separator after these slot counts, e.g. `3` → `123·456`. */
  readonly separatorAfter?: number | readonly number[] | undefined;
  readonly disabled?: boolean | undefined;
  readonly invalid?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  /** Submits the joined code with a form under this name. */
  readonly name?: string | undefined;
  /** Id of the first slot, so an external `<label htmlFor>` can target it. */
  readonly id?: string | undefined;
  /** Per-slot accessible name (default "Digit 1 of 6"). */
  readonly slotLabel?: ((index: number, length: number) => string) | undefined;
  readonly slotClassName?: string | undefined;
}

/** Imperative handle: `focus()` lands on the first empty slot. */
export interface InputOTPHandle {
  readonly focus: () => void;
  readonly clear: () => void;
}

const defaultSlotLabel = (index: number, length: number) => `Digit ${index + 1} of ${length}`;

export const InputOTP = forwardRef<InputOTPHandle, InputOTPProps>(function InputOTP(
  {
    length = 6,
    value: valueProp,
    defaultValue = '',
    onChange,
    onComplete,
    pattern = OTP_PATTERN_DIGITS,
    inputMode = 'numeric',
    separatorAfter,
    disabled = false,
    invalid = false,
    autoFocus,
    name,
    id,
    slotLabel = defaultSlotLabel,
    slotClassName,
    className,
    'aria-label': ariaLabel = 'One-time code',
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref,
) {
  const size = Math.max(1, Math.floor(length));
  const autoId = useId();
  const [inner, setInner] = useState(() => sanitizeOtp(defaultValue, pattern, size));
  const controlled = valueProp !== undefined;
  const value = controlled ? sanitizeOtp(valueProp, pattern, size) : inner;
  const slots = useRef<Array<HTMLInputElement | null>>([]);
  // Latest code, updated before focus moves so a stale focus handler from the
  // previous render does not bounce focus back to an old "first empty" slot.
  const valueRef = useRef(value);
  valueRef.current = value;
  const isInvalid =
    invalid || (ariaInvalid !== undefined && ariaInvalid !== false && ariaInvalid !== 'false');

  const focusSlot = useCallback(
    (index: number) => {
      const el = slots.current[Math.max(0, Math.min(size - 1, index))];
      el?.focus();
      el?.select();
    },
    [size],
  );

  const commit = (next: string, focusIndex?: number) => {
    if (next !== value) {
      valueRef.current = next;
      if (!controlled) setInner(next);
      onChange?.(next);
      if (next.length === size) onComplete?.(next);
    }
    if (focusIndex !== undefined) focusSlot(focusIndex);
  };

  useImperativeHandle(
    ref,
    () => ({
      focus: () => focusSlot(Math.min(value.length, size - 1)),
      clear: () => {
        if (!controlled) setInner('');
        if (value !== '') onChange?.('');
        focusSlot(0);
      },
    }),
    [controlled, focusSlot, onChange, size, value],
  );

  /** Writes `chars` starting at slot `index` (clamped to the first empty slot). */
  const insertAt = (index: number, chars: string) => {
    const start = Math.min(index, value.length);
    const accepted = sanitizeOtp(chars, pattern, size - start);
    if (!accepted) return;
    const next = value.slice(0, start) + accepted + value.slice(start + accepted.length);
    commit(next, Math.min(start + accepted.length, size - 1));
  };

  const handleChange = (index: number) => (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    const current = value[index] ?? '';
    if (raw === '') {
      if (current) commit(value.slice(0, index) + value.slice(index + 1), index);
      return;
    }
    // Typing into a filled slot whose text was not selected yields old+new.
    const typed =
      raw.length === 2 && current && raw.includes(current)
        ? raw[0] === current
          ? raw.slice(1)
          : raw.slice(0, 1)
        : raw;
    insertAt(index, typed);
  };

  const handleKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    const last = Math.min(value.length, size - 1);
    switch (event.key) {
      case 'Backspace': {
        event.preventDefault();
        if (value[index]) commit(value.slice(0, index) + value.slice(index + 1), index);
        else if (index > 0) commit(value.slice(0, index - 1) + value.slice(index), index - 1);
        return;
      }
      case 'Delete': {
        event.preventDefault();
        if (value[index]) commit(value.slice(0, index) + value.slice(index + 1), index);
        return;
      }
      case 'ArrowLeft':
        event.preventDefault();
        focusSlot(index - 1);
        return;
      case 'ArrowRight':
        event.preventDefault();
        focusSlot(Math.min(index + 1, last));
        return;
      case 'Home':
        event.preventDefault();
        focusSlot(0);
        return;
      case 'End':
        event.preventDefault();
        focusSlot(last);
        return;
      default:
    }
  };

  const handlePaste = (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    insertAt(index, event.clipboardData.getData('text'));
  };

  const handleFocus = (index: number) => () => {
    const firstEmpty = Math.min(valueRef.current.length, size - 1);
    if (index > firstEmpty) focusSlot(firstEmpty);
    else slots.current[index]?.select();
  };

  const separators = new Set(
    (typeof separatorAfter === 'number' ? [separatorAfter] : (separatorAfter ?? [])).filter(
      (n) => n > 0 && n < size,
    ),
  );
  const groups: number[][] = [[]];
  for (let i = 0; i < size; i += 1) {
    groups[groups.length - 1]!.push(i);
    if (separators.has(i + 1)) groups.push([]);
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      data-slot="input-otp"
      data-complete={value.length === size ? 'true' : undefined}
      className={cn(
        'inline-flex items-center gap-2',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
      {...props}
    >
      {groups.map((group, g) => (
        <Fragment key={group[0] ?? g}>
          {g > 0 ? (
            <span aria-hidden="true" data-slot="input-otp-separator" className="text-ink3">
              <DotIcon className="size-4" />
            </span>
          ) : null}
          <div className="flex items-center">
            {group.map((i) => (
              <input
                key={i}
                ref={(el) => {
                  slots.current[i] = el;
                }}
                id={i === 0 ? (id ?? `${autoId}-0`) : `${id ?? autoId}-${i}`}
                type="text"
                inputMode={inputMode}
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus={i === 0 ? autoFocus : undefined}
                aria-label={slotLabel(i, size)}
                aria-invalid={isInvalid || undefined}
                aria-describedby={ariaDescribedBy}
                data-slot="input-otp-slot"
                data-filled={value[i] ? 'true' : undefined}
                disabled={disabled}
                value={value[i] ?? ''}
                onChange={handleChange(i)}
                onKeyDown={handleKeyDown(i)}
                onPaste={handlePaste(i)}
                onFocus={handleFocus(i)}
                className={cn(
                  'relative -ms-px size-10 border border-border-control bg-field p-0 text-center font-mono text-sm tabular-nums text-ink caret-accent outline-none transition-[border-color,box-shadow] first:ms-0',
                  'first:rounded-s-[calc(var(--radius)-2px)] last:rounded-e-[calc(var(--radius)-2px)]',
                  'hover:z-[1] hover:border-border-control-hover focus:z-10 focus:border-accent focus:ring-2 focus:ring-accent/40',
                  'disabled:cursor-not-allowed pointer-coarse:size-11',
                  isInvalid && 'border-bad hover:border-bad focus:border-bad focus:ring-bad/30',
                  slotClassName,
                )}
              />
            ))}
          </div>
        </Fragment>
      ))}
      {name ? <input type="hidden" name={name} value={value} disabled={disabled} /> : null}
    </div>
  );
});

/** Keeps the first `max` characters of `input` that pass `pattern`. */
export function sanitizeOtp(input: string, pattern: RegExp, max: number): string {
  let out = '';
  for (const ch of input) {
    if (out.length >= max) break;
    // A global/sticky regex keeps lastIndex between tests; reset it.
    pattern.lastIndex = 0;
    if (pattern.test(ch)) out += ch;
  }
  return out;
}

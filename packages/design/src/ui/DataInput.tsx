/**
 * Supabase Studio `DataInput` — compact bordered input group with leading icon/prefix,
 * one-click Copy (with 2.5s feedback & optional hover-reveal), password-manager-safe
 * secret Reveal toggle, and trailing inline actions.
 */
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useState,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { focusRing, RADIUS_CTRL } from './typography';

export interface DataInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'prefix'
> {
  readonly icon?: ReactNode;
  readonly prefix?: ReactNode;
  readonly copy?: boolean | undefined;
  readonly showCopyOnHover?: boolean | undefined;
  readonly reveal?: boolean | undefined;
  readonly actions?: ReactNode;
  readonly onCopied?: (() => void) | undefined;
  readonly onRevealChange?: ((revealed: boolean) => void) | undefined;
  readonly size?: 'sm' | 'md' | undefined;
  readonly mono?: boolean | undefined;
  readonly containerClassName?: string | undefined;
}

export const DataInput = forwardRef<HTMLInputElement, DataInputProps>(function DataInput(
  {
    icon,
    prefix,
    copy = false,
    showCopyOnHover = false,
    reveal = false,
    actions,
    onCopied,
    onRevealChange,
    size = 'sm',
    mono = false,
    containerClassName,
    className,
    type = 'text',
    readOnly,
    value,
    defaultValue,
    disabled,
    onFocus,
    id,
    ...rest
  },
  ref,
) {
  const fallbackId = useId();
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const t = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);

  const isMasked = reveal && !revealed;
  const resolvedType = isMasked ? 'password' : type;

  const handleCopy = (event: MouseEvent<HTMLButtonElement>) => {
    // The field itself, so an uncontrolled one copies what was typed.
    const field = event.currentTarget
      .closest('[data-slot="data-input"]')
      ?.querySelector<HTMLInputElement>('input');
    const raw = value !== undefined ? String(value) : (field?.value ?? '');
    if (!raw) return;
    copyToClipboard(raw, () => {
      setCopied(true);
      onCopied?.();
    });
  };

  const handleToggleReveal = () => {
    const next = !revealed;
    setRevealed(next);
    onRevealChange?.(next);
  };

  const hasEndAddons = Boolean((copy && !isMasked) || reveal || actions);

  return (
    <div
      data-slot="data-input"
      className={cn(
        'group/data-input relative flex min-w-0 w-full items-center border border-border-control bg-field text-ink transition-colors hover:border-border-control-hover focus-within:border-border-control-hover focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-bg pointer-coarse:min-h-11 motion-reduce:transition-none',
        'has-[[aria-invalid=true]]:border-bad has-[[aria-invalid=true]]:bg-bad/5 has-[[aria-invalid=true]]:focus-within:ring-bad',
        RADIUS_CTRL,
        size === 'sm' ? 'h-8 text-xs' : 'h-9 text-sm',
        disabled && 'cursor-not-allowed bg-surface-200 opacity-60',
        containerClassName,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center ps-2.5 text-ink3 [&>svg]:size-3.5"
        >
          {icon}
        </span>
      ) : null}
      {prefix ? (
        <span className="flex h-full shrink-0 items-center border-e border-edge bg-surface-75 px-2.5 font-mono text-[12px] text-ink3">
          {prefix}
        </span>
      ) : null}
      <input
        ref={ref}
        id={id ?? fallbackId}
        type={resolvedType}
        value={value}
        defaultValue={defaultValue}
        readOnly={readOnly}
        disabled={disabled}
        data-1p-ignore={reveal ? '' : undefined}
        data-lpignore={reveal ? 'true' : undefined}
        data-bwignore={reveal ? '' : undefined}
        onFocus={(event) => {
          if (readOnly) event.currentTarget.select();
          onFocus?.(event);
        }}
        className={cn(
          'min-w-0 flex-1 bg-transparent px-2.5 py-1 text-ink outline-none placeholder:text-ink3 disabled:cursor-not-allowed',
          mono && 'font-mono text-xs',
          className,
        )}
        {...rest}
      />
      {hasEndAddons ? (
        <div className="flex shrink-0 items-center gap-1 pe-1">
          {reveal ? (
            <button
              tabIndex={disabled ? -1 : 0}
              type="button"
              disabled={disabled}
              aria-pressed={revealed}
              aria-label={revealed ? 'Hide value' : 'Reveal value'}
              onClick={handleToggleReveal}
              className={cn(
                focusRing,
                'inline-flex h-6 items-center gap-1 rounded-[4px] border border-edge bg-surface-75 px-1.5 text-xs font-medium text-ink2 transition-colors hover:border-border-control hover:bg-panel2 hover:text-ink pointer-coarse:min-h-9',
              )}
            >
              {revealed ? (
                <EyeOffIcon className="size-3" aria-hidden="true" />
              ) : (
                <EyeIcon className="size-3" aria-hidden="true" />
              )}
              <span>{revealed ? 'Hide' : 'Reveal'}</span>
            </button>
          ) : null}
          {copy && !isMasked ? (
            <button
              tabIndex={disabled ? -1 : 0}
              type="button"
              disabled={disabled}
              aria-label={copied ? 'Copied' : 'Copy value'}
              onClick={handleCopy}
              className={cn(
                focusRing,
                'inline-flex h-6 items-center gap-1 rounded-[4px] border border-edge bg-surface-75 px-1.5 text-xs font-medium text-ink2 transition hover:border-border-control hover:bg-panel2 hover:text-ink pointer-coarse:min-h-9',
                showCopyOnHover &&
                  !copied &&
                  'opacity-0 group-hover/data-input:opacity-100 group-focus-within/data-input:opacity-100',
              )}
            >
              {copied ? (
                <CheckIcon className="size-3 text-good" aria-hidden="true" />
              ) : (
                <CopyIcon className="size-3 text-ink3" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          ) : null}
          {actions}
        </div>
      ) : null}
      <span className="sr-only" role="status">
        {copied ? 'Copied to clipboard' : ''}
      </span>
    </div>
  );
});

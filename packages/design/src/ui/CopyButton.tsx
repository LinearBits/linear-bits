/**
 * CopyButton — copies text to the clipboard and confirms with a Copy → Check
 * crossfade and a "Copy" → "Copied" label swap for `copiedResetMs`. Uses the
 * Safari-safe `copyToClipboard` helper: `asyncText` may return a promise and
 * the clipboard write still starts inside the click gesture. The outcome is
 * announced to screen readers via the shared live region. `iconOnly` keeps an
 * accessible name through `aria-label`.
 *
 * Adapted from Supabase apps/studio/components/ui/CopyButton.tsx (Apache-2.0).
 */
import { CheckIcon, CopyIcon } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { announce } from './announce';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { CrossfadeIcon } from './CrossfadeIcon';
import { Btn } from './formControls';

type BtnProps = ComponentProps<typeof Btn>;
export type CopyButtonVariant = NonNullable<BtnProps['variant']>;
export type CopyButtonSize = NonNullable<BtnProps['size']>;

interface CopyButtonBaseProps extends Omit<
  BtnProps,
  'icon' | 'variant' | 'size' | 'onCopy' | 'children' | 'ref'
> {
  readonly variant?: CopyButtonVariant | undefined;
  readonly size?: CopyButtonSize | undefined;
  /** Hide the visible label; the button keeps an `aria-label`. */
  readonly iconOnly?: boolean | undefined;
  readonly copyLabel?: string | undefined;
  readonly copiedLabel?: string | undefined;
  /** Screen-reader message after a successful copy. Defaults to `copiedLabel`. */
  readonly announceMessage?: string | undefined;
  /** Screen-reader message when the copy fails. */
  readonly failedMessage?: string | undefined;
  /** How long the copied state lasts, in ms. Defaults to 2000. */
  readonly copiedResetMs?: number | undefined;
  /** Called after the clipboard write succeeded, with the copied text. */
  readonly onCopy?: ((copiedText: string) => void) | undefined;
  readonly onCopyError?: ((error: unknown) => void) | undefined;
  /** Replaces the default copy icon (the check still shows when copied). */
  readonly icon?: ReactNode | undefined;
  /** Replaces the visible label (ignored in `iconOnly`). */
  readonly children?: ReactNode | undefined;
}

export type CopyButtonProps = CopyButtonBaseProps &
  (
    | { readonly text: string; readonly asyncText?: undefined }
    | { readonly text?: undefined; readonly asyncText: () => string | Promise<string> }
  );

export const CopyButton = forwardRef<HTMLButtonElement, CopyButtonProps>(function CopyButton(
  {
    text,
    asyncText,
    iconOnly = false,
    copyLabel = 'Copy',
    copiedLabel = 'Copied',
    announceMessage,
    failedMessage = 'Copy failed',
    copiedResetMs = 2000,
    onCopy,
    onCopyError,
    icon,
    children,
    onClick,
    variant = 'ghost',
    size = 'sm',
    className,
    'aria-label': ariaLabel,
    ...rest
  },
  ref,
) {
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const copied = copiedAt !== null;
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (copiedAt === null) return undefined;
    const timer = setTimeout(() => setCopiedAt(null), Math.max(0, copiedResetMs));
    return () => clearTimeout(timer);
  }, [copiedAt, copiedResetMs]);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    // Resolve synchronously inside the gesture so Safari keeps activation.
    const payload: string | Promise<string> = asyncText ? asyncText() : (text ?? '');
    copyToClipboard(payload, {
      onSuccess: () => {
        if (mounted.current) setCopiedAt(Date.now());
        announce(announceMessage ?? copiedLabel);
        if (onCopy) void Promise.resolve(payload).then((copiedText) => onCopy(copiedText));
      },
      onError: (error) => {
        announce(failedMessage, 'assertive');
        onCopyError?.(error);
      },
    });
  };

  const currentLabel = copied ? copiedLabel : copyLabel;

  return (
    <Btn
      {...rest}
      ref={ref}
      variant={variant}
      size={size}
      data-state={copied ? 'copied' : 'idle'}
      aria-label={ariaLabel ?? (iconOnly ? currentLabel : undefined)}
      className={cn(
        'copy-button tabular-nums',
        iconOnly && (size === 'xs' ? 'size-7 p-0' : 'size-8 p-0'),
        className,
      )}
      onClick={handleClick}
      icon={
        <CrossfadeIcon
          active={copied}
          a={icon ?? <CopyIcon size={14} aria-hidden="true" />}
          b={<CheckIcon size={14} strokeWidth={2.5} aria-hidden="true" />}
          className={cn(copied && variant !== 'primary' && variant !== 'good' && 'text-good')}
        />
      }
    >
      {iconOnly ? undefined : (children ?? currentLabel)}
    </Btn>
  );
});
CopyButton.displayName = 'CopyButton';

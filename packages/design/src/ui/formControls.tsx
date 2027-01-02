/**
 * Shared, presentational form primitives (labels, buttons, inputs) used across
 * canvas nodes, effect controls, and plugin panels. Depends only on design
 * tokens + cn, so it sits in the shared components leaf instead of shell/canvas.
 * `nodeui` re-exports these for its existing consumers.
 *
 * `Button` moved here verbatim when `src/components/ui` — the second, barrel-less
 * home for UI primitives — was retired (see src/design/README.md). It stayed out
 * of the `design/components` barrel because it is the whole tree's only user of
 * `class-variance-authority` and `@radix-ui/react-slot`, and that barrel is a
 * react-only leaf 143 modules import: putting two runtime dependencies behind it
 * would push them into every chunk that touches a Chip. `Btn` below is a narrowed
 * wrapper over `Button` (five variants, two sizes, `loading`, no `asChild`);
 * they sit in one file so the redundancy is visible to whoever settles it.
 */
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2Icon } from 'lucide-react';
import {
  cloneElement,
  forwardRef,
  Fragment,
  isValidElement,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from './cn';
import { focusRing, nodeText, RADIUS_CTRL } from './typography';

/** Uppercase field/section label. */
export function Label({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}): ReactNode {
  return (
    <span className={cn(nodeText.label, 'shared-label text-ink3', className)}>{children}</span>
  );
}

/** Muted one-line helper copy. */
export function Hint({
  children,
  className,
  id,
}: {
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly id?: string | undefined;
}): ReactNode {
  return (
    <p id={id} className={cn(nodeText.sm, 'shared-hint leading-snug text-ink3', className)}>
      {children}
    </p>
  );
}

/**
 * shadcn/ui-style button primitive — shared variant vocabulary for canvas + shell.
 */
const buttonVariants = cva(
  [
    'ui-button nodrag relative isolate inline-flex items-center justify-center gap-1.5 font-medium',
    'transition-[background-color,border-color,color,opacity,scale] duration-150 ease-productive motion-reduce:transition-none',
    '[&:not([aria-haspopup],.raised-control-group>*)]:motion-safe:active:scale-[0.97]',
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11',
    focusRing,
  ],
  {
    variants: {
      variant: {
        primary:
          'ui-button--primary border-0 bg-primary-solid bg-[linear-gradient(to_bottom,hsl(0deg_0%_100%/0.015),hsl(0deg_0%_0%/0.01))] text-primary-solid-foreground shadow-[var(--button-shadow-raised)] hover:bg-primary-solid-hover data-[state=open]:bg-primary-solid-hover aria-expanded:bg-primary-solid-hover',
        default: 'ui-button--default border-0 raised-control-surface',
        outline:
          'ui-button--outline border border-border-strong bg-transparent text-ink hover:border-border-control-hover aria-expanded:border-border-control-hover',
        dashed:
          'ui-button--dashed border border-dashed border-border-strong bg-transparent text-ink2 hover:border-border-control-hover hover:text-ink',
        warning:
          'ui-button--warning border border-border-warning bg-warning-200/70 text-warn hover:bg-warnbg',
        good: 'ui-button--good bg-good text-good-foreground shadow-[var(--button-shadow-raised)] hover:brightness-95',
        ghost:
          'ui-button--ghost bg-transparent text-ink2 hover:bg-surface-200 hover:text-ink aria-expanded:bg-surface-200 aria-expanded:text-ink',
        quiet: 'ui-button--quiet text-ink3 hover:bg-surface-200/70 hover:text-ink',
        danger:
          'ui-button--danger border border-border-destructive bg-destructive-200/60 text-bad hover:bg-badbg',
      },
      size: {
        xs: 'ui-button--xs h-[26px] px-2 text-[12px]',
        sm: 'ui-button--sm h-[34px] px-3 text-sm leading-4',
        md: 'ui-button--md h-[38px] px-4 text-sm',
        lg: 'ui-button--lg h-[42px] px-4 text-base',
        icon: 'ui-button--icon size-[34px] p-1.5 pointer-coarse:min-w-11',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'sm',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /**
   * Show a leading spinner while an action is in flight. The button stays
   * focusable (`aria-disabled`, `aria-busy`) and ignores clicks, including a
   * form's implicit submission, until it settles.
   */
  loading?: boolean;
}

const BUSY_CLS = 'cursor-progress opacity-60 hover:opacity-60 active:translate-y-0';

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      type,
      disabled,
      children,
      onClick,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';
    const resolvedVariant = variant ?? 'ghost';
    const resolvedSize = size ?? 'sm';
    // Slot requires exactly one child, so the loading spinner only applies to a
    // real <button>.
    const showSpinner = loading && !asChild;
    // A disabled button that holds focus drops it to <body>, so a busy one is
    // only marked disabled and swallows its own activation.
    const busy = showSpinner && !disabled;
    const guardedClick = busy
      ? (event: MouseEvent<HTMLButtonElement>) => {
          event.preventDefault();
          event.stopPropagation();
        }
      : onClick;
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? 'button')}
        data-variant={resolvedVariant}
        data-size={resolvedSize}
        disabled={asChild ? undefined : disabled}
        aria-busy={loading || undefined}
        className={cn(
          buttonVariants({ variant: resolvedVariant, size: resolvedSize }),
          RADIUS_CTRL,
          busy && BUSY_CLS,
          className,
        )}
        {...props}
        {...(busy ? { 'aria-disabled': true } : {})}
        onClick={guardedClick}
      >
        {showSpinner ? (
          <>
            <Loader2Icon
              className="size-[1em] animate-spin motion-reduce:animate-none"
              aria-hidden
            />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

type BtnVariant = 'primary' | 'good' | 'ghost' | 'quiet' | 'danger';
export type BtnSize = 'xs' | 'sm';

const BTN_VARIANT: Readonly<
  Record<BtnVariant, NonNullable<Parameters<typeof buttonVariants>[0]>['variant']>
> = {
  primary: 'primary',
  good: 'good',
  ghost: 'ghost',
  quiet: 'quiet',
  danger: 'danger',
};

const BTN_SIZE: Readonly<
  Record<BtnSize, NonNullable<Parameters<typeof buttonVariants>[0]>['size']>
> = {
  xs: 'xs',
  sm: 'sm',
};

/**
 * A pointer target of at least 32px (40px on a coarse pointer) for small
 * buttons, drawn as an invisible `::after` so the layout does not change.
 */
const HIT_AREA_CLS =
  'shared-btn--hit relative after:absolute after:inset-x-[min(0px,calc(50%_-_16px))] after:inset-y-[min(0px,calc(50%_-_16px))] pointer-coarse:after:inset-x-[min(0px,calc(50%_-_20px))] pointer-coarse:after:inset-y-[min(0px,calc(50%_-_20px))]';

/**
 * The single button vocabulary — every node button is one of these. `loading`
 * swaps the icon for a spinner and sets `aria-busy` and `aria-disabled`: the
 * button keeps focus but ignores clicks and submits, so a submit cannot run
 * twice. `ref` reaches the `<button>`. Extra-small and icon-only buttons get a
 * 32px hit area (40px on touch) without growing.
 */
export const Btn = forwardRef<
  HTMLButtonElement,
  {
    readonly variant?: BtnVariant;
    readonly size?: BtnSize;
    readonly icon?: ReactNode;
    readonly loading?: boolean | undefined;
  } & ButtonHTMLAttributes<HTMLButtonElement>
>(function Btn(
  { variant = 'ghost', size = 'sm', icon, loading = false, children, className, ...rest },
  ref,
) {
  const iconOnly =
    Boolean(icon) && (children === undefined || children === null || children === false);
  return (
    <Button
      {...rest}
      ref={ref}
      type={rest.type ?? 'button'}
      variant={BTN_VARIANT[variant]}
      size={BTN_SIZE[size]}
      loading={loading}
      className={cn(
        'shared-btn',
        `shared-btn--${variant}`,
        `shared-btn--${size}`,
        (size === 'xs' || iconOnly) && HIT_AREA_CLS,
        className,
      )}
    >
      {icon && !loading && (
        <span className="shared-btn__icon inline-flex shrink-0 items-center justify-center leading-none">
          {icon}
        </span>
      )}
      {children}
    </Button>
  );
});

type ControlProps = Record<string, unknown>;

/** Links a field's only control to its hint or error, and marks it invalid or required. */
function linkControl(
  children: ReactNode,
  describedBy: string | undefined,
  invalid: boolean,
  required: boolean,
): ReactNode {
  if (!isValidElement<ControlProps>(children) || children.type === Fragment) return children;
  const own = children.props;
  const extra: ControlProps = {};
  if (describedBy) {
    const theirs = typeof own['aria-describedby'] === 'string' ? own['aria-describedby'] : '';
    extra['aria-describedby'] = theirs ? `${theirs} ${describedBy}` : describedBy;
  }
  if (invalid && own['aria-invalid'] === undefined) extra['aria-invalid'] = true;
  if (required && own['aria-required'] === undefined) extra['aria-required'] = true;
  return Object.keys(extra).length > 0
    ? cloneElement(children as ReactElement<ControlProps>, extra)
    : children;
}

/**
 * A labelled control with a hint or an error under it. When the child is a
 * single element, it is described by the hint or error (`aria-describedby`,
 * merged with its own), marked `aria-invalid` while there is an error, and
 * `aria-required` when `required`, unless it sets those itself. `required`
 * also draws a decorative asterisk after the label. The hint and error sit
 * outside the `<label>`, so they describe the control without joining its name.
 */
export function Field({
  label,
  afterLabel,
  labelOptional,
  hint,
  error,
  quickFill,
  children,
  dense,
  required = false,
  className,
}: {
  readonly label?: string | undefined;
  /** Inline syntax/context chip beside the label (e.g. `<SyntaxClauseChip>on</SyntaxClauseChip>`). */
  readonly afterLabel?: ReactNode;
  /** Optional muted marker beside the label (e.g. `"optional"`). */
  readonly labelOptional?: ReactNode;
  readonly hint?: string | undefined;
  readonly error?: ReactNode;
  /** Quick-fill suggestion row displayed directly below the input. */
  readonly quickFill?: ReactNode;
  readonly children: ReactNode;
  readonly dense?: boolean | undefined;
  readonly required?: boolean | undefined;
  readonly className?: string | undefined;
}): ReactNode {
  const autoId = useId();
  const hintId = useId();
  const errorId = useId();
  const describedBy = error ? errorId : hint ? hintId : undefined;
  const gap = dense ? 'gap-0.5' : 'gap-1';
  const hasExtras = Boolean(afterLabel || labelOptional);
  const labelNode = label ? (
    <Label
      className={cn(
        'shared-field__label inline-flex items-center gap-0.5 font-medium normal-case tracking-normal text-ink2',
        dense && '!text-[length:var(--node-fs-xs,12px)]',
      )}
    >
      {label}
      {required && (
        <span aria-hidden="true" className="shared-field__required ms-0.5 text-bad">
          *
        </span>
      )}
    </Label>
  ) : null;

  let body: ReactNode;
  if (hasExtras && isValidElement<ControlProps>(children) && children.type !== Fragment) {
    const existingId = typeof children.props['id'] === 'string' ? children.props['id'] : undefined;
    const controlId = existingId ?? autoId;
    const linked = linkControl(
      existingId
        ? children
        : cloneElement(children as ReactElement<ControlProps>, { id: controlId }),
      describedBy,
      Boolean(error),
      required,
    );
    body = (
      <div className={cn('flex min-w-0 flex-col', gap)}>
        <div className="flex flex-wrap items-center gap-1.5">
          {labelNode && (
            <label htmlFor={controlId} className="inline-flex min-w-0 items-center">
              {labelNode}
            </label>
          )}
          {afterLabel}
          {labelOptional && (
            <span className="text-[12px] font-normal text-ink3">{labelOptional}</span>
          )}
        </div>
        {linked}
      </div>
    );
  } else {
    body = (
      <label className={cn('flex min-w-0 flex-col', gap)}>
        {hasExtras ? (
          <span className="flex flex-wrap items-center gap-1.5">
            {labelNode}
            {afterLabel}
            {labelOptional && (
              <span className="text-[12px] font-normal text-ink3">{labelOptional}</span>
            )}
          </span>
        ) : (
          labelNode
        )}
        {linkControl(children, describedBy, Boolean(error), required)}
      </label>
    );
  }

  return (
    <div
      className={cn(
        'shared-field flex min-w-0 flex-col wrap-anywhere',
        gap,
        dense && 'shared-field--dense',
        className,
      )}
    >
      {body}
      {quickFill}
      {error ? (
        <span
          id={errorId}
          role="alert"
          className={cn(
            'shared-field__error text-[length:var(--node-fs-xs,12px)] font-medium text-bad',
            dense && 'leading-none',
          )}
        >
          {error}
        </span>
      ) : hint ? (
        <Hint id={hintId} className="shared-field__hint max-w-[52ch]">
          {hint}
        </Hint>
      ) : null}
    </div>
  );
}

/** Shared input class (used by TextInput/TextArea and canvas SearchInput). */
export const INPUT_CLS = cn(
  'shared-input nodrag min-h-9 min-w-0 w-full border border-border-control bg-field px-2.5 py-1.5 text-ink placeholder:text-ink3',
  'transition-colors duration-150 motion-reduce:transition-none enabled:hover:border-border-control-hover focus:border-border-control-hover',
  'disabled:cursor-not-allowed disabled:bg-surface-200 disabled:opacity-60 pointer-coarse:min-h-11',
  'data-[invalid=true]:border-bad data-[invalid=true]:bg-bad/5 data-[invalid=true]:enabled:hover:border-bad data-[invalid=true]:focus:border-bad data-[invalid=true]:focus-visible:ring-bad',
  nodeText.sm,
  focusRing,
  RADIUS_CTRL,
);

function invalidState(value: InputHTMLAttributes<HTMLInputElement>['aria-invalid']) {
  return value && value !== 'false' ? 'true' : undefined;
}

/** A text input; `ref` reaches the `<input>`. */
export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput(props, ref) {
    return (
      <input
        {...props}
        ref={ref}
        data-invalid={invalidState(props['aria-invalid'])}
        className={cn(INPUT_CLS, 'shared-text-input', props.className)}
      />
    );
  },
);

export const TextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea(props, ref) {
  return (
    <textarea
      {...props}
      ref={ref}
      data-invalid={invalidState(props['aria-invalid'])}
      className={cn(
        INPUT_CLS,
        'shared-text-area min-h-[4.5rem] resize-y leading-relaxed',
        props.className,
      )}
    />
  );
});

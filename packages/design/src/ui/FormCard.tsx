/**
 * Supabase Studio form cards, `FormItemLayout`, dirty-aware `FormCardFooter`,
 * joined `RadioGroupStacked`, and visual `RadioGroupCard` selectors.
 */
import { ChevronDownIcon } from 'lucide-react';
import {
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { listFocusables } from './focusable';
import { focusRing } from './typography';

/* ── FormCard: hairline-divided card with tinted action footer ── */

export interface FormCardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSubmit'> {
  readonly asForm?: boolean | undefined;
  readonly onSubmit?: React.FormEventHandler<HTMLFormElement> | undefined;
}

export function FormCard({
  asForm = false,
  onSubmit,
  className,
  children,
  ...props
}: FormCardProps) {
  const cardCls = cn(
    '@container min-w-0 overflow-hidden rounded-[var(--card-radius,var(--radius))] border border-edge bg-panel text-ink shadow-[var(--card-shadow,none)]',
    className,
  );
  if (asForm) {
    return (
      <form
        data-slot="form-card"
        onSubmit={onSubmit}
        className={cardCls}
        {...(props as HTMLAttributes<HTMLFormElement>)}
      >
        {children}
      </form>
    );
  }
  return (
    <div data-slot="form-card" className={cardCls} {...props}>
      {children}
    </div>
  );
}

export function FormCardHeader({
  title,
  titleId,
  icon,
  description,
  actions,
  className,
}: {
  readonly title: ReactNode;
  readonly titleId?: string | undefined;
  readonly icon?: ReactNode;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly className?: string | undefined;
}) {
  return (
    <div
      data-slot="form-card-header"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-b border-edge px-4 py-3',
        className,
      )}
    >
      {icon}
      <div className="min-w-0 flex-1 space-y-0.5">
        <h3 id={titleId} className="m-0 text-[13px] font-semibold leading-snug text-ink">
          {title}
        </h3>
        {description ? <p className="m-0 text-xs text-ink3">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export interface FormCardContentProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds crisp hairline dividers between stacked rows/fields. */
  readonly divided?: boolean | undefined;
}

export function FormCardContent({
  divided = true,
  className,
  children,
  ...props
}: FormCardContentProps) {
  return (
    <div
      data-slot="form-card-content"
      className={cn(
        divided ? 'divide-y divide-border-muted [&>*]:px-4 [&>*]:py-3.5' : 'space-y-3.5 p-4',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface FormCardFooterProps extends HTMLAttributes<HTMLDivElement> {
  readonly dirty?: boolean | undefined;
  readonly hint?: ReactNode;
}

export function FormCardFooter({
  dirty,
  hint,
  className,
  children,
  onFocusCapture,
  onBlurCapture,
  ...props
}: FormCardFooterProps) {
  const footerRef = useRef<HTMLDivElement>(null);
  const heldFocus = useRef(false);

  // Cancel leaves with the last edit and Save switches off, so the keyboard goes back to the form.
  useLayoutEffect(() => {
    if (dirty || !heldFocus.current) return;
    heldFocus.current = false;
    const active = document.activeElement;
    if (active && active !== document.body && !active.matches(':disabled')) return;
    const card = footerRef.current?.closest<HTMLElement>('[data-slot="form-card"]');
    if (card) listFocusables(card)[0]?.focus({ preventScroll: true });
  }, [dirty]);

  return (
    <div
      ref={footerRef}
      data-slot="form-card-footer"
      onFocusCapture={(event) => {
        heldFocus.current = true;
        onFocusCapture?.(event);
      }}
      onBlurCapture={(event) => {
        if (!(event.target as Element).matches(':disabled')) heldFocus.current = false;
        onBlurCapture?.(event);
      }}
      data-dirty={dirty ? 'true' : undefined}
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-surface-75 px-4 py-2.5',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 text-xs text-ink3">
        {hint ??
          (dirty ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-ink2">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              Unsaved changes
            </span>
          ) : null)}
      </div>
      <div className="ms-auto flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}

/* ── FormItemLayout: horizontal 1:2, flex-row-reverse, flex, or vertical ── */

export type FormItemLayoutMode = 'horizontal' | 'vertical' | 'flex' | 'flex-row-reverse';

export interface FormItemLayoutProps {
  readonly layout?: FormItemLayoutMode | undefined;
  readonly label?: ReactNode;
  readonly labelOptional?: ReactNode;
  readonly afterLabel?: ReactNode;
  readonly description?: ReactNode;
  readonly error?: ReactNode;
  readonly htmlFor?: string | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

export function FormItemLayout({
  layout = 'vertical',
  label,
  labelOptional,
  afterLabel,
  description,
  error,
  htmlFor,
  children,
  className,
}: FormItemLayoutProps) {
  const LabelTag = htmlFor ? 'label' : 'div';
  const autoId = useId();
  const descriptionId = description ? `${autoId}-description` : undefined;
  const errorId = error ? `${autoId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  // Tie the description and error to a single control (like `Field`), unless it sets its own.
  let control: ReactNode = children;
  if (isValidElement<Record<string, unknown>>(children) && children.type !== Fragment) {
    const own = children.props;
    const extra: Record<string, unknown> = {};
    if (describedBy) {
      const theirs = typeof own['aria-describedby'] === 'string' ? own['aria-describedby'] : '';
      extra['aria-describedby'] = theirs ? `${theirs} ${describedBy}` : describedBy;
    }
    if (error && own['aria-invalid'] === undefined) extra['aria-invalid'] = true;
    if (Object.keys(extra).length > 0) {
      control = cloneElement(children as ReactElement<Record<string, unknown>>, extra);
    }
  }

  const labelBlock =
    label || labelOptional || afterLabel || description ? (
      <div className="min-w-0 space-y-0.5">
        {label || labelOptional || afterLabel ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {label ? (
              <LabelTag
                {...(htmlFor ? { htmlFor } : {})}
                className="text-xs font-medium leading-snug text-ink"
              >
                {label}
              </LabelTag>
            ) : null}
            {afterLabel}
            {labelOptional ? (
              <span className="text-[12px] font-normal text-ink3">{labelOptional}</span>
            ) : null}
          </div>
        ) : null}
        {description ? (
          <p id={descriptionId} className="m-0 text-xs leading-relaxed text-ink3">
            {description}
          </p>
        ) : null}
      </div>
    ) : null;

  const errorBlock = error ? (
    <p id={errorId} role="alert" className="m-0 mt-1 text-xs font-medium text-bad">
      {error}
    </p>
  ) : null;

  if (layout === 'horizontal') {
    return (
      <div
        data-slot="form-item-layout"
        data-layout="horizontal"
        className={cn('grid min-w-0 gap-2 @md:grid-cols-12 @md:items-start @md:gap-4', className)}
      >
        <div className="min-w-0 @md:col-span-5">{labelBlock}</div>
        <div className="min-w-0 @md:col-span-7">
          {control}
          {errorBlock}
        </div>
      </div>
    );
  }

  if (layout === 'flex-row-reverse') {
    return (
      <div
        data-slot="form-item-layout"
        data-layout="flex-row-reverse"
        className={cn('flex min-w-0 items-start justify-between gap-4', className)}
      >
        <div className="min-w-0 flex-1">
          {labelBlock}
          {errorBlock}
        </div>
        <div className="shrink-0 pt-0.5">{control}</div>
      </div>
    );
  }

  if (layout === 'flex') {
    return (
      <div
        data-slot="form-item-layout"
        data-layout="flex"
        className={cn('flex min-w-0 items-start gap-2.5', className)}
      >
        <div className="shrink-0 pt-0.5">{control}</div>
        <div className="min-w-0 flex-1">
          {labelBlock}
          {errorBlock}
        </div>
      </div>
    );
  }

  return (
    <div
      data-slot="form-item-layout"
      data-layout="vertical"
      className={cn('flex min-w-0 flex-col gap-1.5', className)}
    >
      {labelBlock}
      <div className="min-w-0">
        {control}
        {errorBlock}
      </div>
    </div>
  );
}

/* ── Shared RadioGroup context using native <input type="radio"> ── */

interface RadioGroupCtx {
  readonly name: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly disabled: boolean;
}

const RadioCtx = createContext<RadioGroupCtx | null>(null);

export interface RadioGroupProps {
  readonly name?: string | undefined;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly disabled?: boolean | undefined;
  readonly 'aria-label'?: string | undefined;
  readonly 'aria-labelledby'?: string | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/** Joined `-space-y-px` stacked radio rows (Supabase Studio `RadioGroupStacked`). */
export function RadioGroupStacked({
  name,
  value,
  onValueChange,
  disabled = false,
  className,
  children,
  ...aria
}: RadioGroupProps) {
  const autoName = useId();
  return (
    <RadioCtx.Provider value={{ name: name ?? autoName, value, onChange: onValueChange, disabled }}>
      <div
        role="radiogroup"
        data-slot="radio-group-stacked"
        className={cn('relative flex w-full flex-col -space-y-px', className)}
        {...aria}
      >
        {children}
      </div>
    </RadioCtx.Provider>
  );
}

export interface RadioGroupStackedItemProps {
  readonly value: string;
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly trailing?: ReactNode;
  readonly disabled?: boolean | undefined;
  readonly showIndicator?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
}

export function RadioGroupStackedItem({
  value,
  label,
  description,
  trailing,
  disabled = false,
  showIndicator = true,
  className,
  children,
}: RadioGroupStackedItemProps) {
  const ctx = useContext(RadioCtx);
  const checked = ctx?.value === value;
  const isDisabled = disabled || Boolean(ctx?.disabled);
  return (
    <label
      data-state={checked ? 'checked' : 'unchecked'}
      className={cn(
        'group relative flex w-full cursor-pointer items-start gap-3 border border-edge bg-surface-75 px-3.5 py-2.5 text-start transition-colors first:rounded-t-[var(--radius)] last:rounded-b-[var(--radius)] pointer-coarse:min-h-11',
        checked
          ? 'z-[1] border-border-control bg-panel2/80 text-ink'
          : 'hover:z-[1] hover:border-border-control hover:bg-panel2/50',
        'has-[:focus-visible]:z-[2] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/70 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-bg',
        isDisabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        type="radio"
        name={ctx?.name}
        value={value}
        checked={checked}
        disabled={isDisabled}
        onChange={() => ctx?.onChange(value)}
        className="sr-only"
      />
      {showIndicator ? (
        <span
          aria-hidden="true"
          className={cn(
            'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors',
            checked ? 'border-accent bg-accent/15' : 'border-border-control bg-panel',
          )}
        >
          {checked ? <span className="size-2 rounded-full bg-accent" /> : null}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'text-xs font-medium leading-snug transition-colors',
            checked ? 'text-ink' : 'text-ink2 group-hover:text-ink',
          )}
        >
          {label}
        </span>
        {description ? <span className="text-xs leading-snug text-ink3">{description}</span> : null}
        {children}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
    </label>
  );
}

/** Responsive grid of selectable visual option tiles (Supabase Studio `RadioGroupCard`). */
export function RadioGroupCard({
  name,
  value,
  onValueChange,
  disabled = false,
  className,
  children,
  ...aria
}: RadioGroupProps) {
  const autoName = useId();
  return (
    <RadioCtx.Provider value={{ name: name ?? autoName, value, onChange: onValueChange, disabled }}>
      <div
        role="radiogroup"
        data-slot="radio-group-card"
        className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', className)}
        {...aria}
      >
        {children}
      </div>
    </RadioCtx.Provider>
  );
}

export interface RadioGroupCardItemProps {
  readonly value: string;
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly preview?: ReactNode;
  readonly showIndicator?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

export function RadioGroupCardItem({
  value,
  label,
  description,
  preview,
  showIndicator = true,
  disabled = false,
  className,
}: RadioGroupCardItemProps) {
  const ctx = useContext(RadioCtx);
  const checked = ctx?.value === value;
  const isDisabled = disabled || Boolean(ctx?.disabled);
  return (
    <label
      data-state={checked ? 'checked' : 'unchecked'}
      className={cn(
        focusRing,
        'group relative flex min-w-0 cursor-pointer flex-col gap-2 rounded-[var(--card-radius,var(--radius))] border p-2.5 text-start transition-[border-color,background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100 pointer-coarse:min-h-11',
        checked
          ? 'border-accent bg-accent/8 text-ink shadow-[var(--card-shadow,none)]'
          : 'border-edge bg-panel shadow-[var(--card-shadow,none)] hover:border-border-control-hover hover:bg-surface-75 hover:shadow-[var(--card-shadow-hover,none)]',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/70 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-bg',
        isDisabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        type="radio"
        name={ctx?.name}
        value={value}
        checked={checked}
        disabled={isDisabled}
        onChange={() => ctx?.onChange(value)}
        className="sr-only"
      />
      {preview ? <div className="w-full overflow-hidden rounded-[4px]">{preview}</div> : null}
      <div className="flex min-w-0 items-start gap-2">
        {showIndicator ? (
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-full border transition-colors',
              checked ? 'border-accent bg-accent/15' : 'border-border-control bg-panel',
            )}
          >
            {checked ? <span className="size-1.5 rounded-full bg-accent" /> : null}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-xs font-medium leading-tight',
              checked ? 'text-ink' : 'text-ink2 group-hover:text-ink',
            )}
          >
            {label}
          </span>
          {description ? (
            <span className="mt-0.5 block text-[12px] leading-snug text-ink3">{description}</span>
          ) : null}
        </span>
      </div>
    </label>
  );
}

/* ── Supabase Hairline Card & CollapsibleCardSection ── */

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'min-w-0 overflow-hidden rounded-[var(--card-radius,var(--radius))] border border-border-default bg-surface-100 text-ink shadow-[var(--card-shadow,none)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex flex-col gap-1 border-b border-border-muted px-4 py-3', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      data-slot="card-title"
      className={cn('m-0 text-sm font-medium leading-snug text-ink', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="card-description"
      className={cn('m-0 text-xs leading-relaxed text-foreground-light', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card-content" className={cn('min-w-0 p-4', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-border-muted bg-surface-75 px-4 py-2.5',
        className,
      )}
      {...props}
    />
  );
}

export interface CollapsibleCardSectionProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly defaultOpen?: boolean | undefined;
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly badge?: ReactNode;
}

/** Supabase `CollapsibleCardSection`: bordered card with collapsible disclosure header. */
export function CollapsibleCardSection({
  title,
  description,
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  badge,
  className,
  children,
  ...props
}: CollapsibleCardSectionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const contentId = useId();

  function toggle() {
    const next = !isOpen;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  return (
    <Card
      data-slot="collapsible-card-section"
      data-open={isOpen ? 'true' : 'false'}
      className={className}
      {...props}
    >
      <button
        tabIndex={0}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? contentId : undefined}
        onClick={toggle}
        className={cn(
          focusRing,
          'flex w-full items-center justify-between gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-200/60',
          isOpen && 'border-b border-border-muted',
        )}
      >
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-ink">{title}</span>
            {badge}
          </span>
          {description ? (
            <span className="block text-xs text-foreground-light">{description}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-foreground-lighter transition-transform duration-150',
            isOpen && 'rotate-180',
          )}
        />
      </button>
      {isOpen ? (
        <div id={contentId} className="min-w-0 p-4">
          {children}
        </div>
      ) : null}
    </Card>
  );
}

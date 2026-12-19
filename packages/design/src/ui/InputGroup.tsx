/**
 * `InputGroup` — one bordered control that joins an input with prefix/suffix
 * addons (icons, text, keyboard hints, or small buttons). The group owns the
 * border, hover, focus ring (`:focus-within` the control), invalid, and
 * disabled chrome; the inner `InputGroupInput` is borderless. Clicking an
 * addon (outside its buttons) focuses the input.
 *
 * ```tsx
 * <InputGroup>
 *   <InputGroupAddon><Search aria-hidden /></InputGroupAddon>
 *   <InputGroupInput aria-label="Search" placeholder="Search…" />
 *   <InputGroupAddon align="inline-end">
 *     <InputGroupButton aria-label="Clear" icon={<X />} />
 *   </InputGroupAddon>
 * </InputGroup>
 * ```
 *
 * Adapted from Supabase packages/ui/src/components/shadcn/ui/input-group.tsx (Apache-2.0).
 */
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { Button, type ButtonProps } from './formControls';
import { nodeText, RADIUS_CTRL } from './typography';

const CONTROL = '[data-slot=input-group-control]';

export interface InputGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Dims addons and marks the group; pass `disabled` to the input itself too. */
  readonly disabled?: boolean | undefined;
}

export const InputGroup = forwardRef<HTMLDivElement, InputGroupProps>(function InputGroup(
  { className, disabled, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      role="group"
      data-slot="input-group"
      data-disabled={disabled ? 'true' : undefined}
      className={cn(
        'group/input-group relative flex min-w-0 w-full items-center border border-border-control bg-field text-ink transition-[border-color,box-shadow]',
        RADIUS_CTRL,
        'hover:border-border-control-hover',
        // Focus: the group draws the ring while its control has focus. Class
        // names stay literal so Tailwind's scanner can see them.
        'has-[[data-slot=input-group-control]:focus]:border-accent has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-accent/40',
        // Invalid: any slotted control with aria-invalid=true.
        'has-[[data-slot][aria-invalid=true]]:border-bad has-[[data-slot][aria-invalid=true]]:hover:border-bad has-[[data-slot][aria-invalid=true]]:ring-bad/30',
        // Disabled.
        'has-[[data-slot=input-group-control]:disabled]:cursor-not-allowed has-[[data-slot=input-group-control]:disabled]:opacity-60 has-[[data-slot=input-group-control]:disabled]:hover:border-border-control',
        'data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-60',
        className,
      )}
      {...props}
    />
  );
});

export type InputGroupAddonAlign = 'inline-start' | 'inline-end';

export interface InputGroupAddonProps extends HTMLAttributes<HTMLDivElement> {
  readonly align?: InputGroupAddonAlign | undefined;
}

export const InputGroupAddon = forwardRef<HTMLDivElement, InputGroupAddonProps>(
  function InputGroupAddon({ className, align = 'inline-start', onClick, ...props }, ref) {
    const handleClick = (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      if ((event.target as HTMLElement).closest('button, a, input, select, textarea')) return;
      event.currentTarget.parentElement?.querySelector<HTMLElement>(CONTROL)?.focus();
    };
    return (
      // Pointer convenience only: the input stays the keyboard target.
      <div
        ref={ref}
        data-slot="input-group-addon"
        data-align={align}
        onClick={handleClick}
        className={cn(
          'flex h-auto shrink-0 cursor-text select-none items-center justify-center gap-1.5 text-xs text-ink3',
          "[&>svg:not([class*='size-'])]:size-3.5 [&_svg]:shrink-0",
          'group-data-[disabled=true]/input-group:opacity-60',
          align === 'inline-start'
            ? 'order-first ps-2.5 has-[>button]:ps-1'
            : 'order-last pe-2.5 has-[>button]:pe-1',
          className,
        )}
        {...props}
      />
    );
  },
);

export const InputGroupText = forwardRef<HTMLSpanElement, HTMLAttributes<HTMLSpanElement>>(
  function InputGroupText({ className, ...props }, ref) {
    return (
      <span
        ref={ref}
        data-slot="input-group-text"
        className={cn(
          nodeText.sm,
          "flex items-center gap-1.5 whitespace-nowrap text-ink3 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5",
          className,
        )}
        {...props}
      />
    );
  },
);

export type InputGroupInputProps = InputHTMLAttributes<HTMLInputElement>;

/** The group's borderless input; `ref` reaches the `<input>`. */
export const InputGroupInput = forwardRef<HTMLInputElement, InputGroupInputProps>(
  function InputGroupInput({ className, id, ...props }, ref) {
    const fallbackId = useId();
    return (
      <input
        ref={ref}
        id={id ?? fallbackId}
        data-slot="input-group-control"
        className={cn(
          nodeText.sm,
          'shared-input min-w-0 flex-1 border-0 bg-transparent px-2.5 py-1.5 text-ink outline-none placeholder:text-ink3 disabled:cursor-not-allowed',
          RADIUS_CTRL,
          className,
        )}
        {...props}
      />
    );
  },
);

export interface InputGroupButtonProps extends Omit<ButtonProps, 'size' | 'asChild'> {
  readonly size?: 'xs' | 'sm' | 'icon' | undefined;
  /** Leading icon; an icon-only button must carry an `aria-label`. */
  readonly icon?: ReactNode;
}

/** A compact in-field action (copy, clear, reveal, submit). `ref` reaches the `<button>`. */
export const InputGroupButton = forwardRef<HTMLButtonElement, InputGroupButtonProps>(
  function InputGroupButton(
    { className, variant = 'quiet', size = 'xs', icon, children, ...props },
    ref,
  ) {
    const iconOnly = Boolean(icon) && (children === undefined || children === null);
    return (
      <Button
        ref={ref}
        variant={variant}
        size={iconOnly ? 'icon' : size}
        className={cn(
          'shrink-0 [&_svg]:size-3.5',
          iconOnly ? 'size-6 p-0 pointer-coarse:size-9' : 'h-6',
          className,
        )}
        {...props}
      >
        {icon}
        {children}
      </Button>
    );
  },
);

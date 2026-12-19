/**
 * CrossfadeIcon — two icons stacked in one fixed-size box that swap by a
 * crossfade plus scale (motion-safe only; reduced motion swaps instantly).
 * Pick the visible one with `show: 'a' | 'b'` or the boolean `active`
 * (`true` shows `b`). Icons may be elements or icon components (e.g. lucide).
 * Decorative by default; pass `label` for `role="img"` + `aria-label`.
 *
 * Adapted from Supabase packages/ui/src/components/CrossfadeIcon/CrossfadeIcon.tsx (Apache-2.0).
 */
import {
  createElement,
  forwardRef,
  isValidElement,
  type ComponentType,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';

/** Props an icon component (e.g. a lucide icon) receives from `CrossfadeIcon`. */
export type CrossfadeIconComponent = ComponentType<{
  size?: number | string;
  className?: string;
  'aria-hidden'?: boolean | 'true';
}>;

export type CrossfadeIconSource = ReactNode | CrossfadeIconComponent;

export interface CrossfadeIconProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The icon shown when `show="a"` / `active={false}`. */
  readonly a: CrossfadeIconSource;
  /** The icon shown when `show="b"` / `active={true}`. */
  readonly b: CrossfadeIconSource;
  /** Which icon is visible. Takes precedence over `active`. */
  readonly show?: 'a' | 'b' | undefined;
  /** Boolean shorthand: `true` shows `b`. */
  readonly active?: boolean | undefined;
  /** Box size in px (icon components receive it as `size`). Defaults to 14. */
  readonly size?: number | undefined;
  /** Accessible name; without it the icon is decorative. */
  readonly label?: string | undefined;
}

function isComponent(source: CrossfadeIconSource): source is CrossfadeIconComponent {
  if (typeof source === 'function') return true;
  return (
    typeof source === 'object' &&
    source !== null &&
    !isValidElement(source) &&
    !Array.isArray(source) &&
    '$$typeof' in source
  );
}

function renderSource(source: CrossfadeIconSource, size: number): ReactNode {
  if (isComponent(source)) return createElement(source, { size, 'aria-hidden': true });
  return source as ReactNode;
}

const LAYER =
  'crossfade-icon__layer absolute inset-0 flex items-center justify-center motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-reduce:transition-none';

export const CrossfadeIcon = forwardRef<HTMLSpanElement, CrossfadeIconProps>(function CrossfadeIcon(
  { a, b, show, active, size = 14, label, className, style, ...rest },
  ref,
) {
  const visible: 'a' | 'b' = show ?? (active ? 'b' : 'a');
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true } as const);
  const layer = (which: 'a' | 'b', source: CrossfadeIconSource) => {
    const shown = visible === which;
    return (
      <span
        data-icon={which}
        data-state={shown ? 'visible' : 'hidden'}
        aria-hidden="true"
        className={cn(LAYER, shown ? 'scale-100 opacity-100' : 'scale-50 opacity-0')}
      >
        {renderSource(source, size)}
      </span>
    );
  };
  return (
    <span
      ref={ref}
      {...rest}
      {...a11y}
      data-show={visible}
      className={cn('crossfade-icon relative inline-block shrink-0', className)}
      style={{ width: size, height: size, ...style }}
    >
      {layer('a', a)}
      {layer('b', b)}
    </span>
  );
});
CrossfadeIcon.displayName = 'CrossfadeIcon';

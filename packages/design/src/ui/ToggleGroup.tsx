/**
 * Segmented control. `ToggleGroup type="single"` is a radio group (roving
 * tabindex, arrow / Home / End keys move and select) with a sliding selected
 * pill measured by `useTabIndicator`; `type="multiple"` is a row of
 * independent `aria-pressed` toggle buttons.
 *
 * Adapted from Supabase packages/ui/src/components/shadcn/ui/toggle-group.tsx,
 * packages/ui/src/components/shadcn/ui/useTabIndicator.ts and
 * apps/studio/components/ui/TwoOptionToggle.tsx (Apache-2.0).
 */
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from './cn';
import { focusRing, RADIUS_CTRL } from './typography';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const ITEM_SELECTOR = '[data-indicator-key]';

export interface TabIndicator {
  /** Inline style for an absolutely positioned pill (`left: 0`). */
  readonly style: CSSProperties;
  /** False until the active element has been measured (or when there is none). */
  readonly visible: boolean;
  /** False for the first placement, so the pill appears in place instead of sliding in. */
  readonly animate: boolean;
}

interface Measure {
  readonly offset: number;
  readonly width: number;
}

/**
 * Measures the child of `containerRef` whose `data-indicator-key` equals
 * `activeKey` and returns a style that places a pill under it. Re-measures on
 * resize (ResizeObserver when available, otherwise window resize).
 */
export function useTabIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string | null | undefined,
): TabIndicator {
  const [box, setBox] = useState<Measure | null>(null);
  const [animate, setAnimate] = useState(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container || activeKey == null) {
      setBox(null);
      return;
    }
    const items = Array.from(container.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
    const el = items.find((item) => item.getAttribute('data-indicator-key') === activeKey);
    if (!el) {
      setBox(null);
      return;
    }
    const next = { offset: el.offsetLeft, width: el.offsetWidth };
    setBox((prev) =>
      prev && prev.offset === next.offset && prev.width === next.width ? prev : next,
    );
  }, [containerRef, activeKey]);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measure());
      ro.observe(container);
      container.querySelectorAll(ITEM_SELECTOR).forEach((el) => ro.observe(el));
      return () => ro.disconnect();
    }
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [containerRef, measure]);

  const visible = box !== null && box.width > 0;
  useEffect(() => {
    if (!visible || animate) return undefined;
    if (typeof requestAnimationFrame !== 'function') {
      setAnimate(true);
      return undefined;
    }
    const raf = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(raf);
  }, [visible, animate]);

  return {
    style:
      box !== null && visible
        ? { width: box.width, transform: `translateX(${box.offset}px)` }
        : { opacity: 0 },
    visible,
    animate: visible && animate,
  };
}

type ToggleGroupSize = 'sm' | 'md';

interface ToggleGroupContextValue {
  readonly type: 'single' | 'multiple';
  readonly size: ToggleGroupSize;
  readonly disabled: boolean;
  readonly isSelected: (value: string) => boolean;
  readonly select: (value: string) => void;
  readonly tabStop: string | null;
  readonly indicatorVisible: boolean;
}

const ToggleGroupContext = createContext<ToggleGroupContextValue | null>(null);

interface ToggleGroupBaseProps {
  readonly 'aria-label': string;
  readonly size?: ToggleGroupSize | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
  readonly id?: string | undefined;
}

export interface ToggleGroupSingleProps extends ToggleGroupBaseProps {
  readonly type: 'single';
  readonly value: string | null;
  readonly onValueChange: (value: string) => void;
}

export interface ToggleGroupMultipleProps extends ToggleGroupBaseProps {
  readonly type: 'multiple';
  readonly value: readonly string[];
  readonly onValueChange: (value: string[]) => void;
}

export type ToggleGroupProps = ToggleGroupSingleProps | ToggleGroupMultipleProps;

function enabledItems(container: HTMLElement | null): HTMLButtonElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLButtonElement>(ITEM_SELECTOR)).filter(
    (el) => !el.disabled,
  );
}

/** Segmented control: radio group in `single` mode, pressed toggles in `multiple` mode. */
export const ToggleGroup = forwardRef<HTMLDivElement, ToggleGroupProps>(
  function ToggleGroup(props, forwardedRef) {
    const { size = 'md', disabled = false, className, children, id } = props;
    const containerRef = useRef<HTMLDivElement | null>(null);
    const single = props.type === 'single';
    const selectedSingle = single ? props.value : null;
    const indicator = useTabIndicator(containerRef, selectedSingle);

    // Roving tab stop: the selected enabled item, else the first enabled item.
    const [tabStop, setTabStop] = useState<string | null>(selectedSingle);
    useIsoLayoutEffect(() => {
      if (!single) return;
      const values = enabledItems(containerRef.current).map((el) => el.dataset['value'] ?? '');
      const next =
        selectedSingle !== null && values.includes(selectedSingle)
          ? selectedSingle
          : (values[0] ?? null);
      setTabStop((prev) => (prev === next ? prev : next));
    });

    const isSelected = (value: string) =>
      props.type === 'single' ? props.value === value : props.value.includes(value);

    const select = (value: string) => {
      if (props.type === 'single') {
        if (props.value !== value) props.onValueChange(value);
        return;
      }
      props.onValueChange(
        props.value.includes(value)
          ? props.value.filter((v) => v !== value)
          : [...props.value, value],
      );
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (!single) return;
      const items = enabledItems(containerRef.current);
      const current = items.findIndex((el) => el === event.target);
      if (current === -1 || items.length === 0) return;
      const rtl = containerRef.current
        ? getComputedStyle(containerRef.current).direction === 'rtl'
        : false;
      let next: number;
      switch (event.key) {
        case 'ArrowDown':
          next = current + 1;
          break;
        case 'ArrowUp':
          next = current - 1;
          break;
        case 'ArrowRight':
          next = rtl ? current - 1 : current + 1;
          break;
        case 'ArrowLeft':
          next = rtl ? current + 1 : current - 1;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = items.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      const target = items[(next + items.length) % items.length];
      if (!target) return;
      target.focus();
      select(target.dataset['value'] ?? '');
    };

    return (
      <div
        ref={(node) => {
          containerRef.current = node;
          if (typeof forwardedRef === 'function') forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        id={id}
        role={single ? 'radiogroup' : 'group'}
        aria-label={props['aria-label']}
        aria-disabled={disabled || undefined}
        data-slot="toggle-group"
        data-type={props.type}
        onKeyDown={onKeyDown}
        className={cn(
          'relative inline-flex items-center gap-0.5 border border-border-default bg-field p-0.5',
          RADIUS_CTRL,
          className,
        )}
      >
        {single ? (
          <span
            aria-hidden="true"
            data-slot="toggle-group-indicator"
            style={indicator.style}
            className={cn(
              // Physical `left-0` pairs with `el.offsetLeft` inside `useTabIndicator` for both LTR and RTL.
              'pointer-events-none absolute inset-y-0.5 left-0 rounded-[max(0px,calc(var(--radius)-2px))] border border-border-control bg-surface-100 shadow-theme-xs',
              indicator.animate &&
                'motion-safe:transition-[transform,width] motion-safe:duration-150 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)]',
            )}
          />
        ) : null}
        <ToggleGroupContext.Provider
          value={{
            type: props.type,
            size,
            disabled,
            isSelected,
            select,
            tabStop,
            indicatorVisible: indicator.visible,
          }}
        >
          {children}
        </ToggleGroupContext.Provider>
      </div>
    );
  },
);

const ITEM_SIZE: Readonly<Record<ToggleGroupSize, string>> = {
  sm: 'h-[26px] px-2 text-[12px]',
  md: 'h-[30px] px-2.5 text-[13px]',
};

export interface ToggleGroupItemProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'value' | 'type' | 'role'
> {
  readonly value: string;
  readonly icon?: ReactNode;
  readonly disabled?: boolean | undefined;
}

/** One option of a `ToggleGroup`. Give icon-only items an `aria-label`. */
export const ToggleGroupItem = forwardRef<HTMLButtonElement, ToggleGroupItemProps>(
  function ToggleGroupItem(
    { value, icon, disabled: ownDisabled = false, children, className, onClick, ...rest },
    ref,
  ) {
    const ctx = useContext(ToggleGroupContext);
    if (!ctx) throw new Error('ToggleGroupItem must be rendered inside a ToggleGroup');
    const disabled = ctx.disabled || ownDisabled;
    const selected = ctx.isSelected(value);
    const single = ctx.type === 'single';
    const drawOwnBackground = selected && !(single && ctx.indicatorVisible);
    return (
      <button
        {...rest}
        ref={ref}
        type="button"
        role={single ? 'radio' : undefined}
        aria-checked={single ? selected : undefined}
        aria-pressed={single ? undefined : selected}
        data-indicator-key={value}
        data-value={value}
        data-state={selected ? 'on' : 'off'}
        tabIndex={single ? (ctx.tabStop === value ? 0 : -1) : rest.tabIndex}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented && !disabled) ctx.select(value);
        }}
        className={cn(
          focusRing,
          'relative z-[1] inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[max(0px,calc(var(--radius)-2px))] border border-transparent font-medium motion-safe:transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-40',
          ITEM_SIZE[ctx.size],
          selected ? 'text-ink' : 'text-ink3 hover:text-ink',
          drawOwnBackground && 'border-border-control bg-surface-100 shadow-theme-xs',
          className,
        )}
      >
        {icon ? (
          <span aria-hidden="true" className="inline-flex shrink-0 [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        {children}
      </button>
    );
  },
);

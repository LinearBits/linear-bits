import { useId, useState, type ReactNode } from 'react';
import { cn } from './cn';
import { TONE_CHIP, type UiTone } from './tone';
import { focusRing } from './typography';

export interface HoverStackItem {
  readonly id: string;
  readonly label: string;
  /** Compact label when collapsed in the stack (defaults to `label`). */
  readonly shortLabel?: string | undefined;
  readonly tone?: UiTone | undefined;
  /** Optional CSS color swatch dot rendered inside the chip (e.g. garment color). */
  readonly swatch?: string | undefined;
  readonly meta?: string | undefined;
  readonly icon?: ReactNode;
  readonly onClick?: (() => void) | undefined;
}

export interface HoverStackProps {
  readonly items: readonly HoverStackItem[];
  /** Accessible group name (e.g. "Assigned roles", "Product variants"). */
  readonly label: string;
  /** Maximum pills visible before collapsing the rest into a `+N` stack badge. */
  readonly maxCollapsed?: number | undefined;
  /** Optional title shown at the top of the hover-expanded popover tray. */
  readonly trayTitle?: string | undefined;
  /** Align the expanded popover tray to the start or end edge. */
  readonly align?: 'start' | 'end' | undefined;
  /** Fallback text when `items` is empty. */
  readonly empty?: ReactNode;
  readonly className?: string | undefined;
}

const PILL_TONE: Record<UiTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  accent: TONE_CHIP.accent,
  good: TONE_CHIP.good,
  warn: TONE_CHIP.warn,
  bad: TONE_CHIP.bad,
  muted: 'border-edge bg-panel text-ink3',
};

function StackChip({
  item,
  compact,
  stacked,
  interactive,
}: {
  readonly item: HoverStackItem;
  readonly compact: boolean;
  readonly stacked: boolean;
  readonly interactive: boolean;
}) {
  const tone = item.tone ?? 'default';
  const text = compact && item.shortLabel ? item.shortLabel : item.label;
  const cls = cn(
    'inline-flex max-w-[11rem] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-tight whitespace-nowrap ring-2 ring-panel',
    'transition-[margin,transform,box-shadow] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
    PILL_TONE[tone],
    stacked && '-ms-1.5 group-hover/hstack:ms-0 group-focus-within/hstack:ms-0',
    interactive && focusRing,
    interactive && 'cursor-pointer hover:brightness-95 active:scale-[0.97]',
  );

  const inner = (
    <>
      {item.swatch ? (
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full border border-ink/20"
          style={{ backgroundColor: item.swatch }}
        />
      ) : item.icon ? (
        <span aria-hidden="true" className="shrink-0">
          {item.icon}
        </span>
      ) : null}
      <span className="truncate">{text}</span>
      {!compact && item.meta ? (
        <span className="shrink-0 font-mono text-[12px] opacity-75 tabular-nums">{item.meta}</span>
      ) : null}
    </>
  );

  if (interactive && item.onClick) {
    return (
      <button tabIndex={0} type="button" onClick={item.onClick} className={cls}>
        {inner}
      </button>
    );
  }
  return <span className={cls}>{inner}</span>;
}

/**
 * Compact stacked pill group for similar items (roles, variants, colors, tags,
 * related shortcuts). Stays dense by default and fans out smoothly on hover,
 * keyboard focus-within, or tap—revealing overflow items in a hover-bridged tray
 * without shifting surrounding table rows.
 */
export function HoverStack({
  items,
  label,
  maxCollapsed = 3,
  trayTitle,
  align = 'start',
  empty = null,
  className,
}: HoverStackProps) {
  const trayId = useId();
  const [pinnedOpen, setPinnedOpen] = useState(false);

  if (items.length === 0) return empty;

  const visible = items.slice(0, maxCollapsed);
  const overflowCount = Math.max(0, items.length - visible.length);
  const hasTray = overflowCount > 0 || items.some((i) => Boolean(i.meta || i.shortLabel));

  return (
    <div
      role="group"
      aria-label={label}
      data-slot="hover-stack"
      data-expanded={pinnedOpen ? 'true' : undefined}
      onMouseLeave={() => {
        if (pinnedOpen) setPinnedOpen(false);
      }}
      className={cn(
        'group/hstack relative inline-flex max-w-full items-center align-middle',
        className,
      )}
    >
      <div className="inline-flex items-center gap-0.5 transition-[gap] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/hstack:gap-1 group-focus-within/hstack:gap-1 motion-reduce:transition-none">
        {visible.map((item, idx) => (
          <StackChip
            key={item.id}
            item={item}
            compact
            stacked={idx > 0}
            interactive={Boolean(item.onClick && !hasTray)}
          />
        ))}
        {overflowCount > 0 ? (
          <button
            tabIndex={0}
            type="button"
            aria-expanded={pinnedOpen}
            aria-controls={trayId}
            aria-label={`Show all ${items.length} ${label.toLowerCase()}`}
            onClick={(event) => {
              event.stopPropagation();
              setPinnedOpen((prev) => !prev);
            }}
            className={cn(
              focusRing,
              '-ms-1.5 inline-flex items-center rounded-full border border-border-default bg-panel2 px-2 py-0.5 font-mono text-[12px] font-semibold leading-tight text-ink2 tabular-nums ring-2 ring-panel',
              'transition-[margin,background-color,color,transform] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
              'group-hover/hstack:ms-0 group-focus-within/hstack:ms-0 hover:border-border-brand hover:bg-accent/12 hover:text-ink active:scale-[0.97]',
            )}
          >
            +{overflowCount}
          </button>
        ) : null}
      </div>

      {hasTray ? (
        <div
          id={trayId}
          role="region"
          aria-label={trayTitle ?? label}
          className={cn(
            'pointer-events-none absolute top-full z-40 pt-1.5 opacity-0',
            align === 'end' ? 'end-0 origin-top-right' : 'start-0 origin-top-left',
            'scale-[0.97] transition-[opacity,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
            'group-hover/hstack:pointer-events-auto group-hover/hstack:scale-100 group-hover/hstack:opacity-100',
            'group-focus-within/hstack:pointer-events-auto group-focus-within/hstack:scale-100 group-focus-within/hstack:opacity-100',
            pinnedOpen && 'pointer-events-auto scale-100 opacity-100',
          )}
        >
          <div className="min-w-[13rem] max-w-[22rem] rounded-[var(--radius)] border border-edge bg-panel p-2 shadow-lg">
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-edge/60 pb-1">
              <span className="text-[12px] font-semibold text-ink">{trayTitle ?? label}</span>
              <span className="font-mono text-[12px] text-ink3 tabular-nums">{items.length}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {items.map((item) => (
                <StackChip
                  key={item.id}
                  item={item}
                  compact={false}
                  stacked={false}
                  interactive={Boolean(item.onClick)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

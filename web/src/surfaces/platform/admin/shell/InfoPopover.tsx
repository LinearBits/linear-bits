import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronRightIcon, EyeIcon, EyeOffIcon, type LucideIcon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { cn } from '@linearbits/shared/ui/cn';
import { Popover } from '@admin/shell/overlays';

/**
 * What a tab, a module or a card is for — kept out of the layout and shown on
 * demand behind an eye button, so explanatory copy never pushes the working
 * surface down the page.
 */
export type AdminInfo = {
  title?: ReactNode;
  /** One or two sentences: what this shows and why it exists. */
  summary: ReactNode;
  /** What an operator can do here, one action per line. */
  points?: readonly ReactNode[];
  /** Where the numbers come from, which grant it needs, caveats. */
  note?: ReactNode;
  /** Other views worth knowing about, shown as a collapsed list. */
  related?: readonly { label: ReactNode; summary: ReactNode; active?: boolean }[];
};

function AdminInfoBody({ info, icon: Icon }: { info: AdminInfo; icon?: LucideIcon }) {
  const [showRelated, setShowRelated] = useState(false);
  const relatedId = useId();
  return (
    <div className="w-[min(92vw,22rem)] p-1.5 text-xs leading-5 text-ink2">
      {info.title ? (
        <p className="mb-1 flex items-center gap-1.5 text-[13px] font-bold text-ink">
          {Icon ? <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> : null}
          {info.title}
        </p>
      ) : null}
      <div className="text-ink2">{info.summary}</div>
      {info.points && info.points.length > 0 ? (
        <>
          <p className="mb-1 mt-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink3">
            What you can do here
          </p>
          <ul className="space-y-1">
            {info.points.map((point, index) => (
              <li key={index} className="flex gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[color:color-mix(in_srgb,var(--accent)_70%,transparent)]"
                />
                <span className="min-w-0">{point}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {info.note ? (
        <p className="mt-2.5 rounded-md border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-2 py-1.5 text-[11px] leading-4 text-ink3">
          {info.note}
        </p>
      ) : null}
      {info.related && info.related.length > 0 ? (
        <div className="mt-2.5 border-t border-edge pt-2">
          <button
            tabIndex={0}
            type="button"
            aria-expanded={showRelated}
            aria-controls={relatedId}
            onClick={() => setShowRelated((value) => !value)}
            className="inline-flex items-center gap-1 rounded text-[11px] font-semibold text-ink3 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
          >
            <ChevronRightIcon
              className={cn('h-3 w-3 transition-transform', showRelated && 'rotate-90')}
              aria-hidden="true"
            />
            {showRelated ? 'Hide the other views' : `Show the other views (${info.related.length})`}
          </button>
          {showRelated ? (
            <ul id={relatedId} className="mt-1.5 space-y-1.5">
              {info.related.map((item, index) => (
                <li
                  key={index}
                  className={cn(
                    'rounded-md px-2 py-1',
                    item.active
                      ? 'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                      : 'bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)]',
                  )}
                >
                  <p className="text-[11px] font-semibold text-ink">{item.label}</p>
                  <p className="text-[11px] leading-4 text-ink3">{item.summary}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The eye button. Opens a popover below its anchor (flipping up only when the
 * viewport has no room) and closes on Escape, outside click or a second press.
 */
export function InfoButton({
  info,
  label,
  icon,
  align = 'start',
  className,
}: {
  info: AdminInfo;
  /** Accessible name, e.g. "About the Refunds tab". */
  label: string;
  icon?: LucideIcon;
  align?: 'start' | 'end';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const Glyph = open ? EyeOffIcon : EyeIcon;
  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'admin-info-button grid size-7 shrink-0 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:size-9 max-sm:size-8',
          open && 'bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent',
          className,
        )}
      >
        <Glyph className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        label={label}
        align={align}
        className="admin-info-popover"
      >
        <AdminInfoBody info={info} {...(icon ? { icon } : {})} />
      </Popover>
    </>
  );
}

/**
 * Show-on-click for secondary content — long help, raw payloads, advanced
 * filters. Collapsed by default so the working surface comes first.
 */
export function AdminDisclosure({
  summary,
  children,
  defaultOpen = false,
  className,
}: {
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const regionId = useId();
  return (
    <div className={cn('admin-disclosure', className)}>
      <button
        tabIndex={0}
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-7 items-center gap-1 rounded-md px-1 text-[11px] font-semibold text-ink3 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
      >
        <ChevronRightIcon
          className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90')}
          aria-hidden="true"
        />
        {summary}
      </button>
      {open ? (
        <div id={regionId} className="mt-1.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Collapsed-by-default JSON payload disclosure backed by `@linearbits/design` `CodeBlock`. */
export function AdminJsonDisclosure({
  summary = 'Raw record (JSON)',
  value,
  maxHeightClass = 'max-h-72',
}: {
  summary?: ReactNode;
  value: unknown;
  maxHeightClass?: string;
}) {
  const code = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return (
    <AdminDisclosure summary={summary}>
      <CodeBlock
        code={code}
        language="json"
        preClassName={`${maxHeightClass} overflow-auto p-2 text-[10px] leading-4`}
      />
    </AdminDisclosure>
  );
}

import { useEffect, useId, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { PanelRightCloseIcon, PanelRightOpenIcon, type LucideIcon } from 'lucide-react';
import { chromeText, cn, focusRing, RADIUS_CTRL } from './base';
import { useScreenPref } from './pagePrefs';
import { usePageKeys } from './pageKeys';
import { PanelBoundary } from './PanelBoundary';
import type { DataAttributes } from './PageKitSection';

export interface ViewToggleOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon: LucideIcon;
}

/** Icon segments for switching a screen's view (list, grid, board…). */
export function ViewToggle<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  readonly label: string;
  readonly options: readonly ViewToggleOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly className?: string | undefined;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'erp-view-toggle inline-flex items-center gap-0.5 rounded-[var(--radius)] border border-edge bg-panel2 p-0.5',
        className,
      )}
    >
      {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => {
        const active = optionValue === value;
        return (
          <button
            tabIndex={0}
            key={optionValue}
            type="button"
            aria-pressed={active}
            title={optionLabel}
            onClick={() => onChange(optionValue)}
            className={cn(
              focusRing,
              'grid size-7 place-items-center rounded-[calc(var(--radius)-2px)] transition-colors motion-reduce:transition-none pointer-coarse:size-8',
              active ? 'bg-panel text-ink shadow-sm' : 'text-ink3 hover:bg-panel hover:text-ink',
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span className="sr-only">{optionLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * An on/off switch with its label (and an optional hint) beside it. Clicking
 * the label toggles it too. Without a hint the label and switch sit on one
 * centred line, ready for toolbars and section actions.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  busy = false,
  accessibleLabel,
  className,
  id,
  ref,
  ...dataAttributes
}: DataAttributes & {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly disabled?: boolean | undefined;
  /** The change is being saved: the switch waits (aria-busy) and ignores clicks. */
  readonly busy?: boolean | undefined;
  /** The accessible name when the visible label carries extras (a "Beta" chip). */
  readonly accessibleLabel?: string | undefined;
  readonly className?: string | undefined;
  /** DOM id of the switch button. */
  readonly id?: string | undefined;
  /** The switch button, to hand focus back to it after an action. */
  readonly ref?: Ref<HTMLButtonElement> | undefined;
}) {
  const labelId = useId();
  const hintId = useId();
  const ownId = useId();
  const switchId = id ?? ownId;
  const inert = disabled || busy;
  // While busy the switch keeps focus (aria-disabled, not disabled) so a
  // keyboard user is not dropped to the page when the save starts.
  return (
    <div
      {...dataAttributes}
      className={cn(
        'erp-switch-row flex justify-between gap-3',
        hint ? 'items-start' : 'items-center',
        className,
      )}
    >
      <span className="min-w-0">
        <label
          id={labelId}
          htmlFor={switchId}
          className={cn(chromeText.sm, 'block text-ink', !inert && 'cursor-pointer')}
        >
          {label}
        </label>
        {hint && (
          <span id={hintId} className={cn(chromeText.xs, 'block text-ink3')}>
            {hint}
          </span>
        )}
      </span>
      <button
        tabIndex={disabled ? -1 : 0}
        ref={ref}
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={accessibleLabel}
        aria-labelledby={accessibleLabel ? undefined : labelId}
        aria-describedby={hint ? hintId : undefined}
        aria-busy={busy || undefined}
        aria-disabled={busy && !disabled ? true : undefined}
        disabled={disabled}
        onClick={() => {
          if (!busy) onChange(!checked);
        }}
        className={cn(
          focusRing,
          'erp-switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
          hint && 'mt-0.5',
          busy && 'cursor-progress opacity-60',
          checked
            ? 'border-transparent bg-[var(--eh,var(--accent))]'
            : 'border-border-default bg-border-strong dark:bg-surface-200',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block size-3.5 rounded-full bg-gradient-to-b from-white to-neutral-100 shadow-sm ring-1 ring-black/10 transition-transform motion-reduce:transition-none',
            checked
              ? 'translate-x-4 rtl:-translate-x-4'
              : 'translate-x-0 rtl:translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

/**
 * A main area with an inspector beside it on wide screens (below it on narrow
 * ones). The viewer can hide the inspector; the choice is kept per screen.
 */
export function SplitView({
  children,
  inspector,
  inspectorTitle,
  inspectorWhat,
  inspectorActions,
  prefKey = 'inspector',
  scope,
  open: controlledOpen,
  onOpenChange,
  defaultOpen = true,
  width = '22rem',
  closeOnEscape = true,
  inspectorResetKeys,
  inspectorPrint = 'show',
  className,
}: {
  readonly children: ReactNode;
  readonly inspector: ReactNode;
  readonly inspectorTitle: string;
  /**
   * Names the inspector inside a sentence ("the preview"), for its failure
   * card "Could not show the preview."; without it the card reads
   * "<inspectorTitle> could not be shown."
   */
  readonly inspectorWhat?: string | undefined;
  /** Controls beside the hide button in the inspector header. */
  readonly inspectorActions?: ReactNode;
  readonly prefKey?: string | undefined;
  /** Shares the open state across screens (see `useScreenPref`). */
  readonly scope?: string | undefined;
  /** Controls the inspector from outside (a URL flag) instead of the remembered preference. */
  readonly open?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly defaultOpen?: boolean | undefined;
  /** Inspector width on wide screens (any CSS length). */
  readonly width?: string | undefined;
  /**
   * Escape hides the open inspector while focus is inside it or on no control
   * (never while typing, behind a dialog, or from the main area).
   */
  readonly closeOnEscape?: boolean | undefined;
  /** Retries a failed inspector when any of these changes (the selected record or day). */
  readonly inspectorResetKeys?: readonly unknown[] | undefined;
  /** `hide` keeps a screen-only inspector (a lookup, an index) off paper; the main area takes the width. */
  readonly inspectorPrint?: 'show' | 'hide' | undefined;
  readonly className?: string | undefined;
}) {
  const [rememberedOpen, setRememberedOpen] = useScreenPref<boolean>(
    prefKey,
    defaultOpen,
    scope ? { scope } : {},
  );
  const open = controlledOpen ?? rememberedOpen;
  const hideRef = useRef<HTMLButtonElement>(null);
  const showRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const moveFocus = useRef(false);
  const setOpen = (next: boolean) => {
    moveFocus.current = true;
    if (onOpenChange) onOpenChange(next);
    if (controlledOpen === undefined) setRememberedOpen(next);
  };
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (open ? hideRef : showRef).current?.focus();
  }, [open]);
  usePageKeys(
    {
      Escape: () => {
        // Escape from the main area or the navigation is theirs; only focus in
        // the inspector (which is about to go) or on no control hides it.
        const active = document.activeElement;
        if (active && active !== document.body && !asideRef.current?.contains(active)) return false;
        setOpen(false);
        return undefined;
      },
    },
    closeOnEscape && open,
  );
  const asideId = useId();
  return (
    <div
      data-open={open}
      className={cn('erp-split', className)}
      style={{ '--erp-split-w': width } as CSSProperties}
    >
      <div className="erp-split__main min-w-0">{children}</div>
      {open ? (
        <aside
          ref={asideRef}
          id={asideId}
          aria-label={inspectorTitle}
          data-print={inspectorPrint === 'hide' ? 'hide' : undefined}
          className="erp-split__aside min-w-0 rounded-[var(--radius)] border border-edge bg-panel"
        >
          <header className="flex items-center gap-2 border-b border-edge px-3 py-1.5">
            <h2 className={cn(chromeText.sm, 'm-0 flex-1 truncate font-semibold text-ink')}>
              {inspectorTitle}
            </h2>
            {inspectorActions}
            <button
              tabIndex={0}
              ref={hideRef}
              type="button"
              aria-expanded
              aria-controls={asideId}
              aria-label={`Hide ${inspectorTitle}`}
              aria-keyshortcuts={closeOnEscape ? 'Escape' : undefined}
              title={`Hide ${inspectorTitle}`}
              onClick={() => setOpen(false)}
              className={cn(
                focusRing,
                RADIUS_CTRL,
                'grid size-7 place-items-center text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              <PanelRightCloseIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            </button>
          </header>
          <PanelBoundary
            what={inspectorWhat ?? inspectorTitle}
            title={inspectorWhat ? undefined : `${inspectorTitle} could not be shown.`}
            resetKeys={inspectorResetKeys}
            bare
          >
            {inspector}
          </PanelBoundary>
        </aside>
      ) : (
        <button
          tabIndex={0}
          ref={showRef}
          type="button"
          aria-expanded={false}
          aria-label={`Show ${inspectorTitle}`}
          title={`Show ${inspectorTitle}`}
          onClick={() => setOpen(true)}
          className={cn(
            focusRing,
            RADIUS_CTRL,
            'erp-split__reopen inline-flex items-center gap-1.5 self-start border border-edge bg-panel px-2 py-1.5 text-ink3 hover:border-[var(--eh-line)] hover:text-ink',
          )}
        >
          <PanelRightOpenIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          <span className={cn(chromeText.xs, 'font-medium lg:sr-only')}>{inspectorTitle}</span>
        </button>
      )}
    </div>
  );
}

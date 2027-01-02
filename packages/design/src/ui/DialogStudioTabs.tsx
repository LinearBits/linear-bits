/**
 * Supabase Studio-style flush architectural tab strip and stepped footer for
 * multi-section create/edit dialogs and side sheets:
 * - `DialogStepTabs` (full-bleed segmented tab cells with crisp 2px top active
 *   bar, vertical hairlines, semantic status indicators, and subtitle/count row)
 * - `DialogStepFooter` (Back / Next: <step> / Create footer with step progress
 *   and optional early submit)
 * - `useDialogTabs` (zero-boilerplate step/tab controller with resetKey support)
 * - `dialogTabPanelProps` (WAI-ARIA tabpanel linkage helper)
 */
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, FlagIcon, InfoIcon } from 'lucide-react';
import {
  useCallback,
  useMemo,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { Btn } from './formControls';
import { type UiTone } from './tone';

export type DialogStepTabStatus = 'error' | 'warning' | 'complete' | 'pending' | 'optional';

export interface DialogStepTabItem<Id extends string = string> {
  readonly id: Id;
  readonly label: ReactNode;
  /** Concise secondary status or summary shown below the title (e.g. "0 errors", "2 of 3 filled", "Optional"). */
  readonly description?: ReactNode;
  /** Optional tooltip hint shown as a subtle info icon beside the title. */
  readonly info?: string | undefined;
  /** Semantic status driving the small indicator square/check and subtitle tint. */
  readonly status?: DialogStepTabStatus | undefined;
  /** Explicit semantic tone override for the indicator and badge. */
  readonly tone?: UiTone | undefined;
  /** Optional custom icon rendered in place of the default status square/check. */
  readonly icon?: ReactNode;
  /** Optional compact count or label pill aligned to the trailing edge of the title row. */
  readonly badge?: ReactNode;
  readonly disabled?: boolean | undefined;
}

export type DialogStepTabsSurface = 'panel' | 'studio' | 'overlay';

export interface DialogStepTabsProps<Id extends string = string> {
  readonly items: readonly DialogStepTabItem<Id>[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
  /** Accessible name for the tablist. */
  readonly 'aria-label'?: string | undefined;
  /** Prefix linking each tab (`id`/`aria-controls`) with `dialogTabPanelProps(idPrefix, id)`. */
  readonly idPrefix?: string | undefined;
  /** Surface background of the body immediately beneath the tab strip so the active tab merges seamlessly. */
  readonly surface?: DialogStepTabsSurface | undefined;
  readonly className?: string | undefined;
}

const ACTIVE_SURFACE: Record<DialogStepTabsSurface, string> = {
  panel: 'bg-panel after:bg-panel',
  studio: 'bg-studio after:bg-studio',
  overlay: 'bg-overlay after:bg-overlay',
};

const ICON_TONE: Record<UiTone, string> = {
  default: 'text-ink2',
  accent: 'text-accent',
  good: 'text-good',
  warn: 'text-warn',
  bad: 'text-bad',
  muted: 'text-ink3',
};

const SQUARE_TONE: Record<UiTone, string> = {
  default: 'bg-ink3',
  accent: 'bg-accent',
  good: 'bg-good',
  warn: 'bg-warn',
  bad: 'bg-bad',
  muted: 'bg-border-stronger',
};

const BADGE_TONE: Record<UiTone, string> = {
  default: 'bg-panel2 text-ink2',
  accent: 'bg-accent/14 text-accent',
  good: 'bg-good/14 text-good',
  warn: 'bg-warn/16 text-warn',
  bad: 'bg-bad/14 text-bad',
  muted: 'bg-panel2 text-ink3',
};

function resolveTabTone(item: DialogStepTabItem, active: boolean): UiTone {
  if (item.tone) return item.tone;
  if (item.status === 'error') return 'bad';
  if (item.status === 'warning') return 'warn';
  if (item.status === 'complete') return 'good';
  if (item.status === 'optional') return 'muted';
  if (item.status === 'pending') return active ? 'accent' : 'default';
  return active ? 'default' : 'muted';
}

function tabDomId(prefix: string, id: string): string {
  return `${prefix}-step-tab-${id}`;
}

function panelDomId(prefix: string, id: string): string {
  return `${prefix}-step-panel-${id}`;
}

/** Spread onto the tabpanel controlled by `DialogStepTabs` with the same `idPrefix`. */
export function dialogTabPanelProps(
  idPrefix: string,
  id: string,
): {
  readonly id: string;
  readonly role: 'tabpanel';
  readonly 'aria-labelledby': string;
} {
  return {
    id: panelDomId(idPrefix, id),
    role: 'tabpanel',
    'aria-labelledby': tabDomId(idPrefix, id),
  };
}

const ARROW_STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowLeft: -1,
};

/**
 * Flush full-bleed architectural segmented tab strip inspired by Supabase Studio
 * Advisor tabs: crisp vertical cell dividers, 2px top highlight on the active tab,
 * seamless bottom merge into the content surface, semantic status indicator, and a
 * secondary status/summary line beneath each label.
 */
export function DialogStepTabs<Id extends string = string>({
  items,
  value,
  onChange,
  'aria-label': ariaLabel = 'Form sections',
  idPrefix,
  surface = 'panel',
  className,
}: DialogStepTabsProps<Id>) {
  const focusStop =
    items.find((item) => item.id === value && !item.disabled)?.id ??
    items.find((item) => !item.disabled)?.id;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;

    const tabButtons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
    );
    const targetEl = event.target instanceof HTMLElement ? event.target : null;
    const activeEl =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const currentBtn =
      targetEl?.closest<HTMLButtonElement>('[role="tab"]') ??
      activeEl?.closest<HTMLButtonElement>('[role="tab"]') ??
      null;
    const from = currentBtn ? tabButtons.indexOf(currentBtn) : -1;
    if (from < 0) return;

    const rtl =
      typeof window !== 'undefined' &&
      window.getComputedStyle(event.currentTarget).direction === 'rtl';

    let to: number;
    if (event.key === 'Home') {
      to = 0;
    } else if (event.key === 'End') {
      to = tabButtons.length - 1;
    } else {
      const step = ARROW_STEP[event.key];
      if (step === undefined) return;
      to = (from + (rtl ? -step : step) + tabButtons.length) % tabButtons.length;
    }

    const nextItem = enabled[to];
    if (!nextItem) return;
    event.preventDefault();
    tabButtons[to]?.focus();
    if (nextItem.id !== value) onChange(nextItem.id);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      data-slot="dialog-step-tabs"
      onKeyDown={handleKeyDown}
      className={cn(
        'flex w-full shrink-0 flex-nowrap items-stretch overflow-x-auto border-b border-edge bg-surface-75',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        const tone = resolveTabTone(item, active);
        const isTabStop = !item.disabled && item.id === focusStop;

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            tabIndex={isTabStop ? 0 : -1}
            title={item.info}
            data-state={active ? 'active' : 'inactive'}
            data-status={item.status}
            {...(idPrefix
              ? {
                  id: tabDomId(idPrefix, item.id),
                  'aria-controls': panelDomId(idPrefix, item.id),
                }
              : {})}
            onClick={() => {
              if (!item.disabled && item.id !== value) onChange(item.id);
            }}
            className={cn(
              'group relative flex min-w-[7.5rem] shrink-0 flex-col items-start justify-center gap-0.5 border-e border-edge px-4 py-2.5 text-start outline-none transition-[background-color,color] duration-150 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/70 disabled:cursor-not-allowed disabled:opacity-45 pointer-coarse:min-h-[3.25rem]',
              active
                ? cn(
                    ACTIVE_SURFACE[surface],
                    'text-ink after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-px after:z-10 after:h-px',
                  )
                : 'bg-surface-75 text-ink2 hover:bg-panel2/55 hover:text-ink active:bg-panel2/80',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-x-0 top-0 h-[2px] transition-opacity duration-150',
                active ? 'bg-ink opacity-100' : 'bg-transparent opacity-0',
              )}
            />
            <span className="flex w-full min-w-0 items-center gap-1.5">
              {item.icon ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'inline-flex size-3.5 shrink-0 items-center justify-center',
                    ICON_TONE[tone],
                  )}
                >
                  {item.icon}
                </span>
              ) : item.status === 'error' || item.status === 'warning' ? (
                <FlagIcon
                  aria-hidden="true"
                  className={cn('size-3 shrink-0 fill-current', ICON_TONE[tone])}
                />
              ) : item.status === 'complete' ? (
                <span
                  aria-hidden="true"
                  className="grid size-3.5 shrink-0 place-items-center rounded-[3px] bg-good/18 text-good"
                >
                  <CheckIcon className="size-2.5 stroke-[3]" />
                </span>
              ) : (
                <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
                  <span
                    className={cn(
                      'size-2.5 rounded-[2px] transition-colors duration-150',
                      active && tone === 'default' ? 'bg-ink' : SQUARE_TONE[tone],
                    )}
                  />
                </span>
              )}
              <span
                className={cn(
                  'whitespace-nowrap text-[12.5px] font-semibold leading-tight',
                  active ? 'text-ink' : 'text-ink2 group-hover:text-ink',
                )}
              >
                {item.label}
              </span>
              {item.info ? (
                <InfoIcon
                  aria-hidden="true"
                  className="size-3 shrink-0 text-ink3 opacity-70 transition-opacity duration-150 group-hover:opacity-100"
                />
              ) : null}
              {item.badge !== undefined && item.badge !== null ? (
                <span
                  className={cn(
                    'ms-1.5 shrink-0 rounded-full px-1.5 py-px text-[12px] font-medium leading-tight tabular-nums',
                    BADGE_TONE[tone],
                  )}
                >
                  {item.badge}
                </span>
              ) : null}
            </span>
            {item.description !== undefined && item.description !== null ? (
              <span
                className={cn(
                  'w-full whitespace-nowrap text-[12px] leading-tight tabular-nums',
                  tone === 'bad' ? 'text-bad' : active ? 'text-ink2' : 'text-ink3',
                )}
              >
                {item.description}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ── DialogStepFooter: Back / Next / Submit footer for tabbed create dialogs ── */

export interface DialogStepFooterProps {
  /** 0-based active tab index. */
  readonly stepIndex: number;
  /** Total number of tabs. */
  readonly stepCount: number;
  /** Optional title of the next tab so the Next button reads "Next: <title>". */
  readonly nextStepLabel?: string | undefined;
  readonly backLabel?: string | undefined;
  readonly nextLabel?: string | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly onNext?: (() => void) | undefined;
  /** Custom Cancel node (e.g. `<SheetCancel size="sm" />`). Takes precedence over `onCancel`. */
  readonly cancel?: ReactNode;
  readonly onCancel?: (() => void) | undefined;
  readonly cancelLabel?: string | undefined;
  /** Optional left-side metadata (unsaved pill, progress pill, shortcut hint). */
  readonly leading?: ReactNode;
  /** Label for the primary submit button. */
  readonly submitLabel?: ReactNode;
  readonly submittingLabel?: ReactNode;
  readonly submitIcon?: ReactNode;
  /** HTML form id when the submit button submits a `<form id={formId}>`. */
  readonly formId?: string | undefined;
  readonly onSubmit?: (() => void) | undefined;
  readonly submitDisabled?: boolean | undefined;
  readonly nextDisabled?: boolean | undefined;
  readonly submitting?: boolean | undefined;
  /**
   * When true, renders a secondary early-submit button on non-final steps whenever
   * `!submitDisabled`, letting experienced users create immediately once required fields are ready.
   */
  readonly allowEarlySubmit?: boolean | undefined;
  /** Optional custom submit action replacing the default primary submit button on the final step. */
  readonly submitAction?: ReactNode;
  /** Show compact "Step X of Y" indicator on the leading edge (default `true`). */
  readonly showStepCounter?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Stepped dialog/sheet footer pairing `DialogStepTabs`: displays step progress and
 * optional leading status on the start edge, with Cancel, Back, Next (or Create/Save)
 * on the trailing edge.
 */
export function DialogStepFooter({
  stepIndex,
  stepCount,
  nextStepLabel,
  backLabel = 'Back',
  nextLabel = 'Next',
  onBack,
  onNext,
  cancel,
  onCancel,
  cancelLabel = 'Cancel',
  leading,
  submitLabel = 'Create',
  submittingLabel,
  submitIcon,
  formId,
  onSubmit,
  submitDisabled = false,
  nextDisabled = false,
  submitting = false,
  allowEarlySubmit = false,
  submitAction,
  showStepCounter = true,
  className,
}: DialogStepFooterProps) {
  const safeCount = Math.max(1, stepCount);
  const clampedIdx = Math.max(0, Math.min(stepIndex, safeCount - 1));
  const isFirst = clampedIdx === 0;
  const isLast = clampedIdx >= safeCount - 1;

  const resolvedSubmitText = submitting && submittingLabel ? submittingLabel : submitLabel;
  const resolvedNextText = nextStepLabel ? `${nextLabel}: ${nextStepLabel}` : nextLabel;

  return (
    <div
      data-slot="dialog-step-footer"
      className={cn('flex w-full min-w-0 flex-wrap items-center justify-between gap-2', className)}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        {leading}
        {leading && showStepCounter && safeCount > 1 ? (
          <span aria-hidden="true" className="hidden h-3.5 w-px bg-edge sm:inline-block" />
        ) : null}
        {showStepCounter && safeCount > 1 ? (
          <span
            data-slot="dialog-step-counter"
            className="text-[12px] font-medium tabular-nums text-ink3"
          >
            Step {clampedIdx + 1} of {safeCount}
          </span>
        ) : null}
      </div>

      <div className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
        {cancel ??
          (onCancel ? (
            <Btn variant="quiet" size="sm" onClick={onCancel} disabled={submitting}>
              {cancelLabel}
            </Btn>
          ) : null)}

        {!isFirst && onBack ? (
          <Btn
            variant="ghost"
            size="sm"
            onClick={onBack}
            disabled={submitting}
            icon={<ChevronLeftIcon className="size-3.5 rtl:rotate-180" aria-hidden="true" />}
          >
            {backLabel}
          </Btn>
        ) : null}

        {!isLast ? (
          <>
            {allowEarlySubmit ? (
              <Btn
                variant="ghost"
                size="sm"
                type={formId ? 'submit' : 'button'}
                form={formId}
                onClick={formId ? undefined : onSubmit}
                disabled={submitDisabled}
                loading={submitting}
                icon={submitIcon}
              >
                {resolvedSubmitText}
              </Btn>
            ) : null}
            <Btn
              variant="primary"
              size="sm"
              onClick={onNext}
              disabled={nextDisabled || submitting || !onNext}
            >
              <span>{resolvedNextText}</span>
              <ChevronRightIcon className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </Btn>
          </>
        ) : (
          (submitAction ?? (
            <Btn
              variant="primary"
              size="sm"
              type={formId ? 'submit' : 'button'}
              form={formId}
              onClick={formId ? undefined : onSubmit}
              disabled={submitDisabled}
              loading={submitting}
              icon={submitIcon}
            >
              {resolvedSubmitText}
            </Btn>
          ))
        )}
      </div>
    </div>
  );
}

/* ── useDialogTabs: lightweight tab/step controller for dialogs & sheets ── */

export interface UseDialogTabsOptions<Id extends string> {
  readonly initial?: Id | undefined;
  /** Whenever this key changes (e.g. `open`, `record?.id`), the active tab resets to `initial ?? ids[0]`. */
  readonly resetKey?: unknown;
  /** Optional guard run before advancing via `goNext()`. Return `false` to stay on the current tab. */
  readonly onBeforeNext?: ((currentId: Id, nextId: Id) => boolean) | undefined;
}

export interface UseDialogTabsResult<Id extends string> {
  readonly activeTab: Id;
  readonly setActiveTab: (id: Id) => void;
  readonly stepIndex: number;
  readonly stepCount: number;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly nextTabId: Id | undefined;
  readonly prevTabId: Id | undefined;
  readonly goNext: () => void;
  readonly goBack: () => void;
  readonly reset: () => void;
}

export function useDialogTabs<Id extends string>(
  ids: readonly Id[],
  options: UseDialogTabsOptions<Id> = {},
): UseDialogTabsResult<Id> {
  const { initial, resetKey, onBeforeNext } = options;
  const fallback = initial && ids.includes(initial) ? initial : ids[0]!;
  const [state, setState] = useState<{ readonly resetKey: unknown; readonly active: Id }>(() => ({
    resetKey,
    active: fallback,
  }));

  let rawActive = state.active;
  if (!Object.is(state.resetKey, resetKey)) {
    rawActive = fallback;
    setState({ resetKey, active: fallback });
  }

  const activeTab = ids.includes(rawActive) ? rawActive : fallback;
  const stepIndex = Math.max(0, ids.indexOf(activeTab));
  const stepCount = ids.length;
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= stepCount - 1;
  const nextTabId = !isLast ? ids[stepIndex + 1] : undefined;
  const prevTabId = !isFirst ? ids[stepIndex - 1] : undefined;

  const setActiveTab = useCallback(
    (id: Id) => {
      if (ids.includes(id)) {
        setState((prev) => (prev.active === id ? prev : { ...prev, active: id }));
      }
    },
    [ids],
  );

  const goNext = useCallback(() => {
    if (!nextTabId) return;
    if (onBeforeNext && !onBeforeNext(activeTab, nextTabId)) return;
    setState((prev) => (prev.active === nextTabId ? prev : { ...prev, active: nextTabId }));
  }, [activeTab, nextTabId, onBeforeNext]);

  const goBack = useCallback(() => {
    if (!prevTabId) return;
    setState((prev) => (prev.active === prevTabId ? prev : { ...prev, active: prevTabId }));
  }, [prevTabId]);

  const reset = useCallback(() => {
    setState((prev) => (prev.active === fallback ? prev : { ...prev, active: fallback }));
  }, [fallback]);

  return useMemo(
    () => ({
      activeTab,
      setActiveTab,
      stepIndex,
      stepCount,
      isFirst,
      isLast,
      nextTabId,
      prevTabId,
      goNext,
      goBack,
      reset,
    }),
    [
      activeTab,
      goBack,
      goNext,
      isFirst,
      isLast,
      nextTabId,
      prevTabId,
      reset,
      setActiveTab,
      stepCount,
      stepIndex,
    ],
  );
}

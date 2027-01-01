/**
 * Composable, easy-to-fill dialog & sheet studio primitives:
 * - `DialogTemplateToggle`, `DialogTemplateRail`, `SyntaxClauseChip` (re-exported from `./DialogStudioTemplates`)
 * - `PillChoiceGroup`, `MultiPillChoiceGroup`, `QuickFillChips` (re-exported from `./DialogStudioChoices`)
 * - `LivePreviewBlock` (locked live-generated preview with optional numbered lines & inline editor slot)
 * - `FormProgressPill` (required-field completion indicator with click-to-jump)
 * - `DialogShortcutHint` & `useDialogSubmitShortcut` (`⌘↵` / `⌘S` velocity without hijacking IME)
 * - `DialogDiscardBar` (inline unsaved-changes confirmation inside footer — no jarring double modal)
 */
import { LockIcon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from './cn';
import { CopyButton } from './CopyButton';
import { Btn } from './formControls';
import { isImeComposing } from './imeComposing';
import { ShortcutBadge } from './ShortcutTooltip';
import { focusRing, RADIUS_CTRL } from './typography';

export {
  DialogTemplateRail,
  DialogTemplateToggle,
  SyntaxClauseChip,
  type DialogTemplateItem,
  type DialogTemplateRailProps,
  type DialogTemplateToggleProps,
  type SyntaxClauseChipProps,
} from './DialogStudioTemplates';
export {
  MultiPillChoiceGroup,
  PillChoiceGroup,
  QuickFillChips,
  type MultiPillChoiceGroupProps,
  type PillChoiceGroupProps,
  type PillChoiceOption,
  type QuickFillChipsProps,
  type QuickFillOption,
} from './DialogStudioChoices';
export {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
  type DialogStepFooterProps,
  type DialogStepTabItem,
  type DialogStepTabsProps,
  type DialogStepTabsSurface,
  type DialogStepTabStatus,
  type UseDialogTabsOptions,
  type UseDialogTabsResult,
} from './DialogStudioTabs';

/* ── LivePreviewBlock (read-only generated preview + optional inline editor slot) ── */

export interface LivePreviewBlockProps {
  readonly label?: ReactNode;
  readonly lockedHint?: ReactNode;
  readonly lines?: readonly string[] | undefined;
  readonly copyText?: string | undefined;
  readonly inlineEditor?: ReactNode;
  readonly trailingLine?: string | undefined;
  readonly headerActions?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string | undefined;
}

/**
 * Structured live preview card (inspired by Supabase's RLS SQL editor preview):
 * locked header bar explaining which options control the generated output, optional
 * numbered code/clause lines, copy button, and an embedded interactive slot.
 */
export function LivePreviewBlock({
  label = 'Live preview',
  lockedHint,
  lines,
  copyText,
  inlineEditor,
  trailingLine,
  headerActions,
  children,
  className,
}: LivePreviewBlockProps) {
  const showCode = Boolean(lines?.length || inlineEditor || trailingLine);
  const resolvedCopy =
    copyText ??
    (lines ? [...lines, ...(trailingLine ? [trailingLine] : [])].join('\n') : undefined);

  return (
    <section
      data-slot="live-preview-block"
      aria-label={typeof label === 'string' ? label : 'Live preview'}
      className={cn(
        RADIUS_CTRL,
        'overflow-hidden border border-edge bg-surface-75 text-ink',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel2/60 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {lockedHint ? (
            <LockIcon className="size-3 shrink-0 text-ink3" aria-hidden="true" />
          ) : null}
          <span className="truncate font-mono text-[12px] font-semibold uppercase tracking-wide text-ink2">
            {lockedHint ?? label}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {headerActions}
          {resolvedCopy ? (
            <CopyButton text={resolvedCopy} size="xs" variant="quiet" copyLabel="Copy preview" />
          ) : null}
        </div>
      </div>

      {showCode ? (
        <div className="overflow-x-auto bg-[var(--code-bg,var(--panel))] font-mono text-[12px] leading-relaxed">
          {lines?.map((line, idx) => (
            <div
              key={`${idx}:${line}`}
              className="flex min-w-0 items-baseline px-2 py-px text-ink2"
            >
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none text-end text-[12px] tabular-nums text-ink3"
              >
                {idx + 1}
              </span>
              <span className="whitespace-pre text-[var(--code-foreground,var(--ink))]">
                {line}
              </span>
            </div>
          ))}
          {inlineEditor ? (
            <div className="flex min-w-0 items-start border-y border-accent/25 bg-accent/6 px-2 py-1.5">
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none pt-1 text-end text-[12px] tabular-nums text-accent"
              >
                {(lines?.length ?? 0) + 1}
              </span>
              <div className="min-w-0 flex-1">{inlineEditor}</div>
            </div>
          ) : null}
          {trailingLine ? (
            <div className="flex min-w-0 items-baseline px-2 py-px text-ink2">
              <span
                aria-hidden="true"
                className="me-3 w-5 shrink-0 select-none text-end text-[12px] tabular-nums text-ink3"
              >
                {(lines?.length ?? 0) + (inlineEditor ? 2 : 1)}
              </span>
              <span className="whitespace-pre text-[var(--code-foreground,var(--ink))]">
                {trailingLine}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {children ? <div className="p-3">{children}</div> : null}
    </section>
  );
}

/* ── FormProgressPill (live required-field completion & click-to-jump) ── */

export interface FormProgressPillProps {
  readonly completed: number;
  readonly total: number;
  readonly nextLabel?: string | undefined;
  readonly onJumpNext?: (() => void) | undefined;
  readonly className?: string | undefined;
}

/** Compact required-fields progress indicator that jumps straight to the next missing field. */
export function FormProgressPill({
  completed,
  total,
  nextLabel,
  onJumpNext,
  className,
}: FormProgressPillProps) {
  if (total <= 0) return null;
  const clamped = Math.max(0, Math.min(completed, total));
  const done = clamped >= total;
  const pct = Math.round((clamped / total) * 100);
  const remaining = total - clamped;
  const text = done
    ? 'All required ready'
    : `${remaining} required${nextLabel ? ` · ${nextLabel}` : ''}`;

  const content = (
    <>
      <span
        aria-hidden="true"
        className="relative h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-edge/80"
      >
        <span
          className={cn(
            'block h-full rounded-full transition-[width,background-color] duration-200',
            done ? 'bg-good' : 'bg-accent',
          )}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="truncate tabular-nums">{text}</span>
    </>
  );

  if (!done && onJumpNext) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={onJumpNext}
        data-slot="form-progress-pill"
        className={cn(
          focusRing,
          'inline-flex max-w-full items-center gap-2 rounded-full border border-edge bg-surface-75 px-2.5 py-0.5 text-[12px] font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink pointer-coarse:min-h-9',
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      data-slot="form-progress-pill"
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-0.5 text-[12px] font-medium',
        done ? 'border-good/35 bg-good/10 text-good' : 'border-edge bg-surface-75 text-ink2',
        className,
      )}
    >
      {content}
    </span>
  );
}

/* ── DialogShortcutHint & submit shortcut hook ── */

export interface DialogShortcutHintProps {
  readonly label?: string | undefined;
  readonly keys?: readonly string[] | undefined;
  readonly className?: string | undefined;
}

/** Subtle footer keyboard hint (e.g. `⌘↵ to save`). Hidden on tiny screens. */
export function DialogShortcutHint({
  label = 'to save',
  keys = ['mod', 'enter'],
  className,
}: DialogShortcutHintProps) {
  return (
    <span
      data-slot="dialog-shortcut-hint"
      className={cn('hidden items-center gap-1.5 text-[12px] text-ink3 sm:inline-flex', className)}
    >
      <ShortcutBadge keys={keys} />
      <span>{label}</span>
    </span>
  );
}

/**
 * Returns a `onKeyDown` handler that invokes `onSubmit` on `⌘/Ctrl+Enter`
 * (and optionally `⌘/Ctrl+S`), skipping IME composition and disabled states.
 */
export function useDialogSubmitShortcut(
  onSubmit: (() => void) | undefined,
  options: {
    readonly allowSaveChord?: boolean | undefined;
    readonly disabled?: boolean | undefined;
  } = {},
) {
  const { allowSaveChord = true, disabled = false } = options;
  const submitRef = useRef(onSubmit);
  useEffect(() => {
    submitRef.current = onSubmit;
  }, [onSubmit]);

  return useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const fn = submitRef.current;
      if (!fn || disabled || event.repeat || event.defaultPrevented || isImeComposing(event))
        return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === 'enter' || (allowSaveChord && key === 's')) {
        event.preventDefault();
        event.stopPropagation();
        fn();
      }
    },
    [allowSaveChord, disabled],
  );
}

/* ── Inline dirty-discard confirmation bar (no double modal!) ── */

export interface DialogDiscardBarProps {
  readonly message?: ReactNode;
  readonly keepLabel?: string | undefined;
  readonly discardLabel?: string | undefined;
  readonly onKeepEditing: () => void;
  readonly onDiscard: () => void;
  readonly className?: string | undefined;
}

/** Footer bar shown inline when closing a dirty dialog/sheet instead of popping a second modal. */
export function DialogDiscardBar({
  message = 'Discard unsaved changes?',
  keepLabel = 'Keep editing',
  discardLabel = 'Discard',
  onKeepEditing,
  onDiscard,
  className,
}: DialogDiscardBarProps) {
  return (
    <div
      role="alert"
      data-slot="dialog-discard-bar"
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-warn/40 bg-warn/10 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]',
        className,
      )}
    >
      <p className="m-0 me-auto text-[12.5px] font-medium text-ink">{message}</p>
      <Btn size="sm" variant="ghost" autoFocus onClick={onKeepEditing}>
        {keepLabel}
      </Btn>
      <Btn
        size="sm"
        variant="danger"
        onClick={(event) => {
          // Ignore the tail click of a rapid double-click on Cancel.
          if (event.detail > 1) return;
          onDiscard();
        }}
      >
        {discardLabel}
      </Btn>
    </div>
  );
}

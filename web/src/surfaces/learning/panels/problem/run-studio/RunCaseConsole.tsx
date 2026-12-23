import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BanIcon,
  BracesIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleDotIcon,
  CircleSlashIcon,
  EyeOffIcon,
  Loader2Icon,
  PlayIcon,
  SquareIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * The run console's shared pieces: the case list, the selected case read as one
 * trio (input · outcome · your output), the quiet state line, and the suite score.
 *
 * Presentational only — the Run stage and Scratch feed them from their own
 * controllers, so a lesson snippet and a judged problem read as one instrument.
 */

/**
 * `example` is a published worked example (shown, not graded); `check` is a case
 * the judge grades against a published expectation; `held-out` is graded on an
 * expectation this console never repeats; `custom` is the learner's own input.
 */
export type RunCaseKind = 'example' | 'check' | 'held-out' | 'custom';
export type RunCaseStatus = 'idle' | 'running' | 'passed' | 'failed' | 'ran';

export interface RunCaseRowModel {
  id: string;
  label: string;
  detail?: string | undefined;
  kind: RunCaseKind;
  status: RunCaseStatus;
  ms?: number | null | undefined;
}

export const RUN_CASE_KIND_LABEL: Record<RunCaseKind, string> = {
  example: 'Example',
  check: 'Check',
  'held-out': 'Held out',
  custom: 'Your input',
};

const RUN_CASE_STATUS_LABEL: Record<RunCaseStatus, string> = {
  idle: 'Not run',
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  ran: 'Ran',
};

function StatusGlyph({ status, kind }: { status: RunCaseStatus; kind: RunCaseKind }) {
  if (status === 'passed') return <CheckIcon className="h-3 w-3" aria-hidden />;
  if (status === 'failed') return <XIcon className="h-3 w-3" aria-hidden />;
  if (status === 'running') return <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden />;
  if (status === 'ran') return <CircleDotIcon className="h-3 w-3" aria-hidden />;
  if (kind === 'custom') return <BracesIcon className="h-3 w-3" aria-hidden />;
  if (kind === 'held-out') return <EyeOffIcon className="h-3 w-3" aria-hidden />;
  return <span className="tal-run__case-dot" aria-hidden />;
}

function rowName(row: RunCaseRowModel): string {
  return [
    row.label,
    RUN_CASE_KIND_LABEL[row.kind],
    RUN_CASE_STATUS_LABEL[row.status],
    row.detail && row.detail !== row.label ? row.detail : null,
    typeof row.ms === 'number' ? `${row.ms}ms` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function computeCaseDropdownStyle(anchor: DOMRect | undefined, itemCount: number): CSSProperties {
  if (
    !anchor ||
    (anchor.width === 0 && anchor.height === 0 && anchor.top === 0 && anchor.left === 0)
  ) {
    return {
      position: 'fixed',
      top: '2.5rem',
      left: '0.75rem',
      minWidth: '17rem',
      maxHeight: '17.5rem',
      zIndex: 'var(--z-popover)',
    };
  }
  const margin = 8;
  const gap = 6;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const width = Math.min(Math.max(anchor.width, 276), Math.max(200, vw - margin * 2));
  const estimatedHeight = Math.min(Math.max(itemCount * 42 + 16, 160), 280);
  const spaceBelow = vh - anchor.bottom - gap - margin;
  const spaceAbove = anchor.top - gap - margin;
  const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
  const left = Math.max(margin, Math.min(anchor.left, vw - width - margin));
  if (placeAbove) {
    return {
      position: 'fixed',
      top: 'auto',
      bottom: `${Math.max(margin, Math.round(vh - anchor.top + gap))}px`,
      left: `${Math.round(left)}px`,
      minWidth: `${Math.round(width)}px`,
      maxHeight: `${Math.max(140, Math.min(280, Math.round(spaceAbove)))}px`,
      zIndex: 'var(--z-popover)',
    };
  }
  return {
    position: 'fixed',
    top: `${Math.max(margin, Math.round(anchor.bottom + gap))}px`,
    bottom: 'auto',
    left: `${Math.round(left)}px`,
    minWidth: `${Math.round(width)}px`,
    maxHeight: `${Math.max(140, Math.min(280, Math.round(spaceBelow)))}px`,
    zIndex: 'var(--z-popover)',
  };
}

/**
 * Cases as one keyboard widget. Arrow keys, Home and End move the selection (and
 * select), with a roving tab stop. Each row says its kind and its status in words
 * as well as colour and icon. `mode="tablist"` keeps the Run stage's tab contract
 * (the console's input pane is the tab panel); the default is a listbox.
 */
export function RunCaseList({
  cases,
  selectedId,
  onSelect,
  ariaLabel,
  className,
  mode = 'listbox',
  dropdown,
  controls,
}: {
  cases: readonly RunCaseRowModel[];
  selectedId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
  className?: string | undefined;
  mode?: 'listbox' | 'tablist' | undefined;
  /** Render as a compact dropdown trigger + floating menu (defaults to true). */
  dropdown?: boolean | undefined;
  /** id of the panel the selected row drives (tablist mode). */
  controls?: string | undefined;
}) {
  const isDropdown = dropdown ?? true;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const itemRole = mode === 'tablist' ? 'tab' : 'option';
  const selectedIndex = cases.findIndex((row) => row.id === selectedId);
  const selectedRow = cases[selectedIndex >= 0 ? selectedIndex : 0] ?? null;

  const updateMenuPosition = useCallback(() => {
    setMenuStyle(
      computeCaseDropdownStyle(triggerRef.current?.getBoundingClientRect(), cases.length),
    );
  }, [cases.length]);

  useLayoutEffect(() => {
    if (!isDropdown || !open) return;
    updateMenuPosition();
    const onReposition = () => updateMenuPosition();
    window.addEventListener('resize', onReposition, { passive: true });
    window.addEventListener('scroll', onReposition, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [isDropdown, open, updateMenuPosition]);

  useEffect(() => {
    if (!isDropdown || !open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onWindowKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onWindowKeyDown, true);
    };
  }, [isDropdown, open]);

  // A strip wider than the console scrolls; the selected case must not be the one off its edge.
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (isDropdown || !list || !tab) return;
    // Not scrollIntoView: that also scrolls the page, away from the editor on a phone.
    const view = list.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < view.left) list.scrollLeft -= view.left - box.left;
    else if (box.right > view.right) list.scrollLeft += box.right - view.right;
  }, [isDropdown, selectedId]);

  const moveSelection = (nextIndex: number, focusItem = true) => {
    if (!cases.length) return;
    const index = (nextIndex + cases.length) % cases.length;
    const row = cases[index];
    if (!row) return;
    onSelect(row.id);
    if (focusItem) {
      listRef.current?.querySelectorAll<HTMLElement>(`[role="${itemRole}"]`)[index]?.focus();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!cases.length) return;
    const from = Math.max(selectedIndex, 0);
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = from + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = from - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = cases.length - 1;
    if (next === null) return;
    event.preventDefault();
    moveSelection(next, true);
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!cases.length) return;
    const from = Math.max(selectedIndex, 0);
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (!open) {
        updateMenuPosition();
        setOpen(true);
      } else {
        moveSelection(from + 1, true);
      }
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      moveSelection(from - 1, open);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveSelection(0, open);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveSelection(cases.length - 1, open);
    }
  };

  const listNode = (
    <div
      ref={listRef}
      role={mode}
      aria-label={ariaLabel}
      aria-orientation={isDropdown ? 'vertical' : 'horizontal'}
      data-open={isDropdown ? open : undefined}
      style={isDropdown && open ? menuStyle : undefined}
      className={cn(
        'tal-run__case-tabs',
        isDropdown && 'tal-run__case-dropdown-menu',
        !isDropdown && className,
      )}
      onKeyDown={onKeyDown}
    >
      {cases.map((row, index) => {
        const selected = row.id === selectedId;
        // Roving tab stop: the selected row, or the first one when none is.
        const tabStop = selected || (selectedIndex === -1 && index === 0);
        return (
          <button
            key={row.id}
            type="button"
            role={itemRole}
            aria-selected={selected}
            aria-controls={mode === 'tablist' && selected ? controls : undefined}
            tabIndex={tabStop ? 0 : -1}
            data-status={row.status}
            data-kind={row.kind}
            className={cn(
              'tal-run__case-tab',
              isDropdown && 'tal-run__case-dropdown-item',
              row.kind === 'custom' && 'tal-run__case-tab--custom',
              selected && 'tal-run__case-tab--active',
            )}
            aria-label={rowName(row)}
            title={rowName(row)}
            onClick={() => {
              onSelect(row.id);
              if (isDropdown) setOpen(false);
            }}
          >
            <span className="tal-run__case-glyph">
              <StatusGlyph status={row.status} kind={row.kind} />
            </span>
            {isDropdown ? (
              <span className="tal-run__case-dropdown-item-body">
                <span className="tal-run__case-name">{row.label}</span>
                {row.detail && row.detail !== row.label ? (
                  <span className="tal-run__case-detail">{row.detail}</span>
                ) : null}
              </span>
            ) : (
              <span className="tal-run__case-name">{row.label}</span>
            )}
            <em className="tal-run__case-kind">{RUN_CASE_KIND_LABEL[row.kind]}</em>
            {typeof row.ms === 'number' ? <small>{row.ms}ms</small> : null}
            {isDropdown && selected ? (
              <CheckIcon className="tal-run__case-dropdown-check h-3 w-3 shrink-0" aria-hidden />
            ) : null}
          </button>
        );
      })}
    </div>
  );

  if (!isDropdown) {
    return listNode;
  }

  return (
    <div ref={containerRef} className={cn('tal-run__case-dropdown', className)} data-open={open}>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className="tal-run__case-dropdown-trigger"
        aria-label={`Select testcase: ${selectedRow ? rowName(selectedRow) : ariaLabel}`}
        aria-haspopup="true"
        aria-expanded={open}
        data-status={selectedRow?.status ?? 'idle'}
        data-kind={selectedRow?.kind ?? 'custom'}
        onClick={() => {
          setOpen((current) => {
            const next = !current;
            if (next) {
              setMenuStyle(
                computeCaseDropdownStyle(triggerRef.current?.getBoundingClientRect(), cases.length),
              );
            }
            return next;
          });
        }}
        onKeyDown={onTriggerKeyDown}
      >
        {selectedRow ? (
          <>
            <span className="tal-run__case-glyph">
              <StatusGlyph status={selectedRow.status} kind={selectedRow.kind} />
            </span>
            <span className="tal-run__case-name">{selectedRow.label}</span>
            <em className="tal-run__case-kind">{RUN_CASE_KIND_LABEL[selectedRow.kind]}</em>
            {typeof selectedRow.ms === 'number' ? <small>{selectedRow.ms}ms</small> : null}
          </>
        ) : (
          <span className="tal-run__case-name">{ariaLabel}</span>
        )}
        <span className="tal-run__case-dropdown-count" aria-hidden>
          {Math.max(selectedIndex, 0) + 1}/{cases.length}
        </span>
        <ChevronDownIcon
          className={cn(
            'tal-run__case-dropdown-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {typeof document !== 'undefined' ? createPortal(listNode, document.body) : listNode}
    </div>
  );
}

export type RunTrioOutcome =
  | { kind: 'value'; label: string; text: string }
  | { kind: 'held-out'; reason: string }
  | { kind: 'none'; text: string };

export interface RunTrioActual {
  label: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

/**
 * The selected case as one readable row: what went in, what should come out (or
 * why that is not shown), and what your program printed. A held-out outcome is
 * only ever its reason — this component has no slot that could print its value.
 */
export function RunCaseTrio({
  caseLabel,
  input,
  outcome,
  actual,
  diff,
  className,
}: {
  caseLabel: string;
  input: { label: string; text: string } | null;
  outcome: RunTrioOutcome | null;
  actual: RunTrioActual | null;
  diff?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('tal-run__trio', className)}
      role="group"
      aria-label={`${caseLabel} at a glance`}
    >
      <div className="tal-run__trio-cells">
        {input ? (
          <section className="tal-run__trio-cell" aria-label={input.label}>
            <h4 className="tal-run__result-label">{input.label}</h4>
            <pre className="tal-run__result-value">{input.text || 'Empty'}</pre>
          </section>
        ) : null}
        {outcome ? (
          outcome.kind === 'value' ? (
            <section className="tal-run__trio-cell" data-cell="outcome" aria-label={outcome.label}>
              <h4 className="tal-run__result-label">{outcome.label}</h4>
              <pre className="tal-run__result-value">{outcome.text}</pre>
            </section>
          ) : outcome.kind === 'held-out' ? (
            <section
              className="tal-run__trio-cell"
              data-cell="held-out"
              aria-label="Held-out expectation"
            >
              <h4 className="tal-run__result-label">
                <EyeOffIcon className="h-3 w-3" aria-hidden />
                Held out
              </h4>
              <p className="tal-run__trio-note">{outcome.reason}</p>
            </section>
          ) : (
            <section className="tal-run__trio-cell" data-cell="none" aria-label="Result check">
              <h4 className="tal-run__result-label">Result check</h4>
              <p className="tal-run__trio-note">{outcome.text}</p>
            </section>
          )
        ) : null}
        {actual ? (
          <section className="tal-run__trio-cell" data-tone={actual.tone} aria-label={actual.label}>
            <h4 className="tal-run__result-label">{actual.label}</h4>
            <pre className="tal-run__result-value">{actual.text}</pre>
          </section>
        ) : null}
      </div>
      {diff}
    </div>
  );
}

export type RunConsoleStateKind =
  | 'ready'
  | 'running'
  | 'stopped'
  | 'compile-error'
  | 'runtime-error'
  | 'wrong-answer'
  | 'unavailable'
  | 'passed'
  | 'ran';

const STATE_ICON: Record<RunConsoleStateKind, typeof CheckIcon> = {
  ready: PlayIcon,
  running: Loader2Icon,
  stopped: SquareIcon,
  'compile-error': BanIcon,
  'runtime-error': TriangleAlertIcon,
  'wrong-answer': XIcon,
  unavailable: CircleSlashIcon,
  passed: CheckIcon,
  ran: CircleDotIcon,
};

/**
 * One quiet line per console state. Only `passed` takes the success colour — a
 * practice run nothing graded (`ran`) stays neutral — and the spinner only ever
 * appears beside words.
 */
export function RunConsoleState({
  kind,
  title,
  detail,
  className,
}: {
  kind: RunConsoleStateKind;
  title: string;
  detail?: ReactNode;
  className?: string;
}) {
  const Icon = STATE_ICON[kind];
  return (
    <div className={cn('tal-run__state', className)} data-state={kind}>
      <Icon className={cn('h-4 w-4 shrink-0', kind === 'running' && 'animate-spin')} aria-hidden />
      <span className="tal-run__state-text">
        <strong>{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </span>
    </div>
  );
}

/** Passed · failed · not run, as three counted chips the eye can add up. */
export function RunSuiteScore({
  passed,
  failed,
  notRun,
  label,
  graded = true,
  className,
}: {
  passed: number;
  failed: number;
  notRun: number;
  label?: string;
  /** False when nothing in the suite verified an answer: passes stay neutral. */
  graded?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn('tal-run__score', className)}
      role="group"
      aria-label={label ?? 'Suite score'}
    >
      <span className="tal-run__score-chip" data-tone={passed > 0 && graded ? 'good' : 'neutral'}>
        <CheckIcon className="h-3 w-3" aria-hidden />
        <b>{passed}</b> {graded ? 'passed' : 'returned'}
      </span>
      <span className="tal-run__score-chip" data-tone={failed > 0 ? 'bad' : 'neutral'}>
        <XIcon className="h-3 w-3" aria-hidden />
        <b>{failed}</b> failed
      </span>
      <span className="tal-run__score-chip" data-tone="neutral">
        <CircleDotIcon className="h-3 w-3" aria-hidden />
        <b>{notRun}</b> not run
      </span>
    </div>
  );
}

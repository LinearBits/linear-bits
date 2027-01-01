import { Component, createRef, Fragment, useEffect, useRef, type ReactNode } from 'react';
import { ArrowUpRightIcon, BookOpenIcon, RotateCwIcon, TerminalIcon } from 'lucide-react';
import { usePlatformHost } from '@linearbits/sdk';
import {
  Button,
  Callout,
  cn,
  CopyButton,
  FOCUSABLE_SELECTOR,
  focusRing,
  Skeleton,
} from '@linearbits/sdk/ui';
import { formatItemLabel } from './format';
import { HighlightedCode } from './syntax';
import type { Loaded } from './useLoad';

const INLINE_MARKUP = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/;

/** Pack prose: keeps its line breaks and renders `code` and **bold** spans. */
export function StudyText({
  text,
  className,
}: {
  readonly text: string;
  readonly className?: string;
}) {
  return (
    <span className={cn('whitespace-pre-wrap', className)}>
      {text.split(INLINE_MARKUP).map((part, index) => {
        if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
        return part.startsWith('`') ? (
          <code
            key={index}
            dir="ltr"
            translate="no"
            className="rounded-[4px] border border-edge/50 bg-panel2/80 px-1 py-px font-mono text-[0.9em] text-ink"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          <strong key={index} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        );
      })}
    </span>
  );
}

type CodeTone = 'default' | 'bad' | 'good' | 'terminal';

const CODE_TONE_FRAME: Readonly<Record<CodeTone, string>> = {
  default: 'border-edge/80',
  bad: 'border-bad/35',
  good: 'border-good/35',
  terminal: 'border-edge/80',
};

const CODE_TONE_HEADER: Readonly<Record<CodeTone, string>> = {
  default: 'border-edge/60 bg-panel2/55 text-ink3',
  bad: 'border-bad/25 bg-[var(--tint-coral-bg,var(--panel2))] text-bad',
  good: 'border-good/25 bg-[var(--tint-emerald-bg,var(--panel2))] text-good',
  terminal: 'border-edge/60 bg-panel2/65 text-ink2',
};

/**
 * Syntax-highlighted code block styled with LinearBits `--code-bg` and `--code-token-*`
 * variables. Line numbers live in an `aria-hidden` sibling gutter so `<pre>` keeps the
 * exact raw snippet text for screen readers, selection, and tests.
 */
export function CodeBlock({
  code,
  label,
  title,
  tone = 'default',
  lineNumbers,
  copyable = true,
  className,
}: {
  readonly code: string;
  /** Accessible name placed on `<pre aria-label={label}>`. */
  readonly label?: string | undefined;
  /** Optional visible header label (defaults to `label` when header is shown). */
  readonly title?: ReactNode;
  readonly tone?: CodeTone;
  readonly lineNumbers?: boolean | undefined;
  readonly copyable?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  const lines = code.split('\n');
  const showLines = lineNumbers ?? lines.length >= 2;
  const headerTitle = title ?? (tone === 'terminal' ? 'Output' : undefined);
  const showHeader = Boolean(headerTitle) || copyable;

  return (
    <div
      className={cn(
        'group/code relative min-w-0 overflow-hidden rounded-xl border bg-[var(--code-bg,var(--surface-2))]',
        CODE_TONE_FRAME[tone],
        className,
      )}
    >
      {showHeader && headerTitle ? (
        <div
          className={cn(
            'flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[12px] font-medium',
            CODE_TONE_HEADER[tone],
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            {tone === 'terminal' ? (
              <TerminalIcon className="size-3.5 shrink-0" aria-hidden="true" />
            ) : null}
            <span className="truncate">{headerTitle}</span>
          </span>
          {copyable ? (
            <CopyButton
              text={code}
              iconOnly
              size="xs"
              variant="quiet"
              aria-label={`Copy ${typeof headerTitle === 'string' ? headerTitle : (label ?? 'code')}`}
              className="shrink-0 opacity-75 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100"
            />
          ) : null}
        </div>
      ) : null}
      <div className="relative overflow-x-auto">
        {!headerTitle && copyable ? (
          <div className="pointer-events-auto absolute end-1.5 top-1.5 z-[1] opacity-0 transition-opacity duration-150 group-hover/code:opacity-100 group-focus-within/code:opacity-100">
            <CopyButton
              text={code}
              iconOnly
              size="xs"
              variant="ghost"
              aria-label={`Copy ${label ?? 'code'}`}
              className="bg-panel/90 backdrop-blur-xs"
            />
          </div>
        ) : null}
        <div className="flex min-w-0 items-stretch" dir="ltr">
          {showLines && tone !== 'terminal' ? (
            <div
              aria-hidden="true"
              className="select-none border-e border-edge/40 px-2.5 py-2.5 text-end font-mono text-[12px] leading-[1.6] tabular-nums text-[var(--code-line-num,var(--text-3))]"
            >
              {lines.map((_, index) => (
                <div key={index}>{index + 1}</div>
              ))}
            </div>
          ) : null}
          <pre
            aria-label={label}
            dir="ltr"
            translate="no"
            className={cn(
              'm-0 min-w-0 flex-1 py-2.5 pe-3 font-mono text-[12px] leading-[1.6] text-[var(--code-foreground,var(--text))]',
              showLines && tone !== 'terminal' ? 'ps-3' : 'ps-3',
              !headerTitle && copyable && 'pe-10',
            )}
          >
            {tone === 'terminal' ? code : <HighlightedCode code={code} />}
          </pre>
        </div>
      </div>
    </div>
  );
}

/** Buttons that open the lessons or problems a pack references by catalog item id. */
export function ItemLinks({ ids, className }: { readonly ids: readonly string[]; readonly className?: string }) {
  const host = usePlatformHost();
  if (!ids.length) return null;
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {ids.map((id) => {
        const readable = formatItemLabel(id);
        return (
          <button tabIndex={0}
            key={id}
            type="button"
            data-item-id={id}
            title={id}
            onClick={() => host.navigate(host.courseStudy.itemPath(id))}
            className={cn(
              focusRing,
              'inline-flex max-w-full items-center gap-1.5 rounded-lg border border-edge/70 bg-panel2/45 px-2 py-1 text-start text-[12px] font-medium text-ink2 transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-accent/40 hover:bg-panel2 hover:text-ink active:scale-[0.98] motion-reduce:transition-none',
            )}
          >
            <BookOpenIcon className="size-3 shrink-0 text-ink3" aria-hidden="true" />
            <span className="truncate">{readable}</span>
            <ArrowUpRightIcon className="size-3 shrink-0 text-ink3" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/** A part of the Workbench that failed, said plainly, with the way to try it again. */
function Failed({
  title,
  detail,
  onRetry,
  takeFocus = false,
}: {
  readonly title: string;
  readonly detail: string;
  readonly onRetry: () => void;
  /** Moves focus to Try again when the failure took the focused control away. */
  readonly takeFocus?: boolean;
}) {
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus && document.activeElement === document.body) retryRef.current?.focus();
  }, [takeFocus]);
  return (
    <Callout tone="bad" role="alert" title={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">{detail}</span>
        <Button ref={retryRef} size="sm" onClick={onRetry}>
          <RotateCwIcon className="size-3.5" aria-hidden="true" />
          Try again
        </Button>
      </div>
    </Callout>
  );
}

interface BoundaryProps {
  /** What it shows, as in "Could not show the glossary." */
  readonly what: string;
  /** Another tab, course or tool clears a failure. */
  readonly resetKey: string;
  readonly children: ReactNode;
}

interface BoundaryState {
  readonly failed: boolean;
  readonly resetKey: string;
}

const TABBABLE = FOCUSABLE_SELECTOR;

/**
 * Keeps one broken tab or tool (a course pack's data the Workbench cannot draw)
 * from blanking the rest of the Workbench: the course picker, the tabs and the
 * other tools keep working.
 */
export class StudyBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false, resetKey: this.props.resetKey };
  private readonly box = createRef<HTMLDivElement>();
  /** Try again had focus: once the part draws again, focus goes back into it. */
  private refocus = false;

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): Partial<BoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }

  /** A pure SDK module has no reporter of its own: the page's error handlers get the crash. */
  override componentDidCatch(error: Error) {
    if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
  }

  override componentDidUpdate(_props: BoundaryProps, previous: BoundaryState) {
    const refocus = this.refocus;
    this.refocus = false;
    if (
      refocus &&
      previous.failed &&
      !this.state.failed &&
      document.activeElement === document.body
    ) {
      this.box.current?.querySelector<HTMLElement>(TABBABLE)?.focus();
    }
  }

  private readonly retry = () => {
    this.refocus = this.box.current?.contains(document.activeElement) ?? false;
    this.setState({ failed: false });
  };

  override render(): ReactNode {
    return (
      <div ref={this.box} className="contents">
        {this.state.failed ? (
          <Failed
            title={`Could not show ${this.props.what}.`}
            detail="The rest of the Workbench still works."
            onRetry={this.retry}
            takeFocus
          />
        ) : (
          this.props.children
        )}
      </div>
    );
  }
}

export function NotReady({
  loaded,
  what,
  onRetry,
}: {
  readonly loaded: Exclude<Loaded<unknown>, { readonly status: 'ready' }>;
  readonly what: string;
  readonly onRetry: () => void;
}) {
  if (loaded.status === 'loading') {
    return (
      <div
        role="status"
        aria-label={`Loading the ${what}`}
        className="flex flex-col gap-4 py-2"
      >
        <div className="space-y-2">
          <Skeleton className="h-5 w-48 rounded-md" />
          <Skeleton className="h-3.5 w-80 max-w-full rounded-md" />
        </div>
        <div className="grid gap-3 @xl:grid-cols-2">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    );
  }
  return (
    <Failed title={`The ${what} could not be loaded`} detail={loaded.message} onRetry={onRetry} />
  );
}

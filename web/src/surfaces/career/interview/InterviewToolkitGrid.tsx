import { useId, useState } from 'react';
import { ArrowRightIcon, ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useAvailableInterviewTools, type InterviewTool } from './interviewToolkit';

type ToolAction = (id: InterviewTool['id']) => void;
const TOOLKIT_FOLD_KEY = 'lb:interview-toolkit-fold';

function readToolkitFolded(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(TOOLKIT_FOLD_KEY) === '1';
  } catch {
    return false;
  }
}

function ToolTile({
  tool,
  onSelect,
  wide,
  compact,
}: {
  tool: InterviewTool;
  onSelect: ToolAction;
  wide?: boolean;
  compact?: boolean;
}) {
  const Icon = tool.icon;
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => onSelect(tool.id)}
      className={cn(
        'interview-tool-tile group relative flex min-h-9 min-w-0 items-center gap-2 rounded-xl border border-border bg-card text-start transition-colors duration-150 pointer-coarse:min-h-11',
        'hover:border-accent/60 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        compact ? 'p-2' : 'gap-2.5 p-2.5',
        wide && 'col-span-full',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative grid shrink-0 place-items-center rounded-lg text-white [&>svg]:size-4',
          compact ? 'h-7 w-7' : 'h-8 w-8',
        )}
        style={{ background: tool.c1 }}
      >
        <Icon />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block wrap-anywhere text-xs font-semibold leading-snug text-ink">
          {tool.title}
        </span>
        <span
          className={cn(
            'block wrap-anywhere text-muted-foreground',
            compact ? 'text-[11px]' : chromeText.xs,
          )}
        >
          {tool.subtitle}
        </span>
      </span>
      <ArrowRightIcon
        aria-hidden="true"
        className="relative size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary group-focus-visible:text-primary rtl:-scale-x-100"
      />
    </button>
  );
}

/** Compact collapsible interview shortcuts — signed-in users only. */
export function InterviewToolkitGrid({
  onSelect,
  compact,
  showLabel = true,
  className,
}: {
  onSelect: ToolAction;
  compact?: boolean;
  showLabel?: boolean;
  className?: string;
}) {
  // Every tile carries the flags its destination route enforces, so the grid
  // and the account menu can never disagree about which ones are reachable.
  const gridId = useId();
  const tools = useAvailableInterviewTools();
  const [folded, setFolded] = useState<boolean>(readToolkitFolded);
  if (tools.length === 0) return null;

  const toggleFold = () => {
    const next = !folded;
    setFolded(next);
    try {
      window.localStorage.setItem(TOOLKIT_FOLD_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className={cn('interview-toolkit-grid @container', className)}>
      {showLabel ? (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <span>Interview</span>
            <span className="rounded-full border border-edge/70 bg-panel2/60 px-1.5 py-px font-mono text-[9px] tabular-nums">
              {tools.length}
            </span>
          </p>
          <button
            tabIndex={0}
            type="button"
            onClick={toggleFold}
            aria-expanded={!folded}
            aria-controls={folded ? undefined : gridId}
            aria-label={folded ? 'Expand interview tools' : 'Collapse interview tools'}
            className="grid size-5 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
          >
            <ChevronDownIcon
              className={cn(
                'size-3 transition-transform motion-reduce:transition-none',
                folded && '-rotate-90',
              )}
              aria-hidden="true"
            />
          </button>
        </div>
      ) : null}
      {!showLabel || !folded ? (
        <div id={gridId} className="grid grid-cols-1 gap-1.5 @min-[20rem]:grid-cols-2">
          {tools.map((tool, index) => (
            <ToolTile
              key={tool.id}
              tool={tool}
              onSelect={onSelect}
              wide={tools.length % 2 === 1 && index === tools.length - 1}
              {...(compact ? { compact: true } : {})}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

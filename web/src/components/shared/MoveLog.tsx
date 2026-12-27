import { memo, useEffect, useRef, type CSSProperties } from 'react';
import type { Move } from '../../core';
import { cn } from '@/lib/utils/cn';

export interface MoveLogProps {
  readonly moves: readonly Move[];
  readonly index: number;
  readonly onSelect: (i: number) => void;
  /** Flow the transcript into N balanced columns to reduce height. */
  readonly columns?: number;
  /** Frame indices marked as breakpoints (auto-pause). */
  readonly breakpoints?: ReadonlySet<number>;
  readonly onToggleBreakpoint?: (i: number) => void;
}

interface MoveLogLineProps {
  readonly move: Move;
  readonly i: number;
  readonly cur: boolean;
  readonly isBp: boolean;
  readonly lineStyle: CSSProperties | undefined;
  readonly onSelect: (i: number) => void;
  readonly onToggleBreakpoint: ((i: number) => void) | undefined;
  readonly curRef: React.Ref<HTMLButtonElement> | undefined;
}

/**
 * Scroll only the nearest scrolling ancestor so `row` shows. `scrollIntoView`
 * scrolls every ancestor, the page and the canvas's `overflow: hidden` root
 * included: each autoplay step yanked the page back to the log, and on the
 * canvas it shifted the whole board with no scrollbar to undo it.
 */
function revealInScroller(row: HTMLElement): void {
  for (let el = row.parentElement; el; el = el.parentElement) {
    const { overflowY } = window.getComputedStyle(el);
    if (overflowY !== 'auto' && overflowY !== 'scroll') continue;
    const box = el.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < box.top) el.scrollTop -= box.top - rect.top;
    else if (rect.bottom > box.bottom) {
      el.scrollTop += Math.min(rect.bottom - box.bottom, rect.top - box.top);
    }
    return;
  }
}

const MoveLogLine = memo(function MoveLogLine({
  move,
  i,
  cur,
  isBp,
  lineStyle,
  onSelect,
  onToggleBreakpoint,
  curRef,
}: MoveLogLineProps) {
  return (
    <div
      className={cn('log-line-wrap', cur && 'log-line-wrap--current')}
      role="listitem"
      style={lineStyle}
    >
      {onToggleBreakpoint && (
        <button
          tabIndex={0}
          type="button"
          aria-label={`${isBp ? 'Clear' : 'Set'} breakpoint on move ${i + 1}`}
          title={isBp ? 'Clear breakpoint' : 'Pause here when playing'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBreakpoint(i);
          }}
          className="bp-dot"
          style={{
            background: isBp ? 'var(--bad)' : 'transparent',
            borderColor: isBp ? 'var(--bad)' : 'var(--border-strong)',
          }}
        />
      )}
      <button
        tabIndex={0}
        ref={cur ? curRef : undefined}
        className={cn(
          'log-line nodrag',
          cur && 'cur',
          move.tone === 'bad' && 'bad',
          move.tone === 'good' && 'good',
          isBp && 'has-breakpoint',
        )}
        aria-current={cur ? 'step' : undefined}
        aria-label={`Move ${i + 1}: ${move.note}`}
        onClick={() => onSelect(i)}
      >
        <span className="ln">{i + 1}</span>
        <span className="nt">{move.note}</span>
        {move.team !== undefined ? (
          <span className={`chip team-chip-${move.team}`}>{move.team}</span>
        ) : null}
      </button>
    </div>
  );
});

export const MoveLog = memo(function MoveLog({
  moves,
  index,
  onSelect,
  columns = 1,
  breakpoints,
  onToggleBreakpoint,
}: MoveLogProps) {
  const columnCount =
    typeof columns === 'number' && Number.isFinite(columns) ? Math.max(1, Math.round(columns)) : 1;
  const cols = columnCount > 1;
  const curRef = useRef<HTMLButtonElement>(null);

  // Keep the active move visible while it auto-advances inside a scroll container.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (curRef.current) revealInScroller(curRef.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [index]);

  const wrapStyle: CSSProperties | undefined = cols
    ? { display: 'block', columnCount, columnGap: '14px' }
    : undefined;
  const lineStyle: CSSProperties | undefined = cols ? { breakInside: 'avoid' } : undefined;

  return (
    <div className={cn('move-log', cols && 'move-log--columns')} role="list" style={wrapStyle}>
      {moves.map((m, i) => (
        <MoveLogLine
          key={i}
          move={m}
          i={i}
          cur={i === index}
          isBp={breakpoints?.has(i) ?? false}
          lineStyle={lineStyle}
          onSelect={onSelect}
          onToggleBreakpoint={onToggleBreakpoint}
          curRef={i === index ? curRef : undefined}
        />
      ))}
    </div>
  );
});

import { Fragment, memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { baseCell, finalCell, segmentOf, segmentText, type SeamCandidate } from '../engine/seam';
import { LIMIT_NAME, SEGMENT_NAME, formatValue, useCutDpBoard } from '../CutDpGameProvider';

const MODE_LABEL = {
  or: 'word break · OR',
  'min-max': 'bookcase · min of tallest',
  'min-slack': 'word wrap · min of slack²',
} as const;

/** The (+) each mode combines with, written the way the candidate reads. */
function candidateFormula(
  mode: 'or' | 'min-max' | 'min-slack',
  cut: SeamCandidate,
  prior: string,
): string {
  if (mode === 'or') return `dp[${cut.cut}] ${prior} ∧ word ${cut.cost === 1 ? '✓' : '✗'}`;
  return `dp[${cut.cut}] ${prior} + ${cut.cost}`;
}

export const CutDpBoard = memo(function CutDpBoard() {
  const { level, state, explored, pending, trace } = useCutDpBoard();
  // The sealed table itself, never the shell's `complete` flag, decides what the
  // board draws — the flag outlives a level switch by one commit.
  const sealed = state.done;
  const n = level.items.length;
  const prefix = level.direction === 'prefix';
  const base = baseCell(level);
  const [bLo, bHi] = state.done ? [-1, -1] : segmentOf(level, state.cursor, state.frontier);

  // Which answer segment each item belongs to, once the table is sealed.
  const tileOf = useMemo(() => {
    const tiles = new Map<number, number>();
    trace?.forEach((segment, index) => {
      for (let item = segment.lo; item < segment.hi; item += 1) tiles.set(item, index);
    });
    return tiles;
  }, [trace]);
  const boundary = useMemo(
    () => new Set<number>(trace ? trace.map((segment) => segment.lo).concat([n]) : []),
    [trace, n],
  );

  const markerClass = (cut: number): string =>
    cn(
      'seam-mark',
      !state.done && cut === state.cursor && 'seam-mark--cursor',
      !state.done && cut === state.frontier && 'seam-mark--frontier',
      !state.done &&
        cut !== state.cursor &&
        cut !== state.frontier &&
        cut >= bLo &&
        cut <= bHi &&
        'seam-mark--inside',
      cut === base && 'seam-mark--base',
      trace && boundary.has(cut) && 'seam-mark--boundary',
    );

  return (
    <div
      data-dojo-shake
      className="seam-board"
      role="group"
      aria-label="Cut table: a strip of items over one dp row"
    >
      <p className="seam-board__head">
        <span className="seam-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="seam-board__limit">
          {LIMIT_NAME[level.mode]} {level.limit}
        </span>
        <span className="seam-board__ask">
          {sealed
            ? `dp[${prefix ? n : 0}] sealed`
            : prefix
              ? `sealing dp[${state.cursor}] · cuts run leftward from ${state.cursor - 1}`
              : `sealing dp[${state.cursor}] · cuts run rightward from ${state.cursor + 1}`}
        </span>
      </p>

      <div
        className={cn('seam-board__strip', level.mode === 'min-max' && 'seam-board__strip--shelf')}
        role="list"
        aria-label="Items with cut positions between them"
      >
        {level.items.map((item, index) => {
          const inBracket = index >= bLo && index < bHi;
          const tile = tileOf.get(index);
          return (
            <Fragment key={index}>
              <span className={markerClass(index)} aria-hidden>
                {index}
              </span>
              <span
                role="listitem"
                className={cn(
                  'seam-item',
                  level.mode === 'or' && 'seam-item--letter',
                  level.mode === 'min-slack' && 'seam-item--word',
                  level.mode === 'min-max' && 'seam-item--book',
                  inBracket && 'seam-item--bracket',
                  tile !== undefined &&
                    (tile % 2 === 0 ? 'seam-item--tile-a' : 'seam-item--tile-b'),
                )}
                style={
                  level.mode === 'min-max'
                    ? {
                        width: `calc(${item.width} * 1.5rem)`,
                        height: `calc(1rem + ${item.height} * 0.5rem)`,
                      }
                    : undefined
                }
                aria-label={
                  level.mode === 'min-max'
                    ? `${item.label}, width ${item.width}, height ${item.height}${inBracket ? ', in the bracket' : ''}`
                    : `${item.label}, width ${item.width}${inBracket ? ', in the bracket' : ''}`
                }
              >
                {level.mode === 'min-max' ? (
                  <span className="seam-item__dims">
                    {item.width}×{item.height}
                  </span>
                ) : (
                  <>
                    {item.label}
                    {level.mode === 'min-slack' ? (
                      <span className="seam-item__dims">{item.width}</span>
                    ) : null}
                  </>
                )}
              </span>
            </Fragment>
          );
        })}
        <span className={markerClass(n)} aria-hidden>
          {n}
        </span>
      </div>

      <div className="seam-board__cells" role="list" aria-label="dp row">
        {state.dp.map((value, cell) => (
          <span
            key={cell}
            role="listitem"
            className={cn(
              'seam-cell',
              cell === base && 'seam-cell--base',
              !state.done && cell === state.cursor && 'seam-cell--cursor',
              value !== null && cell !== base && 'seam-cell--sealed',
              level.mode === 'or' && value === 0 && 'seam-cell--dead',
              !state.done && explored.some((cut) => cut.cut === cell) && 'seam-cell--read',
            )}
            aria-label={`dp[${cell}] = ${value === null ? 'unsealed' : formatValue(level, value)}`}
          >
            <span className="seam-cell__index">{cell}</span>
            <span className="seam-cell__value">{formatValue(level, value)}</span>
          </span>
        ))}
      </div>

      {!sealed ? (
        <div className="seam-board__cuts" role="list" aria-label="Priced cuts for the current cell">
          {explored.map((cut) => {
            const [lo, hi] = segmentOf(level, state.cursor, cut.cut);
            return (
              <span key={cut.cut} role="listitem" className="seam-cut">
                <span className="seam-cut__key">{cut.cut}</span>
                <span className="seam-cut__text">
                  {level.mode === 'min-max'
                    ? hi - lo === 1
                      ? `book ${lo + 1}`
                      : `books ${lo + 1}–${hi}`
                    : `“${segmentText(level, lo, hi)}”`}
                </span>
                <span className="seam-cut__measure">
                  {cut.measure}/{level.limit}
                </span>
                <span className="seam-cut__formula">
                  {candidateFormula(level.mode, cut, formatValue(level, state.dp[cut.cut] ?? null))}
                </span>
                <span className="seam-cut__value">= {formatValue(level, cut.value)}</span>
              </span>
            );
          })}
          {pending ? (
            <span role="listitem" className="seam-cut seam-cut--pending">
              <span className="seam-cut__key">{pending.cut}</span>
              <span className="seam-cut__text">
                {level.mode === 'min-max'
                  ? `books ${Math.min(pending.cut, state.cursor) + 1}–${Math.max(pending.cut, state.cursor)}`
                  : `“${segmentText(level, ...segmentOf(level, state.cursor, pending.cut))}”`}
              </span>
              <span className="seam-cut__measure">?/{level.limit}</span>
              <span className="seam-cut__formula">does it still fit? g finds out</span>
            </span>
          ) : (
            <span role="listitem" className="seam-cut seam-cut--pending">
              <span className="seam-cut__formula">strip edge — no further cut</span>
            </span>
          )}
        </div>
      ) : trace ? (
        <div className="seam-board__cuts" role="list" aria-label="The answer's segments">
          {trace.map((segment, index) => (
            <span key={index} role="listitem" className="seam-cut seam-cut--tile">
              <span className="seam-cut__key">
                {SEGMENT_NAME[level.mode]} {index + 1}
              </span>
              <span className="seam-cut__text">
                {level.mode === 'min-max'
                  ? segment.hi - segment.lo === 1
                    ? `book ${segment.lo + 1}`
                    : `books ${segment.lo + 1}–${segment.hi}`
                  : `“${segmentText(level, segment.lo, segment.hi)}”`}
              </span>
              {level.mode !== 'or' ? <span className="seam-cut__value">{segment.cost}</span> : null}
            </span>
          ))}
        </div>
      ) : level.mode === 'or' ? (
        <p className="seam-board__empty">
          no chain of words reaches the end — dp[{finalCell(level)}] is ✗
        </p>
      ) : null}

      {level.mode === 'or' ? (
        <div className="seam-board__dict" role="list" aria-label="Dictionary">
          <span className="seam-board__dict-label" aria-hidden>
            dictionary
          </span>
          {level.words.map((word) => (
            <span key={word} role="listitem" className="seam-word">
              {word}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
});

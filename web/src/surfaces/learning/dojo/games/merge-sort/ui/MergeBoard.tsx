import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { modeOf } from '../engine/merge';
import { useMergeBoard } from '../MergeGameProvider';

function Run({
  label,
  values,
  at,
  live,
  side,
  matched,
  unread,
}: {
  label: string;
  values: readonly number[];
  at: number;
  live: boolean;
  side: 'left' | 'right' | 'match';
  /** intersect: indices taken as part of a match, as opposed to passed over. */
  matched?: ReadonlySet<number>;
  /** intersect: the walk ended before reading these. */
  unread?: boolean;
}) {
  const width = dojoColumnShare(Math.max(values.length, 4), 46, 3);
  return (
    <div className="merge-run">
      <p className="merge-run__label">{label}</p>
      <div className="merge-run__cells" role="list" aria-label={`${label} run`}>
        {values.map((value, index) => {
          const isMatch = matched?.has(index) ?? false;
          return (
            <span
              key={index}
              role="listitem"
              className={cn(
                'merge-cell',
                index < at && (isMatch ? 'merge-cell--matched' : 'merge-cell--taken'),
                index === at && !unread && 'merge-cell--head',
                index === at && live && `merge-cell--live-${side}`,
                index >= at && unread && 'merge-cell--unread',
              )}
              style={{ width, minWidth: '2.1rem' }}
              aria-label={`${value}${
                index < at
                  ? isMatch
                    ? ', matched'
                    : matched
                      ? ', passed over'
                      : ', taken'
                  : unread
                    ? ', never read'
                    : index === at
                      ? ', head'
                      : ''
              }`}
            >
              {value}
            </span>
          );
        })}
        {at >= values.length ? <span className="merge-run__empty">drained</span> : null}
      </div>
    </div>
  );
}

export const MergeBoard = memo(function MergeBoard() {
  const { level, state, required, complete } = useMergeBoard();
  const total = level.left.length + level.right.length;
  const beltWidth = dojoColumnShare(total, 46, 3);

  if (modeOf(level) === 'intersect') {
    const leftMatched = new Set(state.pairs.map(([left]) => left));
    const rightMatched = new Set(state.pairs.map(([, right]) => right));
    const liveSide = required === 'match' ? 'match' : null;
    const shared = state.output;
    const slots = complete ? shared.length : shared.length + 1;
    const sharedWidth = dojoColumnShare(Math.max(slots, 4), 46, 3);
    return (
      <div
        data-dojo-shake
        className="merge-board"
        role="group"
        aria-label="Two sorted runs walked for their shared values"
      >
        <Run
          label="left run — h passes"
          values={level.left}
          at={state.leftAt}
          live={!complete && (required === 'left' || required === 'match')}
          side={liveSide ?? 'left'}
          matched={leftMatched}
          unread={complete}
        />
        <Run
          label="right run — l passes"
          values={level.right}
          at={state.rightAt}
          live={!complete && (required === 'right' || required === 'match')}
          side={liveSide ?? 'right'}
          matched={rightMatched}
          unread={complete}
        />
        <div className="merge-belt">
          <p className="merge-run__label">shared values — t takes a match</p>
          <div className="merge-run__cells" role="list" aria-label="Shared values">
            {Array.from({ length: slots }, (_, index) => {
              const cell = shared[index];
              return (
                <span
                  key={index}
                  role="listitem"
                  className={cn('merge-cell', cell ? 'merge-cell--from-both' : 'merge-cell--slot')}
                  style={{ width: sharedWidth, minWidth: '2.1rem' }}
                  aria-label={cell ? `${cell.value}, in both runs` : 'next match goes here'}
                >
                  {cell ? cell.value : '·'}
                </span>
              );
            })}
            {complete && shared.length === 0 ? (
              <span className="merge-run__empty">no shared values</span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-dojo-shake
      className="merge-board"
      role="group"
      aria-label="Two sorted runs merging onto one belt"
    >
      <Run
        label="left run — h"
        values={level.left}
        at={state.leftAt}
        live={!complete && required === 'left'}
        side="left"
      />
      <Run
        label="right run — l"
        values={level.right}
        at={state.rightAt}
        live={!complete && required === 'right'}
        side="right"
      />
      <div className="merge-belt">
        <p className="merge-run__label">merged belt</p>
        <div className="merge-run__cells" role="list" aria-label="Merged output">
          {Array.from({ length: total }, (_, index) => {
            const cell = state.output[index];
            return (
              <span
                key={index}
                role="listitem"
                className={cn(
                  'merge-cell',
                  cell ? `merge-cell--from-${cell.side}` : 'merge-cell--slot',
                )}
                style={{ width: beltWidth, minWidth: '2.1rem' }}
                aria-label={cell ? `${cell.value} from the ${cell.side} run` : 'empty slot'}
              >
                {cell ? cell.value : '·'}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
});

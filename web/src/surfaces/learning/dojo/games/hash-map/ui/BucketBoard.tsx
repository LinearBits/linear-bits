import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { DojoBannerStepper } from '@/surfaces/learning/dojo/ui/DojoBannerStepper';
import { hashOf } from '../engine/buckets';
import { useBucketBoard } from '../BucketGameProvider';

export const BucketBoard = memo(function BucketBoard() {
  const { level, state, op, walking, complete, handleKey } = useBucketBoard();
  const target = op ? hashOf(level, op.key) : null;

  const stepItems = level.ops.map((operation, i) => ({
    id: `op-${i}`,
    label: `${operation.kind} ${operation.key}`,
    completed: i < state.opAt,
    active: i === state.opAt,
  }));

  return (
    <div
      data-dojo-shake
      className="bucket-board"
      role="group"
      aria-label={`Hash table with ${level.buckets} buckets`}
    >
      <div className="bucket-board__op flex items-center justify-between gap-3 flex-wrap">
        <DojoBannerStepper
          currentStep={Math.min(state.opAt + 1, level.ops.length)}
          totalSteps={level.ops.length}
          steps={stepItems}
        />
        <div className="bucket-board__op-text">
          {complete || !op ? (
            'table settled'
          ) : (
            <>
              <span className="bucket-board__op-kind">{op.kind}</span> {op.key}
              <span className="bucket-board__op-hash">
                {' '}
                → h({op.key}) = {op.key} mod {level.buckets}
              </span>
            </>
          )}
        </div>
      </div>
      <div className="bucket-board__rows">
        {state.chains.map((chain, index) => {
          const live = !complete && walking && index === target;
          return (
            <div
              key={index}
              className={cn('bucket-row', live && 'bucket-row--live')}
              role="group"
              aria-label={`Bucket ${index}, ${countLabel(chain.length, 'key')}`}
            >
              <button
                tabIndex={complete ? -1 : 0}
                type="button"
                className="bucket-row__key"
                data-dojo-key={String(index)}
                onClick={(event) => {
                  // A focused bucket would take the next Enter or Space, the claim key.
                  if (event.detail > 0) event.currentTarget.blur();
                  handleKey(String(index));
                }}
                disabled={complete}
                aria-label={`Choose bucket ${index}`}
              >
                {index}
              </button>
              <div className="bucket-row__chain">
                {chain.map((key, position) => (
                  <span
                    key={`${key}-${position}`}
                    className={cn(
                      'bucket-cell',
                      live && state.walkAt === position && 'bucket-cell--cursor',
                      live &&
                        state.walkAt !== null &&
                        position < state.walkAt &&
                        'bucket-cell--past',
                    )}
                  >
                    {key}
                  </span>
                ))}
                {chain.length === 0 ? <span className="bucket-row__empty">empty</span> : null}
                {live && state.walkAt === chain.length ? (
                  <span className="bucket-cell bucket-cell--end">⌀</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
